import { z } from "zod";
import { noteId } from "../notes/model.ts";

/** An attachment id is opaque to callers. Only the Worker assigns it, and it names the stored object. */
export const attachmentId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

/** The most bytes one attachment may have: 10 MiB. The Worker refuses a bigger reservation. */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** The most attachments a note may hold, reserved or ready. The list is never paged. */
export const ATTACHMENTS_PER_NOTE_MAX = 25;

const hasNoControlCharacters = (value: string): boolean =>
  [...value].every((char) => {
    const code = char.charCodeAt(0);
    return code >= 32 && code !== 127;
  });

/**
 * What the file was called where it came from. It is shown and offered as the
 * download's name, and it is never used to decide where the bytes are kept: no
 * path separators or control characters, so it can't be mistaken for a path
 * or break out of a header.
 */
export const fileName = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(hasNoControlCharacters, "The file name has a control character.")
  .refine(
    (value) => !/[\\/]/.test(value),
    "The file name has a path separator.",
  );

/** A media type without parameters, such as `image/png`. */
export const contentType = z
  .string()
  .max(127)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*\/[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*$/,
  );

/** Declared size in bytes. The upper bound is the operation's refusal (`too_large`), so the caller is told why. */
export const attachmentSize = z.int().min(1);
/** The SHA-256 of the bytes, as 64 lowercase hex characters. */
export const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

/** Where an attachment's bytes are uploaded and downloaded. One path, two methods: PUT and GET. */
export const attachmentContentPath = (id: string): string =>
  `/api/attachments/${encodeURIComponent(id)}/content`;

/**
 * An attachment as a member sees it. Only a ready attachment is ever shown, so
 * `status` has one value. The hash, who uploaded it and where it is kept are
 * not part of it.
 */
export const attachment = z.strictObject({
  id: attachmentId,
  noteId,
  fileName,
  contentType,
  size: attachmentSize,
  status: z.literal("ready"),
});

export type Attachment = z.infer<typeof attachment>;
