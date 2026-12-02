import type {
  DownloadInput,
  DownloadOutcome,
} from "@keel-notes/contracts/attachments";
import { and, eq } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { onActorsNote } from "./access.ts";
import type { AttachmentsDeps } from "./deps.ts";
import { attachments } from "./schema.ts";
import { toAttachment } from "./storage.ts";

/**
 * Decides whether this person may download this attachment right now, and says
 * what it is. The answer is read from D1 in the same statement that checks
 * membership of the note's notebook, so a removed member's next request is
 * `not_found`, exactly as for an id that doesn't exist. A reserved or expired
 * attachment is not downloadable by anyone, its uploader included.
 *
 * The caller then streams the object from R2. Access is decided once, at the
 * start of the request: a member removed while a download is in flight still
 * receives the rest of it, and nothing after.
 */
export async function getAttachment(
  deps: AttachmentsDeps,
  actor: Actor,
  input: DownloadInput,
): Promise<DownloadOutcome> {
  const row = await deps.db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.id, input.attachmentId),
        eq(attachments.status, "ready"),
        onActorsNote(actor.userId),
      ),
    )
    .get();
  return row === undefined
    ? { ok: false, refusal: { code: "not_found" } }
    : { ok: true, attachment: toAttachment(row) };
}
