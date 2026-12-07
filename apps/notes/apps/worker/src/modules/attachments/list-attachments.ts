import {
  ATTACHMENTS_PER_NOTE_MAX,
  type ListInput,
  type ListOutcome,
} from "@keel-notes/contracts/attachments";
import { and, asc, eq } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { onActorsNote, reachableNote } from "./access.ts";
import type { AttachmentsDeps } from "./deps.ts";
import { attachments } from "./schema.ts";
import { toAttachment } from "./storage.ts";

/**
 * A note's ready attachments, oldest first. A note holds at most
 * `ATTACHMENTS_PER_NOTE_MAX`, so there is no paging. A note the actor can't
 * reach, whether it exists or not, is `not_found`, and so is a person who
 * has just been removed from its notebook. Reserved and expired attachments
 * are never listed.
 */
export async function listAttachments(
  deps: AttachmentsDeps,
  actor: Actor,
  input: ListInput,
): Promise<ListOutcome> {
  if (
    (await reachableNote(deps.db, actor.userId, input.noteId)) === undefined
  ) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  const rows = await deps.db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.noteId, input.noteId),
        eq(attachments.status, "ready"),
        onActorsNote(actor.userId),
      ),
    )
    .orderBy(asc(attachments.readyAt), asc(attachments.id))
    .limit(ATTACHMENTS_PER_NOTE_MAX);
  return { ok: true, list: { items: rows.map(toAttachment) } };
}
