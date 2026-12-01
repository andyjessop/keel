import type { FC } from "react";

import { NoteDetail } from "./react/note-detail.tsx";
import { NoteEditor } from "./react/note-editor.tsx";
import { NoteList } from "./react/note-list.tsx";

export const NotesPage: FC = NoteList;
export const NoteDetailPage: FC = NoteDetail;
export const NewNotePage: FC = NoteEditor;
