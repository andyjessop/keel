import { describe, expect, it, onTestFinished, vi } from "vitest";

import { api } from "../../api.ts";
import { selectRouteResolution } from "../../requirements.ts";
import { router } from "../../router.ts";
import {
  apples,
  notes,
  page,
  problem,
  pushNotebook,
  receiptOf,
  session,
  shopping,
  snapshotOf,
} from "../../test/fixtures.ts";
import {
  createAppTestHarness,
  withPersonalNotebook,
} from "../../test/harness.ts";
import { signOut } from "../session/public.ts";
import {
  archiveNote,
  loadMoreNotes,
  notesApi,
  reloadNotes,
  selectArchiveError,
  selectHasMoreNotes,
  selectLoadMoreError,
  selectNoteIds,
  selectNotesLoadError,
  selectNotesStatus,
  selectNoteTitle,
  selectOpenNoteBody,
  selectOpenNoteTitle,
  selectUncertainArchiveId,
} from "./redux/catalogue.ts";
import {
  noteForm,
  noteFormTarget,
  selectCanRetrySave,
  selectIsSaving,
} from "./redux/editor.ts";

function signedIn() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  withPersonalNotebook(app);
  return app;
}

const ready = { status: "ready" };

describe("the notes list", () => {
  it("shows the notes, newest first, and sorts by title when asked", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
    });

    app.dispatch(router.patchQuery("notes", { sort: "title" }));

    expect(app.getState().router.current?.query).toEqual({ sort: "title" });
    // "Apples" (n1, older) sorts before "Shopping" (n2, newer) by title.
    expect(selectNoteIds(app.getState())).toEqual(["n1", "n2"]);
    expect(selectNoteTitle(app.getState(), "n1")).toBe("Apples");
  });

  it("loads the next page with the cursor the last page ended on", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, page([apples], "cursor-1"));
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectHasMoreNotes(state)).toBe(true);
    });

    app.http
      .get("/api/notes")
      .query({ cursor: "cursor-1" })
      .reply(200, page([shopping]));
    await app.dispatch(loadMoreNotes());

    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
    expect(selectHasMoreNotes(app.getState())).toBe(false);
  });

  it("keeps the notes it has and says so when the next page can't be loaded", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, page([apples], "cursor-1"));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectHasMoreNotes(state)).toBe(true),
    );

    app.http
      .get("/api/notes")
      .query({ cursor: "cursor-1" })
      .replyWithError("socket hang up");
    await app.dispatch(loadMoreNotes());

    expect(selectLoadMoreError(app.getState())).toBe(
      "More notes could not be loaded.",
    );
    expect(selectNoteIds(app.getState())).toEqual(["n1"]);
    expect(selectHasMoreNotes(app.getState())).toBe(true);
  });

  it("says the list failed, rather than showing it empty, and loads it again on request", async () => {
    const app = signedIn();
    app.http.get("/api/notes").replyWithError("socket hang up");
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectNotesStatus(state)).toBe("failed");
      expect(selectNotesLoadError(state)).toBe(
        "The notes could not be loaded.",
      );
      // The route itself doesn't wait for the list. It does wait for the
      // session, which is asked for alongside it and may answer later.
      expect(selectRouteResolution(state)).toEqual(ready);
    });

    app.http.get("/api/notes").reply(200, notes);
    await app.dispatch(reloadNotes());

    expect(selectNotesStatus(app.getState())).toBe("ready");
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
  });
});

