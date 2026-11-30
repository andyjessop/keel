/**
 * The four flat machines of the menu (contract section 8):
 *
 *   M the tree owner: open state of the root, the open submenu path, focus,
 *     selection channels, activation and the close policy;
 *   X the root trigger: press, long press, context menu and keyboard opening;
 *   H hover intent for submenu triggers and the pointer transit corridor;
 *   S one load-more sentinel.
 *
 * All four are pure: they return the next snapshot and the effects to run.
 * `index.ts` executes the effects and reports what it observes as events.
 * Levels are identified by id: the empty string for the root and the trigger
 * key for a submenu.
 */
import { applySelection, type Selection, selectionEquals, selectionDetail } from '../../internal/collection';
import { towardsSubmenu, TRANSIT } from '../../internal/hover';
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import {
    channelClose,
    channelMode,
    isItemDisabled,
    isSelectedKey,
    type ItemEntry,
    type LevelModel,
    type Model,
    pureDelegate,
    selectionAfter,
} from './model';
import {
    type ActionReason,
    closeOnSelectDefault,
    controlModes,
    type FocusStrategy,
    modeConflict,
    type NormalOptions,
    shouldClose,
    type SelectionReason,
} from './options';

// =========================================================================== M

export type MState = 'closed' | 'opening' | 'open' | 'closing' | 'destroyed';

export interface Pending {
    readonly serial: number;
    readonly value: Selection;
    readonly detail: 'all' | string[];
    readonly key: string;
    readonly reason: SelectionReason;
}

export interface MContext {
    readonly options: NormalOptions;
    readonly controlled: { readonly open: boolean; readonly channels: Readonly<Record<string, boolean>> };
    readonly selection: Readonly<Record<string, Selection>>;
    readonly pending: Readonly<Record<string, Pending>>;
    readonly serial: number;
    readonly model: Model | null;
    /** Level ids of the open submenus, outermost first. */
    readonly path: readonly string[];
    readonly focused: { readonly levelId: string; readonly key: string } | null;
    /** The focus strategy requested for the level that is opening. */
    readonly entry: { readonly levelId: string; readonly strategy: FocusStrategy } | null;
    readonly generation: number;
    readonly point: { readonly x: number; readonly y: number } | null;
    readonly held: number | null;
    readonly lastKey: string | null;
    readonly transit: boolean;
    readonly pressed: string | null;
    readonly reported: string | null;
}

export type Move = 'first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious';

export type MEvent =
    | { type: 'UPDATE'; options: NormalOptions }
    | { type: 'REFRESH' }
    | { type: 'SCANNED'; model: Model }
    | { type: 'SCAN_FAILED'; error: Error }
    | { type: 'OPEN'; focus: FocusStrategy; source: string; point?: { x: number; y: number } }
    | { type: 'CLOSE'; reason: string }
    | { type: 'OPEN_REFUSED' }
    | { type: 'CLOSE_REFUSED' }
    | { type: 'CONTEXT'; point: { x: number; y: number } }
    | { type: 'LEVEL_REQUEST'; levelId: string; value: boolean }
    | { type: 'LEVEL_OBSERVED'; levelId: string; open: boolean; notify: boolean }
    | { type: 'ITEM_FOCUSED'; levelId: string; key: string | null }
    | { type: 'HOVER'; levelId: string; key: string }
    | { type: 'NAV'; levelId: string; move: Move }
    | { type: 'NAV_TO'; levelId: string; key: string }
    | { type: 'TYPE'; levelId: string; char: string }
    | { type: 'ACTIVATE'; key: string; reason: ActionReason; via: 'click' | 'press-release'; actionKey: string | null; mods: Mods; event?: Event }
    | { type: 'ACTIVATE_CONTINUE'; key: string; reason: ActionReason; actionKey: string | null; mods: Mods; event?: Event }
    | { type: 'RELEASE_OVER'; key: string; mods: Mods; event?: Event }
    | { type: 'SUBMENU_OPEN'; key: string; focus: FocusStrategy; gen?: number }
    | { type: 'SUBMENU_KEY'; levelId: string; key: 'open' | 'close'; fromTrigger: string | null }
    | { type: 'SUBMENU_CLOSE'; key: string }
    | { type: 'REQUEST_DONE'; channel: string; serial: number; cancelled: boolean }
    | { type: 'TAB' }
    | { type: 'HELD'; pointerId: number | null }
    | { type: 'TRANSIT'; on: boolean }
    | { type: 'REHOVER'; x: number; y: number }
    | { type: 'PRESS_CHANGE'; key: string; pressed: boolean }
    | { type: 'DESTROY' };

export interface Mods {
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
}

export type MEffect =
    | { type: 'structure' }
    | { type: 'scan' }
    | { type: 'popovers' }
    | { type: 'levelShow'; levelId: string; source?: string }
    | { type: 'levelHide'; levelId: string }
    | { type: 'hideDeeper'; levelId: string }
    | { type: 'closeTree'; defer: boolean; reason?: string }
    | { type: 'focusKey'; levelId: string; key: string | null; preventScroll: boolean }
    | { type: 'focusEntry'; levelId: string }
    | { type: 'focusPage'; levelId: string; direction: 1 | -1 }
    | { type: 'focusTrigger' }
    | { type: 'focusOpener' }
    | { type: 'search'; levelId: string; char: string }
    | { type: 'request'; channel: string; serial: number; key: string; reason: SelectionReason; value: 'all' | string[]; event?: Event }
    | { type: 'change'; channel: string; key: string; reason: SelectionReason; value: 'all' | string[] }
    | { type: 'action'; key: string; reason: ActionReason; mods: Mods; event?: Event }
    | { type: 'notifyOpen'; levelId: string; open: boolean }
    | { type: 'announce'; text: string }
    | { type: 'reportError'; error: Error }
    | { type: 'rehover'; x: number; y: number }
    | { type: 'self'; event: MEvent }
    | { type: 'toX'; event: XEvent }
    | { type: 'toH'; event: HEvent }
    | { type: 'toS'; event: SEvent }
    | { type: 'release' };

type MS = Snapshot<MState, MContext>;
type MR = Step<MState, MContext, MEffect>;

const NO_MODS: Mods = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

