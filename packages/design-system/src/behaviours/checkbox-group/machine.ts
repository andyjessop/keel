/**
 * The checkbox-group owner's machine: pure transitions for the `string[]`
 * value channel. It reads no DOM and calls no host code. The adapter in
 * `index.ts` observes native state and reports it back as events.
 *
 *   resting   --INPUT (membership differs)--> proposing   (request)
 *   proposing --REQUESTED-------------------> resting     (sync, notify)
 *   resting   --RESET (controlled)----------> proposing   (request, reason reset)
 *   any       --DESTROY---------------------> detached    (terminal)
 *
 * `proposing` exists only inside one synchronous step; every host call made
 * from the request handler queues behind it, so it is processed before
 * `REQUESTED`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import type { PressDetail } from '../../internal/press';
import type { CheckboxGroupOptions, CheckboxGroupReason, ValidationBehavior } from './types';

export type GroupState = 'resting' | 'proposing' | 'detached';

/** What the adapter read from the DOM. */
export interface Scan {
    /** Item values in tree order. */
    readonly values: readonly string[];
    /** Values of the items whose `checked` property is true. */
    readonly checked: readonly string[];
    /** Values of the items whose `checked` attribute is present. */
    readonly defaults: readonly string[];
    /** The first item that is not `:disabled`, or null. */
    readonly carrier: string | null;
}

export interface Proposal {
    readonly id: number;
    readonly value: readonly string[];
    readonly reason: CheckboxGroupReason;
    readonly item?: string;
    readonly checked?: boolean;
    readonly event?: Event;
}

export interface Ctx {
    readonly options: CheckboxGroupOptions;
    readonly controlled: boolean;
    readonly accepted: readonly string[];
    readonly scan: Scan;
    /** The array of the last controlled input proposal that was not accepted synchronously. */
    readonly late: readonly string[] | null;
    readonly proposal: Proposal | null;
    readonly nextId: number;
    /** Items (by value) with a press in progress. */
    readonly pressed: readonly string[];
    /** Items whose Enter key press is being filtered out. */
    readonly enter: readonly string[];
    readonly attr: ValidationBehavior | undefined;
    readonly form: ValidationBehavior;
}

export type GroupEvent =
    | { type: 'START'; options: CheckboxGroupOptions; scan: Scan; attr: ValidationBehavior | undefined; form: ValidationBehavior }
    | { type: 'OPTIONS'; options: CheckboxGroupOptions; scan: Scan }
    | { type: 'CLICK'; event: Event; item: string }
    | { type: 'INPUT'; item: string; checked: boolean; event: Event }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'RESET'; restored: readonly string[]; cancelled: boolean; event: Event }
    | { type: 'REFRESH'; scan: Scan; attr: ValidationBehavior | undefined }
    | { type: 'FORM_CONFIG'; behaviour: ValidationBehavior }
    | { type: 'PHASE'; item: string; detail: PressDetail; disabled: boolean }
    | { type: 'DESTROY' };

export type GroupEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'syncNative' }
    | { type: 'preventClick'; event: Event }
    | { type: 'notifyChange'; value: readonly string[]; reason: CheckboxGroupReason }
    | { type: 'notifyPhase'; item: string; detail: PressDetail }
    | { type: 'fieldUpdate' }
    | { type: 'fieldRefresh' }
    | { type: 'fieldCommit' }
    | { type: 'rebindForm' }
    | { type: 'release' };

type S = Snapshot<GroupState, Ctx>;
type St = Step<GroupState, Ctx, GroupEffect>;

export function dedupe(values: readonly string[]): string[] {
    return [...new Set(values)];
}

/** Set equality: order never matters (CG-06). */
export function same(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    const set = new Set(a);
    return b.every((value) => set.has(value));
}

function toggled(accepted: readonly string[], item: string, checked: boolean): string[] {
    if (checked) return accepted.includes(item) ? [...accepted] : [...accepted, item];
    return accepted.filter((value) => value !== item);
}

