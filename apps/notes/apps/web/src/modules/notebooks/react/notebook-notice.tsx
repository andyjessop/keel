import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { noticeDismissed, selectAccessNotice } from "../redux/access.ts";

/** Tells the person, once, that a notebook they had open has stopped being theirs. */
export const NotebookNotice: FC = () => {
  const dispatch = useAppDispatch();
  const notice = useAppSelector(selectAccessNotice);
  if (notice === null) {
    return null;
  }
  return (
    <Alert
      tone="info"
      role="alert"
      action={
        <Button variant="ghost" onClick={() => dispatch(noticeDismissed())}>
          {copy.notebooks.notice.dismissButton}
        </Button>
      }
    >
      {notice}
    </Alert>
  );
};
