import { Alert } from "@keel/ds/alert";
import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import { AttachmentsSection } from "../../attachments/public.ts";
import { selectSelectedNotebookId } from "../../notebooks/public.ts";
import {
  selectOpenNoteArchived,
  selectOpenNoteBody,
  selectOpenNoteTitle,
} from "../redux/catalogue.ts";

const NoteTitle: FC<{ id: string }> = ({ id }) => {
  const title = useAppSelector((state) => selectOpenNoteTitle(state, id));
  return (
    <Typography as="h1" variant="heading">
      {title}
    </Typography>
  );
};

const NoteBody: FC<{ id: string }> = ({ id }) => {
  const body = useAppSelector((state) => selectOpenNoteBody(state, id));
  return <Typography>{body}</Typography>;
};

const ArchivedNotice: FC<{ id: string }> = ({ id }) => {
  const archived = useAppSelector((state) => selectOpenNoteArchived(state, id));
  return archived ? (
    <Alert tone="info">{copy.notes.detail.archived}</Alert>
  ) : null;
};

/** The page shows only when the route is ready, so the server has returned this note. */
export const NoteDetail: FC = () => {
  const id = useAppSelector((state) =>
    state.router.current?.name === "notes.detail"
      ? state.router.current.params.noteId
      : "",
  );
  const notebook = useAppSelector(selectSelectedNotebookId);
  return (
    <Stack className="notes-page">
      <a href={router.href("notes", { query: { notebook } })}>
        {copy.notes.detail.allNotesLink}
      </a>
      <ArchivedNotice id={id} />
      <NoteTitle id={id} />
      <NoteBody id={id} />
      <AttachmentsSection noteId={id} />
    </Stack>
  );
};