/** `options.defaultValue`, else the items' default-checked values. */
export function baselineOf(options: CheckboxGroupOptions, scan: Scan): string[] {
    return dedupe(options.defaultValue ?? scan.defaults);
}

/** The effective validation behaviour: field option, wrapper attribute, form, native. */
export function effectiveBehaviour(c: Ctx): ValidationBehavior {
    return c.options.validationBehavior ?? c.attr ?? c.form;
}

const NO_SCAN: Scan = { values: [], checked: [], defaults: [], carrier: null };

export function initialContext(options: CheckboxGroupOptions): Ctx {
    return {
        options,
        controlled: options.value !== undefined,
        accepted: dedupe(options.value ?? []),
        scan: NO_SCAN,
        late: null,
        proposal: null,
        nextId: 0,
        pressed: [],
        enter: [],
        attr: undefined,
        form: 'native',
    };
}

function sameScan(a: Scan, b: Scan): boolean {
    const eq = (x: readonly string[], y: readonly string[]): boolean => x.length === y.length && x.every((v, i) => v === y[i]);
    return eq(a.values, b.values) && eq(a.checked, b.checked) && eq(a.defaults, b.defaults) && a.carrier === b.carrier;
}

function propose(s: S, proposal: Omit<Proposal, 'id'>): St {
    const c = s.context;
    const full: Proposal = { ...proposal, id: c.nextId + 1 };
    return accept<GroupState, Ctx, GroupEffect>('proposing', { ...c, proposal: full, nextId: full.id, late: null }, { type: 'request', proposal: full });
}

