/**
 * ListBox controller (contract `listbox`, revision 1).
 *
 * A light-DOM enhancement of a host-rendered list of options. Four flat
 * machines own the dynamic behaviour:
 *   L  the listbox owner: collection, selection value channel, focus, keys.
 *   G  the gesture owner: press, long press, double click.
 *   M  the loader owner: the load-more sentinel and its single-flight rule.
 *   D  the drop adapter: drag sources, the drop target and post-drop feedback.
 * Shared services do the rest (press, typeahead, delegate, sentinel, dnd).
 *
 * This module is importable without a DOM: nothing here touches `window`,
 * `document` or `HTMLElement` at the top level, and it registers nothing.
 */
import { createAnnouncer } from '../../internal/announce';
import { CollectionError, type Selection, scanCollection, selectionDetail, selectionEquals } from '../../internal/collection';
import { boundaryOf, generateId, isInstanceRoot, lifetime, owned } from '../../internal/controller';
import {
    type DndAnnouncer,
    type DndMessages,
    type DragSourceHandle,
    type DropHandlers,
    type DropRoute,
    type DropTarget,
    type DropTargetHandle,
    observeDragSession,
    dndMessagesFor,
    formatMessage,
    registerDragSource,
    registerDropTarget,
    routeDrop,
} from '../../internal/dnd';
import { localeOf } from '../../internal/locale';
import { createListDelegate, type DelegateEntry, itemRect, type ListDelegate } from '../../internal/list-delegate';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, reject } from '../../internal/machine';
import { observeModality } from '../../internal/modality';
import {
    createTypeahead,
    directionOf,
    isControlModifier,
    isNonContiguousModifier,
    projectActiveDescendant,
} from '../../internal/navigation';
import { attachPress, type ActivationDetail, type PressDetail, type PressHandle } from '../../internal/press';
import { observeSentinel, type SentinelHandle } from '../../internal/sentinel';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    clearAfter,
    type Entry,
    eligibleDropOperation,
    dropTargetAtPoint,
    dropTargets,
    isInert,
    isSelectable,
    isSelected,
    itemPolicy,
    ListBoxStructureError,
    makeSnapshot,
    NO_MODIFIERS,
    type Modifiers,
    type Norm,
    normaliseOptions,
    type PointerKind,
    type PolicyContext,
    type PressConfig,
    findInteractive,
    interpretPress,
    recoverFocusedKey,
    resolveSelect,
    sameParent,
    type SectionInfo,
    type SelectionState,
    selectAllAfter,
    selectionAfter,
    type Snapshot,
} from './model';
import type {
    ActionDetail,
    ActionReason,
    HighlightTarget,
    ListBoxCollectionSource,
    ListBoxDragEnd,
    ListBoxDragMove,
    ListBoxDragStart,
    ListBoxHandle,
    ListBoxOptions,
    SelectionBehavior,
    SelectionReason,
} from './types';

export type * from './types';
export { eligibleDropOperation, dropTargetAtPoint, itemPolicy, ListBoxStructureError, normaliseOptions, selectionAfter };

// ---------------------------------------------------------------------------
// Machine L: the listbox owner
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
}

type Move = 'below' | 'above' | 'right' | 'left' | 'first' | 'last' | 'pageBelow' | 'pageAbove';

type LEvent =
    | { type: 'UPDATE'; options: Norm }
    | { type: 'REFRESH' }
    | { type: 'COLLECTION'; snapshot: Snapshot | null; error: string | null; activeInside: boolean }
    | { type: 'FOCUS_IN'; target: 'root' | 'other' | string; related: 'before' | 'after' | 'none' }
    | { type: 'FOCUS_OUT'; leaving: boolean; relatedNull: boolean }
    | { type: 'HOVER'; key: string; pointerType: PointerKind }
    | { type: 'NAVIGATE'; move: Move; target: string | null; mods: Modifiers }
    | { type: 'TYPE'; target: string | null }
    | { type: 'SELECT_ALL' }
    | { type: 'ESCAPE' }
    | { type: 'SELECT'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event; long?: boolean }
    | { type: 'ACTION'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'FOCUS_KEY'; key: string | null; origin: 'press' | 'command' | 'dom'; preventScroll?: boolean }
    | { type: 'REQUEST_DONE'; serial: number; cancelled: boolean }
    | { type: 'HIGHLIGHT'; key: string | null }
    | { type: 'ACTIVATE'; event?: Event }
    | { type: 'FEEDBACK'; select: readonly string[] | null; focus: string | null }
    | { type: 'LOST_EXPIRED' }
    | { type: 'DESTROY' };

type LEffect =
    | { type: 'scan' }
    | { type: 'notify' }
    | { type: 'focusDom'; key: string | null; preventScroll: boolean; restoreScroll?: boolean }
    | { type: 'scroll'; key: string }
    | { type: 'request'; serial: number; value: 'all' | string[]; reason: SelectionReason; event?: Event }
    | { type: 'change'; value: 'all' | string[]; reason: SelectionReason }
    | { type: 'action'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'announce'; text: 'noResults' }
    | { type: 'reportError'; message: string }
    | { type: 'expireLost' }
    | { type: 'again'; event: LEvent }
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

