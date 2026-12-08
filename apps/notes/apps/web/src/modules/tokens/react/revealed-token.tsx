import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { CopyableCode } from "@keel/ds/copyable-code";
import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { revealDismissed, selectRevealedToken } from "../redux/creation.ts";

/**
 * The secret of the token just created. It is the only time it is shown: the
 * server keeps a hash and can't say it again, so this goes when it is dismissed,
 * when the person leaves the page and when they sign out.
 */
export const RevealedToken: FC = () => {
  const dispatch = useAppDispatch();
  const created = useAppSelector(selectRevealedToken);
  if (created === null) {
    return null;
  }
  return (
    <Alert
      tone="success"
      role="status"
      action={
        <Button variant="ghost" onClick={() => dispatch(revealDismissed())}>
          {copy.tokens.reveal.doneButton}
        </Button>
      }
    >
      <Stack className="tokens-reveal">
        <Typography as="p" variant="label">
          {copy.tokens.reveal.copyNow(created.name)}
        </Typography>
        <CopyableCode
          value={created.token}
          label={copy.tokens.reveal.copyLabel}
        />
      </Stack>
    </Alert>
  );
};
