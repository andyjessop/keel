/**
 * Pure model of the tree (contract revision 2, `docs/implementation/contracts/tree.md`).
 *
 * It holds the normalised options, the structure read from the DOM (rows, groups
 * and sections), the visibility rule of decision 2, the focus rules of decisions
 * 27 and 28, and the adapter that presents the structure to the shared
 * collection rules in `internal/collection-model.ts`. Nothing here writes to the
 * DOM. Functions that read an element are handed the element and only read it.
 */
import type { SelectionBehavior, SelectionMode } from '../../internal/collection';
import type { ModelEntry, ModelSnapshot, PolicyContext } from '../../internal/collection-model';
import { boundaryOf, isInstanceRoot } from '../../internal/controller';
import type { DropTarget } from '../../internal/dnd';
import { tabbables } from '../../internal/overlay';
import type { TreeDragAndDrop, TreeLayout, TreeOptions, TreeRect, TreeSource, TreeSourceEntry } from './types';

export const ITEM = '[data-ui-part="item"]';
export const GROUP = '[data-ui-part="group"]';
export const SECTION = '[data-ui-part="section"]';
export const HEADER = '[data-ui-part="header"]';
export const TOGGLE = '[data-ui-part="toggle"]';
/** The load-more part (decision 32). At most one per tree, as grid-list's single-flight rule. */
export const LOAD_MORE = '[data-ui-part="load-more"]';
/** The content cell inside the load-more part, the same part grid-list uses. */
export const CELL = '[data-ui-part="cell"]';
/** The optional status part: a host-supplied element the announcer writes into. The tree never creates a live region (decision 35). */
export const STATUS = '[data-ui-part="status"]';

/** One row in document order. `owner` is the key of the item whose group holds it. */
export interface TreeRow {
    readonly key: string;
    /** The row's element, or null when a virtualised row is not mounted. */
    readonly el: HTMLElement | null;
    /** Null at the top level, the group's `data-ui-owner` otherwise ('' when that attribute is empty). In a source, the entry's `parentKey`. */
    readonly owner: string | null;
    /** The sibling set the row belongs to: its group or section element in the DOM, or its parent key in a source. Positions are counted within it. */
    readonly container: unknown;
    /** The entry's text in a source, which is what a row's label is when it is not mounted. */
    readonly text: string | null;
    /** `disabled`, `aria-disabled="true"` or `data-ui-disabled` on the host row. */
    readonly disabled: boolean;
    /** `data-ui-has-children`: an unloaded branch with no group yet. */
    readonly hasChildren: boolean;
    /** `data-ui-focus-mode="child"`: focus enters the row's first tabbable child. */
    readonly focusChild: boolean;
    /**
     * `data-ui-arrow-navigation` on the row: in tab mode a key from one of the row's children still moves between rows (Up and
     * Down) and expands or collapses the row (Right and Left), as the source's `allowsArrowNavigation` does (useGridListItem.ts
     * 388-402, 437, 480-523). Default off, so a plain tab-mode row leaves every key to its content.
     */
    readonly arrowNavigation: boolean;
}

export interface TreeGroup {
    readonly el: HTMLElement;
    readonly owner: string;
}

export interface TreeSection {
    readonly el: HTMLElement;
    readonly header: HTMLElement | null;
}

/** A load-more part (decision 32) and the owner whose group holds it, or null for the top of the tree (decision D-32a). */
export interface TreeLoadMore {
    readonly el: HTMLElement;
    readonly owner: string | null;
}

export interface Structure {
    readonly rows: readonly TreeRow[];
    readonly byKey: ReadonlyMap<string, TreeRow>;
    readonly groups: readonly TreeGroup[];
    readonly groupByOwner: ReadonlyMap<string, TreeGroup>;
    readonly sections: readonly TreeSection[];
    /** The load-more parts, at most one per owner. They are not rows: they have no key and are not navigable. */
    readonly loadMores: readonly TreeLoadMore[];
}

