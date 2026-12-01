/**
 * `liveQuery` turns a live resource into an RTK Query endpoint definition.
 * The query opens the socket and resolves with the first snapshot. The cache
 * lifecycle keeps the socket open while anything subscribes, writes each new
 * snapshot into the cache, reconnects after drops, and closes the socket when
 * the last subscriber leaves. When the server closes the resource for good,
 * the endpoint refetches, so the failure lands in the query's error state.
 */
import { type RequestError, requestError } from "@keel/core/http";
import type { z } from "zod";

import {
  type LiveClient,
  LiveClosedError,
  type LiveHandle,
  LiveInvalidSnapshotError,
  liveCloseStatus,
} from "./socket.ts";

/** The part of the store's thunk `extra` that live queries need. */
export interface LiveExtra {
  readonly origin: string;
  readonly live: LiveClient;
}

const BACKOFF_MS = [250, 500, 1000, 2000, 4000] as const;

/** Delay before reconnect `attempt` (0-based): 250 ms doubling to 4 s. */
export function liveReconnectDelay(attempt: number): number {
  return BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)] ?? 4000;
}

const handlesByExtra = new WeakMap<object, Map<string, LiveHandle>>();

function liveExtra(extra: unknown): LiveExtra {
  const value = extra as Partial<LiveExtra> | undefined;
  if (
    typeof value?.origin !== "string" ||
    typeof value.live?.connect !== "function"
  ) {
    throw new Error(
      "liveQuery needs the store's thunk extra to include `origin` and `live`.",
    );
  }
  return value as LiveExtra;
}

function handlesFor(extra: LiveExtra): Map<string, LiveHandle> {
  let handles = handlesByExtra.get(extra);
  if (handles === undefined) {
    handles = new Map();
    handlesByExtra.set(extra, handles);
  }
  return handles;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The app's RTK Query API, used to refetch an endpoint after a terminal close. */
export interface RefetchableApi {
  readonly endpoints: object;
}

export interface LiveQueryOptions<Body, Result> {
  /** Shapes the parsed snapshot, for example into `{ ids, byId }`. */
  readonly transform?: (body: Body) => Result;
  /** Attempts at the first connection before giving up. Defaults to 4. */
  readonly attempts?: number;
}

type ParsedSnapshot<Result> = { ok: true; value: Result } | { ok: false };

interface SnapshotParser<Result> {
  /** Applies the feature schema, then `transform`. */
  parse(data: unknown): ParsedSnapshot<Result>;
  /** Whether the feature schema accepts `data`. The socket asks before it keeps a snapshot. */
  accepts(data: unknown): boolean;
}

function makeParser<Schema extends z.ZodType, Result>(
  schema: Schema,
  transform: ((body: z.infer<Schema>) => Result) | undefined,
): SnapshotParser<Result> {
  // The socket checks each snapshot with `accepts`, and the cache then
  // parses the same object, so remember the last answer instead of
  // validating a large snapshot twice.
  let lastData: unknown;
  let last: z.ZodSafeParseResult<z.output<Schema>> | undefined;
  const check = (data: unknown): z.ZodSafeParseResult<z.output<Schema>> => {
    if (last === undefined || lastData !== data) {
      lastData = data;
      last = schema.safeParse(data) as z.ZodSafeParseResult<z.output<Schema>>;
    }
    return last;
  };
  return {
    accepts: (data) => check(data).success,
    parse(data) {
      const parsed = check(data);
      if (!parsed.success) {
        return { ok: false };
      }
      return {
        ok: true,
        value: transform ? transform(parsed.data) : (parsed.data as Result),
      };
    },
  };
}

async function connectFirst<Result>(
  extra: LiveExtra,
  key: string,
  path: string,
  parser: SnapshotParser<Result>,
  attempts: number,
): Promise<{ data: Result } | { error: RequestError }> {
  const handles = handlesFor(extra);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await sleep(liveReconnectDelay(attempt - 1));
    }
    const handle = extra.live.connect(path, extra.origin, parser.accepts);
    handles.set(key, handle);
    try {
      const snapshot = await handle.first;
      const parsed = parser.parse(snapshot.data);
      if (parsed.ok) {
        return { data: parsed.value };
      }
      throw new LiveInvalidSnapshotError();
    } catch (error) {
      handle.close();
      handles.delete(key);
      const failure = terminalFailure(error);
      if (failure !== null) {
        return { error: failure };
      }
    }
  }
  return { error: requestError(0, "NETWORK") };
}

