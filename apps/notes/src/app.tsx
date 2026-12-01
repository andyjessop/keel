import { RouteView } from "@keel/core/react";
import type { FailureReason } from "@keel/core/resolve";
import { Empty } from "@keel/ds/empty";
import "@keel/ds/styles.css";
import "@keel/ds/themes/default.css";
import type { FC } from "react";

import { pages } from "./pages.ts";
import { resolver } from "./requirements.ts";
import { router } from "./router.ts";

const titles: Record<FailureReason, string> = {
  "not-found": "Not found",
  forbidden: "No access",
  unavailable: "Unavailable",
  error: "Something went wrong",
};

const FailedPanel: FC<{ reason: FailureReason; message: string }> = ({
  reason,
  message,
}) => (
  <Empty
    role="alert"
    title={titles[reason]}
    description={message}
    action={<a href={router.href("notes")}>Your notes</a>}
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
