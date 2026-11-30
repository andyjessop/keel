/**
 * GridList controller (contract `grid-list`, revision 1).
 *
 * A light-DOM enhancement of a host-rendered list of rows whose cells may hold
 * interactive descendants. Five flat machines own the dynamic behaviour:
 *   L  the grid owner: collection, selection value channel, row and child focus, keys.
 *   G  the gesture owner: press, long press, double click.
 *   M  the loader owner: the load-more sentinel and its single-flight rule.
 *   D  the drop adapter: drag sources, the drop target and post-drop feedback.
 *   S  the selection announcer.
 * The row policy, press interpretation, selection algebra, focus recovery and drop
 * logic are the shared `internal/collection-model.ts`; press, typeahead, delegate,
 * sentinel and dnd are shared services too.
 *
 * This module is importable without a DOM: nothing here touches `window`,
 * `document` or `HTMLElement` at the top level, and it registers nothing.
 */
import { createAnnouncer } from '../../internal/announce';
import { CollectionError, type Selection, scanCollection, selectionDetail, selectionEquals } from '../../internal/collection';
import {
    clearAfter,
    dropTargetAtPoint,
    dropTargets,
    eligibleDropOperation,
    interpretPress,
    isInert,
    isSelectable,
    isSelected,
    itemPolicy,
    type ItemPolicy,
    type Modifiers,
    NO_MODIFIERS,
    type PointerKind,
    type PolicyContext,
    type PressConfig,
    recoverFocusedKey,
    resolveSelect,
    sameParent,
    selectAllAfter,
    selectionAfter,
    type SelectionState,
} from '../../internal/collection-model';
import { boundaryOf, generateId, lifetime, owned } from '../../internal/controller';
import {
    type DndAnnouncer,
    type DndMessages,
    type DragSourceHandle,
    type DropHandlers,
    type DropRoute,
    type DropTarget,
    type DropTargetHandle,
    dndMessagesFor,
    formatMessage,
    observeDragSession,
    registerDragSource,
    registerDropTarget,
    routeDrop,
} from '../../internal/dnd';
import { createListDelegate, type DelegateEntry, itemRect, type ListDelegate } from '../../internal/list-delegate';
import { localeOf } from '../../internal/locale';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, reject } from '../../internal/machine';
import { observeModality } from '../../internal/modality';
import { createTypeahead, directionOf, isControlModifier, isNonContiguousModifier } from '../../internal/navigation';
import { tabbables } from '../../internal/overlay';
import { type ActivationDetail, attachPress, type PressDetail, type PressHandle } from '../../internal/press';
import { observeSentinel, type SentinelHandle } from '../../internal/sentinel';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    classifyTarget,
    controlKind,
    controlOwnsKey,
    type Entry,
    effectiveNavigation,
    focusablesIn,
    GridListStructureError,
    makeSnapshot,
    messageFor,
    type Norm,
    normaliseOptions,
    type SectionInfo,
    type Snapshot,
    tabbablesIn,
} from './model';
import type {
    ActionDetail,
    ActionReason,
    GridListCollectionSource,
    GridListDragEnd,
    GridListDragMove,
    GridListDragStart,
    GridListHandle,
    GridListOptions,
    SelectionBehavior,
    SelectionReason,
} from './types';

export type * from './types';
export { controlOwnsKey, eligibleDropOperation, dropTargetAtPoint, GridListStructureError, itemPolicy, normaliseOptions, selectionAfter };

// ---------------------------------------------------------------------------
// Machine L: the grid owner
// ---------------------------------------------------------------------------

type LState = 'idle' | 'focused' | 'destroyed';

interface Pending {
    readonly serial: number;
    readonly state: SelectionState;
    readonly value: 'all' | string[];
    readonly reason: SelectionReason;
}

interface LContext {
    readonly options: Norm;
    readonly controlled: boolean;
    readonly selection: Selection;
    readonly anchor: string | null;
    readonly current: string | null;
    readonly pending: Pending | null;
    readonly outstanding: Pending | null;
    readonly serial: number;
    readonly behavior: SelectionBehavior;
    readonly snapshot: Snapshot;
    readonly focusedKey: string | null;
    readonly lostFocus: string | null;
    readonly autoFocusDone: boolean;
    readonly reported: string | null;
    readonly emptyTabbable: boolean;
}

type Move = 'below' | 'above' | 'right' | 'left' | 'first' | 'last' | 'pageBelow' | 'pageAbove';

type LEvent =
    | { type: 'UPDATE'; options: Norm }
    | { type: 'REFRESH' }
    | { type: 'COLLECTION'; snapshot: Snapshot | null; error: string | null; activeInside: boolean; emptyTabbable: boolean }
    | { type: 'FOCUS_IN'; target: 'root' | 'other' | 'row' | 'child'; key: string | null; related: 'before' | 'after' | 'none'; keyboard: boolean; fromWithin: boolean; deliberate?: boolean }
    | { type: 'FOCUS_OUT'; leaving: boolean; relatedNull: boolean }
    | { type: 'NAVIGATE'; move: Move; target: string | null; mods: Modifiers }
    | { type: 'RING'; key: string; dir: 'next' | 'previous' }
    | { type: 'TAB'; shift: boolean; left: boolean }
    | { type: 'TYPE'; target: string | null }
    | { type: 'SELECT_ALL' }
    | { type: 'ESCAPE' }
    | { type: 'SELECT'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event; long?: boolean }
    | { type: 'CHECKBOX'; key: string; pointerType: PointerKind; event?: Event }
    | { type: 'ACTION'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'FOCUS_KEY'; key: string | null; origin: 'press' | 'command'; preventScroll?: boolean }
    | { type: 'REQUEST_DONE'; serial: number; cancelled: boolean }
    | { type: 'FEEDBACK'; select: readonly string[] | null; focus: string | null }
    | { type: 'LOST_EXPIRED' }
    | { type: 'DESTROY' };

type LEffect =
    | { type: 'scan' }
    | { type: 'notify' }
    | { type: 'focusDom'; key: string | null; preventScroll: boolean; restoreScroll?: boolean }
    | { type: 'ring'; key: string; dir: 'next' | 'previous' }
    | { type: 'tabOut'; shift: boolean }
    | { type: 'request'; serial: number; value: 'all' | string[]; reason: SelectionReason; event?: Event }
    | { type: 'change'; value: 'all' | string[]; reason: SelectionReason }
    | { type: 'action'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'announce'; text: 'noResults' }
    | { type: 'reportError'; message: string }
    | { type: 'expireLost' }
    | { type: 'release' };

const reasonOf = (pointerType: PointerKind): SelectionReason => (pointerType === 'mouse' ? 'pointer' : pointerType);
const actionReasonOf = (pointerType: PointerKind): ActionReason => (pointerType === 'mouse' ? 'pointer' : pointerType);

function pc(c: LContext): PolicyContext {
    return { options: c.options, behavior: c.behavior, selection: c.selection, snapshot: c.snapshot };
}
function sel(c: LContext): SelectionState {
    return { selection: c.selection, anchor: c.anchor, current: c.current };
}
function navigable(c: LContext, key: string): boolean {
    const entry = c.snapshot.byKey.get(key);
    return !!entry && entry.rendered && !isInert(pc(c), key);
}
function navigableKeys(c: LContext): string[] {
    return c.snapshot.order.filter((key) => navigable(c, key));
}
function resetBehavior(c: LContext): LContext {
    if (c.options.selectionBehavior === 'replace' && c.behavior === 'toggle' && c.selection !== 'all' && c.selection.size === 0) return { ...c, behavior: 'replace' };
    return c;
}

/** Start a selection request for `next` if it differs from the committed selection. */
function begin(c: LContext, next: SelectionState, reason: SelectionReason, event?: Event): { context: LContext; effect: LEffect } | null {
    if (next === sel(c) || selectionEquals(next.selection, c.selection)) return null;
    const serial = c.serial + 1;
    const value = selectionDetail(next.selection, c.snapshot.fullOrder);
    const pending: Pending = { serial, state: next, value, reason };
    const context = c.controlled ? { ...c, serial, pending } : { ...c, serial, outstanding: pending };
    return { context, effect: event ? { type: 'request', serial, value, reason, event } : { type: 'request', serial, value, reason } };
}

function withRequest(s: { state: LState; context: LContext }, c: LContext, next: SelectionState, reason: SelectionReason, event: Event | undefined, ...effects: LEffect[]) {
    const started = begin(c, next, reason, event);
    if (!started) return accept<LState, LContext, LEffect>(s.state, c, ...effects);
    return accept<LState, LContext, LEffect>(s.state, started.context, ...effects, started.effect);
}

/** The key focus enters on (6.3 (1)): the focused key, else the first or last selected or navigable one. */
function entryKey(c: LContext, related: 'before' | 'after' | 'none'): string | null {
    if (c.focusedKey !== null && navigable(c, c.focusedKey)) return c.focusedKey;
    const keys = navigableKeys(c);
    const p = pc(c);
    const selected = keys.filter((k) => isSelected(p, k) && isSelectable(p, k));
    return related === 'after' ? (selected.at(-1) ?? keys.at(-1) ?? null) : (selected[0] ?? keys[0] ?? null);
}

