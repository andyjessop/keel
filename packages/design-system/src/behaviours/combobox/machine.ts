/**
 * The ComboBox owners' machines (contract section 7). All are pure, flat and
 * synchronous: they read no DOM and call no host code. The adapter in
 * `index.ts` observes native state, reports it as events and executes the
 * effects in the listed order after each accepted step.
 *
 * V `combobox-value`:       detached | settled | requesting | pending
 * Q `combobox-query`:       detached | resting | composing | proposing
 * O `combobox-popup`:       detached | closed | opening | open | closing
 * I `combobox-interaction`: detached | blurred | focused | held
 * H `combobox-view`:        detached | idle | awaiting
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { normaliseValue, publicValue, sameKeys } from './model';
import type { FocusStrategy, InputReason, MenuTrigger, SelectionMode, ValueReason } from './types';

// ---------------------------------------------------------------------------
// V: the selection channel
// ---------------------------------------------------------------------------

export type VState = 'detached' | 'settled' | 'requesting' | 'pending';

export interface VSettings {
    readonly mode: SelectionMode;
    readonly controlled: boolean;
    readonly bothControlled: boolean;
}
export interface VRequest {
    readonly serial: number;
    readonly value: readonly string[];
    readonly reason: ValueReason;
    readonly key?: string;
    readonly event?: Event;
}
export interface VContext {
    readonly settings: VSettings;
    readonly value: readonly string[];
    readonly baseline: readonly string[];
    readonly request: VRequest | null;
    readonly serial: number;
}
export type VEvent =
    | { type: 'START'; settings: VSettings; value: readonly string[]; baseline: readonly string[] }
    | { type: 'OPTIONS'; settings: VSettings; value: readonly string[] | undefined }
    | { type: 'LIST_REQUEST'; keys: readonly string[] | 'all'; reason: ValueReason; event?: Event }
    | { type: 'CLEAR'; explicit: boolean; event?: Event }
    | { type: 'CUSTOM'; event?: Event }
    | { type: 'REMOVE'; key: string; event?: Event }
    | { type: 'RESET'; cancelled: boolean; event?: Event }
    | { type: 'REQUESTED'; serial: number; cancelled: boolean }
    | { type: 'DESTROY' };
export type VEffect =
    | { type: 'raise'; request: VRequest }
    | { type: 'commit'; user: boolean }
    | { type: 'change'; value: readonly string[]; reason: ValueReason }
    | { type: 'labelQuery'; keys: readonly string[] }
    | { type: 'hideIfSingle' }
    | { type: 'converge' }
    | { type: 'sync' }
    | { type: 'release' };

type VSnap = Snapshot<VState, VContext>;
type VStep = Step<VState, VContext, VEffect>;
const PICKS: ReadonlySet<ValueReason> = new Set<ValueReason>(['pointer', 'touch', 'pen', 'keyboard', 'virtual']);

function propose(s: VSnap, value: readonly string[], reason: ValueReason, event: Event | undefined, key?: string): VStep {
    const c = s.context;
    const serial = c.serial + 1;
    const request: VRequest = { serial, value, reason, ...(key !== undefined ? { key } : {}), ...(event ? { event } : {}) };
    const effects: VEffect[] = [{ type: 'raise', request }];
    // The independent query request of a pick is raised at the gesture when the value is controlled (CB-15).
    if (c.settings.controlled && PICKS.has(reason)) effects.push({ type: 'labelQuery', keys: value });
    return accept<VState, VContext, VEffect>('requesting', { ...c, serial, request }, ...effects);
}

const pick = (s: VSnap, e: Extract<VEvent, { type: 'LIST_REQUEST' }>): VStep => {
    const c = s.context;
    if (e.keys === 'all') return ignore(s, "'all' is ignored (source parity)");
    if (c.settings.mode === 'single') {
        if (e.keys.length === 0) {
            return accept<VState, VContext, VEffect>(s.state, c, { type: 'converge' }, { type: 'labelQuery', keys: c.value }, { type: 'hideIfSingle' });
        }
        const key = e.keys[0] as string;
        if (c.value.length === 1 && c.value[0] === key) return ignore(s, 'nothing changed');
        return propose(s, [key], e.reason, e.event);
    }
    if (sameKeys(e.keys, c.value)) return ignore(s, 'nothing changed');
    return propose(s, [...e.keys], e.reason, e.event);
};

const clear = (s: VSnap, e: Extract<VEvent, { type: 'CLEAR' }>): VStep => {
    const c = s.context;
    if (c.value.length === 0) return ignore(s, 'already empty');
    if (c.settings.mode === 'single') {
        if (!e.explicit && c.settings.bothControlled) return ignore(s, 'both channels are controlled');
        return propose(s, [], 'clear', e.event);
    }
    return e.explicit ? propose(s, [], 'clear', e.event) : ignore(s, 'multiple selection is not cleared by the query');
};

const custom = (s: VSnap, e: Extract<VEvent, { type: 'CUSTOM' }>): VStep =>
    s.context.settings.mode === 'single' && s.context.value.length > 0 ? propose(s, [], 'custom', e.event) : ignore(s, 'selection kept');

const remove = (s: VSnap, e: Extract<VEvent, { type: 'REMOVE' }>): VStep =>
    s.context.value.includes(e.key) ? propose(s, s.context.value.filter((key) => key !== e.key), 'remove', e.event, e.key) : ignore(s, 'not selected');

const reset = (s: VSnap, e: Extract<VEvent, { type: 'RESET' }>): VStep => {
    const c = s.context;
    if (e.cancelled || sameKeys(c.baseline, c.value)) return ignore(s, 'nothing to reset');
    if (c.settings.controlled) return propose(s, c.baseline, 'reset', e.event);
    return accept<VState, VContext, VEffect>(
        s.state === 'pending' ? 'settled' : s.state,
        { ...c, value: c.baseline, request: null },
        { type: 'commit', user: false },
        { type: 'change', value: c.baseline, reason: 'reset' },
    );
};

const options = (s: VSnap, e: Extract<VEvent, { type: 'OPTIONS' }>): VStep => {
    const c = s.context;
    const modeChanged = e.settings.mode !== c.settings.mode;
    let next: VContext = {
        ...c,
        settings: e.settings,
        value: modeChanged ? normaliseValue(e.settings.mode, publicValue(c.settings.mode, c.value)) : c.value,
        baseline: modeChanged ? normaliseValue(e.settings.mode, publicValue(c.settings.mode, c.baseline)) : c.baseline,
    };
    if (!e.settings.controlled || e.value === undefined) return accept<VState, VContext, VEffect>(s.state, next, { type: 'sync' });
    const host = e.value;
    if (c.request && sameKeys(host, c.request.value)) {
        const picked = PICKS.has(c.request.reason);
        next = { ...next, value: host, request: null };
        return accept<VState, VContext, VEffect>('settled', next, { type: 'commit', user: true }, ...(picked ? [{ type: 'hideIfSingle' } as const] : []));
    }
    if (!sameKeys(host, c.value)) {
        next = { ...next, value: host, request: null };
        return accept<VState, VContext, VEffect>('settled', next, { type: 'commit', user: false }, { type: 'hideIfSingle' });
    }
    return accept<VState, VContext, VEffect>(s.state, next, { type: 'sync' });
};

const requested = (s: VSnap, e: Extract<VEvent, { type: 'REQUESTED' }>): VStep => {
    const c = s.context;
    const request = c.request;
    if (!request || request.serial !== e.serial || s.state !== 'requesting') return ignore(s, 'stale request result');
    if (c.settings.controlled) return accept<VState, VContext, VEffect>('pending', c, { type: 'converge' });
    if (e.cancelled) return accept<VState, VContext, VEffect>('settled', { ...c, request: null }, { type: 'converge' });
    const picked = PICKS.has(request.reason);
    return accept<VState, VContext, VEffect>(
        'settled',
        { ...c, request: null, value: request.value },
        { type: 'commit', user: request.reason !== 'reset' },
        { type: 'change', value: request.value, reason: request.reason },
        ...(picked ? [{ type: 'labelQuery', keys: request.value } as const, { type: 'hideIfSingle' } as const] : []),
    );
};

const gestures = { LIST_REQUEST: pick, CLEAR: clear, CUSTOM: custom, REMOVE: remove, RESET: reset, OPTIONS: options, REQUESTED: requested };

export const valueMachine = defineMachine<VState, VContext, VEvent, VEffect>({
    id: 'combobox-value',
    states: ['detached', 'settled', 'requesting', 'pending'],
    any: { DESTROY: (s) => accept<VState, VContext, VEffect>('detached', s.context, { type: 'release' }) },
    on: {
        detached: {
            START: (s, e) => accept<VState, VContext, VEffect>('settled', { ...s.context, settings: e.settings, value: e.value, baseline: e.baseline, request: null }, { type: 'sync' }),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        settled: gestures,
        pending: gestures,
        requesting: gestures,
    },
});

export const initialV = (): VContext => ({ settings: { mode: 'single', controlled: false, bothControlled: false }, value: [], baseline: [], request: null, serial: 0 });

// ---------------------------------------------------------------------------
// Q: the query channel and its edit buffer
// ---------------------------------------------------------------------------

export type QState = 'detached' | 'resting' | 'composing' | 'proposing';
export interface Sel {
    readonly start: number | null;
    readonly end: number | null;
}
export interface Proposal {
    readonly id: number;
    readonly value: string;
    readonly reason: InputReason;
    readonly inputType?: string;
    readonly event?: Event;
    readonly selection: Sel | null;
    readonly pre: { readonly value: string; readonly selection: Sel | null } | null;
}
export interface QContext {
    readonly controlled: boolean;
    readonly accepted: string;
    readonly baseline: string;
    readonly pre: { readonly value: string; readonly selection: Sel | null } | null;
    readonly proposal: Proposal | null;
    readonly late: { readonly value: string; readonly selection: Sel | null } | null;
    readonly nextId: number;
    readonly deferred: boolean;
}
export type CaretPlan = { kind: 'none' } | { kind: 'select'; selection: Sel } | { kind: 'suffix'; distance: number };
export type QEvent =
    | { type: 'START'; controlled: boolean; value: string; baseline: string }
    | { type: 'OPTIONS'; controlled: boolean; value: string | undefined; baseline: string }
    | { type: 'BEFORE_INPUT'; value: string; selection: Sel | null }
    | { type: 'INPUT'; value: string; selection: Sel | null; composing: boolean; inputType: string; event?: Event }
    | { type: 'COMPOSITION_START' }
    | { type: 'COMPOSITION_END'; value: string; selection: Sel | null; event?: Event; forced: boolean }
    | { type: 'SET'; text: string; reason: InputReason; event?: Event }
    | { type: 'FOLLOW'; text: string }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'REFRESH'; dom: string }
    | { type: 'RESET'; cancelled: boolean; event?: Event; baseline: string }
    | { type: 'DESTROY' };
export type QEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'sync'; plan: CaretPlan }
    | { type: 'arm' }
    | { type: 'emptied' }
    | { type: 'clearHighlight' }
    | { type: 'fieldEdited' }
    | { type: 'fieldRefresh' }
    | { type: 'release' };

type QSnap = Snapshot<QState, QContext>;
type QStep = Step<QState, QContext, QEffect>;
const USER: ReadonlySet<InputReason> = new Set<InputReason>(['input', 'composition']);
const none: CaretPlan = { kind: 'none' };

const userEffects = (reason: InputReason): QEffect[] => (USER.has(reason) ? [{ type: 'arm' }, { type: 'emptied' }, { type: 'clearHighlight' }] : []);
const editedEffect = (reason: InputReason): QEffect[] => (reason === 'input' ? [] : [{ type: 'fieldEdited' }]);

const propose_q = (s: QSnap, p: Omit<Proposal, 'id'>): QStep => {
    const id = s.context.nextId + 1;
    const proposal: Proposal = { ...p, id };
    return accept<QState, QContext, QEffect>('proposing', { ...s.context, proposal, nextId: id, late: null, deferred: false }, { type: 'request', proposal });
};

const qOptions = (s: QSnap, e: Extract<QEvent, { type: 'OPTIONS' }>): QStep => {
    const c = s.context;
    if (e.controlled && e.value !== undefined) {
        if (s.state === 'composing') return accept<QState, QContext, QEffect>('composing', { ...c, accepted: e.value, baseline: e.baseline, deferred: true }, { type: 'fieldRefresh' });
        if (s.state === 'proposing') return accept<QState, QContext, QEffect>('proposing', { ...c, accepted: e.value, baseline: e.baseline });
        const late = c.late && c.late.value === e.value ? c.late : null;
        return accept<QState, QContext, QEffect>(
            'resting',
            { ...c, accepted: e.value, baseline: e.baseline, late: null },
            { type: 'sync', plan: late?.selection ? { kind: 'select', selection: late.selection } : none },
            ...(late ? [{ type: 'arm' } as const, { type: 'emptied' } as const, { type: 'clearHighlight' } as const] : []),
            { type: 'fieldRefresh' },
        );
    }
    const followsBaseline = !c.controlled && c.accepted === c.baseline && e.baseline !== c.baseline && s.state === 'resting';
    return accept<QState, QContext, QEffect>(
        s.state,
        { ...c, baseline: e.baseline, ...(followsBaseline ? { accepted: e.baseline } : {}) },
        ...(followsBaseline ? [{ type: 'sync', plan: none } as const] : []),
        { type: 'fieldRefresh' },
    );
};

const qRequested = (s: QSnap, e: Extract<QEvent, { type: 'REQUESTED' }>): QStep => {
    const c = s.context;
    const p = c.proposal;
    if (!p || p.id !== e.id) return ignore(s, 'stale request result');
    const user = USER.has(p.reason);
    if (c.controlled) {
        const reverted = c.accepted === (p.pre?.value ?? c.accepted) && c.accepted !== p.value;
        const plan: CaretPlan =
            c.accepted === p.value ? none : reverted && p.pre?.selection ? { kind: 'select', selection: p.pre.selection } : { kind: 'suffix', distance: Math.max(0, p.value.length - (p.selection?.end ?? p.value.length)) };
        return accept<QState, QContext, QEffect>(
            'resting',
            { ...c, proposal: null, late: user && c.accepted !== p.value ? { value: p.value, selection: p.selection } : null },
            { type: 'sync', plan },
            ...(c.accepted === p.value ? userEffects(p.reason) : []),
            ...editedEffect(p.reason),
        );
    }
    if (e.cancelled) {
        return accept<QState, QContext, QEffect>('resting', { ...c, proposal: null }, { type: 'sync', plan: p.pre?.selection ? { kind: 'select', selection: p.pre.selection } : none });
    }
    return accept<QState, QContext, QEffect>('resting', { ...c, proposal: null, accepted: p.value }, { type: 'sync', plan: none }, ...userEffects(p.reason), ...editedEffect(p.reason));
};

export const queryMachine = defineMachine<QState, QContext, QEvent, QEffect>({
    id: 'combobox-query',
    states: ['detached', 'resting', 'composing', 'proposing'],
    any: {
        OPTIONS: qOptions,
        REQUESTED: qRequested,
        DESTROY: (s) => accept<QState, QContext, QEffect>('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: {
            START: (s, e) => accept<QState, QContext, QEffect>('resting', { ...s.context, controlled: e.controlled, accepted: e.value, baseline: e.baseline }, { type: 'sync', plan: none }),
            OPTIONS: (s) => ignore(s, 'detached'),
            REQUESTED: (s) => ignore(s, 'detached'),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        resting: {
            BEFORE_INPUT: (s, e) => (e.value === s.context.accepted ? accept<QState, QContext, QEffect>('resting', { ...s.context, pre: { value: e.value, selection: e.selection } }) : ignore(s, 'not in sync')),
            INPUT: (s, e) => {
                if (e.composing) return accept<QState, QContext, QEffect>('composing', { ...s.context, pre: null });
                if (e.value === s.context.accepted) return ignore(s, 'no change');
                return propose_q(s, { value: e.value, reason: 'input', inputType: e.inputType, selection: e.selection, pre: s.context.pre, ...(e.event ? { event: e.event } : {}) });
            },
            COMPOSITION_START: (s) => accept<QState, QContext, QEffect>('composing', { ...s.context, pre: null }),
            COMPOSITION_END: (s, e) =>
                e.value === s.context.accepted
                    ? ignore(s, 'already resolved')
                    : propose_q(s, { value: e.value, reason: 'composition', inputType: 'insertCompositionText', selection: e.selection, pre: null, ...(e.event ? { event: e.event } : {}) }),
            SET: (s, e) => (e.text === s.context.accepted ? ignore(s, 'no change') : propose_q(s, { value: e.text, reason: e.reason, selection: null, pre: null, ...(e.event ? { event: e.event } : {}) })),
            FOLLOW: (s, e) =>
                !s.context.controlled && e.text !== s.context.accepted
                    ? accept<QState, QContext, QEffect>('resting', { ...s.context, accepted: e.text }, { type: 'sync', plan: none }, { type: 'fieldRefresh' })
                    : ignore(s, 'not followed'),
            REFRESH: (s, e) =>
                s.context.controlled
                    ? accept<QState, QContext, QEffect>('resting', s.context, { type: 'sync', plan: none }, { type: 'fieldRefresh' })
                    : accept<QState, QContext, QEffect>('resting', { ...s.context, accepted: e.dom }, { type: 'fieldRefresh' }),
            RESET: (s, e) => {
                const c = s.context;
                if (e.cancelled || e.baseline === c.accepted) return ignore(s, 'nothing to reset');
                if (c.controlled) return propose_q(s, { value: e.baseline, reason: 'reset', selection: null, pre: null, ...(e.event ? { event: e.event } : {}) });
                return accept<QState, QContext, QEffect>('resting', { ...c, accepted: e.baseline }, { type: 'sync', plan: none }, { type: 'fieldRefresh' });
            },
        },
        composing: {
            BEFORE_INPUT: (s) => ignore(s, 'composing'),
            INPUT: (s) => ignore(s, 'composing'),
            COMPOSITION_START: (s) => ignore(s, 'composing'),
            COMPOSITION_END: (s, e) =>
                e.value === s.context.accepted
                    ? accept<QState, QContext, QEffect>('resting', { ...s.context, deferred: false }, ...(s.context.deferred ? [{ type: 'sync', plan: none } as const] : []))
                    : propose_q(s, { value: e.value, reason: 'composition', inputType: 'insertCompositionText', selection: e.selection, pre: null, ...(e.event ? { event: e.event } : {}) }),
            SET: (s) => ignore(s, 'a blur resolves the composition first'),
            FOLLOW: (s) => ignore(s, 'composing'),
            REFRESH: (s) => accept<QState, QContext, QEffect>('composing', s.context, { type: 'fieldRefresh' }),
            RESET: (s) => ignore(s, 'composing'),
        },
        proposing: {
            BEFORE_INPUT: (s) => ignore(s, 'request in flight'),
            INPUT: (s) => ignore(s, 'request in flight'),
            COMPOSITION_START: (s) => ignore(s, 'request in flight'),
            COMPOSITION_END: (s) => ignore(s, 'request in flight'),
            SET: (s) => ignore(s, 'request in flight'),
            FOLLOW: (s) => ignore(s, 'request in flight'),
            REFRESH: (s) => accept<QState, QContext, QEffect>('proposing', s.context, { type: 'fieldRefresh' }),
            RESET: (s) => ignore(s, 'request in flight'),
        },
    },
});

export const initialQ = (): QContext => ({ controlled: false, accepted: '', baseline: '', pre: null, proposal: null, late: null, nextId: 0, deferred: false });

// ---------------------------------------------------------------------------
// O: the popup lifecycle as observed, with the armed open intent
// ---------------------------------------------------------------------------

export type OState = 'detached' | 'closed' | 'opening' | 'open' | 'closing';
export interface OContext {
    readonly trigger: MenuTrigger | null;
    readonly strategy: FocusStrategy;
    readonly armed: 'input' | 'focus' | null;
    readonly showAll: boolean;
    readonly size: number;
    readonly focused: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly menuTrigger: MenuTrigger;
    readonly allowsEmpty: boolean;
}
export type OEvent =
    | { type: 'START'; open: boolean; size: number; focused: boolean; disabled: boolean; readOnly: boolean; menuTrigger: MenuTrigger; allowsEmpty: boolean }
    | { type: 'OPTIONS'; disabled: boolean; readOnly: boolean; menuTrigger: MenuTrigger; allowsEmpty: boolean }
    | { type: 'COLLECTION'; size: number }
    | { type: 'ARM'; trigger: 'input' | 'focus' }
    | { type: 'DISARM' }
    | { type: 'OPEN_INTENT'; strategy: FocusStrategy }
    | { type: 'HIDE_INTENT' }
    | { type: 'NATIVE_OPEN' }
    | { type: 'NATIVE_CLOSE' }
    | { type: 'SAMPLED'; open: boolean }
    | { type: 'FOCUS'; focused: boolean }
    | { type: 'QUERY_CHANGED' }
    | { type: 'DESTROY' };
export type OEffect =
    | { type: 'projectFilter' }
    | { type: 'popoverShow' }
    | { type: 'popoverHide' }
    | { type: 'sample' }
    | { type: 'focusTarget' }
    | { type: 'isolate' }
    | { type: 'releaseIsolate' }
    | { type: 'clearHighlight' }
    | { type: 'announceCount' }
    | { type: 'notifyOpen'; open: boolean }
    | { type: 'projectOpen' }
    | { type: 'release' };

type OSnap = Snapshot<OState, OContext>;
type OStep = Step<OState, OContext, OEffect>;
const unavailable = (c: OContext): boolean => c.disabled || c.readOnly;
const canOpen = (c: OContext): boolean => c.size > 0 || c.allowsEmpty;

const beginOpen = (s: OSnap, trigger: MenuTrigger, strategy: FocusStrategy, showAll: boolean): OStep =>
    accept<OState, OContext, OEffect>('opening', { ...s.context, trigger, strategy, showAll, armed: null }, { type: 'projectFilter' }, { type: 'popoverShow' }, { type: 'sample' });
const enterOpen = (s: OSnap, notify: boolean): OStep =>
    accept<OState, OContext, OEffect>(
        'open',
        s.context,
        { type: 'projectOpen' },
        { type: 'isolate' },
        { type: 'focusTarget' },
        { type: 'announceCount' },
        ...(notify ? [{ type: 'notifyOpen', open: true } as const] : []),
    );
const enterClosed = (s: OSnap, notify: boolean): OStep =>
    accept<OState, OContext, OEffect>(
        'closed',
        { ...s.context, trigger: null, strategy: null, showAll: false },
        { type: 'projectOpen' },
        { type: 'releaseIsolate' },
        { type: 'clearHighlight' },
        ...(notify ? [{ type: 'notifyOpen', open: false } as const] : []),
    );
const hide = (s: OSnap): OStep => accept<OState, OContext, OEffect>('closing', { ...s.context, armed: null }, { type: 'popoverHide' }, { type: 'sample' });

export const popupMachine = defineMachine<OState, OContext, OEvent, OEffect>({
    id: 'combobox-popup',
    states: ['detached', 'closed', 'opening', 'open', 'closing'],
    any: {
        DISARM: (s) => accept<OState, OContext, OEffect>(s.state, { ...s.context, armed: null }),
        FOCUS: (s, e) => accept<OState, OContext, OEffect>(s.state, { ...s.context, focused: e.focused, ...(e.focused ? {} : { armed: null }) }),
        QUERY_CHANGED: (s) => accept<OState, OContext, OEffect>(s.state, { ...s.context, showAll: false }, ...(s.state === 'open' ? [{ type: 'projectFilter' } as const] : [])),
        OPTIONS: (s, e) => {
            const next = { ...s.context, disabled: e.disabled, readOnly: e.readOnly, menuTrigger: e.menuTrigger, allowsEmpty: e.allowsEmpty };
            const gone = (e.disabled && !s.context.disabled) || (e.readOnly && !s.context.readOnly);
            if (gone) return s.state === 'open' || s.state === 'opening' ? accept<OState, OContext, OEffect>('closing', { ...next, armed: null }, { type: 'popoverHide' }, { type: 'sample' }) : accept<OState, OContext, OEffect>(s.state, { ...next, armed: null });
            return accept<OState, OContext, OEffect>(s.state, next);
        },
        DESTROY: (s) => accept<OState, OContext, OEffect>('detached', s.context, { type: 'releaseIsolate' }, { type: 'release' }),
    },
    on: {
        detached: {
            START: (s, e) =>
                accept<OState, OContext, OEffect>(
                    e.open ? 'open' : 'closed',
                    { ...s.context, size: e.size, focused: e.focused, disabled: e.disabled, readOnly: e.readOnly, menuTrigger: e.menuTrigger, allowsEmpty: e.allowsEmpty },
                    { type: 'projectOpen' },
                ),
            OPTIONS: (s) => ignore(s, 'detached'),
            DISARM: (s) => ignore(s, 'detached'),
            FOCUS: (s) => ignore(s, 'detached'),
            QUERY_CHANGED: (s) => ignore(s, 'detached'),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        closed: {
            ARM: (s, e) => {
                const c = s.context;
                if (unavailable(c)) return reject(s, c.disabled ? 'disabled' : 'read-only');
                if (c.menuTrigger === 'manual' || (e.trigger === 'focus' && c.menuTrigger !== 'focus')) return reject(s, 'menu trigger does not allow this');
                if (!c.focused) return reject(s, 'not focused');
                return canOpen(c) ? beginOpen(s, e.trigger, null, e.trigger === 'focus') : accept<OState, OContext, OEffect>('closed', { ...c, armed: e.trigger });
            },
            COLLECTION: (s, e) => {
                const c = { ...s.context, size: e.size };
                if (c.armed && c.focused && canOpen(c) && !unavailable(c)) return beginOpen({ ...s, context: c }, c.armed, null, c.armed === 'focus');
                return accept<OState, OContext, OEffect>('closed', c);
            },
            OPEN_INTENT: (s, e) => {
                const c = s.context;
                if (unavailable(c)) return reject(s, c.disabled ? 'disabled' : 'read-only');
                if (!canOpen(c)) return reject(s, 'empty collection');
                return beginOpen(s, 'manual', e.strategy, true);
            },
            HIDE_INTENT: (s) => ignore(s, 'already closed'),
            NATIVE_OPEN: (s) => enterOpen({ ...s, state: 'closed' }, true),
            NATIVE_CLOSE: (s) => accept<OState, OContext, OEffect>('closed', s.context, { type: 'notifyOpen', open: false }),
            SAMPLED: (s, e) => (e.open ? enterOpen(s, false) : ignore(s, 'still closed')),
        },
        opening: {
            ARM: (s) => ignore(s, 'already open'),
            COLLECTION: (s, e) => accept<OState, OContext, OEffect>('opening', { ...s.context, size: e.size }),
            OPEN_INTENT: (s) => ignore(s, 'already opening'),
            HIDE_INTENT: (s) => hide(s),
            NATIVE_OPEN: (s) => enterOpen(s, true),
            NATIVE_CLOSE: (s) => enterClosed(s, true),
            SAMPLED: (s, e) => (e.open ? enterOpen(s, false) : accept<OState, OContext, OEffect>('closed', { ...s.context, trigger: null, strategy: null }, { type: 'projectOpen' })),
        },
        open: {
            ARM: (s) => ignore(s, 'already open'),
            COLLECTION: (s, e) => {
                const c = { ...s.context, size: e.size };
                if (e.size === 0 && !c.allowsEmpty && !c.showAll)
                    return accept<OState, OContext, OEffect>('closing', { ...c, armed: c.focused && c.menuTrigger !== 'manual' ? 'input' : null }, { type: 'popoverHide' }, { type: 'sample' });
                return accept<OState, OContext, OEffect>('open', c, ...(e.size !== s.context.size ? [{ type: 'announceCount' } as const] : []));
            },
            OPEN_INTENT: (s) => ignore(s, 'already open'),
            HIDE_INTENT: (s) => hide(s),
            NATIVE_OPEN: (s) => accept<OState, OContext, OEffect>('open', s.context, { type: 'notifyOpen', open: true }),
            NATIVE_CLOSE: (s) => enterClosed(s, true),
            SAMPLED: (s, e) => (e.open ? ignore(s, 'still open') : enterClosed(s, false)),
        },
        closing: {
            ARM: (s) => ignore(s, 'closing'),
            COLLECTION: (s, e) => accept<OState, OContext, OEffect>('closing', { ...s.context, size: e.size }),
            OPEN_INTENT: (s) => ignore(s, 'closing'),
            HIDE_INTENT: (s) => ignore(s, 'already closing'),
            NATIVE_OPEN: (s) => accept<OState, OContext, OEffect>('closing', s.context),
            NATIVE_CLOSE: (s) => enterClosed(s, true),
            SAMPLED: (s, e) => (e.open ? accept<OState, OContext, OEffect>('open', s.context) : enterClosed(s, false)),
        },
    },
});

export const initialO = (): OContext => ({ trigger: null, strategy: null, armed: null, showAll: false, size: 0, focused: false, disabled: false, readOnly: false, menuTrigger: 'input', allowsEmpty: false });

// ---------------------------------------------------------------------------
// I: focus and pointer holds
// ---------------------------------------------------------------------------

export type IState = 'detached' | 'blurred' | 'focused' | 'held';
export interface IContext {
    readonly blurredDuringHold: boolean;
    readonly picked: boolean;
    readonly generation: number;
}
export type IEvent =
    | { type: 'START'; focused: boolean }
    | { type: 'FOCUS_IN' }
    | { type: 'FOCUS_OUT'; related: 'inside' | 'outside' | 'none' }
    | { type: 'HOLD_START' }
    | { type: 'HOLD_END'; inputFocused: boolean }
    | { type: 'PICKED' }
    | { type: 'OPTIONS'; disabled: boolean }
    | { type: 'DESTROY' };
export type IEffect = { type: 'snapshotAtFocus' } | { type: 'armFocus' } | { type: 'blurRule' } | { type: 'refocusInput' } | { type: 'release' };

export const interactionMachine = defineMachine<IState, IContext, IEvent, IEffect>({
    id: 'combobox-interaction',
    states: ['detached', 'blurred', 'focused', 'held'],
    any: {
        OPTIONS: (s, e) => (e.disabled ? accept<IState, IContext, IEffect>('blurred', s.context) : accept<IState, IContext, IEffect>(s.state, s.context)),
        DESTROY: (s) => accept<IState, IContext, IEffect>('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: {
            START: (s, e) => accept<IState, IContext, IEffect>(e.focused ? 'focused' : 'blurred', s.context, ...(e.focused ? [{ type: 'snapshotAtFocus' } as const] : [])),
            OPTIONS: (s) => ignore(s, 'detached'),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        blurred: {
            FOCUS_IN: (s) => accept<IState, IContext, IEffect>('focused', s.context, { type: 'snapshotAtFocus' }, { type: 'armFocus' }),
            FOCUS_OUT: (s) => ignore(s, 'already blurred'),
            HOLD_START: (s) => ignore(s, 'not focused'),
            HOLD_END: (s) => ignore(s, 'not focused'),
            PICKED: (s) => ignore(s, 'not focused'),
        },
        focused: {
            FOCUS_IN: (s) => ignore(s, 'already focused'),
            FOCUS_OUT: (s, e) => (e.related === 'inside' ? ignore(s, 'focus moved into the combobox') : accept<IState, IContext, IEffect>('blurred', s.context, { type: 'blurRule' })),
            HOLD_START: (s) => accept<IState, IContext, IEffect>('held', { blurredDuringHold: false, picked: false, generation: s.context.generation + 1 }),
            HOLD_END: (s) => ignore(s, 'no hold'),
            PICKED: (s) => ignore(s, 'no hold'),
        },
        held: {
            FOCUS_IN: (s) => accept<IState, IContext, IEffect>('held', { ...s.context, blurredDuringHold: false }),
            FOCUS_OUT: (s, e) => (e.related === 'inside' ? ignore(s, 'focus moved into the combobox') : accept<IState, IContext, IEffect>('held', { ...s.context, blurredDuringHold: true })),
            HOLD_START: (s) => ignore(s, 'already held'),
            PICKED: (s) => accept<IState, IContext, IEffect>('held', { ...s.context, picked: true }),
            HOLD_END: (s, e) => {
                const c = s.context;
                if (c.blurredDuringHold && !c.picked && !e.inputFocused) return accept<IState, IContext, IEffect>('blurred', c, { type: 'blurRule' });
                return accept<IState, IContext, IEffect>('focused', c, ...(c.picked && !e.inputFocused ? [{ type: 'refocusInput' } as const] : []));
            },
        },
    },
});

export const initialI = (): IContext => ({ blurredDuringHold: false, picked: false, generation: 0 });

// ---------------------------------------------------------------------------
// H: the host-rendered value handshake
// ---------------------------------------------------------------------------

export type HState = 'detached' | 'idle' | 'awaiting';
export interface HContext {
    readonly revision: number;
    readonly acked: number;
    readonly last: string | null;
}
export type HReason = 'attach' | 'value' | 'collection' | 'options' | 'refresh';
export type HEvent = { type: 'START' } | { type: 'RENDER'; reason: HReason; signature: string } | { type: 'ACK'; revision: number } | { type: 'DESTROY' };
export type HEffect = { type: 'emitView'; reason: HReason; revision: number } | { type: 'reveal' } | { type: 'release' };
type HSnap = Snapshot<HState, HContext>;
const render = (s: HSnap, e: Extract<HEvent, { type: 'RENDER' }>): Step<HState, HContext, HEffect> =>
    e.signature === s.context.last
        ? ignore(s, 'identical descriptor')
        : accept<HState, HContext, HEffect>('awaiting', { ...s.context, revision: s.context.revision + 1, last: e.signature }, { type: 'emitView', reason: e.reason, revision: s.context.revision + 1 });

export const viewMachine = defineMachine<HState, HContext, HEvent, HEffect>({
    id: 'combobox-view',
    states: ['detached', 'idle', 'awaiting'],
    any: { DESTROY: (s) => accept<HState, HContext, HEffect>('detached', s.context, { type: 'release' }) },
    on: {
        detached: { START: (s) => accept<HState, HContext, HEffect>('idle', s.context), DESTROY: (s) => ignore(s, 'already detached') },
        idle: { RENDER: render, ACK: (s) => ignore(s, 'nothing awaits an acknowledgement') },
        awaiting: {
            RENDER: render,
            ACK: (s, e) => (e.revision >= s.context.revision ? accept<HState, HContext, HEffect>('idle', { ...s.context, acked: e.revision }, { type: 'reveal' }) : ignore(s, 'obsolete acknowledgement')),
        },
    },
});

export const initialH = (): HContext => ({ revision: 0, acked: 0, last: null });
