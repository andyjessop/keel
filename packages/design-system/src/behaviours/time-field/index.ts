/**
 * `ui-time-field`: a segmented time editor built on date-field (time-field P-1).
 *
 * The editor, its keyboard handling, its edit buffer, validation and form group are date-field's. This
 * module reaches them through `attachDateField` with `maxGranularity: 'hour'` (source useTimeFieldState.ts
 * L95) and a time-only carrier (useDateField.ts L255). What is time-specific lives here: the public value
 * kinds (`Time`, `CalendarDateTime`, `ZonedDateTime`), the conversion of a plain `Time` to a dated value on
 * today's date (useTimeFieldState.ts L108 to L120), and the public events.
 *
 * The wrapper's own lifecycle runs on `defineMachine`/`createOwner`. It holds the accepted public value, so
 * a conversion always reads the value the user last saw.
 */
import {
    attachDateField,
    type DateFieldHandle,
    type DateFieldOptions,
    type InputRequest,
    type ValueChange,
    type ValueReason,
    type ValueRequest,
    type ViewChange,
} from '../date-field';
import { emit } from '../../internal/events';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import {
    CalendarDateTime,
    type DateValue,
    GregorianCalendar,
    getLocalTimeZone,
    parseDateValue,
    parseTimeValue,
    Time,
    toCalendarDateTime,
    toTime,
    today,
    type TimeValue,
    toZoned,
    ZonedDateTime,
} from '../../internal/date';

export type TimeGranularity = 'hour' | 'minute' | 'second';
export type { ValueReason, ViewChange };

/** Accepted values: a plain `Time`, a `CalendarDateTime`, a `ZonedDateTime`, or the ISO string of one. */
export interface TimeFieldOptions {
    value?: TimeValue | string | null;
    defaultValue?: TimeValue | string | null;
    placeholderValue?: TimeValue | string | null;
    minValue?: TimeValue | string | null;
    maxValue?: TimeValue | string | null;
    granularity?: TimeGranularity;
    hourCycle?: 12 | 24;
    hideTimeZone?: boolean;
    shouldForceLeadingZeros?: boolean;
    locale?: string;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    validate?: (value: TimeValue | null) => string | readonly string[] | true | null | undefined;
    validationBehavior?: 'native' | 'aria';
    autoFocus?: boolean;
    generateParts?: boolean;
    onValueRequest?: (request: TimeValueRequest) => boolean | void;
    onInputRequest?: (request: TimeInputRequest) => boolean | void;
    onValueChange?: (change: TimeValueChange) => void;
    onViewChange?: (change: ViewChange) => void;
}

export interface TimeValueRequest {
    value: TimeValue | null;
    iso: string;
    reason: ValueReason;
    originalEvent?: Event;
}
export interface TimeValueChange {
    value: TimeValue | null;
    iso: string;
    reason: ValueReason;
}
export interface TimeInputRequest {
    value: TimeValue | null;
    iso: string;
    segment: { key: string; type: string };
    reason: ValueReason;
    originalEvent?: Event;
}

export interface TimeFieldHandle {
    update: (options: TimeFieldOptions) => void;
    refresh: (argument?: { viewRevision?: number }) => void;
    destroy: () => void;
    focus: () => void;
    /** The accepted public value (the host's, when controlled), in the kind the source would return. */
    readonly value: TimeValue | null;
    readonly view: ViewChange | null;
}

const GRANULARITIES: readonly TimeGranularity[] = ['hour', 'minute', 'second'];

/* ----------------------------------------------------------------------------
 * Value kinds and conversion
 * ------------------------------------------------------------------------- */

/** A dated value has a day (source useTimeFieldState.ts L61: `'day' in v`). Only a plain Time lacks one. */
function isDated(value: TimeValue): value is CalendarDateTime | ZonedDateTime {
    return 'day' in value;
}

/** Parse an ISO time, date-time or zoned date-time string. A date alone is not a time value. */
function parseTimeText(text: string, name: string): TimeValue {
    const parsed = text.includes('T') || text.includes('[') ? parseDateValue(text) : parseTimeValue(text);
    if (parsed === null || !('hour' in parsed)) throw new TypeError(`TimeField option ${name} must be a time or date-time value`);
    return parsed as TimeValue;
}

/** Normalise one public value option. `undefined` stays undefined (not supplied); `null` is an explicit empty. */
function publicValue(input: TimeValue | string | null | undefined, name: string): TimeValue | null | undefined {
    if (input === undefined || input === null) return input;
    if (typeof input === 'string') return parseTimeText(input, name);
    if (!('hour' in input)) throw new TypeError(`TimeField option ${name} must be a time value`);
    return input;
}