/** The virtual sibling set of every top-level row in a source, and of each parent's children. */
const SOURCE_ROOT = '\u0000root';

/** The structure plus everything derived from it and the expanded keys. */
export interface Derived {
    readonly structure: Structure;
    /** Visible rows (decision 2). A key missing from the map is not in the tree. */
    readonly visible: ReadonlyMap<string, boolean>;
}

/** Options after defaults are applied. `raw` keeps the callbacks, which are read at call time. */
export interface Norm {
    readonly selectionMode: SelectionMode;
    readonly selectionBehavior: SelectionBehavior;
    readonly disabledBehavior: 'all' | 'selection';
    readonly disallowEmptySelection: boolean;
    readonly keyboardNavigationBehavior: 'arrow' | 'tab';
    readonly actions: boolean;
    /** Defined means controlled. */
    readonly selectedKeys: ReadonlySet<string> | undefined;
    readonly defaultSelectedKeys: ReadonlySet<string>;
    readonly expandedKeys: ReadonlySet<string> | undefined;
    readonly defaultExpandedKeys: ReadonlySet<string>;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly dragAndDrop: TreeDragAndDrop | undefined;
    /** The virtualised model, or undefined for a tree whose rows are all in the DOM (decision 37). */
    readonly source: TreeSource | undefined;
    readonly raw: TreeOptions;
}

export function normalise(raw: TreeOptions): Norm {
    return {
        selectionMode: raw.selectionMode ?? 'none',
        selectionBehavior: raw.selectionBehavior ?? 'toggle',
        disabledBehavior: raw.disabledBehavior ?? 'all',
        disallowEmptySelection: raw.disallowEmptySelection ?? false,
        keyboardNavigationBehavior: raw.keyboardNavigationBehavior ?? 'arrow',
        actions: raw.actions ?? false,
        selectedKeys: raw.selectedKeys === undefined ? undefined : new Set(raw.selectedKeys),
        defaultSelectedKeys: new Set(raw.defaultSelectedKeys ?? []),
        expandedKeys: raw.expandedKeys === undefined ? undefined : new Set(raw.expandedKeys),
        defaultExpandedKeys: new Set(raw.defaultExpandedKeys ?? []),
        loading: raw.loading ?? false,
        scrollOffset: raw.scrollOffset ?? 1,
        dragAndDrop: raw.dragAndDrop,
        source: raw.source,
        raw,
    };
}

export function isDisabledElement(el: HTMLElement): boolean {
    return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-ui-disabled');
}

/** The row, group and section structure of the owned subtree of `root`. Throws through `fail` on a missing or duplicate key. */
export function readStructure(
    root: HTMLElement,
    owned: <T extends HTMLElement>(root: HTMLElement, selector: string) => T[],
    fail: (text: string) => Error,
): Structure {
    const rows: TreeRow[] = [];
    const byKey = new Map<string, TreeRow>();
    for (const el of owned<HTMLElement>(root, ITEM)) {
        const key = el.getAttribute('data-ui-key');
        if (!key) throw fail('Tree items require a non-empty data-ui-key');
        if (byKey.has(key)) throw fail(`Duplicate tree key ${key}`);
        const group = el.parentElement?.closest<HTMLElement>(GROUP) ?? null;
        const owner = group && root.contains(group) && boundaryOf(group, root) === root ? (group.getAttribute('data-ui-owner') ?? '') : null;
        const row: TreeRow = {
            key,
            el,
            owner,
            container: el.parentElement ?? root,
            text: null,
            disabled: isDisabledElement(el),
            hasChildren: el.hasAttribute('data-ui-has-children'),
            focusChild: el.getAttribute('data-ui-focus-mode') === 'child',
            arrowNavigation: el.hasAttribute('data-ui-arrow-navigation'),
        };
        rows.push(row);
        byKey.set(key, row);
    }
    const groups: TreeGroup[] = [];
    const groupByOwner = new Map<string, TreeGroup>();
    for (const el of owned<HTMLElement>(root, GROUP)) {
        const owner = el.getAttribute('data-ui-owner');
        if (!owner) continue;
        if (groupByOwner.has(owner)) throw fail(`Duplicate tree group for ${owner}`);
        const group = { el, owner };
        groups.push(group);
        groupByOwner.set(owner, group);
    }
    const sections: TreeSection[] = owned<HTMLElement>(root, SECTION).map((el) => {
        const headers = owned<HTMLElement>(el, HEADER).filter((header) => header.closest(SECTION) === el);
        return { el, header: headers[0] ?? null };
    });
    const loadMores = loadMoresOf(root, owned, fail, (el) => {
        const group = el.parentElement?.closest<HTMLElement>(GROUP) ?? null;
        return group && root.contains(group) && boundaryOf(group, root) === root ? (group.getAttribute('data-ui-owner') ?? '') : null;
    });
    return { rows, byKey, groups, groupByOwner, sections, loadMores };
}

