/** Server responses shared by store tests. They have the shapes in @keel-notes/contracts. */
export const session = { user: { id: "u1", name: "Ada" }, csrfToken: "csrf-1" };

export const apples = {
  id: "n1",
  title: "Apples",
  archived: false,
  updatedAt: "2026-11-01T10:00:00.000Z",
  revision: 1,
};
export const shopping = {
  id: "n2",
  title: "Shopping",
  archived: false,
  updatedAt: "2026-11-02T10:00:00.000Z",
  revision: 3,
};

/** One page of the notes list, as GET /api/notes answers. */
export const page = (
  items: readonly object[],
  nextCursor: string | null = null,
) => ({ items, nextCursor });

/** The first page of two notes, with no further page. */
export const notes = page([apples, shopping]);

/** What GET /api/notes/{noteId} answers for a list item and its body. */
export const snapshotOf = (
  item: { id: string; title: string; updatedAt: string; revision: number },
  body: string,
  archived = false,
) => ({
  note: {
    id: item.id,
    title: item.title,
    body,
    archived,
    updatedAt: item.updatedAt,
  },
  revision: item.revision,
});

/** What a write answers: the receipt for its command. */
export const receiptOf = (revision: number) => ({
  commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a10",
  eventId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a11",
  revision,
});

const problemBody = (status: number, code: string, detail: string) => ({
  type: "about:blank",
  title: code,
  status,
  code,
  detail,
  requestId: "req-1",
});

/** An RFC 9457 reply for Nock: `app.http.get(path).reply(...problem(409, "code", "Sentence."))`. */
export const problem = (
  status: number,
  code: string,
  detail: string,
): [number, object, Record<string, string>] => [
  status,
  problemBody(status, code, detail),
  { "content-type": "application/problem+json" },
];

/** The signed-in person's own notebook, as GET /api/notebooks lists it. */
export const personalNotebook = {
  id: "personal-u1",
  name: "Ada's notes",
  role: "owner",
  personal: true,
  revision: 4,
};
/** A notebook another person shared with the signed-in one. */
export const sharedNotebook = {
  id: "shared-1",
  name: "Grace's notes",
  role: "member",
  personal: false,
  revision: 9,
};

/** What GET /api/notebooks answers. */
export const notebooksOf = (...items: readonly object[]) => ({ items });

export const ada = { userId: "u1", name: "Ada", role: "owner" };
export const mel = { userId: "u2", name: "Mel", role: "member" };

/** What GET /api/notebooks/{id}/members answers. */
export const membersOf = (
  notebookId: string,
  membersRevision: number,
  ...people: readonly object[]
) => ({ notebookId, membersRevision, members: people });

/** What a committed membership change answers. */
export const membershipReceiptOf = (
  revision: number,
  membersRevision: number,
) => ({
  commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a20",
  eventId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a21",
  revision,
  membersRevision,
});

/**
 * What a notebook's live connection sends as `data` of each snapshot: the
 * notebook's revision and the same first page the HTTP list returns.
 */
export const liveNotebookOf = (
  notebookId: string,
  revision: number,
  items: readonly object[],
  nextCursor: string | null = null,
  lastEvent: object | null = null,
) => ({ notebookId, revision, notes: page(items, nextCursor), lastEvent });

/**
 * A public note event as the live connection and the queue carry it: a
 * CloudEvents 1.0 envelope, with the notebook's revision and the title.
 */
export const noteEventOf = (
  id: string,
  type: "created" | "renamed" | "archived",
  notebookId: string,
  notebookRevision: number,
  title: string,
  subject = "n1",
) => ({
  specversion: "1.0",
  source: "urn:keel:notes",
  id,
  type: `dev.keel.notes.${type}.v1`,
  subject,
  time: "2026-12-01T10:00:00.000Z",
  datacontenttype: "application/json",
  data: { notebookId, notebookRevision, title },
});

/** The public event of an attachment becoming ready on a note. */
export const attachmentEventOf = (
  id: string,
  notebookId: string,
  notebookRevision: number,
  title: string,
  attachment: { id: string; fileName: string; size: number },
  subject = "n1",
) => ({
  specversion: "1.0",
  source: "urn:keel:notes",
  id,
  type: "dev.keel.notes.attachment.added.v1",
  subject,
  time: "2026-12-01T10:00:00.000Z",
  datacontenttype: "application/json",
  data: {
    notebookId,
    notebookRevision,
    title,
    attachmentId: attachment.id,
    fileName: attachment.fileName,
    size: attachment.size,
  },
});

/** One line of a notebook's activity, as GET /api/notebooks/{id}/activity lists it. */
export const activityLineOf = (
  eventId: string,
  kind: "created" | "renamed" | "archived" | "attached",
  title: string,
  notebookRevision: number,
  actor: { userId: string; name: string } = { userId: "u2", name: "Mel" },
) => ({
  eventId,
  kind,
  noteId: "n1",
  title,
  actor,
  notebookRevision,
  occurredAt: "2026-12-01T10:00:00.000Z",
});

/** What GET /api/notebooks/{id}/activity answers. */
export const activityOf = (
  notebookId: string,
  ...items: readonly object[]
) => ({ notebookId, items });

/** Where a notebook's live connection opens. */
export const livePath = (notebookId: string): string =>
  `/api/notebooks/${notebookId}/live`;

/**
 * Sends a notebook snapshot as the server does: the frame's revision is the
 * notebook's, and `data` repeats it with the first page.
 */
export function pushNotebook(
  live: { push(path: string, data: unknown, revision?: number): void },
  notebookId: string,
  revision: number,
  items: readonly object[],
  nextCursor: string | null = null,
  lastEvent: object | null = null,
): void {
  live.push(
    livePath(notebookId),
    liveNotebookOf(notebookId, revision, items, nextCursor, lastEvent),
    revision,
  );
}
