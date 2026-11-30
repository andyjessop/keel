/**
 * Field attachment: one machine per field, over a native text control and its
 * label, description and error parts. The machine (`field-machine.ts`) is pure.
 * This module is its adapter: it listens to the native control and form,
 * observes native state in the `observe` effect, and projects the accepted
 * state onto the control, the error part and the wrapper.
 */
import { generateId, lifetime, optionalPart, part, setText } from '../../internal/controller';
import { disabledByForm, formOf, type FieldRelations, observeFormReset, projectFieldRelations } from '../../internal/field';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import { projectTokens, type StateToken } from '../../internal/state';
import { type FormConfig, type FormMember, joinForm } from './context';
import {
    behaviourOf,
    type Cause,
    type Ctx,
    customOf,
    display,
    type FieldEffect,
    type FieldEvent,
    type FieldState,
    fieldMachine,
    initialContext,
    namesOf,
    type Observed,
    type Settings,
} from './field-machine';
import {
    assertFieldOptions,
    type FieldControl,
    firstInvalid,
    isFieldControl,
    isThenable,
    normaliseValidate,
    reportHostError,
    snapshotValidity,
} from './native';
import type { FieldHandle, FieldOptions, FieldSource, ValidationBehavior, ValidationResult } from './types';

const DEFAULT_CONFIG: FormConfig = { behaviour: 'native', errors: undefined, snapshotId: 0, cleared: new Set() };

export interface FieldParts {
    control: FieldControl;
    label: HTMLElement | null;
    description: HTMLElement | null;
    error: HTMLElement | null;
}

/** Find the field's parts. Throws a descriptive error for a structure that cannot be managed. */
export function discoverParts(root: HTMLElement): FieldParts {
    const control = part(root, 'input');
    if (!isFieldControl(control)) throw new Error(`The input part of a field must be a native input, textarea or select, not <${control.localName}>`);
    return {
        control,
        label: optionalPart(root, 'label'),
        description: optionalPart(root, 'description'),
        error: optionalPart(root, 'error'),
    };
}

function sameElements(a: readonly unknown[], b: readonly unknown[]): boolean {
    return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

function defaultEquals(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) && Array.isArray(b)) return sameElements(a, b);
    return Object.is(a, b);
}

function defaultEmpty(value: unknown): boolean {
    return value == null || value === '' || (Array.isArray(value) && value.length === 0);
}

function nativeSource(control: FieldControl): FieldSource<unknown> {
    return {
        value: () => control.value,
        baseline: () => ('defaultValue' in control ? control.defaultValue : ''),
    };
}

function toSettings(options: FieldOptions<unknown>, control: FieldControl, fallback: FieldSource<unknown>): Settings {
    return {
        validate: options.validate,
        invalid: options.invalid,
        behaviour: options.validationBehavior,
        names: options.names,
        source: options.source ?? fallback,
        events: options.events ?? 'native',
    };
}

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

export function hasHostContent(error: Element | null): boolean {
    return error?.getAttribute('data-ui-content') === 'host';
}

/**
 * Attach field validation to `root`, which holds exactly one `input` part and
 * optional `label`, `description` and `error` parts. One attachment per root.
 */