/**
 * The structure of a virtualised tree (decision 37). Rows come from the source's entries. A row's element is looked up among the
 * mounted items, and is null while the row is not mounted. Groups and sections are DOM concepts that a virtualised tree does not
 * have, so those lists are empty. Positions are counted among the entries that share a parent, in the order the source lists them.
 */
export function readSourceStructure(
    root: HTMLElement,
    entries: readonly TreeSourceEntry[],
    owned: <T extends HTMLElement>(root: HTMLElement, selector: string) => T[],
    fail: (text: string) => Error,
): Structure {
    const mounted = new Map<string, HTMLElement>();
    for (const el of owned<HTMLElement>(root, ITEM)) {
        const key = el.getAttribute('data-ui-key');
        if (key && !mounted.has(key)) mounted.set(key, el);
    }
    const parents = new Set<string>();
    for (const entry of entries) if (entry.parentKey !== null) parents.add(entry.parentKey);
    const rows: TreeRow[] = [];
    const byKey = new Map<string, TreeRow>();
    for (const entry of entries) {
        if (!entry.key) throw fail('Tree source entries require a non-empty key');
        if (byKey.has(entry.key)) throw fail(`Duplicate tree key ${entry.key}`);
        const el = mounted.get(entry.key) ?? null;
        const row: TreeRow = {
            key: entry.key,
            el,
            owner: entry.parentKey,
            container: entry.parentKey ?? SOURCE_ROOT,
            text: entry.textValue,
            disabled: entry.disabled === true,
            hasChildren: entry.hasChildren === true || parents.has(entry.key),
            focusChild: el?.getAttribute('data-ui-focus-mode') === 'child',
            arrowNavigation: el?.hasAttribute('data-ui-arrow-navigation') ?? false,
        };
        rows.push(row);
        byKey.set(entry.key, row);
    }
    const loadMores = loadMoresOf(root, owned, fail, () => null);
    return { rows, byKey, groups: [], groupByOwner: new Map(), sections: [], loadMores };
}

/** The load-more parts of `root`, at most one per owner (decision D-32a). `ownerOf` names the owner of each part. */
function loadMoresOf(
    root: HTMLElement,
    owned: <T extends HTMLElement>(root: HTMLElement, selector: string) => T[],
    fail: (text: string) => Error,
    ownerOf: (el: HTMLElement) => string | null,
): TreeLoadMore[] {
    const seen = new Set<string | null>();
    const out: TreeLoadMore[] = [];
    for (const el of owned<HTMLElement>(root, LOAD_MORE)) {
        const owner = ownerOf(el);
        if (seen.has(owner)) throw fail(owner === null ? 'A tree has at most one top-level load-more part' : `Branch ${owner} has more than one load-more part`);
        seen.add(owner);
        out.push({ el, owner });
    }
    return out;
}

