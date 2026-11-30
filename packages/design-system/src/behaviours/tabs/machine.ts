/**
 * Machine T: the tabs owner (contract 8.1). Pure transitions for selection,
 * focus and requests. It reads no DOM and calls no host code; `index.ts`
 * observes native state in its listeners and effects and reports it back as
 * events.
 *
 *   idle    --FOCUS_IN-->  focused     focused --FOCUS_OUT (leaving)--> idle
 *   any     --ACTIVATE-->  (request)   any     --REQUEST_DONE-->        (commit, action)
 *   any     --DESTROY-->   destroyed   (terminal)
 *
 * Every accepted step is projected by the owner's `commit` hook before its
 * effects run, so a commit always writes `aria-selected` and the tab stop
 * before focus recovery, panel messages and `ui-value-change`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { moveIndex, type Move } from '../../internal/navigation';
import type { PointerKind } from '../../internal/press';
import {
    type Collection,
    describeView,
    EMPTY_COLLECTION,
    isDisabled,
    type Norm,
    resolveSelection,
    type TabEntry,
} from './model';
import type { TabsReason, TabsView, TabsViewChange } from './types';

export type TabsState = 'idle' | 'focused' | 'destroyed';
export type ChangeReason = TabsReason | 'recovery';
export type ViewReason = TabsViewChange['reason'];

export interface Pending {
    readonly serial: number;
    readonly value: string;
    readonly reason: TabsReason;
}

export interface ActionInfo {
    readonly key: string;
    readonly kind: PointerKind;
    readonly event: MouseEvent;
}

export interface Dom {
    /** The key of the tab that holds DOM focus, if any. */
    readonly activeTabKey: string | null;
    readonly activeInsideList: boolean;
    /** The key of the panel that contains DOM focus, if any. */
    readonly activePanelKey: string | null;
    readonly activeIsBodyOrOutside: boolean;
}

export interface Ctx {
    readonly norm: Norm;
    readonly controlled: boolean;
    /** The controlled value, or the uncontrolled desired key. */
    readonly committed: string | null;
    /** The selected key as last reconciled. */
    readonly shown: string | null;
    readonly pending: Pending | null;
    readonly outstanding: Pending | null;
    readonly serial: number;
    readonly collection: Collection;
    /** The first non-empty collection has been resolved. */
    readonly settled: boolean;
    readonly focusedKey: string | null;
    readonly lostFocus: string | null;
    readonly pressedKey: string | null;
    readonly spaceKey: string | null;
    readonly exiting: ReadonlySet<string>;
    readonly revision: number;
    readonly acknowledged: number;
    readonly lastView: string | null;
    readonly reported: string | null;
}

export type TabsEvent =
    | { type: 'UPDATE'; norm: Norm }
    | { type: 'ACK'; revision: number }
    | { type: 'REFRESH' }
    | { type: 'COLLECTION'; collection: Collection | null; error: Error | null; dom: Dom }
    | { type: 'FOCUS_IN'; key: string | null; entering: boolean }
    | { type: 'FOCUS_OUT'; leaving: boolean; lost: boolean }
    | { type: 'LOST_CLEARED' }
    | { type: 'NAVIGATE'; move: Move; from: string }
    | { type: 'TYPE'; match: string | null }
    | { type: 'PRESS'; key: string; on: boolean }
    | { type: 'ACTIVATE'; key: string; kind: PointerKind; event: MouseEvent; plain: boolean }
    | { type: 'SPACE_DOWN'; key: string }
    | { type: 'SPACE_UP'; key: string }
    | { type: 'REQUEST_DONE'; serial: number; cancelled: boolean; action: ActionInfo | null }
    | { type: 'SETTLED'; key: string }
    | { type: 'FOCUS_KEY'; key: string | null; preventScroll: boolean }
    | { type: 'DESTROY' };

export type TabsEffect =
    | { type: 'scan' }
    | { type: 'recoverFocus'; from: string; to: string | null }
    | { type: 'focusDom'; key: string | null; preventScroll: boolean }
    | { type: 'request'; serial: number; value: string; reason: TabsReason; event: Event | undefined; action: ActionInfo | null }
    | { type: 'change'; value: string | null; reason: ChangeReason }
    | { type: 'action'; info: ActionInfo }
    | { type: 'panels'; animate: boolean }
    | { type: 'begin' }
    | { type: 'indicator' }
    | { type: 'view'; view: TabsView; revision: number; reason: ViewReason }
    | { type: 'clearLost' }
    | { type: 'clickLink'; key: string }
    | { type: 'reportError'; error: Error }
    | { type: 'release' };

