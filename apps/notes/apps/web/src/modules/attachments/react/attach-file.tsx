import { FileInput } from "@keel/ds/file-input";
import { type FC, useState } from "react";

import { useAppDispatch } from "../../../hooks.ts";
import { attachFile } from "../redux/uploads.ts";

/**
 * The control that chooses a file. A chosen file starts at once, and the
 * input is replaced by a fresh one so the same file can be chosen again: each
 * choice is a new attachment. Which input is on screen is interaction state
 * with no meaning outside this component, so it stays here.
 */
export const AttachFile: FC<{ noteId: string }> = ({ noteId }) => {
  const dispatch = useAppDispatch();
  const [choice, setChoice] = useState(0);
  return (
    <FileInput
      key={choice}
      label="Attach a file"
      hint="Up to 10 MiB."
      clearable={false}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file !== undefined) {
          dispatch(attachFile(noteId, file));
          setChoice((previous) => previous + 1);
        }
      }}
    />
  );
};
