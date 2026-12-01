/**
 * Pure grid geometry for the Table controller: spans, column ordinals, keyboard moves,
 * tree visibility and typeahead. The controller reads the DOM once per change and passes
 * plain `GridRow` descriptors here, so every function in this module can be read and
 * reasoned about without a browser.
 *
 * A cell covers a run of column ordinals. A body cell with `colspan="2"` covers two
 * ordinals, and a vertical move keeps the ordinal the cell started on (TableKeyboardDelegate
 * uses the column index the same way, `TableKeyboardDelegate.ts:29-81`).
 */
import { type Direction, moveForKey, moveIndex } from '../../internal/navigation';

export interface GridCell {
    /** The focus target: a body cell, a header column or a header group. Null for a cell of a row that is not mounted. */
    readonly el: HTMLElement | null;
    /** The first column ordinal the cell covers. */
    readonly start: number;
    /** How many ordinals it covers (`colspan`). */
    readonly span: number;
    /** The column key of a leaf column header, otherwise null. */
    readonly column: string | null;
    /** Whether this cell is the tree column's cell (the one expansion keys act on). */
    readonly tree: boolean;
    /** The cell's text, used by typeahead. */
    readonly text: string;
}

export interface GridRow {
    /** A stable identity: the row key, or `header:<index>` for a header row. */
    readonly id: string;
    /** The host key of a body row, null for a header row. */
    readonly key: string | null;
    /** The row's element. Null for a row of a virtualised table that is not mounted. */
    readonly el: HTMLElement | null;
    readonly header: boolean;
    readonly cells: readonly GridCell[];
    readonly disabled: boolean;
    /** Whether arrow, page and typeahead moves may land on this row. */
    readonly focusable: boolean;
    /** The parent row key, when the row is a child. */
    readonly parent: string | null;
    readonly hasChildren: boolean;
    /** Depth from the root: 1 for a root row. Header rows are 1. */
    readonly level: number;
    readonly expanded: boolean;
    /** True while an ancestor is collapsed. A hidden row takes no part in navigation. */
    readonly hidden: boolean;
}

export interface Pos {
    readonly row: number;
    readonly cell: number;
}

/** The cell index in `row` that covers `ordinal`; falls back to the nearest cell before it. */
export function cellCovering(row: GridRow, ordinal: number): number {
    let found = -1;
    row.cells.forEach((cell, index) => {
        if (cell.start <= ordinal && ordinal < cell.start + cell.span) found = index;
    });
    if (found >= 0) return found;
    let last = 0;
    row.cells.forEach((cell, index) => {
        if (cell.start <= ordinal) last = index;
    });
    return last;
}

/** The cell index of the leaf column with `key` in `row`, or -1. */
export function cellOfColumn(row: GridRow, key: string): number {
    return row.cells.findIndex((cell) => cell.column === key);
}

export interface MoveOptions {
    readonly ctrl: boolean;
    readonly direction: Direction;
    readonly page: number;
    /**
     * The row index one page away from `fromRow`, or -1 when there is none. A virtualised table measures the page from
     * the layout, so the rows it has not mounted count too. Without it, a page is `page` rows.
     */
    readonly pageTarget?: (fromRow: number, forward: boolean) => number;
}

/**
 * The cell value that means "the body row itself". A row is a focus target of its own. The
 * source's table keyboard delegate is built without a focus mode, so it uses `row`
 * (useTable.ts:79-88 and GridKeyboardDelegate.ts:72), and the focus moves onto the row when a
 * horizontal arrow runs past the end of it (GridKeyboardDelegate.ts:264-266, 305-307).
 */
export const ON_ROW = -1;

/**
 * The destination of a navigation key from `from`, or null when the key does not move focus.
 *
 * Horizontal arrows on a body cell step through the row. Past its last (or first) cell the focus
 * moves onto the row itself, and the next arrow enters the first (or last) cell of that row. They
 * never wrap to another row. A header row does wrap: past its last column comes its first, and
 * back again (TableKeyboardDelegate.ts:87-123, `findNextColumnKey` and `findPreviousColumnKey`).
 * Vertical arrows and PageUp/PageDown skip unavailable rows and keep the column ordinal, or stay on
 * the row when the focus is on it. Home and End move within the row, or to the first or last body
 * row when the focus is on a row. Ctrl+Home and Ctrl+End move to the first or last available row.
 */
