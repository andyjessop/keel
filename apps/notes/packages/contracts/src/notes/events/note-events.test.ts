import { describe, expect, it } from "vitest";

import { activityItem, activityList } from "../../activity/public.ts";
import { liveNotebook } from "../../notebooks/public.ts";
import {
  NOTE_EVENT_SOURCE,
  noteEventType,
  publicNoteEvent,
} from "../public.ts";

const created = {
  specversion: "1.0",
  source: NOTE_EVENT_SOURCE,
  id: "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11",
  type: "dev.keel.notes.created.v1",
  subject: "note_1",
  time: "2026-12-01T10:00:00.000Z",
  datacontenttype: "application/json",
  data: { notebookId: "personal-u1", notebookRevision: 1, title: "Apples" },
};

describe("public note events", () => {
  it("accepts each of the three events, with the notebook's revision and the title", () => {
    // The attachment event has data of its own; its tests are in attachments.test.ts.
    for (const type of noteEventType.options.filter(
      (each) => !each.includes("attachment"),
    )) {
      expect(publicNoteEvent.parse({ ...created, type })).toEqual({
        ...created,
        type,
      });
    }
  });

  it("refuses anything that would leak or confuse: private fields, a foreign source, a bad id", () => {
    const bad: unknown[] = [
      { ...created, data: { ...created.data, body: "secret" } },
      { ...created, data: { ...created.data, actorEmail: "a@b.test" } },
      { ...created, actor: "someone" },
      { ...created, source: "urn:example:notes" },
      { ...created, id: "not-a-uuid" },
      { ...created, type: "dev.keel.notes.deleted.v1" },
      { ...created, specversion: "0.3" },
      { ...created, datacontenttype: "text/plain" },
      { ...created, time: "yesterday" },
      { ...created, subject: "has spaces" },
      { ...created, data: { ...created.data, notebookRevision: -1 } },
      { ...created, data: { ...created.data, title: "" } },
      { ...created, data: { notebookId: "personal-u1", notebookRevision: 1 } },
    ];
    for (const value of bad) {
      expect(publicNoteEvent.safeParse(value).success).toBe(false);
    }
    const { time: _time, ...withoutTime } = created;
    expect(publicNoteEvent.safeParse(withoutTime).success).toBe(false);
  });

  it("is carried unchanged in a live snapshot, which may also have none", () => {
    const frame = {
      notebookId: "personal-u1",
      revision: 1,
      notes: { items: [], nextCursor: null },
    };
    expect(
      liveNotebook.parse({ ...frame, lastEvent: created }).lastEvent,
    ).toEqual(created);
    expect(
      liveNotebook.parse({ ...frame, lastEvent: null }).lastEvent,
    ).toBeNull();
    expect(liveNotebook.safeParse(frame).success).toBe(false);
    expect(
      liveNotebook.safeParse({
        ...frame,
        lastEvent: { ...created, data: { ...created.data, body: "x" } },
      }).success,
    ).toBe(false);
  });
});

describe("activity", () => {
  const item = {
    eventId: created.id,
    kind: "renamed",
    noteId: "note_1",
    title: "Apples",
    actor: { userId: "u2", name: "Mel" },
    notebookRevision: 2,
    occurredAt: "2026-12-01T10:00:00.000Z",
  };

  it("shows who did what, with a public id and a name and never an email", () => {
    expect(activityItem.parse(item)).toEqual(item);
    expect(
      activityItem.safeParse({
        ...item,
        actor: { ...item.actor, email: "mel@example.test" },
      }).success,
    ).toBe(false);
    expect(activityItem.safeParse({ ...item, kind: "deleted" }).success).toBe(
      false,
    );
  });

  it("bounds a list", () => {
    expect(
      activityList.safeParse({
        notebookId: "personal-u1",
        items: Array.from({ length: 51 }, () => item),
      }).success,
    ).toBe(false);
  });
});
