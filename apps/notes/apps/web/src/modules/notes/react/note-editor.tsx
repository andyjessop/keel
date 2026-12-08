import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Field } from "@keel/ds/field";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Textarea } from "@keel/ds/textarea";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import {
  noteForm,
  noteFormTarget,
  selectCanRetrySave,
  selectIsSaving,
} from "../redux/editor.ts";

const TitleField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(noteFormTarget.selectors.value("title"));
  const error = useAppSelector(noteFormTarget.selectors.error("title"));
  const touched = useAppSelector(noteFormTarget.selectors.touched("title"));
  const readOnly = useAppSelector(noteFormTarget.selectors.readOnly);
  return (
    <TextField
      label={copy.notes.editor.titleLabel}
      name="title"
      value={value}
      readOnly={readOnly}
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
  const error = useAppSelector(noteFormTarget.selectors.error("body"));
  const readOnly = useAppSelector(noteFormTarget.selectors.readOnly);
  return (
    <Field
      label={copy.notes.editor.bodyLabel}
      error={error ? <span role="alert">{error}</span> : undefined}
    >
      {(field) => (
        <Textarea
          {...field}
          name="body"
          value={value}
          readOnly={readOnly}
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

/**
 * What went wrong with the save, beside the draft, which is kept. When the
 * outcome is unknown the alert also offers "Retry save", which sends the same
 * save again under the same identity.
 */
const SubmitError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(noteFormTarget.selectors.submitError);
  const canRetry = useAppSelector(selectCanRetrySave);
  return error ? (
    <Alert
      tone="danger"
      role="alert"
      action={
        canRetry ? (
          <Button
            variant="ghost"
            onClick={() => dispatch(noteForm.actions.submit())}
          >
            {copy.notes.editor.retryButton}
          </Button>
        ) : undefined
      }
    >
      {error}
    </Alert>
  ) : null;
};

export const NoteEditor: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(noteFormTarget.selectors.canSubmit);
  const saving = useAppSelector(selectIsSaving);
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
          {copy.notes.editor.heading}
        </Typography>
        <TitleField />
        <BodyField />
        <SubmitError />
        <Button type="submit" loading={saving} disabled={!canSubmit}>
          {copy.notes.editor.saveButton}
        </Button>
      </Stack>
    </form>
  );
};