const listMachine = defineMachine<LState, LContext, LEvent, LEffect>({
    id: 'grid-list',
    states: ['idle', 'focused', 'destroyed'],
    any: {
        UPDATE: ((s, e) => {
            const o = e.options;
            const previous = s.context.options;
            if ((o.selectedKeys !== undefined) !== s.context.controlled) return reject(s, 'control mode cannot change during an attachment');
            let c: LContext = { ...s.context, options: o };
            const effects: LEffect[] = [{ type: 'scan' }, { type: 'notify' }];
            if (c.controlled && o.selectedKeys !== undefined && !selectionEquals(o.selectedKeys, c.selection)) {
                const p = c.pending;
                if (p && selectionEquals(o.selectedKeys, p.state.selection)) {
                    c = { ...c, selection: p.state.selection, anchor: p.state.anchor, current: p.state.current, pending: null };
                    effects.push({ type: 'change', value: p.value, reason: p.reason });
                } else c = { ...c, selection: o.selectedKeys, anchor: null, current: null, pending: null };
            }
            if (o.selectionMode !== previous.selectionMode) c = { ...c, anchor: null, current: null };
            if (o.selectionBehavior !== previous.selectionBehavior) c = { ...c, behavior: o.selectionBehavior };
            return accept(s.state, resetBehavior(c), ...effects);
        }),
        REFRESH: ((s) => accept(s.state, s.context, { type: 'scan' })),
        COLLECTION: ((s, e) => {
            const c = s.context;
            if (e.error !== null || !e.snapshot) {
                if (e.error === c.reported) return ignore(s, 'already reported');
                return accept(s.state, { ...c, reported: e.error }, { type: 'reportError', message: e.error ?? 'invalid collection' });
            }
            let next: LContext = { ...c, snapshot: e.snapshot, reported: null, lostFocus: null, emptyTabbable: e.emptyTabbable };
            const wasFocused = s.state === 'focused' || c.lostFocus !== null;
            const nk = recoverFocusedKey(c.focusedKey, c.snapshot, pc(next));
            next = { ...next, focusedKey: nk };
            const effects: LEffect[] = [{ type: 'notify' }];
            let state: LState = s.state;
            if (wasFocused && c.focusedKey !== null && (nk !== c.focusedKey || !e.activeInside)) {
                effects.unshift({ type: 'focusDom', key: nk, preventScroll: true });
                state = 'focused';
            } else if (!e.activeInside && s.state === 'focused') state = 'idle';
            if (!c.snapshot.empty && e.snapshot.empty) effects.push({ type: 'announce', text: 'noResults' });
            if (c.options.autoFocus && !c.autoFocusDone) {
                const keys = navigableKeys(next);
                if (keys.length) {
                    const p = pc(next);
                    const selected = keys.find((k) => isSelected(p, k) && isSelectable(p, k));
                    const key = selected ?? (c.options.autoFocus === 'first' ? keys[0] : c.options.autoFocus === 'last' ? keys[keys.length - 1] : null) ?? null;
                    next = { ...next, focusedKey: key, autoFocusDone: true };
                    effects.unshift({ type: 'focusDom', key, preventScroll: false });
                    state = 'focused';
                    if (key !== null && next.behavior === 'replace' && next.selection !== 'all' && next.selection.size === 0)
                        return withRequest({ state, context: next }, next, selectionAfter(p, sel(next), key, 'replace'), 'focus', undefined, ...effects);
                }
            }
            return accept(state, next, ...effects);
        }),
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', s.context, { type: 'release' })),
        FOCUS_OUT: ((s, e) => {
            if (s.state !== 'focused') return ignore(s, 'not focused');
            if (!e.leaving) return ignore(s, 'focus stayed inside');
            return accept('idle', { ...s.context, lostFocus: e.relatedNull ? s.context.focusedKey : null }, ...(e.relatedNull ? [{ type: 'expireLost' } as LEffect] : []));
        }),
        LOST_EXPIRED: (s) => (s.context.lostFocus === null ? ignore(s, 'nothing recorded') : accept(s.state, { ...s.context, lostFocus: null })),
        FOCUS_IN: ((s, e) => {
            const c = s.context;
            if (e.target === 'root') {
                if (e.deliberate) return s.state === 'focused' ? ignore(s, 'already focused') : accept('focused', c);
                if (s.state === 'focused') return ignore(s, 'already focused');
                const key = entryKey(c, e.related);
                const next = { ...c, focusedKey: key };
                const effects: LEffect[] = key === null ? [] : [{ type: 'focusDom', key, preventScroll: c.focusedKey !== null, restoreScroll: c.focusedKey !== null }];
                if (key !== null && c.behavior === 'replace' && !isSelected(pc(c), key) && c.focusedKey === null)
                    return withRequest({ state: 'focused', context: next }, next, selectionAfter(pc(c), sel(c), key, 'replace'), 'focus', undefined, ...effects);
                return accept('focused', next, ...effects);
            }
            if (e.target === 'other' || e.key === null) return s.state === 'focused' ? ignore(s, 'already focused') : accept('focused', c);
            const key = e.key;
            if (!navigable(c, key)) return s.state === 'focused' ? ignore(s, 'not focusable') : accept('focused', c);
            if (s.state === 'idle' && e.target === 'child' && e.keyboard) {
                const entry = entryKey(c, e.related);
                if (entry !== null && entry !== key) {
                    const next = { ...c, focusedKey: entry };
                    const effects: LEffect[] = [{ type: 'focusDom', key: entry, preventScroll: false }];
                    if (c.focusedKey === null && c.behavior === 'replace' && !isSelected(pc(c), entry))
                        return withRequest({ state: 'focused', context: next }, next, selectionAfter(pc(c), sel(c), entry, 'replace'), 'focus', undefined, ...effects);
                    return accept('focused', next, ...effects);
                }
            }
            const row = c.snapshot.byKey.get(key);
            const intoChild = e.target === 'row' && row?.focusMode === 'child' && !e.fromWithin;
            if (s.state === 'focused' && c.focusedKey === key) return intoChild ? accept('focused', c, { type: 'focusDom', key, preventScroll: true }) : ignore(s, 'unchanged');
            return accept('focused', { ...c, focusedKey: key }, ...(intoChild ? [{ type: 'focusDom', key, preventScroll: true } as LEffect] : []));
        }),
        NAVIGATE: ((s, e) => {
            const c = s.context;
            if (s.state !== 'focused') return ignore(s, 'not focused');
            if (e.target === null) return ignore(s, 'no target');
            const p = pc(c);
            let next = sel(c);
            const mode = c.options.selectionMode;
            const homeEnd = e.move === 'first' || e.move === 'last';
            if (homeEnd) {
                if (isControlModifier(e.mods) && e.mods.shiftKey && mode === 'multiple') next = selectionAfter(p, next, e.target, 'extend');
                else if (c.behavior === 'replace') next = selectionAfter(p, next, e.target, 'replace');
            } else if (e.mods.shiftKey && mode === 'multiple') next = selectionAfter(p, next, e.target, 'extend');
            else if (c.behavior === 'replace' && !isNonContiguousModifier(e.mods)) next = selectionAfter(p, next, e.target, 'replace');
            const moved = { ...c, focusedKey: e.target };
            return withRequest(s, moved, next, 'keyboard', undefined, { type: 'focusDom', key: e.target, preventScroll: false });
        }),
        RING: ((s, e) => {
            if (s.state !== 'focused') return ignore(s, 'not focused');
            if (s.context.focusedKey !== e.key || !s.context.snapshot.byKey.get(e.key)?.element) return ignore(s, 'stale target');
            return accept(s.state, s.context, { type: 'ring', key: e.key, dir: e.dir });
        }),
        TAB: ((s, e) => {
            if (e.left) return ignore(s, 'left to the browser');
            if (s.context.snapshot.empty) return ignore(s, 'empty grid');
            return accept(s.state, s.context, { type: 'tabOut', shift: e.shift });
        }),
        TYPE: ((s, e) => {
            if (s.state !== 'focused') return ignore(s, 'not focused');
            if (e.target === null) return ignore(s, 'no match');
            return accept(s.state, { ...s.context, focusedKey: e.target }, { type: 'focusDom', key: e.target, preventScroll: false });
        }),
        SELECT_ALL: ((s) => {
            const c = s.context;
            if (c.options.selectionMode !== 'multiple' || c.snapshot.empty) return ignore(s, 'not available');
            if (s.state !== 'focused') return ignore(s, 'not focused');
            return withRequest(s, c, selectAllAfter(pc(c), sel(c)), 'select-all', undefined);
        }),
        ESCAPE: ((s) => {
            const c = s.context;
            if (c.options.escapeKeyBehavior !== 'clearSelection' || c.options.disallowEmptySelection) return ignore(s, 'escape does not clear');
            if (c.selection !== 'all' && c.selection.size === 0) return ignore(s, 'nothing selected');
            if (s.state !== 'focused') return ignore(s, 'not focused');
            return withRequest(s, c, clearAfter(pc(c), sel(c)), 'escape', undefined);
        }),
        SELECT: ((s, e) => {
            const c = s.context;
            const entry = c.snapshot.byKey.get(e.key);
            if (!entry) return reject(s, 'absent');
            const reason = e.long ? 'touch' : reasonOf(e.pointerType);
            const next = resolveSelect(pc(c), sel(c), e.key, e.pointerType, e.mods, entry.isLink);
            const base = e.long ? { ...c, behavior: 'toggle' as SelectionBehavior } : c;
            const notify: LEffect[] = e.long ? [{ type: 'notify' }] : [];
            const started = begin(base, next, reason, e.event);
            if (!started) return base === c ? ignore(s, 'unchanged') : accept(s.state, base, ...notify);
            return accept(s.state, started.context, ...notify, started.effect);
        }),
        CHECKBOX: ((s, e) => {
            const c = s.context;
            if (!c.snapshot.byKey.has(e.key) || !itemPolicy(pc(c), e.key).allowsSelection) return reject(s, 'not selectable');
            const next = selectionAfter(pc(c), sel(c), e.key, 'toggle');
            const started = begin(c, next, reasonOf(e.pointerType), e.event);
            if (!started) return ignore(s, 'unchanged');
            return accept(s.state, started.context, started.effect);
        }),
        REQUEST_DONE: ((s, e) => {
            const c = s.context;
            if (c.controlled) return c.pending && c.pending.serial === e.serial ? ignore(s, 'waiting for the host') : ignore(s, 'stale request');
            const out = c.outstanding;
            if (!out || out.serial !== e.serial) return ignore(s, 'stale request');
            if (e.cancelled) return reject({ state: s.state, context: { ...c, outstanding: null } }, 'the host cancelled the request');
            const next = resetBehavior({ ...c, selection: out.state.selection, anchor: out.state.anchor, current: out.state.current, outstanding: null });
            return accept(s.state, next, { type: 'change', value: out.value, reason: out.reason }, { type: 'notify' });
        }),
        ACTION: ((s, e) => {
            const c = s.context;
            const entry = c.snapshot.byKey.get(e.key);
            if (!entry || isInert(pc(c), e.key)) return reject(s, 'not actionable');
            return accept(s.state, c, { type: 'action', key: e.key, reason: e.reason, mods: e.mods, ...(e.event ? { event: e.event } : {}) });
        }),
        FOCUS_KEY: ((s, e) => {
            const c = s.context;
            if (e.key === null) return accept('focused', { ...c, focusedKey: null }, { type: 'focusDom', key: null, preventScroll: false });
            if (!navigable(c, e.key)) return reject(s, 'not focusable');
            return accept('focused', { ...c, focusedKey: e.key }, { type: 'focusDom', key: e.key, preventScroll: e.preventScroll ?? e.origin === 'press' });
        }),
        FEEDBACK: ((s, e) => {
            const c = s.context;
            let next: LContext = c;
            const effects: LEffect[] = [];
            if (e.focus !== null && navigable(c, e.focus)) {
                next = { ...next, focusedKey: e.focus };
                effects.push({ type: 'focusDom', key: e.focus, preventScroll: false });
            }
            if (e.select && c.options.selectionMode !== 'none') {
                const keys = c.options.selectionMode === 'single' ? e.select.slice(0, 1) : e.select;
                const state: SelectionState = { selection: new Set(keys), anchor: null, current: null };
                return withRequest({ state: s.state, context: next }, next, state, 'drop', undefined, ...effects);
            }
            return accept(e.focus !== null ? 'focused' : s.state, next, ...effects);
        }),
    },
    on: {
        destroyed: Object.fromEntries(
            ['UPDATE', 'REFRESH', 'COLLECTION', 'FOCUS_IN', 'FOCUS_OUT', 'LOST_EXPIRED', 'NAVIGATE', 'RING', 'TAB', 'TYPE', 'SELECT_ALL', 'ESCAPE', 'SELECT', 'CHECKBOX', 'ACTION', 'FOCUS_KEY', 'REQUEST_DONE', 'FEEDBACK', 'DESTROY'].map(
                (type) => [type, (s: { state: LState; context: LContext }) => ignore(s, 'destroyed')],
            ),
        ) as never,
    },
});

// ---------------------------------------------------------------------------
// Machine G: the gesture owner
// ---------------------------------------------------------------------------

type GState = 'idle' | 'pressing' | 'long' | 'destroyed';

interface GLast {
    readonly key: string;
    readonly pointerType: PointerKind;
    readonly hadPrimary: boolean;
    readonly long: boolean;
}
interface GContext {
    readonly config: PressConfig;
    readonly key: string | null;
    readonly pointerType: PointerKind;
    readonly hadPrimary: boolean;
    readonly longEnabled: boolean;
    readonly last: GLast | null;
    readonly pressedKey: string | null;
}

type GEvent =
    | { type: 'START'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers; policy: ItemPolicy; event?: Event }
    | { type: 'UP'; key: string; pointerType: PointerKind; mods: Modifiers; policy: ItemPolicy; event?: Event }
    | { type: 'PRESS'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers; policy: ItemPolicy; event?: Event }
    | { type: 'END'; key: string }
    | { type: 'DBLCLICK'; key: string; mods: Modifiers; policy: ItemPolicy; event?: Event }
    | { type: 'LONG'; key: string }
    | { type: 'CANCEL' }
    | { type: 'POLICY'; config: PressConfig }
    | { type: 'DESTROY' };

type GEffect =
    | { type: 'select'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event; long?: boolean }
    | { type: 'action'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'bind' }
    | { type: 'release' };

const intentEffect = (intent: 'select' | 'action', key: string, pointerType: PointerKind, mods: Modifiers, event?: Event): GEffect =>
    intent === 'select'
        ? { type: 'select', key, pointerType, mods, ...(event ? { event } : {}) }
        : { type: 'action', key, reason: actionReasonOf(pointerType), mods, ...(event ? { event } : {}) };

