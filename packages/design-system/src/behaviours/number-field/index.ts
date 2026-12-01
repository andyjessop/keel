/**
 * NumberField: a text field (`../text-field`) whose text is an edit buffer, a
 * committed number that follows React Aria's rules, two native stepper buttons
 * (`../button`) and an optional group (`../group`).
 *
 * The edit buffer is the text-field's uncontrolled string. Each edit is judged
 * by the partial-number validator (source `onChange`, `useNumberField.ts`
 * 232-236). The committed number is held here, and changes only through the
 * request protocol (`onValueRequest`, then `onValueChange`). Parsing and
 * formatting come from `../../internal/locale` (`@internationalized/number`).
 * Stepping, snapping and the repeat timing are ported from the source (see
 * `numeric.ts` and the contract).
 *
 * The root carries `data-ui-root="number-field"`, written last (text-field and
 * form family writes come first, as in search-field). This module has no
 * top-level reference to `window`, `document` or `HTMLElement`, and imports no
 * element.
 */
import { attachButton, type ButtonHandle } from '../button';
import { generateId, lifetime, owned, part, optionalPart, unmodified } from '../../internal/controller';
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { localeOf, numberFormatter, numberParser } from '../../internal/locale';
import { attachTextField, type TextFieldHandle, textFieldStructure } from '../text-field';
import { reportHostError } from '../text-field/native';
import {
    canStepDown,
    canStepUp,
    clamp,
    effectiveStep,
    isNumber,
    nextStep,
    snapValueToStep,
} from './numeric';
import { fillLabel, numberFieldStrings } from './strings';
import type { NumberFieldHandle, NumberFieldOptions, NumberInputRequest, NumberValueReason, NumberValueRequest } from './types';

export type {
    NumberFieldHandle,
    NumberFieldOptions,
    NumberInputRequest,
    NumberValueChange,
    NumberValueReason,
    NumberValueRequest,
} from './types';
export { numberFieldStrings } from './strings';
export { clamp, snapValueToStep, handleDecimalOperation } from './numeric';

/** The structure identity the element compares: the text field's identity plus the steppers, group and status parts. */
export function numberFieldStructure(root: HTMLElement): readonly unknown[] {
    return [
        ...textFieldStructure(root),
        owned(root, '[data-ui-part="increment"]')[0] ?? null,
        owned(root, '[data-ui-part="decrement"]')[0] ?? null,
        owned(root, '[data-ui-part="increment"]').length,
        owned(root, '[data-ui-part="decrement"]').length,
        owned(root, '[data-ui-part="group"]')[0] ?? null,
        owned(root, '[data-ui-part="status"]')[0] ?? null,
    ];
}

const CALLBACKS = ['onValueRequest', 'onValueChange', 'onInputRequest'] as const;

function assertCallbacks(options: NumberFieldOptions): void {
    for (const name of CALLBACKS) {
        const value = (options as Record<string, unknown>)[name];
        if (value !== undefined && typeof value !== 'function') throw new TypeError(`Number field option ${name} must be a function`);
    }
}

/** The platform rules for the software keyboard, source `useNumberField.ts` 206-230. */
function inputModeFor(hasNegative: boolean, hasDecimals: boolean): string {
    const agent = globalThis.navigator?.userAgent ?? '';
    if (/iPhone/.test(agent)) {
        if (hasNegative) return 'text';
        if (hasDecimals) return 'decimal';
        return 'numeric';
    }
    if (/Android/.test(agent)) {
        if (hasNegative) return 'numeric';
        if (hasDecimals) return 'decimal';
        return 'numeric';
    }
    return 'numeric';
}

