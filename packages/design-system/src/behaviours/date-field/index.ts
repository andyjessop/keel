/**
 * `ui-date-field`: the canonical controller. A segmented date editor that
 * owns the edit buffer, the active segment, the committed value and the view
 * revision. The element adapter is in `src/elements/date-field.ts`.
 *
 * One flat editor machine owns the buffer and the committed value. Each user
 * edit, blur, reset and option update is an event. Transitions are pure: they
 * compute the next buffer and the requests to make. Effects emit the DOM
 * events and report the outcome back as events. The view owner publishes a
 * new revision only when the rendered structure changes (contract A-6); every
 * other visible change is projected onto the host's nodes at once.
 */
import { attachField } from '../form/field';
import type { FieldHandle } from '../form/types';
import { observeFormReset } from '../../internal/field';
import { type LifetimeControls, generateId, lifetime, owned } from '../../internal/controller';
import { emit } from '../../internal/events';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Step } from '../../internal/machine';
import { projectTokens, type StateToken } from '../../internal/state';
import { DateFormatter, isDateValue, parseDateValue, toIso, type Calendar, type CalendarIdentifier, type DateValue } from '../../internal/date';
import { isControlModifier } from '../../internal/navigation';
import {
    builtinErrors,
    erasOf,
    committableValue,
    constrainedValue,
    createModel,
    type FieldModel,
    getFormatOptions,
    type Granularity,
    IncompleteDate,
    segmentsOf,
    type SegmentView,
    type EditableType,
} from './model';
import { createRenderer } from './renderer';
import { dateString } from './strings';

export type { Granularity, SegmentView } from './model';
export { builtinErrors, committableValue, constrainedValue, createModel, erasOf, IncompleteDate, segmentsOf } from './model';
/** Value classes, so a host or a test can build DateValue objects for the value channel. */
export { CalendarDate, CalendarDateTime, parseDate, ZonedDateTime } from '../../internal/date';

/** Required and empty with no committed value. Browsers localise their own bubble; this family supplies English (SD-11). */
export const MISSING_MESSAGE = 'Please fill out this field.';

export type ValueReason = 'input' | 'increment' | 'decrement' | 'page' | 'home' | 'end' | 'clear' | 'blur' | 'reset';

export interface DateFieldOptions {
    value?: DateValue | string | null;
    defaultValue?: DateValue | string | null;
    minValue?: DateValue | string | null;
    maxValue?: DateValue | string | null;
    isDateUnavailable?: (date: DateValue) => boolean;
    placeholderValue?: DateValue | string | null;
    granularity?: Granularity;
    hourCycle?: 12 | 24;
    hideTimeZone?: boolean;
    shouldForceLeadingZeros?: boolean;
    locale?: string;
    timeZone?: string;
    createCalendar?: (identifier: CalendarIdentifier) => Calendar;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    validate?: (value: DateValue | null) => string | readonly string[] | true | null | undefined;
    validationBehavior?: 'native' | 'aria';
    autoFocus?: boolean;
    generateParts?: boolean;
    /**
     * Composition option (time-field, source `useDateFieldState` `maxGranularity`, useTimeFieldState.ts L95).
     * `'hour'` starts the segments at hour, so no era, year, month or day segment is shown.
     * Default: undefined, so every date segment is shown and nothing changes for date-field users.
     */
    maxGranularity?: 'hour';
    /**
     * Composition option (time-field P-1). Writes the hidden carrier and the form value. The default
     * is the ISO string (`toIso`). A composing family passes its own encoding, such as the time-only
     * string that useTimeField writes (useDateField.ts L255).
     */
    formatValue?: (value: DateValue | null) => string;
    onValueRequest?: (request: ValueRequest) => boolean | void;
    onInputRequest?: (request: InputRequest) => boolean | void;
    onValueChange?: (change: ValueChange) => void;
    onViewChange?: (change: ViewChange) => void;
}

export interface ValueRequest {
    value: DateValue | null;
    iso: string;
    reason: ValueReason;
    originalEvent?: Event;
}
export interface ValueChange {
    value: DateValue | null;
    iso: string;
    reason: ValueReason;
}
export interface InputRequest {
    value: DateValue | null;
    iso: string;
    segment: { key: string; type: string };
    reason: ValueReason;
    originalEvent?: Event;
}
export interface ViewChange {
    view: DateFieldView;
    revision: number;
    reason: 'init' | 'options' | 'structure';
}
export interface DateFieldView {
    readonly locale: string;
    readonly calendar: string;
    readonly hourCycle: 'h11' | 'h12' | 'h23' | 'h24';
    readonly granularity: Granularity;
    readonly timeZone: string | null;
    readonly showZone: boolean;
    readonly segments: readonly SegmentView[];
}

export interface DateFieldHandle {
    update: (options: DateFieldOptions) => void;
    refresh: (argument?: { viewRevision?: number }) => void;
    destroy: () => void;
    focus: () => void;
    readonly value: DateValue | null;
    readonly view: ViewChange | null;
}

/* ----------------------------------------------------------------------------
 * Option normalisation. Throws TypeError before any state is touched.
 * ------------------------------------------------------------------------- */

