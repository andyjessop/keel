/**
 * TagGroup behaviour (contract `tag-group`, revision 1).
 *
 * A tag group is a horizontal list of tags with selection, arrow-key
 * navigation and removal. The host owns the tags. The controller owns focus
 * and selection, and it asks the host before removing anything: a removal is
 * a request (`onRemove`), and the tag leaves the DOM only when the host
 * removes its item. The controller then moves focus to the surviving tag it
 * chose when the request was made.
 *
 * Markup (the host renders it):
 *
 *     <div data-ui-root-host>
 *       <span data-ui-part="label" id="tags-label">Recipients</span>
 *       <div data-ui-part="list">
 *         <span data-ui-part="item" data-ui-key="alice">
 *           Alice
 *           <button type="button" data-ui-part="remove">Remove</button>
 *         </span>
 *       </div>
 *       <span data-ui-part="empty" hidden>No recipients</span>
 *     </div>
 *
 * One owner runs the group's state. The states are `ready` and
 * `awaiting-collection` (a removal was accepted and the host has not yet
 * removed the tags), and `stopped` after the attachment ends.
 */
import { CollectionError, scanCollection, selectionDetail, toSelection, type Selection, type SelectionBehavior } from '../../internal/collection';
import {
    type Modifiers,
    type ModelEntry,
    type ModelOptions,
    type ModelSnapshot,
    type PolicyContext,
    type PointerKind,
    type SelectionState,
    clearAfter,
    interpretPress,
    isInert,
    isSelectable,
    isSelected,
    itemPolicy,
    recoverFocusedKey,
    resolveSelect,
    selectAllAfter,
} from '../../internal/collection-model';
import { generateId, lifetime, optionalPart, owned, part, setText, } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { accept, accepted, createOwner, defineMachine, ignore, type MachineOwner, type Step } from '../../internal/machine';
import { createTypeahead, directionOf, isTypeaheadKey, moveForKey, moveIndex, type Move } from '../../internal/navigation';
import { observeModality } from '../../internal/modality';
import { attachPress, type ActivationDetail, type PressDetail, type PressHandle } from '../../internal/press';
import { projectTokens } from '../../internal/state';
import type { Scope } from '../../internal/scope';
import { tagStringsFor, type TagStringTable } from './strings';
import type { ActionReason, NavigateDetail, RemoveReason, RemoveRequest, SelectionChange, SelectionReason, SelectionRequest, TagGroupHandle, TagGroupMessages, TagGroupOptions } from './types';

export type * from './types';

const ITEM = '[data-ui-part="item"]';
const LIST = '[data-ui-part="list"]';
const REMOVE = '[data-ui-part="remove"]';
const LINK = 'a[data-ui-part="link"]';
const LABEL = '[data-ui-part="label"]';
const DESCRIPTION = '[data-ui-part="description"]';
const EMPTY = '[data-ui-part="empty"]';

/** The options the state machine reads, normalised once per update. */
interface Model {
    readonly options: ModelOptions;
    readonly behavior: SelectionBehavior;
    readonly allowsRemoving: boolean;
    /** `shouldSelectOnPressUp`: a pointer selects on release (click) rather than on press start. */
    readonly pressUp: boolean;
    readonly escape: 'clearSelection' | 'none';
    readonly controlled: boolean;
    readonly selection: Selection;
}

interface Pending {
    readonly id: number;
    readonly keys: readonly string[];
    /** The tag that should hold focus once the removal lands, by key. */
    readonly focusKey: string | null;
    /** Whether focus was inside the group when the removal was requested. */
    readonly focusWithin: boolean;
}

interface Context {
    readonly model: Model;
    readonly snapshot: ModelSnapshot;
    /** The text used for typeahead and announcements, keyed by tag. */
    readonly labels: ReadonlyMap<string, string>;
    readonly sel: SelectionState;
    readonly focusedKey: string | null;
    readonly pending: Pending | null;
    readonly serial: number;
}

type State = 'ready' | 'awaiting-collection' | 'stopped';