type S = Snapshot<TabsState, Ctx>;
type St = Step<TabsState, Ctx, TabsEffect>;

export function initialContext(norm: Norm): Ctx {
    return {
        norm,
        controlled: norm.value !== undefined,
        committed: norm.value !== undefined ? norm.value : norm.defaultValue,
        shown: null,
        pending: null,
        outstanding: null,
        serial: 0,
        collection: EMPTY_COLLECTION,
        settled: false,
        focusedKey: null,
        lostFocus: null,
        pressedKey: null,
        spaceKey: null,
        exiting: new Set(),
        revision: 0,
        acknowledged: 0,
        lastView: null,
        reported: null,
    };
}

// --- pure derivations ------------------------------------------------------

export const entryOf = (c: Ctx, key: string | null): TabEntry | undefined =>
    key === null ? undefined : c.collection.tabs.find((entry) => entry.key === key);

export const disabledOf = (c: Ctx, entry: TabEntry): boolean => isDisabled(c.norm, entry);

export function selectedOf(c: Ctx): string | null {
    return resolveSelection(c.controlled, c.committed, c.collection.tabs, (entry) => disabledOf(c, entry));
}

/** The roving tab stop: the focused key, else the selected, else the first eligible tab; null if none is eligible. */
export function tabStopOf(c: Ctx): string | null {
    const eligible = (key: string | null): boolean => {
        const entry = entryOf(c, key);
        return !!entry && !disabledOf(c, entry);
    };
    if (eligible(c.focusedKey)) return c.focusedKey;
    if (eligible(c.shown)) return c.shown;
    return c.collection.tabs.find((entry) => !disabledOf(c, entry))?.key ?? null;
}

const reasonOf = (kind: PointerKind): TabsReason => (kind === 'mouse' ? 'pointer' : kind);

/** Neighbour of a removed or disabled focus key among the new tabs: next surviving eligible, else previous. */
function neighbour(old: readonly TabEntry[], fresh: Ctx, key: string): string | null {
    const index = old.findIndex((entry) => entry.key === key);
    const usable = (k: string): boolean => {
        const entry = entryOf(fresh, k);
        return !!entry && !disabledOf(fresh, entry);
    };
    if (index === -1) return null;
    for (let i = index + 1; i < old.length; i++) if (usable((old[i] as TabEntry).key)) return (old[i] as TabEntry).key;
    for (let i = index - 1; i >= 0; i--) if (usable((old[i] as TabEntry).key)) return (old[i] as TabEntry).key;
    return null;
}

// --- view publication ------------------------------------------------------

function publish(c: Ctx, reason: ViewReason): { ctx: Ctx; effects: TabsEffect[] } {
    if (c.norm.panelMount !== 'selected') return { ctx: c.lastView === null ? c : { ...c, lastView: null }, effects: [] };
    if (!c.collection.tabs.length && c.lastView === null) return { ctx: c, effects: [] };
    const view = describeView(c.collection.tabs, c.shown, c.exiting, c.norm.forceMount);
    const signature = JSON.stringify(view);
    if (signature === c.lastView) return { ctx: c, effects: [] };
    const revision = c.revision + 1;
    return { ctx: { ...c, revision, lastView: signature }, effects: [{ type: 'view', view, revision, reason }] };
}

interface SettleMeta {
    readonly state: TabsState;
    /** Emit `ui-value-change` with this reason when the selection changed. */
    readonly change: ChangeReason | null;
    readonly view: ViewReason;
    /** The view reason when the selection changed. */
    readonly viewOnChange?: ViewReason;
    /** The collection changed: the panels and the indicator must be told. */
    readonly collection: boolean;
}

/**
 * Compare the selection last reconciled with the selection of `next` and
 * produce the effects of the data flow in contract 8: focus recovery, panel
 * messages, `ui-value-change`, the start of presence waits, the indicator and
 * the descriptor.
 */
