import type { RenameInput, RenameOutcome } from "@keel-notes/contracts/notes";

import type { Actor } from "../session/public.ts";
import { changeNote } from "./change-note.ts";
import type { NotesDeps } from "./deps.ts";

/** Changes a note's title, if it is still at the revision the caller saw. */
export async function renameNote(
  deps: NotesDeps,
  actor: Actor,
  input: RenameInput,
): Promise<RenameOutcome> {
  const result = await changeNote(deps, actor, {
    operation: "notes.rename",
    eventType: "dev.keel.notes.renamed.v1",
    commandId: input.commandId,
    noteId: input.noteId,
    expectedRevision: input.expectedRevision,
    input,
    set: { title: input.title },
  });
  if (!result.ok) {
    return result;
  }
  const { commandId, eventId, revision } = result.receipt;
  return { ok: true, receipt: { commandId, eventId, revision } };
}