export function initialContext(options: NormalOptions): MContext {
    const selection: Record<string, Selection> = { '': options.root.selectedKeys ?? options.root.defaultSelectedKeys };
    for (const [key, channel] of Object.entries(options.channels)) selection[key] = channel.selectedKeys ?? channel.defaultSelectedKeys;
    return {
        options,
        controlled: { open: options.open !== undefined, channels: controlModes(options) },
        selection,
        pending: {},
        serial: 0,
        model: null,
        path: [],
        focused: null,
        entry: null,
        generation: 0,
        point: null,
        held: null,
        lastKey: null,
        transit: false,
        pressed: null,
        reported: null,
    };
}

const level = (c: MContext, id: string): LevelModel | undefined => c.model?.byId.get(id);

/** The eligible (enabled) items of a level in document order. */
export function eligible(options: NormalOptions, lvl: LevelModel): ItemEntry[] {
    return lvl.items.filter((item) => !isItemDisabled(options, item));
}

function direction(): 'ltr' | 'rtl' {
    return 'ltr';
}

/** Apply a complete new snapshot: selection reconciliation, first-seen channels, control modes. */
function applyUpdate(s: MS, next: NormalOptions): { context: MContext; effects: MEffect[] } | { error: string } {
    const c = s.context;
    const conflict = modeConflict(c.controlled, next);
    if (conflict) return { error: conflict };
    const selection: Record<string, Selection> = { ...c.selection };
    const pending: Record<string, Pending> = { ...c.pending };
    const controlledChannels: Record<string, boolean> = { ...c.controlled.channels };
    const effects: MEffect[] = [];
    const channelSet: Array<[string, Selection | undefined, Selection]> = [['', next.root.selectedKeys, next.root.defaultSelectedKeys]];
    for (const [key, channel] of Object.entries(next.channels)) channelSet.push([key, channel.selectedKeys, channel.defaultSelectedKeys]);
    for (const [id, selected, fallback] of channelSet) {
        if (!(id in controlledChannels)) {
            controlledChannels[id] = selected !== undefined;
            selection[id] = selected ?? fallback;
            continue;
        }
        if (!controlledChannels[id] || selected === undefined) continue;
        const held = pending[id];
        if (held && selectionEquals(held.value, selected)) {
            effects.push({ type: 'change', channel: id, key: held.key, reason: held.reason, value: held.detail });
            delete pending[id];
        } else if (!selectionEquals(selection[id] ?? new Set(), selected)) {
            delete pending[id];
        }
        selection[id] = selected;
    }
    return {
        context: { ...c, options: next, selection, pending, controlled: { open: c.controlled.open, channels: controlledChannels } },
        effects,
    };
}

function update(s: MS, e: Extract<MEvent, { type: 'UPDATE' }>): MR {
    const applied = applyUpdate(s, e.options);
    if ('error' in applied) return reject(s, applied.error);
    const { context, effects } = applied;
    const o = e.options;
    const triggerChanged = o.trigger !== s.context.options.trigger;
    const disabledNow = o.disabled && !s.context.options.disabled;
    const follow: MEffect[] = [
        { type: 'scan' },
        { type: 'popovers' },
        { type: 'toX', event: { type: 'MODE', options: { trigger: o.trigger, disabled: o.disabled } } },
        { type: 'toS', event: { type: 'OPTIONS' } },
    ];
    if (s.state === 'open' && (triggerChanged || disabledNow)) follow.push({ type: 'closeTree', defer: false });
    if (s.state === 'opening' && s.context.controlled.open && o.open !== true) {
        return accept('closed', { ...context, entry: null, point: null }, ...effects, ...follow);
    }
    return accept(s.state, context, ...effects, ...follow);
}

const REJECT_UPDATE = (s: MS, e: Extract<MEvent, { type: 'UPDATE' }>): MR => {
    const applied = applyUpdate(s, e.options);
    return 'error' in applied ? reject(s, applied.error) : accept(s.state, applied.context, ...applied.effects, { type: 'popovers' });
};

function closedOpen(s: MS, e: Extract<MEvent, { type: 'OPEN' }>): MR {
    if (s.context.options.disabled) return reject(s, 'disabled');
    return accept(
        'opening',
        { ...s.context, entry: { levelId: '', strategy: e.focus }, point: e.point ?? s.context.point, generation: s.context.generation + 1 },
        { type: 'focusTrigger' },
        { type: 'levelShow', levelId: '', source: e.source },
    );
}

function pathAfterObserved(c: MContext, lvl: LevelModel, open: boolean): readonly string[] {
    const head = c.path.slice(0, Math.max(0, lvl.depth - 1));
    return open ? [...head, lvl.id] : head;
}

function openedRoot(s: MS): MR {
    const c = s.context;
    const entry = c.entry && c.entry.levelId === '' ? c.entry : { levelId: '', strategy: null as FocusStrategy };
    return accept(
        'open',
        { ...c, entry, generation: s.state === 'closed' ? c.generation + 1 : c.generation },
        { type: 'toX', event: { type: 'OBSERVED', open: true } },
        { type: 'toS', event: { type: 'LEVEL_OPEN', open: true } },
        { type: 'notifyOpen', levelId: '', open: true },
        { type: 'focusEntry', levelId: '' },
        { type: 'toH', event: { type: 'RESET' } },
    );
}

function closedRoot(s: MS): MR {
    const c = s.context;
    return accept(
        'closed',
        { ...c, path: [], focused: null, entry: null, held: null, point: null, transit: false, pressed: null },
        { type: 'hideDeeper', levelId: '' },
        { type: 'notifyOpen', levelId: '', open: false },
        { type: 'toS', event: { type: 'LEVEL_OPEN', open: false } },
        { type: 'toH', event: { type: 'CLOSED', levelId: '' } },
        { type: 'toX', event: { type: 'OBSERVED', open: false } },
    );
}

/**
 * A level's visibility was observed. `notify` is true when the popover reported it (and the host
 * is told); false when the controller only reconciled with the native state (a toggle event or a
 * user input that found the machine behind), so a state change never produces a second notice.
 */
function levelObserved(s: MS, e: Extract<MEvent, { type: 'LEVEL_OBSERVED' }>): MR {
    const result = observedCore(s, e);
    const notice: MEffect = { type: 'notifyOpen', levelId: e.levelId, open: e.open };
    if (result.disposition.kind !== 'accepted') return e.notify && s.state !== 'destroyed' ? accept(s.state, s.context, notice) : result;
    if (e.notify) return result;
    return { ...result, effects: result.effects.filter((effect) => effect.type !== 'notifyOpen') };
}

