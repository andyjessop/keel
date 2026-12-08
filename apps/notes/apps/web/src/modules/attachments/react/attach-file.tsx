import { FileInput } from "@keel/ds/file-input";
import { type FC, useEffect, useRef, useState } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch } from "../../../hooks.ts";
import { attachFile } from "../redux/uploads.ts";

/**
 * The control that chooses a file. A chosen file starts at once, and the
 * input is replaced by a fresh one so the same file can be chosen again: each
 * choice is a new attachment. Which input is on screen, and whether focus
 * has to move to the new one, is interaction state with no meaning outside
 * this component, so it stays here.
 *
 * Replacing the input would drop focus to the page, and a keyboard user would
 * have to tab back to attach another file. The person has just used this
 * control, so the new one takes the focus.
 */
export const AttachFile: FC<{ noteId: string }> = ({ noteId }) => {
  const dispatch = useAppDispatch();
  const [choice, setChoice] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  // Runs after the new input is on screen, so `input` is the new element.
  useEffect(() => {
    if (refocus.current) {
      refocus.current = false;
      input.current?.focus();
    }
  }, [choice]);
  return (
    <FileInput
      key={choice}
      ref={input}
      label={copy.attachments.chooser.label}
      hint={copy.attachments.chooser.hint}
      clearable={false}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file !== undefined) {
          dispatch(attachFile(noteId, file));
          refocus.current = true;
          setChoice((previous) => previous + 1);
        }
      }}
    />
  );
};
