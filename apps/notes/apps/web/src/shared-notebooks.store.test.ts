import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  noticeDismissed,
  selectAccessNotice,
  verifyNotebookAccess,
} from "./modules/notebooks/redux/access.ts";
import {
  selectCanManageMembers,
  selectMemberIds,
  selectMemberName,
  selectNotebookChoices,
  selectResolvedNotebookId,
  selectSelectedChoice,
  selectSelectedNotebookId,
} from "./modules/notebooks/redux/catalogue.ts";
import {
  removeMember,
  selectCanRemoveMember,
  selectCanRetryShare,
  selectIsRemoving,
  selectRemoveError,
  selectUncertainRemoveId,
  shareForm,
  shareFormTarget,
} from "./modules/notebooks/redux/sharing.ts";
import {
  archiveNote,
  notesApi,
  selectNoteIds,
} from "./modules/notes/redux/catalogue.ts";
import { signOut } from "./modules/session/public.ts";
import { selectRouteResolution } from "./requirements.ts";
import { router } from "./router.ts";
import {
  ada,
  apples,
  mel,
  membershipReceiptOf,
  membersOf,
  notebooksOf,
  notes,
  page,
  personalNotebook,
  problem,
  pushNotebook,
  session,
  sharedNotebook,
  shopping,
  snapshotOf,
} from "./test/fixtures.ts";
import { createAppTestHarness, withEmptyActivity } from "./test/harness.ts";

const ready = { status: "ready" };
const LOST =
  "You no longer have access to that notebook. You're back in your own notes.";

function signedIn() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  withEmptyActivity(app, "personal-u1", "shared-1");
  return app;
}

/** The notes page for the personal notebook, with a shared notebook available. */
async function onNotes(
  query: { notebook?: string } = {},
  list: object = notes,
) {
  const app = signedIn();
  app.http
    .get("/api/notebooks")
    .reply(200, notebooksOf(personalNotebook, sharedNotebook));
  if (query.notebook === undefined) {
    app.http.get("/api/notes").reply(200, list);
  } else {
    // A shared notebook's first page arrives over its live connection.
    pushNotebook(
      app.live,
      query.notebook,
      9,
      (list as { items: object[] }).items,
    );
  }
  // Whichever notebook is open, its members load beside its notes.
  app.http
    .get("/api/notebooks/personal-u1/members")
    .times(5)
    .optionally()
    .reply(200, membersOf("personal-u1", 1, ada));
  app.http
    .get("/api/notebooks/shared-1/members")
    .times(5)
    .optionally()
    .reply(200, membersOf("shared-1", 1, mel));
  await app.navigate("notes", { query });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual(ready);
    expect(selectNoteIds(state)).not.toEqual([]);
    expect(selectNotebookChoices(state)).not.toEqual([]);
  });
  return app;
}

/**
 * RTK Query reloads what a command may have changed even when the command
 * failed or its reply was lost, so the member list is asked for again after
 * every add or remove, whatever its outcome.
 */
function expectMembersReload(
  app: Awaited<ReturnType<typeof signedIn>>,
  membersRevision: number,
  ...people: readonly object[]
) {
  app.http
    .get("/api/notebooks/personal-u1/members")
    .reply(200, membersOf("personal-u1", membersRevision, ...people));
}

