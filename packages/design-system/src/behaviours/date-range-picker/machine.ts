/**
 * The two flat machines of the date range picker (contract section 5). Transitions are pure: they return the
 * next snapshot, the effects to run and a disposition. The owners in `index.ts` commit the snapshot and run
 * the effects; effects report results back as events.
 *
 * O owns the open lifecycle as the native popover reports it. V owns the accepted range, the endpoint drafts
 * that are shown while no complete range is accepted, and the calendar range that waits for its times.
 */
import { accept, defineMachine, ignore, type Machine, type Snapshot, type Step } from '../../internal/machine';
import type { DateValue } from '../../internal/date';
import { hasTime, type PickerGranularity } from '../date-picker/model';
import { commitRange, EMPTY_ENDPOINTS, type Endpoints, isComplete, type RangeValue, sameRange, timesFor } from './model';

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
    id: 'date-range-picker-open',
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

/* ------------------------------------------------------------- V: range value, drafts and calendar draft */

/** `settled`: no calendar range is waiting for its times. `draft`: a calendar range is waiting (source dateRange state). */
export type VState = 'settled' | 'draft';

/** A reason for a value request: a field reason, a calendar reason, or the close of a draft. */
export type RangeReasonAny = string;

export interface VContext {
    /** The accepted range: complete, or null. Controlled pickers take it from the host. */
    readonly value: RangeValue | null;
    /** The endpoints shown while `value` is null: each field's committed end (source placeholderValue, line 118). */
    readonly ends: Endpoints;
    /** A complete calendar range waiting for times (source dateRange, lines 173-196); time granularity only. */
    readonly picking: RangeValue | null;
    readonly controlled: boolean;
    readonly granularity: PickerGranularity;
}

export type VEvent =
    /** `value` is undefined for an uncontrolled picker, which never takes the host's value. */
    | { type: 'EXTERNAL'; value: RangeValue | null | undefined; granularity: PickerGranularity }
    /** One field asks for a new endpoint (a committed date, or null for a clear). */
    | { type: 'ENDPOINT'; part: 'start' | 'end'; value: DateValue | null; reason: RangeReasonAny; originalEvent?: Event }
    /** The calendar completed a range (value) or cleared it (null). */
    | { type: 'CALENDAR'; value: RangeValue | null; reason: RangeReasonAny; shouldClose: boolean; placeholder: DateValue | null; originalEvent?: Event }
    /** The host's answer to an ask. A refusal leaves everything unchanged. */
    | { type: 'ANSWER'; accepted: boolean; value: RangeValue | null; ends: Endpoints; reason: RangeReasonAny }
    | { type: 'CLOSED'; placeholder: DateValue | null };

/** `ask` is answered by the owner with an ANSWER event once the host has decided. */
export type VEffect =
    | { type: 'commit'; value: RangeValue | null; reason: RangeReasonAny }
    | { type: 'sync' }
    | { type: 'ask'; value: RangeValue | null; ends: Endpoints; reason: RangeReasonAny; originalEvent?: Event }
    | { type: 'hide' };

export const valueMachine: Machine<VState, VContext, VEvent, VEffect> = defineMachine<VState, VContext, VEvent, VEffect>({
    id: 'date-range-picker-value',
    states: ['settled', 'draft'],
    on: {
        settled: {
            EXTERNAL: (s, e) => external(s, e),
            ENDPOINT: (s, e) => endpoint(s, e),
            CALENDAR: (s, e) => calendar(s, e),
            ANSWER: (s, e) => answer(s, e),
            CLOSED: (s, e) => closed(s, e),
        },
        draft: {
            EXTERNAL: (s, e) => external(s, e),
            ENDPOINT: (s, e) => endpoint(s, e),
            CALENDAR: (s, e) => calendar(s, e),
            ANSWER: (s, e) => answer(s, e),
            CLOSED: (s, e) => closed(s, e),
        },
    },
});

const NONE: Endpoints = EMPTY_ENDPOINTS;

/** A host snapshot (`update()`). A complete value replaces the drafts; a null value keeps a partial draft. */
function external(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'EXTERNAL' }>): Step<VState, VContext, VEffect> {
    const value = e.value === undefined ? s.context.value : e.value;
    const state: VState = value ? 'settled' : s.state;
    const ends = value ? NONE : s.context.ends;
    const picking = value ? null : s.context.picking;
    return accept<VState, VContext, VEffect>(state, { ...s.context, value, ends, picking, granularity: e.granularity }, { type: 'sync' });
}

