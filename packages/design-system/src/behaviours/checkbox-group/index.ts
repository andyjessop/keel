/**
 * CheckboxGroup: a group of native `<input type="checkbox" data-ui-part="item">`
 * whose selected item values form one `string[]` channel with a controlled or
 * uncontrolled owner and a cancelable request protocol, group-level disabled,
 * read-only and required constraints, per-item press and mixed projections, and
 * one field validation (the form family's `attachField` in group mode).
 *
 * The native items are the semantic and form owners. Flat machine
 * `checkbox-group` (see `machine.ts`) owns the value channel; the form family's
 * `field` machine owns validation display. This module has no top-level
 * reference to `window`, `document` or `HTMLElement` and imports no element.
 */
import { lifetime } from '../../internal/controller';
import { formOf, observeFormReset } from '../../internal/field';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { attachPress } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectTokens } from '../../internal/state';
import { attachField, observeFormValidation, type FieldHandle, type FieldOptions } from '../form';
import {
    baselineOf,
    type Ctx,
    dedupe,
    effectiveBehaviour,
    type GroupEffect,
    type GroupEvent,
    type GroupState,
    groupMachine,
    initialContext,
    type Proposal,
    type Scan,
    same,
} from './machine';
import { assertCheckboxGroupOptions, reportHostError, scanStructure } from './native';
import type {
    CheckboxGroupHandle,
    CheckboxGroupOptions,
    PressDetail,
    ValidationBehavior,
    ValidationResult,
} from './types';

export type {
    CheckboxGroupHandle,
    CheckboxGroupOptions,
    CheckboxGroupReason,
    CheckboxGroupValueChange,
    CheckboxGroupValueRequest,
    PressDetail,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
} from './types';

