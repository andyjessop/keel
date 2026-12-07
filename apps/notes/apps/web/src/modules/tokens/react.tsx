import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Empty } from "@keel/ds/empty";
import { Stack } from "@keel/ds/stack";
import { Table } from "@keel/ds/table";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { api } from "../../api.ts";
import { useAppDispatch, useAppSelector } from "../../hooks.ts";
import { router } from "../../router.ts";
import { SignOutButton, SignOutError } from "../session/public.ts";
import { RevealedToken } from "./react/revealed-token.tsx";
import { TokenForm } from "./react/token-form.tsx";
import { TokenRow } from "./react/token-row.tsx";
import {
  selectTokenIds,
  selectTokensLoadError,
  selectTokensStatus,
} from "./redux/catalogue.ts";
import { revokeErrorDismissed, selectRevokeError } from "./redux/revocation.ts";

const RevokeError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectRevokeError);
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
          onClick={() => dispatch(revokeErrorDismissed())}
        >
          Dismiss
        </Button>
      }
    >
      {error}
    </Alert>
  );
};

const TokensTable: FC = () => {
  const ids = useAppSelector(selectTokenIds);
  return ids.length === 0 ? (
    <Empty
      title="No access tokens"
      description="A token you create appears here, without its secret."
    />
  ) : (
    <Table className="tokens-table" aria-label="Your access tokens">
      <thead>
        <tr>
          <th>Name</th>
          <th>Access</th>
          <th>Ends with</th>
          <th>Expiry</th>
          <th className="tokens-actions">Actions</th>
        </tr>
      </thead>
      <tbody>
        {ids.map((id) => (
          <TokenRow key={id} id={id} />
        ))}
      </tbody>
    </Table>
  );
};

/** The list isn't awaited by the route, so the page shows its own loading and failure. */
const TokensBody: FC = () => {
  const dispatch = useAppDispatch();
  const status = useAppSelector(selectTokensStatus);
  const error = useAppSelector(selectTokensLoadError);
  if (status === "loading") {
    return <Empty role="status" title="Loading access tokens" />;
  }
  if (status === "failed") {
    return (
      <Empty
        role="alert"
        title="Something went wrong"
        description={error ?? undefined}
        action={
          <Button
            variant="outline"
            onClick={() => dispatch(api.util.invalidateTags(["Tokens"]))}
          >
            Try again
          </Button>
        }
      />
    );
  }
  return <TokensTable />;
};

/**
 * Personal access tokens: what a person hands to a program so that it can work
 * with their notes as them. The page makes, lists and revokes them; using one
 * is `Authorization: Bearer <token>` against the Worker's `/api/mcp`.
 */
export const AccessTokensPage: FC = () => (
  <Stack className="tokens-page">
    <Stack direction="row" className="tokens-heading">
      <Typography as="h1" variant="heading">
        Access tokens
      </Typography>
      <a href={router.href("notes")}>Notes</a>
      <SignOutButton />
    </Stack>
    <Typography as="p">
      A token lets a program, such as an MCP client, read or rename your notes
      as you. It works only at /api/mcp, stops at its expiry, and stops the
      moment you revoke it.
    </Typography>
    <SignOutError />
    <RevealedToken />
    <TokenForm />
    <RevokeError />
    <TokensBody />
  </Stack>
);
