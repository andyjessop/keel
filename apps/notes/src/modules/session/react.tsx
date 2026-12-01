import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppDispatch, useAppSelector } from "../../hooks.ts";
import {
  selectSigningOut,
  selectSignOutError,
  signInForm,
  signInFormTarget,
  signOut,
} from "./redux.ts";
import "./session.css";

const EmailField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signInFormTarget.selectors.value("email"));
  const error = useAppSelector(signInFormTarget.selectors.error("email"));
  const touched = useAppSelector(signInFormTarget.selectors.touched("email"));
  return (
    <TextField
      label="Email"
      name="email"
      type="email"
      autoComplete="username"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          signInForm.actions.fieldChanged("email", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(signInForm.actions.fieldBlurred("email"))}
    />
  );
};

const PasswordField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signInFormTarget.selectors.value("password"));
  const error = useAppSelector(signInFormTarget.selectors.error("password"));
  const touched = useAppSelector(
    signInFormTarget.selectors.touched("password"),
  );
  return (
    <TextField
      label="Password"
      name="password"
      type="password"
      autoComplete="current-password"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          signInForm.actions.fieldChanged(
            "password",
            event.currentTarget.value,
          ),
        )
      }
      onBlur={() => dispatch(signInForm.actions.fieldBlurred("password"))}
    />
  );
};

const SubmitError: FC = () => {
  const error = useAppSelector(signInFormTarget.selectors.submitError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

export const SignInPage: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(signInFormTarget.selectors.canSubmit);
  return (
    <Stack className="session-sign-in">
      <Typography as="h1" variant="heading">
        Sign in
      </Typography>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          dispatch(signInForm.actions.submit());
        }}
      >
        <Stack className="session-fields">
          <EmailField />
          <PasswordField />
          <SubmitError />
          <Button type="submit" disabled={!canSubmit}>
            Sign in
          </Button>
        </Stack>
      </form>
    </Stack>
  );
};

export const SignOutButton: FC = () => {
  const dispatch = useAppDispatch();
  const signingOut = useAppSelector(selectSigningOut);
  return (
    <Button
      variant="ghost"
      disabled={signingOut}
      onClick={() => dispatch(signOut())}
    >
      Sign out
    </Button>
  );
};

export const SignOutError: FC = () => {
  const error = useAppSelector(selectSignOutError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};
