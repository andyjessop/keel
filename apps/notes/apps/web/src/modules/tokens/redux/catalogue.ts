import { appFailure } from "@keel/core/errors";
import {
  type AccessToken,
  type AccessTokenList,
  accessTokenList,
  type CreatedAccessToken,
  createdAccessToken,
  type Revocation,
  revocation,
  type TokenScope,
} from "@keel-notes/contracts/tokens";
import { api } from "../../../api.ts";
import { copy } from "../../../copy.ts";

/** My tokens, newest first, shaped for lookups by id. A token's secret is never in here. */
export interface Tokens {
  ids: string[];
  byId: Record<string, AccessToken>;
}

export const tokensApi = api.injectEndpoints({
  endpoints: (build) => ({
    listTokens: build.query<Tokens, void>({
      query: () => ({ path: "/api/access-tokens", schema: accessTokenList }),
      transformResponse: (list: AccessTokenList): Tokens => ({
        ids: list.items.map((item) => item.id),
        byId: Object.fromEntries(list.items.map((item) => [item.id, item])),
      }),
      providesTags: ["Tokens"],
    }),
    createToken: build.mutation<
      CreatedAccessToken,
      {
        commandId: string;
        name: string;
        scopes: TokenScope[];
        expiresInDays: number;
      }
    >({
      query: ({ commandId, ...body }) => ({
        path: "/api/access-tokens",
        method: "POST",
        body,
        commandId,
        schema: createdAccessToken,
      }),
      invalidatesTags: ["Tokens"],
    }),
    revokeToken: build.mutation<
      Revocation,
      { tokenId: string; commandId: string }
    >({
      query: ({ tokenId, commandId }) => ({
        path: `/api/access-tokens/${encodeURIComponent(tokenId)}/revoke`,
        method: "POST",
        commandId,
        schema: revocation,
      }),
      invalidatesTags: ["Tokens"],
    }),
  }),
});

const selectTokens = tokensApi.endpoints.listTokens.select();
type TokensState = Parameters<typeof selectTokens>[0];

const NO_IDS: string[] = [];

export const selectTokenIds = (state: TokensState): string[] =>
  selectTokens(state).data?.ids ?? NO_IDS;

export const selectToken = (
  state: TokensState,
  id: string,
): AccessToken | undefined => selectTokens(state).data?.byId[id];

export const selectTokensStatus = (
  state: TokensState,
): "loading" | "failed" | "ready" => {
  const result = selectTokens(state);
  if (result.data !== undefined) {
    return "ready";
  }
  return result.isError ? "failed" : "loading";
};

/** What to tell the user when the tokens could not be loaded. */
export const selectTokensLoadError = (state: TokensState): string | null => {
  const result = selectTokens(state);
  return result.data === undefined && result.isError
    ? appFailure(result.error, copy.tokens.list.loadFailed).detail
    : null;
};