function settle(prev: Ctx, next: Ctx, meta: SettleMeta): { ctx: Ctx; effects: TabsEffect[] } {
    const a = prev.shown;
    const b = selectedOf(next);
    const changed = a !== b;
    let ctx: Ctx = { ...next, shown: b };
    const effects: TabsEffect[] = [];
    if (changed) {
        const exiting = new Set(ctx.exiting);
        if (a !== null && next.collection.panels.has(a)) exiting.add(a);
        if (b !== null) exiting.delete(b);
        ctx = { ...ctx, exiting };
        if (meta.state !== 'focused') ctx = { ...ctx, focusedKey: b };
        if (a !== null) effects.push({ type: 'recoverFocus', from: a, to: b });
    }
    if (changed || meta.collection) effects.push({ type: 'panels', animate: changed && prev.settled });
    if (changed && meta.change) effects.push({ type: 'change', value: b, reason: meta.change });
    effects.push({ type: 'begin' }, { type: 'indicator' });
    const published = publish(ctx, changed ? (meta.viewOnChange ?? meta.view) : meta.view);
    return { ctx: published.ctx, effects: [...effects, ...published.effects] };
}

function request(c: Ctx, value: string, reason: TabsReason, event: Event | undefined, action: ActionInfo | null): { ctx: Ctx; effects: TabsEffect[] } {
    const serial = c.serial + 1;
    const record: Pending = { serial, value, reason };
    const ctx: Ctx = c.controlled ? { ...c, serial, pending: record } : { ...c, serial, outstanding: record };
    return { ctx, effects: [{ type: 'request', serial, value, reason, event, action }] };
}

function step(s: S, out: { ctx: Ctx; effects: TabsEffect[] }, state: TabsState = s.state): St {
    return accept(state, out.ctx, ...out.effects);
}

function withAction(s: S, ctx: Ctx, action: ActionInfo | null, why: string): St {
    return action ? accept(s.state, ctx, { type: 'action', info: action }) : ignore(s, why);
}

// --- handlers --------------------------------------------------------------

type Ev<T extends TabsEvent['type']> = Extract<TabsEvent, { type: T }>;

function onUpdate(s: S, e: Ev<'UPDATE'>): St {
    const c = s.context;
    let committed = c.committed;
    let pending = c.pending;
    let reason: ChangeReason | null = null;
    if (c.controlled) {
        const value = e.norm.value ?? null;
        if (pending && value === pending.value) {
            reason = pending.reason;
            committed = value;
            pending = null;
        } else if (value !== c.committed) {
            committed = value;
            pending = null;
        }
    }
    const next: Ctx = { ...c, norm: e.norm, committed, pending };
    const out = settle(c, next, { state: s.state, change: reason, view: 'options', viewOnChange: 'selection', collection: true });
    return step(s, { ctx: out.ctx, effects: [...out.effects, { type: 'scan' }] });
}

function onCollection(s: S, e: Ev<'COLLECTION'>): St {
    const c = s.context;
    if (e.error || !e.collection) {
        const error = e.error ?? new Error('Tabs collection failed');
        if (error.message === c.reported) return ignore(s, 'already reported');
        return accept(s.state, { ...c, reported: error.message }, { type: 'reportError', error });
    }
    const collection = e.collection;
    const old = c.collection.tabs;
    let next: Ctx = { ...c, collection, reported: null, lostFocus: null };
    // Uncontrolled: re-resolve and commit the fallback (a recovery after the first resolution).
    if (!c.controlled && collection.tabs.length) {
        const resolved = resolveSelection(false, c.committed, collection.tabs, (entry) => disabledOf(next, entry));
        next = { ...next, committed: resolved };
    }
    next = { ...next, settled: c.settled || collection.tabs.length > 0 };
    // Exits of panels the host has already removed are over.
    const exiting = new Set([...c.exiting].filter((key) => collection.panels.has(key)));
    next = { ...next, exiting };
    if (next.pressedKey !== null && !entryOf(next, next.pressedKey)) next = { ...next, pressedKey: null };
    // Focus key recovery.
    const effects: TabsEffect[] = [];
    const fk = c.focusedKey;
    const usable = (key: string | null): boolean => {
        const entry = entryOf(next, key);
        return !!entry && !disabledOf(next, entry);
    };
    let nextFocus = fk;
    if (fk !== null && !usable(fk)) nextFocus = neighbour(old, next, fk);
    next = { ...next, focusedKey: nextFocus };
    const lost = c.lostFocus === fk && fk !== null;
    // DOM focus is moved when the focused tab went away or became disabled, and also restored when the
    // focused tab is still usable but the browser dropped focus to the body (moving a focused element in the DOM).
    const dropped = (s.state === 'focused' || lost) && e.dom.activeIsBodyOrOutside;
    const moveDom =
        fk !== null && nextFocus !== null && (nextFocus !== fk ? e.dom.activeTabKey === fk || dropped : dropped);
    const settled = settle(c, next, {
        state: s.state,
        change: c.settled && !c.controlled ? 'recovery' : null,
        view: c.settled ? 'collection' : 'initial',
        collection: true,
    });
    const after = settled.ctx;
    if (moveDom) effects.push({ type: 'focusDom', key: nextFocus, preventScroll: false });
    const state: TabsState = e.dom.activeInsideList ? 'focused' : moveDom ? s.state : 'idle';
    return accept(state, after, ...settled.effects, ...effects);
}