describe("a note's page", () => {
  function onNotesWithDetail(noteId: string, reply: () => void) {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    reply();
    return { app, noteId };
  }

  it("shows a note the server returns, with its own body", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    app.http
      .get("/api/notes/n1")
      .reply(200, snapshotOf(apples, "Pick some from the orchard."));

    await app.navigate("notes.detail", { params: { noteId: "n1" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectOpenNoteTitle(state, "n1")).toBe("Apples");
      expect(selectOpenNoteBody(state, "n1")).toBe(
        "Pick some from the orchard.",
      );
    });
  });

  it("opens a note that is beyond the first page of the list", async () => {
    // The list is paged, so absence from the page loaded says nothing about existence.
    const app = signedIn();
    app.http.get("/api/notes").reply(200, page([apples], "cursor-1"));
    const far = { ...shopping, id: "n77", title: "Far away" };
    app.http.get("/api/notes/n77").reply(200, snapshotOf(far, "Found."));

    await app.navigate("notes.detail", { params: { noteId: "n77" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectOpenNoteTitle(state, "n77")).toBe("Far away");
    });
  });

  it("opens a note from its URL while the list can't be loaded", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(...problem(503, "unavailable", ""));
    app.http.get("/api/notes/n1").reply(200, snapshotOf(apples, "Still here."));

    await app.navigate("notes.detail", { params: { noteId: "n1" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectOpenNoteBody(state, "n1")).toBe("Still here.");
      expect(selectNotesStatus(state)).toBe("failed");
    });
  });

  it("opens a note without waiting for the list to answer", async () => {
    const app = signedIn();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    app.http.get("/api/notes").reply(async () => {
      await held;
      return [200, notes];
    });
    app.http.get("/api/notes/n1").reply(200, snapshotOf(apples, "Quick."));

    await app.navigate("notes.detail", { params: { noteId: "n1" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectNotesStatus(state)).toBe("loading");
    });
    release();
    await app.expectState((state) =>
      expect(selectNotesStatus(state)).toBe("ready"),
    );
  });

  it("shows not found when the server answers 404, whether the note is missing or not yours", async () => {
    const { app } = onNotesWithDetail("n9", () => undefined);
    app.http
      .get("/api/notes/n9")
      .reply(...problem(404, "not_found", "That note doesn't exist."));

    await app.navigate("notes.detail", { params: { noteId: "n9" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({
        status: "failed",
        reason: "not-found",
        message: "That note doesn't exist.",
      });
    });
  });

  it("treats a network failure as a load failure to retry, never as not found", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    app.http.get("/api/notes/n1").replyWithError("socket hang up");

    await app.navigate("notes.detail", { params: { noteId: "n1" } });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({
        status: "failed",
        reason: "error",
        message: "The note could not be loaded.",
      });
    });

    app.http.get("/api/session").reply(200, session);
    app.http.get("/api/notes").reply(200, notes);
    app.http.get("/api/notes/n1").reply(200, snapshotOf(apples, "Back."));
    app.dispatch(api.util.resetApiState());
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectOpenNoteBody(state, "n1")).toBe("Back.");
    });
  });
});

