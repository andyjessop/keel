import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppDispatch, useAppSelector } from "../../hooks.ts";
import { router } from "../../router.ts";
import { selectUserName } from "../session/public.ts";
import {
  decideDevice,
  deviceForm,
  deviceFormTarget,
  selectCheckedCode,
  selectDecision,
  selectDecisionError,
  selectDeviceStatus,
  selectSendingDecision,
} from "./redux.ts";

const CodeField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(deviceFormTarget.selectors.value("userCode"));
  const error = useAppSelector(deviceFormTarget.selectors.error("userCode"));
  return (
    <TextField
      label="Code"
      name="userCode"
      autoComplete="off"
      spellCheck={false}
      value={value}
      error={error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          deviceForm.actions.fieldChanged(
            "userCode",
            event.currentTarget.value,
          ),
        )
      }
    />
  );
};

const CheckError: FC = () => {
  const error = useAppSelector(deviceFormTarget.selectors.submitError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

const EnterCode: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(deviceFormTarget.selectors.canSubmit);
  const checking = useAppSelector(deviceFormTarget.selectors.isSubmitting);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        dispatch(deviceForm.actions.submit());
      }}
    >
      <Stack className="device-step">
        <Typography as="p">
          Enter the code your terminal is showing, to sign that command line in
          to your account.
        </Typography>
        <CodeField />
        <CheckError />
        <Button type="submit" loading={checking} disabled={!canSubmit}>
          Check code
        </Button>
      </Stack>
    </form>
  );
};

const DecisionError: FC = () => {
  const error = useAppSelector(selectDecisionError);
  return error ? (
    <Alert tone="danger" role="alert">
      {error}
    </Alert>
  ) : null;
};

const Confirm: FC = () => {
  const dispatch = useAppDispatch();
  const code = useAppSelector(selectCheckedCode);
  const name = useAppSelector(selectUserName);
  const sending = useAppSelector(selectSendingDecision);
  return (
    <Stack className="device-step">
      <Typography as="p" className="device-code">
        {code}
      </Typography>
      <Alert tone="warning">
        Approve only if you started this sign-in yourself and your terminal
        shows the same code. The command line will be able to do anything you
        can do, as {name}, until it signs out.
      </Alert>
      <DecisionError />
      <Stack direction="row" className="device-actions">
        <Button
          loading={sending === "approve"}
          disabled={sending !== null}
          onClick={() => dispatch(decideDevice("approve"))}
        >
          Approve
        </Button>
        <Button
          variant="outline"
          loading={sending === "deny"}
          disabled={sending !== null}
          onClick={() => dispatch(decideDevice("deny"))}
        >
          Deny
        </Button>
      </Stack>
    </Stack>
  );
};

const Done: FC = () => {
  const decision = useAppSelector(selectDecision);
  return (
    <Stack className="device-step">
      <Alert tone={decision === "approve" ? "success" : "info"} role="status">
        {decision === "approve"
          ? "Command line approved. Return to your terminal."
          : "Sign-in refused. The command line gets no access."}
      </Alert>
      <a href={router.href("notes")}>Your notes</a>
    </Stack>
  );
};

const steps = { entering: EnterCode, confirming: Confirm, done: Done };

export const DevicePage: FC = () => {
  const status = useAppSelector(selectDeviceStatus);
  const Step = steps[status];
  return (
    <Stack className="device-page">
      <Typography as="h1" variant="heading">
        Connect a command line
      </Typography>
      <Step />
    </Stack>
  );
};
