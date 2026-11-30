/**
 * Public types of the calendar family (contract sections 2.3 and 3.1).
 * No top-level reference to `window`, `document` or `HTMLElement`.
 */
import type { Calendar as ICalendar, CalendarDate, CalendarIdentifier, DateDuration, DateValue } from '../../internal/date';
import type { Controller } from '../../internal/controller';

export type { DateValue };
export type DateInput = DateValue | string;
export type CalendarSelectionMode = 'single' | 'multiple';
export type PageBehavior = 'single' | 'visible';
export type DayOfWeekName = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export type WeekdayStyle = 'narrow' | 'short' | 'long';
export type SelectionAlignment = 'start' | 'center' | 'end';
export type MonthPickerFormat = 'narrow' | 'short' | 'long' | 'numeric' | '2-digit';

/** `CalendarHeadingFormatOptions`. */
export interface HeadingFormat {
    day?: 'numeric' | '2-digit';
    month?: 'numeric' | '2-digit' | 'long' | 'short' | 'narrow';
    year?: 'numeric' | '2-digit';
    era?: 'long' | 'short' | 'narrow';
}
export interface YearPickerFormat {
    year?: 'numeric' | '2-digit';
    era?: 'long' | 'short' | 'narrow';
}

export type FocusReason = 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual' | 'focus' | 'page' | 'picker';
export type SelectReason = 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual';
export type ViewReason = 'attach' | 'options' | 'refresh' | 'navigate' | 'page' | 'picker';

export interface ValueRequest {
    value: DateValue | readonly DateValue[] | null;
    iso: string | readonly string[];
    date: DateValue;
    reason: SelectReason;
    originalEvent?: Event;
}
export interface ValueChange {
    value: DateValue | readonly DateValue[] | null;
    iso: string | readonly string[];
    reason: SelectReason;
}
export interface FocusRequest {
    value: CalendarDate;
    iso: string;
    reason: FocusReason;
    originalEvent?: Event;
}

export interface CalendarCellView {
    readonly key: string;
    readonly date: string;
    readonly day: number;
    readonly text: string;
    readonly label: string;
    readonly outsideMonth: boolean;
    readonly outsideVisibleRange: boolean;
    readonly disabled: boolean;
    readonly unavailable: boolean;
    readonly selected: boolean;
    readonly invalid: boolean;
    readonly today: boolean;
    readonly focused: boolean;
    /** Range position; present only with an overlay, and only on selected cells inside `overlay.highlight`. */
    readonly range?: 'start' | 'middle' | 'end' | 'single';
    /** The localised range prompt; present only on the focused cell with an overlay prompt. */
    readonly prompt?: string;
}
export interface CalendarWeekView {
    readonly key: string;
    readonly cells: readonly (CalendarCellView | null)[];
}
export interface CalendarWeekdayView {
    readonly key: string;
    readonly text: string;
    readonly long: string;
}
export interface CalendarGridView {
    readonly key: string;
    readonly index: number;
    readonly start: string;
    readonly end: string;
    readonly heading: string;
    readonly weekdays: readonly CalendarWeekdayView[];
    readonly weeks: readonly CalendarWeekView[];
}
export interface CalendarPickerView {
    readonly label: string;
    readonly value: string;
    readonly items: readonly { readonly id: string; readonly date: string; readonly text: string }[];
}
export interface CalendarView {
    readonly locale: string;
    readonly calendar: string;
    readonly timeZone: string;
    readonly direction: 'ltr' | 'rtl';
    readonly visibleStart: string;
    readonly visibleEnd: string;
    readonly title: string;
    readonly rangeDescription: string;
    readonly previous: { readonly available: boolean; readonly label: string };
    readonly next: { readonly available: boolean; readonly label: string };
    readonly grids: readonly CalendarGridView[];
    readonly monthPicker: CalendarPickerView;
    readonly yearPicker: CalendarPickerView;
    readonly focused: string;
    readonly focusedCell: string | null;
    /** Selection metadata; present only with an overlay. Never part of the structural signature. */
    readonly selection?: {
        readonly anchor: string | null;
        readonly highlight: CalendarRange | null;
        readonly committed: CalendarRange | null;
    };
}

