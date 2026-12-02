import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { type FC, memo } from "react";

import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import {
  dismissUpload,
  retryUpload,
  selectUpload,
  type UploadPhase,
} from "../redux/uploads.ts";

const PROGRESS: Record<UploadPhase, string> = {
  hashing: "Reading",
  reserving: "Preparing",
  uploading: "Uploading",
  finalising: "Finishing",
};

/**
 * A file on its way, or one that stopped. It receives only the upload's id.
 * While a step runs it says which; once a step has failed it says why, in the
 * server's own words when they read as a sentence, and offers "Try again"
 * where trying again can help, and always "Dismiss".
 */
export const UploadRow: FC<{ id: string }> = memo(function uploadRow({ id }) {
  const dispatch = useAppDispatch();
  const upload = useAppSelector((state) => selectUpload(state, id));
  if (upload === undefined) {
    return null;
  }
  if (upload.phase !== "failed") {
    return (
      <li className="attachments-row" role="status">
        {PROGRESS[upload.phase]} {upload.fileName}…
      </li>
    );
  }
  const failure = upload.failure;
  return (
    <li className="attachments-row attachments-failed">
      <Alert
        tone="danger"
        role="alert"
        action={
          <>
            {failure?.retryable === false ? null : (
              <Button
                variant="outline"
                onClick={() => dispatch(retryUpload(id))}
              >
                Try again
              </Button>
            )}
            <Button variant="ghost" onClick={() => dispatch(dismissUpload(id))}>
              Dismiss
            </Button>
          </>
        }
      >
        <strong>{upload.fileName}</strong>: {failure?.detail}
        {failure?.requestId ? ` Reference: ${failure.requestId}` : null}
      </Alert>
    </li>
  );
});
