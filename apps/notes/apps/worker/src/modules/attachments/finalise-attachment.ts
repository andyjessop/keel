import type {
  FinaliseInput,
  FinaliseOutcome,
} from "@keel-notes/contracts/attachments";
import { and, eq, gt } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { findForUploader, onActorsNote } from "./access.ts";
import { commit, replay } from "./commit.ts";
import type { AttachmentsDeps } from "./deps.ts";
import { outboxForAttachment } from "./events.ts";
import {
  bumpNotebook,
  findReceipt,
  inputHash,
  noReceiptYet,
  receiptFromAttachment,
} from "./receipts.ts";
import { attachments } from "./schema.ts";
import { readStored, toAttachment } from "./storage.ts";

const OPERATION = "attachments.finalise";

/**
 * Makes a reserved attachment ready, once per command id, after checking that
 * the stored bytes are the ones that were reserved.
 *
 * The order matters, because R2 and D1 can't commit together:
 *
 * 1. A replay of this command returns its receipt (if the actor can still
 *    reach the note) and nothing else is looked at, so a retry after a lost
 *    reply never depends on the bucket.
 * 2. Otherwise the actor must be the reserving person, on a note they can
 *    reach, and the reservation must be live.
 * 3. R2 is asked what it holds under the attachment's key. Nothing stored is
 *    `not_uploaded`; a different size or SHA-256 is a mismatch. Only bytes that
 *    match go on.
 * 4. One D1 batch: a guarded `UPDATE` to `ready` (only if still reserved and
 *    unexpired, by this uploader, on a note they can still reach, and this
 *    command has no receipt), the notebook's revision bump, the receipt
 *    (which copies that revision) and the outbox row for
 *    `dev.keel.notes.attachment.added.v1`. If the update matched nothing none
 *    of the others is written.
 *
 * If a Worker dies between 3 and 4, the bytes are in R2 and the row is still
 * `reserved`: the caller's retry runs 3 and 4 again and converges, or the
 * sweep reclaims both.
 */
export async function finaliseAttachment(
  deps: AttachmentsDeps,
  actor: Actor,
  input: FinaliseInput,
): Promise<FinaliseOutcome> {
  const { db } = deps;
  const hash = await inputHash(OPERATION, { attachmentId: input.attachmentId });
  const earlier = await findReceipt(
    db,
    actor.userId,
    OPERATION,
    input.commandId,
  );
  if (earlier) {
    const replayed = await replay<never>(
      db,
      { actorId: actor.userId, hash },
      earlier,
    );
    return replayed.ok
      ? receiptOutcome(deps, input.commandId, replayed.receipt)
      : { ok: false, refusal: replayed.refusal };
  }

  const found = await findForUploader(db, actor.userId, input.attachmentId);
  if (!found.found) {
    return { ok: false, refusal: { code: found.refusal } };
  }
  const { row } = found;
  const now = deps.now();
  if (row.status !== "reserved" || row.expiresAt <= now) {
    return { ok: false, refusal: { code: "not_reserved" } };
  }
  const stored = await readStored(deps.bucket, row.id);
  if (stored === undefined) {
    return { ok: false, refusal: { code: "not_uploaded" } };
  }
  if (stored.size !== row.size) {
    return { ok: false, refusal: { code: "size_mismatch" } };
  }
  if (stored.sha256 !== row.sha256) {
    return { ok: false, refusal: { code: "integrity_mismatch" } };
  }
  if (deps.faults.failBeforeFinalise(row.id)) {
    throw new Error("Injected failure between the stored bytes and D1.");
  }

  const eventId = deps.newEventId();
  const fields = {
    actorId: actor.userId,
    operation: OPERATION,
    commandId: input.commandId,
    hash,
    attachmentId: row.id,
    eventId,
    now,
  } as const;
  const result = await commit(db, {
    actorId: actor.userId,
    operation: OPERATION,
    commandId: input.commandId,
    hash,
    statements: [
      db
        .update(attachments)
        .set({ status: "ready", readyAt: now, lastEventId: eventId })
        .where(
          and(
            eq(attachments.id, row.id),
            eq(attachments.status, "reserved"),
            gt(attachments.expiresAt, now),
            eq(attachments.uploaderId, actor.userId),
            onActorsNote(actor.userId),
            noReceiptYet(actor.userId, OPERATION, input.commandId),
          ),
        ),
      bumpNotebook(row.id, eventId),
      receiptFromAttachment(fields, true),
      outboxForAttachment({
        eventId,
        actorId: actor.userId,
        attachmentId: row.id,
        now,
      }),
    ],
    diagnose: async () => {
      const again = await findForUploader(db, actor.userId, row.id);
      if (!again.found) {
        return again.refusal;
      }
      if (
        again.row.status !== "reserved" ||
        again.row.expiresAt <= deps.now()
      ) {
        return "not_reserved";
      }
      throw new Error(
        "The guarded attachment update wrote nothing and left no receipt.",
      );
    },
  });
  if (!result.ok) {
    return result;
  }
  if (deps.faults.loseFinaliseReply(row.id)) {
    throw new Error("Injected failure after the finalise committed.");
  }
  return receiptOutcome(deps, input.commandId, result.receipt);
}

/** The finalise receipt as the caller reads it, with the attachment as it is now. */
async function receiptOutcome(
  deps: AttachmentsDeps,
  commandId: string,
  receipt: {
    attachmentId: string;
    eventId: string | null;
    revision: number | null;
  },
): Promise<FinaliseOutcome> {
  const row = await deps.db
    .select()
    .from(attachments)
    .where(eq(attachments.id, receipt.attachmentId))
    .get();
  if (
    row === undefined ||
    row.status !== "ready" ||
    receipt.eventId === null ||
    receipt.revision === null
  ) {
    // The sweep never touches a ready row, so this is a receipt of a finalise that did not complete.
    throw new Error(
      "A finalise receipt names an attachment that is not ready.",
    );
  }
  return {
    ok: true,
    receipt: {
      commandId,
      eventId: receipt.eventId,
      revision: receipt.revision,
      attachment: toAttachment(row),
    },
  };
}
