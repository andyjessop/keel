/** What other server code may use from the notes module. */
export { announceNote, announceNotebook } from "./announce.ts";
export { archiveNote } from "./archive-note.ts";
export { createNote } from "./create-note.ts";
export { type Database, type NotesDeps, systemDeps } from "./deps.ts";
export { getNote } from "./get-note.ts";
export { registerNotes } from "./http.ts";
export { firstPageProjection, listNotes } from "./list-notes.ts";
export { inActorsNotebook } from "./receipts.ts";
export { renameNote } from "./rename-note.ts";
export { notes } from "./schema.ts";
