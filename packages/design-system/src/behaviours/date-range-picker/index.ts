/**
 * Date range picker: two date fields (start and end), a trigger button and a popover that holds a range
 * calendar. It composes four integrated families through their public exports: `attachDateField` (the
 * segments and each endpoint's form value), `attachPopover` (visibility, placement, dismissal, focus
 * restoration), `attachRangeCalendar` (the range grid, attached while the popup is open) and the `tabbables`
 * helper. The picker adds the value ownership of `useDateRangePickerState.ts`, the group rules of
 * `useDatePickerGroup.ts` and the labels and relationships of `useDateRangePicker.ts`.
 *
 * Two flat owners (`machine.ts`): O the open lifecycle, V the accepted range, the endpoint drafts and the
 * calendar range that waits for its times. This module has no top-level reference to `window`, `document`
 * or `HTMLElement`. Contract: docs/implementation/contracts/date-range-picker.md.
 */
import { generateId, lifetime, optionalPart, part } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { tabbables } from '../../internal/overlay';
import { projectTokens } from '../../internal/state';
import { type CalendarDate, coerceDateValue, type DateValue, toCalendarDate } from '../../internal/date';
import { attachDateField, type DateFieldHandle, type DateFieldOptions, type ValueReason, type ValueRequest } from '../date-field';
import { attachPopover, type OpenReason, type PopoverHandle, type PopoverOptions } from '../popover';
import {
    attachRangeCalendar,
    type CommitBehavior,
    type RangeCalendarHandle,
    type RangeCalendarOptions,
    type RangeReason,
    type RangeValueRequest,
} from '../range-calendar';
import type { DayOfWeekName, PageBehavior } from '../calendar';
import type { PickerGranularity } from '../date-picker/model';
import { openMachine, valueMachine, type OContext, type OEffect, type OEvent, type OState, type VContext, type VEffect, type VEvent, type VState } from './machine';
import { EMPTY_ENDPOINTS, type Endpoints, formatRange, granularityFor, isReversed, type RangeValue } from './model';
import { rangeReversedFor, selectedRangeSentence, stringsFor } from './strings';

export type DateRangeReason = ValueReason | RangeReason | 'close';
export type DateInput = DateValue | string;
/** A complete range as the host supplies it. Either order is valid input; a reversed range is reported invalid. */
export interface DateRangeInput {
    start: DateInput;
    end: DateInput;
}

export interface DateRangeValueRequest {
    value: RangeValue | null;
    iso: { start: string; end: string } | null;
    reason: DateRangeReason;
    originalEvent?: Event;
}
export interface DateRangeValueChange {
    value: RangeValue | null;
    iso: { start: string; end: string } | null;
    reason: DateRangeReason;
}

/** A request to open or close the popup. `value` is the requested visibility, as the popover reports it. */
export interface DateRangePickerOpenRequest {
    value: boolean;
    reason: OpenReason;
    originalEvent?: Event;
}

/** A child's view descriptor: the start or end field's segments, or the calendar's grid. */
export interface DateRangePickerViewChange {
    part: 'start' | 'end' | 'calendar';
    view: unknown;
    revision: number;
    reason: string;
}

export interface DateRangePickerOptions {
    value?: DateRangeInput | null;
    defaultValue?: DateRangeInput | null;
    /** Controlled visibility intent (defined at attachment). Browser dismissal is not vetoable (popover contract 4). */
    open?: boolean;
    defaultOpen?: boolean;
    onOpenRequest?: (request: DateRangePickerOpenRequest) => boolean | void;
    shouldCloseOnSelect?: boolean | (() => boolean);
    placeholderValue?: DateInput | null;
    minValue?: DateInput | null;
    maxValue?: DateInput | null;
    /** Availability for the calendar (with its anchor while choosing the end) and for each field (anchor null). */
    isDateUnavailable?: (date: CalendarDate, anchorDate: CalendarDate | null) => boolean;
    allowsNonContiguousRanges?: boolean;
    /**
     * The calendar's commit policy (clear, reset or select), forwarded unchanged to the child range calendar.
     * The picker never overrides it. Default: the range calendar's `select`. Decision recorded in the contract (D-R4).
     */
    calendarCommitBehavior?: CommitBehavior;
    granularity?: PickerGranularity;
    hourCycle?: 12 | 24;
    hideTimeZone?: boolean;
    shouldForceLeadingZeros?: boolean;
    pageBehavior?: PageBehavior;
    firstDayOfWeek?: DayOfWeekName;
    locale?: string;
    timeZone?: string;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    /** Custom validation of the accepted range. Its messages show on both endpoints. */
    validate?: (value: RangeValue | null) => string | readonly string[] | true | null | undefined;
    validationBehavior?: 'native' | 'aria';
    generateParts?: boolean;
    onValueRequest?: (request: DateRangeValueRequest) => boolean | void;
    onValueChange?: (change: DateRangeValueChange) => void;
    onOpenChange?: (open: boolean) => void;
    onViewChange?: (change: DateRangePickerViewChange) => void;
}

