import { exists, query } from "@keel/core/resolve";

import { notesApi } from "./redux/catalogue.ts";

/** The notes list is loaded (and its live socket open while the route is). */
export const notesLoaded = query(notesApi.endpoints.liveNotes, {
  message: "The notes could not be loaded.",
});

/** The note in the URL is in the list. Judged from the list, not a detail request. */
export const noteExists = exists(notesApi.endpoints.liveNotes, {
  id: (route) => route.params.noteId ?? "",
  has: (list, id) => list.byId[id] !== undefined,
  message: "This note could not be found.",
});
