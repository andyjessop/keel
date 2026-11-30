/**
 * Pure model of the ListBox: option validation, the collection snapshot, the
 * item policy (contract 6.1), the press interpretation (6.3), the selection
 * algebra (5.3, 6.2), drop eligibility and hit testing (6.10). Nothing here
 * touches the DOM except the two functions that read an element or a rectangle
 * they are handed. Importable without a DOM.
 */
import {
    applySelection,
    clearSelection,
    CollectionError,
    extendSelection,
    selectAll,
    selectionEquals,
    type Selection,
    type SelectionPolicy,
} from '../../internal/collection';
import { boundaryOf } from '../../internal/controller';
import { isControlModifier, isNonContiguousModifier } from '../../internal/navigation';
import type { DragTypes, DropOperation, DropRoute, DropTarget, ItemDropTarget } from '../../internal/dnd';
import type {
    DisabledBehavior,
    ListBoxCollectionSource,
    ListBoxDragAndDrop,
    ListBoxKey,
    ListBoxMessages,
    ListBoxOptions,
    SelectionBehavior,
    SelectionMode,
} from './types';

export class ListBoxStructureError extends CollectionError {
    override name = 'ListBoxStructureError';
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface Norm {
    readonly selectionMode: SelectionMode;
    /** Defined means controlled. */
    readonly selectedKeys: Selection | undefined;
    readonly defaultSelectedKeys: Selection;
    readonly disallowEmptySelection: boolean;
    readonly selectionBehavior: SelectionBehavior;
    readonly disabledKeys: ReadonlySet<string>;
    readonly disabledBehavior: DisabledBehavior;
    readonly layout: 'stack' | 'grid';
    readonly orientation: 'vertical' | 'horizontal';
    readonly shouldFocusWrap: boolean;
    readonly shouldFocusOnHover: boolean;
    readonly shouldSelectOnPressUp: boolean;
    readonly escapeKeyBehavior: 'clearSelection' | 'none';
    readonly autoFocus: false | true | 'first' | 'last';
    readonly actions: boolean;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly dragAndDrop: ListBoxDragAndDrop | undefined;
    readonly virtualFocus: { owner: HTMLElement } | undefined;
    readonly source: ListBoxCollectionSource | undefined;
    readonly messages: ListBoxMessages;
    /** The caller's options, for the notification callbacks. */
    readonly raw: ListBoxOptions;
}

export const DEFAULT_MESSAGES: ListBoxMessages = { loadingMore: 'Loading more.', noResults: 'No results.' };

const ROUTES: readonly DropRoute[] = ['drop', 'reorder', 'move', 'insert', 'itemDrop', 'rootDrop'];

function oneOf<T extends string>(name: string, value: unknown, allowed: readonly T[], fallback: T): T {
    if (value === undefined) return fallback;
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
    throw new TypeError(`ListBox option ${name} must be one of ${allowed.join(', ')}`);
}

function bool(name: string, value: unknown, fallback = false): boolean {
    if (value === undefined) return fallback;
    if (typeof value === 'boolean') return value;
    throw new TypeError(`ListBox option ${name} must be a boolean`);
}

function key(value: unknown, name: string): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    throw new TypeError(`ListBox option ${name} contains a value that is neither a string nor a number`);
}

export function toKeySet(value: unknown, name: string, allowAll: boolean): Selection {
    if (value === 'all') {
        if (allowAll) return 'all';
        throw new TypeError(`ListBox option ${name} does not accept 'all'`);
    }
    if (value === null || value === undefined || typeof value === 'string' || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`ListBox option ${name} must be an iterable of keys${allowAll ? " or 'all'" : ''}`);
    const out = new Set<string>();
    for (const item of value as Iterable<unknown>) out.add(key(item, name));
    return out;
}

