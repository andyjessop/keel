import { appFailure } from "@keel/core/errors";
import {
  type MemberList,
  type MembershipReceipt,
  memberList,
  membershipReceipt,
  type NotebookList,
  type NotebookSummary,
  notebookList,
} from "@keel-notes/contracts/notebooks";
import { createSelector } from "@reduxjs/toolkit";
import { api } from "../../../api.ts";
import { copy } from "../../../copy.ts";
import type { AppRouterState } from "../../../router.ts";

/** The notebooks I belong to, in the server's order (my personal one first), shaped for lookups by id. */
export interface Notebooks {
  ids: string[];
  byId: Record<string, NotebookSummary>;
}

export const notebooksApi = api.injectEndpoints({
  endpoints: (build) => ({
    listNotebooks: build.query<Notebooks, void>({
      query: () => ({ path: "/api/notebooks", schema: notebookList }),
      transformResponse: (list: NotebookList): Notebooks => ({
        ids: list.items.map((item) => item.id),
        byId: Object.fromEntries(list.items.map((item) => [item.id, item])),
      }),
    }),
    listMembers: build.query<MemberList, { notebookId: string }>({
      query: ({ notebookId }) => ({
        path: `/api/notebooks/${encodeURIComponent(notebookId)}/members`,
        schema: memberList,
      }),
      serializeQueryArgs: ({ endpointName, queryArgs }) =>
        `${endpointName}:${queryArgs.notebookId}`,
      providesTags: (_result, _error, { notebookId }) => [
        { type: "Members", id: notebookId },
      ],
    }),
    addMember: build.mutation<
      MembershipReceipt,
      {
        notebookId: string;
        email: string;
        expectedRevision: number;
        commandId: string;
      }
    >({
      query: ({ notebookId, commandId, ...body }) => ({
        path: `/api/notebooks/${encodeURIComponent(notebookId)}/members`,
        method: "POST",
        body,
        commandId,
        schema: membershipReceipt,
      }),
      invalidatesTags: (_result, _error, { notebookId }) => [
        { type: "Members", id: notebookId },
      ],
    }),
    removeMember: build.mutation<
      MembershipReceipt,
      {
        notebookId: string;
        userId: string;
        expectedRevision: number;
        commandId: string;
      }
    >({
      query: ({ notebookId, userId, expectedRevision, commandId }) => ({
        path: `/api/notebooks/${encodeURIComponent(notebookId)}/members/${encodeURIComponent(userId)}/remove`,
        method: "POST",
        body: { expectedRevision },
        commandId,
        schema: membershipReceipt,
      }),
      invalidatesTags: (_result, _error, { notebookId }) => [
        { type: "Members", id: notebookId },
      ],
    }),
  }),
});

/** The part of the state these selectors read: the route and the API cache. */
type NotebooksState = Parameters<
  ReturnType<typeof notebooksApi.endpoints.listNotebooks.select>
>[0] & { router: AppRouterState };

const selectNotebooks = notebooksApi.endpoints.listNotebooks.select();

/**
 * The notebook the URL names, or undefined for the person's own. The URL is
 * the one place the choice lives: nothing copies it into a slice.
 */
export const selectSelectedNotebookId = (
  state: Pick<NotebooksState, "router">,
): string | undefined => {
  const current = state.router.current;
  return current?.name === "notes" ||
    current?.name === "notes.detail" ||
    current?.name === "newNote"
    ? current.query.notebook
    : undefined;
};

/**
 * The notebook's real id: the one in the URL, or my personal notebook once the
 * notebook list has said which that is. Undefined until then.
 */
export const selectResolvedNotebookId = (
  state: NotebooksState,
): string | undefined => {
  const chosen = selectSelectedNotebookId(state);
  if (chosen !== undefined) {
    return chosen;
  }
  const list = selectNotebooks(state).data;
  return list?.ids.find((id) => list.byId[id]?.personal === true);
};

/**
 * The id of my personal notebook, once the notebook list has said which it is.
 * It asks for the list, which is shared with whatever already asked for it, so
 * a caller that needs the id before anything has loaded it waits for the same
 * request. Undefined if the list can't be loaded: a failed list proves nothing.
 */
