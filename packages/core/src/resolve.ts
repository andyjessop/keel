/**
 * Route resolution: each route declares what it needs before its page shows,
 * and one selector derives from state whether the route is pending, ready,
 * redirecting or failed. A middleware starts what the committed route needs
 * and releases what it no longer needs.
 */

import type { RouteName, RouteTree } from "@keel/router";
import type { Middleware, UnknownAction } from "@reduxjs/toolkit";

import { isRequestError, userFacingDetail } from "./errors.ts";

export type FailureReason = "not-found" | "forbidden" | "unavailable" | "error";

export type Resolution =
  | { readonly status: "pending" }
  | { readonly status: "ready" }
  | { readonly status: "redirect"; readonly to: UnknownAction }
  | {
      readonly status: "failed";
      readonly reason: FailureReason;
      readonly message: string;
    };

/** The committed route, as requirements see it. */
export interface ResolvedRoute {
  readonly name: string;
  readonly url: string;
  readonly params: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, unknown>>;
}

const PENDING: Resolution = Object.freeze({ status: "pending" });
const READY: Resolution = Object.freeze({ status: "ready" });

export function pending(): Resolution {
  return PENDING;
}

export function ready(): Resolution {
  return READY;
}

/** Send the user elsewhere. Pass a `router.replace(...)` action so Back doesn't return here. */
export function redirect(to: UnknownAction): Resolution {
  return { status: "redirect", to };
}

export function failed(reason: FailureReason, message: string): Resolution {
  return { status: "failed", reason, message };
}

/**
 * One thing a route needs. `start` returns the action that begins loading it,
 * and `check` reads state and says whether the need is met. `check` must be a
 * pure, cheap lookup: it runs whenever the state it reads changes.
 */
export interface Requirement<State> {
  readonly start?: (route: ResolvedRoute) => unknown;
  /** Requirements whose start keys match share one subscription. */
  readonly startKey?: (route: ResolvedRoute) => string;
  readonly check: (state: State, route: ResolvedRoute) => Resolution;
}

let nextRequirementId = 0;
const requirementIds = new WeakMap<object, number>();

function defaultStartKey(requirementValue: object): string {
  let id = requirementIds.get(requirementValue);
  if (id === undefined) {
    nextRequirementId += 1;
    id = nextRequirementId;
    requirementIds.set(requirementValue, id);
  }
  return `requirement:${id}`;
}

/** A custom requirement, for needs the `query`, `exists` and `prefetch` helpers don't cover. */
export function requirement<State>(
  definition: Requirement<State>,
): Requirement<State> {
  return definition;
}

/** The parts of an RTK Query query endpoint that requirements use. */
export interface QueryEndpointLike<Arg, Data> {
  readonly name: string;
  initiate(arg: Arg): unknown;
  select(arg: Arg): (state: never) => {
    readonly data?: Data;
    readonly error?: unknown;
    readonly isUninitialized: boolean;
    readonly isLoading: boolean;
    readonly isError: boolean;
  };
}

/** Maps a failed request's HTTP status to a failure reason. */
export function failureReasonFor(status: number): FailureReason {
  if (status === 404) {
    return "not-found";
  }
  if (status === 401 || status === 403) {
    return "forbidden";
  }
  if (status === 503) {
    return "unavailable";
  }
  return "error";
}

type ArgOf<Arg> = (route: ResolvedRoute) => Arg;

function endpointAccess<Arg, Data>(
  endpoint: QueryEndpointLike<Arg, Data>,
  argOf: ArgOf<Arg> | undefined,
): {
  arg: (route: ResolvedRoute) => Arg;
  key: (route: ResolvedRoute) => string;
  result: (
    state: unknown,
    route: ResolvedRoute,
  ) => ReturnType<ReturnType<QueryEndpointLike<Arg, Data>["select"]>>;
} {
  const selectors = new Map<
    string,
    ReturnType<QueryEndpointLike<Arg, Data>["select"]>
  >();
  const arg = (route: ResolvedRoute): Arg =>
    argOf ? argOf(route) : (undefined as Arg);
  const key = (route: ResolvedRoute): string =>
    `${endpoint.name}:${JSON.stringify(arg(route) ?? null)}`;
  return {
    arg,
    key,
    result: (state, route) => {
      const cacheKey = key(route);
      let selector = selectors.get(cacheKey);
      if (selector === undefined) {
        selector = endpoint.select(arg(route));
        selectors.set(cacheKey, selector);
      }
      // RTK Query selectors are typed against the app's root state, which this package can't name.
      return selector(state as never);
    },
  };
}

