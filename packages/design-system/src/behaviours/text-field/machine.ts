/**
 * The text-field owner's machine: pure transitions for one field's value
 * channel. It reads no DOM and calls no host code. The adapter in `index.ts`
 * observes native state in its listeners and effects and reports it back as
 * events.
 *
 *   resting   --INPUT (value differs)-----------> proposing   (request)
 *   resting   --COMPOSITION_START---------------> composing
 *   composing --COMPOSITION_END (value differs)-> proposing   (request)
 *   composing --COMPOSITION_END (equal)---------> resting
 *   proposing --REQUESTED-----------------------> resting     (sync, notify)
 *   any       --DESTROY-------------------------> detached    (terminal)
 *
 * `proposing` exists only inside one synchronous step; every host call made
 * from the request handler queues behind it, so it is processed before
 * `REQUESTED`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import type { TextFieldOptions, TextFieldReason, ValidationBehavior } from './types';

export type TextFieldState = 'resting' | 'composing' | 'proposing' | 'detached';

export interface Selection {
    readonly start: number;
    readonly end: number;
    readonly direction: 'forward' | 'backward' | 'none';
}

export type SelectionPlan =
    | { readonly kind: 'none' }
    | { readonly kind: 'restore'; readonly selection: Selection | null }
    | { readonly kind: 'suffix'; readonly fromEnd: number };

const NONE: SelectionPlan = { kind: 'none' };

export interface Pre {
    readonly value: string;
    readonly selection: Selection | null;
}

export interface Proposal {
    readonly id: number;
    readonly value: string;
    readonly reason: TextFieldReason;
    readonly inputType?: string;
    readonly event?: Event;
    /** The control's selection after the edit (post-edit caret). */
    readonly selection: Selection | null;
    readonly pre: Pre | null;
    /** The committed string when the proposal was made. */
    readonly previous: string;
}

export interface Late {
    readonly value: string;
    readonly selection: Selection | null;
}

export interface Ctx {
    readonly options: TextFieldOptions;
    readonly controlled: boolean;
    readonly accepted: string;
    readonly hostDefault: string;
    readonly pre: Pre | null;
    readonly proposal: Proposal | null;
    readonly late: Late | null;
    readonly nextId: number;
    readonly deferred: boolean;
    /** The wrapper's `data-ui-validation-behavior`. */
    readonly attr: ValidationBehavior | undefined;
    /** The form's validation behaviour from the per-form context. */
    readonly form: ValidationBehavior;
}

export type TextFieldEvent =
    | { type: 'START'; options: TextFieldOptions; dom: string; hostDefault: string; attr: ValidationBehavior | undefined; form: ValidationBehavior }
    | { type: 'OPTIONS'; options: TextFieldOptions }
    | { type: 'BEFORE_INPUT'; value: string; selection: Selection | null }
    | { type: 'INPUT'; value: string; selection: Selection | null; composing: boolean; inputType: string | undefined; event: Event }
    | { type: 'COMPOSITION_START' }
    | { type: 'COMPOSITION_END'; value: string; selection: Selection | null; event: Event | undefined; forced: boolean }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'REFRESH'; dom: string; attr: ValidationBehavior | undefined }
    | { type: 'RESET'; value: string; cancelled: boolean; event: Event }
    | { type: 'PROPOSE'; value: string; editable: boolean; reason: 'command' | 'clear'; dom: string }
    | { type: 'FORM_CONFIG'; behaviour: ValidationBehavior }
    | { type: 'DESTROY' };

export type TextFieldEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'sync'; plan: SelectionPlan }
    | { type: 'notifyChange'; value: string; reason: TextFieldReason }
    | { type: 'fieldEdited' }
    | { type: 'fieldRefresh' }
    | { type: 'fieldUpdate' }
    | { type: 'rebindForm' }
    | { type: 'release' };

type S = Snapshot<TextFieldState, Ctx>;
type St = Step<TextFieldState, Ctx, TextFieldEffect>;

/** `options.defaultValue` or the host's own default. */
export function baselineOf(options: TextFieldOptions, hostDefault: string): string {
    return options.defaultValue ?? hostDefault;
}

/** The effective validation behaviour: field option, wrapper attribute, form, native. */
export function effectiveBehaviour(c: Ctx): ValidationBehavior {
    return c.options.validationBehavior ?? c.attr ?? c.form;
}

export function initialContext(options: TextFieldOptions): Ctx {
    return {
        options,
        controlled: options.value !== undefined,
        accepted: options.value ?? '',
        hostDefault: '',
        pre: null,
        proposal: null,
        late: null,
        nextId: 0,
        deferred: false,
        attr: undefined,
        form: 'native',
    };
}

const ignored = (s: S, why: string): St => ignore(s, why);

