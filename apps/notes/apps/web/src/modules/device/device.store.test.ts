import { describe, expect, it, onTestFinished } from "vitest";

import { selectRouteResolution } from "../../requirements.ts";
import { problem, session } from "../../test/fixtures.ts";
import { createAppTestHarness } from "../../test/harness.ts";
import { signOut } from "../session/public.ts";
import {
  decideDevice,
  deviceForm,
  deviceFormTarget,
  selectCheckedCode,
  selectDecision,
  selectDecisionError,
  selectSendingDecision,
} from "./redux.ts";

const CODE = "WDJBMJHT";
const checked = { userCode: CODE, clientId: "keel-notes-cli" };

function harness() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  return app;
}

/** The device page, signed in, opened from the link a command line printed. */
async function onDevice(query: { user_code?: string } = { user_code: CODE }) {
  const app = harness();
  await app.navigate("device", { query });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({ status: "ready" });
  });
  return app;
}

/** The device page with the code checked, waiting for the person to decide. */
async function confirming() {
  const app = await onDevice();
  app.http
    .post("/api/session/device/check", { userCode: CODE })
    .matchHeader("x-csrf-token", "csrf-1")
    .reply(200, checked);
  app.dispatch(deviceForm.actions.submit());
  await app.expectState((state) => {
    expect(selectCheckedCode(state)).toBe(CODE);
  });
  return app;
}

describe("connecting a command line", () => {
  it("fills the code from the link and waits for the person to check it", async () => {
    const app = await onDevice();

    expect(deviceFormTarget.selectors.value("userCode")(app.getState())).toBe(
      CODE,
    );
    expect(selectCheckedCode(app.getState())).toBeNull();
  });

  it("sends a signed-out person to sign in, and back to the code afterwards", async () => {
    const app = createAppTestHarness();
    onTestFinished(() => app.dispose());
    app.http
      .get("/api/session")
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));

    await app.navigate("device", { query: { user_code: CODE } });

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("signIn");
      expect(state.router.current?.query).toEqual({
        returnTo: `/device?user_code=${CODE}`,
      });
    });
  });

  it("asks for a code before sending anything", async () => {
    const app = await onDevice({});

    app.dispatch(deviceForm.actions.submit());

    await app.expectState((state) => {
      expect(deviceFormTarget.selectors.error("userCode")(state)).toBe(
        "Enter the code shown in your terminal.",
      );
    });
  });

  it("says why a code was refused", async () => {
    const app = await onDevice();
    app.http
      .post("/api/session/device/check")
      .reply(...problem(404, "not_found", "No request has that code."));

    app.dispatch(deviceForm.actions.submit());

    await app.expectState((state) => {
      expect(deviceFormTarget.selectors.submitError(state)).toBe(
        "No request has that code.",
      );
    });
    expect(selectCheckedCode(app.getState())).toBeNull();
  });

  it.each(["approve", "deny"] as const)(
    "sends the person's decision to %s once",
    async (decision) => {
      const app = await confirming();
      app.http
        .post(`/api/session/device/${decision}`, { userCode: CODE })
        .matchHeader("x-csrf-token", "csrf-1")
        .delay(20)
        .reply(204);

      void app.dispatch(decideDevice(decision));
      expect(selectSendingDecision(app.getState())).toBe(decision);
      // A second press, of either button, while the first is out sends nothing.
      void app.dispatch(decideDevice(decision));
      void app.dispatch(
        decideDevice(decision === "approve" ? "deny" : "approve"),
      );

      await app.expectState((state) => {
        expect(selectDecision(state)).toBe(decision);
      });
    },
  );

  it("keeps the code on screen when the decision fails, so it can be sent again", async () => {
    const app = await confirming();
    app.http
      .post("/api/session/device/approve")
      .reply(...problem(400, "expired_token", "That code has expired."));

    await app.dispatch(decideDevice("approve"));

    expect(selectDecisionError(app.getState())).toBe("That code has expired.");
    expect(selectCheckedCode(app.getState())).toBe(CODE);
    expect(selectSendingDecision(app.getState())).toBeNull();
  });

  it("starts again for another link", async () => {
    const app = await confirming();

    await app.navigate("device", { query: { user_code: "QRSTVWXZ" } });

    await app.expectState((state) => {
      expect(selectCheckedCode(state)).toBeNull();
      expect(deviceFormTarget.selectors.value("userCode")(state)).toBe(
        "QRSTVWXZ",
      );
    });
  });

  it("forgets the code when the person leaves the page", async () => {
    const app = await confirming();
    app.http.get("/api/access-tokens").reply(200, { items: [] });

    await app.navigate("accessTokens");
    await app.settle();

    await app.expectState((state) => {
      expect(selectCheckedCode(state)).toBeNull();
      expect(deviceFormTarget.selectors.value("userCode")(state)).toBe("");
    });
  });

  it("forgets the code on sign-out", async () => {
    const app = await confirming();
    app.http.delete("/api/session").reply(204);

    await app.dispatch(signOut());

    expect(selectCheckedCode(app.getState())).toBeNull();
    expect(deviceFormTarget.selectors.value("userCode")(app.getState())).toBe(
      "",
    );
    expect(app.getState().router.current?.name).toBe("signIn");
  });
});