/** Decision 2: a row is visible when every ancestor is present and expanded. Cycles and missing owners are hidden. */
export function deriveVisible(structure: Structure, expanded: ReadonlySet<string>): Map<string, boolean> {
    const visible = new Map<string, boolean>();
    const resolve = (key: string, stack: Set<string>): boolean => {
        const known = visible.get(key);
        if (known !== undefined) return known;
        const row = structure.byKey.get(key);
        if (!row || stack.has(key)) return false;
        if (row.owner === null) {
            visible.set(key, true);
            return true;
        }
        stack.add(key);
        const ok = structure.byKey.has(row.owner) && expanded.has(row.owner) && resolve(row.owner, stack);
        stack.delete(key);
        visible.set(key, ok);
        return ok;
    };
    for (const row of structure.rows) resolve(row.key, new Set());
    return visible;
}

export function derive(structure: Structure, expanded: ReadonlySet<string>): Derived {
    return { structure, visible: deriveVisible(structure, expanded) };
}

/** A row is a branch when a group names it as owner, or it carries `data-ui-has-children`. */
export function isBranch(d: Derived, key: string): boolean {
    const row = d.structure.byKey.get(key);
    return !!row && (row.hasChildren || d.structure.groupByOwner.has(key));
}

export function isVisible(d: Derived, key: string): boolean {
    return d.visible.get(key) === true;
}

/** A group is shown when its owner is present, expanded and itself visible. Groups without a known owner stay hidden. */
export function groupShown(d: Derived, owner: string, expanded: ReadonlySet<string>): boolean {
    return d.structure.byKey.has(owner) && expanded.has(owner) && isVisible(d, owner);
}

/** The number of ancestors a row has, plus one: a top-level row is level 1 (decision 1). */
export function levelOf(d: Derived, key: string): number {
    let depth = 1;
    let owner = d.structure.byKey.get(key)?.owner ?? null;
    for (let guard = 0; owner && d.structure.byKey.has(owner) && guard < d.structure.rows.length; guard++) {
        depth++;
        owner = d.structure.byKey.get(owner)?.owner ?? null;
    }
    return depth;
}

/** Rows grouped by their container, in document order: the sibling sets of decision 1. */
export function siblingSets(d: Derived): Map<unknown, TreeRow[]> {
    const sets = new Map<unknown, TreeRow[]>();
    for (const row of d.structure.rows) {
        const list = sets.get(row.container) ?? [];
        list.push(row);
        sets.set(row.container, list);
    }
    return sets;
}

/** The nearest row at or above `owner` that is visible, or null (decision 27). */
export function nearestVisible(d: Derived, owner: string | null): TreeRow | null {
    const seen = new Set<string>();
    let key = owner;
    while (key !== null && !seen.has(key)) {
        seen.add(key);
        const row = d.structure.byKey.get(key);
        if (!row) return null;
        if (isVisible(d, key)) return row;
        key = row.owner;
    }
    return null;
}

/** Visible rows in document order. */
export function visibleRows(d: Derived): TreeRow[] {
    return d.structure.rows.filter((row) => isVisible(d, row.key));
}

/**
 * The shared model's view of the tree: every row is present (so a selected key
 * survives while its row is hidden), and only the visible rows are rendered.
 * `fullOrder` and `order` are the visible rows, which is what select-all and
 * ranges operate on (decision 19).
 */
export function modelSnapshot(d: Derived, selectionMode: SelectionMode, actions: boolean): ModelSnapshot {
    const byKey = new Map<string, ModelEntry>();
    const order: string[] = [];
    for (const row of d.structure.rows) {
        const rendered = isVisible(d, row.key);
        // A branch with no action of its own toggles its expansion when activated (decision 8).
        const hasActionAttribute = !actions && selectionMode === 'none' && isBranch(d, row.key);
        // The shared drop rules ask whether dragged items share a parent. For a tree the parent is the owning row,
        // which the shared model's `section` field carries here (decision 35).
        byKey.set(row.key, { key: row.key, hostDisabled: row.disabled, section: row.owner, rendered, isLink: false, hasActionAttribute });
        if (rendered) order.push(row.key);
    }
    return { byKey, fullOrder: order, order };
}

