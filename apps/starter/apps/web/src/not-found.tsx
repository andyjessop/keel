import { Empty } from "@keel/ds/empty";
import type { FC } from "react";

export const NotFoundPage: FC = () => (
  <Empty
    title="This page could not be found"
    description="Check the address and try again."
  />
);
