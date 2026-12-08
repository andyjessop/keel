import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Empty } from "@keel/ds/empty";
import { Stack } from "@keel/ds/stack";
import { Table } from "@keel/ds/table";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import {
  NotebookNotice,
  NotebookSwitcher,
  SharePanel,
  selectSelectedNotebookId,
} from "../../notebooks/public.ts";
import { SignOutButton, SignOutError } from "../../session/public.ts";
import {
  archiveErrorDismissed,
  archiveNote,
  loadMoreErrorDismissed,
  loadMoreNotes,
  reloadNotes,
  selectArchiveError,
  selectHasMoreNotes,
  selectIsLoadingMore,
  selectLiveRevision,
  selectLoadMoreError,
  selectNoteIds,
  selectNotesLoadError,
  selectNotesStatus,
  selectUncertainArchiveId,
} from "../redux/catalogue.ts";
import { ActivityPanel } from "./activity-panel.tsx";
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
      {copy.notes.list.sortBy[next]}
    </Button>
  );
};

/**
 * What went wrong with the last archive. When the outcome is unknown it also
 * offers "Retry archive", which sends the same archive again under the same
 * command identity.
 */
const ArchiveError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectArchiveError);
  const retryId = useAppSelector(selectUncertainArchiveId);
  if (error === null) {
    return null;
  }
  return (
    <Alert
      tone="danger"
      role="alert"
      action={
        <>
          {retryId === null ? null : (
            <Button
              variant="ghost"
              onClick={() => void dispatch(archiveNote(retryId))}
            >
              {copy.notes.archive.retryButton}
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => dispatch(archiveErrorDismissed())}
          >
            {copy.notes.archive.dismissButton}
          </Button>
        </>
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
          {copy.notes.list.dismissButton}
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
      {copy.notes.list.loadMoreButton}
    </Button>
  );
};

/**
 * For a notebook that is watched live, the revision the list was read at. It
 * rises with every committed change, so two people looking at the same
 * notebook can see whether they are looking at the same state.
 */
const LiveRevision: FC = () => {
  const revision = useAppSelector(selectLiveRevision);
  if (revision === null) {
    return null;
  }
  return (
    <Typography variant="caption" className="notes-revision">
      {copy.notes.list.liveRevision(revision)}
    </Typography>
  );
};

const NotesTable: FC = () => {
  const ids = useAppSelector(selectNoteIds);
  return ids.length === 0 ? (
    <Empty
      title={copy.notes.list.emptyTitle}
      description={copy.notes.list.emptyDescription}
    />
  ) : (
    <Table className="notes-table">
      <thead>
        <tr>
          <th>{copy.notes.list.columns.title}</th>
          <th>{copy.notes.list.columns.updated}</th>
          <th className="notes-actions">{copy.notes.list.columns.actions}</th>
        </tr>
      </thead>
      <tbody>
        {ids.map((id) => (
          <NoteRow key={id} id={id} />
        ))}
      </tbody>
    </Table>
  );
};

/** The list isn't awaited by the route, so the page shows its own loading and failure. */
const NotesBody: FC = () => {
  const dispatch = useAppDispatch();
  const status = useAppSelector(selectNotesStatus);
  const error = useAppSelector(selectNotesLoadError);
  if (status === "loading") {
    return <Empty role="status" title={copy.notes.list.loading} />;
  }
  if (status === "failed") {
    return (
      <Empty
        role="alert"
        title={copy.notes.list.failedTitle}
        description={error ?? undefined}
        action={
          <Button
            variant="outline"
            onClick={() => void dispatch(reloadNotes())}
          >
            {copy.notes.list.retryButton}
          </Button>
        }
      />
    );
  }
  return (
    <>
      <NotesTable />
      <LoadMore />
      <LiveRevision />
    </>
  );
};

const NewNoteLink: FC = () => {
  const notebook = useAppSelector(selectSelectedNotebookId);
  return (
    <a href={router.href("newNote", { query: { notebook } })}>
      {copy.notes.list.newNoteLink}
    </a>
  );
};

export const NoteList: FC = () => (
  <Stack className="notes-page">
    <Stack direction="row" className="notes-heading">
      <Typography as="h1" variant="heading">
        {copy.notes.list.heading}
      </Typography>
      <SortControl />
      <NewNoteLink />
      <a href={router.href("accessTokens")}>
        {copy.notes.list.accessTokensLink}
      </a>
      <SignOutButton />
    </Stack>
    <NotebookNotice />
    <NotebookSwitcher />
    <SignOutError />
    <ArchiveError />
    <LoadMoreError />
    <NotesBody />
    <ActivityPanel />
    <SharePanel />
  </Stack>
);