function observedCore(s: MS, e: Extract<MEvent, { type: 'LEVEL_OBSERVED' }>): MR {
    const c = s.context;
    const lvl = level(c, e.levelId);
    if (e.levelId === '') {
        if (e.open) return s.state === 'closed' || s.state === 'opening' ? openedRoot(s) : s.state === 'closing' ? accept('open', c) : ignore(s, 'already open');
        return s.state === 'closed' ? ignore(s, 'already closed') : closedRoot(s);
    }
    if (!lvl || s.state === 'closed') return ignore(s, 'level unknown or tree closed');
    const path = pathAfterObserved(c, lvl, e.open);
    if (e.open) {
        const entry = c.entry && c.entry.levelId === lvl.id ? c.entry : { levelId: lvl.id, strategy: null as FocusStrategy };
        return accept(
            s.state,
            { ...c, path, entry },
            { type: 'notifyOpen', levelId: lvl.id, open: true },
            { type: 'focusEntry', levelId: lvl.id },
            { type: 'toH', event: { type: 'OPENED', levelId: lvl.id } },
            { type: 'toS', event: { type: 'LEVEL_OPEN', open: true } },
        );
    }
    return accept(
        s.state,
        { ...c, path, entry: c.entry?.levelId === lvl.id ? null : c.entry },
        { type: 'hideDeeper', levelId: lvl.id },
        { type: 'notifyOpen', levelId: lvl.id, open: false },
        { type: 'toH', event: { type: 'CLOSED', levelId: lvl.id } },
        { type: 'toS', event: { type: 'LEVEL_OPEN', open: false } },
    );
}

function scanned(s: MS, e: Extract<MEvent, { type: 'SCANNED' }>): MR {
    const c = s.context;
    const model = e.model;
    const effects: MEffect[] = [{ type: 'toS', event: { type: 'KEYS', signature: model.signature } }];
    let path = c.path;
    // Submenus whose trigger is gone or disabled are closed.
    const valid: string[] = [];
    for (const id of path) {
        const trigger = model.items.get(id);
        const parent = model.byId.get(trigger?.levelId ?? '');
        if (trigger && parent && !isItemDisabled(c.options, trigger) && (valid.length === 0 ? parent.id === '' : parent.id === valid[valid.length - 1])) valid.push(id);
        else break;
    }
    if (valid.length !== path.length) {
        for (const id of path.slice(valid.length).reverse()) effects.push({ type: 'levelHide', levelId: id });
        path = valid;
    }
    let focused = c.focused;
    if (focused) {
        const item = model.items.get(focused.key);
        if (!item || isItemDisabled(c.options, item) || item.levelId !== focused.levelId) {
            // Focus recovery: the next surviving item of the previous order, else the previous, else the popup.
            const previous = c.model?.byId.get(focused.levelId);
            const now = model.byId.get(focused.levelId);
            let target: string | null = null;
            if (item && previous && now) {
                // Still present but disabled: the level's popup takes focus (source parity).
            } else if (previous && now) {
                const index = previous.items.findIndex((i) => i.key === focused?.key);
                const alive = (i: ItemEntry): boolean => !isItemDisabled(c.options, i) && now.items.some((n) => n.key === i.key);
                const after = previous.items.slice(index + 1).find(alive);
                const before = previous.items.slice(0, Math.max(0, index)).reverse().find(alive);
                target = (after ?? before)?.key ?? null;
            }
            effects.push({ type: 'focusKey', levelId: focused.levelId, key: target, preventScroll: true });
            focused = target ? { levelId: focused.levelId, key: target } : null;
        }
    }
    // An emptied level is announced while the menu is open.
    if (s.state === 'open' && c.model) {
        for (const lvl of model.levels) {
            const before = c.model.byId.get(lvl.id);
            if (before && before.items.length > 0 && lvl.items.length === 0 && (lvl.id === '' || path.includes(lvl.id)))
                effects.push({ type: 'announce', text: c.options.messages.noResults ?? 'No results.' });
        }
    }
    return accept(s.state, { ...c, model, path, focused, reported: null }, ...effects);
}

function navTarget(c: MContext, levelId: string, move: Move): string | null {
    const lvl = level(c, levelId);
    if (!lvl) return null;
    const delegate = pureDelegate(c.options, lvl, direction());
    const current = c.focused && c.focused.levelId === levelId ? c.focused.key : null;
    const wrap = c.options.shouldFocusWrap;
    switch (move) {
        case 'first':
            return delegate.first();
        case 'last':
            return delegate.last();
        case 'next':
            return (current ? delegate.below(current) : delegate.first()) ?? (wrap ? delegate.first() : null);
        case 'previous':
            return (current ? delegate.above(current) : delegate.last()) ?? (wrap ? delegate.last() : null);
        default:
            return null;
    }
}

/** The item entry (or null) for the open path: the trigger of the level at path index `index`. */
function submenuTrigger(c: MContext, key: string): ItemEntry | undefined {
    const item = c.model?.items.get(key);
    return item?.submenu ? item : undefined;
}

function activate(s: MS, e: Extract<MEvent, { type: 'ACTIVATE' }>): MR {
    const c = s.context;
    const item = c.model?.items.get(e.key);
    if (!item || !c.model) return ignore(s, 'unknown item');
    if (isItemDisabled(c.options, item)) return reject(s, 'disabled');
    if (item.submenu) {
        return accept(s.state, c, {
            type: 'self',
            event: { type: 'SUBMENU_OPEN', key: item.key, focus: e.reason === 'keyboard' || e.reason === 'virtual' ? 'first' : null },
        });
    }
    const effects: MEffect[] = [];
    let context = c;
    const selected = selectionAfter(c.options, c.model, c.selection[item.channel] ?? new Set(), item.key);
    if (selected) {
        const serial = c.serial + 1;
        const reason = e.reason as SelectionReason;
        context = {
            ...c,
            serial,
            pending: { ...c.pending, [item.channel]: { serial, value: selected.selection, detail: selected.value, key: item.key, reason } },
        };
        effects.push({ type: 'request', channel: item.channel, serial, key: item.key, reason, value: selected.value, ...(e.event ? { event: e.event } : {}) });
    }
    effects.push({ type: 'self', event: { type: 'ACTIVATE_CONTINUE', key: e.key, reason: e.reason, actionKey: e.actionKey, mods: e.mods, ...(e.event ? { event: e.event } : {}) } });
    return accept(s.state, context, ...effects);
}