/** The date a plain Time is attached to. Source: `today(getLocalTimeZone())` (useTimeFieldState.ts L110). */
function todayDate(): CalendarDateTime | DateValue {
    return today(getLocalTimeZone());
}

/**
 * The internal dated value for an option. A plain Time gets the anchor date (source convertValue, L108 to L120).
 * The anchor is internal: it never reaches a public value, event, view or carrier.
 */
function internalOf(value: TimeValue | null | undefined, anchor: DateValue): DateValue | null | undefined {
    if (value === undefined || value === null) return value;
    if (isDated(value)) return value;
    return toCalendarDateTime(anchor as Parameters<typeof toCalendarDateTime>[0], value);
}

/**
 * The anchor for min and max, and for the placeholder's date: the current value's own date when it is
 * dated, else today (source useTimeFieldState.ts L71 to L72 with `day`, and L110).
 */
function anchorOf(current: TimeValue | null): DateValue {
    return current !== null && isDated(current) ? current : todayDate();
}

/* ----------------------------------------------------------------------------
 * Controller
 * ------------------------------------------------------------------------- */

interface Context {
    /** The accepted public value. The host's when controlled. */
    readonly lastPublic: TimeValue | null;
    /** The placeholder as the public option gave it (`new Time()` when omitted, source L46). */
    readonly placeholderPublic: TimeValue | null;
    /** Whether `defaultValue` carries a zone (source useTimeFieldState.ts L62 to L63). */
    readonly defaultZoned: boolean;
}

type LifecycleState = 'attached' | 'stopped';

type LifecycleEvent = { type: 'OPTIONS'; context: Context } | { type: 'CHANGED'; value: TimeValue | null } | { type: 'DESTROY' };

type LifecycleEffect = { type: 'release' };

const lifecycle = defineMachine<LifecycleState, Context, LifecycleEvent, LifecycleEffect>({
    id: 'time-field',
    states: ['attached', 'stopped'],
    on: { attached: {}, stopped: {} },
    any: {
        OPTIONS: (s, e) => (s.state === 'stopped' ? ignore(s, 'options after destroy') : accept('attached', e.context)),
        CHANGED: (s, e) => (s.state === 'stopped' ? ignore(s, 'change after destroy') : accept('attached', { ...s.context, lastPublic: e.value })),
        DESTROY: (s) => (s.state === 'stopped' ? ignore(s, 'already destroyed') : accept('stopped', s.context, { type: 'release' })),
    },
});

/** What a public snapshot means in the editor's terms. */
function isoOf(value: TimeValue | null): string {
    return value ? value.toString() : '';
}

/**
 * Attach a time field to `root`. Throws `TypeError` for invalid options before any state changes.
 */
