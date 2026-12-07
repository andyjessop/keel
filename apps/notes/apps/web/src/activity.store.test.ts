import { describe, expect, it, onTestFinished } from "vitest";
import { attachmentsApi } from "./modules/attachments/public.ts";
import { selectAttachmentIds } from "./modules/attachments/redux/catalogue.ts";
import {
  selectAccessNotice,
  selectNotebookChoices,
} from "./modules/notebooks/public.ts";
import {
  selectActivityError,
  selectActivityIds,
  selectActivityItem,
  selectActivityStatus,
} from "./modules/notes/redux/activity.ts";
import {
  notesApi,
  selectLatestEvent,
} from "./modules/notes/redux/catalogue.ts";
import { signOut } from "./modules/session/public.ts";
import {
  activityLineOf,
  activityOf,
  apples,
  attachmentEventOf,
  livePath,
  mel,
  membersOf,
  notebooksOf,
  noteEventOf,
  page,
  personalNotebook,
  problem,
  pushNotebook,
  session,
  sharedNotebook,
  shopping,
} from "./test/fixtures.ts";
import { createAppTestHarness } from "./test/harness.ts";

/**
 * What the client does with a notebook's public events: it keeps the newest
 * one its live connection delivered (as the server sent it, checked by the
 * shared schema) and keeps the notebook's activity in step with it.
 */
const SHARED = livePath("shared-1");
const E1 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a41";
const E2 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a42";
const E3 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a43";
const renamed = noteEventOf(E1, "renamed", "shared-1", 10, "Shopping list");
const archived = noteEventOf(E2, "archived", "shared-1", 11, "Shopping list");
const grace = { userId: "u9", name: "Grace" };

function signedIn() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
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
    .reply(200, membersOf("personal-u1", 1, { ...mel, role: "owner" }));
  return app;
}

/** Opens the shared notebook with its first snapshot, and the activity the server lists for it. */
async function inShared(
  lastEvent: object | null = null,
  ...lines: readonly object[]
) {
  const app = signedIn();
  app.http
    .get("/api/notebooks/shared-1/activity")
    .reply(200, activityOf("shared-1", ...lines));
  pushNotebook(app.live, "shared-1", 9, [shopping, apples], null, lastEvent);
  await app.navigate("notes", { query: { notebook: "shared-1" } });
  await app.expectState((state) =>
    expect(selectActivityStatus(state)).toBe("ready"),
  );
  return app;
}

describe("the latest public event of a notebook", () => {
  it("is none until the live connection delivers one", async () => {
    const app = await inShared();

    expect(selectLatestEvent(app.getState())).toBeNull();
  });

  it("is stored exactly as the server sent it, and a later snapshot replaces it", async () => {
    const app = await inShared(
      renamed,
      activityLineOf(E1, "renamed", "Shopping list", 10),
    );

    expect(selectLatestEvent(app.getState())).toEqual(renamed);

    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        200,
        activityOf(
          "shared-1",
          activityLineOf(E2, "archived", "Shopping list", 11),
          activityLineOf(E1, "renamed", "Shopping list", 10),
        ),
      );
    pushNotebook(app.live, "shared-1", 11, [apples], null, archived);
    await app.expectState((state) => {
      expect(selectLatestEvent(state)).toEqual(archived);
      expect(selectActivityIds(state)).toEqual([E2, E1]);
    });
  });

  it("keeps the event of a snapshot at the same revision that carries it, after one that did not", async () => {
    const app = await inShared();
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        200,
        activityOf(
          "shared-1",
          activityLineOf(E1, "renamed", "Shopping list", 10),
        ),
      );

    // The fast path sends the new revision first, with no event yet...
    pushNotebook(app.live, "shared-1", 10, [apples], null, null);
    await app.settle();
    expect(selectLatestEvent(app.getState())).toBeNull();
    // ...and the queue path then sends the event at the same revision.
    pushNotebook(app.live, "shared-1", 10, [apples], null, renamed);
    await app.expectState((state) =>
      expect(selectLatestEvent(state)).toEqual(renamed),
    );
    await app.settle();
  });

  it("ignores an older snapshot's event, and drops a snapshot whose event is not valid", async () => {
    const atNine = noteEventOf(E2, "archived", "shared-1", 9, "Shopping list");
    const app = await inShared(
      atNine,
      activityLineOf(E2, "archived", "Shopping list", 9),
    );

    // A snapshot from the past, delivered late, changes nothing.
    pushNotebook(app.live, "shared-1", 8, [apples], null, renamed);
    await app.settle();
    expect(selectLatestEvent(app.getState())).toEqual(atNine);

    // An event that carries a private field breaks the shared schema, so the snapshot is dropped whole.
    pushNotebook(app.live, "shared-1", 12, [apples], null, {
      ...renamed,
      data: { ...renamed.data, body: "private" },
    });
    await app.settle();
    expect(selectLatestEvent(app.getState())).toEqual(atNine);
    expect(
      notesApi.endpoints.listNotes.select({ notebookId: "shared-1" })(
        app.getState(),
      ).data?.revision,
    ).toBe(9);
  });

  it("belongs to its notebook: each notebook's list keeps its own", async () => {
    const app = await inShared(
      renamed,
      activityLineOf(E1, "renamed", "Shopping list", 10),
    );
    app.http.get("/api/notes").reply(200, page([apples]));
    const mine = noteEventOf(E3, "created", "personal-u1", 5, "Mine", "n7");
    pushNotebook(app.live, "personal-u1", 5, [apples], null, mine);
    app.http
      .get("/api/notebooks/personal-u1/activity")
      .times(5)
      .optionally()
      .reply(200, activityOf("personal-u1"));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectLatestEvent(state)).toEqual(mine),
    );

    const shared = notesApi.endpoints.listNotes.select({
      notebookId: "shared-1",
    })(app.getState()).data;
    expect(shared?.lastEvent).toEqual(renamed);
  });
});

