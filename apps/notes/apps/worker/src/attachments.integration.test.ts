import {
  attachmentList,
  finaliseReceipt,
} from "@keel-notes/contracts/attachments";
import { publicNoteEvent } from "@keel-notes/contracts/notes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  eventually,
  objectKeys,
  Person,
  queryD1,
  reclaim,
  sha256Hex,
  startTestWorker,
  type TestWorker,
} from "./testing/worker.ts";

/**
 * Attachments from reservation to download, against the real Worker in
 * workerd: real HTTP, real local D1, real local R2, the real queue and
 * consumers. Four Workers run, because some tests need a setting the others
 * must not have:
 *
 * - `normal`: nothing switched on.
 * - `faulty`: each attachment's first finalise stops after the stored bytes
 *   were checked and before D1 is written, and its second commits and then
 *   fails before answering (`FAULT_ATTACHMENT_*`).
 * - `shortLived`: a reservation lasts 1.5 seconds, so one can run out.
 */
let normal: TestWorker;
let faulty: TestWorker;
let shortLived: TestWorker;

beforeAll(async () => {
  [normal, faulty, shortLived] = await Promise.all([
    startTestWorker(),
    startTestWorker({
      vars: {
        FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE: "1",
        FAULT_ATTACHMENT_LOSE_FINALISE_REPLY: "1",
      },
    }),
    startTestWorker({ vars: { ATTACHMENT_RESERVATION_TTL_MS: "1500" } }),
  ]);
}, 180_000);
afterAll(async () => {
  await Promise.all([normal, faulty, shortLived].map((w) => w?.dispose()));
});

let counter = 0;
async function person(worker: TestWorker, name: string): Promise<Person> {
  const who = new Person(worker, `${name}${++counter}`);
  await who.signUp();
  return who;
}

/** A note its owner can attach to. */
async function owned(worker: TestWorker) {
  const owner = await person(worker, "Olive");
  const note = await owner.makeNote("With a file");
  return { owner, noteId: note.noteId, notebookId: owner.notebookId };
}

/** Some bytes that are not a pattern a bug could accidentally reproduce. */
function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let at = 0; at < length; at += 65_536) {
    crypto.getRandomValues(bytes.subarray(at, Math.min(at + 65_536, length)));
  }
  return bytes;
}

interface Reserved {
  attachmentId: string;
  uploadPath: string;
  commandId: string;
}

async function reserve(
  who: Person,
  noteId: string,
  bytes: Uint8Array,
  options: Parameters<Person["reserve"]>[2] = {},
): Promise<Reserved> {
  const reply = await who.reserve(noteId, bytes, options);
  expect(reply.status).toBe(201);
  return (await reply.json()) as Reserved;
}

/** Reserve, upload and finalise, as the browser does. */
async function attach(
  who: Person,
  noteId: string,
  bytes: Uint8Array,
  options: Parameters<Person["reserve"]>[2] = {},
): Promise<{ attachmentId: string; eventId: string; revision: number }> {
  const reserved = await reserve(who, noteId, bytes, options);
  expect((await who.upload(reserved.uploadPath, bytes)).status).toBe(200);
  const done = await who.finalise(reserved.attachmentId);
  expect(done.status).toBe(200);
  const receipt = finaliseReceipt.parse(await done.json());
  return {
    attachmentId: reserved.attachmentId,
    eventId: receipt.eventId,
    revision: receipt.revision,
  };
}

interface Problem {
  code: string;
  status: number;
  requestId: string;
}
const problemOf = async (reply: Response): Promise<Problem> =>
  (await reply.json()) as Problem;

const rows = (worker: TestWorker, id: string) =>
  queryD1<{ status: string; uploader_id: string }>(
    worker.stateDir,
    "SELECT status, uploader_id FROM attachment WHERE id = ?",
    id,
  );
