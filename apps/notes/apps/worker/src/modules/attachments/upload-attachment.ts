import type {
  UploadInput,
  UploadOutcome,
} from "@keel-notes/contracts/attachments";
import { eq } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { findForUploader } from "./access.ts";
import type { AttachmentsDeps } from "./deps.ts";
import { attachments } from "./schema.ts";
import { objectKey, readStored } from "./storage.ts";

/** What arrived with the request: the bytes as a stream, and the length the client said they have. */
export interface Incoming {
  contentLength: number | null;
  body: ReadableStream<Uint8Array> | null;
}

/**
 * R2 refuses a body whose SHA-256 isn't the one it was given. Cloudflare's
 * error for that is code 10037 (BadDigest), whose message says "checksum".
 */
function isChecksumRefusal(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /\(10037\)|checksum/i.test(message);
}

/**
 * Streams an attachment's bytes into R2 under the key its id decides, and
 * checks what was stored against the reservation. The Worker never holds the
 * file: the request's body goes straight to the bucket.
 *
 * Both checks use what R2 says about the object, never what the caller says:
 *
 * - Size: the request must declare a `Content-Length` equal to the reserved
 *   size before anything is read, and R2 is given the body with that length.
 *   Afterwards the stored object's size is read back and compared.
 * - Integrity: R2 is asked to verify the body's SHA-256 against the reserved
 *   one as it writes (`put` with `sha256`). A body that hashes differently is
 *   refused and R2 keeps nothing new, and the stored object's checksum is read
 *   back and compared too. The hash is computed by R2 while it streams, not
 *   by this code.
 *
 * Only the person who reserved it may upload, and only while the reservation
 * is live. A second upload of the same bytes is fine: the key and the content
 * are the same, so it ends where the first did, which is how a retry after a
 * lost reply converges. After the write the row is read once more: if the
 * sweep took the reservation meanwhile, the object this call just wrote is
 * deleted again, so a late upload can't leave bytes behind a deleted row.
 * Nothing here writes to D1. The attachment becomes ready only in finalise.
 */
export async function storeAttachmentBytes(
  deps: AttachmentsDeps,
  actor: Actor,
  input: UploadInput,
  incoming: Incoming,
): Promise<UploadOutcome> {
  const { db, bucket } = deps;
  const found = await findForUploader(db, actor.userId, input.attachmentId);
  if (!found.found) {
    return { ok: false, refusal: { code: found.refusal } };
  }
  const { row } = found;
  const uploaded = {
    attachmentId: row.id,
    size: row.size,
    sha256: row.sha256,
  };
  if (row.status === "ready") {
    // Already finished, so there is nothing to write and nothing to check.
    return { ok: true, uploaded };
  }
  if (row.status !== "reserved" || row.expiresAt <= deps.now()) {
    return { ok: false, refusal: { code: "not_reserved" } };
  }
  if (
    incoming.body === null ||
    incoming.contentLength === null ||
    incoming.contentLength !== row.size
  ) {
    return { ok: false, refusal: { code: "size_mismatch" } };
  }

  try {
    await bucket.put(objectKey(row.id), incoming.body, {
      sha256: row.sha256,
      httpMetadata: { contentType: row.contentType },
      customMetadata: { attachmentId: row.id },
    });
  } catch (error) {
    if (isChecksumRefusal(error)) {
      return { ok: false, refusal: { code: "integrity_mismatch" } };
    }
    throw error;
  }

  const stored = await readStored(bucket, row.id);
  if (stored === undefined || stored.size !== row.size) {
    await bucket.delete(objectKey(row.id));
    return { ok: false, refusal: { code: "size_mismatch" } };
  }
  if (stored.sha256 !== row.sha256) {
    await bucket.delete(objectKey(row.id));
    return { ok: false, refusal: { code: "integrity_mismatch" } };
  }

  const now = await db
    .select({ status: attachments.status })
    .from(attachments)
    .where(eq(attachments.id, row.id))
    .get();
  if (now?.status !== "reserved" && now?.status !== "ready") {
    await bucket.delete(objectKey(row.id));
    return { ok: false, refusal: { code: "not_reserved" } };
  }
  return { ok: true, uploaded };
}
