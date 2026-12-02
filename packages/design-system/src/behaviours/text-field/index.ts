/**
 * TextField: a native `<input>` or `<textarea>` with a label, description and
 * error (the form family's parts), a controlled or uncontrolled string value
 * with a cancelable request protocol, an IME composition guard, caret
 * reconciliation and field validation through the form family's `attachField`.
 *
 * The native control is the editor and the edit buffer. The controller never
 * reformats partial text and never writes the control unless it differs from
 * the accepted string. Flat machine `text-field` (see `machine.ts`) owns the
 * value channel; the form family's `field` machine owns validation display.
 * This module has no top-level reference to `window`, `document` or
 * `HTMLElement` and imports no element.
 */
import { lifetime, owned, part } from '../../internal/controller';
import { formOf, observeFormReset } from '../../internal/field';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import { attachField, type FieldHandle } from '../form';
import { observeFormValidation } from '../form';
import {
    type Ctx,
    effectiveBehaviour,
    initialContext,
    type Proposal,
    textFieldMachine,
    type TextFieldEffect,
    type TextFieldEvent,
    type TextFieldState,
} from './machine';
import { applySelection, assertTextFieldOptions, controlProblem, isTextFieldControl, readSelection, reportHostError, type TextControl } from './native';
import type { TextFieldHandle, TextFieldOptions, ValidationBehavior, ValidationResult } from './types';

export { isTextFieldControl };
export type {
    TextFieldHandle,
    TextFieldOptions,
    TextFieldReason,
    TextFieldValueChange,
    ProposeReason,
    TextFieldValueRequest,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
} from './types';

