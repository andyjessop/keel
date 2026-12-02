/**
 * ToggleButtonGroup: several native toggle buttons, one selected set, roving focus.
 *
 * Two flat owners run the group (decision A-1 of the frozen contract):
 *   - `toggle-button-group` owns selection: the accepted keys, the request protocol, the item
 *     registry and the group-level projection. It never touches focus.
 *   - `group-navigation` owns the roving tab stop and the arrow, Home and End keys. It never
 *     changes selection. The two exchange messages: the selection owner sends `SYNC` with the
 *     current items, and the navigation owner's `KEY` and `FOCUS` events are reported by DOM
 *     listeners on the group root.
 *
 * Each item is a native `<button data-ui-part="toggle">` attached through the toggle-button
 * controller. Items are always controlled by the group. Single mode uses the internal `checked`
 * projection (`role="radio"`, `aria-checked`); multiple mode uses the public `pressed` projection.
 * This module imports nothing from React, Redux or CSS, and touches no DOM at load time.
 */
import { type CollectionItem, scanCollection, selectionDetail } from '../../internal/collection';
import { type Controller, lifetime, type LifetimeControls, owned } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, reject } from '../../internal/machine';
import { isClaimed, isNativeButton } from '../../internal/native-button';
import { directionOf, type Move, moveForKey, moveIndex, projectRoving } from '../../internal/navigation';
import { projectExtension, projectTokens } from '../../internal/state';
import { attachToggleButton, type ToggleButtonHandle, type ToggleButtonOptions } from '../toggle-button';
import { attachToggleButtonItem } from '../toggle-button/item';

export type { PressDetail } from '../toggle-button';

export type ToggleButtonGroupSelectionMode = 'single' | 'multiple';
export type ToggleButtonGroupOrientation = 'horizontal' | 'vertical';
export type ToggleButtonGroupReason = 'press';

export interface ToggleButtonGroupRequest {
    /** The proposed selected keys in collection order. */
    readonly value: string[];
    readonly reason: 'press';
    /** The native click that activated the item. */
    readonly originalEvent?: MouseEvent;
}

export interface ToggleButtonGroupChange {
    /** The accepted selected keys in collection order after an uncontrolled change. */
    readonly value: string[];
    readonly reason: 'press';
}

export interface ToggleButtonGroupOptions {
    /** Controlled selection when not `undefined`: an iterable of string keys. `null` and invalid types throw. */
    selectedKeys?: Iterable<string>;
    /** Uncontrolled initial selection only. Changes after attachment are ignored. */
    defaultSelectedKeys?: Iterable<string>;
    /** `single` (default) holds at most one key. `multiple` holds any number. */
    selectionMode?: ToggleButtonGroupSelectionMode;
    /** Default false. When true, an activation cannot leave the selection empty. */
    disallowEmptySelection?: boolean;
    /** Default `horizontal`. Selects the arrow keys and `aria-orientation`. */
    orientation?: ToggleButtonGroupOrientation;
    /** Default false. Group-wide availability: every item is disabled too. */
    disabled?: boolean;
    /** Direct attachment only. Cancelable. Returning `false` refuses an uncontrolled change. */
    onValueRequest?: (request: ToggleButtonGroupRequest) => boolean | void;
    /** Direct attachment only. Accepted uncontrolled change only. */
    onValueChange?: (change: ToggleButtonGroupChange) => void;
    /** Direct attachment only. Press phases of an item, with the item element. */
    onPressPhase?: (detail: import('../toggle-button').PressDetail, item: HTMLElement) => void;
}

export interface ToggleButtonGroupHandle extends Controller<ToggleButtonGroupOptions> {
    /** The accepted selection in collection order. Keys whose items are absent are kept. */
    readonly selectedKeys: string[];
}

interface Normalised {
    readonly selectedKeys: ReadonlySet<string> | undefined;
    readonly defaultSelectedKeys: ReadonlySet<string>;
    readonly selectionMode: ToggleButtonGroupSelectionMode;
    readonly disallowEmptySelection: boolean;
    readonly orientation: ToggleButtonGroupOrientation;
    readonly disabled: boolean;
    readonly onValueRequest: ToggleButtonGroupOptions['onValueRequest'];
    readonly onValueChange: ToggleButtonGroupOptions['onValueChange'];
    readonly onPressPhase: ToggleButtonGroupOptions['onPressPhase'];
}

