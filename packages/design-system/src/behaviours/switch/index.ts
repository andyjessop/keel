/**
 * Switch: a native `<input type="checkbox" role="switch">` with a wrapping
 * label (the button), a description and an error (the form family's parts),
 * a controlled or uncontrolled boolean with a cancelable request protocol,
 * read-only prevention, press phases and field validation through the form
 * family's `attachField`.
 *
 * The native control is the semantic and form owner. The flat machine
 * `switch` (see `machine.ts`) owns the value channel; the form family's `field`
 * machine owns validation display. This module has no top-level reference to
 * `window`, `document` or `HTMLElement` and imports no element.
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
    switchMachine,
    type Ctx,
    type SwitchEffect,
    type SwitchEvent,
    type SwitchState,
    effectiveBehaviour,
    initialContext,
    type Proposal,
} from './machine';
import { assertSwitchOptions, controlProblem, reportHostError } from './native';
import type { PressDetail, SwitchHandle, SwitchOptions, ValidationBehavior, ValidationResult } from './types';

export type {
    PressDetail,
    SwitchHandle,
    SwitchOptions,
    SwitchReason,
    SwitchValueChange,
    SwitchValueRequest,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
} from './types';

/** The structure identity the element compares: the input part and whether it is a supported checkbox. */
export function switchStructure(root: HTMLElement): readonly unknown[] {
    const input = owned(root, '[data-ui-part="input"]')[0] ?? null;
    return [input, input ? controlProblem(input) === null : false];
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

export function attachSwitch(root: HTMLElement, initial: SwitchOptions = {}): SwitchHandle {
    assertSwitchOptions(initial);
    const life = lifetime(root, 'switch');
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
    let owner!: MachineOwner<SwitchState, Ctx, SwitchEvent>;
    let field: FieldHandle<boolean> | undefined;

    // --- owned native writes (5.3) -----------------------------------------------------
    // An owned attribute is written only when its desired value changes. A host edit made
    // after the write survives reconciliation (5.3), so reconciling the same option never re-asserts it.
    const wanted = new Map<string, string | null>();
    const own = (name: string, value: string | null): void => {
        if (wanted.has(name) && wanted.get(name) === value) return;
        wanted.set(name, value);
        if (value !== null) life.attr(control, name, value);
        else life.restoreAttrs(control, [name]);
    };
    // The controller owns the switch role for the attachment (SW-06); destroy restores the host value if unchanged.
    life.attr(control, 'role', 'switch');
    let wroteDefault = false;
    /** The `defaultChecked` value last written by the controller, to avoid re-asserting a host edit. */
    let writtenDefault: boolean | undefined;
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
                writtenDefault = undefined;
            }
            return;
        }
        if (wroteDefault && writtenDefault === want) return;
        if (!wroteDefault && control.defaultChecked === want) return;
        life.attr(control, 'checked', want ? '' : null);
        wroteDefault = true;
        writtenDefault = want;
    };
    life.defer(() => {
        if (wroteDefault) freeze();
    });

    // --- the interactive part (the wrapping label, or the input) -----------------------
    const buttonOf = (): HTMLElement => {
        const label = control.closest('label');
        return label && label !== root && root.contains(label) ? label : control;
    };
    let button: HTMLElement = buttonOf();

    const project = (c: Ctx): void => {
        const o = c.options;
        const aria = effectiveBehaviour(c) === 'aria';
        own('disabled', o.disabled === true ? '' : null);
        own('required', o.required === true && !aria ? '' : null);
        own('aria-required', o.required === true && aria ? 'true' : null);
        own('aria-readonly', o.readOnly === true ? 'true' : null);
        writeDefault(o.defaultChecked);
        // `disabled`, `invalid`, `dirty` and `touched` belong to the field (form 6.2); this owner projects the rest.
        projectTokens(life, root, [c.accepted && 'checked', o.readOnly === true && 'readonly']);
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

    // --- press handles (SW-04) -------------------------------------------------------------
    let pressScope: Scope | undefined;
    const sendPhase = (detail: PressDetail): void => {
        if (owner?.alive) owner.send({ type: 'PHASE', detail, disabled: control.matches(':disabled') });
    };
    const attachPresses = (): void => {
        pressScope?.destroy();
        const scope = life.child('press');
        pressScope = scope;
        if (button !== control) {
            // The label sees pointer presses; the input sees keyboard presses (Space) only.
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
    const fieldOptions = (options: SwitchOptions) => ({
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
    const syncField = (self: MachineOwner<SwitchState, Ctx, SwitchEvent>): void => {
        field?.update(fieldOptions(self.snapshot.context.options));
    };
    const request = (proposal: Proposal, self: MachineOwner<SwitchState, Ctx, SwitchEvent>): void => {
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
    const run = (effect: SwitchEffect, self: MachineOwner<SwitchState, Ctx, SwitchEvent>): void => {
        switch (effect.type) {
            case 'request':
                request(effect.proposal, self);
                return;
            case 'syncNative': {
                const c = self.snapshot.context;
                if (control.checked !== c.accepted) control.checked = c.accepted;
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
        switchMachine,
        { state: 'ready', context: { ...initialContext(initial), form: formBehaviour, attr: behaviourAttribute(root) } },
        {
            owner: 'switch',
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
        field = attachField<boolean>(root, fieldOptions(initial));
    } catch (error: unknown) {
        owner.stop();
        pressScope?.destroy();
        life.destroy();
        throw error;
    }
    // attachField also writes data-ui-root (as form-field); the family value is written last (5.5).
    life.attr(root, 'data-ui-root', 'switch');
    attachPresses();
    project(owner.snapshot.context);

    return {
        update(options) {
            assertSwitchOptions(options);
            if (!owner.alive) return;
            if ((options.checked !== undefined) !== (owner.snapshot.context.controlled))
                throw new TypeError('A switch cannot switch between controlled and uncontrolled');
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
