import { expect, it, onTestFinished } from "vitest";

import { selectRouteResolution } from "./requirements.ts";
import { selectRouteName } from "./router.ts";
import { createAppTestHarness } from "./test/harness.ts";

it("shows the not-found page for an unknown address", async () => {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());

  await app.navigateToUrl("/no-such-page");

  await app.expectState((state) => {
    expect(selectRouteName(state)).toBe("notFound");
    expect(selectRouteResolution(state)).toEqual({ status: "ready" });
  });
});
