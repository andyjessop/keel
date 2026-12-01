/**
 * The Table controller (contract `table`). An interactive grid laid over a native `<table>`
 * that the host renders. The host owns row order, row content and the rows' hierarchy. The
 * controller owns the roving focus, row selection, sort requests, expansion of branch rows,
 * column widths and column resizing, and the load-more sentinel. Each of those runs as a flat
 * machine (see `machine.ts`, lesson 10). A machine transition decides, and its effects run here.
 * Anything an effect needs from the DOM comes back as an event.
 *
 * Markup the controller reads (all parts are `data-ui-part` values):
 *   header rows     `thead tr[data-ui-part="header"]`, one or more, outermost first
 *   column          `th[data-ui-part="column"][data-ui-key]`: a leaf header. `data-ui-sortable` makes it sortable;
 *                   `data-width` declares its size (`120`, `'30%'` or `'2fr'`); `data-min-width` and `data-max-width`
 *                   bound a resize; `data-ui-tree-column` marks the tree column
 *   column group    `th[data-ui-part="column-group"]`: a header spanning several columns (`colspan`), no key
 *   column-resizer  `[data-ui-part="column-resizer"]` inside a column header
 *   row             `tr[data-ui-part="row"][data-ui-key]`: a body row. Optional `data-ui-parent` (the parent row's key),
 *                   `data-ui-has-children` (a branch, even with children not loaded), `data-ui-level` (depth, when the
 *                   parent is not rendered) and `data-ui-action` (activating the row dispatches an action)
 *   cell            `[data-ui-part="cell"]`: a body `td` or `th`; `colspan` spans columns
 *   link            `a[data-ui-part="link"][href]` inside a cell: keeps its own press and keys
 *   load-more       `tr[data-ui-part="load-more"]` in the body; `data-ui-direction="start"` for a load at the top
 */
import {
    applySelection,
    clearSelection,
    extendSelection,
    isSelected,
    itemDisabled,
    scanCollection,
    selectAll,
    selectionDetail,
    type RangeResult,
    type Selection,
    type SelectionPolicy,
    type SelectionResult,
    toSelection,
} from '../../internal/collection';
import {
    dropTargetAtPoint,
    dropTargets,
    eligibleDropOperation,
    interpretPress,
    itemPolicy,
    type ModelEntry,
    type ModelSnapshot,
    type PolicyContext,
    type PressConfig,
    sameParent,
} from '../../internal/collection-model';
import { boundaryOf, lifetime, owned, part } from '../../internal/controller';
import {
    type DragSourceHandle,
    type DragSourceSpec,
    type DragTypes,
    type DropHandlers,
    type DropOperation,
    type DropRequest,
    type DropRoute,
    type DropTarget,
    type DropTargetHandle,
    type DropTargetSpec,
    type ItemDropTarget,
    dndMessagesFor,
    formatMessage,
    observeDragSession,
    registerDragSource,
    registerDropTarget,
    routeDrop,
} from '../../internal/dnd';
import { localeOf } from '../../internal/locale';
import { createListDelegate } from '../../internal/list-delegate';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { directionOf, moveForKey, textLabel } from '../../internal/navigation';
import { type ActivationDetail, attachPress, type PressDetail, type PressHandle, type PressOptions } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { observeSentinel } from '../../internal/sentinel';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    type ColumnSize,
    calculateColumnSizes,
    DEFAULT_MIN_WIDTH,
    DEFAULT_WIDTH,
    getMaxWidth,
    getMinWidth,
    type LayoutColumn,
    resizeWidths,
} from './layout';
import {
    cellCovering,
    hiddenRows,
    type GridCell,
    type GridRow,
    navigate,
    ON_ROW,
    parentRow,
    type Pos,
    typeaheadTarget,
} from './model';
import {
    type ExpansionEffect,
    type ExpansionEvent,
    expansionMachine,
    type LoaderContext,
    type LoaderEffect,
    type LoaderEvent,
    type LoaderState,
    loaderMachine,
    type NavContext,
    type NavEffect,
    navigationMachine,
    type ResizeEffect,
    type Bounds,
    type ResizeEvent,
    resizeMachine,
    type SelectionEffect,
    type SelectionEvent,
    type SelectionProposal,
    selectionMachine,
    type SortEffect,
    type SortEvent,
    sortMachine,
} from './machine';
import type {
    ActionDetail,
    ColumnResizeDetail,
    LoadMoreDetail,
    PressReason,
    ResizeReason,
    SelectionReason,
    SortDescriptor,
    SortReason,
    TableHandle,
    TableKey,
    TableOptions,
} from './types';

export type * from './types';

const ROW = '[data-ui-part="row"]';
const HEADER = '[data-ui-part="header"]';
const COLUMN = '[data-ui-part="column"]';
const GROUP = '[data-ui-part="column-group"]';
const RESIZER = '[data-ui-part="column-resizer"]';
const CELL = '[data-ui-part="cell"]';
const LOAD_MORE = '[data-ui-part="load-more"]';
const FOCUSABLE = `${COLUMN}, ${GROUP}, ${RESIZER}, ${CELL}, ${ROW}`;
/** Controls that keep their own keys and presses. A link is one of them. */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [data-ui-part="link"]';
/** Rows moved by PageUp and PageDown. */
const PAGE = 10;

/** A leaf column header in the last scan: its key, element, first ordinal and span. */
interface Leaf {
    readonly key: string;
    readonly el: HTMLElement;
    readonly start: number;
    readonly span: number;
    readonly tree: boolean;
}
/** One body row as a scan reads it, before its cells are read. `el` is null for a virtualised row that is not mounted. */
interface ScanEntry {
    readonly key: string;
    readonly el: HTMLElement | null;
    readonly parent: string | null;
    readonly branchAttr: boolean;
    readonly disabled: boolean;
    readonly levelAttr: number;
    /** The first cell's text, for a row that is not mounted (typeahead). */
    readonly text: string;
}
/** One scan of the DOM: the navigable rows, the leaf columns and the load-more rows. */
interface Scan {
    readonly rows: GridRow[];
    readonly leaves: Leaf[];
    readonly loaders: HTMLElement[];
    readonly treeColumn: boolean;
}

const EMPTY_SCAN: Scan = { rows: [], leaves: [], loaders: [], treeColumn: false };

