/**
 * The tree controller (contract: docs/implementation/contracts/tree.md).
 *
 * A tree is light DOM: items (`data-ui-part="item"`, keyed by `data-ui-key`)
 * and groups (`data-ui-part="group"`, `data-ui-owner` naming the item that owns
 * them) are siblings inside their parent's container. The controller reads that
 * structure on every refresh, keeps expansion, selection and focus by key, and
 * writes only the ARIA, roving tabindex, `hidden` and state-token attributes it
 * owns. Requests (selection, expansion, action) leave as callbacks; the element
 * turns them into DOM events.
 *
 * Interactions are guarded functions over this controller's state. They are not
 * a `defineMachine` owner (contract decision 25: recorded as a deviation).
 */
import { applySelection, CollectionError, type SelectionBehavior, type SelectionMode, type SelectionPolicy } from '../../internal/collection';
import { type ChangeHandler, type Controller, lifetime, owned, unmodified } from '../../internal/controller';
import { createTypeahead, directionOf, moveForKey, projectRoving, textLabel } from '../../internal/navigation';
import { projectTokens } from '../../internal/state';

const ITEM = '[data-ui-part="item"]';
const GROUP = '[data-ui-part="group"]';
const TOGGLE = '[data-ui-part="toggle"]';
/** Controls inside a row keep their own keys and clicks (contract decision 16). */
const CONTROL = 'a[href],button,input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="checkbox"],[role="link"]';

export type TreeDisabledBehavior = 'all' | 'selection';
export type TreeSelectionReason = 'pointer' | 'keyboard' | 'escape';
export type TreeExpansionReason = 'pointer' | 'keyboard';

export interface TreeSelectionRequest {
    /** The next selection, in collection order. */
    value: string[];
    reason: TreeSelectionReason;
    originalEvent?: Event;
}

export interface TreeSelectionChange {
    value: string[];
    reason: TreeSelectionReason;
}

export interface TreeExpansionRequest {
    /** The next expanded keys. */
    value: string[];
    key: string;
    reason: TreeExpansionReason;
    originalEvent?: Event;
}

export interface TreeExpansionChange {
    value: string[];
    key: string;
    reason: TreeExpansionReason;
}

export interface TreeActionDetail {
    key: string;
    reason: 'pointer' | 'keyboard';
    element: HTMLElement;
}

export interface TreeOptions {
    selectionMode?: SelectionMode;
    selectionBehavior?: SelectionBehavior;
    disabledBehavior?: TreeDisabledBehavior;
    disallowEmptySelection?: boolean;
    /** Controlled selection. Fixed for the attachment. */
    selectedKeys?: readonly string[];
    defaultSelectedKeys?: readonly string[];
    /** Controlled expansion. Fixed for the attachment. */
    expandedKeys?: readonly string[];
    defaultExpandedKeys?: readonly string[];
    /** Activation of a row fires `onAction` (contract decision 17). */
    actions?: boolean;
    onSelectionChange?: ChangeHandler<TreeSelectionRequest>;
    onSelectionCommit?: (change: TreeSelectionChange) => void;
    onExpandedChange?: ChangeHandler<TreeExpansionRequest>;
    onExpandedCommit?: (change: TreeExpansionChange) => void;
    onAction?: (detail: TreeActionDetail) => void;
}

export interface TreeHandle extends Controller<TreeOptions> {
    readonly selectedKeys: string[];
    readonly expandedKeys: string[];
    focusKey(key: string, options?: { preventScroll?: boolean }): boolean;
}

interface Row {
    readonly key: string;
    readonly el: HTMLElement;
    /** The key of the item whose group holds this row; null at the top level; '' when the group has no owner. */
    readonly owner: string | null;
}

