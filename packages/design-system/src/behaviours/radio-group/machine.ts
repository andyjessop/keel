/**
 * The radio-group owner's machine: pure transitions for the single string-or-null
 * value. It reads no DOM and calls no host code. The adapter in `index.ts` reads
 * native state and reports it back as events.
 *
 *   resting   --INPUT (value differs)-----> proposing   (request)
 *   proposing --REQUESTED-----------------> resting     (sync, notify)
 *   resting   --RESET (controlled)--------> proposing   (request, reason reset)
 *   resting   --ARROW (taken over)--------> resting     (focus, then click: a native input)
 *   any       --DESTROY-----------------> detached    (terminal)
 *
 * `proposing` exists only inside one synchronous step; every host call made from the
 * request handler queues behind it, so it is processed before `REQUESTED`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import type { PressDetail } from '../../internal/press';
import { type ArrowKey, decideArrow } from './keys';
import type { RadioGroupOptions, RadioGroupReason, RadioGroupOrientation, ValidationBehavior } from './types';

export type GroupState = 'resting' | 'proposing' | 'detached';

/** What the adapter read from the DOM. */
export interface Scan {
    /** Item values in tree order. */
    readonly values: readonly string[];
    /** Whether each item (by index) is enabled (not `:disabled`). */
    readonly enabled: readonly boolean[];
    /** The value of the item whose `checked` property is true, or null. */
    readonly checked: string | null;
    /** The value of the item carrying the `checked` attribute, or null (the reset baseline). */
    readonly defaults: string | null;
    /** The first enabled item's value (the validity carrier), or null. */
    readonly carrier: string | null;
}

export interface Proposal {
    readonly id: number;
    readonly value: string | null;
    readonly reason: RadioGroupReason;
    readonly event?: Event;
}

export interface Ctx {
    readonly options: RadioGroupOptions;
    readonly controlled: boolean;
    readonly accepted: string | null;
    readonly scan: Scan;
    /** The value of the last controlled input proposal that was not accepted synchronously, or null. */
    readonly late: { readonly value: string | null } | null;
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
    | { type: 'START'; options: RadioGroupOptions; scan: Scan; attr: ValidationBehavior | undefined; form: ValidationBehavior }
    | { type: 'OPTIONS'; options: RadioGroupOptions; scan: Scan }
    | { type: 'CLICK'; event: Event; item: string }
    | { type: 'INPUT'; item: string; checked: boolean; event: Event }
    | { type: 'ARROW'; key: ArrowKey; from: string; rtl: boolean; event: Event }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'RESET'; defaults: string | null; cancelled: boolean; event: Event }
    | { type: 'REFRESH'; scan: Scan; attr: ValidationBehavior | undefined }
    | { type: 'FORM_CONFIG'; behaviour: ValidationBehavior }
    | { type: 'PHASE'; item: string; detail: PressDetail; disabled: boolean }
    | { type: 'DESTROY' };

export type GroupEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'syncNative' }
    | { type: 'preventClick'; event: Event }
    | { type: 'preventKey'; event: Event }
    | { type: 'focusItem'; value: string }
    | { type: 'clickItem'; value: string }
    | { type: 'notifyChange'; value: string | null; reason: RadioGroupReason }
    | { type: 'notifyPhase'; item: string; detail: PressDetail }
    | { type: 'fieldUpdate' }
    | { type: 'fieldRefresh' }
    | { type: 'fieldCommit' }
    | { type: 'rebindForm' }
    | { type: 'release' };

type S = Snapshot<GroupState, Ctx>;
type St = Step<GroupState, Ctx, GroupEffect>;

/** `options.defaultValue` when given, else the value of the item carrying the `checked` attribute. */
export function baselineOf(options: RadioGroupOptions, scan: Scan): string | null {
    return options.defaultValue !== undefined ? options.defaultValue : scan.defaults;
}

/** The effective validation behaviour: field option, wrapper attribute, form, native. */
export function effectiveBehaviour(c: Ctx): ValidationBehavior {
    return c.options.validationBehavior ?? c.attr ?? c.form;
}