type LoaderOwner = MachineOwner<LoaderState, LoaderContext, LoaderEvent>;
/** One load-more row: its loader owner, and the sentinel observation the loader currently holds. */
interface LoaderEntry {
    readonly owner: LoaderOwner;
    scope: Scope | null;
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

/** A declared size: a bare number is pixels, anything else (`30%`, `2fr`) is kept as written. */
function declaredSize(value: string | null): ColumnSize | undefined {
    if (value === null || value.trim() === '') return undefined;
    return /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value.trim();
}

export function attachTable(root: HTMLElement, initial: TableOptions = {}): TableHandle {
    const life = lifetime(root, 'table');
    // A static table has a `table` part, which is the grid. A virtualised table's grid is its viewport (the root),
    // because its rows are mounted by a virtualizer inside it (pass 3).
    const table: HTMLElement = initial.source !== undefined ? root : part<HTMLTableElement>(root, 'table');
    const doc = root.ownerDocument;

    let options: TableOptions = { ...initial };
    let uncontrolledSelection: Selection = keySelection(initial.defaultSelectedKeys) ?? new Set<string>();
    let uncontrolledSort: SortDescriptor | null = initial.defaultSortDescriptor ?? null;
    let uncontrolledWidths = new Map<string, ColumnSize>(initial.defaultColumnWidths ?? []);
    let uncontrolledExpanded = new Set<string>([...(initial.defaultExpandedKeys ?? [])].map(keyText));

    /** Range anchor and most recent end for shift selection. */
    let anchor: string | null = null;
    let cursor: string | null = null;
    /** The most recent scan, used by handles and by effects that run between scans. */
    let scanned: Scan = EMPTY_SCAN;
    /** The pixel widths the last layout wrote, the bounds that layout gave each column, and the layout inputs. */
    let lastPx = new Map<string, number>();
    let layoutBounds = new Map<string, Bounds>();
    let lastLayout: LayoutColumn[] = [];
    /** The host width the last layout was made for. */
    let layoutWidth = Number.NaN;
    let styled = new Set<HTMLElement>();
    /** The uncontrolled widths before a pointer drag, so a cancelled drag can restore them. */
    let dragOrigin = new Map<string, ColumnSize>();
    /** The element of the drag in progress, set by the pointer listener before the machine starts it. */
    let dragColumn: HTMLElement | null = null;
    let dragResizer: HTMLElement | null = null;
    const hiddenWritten = new Set<HTMLElement>();
    const presses = new Map<HTMLElement, { press: PressHandle; scope: Scope }>();
    const loaders = new Map<HTMLElement, LoaderEntry>();

    let search = '';
    let cancelSearch: (() => void) | null = null;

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
    function expandedSet(): Set<string> {
        return options.expandedKeys !== undefined ? new Set([...options.expandedKeys].map(keyText)) : uncontrolledExpanded;
    }
    function effectiveWidths(): ReadonlyMap<string, ColumnSize> {
        return options.columnWidths !== undefined ? new Map(options.columnWidths) : uncontrolledWidths;
    }
    function defaultWidths(): Map<string, ColumnSize> {
        return new Map(options.defaultColumnWidths ?? []);
    }
    function policy(): SelectionPolicy {
        return {
            mode: selectionMode(),
            behavior: options.selectionBehavior ?? 'toggle',
            disallowEmpty: options.disallowEmptySelection ?? false,
            disabledKeys: disabledSet(),
        };
    }
    /** The disabled behaviour. Absent means `selection`, the runtime value the pinned source uses (useTableState.ts:147). */
    function disabledBehavior(): 'all' | 'selection' {
        return options.disabledBehavior ?? 'selection';
    }

    // -----------------------------------------------------------------------
    // Scan: read the DOM once and build plain rows, cells and leaves.
    // -----------------------------------------------------------------------

    function scanDom(): Scan {
        const disabled = disabledSet();
        const expanded = expandedSet();
        const leaves: Leaf[] = [];
        const headerCells: GridCell[][] = [];
        const headers = owned<HTMLElement>(root, HEADER);
        headers.forEach((tr, index) => {
            const cells: GridCell[] = [];
            let cursor = 0;
            for (const child of Array.from(tr.children)) {
                if (!(child instanceof HTMLElement) || !child.matches(`${COLUMN}, ${GROUP}`)) continue;
                const span = (child as HTMLTableCellElement).colSpan || 1;
                const isColumn = child.matches(COLUMN);
                const key = isColumn ? child.getAttribute('data-ui-key') : null;
                if (isColumn && !key) throw new Error('table column requires a non-empty data-ui-key');
                if (isColumn && key) leaves.push({ key, el: child, start: cursor, span, tree: child.hasAttribute('data-ui-tree-column') });
                cells.push({ el: child, start: cursor, span, column: key, tree: false, text: textLabel(child) });
                cursor += span;
            }
            headerCells[index] = cells;
        });
        leaves.sort((a, b) => a.start - b.start);
        const treeLeaf = leaves.find((leaf) => leaf.tree);
        const treeStart = treeLeaf?.start ?? null;

        // A static table reads every body row from the DOM. A virtualised table takes the full row order from its
        // source, so a row that is not mounted is still a row: its element is null until the virtualizer mounts it.
        const source = options.source;
        const entries: ScanEntry[] = source
            ? source.entries().map((entry) => ({
                  key: entry.key,
                  el: source.elementFor(entry.key),
                  parent: null,
                  branchAttr: false,
                  disabled: entry.disabled === true || disabled.has(entry.key),
                  levelAttr: Number.NaN,
                  text: entry.text ?? '',
              }))
            : scanCollection(root, ROW).map((item) => {
                  const el = item.element;
                  const parentAttr = el.getAttribute('data-ui-parent');
                  return {
                      key: item.key,
                      el,
                      parent: parentAttr && parentAttr !== '' ? parentAttr : null,
                      branchAttr: el.hasAttribute('data-ui-has-children'),
                      disabled: itemDisabled(el) || disabled.has(item.key),
                      levelAttr: Number(el.getAttribute('data-ui-level')),
                      text: '',
                  };
              });
        const hasChildKeys = new Set(entries.map((entry) => entry.parent).filter((parent): parent is string => parent !== null));
        const hidden = hiddenRows(entries.map((entry) => ({ key: entry.key, parent: entry.parent, expanded: expanded.has(entry.key) })));
        // Depth: a root row is level 1. A child is one level below its parent when the parent is rendered. When it is
        // not (its children are lazy), `data-ui-level` says where it sits, or else it is level 2.
        const byKey = new Map(entries.map((entry) => [entry.key, entry]));
        const levelOf = new Map<string, number>();
        const depthOf = (key: string, guard: Set<string>): number => {
            const known = levelOf.get(key);
            if (known !== undefined) return known;
            const entry = byKey.get(key);
            const explicit = entry && Number.isFinite(entry.levelAttr) && entry.levelAttr > 0 ? entry.levelAttr : null;
            let level: number;
            if (!entry || entry.parent === null) level = explicit ?? 1;
            else if (guard.has(entry.parent)) level = 2;
            else if (byKey.has(entry.parent)) level = depthOf(entry.parent, new Set([...guard, entry.parent])) + 1;
            else level = explicit ?? 2;
            levelOf.set(key, level);
            return level;
        };
        for (const entry of entries) depthOf(entry.key, new Set([entry.key]));
        const bodyRows: GridRow[] = [];
        for (const entry of entries) {
            const hasChildren = entry.branchAttr || hasChildKeys.has(entry.key);
            const isHidden = hidden.has(entry.key);
            const cells: GridCell[] = [];
            // A virtualised row's cells are nested views, mounted by a later pass than the row itself. Until they are, the
            // row's cells are read from the leaf columns, as for a row that is not mounted.
            const domCells = entry.el ? owned<HTMLElement>(entry.el, CELL) : [];
            if (entry.el && (!source || domCells.length > 0)) {
                let cursor = 0;
                for (const cell of domCells) {
                    const span = (cell as HTMLTableCellElement).colSpan || 1;
                    cells.push({ el: cell, start: cursor, span, column: null, tree: treeStart !== null && cursor === treeStart, text: textLabel(cell) });
                    cursor += span;
                }
            } else {
                // A row that is not mounted has one cell per leaf column, at the leaf's ordinals (virtualised rows have no spans).
                // Its first cell carries the source's text, which typeahead searches.
                leaves.forEach((leaf, index) => {
                    cells.push({ el: null, start: leaf.start, span: leaf.span, column: null, tree: leaf.start === treeStart, text: index === 0 ? entry.text : '' });
                });
            }
            const disabledRow = entry.disabled;
            bodyRows.push({
                id: entry.key,
                key: entry.key,
                el: entry.el,
                header: false,
                cells,
                disabled: disabledRow,
                focusable: !isHidden && !(disabledRow && disabledBehavior() === 'all'),
                parent: entry.parent,
                hasChildren,
                level: levelOf.get(entry.key) ?? 1,
                expanded: expanded.has(entry.key),
                hidden: isHidden,
            });
        }
        const headerRows: GridRow[] = headers.map((tr, index) => ({
            id: `header:${index}`,
            key: null,
            el: tr,
            header: true,
            cells: headerCells[index] ?? [],
            disabled: false,
            focusable: true,
            parent: null,
            hasChildren: false,
            level: 1,
            expanded: false,
            hidden: false,
        }));
        return {
            rows: [...headerRows, ...bodyRows],
            leaves,
            loaders: owned<HTMLElement>(root, LOAD_MORE),
            treeColumn: treeStart !== null,
        };
    }

    // -----------------------------------------------------------------------
    // Lookups over a scan.
    // -----------------------------------------------------------------------

    /** The row and cell index of a focus target. A resizer belongs to its column's cell. */
    function positionOf(el: HTMLElement, scan: Scan): Pos | null {
        if (el.matches(ROW)) {
            // A body row is focused as itself (ON_ROW), not through one of its cells.
            const r = scan.rows.findIndex((row) => !row.header && row.el === el);
            return r >= 0 ? { row: r, cell: ON_ROW } : null;
        }
        const target = el.matches(RESIZER) ? (el.closest<HTMLElement>(COLUMN) ?? el) : el;
        for (let r = 0; r < scan.rows.length; r++) {
            const row = scan.rows[r];
            if (!row) continue;
            const c = row.cells.findIndex((cell) => cell.el === target);
            if (c >= 0) return { row: r, cell: c };
        }
        return null;
    }
    function rowById(id: string, scan: Scan): GridRow | undefined {
        return scan.rows.find((row) => row.id === id);
    }
    /** Where the roving focus should sit: the remembered row and column, else the first header cell. */
    function focusTarget(scan: Scan): HTMLElement | null {
        const remembered = navOwner.snapshot.context;
        const found = remembered.id !== null ? rowById(remembered.id, scan) : undefined;
        const row = found?.focusable ? found : scan.rows.find((candidate) => candidate.header && candidate.focusable);
        if (!row) return null;
        if (row === found && remembered.ordinal === ON_ROW && !row.header) return row.el;
        const index = row === found ? cellCovering(row, remembered.ordinal) : 0;
        return row.cells[index]?.el ?? null;
    }

    /** The focus target that `event.target` is, when it belongs to this grid. */
    function focusableOwned(target: EventTarget | null): HTMLElement | null {
        if (!(target instanceof HTMLElement) || !target.matches(FOCUSABLE)) return null;
        return boundaryOf(target, root) === root ? target : null;
    }

    function leafEl(key: string, scan: Scan): HTMLElement | undefined {
        return scan.leaves.find((leaf) => leaf.key === key)?.el;
    }

    // -----------------------------------------------------------------------
    // Widths: the layout effect and the resize requests.
    // -----------------------------------------------------------------------

    /**
     * The element whose content width the columns share: the nearest block box at or above the host. The host is
     * inline by default and the table's own box follows the column widths written into it, so neither can be the basis.
     */
    function containerElement(): HTMLElement {
        for (let el: HTMLElement | null = root; el; el = el.parentElement) {
            const display = getComputedStyle(el).display;
            if (display !== 'inline' && display !== 'contents') return el;
        }
        return root;
    }
    function containerWidth(): number {
        const el = containerElement();
        const css = getComputedStyle(el);
        return el.clientWidth - Number.parseFloat(css.paddingLeft) - Number.parseFloat(css.paddingRight);
    }

    function applyLayout(scan: Scan): void {
        // A virtualised table's columns are placed by its virtualizer layout (TableLayout), which owns their widths. The
        // table writes none there, so it does not own a width it would have to restore.
        if (!life.alive || scan.leaves.length === 0 || options.source) return;
        const available = containerWidth();
        // A container that is not rendered has no width to share out. Keep the last layout until it is.
        if (available <= 0) return;
        layoutWidth = available;
        const columns: LayoutColumn[] = scan.leaves.map((leaf) => ({
            key: leaf.key,
            defaultWidth: declaredSize(leaf.el.getAttribute('data-width')),
            minWidth: declaredSize(leaf.el.getAttribute('data-min-width')),
            maxWidth: declaredSize(leaf.el.getAttribute('data-max-width')),
        }));
        const sizes = calculateColumnSizes(available, columns, effectiveWidths(), () => DEFAULT_WIDTH, () => DEFAULT_MIN_WIDTH);
        lastLayout = columns;
        const next = new Map<string, number>();
        const bounds = new Map<string, Bounds>();
        scan.leaves.forEach((leaf, index) => {
            const px = sizes[index] ?? 0;
            const column = columns[index];
            next.set(leaf.key, px);
            bounds.set(leaf.key, {
                min: getMinWidth(column?.minWidth ?? DEFAULT_MIN_WIDTH, available),
                max: getMaxWidth(column?.maxWidth, available),
            });
            life.style(leaf.el, 'width', `${px}px`);
            styled.add(leaf.el);
        });
        const present = new Set(scan.leaves.map((leaf) => leaf.el));
        for (const el of [...styled]) {
            if (present.has(el)) continue;
            life.restoreStyles(el, ['width']);
            styled.delete(el);
        }
        lastPx = next;
        layoutBounds = bounds;
    }

    function resizeDetail(phase: 'start' | 'resize' | 'end', key: string, reason: ResizeReason): ColumnResizeDetail {
        return { phase, widths: new Map(lastPx), key, reason };
    }

    /**
     * Ask for one width. A refused request writes nothing. An accepted one is stored when uncontrolled, with
     * the source's resize rule (TableColumnLayout.resizeColumnWidth): columns to the left freeze at their pixels,
     * the resized column takes the width and columns to the right keep their declared size.
     */
    function requestWidth(key: string, width: number, reason: ResizeReason): boolean {
        // Not built for virtualised tables (pass 3): their widths belong to TableLayout, so a width request is refused.
        if (options.source) return false;
        if (options.onColumnResizeRequest?.({ key, width, reason }) === false) return false;
        if (options.columnWidths === undefined) {
            const bounds = layoutBounds.get(key) ?? { min: 0, max: Number.POSITIVE_INFINITY };
            const declared = (column: LayoutColumn): ColumnSize => defaultWidths().get(column.key) ?? column.defaultWidth ?? DEFAULT_WIDTH;
            uncontrolledWidths = new Map(resizeWidths(lastLayout, lastPx, key, width, bounds, declared));
        }
        applyLayout(scanned);
        return true;
    }

    // -----------------------------------------------------------------------
    // Machine owners. Each effect runs here; any DOM fact it needs is read and sent back as an event.
    // -----------------------------------------------------------------------

    const navOwner = createOwner(navigationMachine, { state: 'outside', context: { id: null, ordinal: 0 } as NavContext }, {
        owner: 'table',
        run: (effect: NavEffect) => runNavigation(effect),
    });
    const selectionOwner = createOwner(selectionMachine, { state: 'idle', context: {} }, {
        owner: 'table',
        run: (effect: SelectionEffect) => commitSelection(effect),
    });
    const sortOwner = createOwner(sortMachine, { state: 'idle', context: {} }, {
        owner: 'table',
        run: (effect: SortEffect) => commitSort(effect),
    });
    const resizeOwner = createOwner(resizeMachine, { state: 'idle', context: { column: null, pointerId: null, startX: 0, startWidth: 0, width: 0, sign: 1, bounds: { min: 0, max: Number.POSITIVE_INFINITY } } }, {
        owner: 'table',
        run: (effect: ResizeEffect) => runResize(effect),
    });
    const expansionOwner = createOwner(expansionMachine, { state: 'idle', context: {} }, {
        owner: 'table',
        run: (effect: ExpansionEffect) => commitExpansion(effect),
    });

    /**
     * Mounts a row of a virtualised table and gives its cells their roving state. The virtualizer mounts a row's cells in
     * a later pass, so the table refreshes after the reveal (virtualizer contract A-R2-4). A cell without a tabindex
     * cannot take focus, so the roving state is applied again to the new cells.
     */
    function revealRow(key: string): void {
        const source = options.source;
        if (!source) return;
        source.reveal(key);
        source.refresh();
        applyRoving(scanDom());
    }

    function runNavigation(effect: NavEffect): void {
        if (effect.type === 'release') return;
        let scan = scanDom();
        if (effect.type === 'roving') {
            applyRoving(scan);
            return;
        }
        let row = rowById(effect.id, scan) ?? scan.rows.find((candidate) => candidate.header && candidate.focusable);
        // A virtualised row outside the mounted window is mounted first (the virtualizer does so synchronously), then focused.
        if (row && options.source && !row.header && (row.el === null || row.cells.every((cell) => cell.el === null)) && row.key !== null) {
            revealRow(row.key);
            scan = scanDom();
            row = rowById(effect.id, scan) ?? row;
        }
        if (row && effect.ordinal === ON_ROW && !row.header) {
            row.el?.focus();
            retainFocused();
            return;
        }
        const cell = row?.cells[cellCovering(row, effect.ordinal)];
        cell?.el?.focus();
        retainFocused();
    }

    /** The keys the virtualizer must keep mounted, as last sent. A retain is a command with a pass, so it is sent on change only. */
    let retainedKeys = '';
    /**
     * Keeps the focused row and the focused cell mounted while they are out of view. A cell is a nested view of its row:
     * retaining the row alone keeps the row, and the cell leaves the mount with focus. The cell's key is the `data-ui-key`
     * the virtualizer writes on it, so no key is added to the model for it. A focused header is sticky already.
     */
    function retainFocused(): void {
        const source = options.source;
        if (!source) return;
        const focused = navOwner.snapshot.state === 'inside' ? navOwner.snapshot.context.id : null;
        const keys: string[] = [];
        if (focused !== null && !focused.startsWith('header:')) keys.push(focused);
        const active = doc.activeElement;
        const cellKey = active instanceof HTMLElement && root.contains(active) ? active.getAttribute('data-ui-key') : null;
        if (cellKey !== null && !keys.includes(cellKey)) keys.push(cellKey);
        const joined = keys.join('\n');
        if (joined === retainedKeys) return;
        retainedKeys = joined;
        source.retain(keys);
    }

    function commitSelection(effect: SelectionEffect): void {
        const { proposal, reason, event } = effect;
        if (options.onSelectionChange?.({ value: proposal.value, reason, originalEvent: event }) === false) return;
        if (options.selectedKeys === undefined) uncontrolledSelection = proposal.selection as Selection;
        anchor = proposal.anchor;
        cursor = proposal.cursor;
        options.onSelectionCommit?.({ value: proposal.value, reason });
        reconcile();
    }

    function commitSort(effect: SortEffect): void {
        if (options.onSortRequest?.({ value: effect.value, reason: effect.reason, originalEvent: effect.event }) === false) return;
        if (options.sortDescriptor === undefined) uncontrolledSort = effect.value;
        reconcile();
    }

    function commitExpansion(effect: ExpansionEffect): void {
        if (options.onExpandedRequest?.({ key: effect.key, value: effect.expanded, reason: effect.reason }) === false) return;
        if (options.expandedKeys === undefined) {
            if (effect.expanded) uncontrolledExpanded.add(effect.key);
            else uncontrolledExpanded.delete(effect.key);
        }
        options.onExpandedChange?.({ key: effect.key, value: effect.expanded, reason: effect.reason });
        reconcile();
    }

    function runResize(effect: ResizeEffect): void {
        switch (effect.type) {
            case 'resizeStep': {
                const scanNow = scanDom();
                scanned = scanNow;
                options.onColumnResize?.(resizeDetail('start', effect.column, 'keyboard'));
                if (requestWidth(effect.column, effect.width, 'keyboard')) options.onColumnResize?.(resizeDetail('resize', effect.column, 'keyboard'));
                options.onColumnResize?.(resizeDetail('end', effect.column, 'keyboard'));
                return;
            }
            case 'begin': {
                if (dragColumn && dragResizer) {
                    dragOrigin = new Map(uncontrolledWidths);
                    life.capture(dragResizer, effect.pointerId);
                    projectExtension(life, dragColumn, 'data-ui-resizing', 'true');
                }
                options.onColumnResize?.(resizeDetail('start', effect.column, 'pointer'));
                return;
            }
            case 'request': {
                const ok = requestWidth(effect.column, effect.width, 'pointer');
                resizeOwner.send({ type: 'RESULT', width: effect.width, accepted: ok });
                if (ok) options.onColumnResize?.(resizeDetail('resize', effect.column, 'pointer'));
                return;
            }
            case 'finish': {
                if (effect.cancel && effect.width !== effect.startWidth) {
                    if (options.columnWidths === undefined) uncontrolledWidths = new Map(dragOrigin);
                    applyLayout(scanned);
                }
                if (dragColumn) projectExtension(life, dragColumn, 'data-ui-resizing', null);
                dragColumn = null;
                dragResizer = null;
                options.onColumnResize?.(resizeDetail('end', effect.column, 'pointer'));
                return;
            }
            case 'release':
                return;
        }
    }

    // -----------------------------------------------------------------------
    // Selection, sort and expansion requests (the controller computes, the machine gates).
    // -----------------------------------------------------------------------

    function orderOf(): string[] {
        return scanned.rows.filter((row) => !row.header).map((row) => row.key as string);
    }
    function proposeSelection(next: SelectionResult, reason: SelectionReason, event: Event | undefined, nextAnchor: string | null, nextCursor: string | null): void {
        const proposal: SelectionProposal = {
            selection: next.selection,
            anchor: nextAnchor,
            cursor: nextCursor,
            value: selectionDetail(next.selection, orderOf()),
        };
        const message: SelectionEvent = { type: 'CHANGE', proposal, reason, changed: next.changed, event };
        selectionOwner.send(message);
    }

    /** Select one row. Shift extends a range in multiple mode; toggle or replace follow `selectionBehavior`. */
    function selectRow(element: HTMLElement, reason: SelectionReason, gesture: 'toggle' | 'replace' | 'extend', event?: Event): void {
        const key = element.getAttribute('data-ui-key');
        if (key === null) return;
        // Every body row in order, mounted or not: a range can then cover rows the virtualizer has not mounted.
        const rows = scanDom().rows.flatMap((row) => (row.header || row.key === null ? [] : [{ key: row.key, disabled: row.disabled }]));
        const disabled = disabledSet();
        const selectable = (k: string) => {
            const row = rows.find((candidate) => candidate.key === k);
            return !!row && !(row.disabled || disabled.has(k));
        };
        if (!selectable(key)) return;
        const order = rows.map((row) => row.key);
        const current = currentSelection();
        if (gesture === 'extend' && multiple()) {
            const range: RangeResult = extendSelection(policy(), current, anchor, cursor, key, order, selectable);
            proposeSelection(range, reason, event, range.anchor, key);
            return;
        }
        const result = applySelection(policy(), current, anchor, key, gesture, order, selectable);
        proposeSelection(result, reason, event, key, key);
    }

    function gestureFor(event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean } | undefined): 'toggle' | 'replace' | 'extend' {
        if (event?.shiftKey && multiple()) return 'extend';
        if (event?.ctrlKey || event?.metaKey || (options.selectionBehavior ?? 'toggle') === 'toggle') return 'toggle';
        return 'replace';
    }