/** Validate and normalise a complete option snapshot. Throws `TypeError`. */
export function normaliseOptions(raw: ListBoxOptions): Norm {
    if (raw === null || typeof raw !== 'object') throw new TypeError('ListBox options must be an object');
    const scrollOffset = raw.scrollOffset === undefined ? 1 : raw.scrollOffset;
    if (typeof scrollOffset !== 'number' || !Number.isFinite(scrollOffset) || scrollOffset < 0)
        throw new TypeError('ListBox option scrollOffset must be a finite number >= 0');
    const autoRaw = raw.autoFocus;
    let autoFocus: Norm['autoFocus'] = false;
    if (autoRaw === true || autoRaw === 'true') autoFocus = true;
    else if (autoRaw === 'first' || autoRaw === 'last') autoFocus = autoRaw;
    else if (autoRaw !== undefined && autoRaw !== false) throw new TypeError("ListBox option autoFocus must be a boolean, 'first' or 'last'");
    const dnd = raw.dragAndDrop;
    if (dnd !== undefined) {
        if (dnd === null || typeof dnd !== 'object') throw new TypeError('ListBox option dragAndDrop must be an object');
        for (const route of dnd.routes ?? []) if (!ROUTES.includes(route)) throw new TypeError(`ListBox drag and drop route "${String(route)}" is not known`);
    }
    return {
        selectionMode: oneOf('selectionMode', raw.selectionMode, ['none', 'single', 'multiple'], 'none'),
        selectedKeys: raw.selectedKeys === undefined ? undefined : toKeySet(raw.selectedKeys, 'selectedKeys', true),
        defaultSelectedKeys: raw.defaultSelectedKeys === undefined ? new Set<string>() : toKeySet(raw.defaultSelectedKeys, 'defaultSelectedKeys', true),
        disallowEmptySelection: bool('disallowEmptySelection', raw.disallowEmptySelection),
        selectionBehavior: oneOf('selectionBehavior', raw.selectionBehavior, ['toggle', 'replace'], 'toggle'),
        disabledKeys: raw.disabledKeys === undefined ? new Set<string>() : (toKeySet(raw.disabledKeys, 'disabledKeys', false) as Set<string>),
        disabledBehavior: oneOf('disabledBehavior', raw.disabledBehavior, ['all', 'selection'], 'all'),
        layout: oneOf('layout', raw.layout, ['stack', 'grid'], 'stack'),
        orientation: oneOf('orientation', raw.orientation, ['vertical', 'horizontal'], 'vertical'),
        shouldFocusWrap: bool('shouldFocusWrap', raw.shouldFocusWrap),
        shouldFocusOnHover: bool('shouldFocusOnHover', raw.shouldFocusOnHover),
        shouldSelectOnPressUp: bool('shouldSelectOnPressUp', raw.shouldSelectOnPressUp),
        escapeKeyBehavior: oneOf('escapeKeyBehavior', raw.escapeKeyBehavior, ['clearSelection', 'none'], 'clearSelection'),
        autoFocus,
        actions: raw.actions === undefined ? typeof raw.onAction === 'function' : bool('actions', raw.actions),
        loading: bool('loading', raw.loading),
        scrollOffset,
        dragAndDrop: dnd,
        virtualFocus: raw.virtualFocus,
        source: raw.source,
        messages: { ...DEFAULT_MESSAGES, ...(raw.messages ?? {}) },
        raw,
    };
}

// ---------------------------------------------------------------------------
// Collection snapshot
// ---------------------------------------------------------------------------

export interface Entry {
    readonly key: string;
    readonly element: HTMLElement | null;
    readonly text: string;
    readonly hostDisabled: boolean;
    readonly section: string | null;
    readonly rendered: boolean;
    readonly isLink: boolean;
    readonly hasActionAttribute: boolean;
}

export interface SectionInfo {
    readonly key: string;
    readonly element: HTMLElement;
    readonly header: HTMLElement | null;
}

export interface Snapshot {
    readonly entries: readonly Entry[];
    readonly byKey: ReadonlyMap<string, Entry>;
    /** Every present item in collection order, rendered or not. */
    readonly fullOrder: readonly string[];
    /** Rendered items in collection order. */
    readonly order: readonly string[];
    readonly sections: readonly SectionInfo[];
    readonly empty: boolean;
    readonly signature: string;
}

export const EMPTY_SNAPSHOT: Snapshot = Object.freeze({
    entries: [],
    byKey: new Map(),
    fullOrder: [],
    order: [],
    sections: [],
    empty: true,
    signature: '',
});

export function makeSnapshot(entries: readonly Entry[], sections: readonly SectionInfo[]): Snapshot {
    const byKey = new Map<string, Entry>();
    for (const entry of entries) byKey.set(entry.key, entry);
    const fullOrder = entries.map((entry) => entry.key);
    const order = entries.filter((entry) => entry.rendered).map((entry) => entry.key);
    return { entries, byKey, fullOrder, order, sections, empty: entries.length === 0, signature: fullOrder.join('\u0000') };
}

