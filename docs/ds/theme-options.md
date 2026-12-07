# A second visual direction for Keel

> **Historical record.** This page records the design exploration that led to Tide. Folio, Signal, Blueprint and Iris were never shipped, and Folio is only a proposal. What ships is defined by the package source and the stylesheet imports: the catalogue entry selects the default theme, the Service Desk entry selects Tide, and Macchiato is opt-in. Treat the options, screenshots and adoption steps below as history, not as instructions.

**Decision.** Tide (option 2) is the Service Desk theme. The catalogue uses the default. The options and Folio proposal below record the original comparison. See the [package instructions](../../packages/ds/README.md) to adopt Tide in another app.

I’d choose **1. Folio** for the Service Desk. The cream canvas and forest-green actions give it a recognisable palette. The serif headings and large figures make the summary read like a report, while the sans-serif labels keep the filters and queue easy to scan. The same hierarchy holds in dark mode, with pale green actions on a charcoal-green surface.

[Light comparison](theme-options/light-comparison.png) · [Dark comparison](theme-options/dark-comparison.png) · [Folio at phone width](theme-options/folio-mobile.png)

| Option | What to look at on the Service Desk | Full-size screenshots |
| --- | --- | --- |
| Current default | White panels, blue actions and Outfit headings give a baseline for comparison. | [Light](theme-options/default-light.png) · [Dark](theme-options/default-dark.png) |
| 1. Folio | Fine rules and serif figures give each queue total a clear place on the page. The fields use a simpler sans serif. | [Light](theme-options/folio-light.png) · [Dark](theme-options/folio-dark.png) |
| 2. Tide | A sea-glass canvas, teal actions and rounded panels suit an app that wants a softer look while keeping the familiar dashboard hierarchy. | [Light](theme-options/tide-light.png) · [Dark](theme-options/tide-dark.png) |
| 3. Signal | Yellow actions, heavy headings and offset shadows are conspicuous. In a long queue, all those outlines compete for attention. | [Light](theme-options/signal-light.png) · [Dark](theme-options/signal-dark.png) |
| 4. Blueprint | Cobalt rules, a drawing grid and monospace figures suit a technical console. The grid is most visible in the space around the filters. | [Light](theme-options/blueprint-light.png) · [Dark](theme-options/blueprint-dark.png) |
| 5. Iris | Plum actions and pill-shaped controls stand apart from the lilac canvas. This gives actions a rounder silhouette than the panels around them. | [Light](theme-options/iris-light.png) · [Dark](theme-options/iris-dark.png) |

## How an app would adopt Folio

Keel already has two independent choices. The document’s `data-app-theme` selects a named visual theme. Within that document, `data-ui-theme` selects light, dark or automatic colours, and `data-ui-density` controls spacing. The existing Macchiato stylesheet demonstrates the named-theme pattern. Both the catalogue and the Service Desk currently import the default stylesheet. The catalogue explicitly selects the default on its document root. The pilot relies on the baseline and sets light or dark on its own wrapper.

Use the Service Desk as the first consumer. It has a separate HTML and JavaScript entry, so it can opt in while the catalogue continues to show the default. Folio is the example name below. Ship only the chosen option.

### 1. Load a named theme in one app

Add `packages/ds/src/css/themes/folio.css` and expose it as `./themes/folio.css` in the package’s existing `exports` map. Keep it a separate CSS entry. The common `@keel/ds/styles.css` already brings in the baseline tokens and component styles.

In `apps/ds-catalogue/src/pilot/main.tsx`, use the following imports in place of its current stylesheet imports.

```tsx
import '@keel/ds/styles.css';
import '@keel/ds/themes/folio.css';
import './pilot.css';
```

Select the pack in `apps/ds-catalogue/pilot/index.html`, so the choice is present at first paint.

```html
<html lang="en-GB" data-app-theme="folio">
```

Start the pack in the existing `themes` layer. Set independent inputs such as the canvas, surface, text, border and accent colour pairs on `:root[data-app-theme='folio']`. The component styles already use those values through semantic properties such as `--ui-panel-background` and `--ui-accent-solid`. Put overrides of derived properties such as `--ui-panel-radius`, `--ui-control-radius` and `--ui-focus-colour` on the root **and** its nested boundaries. Keel recalculates those properties when it enters a scheme, density or explicit scope, including the pilot’s outer wrapper.

```css
@layer themes {
    :root[data-app-theme='folio'] {
        --ui-canvas-light: #f4eedf;
        --ui-canvas-dark: #1e241f;
        --ui-surface-light: #fffbf1;
        --ui-surface-dark: #2a3029;
        --ui-accent-light: #285441;
        --ui-accent-dark: #afd4af;
        --ui-on-accent-light: #fff;
        --ui-on-accent-dark: #1a3022;
    }

    :where(:root[data-app-theme='folio'],
           :root[data-app-theme='folio'] :is([data-ui-scope], [data-ui-theme], [data-ui-density])) {
        --ui-control-radius: 2px;
        --ui-panel-radius: 3px;
    }
}
```

This excerpt shows the scope and the first few values. Complete the selected palette from the approved preview, including focus, hover, selection, raised surfaces and chart colours. Open both built entries directly. The pilot’s Apply filters button should be forest green, the catalogue’s default example should still be blue, and the catalogue entry’s CSS dependencies should omit Folio. Removing the pilot’s root attribute should restore the baseline even with the Folio stylesheet loaded.

### 2. Make the real pilot match the approved picture

The pilot sets Outfit directly on its headings and statistic values. A palette-only import would turn the buttons green and leave those figures in Outfit. Add a public, optional `--ui-heading-font` hook for heading typography, with the current font as each consumer’s fallback. Set it to `Georgia, serif` in Folio. In `src/pilot/pilot.css`, let the headings and large numbers read that hook, with Outfit as their fallback. Apply the theme’s lighter display weight there as well. Use the existing surface token for the header wash. Keep the queue layout, breakpoints and font loading with the app.

Capture the pilot with the same seeded cases and viewport as the approved screenshot. Compare the title, totals, buttons, input borders and panel corners. At 390 px, check that the filter fields stack, the figures remain readable and horizontal scrolling is confined to the table. If another option wins, carry its visual differences through this same slice. For example, Blueprint’s grid belongs on the app canvas, while its palette belongs in the pack.

### 3. Finish the queue workflow in both schemes

Use the pilot’s existing dark-mode button and density setting. Apply a filter, select a case, open its detail drawer, and return focus to the queue. Check selected rows, overdue badges, chart lines, focus outlines and disabled actions in each scheme. In the catalogue or a test fixture, render a nested dark scope inside a light Folio document and exercise automatic scheme selection with both operating-system preferences. Verify that focus indicators and readable text survive forced colours, and measure text and control contrast in the normal schemes. Add focused browser coverage for the pack selection and nested scope behaviour, then build both entries and repeat the two-app check.

The app can choose its theme at build time with an import and an HTML attribute. A runtime brand picker or a persisted user preference would be a separate product decision.

## Preview evidence

The comparison uses local Chromium screenshots of the actual Service Desk at 1220 × 940, after the pilot’s local SQLite-backed fixture API returned 168 matching cases. Each pair uses the same components, records and viewport. The pilot’s dark-mode button selected the dark scheme. Folio was also rendered at 390 × 844, where document width matched the viewport. The preview applied CSS in the browser, including the proposed pilot typography changes. The package export, app adoption and workflow checks above are proposed implementation work. The screenshots are kept in `docs/ds/theme-options/`; the render script was not kept.
