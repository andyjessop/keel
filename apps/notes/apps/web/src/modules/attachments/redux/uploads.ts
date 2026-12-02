import { appFailure, isOutcomeUncertain } from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import { ATTACHMENT_MAX_BYTES } from "@keel-notes/contracts/attachments";
import {
  createAsyncThunk,
  createListenerMiddleware,
  createSelector,
  createSlice,
  type Middleware,
  type PayloadAction,
  type ThunkAction,
  type UnknownAction,
} from "@reduxjs/toolkit";

import type { AppRootState } from "../../../store.ts";
import { signedOut } from "../../session/public.ts";
import { attachmentsApi } from "./catalogue.ts";

/**
 * Where one file's journey stands. Attaching is three requests (reserve, send
 * the bytes, finalise) and the first and last are commands with an identity
 * of their own. One choice of a file is one intent: its two command ids are
 * made when it is chosen, and kept for as long as a retry is a replay.
 *
 * - `hashing`, `reserving`, `uploading`, `finalising`: that step is running.
 * - `failed`: a step stopped, and `failure.at` says which. If its outcome is
 *   `uncertain` (no usable reply, or a 5xx) the server may already have done
 *   it, so "Try again" replays the same commands and carries on from that
 *   step. If it was a definite refusal, "Try again" is a new intent: new
 *   command ids, a fresh reservation.
 *
 * A finished upload leaves this state; the attachment is then in the note's
 * list. The `File` itself is not state (it can't be serialised), so it waits
 * in `pendingFiles` under the upload's id until the upload finishes, is
 * dismissed, or the person signs out.
 */
export type UploadPhase = "hashing" | "reserving" | "uploading" | "finalising";

export interface UploadFailure {
  /** The step that stopped. */
  at: UploadPhase;
  detail: string;
  requestId: string | null;
  /** True when the step may have happened on the server. */
  uncertain: boolean;
  /** False when trying again can't help: the file is too big, empty, or no longer held. */
  retryable: boolean;
}

export interface Upload {
  id: string;
  noteId: string;
  fileName: string;
  contentType: string;
  size: number;
  phase: UploadPhase | "failed";
  sha256: string | null;
  reserveCommandId: string;
  finaliseCommandId: string;
  attachmentId: string | null;
  uploadPath: string | null;
  /** The bytes reached the server and it checked them. A retry then goes straight to finalise. */
  uploaded: boolean;
  failure: UploadFailure | null;
}

export interface UploadsState {
  ids: string[];
  byId: Record<string, Upload>;
}

const initialState: UploadsState = { ids: [], byId: {} };

/** The files people chose, by upload id. Not state: a `File` can't be serialised. */
const pendingFiles = new Map<string, File>();

const FALLBACKS: Record<UploadPhase, string> = {
  hashing: "The file could not be read.",
  reserving: "The file could not be attached.",
  uploading: "The file could not be uploaded.",
  finalising: "The file could not be attached.",
};
const UNCERTAIN: Record<UploadPhase, string> = {
  hashing: FALLBACKS.hashing,
  reserving:
    "We couldn't confirm that the file was attached. Try again to finish it without attaching it twice.",
  uploading: "The upload was interrupted. Try again to send the file.",
  finalising:
    "We couldn't confirm that the file was attached. Try again to finish it without attaching it twice.",
};
const TOO_LARGE =
  "That file is larger than 10 MiB, the most an attachment can be.";
const EMPTY = "That file is empty.";
const FILE_GONE = "The file is no longer available. Choose it again.";