export interface DateRangePickerRefresh {
    /** Acknowledges a child's descriptor render. Required with `part`; ignored without it. */
    viewRevision?: number;
    /** The child whose descriptor the host rendered. Without it, every child is refreshed. */
    part?: 'start' | 'end' | 'calendar';
}

export interface DateRangePickerHandle {
    update: (options: DateRangePickerOptions) => void;
    refresh: (argument?: DateRangePickerRefresh) => void;
    destroy: () => void;
    /** Opens the popup, as a command. Ignored when disabled or already open. */
    show: (invoker?: HTMLElement) => void;
    /** Closes the popup. Ignored when it is already closed. */
    hide: () => void;
    /** Moves focus to the first editable segment of the start field. */
    focus: () => void;
    readonly value: RangeValue | null;
    /** Actual visibility of the popup, as the browser reports it. */
    readonly open: boolean;
}

type Part = 'start' | 'end';

/**
 * True when the markup the picker needs is present. This is a plain descendant query, not `owned()`:
 * once the fields and the calendar attach they are nested instances, and their own parts are still required here.
 */
export function dateRangePickerPartsComplete(root: HTMLElement): boolean {
    const has = (selector: string): boolean => root.querySelector(selector) !== null;
    const field = (name: Part): string => `:scope > [data-ui-part="group"] > [data-ui-part="${name}-field"]`;
    return (
        has(`${field('start')} > [data-ui-part="input"]`) &&
        has(`${field('start')} > [data-ui-part="value"]`) &&
        has(`${field('end')} > [data-ui-part="input"]`) &&
        has(`${field('end')} > [data-ui-part="value"]`) &&
        has(':scope > [data-ui-part="group"] > [data-ui-part="trigger"]') &&
        has(':scope > [data-ui-part="popup"] > [data-ui-part="dialog"] > [data-ui-part="calendar"] [data-ui-part="grid"]')
    );
}

function coerce(value: DateInput | null | undefined): DateValue | null {
    return coerceDateValue(value) ?? null;
}

/** A complete range from the host: null for empty; a missing or unparsable end throws before any state changes. */
function coerceRange(input: DateRangeInput | null | undefined): RangeValue | null {
    if (input === undefined || input === null) return null;
    const start = coerceDateValue(input.start);
    const end = coerceDateValue(input.end);
    if (!start || !end) throw new TypeError('A date range picker value needs a valid start and end date');
    return { start, end };
}

const SEGMENT = '[data-ui-part="segment"]';

