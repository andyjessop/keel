/**
 * The Select owners' machines (contract section 7). All three are pure, flat
 * and synchronous. They read no DOM and call no host code: the adapter in
 * `index.ts` observes native state and reports it as events, and executes the
 * effects in the listed order after each accepted step.
 *
 * V `select-value`: settled | requesting | pending | detached
 * O `select-open`:  closed | opening | open | closing | detached
 * H `select-view`:  idle | awaiting | detached
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { type Entry, normaliseValue, publicValue, sameKeys, stepTarget } from './model';
import type { FocusStrategy, SelectionMode, ValueReason } from './types';

// ---------------------------------------------------------------------------
// V: the value channel
// ---------------------------------------------------------------------------

export type VState = 'detached' | 'settled' | 'requesting' | 'pending';

export interface VSettings {
    readonly mode: SelectionMode;
    readonly controlled: boolean;
    readonly disabled: boolean;
    readonly shouldClose: boolean;
}

export interface VRequest {
    readonly serial: number;
    readonly value: readonly string[];
    readonly reason: ValueReason;
    readonly event?: Event;
}

export interface VContext {
    readonly settings: VSettings;
    /** The committed keys (at most one in single mode). */
    readonly value: readonly string[];
    /** The reset baseline. */
    readonly baseline: readonly string[];
    readonly request: VRequest | null;
    readonly serial: number;
    /** The request whose gesture asked for the popup to close once its outcome is known. */
    readonly closeSerial: number | null;
    readonly entries: readonly Entry[];
}

export type VEvent =
    | { type: 'START'; settings: VSettings; value: readonly string[]; baseline: readonly string[]; entries: readonly Entry[] }
    | { type: 'OPTIONS'; settings: VSettings; value: readonly string[] | undefined; entries: readonly Entry[] }
    | { type: 'COLLECTION'; entries: readonly Entry[] }
    | { type: 'LIST_REQUEST'; keys: readonly string[] | 'all'; reason: ValueReason; event?: Event }
    | { type: 'STEP'; delta: 1 | -1; event?: Event }
    | { type: 'TYPE_RESULT'; key: string; event?: Event }
    | { type: 'NATIVE_EDIT'; keys: readonly string[]; event?: Event }
    | { type: 'RESET'; cancelled: boolean; event?: Event }
    | { type: 'REQUESTED'; serial: number; cancelled: boolean }
    | { type: 'DESTROY' };

export type VEffect =
    | { type: 'raise'; request: VRequest }
    | { type: 'commit'; user: boolean }
    | { type: 'change'; value: readonly string[]; reason: ValueReason }
    | { type: 'closeIfPolicy' }
    | { type: 'converge' }
    | { type: 'sync' }
    | { type: 'release' };

type VSnap = Snapshot<VState, VContext>;
type VStep = Step<VState, VContext, VEffect>;

/** Reasons whose commit is a user edit of the field (the field is told to clear server errors). */
const EDITING: ReadonlySet<ValueReason> = new Set<ValueReason>(['pointer', 'touch', 'pen', 'keyboard', 'virtual', 'typeahead', 'autofill', 'reset']);

/** Raise one request for `value` (rows V2, V16, V18, V19, V21, V24). */
function propose(s: VSnap, value: readonly string[], reason: ValueReason, event: Event | undefined, close: boolean): VStep {
    const c = s.context;
    const serial = c.serial + 1;
    const request: VRequest = event ? { serial, value, reason, event } : { serial, value, reason };
    const closes = close && c.settings.shouldClose;
    return accept<VState, VContext, VEffect>(
        'requesting',
        { ...c, serial, request, closeSerial: closes ? serial : null },
        { type: 'raise', request },
    );
}

const gesture = (s: VSnap, e: Extract<VEvent, { type: 'LIST_REQUEST' }>): VStep => {
    const c = s.context;
    if (e.keys === 'all') return ignore(s, "'all' is ignored (source parity)");
    if (c.settings.mode === 'single') {
        if (e.keys.length === 0) {
            // The re-pick of the selected item: no value request, only the close policy.
            return accept<VState, VContext, VEffect>(s.state, c, { type: 'converge' }, { type: 'closeIfPolicy' });
        }
        const key = e.keys[0] as string;
        if (c.value[0] === key && c.value.length === 1) return ignore(s, 'nothing changed');
        return propose(s, [key], e.reason, e.event, true);
    }
    if (sameKeys(e.keys, c.value)) return ignore(s, 'nothing changed');
    return propose(s, [...e.keys], e.reason, e.event, true);
};