/**
 * ENDPOINT (useDateRangePickerState.ts setDate/setDateTime, 264-284). The candidate is the endpoint the field
 * proposed together with the other endpoint as it stands. A complete candidate is asked for. An incomplete
 * candidate is asked for only when it clears an accepted range (source setValue, lines 130-138, reports null);
 * otherwise it is kept as a draft with no request, because the accepted value does not change.
 */
function endpoint(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'ENDPOINT' }>): Step<VState, VContext, VEffect> {
    const base: Endpoints = s.context.value ?? s.context.ends;
    const candidate: Endpoints = { start: e.part === 'start' ? e.value : base.start, end: e.part === 'end' ? e.value : base.end };
    if (isComplete(candidate)) {
        if (sameRange(candidate, s.context.value)) return ignore(s, 'unchanged');
        return accept<VState, VContext, VEffect>('settled', { ...s.context, picking: null }, { type: 'ask', value: candidate, ends: NONE, reason: e.reason, originalEvent: e.originalEvent });
    }
    if (s.context.value && e.value === null) {
        return accept<VState, VContext, VEffect>('settled', s.context, { type: 'ask', value: null, ends: candidate, reason: e.reason, originalEvent: e.originalEvent });
    }
    return accept<VState, VContext, VEffect>('settled', { ...s.context, ends: candidate }, { type: 'sync' });
}

/**
 * CALENDAR (useDateRangePickerState.ts setDateRange, 173-196). Without time, a complete range is asked for at once.
 * With time, it commits with its times when the popup closes or the accepted range already has times; otherwise
 * it waits as a calendar draft. A null range is a clear. The popup closes only when `shouldClose` is true.
 */
function calendar(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'CALENDAR' }>): Step<VState, VContext, VEffect> {
    const { granularity, value } = s.context;
    const close: VEffect[] = e.shouldClose ? [{ type: 'hide' }] : [];
    if (e.value === null) {
        if (!value && !s.context.ends.start && !s.context.ends.end) return ignore(s, 'nothing to clear');
        return accept<VState, VContext, VEffect>('settled', { ...s.context, picking: null }, { type: 'ask', value: null, ends: NONE, reason: e.reason, originalEvent: e.originalEvent }, ...close);
    }
    if (!hasTime(granularity)) {
        return accept<VState, VContext, VEffect>('settled', { ...s.context, picking: null }, { type: 'ask', value: e.value, ends: NONE, reason: e.reason, originalEvent: e.originalEvent }, ...close);
    }
    const withTime = value !== null && 'hour' in value.start;
    if (e.shouldClose || withTime) {
        const next = commitRange(e.value, timesFor(value, e.placeholder));
        return accept<VState, VContext, VEffect>('settled', { ...s.context, picking: null }, { type: 'ask', value: next, ends: NONE, reason: e.reason, originalEvent: e.originalEvent }, ...close);
    }
    return accept<VState, VContext, VEffect>('draft', { ...s.context, picking: e.value }, { type: 'sync' });
}

/**
 * The host's answer to an ask (uncontrolled: the value is committed; controlled: the host's next update supplies
 * it). A complete value clears the drafts; a null value keeps the candidate endpoints as the drafts.
 */
function answer(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'ANSWER' }>): Step<VState, VContext, VEffect> {
    if (!e.accepted) return accept<VState, VContext, VEffect>(s.state, s.context);
    const ends = e.value ? NONE : e.ends;
    if (s.context.controlled) {
        return accept<VState, VContext, VEffect>('settled', { ...s.context, ends, picking: null }, { type: 'sync' });
    }
    const changed = !sameRange(s.context.value, e.value);
    const next: VContext = { ...s.context, value: e.value, ends, picking: null };
    return accept<VState, VContext, VEffect>('settled', next, { type: 'sync' }, ...(changed ? [{ type: 'commit', value: e.value, reason: e.reason } as VEffect] : []));
}

/** CLOSED: a calendar range left without an accepted range commits with the placeholder times (source setOpen, 289-299). */
function closed(s: Snapshot<VState, VContext>, e: Extract<VEvent, { type: 'CLOSED' }>): Step<VState, VContext, VEffect> {
    if (s.state === 'draft' && s.context.picking && !s.context.value && hasTime(s.context.granularity)) {
        const next = commitRange(s.context.picking, timesFor(null, e.placeholder));
        return accept<VState, VContext, VEffect>('settled', { ...s.context, picking: null }, { type: 'ask', value: next, ends: NONE, reason: 'close' });
    }
    return ignore(s, 'nothing to commit');
}