type TagEvent =
    | { readonly type: 'SCAN'; readonly snapshot: ModelSnapshot; readonly labels: ReadonlyMap<string, string> }
    | { readonly type: 'OPTIONS'; readonly model: Model }
    | { readonly type: 'FOCUS'; readonly key: string | null }
    | { readonly type: 'FOCUS_TO'; readonly key: string }
    | { readonly type: 'MOVE'; readonly move: Move }
    | { readonly type: 'PRESS'; readonly key: string; readonly pointerType: PointerKind; readonly mods: Modifiers; readonly phase: 'start' | 'press'; readonly keyName?: string; readonly originalEvent?: Event }
    | { readonly type: 'ANSWER_SELECTION'; readonly accepted: boolean; readonly next: SelectionState; readonly reason: SelectionReason }
    | { readonly type: 'SELECT_ALL' }
    | { readonly type: 'ESCAPE' }
    | { readonly type: 'ACTIVATE'; readonly key: string }
    | { readonly type: 'REMOVE'; readonly key: string; readonly reason: RemoveReason; readonly focusWithin: boolean; readonly originalEvent?: Event }
    | { readonly type: 'ANSWER_REMOVE'; readonly id: number; readonly accepted: boolean }
    | { readonly type: 'DISCONNECT' };

type Effect =
    | { readonly type: 'focus'; readonly key: string | null }
    | { readonly type: 'select'; readonly next: SelectionState; readonly reason: SelectionReason; readonly originalEvent?: Event }
    | { readonly type: 'commit'; readonly change: SelectionChange }
    | { readonly type: 'remove'; readonly id: number; readonly keys: string[]; readonly reason: RemoveReason; readonly originalEvent?: Event }
    | { readonly type: 'activate'; readonly key: string }
    | { readonly type: 'action'; readonly key: string; readonly pointerType: PointerKind; readonly mods: Modifiers; readonly originalEvent?: Event };

type Step2 = Step<State, Context, Effect>;

/** The policy context the shared collection model reads from the group's state. */
function policyOf(c: Context): PolicyContext {
    return { options: c.model.options, behavior: c.model.behavior, selection: c.sel.selection, snapshot: c.snapshot };
}

const present = (c: Context, key: string): boolean => c.snapshot.byKey.has(key);
const navigable = (c: Context, key: string): boolean => present(c, key) && !isInert(policyOf(c), key);

/** The tag that takes focus when `removed` leave: the next survivor in order, else the previous one. */
function survivorOf(c: Context, removed: ReadonlySet<string>): string | null {
    const focused = c.focusedKey;
    if (focused === null || !removed.has(focused)) return focused;
    const order = c.snapshot.order;
    const at = order.indexOf(focused);
    const ok = (key: string): boolean => !removed.has(key) && navigable(c, key);
    if (at === -1) return order.find(ok) ?? null;
    for (let i = at + 1; i < order.length; i++) if (ok(order[i] as string)) return order[i] as string;
    for (let i = at - 1; i >= 0; i--) if (ok(order[i] as string)) return order[i] as string;
    return null;
}

/** Remove `keys` from a concrete selection. `all` already follows the tags that remain. */
function pruneSelection(sel: SelectionState, keys: readonly string[]): SelectionState {
    if (sel.selection === 'all' || !keys.some((key) => (sel.selection as ReadonlySet<string>).has(key))) return sel;
    const next = new Set(sel.selection);
    for (const key of keys) next.delete(key);
    return {
        selection: next,
        anchor: sel.anchor !== null && keys.includes(sel.anchor) ? null : sel.anchor,
        current: sel.current !== null && keys.includes(sel.current) ? null : sel.current,
    };
}

/** Focus `key` in the state. Any other focus target than the pending recovery supersedes a pending removal. */
function focusStep(c: Context, state: State, key: string): Step2 {
    const next: Context = { ...c, focusedKey: key, pending: state === 'awaiting-collection' ? null : c.pending };
    const nextState: State = state === 'awaiting-collection' ? 'ready' : state;
    return accept(nextState, next, { type: 'focus', key });
}

