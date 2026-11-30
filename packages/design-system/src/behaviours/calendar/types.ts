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
}