function onFocusIn(s: S, e: Ev<'FOCUS_IN'>): St {
    const c = s.context;
    const entry = entryOf(c, e.key);
    if (!entry) return s.state === 'focused' ? ignore(s, 'not a tab') : accept('focused', c);
    if (disabledOf(c, entry)) return s.state === 'focused' ? ignore(s, 'disabled tab') : accept('focused', c);
    const next: Ctx = { ...c, focusedKey: entry.key };
    const effects: TabsEffect[] = [];
    let ctx = next;
    if (s.state === 'idle' && e.entering && c.norm.activation === 'automatic' && c.shown === null) {
        const requested = request(next, entry.key, 'focus', undefined, null);
        ctx = requested.ctx;
        effects.push(...requested.effects);
    }
    if (s.state === 'focused' && c.focusedKey === entry.key) return ignore(s, 'unchanged');
    return accept('focused', ctx, ...effects);
}

function onFocusOut(s: S, e: Ev<'FOCUS_OUT'>): St {
    const c = s.context;
    if (s.state !== 'focused') return ignore(s, 'not focused');
    if (!e.leaving) return ignore(s, 'focus stayed inside');
    return accept('idle', { ...c, lostFocus: e.lost ? c.focusedKey : null, spaceKey: null }, ...(e.lost ? [{ type: 'clearLost' } as const] : []));
}

function navigateTo(s: S, target: string, from: string | null): St {
    const c = s.context;
    const next: Ctx = { ...c, focusedKey: target };
    const effects: TabsEffect[] = [{ type: 'focusDom', key: target, preventScroll: false }];
    let ctx = next;
    if (c.norm.activation === 'automatic' && target !== c.shown) {
        const requested = request(next, target, 'focus', undefined, null);
        ctx = requested.ctx;
        effects.push(...requested.effects);
    }
    void from;
    return accept('focused', ctx, ...effects);
}

function onNavigate(s: S, e: Ev<'NAVIGATE'>): St {
    const c = s.context;
    if (s.state !== 'focused') return ignore(s, 'not focused');
    const tabs = c.collection.tabs;
    const from = tabs.findIndex((entry) => entry.key === e.from);
    const index = moveIndex(tabs.length, from, e.move, (i) => !disabledOf(c, tabs[i] as TabEntry), { wrap: c.norm.wrap });
    if (index === -1) return ignore(s, 'no target');
    return navigateTo(s, (tabs[index] as TabEntry).key, e.from);
}

function onType(s: S, e: Ev<'TYPE'>): St {
    if (s.state !== 'focused') return ignore(s, 'not focused');
    if (e.match === null) return ignore(s, 'no match');
    return navigateTo(s, e.match, null);
}

function onActivate(s: S, e: Ev<'ACTIVATE'>): St {
    const c = s.context;
    const entry = entryOf(c, e.key);
    if (!entry || disabledOf(c, entry)) return reject(s, 'not activatable');
    const info: ActionInfo = { key: e.key, kind: e.kind, event: e.event };
    if (entry.link) {
        if (!e.plain || e.key === c.shown) return accept(s.state, c, { type: 'action', info });
        return step(s, request(c, e.key, reasonOf(e.kind), e.event, info));
    }
    if (e.key === c.shown) return ignore(s, 'unchanged');
    return step(s, request(c, e.key, reasonOf(e.kind), e.event, null));
}

