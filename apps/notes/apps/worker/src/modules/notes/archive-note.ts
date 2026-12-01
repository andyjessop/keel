import type { ArchiveInput, ArchiveOutcome } from "@keel-notes/contracts/notes";

import type { Actor } from "../session/public.ts";
import { changeNote } from "./change-note.ts";
import type { NotesDeps } from "./deps.ts";

/** Archives a note, if it is still at the revision the caller saw. */
export async function archiveNote(
  deps: NotesDeps,
  actor: Actor,
  input: ArchiveInput,
): Promise<ArchiveOutcome> {
  const result = await changeNote(deps, actor, {
    operation: "notes.archive",
    eventType: "dev.keel.notes.archived.v1",
    commandId: input.commandId,
    noteId: input.noteId,
    expectedRevision: input.expectedRevision,
    input,
    set: { archived: true },
  });
  if (!result.ok) {
    return result;
  }
  const { commandId, eventId, revision } = result.receipt;
  return { ok: true, receipt: { commandId, eventId, revision } };
}
