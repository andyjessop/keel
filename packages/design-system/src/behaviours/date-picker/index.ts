/**
 * Date picker: a segmented date field, a trigger button and a popover that holds a calendar.
 * It composes four integrated families through their public exports: `attachDateField`
 * (the segments and the form value), `attachPopover` (visibility, placement, dismissal, focus
 * restoration), `attachCalendar` (the grid, attached while the popup is open) and the
 * `tabbables` helper. The picker adds the value ownership of `useDatePickerState.ts`, the
 * trigger and group keyboard rules of `useDatePickerGroup.ts` and `useDatePicker.ts`.
 *
 * Two flat owners (`machine.ts`): O the open lifecycle, V the accepted value and the draft.
 * This module has no top-level reference to `window`, `document` or `HTMLElement`.
 * Contract: docs/implementation/contracts/date-picker.md.
 */
import { generateId, lifetime, optionalPart, part } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { tabbables } from '../../internal/overlay';
import { projectTokens } from '../../internal/state';
import { attachCalendar, type CalendarHandle, type CalendarOptions, type DayOfWeekName, type PageBehavior } from '../calendar';
import { attachDateField, type DateFieldHandle, type DateFieldOptions, type ValueReason } from '../date-field';
import { type DateValue, coerceDateValue, toCalendarDate } from '../../internal/date';
import { attachPopover, type OpenReason, type PopoverHandle, type PopoverOptions } from '../popover';
import { openMachine, valueMachine, type OContext, type OEffect, type OEvent, type OState, type VContext, type VEffect, type VEvent, type VState } from './machine';
import { defaultGranularity, dateOf, hasTime, placeholderTime, type PickerGranularity } from './model';
import { selectedDateSentence, stringsFor } from './strings';

export type PickerValueReason = ValueReason | 'select' | 'close';
export interface DatePickerValueRequest {
    value: DateValue | null;
    iso: string;
    reason: PickerValueReason;
    originalEvent?: Event;
}
export interface DatePickerValueChange {
    value: DateValue | null;
    iso: string;
    reason: PickerValueReason;
}
export type DateInput = DateValue | string;

/** A request to open or close the popup. `value` is the requested visibility, as the popover reports it. */
export interface DatePickerOpenRequest {
    value: boolean;
    reason: OpenReason;
    originalEvent?: Event;
}

export interface DatePickerOptions {
    value?: DateInput | null;
    defaultValue?: DateInput | null;
    /** Controlled visibility intent (defined at attachment). Browser dismissal is not vetoable (popover contract 4). */
    open?: boolean;
    defaultOpen?: boolean;
    onOpenRequest?: (request: DatePickerOpenRequest) => boolean | void;
    shouldCloseOnSelect?: boolean | (() => boolean);
    placeholderValue?: DateInput | null;
    minValue?: DateInput | null;
    maxValue?: DateInput | null;
    isDateUnavailable?: (date: DateValue) => boolean;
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
    validate?: DateFieldOptions['validate'];
    validationBehavior?: 'native' | 'aria';
    generateParts?: boolean;
    onValueRequest?: (request: DatePickerValueRequest) => boolean | void;
    onValueChange?: (change: DatePickerValueChange) => void;
    onOpenChange?: (open: boolean) => void;
    /** A child's view descriptor (the field's segments or the calendar's grid), to be rendered by the host. */
    onViewChange?: (change: DatePickerViewChange) => void;
}

/** `ui-view-change` detail: the child's descriptor, its revision and reason, and which child it belongs to. */
export interface DatePickerViewChange {
    part: 'field' | 'calendar';
    view: unknown;
    revision: number;
    reason: string;
}

export interface DatePickerRefresh {
    /** Acknowledges a child's descriptor render. Required with `part`; ignored without it. */
    viewRevision?: number;
    /** The child whose descriptor the host rendered. Without it, every child is refreshed. */
    part?: 'field' | 'calendar';
}

export interface DatePickerHandle {
    update: (options: DatePickerOptions) => void;
    refresh: (argument?: DatePickerRefresh) => void;
    destroy: () => void;
    /** Opens the popup, as a command. Ignored when disabled or already open. */
    show: (invoker?: HTMLElement) => void;
    /** Closes the popup. Ignored when it is already closed. */
    hide: () => void;
    /** Moves focus to the first editable segment. */
    focus: () => void;
    readonly value: DateValue | null;
    /** Actual visibility of the popup, as the browser reports it. */
    readonly open: boolean;
}