/** HTTP statuses that mean the data is gone or forbidden, even if older data is still cached. */
const TERMINAL_STATUSES = new Set([401, 403, 404]);

function loadResolution(
  result: {
    readonly data?: unknown;
    readonly error?: unknown;
    readonly isError: boolean;
  },
  message: string,
): Resolution | null {
  const error = result.isError ? result.error : undefined;
  const terminal = isRequestError(error) && TERMINAL_STATUSES.has(error.status);
  if (result.data !== undefined && !terminal) {
    // Keep showing data the app already has when a refresh fails for a transient reason.
    return null;
  }
  if (result.isError) {
    return isRequestError(error)
      ? failed(
          failureReasonFor(error.status),
          userFacingDetail(error.detail, message),
        )
      : failed("error", message);
  }
  return PENDING;
}

/** The route needs this query's data loaded. Load failures become a `failed` resolution. */
export function query<Arg, Data, State = unknown>(
  endpoint: QueryEndpointLike<Arg, Data>,
  options: { readonly arg?: ArgOf<Arg>; readonly message: string },
): Requirement<State> {
  const access = endpointAccess(endpoint, options.arg);
  return {
    start: (route) => endpoint.initiate(access.arg(route)),
    startKey: access.key,
    check: (state, route) =>
      loadResolution(access.result(state, route), options.message) ?? READY,
  };
}

/**
 * The resource the URL names must be in a list the route loads. Judged from
 * the list, never from a detail request.
 */
export function exists<Arg, Data, State = unknown>(
  endpoint: QueryEndpointLike<Arg, Data>,
  options: {
    readonly arg?: ArgOf<Arg>;
    readonly id: (route: ResolvedRoute) => string;
    readonly has: (data: Data, id: string) => boolean;
    /** Shown when the resource isn't in the list. */
    readonly message: string;
    /** Shown when the list itself fails to load. Defaults to `message`. */
    readonly loadMessage?: string;
  },
): Requirement<State> {
  const access = endpointAccess(endpoint, options.arg);
  return {
    start: (route) => endpoint.initiate(access.arg(route)),
    startKey: access.key,
    check: (state, route) => {
      const result = access.result(state, route);
      const loading = loadResolution(
        result,
        options.loadMessage ?? options.message,
      );
      if (loading !== null) {
        return loading;
      }
      return options.has(result.data as Data, options.id(route))
        ? READY
        : failed("not-found", options.message);
    },
  };
}

/** Start loading this query for the route's lifetime, without waiting for it. */
export function prefetch<Arg, Data, State = unknown>(
  endpoint: QueryEndpointLike<Arg, Data>,
  options: { readonly arg?: ArgOf<Arg> } = {},
): Requirement<State> {
  const access = endpointAccess(endpoint, options.arg);
  return {
    start: (route) => endpoint.initiate(access.arg(route)),
    startKey: access.key,
    check: () => READY,
  };
}

export interface RequirementMap<State> {
  /** The route's requirements, parents first: `a.b` gets those of `a`, then its own. */
  forRoute(name: string): readonly Requirement<State>[];
}

/** Maps route names to requirements. Child routes inherit their parents' requirements. */
export function defineRequirements<Tree extends RouteTree, State>(
  map: Partial<Record<RouteName<Tree>, readonly Requirement<State>[]>>,
): RequirementMap<State> {
  const entries = map as Partial<Record<string, readonly Requirement<State>[]>>;
  const cache = new Map<string, readonly Requirement<State>[]>();
  return {
    forRoute(name) {
      let found = cache.get(name);
      if (found === undefined) {
        const parts = name.split(".");
        found = parts.flatMap(
          (_part, index) => entries[parts.slice(0, index + 1).join(".")] ?? [],
        );
        cache.set(name, found);
      }
      return found;
    },
  };
}

interface Subscription {
  unsubscribe(): void;
}

function isSubscription(value: unknown): value is Subscription {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as Partial<Subscription>).unsubscribe === "function"
  );
}

export interface Resolver<State> {
  /** Add to the store's middleware, after the API and router middleware. */
  readonly middleware: Middleware;
  /** The current route's resolution. Returns the same object while the answer doesn't change. */
  readonly select: (state: State) => Resolution;
  /** The committed route's name, or null before the first commit. */
  readonly selectRouteName: (state: State) => string | null;
}

function isApiReset(action: unknown): boolean {
  const type = (action as { type?: unknown }).type;
  return typeof type === "string" && type.endsWith("/resetApiState");
}