function activateContinue(s: MS, e: Extract<MEvent, { type: 'ACTIVATE_CONTINUE' }>): MR {
    const c = s.context;
    const item = c.model?.items.get(e.key);
    if (!item || !c.model) return ignore(s, 'item gone');
    const mode = channelMode(c.options, c.model, item.channel);
    const close = shouldClose(
        { item: item.closeAttr, channel: item.sectionClose ?? channelClose(c.options, c.model, item.channel), menu: c.options.shouldCloseOnSelect },
        closeOnSelectDefault(e.reason, e.actionKey, mode, item.link),
    );
    return accept(
        s.state,
        c,
        { type: 'action', key: e.key, reason: e.reason, mods: e.mods, ...(e.event ? { event: e.event } : {}) },
        ...(close ? [{ type: 'closeTree', defer: item.link } as MEffect] : []),
    );
}

function requestDone(s: MS, e: Extract<MEvent, { type: 'REQUEST_DONE' }>): MR {
    const c = s.context;
    const held = c.pending[e.channel];
    if (!held || held.serial !== e.serial) return ignore(s, 'stale request');
    if (c.controlled.channels[e.channel]) return accept(s.state, c);
    const { [e.channel]: _gone, ...rest } = c.pending;
    if (e.cancelled) return accept(s.state, { ...c, pending: rest });
    return accept(
        s.state,
        { ...c, pending: rest, selection: { ...c.selection, [e.channel]: held.value } },
        { type: 'change', channel: e.channel, key: held.key, reason: held.reason, value: held.detail },
    );
}

function submenuOpen(s: MS, e: Extract<MEvent, { type: 'SUBMENU_OPEN' }>): MR {
    const c = s.context;
    const trigger = submenuTrigger(c, e.key);
    if (!trigger || !c.model) return ignore(s, 'no such submenu trigger');
    if (isItemDisabled(c.options, trigger)) return reject(s, 'disabled');
    const parent = c.model.byId.get(trigger.levelId);
    if (!parent) return ignore(s, 'parent missing');
    const parentOpen = parent.id === '' ? true : c.path.includes(parent.id);
    if (!parentOpen) return ignore(s, 'parent level not open');
    const effects: MEffect[] = [];
    const sibling = c.path[parent.depth];
    if (sibling && sibling !== e.key) {
        effects.push({ type: 'hideDeeper', levelId: parent.id });
        effects.push({ type: 'levelHide', levelId: sibling });
    }
    if (c.path[parent.depth] === e.key) {
        // Already open: ArrowRight on an open trigger enters it.
        return accept(s.state, c, ...(e.focus ? [{ type: 'focusEntry', levelId: e.key } as MEffect] : []));
    }
    effects.push({ type: 'levelShow', levelId: e.key });
    return accept(s.state, { ...c, entry: { levelId: e.key, strategy: e.focus } }, ...effects);
}

function submenuKey(s: MS, e: Extract<MEvent, { type: 'SUBMENU_KEY' }>): MR {
    const c = s.context;
    if (!c.model) return ignore(s, 'no model');
    if (e.key === 'open') {
        if (!e.fromTrigger) return ignore(s, 'not on a submenu trigger');
        const trigger = submenuTrigger(c, e.fromTrigger);
        if (!trigger) return ignore(s, 'not a submenu trigger');
        if (isItemDisabled(c.options, trigger)) return reject(s, 'disabled');
        if (c.path.includes(trigger.key)) {
            return accept(s.state, { ...c, entry: { levelId: trigger.key, strategy: 'first' } }, { type: 'focusEntry', levelId: trigger.key });
        }
        return accept(s.state, c, { type: 'self', event: { type: 'SUBMENU_OPEN', key: trigger.key, focus: 'first' } });
    }
    // close: the key was pressed inside a submenu popup, or on the trigger of an open submenu.
    const lvl = c.model.byId.get(e.levelId);
    if (lvl && lvl.id !== '' && c.path.includes(lvl.id)) return accept(s.state, c, { type: 'levelHide', levelId: lvl.id });
    if (e.fromTrigger && c.path.includes(e.fromTrigger)) return accept(s.state, c, { type: 'levelHide', levelId: e.fromTrigger });
    return ignore(s, 'nothing to close');
}