function propose(
    s: S,
    reason: TextFieldReason,
    value: string,
    extra: { inputType?: string; event?: Event; selection?: Selection | null; pre?: Pre | null },
): St {
    const c = s.context;
    const proposal: Proposal = {
        id: c.nextId + 1,
        value,
        reason,
        ...(extra.inputType !== undefined ? { inputType: extra.inputType } : {}),
        ...(extra.event !== undefined ? { event: extra.event } : {}),
        selection: extra.selection ?? null,
        pre: extra.pre ?? null,
        previous: c.accepted,
    };
    return accept<TextFieldState, Ctx, TextFieldEffect>(
        'proposing',
        { ...c, proposal, nextId: proposal.id, late: null, deferred: false },
        { type: 'request', proposal },
    );
}

function onOptions(s: S, e: Extract<TextFieldEvent, { type: 'OPTIONS' }>): St {
    const c = s.context;
    const o = e.options;
    if ((o.value !== undefined) !== c.controlled) return reject(s, 'control mode cannot change');
    if (o === c.options) return ignore(s, 'identical options');
    if (s.state === 'proposing') {
        // A host update made inside the request handler: resolved by REQUESTED.
        return accept(s.state, { ...c, options: o, accepted: c.controlled ? (o.value as string) : c.accepted }, { type: 'fieldUpdate' });
    }
    if (s.state === 'composing') {
        return accept(
            s.state,
            { ...c, options: o, accepted: c.controlled ? (o.value as string) : c.accepted, deferred: c.deferred || c.controlled },
            { type: 'fieldUpdate' },
            { type: 'fieldRefresh' },
        );
    }
    if (c.controlled) {
        const value = o.value as string;
        const hit = c.late !== null && c.late.value === value;
        const plan: SelectionPlan = hit ? { kind: 'restore', selection: (c.late as Late).selection } : NONE;
        return accept(
            s.state,
            { ...c, options: o, accepted: value, late: null },
            { type: 'sync', plan },
            { type: 'fieldUpdate' },
            { type: 'fieldRefresh' },
        );
    }
    const before = baselineOf(c.options, c.hostDefault);
    const after = baselineOf(o, c.hostDefault);
    if (before !== after && c.accepted === before) {
        return accept(s.state, { ...c, options: o, accepted: after }, { type: 'sync', plan: NONE }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
    }
    return accept(s.state, { ...c, options: o }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
}

function requested(s: S, e: Extract<TextFieldEvent, { type: 'REQUESTED' }>): St {
    const c = s.context;
    const p = c.proposal;
    if (!p || e.id !== p.id) return ignore(s, 'stale request result');
    const extra: TextFieldEffect[] = p.reason === 'composition' || p.reason === 'command' || p.reason === 'clear' ? [{ type: 'fieldEdited' }] : [];
    if (c.controlled) {
        if (c.accepted === p.value) {
            return accept('resting', { ...c, proposal: null, late: null }, { type: 'sync', plan: NONE }, ...extra);
        }
        const plan: SelectionPlan =
            c.accepted === p.previous
                ? { kind: 'restore', selection: p.pre?.selection ?? null }
                : p.selection
                  ? { kind: 'suffix', fromEnd: p.value.length - p.selection.end }
                  : NONE;
        const reset: TextFieldEffect[] = p.reason === 'reset' ? [{ type: 'fieldRefresh' }] : [];
        return accept(
            'resting',
            { ...c, proposal: null, late: { value: p.value, selection: p.selection } },
            { type: 'sync', plan },
            ...extra,
            ...reset,
        );
    }
    if (e.cancelled) {
        return accept('resting', { ...c, proposal: null }, { type: 'sync', plan: { kind: 'restore', selection: p.pre?.selection ?? null } });
    }
    return accept(
        'resting',
        { ...c, proposal: null, accepted: p.value },
        { type: 'sync', plan: NONE },
        { type: 'notifyChange', value: p.value, reason: p.reason },
        ...extra,
    );
}

export const textFieldMachine = defineMachine<TextFieldState, Ctx, TextFieldEvent, TextFieldEffect>({
    id: 'text-field',
    states: ['resting', 'composing', 'proposing', 'detached'],
    any: {
        START: (s, e) => {
            const controlled = e.options.value !== undefined;
            const accepted = controlled ? (e.options.value as string) : e.dom;
            return accept(
                s.state,
                { ...s.context, options: e.options, controlled, accepted, hostDefault: e.hostDefault, attr: e.attr, form: e.form },
                ...(controlled && e.dom !== accepted ? [{ type: 'sync', plan: NONE } as TextFieldEffect] : []),
            );
        },
        OPTIONS: onOptions,
        FORM_CONFIG: (s, e) => (e.behaviour === s.context.form ? ignore(s, 'unchanged') : accept(s.state, { ...s.context, form: e.behaviour })),
        DESTROY: (s) => accept('detached', s.context, { type: 'release' }),
    },
    on: {
        resting: {
            BEFORE_INPUT: (s, e) =>
                e.value === s.context.accepted
                    ? accept(s.state, { ...s.context, pre: { value: e.value, selection: e.selection } })
                    : accept(s.state, { ...s.context, pre: null }),
            INPUT: (s, e) => {
                const c = s.context;
                if (e.composing) return accept('composing', { ...c, pre: null });
                if (e.value === c.accepted) return ignored(s, 'no change');
                return propose(s, 'input', e.value, { inputType: e.inputType, event: e.event, selection: e.selection, pre: c.pre });
            },
            COMPOSITION_START: (s) => accept('composing', { ...s.context, pre: null }),
            COMPOSITION_END: (s, e) => {
                if (e.value === s.context.accepted) return ignored(s, 'already resolved');
                return propose(s, 'composition', e.value, { inputType: 'insertCompositionText', ...(e.event ? { event: e.event } : {}), selection: e.selection });
            },
            REFRESH: (s, e) => {
                const c = s.context;
                if (c.controlled) {
                    return accept(s.state, { ...c, attr: e.attr }, { type: 'sync', plan: NONE }, { type: 'rebindForm' }, { type: 'fieldRefresh' });
                }
                return accept(s.state, { ...c, accepted: e.dom, attr: e.attr }, { type: 'rebindForm' }, { type: 'fieldRefresh' });
            },
            RESET: (s, e) => {
                const c = s.context;
                if (e.cancelled) return ignored(s, 'reset cancelled');
                if (e.value === c.accepted) return accept(s.state, c, { type: 'fieldRefresh' });
                if (!c.controlled) {
                    return accept(s.state, { ...c, accepted: e.value }, { type: 'notifyChange', value: e.value, reason: 'reset' }, { type: 'fieldRefresh' });
                }
                return propose(s, 'reset', e.value, { event: e.event });
            },
            PROPOSE: (s, e) => {
                if (!e.editable) return ignored(s, 'not editable');
                // A native form reset changes an uncontrolled control at once, but this field observes it a task later.
                // Until then the accepted value lags the control, so adopt the control's value before comparing or asking.
                const adopt = !s.context.controlled && e.dom !== s.context.accepted;
                const base: S = adopt ? { state: s.state, context: { ...s.context, accepted: e.dom } } : s;
                if (e.value === base.context.accepted) {
                    return adopt ? accept(s.state, base.context, { type: 'fieldRefresh' }) : ignored(s, 'no change');
                }
                const step = propose(base, e.reason, e.value, {});
                return adopt ? { ...step, effects: [{ type: 'fieldRefresh' }, ...step.effects] } : step;
            },
        },
        composing: {
            BEFORE_INPUT: (s) => ignored(s, 'composing'),
            INPUT: (s) => ignored(s, 'composing'),
            COMPOSITION_START: (s) => ignored(s, 'already composing'),
            COMPOSITION_END: (s, e) => {
                const c = s.context;
                if (e.value === c.accepted) {
                    return accept('resting', { ...c, deferred: false }, ...(c.deferred ? [{ type: 'sync', plan: NONE } as TextFieldEffect] : []));
                }
                return propose(s, 'composition', e.value, { inputType: 'insertCompositionText', ...(e.event ? { event: e.event } : {}), selection: e.selection });
            },
            REFRESH: (s, e) => accept(s.state, { ...s.context, attr: e.attr }, { type: 'fieldRefresh' }),
            RESET: (s) => ignored(s, 'composing'),
            PROPOSE: (s) => ignored(s, 'composing'),
        },
        proposing: {
            BEFORE_INPUT: (s) => ignored(s, 'request in flight'),
            INPUT: (s) => ignored(s, 'request in flight'),
            COMPOSITION_START: (s) => ignored(s, 'request in flight'),
            COMPOSITION_END: (s) => ignored(s, 'request in flight'),
            REQUESTED: requested,
            REFRESH: (s, e) => accept(s.state, { ...s.context, attr: e.attr }, { type: 'fieldRefresh' }),
            RESET: (s) => ignored(s, 'request in flight'),
            PROPOSE: (s) => ignored(s, 'request in flight'),
        },
        detached: {
            START: (s) => ignored(s, 'detached'),
            OPTIONS: (s) => ignored(s, 'detached'),
            FORM_CONFIG: (s) => ignored(s, 'detached'),
            BEFORE_INPUT: (s) => ignored(s, 'detached'),
            INPUT: (s) => ignored(s, 'detached'),
            COMPOSITION_START: (s) => ignored(s, 'detached'),
            COMPOSITION_END: (s) => ignored(s, 'detached'),
            REQUESTED: (s) => ignored(s, 'detached'),
            REFRESH: (s) => ignored(s, 'detached'),
            RESET: (s) => ignored(s, 'detached'),
            PROPOSE: (s) => ignored(s, 'detached'),
            DESTROY: (s) => ignored(s, 'detached'),
        },
    },
});