/** The policy context the shared rules take, for the tree's current options and selection. */
export function policyOf(options: Norm, selection: PolicyContext['selection'], snapshot: ModelSnapshot): PolicyContext {
    return {
        options: {
            selectionMode: options.selectionMode,
            selectionBehavior: options.selectionBehavior,
            disallowEmptySelection: options.disallowEmptySelection,
            disabledKeys: new Set<string>(),
            disabledBehavior: options.disabledBehavior,
            actions: options.actions,
            linkBehavior: 'action',
            virtualFocus: undefined,
        },
        behavior: options.selectionBehavior,
        selection,
        snapshot,
    };
}

/**
 * The focus the tree should hold after the structure, visibility or selection changed (decisions 27 and 28).
 * A focused row that is still visible and navigable keeps focus. A focused row that is hidden hands focus to
 * the nearest visible owner. Otherwise the first navigable selected row, then the first navigable row.
 */
export function reconcileFocus(focused: string | null, d: Derived, navigable: (key: string) => boolean, selected: (key: string) => boolean): string | null {
    if (focused !== null) {
        if (isVisible(d, focused) && navigable(focused)) return focused;
        const row = d.structure.byKey.get(focused);
        if (row && !isVisible(d, focused)) {
            const near = nearestVisible(d, row.owner);
            if (near && navigable(near.key)) return near.key;
        }
    }
    const candidates = visibleRows(d)
        .map((row) => row.key)
        .filter(navigable);
    return candidates.find(selected) ?? candidates[0] ?? null;
}

/** The first visible child of `key` that can take focus, in document order. */
export function firstVisibleChild(d: Derived, key: string, navigable: (key: string) => boolean): TreeRow | null {
    return d.structure.rows.find((row) => row.owner === key && isVisible(d, row.key) && navigable(row.key)) ?? null;
}

/**
 * Decision 35: a drop that would make a dragged row its own ancestor is refused. Dropping onto a dragged row, or onto
 * one of its descendants, is a cycle. A drop placed beside a dragged row is not a cycle: the shared rule treats it as a
 * harmless no-op, as the source does. The new parent of a before or after drop is the target's owner, so the walk
 * starts there and reports a cycle only when that owner is a dragged row or sits under one.
 */
export function wouldCycle(d: Derived, target: DropTarget, keys: ReadonlySet<string> | null): boolean {
    if (target.type !== 'item' || !keys || keys.size === 0) return false;
    if (target.dropPosition === 'on' && keys.has(target.key)) return true;
    let key: string | null = target.dropPosition === 'on' ? target.key : (d.structure.byKey.get(target.key)?.owner ?? null);
    const seen = new Set<string>();
    while (key !== null && !seen.has(key)) {
        if (keys.has(key)) return true;
        seen.add(key);
        key = d.structure.byKey.get(key)?.owner ?? null;
    }
    return false;
}

/** The level of a load-more part: one below the row whose group holds it, or level 1 at the top of the tree (decision 1). */
export function loadMoreLevel(d: Derived, el: HTMLElement): number {
    const owner = el.parentElement?.closest<HTMLElement>(GROUP)?.getAttribute('data-ui-owner') ?? null;
    return owner && d.structure.byKey.has(owner) ? levelOf(d, owner) + 1 : 1;
}

