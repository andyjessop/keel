import assert from "node:assert/strict";
import { z } from "zod";
import {
  clientMessage, serverMessage, getNoteRoute, renameNoteRoute, renameFromHttp,
  getTool, renameTool, renameToolResult, publicNoteEvent, problems,
} from "./src/notes/public.ts";

const key = "bc35bc4f-2ad5-49a9-9e31-3bb37601ad94";
const id = "32c4a654-2d55-451f-b131-99ee57b76dc6";
const command = { commandId: key, noteId: "n1", expectedRevision: 7, title: "Minutes" };
const event = {
  source: "urn:example:notes", id, specversion: "1.0", type: "dev.keel.notes.renamed.v1",
  subject: "n1", time: "2026-11-30T12:00:00Z", datacontenttype: "application/json",
  data: { revision: 8, title: "Minutes" },
};
const httpCommand = renameFromHttp(
  getNoteRoute.request.params.parse({ noteId: "n1" }),
  renameNoteRoute.request.headers.parse({ "idempotency-key": key, "x-csrf-token": "synthetic" }),
  renameNoteRoute.request.body.content["application/json"].schema.parse({ expectedRevision: 7, title: "Minutes" }),
);
assert.deepEqual(httpCommand, renameTool.inputSchema.parse(command));
assert.deepEqual(clientMessage.parse({ kind: "command.rename", command }), { kind: "command.rename", command });
assert.equal(clientMessage.safeParse({ kind: "event", event }).success, false);
assert.deepEqual(serverMessage.parse({ kind: "event", event }), { kind: "event", event: publicNoteEvent.parse(event) });
assert.equal(publicNoteEvent.safeParse({ ...event, data: { ...event.data, internalOwner: "private" } }).success, false);
assert.equal(publicNoteEvent.safeParse({ ...event, type: "dev.keel.notes.archived.v1" }).success, false);
const receipt = { commandId: key, eventId: id, revision: 8 };
assert.deepEqual(renameNoteRoute.responses[200].content["application/json"].schema.parse(receipt), receipt);
assert.equal(renameToolResult({ ok: true, receipt }).isError, false);
assert.equal(renameToolResult({ ok: false, refusal: { code: "revision_conflict" } }).isError, true);
const p = { type: "urn:keel:problem:revision-conflict", title: "Conflicting revision", requestId: "req1", status: 409, code: "revision_conflict" };
assert.deepEqual(problems[409].parse(p), p);
assert.equal(problems[403].safeParse(p).success, false);
assert.equal(getTool.outputSchema.safeParse({ result: { ok: false, refusal: { code: "revision_conflict" } } }).success, false);
assert.equal(renameTool.inputSchema.safeParse({ ...command, expectedRevision: -1 }).success, false);
assert.equal(z.toJSONSchema(renameTool.outputSchema).type, "object");
console.log("Passed cross-transport input, event, receipt, refusal and schema checks.");
