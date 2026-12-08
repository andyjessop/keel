import { appFailure } from "@keel/core/errors";
import {
  type Attachment,
  type AttachmentList,
  attachmentList,
  type FinaliseReceipt,
  finaliseReceipt,
  type ReserveReceipt,
  reserveReceipt,
  type Uploaded,
  uploaded,
} from "@keel-notes/contracts/attachments";
import { api } from "../../../api.ts";
import { copy } from "../../../copy.ts";

/** The cache key of one note's attachments. Written once so the code that clears an entry uses it too. */
export const attachmentsKey = (noteId: string): string =>
  `listAttachments:${noteId}`;

/** A note's attachments, shaped for lookups by id. */
export interface AttachmentsOfNote {
  ids: string[];
  byId: Record<string, Attachment>;
}

function toLookup(list: AttachmentList): AttachmentsOfNote {
  return {
    ids: list.items.map((item) => item.id),
    byId: Object.fromEntries(list.items.map((item) => [item.id, item])),
  };
}

export const attachmentsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listAttachments: build.query<AttachmentsOfNote, { noteId: string }>({
      query: ({ noteId }) => ({
        path: `/api/notes/${encodeURIComponent(noteId)}/attachments`,
        schema: attachmentList,
      }),
      transformResponse: (list: AttachmentList): AttachmentsOfNote =>
        toLookup(list),
      serializeQueryArgs: ({ queryArgs }) => attachmentsKey(queryArgs.noteId),
      providesTags: (_result, _error, { noteId }) => [
        { type: "Attachments", id: noteId },
      ],
    }),
    /** Step one of an upload: claim room for the bytes. A replay of the same `commandId` returns the same reservation. */
    reserveAttachment: build.mutation<
      ReserveReceipt,
      {
        noteId: string;
        commandId: string;
        fileName: string;
        contentType: string;
        size: number;
        sha256: string;
      }
    >({
      query: ({ noteId, commandId, ...body }) => ({
        path: `/api/notes/${encodeURIComponent(noteId)}/attachments`,
        method: "POST",
        body,
        commandId,
        schema: reserveReceipt,
      }),
    }),
    /**
     * Step two: the bytes themselves, to the path the reservation named.
     * Sending them again is harmless, so a retry needs no command identity.
     */
    uploadAttachmentBytes: build.mutation<
      Uploaded,
      { uploadPath: string; file: Blob }
    >({
      query: ({ uploadPath, file }) => ({
        path: uploadPath,
        method: "PUT",
        bytes: file,
        schema: uploaded,
      }),
    }),
    /** Step three: make it ready. A replay of the same `commandId` returns the same receipt. */
    finaliseAttachment: build.mutation<
      FinaliseReceipt,
      { attachmentId: string; noteId: string; commandId: string }
    >({
      query: ({ attachmentId, commandId }) => ({
        path: `/api/attachments/${encodeURIComponent(attachmentId)}/finalise`,
        method: "POST",
        commandId,
        schema: finaliseReceipt,
      }),
      invalidatesTags: (_result, _error, { noteId }) => [
        { type: "Attachments", id: noteId },
      ],
    }),
  }),
});

type ListState = Parameters<
  ReturnType<typeof attachmentsApi.endpoints.listAttachments.select>
>[0];

const selectors = new Map<
  string,
  ReturnType<typeof attachmentsApi.endpoints.listAttachments.select>
>();

function selectList(state: ListState, noteId: string) {
  let selector = selectors.get(noteId);
  if (selector === undefined) {
    selector = attachmentsApi.endpoints.listAttachments.select({ noteId });
    selectors.set(noteId, selector);
  }
  return selector(state);
}

const NO_IDS: string[] = [];

/** The ids of a note's ready attachments, oldest first, as the server listed them. */
export const selectAttachmentIds = (
  state: ListState,
  noteId: string,
): string[] => selectList(state, noteId).data?.ids ?? NO_IDS;

export const selectAttachment = (
  state: ListState,
  noteId: string,
  id: string,
): Attachment | undefined => selectList(state, noteId).data?.byId[id];

export type AttachmentsStatus = "loading" | "ready" | "failed";

/** Attachments already loaded stay `ready` if a later refresh fails. */
export const selectAttachmentsStatus = (
  state: ListState,
  noteId: string,
): AttachmentsStatus => {
  const result = selectList(state, noteId);
  if (result.data !== undefined) {
    return "ready";
  }
  return result.isError ? "failed" : "loading";
};

/** What to tell the user when the list could not be loaded. */
export const selectAttachmentsLoadError = (
  state: ListState,
  noteId: string,
): string | null => {
  const result = selectList(state, noteId);
  return result.data === undefined && result.isError
    ? appFailure(result.error, copy.attachments.section.loadFailed).detail
    : null;
};

/**
 * Another member attached a file to this note (the live connection said so),
 * so any list of its attachments that is on screen is out of date. The
 * server's own answer replaces it.
 */
export const attachmentsChanged = (noteId: string) =>
  api.util.invalidateTags([{ type: "Attachments", id: noteId }]);
