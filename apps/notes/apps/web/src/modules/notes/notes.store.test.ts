import { describe, expect, it, onTestFinished, vi } from "vitest";

import { selectRouteResolution } from "../../requirements.ts";
import { router } from "../../router.ts";
import { notes, problem, session } from "../../test/fixtures.ts";
import { createAppTestHarness } from "../../test/harness.ts";
import {
  archiveNote,
  selectArchiveError,
  selectNoteIds,
  selectNoteTitle,
} from "./redux/catalogue.ts";
import { noteForm, noteFormTarget } from "./redux/editor.ts";

function signedIn() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  app.live.push("/v1/live/notes", notes);
  return app;
}

describe("the notes list", () => {
  it("shows the notes, newest first, and sorts by title when asked", async () => {
    const app = signedIn();
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
    });

    app.dispatch(router.patchQuery("notes", { sort: "title" }));

    expect(app.getState().router.current?.query).toEqual({ sort: "title" });
    // "Apples" (n1, older) sorts before "Shopping" (n2, newer) by title.
    expect(selectNoteIds(app.getState())).toEqual(["n1", "n2"]);
    expect(selectNoteTitle(app.getState(), "n1")).toBe("Apples");
  });

  it("follows the live list as notes change", async () => {
    const app = signedIn();
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toHaveLength(2),
    );

    app.live.push("/v1/live/notes", { items: [notes.items[0]] });

    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n1"]),
    );
  });

  it("reconnects the live list after the connection drops", async () => {
    const app = signedIn();
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );
    vi.useFakeTimers();
    try {
      app.live.close("/v1/live/notes", 1006);
      await app.settle();
      expect(app.live.isOpen("/v1/live/notes")).toBe(false);

      // The first reconnection waits 250 ms. Move the clock past it, then let
      // whatever that started finish before asserting.
      vi.advanceTimersByTime(250);
      await app.settle();
      expect(app.live.isOpen("/v1/live/notes")).toBe(true);

      app.live.push("/v1/live/notes", { items: [notes.items[1]] });
      await app.expectState((state) =>
        expect(selectNoteIds(state)).toEqual(["n2"]),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a note's page", () => {
  it("shows a note that is in the list", async () => {
    const app = signedIn();
    await app.navigate("notes.detail", { params: { noteId: "n1" } });
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
    });
  });

  it("shows not found for a note that isn't in the list", async () => {
    const app = signedIn();
    await app.navigate("notes.detail", { params: { noteId: "missing" } });
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({
        status: "failed",
        reason: "not-found",
        message: "This note could not be found.",
      });
    });
  });

  it("changes to not found when the note disappears while it is open", async () => {
    const app = signedIn();
    await app.navigate("notes.detail", { params: { noteId: "n1" } });
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );

    app.live.push("/v1/live/notes", { items: [notes.items[1]] });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toMatchObject({
        status: "failed",
        reason: "not-found",
      });
    });
  });
});

describe("archiving a note", () => {
  it("sends the archive with the CSRF token and an idempotency key", async () => {
    const app = signedIn();
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );

    app.http
      .post("/api/notes/n1/archive")
      .matchHeader("x-csrf-token", "csrf-1")
      .matchHeader("idempotency-key", /.+/)
      .reply(204);
    await app.dispatch(archiveNote("n1"));

    expect(app.getState().notesUi.archive).toEqual({ status: "idle" });
  });

  it("shows the server's reason when archiving is refused, or the fallback for a code", async () => {
    const app = signedIn();
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );

    app.http
      .post("/api/notes/n1/archive")
      .reply(409, problem(409, "LOCKED", "Someone else is editing this note."));
    await app.dispatch(archiveNote("n1"));
    expect(selectArchiveError(app.getState())).toBe(
      "Someone else is editing this note.",
    );

    app.http
      .post("/api/notes/n1/archive")
      .reply(500, problem(500, "INTERNAL", "INTERNAL"));
    await app.dispatch(archiveNote("n1"));
    expect(selectArchiveError(app.getState())).toBe(
      "The note could not be archived.",
    );
  });
});

describe("writing a note", () => {
  it("asks for a title when the title is left empty", async () => {
    const app = signedIn();
    await app.navigate("newNote");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );

    app.dispatch(noteForm.actions.fieldChanged("title", "x"));
    app.dispatch(noteForm.actions.fieldChanged("title", ""));
    app.dispatch(noteForm.actions.fieldBlurred("title"));

    await app.expectState((state) => {
      expect(noteFormTarget.selectors.error("title")(state)).toBe(
        "Enter a title.",
      );
      expect(noteFormTarget.selectors.canSubmit(state)).toBe(false);
    });
  });

  it("saves the note and opens it", async () => {
    const app = signedIn();
    await app.navigate("newNote");
    // The page only renders once the route is ready, so the test waits for that too.
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );
    const created = {
      id: "n3",
      title: "Ideas",
      body: "",
      updatedAt: "2026-11-03T10:00:00Z",
    };
    app.http
      .post("/api/notes", { title: "Ideas", body: "" })
      .reply(201, created);

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());
    await app.expectState((state) =>
      expect(state.router.current?.name).toBe("notes.detail"),
    );
    app.live.push("/v1/live/notes", { items: [...notes.items, created] });

    await app.expectState((state) => {
      expect(state.router.current?.params).toEqual({ noteId: "n3" });
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
    });
  });
});