export function attachTimeField(root: HTMLElement, initial: TimeFieldOptions = {}): TimeFieldHandle {
    if (initial === null || typeof initial !== 'object') throw new TypeError('TimeField options must be an object');
    const controlled = initial.value !== undefined;
    let current: TimeFieldOptions = initial;
    let inner: DateFieldHandle | null = null;

    /** The value the public context should show for a committed value: a dated kind is kept only when the source keeps it. */
    function publicOf(value: DateValue | null, context: Context): TimeValue | null {
        if (value === null) return null;
        const reference = context.lastPublic ?? context.placeholderPublic;
        const keepsDate = (reference !== null && isDated(reference)) || context.defaultZoned;
        return keepsDate ? (value as CalendarDateTime | ZonedDateTime) : toTime(value as CalendarDateTime | ZonedDateTime);
    }

    /** Builds the complete editor options and the next context. Throws before anything changes. */
    function prepare(next: TimeFieldOptions, previous: TimeValue | null | undefined): { context: Context; inner: DateFieldOptions } {
        if (next === null || typeof next !== 'object') throw new TypeError('TimeField options must be an object');
        const granularity = next.granularity ?? 'minute';
        if (!GRANULARITIES.includes(granularity)) throw new TypeError('TimeField option granularity must be hour, minute or second');
        if ((next.value !== undefined) !== controlled) throw new TypeError('TimeField option value cannot switch between controlled and uncontrolled');

        const value = publicValue(next.value, 'value');
        const defaultValue = publicValue(next.defaultValue, 'defaultValue') ?? null;
        const placeholder = next.placeholderValue === undefined ? new Time() : (publicValue(next.placeholderValue, 'placeholderValue') ?? null);
        const minimum = publicValue(next.minValue, 'minValue');
        const maximum = publicValue(next.maxValue, 'maxValue');
        const defaultZoned = defaultValue !== null && isDated(defaultValue) && 'timeZone' in defaultValue;

        const lastPublic: TimeValue | null = controlled ? (value ?? null) : previous !== undefined ? previous : defaultValue;
        const reference = lastPublic ?? placeholder;

        // Source useTimeFieldState.ts L64 to L70: a placeholder takes the zone of the value or of the default.
        const zone = reference !== null && 'timeZone' in reference ? reference.timeZone : defaultZoned ? (defaultValue as ZonedDateTime).timeZone : undefined;
        let placeholderInternal = internalOf(placeholder, todayDate());
        if (zone !== undefined && placeholderInternal && !('timeZone' in placeholderInternal)) placeholderInternal = toZoned(placeholderInternal as CalendarDateTime, zone);

        const anchor = anchorOf(reference);
        const context: Context = { lastPublic, placeholderPublic: placeholder, defaultZoned };

        const inner: DateFieldOptions = {
            value: controlled ? internalOf(value ?? null, todayDate()) : undefined,
            defaultValue: internalOf(defaultValue, todayDate()) ?? null,
            placeholderValue: placeholderInternal ?? null,
            minValue: internalOf(minimum, anchor),
            maxValue: internalOf(maximum, anchor),
            granularity,
            maxGranularity: 'hour',
            hourCycle: next.hourCycle,
            hideTimeZone: next.hideTimeZone,
            shouldForceLeadingZeros: next.shouldForceLeadingZeros,
            locale: next.locale,
            createCalendar: () => new GregorianCalendar(),
            disabled: next.disabled,
            readOnly: next.readOnly,
            required: next.required,
            invalid: next.invalid,
            autoFocus: next.autoFocus,
            generateParts: next.generateParts,
            validationBehavior: next.validationBehavior ?? 'native',
            validate: (value: DateValue | null) => (current.validate ? current.validate(publicOf(value, owner.snapshot.context)) : undefined),
            formatValue: (value: DateValue | null) => (value ? toTime(value as CalendarDateTime | ZonedDateTime).toString() : ''),
            onValueRequest: (request: ValueRequest) => {
                const publicRequest: TimeValueRequest = {
                    value: publicOf(request.value, owner.snapshot.context),
                    iso: isoOf(publicOf(request.value, owner.snapshot.context)),
                    reason: request.reason,
                    ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}),
                };
                return current.onValueRequest ? current.onValueRequest(publicRequest) !== false : emit(root, 'ui-value-request', publicRequest);
            },
            onInputRequest: (request: InputRequest) => {
                const value = publicOf(request.value, owner.snapshot.context);
                const publicRequest: TimeInputRequest = {
                    value,
                    iso: isoOf(value),
                    segment: request.segment,
                    reason: request.reason,
                    ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}),
                };
                return current.onInputRequest ? current.onInputRequest(publicRequest) !== false : emit(root, 'ui-input-request', publicRequest);
            },
            onValueChange: (change: ValueChange) => {
                const value = publicOf(change.value, owner.snapshot.context);
                owner.send({ type: 'CHANGED', value });
                if (current.onValueChange) current.onValueChange({ value, iso: isoOf(value), reason: change.reason });
            },
            onViewChange: (change: ViewChange) => {
                if (current.onViewChange) current.onViewChange(change);
            },
        };
        return { context, inner };
    }

    const first = prepare(initial, undefined);
    const owner: MachineOwner<LifecycleState, Context, LifecycleEvent> = createOwner(
        lifecycle,
        { state: 'attached', context: first.context },
        {
            owner: 'time-field',
            run: (effect: LifecycleEffect) => {
                if (effect.type === 'release') inner?.destroy();
            },
        },
    );

    try {
        inner = attachDateField(root, first.inner);
    } catch (error) {
        owner.stop();
        throw error;
    }

    const handle: TimeFieldHandle = {
        update(next: TimeFieldOptions): void {
            if (!owner.alive || !inner) return;
            const previous = controlled ? undefined : owner.snapshot.context.lastPublic;
            // Validation throws here, before any state moves.
            const prepared = prepare(next, previous);
            const before = current;
            current = next;
            try {
                // The editor applies the snapshot first. If it refuses, the context below is not changed.
                inner.update(prepared.inner);
            } catch (error) {
                current = before;
                throw error;
            }
            owner.send({ type: 'OPTIONS', context: prepared.context });
        },
        refresh(argument?: { viewRevision?: number }): void {
            if (owner.alive) inner?.refresh(argument);
        },
        destroy(): void {
            if (!owner.alive) return;
            owner.send({ type: 'DESTROY' });
            owner.stop();
        },
        focus(): void {
            if (owner.alive) inner?.focus();
        },
        get value(): TimeValue | null {
            return owner.snapshot.context.lastPublic;
        },
        get view(): ViewChange | null {
            return inner?.view ?? null;
        },
    };
    return handle;
}
