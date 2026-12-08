import { Field } from "@keel/ds/field";
import { NativeSelect } from "@keel/ds/native-select";
import type { FC } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import { router } from "../../../router.ts";
import {
  selectNotebookChoices,
  selectSelectedChoice,
} from "../redux/catalogue.ts";

/**
 * Chooses which of my notebooks the list shows. The choice lives in the URL,
 * so the switcher only dispatches a change to the route's query. My own
 * notebook is the empty choice: it is the default and leaves the URL clean.
 */
export const NotebookSwitcher: FC = () => {
  const dispatch = useAppDispatch();
  const choices = useAppSelector(selectNotebookChoices);
  const selected = useAppSelector(selectSelectedChoice);
  if (choices.length < 2) {
    return null;
  }
  return (
    <Field label={copy.notebooks.switcher.label}>
      {(field) => (
        <NativeSelect
          {...field}
          value={selected}
          onChange={(event) =>
            dispatch(
              router.patchQuery("notes", {
                notebook: event.currentTarget.value || undefined,
              }),
            )
          }
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
};
