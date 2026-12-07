# Design system bundle size

The measurement includes each distinct public JavaScript implementation (aliases counted once), the full stylesheet and both themes. React and React DOM are supplied by the consuming application. The plotting library is included. The catalogue itself is measured separately by its regular Vite build.

| Asset | Minified bytes | Gzip bytes |
| --- | ---: | ---: |
| CSS | 114,643 | 19,462 |
| JavaScript | 147,975 | 53,438 |

Vite produced one CSS file and one JavaScript file. Each was compressed with gzip at level 9. Together they transfer in **72,900 bytes** when served with that compression.

## Where the JavaScript comes from

The table assigns the bytes of the minified bundle to their original source files using its source map. The unmapped bytes cover generated code and syntax without a source mapping. Gzip shares repeated strings across files, so only the whole-bundle figures and differences between complete builds have meaningful compressed sizes.

| Source | Minified bytes |
| --- | ---: |
| `uplot/dist/uPlot.esm.js` | 50,804 |
| `react/combobox.tsx` | 8,993 |
| `(unmapped)` | 6,099 |
| `react/cartesian-chart.tsx` | 5,354 |
| `react/menu.tsx` | 4,394 |
| `react/dialog.tsx` | 3,186 |
| `react/tabs.tsx` | 2,896 |
| `react/internal/fallback-position.ts` | 2,653 |
| `react/tags-input.tsx` | 2,575 |
| `react/toast-store.ts` | 2,397 |
| `react/data-table.tsx` | 2,377 |
| `react/tree-item.tsx` | 2,273 |
| `react/multi-select.tsx` | 2,271 |
| `react/toast-viewport.tsx` | 2,203 |
| `react/internal/tooltip-anchor.tsx` | 2,025 |
| `react/format.ts` | 1,686 |
| `react/tree.tsx` | 1,569 |
| `react/copy-button.tsx` | 1,555 |
| `composites/slider-field.tsx` | 1,555 |
| `react/confirm-dialog.tsx` | 1,554 |
| `react/file-input.tsx` | 1,427 |
| `react/internal/overlay-dismissal.ts` | 1,240 |
| `presentation/sparkline.tsx` | 1,158 |
| `react/internal/native-popover.ts` | 1,104 |
| `react/hover-card.tsx` | 1,094 |
| `composites/progress-card.tsx` | 1,069 |
| `react/internal/use-popup-position.ts` | 1,016 |
| `react/transfer-list.tsx` | 986 |
| `react/popover.tsx` | 930 |
| `presentation/pagination.tsx` | 919 |
| `react/password-input.tsx` | 835 |
| `react/instant.tsx` | 825 |
| `react/uplot.tsx` | 778 |
| `composites/navigation-list.tsx` | 778 |
| `presentation/rating.tsx` | 770 |
| `presentation/field.tsx` | 719 |
| `composites/stat-card.tsx` | 699 |
| `presentation/segmented-control.tsx` | 654 |
| `composites/preferences-card.tsx` | 607 |
| `presentation/nav-link.tsx` | 578 |
| `react/use-toasts.ts` | 552 |
| `composites/money-field.tsx` | 545 |
| `composites/columns-chooser.tsx` | 537 |
| `presentation/circular-progress.tsx` | 530 |
| `composites/remote-picker.tsx` | 525 |
| `composites/selectable-card.tsx` | 506 |
| `react/tree-context.ts` | 505 |
| `presentation/text-field.tsx` | 494 |
| `react/internal/use-focus-recovery.ts` | 483 |
| `composites/stats-panel.tsx` | 480 |
| `presentation/table-bar-chart.tsx` | 465 |
| `presentation/password-manager.ts` | 460 |
| `react/copyable-code.tsx` | 450 |
| `presentation/chip.tsx` | 430 |
| `presentation/empty.tsx` | 421 |
| `presentation/stepper.tsx` | 417 |
| `presentation/tree-view.tsx` | 404 |
| `composites/split-button.tsx` | 391 |
| `presentation/skeleton.tsx` | 389 |
| `presentation/indicator.tsx` | 385 |
| `react/avatar.tsx` | 384 |
| `presentation/button.tsx` | 383 |
| `presentation/alert.tsx` | 382 |
| `composites/password-strength-field.tsx` | 370 |
| `react/internal/use-form-reset.ts` | 346 |
| `composites/identity-row.tsx` | 330 |
| `composites/sectioned-card.tsx` | 320 |
| `presentation/checkbox.tsx` | 317 |
| `composites/filter-toolbar.tsx` | 315 |
| `presentation/highlight.tsx` | 297 |
| `composites/account-menu.tsx` | 292 |
| `presentation/grid-column.tsx` | 282 |
| `react/bar-chart.tsx` | 273 |
| `composites/section-header.tsx` | 263 |
| `presentation/input-sections.tsx` | 262 |
| `presentation/textarea.tsx` | 259 |
| `presentation/native-select.tsx` | 255 |
| `composites/selection-toolbar.tsx` | 254 |
| `presentation/input.tsx` | 247 |
| `presentation/filter-chip.tsx` | 238 |
| `composites/details-list.tsx` | 233 |
| `presentation/table.tsx` | 214 |
| `presentation/grid.tsx` | 189 |
| `composites/selectable-card-group.tsx` | 189 |
| `presentation/accordion.tsx` | 182 |
| `presentation/icon.tsx` | 176 |
| `react/select.tsx` | 170 |
| `composites/menu-button.tsx` | 168 |
| `composites/section-footer.tsx` | 168 |
| `react/tooltip.tsx` | 156 |
| `composites/table-frame.tsx` | 147 |
| `presentation/theme.tsx` | 143 |
| `presentation/breadcrumbs.tsx` | 141 |
| `presentation/button-group.tsx` | 135 |
| `presentation/badge.tsx` | 134 |
| `presentation/switch.tsx` | 131 |
| `presentation/icon-button.tsx` | 130 |
| `presentation/radio-group.tsx` | 130 |
| `presentation/toggle-button.tsx` | 127 |
| `presentation/number-formatter.tsx` | 126 |
| `chart-data.ts` | 123 |
| `composites/stat-group.tsx` | 117 |
| `react/drawer.tsx` | 115 |
| `presentation/radio.tsx` | 114 |
| `composites/profile-card.tsx` | 113 |
| `presentation/stack.tsx` | 107 |
| `presentation/typography.tsx` | 105 |
| `presentation/bottom-navigation.tsx` | 102 |
| `presentation/link.tsx` | 99 |
| `presentation/progress.tsx` | 98 |
| `react/speed-dial.tsx` | 95 |
| `presentation/backdrop.tsx` | 91 |
| `presentation/avatar-group.tsx` | 87 |
| `react/floating-dialog.tsx` | 86 |
| `composites/card-grid.tsx` | 85 |
| `presentation/grid-tracks.ts` | 82 |
| `presentation/permanent-drawer.tsx` | 80 |
| `presentation/visually-hidden.tsx` | 73 |
| `presentation/app-bar.tsx` | 72 |
| `presentation/container.tsx` | 71 |
| `presentation/image-list.tsx` | 71 |
| `presentation/card.tsx` | 69 |
| `presentation/timeline.tsx` | 69 |
| `presentation/divider.tsx` | 68 |
| `presentation/paper.tsx` | 67 |
| `presentation/box.tsx` | 65 |
| `presentation/list.tsx` | 65 |
| `presentation/list-item.tsx` | 65 |
| `presentation/masonry.tsx` | 64 |
| `presentation/date-time-picker.tsx` | 41 |
| `presentation/shared.ts` | 38 |
| `presentation/number-field.tsx` | 33 |
| `presentation/slider.tsx` | 32 |
| `presentation/date-picker.tsx` | 31 |
| `presentation/time-picker.tsx` | 31 |
| `react/line-chart.tsx` | 19 |

Leaving out the canvas bar chart, line chart and uPlot entry points reduces JavaScript from 53,438 to 28,739 bytes gzipped, a saving of 24,699 bytes (46.2%). This build still includes the SVG sparkline and table-based bar chart. Keeping the chart adapters and supplying uPlot externally produces 31,043 bytes of package JavaScript gzipped.
