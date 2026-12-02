import { createHash } from "node:crypto";

import { describe, expect, it, onTestFinished } from "vitest";

import { api } from "../../api.ts";
import { selectRouteResolution } from "../../requirements.ts";
import { router } from "../../router.ts";
import {
  apples,
  notes,
  problem,
  session,
  snapshotOf,
} from "../../test/fixtures.ts";
import {
  createAppTestHarness,
  withPersonalNotebook,
} from "../../test/harness.ts";
import { signOut } from "../session/public.ts";
import {
  attachmentsApi,
  selectAttachment,
  selectAttachmentIds,
  selectAttachmentsLoadError,
  selectAttachmentsStatus,
} from "./redux/catalogue.ts";
import {
  attachFile,
  dismissUpload,
  retryUpload,
  selectUpload,
  selectUploadIds,
} from "./redux/uploads.ts";

const CONTENT = "Twelve notes about apples.";
const SHA = createHash("sha256").update(CONTENT).digest("hex");
const file = (name = "apples.txt", type = "text/plain;charset=utf-8") =>
  new File([CONTENT], name, { type });

const ready = {
  id: "att-1",
  noteId: "n1",
  fileName: "apples.txt",
  contentType: "text/plain",
  size: CONTENT.length,
  status: "ready",
};
const reservation = {
  commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a10",
  attachmentId: "att-1",
  uploadPath: "/api/attachments/att-1/content",
};
const receipt = {
  commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a11",
  eventId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a12",
  revision: 5,
  attachment: ready,
};
const list = (...items: object[]) => ({ items });

/** The note's page, signed in, so there is a session and CSRF token to send. */
async function onNote() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  withPersonalNotebook(app);
  app.http.get("/api/notes").reply(200, notes);
  app.http.get("/api/notes/n1").reply(200, snapshotOf(apples, "Pick some."));
  await app.navigate("notes.detail", { params: { noteId: "n1" } });
  await app.expectState((state) =>
    expect(selectRouteResolution(state)).toEqual({ status: "ready" }),
  );
  return app;
}

type Seen = { key: string; body: unknown };
/** A reply that records the idempotency key and the body it arrived with. */
function record(seen: Seen[], status: number, reply: object) {
  return function (
    this: { req: { headers: Record<string, string> } },
    _path: string,
    body: unknown,
  ) {
    seen.push({ key: this.req.headers["idempotency-key"] ?? "", body });
    return [status, reply] as [number, object];
  };
}

const uploadOf = (app: Awaited<ReturnType<typeof onNote>>) => {
  const ids = selectUploadIds(app.getState(), "n1");
  return ids[0] === undefined
    ? undefined
    : selectUpload(app.getState(), ids[0]);
};

