/**
 * Column width layout, ported from React Aria's `TableColumnLayout` and `TableUtils`
 * at commit aadf9e27 (react-stately/src/table/TableUtils.ts and TableColumnLayout.ts).
 *
 * A column size is a CSS pixel number, a percentage of the table width (`'30%'`), or a
 * flexible share (`'2fr'`, or a bare unitless string). Numbers and percentages are
 * static: they take their size and do not flex. Flexible columns share what is left
 * over in proportion to their factor, and a column never falls below its minimum or
 * rises above its maximum while it flexes (TableUtils.ts:200-260).
 *
 * This module is pure. It takes plain values and returns pixel widths, so the controller
 * can read the table width from the DOM and write the result. Nothing here touches `document`.
 */

export type ColumnSize = number | string;
export type ColumnStaticSize = number | string;

/** The default width of a column with no declared size (TableColumnLayout.ts:32). */
export const DEFAULT_WIDTH: ColumnSize = '1fr';
/** The default minimum width in CSS pixels (TableColumnLayout.ts:33). */
export const DEFAULT_MIN_WIDTH = 75;

/** Numbers and percentages are static; `fr` and unitless strings are dynamic (TableUtils.ts:17-19). */
export function isStatic(width?: ColumnSize | null): boolean {
    return width != null && (!Number.isNaN(Number(width)) || /^(\d+)(?=%$)/.test(String(width)));
}

/** The factor of a flexible size. An unparseable value defaults to `1` (TableUtils.ts:21-37). */
export function parseFractionalUnit(width?: ColumnSize | null): number {
    if (!width || typeof width === 'number') return 1;
    const match = /^(.+)(?=fr$)/.exec(width);
    if (!match) return 1;
    return Number.parseFloat(match[0]);
}

/** A static size in pixels. A percentage resolves against the table width (TableUtils.ts:39-48). */
export function parseStaticWidth(width: ColumnSize, tableWidth: number): number {
    if (typeof width === 'string') {
        const match = /^(\d+)(?=%$)/.exec(width);
        if (!match) throw new Error('Only percentages or numbers are supported for static column widths');
        return tableWidth * (Number.parseFloat(match[0]) / 100);
    }
    return width;
}

/** The maximum width. Without one the source uses `Number.MAX_SAFE_INTEGER` (TableUtils.ts:50-55). */
export function getMaxWidth(maxWidth: ColumnStaticSize | null | undefined, tableWidth: number): number {
    return maxWidth != null ? parseStaticWidth(maxWidth, tableWidth) : Number.MAX_SAFE_INTEGER;
}

/** The minimum width. A missing minimum resolves to zero here; callers pass the default (TableUtils.ts:58-60). */
export function getMinWidth(minWidth: ColumnStaticSize | null | undefined, tableWidth: number): number {
    return minWidth != null ? parseStaticWidth(minWidth, tableWidth) : 0;
}

export interface LayoutColumn {
    readonly key: string;
    /** The declared `width` (controlled) is applied by the caller through `changed`. */
    readonly width?: ColumnSize | null;
    /** The declared default size, used when `changed` does not name the column. */
    readonly defaultWidth?: ColumnSize | null;
    readonly minWidth?: ColumnStaticSize | null;
    readonly maxWidth?: ColumnStaticSize | null;
}

interface FlexItem {
    frozen: boolean;
    baseSize: number;
    hypotheticalMainSize: number;
    min: number;
    max: number;
    flex: number;
    targetMainSize: number;
    violation: number;
}

/**
 * Round floats that sum to an integer so the rounded integers keep the same sum
 * (TableUtils.ts:274-292). Each step rounds the running total, not the single value.
 */
function cascadeRounding(items: readonly FlexItem[]): number[] {
    let fpTotal = 0;
    let intTotal = 0;
    const rounded: number[] = [];
    for (const item of items) {
        const float = item.targetMainSize;
        const integer = Math.round(float + fpTotal) - intTotal;
        fpTotal += float;
        intTotal += integer;
        rounded.push(integer);
    }
    return rounded;
}

/**
 * The flex algorithm of TableUtils.ts:109-272. `changed` holds the widths that override a
 * column's declared size (the controlled or resized widths). `getDefaultWidth` and
 * `getDefaultMinWidth` supply the source defaults when a column declares nothing.
 */
