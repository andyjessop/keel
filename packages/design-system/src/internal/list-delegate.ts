/**
 * Shared collection keyboard delegate (K05, K08): what "next" means for
 * ArrowUp/Down/Left/Right, Home/End, PageUp/PageDown and typeahead search in a
 * list or grid of keyed items. It is pure apart from the geometry callbacks the
 * caller supplies, so the owning family's machine decides when focus moves.
 *
 * Layout rules (source ListKeyboardDelegate):
 * - stack, vertical: below/above are next/previous in order; left/right undefined.
 * - stack, horizontal: below/above and right/left are next/previous (right is
 *   previous in RTL).
 * - grid, vertical: below/above are the next/previous key whose rectangle has
 *   the same x and a different y; right/left are next/previous (reversed in RTL).
 * - grid, horizontal: below/above are next/previous; right/left are the next or
 *   previous key with the same y and a different x (reversed in RTL).
 * A reversed column (the next key has a smaller y) inverts vertical moves.
 * Disabled entries are skipped unless `disabledBehavior` is `selection`.
 */

export interface DelegateEntry {
    readonly key: string;
    readonly textValue: string;
    readonly disabled: boolean;
}

export interface ItemRect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface ListDelegateOptions {
    /** Navigable order, already filtered to rendered items. */
    readonly entries: () => readonly DelegateEntry[];
    /** Item rectangle in the container's scroll coordinates, or null when not rendered. */
    readonly rect: (key: string) => ItemRect | null;
    /** The container's visible rectangle in scroll coordinates. */
    readonly visible: () => ItemRect | null;
    /** The container's scroll content size. */
    readonly content: () => { width: number; height: number } | null;
    /** True when the container scrolls on the paging axis. */
    readonly scrollable: () => boolean;
    readonly layout: 'stack' | 'grid';
    readonly orientation: 'vertical' | 'horizontal';
    readonly direction: () => 'ltr' | 'rtl';
    readonly disabledBehavior: 'all' | 'selection';
    /** Typeahead comparison; default case-insensitive prefix. */
    readonly startsWith?: (label: string, text: string) => boolean;
}

export interface ListDelegate {
    first: () => string | null;
    last: () => string | null;
    below: (key: string) => string | null;
    above: (key: string) => string | null;
    /** Undefined for a vertical stack (horizontal keys are not handled). */
    rightOf?: (key: string) => string | null;
    leftOf?: (key: string) => string | null;
    pageBelow: (key: string) => string | null;
    pageAbove: (key: string) => string | null;
    /** First enabled key at or after `from` (wrapping) whose label starts with `text`. */
    search: (text: string, from?: string | null) => string | null;
}

/**
 * Rectangle of `item` in `container`'s scroll coordinates, as the source's DOM
 * layout delegate computes it.
 */
export function itemRect(container: Element, item: Element): ItemRect {
    const c = container.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    return {
        x: r.left - c.left - container.clientLeft + container.scrollLeft,
        y: r.top - c.top - container.clientTop + container.scrollTop,
        width: r.width,
        height: r.height,
    };
}

export function createListDelegate(options: ListDelegateOptions): ListDelegate {
    const usable = (entry: DelegateEntry): boolean => options.disabledBehavior === 'selection' || !entry.disabled;
    const list = (): DelegateEntry[] => options.entries().filter(usable);
    const indexOf = (entries: readonly DelegateEntry[], key: string): number => entries.findIndex((e) => e.key === key);
    const step = (key: string, delta: 1 | -1): string | null => {
        const entries = list();
        const index = indexOf(entries, key);
        if (index === -1) return delta === 1 ? (entries[0]?.key ?? null) : (entries.at(-1)?.key ?? null);
        return entries[index + delta]?.key ?? null;
    };
    /** Next key along order whose rect shares `axis` with `key` and differs on the other axis. */
    const aligned = (key: string, delta: 1 | -1, axis: 'x' | 'y'): string | null => {
        const entries = list();
        const start = options.rect(key);
        let index = indexOf(entries, key);
        if (!start || index === -1) return step(key, delta);
        const other = axis === 'x' ? 'y' : 'x';
        for (index += delta; index >= 0 && index < entries.length; index += delta) {
            const entry = entries[index];
            if (!entry) break;
            const rect = options.rect(entry.key);
            if (rect && rect[axis] === start[axis] && rect[other] !== start[other]) return entry.key;
        }
        return null;
    };
    const reversedColumn = (key: string): boolean => {
        const next = step(key, 1);
        if (!next) return false;
        const a = options.rect(key);
        const b = options.rect(next);
        return !!a && !!b && b.y < a.y && options.layout === 'stack';
    };
    const vertical = (key: string, delta: 1 | -1): string | null => {
        const d = reversedColumn(key) ? (-delta as 1 | -1) : delta;
        if (options.layout === 'grid' && options.orientation === 'vertical') return aligned(key, d, 'x');
        return step(key, d);
    };
    const horizontal = (key: string, physical: 1 | -1): string | null => {
        const delta = (options.direction() === 'rtl' ? -physical : physical) as 1 | -1;
        if (options.layout === 'grid' && options.orientation === 'horizontal') return aligned(key, delta, 'y');
        return step(key, delta);
    };
    const page = (key: string, delta: 1 | -1): string | null => {
        const entries = list();
        if (!options.scrollable()) return delta === 1 ? (entries.at(-1)?.key ?? null) : (entries[0]?.key ?? null);
        const visible = options.visible();
        const start = options.rect(key);
        if (!visible || !start) return delta === 1 ? (entries.at(-1)?.key ?? null) : (entries[0]?.key ?? null);
        const horizontalPaging = options.orientation === 'horizontal' && options.layout === 'stack';
        const size = horizontalPaging ? visible.width : visible.height;
        const origin = horizontalPaging ? start.x : start.y;
        const target = origin + delta * size;
        let found = key;
        let index = indexOf(entries, key);
        for (index += delta; index >= 0 && index < entries.length; index += delta) {
            const entry = entries[index];
            if (!entry) break;
            const rect = options.rect(entry.key);
            if (!rect) continue;
            const position = horizontalPaging ? rect.x : rect.y;
            if (delta === 1 ? position > target : position < target) break;
            found = entry.key;
        }
        return found === key ? step(key, delta) : found;
    };
    const startsWith =
        options.startsWith ?? ((label: string, text: string): boolean => label.trim().toLowerCase().startsWith(text.toLowerCase()));
    const horizontalKeys = !(options.layout === 'stack' && options.orientation === 'vertical');
    return {
        first: () => list()[0]?.key ?? null,
        last: () => list().at(-1)?.key ?? null,
        below: (key) => vertical(key, 1),
        above: (key) => vertical(key, -1),
        ...(horizontalKeys ? { rightOf: (key: string) => horizontal(key, 1), leftOf: (key: string) => horizontal(key, -1) } : {}),
        pageBelow: (key) => page(key, 1),
        pageAbove: (key) => page(key, -1),
        search(text, from) {
            const entries = list();
            if (!entries.length || !text) return null;
            const startIndex = from ? Math.max(0, indexOf(entries, from)) : 0;
            for (let n = 0; n < entries.length; n++) {
                const entry = entries[(startIndex + n) % entries.length];
                if (entry && !entry.disabled && startsWith(entry.textValue, text)) return entry.key;
            }
            return null;
        },
    };
}
