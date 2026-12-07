import { describe, expect, it } from "vitest";

import {
  getTool,
  getToolResult,
  listTool,
  listToolResult,
  notesTools,
  refusalText,
  renameTool,
  renameToolResult,
  scopeRefusalResult,
} from "../public.ts";

const commandId = "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11";
const eventId = "7a3c7a52-2b9e-4f59-9a39-3f0f0d9a5c12";

describe("the notes tools", () => {
  it("names three tools, each with an object input and an object output", () => {
    expect(notesTools.map((tool) => tool.name)).toEqual([
      "notes_get",
      "notes_list",
      "notes_rename",
    ]);
    for (const tool of notesTools) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.safeParse({}).success).toBe(
        tool.name === "notes_list",
      );
    }
  });

  it("gives the tools the operations' own input, so HTTP and MCP accept the same command", () => {
    const rename = {
      noteId: "n1",
      commandId,
      expectedRevision: 3,
      title: "Minutes",
    };
    expect(renameTool.inputSchema.safeParse(rename).success).toBe(true);
    for (const bad of [
      { ...rename, commandId: "nope" },
      { ...rename, expectedRevision: -1 },
      { ...rename, title: "  " },
      { ...rename, archived: true },
    ]) {
      expect(renameTool.inputSchema.safeParse(bad).success).toBe(false);
    }
    expect(getTool.inputSchema.safeParse({ noteId: "../x" }).success).toBe(
      false,
    );
  });

  it("lets the list tool leave out the page size, and defaults it", () => {
    expect(listTool.inputSchema.parse({})).toEqual({ limit: 20 });
    expect(listTool.inputSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it("asks for the scope each tool needs", () => {
    expect(getTool.requiredScope).toBe("notes:read");
    expect(listTool.requiredScope).toBe("notes:read");
    expect(renameTool.requiredScope).toBe("notes:write");
    expect(renameTool.annotations.readOnlyHint).toBe(false);
    expect(getTool.annotations.readOnlyHint).toBe(true);
  });

  it("gives every tool a title and all three hints, as directories require", () => {
    for (const tool of notesTools) {
      expect(tool.title.length).toBeGreaterThan(0);
      expect(tool.annotations).toMatchObject({
        readOnlyHint: expect.any(Boolean),
        destructiveHint: expect.any(Boolean),
        openWorldHint: expect.any(Boolean),
      });
    }
  });
});

describe("tool results", () => {
  it("returns a receipt as structured content and says so in text", () => {
    const reply = renameToolResult({
      ok: true,
      receipt: { commandId, eventId, revision: 4 },
    });
    expect(reply.isError).toBe(false);
    expect(reply.structuredContent).toEqual({
      result: { ok: true, receipt: { commandId, eventId, revision: 4 } },
    });
    expect(reply.content[0]?.text).toContain("revision 4");
  });

  it("returns a domain refusal as an error carrying the public code and a safe sentence", () => {
    const reply = renameToolResult({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    expect(reply.isError).toBe(true);
    expect(reply.structuredContent.result).toEqual({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    expect(reply.content[0]?.text).toBe(
      refusalText({ code: "revision_conflict" }),
    );
    expect(reply.content[0]?.text).not.toContain("revision_conflict");
  });

  it("refuses to return what the contract doesn't name", () => {
    expect(() =>
      renameToolResult({
        ok: true,
        receipt: { commandId, eventId, revision: 4, actorEmail: "a@x.test" },
      }),
    ).toThrow();
    expect(() =>
      getToolResult({
        ok: true,
        snapshot: {
          note: {
            id: "n1",
            title: "t",
            body: "",
            archived: false,
            updatedAt: "2026-12-01T10:00:00.000Z",
            ownerId: "u1",
          },
          revision: 1,
        },
      }),
    ).toThrow();
    expect(() =>
      renameToolResult({ ok: false, refusal: { code: "something_else" } }),
    ).toThrow();
  });

  it("shows a note's title, revision and body, and a page as lines", () => {
    const note = getToolResult({
      ok: true,
      snapshot: {
        note: {
          id: "n1",
          title: "Minutes",
          body: "Agenda",
          archived: false,
          updatedAt: "2026-12-01T10:00:00.000Z",
        },
        revision: 2,
      },
    });
    expect(note.isError).toBe(false);
    expect(note.content[0]?.text).toContain("Minutes (revision 2");
    expect(note.content[0]?.text).toContain("Agenda");

    const page = listToolResult({
      ok: true,
      page: {
        items: [
          {
            id: "n1",
            title: "Minutes",
            archived: false,
            updatedAt: "2026-12-01T10:00:00.000Z",
            revision: 2,
          },
        ],
        nextCursor: null,
      },
    });
    expect(page.content[0]?.text).toContain("n1  revision 2  Minutes");
  });

  it("reports a missing scope as an error that names it", () => {
    const reply = scopeRefusalResult(renameTool);
    expect(reply.isError).toBe(true);
    expect(reply.structuredContent.result).toEqual({
      ok: false,
      refusal: { code: "insufficient_scope", requiredScope: "notes:write" },
    });
    expect(reply.content[0]?.text).toContain("notes:write");
    // The tool's own output schema accepts it, so a client validating results keeps working.
    expect(
      renameTool.outputSchema.safeParse(reply.structuredContent).success,
    ).toBe(true);
  });
});
