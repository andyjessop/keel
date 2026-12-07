# Service desk pilot

[Open the local pilot](http://127.0.0.1:5188/pilot/)

An operations analyst can search for one or more teams, narrow the cases by status and period, sort by SLA deadline, inspect a case and resolve a batch spanning several pages. The queue, metrics, daily intake chart and team workload all use the same applied filters. Team codes such as `OPS` can match names such as Platform operations.

The separate consumer app uses Keel’s direct component imports. Its HTTP API queries an on-disk SQLite database seeded with 720 synthetic cases across eight teams. Resolutions survive a page reload. Each server session gets a fresh database. The sample clock is fixed at 1 December 2026 so that overdue and date-window behaviour is reproducible.

The dashboard reducer owns draft filters, the applied query, request identity, selection, visible columns, theme, workspace settings and the active overlay. An HTTP response can update the screen only if its request still belongs to the current query. The database accepts the transition to resolved once for each case. The confirmation component keeps the action pending until the returned promise settles.

The pilot uses all 26 compositions from the small and medium batch. **Queue presets** apply a status filter to the current view. **Export page CSV** downloads the loaded page and its adjacent menu offers a summary of all matching cases. **Operations → Workspace settings** lets you change density, chart visibility and the SLA target, and enter a cost per overdue case for the SLA estimate. These settings apply until the page is reloaded. The optional passphrase preview uses fixed samples and clears the choice when collapsed.

The eight stats cards show counts, rates and median resolution time. Comparison badges use the same search, team and status filters for the previous opening window. Both groups are evaluated at the same sample clock. Rates identify their denominator, and the 60-day view labels the missing comparison window. The priority breakdown uses the applied filters, and selecting a team in **Active by team** applies that team filter and returns focus to the work queue.

## Design-system gaps

| Priority | Gap | What happened in the pilot |
| --- | --- | --- |
| 1 | Server-driven data table | `DataTable` owns its sort and page state and slices the supplied array. Supplying a single ten-row server page would therefore sort and page only those ten rows. The pilot composes Keel’s semantic `Table` with request-owned sorting, total pages, loading and retry. A controlled mode is the first reusable addition I’d take on. |
| 2 | Row selection and bulk actions | Mixed page selection works with Keel’s `Checkbox`, but the pilot owns the selected IDs, whether selection survives a page change, which rows can be selected and the bulk action bar. A reusable pattern should accept those policies from the caller. |
| 3 | Responsive column visibility | The pilot uses `ColumnsChooser` and `TableFrame`. The core case and status stay visible when optional columns are hidden, and the table scrolls within its own frame on narrow screens. |
| 4 | Status text on dense tables | Small red overdue text failed the contrast check on a striped row. The existing danger `Badge` passed in light and dark themes. The pilot now uses it, so this is a pattern to document before adding another token or variant. |

The filter, dialog, drawer and chart-data disclosure worked through the existing component APIs. I’d carry forward server-driven tables first, then use a second data-heavy screen to decide how much of the selection and column behaviour deserves a shared API.

## Verification

- **Local end-to-end.** Playwright used the real browser, local Vite application, same-origin HTTP API and SQLite database. The dashboard checks ran in Chromium, Firefox and WebKit. They covered keyboard lookup and native filter submission, period selection and reset, full-result sorting and paging, case details and focus return, column visibility, selection across pages, repeated confirmation and retry, and reading persisted changes after reload.
- **Races and failures.** The tests held real lookup and queue responses while newer requests completed, then injected transport failures. Successful requests used the real database. A separate transition test delivered stale events directly to the reducer after reset. The API checks exercised 32 concurrent filter combinations and up to two pages per combination, plus invalid input, aggregate consistency and idempotent resolutions.
- **Accessibility and layout.** The tests exercised keyboard and emulated touch, scanned light and dark themes with axe, and opened the chart’s data table. I inspected the dashboard at desktop and phone widths. A manual screen-reader session and a physical touch device remain unverified.

Reproduce the focused checks with `npm run test:browser -w @keel/ds-catalogue -- --browser=all --workers=1 tests/service-desk.spec.ts`. For a fresh pilot server, run `npm run dev -w @keel/ds-catalogue -- --host 127.0.0.1 --port 5188 --strictPort` with Node 22.22.2 or another version with built-in SQLite support.