/**
 * Page keys (decision 14), ported from React Aria's `ListKeyboardDelegate.getKeyPageBelow` and `getKeyPageAbove`
 * (react-aria/src/selection/ListKeyboardDelegate.ts 290-365), with `isReversed` (173-192) and the vertical `getKeyBelow` and
 * `getKeyAbove` (194-216). `order` is the navigable visible keys in order, so the source's "next key that is not disabled" is the
 * next entry of `order`. `layout` gives rectangles, so a key that is not mounted still has an extent (VIRTUALIZER-110). `scrollable`
 * is the source's `isScrollable(menu)` test (react-aria/src/utils/isScrollable.ts 9-31): a collection that does not scroll pages to
 * its ends. Returns null when the source would return null: the start key has no rectangle, or is not in `order`.
 */
export function pageKey(from: string, down: boolean, order: readonly string[], layout: TreeLayout, scrollable: boolean): string | null {
    const index = order.indexOf(from);
    if (index === -1) return null;
    const itemRect = layout.rectOf(from);
    if (!itemRect) return null;
    const first = order[0] ?? null;
    const last = order.at(-1) ?? null;
    /** The next (or previous) navigable key in order, or null at the end. */
    const step = (key: string, forward: boolean): string | null => {
        const at = order.indexOf(key);
        if (at === -1) return null;
        return order[forward ? at + 1 : at - 1] ?? null;
    };
    /** isReversed (ListKeyboardDelegate 173-192): the next key sits above this one. Compared on layout tops, as the source compares DOM tops. */
    const reversedAt = (key: string): boolean => {
        const at = order.indexOf(key);
        const current = layout.rectOf(key);
        const next = order[at + 1];
        if (at !== -1 && next !== undefined) {
            const nextRect = layout.rectOf(next);
            return !!current && !!nextRect && current.y > nextRect.y;
        }
        const previous = at > 0 ? order[at - 1] : undefined;
        if (previous !== undefined) {
            const previousRect = layout.rectOf(previous);
            return !!previousRect && !!current && previousRect.y > current.y;
        }
        return false;
    };
    const reversed = reversedAt(from);
    if (!scrollable) return down ? last : first;
    const keyBelow = (key: string): string | null => (reversedAt(key) ? step(key, false) : step(key, true));
    const keyAbove = (key: string): string | null => (reversedAt(key) ? step(key, true) : step(key, false));
    const visible = layout.visibleRect();
    let current: string | null = from;
    let rect: TreeRect | null = itemRect;
    if (down) {
        const pageY = Math.min(layout.contentSize().height, itemRect.y - itemRect.height + visible.height);
        while (rect && rect.y < pageY && current !== null) {
            current = keyBelow(current);
            rect = current === null ? null : layout.rectOf(current);
        }
        return current ?? (reversed ? first : last);
    }
    const pageY = reversed ? itemRect.y - visible.height : Math.max(0, itemRect.y + itemRect.height - visible.height);
    while (rect && rect.y > pageY && current !== null) {
        current = keyAbove(current);
        rect = current === null ? null : layout.rectOf(current);
    }
    return current ?? (reversed ? last : first);
}

const RING_SELECTOR =
    'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), summary, [tabindex]';

/**
 * The focusable content of a row that arrow mode moves through (decision 16). Toggle
 * parts are left out: Right on an expanded branch must reach its first child, not its
 * chevron (decision 33), so the toggle is not a stop in the row's own ring.
 */
export function ringItems(row: HTMLElement): HTMLElement[] {
    return Array.from(row.querySelectorAll<HTMLElement>(RING_SELECTOR)).filter((el) => {
        if (boundaryOf(el, row) !== row) return false;
        if (el.closest('[inert]') || el.closest('[hidden]') || el.closest(TOGGLE)) return false;
        return el.getClientRects().length > 0 || el === el.ownerDocument.activeElement;
    });
}

/** Tabbable descendants of a row, for entering a child-focus row (decision 13). */
export function tabbableChildren(row: HTMLElement): HTMLElement[] {
    return tabbables(row).filter((el) => boundaryOf(el, row) === row);
}

/** Interactive descendants: a press or key that starts in one of these belongs to the control, not the row (decision 24). */
export const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]';

