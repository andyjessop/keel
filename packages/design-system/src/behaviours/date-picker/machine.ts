/**
 * The two flat machines of the date picker (contract section 5). Transitions are pure: they
 * return the next snapshot, effects and a disposition. The owner in `index.ts` commits the
 * snapshot and runs the effects; effects report results back as events.
 *
 * O owns the open lifecycle as the native popover reports it. V owns the accepted value and
 * the uncommitted date draft that a time-granular picker keeps between a calendar click and
 * the time that completes it.
 */
import { accept, defineMachine, ignore, type Machine, type Snapshot, type Step } from '../../internal/machine';
import type { DateValue, TimeValue } from '../../internal/date';
import { combine, hasTime, type PickerGranularity } from './model';

/* ------------------------------------------------------------- O: open lifecycle */

export type OState = 'closed' | 'open';
export type OEvent =
    | { type: 'OPEN_REQUEST'; reason: 'trigger' | 'command'; invoker: HTMLElement | null }
    | { type: 'OPEN_OBSERVED' }
    | { type: 'CLOSE_OBSERVED' }
    | { type: 'HIDE_REQUEST' }
    | { type: 'CONFIG'; disabled: boolean };
export type OEffect =
    | { type: 'show'; invoker: HTMLElement | null }
    | { type: 'hide' }
    | { type: 'attach-calendar' }
    | { type: 'detach-calendar' }
    | { type: 'closed' };
export interface OContext {
    readonly disabled: boolean;
}

export const openMachine: Machine<OState, OContext, OEvent, OEffect> = defineMachine<OState, OContext, OEvent, OEffect>({
    id: 'date-picker-open',
    states: ['closed', 'open'],
    any: {
        CONFIG: (s, e) => accept<OState, OContext, OEffect>(s.state, { ...s.context, disabled: e.disabled }),
    },
    on: {
        closed: {
            OPEN_REQUEST: (s, e) => {
                if (s.context.disabled) return ignore(s, 'disabled');
                // The state changes only when the popover reports that it is visible (OPEN_OBSERVED).
                return accept(s.state, s.context, { type: 'show', invoker: e.invoker });
            },
            OPEN_OBSERVED: (s) => accept<OState, OContext, OEffect>('open', s.context, { type: 'attach-calendar' }),
        },
        open: {
            OPEN_REQUEST: (s) => ignore(s, 'already open'),
            OPEN_OBSERVED: (s) => ignore(s, 'already open'),
            HIDE_REQUEST: (s) => accept(s.state, s.context, { type: 'hide' }),
            CLOSE_OBSERVED: (s) => accept<OState, OContext, OEffect>('closed', s.context, { type: 'detach-calendar' }, { type: 'closed' }),
        },
    },
});

/* ------------------------------------------------------------- V: value and draft */

export type VState = 'settled' | 'draft';
export interface VContext {
    /** The accepted value. Controlled pickers take it from the host; uncontrolled pickers commit to it. */
    readonly value: DateValue | null;
    /** A date chosen in the calendar that a time-granular picker has not yet combined with a time. */
    readonly draft: DateValue | null;
    readonly controlled: boolean;
    readonly granularity: PickerGranularity;
}
export type VEvent =
    /** `value` is undefined for an uncontrolled picker, where the host never supplies the accepted value. */
    | { type: 'EXTERNAL'; value: DateValue | null | undefined; granularity: PickerGranularity }
    | { type: 'CHOOSE'; date: DateValue; shouldClose: boolean; placeholder: TimeValue }
    | { type: 'ANSWER'; value: DateValue | null; reason: string; accepted: boolean }
    | { type: 'CLOSED'; placeholder: TimeValue };
/** `ask` is answered by the owner: `answer` must be sent back once the host has decided. */
export type VEffect =
    | { type: 'commit'; value: DateValue | null; reason: string }
    | { type: 'sync' }
    | { type: 'ask'; value: DateValue | null; reason: string }
    | { type: 'hide' };

export const valueMachine: Machine<VState, VContext, VEvent, VEffect> = defineMachine<VState, VContext, VEvent, VEffect>({
    id: 'date-picker-value',
    states: ['settled', 'draft'],
    on: {
        settled: {
            EXTERNAL: (s, e) => external(s, e),
            CHOOSE: (s, e) => choose(s, e),
            ANSWER: (s, e) => answer(s, e),
            CLOSED: (s, e) => closed(s, e),
        },
        draft: {
            EXTERNAL: (s, e) => external(s, e),
            CHOOSE: (s, e) => choose(s, e),
            ANSWER: (s, e) => answer(s, e),
            CLOSED: (s, e) => closed(s, e),
        },
    },
});

/**
 * A host snapshot (`update()`): a controlled picker takes the host's value; a non-null value
 * replaces any draft, as the source derives its selected date from the value (line 114-119).
 */
function external(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'EXTERNAL' }>): Step<VState, VContext, VEffect> {
    const value = e.value === undefined ? s.context.value : e.value;
    const state: VState = value ? 'settled' : s.state;
    const draft = value ? null : s.context.draft;
    return accept<VState, VContext, VEffect>(state, { ...s.context, value, granularity: e.granularity, draft }, { type: 'sync' });
}

/**
 * CHOOSE (useDatePickerState.ts 170-190): with a time-granular picker a date commits with the
 * time already in the value, or the placeholder time, when the popup closes; otherwise the date
 * waits as a draft. A date-only picker asks for the date at once. The popup closes only when
 * `shouldClose` is true, and never because a draft was kept.
 */
function choose(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'CHOOSE' }>): Step<VState, VContext, VEffect> {
    const { granularity, value } = s.context;
    const close: VEffect[] = e.shouldClose ? [{ type: 'hide' }] : [];
    if (!hasTime(granularity)) {
        return accept<VState, VContext, VEffect>('settled', { ...s.context, draft: null }, { type: 'ask', value: e.date, reason: 'select' }, ...close);
    }
    const time = value && 'hour' in value ? (value as unknown as TimeValue) : null;
    if (time || e.shouldClose) {
        const next = combine(e.date, time ?? e.placeholder);
        return accept<VState, VContext, VEffect>('settled', { ...s.context, draft: null }, { type: 'ask', value: next, reason: 'select' }, ...close);
    }
    return accept<VState, VContext, VEffect>('draft', { ...s.context, draft: e.date });
}

/** The host's answer to an ask or a direct request. A refusal leaves the accepted value unchanged. */
function answer(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'ANSWER' }>): Step<VState, VContext, VEffect> {
    if (!e.accepted) return accept<VState, VContext, VEffect>(s.state, s.context);
    if (s.context.controlled) {
        // The host owns the accepted value; the picker waits for its next update().
        return accept<VState, VContext, VEffect>('settled', { ...s.context, draft: null }, { type: 'sync' });
    }
    const changed = (s.context.value?.toString() ?? '') !== (e.value?.toString() ?? '');
    const next = { ...s.context, value: e.value, draft: null };
    return accept<VState, VContext, VEffect>('settled', next, { type: 'sync' }, ...(changed ? [{ type: 'commit', value: e.value, reason: e.reason } as VEffect] : []));
}

/** CLOSED: a draft left with an empty value commits with the placeholder time (source setOpen, lines 212-224). */
function closed(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'CLOSED' }>): Step<VState, VContext, VEffect> {
    if (s.state === 'draft' && s.context.draft && !s.context.value && hasTime(s.context.granularity)) {
        return accept<VState, VContext, VEffect>('settled', { ...s.context, draft: null }, { type: 'ask', value: combine(s.context.draft, e.placeholder), reason: 'close' });
    }
    return ignore(s, 'nothing to commit');
}