const ITEM_SELECTOR = '[data-ui-part="toggle"]';

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Toggle button group option ${name} must be a boolean`);
    return value === true;
}

function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Toggle button group option ${name} must be a function`);
    return value;
}

/** An iterable of string keys. A string, `null`, a number or a non-string key throws `TypeError`. */
function keySet(name: string, value: unknown): ReadonlySet<string> {
    const iterable = typeof value === 'string' || value === null ? undefined : (value as Iterable<unknown> | undefined)?.[Symbol.iterator];
    if (typeof iterable !== 'function') throw new TypeError(`Toggle button group option ${name} must be an iterable of string keys`);
    const keys = new Set<string>();
    for (const key of value as Iterable<unknown>) {
        if (typeof key !== 'string') throw new TypeError(`Toggle button group option ${name} must contain only string keys`);
        keys.add(key);
    }
    return keys;
}

/** Validate a complete option snapshot. Throws `TypeError` before anything is touched. */
function normalise(options: ToggleButtonGroupOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    const selectionMode = o['selectionMode'] ?? 'single';
    if (selectionMode !== 'single' && selectionMode !== 'multiple') throw new TypeError('selectionMode must be single or multiple');
    const orientation = o['orientation'] ?? 'horizontal';
    if (orientation !== 'horizontal' && orientation !== 'vertical') throw new TypeError('orientation must be horizontal or vertical');
    return {
        selectedKeys: o['selectedKeys'] === undefined ? undefined : keySet('selectedKeys', o['selectedKeys']),
        defaultSelectedKeys: o['defaultSelectedKeys'] === undefined ? new Set<string>() : keySet('defaultSelectedKeys', o['defaultSelectedKeys']),
        selectionMode,
        disallowEmptySelection: flag('disallowEmptySelection', o['disallowEmptySelection']),
        orientation,
        disabled: flag('disabled', o['disabled']),
        onValueRequest: callback('onValueRequest', o['onValueRequest'] as Normalised['onValueRequest']),
        onValueChange: callback('onValueChange', o['onValueChange'] as Normalised['onValueChange']),
        onPressPhase: callback('onPressPhase', o['onPressPhase'] as Normalised['onPressPhase']),
    };
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
    return a.size === b.size && [...a].every((key) => b.has(key));
}

/**
 * The selection policy for one activation of `key`. Single mode selects only `key`, and a second
 * activation clears it unless empty selection is disallowed. Multiple mode toggles `key`, and
 * removing the last key is refused when empty selection is disallowed (source `toggleKey`,
 * `useToggleGroupState.ts` 79-93, with the refusal shown as an unchanged result).
 */
export function nextSelection(
    mode: ToggleButtonGroupSelectionMode,
    disallowEmpty: boolean,
    accepted: ReadonlySet<string>,
    key: string,
): ReadonlySet<string> {
    if (mode === 'single') {
        if (accepted.has(key)) return disallowEmpty ? new Set([key]) : new Set();
        return new Set([key]);
    }
    const next = new Set(accepted);
    if (next.has(key)) {
        if (disallowEmpty && next.size === 1) return new Set(accepted);
        next.delete(key);
        return next;
    }
    next.add(key);
    return next;
}

/** Items of a group, validated. Throws `CollectionError` (missing or duplicate key) or `TypeError`. */
export function scanGroupItems(root: HTMLElement): CollectionItem[] {
    // An empty data-ui-key is invalid input of its own kind (conventions section 3; toggle A-R2-2).
    if (owned(root, ITEM_SELECTOR).some((element) => element.getAttribute('data-ui-key') === ''))
        throw new TypeError('A group item data-ui-key must not be empty');
    const items = scanCollection(root, ITEM_SELECTOR, '[data-ui-part="section"]', {
        isDisabled: (element) => element.matches(':disabled'),
        keyAttributes: ['data-ui-key', 'data-ui-value'],
    });
    for (const item of items) {
        if (!isNativeButton(item.element)) throw new TypeError('A group item must be a native <button> element');
        if (item.element.getAttribute('data-ui-key') === '') throw new TypeError('A group item data-ui-key must not be empty');
    }
    return items;
}

