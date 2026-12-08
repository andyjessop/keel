import { RouteView } from "@keel/core/react";
import type { FailureReason } from "@keel/core/resolve";
import { Empty } from "@keel/ds/empty";
import "@keel/ds/styles.css";
import "@keel/ds/themes/default.css";
import type { FC } from "react";

import { copy } from "./copy.ts";
import { pages } from "./pages.ts";
import { resolver } from "./requirements.ts";

const titles: Record<FailureReason, string> = copy.app.failure;

const FailedPanel: FC<{ reason: FailureReason; message: string }> = ({
  reason,
  message,
}) => <Empty role="alert" title={titles[reason]} description={message} />;

export const App: FC = () => (
  <RouteView
    resolver={resolver}
    pages={pages}
    pending={<Empty role="status" title={copy.app.loading} />}
    failed={FailedPanel}
  />
);