export function navigate(rows: readonly GridRow[], from: Pos, key: string, options: MoveOptions): Pos | null {
    const row = rows[from.row];
    if (!row) return null;
    const onRow = from.cell === ON_ROW;
    const cell = onRow ? undefined : row.cells[from.cell];
    if (!onRow && !cell) return null;
    const available = (index: number) => rows[index]?.focusable === true;
    const bodyAvailable = (index: number) => available(index) && rows[index]?.header === false;
    const ordinal = cell ? cell.start : ON_ROW;
    const vertical = moveForKey(key, 'vertical', options.direction);
    const horizontal = moveForKey(key, 'horizontal', options.direction);
    if (key === 'Home' || key === 'End') {
        const edge = key === 'Home' ? 'first' : 'last';
        if (options.ctrl) {
            const target = moveIndex(rows.length, -1, edge, available);
            const destination = rows[target];
            if (!destination) return null;
            if (onRow) return { row: target, cell: ON_ROW };
            return { row: target, cell: key === 'Home' ? 0 : destination.cells.length - 1 };
        }
        if (onRow) {
            // From a row, Home and End go to the first or last body row (GridKeyboardDelegate.ts:336, 373).
            const target = moveIndex(rows.length, -1, edge, bodyAvailable);
            return target < 0 ? null : { row: target, cell: ON_ROW };
        }
        return { row: from.row, cell: key === 'Home' ? 0 : row.cells.length - 1 };
    }
    if (key === 'PageDown' || key === 'PageUp') {
        const target = options.pageTarget
            ? options.pageTarget(from.row, key === 'PageDown')
            : moveIndex(rows.length, from.row, key === 'PageDown' ? 'pageNext' : 'pagePrevious', available, { page: options.page });
        const destination = rows[target];
        if (!destination) return null;
        return { row: target, cell: onRow ? ON_ROW : cellCovering(destination, ordinal) };
    }
    if (vertical === 'next' || vertical === 'previous') {
        const target = moveIndex(rows.length, from.row, vertical, available);
        const destination = rows[target];
        if (!destination) return null;
        return { row: target, cell: onRow ? ON_ROW : cellCovering(destination, ordinal) };
    }
    if (horizontal === 'next' || horizontal === 'previous') {
        const forward = horizontal === 'next';
        if (onRow) {
            // Right enters the first cell (the last in RTL, where the mapping has already flipped the key).
            if (row.cells.length === 0) return null;
            return { row: from.row, cell: forward ? 0 : row.cells.length - 1 };
        }
        const count = row.cells.length;
        const target = from.cell + (forward ? 1 : -1);
        if (row.header) {
            // A header row wraps (TableKeyboardDelegate.ts:87-123). One column has nowhere to go.
            if (count < 2) return null;
            return { row: from.row, cell: (target + count) % count };
        }
        if (target >= 0 && target < count) return { row: from.row, cell: target };
        return { row: from.row, cell: ON_ROW };
    }
    return null;
}

/**
 * Typeahead: the first body row whose first cell text starts with `search`, searching from
 * `fromRow` (TableKeyboardDelegate.ts:157-211). A repeated single character moves past the
 * current row to the next match.
 */
export function typeaheadTarget(rows: readonly GridRow[], fromRow: number, search: string, repeat: boolean): number {
    const offset = repeat ? 1 : 0;
    for (let step = 0; step < rows.length; step++) {
        const index = (fromRow + offset + step) % rows.length;
        const row = rows[index];
        const first = row?.cells[0];
        if (!row || row.key === null || !row.focusable || !first) continue;
        if (first.text.toLowerCase().startsWith(search)) return index;
    }
    return -1;
}

/** The index of the parent row of `row` in `rows`, or -1 when there is none in the grid. */
export function parentRow(rows: readonly GridRow[], row: GridRow): number {
    if (row.parent === null) return -1;
    return rows.findIndex((candidate) => candidate.key === row.parent);
}

/**
 * Hidden state for every body row: a row is hidden when any ancestor is collapsed. An
 * ancestor that is not in the grid (its children are lazy and not loaded) hides nothing.
 */
export function hiddenRows(
    entries: readonly { key: string | null; parent: string | null; expanded: boolean }[],
): Set<string> {
    const byKey = new Map(entries.filter((entry) => entry.key !== null).map((entry) => [entry.key as string, entry]));
    const hidden = new Set<string>();
    for (const entry of entries) {
        if (entry.key === null) continue;
        let parent = entry.parent;
        const seen = new Set<string>();
        while (parent !== null && !seen.has(parent)) {
            seen.add(parent);
            const owner = byKey.get(parent);
            if (!owner) break;
            if (!owner.expanded) {
                hidden.add(entry.key);
                break;
            }
            parent = owner.parent;
        }
    }
    return hidden;
}