interface Normalised {
    readonly controlled: boolean;
    readonly value: DateValue | null;
    readonly defaultValue: DateValue | null;
    readonly min: DateValue | null;
    readonly max: DateValue | null;
    readonly placeholder: DateValue | null;
    readonly granularity?: Granularity;
    readonly hourCycle?: 12 | 24;
    readonly hideTimeZone: boolean;
    readonly forceZeros: boolean;
    readonly locale: string | undefined;
    readonly timeZone: string | undefined;
    readonly createCalendar?: (identifier: CalendarIdentifier) => Calendar;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean | undefined;
    readonly validate?: DateFieldOptions['validate'];
    readonly isDateUnavailable?: DateFieldOptions['isDateUnavailable'];
    readonly validationBehavior: 'native' | 'aria' | undefined;
    readonly autoFocus: boolean;
    readonly generateParts: boolean;
    readonly maxGranularity?: 'hour';
    readonly formatValue?: DateFieldOptions['formatValue'];
    readonly onValueRequest?: DateFieldOptions['onValueRequest'];
    readonly onInputRequest?: DateFieldOptions['onInputRequest'];
    readonly onValueChange?: DateFieldOptions['onValueChange'];
    readonly onViewChange?: DateFieldOptions['onViewChange'];
}

function dateOption(name: string, value: unknown): DateValue | null {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string') {
        const parsed = parseDateValue(value);
        if (!parsed) throw new TypeError(`DateField option ${name} is not an ISO date string: ${value}`);
        return parsed;
    }
    if (isDateValue(value)) return value;
    throw new TypeError(`DateField option ${name} must be a date value or an ISO date string`);
}

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`DateField option ${name} must be a boolean`);
    return value === true;
}

function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`DateField option ${name} must be a function`);
    return value;
}

function normalise(options: DateFieldOptions): Normalised {
    if (options === null || typeof options !== 'object') throw new TypeError('DateField options must be an object');
    const granularity = options.granularity;
    if (granularity !== undefined && !['day', 'hour', 'minute', 'second'].includes(granularity)) throw new TypeError('DateField option granularity is not supported');
    if (options.hourCycle !== undefined && options.hourCycle !== 12 && options.hourCycle !== 24) throw new TypeError('DateField option hourCycle must be 12 or 24');
    if (options.validationBehavior !== undefined && options.validationBehavior !== 'native' && options.validationBehavior !== 'aria')
        throw new TypeError('DateField option validationBehavior must be native or aria');
    if (options.locale !== undefined && typeof options.locale !== 'string') throw new TypeError('DateField option locale must be a string');
    if (options.maxGranularity !== undefined && options.maxGranularity !== 'hour') throw new TypeError('DateField option maxGranularity must be hour');
    if (options.formatValue !== undefined && typeof options.formatValue !== 'function') throw new TypeError('DateField option formatValue must be a function');
    if (options.timeZone !== undefined) {
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: options.timeZone });
        } catch {
            throw new TypeError(`DateField option timeZone is not an IANA time zone: ${options.timeZone}`);
        }
    }
    // Source useDateFieldState: the granularity must exist in value || defaultValue || placeholderValue.
    const reference = dateOption('value', options.value) ?? dateOption('defaultValue', options.defaultValue) ?? dateOption('placeholderValue', options.placeholderValue);
    if (granularity !== undefined && reference && !(granularity in reference)) throw new TypeError(`DateField granularity ${granularity} is not supported by ${reference.toString()}`);
    const min = dateOption('minValue', options.minValue);
    const max = dateOption('maxValue', options.maxValue);
    if (min && max && min.compare(max) > 0) throw new TypeError('DateField minValue is later than maxValue');
    return {
        controlled: options.value !== undefined,
        value: dateOption('value', options.value),
        defaultValue: dateOption('defaultValue', options.defaultValue),
        min,
        max,
        placeholder: dateOption('placeholderValue', options.placeholderValue),
        granularity,
        hourCycle: options.hourCycle,
        hideTimeZone: flag('hideTimeZone', options.hideTimeZone),
        forceZeros: flag('shouldForceLeadingZeros', options.shouldForceLeadingZeros),
        locale: options.locale,
        timeZone: options.timeZone,
        createCalendar: callback('createCalendar', options.createCalendar),
        disabled: flag('disabled', options.disabled),
        readOnly: flag('readOnly', options.readOnly),
        required: flag('required', options.required),
        invalid: options.invalid === undefined ? undefined : flag('invalid', options.invalid),
        validate: callback('validate', options.validate),
        isDateUnavailable: callback('isDateUnavailable', options.isDateUnavailable),
        validationBehavior: options.validationBehavior,
        autoFocus: flag('autoFocus', options.autoFocus),
        generateParts: flag('generateParts', options.generateParts),
        maxGranularity: options.maxGranularity,
        formatValue: callback('formatValue', options.formatValue),
        onValueRequest: callback('onValueRequest', options.onValueRequest),
        onInputRequest: callback('onInputRequest', options.onInputRequest),
        onValueChange: callback('onValueChange', options.onValueChange),
        onViewChange: callback('onViewChange', options.onViewChange),
    };
}

/* ----------------------------------------------------------------------------
 * The editor machine. Context holds the committed value, the edit buffer and
 * the epoch that invalidates requests overtaken by a host update.
 * ------------------------------------------------------------------------- */

