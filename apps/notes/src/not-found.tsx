import { Empty } from "@keel/design-system";
import type { FC } from "react";

import { router } from "./router.ts";

export const NotFoundPage: FC = () => (
  <Empty
    title="This page could not be found"
    description="Check the address, or go back to your notes."
    action={<a href={router.href("notes")}>Your notes</a>}
  />
);
