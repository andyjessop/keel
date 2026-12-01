import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Field } from "@keel/ds/field";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Textarea } from "@keel/ds/textarea";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { noteForm, noteFormTarget } from "../redux/editor.ts";

const TitleField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(noteFormTarget.selectors.value("title"));
  const error = useAppSelector(noteFormTarget.selectors.error("title"));
  const touched = useAppSelector(noteFormTarget.selectors.touched("title"));
  return (
    <TextField
      label="Title"
      name="title"
      value={value}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          noteForm.actions.fieldChanged("title", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(noteForm.actions.fieldBlurred("title"))}
    />
  );
};

const BodyField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(noteFormTarget.selectors.value("body"));
  return (
    <Field label="Note">
      {(field) => (
        <Textarea
          {...field}
          name="body"
          value={value}
          onChange={(event) =>
            dispatch(
              noteForm.actions.fieldChanged("body", event.currentTarget.value),
            )
          }
        />
      )}
    </Field>
  );
};

const SubmitError: FC = () => {
  const error = useAppSelector(noteFormTarget.selectors.submitError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

export const NoteEditor: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(noteFormTarget.selectors.canSubmit);
  return (
    <form
      className="notes-page"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        dispatch(noteForm.actions.submit());
      }}
    >
      <Stack className="notes-fields">
        <Typography as="h1" variant="heading">
          New note
        </Typography>
        <TitleField />
        <BodyField />
        <SubmitError />
        <Button type="submit" disabled={!canSubmit}>
          Save
        </Button>
      </Stack>
    </form>
  );
};