const gestureMachine = defineMachine<GState, GContext, GEvent, GEffect>({
    id: 'grid-list-gesture',
    states: ['idle', 'pressing', 'long', 'destroyed'],
    any: {
        POLICY: (s, e) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept(s.state, { ...s.context, config: e.config }, { type: 'bind' })),
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', { ...s.context, pressedKey: null }, { type: 'release' })),
        CANCEL: (s) => (s.state === 'idle' || s.state === 'destroyed' ? ignore(s, 'no press') : accept('idle', { ...s.context, pressedKey: null, last: null })),
        UP: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const intent = interpretPress(e.policy, s.context.config, { phase: 'up', pointerType: e.pointerType, hadPrimary: e.policy.hasPrimaryAction });
            return intent ? accept(s.state, s.context, intentEffect(intent, e.key, e.pointerType, e.mods, e.event)) : ignore(s, 'no intent for this phase');
        },
        PRESS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            const source = s.state !== 'idle' && c.key === e.key ? { hadPrimary: c.hadPrimary, long: s.state === 'long' } : c.last && c.last.key === e.key ? c.last : null;
            if (source?.long) return ignore(s, 'consumed by the long press');
            const hadPrimary = source ? source.hadPrimary : e.policy.hasPrimaryAction;
            const intent = interpretPress(e.policy, c.config, { phase: 'press', pointerType: e.pointerType, key: e.keyName, hadPrimary });
            return intent ? accept(s.state, c, intentEffect(intent, e.key, e.pointerType, e.mods, e.event)) : ignore(s, 'no intent for this phase');
        },
        DBLCLICK: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const pointer = s.state === 'idle' ? s.context.last?.pointerType : s.context.pointerType;
            if (pointer !== 'mouse' || !e.policy.hasSecondaryAction) return ignore(s, 'not a secondary action');
            return accept(s.state, s.context, { type: 'action', key: e.key, reason: 'double-click', mods: e.mods, ...(e.event ? { event: e.event } : {}) });
        },
    },
    on: {
        idle: {
            START: (s, e) => {
                if (!e.policy.pressable) return reject(s, 'not pressable');
                const c = s.context;
                const effects: GEffect[] = [];
                const intent = interpretPress(e.policy, c.config, { phase: 'start', pointerType: e.pointerType, key: e.keyName, hadPrimary: e.policy.hasPrimaryAction });
                if (intent) effects.push(intentEffect(intent, e.key, e.pointerType, e.mods, e.event));
                return accept(
                    'pressing',
                    { ...c, key: e.key, pointerType: e.pointerType, hadPrimary: e.policy.hasPrimaryAction, longEnabled: e.policy.longPressEnabled, pressedKey: e.key },
                    ...effects,
                );
            },
            LONG: (s) => ignore(s, 'no press'),
            END: (s) => ignore(s, 'no press'),
        },
        pressing: {
            START: (s) => ignore(s, 'a press is in progress'),
            LONG: (s, e) => {
                if (e.key !== s.context.key || !s.context.longEnabled) return ignore(s, 'stale long press');
                return accept('long', s.context, { type: 'select', key: e.key, pointerType: 'touch', mods: NO_MODIFIERS, long: true });
            },
            END: (s, e) => {
                if (e.key !== s.context.key) return ignore(s, 'another row');
                const c = s.context;
                return accept('idle', { ...c, key: null, pressedKey: null, last: { key: e.key, pointerType: c.pointerType, hadPrimary: c.hadPrimary, long: false } });
            },
        },
        long: {
            START: (s) => ignore(s, 'a press is in progress'),
            LONG: (s) => ignore(s, 'already long'),
            END: (s, e) => {
                const c = s.context;
                return accept('idle', { ...c, key: null, pressedKey: null, last: { key: e.key, pointerType: c.pointerType, hadPrimary: c.hadPrimary, long: true } });
            },
        },
        destroyed: {
            START: (s) => ignore(s, 'destroyed'),
            LONG: (s) => ignore(s, 'destroyed'),
            END: (s) => ignore(s, 'destroyed'),
        },
    },
});

// ---------------------------------------------------------------------------
// Machine M: the load-more sentinel
// ---------------------------------------------------------------------------

type MState = 'off' | 'armed' | 'requested' | 'destroyed';
interface MContext {
    readonly element: HTMLElement | null;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly epoch: number;
    readonly visible: boolean;
    readonly signature: string;
}
type MEvent =
    | { type: 'PART'; element: HTMLElement | null }
    | { type: 'OPTIONS'; loading: boolean; scrollOffset: number }
    | { type: 'KEYS'; signature: string }
    | { type: 'INTERSECT'; visible: boolean; epoch: number }
    | { type: 'DESTROY' };
type MEffect = { type: 'observe' } | { type: 'unobserve'; element: HTMLElement | null } | { type: 'emit' } | { type: 'announce' } | { type: 'release' };

const loaderMachine = defineMachine<MState, MContext, MEvent, MEffect>({
    id: 'grid-list-loader',
    states: ['off', 'armed', 'requested', 'destroyed'],
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', { ...s.context, element: null }, { type: 'unobserve', element: s.context.element }, { type: 'release' })),
        INTERSECT: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            if (s.state === 'off' || e.epoch !== s.context.epoch) return ignore(s, 'stale report');
            const c = s.context;
            if (s.state === 'armed') {
                if (!e.visible) return accept('armed', { ...c, visible: false });
                if (c.loading) return ignore({ state: s.state, context: { ...c, visible: true } }, 'the host load is in flight');
                return accept('requested', { ...c, visible: true }, { type: 'emit' });
            }
            if (e.visible) return ignore(s, 'a cycle is open');
            return c.loading ? ignore(s, 'the host load is in flight') : accept('armed', { ...c, visible: false });
        },
        OPTIONS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            const effects: MEffect[] = [];
            let state = s.state;
            let epoch = c.epoch;
            if (c.loading && !e.loading && state === 'requested') state = 'armed';
            if (!c.loading && e.loading) effects.push({ type: 'announce' });
            if (e.scrollOffset !== c.scrollOffset && state !== 'off') {
                epoch += 1;
                effects.push({ type: 'observe' });
            }
            if (state === s.state && e.loading === c.loading && e.scrollOffset === c.scrollOffset) return ignore(s, 'unchanged');
            return accept(state, { ...c, loading: e.loading, scrollOffset: e.scrollOffset, epoch }, ...effects);
        },
        KEYS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            if (e.signature === c.signature) return ignore(s, 'nothing changed');
            if (s.state === 'off') return accept('off', { ...c, signature: e.signature });
            return accept('armed', { ...c, signature: e.signature, epoch: c.epoch + 1 }, { type: 'observe' });
        },
        PART: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            if (e.element === c.element) return ignore(s, 'same sentinel');
            if (e.element === null) return accept('off', { ...c, element: null, visible: false }, { type: 'unobserve', element: c.element });
            return accept('armed', { ...c, element: e.element, epoch: c.epoch + 1, visible: false }, { type: 'unobserve', element: c.element }, { type: 'observe' });
        },
    },
    on: {},
});

// ---------------------------------------------------------------------------
// Machine D: the drop adapter
// ---------------------------------------------------------------------------

type DState = 'off' | 'on' | 'settling' | 'destroyed';
interface Settle {
    readonly signature: string;
    readonly keys: readonly string[];
    readonly selection: Selection;
    readonly focusedKey: string | null;
    readonly target: DropTarget;
}
interface DContext {
    readonly drag: boolean;
    readonly drop: boolean;
    readonly settle: Settle | null;
    readonly gen: number;
}
type DEvent =
    | { type: 'CONFIG'; drag: boolean; drop: boolean }
    | { type: 'DROP_DELIVERED'; settle: Settle }
    | { type: 'COLLECTION'; signature: string }
    | { type: 'TIMER'; gen: number }
    | { type: 'DESTROY' };
type DEffect = { type: 'reconcile' } | { type: 'startTimer'; gen: number } | { type: 'feedback'; settle: Settle } | { type: 'release' };

const dropMachine = defineMachine<DState, DContext, DEvent, DEffect>({
    id: 'grid-list-drop',
    states: ['off', 'on', 'settling', 'destroyed'],
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', { ...s.context, settle: null }, { type: 'release' })),
        CONFIG: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const active = e.drag || e.drop;
            const c = { ...s.context, drag: e.drag, drop: e.drop };
            if (!active) return s.state === 'off' ? ignore(s, 'no drag and drop configured') : accept('off', { ...c, settle: null }, { type: 'reconcile' });
            return accept(s.state === 'off' ? 'on' : s.state, c, { type: 'reconcile' });
        },
        DROP_DELIVERED: (s, e) => {
            if (s.state === 'off' || s.state === 'destroyed') return ignore(s, 'not configured');
            const gen = s.context.gen + 1;
            return accept('settling', { ...s.context, settle: e.settle, gen }, { type: 'startTimer', gen });
        },
        COLLECTION: (s, e) => {
            if (s.state !== 'settling' || !s.context.settle) return ignore(s, 'not settling');
            if (e.signature === s.context.settle.signature) return ignore(s, 'keys unchanged');
            return accept('on', { ...s.context, settle: null }, { type: 'feedback', settle: s.context.settle });
        },
        TIMER: (s, e) => {
            if (s.state !== 'settling' || !s.context.settle || e.gen !== s.context.gen) return ignore(s, 'stale timer');
            return accept('on', { ...s.context, settle: null }, { type: 'feedback', settle: s.context.settle });
        },
    },
    on: {},
});

// ---------------------------------------------------------------------------
// Machine S: the selection announcer
// ---------------------------------------------------------------------------

type SState = 'quiet' | 'waiting' | 'destroyed';
interface SContext {
    readonly last: Selection;
    readonly next: Selection | null;
    readonly gen: number;
}
type SEvent =
    | { type: 'SELECTION'; selection: Selection; focused: boolean }
    | { type: 'FOCUS'; focused: boolean }
    | { type: 'FRAME'; gen: number; focused: boolean }
    | { type: 'DESTROY' };
type SEffect = { type: 'announce'; from: Selection; to: Selection } | { type: 'frame'; gen: number } | { type: 'cancel' } | { type: 'release' };

const announceMachine = defineMachine<SState, SContext, SEvent, SEffect>({
    id: 'grid-list-announce',
    states: ['quiet', 'waiting', 'destroyed'],
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', { ...s.context, next: null }, { type: 'cancel' }, { type: 'release' })),
    },
    on: {
        quiet: {
            SELECTION: (s, e) => {
                const c = s.context;
                if (selectionEquals(e.selection, c.last)) return ignore(s, 'unchanged');
                if (e.focused) return accept('quiet', { ...c, last: e.selection }, { type: 'announce', from: c.last, to: e.selection });
                const gen = c.gen + 1;
                return accept('waiting', { ...c, next: e.selection, gen }, { type: 'frame', gen });
            },
            FOCUS: (s) => ignore(s, 'nothing waiting'),
            FRAME: (s) => ignore(s, 'nothing waiting'),
        },
        waiting: {
            SELECTION: (s, e) => {
                const c = s.context;
                if (selectionEquals(e.selection, c.last)) return accept('quiet', { ...c, next: null, gen: c.gen + 1 }, { type: 'cancel' });
                if (e.focused) return accept('quiet', { ...c, last: e.selection, next: null, gen: c.gen + 1 }, { type: 'cancel' }, { type: 'announce', from: c.last, to: e.selection });
                const gen = c.gen + 1;
                return accept('waiting', { ...c, next: e.selection, gen }, { type: 'cancel' }, { type: 'frame', gen });
            },
            FOCUS: (s, e) => {
                const c = s.context;
                if (!e.focused || !c.next) return ignore(s, 'not focused');
                return accept('quiet', { ...c, last: c.next, next: null, gen: c.gen + 1 }, { type: 'cancel' }, { type: 'announce', from: c.last, to: c.next });
            },
            FRAME: (s, e) => {
                const c = s.context;
                if (e.gen !== c.gen || !c.next) return ignore(s, 'stale frame');
                if (e.focused) return accept('quiet', { ...c, last: c.next, next: null }, { type: 'announce', from: c.last, to: c.next });
                return accept('quiet', { ...c, last: c.next, next: null });
            },
        },
        destroyed: {
            SELECTION: (s) => ignore(s, 'destroyed'),
            FOCUS: (s) => ignore(s, 'destroyed'),
            FRAME: (s) => ignore(s, 'destroyed'),
        },
    },
});