const stepped = (s: VSnap, e: Extract<VEvent, { type: 'STEP' }>): VStep => {
    const c = s.context;
    if (c.settings.disabled || c.settings.mode !== 'single') return ignore(s, 'stepping is for an enabled single select');
    const target = stepTarget(c.entries, c.value[0] ?? null, e.delta);
    if (target === null || target === c.value[0]) return ignore(s, 'no key to step to');
    return propose(s, [target], 'keyboard', e.event, false);
};

const typed = (s: VSnap, e: Extract<VEvent, { type: 'TYPE_RESULT' }>): VStep => {
    const c = s.context;
    if (c.settings.disabled || c.settings.mode !== 'single' || c.value[0] === e.key) return ignore(s, 'nothing to select');
    return propose(s, [e.key], 'typeahead', e.event, false);
};

const edited = (s: VSnap, e: Extract<VEvent, { type: 'NATIVE_EDIT' }>): VStep => {
    const c = s.context;
    const keys = e.keys.filter((key) => key !== '');
    const next = c.settings.mode === 'single' ? keys.slice(0, 1) : keys;
    if (sameKeys(next, c.value)) return ignore(s, 'the hidden select already holds the committed value');
    return propose(s, next, 'autofill', e.event, false);
};

const reset = (s: VSnap, e: Extract<VEvent, { type: 'RESET' }>): VStep => {
    const c = s.context;
    if (e.cancelled || sameKeys(c.baseline, c.value)) return ignore(s, 'nothing to reset');
    if (c.settings.controlled) return propose(s, c.baseline, 'reset', e.event, false);
    return accept<VState, VContext, VEffect>(
        s.state === 'pending' ? 'settled' : s.state,
        { ...c, value: c.baseline, request: null },
        { type: 'commit', user: false },
        { type: 'change', value: c.baseline, reason: 'reset' },
    );
};

const collection = (s: VSnap, e: Extract<VEvent, { type: 'COLLECTION' }>): VStep =>
    accept<VState, VContext, VEffect>(s.state, { ...s.context, entries: e.entries }, { type: 'sync' });

const options = (s: VSnap, e: Extract<VEvent, { type: 'OPTIONS' }>): VStep => {
    const c = s.context;
    const modeChanged = e.settings.mode !== c.settings.mode;
    let next: VContext = {
        ...c,
        settings: e.settings,
        entries: e.entries,
        value: modeChanged ? normaliseValue(e.settings.mode, publicValue(c.settings.mode, c.value)) : c.value,
        baseline: modeChanged ? normaliseValue(e.settings.mode, publicValue(c.settings.mode, c.baseline)) : c.baseline,
    };
    if (!e.settings.controlled || e.value === undefined)
        return accept<VState, VContext, VEffect>(s.state, next, { type: 'sync' });
    const host = e.value;
    if (c.request && sameKeys(host, c.request.value)) {
        // The host accepted the pending request (possibly synchronously inside the request handler).
        next = { ...next, value: host, request: null };
        return accept<VState, VContext, VEffect>('settled', next, { type: 'commit', user: true });
    }
    if (!sameKeys(host, c.value)) {
        // A host decision, not a gesture: adopted silently and any pending request is obsolete.
        next = { ...next, value: host, request: null };
        return accept<VState, VContext, VEffect>(s.state === 'detached' ? s.state : 'settled', next, { type: 'commit', user: false });
    }
    return accept<VState, VContext, VEffect>(s.state, next, { type: 'sync' });
};

const requested = (s: VSnap, e: Extract<VEvent, { type: 'REQUESTED' }>): VStep => {
    const c = s.context;
    const request = c.request;
    if (!request || request.serial !== e.serial || s.state !== 'requesting') {
        if (c.closeSerial === e.serial)
            return accept<VState, VContext, VEffect>(s.state, { ...c, closeSerial: null }, { type: 'closeIfPolicy' });
        return ignore(s, 'stale request result');
    }
    const close: VEffect[] = c.closeSerial === e.serial ? [{ type: 'closeIfPolicy' }] : [];
    const cleared = { ...c, request: null, closeSerial: c.closeSerial === e.serial ? null : c.closeSerial };
    if (c.settings.controlled)
        return accept<VState, VContext, VEffect>('pending', { ...cleared, request }, { type: 'converge' }, ...close);
    if (e.cancelled) return accept<VState, VContext, VEffect>('settled', cleared, { type: 'converge' }, ...close);
    return accept<VState, VContext, VEffect>(
        'settled',
        { ...cleared, value: request.value },
        { type: 'commit', user: EDITING.has(request.reason) },
        { type: 'change', value: request.value, reason: request.reason },
        ...close,
    );
};

