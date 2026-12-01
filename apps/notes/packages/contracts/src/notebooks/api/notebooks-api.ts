import { z } from "zod";
import { commandHeaders, IDEMPOTENCY_HEADER } from "../../notes/public.ts";
import {
  commonProblems,
  failure,
  problemOf,
  success,
} from "../../problem/public.ts";
import {
  type SecurityRequirements,
  securityRequirements,
  problems as sessionProblems,
  userId,
} from "../../session/public.ts";
import { notebookId } from "../model.ts";
import {
  type AddMemberInput,
  addMemberInput,
  memberList,
  membershipReceipt,
  notebookList,
  type RemoveMemberInput,
  removeMemberInput,
} from "../operations.ts";

export const problems = {
  400: commonProblems[400],
  401: sessionProblems[401],
  403: sessionProblems[403],
  404: problemOf(404, z.enum(["not_found", "not_a_user"])),
  409: problemOf(
    409,
    z.enum([
      "already_member",
      "revision_conflict",
      "command_id_reused",
      "cannot_remove_owner",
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
  "No such notebook, or concealed because you are not a member",
  problems[404],
);
const unsafe = {
  403: failure(
    "Missing or wrong CSRF proof, another origin, or you are a member but not the owner",
    problems[403],
  ),
};

const cookieOnly: SecurityRequirements = securityRequirements.cookieOnly;
const sessionAndCsrf: SecurityRequirements = securityRequirements.cookieAndCsrf;

export const notebookPath = z.strictObject({ notebookId });
export const memberPath = z.strictObject({ notebookId, userId });
export const addMemberBody = addMemberInput.pick({
  expectedRevision: true,
  email: true,
});
export const removeMemberBody = removeMemberInput.pick({
  expectedRevision: true,
});

export const listNotebooksRoute = {
  method: "get",
  path: "/api/notebooks",
  operationId: "notebooks_list",
  security: cookieOnly,
  responses: {
    200: success(
      "The notebooks you belong to, your personal one first",
      notebookList,
    ),
    ...common,
  },
} as const;

export const listMembersRoute = {
  method: "get",
  path: "/api/notebooks/{notebookId}/members",
  operationId: "notebook_members_list",
  security: cookieOnly,
  request: { params: notebookPath },
  responses: {
    200: success(
      "Who belongs to the notebook, with the revision to send when changing them",
      memberList,
    ),
    ...common,
    404: missing,
  },
} as const;

export const addMemberRoute = {
  method: "post",
  path: "/api/notebooks/{notebookId}/members",
  operationId: "notebook_members_add",
  security: sessionAndCsrf,
  request: {
    params: notebookPath,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: addMemberBody } },
    },
  },
  responses: {
    200: success(
      "Receipt for this command. A replay returns the same receipt.",
      membershipReceipt,
    ),
    ...common,
    ...unsafe,
    404: failure(
      "No such notebook (concealed from non-members), or no account with that email",
      problems[404],
    ),
    409: failure(
      "Already a member, a stale members revision, or the command id was used for different input",
      problems[409],
    ),
  },
} as const;

export const removeMemberRoute = {
  method: "post",
  path: "/api/notebooks/{notebookId}/members/{userId}/remove",
  operationId: "notebook_members_remove",
  security: sessionAndCsrf,
  request: {
    params: memberPath,
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: removeMemberBody } },
    },
  },
  responses: {
    200: success(
      "Receipt for this command. A replay returns the same receipt.",
      membershipReceipt,
    ),
    ...common,
    ...unsafe,
    404: missing,
    409: failure(
      "The owner can't be removed, the members revision is stale, or the command id was used for different input",
      problems[409],
    ),
  },
} as const;

type Headers = z.infer<typeof commandHeaders>;

export function addMemberFromHttp(
  path: z.infer<typeof notebookPath>,
  headers: Headers,
  body: z.infer<typeof addMemberBody>,
): AddMemberInput {
  return addMemberInput.parse({
    notebookId: path.notebookId,
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}

export function removeMemberFromHttp(
  path: z.infer<typeof memberPath>,
  headers: Headers,
  body: z.infer<typeof removeMemberBody>,
): RemoveMemberInput {
  return removeMemberInput.parse({
    notebookId: path.notebookId,
    userId: path.userId,
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}
