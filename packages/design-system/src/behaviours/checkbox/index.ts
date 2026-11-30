/**
 * Checkbox: a native `<input type="checkbox">` with a label, description and
 * error (the form family's parts), a controlled or uncontrolled boolean with a
 * cancelable request protocol, read-only prevention, `indeterminate`
 * presentation, press phases on the interactive part and field validation
 * through the form family's `attachField`.
 *
 * The native control is the semantic and form owner. Flat machine `checkbox`
 * (see `machine.ts`) owns the value channel; the form family's `field` machine
 * owns validation display. This module has no top-level reference to `window`,
 * `document` or `HTMLElement` and imports no element.
 */
import { lifetime, owned, part } from '../../internal/controller';
import { formOf, observeFormReset } from '../../internal/field';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { attachPress } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectTokens } from '../../internal/state';
import { attachField, observeFormValidation, type FieldHandle } from '../form';
import {
    baselineOf,
    checkboxMachine,
    type Ctx,
    type CheckboxEffect,
    type CheckboxEvent,
    type CheckboxState,
    effectiveBehaviour,
    initialContext,
    type Proposal,
} from './machine';
import { assertCheckboxOptions, controlProblem, reportHostError } from './native';
import type { CheckboxHandle, CheckboxOptions, PressDetail, ValidationBehavior, ValidationResult } from './types';

export type {
    CheckboxHandle,
    CheckboxOptions,
    CheckboxReason,
    CheckboxValueChange,
    CheckboxValueRequest,
    PressDetail,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
} from './types';

