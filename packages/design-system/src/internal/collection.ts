/**
 * Stable collection identity (K08) and selection policies (K09).
 *
 * The host renders items and gives each a stable, unique, non-empty
 * `data-ui-key`. Array position is never identity. `scanCollection` reads the
 * owned items in document order; the selection functions are pure and operate
 * on keys, so a controller can hold selection for keys whose items are
 * temporarily absent (filtered, virtualised or still loading).
 */
import { boundaryOf, owned } from './controller';
import { textLabel } from './navigation';

export interface CollectionItem {
    readonly key: string;
    readonly element: HTMLElement;
    /** Native disabled, aria-disabled="true" or `data-ui-disabled` present. */
    readonly disabled: boolean;
    /** `data-ui-text` or normalised text content. */
    readonly textValue: string;
    /** Key of the owning section element, if any. */
    readonly section: string | null;
}

export class CollectionError extends Error {
    override name = 'CollectionError';
}

export function itemDisabled(el: HTMLElement): boolean {
    return el.matches(':disabled,[disabled],[aria-disabled="true"],[data-ui-disabled]');
}

/**
 * Owned items matching `selector` in document order. Throws CollectionError
 * for a missing or duplicate key, naming the offending key.
 */
export interface ScanOptions {
    /**
     * Classify host disabled state. Default `itemDisabled`. A controller that
     * writes `aria-disabled` itself passes a classifier that ignores its own write.
     */
    readonly isDisabled?: (element: HTMLElement) => boolean;
    /**
     * Attributes read for an item's key, in priority order. Default
     * `['data-ui-key']`. Families with a legacy identity attribute pass it
     * second (for example tabs: `['data-ui-key', 'data-ui-value']`).
     */
    readonly keyAttributes?: readonly string[];
}

export function scanCollection(
    root: HTMLElement,
    selector: string,
    sectionSelector = '[data-ui-part="section"]',
    options: ScanOptions = {},
): CollectionItem[] {
    const isDisabled = options.isDisabled ?? itemDisabled;
    const keyAttributes = options.keyAttributes?.length ? options.keyAttributes : ['data-ui-key'];
    const items = owned(root, selector);
    const seen = new Set<string>();
    return items.map((element) => {
        const key = keyAttributes.map((name) => element.getAttribute(name)).find((value) => !!value) ?? null;
        if (!key) throw new CollectionError(`${root.localName} item requires a non-empty ${keyAttributes.join(' or ')}`);
        if (seen.has(key)) throw new CollectionError(`${root.localName} has duplicate data-ui-key "${key}"`);
        seen.add(key);
        const section = element.parentElement?.closest<HTMLElement>(sectionSelector);
        return {
            key,
            element,
            disabled: isDisabled(element),
            textValue: textLabel(element),
            section: section && boundaryOf(section, root) === root && root.contains(section) ? section.getAttribute('data-ui-key') : null,
        };
    });
}

export type SelectionMode = 'none' | 'single' | 'multiple';
export type SelectionBehavior = 'toggle' | 'replace';
/** `all` selects every current and future enabled item. */
export type Selection = ReadonlySet<string> | 'all';

export interface SelectionPolicy {
    readonly mode: SelectionMode;
    readonly behavior: SelectionBehavior;
    readonly disallowEmpty: boolean;
    /** Keys that cannot be selected (in addition to disabled items). */
    readonly disabledKeys?: ReadonlySet<string>;
}

export interface SelectionResult {
    readonly selection: Selection;
    /** Anchor for range extension. */
    readonly anchor: string | null;
    readonly changed: boolean;
}

export function isSelected(selection: Selection, key: string): boolean {
    return selection === 'all' || selection.has(key);
}

export function selectionEquals(a: Selection, b: Selection): boolean {
    if (a === 'all' || b === 'all') return a === b;
    return a.size === b.size && [...a].every((key) => b.has(key));
}

function result(previous: Selection, next: Selection, anchor: string | null): SelectionResult {
    return { selection: next, anchor, changed: !selectionEquals(previous, next) };
}

/** Expand `all` into concrete keys of the selectable items present now. */
export function concreteSelection(selection: Selection, selectable: readonly string[]): Set<string> {
    return selection === 'all' ? new Set(selectable) : new Set(selection);
}

/**
 * Apply one selection gesture on `key`.
 * - `toggle` adds or removes `key` (multiple) or selects/clears it (single).
 * - `replace` selects only `key`.
 * - `extend` selects the range from `anchor` to `key` in `order` (multiple only).
 * Empty results are refused when `disallowEmpty` is set.
 */
