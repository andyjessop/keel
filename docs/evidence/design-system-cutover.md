# Evidence: the design-system cutover

Milestone 1 observations, made on 1 December 2026 on `keel/replace-design-system` at `fb8acc5`, before the backend work. Everything ran locally against Vite dev servers; Notes still used its in-memory fixture at the time.

## Environment

- The catalogue (`apps/ds-catalogue`) on a Vite dev server, opened in the Claude desktop in-app browser (Chromium).
- The Notes web client on its own Vite dev server with the then-current fixture sign-in.

## Observations

| Entry | Action | Observed |
| --- | --- | --- |
| Catalogue build | Build both HTML entries and read the CSS each one loads | The catalogue's CSS contained the default pack and no Tide; the pilot's CSS contained Tide (checked from the build output by the implementing agent) |
| Catalogue, bookmarked component | Open `/#drawer` directly and reload | The Drawer page rendered ("Drawer · Keel Design System") |
| Catalogue, keyboard | Focus "Open drawer", press Enter, then Escape | The drawer opened with focus inside it; Escape closed it and focus returned to the same trigger |
| Service Desk pilot | Open `/pilot/` | `<html data-app-theme="tide">` set in the static HTML, so the pack applies before first paint |
| Service Desk pilot, phone width | 375 × 812 viewport, reload | Document width 375 px, no element overflowing the viewport |
| Notes (fixture) | Sign in with the keyboard, create a note, reload its detail page, archive it from the list | Body shown after reload; the row left the list; the only console error was the expected 401 from the session check before sign-in |

## Not observed

- Light and dark schemes, and a nested density boundary, in the catalogue or the pilot.
- A full keyboard walk of the catalogue beyond the drawer.
- The pilot's server workflows by hand (they are covered by the 36 Service Desk Playwright checks in Chromium, Firefox and WebKit).
