import type { RouteName } from "@keel/router";
import type { ComponentType } from "react";

import {
  NewNotePage,
  NoteDetailPage,
  NotesPage,
} from "./modules/notes/react.tsx";
import { SignInPage } from "./modules/session/react.tsx";
import { NotFoundPage } from "./not-found.tsx";
import type { AppRoutes } from "./router.ts";

export const pages = {
  signIn: SignInPage,
  notes: NotesPage,
  "notes.detail": NoteDetailPage,
  newNote: NewNotePage,
  notFound: NotFoundPage,
} satisfies Record<RouteName<AppRoutes>, ComponentType>;
