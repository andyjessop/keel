/**
 * Public types of the range-calendar family (contract section 3.1).
 * No top-level reference to `window`, `document` or `HTMLElement`.
 */
import type { Controller } from '../../internal/controller';
import type { CalendarDate, DateValue } from '../../internal/date';
import type {
    CalendarOptions,
    DateInput,
    FocusReason,
    FocusRequest,
    SelectReason,
    ViewChange,
} from '../calendar';

export type { DateValue };
export type CommitBehavior = 'clear' | 'reset' | 'select';
export type RangeReason = SelectReason | 'outside-release' | 'blur';
export type { FocusReason, FocusRequest, ViewChange };

/** A range as the host supplies it: both ends are required; either order is valid input. */
export interface RangeInput {
    start: DateInput;
    end: DateInput;
}
/** An accepted range: each end in its own calendar, ordered by the caller of the request. */
export interface RangeValue {
    readonly start: DateValue;
    readonly end: DateValue;
}

export interface RangeValueRequest {
    value: RangeValue | null;
    iso: { start: string; end: string } | null;
    reason: RangeReason;
    originalEvent?: Event;
}
export interface RangeValueChange {
    value: RangeValue | null;
    iso: { start: string; end: string } | null;
    reason: RangeReason;
}

/** Everything of the calendar's options except selection, plus the range options. */
export type RangeCalendarOptions = Omit<
    CalendarOptions,
    | 'selectionMode'
    | 'value'
    | 'defaultValue'
    | 'externalSelection'
    | 'overlay'
    | 'onFocusChange'
    | 'onValueRequest'
    | 'onValueChange'
    | 'isDateUnavailable'
> & {
    value?: RangeInput | null;
    defaultValue?: RangeInput | null;
    commitBehavior?: CommitBehavior;
    allowsNonContiguousRanges?: boolean;
    isDateUnavailable?: (date: CalendarDate, anchorDate: CalendarDate | null) => boolean;
    onValueRequest?: (request: RangeValueRequest) => boolean | undefined;
    onValueChange?: (change: RangeValueChange) => void;
};

export interface RangeCalendarHandle extends Controller<RangeCalendarOptions> {
    refresh: (argument?: { viewRevision?: number }) => void;
    view: () => ViewChange | null;
    readonly value: RangeValue | null;
    readonly focusedValue: CalendarDate;
    readonly anchorValue: CalendarDate | null;
    readonly highlightedRange: { start: CalendarDate; end: CalendarDate } | null;
    focus: () => void;
}
