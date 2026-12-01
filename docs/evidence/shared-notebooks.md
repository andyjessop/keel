# Evidence: share a notebook, then remove the member

Observation of the HTTP half of notebook sharing, run on 1 December 2026 against the working tree on `keel/shared-notes` (built on `2bb25d6`). Everything ran locally; nothing was deployed. There was no live connection yet, so this proves what the next request sees, not what an open socket sees; [live-notebooks.md](live-notebooks.md) covers the socket.

## Environment

- `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0` with a fresh `--persist-to` directory and its own `WRANGLER_REGISTRY_PATH`, after `wrangler d1 migrations apply DB --local` applied `0000_init.sql` and `0001_shared_notebooks.sql` to empty D1.
- Two Playwright (Chromium) browser contexts, one per person, each signing up through the real sign-up page. Run twice from the same script: once against the Vite dev server proxying to the Worker (so `keel.state()` and `keel.actions()` could be read), once against the built client served by the Worker at one origin (no devtools in a production build).
- Real: workerd, local D1, Better Auth sessions, Hono routes, the Notes web client. Nothing mocked.

## Observations

| Actor | Action | Observed |
| --- | --- | --- |
| Owner | Create "Shared shopping list" in their own notebook; open the share panel | Panel lists only the owner, with no Remove button |
| Owner | Share with `nobody@example.test` | "No account uses that email address." (404 `not_a_user`) |
| Owner | Share with the member's email typed in upper case | Member appears with a button named "Remove Mel"; field cleared; no email shown anywhere in the panel |
| Member | Reload | A Notebook switcher appears: "Mel's notes", "Olive's notes (shared with you)" |
| Member | Choose the shared notebook | URL gains `?notebook=personal-…`; sees "Shared shopping list"; member list shows Olive and Mel with no Remove button and no email field |
| Member | New note "From Mel" | Saved into the shared notebook; detail URL keeps `?notebook=` |
| Owner | Reload | Sees both notes |
| Owner | Press "Remove Mel" | Mel leaves the list |
| Member | Press "Archive From Mel" (their next action) | 404 on the archive; the app checks `GET /api/notebooks`, finds the notebook gone, returns to `/notes`, and announces "You no longer have access to that notebook. You're back in your own notes." The switcher is gone and their own notebook says "No notes yet" |
| Member | Read `keel.state().api.queries` | Before: `listNotes:`, `listNotes:personal-…`, `getNote:…`. After: `listNotes:` only. `notebookAccess/lost` is in `keel.actions()` |
| Member | Open the old shared URL | Lands on `/notes` with the same message |
| Owner | Reload | Still sees both notes |

D1 afterwards: the owner's notebook has `revision` 4 (two notes, one share, one removal; the replayed share added nothing) and `members_revision` 2.

## Supporting evidence

- Worker integration tests on real local D1 (`apps/notes/apps/worker/src/shared-notebooks.integration.test.ts`): sharing, a member's reads and writes, `forbidden` for a member who tries to manage, concealed `not_found` for strangers, removal followed by 404 on list, note read, create and replayed commands, the owner can't be removed, revision rises once per committed change and not on refusals or replays, and a competing writer between the check and the batch leaves no receipt. Mutating the receipt guard made seven of them fail.
- Client store tests in Node (`apps/notes/apps/web/src/shared-notebooks.store.test.ts`), including clearing the cache when access is lost.
- `npm run check` at the repository root.

## Not observed

- A deployed environment. The live (WebSocket) half, a removed member's open connection, is in [live-notebooks.md](live-notebooks.md).
- Firefox and WebKit.
