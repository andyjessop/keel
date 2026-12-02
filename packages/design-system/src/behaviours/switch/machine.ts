/**
 * The switch owner's machine: pure transitions for the boolean `checked`
 * channel. It reads no DOM and calls no host code. The adapter in `index.ts`
 * observes native state in its listeners and effects and reports it back as
 * events. Transition table: docs/implementation/contracts/switch.md, 6.1.
 *
 *   ready     --INPUT (value differs)--> proposing   (request)
 *   proposing --REQUESTED--------------> ready       (sync, notify)
 *   ready     --RESET (controlled)-----> proposing   (request, reason reset)
 *   any       --DESTROY---------------> detached    (terminal)
 *
 * `proposing` exists only inside one synchronous step; every host call made
 * from the request handler queues behind it, so it is processed before
 * `REQUESTED`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import type { PressDetail } from '../../internal/press';
import type { SwitchOptions, SwitchReason, ValidationBehavior } from './types';

export type SwitchState = 'ready' | 'proposing' | 'detached';

export interface Proposal {
    readonly id: number;
    readonly value: boolean;
    readonly reason: SwitchReason;
    readonly event?: Event;
}

export interface Ctx {
    readonly options: SwitchOptions;
    readonly controlled: boolean;
    readonly accepted: boolean;
    readonly hostDefault: boolean;
    /** The value of the last controlled input proposal that was not accepted synchronously. */
    readonly late: boolean | null;
    readonly proposal: Proposal | null;
    readonly nextId: number;
    readonly pressed: boolean;
    /** An Enter keyboard press is in progress and is filtered out. */
    readonly enter: boolean;
    readonly attr: ValidationBehavior | undefined;
    readonly form: ValidationBehavior;
}

export type SwitchEvent =
    | { type: 'START'; options: SwitchOptions; dom: boolean; hostDefault: boolean; attr: ValidationBehavior | undefined; form: ValidationBehavior }
    | { type: 'OPTIONS'; options: SwitchOptions }
    | { type: 'CLICK'; event: Event }
    | { type: 'INPUT'; checked: boolean; event: Event }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'RESET'; checked: boolean; cancelled: boolean; event: Event }
    | { type: 'REFRESH'; dom: boolean; hostDefault: boolean | null; attr: ValidationBehavior | undefined }
    | { type: 'FORM_CONFIG'; behaviour: ValidationBehavior }
    | { type: 'PHASE'; detail: PressDetail; disabled: boolean }
    | { type: 'DESTROY' };

export type SwitchEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'syncNative' }
    | { type: 'preventClick'; event: Event }
    | { type: 'notifyChange'; value: boolean; reason: SwitchReason }
    | { type: 'notifyPhase'; detail: PressDetail }
    | { type: 'fieldUpdate' }
    | { type: 'fieldRefresh' }
    | { type: 'fieldCommit' }
    | { type: 'rebindForm' }
    | { type: 'rediscover' }
    | { type: 'release' };

type S = Snapshot<SwitchState, Ctx>;
type St = Step<SwitchState, Ctx, SwitchEffect>;

/** `options.defaultChecked` or the host's own `checked` attribute. */
export function baselineOf(options: SwitchOptions, hostDefault: boolean): boolean {
    return options.defaultChecked ?? hostDefault;
}

/** The effective validation behaviour: field option, wrapper attribute, form, native. */
export function effectiveBehaviour(c: Ctx): ValidationBehavior {
    return c.options.validationBehavior ?? c.attr ?? c.form;
}

export function initialContext(options: SwitchOptions): Ctx {
    return {
        options,
        controlled: options.checked !== undefined,
        accepted: options.checked ?? false,
        hostDefault: false,
        late: null,
        proposal: null,
        nextId: 0,
        pressed: false,
        enter: false,
        attr: undefined,
        form: 'native',
    };
}

function propose(s: S, reason: SwitchReason, value: boolean, event: Event | undefined): St {
    const c = s.context;
    const proposal: Proposal = { id: c.nextId + 1, value, reason, ...(event ? { event } : {}) };
    return accept<SwitchState, Ctx, SwitchEffect>(
        'proposing',
        { ...c, proposal, nextId: proposal.id, late: null },
        { type: 'request', proposal },
    );
}