/** The structure identity the element compares: the input part and whether it is a supported checkbox. */
export function checkboxStructure(root: HTMLElement): readonly unknown[] {
    const input = owned(root, '[data-ui-part="input"]')[0] ?? null;
    return [input, input ? controlProblem(input) === null : false];
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

export function attachCheckbox(root: HTMLElement, initial: CheckboxOptions = {}): CheckboxHandle {
    assertCheckboxOptions(initial);
    const life = lifetime(root, 'checkbox');
    let control: HTMLInputElement;
    try {
        const found = part(root, 'input');
        const problem = controlProblem(found);
        if (problem) throw new Error(problem);
        control = found as HTMLInputElement;
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const hostDefault = control.defaultChecked;
    const originalIndeterminate = control.indeterminate;
    const controlled = initial.checked !== undefined;
    let owner!: MachineOwner<CheckboxState, Ctx, CheckboxEvent>;
    let field: FieldHandle<boolean> | undefined;

    // --- owned native writes (5.3) -----------------------------------------------------
    const own = (name: string, value: string | null): void => {
        if (value !== null) life.attr(control, name, value);
        else life.restoreAttrs(control, [name]);
    };
    let wroteDefault = false;
    let wroteIndeterminate = false;
    let lastIndeterminate = originalIndeterminate;
    // The visible state must never flip when the `checked` attribute is restored (CK-07).
    const freeze = (): void => {
        const current = control.checked;
        control.checked = current;
    };
    const writeDefault = (want: boolean | undefined): void => {
        if (want === undefined) {
            if (wroteDefault) {
                freeze();
                life.restoreAttrs(control, ['checked']);
                wroteDefault = false;
            }
            return;
        }
        if (!wroteDefault && control.defaultChecked === want) return;
        life.attr(control, 'checked', want ? '' : null);
        wroteDefault = true;
    };
    life.defer(() => {
        if (wroteDefault) freeze();
        if (wroteIndeterminate && control.indeterminate === lastIndeterminate) control.indeterminate = originalIndeterminate;
    });

    // --- the interactive part (CheckboxButton) -------------------------------------------
    const buttonOf = (): HTMLElement => {
        const label = control.closest('label');
        return label && label !== root && root.contains(label) ? label : control;
    };
    let button: HTMLElement = buttonOf();

    const project = (c: Ctx): void => {
        const o = c.options;
        const aria = effectiveBehaviour(c) === 'aria';
        const grouped = o.grouped === true;
        own('disabled', o.disabled === true ? '' : null);
        own('required', o.required === true && !aria && !grouped ? '' : null);
        own('aria-required', o.required === true && aria && !grouped ? 'true' : null);
        own('aria-readonly', o.readOnly === true ? 'true' : null);
        writeDefault(o.defaultChecked);
        projectTokens(life, root, [
            c.accepted && 'checked',
            o.indeterminate === true && 'mixed',
            o.readOnly === true && 'readonly',
            grouped && control.matches(':disabled') && 'disabled',
        ]);
        projectTokens(life, button, [c.pressed && 'pressed']);
    };

    // --- form binding: reset observation and the form's validation behaviour ------------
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
            if (owner.alive) owner.send({ type: 'RESET', checked: control.checked, cancelled, event });
        });
    };

    // --- native listeners: registered before the field so they resolve first (5.5) ---------
    life.listen(control, 'click', (event) => {
        owner.send({ type: 'CLICK', event });
    });
    life.listen(control, 'input', (event) => {
        owner.send({ type: 'INPUT', checked: control.checked, event });
    });
    bindForm();

    // --- press handles (CK-04) -------------------------------------------------------------
    let pressScope: Scope | undefined;
    const sendPhase = (detail: PressDetail): void => {
        if (owner?.alive) owner.send({ type: 'PHASE', detail, disabled: control.matches(':disabled') });
    };
    const attachPresses = (): void => {
        pressScope?.destroy();
        const scope = life.child('press');
        pressScope = scope;
        if (button !== control) {
            // The label sees pointer presses; only the input sees its own blur, which ends a held key press.
            attachPress(button, scope, { onPhase: (d) => d.pointerType !== 'keyboard' && sendPhase(d) });
            attachPress(control, scope, { onPhase: (d) => d.pointerType === 'keyboard' && sendPhase(d) });
        } else {
            attachPress(control, scope, { onPhase: sendPhase });
        }
    };
    const rediscover = (): void => {
        const next = buttonOf();
        if (next === button && pressScope?.alive) return;
        const old = button;
        button = next;
        if (old !== next) projectTokens(life, old, []);
        attachPresses();
        project(owner.snapshot.context);
    };

    // --- effects ---------------------------------------------------------------------------
    const fieldOptions = (options: CheckboxOptions) => ({
        validate: options.validate,
        invalid: options.invalid,
        validationBehavior: options.validationBehavior,
        source,
        events: 'native' as const,
    });
    const source = {
        value: () => owner.snapshot.context.accepted,
        baseline: () => baselineOf(owner.snapshot.context.options, owner.snapshot.context.hostDefault),
        isEmpty: () => false,
    };
    const syncField = (self: MachineOwner<CheckboxState, Ctx, CheckboxEvent>): void => {
        const options = self.snapshot.context.options;
        const want = options.grouped !== true;
        if (want && !field) {
            field = attachField<boolean>(root, fieldOptions(options));
            life.attr(root, 'data-ui-root', 'checkbox');
        } else if (!want && field) {
            field.destroy();
            field = undefined;
            life.attr(root, 'data-ui-root', 'checkbox');
        } else field?.update(fieldOptions(options));
    };
    const request = (proposal: Proposal, self: MachineOwner<CheckboxState, Ctx, CheckboxEvent>): void => {
        const detail = {
            value: proposal.value,
            reason: proposal.reason,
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
    const run = (effect: CheckboxEffect, self: MachineOwner<CheckboxState, Ctx, CheckboxEvent>): void => {
        switch (effect.type) {
            case 'request':
                request(effect.proposal, self);
                return;
            case 'syncNative': {
                const c = self.snapshot.context;
                if (control.checked !== c.accepted) control.checked = c.accepted;
                const mixed = c.options.indeterminate === true;
                if (control.indeterminate !== mixed) control.indeterminate = mixed;
                wroteIndeterminate = true;
                lastIndeterminate = mixed;
                return;
            }
            case 'preventClick':
                effect.event.preventDefault();
                return;
            case 'notifyChange':
                try {
                    self.snapshot.context.options.onValueChange?.({ value: effect.value, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'notifyPhase':
                try {
                    self.snapshot.context.options.onPressPhase?.(effect.detail);
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'fieldUpdate':
                syncField(self);
                return;
            case 'fieldRefresh':
                field?.refresh();
                return;
            case 'fieldCommit':
                field?.commit();
                return;
            case 'rebindForm':
                bindForm();
                return;
            case 'rediscover':
                rediscover();
                return;
            case 'release':
                pressScope?.destroy();
                pressScope = undefined;
                formScope?.destroy();
                formScope = undefined;
                field?.destroy();
                field = undefined;
                life.destroy();
                self.stop();
                return;
            default:
                return;
        }
    };

    owner = createOwner(
        checkboxMachine,
        { state: 'resting', context: { ...initialContext(initial), form: formBehaviour, attr: behaviourAttribute(root) } },
        {
            owner: 'checkbox',
            commit(next) {
                if (next.state !== 'detached') project(next.context);
            },
            run,
        },
    );
    life.defer(() => owner.stop());
    // Owned writes come first so the checkedness read for START includes the default.
    project(owner.snapshot.context);
    owner.send({
        type: 'START',
        options: initial,
        dom: control.checked,
        hostDefault,
        attr: behaviourAttribute(root),
        form: formBehaviour,
    });
    try {
        if (initial.grouped !== true) field = attachField<boolean>(root, fieldOptions(initial));
    } catch (error: unknown) {
        owner.stop();
        pressScope?.destroy();
        life.destroy();
        throw error;
    }
    // attachField also writes data-ui-root (as form-field); the family value is written last (5.5).
    life.attr(root, 'data-ui-root', 'checkbox');
    attachPresses();
    project(owner.snapshot.context);

    return {
        update(options) {
            assertCheckboxOptions(options);
            if (!owner.alive) return;
            if ((options.checked !== undefined) !== controlled)
                throw new TypeError('A checkbox cannot switch between controlled and uncontrolled');
            owner.send({ type: 'OPTIONS', options });
        },
        refresh() {
            if (owner.alive) {
                owner.send({
                    type: 'REFRESH',
                    dom: control.checked,
                    hostDefault: wroteDefault ? null : control.defaultChecked,
                    attr: behaviourAttribute(root),
                });
            }
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        focus(options) {
            control.focus(options);
        },
        get checked() {
            return owner.snapshot.context.accepted;
        },
        get control() {
            return control;
        },
        validation(): ValidationResult {
            return field ? field.validation() : VALID_RESULT;
        },
    };
}

const VALID_RESULT: ValidationResult = Object.freeze({
    isInvalid: false,
    validationErrors: Object.freeze([]) as readonly string[],
    validationDetails: Object.freeze({
        badInput: false,
        customError: false,
        patternMismatch: false,
        rangeOverflow: false,
        rangeUnderflow: false,
        stepMismatch: false,
        tooLong: false,
        tooShort: false,
        typeMismatch: false,
        valueMissing: false,
        valid: true,
    }),
});
