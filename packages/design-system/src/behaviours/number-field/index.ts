/**
 * NumberField: a text field (`../text-field`) whose text is an edit buffer, a
 * committed number that follows React Aria's rules, and two native stepper
 * buttons (`../button`). The two flat machines in `machine.ts` own the
 * committed number and the press-and-hold repeat. This module reads the DOM,
 * builds the facts the machines need, and performs their effects.
 *
 * The visible input carries no `name`. The controller creates a hidden input
 * that carries the host's `name` and `form` and the numeric value, as the
 * source's hidden input does (`NumberField.tsx` 193-201). Both are restored on
 * destroy. Announcements go to the host's optional `status` part through the
 * shared `createAnnouncer`, at the points where the source calls `announce`
 * (`useNumberField.ts` 142, `useSpinButton.ts` 153). Without the part nothing is
 * announced and nothing is created, as calendar does.
 *
 * The root carries `data-ui-root="number-field"`, written last. This module
 * has no top-level reference to `window`, `document` or `HTMLElement`, and
 * imports no element.
 */
import { attachButton, type ButtonHandle } from '../button';
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { generateId, lifetime, optionalPart, owned, part, unmodified } from '../../internal/controller';
import { createOwner, type MachineOwner } from '../../internal/machine';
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
import {
    numberEditorMachine,
    stepperRepeatMachine,
    type EditorContext,
    type EditorEffect,
    type EditorEvent,
    type RepeatContext,
    type RepeatEffect,
    type RepeatEvent,
} from './machine';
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

/** The structure identity the element compares: the text field's identity plus the steppers and the group part. */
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

