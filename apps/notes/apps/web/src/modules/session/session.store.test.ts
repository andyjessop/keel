import { describe, expect, it, onTestFinished } from "vitest";

import { selectRouteResolution } from "../../requirements.ts";
import { notes, problem, session } from "../../test/fixtures.ts";
import { createAppTestHarness } from "../../test/harness.ts";
import {
  selectSignOutError,
  signInForm,
  signInFormTarget,
  signOut,
} from "./redux.ts";

function harness() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  return app;
}

describe("signing in", () => {
  it("sends a signed-out user to sign in, remembering where they were going", async () => {
    const app = harness();
    app.http
      .get("/api/session")
      .reply(401, problem(401, "UNAUTHENTICATED", ""));

    await app.navigate("notes", { query: { sort: "title" } });

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("signIn");
      expect(state.router.current?.query).toEqual({
        returnTo: "/notes?sort=title",
      });
    });
  });

  it("asks for an email address when the email is left empty", async () => {
    const app = harness();
    await app.navigate("signIn");

    app.dispatch(signInForm.actions.fieldBlurred("email"));

    await app.expectState((state) => {
      expect(signInFormTarget.selectors.error("email")(state)).toBe(
        "Enter your email address.",
      );
    });
  });

  it("signs in and returns to where the user was going", async () => {
    const app = harness();
    app.http
      .get("/api/session")
      .reply(401, problem(401, "UNAUTHENTICATED", ""));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(state.router.current?.name).toBe("signIn"),
    );

    app.http
      .post("/api/session", { email: "ada@example.com", password: "pw" })
      .reply(200, session);
    app.http.get("/api/session").reply(200, session);
    app.live.push("/v1/live/notes", notes);
    app.dispatch(signInForm.actions.fieldChanged("email", "ada@example.com"));
    app.dispatch(signInForm.actions.fieldChanged("password", "pw"));
    app.dispatch(signInForm.actions.submit());

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
    });
  });

  it("shows the server's message when sign-in is refused, and a fallback for a code", async () => {
    const app = harness();
    await app.navigate("signIn");
    app.dispatch(signInForm.actions.fieldChanged("email", "ada@example.com"));
    app.dispatch(signInForm.actions.fieldChanged("password", "wrong"));

    app.http
      .post("/api/session")
      .reply(
        401,
        problem(401, "BAD_CREDENTIALS", "That email and password don't match."),
      );
    app.dispatch(signInForm.actions.submit());
    await app.expectState((state) => {
      expect(signInFormTarget.selectors.submitError(state)).toBe(
        "That email and password don't match.",
      );
    });

    app.http
      .post("/api/session")
      .reply(500, problem(500, "INTERNAL", "INTERNAL"));
    app.dispatch(signInForm.actions.submit());
    await app.expectState((state) => {
      expect(signInFormTarget.selectors.submitError(state)).toBe(
        "You could not be signed in.",
      );
    });
  });
});

describe("signing out", () => {
  async function signedInOnNotes() {
    const app = harness();
    app.http.get("/api/session").reply(200, session);
    app.live.push("/v1/live/notes", notes);
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );
    return app;
  }

  it("signs out, then loads a fresh sign-in page in place of this one", async () => {
    const app = await signedInOnNotes();
    app.http
      .delete("/api/session")
      .matchHeader("x-csrf-token", session.csrfToken)
      .reply(204);

    app.dispatch(signOut());

    await app.expectState((state) => {
      expect(state.router.departure).toEqual({
        url: "/sign-in",
        history: "replace",
      });
    });
    expect(app.actions()).toContain("@@keel/router/LEAVE");
  });

  it("stays on the page and says so when signing out fails", async () => {
    const app = await signedInOnNotes();
    app.http
      .delete("/api/session")
      .reply(500, problem(500, "INTERNAL", "INTERNAL"));

    app.dispatch(signOut());

    await app.expectState((state) => {
      expect(selectSignOutError(state)).toBe("You could not be signed out.");
    });
    expect(app.getState().router.departure).toBeNull();
    expect(app.getState().router.current?.name).toBe("notes");
  });
});
