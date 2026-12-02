import {
  appFailure,
  isOutcomeUncertain,
  isRequestError,
} from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import { defineForm, type FormState } from "@keel/form";
import type {
  CreatedAccessToken,
  TokenScope,
} from "@keel-notes/contracts/tokens";
import {
  createListenerMiddleware,
  createSlice,
  type Middleware,
  type PayloadAction,
} from "@reduxjs/toolkit";

import type { AppDispatch, AppRootState } from "../../../store.ts";
import { signedOut } from "../../session/public.ts";
import { tokensApi } from "./catalogue.ts";

/** What a token may do, as the person chooses it. Each choice is a fixed set of scopes. */
export type Access = "read" | "write";
export const ACCESS_SCOPES: Record<Access, TokenScope[]> = {
  read: ["notes:read"],
  write: ["notes:read", "notes:write"],
};
export const EXPIRY_CHOICES = ["7", "30", "90"] as const;

export interface TokenValues {
  name: string;
  access: Access;
  days: string;
}

const NAME_MISSING = "Name the token, so you can tell it apart later.";
const NAME_TOO_LONG = "Use 80 characters or fewer.";
const CREATE_FAILED = "The token could not be created.";
const CREATE_UNCERTAIN =
  "We couldn't confirm that the token was created. If it appears in the list below, revoke it and create another: its secret can't be shown again.";
const TOO_MANY = "You already hold the most tokens allowed. Revoke one first.";

/** What to tell the user about a create that failed. */
function createFailure(error: unknown): string {
  if (isOutcomeUncertain(error)) {
    return appFailure(error, CREATE_UNCERTAIN).detail;
  }
  if (isRequestError(error) && error.code === "invalid_request") {
    // The server describes invalid input in terms of fields, for developers.
    return appFailure({ ...error, detail: "" }, CREATE_FAILED).detail;
  }
  if (isRequestError(error) && error.code === "too_many_tokens") {
    return TOO_MANY;
  }
  return appFailure(error, CREATE_FAILED).detail;
}

/**
 * Creating a token is the one write here that can't be replayed. The secret
 * exists only in the answer to the request that created the token, so a retry
 * under the same command id would be refused without it. Each press of Create
 * is therefore a new intent with a new command id, and when the answer is lost
 * the person is told to look in the list instead of being offered a retry.
 *
 * The request is made untracked, so the secret is not left in the API cache,
 * and it goes only where the person will read it: the `tokenReveal` slice,
 * which is emptied when they dismiss it, leave the page or sign out.
 */
export const tokenForm = defineForm<TokenValues>({
  name: "tokenForm",
  initialValues: { name: "", access: "read", days: "30" },
  validateOn: ["blur", "submit"],
  fields: {
    name: (value) => {
      if (value.trim() === "") {
        return NAME_MISSING;
      }
      return value.trim().length > 80 ? NAME_TOO_LONG : undefined;
    },
  },
  onSubmit: async ({ values, dispatch }) => {
    const appDispatch = dispatch as AppDispatch;
    appDispatch(tokenForm.actions.setReadOnly(true));
    try {
      const created = await appDispatch(
        tokensApi.endpoints.createToken.initiate(
          {
            commandId: newCommandId(),
            name: values.name.trim(),
            scopes: ACCESS_SCOPES[values.access],
            expiresInDays: Number(values.days),
          },
          { track: false },
        ),
      ).unwrap();
      appDispatch(tokenCreated(created));
    } catch (error) {
      return { submitError: createFailure(error) };
    } finally {
      appDispatch(tokenForm.actions.setReadOnly(false));
    }
    return undefined;
  },
});

export const tokenFormTarget = tokenForm.target(
  (state: { tokenForm: FormState<TokenValues> }) => state.tokenForm,
);

export interface RevealState {
  /** The token just created, with its secret, until the person has copied it. */
  created: CreatedAccessToken | null;
}

const initialState: RevealState = { created: null };

const reveal = createSlice({
  name: "tokenReveal",
  initialState,
  reducers: {
    tokenCreated: (state, action: PayloadAction<CreatedAccessToken>): void => {
      state.created = action.payload;
    },
    revealDismissed: () => initialState,
  },
  extraReducers: (builder) => {
    builder.addCase(signedOut, () => initialState);
  },
});

export const { tokenCreated, revealDismissed } = reveal.actions;
export const revealReducer = reveal.reducer;

type RevealView = { tokenReveal: RevealState };

export const selectRevealedToken = (
  state: RevealView,
): CreatedAccessToken | null => state.tokenReveal.created;

export function createTokensMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // A token created: the form is spent, and the next one starts empty.
  listeners.startListening({
    predicate: (action) => tokenForm.actions.submissionSucceeded.match(action),
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(tokenForm.actions.reset());
    },
  });
  // The secret was for the person looking at this page: it goes when they leave it.
  listeners.startListening({
    predicate: (_action, current, original) =>
      (original as AppRootState).router.current?.name === "accessTokens" &&
      (current as AppRootState).router.current?.name !== "accessTokens",
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(revealDismissed());
    },
  });
  // A draft belongs to the person who wrote it.
  listeners.startListening({
    actionCreator: signedOut,
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(tokenForm.actions.reset());
    },
  });
  return listeners.middleware;
}
