/**
 * The Table controller (contract `table`, phase A): an interactive grid laid
 * over a native `<table>` that the host renders. The host owns row order and
 * content. The controller owns focus (one tab stop, arrow navigation), row
 * selection, sort requests, and column resizing. Each of those is requested
 * through callbacks (direct attachment) or DOM events (the element adapter)
 * and applied only when accepted.
 *
 * Markup the controller reads (all parts are `data-ui-part` values):
 *   header row  `[data-ui-part="header"]`           a `tr` in `thead`
 *   column      `[data-ui-part="column"][data-ui-key]`  a header `th`; `data-ui-sortable` makes it sortable;
 *               `data-min-width` / `data-max-width` bound a resize in CSS pixels
 *   resizer     `[data-ui-part="column-resizer"]`   inside a column header
 *   row         `[data-ui-part="row"][data-ui-key]` a body `tr`
 *   cell        `[data-ui-part="cell"]`             a body `td` or `th`
 */
import {
    applySelection,
    clearSelection,
    extendSelection,
    isSelected,
    scanCollection,
    selectAll,
    selectionDetail,
    type CollectionItem,
    type RangeResult,
    type Selection,
    type SelectionPolicy,
    type SelectionResult,
    toSelection,
} from '../../internal/collection';
import { boundaryOf, lifetime, optionalPart, owned, part } from '../../internal/controller';
import { directionOf, moveForKey, moveIndex, textLabel } from '../../internal/navigation';
import { attachPress, type PressHandle, type PressOptions } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import type {
    ColumnResizeDetail,
    PressReason,
    ResizeReason,
    SelectionReason,
    SortDescriptor,
    SortDirection,
    SortReason,
    TableHandle,
    TableKey,
    TableOptions,
} from './types';

export type * from './types';

const ROW = '[data-ui-part="row"]';
const HEADER = '[data-ui-part="header"]';
const COLUMN = '[data-ui-part="column"]';
const RESIZER = '[data-ui-part="column-resizer"]';
const CELL = '[data-ui-part="cell"]';
const FOCUSABLE = `${COLUMN}, ${RESIZER}, ${CELL}`;
/** Controls that keep their own keys and presses (decision: embedded controls are not row presses). */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [data-ui-part="link"]';
/** One keyboard resize step, in CSS pixels. */
const RESIZE_STEP = 10;
/** Rows moved by PageUp and PageDown. */
const PAGE = 10;

interface GridRow {
    /** The row key, or `null` for the header row. */
    readonly key: string | null;
    readonly el: HTMLElement;
    /** Focus targets in order: body cells, or header columns and their resizers. */
    readonly cells: HTMLElement[];
    /** Disabled for selection, focus or both, as the disabledBehavior decides. */
    readonly disabled: boolean;
    /** Whether arrow and page moves may land on this row. `disabledBehavior: selection` keeps a disabled row focusable. */
    readonly focusable: boolean;
}

interface Drag {
    readonly key: string;
    readonly column: HTMLElement;
    readonly pointerId: number;
    readonly startX: number;
    readonly startWidth: number;
    width: number;
}

function keyText(value: TableKey): string {
    return String(value);
}

/** Options key list to a Selection; `undefined` stays undefined (uncontrolled). */
function keySelection(value: Iterable<TableKey> | 'all' | undefined): Selection | undefined {
    if (value === undefined) return undefined;
    if (value === 'all') return 'all';
    return toSelection([...value].map(keyText));
}

function reasonOf(pointerType: string): PressReason {
    if (pointerType === 'touch') return 'touch';
    if (pointerType === 'pen') return 'pen';
    if (pointerType === 'keyboard') return 'keyboard';
    if (pointerType === 'virtual') return 'virtual';
    return 'pointer';
}

