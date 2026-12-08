import { prefetch, query } from "@keel/core/resolve";

import { copy } from "../../copy.ts";
import { notesApi } from "./redux/catalogue.ts";

/**
 * Start loading the open notebook's notes list for as long as the notes area is open, without
 * making any route wait for it. The list page shows its own loading and failure
 * states (`selectNotesStatus`), and a note's page, which inherits this, never
 * depends on the list: the list is paged and may fail on its own.
 */
export const notesLoaded = prefetch(notesApi.endpoints.listNotes, {
  // The notebook the URL names, or the person's own when it names none.
  arg: (route) => ({
    notebookId:
      typeof route.query.notebook === "string"
        ? route.query.notebook
        : undefined,
  }),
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
  message: copy.notes.detail.loadFailed,
});