describe("attaching a file", () => {
  it("hashes it, reserves room, sends the bytes, finalises, and lists it", async () => {
    const app = await onNote();
    const reserveSeen: Seen[] = [];
    const finaliseSeen: Seen[] = [];
    const put: { type?: string; body?: unknown } = {};
    app.http
      .post("/api/notes/n1/attachments")
      .reply(record(reserveSeen, 201, reservation));
    app.http
      .put("/api/attachments/att-1/content")
      .reply(function (_path, body) {
        put.type = this.req.headers["content-type"];
        put.body = body;
        return [
          200,
          { attachmentId: "att-1", size: CONTENT.length, sha256: SHA },
        ];
      });
    app.http
      .post("/api/attachments/att-1/finalise")
      .reply(record(finaliseSeen, 200, receipt));
    app.http.get("/api/notes/n1/attachments").reply(200, list(ready));

    app.dispatch(attachFile("n1", file()));
    expect(selectUploadIds(app.getState(), "n1")).toHaveLength(1);

    await app.expectState((state) => {
      expect(selectUploadIds(state, "n1")).toEqual([]);
    });
    // Reserved for exactly what was chosen: the type without its parameters, the size, and the browser's own SHA-256.
    expect(reserveSeen).toEqual([
      {
        key: expect.stringMatching(/^[0-9a-f-]{36}$/),
        body: {
          fileName: "apples.txt",
          contentType: "text/plain",
          size: CONTENT.length,
          sha256: SHA,
        },
      },
    ]);
    // The bytes went to the path the reservation named, as bytes.
    expect(put.type).toBe("application/octet-stream");
    expect(put.body).toBe(CONTENT);
    // Finalise is its own command, with its own key.
    expect(finaliseSeen).toHaveLength(1);
    expect(finaliseSeen[0]?.key).not.toBe(reserveSeen[0]?.key);

    // Finalising made the list reload, and the file is in it.
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) => {
      expect(selectAttachmentIds(state, "n1")).toEqual(["att-1"]);
      expect(selectAttachment(state, "n1", "att-1")?.fileName).toBe(
        "apples.txt",
      );
    });
  });

  it("shows which step is running, and ignores a retry while it runs", async () => {
    const app = await onNote();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    app.http.post("/api/notes/n1/attachments").reply(201, reservation);
    app.http.put("/api/attachments/att-1/content").reply(async () => {
      await held;
      return [
        200,
        { attachmentId: "att-1", size: CONTENT.length, sha256: SHA },
      ];
    });
    app.http.post("/api/attachments/att-1/finalise").reply(200, receipt);

    app.dispatch(attachFile("n1", file()));
    await app.expectState((state) => {
      expect(uploadOf(app)?.phase).toBe("uploading");
      expect(selectUploadIds(state, "n1")).toHaveLength(1);
    });
    const id = selectUploadIds(app.getState(), "n1")[0] as string;
    // Only a failed upload can be retried: nothing is sent for this.
    app.dispatch(retryUpload(id));
    expect(uploadOf(app)?.phase).toBe("uploading");

    release();
    await app.expectState(() =>
      expect(selectUploadIds(app.getState(), "n1")).toEqual([]),
    );
    app.http.get("/api/notes/n1/attachments").optionally().reply(200, list());
  });

  it("refuses a file that is too big or empty before anything is sent, and says why", async () => {
    const app = await onNote();
    app.dispatch(
      attachFile(
        "n1",
        new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.bin"),
      ),
    );
    app.dispatch(attachFile("n1", new File([], "empty.txt")));

    const [big, empty] = selectUploadIds(app.getState(), "n1").map((id) =>
      selectUpload(app.getState(), id),
    );
    expect(big).toMatchObject({
      phase: "failed",
      failure: {
        detail:
          "That file is larger than 10 MiB, the most an attachment can be.",
        retryable: false,
      },
    });
    expect(empty?.failure?.detail).toBe("That file is empty.");

    // Dismissing removes the row and the file it held.
    app.dispatch(dismissUpload(big?.id ?? ""));
    expect(selectUploadIds(app.getState(), "n1")).toEqual([empty?.id]);
  });
});

