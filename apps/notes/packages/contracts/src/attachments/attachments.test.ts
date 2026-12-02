import { describe, expect, it } from "vitest";

import { activityItem } from "../activity/public.ts";
import { publicNoteEvent } from "../notes/public.ts";
import {
  ATTACHMENT_MAX_BYTES,
  attachment,
  attachmentContentPath,
  attachmentList,
  finaliseReceipt,
  reserveFromHttp,
  reserveInput,
  reserveReceipt,
  uploaded,
} from "./public.ts";

const commandId = "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11";
const eventId = "7a3c7a52-2b9e-4f59-9a39-3f0f0d9a5c12";
const sha256 = "a".repeat(64);
const reserve = {
  noteId: "note_1",
  commandId,
  fileName: "plan.pdf",
  contentType: "application/pdf",
  size: 1024,
  sha256,
};
const ready = {
  id: "att_1",
  noteId: "note_1",
  fileName: "plan.pdf",
  contentType: "application/pdf",
  size: 1024,
  status: "ready",
};

describe("the attachment contract", () => {
  it("accepts a reservation and names the upload path from the id", () => {
    expect(reserveInput.parse(reserve)).toEqual(reserve);
    expect(attachmentContentPath("att_1")).toBe(
      "/api/attachments/att_1/content",
    );
    expect(
      reserveReceipt.safeParse({
        commandId,
        attachmentId: "att_1",
        uploadPath: attachmentContentPath("att_1"),
      }).success,
    ).toBe(true);
  });

  it("refuses a reservation that could mislead: a path in the name, a control character, a bad hash, an empty file, an extra field", () => {
    const bad: unknown[] = [
      { ...reserve, fileName: "../secret" },
      { ...reserve, fileName: "a\\b" },
      { ...reserve, fileName: "line\nbreak" },
      { ...reserve, fileName: "   " },
      { ...reserve, fileName: "x".repeat(256) },
      { ...reserve, contentType: "text/html; charset=utf-8" },
      { ...reserve, contentType: "pdf" },
      { ...reserve, sha256: "A".repeat(64) },
      { ...reserve, sha256: "a".repeat(63) },
      { ...reserve, size: 0 },
      { ...reserve, size: 1.5 },
      { ...reserve, commandId: "nope" },
      { ...reserve, uploader: "someone" },
    ];
    for (const value of bad) {
      expect(reserveInput.safeParse(value).success).toBe(false);
    }
  });

  it("leaves the size limit to the operation, so the caller is told why", () => {
    expect(
      reserveInput.safeParse({ ...reserve, size: ATTACHMENT_MAX_BYTES + 1 })
        .success,
    ).toBe(true);
  });

  it("builds the same command from the HTTP parts that the operation takes", () => {
    const { noteId, commandId: id, ...body } = reserve;
    expect(
      reserveFromHttp(
        { noteId },
        { "x-csrf-token": "t", "idempotency-key": id },
        body,
      ),
    ).toEqual(reserve);
  });

  it("shows a member only what a list needs: no hash, no uploader, no key", () => {
    expect(attachment.parse(ready)).toEqual(ready);
    for (const extra of [
      { sha256 },
      { uploaderId: "u1" },
      { key: "attachments/att_1" },
      { status: "reserved" },
    ]) {
      expect(attachment.safeParse({ ...ready, ...extra }).success).toBe(false);
    }
    expect(attachmentList.parse({ items: [ready] }).items).toHaveLength(1);
    expect(
      attachmentList.safeParse({
        items: Array.from({ length: 26 }, () => ready),
      }).success,
    ).toBe(false);
  });

  it("answers a finalise with the event and revision of its commit and the ready attachment", () => {
    const receipt = { commandId, eventId, revision: 4, attachment: ready };
    expect(finaliseReceipt.parse(receipt)).toEqual(receipt);
    expect(
      finaliseReceipt.safeParse({
        ...receipt,
        attachment: { ...ready, status: "reserved" },
      }).success,
    ).toBe(false);
    expect(
      uploaded.safeParse({ attachmentId: "att_1", size: 1024, sha256 }).success,
    ).toBe(true);
  });
});

describe("the attachment event", () => {
  const event = {
    specversion: "1.0",
    source: "urn:keel:notes",
    id: eventId,
    type: "dev.keel.notes.attachment.added.v1",
    subject: "note_1",
    time: "2026-12-02T10:00:00.000Z",
    datacontenttype: "application/json",
    data: {
      notebookId: "personal-u1",
      notebookRevision: 3,
      title: "Plan",
      attachmentId: "att_1",
      fileName: "plan.pdf",
      size: 1024,
    },
  };

  it("is a public note event with the attachment's id, name and size", () => {
    expect(publicNoteEvent.parse(event)).toEqual(event);
  });

  it("refuses anything that would leak: the hash, the uploader, the content type, a missing attachment", () => {
    for (const data of [
      { ...event.data, sha256 },
      { ...event.data, uploaderId: "u1" },
      { ...event.data, contentType: "application/pdf" },
      { notebookId: "personal-u1", notebookRevision: 3, title: "Plan" },
    ]) {
      expect(publicNoteEvent.safeParse({ ...event, data }).success).toBe(false);
    }
    // Another event's type with this data is refused too.
    expect(
      publicNoteEvent.safeParse({ ...event, type: "dev.keel.notes.renamed.v1" })
        .success,
    ).toBe(false);
  });

  it("has an activity line of its own kind", () => {
    expect(
      activityItem.safeParse({
        eventId,
        kind: "attached",
        noteId: "note_1",
        title: "Plan",
        actor: { userId: "u1", name: "Olive" },
        notebookRevision: 3,
        occurredAt: "2026-12-02T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});