export function attachField<V = string>(root: HTMLElement, initial: FieldOptions<V> = {}): FieldHandle<V> {
    assertFieldOptions(initial);
    const life = lifetime(root, 'form-field');
    let found: FieldParts;
    try {
        found = discoverParts(root);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const { control } = found;
    let { label, description, error } = found;
    const doc = root.ownerDocument;
    const fallback = nativeSource(control);

    // --- parts: IDs, text ownership ------------------------------------------------
    const isNativeLabel = (el: HTMLElement | null): boolean =>
        !!el && el.localName === 'label' && (el as HTMLLabelElement).control === control;
    const ensureId = (el: HTMLElement | null): void => {
        if (el && !el.id) life.attr(el, 'id', generateId(doc, 'form'));
    };
    const ensureIds = (): void => {
        ensureId(description);
        ensureId(error);
        if (!isNativeLabel(label)) ensureId(label);
    };
    ensureIds();

    let originalText: string | undefined;
    let lastText: string | null = null;
    const writeText = (text: string | null): void => {
        if (!error) return;
        if (text !== null) {
            if (originalText === undefined) originalText = error.textContent ?? '';
            setText(error, text);
            lastText = text;
        } else if (lastText !== null && error.textContent === lastText) {
            setText(error, '');
            lastText = '';
        }
    };
    const restoreText = (): void => {
        if (error && lastText !== null && originalText !== undefined && error.textContent === lastText) setText(error, originalText);
        originalText = undefined;
        lastText = null;
    };

    // --- form membership ----------------------------------------------------------
    let owner!: MachineOwner<FieldState, Ctx, FieldEvent>;
    let form: HTMLFormElement | null = null;
    let formScope: Scope | undefined;
    let member: FormMember | undefined;
    const bindForm = (): boolean => {
        const next = formOf(control);
        if (formScope?.alive && next === form) return false;
        formScope?.destroy();
        formScope = undefined;
        member = undefined;
        form = next;
        if (!form) return true;
        const scope = life.child('form');
        formScope = scope;
        member = joinForm(scope, form, {
            config: (config) => {
                if (owner?.alive) owner.send({ type: 'FORM_CONFIG', config });
            },
            ack: (revision) => {
                if (owner?.alive) owner.send({ type: 'ACK', revision });
            },
        });
        // Record which server snapshot the reset found; the observation itself runs a task later.
        scope.listen(form, 'reset', () => {
            if (owner.alive) owner.send({ type: 'RESET_SEEN' });
        });
        observeFormReset(scope, control, () => {
            if (owner.alive) owner.send({ type: 'RESET' });
        });
        return true;
    };
    bindForm();

    // --- native listeners ---------------------------------------------------------
    const native = (): boolean => owner.snapshot.context.settings.events === 'native';
    life.listen(control, 'input', () => {
        if (native()) owner.send({ type: 'EDITED' });
    });
    life.listen(control, 'change', () => {
        if (native()) owner.send({ type: 'COMMITTED' });
    });
    life.listen(control, 'focusout', () => {
        if (native()) owner.send({ type: 'BLURRED' });
    });
    life.listen(control, 'invalid', (event) => {
        if (!native()) return;
        const prevented = event.defaultPrevented;
        // The browser's own bubble is replaced by the ARIA display; aria mode leaves native behaviour alone.
        if (behaviourOf(owner.snapshot.context) === 'native') event.preventDefault();
        owner.send({ type: 'INVALID', first: !prevented && !!form && firstInvalid(form) === control });
    });

    // --- projection ---------------------------------------------------------------
    let previous: FieldRelations = {};
    let lastCustom = '';
    let memo: { validate: unknown; value: unknown; client: readonly string[] } | null = null;

    const project = (c: Ctx): void => {
        const shown = display(c);
        life.attr(control, 'aria-invalid', shown.isInvalid ? 'true' : null);
        let show = false;
        if (error) {
            if (c.hostContent) {
                show = shown.isInvalid && c.pendingView === null && (error.textContent ?? '').trim() !== '';
            } else {
                show = shown.isInvalid && shown.validationErrors.length > 0;
                writeText(show ? shown.validationErrors.join(' ') : null);
            }
            life.attr(error, 'hidden', show ? null : '');
        }
        const relations: FieldRelations = { label, description, error, invalid: show };
        projectFieldRelations(life, control, relations, previous);
        previous = relations;
        const o = c.observed;
        if (!o) return;
        const { equals = defaultEquals, isEmpty = defaultEmpty } = c.settings.source;
        const tokens: Array<StateToken | false> = [
            o.disabled && 'disabled',
            o.readOnly && 'readonly',
            shown.isInvalid && 'invalid',
            isEmpty(o.value) && 'empty',
            !equals(o.value, o.baseline) && 'dirty',
            c.touched && 'touched',
        ];
        projectTokens(life, root, tokens);
    };

    const observe = (cause: Cause): void => {
        const ctx = owner.snapshot.context;
        const { source, validate } = ctx.settings;
        const revision = ctx.revision;
        // Read the native constraint state with custom validity momentarily cleared; no event fires for this.
        let observed: Omit<Observed, 'client'>;
        let value: unknown;
        control.setCustomValidity('');
        try {
            value = source.value();
            observed = {
                value,
                baseline: source.baseline(),
                disabled: disabledByForm(control),
                readOnly: 'readOnly' in control && control.readOnly,
                details: snapshotValidity(control.validity),
                nativeMessage: control.validationMessage,
                names: ctx.settings.names ?? (control.name ? [control.name] : []),
                attr: behaviourAttribute(root),
            };
        } finally {
            control.setCustomValidity(lastCustom);
        }
        const { equals = defaultEquals } = source;
        let client: readonly string[] = [];
        if (validate) {
            // The result is a function of the validator and the value, so reuse it while neither changes.
            if (memo && memo.validate === validate && equals(memo.value, value)) {
                client = memo.client;
            } else {
                try {
                    const result = validate(value);
                    if (isThenable(result)) {
                        reportHostError(root, new TypeError('validate must be synchronous; a promise was returned and is ignored'));
                    } else client = normaliseValidate(result);
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                memo = { validate, value, client };
            }
        } else memo = null;
        owner.send({ type: 'OBSERVED', revision, cause, observed: { ...observed, client } });
    };

    const run = (effect: FieldEffect, self: MachineOwner<FieldState, Ctx, FieldEvent>): void => {
        switch (effect.type) {
            case 'observe':
                observe(effect.cause);
                return;
            case 'syncValidity': {
                if (disabledByForm(control)) return;
                const c = self.snapshot.context;
                let message = '';
                if (behaviourOf(c) === 'native') {
                    const custom = customOf(c);
                    if (custom.isInvalid) message = custom.validationErrors.join(' ') || 'Invalid value.';
                }
                if (message !== lastCustom) {
                    control.setCustomValidity(message);
                    lastCustom = message;
                }
                return;
            }
            case 'notifyForm':
                if (effect.invalid !== undefined) member?.invalid(effect.invalid);
                if (effect.clear) member?.clear(effect.clear);
                return;
            case 'requestView': {
                const c = self.snapshot.context;
                if (!error) return;
                const shown = display(c);
                const view = {
                    error,
                    names: namesOf(c),
                    isInvalid: shown.isInvalid,
                    validationErrors: shown.validationErrors,
                    validationDetails: shown.validationDetails,
                };
                if (!member) {
                    self.send({ type: 'VIEW_ISSUED', revision: null });
                    return;
                }
                member.requestView(view, effect.reason, (revision) => {
                    if (self.alive) self.send({ type: 'VIEW_ISSUED', revision });
                });
                return;
            }
            case 'focusControl':
                control.focus();
                return;
            case 'release':
                if (lastCustom) control.setCustomValidity('');
                lastCustom = '';
                restoreText();
                life.destroy();
                self.stop();
                return;
            default:
                return;
        }
    };

    const settings = toSettings(initial as FieldOptions<unknown>, control, fallback);
    owner = createOwner(
        fieldMachine,
        { state: 'pristine', context: initialContext(settings, member?.config() ?? DEFAULT_CONFIG, hasHostContent(error)) },
        {
            owner: 'form-field',
            commit(next) {
                if (next.state !== 'detached') project(next.context);
            },
            run,
        },
    );
    life.defer(() => owner.stop());
    owner.send({ type: 'START' });

    const handle: FieldHandle<V> = {
        update(options) {
            assertFieldOptions(options);
            if (owner.alive) owner.send({ type: 'OPTIONS', settings: toSettings(options as FieldOptions<unknown>, control, fallback) });
        },
        refresh() {
            if (!owner.alive) return;
            const next = discoverParts(root);
            if (next.control !== control) throw new Error('The input part was replaced; attach the field again');
            if (next.error !== error) restoreText();
            ({ label, description, error } = next);
            ensureIds();
            if (bindForm()) owner.send({ type: 'FORM_CONFIG', config: member?.config() ?? DEFAULT_CONFIG });
            owner.send({ type: 'REFRESH', hostContent: hasHostContent(error) });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        edited() {
            if (owner.alive) owner.send({ type: 'EDITED' });
        },
        commit() {
            if (owner.alive) owner.send({ type: 'COMMITTED' });
        },
        validation(): ValidationResult {
            return display(owner.snapshot.context);
        },
        get names() {
            return namesOf(owner.snapshot.context);
        },
    };
    return handle;
}
