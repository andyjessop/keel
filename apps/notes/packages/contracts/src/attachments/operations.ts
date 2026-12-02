import { z } from "zod";
import { commandId, eventId, noteId, revision } from "../notes/model.ts";
import {
  ATTACHMENTS_PER_NOTE_MAX,
  attachment,
  attachmentId,
  attachmentSize,
  contentType,
  fileName,
  sha256,
} from "./model.ts";

/** Reserve room for a file on a note. The size and hash are what the bytes must turn out to be. */
export const reserveInput = z.strictObject({
  noteId,
  commandId,
  fileName,
  contentType,
  size: attachmentSize,
  sha256,
});
/** The receipt of a reservation: where to send the bytes. */
export const reserveReceipt = z.strictObject({
  commandId,
  attachmentId,
  uploadPath: z.string().regex(/^\/api\/attachments\/[^/]+\/content$/),
});

/** The bytes themselves travel as a stream beside this, never inside it. */
export const uploadInput = z.strictObject({ attachmentId });
/** What the Worker found in storage after the upload. It is what the reservation said. */
export const uploaded = z.strictObject({
  attachmentId,
  size: attachmentSize,
  sha256,
});

export const finaliseInput = z.strictObject({ attachmentId, commandId });
/** Receipt of the finalise command: the event it published and the notebook's revision, and the attachment now ready. */
export const finaliseReceipt = z.strictObject({
  commandId,
  eventId,
  revision,
  attachment,
});

export const listInput = z.strictObject({ noteId });
export const attachmentList = z.strictObject({
  items: z.array(attachment).max(ATTACHMENTS_PER_NOTE_MAX),
});

export const downloadInput = z.strictObject({ attachmentId });

export const refusalCode = z.enum([
  "forbidden",
  "not_found",
  "too_large",
  "too_many_attachments",
  "note_archived",
  "size_mismatch",
  "integrity_mismatch",
  "not_reserved",
  "not_uploaded",
  "command_id_reused",
]);

export const reserveOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt: reserveReceipt }),
  z.strictObject({
    ok: z.literal(false),
    refusal: z.strictObject({
      code: refusalCode.extract([
        "not_found",
        "too_large",
        "too_many_attachments",
        "note_archived",
        "command_id_reused",
        "not_reserved",
      ]),
    }),
  }),
]);
export const uploadOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), uploaded }),
  z.strictObject({
    ok: z.literal(false),
    refusal: z.strictObject({
      code: refusalCode.extract([
        "forbidden",
        "not_found",
        "size_mismatch",
        "integrity_mismatch",
        "not_reserved",
      ]),
    }),
  }),
]);
export const finaliseOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt: finaliseReceipt }),
  z.strictObject({
    ok: z.literal(false),
    refusal: z.strictObject({
      code: refusalCode.extract([
        "forbidden",
        "not_found",
        "not_reserved",
        "not_uploaded",
        "size_mismatch",
        "integrity_mismatch",
        "command_id_reused",
      ]),
    }),
  }),
]);
export const listOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), list: attachmentList }),
  z.strictObject({
    ok: z.literal(false),
    refusal: z.strictObject({ code: refusalCode.extract(["not_found"]) }),
  }),
]);
export const downloadOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), attachment }),
  z.strictObject({
    ok: z.literal(false),
    refusal: z.strictObject({ code: refusalCode.extract(["not_found"]) }),
  }),
]);

export type ReserveInput = z.infer<typeof reserveInput>;
export type ReserveReceipt = z.infer<typeof reserveReceipt>;
export type ReserveOutcome = z.infer<typeof reserveOutcome>;
export type UploadInput = z.infer<typeof uploadInput>;
export type Uploaded = z.infer<typeof uploaded>;
export type UploadOutcome = z.infer<typeof uploadOutcome>;
export type FinaliseInput = z.infer<typeof finaliseInput>;
export type FinaliseReceipt = z.infer<typeof finaliseReceipt>;
export type FinaliseOutcome = z.infer<typeof finaliseOutcome>;
export type ListInput = z.infer<typeof listInput>;
export type AttachmentList = z.infer<typeof attachmentList>;
export type ListOutcome = z.infer<typeof listOutcome>;
export type DownloadInput = z.infer<typeof downloadInput>;
export type DownloadOutcome = z.infer<typeof downloadOutcome>;
export type RefusalCode = z.infer<typeof refusalCode>;
