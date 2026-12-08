import { Empty } from "@keel/ds/empty";
import type { FC } from "react";

import { copy } from "./copy.ts";

export const NotFoundPage: FC = () => (
  <Empty title={copy.notFound.title} description={copy.notFound.description} />
);