export function attachTree(root: HTMLElement, initial: TreeOptions = {}): TreeHandle {
    const life = lifetime(root, 'tree');
    let options: TreeOptions = initial;
    const controlledSelection = initial.selectedKeys !== undefined;
    const controlledExpansion = initial.expandedKeys !== undefined;
    let selectedSet = new Set<string>(initial.selectedKeys ?? initial.defaultSelectedKeys ?? []);
    let expandedSet = new Set<string>(initial.expandedKeys ?? initial.defaultExpandedKeys ?? []);

    let rows: Row[] = [];
    let rowByKey = new Map<string, Row>();
    let rowByEl = new Map<HTMLElement, Row>();
    let groups: HTMLElement[] = [];
    let groupByOwner = new Map<string, HTMLElement>();
    let visible = new Map<string, boolean>();
    let focusedKey: string | null = null;
    const typeahead = createTypeahead(life);

    const selectionMode = (): SelectionMode => options.selectionMode ?? 'none';
    const disabledBehavior = (): TreeDisabledBehavior => options.disabledBehavior ?? 'all';

    function isDisabled(el: HTMLElement): boolean {
        return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-ui-disabled');
    }

    function isBranch(key: string): boolean {
        const row = rowByKey.get(key);
        return !!row && (groupByOwner.has(key) || row.el.hasAttribute('data-ui-has-children'));
    }

    function readStructure(): void {
        const nextRows: Row[] = [];
        const nextByKey = new Map<string, Row>();
        const nextByEl = new Map<HTMLElement, Row>();
        for (const el of owned<HTMLElement>(root, ITEM)) {
            const key = el.getAttribute('data-ui-key');
            if (!key) throw new CollectionError('Tree items require a non-empty data-ui-key');
            if (nextByKey.has(key)) throw new CollectionError(`Duplicate tree key ${key}`);
            const group = el.parentElement?.closest<HTMLElement>(GROUP) ?? null;
            const owner = group && root.contains(group) ? (group.getAttribute('data-ui-owner') ?? '') : null;
            const row: Row = { key, el, owner };
            nextRows.push(row);
            nextByKey.set(key, row);
            nextByEl.set(el, row);
        }
        const nextGroups = owned<HTMLElement>(root, GROUP);
        const nextGroupByOwner = new Map<string, HTMLElement>();
        for (const group of nextGroups) {
            const owner = group.getAttribute('data-ui-owner');
            if (!owner) continue;
            if (nextGroupByOwner.has(owner)) throw new CollectionError(`Duplicate tree group for ${owner}`);
            nextGroupByOwner.set(owner, group);
        }
        rows = nextRows;
        rowByKey = nextByKey;
        rowByEl = nextByEl;
        groups = nextGroups;
        groupByOwner = nextGroupByOwner;
    }

    /** A row is visible when every ancestor is present and expanded. Cycles and missing owners are hidden. */
    function computeVisibility(): void {
        visible = new Map();
        const resolve = (key: string, stack: Set<string>): boolean => {
            const known = visible.get(key);
            if (known !== undefined) return known;
            const row = rowByKey.get(key);
            if (!row || stack.has(key)) return false;
            if (row.owner === null) {
                visible.set(key, true);
                return true;
            }
            stack.add(key);
            const ok = rowByKey.has(row.owner) && expandedSet.has(row.owner) && resolve(row.owner, stack);
            stack.delete(key);
            visible.set(key, ok);
            return ok;
        };
        for (const row of rows) resolve(row.key, new Set());
    }

    function groupShown(owner: string | null): boolean {
        return owner !== null && rowByKey.has(owner) && expandedSet.has(owner) && visible.get(owner) === true;
    }

    function navigableRow(row: Row): boolean {
        return visible.get(row.key) === true && (disabledBehavior() === 'selection' || !isDisabled(row.el));
    }

    function selectableRow(row: Row): boolean {
        return visible.get(row.key) === true && !isDisabled(row.el);
    }

    function depthOf(row: Row): number {
        let depth = 1;
        let owner = row.owner;
        for (let guard = 0; owner && rowByKey.has(owner) && guard < rows.length; guard++) {
            depth++;
            owner = rowByKey.get(owner)?.owner ?? null;
        }
        return depth;
    }

    /** Selected keys in collection order, then any keys whose rows are not in the DOM (kept by key). */
    function orderValue(keys: ReadonlySet<string>): string[] {
        const present = rows.map((row) => row.key).filter((key) => keys.has(key));
        const absent = [...keys].filter((key) => !rowByKey.has(key));
        return [...present, ...absent];
    }

    /** The nearest row at or above `owner` that is visible, or null. Used to recover focus. */
    function nearestVisible(owner: string | null): Row | null {
        const seen = new Set<string>();
        let key = owner;
        while (key !== null && !seen.has(key)) {
            seen.add(key);
            const row = rowByKey.get(key);
            if (!row) return null;
            if (visible.get(key) === true) return row;
            key = row.owner;
        }
        return null;
    }

    function refresh(): void {
        if (!life.alive) return;
        readStructure();
        computeVisibility();

        // Contract decision 20: move focus out of a group before hiding it.
        const active = root.ownerDocument.activeElement;
        if (active instanceof HTMLElement && root.contains(active)) {
            for (const group of groups) {
                const owner = group.getAttribute('data-ui-owner');
                if (!group.contains(active) || groupShown(owner)) continue;
                const target = nearestVisible(owner);
                if (target) {
                    focusedKey = target.key;
                    target.el.focus();
                }
                break;
            }
        }

        const navigable = rows.filter(navigableRow);
        let activeRow = focusedKey === null ? null : (navigable.find((row) => row.key === focusedKey) ?? null);
        activeRow ??= navigable.find((row) => selectedSet.has(row.key)) ?? navigable[0] ?? null;
        focusedKey = activeRow?.key ?? null;

        life.attr(root, 'role', 'treegrid');
        life.attr(root, 'aria-multiselectable', selectionMode() === 'multiple' ? 'true' : null);

        const siblings = new Map<string | null, Row[]>();
        for (const row of rows) {
            const list = siblings.get(row.owner) ?? [];
            list.push(row);
            siblings.set(row.owner, list);
        }
        for (const row of rows) {
            const { el, key, owner } = row;
            const list = siblings.get(owner) ?? [];
            const branch = isBranch(key);
            const expanded = branch && expandedSet.has(key);
            const selected = selectionMode() !== 'none' && selectedSet.has(key);
            life.attr(el, 'role', 'row');
            life.attr(el, 'aria-level', String(depthOf(row)));
            life.attr(el, 'aria-posinset', String(list.indexOf(row) + 1));
            life.attr(el, 'aria-setsize', String(list.length));
            life.attr(el, 'aria-expanded', branch ? String(expandedSet.has(key)) : null);
            life.attr(el, 'aria-selected', selectionMode() === 'none' ? null : String(selectedSet.has(key)));
            projectTokens(life, el, [expanded && 'expanded', selected && 'selected', isDisabled(el) && 'disabled']);
            for (const toggle of owned<HTMLElement>(el, TOGGLE)) life.attr(toggle, 'tabindex', '-1');
        }
        for (const group of groups) {
            const owner = group.getAttribute('data-ui-owner');
            life.attr(group, 'role', 'rowgroup');
            life.attr(group, 'hidden', groupShown(owner) ? null : '');
        }
        projectRoving(life, rows.map((row) => row.el), activeRow?.el ?? null);
    }

    function focusRow(row: Row, focusOptions?: { preventScroll?: boolean }): void {
        focusedKey = row.key;
        projectRoving(life, rows.map((item) => item.el), row.el);
        row.el.focus(focusOptions);
    }

    function fireAction(row: Row, reason: 'pointer' | 'keyboard'): void {
        options.onAction?.({ key: row.key, reason, element: row.el });
    }

    function requestExpansion(key: string, expand: boolean, reason: TreeExpansionReason, event?: Event): void {
        const row = rowByKey.get(key);
        if (!row || !isBranch(key) || expandedSet.has(key) === expand) return;
        if (disabledBehavior() === 'all' && isDisabled(row.el)) return;
        const next = expand ? [...expandedSet, key] : [...expandedSet].filter((item) => item !== key);
        const accepted = options.onExpandedChange?.({ value: next, key, reason, originalEvent: event }) !== false;
        if (!accepted) return;
        if (!controlledExpansion) {
            expandedSet = new Set(next);
            refresh();
            options.onExpandedCommit?.({ value: next, key, reason });
        }
    }

    function commitSelection(next: ReadonlySet<string>, reason: TreeSelectionReason, event?: Event): void {
        const value = orderValue(next);
        const accepted = options.onSelectionChange?.({ value, reason, originalEvent: event }) !== false;
        if (!accepted) return;
        if (!controlledSelection) {
            selectedSet = new Set(next);
            refresh();
        }
        options.onSelectionCommit?.({ value, reason });
    }

    function select(row: Row, reason: 'pointer' | 'keyboard', event?: Event): void {
        if (selectionMode() === 'none' || !selectableRow(row)) return;
        const policy: SelectionPolicy = {
            mode: selectionMode(),
            behavior: options.selectionBehavior ?? 'toggle',
            disallowEmpty: options.disallowEmptySelection ?? false,
        };
        const gesture = options.selectionBehavior === 'replace' ? 'replace' : 'toggle';
        const order = rows.map((item) => item.key);
        const result = applySelection(policy, selectedSet, null, row.key, gesture, order, (key) => {
            const candidate = rowByKey.get(key);
            return !!candidate && selectableRow(candidate);
        });
        if (!result.changed) return;
        commitSelection(result.selection as ReadonlySet<string>, reason, event);
    }

    /** Enter and Space, and a click on the row body (contract decisions 8 and 11). */
    function activate(row: Row, reason: 'pointer' | 'keyboard', event?: Event): void {
        if (isDisabled(row.el)) return;
        if (options.actions) fireAction(row, reason);
        if (isBranch(row.key) && selectionMode() === 'none' && !options.actions) {
            requestExpansion(row.key, !expandedSet.has(row.key), reason, event);
            return;
        }
        select(row, reason, event);
    }

    function clearSelection(event: Event): void {
        if (selectionMode() === 'none' || options.disallowEmptySelection || selectedSet.size === 0) return;
        commitSelection(new Set(), 'escape', event);
    }

    /** The row whose item element holds `node`, or null for anything outside this tree's own rows. */
    function rowFor(node: EventTarget | null): Row | null {
        if (!(node instanceof Element)) return null;
        const item = node.closest<HTMLElement>(ITEM);
        return item ? (rowByEl.get(item) ?? null) : null;
    }

    function destination(from: Row, move: 'next' | 'previous' | 'first' | 'last'): Row | null {
        const navigable = rows.filter(navigableRow);
        if (move === 'first') return navigable[0] ?? null;
        if (move === 'last') return navigable[navigable.length - 1] ?? null;
        const step = move === 'next' ? 1 : -1;
        for (let index = rows.indexOf(from) + step; index >= 0 && index < rows.length; index += step) {
            const candidate = rows[index];
            if (candidate && navigableRow(candidate)) return candidate;
        }
        return null;
    }

    life.listen(root, 'focusin', (event) => {
        const row = rowFor(event.target);
        if (!row || !navigableRow(row)) return;
        focusedKey = row.key;
        projectRoving(life, rows.map((item) => item.el), row.el);
    });

    life.listen(root, 'click', (event) => {
        const row = rowFor(event.target);
        if (!row || visible.get(row.key) !== true) return;
        const target = event.target as Element;
        const toggle = target.closest(TOGGLE);
        if (toggle && row.el.contains(toggle)) {
            requestExpansion(row.key, !expandedSet.has(row.key), 'pointer', event);
            return;
        }
        const control = target.closest(CONTROL);
        if (control && control !== row.el && row.el.contains(control)) return;
        if (navigableRow(row)) focusRow(row);
        activate(row, 'pointer', event);
    });

    life.listen(root, 'keydown', (event) => {
        if (!(event instanceof KeyboardEvent) || !unmodified(event)) return;
        // Only the row itself handles keys; a control inside it keeps its own (contract decision 16).
        const row = event.target instanceof HTMLElement ? rowByEl.get(event.target) : undefined;
        if (!row || !navigableRow(row)) return;
        const rtl = directionOf(root) === 'rtl';
        const move = moveForKey(event.key, 'vertical', rtl ? 'rtl' : 'ltr');
        if (move === 'next' || move === 'previous' || move === 'first' || move === 'last') {
            event.preventDefault();
            const target = destination(row, move);
            if (target) focusRow(target);
            return;
        }
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
        const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
        if (event.key === expandKey) {
            event.preventDefault();
            if (!isBranch(row.key)) return;
            if (!expandedSet.has(row.key)) {
                requestExpansion(row.key, true, 'keyboard', event);
                return;
            }
            const child = rows.find((item) => item.owner === row.key && navigableRow(item));
            if (child) focusRow(child);
            return;
        }
        if (event.key === collapseKey) {
            event.preventDefault();
            if (isBranch(row.key) && expandedSet.has(row.key)) {
                requestExpansion(row.key, false, 'keyboard', event);
                return;
            }
            const parent = row.owner === null ? null : (rowByKey.get(row.owner) ?? null);
            if (parent && navigableRow(parent)) focusRow(parent);
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate(row, 'keyboard', event);
            return;
        }
        if (event.key === 'Escape') {
            clearSelection(event);
            return;
        }
        if (event.key.length === 1 && event.key !== ' ') {
            const navigable = rows.filter(navigableRow);
            const hit = typeahead.search(
                event.key,
                navigable.map((item) => textLabel(item.el)),
                navigable.indexOf(row),
                () => true,
            );
            const target = hit === -1 ? undefined : navigable[hit];
            if (target) {
                event.preventDefault();
                focusRow(target);
            }
        }
    });

    const handle: TreeHandle = {
        refresh,
        destroy: life.destroy,
        update(next) {
            if (!life.alive) return;
            if ((next.selectedKeys !== undefined) !== controlledSelection)
                throw new Error('Tree selection cannot switch between controlled and uncontrolled');
            if ((next.expandedKeys !== undefined) !== controlledExpansion)
                throw new Error('Tree expansion cannot switch between controlled and uncontrolled');
            options = next;
            if (controlledSelection) selectedSet = new Set(next.selectedKeys ?? []);
            if (controlledExpansion) expandedSet = new Set(next.expandedKeys ?? []);
            refresh();
        },
        get selectedKeys() {
            return orderValue(selectedSet);
        },
        get expandedKeys() {
            return [...expandedSet];
        },
        focusKey(key, focusOptions) {
            const row = rowByKey.get(key);
            if (!row || !navigableRow(row)) return false;
            focusRow(row, focusOptions);
            return true;
        },
    };

    try {
        refresh();
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    return handle;
}
