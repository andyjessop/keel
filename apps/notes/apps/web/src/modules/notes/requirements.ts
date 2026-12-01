import { query } from "@keel/core/resolve";

import { notesApi } from "./redux/catalogue.ts";

/** The first page of the notes list is loaded. */
export const notesLoaded = query(notesApi.endpoints.listNotes, {
  message: "The notes could not be loaded.",
});

/**
 * The note in the URL can be read by this person. The list can't say: it is
 * paged, so a note may exist beyond the page loaded. The server's own lookup
 * is authoritative. Its 404 means the note is missing or not theirs (the
 * server doesn't say which), and becomes `not-found`. Any other failure,
 * including no reply at all, is a load failure the user can retry.
 */
export const noteLoaded = query(notesApi.endpoints.getNote, {
  arg: (route) => ({ noteId: route.params.noteId ?? "" }),
  message: "The note could not be loaded.",
});