/** The structure identity the element compares: the input part, whether it is supported, and whether an optional part is duplicated. */
export function textFieldStructure(root: HTMLElement): readonly unknown[] {
    const inputs = owned(root, '[data-ui-part="input"]');
    const input = inputs[0] ?? null;
    const duplicated = ['label', 'description', 'error'].some((name) => owned(root, `[data-ui-part="${name}"]`).length > 1);
    return [input, input ? isTextFieldControl(input) : false, duplicated];
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

export function attachTextField(root: HTMLElement, initial: TextFieldOptions = {}): TextFieldHandle {
    assertTextFieldOptions(initial);
    const life = lifetime(root, 'text-field');
    let control: TextControl;
    try {
        const found = part(root, 'input');
        const problem = controlProblem(found);
        if (problem) throw new Error(problem);
        control = found as TextControl;
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const hostDefault = control.defaultValue;
    const controlled = initial.value !== undefined;
    let owner!: MachineOwner<TextFieldState, Ctx, TextFieldEvent>;
    let field: FieldHandle<string> | undefined;

    // --- owned native writes (5.3) ---------------------------------------------------
    const own = (name: string, value: string | null): void => {
        if (value !== null) life.attr(control, name, value);
        else life.restoreAttrs(control, [name]);
    };
    let wroteDefault = false;
    let lastDefault = '';
    const restoreDefault = (): void => {
        if (wroteDefault && control.defaultValue === lastDefault) control.defaultValue = hostDefault;
        wroteDefault = false;
    };
    const project = (c: Ctx, state: TextFieldState): void => {
        const o = c.options;
        const aria = effectiveBehaviour(c) === 'aria';
        own('disabled', o.disabled === true ? '' : null);
        own('readonly', o.readOnly === true ? '' : null);
        own('required', o.required === true && !aria ? '' : null);
        own('aria-required', o.required === true && aria ? 'true' : null);
        if (state === 'composing') return;
        if (o.defaultValue !== undefined) {
            if (control.defaultValue !== o.defaultValue) control.defaultValue = o.defaultValue;
            wroteDefault = true;
            lastDefault = o.defaultValue;
        } else if (wroteDefault) restoreDefault();
    };

    // --- form binding: reset observation and the form's validation behaviour -------------
    let form: HTMLFormElement | null = null;
    let formScope: Scope | undefined;
    let formBehaviour: ValidationBehavior = 'native';
    const bindForm = (): void => {
        const next = formOf(control);
        if (formScope?.alive && next === form) return;
        formScope?.destroy();
        formScope = undefined;
        form = next;
        formBehaviour = 'native';
        if (!form) return;
        const scope = life.child('form');
        formScope = scope;
        const readBehaviour = observeFormValidation(scope, form, (behaviour) => {
            if (owner?.alive) owner.send({ type: 'FORM_CONFIG', behaviour });
        });
        formBehaviour = readBehaviour();
        observeFormReset(scope, control, ({ event, cancelled }) => {
            if (owner.alive) owner.send({ type: 'RESET', value: control.value, cancelled, event });
        });
    };

    // --- native listeners: registered before the field so they resolve first (5.5) ---------
    life.listen(control, 'beforeinput', () => {
        owner.send({ type: 'BEFORE_INPUT', value: control.value, selection: readSelection(control) });
    });
    life.listen(control, 'input', (event) => {
        owner.send({
            type: 'INPUT',
            value: control.value,
            selection: readSelection(control),
            composing: (event as InputEvent).isComposing === true,
            inputType: (event as InputEvent).inputType || undefined,
            event,
        });
    });
    life.listen(control, 'compositionstart', () => {
        owner.send({ type: 'COMPOSITION_START' });
    });
    life.listen(control, 'compositionend', (event) => {
        owner.send({ type: 'COMPOSITION_END', value: control.value, selection: readSelection(control), event, forced: false });
    });
    life.listen(control, 'focusout', () => {
        if (owner.snapshot.state === 'composing') {
            owner.send({ type: 'COMPOSITION_END', value: control.value, selection: readSelection(control), event: undefined, forced: true });
        }
    });
    bindForm();

    // --- effects ---------------------------------------------------------------------
    const request = (proposal: Proposal, self: MachineOwner<TextFieldState, Ctx, TextFieldEvent>): void => {
        const detail = {
            value: proposal.value,
            reason: proposal.reason,
            ...(proposal.inputType !== undefined ? { inputType: proposal.inputType } : {}),
            ...(proposal.event !== undefined ? { originalEvent: proposal.event } : {}),
        };
        let cancelled = false;
        try {
            cancelled = self.snapshot.context.options.onValueRequest?.(detail) === false;
        } catch (error: unknown) {
            reportHostError(root, error);
        }
        if (self.alive) self.send({ type: 'REQUESTED', id: proposal.id, cancelled });
    };
    const run = (effect: TextFieldEffect, self: MachineOwner<TextFieldState, Ctx, TextFieldEvent>): void => {
        switch (effect.type) {
            case 'request':
                request(effect.proposal, self);
                return;
            case 'sync': {
                const target = self.snapshot.context.accepted;
                if (control.value !== target) {
                    control.value = target;
                    applySelection(control, effect.plan);
                }
                return;
            }
            case 'notifyChange':
                try {
                    self.snapshot.context.options.onValueChange?.({ value: effect.value, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'fieldEdited':
                field?.edited();
                return;
            case 'fieldRefresh':
                field?.refresh();
                return;
            case 'fieldUpdate':
                field?.update(fieldOptions(self.snapshot.context.options));
                return;
            case 'rebindForm':
                bindForm();
                return;
            case 'release':
                restoreDefault();
                field?.destroy();
                life.destroy();
                self.stop();
                return;
            default:
                return;
        }
    };

    const source = { value: () => owner.snapshot.context.accepted, baseline: () => control.defaultValue };
    const fieldOptions = (options: TextFieldOptions) => ({
        validate: options.validate,
        invalid: options.invalid,
        validationBehavior: options.validationBehavior,
        source,
        events: 'native' as const,
    });

    owner = createOwner(
        textFieldMachine,
        { state: 'resting', context: { ...initialContext(initial), form: formBehaviour, attr: behaviourAttribute(root) } },
        {
            owner: 'text-field',
            commit(next) {
                if (next.state !== 'detached') project(next.context, next.state);
            },
            run,
        },
    );
    life.defer(() => owner.stop());
    // Owned writes come first so the value read for START includes the default.
    project(owner.snapshot.context, 'resting');
    owner.send({
        type: 'START',
        options: initial,
        dom: control.value,
        hostDefault,
        attr: behaviourAttribute(root),
        form: formBehaviour,
    });
    try {
        field = attachField<string>(root, fieldOptions(initial));
    } catch (error: unknown) {
        restoreDefault();
        owner.stop();
        life.destroy();
        throw error;
    }
    // attachField also writes data-ui-root (as form-field); the family value is written last (contract 5.5).
    life.attr(root, 'data-ui-root', 'text-field');

    return {
        update(options) {
            assertTextFieldOptions(options);
            if (!owner.alive) return;
            if ((options.value !== undefined) !== controlled)
                throw new TypeError('A text field cannot switch between controlled and uncontrolled');
            owner.send({ type: 'OPTIONS', options });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH', dom: control.value, attr: behaviourAttribute(root) });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        propose(value, reason = 'command') {
            if (typeof value !== 'string') throw new TypeError('propose requires a string');
            if (reason !== 'command' && reason !== 'clear') throw new TypeError("propose reason must be 'command' or 'clear'");
            if (owner.alive) owner.send({ type: 'PROPOSE', value, editable: !control.disabled && !control.readOnly, reason, dom: control.value });
        },
        focus(options) {
            control.focus(options);
        },
        get value() {
            return owner.snapshot.context.accepted;
        },
        get composing() {
            return owner.snapshot.state === 'composing';
        },
        validation(): ValidationResult {
            return (field as FieldHandle<string>).validation();
        },
    };
}
