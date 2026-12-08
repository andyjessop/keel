import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../hooks.ts";
import { router } from "../../router.ts";
import {
  selectSigningOut,
  selectSignOutError,
  signInForm,
  signInFormTarget,
  signOut,
  signUpForm,
  signUpFormTarget,
} from "./redux.ts";

const EmailField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signInFormTarget.selectors.value("email"));
  const error = useAppSelector(signInFormTarget.selectors.error("email"));
  const touched = useAppSelector(signInFormTarget.selectors.touched("email"));
  return (
    <TextField
      label={copy.session.fields.email}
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
      label={copy.session.fields.password}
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

const NameField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signUpFormTarget.selectors.value("name"));
  const error = useAppSelector(signUpFormTarget.selectors.error("name"));
  const touched = useAppSelector(signUpFormTarget.selectors.touched("name"));
  return (
    <TextField
      label={copy.session.fields.name}
      name="name"
      autoComplete="name"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          signUpForm.actions.fieldChanged("name", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(signUpForm.actions.fieldBlurred("name"))}
    />
  );
};

const SignUpEmailField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signUpFormTarget.selectors.value("email"));
  const error = useAppSelector(signUpFormTarget.selectors.error("email"));
  const touched = useAppSelector(signUpFormTarget.selectors.touched("email"));
  return (
    <TextField
      label={copy.session.fields.email}
      name="email"
      type="email"
      autoComplete="username"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          signUpForm.actions.fieldChanged("email", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(signUpForm.actions.fieldBlurred("email"))}
    />
  );
};

const NewPasswordField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(signUpFormTarget.selectors.value("password"));
  const error = useAppSelector(signUpFormTarget.selectors.error("password"));
  const touched = useAppSelector(
    signUpFormTarget.selectors.touched("password"),
  );
  return (
    <TextField
      label={copy.session.fields.password}
      name="password"
      type="password"
      autoComplete="new-password"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          signUpForm.actions.fieldChanged(
            "password",
            event.currentTarget.value,
          ),
        )
      }
      onBlur={() => dispatch(signUpForm.actions.fieldBlurred("password"))}
    />
  );
};

const SignUpError: FC = () => {
  const error = useAppSelector(signUpFormTarget.selectors.submitError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

export const SignUpPage: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(signUpFormTarget.selectors.canSubmit);
  const submitting = useAppSelector(signUpFormTarget.selectors.isSubmitting);
  return (
    <Stack className="session-sign-in">
      <Typography as="h1" variant="heading">
        {copy.session.signUp.heading}
      </Typography>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          dispatch(signUpForm.actions.submit());
        }}
      >
        <Stack className="session-fields">
          <NameField />
          <SignUpEmailField />
          <NewPasswordField />
          <SignUpError />
          <Button type="submit" loading={submitting} disabled={!canSubmit}>
            {copy.session.signUp.submitButton}
          </Button>
        </Stack>
      </form>
      <a href={router.href("signIn")}>{copy.session.signUp.signInLink}</a>
    </Stack>
  );
};

export const SignInPage: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(signInFormTarget.selectors.canSubmit);
  const submitting = useAppSelector(signInFormTarget.selectors.isSubmitting);
  return (
    <Stack className="session-sign-in">
      <Typography as="h1" variant="heading">
        {copy.session.signIn.heading}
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
          <Button type="submit" loading={submitting} disabled={!canSubmit}>
            {copy.session.signIn.submitButton}
          </Button>
        </Stack>
      </form>
      <a href={router.href("signUp")}>{copy.session.signIn.signUpLink}</a>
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
      {copy.session.signOut.button}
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
