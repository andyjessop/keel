/**
 * Select: a native button that shows the value, a popup holding a listbox and
 * one hidden native `<select>` that carries the form value (contract `select`,
 * revision 1). It composes three integrated families through their public
 * interfaces: `attachListBox` (the popup list, controlled by Select),
 * `attachPopover` (visibility, placement, dismissal, focus restoration) and
 * `attachField` (validation display), and adds the closed-trigger behaviour,
 * the value channel, the form representation and the glue between them.
 *
 * Three flat owners (`machine.ts`): V the value channel, O the open lifecycle
 * as observed, H the host-rendered value handshake. This module has no
 * top-level reference to `window`, `document` or `HTMLElement` and imports no
 * element.
 */
import { CollectionError, scanCollection } from '../../internal/collection';
import { generateId, lifetime, optionalPart, owned, part, setText } from '../../internal/controller';
import { formOf, mergeTokens, observeFormReset } from '../../internal/field';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { createTypeahead, directionOf, isTypeaheadKey, moveForKey } from '../../internal/navigation';
import type { Scope } from '../../internal/scope';
import { projectTokens } from '../../internal/state';
import { attachField, type FieldHandle, observeFormValidation } from '../form';
import { attachListBox, type ListBoxHandle, type ListBoxOptions, type SelectionRequest } from '../listbox';
import { attachPopover, type PopoverHandle, type PopoverOpenRequest, type PopoverOptions } from '../popover';
import {
    type HContext,
    type HEffect,
    type HEvent,
    type HState,
    initialH,
    initialO,
    initialV,
    type OContext,
    type OEffect,
    type OEvent,
    type OState,
    openMachine,
    type VContext,
    type VEffect,
    type VEvent,
    type VState,
    valueMachine,
    viewMachine,
} from './machine';
import {
    assertSelectOptions,
    type Entry,
    focusTarget,
    formatSelected,
    nativeOptionPlan,
    normaliseValue,
    publicValue,
    resolveOptions,
    type Resolved,
    selectedLabels,
    sameKeys,
} from './model';
import { placeholderFor } from './strings';
import type {
    FocusStrategy,
    SelectHandle,
    SelectOpenRequest,
    SelectOptions,
    SelectValueRequest,
    SelectViewDescriptor,
    ValidationBehavior,
    ValidationResult,
} from './types';

export type * from './types';
export { assertSelectOptions, focusTarget, formatSelected, nativeOptionPlan, normaliseKey, normaliseValue, publicValue, resolveOptions, stepTarget } from './model';
export { placeholderFor, PLACEHOLDERS } from './strings';

/** The parts that must exist exactly once. */
const REQUIRED = ['trigger', 'value', 'popup', 'listbox', 'input'] as const;

/**
 * The structure identity the element compares: the five required parts, in a
 * fixed order. `null` marks a part that is missing or duplicated.
 */
export function selectStructure(root: HTMLElement): readonly unknown[] {
    return REQUIRED.map((name) => {
        const found = owned(root, `[data-ui-part="${name}"]`);
        return found.length === 1 ? (found[0] as HTMLElement) : null;
    });
}

/** True when every required part exists exactly once. */
export function selectPartsComplete(root: HTMLElement): boolean {
    return selectStructure(root).every((found) => found !== null);
}

const HIDDEN_STYLE: ReadonlyArray<readonly [string, string]> = [
    ['position', 'fixed'],
    ['top', '0'],
    ['left', '0'],
    ['width', '1px'],
    ['height', '1px'],
    ['overflow-x', 'hidden'],
    ['overflow-y', 'hidden'],
    ['clip-path', 'inset(50%)'],
    ['white-space', 'nowrap'],
];

