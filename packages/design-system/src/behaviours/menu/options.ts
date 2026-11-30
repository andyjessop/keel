/**
 * Menu options: the public types, the validation of a complete options
 * snapshot and the pure derivations from it (selection channels, the
 * close-on-select cascade, popover options per level). Nothing here touches
 * the DOM. Contract: docs/implementation/contracts/menu.md.
 */
import type { Controller, Visibility } from '../../internal/controller';
import {
    type Selection,
    selectionEquals,
    toSelection,
} from '../../internal/collection';
import { type Placement, PLACEMENTS, type Side, type Align } from '../../internal/overlay';
import type { PopoverOpenRequest, RestoreFocus } from '../popover';

export type TriggerMode = 'press' | 'longPress' | 'contextMenu';
export const TRIGGER_MODES = ['press', 'longPress', 'contextMenu'] as const;
export type SelectionMode = 'none' | 'single' | 'multiple';
export const SELECTION_MODES = ['none', 'single', 'multiple'] as const;
export const ESCAPE_BEHAVIOURS = ['clearSelection', 'none'] as const;
export type FocusStrategy = 'first' | 'last' | null;

export type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
export type ActionReason = SelectionReason;

export interface SelectionRequest {
    readonly value: 'all' | string[];
    readonly reason: SelectionReason;
    readonly key: string;
    /** `null` for the root channel, otherwise the section or submenu trigger key. */
    readonly channel: string | null;
    readonly element: HTMLElement;
    readonly originalEvent?: Event;
}
export interface SelectionChange {
    readonly value: 'all' | string[];
    readonly reason: SelectionReason;
    readonly key: string;
    readonly channel: string | null;
    readonly element: HTMLElement;
}
export interface ActionDetail {
    readonly key: string;
    readonly reason: ActionReason;
    readonly element: HTMLElement;
    readonly href: string | null;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
    readonly originalEvent?: Event;
}
export interface OpenChange {
    readonly open: boolean;
    /** 0 for the root, 1 and more for nested submenus. */
    readonly level: number;
    /** The submenu trigger key, `null` for the root. */
    readonly key: string | null;
}
export interface LoadMoreDetail {
    readonly reason: 'sentinel';
    readonly key: string;
    readonly element?: HTMLElement;
}

export interface ChannelOptions {
    selectionMode?: SelectionMode;
    selectedKeys?: Iterable<string | number> | 'all';
    defaultSelectedKeys?: Iterable<string | number> | 'all';
    disallowEmptySelection?: boolean;
    shouldCloseOnSelect?: boolean;
}

export interface MenuMessages {
    loadingMore: string;
    noResults: string;
    longPress: string;
}

export interface MenuOptions {
    trigger?: TriggerMode;
    disabled?: boolean;
    defaultOpen?: boolean;
    open?: boolean;
    side?: Side;
    align?: Align;
    placement?: Placement;
    offset?: number;
    crossOffset?: number;
    containerPadding?: number;
    maxHeight?: number;
    shouldFlip?: boolean;
    boundaryElement?: Element | null;
    shouldUpdatePosition?: boolean;
    skipAnimation?: boolean;
    restoreFocus?: RestoreFocus;
    selectionMode?: SelectionMode;
    selectedKeys?: Iterable<string | number> | 'all';
    defaultSelectedKeys?: Iterable<string | number> | 'all';
    disallowEmptySelection?: boolean;
    channels?: Readonly<Record<string, ChannelOptions>>;
    disabledKeys?: Iterable<string | number>;
    shouldCloseOnSelect?: boolean;
    shouldFocusWrap?: boolean;
    escapeKeyBehavior?: 'clearSelection' | 'none';
    submenuDelay?: number;
    loading?: boolean | Iterable<string>;
    scrollOffset?: number;
    messages?: Partial<MenuMessages>;
    onOpenRequest?: (request: PopoverOpenRequest) => boolean | undefined | void;
    onOpenChange?: (open: boolean) => void;
    /** Every level's open change, with the level and the element that carries it (the element adapter uses it). */
    onLevelOpenChange?: (change: OpenChange & { readonly element: HTMLElement }) => void;
    onValueRequest?: (request: SelectionRequest) => boolean | undefined | void;
    onValueChange?: (change: SelectionChange) => void;
    onAction?: (detail: ActionDetail) => void;
    onLoadMore?: (detail: LoadMoreDetail) => void;
}

export interface MenuHandle extends Controller<MenuOptions>, Visibility {
    open(focus?: FocusStrategy): void;
    readonly isOpen: boolean;
    readonly openSubmenus: readonly string[];
    readonly focusedKey: string | null;
    selectedKeys(channel?: string): 'all' | ReadonlySet<string>;
    /** Committed selection of every uncontrolled channel, for reconnect (the element's `preserve`). */
    uncontrolled(): Record<string, 'all' | string[]>;
}

