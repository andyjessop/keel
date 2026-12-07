import { describe, expect, it } from "vitest";

import {
  addMemberFromHttp,
  addMemberInput,
  addMemberOutcome,
  liveNotebook,
  liveNotebookPath,
  member,
  memberList,
  membershipReceipt,
  notebookSummary,
  removeMemberFromHttp,
  removeMemberOutcome,
} from "./public.ts";

const commandId = "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11";
const eventId = "7a3c7a52-2b9e-4f59-9a39-3f0f0d9a5c12";
const headers = { "x-csrf-token": "t", "idempotency-key": commandId };

describe("notebook shapes", () => {
  it("describes a notebook by id, name, role and revision, and nothing more", () => {
    const summary = {
      id: "personal-u1",
      name: "Ada's notes",
      role: "owner",
      personal: true,
      revision: 3,
    };
    expect(notebookSummary.safeParse(summary).success).toBe(true);
    expect(
      notebookSummary.safeParse({ ...summary, role: "admin" }).success,
    ).toBe(false);
    expect(
      notebookSummary.safeParse({ ...summary, revision: -1 }).success,
    ).toBe(false);
    expect(
      notebookSummary.safeParse({ ...summary, ownerEmail: "a@x.test" }).success,
    ).toBe(false);
  });

  it("gives a member a public id, a name and a role, never an email", () => {
    const person = { userId: "u2", name: "Mel", role: "member" };
    expect(member.safeParse(person).success).toBe(true);
    expect(member.safeParse({ ...person, email: "mel@x.test" }).success).toBe(
      false,
    );
    expect(
      memberList.safeParse({
        notebookId: "personal-u1",
        membersRevision: 2,
        members: [person],
      }).success,
    ).toBe(true);
  });
});

describe("membership commands", () => {
  it("needs a command id, the revision the owner saw and a well-formed email", () => {
    const input = {
      notebookId: "personal-u1",
      commandId,
      expectedRevision: 1,
      email: "mel@example.test",
    };
    expect(addMemberInput.safeParse(input).success).toBe(true);
    for (const bad of [
      { ...input, email: "not an email" },
      { ...input, commandId: "nope" },
      { ...input, expectedRevision: -1 },
      { ...input, role: "owner" },
    ]) {
      expect(addMemberInput.safeParse(bad).success).toBe(false);
    }
  });

  it("builds the shared commands from the path, the idempotency key and the body", () => {
    expect(
      addMemberFromHttp({ notebookId: "personal-u1" }, headers, {
        email: "mel@example.test",
        expectedRevision: 4,
      }),
    ).toEqual({
      notebookId: "personal-u1",
      commandId,
      expectedRevision: 4,
      email: "mel@example.test",
    });
    expect(
      removeMemberFromHttp(
        { notebookId: "personal-u1", userId: "u2" },
        headers,
        { expectedRevision: 5 },
      ),
    ).toEqual({
      notebookId: "personal-u1",
      userId: "u2",
      commandId,
      expectedRevision: 5,
    });
  });

  it("limits each outcome to the refusals its command can really give", () => {
    const receipt = { commandId, eventId, revision: 7, membersRevision: 2 };
    expect(membershipReceipt.safeParse(receipt).success).toBe(true);
    expect(addMemberOutcome.safeParse({ ok: true, receipt }).success).toBe(
      true,
    );
    for (const code of [
      "forbidden",
      "not_found",
      "not_a_user",
      "already_member",
      "revision_conflict",
      "command_id_reused",
    ]) {
      expect(
        addMemberOutcome.safeParse({ ok: false, refusal: { code } }).success,
      ).toBe(true);
    }
    expect(
      addMemberOutcome.safeParse({
        ok: false,
        refusal: { code: "cannot_remove_owner" },
      }).success,
    ).toBe(false);
    expect(
      removeMemberOutcome.safeParse({
        ok: false,
        refusal: { code: "cannot_remove_owner" },
      }).success,
    ).toBe(true);
    expect(
      removeMemberOutcome.safeParse({
        ok: false,
        refusal: { code: "not_a_user" },
      }).success,
    ).toBe(false);
  });
});

describe("the live notebook snapshot", () => {
  const frame = {
    notebookId: "personal-u1",
    revision: 4,
    notes: {
      items: [
        {
          id: "n1",
          title: "Shopping",
          archived: false,
          updatedAt: "2026-12-01T10:00:00.000Z",
          revision: 2,
        },
      ],
      nextCursor: null,
    },
    lastEvent: null,
  };

  it("is a notebook's revision and the same first page the HTTP list returns", () => {
    expect(liveNotebook.parse(frame)).toEqual(frame);
  });

  it("carries nothing else: no body, no members, no extra field", () => {
    const withBody = {
      ...frame,
      notes: {
        ...frame.notes,
        items: frame.notes.items.map((item) => ({ ...item, body: "private" })),
      },
    };
    expect(liveNotebook.safeParse(withBody).success).toBe(false);
    expect(liveNotebook.safeParse({ ...frame, members: [] }).success).toBe(
      false,
    );
    expect(liveNotebook.safeParse({ ...frame, revision: -1 }).success).toBe(
      false,
    );
  });

  it("names the upgrade path from the notebook id, encoded", () => {
    expect(liveNotebookPath("personal-u1")).toBe(
      "/api/notebooks/personal-u1/live",
    );
    expect(liveNotebookPath("a/b")).toBe("/api/notebooks/a%2Fb/live");
  });
});