describe("choosing a notebook", () => {
  it("lists the notebooks I belong to and opens my personal one by default", async () => {
    const app = await onNotes();

    expect(selectNotebookChoices(app.getState())).toEqual([
      { value: "", label: "Ada's notes" },
      { value: "shared-1", label: "Grace's notes (shared with you)" },
    ]);
    expect(selectSelectedChoice(app.getState())).toBe("");
    expect(selectSelectedNotebookId(app.getState())).toBeUndefined();
    expect(selectResolvedNotebookId(app.getState())).toBe("personal-u1");
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
  });

  it("puts the chosen notebook in the URL and shows that notebook's notes", async () => {
    const app = await onNotes();
    const grace = { ...apples, id: "g1", title: "Grace's plan" };
    pushNotebook(app.live, "shared-1", 9, [grace]);

    app.dispatch(router.patchQuery("notes", { notebook: "shared-1" }));

    await app.expectState((state) => {
      expect(state.router.current?.query).toEqual({
        sort: "updated",
        notebook: "shared-1",
      });
      expect(selectSelectedChoice(state)).toBe("shared-1");
      expect(selectNoteIds(state)).toEqual(["g1"]);
    });
  });

  it("goes back to the personal notebook without asking for its notes again", async () => {
    const app = await onNotes();
    pushNotebook(app.live, "shared-1", 9, [{ ...apples, id: "g1" }]);
    app.dispatch(router.patchQuery("notes", { notebook: "shared-1" }));
    await app.expectState((state) =>
      expect(selectNoteIds(state)).toEqual(["g1"]),
    );

    app.dispatch(router.patchQuery("notes", { notebook: undefined }));

    await app.expectState((state) => {
      expect(state.router.current?.query).toEqual({ sort: "updated" });
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
    });
  });

  it("opens a shared notebook straight from its URL", async () => {
    const app = await onNotes({ notebook: "shared-1" }, page([shopping]));
    expect(selectSelectedChoice(app.getState())).toBe("shared-1");
    expect(selectNoteIds(app.getState())).toEqual(["n2"]);
  });
});

describe("who belongs to a notebook", () => {
  /** The owner's own notebook, with its members loaded. */
  async function ownersNotebook() {
    const app = signedIn();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    app.http.get("/api/notes").reply(200, notes);
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 2, ada, mel));
    await app.navigate("notes");
    await app.expectState((state) => {
      expect(selectMemberIds(state)).toEqual(["u1", "u2"]);
    });
    return app;
  }

  it("shows an owner the members, with names and roles only", async () => {
    const app = await ownersNotebook();
    expect(selectMemberName(app.getState(), "u2")).toBe("Mel");
    expect(selectCanManageMembers(app.getState())).toBe(true);
    expect(selectCanRemoveMember(app.getState(), "u2")).toBe(true);
    // The owner can't be removed from their own notebook, so there is nothing to press.
    expect(selectCanRemoveMember(app.getState(), "u1")).toBe(false);
  });

  it("lets a member see who belongs but not change it", async () => {
    const app = signedIn();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    pushNotebook(app.live, "shared-1", 9, notes.items);
    app.http
      .get("/api/notebooks/shared-1/members")
      .reply(200, membersOf("shared-1", 1, { ...ada, userId: "g" }, mel));
    await app.navigate("notes", { query: { notebook: "shared-1" } });
    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["g", "u2"]),
    );
    expect(selectCanManageMembers(app.getState())).toBe(false);
    expect(selectCanRemoveMember(app.getState(), "u2")).toBe(false);
  });

  it("loads the members of the notebook that is chosen", async () => {
    const app = await ownersNotebook();
    pushNotebook(app.live, "shared-1", 9, notes.items);
    app.http
      .get("/api/notebooks/shared-1/members")
      .reply(200, membersOf("shared-1", 1, { ...ada, userId: "g" }));

    app.dispatch(router.patchQuery("notes", { notebook: "shared-1" }));

    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["g"]),
    );
  });
});