const listMachine = defineMachine<LState, LContext, LEvent, LEffect>({
    id: 'listbox',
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
            let next: LContext = { ...c, snapshot: e.snapshot, reported: null, lostFocus: null };
            const wasFocused = s.state === 'focused' || c.lostFocus !== null;
            const virtual = !!c.options.virtualFocus;
            const nk = recoverFocusedKey(c.focusedKey, c.snapshot, pc(next));
            next = { ...next, focusedKey: nk };
            const effects: LEffect[] = [{ type: 'notify' }];
            let state: LState = s.state;
            if (!virtual && wasFocused && c.focusedKey !== null && (nk !== c.focusedKey || !e.activeInside)) {
                effects.unshift({ type: 'focusDom', key: nk, preventScroll: true });
                state = 'focused';
            } else if (!virtual && !e.activeInside && s.state === 'focused') state = 'idle';
            if (!c.snapshot.empty && e.snapshot.empty) effects.push({ type: 'announce', text: 'noResults' });
            if (c.options.autoFocus && !c.autoFocusDone && !virtual) {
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
            if (c.options.virtualFocus) return ignore(s, 'virtual focus');
            if (e.target === 'root') {
                if (s.state === 'focused') return ignore(s, 'already focused');
                let key = c.focusedKey;
                if (key === null) {
                    const keys = navigableKeys(c);
                    const p = pc(c);
                    const selected = keys.filter((k) => isSelected(p, k) && isSelectable(p, k));
                    key = e.related === 'after' ? (selected.at(-1) ?? keys.at(-1) ?? null) : (selected[0] ?? keys[0] ?? null);
                }
                const next = { ...c, focusedKey: key };
                const effects: LEffect[] = key === null ? [] : [{ type: 'focusDom', key, preventScroll: c.focusedKey !== null, restoreScroll: c.focusedKey !== null }];
                if (key !== null && c.behavior === 'replace' && !isSelected(pc(c), key))
                    return withRequest({ state: 'focused', context: next }, next, selectionAfter(pc(c), sel(c), key, 'replace'), 'focus', undefined, ...effects);
                return accept('focused', next, ...effects);
            }
            if (e.target === 'other') return s.state === 'focused' ? ignore(s, 'already focused') : accept('focused', c);
            if (!navigable(c, e.target)) return s.state === 'focused' ? ignore(s, 'not focusable') : accept('focused', c);
            if (s.state === 'focused' && c.focusedKey === e.target) return ignore(s, 'unchanged');
            return accept('focused', { ...c, focusedKey: e.target });
        }),
        HOVER: ((s, e) => {
            const c = s.context;
            if (!c.options.shouldFocusOnHover || e.pointerType === 'touch') return ignore(s, 'not eligible');
            if (!navigable(c, e.key)) return ignore(s, 'not eligible');
            // Source `useOption` hover: the focused key follows the pointer in both modes. Virtual mode moves the highlight only.
            if (c.options.virtualFocus) return e.key === c.focusedKey ? ignore(s, 'unchanged') : accept('focused', { ...c, focusedKey: e.key });
            return accept('focused', { ...c, focusedKey: e.key }, { type: 'focusDom', key: e.key, preventScroll: true });
        }),
        NAVIGATE: ((s, e) => {
            const c = s.context;
            if (c.options.virtualFocus || s.state !== 'focused') return ignore(s, 'not focused');
            if (e.target === null) return ignore(s, 'no target');
            const entry = c.snapshot.byKey.get(e.target);
            const p = pc(c);
            const linkOverride = !!entry?.isLink && c.options.selectionBehavior !== 'replace';
            let next = sel(c);
            const mode = c.options.selectionMode;
            if (!linkOverride) {
                const homeEnd = e.move === 'first' || e.move === 'last';
                if (homeEnd) {
                    if (isControlModifier(e.mods) && e.mods.shiftKey && mode === 'multiple') next = selectionAfter(p, next, e.target, 'extend');
                    else if (c.behavior === 'replace') next = selectionAfter(p, next, e.target, 'replace');
                } else if (e.mods.shiftKey && mode === 'multiple') next = selectionAfter(p, next, e.target, 'extend');
                else if (c.behavior === 'replace' && !isNonContiguousModifier(e.mods)) next = selectionAfter(p, next, e.target, 'replace');
            }
            const moved = { ...c, focusedKey: e.target };
            return withRequest(s, moved, next, 'keyboard', undefined, { type: 'focusDom', key: e.target, preventScroll: false });
        }),
        TYPE: ((s, e) => {
            if (s.context.options.virtualFocus || s.state !== 'focused') return ignore(s, 'not focused');
            if (e.target === null) return ignore(s, 'no match');
            return accept(s.state, { ...s.context, focusedKey: e.target }, { type: 'focusDom', key: e.target, preventScroll: false });
        }),
        SELECT_ALL: ((s) => {
            const c = s.context;
            if (c.options.selectionMode !== 'multiple') return ignore(s, 'not multiple');
            if (c.options.virtualFocus === undefined && s.state !== 'focused') return ignore(s, 'not focused');
            return withRequest(s, c, selectAllAfter(pc(c), sel(c)), 'select-all', undefined);
        }),
        ESCAPE: ((s) => {
            const c = s.context;
            if (c.options.escapeKeyBehavior !== 'clearSelection' || c.options.disallowEmptySelection) return ignore(s, 'escape does not clear');
            if (c.selection !== 'all' && c.selection.size === 0) return ignore(s, 'nothing selected');
            if (c.options.virtualFocus === undefined && s.state !== 'focused') return ignore(s, 'not focused');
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
            if (e.key === null) {
                if (c.focusedKey === null && e.origin === 'command' && c.options.virtualFocus) return ignore(s, 'unchanged');
                return accept(c.options.virtualFocus ? s.state : 'focused', { ...c, focusedKey: null }, ...(c.options.virtualFocus ? [] : [{ type: 'focusDom', key: null, preventScroll: false } as LEffect]));
            }
            if (!navigable(c, e.key)) return reject(s, 'not focusable');
            const virtual = !!c.options.virtualFocus;
            const effects: LEffect[] = virtual ? [{ type: 'scroll', key: e.key }] : e.origin === 'dom' ? [] : [{ type: 'focusDom', key: e.key, preventScroll: e.preventScroll ?? e.origin === 'press' }];
            return accept(virtual ? s.state : 'focused', { ...c, focusedKey: e.key }, ...effects);
        }),
        HIGHLIGHT: ((s, e) => {
            const c = s.context;
            if (!c.options.virtualFocus) return reject(s, 'not in virtual focus mode');
            if (e.key !== null && !navigable(c, e.key)) return reject(s, 'not focusable');
            if (e.key === c.focusedKey) return ignore(s, 'unchanged');
            return accept('focused', { ...c, focusedKey: e.key }, ...(e.key === null ? [] : [{ type: 'scroll', key: e.key } as LEffect]));
        }),
        ACTIVATE: ((s) => {
            const c = s.context;
            if (!c.options.virtualFocus || c.focusedKey === null) return ignore(s, 'nothing highlighted');
            const policy = itemPolicy(pc(c), c.focusedKey);
            const key = c.focusedKey;
            const event: LEvent = policy.hasAction
                ? { type: 'ACTION', key, reason: 'keyboard', mods: NO_MODIFIERS }
                : { type: 'SELECT', key, pointerType: 'keyboard', mods: NO_MODIFIERS };
            return accept(s.state, c, { type: 'again', event });
        }),
        FEEDBACK: ((s, e) => {
            const c = s.context;
            let next: LContext = c;
            const effects: LEffect[] = [];
            if (e.focus !== null && navigable(c, e.focus)) {
                next = { ...next, focusedKey: e.focus };
                effects.push(c.options.virtualFocus ? { type: 'scroll', key: e.focus } : { type: 'focusDom', key: e.focus, preventScroll: false });
            }
            if (e.select && c.options.selectionMode !== 'none') {
                const keys = c.options.selectionMode === 'single' ? e.select.slice(0, 1) : e.select;
                const state: SelectionState = { selection: new Set(keys), anchor: null, current: null };
                return withRequest({ state: s.state, context: next }, next, state, 'drop', undefined, ...effects);
            }
            return accept(e.focus !== null && !c.options.virtualFocus ? 'focused' : s.state, next, ...effects);
        }),
    },
    on: {
        destroyed: Object.fromEntries(
            ['UPDATE', 'REFRESH', 'COLLECTION', 'FOCUS_IN', 'FOCUS_OUT', 'LOST_EXPIRED', 'HOVER', 'NAVIGATE', 'TYPE', 'SELECT_ALL', 'ESCAPE', 'SELECT', 'ACTION', 'FOCUS_KEY', 'REQUEST_DONE', 'HIGHLIGHT', 'ACTIVATE', 'FEEDBACK', 'DESTROY'].map(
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
    readonly virtual: boolean;
    readonly key: string | null;
    readonly pointerType: PointerKind;
    readonly hadPrimary: boolean;
    readonly longEnabled: boolean;
    readonly last: GLast | null;
    readonly pressedKey: string | null;
}

type GEvent =
    | { type: 'START'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers; policy: ReturnType<typeof itemPolicy>; event?: Event }
    | { type: 'UP'; key: string; pointerType: PointerKind; mods: Modifiers; policy: ReturnType<typeof itemPolicy>; event?: Event }
    | { type: 'PRESS'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers; policy: ReturnType<typeof itemPolicy>; event?: Event }
    | { type: 'END'; key: string }
    | { type: 'DBLCLICK'; key: string; mods: Modifiers; policy: ReturnType<typeof itemPolicy>; event?: Event }
    | { type: 'LONG'; key: string }
    | { type: 'CANCEL' }
    | { type: 'POLICY'; config: PressConfig; virtual: boolean }
    | { type: 'DESTROY' };

type GEffect =
    | { type: 'select'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event; long?: boolean }
    | { type: 'action'; key: string; reason: ActionReason; mods: Modifiers; event?: Event }
    | { type: 'focusKey'; key: string }
    | { type: 'bind' }
    | { type: 'release' };

const intentEffect = (intent: 'select' | 'action', key: string, pointerType: PointerKind, mods: Modifiers, event?: Event): GEffect =>
    intent === 'select'
        ? { type: 'select', key, pointerType, mods, ...(event ? { event } : {}) }
        : { type: 'action', key, reason: actionReasonOf(pointerType), mods, ...(event ? { event } : {}) };

const gestureMachine = defineMachine<GState, GContext, GEvent, GEffect>({
    id: 'listbox-gesture',
    states: ['idle', 'pressing', 'long', 'destroyed'],
    any: {
        POLICY: (s, e) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept(s.state, { ...s.context, config: e.config, virtual: e.virtual }, { type: 'bind' })),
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
                if (c.virtual && e.pointerType !== 'touch') effects.push({ type: 'focusKey', key: e.key });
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
                if (e.key !== s.context.key) return ignore(s, 'another item');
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
type MEffect =
    | { type: 'observe' }
    | { type: 'unobserve'; element: HTMLElement | null }
    | { type: 'emit' }
    | { type: 'announce' }
    | { type: 'release' };

const loaderMachine = defineMachine<MState, MContext, MEvent, MEffect>({
    id: 'listbox-loader',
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
    id: 'listbox-drop',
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
// The attachment
// ---------------------------------------------------------------------------

const ITEM = '[data-ui-part="item"]';
const SECTION = '[data-ui-part="section"]';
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
interface ItemBinding {
    element: HTMLElement;
    scope: ReturnType<ReturnType<typeof lifetime>['child']>;
    press: PressHandle | null;
    hover: boolean;
    link: boolean;
}

function reportFailure(root: HTMLElement, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
}

function isRenderedWithin(el: HTMLElement, root: HTMLElement): boolean {
    for (let node: HTMLElement | null = el; node && node !== root; node = node.parentElement) if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return false;
    return true;
}

export function attachListBox(root: HTMLElement, initial: ListBoxOptions = {}): ListBoxHandle {
    const first = normaliseOptions(initial);
    const life = lifetime(root, 'listbox');
    const doc = root.ownerDocument;
    const ownedDisabled = new WeakSet<Element>();
    const bindings = new Map<string, ItemBinding>();
    const sources = new Map<string, { element: HTMLElement; handle: DragSourceHandle; sig: string }>();
    let targetSig = '';
    let targetHandle: DropTargetHandle | null = null;
    let parts: Parts = { empty: null, loadMore: null, status: null };
    let announcer: DndAnnouncer | null = null;
    let announcerEl: HTMLElement | null = null;
    let sentinel: SentinelHandle | null = null;
    let destroyed = false;
    let opening = false;
    /** Clicks the controller dispatched itself to open a link: the press service queues them, so a flag alone is not enough. */
    const opened = new WeakSet<Event>();
    let lastOwner: HTMLElement | null = null;
    let scrollPos = { top: 0, left: 0 };
    let typedBuffer = '';
    let typeFrom = -1;
    let lastError: unknown = null;

    const hostDisabled = (el: HTMLElement): boolean =>
        el.matches(':disabled,[disabled],[data-ui-disabled]') || (el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el));

    // -- scanning ---------------------------------------------------------
    function single(selector: string, name: string): HTMLElement | null {
        const found = owned(root, selector);
        if (found.length > 1) throw new ListBoxStructureError(`listbox allows at most one ${name} part, found ${found.length}`);
        return found[0] ?? null;
    }

    function scanDom(o: Norm): { snapshot: Snapshot; parts: Parts } {
        const sectionEls = owned(root, SECTION);
        const sectionKeys = new Set<string>();
        for (const el of sectionEls) {
            for (let p = el.parentElement; p && p !== root; p = p.parentElement)
                if (p.matches(SECTION)) throw new ListBoxStructureError('a listbox section cannot contain another section');
            const k = el.getAttribute('data-ui-key');
            if (!k) throw new CollectionError('listbox section requires a non-empty data-ui-key');
            if (sectionKeys.has(k)) throw new CollectionError(`listbox has duplicate data-ui-key "${k}"`);
            sectionKeys.add(k);
        }
        const items = scanCollection(root, ITEM, SECTION, { isDisabled: hostDisabled });
        for (const item of items) {
            if (sectionKeys.has(item.key)) throw new CollectionError(`listbox has duplicate data-ui-key "${item.key}" (an item and a section)`);
            for (let p = item.element.parentElement; p && p !== root; p = p.parentElement)
                if (p.matches(ITEM)) throw new ListBoxStructureError(`item "${item.key}" is inside another item`);
            const interactive = findInteractive(item.element, root);
            if (interactive)
                throw new ListBoxStructureError(
                    `item "${item.key}" contains a ${interactive.localName}; options cannot contain interactive content, use GridList`,
                );
        }
        const headers = owned(root, '[data-ui-part="header"]');
        const sections: SectionInfo[] = sectionEls.map((element) => {
            const mine = headers.filter((h) => h.closest(SECTION) === element);
            if (mine.length > 1) throw new ListBoxStructureError(`section "${element.getAttribute('data-ui-key')}" has more than one header`);
            return { key: element.getAttribute('data-ui-key') as string, element, header: mine[0] ?? null };
        });
        const nextParts: Parts = {
            empty: single('[data-ui-part="empty"]', 'empty'),
            loadMore: single('[data-ui-part="load-more"]', 'load-more'),
            status: single('[data-ui-part="status"]', 'status'),
        };
        const toEntry = (k: string, element: HTMLElement | null, text: string, disabled: boolean, section: string | null): Entry => ({
            key: k,
            element,
            text,
            hostDisabled: disabled,
            section,
            rendered: element ? isRenderedWithin(element, root) : true,
            isLink: !!element && element.localName === 'a' && element.hasAttribute('href'),
            hasActionAttribute: !!element?.hasAttribute('data-ui-action'),
        });
        let entries: Entry[];
        if (o.source) {
            const mounted = new Map(items.map((i) => [i.key, i]));
            const list = o.source.entries();
            const known = new Set(list.map((entry) => entry.key));
            for (const item of items) if (!known.has(item.key)) throw new CollectionError(`mounted item "${item.key}" is not an entry of the collection source`);
            entries = list.map((entry) => {
                const m = mounted.get(entry.key);
                return toEntry(entry.key, m?.element ?? null, entry.textValue, !!entry.disabled || !!m?.disabled, entry.section ?? m?.section ?? null);
            });
        } else entries = items.map((i) => toEntry(i.key, i.element, i.textValue, i.disabled, i.section));
        return { snapshot: makeSnapshot(entries, sections), parts: nextParts };
    }

    // -- helpers over the machine's context ---------------------------------
    const ctx = (): LContext => list.snapshot.context;
    const policyCtx = (): PolicyContext => pc(ctx());
    const messages = (): DndMessages => dndMessagesFor(localeOf(root), undefined);

    function itemOf(target: EventTarget | null): { key: string; element: HTMLElement } | null {
        if (!(target instanceof Element)) return null;
        const el = target.closest<HTMLElement>(ITEM);
        if (!el || !root.contains(el) || boundaryOf(el, root) !== root) return null;
        const key = el.getAttribute('data-ui-key');
        return key && ctx().snapshot.byKey.get(key)?.element === el ? { key, element: el } : null;
    }
    function ownedTarget(e: Event): boolean {
        const t = e.target;
        if (!(t instanceof Element)) return false;
        if (t === root) return true;
        if (isInstanceRoot(t) || boundaryOf(t, root) !== root) return false;
        return !t.closest('input,textarea,select,[contenteditable]');
    }
    function ensureId(el: HTMLElement): string {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'listbox'));
        return el.id;
    }
    function modalityNow(): string {
        return modality();
    }

    function focusedValid(c: LContext): boolean {
        return c.focusedKey !== null && navigable(c, c.focusedKey);
    }

    // -- projection ---------------------------------------------------------
    function projectItem(c: LContext, entry: Entry): void {
        const el = entry.element;
        if (!el) return;
        const o = c.options;
        const p = pc(c);
        const policy = itemPolicy(p, entry.key);
        const virtual = !!o.virtualFocus;
        const selected = isSelected(p, entry.key);
        life.attr(el, 'role', 'option');
        life.attr(el, 'aria-selected', o.selectionMode === 'none' ? null : String(selected));
        const hostAuthored = el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el);
        if (policy.inert && !hostAuthored) {
            life.attr(el, 'aria-disabled', 'true');
            ownedDisabled.add(el);
        } else if (!policy.inert && ownedDisabled.has(el)) {
            life.attr(el, 'aria-disabled', null);
            ownedDisabled.delete(el);
        }
        if (virtual) life.restoreAttrs(el, ['tabindex']);
        else life.attr(el, 'tabindex', policy.inert ? null : c.focusedKey === entry.key ? '0' : '-1');
        const label = owned(el, '[data-ui-part="label"]')[0];
        const description = owned(el, '[data-ui-part="description"]')[0];
        if (label) life.attr(el, 'aria-labelledby', ensureId(label));
        else life.restoreAttrs(el, ['aria-labelledby']);
        if (description) life.attr(el, 'aria-describedby', ensureId(description));
        else life.restoreAttrs(el, ['aria-describedby']);
        if (o.source) {
            const index = c.snapshot.fullOrder.indexOf(entry.key);
            life.attr(el, 'aria-posinset', String(index + 1));
            life.attr(el, 'aria-setsize', String(c.snapshot.fullOrder.length));
        } else life.restoreAttrs(el, ['aria-posinset', 'aria-setsize']);
        const highlighted = virtual && c.focusedKey === entry.key;
        projectTokens(life, el, [selected && 'selected', policy.inert && 'disabled', gesture.snapshot.context.pressedKey === entry.key && 'pressed', highlighted && 'highlighted']);
        projectExtension(life, el, 'data-ui-unavailable', policy.unavailable ? 'true' : null);
        const mode = modalityNow();
        projectExtension(life, el, 'data-ui-focus-visible', highlighted && (mode === 'keyboard' || mode === 'virtual') ? 'true' : null);
    }

    function projectAll(c: LContext): void {
        const o = c.options;
        const virtual = !!o.virtualFocus;
        life.attr(root, 'role', 'listbox');
        life.attr(root, 'aria-multiselectable', o.selectionMode === 'multiple' ? 'true' : null);
        life.attr(root, 'aria-orientation', o.orientation);
        projectExtension(life, root, 'data-ui-orientation', o.orientation);
        projectExtension(life, root, 'data-ui-layout', o.layout);
        projectTokens(life, root, [c.snapshot.empty && 'empty']);
        if (virtual) life.restoreAttrs(root, ['tabindex']);
        else life.attr(root, 'tabindex', focusedValid(c) ? '-1' : '0');
        for (const entry of c.snapshot.entries) projectItem(c, entry);
        for (const section of c.snapshot.sections) {
            life.attr(section.element, 'role', 'group');
            if (section.header) {
                life.attr(section.header, 'role', 'presentation');
                life.attr(section.element, 'aria-labelledby', ensureId(section.header));
            } else life.restoreAttrs(section.element, ['aria-labelledby']);
        }
        if (parts.empty) {
            life.attr(parts.empty, 'hidden', c.snapshot.empty ? null : '');
            if (c.snapshot.empty) life.attr(parts.empty, 'role', 'option');
            else life.restoreAttrs(parts.empty, ['role']);
        }
        const owner = o.virtualFocus?.owner ?? null;
        if (lastOwner && lastOwner !== owner) life.restoreAttrs(lastOwner, ['aria-activedescendant']);
        lastOwner = owner;
        if (owner) {
            const el = c.focusedKey !== null && navigable(c, c.focusedKey) ? (c.snapshot.byKey.get(c.focusedKey)?.element ?? null) : null;
            if (el) ensureId(el);
            projectActiveDescendant(life, owner, el);
        }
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
            scrollable: () =>
                c.options.orientation === 'horizontal' && c.options.layout === 'stack' ? root.scrollWidth > root.clientWidth : root.scrollHeight > root.clientHeight,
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
        const wrap = c.options.shouldFocusWrap;
        const rtl = directionOf(root) === 'rtl';
        switch (move) {
            case 'below': {
                const next = fk !== null ? d.below(fk) : d.first();
                return next ?? (wrap ? d.first() : null);
            }
            case 'above': {
                const next = fk !== null ? d.above(fk) : d.last();
                return next ?? (wrap ? d.last() : null);
            }
            case 'right': {
                if (!d.rightOf) return undefined;
                const next = fk !== null ? d.rightOf(fk) : d.first();
                return next ?? (wrap ? (rtl ? d.last() : d.first()) : null);
            }
            case 'left': {
                if (!d.leftOf) return undefined;
                const next = fk !== null ? d.leftOf(fk) : d.first();
                return next ?? (wrap ? (rtl ? d.first() : d.last()) : null);
            }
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

    // -- machine L ------------------------------------------------------------
    const dragSession = observeDragSession(life, doc);
    const modality = observeModality(life, doc, () => {
        const c = list ? ctx() : null;
        if (c?.options.virtualFocus && c.focusedKey) {
            const entry = c.snapshot.byKey.get(c.focusedKey);
            if (entry) projectItem(c, entry);
        }
    });
    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });

    const initialSnapshot = (() => {
        try {
            const scanned = scanDom(first);
            parts = scanned.parts;
            return scanned.snapshot;
        } catch (error: unknown) {
            life.destroy();
            throw error;
        }
    })();

    const controlled = first.selectedKeys !== undefined;
    const list: MachineOwner<LState, LContext, LEvent> = createOwner(
        listMachine,
        {
            state: 'idle',
            context: {
                options: first,
                controlled,
                selection: first.selectedKeys ?? first.defaultSelectedKeys,
                anchor: null,
                current: null,
                pending: null,
                outstanding: null,
                serial: 0,
                behavior: first.selectionBehavior,
                snapshot: initialSnapshot,
                focusedKey: null,
                lostFocus: null,
                autoFocusDone: false,
                reported: null,
            },
        },
        {
            owner: 'listbox',
            commit(next) {
                if (next.state === 'destroyed') return;
                projectAll(next.context);
            },
            run(effect, self) {
                const c = self.snapshot.context;
                switch (effect.type) {
                    case 'scan': {
                        try {
                            const scanned = scanDom(c.options);
                            parts = scanned.parts;
                            self.send({ type: 'COLLECTION', snapshot: scanned.snapshot, error: null, activeInside: root.contains(doc.activeElement) });
                        } catch (error: unknown) {
                            const message = error instanceof Error ? error.message : String(error);
                            lastError = error;
                            self.send({ type: 'COLLECTION', snapshot: null, error: message, activeInside: root.contains(doc.activeElement) });
                        }
                        return;
                    }
                    case 'notify':
                        notifyOwners(c);
                        return;
                    case 'focusDom': {
                        if (c.options.virtualFocus) return;
                        const entry = effect.key === null ? null : c.snapshot.byKey.get(effect.key);
                        const el = effect.key === null ? root : (entry?.element ?? c.options.source?.reveal(effect.key) ?? null);
                        if (!el) return;
                        if (effect.restoreScroll) {
                            root.scrollTop = scrollPos.top;
                            root.scrollLeft = scrollPos.left;
                        }
                        el.focus({ preventScroll: effect.preventScroll });
                        return;
                    }
                    case 'scroll': {
                        const entry = c.snapshot.byKey.get(effect.key);
                        const el = entry?.element ?? c.options.source?.reveal(effect.key) ?? null;
                        if (el && modalityNow() === 'keyboard') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
                        announcer?.announce(c.options.messages.noResults);
                        return;
                    case 'reportError':
                        reportFailure(root, lastError ?? new Error(effect.message));
                        return;
                    case 'expireLost':
                        life.task(() => list.send({ type: 'LOST_EXPIRED' }));
                        return;
                    case 'again':
                        self.send(effect.event);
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
            href: entry.isLink ? el.getAttribute('href') : null,
            ...mods,
            ...(event ? { originalEvent: event } : {}),
        };
        c.options.raw.onAction?.(detail);
        if (entry.isLink && !isInert(pc(c), key)) {
            opening = true;
            try {
                const view = doc.defaultView;
                el.dispatchEvent(
                    new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, button: 0, ...(view ? { view } : {}), ...mods }),
                );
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
            context: { config: { pressUp: false, differentOrigin: false }, virtual: false, key: null, pointerType: 'mouse', hadPrimary: false, longEnabled: false, last: null, pressedKey: null },
        },
        {
            owner: 'listbox',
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
            run(effect, self) {
                switch (effect.type) {
                    case 'select':
                        list.send({ type: 'SELECT', key: effect.key, pointerType: effect.pointerType, mods: effect.mods, ...(effect.event ? { event: effect.event } : {}), ...(effect.long ? { long: true } : {}) });
                        return;
                    case 'action':
                        list.send({ type: 'ACTION', key: effect.key, reason: effect.reason, mods: effect.mods, ...(effect.event ? { event: effect.event } : {}) });
                        return;
                    case 'focusKey':
                        list.send({ type: 'FOCUS_KEY', key: effect.key, origin: 'press' });
                        return;
                    case 'bind':
                        bindItems();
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
        const c = ctx();
        const policy = itemPolicy(pc(c), key);
        const mods = modsOf(d);
        if (d.pointerType === 'keyboard' && d.key === 'Enter' && policy.isLink) return;
        if (d.phase === 'start') gesture.send({ type: 'START', key, pointerType: d.pointerType, keyName: d.key, mods, policy });
        else if (d.phase === 'up') {
            if (d.pointerType === 'keyboard') gesture.send({ type: 'PRESS', key, pointerType: 'keyboard', keyName: d.key, mods, policy });
            else gesture.send({ type: 'UP', key, pointerType: d.pointerType, mods, policy });
        } else if (d.phase === 'end') gesture.send({ type: 'END', key });
    }
    function onActivate(key: string, d: ActivationDetail): void {
        if (opening || opened.has(d.originalEvent)) return;
        const c = ctx();
        const policy = itemPolicy(pc(c), key);
        gesture.send({
            type: 'PRESS',
            key,
            pointerType: d.pointerType,
            keyName: d.pointerType === 'keyboard' ? 'Enter' : undefined,
            mods: modsOf(d.originalEvent),
            policy,
            event: d.originalEvent,
        });
    }

    // Per-item bindings: press handle, link click guard, double click, hover focus.
    function bindItems(): void {
        const c = ctx();
        const p = pc(c);
        const virtual = !!c.options.virtualFocus;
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
            if (!binding) {
                const scope = life.child(`item:${entry.key}`);
                binding = { element: el, scope, press: null, hover: false, link: false };
                bindings.set(entry.key, binding);
                const key = entry.key;
                scope.listen(
                    el,
                    'click',
                    (event) => {
                        if (opening) opened.add(event);
                        else if (itemPolicy(pc(ctx()), key).isLink) event.preventDefault();
                    },
                    true,
                );
                scope.listen(el, 'dblclick', (event) => {
                    const pol = itemPolicy(pc(ctx()), key);
                    const mods = modsOf(event as MouseEvent);
                    if (pol.hasSecondaryAction) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                    gesture.send({ type: 'DBLCLICK', key, mods, policy: pol, event });
                });
            }
            if (c.options.shouldFocusOnHover && !binding.hover) {
                binding.hover = true;
                const key = entry.key;
                binding.scope.listen(el, 'pointerenter', (event) => {
                    const pt = (event as PointerEvent).pointerType;
                    if (modalityNow() === 'keyboard') return;
                    list.send({ type: 'HOVER', key, pointerType: pt === 'touch' ? 'touch' : pt === 'pen' ? 'pen' : 'mouse' });
                });
            }
            const wantPress = policy.pressable;
            const key = entry.key;
            const options = {
                preventFocusOnPress: virtual,
                onPhase: (d: PressDetail) => onPhase(key, d),
                onActivate: (d: ActivationDetail) => onActivate(key, d),
                ...(policy.longPressEnabled ? { longPress: { pointerTypes: ['touch'] as PointerKind[], threshold: 500, onLongPress: () => gesture.send({ type: 'LONG', key }) } } : {}),
            };
            if (wantPress && !binding.press) binding.press = attachPress(el, binding.scope, options);
            else if (wantPress && binding.press) binding.press.update(options);
            else if (!wantPress && binding.press) {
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
            owner: 'listbox',
            commit(next) {
                const el = next.context.element;
                if (!el || next.state === 'destroyed') return;
                life.attr(el, 'data-ui-activity', next.context.loading ? 'loading' : 'idle');
                const content = (el.textContent ?? '').trim() !== '' || el.children.length > 0;
                if (next.context.loading && content) {
                    life.attr(el, 'role', 'option');
                    life.attr(el, 'tabindex', '-1');
                } else life.restoreAttrs(el, ['role', 'tabindex']);
            },
            run(effect, self) {
                const c = self.snapshot.context;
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
                        if (effect.element) life.restoreAttrs(effect.element, ['data-ui-activity', 'role', 'tabindex']);
                        return;
                    case 'emit':
                        ctx().options.raw.onLoadMore?.({ reason: 'sentinel' });
                        return;
                    case 'announce':
                        announcer?.announce(ctx().options.messages.loadingMore);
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
    function keysForDrag(key: string): ReadonlySet<string> {
        const c = ctx();
        const p = pc(c);
        if (!isSelected(p, key)) return new Set([key]);
        return new Set(c.snapshot.order.filter((k) => isSelected(p, k)));
    }

    function labelFor(target: DropTarget): string {
        const c = ctx();
        const m = messages();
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

    function sourceSpec(entry: Entry) {
        const key = entry.key;
        const el = entry.element as HTMLElement;
        const c = ctx();
        const keys = keysForDrag(key);
        const m = messages();
        const count = keys.size;
        const dnd = c.options.dragAndDrop;
        const locale = localeOf(root);
        const messageOverrides: Partial<DndMessages> =
            count > 1
                ? {
                      dragDescriptionKeyboard: formatMessage(m.dragSelectedKeyboard, { count }, locale),
                      dragDescriptionKeyboardAlt: formatMessage(m.dragSelectedKeyboardAlt, { count }, locale),
                  }
                : {};
        const callbacks = () => ctx().options.raw;
        return {
            element: el,
            disabled: !!dnd?.disabled,
            getItems: () => (ctx().options.dragAndDrop?.getItems ? [...(ctx().options.dragAndDrop?.getItems?.(keysForDrag(key)) ?? [])] : []),
            ...(dnd?.getAllowedDropOperations ? { getAllowedDropOperations: () => [...(ctx().options.dragAndDrop?.getAllowedDropOperations?.() ?? ['move', 'copy', 'link'])] as DropOperationList } : {}),
            keys: () => keysForDrag(key),
            collection: root,
            draggedElements: () => [...keysForDrag(key)].map((k) => ctx().snapshot.byKey.get(k)?.element).filter((x): x is HTMLElement => !!x),
            startKeys: itemPolicy(pc(c), key).hasAction ? ('Alt+Enter' as const) : ('Enter' as const),
            ...(announcer ? { announcer } : {}),
            messages: messageOverrides,
            onDragStart: (detail: import('../../internal/dnd').DragStartDetail) => {
                const out: ListBoxDragStart = { ...detail, key, element: el, keys: detail.keys ?? keysForDrag(key) };
                return callbacks().onDragStart?.(out);
            },
            onDragMove: (detail: import('../../internal/dnd').DragMoveDetail) => {
                const out: ListBoxDragMove = { ...detail, key, element: el, keys: detail.keys ?? keysForDrag(key) };
                callbacks().onDragMove?.(out);
            },
            onDragEnd: (detail: import('../../internal/dnd').DragEndDetail) => {
                const out: ListBoxDragEnd = { ...detail, key, element: el, keys: detail.keys ?? new Set([key]) };
                callbacks().onDragEnd?.(out);
            },
        };
    }

    type DropOperationList = import('../../internal/dnd').DropOperation[];

    function targetSpec(): import('../../internal/dnd').DropTargetSpec {
        const c = ctx();
        const dnd = c.options.dragAndDrop;
        const dropCtx = () => ({ options: ctx().options, snapshot: ctx().snapshot });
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
                        settle: {
                            signature: cc.snapshot.signature,
                            keys: cc.snapshot.fullOrder,
                            selection: cc.selection,
                            focusedKey: cc.focusedKey,
                            target: request.target,
                        },
                    });
                return verdict;
            },
        };
    }

    function reconcileDnd(): void {
        const c = ctx();
        const dnd = c.options.dragAndDrop;
        const p = pc(c);
        const draggable = !!dnd && typeof dnd.getItems === 'function' && !dnd.disabled;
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
                const sig = `${spec.startKeys}|${spec.disabled}|${spec.messages.dragDescriptionKeyboard ?? ''}|${announcer ? 1 : 0}`;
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
            owner: 'listbox',
            run(effect, self) {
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
        gesture.send({ type: 'POLICY', config: { pressUp: o.shouldSelectOnPressUp || (!!o.dragAndDrop?.getItems && !o.dragAndDrop.disabled), differentOrigin: (o.shouldSelectOnPressUp || (!!o.dragAndDrop?.getItems && !o.dragAndDrop.disabled)) && o.shouldFocusOnHover }, virtual: !!o.virtualFocus });
        loader.send({ type: 'PART', element: parts.loadMore });
        loader.send({ type: 'OPTIONS', loading: o.loading, scrollOffset: o.scrollOffset });
        loader.send({ type: 'KEYS', signature: c.snapshot.signature });
        dropper.send({ type: 'CONFIG', drag: !!o.dragAndDrop && typeof o.dragAndDrop.getItems === 'function' && !o.dragAndDrop.disabled, drop: !!o.dragAndDrop && (o.dragAndDrop.routes?.length ?? 0) > 0 });
        dropper.send({ type: 'COLLECTION', signature: c.snapshot.signature });
    }

    function releaseAll(): void {
        if (destroyed) return;
        destroyed = true;
        gesture.send({ type: 'DESTROY' });
        loader.send({ type: 'DESTROY' });
        dropper.send({ type: 'DESTROY' });
        gesture.stop();
        loader.stop();
        dropper.stop();
        life.destroy();
    }

    // -- listeners ------------------------------------------------------------
    life.listen(root, 'focusin', (event) => {
        const e = event as FocusEvent;
        if (e.target === root) {
            const related = e.relatedTarget as Node | null;
            const rel = !related ? 'none' : root.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before';
            list.send({ type: 'FOCUS_IN', target: 'root', related: rel });
            return;
        }
        const hit = itemOf(e.target);
        list.send({ type: 'FOCUS_IN', target: hit && hit.element === e.target ? hit.key : 'other', related: 'none' });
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
            const c = ctx();
            if (e.key === ' ' && typeahead.active && ownedTarget(e) && !c.options.virtualFocus && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
                const target = typeText(c, ' ');
                e.preventDefault();
                e.stopPropagation();
                list.send({ type: 'TYPE', target });
            }
        },
        true,
    );
    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing || e.keyCode === 229 || e.key === 'Process') return;
        if (!ownedTarget(e)) return;
        const c = ctx();
        const hit = itemOf(e.target);
        const mods = modsOf(e);
        if (hit && (e.key === ' ' || e.key === 'Enter') && !e.defaultPrevented) {
            const policy = itemPolicy(pc(c), hit.key);
            if (policy.pressable && (e.key === ' ' || !policy.isLink)) e.preventDefault();
        }
        if (c.options.virtualFocus) return;
        const handled = (d: ReturnType<typeof list.send>): boolean => d.kind === 'accepted';
        const move = Object.hasOwn(KEY_MOVES, e.key) ? KEY_MOVES[e.key] : undefined;
        if (move) {
            if ((move === 'first' || move === 'last') && c.focusedKey === null && e.shiftKey) return;
            const target = resolveMove(c, move);
            if (target === undefined) return;
            if (handled(list.send({ type: 'NAVIGATE', move, target, mods }))) {
                e.preventDefault();
                e.stopPropagation();
            }
            return;
        }
        if ((e.key === 'a' || e.key === 'A') && isControlModifier(e) && !e.altKey) {
            if (handled(list.send({ type: 'SELECT_ALL' }))) {
                e.preventDefault();
                e.stopPropagation();
            }
            return;
        }
        if (e.key === 'Escape') {
            if (handled(list.send({ type: 'ESCAPE' }))) {
                e.preventDefault();
                e.stopPropagation();
            }
            return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.key === ' ' && !typeahead.active)) {
            const target = typeText(c, e.key);
            if (handled(list.send({ type: 'TYPE', target }))) {
                e.preventDefault();
                e.stopPropagation();
            }
        }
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
        const hit = itemOf(t);
        if (hit && (isInert(policyCtx(), hit.key) || ctx().options.virtualFocus)) e.preventDefault();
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
            if (g.state !== 'idle' && g.context.pointerType === 'touch' && g.context.longEnabled) event.preventDefault();
        },
        true,
    );

    // -- initial state -------------------------------------------------------
    list.send({ type: 'UPDATE', options: first });

    const handle: ListBoxHandle = {
        update(options) {
            if (destroyed) return;
            const next = normaliseOptions(options);
            if ((next.selectedKeys !== undefined) !== ctx().controlled) throw new TypeError('ListBox control mode cannot change during an attachment');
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
        highlight(target: HighlightTarget) {
            if (destroyed || !ctx().options.virtualFocus) return null;
            const c = ctx();
            let key: string | null;
            if (target === null) key = null;
            else if (target === 'first') key = delegate(c).first();
            else if (target === 'last') key = delegate(c).last();
            else if (target === 'next') key = resolveMove(c, 'below') ?? null;
            else if (target === 'previous') key = resolveMove(c, 'above') ?? null;
            else if (target === 'pageNext') key = resolveMove(c, 'pageBelow') ?? null;
            else if (target === 'pagePrevious') key = resolveMove(c, 'pageAbove') ?? null;
            else key = navigable(c, target) ? target : null;
            if (target !== null && key === null) return ctx().focusedKey;
            list.send({ type: 'HIGHLIGHT', key });
            return ctx().focusedKey;
        },
        activateHighlighted(event) {
            if (destroyed || !ctx().options.virtualFocus || ctx().focusedKey === null) return false;
            list.send({ type: 'ACTIVATE', ...(event ? { event } : {}) });
            return true;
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

export type { ListBoxCollectionSource };
