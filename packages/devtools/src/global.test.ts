import { configureStore } from "@reduxjs/toolkit";
import { describe, expect, it } from "vitest";

import { installDevtoolsGlobal } from "./global.ts";
import { createReduxRecorder } from "./redux-recorder.ts";

describe("installDevtoolsGlobal", () => {
  it("exposes the store's actions, capture and state on globalThis", () => {
    const recorder = createReduxRecorder({ storage: null });
    const store = configureStore({
      reducer: (
        state: { count: number } = { count: 0 },
        action: { type: string },
      ) =>
        action.type === "counter/incremented"
          ? { count: state.count + 1 }
          : state,
      enhancers: (getDefault) => getDefault().concat(recorder.enhancer),
    });
    installDevtoolsGlobal(recorder, "keelTest");
    store.dispatch({ type: "counter/incremented" });

    const keel = (
      globalThis as unknown as {
        keelTest: ReturnType<typeof installDevtoolsGlobal>;
      }
    ).keelTest;
    expect(keel.actions()).toContain("counter/incremented");
    expect(keel.state()).toEqual({ count: 1 });
    expect(keel.capture()).toContain('"a":"counter/incremented"');
  });
});