describe("archiving a note", () => {
  async function onList() {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual(ready);
      expect(selectNotesStatus(state)).toBe("ready");
    });
    return app;
  }

  /** A reply that records the idempotency key and request body it arrived with. */
  function record(
    seen: Array<{ key: string; body: unknown }>,
    reply: () => Promise<[number, object]>,
  ) {
    return function (
      this: { req: { headers: Record<string, string> } },
      _path: string,
      body: unknown,
    ) {
      seen.push({ key: this.req.headers["idempotency-key"] ?? "", body });
      return reply();
    };
  }

  it("sends the revision the list showed, with the CSRF token and an idempotency key, then drops the note", async () => {
    const app = await onList();

    app.http
      .post("/api/notes/n1/archive", { expectedRevision: 1 })
      .matchHeader("x-csrf-token", "csrf-1")
      .matchHeader(
        "idempotency-key",
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      )
      .reply(200, receiptOf(2));
    await app.dispatch(archiveNote("n1"));

    expect(app.getState().notesUi.archive).toEqual({ status: "idle" });
    expect(selectNoteIds(app.getState())).toEqual(["n2"]);
  });

  it("shows the server's reason when archiving is refused, or the fallback for an internal code", async () => {
    const app = await onList();

    app.http
      .post("/api/notes/n1/archive")
      .reply(
        ...problem(
          409,
          "revision_conflict",
          "The note has changed since you loaded it. Reload it and try again.",
        ),
      );
    await app.dispatch(archiveNote("n1"));
    expect(selectArchiveError(app.getState())).toBe(
      "The note has changed since you loaded it. Reload it and try again.",
    );
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);

    app.http
      .post("/api/notes/n1/archive")
      .reply(...problem(403, "csrf_invalid", "INTERNAL"));
    await app.dispatch(archiveNote("n1"));
    expect(selectArchiveError(app.getState())).toBe(
      "The note could not be archived.",
    );
    expect(selectUncertainArchiveId(app.getState())).toBeNull();
  });

  it("keeps its identity when the reply is lost, and a retry resends the same key and revision and gets the original receipt", async () => {
    const app = await onList();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notes/n1/archive")
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));

    await app.dispatch(archiveNote("n1"));

    expect(selectUncertainArchiveId(app.getState())).toBe("n1");
    expect(selectArchiveError(app.getState())).toBe(
      "We couldn't confirm that the note was archived. Retry archive to finish it without a conflict.",
    );
    // Nothing was dropped from the list: the note may not be archived.
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);

    app.http
      .post("/api/notes/n1/archive")
      .reply(record(seen, async () => [200, receiptOf(2)]));
    await app.dispatch(archiveNote("n1"));

    expect(seen).toHaveLength(2);
    expect(seen[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(seen[1]?.key).toBe(seen[0]?.key);
    expect(seen[0]?.body).toEqual({ expectedRevision: 1 });
    expect(seen[1]?.body).toEqual({ expectedRevision: 1 });
    expect(app.getState().notesUi.archive).toEqual({ status: "idle" });
    expect(selectNoteIds(app.getState())).toEqual(["n2"]);
  });

  it("treats a 5xx as uncertain too, and keeps the original revision even if the list has moved on", async () => {
    const app = await onList();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notes/n1/archive")
      .reply(
        record(seen, async () => [
          500,
          problem(
            500,
            "internal_error",
            "The server could not complete the request.",
          )[1],
        ]),
      );
    await app.dispatch(archiveNote("n1"));
    expect(selectUncertainArchiveId(app.getState())).toBe("n1");

    // The list now shows a newer revision, as if the archive had been applied and the list refreshed.
    app.dispatch(
      notesApi.util.updateQueryData("listNotes", undefined, (list) => {
        const item = list.byId.n1;
        if (item) {
          item.revision = 2;
        }
      }),
    );
    app.http
      .post("/api/notes/n1/archive")
      .reply(record(seen, async () => [200, receiptOf(2)]));
    await app.dispatch(archiveNote("n1"));

    expect(seen[1]?.key).toBe(seen[0]?.key);
    expect(seen[1]?.body).toEqual({ expectedRevision: 1 });
  });

  it("starts a new intent with a new key after a definite refusal", async () => {
    const app = await onList();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notes/n1/archive")
      .reply(
        record(seen, async () => [
          409,
          problem(
            409,
            "revision_conflict",
            "The note has changed since you loaded it. Reload it and try again.",
          )[1],
        ]),
      );
    await app.dispatch(archiveNote("n1"));
    expect(app.getState().notesUi.archive.status).toBe("failed");
    expect(selectUncertainArchiveId(app.getState())).toBeNull();

    app.http
      .post("/api/notes/n1/archive")
      .reply(record(seen, async () => [200, receiptOf(2)]));
    await app.dispatch(archiveNote("n1"));

    expect(seen).toHaveLength(2);
    expect(seen[1]?.key).not.toBe(seen[0]?.key);
  });

  it("starts a new intent when a different note is archived after an uncertain one", async () => {
    const app = await onList();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notes/n1/archive")
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));
    await app.dispatch(archiveNote("n1"));
    app.http
      .post("/api/notes/n2/archive")
      .reply(record(seen, async () => [200, receiptOf(4)]));

    await app.dispatch(archiveNote("n2"));

    expect(seen[1]?.key).not.toBe(seen[0]?.key);
    expect(seen[1]?.body).toEqual({ expectedRevision: 3 });
  });

  it("ignores a second click while the archive is out", async () => {
    const app = await onList();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http.post("/api/notes/n1/archive").reply(
      record(seen, async () => {
        await held;
        return [200, receiptOf(2)];
      }),
    );

    const first = app.dispatch(archiveNote("n1"));
    app.dispatch(archiveNote("n1"));
    app.dispatch(archiveNote("n1"));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toHaveLength(1);

    release();
    await first;
    expect(app.getState().notesUi.archive).toEqual({ status: "idle" });
  });
});