const machine = defineMachine<State, Context, TagEvent, Effect>({
    id: 'tag-group',
    states: ['ready', 'awaiting-collection', 'stopped'],
    on: {},
    any: {
        SCAN(s, e) {
            const c = s.context;
            const focusedKey = c.focusedKey === null ? null : recoverFocusedKey(c.focusedKey, c.snapshot, policyOf({ ...c, snapshot: e.snapshot }));
            const scanned: Context = { ...c, snapshot: e.snapshot, labels: e.labels, focusedKey };
            if (s.state !== 'awaiting-collection' || !c.pending) return accept(s.state, scanned);
            const pending = c.pending;
            const remaining = pending.keys.filter((key) => e.snapshot.byKey.has(key));
            if (remaining.length > 0) return accept(s.state, scanned);
            // The host has removed every requested tag: repair the selection, then recover focus by key.
            const sel = c.model.controlled ? c.sel : pruneSelection(c.sel, pending.keys);
            const target = pending.focusKey !== null && navigable(scanned, pending.focusKey) ? pending.focusKey : null;
            const resolved: Context = { ...scanned, sel, pending: null, focusedKey: target };
            const effects: Effect[] = [];
            if (pending.focusWithin) effects.push({ type: 'focus', key: target });
            if (sel !== c.sel && !c.model.controlled) effects.push({ type: 'commit', change: { value: selectionDetail(sel.selection, e.snapshot.fullOrder), reason: 'remove' } });
            return accept('ready', resolved, ...effects);
        },
        OPTIONS(s, e) {
            const c = s.context;
            if (e.model.controlled !== c.model.controlled) return ignore(s, 'The selection mode cannot switch between controlled and uncontrolled');
            const sel = e.model.controlled ? { selection: e.model.selection, anchor: c.sel.anchor, current: c.sel.current } : c.sel;
            return accept(s.state, { ...c, model: e.model, sel });
        },
        FOCUS(s, e) {
            const c = s.context;
            if (e.key === null || e.key === c.focusedKey || !present(c, e.key)) return ignore(s, 'Focus does not change the highlighted tag');
            const next: Context = { ...c, focusedKey: e.key, pending: s.state === 'awaiting-collection' ? null : c.pending };
            return accept(s.state === 'awaiting-collection' ? 'ready' : s.state, next);
        },
        FOCUS_TO(s, e) {
            const c = s.context;
            if (!navigable(c, e.key)) return ignore(s, 'No enabled tag has that key');
            return focusStep(c, s.state, e.key);
        },
        MOVE(s, e) {
            const c = s.context;
            const order = c.snapshot.order;
            const at = c.focusedKey === null ? -1 : order.indexOf(c.focusedKey);
            // Tags wrap around (source `shouldFocusWrap: true`); disabled tags are skipped.
            const target = moveIndex(order.length, at, e.move, (i) => navigable(c, order[i] as string), { wrap: true, page: 10 });
            if (target === -1) return ignore(s, 'No enabled tag in that direction');
            return focusStep(c, s.state, order[target] as string);
        },
        PRESS(s, e) {
            const c = s.context;
            if (!present(c, e.key)) return ignore(s, 'The tag has been removed');
            const policy = itemPolicy(policyOf(c), e.key);
            if (policy.inert) return ignore(s, 'The tag is disabled');
            // The shared press interpretation decides whether this step selects, acts or does nothing (source useSelectableItem).
            const intent = interpretPress(policy, { pressUp: c.model.pressUp, differentOrigin: false }, {
                phase: e.phase,
                pointerType: e.pointerType,
                key: e.keyName,
                hadPrimary: policy.hasPrimaryAction,
            });
            const next = intent === 'select' ? resolveSelect(policyOf(c), c.sel, e.key, e.pointerType, e.mods, policy.isLink) : c.sel;
            const effects: Effect[] = [];
            if (c.focusedKey !== e.key || s.state === 'awaiting-collection') effects.push({ type: 'focus', key: e.key });
            if (intent === 'action' && policy.hasAction) effects.push({ type: 'action', key: e.key, pointerType: e.pointerType, mods: e.mods, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) });
            if (next !== c.sel) effects.push({ type: 'select', next, reason: reasonOf(e.pointerType) });
            const focusedContext: Context = { ...c, focusedKey: e.key, pending: s.state === 'awaiting-collection' ? null : c.pending };
            const state: State = s.state === 'awaiting-collection' ? 'ready' : s.state;
            return accept(state, focusedContext, ...effects);
        },
        ANSWER_SELECTION(s, e) {
            const c = s.context;
            if (!e.accepted || c.model.controlled) return ignore(s, 'The host did not accept the selection, or it owns the selection');
            const sel = e.next;
            const change: SelectionChange = { value: selectionDetail(sel.selection, c.snapshot.fullOrder), reason: e.reason };
            return accept(s.state, { ...c, sel }, { type: 'commit', change });
        },
        SELECT_ALL(s) {
            const c = s.context;
            if (c.model.options.selectionMode !== 'multiple') return ignore(s, 'Select all needs multiple selection');
            const next = selectAllAfter(policyOf(c), c.sel);
            if (next === c.sel) return ignore(s, 'Every enabled tag is already selected');
            return accept(s.state, c, { type: 'select', next, reason: 'select-all' });
        },
        ESCAPE(s) {
            const c = s.context;
            if (c.model.escape !== 'clearSelection') return ignore(s, 'Escape does not clear selection');
            const next = clearAfter(policyOf(c), c.sel);
            if (next === c.sel) return ignore(s, 'Nothing is selected');
            return accept(s.state, c, { type: 'select', next, reason: 'escape' });
        },
        ACTIVATE(s, e) {
            const c = s.context;
            const policy = present(c, e.key) ? itemPolicy(policyOf(c), e.key) : null;
            if (!policy || policy.inert || !policy.isLink) return ignore(s, 'The tag has no enabled link');
            return accept(s.state, c, { type: 'activate', key: e.key });
        },
        REMOVE(s, e) {
            const c = s.context;
            if (!c.model.allowsRemoving) return ignore(s, 'Removal is not offered');
            if (!present(c, e.key)) return ignore(s, 'The tag has been removed');
            if (c.model.options.disabledKeys.has(e.key) || c.snapshot.byKey.get(e.key)?.hostDisabled) return ignore(s, 'Disabled tags cannot be removed');
            // A selected tag removes the whole selection, in collection order. Otherwise only the tag itself goes.
            const keys = c.snapshot.fullOrder.filter((key) => isSelected(policyOf(c), key) && present(c, key));
            const requested = keys.includes(e.key) ? keys : [e.key];
            const focusKey = survivorOf(c, new Set(requested));
            const id = c.serial + 1;
            const pending: Pending = { id, keys: requested, focusKey, focusWithin: e.focusWithin };
            return accept(
                'awaiting-collection',
                { ...c, serial: id, pending },
                { type: 'remove', id, keys: requested, reason: e.reason, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
            );
        },
        ANSWER_REMOVE(s, e) {
            const c = s.context;
            if (!c.pending || c.pending.id !== e.id) return ignore(s, 'The removal request was superseded');
            if (e.accepted) return accept(s.state, c);
            return accept('ready', { ...c, pending: null });
        },
        DISCONNECT(s) {
            return accept('stopped', s.context);
        },
    },
});