export const treeMachine = defineMachine<MState, MContext, MEvent, MEffect>({
    id: 'tree',
    states: ['closed', 'opening', 'open', 'closing', 'destroyed'],
    any: {
        UPDATE: (s, e) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : s.state === 'open' || s.state === 'opening' ? update(s, e) : s.state === 'closed' ? update(s, e) : REJECT_UPDATE(s, e)),
        SCANNED: (s, e) => (s.state === 'open' ? scanned(s, e) : accept(s.state, { ...s.context, model: e.model, reported: null }, { type: 'toS', event: { type: 'KEYS', signature: e.model.signature } })),
        SCAN_FAILED: (s, e) => (s.context.reported === e.error.message ? ignore(s, 'already reported') : accept(s.state, { ...s.context, reported: e.error.message }, { type: 'reportError', error: e.error })),
        HELD: (s, e) => accept(s.state, { ...s.context, held: e.pointerId }),
        TRANSIT: (s, e) => accept(s.state, { ...s.context, transit: e.on }),
        PRESS_CHANGE: (s, e) => {
            const pressed = e.pressed ? e.key : s.context.pressed === e.key ? null : s.context.pressed;
            return pressed === s.context.pressed ? ignore(s, 'unchanged') : accept(s.state, { ...s.context, pressed });
        },
        REFRESH: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept(s.state, s.context, { type: 'structure' }, { type: 'scan' })),
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', s.context, { type: 'release' })),
    },
    on: {
        closed: {
            OPEN: closedOpen,
            CLOSE: (s) => ignore(s, 'already closed'),
            CONTEXT: (s, e) => accept(s.state, { ...s.context, point: e.point }),
            LEVEL_OBSERVED: levelObserved,
        },
        opening: {
            LEVEL_OBSERVED: levelObserved,
            OPEN_REFUSED: (s) => accept('closed', { ...s.context, entry: null, point: null }),
            CONTEXT: (s, e) => accept(s.state, { ...s.context, point: e.point }),
        },
        open: {
            OPEN: (s) => ignore(s, 'already open'),
            CONTEXT: (s, e) => accept(s.state, { ...s.context, point: e.point }, { type: 'popovers' }),
            CLOSE: (s, e) => accept(s.context.controlled.open ? 'open' : 'closing', s.context, { type: 'closeTree', defer: false, reason: e.reason }),
            LEVEL_REQUEST: (s, e) => {
                if (e.value) return ignore(s, 'not a close');
                if (e.levelId === '' && s.context.controlled.open) return accept(s.state, s.context);
                return accept(s.state, s.context, { type: 'hideDeeper', levelId: e.levelId });
            },
            LEVEL_OBSERVED: levelObserved,
            SUBMENU_OPEN: submenuOpen,
            SUBMENU_KEY: submenuKey,
            SUBMENU_CLOSE: (s, e) => {
                if (!s.context.path.includes(e.key)) return ignore(s, 'not open');
                return accept(s.state, s.context, { type: 'levelHide', levelId: e.key });
            },
            ITEM_FOCUSED: (s, e) => {
                const c = s.context;
                if (e.key === null) return accept(s.state, { ...c, focused: null });
                const lvl = level(c, e.levelId);
                const effects: MEffect[] = [];
                if (lvl) {
                    const open = c.path[lvl.depth];
                    if (open && open !== e.key && !c.transit) effects.push({ type: 'self', event: { type: 'SUBMENU_CLOSE', key: open } });
                }
                return accept(s.state, { ...c, focused: { levelId: e.levelId, key: e.key } }, ...effects);
            },
            HOVER: (s, e) => {
                const c = s.context;
                const lvl = level(c, e.levelId);
                const item = c.model?.items.get(e.key);
                if (!lvl || !item || isItemDisabled(c.options, item) || c.transit) return ignore(s, 'hover not applicable');
                const expanded = item.submenu && c.path.includes(item.key);
                const focusedAlready = c.focused?.key === e.key;
                const effects: MEffect[] = [];
                if (!expanded && !focusedAlready) effects.push({ type: 'focusKey', levelId: e.levelId, key: e.key, preventScroll: true });
                if (item.submenu && !expanded)
                    effects.push({ type: 'toH', event: { type: 'HOVER_ENTER', levelId: e.levelId, key: e.key, delay: Number(item.element.closest('[data-ui-part="submenu"]')?.getAttribute('data-ui-delay') ?? c.options.submenuDelay) } });
                else if (!item.submenu) effects.push({ type: 'toH', event: { type: 'HOVER_ENTER', levelId: e.levelId, key: e.key, delay: -1 } });
                return effects.length ? accept(s.state, c, ...effects) : ignore(s, 'hover not applicable');
            },
            NAV: (s, e) => {
                if (e.move === 'pageNext' || e.move === 'pagePrevious')
                    return accept(s.state, s.context, { type: 'focusPage', levelId: e.levelId, direction: e.move === 'pageNext' ? 1 : -1 });
                const target = navTarget(s.context, e.levelId, e.move);
                if (!target) return ignore(s, 'no target');
                return accept(s.state, s.context, { type: 'focusKey', levelId: e.levelId, key: target, preventScroll: false });
            },
            NAV_TO: (s, e) => accept(s.state, s.context, { type: 'focusKey', levelId: e.levelId, key: e.key, preventScroll: false }),
            TYPE: (s, e) => accept(s.state, s.context, { type: 'search', levelId: e.levelId, char: e.char }),
            ACTIVATE: activate,
            ACTIVATE_CONTINUE: activateContinue,
            RELEASE_OVER: (s, e) => {
                const c = s.context;
                const item = c.model?.items.get(e.key);
                if (c.held === null || !item || item.submenu || isItemDisabled(c.options, item)) return ignore(s, 'no drag-release');
                return accept(s.state, c, { type: 'self', event: { type: 'ACTIVATE', key: e.key, reason: 'pointer', via: 'press-release', actionKey: null, mods: e.mods, ...(e.event ? { event: e.event } : {}) } });
            },
            REQUEST_DONE: requestDone,
            TAB: (s) => accept(s.state, s.context, { type: 'focusOpener' }),
            REHOVER: (s, e) => accept(s.state, s.context, { type: 'rehover', x: e.x, y: e.y }),
        },
        closing: {
            LEVEL_OBSERVED: levelObserved,
            CLOSE_REFUSED: (s) => accept('open', s.context),
            REQUEST_DONE: requestDone,
            CLOSE: (s) => ignore(s, 'transition in progress'),
        },
    },
});

// =========================================================================== X

export type XState = 'idle' | 'held' | 'consumed' | 'releasing' | 'stopped';
export interface XContext {
    readonly trigger: 'press' | 'longPress' | 'contextMenu';
    readonly disabled: boolean;
    readonly open: boolean;
    readonly generation: number;
}
export interface PointerInfo {
    readonly pointerType: 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';
    readonly pointerId?: number;
}
export type XEvent =
    | { type: 'PRESS_START'; pointerType: PointerInfo['pointerType']; pointerId: number }
    | { type: 'PRESS_END' }
    | { type: 'ACTIVATE'; pointerType: PointerInfo['pointerType'] }
    | { type: 'LONG_PRESS'; pointerType: PointerInfo['pointerType']; pointerId: number }
    | { type: 'KEY'; key: string; alt: boolean; ctrl: boolean; meta: boolean; composing: boolean; shift: boolean; prevent: () => void }
    | { type: 'CONTEXT'; point: { x: number; y: number }; prevent: () => void }
    | { type: 'POINTER_DOWN'; contextGesture: boolean }
    | { type: 'SETTLE'; generation: number }
    | { type: 'MODE'; options: { trigger: 'press' | 'longPress' | 'contextMenu'; disabled: boolean } }
    | { type: 'OBSERVED'; open: boolean }
    | { type: 'DESTROY' };
export type XEffect =
    | { type: 'open'; focus: FocusStrategy; source: string; point?: { x: number; y: number } }
    | { type: 'close'; reason: string }
    | { type: 'focusTrigger' }
    | { type: 'held'; pointerId: number | null }
    | { type: 'settle'; generation: number }
    | { type: 'reposition'; point: { x: number; y: number } }
    | { type: 'prevent'; prevent: () => void }
    | { type: 'reconfigure' }
    | { type: 'stop' };

