import { Alert } from "@keel/ds/alert";
import { Button } from "@keel/ds/button";
import { Empty } from "@keel/ds/empty";
import { IconButton } from "@keel/ds/icon-button";
import { Stack } from "@keel/ds/stack";
import { TextField } from "@keel/ds/text-field";
import { Typography } from "@keel/ds/typography";
import { type FC, memo } from "react";

import { copy } from "../../../copy.ts";
import { useAppDispatch, useAppSelector } from "../../../hooks.ts";
import {
  selectCanManageMembers,
  selectMemberIds,
  selectMemberName,
  selectMembersStatus,
  selectSelectedRole,
} from "../redux/catalogue.ts";
import {
  removeErrorDismissed,
  removeMember,
  selectCanRemoveMember,
  selectCanRetryShare,
  selectIsRemoving,
  selectRemoveError,
  selectUncertainRemoveId,
  shareForm,
  shareFormTarget,
} from "../redux/sharing.ts";

/** One person in the notebook. It receives only their id and selects what it shows. */
const MemberRow: FC<{ userId: string }> = memo(function memberRow({ userId }) {
  const dispatch = useAppDispatch();
  const name = useAppSelector((state) => selectMemberName(state, userId));
  const canRemove = useAppSelector((state) =>
    selectCanRemoveMember(state, userId),
  );
  const removing = useAppSelector((state) => selectIsRemoving(state, userId));
  return (
    <li className="notebooks-member">
      <span>{name}</span>
      {canRemove ? (
        <IconButton
          variant="outline"
          tone="danger"
          aria-label={copy.notebooks.remove.label(name)}
          disabled={removing}
          onClick={() => void dispatch(removeMember(userId))}
        >
          <span aria-hidden="true">×</span>
        </IconButton>
      ) : null}
    </li>
  );
});

const RemoveError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectRemoveError);
  const retryId = useAppSelector(selectUncertainRemoveId);
  if (error === null) {
    return null;
  }
  return (
    <Alert
      tone="danger"
      role="alert"
      action={
        <>
          {retryId === null ? null : (
            <Button
              variant="ghost"
              onClick={() => void dispatch(removeMember(retryId))}
            >
              {copy.notebooks.remove.retryButton}
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => dispatch(removeErrorDismissed())}
          >
            {copy.notebooks.remove.dismissButton}
          </Button>
        </>
      }
    >
      {error}
    </Alert>
  );
};

const Members: FC = () => {
  const ids = useAppSelector(selectMemberIds);
  const status = useAppSelector(selectMembersStatus);
  if (status === "loading") {
    return <Empty role="status" title={copy.notebooks.members.loading} />;
  }
  if (status === "failed") {
    return <Empty role="alert" title={copy.notebooks.members.failedTitle} />;
  }
  return (
    <ul className="notebooks-members">
      {ids.map((userId) => (
        <MemberRow key={userId} userId={userId} />
      ))}
    </ul>
  );
};

const EmailField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(shareFormTarget.selectors.value("email"));
  const error = useAppSelector(shareFormTarget.selectors.error("email"));
  const touched = useAppSelector(shareFormTarget.selectors.touched("email"));
  const readOnly = useAppSelector(shareFormTarget.selectors.readOnly);
  return (
    <TextField
      label={copy.notebooks.share.emailLabel}
      name="email"
      type="email"
      autoComplete="off"
      value={value}
      readOnly={readOnly}
      error={touched && error ? <span role="alert">{error}</span> : undefined}
      onChange={(event) =>
        dispatch(
          shareForm.actions.fieldChanged("email", event.currentTarget.value),
        )
      }
      onBlur={() => dispatch(shareForm.actions.fieldBlurred("email"))}
    />
  );
};

const ShareError: FC = () => {
  const dispatch = useAppDispatch();
  const error = useAppSelector(shareFormTarget.selectors.submitError);
  const canRetry = useAppSelector(selectCanRetryShare);
  return error ? (
    <Alert
      tone="danger"
      role="alert"
      action={
        canRetry ? (
          <Button
            variant="ghost"
            onClick={() => dispatch(shareForm.actions.submit())}
          >
            {copy.notebooks.share.retryButton}
          </Button>
        ) : undefined
      }
    >
      {error}
    </Alert>
  ) : null;
};

const ShareForm: FC = () => {
  const dispatch = useAppDispatch();
  const canSubmit = useAppSelector(shareFormTarget.selectors.canSubmit);
  const saving = useAppSelector(shareFormTarget.selectors.isSubmitting);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        dispatch(shareForm.actions.submit());
      }}
    >
      <Stack direction="row" className="notebooks-share-fields">
        <EmailField />
        <Button type="submit" loading={saving} disabled={!canSubmit}>
          {copy.notebooks.share.submitButton}
        </Button>
      </Stack>
      <ShareError />
    </form>
  );
};

/**
 * Who belongs to the open notebook. An owner can share it by email and remove
 * members; any other member sees the list and nothing to press.
 */
export const SharePanel: FC = () => {
  const role = useAppSelector(selectSelectedRole);
  const canManage = useAppSelector(selectCanManageMembers);
  if (role === null) {
    return null;
  }
  return (
    <Stack
      className="notebooks-share"
      aria-label={copy.notebooks.members.label}
      role="region"
    >
      <Typography as="h2" variant="label">
        {copy.notebooks.members.heading}
      </Typography>
      <RemoveError />
      <Members />
      {canManage ? <ShareForm /> : null}
    </Stack>
  );
};