// ---------------------------------------------------------------------------
// Item policy (6.1)
// ---------------------------------------------------------------------------

export interface PolicyContext {
    readonly options: Norm;
    /** Runtime selection behaviour. */
    readonly behavior: SelectionBehavior;
    readonly selection: Selection;
    readonly snapshot: Snapshot;
}

export interface ItemPolicy {
    readonly present: boolean;
    readonly rendered: boolean;
    readonly inert: boolean;
    readonly isLink: boolean;
    readonly allowsSelection: boolean;
    readonly allowsActions: boolean;
    readonly hasPrimaryAction: boolean;
    readonly hasSecondaryAction: boolean;
    readonly hasAction: boolean;
    readonly longPressEnabled: boolean;
    readonly pressable: boolean;
    readonly unavailable: boolean;
}

export function isSelectable(c: PolicyContext, k: string): boolean {
    const entry = c.snapshot.byKey.get(k);
    return c.options.selectionMode !== 'none' && !!entry && !c.options.disabledKeys.has(k) && !entry.hostDisabled;
}

export function isInert(c: PolicyContext, k: string): boolean {
    const entry = c.snapshot.byKey.get(k);
    if (!entry) return false;
    return c.options.disabledBehavior === 'all' && (c.options.disabledKeys.has(k) || entry.hostDisabled);
}

export function isSelectionEmpty(selection: Selection): boolean {
    return selection !== 'all' && selection.size === 0;
}

export function itemPolicy(c: PolicyContext, k: string): ItemPolicy {
    const entry = c.snapshot.byKey.get(k);
    const o = c.options;
    const present = !!entry;
    const inert = isInert(c, k);
    const isLink = !!entry?.isLink;
    const linkOverride = isLink && o.selectionBehavior !== 'replace';
    const allowsSelection = !inert && isSelectable(c, k) && !linkOverride;
    const allowsActions = (o.actions || !!entry?.hasActionAttribute || isLink) && !inert && present;
    const hasPrimaryAction = allowsActions && (c.behavior === 'replace' ? !allowsSelection : !allowsSelection || isSelectionEmpty(c.selection));
    const hasSecondaryAction = allowsActions && allowsSelection && c.behavior === 'replace';
    const hasAction = hasPrimaryAction || hasSecondaryAction;
    return {
        present,
        rendered: !!entry?.rendered,
        inert,
        isLink,
        allowsSelection,
        allowsActions,
        hasPrimaryAction,
        hasSecondaryAction,
        hasAction,
        longPressEnabled: hasAction && allowsSelection,
        pressable: present && !inert && (allowsSelection || hasPrimaryAction || !!o.virtualFocus),
        unavailable: o.disabledBehavior === 'selection' && (o.disabledKeys.has(k) || !!entry?.hostDisabled),
    };
}

// ---------------------------------------------------------------------------
// Press interpretation (6.3)
// ---------------------------------------------------------------------------

export type PointerKind = 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';
export interface PressConfig {
    readonly pressUp: boolean;
    readonly differentOrigin: boolean;
}
export interface PressInput {
    readonly phase: 'start' | 'up' | 'press';
    readonly pointerType: PointerKind;
    readonly key?: string | undefined;
    readonly hadPrimary: boolean;
}
export type Intent = 'select' | 'action' | null;