    /**
     * The press policy of every visible body row, read from the last scan. It is the shared row policy
     * (`itemPolicy`, collection-model.ts), so a row's selection and action follow the same rules as grid-list.
     */
    function policyContext(scan: Scan = scanned): PolicyContext {
        const byKey = new Map<string, ModelEntry>();
        const order: string[] = [];
        for (const row of scan.rows) {
            if (row.header || row.key === null || row.hidden) continue;
            order.push(row.key);
            // A row that is not mounted has no element to read. Its disabled state comes from its source, and its link and
            // action are read once it is mounted.
            const el = row.el;
            byKey.set(row.key, {
                key: row.key,
                hostDisabled: el ? itemDisabled(el) : row.disabled,
                section: row.parent,
                rendered: el !== null,
                isLink: el !== null && el.querySelector('a[data-ui-part="link"]') !== null,
                hasActionAttribute: el?.hasAttribute('data-ui-action') === true,
            });
        }
        const snapshot: ModelSnapshot = { byKey, fullOrder: order, order };
        const behavior = options.selectionBehavior ?? 'toggle';
        return {
            options: {
                selectionMode: selectionMode(),
                selectionBehavior: behavior,
                disallowEmptySelection: options.disallowEmptySelection ?? false,
                disabledKeys: disabledSet(),
                disabledBehavior: disabledBehavior(),
                actions: false,
                linkBehavior: 'action',
                virtualFocus: undefined,
            },
            behavior,
            selection: currentSelection(),
            snapshot,
        };
    }