/**
 * True when the markup the picker needs is present. This is a plain descendant query, not `owned()`:
 * once the date field and the calendar attach they are nested instances, and their own parts
 * (the segments container, the value input, the grid) are still required here.
 */
export function datePickerPartsComplete(root: HTMLElement): boolean {
    const has = (selector: string): boolean => root.querySelector(selector) !== null;
    return (
        has(':scope > [data-ui-part="group"] > [data-ui-part="field"] > [data-ui-part="input"]') &&
        has(':scope > [data-ui-part="group"] > [data-ui-part="field"] > [data-ui-part="value"]') &&
        has(':scope > [data-ui-part="group"] > [data-ui-part="trigger"]') &&
        has(':scope > [data-ui-part="popup"] > [data-ui-part="dialog"] > [data-ui-part="calendar"] [data-ui-part="grid"]')
    );
}

function coerce(value: DateInput | null | undefined): DateValue | null {
    return coerceDateValue(value) ?? null;
}

const SEGMENT = '[data-ui-part="segment"]';

export function attachDatePicker(root: HTMLElement, initial: DatePickerOptions = {}): DatePickerHandle {
    const life = lifetime(root, 'date-picker');
    const doc = root.ownerDocument;
    let group!: HTMLElement;
    let fieldEl!: HTMLElement;
    let trigger!: HTMLButtonElement;
    let popup!: HTMLElement;
    let dialog!: HTMLElement;
    let calendarEl!: HTMLElement;
    let label: HTMLElement | null = null;
    let description: HTMLElement | null = null;
    try {
        group = part(root, 'group');
        fieldEl = part(group, 'field');
        part(fieldEl, 'input');
        part(fieldEl, 'value');
        const t = part(group, 'trigger');
        if (!(t instanceof HTMLButtonElement)) throw new Error('The date picker trigger must be a native <button>');
        trigger = t;
        if (!group.contains(trigger)) throw new Error('The date picker trigger must be inside the group part');
        popup = part(root, 'popup');
        dialog = part(popup, 'dialog');
        calendarEl = part(popup, 'calendar');
        if (!calendarEl.querySelector('[data-ui-part="grid"]')) throw new Error('The date picker calendar part must contain a grid part');
        label = optionalPart(root, 'label');
        description = optionalPart(root, 'description');
        if (!popup.id) throw new Error('The date picker popup part requires a stable ID');
    } catch (failure: unknown) {
        life.destroy();
        throw failure;
    }

    // ------------------------------------------------------------ state held outside the machines
    let opts: DatePickerOptions = initial;
    const controlled = initial.value !== undefined;
    const openControlled = initial.open !== undefined;
    let alive = true;
    let fieldHandle!: DateFieldHandle;
    let popover!: PopoverHandle;
    let calendar: CalendarHandle | null = null;
    let O!: MachineOwner<OState, OContext, OEvent>;
    let V!: MachineOwner<VState, VContext, VEvent>;
    const hostTriggerName = trigger.hasAttribute('aria-label');
    let descriptionOriginal = '';
    let descriptionWritten: string | null = null;

    const locale = (): string => opts.locale ?? localeOf(root);
    const placeholder = (): DateValue | null => coerce(opts.placeholderValue);
    const granularity = (): PickerGranularity => opts.granularity ?? defaultGranularity(V?.snapshot.context.value ?? placeholder());
    const shownValue = (): DateValue | null => V.snapshot.context.value ?? V.snapshot.context.draft;
    const disabledNow = (): boolean => opts.disabled === true || opts.readOnly === true;
    const invalidNow = (): boolean => fieldEl.getAttribute('data-ui-state')?.split(' ').includes('invalid') ?? false;
    const isOpenNow = (): boolean => popup.matches(':popover-open');

    // ------------------------------------------------------------ requests
    /** The host's decision for one proposed value. Returns true when the commit may proceed. */
    function gate(value: DateValue | null, reason: PickerValueReason, originalEvent?: Event): boolean {
        const detail: DatePickerValueRequest = originalEvent
            ? { value, iso: value ? value.toString() : '', reason, originalEvent }
            : { value, iso: value ? value.toString() : '', reason };
        return (opts.onValueRequest?.(detail) ?? true) !== false;
    }

    function choose(date: DateValue): void {
        if (!alive || O.snapshot.state !== 'open') return;
        // Read the callback from the snapshot in force when the selection starts (source closure).
        const current = opts;
        const shouldClose = typeof current.shouldCloseOnSelect === 'function' ? current.shouldCloseOnSelect() : (current.shouldCloseOnSelect ?? true);
        V.send({
            type: 'CHOOSE',
            date,
            shouldClose,
            placeholder: placeholderTime(coerce(current.defaultValue) ?? coerce(current.placeholderValue)),
        });
    }

    // ------------------------------------------------------------ effects
    function runValue(effect: VEffect): void {
        switch (effect.type) {
            case 'commit': {
                if (!effect.value) {
                    opts.onValueChange?.({ value: null, iso: '', reason: effect.reason as PickerValueReason });
                    return;
                }
                opts.onValueChange?.({ value: effect.value, iso: effect.value.toString(), reason: effect.reason as PickerValueReason });
                return;
            }
            case 'sync':
                syncChildren();
                project();
                return;
            case 'ask': {
                const accepted = gate(effect.value, effect.reason as PickerValueReason);
                V.send({ type: 'ANSWER', value: effect.value, reason: effect.reason, accepted });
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
                V.send({ type: 'CLOSED', placeholder: placeholderTime(coerce(opts.defaultValue) ?? placeholder()) });
                return;
        }
    }

    // ------------------------------------------------------------ owners
    O = createOwner(openMachine, { state: 'closed', context: { disabled: disabledNow() } }, {
        owner: 'date-picker-open',
        run: (effect) => runOpen(effect),
        commit: () => project(),
    });
    V = createOwner(valueMachine, {
        state: 'settled',
        context: { value: controlled ? coerce(initial.value) : coerce(initial.defaultValue), draft: null, controlled, granularity: 'day' },
    }, {
        owner: 'date-picker-value',
        run: (effect) => runValue(effect),
        commit: () => undefined,
    });

    // ------------------------------------------------------------ children
    const fieldOptions = (): DateFieldOptions => ({
        value: V.snapshot.context.value,
        defaultValue: coerce(opts.defaultValue),
        granularity: granularity(),
        hourCycle: opts.hourCycle,
        hideTimeZone: opts.hideTimeZone,
        shouldForceLeadingZeros: opts.shouldForceLeadingZeros,
        locale: opts.locale,
        timeZone: opts.timeZone,
        placeholderValue: placeholder(),
        minValue: coerce(opts.minValue),
        maxValue: coerce(opts.maxValue),
        isDateUnavailable: opts.isDateUnavailable,
        disabled: opts.disabled,
        readOnly: opts.readOnly,
        required: opts.required,
        invalid: opts.invalid,
        validate: opts.validate,
        validationBehavior: opts.validationBehavior,
        generateParts: opts.generateParts,
        onValueRequest: (request) => {
            const accepted = gate(request.value, request.reason, request.originalEvent);
            V.send({ type: 'ANSWER', value: request.value, reason: request.reason, accepted });
            return accepted;
        },
        onViewChange: (change) => {
            opts.onViewChange?.({ part: 'field', view: change.view, revision: change.revision, reason: change.reason });
        },
    });

    const calendarOptions = (): CalendarOptions => {
        const shown = shownValue();
        const fallbackFocus = dateOf(placeholder());
        return {
            value: shown ? toCalendarDate(shown) : null,
            ...(shown || !fallbackFocus ? {} : { defaultFocusedValue: fallbackFocus }),
            minValue: coerce(opts.minValue),
            maxValue: coerce(opts.maxValue),
            isDateUnavailable: opts.isDateUnavailable as CalendarOptions['isDateUnavailable'],
            disabled: opts.disabled,
            readOnly: opts.readOnly,
            invalid: invalidNow(),
            autoFocus: true,
            pageBehavior: opts.pageBehavior,
            firstDayOfWeek: opts.firstDayOfWeek,
            locale: opts.locale,
            timeZone: opts.timeZone,
            generateParts: opts.generateParts,
            onValueRequest: (request) => {
                choose(request.date);
                return undefined;
            },
            onViewChange: (change) => {
                opts.onViewChange?.({ part: 'calendar', view: change.view, revision: change.revision, reason: change.reason });
            },
        };
    };

    function attachCalendarNow(): void {
        if (calendar) return;
        calendar = attachCalendar(calendarEl, calendarOptions());
    }

    function syncChildren(): void {
        fieldHandle.update(fieldOptions());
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
            const detail: DatePickerOpenRequest = request.originalEvent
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

    // The field and the popover own their parts; the picker composes them and attaches nothing else.
    fieldHandle = attachDateField(fieldEl, fieldOptions());
    life.defer(() => fieldHandle.destroy());
    popover = attachPopover(root, popoverOptions());
    life.defer(() => popover.destroy());
    life.attr(root, 'data-ui-root', 'date-picker');

    // ------------------------------------------------------------ projection
    function project(): void {
        if (!alive) return;
        const text = description ? descriptionText() : '';
        if (description) {
            if (!description.id) throw new Error('The date picker description part requires a stable ID');
            setTextIfChanged(description, text);
        }
        if (!trigger.id) life.attr(trigger, 'id', generateId(doc, 'date-picker'));
        if (!dialog.id) life.attr(dialog, 'id', generateId(doc, 'date-picker'));
        if (!hostTriggerName) life.attr(trigger, 'aria-label', stringsFor(locale()).calendar);
        // The source names the trigger a dialog opener (useDatePicker.ts 191). The popover writes no haspopup for dialogs (popover/index.ts 140-142).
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
        projectTokens(life, root, [opts.disabled === true && 'disabled', opts.readOnly === true && 'readonly', invalidNow() && 'invalid']);
    }

    function descriptionText(): string {
        const value = V.snapshot.context.value;
        if (!value) return '';
        return selectedDateSentence(locale(), formatDate(value));
    }

    function formatDate(value: DateValue): string {
        const zone = 'timeZone' in value ? (value as unknown as { timeZone: string }).timeZone : 'UTC';
        const fields: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric', timeZone: zone };
        if (hasTime(granularity())) {
            fields.hour = 'numeric';
            fields.minute = '2-digit';
            if (opts.hourCycle !== undefined) fields.hour12 = opts.hourCycle === 12;
            if ('timeZone' in value && !opts.hideTimeZone) fields.timeZoneName = 'short';
        }
        const date = 'toDate' in value ? (value as unknown as { toDate: (tz: string) => Date }).toDate(zone) : new Date();
        return new Intl.DateTimeFormat(locale(), fields).format(date);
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
    /** Group keyboard (useDatePickerGroup.ts): Alt+ArrowDown/Up opens, ArrowLeft/Right move between tabbables. */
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
     * Focus the segment a press chooses (`focusLast`, useDatePickerGroup.ts 79-115): the segment before the
     * clicked one, or the last segment; then back over a run of empty segments to the first of the run.
     */
    function focusLast(clicked: HTMLElement | null): void {
        const segments = [...fieldEl.querySelectorAll<HTMLElement>(SEGMENT)];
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

    // The field's invalid state is the picker's; a mutation observer keeps the picker's mirror current.
    const mirror = new MutationObserver(() => {
        if (alive) project();
    });
    mirror.observe(fieldEl, { attributes: true, attributeFilter: ['data-ui-state'] });
    life.observe(mirror);

    // ------------------------------------------------------------ start
    life.defer(() => {
        if (description && descriptionWritten !== null && description.textContent === descriptionWritten) {
            description.textContent = descriptionOriginal;
        }
    });
    O.send({ type: 'CONFIG', disabled: disabledNow() });
    V.send({ type: 'EXTERNAL', value: controlled ? coerce(initial.value) : undefined, granularity: granularity() });
    if (isOpenNow()) O.send({ type: 'OPEN_OBSERVED' });
    project();
    life.defer(() => {
        alive = false;
        calendar?.destroy();
        calendar = null;
        O.stop();
        V.stop();
    });

    function update(next: DatePickerOptions): void {
        if (!alive) return;
        if ((next.value !== undefined) !== controlled) throw new TypeError('A date picker cannot switch between controlled and uncontrolled value');
        if ((next.open !== undefined) !== openControlled) throw new TypeError('A date picker cannot switch between controlled and uncontrolled open state');
        opts = next;
        O.send({ type: 'CONFIG', disabled: disabledNow() });
        V.send({ type: 'EXTERNAL', value: controlled ? coerce(next.value) : undefined, granularity: granularity() });
        popover.update(popoverOptions());
        syncChildren();
        project();
    }

    const handle: DatePickerHandle = {
        update,
        refresh(argument) {
            if (!alive) return;
            const acknowledge = argument?.viewRevision === undefined ? undefined : { viewRevision: argument.viewRevision };
            if (!argument?.part || argument.part === 'field') fieldHandle.refresh(acknowledge);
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
            fieldHandle.focus();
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
