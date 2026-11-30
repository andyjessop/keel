/**
 * ComboBox: a text input that owns a query, a popup holding a listbox that
 * the host fills, and a committed selection that is separate from the query
 * (contract `combobox`, revision 1). It composes three integrated families
 * through their public interfaces: `attachListBox` (the popup list, with
 * virtual focus on the input and controlled by ComboBox), `attachPopover`
 * (visibility, placement, dismissal) and `attachField` (validation display).
 *
 * Five flat owners (`machine.ts`): V the selection channel, Q the query
 * channel, O the popup lifecycle with the armed open intent, I focus and
 * pointer holds, H the host-rendered value handshake. This module has no
 * top-level reference to `window`, `document` or `HTMLElement` and imports no
 * element.
 */
import { CollectionError, scanCollection } from '../../internal/collection';
import { generateId, lifetime, optionalPart, owned, part, setValue } from '../../internal/controller';
import { formOf, mergeTokens, observeFormReset } from '../../internal/field';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { isApplePlatform, isEditingShortcut } from '../../internal/navigation';
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { currentModality } from '../../internal/modality';
import { attachPress } from '../../internal/press';
import { hideOutside } from '../../internal/overlay';
import type { Scope } from '../../internal/scope';
import { projectActivity, projectTokens } from '../../internal/state';
import { attachField, type FieldHandle, observeFormValidation } from '../form';
import { attachListBox, type ListBoxHandle, type ListBoxOptions, type SelectionRequest } from '../listbox';
import { attachPopover, type PopoverHandle, type PopoverOpenRequest, type PopoverOptions } from '../popover';
import {
    type HContext,
    type HEffect,
    type HEvent,
    type HState,
    type IContext,
    type IEffect,
    type IEvent,
    type IState,
    initialH,
    initialI,
    initialO,
    initialQ,
    initialV,
    interactionMachine,
    type OContext,
    type OEffect,
    type OEvent,
    type OState,
    popupMachine,
    type CaretPlan,
    type QContext,
    type QEffect,
    type QEvent,
    type QState,
    queryMachine,
    type Sel,
    type VContext,
    type VEffect,
    type VEvent,
    type VState,
    valueMachine,
    viewMachine,
} from './machine';
import {
    assertComboBoxOptions,
    commitDecision,
    ComboBoxStructureError,
    createFilter,
    type Entry,
    focusTarget,
    formatList,
    normaliseValue,
    publicValue,
    type Resolved,
    resolveOptions,
    sameKeys,
} from './model';
import { formatMessage, stringsFor } from './strings';
import type {
    ComboBoxHandle,
    ComboBoxInputRequest,
    ComboBoxOptions,
    ComboBoxValidationValue,
    ComboBoxValueRequest,
    ComboBoxViewDescriptor,
    FocusStrategy,
    ValidationBehavior,
    ValidationResult,
} from './types';

export type * from './types';
export { assertComboBoxOptions, commitDecision, ComboBoxStructureError, createFilter, focusTarget, formatList, normaliseKey, normaliseValue, publicValue, resolveOptions } from './model';
export { COMBOBOX_STRINGS, formatMessage, stringsFor } from './strings';

const TEXT_TYPES = ['text', 'search', 'url', 'tel', 'email', 'password'];

/** The structure identity the element compares: the required parts and the optional trigger. */
export function comboBoxStructure(root: HTMLElement): readonly unknown[] {
    const one = (name: string): HTMLElement | null => {
        const found = owned(root, `[data-ui-part="${name}"]`);
        return found.length === 1 ? (found[0] as HTMLElement) : null;
    };
    return [one('input'), one('popup'), one('listbox'), owned(root, '[data-ui-part="trigger"]')[0] ?? null];
}
export function comboBoxPartsComplete(root: HTMLElement): boolean {
    const [input, popup, listbox] = comboBoxStructure(root);
    return !!input && !!popup && !!listbox;
}

function reportHostError(root: Element, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}
const tokens = (value: string | null): string[] => (value ?? '').split(/\s+/).filter(Boolean);
function behaviourAttribute(root: Element): ValidationBehavior | undefined {
    const value = root.getAttribute('data-ui-validation-behavior');
    return value === 'native' || value === 'aria' ? value : undefined;
}

interface Item {
    readonly key: string;
    readonly label: string;
    readonly disabled: boolean;
    readonly element: HTMLElement;
    readonly visible: boolean;
}
type FieldValue = { value: string | null | string[]; inputValue: string; selectedKey: string | null };