function onRequestDone(s: S, e: Ev<'REQUEST_DONE'>): St {
    const c = s.context;
    if (!c.controlled) {
        const record = c.outstanding;
        if (!record || record.serial !== e.serial) return withAction(s, c, e.action, 'stale request');
        const cleared: Ctx = { ...c, outstanding: null };
        if (e.cancelled) return e.action ? accept(s.state, cleared, { type: 'action', info: e.action }) : reject(s, 'the host cancelled the request');
        const committed: Ctx = { ...cleared, committed: record.value };
        const out = settle(c, committed, { state: s.state, change: record.reason, view: 'selection', collection: false });
        return accept(s.state, out.ctx, ...out.effects, ...(e.action ? [{ type: 'action', info: e.action } as const] : []));
    }
    if (c.pending?.serial === e.serial) return withAction(s, c, e.action, 'waiting for the host');
    return withAction(s, c, e.action, 'stale request');
}

const common = {
    UPDATE: onUpdate,
    ACK: (s: S, e: Ev<'ACK'>): St =>
        e.revision === s.context.revision && e.revision > s.context.acknowledged
            ? accept(s.state, { ...s.context, acknowledged: e.revision })
            : ignore(s, 'obsolete or unknown view revision'),
    REFRESH: (s: S): St => accept(s.state, s.context, { type: 'scan' }),
    COLLECTION: onCollection,
    FOCUS_IN: onFocusIn,
    FOCUS_OUT: onFocusOut,
    LOST_CLEARED: (s: S): St => (s.context.lostFocus === null ? ignore(s, 'nothing to clear') : accept(s.state, { ...s.context, lostFocus: null })),
    NAVIGATE: onNavigate,
    TYPE: onType,
    PRESS: (s: S, e: Ev<'PRESS'>): St => {
        const c = s.context;
        if (!entryOf(c, e.key)) return ignore(s, 'tab is absent');
        const pressedKey = e.on ? e.key : c.pressedKey === e.key ? null : c.pressedKey;
        return pressedKey === c.pressedKey ? ignore(s, 'unchanged') : accept(s.state, { ...c, pressedKey });
    },
    ACTIVATE: onActivate,
    SPACE_DOWN: (s: S, e: Ev<'SPACE_DOWN'>): St =>
        s.state === 'focused' ? accept('focused', { ...s.context, spaceKey: e.key }) : ignore(s, 'not focused'),
    SPACE_UP: (s: S, e: Ev<'SPACE_UP'>): St => {
        const c = s.context;
        if (s.state !== 'focused' || c.spaceKey !== e.key || c.focusedKey !== e.key) return accept(s.state, { ...c, spaceKey: null });
        return accept(s.state, { ...c, spaceKey: null }, { type: 'clickLink', key: e.key });
    },
    REQUEST_DONE: onRequestDone,
    SETTLED: (s: S, e: Ev<'SETTLED'>): St => {
        const c = s.context;
        if (!c.exiting.has(e.key) || e.key === c.shown) return ignore(s, 'stale exit');
        const exiting = new Set(c.exiting);
        exiting.delete(e.key);
        const out = publish({ ...c, exiting }, 'presence');
        return step(s, out);
    },
    FOCUS_KEY: (s: S, e: Ev<'FOCUS_KEY'>): St => {
        const c = s.context;
        const key = e.key === null ? tabStopOf(c) : e.key;
        const entry = entryOf(c, key);
        if (!entry || disabledOf(c, entry)) return reject(s, 'not focusable');
        return accept(s.state, { ...c, focusedKey: entry.key }, { type: 'focusDom', key: entry.key, preventScroll: e.preventScroll });
    },
    DESTROY: (s: S): St => accept('destroyed', s.context, { type: 'release' }),
};

export const tabsMachine = defineMachine<TabsState, Ctx, TabsEvent, TabsEffect>({
    id: 'tabs',
    states: ['idle', 'focused', 'destroyed'],
    on: {
        idle: common,
        focused: common,
        destroyed: {},
    },
});