describe("sharing with someone", () => {
  async function ownersNotebook() {
    const app = signedIn();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    app.http.get("/api/notes").reply(200, notes);
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 2, ada));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["u1"]),
    );
    return app;
  }

  /** A reply that records the idempotency key and body it arrived with. */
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

  it("asks for an email address when it is left empty or isn't one", async () => {
    const app = await ownersNotebook();

    app.dispatch(shareForm.actions.fieldChanged("email", "mel"));
    app.dispatch(shareForm.actions.fieldBlurred("email"));

    await app.expectState((state) => {
      expect(shareFormTarget.selectors.error("email")(state)).toBe(
        "Enter the email address they signed up with.",
      );
      expect(shareFormTarget.selectors.canSubmit(state)).toBe(false);
    });
  });

  it("adds a member by email with the members revision, then shows them and clears the field", async () => {
    const app = await ownersNotebook();
    app.http
      .post("/api/notebooks/personal-u1/members", {
        email: "mel@example.test",
        expectedRevision: 2,
      })
      .matchHeader("x-csrf-token", "csrf-1")
      .matchHeader("idempotency-key", /^[0-9a-f-]{36}$/)
      .reply(200, membershipReceiptOf(7, 3));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 3, ada, mel));

    app.dispatch(shareForm.actions.fieldChanged("email", "mel@example.test"));
    app.dispatch(shareForm.actions.submit());

    await app.expectState((state) => {
      expect(selectMemberIds(state)).toEqual(["u1", "u2"]);
      expect(shareFormTarget.selectors.value("email")(state)).toBe("");
    });
  });

  it("shows the server's reason when there is no such account", async () => {
    const app = await ownersNotebook();
    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(
        ...problem(404, "not_a_user", "No account uses that email address."),
      );
    expectMembersReload(app, 2, ada);

    app.dispatch(
      shareForm.actions.fieldChanged("email", "nobody@example.test"),
    );
    app.dispatch(shareForm.actions.submit());

    await app.expectState((state) =>
      expect(shareFormTarget.selectors.submitError(state)).toBe(
        "No account uses that email address.",
      ),
    );
    await app.settle();
    // The draft is kept so it can be corrected.
    expect(shareFormTarget.selectors.value("email")(app.getState())).toBe(
      "nobody@example.test",
    );
  });

  it("uses its own words, not an internal code, when the server gives no sentence", async () => {
    const app = await ownersNotebook();
    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(...problem(409, "already_member", "ALREADY_MEMBER"));
    expectMembersReload(app, 2, ada);

    app.dispatch(shareForm.actions.fieldChanged("email", "mel@example.test"));
    app.dispatch(shareForm.actions.submit());

    await app.expectState((state) =>
      expect(shareFormTarget.selectors.submitError(state)).toBe(
        "They could not be added to this notebook.",
      ),
    );
    await app.settle();
  });

  it("keeps its key and revision when the reply is lost, and a retry gets the original receipt", async () => {
    const app = await ownersNotebook();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));
    expectMembersReload(app, 2, ada);

    app.dispatch(shareForm.actions.fieldChanged("email", "mel@example.test"));
    app.dispatch(shareForm.actions.submit());
    await app.expectState((state) => {
      expect(selectCanRetryShare(state)).toBe(true);
      expect(shareFormTarget.selectors.submitError(state)).toBe(
        "We couldn't confirm that they were added. Retry to add them without a conflict.",
      );
    });

    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(record(seen, async () => [200, membershipReceiptOf(7, 3)]));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 3, ada, mel));
    app.dispatch(shareForm.actions.submit());
    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["u1", "u2"]),
    );

    expect(seen).toHaveLength(2);
    expect(seen[1]?.key).toBe(seen[0]?.key);
    expect(seen[1]?.body).toEqual(seen[0]?.body);
    expect(seen[0]?.body).toEqual({
      email: "mel@example.test",
      expectedRevision: 2,
    });
  });

  it("makes a new key when the email is changed after a lost reply", async () => {
    const app = await ownersNotebook();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));
    expectMembersReload(app, 2, ada);
    app.dispatch(shareForm.actions.fieldChanged("email", "mel@example.test"));
    app.dispatch(shareForm.actions.submit());
    await app.expectState((state) =>
      expect(selectCanRetryShare(state)).toBe(true),
    );

    app.dispatch(shareForm.actions.fieldChanged("email", "sam@example.test"));
    expect(selectCanRetryShare(app.getState())).toBe(false);
    app.http
      .post("/api/notebooks/personal-u1/members")
      .reply(record(seen, async () => [200, membershipReceiptOf(7, 3)]));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 3, ada));
    app.dispatch(shareForm.actions.submit());
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    await app.settle();

    expect(seen[1]?.key).not.toBe(seen[0]?.key);
  });
});

