/**
 * Pure model of the GridList: option validation, the collection snapshot, the
 * editable-child key ownership of contract 6.6 and the child ring of 6.5.
 * The row policy, press interpretation, selection algebra, focus recovery and
 * drop logic are shared (`internal/collection-model.ts`). Nothing here touches
 * the DOM except the functions that read an element they are handed.
 */
import { CollectionError, type Selection } from '../../internal/collection';
import { boundaryOf, isInstanceRoot } from '../../internal/controller';
import { gridStringsFor } from '../../internal/grid-strings';
import type { DropRoute } from '../../internal/dnd';
import { tabbables } from '../../internal/overlay';
import type {
    DisabledBehavior,
    GridListCollectionSource,
    GridListDragAndDrop,
    GridListMessages,
    GridListOptions,
    KeyboardNavigationBehavior,
    SelectionBehavior,
    SelectionMode,
} from './types';

export class GridListStructureError extends CollectionError {
    override name = 'GridListStructureError';
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface Norm {
    readonly selectionMode: SelectionMode;
    /** Defined means controlled. */
    readonly selectedKeys: Selection | undefined;
    readonly defaultSelectedKeys: Selection;
    readonly disallowEmptySelection: boolean;
    readonly selectionBehavior: SelectionBehavior;
    readonly disabledKeys: ReadonlySet<string>;
    readonly disabledBehavior: DisabledBehavior;
    readonly layout: 'stack' | 'grid';
    readonly orientation: 'vertical' | 'horizontal';
    readonly keyboardNavigationBehavior: KeyboardNavigationBehavior;
    readonly disallowTypeAhead: boolean;
    readonly escapeKeyBehavior: 'clearSelection' | 'none';
    readonly shouldSelectOnPressUp: boolean;
    readonly autoFocus: false | true | 'first' | 'last';
    readonly actions: boolean;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly dragAndDrop: GridListDragAndDrop | undefined;
    /** Fixed: the source never passes another link behaviour to `GridList`. */
    readonly linkBehavior: 'action';
    /** Virtual focus is not adopted (contract SD-2). */
    readonly virtualFocus: undefined;
    readonly source: GridListCollectionSource | undefined;
    readonly messages: Partial<GridListMessages>;
    /** The caller's options, for the notification callbacks. */
    readonly raw: GridListOptions;
}

export const DEFAULT_ENGLISH = { loadingMore: 'Loading more.', noResults: 'No results.' } as const;

const ROUTES: readonly DropRoute[] = ['drop', 'reorder', 'move', 'insert', 'itemDrop', 'rootDrop'];

function oneOf<T extends string>(name: string, value: unknown, allowed: readonly T[], fallback: T): T {
    if (value === undefined) return fallback;
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
    throw new TypeError(`GridList option ${name} must be one of ${allowed.join(', ')}`);
}

function bool(name: string, value: unknown, fallback = false): boolean {
    if (value === undefined) return fallback;
    if (typeof value === 'boolean') return value;
    throw new TypeError(`GridList option ${name} must be a boolean`);
}

function key(value: unknown, name: string): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    throw new TypeError(`GridList option ${name} contains a value that is neither a string nor a number`);
}

export function toKeySet(value: unknown, name: string, allowAll: boolean): Selection {
    if (value === 'all') {
        if (allowAll) return 'all';
        throw new TypeError(`GridList option ${name} does not accept 'all'`);
    }
    if (value === null || value === undefined || typeof value === 'string' || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`GridList option ${name} must be an iterable of keys${allowAll ? " or 'all'" : ''}`);
    const out = new Set<string>();
    for (const item of value as Iterable<unknown>) out.add(key(item, name));
    return out;
}

