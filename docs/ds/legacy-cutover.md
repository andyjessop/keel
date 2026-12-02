# Retiring `@keel/design-system`

This records what the old package `packages/design-system` (`@keel/design-system`) offered, who used it, and what replaced each use when it was deleted. It was deleted in the commit that adds this file. Its history, including the 55-family documentation kit in `docs/component-kit` and the audit in `packages/design-system/docs/baseline-react-audit.md`, stays available with `git show 07f694d:<path>`.

Paths in this record are as they were at the cutover commit. Several have moved since (for example the skills and the Notes and starter app layout), so read them as history, not as current locations.

## What the old package exported compared with `@keel/ds`

The old package had 128 export-map entries: a root barrel (`.`), `./advanced` and `./extra` barrels, per-widget `./react/*` entries, the stylesheets, and 55 pairs of `./behaviours/<family>` controllers and `./elements/<family>` custom elements. `@keel/ds` has 141 entries and no barrel. Every control has its own subpath, and a name that the old barrels exported is imported from the module that defines it.

I compared the exported names of each old entry that has a React or CSS counterpart with the names reachable through the new export map.

- **Same names, new subpath.** Everything the root barrel exported is available except three names (below). Examples are `Button` from `@keel/ds/button`, `TextField` from `@keel/ds/text-field`, `Table` from `@keel/ds/table`, `Empty` from `@keel/ds/empty`, `DataTable` from `@keel/ds/data-table`, `TreeItem` from `@keel/ds/tree-item`, `Drawer` from `@keel/ds/drawer`, `BarChart` from `@keel/ds/bar-chart` and `Sparkline` from `@keel/ds/sparkline`.
- **Stylesheets.** `styles.css`, `theme.css`, `components.css`, `themes/default.css` and `themes/macchiato.css` keep their paths. `themes/tide.css` and `native.css` are new.
- **Dropped.** `StatCards` and `StatCardProps` (use `StatGroup` and `StatCard`, `@keel/ds/stat-group` and `@keel/ds/stat-card`), the `ValueRequest` type from the old combobox entry, the `UPlotLib`, `AlignedData` and `UPlotOptions` type re-exports from the old `./react/uplot` entry (import those types from `uplot`), and the `./react/button` and `./react/toast` entries, whose names are now in `@keel/ds/button`, `@keel/ds/toast-store` and `@keel/ds/toast-viewport`.
- **No replacement, deliberately.** The 55 `behaviours/*` controllers and `elements/*` custom elements, and the `attach` function style that went with them. The new package has React components and native CSS for the controls it ships, and no custom elements. A control that the old families covered and the new package does not (for example colour pickers, calendars, a virtualised grid or the `token-field` family) does not exist yet. A consumer that needs one adds it through `.agents/skills/keel-ds-contribute/SKILL.md`.

## Consumers found

I searched every tracked file, including `.agents/skills`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/`, workflow and ignore files, for `@keel/design-system`, `packages/design-system`, `behaviours/` and `elements/`, and then for the bare words `design-system` and `component-kit`.

| Consumer | What it used | Replacement |
| --- | --- | --- |
| `apps/notes/package.json`, `apps/starter/package.json` | The dependency. | `@keel/ds`. |
| `apps/notes/src/app.tsx`, `apps/starter/src/app.tsx` | `Empty` and `@keel/design-system/styles.css`. | `Empty` from `@keel/ds/empty`, `@keel/ds/styles.css` and `@keel/ds/themes/default.css`. |
| `apps/notes/src/not-found.tsx`, `apps/starter/src/not-found.tsx` | `Empty`. | `@keel/ds/empty`. |
| `apps/notes/src/modules/session/react.tsx` | `Alert`, `Button`, `Stack`, `TextField`, `Typography`. | The same components from their own subpaths. |
| `apps/notes/src/modules/notes/react/{note-editor,note-list,note-row,note-detail}.tsx` | `Alert`, `Button`, `Empty`, `Stack`, `Table`, `TextField`, `Typography`, and a native `<textarea>`. | The same components from their own subpaths. The archive button became an `IconButton`, and the note body became a `Field` with a `Textarea`. |
| `.agents/skills/keel/packages.md` | The package row and a paragraph on the 55 families. | `@keel/ds` row and subpath paragraph. |
| `.agents/skills/keel-styling/{SKILL,tokens-and-layers,themes}.md` | Token and theme paths in the old package, and a section on styling the families. | `keel:packages/ds/src/css/` paths, the three named themes, and a section on styling interactive widgets. |
| `.agents/skills/keel-tables/SKILL.md` | `Table`, `DataTable` from `/extra`, and the table controller. | `@keel/ds/table`, `@keel/ds/table-frame`, `@keel/ds/data-table`, `IconButton`. The table controller has no replacement. |
| `.agents/skills/keel-components/{SKILL,placement}.md` | README and contract paths, and the families paragraph. | `keel:packages/ds` paths and a paragraph on how a control relates to the store. |
| `.agents/skills/keel-framework-change/SKILL.md` | The package name in its table. | `@keel/ds` and the three design-system skills. |
| `README.md` | The package row and its 55-family description. | `@keel/ds` and `apps/ds-catalogue` rows. |
| `.github/workflows/check.yml`, `.gitignore` | The old package's browser test results and build paths. | The catalogue's test results and screenshots. |
| `package-lock.json` | The workspace entry and its two `@internationalized` dependencies. | Regenerated. Nothing in `@keel/ds` or the apps imports `@internationalized`. |
| `docs/component-kit` | Documents the old package's 55 families. No file outside `docs/component-kit` and `packages/design-system` refers to it. | No consumer. Deleted with the package. |
| Any source under `packages/*` other than the old package, `apps/*` source, `scripts/`, or the lint rules | Nothing. | No consumer. |

The lint package, the store harness and the other framework packages never imported the design system, so nothing else needed a replacement. No consumer needed a behaviour that `@keel/ds` lacks, apart from the dropped names listed above, which no consumer used.
