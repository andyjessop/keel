import { appFailure, isOutcomeUncertain } from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import type { AppRootState } from "../../../store.ts";
import { signedOut } from "../../session/public.ts";
import { tokensApi } from "./catalogue.ts";

/**
 * Where a revocation stands. One press is one intent with one command
 * identity. If the answer is lost the outcome is uncertain, and pressing
 * Revoke for the same token again replays the same identity. Revoking is safe
 * to repeat either way, because the server answers a second one with the first
 * one's time.
 */
export type RevokeStatus =
  | { status: "idle" }
  | { status: "running"; tokenId: string; commandId: string }
  | { status: "uncertain"; tokenId: string; commandId: string; detail: string }
  | { status: "failed"; tokenId: string; detail: string };

export interface RevocationState {
  revoke: RevokeStatus;
}

const initialState: RevocationState = { revoke: { status: "idle" } };

const REVOKE_FAILED = "The token could not be revoked.";
const REVOKE_UNCERTAIN =
  "We couldn't confirm that it was revoked. Revoke it again to make sure.";

export const revokeToken = createAsyncThunk<
  void,
  string,
  {
    state: AppRootState;
    pendingMeta: { commandId: string };
    rejectValue: { detail: string; uncertain: boolean };
  }
>(
  "tokens/revoke",
  async (tokenId, thunkApi) => {
    const current = thunkApi.getState().revocation.revoke;
    if (current.status !== "running") {
      return thunkApi.rejectWithValue({
        detail: REVOKE_FAILED,
        uncertain: false,
      });
    }
    try {
      await thunkApi
        .dispatch(
          tokensApi.endpoints.revokeToken.initiate({
            tokenId,
            commandId: current.commandId,
          }),
        )
        .unwrap();
    } catch (error) {
      const uncertain = isOutcomeUncertain(error);
      return thunkApi.rejectWithValue({
        detail: appFailure(error, uncertain ? REVOKE_UNCERTAIN : REVOKE_FAILED)
          .detail,
        uncertain,
      });
    }
  },
  {
    // A second press while the request is out sends nothing.
    condition: (_tokenId, { getState }) =>
      getState().revocation.revoke.status !== "running",
    getPendingMeta: ({ arg: tokenId }, { getState }) => {
      const previous = getState().revocation.revoke;
      return {
        commandId:
          previous.status === "uncertain" && previous.tokenId === tokenId
            ? previous.commandId
            : newCommandId(),
      };
    },
  },
);

const revocation = createSlice({
  name: "revocation",
  initialState,
  reducers: {
    revokeErrorDismissed: (state): void => {
      state.revoke = { status: "idle" };
    },
  },
  extraReducers: (builder) => {
    builder.addCase(revokeToken.pending, (state, action) => {
      state.revoke = {
        status: "running",
        tokenId: action.meta.arg,
        commandId: action.meta.commandId,
      };
    });
    builder.addCase(revokeToken.fulfilled, (state) => {
      state.revoke = { status: "idle" };
    });
    builder.addCase(revokeToken.rejected, (state, action) => {
      const running = state.revoke;
      const detail = action.payload?.detail ?? REVOKE_FAILED;
      state.revoke =
        action.payload?.uncertain && running.status === "running"
          ? {
              status: "uncertain",
              tokenId: action.meta.arg,
              commandId: running.commandId,
              detail,
            }
          : { status: "failed", tokenId: action.meta.arg, detail };
    });
    builder.addCase(signedOut, () => initialState);
  },
});

export const { revokeErrorDismissed } = revocation.actions;
export const revocationReducer = revocation.reducer;

type RevocationView = { revocation: RevocationState };

export const selectIsRevoking = (
  state: RevocationView,
  tokenId: string,
): boolean =>
  state.revocation.revoke.status === "running" &&
  state.revocation.revoke.tokenId === tokenId;

export const selectRevokeError = (state: RevocationView): string | null => {
  const revoke = state.revocation.revoke;
  return revoke.status === "failed" || revoke.status === "uncertain"
    ? revoke.detail
    : null;
};