export function applySelection(
    policy: SelectionPolicy,
    selection: Selection,
    anchor: string | null,
    key: string,
    gesture: 'toggle' | 'replace' | 'extend',
    order: readonly string[],
    selectable: (key: string) => boolean,
): SelectionResult {
    if (policy.mode === 'none' || !selectable(key) || policy.disabledKeys?.has(key)) return result(selection, selection, anchor);
    const current = concreteSelection(selection, order.filter(selectable));
    if (policy.mode === 'single') {
        if (gesture === 'toggle' && current.has(key) && current.size === 1) {
            return policy.disallowEmpty ? result(selection, selection, anchor) : result(selection, new Set(), key);
        }
        return result(selection, new Set([key]), key);
    }
    if (gesture === 'extend' && anchor !== null) {
        const from = order.indexOf(anchor);
        const to = order.indexOf(key);
        if (from !== -1 && to !== -1) {
            const [lo, hi] = from < to ? [from, to] : [to, from];
            const range = order.slice(lo, hi + 1).filter((k) => selectable(k) && !policy.disabledKeys?.has(k));
            return result(selection, new Set(range), anchor);
        }
    }
    if (gesture === 'replace') return result(selection, new Set([key]), key);
    const next = new Set(current);
    if (next.has(key)) {
        next.delete(key);
        if (!next.size && policy.disallowEmpty) return result(selection, selection, anchor);
    } else next.add(key);
    return result(selection, next, key);
}

export interface RangeResult extends SelectionResult {
    /** The far end of the most recent range, for the next extension. */
    readonly current: string | null;
}

/**
 * Extend the selection to `toKey` (source SelectionManager.extendSelection).
 * Multiple mode: from `all` the result is just `toKey`; otherwise the previous
 * range [anchor, current] is removed and the range [anchor, toKey] is added,
 * keeping keys outside both ranges (non-contiguous selections survive).
 * Ranges follow `order`, are inclusive and contain only selectable keys.
 * Single mode behaves as replace. `none` changes nothing.
 */
export function extendSelection(
    policy: SelectionPolicy,
    selection: Selection,
    anchor: string | null,
    current: string | null,
    toKey: string,
    order: readonly string[],
    selectable: (key: string) => boolean,
): RangeResult {
    const ok = (key: string): boolean => selectable(key) && !policy.disabledKeys?.has(key);
    if (policy.mode === 'none') return { ...result(selection, selection, anchor), current };
    if (policy.mode === 'single') {
        if (!ok(toKey)) return { ...result(selection, selection, anchor), current };
        return { ...result(selection, new Set([toKey]), toKey), current: toKey };
    }
    if (selection === 'all') {
        const next = ok(toKey) ? new Set([toKey]) : new Set<string>();
        return { ...result(selection, next, toKey), current: toKey };
    }
    const start = anchor ?? toKey;
    const range = (from: string, to: string): string[] => {
        const a = order.indexOf(from);
        const b = order.indexOf(to);
        if (a === -1 || b === -1) return [];
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return order.slice(lo, hi + 1);
    };
    const next = new Set(selection);
    for (const key of range(start, current ?? toKey)) next.delete(key);
    for (const key of range(start, toKey)) if (ok(key)) next.add(key);
    if (!next.size && policy.disallowEmpty) return { ...result(selection, selection, anchor), current };
    return { ...result(selection, next, start), current: toKey };
}

/** Select every selectable item (`all`) in multiple mode. */
export function selectAll(policy: SelectionPolicy, selection: Selection): SelectionResult {
    if (policy.mode !== 'multiple') return result(selection, selection, null);
    return result(selection, 'all', null);
}

/** Clear the selection unless empty selection is disallowed. */
export function clearSelection(policy: SelectionPolicy, selection: Selection): SelectionResult {
    if (policy.disallowEmpty) return result(selection, selection, null);
    return result(selection, new Set(), null);
}

/** Serialise a selection for events: `'all'` or a key array in collection order. */
export function selectionDetail(selection: Selection, order: readonly string[]): 'all' | string[] {
    if (selection === 'all') return 'all';
    const known = order.filter((key) => selection.has(key));
    const missing = [...selection].filter((key) => !order.includes(key));
    return [...known, ...missing];
}

/** Parse a selection supplied by a host: `'all'`, an iterable of keys, or null/undefined. */
export function toSelection(value: Iterable<string> | 'all' | null | undefined): Selection {
    if (value === 'all') return 'all';
    return new Set(value ?? []);
}

/** One entry of a mounted-subset renderer's collection (listbox 6.12, grid list 6.13). */
export interface CollectionSourceEntry {
    readonly key: string;
    readonly textValue: string;
    readonly disabled?: boolean;
    readonly section?: string | null;
}

/**
 * Optional model supplied by a renderer that mounts only part of a long
 * collection. `entries()` lists every item in collection order; `reveal(key)`
 * mounts the item if needed, brings it into view and returns its element.
 */
export interface CollectionSource {
    entries: () => readonly CollectionSourceEntry[];
    reveal: (key: string) => HTMLElement | null;
}
