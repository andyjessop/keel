/**
 * The store test harness. A store test runs the app's production store and
 * router in Node, with only the outside world replaced: HTTP goes to Nock,
 * live sockets go to a fake client, and the origin is fixed. Any request a
 * test didn't set up fails the test.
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

/** What the harness passes to the app's `createAppStore`. */
export interface TestStoreOptions<Router> {
  readonly router: Router;
  readonly origin: string;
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
   * last assertion error after `timeoutMs` (default 2000), or straight away if
   * the app made a request nothing was set up to answer.
   */
  expectState(
    assertion: (state: ReturnType<Store["getState"]>) => void,
    options?: { readonly timeoutMs?: number },
  ): Promise<void>;
  /** A Nock scope for the test origin: `app.http.get("/api/notes").reply(200, body)`. */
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
  /** Stops HTTP interception and closes sockets. Throws if any request went unanswered. */
  dispose(): void;
}

function unexpectedRequestError(requests: readonly string[]): Error {
  return new Error(
    `The app made requests the test didn't set up:\n${requests.map((r) => `  ${r}`).join("\n")}`,
  );
}

export function createTestHarness<
  Tree extends RouteTree,
  Store extends HarnessStore,
>(config: HarnessConfig<Tree, Store>): TestHarness<Tree, Store> {
  nock.disableNetConnect();
  const unmatched: string[] = [];
  const onNoMatch = (request: { method?: string; path?: string }): void => {
    unmatched.push(`${request.method ?? "?"} ${request.path ?? "?"}`);
  };
  nock.emitter.on("no match", onNoMatch);

  const live = createFakeLiveClient();
  const recorder = createReduxRecorder({
    storage: null,
    limits: { memoryLines: 20_000, retroActions: 20_000 },
  });
  const router = config.createRouter();
  const store = config.createStore({
    router,
    origin: TEST_ORIGIN,
    fetch: globalThis.fetch.bind(globalThis),
    live,
    recorder,
  });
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
    if (attempt() === null) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      let unsubscribe = (): void => undefined;
      const finish = (error: unknown): void => {
        clearTimeout(timer);
        unsubscribe();
        if (error === null) {
          resolve();
        } else {
          reject(error);
        }
      };
      const timer = setTimeout(() => {
        const error = attempt();
        finish(error === null ? null : withRecentActions(error));
      }, options.timeoutMs ?? 2000);
      unsubscribe = store.subscribe(() => {
        if (unmatched.length > 0) {
          finish(unexpectedRequestError(unmatched));
          return;
        }
        if (attempt() === null) {
          finish(null);
        }
      });
    });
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
    http: nock(TEST_ORIGIN),
    live,
    capture,
    actions,
    dispose() {
      live.closeAll();
      nock.emitter.removeListener("no match", onNoMatch);
      nock.cleanAll();
      nock.enableNetConnect();
      if (unmatched.length > 0) {
        throw unexpectedRequestError(unmatched);
      }
    },
  };
}