export function interpretPress(p: ItemPolicy, config: PressConfig, input: PressInput): Intent {
    const { phase, pointerType, key } = input;
    if (!config.pressUp) {
        if (phase === 'start') {
            if (pointerType === 'mouse') return p.allowsSelection && !p.hasPrimaryAction ? 'select' : null;
            if (pointerType === 'keyboard') return p.allowsSelection && (!p.allowsActions || key === ' ') ? 'select' : null;
            return null;
        }
        if (phase === 'press') {
            if (pointerType === 'touch' || pointerType === 'pen' || pointerType === 'virtual') return p.hasAction ? 'action' : p.allowsSelection ? 'select' : null;
            if (pointerType === 'keyboard') return p.hasAction && key === 'Enter' ? 'action' : null;
            if (pointerType === 'mouse') return input.hadPrimary ? 'action' : null;
        }
        return null;
    }
    if (phase === 'start') return pointerType === 'keyboard' && (!p.hasAction || key === ' ') ? 'select' : null;
    if (phase === 'up') return config.differentOrigin && pointerType === 'mouse' && !p.hasPrimaryAction && p.allowsSelection ? 'select' : null;
    if (!config.differentOrigin) {
        if (p.hasPrimaryAction || (p.hasSecondaryAction && pointerType !== 'mouse')) {
            if (pointerType === 'keyboard' && key !== 'Enter') return null;
            return 'action';
        }
        return pointerType !== 'keyboard' && p.allowsSelection ? 'select' : null;
    }
    if (p.hasPrimaryAction) return 'action';
    return pointerType !== 'keyboard' && pointerType !== 'mouse' && p.allowsSelection ? 'select' : null;
}

// ---------------------------------------------------------------------------
// Selection algebra (5.3, 6.2)
// ---------------------------------------------------------------------------

export interface SelectionState {
    readonly selection: Selection;
    readonly anchor: string | null;
    readonly current: string | null;
}

export interface Modifiers {
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
}
export const NO_MODIFIERS: Modifiers = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

export type Gesture = 'toggle' | 'replace' | 'extend';

function policyOf(c: PolicyContext): SelectionPolicy {
    return { mode: c.options.selectionMode, behavior: 'toggle', disallowEmpty: c.options.disallowEmptySelection };
}

export function isSelected(c: PolicyContext, k: string): boolean {
    if (c.options.selectionMode === 'none') return false;
    if (c.selection === 'all') return c.snapshot.byKey.has(k) && isSelectable(c, k);
    return c.selection.has(k);
}

function unchanged(s: SelectionState): SelectionState {
    return s;
}

/** Apply a selection gesture on `k`. Returns the same state object when nothing changes. */
export function selectionAfter(c: PolicyContext, s: SelectionState, k: string, gesture: Gesture): SelectionState {
    const mode = c.options.selectionMode;
    if (mode === 'none') return unchanged(s);
    const snapshot = c.snapshot;
    const selectable = (x: string): boolean => isSelectable(c, x);
    const same = (next: SelectionState): SelectionState => (selectionEquals(next.selection, s.selection) ? s : next);
    if (gesture === 'extend') {
        const r = extendSelection(policyOf(c), s.selection, s.anchor, s.current, k, snapshot.order, (x) => selectable(x));
        return same({ selection: r.selection, anchor: r.anchor, current: r.current });
    }
    if (gesture === 'replace') {
        if (!selectable(k)) return same({ selection: new Set(), anchor: null, current: null });
        return same({ selection: new Set([k]), anchor: k, current: k });
    }
    if (mode === 'single') {
        const r = applySelection(policyOf(c), s.selection, s.anchor, k, 'toggle', snapshot.fullOrder, selectable);
        if (!r.changed) return s;
        return { selection: r.selection, anchor: r.selection !== 'all' && r.selection.has(k) ? k : s.anchor, current: r.selection !== 'all' && r.selection.has(k) ? k : s.current };
    }
    if (!selectable(k)) return s;
    const base = s.selection === 'all' ? new Set(snapshot.fullOrder.filter(selectable)) : new Set(s.selection);
    if (base.has(k)) {
        base.delete(k);
        if (!base.size && c.options.disallowEmptySelection) return s;
        return { selection: base, anchor: s.anchor, current: s.current };
    }
    base.add(k);
    return { selection: base, anchor: k, current: k };
}

/** `SELECT` resolution of contract 6.2. */
export function resolveSelect(c: PolicyContext, s: SelectionState, k: string, pointerType: PointerKind, mods: Modifiers, link: boolean): SelectionState {
    const mode = c.options.selectionMode;
    if (pointerType === 'keyboard' && isNonContiguousModifier(mods)) return selectionAfter(c, s, k, 'toggle');
    if (mode === 'none') return s;
    if (link && c.options.selectionBehavior !== 'replace') return s;
    if (mode === 'single') return selectionAfter(c, s, k, isSelected(c, k) && !c.options.disallowEmptySelection ? 'toggle' : 'replace');
    if (mods.shiftKey) return selectionAfter(c, s, k, 'extend');
    if (c.behavior === 'toggle' || isControlModifier(mods) || pointerType === 'touch' || pointerType === 'virtual') return selectionAfter(c, s, k, 'toggle');
    return selectionAfter(c, s, k, 'replace');
}

