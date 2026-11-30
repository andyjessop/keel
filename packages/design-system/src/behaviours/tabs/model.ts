/**
 * Pure functions for Tabs: option validation, the resolution of which tab is
 * selected (contract 5.2), the lazy-panel descriptor (3.5) and the tabbable
 * test for panels (6.7). Nothing here reads or writes the DOM except
 * `hasTabbable`, which only reads a subtree it is given.
 */
import { CollectionError } from '../../internal/collection';
import type { TabKey, TabsOptions, TabsView } from './types';

export class TabsStructureError extends CollectionError {
    override name = 'TabsStructureError';
}

export interface Norm {
    /** `undefined` selects uncontrolled mode. `null` is a controlled empty value. */
    readonly value: string | null | undefined;
    readonly defaultValue: string | null;
    readonly activation: 'manual' | 'automatic';
    readonly orientation: 'horizontal' | 'vertical';
    readonly disabled: boolean;
    readonly disabledKeys: ReadonlySet<string>;
    readonly wrap: boolean;
    readonly panelMount: 'retained' | 'selected';
    readonly forceMount: ReadonlySet<string>;
}

const ACTIVATIONS = ['manual', 'automatic'];
const ORIENTATIONS = ['horizontal', 'vertical'];
const MOUNTS = ['retained', 'selected'];

function key(value: unknown, what: string): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    throw new TypeError(`${what} must be a string or a number`);
}

function scalar(value: unknown, what: string): string | null | undefined {
    if (value === undefined || value === null) return value;
    return key(value, what);
}

function keys(value: unknown, what: string): ReadonlySet<string> {
    if (value === undefined) return new Set();
    if (value === null || typeof value === 'string' || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`${what} must be an iterable of keys`);
    const set = new Set<string>();
    for (const item of value as Iterable<unknown>) set.add(key(item, what));
    return set;
}

function choice<T extends string>(value: unknown, allowed: readonly string[], fallback: T, what: string): T {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !allowed.includes(value)) throw new TypeError(`${what} must be one of ${allowed.join(', ')}`);
    return value as T;
}

function flag(value: unknown, fallback: boolean, what: string): boolean {
    if (value === undefined) return fallback;
    if (typeof value !== 'boolean') throw new TypeError(`${what} must be a boolean`);
    return value;
}

/** Validate and normalise a complete options snapshot. Throws `TypeError` and changes nothing. */
export function normalise(options: TabsOptions): Norm {
    if (options === null || typeof options !== 'object') throw new TypeError('Tabs options must be an object');
    for (const name of ['onValueChange', 'onValueCommit', 'onAction', 'onViewChange'] as const) {
        const callback = options[name];
        if (callback !== undefined && typeof callback !== 'function') throw new TypeError(`${name} must be a function`);
    }
    const value = scalar(options.value, 'value');
    const defaultValue = scalar(options.defaultValue, 'defaultValue');
    return {
        value,
        defaultValue: defaultValue ?? null,
        activation: choice(options.activation, ACTIVATIONS, 'manual', 'activation'),
        orientation: choice(options.orientation, ORIENTATIONS, 'horizontal', 'orientation'),
        disabled: flag(options.disabled, false, 'disabled'),
        disabledKeys: keys(options.disabledKeys, 'disabledKeys'),
        wrap: flag(options.shouldFocusWrap, true, 'shouldFocusWrap'),
        panelMount: choice(options.panelMount, MOUNTS, 'retained', 'panelMount'),
        forceMount: keys(options.forceMountKeys, 'forceMountKeys'),
    };
}

export type { TabKey };

export interface TabEntry {
    readonly key: string;
    readonly element: HTMLElement;
    /** Typeahead label: `data-ui-text` or normalised text content. */
    readonly text: string;
    /** Normalised visible text, for the legacy `data-label`. */
    readonly label: string;
    readonly hostDisabled: boolean;
    readonly link: boolean;
}

export interface Collection {
    readonly tabs: readonly TabEntry[];
    readonly panels: ReadonlyMap<string, HTMLElement>;
}

export const EMPTY_COLLECTION: Collection = { tabs: [], panels: new Map() };

export function isDisabled(norm: Norm, entry: TabEntry): boolean {
    return norm.disabled || entry.hostDisabled || norm.disabledKeys.has(entry.key);
}

/** The first eligible tab's key; if every tab is disabled the first tab's key; null without tabs. */
export function fallbackKey(tabs: readonly TabEntry[], disabled: (entry: TabEntry) => boolean): string | null {
    const first = tabs.find((entry) => !disabled(entry));
    return first?.key ?? tabs[0]?.key ?? null;
}

/**
 * The selected key (contract 5.2). Controlled: the committed key if a tab has
 * it. Uncontrolled: the committed key if a tab has it, else the fallback; null
 * without tabs.
 */
export function resolveSelection(
    controlled: boolean,
    committed: string | null,
    tabs: readonly TabEntry[],
    disabled: (entry: TabEntry) => boolean,
): string | null {
    const present = committed !== null && tabs.some((entry) => entry.key === committed);
    if (controlled) return present ? committed : null;
    if (!tabs.length) return null;
    return present ? committed : fallbackKey(tabs, disabled);
}

/** The descriptor of 3.5 for the given selection and exiting keys. */
export function describeView(
    tabs: readonly TabEntry[],
    selected: string | null,
    exiting: ReadonlySet<string>,
    forceMount: ReadonlySet<string>,
): TabsView {
    return {
        selectedKey: selected,
        panels: tabs.map(({ key: k }) => {
            const phase = k === selected ? 'selected' : exiting.has(k) ? 'exiting' : 'inactive';
            return { key: k, mount: phase !== 'inactive' || forceMount.has(k), phase };
        }),
    };
}

const TABBABLE =
    'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]';

/**
 * True when `panel` has a descendant that is a sequential-focus stop. Reads no
 * layout: an element hidden only by CSS counts. Not `:disabled`, no negative
 * `tabindex`, no `[hidden]` or `[inert]` ancestor inside the panel.
 */
export function hasTabbable(panel: Element): boolean {
    for (const el of panel.querySelectorAll<HTMLElement>(TABBABLE)) {
        if (el.matches(':disabled')) continue;
        const tabindex = el.getAttribute('tabindex');
        if (tabindex !== null && Number.parseInt(tabindex, 10) < 0) continue;
        let blocked = false;
        for (let node: Element | null = el; node && node !== panel; node = node.parentElement) {
            if (node.hasAttribute('hidden') || node.hasAttribute('inert')) {
                blocked = true;
                break;
            }
        }
        if (!blocked) return true;
    }
    return false;
}

/** The normalised visible text of an element. */
export function visibleText(el: Element): string {
    return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}