/** The validity of the owned items: `null` when valid, otherwise the error text. The element's structure uses it. */
export function groupValidity(root: HTMLElement): string | null {
    try {
        scanGroupItems(root);
        return null;
    } catch (error: unknown) {
        return error instanceof Error ? error.message : String(error);
    }
}

/** A group nested in a toolbar defers its keyboard model to that toolbar (source `useToolbar.ts` 60-66). */
function isNested(root: HTMLElement): boolean {
    return !!root.parentElement?.closest('[role="toolbar"]');
}

function reportError(root: HTMLElement, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else queueMicrotask(() => {
        throw error;
    });
}

// ---------------------------------------------------------------------------
// Navigation owner: roving tab stop and arrow, Home and End keys.
// ---------------------------------------------------------------------------

interface NavItem {
    readonly element: HTMLElement;
    readonly enabled: boolean;
    readonly selected: boolean;
}
type NavState = 'live' | 'stopped';
interface NavContext {
    readonly items: readonly NavItem[];
    /** The last focused item, or null. An element reference, so a replacement with the same key does not inherit it. */
    readonly roving: HTMLElement | null;
    /** False while the group is nested in a toolbar: no roving, no keys. */
    readonly active: boolean;
}
type NavEvent =
    | { type: 'SYNC'; items: readonly NavItem[]; active: boolean }
    | { type: 'KEY'; target: HTMLElement; move: Move; event: KeyboardEvent }
    | { type: 'FOCUS'; element: HTMLElement }
    | { type: 'DESTROY' };
type NavEffect = { type: 'consume'; event: KeyboardEvent } | { type: 'focus'; element: HTMLElement };

/** The item that holds tabindex 0: the last focused enabled item, else the first selected, else the first enabled. */
export function rovingItem(items: readonly NavItem[], roving: HTMLElement | null): HTMLElement | null {
    const enabled = items.filter((item) => item.enabled);
    if (roving && enabled.some((item) => item.element === roving)) return roving;
    return (enabled.find((item) => item.selected) ?? enabled[0])?.element ?? null;
}

