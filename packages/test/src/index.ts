/**
 * The store test harness. A store test runs the app's production store and
 * router in Node, with only the outside world replaced: HTTP goes to Nock,
 * live sockets go to a fake client, and the origin is fixed. Any request a
 * test didn't set up fails the test, and so does a response the test set up
 * that the app never asked for.
 */
import {
  actionTypes,
  createReduxRecorder,
  type ReduxRecorder,
} from "@keel/devtools";
import { createFakeLiveClient, type FakeLiveClient } from "@keel/live/client";
import type {
  NavigationResult,
  NodeForName,
  RouteArgsTuple,
  RouteName,
  RouteTree,
  TypedRouter,
} from "@keel/router";
import nock from "nock";

/** The origin every harness store uses. */
export const TEST_ORIGIN = "http://keel.test";

/**
 * How long `expectState` and `settle` wait before they fail, unless the
 * harness config or the call asks for another limit. A passing wait returns
 * the moment its condition holds, so the limit only decides how long a broken
 * test takes to fail. It is long so that a sound test doesn't fail on a
 * machine busy enough to take seconds over a reply, as a loaded CI runner can.
 * Keep the store tests' per-test limit (`testTimeout` in
 * `vitest.store.config.ts`) well above it, so a failure ends with the
 * assertion's own message rather than Vitest's timeout.
 */
export const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * How many turns of the event loop in a row must pass with nothing in flight
 * before `settle` decides the store is idle. A request a listener starts after
 * an `await` begins a few microtasks after the action that caused it, and each
 * turn runs every queued microtask, so a handful of quiet turns is plenty.
 */
const QUIET_TURNS = 5;

// The real timer functions, kept from before any test fakes the clock. The
// harness's own limits use them, so they still fire, in real time, while a
// test moves a fake clock.
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
const realSetImmediate = globalThis.setImmediate;
const realNow = performance.now.bind(performance);
const nextTurn = (): Promise<void> =>
  new Promise((resolve) => {
    realSetImmediate(resolve);
  });

/** What the harness passes to the app's `createAppStore`. */
export interface TestStoreOptions<Router> {
  readonly router: Router;
  readonly origin: string;
  /**
   * Reaches Nock, and only while the test runs. Once the harness is disposed,
   * every request fails as if the network had gone.
   */
  readonly fetch: typeof globalThis.fetch;
  readonly live: FakeLiveClient;
  /** A recorder for this test only. Pass its `enhancer` to the store, so `capture()` and `actions()` work. */
  readonly recorder: ReduxRecorder;
}

interface HarnessStore {
  getState(): unknown;
  dispatch(action: never): unknown;
  subscribe(listener: () => void): () => void;
}

export interface HarnessConfig<
  Tree extends RouteTree,
  Store extends HarnessStore,
> {
  /**
   * Creates the app's router with `browser: null`, so nothing loads a real
   * document: `router.leave` only sets `state.router.departure`.
   */
  readonly createRouter: () => TypedRouter<Tree>;
  /** The app's production store factory. */
  readonly createStore: (options: TestStoreOptions<TypedRouter<Tree>>) => Store;
  /** The default limit for `expectState` and `settle`. Defaults to `DEFAULT_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
}

export interface TestHarness<
  Tree extends RouteTree,
  Store extends HarnessStore,
> {
  readonly store: Store;
  readonly router: TypedRouter<Tree>;
  readonly dispatch: Store["dispatch"];
  getState(): ReturnType<Store["getState"]>;
  /** Navigates and waits until the router has committed, blocked or superseded it. */
  navigate<Name extends RouteName<Tree>>(
    name: Name,
    ...args: RouteArgsTuple<NodeForName<Tree, Name>>
  ): Promise<NavigationResult>;
  /** The same for a raw URL, as if the user had typed it. */
  navigateToUrl(url: string): Promise<NavigationResult>;
  /**
   * Re-runs `assertion` after every dispatch until it passes. Fails with the
   * last assertion error after `timeoutMs` of real time (default
   * `DEFAULT_TIMEOUT_MS`, even while the test fakes timers), or straight away
   * if the app made a request nothing was set up to answer.
   */
  expectState(
    assertion: (state: ReturnType<Store["getState"]>) => void,
    options?: { readonly timeoutMs?: number },
  ): Promise<void>;
  /**
   * Waits until every request the store started has had its reply and been
   * handled, and nothing new has started for several turns of the event loop.
   * It turns the real event loop, so a test that moves a fake clock can call
   * it after each move. Fails, naming the requests still waiting, after
   * `timeoutMs` of real time, or straight away on a request nothing answered.
   */
  settle(options?: { readonly timeoutMs?: number }): Promise<void>;
  /**
   * A Nock scope for the test origin: `app.http.get("/api/notes").reply(200, body)`.
   * Every response set up here must be asked for before `dispose`, unless it
   * is marked `.optionally()`.
   */
  readonly http: nock.Scope;
  /** The fake live client: `push(path, data)`, `close(path, code)`, `isOpen(path)`. */
  readonly live: FakeLiveClient;
  /**
   * Everything the store has seen in this test, as JSON Lines in the same
   * format as a browser capture: a legend, each action with its payload, and
   * a final state snapshot. Secrets are redacted.
   */
  capture(): string;
  /** The type of every action the store has seen in this test, in order. */
  actions(): string[];
  /**
   * Stops HTTP interception, closes sockets and cuts the store off from the
   * network. Throws if any request went unanswered, or if a response set up
   * on `http` was never asked for.
   */
  dispose(): void;
}