/** The normalised, validated snapshot the machines work with. */
export interface NormalChannel {
    readonly selectionMode: SelectionMode | undefined;
    readonly selectedKeys: Selection | undefined;
    readonly defaultSelectedKeys: Selection;
    readonly disallowEmptySelection: boolean | undefined;
    readonly shouldCloseOnSelect: boolean | undefined;
}
export interface NormalOptions {
    readonly raw: MenuOptions;
    readonly trigger: TriggerMode;
    readonly disabled: boolean;
    readonly defaultOpen: boolean;
    readonly open: boolean | undefined;
    readonly root: NormalChannel;
    readonly channels: Readonly<Record<string, NormalChannel>>;
    readonly disabledKeys: ReadonlySet<string>;
    readonly shouldCloseOnSelect: boolean | undefined;
    readonly shouldFocusWrap: boolean;
    readonly submenuDelay: number;
    readonly loading: boolean | ReadonlySet<string>;
    readonly scrollOffset: number;
    readonly messages: Partial<MenuMessages>;
}

const SIDES = ['top', 'bottom', 'left', 'right'] as const;
const ALIGNS = ['start', 'center', 'end'] as const;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function keyList(value: unknown, name: string, allowAll: boolean): Selection {
    if (value === 'all' && allowAll) return 'all';
    if (value === null || typeof value === 'string' || typeof value !== 'object' || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`${name} must be ${allowAll ? "'all' or " : ''}an iterable of keys`);
    const keys = new Set<string>();
    for (const key of value as Iterable<unknown>) {
        if (typeof key !== 'string' && typeof key !== 'number') throw new TypeError(`${name} may contain only strings and numbers`);
        keys.add(String(key));
    }
    return keys;
}