function onOptions(s: S, e: Extract<SwitchEvent, { type: 'OPTIONS' }>): St {
    const c = s.context;
    const o = e.options;
    if ((o.checked !== undefined) !== c.controlled) return reject(s, 'control mode cannot change');
    if (o === c.options) return ignore(s, 'identical options');
    if (s.state === 'proposing') {
        // A host update made inside the request handler: resolved by REQUESTED.
        return accept(s.state, { ...c, options: o, accepted: c.controlled ? (o.checked as boolean) : c.accepted }, { type: 'fieldUpdate' });
    }
    if (c.controlled) {
        const value = o.checked as boolean;
        const hit = c.late !== null && c.late === value;
        return accept(
            s.state,
            { ...c, options: o, accepted: value, late: null },
            { type: 'syncNative' },
            { type: 'fieldUpdate' },
            { type: 'fieldRefresh' },
            ...(hit ? [{ type: 'fieldCommit' } as SwitchEffect] : []),
        );
    }
    const before = baselineOf(c.options, c.hostDefault);
    const after = baselineOf(o, c.hostDefault);
    const accepted = before !== after && c.accepted === before ? after : c.accepted;
    return accept(s.state, { ...c, options: o, accepted }, { type: 'syncNative' }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
}

function requested(s: S, e: Extract<SwitchEvent, { type: 'REQUESTED' }>): St {
    const c = s.context;
    const p = c.proposal;
    if (!p || e.id !== p.id) return ignore(s, 'stale request result');
    const extra: SwitchEffect[] = p.reason === 'reset' ? [{ type: 'fieldRefresh' }] : [];
    if (c.controlled) {
        const sync = c.accepted === p.value;
        const late = sync || p.reason !== 'input' ? null : p.value;
        return accept('ready', { ...c, proposal: null, late }, { type: 'syncNative' }, ...extra);
    }
    if (e.cancelled) return accept('ready', { ...c, proposal: null }, { type: 'syncNative' }, ...extra);
    return accept(
        'ready',
        { ...c, proposal: null, accepted: p.value },
        { type: 'syncNative' },
        { type: 'notifyChange', value: p.value, reason: p.reason },
        ...extra,
    );
}

function onPhase(s: S, e: Extract<SwitchEvent, { type: 'PHASE' }>): St {
    const c = s.context;
    const d = e.detail;
    // Enter never toggles a native checkbox (A-3), so its whole press is filtered out.
    // Accepted, not ignored: the filter flag is context.
    if (d.pointerType === 'keyboard' && d.phase === 'start' && d.key === 'Enter') return accept(s.state, { ...c, enter: true });
    if (c.enter) {
        if (d.phase === 'change' && d.pressed === false) return accept(s.state, { ...c, enter: false });
        return ignore(s, 'Enter press');
    }
    // A disabled or read-only switch reports no press phases and never shows `pressed` (checkbox parity).
    // A press that was already in progress when it became suppressed ends without a notification.
    if (e.disabled || c.options.readOnly === true) {
        if (d.phase === 'change' && d.pressed === false && c.pressed) return accept(s.state, { ...c, pressed: false });
        return ignore(s, 'disabled or read-only');
    }
    if (d.phase === 'change') return accept(s.state, { ...c, pressed: d.pressed === true }, { type: 'notifyPhase', detail: d });
    return accept(s.state, c, { type: 'notifyPhase', detail: d });
}

const detached = (s: S): St => ignore(s, 'detached');

export const switchMachine = defineMachine<SwitchState, Ctx, SwitchEvent, SwitchEffect>({
    id: 'switch',
    states: ['ready', 'proposing', 'detached'],
    any: {
        START: (s, e) => {
            const controlled = e.options.checked !== undefined;
            const accepted = controlled ? (e.options.checked as boolean) : e.dom;
            return accept(
                s.state,
                { ...s.context, options: e.options, controlled, accepted, hostDefault: e.hostDefault, attr: e.attr, form: e.form },
                { type: 'syncNative' },
            );
        },
        OPTIONS: onOptions,
        FORM_CONFIG: (s, e) => (e.behaviour === s.context.form ? ignore(s, 'unchanged') : accept(s.state, { ...s.context, form: e.behaviour })),
        PHASE: onPhase,
        DESTROY: (s) => accept('detached', s.context, { type: 'release' }),
    },
    on: {
        ready: {
            CLICK: (s, e) =>
                s.context.options.readOnly ? accept(s.state, s.context, { type: 'preventClick', event: e.event }) : ignore(s, 'not read-only'),
            INPUT: (s, e) => {
                const c = s.context;
                if (c.options.readOnly) return accept(s.state, c, { type: 'syncNative' });
                if (e.checked === c.accepted) return ignore(s, 'no change');
                return propose(s, 'input', e.checked, e.event);
            },
            REFRESH: (s, e) => {
                const c = s.context;
                const next = { ...c, attr: e.attr, hostDefault: e.hostDefault ?? c.hostDefault, accepted: c.controlled ? c.accepted : e.dom };
                return accept(s.state, next, { type: 'syncNative' }, { type: 'rebindForm' }, { type: 'rediscover' }, { type: 'fieldRefresh' });
            },
            RESET: (s, e) => {
                const c = s.context;
                if (e.cancelled) return ignore(s, 'reset cancelled');
                if (e.checked === c.accepted) return accept(s.state, c, { type: 'syncNative' }, { type: 'fieldRefresh' });
                if (!c.controlled) {
                    return accept(
                        s.state,
                        { ...c, accepted: e.checked },
                        { type: 'notifyChange', value: e.checked, reason: 'reset' },
                        { type: 'syncNative' },
                        { type: 'fieldRefresh' },
                    );
                }
                return propose(s, 'reset', e.checked, e.event);
            },
        },
        proposing: {
            CLICK: (s) => ignore(s, 'request in flight'),
            INPUT: (s) => ignore(s, 'request in flight'),
            REQUESTED: requested,
            REFRESH: (s, e) => accept(s.state, { ...s.context, attr: e.attr }, { type: 'fieldRefresh' }),
            RESET: (s) => ignore(s, 'request in flight'),
        },
        detached: {
            START: detached,
            OPTIONS: detached,
            CLICK: detached,
            INPUT: detached,
            REQUESTED: detached,
            RESET: detached,
            REFRESH: detached,
            FORM_CONFIG: detached,
            PHASE: detached,
            DESTROY: detached,
        },
    },
});
