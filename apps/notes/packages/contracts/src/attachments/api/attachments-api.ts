import { z } from "zod";
import { commandId, noteId } from "../../notes/model.ts";
import {
  commonProblems,
  failure,
  problemOf,
  success,
} from "../../problem/public.ts";
import {
  csrfHeaders,
  type SecurityRequirements,
  securityRequirements,
  problems as sessionProblems,
} from "../../session/public.ts";
import { attachmentId } from "../model.ts";
import {
  attachmentList,
  type FinaliseInput,
  finaliseInput,
  finaliseReceipt,
  type ReserveInput,
  refusalCode,
  reserveInput,
  reserveReceipt,
  uploaded,
} from "../operations.ts";

export const problems = {
  400: commonProblems[400],
  401: sessionProblems[401],
  403: sessionProblems[403],
  404: problemOf(404, z.literal("not_found")),
  409: problemOf(
    409,
    refusalCode.extract([
      "not_reserved",
      "not_uploaded",
      "note_archived",
      "too_many_attachments",
      "command_id_reused",
    ]),
  ),
  413: problemOf(413, z.literal("too_large")),
  422: problemOf(
    422,
    refusalCode.extract(["size_mismatch", "integrity_mismatch"]),
  ),
  500: commonProblems[500],
} as const;

const common = {
  400: failure("Malformed request", problems[400]),
  401: failure("Sign-in required", problems[401]),
  500: failure("Unexpected failure", problems[500]),
};
const unsafe = {
  403: failure("Missing or wrong CSRF proof, or another origin", problems[403]),
};
const missing = failure(
  "Missing, or concealed because it is not yours",
  problems[404],
);

const cookieOnly: SecurityRequirements = securityRequirements.cookieOnly;
const sessionAndCsrf: SecurityRequirements = securityRequirements.cookieAndCsrf;

/** The command identity of one user intent. Reuse it only to retry that intent. */
export const IDEMPOTENCY_HEADER = "idempotency-key";
export const commandHeaders = csrfHeaders.extend({
  [IDEMPOTENCY_HEADER]: commandId,
});

export const noteParam = z.strictObject({ noteId });
export const attachmentParam = z.strictObject({ attachmentId });
export const reserveBody = reserveInput.pick({
  fileName: true,
  contentType: true,
  size: true,
  sha256: true,
});

/** The bytes of an upload or a download, which OpenAPI describes as binary. */
const bytes = z.string().meta({ format: "binary" });
const BYTES = "application/octet-stream";

export const listAttachmentsRoute = {
  method: "get",
  path: "/api/notes/{noteId}/attachments",
  operationId: "note_attachments_list",
  security: cookieOnly,
  request: { params: noteParam },
  responses: {
    200: success("The note's ready attachments, oldest first", attachmentList),
    ...common,
    404: missing,
  },
} as const;

export const reserveAttachmentRoute = {
  method: "post",
  path: "/api/notes/{noteId}/attachments",
  operationId: "note_attachments_reserve",
  security: sessionAndCsrf,
  request: {
    params: noteParam,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: reserveBody } },
    },
  },
  responses: {
    201: success(
      "Receipt for this command, naming the reservation and where to send its bytes. A replay returns the same receipt.",
      reserveReceipt,
    ),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The note is archived or full, the reservation is gone, or the command id was used for different input",
      problems[409],
    ),
    413: failure("The file is bigger than an attachment may be", problems[413]),
  },
} as const;

export const uploadAttachmentRoute = {
  method: "put",
  path: "/api/attachments/{attachmentId}/content",
  operationId: "attachment_content_upload",
  security: sessionAndCsrf,
  request: {
    params: attachmentParam,
    headers: csrfHeaders,
    body: { required: true, content: { [BYTES]: { schema: bytes } } },
  },
  responses: {
    200: success(
      "The stored bytes have the size and SHA-256 that were reserved. Sending the same bytes again gives the same answer.",
      uploaded,
    ),
    ...common,
    ...unsafe,
    404: missing,
    409: failure("The reservation has expired or was reclaimed", problems[409]),
    422: failure(
      "The bytes are not the size or the SHA-256 that was reserved. Nothing is kept.",
      problems[422],
    ),
  },
} as const;

export const finaliseAttachmentRoute = {
  method: "post",
  path: "/api/attachments/{attachmentId}/finalise",
  operationId: "attachment_finalise",
  security: sessionAndCsrf,
  request: { params: attachmentParam, headers: commandHeaders },
  responses: {
    200: success(
      "Receipt for this command: the attachment is ready. A replay returns the same receipt.",
      finaliseReceipt,
    ),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The reservation has expired, the bytes have not been uploaded, or the command id was used for different input",
      problems[409],
    ),
    422: failure("The stored bytes are not what was reserved", problems[422]),
  },
} as const;

export const downloadAttachmentRoute = {
  method: "get",
  path: "/api/attachments/{attachmentId}/content",
  operationId: "attachment_content_download",
  security: cookieOnly,
  request: { params: attachmentParam },
  responses: {
    200: {
      description:
        "The bytes, as an attachment (`Content-Disposition: attachment`) with `X-Content-Type-Options: nosniff`",
      content: { [BYTES]: { schema: bytes } },
    },
    ...common,
    404: failure(
      "Missing, not ready, or concealed because you are not a member of the note's notebook",
      problems[404],
    ),
  },
} as const;

type Headers = z.infer<typeof commandHeaders>;

export function reserveFromHttp(
  path: z.infer<typeof noteParam>,
  headers: Headers,
  body: z.infer<typeof reserveBody>,
): ReserveInput {
  return reserveInput.parse({
    noteId: path.noteId,
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}

export function finaliseFromHttp(
  path: z.infer<typeof attachmentParam>,
  headers: Headers,
): FinaliseInput {
  return finaliseInput.parse({
    attachmentId: path.attachmentId,
    commandId: headers[IDEMPOTENCY_HEADER],
  });
}
