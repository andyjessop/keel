import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Field } from "@keel/ds/field";
import { NativeSelect } from "@keel/ds/native-select";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import {
  type Access,
  EXPIRY_CHOICES,
  tokenForm,
  tokenFormTarget,
} from "../redux/creation.ts";

const NameField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(tokenFormTarget.selectors.value("name"));
  const error = useAppSelector(tokenFormTarget.selectors.error("name"));
  const touched = useAppSelector(tokenFormTarget.selectors.touched("name"));
  const readOnly = useAppSelector(tokenFormTarget.selectors.readOnly);
  return (
    <TextField
      label={copy.tokens.form.nameLabel}
      name="name"
      autoComplete="off"
      value={value}
      readOnly={readOnly}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          tokenForm.actions.fieldChanged("name", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(tokenForm.actions.fieldBlurred("name"))}
    />
  );
};

const AccessField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(tokenFormTarget.selectors.value("access"));
  const readOnly = useAppSelector(tokenFormTarget.selectors.readOnly);
  return (
    <Field label={copy.tokens.form.accessLabel}>
      {(field) => (
        <NativeSelect
          {...field}
          name="access"
          value={value}
          disabled={readOnly}
          onChange={(event) =>
            dispatch(
              tokenForm.actions.fieldChanged(
                "access",
                event.currentTarget.value as Access,
              ),
            )
          }
        >
          <option value="read">{copy.tokens.form.access.read}</option>
          <option value="write">{copy.tokens.form.access.write}</option>
        </NativeSelect>
      )}
    </Field>
  );
};

const ExpiryField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(tokenFormTarget.selectors.value("days"));
  const readOnly = useAppSelector(tokenFormTarget.selectors.readOnly);
  return (
    <Field label={copy.tokens.form.expiryLabel}>
      {(field) => (
        <NativeSelect
          {...field}
          name="days"
          value={value}
          disabled={readOnly}
          onChange={(event) =>
            dispatch(
              tokenForm.actions.fieldChanged("days", event.currentTarget.value),
            )
          }
        >
          {EXPIRY_CHOICES.map((days) => (
            <option key={days} value={days}>
              {copy.tokens.form.days(days)}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
};

const CreateError: FC = () => {
  const error = useAppSelector(tokenFormTarget.selectors.submitError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

/** Makes a token for a program that will act as you, for a limited time and a limited purpose. */
export const TokenForm: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(tokenFormTarget.selectors.canSubmit);
  const saving = useAppSelector(tokenFormTarget.selectors.isSubmitting);
  return (
    <form
      noValidate
      aria-label={copy.tokens.form.label}
      onSubmit={(event) => {
        event.preventDefault();
        dispatch(tokenForm.actions.submit());
      }}
    >
      <Stack className="tokens-form">
        <Typography as="h2" variant="label">
          {copy.tokens.form.heading}
        </Typography>
        <Stack direction="row" className="tokens-fields">
          <NameField />
          <AccessField />
          <ExpiryField />
          <Button type="submit" loading={saving} disabled={!canSubmit}>
            {copy.tokens.form.submitButton}
          </Button>
        </Stack>
        <CreateError />
      </Stack>
    </form>
  );
};