    /** Table presses: no release-to-select, selection on press start, actions on press (the grid-list press bridge). */
    const pressConfig: PressConfig = { pressUp: false, differentOrigin: false };

    /** Apply the intent `interpretPress` chose for a body row: select it with the gesture, or perform its action. */
    function applyIntent(element: HTMLElement, intent: 'select' | 'action' | null, reason: PressReason, gesture: 'toggle' | 'replace' | 'extend', event?: Event): void {
        if (intent === 'select') selectRow(element, reason, gesture, event);
        else if (intent === 'action') performAction(element, reason, event);
    }

    /** Dispatch `ui-action` for a row. The caller has already decided that the press is an action. */
    function performAction(element: HTMLElement, reason: PressReason, event?: Event): void {
        const key = element.getAttribute('data-ui-key');
        if (key === null) return;
        const keyboard = event as KeyboardEvent | undefined;
        const detail: ActionDetail = {
            key,
            reason,
            element,
            href: element.querySelector<HTMLAnchorElement>('a[data-ui-part="link"]')?.getAttribute('href') ?? null,
            shiftKey: !!keyboard?.shiftKey,
            ctrlKey: !!keyboard?.ctrlKey,
            metaKey: !!keyboard?.metaKey,
            altKey: !!keyboard?.altKey,
            originalEvent: event,
        };
        options.onAction?.(detail);
    }

