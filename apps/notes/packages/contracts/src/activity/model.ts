import { z } from "zod";
import { notebookId, notebookRevision } from "../notebooks/model.ts";
import { eventId, noteId, noteTitle } from "../notes/model.ts";
import { userId } from "../session/public.ts";

export const ACTIVITY_LIMIT_DEFAULT = 20;
export const ACTIVITY_LIMIT_MAX = 50;

/** What happened to the note. `attached` is a file added to it. */
export const activityKind = z.enum([
  "created",
  "renamed",
  "archived",
  "attached",
]);

/**
 * One line of a notebook's activity: who did what to which note. The actor is
 * shown as other members see anyone: a public user id and a name, never an
 * email. `eventId` is the id of the public note event this line came from, so
 * a client can tell whether it has the line for the event it just received.
 */
export const activityItem = z.strictObject({
  eventId,
  kind: activityKind,
  noteId,
  /** The note's title when it happened. */
  title: noteTitle,
  actor: z.strictObject({ userId, name: z.string().min(1).max(200) }),
  notebookRevision,
  occurredAt: z.iso.datetime({ offset: true }),
});

/** The newest activity of one notebook, newest first, at most `ACTIVITY_LIMIT_MAX` lines. */
export const activityList = z.strictObject({
  notebookId,
  items: z.array(activityItem).max(ACTIVITY_LIMIT_MAX),
});

export type ActivityKind = z.infer<typeof activityKind>;
export type ActivityItem = z.infer<typeof activityItem>;
export type ActivityList = z.infer<typeof activityList>;