/** Select all selectable items (a no-op, returning `s`, when they all are already selected). */
export function selectAllAfter(c: PolicyContext, s: SelectionState): SelectionState {
    if (c.options.selectionMode !== 'multiple') return s;
    if (s.selection === 'all') return s;
    const selectable = c.snapshot.fullOrder.filter((x) => isSelectable(c, x));
    const held = s.selection;
    if (selectable.every((x) => held.has(x))) return s;
    const r = selectAll(policyOf(c), s.selection);
    return r.changed ? { selection: r.selection, anchor: null, current: null } : s;
}

/** Clear the selection unless empty selection is disallowed. */
export function clearAfter(c: PolicyContext, s: SelectionState): SelectionState {
    const r = clearSelection(policyOf(c), s.selection);
    return r.changed ? { selection: r.selection, anchor: null, current: null } : s;
}

// ---------------------------------------------------------------------------
// Focus recovery (6.5)
// ---------------------------------------------------------------------------

/** The focused key after the collection or policy changed. */
export function recoverFocusedKey(focused: string | null, previous: Snapshot, next: PolicyContext): string | null {
    if (focused === null) return null;
    const entry = next.snapshot.byKey.get(focused);
    const navigable = (k: string): boolean => {
        const e = next.snapshot.byKey.get(k);
        return !!e && e.rendered && !isInert(next, k);
    };
    if (entry?.rendered) return isInert(next, focused) ? null : focused;
    // Removed or hidden: the next surviving key in the previous order, else the previous one.
    const old = previous.order;
    const at = old.indexOf(focused);
    if (at === -1) return next.snapshot.order.find(navigable) ?? null;
    for (let i = at + 1; i < old.length; i++) if (navigable(old[i] as string)) return old[i] as string;
    for (let i = at - 1; i >= 0; i--) if (navigable(old[i] as string)) return old[i] as string;
    return null;
}

// ---------------------------------------------------------------------------
// Interactive descendants (2.5)
// ---------------------------------------------------------------------------

const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]';

/** The first interactive descendant of `item` that belongs to this instance, or null. */
export function findInteractive(item: HTMLElement, root: HTMLElement): HTMLElement | null {
    for (const el of item.querySelectorAll<HTMLElement>(INTERACTIVE)) {
        if (boundaryOf(el, root) !== root) continue;
        return el;
    }
    return null;
}

// ---------------------------------------------------------------------------
// Drop eligibility and hit testing (6.10)
// ---------------------------------------------------------------------------

export interface DropContext {
    readonly options: Norm;
    readonly snapshot: Snapshot;
}

function parentOf(snapshot: Snapshot, k: string): string | null {
    return snapshot.byKey.get(k)?.section ?? null;
}

/** Every dragged key and the target item share one parent (a section, or the top level). */
export function sameParent(snapshot: Snapshot, target: ItemDropTarget, keys: ReadonlySet<string> | null): boolean {
    const parent = parentOf(snapshot, target.key);
    if (!keys) return true;
    for (const k of keys) if (parentOf(snapshot, k) !== parent) return false;
    return true;
}

export function eligibleDropOperation(
    c: DropContext,
    types: DragTypes,
    allowed: readonly DropOperation[],
    target: DropTarget,
    session: { isInternal: boolean; keys: ReadonlySet<string> | null },
): DropOperation {
    const dnd = c.options.dragAndDrop;
    if (!dnd || dnd.disabled) return 'cancel';
    const routes = new Set(dnd.routes ?? []);
    const internal = session.isInternal;
    const keys = session.keys ?? new Set<string>();
    const isItem = target.type === 'item';
    const between = isItem && target.dropPosition !== 'on';
    const on = isItem && target.dropPosition === 'on';
    if (internal && on && keys.has(target.key)) return 'cancel';
    const itemDropAllowed = !on || !dnd.shouldAcceptItemDrop || dnd.shouldAcceptItemDrop(target, types);
    const eligible =
        routes.has('drop') ||
        (routes.has('insert') && between && !internal) ||
        (routes.has('reorder') && between && internal && sameParent(c.snapshot, target as ItemDropTarget, keys)) ||
        (routes.has('move') && isItem && internal && itemDropAllowed) ||
        (routes.has('rootDrop') && target.type === 'root' && !internal) ||
        (routes.has('itemDrop') && on && !(internal && keys.has(target.key)) && itemDropAllowed);
    if (!eligible) return 'cancel';
    return dnd.getDropOperation ? dnd.getDropOperation(types, allowed, target) : (allowed[0] ?? 'cancel');
}