describe("writing a note", () => {
  const created = {
    ...receiptOf(1),
    noteId: "n3",
  };
  const savedNote = {
    id: "n3",
    title: "Ideas",
    updatedAt: "2026-11-03T10:00:00.000Z",
    revision: 1,
  };

  async function onNewNote() {
    const app = signedIn();
    await app.navigate("newNote");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual(ready),
    );
    return app;
  }

  /** What opening the new note afterwards asks the server. */
  function expectDetailRequests(app: ReturnType<typeof signedIn>) {
    app.http.get("/api/notes").reply(200, page([apples, shopping]));
    app.http.get("/api/notes/n3").reply(200, snapshotOf(savedNote, ""));
  }

  /** A reply that records the idempotency key it arrived with. */
  function recordKeys(keys: string[], reply: () => Promise<[number, object]>) {
    return function (this: { req: { headers: Record<string, string> } }) {
      keys.push(this.req.headers["idempotency-key"] ?? "");
      return reply();
    };
  }

  /** Waits until the saved note's page has loaded. */
  const opened = (app: ReturnType<typeof signedIn>) =>
    app.expectState((state) => {
      expect(state.router.current?.params).toEqual({ noteId: "n3" });
      expect(selectRouteResolution(state)).toEqual(ready);
    });

  const delay = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  it("asks for a title when the title is left empty", async () => {
    const app = await onNewNote();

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

  it("saves the note, opens it from the server and leaves a blank draft behind", async () => {
    const app = await onNewNote();
    expectDetailRequests(app);
    app.http
      .post("/api/notes", { title: "Ideas", body: "" })
      .matchHeader("x-csrf-token", "csrf-1")
      .reply(201, created);

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());

    await app.expectState((state) => {
      expect(state.router.current?.params).toEqual({ noteId: "n3" });
      expect(selectRouteResolution(state)).toEqual(ready);
    });
    await app.expectState((state) => {
      expect(noteFormTarget.selectors.value("title")(state)).toBe("");
      expect(state.noteSave).toEqual({ status: "idle" });
    });
  });

  it("saves into the notebook the URL names, and opens the note there", async () => {
    const app = signedIn();
    await app.navigate("newNote", { query: { notebook: "shared-1" } });
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual(ready),
    );
    app.http
      .post("/api/notebooks/shared-1/notes", { title: "Ideas", body: "" })
      .matchHeader("x-csrf-token", "csrf-1")
      .reply(201, created);
    // A shared notebook's list arrives over its live connection, not HTTP.
    pushNotebook(app.live, "shared-1", 9, [apples, shopping]);
    app.http.get("/api/notes/n3").reply(200, snapshotOf(savedNote, ""));

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());

    await opened(app);
    expect(app.getState().router.current?.query).toEqual({
      sort: "updated",
      notebook: "shared-1",
    });
  });

  it("shows the save as pending, and ignores a second click or Enter while it is", async () => {
    const app = await onNewNote();
    expectDetailRequests(app);
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const keys: string[] = [];
    app.http.post("/api/notes").reply(
      recordKeys(keys, async () => {
        await held;
        return [201, created];
      }),
    );

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());
    await app.expectState((state) => {
      expect(selectIsSaving(state)).toBe(true);
      expect(noteFormTarget.selectors.canSubmit(state)).toBe(false);
    });
    await vi.waitFor(() => expect(keys).toHaveLength(1));

    // The user clicks Save again, then presses Enter. Neither may reach the server:
    // only one reply is set up, so a second request would fail the test.
    app.dispatch(noteForm.actions.submit());
    app.dispatch(noteForm.actions.submit());
    app.dispatch(
      noteForm.actions.fieldChanged("title", "Changed while saving"),
    );
    await delay(50);
    expect(keys).toHaveLength(1);
    expect(noteFormTarget.selectors.value("title")(app.getState())).toBe(
      "Ideas",
    );

    release();
    await opened(app);
    expect(keys).toHaveLength(1);
  });

  it("keeps the draft and offers a retry when the reply is lost, and the retry reuses the same key", async () => {
    const app = await onNewNote();
    const keys: string[] = [];
    app.http
      .post("/api/notes")
      .reply(
        recordKeys(keys, () => Promise.reject(new Error("socket hang up"))),
      );

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.fieldChanged("body", "Some thoughts."));
    app.dispatch(noteForm.actions.submit());

    await app.expectState((state) => {
      expect(selectCanRetrySave(state)).toBe(true);
      expect(noteFormTarget.selectors.submitError(state)).toBe(
        "We couldn't confirm that your note was saved. Your draft is still here. Retry to save it without making a duplicate.",
      );
    });
    expect(noteFormTarget.selectors.values(app.getState())).toEqual({
      title: "Ideas",
      body: "Some thoughts.",
    });
    expect(selectIsSaving(app.getState())).toBe(false);

    expectDetailRequests(app);
    app.http
      .post("/api/notes")
      .reply(recordKeys(keys, async () => [201, created]));
    app.dispatch(noteForm.actions.submit());
    await opened(app);

    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it("makes a new key when the draft is edited after a lost reply", async () => {
    const app = await onNewNote();
    const keys: string[] = [];
    app.http
      .post("/api/notes")
      .reply(
        recordKeys(keys, () => Promise.reject(new Error("socket hang up"))),
      );
    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());
    await app.expectState((state) =>
      expect(selectCanRetrySave(state)).toBe(true),
    );

    app.dispatch(noteForm.actions.fieldChanged("title", "Better ideas"));
    expect(selectCanRetrySave(app.getState())).toBe(false);

    expectDetailRequests(app);
    app.http
      .post("/api/notes")
      .reply(recordKeys(keys, async () => [201, created]));
    app.dispatch(noteForm.actions.submit());
    await opened(app);

    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("keeps the draft and shows the server's reason when the save is refused, and a new save is a new intent", async () => {
    const app = await onNewNote();
    const keys: string[] = [];
    app.http
      .post("/api/notes")
      .reply(
        recordKeys(keys, async () => [
          401,
          problem(401, "unauthenticated", "Sign in to continue.")[1],
        ]),
      );

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.submit());

    await app.expectState((state) =>
      expect(noteFormTarget.selectors.submitError(state)).toBe(
        "The note could not be saved.",
      ),
    );
    expect(selectCanRetrySave(app.getState())).toBe(false);
    expect(noteFormTarget.selectors.value("title")(app.getState())).toBe(
      "Ideas",
    );

    app.http
      .post("/api/notes")
      .reply(
        ...problem(
          400,
          "invalid_request",
          "Invalid body. title: Too small: expected string to have >=1 characters",
        ),
      );
    app.dispatch(noteForm.actions.submit());
    await app.expectState((state) =>
      expect(noteFormTarget.selectors.submitError(state)).toBe(
        "The note could not be saved. Check the title and text, then try again.",
      ),
    );
  });

  it("asks for a shorter note before sending anything when the text is too long", async () => {
    const app = await onNewNote();

    app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
    app.dispatch(noteForm.actions.fieldChanged("body", "x".repeat(20_001)));
    app.dispatch(noteForm.actions.submit());

    await app.expectState((state) =>
      expect(noteFormTarget.selectors.error("body")(state)).toBe(
        "Use 20,000 characters or fewer.",
      ),
    );
    expect(selectIsSaving(app.getState())).toBe(false);
  });
});

describe("signing out", () => {
  async function onList() {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, notes);
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual(ready),
    );
    return app;
  }

  it("forgets the person's cached notes, draft and CSRF token, so nothing is left for the next sign-in", async () => {
    const app = await onList();
    app.dispatch(noteForm.actions.fieldChanged("title", "Private draft"));
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
    app.http.delete("/api/session").reply(204);

    app.dispatch(signOut());

    await app.expectState((state) => {
      expect(state.router.departure).not.toBeNull();
      expect(state.router.current?.name).toBe("signIn");
    });
    const state = app.getState();
    expect(selectNoteIds(state)).toEqual([]);
    expect(
      notesApi.endpoints.listNotes.select(undefined)(state).isUninitialized,
    ).toBe(true);
    expect(state.session.csrfToken).toBeNull();
    expect(noteFormTarget.selectors.value("title")(state)).toBe("");
    expect(state.noteSave).toEqual({ status: "idle" });
  });
});