function reportHostError(root: Element, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

type FieldValue = string | string[] | null;

const isEmptyField = (value: FieldValue | undefined): boolean => value === null || value === undefined || (Array.isArray(value) && value.length === 0);

function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

const tokens = (value: string | null): string[] => (value ?? '').split(/\s+/).filter(Boolean);

export function attachSelect(root: HTMLElement, initial: SelectOptions = {}): SelectHandle {
    assertSelectOptions(initial);
    const life = lifetime(root, 'select');
    const doc = root.ownerDocument;
    let trigger!: HTMLButtonElement;
    let valuePart!: HTMLElement;
    let popup!: HTMLElement;
    let listboxEl!: HTMLElement;
    let input!: HTMLSelectElement;
    try {
        const found = (name: string): HTMLElement => part(root, name);
        const t = found('trigger');
        if (!(t instanceof HTMLButtonElement)) throw new Error('The select trigger must be a native <button>');
        trigger = t;
        valuePart = found('value');
        if (!trigger.contains(valuePart)) throw new Error('The select value part must be inside the trigger');
        popup = found('popup');
        listboxEl = found('listbox');
        if (!popup.contains(listboxEl) || popup === listboxEl) throw new Error('The select listbox part must be inside the popup part');
        if (listboxEl.localName.startsWith('ui-') || listboxEl.querySelector('ui-listbox'))
            throw new Error('The select listbox part must be a plain element: Select attaches the listbox behaviour itself');
        const i = found('input');
        if (!(i instanceof HTMLSelectElement)) throw new Error('The select input part must be a native <select>');
        if (i.children.length > 0) throw new Error('The select input part must have no children: Select owns its options');
        input = i;
        if (listboxEl.querySelector('[data-ui-part="item"] a[href], a[href][data-ui-part="item"]'))
            throw new Error('Select items cannot be links');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    // ---------------------------------------------------------------- state held outside the machines
    let opts: SelectOptions = initial;
    let resolved: Resolved = resolveOptions(initial);
    const controlled = resolved.value !== undefined;
    const openControlled = initial.open !== undefined;
    let alive = true;
    /** False until every dependency is attached: effects before then only record state. */
    let ready = false;
    let entries: Entry[] = [];
    let elementsByKey = new Map<string, HTMLElement>();
    let listbox!: ListBoxHandle;
    let popover!: PopoverHandle;
    let field!: FieldHandle<FieldValue>;
    let label: HTMLElement | null = null;
    let description: HTMLElement | null = null;
    let error: HTMLElement | null = null;
    /** Why the next popover command was asked for: `trigger` presses read as `command` in the popover. */
    let intentReason: 'trigger' | 'command' = 'command';
    let intent: { value: boolean; reason: 'trigger' | 'command' } | null = null;
    const owns = { text: undefined as string | undefined, last: null as string | null };
    let formBehaviour: ValidationBehavior = 'native';
    let selectedText = '';
    let managedLabelled: string[] = [];
    let managedDescribed: string[] = [];
    let listLabelledWritten: string | null = null;
    let createdOptions: HTMLOptionElement[] = [];

    const locale = (): string => localeOf(root);
    const isOpen = (): boolean => popup.matches(':popover-open');
    const isDisabled = (): boolean => opts.disabled === true || trigger.disabled;
    const mode = (): 'single' | 'multiple' => resolved.mode;
    const effectiveBehaviour = (): ValidationBehavior => opts.validationBehavior ?? behaviourAttribute(root) ?? formBehaviour;
    const hostMode = (): boolean => valuePart.getAttribute('data-ui-content') === 'host';

    // ---------------------------------------------------------------- the collection
    const hostDisabled = (el: HTMLElement): boolean => el.matches(':disabled,[disabled],[data-ui-disabled],[aria-disabled="true"]');
    function scan(): Entry[] {
        const items = scanCollection(listboxEl, '[data-ui-part="item"]', '[data-ui-part="section"]', { isDisabled: hostDisabled });
        elementsByKey = new Map(items.map((item) => [item.key, item.element]));
        return items.map((item) => ({ key: item.key, label: item.textValue, disabled: item.disabled || resolved.disabledKeys.has(item.key) }));
    }
    function rescan(): Entry[] {
        try {
            return scan();
        } catch (failure: unknown) {
            // The listbox reports an invalid collection itself; the last valid snapshot stays in force.
            if (failure instanceof CollectionError) return entries;
            throw failure;
        }
    }

    // ---------------------------------------------------------------- owners
    let V!: MachineOwner<VState, VContext, VEvent>;
    let O!: MachineOwner<OState, OContext, OEvent>;
    let H!: MachineOwner<HState, HContext, HEvent>;
    const typeahead = createTypeahead(life, 1000, { locale });

    const vSettings = () => ({ mode: mode(), controlled, disabled: opts.disabled === true, shouldClose: resolved.shouldClose });

    // ---------------------------------------------------------------- projections
    const placeholderText = (): string => opts.placeholder ?? placeholderFor(locale());

    function writeValueText(text: string): void {
        if (owns.text === undefined) owns.text = valuePart.textContent ?? '';
        setText(valuePart, text);
        owns.last = text;
    }

    function descriptor(labels: string[], empty: boolean, text: string): SelectViewDescriptor {
        const selected = V.snapshot.context.value.flatMap((key) => {
            const element = elementsByKey.get(key);
            const entry = entries.find((candidate) => candidate.key === key);
            return element && entry ? [{ key, label: entry.label, element }] : [];
        });
        return { value: valuePart, selected, selectedText: labels.length ? text : '', isPlaceholder: empty };
    }

    let lastDescriptor: SelectViewDescriptor | undefined;
    function syncDisplay(reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh' = 'value'): void {
        const keys = V.snapshot.context.value;
        const labels = selectedLabels(entries, keys);
        const empty = labels.length === 0;
        const text = formatSelected(mode(), locale(), labels);
        selectedText = text;
        projectTokens(life, valuePart, [empty && 'empty']);
        if (hostMode()) {
            lastDescriptor = descriptor(labels, empty, text);
            if (H.alive) H.send({ type: 'RENDER', reason, signature: JSON.stringify([keys, labels, empty]) });
        } else writeValueText(empty ? placeholderText() : text);
    }

    function syncNative(): void {
        const c = V.snapshot.context;
        const keys = c.value;
        const multiple = mode() === 'multiple';
        const behaviour = effectiveBehaviour();
        life.attr(input, 'aria-hidden', 'true');
        life.attr(input, 'tabindex', '-1');
        life.attr(input, 'name', opts.name ? opts.name : null);
        life.attr(input, 'form', opts.form ? opts.form : null);
        life.attr(input, 'autocomplete', opts.autoComplete ? opts.autoComplete : null);
        life.attr(input, 'disabled', opts.disabled ? '' : null);
        life.attr(input, 'multiple', multiple ? '' : null);
        life.attr(input, 'required', opts.required && behaviour === 'native' ? '' : null);
        life.attr(input, 'aria-required', opts.required && behaviour === 'aria' ? 'true' : null);
        const plan = nativeOptionPlan(mode(), entries, keys);
        const existing = [...input.options];
        const same = existing.length === plan.length && existing.every((option, index) => option.value === plan[index]?.value && option.text === plan[index]?.text);
        if (!same) {
            for (const option of createdOptions) option.remove();
            createdOptions = [];
            const baseline = new Set(c.baseline);
            for (const item of plan) {
                const option = doc.createElement('option');
                option.value = item.value;
                option.textContent = item.text;
                option.defaultSelected = item.value === '' ? c.baseline.length === 0 : baseline.has(item.value);
                createdOptions.push(option);
                input.append(option);
            }
        }
        const chosen = new Set(keys);
        if (multiple) {
            for (const option of input.options) if (option.selected !== chosen.has(option.value)) option.selected = chosen.has(option.value);
        } else {
            const target = keys[0] ?? '';
            for (const option of input.options) if (option.selected !== (option.value === target)) option.selected = option.value === target;
        }
    }

    function listOptions(): ListBoxOptions {
        const c = V.snapshot.context;
        const o: ListBoxOptions = {
            selectionMode: mode(),
            selectedKeys: [...c.value],
            disallowEmptySelection: false,
            selectionBehavior: 'toggle',
            disabledKeys: [...resolved.disabledKeys],
            disabledBehavior: 'all',
            shouldFocusOnHover: true,
            shouldSelectOnPressUp: true,
            escapeKeyBehavior: 'none',
            loading: opts.loading === true,
            onSelectionChange: (request: SelectionRequest) => {
                if (alive) V.send({ type: 'LIST_REQUEST', keys: request.value, reason: request.reason as never, ...(request.originalEvent ? { event: request.originalEvent } : {}) });
                return false;
            },
            onLoadMore: (detail) => {
                if (alive) opts.onLoadMore?.(detail);
            },
        };
        if (opts.scrollOffset !== undefined) o.scrollOffset = opts.scrollOffset;
        if (opts.messages) o.messages = opts.messages;
        return o;
    }
    const syncListbox = (): void => {
        listbox.update(listOptions());
    };

    function ensureId(el: HTMLElement): string {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'select'));
        return el.id;
    }

    function syncRelations(): void {
        // The trigger's name: host tokens, then the value part, then the label (or the trigger itself for an aria-label).
        const current = tokens(trigger.getAttribute('aria-labelledby'));
        const hostTokens = current.filter((token) => !managedLabelled.includes(token));
        const ids = [ensureId(valuePart)];
        if (label) ids.push(ensureId(label));
        if (trigger.hasAttribute('aria-label') && hostTokens.length === 0) ids.push(ensureId(trigger));
        life.attr(trigger, 'aria-labelledby', mergeTokens(trigger.getAttribute('aria-labelledby'), ids, managedLabelled));
        managedLabelled = ids;
        // Description and error: mirror what the field projected on the hidden select.
        const own = [description?.id, error?.id].filter((id): id is string => !!id);
        const mirrored = tokens(input.getAttribute('aria-describedby')).filter((token) => own.includes(token));
        life.attr(trigger, 'aria-describedby', mergeTokens(trigger.getAttribute('aria-describedby'), mirrored, [...managedDescribed, ...own]));
        managedDescribed = mirrored;
        // The popup list: named by the label, required and invalid (the role supports both).
        const hostNamed =
            listboxEl.hasAttribute('aria-label') ||
            (listboxEl.hasAttribute('aria-labelledby') && listboxEl.getAttribute('aria-labelledby') !== listLabelledWritten);
        if (hostNamed) {
            life.restoreAttrs(listboxEl, ['aria-labelledby']);
            listLabelledWritten = null;
        } else {
            const names = label ? [label.id] : trigger.hasAttribute('aria-label') ? [ensureId(trigger)] : [];
            listLabelledWritten = names.length ? names.join(' ') : null;
            life.attr(listboxEl, 'aria-labelledby', listLabelledWritten);
        }
        life.attr(listboxEl, 'aria-required', opts.required ? 'true' : null);
        life.attr(listboxEl, 'aria-invalid', input.getAttribute('aria-invalid') === 'true' ? 'true' : null);
        life.attr(root, 'data-ui-activity', opts.loading ? 'loading' : 'idle');
    }

    const syncAll = (reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh' = 'value'): void => {
        syncNative();
        syncListbox();
        syncDisplay(reason);
    };

    // ---------------------------------------------------------------- the popover
    const answerOpenRequest = (request: PopoverOpenRequest): boolean => {
        if (request.value && (opts.disabled === true || (entries.length === 0 && opts.allowsEmptyCollection !== true))) return false;
        let reason = request.reason as SelectOpenRequest['reason'];
        if (intent && intent.value === request.value && intent.reason === 'trigger') reason = 'trigger';
        else if (request.reason !== 'trigger' && request.reason !== 'command') reason = 'native';
        const detail: SelectOpenRequest = request.originalEvent ? { value: request.value, reason, originalEvent: request.originalEvent } : { value: request.value, reason };
        try {
            return opts.onOpenRequest?.(detail) !== false;
        } catch (failure: unknown) {
            reportHostError(root, failure);
            return true;
        }
    };
    const popoverOptions = (): PopoverOptions => {
        const o: PopoverOptions = {
            ...(opts.popover ?? {}),
            disabled: opts.disabled === true,
            triggerType: 'select',
            popupType: 'listbox',
            nonModal: false,
            closeOnFocusOut: true,
            restoreFocus: true,
            initialFocus: 'none',
            triggerAction: 'toggle',
            triggerAttributes: true,
            keyboardDismissDisabled: false,
            onOpenRequest: answerOpenRequest,
            onOpenChange: (open) => {
                if (!alive) return;
                O.send({ type: open ? 'NATIVE_OPEN' : 'NATIVE_CLOSE' });
                try {
                    opts.onOpenChange?.(open);
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
            },
        };
        if (opts.open !== undefined) o.open = opts.open;
        if (opts.defaultOpen !== undefined) o.defaultOpen = opts.defaultOpen;
        return o;
    };

    function requestOpen(strategy: FocusStrategy, reason: 'trigger' | 'command'): boolean {
        intentReason = reason;
        const result = O.send({ type: 'OPEN_INTENT', strategy });
        return result.kind === 'accepted';
    }
    function requestHide(reason: 'trigger' | 'command'): void {
        intentReason = reason;
        O.send({ type: 'HIDE_INTENT' });
    }

    // ---------------------------------------------------------------- effects
    const runV = (effect: VEffect, self: MachineOwner<VState, VContext, VEvent>): void => {
        if (!ready && effect.type !== 'release') return;
        switch (effect.type) {
            case 'raise': {
                const request = effect.request;
                const detail: SelectValueRequest = {
                    value: publicValue(mode(), request.value),
                    reason: request.reason,
                    ...(request.event ? { originalEvent: request.event } : {}),
                };
                let cancelled = false;
                try {
                    cancelled = opts.onValueRequest?.(detail) === false;
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                if (self.alive) self.send({ type: 'REQUESTED', serial: request.serial, cancelled });
                return;
            }
            case 'commit':
                syncAll('value');
                if (effect.user) {
                    field.edited();
                    field.commit();
                }
                field.refresh();
                syncRelations();
                return;
            case 'change':
                try {
                    opts.onValueChange?.({ value: publicValue(mode(), effect.value), reason: effect.reason });
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                return;
            case 'closeIfPolicy':
                requestHide('command');
                return;
            case 'converge':
                syncNative();
                syncListbox();
                return;
            case 'sync':
                syncAll('value');
                return;
            case 'release':
                return;
        }
    };

    const runO = (effect: OEffect, self: MachineOwner<OState, OContext, OEvent>): void => {
        switch (effect.type) {
            case 'popoverShow':
            case 'popoverHide': {
                const value = effect.type === 'popoverShow';
                // An uncontrolled popover acts on commands without asking; Select asks the host for every intent it starts (contract 3.4).
                // A controlled popover raises the request itself, through the answer below.
                if (!openControlled && !answerOpenRequest({ value, reason: intentReason })) {
                    if (self.alive) self.send({ type: 'SAMPLED', open: isOpen() });
                    return;
                }
                intent = { value, reason: intentReason };
                try {
                    if (value) popover.show();
                    else popover.hide();
                } finally {
                    intent = null;
                }
                return;
            }
            case 'sample':
                if (self.alive) self.send({ type: 'SAMPLED', open: isOpen() });
                return;
            case 'focusTarget': {
                const target = focusTarget(entries, V.snapshot.context.value, self.snapshot.context.strategy);
                if (target === null || !listbox.focusKey(target)) listbox.focusKey(null);
                return;
            }
            case 'resetTypeahead':
                typeahead.reset();
                return;
            case 'release':
                return;
        }
    };

    const runH = (effect: HEffect): void => {
        switch (effect.type) {
            case 'emitView': {
                life.attr(valuePart, 'hidden', '');
                const view = lastDescriptor ?? descriptor([], true, '');
                try {
                    opts.onViewChange?.({ view, revision: effect.revision, reason: effect.reason });
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                return;
            }
            case 'reveal':
                life.restoreAttrs(valuePart, ['hidden']);
                return;
            case 'release':
                return;
        }
    };

    // ---------------------------------------------------------------- the form
    let form: HTMLFormElement | null = null;
    let formScope: Scope | undefined;
    function bindForm(): void {
        const next = formOf(input);
        if (formScope?.alive && next === form) return;
        formScope?.destroy();
        formScope = undefined;
        form = next;
        formBehaviour = 'native';
        if (!form) return;
        const scope = life.child('form');
        formScope = scope;
        const read = observeFormValidation(scope, form, (behaviour) => {
            formBehaviour = behaviour;
            if (alive && V.alive) {
                syncNative();
                syncRelations();
            }
        });
        formBehaviour = read();
        observeFormReset(scope, input, ({ event, cancelled }) => {
            if (alive) V.send({ type: 'RESET', cancelled, event });
        });
    }

    // ---------------------------------------------------------------- field options
    let wrappedFor: ((value: string | readonly string[]) => unknown) | undefined;
    let wrapped: ((value: FieldValue) => ReturnType<NonNullable<SelectOptions['validate']>>) | undefined;
    function wrappedValidate(): typeof wrapped {
        const fn = opts.validate;
        if (!fn) return undefined;
        if (wrappedFor !== fn) {
            wrappedFor = fn;
            wrapped = (value) => (isEmptyField(value) ? undefined : fn(value as string | readonly string[]));
        }
        return wrapped;
    }
    const fieldSource = {
        value: (): FieldValue => publicValue(mode(), V.snapshot.context.value),
        baseline: (): FieldValue => publicValue(mode(), V.snapshot.context.baseline),
        equals: (a: FieldValue, b: FieldValue): boolean => (Array.isArray(a) && Array.isArray(b) ? sameKeys(a, b) : Object.is(a, b)),
        isEmpty: (value: FieldValue): boolean => isEmptyField(value),
    };
    const fieldOptions = () => {
        const validate = wrappedValidate();
        return {
            ...(validate ? { validate } : {}),
            ...(opts.invalid !== undefined ? { invalid: opts.invalid } : {}),
            ...(opts.validationBehavior ? { validationBehavior: opts.validationBehavior } : {}),
            source: fieldSource,
            events: 'native' as const,
        };
    };

    // ---------------------------------------------------------------- owners, created before anything attaches
    V = createOwner(valueMachine, { state: 'detached', context: initialV() }, { owner: 'select', run: runV });
    O = createOwner(openMachine, { state: 'detached', context: initialO() }, { owner: 'select', run: runO });
    H = createOwner(viewMachine, { state: 'detached', context: initialH() }, { owner: 'select', run: (effect) => runH(effect) });
    const stopOwners = (): void => {
        alive = false;
        V.stop();
        O.stop();
        H.stop();
    };

    try {
        // 1. the popup list. From here on the listbox is a nested root, so Select's optional parts are found without the items' own.
        const startValue = resolved.value ?? (initial.restoredValue ? normaliseValue(mode(), [...initial.restoredValue]) : (resolved.defaultValue ?? []));
        const startBaseline = initial.restoredBaseline ? normaliseValue(mode(), [...initial.restoredBaseline]) : (resolved.defaultValue ?? startValue);
        // The value channel starts with the collection empty, so the listbox is attached with the right selection.
        V.send({ type: 'START', settings: vSettings(), value: startValue, baseline: startBaseline, entries: [] });
        listbox = attachListBox(listboxEl, listOptions());
        life.defer(() => listbox.destroy());
        entries = scan();
        V.send({ type: 'COLLECTION', entries });
        ensureId(valuePart);
        if (!popup.id) life.attr(popup, 'id', generateId(doc, 'select'));
        label = optionalPart(root, 'label');
        description = optionalPart(root, 'description');
        error = optionalPart(root, 'error');
        if (label) ensureId(label);
        bindForm();
    } catch (failure: unknown) {
        stopOwners();
        life.destroy();
        throw failure;
    }

    // ---------------------------------------------------------------- Select's own listeners (before the field's)
    let suppressClick = false;
    let pressOpened = false;
    life.listen(trigger, 'pointerdown', (event) => {
        const e = event as PointerEvent;
        if (!e.isPrimary || e.button !== 0 || (e.pointerType !== 'mouse' && e.pointerType !== 'pen')) return;
        if (isDisabled()) return;
        suppressClick = true;
        pressOpened = true;
        const state = O.snapshot.state;
        if (state === 'open' || state === 'opening') requestHide('trigger');
        else if (!requestOpen(null, 'trigger')) trigger.focus();
    });
    life.listen(trigger, 'mousedown', (event) => {
        // Opening on press start must not let the button's own focus handling steal focus from the popup.
        if (pressOpened) event.preventDefault();
    });
    life.listen(
        trigger,
        'click',
        (event) => {
            if (!suppressClick) return;
            suppressClick = false;
            event.preventDefault();
            event.stopImmediatePropagation();
        },
        true,
    );
    const endPress = (): void => {
        life.task(() => {
            suppressClick = false;
            pressOpened = false;
        });
    };
    life.listen(doc, 'pointerup', endPress, true);
    life.listen(doc, 'pointercancel', endPress, true);

    let swallowSpaceUp = false;
    life.listen(trigger, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing || e.key === 'Process' || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
        if (isDisabled()) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (O.snapshot.state !== 'closed') return;
            e.preventDefault();
            requestOpen(e.key === 'ArrowDown' ? 'first' : 'last', 'command');
            return;
        }
        if (mode() !== 'single') return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            const move = moveForKey(e.key, 'horizontal', directionOf(trigger));
            const result = V.send({ type: 'STEP', delta: move === 'next' ? 1 : -1, event: e });
            if (result.kind === 'accepted') e.preventDefault();
            return;
        }
        if (!isTypeaheadKey(e)) return;
        if (e.key === ' ' && !typeahead.active) return;
        e.preventDefault();
        if (e.key === ' ') swallowSpaceUp = true;
        const c = V.snapshot.context;
        const from = c.entries.findIndex((entry) => entry.key === c.value[0]);
        const index = typeahead.search(e.key, c.entries.map((entry) => entry.label), from, (i) => !c.entries[i]?.disabled);
        const key = index === -1 ? undefined : c.entries[index]?.key;
        if (key !== undefined) V.send({ type: 'TYPE_RESULT', key, event: e });
        else typeahead.reset();
    });
    life.listen(trigger, 'keyup', (event) => {
        if ((event as KeyboardEvent).key === ' ' && swallowSpaceUp) {
            swallowSpaceUp = false;
            event.preventDefault();
        }
    });
    life.listen(trigger, 'focusout', () => {
        typeahead.reset();
    });
    life.listen(listboxEl, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.key !== 'Tab' || e.defaultPrevented || e.isComposing) return;
        // Tab leaves from the trigger: the focus-out closes the popup and the browser continues from there.
        trigger.focus({ preventScroll: true });
    });
    let labelScope: Scope | undefined;
    let labelBound: HTMLElement | null = null;
    function bindLabel(): void {
        if (labelBound === label && labelScope?.alive) return;
        labelScope?.destroy();
        labelScope = undefined;
        labelBound = label;
        if (!label) return;
        const scope = life.child('label');
        labelScope = scope;
        scope.listen(label, 'click', (event) => {
            event.preventDefault();
            if (!isDisabled()) trigger.focus();
        });
    }
    bindLabel();
    life.listen(input, 'focus', () => {
        // The hidden select is never a user's focus target (SEL-06): send focus to the trigger.
        if (!isDisabled()) trigger.focus();
    });
    const nativeEdit = (event: Event): void => {
        if (!alive) return;
        V.send({ type: 'NATIVE_EDIT', keys: [...input.selectedOptions].map((option) => option.value), event });
    };
    life.listen(input, 'input', nativeEdit);
    life.listen(input, 'change', nativeEdit);

    // ---------------------------------------------------------------- the popover, then the field
    syncNative();
    try {
        popover = attachPopover(root, popoverOptions());
        life.defer(() => popover.destroy());
        field = attachField<FieldValue>(root, fieldOptions());
        life.defer(() => field.destroy());
    } catch (failure: unknown) {
        stopOwners();
        life.destroy();
        throw failure;
    }
    // Three lifetimes write data-ui-root on the root; the family value is written last (contract 7.5).
    life.attr(root, 'data-ui-root', 'select');

    // The field projects its result on the hidden select; Select mirrors it onto the trigger and the listbox.
    const mirror = new MutationObserver(() => {
        if (alive) syncRelations();
    });
    mirror.observe(input, { attributes: true, attributeFilter: ['aria-invalid', 'aria-describedby'] });
    life.observe(mirror);

    life.defer(() => {
        // The hidden select goes back to the markup the host wrote: no options of ours remain.
        for (const option of createdOptions) option.remove();
        createdOptions = [];
        if (owns.text !== undefined && valuePart.textContent === owns.last) setText(valuePart, owns.text);
    });
    for (const [property, value] of HIDDEN_STYLE) life.style(input, property, value);

    // The owners start only now that everything they drive exists.
    O.send({ type: 'START', open: isOpen(), disabled: opts.disabled === true, allowsEmpty: opts.allowsEmptyCollection === true, empty: entries.length === 0 });
    H.send({ type: 'START' });
    ready = true;
    syncAll('attach');
    syncRelations();
    field.refresh();
    life.defer(stopOwners);
    if (opts.autoFocus && !isDisabled()) trigger.focus();

    const handle: SelectHandle = {
        update(options) {
            assertSelectOptions(options);
            if (!alive) return;
            const next = resolveOptions(options);
            if ((next.value !== undefined) !== controlled) throw new TypeError('A select cannot switch between controlled and uncontrolled value');
            if ((options.open !== undefined) !== openControlled) throw new TypeError('A select cannot switch between controlled and uncontrolled open state');
            const previous = { opts, resolved };
            opts = options;
            resolved = next;
            try {
                popover.update(popoverOptions());
                // The listbox is updated first and scanned second (contract 6.2).
                const c = V.snapshot.context;
                const value = next.value ?? (next.mode === c.settings.mode ? c.value : normaliseValue(next.mode, publicValue(c.settings.mode, c.value)));
                listbox.update({ ...listOptions(), selectionMode: next.mode, selectedKeys: [...value] });
            } catch (failure: unknown) {
                opts = previous.opts;
                resolved = previous.resolved;
                throw failure;
            }
            entries = rescan();
            V.send({ type: 'OPTIONS', settings: vSettings(), value: next.value, entries });
            field.update(fieldOptions());
            O.send({ type: 'OPTIONS', disabled: opts.disabled === true, allowsEmpty: opts.allowsEmptyCollection === true });
            O.send({ type: 'COLLECTION', empty: entries.length === 0 });
            bindLabel();
            syncAll('options');
            field.refresh();
            syncRelations();
        },
        refresh(argument) {
            if (!alive) return;
            listbox.refresh();
            entries = rescan();
            label = optionalPart(root, 'label');
            description = optionalPart(root, 'description');
            error = optionalPart(root, 'error');
            if (label) ensureId(label);
            bindLabel();
            bindForm();
            V.send({ type: 'COLLECTION', entries });
            O.send({ type: 'COLLECTION', empty: entries.length === 0 });
            field.refresh();
            syncRelations();
            if (argument?.viewRevision !== undefined) H.send({ type: 'ACK', revision: argument.viewRevision });
        },
        show(focus = null) {
            if (alive) requestOpen(focus, 'command');
        },
        hide() {
            if (!alive) return;
            const state = O.snapshot.state;
            if (state === 'open' || state === 'opening') requestHide('command');
        },
        toggle(focus = null) {
            if (!alive) return;
            const state = O.snapshot.state;
            if (state === 'open' || state === 'opening') requestHide('command');
            else requestOpen(focus, 'command');
        },
        focus(options) {
            if (alive && !isDisabled()) trigger.focus(options);
        },
        destroy() {
            if (!alive) return;
            alive = false;
            life.destroy();
        },
        get value() {
            return publicValue(mode(), V.snapshot.context.value);
        },
        get isOpen() {
            return alive ? isOpen() : false;
        },
        get isEmpty() {
            return V.snapshot.context.value.length === 0;
        },
        get selectedText() {
            return selectedText;
        },
        validation(): ValidationResult {
            return field.validation();
        },
    };
    return handle;
}
