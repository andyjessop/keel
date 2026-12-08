import { IconButton } from "@keel/ds/icon-button";
import { type FC, memo } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import { selectSelectedNotebookId } from "../../notebooks/public.ts";
import {
  archiveNote,
  selectIsArchiving,
  selectNoteTitle,
  selectNoteUpdatedAt,
} from "../redux/catalogue.ts";

const updated = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** One row. It receives only the note's id and selects everything it shows. */
export const NoteRow: FC<{ id: string }> = memo(function noteRow({ id }) {
  const dispatch = useAppDispatch();
  const title = useAppSelector((state) => selectNoteTitle(state, id)) ?? "";
  const updatedAt = useAppSelector((state) => selectNoteUpdatedAt(state, id));
  const archiving = useAppSelector((state) => selectIsArchiving(state, id));
  const notebook = useAppSelector(selectSelectedNotebookId);
  return (
    <tr>
      <td>
        <a
          href={router.href("notes.detail", {
            params: { noteId: id },
            query: { notebook },
          })}
        >
          {title}
        </a>
      </td>
      <td className="notes-updated">
        {updatedAt ? updated.format(new Date(updatedAt)) : null}
      </td>
      <td className="notes-actions">
        <IconButton
          variant="outline"
          tone="danger"
          aria-label={copy.notes.archive.label(title)}
          disabled={archiving}
          onClick={() => void dispatch(archiveNote(id))}
        >
          <span aria-hidden="true">×</span>
        </IconButton>
      </td>
    </tr>
  );
});