type XS = Snapshot<XState, XContext>;
type XR = Step<XState, XContext, XEffect>;

export const triggerMachine = defineMachine<XState, XContext, XEvent, XEffect>({
    id: 'trigger',
    states: ['idle', 'held', 'consumed', 'releasing', 'stopped'],
    any: {
        MODE: (s, e) => {
            const changed = e.options.trigger !== s.context.trigger || e.options.disabled !== s.context.disabled;
            const context = { ...s.context, trigger: e.options.trigger, disabled: e.options.disabled };
            return changed ? accept('idle', context, { type: 'reconfigure' }) : accept(s.state, context);
        },
        OBSERVED: (s, e) => {
            const context = { ...s.context, open: e.open };
            return !e.open && (s.state === 'held' || s.state === 'releasing')
                ? accept('idle', context, { type: 'held', pointerId: null })
                : accept(s.state, context);
        },
        DESTROY: (s) => accept('stopped', s.context, { type: 'stop' }),
        ACTIVATE: (s, e) => {
            const c = s.context;
            if (c.trigger !== 'press') return ignore(s, 'this mode does not use it');
            if (c.disabled) return reject(s, 'disabled');
            if (e.pointerType === 'mouse' || e.pointerType === 'pen') return ignore(s, 'acted at start');
            if (c.open) return accept(s.state, c, { type: 'close', reason: 'trigger' });
            return accept(s.state, c, { type: 'focusTrigger' }, { type: 'open', focus: e.pointerType === 'touch' ? null : 'first', source: 'press' });
        },
    },
    on: {
        idle: {
            PRESS_START: (s, e) => {
                const c = s.context;
                if (c.trigger !== 'press') return ignore(s, 'not an opening press');
                if (c.disabled) return reject(s, 'disabled');
                if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return ignore(s, 'not an opening press');
                if (c.open) return accept('consumed', c, { type: 'close', reason: 'trigger' });
                return accept('held', { ...c, generation: c.generation + 1 }, { type: 'focusTrigger' }, { type: 'open', focus: null, source: 'press' }, { type: 'held', pointerId: e.pointerId });
            },
            LONG_PRESS: (s, e) => {
                const c = s.context;
                if (c.trigger !== 'longPress') return ignore(s, 'not long-press mode');
                if (c.disabled) return reject(s, 'disabled');
                if (c.open) return ignore(s, 'already open');
                const held = e.pointerType === 'mouse';
                return accept(held ? 'held' : 'idle', { ...c, generation: c.generation + 1 }, { type: 'focusTrigger' }, { type: 'open', focus: 'first', source: 'longpress' }, ...(held ? [{ type: 'held', pointerId: e.pointerId } as XEffect] : []));
            },
            KEY: (s, e) => {
                const c = s.context;
                if (c.disabled) return reject(s, 'disabled');
                if (c.open || c.trigger === 'contextMenu' || e.composing || e.ctrl || e.meta) return ignore(s, 'not handled');
                const open = (focus: FocusStrategy): XR =>
                    accept(s.state, c, { type: 'prevent', prevent: e.prevent }, { type: 'focusTrigger' }, { type: 'open', focus, source: 'keyboard' });
                if (e.alt && e.key === 'ArrowDown') return open('first');
                if (e.alt && e.key === 'ArrowUp') return open('last');
                if (c.trigger === 'press' && e.key === 'ArrowDown') return open('first');
                if (c.trigger === 'press' && e.key === 'ArrowUp') return open('last');
                if (c.trigger === 'longPress' && e.alt && (e.key === 'Enter' || e.key === ' ')) return open('first');
                return ignore(s, 'not handled');
            },
            CONTEXT: (s, e) => {
                const c = s.context;
                if (c.trigger !== 'contextMenu') return ignore(s, 'not context-menu mode');
                if (c.disabled) return reject(s, 'disabled');
                const effects: XEffect[] = [{ type: 'prevent', prevent: e.prevent }];
                if (c.open) effects.push({ type: 'reposition', point: e.point });
                else effects.push({ type: 'open', focus: null, source: 'context', point: e.point });
                return accept(s.state, c, ...effects);
            },
            POINTER_DOWN: (s, e) =>
                s.context.trigger === 'contextMenu' && s.context.open && !e.contextGesture && !s.context.disabled
                    ? accept(s.state, s.context, { type: 'close', reason: 'trigger' })
                    : ignore(s, 'not a closing press'),
        },
        held: {
            PRESS_END: (s) => accept('releasing', s.context, { type: 'settle', generation: s.context.generation }),
        },
        consumed: {
            PRESS_END: (s) => accept('idle', s.context),
        },
        releasing: {
            SETTLE: (s, e) => (e.generation === s.context.generation ? accept('idle', s.context, { type: 'held', pointerId: null }) : ignore(s, 'stale generation')),
        },
        stopped: {},
    },
});

// =========================================================================== H

export type HState = 'idle' | 'arming' | 'watching' | 'transit' | 'stopped';
export interface Rect4 {
    readonly top: number;
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
}
export interface HContext {
    readonly generation: number;
    readonly target: { readonly levelId: string; readonly key: string } | null;
    readonly watched: string | null;
    readonly rect: Rect4 | null;
    readonly side: 'left' | 'right';
    readonly counter: number;
    readonly previous: { readonly x: number; readonly y: number } | null;
    readonly last: number;
}
export type HEvent =
    | { type: 'HOVER_ENTER'; levelId: string; key: string; delay: number }
    | { type: 'HOVER_LEAVE'; key: string }
    | { type: 'TIMER'; generation: number }
    | { type: 'OPENED'; levelId: string }
    | { type: 'CLOSED'; levelId: string }
    | { type: 'GEOMETRY'; rect: Rect4; side: 'left' | 'right' }
    | { type: 'MOVE'; x: number; y: number; now: number; pointerType: string; insideParent: boolean }
    | { type: 'QUIET'; generation: number }
    | { type: 'RECHECK'; generation: number; x: number; y: number }
    | { type: 'RESET' }
    | { type: 'DESTROY' };
export type HEffect =
    | { type: 'timer'; generation: number; delay: number }
    | { type: 'cancel' }
    | { type: 'quiet'; generation: number }
    | { type: 'recheck'; generation: number; x: number; y: number }
    | { type: 'open'; key: string; generation: number }
    | { type: 'transit'; on: boolean }
    | { type: 'watch'; levelId: string }
    | { type: 'unwatch' };

