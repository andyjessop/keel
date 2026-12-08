import { attachmentContentPath } from "@keel-notes/contracts/attachments";
import { type FC, memo } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import { selectAttachment } from "../redux/catalogue.ts";
import { formatBytes } from "./format-bytes.ts";

/**
 * One ready attachment. It receives the note's id and its own, and selects
 * what it shows. Downloading is leaving the app for a response the browser
 * saves rather than shows (`router.leave`); the link keeps the real address,
 * so it can be copied or opened in another tab, and the Worker checks
 * membership again whichever way it is followed.
 */
export const AttachmentRow: FC<{ noteId: string; id: string }> = memo(
  function attachmentRow({ noteId, id }) {
    const dispatch = useAppDispatch();
    const attachment = useAppSelector((state) =>
      selectAttachment(state, noteId, id),
    );
    if (attachment === undefined) {
      return null;
    }
    const href = attachmentContentPath(attachment.id);
    return (
      <li className="attachments-row">
        <span className="attachments-name">{attachment.fileName}</span>
        <span className="attachments-size">{formatBytes(attachment.size)}</span>
        <a
          href={href}
          aria-label={copy.attachments.row.downloadLabel(attachment.fileName)}
          onClick={(event) => {
            if (event.button === 0 && !event.metaKey && !event.ctrlKey) {
              event.preventDefault();
              dispatch(router.leave(href));
            }
          }}
        >
          {copy.attachments.row.downloadLink}
        </a>
      </li>
    );
  },
);