type EditorState = 'ready' | 'editing';

interface EditorContext {
    /** The committed value (the host's, when controlled). */
    readonly accepted: DateValue | null;
    /** The partial or invalid buffer, or null when the display equals the committed value. */
    readonly buffer: IncompleteDate | null;
    readonly controlled: boolean;
    readonly epoch: number;
}

interface Decision {
    readonly model: FieldModel;
}

type EditorEvent =
    | { type: 'EDIT'; candidate: IncompleteDate; key: string; reason: ValueReason; advance: boolean; originalEvent?: Event; model: FieldModel }
    | { type: 'EDIT_RESOLVED'; accepted: boolean; candidate: IncompleteDate; key: string; reason: ValueReason; advance: boolean; model: FieldModel }
    | { type: 'VALUE_RESOLVED'; cancelled: boolean; value: DateValue | null; epoch: number }
    | { type: 'BLUR'; model: FieldModel }
    | { type: 'RESET'; defaultValue: DateValue | null }
    | { type: 'OPTIONS'; value: DateValue | null; controlled: boolean; clearBuffer: boolean };

type EditorEffect =
    | { type: 'requestInput'; candidate: IncompleteDate; key: string; reason: ValueReason; advance: boolean; model: FieldModel; originalEvent?: Event }
    | { type: 'requestValue'; value: DateValue | null; reason: ValueReason; epoch: number; originalEvent?: Event }
    | { type: 'notifyChange'; value: DateValue | null; reason: ValueReason }
    | { type: 'focusNext'; key: string };

function sameValue(a: DateValue | null, b: DateValue | null): boolean {
    if (a === null || b === null) return a === b;
    return a.compare(b) === 0 && a.toString() === b.toString();
}

/** The source's setValue (useDateFieldState.ts lines 305 to 340), as a pure decision. */
function decide(state: EditorState, context: EditorContext, event: Extract<EditorEvent, { type: 'EDIT_RESOLVED' }>): Step<EditorState, EditorContext, EditorEffect> {
    const { model, candidate, key, reason, advance } = event;
    const next = (buffer: IncompleteDate | null, ...effects: EditorEffect[]): Step<EditorState, EditorContext, EditorEffect> => {
        const fx = advance && key ? [...effects, { type: 'focusNext' as const, key }] : effects;
        return accept<EditorState, EditorContext, EditorEffect>(buffer ? 'editing' : 'ready', { ...context, buffer }, ...fx);
    };
    if (candidate.isCleared(model.displaySegments)) {
        // Source line 312: a cleared candidate commits null; the source reports a change only when the value differs.
        if (context.accepted === null) return next(null);
        return next(null, { type: 'requestValue', value: null, reason, epoch: context.epoch });
    }
    const committable = committableValue(model, candidate);
    if (committable) {
        if (sameValue(committable, context.accepted)) return next(null);
        return next(null, { type: 'requestValue', value: committable, reason, epoch: context.epoch });
    }
    // Source line 338: partial or invalid, the display is kept and the committed value does not change.
    void state;
    return next(candidate);
}

const editor = defineMachine<EditorState, EditorContext, EditorEvent, EditorEffect>({
    id: 'date-field-editor',
    states: ['ready', 'editing'],
    on: { ready: {}, editing: {} },
    any: {
        EDIT: (s, e) =>
            accept(s.state, s.context, { type: 'requestInput', candidate: e.candidate, key: e.key, reason: e.reason, advance: e.advance, model: e.model, originalEvent: e.originalEvent }),
        EDIT_RESOLVED: (s, e) => (e.accepted ? decide(s.state, s.context, e) : ignore(s, 'input request cancelled')),
        VALUE_RESOLVED: (s, e) => {
            if (e.epoch !== s.context.epoch) return ignore(s, 'superseded by a host value');
            // Refused or controlled: the display returns to the accepted value.
            if (e.cancelled || s.context.controlled) return accept('ready', { ...s.context, buffer: null });
            // Uncontrolled commit: the controller owns the value.
            return accept('ready', { ...s.context, accepted: e.value, buffer: null, epoch: s.context.epoch + 1 }, { type: 'notifyChange', value: e.value, reason: 'input' });
        },
        BLUR: (s, e) => {
            const buffer = s.context.buffer;
            if (buffer?.isComplete(e.model.displaySegments)) {
                // Source confirmPlaceholder (lines 422 to 436): a complete buffer is constrained and committed on blur.
                const constrained = constrainedValue(e.model, buffer);
                const effects: EditorEffect[] = sameValue(constrained, s.context.accepted) ? [] : [{ type: 'requestValue', value: constrained, reason: 'blur', epoch: s.context.epoch }];
                return accept('ready', { ...s.context, buffer: null }, ...effects);
            }
            return accept(s.state, s.context);
        },
        RESET: (s, e) => {
            if (s.context.controlled) return accept('ready', { ...s.context, buffer: null }, { type: 'requestValue', value: e.defaultValue, reason: 'reset', epoch: s.context.epoch });
            if (sameValue(e.defaultValue, s.context.accepted)) return accept('ready', { ...s.context, buffer: null });
            return accept('ready', { ...s.context, accepted: e.defaultValue, buffer: null, epoch: s.context.epoch + 1 }, { type: 'notifyChange', value: e.defaultValue, reason: 'reset' });
        },
        OPTIONS: (s, e) => {
            const changed = !sameValue(e.value, s.context.accepted);
            return accept(
                e.clearBuffer || (e.controlled && changed) ? 'ready' : s.state,
                { ...s.context, accepted: e.value, controlled: e.controlled, buffer: e.clearBuffer || (e.controlled && changed) ? null : s.context.buffer, epoch: changed ? s.context.epoch + 1 : s.context.epoch },
            );
        },
    },
});