type HS = Snapshot<HState, HContext>;
const H0: HContext = { generation: 0, target: null, watched: null, rect: null, side: 'right', counter: TRANSIT.allowedInvalidMovements, previous: null, last: 0 };
export const initialH = H0;

function hMove(s: HS, e: Extract<HEvent, { type: 'MOVE' }>): Step<HState, HContext, HEffect> {
    const c = s.context;
    if (e.pointerType === 'touch') return ignore(s, 'touch');
    if (e.now - c.last < TRANSIT.throttleMs && c.previous) return ignore(s, 'throttled');
    if (!e.insideParent) {
        return accept('watching', { ...c, counter: TRANSIT.allowedInvalidMovements, previous: null }, { type: 'cancel' }, { type: 'transit', on: false });
    }
    if (!c.previous || !c.rect) return accept(s.state, { ...c, previous: { x: e.x, y: e.y }, last: e.now });
    const toward = towardsSubmenu(c.previous, { x: e.x, y: e.y }, c.rect, c.side);
    const counter = toward ? Math.min(c.counter + 1, TRANSIT.allowedInvalidMovements) : Math.max(c.counter - 1, 0);
    const transit = counter >= TRANSIT.allowedInvalidMovements;
    const generation = c.generation + 1;
    const effects: HEffect[] = [{ type: 'cancel' }];
    if (toward) effects.push({ type: 'quiet', generation });
    if (transit !== (s.state === 'transit')) effects.push({ type: 'transit', on: transit });
    return accept(transit ? 'transit' : 'watching', { ...c, counter, generation, previous: { x: e.x, y: e.y }, last: e.now }, ...effects);
}

export const hoverMachine = defineMachine<HState, HContext, HEvent, HEffect>({
    id: 'hover',
    states: ['idle', 'arming', 'watching', 'transit', 'stopped'],
    any: {
        RESET: (s) => accept('idle', H0, { type: 'cancel' }, { type: 'unwatch' }),
        DESTROY: (s) => accept('stopped', H0, { type: 'cancel' }, { type: 'unwatch' }),
        TIMER: (s) => ignore(s, 'stale timer'),
        QUIET: (s) => ignore(s, 'stale'),
        RECHECK: (s) => ignore(s, 'stale'),
    },
    on: {
        idle: {
            HOVER_ENTER: (s, e) =>
                e.delay < 0
                    ? ignore(s, 'not a submenu trigger')
                    : accept('arming', { ...s.context, generation: s.context.generation + 1, target: { levelId: e.levelId, key: e.key } }, { type: 'timer', generation: s.context.generation + 1, delay: e.delay }),
            HOVER_LEAVE: (s) => ignore(s, 'nothing armed'),
            OPENED: (s, e) => accept('watching', { ...s.context, watched: e.levelId, counter: TRANSIT.allowedInvalidMovements, previous: null, target: null }, { type: 'watch', levelId: e.levelId }),
            CLOSED: (s) => ignore(s, 'nothing watched'),
            GEOMETRY: (s, e) => accept(s.state, { ...s.context, rect: e.rect, side: e.side }),
        },
        arming: {
            HOVER_ENTER: (s, e) =>
                e.delay < 0
                    ? accept('idle', { ...s.context, target: null }, { type: 'cancel' })
                    : s.context.target?.key === e.key
                      ? ignore(s, 'the timer for this trigger is already running')
                      : accept('arming', { ...s.context, generation: s.context.generation + 1, target: { levelId: e.levelId, key: e.key } }, { type: 'cancel' }, { type: 'timer', generation: s.context.generation + 1, delay: e.delay }),
            HOVER_LEAVE: (s, e) => (s.context.target?.key === e.key ? accept('idle', { ...s.context, target: null }, { type: 'cancel' }) : ignore(s, 'other trigger')),
            TIMER: (s, e) =>
                e.generation === s.context.generation && s.context.target
                    ? accept('idle', { ...s.context, target: null }, { type: 'open', key: s.context.target.key, generation: e.generation })
                    : ignore(s, 'stale timer'),
            OPENED: (s, e) => accept('watching', { ...s.context, watched: e.levelId, counter: TRANSIT.allowedInvalidMovements, previous: null, target: null }, { type: 'cancel' }, { type: 'watch', levelId: e.levelId }),
            CLOSED: (s) => ignore(s, 'nothing watched'),
            GEOMETRY: (s, e) => accept(s.state, { ...s.context, rect: e.rect, side: e.side }),
        },
        watching: {
            HOVER_ENTER: (s, e) =>
                e.delay < 0
                    ? ignore(s, 'not a submenu trigger')
                    : accept('arming', { ...s.context, generation: s.context.generation + 1, target: { levelId: e.levelId, key: e.key } }, { type: 'timer', generation: s.context.generation + 1, delay: e.delay }),
            HOVER_LEAVE: (s) => ignore(s, 'nothing armed'),
            MOVE: hMove,
            QUIET: (s, e) => (e.generation === s.context.generation ? accept('watching', { ...s.context, counter: TRANSIT.allowedInvalidMovements, previous: null }, { type: 'transit', on: false }, { type: 'recheck', generation: e.generation, x: s.context.previous?.x ?? 0, y: s.context.previous?.y ?? 0 }) : ignore(s, 'stale')),
            RECHECK: (s, e) => (e.generation === s.context.generation ? ignore(s, 'handled by the runner') : ignore(s, 'stale')),
            OPENED: (s, e) => accept('watching', { ...s.context, watched: e.levelId, counter: TRANSIT.allowedInvalidMovements, previous: null }, { type: 'watch', levelId: e.levelId }),
            CLOSED: (s, e) => (s.context.watched === e.levelId ? accept('idle', H0, { type: 'cancel' }, { type: 'unwatch' }, { type: 'transit', on: false }) : ignore(s, 'another level')),
            GEOMETRY: (s, e) => accept(s.state, { ...s.context, rect: e.rect, side: e.side }),
        },
        transit: {
            HOVER_ENTER: (s) => ignore(s, 'in transit'),
            HOVER_LEAVE: (s) => ignore(s, 'in transit'),
            MOVE: hMove,
            QUIET: (s, e) => (e.generation === s.context.generation ? accept('watching', { ...s.context, counter: TRANSIT.allowedInvalidMovements, previous: null }, { type: 'transit', on: false }, { type: 'recheck', generation: e.generation, x: s.context.previous?.x ?? 0, y: s.context.previous?.y ?? 0 }) : ignore(s, 'stale')),
            OPENED: (s, e) => accept('watching', { ...s.context, watched: e.levelId, counter: TRANSIT.allowedInvalidMovements, previous: null }, { type: 'watch', levelId: e.levelId }, { type: 'transit', on: false }),
            CLOSED: (s, e) => (s.context.watched === e.levelId ? accept('idle', H0, { type: 'cancel' }, { type: 'unwatch' }, { type: 'transit', on: false }) : ignore(s, 'another level')),
            GEOMETRY: (s, e) => accept(s.state, { ...s.context, rect: e.rect, side: e.side }),
        },
        stopped: {},
    },
});

