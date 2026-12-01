import { z } from "zod";

/** The media type of an API error body (RFC 9457). */
export const PROBLEM_CONTENT_TYPE = "application/problem+json";

/**
 * An API error body. `code` is a stable, public identifier clients may branch
 * on; `detail` is a sentence for people. Servers may add further members.
 */
export const problemSchema = z.looseObject({
  type: z.string().default("about:blank"),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.string().min(1),
  detail: z.string().optional(),
  instance: z.string().optional(),
});

export type Problem = z.infer<typeof problemSchema>;
