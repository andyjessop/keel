import { z } from "zod";
import { commandId, snapshot } from "../model.ts";
import { getInput, receipt, renameInput, refusalCode } from "../operations.ts";

const problemCore = z.object({
  type: z.url(),
  title: z.string().min(1),
  detail: z.string().optional(),
  instance: z.string().optional(),
  requestId: z.string().min(1),
});
const domainCode = refusalCode.enum;
function problem<const S extends number, C extends z.ZodType>(status: S, code: C) {
  return problemCore.extend({ status: z.literal(status), code });
}
export const problems = {
  400: problem(400, z.literal("invalid_request")),
  401: problem(401, z.literal("unauthenticated")),
  403: problem(403, z.literal(domainCode.forbidden)),
  404: problem(404, z.literal(domainCode.not_found)),
  409: problem(409, refusalCode.extract(["revision_conflict", "note_archived", "command_id_reused"])),
  500: problem(500, z.literal("internal_error")),
};
const failure = <T extends z.ZodType>(description: string, schema: T) => ({
  description, content: { "application/problem+json": { schema } },
});
const success = <T extends z.ZodType>(description: string, schema: T) => ({
  description, content: { "application/json": { schema } },
});
const commonResponses = {
  400: failure("Malformed request", problems[400]),
  401: failure("Sign-in required", problems[401]),
  403: failure("Access denied", problems[403]),
  404: failure("Missing or concealed note", problems[404]),
  500: failure("Unexpected failure", problems[500]),
};
export const sessionScheme = { type: "apiKey", in: "cookie", name: "session" } as const;
export const renameHeaders = z.object({
  "idempotency-key": commandId,
  "x-csrf-token": z.string().min(1),
});
export const renameBody = renameInput.pick({ expectedRevision: true, title: true });

export const getNoteRoute = {
  method: "get", path: "/api/notes/{noteId}", operationId: "notes_get",
  security: [{ session: [] }],
  request: { params: getInput },
  responses: { 200: success("Current authorised snapshot", snapshot), ...commonResponses },
} as const;

export const renameNoteRoute = {
  method: "post", path: "/api/notes/{noteId}/rename", operationId: "notes_rename",
  security: [{ session: [] }],
  request: {
    params: getInput, headers: renameHeaders,
    body: { required: true, content: { "application/json": { schema: renameBody } } },
  },
  responses: {
    200: success("Receipt for this command", receipt),
    ...commonResponses,
    409: failure("The requested change conflicts with state or replay history", problems[409]),
  },
} as const;

export function renameFromHttp(
  path: z.infer<typeof getInput>,
  headers: z.infer<typeof renameHeaders>,
  body: z.infer<typeof renameBody>,
) {
  return renameInput.parse({ noteId: path.noteId, commandId: headers["idempotency-key"], ...body });
}
