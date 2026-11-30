/**
 * Pure collection model shared by every collection family (listbox, grid list,
 * and later tree, table, tag group): the row policy, press interpretation,
 * selection gestures, focus recovery, drop eligibility and drop hit testing.
 * Moved unchanged from the listbox behaviour (grid-list contract A-2); the only
 * parameter that differs between families is `linkBehavior`.
 * Nothing here touches the DOM. Importable without a DOM.
 */
import {
    applySelection,
    clearSelection,
    extendSelection,
    selectAll,
    selectionEquals,
    type Selection,
    type SelectionBehavior,
    type SelectionMode,
    type SelectionPolicy,
} from './collection';
import { isControlModifier, isNonContiguousModifier } from './navigation';
import type { DragTypes, DropOperation, DropRoute, DropTarget, ItemDropTarget } from './dnd';

export interface ModelOptions {
    readonly selectionMode: SelectionMode;
    /** The option (base) selection behaviour. */
    readonly selectionBehavior: SelectionBehavior;
    readonly disallowEmptySelection: boolean;
    readonly disabledKeys: ReadonlySet<string>;
    readonly disabledBehavior: 'all' | 'selection';
    readonly actions: boolean;
    /** `override`: link items are never selectable (listbox). `action`: they are selectable and open (grid list, tree, table). */
    readonly linkBehavior: 'action' | 'override';
    /** Truthy when an external owner holds virtual focus (listbox P-8). */
    readonly virtualFocus: boolean | object | undefined;
}

export interface ModelEntry {
    readonly key: string;
    readonly hostDisabled: boolean;
    readonly section: string | null;
    readonly rendered: boolean;
    readonly isLink: boolean;
    readonly hasActionAttribute: boolean;
}

export interface ModelSnapshot {
    readonly byKey: ReadonlyMap<string, ModelEntry>;
    /** Every present item in collection order, rendered or not. */
    readonly fullOrder: readonly string[];
    /** Rendered items in collection order. */
    readonly order: readonly string[];
}

// ---------------------------------------------------------------------------
// Item policy (6.1)
// ---------------------------------------------------------------------------

export interface PolicyContext {
    readonly options: ModelOptions;
    /** Runtime selection behaviour. */
    readonly behavior: SelectionBehavior;
    readonly selection: Selection;
    readonly snapshot: ModelSnapshot;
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
    const linkOverride = isLink && o.linkBehavior === 'override';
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
    if (link && c.options.linkBehavior === 'override') return s;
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
export function recoverFocusedKey(focused: string | null, previous: ModelSnapshot, next: PolicyContext): string | null {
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
// Drop eligibility and hit testing (6.10)
// ---------------------------------------------------------------------------

/** The drop policy the host declared (the shape of every collection's `dragAndDrop` option). */
export interface DropPolicy {
    readonly routes?: readonly DropRoute[];
    readonly disabled?: boolean;
    shouldAcceptItemDrop?(target: ItemDropTarget, types: DragTypes): boolean;
    getDropOperation?(types: DragTypes, allowed: readonly DropOperation[], target: DropTarget): DropOperation;
}

export interface DropContext {
    readonly dragAndDrop: DropPolicy | undefined;
    readonly snapshot: ModelSnapshot;
}

function parentOf(snapshot: ModelSnapshot, k: string): string | null {
    return snapshot.byKey.get(k)?.section ?? null;
}

/** Every dragged key and the target item share one parent (a section, or the top level). */
export function sameParent(snapshot: ModelSnapshot, target: ItemDropTarget, keys: ReadonlySet<string> | null): boolean {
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
    const dnd = c.dragAndDrop;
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

