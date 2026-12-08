import { appFailure } from "@keel/core/errors";
import { defineForm, type FormState } from "@keel/form";
import {
  type Session,
  type SignInInput,
  type SignUpInput,
  session,
} from "@keel-notes/contracts/session";
import {
  createAsyncThunk,
  createListenerMiddleware,
  createSlice,
  type Middleware,
} from "@reduxjs/toolkit";
import { api } from "../../api.ts";
import { copy } from "../../copy.ts";
import { router } from "../../router.ts";
import type { AppDispatch } from "../../store.ts";

export type { Session };

export const sessionApi = api.injectEndpoints({
  endpoints: (build) => ({
    session: build.query<Session, void>({
      query: () => ({ path: "/api/session", schema: session }),
    }),
    signIn: build.mutation<Session, SignInInput>({
      query: (body) => ({
        path: "/api/session",
        method: "POST",
        body,
        csrf: false,
        schema: session,
      }),
    }),
    signUp: build.mutation<Session, SignUpInput>({
      query: (body) => ({
        path: "/api/session/sign-up",
        method: "POST",
        body,
        csrf: false,
        schema: session,
      }),
    }),
    signOut: build.mutation<undefined, void>({
      query: () => ({ path: "/api/session", method: "DELETE", empty: true }),
    }),
  }),
});

export type SignOutStatus =
  | { status: "idle" }
  | { status: "running" }
  | { status: "failed"; detail: string };

export interface SessionState {
  /** Kept here so the API's base query can read it without importing this module. */
  csrfToken: string | null;
  signOut: SignOutStatus;
}

const initialState: SessionState = {
  csrfToken: null,
  signOut: { status: "idle" },
};

/**
 * Signs out. Once the server has ended the session, everything the store
 * remembers about that person goes: the signed-out action clears the CSRF
 * token, the notes screens' state and the draft, and resetting the API drops
 * every cached response. The route moves to sign-in first, so nothing that
 * needed the session starts loading again. Then a fresh sign-in page is
 * loaded: a new document drops the rest of memory too. It replaces the
 * history entry, so Back doesn't return to a signed-out page.
 */
export const signOut = createAsyncThunk<
  void,
  void,
  { rejectValue: { detail: string } }
>("session/signOut", async (_arg, thunkApi) => {
  try {
    await thunkApi.dispatch(sessionApi.endpoints.signOut.initiate()).unwrap();
  } catch (error) {
    return thunkApi.rejectWithValue(
      appFailure(error, copy.session.signOut.failed),
    );
  }
  await thunkApi.dispatch(router.replace("signIn"));
  thunkApi.dispatch(signedOut());
  thunkApi.dispatch(api.util.resetApiState());
  thunkApi.dispatch(
    router.leave(router.href("signIn"), { history: "replace" }),
  );
});

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    /** The person has gone: forget their CSRF token and any sign-out in progress. */
    signedOut: () => initialState,
  },
  extraReducers: (builder) => {
    builder.addCase(signOut.pending, (state) => {
      state.signOut = { status: "running" };
    });
    builder.addCase(signOut.rejected, (state, action) => {
      state.signOut = {
        status: "failed",
        detail: action.payload?.detail ?? copy.session.signOut.failed,
      };
    });
    builder.addMatcher(
      sessionApi.endpoints.session.matchFulfilled,
      (state, action) => {
        state.csrfToken = action.payload.csrfToken;
      },
    );
    builder.addMatcher(
      sessionApi.endpoints.signIn.matchFulfilled,
      (state, action) => {
        state.csrfToken = action.payload.csrfToken;
      },
    );
    builder.addMatcher(
      sessionApi.endpoints.signUp.matchFulfilled,
      (state, action) => {
        state.csrfToken = action.payload.csrfToken;
      },
    );
  },
});

export const { signedOut } = sessionSlice.actions;
export const sessionReducer = sessionSlice.reducer;

export const selectUserName = (
  state: Parameters<typeof selectSession>[0],
): string | null => selectSession(state).data?.user.name ?? null;
const selectSession = sessionApi.endpoints.session.select();

export const selectSigningOut = (state: { session: SessionState }): boolean =>
  state.session.signOut.status === "running";

export const selectSignOutError = (state: {
  session: SessionState;
}): string | null =>
  state.session.signOut.status === "failed"
    ? state.session.signOut.detail
    : null;

export type SignInValues = SignInInput;

export const signInForm = defineForm<SignInValues>({
  name: "signInForm",
  initialValues: { email: "", password: "" },
  validateOn: ["blur", "submit"],
  fields: {
    email: (value) =>
      value.includes("@") ? undefined : copy.session.validation.emailMissing,
    password: (value) =>
      value.length > 0 ? undefined : copy.session.validation.passwordMissing,
  },
  onSubmit: async ({ values, dispatch, signal }) => {
    const request = (dispatch as AppDispatch)(
      sessionApi.endpoints.signIn.initiate(values),
    );
    signal.addEventListener("abort", () => request.abort(), { once: true });
    try {
      await request.unwrap();
    } catch (error) {
      return {
        submitError: appFailure(error, copy.session.signIn.failed).detail,
      };
    }
    return undefined;
  },
});

export const signInFormTarget = signInForm.target(
  (state: { signInForm: FormState<SignInValues> }) => state.signInForm,
);

export type SignUpValues = SignUpInput;

export const signUpForm = defineForm<SignUpValues>({
  name: "signUpForm",
  initialValues: { name: "", email: "", password: "" },
  validateOn: ["blur", "submit"],
  fields: {
    name: (value) =>
      value.trim() === "" ? copy.session.validation.nameMissing : undefined,
    email: (value) =>
      value.includes("@") ? undefined : copy.session.validation.emailMissing,
    // The server needs at least eight characters (signUpInput in the contracts).
    password: (value) =>
      value.length >= 8 ? undefined : copy.session.validation.passwordTooShort,
  },
  onSubmit: async ({ values, dispatch, signal }) => {
    const request = (dispatch as AppDispatch)(
      sessionApi.endpoints.signUp.initiate(values),
    );
    signal.addEventListener("abort", () => request.abort(), { once: true });
    try {
      await request.unwrap();
    } catch (error) {
      return {
        submitError: appFailure(error, copy.session.signUp.failed).detail,
      };
    }
    return undefined;
  },
});

export const signUpFormTarget = signUpForm.target(
  (state: { signUpForm: FormState<SignUpValues> }) => state.signUpForm,
);

/** A `returnTo` value is followed only when it is a path on this app. */
export function safeReturnTo(returnTo: string | undefined): string | null {
  return returnTo?.startsWith("/") && !returnTo.startsWith("//")
    ? returnTo
    : null;
}

export function createSessionMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // After signing in or creating an account, drop every cached response from
  // before (they may belong to no one, or to someone else), then go where the
  // user was heading.
  listeners.startListening({
    predicate: (action) =>
      signInForm.actions.submissionSucceeded.match(action) ||
      signUpForm.actions.submissionSucceeded.match(action),
    effect: (_action, listenerApi) => {
      const state = listenerApi.getState() as {
        router: { current: { query: { returnTo?: string } } | null };
      };
      const returnTo = safeReturnTo(state.router.current?.query.returnTo);
      listenerApi.dispatch(api.util.resetApiState());
      listenerApi.dispatch(
        returnTo
          ? router.navigateToUrl(returnTo, { history: "replace" })
          : router.replace("notes"),
      );
    },
  });
  return listeners.middleware;
}
