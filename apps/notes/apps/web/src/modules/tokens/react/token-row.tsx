import { Button } from "@keel/ds/button";
import { type FC, memo } from "react";

import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { selectToken } from "../redux/catalogue.ts";
import { revokeToken, selectIsRevoking } from "../redux/revocation.ts";

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** One token. It receives only its id and selects everything it shows. */
export const TokenRow: FC<{ id: string }> = memo(function tokenRow({ id }) {
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => selectToken(state, id));
  const revoking = useAppSelector((state) => selectIsRevoking(state, id));
  if (token === undefined) {
    return null;
  }
  return (
    <tr>
      <td>{token.name}</td>
      <td>
        {token.scopes.includes("notes:write") ? "Read and write" : "Read only"}
      </td>
      <td className="tokens-hint">…{token.hint}</td>
      <td className="tokens-expiry">
        {token.status === "expired"
          ? "Expired"
          : `Expires ${when.format(new Date(token.expiresAt))}`}
      </td>
      <td className="tokens-actions">
        <Button
          variant="outline"
          tone="danger"
          aria-label={`Revoke ${token.name}`}
          loading={revoking}
          onClick={() => void dispatch(revokeToken(id))}
        >
          Revoke
        </Button>
      </td>
    </tr>
  );
});