function unexpectedRequestError(requests: readonly string[]): Error {
  return new Error(
    `The app made requests the test didn't set up:\n${requests.map((r) => `  ${r}`).join("\n")}`,
  );
}

/** "GET /api/notes?sort=title", for messages. */
function describeRequest(
  input: Parameters<typeof globalThis.fetch>[0],
  init: Parameters<typeof globalThis.fetch>[1],
): string {
  const request = input instanceof Request ? input : null;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const url = new URL(request?.url ?? String(input), TEST_ORIGIN);
  return `${method} ${url.pathname}${url.search}`;
}

/** Nock's error when no interceptor answers a request. */
function isUnanswered(error: unknown): boolean {
  for (let cause = error, depth = 0; depth < 3; depth += 1) {
    const { code, name } = (cause ?? {}) as { code?: unknown; name?: unknown };
    if (code === "ERR_NOCK_NO_MATCH" || name === "NetConnectNotAllowedError") {
      return true;
    }
    cause = (cause as { cause?: unknown } | null)?.cause;
    if (cause === undefined) {
      return false;
    }
  }
  return false;
}

type ApiEntries = Record<
  string,
  { readonly status?: string; readonly endpointName?: string } | undefined
>;

type ApiSlice = {
  readonly config?: { readonly reducerPath?: unknown };
  readonly queries?: ApiEntries;
  readonly mutations?: ApiEntries;
};

function pendingEntries(
  entries: ApiEntries | undefined,
  name: (key: string, endpointName: string | undefined) => string,
): string[] {
  return Object.entries(entries ?? {})
    .filter(([, entry]) => entry?.status === "pending")
    .map(([key, entry]) => name(key, entry?.endpointName));
}

/** RTK Query requests still pending, in every API slice of the state. */
function pendingApiRequests(state: unknown): string[] {
  return Object.entries((state ?? {}) as Record<string, unknown>).flatMap(
    ([key, value]) => {
      const slice = value as ApiSlice | null;
      if (slice?.config?.reducerPath !== key) {
        return [];
      }
      return [
        ...pendingEntries(slice.queries, (cacheKey) => `query ${cacheKey}`),
        ...pendingEntries(
          slice.mutations,
          (id, endpointName) => `mutation ${endpointName ?? id}`,
        ),
      ];
    },
  );
}

export function createTestHarness<
  Tree extends RouteTree,
  Store extends HarnessStore,