export function attachNumberField(root: HTMLElement, initial: NumberFieldOptions = {}): NumberFieldHandle {
    assertCallbacks(initial);
    const life = lifetime(root, 'number-field');
    let input: HTMLInputElement;
    let increment: HTMLElement | null;
    let decrement: HTMLElement | null;
    let group: HTMLElement | null;
    let status: HTMLElement | null;
    try {
        input = part<HTMLInputElement>(root, 'input');
        increment = optionalPart(root, 'increment');
        decrement = optionalPart(root, 'decrement');
        group = optionalPart(root, 'group');
        status = optionalPart(root, 'status');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    if (!input.hasAttribute('type')) life.attr(input, 'type', 'text');
    life.attr(input, 'autocomplete', 'off');
    life.attr(input, 'spellcheck', 'false');
    life.attr(input, 'autocorrect', 'off');
    life.attr(input, 'aria-roledescription', numberFieldStrings(localeOf(root)).numberField);

    const controlled = initial.value !== undefined;
    let current: NumberFieldOptions = initial;
    const locale = localeOf(root);
    const strings = () => numberFieldStrings(locale);

    // --- numeric model --------------------------------------------------------------
    const normalise = (value: number | null | undefined): number => {
        if (value === null || value === undefined || Number.isNaN(value)) return NaN;
        if (current.commitBehavior === 'validate') return value;
        return snapper(value);
    };
    const snapper = (value: number): number => {
        const { minValue, maxValue, step } = current;
        return step === undefined || Number.isNaN(step) ? clamp(value, minValue, maxValue) : snapValueToStep(value, minValue, maxValue, step);
    };
    let accepted = controlled ? NaN : normalise(initial.defaultValue ?? NaN);
    const initialAccepted = accepted;
    const committed = (): number => (controlled ? normalise(current.value) : accepted);

    const parserFor = () => numberParser(locale, current.formatOptions ?? {});
    const styleOf = (): string | undefined => numberFormatter(locale, current.formatOptions ?? {}).resolvedOptions().style;
    const stepValue = (): number => effectiveStep(current.step, styleOf());

    /** Format a number using the numbering system of the text it replaces (source `numberingSystem`, 169-176). */
    const formatWith = (value: number, text: string): string => {
        if (Number.isNaN(value)) return '';
        const system = text ? parserFor().getNumberingSystem(text) : undefined;
        const options = system ? { ...(current.formatOptions ?? {}), numberingSystem: system } : (current.formatOptions ?? {});
        return numberFormatter(locale, options).format(value);
    };
    const formatted = (value: number): string => formatWith(value, field?.value ?? '');
    const parse = (text: string): number => parserFor().parse(text);

    // --- native min, max and step validation (source useNativeValidation, 437-503) --------
    let numberInput: HTMLInputElement | null = null;
    const rangeMessage = (text: string): string[] | undefined => {
        if (current.commitBehavior !== 'validate' || text === '') return undefined;
        if (!numberInput) numberInput = root.ownerDocument.createElement('input');
        const { minValue, maxValue, step } = current;
        numberInput.type = 'number';
        numberInput.min = minValue !== undefined && !Number.isNaN(minValue) ? String(minValue) : '';
        numberInput.max = maxValue !== undefined && !Number.isNaN(maxValue) ? String(maxValue) : '';
        numberInput.step = step !== undefined && !Number.isNaN(step) ? String(step) : '';
        const value = parse(text);
        numberInput.value = Number.isNaN(value) ? '' : String(value);
        return numberInput.validity.valid || !numberInput.validationMessage ? undefined : [numberInput.validationMessage];
    };

    // --- owned stepper and group state (5.3) ----------------------------------------
    const setDisabled = (el: HTMLElement | null, disabled: boolean): void => {
        if (!el) return;
        if (disabled) life.attr(el, 'disabled', '');
        else life.restoreAttrs(el, ['disabled']);
    };
    const canStep = (direction: '+' | '-'): boolean => {
        const value = parse(field?.value ?? '');
        const { minValue, maxValue } = current;
        const step = stepValue();
        const can = direction === '+' ? canStepUp(value, minValue, maxValue, step) : canStepDown(value, minValue, maxValue, step);
        return !current.disabled && !current.readOnly && can;
    };

    // --- labels: the source's accessible names (useNumberField.ts 369-414) ----------
    const labelElement = (): HTMLElement | null => owned<HTMLElement>(root, '[data-ui-part="label"]')[0] ?? null;
    const fieldLabelText = (): string => {
        const own = root.getAttribute('aria-label');
        if (own) return own.trim();
        return labelElement()?.textContent?.trim() ?? '';
    };
    const projectStepperName = (el: HTMLElement, direction: 'increase' | 'decrease'): void => {
        const fieldLabel = fieldLabelText();
        const override = direction === 'increase' ? current.incrementLabel : current.decrementLabel;
        const label = labelElement();
        const labelled = !fieldLabel && label !== null && !root.hasAttribute('aria-label');
        if (override !== undefined) {
            life.attr(el, 'aria-label', override);
        } else {
            const text = strings()[direction];
            life.attr(el, 'aria-label', fillLabel(text, fieldLabel));
        }
        if (labelled && override === undefined) {
            if (!el.id) life.attr(el, 'id', generateId(root.ownerDocument, 'number-field'));
            const labelId = label!.id || generateId(root.ownerDocument, 'number-field');
            if (!label!.id) life.attr(label!, 'id', labelId);
            life.attr(el, 'aria-labelledby', `${el.id} ${labelId}`);
        } else {
            life.restoreAttrs(el, ['aria-labelledby']);
        }
    };

    // --- announcements: the status part is the live region (N-02) -----------------
    const announcer: Announcer | null = status ? createAnnouncer(life, status, 'assertive') : null;
    const spokenText = (value: number): string => {
        if (Number.isNaN(value)) return strings().empty;
        const formatter = numberFormatter(locale, { ...(current.formatOptions ?? {}), currencySign: undefined });
        return formatter.format(value).replace('-', '−');
    };
    const announceIfFocused = (value: number): void => {
        if (!announcer || !root.contains(root.ownerDocument.activeElement)) return;
        announcer.announce(spokenText(value));
    };

    // --- the edit buffer through text-field ----------------------------------------
    let field: TextFieldHandle | undefined;
    let alive = true;
    let incrementButton: ButtonHandle | undefined;
    let decrementButton: ButtonHandle | undefined;

    const emitValue = (value: number, reason: NumberValueReason, originalEvent?: Event): boolean => {
        const request: NumberValueRequest = { value, reason, ...(originalEvent ? { originalEvent } : {}) };
        let cancelled = false;
        try {
            cancelled = current.onValueRequest?.(request) === false;
        } catch (error: unknown) {
            reportHostError(root, error);
        }
        return !cancelled;
    };

    /** Set the committed number. Returns true when it changed and was accepted. */
    const applyValue = (next: number, reason: NumberValueReason, originalEvent?: Event): boolean => {
        const previous = committed();
        if (Object.is(next, previous)) return false;
        const accept = emitValue(next, reason, originalEvent);
        if (!accept) {
            // A refused change keeps the accepted number, and the text shows it again.
            writeText(formatted(committed()));
            return false;
        }
        if (controlled) {
            // The host owns the value: the text keeps showing the last accepted number until it updates the value.
            writeText(formatted(committed()));
            return true;
        }
        accepted = next;
        writeText(formatted(next));
        try {
            current.onValueChange?.({ value: next, reason });
        } catch (error: unknown) {
            reportHostError(root, error);
        }
        announceIfFocused(next);
        return true;
    };

    const writeText = (text: string): void => {
        if (field && field.value !== text) field.propose(text, 'command');
    };

    /** Commit the edit buffer (or `override`). Blur, Enter and whole-field paste all use this. */
    const commit = (override: string | undefined, originalEvent?: Event): void => {
        const text = override ?? (field?.value ?? '');
        if (text.length === 0) {
            applyValue(NaN, 'commit', originalEvent);
            return;
        }
        const parsed = parse(text);
        if (Number.isNaN(parsed)) {
            writeText(formatted(committed()));
            return;
        }
        const clampedValue = (current.commitBehavior ?? 'snap') === 'snap' ? snapper(parsed) : parsed;
        // Round-trip through the formatter so the committed number matches what is shown (source 231-232).
        const rounded = parse(formatWith(clampedValue, text));
        if (Object.is(rounded, committed())) {
            writeText(formatted(committed()));
            return;
        }
        applyValue(rounded, 'commit', originalEvent);
    };

    const step = (direction: '+' | '-', reason: NumberValueReason, originalEvent?: Event): void => {
        const parsed = parse(field?.value ?? '');
        const { minValue, maxValue } = current;
        const fallback = direction === '+' ? minValue : maxValue;
        const next = nextStep(direction, parsed, fallback, minValue, maxValue, stepValue());
        if (Object.is(next, committed())) {
            writeText(formatted(next));
            return;
        }
        applyValue(next, reason, originalEvent);
    };

    const onInputProposal = (value: string, reason: 'input' | 'composition', originalEvent?: Event): boolean => {
        if (!parserFor().isValidPartialNumber(value, current.minValue, current.maxValue)) return false;
        const request: NumberInputRequest = { value, reason, ...(originalEvent ? { originalEvent } : {}) };
        try {
            return current.onInputRequest?.(request) !== false;
        } catch (error: unknown) {
            reportHostError(root, error);
            return true;
        }
    };

    const fieldOptions = (options: NumberFieldOptions) => ({
        defaultValue: formatted(isNumber(options.defaultValue ?? NaN) ? (options.defaultValue as number) : NaN),
        disabled: options.disabled === true,
        readOnly: options.readOnly === true,
        required: options.required === true,
        invalid: options.invalid,
        validate: (text: string) => rangeMessage(text),
        validationBehavior: options.validationBehavior,
        onValueRequest: (request: { value: string; reason: string; originalEvent?: Event }): boolean => {
            if (request.reason === 'input' || request.reason === 'composition') {
                return onInputProposal(request.value, request.reason, request.originalEvent);
            }
            return true;
        },
        // A native reset is reported here as a change with reason 'reset' (text-field updates its accepted text silently).
        // The number follows in a later task, so the text-field's own notification is not re-entered (source useFormReset, 318).
        onValueChange: (change: { readonly value: string; readonly reason: string }) => {
            if (change.reason !== 'reset') return;
            life.task(() => {
                if (!alive) return;
                applyValue(isNumber(current.defaultValue ?? NaN) ? normalise(current.defaultValue) : initialAccepted, 'reset');
            });
        },
    });

    // Initial DOM text is the formatted accepted value (the edit buffer starts there).
    input.value = formatted(accepted);
    field = attachTextField(root, fieldOptions(initial));

    // --- steppers: native buttons with the button family's behaviour --------------------
    let repeatCancel: () => void = () => undefined;
    const stopRepeat = (): void => repeatCancel();
    let spinning = false;
    let touchUp = false;
    const schedule = (delay: number, direction: '+' | '-'): void => {
        repeatCancel();
        repeatCancel = life.timeout(() => {
                // The timer checks the accepted number, as the source does (useSpinButton.ts 165-197).
            const movable = direction === '+' ? current.maxValue === undefined || committed() < current.maxValue : current.minValue === undefined || committed() > current.minValue;
            if (!movable) return;
            spinning = true;
            step(direction, direction === '+' ? 'increment' : 'decrement');
            schedule(60, direction);
        }, delay);
    };
    const onPressPhase = (direction: '+' | '-', el: HTMLElement) => (detail: { phase: string; pointerType: string }) => {
        if (current.disabled || current.readOnly) return;
        if (detail.phase === 'start') {
            // A pointer press moves focus to the input, so the software keyboard stays up. Touch keeps focus on the button (source 355-367).
            if (root.ownerDocument.activeElement !== input) {
                if (detail.pointerType === 'mouse') input.focus();
                else el.focus();
            }
            spinning = false;
            touchUp = false;
            if (detail.pointerType !== 'touch' && detail.pointerType !== 'pen') {
                step(direction, direction === '+' ? 'increment' : 'decrement');
                schedule(400, direction);
            } else {
                schedule(600, direction);
            }
        } else if (detail.phase === 'up') {
            if (detail.pointerType === 'touch' || detail.pointerType === 'pen') touchUp = true;
            stopRepeat();
        } else if (detail.phase === 'end') {
            stopRepeat();
            if ((detail.pointerType === 'touch' || detail.pointerType === 'pen') && !spinning && touchUp) {
                step(direction, direction === '+' ? 'increment' : 'decrement');
            }
            touchUp = false;
        }
    };
    const buttonRoot = (el: HTMLElement | null, direction: '+' | '-') =>
        el
            ? attachButton(el as HTMLButtonElement, {
                  excludeFromTabOrder: true,
                  preventFocusOnPress: true,
                  onPressPhase: onPressPhase(direction, el),
              })
            : undefined;
    try {
        incrementButton = buttonRoot(increment, '+');
        decrementButton = buttonRoot(decrement, '-');
    } catch (error: unknown) {
        incrementButton?.destroy();
        decrementButton?.destroy();
        field.destroy();
        life.destroy();
        throw error;
    }

    const hasNegative = (): boolean => current.minValue === undefined || Number.isNaN(current.minValue) || current.minValue < 0;
    const hasDecimals = (): boolean => {
        const max = numberFormatter(locale, current.formatOptions ?? {}).resolvedOptions().maximumFractionDigits ?? 0;
        return max > 0;
    };
    // The group element is a plain wrapper, not an attachGroup instance: attachGroup marks it as a nested
    // instance root, which would stop the field from owning the input inside it (see the contract, N-07).
    const projectGroup = (): void => {
        if (!group) return;
        life.attr(group, 'role', 'group');
        if (current.disabled) life.attr(group, 'aria-disabled', 'true');
        else life.restoreAttrs(group, ['aria-disabled']);
        if (current.invalid) life.attr(group, 'aria-invalid', 'true');
        else life.restoreAttrs(group, ['aria-invalid']);
    };
    const project = (): void => {
        projectGroup();
        const editable = !current.disabled && !current.readOnly;
        setDisabled(increment, !canStep('+') || !editable);
        setDisabled(decrement, !canStep('-') || !editable);
        incrementButton?.refresh();
        decrementButton?.refresh();
        if (increment) projectStepperName(increment, 'increase');
        if (decrement) projectStepperName(decrement, 'decrease');
        life.attr(input, 'inputmode', inputModeFor(hasNegative(), hasDecimals()));
    };
    project();
    // A stepper's disabled state tracks the state of the edit buffer, so refresh it on every edit (source canIncrement is derived).
    life.listen(input, 'input', () => project());

    // --- events on the input ----------------------------------------------------------
    life.listen(input, 'blur', () => {
        const before = input.value;
        commit(undefined);
        if (announcer && input.value !== before) announcer.announce(spokenText(committed()));
    });
    life.listen(input, 'keydown', (event) => {
        const key = event as KeyboardEvent;
        if (current.disabled || current.readOnly) return;
        if (!unmodified(key) || key.shiftKey) return;
        switch (key.key) {
            case 'ArrowUp':
            case 'PageUp':
                step('+', 'increment', key);
                break;
            case 'ArrowDown':
            case 'PageDown':
                step('-', 'decrement', key);
                break;
            case 'Home':
                if (current.minValue !== undefined && !Number.isNaN(current.minValue)) applyValue(current.minValue, 'decrement-to-min', key);
                break;
            case 'End':
                if (current.maxValue !== undefined && !Number.isNaN(current.maxValue)) {
                    applyValue(snapValueToStep(current.maxValue, current.minValue, current.maxValue, stepValue()), 'increment-to-max', key);
                }
                break;
            case 'Enter':
                commit(undefined, key);
                return;
            default:
                return;
        }
        key.preventDefault();
        key.stopPropagation();
    });
    life.listen(input, 'paste', (event) => {
        const paste = event as ClipboardEvent;
        if ((input.selectionEnd ?? -1) - (input.selectionStart ?? 0) !== input.value.length) return;
        paste.preventDefault();
        commit(paste.clipboardData?.getData?.('text/plain')?.trim() ?? '', paste);
    });
    // The wheel steps only while the field has focus and is editable (useNumberField.ts 202-204; useScrollWheel.ts 27-37).
    life.listen(
        input,
        'wheel',
        (event) => {
            const wheel = event as WheelEvent;
            if (current.wheelDisabled || current.disabled || current.readOnly || !root.matches(':focus-within')) return;
            if (wheel.ctrlKey) return;
            wheel.preventDefault();
            wheel.stopPropagation();
            if (Math.abs(wheel.deltaY) <= Math.abs(wheel.deltaX)) return;
            if (wheel.deltaY > 0) step('+', 'increment', wheel);
            else if (wheel.deltaY < 0) step('-', 'decrement', wheel);
        },
        { passive: false },
    );
    // A lost pointer ends a touch repeat without stepping (source onPointerCancel, 157-160).
    life.listen(root.ownerDocument.defaultView ?? globalThis, 'pointercancel', () => stopRepeat(), { capture: true });

    life.attr(root, 'data-ui-root', 'number-field');

    return {
        update(options) {
            assertCallbacks(options);
            if ((options.value !== undefined) !== controlled) throw new TypeError('A number field cannot switch between controlled and uncontrolled');
            if (!field) return;
            current = options;
            field.update(fieldOptions(options));
            if (options.disabled || options.readOnly) stopRepeat();
            if (controlled) writeText(formatted(committed()));
            project();
        },
        refresh() {
            field?.refresh();
            project();
        },
        destroy() {
            alive = false;
            stopRepeat();
            incrementButton?.destroy();
            decrementButton?.destroy();
            field?.destroy();
            life.destroy();
        },
        focus(options) {
            input.focus(options);
        },
        get value() {
            return committed();
        },
        get text() {
            return field?.value ?? '';
        },
        validation() {
            return field!.validation();
        },
    };
}
