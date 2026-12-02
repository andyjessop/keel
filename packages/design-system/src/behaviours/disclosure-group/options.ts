/**
 * DisclosureGroup options: public types and validation of a complete options
 * snapshot, plus the pure key-set helpers shared by the machine and the
 * controller. Nothing here touches the DOM.
 */
import type { Controller } from '../../internal/controller';
import type { DisclosureOptions, ExpandedReason } from '../disclosure';

/** Item reasons plus `normalize`: the group trimmed a multi-key set in single mode (contract A-4). */
export type GroupReason = ExpandedReason | 'normalize';

export interface GroupExpandedRequest {
    /** The complete set that would result: mounted keys in document order, then unmounted keys. */
    readonly value: string[];
    /** The key of the item whose request caused it, or null for a command or normalisation. */
    readonly key: string | null;
    readonly reason: GroupReason;
    readonly originalEvent?: Event;
}

export interface GroupExpandedChange {
    readonly value: string[];
    readonly key: string | null;
    readonly reason: GroupReason;
}

export interface DisclosureGroupOptions {
    /** Host-controlled expanded keys. Defined at first attachment selects controlled mode. Never an attribute. */
    expandedKeys?: Iterable<string>;
    /** Initial expanded keys when uncontrolled. */
    defaultExpandedKeys?: Iterable<string>;
    /** Whether several children may be expanded at once. Default false. */
    allowsMultipleExpanded?: boolean;
    /** Blocks user, command and platform-initiated changes of every child. Default false. */
    disabled?: boolean;
    /** Request to change the key set. Return `false` to cancel (uncontrolled mode only). */
    onExpandedRequest?: (request: GroupExpandedRequest) => boolean | undefined | void;
    /** Notification after an accepted uncontrolled change. Delivered in the next task. */
    onExpandedChange?: (change: GroupExpandedChange) => void;
}

/** The structural type of an item: a `ui-disclosure` element. The behaviour never imports the element. */
export type DisclosureItemLike = HTMLElement & { options?: DisclosureOptions; readonly expanded?: boolean };

export interface DisclosureGroupHandle extends Controller<DisclosureGroupOptions> {
    toggleKey: (key: string) => void;
    setExpandedKeys: (keys: Iterable<string>) => void;
    /** The committed expanded keys, a fresh copy on each read. Empty once destroyed. */
    readonly expandedKeys: ReadonlySet<string>;
}

/** A validated snapshot with the key iterables copied into arrays (an iterator can only be read once). */
export interface ParsedOptions {
    readonly allowsMultipleExpanded: boolean;
    readonly disabled: boolean;
    readonly expandedKeys: readonly string[] | undefined;
    readonly defaultExpandedKeys: readonly string[];
    readonly onExpandedRequest: GroupOptionsCallbacks['onExpandedRequest'];
    readonly onExpandedChange: GroupOptionsCallbacks['onExpandedChange'];
}
interface GroupOptionsCallbacks {
    onExpandedRequest?: DisclosureGroupOptions['onExpandedRequest'];
    onExpandedChange?: DisclosureGroupOptions['onExpandedChange'];
}

/** Copy an iterable of keys. Throws TypeError naming `name` for a string, a non-iterable or a non-string or empty key. */
export function parseKeys(name: string, value: unknown): string[] {
    if (typeof value === 'string' || value === null || value === undefined || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`${name} must be an iterable of keys`);
    const keys: string[] = [];
    for (const key of value as Iterable<unknown>) {
        if (typeof key !== 'string' || key === '') throw new TypeError(`${name} must contain only non-empty strings`);
        if (!keys.includes(key)) keys.push(key);
    }
    return keys;
}

export function parseKey(name: string, value: unknown): string {
    if (typeof value !== 'string' || value === '') throw new TypeError(`${name} must be a non-empty string`);
    return value;
}

function flag(name: string, value: unknown): void {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`);
}
function callback(name: string, value: unknown): void {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`${name} must be a function`);
}

/** Validate and normalise a complete snapshot. Throws TypeError for the first problem. */
export function parseOptions(options: DisclosureGroupOptions | undefined): ParsedOptions {
    const o = (options ?? {}) as Record<string, unknown>;
    flag('allowsMultipleExpanded', o['allowsMultipleExpanded']);
    flag('disabled', o['disabled']);
    callback('onExpandedRequest', o['onExpandedRequest']);
    callback('onExpandedChange', o['onExpandedChange']);
    const expandedKeys = o['expandedKeys'] === undefined ? undefined : parseKeys('expandedKeys', o['expandedKeys']);
    const defaultExpandedKeys = o['defaultExpandedKeys'] === undefined ? [] : parseKeys('defaultExpandedKeys', o['defaultExpandedKeys']);
    return {
        allowsMultipleExpanded: o['allowsMultipleExpanded'] === true,
        disabled: o['disabled'] === true,
        expandedKeys,
        defaultExpandedKeys,
        onExpandedRequest: o['onExpandedRequest'] as GroupOptionsCallbacks['onExpandedRequest'],
        onExpandedChange: o['onExpandedChange'] as GroupOptionsCallbacks['onExpandedChange'],
    };
}

export interface ItemInfo {
    readonly key: string;
    /** The item's own disabled state (attribute or host option), not the group's. */
    readonly disabled: boolean;
}

/** Mounted keys of the set in document order, then keys with no mounted item in set order. */
export function orderedKeys(keys: readonly string[], items: readonly ItemInfo[]): string[] {
    const mounted = new Set(items.map((item) => item.key));
    return [...items.map((item) => item.key).filter((key) => keys.includes(key)), ...keys.filter((key) => !mounted.has(key))];
}

/** Single mode keeps the first key in document order (mounted before unmounted). */
export function trimSingle(keys: readonly string[], items: readonly ItemInfo[]): string[] {
    return orderedKeys(keys, items).slice(0, 1);
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((key) => b.includes(key));
}

/** The set after an item asks for `key` to become `value`. */
export function nextSet(current: readonly string[], key: string, value: boolean, multiple: boolean): string[] {
    if (value) return multiple ? (current.includes(key) ? [...current] : [...current, key]) : [key];
    return current.filter((candidate) => candidate !== key);
}
