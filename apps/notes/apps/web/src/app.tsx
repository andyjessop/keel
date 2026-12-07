import { RouteView } from "@keel/core/react";
import type { FailureReason } from "@keel/core/resolve";
import { Empty } from "@keel/ds/empty";
import "@keel/ds/styles.css";
import "@keel/ds/themes/default.css";
// Each module's styles are loaded here, the one place that is only ever bundled
// for a browser, so the modules themselves import cleanly in Node.
import "./modules/attachments/attachments.css";
import "./modules/device/device.css";
import "./modules/notebooks/notebooks.css";
import "./modules/notes/notes.css";
import "./modules/session/session.css";
import "./modules/tokens/tokens.css";
import { Button } from "@keel/ds/button";
import type { FC } from "react";

import { api } from "./api.ts";
import { useAppDispatch } from "./hooks.ts";
import { pages } from "./pages.ts";
import { resolver } from "./requirements.ts";
import { router } from "./router.ts";

const titles: Record<FailureReason, string> = {
  "not-found": "Not found",
  forbidden: "No access",
  unavailable: "Unavailable",
  error: "Something went wrong",
};

/**
 * "Try again" restarts what the route needs. It is offered when the failure
 * says nothing about the thing itself, so it may pass: something went wrong,
 * or the service is unavailable. A missing note or no access won't change.
 */
const RetryAction: FC = () => {
  const dispatch = useAppDispatch();
  return (
    <Button
      variant="outline"
      onClick={() => dispatch(api.util.resetApiState())}
    >
      Try again
    </Button>
  );
};

const FailedPanel: FC<{ reason: FailureReason; message: string }> = ({
  reason,
  message,
}) => (
  <Empty
    role="alert"
    title={titles[reason]}
    description={message}
    action={
      reason === "error" || reason === "unavailable" ? (
        <>
          <RetryAction /> <a href={router.href("notes")}>Your notes</a>
        </>
      ) : (
        <a href={router.href("notes")}>Your notes</a>
      )
    }
  />
);

export const App: FC = () => (
  <RouteView
    resolver={resolver}
    pages={pages}
    pending={<Empty role="status" title="Loading" />}
    failed={FailedPanel}
  />
);