function oneOf(name: string, value: unknown, list: readonly string[]): void {
    if (value !== undefined && !(typeof value === 'string' && list.includes(value))) throw new TypeError(`Invalid ${name} ${JSON.stringify(value)}`);
}
function bool(name: string, value: unknown): void {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`);
}
function fn(name: string, value: unknown): void {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`${name} must be a function`);
}
function num(name: string, value: unknown, ok: (n: number) => boolean, rule: string): void {
    if (value !== undefined && !(finite(value) && ok(value))) throw new TypeError(`${name} must be ${rule}`);
}

function normaliseChannel(name: string, o: ChannelOptions): NormalChannel {
    if (o === null || typeof o !== 'object') throw new TypeError(`${name} must be an object`);
    oneOf(`${name}.selectionMode`, o.selectionMode, SELECTION_MODES);
    bool(`${name}.disallowEmptySelection`, o.disallowEmptySelection);
    bool(`${name}.shouldCloseOnSelect`, o.shouldCloseOnSelect);
    return {
        selectionMode: o.selectionMode,
        selectedKeys: o.selectedKeys === undefined ? undefined : keyList(o.selectedKeys, `${name}.selectedKeys`, true),
        defaultSelectedKeys: o.defaultSelectedKeys === undefined ? new Set<string>() : keyList(o.defaultSelectedKeys, `${name}.defaultSelectedKeys`, true),
        disallowEmptySelection: o.disallowEmptySelection,
        shouldCloseOnSelect: o.shouldCloseOnSelect,
    };
}

/** Validate and normalise a complete snapshot. Throws `TypeError` naming the first problem. */
export function normaliseOptions(o: MenuOptions): NormalOptions {
    if (o === null || typeof o !== 'object') throw new TypeError('Menu options must be an object');
    oneOf('trigger', o.trigger, TRIGGER_MODES);
    oneOf('selectionMode', o.selectionMode, SELECTION_MODES);
    oneOf('escapeKeyBehavior', o.escapeKeyBehavior, ESCAPE_BEHAVIOURS);
    oneOf('side', o.side, SIDES);
    oneOf('align', o.align, ALIGNS);
    oneOf('placement', o.placement, PLACEMENTS);
    for (const name of ['disabled', 'defaultOpen', 'open', 'shouldFlip', 'shouldUpdatePosition', 'skipAnimation', 'disallowEmptySelection', 'shouldCloseOnSelect', 'shouldFocusWrap'] as const)
        bool(name, o[name]);
    for (const name of ['onOpenRequest', 'onOpenChange', 'onLevelOpenChange', 'onValueRequest', 'onValueChange', 'onAction', 'onLoadMore'] as const) fn(name, o[name]);
    num('submenuDelay', o.submenuDelay, (n) => n >= 0, 'a finite number of at least 0');
    num('scrollOffset', o.scrollOffset, (n) => n >= 0, 'a finite number of at least 0');
    num('offset', o.offset, () => true, 'a finite number');
    num('crossOffset', o.crossOffset, () => true, 'a finite number');
    num('containerPadding', o.containerPadding, (n) => n >= 0, 'a finite number of at least 0');
    num('maxHeight', o.maxHeight, (n) => n > 0, 'a finite number above 0');
    if (o.boundaryElement !== undefined && o.boundaryElement !== null && !(o.boundaryElement instanceof Element)) throw new TypeError('boundaryElement must be an element or null');
    const restore = o.restoreFocus;
    if (restore !== undefined && typeof restore !== 'boolean' && typeof restore !== 'function' && !(restore instanceof HTMLElement))
        throw new TypeError('restoreFocus must be a boolean, an element or a function');
    if (o.messages !== undefined && (o.messages === null || typeof o.messages !== 'object')) throw new TypeError('messages must be an object');
    const channels: Record<string, NormalChannel> = {};
    if (o.channels !== undefined) {
        if (o.channels === null || typeof o.channels !== 'object') throw new TypeError('channels must be an object');
        for (const [key, value] of Object.entries(o.channels)) channels[key] = normaliseChannel(`channels.${key}`, value);
    }
    let loading: boolean | ReadonlySet<string> = false;
    if (o.loading !== undefined) {
        if (typeof o.loading === 'boolean') loading = o.loading;
        else if (o.loading !== null && typeof o.loading === 'object' && typeof (o.loading as Iterable<unknown>)[Symbol.iterator] === 'function') {
            const keys = new Set<string>();
            for (const key of o.loading) {
                if (typeof key !== 'string') throw new TypeError('loading may contain only strings');
                keys.add(key);
            }
            loading = keys;
        } else throw new TypeError('loading must be a boolean or an iterable of load-more keys');
    }
    return {
        raw: o,
        trigger: o.trigger ?? 'press',
        disabled: o.disabled === true,
        defaultOpen: o.defaultOpen === true,
        open: o.open,
        root: normaliseChannel('root', {
            selectionMode: o.selectionMode,
            selectedKeys: o.selectedKeys,
            defaultSelectedKeys: o.defaultSelectedKeys,
            disallowEmptySelection: o.disallowEmptySelection,
        }),
        channels,
        disabledKeys: o.disabledKeys === undefined ? new Set() : (keyList(o.disabledKeys, 'disabledKeys', false) as Set<string>),
        shouldCloseOnSelect: o.shouldCloseOnSelect,
        shouldFocusWrap: o.shouldFocusWrap !== false,
        submenuDelay: o.submenuDelay ?? 200,
        loading,
        scrollOffset: o.scrollOffset ?? 1,
        messages: o.messages ?? {},
    };
}

/** The channel options of `id`: the root channel for the empty id. */
export function channelOf(options: NormalOptions, id: string): NormalChannel | undefined {
    return id === '' ? options.root : options.channels[id];
}

/** Whether a load-more key is loading under the `loading` option. */
export function isLoading(options: NormalOptions, key: string): boolean {
    return options.loading === true || (options.loading !== false && options.loading.has(key));
}

/** Control mode of every channel mentioned by `options` (`selectedKeys` defined means controlled). */
export function controlModes(options: NormalOptions): Record<string, boolean> {
    const modes: Record<string, boolean> = { '': options.root.selectedKeys !== undefined };
    for (const [key, channel] of Object.entries(options.channels)) modes[key] = channel.selectedKeys !== undefined;
    return modes;
}

/**
 * A snapshot that changes the control mode of a known channel, of `open`, or
 * omits a controlled channel, is refused. Returns a description or null.
 */
export function modeConflict(
    previous: { open: boolean; channels: Readonly<Record<string, boolean>> },
    next: NormalOptions,
): string | null {
    if ((next.open !== undefined) !== previous.open) return 'control mode of open cannot change during an attachment';
    const modes = controlModes(next);
    for (const [key, controlled] of Object.entries(previous.channels)) {
        if (key === '') {
            if (modes[''] !== controlled) return 'control mode of the root selection cannot change during an attachment';
        } else if (key in modes ? modes[key] !== controlled : controlled) {
            return `control mode of channel ${key} cannot change during an attachment`;
        }
    }
    return null;
}

/**
 * The close-on-select default of the source: a keyboard Enter closes; a
 * keyboard Space closes only a channel without selection or a link; a pointer,
 * touch, pen or virtual activation closes unless the channel is `multiple`
 * or the item is a link (which always closes).
 */
export function closeOnSelectDefault(reason: ActionReason, key: string | null, mode: SelectionMode, link: boolean): boolean {
    if (link) return true;
    if (reason === 'keyboard') return key === 'Enter' || mode === 'none';
    return mode !== 'multiple';
}

/** The cascade: item, then channel, then menu, then the default. */
export function shouldClose(levels: { item: boolean | undefined; channel: boolean | undefined; menu: boolean | undefined }, fallback: boolean): boolean {
    return levels.item ?? levels.channel ?? levels.menu ?? fallback;
}

export { selectionEquals, toSelection };
export type { PopoverOpenRequest };
