import { Button } from "@keel/ds/button";
import { Empty } from "@keel/ds/empty";
import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import { type FC, useEffect } from "react";

import { copy } from "../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../hooks.ts";
import { AttachFile } from "./react/attach-file.tsx";
import { AttachmentRow } from "./react/attachment-row.tsx";
import { UploadRow } from "./react/upload-row.tsx";
import {
  attachmentsApi,
  selectAttachmentIds,
  selectAttachmentsLoadError,
  selectAttachmentsStatus,
} from "./redux/catalogue.ts";
import { selectUploadIds } from "./redux/uploads.ts";

const Attached: FC<{ noteId: string }> = ({ noteId }) => {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) =>
    selectAttachmentsStatus(state, noteId),
  );
  const error = useAppSelector((state) =>
    selectAttachmentsLoadError(state, noteId),
  );
  const ids = useAppSelector((state) => selectAttachmentIds(state, noteId));
  const uploading = useAppSelector((state) => selectUploadIds(state, noteId));
  if (status === "loading") {
    return <Empty role="status" title={copy.attachments.section.loading} />;
  }
  if (status === "failed") {
    return (
      <Empty
        role="alert"
        title={copy.attachments.section.failedTitle}
        description={error ?? undefined}
        action={
          <Button
            variant="outline"
            onClick={() =>
              void dispatch(
                attachmentsApi.endpoints.listAttachments.initiate(
                  { noteId },
                  { forceRefetch: true, subscribe: false },
                ),
              )
            }
          >
            {copy.attachments.section.retryButton}
          </Button>
        }
      />
    );
  }
  if (ids.length === 0 && uploading.length === 0) {
    return (
      <Typography variant="caption" className="attachments-empty">
        {copy.attachments.section.empty}
      </Typography>
    );
  }
  return (
    <ul
      className="attachments-list"
      aria-label={copy.attachments.section.listLabel}
    >
      {ids.map((id) => (
        <AttachmentRow key={id} noteId={noteId} id={id} />
      ))}
      {uploading.map((id) => (
        <UploadRow key={id} id={id} />
      ))}
    </ul>
  );
};

/**
 * What is attached to a note, and the control that attaches more. The list is
 * the server's own, read for this person now (a removed member gets nothing),
 * so the section keeps its own loading and failure states, and a file on its
 * way, or one that stopped, shows in the same list until it is attached.
 */
export const AttachmentsSection: FC<{ noteId: string }> = ({ noteId }) => {
  const dispatch = useAppDispatch();
  // Hold the list's subscription while the section is on screen.
  useEffect(() => {
    const subscription = dispatch(
      attachmentsApi.endpoints.listAttachments.initiate({ noteId }),
    );
    return () => subscription.unsubscribe();
  }, [dispatch, noteId]);
  return (
    <Stack
      role="region"
      className="attachments"
      aria-label={copy.attachments.section.label}
    >
      <Typography as="h2" variant="label">
        {copy.attachments.section.heading}
      </Typography>
      <Attached noteId={noteId} />
      <AttachFile noteId={noteId} />
    </Stack>
  );
};