/** The orientation the controller acts on: the option, default vertical. */
export function orientationOf(options: RadioGroupOptions): RadioGroupOrientation {
    return options.orientation ?? 'vertical';
}

const NO_SCAN: Scan = { values: [], enabled: [], checked: null, defaults: null, carrier: null };

export function initialContext(options: RadioGroupOptions): Ctx {
    const controlled = options.value !== undefined;
    return {
        options,
        controlled,
        accepted: null,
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

/** The accepted value a START or an uncontrolled reattach begins from. */
export function startValue(options: RadioGroupOptions, scan: Scan): string | null {
    if (options.value !== undefined) return options.value;
    if (options.restoredValue !== undefined) return options.restoredValue;
    if (options.defaultValue !== undefined) return options.defaultValue;
    return scan.checked;
}

function sameScan(a: Scan, b: Scan): boolean {
    const eq = (x: readonly unknown[], y: readonly unknown[]): boolean => x.length === y.length && x.every((v, i) => v === y[i]);
    return (
        eq(a.values, b.values) &&
        eq(a.enabled, b.enabled) &&
        a.checked === b.checked &&
        a.defaults === b.defaults &&
        a.carrier === b.carrier
    );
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
        return accept(s.state, { ...c, options: o, scan: e.scan, accepted: c.controlled ? (o.value ?? null) : c.accepted }, { type: 'fieldUpdate' });
    }
    if (c.controlled) {
        const value = o.value ?? null;
        const hit = c.late !== null && c.late.value === value;
        return accept<GroupState, Ctx, GroupEffect>(
            s.state,
            { ...c, options: o, scan: e.scan, accepted: value, late: null },
            { type: 'syncNative' },
            { type: 'fieldUpdate' },
            hit ? { type: 'fieldCommit' } : { type: 'fieldRefresh' },
        );
    }
    const before = baselineOf(c.options, c.scan);
    const after = baselineOf(o, e.scan);
    const accepted = before !== after && c.accepted === before ? after : c.accepted;
    return accept(s.state, { ...c, options: o, scan: e.scan, accepted }, { type: 'syncNative' }, { type: 'fieldUpdate' }, { type: 'fieldRefresh' });
}

function requested(s: S, e: Extract<GroupEvent, { type: 'REQUESTED' }>): St {
    const c = s.context;
    const p = c.proposal;
    if (!p || e.id !== p.id) return ignore(s, 'stale request result');
    const extra: GroupEffect[] = p.reason === 'reset' ? [{ type: 'fieldRefresh' }] : [];
    if (c.controlled) {
        const sync = c.accepted === p.value;
        const late = sync || p.reason !== 'input' ? null : { value: p.value };
        return accept('resting', { ...c, proposal: null, late }, { type: 'syncNative' }, ...extra);
    }
    if (e.cancelled) return accept('resting', { ...c, proposal: null }, { type: 'syncNative' }, ...extra);
    return accept(
        'resting',
        { ...c, proposal: null, accepted: p.value },
        { type: 'syncNative' },
        { type: 'notifyChange', value: p.value, reason: p.reason },
        ...extra,
    );
}

/**
 * Uncontrolled adoption of host-assigned checkedness (contract 6.1, REFRESH).
 * A newly checked item becomes the value. When the checked item disappears or is
 * removed, the value is kept (a removed item is host data). A host that unchecks the
 * item by script (the item is still there and nothing is checked) makes the value null.
 */
function adopt(c: Ctx, next: Scan): string | null {
    if (next.checked === c.scan.checked) return c.accepted;
    if (next.checked !== null) return next.checked;
    if (c.scan.checked !== null && next.values.includes(c.scan.checked)) return null;
    return c.accepted;
}

function onPhase(s: S, e: Extract<GroupEvent, { type: 'PHASE' }>): St {
    const c = s.context;
    const d = e.detail;
    const item = e.item;
    const entered = c.enter.includes(item);
    // Enter does not activate a radio: its whole press is filtered out.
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
    id: 'radio-group',
    states: ['resting', 'proposing', 'detached'],
    any: {
        START: (s, e) => {
            const controlled = e.options.value !== undefined;
            const accepted = controlled ? (e.options.value ?? null) : startValue(e.options, e.scan);
            return accept(s.state, { ...s.context, options: e.options, controlled, accepted, scan: e.scan, attr: e.attr, form: e.form }, { type: 'syncNative' });
        },
        OPTIONS: onOptions,
        FORM_CONFIG: (s, e) => (e.behaviour === s.context.form ? ignore(s, 'unchanged') : accept(s.state, { ...s.context, form: e.behaviour })),
        PHASE: onPhase,
        DESTROY: (s) => accept('detached', s.context, { type: 'release' }),
    },
    on: {
        resting: {
            CLICK: (s, e) => {
                const o = s.context.options;
                return o.readOnly || o.disabled
                    ? accept(s.state, s.context, { type: 'preventClick', event: e.event })
                    : ignore(s, 'selection is handled by input');
            },
            INPUT: (s, e) => {
                const c = s.context;
                if (c.options.readOnly || c.options.disabled) return accept(s.state, c, { type: 'syncNative' });
                if (e.checked === false || e.item === c.accepted) return ignore(s, 'no change');
                return propose(s, { value: e.item, reason: 'input', event: e.event });
            },
            ARROW: (s, e) => {
                const c = s.context;
                if (c.options.disabled) return ignore(s, 'disabled group');
                const decision = decideArrow({
                    values: c.scan.values,
                    enabled: c.scan.enabled,
                    from: e.from,
                    key: e.key,
                    rtl: e.rtl,
                    orientation: orientationOf(c.options),
                });
                if (c.options.readOnly) {
                    // Read-only: focus only. The key is always prevented so the browser cannot check a radio.
                    if (decision.target === null) return accept(s.state, c, { type: 'preventKey', event: e.event });
                    return accept(s.state, c, { type: 'preventKey', event: e.event }, { type: 'focusItem', value: decision.target });
                }
                if (!decision.takeover) return ignore(s, 'native arrow movement');
                if (decision.target === null) return accept(s.state, c, { type: 'preventKey', event: e.event });
                // Taken over: focus then click, so the browser still produces input and change, and the ordinary request path runs.
                return accept(
                    s.state,
                    c,
                    { type: 'preventKey', event: e.event },
                    { type: 'focusItem', value: decision.target },
                    { type: 'clickItem', value: decision.target },
                );
            },
            REFRESH: (s, e) => {
                const c = s.context;
                const accepted = c.controlled ? c.accepted : adopt(c, e.scan);
                return accept(
                    s.state,
                    { ...c, attr: e.attr, scan: e.scan, accepted },
                    { type: 'syncNative' },
                    { type: 'rebindForm' },
                    { type: 'fieldUpdate' },
                    { type: 'fieldRefresh' },
                );
            },
            RESET: (s, e) => {
                const c = s.context;
                if (e.cancelled) return ignore(s, 'reset cancelled');
                // The source's setSelectedValue is a no-op while read-only or disabled.
                if (c.options.readOnly || c.options.disabled) return accept(s.state, c, { type: 'syncNative' });
                const baseline = c.options.defaultValue !== undefined ? c.options.defaultValue : e.defaults;
                if (baseline === c.accepted) return accept(s.state, c, { type: 'syncNative' }, { type: 'fieldRefresh' });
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
            ARROW: (s) => ignore(s, 'request in flight'),
            REQUESTED: requested,
            REFRESH: (s, e) => accept(s.state, { ...s.context, attr: e.attr }, { type: 'fieldRefresh' }),
            RESET: (s) => ignore(s, 'request in flight'),
        },
        detached: {
            START: detached,
            OPTIONS: detached,
            CLICK: detached,
            INPUT: detached,
            ARROW: detached,
            REQUESTED: detached,
            RESET: detached,
            REFRESH: detached,
            FORM_CONFIG: detached,
            PHASE: detached,
            DESTROY: detached,
        },
    },
});