/** The request error for a failure that retrying won't fix, or null for a drop worth retrying. */
function terminalFailure(error: unknown): RequestError | null {
  if (error instanceof LiveInvalidSnapshotError) {
    return requestError(0, "INVALID_RESPONSE");
  }
  const status =
    error instanceof LiveClosedError ? liveCloseStatus(error.code) : null;
  return status === null ? null : requestError(status, `LIVE_CLOSED_${status}`);
}

interface LifecycleApi {
  readonly extra: unknown;
  readonly cacheDataLoaded: Promise<unknown>;
  readonly cacheEntryRemoved: Promise<unknown>;
  updateCachedData(recipe: () => unknown): void;
  dispatch(action: unknown): unknown;
  getCacheEntry(): { readonly endpointName?: string };
}

/**
 * Builds a live endpoint definition for `build.query`:
 *
 * ```ts
 * liveNotes: build.query<NoteList, void>(liveQuery(api, "/v1/live/notes", noteListSchema, { transform })),
 * ```
 *
 * Pass the app's `api` so the endpoint can refetch itself when the server
 * closes the resource with 4001, 4003 or 4004.
 */
export function liveQuery<
  Arg,
  Schema extends z.ZodType,
  Result = z.infer<Schema>,
>(
  api: RefetchableApi,
  path: string | ((arg: Arg) => string),
  schema: Schema,
  options: LiveQueryOptions<z.infer<Schema>, Result> = {},
): {
  queryFn: (
    arg: Arg,
    queryApi: { readonly extra: unknown },
  ) => Promise<{ data: Result } | { error: RequestError }>;
  onCacheEntryAdded: (arg: Arg, lifecycle: LifecycleApi) => Promise<void>;
} {
  const pathFor = (arg: Arg): string =>
    typeof path === "function" ? path(arg) : path;
  const parser = makeParser(schema, options.transform);
  const attempts = options.attempts ?? 4;

  const keep = async (arg: Arg, lifecycle: LifecycleApi): Promise<void> => {
    const extra = liveExtra(lifecycle.extra);
    const handles = handlesFor(extra);
    const key = pathFor(arg);
    let gone = false;
    const removed = lifecycle.cacheEntryRemoved.then(() => {
      gone = true;
    });
    for (let attempt = 0; !gone; ) {
      let handle = handles.get(key);
      if (handle === undefined || !handle.open) {
        handle = extra.live.connect(key, extra.origin, parser.accepts);
        handles.set(key, handle);
      }
      const stop = handle.subscribe((snapshot) => {
        const parsed = parser.parse(snapshot.data);
        if (parsed.ok) {
          attempt = 0;
          lifecycle.updateCachedData(() => parsed.value);
        }
      });
      const closed = await Promise.race([
        handle.closed,
        removed.then(() => null),
      ]);
      stop();
      handle.close();
      handles.delete(key);
      if (gone || closed === null) {
        return;
      }
      if (liveCloseStatus(closed.code) !== null) {
        refetch(arg, lifecycle);
        return;
      }
      await Promise.race([sleep(liveReconnectDelay(attempt)), removed]);
      attempt += 1;
    }
  };

  const refetch = (arg: Arg, lifecycle: LifecycleApi): void => {
    const name = lifecycle.getCacheEntry().endpointName;
    const endpoint =
      name === undefined
        ? undefined
        : (
            api.endpoints as Record<
              string,
              { initiate?: (a: Arg, o: object) => unknown }
            >
          )[name];
    if (endpoint?.initiate) {
      lifecycle.dispatch(
        endpoint.initiate(arg, { subscribe: false, forceRefetch: true }),
      );
    }
  };

  return {
    queryFn: (arg, queryApi) =>
      connectFirst(
        liveExtra(queryApi.extra),
        pathFor(arg),
        pathFor(arg),
        parser,
        attempts,
      ),
    onCacheEntryAdded: async (arg, lifecycle) => {
      try {
        await lifecycle.cacheDataLoaded;
      } catch {
        return;
      }
      await keep(arg, lifecycle);
    },
  };
}