export type TargetKind = 'row' | 'content' | 'interactive' | 'nested';

/** Where `target` sits relative to `row`: the row itself, plain content, an interactive descendant, or a nested instance. */
export function classifyTarget(target: EventTarget | null, row: HTMLElement): { kind: TargetKind; control: HTMLElement | null } {
    if (!(target instanceof Element) || !row.contains(target)) return { kind: 'content', control: null };
    if (target === row) return { kind: 'row', control: null };
    let control: HTMLElement | null = null;
    for (let node: Element | null = target; node && node !== row; node = node.parentElement) {
        if (isInstanceRoot(node)) return { kind: 'nested', control: null };
        if (!control && node instanceof HTMLElement && node.matches(INTERACTIVE)) control = node;
    }
    return control ? { kind: 'interactive', control } : { kind: 'content', control: null };
}

/** The keyboard event fields the key-ownership rule reads. */
export interface KeyFacts {
    readonly key: string;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
}

const TEXT_TYPES = ['', 'text', 'search', 'email', 'url', 'tel', 'password'];
const OWNER_TYPES = ['number', 'range', 'radio', 'date', 'time', 'datetime-local', 'month', 'week', 'color'];
const EDIT_COMBOS = ['a', 'c', 'v', 'x', 'z', 'y'];
const NAV_KEYS = ['Home', 'End', 'PageUp', 'PageDown'];

/**
 * True when an embedded control keeps `event`'s key, so the row must not act on it
 * (decision 24, and the grid list's contract 6.6). `arrowRing` says whether Left and
 * Right would otherwise move through the row's content (arrow mode), which lets a
 * text field give them up only at its ends.
 */
export function controlOwnsKey(control: HTMLElement, event: KeyFacts, arrowRing: boolean): boolean {
    const k = event.key;
    const mod = event.ctrlKey || event.metaKey;
    const arrow = k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown';
    if (control instanceof HTMLTextAreaElement || (control instanceof HTMLInputElement && TEXT_TYPES.includes(control.type))) {
        if (k === 'Escape' || k === ' ' || k === 'Enter' || k === 'Home' || k === 'End' || k === 'Backspace' || k === 'Delete') return true;
        if (k.length === 1) return !mod || EDIT_COMBOS.includes(k.toLowerCase());
        if (!arrow) return false;
        const field = control as HTMLInputElement | HTMLTextAreaElement;
        const start = field.selectionStart;
        const end = field.selectionEnd;
        if (start === null || end === null) return true;
        const collapsed = start === end && !event.shiftKey;
        const length = field.value.length;
        if (k === 'ArrowLeft') return !(collapsed && start === 0 && arrowRing);
        if (k === 'ArrowRight') return !(collapsed && start === length && arrowRing);
        if (control instanceof HTMLInputElement) return false;
        if (event.shiftKey) return true;
        if (k === 'ArrowUp') return !(collapsed && start === 0);
        return !(collapsed && start === length);
    }
    if (control instanceof HTMLInputElement && OWNER_TYPES.includes(control.type)) return arrow || NAV_KEYS.includes(k) || k === ' ' || k === 'Enter' || (k.length === 1 && !mod);
    if (control instanceof HTMLSelectElement) return arrow || NAV_KEYS.includes(k) || k === ' ' || k === 'Enter' || (k.length === 1 && !mod);
    if (control.isContentEditable) return arrow || NAV_KEYS.includes(k) || k === ' ' || k === 'Enter' || k === 'Escape' || (k.length === 1 && (!mod || EDIT_COMBOS.includes(k.toLowerCase())));
    const role = control.getAttribute('role');
    if (role && ['slider', 'spinbutton', 'combobox', 'textbox', 'radio'].includes(role)) return arrow || NAV_KEYS.includes(k) || k === ' ' || k === 'Enter' || (k.length === 1 && !mod);
    return k === ' ' || k === 'Enter';
}