const outboxOf = (worker: TestWorker, notebookId: string) =>
  queryD1<{
    event_id: string;
    type: string;
    revision: number;
    payload: string;
    actor_id: string;
    status: string;
  }>(
    worker.stateDir,
    "SELECT * FROM event_outbox WHERE notebook_id = ? AND type LIKE '%attachment%' ORDER BY revision",
    notebookId,
  );
const revisionOf = async (who: Person, notebookId: string): Promise<number> =>
  (await who.notebooks()).find((each) => each.id === notebookId)?.revision ??
  -1;

describe("a file attached to a note", () => {
  it("comes back byte for byte, kept in R2 under a key made from its id", async () => {
    const { owner, noteId } = await owned(normal);
    const bytes = randomBytes(300 * 1024);
    const reserved = await reserve(owner, noteId, bytes, {
      fileName: 'résumé "final"; v2.pdf',
      contentType: "application/pdf",
    });
    expect(reserved.uploadPath).toBe(
      `/api/attachments/${reserved.attachmentId}/content`,
    );
    expect(await owner.attachments(noteId)).toMatchObject({ items: [] });

    const uploaded = await owner.upload(reserved.uploadPath, bytes);
    expect(uploaded.status).toBe(200);
    expect(await uploaded.json()).toEqual({
      attachmentId: reserved.attachmentId,
      size: bytes.byteLength,
      sha256: await sha256Hex(bytes),
    });
    const done = await owner.finalise(reserved.attachmentId);
    expect(done.status).toBe(200);

    const list = attachmentList.parse(
      await (
        await owner.send("GET", `/api/notes/${noteId}/attachments`)
      ).json(),
    );
    expect(list.items).toEqual([
      {
        id: reserved.attachmentId,
        noteId,
        fileName: 'résumé "final"; v2.pdf',
        contentType: "application/pdf",
        size: bytes.byteLength,
        status: "ready",
      },
    ]);

    const download = await owner.download(reserved.attachmentId);
    expect(download.status).toBe(200);
    const received = new Uint8Array(await download.arrayBuffer());
    expect(received.byteLength).toBe(bytes.byteLength);
    expect(await sha256Hex(received)).toBe(await sha256Hex(bytes));
    expect(download.headers.get("content-type")).toBe("application/pdf");
    expect(download.headers.get("x-content-type-options")).toBe("nosniff");
    expect(download.headers.get("content-security-policy")).toContain(
      "sandbox",
    );
    const disposition = download.headers.get("content-disposition") ?? "";
    expect(disposition.startsWith("attachment;")).toBe(true);
    // The fallback name has nothing a header could misread, and the real name is percent-encoded.
    expect(disposition).toContain('filename="r_sum_ _final__ v2.pdf"');
    expect(disposition).toContain(
      "filename*=UTF-8''r%C3%A9sum%C3%A9%20%22final%22%3B%20v2.pdf",
    );

    // The key is the id, never the name; nothing else is in the bucket from this note.
    expect(
      (await objectKeys(normal)).filter((key) =>
        key.endsWith(reserved.attachmentId),
      ),
    ).toEqual([`attachments/${reserved.attachmentId}`]);
    expect((await objectKeys(normal)).some((key) => key.includes("pdf"))).toBe(
      false,
    );
  });

  it("is neither listed nor downloadable while it is only reserved or only uploaded", async () => {
    const { owner, noteId } = await owned(normal);
    const bytes = randomBytes(2048);
    const reserved = await reserve(owner, noteId, bytes);
    expect((await owner.download(reserved.attachmentId)).status).toBe(404);
    expect((await owner.attachments(noteId)).items).toEqual([]);

    // Uploaded, so the bytes are in R2, but nothing has made it ready.
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    expect((await owner.download(reserved.attachmentId)).status).toBe(404);
    expect((await owner.attachments(noteId)).items).toEqual([]);
    expect(rows(normal, reserved.attachmentId)[0]?.status).toBe("reserved");
  });

  it("raises the notebook's revision once, and publishes one public event the activity and the live socket show", async () => {
    const { owner, noteId, notebookId } = await owned(normal);
    // A member uploads, so the uploader's id is not the notebook's.
    const member = await person(normal, "Mel");
    await owner.share(notebookId, member);
    const before = await revisionOf(owner, notebookId);
    const bytes = randomBytes(5000);
    const live = owner.openLive(notebookId);
    await live.ask();
    await live.until(() => live.last !== undefined, "the first snapshot");

    const done = await attach(member, noteId, bytes, { fileName: "notes.txt" });
    expect(done.revision).toBe(before + 1);
    expect(await revisionOf(owner, notebookId)).toBe(before + 1);

    const events = outboxOf(normal, notebookId);
    expect(events).toHaveLength(1);
    const [row] = events;
    expect(row?.event_id).toBe(done.eventId);
    expect(row?.revision).toBe(before + 1);
    expect(row?.actor_id).toBe(member.userId);
    const event = publicNoteEvent.parse(JSON.parse(row?.payload ?? "null"));
    expect(event).toMatchObject({
      type: "dev.keel.notes.attachment.added.v1",
      subject: noteId,
      data: {
        notebookId,
        notebookRevision: before + 1,
        title: "With a file",
        attachmentId: done.attachmentId,
        fileName: "notes.txt",
        size: 5000,
      },
    });
    // Audience-safe: not the hash, not who uploaded it.
    expect(row?.payload).not.toContain(await sha256Hex(bytes));
    expect(row?.payload).not.toContain(member.userId);
    expect(row?.payload).not.toContain("octet-stream");

    const frame = await eventually("the event on the socket", () =>
      live.frames.find((each) => each.eventId === done.eventId),
    );
    expect(frame.event).toEqual(JSON.parse(row?.payload ?? "null"));
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const activity = await owner.activity(notebookId);
      if (activity.items.some((each) => each.eventId === done.eventId)) {
        expect(
          activity.items.find((each) => each.eventId === done.eventId),
        ).toMatchObject({ kind: "attached", title: "With a file" });
        live.close();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("The activity line never appeared.");
  });
});

describe("bytes that are not what was reserved", () => {
  it("refuses the wrong size, keeps nothing, and leaves the attachment unready", async () => {
    const { owner, noteId } = await owned(normal);
    const bytes = randomBytes(4096);
    const reserved = await reserve(owner, noteId, bytes);

    const short = await owner.upload(
      reserved.uploadPath,
      bytes.subarray(0, 4095),
    );
    expect(short.status).toBe(422);
    expect((await problemOf(short)).code).toBe("size_mismatch");
    const long = await owner.upload(
      reserved.uploadPath,
      new Uint8Array([...bytes, 1]),
    );
    expect(long.status).toBe(422);
    expect((await problemOf(long)).code).toBe("size_mismatch");

    expect(
      (await objectKeys(normal)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(false);
    const finalised = await owner.finalise(reserved.attachmentId);
    expect(finalised.status).toBe(409);
    expect((await problemOf(finalised)).code).toBe("not_uploaded");
    expect((await owner.attachments(noteId)).items).toEqual([]);
    expect((await owner.download(reserved.attachmentId)).status).toBe(404);
    expect(rows(normal, reserved.attachmentId)[0]?.status).toBe("reserved");
    expect(outboxOf(normal, owner.notebookId)).toEqual([]);
  });

  it("refuses other bytes of the reserved size, keeps nothing, and leaves the attachment unready", async () => {
    const { owner, noteId } = await owned(normal);
    const promised = randomBytes(4096);
    const sent = randomBytes(4096);
    const reserved = await reserve(owner, noteId, promised);

    const reply = await owner.upload(reserved.uploadPath, sent);
    expect(reply.status).toBe(422);
    expect((await problemOf(reply)).code).toBe("integrity_mismatch");

    expect(
      (await objectKeys(normal)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(false);
    expect((await owner.finalise(reserved.attachmentId)).status).toBe(409);
    expect((await owner.attachments(noteId)).items).toEqual([]);
    expect(rows(normal, reserved.attachmentId)[0]?.status).toBe("reserved");
  });

  it("keeps the good bytes when a later upload of bad ones is refused", async () => {
    const { owner, noteId } = await owned(normal);
    const bytes = randomBytes(4096);
    const reserved = await reserve(owner, noteId, bytes);
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    expect(
      (await owner.upload(reserved.uploadPath, randomBytes(4096))).status,
    ).toBe(422);

    expect((await owner.finalise(reserved.attachmentId)).status).toBe(200);
    const download = await owner.download(reserved.attachmentId);
    expect(await sha256Hex(new Uint8Array(await download.arrayBuffer()))).toBe(
      await sha256Hex(bytes),
    );
  });

  it("refuses a reservation that is too big, empty, or on a full or archived note", async () => {
    const { owner, noteId } = await owned(normal);
    const big = await owner.reserve(noteId, new Uint8Array(1), {
      declare: { size: 10 * 1024 * 1024 + 1 },
    });
    expect(big.status).toBe(413);
    expect((await problemOf(big)).code).toBe("too_large");
    const empty = await owner.reserve(noteId, new Uint8Array(1), {
      declare: { size: 0 },
    });
    expect(empty.status).toBe(400);
    const named = await owner.reserve(noteId, new Uint8Array(1), {
      fileName: "../etc/passwd",
    });
    expect(named.status).toBe(400);

    const exactly = await owner.reserve(noteId, new Uint8Array(1), {
      declare: { size: 10 * 1024 * 1024 },
    });
    expect(exactly.status).toBe(201);

    // Twenty-five fit, counting the reservation above; the next is refused.
    for (let each = 1; each < 25; each += 1) {
      expect((await owner.reserve(noteId, new Uint8Array([each]))).status).toBe(
        201,
      );
    }
    const over = await owner.reserve(noteId, new Uint8Array([99]));
    expect(over.status).toBe(409);
    expect((await problemOf(over)).code).toBe("too_many_attachments");

    const second = await owned(normal);
    const snapshot = (await (
      await second.owner.send("GET", `/api/notes/${second.noteId}`)
    ).json()) as { revision: number };
    await second.owner.archiveNote(second.noteId, snapshot.revision);
    const archived = await second.owner.reserve(
      second.noteId,
      new Uint8Array(1),
    );
    expect(archived.status).toBe(409);
    expect((await problemOf(archived)).code).toBe("note_archived");
  });
});

describe("an interruption and a retry", () => {
  it("converges when the Worker stops between R2 and D1, and again when the reply is lost", async () => {
    const { owner, noteId, notebookId } = await owned(faulty);
    const bytes = randomBytes(64 * 1024);
    const reserved = await reserve(owner, noteId, bytes);
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    const before = await revisionOf(owner, notebookId);
    const commandId = crypto.randomUUID();

    // 1. The bytes are in R2, D1 is untouched, and the caller is told it failed.
    const first = await owner.finalise(reserved.attachmentId, commandId);
    expect(first.status).toBe(500);
    expect(
      (await objectKeys(faulty)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(true);
    expect(rows(faulty, reserved.attachmentId)[0]?.status).toBe("reserved");
    expect((await owner.attachments(noteId)).items).toEqual([]);
    expect(await revisionOf(owner, notebookId)).toBe(before);
    expect(outboxOf(faulty, notebookId)).toEqual([]);

    // 2. The retry with the same command commits, then the reply is lost.
    const second = await owner.finalise(reserved.attachmentId, commandId);
    expect(second.status).toBe(500);
    expect(rows(faulty, reserved.attachmentId)[0]?.status).toBe("ready");

    // 3. The next retry is a replay: the receipt the commit made, once.
    const third = await owner.finalise(reserved.attachmentId, commandId);
    expect(third.status).toBe(200);
    const receipt = finaliseReceipt.parse(await third.json());
    expect(receipt.revision).toBe(before + 1);
    const fourth = await owner.finalise(reserved.attachmentId, commandId);
    expect(finaliseReceipt.parse(await fourth.json())).toEqual(receipt);

    // One ready attachment, one revision, one event, whose id the receipt carries.
    expect((await owner.attachments(noteId)).items).toHaveLength(1);
    expect(await revisionOf(owner, notebookId)).toBe(before + 1);
    const events = outboxOf(faulty, notebookId);
    expect(events).toHaveLength(1);
    expect(events[0]?.event_id).toBe(receipt.eventId);
    const download = await owner.download(reserved.attachmentId);
    expect(await sha256Hex(new Uint8Array(await download.arrayBuffer()))).toBe(
      await sha256Hex(bytes),
    );
  });

  it("lets the same bytes be sent again, and replays reserve and finalise to the same answers", async () => {
    const { owner, noteId, notebookId } = await owned(normal);
    const bytes = randomBytes(1024);
    const commandId = crypto.randomUUID();
    const reserved = await reserve(owner, noteId, bytes, { commandId });
    // A lost reply to the reservation: the same command gets the same reservation.
    const again = await owner.reserve(noteId, bytes, { commandId });
    expect(again.status).toBe(201);
    expect(await again.json()).toEqual(reserved);

    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);

    const finaliseId = crypto.randomUUID();
    const done = await owner.finalise(reserved.attachmentId, finaliseId);
    const replay = await owner.finalise(reserved.attachmentId, finaliseId);
    expect(done.status).toBe(200);
    const receipt = finaliseReceipt.parse(await done.json());
    expect(finaliseReceipt.parse(await replay.json())).toEqual(receipt);
    expect(outboxOf(normal, notebookId).map((row) => row.event_id)).toEqual([
      receipt.eventId,
    ]);
    // Sent after it was ready, the same bytes are still accepted and change nothing.
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    expect((await owner.attachments(noteId)).items).toHaveLength(1);

    // A different request under the same reserve key is refused; a new finalise key after ready is not a second finalise.
    const reused = await owner.reserve(noteId, randomBytes(10), { commandId });
    expect(reused.status).toBe(409);
    expect((await problemOf(reused)).code).toBe("command_id_reused");
    const late = await owner.finalise(reserved.attachmentId);
    expect(late.status).toBe(409);
    expect((await problemOf(late)).code).toBe("not_reserved");
    expect(outboxOf(normal, notebookId)).toHaveLength(1);
  });

  it("refuses to reuse a finalise key for another attachment", async () => {
    const { owner, noteId } = await owned(normal);
    const one = randomBytes(100);
    const two = randomBytes(200);
    const a = await reserve(owner, noteId, one);
    const b = await reserve(owner, noteId, two);
    await owner.upload(a.uploadPath, one);
    await owner.upload(b.uploadPath, two);
    const commandId = crypto.randomUUID();
    expect((await owner.finalise(a.attachmentId, commandId)).status).toBe(200);
    const reused = await owner.finalise(b.attachmentId, commandId);
    expect(reused.status).toBe(409);
    expect((await problemOf(reused)).code).toBe("command_id_reused");
    expect(rows(normal, b.attachmentId)[0]?.status).toBe("reserved");
  });
});

describe("who may reach an attachment", () => {
  it("lets a member list and download, and conceals everything from an outsider", async () => {
    const { owner, noteId, notebookId } = await owned(normal);
    const member = await person(normal, "Mel");
    await owner.share(notebookId, member);
    const outsider = await person(normal, "Xena");
    const bytes = randomBytes(3000);
    const done = await attach(owner, noteId, bytes);

    expect((await member.attachments(noteId)).items).toHaveLength(1);
    const got = await member.download(done.attachmentId);
    expect(got.status).toBe(200);
    expect(await sha256Hex(new Uint8Array(await got.arrayBuffer()))).toBe(
      await sha256Hex(bytes),
    );

    const missing = await owner.download("no-such-attachment");
    expect(missing.status).toBe(404);
    const missingBody = await problemOf(missing);
    for (const reply of [
      await outsider.download(done.attachmentId),
      await outsider.send("GET", `/api/notes/${noteId}/attachments`),
      await outsider.reserve(noteId, bytes),
      await outsider.upload(
        `/api/attachments/${done.attachmentId}/content`,
        bytes,
      ),
      await outsider.finalise(done.attachmentId),
    ]) {
      expect(reply.status).toBe(404);
      expect((await problemOf(reply)).code).toBe(missingBody.code);
    }
    // And a signed-out caller is asked to sign in, not told anything.
    const anonymous = await fetch(
      new URL(`/api/attachments/${done.attachmentId}/content`, normal.origin),
    );
    expect(anonymous.status).toBe(401);
  });

  it("lets only the person who reserved it send its bytes or make it ready", async () => {
    const { owner, noteId, notebookId } = await owned(normal);
    const member = await person(normal, "Mel");
    await owner.share(notebookId, member);
    const bytes = randomBytes(500);
    const reserved = await reserve(owner, noteId, bytes);

    // Mel is a member, but the reservation is the owner's: she is told what an outsider is told.
    expect((await member.upload(reserved.uploadPath, bytes)).status).toBe(404);
    expect((await member.finalise(reserved.attachmentId)).status).toBe(404);
    expect(
      (await objectKeys(normal)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(false);
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    expect((await member.finalise(reserved.attachmentId)).status).toBe(404);
    expect((await owner.finalise(reserved.attachmentId)).status).toBe(200);
    // A member can attach to the same note under their own reservation.
    expect(
      (await attach(member, noteId, randomBytes(50))).attachmentId,
    ).toBeTruthy();
    expect((await owner.attachments(noteId)).items).toHaveLength(2);
  });

  it("stops a removed member at once, including their own replayed commands", async () => {
    const { owner, noteId, notebookId } = await owned(normal);
    const member = await person(normal, "Mel");
    await owner.share(notebookId, member);
    const bytes = randomBytes(800);
    const memberCommand = crypto.randomUUID();
    const reservedByMember = await reserve(member, noteId, randomBytes(30), {
      commandId: memberCommand,
    });
    const done = await attach(owner, noteId, bytes);
    expect((await member.download(done.attachmentId)).status).toBe(200);

    expect((await owner.remove(notebookId, member)).status).toBe(200);

    expect((await member.download(done.attachmentId)).status).toBe(404);
    expect((await member.attachments(noteId)).status).toBe(404);
    expect((await member.reserve(noteId, bytes)).status).toBe(404);
    // Their own earlier reservation: neither the upload nor a replay of its command gets through.
    expect(
      (await member.upload(reservedByMember.uploadPath, randomBytes(30)))
        .status,
    ).toBe(404);
    const replay = await member.reserve(noteId, randomBytes(30), {
      commandId: memberCommand,
    });
    expect(replay.status).toBe(404);
    // The owner still has it.
    expect((await owner.download(done.attachmentId)).status).toBe(200);
  });

  it("needs the session cookie, the CSRF header and the app's own origin for the two writes", async () => {
    const { owner, noteId } = await owned(normal);
    const bytes = randomBytes(64);
    const reserved = await reserve(owner, noteId, bytes);
    const send = (headers: Record<string, string>) =>
      fetch(new URL(reserved.uploadPath, normal.origin), {
        method: "PUT",
        headers,
        body: bytes,
      });
    const base = { origin: normal.origin, cookie: owner.cookie };
    expect((await send({ ...base, "x-csrf-token": "wrong" })).status).toBe(403);
    expect((await send({ ...base })).status).toBe(403);
    expect(
      (await send({ cookie: owner.cookie, "x-csrf-token": owner.csrf })).status,
    ).toBe(403);
    expect(
      (
        await send({
          ...base,
          origin: "https://elsewhere.test",
          "x-csrf-token": owner.csrf,
        })
      ).status,
    ).toBe(403);
    expect(
      (await send({ "x-csrf-token": owner.csrf, origin: normal.origin }))
        .status,
    ).toBe(401);
    expect(
      (await objectKeys(normal)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(false);
  });
});

describe("reclaiming reservations that ran out", () => {
  it("deletes an abandoned reservation and its bytes, and leaves a ready attachment alone", async () => {
    const { owner, noteId } = await owned(normal);
    const keep = randomBytes(2000);
    const kept = await attach(owner, noteId, keep);
    // Abandoned after the upload: the bytes are in R2, nothing is ready.
    const lostBytes = randomBytes(2000);
    const lost = await reserve(owner, noteId, lostBytes);
    await owner.upload(lost.uploadPath, lostBytes);
    // Abandoned before the upload.
    const never = await reserve(owner, noteId, randomBytes(10));

    // Not yet: the reservations are live.
    expect((await reclaim(normal)).reclaimed).toBe(0);
    expect(rows(normal, lost.attachmentId)).toHaveLength(1);

    // An hour and a minute later, the sweep takes both reservations and their bytes.
    const swept = await reclaim(normal, 61 * 60 * 1000);
    expect(swept.reclaimed).toBeGreaterThanOrEqual(2);
    expect(rows(normal, lost.attachmentId)).toEqual([]);
    expect(rows(normal, never.attachmentId)).toEqual([]);
    const keys = await objectKeys(normal);
    expect(keys.includes(`attachments/${lost.attachmentId}`)).toBe(false);
    expect(keys.includes(`attachments/${kept.attachmentId}`)).toBe(true);

    // The ready one is untouched: listed, downloadable, still the same bytes.
    expect(rows(normal, kept.attachmentId)[0]?.status).toBe("ready");
    expect(
      (await owner.attachments(noteId)).items.map((item) => item.id),
    ).toEqual([kept.attachmentId]);
    const download = await owner.download(kept.attachmentId);
    expect(await sha256Hex(new Uint8Array(await download.arrayBuffer()))).toBe(
      await sha256Hex(keep),
    );
    // A second sweep finds nothing, and a reclaimed reservation can't be revived.
    expect((await reclaim(normal, 61 * 60 * 1000)).reclaimed).toBe(0);
    expect((await owner.upload(lost.uploadPath, lostBytes)).status).toBe(404);
    expect((await owner.finalise(lost.attachmentId)).status).toBe(404);
    // Even its reserve command, replayed, says the reservation is gone.
    const replay = await owner.reserve(noteId, lostBytes, {
      commandId: lost.commandId,
    });
    expect(replay.status).toBe(409);
    expect((await problemOf(replay)).code).toBe("not_reserved");
  });

  it("refuses to upload or finalise after the time is up, before the sweep has run", async () => {
    const { owner, noteId } = await owned(shortLived);
    const bytes = randomBytes(1000);
    const reserved = await reserve(owner, noteId, bytes);
    expect((await owner.upload(reserved.uploadPath, bytes)).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 1800));

    const late = await owner.finalise(reserved.attachmentId);
    expect(late.status).toBe(409);
    expect((await problemOf(late)).code).toBe("not_reserved");
    const lateUpload = await owner.upload(reserved.uploadPath, bytes);
    expect(lateUpload.status).toBe(409);
    expect(rows(shortLived, reserved.attachmentId)[0]?.status).toBe("reserved");
    expect((await owner.attachments(noteId)).items).toEqual([]);

    // The real clock has passed the expiry, so the sweep needs no offset.
    expect((await reclaim(shortLived)).reclaimed).toBe(1);
    expect(rows(shortLived, reserved.attachmentId)).toEqual([]);
    expect(
      (await objectKeys(shortLived)).includes(
        `attachments/${reserved.attachmentId}`,
      ),
    ).toBe(false);
  });
});