/** Validate and normalise a complete option snapshot. Throws `TypeError`. */
export function normaliseOptions(raw: GridListOptions): Norm {
    if (raw === null || typeof raw !== 'object') throw new TypeError('GridList options must be an object');
    const scrollOffset = raw.scrollOffset === undefined ? 1 : raw.scrollOffset;
    if (typeof scrollOffset !== 'number' || !Number.isFinite(scrollOffset) || scrollOffset < 0)
        throw new TypeError('GridList option scrollOffset must be a finite number >= 0');
    const autoRaw = raw.autoFocus;
    let autoFocus: Norm['autoFocus'] = false;
    if (autoRaw === true || autoRaw === 'true') autoFocus = true;
    else if (autoRaw === 'first' || autoRaw === 'last') autoFocus = autoRaw;
    else if (autoRaw !== undefined && autoRaw !== false) throw new TypeError("GridList option autoFocus must be a boolean, 'first' or 'last'");
    const dnd = raw.dragAndDrop;
    if (dnd !== undefined) {
        if (dnd === null || typeof dnd !== 'object') throw new TypeError('GridList option dragAndDrop must be an object');
        for (const route of dnd.routes ?? []) if (!ROUTES.includes(route)) throw new TypeError(`GridList drag and drop route "${String(route)}" is not known`);
        oneOf('dragAndDrop.pointerDragSource', dnd.pointerDragSource, ['item', 'handle'], 'item');
    }
    return {
        selectionMode: oneOf('selectionMode', raw.selectionMode, ['none', 'single', 'multiple'], 'none'),
        selectedKeys: raw.selectedKeys === undefined ? undefined : toKeySet(raw.selectedKeys, 'selectedKeys', true),
        defaultSelectedKeys: raw.defaultSelectedKeys === undefined ? new Set<string>() : toKeySet(raw.defaultSelectedKeys, 'defaultSelectedKeys', true),
        disallowEmptySelection: bool('disallowEmptySelection', raw.disallowEmptySelection),
        selectionBehavior: oneOf('selectionBehavior', raw.selectionBehavior, ['toggle', 'replace'], 'toggle'),
        disabledKeys: raw.disabledKeys === undefined ? new Set<string>() : (toKeySet(raw.disabledKeys, 'disabledKeys', false) as Set<string>),
        disabledBehavior: oneOf('disabledBehavior', raw.disabledBehavior, ['all', 'selection'], 'all'),
        layout: oneOf('layout', raw.layout, ['stack', 'grid'], 'stack'),
        orientation: oneOf('orientation', raw.orientation, ['vertical', 'horizontal'], 'vertical'),
        keyboardNavigationBehavior: oneOf('keyboardNavigationBehavior', raw.keyboardNavigationBehavior, ['arrow', 'tab'], 'arrow'),
        disallowTypeAhead: bool('disallowTypeAhead', raw.disallowTypeAhead),
        escapeKeyBehavior: oneOf('escapeKeyBehavior', raw.escapeKeyBehavior, ['clearSelection', 'none'], 'clearSelection'),
        shouldSelectOnPressUp: bool('shouldSelectOnPressUp', raw.shouldSelectOnPressUp),
        autoFocus,
        actions: raw.actions === undefined ? typeof raw.onAction === 'function' : bool('actions', raw.actions),
        loading: bool('loading', raw.loading),
        scrollOffset,
        dragAndDrop: dnd,
        linkBehavior: 'action',
        virtualFocus: undefined,
        source: raw.source,
        messages: raw.messages ?? {},
        raw,
    };
}

/** The message `name` for `locale`: the host's override, else the locale table, else the English default. */
export function messageFor(o: Norm, name: keyof GridListMessages, locale: string): string {
    const override = o.messages[name];
    if (override !== undefined) return override;
    if (name === 'loadingMore' || name === 'noResults') return DEFAULT_ENGLISH[name];
    const table = gridStringsFor(locale);
    return name === 'selectLabel' ? table.select : table[name];
}

/** The effective keyboard strategy: grid layout forces Tab navigation (source rule, contract OB-1). */
export function effectiveNavigation(o: Norm): KeyboardNavigationBehavior {
    return o.layout === 'grid' ? 'tab' : o.keyboardNavigationBehavior;
}

// ---------------------------------------------------------------------------
// Collection snapshot
// ---------------------------------------------------------------------------

export interface Entry {
    readonly key: string;
    readonly element: HTMLElement | null;
    readonly cell: HTMLElement | null;
    readonly text: string;
    readonly hostDisabled: boolean;
    readonly section: string | null;
    readonly rendered: boolean;
    readonly isLink: boolean;
    readonly hasActionAttribute: boolean;
    readonly focusMode: 'row' | 'child';
    readonly arrowNavigation: boolean;
    readonly link: HTMLAnchorElement | null;
    readonly checkbox: HTMLInputElement | null;
    readonly handle: HTMLButtonElement | null;
    readonly label: HTMLElement | null;
    readonly description: HTMLElement | null;
}

export interface SectionInfo {
    readonly key: string;
    readonly element: HTMLElement;
    readonly header: HTMLElement | null;
}

export interface Snapshot {
    readonly entries: readonly Entry[];
    readonly byKey: ReadonlyMap<string, Entry>;
    /** Every present row in collection order, rendered or not. */
    readonly fullOrder: readonly string[];
    /** Rendered rows in collection order. */
    readonly order: readonly string[];
    readonly sections: readonly SectionInfo[];
    readonly empty: boolean;
    readonly signature: string;
}

export const EMPTY_SNAPSHOT: Snapshot = Object.freeze({
    entries: [],
    byKey: new Map(),
    fullOrder: [],
    order: [],
    sections: [],
    empty: true,
    signature: '',
});

export function makeSnapshot(entries: readonly Entry[], sections: readonly SectionInfo[]): Snapshot {
    const byKey = new Map<string, Entry>();
    for (const entry of entries) byKey.set(entry.key, entry);
    const fullOrder = entries.map((entry) => entry.key);
    const order = entries.filter((entry) => entry.rendered).map((entry) => entry.key);
    return { entries, byKey, fullOrder, order, sections, empty: order.length === 0, signature: fullOrder.join('\u0000') };
}

export function describeKeys(value: Iterable<string | number>): string[] {
    return [...value].map(String);
}