const navMachine = defineMachine<NavState, NavContext, NavEvent, NavEffect>({
    id: 'group-navigation',
    states: ['live', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', { ...s.context, roving: null }),
    },
    on: {
        live: {
            SYNC: (s, e) => accept('live', { ...s.context, items: e.items, active: e.active }),
            KEY: (s, e) => {
                if (!s.context.active) return ignore(s, 'inactive');
                if (e.move !== 'next' && e.move !== 'previous' && e.move !== 'first' && e.move !== 'last') return ignore(s, 'unhandled key');
                const items = s.context.items;
                const index = items.findIndex((item) => item.element === e.target);
                if (index === -1) return ignore(s, 'not an item');
                const found = moveIndex(items.length, index, e.move, (i) => items[i]?.enabled ?? false, { wrap: false });
                if (found === -1) return accept('live', s.context, { type: 'consume', event: e.event });
                const element = items[found]?.element;
                if (!element) return ignore(s, 'not an item');
                return accept('live', { ...s.context, roving: element }, { type: 'consume', event: e.event }, { type: 'focus', element });
            },
            FOCUS: (s, e) => {
                if (!s.context.active) return ignore(s, 'inactive');
                if (!s.context.items.some((item) => item.element === e.element)) return ignore(s, 'not an item');
                return accept('live', { ...s.context, roving: e.element });
            },
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

// ---------------------------------------------------------------------------
// Selection owner: the accepted set, requests and the item registry.
// ---------------------------------------------------------------------------

type SelectionState = 'attaching' | 'ready' | 'stopped';
interface Proposal {
    readonly id: number;
    readonly next: ReadonlySet<string>;
    readonly value: string[];
    readonly originalEvent?: MouseEvent;
}
interface SelectionContext {
    readonly options: Normalised;
    /** Fixed at attachment, except the one-way adoption in OPTIONS. */
    readonly controlled: boolean;
    readonly accepted: ReadonlySet<string>;
    readonly nested: boolean;
    readonly proposal: Proposal | null;
    readonly nextId: number;
}
type SelectionEvent =
    | { type: 'INIT'; nested: boolean }
    | { type: 'OPTIONS'; options: Normalised }
    | { type: 'REFRESH'; nested: boolean }
    | { type: 'ITEM_REQUEST'; key: string; order: readonly string[]; originalEvent?: MouseEvent }
    | { type: 'REQUEST_RESULT'; id: number; cancelled: boolean }
    | { type: 'REMOUNT' }
    | { type: 'DESTROY' };
type SelectionEffect =
    | { type: 'reconcile'; retry?: boolean }
    | { type: 'dispatchRequest'; id: number; key: string; value: string[]; originalEvent?: MouseEvent }
    | { type: 'notifyChange'; value: string[] }
    | { type: 'release' };

const selectionMachine = defineMachine<SelectionState, SelectionContext, SelectionEvent, SelectionEffect>({
    id: 'toggle-button-group',
    states: ['attaching', 'ready', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', { ...s.context, proposal: null }, { type: 'release' }),
    },
    on: {
        attaching: {
            INIT: (s, e) => accept('ready', { ...s.context, nested: e.nested }, { type: 'reconcile' }),
        },
        ready: {
            OPTIONS: (s, e) => {
                const o = e.options;
                if (s.context.controlled && o.selectedKeys === undefined) return reject(s, 'mode');
                // Uncontrolled to controlled is the one-way adoption (group level, G-10 and D-057).
                const controlled = s.context.controlled || o.selectedKeys !== undefined;
                const accepted = o.selectedKeys !== undefined ? new Set(o.selectedKeys) : s.context.accepted;
                if (o.selectionMode === 'single' && accepted.size > 1) return reject(s, 'several keys in single mode');
                return accept('ready', { ...s.context, options: o, controlled, accepted }, { type: 'reconcile' });
            },
            REFRESH: (s, e) => accept('ready', { ...s.context, nested: e.nested }, { type: 'reconcile' }),
            // A remount that waited for a queued release. Anything still claimed now is a real conflict, so it is reported rather than retried.
            REMOUNT: (s) => accept('ready', s.context, { type: 'reconcile', retry: true }),
            ITEM_REQUEST: (s, e) => {
                if (s.context.proposal) return reject(s, 'request in progress');
                if (s.context.options.disabled) return reject(s, 'disabled');
                if (!e.order.includes(e.key)) return ignore(s, 'unknown item');
                const next = nextSelection(s.context.options.selectionMode, s.context.options.disallowEmptySelection, s.context.accepted, e.key);
                if (sameSet(next, s.context.accepted)) return ignore(s, 'unchanged');
                const value = selectionDetail(next, e.order) as string[];
                const id = s.context.nextId;
                const proposal: Proposal = { id, next, value, originalEvent: e.originalEvent };
                return accept('ready', { ...s.context, proposal, nextId: id + 1 }, { type: 'dispatchRequest', id, key: e.key, value, originalEvent: e.originalEvent });
            },
            REQUEST_RESULT: (s, e) => {
                const proposal = s.context.proposal;
                if (!proposal || proposal.id !== e.id) return ignore(s, 'stale');
                // A controlled group changes only through the host's update (the host may already have done so).
                if (e.cancelled || s.context.controlled) return accept('ready', { ...s.context, proposal: null });
                return accept(
                    'ready',
                    { ...s.context, accepted: proposal.next, proposal: null },
                    { type: 'reconcile' },
                    { type: 'notifyChange', value: proposal.value },
                );
            },
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

interface Registered {
    readonly key: string;
    readonly mode: ToggleButtonGroupSelectionMode;
    readonly handle: ToggleButtonHandle;
}

/**
 * Attach the group to `root`. Each owned native toggle is attached as an item. The group is
 * controlled by the options it receives, and the handle's `update` replaces the complete snapshot.
 */
export function attachToggleButtonGroup(root: HTMLElement, initial: ToggleButtonGroupOptions = {}): ToggleButtonGroupHandle {
    const first = normalise(initial);
    const life: LifetimeControls = lifetime(root, 'toggle-button-group');
    const registry = new Map<HTMLElement, Registered>();
    // Disabled attributes this attachment wrote on items (the host's own are never touched).
    const groupWrites = new Set<HTMLElement>();
    let order: string[] = [];
    let released = false;
    let nav: MachineOwner<NavState, NavContext, NavEvent> | undefined;
    let selection: MachineOwner<SelectionState, SelectionContext, SelectionEvent> | undefined;

    function project(context: SelectionContext): void {
        const { options, nested } = context;
        const role = options.selectionMode === 'single' ? 'radiogroup' : nested ? 'group' : 'toolbar';
        life.attr(root, 'role', role);
        life.attr(root, 'aria-orientation', options.orientation);
        life.attr(root, 'aria-disabled', options.disabled ? 'true' : 'false');
        projectExtension(life, root, 'data-ui-orientation', options.orientation);
        projectTokens(life, root, [options.disabled && 'disabled']);
    }

    function destroyItem(element: HTMLElement, entry: Registered): void {
        entry.handle.destroy();
        groupWrites.delete(element);
        life.restoreAttrs(element, ['disabled', 'tabindex']);
        registry.delete(element);
    }

    /** Write or restore the group's own `disabled` on one item. A host `disabled` is never touched. */
    function syncGroupDisabled(element: HTMLElement, disabled: boolean): void {
        if (disabled) {
            if (!groupWrites.has(element) && !element.hasAttribute('disabled')) {
                life.attr(element, 'disabled', '');
                groupWrites.add(element);
            }
        } else if (groupWrites.has(element)) {
            life.restoreAttrs(element, ['disabled']);
            groupWrites.delete(element);
        }
    }

    function itemOptions(element: HTMLElement, key: string, selected: boolean): ToggleButtonOptions {
        return {
            selected,
            onValueRequest: (request) => {
                selection?.send({ type: 'ITEM_REQUEST', key, order: [...order], originalEvent: request.originalEvent });
                return undefined;
            },
            onPressPhase: (detail) => {
                selection?.snapshot.context.options.onPressPhase?.(detail, element);
            },
        };
    }

    /**
     * Reconcile the item registry with the DOM and the accepted set. Runs as an effect, after a commit.
     * Returns true when an item could not be attached yet because its native button is still claimed by
     * a toggle whose release is queued (a mode change made inside that item's own request). That item is
     * left out of the registry and the caller schedules a `REMOUNT`, which runs once the release is done.
     */
    function reconcile(context: SelectionContext, retry: boolean): boolean {
        const items = scanGroupItems(root);
        const wanted = new Map(items.map((item) => [item.element, item] as const));
        const mode = context.options.selectionMode;
        for (const [element, entry] of [...registry]) {
            const next = wanted.get(element);
            if (!next || next.key !== entry.key || entry.mode !== mode) destroyItem(element, entry);
        }
        order = items.map((item) => item.key);
        for (const item of items) syncGroupDisabled(item.element, context.options.disabled);
        const fresh = new Set<HTMLElement>();
        let blocked = false;
        for (const item of items) {
            const element = item.element;
            if (registry.has(element)) continue;
            if (isClaimed(element)) {
                if (retry) throw new Error('toggle-button is still attached after its release');
                blocked = true;
                continue;
            }
            const options = itemOptions(element, item.key, context.accepted.has(item.key));
            const handle = mode === 'single' ? attachToggleButtonItem(element, options) : attachToggleButton(element, options);
            registry.set(element, { key: item.key, mode, handle });
            fresh.add(element);
        }
        for (const item of items) {
            if (fresh.has(item.element)) continue;
            const entry = registry.get(item.element);
            entry?.handle.update(itemOptions(item.element, item.key, context.accepted.has(item.key)));
        }
        nav?.send({
            type: 'SYNC',
            items: items.map((item) => ({
                element: item.element,
                enabled: !item.element.matches(':disabled'),
                selected: context.accepted.has(item.key),
            })),
            active: !context.nested,
        });
        return blocked;
    }

    function releaseAll(): void {
        if (released) return;
        released = true;
        for (const [element, entry] of [...registry]) destroyItem(element, entry);
        nav?.stop();
        life.destroy();
    }

    function run(effect: SelectionEffect, self: MachineOwner<SelectionState, SelectionContext, SelectionEvent>): void {
        const context = self.snapshot.context;
        switch (effect.type) {
            case 'reconcile':
                // The remount is a microtask, not a synchronous call: the queued release it waits for runs only after
                // the toggle's current drain returns, and a microtask runs after the activating event has finished.
                if (reconcile(context, effect.retry === true)) {
                    queueMicrotask(() => {
                        if (self.alive) self.send({ type: 'REMOUNT' });
                    });
                }
                return;
            case 'dispatchRequest': {
                let cancelled = false;
                try {
                    // Only an explicit `false` refuses. The element's emit returns false when preventDefault() was called.
                    cancelled = context.options.onValueRequest?.({ value: effect.value, reason: 'press', originalEvent: effect.originalEvent }) === false;
                } catch (error: unknown) {
                    reportError(root, error);
                }
                // An item removed while its request was dispatched cannot commit (toggle 006: the removed owner drops its result).
                const present = [...registry].some(([element, entry]) => entry.key === effect.key && root.contains(element));
                if (!present) cancelled = true;
                self.send({ type: 'REQUEST_RESULT', id: effect.id, cancelled });
                return;
            }
            case 'notifyChange':
                context.options.onValueChange?.({ value: effect.value, reason: 'press' });
                return;
            case 'release':
                releaseAll();
                self.stop();
                return;
            default:
                return;
        }
    }

    // Failure during attachment (for example an invalid collection) releases everything that was acquired.
    try {
        if (first.selectedKeys === undefined && first.selectionMode === 'single' && first.defaultSelectedKeys.size > 1)
            throw new TypeError('single selection holds at most one key');
        if (first.selectedKeys !== undefined && first.selectionMode === 'single' && first.selectedKeys.size > 1)
            throw new TypeError('single selection holds at most one key');
        scanGroupItems(root);
        const nested = isNested(root);
        const navOwner = createOwner(
            navMachine,
            { state: 'live', context: { items: [], roving: null, active: !nested } },
            {
                owner: 'toggle-button-group',
                commit: (next) => {
                    if (next.state === 'stopped') return;
                    const { items, active, roving } = next.context;
                    if (!active) {
                        for (const item of items) life.restoreAttrs(item.element, ['tabindex']);
                        return;
                    }
                    projectRoving(
                        life,
                        items.map((item) => item.element),
                        rovingItem(items, roving),
                    );
                },
                run: (effect) => {
                    if (effect.type === 'consume') {
                        effect.event.preventDefault();
                        effect.event.stopPropagation();
                    } else if (effect.type === 'focus') {
                        effect.element.focus();
                    }
                },
            },
        );
        nav = navOwner;
        selection = createOwner(
            selectionMachine,
            {
                state: 'attaching',
                context: {
                    options: first,
                    controlled: first.selectedKeys !== undefined,
                    accepted: new Set(first.selectedKeys ?? first.defaultSelectedKeys),
                    nested,
                    proposal: null,
                    nextId: 1,
                },
            },
            {
                owner: 'toggle-button-group',
                commit: (next) => {
                    if (next.state !== 'stopped') project(next.context);
                },
                run: (effect, self) => run(effect, self),
            },
        );
        // Keyboard and focus are observed on the root. The listeners report; the navigation owner decides.
        life.listen(root, 'keydown', (event) => {
            const e = event as KeyboardEvent;
            const target = e.target;
            if (!(target instanceof HTMLElement) || !selection) return;
            const move = moveForKey(e.key, selection.snapshot.context.options.orientation, directionOf(root));
            if (move === null) return;
            nav?.send({ type: 'KEY', target, move, event: e });
        }, true);
        life.listen(root, 'focusin', (event) => {
            const target = event.target;
            if (target instanceof HTMLElement) nav?.send({ type: 'FOCUS', element: target });
        }, true);
        selection.send({ type: 'INIT', nested });
    } catch (error: unknown) {
        selection?.stop();
        releaseAll();
        throw error;
    }

    return {
        update(next) {
            if (!selection?.alive) return;
            const options = normalise(next);
            const context = selection.snapshot.context;
            if (context.controlled && options.selectedKeys === undefined)
                throw new TypeError('A controlled toggle button group cannot become uncontrolled during an attachment');
            const resulting = options.selectedKeys ?? context.accepted;
            if (options.selectionMode === 'single' && resulting.size > 1)
                throw new TypeError('single selection holds at most one key');
            selection.send({ type: 'OPTIONS', options });
        },
        refresh() {
            if (!selection?.alive) return;
            selection.send({ type: 'REFRESH', nested: isNested(root) });
        },
        destroy() {
            selection?.send({ type: 'DESTROY' });
        },
        get selectedKeys() {
            const accepted = selection?.snapshot.context.accepted ?? new Set<string>();
            return selectionDetail(accepted, order) as string[];
        },
    };
}