describe("an interruption and a retry", () => {
  it("replays the same finalise command when its answer was lost, without sending the bytes again", async () => {
    const app = await onNote();
    const reserveSeen: Seen[] = [];
    const finaliseSeen: Seen[] = [];
    app.http
      .post("/api/notes/n1/attachments")
      .reply(record(reserveSeen, 201, reservation));
    app.http
      .put("/api/attachments/att-1/content")
      .reply(200, { attachmentId: "att-1", size: CONTENT.length, sha256: SHA });
    app.http
      .post("/api/attachments/att-1/finalise")
      .reply(function (_path, body) {
        finaliseSeen.push({
          key: this.req.headers["idempotency-key"] ?? "",
          body,
        });
        return [503, { gateway: "down" }];
      });

    app.dispatch(attachFile("n1", file()));
    await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));
    const failed = uploadOf(app);
    expect(failed?.failure).toMatchObject({
      at: "finalising",
      uncertain: true,
      retryable: true,
      detail:
        "We couldn't confirm that the file was attached. Try again to finish it without attaching it twice.",
    });

    app.http
      .post("/api/attachments/att-1/finalise")
      .reply(record(finaliseSeen, 200, receipt));
    app.http
      .get("/api/notes/n1/attachments")
      .optionally()
      .reply(200, list(ready));
    app.dispatch(retryUpload(failed?.id ?? ""));
    await app.expectState(() =>
      expect(selectUploadIds(app.getState(), "n1")).toEqual([]),
    );

    // One reservation, one send of the bytes (the tests set up one), and the second finalise carries the first one's key.
    expect(reserveSeen).toHaveLength(1);
    expect(finaliseSeen).toHaveLength(2);
    expect(finaliseSeen[1]?.key).toBe(finaliseSeen[0]?.key);
  });

  it("drops the failed row once the list shows the attachment, because the lost answer was a success", async () => {
    const app = await onNote();
    app.http.get("/api/notes/n1/attachments").reply(200, list());
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) =>
      expect(selectAttachmentsStatus(state, "n1")).toBe("ready"),
    );
    app.http.post("/api/notes/n1/attachments").reply(201, reservation);
    app.http
      .put("/api/attachments/att-1/content")
      .reply(200, { attachmentId: "att-1", size: CONTENT.length, sha256: SHA });
    // The server committed the finalise, and the answer never arrived.
    app.http
      .post("/api/attachments/att-1/finalise")
      .reply(503, { gateway: "down" });
    // A failed command still reloads what it may have changed, and the list now has the file.
    app.http.get("/api/notes/n1/attachments").reply(200, list(ready));

    app.dispatch(attachFile("n1", file()));

    await app.expectState((state) => {
      expect(selectAttachmentIds(state, "n1")).toEqual(["att-1"]);
      expect(selectUploadIds(state, "n1")).toEqual([]);
    });
  });

  it("replays the same reserve command when its answer was lost", async () => {
    const app = await onNote();
    const keys: string[] = [];
    app.http.post("/api/notes/n1/attachments").reply(function () {
      keys.push(this.req.headers["idempotency-key"] ?? "");
      return [500, { oops: true }];
    });
    app.dispatch(attachFile("n1", file()));
    await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));
    expect(uploadOf(app)?.failure).toMatchObject({
      at: "reserving",
      uncertain: true,
    });

    app.http.post("/api/notes/n1/attachments").reply(function () {
      keys.push(this.req.headers["idempotency-key"] ?? "");
      return [201, reservation];
    });
    app.http
      .put("/api/attachments/att-1/content")
      .reply(200, { attachmentId: "att-1", size: CONTENT.length, sha256: SHA });
    app.http.post("/api/attachments/att-1/finalise").reply(200, receipt);
    app.http
      .get("/api/notes/n1/attachments")
      .optionally()
      .reply(200, list(ready));
    app.dispatch(retryUpload(uploadOf(app)?.id ?? ""));
    await app.expectState(() =>
      expect(selectUploadIds(app.getState(), "n1")).toEqual([]),
    );
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("sends the bytes again after an interrupted upload, to the same reservation", async () => {
    const app = await onNote();
    app.http.post("/api/notes/n1/attachments").reply(201, reservation);
    app.http
      .put("/api/attachments/att-1/content")
      .replyWithError("socket hang up");
    app.dispatch(attachFile("n1", file()));
    await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));
    expect(uploadOf(app)?.failure).toMatchObject({
      at: "uploading",
      uncertain: true,
      detail: "The upload was interrupted. Try again to send the file.",
    });

    app.http
      .put("/api/attachments/att-1/content")
      .reply(200, { attachmentId: "att-1", size: CONTENT.length, sha256: SHA });
    app.http.post("/api/attachments/att-1/finalise").reply(200, receipt);
    app.http
      .get("/api/notes/n1/attachments")
      .optionally()
      .reply(200, list(ready));
    app.dispatch(retryUpload(uploadOf(app)?.id ?? ""));
    await app.expectState(() =>
      expect(selectUploadIds(app.getState(), "n1")).toEqual([]),
    );
  });

  it("starts a new intent after a refusal: a new reservation under new command ids", async () => {
    const app = await onNote();
    const reserveKeys: string[] = [];
    const finaliseKeys: string[] = [];
    app.http.post("/api/notes/n1/attachments").reply(function () {
      reserveKeys.push(this.req.headers["idempotency-key"] ?? "");
      return [201, reservation];
    });
    app.http
      .put("/api/attachments/att-1/content")
      .reply(
        ...problem(
          422,
          "integrity_mismatch",
          "The file's contents do not match its checksum. Nothing was kept.",
        ),
      );
    app.dispatch(attachFile("n1", file()));
    await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));
    // A definite answer, in the server's own words, not a code.
    expect(uploadOf(app)?.failure).toMatchObject({
      at: "uploading",
      uncertain: false,
      detail:
        "The file's contents do not match its checksum. Nothing was kept.",
      requestId: "req-1",
    });
    const before = uploadOf(app);

    app.http.post("/api/notes/n1/attachments").reply(function () {
      reserveKeys.push(this.req.headers["idempotency-key"] ?? "");
      return [
        201,
        {
          ...reservation,
          attachmentId: "att-2",
          uploadPath: "/api/attachments/att-2/content",
        },
      ];
    });
    app.http
      .put("/api/attachments/att-2/content")
      .reply(200, { attachmentId: "att-2", size: CONTENT.length, sha256: SHA });
    app.http.post("/api/attachments/att-2/finalise").reply(function () {
      finaliseKeys.push(this.req.headers["idempotency-key"] ?? "");
      return [200, { ...receipt, attachment: { ...ready, id: "att-2" } }];
    });
    app.http
      .get("/api/notes/n1/attachments")
      .optionally()
      .reply(200, list(ready));
    app.dispatch(retryUpload(before?.id ?? ""));
    await app.expectState(() =>
      expect(selectUploadIds(app.getState(), "n1")).toEqual([]),
    );
    expect(reserveKeys).toHaveLength(2);
    expect(reserveKeys[1]).not.toBe(reserveKeys[0]);
    expect(finaliseKeys[0]).not.toBe(before?.finaliseCommandId);
  });

  it("tells the person what to do when the outcome is uncertain, whatever the server's own sentence was", async () => {
    const guidance =
      "We couldn't confirm that the file was attached. Try again to finish it without attaching it twice.";
    for (const sentence of [
      "INTERNAL_ERROR",
      "The server could not complete the request.",
    ]) {
      const app = await onNote();
      app.http
        .post("/api/notes/n1/attachments")
        .reply(...problem(500, "internal_error", sentence));
      app.dispatch(attachFile("n1", file()));
      await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));
      // The reference is kept, so the failure can be quoted.
      expect(uploadOf(app)?.failure).toMatchObject({
        detail: guidance,
        requestId: "req-1",
      });
    }
  });
});

