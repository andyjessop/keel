import { z } from "zod";
import { publicNoteEvent } from "../notes/events/note-events.ts";
import { commandId, eventId } from "../notes/model.ts";
import { notePage } from "../notes/operations.ts";
import { userId } from "../session/public.ts";
import {
  member,
  memberEmail,
  notebookId,
  notebookRevision,
  notebookSummary,
} from "./model.ts";

export const MEMBERS_MAX = 500;
export const NOTEBOOKS_MAX = 200;

export const listNotebooksInput = z.strictObject({});
export const listMembersInput = z.strictObject({ notebookId });
/**
 * `expectedRevision` is the `membersRevision` of the member list the owner was
 * looking at. It moves only when membership changes, so a teammate writing a
 * note does not make an owner's share request stale.
 */
export const addMemberInput = z.strictObject({
  notebookId,
  commandId,
  expectedRevision: notebookRevision,
  email: memberEmail,
});
export const removeMemberInput = z.strictObject({
  notebookId,
  commandId,
  expectedRevision: notebookRevision,
  userId,
});

export const notebookList = z.strictObject({
  items: z.array(notebookSummary).max(NOTEBOOKS_MAX),
});
export const memberList = z.strictObject({
  notebookId,
  /** Pass this as `expectedRevision` when adding or removing a member. */
  membersRevision: notebookRevision,
  members: z.array(member).max(MEMBERS_MAX),
});

/**
 * What a live notebook connection sends every time the notebook changes: the
 * notebook's watermark and the first page of its active notes, the same
 * projection `GET /api/notebooks/{notebookId}/notes` returns without a
 * cursor. It is a full snapshot, so a newer one replaces an older one whole.
 * `revision` repeats the revision of the frame that carries it, so a client
 * can show which revision it is looking at. Later pages are fetched over HTTP.
 *
 * `lastEvent` is the newest public note event the delivery pipeline has
 * applied for this notebook, exactly as it was published: same id, source,
 * type, subject and data. It is `null` until one has been. Only a current
 * member's socket ever carries it.
 */
export const liveNotebook = z.strictObject({
  notebookId,
  revision: notebookRevision,
  notes: notePage,
  lastEvent: publicNoteEvent.nullable(),
});

/** Where a notebook's live connection upgrades. Only members are served. */
export function liveNotebookPath(id: string): string {
  return `/api/notebooks/${encodeURIComponent(id)}/live`;
}

/**
 * What a committed membership change says: its command, a fresh event id,
 * the notebook's watermark after the change and its new members revision.
 */
export const membershipReceipt = z.strictObject({
  commandId,
  eventId,
  revision: notebookRevision,
  membersRevision: notebookRevision,
});

export const refusalCode = z.enum([
  "forbidden",
  "not_found",
  "not_a_user",
  "already_member",
  "revision_conflict",
  "command_id_reused",
  "cannot_remove_owner",
]);

export const membersRefusal = z.strictObject({
  code: refusalCode.extract(["not_found"]),
});
export const addMemberRefusal = z.strictObject({
  code: refusalCode.extract([
    "forbidden",
    "not_found",
    "not_a_user",
    "already_member",
    "revision_conflict",
    "command_id_reused",
  ]),
});
export const removeMemberRefusal = z.strictObject({
  code: refusalCode.extract([
    "forbidden",
    "not_found",
    "cannot_remove_owner",
    "revision_conflict",
    "command_id_reused",
  ]),
});

export const listNotebooksOutcome = z.strictObject({
  ok: z.literal(true),
  notebooks: notebookList,
});
export const listMembersOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), members: memberList }),
  z.strictObject({ ok: z.literal(false), refusal: membersRefusal }),
]);
export const addMemberOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt: membershipReceipt }),
  z.strictObject({ ok: z.literal(false), refusal: addMemberRefusal }),
]);
export const removeMemberOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt: membershipReceipt }),
  z.strictObject({ ok: z.literal(false), refusal: removeMemberRefusal }),
]);

export type ListNotebooksInput = z.infer<typeof listNotebooksInput>;
export type ListMembersInput = z.infer<typeof listMembersInput>;
export type AddMemberInput = z.infer<typeof addMemberInput>;
export type RemoveMemberInput = z.infer<typeof removeMemberInput>;
export type LiveNotebook = z.infer<typeof liveNotebook>;
export type NotebookList = z.infer<typeof notebookList>;
export type MemberList = z.infer<typeof memberList>;
export type MembershipReceipt = z.infer<typeof membershipReceipt>;
export type ListNotebooksOutcome = z.infer<typeof listNotebooksOutcome>;
export type ListMembersOutcome = z.infer<typeof listMembersOutcome>;
export type AddMemberOutcome = z.infer<typeof addMemberOutcome>;
export type RemoveMemberOutcome = z.infer<typeof removeMemberOutcome>;
export type MembershipRefusalCode = z.infer<typeof refusalCode>;