export function attachDateRangePicker(root: HTMLElement, initial: DateRangePickerOptions = {}): DateRangePickerHandle {
    const life = lifetime(root, 'date-range-picker');
    const doc = root.ownerDocument;
    let group!: HTMLElement;
    let startField!: HTMLElement;
    let endField!: HTMLElement;
    let trigger!: HTMLButtonElement;
    let popup!: HTMLElement;
    let dialog!: HTMLElement;
    let calendarEl!: HTMLElement;
    let label: HTMLElement | null = null;
    let description: HTMLElement | null = null;
    try {
        group = part(root, 'group');
        startField = part(group, 'start-field');
        endField = part(group, 'end-field');
        for (const field of [startField, endField]) {
            part(field, 'input');
            part(field, 'value');
        }
        const t = part(group, 'trigger');
        if (!(t instanceof HTMLButtonElement)) throw new Error('The date range picker trigger must be a native <button>');
        trigger = t;
        if (!group.contains(trigger)) throw new Error('The date range picker trigger must be inside the group part');
        popup = part(root, 'popup');
        dialog = part(popup, 'dialog');
        calendarEl = part(popup, 'calendar');
        if (!calendarEl.querySelector('[data-ui-part="grid"]')) throw new Error('The date range picker calendar part must contain a grid part');
        label = optionalPart(root, 'label');
        description = optionalPart(root, 'description');
        if (!popup.id) throw new Error('The date range picker popup part requires a stable ID');
    } catch (failure: unknown) {
        life.destroy();
        throw failure;
    }

    // ------------------------------------------------------------ state held outside the machines
    let opts: DateRangePickerOptions = initial;
    const controlled = initial.value !== undefined;
    const openControlled = initial.open !== undefined;
    let alive = true;
    /** The decision of the most recent value request raised by a field, read synchronously by the field's handler. */
    let lastDecision = true;
    let startHandle!: DateFieldHandle;
    let endHandle!: DateFieldHandle;
    let popover!: PopoverHandle;
    let calendar: RangeCalendarHandle | null = null;
    let O!: MachineOwner<OState, OContext, OEvent>;
    let V!: MachineOwner<VState, VContext, VEvent>;
    const hostTriggerName = trigger.hasAttribute('aria-label');
    let descriptionOriginal = '';
    let descriptionWritten: string | null = null;

    const locale = (): string => opts.locale ?? localeOf(root);
    const placeholder = (): DateValue | null => coerce(opts.placeholderValue);
    /** What the endpoints show: the accepted range when there is one, else the drafts. */
    const shown = (): Endpoints => V.snapshot.context.value ?? V.snapshot.context.ends;
    const granularity = (): PickerGranularity => granularityFor(opts.granularity, shown(), placeholder());
    const disabledNow = (): boolean => opts.disabled === true || opts.readOnly === true;
    const stateOf = (field: HTMLElement): string[] => field.getAttribute('data-ui-state')?.split(' ') ?? [];
    const invalidNow = (): boolean => stateOf(startField).includes('invalid') || stateOf(endField).includes('invalid');
    const isOpenNow = (): boolean => popup.matches(':popover-open');
    const shouldCloseNow = (): boolean => {
        const policy = opts.shouldCloseOnSelect;
        return typeof policy === 'function' ? policy() : (policy ?? true);
    };

    // ------------------------------------------------------------ requests
    /** The host's decision for one proposed range. Returns true when the commit may proceed. */
    function gate(value: RangeValue | null, reason: DateRangeReason, originalEvent?: Event): boolean {
        const iso = value ? { start: value.start.toString(), end: value.end.toString() } : null;
        const detail: DateRangeValueRequest = originalEvent ? { value, iso, reason, originalEvent } : { value, iso, reason };
        return (opts.onValueRequest?.(detail) ?? true) !== false;
    }

    // ------------------------------------------------------------ effects
    function runValue(effect: VEffect): void {
        switch (effect.type) {
            case 'commit': {
                const iso = effect.value ? { start: effect.value.start.toString(), end: effect.value.end.toString() } : null;
                opts.onValueChange?.({ value: effect.value, iso, reason: effect.reason as DateRangeReason });
                return;
            }
            case 'sync':
                syncChildren();
                project();
                return;
            case 'ask': {
                const accepted = gate(effect.value, effect.reason as DateRangeReason, effect.originalEvent);
                lastDecision = accepted;
                V.send({ type: 'ANSWER', accepted, value: effect.value, ends: effect.ends, reason: effect.reason });
                return;
            }
            case 'hide':
                // Deferred: the calendar that asked is still inside its own request, so it is torn down after that returns.
                queueMicrotask(() => {
                    if (alive) O.send({ type: 'HIDE_REQUEST' });
                });
                return;
        }
    }

    function runOpen(effect: OEffect): void {
        switch (effect.type) {
            case 'show':
                popover.show(effect.invoker ?? trigger);
                return;
            case 'hide':
                popover.hide();
                return;
            case 'attach-calendar':
                attachCalendarNow();
                return;
            case 'detach-calendar':
                calendar?.destroy();
                calendar = null;
                return;
            case 'closed':
                V.send({ type: 'CLOSED', placeholder: placeholder() });
                return;
        }
    }

    // ------------------------------------------------------------ owners
    O = createOwner(openMachine, { state: 'closed', context: { disabled: disabledNow() } }, {
        owner: 'date-range-picker-open',
        run: (effect) => runOpen(effect),
        commit: () => project(),
    });
    const initialValue = controlled ? coerceRange(initial.value) : coerceRange(initial.defaultValue);
    V = createOwner(valueMachine, {
        state: 'settled',
        context: { value: initialValue, ends: EMPTY_ENDPOINTS, picking: null, controlled, granularity: 'day' },
    }, {
        owner: 'date-range-picker-value',
        run: (effect) => runValue(effect),
        commit: () => undefined,
    });

    // ------------------------------------------------------------ children
    /** Start and end validation: the range's reversed message and the host's `validate`, on both endpoints. */
    const rangeValidate = (): string[] | true => {
        const value = V.snapshot.context.value;
        const messages: string[] = [];
        if (value && isReversed(value)) messages.push(rangeReversedFor(locale()));
        const custom = opts.validate?.(value);
        if (typeof custom === 'string') messages.push(custom);
        else if (Array.isArray(custom)) messages.push(...custom);
        return messages.length > 0 ? messages : true;
    };

    const fieldOptions = (name: Part): DateFieldOptions => ({
        value: shown()[name],
        defaultValue: coerceRange(opts.defaultValue)?.[name] ?? null,
        granularity: granularity(),
        hourCycle: opts.hourCycle,
        hideTimeZone: opts.hideTimeZone,
        shouldForceLeadingZeros: opts.shouldForceLeadingZeros,
        locale: opts.locale,
        timeZone: opts.timeZone,
        placeholderValue: placeholder(),
        minValue: coerce(opts.minValue),
        maxValue: coerce(opts.maxValue),
        isDateUnavailable: opts.isDateUnavailable ? (date: DateValue) => opts.isDateUnavailable!(toCalendarDate(date), null) : undefined,
        disabled: opts.disabled,
        readOnly: opts.readOnly,
        required: opts.required,
        invalid: opts.invalid,
        validate: rangeValidate,
        validationBehavior: opts.validationBehavior,
        generateParts: opts.generateParts,
        onValueRequest: (request: ValueRequest) => {
            lastDecision = true;
            V.send({ type: 'ENDPOINT', part: name, value: request.value, reason: request.reason, originalEvent: request.originalEvent });
            return lastDecision;
        },
        onViewChange: (change) => {
            opts.onViewChange?.({ part: name, view: change.view, revision: change.revision, reason: change.reason });
        },
    });

    const calendarOptions = (): RangeCalendarOptions => {
        const range = V.snapshot.context.picking ?? V.snapshot.context.value;
        const fallbackFocus = placeholder();
        return {
            value: range ? { start: range.start, end: range.end } : null,
            ...(range || !fallbackFocus ? {} : { defaultFocusedValue: fallbackFocus }),
            minValue: coerce(opts.minValue),
            maxValue: coerce(opts.maxValue),
            isDateUnavailable: opts.isDateUnavailable,
            allowsNonContiguousRanges: opts.allowsNonContiguousRanges,
            commitBehavior: opts.calendarCommitBehavior,
            disabled: opts.disabled,
            readOnly: opts.readOnly,
            invalid: invalidNow(),
            autoFocus: true,
            pageBehavior: opts.pageBehavior,
            firstDayOfWeek: opts.firstDayOfWeek,
            locale: opts.locale,
            timeZone: opts.timeZone,
            generateParts: opts.generateParts,
            onValueRequest: (request: RangeValueRequest) => {
                // The calendar is controlled: the picker answers through its own gate and then updates the calendar.
                if (!alive || O.snapshot.state !== 'open') return undefined;
                V.send({
                    type: 'CALENDAR',
                    value: request.value,
                    reason: request.reason,
                    shouldClose: shouldCloseNow(),
                    placeholder: placeholder(),
                    originalEvent: request.originalEvent,
                });
                return undefined;
            },
            onViewChange: (change) => {
                opts.onViewChange?.({ part: 'calendar', view: change.view, revision: change.revision, reason: change.reason });
            },
        } as RangeCalendarOptions;
    };

    function attachCalendarNow(): void {
        if (calendar) return;
        calendar = attachRangeCalendar(calendarEl, calendarOptions());
    }

    function syncChildren(): void {
        startHandle.update(fieldOptions('start'));
        endHandle.update(fieldOptions('end'));
        if (calendar) calendar.update(calendarOptions());
    }

    const popoverOptions = (): PopoverOptions => ({
        ...(opts.open !== undefined ? { open: opts.open } : {}),
        disabled: disabledNow(),
        triggerType: 'date-picker',
        popupType: 'dialog',
        nonModal: false,
        restoreFocus: true,
        initialFocus: 'none',
        triggerAction: 'toggle',
        triggerAttributes: true,
        keyboardDismissDisabled: false,
        defaultOpen: opts.defaultOpen,
        onOpenRequest: (request) => {
            const detail: DateRangePickerOpenRequest = request.originalEvent
                ? { value: request.value, reason: request.reason, originalEvent: request.originalEvent }
                : { value: request.value, reason: request.reason };
            return opts.onOpenRequest?.(detail) !== false;
        },
        onOpenChange: (open) => {
            if (!alive) return;
            O.send({ type: open ? 'OPEN_OBSERVED' : 'CLOSE_OBSERVED' });
            try {
                opts.onOpenChange?.(open);
            } catch (failure: unknown) {
                queueMicrotask(() => {
                    throw failure;
                });
            }
        },
    });

    // The fields and the popover own their parts; the picker composes them and attaches nothing else.
    startHandle = attachDateField(startField, fieldOptions('start'));
    life.defer(() => startHandle.destroy());
    endHandle = attachDateField(endField, fieldOptions('end'));
    life.defer(() => endHandle.destroy());
    popover = attachPopover(root, popoverOptions());
    life.defer(() => popover.destroy());
    life.attr(root, 'data-ui-root', 'date-range-picker');

    // ------------------------------------------------------------ projection
    function project(): void {
        if (!alive) return;
        const text = description ? descriptionText() : '';
        if (description) {
            if (!description.id) throw new Error('The date range picker description part requires a stable ID');
            setTextIfChanged(description, text);
        }
        if (!trigger.id) life.attr(trigger, 'id', generateId(doc, 'date-range-picker'));
        if (!dialog.id) life.attr(dialog, 'id', generateId(doc, 'date-range-picker'));
        if (!hostTriggerName) life.attr(trigger, 'aria-label', stringsFor(locale()).calendar);
        // The source names the trigger a dialog opener (useDateRangePicker.ts 212). The popover writes no haspopup for dialogs.
        life.attr(trigger, 'aria-haspopup', 'dialog');
        const labelIds = [label?.id];
        life.tokens(trigger, 'aria-labelledby', [trigger.id, ...labelIds]);
        life.tokens(dialog, 'aria-labelledby', [trigger.id, ...labelIds]);
        life.attr(group, 'role', 'group');
        life.attr(group, 'aria-disabled', disabledNow() ? 'true' : null);
        life.tokens(group, 'aria-labelledby', labelIds);
        const describedBy = description && text ? [description.id] : [];
        life.tokens(group, 'aria-describedby', describedBy);
        life.tokens(trigger, 'aria-describedby', describedBy);
        // Each endpoint is a named group, so the two editors are distinguishable to assistive technology.
        for (const [field, name] of [
            [startField, stringsFor(locale()).startDate],
            [endField, stringsFor(locale()).endDate],
        ] as const) {
            if (!field.hasAttribute('role')) life.attr(field, 'role', 'group');
            life.attr(field, 'aria-label', name);
        }
        projectTokens(life, root, [opts.disabled === true && 'disabled', opts.readOnly === true && 'readonly', invalidNow() && 'invalid']);
    }

    function descriptionText(): string {
        const value = V.snapshot.context.value;
        if (!value) return '';
        const range = formatRange(locale(), value, granularity(), { hideTimeZone: opts.hideTimeZone, hourCycle: opts.hourCycle });
        return selectedRangeSentence(locale(), range.start, range.end);
    }

    /** Writes the picker's text only when it changes; the host's own text comes back on destroy if the picker's text is still there. */
    function setTextIfChanged(el: HTMLElement, text: string): void {
        if (el.textContent !== text) {
            if (descriptionWritten === null) descriptionOriginal = el.textContent ?? '';
            el.textContent = text;
            descriptionWritten = text;
        }
    }

    // ------------------------------------------------------------ listeners on the group
    /** Group keyboard (useDatePickerGroup.ts): Alt+ArrowDown/Up opens, ArrowLeft/Right move between tabbables in DOM order. */
    const onGroupKey = (event: KeyboardEvent): void => {
        if (!alive || O.snapshot.state === 'open') return;
        if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            O.send({ type: 'OPEN_REQUEST', reason: 'command', invoker: trigger });
            return;
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const list = tabbables(group);
        const target = event.target as HTMLElement;
        const index = list.findIndex((el) => el === target || el.contains(target));
        if (index < 0) return;
        const rtl = getComputedStyle(group).direction === 'rtl';
        const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1;
        const next = list[index + step];
        if (next) {
            event.preventDefault();
            next.focus();
        }
    };

    /**
     * Focus the segment a press chooses (`focusLast`, useDatePickerGroup.ts 79-115), across both fields: the segment
     * before the clicked one, or the last segment; then back over a run of empty segments to the first of the run.
     */
    function focusLast(clicked: HTMLElement | null): void {
        const segments = [...group.querySelectorAll<HTMLElement>(SEGMENT)];
        if (segments.length === 0) return;
        const empty = (el: HTMLElement): boolean => (el.getAttribute('data-ui-state') ?? '').split(' ').includes('empty');
        let index = clicked ? segments.indexOf(clicked) - 1 : segments.length - 1;
        if (index < 0) index = segments.length - 1;
        while (index > 0 && empty(segments[index]!) && empty(segments[index - 1]!)) index -= 1;
        segments[index]?.focus();
    }
    const onGroupMouseDown = (event: MouseEvent): void => {
        if (!alive || event.button !== 0 || disabledNow()) return;
        if (trigger.contains(event.target as Node)) return;
        event.preventDefault();
        focusLast(event.target instanceof HTMLElement && event.target.matches(SEGMENT) ? event.target : null);
    };
    const onGroupPointerUp = (event: PointerEvent): void => {
        if (!alive || (event.pointerType !== 'touch' && event.pointerType !== 'pen') || disabledNow()) return;
        if (trigger.contains(event.target as Node)) return;
        focusLast(null);
    };
    life.listen(group, 'keydown', onGroupKey as EventListener);
    life.listen(group, 'mousedown', onGroupMouseDown as EventListener);
    life.listen(group, 'pointerup', onGroupPointerUp as EventListener);

    // Each field's invalid state is the picker's; a mutation observer keeps the picker's mirror current.
    const mirror = new MutationObserver(() => {
        if (alive) project();
    });
    mirror.observe(startField, { attributes: true, attributeFilter: ['data-ui-state'] });
    mirror.observe(endField, { attributes: true, attributeFilter: ['data-ui-state'] });
    life.observe(mirror);

    // ------------------------------------------------------------ start
    life.defer(() => {
        if (description && descriptionWritten !== null && description.textContent === descriptionWritten) {
            description.textContent = descriptionOriginal;
        }
    });
    O.send({ type: 'CONFIG', disabled: disabledNow() });
    V.send({ type: 'EXTERNAL', value: controlled ? initialValue : undefined, granularity: granularity() });
    if (isOpenNow()) O.send({ type: 'OPEN_OBSERVED' });
    project();
    life.defer(() => {
        alive = false;
        calendar?.destroy();
        calendar = null;
        O.stop();
        V.stop();
    });

    function update(next: DateRangePickerOptions): void {
        if (!alive) return;
        if ((next.value !== undefined) !== controlled) throw new TypeError('A date range picker cannot switch between controlled and uncontrolled value');
        if ((next.open !== undefined) !== openControlled) throw new TypeError('A date range picker cannot switch between controlled and uncontrolled open state');
        const nextValue = controlled ? coerceRange(next.value) : undefined;
        opts = next;
        O.send({ type: 'CONFIG', disabled: disabledNow() });
        V.send({ type: 'EXTERNAL', value: nextValue, granularity: granularity() });
        popover.update(popoverOptions());
        syncChildren();
        project();
    }

    const handle: DateRangePickerHandle = {
        update,
        refresh(argument) {
            if (!alive) return;
            const acknowledge = argument?.viewRevision === undefined ? undefined : { viewRevision: argument.viewRevision };
            if (!argument?.part || argument.part === 'start') startHandle.refresh(acknowledge);
            if (!argument?.part || argument.part === 'end') endHandle.refresh(acknowledge);
            if (!argument?.part) popover.refresh();
            if (!argument?.part || argument.part === 'calendar') calendar?.refresh(acknowledge);
            project();
        },
        destroy() {
            life.destroy();
        },
        show(invoker) {
            O.send({ type: 'OPEN_REQUEST', reason: 'command', invoker: invoker ?? null });
        },
        hide() {
            O.send({ type: 'HIDE_REQUEST' });
        },
        focus() {
            startHandle.focus();
        },
        get value() {
            return V?.snapshot.context.value ?? null;
        },
        get open() {
            return isOpenNow();
        },
    };
    return handle;
}