describe("removing a member", () => {
  async function ownersNotebook() {
    const app = signedIn();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    app.http.get("/api/notes").reply(200, notes);
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 2, ada, mel));
    await app.navigate("notes");
    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["u1", "u2"]),
    );
    return app;
  }

  it("removes them with the revision the list showed, then shows the list without them", async () => {
    const app = await ownersNotebook();
    app.http
      .post("/api/notebooks/personal-u1/members/u2/remove", {
        expectedRevision: 2,
      })
      .matchHeader("x-csrf-token", "csrf-1")
      .matchHeader("idempotency-key", /^[0-9a-f-]{36}$/)
      .reply(200, membershipReceiptOf(8, 3));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 3, ada));

    await app.dispatch(removeMember("u2"));

    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["u1"]),
    );
    expect(selectIsRemoving(app.getState(), "u2")).toBe(false);
    expect(selectRemoveError(app.getState())).toBeNull();
  });

  it("shows the server's reason when the removal is refused", async () => {
    const app = await ownersNotebook();
    app.http
      .post("/api/notebooks/personal-u1/members/u2/remove")
      .reply(
        ...problem(
          409,
          "revision_conflict",
          "The member list has changed since you loaded it. Reload it and try again.",
        ),
      );
    expectMembersReload(app, 3, ada, mel);

    await app.dispatch(removeMember("u2"));
    await app.settle();

    expect(selectRemoveError(app.getState())).toBe(
      "The member list has changed since you loaded it. Reload it and try again.",
    );
    expect(selectMemberIds(app.getState())).toEqual(["u1", "u2"]);
  });

  it("keeps its key when the reply is lost, and a second press replays it", async () => {
    const app = await ownersNotebook();
    const keys: string[] = [];
    function recordKey(this: {
      req: { headers: Record<string, string> };
    }): Promise<[number, object]> {
      keys.push(this.req.headers["idempotency-key"] ?? "");
      return Promise.reject(new Error("socket hang up"));
    }
    app.http
      .post("/api/notebooks/personal-u1/members/u2/remove")
      .reply(recordKey);
    expectMembersReload(app, 2, ada, mel);

    await app.dispatch(removeMember("u2"));
    await app.settle();
    expect(selectUncertainRemoveId(app.getState())).toBe("u2");
    expect(selectRemoveError(app.getState())).toBe(
      "We couldn't confirm that they were removed. Retry remove to finish it without a conflict.",
    );

    app.http
      .post("/api/notebooks/personal-u1/members/u2/remove")
      .reply(function (this: { req: { headers: Record<string, string> } }) {
        keys.push(this.req.headers["idempotency-key"] ?? "");
        return [200, membershipReceiptOf(8, 3)];
      });
    app.http
      .get("/api/notebooks/personal-u1/members")
      .reply(200, membersOf("personal-u1", 3, ada));
    await app.dispatch(removeMember("u2"));

    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    await app.expectState((state) =>
      expect(selectMemberIds(state)).toEqual(["u1"]),
    );
  });
});

