import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import { selectNoteBody, selectNoteTitle } from "../redux/catalogue.ts";

const NoteTitle: FC<{ id: string }> = ({ id }) => {
  const title = useAppSelector((state) => selectNoteTitle(state, id));
  return (
    <Typography as="h1" variant="heading">
      {title}
    </Typography>
  );
};

const NoteBody: FC<{ id: string }> = ({ id }) => {
  const body = useAppSelector((state) => selectNoteBody(state, id));
  return <Typography>{body}</Typography>;
};

/** The page shows only when the route is ready, so the note is in the list. */
export const NoteDetail: FC = () => {
  const id = useAppSelector((state) =>
    state.router.current?.name === "notes.detail"
      ? state.router.current.params.noteId
      : "",
  );
  return (
    <Stack className="notes-page">
      <a href={router.href("notes")}>All notes</a>
      <NoteTitle id={id} />
      <NoteBody id={id} />
    </Stack>
  );
};
