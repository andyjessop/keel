import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Empty } from "@keel/ds/empty";
import { Stack } from "@keel/ds/stack";
import { Table } from "@keel/ds/table";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import { SignOutButton, SignOutError } from "../../session/public.ts";
import {
  archiveErrorDismissed,
  loadMoreErrorDismissed,
  loadMoreNotes,
  selectArchiveError,
  selectHasMoreNotes,
  selectIsLoadingMore,
  selectLoadMoreError,
  selectNoteIds,
} from "../redux/catalogue.ts";
import { NoteRow } from "./note-row.tsx";

const SortControl: FC = () => {
  const dispatch = useAppDispatch();
  const sort = useAppSelector((state) =>
    state.router.current?.name === "notes"
      ? state.router.current.query.sort
      : "updated",
  );
  const next = sort === "updated" ? "title" : "updated";
  return (
    <Button
      variant="ghost"
      onClick={() => dispatch(router.patchQuery("notes", { sort: next }))}
    >
      Sort by {next === "title" ? "title" : "last updated"}
    </Button>
  );
};

const ArchiveError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectArchiveError);
  if (error === null) {
    return null;
  }
  return (
    <Alert
      tone="danger"
      role="alert"
      action={
        <Button
          variant="ghost"
          onClick={() => dispatch(archiveErrorDismissed())}
        >
          Dismiss
        </Button>
      }
    >
      {error}
    </Alert>
  );
};

const LoadMoreError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectLoadMoreError);
  if (error === null) {
    return null;
  }
  return (
    <Alert
      tone="danger"
      role="alert"
      action={
        <Button
          variant="ghost"
          onClick={() => dispatch(loadMoreErrorDismissed())}
        >
          Dismiss
        </Button>
      }
    >
      {error}
    </Alert>
  );
};

const LoadMore: FC = () => {
  const dispatch = useAppDispatch();
  const hasMore = useAppSelector(selectHasMoreNotes);
  const loading = useAppSelector(selectIsLoadingMore);
  if (!hasMore) {
    return null;
  }
  return (
    <Button
      variant="outline"
      loading={loading}
      onClick={() => void dispatch(loadMoreNotes())}
    >
      Load more notes
    </Button>
  );
};

export const NoteList: FC = () => {
  const ids = useAppSelector(selectNoteIds);
  return (
    <Stack className="notes-page">
      <Stack direction="row" className="notes-heading">
        <Typography as="h1" variant="heading">
          Notes
        </Typography>
        <SortControl />
        <a href={router.href("newNote")}>New note</a>
        <SignOutButton />
      </Stack>
      <SignOutError />
      <ArchiveError />
      <LoadMoreError />
      {ids.length === 0 ? (
        <Empty
          title="No notes yet"
          description="Notes you write appear here."
        />
      ) : (
        <Table className="notes-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Updated</th>
              <th className="notes-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => (
              <NoteRow key={id} id={id} />
            ))}
          </tbody>
        </Table>
      )}
      <LoadMore />
    </Stack>
  );
};