export interface Box {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/**
 * The drop target under a client point (source ListDropTargetDelegate). `rectOf`
 * returns the client rectangle of a rendered item. The root fallback of 6.10 is
 * the caller's job.
 */
export function dropTargetAtPoint(
    order: readonly string[],
    rectOf: (key: string) => Box | null,
    x: number,
    y: number,
    isValid: (target: DropTarget) => boolean,
    layout: 'stack' | 'grid',
    orientation: 'vertical' | 'horizontal',
    direction: 'ltr' | 'rtl',
): DropTarget {
    if (!order.length) return { type: 'root' };
    const horizontal = orientation === 'horizontal';
    const pStart = (r: Box): number => (horizontal ? r.left : r.top);
    const pEnd = (r: Box): number => (horizontal ? r.right : r.bottom);
    const sStart = (r: Box): number => (horizontal ? r.top : r.left);
    const sEnd = (r: Box): number => (horizontal ? r.bottom : r.right);
    const fStart = (r: Box): number => (layout === 'stack' ? pStart(r) : sStart(r));
    const fEnd = (r: Box): number => (layout === 'stack' ? pEnd(r) : sEnd(r));
    const primary = horizontal ? x : y;
    const secondary = horizontal ? y : x;
    const flow = layout === 'stack' ? primary : secondary;
    const primaryRtl = horizontal && direction === 'rtl';
    const secondaryRtl = layout === 'grid' && !horizontal && direction === 'rtl';
    const flowRtl = layout === 'stack' ? primaryRtl : secondaryRtl;
    let low = 0;
    let high = order.length;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        const k = order[mid] as string;
        const r = rectOf(k);
        if (!r) break;
        const update = (greater: boolean): void => {
            if (greater) low = mid + 1;
            else high = mid;
        };
        if (primary < pStart(r)) update(primaryRtl);
        else if (primary > pEnd(r)) update(!primaryRtl);
        else if (secondary < sStart(r)) update(secondaryRtl);
        else if (secondary > sEnd(r)) update(!secondaryRtl);
        else {
            const target: ItemDropTarget = { type: 'item', key: k, dropPosition: 'on' };
            if (isValid(target)) {
                if (flow <= fStart(r) + 5 && isValid({ ...target, dropPosition: 'before' })) target.dropPosition = flowRtl ? 'after' : 'before';
                else if (flow >= fEnd(r) - 5 && isValid({ ...target, dropPosition: 'after' })) target.dropPosition = flowRtl ? 'before' : 'after';
            } else {
                const half = fStart(r) + (fEnd(r) - fStart(r)) / 2;
                if (flow <= half && isValid({ ...target, dropPosition: 'before' })) target.dropPosition = flowRtl ? 'after' : 'before';
                else if (flow >= half && isValid({ ...target, dropPosition: 'after' })) target.dropPosition = flowRtl ? 'before' : 'after';
            }
            return target;
        }
    }
    const k = order[Math.min(low, order.length - 1)] as string;
    const r = rectOf(k);
    if (r && (primary < pStart(r) || Math.abs(flow - fStart(r)) < Math.abs(flow - fEnd(r))))
        return { type: 'item', key: k, dropPosition: flowRtl ? 'after' : 'before' };
    return { type: 'item', key: k, dropPosition: flowRtl ? 'before' : 'after' };
}

/** The keyboard target order of 6.10: root, before the first item, then on and after each item. */
export function dropTargets(order: readonly string[]): DropTarget[] {
    const out: DropTarget[] = [{ type: 'root' }];
    order.forEach((k, i) => {
        if (i === 0) out.push({ type: 'item', key: k, dropPosition: 'before' });
        out.push({ type: 'item', key: k, dropPosition: 'on' }, { type: 'item', key: k, dropPosition: 'after' });
    });
    return out;
}

export function describeKeys(value: Iterable<ListBoxKey>): string[] {
    return [...value].map(String);
}