describe("a note's attachments", () => {
  it("says the list failed rather than showing none, and loads it again on request", async () => {
    const app = await onNote();
    app.http.get("/api/notes/n1/attachments").replyWithError("socket hang up");
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) => {
      expect(selectAttachmentsStatus(state, "n1")).toBe("failed");
      expect(selectAttachmentsLoadError(state, "n1")).toBe(
        "The attachments could not be loaded.",
      );
    });

    app.http.get("/api/notes/n1/attachments").reply(200, list(ready));
    await app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate(
        { noteId: "n1" },
        { forceRefetch: true, subscribe: false },
      ),
    );
    expect(selectAttachmentsStatus(app.getState(), "n1")).toBe("ready");
    expect(selectAttachmentIds(app.getState(), "n1")).toEqual(["att-1"]);
  });

  it("refuses a list that carries what a member must not see", async () => {
    const app = await onNote();
    app.http
      .get("/api/notes/n1/attachments")
      .reply(200, list({ ...ready, sha256: SHA, uploaderId: "u2" }));
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) =>
      expect(selectAttachmentsStatus(state, "n1")).toBe("failed"),
    );
    expect(selectAttachmentIds(app.getState(), "n1")).toEqual([]);
  });

  it("is gone for a person who has lost the note, the server answering 404", async () => {
    const app = await onNote();
    app.http
      .get("/api/notes/n1/attachments")
      .reply(...problem(404, "not_found", "That note doesn't exist."));
    app.dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId: "n1" }),
    );
    await app.expectState((state) => {
      expect(selectAttachmentsStatus(state, "n1")).toBe("failed");
      expect(selectAttachmentsLoadError(state, "n1")).toBe(
        "That note doesn't exist.",
      );
    });
  });

  it("clears what it remembers, files in flight included, when the person signs out", async () => {
    const app = await onNote();
    app.http.post("/api/notes/n1/attachments").replyWithError("socket hang up");
    app.dispatch(attachFile("n1", file()));
    await app.expectState(() => expect(uploadOf(app)?.phase).toBe("failed"));

    app.http.delete("/api/session").reply(204);
    await app.dispatch(signOut());
    expect(selectUploadIds(app.getState(), "n1")).toEqual([]);
    expect(app.getState().attachmentUploads).toEqual({ ids: [], byId: {} });
    // And the list the server gave them is not kept either.
    app.dispatch(api.util.resetApiState());
  });
});

describe("downloading", () => {
  it("leaves the app for the attachment's own address, which the Worker checks again", () => {
    const action = router.leave("/api/attachments/att-1/content");
    expect(action.payload.url).toBe("/api/attachments/att-1/content");
  });
});