    function sortable(column: HTMLElement): boolean {
        return column.hasAttribute('data-ui-sortable');
    }
    function sortColumn(column: HTMLElement, reason: SortReason, event?: Event): void {
        const key = column.getAttribute('data-ui-key') ?? '';
        const message: SortEvent = { type: 'SORT', column: key, sortable: sortable(column), current: sortOf(), reason, event };
        sortOwner.send(message);
    }

    /** Toggle one branch row through machine X. A leaf or an unchanged state is ignored there. */
    function toggleRow(key: string, expanded: boolean, reason: PressReason): void {
        const row = scanned.rows.find((candidate) => candidate.key === key);
        const message: ExpansionEvent = { type: 'TOGGLE', key, expanded, current: expandedSet().has(key), hasChildren: row?.hasChildren ?? false, reason };
        expansionOwner.send(message);
    }

    // -----------------------------------------------------------------------
    // Keyboard.
    // -----------------------------------------------------------------------

    function typeahead(target: HTMLElement, key: string, scan: Scan): boolean {
        cancelSearch?.();
        search += key.toLowerCase();
        cancelSearch = life.timeout(() => {
            search = '';
            cancelSearch = null;
        }, 1000);
        const pos = positionOf(target, scan);
        const fromRow = pos?.row ?? 0;
        // A fresh single letter starts from the row after the current one; a longer search starts at the current row.
        const index = typeaheadTarget(scan.rows, fromRow, search, search.length === 1);
        const row = scan.rows[index];
        if (!row) return false;
        const fromOrdinal = scan.rows[fromRow]?.cells[pos?.cell ?? 0]?.start ?? 0;
        const cell = row.cells[cellCovering(row, fromOrdinal)];
        if (!cell) return false;
        navOwner.send({ type: 'MOVE', id: row.id, ordinal: cell.start });
        return true;
    }

    function resizeStep(column: HTMLElement, key: 'ArrowLeft' | 'ArrowRight', scan: Scan): void {
        const name = column.getAttribute('data-ui-key') ?? '';
        const bounds = layoutBounds.get(name) ?? { min: 0, max: Number.POSITIVE_INFINITY };
        const from = lastPx.get(name) ?? column.getBoundingClientRect().width;
        const grow = moveForKey(key, 'horizontal', directionOf(root)) === 'next';
        const message: ResizeEvent = { type: 'STEP', column: name, from, grow, bounds };
        scanned = scan;
        resizeOwner.send(message);
    }

    /** A body row whose Enter key is down and waiting for its release. An action fires on key up (interpretPress). */
    let pendingEnter: HTMLElement | null = null;

    /**
     * Space and Enter on a body row. Enter that starts a drag does nothing else (GRID-LIST-004). Space selects on key down,
     * and Enter selects on key down only when the row has no action; an action fires when Enter is released.
     */
    function keyboardRow(row: HTMLElement, key: string, event: KeyboardEvent, scan: Scan): boolean {
        const source = dragSources.get(row);
        if (key === 'Enter' && source && event.altKey === (source.startKeys === 'Alt+Enter')) {
            source.handle.start('keyboard');
            return true;
        }
        const rowKey = row.getAttribute('data-ui-key');
        if (rowKey === null) return false;
        const policy = itemPolicy(policyContext(scan), rowKey);
        if (key === 'Enter' && policy.hasAction) {
            pendingEnter = row;
            return true;
        }
        const intent = interpretPress(policy, pressConfig, { phase: 'start', pointerType: 'keyboard', key, hadPrimary: policy.hasPrimaryAction });
        applyIntent(row, intent, 'keyboard', gestureFor(event), event);
        return true;
    }

