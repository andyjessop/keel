import { z } from "zod";

/** The media type of an API error body (RFC 9457). */
export const PROBLEM_CONTENT_TYPE = "application/problem+json";

/** The response header that carries the request id. */
export const REQUEST_ID_HEADER = "x-request-id";

/**
 * An API error body. `code` is a stable, public identifier clients may branch
 * on; `detail` is a sentence for people; `requestId` is what a person quotes
 * when they report a failure. Servers may add further members.
 */
export const problemSchema = z.looseObject({
  type: z.string().default("about:blank"),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.string().min(1),
  detail: z.string().optional(),
  instance: z.string().optional(),
  requestId: z.string().min(1),
});

export type Problem = z.infer<typeof problemSchema>;

/**
 * The problem body for one status and the public codes it may carry. Features
 * use it to say exactly which failures a route can return.
 */
// biome-ignore lint/nursery/useExplicitType: the inferred type carries the caller's schema into the OpenAPI document.
export function problemOf<const S extends number, C extends z.ZodType>(
  status: S,
  code: C,
) {
  return problemSchema.extend({ status: z.literal(status), code });
}

/** A documented failure response: the problem media type and its schema. */
// biome-ignore lint/nursery/useExplicitType: the inferred type carries the caller's schema into the OpenAPI document.
export function failure<T extends z.ZodType>(description: string, schema: T) {
  return {
    description,
    content: { [PROBLEM_CONTENT_TYPE]: { schema } },
  } as const;
}

/** A documented success response. */
// biome-ignore lint/nursery/useExplicitType: the inferred type carries the caller's schema into the OpenAPI document.
export function success<T extends z.ZodType>(description: string, schema: T) {
  return {
    description,
    content: { "application/json": { schema } },
  } as const;
}

/** Failures every route can return, whatever the feature. */
export const commonProblems = {
  400: problemOf(400, z.literal("invalid_request")),
  500: problemOf(500, z.literal("internal_error")),
} as const;