export function calculateColumnSizes(
    tableWidth: number,
    columns: readonly LayoutColumn[],
    changed: ReadonlyMap<string, ColumnSize>,
    getDefaultWidth: () => ColumnSize = () => DEFAULT_WIDTH,
    getDefaultMinWidth: () => ColumnSize = () => DEFAULT_MIN_WIDTH,
): number[] {
    const originalWidth = tableWidth;
    const flooredWidth = Math.floor(tableWidth);
    const hasFractionalWidth = tableWidth - flooredWidth > 0;
    const availableWidth = flooredWidth;

    let hasNonFrozenItems = false;
    const flexItems: FlexItem[] = columns.map((column) => {
        const override = changed.get(column.key);
        const width = (override ?? column.width ?? column.defaultWidth ?? getDefaultWidth()) as ColumnSize;
        let frozen = false;
        let baseSize = 0;
        let flex = 0;
        let targetMainSize = 0;
        if (isStatic(width)) {
            baseSize = parseStaticWidth(width, availableWidth);
            frozen = true;
        } else {
            flex = parseFractionalUnit(width);
            if (flex <= 0) frozen = true;
        }
        const min = getMinWidth(column.minWidth ?? getDefaultMinWidth(), availableWidth);
        const max = getMaxWidth(column.maxWidth, availableWidth);
        const hypotheticalMainSize = Math.max(min, Math.min(baseSize, max));
        if (frozen) {
            targetMainSize = hypotheticalMainSize;
        } else if (baseSize > hypotheticalMainSize) {
            frozen = true;
            targetMainSize = hypotheticalMainSize;
        }
        if (!frozen) hasNonFrozenItems = true;
        return { frozen, baseSize, hypotheticalMainSize, min, max, flex, targetMainSize, violation: 0 };
    });

    while (hasNonFrozenItems) {
        let usedWidth = 0;
        let flexFactors = 0;
        for (const item of flexItems) {
            if (item.frozen) {
                usedWidth += item.targetMainSize;
            } else {
                usedWidth += item.baseSize;
                flexFactors += item.flex;
            }
        }
        const remainingFreeSpace = availableWidth - usedWidth;
        if (remainingFreeSpace > 0) {
            for (const item of flexItems) {
                if (!item.frozen) item.targetMainSize = item.baseSize + (item.flex / flexFactors) * remainingFreeSpace;
            }
        }
        let totalViolation = 0;
        for (const item of flexItems) {
            item.violation = 0;
            if (!item.frozen) {
                const { min, max, targetMainSize: target } = item;
                item.targetMainSize = Math.max(min, Math.min(target, max));
                item.violation = item.targetMainSize - target;
                totalViolation += item.violation;
            }
        }
        hasNonFrozenItems = false;
        for (const item of flexItems) {
            if (totalViolation === 0 || Math.sign(totalViolation) === Math.sign(item.violation)) item.frozen = true;
            else if (!item.frozen) hasNonFrozenItems = true;
        }
    }

    const columnSizes = cascadeRounding(flexItems);
    // The sub-pixel remainder of the table goes to the last column, so the sizes add up to the table width.
    if (hasFractionalWidth && columnSizes.length > 0) {
        const fraction = originalWidth.toString().split('.')[1];
        const last = columnSizes[columnSizes.length - 1]?.toString() ?? '0';
        columnSizes[columnSizes.length - 1] = Number(`${last}.${fraction}`);
    }
    return columnSizes;
}

/**
 * The width a resize writes (TableColumnLayout.resizeColumnWidth, :96-124). The width is
 * floored and clamped to the column's bounds. Columns to the left freeze at their current
 * pixel width. The resized column takes the pixel width. Columns to the right keep their
 * declared size, so they keep flexing.
 */
export function resizeWidths(
    columns: readonly LayoutColumn[],
    previous: ReadonlyMap<string, number>,
    resized: string,
    width: number,
    bounds: { min: number; max: number },
    declared: (column: LayoutColumn) => ColumnSize,
): Map<string, ColumnSize> {
    const clamped = Math.max(bounds.min, Math.min(bounds.max, Math.floor(width)));
    const next = new Map<string, ColumnSize>();
    let freeze = true;
    for (const column of columns) {
        if (column.key === resized) {
            next.set(column.key, clamped);
            freeze = false;
        } else if (freeze) {
            next.set(column.key, previous.get(column.key) ?? 0);
        } else {
            next.set(column.key, declared(column));
        }
    }
    return next;
}
