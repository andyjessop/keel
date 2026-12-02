import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENTS_PER_NOTE_MAX,
  attachmentContentPath,
  type ReserveInput,
  type ReserveOutcome,
} from "@keel-notes/contracts/attachments";
import { eq, sql } from "drizzle-orm";
import { inActorsNotebook, notes } from "../notes/public.ts";
import type { Actor } from "../session/public.ts";
import { reachableNote } from "./access.ts";
import { commit } from "./commit.ts";
import type { AttachmentsDeps } from "./deps.ts";
import { inputHash, noReceiptYet, receiptFromAttachment } from "./receipts.ts";
import { attachments } from "./schema.ts";

const OPERATION = "attachments.reserve";

/**
 * Claims room for a file on a note, once per command id. Nothing is stored and
 * nothing is visible to other members: the row is `reserved`, with the size
 * and SHA-256 the bytes must turn out to have, until it expires.
 *
 * One D1 batch: insert the row unless this command already committed, the note
 * is gone from the actor's reach, the note is archived, or it already holds
 * the most attachments it may (a reservation that has run out doesn't count),
 * then the receipt from the row this very attempt inserted. A replay returns
 * the original receipt as long as the actor can still reach the note and the
 * reservation still exists.
 */
export async function reserveAttachment(
  deps: AttachmentsDeps,
  actor: Actor,
  input: ReserveInput,
): Promise<ReserveOutcome> {
  if (input.size > ATTACHMENT_MAX_BYTES) {
    return { ok: false, refusal: { code: "too_large" } };
  }
  const { db } = deps;
  const now = deps.now();
  const attachmentId = deps.newAttachmentId();
  const eventId = deps.newEventId();
  const hash = await inputHash(OPERATION, {
    noteId: input.noteId,
    fileName: input.fileName,
    contentType: input.contentType,
    size: input.size,
    sha256: input.sha256,
  });
  const occupied = sql`(SELECT count(*) FROM ${attachments} WHERE ${attachments.noteId} = ${input.noteId} AND (${attachments.status} = 'ready' OR (${attachments.status} = 'reserved' AND ${attachments.expiresAt} > ${now})))`;

  const result = await commit(db, {
    actorId: actor.userId,
    operation: OPERATION,
    commandId: input.commandId,
    hash,
    statements: [
      sql`
        INSERT INTO ${attachments}
          (id, note_id, file_name, content_type, size, sha256, status, uploader_id, last_event_id, expires_at, created_at)
        SELECT ${attachmentId}, ${notes.id}, ${input.fileName}, ${input.contentType}, ${input.size}, ${input.sha256},
               'reserved', ${actor.userId}, ${eventId}, ${now + deps.reservationTtlMs}, ${now}
        FROM ${notes}
        WHERE ${notes.id} = ${input.noteId}
          AND ${notes.archived} = 0
          AND ${inActorsNotebook(actor.userId)}
          AND ${noReceiptYet(actor.userId, OPERATION, input.commandId)}
          AND ${occupied} < ${ATTACHMENTS_PER_NOTE_MAX}`,
      receiptFromAttachment(
        {
          actorId: actor.userId,
          operation: OPERATION,
          commandId: input.commandId,
          hash,
          attachmentId,
          eventId,
          now,
        },
        false,
      ),
    ],
    // `commit` has already looked for a receipt, so the insert can only have
    // been stopped by the note: unreachable, archived, or full.
    diagnose: async () => {
      const note = await reachableNote(db, actor.userId, input.noteId);
      if (note === undefined) {
        return "not_found";
      }
      if (note.archived) {
        return "note_archived";
      }
      const [row] = await db.all<{ count: number }>(
        sql`SELECT ${occupied} AS count`,
      );
      if ((row?.count ?? 0) >= ATTACHMENTS_PER_NOTE_MAX) {
        return "too_many_attachments";
      }
      throw new Error(
        "The guarded attachment insert wrote nothing and left no receipt.",
      );
    },
  });
  if (!result.ok) {
    return result;
  }
  // A replay can outlive the reservation: the sweep deletes an expired one.
  const row = await db
    .select({ status: attachments.status, expiresAt: attachments.expiresAt })
    .from(attachments)
    .where(eq(attachments.id, result.receipt.attachmentId))
    .get();
  if (
    row === undefined ||
    row.status === "expired" ||
    (row.status === "reserved" && row.expiresAt <= now)
  ) {
    return { ok: false, refusal: { code: "not_reserved" } };
  }
  return {
    ok: true,
    receipt: {
      commandId: input.commandId,
      attachmentId: result.receipt.attachmentId,
      uploadPath: attachmentContentPath(result.receipt.attachmentId),
    },
  };
}