// ---------------------------------------------------------------------------
// Interactive descendants (6.6)
// ---------------------------------------------------------------------------

export const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]';

export type TargetClass = 'row' | 'content' | 'interactive' | 'nested';

/** Where `target` sits relative to `row`: the row itself, plain content, an interactive descendant, or a nested instance. */
export function classifyTarget(target: EventTarget | null, row: HTMLElement): { kind: TargetClass; control: HTMLElement | null } {
    if (!(target instanceof Element) || !row.contains(target)) return { kind: 'content', control: null };
    if (target === row) return { kind: 'row', control: null };
    let control: HTMLElement | null = null;
    for (let node: Element | null = target; node && node !== row; node = node.parentElement) {
        if (isInstanceRoot(node)) return { kind: 'nested', control: null };
        if (!control && node instanceof HTMLElement && node.matches(INTERACTIVE)) control = node;
    }
    return control ? { kind: 'interactive', control } : { kind: 'content', control: null };
}

/** Focusable descendants of `row` in document order, excluding nested instance interiors (the ring of 6.5). */
const FOCUSABLE =
    'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), summary, [tabindex]';

export function focusablesIn(row: HTMLElement): HTMLElement[] {
    return Array.from(row.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
        if (boundaryOf(el, row) !== row) return false;
        if (el.closest('[inert]') || el.closest('[hidden]')) return false;
        return el.getClientRects().length > 0 || el === el.ownerDocument.activeElement;
    });
}

export function tabbablesIn(row: HTMLElement): HTMLElement[] {
    return tabbables(row).filter((el) => boundaryOf(el, row) === row);
}

// ---------------------------------------------------------------------------
// Key ownership of editable children (6.6, proposal P-1)
// ---------------------------------------------------------------------------

export interface KeyLike {
    readonly key: string;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
}

const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password']);
const OWNS_ALL = new Set(['number', 'range', 'radio', 'date', 'time', 'datetime-local', 'month', 'week', 'color']);
const EDIT_COMBOS = new Set(['a', 'c', 'v', 'x', 'z', 'y']);
const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const NAV_KEYS = new Set(['Home', 'End', 'PageUp', 'PageDown']);

export type ControlKind = 'text' | 'textarea' | 'editable' | 'owner' | 'plain';

export function controlKind(control: HTMLElement): ControlKind {
    if (control instanceof HTMLTextAreaElement) return 'textarea';
    if (control instanceof HTMLInputElement) {
        const type = control.type;
        if (TEXT_TYPES.has(control.getAttribute('type')?.toLowerCase() ?? '') || TEXT_TYPES.has(type)) return 'text';
        if (OWNS_ALL.has(type)) return 'owner';
        return 'plain';
    }
    if (control instanceof HTMLSelectElement) return 'owner';
    if (control.isContentEditable || control.matches('[contenteditable]:not([contenteditable="false"])')) return 'editable';
    const role = control.getAttribute('role');
    if (role && ['slider', 'spinbutton', 'combobox', 'textbox', 'radio'].includes(role)) return 'owner';
    return 'plain';
}

/**
 * True when the control keeps `event`'s key (the grid must not handle it and must
 * not prevent its default). `ring` says whether ArrowLeft and ArrowRight would
 * otherwise traverse the row's children (arrow strategy).
 */
export function controlOwnsKey(control: HTMLElement, event: KeyLike, ring: boolean): boolean {
    const kind = controlKind(control);
    const k = event.key;
    const mod = event.ctrlKey || event.metaKey;
    if (kind === 'plain') return k === ' ' || k === 'Enter';
    if (kind === 'owner') return ARROWS.has(k) || NAV_KEYS.has(k) || k === ' ' || k === 'Enter' || (k.length === 1 && !mod);
    if (kind === 'editable') return ARROWS.has(k) || NAV_KEYS.has(k) || k === ' ' || k === 'Enter' || k === 'Escape' || (k.length === 1 && (!mod || EDIT_COMBOS.has(k.toLowerCase())));
    // text-like input or textarea
    if (k === 'Escape' || k === ' ' || k === 'Enter' || k === 'Home' || k === 'End' || k === 'Backspace' || k === 'Delete') return true;
    if (k.length === 1) return !mod || EDIT_COMBOS.has(k.toLowerCase());
    if (!ARROWS.has(k)) return false;
    const field = control as HTMLInputElement | HTMLTextAreaElement;
    let start: number | null = null;
    let end: number | null = null;
    try {
        start = field.selectionStart;
        end = field.selectionEnd;
    } catch {
        start = null;
    }
    if (start === null || end === null) return true;
    const collapsed = start === end && !event.shiftKey;
    const length = field.value.length;
    if (k === 'ArrowLeft') return !(collapsed && start === 0 && ring);
    if (k === 'ArrowRight') return !(collapsed && start === length && ring);
    if (kind === 'text') return false;
    // textarea vertical arrows
    if (event.shiftKey) return true;
    if (k === 'ArrowUp') return !(collapsed && start === 0);
    return !(collapsed && start === length);
}
