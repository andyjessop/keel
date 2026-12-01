# Queries

## A query with a schema

```ts
// src/modules/skills/redux.ts
import { z } from "zod";
import { api } from "../../api.ts";

const skillSchema = z.object({ id: z.string(), name: z.string(), updatedAt: z.string() });
const skillListSchema = z.object({ items: z.array(skillSchema) });
export type Skill = z.infer<typeof skillSchema>;

export const skillsApi = api.enhanceEndpoints({ addTagTypes: ["Skill"] }).injectEndpoints({
  endpoints: (build) => ({
    listSkills: build.query<{ ids: string[]; byId: Record<string, Skill> }, void>({
      query: () => ({ path: "/api/skills", schema: skillListSchema }),
      transformResponse: (body: z.infer<typeof skillListSchema>) => ({
        ids: body.items.map((skill) => skill.id),
        byId: Object.fromEntries(body.items.map((skill) => [skill.id, skill])),
      }),
      providesTags: (result) => [
        { type: "Skill", id: "LIST" },
        ...(result?.ids ?? []).map((id) => ({ type: "Skill" as const, id })),
      ],
    }),
    getSkill: build.query<Skill, { id: string }>({
      query: ({ id }) => ({ path: `/api/skills/${encodeURIComponent(id)}`, schema: skillSchema }),
      providesTags: (_result, _error, { id }) => [{ type: "Skill", id }],
    }),
  }),
});
```

The request is a `KeelRequest`: `path`, `schema`, and optionally `method`, `params` (the query string; `undefined` values are left out), `body` (sent as JSON) and `csrf: false`. Its definition is in `keel:packages/core/src/http.ts`. Encode path segments with `encodeURIComponent`. The session module in `keel:apps/notes/apps/web/src/modules/session/redux.ts` has a real query and mutation.

## Shape lists for lookups

Turn a list response into `{ ids, byId }` in `transformResponse`. A list component then selects `ids`, and each row selects its own entry by id (`../keel-components/store-access.md`). Without it, every row has to search an array, and changing one item gives the whole array a new reference.

## Who starts a query

- **A route requirement**, when the route needs the data before its page shows. This is the usual case (`../keel-requirements/helpers.md`).
- **The generated hook**, such as `useGetSkillQuery`, when a component shows data the route didn't wait for and handles its own loading state. Call it in the component that renders the data, not in a parent that passes it down.
- **A thunk**, with `dispatch(endpoint.initiate(arg))`, when a workflow needs the data partway through.

## Selecting the data

Make the endpoint's selector once, at module level, then look up a field:

```ts
const selectSkillList = skillsApi.endpoints.listSkills.select();
const EMPTY_IDS: string[] = [];
export const selectSkillIds = (state: SkillsState) => selectSkillList(state).data?.ids ?? EMPTY_IDS;
```

Return a shared constant, never a new `[]`, so the selector doesn't allocate (`../keel-state/selectors.md`).

## Cache lifetime

Keel keeps RTK Query's default `keepUnusedDataFor`, so data survives briefly after its last subscriber leaves, and moving between pages that share data doesn't refetch it.
