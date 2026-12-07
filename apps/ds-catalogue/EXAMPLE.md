You can read this file one section at a time: each section is one kind of screen or behaviour.

# The design-system catalogue

Every control in `@keel/ds` with examples, and a service-desk screen that uses them together. Run it from the repository root and look before you choose a control:

```sh
npm run dev -w @keel/ds-catalogue
```

The catalogue is at `/` and the service desk at `/pilot/`. What you copy into an app is markup from these examples plus the `ds` package ([packages/EXAMPLE.md](../../packages/EXAMPLE.md#ds)); the catalogue itself is not something an app ships. Paths below are inside this folder. The examples import only `@keel/ds`, React and each other, so nothing needs renaming.

Tests here run in real browsers. Install them once with `npx playwright install chromium firefox webkit`.

## Controls and form fields

Buttons, inputs, selects, date and time pickers, file input, tags and the rest.

- **Files:** `src/catalogue.tsx`.
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/catalogue.spec.ts tests/component-states.spec.ts`

## Layout, navigation and overlays

App bar, drawer, tabs, breadcrumbs, dialog, popover, menu, tooltip and toasts.

- **Files:** `src/patterns.tsx`.
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/overlays.spec.ts tests/feedback.spec.ts`

## Tables, reports and charts

`DataTable`, filtering, file export, line and bar charts and sparklines.

- **Files:** `src/report-screen.tsx`, `src/report-examples.tsx`, `src/dashboard-examples.tsx`, and the chart and table examples in `src/patterns.tsx`.
- **Depends on:** `uplot` for the charts.
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/report-workflow.spec.ts tests/report-controls.spec.ts tests/dashboard-controls.spec.ts`

## Compositions

Larger pieces: account menu, filter toolbar, stat cards, settings sections, selection toolbar, remote search picker.

- **Files:** `src/composition-examples.tsx`.
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/composition-workflows.spec.ts tests/service-desk-compositions.spec.ts`

## A whole screen with loading, failure and retry

The service desk: a filtered, sorted, paged queue with a detail drawer, bulk actions and settings, whose data comes from a small local server.

- **Files:** `src/pilot/` for the screen (`workflow.ts` holds the states and their transitions, `service-desk.tsx` renders them), `server/` for the stand-in data. The stand-in server is a Vite plugin using Node's SQLite and is not a pattern for a Worker: for real data use [Notes](../notes/EXAMPLE.md#http-api).
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/service-desk.spec.ts`

## Themes

The default theme and Tide, light and dark, and overriding tokens for one area.

- **Files:** `src/main.tsx` and `src/pilot/main.tsx` show how a theme is chosen; `src/pilot/pilot.css` shows app styles on top of it.
- **Test:** `npm run test -w @keel/ds-catalogue -- tests/visual-controls.spec.ts tests/accessibility.spec.ts`