export function attachCombobox(root: HTMLElement, initial: ComboBoxOptions = {}): ComboBoxHandle {
    assertComboBoxOptions(initial);
    const life = lifetime(root, 'combobox');
    const doc = root.ownerDocument;
    let input!: HTMLInputElement;
    let popup!: HTMLElement;
    let listboxEl!: HTMLElement;
    try {
        const i = part(root, 'input');
        if (!(i instanceof HTMLInputElement) || !TEXT_TYPES.includes(i.type)) throw new Error('The combobox input part must be a text-type <input>');
        input = i;
        popup = part(root, 'popup');
        listboxEl = part(root, 'listbox');
        if (!popup.contains(listboxEl) || popup === listboxEl) throw new Error('The combobox listbox part must be inside the popup part');
        if (listboxEl.localName.startsWith('ui-') || listboxEl.querySelector('ui-listbox')) throw new Error('The combobox listbox part must be a plain element: ComboBox attaches the listbox behaviour itself');
        if (owned(root, '[data-ui-part="option"]').length || listboxEl.querySelector('[data-ui-part="option"]'))
            throw new ComboBoxStructureError('Legacy combobox markup: parts named "option" are now "item" with data-ui-key inside a "listbox" part inside "popup"; see the migration notes in docs/components/combobox.md');
        const legacy = optionalPart(root, 'value');
        if (legacy instanceof HTMLInputElement) throw new ComboBoxStructureError('Legacy combobox markup: a hidden input with data-ui-part="value" is no longer used; the controller creates its own hidden inputs from the name option');
        if (legacy && (legacy.contains(input) || popup.contains(legacy) || input.contains(legacy))) throw new Error('The combobox value part must be outside the input and the popup');
        const g = optionalPart(root, 'group');
        if (g?.contains(popup)) throw new Error('The combobox popup must be outside the group part');
        optionalPart(root, 'trigger');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const trigger = optionalPart<HTMLButtonElement>(root, 'trigger');
    if (trigger && !(trigger instanceof HTMLButtonElement)) {
        life.destroy();
        throw new Error('The combobox trigger must be a native <button>');
    }
    const group = optionalPart(root, 'group');
    const valuePart = optionalPart(root, 'value');
    let statusPart: HTMLElement | null = null;

    // ------------------------------------------------------------------ state held outside the machines
    let opts: ComboBoxOptions = initial;
    let resolved: Resolved = resolveOptions(initial);
    const controlled = resolved.value !== undefined;
    const controlledQuery = resolved.controlledQuery;
    let alive = true;
    let ready = false;
    let items: Item[] = [];
    let entries: Entry[] = [];
    const memory = new Map<string, string>();
    let lastLabel = '';
    let lastKey: string | null = null;
    let listbox!: ListBoxHandle;
    let popover!: PopoverHandle;
    let field!: FieldHandle<FieldValue>;
    let announcer: Announcer | null = null;
    let label: HTMLElement | null = null;
    let description: HTMLElement | null = null;
    let error: HTMLElement | null = null;
    let formBehaviour: ValidationBehavior = 'native';
    let releaseIsolation: (() => void) | undefined;
    let created: HTMLInputElement[] = [];
    let ownedHidden = new Set<HTMLElement>();
    let managedDescribed: string[] = [];
    let atFocus: { query: string; value: readonly string[] } = { query: '', value: [] };
    let displayedText = '';
    let written: { text?: string; last?: string | null } = {};
    let managedTrigger: { label: string | null; labelledby: string | null } = { label: null, labelledby: null };
    let listWritten: { label: string | null; labelledby: string | null } = { label: null, labelledby: null };
    let lastDescriptor: ComboBoxViewDescriptor | undefined;
    let lastCount = -1;
    let lastSection: string | null = null;
    /** The custom text a custom commit last processed: a second Enter on the same text is not a commit. */
    let customCommitted: string | null = null;
    const hostDefault = input.defaultValue;

    const locale = (): string => localeOf(root);
    const mode = (): 'single' | 'multiple' => resolved.mode;
    const isOpen = (): boolean => popup.matches(':popover-open');
    const unavailable = (): boolean => opts.disabled === true || opts.readOnly === true;
    const hostMode = (): boolean => !!valuePart && valuePart.getAttribute('data-ui-content') === 'host';
    const effectiveBehaviour = (): ValidationBehavior => opts.validationBehavior ?? behaviourAttribute(root) ?? formBehaviour;
    const strings = () => stringsFor(locale());
    const message = (name: 'buttonLabel' | 'listboxLabel' | 'countAnnouncement' | 'selectedAnnouncement'): string => opts.messages?.[name] ?? strings()[name];

    let V!: MachineOwner<VState, VContext, VEvent>;
    let Q!: MachineOwner<QState, QContext, QEvent>;
    let O!: MachineOwner<OState, OContext, OEvent>;
    let I!: MachineOwner<IState, IContext, IEvent>;
    let H!: MachineOwner<HState, HContext, HEvent>;

    // ------------------------------------------------------------------ the collection and labels
    const hiddenUp = (el: HTMLElement): boolean => {
        for (let n: HTMLElement | null = el; n && n !== listboxEl; n = n.parentElement) if (n.hasAttribute('hidden') || n.hasAttribute('inert')) return true;
        return false;
    };
    const hostDisabled = (el: HTMLElement): boolean => el.matches(':disabled,[disabled],[data-ui-disabled],[aria-disabled="true"]');
    function scan(): Item[] {
        const list = scanCollection(listboxEl, '[data-ui-part="item"]', '[data-ui-part="section"]', { isDisabled: hostDisabled });
        return list.map((entry) => ({ key: entry.key, label: entry.textValue, disabled: entry.disabled || resolved.disabledKeys.has(entry.key), element: entry.element, visible: !hiddenUp(entry.element) }));
    }
    const labelOf = (key: string): string => items.find((item) => item.key === key)?.label ?? memory.get(key) ?? '';
    const knownLabel = (key: string): boolean => items.some((item) => item.key === key) || memory.has(key);
    function rescan(): void {
        try {
            items = scan();
        } catch (failure: unknown) {
            if (!(failure instanceof CollectionError)) throw failure;
        }
        entries = items.filter((item) => item.visible).map((item) => ({ key: item.key, label: item.label, disabled: item.disabled }));
        const selected = new Set(V ? V.snapshot.context.value : []);
        for (const item of items) if (selected.has(item.key)) memory.set(item.key, item.label);
        for (const key of [...memory.keys()]) if (!selected.has(key)) memory.delete(key);
    }
    const committedLabel = (): string => {
        const v = V.snapshot.context.value;
        return mode() === 'single' && v[0] !== undefined ? labelOf(v[0]) : '';
    };
    const selectedLabels = (): string[] => V.snapshot.context.value.filter(knownLabel).map(labelOf);

    // ------------------------------------------------------------------ built-in filtering (5.7)
    function projectFilter(): void {
        if (!resolved.builtInFilter) {
            for (const el of ownedHidden) life.restoreAttrs(el, ['hidden']);
            ownedHidden = new Set();
            return;
        }
        const query = O.snapshot.context.showAll ? '' : Q.snapshot.context.accepted;
        const fn = opts.defaultFilter ?? createFilter(locale()).contains;
        const sections = new Map<HTMLElement, boolean>();
        for (const item of items) {
            const host = item.element.hasAttribute('hidden') && !ownedHidden.has(item.element);
            let match = !host;
            if (match) {
                try {
                    match = fn(item.label, query);
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                    match = true;
                }
                if (match) {
                    if (ownedHidden.delete(item.element)) life.restoreAttrs(item.element, ['hidden']);
                } else {
                    life.attr(item.element, 'hidden', '');
                    ownedHidden.add(item.element);
                }
            }
            const section = item.element.closest<HTMLElement>('[data-ui-part="section"]');
            if (section && listboxEl.contains(section)) sections.set(section, (sections.get(section) ?? false) || (match && !host));
        }
        for (const [section, any] of sections) {
            const host = section.hasAttribute('hidden') && !ownedHidden.has(section);
            if (host) continue;
            if (any) {
                if (ownedHidden.delete(section)) life.restoreAttrs(section, ['hidden']);
            } else {
                life.attr(section, 'hidden', '');
                ownedHidden.add(section);
            }
        }
        listbox.refresh();
        rescan();
    }

    // ------------------------------------------------------------------ projections
    function writeValueText(text: string): void {
        if (!valuePart) return;
        if (written.text === undefined) written.text = valuePart.textContent ?? '';
        if (valuePart.textContent !== text) valuePart.textContent = text;
        written.last = text;
    }
    function syncDisplay(reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh' = 'value'): void {
        const labels = selectedLabels();
        const text = formatList(locale(), labels);
        displayedText = text;
        if (!valuePart) return;
        const empty = labels.length === 0;
        projectTokens(life, valuePart, [empty && 'empty']);
        if (hostMode()) {
            const selected = V.snapshot.context.value.filter(knownLabel).map((key) => ({ key, label: labelOf(key), element: items.find((item) => item.key === key)?.element ?? null }));
            lastDescriptor = { value: valuePart, selected, selectedText: text, isPlaceholder: empty };
            if (H.alive) H.send({ type: 'RENDER', reason, signature: JSON.stringify([V.snapshot.context.value, labels, empty]) });
        } else writeValueText(empty ? (opts.valuePlaceholder ?? '') : text);
    }
    const ensureId = (el: HTMLElement): string => {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'combobox'));
        return el.id;
    };
    const ownBool = (el: HTMLElement, name: string, on: boolean): void => {
        if (on) life.attr(el, name, '');
        else life.restoreAttrs(el, [name]);
    };
    function syncControlAttrs(): void {
        const behaviour = effectiveBehaviour();
        const required = opts.required === true && (mode() === 'single' || V.snapshot.context.value.length === 0);
        ownBool(input, 'disabled', opts.disabled === true);
        ownBool(input, 'readonly', opts.readOnly === true);
        ownBool(input, 'required', required && behaviour === 'native');
        if (required && behaviour === 'aria') life.attr(input, 'aria-required', 'true');
        else life.restoreAttrs(input, ['aria-required']);
        life.attr(input, 'role', 'combobox');
        life.attr(input, 'aria-autocomplete', 'list');
        life.attr(input, 'autocomplete', 'off');
        life.attr(input, 'autocorrect', 'off');
        life.attr(input, 'spellcheck', 'false');
        const carrier = resolved.textMode && opts.name ? opts.name : null;
        life.attr(input, 'name', carrier);
        life.attr(input, 'form', resolved.textMode && opts.form ? opts.form : input.getAttribute('form'));
        if (trigger) ownBool(trigger, 'disabled', unavailable());
    }
    function syncHidden(): void {
        const wanted = !resolved.textMode && opts.name ? (V.snapshot.context.value.length ? [...V.snapshot.context.value] : ['']) : [];
        const same = wanted.length === created.length && wanted.every((v, i) => created[i]?.value === v);
        if (!same) {
            for (const el of created) el.remove();
            created = wanted.map((value) => {
                const el = doc.createElement('input');
                el.type = 'hidden';
                el.value = value;
                el.setAttribute('data-ui-generated', 'combobox');
                root.append(el);
                return el;
            });
        }
        for (const el of created) {
            el.name = opts.name ?? '';
            if (opts.form) el.setAttribute('form', opts.form);
            else el.removeAttribute('form');
            el.disabled = opts.disabled === true;
        }
    }
    function syncRelations(): void {
        const open = isOpen();
        life.attr(input, 'aria-expanded', String(open));
        life.attr(input, 'aria-controls', open ? ensureId(listboxEl) : null);
        // The input is described by the value part, after the field's own tokens.
        if (valuePart) {
            const ids = [ensureId(valuePart)];
            life.attr(input, 'aria-describedby', mergeTokens(input.getAttribute('aria-describedby'), ids, managedDescribed));
            managedDescribed = ids;
        }
        if (trigger) {
            life.attr(trigger, 'tabindex', '-1');
            life.attr(trigger, 'aria-haspopup', 'listbox');
            life.attr(trigger, 'aria-expanded', String(open));
            life.attr(trigger, 'aria-controls', open ? ensureId(listboxEl) : null);
            const hostLabel = trigger.hasAttribute('aria-label') && trigger.getAttribute('aria-label') !== managedTrigger.label;
            const hostLabelledby = trigger.hasAttribute('aria-labelledby') && trigger.getAttribute('aria-labelledby') !== managedTrigger.labelledby;
            if (!hostLabel && !hostLabelledby) {
                const text = message('buttonLabel');
                life.attr(trigger, 'aria-label', text);
                const names = [ensureId(trigger), ...(label ? [ensureId(label)] : [])];
                life.attr(trigger, 'aria-labelledby', names.join(' '));
                managedTrigger = { label: text, labelledby: names.join(' ') };
            }
        }
        const hostNamed =
            (listboxEl.hasAttribute('aria-label') && listboxEl.getAttribute('aria-label') !== listWritten.label) ||
            (listboxEl.hasAttribute('aria-labelledby') && listboxEl.getAttribute('aria-labelledby') !== listWritten.labelledby);
        if (!hostNamed) {
            if (label) {
                life.restoreAttrs(listboxEl, ['aria-label']);
                const value = ensureId(label);
                life.attr(listboxEl, 'aria-labelledby', value);
                listWritten = { label: null, labelledby: value };
            } else {
                const text = message('listboxLabel');
                life.restoreAttrs(listboxEl, ['aria-labelledby']);
                life.attr(listboxEl, 'aria-label', text);
                listWritten = { label: text, labelledby: null };
            }
        }
        projectActivity(life, root, opts.loading ? 'loading' : 'idle', opts.result ?? 'none');
        projectTokens(life, root, [opts.stale && 'stale']);
    }
    const listOptions = (): ListBoxOptions => {
        const o: ListBoxOptions = {
            selectionMode: mode(),
            selectedKeys: [...V.snapshot.context.value],
            disallowEmptySelection: false,
            selectionBehavior: 'toggle',
            disabledKeys: [...resolved.disabledKeys],
            disabledBehavior: 'all',
            shouldFocusOnHover: true,
            shouldSelectOnPressUp: true,
            escapeKeyBehavior: 'none',
            actions: false,
            virtualFocus: { owner: input },
            loading: opts.loading === true,
            ...(opts.shouldFocusWrap ? { shouldFocusWrap: true } : {}),
            onSelectionChange: (request: SelectionRequest) => {
                if (alive) V.send({ type: 'LIST_REQUEST', keys: request.value, reason: request.reason as never, ...(request.originalEvent ? { event: request.originalEvent } : {}) });
                return false;
            },
            onAction: () => {
                // A link item navigated: the popup closes and the item is never the committed value.
                if (!alive) return;
                I.send({ type: 'PICKED' });
                O.send({ type: 'DISARM' });
                O.send({ type: 'HIDE_INTENT' });
            },
            onLoadMore: (detail) => {
                if (alive) opts.onLoadMore?.(detail);
            },
        };
        if (opts.scrollOffset !== undefined) o.scrollOffset = opts.scrollOffset;
        const m: Record<string, string> = {};
        if (opts.messages?.loadingMore) m['loadingMore'] = opts.messages.loadingMore;
        if (opts.messages?.noResults) m['noResults'] = opts.messages.noResults;
        if (Object.keys(m).length) o.messages = m;
        return o;
    };
    const syncAll = (reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh' = 'value'): void => {
        syncControlAttrs();
        syncHidden();
        listbox.update(listOptions());
        rescan();
        syncDisplay(reason);
        syncRelations();
    };

    // ------------------------------------------------------------------ selection and caret helpers
    const selection = (): Sel | null => {
        try {
            return { start: input.selectionStart, end: input.selectionEnd };
        } catch {
            return null;
        }
    };
    function applyPlan(plan: CaretPlan): void {
        if (doc.activeElement !== input) return;
        try {
            if (plan.kind === 'select' && plan.selection.start !== null && plan.selection.end !== null) input.setSelectionRange(plan.selection.start, plan.selection.end);
            else if (plan.kind === 'suffix') {
                const at = Math.max(0, input.value.length - plan.distance);
                input.setSelectionRange(at, at);
            }
        } catch {
            // Types without a selection API (email) keep the native caret.
        }
    }
    const queryText = (): string => Q.snapshot.context.accepted;

    // ------------------------------------------------------------------ popover
    const answerOpenRequest = (request: PopoverOpenRequest): boolean => {
        if (request.value && (unavailable() || (entries.length === 0 && opts.allowsEmptyCollection !== true))) return false;
        return true;
    };
    const popoverOptions = (): PopoverOptions => ({
        ...(opts.popover ?? {}),
        disabled: false,
        triggerElement: input,
        triggerType: 'combobox',
        popupType: 'listbox',
        triggerAction: 'none',
        triggerAttributes: false,
        anchor: group ?? input,
        closeOnFocusOut: false,
        restoreFocus: false,
        initialFocus: 'none',
        keyboardDismissDisabled: false,
        shouldCloseOnInteractOutside: (el: Element) => !(input.contains(el) || group?.contains(el) || trigger?.contains(el) || valuePart?.contains(el)),
        onOpenRequest: answerOpenRequest,
        onOpenChange: (open) => {
            if (!alive) return;
            O.send({ type: open ? 'NATIVE_OPEN' : 'NATIVE_CLOSE' });
        },
    });
    function showCount(): void {
        if (!announcer) return;
        const count = entries.length;
        const apple = isApplePlatform();
        if (O.snapshot.state === 'open' && lastCount === -1 && listbox.focusedKey !== null && !apple) {
            lastCount = count;
            return;
        }
        lastCount = count;
        announcer.announce(formatMessage(message('countAnnouncement'), { optionCount: count }, locale(), count));
    }

    // ------------------------------------------------------------------ effects
    const runV = (effect: VEffect, self: MachineOwner<VState, VContext, VEvent>): void => {
        if (!ready && effect.type !== 'release') return;
        switch (effect.type) {
            case 'raise': {
                const request = effect.request;
                const single = mode() === 'single';
                const detail: ComboBoxValueRequest = {
                    value: publicValue(mode(), request.value),
                    reason: request.reason,
                    label: single && request.value[0] !== undefined ? labelOf(request.value[0]) : '',
                    ...(request.key !== undefined ? { key: request.key } : {}),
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
                lastLabel = committedLabel();
                lastKey = mode() === 'single' ? (V.snapshot.context.value[0] ?? null) : null;
                if (effect.user) {
                    field.edited();
                    field.commit();
                    if (announcer && isApplePlatform() && doc.activeElement === input && mode() === 'single' && V.snapshot.context.value[0] !== undefined)
                        announcer.announce(formatMessage(message('selectedAnnouncement'), { optionText: committedLabel() }, locale()));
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
            case 'labelQuery': {
                I.send({ type: 'PICKED' });
                const text = mode() === 'single' && effect.keys[0] !== undefined ? labelOf(effect.keys[0]) : '';
                Q.send({ type: 'SET', text, reason: 'select' });
                return;
            }
            case 'hideIfSingle':
                if (mode() === 'single' && V.snapshot.context.value.length > 0) {
                    O.send({ type: 'DISARM' });
                    O.send({ type: 'HIDE_INTENT' });
                }
                return;
            case 'converge':
                syncHidden();
                listbox.update(listOptions());
                return;
            case 'sync':
                syncAll('value');
                return;
            case 'release':
                return;
        }
    };

    const runQ = (effect: QEffect, self: MachineOwner<QState, QContext, QEvent>): void => {
        switch (effect.type) {
            case 'request': {
                const p = effect.proposal;
                const detail: ComboBoxInputRequest = { value: p.value, reason: p.reason, ...(p.inputType ? { inputType: p.inputType } : {}), ...(p.event ? { originalEvent: p.event } : {}) };
                let cancelled = false;
                try {
                    cancelled = opts.onInputRequest?.(detail) === false;
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                if (self.alive) self.send({ type: 'REQUESTED', id: p.id, cancelled });
                return;
            }
            case 'sync':
                if (input.value !== queryText() && Q.snapshot.state !== 'composing') setValue(input, queryText());
                applyPlan(effect.plan);
                if (ready) {
                    O.send({ type: 'QUERY_CHANGED' });
                    if (isOpen() && resolved.builtInFilter) projectFilter();
                    if (!isOpen() && O.snapshot.state === 'closed') syncHiddenFilterIfNeeded();
                }
                return;
            case 'arm':
                O.send({ type: 'ARM', trigger: 'input' });
                return;
            case 'emptied':
                if (queryText() === '') V.send({ type: 'CLEAR', explicit: false });
                return;
            case 'clearHighlight':
                listbox.highlight(null);
                return;
            case 'fieldEdited':
                if (ready) field.edited();
                return;
            case 'fieldRefresh':
                if (ready) field.refresh();
                return;
            case 'release':
                return;
        }
    };
    function syncHiddenFilterIfNeeded(): void {
        // Frozen while closed (5.7): nothing to do. Present so the intent is explicit.
    }

    const runO = (effect: OEffect, self: MachineOwner<OState, OContext, OEvent>): void => {
        switch (effect.type) {
            case 'projectFilter':
                if (ready || resolved.builtInFilter) projectFilter();
                return;
            case 'popoverShow':
                if (!answerOpenRequest({ value: true, reason: 'command' } as PopoverOpenRequest)) {
                    if (self.alive) self.send({ type: 'SAMPLED', open: isOpen() });
                    return;
                }
                popover.show();
                return;
            case 'popoverHide':
                popover.hide();
                return;
            case 'sample':
                if (self.alive) self.send({ type: 'SAMPLED', open: isOpen() });
                return;
            case 'focusTarget': {
                const target = focusTarget(entries, V.snapshot.context.value, self.snapshot.context.strategy);
                if (target !== null) listbox.highlight(target);
                return;
            }
            case 'isolate': {
                releaseIsolation?.();
                const keep = [input, popup, trigger, group, label, description, error, valuePart, statusPart].filter((el): el is HTMLElement => !!el);
                releaseIsolation = hideOutside(life, keep);
                return;
            }
            case 'releaseIsolate':
                releaseIsolation?.();
                releaseIsolation = undefined;
                return;
            case 'clearHighlight':
                listbox.highlight(null);
                return;
            case 'announceCount':
                showCount();
                return;
            case 'notifyOpen':
                try {
                    if (effect.open) opts.onOpenChange?.(true, self.snapshot.context.trigger ?? 'manual');
                    else {
                        lastCount = -1;
                        lastSection = null;
                        opts.onOpenChange?.(false);
                    }
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                return;
            case 'projectOpen':
                syncRelations();
                return;
            case 'release':
                return;
        }
    };

    const baselineQuery = (): string => {
        if (opts.defaultInputValue !== undefined) return opts.defaultInputValue;
        const base = V.snapshot.context.baseline;
        if (mode() === 'single' && base[0] !== undefined) return labelOf(base[0]);
        return hostDefault;
    };
    function blurRule(): void {
        if (!alive) return;
        if (opts.readOnly !== true) {
            const decision = commitDecision({ custom: resolved.custom, mode: mode(), value: V.snapshot.context.value, label: committedLabel(), query: queryText() });
            if (decision.kind === 'revert') Q.send({ type: 'SET', text: decision.text, reason: 'blur' });
            else if (decision.kind === 'custom') {
                customCommitted = queryText();
                V.send({ type: 'CUSTOM' });
            }
        }
        O.send({ type: 'DISARM' });
        O.send({ type: 'HIDE_INTENT' });
        listbox.highlight(null);
        const c = V.snapshot.context;
        if (atFocus.query !== queryText() || !sameKeys(atFocus.value, c.value)) field.commit();
    }
    let holdScope: Scope | undefined;
    const runI = (effect: IEffect): void => {
        switch (effect.type) {
            case 'snapshotAtFocus':
                atFocus = { query: queryText(), value: V.snapshot.context.value };
                O.send({ type: 'FOCUS', focused: true });
                return;
            case 'armFocus':
                if (!unavailable()) O.send({ type: 'ARM', trigger: 'focus' });
                return;
            case 'blurRule':
                O.send({ type: 'FOCUS', focused: false });
                blurRule();
                return;
            case 'refocusInput':
                input.focus({ preventScroll: true });
                return;
            case 'release':
                return;
        }
    };
    const runH = (effect: HEffect): void => {
        if (!valuePart) return;
        switch (effect.type) {
            case 'emitView':
                life.attr(valuePart, 'hidden', '');
                try {
                    opts.onViewChange?.({ view: lastDescriptor ?? { value: valuePart, selected: [], selectedText: '', isPlaceholder: true }, revision: effect.revision, reason: effect.reason });
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                return;
            case 'reveal':
                life.restoreAttrs(valuePart, ['hidden']);
                return;
            case 'release':
                return;
        }
    };

    // ------------------------------------------------------------------ the form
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
            if (alive && ready) syncControlAttrs();
        });
        formBehaviour = read();
        observeFormReset(scope, input, ({ event, cancelled }) => {
            if (!alive) return;
            V.send({ type: 'RESET', cancelled, event });
            Q.send({ type: 'RESET', cancelled, event, baseline: baselineQuery() });
            if (!cancelled) {
                O.send({ type: 'DISARM' });
                O.send({ type: 'HIDE_INTENT' });
            }
        });
    }
    const fieldValue = (value: readonly string[], query: string): FieldValue => ({ value: publicValue(mode(), value), inputValue: query, selectedKey: value[0] ?? null });
    let wrappedFor: unknown;
    let wrapped: ((v: FieldValue) => ReturnType<NonNullable<ComboBoxOptions['validate']>>) | undefined;
    const fieldOptions = () => {
        const fn = opts.validate;
        if (fn && wrappedFor !== fn) {
            wrappedFor = fn;
            wrapped = (v) => (mode() === 'multiple' && (v.value as string[]).length === 0 ? undefined : fn(v as ComboBoxValidationValue));
        } else if (!fn) {
            wrappedFor = undefined;
            wrapped = undefined;
        }
        return {
            ...(wrapped ? { validate: wrapped } : {}),
            ...(opts.invalid !== undefined ? { invalid: opts.invalid } : {}),
            ...(opts.validationBehavior ? { validationBehavior: opts.validationBehavior } : {}),
            names: opts.name ? [opts.name] : [],
            source: {
                value: () => fieldValue(V.snapshot.context.value, queryText()),
                baseline: () => fieldValue(V.snapshot.context.baseline, baselineQuery()),
                equals: (a: FieldValue, b: FieldValue) => a.inputValue === b.inputValue && (Array.isArray(a.value) && Array.isArray(b.value) ? sameKeys(a.value, b.value) : a.value === b.value),
                isEmpty: (v: FieldValue) => v.selectedKey === null && (!Array.isArray(v.value) || v.value.length === 0) && v.inputValue === '',
            },
            events: 'native' as const,
        };
    };

    // ------------------------------------------------------------------ owners (created before anything attaches)
    V = createOwner(valueMachine, { state: 'detached', context: initialV() }, { owner: 'combobox', run: runV });
    Q = createOwner(queryMachine, { state: 'detached', context: initialQ() }, { owner: 'combobox', run: runQ });
    O = createOwner(popupMachine, { state: 'detached', context: initialO() }, { owner: 'combobox', run: runO });
    I = createOwner(interactionMachine, { state: 'detached', context: initialI() }, { owner: 'combobox', run: (e) => runI(e) });
    H = createOwner(viewMachine, { state: 'detached', context: initialH() }, { owner: 'combobox', run: (e) => runH(e) });
    const stopOwners = (): void => {
        alive = false;
        V.stop();
        Q.stop();
        O.stop();
        I.stop();
        H.stop();
    };
    const vSettings = () => ({ mode: mode(), controlled, bothControlled: controlled && controlledQuery });

    try {
        const startValue = resolved.value ?? (initial.restoredValue ? normaliseValue(mode(), [...initial.restoredValue]) : (resolved.defaultValue ?? []));
        const startBaseline = initial.restoredBaseline ? normaliseValue(mode(), [...initial.restoredBaseline]) : (resolved.defaultValue ?? startValue);
        V.send({ type: 'START', settings: vSettings(), value: startValue, baseline: startBaseline });
        ensureId(popup);
        ensureId(listboxEl);
        syncControlAttrs();
        listbox = attachListBox(listboxEl, listOptions());
        life.defer(() => listbox.destroy());
        label = optionalPart(root, 'label');
        description = optionalPart(root, 'description');
        error = optionalPart(root, 'error');
        // The listbox is a nested root now, so its own status part is no longer ours.
        statusPart = optionalPart(root, 'status');
        if (label) ensureId(label);
        rescan();
        lastLabel = committedLabel();
        lastKey = mode() === 'single' ? (V.snapshot.context.value[0] ?? null) : null;
        const startQuery = controlledQuery ? (opts.inputValue as string) : (initial.restoredInputValue ?? opts.defaultInputValue ?? (mode() === 'single' && startValue[0] !== undefined ? labelOf(startValue[0]) : hostDefault));
        Q.send({ type: 'START', controlled: controlledQuery, value: startQuery, baseline: baselineQuery() });
        bindForm();
    } catch (failure: unknown) {
        stopOwners();
        life.destroy();
        throw failure;
    }

    // ------------------------------------------------------------------ ComboBox's own listeners (before the field's)
    const selectionOf = (): Sel | null => selection();
    life.listen(input, 'beforeinput', () => {
        Q.send({ type: 'BEFORE_INPUT', value: input.value, selection: selectionOf() });
    });
    life.listen(input, 'input', (event) => {
        const e = event as InputEvent;
        Q.send({ type: 'INPUT', value: input.value, selection: selectionOf(), composing: e.isComposing === true, inputType: e.inputType ?? 'insertText', event });
    });
    life.listen(input, 'compositionstart', () => {
        Q.send({ type: 'COMPOSITION_START' });
    });
    life.listen(input, 'compositionend', (event) => {
        Q.send({ type: 'COMPOSITION_END', value: input.value, selection: selectionOf(), event, forced: false });
    });
    life.listen(input, 'focusin', () => {
        I.send({ type: 'FOCUS_IN' });
    });
    life.listen(input, 'focusout', (event) => {
        const related = (event as FocusEvent).relatedTarget as Element | null;
        if (Q.snapshot.state === 'composing') Q.send({ type: 'COMPOSITION_END', value: input.value, selection: selectionOf(), forced: true });
        const inside = !!related && !!(popup.contains(related) || trigger?.contains(related) || valuePart?.contains(related));
        I.send({ type: 'FOCUS_OUT', related: inside ? 'inside' : related ? 'outside' : 'none' });
    });

    const dirtyTarget = (): string | null => {
        if (resolved.custom && V.snapshot.context.value.length === 0) return null;
        const target = committedLabel();
        return queryText() === target ? null : target;
    };
    const closePopup = (): void => {
        O.send({ type: 'DISARM' });
        O.send({ type: 'HIDE_INTENT' });
    };
    life.listen(input, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.target !== input || e.isComposing || e.key === 'Process' || e.key === 'Dead' || e.keyCode === 229) return;
        if (opts.readOnly || opts.disabled || e.altKey || e.ctrlKey || e.metaKey || isEditingShortcut(e)) return;
        const open = O.snapshot.state === 'open';
        switch (e.key) {
            case 'ArrowDown':
            case 'ArrowUp':
                if (!open) {
                    O.send({ type: 'OPEN_INTENT', strategy: e.key === 'ArrowDown' ? 'first' : 'last' });
                    return;
                }
                e.preventDefault();
                listbox.highlight(e.key === 'ArrowDown' ? 'next' : 'previous');
                return;
            case 'PageDown':
            case 'PageUp':
                if (!open) return;
                e.preventDefault();
                listbox.highlight(e.key === 'PageDown' ? 'pageNext' : 'pagePrevious');
                return;
            case 'ArrowLeft':
            case 'ArrowRight':
                if (open) listbox.highlight(null);
                return;
            case 'Enter': {
                if (open && listbox.focusedKey !== null) {
                    e.preventDefault();
                    I.send({ type: 'PICKED' });
                    listbox.activateHighlighted(e);
                    return;
                }
                const decision = commitDecision({ custom: resolved.custom, mode: mode(), value: V.snapshot.context.value, label: committedLabel(), query: queryText() });
                if (decision.kind === 'custom' && queryText() !== customCommitted) {
                    e.preventDefault();
                    customCommitted = queryText();
                    V.send({ type: 'CUSTOM', event: e });
                } else if (decision.kind === 'revert') Q.send({ type: 'SET', text: decision.text, reason: 'commit', event: e });
                if (open || O.snapshot.state === 'opening') closePopup();
                else O.send({ type: 'DISARM' });
                return;
            }
            case 'Escape': {
                const target = dirtyTarget();
                if (open || O.snapshot.state === 'opening') {
                    e.preventDefault();
                    if (target !== null) Q.send({ type: 'SET', text: target, reason: 'escape', event: e });
                    closePopup();
                    return;
                }
                if (target !== null) {
                    e.preventDefault();
                    Q.send({ type: 'SET', text: target, reason: 'escape', event: e });
                }
                O.send({ type: 'DISARM' });
                return;
            }
            default:
        }
    });

    // pointer holds (7.4)
    function startHold(): void {
        if (I.snapshot.state !== 'focused') return;
        I.send({ type: 'HOLD_START' });
        holdScope?.destroy();
        const scope = life.child('hold');
        holdScope = scope;
        const end = (): void => {
            scope.destroy();
            if (holdScope === scope) holdScope = undefined;
            if (alive) I.send({ type: 'HOLD_END', inputFocused: doc.activeElement === input });
        };
        scope.listen(doc, 'pointerup', end, true);
        scope.listen(doc, 'pointercancel', end, true);
    }
    life.listen(popup, 'pointerdown', startHold);
    // Hover moves the highlight (source `shouldFocusOnHover`) unless the keyboard was the last input; the listbox does not do this in virtual mode.
    life.listen(popup, 'pointermove', (event) => {
        const e = event as PointerEvent;
        if (e.pointerType === 'touch' || currentModality(doc) === 'keyboard') return;
        const el = (e.target as Element).closest<HTMLElement>('[data-ui-part="item"]');
        const key = el && listboxEl.contains(el) ? el.getAttribute('data-ui-key') : null;
        if (key && key !== listbox.focusedKey && entries.some((entry) => entry.key === key && !entry.disabled)) listbox.highlight(key);
    });
    if (trigger) {
        life.listen(trigger, 'pointerdown', startHold);
        life.listen(trigger, 'mousedown', (event) => event.preventDefault());
    }
    if (valuePart) {
        life.listen(valuePart, 'pointerdown', (event) => {
            if ((event.target as Element).closest('[data-ui-part="remove"]')) startHold();
        });
        life.listen(valuePart, 'mousedown', (event) => {
            if ((event.target as Element).closest('[data-ui-part="remove"]')) event.preventDefault();
        });
        life.listen(valuePart, 'click', (event) => {
            const control = (event.target as Element).closest<HTMLElement>('[data-ui-part="remove"]');
            const key = control?.getAttribute('data-ui-key');
            if (!control || !key || !valuePart.contains(control)) return;
            I.send({ type: 'PICKED' });
            removeKey(key, event);
        });
    }
    function removeKey(key: string, event?: Event): void {
        if (!alive || unavailable()) return;
        V.send({ type: 'REMOVE', key, ...(event ? { event } : {}) });
        input.focus({ preventScroll: true });
    }
    if (trigger) {
        const act = (strategy: FocusStrategy): void => {
            if (unavailable()) return;
            input.focus({ preventScroll: true });
            const state = O.snapshot.state;
            if (state === 'open' || state === 'opening') closePopup();
            else O.send({ type: 'OPEN_INTENT', strategy });
        };
        let pressActed = false;
        const handle = attachPress(trigger, life, {
            preventFocusOnPress: true,
            onPhase: (detail) => {
                if (detail.phase !== 'start' || (detail.pointerType !== 'mouse' && detail.pointerType !== 'pen')) return;
                pressActed = true;
                act(null);
            },
            onActivate: (detail) => {
                if (pressActed && (detail.pointerType === 'mouse' || detail.pointerType === 'pen')) {
                    pressActed = false;
                    return;
                }
                pressActed = false;
                act(detail.pointerType === 'keyboard' || detail.pointerType === 'virtual' ? 'first' : null);
            },
        });
        life.defer(() => handle.destroy());
    }
    let labelScope: Scope | undefined;
    let labelBound: HTMLElement | null = null;
    function bindLabel(): void {
        if (labelBound === label && labelScope?.alive) return;
        labelScope?.destroy();
        labelScope = undefined;
        labelBound = label;
        if (!label || (label instanceof HTMLLabelElement && label.control === input)) return;
        const scope = life.child('label');
        labelScope = scope;
        scope.listen(label, 'click', (event) => {
            event.preventDefault();
            if (!unavailable()) input.focus();
        });
    }
    bindLabel();

    // ------------------------------------------------------------------ the popover, then the field
    syncHidden();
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
    life.attr(root, 'data-ui-root', 'combobox');
    if (statusPart) announcer = createAnnouncer(life, statusPart);
    // Section-change announcement (source `focusAnnouncement`, Apple platforms only).
    const highlightWatch = new MutationObserver(() => {
        if (!alive || !announcer) return;
        const id = input.getAttribute('aria-activedescendant');
        const element = id ? doc.getElementById(id) : null;
        const section = element?.closest<HTMLElement>('[data-ui-part="section"]') ?? null;
        const sectionKey = section && listboxEl.contains(section) ? section.getAttribute('data-ui-key') : null;
        if (!element || !sectionKey) return;
        const changed = sectionKey !== lastSection;
        lastSection = sectionKey;
        if (!changed || !isApplePlatform()) return;
        const header = section?.querySelector('[data-ui-part="header"]');
        const title = section?.getAttribute('aria-label') || header?.textContent?.trim() || '';
        const count = section ? [...section.querySelectorAll('[data-ui-part="item"]')].filter((el) => !hiddenUp(el as HTMLElement)).length : 0;
        const key = element.getAttribute('data-ui-key') ?? '';
        const text = items.find((item) => item.key === key)?.label ?? element.textContent ?? '';
        const selected = V.snapshot.context.value.includes(key);
        announcer.announce(formatMessage(opts.messages?.focusAnnouncement ?? strings().focusAnnouncement, { isGroupChange: true, groupTitle: title, groupCount: count, optionText: text, isSelected: selected }, locale()));
    });
    highlightWatch.observe(input, { attributes: true, attributeFilter: ['aria-activedescendant'] });
    life.observe(highlightWatch);
    life.defer(() => {
        for (const el of created) el.remove();
        created = [];
        for (const el of ownedHidden) life.restoreAttrs(el, ['hidden']);
        ownedHidden = new Set();
        releaseIsolation?.();
        announcer?.clear();
        if (valuePart && written.text !== undefined && valuePart.textContent === written.last) valuePart.textContent = written.text;
    });
    O.send({ type: 'START', open: isOpen(), size: entries.length, focused: doc.activeElement === input, disabled: opts.disabled === true, readOnly: opts.readOnly === true, menuTrigger: resolved.menuTrigger, allowsEmpty: opts.allowsEmptyCollection === true });
    I.send({ type: 'START', focused: doc.activeElement === input });
    H.send({ type: 'START' });
    ready = true;
    life.defer(stopOwners);
    syncAll('attach');
    field.refresh();
    if (opts.autoFocus && !unavailable()) input.focus();

    // ------------------------------------------------------------------ late labels and collection changes
    function followLabel(): void {
        const now = committedLabel();
        const key = mode() === 'single' ? (V.snapshot.context.value[0] ?? null) : null;
        // Only a label that changed under the same key is followed; a changed value is not (its query is a request).
        if (key === lastKey && mode() === 'single' && !controlledQuery && doc.activeElement !== input && now !== lastLabel && queryText() === lastLabel) Q.send({ type: 'FOLLOW', text: now });
        lastLabel = now;
        lastKey = key;
    }
    function collectionChanged(): void {
        rescan();
        followLabel();
        O.send({ type: 'COLLECTION', size: entries.length });
    }

    const handle: ComboBoxHandle = {
        update(options) {
            assertComboBoxOptions(options);
            if (!alive) return;
            const next = resolveOptions(options);
            if ((next.value !== undefined) !== controlled) throw new TypeError('A combobox cannot switch between controlled and uncontrolled value');
            if (next.controlledQuery !== controlledQuery) throw new TypeError('A combobox cannot switch between controlled and uncontrolled inputValue');
            const previous = { opts, resolved };
            opts = options;
            resolved = next;
            try {
                popover.update(popoverOptions());
                const c = V.snapshot.context;
                const value = next.value ?? (next.mode === c.settings.mode ? c.value : normaliseValue(next.mode, publicValue(c.settings.mode, c.value)));
                listbox.update({ ...listOptions(), selectionMode: next.mode, selectedKeys: [...value] });
            } catch (failure: unknown) {
                opts = previous.opts;
                resolved = previous.resolved;
                throw failure;
            }
            rescan();
            V.send({ type: 'OPTIONS', settings: vSettings(), value: next.value });
            Q.send({ type: 'OPTIONS', controlled: controlledQuery, value: options.inputValue, baseline: baselineQuery() });
            label = optionalPart(root, 'label');
            bindLabel();
            field.update(fieldOptions());
            O.send({ type: 'OPTIONS', disabled: opts.disabled === true, readOnly: opts.readOnly === true, menuTrigger: resolved.menuTrigger, allowsEmpty: opts.allowsEmptyCollection === true });
            if (!resolved.builtInFilter || isOpen()) projectFilter();
            collectionChanged();
            I.send({ type: 'OPTIONS', disabled: opts.disabled === true });
            syncAll('options');
            field.refresh();
            syncRelations();
        },
        refresh(argument) {
            if (!alive) return;
            listbox.refresh();
            label = optionalPart(root, 'label');
            description = optionalPart(root, 'description');
            error = optionalPart(root, 'error');
            if (label) ensureId(label);
            bindLabel();
            bindForm();
            rescan();
            if (isOpen() && resolved.builtInFilter) projectFilter();
            collectionChanged();
            syncHidden();
            syncDisplay('refresh');
            Q.send({ type: 'REFRESH', dom: input.value });
            field.refresh();
            syncRelations();
            if (argument?.viewRevision !== undefined) H.send({ type: 'ACK', revision: argument.viewRevision });
        },
        show(focus = null) {
            if (alive) O.send({ type: 'OPEN_INTENT', strategy: focus });
        },
        hide() {
            if (alive) closePopup();
        },
        toggle(focus = null) {
            if (!alive) return;
            const state = O.snapshot.state;
            if (state === 'open' || state === 'opening') closePopup();
            else O.send({ type: 'OPEN_INTENT', strategy: focus });
        },
        focus(options) {
            if (alive && !unavailable()) input.focus(options);
        },
        clear() {
            if (!alive || unavailable()) return;
            V.send({ type: 'CLEAR', explicit: true });
            Q.send({ type: 'SET', text: '', reason: 'clear' });
        },
        remove(key) {
            removeKey(key);
        },
        destroy() {
            if (!alive) return;
            alive = false;
            life.destroy();
        },
        get value() {
            return publicValue(mode(), V.snapshot.context.value);
        },
        get inputValue() {
            return queryText();
        },
        get isOpen() {
            return alive ? isOpen() : false;
        },
        get isEmpty() {
            return V.snapshot.context.value.length === 0;
        },
        get selectedText() {
            return displayedText;
        },
        get composing() {
            return Q.snapshot.state === 'composing';
        },
        validation(): ValidationResult {
            return field.validation();
        },
    };
    // Host DOM changes reach ComboBox through the element's `refresh()`; items present at attach are scanned above.
    return handle;
}
