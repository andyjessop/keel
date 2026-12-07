import { Stack } from "@keel/ds/stack";
import { Typography } from "@keel/ds/typography";
import type { FC } from "react";

import { useAppSelector } from "../../hooks.ts";
import {
  SignOutButton,
  SignOutError,
  selectUserName,
} from "../session/public.ts";

/**
 * The first screen a signed-in person sees. It exists so the generated app has
 * somewhere to go after sign-in; replace it with the app's own first screen.
 */
export const HomePage: FC = () => {
  const name = useAppSelector(selectUserName);
  return (
    <Stack>
      <Typography as="h1" variant="heading">
        {name ? `Welcome, ${name}` : "Welcome"}
      </Typography>
      <SignOutButton />
      <SignOutError />
    </Stack>
  );
};
