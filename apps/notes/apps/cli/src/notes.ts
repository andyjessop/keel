import { randomUUID } from "node:crypto";

import {
  type CreateReceipt,
  createBody,
  createReceipt,
  type NotePage,
  notePage,
} from "@keel-notes/contracts/notes";
import { session } from "@keel-notes/contracts/session";

import { request, type Server } from "./api.ts";
import { CliError, printable, UnreachableError } from "./errors.ts";

export const listNotes = (
  server: Server,
  token: string,
  limit: number,
): Promise<NotePage> =>
  request(server, { path: `/api/notes?limit=${limit}`, token }, notePage);

/** The lines `notes list` prints. */
export function noteLines(page: NotePage): string[] {
  if (page.items.length === 0) {
    return ["You have no notes yet."];
  }
  const lines = page.items.map(
    (note) => `${note.updatedAt.slice(0, 10)}  ${printable(note.title)}`,
  );
  if (page.nextCursor !== null) {
    lines.push("There are more notes. Ask for more with --limit.");
  }
  return lines;
}

/**
 * Creates one note. Each run is one intent with one command id, so the server
 * can't make two notes from it. When the answer is lost the person is told to
 * look, because running the command again would be a new intent.
 */
export async function createNote(
  server: Server,
  token: string,
  input: { title: string; body: string },
): Promise<CreateReceipt> {
  const note = createBody.safeParse(input);
  if (!note.success) {
    const [issue] = note.error.issues;
    throw new CliError(
      `Check the ${String(issue?.path[0])}: ${issue?.message}`,
    );
  }
  const { csrfToken } = await request(
    server,
    { path: "/api/session", token },
    session,
  );
  try {
    return await request(
      server,
      {
        method: "POST",
        path: "/api/notes",
        token,
        headers: {
          "x-csrf-token": csrfToken,
          "idempotency-key": randomUUID(),
        },
        body: note.data,
      },
      createReceipt,
    );
  } catch (error) {
    if (error instanceof UnreachableError) {
      throw new CliError(
        `${error.message} The note may or may not have been created: check keel-notes notes list before trying again.`,
      );
    }
    throw error;
  }
}
