import type { RouteName } from "@keel/router";
import type { ComponentType } from "react";

import { DevicePage } from "./modules/device/react.tsx";
import {
  NewNotePage,
  NoteDetailPage,
  NotesPage,
} from "./modules/notes/react.tsx";
import { SignInPage, SignUpPage } from "./modules/session/react.tsx";
import { AccessTokensPage } from "./modules/tokens/react.tsx";
import { NotFoundPage } from "./not-found.tsx";
import type { AppRoutes } from "./router.ts";

export const pages = {
  signIn: SignInPage,
  signUp: SignUpPage,
  notes: NotesPage,
  "notes.detail": NoteDetailPage,
  newNote: NewNotePage,
  accessTokens: AccessTokensPage,
  device: DevicePage,
  notFound: NotFoundPage,
} satisfies Record<RouteName<AppRoutes>, ComponentType>;
