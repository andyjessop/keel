/**
 * RadioGroup: a group of native `<input type="radio" data-ui-part="radio">` items that
 * share one name, with one string-or-null value channel. The value has a controlled or
 * uncontrolled owner and a cancelable request protocol. Group disabled, read-only,
 * required and invalid constraints, per-item press projection, and one field validation
 * (the form family's `attachField` in group mode).
 *
 * The browser owns the tab stop, arrow movement and checkedness while the group is enabled.
 * The controller takes arrow keys over only where the engines disagree with the source
 * (contract amendment A-3), and while read-only. This module has no top-level reference
 * to `window`, `document` or `HTMLElement` and imports no element.
 */
import { lifetime } from '../../internal/controller';
import { formOf, observeFormReset } from '../../internal/field';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { directionOf } from '../../internal/navigation';
import { attachPress } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { attachField, observeFormValidation, type FieldHandle, type FieldOptions, type FieldSource } from '../form';
import { isArrowKey } from './keys';
import {
    baselineOf,
    type Ctx,
    effectiveBehaviour,
    type GroupEffect,
    type GroupEvent,
    type GroupState,
    groupMachine,
    initialContext,
    orientationOf,
    type Proposal,
    type Scan,
} from './machine';
import { assertRadioGroupOptions, reportHostError, scanStructure } from './native';
import type { PressDetail, RadioGroupHandle, RadioGroupOptions, RadioGroupValueRequest, ValidationBehavior, ValidationResult } from './types';

export type {
    PressDetail,
    RadioGroupHandle,
    RadioGroupOptions,
    RadioGroupOrientation,
    RadioGroupReason,
    RadioGroupValueChange,
    RadioGroupValueRequest,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
} from './types';