/** The structure identity the element compares: the surface and whether the item set is valid. */
export function checkboxGroupStructure(root: HTMLElement): readonly unknown[] {
    const structure = scanStructure(root);
    return [structure.surface, structure.problem === null];
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

const OWNED_ITEM_ATTRIBUTES = ['disabled', 'aria-readonly', 'aria-required', 'required'] as const;

export function attachCheckboxGroup(root: HTMLElement, initial: CheckboxGroupOptions = {}): CheckboxGroupHandle {
    assertCheckboxGroupOptions(initial);
    const life = lifetime(root, 'checkbox-group');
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
    let field: FieldHandle<string[]> | undefined;

    // --- owned native writes (5.3) ----------------------------------------------------
    const own = (el: Element, name: string, value: string | null): void => {
        if (value !== null) life.attr(el, name, value);
        else life.restoreAttrs(el, [name]);
    };
    const applyDisabled = (on: boolean): void => {
        for (const item of items) own(item, 'disabled', on ? '' : null);
    };
    const makeScan = (): Scan => ({
        values: items.map((item) => item.value),
        checked: items.filter((item) => item.checked).map((item) => item.value),
        defaults: items.filter((item) => item.defaultChecked).map((item) => item.value),
        carrier: items.find((item) => !item.matches(':disabled'))?.value ?? null,
    });
    const itemOf = (target: EventTarget | null): HTMLInputElement | undefined =>
        target instanceof HTMLInputElement ? items.find((item) => item === target) : undefined;

    // --- interactive parts and press handles (per item) ------------------------------------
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
                // The label sees pointer presses; only the input sees its own blur, which ends a held key press.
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
            projectTokens(life, item, [item.indeterminate && 'mixed', button === item && pressed && 'pressed']);
            if (button !== item) projectTokens(life, button, [pressed && 'pressed']);
        }
    };
    const project = (c: Ctx): void => {
        const o = c.options;
        const empty = c.accepted.length === 0;
        const native = effectiveBehaviour(c) === 'native';
        for (const item of items) {
            own(item, 'disabled', o.disabled === true ? '' : null);
            own(item, 'aria-readonly', o.readOnly === true ? 'true' : null);
            own(item, 'aria-required', o.required === true && empty ? 'true' : null);
            own(item, 'required', o.required === true && empty && native && item.value === c.scan.carrier ? '' : null);
        }
        own(surface, 'aria-disabled', o.disabled === true ? 'true' : null);
        // A fieldset keeps its native group role; any other surface without a host role gets role="group".
        if (!hostRoles.has(surface)) hostRoles.set(surface, surface.getAttribute('role'));
        if (surface.localName !== 'fieldset' && hostRoles.get(surface) === null) life.attr(surface, 'role', 'group');
        projectTokens(life, root, [o.disabled === true && 'disabled', o.readOnly === true && 'readonly']);
        projectItems(c);
    };

    // --- structure rescans ------------------------------------------------------------------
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

    // --- form binding: reset observation and the form's validation behaviour --------------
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
            const restored = items.filter((item) => item.checked).map((item) => item.value);
            owner.send({ type: 'RESET', restored, cancelled, event });
        });
    };

    // --- native listeners: registered before the field so they resolve first (5.5) --------
    life.listen(root, 'click', (event) => {
        const item = itemOf(event.target);
        if (!item) return;
        owner.send({ type: 'CLICK', event, item: item.value });
        // The platform has just cleared a host-set `indeterminate`; show what is now true.
        if (owner.alive) projectItems(owner.snapshot.context);
    });
    life.listen(root, 'input', (event) => {
        const item = itemOf(event.target);
        if (item) owner.send({ type: 'INPUT', item: item.value, checked: item.checked, event });
    });
    applyDisabled(initial.disabled === true);
    bindForm();

    // --- effects ------------------------------------------------------------------------------
    const source = {
        value: (): string[] => [...owner.snapshot.context.accepted],
        baseline: (): string[] => baselineOf(owner.snapshot.context.options, owner.snapshot.context.scan),
        equals: (a: string[], b: string[]): boolean => same(a, b),
        isEmpty: (value: string[]): boolean => value.length === 0,
    };
    const fieldOptions = (options: CheckboxGroupOptions): FieldOptions<string[]> => ({
        group: { surface, items: () => items },
        source,
        events: 'native',
        ...(options.validate ? { validate: options.validate } : {}),
        ...(options.invalid !== undefined ? { invalid: options.invalid } : {}),
        ...(options.validationBehavior ? { validationBehavior: options.validationBehavior } : {}),
    });
    const request = (proposal: Proposal, self: MachineOwner<GroupState, Ctx, GroupEvent>): void => {
        const detail = {
            value: [...proposal.value],
            reason: proposal.reason,
            ...(proposal.item !== undefined ? { item: proposal.item } : {}),
            ...(proposal.checked !== undefined ? { checked: proposal.checked } : {}),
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
                    const want = accepted.includes(item.value);
                    if (item.checked !== want) item.checked = want;
                }
                return;
            }
            case 'preventClick':
                effect.event.preventDefault();
                return;
            case 'notifyChange':
                try {
                    self.snapshot.context.options.onValueChange?.({ value: [...effect.value], reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'notifyPhase':
                try {
                    const item = items.find((candidate) => candidate.value === effect.item);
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
            owner: 'checkbox-group',
            commit(next) {
                if (next.state !== 'detached') project(next.context);
            },
            run,
        },
    );
    life.defer(() => owner.stop());
    owner.send({ type: 'START', options: initial, scan: makeScan(), attr: behaviourAttribute(root), form: formBehaviour });
    try {
        field = attachField<string[]>(root, fieldOptions(initial));
    } catch (error: unknown) {
        owner.stop();
        for (const entry of presses.values()) entry.scope.destroy();
        life.destroy();
        throw error;
    }
    // attachField also writes data-ui-root (as form-field); the family value is written last (5.5).
    life.attr(root, 'data-ui-root', 'checkbox-group');
    syncPresses();
    project(owner.snapshot.context);

    return {
        update(options) {
            assertCheckboxGroupOptions(options);
            if (!owner.alive) return;
            if ((options.value !== undefined) !== controlled)
                throw new TypeError('A checkbox group cannot switch between controlled and uncontrolled');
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
            items.find((item) => !item.matches(':disabled'))?.focus(options);
        },
        get value() {
            return [...owner.snapshot.context.accepted];
        },
        get items() {
            return [...items];
        },
        validation(): ValidationResult {
            return field ? field.validation() : VALID_RESULT;
        },
    };
}

export { dedupe };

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