/** True when an event should reach the press of `el` (not a keyboard key, not an embedded control). */
function acceptsPress(el: HTMLElement, event: Event): boolean {
    if (event.type === 'keydown' || event.type === 'keyup') return false;
    const target = event.target;
    if (!(target instanceof Element)) return true;
    const control = target.closest(`${INTERACTIVE}, [data-ui-part="column-resizer"]`);
    return !(control && el.contains(control));
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

export function attachTable(root: HTMLElement, initial: TableOptions = {}): TableHandle {
    const life = lifetime(root, 'table');
    const table = part<HTMLTableElement>(root, 'table');
    const doc = root.ownerDocument;

    let options: TableOptions = { ...initial };
    let uncontrolledSelection: Selection = keySelection(initial.defaultSelectedKeys) ?? new Set<string>();
    let uncontrolledSort: SortDescriptor | null = initial.defaultSortDescriptor ?? null;
    const uncontrolledWidths = new Map<string, number>(initial.defaultColumnWidths ?? []);

    /** Range anchor and most recent end for shift selection. */
    let anchor: string | null = null;
    let cursor: string | null = null;
    /** The focused position by row key (identity, not index) and cell index. `key` null is the header row. */
    let focus: { key: string | null; cell: number } = { key: null, cell: 0 };
    let lastFocused: HTMLElement | null = null;
    /** True while focus is inside the grid. Cleared only by an explicit move out or a click outside. */
    let focusWasInside = false;
    let drag: Drag | null = null;
    const presses = new Map<HTMLElement, { press: PressHandle; scope: Scope }>();

    const selectionMode = () => options.selectionMode ?? 'none';
    const selectionOn = () => selectionMode() !== 'none';
    const multiple = () => selectionMode() === 'multiple';
    const navigationTab = () => options.keyboardNavigationBehavior === 'tab';

    function disabledSet(): Set<string> {
        return new Set([...(options.disabledKeys ?? [])].map(keyText));
    }
    function currentSelection(): Selection {
        return keySelection(options.selectedKeys) ?? uncontrolledSelection;
    }
    function sortOf(): SortDescriptor | null {
        return options.sortDescriptor !== undefined ? options.sortDescriptor : uncontrolledSort;
    }
    function effectiveWidths(): ReadonlyMap<string, number> {
        return options.columnWidths !== undefined ? new Map(options.columnWidths) : uncontrolledWidths;
    }
    function policy(): SelectionPolicy {
        return {
            mode: selectionMode(),
            behavior: options.selectionBehavior ?? 'toggle',
            disallowEmpty: options.disallowEmptySelection ?? false,
            disabledKeys: disabledSet(),
        };
    }

    /** Rows in document order. Throws CollectionError for a missing or duplicate key. */
    function rowItems(): CollectionItem[] {
        return scanCollection(root, ROW);
    }
    function rowDisabled(item: CollectionItem, disabled: Set<string>): boolean {
        return item.disabled || disabled.has(item.key);
    }
    /** Header row first, then body rows. Header columns carry their keys. */
    function gridRows(): GridRow[] {
        const disabled = disabledSet();
        const rows: GridRow[] = [];
        const header = optionalPart<HTMLElement>(root, 'header');
        if (header) {
            // Resizers are not arrow-navigation targets: they are native tab stops (see applyRoving).
            const cells = owned<HTMLElement>(header, COLUMN);
            for (const cell of cells) {
                if (cell.matches(COLUMN) && !cell.getAttribute('data-ui-key')) {
                    throw new Error('table column requires a non-empty data-ui-key');
                }
            }
            rows.push({ key: null, el: header, cells, disabled: false, focusable: true });
        }
        for (const item of rowItems()) {
            rows.push({
                key: item.key,
                el: item.element,
                cells: owned<HTMLElement>(item.element, CELL),
                disabled: rowDisabled(item, disabled),
                focusable: !(rowDisabled(item, disabled) && (options.disabledBehavior ?? 'all') === 'all'),
            });
        }
        return rows;
    }
    function columnsOf(rows: GridRow[]): HTMLElement[] {
        const header = rows.find((row) => row.key === null);
        return header ? header.cells.filter((cell) => cell.matches(COLUMN)) : [];
    }

    /** The focus target that `event.target` is, when it belongs to this grid. */
    function focusableOwned(target: EventTarget | null): HTMLElement | null {
        if (!(target instanceof HTMLElement) || !target.matches(FOCUSABLE)) return null;
        return boundaryOf(target, root) === root ? target : null;
    }
    function positionOf(el: HTMLElement, rows: GridRow[]): { r: number; c: number } | null {
        const rowEl = el.closest(ROW) ?? el.closest(HEADER);
        const r = rows.findIndex((row) => row.el === rowEl);
        if (r < 0) return null;
        const c = rows[r]?.cells.indexOf(el) ?? -1;
        return c < 0 ? null : { r, c };
    }

    /**
     * The column ordinal a focus target sits in. A body cell's ordinal is its
     * index. A header column's is the count of columns before it, and a resizer
     * belongs to the column before it, so vertical moves keep the same column.
     */
    function ordinalOf(row: GridRow, c: number): number {
        if (row.key !== null) return c;
        let columns = 0;
        for (let i = 0; i < c; i++) if (row.cells[i]?.matches(COLUMN)) columns++;
        return row.cells[c]?.matches(RESIZER) ? columns - 1 : columns;
    }
    function indexForOrdinal(row: GridRow, ordinal: number): number {
        if (row.key !== null) return Math.min(ordinal, row.cells.length - 1);
        let columns = -1;
        let last = 0;
        for (let i = 0; i < row.cells.length; i++) {
            if (!row.cells[i]?.matches(COLUMN)) continue;
            columns++;
            last = i;
            if (columns === ordinal) return i;
        }
        return last;
    }

    /** Focus target for the stored position: the same row key if present, else the header column. */
    function focusTarget(rows: GridRow[]): HTMLElement | null {
        const found = rows.find((row) => row.key === focus.key && row.focusable);
        const row = found ?? rows.find((candidate) => candidate.key === null) ?? rows.find((candidate) => candidate.focusable);
        if (!row) return null;
        const index = Math.min(found ? focus.cell : 0, row.cells.length - 1);
        return row.cells[index] ?? null;
    }

    function selectableFn(rows: CollectionItem[]): (key: string) => boolean {
        const byKey = new Map(rows.map((row) => [row.key, row]));
        const disabled = disabledSet();
        return (key) => {
            const row = byKey.get(key);
            return !!row && !rowDisabled(row, disabled);
        };
    }

    function commitSelection(
        next: SelectionResult,
        reason: SelectionReason,
        originalEvent: Event | undefined,
        nextAnchor: string | null,
        nextCursor: string | null,
    ): void {
        if (!next.changed) return;
        const value = selectionDetail(next.selection, rowItems().map((row) => row.key));
        if (options.onSelectionChange?.({ value, reason, originalEvent }) === false) return;
        if (options.selectedKeys === undefined) uncontrolledSelection = next.selection;
        anchor = nextAnchor;
        cursor = nextCursor;
        options.onSelectionCommit?.({ value, reason });
        reconcile();
    }

    /** Select one row. Shift extends a range in multiple mode; toggle or replace follow `selectionBehavior`. */
    function activateRow(element: HTMLElement, reason: SelectionReason, gesture: 'toggle' | 'replace' | 'extend', event?: Event): void {
        if (!selectionOn()) return;
        const key = element.getAttribute('data-ui-key');
        if (key === null) return;
        const rows = rowItems();
        const selectable = selectableFn(rows);
        if (!selectable(key)) return;
        const order = rows.map((row) => row.key);
        const current = currentSelection();
        if (gesture === 'extend' && multiple()) {
            const range: RangeResult = extendSelection(policy(), current, anchor, cursor, key, order, selectable);
            commitSelection(range, reason, event, range.anchor, key);
            return;
        }
        const result = applySelection(policy(), current, anchor, key, gesture, order, selectable);
        commitSelection(result, reason, event, key, key);
    }

    function gestureFor(event: MouseEvent | undefined): 'toggle' | 'replace' | 'extend' {
        if (event?.shiftKey && multiple()) return 'extend';
        if (event?.ctrlKey || event?.metaKey || (options.selectionBehavior ?? 'toggle') === 'toggle') return 'toggle';
        return 'replace';
    }

    function sortable(column: HTMLElement): boolean {
        return column.hasAttribute('data-ui-sortable');
    }
    function sortColumn(column: HTMLElement, reason: SortReason, event?: Event): void {
        if (!sortable(column)) return;
        const key = column.getAttribute('data-ui-key') ?? '';
        const current = sortOf();
        const direction: SortDirection = current?.column === key && current.direction === 'ascending' ? 'descending' : 'ascending';
        const value: SortDescriptor = { column: key, direction };
        if (options.onSortRequest?.({ value, reason, originalEvent: event }) === false) return;
        if (options.sortDescriptor === undefined) uncontrolledSort = value;
        reconcile();
    }

    function boundsOf(column: HTMLElement): { min: number; max: number } {
        const min = column.getAttribute('data-min-width');
        const max = column.getAttribute('data-max-width');
        return {
            min: min !== null && Number.isFinite(Number(min)) ? Number(min) : 0,
            max: max !== null && Number.isFinite(Number(max)) ? Number(max) : Number.POSITIVE_INFINITY,
        };
    }
    function widthOf(column: HTMLElement): number {
        return effectiveWidths().get(column.getAttribute('data-ui-key') ?? '') ?? column.getBoundingClientRect().width;
    }
    function resizeDetail(phase: 'start' | 'resize' | 'end', rows: GridRow[], key?: string, reason?: ResizeReason): ColumnResizeDetail {
        const widths = new Map<string, number>();
        for (const column of columnsOf(rows)) {
            widths.set(column.getAttribute('data-ui-key') ?? '', widthOf(column));
        }
        return { phase, widths, key, reason };
    }
    /**
     * Ask for one width. A refused request writes nothing. An accepted one is
     * stored when uncontrolled; when controlled, the host stores it and the
     * next reconcile writes it.
     */
    function requestWidth(column: HTMLElement, width: number, reason: ResizeReason): boolean {
        const key = column.getAttribute('data-ui-key') ?? '';
        if (options.onColumnResizeRequest?.({ key, width, reason }) === false) return false;
        if (options.columnWidths === undefined) uncontrolledWidths.set(key, width);
        applyWidths();
        return true;
    }
    /** Write the owned `width` of every column the width map names; restore the rest. */
    function applyWidths(): void {
        const widths = effectiveWidths();
        for (const column of columnsOf(gridRows())) {
            const width = widths.get(column.getAttribute('data-ui-key') ?? '');
            if (width === undefined) life.restoreStyles(column, ['width']);
            else life.style(column, 'width', `${width}px`);
        }
    }
    function resizeByKey(column: HTMLElement, key: 'ArrowLeft' | 'ArrowRight'): void {
        const rows = gridRows();
        const { min, max } = boundsOf(column);
        const start = widthOf(column);
        const grow = moveForKey(key, 'horizontal', directionOf(root)) === 'next';
        const next = clamp(start + (grow ? RESIZE_STEP : -RESIZE_STEP), min, max);
        if (next === start) return;
        const columnKey = column.getAttribute('data-ui-key') ?? '';
        options.onColumnResize?.(resizeDetail('start', rows, columnKey, 'keyboard'));
        if (requestWidth(column, next, 'keyboard')) options.onColumnResize?.(resizeDetail('resize', rows, columnKey, 'keyboard'));
        options.onColumnResize?.(resizeDetail('end', rows, columnKey, 'keyboard'));
    }
    function endDrag(cancel: boolean): void {
        const finished = drag;
        if (!finished) return;
        drag = null;
        if (cancel && finished.width !== finished.startWidth) {
            if (options.columnWidths === undefined) uncontrolledWidths.set(finished.key, finished.startWidth);
            applyWidths();
        }
        projectExtension(life, finished.column, 'data-ui-resizing', null);
        options.onColumnResize?.(resizeDetail('end', gridRows(), finished.key, 'pointer'));
    }

    /** Typeahead: printable keys within one second form a search. Matches the first cell text of a body row (TableKeyboardDelegate.getKeyForSearch, lines 157-211). */
    let search = '';
    let cancelSearch: (() => void) | null = null;
    function typeahead(target: HTMLElement, key: string, rows: GridRow[]): boolean {
        cancelSearch?.();
        search += key.toLowerCase();
        cancelSearch = life.timeout(() => {
            search = '';
            cancelSearch = null;
        }, 1000);
        const pos = positionOf(target, rows);
        const fromRow = pos?.r ?? 0;
        // One repeated character moves to the next match; a longer search starts at the current row.
        const offset = search.length === 1 ? 1 : 0;
        for (let step = 0; step < rows.length; step++) {
            const row = rows[(fromRow + offset + step) % rows.length];
            const headerCell = row?.cells[0];
            if (!row || row.key === null || !row.focusable || !headerCell) continue;
            if (!textLabel(headerCell).toLowerCase().startsWith(search)) continue;
            const destination = row.cells[Math.min(pos?.c ?? 0, row.cells.length - 1)];
            destination?.focus();
            return destination !== undefined;
        }
        return false;
    }

    /** Apply one keyboard command on a focused body cell or header. Returns true when the key was used. */
    function handleKey(target: HTMLElement, event: KeyboardEvent, rows: GridRow[]): boolean {
        const key = event.key;
        if (target.matches(RESIZER) && (key === 'ArrowLeft' || key === 'ArrowRight')) {
            const column = target.closest<HTMLElement>(COLUMN);
            if (column) resizeByKey(column, key);
            return true;
        }
        // Vertical moves and Home/End from a resizer start from its column header.
        if (target.matches(RESIZER)) {
            const column = target.closest<HTMLElement>(COLUMN);
            if (!column) return false;
            return handleKey(column, event, rows);
        }
        if (key === 'Escape' && (options.escapeKeyBehavior ?? 'clearSelection') === 'clearSelection' && selectionOn()) {
            const result = clearSelection(policy(), currentSelection());
            commitSelection(result, 'escape', event, null, null);
            return result.changed;
        }
        if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'a' && multiple()) {
            commitSelection(selectAll(policy(), currentSelection()), 'select-all', event, null, null);
            return true;
        }
        if (key === ' ' || key === 'Enter') {
            if (target.matches(COLUMN)) {
                sortColumn(target, 'keyboard', event);
                return true;
            }
            const row = target.closest<HTMLElement>(ROW);
            if (row) {
                activateRow(row, 'keyboard', 'toggle', event);
                return true;
            }
            return false;
        }
        if (navigationTab()) return false;
        if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey) return typeahead(target, key, rows);
        return moveFocus(target, key, event, rows);
    }

    /** Move focus by arrows, Home/End, Ctrl+Home/End and PageUp/PageDown. RTL flips horizontal arrows. */
    function moveFocus(target: HTMLElement, key: string, event: KeyboardEvent, rows: GridRow[]): boolean {
        const pos = positionOf(target, rows);
        if (!pos) return false;
        const from = rows[pos.r];
        if (!from) return false;
        const direction = directionOf(root);
        const available = (index: number) => rows[index]?.focusable === true;
        const vertical = moveForKey(key, 'vertical', direction);
        const horizontal = moveForKey(key, 'horizontal', direction);
        const ordinal = ordinalOf(from, pos.c);
        let row = pos.r;
        let cell = pos.c;
        if (key === 'Home' || key === 'End') {
            if (event.ctrlKey || event.metaKey) {
                const first = moveIndex(rows.length, -1, 'first', available);
                const last = moveIndex(rows.length, -1, 'last', available);
                row = key === 'Home' ? first : last;
                if (row < 0) return false;
                cell = key === 'Home' ? 0 : (rows[row]?.cells.length ?? 1) - 1;
            } else {
                cell = key === 'Home' ? 0 : from.cells.length - 1;
            }
        } else if (key === 'PageDown' || key === 'PageUp') {
            row = moveIndex(rows.length, pos.r, key === 'PageDown' ? 'pageNext' : 'pagePrevious', available, { page: PAGE });
            if (row < 0) return false;
            const target = rows[row];
            if (!target) return false;
            cell = indexForOrdinal(target, ordinal);
        } else if (vertical === 'next' || vertical === 'previous') {
            row = moveIndex(rows.length, pos.r, vertical, available);
            if (row < 0) return false;
            const target = rows[row];
            if (!target) return false;
            cell = indexForOrdinal(target, ordinal);
        } else if (horizontal === 'next' || horizontal === 'previous') {
            cell = moveIndex(from.cells.length, pos.c, horizontal, () => true);
            if (cell < 0) return false;
        } else {
            return false;
        }
        const destination = rows[row]?.cells[cell];
        if (!destination) return false;
        event.preventDefault();
        destination.focus();
        return true;
    }

    function resolveFocusPosition(el: HTMLElement, rows: GridRow[]): void {
        const pos = positionOf(el, rows);
        if (pos) focus = { key: rows[pos.r]?.key ?? null, cell: pos.c };
    }

    /** One tab stop: the focused cell has tabindex 0, the others -1. Tab mode makes every enabled cell a tab stop. */
    function applyRoving(rows: GridRow[]): void {
        const target = navigationTab() ? null : focusTarget(rows);
        for (const row of rows) {
            for (const cell of row.cells) {
                const value = navigationTab() ? (row.disabled ? '-1' : '0') : cell === target ? '0' : '-1';
                life.attr(cell, 'tabindex', value);
            }
            // A column resizer is a native tab stop of its own, outside the arrow path.
            if (row.key === null) for (const resizer of owned<HTMLElement>(row.el, RESIZER)) life.attr(resizer, 'tabindex', '0');
        }
    }

    function pressOptions(el: HTMLElement): PressOptions {
        return {
            accepts: (event) => acceptsPress(el, event),
            onActivate: ({ pointerType, originalEvent }) => {
                const event = originalEvent;
                if (el.matches(COLUMN)) sortColumn(el, reasonOf(pointerType), event);
                else activateRow(el, reasonOf(pointerType), gestureFor(event), event);
            },
        };
    }
    /** One press per row and per sortable header column; presses for removed elements are released. */
    function syncPresses(rows: GridRow[]): void {
        const wanted = new Set<HTMLElement>();
        for (const row of rows) {
            if (row.key === null) {
                for (const cell of row.cells) if (cell.matches(COLUMN) && sortable(cell)) wanted.add(cell);
            } else {
                wanted.add(row.el);
            }
        }
        for (const [el, bound] of presses) {
            if (wanted.has(el)) continue;
            bound.press.destroy();
            bound.scope.destroy();
            presses.delete(el);
        }
        for (const el of wanted) {
            const bound = presses.get(el);
            if (bound) {
                bound.press.update(pressOptions(el));
                continue;
            }
            const scope = life.child('table-press');
            presses.set(el, { press: attachPress(el, scope, pressOptions(el)), scope });
        }
    }

    /** Projections and ownership, reapplied after every change. */
    function project(rows: GridRow[]): void {
        const selection = currentSelection();
        const sort = sortOf();
        const selecting = selectionOn();
        life.attr(table, 'role', 'grid');
        life.attr(table, 'aria-multiselectable', selecting && multiple() ? 'true' : null);
        for (const row of rows) {
            if (row.key === null) {
                life.attr(row.el, 'role', 'row');
                for (const cell of row.cells) {
                    if (cell.matches(COLUMN)) {
                        const key = cell.getAttribute('data-ui-key') ?? '';
                        life.attr(cell, 'role', 'columnheader');
                        // A sortable column that is not the sorted one reports aria-sort none (useTableColumnHeader.ts:93-95).
                life.attr(cell, 'aria-sort', sortable(cell) ? (sort?.column === key ? sort.direction : 'none') : null);
                        projectExtension(life, cell, 'data-ui-resizing', drag?.column === cell ? 'true' : null);
                    } else {
                        life.attr(cell, 'role', 'separator');
                        life.attr(cell, 'aria-orientation', 'vertical');
                    }
                }
                continue;
            }
            const selected = selecting && isSelected(selection, row.key);
            life.attr(row.el, 'role', 'row');
            life.attr(row.el, 'aria-selected', selecting ? (selected ? 'true' : 'false') : null);
            projectTokens(life, row.el, [selected && 'selected', row.disabled && 'disabled']);
            for (const cell of row.cells) {
                const rowHeader = cell.localName === 'th' && cell.getAttribute('scope') === 'row';
                life.attr(cell, 'role', rowHeader ? 'rowheader' : 'gridcell');
            }
        }
    }

    /** Re-read the DOM and bring every owned write up to date. Safe to call at any time. */
    function reconcile(): void {
        if (!life.alive) return;
        const rows = gridRows();
        for (const column of columnsOf(rows)) {
            if (!column.getAttribute('data-ui-key')) throw new Error('table column requires a non-empty data-ui-key');
        }
        project(rows);
        syncPresses(rows);
        applyWidths();
        applyRoving(rows);
        // A host reorder or removal can take DOM focus with it. Put focus back on the same row key.
        const active = doc.activeElement;
        if (focusWasInside && (active === null || active === doc.body)) {
            focusTarget(gridRows())?.focus({ preventScroll: true });
        }
    }

    life.listen(root, 'focusin', (event) => {
        const el = focusableOwned(event.target);
        if (!el) return;
        lastFocused = el;
        focusWasInside = true;
        resolveFocusPosition(el, gridRows());
        applyRoving(gridRows());
    });
    life.listen(root, 'focusout', (event) => {
        const next = (event as FocusEvent).relatedTarget;
        // Moving focus to an element outside the grid ends the session. A focused cell that a
        // host removes or moves fires no such move, so the reorder can still restore focus.
        if (next instanceof Element && !root.contains(next)) focusWasInside = false;
    });
    life.listen(doc, 'pointerdown', (event) => {
        if (!(event.target instanceof Node) || !root.contains(event.target)) focusWasInside = false;
    });
    life.listen(root, 'keydown', (event) => {
        const target = focusableOwned(event.target);
        const key = event as KeyboardEvent;
        if (!target || key.isComposing || key.altKey) return;
        const rows = gridRows();
        if (handleKey(target, key, rows)) key.preventDefault();
    });
    life.listen(root, 'pointerdown', (event) => {
        const pointer = event as PointerEvent;
        const resizer = pointer.target instanceof Element ? pointer.target.closest<HTMLElement>(RESIZER) : null;
        if (!resizer || boundaryOf(resizer, root) !== root || pointer.button !== 0 || drag) return;
        const column = resizer.closest<HTMLElement>(COLUMN);
        if (!column) return;
        const rows = gridRows();
        const startWidth = widthOf(column);
        drag = {
            key: column.getAttribute('data-ui-key') ?? '',
            column,
            pointerId: pointer.pointerId,
            startX: pointer.clientX,
            startWidth,
            width: startWidth,
        };
        life.capture(resizer, pointer.pointerId);
        projectExtension(life, column, 'data-ui-resizing', 'true');
        options.onColumnResize?.(resizeDetail('start', rows, drag.key, 'pointer'));
    });
    life.listen(root, 'pointermove', (event) => {
        const pointer = event as PointerEvent;
        if (!drag || pointer.pointerId !== drag.pointerId) return;
        const { min, max } = boundsOf(drag.column);
        const sign = directionOf(root) === 'rtl' ? -1 : 1;
        const next = clamp(drag.startWidth + (pointer.clientX - drag.startX) * sign, min, max);
        if (next === drag.width) return;
        if (!requestWidth(drag.column, next, 'pointer')) return;
        drag.width = next;
        options.onColumnResize?.(resizeDetail('resize', gridRows(), drag.key, 'pointer'));
    });
    life.listen(root, 'pointerup', (event) => {
        if (drag && (event as PointerEvent).pointerId === drag.pointerId) endDrag(false);
    });
    life.listen(root, 'pointercancel', (event) => {
        if (drag && (event as PointerEvent).pointerId === drag.pointerId) endDrag(true);
    });
    life.defer(() => {
        drag = null;
        focusWasInside = false;
    });

    const observer = new MutationObserver(() => reconcile());
    observer.observe(root, { childList: true, subtree: true });
    life.observe(observer);

    reconcile();

    const handle: TableHandle = {
        update(next) {
            options = { ...next };
            reconcile();
        },
        refresh() {
            reconcile();
        },
        destroy() {
            life.destroy();
        },
        focusKey(key, cell = 0) {
            const row = gridRows().find((candidate) => candidate.key === key);
            const el = row?.cells[cell];
            if (!el) return false;
            el.focus();
            return doc.activeElement === el;
        },
        get focusedKey() {
            return focus.key;
        },
        get selectedKeys() {
            return currentSelection();
        },
        get sortDescriptor() {
            return sortOf();
        },
        get columnWidths() {
            return new Map(effectiveWidths());
        },
    };
    return handle;
}