/** The structure identity the element compares: the surface and whether the item set is valid. */
export function radioGroupStructure(root: HTMLElement): readonly unknown[] {
    const structure = scanStructure(root);
    return [structure.surface, structure.problem === null];
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

const OWNED_ITEM_ATTRIBUTES = ['disabled', 'required'] as const;
const ARROW_MODIFIERS = ['altKey', 'ctrlKey', 'metaKey'] as const;

export function attachRadioGroup(root: HTMLElement, initial: RadioGroupOptions = {}): RadioGroupHandle {
    assertRadioGroupOptions(initial);
    const life = lifetime(root, 'radio-group');
    let structure = scanStructure(root);
    if (structure.problem) {
        life.destroy();
        throw new Error(structure.problem);
    }
    let items = structure.items;
    let surface = structure.surface;
    const hostRoles = new WeakMap<Element, string | null>();
    const controlled = initial.value !== undefined;
    let owner!: MachineOwner<GroupState, Ctx, GroupEvent>;
    let field: FieldHandle<string | null> | undefined;

    // --- owned native writes (contract 5.3) -----------------------------------------------
    const own = (el: Element, name: string, value: string | null): void => {
        if (value !== null) life.attr(el, name, value);
        else life.restoreAttrs(el, [name]);
    };
    const applyDisabled = (on: boolean): void => {
        for (const item of items) own(item, 'disabled', on ? '' : null);
    };
    const makeScan = (): Scan => {
        const checked = items.find((item) => item.checked);
        const defaults = items.find((item) => item.defaultChecked);
        return {
            values: items.map((item) => item.value),
            enabled: items.map((item) => !item.matches(':disabled')),
            checked: checked?.value ?? null,
            defaults: defaults?.value ?? null,
            carrier: items.find((item) => !item.matches(':disabled'))?.value ?? null,
        };
    };
    const itemOf = (target: EventTarget | null): HTMLInputElement | undefined =>
        target instanceof HTMLInputElement ? items.find((item) => item === target) : undefined;
    const itemByValue = (value: string): HTMLInputElement | undefined => items.find((item) => item.value === value);

    // --- interactive parts and press handles (per item, contract 3.3 and 10) -------------------
    const buttonOf = (item: HTMLInputElement): HTMLElement => {
        const label = item.closest('label');
        return label && label !== root && label.control === item && root.contains(label) ? label : item;
    };
    const presses = new Map<HTMLInputElement, { button: HTMLElement; scope: Scope }>();
    const sendPhase = (item: HTMLInputElement, detail: PressDetail): void => {
        if (owner?.alive) owner.send({ type: 'PHASE', item: item.value, detail, disabled: item.matches(':disabled') });
    };
    const syncPresses = (): void => {
        for (const [item, entry] of presses) {
            if (items.includes(item) && buttonOf(item) === entry.button) continue;
            entry.scope.destroy();
            presses.delete(item);
        }
        for (const item of items) {
            if (presses.has(item)) continue;
            const button = buttonOf(item);
            const scope = life.child('press');
            presses.set(item, { button, scope });
            if (button !== item) {
                // The label sees pointer presses; the input sees keyboard presses (Space).
                attachPress(button, scope, { onPhase: (d) => d.pointerType !== 'keyboard' && sendPhase(item, d) });
                attachPress(item, scope, { onPhase: (d) => d.pointerType === 'keyboard' && sendPhase(item, d) });
            } else {
                attachPress(item, scope, { onPhase: (d) => sendPhase(item, d) });
            }
        }
    };

    const projectItems = (c: Ctx): void => {
        for (const item of items) {
            const button = presses.get(item)?.button ?? buttonOf(item);
            const pressed = c.pressed.includes(item.value);
            // The item carries `pressed` for a press on it or on its label (contract 7).
            projectTokens(life, item, [pressed && 'pressed', c.accepted === item.value && 'checked']);
            if (button !== item) projectTokens(life, button, [pressed && 'pressed']);
        }
    };
    const project = (c: Ctx): void => {
        const o = c.options;
        const native = effectiveBehaviour(c) === 'native';
        const requiredOn = o.required === true && c.accepted === null;
        for (const item of items) {
            own(item, 'disabled', o.disabled === true ? '' : null);
            // Native required only while the value is null (A-5); a disabled item is barred anyway.
            own(item, 'required', requiredOn && native && !item.matches(':disabled') ? '' : null);
        }
        own(surface, 'aria-disabled', o.disabled === true ? 'true' : null);
        // A fieldset keeps its native group role; any other surface without a host role is a radiogroup.
        if (!hostRoles.has(surface)) hostRoles.set(surface, surface.getAttribute('role'));
        if (surface.localName !== 'fieldset' && hostRoles.get(surface) === null) life.attr(surface, 'role', 'radiogroup');
        if (surface.localName !== 'fieldset' && surface.getAttribute('role') === 'radiogroup') {
            own(surface, 'aria-readonly', o.readOnly === true ? 'true' : null);
            own(surface, 'aria-required', o.required === true ? 'true' : null);
            own(surface, 'aria-orientation', orientationOf(o));
        }
        projectExtension(life, root, 'data-ui-orientation', orientationOf(o));
        projectTokens(life, root, [o.disabled === true && 'disabled', o.readOnly === true && 'readonly']);
        projectItems(c);
    };

    // --- structure rescans -----------------------------------------------------------------
    /** Re-scan; throws without changing anything when the structure is invalid. */
    const rescan = (): void => {
        const next = scanStructure(root);
        if (next.problem) throw new Error(next.problem);
        for (const item of items) {
            if (next.items.includes(item)) continue;
            life.restoreAttrs(item, [...OWNED_ITEM_ATTRIBUTES]);
            projectTokens(life, item, []);
        }
        structure = next;
        items = next.items;
        surface = next.surface;
        syncPresses();
    };

    // --- form binding: reset observation and the form's validation behaviour ----------------
    let form: HTMLFormElement | null = null;
    let formScope: Scope | undefined;
    let formBehaviour: ValidationBehavior = 'native';
    const bindForm = (): void => {
        const anchor = items[0] ?? root;
        const next = formOf(anchor);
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
        observeFormReset(scope, anchor, ({ event, cancelled }) => {
            if (!owner.alive) return;
            const defaults = items.find((item) => item.defaultChecked)?.value ?? null;
            owner.send({ type: 'RESET', defaults, cancelled, event });
        });
    };

    // --- native listeners: registered before the field so they resolve first (contract 5.5) ---
    life.listen(root, 'click', (event) => {
        const item = itemOf(event.target);
        if (item) owner.send({ type: 'CLICK', event, item: item.value });
    });
    life.listen(root, 'input', (event) => {
        const item = itemOf(event.target);
        if (item) owner.send({ type: 'INPUT', item: item.value, checked: item.checked, event });
    });
    life.listen(root, 'keydown', (event) => {
        const item = itemOf(event.target);
        if (!item || !(event instanceof KeyboardEvent) || !isArrowKey(event.key)) return;
        if (ARROW_MODIFIERS.some((name) => event[name])) return;
        owner.send({ type: 'ARROW', key: event.key, from: item.value, rtl: directionOf(root) === 'rtl', event });
    });
    applyDisabled(initial.disabled === true);
    bindForm();

    // --- effects ---------------------------------------------------------------------------
    const source: FieldSource<string | null> = {
        value: (): string | null => owner.snapshot.context.accepted,
        baseline: (): string | null => baselineOf(owner.snapshot.context.options, owner.snapshot.context.scan),
        equals: (a, b) => Object.is(a, b),
        isEmpty: (value) => value === null || value === '',
    };
    const fieldOptions = (options: RadioGroupOptions): FieldOptions<string | null> => ({
        group: { surface, items: () => items },
        source,
        events: 'native',
        ...(options.validate ? { validate: options.validate } : {}),
        ...(options.invalid !== undefined ? { invalid: options.invalid } : {}),
        ...(options.validationBehavior ? { validationBehavior: options.validationBehavior } : {}),
    });
    const request = (proposal: Proposal, self: MachineOwner<GroupState, Ctx, GroupEvent>): void => {
        const detail: RadioGroupValueRequest = {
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
    const run = (effect: GroupEffect, self: MachineOwner<GroupState, Ctx, GroupEvent>): void => {
        switch (effect.type) {
            case 'request':
                request(effect.proposal, self);
                return;
            case 'syncNative': {
                const accepted = self.snapshot.context.accepted;
                for (const item of items) {
                    const want = item.value === accepted;
                    if (item.checked !== want) item.checked = want;
                }
                return;
            }
            case 'preventClick':
            case 'preventKey':
                effect.event.preventDefault();
                return;
            case 'focusItem':
                itemByValue(effect.value)?.focus();
                return;
            case 'clickItem':
                // A synthetic click on an unchecked radio checks it and fires input and change (the request path runs from input).
                itemByValue(effect.value)?.click();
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
                    const item = itemByValue(effect.item);
                    if (item) self.snapshot.context.options.onPressPhase?.(effect.detail, item);
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'fieldUpdate':
                field?.update(fieldOptions(self.snapshot.context.options));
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
            case 'release':
                for (const entry of presses.values()) entry.scope.destroy();
                presses.clear();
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
        groupMachine,
        { state: 'resting', context: { ...initialContext(initial), form: formBehaviour, attr: behaviourAttribute(root) } },
        {
            owner: 'radio-group',
            commit(next) {
                if (next.state !== 'detached') project(next.context);
            },
            run,
        },
    );
    life.defer(() => owner.stop());
    owner.send({ type: 'START', options: initial, scan: makeScan(), attr: behaviourAttribute(root), form: formBehaviour });
    try {
        field = attachField<string | null>(root, fieldOptions(initial));
    } catch (error: unknown) {
        owner.stop();
        for (const entry of presses.values()) entry.scope.destroy();
        life.destroy();
        throw error;
    }
    // attachField also writes data-ui-root (as form-field); the family value is written last.
    life.attr(root, 'data-ui-root', 'radio-group');
    syncPresses();
    project(owner.snapshot.context);

    return {
        update(options) {
            assertRadioGroupOptions(options);
            if (!owner.alive) return;
            if ((options.value !== undefined) !== controlled)
                throw new TypeError('A radio group cannot switch between controlled and uncontrolled');
            rescan();
            applyDisabled(options.disabled === true);
            owner.send({ type: 'OPTIONS', options, scan: makeScan() });
        },
        refresh() {
            if (!owner.alive) return;
            rescan();
            applyDisabled(owner.snapshot.context.options.disabled === true);
            owner.send({ type: 'REFRESH', scan: makeScan(), attr: behaviourAttribute(root) });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        focus(options) {
            const target = items.find((item) => item.checked && !item.matches(':disabled')) ?? items.find((item) => !item.matches(':disabled'));
            target?.focus(options);
        },
        get value() {
            return owner.snapshot.context.accepted;
        },
        get items() {
            return [...items];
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