function onOptions(s: S, e: Extract<GroupEvent, { type: 'OPTIONS' }>): St {
    const c = s.context;
    const o = e.options;
    if ((o.value !== undefined) !== c.controlled) return reject(s, 'control mode cannot change');
    if (o === c.options && sameScan(e.scan, c.scan)) return ignore(s, 'identical options');
    if (s.state === 'proposing') {
        // A host update made inside the request handler: resolved by REQUESTED.
        return accept(s.state, { ...c, options: o, scan: e.scan, accepted: c.controlled ? dedupe(o.value ?? []) : c.accepted }, { type: 'fieldUpdate' });
    }
    if (c.controlled) {
        const value = dedupe(o.value ?? []);
        const hit = c.late !== null && same(c.late, value);
        return accept(
            s.state,
            { ...c, options: o, scan: e.scan, accepted: value, late: null },
            { type: 'syncNative' },
            { type: 'fieldUpdate' },
            { type: 'fieldRefresh' },
            ...(hit ? [{ type: 'fieldCommit' } as GroupEffect] : []),
        );
    }
    const before = baselineOf(c.options, c.scan);
    const after = baselineOf(o, e.scan);
    const accepted = !same(before, after) && same(c.accepted, before) ? after : c.accepted;
    return accept(s.state, { ...c, options: o, scan: e.scan, accepted }, { type: 'syncNative' }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
}

function requested(s: S, e: Extract<GroupEvent, { type: 'REQUESTED' }>): St {
    const c = s.context;
    const p = c.proposal;
    if (!p || e.id !== p.id) return ignore(s, 'stale request result');
    const extra: GroupEffect[] = p.reason === 'reset' ? [{ type: 'fieldRefresh' }] : [];
    if (c.controlled) {
        const sync = same(c.accepted, p.value);
        const late = sync || p.reason !== 'input' ? null : p.value;
        return accept('resting', { ...c, proposal: null, late }, { type: 'syncNative' }, ...extra);
    }
    if (e.cancelled) return accept('resting', { ...c, proposal: null }, { type: 'syncNative' }, ...extra);
    return accept(
        'resting',
        { ...c, proposal: null, accepted: [...p.value] },
        { type: 'syncNative' },
        { type: 'notifyChange', value: p.value, reason: p.reason },
        ...extra,
    );
}

/** Uncontrolled adoption of host-assigned checkedness (CG-07). */
function adopt(c: Ctx, next: Scan): readonly string[] {
    let accepted = [...c.accepted];
    const before = new Set(c.scan.values);
    const checked = new Set(next.checked);
    for (const value of next.values) {
        if (before.has(value)) {
            const now = checked.has(value);
            if (now !== accepted.includes(value)) accepted = toggled(accepted, value, now);
        } else if (checked.has(value) && !accepted.includes(value)) accepted.push(value);
    }
    return accepted;
}

function onPhase(s: S, e: Extract<GroupEvent, { type: 'PHASE' }>): St {
    const c = s.context;
    const d = e.detail;
    const item = e.item;
    const entered = c.enter.includes(item);
    // Enter does not activate a checkbox: its whole press is filtered out.
    if (d.pointerType === 'keyboard' && d.phase === 'start' && d.key === 'Enter') return accept(s.state, { ...c, enter: [...c.enter, item] });
    if (entered) {
        if (d.phase === 'change' && d.pressed === false) return accept(s.state, { ...c, enter: c.enter.filter((v) => v !== item) });
        return ignore(s, 'Enter press');
    }
    if (e.disabled) {
        if (d.phase === 'change' && d.pressed === false && c.pressed.includes(item))
            return accept(s.state, { ...c, pressed: c.pressed.filter((v) => v !== item) });
        return ignore(s, 'disabled');
    }
    if (d.phase === 'change') {
        const rest = c.pressed.filter((v) => v !== item);
        return accept(s.state, { ...c, pressed: d.pressed === true ? [...rest, item] : rest }, { type: 'notifyPhase', item, detail: d });
    }
    return accept(s.state, c, { type: 'notifyPhase', item, detail: d });
}

const detached = (s: S): St => ignore(s, 'detached');

export const groupMachine = defineMachine<GroupState, Ctx, GroupEvent, GroupEffect>({
    id: 'checkbox-group',
    states: ['resting', 'proposing', 'detached'],
    any: {
        START: (s, e) => {
            const controlled = e.options.value !== undefined;
            const accepted = dedupe(controlled ? (e.options.value ?? []) : (e.options.restoredValue ?? e.options.defaultValue ?? e.scan.checked));
            return accept(s.state, { ...s.context, options: e.options, controlled, accepted, scan: e.scan, attr: e.attr, form: e.form }, { type: 'syncNative' });
        },
        OPTIONS: onOptions,
        FORM_CONFIG: (s, e) => (e.behaviour === s.context.form ? ignore(s, 'unchanged') : accept(s.state, { ...s.context, form: e.behaviour })),
        PHASE: onPhase,
        DESTROY: (s) => accept('detached', s.context, { type: 'release' }),
    },
    on: {
        resting: {
            CLICK: (s, e) =>
                s.context.options.readOnly ? accept(s.state, s.context, { type: 'preventClick', event: e.event }) : ignore(s, 'not read-only'),
            INPUT: (s, e) => {
                const c = s.context;
                if (c.options.readOnly || c.options.disabled) return accept(s.state, c, { type: 'syncNative' });
                if (e.checked === c.accepted.includes(e.item)) return ignore(s, 'no change');
                return propose(s, { value: toggled(c.accepted, e.item, e.checked), reason: 'input', item: e.item, checked: e.checked, event: e.event });
            },
            REFRESH: (s, e) => {
                const c = s.context;
                const accepted = c.controlled ? c.accepted : adopt(c, e.scan);
                return accept(s.state, { ...c, attr: e.attr, scan: e.scan, accepted }, { type: 'syncNative' }, { type: 'rebindForm' }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
            },
            RESET: (s, e) => {
                const c = s.context;
                if (e.cancelled) return ignore(s, 'reset cancelled');
                const baseline = dedupe(c.options.defaultValue ?? e.restored);
                if (same(baseline, c.accepted)) return accept(s.state, c, { type: 'syncNative' }, { type: 'fieldRefresh' });
                if (!c.controlled) {
                    return accept(
                        s.state,
                        { ...c, accepted: baseline },
                        { type: 'notifyChange', value: baseline, reason: 'reset' },
                        { type: 'syncNative' },
                        { type: 'fieldRefresh' },
                    );
                }
                return propose(s, { value: baseline, reason: 'reset', event: e.event });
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
