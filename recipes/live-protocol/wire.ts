import { z } from "zod";

// The ordinary snapshot protocol watches the resource identified by the URL.
export const refreshFrame = z.strictObject({
  type: z.literal("more"),
  cursor: z.literal("*"),
});
export const snapshotFrame = z.strictObject({
  type: z.literal("snapshot"),
  revision: z.int().nonnegative(),
  data: z.json(),
});
export const errorFrame = z.strictObject({
  type: z.literal("error"),
  code: z.string().min(1),
  detail: z.string().optional(),
});
export const clientFrame = refreshFrame;
export const serverFrame = z.discriminatedUnion("type", [snapshotFrame, errorFrame]);

export function parseFrame<T extends z.ZodType>(schema: T, text: string): z.output<T> | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}