const gestures = {
    LIST_REQUEST: gesture,
    STEP: stepped,
    TYPE_RESULT: typed,
    NATIVE_EDIT: edited,
    RESET: reset,
    COLLECTION: collection,
    OPTIONS: options,
    // `REQUESTED` can arrive after the result was already settled (a synchronous host update): row V8.
    REQUESTED: requested,
};

export const valueMachine = defineMachine<VState, VContext, VEvent, VEffect>({
    id: 'select-value',
    states: ['detached', 'settled', 'requesting', 'pending'],
    any: {
        DESTROY: (s) => accept<VState, VContext, VEffect>('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: {
            START: (s, e) =>
                accept<VState, VContext, VEffect>(
                    'settled',
                    { ...s.context, settings: e.settings, value: e.value, baseline: e.baseline, entries: e.entries, request: null },
                    { type: 'sync' },
                ),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        settled: gestures,
        pending: gestures,
        requesting: gestures,
    },
});

export function initialV(): VContext {
    return {
        settings: { mode: 'single', controlled: false, disabled: false, shouldClose: true },
        value: [],
        baseline: [],
        request: null,
        serial: 0,
        closeSerial: null,
        entries: [],
    };
}

// ---------------------------------------------------------------------------
// O: the open lifecycle as observed
// ---------------------------------------------------------------------------

export type OState = 'detached' | 'closed' | 'opening' | 'open' | 'closing';

export interface OContext {
    readonly strategy: FocusStrategy;
    readonly disabled: boolean;
    readonly allowsEmpty: boolean;
    readonly empty: boolean;
}

export type OEvent =
    | { type: 'START'; open: boolean; disabled: boolean; allowsEmpty: boolean; empty: boolean }
    | { type: 'OPTIONS'; disabled: boolean; allowsEmpty: boolean }
    | { type: 'COLLECTION'; empty: boolean }
    | { type: 'OPEN_INTENT'; strategy: FocusStrategy }
    | { type: 'HIDE_INTENT' }
    | { type: 'NATIVE_OPEN' }
    | { type: 'NATIVE_CLOSE' }
    | { type: 'SAMPLED'; open: boolean }
    | { type: 'DESTROY' };

export type OEffect =
    | { type: 'popoverShow' }
    | { type: 'popoverHide' }
    | { type: 'sample' }
    | { type: 'focusTarget' }
    | { type: 'resetTypeahead' }
    | { type: 'release' };

type OSnap = Snapshot<OState, OContext>;
type OStep = Step<OState, OContext, OEffect>;

const vetoed = (c: OContext): boolean => c.disabled || (c.empty && !c.allowsEmpty);

const opened = (s: OSnap): OStep => accept<OState, OContext, OEffect>('open', s.context, { type: 'focusTarget' }, { type: 'resetTypeahead' });
const closedNow = (s: OSnap): OStep =>
    accept<OState, OContext, OEffect>('closed', { ...s.context, strategy: null }, { type: 'resetTypeahead' });

export const openMachine = defineMachine<OState, OContext, OEvent, OEffect>({
    id: 'select-open',
    states: ['detached', 'closed', 'opening', 'open', 'closing'],
    any: {
        OPTIONS: (s, e) => accept<OState, OContext, OEffect>(s.state, { ...s.context, disabled: e.disabled, allowsEmpty: e.allowsEmpty }),
        COLLECTION: (s, e) => accept<OState, OContext, OEffect>(s.state, { ...s.context, empty: e.empty }),
        DESTROY: (s) => accept<OState, OContext, OEffect>('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: {
            START: (s, e) =>
                accept<OState, OContext, OEffect>(
                    e.open ? 'open' : 'closed',
                    { strategy: null, disabled: e.disabled, allowsEmpty: e.allowsEmpty, empty: e.empty },
                    ...(e.open ? [{ type: 'focusTarget' } as const] : []),
                ),
            OPTIONS: (s) => ignore(s, 'detached'),
            COLLECTION: (s) => ignore(s, 'detached'),
            DESTROY: (s) => ignore(s, 'already detached'),
        },
        closed: {
            OPEN_INTENT: (s, e) =>
                vetoed(s.context)
                    ? reject(s, s.context.disabled ? 'disabled' : 'empty collection')
                    : accept<OState, OContext, OEffect>('opening', { ...s.context, strategy: e.strategy }, { type: 'popoverShow' }, { type: 'sample' }),
            NATIVE_OPEN: opened,
            SAMPLED: (s, e) => (e.open ? opened(s) : ignore(s, 'still closed')),
            HIDE_INTENT: (s) => ignore(s, 'already closed'),
            NATIVE_CLOSE: (s) => ignore(s, 'already closed'),
        },
        opening: {
            OPEN_INTENT: (s) => ignore(s, 'already opening'),
            NATIVE_OPEN: opened,
            SAMPLED: (s, e) => (e.open ? opened(s) : accept<OState, OContext, OEffect>('closed', { ...s.context, strategy: null })),
            HIDE_INTENT: (s) => accept<OState, OContext, OEffect>('closing', s.context, { type: 'popoverHide' }, { type: 'sample' }),
            NATIVE_CLOSE: closedNow,
        },
        open: {
            OPEN_INTENT: (s) => ignore(s, 'already open'),
            NATIVE_OPEN: (s) => ignore(s, 'already observed through the sample'),
            HIDE_INTENT: (s) => accept<OState, OContext, OEffect>('closing', s.context, { type: 'popoverHide' }, { type: 'sample' }),
            NATIVE_CLOSE: closedNow,
            SAMPLED: (s, e) => (e.open ? ignore(s, 'still open') : closedNow(s)),
        },
        closing: {
            OPEN_INTENT: (s) => ignore(s, 'closing'),
            NATIVE_OPEN: (s) => ignore(s, 'already observed through the sample'),
            HIDE_INTENT: (s) => ignore(s, 'already closing'),
            NATIVE_CLOSE: closedNow,
            SAMPLED: (s, e) => (e.open ? accept<OState, OContext, OEffect>('open', s.context) : closedNow(s)),
        },
    },
});

export function initialO(): OContext {
    return { strategy: null, disabled: false, allowsEmpty: false, empty: true };
}

// ---------------------------------------------------------------------------
// H: the host-rendered value handshake (P-5)
// ---------------------------------------------------------------------------

export type HState = 'detached' | 'idle' | 'awaiting';

export interface HContext {
    readonly revision: number;
    readonly acked: number;
    /** A signature of the last issued descriptor. */
    readonly last: string | null;
}

export type HReason = 'attach' | 'value' | 'collection' | 'options' | 'refresh';

export type HEvent =
    | { type: 'START' }
    | { type: 'RENDER'; reason: HReason; signature: string }
    | { type: 'ACK'; revision: number }
    | { type: 'DESTROY' };

export type HEffect = { type: 'emitView'; reason: HReason; revision: number } | { type: 'reveal' } | { type: 'release' };

type HSnap = Snapshot<HState, HContext>;

const render = (s: HSnap, e: Extract<HEvent, { type: 'RENDER' }>): Step<HState, HContext, HEffect> =>
    e.signature === s.context.last
        ? ignore(s, 'identical descriptor')
        : accept<HState, HContext, HEffect>(
              'awaiting',
              { ...s.context, revision: s.context.revision + 1, last: e.signature },
              { type: 'emitView', reason: e.reason, revision: s.context.revision + 1 },
          );

export const viewMachine = defineMachine<HState, HContext, HEvent, HEffect>({
    id: 'select-view',
    states: ['detached', 'idle', 'awaiting'],
    any: {
        DESTROY: (s) => accept<HState, HContext, HEffect>('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: { START: (s) => accept<HState, HContext, HEffect>('idle', s.context), DESTROY: (s) => ignore(s, 'already detached') },
        idle: { RENDER: render, ACK: (s) => ignore(s, 'nothing awaits an acknowledgement') },
        awaiting: {
            RENDER: render,
            ACK: (s, e) =>
                e.revision >= s.context.revision
                    ? accept<HState, HContext, HEffect>('idle', { ...s.context, acked: e.revision }, { type: 'reveal' })
                    : ignore(s, 'obsolete acknowledgement'),
        },
    },
});

export function initialH(): HContext {
    return { revision: 0, acked: 0, last: null };
}