// ---------------------------------------------------------------------------
// The attachment
// ---------------------------------------------------------------------------

const ITEM = '[data-ui-part="item"]';
const SECTION = '[data-ui-part="section"]';
const CELL = '[data-ui-part="cell"]';
const KEY_MOVES: Readonly<Record<string, Move>> = {
    ArrowDown: 'below',
    ArrowUp: 'above',
    ArrowRight: 'right',
    ArrowLeft: 'left',
    Home: 'first',
    End: 'last',
    PageDown: 'pageBelow',
    PageUp: 'pageAbove',
};

interface Parts {
    empty: HTMLElement | null;
    loadMore: HTMLElement | null;
    status: HTMLElement | null;
}
interface RowBinding {
    element: HTMLElement;
    scope: ReturnType<ReturnType<typeof lifetime>['child']>;
    press: PressHandle | null;
}
type Where =
    | { kind: 'root' | 'outside' | 'nested' }
    | { kind: 'row' | 'content' | 'interactive' | 'rowNested'; hit: { key: string; element: HTMLElement }; control: HTMLElement | null };

function reportFailure(root: HTMLElement, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
}

function isRenderedWithin(el: HTMLElement, root: HTMLElement): boolean {
    for (let node: HTMLElement | null = el; node && node !== root; node = node.parentElement) if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return false;
    return true;
}

const isTabbableNow = (el: Element | null): boolean => !!el && (el as HTMLElement).tabIndex >= 0;

