import type { Attachment } from "@keel-notes/contracts/attachments";

import type { attachments } from "./schema.ts";

/**
 * Where an attachment's bytes are kept. It is derived from the attachment id
 * and nothing the person typed, so a file name can't pick, collide with or
 * climb out of a key.
 */
export function objectKey(attachmentId: string): string {
  return `attachments/${attachmentId}`;
}

export interface StoredBytes {
  size: number;
  /** Lowercase hex, as R2 computed it. Undefined if the object has no SHA-256. */
  sha256: string | undefined;
}

/** What R2 holds under a key now: its size and the SHA-256 it computed on the way in. */
export async function readStored(
  bucket: R2Bucket,
  attachmentId: string,
): Promise<StoredBytes | undefined> {
  const head = await bucket.head(objectKey(attachmentId));
  if (head === null) {
    return undefined;
  }
  return { size: head.size, sha256: head.checksums.toJSON().sha256 };
}

/** The public shape of a row. Only a ready row is ever shown. */
export function toAttachment(
  row: Pick<
    typeof attachments.$inferSelect,
    "id" | "noteId" | "fileName" | "contentType" | "size"
  >,
): Attachment {
  return {
    id: row.id,
    noteId: row.noteId,
    fileName: row.fileName,
    contentType: row.contentType,
    size: row.size,
    status: "ready",
  };
}

/**
 * A `Content-Disposition` value that makes the browser save the bytes under
 * the person's file name and never display them. The plain `filename` is an
 * ASCII fallback with every character a header could misread replaced, and
 * `filename*` carries the real name, percent-encoded as RFC 8187 says.
 */
export function contentDisposition(fileName: string): string {
  const fallback = [...fileName]
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code > 126 || '"\\%;'.includes(char) ? "_" : char;
    })
    .join("");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
