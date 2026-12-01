import { describe, expect, it, onTestFinished } from "vitest";
import {
  selectAccessNotice,
  selectNotebookChoices,
} from "./modules/notebooks/public.ts";
import { notebooksApi } from "./modules/notebooks/redux/catalogue.ts";
import {
  loadMoreNotes,
  notesApi,
  reloadNotes,
  selectHasMoreNotes,
  selectLiveRevision,
  selectNoteIds,
  selectNotesStatus,
} from "./modules/notes/redux/catalogue.ts";
import { signOut } from "./modules/session/public.ts";
import { selectRouteResolution } from "./requirements.ts";
import {
  ada,
  apples,
  livePath,
  mel,
  membersOf,
  notebooksOf,
  page,
  personalNotebook,
  problem,
  pushNotebook,
  receiptOf,
  session,
  sharedNotebook,
  shopping,
  snapshotOf,
} from "./test/fixtures.ts";
import { createAppTestHarness, withEmptyActivity } from "./test/harness.ts";

const SHARED = livePath("shared-1");
const PERSONAL = livePath("personal-u1");
const LOST =
  "You no longer have access to that notebook. You're back in your own notes.";
const grace = {
  ...apples,
  id: "g1",
  title: "Grace's plan",
  updatedAt: "2026-11-03T10:00:00.000Z",
  revision: 2,
};

function signedIn() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  withEmptyActivity(app, "personal-u1", "shared-1");
  app.http
    .get("/api/notebooks")
    .reply(200, notebooksOf(personalNotebook, sharedNotebook));
  app.http
    .get("/api/notebooks/shared-1/members")
    .times(5)
    .optionally()
    .reply(200, membersOf("shared-1", 1, mel));
  app.http
    .get("/api/notebooks/personal-u1/members")
    .times(5)
    .optionally()
    .reply(200, membersOf("personal-u1", 1, ada));
  return app;
}

/** A person with the shared notebook open and its first snapshot received. */
async function inShared() {
  const app = signedIn();
  pushNotebook(app.live, "shared-1", 9, [shopping, apples]);
  await app.navigate("notes", { query: { notebook: "shared-1" } });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({ status: "ready" });
    expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
  });
  return app;
}

