import assert from "node:assert/strict";
import { z } from "zod";
import {
  parseLiveClientFrame,
  parseLiveServerFrame,
} from "../../packages/live/src/wire.ts";
import { clientFrame, serverFrame, parseFrame } from "./wire.ts";

const refresh = { type: "more", cursor: "*" };
const snapshot = { type: "snapshot", revision: 0, data: { title: "Minutes" } };
const error = { type: "error", code: "forbidden", detail: "Access denied." };
assert.deepEqual(parseFrame(clientFrame, JSON.stringify(refresh)), refresh);
for (const frame of [snapshot, error, { ...snapshot, revision: 12, data: null }]) {
  assert.deepEqual(parseFrame(serverFrame, JSON.stringify(frame)), frame);
}
assert.equal(parseFrame(clientFrame, JSON.stringify(snapshot)), undefined);
assert.equal(parseFrame(serverFrame, JSON.stringify(refresh)), undefined);
assert.equal(parseFrame(clientFrame, '{"type":"more","cursor":"next"}'), undefined);
for (const bad of [
  "", "{", "null", "[]", '{"type":"snapshot","revision":2}',
  ...[
    { ...snapshot, revision: -1 }, { ...snapshot, revision: 2.5 },
    { ...snapshot, revision: Number.MAX_SAFE_INTEGER + 1 },
    { ...snapshot, privateOwner: "a" }, { ...error, detail: 4 }, { ...error, code: "" },
  ].map(frame => JSON.stringify(frame)),
]) {
  assert.equal(parseFrame(serverFrame, bad), undefined);
}
const note = z.strictObject({ title: z.string().min(1) });
const valid = parseFrame(serverFrame, JSON.stringify(snapshot));
assert.ok(valid?.type === "snapshot" && note.safeParse(valid.data).success);
const wrongResource = parseFrame(serverFrame, '{"type":"snapshot","revision":4,"data":42}');
assert.ok(wrongResource?.type === "snapshot" && !note.safeParse(wrongResource.data).success);
// This copy must accept and reject the same frames as `@keel/live/wire`.
const frames = [
  refresh,
  snapshot,
  error,
  { ...snapshot, revision: -1 },
  { ...snapshot, revision: 2.5 },
  { ...snapshot, privateOwner: "a" },
  { ...error, code: "" },
  { type: "more", cursor: "next" },
].map((frame) => JSON.stringify(frame));
for (const text of [...frames, "", "{", "[]"]) {
  assert.deepEqual(parseFrame(clientFrame, text), parseLiveClientFrame(text), text);
  assert.deepEqual(parseFrame(serverFrame, text), parseLiveServerFrame(text), text);
}
console.log("Passed snapshot protocol direction, envelope, revision and resource-data checks, matching @keel/live.");
