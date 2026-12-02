import {
  NOTE_EVENT_SOURCE,
  type NoteEventType,
} from "@keel-notes/contracts/notes";
import { type SQL, sql } from "drizzle-orm";
import { eventOutbox } from "../events/public.ts";
import { notebooks } from "../notebooks/public.ts";
import { notes } from "./schema.ts";

export interface OutboxFields {
  /** The commit's event id, which becomes the CloudEvent id. */
  eventId: string;
  type: NoteEventType;
  /** Who made the change. Kept on the outbox row, never in the public event. */
  actorId: string;
  noteId: string;
  now: number;
}

/**
 * Writes the outbox row for a note change, built from the rows the same batch
 * has just written. It is the third guarded statement beside the receipt and
 * the notebook's revision bump, and it is guarded the same way: it selects
 * only `WHERE note.last_event_id` is this attempt's event id. A write that
 * matched nothing leaves no such note, so nothing is inserted; a refusal runs
 * the batch without effect; a replay never runs the batch. The outbox
 * therefore gets exactly one row for each change that commits.
 *
 * It must come after `bumpNotebook`: the event carries the notebook's revision
 * as that statement left it, which is this commit's own, because D1 runs a
 * batch as one transaction.
 *
 * The public event is assembled here, in SQL, from columns that are safe to
 * publish (notebook id, revision, title). The contract validates it when the
 * dispatcher and the consumer read it, so a mistake here fails there.
 */
export function outboxForNote(fields: OutboxFields): SQL {
  const time = new Date(fields.now).toISOString();
  return sql`
    INSERT INTO ${eventOutbox}
      (event_id, type, notebook_id, subject, revision, actor_id, payload,
       occurred_at, status, attempts, next_attempt_at, created_at)
    SELECT ${fields.eventId}, ${fields.type}, ${notebooks.id}, ${notes.id}, ${notebooks.revision}, ${fields.actorId},
           json_object(
             'specversion', '1.0',
             'id', ${fields.eventId},
             'source', ${NOTE_EVENT_SOURCE},
             'type', ${fields.type},
             'subject', ${notes.id},
             'time', ${time},
             'datacontenttype', 'application/json',
             'data', json_object(
               'notebookId', ${notebooks.id},
               'notebookRevision', ${notebooks.revision},
               'title', ${notes.title})),
           ${fields.now}, 'pending', 0, ${fields.now}, ${fields.now}
    FROM ${notes} JOIN ${notebooks} ON ${notebooks.id} = ${notes.notebookId}
    WHERE ${notes.id} = ${fields.noteId} AND ${notes.lastEventId} = ${fields.eventId}`;
}