describe("a shared notebook's first page is live", () => {
  it("takes the first page and its revision from the live connection, with no HTTP list", async () => {
    const app = await inShared();

    expect(app.live.isOpen(SHARED)).toBe(true);
    expect(selectLiveRevision(app.getState())).toBe(9);
    expect(selectNotesStatus(app.getState())).toBe("ready");
  });

  it("shows each later snapshot, and ignores one that is older than the last", async () => {
    const app = await inShared();

    pushNotebook(app.live, "shared-1", 10, [grace, shopping, apples]);
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1", "n2", "n1"]);
      expect(selectLiveRevision(state)).toBe(10);
    });

    // A snapshot from the past, delivered late, changes nothing.
    pushNotebook(app.live, "shared-1", 8, [apples]);
    await app.settle();
    expect(selectNoteIds(app.getState())).toEqual(["g1", "n2", "n1"]);
    expect(selectLiveRevision(app.getState())).toBe(10);
  });

  it("drops a snapshot that does not match the shared schema and keeps the last good one", async () => {
    const app = await inShared();

    app.live.push(
      SHARED,
      { notebookId: "shared-1", revision: 10, items: [] },
      10,
    );
    await app.settle();

    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
    expect(selectLiveRevision(app.getState())).toBe(9);
  });

  it("catches up after the connection drops, from the snapshot the server sends when it returns", async () => {
    const app = await inShared();

    app.live.close(SHARED, 1006);
    // Changes made while the connection was down arrive with the new one.
    pushNotebook(app.live, "shared-1", 12, [grace, shopping]);
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1", "n2"]);
      expect(selectLiveRevision(state)).toBe(12);
    });
    expect(app.live.isOpen(SHARED)).toBe(true);
  });

  it("keeps older pages on HTTP, and a later snapshot returns the list to its first page", async () => {
    const app = signedIn();
    pushNotebook(app.live, "shared-1", 9, [shopping], "cursor-1");
    await app.navigate("notes", { query: { notebook: "shared-1" } });
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n2"]),
    );

    app.http
      .get("/api/notebooks/shared-1/notes")
      .query({ cursor: "cursor-1" })
      .reply(200, page([apples]));
    await app.dispatch(loadMoreNotes());
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]),
    );

    pushNotebook(app.live, "shared-1", 10, [grace], "cursor-2");
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1"]);
      expect(selectLiveRevision(state)).toBe(10);
    });
  });

  it("watches my own notebook live too, with no notebook in the URL", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, page([apples], "cursor-1"));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n1"]),
    );

    // The first page came over HTTP. Once the notebook list says which
    // notebook is mine, its live connection takes over.
    await app.expectState(() => expect(app.live.isOpen(PERSONAL)).toBe(true));
    expect(selectLiveRevision(app.getState())).toBeNull();

    // A member adds a note to my shared notebook: it appears without a reload.
    pushNotebook(app.live, "personal-u1", 12, [grace, apples]);
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1", "n1"]);
      expect(selectLiveRevision(state)).toBe(12);
    });
    expect(selectHasMoreNotes(app.getState())).toBe(false);
  });

  it("keeps the live revision when I create a note, instead of reloading the list", async () => {
    const app = signedIn();
    app.http.get("/api/notes").reply(200, page([apples]));
    await app.navigate("notes");
    await app.expectState(() => expect(app.live.isOpen(PERSONAL)).toBe(true));
    pushNotebook(app.live, "personal-u1", 5, [apples]);
    await app.expectState((state) => expect(selectLiveRevision(state)).toBe(5));

    // Creating a note while the list is live asks for no new first page.
    app.http
      .post("/api/notes", { title: "Ideas", body: "" })
      .reply(201, { ...receiptOf(6), noteId: "n3" });
    await app.dispatch(
      notesApi.endpoints.createNote.initiate({
        title: "Ideas",
        body: "",
        commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a31",
      }),
    );
    await app.settle();
    expect(selectLiveRevision(app.getState())).toBe(5);
    pushNotebook(app.live, "personal-u1", 6, [grace, apples]);
    await app.expectState((state) => expect(selectLiveRevision(state)).toBe(6));
  });
});

describe("a shared notebook stops being mine while it is open", () => {
  /** What the app asks once access has gone: who I am in, then my own notes. */
  function expectFallbackRequests(app: Awaited<ReturnType<typeof inShared>>) {
    app.http.get("/api/notebooks").reply(200, notebooksOf(personalNotebook));
    app.http.get("/api/notes").reply(200, page([{ ...apples, id: "p1" }]));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .times(5)
      .optionally()
      .reply(200, membersOf("personal-u1", 1, { ...mel, role: "owner" }));
  }

  const cachedList = (app: Awaited<ReturnType<typeof inShared>>) =>
    notesApi.endpoints.listNotes.select({ notebookId: "shared-1" })(
      app.getState(),
    ).data;

  it("clears the notes and returns to my own notebook when the server closes the socket with 4003", async () => {
    const app = await inShared();
    expectFallbackRequests(app);

    app.live.close(SHARED, 4003);

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(state.router.current?.query).toEqual({ sort: "updated" });
      expect(selectAccessNotice(state)).toBe(LOST);
      expect(selectNoteIds(state)).toEqual(["p1"]);
    });
    expect(cachedList(app)).toBeUndefined();
    // Who belonged to the notebook is gone with its notes.
    expect(
      notebooksApi.endpoints.listMembers.select({ notebookId: "shared-1" })(
        app.getState(),
      ).data,
    ).toBeUndefined();
    expect(app.live.isOpen(SHARED)).toBe(false);
    expect(selectNotebookChoices(app.getState())).toEqual([
      { value: "", label: "Ada's notes" },
    ]);
  });

  it("clears an open private note as well", async () => {
    const app = await inShared();
    app.http
      .get("/api/notes/n1")
      .reply(200, snapshotOf(apples, "Pick some from the orchard."));
    await app.navigate("notes.detail", {
      params: { noteId: "n1" },
      query: { notebook: "shared-1" },
    });
    await app.expectState((state) =>
      expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
    );
    expectFallbackRequests(app);

    app.live.close(SHARED, 4003);

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(selectAccessNotice(state)).toBe(LOST);
    });
    await app.settle();
    expect(
      notesApi.endpoints.getNote.select({ noteId: "n1" })(app.getState()).data,
    ).toBeUndefined();
    expect(cachedList(app)).toBeUndefined();
  });

  it("treats a 4004 close the same way", async () => {
    const app = await inShared();
    expectFallbackRequests(app);

    app.live.close(SHARED, 4004);

    await app.expectState((state) => {
      expect(selectAccessNotice(state)).toBe(LOST);
      expect(state.router.current?.query).toEqual({ sort: "updated" });
      expect(selectNoteIds(state)).toEqual(["p1"]);
    });
  });

  it("stays put when the server refuses the socket but the notebook is still mine", async () => {
    const app = await inShared();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));

    app.live.close(SHARED, 4003);
    await app.settle();

    expect(selectAccessNotice(app.getState())).toBeNull();
    expect(app.getState().router.current?.query).toEqual({
      sort: "updated",
      notebook: "shared-1",
    });
    // What was loaded stays: a refused socket is not proof of lost access.
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
  });
});