    /** Apply one keyboard command on a focused cell or header. Returns true when the key was used. */
    function handleKey(target: HTMLElement, event: KeyboardEvent, scan: Scan): boolean {
        const key = event.key;
        if (target.matches(RESIZER)) {
            const column = target.closest<HTMLElement>(COLUMN);
            if (!column) return false;
            if (key === 'ArrowLeft' || key === 'ArrowRight') {
                resizeStep(column, key, scan);
                return true;
            }
            return handleKey(column, event, scan);
        }
        if (key === 'Escape' && (options.escapeKeyBehavior ?? 'clearSelection') === 'clearSelection' && selectionOn()) {
            const result = clearSelection(policy(), currentSelection());
            proposeSelection(result, 'escape', event, null, null);
            return result.changed;
        }
        if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'a' && multiple()) {
            proposeSelection(selectAll(policy(), currentSelection()), 'select-all', event, null, null);
            return true;
        }
        if (key === ' ' || key === 'Enter') {
            if (target.matches(COLUMN)) {
                sortColumn(target, 'keyboard', event);
                return true;
            }
            const row = target.closest<HTMLElement>('[data-ui-part="row"]');
            if (row) return keyboardRow(row, key, event, scan);
            return false;
        }
        if (navigationTab()) return false;
        const pos = positionOf(target, scan);
        const from = pos ? scan.rows[pos.row] : undefined;
        // Expansion keys act on the tree column of a branch row (useTableRow.ts:98-130). Other cases fall through to navigation.
        if (scan.treeColumn && from && from.key !== null && pos && from.cells[pos.cell]?.tree) {
            const rtl = directionOf(root) === 'rtl';
            const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
            const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
            if (key === expandKey && from.hasChildren && !from.expanded) {
                toggleRow(from.key, true, 'keyboard');
                return true;
            }
            if (key === collapseKey) {
                if (from.hasChildren && from.expanded) {
                    toggleRow(from.key, false, 'keyboard');
                    return true;
                }
                const parent = parentRow(scan.rows, from);
                if (!from.expanded && parent >= 0 && from.level > 1) {
                    const target = scan.rows[parent];
                    const treeCell = target?.cells.find((cell) => cell.tree) ?? target?.cells[0];
                    if (target && treeCell) navOwner.send({ type: 'MOVE', id: target.id, ordinal: treeCell.start });
                    return true;
                }
            }
        }
        if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey) return typeahead(target, key, scan);
        return moveFocus(target, key, event, scan);
    }

    /**
     * The page move of a virtualised table: the row one visible height away, measured from the layout (createListDelegate's
     * `pageBelow` and `pageAbove`, the rule the listbox and grid list use). Undefined for a static table, which pages by rows.
     */
    function pageTargetOf(scan: Scan): ((fromRow: number, forward: boolean) => number) | undefined {
        const source = options.source;
        if (!source) return undefined;
        const delegate = createListDelegate({
            entries: () => scan.rows.flatMap((row) => (row.header || row.key === null ? [] : [{ key: row.key, textValue: row.cells[0]?.text ?? '', disabled: !row.focusable }])),
            rect: (key) => source.rectOf(key),
            visible: () => source.visibleRect(),
            content: () => null,
            scrollable: () => true,
            layout: 'stack',
            orientation: 'vertical',
            direction: () => directionOf(root),
            disabledBehavior: disabledBehavior(),
        });
        return (fromRow, forward) => {
            const from = scan.rows[fromRow];
            if (!from || from.header || from.key === null) return -1;
            const key = forward ? delegate.pageBelow(from.key) : delegate.pageAbove(from.key);
            return key === null ? -1 : scan.rows.findIndex((row) => row.key === key);
        };
    }

    /** Move focus by arrows, Home/End, Ctrl+Home/End and PageUp/PageDown. RTL flips horizontal arrows. */
    function moveFocus(target: HTMLElement, key: string, event: KeyboardEvent, scan: Scan): boolean {
        const pos = positionOf(target, scan);
        if (!pos) return false;
        const destination = navigate(scan.rows, pos, key, { ctrl: event.ctrlKey || event.metaKey, direction: directionOf(root), page: PAGE, pageTarget: pageTargetOf(scan) });
        if (!destination) return false;
        const row = scan.rows[destination.row];
        if (!row) return false;
        // The row itself is a destination (ON_ROW): its ordinal is ON_ROW, so the focus lands on the row element.
        if (destination.cell === ON_ROW) {
            event.preventDefault();
            navOwner.send({ type: 'MOVE', id: row.id, ordinal: ON_ROW });
            return true;
        }
        const cell = row.cells[destination.cell];
        if (!cell) return false;
        event.preventDefault();
        navOwner.send({ type: 'MOVE', id: row.id, ordinal: cell.start });
        return true;
    }

    // -----------------------------------------------------------------------
    // Projection: the DOM writes every accepted scan implies.
    // -----------------------------------------------------------------------

    function applyRoving(scan: Scan): void {
        retainFocused();
        const target = navigationTab() ? null : focusTarget(scan);
        for (const row of scan.rows) {
            // A row that is not mounted has no element to project onto; the virtualizer mounts it when it is focused.
            for (const cell of row.cells) {
                if (cell.el === null) continue;
                const value = navigationTab() ? (row.disabled || row.hidden ? '-1' : '0') : cell.el === target ? '0' : '-1';
                life.attr(cell.el, 'tabindex', value);
            }
            if (row.el === null) continue;
            // A body row is a focus target of its own (ON_ROW). It takes the roving stop only when it holds the position.
            if (!row.header) life.attr(row.el, 'tabindex', navigationTab() ? null : row.el === target ? '0' : '-1');
            // A column resizer is a native tab stop of its own, outside the arrow path.
            if (row.header) for (const resizer of owned<HTMLElement>(row.el, RESIZER)) life.attr(resizer, 'tabindex', '0');
        }
    }

    function project(scan: Scan): void {
        const selection = currentSelection();
        const sort = sortOf();
        const selecting = selectionOn();
        life.attr(table, 'role', scan.treeColumn ? 'treegrid' : 'grid');
        life.attr(table, 'aria-multiselectable', selecting && multiple() ? 'true' : null);
        // A virtualised table states its full size, and every mounted row states its place in it. The scan lists every
        // row, so the position of a row the virtualizer has not mounted is still counted (header rows come first).
        life.attr(table, 'aria-rowcount', options.source ? String(scan.rows.length) : null);
        const bodyRows = scan.rows.filter((row) => !row.header);
        for (const [index, row] of scan.rows.entries()) {
            const rowEl = row.el;
            if (rowEl === null) continue;
            life.attr(rowEl, 'aria-rowindex', options.source ? String(index + 1) : null);
            if (row.header) {
                life.attr(rowEl, 'role', 'row');
                for (const cell of row.cells) {
                    const el = cell.el;
                    if (el === null) continue;
                    life.attr(el, 'role', 'columnheader');
                    if (cell.column === null) {
                        life.attr(el, 'aria-sort', null);
                        continue;
                    }
                    const isSortable = el.hasAttribute('data-ui-sortable');
                    // A sortable column that is not the sorted one reports aria-sort none (useTableColumnHeader.ts:93-95).
                    life.attr(el, 'aria-sort', isSortable ? (sort?.column === cell.column ? sort.direction : 'none') : null);
                    projectExtension(life, el, 'data-ui-resizing', dragColumn === el ? 'true' : null);
                }
                continue;
            }
            const selected = selecting && isSelected(selection, row.key as string);
            life.attr(rowEl, 'role', 'row');
            life.attr(rowEl, 'aria-selected', selecting ? (selected ? 'true' : 'false') : null);
            projectTokens(life, rowEl, [selected && 'selected', row.disabled && 'disabled']);
            life.attr(rowEl, 'aria-expanded', row.hasChildren ? (row.expanded ? 'true' : 'false') : null);
            life.attr(rowEl, 'aria-level', scan.treeColumn ? String(row.level) : null);
            const siblings = bodyRows.filter((candidate) => candidate.parent === row.parent);
            const position = siblings.indexOf(row) + 1;
            life.attr(rowEl, 'aria-posinset', scan.treeColumn ? String(position) : null);
            life.attr(rowEl, 'aria-setsize', scan.treeColumn ? String(siblings.length) : null);
            if (row.hidden) {
                life.attr(rowEl, 'hidden', '');
                hiddenWritten.add(rowEl);
            } else if (hiddenWritten.has(rowEl)) {
                life.attr(rowEl, 'hidden', null);
                hiddenWritten.delete(rowEl);
            }
            for (const cell of row.cells) {
                const el = cell.el;
                if (el === null) continue;
                const rowHeader = el.localName === 'th' && el.getAttribute('scope') === 'row';
                life.attr(el, 'role', rowHeader ? 'rowheader' : 'gridcell');
            }
        }
    }

    function syncPresses(scan: Scan): void {
        const wanted = new Set<HTMLElement>();
        for (const leaf of scan.leaves) if (sortable(leaf.el)) wanted.add(leaf.el);
        for (const row of scan.rows) if (!row.header && row.el !== null) wanted.add(row.el);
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

    /** Whether a row's press had a primary action when it started (grid-list's `hadPrimary`), kept until the press ends. */
    const pressStartPrimary = new Map<HTMLElement, boolean>();

    function pressOptions(el: HTMLElement): PressOptions {
        return {
            accepts: (event) => acceptsPress(el, event),
            onPhase: (detail: PressDetail) => {
                if (el.matches(COLUMN) || detail.phase !== 'start') return;
                const key = el.getAttribute('data-ui-key');
                if (key === null) return;
                const policy = itemPolicy(policyContext(), key);
                pressStartPrimary.set(el, policy.hasPrimaryAction);
                // A mouse selects on press start unless its press is the primary action (interpretPress, press start).
                const intent = interpretPress(policy, pressConfig, { phase: 'start', pointerType: detail.pointerType, hadPrimary: policy.hasPrimaryAction });
                applyIntent(el, intent, reasonOf(detail.pointerType), gestureFor(detail), undefined);
            },
            onActivate: (detail: ActivationDetail) => {
                const { pointerType, originalEvent } = detail;
                if (el.matches(COLUMN)) {
                    sortColumn(el, reasonOf(pointerType), originalEvent);
                    return;
                }
                const key = el.getAttribute('data-ui-key');
                if (key === null) return;
                const policy = itemPolicy(policyContext(), key);
                const hadPrimary = pressStartPrimary.get(el) ?? policy.hasPrimaryAction;
                pressStartPrimary.delete(el);
                const intent = interpretPress(policy, pressConfig, { phase: 'press', pointerType, hadPrimary });
                applyIntent(el, intent, reasonOf(pointerType), gestureFor(originalEvent as MouseEvent | undefined), originalEvent);
            },
        };
    }

    /** One loader per load-more row (grid-list's loader machine, `loaderMachine`). */
    function syncLoaders(scan: Scan): void {
        const present = new Set(scan.loaders);
        for (const [el, entry] of loaders) {
            if (present.has(el)) continue;
            entry.scope?.destroy();
            entry.owner.send({ type: 'DESTROY' });
            entry.owner.stop();
            loaders.delete(el);
        }
        const signature = scan.rows.map((row) => row.id).join('\n');
        for (const el of scan.loaders) {
            let entry = loaders.get(el);
            if (!entry) {
                // Effects run only after the entry is stored below, so the closure reads it through `slot`.
                const slot: { entry?: LoaderEntry } = {};
                const owner: LoaderOwner = createOwner(
                    loaderMachine,
                    { state: 'off', context: { loading: false, scrollOffset: 1, epoch: 0, signature: '', element: false, visible: false } },
                    {
                        owner: 'table',
                        run: (effect: LoaderEffect) => {
                            if (slot.entry) runLoader(el, slot.entry, effect);
                        },
                    },
                );
                entry = { owner, scope: null };
                slot.entry = entry;
                loaders.set(el, entry);
                owner.send({ type: 'ELEMENT', present: true });
            }
            entry.owner.send({ type: 'OPTIONS', loading: options.loading === true, scrollOffset: options.scrollOffset ?? 1 });
            entry.owner.send({ type: 'KEYS', signature });
            life.attr(el, 'aria-busy', options.loading === true ? 'true' : null);
        }
    }

    function runLoader(el: HTMLElement, entry: LoaderEntry, effect: LoaderEffect): void {
        switch (effect.type) {
            case 'observe': {
                entry.scope?.destroy();
                const scope = life.child('table-sentinel');
                const epoch = entry.owner.snapshot.context.epoch;
                entry.scope = scope;
                observeSentinel(scope, el, {
                    scrollOffset: entry.owner.snapshot.context.scrollOffset,
                    onChange: (visible) => entry.owner.send({ type: 'INTERSECT', visible, epoch }),
                });
                return;
            }
            case 'unobserve':
                entry.scope?.destroy();
                entry.scope = null;
                return;
            case 'emit': {
                const detail: LoadMoreDetail = { reason: 'sentinel', direction: el.getAttribute('data-ui-direction') === 'start' ? 'start' : 'end' };
                options.onLoadMore?.(detail);
                return;
            }
            case 'release':
                return;
        }
    }

    /** Re-read the DOM and bring every owned write up to date. Safe to call at any time. */
    function reconcile(): void {
        if (!life.alive) return;
        const scan = scanDom();
        scanned = scan;
        project(scan);
        syncPresses(scan);
        syncLoaders(scan);
        applyLayout(scan);
        applyRoving(scan);
        syncDrag(scan);
        // A host reorder or removal can take focus with it. Put focus back on the same row identity.
        const active = doc.activeElement;
        if (active === null || active === doc.body) navOwner.send({ type: 'RESTORE' });
    }

    // -----------------------------------------------------------------------
    // Listeners.
    // -----------------------------------------------------------------------

    // -----------------------------------------------------------------------
    // Drag and drop (TABLE-010). Each body row is a drag source and the table is one drop target, both registered
    // through the shared dnd.ts module, as grid-list does. The controller never moves a row: an accepted drop is
    // the host's to apply, and a refused one changes nothing.
    // -----------------------------------------------------------------------

    interface DragEntry {
        readonly handle: DragSourceHandle;
        readonly startKeys: 'Enter' | 'Alt+Enter';
        readonly sig: string;
    }
    const dragSources = new Map<HTMLElement, DragEntry>();
    let dropEntry: { readonly handle: DropTargetHandle; readonly sig: string } | null = null;
    const dragSession = observeDragSession(life, doc);

    function draggable(): boolean {
        // Drag and drop is not composed with the virtualizer in pass 3: a virtualised table's rows are not drag sources.
        if (options.source) return false;
        const dnd = options.dragAndDrop;
        return !!dnd?.getItems && !dnd.disabled;
    }
    function dropRoutes(): readonly DropRoute[] {
        return options.dragAndDrop?.routes ?? [];
    }
    function rowKeyOf(el: HTMLElement): string {
        return el.getAttribute('data-ui-key') ?? '';
    }
    /** The keys a drag from `el` carries: every selected visible row when `el` is selected in a multiple selection. */
    function keysFor(el: HTMLElement): ReadonlySet<string> {
        const key = rowKeyOf(el);
        const selection = currentSelection();
        const selected = (k: string) => selection === 'all' || selection.has(k);
        if (multiple() && selected(key)) {
            return new Set(scanned.rows.filter((row) => !row.header && row.key !== null && !row.hidden && selected(row.key)).map((row) => row.key as string));
        }
        return new Set([key]);
    }
    /** Whether the row with `key` is in the host's DOM and visible now. A drop onto anything else is stale. */
    function present(key: string): boolean {
        return scanDom().rows.some((row) => !row.header && row.key === key && !row.hidden);
    }

    function sourceSpec(el: HTMLElement, startKeys: 'Enter' | 'Alt+Enter'): DragSourceSpec {
        return {
            element: el,
            disabled: !!options.dragAndDrop?.disabled,
            getItems: () => [...(options.dragAndDrop?.getItems?.(keysFor(el)) ?? [])],
            getAllowedDropOperations: () => [...(options.dragAndDrop?.getAllowedDropOperations?.() ?? (['move', 'copy', 'link'] as DropOperation[]))],
            keys: () => keysFor(el),
            startKeys,
            draggedElements: () => [...keysFor(el)].map((k) => scanned.rows.find((row) => row.key === k)?.el).filter((x): x is HTMLElement => !!x),
            onDragStart: (detail) => options.onDragStart?.({ ...detail, key: rowKeyOf(el), element: el, keys: detail.keys ?? keysFor(el) }),
            onDragMove: (detail) => options.onDragMove?.({ ...detail, key: rowKeyOf(el), element: el, keys: detail.keys ?? keysFor(el) }),
            onDragEnd: (detail) => options.onDragEnd?.({ ...detail, key: rowKeyOf(el), element: el, keys: detail.keys ?? new Set([rowKeyOf(el)]) }),
        };
    }

    function targetSpec(): DropTargetSpec {
        const dnd = options.dragAndDrop;
        const snapshotNow = (): ModelSnapshot => policyContext().snapshot;
        const rowEl = (key: string): HTMLElement | undefined => scanned.rows.find((row) => !row.header && row.key === key)?.el ?? undefined;
        const label = (target: DropTarget): string => {
            const m = dndMessagesFor(localeOf(root));
            const locale = localeOf(root);
            const order = snapshotNow().order;
            const text = (k: string): string => scanned.rows.find((row) => row.key === k)?.cells[0]?.text ?? k;
            if (target.type === 'root') return m.dropOnRoot;
            const at = order.indexOf(target.key);
            if (target.dropPosition === 'on') return formatMessage(m.dropOnItem, { itemText: text(target.key) }, locale);
            if (target.dropPosition === 'before') {
                const previous = at > 0 ? (order[at - 1] as string) : null;
                return previous === null
                    ? formatMessage(m.insertBefore, { itemText: text(target.key) }, locale)
                    : formatMessage(m.insertBetween, { beforeItemText: text(previous), afterItemText: text(target.key) }, locale);
            }
            const next = at >= 0 && at < order.length - 1 ? (order[at + 1] as string) : null;
            return next === null
                ? formatMessage(m.insertAfter, { itemText: text(target.key) }, locale)
                : formatMessage(m.insertBetween, { beforeItemText: text(target.key), afterItemText: text(next) }, locale);
        };
        return {
            element: root,
            disabled: !!dnd?.disabled,
            acceptedDragTypes: dnd?.acceptedDragTypes ?? 'all',
            getDropOperation: (types, allowed, target) => {
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                return eligibleDropOperation({ dragAndDrop: options.dragAndDrop, snapshot: snapshotNow() }, types, allowed, target, {
                    isInternal: internal,
                    keys: internal ? info.keys : null,
                });
            },
            ...(dnd?.shouldAcceptItemDrop
                ? { acceptsItemDrop: (target: ItemDropTarget, types: DragTypes) => options.dragAndDrop?.shouldAcceptItemDrop?.(target, types) ?? true }
                : {}),
            ...(dnd?.dropActivateDelay !== undefined ? { dropActivateDelay: dnd.dropActivateDelay } : {}),
            collection: {
                targets: () => dropTargets(snapshotNow().order),
                has: (target) => target.type === 'root' || present(target.key),
                reveal: (target) => (target.type === 'root' ? root : (rowEl(target.key) ?? null)),
                label,
                orientation: 'vertical',
                targetAtPoint: (x, y, isValid) => {
                    const target = dropTargetAtPoint(
                        snapshotNow().order,
                        (key) => rowEl(key)?.getBoundingClientRect() ?? null,
                        x,
                        y,
                        isValid,
                        'stack',
                        'vertical',
                        directionOf(root),
                    );
                    if (isValid(target)) return target;
                    return isValid({ type: 'root' }) ? { type: 'root' } : null;
                },
                initialTarget: (_types, isValid) => {
                    // A keyboard drag starts after the focused row, or after the last selected row (grid-list's initialTarget).
                    const snap = snapshotNow();
                    const selection = currentSelection();
                    const selectedKey = (k: string) => selection === 'all' || selection.has(k);
                    const focused = navOwner.snapshot.context.id;
                    let key: string | null = focused !== null && snap.order.includes(focused) ? focused : null;
                    let position: 'before' | 'after' = 'after';
                    if (key !== null && selectedKey(key)) {
                        const selected = snap.order.filter(selectedKey);
                        if (selected.length > 1 && selected[0] === key) position = 'before';
                        else key = selected.at(-1) ?? key;
                    }
                    if (key === null) key = snap.order.filter(selectedKey).at(-1) ?? null;
                    if (key === null) return null;
                    const target: DropTarget = { type: 'item', key, dropPosition: position };
                    return isValid(target) ? target : null;
                },
            },
            onDropEnter: (detail) => options.onDropEnter?.(detail),
            onDropMove: (detail) => options.onDropMove?.(detail),
            onDropExit: (detail) => options.onDropExit?.(detail),
            onDropActivate: (detail) => options.onDropActivate?.(detail),
            onDrop: (incoming: DropRequest) => {
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                // A keyboard or virtual drop reaches the module without the source's identity; the session supplies it.
                const request: DropRequest = internal && !incoming.isInternal ? { ...incoming, isInternal: true, keys: info.keys } : incoming;
                // A target whose row has been removed or hidden since it was chosen is stale, so the drop is refused.
                if (request.target.type === 'item' && !present(request.target.key)) return false;
                const handlers: DropHandlers = {};
                const noop = (): void => undefined;
                const names: Record<DropRoute, keyof DropHandlers> = {
                    drop: 'onDrop',
                    reorder: 'onReorder',
                    move: 'onMove',
                    insert: 'onInsert',
                    itemDrop: 'onItemDrop',
                    rootDrop: 'onRootDrop',
                };
                for (const route of dropRoutes()) handlers[names[route]] = noop;
                const parent = request.target.type === 'item' ? sameParent(snapshotNow(), request.target, request.keys) : true;
                const route = routeDrop(request, handlers, parent);
                if (route === null) return false;
                return options.onDrop?.({ ...request, route }) !== false;
            },
        };
    }

    /** Bring the drag sources and the drop target in line with the rows and the options. Rebuilt only when their signature changes. */
    function syncDrag(scan: Scan): void {
        const wanted = new Map<HTMLElement, 'Enter' | 'Alt+Enter'>();
        if (draggable()) {
            const policy = policyContext(scan);
            for (const row of scan.rows) {
                if (row.header || row.key === null || row.hidden || row.el === null) continue;
                // A row with an action drags on Alt+Enter, so Enter can still activate it (grid-list's startKeys).
                const startKeys = itemPolicy(policy, row.key).hasAction ? 'Alt+Enter' : 'Enter';
                wanted.set(row.el, startKeys);
            }
        }
        for (const [el, entry] of [...dragSources]) {
            if (wanted.has(el)) continue;
            entry.handle.destroy();
            dragSources.delete(el);
        }
        for (const [el, startKeys] of wanted) {
            const sig = `${startKeys}|${!!options.dragAndDrop?.disabled}`;
            const entry = dragSources.get(el);
            if (entry && entry.sig === sig) continue;
            entry?.handle.destroy();
            dragSources.set(el, { handle: registerDragSource(life, sourceSpec(el, startKeys)), startKeys, sig });
        }
        const dnd = options.dragAndDrop;
        const routes = dropRoutes();
        if (dnd && routes.length > 0) {
            const sig = `${!!dnd.disabled}|${dnd.acceptedDragTypes === 'all' ? 'all' : String(dnd.acceptedDragTypes)}|${dnd.dropActivateDelay}|${routes.join(',')}`;
            if (!dropEntry || dropEntry.sig !== sig) {
                dropEntry?.handle.destroy();
                dropEntry = { handle: registerDropTarget(life, targetSpec()), sig };
            }
        } else if (dropEntry) {
            dropEntry.handle.destroy();
            dropEntry = null;
        }
    }

    life.listen(root, 'focusin', (event) => {
        const el = focusableOwned(event.target);
        if (!el) return;
        const scan = scanDom();
        const pos = positionOf(el, scan);
        const row = pos ? scan.rows[pos.row] : undefined;
        const cell = row?.cells[pos?.cell ?? 0];
        if (!row || !cell) return;
        navOwner.send({ type: 'FOCUS', id: row.id, ordinal: cell.start });
        applyRoving(scan);
    });
    life.listen(root, 'focusout', (event) => {
        const next = (event as FocusEvent).relatedTarget;
        // Moving focus to an element outside the grid ends the session. A focused cell that a
        // host removes or moves fires no such move, so the reorder can still restore focus.
        if (next instanceof Element && !root.contains(next)) navOwner.send({ type: 'LEAVE' });
    });
    life.listen(doc, 'pointerdown', (event) => {
        if (!(event.target instanceof Node) || !root.contains(event.target)) navOwner.send({ type: 'LEAVE' });
    });
    life.listen(root, 'keydown', (event) => {
        const target = focusableOwned(event.target);
        const key = event as KeyboardEvent;
        // Alt+Enter is the only Alt key a grid uses: it starts a drag from a row that has an action.
        if (!target || key.isComposing || (key.altKey && key.key !== 'Enter')) return;
        // While a drag session runs, the shared module owns the keys (arrows move the target, Enter drops, Escape cancels).
        if (dragSession().active) return;
        if (handleKey(target, key, scanDom())) key.preventDefault();
    });
    life.listen(root, 'keyup', (event) => {
        const key = event as KeyboardEvent;
        if (key.key !== 'Enter' || pendingEnter === null) return;
        const row = pendingEnter;
        pendingEnter = null;
        if (!row.contains(key.target as Node)) return;
        const rowKey = row.getAttribute('data-ui-key');
        if (rowKey === null) return;
        const policy = itemPolicy(policyContext(), rowKey);
        const intent = interpretPress(policy, pressConfig, { phase: 'press', pointerType: 'keyboard', key: 'Enter', hadPrimary: policy.hasPrimaryAction });
        applyIntent(row, intent, 'keyboard', 'toggle', key);
    });
    life.listen(root, 'pointerdown', (event) => {
        const pointer = event as PointerEvent;
        const resizer = pointer.target instanceof Element ? pointer.target.closest<HTMLElement>(RESIZER) : null;
        if (!resizer || boundaryOf(resizer, root) !== root || pointer.button !== 0) return;
        const column = resizer.closest<HTMLElement>(COLUMN);
        const name = column?.getAttribute('data-ui-key') ?? null;
        if (!column || name === null) return;
        dragColumn = column;
        dragResizer = resizer;
        const bounds = layoutBounds.get(name) ?? { min: 0, max: Number.POSITIVE_INFINITY };
        const message: ResizeEvent = {
            type: 'START',
            column: name,
            pointerId: pointer.pointerId,
            startX: pointer.clientX,
            startWidth: lastPx.get(name) ?? resizer.getBoundingClientRect().width,
            sign: directionOf(root) === 'rtl' ? -1 : 1,
            bounds,
        };
        resizeOwner.send(message);
        if (resizeOwner.snapshot.state !== 'dragging') {
            dragColumn = null;
            dragResizer = null;
        }
    });
    life.listen(root, 'pointermove', (event) => {
        const pointer = event as PointerEvent;
        if (resizeOwner.snapshot.state !== 'dragging') return;
        resizeOwner.send({ type: 'MOVE', pointerId: pointer.pointerId, clientX: pointer.clientX });
    });
    life.listen(root, 'pointerup', (event) => {
        if (resizeOwner.snapshot.state === 'dragging') resizeOwner.send({ type: 'END', pointerId: (event as PointerEvent).pointerId, cancel: false });
    });
    life.listen(root, 'pointercancel', (event) => {
        if (resizeOwner.snapshot.state === 'dragging') resizeOwner.send({ type: 'END', pointerId: (event as PointerEvent).pointerId, cancel: true });
    });
    life.defer(() => {
        // Teardown: stop every owner so no machine outlives the controller. No notice is sent while tearing down.
        navOwner.stop();
        selectionOwner.stop();
        sortOwner.stop();
        resizeOwner.stop();
        expansionOwner.stop();
        for (const entry of loaders.values()) {
            entry.scope?.destroy();
            entry.owner.stop();
        }
        loaders.clear();
    });

    const observer = new MutationObserver(() => reconcile());
    observer.observe(root, { childList: true, subtree: true });
    life.observe(observer);
    // The container's width is shared out among the columns, so a change of width lays them out again. The
    // container is observed rather than the table: the table's own width follows the column widths written into it,
    // and observing it would feed the layout back into itself.
    const sizer = new ResizeObserver(() => {
        if (containerWidth() !== layoutWidth) applyLayout(scanned);
    });
    sizer.observe(containerElement());
    life.observe(sizer);

    reconcile();

    const handle: TableHandle = {
        update(next) {
            // Static and virtualised tables differ in what their grid is (a `table` part, or the viewport), so the change is refused.
            if ((next.source !== undefined) !== (initial.source !== undefined)) {
                throw new Error('a table cannot change between static and virtualised: its source is fixed when it is attached');
            }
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
            let scan = scanDom();
            let row = scan.rows.find((candidate) => (key === null ? candidate.header : candidate.key === key));
            if (row && options.source && !row.header && row.el === null && row.key !== null) {
                revealRow(row.key);
                scan = scanDom();
                row = scan.rows.find((candidate) => candidate.key === key);
            }
            const el = row?.cells[cell]?.el ?? row?.cells[0]?.el;
            if (!el) return false;
            el.focus();
            retainFocused();
            return doc.activeElement === el;
        },
        get focusedKey() {
            const id = navOwner.snapshot.context.id;
            return id === null || id.startsWith('header:') ? null : id;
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
        get expandedKeys() {
            return new Set(expandedSet());
        },
    };
    return handle;
}