describe("the activity of the open notebook", () => {
  it("lists the lines the server sent, newest first, with who did what", async () => {
    const app = await inShared(
      renamed,
      activityLineOf(E1, "renamed", "Shopping list", 10),
      activityLineOf(E3, "created", "Shopping list", 9, grace),
    );

    expect(selectActivityIds(app.getState())).toEqual([E1, E3]);
    expect(selectActivityItem(app.getState(), E3)).toMatchObject({
      kind: "created",
      actor: { name: "Grace" },
    });
  });

  it("asks again when an event arrives, and keeps asking until it lists the line for that event", async () => {
    const app = await inShared(
      null,
      activityLineOf(E3, "created", "Shopping list", 9, grace),
    );

    // The server has not applied the event yet: the first answer still lacks it, the second has it.
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        200,
        activityOf(
          "shared-1",
          activityLineOf(E3, "created", "Shopping list", 9, grace),
        ),
      );
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        200,
        activityOf(
          "shared-1",
          activityLineOf(E1, "renamed", "Shopping list", 10),
          activityLineOf(E3, "created", "Shopping list", 9, grace),
        ),
      );
    pushNotebook(app.live, "shared-1", 10, [apples], null, renamed);

    await app.expectState(
      (state) => expect(selectActivityIds(state)).toEqual([E1, E3]),
      { timeoutMs: 5_000 },
    );
  });

  it("shows the failure in its own state, and leaves the notes alone", async () => {
    const app = signedIn();
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        ...problem(
          500,
          "internal_error",
          "The server could not complete the request.",
        ),
      );
    pushNotebook(app.live, "shared-1", 9, [shopping, apples]);
    await app.navigate("notes", { query: { notebook: "shared-1" } });

    await app.expectState((state) => {
      expect(selectActivityStatus(state)).toBe("failed");
      expect(selectActivityError(state)).toBe(
        "The server could not complete the request.",
      );
    });
    expect(selectLatestEvent(app.getState())).toBeNull();
  });

  it("is dropped with the notebook when the server says it is no longer mine", async () => {
    const app = signedIn();
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(...problem(404, "not_found", "That notebook doesn't exist."));
    app.http.get("/api/notebooks").reply(200, notebooksOf(personalNotebook));
    app.http.get("/api/notes").reply(200, page([apples]));
    app.http
      .get("/api/notebooks/personal-u1/activity")
      .optionally()
      .reply(200, activityOf("personal-u1"));
    pushNotebook(app.live, "shared-1", 9, [shopping, apples]);
    await app.navigate("notes", { query: { notebook: "shared-1" } });

    await app.expectState((state) => {
      expect(selectAccessNotice(state)).not.toBeNull();
      expect(state.router.current?.query).toEqual({ sort: "updated" });
    });
    await app.settle();
    expect(
      (app.getState() as { api: { queries: Record<string, unknown> } }).api
        .queries["listActivity:shared-1"],
    ).toBeUndefined();
    expect(selectNotebookChoices(app.getState())).toEqual([
      { value: "", label: "Ada's notes" },
    ]);
  });

  it("goes when the person signs out", async () => {
    const app = await inShared(
      renamed,
      activityLineOf(E1, "renamed", "Shopping list", 10),
    );
    app.http.delete("/api/session").reply(204);

    await app.dispatch(signOut());
    await app.settle();

    expect(selectActivityIds(app.getState())).toEqual([]);
    expect(selectLatestEvent(app.getState())).toBeNull();
    expect(app.live.isOpen(SHARED)).toBe(false);
  });
});

describe("an attachment another member adds", () => {
  it("makes the note's attachment list that is on screen load again, and shows the line in the activity", async () => {
    const app = await inShared();
    app.http.get("/api/notes/n1/attachments").reply(200, { items: [] });
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) =>
      expect(selectAttachmentIds(state, "n1")).toEqual([]),
    );

    const added = attachmentEventOf(E3, "shared-1", 10, "Shopping list", {
      id: "att-1",
      fileName: "receipt.pdf",
      size: 2048,
    });
    app.http.get("/api/notes/n1/attachments").reply(200, {
      items: [
        {
          id: "att-1",
          noteId: "n1",
          fileName: "receipt.pdf",
          contentType: "application/pdf",
          size: 2048,
          status: "ready",
        },
      ],
    });
    app.http
      .get("/api/notebooks/shared-1/activity")
      .reply(
        200,
        activityOf(
          "shared-1",
          activityLineOf(E3, "attached", "Shopping list", 10, grace),
        ),
      );
    pushNotebook(app.live, "shared-1", 10, [apples], null, added);

    await app.expectState((state) => {
      expect(selectLatestEvent(state)).toEqual(added);
      expect(selectAttachmentIds(state, "n1")).toEqual(["att-1"]);
      expect(selectActivityItem(state, E3)?.kind).toBe("attached");
    });
  });
});
