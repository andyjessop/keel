# Keel design-system catalogue

The catalogue renders every control in `@keel/ds` with its examples, and the Service Desk pilot (`/pilot/`) uses the same controls against a local SQLite fixture. It is a private workspace app. The package it shows is `packages/ds`.

```sh
npm run dev -w @keel/ds-catalogue      # catalogue at /, pilot at /pilot/
npm run build -w @keel/ds-catalogue    # both HTML entries in one Vite build
npm run test:components -w @keel/ds-catalogue   # package specs and the state-conflict audit, Chromium
npm run test:audit -w @keel/ds-catalogue        # the same audit in Chromium, Firefox and WebKit
npm test -w @keel/ds-catalogue                  # Playwright workflows
```

Use Node 22.12 or later with built-in SQLite for the pilot. Install the browsers once with `npx playwright install chromium firefox webkit`. The Playwright web server listens on `127.0.0.1:5186` unless `KEEL_PLAYWRIGHT_PORT` names another port. When that variable is set the runner starts its own server instead of reusing one that is already listening.

The catalogue entry selects the default theme and does not load Tide. The pilot entry selects Tide. Edit the package to change the previews; the examples and navigation are in `src/`. See `docs/ds/contributing.md` for the contributor procedure.