/** The software keyboard rules for the platform (source `useNumberField.ts` 206-230). */
function inputModeFor(hasNegative: boolean, hasDecimals: boolean): string {
    const agent = globalThis.navigator?.userAgent ?? '';
    if (/iPhone/.test(agent)) {
        if (hasNegative) return 'text';
        if (hasDecimals) return 'decimal';
        return 'numeric';
    }
    if (/Android/.test(agent)) {
        if (hasDecimals && !hasNegative) return 'decimal';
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
    const doc = root.ownerDocument;
    if (!input.hasAttribute('type')) life.attr(input, 'type', 'text');
    life.attr(input, 'autocomplete', 'off');
    life.attr(input, 'spellcheck', 'false');
    life.attr(input, 'autocorrect', 'off');
    const locale = localeOf(root);
    life.attr(input, 'aria-roledescription', numberFieldStrings(locale).numberField);

    // --- submission: the host's name and form move to a controller-owned hidden input (N-01, P-1) ----------
    const hostName = input.getAttribute('name');
    const hostForm = input.getAttribute('form');
    life.attr(input, 'name', null);
    let hidden: HTMLInputElement | null = null;
    if (hostName) {
        hidden = doc.createElement('input');
        hidden.type = 'hidden';
        hidden.name = hostName;
        if (hostForm) hidden.setAttribute('form', hostForm);
        hidden.setAttribute('data-ui-generated', 'number-field');
        root.append(hidden);
        life.defer(() => hidden?.remove());
    }

    // --- the announcer: the host's status part, assertive (useNumberField.ts 142, useSpinButton.ts 153).
    // Absent means no announcement, as calendar does (calendar/index.ts 208-211).
    const announcer: Announcer | undefined = status ? createAnnouncer(life, status, 'assertive') : undefined;

    const controlled = initial.value !== undefined;
    let current: NumberFieldOptions = initial;
    const strings = () => numberFieldStrings(locale);

    // --- numeric model: the rules that are not owned by a machine ------------------
    const snapper = (value: number): number => {
        const { minValue, maxValue, step } = current;
        return step === undefined || Number.isNaN(step) ? clamp(value, minValue, maxValue) : snapValueToStep(value, minValue, maxValue, step);
    };
    const normalise = (value: number | null | undefined): number => {
        if (value === null || value === undefined || Number.isNaN(value)) return NaN;
        return current.commitBehavior === 'validate' ? value : snapper(value);
    };
    const parserFor = () => numberParser(locale, current.formatOptions ?? {});
    const styleOf = (): string | undefined => numberFormatter(locale, current.formatOptions ?? {}).resolvedOptions().style;
    const stepValue = (): number => effectiveStep(current.step, styleOf());
    const parse = (text: string): number => parserFor().parse(text);

    /** Format with the numbering system of the text it replaces (source 169-176). */
    const formatWith = (value: number, text: string): string => {
        if (Number.isNaN(value)) return '';
        const system = text ? parserFor().getNumberingSystem(text) : undefined;
        const options = system ? { ...(current.formatOptions ?? {}), numberingSystem: system } : (current.formatOptions ?? {});
        return numberFormatter(locale, options).format(value);
    };
    const formatted = (value: number): string => formatWith(value, field?.value ?? '');
    const spokenText = (value: number): string => {
        if (Number.isNaN(value)) return strings().empty;
        return numberFormatter(locale, { ...(current.formatOptions ?? {}), currencySign: undefined }).format(value).replace('-', '−');
    };

    /** The number a commit of `text` would produce, or null when the text cannot be parsed (source 211-241). */
    const commitTarget = (text: string): number | null => {
        if (text.length === 0) return NaN;
        const parsed = parse(text);
        if (Number.isNaN(parsed)) return null;
        const clamped = (current.commitBehavior ?? 'snap') === 'snap' ? snapper(parsed) : parsed;
        // Round-trip through the formatter so the committed number matches what is shown (source 231-232).
        return parse(formatWith(clamped, text));
    };

    /** The next value for one step from the edit buffer (source safeNextStep, 243-266). */
    const nextFromBuffer = (direction: '+' | '-'): number => {
        const { minValue, maxValue } = current;
        const parsed = parse(field?.value ?? '');
        return nextStep(direction, parsed, direction === '+' ? minValue : maxValue, minValue, maxValue, stepValue());
    };

    const canStep = (direction: '+' | '-'): boolean => {
        const value = parse(field?.value ?? '');
        const { minValue, maxValue } = current;
        const step = stepValue();
        const can = direction === '+' ? canStepUp(value, minValue, maxValue, step) : canStepDown(value, minValue, maxValue, step);
        return !current.disabled && !current.readOnly && can;
    };

    // --- DOM projections --------------------------------------------------------------
    const setDisabled = (el: HTMLElement | null, disabled: boolean): void => {
        if (!el) return;
        if (disabled) life.attr(el, 'disabled', '');
        else life.restoreAttrs(el, ['disabled']);
    };
    const labelElement = (): HTMLElement | null => owned<HTMLElement>(root, '[data-ui-part="label"]')[0] ?? null;
    const fieldLabelText = (): string => {
        const own = root.getAttribute('aria-label');
        if (own) return own.trim();
        return labelElement()?.textContent?.trim() ?? '';
    };
    /** Stepper names: the source's `aria-label` and `aria-labelledby` rules (useNumberField.ts 369-414). */
    const projectStepper = (el: HTMLElement, direction: 'increase' | 'decrease', override: string | undefined): void => {
        const fieldLabel = fieldLabelText();
        const label = labelElement();
        const labelled = !fieldLabel && label !== null && !root.hasAttribute('aria-label');
        life.attr(el, 'aria-label', override !== undefined ? override : fillLabel(strings()[direction], fieldLabel));
        if (labelled && override === undefined) {
            if (!el.id) life.attr(el, 'id', generateId(doc, 'number-field'));
            if (!label!.id) life.attr(label!, 'id', generateId(doc, 'number-field'));
            life.attr(el, 'aria-labelledby', `${el.id} ${label!.id}`);
        } else {
            life.restoreAttrs(el, ['aria-labelledby']);
        }
    };

    // --- text field: the edit buffer ---------------------------------------------------
    let field: TextFieldHandle | undefined;
    let alive = true;
    let incrementButton: ButtonHandle | undefined;
    let decrementButton: ButtonHandle | undefined;
    let editor: MachineOwner<'resting' | 'detached', EditorContext, EditorEvent>;
    let repeat: MachineOwner<'idle' | 'pressed' | 'repeating' | 'detached', RepeatContext, RepeatEvent>;

    const writeText = (text: string): void => {
        if (field && field.value !== text) field.propose(text, 'command');
    };
    const syncHidden = (): void => {
        if (!hidden) return;
        const value = parse(field?.value ?? '');
        const next = Number.isNaN(value) ? '' : String(value);
        if (hidden.value !== next) hidden.value = next;
        hidden.disabled = current.disabled === true;
        if (hostForm) hidden.setAttribute('form', hostForm);
    };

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
        // A native reset is reported here as a change with reason 'reset'. The number follows in a later task (source useFormReset, 318).
        onValueChange: (change: { readonly value: string; readonly reason: string }) => {
            if (change.reason !== 'reset') return;
            life.task(() => {
                if (!alive) return;
                const target = isNumber(current.defaultValue ?? NaN) ? normalise(current.defaultValue) : initialAccepted;
                editor.send({ type: 'COMMIT', reason: 'reset', target });
            });
        },
    });

    // --- native min, max and step validity (source useNativeValidation, 437-503) -------------
    let numberInput: HTMLInputElement | null = null;
    const rangeMessage = (text: string): string[] | undefined => {
        if (current.commitBehavior !== 'validate' || text === '') return undefined;
        if (!numberInput) numberInput = doc.createElement('input');
        const { minValue, maxValue, step } = current;
        numberInput.type = 'number';
        numberInput.min = minValue !== undefined && !Number.isNaN(minValue) ? String(minValue) : '';
        numberInput.max = maxValue !== undefined && !Number.isNaN(maxValue) ? String(maxValue) : '';
        numberInput.step = step !== undefined && !Number.isNaN(step) ? String(step) : '';
        const value = parse(text);
        numberInput.value = Number.isNaN(value) ? '' : String(value);
        return numberInput.validity.valid || !numberInput.validationMessage ? undefined : [numberInput.validationMessage];
    };

    const initialAccepted = controlled ? normalise(initial.value) : normalise(initial.defaultValue ?? NaN);
    input.value = formatted(initialAccepted);
    field = attachTextField(root, fieldOptions(initial));

    // --- the number editor and the stepper repeat, both on machines (contract 6) ---------------
    const committedNumber = (): number => editor.snapshot.context.committed;
    const movable = (direction: '+' | '-'): boolean => {
        const value = committedNumber();
        // Source stepUpEvent / stepDownEvent: a NaN value keeps stepping (useSpinButton.ts 165-197).
        if (direction === '+') return current.maxValue === undefined || Number.isNaN(current.maxValue) || Number.isNaN(value) || value < current.maxValue;
        return current.minValue === undefined || Number.isNaN(current.minValue) || Number.isNaN(value) || value > current.minValue;
    };

    let timerCancel: () => void = () => undefined;
    const runEditor = (effect: EditorEffect, self: MachineOwner<'resting' | 'detached', EditorContext, EditorEvent>): void => {
        switch (effect.type) {
            case 'request': {
                const cancelled = !emitValue(effect.value, effect.reason, effect.originalEvent);
                if (self.alive) self.send({ type: 'REQUESTED', id: effect.id, cancelled });
                return;
            }
            case 'text':
                writeText(formatted(effect.value));
                syncHidden();
                return;
            case 'accepted':
                try {
                    current.onValueChange?.({ value: effect.value, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                if (announcer && root.contains(doc.activeElement)) announcer.announce(spokenText(effect.value));
                return;
            case 'hidden':
                syncHidden();
                return;
            default:
                return;
        }
    };
    const runRepeat = (effect: RepeatEffect, self: MachineOwner<'idle' | 'pressed' | 'repeating' | 'detached', RepeatContext, RepeatEvent>): void => {
        switch (effect.type) {
            case 'step':
                editor.send({
                    type: 'STEP',
                    reason: effect.direction === '+' ? 'increment' : 'decrement',
                    next: nextFromBuffer(effect.direction),
                });
                return;
            case 'schedule': {
                timerCancel();
                timerCancel = life.timeout(() => {
                    if (self.alive) self.send({ type: 'TICK', generation: effect.generation, movable: movable(effect.direction) });
                }, effect.delay);
                return;
            }
            case 'cancel':
                timerCancel();
                timerCancel = () => undefined;
                return;
            default:
                return;
        }
    };

    editor = createOwner(
        numberEditorMachine,
        { state: 'resting', context: { controlled, committed: initialAccepted, pending: null, nextId: 1 } },
        { owner: 'number-field', commit() {}, run: runEditor },
    );
    repeat = createOwner(
        stepperRepeatMachine,
        { state: 'idle', context: { direction: null, spinning: false, touchUp: false, generation: 0 } },
        { owner: 'number-field', commit() {}, run: runRepeat },
    );
    life.defer(() => {
        repeat.stop();
        editor.stop();
    });

    // --- steppers: native buttons with the button family's behaviour -----------------------------
    const onPress = (direction: '+' | '-', el: HTMLElement) => (detail: { phase: string; pointerType: string }) => {
        if (current.disabled || current.readOnly) return;
        if (detail.phase === 'start') {
            // A pointer press moves focus into the input, so the software keyboard stays up. Touch keeps focus on the button (source 355-367).
            if (doc.activeElement !== input) {
                if (detail.pointerType === 'mouse') input.focus();
                else el.focus();
            }
            repeat.send({ type: 'PRESS', direction, touch: detail.pointerType === 'touch' });
        } else if (detail.phase === 'up') {
            repeat.send({ type: 'RELEASE', touch: detail.pointerType === 'touch' });
        } else if (detail.phase === 'end') {
            repeat.send({ type: 'END', touch: detail.pointerType === 'touch' });
        }
    };
    try {
        incrementButton = increment ? attachButton(increment as HTMLButtonElement, { excludeFromTabOrder: true, preventFocusOnPress: true, onPressPhase: onPress('+', increment) }) : undefined;
        decrementButton = decrement ? attachButton(decrement as HTMLButtonElement, { excludeFromTabOrder: true, preventFocusOnPress: true, onPressPhase: onPress('-', decrement) }) : undefined;
    } catch (error: unknown) {
        incrementButton?.destroy();
        decrementButton?.destroy();
        field.destroy();
        life.destroy();
        throw error;
    }

    const hasNegative = (): boolean => current.minValue === undefined || Number.isNaN(current.minValue) || current.minValue < 0;
    const hasDecimals = (): boolean => (numberFormatter(locale, current.formatOptions ?? {}).resolvedOptions().maximumFractionDigits ?? 0) > 0;

    /** Source groupProps (useNumberField.ts 416-422): role, aria-disabled as given, aria-invalid only when invalid. */
    const projectGroup = (): void => {
        if (!group) return;
        life.attr(group, 'role', 'group');
        if (current.disabled === undefined) life.restoreAttrs(group, ['aria-disabled']);
        else life.attr(group, 'aria-disabled', String(current.disabled));
        if (field?.validation().isInvalid) life.attr(group, 'aria-invalid', 'true');
        else life.restoreAttrs(group, ['aria-invalid']);
    };
    const project = (): void => {
        const editable = !current.disabled && !current.readOnly;
        setDisabled(increment, !canStep('+') || !editable);
        setDisabled(decrement, !canStep('-') || !editable);
        incrementButton?.refresh();
        decrementButton?.refresh();
        if (increment) projectStepper(increment, 'increase', current.incrementLabel);
        if (decrement) projectStepper(decrement, 'decrease', current.decrementLabel);
        projectGroup();
        life.attr(input, 'inputmode', inputModeFor(hasNegative(), hasDecimals()));
    };
    project();
    syncHidden();

    // --- events on the input ----------------------------------------------------------------
    life.listen(input, 'input', () => {
        editor.send({ type: 'INPUT' });
        project();
    });
    life.listen(input, 'blur', () => {
        const before = input.value;
        editor.send({ type: 'COMMIT', reason: 'commit', target: commitTarget(field?.value ?? '') });
        if (input.value !== before) announcer?.announce(input.value);
    });
    const stepFromKey = (direction: '+' | '-', key: KeyboardEvent): void => {
        editor.send({ type: 'STEP', reason: direction === '+' ? 'increment' : 'decrement', next: nextFromBuffer(direction), originalEvent: key });
    };
    life.listen(input, 'keydown', (event) => {
        const key = event as KeyboardEvent;
        if (current.disabled || current.readOnly) return;
        if (!unmodified(key) || key.shiftKey) return;
        switch (key.key) {
            case 'ArrowUp':
            case 'PageUp':
                stepFromKey('+', key);
                break;
            case 'ArrowDown':
            case 'PageDown':
                stepFromKey('-', key);
                break;
            case 'Home':
                if (current.minValue !== undefined && !Number.isNaN(current.minValue)) {
                    editor.send({ type: 'STEP', reason: 'decrement-to-min', next: current.minValue, originalEvent: key });
                }
                break;
            case 'End':
                if (current.maxValue !== undefined && !Number.isNaN(current.maxValue)) {
                    editor.send({ type: 'STEP', reason: 'increment-to-max', next: snapValueToStep(current.maxValue, current.minValue, current.maxValue, stepValue()), originalEvent: key });
                }
                break;
            case 'Enter':
                // Enter commits and does not prevent the native submission (source 258-271).
                editor.send({ type: 'COMMIT', reason: 'commit', target: commitTarget(field?.value ?? ''), originalEvent: key });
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
        const text = paste.clipboardData?.getData?.('text/plain')?.trim() ?? '';
        editor.send({ type: 'COMMIT', reason: 'commit', target: commitTarget(text), originalEvent: paste });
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
            if (wheel.deltaY > 0) stepFromKey('+', wheel as unknown as KeyboardEvent);
            else if (wheel.deltaY < 0) stepFromKey('-', wheel as unknown as KeyboardEvent);
        },
        { passive: false },
    );
    life.listen(doc.defaultView ?? globalThis, 'pointercancel', () => repeat.send({ type: 'CANCEL' }), { capture: true });

    life.attr(root, 'data-ui-root', 'number-field');

    return {
        update(options) {
            assertCallbacks(options);
            if ((options.value !== undefined) !== controlled) throw new TypeError('A number field cannot switch between controlled and uncontrolled');
            if (!field || !alive) return;
            const formatChanged = JSON.stringify(current.formatOptions ?? {}) !== JSON.stringify(options.formatOptions ?? {});
            current = options;
            field.update(fieldOptions(options));
            if (options.disabled || options.readOnly) repeat.send({ type: 'CANCEL' });
            editor.send({
                type: 'OPTIONS',
                controlled,
                committed: controlled ? normalise(options.value) : committedNumber(),
                formatChanged,
            });
            project();
            syncHidden();
        },
        refresh() {
            field?.refresh();
            project();
        },
        destroy() {
            if (!alive) return;
            alive = false;
            timerCancel();
            repeat.send({ type: 'DESTROY' });
            editor.send({ type: 'DESTROY' });
            incrementButton?.destroy();
            decrementButton?.destroy();
            field?.destroy();
            life.destroy();
        },
        focus(options) {
            input.focus(options);
        },
        get value() {
            return committedNumber();
        },
        get text() {
            return field?.value ?? '';
        },
        validation() {
            return field!.validation();
        },
    };
}
