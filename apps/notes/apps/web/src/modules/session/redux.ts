import { appFailure } from "@keel/core/errors";
import { defineForm, type FormState } from "@keel/form";
import {
  createAsyncThunk,
  createListenerMiddleware,
  createSlice,
  type Middleware,
} from "@reduxjs/toolkit";
import { z } from "zod";

import { api } from "../../api.ts";
import { router } from "../../router.ts";
import type { AppDispatch } from "../../store.ts";

const sessionSchema = z.object({
  user: z.object({ id: z.string(), name: z.string() }),
  csrfToken: z.string(),
});
export type Session = z.infer<typeof sessionSchema>;

export const sessionApi = api.injectEndpoints({
  endpoints: (build) => ({
    session: build.query<Session, void>({
      query: () => ({ path: "/api/session", schema: sessionSchema }),
    }),
    signIn: build.mutation<Session, { email: string; password: string }>({
      query: (body) => ({
        path: "/api/session",
        method: "POST",
        body,
        csrf: false,
        schema: sessionSchema,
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
 * Signs out, then loads a fresh sign-in page. A new document drops the whole
 * store, every cached response and open socket, so nothing from this session
 * stays in memory. It replaces the history entry, so Back doesn't return to it.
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
      appFailure(error, "You could not be signed out."),
    );
  }
  thunkApi.dispatch(
    router.leave(router.href("signIn"), { history: "replace" }),
  );
});

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(signOut.pending, (state) => {
      state.signOut = { status: "running" };
    });
    builder.addCase(signOut.rejected, (state, action) => {
      state.signOut = {
        status: "failed",
        detail: action.payload?.detail ?? "You could not be signed out.",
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
  },
});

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

export interface SignInValues {
  email: string;
  password: string;
}

export const signInForm = defineForm<SignInValues>({
  name: "signInForm",
  initialValues: { email: "", password: "" },
  validateOn: ["blur", "submit"],
  fields: {
    email: (value) =>
      value.includes("@") ? undefined : "Enter your email address.",
    password: (value) =>
      value.length > 0 ? undefined : "Enter your password.",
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
        submitError: appFailure(error, "You could not be signed in.").detail,
      };
    }
    return undefined;
  },
});

export const signInFormTarget = signInForm.target(
  (state: { signInForm: FormState<SignInValues> }) => state.signInForm,
);

/** A `returnTo` value is followed only when it is a path on this app. */
export function safeReturnTo(returnTo: string | undefined): string | null {
  return returnTo?.startsWith("/") && !returnTo.startsWith("//")
    ? returnTo
    : null;
}

export function createSessionMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // After signing in, drop every cached response from before (they may belong to
  // no one, or to someone else), then go where the user was heading.
  listeners.startListening({
    predicate: (action) => signInForm.actions.submissionSucceeded.match(action),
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