/** Normalise a complete options snapshot. Omitted fields take their defaults. */
function modelOf(options: TagGroupOptions): Model {
    const controlled = options.selectedKeys !== undefined;
    const behavior = options.selectionBehavior ?? 'toggle';
    const selectionMode = options.selectionMode ?? 'none';
    const disabledKeys = new Set(Array.from(options.disabledKeys ?? [], String));
    return {
        options: {
            selectionMode,
            selectionBehavior: behavior,
            disallowEmptySelection: !!options.disallowEmptySelection,
            disabledKeys,
            disabledBehavior: 'all',
            // A tag's link is an action, never a selection (source `linkBehavior: 'override'`, useTagGroup.ts line 130).
            actions: false,
            linkBehavior: 'override',
            virtualFocus: undefined,
        },
        behavior,
        allowsRemoving: !!options.allowsRemoving,
        pressUp: !!options.shouldSelectOnPressUp,
        escape: options.escapeKeyBehavior ?? 'clearSelection',
        controlled,
        selection: toSelection(controlled ? options.selectedKeys : options.defaultSelectedKeys),
    };
}

/** The text a tag offers to typeahead: its `data-ui-text`, or its text without the remove button. */
function labelOf(el: HTMLElement): string {
    const explicit = el.getAttribute('data-ui-text');
    if (explicit !== null) return explicit;
    let text = '';
    for (const node of Array.from(el.childNodes)) {
        if (node instanceof Element && node.matches(REMOVE)) continue;
        text += node.textContent ?? '';
    }
    return text.replace(/\s+/g, ' ').trim();
}

interface Scanned {
    readonly snapshot: ModelSnapshot;
    readonly labels: ReadonlyMap<string, string>;
    readonly elements: ReadonlyMap<string, HTMLElement>;
}

