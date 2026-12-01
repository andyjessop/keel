import {
  type PublicNoteEvent,
  publicNoteEvent,
} from "@keel-notes/contracts/notes";
import { expect } from "vitest";

import { createApp } from "../app.ts";
import type { Bindings } from "../env.ts";
import { TestBrowser } from "./browser.ts";
import type { TestDatabase } from "./database.ts";

export interface OutboxRow {
  event_id: string;
  type: string;
  notebook_id: string;
  subject: string;
  revision: number;
  actor_id: string;
  payload: string;
  status: string;
  attempts: number;
  next_attempt_at: number;
  claimed_until: number | null;
  last_error: string | null;
}

export const eventOf = (row: OutboxRow): PublicNoteEvent =>
  publicNoteEvent.parse(JSON.parse(row.payload));

export const key = (): string => crypto.randomUUID();

export interface Person {
  http: TestBrowser;
  id: string;
  email: string;
  name: string;
  notebookId: string;
}

interface Receipt {
  noteId: string;
  revision: number;
  eventId: string;
  commandId: string;
}

export interface World {
  /** The environment the people's requests run with. */
  env: Bindings;
  person(name: string): Promise<Person>;
  create(who: Person, title: string, notebookId?: string): Promise<Receipt>;
  rename(
    who: Person,
    noteId: string,
    revision: number,
    title: string,
  ): Promise<{ revision: number; eventId: string }>;
  archive(
    who: Person,
    noteId: string,
    revision: number,
  ): Promise<{ revision: number; eventId: string }>;
  share(owner: Person, member: Person): Promise<void>;
  outbox(notebookId: string): Promise<OutboxRow[]>;
  count(sql: string, ...params: (string | number)[]): Promise<number>;
}

/**
 * People who use the Worker's HTTP app in Node against a real D1, with the
 * after-commit dispatch switched off so that a test decides when an outbox
 * row is sent. Each world has its own database, so tests in one never see
 * another's rows.
 */
export function createWorld(database: TestDatabase): World {
  const env: Bindings = {
    ...database.env,
    FAULT_SKIP_AFTER_COMMIT_DISPATCH: "1",
  };
  let counter = 0;

  async function person(name: string): Promise<Person> {
    const http = new TestBrowser(createApp(), env);
    const email = `${name}${++counter}@example.test`;
    const reply = await http.signUp(name, email);
    expect(reply.status).toBe(201);
    const id = (reply.body as { user: { id: string } }).user.id;
    return { http, id, email, name, notebookId: `personal-${id}` };
  }

  async function create(
    who: Person,
    title: string,
    notebookId = who.notebookId,
  ): Promise<Receipt> {
    const reply = await who.http.post(`/api/notebooks/${notebookId}/notes`, {
      json: { title, body: "a private body" },
      key: key(),
    });
    expect(reply.status).toBe(201);
    return reply.body as Receipt;
  }

  async function rename(
    who: Person,
    noteId: string,
    revision: number,
    title: string,
  ): Promise<{ revision: number; eventId: string }> {
    const reply = await who.http.post(`/api/notes/${noteId}/rename`, {
      json: { expectedRevision: revision, title },
      key: key(),
    });
    expect(reply.status).toBe(200);
    return reply.body as { revision: number; eventId: string };
  }

  async function archive(
    who: Person,
    noteId: string,
    revision: number,
  ): Promise<{ revision: number; eventId: string }> {
    const reply = await who.http.post(`/api/notes/${noteId}/archive`, {
      json: { expectedRevision: revision },
      key: key(),
    });
    expect(reply.status).toBe(200);
    return reply.body as { revision: number; eventId: string };
  }

  async function share(owner: Person, member: Person): Promise<void> {
    const members = await owner.http.get(
      `/api/notebooks/${owner.notebookId}/members`,
    );
    const reply = await owner.http.post(
      `/api/notebooks/${owner.notebookId}/members`,
      {
        json: {
          email: member.email,
          expectedRevision: (members.body as { membersRevision: number })
            .membersRevision,
        },
        key: key(),
      },
    );
    expect(reply.status).toBe(200);
  }

  async function outbox(notebookId: string): Promise<OutboxRow[]> {
    const { results } = await database.env.DB.prepare(
      "SELECT * FROM event_outbox WHERE notebook_id = ? ORDER BY revision",
    )
      .bind(notebookId)
      .all<OutboxRow>();
    return results;
  }

  async function count(
    sql: string,
    ...params: (string | number)[]
  ): Promise<number> {
    const row = await database.env.DB.prepare(sql)
      .bind(...params)
      .first<{ n: number }>();
    return row?.n ?? 0;
  }

  return { env, person, create, rename, archive, share, outbox, count };
}