describe("losing access to a notebook", () => {
  /** A shared notebook the person has open, with its notes loaded. */
  async function inShared() {
    const app = signedIn();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    pushNotebook(app.live, "shared-1", 9, [apples, shopping]);
    app.http
      .get("/api/notebooks/shared-1/members")
      .reply(200, membersOf("shared-1", 1, mel));
    await app.navigate("notes", { query: { notebook: "shared-1" } });
    await app.expectState((state) => {
      expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
      expect(selectMemberIds(state)).toEqual(["u2"]);
    });
    return app;
  }

  /** What the app asks once access has gone: who I am in, then my own notes. */
  function expectFallbackRequests(app: Awaited<ReturnType<typeof inShared>>) {
    app.http.get("/api/notebooks").reply(200, notebooksOf(personalNotebook));
    app.http.get("/api/notes").reply(200, page([{ ...apples, id: "p1" }]));
    app.http
      .get("/api/notebooks/personal-u1/members")
      .times(5)
      .optionally()
      .reply(200, membersOf("personal-u1", 1, ada));
  }

  const cachedList = (
    app: Awaited<ReturnType<typeof inShared>>,
    notebookId: string,
  ) => notesApi.endpoints.listNotes.select({ notebookId })(app.getState()).data;
  const cachedNote = (
    app: Awaited<ReturnType<typeof inShared>>,
    noteId: string,
  ) => notesApi.endpoints.getNote.select({ noteId })(app.getState()).data;

  it("returns to my own notes with an announced message when a later page of its list answers 404", async () => {
    const app = await inShared();
    expectFallbackRequests(app);
    app.http
      .get("/api/notebooks/shared-1/notes")
      .query({ cursor: "older" })
      .reply(...problem(404, "not_found", "That notebook doesn't exist."));

    // The next thing the person does: ask for older notes.
    app.dispatch(
      notesApi.endpoints.listNotes.initiate(
        { notebookId: "shared-1", cursor: "older" },
        { forceRefetch: true, subscribe: false },
      ),
    );

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(state.router.current?.query).toEqual({ sort: "updated" });
      expect(selectAccessNotice(state)).toBe(LOST);
      expect(selectNoteIds(state)).toEqual(["p1"]);
    });
    // Its notes, and who belonged, are gone from the store.
    expect(cachedList(app, "shared-1")).toBeUndefined();
    expect(selectNotebookChoices(app.getState())).toEqual([
      { value: "", label: "Ada's notes" },
    ]);
  });

  it("clears the open note too when archiving it is refused with 404", async () => {
    const app = await inShared();
    app.http
      .get("/api/notes/n1")
      .reply(200, snapshotOf(apples, "Pick some from the orchard."));
    await app.dispatch(
      notesApi.endpoints.getNote.initiate(
        { noteId: "n1" },
        { subscribe: false },
      ),
    );
    expect(cachedNote(app, "n1")?.note.body).toBe(
      "Pick some from the orchard.",
    );

    expectFallbackRequests(app);
    app.http
      .post("/api/notes/n1/archive")
      .reply(...problem(404, "not_found", "That note doesn't exist."));
    await app.dispatch(archiveNote("n1"));

    await app.expectState((state) => {
      expect(selectAccessNotice(state)).toBe(LOST);
      expect(state.router.current?.query).toEqual({ sort: "updated" });
    });
    await app.settle();
    expect(cachedNote(app, "n1")).toBeUndefined();
    expect(cachedList(app, "shared-1")).toBeUndefined();
  });

  it("leaves a note that answers 404 only when the notebook is really gone", async () => {
    const app = await inShared();
    expectFallbackRequests(app);
    app.http
      .get("/api/notes/n1")
      .reply(...problem(404, "not_found", "That note doesn't exist."));

    await app.navigate("notes.detail", {
      params: { noteId: "n1" },
      query: { notebook: "shared-1" },
    });

    await app.expectState((state) => {
      expect(state.router.current?.name).toBe("notes");
      expect(selectAccessNotice(state)).toBe(LOST);
    });
    await app.settle();
    expect(cachedNote(app, "n1")).toBeUndefined();
  });

  it("stays put when a note is missing but the notebook is still mine", async () => {
    const app = await inShared();
    app.http
      .get("/api/notebooks")
      .reply(200, notebooksOf(personalNotebook, sharedNotebook));
    app.http
      .get("/api/notes/n9")
      .reply(...problem(404, "not_found", "That note doesn't exist."));

    await app.navigate("notes.detail", {
      params: { noteId: "n9" },
      query: { notebook: "shared-1" },
    });

    await app.expectState((state) => {
      expect(selectRouteResolution(state)).toEqual({
        status: "failed",
        reason: "not-found",
        message: "That note doesn't exist.",
      });
    });
    await app.settle();
    expect(selectAccessNotice(app.getState())).toBeNull();
    expect(app.getState().router.current?.name).toBe("notes.detail");
  });

  it("does not leave on a network failure, which says nothing about access", async () => {
    const app = await inShared();
    app.http.get("/api/notebooks").replyWithError("socket hang up");

    await app.dispatch(verifyNotebookAccess("shared-1"));

    expect(selectAccessNotice(app.getState())).toBeNull();
    expect(app.getState().router.current?.query).toEqual({
      sort: "updated",
      notebook: "shared-1",
    });
    expect(selectNoteIds(app.getState())).toEqual(["n2", "n1"]);
  });

  it("lets the person dismiss the message", async () => {
    const app = await inShared();
    expectFallbackRequests(app);
    await app.dispatch(verifyNotebookAccess("shared-1"));
    await app.settle();
    expect(selectAccessNotice(app.getState())).toBe(LOST);

    app.dispatch(noticeDismissed());

    expect(selectAccessNotice(app.getState())).toBeNull();
  });

  it("forgets the message when the person signs out", async () => {
    const app = await inShared();
    expectFallbackRequests(app);
    await app.dispatch(verifyNotebookAccess("shared-1"));
    await app.settle();
    expect(selectAccessNotice(app.getState())).toBe(LOST);

    app.http.delete("/api/session").reply(204);
    await app.dispatch(signOut());

    expect(selectAccessNotice(app.getState())).toBeNull();
  });
});
