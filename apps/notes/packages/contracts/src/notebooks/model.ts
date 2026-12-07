import { z } from "zod";

import { userId } from "../session/public.ts";

/** A notebook id is opaque to callers. Only the Worker assigns it. */
export const notebookId = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
export const notebookName = z.string().min(1).max(200);
/** What a person is in a notebook. Only an owner manages who else belongs. */
export const notebookRole = z.enum(["owner", "member"]);
/** A count of committed changes. It only ever goes up. */
export const notebookRevision = z.int().nonnegative();

/**
 * One notebook the signed-in person belongs to. `personal` marks their own
 * personal notebook, the one the app opens by default. `revision` is the notebook's
 * watermark: it rises with every committed change to its notes or its
 * members, so a reader can tell whether anything has changed since it looked.
 */
export const notebookSummary = z.strictObject({
  id: notebookId,
  name: notebookName,
  role: notebookRole,
  personal: z.boolean(),
  revision: notebookRevision,
});

/**
 * Someone who belongs to a notebook, as another member sees them: the public
 * user id, a display name and their role. Never an email address.
 */
export const member = z.strictObject({
  userId,
  name: z.string().min(1).max(200),
  role: notebookRole,
});

/**
 * The email an owner types to share with an existing account. The Worker
 * matches it without regard to case, and never sends it back.
 */
export const memberEmail = z.email().max(320);

export type NotebookSummary = z.infer<typeof notebookSummary>;
export type Member = z.infer<typeof member>;
export type NotebookRole = z.infer<typeof notebookRole>;