/** The SHA-256 of a file's bytes as 64 lowercase hex characters, from the browser's own crypto. */
async function sha256Of(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** A media type without parameters, which is all the server accepts. An unknown type is plain bytes. */
const mediaType = (type: string): string =>
  type.split(";")[0]?.trim().toLowerCase() || "application/octet-stream";

const slice = createSlice({
  name: "attachmentUploads",
  initialState,
  reducers: {
    chosen(state, action: PayloadAction<Upload>) {
      state.ids.push(action.payload.id);
      state.byId[action.payload.id] = action.payload;
    },
    stepStarted(
      state,
      action: PayloadAction<{ id: string; phase: UploadPhase }>,
    ) {
      const upload = state.byId[action.payload.id];
      if (upload) {
        upload.phase = action.payload.phase;
        upload.failure = null;
      }
    },
    hashed(state, action: PayloadAction<{ id: string; sha256: string }>) {
      const upload = state.byId[action.payload.id];
      if (upload) {
        upload.sha256 = action.payload.sha256;
      }
    },
    reserved(
      state,
      action: PayloadAction<{
        id: string;
        attachmentId: string;
        uploadPath: string;
      }>,
    ) {
      const upload = state.byId[action.payload.id];
      if (upload) {
        upload.attachmentId = action.payload.attachmentId;
        upload.uploadPath = action.payload.uploadPath;
      }
    },
    failed(
      state,
      action: PayloadAction<{ id: string; failure: UploadFailure }>,
    ) {
      const upload = state.byId[action.payload.id];
      if (upload) {
        upload.phase = "failed";
        upload.failure = action.payload.failure;
      }
    },
    sent(state, action: PayloadAction<string>) {
      const upload = state.byId[action.payload];
      if (upload) {
        upload.uploaded = true;
      }
    },
    /** A refusal is a definite answer: the next attempt is a new intent. */
    restarted(
      state,
      action: PayloadAction<{ id: string; commandIds: [string, string] }>,
    ) {
      const upload = state.byId[action.payload.id];
      if (upload) {
        upload.sha256 = null;
        upload.attachmentId = null;
        upload.uploadPath = null;
        upload.uploaded = false;
        upload.reserveCommandId = action.payload.commandIds[0];
        upload.finaliseCommandId = action.payload.commandIds[1];
      }
    },
    removed(state, action: PayloadAction<string>) {
      state.ids = state.ids.filter((id) => id !== action.payload);
      delete state.byId[action.payload];
    },
  },
  extraReducers: (builder) => {
    // Nothing the UI remembers about one person's files may outlive their session.
    builder.addCase(signedOut, () => {
      pendingFiles.clear();
      return initialState;
    });
  },
});

const {
  chosen,
  stepStarted,
  hashed,
  reserved,
  sent,
  failed,
  restarted,
  removed,
} = slice.actions;
export const attachmentUploadsReducer = slice.reducer;

type Thunk = { state: AppRootState };
type AppThunk<Result = void> = ThunkAction<
  Result,
  AppRootState,
  unknown,
  UnknownAction
>;

type Api = Parameters<
  Parameters<typeof createAsyncThunk<void, string, Thunk>>[1]
>[1];

/** Puts a step's failure in state, in words a person can read. Returns false so a step can `return fail(...)`. */
function fail(api: Api, id: string, phase: UploadPhase, error: unknown): false {
  const uncertain = isOutcomeUncertain(error);
  const failure = appFailure(error, FALLBACKS[phase]);
  api.dispatch(
    failed({
      id,
      failure: {
        at: phase,
        // The server's sentence for a refusal. When the outcome is uncertain a
        // sentence such as "The server could not complete the request." says
        // nothing about what to do, so the step's own guidance replaces it.
        detail: uncertain ? UNCERTAIN[phase] : failure.detail,
        requestId: failure.requestId,
        uncertain,
        retryable: true,
      },
    }),
  );
  return false;
}

const upload = (api: Api, id: string): Upload | undefined =>
  api.getState().attachmentUploads.byId[id];

async function hashStep(api: Api, id: string, file: File): Promise<boolean> {
  if (upload(api, id)?.sha256 !== null) {
    return true;
  }
  api.dispatch(stepStarted({ id, phase: "hashing" }));
  try {
    api.dispatch(hashed({ id, sha256: await sha256Of(file) }));
    return true;
  } catch (error) {
    return fail(api, id, "hashing", error);
  }
}

async function reserveStep(api: Api, id: string): Promise<boolean> {
  const current = upload(api, id);
  if (current === undefined || current.attachmentId !== null) {
    return current !== undefined;
  }
  api.dispatch(stepStarted({ id, phase: "reserving" }));
  try {
    const receipt = await api
      .dispatch(
        attachmentsApi.endpoints.reserveAttachment.initiate({
          noteId: current.noteId,
          commandId: current.reserveCommandId,
          fileName: current.fileName,
          contentType: current.contentType,
          size: current.size,
          sha256: current.sha256 ?? "",
        }),
      )
      .unwrap();
    api.dispatch(
      reserved({
        id,
        attachmentId: receipt.attachmentId,
        uploadPath: receipt.uploadPath,
      }),
    );
    return true;
  } catch (error) {
    return fail(api, id, "reserving", error);
  }
}

async function uploadStep(api: Api, id: string, file: File): Promise<boolean> {
  const current = upload(api, id);
  if (current?.uploadPath == null) {
    return false;
  }
  if (current.uploaded) {
    return true;
  }
  api.dispatch(stepStarted({ id, phase: "uploading" }));
  try {
    await api
      .dispatch(
        attachmentsApi.endpoints.uploadAttachmentBytes.initiate({
          uploadPath: current.uploadPath,
          file,
        }),
      )
      .unwrap();
    api.dispatch(sent(id));
    return true;
  } catch (error) {
    return fail(api, id, "uploading", error);
  }
}

async function finaliseStep(api: Api, id: string): Promise<boolean> {
  const current = upload(api, id);
  if (current?.attachmentId == null) {
    return false;
  }
  api.dispatch(stepStarted({ id, phase: "finalising" }));
  try {
    await api
      .dispatch(
        attachmentsApi.endpoints.finaliseAttachment.initiate({
          attachmentId: current.attachmentId,
          noteId: current.noteId,
          commandId: current.finaliseCommandId,
        }),
      )
      .unwrap();
    return true;
  } catch (error) {
    return fail(api, id, "finalising", error);
  }
}

/**
 * Runs the steps of one upload from where it stands. A step that is already
 * done (a hash, a reservation, the bytes) is skipped, so the same function
 * starts an upload and resumes one. It stops at the first step that fails,
 * which has put its failure in state.
 */
export const runUpload = createAsyncThunk<void, string, Thunk>(
  "attachmentUploads/run",
  async (id, api) => {
    if (upload(api, id) === undefined) {
      return;
    }
    const file = pendingFiles.get(id);
    if (file === undefined) {
      api.dispatch(
        failed({
          id,
          failure: {
            at: "hashing",
            detail: FILE_GONE,
            requestId: null,
            uncertain: false,
            retryable: false,
          },
        }),
      );
      return;
    }
    const done =
      (await hashStep(api, id, file)) &&
      (await reserveStep(api, id)) &&
      (await uploadStep(api, id, file)) &&
      (await finaliseStep(api, id));
    if (done) {
      pendingFiles.delete(id);
      api.dispatch(removed(id));
    }
  },
);

/**
 * The person chose a file for a note. A file that can never be attached (too
 * big, empty) is refused before anything is sent and shown as a failed row
 * that can only be dismissed; anything else starts at once. Each choice is a
 * new intent with its own command ids, even if it is the same file again.
 */
export const attachFile =
  (noteId: string, file: File): AppThunk<string> =>
  (dispatch) => {
    const id = newCommandId();
    pendingFiles.set(id, file);
    dispatch(
      chosen({
        id,
        noteId,
        fileName: file.name,
        contentType: mediaType(file.type),
        size: file.size,
        phase: "hashing",
        sha256: null,
        reserveCommandId: newCommandId(),
        finaliseCommandId: newCommandId(),
        attachmentId: null,
        uploadPath: null,
        uploaded: false,
        failure: null,
      }),
    );
    if (file.size > ATTACHMENT_MAX_BYTES || file.size === 0) {
      pendingFiles.delete(id);
      dispatch(
        failed({
          id,
          failure: {
            at: "hashing",
            detail: file.size === 0 ? EMPTY : TOO_LARGE,
            requestId: null,
            uncertain: false,
            retryable: false,
          },
        }),
      );
      return id;
    }
    void dispatch(runUpload(id));
    return id;
  };

/**
 * "Try again" on a failed upload. If the step's outcome was uncertain the
 * same intent resumes, with the same command ids and, if the server already
 * gave one, the same reservation. Otherwise it is a new intent.
 */
export const retryUpload =
  (id: string): AppThunk =>
  (dispatch, getState) => {
    const upload = getState().attachmentUploads.byId[id];
    // Only a failed upload can be retried, so a second press while it runs sends nothing.
    if (upload?.phase !== "failed" || !pendingFiles.has(id)) {
      return;
    }
    if (upload.failure?.uncertain !== true) {
      dispatch(restarted({ id, commandIds: [newCommandId(), newCommandId()] }));
    }
    dispatch(stepStarted({ id, phase: upload.failure?.at ?? "hashing" }));
    void dispatch(runUpload(id));
  };

/** Drops a failed upload and the file it was holding. */
export const dismissUpload =
  (id: string): AppThunk =>
  (dispatch) => {
    pendingFiles.delete(id);
    dispatch(removed(id));
  };

const NO_IDS: string[] = [];

/** The ids of the uploads in flight or failed for a note, oldest first. Memoised: it filters. */
export const selectUploadIds = createSelector(
  [
    (state: Pick<AppRootState, "attachmentUploads">) => state.attachmentUploads,
    (_state: unknown, noteId: string) => noteId,
  ],
  (uploads, noteId): string[] => {
    const ids = uploads.ids.filter((id) => uploads.byId[id]?.noteId === noteId);
    return ids.length === 0 ? NO_IDS : ids;
  },
);

export const selectUpload = (
  state: Pick<AppRootState, "attachmentUploads">,
  id: string,
): Upload | undefined => state.attachmentUploads.byId[id];

/**
 * What the attachments module does without being asked: when a note's list
 * arrives and holds the attachment an upload was reserving, that upload has
 * succeeded whatever its last answer said (a finalise whose reply was lost
 * committed anyway), so it leaves the list of files on their way, with the
 * file it was holding. Without this, a person would see the attachment listed
 * and, beside it, a failure offering to attach it again.
 */
export function createAttachmentsMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  listeners.startListening({
    matcher: attachmentsApi.endpoints.listAttachments.matchFulfilled,
    effect: (action, listenerApi) => {
      const uploads = (listenerApi.getState() as AppRootState)
        .attachmentUploads;
      for (const id of uploads.ids) {
        const upload = uploads.byId[id];
        if (
          upload?.noteId === action.meta.arg.originalArgs.noteId &&
          upload.attachmentId !== null &&
          action.payload.byId[upload.attachmentId] !== undefined
        ) {
          pendingFiles.delete(id);
          listenerApi.dispatch(removed(id));
        }
      }
    },
  });
  return listeners.middleware;
}
