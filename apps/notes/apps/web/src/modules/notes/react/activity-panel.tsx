import { Empty } from "@keel/ds/empty";
import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import { type FC, memo } from "react";

import { useAppSelector } from "../../../hooks.ts";
import {
  selectActivityError,
  selectActivityIds,
  selectActivityItem,
  selectActivityStatus,
} from "../redux/activity.ts";

const VERBS = {
  created: "created",
  renamed: "renamed",
  archived: "archived",
  attached: "attached a file to",
} as const;

const when = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** One line of activity. It receives only the event's id and selects what it shows. */
const ActivityRow: FC<{ eventId: string }> = memo(function activityRow({
  eventId,
}) {
  const item = useAppSelector((state) => selectActivityItem(state, eventId));
  if (item === undefined) {
    return null;
  }
  return (
    <li className="notes-activity-line">
      <span>
        {item.actor.name} {VERBS[item.kind]} “{item.title}”
      </span>
      <time className="notes-updated" dateTime={item.occurredAt}>
        {when.format(new Date(item.occurredAt))}
      </time>
    </li>
  );
});

const Lines: FC = () => {
  const ids = useAppSelector(selectActivityIds);
  const status = useAppSelector(selectActivityStatus);
  const error = useAppSelector(selectActivityError);
  if (status === "loading") {
    return <Empty role="status" title="Loading activity" />;
  }
  if (status === "failed") {
    return (
      <Empty
        role="alert"
        title="The activity could not be loaded"
        description={error ?? undefined}
      />
    );
  }
  if (ids.length === 0) {
    return (
      <Typography variant="caption" className="notes-updated">
        Nothing has happened in this notebook since activity began.
      </Typography>
    );
  }
  return (
    <ul className="notes-activity">
      {ids.map((id) => (
        <ActivityRow key={id} eventId={id} />
      ))}
    </ul>
  );
};

/**
 * What members have done to this notebook's notes, newest first: "Mel renamed
 * 'Shopping'". The lines are recorded by the queue consumer for each public
 * event, so a line appears a moment after the page's live revision moves.
 */
export const ActivityPanel: FC = () => (
  <Stack className="notes-activity-panel" aria-label="Activity" role="region">
    <Typography as="h2" variant="label">
      Activity
    </Typography>
    <Lines />
  </Stack>
);