describe("a first load that fails, then Try again", () => {
  it("starts live updates for my own notebook once the retry succeeds", async () => {
    const app = signedIn();
    app.http
      .get("/api/notes")
      .reply(
        ...problem(
          500,
          "internal_error",
          "The server could not complete the request.",
        ),
      );
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectNotesStatus(state)).toBe("failed"),
    );
    expect(app.live.isOpen(PERSONAL)).toBe(false);

    app.http.get("/api/notes").reply(200, page([apples]));
    await app.dispatch(reloadNotes());
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n1"]),
    );

    // Another context edits the notebook; the retried list hears of it.
    pushNotebook(app.live, "personal-u1", 8, [grace, apples]);
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1", "n1"]);
      expect(selectLiveRevision(state)).toBe(8);
    });
  });

  it("starts live updates once the retry succeeds", async () => {
    const app = signedIn();
    // The server refuses the first connection, so the first load fails. The
    // app may check the notebook list again, and the notebook is still mine.
    app.http
      .get("/api/notebooks")
      .optionally()
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    app.live.close(SHARED, 4003);
    await app.navigate("notes", { query: { notebook: "shared-1" } });
    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({ status: "ready" });
      expect(selectNotesStatus(state)).toBe("failed");
    });
    await app.settle();

    // The notebook is still mine, so Try again works.
    pushNotebook(app.live, "shared-1", 9, [shopping, apples]);
    await app.dispatch(reloadNotes());
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]),
    );

    pushNotebook(app.live, "shared-1", 10, [grace, shopping, apples]);
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["g1", "n2", "n1"]);
      expect(selectLiveRevision(state)).toBe(10);
    });
  });
});

describe("live connections end with the session", () => {
  it("closes the socket when the person signs out", async () => {
    const app = await inShared();
    app.http.delete("/api/session").reply(204);

    await app.dispatch(signOut());
    await app.settle();

    expect(app.live.isOpen(SHARED)).toBe(false);
  });

  it("closes the socket shortly after the person leaves the notebook for their own", async () => {
    const app = await inShared();
    app.http.get("/api/notes").reply(200, page([apples]));

    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["n1"]),
    );
    // The entry lingers for a moment so a quick return doesn't reconnect.
    expect(app.live.isOpen(SHARED)).toBe(true);
    await app.expectState(() => expect(app.live.isOpen(SHARED)).toBe(false), {
      timeoutMs: 6_000,
    });
  });
});