export function attachGridList(root: HTMLElement, initial: GridListOptions = {}): GridListHandle {
    const first = normaliseOptions(initial);
    const life = lifetime(root, 'grid-list');
    const doc = root.ownerDocument;
    const ownedDisabled = new WeakSet<Element>();
    const ownedInert = new WeakSet<Element>();
    const ownedName = new WeakSet<Element>();
    const ownedLabelledby = new WeakSet<Element>();
    const ownedCheckboxDisabled = new WeakSet<Element>();
    const ownedCheckboxName = new WeakSet<Element>();
    const ownedHandleLabel = new WeakSet<Element>();
    const checkedRecord = new Map<HTMLInputElement, { before: boolean; last: boolean }>();
    const bindings = new Map<string, RowBinding>();
    const sources = new Map<string, { element: HTMLElement; handle: DragSourceHandle; sig: string }>();
    let targetSig = '';
    let targetHandle: DropTargetHandle | null = null;
    let parts: Parts = { empty: null, loadMore: null, status: null };
    let announcer: DndAnnouncer | null = null;
    let announcerEl: HTMLElement | null = null;
    let sentinel: SentinelHandle | null = null;
    let cancelFrame: () => void = () => undefined;
    let destroyed = false;
    let opening = false;
    let hintWritten = false;
    let scrollPos = { top: 0, left: 0 };
    let typedBuffer = '';
    let typeFrom = -1;
    let lastError: unknown = null;
    let inputKind: PointerKind = 'mouse';
    let rootIntent = false;
    /** The key (Enter or Space) pressed on a drag handle whose release starts the keyboard drag (OB-7). */
    let handleKey: string | null = null;

    const hostDisabled = (el: HTMLElement): boolean =>
        el.matches(':disabled,[disabled],[data-ui-disabled]') || (el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el));

    // -- scanning ---------------------------------------------------------
    function single(selector: string, name: string): HTMLElement | null {
        const found = owned(root, selector);
        if (found.length > 1) throw new GridListStructureError(`grid list allows at most one ${name} part, found ${found.length}`);
        return found[0] ?? null;
    }
    function slot<T extends HTMLElement>(item: HTMLElement, key: string, name: string, tag: string | null): T | null {
        const found = owned<T>(item, `[data-ui-part="${name}"]`);
        if (found.length > 1) throw new GridListStructureError(`row "${key}" has more than one ${name} part`);
        const el = found[0] ?? null;
        if (el && tag === 'checkbox' && !(el instanceof HTMLInputElement && el.type === 'checkbox'))
            throw new GridListStructureError(`the ${name} part of row "${key}" must be an input of type checkbox`);
        if (el && tag === 'button' && el.localName !== 'button') throw new GridListStructureError(`the ${name} part of row "${key}" must be a button`);
        if (el && tag === 'a' && !(el.localName === 'a' && el.hasAttribute('href'))) throw new GridListStructureError(`the ${name} part of row "${key}" must be an a element with an href`);
        return el;
    }

    function scanDom(o: Norm): { snapshot: Snapshot; parts: Parts; emptyTabbable: boolean } {
        const sectionEls = owned(root, SECTION);
        const sectionKeys = new Set<string>();
        for (const el of sectionEls) {
            for (let p = el.parentElement; p && p !== root; p = p.parentElement)
                if (p.matches(SECTION)) throw new GridListStructureError('a grid list section cannot contain another section');
            const k = el.getAttribute('data-ui-key');
            if (!k) throw new CollectionError('grid list section requires a non-empty data-ui-key');
            if (sectionKeys.has(k)) throw new CollectionError(`grid list has duplicate data-ui-key "${k}"`);
            sectionKeys.add(k);
        }
        const items = scanCollection(root, ITEM, SECTION, { isDisabled: hostDisabled });
        const extras = new Map<string, Pick<Entry, 'cell' | 'link' | 'checkbox' | 'handle' | 'label' | 'description'>>();
        for (const item of items) {
            if (sectionKeys.has(item.key)) throw new CollectionError(`grid list has duplicate data-ui-key "${item.key}" (a row and a section)`);
            for (let p = item.element.parentElement; p && p !== root; p = p.parentElement)
                if (p.matches(ITEM)) throw new GridListStructureError(`row "${item.key}" is inside another row`);
            const cells = owned(item.element, CELL);
            if (cells.length !== 1) throw new GridListStructureError(`row "${item.key}" must contain exactly one cell part, found ${cells.length}`);
            extras.set(item.key, {
                cell: cells[0] as HTMLElement,
                link: slot<HTMLAnchorElement>(item.element, item.key, 'link', 'a'),
                checkbox: slot<HTMLInputElement>(item.element, item.key, 'selection-checkbox', 'checkbox'),
                handle: slot<HTMLButtonElement>(item.element, item.key, 'drag-handle', 'button'),
                label: slot(item.element, item.key, 'label', null),
                description: slot(item.element, item.key, 'description', null),
            });
        }
        const headers = owned(root, '[data-ui-part="header"]');
        const sections: SectionInfo[] = sectionEls.map((element) => {
            const mine = headers.filter((h) => h.closest(SECTION) === element);
            if (mine.length > 1) throw new GridListStructureError(`section "${element.getAttribute('data-ui-key')}" has more than one header`);
            return { key: element.getAttribute('data-ui-key') as string, element, header: mine[0] ?? null };
        });
        const nextParts: Parts = {
            empty: single('[data-ui-part="empty"]', 'empty'),
            loadMore: single('[data-ui-part="load-more"]', 'load-more'),
            status: single('[data-ui-part="status"]', 'status'),
        };
        if (nextParts.empty && owned(nextParts.empty, CELL).length !== 1) throw new GridListStructureError('the empty part must contain exactly one cell part');
        const labelOf = (el: HTMLElement | null, label: HTMLElement | null, text: string): string =>
            (el?.getAttribute('data-ui-text') ?? label?.textContent ?? text).replace(/\s+/g, ' ').trim();
        const toEntry = (k: string, element: HTMLElement | null, text: string, disabled: boolean, section: string | null): Entry => {
            const x = extras.get(k);
            return {
                key: k,
                element,
                cell: x?.cell ?? null,
                text,
                hostDisabled: disabled,
                section,
                rendered: element ? isRenderedWithin(element, root) : true,
                isLink: !!x?.link,
                hasActionAttribute: !!element?.hasAttribute('data-ui-action'),
                focusMode: element?.getAttribute('data-ui-focus-mode') === 'child' ? 'child' : 'row',
                arrowNavigation: !!element?.hasAttribute('data-ui-arrow-navigation'),
                link: x?.link ?? null,
                checkbox: x?.checkbox ?? null,
                handle: x?.handle ?? null,
                label: x?.label ?? null,
                description: x?.description ?? null,
            };
        };
        let entries: Entry[];
        if (o.source) {
            const mounted = new Map(items.map((i) => [i.key, i]));
            const list = o.source.entries();
            const known = new Set(list.map((entry) => entry.key));
            for (const item of items) if (!known.has(item.key)) throw new CollectionError(`mounted row "${item.key}" is not an entry of the collection source`);
            entries = list.map((entry) => {
                const m = mounted.get(entry.key);
                return toEntry(entry.key, m?.element ?? null, entry.textValue, !!entry.disabled || !!m?.disabled, entry.section ?? m?.section ?? null);
            });
        } else entries = items.map((i) => toEntry(i.key, i.element, labelOf(i.element, extras.get(i.key)?.label ?? null, i.textValue), i.disabled, i.section));
        return { snapshot: makeSnapshot(entries, sections), parts: nextParts, emptyTabbable: nextParts.empty ? tabbables(nextParts.empty).length > 0 : false };
    }

    // -- helpers over the machine's context ---------------------------------
    const ctx = (): LContext => list.snapshot.context;
    const policyCtx = (): PolicyContext => pc(ctx());
    const dndMessages = (): DndMessages => dndMessagesFor(localeOf(root), undefined);
    const message = (name: Parameters<typeof messageFor>[1]): string => messageFor(ctx().options, name, localeOf(root));

    function rowOf(target: EventTarget | null): { key: string; element: HTMLElement } | null {
        if (!(target instanceof Element)) return null;
        for (let node: Element | null = target; node && node !== root; node = node.parentElement) {
            if (!(node instanceof HTMLElement) || !node.matches(ITEM) || boundaryOf(node, root) !== root) continue;
            const key = node.getAttribute('data-ui-key');
            return key && ctx().snapshot.byKey.get(key)?.element === node ? { key, element: node } : null;
        }
        return null;
    }
    function locate(target: EventTarget | null): Where {
        if (target === root) return { kind: 'root' };
        const hit = rowOf(target);
        if (!hit) return target instanceof Element && boundaryOf(target, root) !== root ? { kind: 'nested' } : { kind: 'outside' };
        const cls = classifyTarget(target, hit.element);
        return { kind: cls.kind === 'nested' ? 'rowNested' : cls.kind, hit, control: cls.control };
    }
    function ensureId(el: HTMLElement): string {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'grid-list'));
        return el.id;
    }
    function keysForDragFrom(c: LContext, key: string): ReadonlySet<string> {
        const p = pc(c);
        if (!isSelected(p, key)) return new Set([key]);
        return new Set(c.snapshot.order.filter((k) => isSelected(p, k)));
    }
    const draggableOn = (c: LContext): boolean => !!c.options.dragAndDrop && typeof c.options.dragAndDrop.getItems === 'function' && !c.options.dragAndDrop.disabled;

    // -- projection ---------------------------------------------------------
    function setChecked(cb: HTMLInputElement, want: boolean): void {
        const record = checkedRecord.get(cb) ?? { before: cb.checked, last: want };
        checkedRecord.set(cb, record);
        if (cb.checked !== want) cb.checked = want;
        record.last = want;
    }

    function projectItem(c: LContext, entry: Entry): void {
        const el = entry.element;
        if (!el) return;
        const o = c.options;
        const p = pc(c);
        const policy = itemPolicy(p, entry.key);
        const selected = isSelected(p, entry.key);
        life.attr(el, 'role', 'row');
        life.attr(el, 'aria-selected', o.selectionMode !== 'none' && isSelectable(p, entry.key) ? String(selected) : null);
        const hostAuthored = el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el);
        if (policy.inert && !hostAuthored) {
            life.attr(el, 'aria-disabled', 'true');
            ownedDisabled.add(el);
        } else if (!policy.inert && ownedDisabled.has(el)) {
            life.restoreAttrs(el, ['aria-disabled']);
            ownedDisabled.delete(el);
        }
        if (policy.inert) life.restoreAttrs(el, ['tabindex']);
        else {
            const nav = effectiveNavigation(o);
            const childOnly = entry.focusMode === 'child' && entry.arrowNavigation && nav === 'tab';
            life.attr(el, 'tabindex', c.focusedKey === entry.key && !childOnly ? '0' : '-1');
        }
        const cell = entry.cell;
        if (cell) {
            life.attr(cell, 'role', 'gridcell');
            if (o.source) life.attr(cell, 'aria-colindex', '1');
            else life.restoreAttrs(cell, ['aria-colindex']);
            const hostInert = cell.hasAttribute('inert') && !ownedInert.has(cell);
            if (policy.inert && !hostInert) {
                life.attr(cell, 'inert', '');
                ownedInert.add(cell);
            } else if (!policy.inert && ownedInert.has(cell)) {
                life.restoreAttrs(cell, ['inert']);
                ownedInert.delete(cell);
            }
        }
        if (entry.label) ensureId(entry.label);
        if (entry.description) ensureId(entry.description);
        const hostNamed = (el.hasAttribute('aria-label') && !ownedName.has(el)) || (el.hasAttribute('aria-labelledby') && !ownedLabelledby.has(el));
        if (!hostNamed && entry.text) {
            life.attr(el, 'aria-label', entry.text);
            ownedName.add(el);
            if (entry.description) {
                life.attr(el, 'aria-labelledby', `${ensureId(el)} ${ensureId(entry.description)}`);
                ownedLabelledby.add(el);
            } else if (ownedLabelledby.has(el)) {
                life.restoreAttrs(el, ['aria-labelledby']);
                ownedLabelledby.delete(el);
            }
        } else if (!hostNamed) {
            if (ownedName.has(el)) life.restoreAttrs(el, ['aria-label']);
            if (ownedLabelledby.has(el)) life.restoreAttrs(el, ['aria-labelledby']);
            ownedName.delete(el);
            ownedLabelledby.delete(el);
        }
        if (o.source) life.attr(el, 'aria-rowindex', String(c.snapshot.fullOrder.indexOf(entry.key) + 1));
        else life.restoreAttrs(el, ['aria-rowindex']);
        const cb = entry.checkbox;
        if (cb) {
            setChecked(cb, o.selectionMode !== 'none' && selected);
            const wantDisabled = !policy.allowsSelection;
            const hostDisabledCb = cb.hasAttribute('disabled') && !ownedCheckboxDisabled.has(cb);
            if (wantDisabled && !hostDisabledCb) {
                life.attr(cb, 'disabled', '');
                ownedCheckboxDisabled.add(cb);
            } else if (!wantDisabled && ownedCheckboxDisabled.has(cb)) {
                life.restoreAttrs(cb, ['disabled']);
                ownedCheckboxDisabled.delete(cb);
            }
            const hostNamedCb = (cb.hasAttribute('aria-label') || cb.hasAttribute('aria-labelledby')) && !ownedCheckboxName.has(cb);
            if (!hostNamedCb) {
                life.attr(cb, 'aria-label', message('selectLabel'));
                life.attr(cb, 'aria-labelledby', `${ensureId(cb)} ${ensureId(el)}`);
                ownedCheckboxName.add(cb);
            }
        }
        const handle = entry.handle;
        if (handle) {
            const hostNamedHandle = (handle.hasAttribute('aria-label') || handle.hasAttribute('aria-labelledby')) && !ownedHandleLabel.has(handle);
            if (draggableOn(c) && !policy.inert && !hostNamedHandle) {
                const keys = keysForDragFrom(c, entry.key);
                const m = dndMessages();
                const text = keys.size > 1 && selected ? formatMessage(m.dragSelectedItems, { count: keys.size }, localeOf(root)) : formatMessage(m.dragItem, { itemText: entry.text }, localeOf(root));
                life.attr(handle, 'aria-label', text);
                ownedHandleLabel.add(handle);
            } else if (ownedHandleLabel.has(handle) && !hostNamedHandle) {
                life.restoreAttrs(handle, ['aria-label']);
                ownedHandleLabel.delete(handle);
            }
        }
        projectTokens(life, el, [selected && 'selected', policy.inert && 'disabled', gesture.snapshot.context.pressedKey === entry.key && 'pressed']);
        projectExtension(life, el, 'data-ui-unavailable', policy.unavailable ? 'true' : null);
    }

    function projectHint(c: LContext): void {
        const o = c.options;
        const view = doc.defaultView;
        const anyAction = o.actions || c.snapshot.entries.some((e) => e.hasActionAttribute || e.isLink);
        const want =
            c.behavior === 'replace' && o.selectionMode !== 'none' && anyAction && modality() !== 'keyboard' && view && 'ontouchstart' in view ? message('longPressToSelect') : null;
        const hostHas = root.hasAttribute('aria-description') && !hintWritten;
        if (hostHas) return;
        if (want !== null) {
            life.attr(root, 'aria-description', want);
            hintWritten = true;
        } else if (hintWritten) {
            life.restoreAttrs(root, ['aria-description']);
            hintWritten = false;
        }
    }

    function projectAll(c: LContext): void {
        const o = c.options;
        life.attr(root, 'role', 'grid');
        life.attr(root, 'aria-multiselectable', o.selectionMode === 'multiple' ? 'true' : null);
        if (o.source) {
            life.attr(root, 'aria-rowcount', String(o.source.entries().length));
            life.attr(root, 'aria-colcount', '1');
        } else life.restoreAttrs(root, ['aria-rowcount', 'aria-colcount']);
        projectExtension(life, root, 'data-ui-orientation', o.orientation);
        projectExtension(life, root, 'data-ui-layout', o.layout);
        projectTokens(life, root, [c.snapshot.empty && 'empty']);
        const focusedValid = c.focusedKey !== null && navigable(c, c.focusedKey) && !!c.snapshot.byKey.get(c.focusedKey)?.element;
        life.attr(root, 'tabindex', c.snapshot.empty ? (c.emptyTabbable ? '-1' : '0') : focusedValid ? '-1' : '0');
        for (const entry of c.snapshot.entries) projectItem(c, entry);
        for (const section of c.snapshot.sections) {
            life.attr(section.element, 'role', 'rowgroup');
            if (section.header) {
                life.attr(section.header, 'role', 'presentation');
                life.attr(section.element, 'aria-labelledby', ensureId(section.header));
            } else life.restoreAttrs(section.element, ['aria-labelledby']);
        }
        if (parts.empty) {
            life.attr(parts.empty, 'hidden', c.snapshot.empty ? null : '');
            const cell = owned(parts.empty, CELL)[0];
            if (c.snapshot.empty) {
                life.attr(parts.empty, 'role', 'row');
                life.attr(parts.empty, 'aria-rowindex', '1');
                if (cell) life.attr(cell, 'role', 'gridcell');
            } else {
                life.restoreAttrs(parts.empty, ['role', 'aria-rowindex']);
                if (cell) life.restoreAttrs(cell, ['role']);
            }
        }
        projectHint(c);
    }

    // -- delegate -----------------------------------------------------------
    function delegate(c: LContext): ListDelegate {
        const p = pc(c);
        return createListDelegate({
            entries: (): DelegateEntry[] => navigableKeys(c).map((key) => ({ key, textValue: c.snapshot.byKey.get(key)?.text ?? '', disabled: isInert(p, key) })),
            rect: (key) => {
                const el = c.snapshot.byKey.get(key)?.element;
                return el ? itemRect(root, el) : null;
            },
            visible: () => ({ x: root.scrollLeft, y: root.scrollTop, width: root.clientWidth, height: root.clientHeight }),
            content: () => ({ width: root.scrollWidth, height: root.scrollHeight }),
            scrollable: () => (c.options.orientation === 'horizontal' && c.options.layout === 'stack' ? root.scrollWidth > root.clientWidth : root.scrollHeight > root.clientHeight),
            layout: c.options.layout,
            orientation: c.options.orientation,
            direction: () => directionOf(root),
            disabledBehavior: c.options.disabledBehavior,
        });
    }

    /** The key a navigation key would focus, or `undefined` when the layout does not handle the key. */
    function resolveMove(c: LContext, move: Move): string | null | undefined {
        const d = delegate(c);
        const fk = c.focusedKey !== null && navigable(c, c.focusedKey) ? c.focusedKey : null;
        switch (move) {
            case 'below':
                return fk !== null ? d.below(fk) : d.first();
            case 'above':
                return fk !== null ? d.above(fk) : d.last();
            case 'right':
                if (!d.rightOf) return undefined;
                return fk !== null ? d.rightOf(fk) : d.first();
            case 'left':
                if (!d.leftOf) return undefined;
                return fk !== null ? d.leftOf(fk) : d.first();
            case 'first':
                return d.first();
            case 'last':
                return d.last();
            case 'pageBelow':
                return fk !== null ? d.pageBelow(fk) : null;
            case 'pageAbove':
                return fk !== null ? d.pageAbove(fk) : null;
        }
    }

    // -- focus helpers -------------------------------------------------------
    function focusRow(entry: Entry | undefined, el: HTMLElement, preventScroll: boolean): void {
        const active = doc.activeElement;
        const within = active !== el && !!active && el.contains(active);
        if (entry?.focusMode === 'child') {
            if (within) return;
            const target = tabbablesIn(el)[0];
            (target ?? el).focus({ preventScroll });
            return;
        }
        if (within) return;
        el.focus({ preventScroll });
    }

    // -- machine L ------------------------------------------------------------
    const dragSession = observeDragSession(life, doc);
    const modality = observeModality(life, doc, () => {
        if (list) projectHint(ctx());
    });
    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });

    const initialScan = (() => {
        try {
            const scanned = scanDom(first);
            parts = scanned.parts;
            return scanned;
        } catch (error: unknown) {
            life.destroy();
            throw error;
        }
    })();

    const controlled = first.selectedKeys !== undefined;
    const initialSelection = first.selectedKeys ?? first.defaultSelectedKeys;
    const list: MachineOwner<LState, LContext, LEvent> = createOwner(
        listMachine,
        {
            state: 'idle',
            context: {
                options: first,
                controlled,
                selection: initialSelection,
                anchor: null,
                current: null,
                pending: null,
                outstanding: null,
                serial: 0,
                behavior: first.selectionBehavior,
                snapshot: initialScan.snapshot,
                focusedKey: null,
                lostFocus: null,
                autoFocusDone: false,
                reported: null,
                emptyTabbable: initialScan.emptyTabbable,
            },
        },
        {
            owner: 'grid-list',
            commit(next, previous) {
                if (next.state === 'destroyed') return;
                projectAll(next.context);
                if (previous.state !== next.state && (next.state === 'focused' || previous.state === 'focused')) announcerOwner?.send({ type: 'FOCUS', focused: next.state === 'focused' });
            },
            run(effect, self) {
                const c = self.snapshot.context;
                switch (effect.type) {
                    case 'scan': {
                        try {
                            const scanned = scanDom(c.options);
                            parts = scanned.parts;
                            self.send({ type: 'COLLECTION', snapshot: scanned.snapshot, error: null, activeInside: root.contains(doc.activeElement), emptyTabbable: scanned.emptyTabbable });
                        } catch (error: unknown) {
                            const message = error instanceof Error ? error.message : String(error);
                            lastError = error;
                            self.send({ type: 'COLLECTION', snapshot: null, error: message, activeInside: root.contains(doc.activeElement), emptyTabbable: c.emptyTabbable });
                        }
                        return;
                    }
                    case 'notify':
                        notifyOwners(c);
                        return;
                    case 'focusDom': {
                        if (effect.restoreScroll) {
                            root.scrollTop = scrollPos.top;
                            root.scrollLeft = scrollPos.left;
                        }
                        if (effect.key === null) {
                            // A deliberate move to the root is not a focus entry: mark it so the entry rule does not pick a row.
                            rootIntent = true;
                            life.task(() => {
                                rootIntent = false;
                            });
                            root.focus({ preventScroll: effect.preventScroll });
                            return;
                        }
                        const entry = c.snapshot.byKey.get(effect.key);
                        const revealed = entry?.element ? null : (c.options.source?.reveal(effect.key) ?? null);
                        const el = entry?.element ?? revealed;
                        // A freshly revealed row is not projected yet: make it focusable now, the next reconcile sets its tab stop.
                        if (revealed && !revealed.hasAttribute('tabindex')) life.attr(revealed, 'tabindex', '-1');
                        if (el) focusRow(entry, el, effect.preventScroll);
                        return;
                    }
                    case 'ring': {
                        const row = c.snapshot.byKey.get(effect.key)?.element;
                        if (!row) return;
                        const ring = [row, ...focusablesIn(row)];
                        const at = ring.indexOf(doc.activeElement as HTMLElement);
                        const index = at === -1 ? 0 : at;
                        const next = ring[(index + (effect.dir === 'next' ? 1 : ring.length - 1)) % ring.length];
                        next?.focus();
                        return;
                    }
                    case 'tabOut': {
                        if (effect.shift) {
                            root.focus({ preventScroll: true });
                            return;
                        }
                        const last = tabbables(root).at(-1);
                        const active = doc.activeElement;
                        if (last && (!last.contains(active) || !isTabbableNow(active))) last.focus({ preventScroll: true });
                        return;
                    }
                    case 'request': {
                        const verdict = c.options.raw.onSelectionChange?.({ value: effect.value, reason: effect.reason, ...(effect.event ? { originalEvent: effect.event } : {}) });
                        self.send({ type: 'REQUEST_DONE', serial: effect.serial, cancelled: verdict === false });
                        return;
                    }
                    case 'change':
                        c.options.raw.onSelectionCommit?.({ value: effect.value, reason: effect.reason });
                        return;
                    case 'action':
                        performAction(c, effect.key, effect.reason, effect.mods, effect.event);
                        return;
                    case 'announce':
                        announcer?.announce(message('noResults'));
                        return;
                    case 'reportError':
                        reportFailure(root, lastError ?? new Error(effect.message));
                        return;
                    case 'expireLost':
                        life.task(() => list.send({ type: 'LOST_EXPIRED' }));
                        return;
                    case 'release':
                        releaseAll();
                        return;
                }
            },
        },
    );

    // -- action and links -----------------------------------------------------
    function performAction(c: LContext, key: string, reason: ActionReason, mods: Modifiers, event?: Event): void {
        const entry = c.snapshot.byKey.get(key);
        const el = entry?.element;
        if (!entry || !el) return;
        const detail: ActionDetail = {
            key,
            reason,
            element: el,
            href: entry.link ? entry.link.getAttribute('href') : null,
            ...mods,
            ...(event ? { originalEvent: event } : {}),
        };
        c.options.raw.onAction?.(detail);
        if (entry.link && !isInert(pc(c), key)) {
            opening = true;
            try {
                const view = doc.defaultView;
                entry.link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, button: 0, ...(view ? { view } : {}), ...mods }));
            } finally {
                opening = false;
            }
        }
    }

    // -- machine G ------------------------------------------------------------
    const gesture: MachineOwner<GState, GContext, GEvent> = createOwner(
        gestureMachine,
        {
            state: 'idle',
            context: { config: { pressUp: false, differentOrigin: false }, key: null, pointerType: 'mouse', hadPrimary: false, longEnabled: false, last: null, pressedKey: null },
        },
        {
            owner: 'grid-list',
            commit(next, previous) {
                const a = previous.context.pressedKey;
                const b = next.context.pressedKey;
                if (a === b || next.state === 'destroyed') return;
                const c = ctx();
                for (const k of [a, b]) {
                    const entry = k ? c.snapshot.byKey.get(k) : undefined;
                    if (entry) projectItem(c, entry);
                }
            },
            run(effect) {
                switch (effect.type) {
                    case 'select':
                        list.send({ type: 'SELECT', key: effect.key, pointerType: effect.pointerType, mods: effect.mods, ...(effect.event ? { event: effect.event } : {}), ...(effect.long ? { long: true } : {}) });
                        return;
                    case 'action':
                        list.send({ type: 'ACTION', key: effect.key, reason: effect.reason, mods: effect.mods, ...(effect.event ? { event: effect.event } : {}) });
                        return;
                    case 'bind':
                        bindRows();
                        return;
                    case 'release':
                        for (const b of bindings.values()) b.scope.destroy();
                        bindings.clear();
                        return;
                }
            },
        },
    );

    const modsOf = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): Modifiers => ({
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
    });

    function onPhase(key: string, d: PressDetail): void {
        const policy = itemPolicy(policyCtx(), key);
        const mods = modsOf(d);
        if (d.phase === 'start') gesture.send({ type: 'START', key, pointerType: d.pointerType, keyName: d.key, mods, policy });
        else if (d.phase === 'up') {
            if (d.pointerType === 'keyboard') gesture.send({ type: 'PRESS', key, pointerType: 'keyboard', keyName: d.key, mods, policy });
            else gesture.send({ type: 'UP', key, pointerType: d.pointerType, mods, policy });
        } else if (d.phase === 'end') gesture.send({ type: 'END', key });
    }
    function onActivate(key: string, d: ActivationDetail): void {
        if (opening) return;
        const policy = itemPolicy(policyCtx(), key);
        gesture.send({ type: 'PRESS', key, pointerType: d.pointerType, keyName: d.pointerType === 'keyboard' ? 'Enter' : undefined, mods: modsOf(d.originalEvent), policy, event: d.originalEvent });
    }

    // Per-row bindings: the press handle (with the interactive-child filter) and the double click.
    function bindRows(): void {
        const c = ctx();
        const p = pc(c);
        for (const [key, binding] of [...bindings]) {
            const entry = c.snapshot.byKey.get(key);
            if (!entry || entry.element !== binding.element) {
                binding.scope.destroy();
                bindings.delete(key);
            }
        }
        for (const entry of c.snapshot.entries) {
            const el = entry.element;
            if (!el) continue;
            const policy = itemPolicy(p, entry.key);
            let binding = bindings.get(entry.key);
            const key = entry.key;
            if (!binding) {
                const scope = life.child(`row:${entry.key}`);
                binding = { element: el, scope, press: null };
                bindings.set(entry.key, binding);
                scope.listen(el, 'dblclick', (event) => {
                    const cls = classifyTarget(event.target, el).kind;
                    if (cls === 'interactive' || cls === 'nested') return;
                    const pol = itemPolicy(policyCtx(), key);
                    if (pol.hasSecondaryAction) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                    gesture.send({ type: 'DBLCLICK', key, mods: modsOf(event as MouseEvent), policy: pol, event });
                });
            }
            const options = {
                accepts: (event: Event): boolean => {
                    const kind = classifyTarget(event.target, el).kind;
                    return event instanceof KeyboardEvent ? kind === 'row' : kind === 'row' || kind === 'content';
                },
                onPhase: (d: PressDetail) => onPhase(key, d),
                onActivate: (d: ActivationDetail) => onActivate(key, d),
                ...(policy.longPressEnabled ? { longPress: { pointerTypes: ['touch'] as PointerKind[], threshold: 500, onLongPress: () => gesture.send({ type: 'LONG', key }) } } : {}),
            };
            if (policy.pressable && !binding.press) binding.press = attachPress(el, binding.scope, options);
            else if (policy.pressable && binding.press) binding.press.update(options);
            else if (!policy.pressable && binding.press) {
                binding.press.destroy();
                binding.press = null;
            }
        }
    }

    // -- machine M ------------------------------------------------------------
    const loader: MachineOwner<MState, MContext, MEvent> = createOwner(
        loaderMachine,
        { state: 'off', context: { element: null, loading: false, scrollOffset: 1, epoch: 0, visible: false, signature: '' } },
        {
            owner: 'grid-list',
            commit(next) {
                const el = next.context.element;
                if (!el || next.state === 'destroyed') return;
                life.attr(el, 'data-ui-activity', next.context.loading ? 'loading' : 'idle');
                const content = (el.textContent ?? '').trim() !== '' || el.children.length > 0;
                const cell = owned(el, CELL)[0];
                if (next.context.loading && content) {
                    life.attr(el, 'role', 'row');
                    if (cell) life.attr(cell, 'role', 'gridcell');
                } else {
                    life.restoreAttrs(el, ['role']);
                    if (cell) life.restoreAttrs(cell, ['role']);
                }
            },
            run(effect) {
                const c = loader.snapshot.context;
                switch (effect.type) {
                    case 'observe': {
                        sentinel?.destroy();
                        sentinel = null;
                        if (!c.element) return;
                        const epoch = c.epoch;
                        sentinel = observeSentinel(life, c.element, { scrollOffset: c.scrollOffset, onChange: (visible) => loader.send({ type: 'INTERSECT', visible, epoch }) });
                        return;
                    }
                    case 'unobserve':
                        sentinel?.destroy();
                        sentinel = null;
                        if (effect.element) {
                            life.restoreAttrs(effect.element, ['data-ui-activity', 'role']);
                            const cell = owned(effect.element, CELL)[0];
                            if (cell) life.restoreAttrs(cell, ['role']);
                        }
                        return;
                    case 'emit':
                        ctx().options.raw.onLoadMore?.({ reason: 'sentinel' });
                        return;
                    case 'announce':
                        announcer?.announce(message('loadingMore'));
                        return;
                    case 'release':
                        sentinel?.destroy();
                        sentinel = null;
                        return;
                }
            },
        },
    );

    // -- machine D and the shared drag and drop module ------------------------------
    function labelFor(target: DropTarget): string {
        const c = ctx();
        const m = dndMessages();
        const locale = localeOf(root);
        const text = (k: string): string => c.snapshot.byKey.get(k)?.text ?? k;
        if (target.type === 'root') return m.dropOnRoot;
        const at = c.snapshot.order.indexOf(target.key);
        if (target.dropPosition === 'on') return formatMessage(m.dropOnItem, { itemText: text(target.key) }, locale);
        if (target.dropPosition === 'before') {
            const previous = at > 0 ? (c.snapshot.order[at - 1] as string) : null;
            return previous === null
                ? formatMessage(m.insertBefore, { itemText: text(target.key) }, locale)
                : formatMessage(m.insertBetween, { beforeItemText: text(previous), afterItemText: text(target.key) }, locale);
        }
        const next = at >= 0 && at < c.snapshot.order.length - 1 ? (c.snapshot.order[at + 1] as string) : null;
        return next === null
            ? formatMessage(m.insertAfter, { itemText: text(target.key) }, locale)
            : formatMessage(m.insertBetween, { beforeItemText: text(target.key), afterItemText: text(next) }, locale);
    }

    type DropOperationList = import('../../internal/dnd').DropOperation[];

    function sourceSpec(entry: Entry) {
        const key = entry.key;
        const el = entry.element as HTMLElement;
        const c = ctx();
        const keys = keysForDragFrom(c, key);
        const m = dndMessages();
        const count = keys.size;
        const dnd = c.options.dragAndDrop;
        const locale = localeOf(root);
        const handle = entry.handle;
        const messageOverrides: Partial<DndMessages> =
            count > 1 && !handle
                ? {
                      dragDescriptionKeyboard: formatMessage(m.dragSelectedKeyboard, { count }, locale),
                      dragDescriptionKeyboardAlt: formatMessage(m.dragSelectedKeyboardAlt, { count }, locale),
                  }
                : {};
        const callbacks = () => ctx().options.raw;
        return {
            element: el,
            disabled: !!dnd?.disabled,
            getItems: () => (ctx().options.dragAndDrop?.getItems ? [...(ctx().options.dragAndDrop?.getItems?.(keysForDragFrom(ctx(), key)) ?? [])] : []),
            ...(dnd?.getAllowedDropOperations ? { getAllowedDropOperations: () => [...(ctx().options.dragAndDrop?.getAllowedDropOperations?.() ?? ['move', 'copy', 'link'])] as DropOperationList } : {}),
            keys: () => keysForDragFrom(ctx(), key),
            collection: root,
            draggedElements: () => [...keysForDragFrom(ctx(), key)].map((k) => ctx().snapshot.byKey.get(k)?.element).filter((x): x is HTMLElement => !!x),
            ...(handle ? { affordance: handle, pointerSource: dnd?.pointerDragSource === 'handle' ? ('affordance' as const) : ('element' as const) } : {}),
            startKeys: itemPolicy(pc(c), key).hasAction ? ('Alt+Enter' as const) : ('Enter' as const),
            ...(announcer ? { announcer } : {}),
            messages: messageOverrides,
            onDragStart: (detail: import('../../internal/dnd').DragStartDetail) => {
                const out: GridListDragStart = { ...detail, key, element: el, keys: detail.keys ?? keysForDragFrom(ctx(), key) };
                return callbacks().onDragStart?.(out);
            },
            onDragMove: (detail: import('../../internal/dnd').DragMoveDetail) => {
                const out: GridListDragMove = { ...detail, key, element: el, keys: detail.keys ?? keysForDragFrom(ctx(), key) };
                callbacks().onDragMove?.(out);
            },
            onDragEnd: (detail: import('../../internal/dnd').DragEndDetail) => {
                const out: GridListDragEnd = { ...detail, key, element: el, keys: detail.keys ?? new Set([key]) };
                callbacks().onDragEnd?.(out);
            },
        };
    }

    function targetSpec(): import('../../internal/dnd').DropTargetSpec {
        const c = ctx();
        const dnd = c.options.dragAndDrop;
        const dropCtx = () => ({ dragAndDrop: ctx().options.dragAndDrop, snapshot: ctx().snapshot });
        const raw = () => ctx().options.raw;
        return {
            element: root,
            disabled: !!dnd?.disabled,
            acceptedDragTypes: dnd?.acceptedDragTypes ?? 'all',
            getDropOperation: (types, allowed, target) => {
                // The shared module reports any registered source as internal; only a source inside this root is.
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                return eligibleDropOperation(dropCtx(), types, allowed, target, { isInternal: internal, keys: internal ? info.keys : null });
            },
            ...(dnd?.shouldAcceptItemDrop ? { acceptsItemDrop: (target, types) => ctx().options.dragAndDrop?.shouldAcceptItemDrop?.(target, types) ?? true } : {}),
            ...(dnd?.dropActivateDelay !== undefined ? { dropActivateDelay: dnd.dropActivateDelay } : {}),
            ...(announcer ? { announcer } : {}),
            collection: {
                targets: () => dropTargets(ctx().snapshot.order),
                has: (t) => t.type === 'root' || !!ctx().snapshot.byKey.get(t.key)?.rendered,
                reveal: (t) => {
                    if (t.type === 'root') return root;
                    const entry = ctx().snapshot.byKey.get(t.key);
                    return entry?.element ?? ctx().options.source?.reveal(t.key) ?? null;
                },
                label: labelFor,
                orientation: c.options.orientation,
                targetAtPoint: (x, y, isValid) => {
                    const cc = ctx();
                    const target = dropTargetAtPoint(
                        cc.snapshot.order,
                        (k) => cc.snapshot.byKey.get(k)?.element?.getBoundingClientRect() ?? null,
                        x,
                        y,
                        isValid,
                        cc.options.layout,
                        cc.options.orientation,
                        directionOf(root),
                    );
                    if (isValid(target)) return target;
                    return isValid({ type: 'root' }) ? { type: 'root' } : null;
                },
                initialTarget: (_types, isValid) => {
                    const cc = ctx();
                    const p = pc(cc);
                    let key = cc.focusedKey;
                    let position: 'before' | 'after' = 'after';
                    if (key !== null && isSelected(p, key)) {
                        const selected = cc.snapshot.order.filter((k) => isSelected(p, k));
                        if (selected.length > 1 && selected[0] === key) position = 'before';
                        else key = selected.at(-1) ?? key;
                    }
                    if (key === null) {
                        const selected = cc.snapshot.order.filter((k) => isSelected(p, k));
                        key = selected.at(-1) ?? null;
                    }
                    if (key === null) return null;
                    const target: DropTarget = { type: 'item', key, dropPosition: position };
                    return isValid(target) ? target : null;
                },
            },
            onDropEnter: (detail) => raw().onDropEnter?.(detail),
            onDropMove: (detail) => raw().onDropMove?.(detail),
            onDropExit: (detail) => raw().onDropExit?.(detail),
            onDropActivate: (detail) => raw().onDropActivate?.(detail),
            onDrop: (incoming) => {
                const cc = ctx();
                // Keyboard and virtual drops are delivered by the shared module without the source's identity.
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                const request = internal && !incoming.isInternal ? { ...incoming, isInternal: true, keys: info.keys } : incoming;
                const handlers: DropHandlers = {};
                const noop = (): void => undefined;
                const names: Record<DropRoute, keyof DropHandlers> = { drop: 'onDrop', reorder: 'onReorder', move: 'onMove', insert: 'onInsert', itemDrop: 'onItemDrop', rootDrop: 'onRootDrop' };
                for (const route of cc.options.dragAndDrop?.routes ?? []) handlers[names[route]] = noop;
                const parent = request.target.type === 'item' ? sameParent(cc.snapshot, request.target, request.keys) : true;
                const route = routeDrop(request, handlers, parent);
                if (route === null) return false;
                const verdict = raw().onDrop?.({ ...request, route }) !== false;
                if (verdict)
                    dropper.send({
                        type: 'DROP_DELIVERED',
                        settle: { signature: cc.snapshot.signature, keys: cc.snapshot.fullOrder, selection: cc.selection, focusedKey: cc.focusedKey, target: request.target },
                    });
                return verdict;
            },
        };
    }

    function reconcileDnd(): void {
        const c = ctx();
        const dnd = c.options.dragAndDrop;
        const p = pc(c);
        const draggable = draggableOn(c);
        for (const [key, source] of [...sources]) {
            const entry = c.snapshot.byKey.get(key);
            if (!draggable || !entry || entry.element !== source.element || isInert(p, key)) {
                source.handle.destroy();
                sources.delete(key);
            }
        }
        if (draggable) {
            for (const entry of c.snapshot.entries) {
                if (!entry.element || isInert(p, entry.key)) continue;
                const spec = sourceSpec(entry);
                // An update re-installs the source's listeners; doing it needlessly inside a key press would drop its pending keydown.
                const sig = `${spec.startKeys}|${spec.disabled}|${spec.messages.dragDescriptionKeyboard ?? ''}|${announcer ? 1 : 0}|${entry.handle ? (spec as { pointerSource?: string }).pointerSource : 'none'}|${entry.handle ? 'h' : ''}`;
                const existing = sources.get(entry.key);
                if (existing) {
                    if (existing.sig !== sig) {
                        existing.handle.update(spec);
                        existing.sig = sig;
                    }
                } else sources.set(entry.key, { element: entry.element, handle: registerDragSource(life, spec), sig });
            }
        }
        const droppable = !!dnd && (dnd.routes?.length ?? 0) > 0;
        if (droppable) {
            const spec = targetSpec();
            const sig = `${dnd.disabled}|${dnd.acceptedDragTypes === 'all' ? 'all' : String(dnd.acceptedDragTypes)}|${dnd.dropActivateDelay}|${c.options.orientation}|${announcer ? 1 : 0}|${Boolean(dnd.shouldAcceptItemDrop)}`;
            if (!targetHandle) {
                targetHandle = registerDropTarget(life, spec);
                targetSig = sig;
            } else if (targetSig !== sig) {
                targetHandle.update(spec);
                targetSig = sig;
            }
        } else if (targetHandle) {
            targetHandle.destroy();
            targetHandle = null;
        }
    }

    const dropper: MachineOwner<DState, DContext, DEvent> = createOwner(
        dropMachine,
        { state: 'off', context: { drag: false, drop: false, settle: null, gen: 0 } },
        {
            owner: 'grid-list',
            run(effect) {
                switch (effect.type) {
                    case 'reconcile':
                        reconcileDnd();
                        return;
                    case 'startTimer': {
                        const gen = effect.gen;
                        life.timeout(() => dropper.send({ type: 'TIMER', gen }), 50);
                        return;
                    }
                    case 'feedback': {
                        const c = ctx();
                        const before = new Set(effect.settle.keys);
                        const added = c.snapshot.fullOrder.filter((k) => !before.has(k));
                        const unchangedFocus = c.focusedKey === effect.settle.focusedKey;
                        if (added.length > 0 && selectionEquals(c.selection, effect.settle.selection)) {
                            list.send({ type: 'FEEDBACK', select: added, focus: unchangedFocus ? (added[0] as string) : null });
                        } else if (effect.settle.target.type === 'item' && effect.settle.target.dropPosition === 'on' && unchangedFocus && c.snapshot.byKey.has(effect.settle.target.key)) {
                            list.send({ type: 'FEEDBACK', select: null, focus: effect.settle.target.key });
                        }
                        return;
                    }
                    case 'release':
                        for (const s of sources.values()) s.handle.destroy();
                        sources.clear();
                        targetHandle?.destroy();
                        targetHandle = null;
                        return;
                }
            },
        },
    );

    // -- machine S: selection announcements ------------------------------------
    function selectionText(c: LContext, from: Selection, to: Selection): string {
        const p = pc(c);
        const selectable = c.snapshot.fullOrder.filter((k) => isSelectable(p, k));
        const expand = (s: Selection): Set<string> => (s === 'all' ? new Set(selectable) : new Set(s));
        const a = expand(to);
        const b = expand(from);
        const added = [...a].filter((k) => !b.has(k));
        const removed = [...b].filter((k) => !a.has(k));
        const locale = localeOf(root);
        const labelOf = (k: string): string => c.snapshot.byKey.get(k)?.text ?? '';
        const messages: string[] = [];
        if (a.size === 1 && c.behavior === 'replace') {
            const k = [...a][0] as string;
            if (c.snapshot.byKey.has(k) && labelOf(k)) messages.push(formatMessage(message('selectedItem'), { item: labelOf(k) }, locale));
        } else if (added.length === 1 && removed.length === 0) {
            const text = labelOf(added[0] as string);
            if (text) messages.push(formatMessage(message('selectedItem'), { item: text }, locale));
        } else if (removed.length === 1 && added.length === 0) {
            const k = removed[0] as string;
            if (c.snapshot.byKey.has(k) && labelOf(k)) messages.push(formatMessage(message('deselectedItem'), { item: labelOf(k) }, locale));
        }
        if (c.options.selectionMode === 'multiple' && (messages.length === 0 || to === 'all' || to.size > 1 || from === 'all' || from.size > 1))
            messages.push(to === 'all' ? message('selectedAll') : formatMessage(message('selectedCount'), { count: to.size }, locale));
        return messages.join(' ');
    }

    const announcerOwner: MachineOwner<SState, SContext, SEvent> = createOwner(
        announceMachine,
        { state: 'quiet', context: { last: initialSelection, next: null, gen: 0 } },
        {
            owner: 'grid-list',
            run(effect) {
                switch (effect.type) {
                    case 'announce': {
                        const text = selectionText(ctx(), effect.from, effect.to);
                        if (text) announcer?.announce(text);
                        return;
                    }
                    case 'frame': {
                        const gen = effect.gen;
                        cancelFrame();
                        cancelFrame = life.frame(() => announcerOwner.send({ type: 'FRAME', gen, focused: list.snapshot.state === 'focused' }));
                        return;
                    }
                    case 'cancel':
                    case 'release':
                        cancelFrame();
                        cancelFrame = () => undefined;
                        return;
                }
            },
        },
    );

    // -- fan-out from L -------------------------------------------------------
    function syncAnnouncer(): void {
        if (parts.status === announcerEl) return;
        if (announcerEl) life.restoreAttrs(announcerEl, ['role', 'aria-live', 'aria-atomic']);
        announcerEl = parts.status;
        announcer = announcerEl ? Object.assign(createAnnouncer(life, announcerEl), { region: announcerEl }) : null;
    }
    function notifyOwners(c: LContext): void {
        syncAnnouncer();
        const o = c.options;
        const fromRow = !!o.dragAndDrop?.getItems && !o.dragAndDrop.disabled && o.dragAndDrop.pointerDragSource !== 'handle';
        gesture.send({ type: 'POLICY', config: { pressUp: o.shouldSelectOnPressUp || fromRow, differentOrigin: false } });
        loader.send({ type: 'PART', element: parts.loadMore });
        loader.send({ type: 'OPTIONS', loading: o.loading, scrollOffset: o.scrollOffset });
        loader.send({ type: 'KEYS', signature: c.snapshot.signature });
        dropper.send({ type: 'CONFIG', drag: draggableOn(c), drop: !!o.dragAndDrop && (o.dragAndDrop.routes?.length ?? 0) > 0 });
        dropper.send({ type: 'COLLECTION', signature: c.snapshot.signature });
        announcerOwner.send({ type: 'SELECTION', selection: c.selection, focused: list.snapshot.state === 'focused' });
    }

    function releaseAll(): void {
        if (destroyed) return;
        destroyed = true;
        gesture.send({ type: 'DESTROY' });
        loader.send({ type: 'DESTROY' });
        dropper.send({ type: 'DESTROY' });
        announcerOwner.send({ type: 'DESTROY' });
        gesture.stop();
        loader.stop();
        dropper.stop();
        announcerOwner.stop();
        for (const [cb, record] of checkedRecord) if (cb.checked === record.last) cb.checked = record.before;
        checkedRecord.clear();
        life.destroy();
    }

    // -- listeners ------------------------------------------------------------
    life.listen(
        root,
        'pointerdown',
        (event) => {
            const t = (event as PointerEvent).pointerType;
            inputKind = t === 'touch' ? 'touch' : t === 'pen' ? 'pen' : 'mouse';
        },
        true,
    );
    life.listen(
        root,
        'click',
        (event) => {
            if ((event as MouseEvent).detail === 0 && inputKind !== 'keyboard') inputKind = 'virtual';
        },
        true,
    );
    life.listen(root, 'focusin', (event) => {
        const e = event as FocusEvent;
        const keyboard = modality() === 'keyboard';
        const related = e.relatedTarget as Node | null;
        if (e.target === root) {
            const rel = !related ? 'none' : root.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before';
            const deliberate = rootIntent;
            rootIntent = false;
            list.send({ type: 'FOCUS_IN', target: 'root', key: null, related: rel, keyboard, fromWithin: false, ...(deliberate ? { deliberate } : {}) });
            return;
        }
        const hit = rowOf(e.target);
        if (!hit) {
            list.send({ type: 'FOCUS_IN', target: 'other', key: null, related: 'none', keyboard, fromWithin: false });
            return;
        }
        const rel = !related ? 'none' : root.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before';
        list.send({ type: 'FOCUS_IN', target: e.target === hit.element ? 'row' : 'child', key: hit.key, related: rel, keyboard, fromWithin: !!related && hit.element.contains(related) });
    });
    life.listen(root, 'focusout', (event) => {
        const e = event as FocusEvent;
        const related = e.relatedTarget as Node | null;
        const leaving = !related || !root.contains(related);
        list.send({ type: 'FOCUS_OUT', leaving, relatedNull: related === null });
    });
    life.listen(root, 'scroll', () => {
        scrollPos = { top: root.scrollTop, left: root.scrollLeft };
    });

    const typeText = (c: LContext, char: string): string | null => {
        const keys = navigableKeys(c);
        const labels = keys.map((k) => c.snapshot.byKey.get(k)?.text ?? '');
        const p = pc(c);
        const index = c.focusedKey !== null ? keys.indexOf(c.focusedKey) : -1;
        if (!typeahead.active) {
            typedBuffer = '';
            typeFrom = index;
        }
        typedBuffer += char;
        const repeated = [...typedBuffer].every((x) => x.toLowerCase() === char.toLowerCase());
        const found = typeahead.search(char, labels, repeated ? index : typeFrom, (i) => !isInert(p, keys[i] as string));
        if (found === -1) {
            typeahead.reset();
            typedBuffer = '';
            return null;
        }
        return keys[found] as string;
    };

    life.listen(
        root,
        'keydown',
        (event) => {
            const e = event as KeyboardEvent;
            inputKind = 'keyboard';
            const c = ctx();
            if (e.key !== ' ' || !typeahead.active || c.options.disallowTypeAhead || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
            const where = locate(e.target);
            if (where.kind !== 'root' && where.kind !== 'outside' && where.kind !== 'row') return;
            const target = typeText(c, ' ');
            e.preventDefault();
            e.stopPropagation();
            list.send({ type: 'TYPE', target });
        },
        true,
    );

    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing || e.keyCode === 229 || e.key === 'Process') return;
        const where = locate(e.target);
        if (where.kind === 'nested' || where.kind === 'rowNested') return;
        const c = ctx();
        const nav = effectiveNavigation(c.options);
        const handled = (d: ReturnType<typeof list.send>): boolean => d.kind === 'accepted';
        const consume = (): void => {
            e.preventDefault();
            e.stopPropagation();
        };
        const hit = 'hit' in where ? where.hit : null;
        const entry = hit ? c.snapshot.byKey.get(hit.key) : undefined;

        if (e.key === 'Tab') {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            let left = false;
            if (nav === 'tab' && hit) {
                const target = e.target as HTMLElement;
                const tabs = tabbablesIn(hit.element);
                left = e.shiftKey
                    ? tabs.some((t) => t !== target && !!(target.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_PRECEDING))
                    : tabs.some((t) => t !== target && !!(target.compareDocumentPosition(t) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)));
            }
            list.send({ type: 'TAB', shift: e.shiftKey, left });
            return;
        }

        if (where.kind === 'interactive' && hit && where.control?.getAttribute('data-ui-part') === 'drag-handle' && (e.key === ' ' || e.key === 'Enter') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && sources.has(hit.key)) {
            // The shared module starts a virtual drag from the handle's click, and the release of Enter then cancels it:
            // start a keyboard drag on release instead (contract observation OB-7).
            e.preventDefault();
            handleKey = e.key;
            return;
        }

        if (where.kind === 'row' && hit && (e.key === ' ' || e.key === 'Enter') && !e.defaultPrevented) {
            const policy = itemPolicy(policyCtx(), hit.key);
            if ((e.key === ' ' && policy.pressable) || (e.key === 'Enter' && policy.hasAction)) e.preventDefault();
        }

        const navigate = (move: Move): boolean => {
            if ((move === 'first' || move === 'last') && c.focusedKey === null && e.shiftKey) return false;
            const target = resolveMove(c, move);
            if (target === undefined) return false;
            if (handled(list.send({ type: 'NAVIGATE', move, target, mods: modsOf(e) }))) {
                consume();
                return true;
            }
            return false;
        };
        const ring = (): boolean => {
            if (!hit) return false;
            const forward = directionOf(root) === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
            if (handled(list.send({ type: 'RING', key: hit.key, dir: e.key === forward ? 'next' : 'previous' }))) {
                consume();
                return true;
            }
            return false;
        };

        if (where.kind === 'interactive' && where.control) {
            if (controlOwnsKey(where.control, e, nav === 'arrow')) return;
            if (nav === 'tab') {
                if (entry?.arrowNavigation && !e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) navigate(e.key === 'ArrowUp' ? 'above' : 'below');
                return;
            }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                ring();
                return;
            }
            if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey) {
                navigate(e.key === 'ArrowUp' ? 'above' : 'below');
                return;
            }
        } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && where.kind === 'row' && nav === 'arrow') {
            ring();
            return;
        }
        if (where.kind === 'content') return;

        const move = Object.hasOwn(KEY_MOVES, e.key) ? KEY_MOVES[e.key] : undefined;
        if (move) {
            navigate(move);
            return;
        }
        if ((e.key === 'a' || e.key === 'A') && isControlModifier(e) && !e.altKey) {
            if (handled(list.send({ type: 'SELECT_ALL' }))) consume();
            return;
        }
        if (e.key === 'Escape') {
            if (handled(list.send({ type: 'ESCAPE' }))) consume();
            return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.key === ' ' && !typeahead.active) && !c.options.disallowTypeAhead) {
            if (where.kind === 'interactive' && where.control && (e.key === ' ' || e.key === 'Enter')) return;
            const target = typeText(c, e.key);
            if (handled(list.send({ type: 'TYPE', target }))) consume();
        }
    });
    life.listen(root, 'keyup', (event) => {
        const e = event as KeyboardEvent;
        if (handleKey === null || e.key !== handleKey) return;
        handleKey = null;
        const where = locate(e.target);
        if (where.kind !== 'interactive' || where.control?.getAttribute('data-ui-part') !== 'drag-handle') return;
        e.preventDefault();
        sources.get(where.hit.key)?.handle.start('keyboard');
    });
    life.listen(root, 'mousedown', (event) => {
        const e = event as MouseEvent;
        const t = e.target as Element;
        if (t === root) {
            e.preventDefault();
            return;
        }
        if (t.closest('[data-ui-part="header"]') && root.contains(t)) {
            e.preventDefault();
            return;
        }
        const hit = rowOf(t);
        if (hit && isInert(policyCtx(), hit.key)) e.preventDefault();
    });
    life.listen(root, 'selectstart', (event) => {
        const g = gesture.snapshot;
        if (g.state !== 'idle' && g.context.pointerType !== 'keyboard') event.preventDefault();
    });
    life.listen(
        root,
        'dragstart',
        (event) => {
            const g = gesture.snapshot;
            if (g.state !== 'idle' && g.context.pointerType === 'touch' && g.context.longEnabled) {
                event.preventDefault();
                return;
            }
            // A native text drag from an editable child is the browser's: keep it away from the row's drag source.
            const hit = rowOf(event.target);
            if (hit && event.target !== hit.element) {
                const cls = classifyTarget(event.target, hit.element);
                if (cls.control && cls.kind === 'interactive' && cls.control.getAttribute('data-ui-part') !== 'drag-handle' && ['text', 'textarea', 'editable'].includes(controlKindOf(cls.control)))
                    event.stopPropagation();
            }
        },
        true,
    );
    life.listen(root, 'change', (event) => {
        const t = event.target;
        if (!(t instanceof HTMLInputElement) || t.type !== 'checkbox') return;
        const hit = rowOf(t);
        const entry = hit ? ctx().snapshot.byKey.get(hit.key) : undefined;
        if (!hit || !entry || entry.checkbox !== t) return;
        list.send({ type: 'CHECKBOX', key: hit.key, pointerType: inputKind, event });
        // The native toggle has happened; show the committed state again (a refused or pending request leaves it unchanged).
        if (!destroyed) projectAll(ctx());
    });

    // -- initial state -------------------------------------------------------
    list.send({ type: 'UPDATE', options: first });

    const handle: GridListHandle = {
        update(options) {
            if (destroyed) return;
            const next = normaliseOptions(options);
            if ((next.selectedKeys !== undefined) !== ctx().controlled) throw new TypeError('GridList control mode cannot change during an attachment');
            list.send({ type: 'UPDATE', options: next });
        },
        refresh() {
            if (!destroyed) list.send({ type: 'REFRESH' });
        },
        destroy() {
            if (destroyed) return;
            list.send({ type: 'DESTROY' });
            list.stop();
        },
        focusKey(key, options) {
            if (destroyed) return false;
            if (key !== null && !navigable(ctx(), key)) return false;
            return list.send({ type: 'FOCUS_KEY', key, origin: 'command', ...(options?.preventScroll ? { preventScroll: true } : {}) }).kind === 'accepted';
        },
        get focusedKey() {
            return ctx().focusedKey;
        },
        get selectedKeys() {
            return ctx().selection;
        },
        get selectionBehavior() {
            return ctx().behavior;
        },
        get isEmpty() {
            return ctx().snapshot.empty;
        },
    };
    return handle;
}

function controlKindOf(control: HTMLElement): string {
    return controlKind(control);
}

export type { GridListCollectionSource };