>(config: HarnessConfig<Tree, Store>): TestHarness<Tree, Store> {
  nock.disableNetConnect();
  const defaultTimeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let disposed = false;
  const unmatched: string[] = [];
  const onUnmatched = new Set<() => void>();
  const inFlight = new Map<number, string>();
  let nextRequestId = 0;

  // Unanswered requests are noticed in this store's own fetch, not through
  // Nock's global "no match" event, so a request from another test's store
  // (one still running after its test ended, or one running alongside) is
  // never blamed on this test.
  const baseFetch = globalThis.fetch.bind(globalThis);
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const label = describeRequest(input, init);
    if (disposed) {
      throw new TypeError(
        `The test has finished, so its store can no longer reach the network: ${label}`,
      );
    }
    nextRequestId += 1;
    const id = nextRequestId;
    inFlight.set(id, label);
    try {
      return await baseFetch(input, init);
    } catch (error) {
      if (isUnanswered(error)) {
        unmatched.push(label);
        for (const notify of onUnmatched) {
          notify();
        }
      }
      throw error;
    } finally {
      inFlight.delete(id);
    }
  };

  const live = createFakeLiveClient();
  const recorder = createReduxRecorder({
    storage: null,
    limits: { memoryLines: 20_000, retroActions: 20_000 },
  });
  const router = config.createRouter();
  const store = config.createStore({
    router,
    origin: TEST_ORIGIN,
    fetch,
    live,
    recorder,
  });
  const http = nock(TEST_ORIGIN);
  const capture = (): string => recorder.captureNow().text;
  const actions = (): string[] => actionTypes(capture());
  const withRecentActions = (error: unknown): unknown => {
    if (!(error instanceof Error)) {
      return error;
    }
    const recent = actions().slice(-30);
    error.message += `\n\nThe last ${recent.length} actions, oldest first (call app.capture() for payloads and state):\n${recent.map((type) => `  ${type}`).join("\n")}`;
    return error;
  };
  const dispatch = (action: unknown): unknown =>
    (store.dispatch as (a: unknown) => unknown)(action);
  const getState = (): ReturnType<Store["getState"]> =>
    store.getState() as ReturnType<Store["getState"]>;

  const expectState: TestHarness<Tree, Store>["expectState"] = (
    assertion,
    options = {},
  ) => {
    const attempt = (): unknown => {
      try {
        assertion(getState());
        return null;
      } catch (error) {
        return error;
      }
    };
    if (unmatched.length > 0) {
      return Promise.reject(unexpectedRequestError(unmatched));
    }
    if (attempt() === null) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      let unsubscribe = (): void => undefined;
      const onRequestUnanswered = (): void => {
        finish(unexpectedRequestError(unmatched));
      };
      const finish = (error: unknown): void => {
        realClearTimeout(timer);
        unsubscribe();
        onUnmatched.delete(onRequestUnanswered);
        if (error === null) {
          resolve();
        } else {
          reject(error);
        }
      };
      const timer = realSetTimeout(() => {
        const error = attempt();
        finish(error === null ? null : withRecentActions(error));
      }, options.timeoutMs ?? defaultTimeoutMs);
      onUnmatched.add(onRequestUnanswered);
      unsubscribe = store.subscribe(() => {
        if (attempt() === null) {
          finish(null);
        }
      });
    });
  };

  const settle: TestHarness<Tree, Store>["settle"] = async (options = {}) => {
    const limit = options.timeoutMs ?? defaultTimeoutMs;
    const started = realNow();
    let quiet = 0;
    while (quiet < QUIET_TURNS) {
      await nextTurn();
      if (unmatched.length > 0) {
        throw unexpectedRequestError(unmatched);
      }
      const waiting = [...inFlight.values(), ...pendingApiRequests(getState())];
      if (waiting.length === 0) {
        quiet += 1;
        continue;
      }
      quiet = 0;
      if (realNow() - started > limit) {
        throw withRecentActions(
          new Error(
            `The store's requests were still waiting for replies after ${limit} ms:\n${waiting.map((w) => `  ${w}`).join("\n")}`,
          ),
        );
      }
    }
  };

  return {
    store,
    router,
    dispatch: dispatch as Store["dispatch"],
    getState,
    navigate: async (name, ...args) =>
      (await dispatch(router.navigate(name, ...args))) as NavigationResult,
    navigateToUrl: async (url) =>
      (await dispatch(router.navigateToUrl(url))) as NavigationResult,
    expectState,
    settle,
    http,
    live,
    capture,
    actions,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      live.closeAll();
      const unused = http.pendingMocks();
      nock.cleanAll();
      nock.enableNetConnect();
      const problems: string[] = [];
      if (unmatched.length > 0) {
        problems.push(unexpectedRequestError(unmatched).message);
      }
      if (unused.length > 0) {
        problems.push(
          `The test set up responses the app never asked for (mark one .optionally() if that is expected, or wait for it with settle() or expectState):\n${unused.map((mock) => `  ${mock}`).join("\n")}`,
        );
      }
      if (problems.length > 0) {
        throw new Error(problems.join("\n\n"));
      }
    },
  };
}
