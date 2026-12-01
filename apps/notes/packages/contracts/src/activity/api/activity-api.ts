import { z } from "zod";
import { notebookId } from "../../notebooks/model.ts";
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
} from "../../session/public.ts";
import {
  ACTIVITY_LIMIT_DEFAULT,
  ACTIVITY_LIMIT_MAX,
  activityList,
} from "../model.ts";

export const problems = {
  400: commonProblems[400],
  401: sessionProblems[401],
  404: problemOf(404, z.literal("not_found")),
  500: commonProblems[500],
} as const;

const cookieOnly: SecurityRequirements = securityRequirements.cookieOnly;

export const activityParam = z.strictObject({ notebookId });
export const activityQuery = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ACTIVITY_LIMIT_MAX)
    .default(ACTIVITY_LIMIT_DEFAULT)
    .optional(),
});

export const listActivityRoute = {
  method: "get",
  path: "/api/notebooks/{notebookId}/activity",
  operationId: "notebook_activity_list",
  security: cookieOnly,
  request: { params: activityParam, query: activityQuery },
  responses: {
    200: success(
      "The notebook's newest activity, newest first, as the event consumer has recorded it",
      activityList,
    ),
    400: failure("Malformed request", problems[400]),
    401: failure("Sign-in required", problems[401]),
    404: failure(
      "No such notebook, or concealed because you are not a member",
      problems[404],
    ),
    500: failure("Unexpected failure", problems[500]),
  },
} as const;