/* ----------------------------------------------------------------------------
 * Day period markers: the locale's AM and PM text, from the formatter (source
 * dayPeriodString, which uses a fixed local date so DST does not matter).
 * ------------------------------------------------------------------------- */

function dayPeriodMarkers(locale: string): { am: string; pm: string } {
    const formatter = new DateFormatter(locale, { hour: 'numeric', hour12: true });
    const marker = (hour: number): string => formatter.formatToParts(new Date(2000, 0, 1, hour, 0, 0, 0)).find((part) => part.type === 'dayPeriod')?.value ?? '';
    return { am: marker(0), pm: marker(12) };
}

const EDIT_KEYS: Record<string, string> = { ArrowUp: 'increment', ArrowDown: 'decrement', PageUp: 'pageIncrement', PageDown: 'pageDecrement', Home: 'min', End: 'max' };

/* ----------------------------------------------------------------------------
 * attachDateField
 * ------------------------------------------------------------------------- */

export function attachDateField(root: HTMLElement, initial: DateFieldOptions = {}): DateFieldHandle {
    const first = normalise(initial);
    const parts = discover(root);
    const life: LifetimeControls = lifetime(root, 'date-field');
    const doc = root.ownerDocument;
    const { container, carrier } = parts;
    let opts: Normalised = first;
    let model: FieldModel = modelFor(first, first.controlled ? first.value : first.defaultValue);
    const renderer = first.generateParts ? createRenderer() : null;
    let signature = '';
    let revision = 0;
    let lastView: ViewChange | null = null;
    let pendingFocus: string | null = null;
    let enteredKeys = '';
    let focusedKey: string | null = null;
    let lastOrder: string[] = [];
    let stopped = false;
    let initialised = false;

    function modelFor(next: Normalised, committed: DateValue | null): FieldModel {
        return createModel({
            locale: next.locale ?? localeOf(root),
            value: committed,
            placeholderValue: next.placeholder,
            granularity: next.granularity,
            hourCycle: next.hourCycle,
            hideTimeZone: next.hideTimeZone,
            shouldForceLeadingZeros: next.forceZeros,
            timeZone: next.timeZone,
            createCalendar: next.createCalendar,
            maxGranularity: next.maxGranularity,
        });
    }

    const owner: MachineOwner<EditorState, EditorContext, EditorEvent> = createOwner(
        editor,
        { state: 'ready', context: { accepted: first.controlled ? first.value : first.defaultValue, buffer: null, controlled: first.controlled, epoch: 0 } },
        { owner: 'date-field', run: (effect) => runEffect(effect) },
    );
    life.defer(() => owner.stop());

    const accepted = (): DateValue | null => owner.snapshot.context.accepted;
    const buffer = (): IncompleteDate | null => owner.snapshot.context.buffer;

    /** The value the field shows and submits: the host's when controlled, else the accepted value. */
    const shownValue = (): DateValue | null => accepted();
    /** The text the hidden carrier and the form value use: the composing family's encoding, else the ISO string. */
    const carrierOf = (value: DateValue | null): string => (opts.formatValue ? opts.formatValue(value) : isoOf(value));

    function runEffect(effect: EditorEffect): void {
        if (stopped) return;
        switch (effect.type) {
            case 'requestInput': {
                const proposed = committableValue(effect.model, effect.candidate);
                const request: InputRequest = {
                    value: proposed,
                    iso: isoOf(proposed),
                    segment: { key: effect.key, type: effect.key },
                    reason: effect.reason,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                };
                const ok = opts.onInputRequest ? opts.onInputRequest(request) !== false : emit(root, 'ui-input-request', request);
                owner.send({ type: 'EDIT_RESOLVED', accepted: ok, candidate: effect.candidate, key: effect.key, reason: effect.reason, advance: effect.advance, model: effect.model });
                return;
            }
            case 'requestValue': {
                const request: ValueRequest = { value: effect.value, iso: isoOf(effect.value), reason: effect.reason, ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}) };
                const ok = opts.onValueRequest ? opts.onValueRequest(request) !== false : emit(root, 'ui-value-request', request);
                owner.send({ type: 'VALUE_RESOLVED', cancelled: !ok, value: effect.value, epoch: effect.epoch });
                return;
            }
            case 'notifyChange': {
                const change: ValueChange = { value: effect.value, iso: isoOf(effect.value), reason: effect.reason };
                if (opts.onValueChange) opts.onValueChange(change);
                else emit(root, 'ui-value-change', change);
                if (formField) formField.commit();
                return;
            }
            case 'focusNext': {
                const keys = editable().map((s) => s.key);
                const next = keys[keys.indexOf(effect.key) + 1];
                if (next) queueFocus(next);
                return;
            }
        }
    }

    /** After each machine step: publish a structure change, project the DOM, and tell the form. */
    function isRtl(): boolean {
        return root.closest('[dir="rtl"]') !== null || doc.documentElement.getAttribute('dir') === 'rtl';
    }

    function finish(): void {
        if (stopped) return;
        model = modelFor(opts, accepted());
        publishIfStructureChanged('structure');
        project();
    }

    /* -------------------------------- views -------------------------------- */

    function editable(): SegmentView[] {
        return segmentsOf(model, buffer(), undefined).filter((s) => s.editable);
    }

    function signatureOf(): string {
        const segments = segmentsOf(model, null);
        return [model.locale, model.calendar.identifier, model.hourCycle, model.granularity, model.displayTimeZone, model.showZone, segments.map((s) => `${s.key}:${s.type}:${s.editable}`).join('|')].join('#');
    }

    function viewOf(): DateFieldView {
        return Object.freeze({
            locale: model.locale,
            calendar: model.calendar.identifier,
            hourCycle: model.hourCycle,
            granularity: model.granularity,
            timeZone: model.displayTimeZone ?? null,
            showZone: model.showZone,
            segments: Object.freeze(segmentsOf(model, buffer(), undefined).map((s) => Object.freeze({ ...s }))),
        });
    }

    function publishIfStructureChanged(reason: ViewChange['reason']): void {
        const next = signatureOf();
        if (next === signature) return;
        signature = next;
        revision += 1;
        const change: ViewChange = { view: viewOf(), revision, reason };
        lastView = change;
        if (renderer) renderer.render(container, change.view);
        if (opts.onViewChange) opts.onViewChange(change);
        else emit(root, 'ui-view-change', change);
    }

    /* ---------------------------- projections ------------------------------ */

    function validationErrors(value: DateValue | null): string[] {
        const errors: string[] = [...builtinErrors(value, opts.min, opts.max, opts.isDateUnavailable, model.locale, model.formatOptions)];
        if (value === null && opts.required) return [MISSING_MESSAGE, ...errors];
        if (opts.validate && value !== null) {
            const result = opts.validate(value);
            if (typeof result === 'string') errors.push(result);
            else if (Array.isArray(result)) errors.push(...(result as string[]));
        }
        return errors;
    }

    function isInvalid(): boolean {
        return validationErrors(shownValue()).length > 0 || opts.invalid === true;
    }

    /** Writes the displayed text, ARIA and state onto the host's nodes. Runs after every visible change. */
    function project(): void {
        if (stopped) return;
        lastOrder = editable().map((segment) => segment.key);
        const value = shownValue();
        const iso = carrierOf(value);
        if (carrier.value !== iso) carrier.value = iso;
        life.attr(carrier, 'disabled', opts.disabled ? '' : null);
        if (container.getAttribute('role') === null) life.attr(container, 'role', 'group');
        const shown = segmentsOf(model, buffer(), undefined);
        const invalid = isInvalid();
        const firstEditable = shown.find((s) => s.editable)?.key;
        const describedBy = [parts.description?.id, parts.summary?.id].filter((id): id is string => !!id);
        for (const el of segmentInputs()) {
            const key = el.getAttribute('data-ui-key') ?? '';
            const segment = shown.find((s) => s.key === key);
            if (!segment?.editable) continue;
            if (!el.id) life.attr(el, 'id', generateId(doc, 'date-field'));
            const text = segment.isPlaceholder ? '' : segment.text;
            if (el.value !== text) el.value = text;
            if (el.placeholder !== segment.placeholder) el.placeholder = segment.placeholder;
            life.attr(el, 'role', 'spinbutton');
            life.attr(el, 'aria-label', segment.label);
            life.tokens(el, 'aria-labelledby', [el.id, parts.label?.id]);
            life.attr(el, 'aria-valuenow', segment.value != null ? String(segment.value) : null);
            life.attr(el, 'aria-valuemin', segment.minValue != null ? String(segment.minValue) : null);
            life.attr(el, 'aria-valuemax', segment.maxValue != null ? String(segment.maxValue) : null);
            life.attr(el, 'aria-valuetext', segment.valueText || null);
            life.attr(el, 'aria-invalid', invalid ? 'true' : null);
            life.attr(el, 'aria-required', opts.required ? 'true' : null);
            life.attr(el, 'enterkeyhint', 'next');
            life.attr(el, 'autocomplete', 'off');
            life.attr(el, 'spellcheck', 'false');
            life.attr(el, 'dir', isRtl() && segment.type !== 'dayPeriod' && segment.type !== 'era' ? 'ltr' : null);
            life.attr(el, 'inputmode', segment.type === 'dayPeriod' || segment.type === 'era' ? null : 'numeric');
            life.attr(el, 'disabled', opts.disabled ? '' : null);
            life.attr(el, 'readonly', opts.readOnly && !opts.disabled ? '' : null);
            life.tokens(el, 'aria-describedby', key === firstEditable || invalid ? describedBy : []);
            projectTokens(life, el, [opts.disabled && 'disabled', (opts.readOnly || opts.disabled) && 'readonly', invalid && 'invalid', segment.isPlaceholder && 'empty'] as StateToken[]);
        }
        if (parts.summary) {
            const summary = valueSummary(value);
            if (parts.summary.textContent !== summary) parts.summary.textContent = summary;
        }
        const dirty = iso !== carrierOf(opts.defaultValue);
        projectTokens(
            life,
            root,
            [
                opts.disabled && 'disabled',
                opts.readOnly && 'readonly',
                invalid && 'invalid',
                value === null && buffer() === null && 'empty',
                dirty && 'dirty',
            ] as StateToken[],
        );
    }

    function valueSummary(value: DateValue | null): string {
        if (value === null) return '';
        const formatter = new DateFormatter(model.locale, getFormatOptions({ granularity: model.granularity, hourCycle: opts.hourCycle, timeZone: model.displayTimeZone, hideTimeZone: true, maxGranularity: opts.maxGranularity }));
        const text = formatter.format(value.toDate(model.displayTimeZone ?? 'UTC'));
        const timed = model.granularity === 'hour' || model.granularity === 'minute' || model.granularity === 'second';
        return (timed ? dateString(model.locale, 'selectedTimeDescription') : dateString(model.locale, 'selectedDateDescription')).replace(/\{(date|time)\}/, text);
    }

    function segmentInputs(): HTMLInputElement[] {
        return owned<HTMLInputElement>(root, '[data-ui-part="segment"]');
    }
    function segmentNode(key: string): HTMLInputElement | null {
        return segmentInputs().find((el) => el.getAttribute('data-ui-key') === key) ?? null;
    }
    function queueFocus(key: string): void {
        const node = segmentNode(key);
        if (node && !node.disabled) node.focus();
        else pendingFocus = key;
    }

    /* ----------------------------- form group ------------------------------ */

    const nameOf = carrier.name ? [carrier.name] : [];
    const fieldOptions = (next: Normalised) => ({
        group: { surface: container, items: () => segmentInputs().filter((el) => !el.disabled) },
        source: { value: () => carrierOf(shownValue()), baseline: () => carrierOf(opts.defaultValue) },
        // The default carrier is an ISO string that parses back to the value. A composing family's carrier may not (time-only text),
        // so with formatValue the validation reads the accepted value directly.
        validate: (iso: string) => validationErrors(opts.formatValue ? shownValue() : iso ? parseDateValue(iso) : null),
        invalid: next.invalid,
        validationBehavior: next.validationBehavior,
        names: nameOf,
        events: 'manual' as const,
    });
    const formField: FieldHandle<string> = attachField<string>(root, fieldOptions(first));

    /* --------------------------- native listeners -------------------------- */

    function isSegment(target: EventTarget | null): target is HTMLInputElement {
        return target instanceof HTMLInputElement && target.getAttribute('data-ui-part') === 'segment' && root.contains(target);
    }
    function keyOf(el: Element): string {
        return el.getAttribute('data-ui-key') ?? '';
    }
    function segmentOf(key: string): SegmentView | undefined {
        return segmentsOf(model, buffer(), undefined).find((s) => s.key === key);
    }
    function startBuffer(): IncompleteDate {
        return buffer() ?? new IncompleteDate(model.calendar, model.hourCycle, model.calendarValue);
    }
    function edit(candidate: IncompleteDate, key: string, reason: ValueReason, advance: boolean, event: Event): void {
        if (opts.disabled || opts.readOnly) return;
        owner.send({ type: 'EDIT', candidate, key, reason, advance, originalEvent: event, model });
        if (!stopped) formField.edited();
        finish();
    }

    function onBeforeInput(event: Event): void {
        const target = event.target;
        if (!isSegment(target)) return;
        // Every edit is decided by the machine, so the native text change is always cancelled.
        event.preventDefault();
        const input = event as InputEvent;
        if (opts.disabled || opts.readOnly) return;
        const key = keyOf(target);
        const segment = segmentOf(key);
        if (!segment?.editable) return;
        if (input.inputType === 'deleteContentBackward' || input.inputType === 'deleteContentForward') {
            deleteFrom(key, event);
            return;
        }
        if (input.inputType !== 'insertText' || !input.data) return;
        const text = input.data;
        if (segment.type === 'dayPeriod') {
            const markers = dayPeriodMarkers(model.locale);
            const hit = startsWithCi(markers.am, text) ? 0 : startsWithCi(markers.pm, text) ? 1 : null;
            if (hit === null) return;
            edit(startBuffer().set('dayPeriod', hit, model.placeholder), key, 'input', true, event);
            return;
        }
        if (segment.type === 'era') {
            // Source useDateSegment: the first letters of an era name select that era, then focus moves on.
            const typed = text.toLowerCase();
            const matched = erasOf(model).find((entry) => entry.formatted.toLowerCase().startsWith(typed));
            if (matched) edit(startBuffer().set('era', matched.era, model.placeholder), key, 'input', true, event);
            return;
        }
        if (!/^[0-9]+$/.test(text)) return;
        const max = segment.maxValue;
        const newValue = enteredKeys + text;
        const numberValue = Number(newValue);
        const segmentValue = max !== null && numberValue > max ? Number(text) : numberValue;
        const advance = max !== null && (Number(`${numberValue}0`) > max || newValue.length >= String(max).length);
        enteredKeys = advance ? '' : newValue;
        edit(startBuffer().set(segment.type as EditableType, segmentValue, model.placeholder), key, 'input', advance, event);
    }

    /** Backspace or Delete (source useDateSegment backspace): remove a digit, or clear the segment. */
    function deleteFrom(key: string, event: Event): void {
        const segment = segmentOf(key);
        if (!segment?.editable) return;
        if (segment.isPlaceholder) {
            const keys = editable().map((s) => s.key);
            const previous = keys[keys.indexOf(key) - 1];
            if (previous) queueFocus(previous);
            return;
        }
        if (segment.type === 'dayPeriod' || segment.type === 'era') {
            edit(startBuffer().clear(segment.type), key, 'clear', false, event);
            return;
        }
        const text = segment.text.slice(0, -1);
        const parsed = Number(text);
        enteredKeys = text;
        const current = startBuffer();
        const candidate = text.length === 0 || parsed === 0 ? current.clear(segment.type as EditableType) : current.set(segment.type as EditableType, parsed, model.placeholder);
        edit(candidate, key, 'clear', false, event);
        return;
    }

    function startsWithCi(marker: string, text: string): boolean {
        return marker !== '' && marker.toLowerCase().startsWith(text.toLowerCase());
    }

    function onKeyDown(event: KeyboardEvent): void {
        const target = event.target;
        if (!isSegment(target)) return;
        if (event.key === 'Enter') {
            // Source parity: a segment does not submit the form (A-3).
            event.preventDefault();
            return;
        }
        if (event.key === 'Backspace' || event.key === 'Delete') {
            // Source useDateSegment keyboard shortcuts: Backspace and Delete edit from keydown, so the native deletion is prevented.
            if (isControlModifier(event) || event.altKey || event.isComposing) return;
            event.preventDefault();
            if (!opts.disabled && !opts.readOnly) deleteFrom(keyOf(target), event);
            return;
        }
        const kind = EDIT_KEYS[event.key];
        if (!kind || isControlModifier(event) || event.altKey || event.isComposing) return;
        event.preventDefault();
        if (opts.disabled || opts.readOnly) return;
        const key = keyOf(target);
        const segment = segmentOf(key);
        if (!segment?.editable) return;
        enteredKeys = '';
        const current = startBuffer();
        const type = segment.type as EditableType;
        const page = PAGE_STEP[type] ?? 1;
        let candidate: IncompleteDate;
        let reason: ValueReason;
        switch (kind) {
            case 'increment':
                candidate = current.cycle(type, 1, model.placeholder, model.displaySegments);
                reason = 'increment';
                break;
            case 'decrement':
                candidate = current.cycle(type, -1, model.placeholder, model.displaySegments);
                reason = 'decrement';
                break;
            case 'pageIncrement':
                candidate = current.cycle(type, page, model.placeholder, model.displaySegments);
                reason = 'page';
                break;
            case 'pageDecrement':
                candidate = current.cycle(type, -page, model.placeholder, model.displaySegments);
                reason = 'page';
                break;
            case 'min':
                candidate = current.set(type, minFor(type, current), model.placeholder);
                reason = 'home';
                break;
            default:
                candidate = current.set(type, maxFor(type, current), model.placeholder);
                reason = 'end';
        }
        edit(candidate, key, reason, false, event);
    }

    function minFor(type: EditableType, current: IncompleteDate): number {
        if (type === 'hour' && model.hourCycle === 'h12') return 12;
        return current.getSegmentLimits(type)?.minValue ?? 0;
    }
    function maxFor(type: EditableType, current: IncompleteDate): number {
        if (type === 'hour' && model.hourCycle === 'h12') return 11;
        return current.getSegmentLimits(type)?.maxValue ?? 0;
    }

    /** Focus recovery when the focused segment is removed: the previous editable segment, else the next (source useDateSegment cleanup). */
    function recoverFocus(): void {
        if (focusedKey === null || segmentNode(focusedKey) !== null) return;
        // Focus moved elsewhere in the page: nothing to recover.
        const active = root.ownerDocument.activeElement;
        if (active !== null && active !== root.ownerDocument.body && !root.contains(active)) {
            focusedKey = null;
            return;
        }
        const order = lastOrder;
        const index = order.indexOf(focusedKey);
        focusedKey = null;
        if (index < 0) return;
        const target = [...order.slice(0, index)].reverse().find((key) => segmentNode(key) !== null) ?? order.slice(index + 1).find((key) => segmentNode(key) !== null);
        if (target !== undefined) queueFocus(target);
    }

    function onFocusIn(event: FocusEvent): void {
        if (!isSegment(event.target)) return;
        enteredKeys = '';
        focusedKey = keyOf(event.target);
    }

    function onFocusOut(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (next instanceof Node && root.contains(next)) return;
        owner.send({ type: 'BLUR', model });
        finish();
    }

    function onInputEvent(event: Event): void {
        const target = event.target;
        if (!isSegment(target)) return;
        const input = event as InputEvent;
        // The composition text cannot be cancelled. A resolved AM or PM marker is accepted, as the source does
        // (useDateSegment insertCompositionText); the projected text then replaces the composed text.
        if (input.inputType === 'insertCompositionText' && input.data && !opts.disabled && !opts.readOnly) {
            const segment = segmentOf(keyOf(target));
            if (segment?.type === 'dayPeriod') {
                const markers = dayPeriodMarkers(model.locale);
                const hit = startsWithCi(markers.am, input.data) ? 0 : startsWithCi(markers.pm, input.data) ? 1 : null;
                if (hit !== null) edit(startBuffer().set('dayPeriod', hit, model.placeholder), keyOf(target), 'input', true, event);
            }
        }
        project();
    }

    life.listen(root, 'beforeinput', onBeforeInput);
    life.listen(root, 'input', onInputEvent);
    life.listen(root, 'keydown', (event) => onKeyDown(event as KeyboardEvent));
    life.listen(root, 'focusin', (event) => onFocusIn(event as FocusEvent));
    life.listen(root, 'focusout', (event) => onFocusOut(event as FocusEvent));
    if (parts.label) life.listen(parts.label, 'click', () => handle.focus());
    observeFormReset(life, carrier, () => {
        if (stopped) return;
        owner.send({ type: 'RESET', defaultValue: opts.defaultValue });
        finish();
        if (!owner.snapshot.context.controlled) return;
    });

    /* ------------------------------- updates ------------------------------- */

    function applyOptions(next: Normalised): void {
        const previous = model;
        const controlledValue = next.controlled ? next.value : accepted();
        opts = next;
        model = modelFor(next, controlledValue);
        const sameDisplay =
            previous.locale === model.locale &&
            previous.calendar.identifier === model.calendar.identifier &&
            previous.hourCycle === model.hourCycle &&
            previous.granularity === model.granularity &&
            previous.displayTimeZone === model.displayTimeZone;
        owner.send({ type: 'OPTIONS', value: controlledValue, controlled: next.controlled, clearBuffer: !sameDisplay });
        formField.update(fieldOptions(next));
        finish();
    }

    /* -------------------------------- attach ------------------------------- */

    // The first descriptor is published by a task, so a host listener added after connection receives it.
    life.task(() => {
        if (stopped) return;
        initialised = true;
        publishIfStructureChanged('init');
        project();
        formField.refresh();
        if (opts.autoFocus) {
            const first = editable()[0];
            if (first) queueFocus(first.key);
        }
    });
    try {
        project();
    } catch (error: unknown) {
        // A failed attachment must release its lifetime, or the element cannot retry it.
        formField.destroy();
        life.destroy();
        throw error;
    }

    const handle: DateFieldHandle = {
        update(options: DateFieldOptions): void {
            if (stopped) throw new Error('date-field is destroyed');
            const next = normalise(options);
            if (next.controlled !== owner.snapshot.context.controlled) throw new TypeError('DateField cannot switch between controlled and uncontrolled during an attachment');
            applyOptions(next);
        },
        refresh(argument?: { viewRevision?: number }): void {
            if (stopped) return;
            if (argument !== undefined) {
                if (argument === null || typeof argument !== 'object') throw new TypeError('refresh expects an object such as {viewRevision}');
                const n = argument.viewRevision;
                if (n !== undefined && (!Number.isInteger(n) || n < 1)) throw new TypeError('refresh viewRevision must be a positive integer');
                // A host acknowledgement applies only to the current revision whose keys are all rendered.
                if (n === revision && editable().every((s) => segmentNode(s.key) !== null) && pendingFocus) {
                    const node = segmentNode(pendingFocus);
                    pendingFocus = null;
                    node?.focus();
                }
            }
            recoverFocus();
            project();
            formField.refresh();
        },
        destroy(): void {
            if (stopped) return;
            stopped = true;
            owner.stop();
            formField.destroy();
            life.destroy();
        },
        focus(): void {
            const first = editable()[0];
            if (first) queueFocus(first.key);
        },
        get value(): DateValue | null {
            return shownValue();
        },
        get view(): ViewChange | null {
            return lastView;
        },
    };
    void initialised;
    return handle;
}

