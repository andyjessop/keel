import { NOTE_EVENT_SOURCE } from "@keel-notes/contracts/notes";
import { type SQL, sql } from "drizzle-orm";

import { eventOutbox } from "../events/public.ts";
import { attachments } from "./schema.ts";

export interface OutboxFields {
  /** The commit's event id, which becomes the CloudEvent id. */
  eventId: string;
  /** Who made the change. Kept on the outbox row, never in the public event. */
  actorId: string;
  attachmentId: string;
  now: number;
}

/**
 * Writes the outbox row for an attachment becoming ready, from the rows the
 * same batch has just written. It is guarded like the note's version: it
 * selects only `WHERE attachment.last_event_id` is this attempt's event id,
 * so a write that matched nothing, a refusal and a replay leave no row, and
 * it runs after the notebook's revision bump so the event carries the revision
 * this commit produced.
 *
 * The public event is the CloudEvent exactly as it will be published. Its data
 * is what every member of the notebook may read: the notebook id and revision,
 * the note's title, and the attachment's id, name and size. Not the hash, not
 * the content type, not who uploaded it (that is `actor_id` on the row).
 */
export function outboxForAttachment(fields: OutboxFields): SQL {
  const time = new Date(fields.now).toISOString();
  const type = "dev.keel.notes.attachment.added.v1";
  return sql`
    INSERT INTO ${eventOutbox}
      (event_id, type, notebook_id, subject, revision, actor_id, payload,
       occurred_at, status, attempts, next_attempt_at, created_at)
    SELECT ${fields.eventId}, ${type}, notebook.id, note.id, notebook.revision, ${fields.actorId},
           json_object(
             'specversion', '1.0',
             'id', ${fields.eventId},
             'source', ${NOTE_EVENT_SOURCE},
             'type', ${type},
             'subject', note.id,
             'time', ${time},
             'datacontenttype', 'application/json',
             'data', json_object(
               'notebookId', notebook.id,
               'notebookRevision', notebook.revision,
               'title', note.title,
               'attachmentId', ${attachments.id},
               'fileName', ${attachments.fileName},
               'size', ${attachments.size})),
           ${fields.now}, 'pending', 0, ${fields.now}, ${fields.now}
    FROM ${attachments}
      JOIN note ON note.id = ${attachments.noteId}
      JOIN notebook ON notebook.id = note.notebook_id
    WHERE ${attachments.id} = ${fields.attachmentId} AND ${attachments.lastEventId} = ${fields.eventId}`;
}
