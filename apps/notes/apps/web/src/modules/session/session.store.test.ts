import { describe, expect, it, onTestFinished } from "vitest";
import { selectRouteResolution } from "../../requirements.ts";
import { notes, problem, session } from "../../test/fixtures.ts";
import {
  createAppTestHarness,
  withPersonalNotebook,
} from "../../test/harness.ts";
import {
  selectSignOutError,
  signInForm,
  signInFormTarget,
  signOut,
  signUpForm,
  signUpFormTarget,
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
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    // The list and the notebooks start loading at the same moment as the session check, and are refused too.
    app.http
      .get("/api/notes")
      .optionally()
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    app.http
      .get("/api/notebooks")
      .optionally()
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));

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
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    // The list and the notebooks start loading at the same moment as the session check, and are refused too.
    app.http
      .get("/api/notes")
      .optionally()
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    app.http
      .get("/api/notebooks")
      .optionally()
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(state.router.current?.name).toBe("signIn"),
    );

    app.http
      .post("/api/session", { email: "ada@example.com", password: "pw" })
      .reply(200, session);
    app.http.get("/api/session").reply(200, session);
    app.http.get("/api/notes").reply(200, notes);
    withPersonalNotebook(app);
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
        ...problem(
          401,
          "BAD_CREDENTIALS",
          "That email and password don't match.",
        ),
      );
    app.dispatch(signInForm.actions.submit());
    await app.expectState((state) => {
      expect(signInFormTarget.selectors.submitError(state)).toBe(
        "That email and password don't match.",
      );
    });

    app.http
      .post("/api/session")
      .reply(...problem(500, "internal_error", "INTERNAL"));
    app.dispatch(signInForm.actions.submit());
    await app.expectState((state) => {
      expect(signInFormTarget.selectors.submitError(state)).toBe(
        "You could not be signed in.",
      );
    });
  });
});

describe("creating an account", () => {
  it("asks for a name, an email address and a password of at least eight characters", async () => {
    const app = harness();
    await app.navigate("signUp");

    app.dispatch(signUpForm.actions.fieldChanged("password", "short"));
    app.dispatch(signUpForm.actions.submit());

    await app.expectState((state) => {
      expect(signUpFormTarget.selectors.error("name")(state)).toBe(
        "Enter your name.",
      );
      expect(signUpFormTarget.selectors.error("email")(state)).toBe(
        "Enter your email address.",
      );
      expect(signUpFormTarget.selectors.error("password")(state)).toBe(
        "Use at least 8 characters.",
      );
    });
  });

  it("creates the account, starts the session and opens the notes", async () => {
    const app = harness();
    await app.navigate("signUp");
    app.dispatch(signUpForm.actions.fieldChanged("name", "Grace"));
    app.dispatch(signUpForm.actions.fieldChanged("email", "grace@example.com"));
    app.dispatch(signUpForm.actions.fieldChanged("password", "correct-horse"));

    app.http
      .post("/api/session/sign-up", {
        name: "Grace",
        email: "grace@example.com",
        password: "correct-horse",
      })
      .reply(201, { user: { id: "u2", name: "Grace" }, csrfToken: "csrf-2" });
    app.http
      .get("/api/session")
      .reply(200, { user: { id: "u2", name: "Grace" }, csrfToken: "csrf-2" });
    app.http.get("/api/notes").reply(200, { items: [], nextCursor: null });
    withPersonalNotebook(app);
    app.dispatch(signUpForm.actions.submit());

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
      expect(state.session.csrfToken).toBe("csrf-2");
    });
  });

  it("says so when the email already has an account, and keeps what was typed", async () => {
    const app = harness();
    await app.navigate("signUp");
    app.dispatch(signUpForm.actions.fieldChanged("name", "Grace"));
    app.dispatch(signUpForm.actions.fieldChanged("email", "ada@example.com"));
    app.dispatch(signUpForm.actions.fieldChanged("password", "correct-horse"));

    app.http
      .post("/api/session/sign-up")
      .reply(
        ...problem(
          409,
          "email_taken",
          "An account with that email already exists.",
        ),
      );
    app.dispatch(signUpForm.actions.submit());

    await app.expectState((state) => {
      expect(signUpFormTarget.selectors.submitError(state)).toBe(
        "An account with that email already exists.",
      );
    });
    expect(signUpFormTarget.selectors.value("email")(app.getState())).toBe(
      "ada@example.com",
    );
  });
});

describe("signing out", () => {
  async function signedInOnNotes() {
    const app = harness();
    app.http.get("/api/session").reply(200, session);
    app.http.get("/api/notes").reply(200, notes);
    withPersonalNotebook(app);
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
      .reply(...problem(500, "internal_error", "INTERNAL"));

    app.dispatch(signOut());

    await app.expectState((state) => {
      expect(selectSignOutError(state)).toBe("You could not be signed out.");
    });
    expect(app.getState().router.departure).toBeNull();
    expect(app.getState().router.current?.name).toBe("notes");
  });
});