// =========================================================================== S

export type SState = 'off' | 'armed' | 'requested' | 'destroyed';
export interface SContext {
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly epoch: number;
    readonly visible: boolean;
    readonly key: string | null;
    /** Items arrived while the part was loading, so the report that saw them was ignored (S-06). */
    readonly arrived?: boolean;
}
export type SEvent =
    | { type: 'PART'; key: string | null; loading: boolean; scrollOffset: number }
    | { type: 'OPTIONS'; loading?: boolean; scrollOffset?: number }
    | { type: 'KEYS'; signature?: string; changed?: boolean }
    | { type: 'LEVEL_OPEN'; open: boolean }
    | { type: 'INTERSECT'; visible: boolean; epoch: number }
    | { type: 'DESTROY' };
export type SEffect = { type: 'observe' } | { type: 'rebuild' } | { type: 'unobserve' } | { type: 'project' } | { type: 'emit' } | { type: 'announce' };

type SS = Snapshot<SState, SContext>;
type SR = Step<SState, SContext, SEffect>;

export const sentinelMachine = defineMachine<SState, SContext, SEvent, SEffect>({
    id: 'sentinel',
    states: ['off', 'armed', 'requested', 'destroyed'],
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', { ...s.context, key: null }, { type: 'unobserve' })),
        LEVEL_OPEN: (s) => accept(s.state, s.context),
        INTERSECT: (s) => ignore(s, 'stale report'),
    },
    on: {
        off: {
            PART: (s, e) => (e.key ? accept('armed', { loading: e.loading, scrollOffset: e.scrollOffset, epoch: s.context.epoch + 1, visible: false, key: e.key }, { type: 'observe' }, { type: 'project' }) : ignore(s, 'no sentinel')),
            OPTIONS: (s) => ignore(s, 'no sentinel'),
            KEYS: (s) => ignore(s, 'no sentinel'),
        },
        armed: {
            PART: (s, e) =>
                e.key
                    ? accept('armed', { ...s.context, key: e.key, epoch: s.context.epoch + 1, loading: e.loading, scrollOffset: e.scrollOffset }, { type: 'rebuild' }, { type: 'project' })
                    : accept('off', { ...s.context, key: null }, { type: 'unobserve' }, { type: 'project' }),
            INTERSECT: (s, e) => {
                if (e.epoch !== s.context.epoch) return ignore(s, 'stale report');
                if (!e.visible) return accept('armed', { ...s.context, visible: false });
                if (s.context.loading) return accept('armed', { ...s.context, visible: true });
                return accept('requested', { ...s.context, visible: true }, { type: 'emit' });
            },
            OPTIONS: sOptions,
            KEYS: (s, e) => (e.changed ? accept('armed', { ...s.context, epoch: s.context.epoch + 1, arrived: s.context.loading }, { type: 'rebuild' }) : ignore(s, 'unchanged')),
            LEVEL_OPEN: (s, e) => (e.open ? accept('armed', { ...s.context, epoch: s.context.epoch + 1 }, { type: 'rebuild' }) : accept(s.state, s.context)),
        },
        requested: {
            PART: (s, e) =>
                e.key
                    ? accept('armed', { ...s.context, key: e.key, epoch: s.context.epoch + 1, loading: e.loading, scrollOffset: e.scrollOffset }, { type: 'rebuild' }, { type: 'project' })
                    : accept('off', { ...s.context, key: null }, { type: 'unobserve' }, { type: 'project' }),
            INTERSECT: (s, e) => {
                if (e.epoch !== s.context.epoch) return ignore(s, 'stale report');
                if (e.visible) return accept('requested', { ...s.context, visible: true });
                return s.context.loading ? accept('requested', { ...s.context, visible: false }) : accept('armed', { ...s.context, visible: false });
            },
            OPTIONS: sOptions,
            KEYS: (s, e) => (e.changed ? accept('armed', { ...s.context, epoch: s.context.epoch + 1, arrived: s.context.loading }, { type: 'rebuild' }) : ignore(s, 'unchanged')),
            LEVEL_OPEN: (s, e) => (e.open ? accept('armed', { ...s.context, epoch: s.context.epoch + 1 }, { type: 'rebuild' }) : accept(s.state, s.context)),
        },
        destroyed: { OPTIONS: (s) => ignore(s, 'destroyed'), KEYS: (s) => ignore(s, 'destroyed'), PART: (s) => ignore(s, 'destroyed') },
    },
});

function sOptions(s: SS, e: Extract<SEvent, { type: 'OPTIONS' }>): SR {
    const c = s.context;
    const loading = e.loading ?? c.loading;
    const scrollOffset = e.scrollOffset ?? c.scrollOffset;
    const effects: SEffect[] = [{ type: 'project' }];
    let state: SState = s.state;
    if (loading && !c.loading) effects.push({ type: 'announce' });
    if (!loading && c.loading) state = 'armed';
    let epoch = c.epoch;
    let arrived = loading ? c.arrived : false;
    if (scrollOffset !== c.scrollOffset) {
        epoch += 1;
        effects.push({ type: 'rebuild' });
    } else if (!loading && c.loading && c.arrived) {
        // Items arrived during the load and the observer's fresh report was ignored while loading (S-06):
        // observe again so a sentinel that is still visible can ask once more (refines S-12; keys unchanged does not).
        epoch += 1;
        effects.push({ type: 'rebuild' });
        arrived = false;
    }
    return accept(state, { ...c, loading, scrollOffset, epoch, arrived }, ...effects);
}

export { isSelectedKey, applySelection, selectionDetail };
