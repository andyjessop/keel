import { and, eq, inArray, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import type { Bindings } from "../../env.ts";
import { attachments } from "./schema.ts";
import { objectKey } from "./storage.ts";

/** Attachments reclaimed by one round. D1 allows 100 bound values in a statement, so this stays well under. */
export const RECLAIM_BATCH = 50;
/** Rounds in one sweep, so a sweep that finds a great many still ends. */
export const RECLAIM_ROUNDS = 5;

export interface ReclaimReport {
  /** Reservations that ran out and were deleted, with whatever bytes they had in R2. */
  reclaimed: number;
}

/**
 * The cron sweep of attachments: deletes reservations that ran out, and the
 * bytes they may have in R2. It never touches a `ready` attachment.
 *
 * The order is what makes it safe against a finalise or an upload that is
 * still running, and against its own death half way:
 *
 * 1. One guarded `UPDATE` turns every `reserved` row whose time has passed
 *    into `expired`. Finalise only changes a row that is `reserved`, so from
 *    this statement on it can't make the row ready, and the sweep can't take
 *    a row finalise already made ready, because it only takes `reserved` ones.
 * 2. The objects of `expired` rows are deleted from R2. Deleting a key that
 *    isn't there is not an error.
 * 3. Only then are the rows deleted (and still only if `expired`). If the
 *    sweep stops after 2, the rows remain and the next sweep repeats 2 and 3.
 *    If it stops after 1, the next one starts at 2.
 *
 * An upload that wrote its object after step 2 checks the row again after its
 * write and deletes the object if the row is no longer `reserved`
 * (`storeAttachmentBytes`), so the sweep and a slow upload can't strand bytes.
 */
export async function reclaimAttachments(
  env: Pick<Bindings, "DB" | "ATTACHMENTS">,
  options: { now?: () => number } = {},
): Promise<ReclaimReport> {
  const db = drizzle(env.DB);
  const now = options.now ?? Date.now;
  await db
    .update(attachments)
    .set({ status: "expired" })
    .where(
      and(
        eq(attachments.status, "reserved"),
        lte(attachments.expiresAt, now()),
      ),
    );
  let reclaimed = 0;
  for (let round = 0; round < RECLAIM_ROUNDS; round += 1) {
    const rows = await db
      .select({ id: attachments.id })
      .from(attachments)
      .where(eq(attachments.status, "expired"))
      .limit(RECLAIM_BATCH);
    if (rows.length === 0) {
      break;
    }
    const ids = rows.map((row) => row.id);
    await env.ATTACHMENTS.delete(ids.map(objectKey));
    await db
      .delete(attachments)
      .where(
        and(inArray(attachments.id, ids), eq(attachments.status, "expired")),
      );
    reclaimed += ids.length;
    if (rows.length < RECLAIM_BATCH) {
      break;
    }
  }
  return { reclaimed };
}
