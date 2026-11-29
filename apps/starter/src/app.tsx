import { RouteView } from "@keel/core/react";
import type { FailureReason } from "@keel/core/resolve";
import { Empty } from "@keel/design-system";
import "@keel/design-system/styles.css";
import type { FC } from "react";

import { pages } from "./pages.ts";
import { resolver } from "./requirements.ts";

const titles: Record<FailureReason, string> = {
  "not-found": "Not found",
  forbidden: "No access",
  unavailable: "Unavailable",
  error: "Something went wrong",
};

const FailedPanel: FC<{ reason: FailureReason; message: string }> = ({
  reason,
  message,
}) => <Empty title={titles[reason]} description={message} />;

export const App: FC = () => (
  <RouteView
    resolver={resolver}
    pages={pages}
    pending={<Empty title="Loading" />}
    failed={FailedPanel}
  />
);