/** An inclusive ISO range, start <= end, Gregorian. */
export interface CalendarRange {
    readonly start: string;
    readonly end: string;
}

/** Externally supplied selection state (contract range-calendar section 12.1). */
export interface CalendarOverlay {
    /** The dates painted as selected: the committed range while resting, or the anchor-to-focus preview while choosing. */
    readonly highlight: CalendarRange | null;
    /** The accepted range: endpoint label prefix, selection description and the `empty` token. */
    readonly committed: CalendarRange | null;
    /** The anchor while choosing; suppresses the endpoint label prefix and the selection description. */
    readonly anchor: string | null;
    /** Contributes to the effective invalid flag. */
    readonly invalid: boolean;
    /** Cells inside it are invalid, and stay selected when not disabled. */
    readonly invalidRange: CalendarRange | null;
    /** Narrowing of the effective bounds (the tighter of these and minValue / maxValue). */
    readonly min: string | null;
    readonly max: string | null;
    /** Replaces options.isDateUnavailable while the overlay is set. */
    readonly isDateUnavailable: ((date: CalendarDate) => boolean) | null;
    /** The prompt kind written as `aria-description` on the focused selectable date. */
    readonly prompt: 'start' | 'finish' | null;
}

export interface FocusChange {
    value: CalendarDate;
    iso: string;
    reason: FocusReason | 'options' | 'refresh';
    visibleStart: string;
}
export interface ViewChange {
    view: CalendarView;
    revision: number;
    reason: ViewReason;
}

export interface CalendarOptions {
    selectionMode?: CalendarSelectionMode;
    value?: DateInput | null | readonly DateInput[];
    defaultValue?: DateInput | null | readonly DateInput[];
    focusedValue?: DateInput;
    defaultFocusedValue?: DateInput | null;
    minValue?: DateInput | null;
    maxValue?: DateInput | null;
    isDateUnavailable?: (date: CalendarDate) => boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
    autoFocus?: boolean;
    visibleDuration?: DateDuration;
    pageBehavior?: PageBehavior;
    selectionAlignment?: SelectionAlignment;
    firstDayOfWeek?: DayOfWeekName;
    weeksInMonth?: number;
    weekdayStyle?: WeekdayStyle;
    createCalendar?: (identifier: CalendarIdentifier) => ICalendar;
    locale?: string;
    timeZone?: string;
    headingFormat?: HeadingFormat;
    monthPickerFormat?: MonthPickerFormat;
    yearPickerFormat?: YearPickerFormat;
    visibleYears?: number;
    generateParts?: boolean;
    /** Direct attachment only. The caller owns selection: no value request, `value`/`defaultValue` must be undefined. */
    externalSelection?: boolean;
    overlay?: CalendarOverlay | null;
    onFocusChange?: (change: FocusChange) => void;
    onValueRequest?: (request: ValueRequest) => boolean | undefined | undefined;
    onValueChange?: (change: ValueChange) => void;
    onFocusRequest?: (request: FocusRequest) => boolean | undefined;
    onViewChange?: (change: ViewChange) => void;
}

export interface CalendarHandle extends Controller<CalendarOptions> {
    refresh: (argument?: { viewRevision?: number }) => void;
    view: () => ViewChange | null;
    readonly value: DateValue | readonly DateValue[] | null;
    readonly focusedValue: CalendarDate;
    focus: () => void;
    /** Replace the overlay without bumping the epoch and without any request. */
    setOverlay: (overlay: CalendarOverlay | null) => void;
    /** Ask for focus to move to a date through the ordinary request protocol. */
    moveFocus: (iso: string, reason: 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual', originalEvent?: Event) => void;
}