export async function loadPersonalNotebookId(
  dispatch: (action: never) => unknown,
): Promise<string | undefined> {
  const loaded = (await dispatch(
    notebooksApi.endpoints.listNotebooks.initiate(undefined, {
      subscribe: false,
    }) as never,
  )) as { data?: Notebooks };
  const list = loaded.data;
  return list?.ids.find((id) => list.byId[id]?.personal === true);
}

/** One entry of the switcher. `value` is empty for my personal notebook, so it never appears in the URL. */
export interface NotebookChoice {
  value: string;
  label: string;
}

const NO_CHOICES: NotebookChoice[] = [];

export const selectNotebookChoices = createSelector(
  [(state: NotebooksState) => selectNotebooks(state).data],
  (list): NotebookChoice[] =>
    list === undefined
      ? NO_CHOICES
      : list.ids.flatMap((id) => {
          const item = list.byId[id];
          if (item === undefined) {
            return [];
          }
          return [
            {
              value: item.personal ? "" : item.id,
              label:
                item.role === "member"
                  ? copy.notebooks.switcher.sharedWithYou(item.name)
                  : item.name,
            },
          ];
        }),
);

export const selectSelectedChoice = (state: NotebooksState): string => {
  const chosen = selectSelectedNotebookId(state);
  const list = selectNotebooks(state).data;
  return chosen !== undefined && list?.byId[chosen]?.personal !== true
    ? chosen
    : "";
};

/** My role in the notebook that is open, once the notebook list has loaded. */
export const selectSelectedRole = (
  state: NotebooksState,
): "owner" | "member" | null => {
  const id = selectResolvedNotebookId(state);
  return id === undefined
    ? null
    : (selectNotebooks(state).data?.byId[id]?.role ?? null);
};

/** What to tell the user when the notebooks could not be loaded. */
export const selectNotebooksLoadError = (
  state: NotebooksState,
): string | null => {
  const result = selectNotebooks(state);
  return result.data === undefined && result.isError
    ? appFailure(result.error, copy.notebooks.load.failed).detail
    : null;
};

type MembersCache = Parameters<
  ReturnType<typeof notebooksApi.endpoints.listMembers.select>
>[0];
const memberSelectors = new Map<
  string,
  ReturnType<typeof notebooksApi.endpoints.listMembers.select>
>();

/** The member list of the notebook that is open, from its own lookup. */
function selectMembers(state: NotebooksState & MembersCache) {
  const id = selectResolvedNotebookId(state);
  if (id === undefined) {
    return undefined;
  }
  let selector = memberSelectors.get(id);
  if (selector === undefined) {
    selector = notebooksApi.endpoints.listMembers.select({ notebookId: id });
    memberSelectors.set(id, selector);
  }
  return selector(state);
}

const NO_IDS: string[] = [];

export const selectMemberIds = createSelector(
  [(state: NotebooksState) => selectMembers(state)?.data],
  (members): string[] => members?.members.map((item) => item.userId) ?? NO_IDS,
);

export const selectMemberName = (
  state: NotebooksState,
  userId: string,
): string =>
  selectMembers(state)?.data?.members.find((item) => item.userId === userId)
    ?.name ?? "";

export const selectMemberRole = (
  state: NotebooksState,
  userId: string,
): "owner" | "member" | null =>
  selectMembers(state)?.data?.members.find((item) => item.userId === userId)
    ?.role ?? null;

/** The members revision the open list shows, which a share or remove command names. */
export const selectMembersRevision = (state: NotebooksState): number | null =>
  selectMembers(state)?.data?.membersRevision ?? null;

export type MembersStatus = "loading" | "ready" | "failed";

export const selectMembersStatus = (state: NotebooksState): MembersStatus => {
  const result = selectMembers(state);
  if (result?.data !== undefined) {
    return "ready";
  }
  return result?.isError ? "failed" : "loading";
};

/** Only an owner manages who belongs. Any member sees who does. */
export const selectCanManageMembers = (state: NotebooksState): boolean =>
  selectSelectedRole(state) === "owner";