const PAGE_STEP: Readonly<Record<string, number>> = { year: 5, month: 2, day: 7, hour: 2, minute: 15, second: 15 };

function isoOf(value: DateValue | null): string {
    return value ? toIso(value) : '';
}

function localeOf(el: Element): string {
    const tagged = el.closest('[lang]')?.getAttribute('lang');
    if (tagged) return tagged;
    const docLang = el.ownerDocument.documentElement.getAttribute('lang');
    if (docLang) return docLang;
    return el.ownerDocument.defaultView?.navigator.language ?? 'en-US';
}

function discover(root: HTMLElement): { container: HTMLElement; carrier: HTMLInputElement; label: HTMLElement | null; description: HTMLElement | null; summary: HTMLElement | null } {
    const containers = owned<HTMLElement>(root, '[data-ui-part="input"]');
    if (containers.length !== 1) throw new Error(`Expected one input part in ${root.localName}, found ${containers.length}`);
    const carriers = owned<HTMLInputElement>(root, '[data-ui-part="value"]');
    if (carriers.length !== 1) throw new Error(`Expected one value part in ${root.localName}, found ${carriers.length}`);
    const one = (name: string): HTMLElement | null => {
        const found = owned<HTMLElement>(root, `[data-ui-part="${name}"]`);
        if (found.length > 1) throw new Error(`Expected at most one ${name} part in ${root.localName}`);
        return found[0] ?? null;
    };
    return { container: containers[0]!, carrier: carriers[0]!, label: one('label'), description: one('description'), summary: one('value-summary') };
}