/**
 * Runs `task` in a microtask: after the dispatch in progress, and every
 * middleware it passes through, has returned, but before any timer or I/O.
 * A resolved promise is used rather than `queueMicrotask`, because a test
 * that fakes timers can fake `queueMicrotask` too, but never promises.
 */
function afterThisDispatch(task: () => void): void {
  void Promise.resolve().then(task);
}

interface RouterSlice {
  readonly current: ResolvedRoute | null;
}

/**
 * Binds requirements to the app's router state.
 *
 * ```ts
 * export const resolver = createResolver<AppRootState>({ requirements });
 * export const selectRouteResolution = resolver.select;
 * ```
 */
export function createResolver<State>(config: {
  readonly requirements: RequirementMap<State>;
  /** Where the router's state is. Defaults to `state.router`. */
  readonly selectRouterState?: (state: State) => RouterSlice;
}): Resolver<State> {
  const routerState =
    config.selectRouterState ??
    ((state: State): RouterSlice => (state as { router: RouterSlice }).router);
  let lastNonConstant: Resolution | null = null;
  let lastNonConstantJson = "";

  const stable = (resolution: Resolution): Resolution => {
    if (resolution === PENDING || resolution === READY) {
      return resolution;
    }
    const json = JSON.stringify(resolution);
    if (lastNonConstant !== null && json === lastNonConstantJson) {
      return lastNonConstant;
    }
    lastNonConstant = resolution;
    lastNonConstantJson = json;
    return resolution;
  };

  const select = (state: State): Resolution => {
    const route = routerState(state).current;
    if (route === null) {
      return PENDING;
    }
    for (const need of config.requirements.forRoute(route.name)) {
      const result = need.check(state, route);
      if (result.status !== "ready") {
        return stable(result);
      }
    }
    return READY;
  };

  const wantedFor = (
    route: ResolvedRoute | null,
  ): Map<string, Requirement<State>> => {
    const wanted = new Map<string, Requirement<State>>();
    if (route === null) {
      return wanted;
    }
    for (const need of config.requirements.forRoute(route.name)) {
      if (need.start) {
        wanted.set(need.startKey?.(route) ?? defaultStartKey(need), need);
      }
    }
    return wanted;
  };

  const middleware: Middleware = (api) => {
    const held = new Map<string, Subscription | null>();
    let lastRoute: ResolvedRoute | null | undefined;
    let redirected: string | null = null;

    const start = (
      key: string,
      need: Requirement<State>,
      route: ResolvedRoute,
    ): void => {
      // Mark it held before dispatching, because the dispatch re-enters this middleware.
      held.set(key, null);
      const action = need.start?.(route);
      const result =
        action === undefined
          ? undefined
          : api.dispatch(action as UnknownAction);
      held.set(key, isSubscription(result) ? result : null);
    };

    const sync = (route: ResolvedRoute | null): void => {
      const wanted = wantedFor(route);
      for (const [key, subscription] of held) {
        if (!wanted.has(key)) {
          subscription?.unsubscribe();
          held.delete(key);
        }
      }
      for (const [key, need] of wanted) {
        if (route !== null && !held.has(key)) {
          start(key, need, route);
        }
      }
    };

    const followRedirect = (): void => {
      const resolution = select(api.getState() as State);
      if (resolution.status !== "redirect") {
        return;
      }
      const id = JSON.stringify(resolution.to);
      if (redirected !== id) {
        redirected = id;
        api.dispatch(resolution.to);
      }
    };

    const resync = (): void => {
      const route = routerState(api.getState() as State).current;
      if (route !== lastRoute) {
        lastRoute = route;
        redirected = null;
        sync(route);
      }
      followRedirect();
    };

    // True from an API reset until the route's needs have been started again.
    let restartPending = false;

    return (next) => (action) => {
      const result = next(action);
      if (isApiReset(action)) {
        // The API dropped every subscription, so forget them now. Start the
        // route's needs again only once the reset has left RTK Query's own
        // middleware, which runs its handlers after this middleware returns:
        // one of them aborts every running query, and would abort any started
        // here. Until then nothing is started, so a navigation dispatched in
        // the meantime is picked up by the restart too.
        held.clear();
        lastRoute = undefined;
        if (!restartPending) {
          restartPending = true;
          afterThisDispatch(() => {
            restartPending = false;
            resync();
          });
        }
        return result;
      }
      if (!restartPending) {
        resync();
      }
      return result;
    };
  };

  return {
    middleware,
    select,
    selectRouteName: (state) => routerState(state).current?.name ?? null,
  };
}
