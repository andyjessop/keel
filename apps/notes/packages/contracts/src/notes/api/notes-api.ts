import { z } from "zod";
import { notebookId } from "../../notebooks/model.ts";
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
import { commandId, snapshot } from "../model.ts";
import {
  type ArchiveInput,
  archiveInput,
  type CreateInput,
  createInput,
  createReceipt,
  cursor,
  getInput,
  type ListInput,
  listInput,
  notePage,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  type RenameInput,
  receipt,
  refusalCode,
  renameInput,
} from "../operations.ts";

export const problems = {
  400: problemOf(400, z.enum(["invalid_request", "invalid_cursor"])),
  401: sessionProblems[401],
  403: sessionProblems[403],
  404: problemOf(404, z.literal("not_found")),
  409: problemOf(
    409,
    refusalCode.extract([
      "revision_conflict",
      "note_archived",
      "command_id_reused",
    ]),
  ),
  500: commonProblems[500],
} as const;

const common = {
  400: failure("Malformed request", problems[400]),
  401: failure("Sign-in required", problems[401]),
  500: failure("Unexpected failure", problems[500]),
};
const missing = failure(
  "Missing, or concealed because it is not yours",
  problems[404],
);
const unsafe = {
  403: failure("Missing or wrong CSRF proof, or another origin", problems[403]),
};

/** The command identity of one user intent. Reuse it only to retry that intent. */
export const IDEMPOTENCY_HEADER = "idempotency-key";
export const commandHeaders = csrfHeaders.extend({
  [IDEMPOTENCY_HEADER]: commandId,
});

const cookieOnly: SecurityRequirements = securityRequirements.cookieOnly;
const sessionAndCsrf: SecurityRequirements = securityRequirements.cookieAndCsrf;

export const listQuery = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGE_SIZE_MAX)
    .default(PAGE_SIZE_DEFAULT)
    .optional(),
  cursor: cursor.optional(),
});
export const createBody = createInput.pick({ title: true, body: true });
/** The notebook in the path of the notebook-scoped note routes. */
export const notebookParam = z.strictObject({ notebookId });
export const renameBody = renameInput.pick({
  expectedRevision: true,
  title: true,
});
export const archiveBody = archiveInput.pick({ expectedRevision: true });

export const listNotesRoute = {
  method: "get",
  path: "/api/notes",
  operationId: "notes_list",
  security: cookieOnly,
  request: { query: listQuery },
  responses: {
    200: success(
      "One page of your active notes, newest change first, without bodies",
      notePage,
    ),
    ...common,
  },
} as const;

export const listNotebookNotesRoute = {
  method: "get",
  path: "/api/notebooks/{notebookId}/notes",
  operationId: "notebook_notes_list",
  security: cookieOnly,
  request: { params: notebookParam, query: listQuery },
  responses: {
    200: success(
      "One page of the notebook's active notes, newest change first, without bodies",
      notePage,
    ),
    ...common,
    404: failure(
      "No such notebook, or concealed because you are not a member",
      problems[404],
    ),
  },
} as const;

export const createNoteRoute = {
  method: "post",
  path: "/api/notes",
  operationId: "notes_create",
  security: sessionAndCsrf,
  request: {
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: createBody } },
    },
  },
  responses: {
    201: success(
      "Receipt for this command, naming the new note. A replay returns the same receipt.",
      createReceipt,
    ),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The command id was already used for different input",
      problems[409],
    ),
  },
} as const;

export const createNotebookNoteRoute = {
  method: "post",
  path: "/api/notebooks/{notebookId}/notes",
  operationId: "notebook_notes_create",
  security: sessionAndCsrf,
  request: {
    params: notebookParam,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: createBody } },
    },
  },
  responses: {
    201: success(
      "Receipt for this command, naming the new note. A replay returns the same receipt.",
      createReceipt,
    ),
    ...common,
    ...unsafe,
    404: failure(
      "No such notebook, or concealed because you are not a member",
      problems[404],
    ),
    409: failure(
      "The command id was already used for different input",
      problems[409],
    ),
  },
} as const;

export const getNoteRoute = {
  method: "get",
  path: "/api/notes/{noteId}",
  operationId: "notes_get",
  security: cookieOnly,
  request: { params: getInput },
  responses: {
    200: success("Current authorised snapshot", snapshot),
    ...common,
    404: missing,
  },
} as const;

export const renameNoteRoute = {
  method: "post",
  path: "/api/notes/{noteId}/rename",
  operationId: "notes_rename",
  security: sessionAndCsrf,
  request: {
    params: getInput,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: renameBody } },
    },
  },
  responses: {
    200: success("Receipt for this command", receipt),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The change conflicts with state or replay history",
      problems[409],
    ),
  },
} as const;

export const archiveNoteRoute = {
  method: "post",
  path: "/api/notes/{noteId}/archive",
  operationId: "notes_archive",
  security: sessionAndCsrf,
  request: {
    params: getInput,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: archiveBody } },
    },
  },
  responses: {
    200: success("Receipt for this command", receipt),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The change conflicts with state or replay history",
      problems[409],
    ),
  },
} as const;

type Headers = z.infer<typeof commandHeaders>;

/** `path` is present on the notebook-scoped route and absent on `/api/notes`. */
export function createFromHttp(
  headers: Headers,
  body: z.infer<typeof createBody>,
  path?: z.infer<typeof notebookParam>,
): CreateInput {
  return createInput.parse({
    commandId: headers[IDEMPOTENCY_HEADER],
    notebookId: path?.notebookId,
    ...body,
  });
}

export function listFromHttp(
  query: z.infer<typeof listQuery>,
  path?: z.infer<typeof notebookParam>,
): ListInput {
  return listInput.parse({
    notebookId: path?.notebookId,
    limit: query.limit ?? PAGE_SIZE_DEFAULT,
    cursor: query.cursor,
  });
}

export function renameFromHttp(
  path: z.infer<typeof getInput>,
  headers: Headers,
  body: z.infer<typeof renameBody>,
): RenameInput {
  return renameInput.parse({
    noteId: path.noteId,
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}

export function archiveFromHttp(
  path: z.infer<typeof getInput>,
  headers: Headers,
  body: z.infer<typeof archiveBody>,
): ArchiveInput {
  return archiveInput.parse({
    noteId: path.noteId,
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}
