import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  attachmentList,
  downloadAttachmentRoute,
  downloadOutcome,
  finaliseAttachmentRoute,
  finaliseFromHttp,
  finaliseOutcome,
  finaliseReceipt,
  listAttachmentsRoute,
  listOutcome,
  reserveAttachmentRoute,
  reserveFromHttp,
  reserveOutcome,
  reserveReceipt,
  uploadAttachmentRoute,
  uploaded,
  uploadOutcome,
} from "@keel-notes/contracts/attachments";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { announceNote } from "../notes/public.ts";
import { requireSession } from "../session/public.ts";
import { type AttachmentsDeps, systemDeps } from "./deps.ts";
import { finaliseAttachment } from "./finalise-attachment.ts";
import { getAttachment } from "./get-attachment.ts";
import { listAttachments } from "./list-attachments.ts";
import { reserveAttachment } from "./reserve-attachment.ts";
import { contentDisposition, objectKey } from "./storage.ts";
import { storeAttachmentBytes } from "./upload-attachment.ts";

const deps = (c: Context<AppEnv>): AttachmentsDeps =>
  systemDeps(drizzle(c.env.DB), c.env);

/**
 * Maps a domain refusal to its public problem. `forbidden` would reveal that
 * an attachment exists to someone who can't use it, so it is reported as
 * `not_found`, like a missing one.
 */
function refusal(
  c: Context<AppEnv>,
  code: string,
  subject: "attachment" | "note" = "attachment",
): never {
  switch (code) {
    case "too_large":
      return declaredProblem(
        c,
        413,
        code,
        "That file is larger than 10 MiB, the most an attachment can be.",
      );
    case "too_many_attachments":
      return declaredProblem(
        c,
        409,
        code,
        "This note already has as many attachments as it can hold.",
      );
    case "note_archived":
      return declaredProblem(
        c,
        409,
        code,
        "An archived note can't take attachments.",
      );
    case "not_reserved":
      return declaredProblem(
        c,
        409,
        code,
        "This upload has expired. Choose the file again.",
      );
    case "not_uploaded":
      return declaredProblem(
        c,
        409,
        code,
        "The file has not been uploaded yet. Upload it again.",
      );
    case "command_id_reused":
      return declaredProblem(
        c,
        409,
        code,
        "That idempotency key was already used for a different request.",
      );
    case "size_mismatch":
      return declaredProblem(
        c,
        422,
        code,
        "The file is not the size that was reserved for it. Nothing was kept.",
      );
    case "integrity_mismatch":
      return declaredProblem(
        c,
        422,
        code,
        "The file's contents do not match its checksum. Nothing was kept.",
      );
    default:
      return declaredProblem(
        c,
        404,
        "not_found",
        `That ${subject} doesn't exist.`,
      );
  }
}

/** The length the client declared for a body, or null when there is none or it isn't a plain number. */
function declaredLength(request: Request): number | null {
  const raw = request.headers.get("content-length");
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
}

/**
 * Registers the attachment routes. Each handler takes the actor the session
 * middleware resolved, builds the command from already validated input, calls
 * one operation and validates what it returns before turning it into a
 * response. The two byte routes stream: the upload hands the request's body
 * straight to the operation, and the download streams the object out of R2.
 */
export function registerAttachments(app: OpenAPIHono<AppEnv>): void {
  const read = [requireSession({ csrf: false })];
  const write = [requireSession({ csrf: true })];

  app.openapi(
    createRoute({ ...listAttachmentsRoute, middleware: read }),
    async (c) => {
      const outcome = listOutcome.parse(
        await listAttachments(deps(c), c.get("actor"), c.req.valid("param")),
      );
      return outcome.ok
        ? c.json(attachmentList.parse(outcome.list), 200)
        : refusal(c, outcome.refusal.code, "note");
    },
  );

  app.openapi(
    createRoute({ ...reserveAttachmentRoute, middleware: write }),
    async (c) => {
      const outcome = reserveOutcome.parse(
        await reserveAttachment(
          deps(c),
          c.get("actor"),
          reserveFromHttp(
            c.req.valid("param"),
            c.req.valid("header"),
            c.req.valid("json"),
          ),
        ),
      );
      return outcome.ok
        ? c.json(reserveReceipt.parse(outcome.receipt), 201)
        : refusal(c, outcome.refusal.code, "note");
    },
  );

  app.openapi(
    createRoute({ ...uploadAttachmentRoute, middleware: write }),
    async (c) => {
      const request = c.req.raw;
      const outcome = uploadOutcome.parse(
        await storeAttachmentBytes(
          deps(c),
          c.get("actor"),
          c.req.valid("param"),
          { contentLength: declaredLength(request), body: request.body },
        ),
      );
      return outcome.ok
        ? c.json(uploaded.parse(outcome.uploaded), 200)
        : refusal(c, outcome.refusal.code);
    },
  );

  app.openapi(
    createRoute({ ...finaliseAttachmentRoute, middleware: write }),
    async (c) => {
      const outcome = finaliseOutcome.parse(
        await finaliseAttachment(
          deps(c),
          c.get("actor"),
          finaliseFromHttp(c.req.valid("param"), c.req.valid("header")),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      announceNote(c, outcome.receipt.attachment.noteId);
      return c.json(finaliseReceipt.parse(outcome.receipt), 200);
    },
  );

  app.openapi(
    createRoute({ ...downloadAttachmentRoute, middleware: read }),
    async (c) => {
      const outcome = downloadOutcome.parse(
        await getAttachment(deps(c), c.get("actor"), c.req.valid("param")),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      const { attachment } = outcome;
      const object = await c.env.ATTACHMENTS.get(objectKey(attachment.id));
      if (object === null) {
        // D1 says it is ready, so the bytes should be here: that is a fault, not a refusal.
        throw new Error(
          `Attachment ${attachment.id} is ready but has no bytes.`,
        );
      }
      return new Response(object.body, {
        status: 200,
        headers: {
          "content-type": attachment.contentType,
          "content-length": String(object.size),
          "content-disposition": contentDisposition(attachment.fileName),
          // The bytes are whatever the uploader sent. Never let a browser guess a type or run them.
          "x-content-type-options": "nosniff",
          "content-security-policy": "sandbox; default-src 'none'",
          etag: object.httpEtag,
          "cache-control": "private, no-store",
        },
      }) as never;
    },
  );
}