function scanList(list: HTMLElement, ownedDisabled: WeakSet<Element>): Scanned {
    const items = scanCollection(list, ITEM, '[data-ui-part="section"]', {
        isDisabled: (el) => el.matches(':disabled,[disabled],[data-ui-disabled]') || (el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el)),
    });
    const byKey = new Map<string, ModelEntry>();
    const labels = new Map<string, string>();
    const elements = new Map<string, HTMLElement>();
    for (const item of items) {
        byKey.set(item.key, {
            key: item.key,
            hostDisabled: item.disabled,
            section: null,
            rendered: !item.element.hidden,
            isLink: item.element.querySelector(LINK) !== null,
            // A tag marked `data-ui-action` acts when pressed (grid-list's action marker, D-046 `ui-action`).
            hasActionAttribute: item.element.hasAttribute('data-ui-action'),
        });
        labels.set(item.key, labelOf(item.element));
        elements.set(item.key, item.element);
    }
    const fullOrder = items.map((item) => item.key);
    const order = items.filter((item) => !item.element.hidden).map((item) => item.key);
    return { snapshot: { byKey, fullOrder, order }, labels, elements };
}

/** Attach the TagGroup controller to `root`, a connected element with one `list` part. */
export function attachTagGroup(root: HTMLElement, initial: TagGroupOptions = {}): TagGroupHandle {
    const life = lifetime(root, 'tag-group');
    const doc = root.ownerDocument;
    // Scan first: invalid markup (a missing list, duplicate keys) must release the lifetime before anything else is acquired.
    let list: HTMLElement;
    let initialScan: Scanned;
    try {
        list = part<HTMLElement>(root, 'list');
        initialScan = scanList(list, new WeakSet<Element>());
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const ownedDisabled = new WeakSet<Element>();
    const bindings = new Map<string, { element: HTMLElement; scope: Scope; press: PressHandle }>();
    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });
    const modality = observeModality(life, doc, () => reproject());
    let options: TagGroupOptions = initial;
    let model = modelOf(initial);
    let elements = new Map<string, HTMLElement>(initialScan.elements);
    let within = false;

    const failure = (error: unknown): void => {
        const view = doc.defaultView;
        if (view) view.reportError(error);
    };

    /** The one description element the tags reference when removal is keyboard-discoverable. */
    const description = doc.createElement('span');
    description.id = generateId(doc, 'tag-group');
    description.hidden = true;
    root.append(description);
    life.defer(() => description.remove());

    const messages = (): TagGroupMessages => ({ ...(tagStringsFor(localeOf(root)) as TagStringTable), ...options.messages });

    // -- projection ----------------------------------------------------------

    function bindTag(key: string, el: HTMLElement): void {
        const scope = life.child(`tag:${key}`);
        const press = attachPress(el, scope, {
            // Pointer presses select and activate tags. Keyboard keys are handled by the list. Presses that start on a
            // remove button or a link belong to that control.
            accepts: (event: Event) => !(event instanceof KeyboardEvent) && !insideControl(event.target, el),
            onPhase: (detail: PressDetail) => {
                if (detail.phase === 'start') send({ type: 'PRESS', key, pointerType: detail.pointerType, mods: modsOf(detail), phase: 'start' });
            },
            onActivate: (detail: ActivationDetail) => {
                send({ type: 'PRESS', key, pointerType: detail.pointerType, mods: modsOf(detail.originalEvent), phase: 'press', originalEvent: detail.originalEvent });
            },
        });
        bindings.set(key, { element: el, scope, press });
    }

    function syncBindings(next: ReadonlyMap<string, HTMLElement>): void {
        for (const [key, binding] of [...bindings]) {
            if (next.get(key) === binding.element) continue;
            binding.press.destroy();
            binding.scope.destroy();
            bindings.delete(key);
        }
        for (const [key, el] of next) if (!bindings.has(key)) bindTag(key, el);
    }

    function project(c: Context): void {
        const count = c.snapshot.fullOrder.length;
        const m = c.model;
        const policy = policyOf(c);
        const multiple = m.options.selectionMode === 'multiple';
        const grid = count > 0;
        const labelEl = optionalPart(root, 'label');
        const descEl = optionalPart(root, 'description');
        if (descEl && !descEl.id) life.attr(descEl, 'id', generateId(doc, 'tag-group'));
        const errorEl = optionalPart(root, 'error');
        if (errorEl && !errorEl.id) life.attr(errorEl, 'id', generateId(doc, 'tag-group'));
        const emptyEl = optionalPart<HTMLElement>(root, 'empty');
        const strings = messages();
        setText(description, strings.removeDescription);

        life.attr(list, 'role', grid ? 'grid' : 'group');
        life.attr(list, 'aria-multiselectable', grid && multiple ? 'true' : null);
        life.attr(list, 'aria-atomic', 'false');
        life.attr(list, 'aria-relevant', 'additions');
        life.attr(list, 'aria-live', within ? 'polite' : 'off');
        life.attr(list, 'tabindex', c.focusedKey === null ? '0' : '-1');
        if (labelEl) {
            if (!labelEl.id) life.attr(labelEl, 'id', generateId(doc, 'tag-group'));
            life.tokens(list, 'aria-labelledby', [labelEl.id]);
        } else life.tokens(list, 'aria-labelledby', []);
        // Source useTagGroup.ts line 120 and useField.ts lines 52 to 57: description, then error, each referenced when rendered.
        life.tokens(list, 'aria-describedby', [descEl && !descEl.hidden ? descEl.id : null, errorEl && !errorEl.hidden ? errorEl.id : null]);
        projectTokens(life, list, [count === 0 && 'empty']);
        if (emptyEl) life.attr(emptyEl, 'hidden', count > 0 ? '' : null);

        const keyboardHint = modality() === 'keyboard' || modality() === 'virtual';
        for (const key of c.snapshot.fullOrder) {
            const el = elements.get(key);
            if (!el) continue;
            const disabled = m.options.disabledKeys.has(key) || !!c.snapshot.byKey.get(key)?.hostDisabled;
            const selectable = isSelectable(policy, key);
            const selected = isSelected(policy, key);
            const focused = c.focusedKey === key;
            if (!el.id) life.attr(el, 'id', generateId(doc, 'tag-group'));
            life.attr(el, 'role', 'row');
            life.attr(el, 'tabindex', !disabled && (c.focusedKey === null || focused) ? '0' : '-1');
            life.attr(el, 'aria-selected', selectable && !disabled ? (selected ? 'true' : 'false') : null);
            life.attr(el, 'aria-disabled', disabled ? 'true' : null);
            if (disabled) ownedDisabled.add(el);
            else ownedDisabled.delete(el);
            life.tokens(el, 'aria-describedby', [m.allowsRemoving && keyboardHint ? description.id : null]);
            projectTokens(life, el, [disabled && 'disabled', selected && 'selected', focused && 'highlighted']);
            const button = optionalPart<HTMLElement>(el, 'remove');
            if (button) {
                if (!button.id) life.attr(button, 'id', generateId(doc, 'tag-group'));
                life.attr(button, 'aria-label', strings.removeButtonLabel);
                life.tokens(button, 'aria-labelledby', [button.id, el.id]);
                life.attr(button, 'disabled', disabled ? '' : null);
            }
        }
        syncBindings(elements);
    }

    // -- machine ---------------------------------------------------------------

    /** Effects run after the step is committed. They report what happens back as events, never by assigning state. */
    const run = (effect: Effect, self: MachineOwner<State, Context, TagEvent>): void => {
        const c = self.snapshot.context;
        switch (effect.type) {
            case 'focus': {
                const target = effect.key === null ? null : elements.get(effect.key);
                if (target) target.focus();
                else if (effect.key === null) list.focus();
                return;
            }
            case 'select': {
                const value = selectionDetail(effect.next.selection, c.snapshot.fullOrder);
                const request: SelectionRequest = { value, reason: effect.reason, ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}) };
                const answer = options.onSelectionChange?.(request);
                self.send({ type: 'ANSWER_SELECTION', accepted: answer !== false, next: effect.next, reason: effect.reason });
                return;
            }
            case 'commit':
                options.onSelectionCommit?.(effect.change);
                return;
            case 'remove': {
                const request: RemoveRequest = { keys: effect.keys, reason: effect.reason, ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}) };
                const answer = options.onRemove?.(request);
                self.send({ type: 'ANSWER_REMOVE', id: effect.id, accepted: answer !== false });
                return;
            }
            case 'activate':
                elements.get(effect.key)?.querySelector<HTMLAnchorElement>(LINK)?.click();
                return;
            case 'action': {
                const element = elements.get(effect.key);
                if (!element) return;
                const href = element.querySelector<HTMLAnchorElement>(LINK)?.getAttribute('href') ?? null;
                options.onAction?.({
                    key: effect.key,
                    reason: reasonOf(effect.pointerType),
                    element,
                    href,
                    shiftKey: effect.mods.shiftKey,
                    ctrlKey: effect.mods.ctrlKey,
                    metaKey: effect.mods.metaKey,
                    altKey: effect.mods.altKey,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                });
                return;
            }
        }
    };

    const initialContext: Context = {
        model,
        snapshot: initialScan.snapshot,
        labels: initialScan.labels,
        sel: { selection: model.selection, anchor: null, current: null },
        focusedKey: null,
        pending: null,
        serial: 0,
    };

    const owner: MachineOwner<State, Context, TagEvent> = createOwner(
        machine,
        { state: 'ready', context: initialContext },
        {
            owner: 'tag-group',
            commit(next) {
                if (next.state === 'stopped') return;
                project(next.context);
            },
            run,
        },
    );
    const send = (event: TagEvent): void => {
        owner.send(event);
    };
    life.defer(() => {
        owner.send({ type: 'DISCONNECT' });
        owner.stop();
    });

    function reproject(): void {
        if (owner.alive) project(owner.snapshot.context);
    }

    /** Re-read the DOM and send the result to the owner. Only changes the owner must know about are sent. */
    function rescan(): void {
        if (!owner.alive) return;
        try {
            const scanned = scanList(list, ownedDisabled);
            elements = new Map(scanned.elements);
            send({ type: 'SCAN', snapshot: scanned.snapshot, labels: scanned.labels });
        } catch (error: unknown) {
            if (error instanceof CollectionError) failure(error);
            else throw error;
        }
    }

    // -- DOM listeners ---------------------------------------------------------

    const itemOf = (target: EventTarget | null): HTMLElement | null => {
        if (!(target instanceof Element)) return null;
        const item = target.closest<HTMLElement>(ITEM);
        return item && list.contains(item) && owned(list, ITEM).includes(item) ? item : null;
    };
    const keyOfItem = (item: HTMLElement): string | null => item.getAttribute('data-ui-key');
    const insideControl = (target: EventTarget | null, item: HTMLElement): boolean => {
        if (!(target instanceof Element)) return false;
        const control = target.closest(`${REMOVE}, ${LINK}`);
        return !!control && item.contains(control);
    };

    const typeKeys = (): { keys: string[]; labels: string[] } => {
        const c = owner.snapshot.context;
        const keys = c.snapshot.order.slice();
        return { keys, labels: keys.map((key) => c.labels.get(key) ?? '') };
    };

    life.listen(list, 'focusin', (event) => {
        const target = event.target;
        if (target === list) {
            const c = owner.snapshot.context;
            const fallback = c.snapshot.order.find((key) => isSelected(policyOf(c), key)) ?? c.snapshot.order.find((key) => navigable(c, key));
            const key = c.focusedKey !== null && navigable(c, c.focusedKey) ? c.focusedKey : (fallback ?? null);
            if (key !== null) send({ type: 'FOCUS_TO', key });
            return;
        }
        if (!within) {
            within = true;
            reproject();
        }
        const item = itemOf(target);
        if (item) {
            const key = keyOfItem(item);
            if (key !== null) send({ type: 'FOCUS', key });
        }
    });
    life.listen(list, 'focusout', (event) => {
        const next = (event as FocusEvent).relatedTarget;
        if (next instanceof Node && list.contains(next)) return;
        if (within) {
            within = false;
            reproject();
        }
    });

    life.listen(list, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.defaultPrevented) return;
        const item = itemOf(e.target);
        // Keys pressed inside a nested instance belong to that instance, not to this group.
        if (e.target !== list && item === null) return;
        const key = item ? keyOfItem(item) : null;
        const interactive = item !== null && e.target !== item && insideControl(e.target, item);
        const mods = modsOf(e);

        if (e.key === 'Backspace' || e.key === 'Delete') {
            if (key === null || e.altKey || e.ctrlKey || e.metaKey) return;
            const result = owner.send({ type: 'REMOVE', key, reason: 'keyboard', focusWithin: true, originalEvent: e });
            if (accepted(result)) e.preventDefault();
            return;
        }
        if (interactive) return;

        const move = moveForKey(e.key, 'horizontal', directionOf(list));
        if (move && !e.altKey) {
            const result = owner.send({ type: 'MOVE', move });
            if (accepted(result)) e.preventDefault();
            return;
        }
        if (e.key === 'Enter' && key !== null) {
            e.preventDefault();
            const policy = itemPolicy(policyOf(owner.snapshot.context), key);
            if (policy.isLink) send({ type: 'ACTIVATE', key });
            else {
                // Enter starts a press and completes it, as the keyboard press does in source useSelectableItem.
                send({ type: 'PRESS', key, pointerType: 'keyboard', mods, phase: 'start', keyName: 'Enter' });
                send({ type: 'PRESS', key, pointerType: 'keyboard', mods, phase: 'press', keyName: 'Enter' });
            }
            return;
        }
        if (e.key === ' ' && key !== null && !typeahead.active) {
            e.preventDefault();
            send({ type: 'PRESS', key, pointerType: 'keyboard', mods, phase: 'start', keyName: ' ' });
            return;
        }
        if (e.key === 'Escape') {
            const result = owner.send({ type: 'ESCAPE' });
            if (accepted(result)) e.preventDefault();
            return;
        }
        if ((e.key === 'a' || e.key === 'A') && (e.ctrlKey || e.metaKey) && !e.altKey) {
            const result = owner.send({ type: 'SELECT_ALL' });
            if (accepted(result)) e.preventDefault();
            return;
        }
        if (isTypeaheadKey(e) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const c = owner.snapshot.context;
            const { keys, labels } = typeKeys();
            const from = c.focusedKey === null ? -1 : keys.indexOf(c.focusedKey);
            const index = typeahead.search(e.key, labels, from, (i) => navigable(c, keys[i] as string));
            if (index !== -1) {
                send({ type: 'FOCUS_TO', key: keys[index] as string });
                e.preventDefault();
            }
        }
    });

    life.listen(list, 'click', (event) => {
        const e = event as MouseEvent;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const remove = target.closest<HTMLElement>(REMOVE);
        if (remove) {
            const item = itemOf(remove);
            const key = item ? keyOfItem(item) : null;
            if (key === null) return;
            send({ type: 'REMOVE', key, reason: e.detail === 0 ? 'keyboard' : 'pointer', focusWithin: true, originalEvent: e });
            return;
        }
        const anchor = target.closest<HTMLAnchorElement>(LINK);
        const item = anchor ? itemOf(anchor) : null;
        if (!anchor || !item) return;
        const key = keyOfItem(item);
        const policy = key === null ? null : itemPolicy(policyOf(owner.snapshot.context), key);
        if (!policy || policy.inert) {
            e.preventDefault();
            return;
        }
        const href = anchor.getAttribute('href');
        const targetName = anchor.getAttribute('target');
        const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
        const sameOrigin = href !== null && new URL(href, doc.baseURI).origin === doc.defaultView?.location.origin;
        if (!plain || href === null || !sameOrigin || (targetName !== null && targetName !== '_self') || anchor.hasAttribute('download')) return;
        const detail: NavigateDetail = { href, target: targetName, reason: 'press', originalEvent: e };
        if (options.onNavigate?.(detail) === false) e.preventDefault();
    });

    // Rescan on host changes. Our own projection writes are attributes that this observer does not watch.
    const observer = new MutationObserver(() => rescan());
    observer.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ui-key', 'data-ui-text', 'data-ui-disabled', 'aria-disabled', 'hidden', 'disabled'] });
    life.observe(observer);

    // The first projection, once every listener exists.
    project(initialContext);

    return {
        update(next: TagGroupOptions) {
            const nextModel = modelOf(next);
            const result = owner.send({ type: 'OPTIONS', model: nextModel });
            if (accepted(result)) {
                options = next;
                model = nextModel;
                elements = new Map(scanList(list, ownedDisabled).elements);
            }
        },
        refresh() {
            rescan();
        },
        destroy() {
            life.destroy();
        },
        focusKey(key, focusOptions) {
            if (key === null || !navigable(owner.snapshot.context, key)) return false;
            send({ type: 'FOCUS_TO', key });
            if (focusOptions?.preventScroll) elements.get(key)?.focus({ preventScroll: true });
            return true;
        },
        get focusedKey() {
            return owner.snapshot.context.focusedKey;
        },
        get selectedKeys() {
            const sel = owner.snapshot.context.sel.selection;
            return sel === 'all' ? 'all' : new Set(sel);
        },
        get selectionBehavior() {
            return model.behavior;
        },
        get isEmpty() {
            return owner.snapshot.context.snapshot.fullOrder.length === 0;
        },
    };
}

function modsOf(source: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): Modifiers {
    return { shiftKey: source.shiftKey, ctrlKey: source.ctrlKey, metaKey: source.metaKey, altKey: source.altKey };
}

function reasonOf(pointerType: PointerKind): ActionReason {
    if (pointerType === 'mouse') return 'pointer';
    if (pointerType === 'touch' || pointerType === 'pen' || pointerType === 'keyboard' || pointerType === 'virtual') return pointerType;
    return 'pointer';
}
