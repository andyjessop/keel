/**
 * Pure model of the ListBox: option validation, the collection snapshot, the
 * item policy (contract 6.1), the press interpretation (6.3), the selection
 * algebra (5.3, 6.2), drop eligibility and hit testing (6.10). Nothing here
 * touches the DOM except the two functions that read an element or a rectangle
 * they are handed. Importable without a DOM.
 */
import {
    CollectionError,
    type Selection,
} from '../../internal/collection';
import { boundaryOf } from '../../internal/controller';
import { eligibleDropOperation as sharedEligible } from '../../internal/collection-model';
import type { DragTypes, DropOperation, DropRoute, DropTarget, } from '../../internal/dnd';
import type {
    DisabledBehavior,
    ListBoxCollectionSource,
    ListBoxDragAndDrop,
    ListBoxKey,
    ListBoxMessages,
    ListBoxOptions,
    SelectionBehavior,
    SelectionMode,
} from './types';

export class ListBoxStructureError extends CollectionError {
    override name = 'ListBoxStructureError';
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
    readonly shouldFocusWrap: boolean;
    readonly shouldFocusOnHover: boolean;
    readonly shouldSelectOnPressUp: boolean;
    readonly escapeKeyBehavior: 'clearSelection' | 'none';
    readonly autoFocus: false | true | 'first' | 'last';
    readonly actions: boolean;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly dragAndDrop: ListBoxDragAndDrop | undefined;
    readonly virtualFocus: { owner: HTMLElement } | undefined;
    /** Derived from `selectionBehavior`: a listbox link item is never selectable under `toggle` (source linkBehavior). */
    readonly linkBehavior: 'action' | 'override';
    readonly source: ListBoxCollectionSource | undefined;
    readonly messages: ListBoxMessages;
    /** The caller's options, for the notification callbacks. */
    readonly raw: ListBoxOptions;
}

export const DEFAULT_MESSAGES: ListBoxMessages = { loadingMore: 'Loading more.', noResults: 'No results.' };

const ROUTES: readonly DropRoute[] = ['drop', 'reorder', 'move', 'insert', 'itemDrop', 'rootDrop'];

function oneOf<T extends string>(name: string, value: unknown, allowed: readonly T[], fallback: T): T {
    if (value === undefined) return fallback;
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
    throw new TypeError(`ListBox option ${name} must be one of ${allowed.join(', ')}`);
}

function bool(name: string, value: unknown, fallback = false): boolean {
    if (value === undefined) return fallback;
    if (typeof value === 'boolean') return value;
    throw new TypeError(`ListBox option ${name} must be a boolean`);
}

function key(value: unknown, name: string): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    throw new TypeError(`ListBox option ${name} contains a value that is neither a string nor a number`);
}

export function toKeySet(value: unknown, name: string, allowAll: boolean): Selection {
    if (value === 'all') {
        if (allowAll) return 'all';
        throw new TypeError(`ListBox option ${name} does not accept 'all'`);
    }
    if (value === null || value === undefined || typeof value === 'string' || typeof (value as Iterable<unknown>)[Symbol.iterator] !== 'function')
        throw new TypeError(`ListBox option ${name} must be an iterable of keys${allowAll ? " or 'all'" : ''}`);
    const out = new Set<string>();
    for (const item of value as Iterable<unknown>) out.add(key(item, name));
    return out;
}

/** Validate and normalise a complete option snapshot. Throws `TypeError`. */
export function normaliseOptions(raw: ListBoxOptions): Norm {
    if (raw === null || typeof raw !== 'object') throw new TypeError('ListBox options must be an object');
    const scrollOffset = raw.scrollOffset === undefined ? 1 : raw.scrollOffset;
    if (typeof scrollOffset !== 'number' || !Number.isFinite(scrollOffset) || scrollOffset < 0)
        throw new TypeError('ListBox option scrollOffset must be a finite number >= 0');
    const autoRaw = raw.autoFocus;
    let autoFocus: Norm['autoFocus'] = false;
    if (autoRaw === true || autoRaw === 'true') autoFocus = true;
    else if (autoRaw === 'first' || autoRaw === 'last') autoFocus = autoRaw;
    else if (autoRaw !== undefined && autoRaw !== false) throw new TypeError("ListBox option autoFocus must be a boolean, 'first' or 'last'");
    const dnd = raw.dragAndDrop;
    if (dnd !== undefined) {
        if (dnd === null || typeof dnd !== 'object') throw new TypeError('ListBox option dragAndDrop must be an object');
        for (const route of dnd.routes ?? []) if (!ROUTES.includes(route)) throw new TypeError(`ListBox drag and drop route "${String(route)}" is not known`);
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
        shouldFocusWrap: bool('shouldFocusWrap', raw.shouldFocusWrap),
        shouldFocusOnHover: bool('shouldFocusOnHover', raw.shouldFocusOnHover),
        shouldSelectOnPressUp: bool('shouldSelectOnPressUp', raw.shouldSelectOnPressUp),
        escapeKeyBehavior: oneOf('escapeKeyBehavior', raw.escapeKeyBehavior, ['clearSelection', 'none'], 'clearSelection'),
        autoFocus,
        actions: raw.actions === undefined ? typeof raw.onAction === 'function' : bool('actions', raw.actions),
        loading: bool('loading', raw.loading),
        scrollOffset,
        dragAndDrop: dnd,
        virtualFocus: raw.virtualFocus,
        linkBehavior: (raw.selectionBehavior ?? 'toggle') === 'replace' ? 'action' : 'override',
        source: raw.source,
        messages: { ...DEFAULT_MESSAGES, ...(raw.messages ?? {}) },
        raw,
    };
}

// ---------------------------------------------------------------------------
// Collection snapshot
// ---------------------------------------------------------------------------

export interface Entry {
    readonly key: string;
    readonly element: HTMLElement | null;
    readonly text: string;
    readonly hostDisabled: boolean;
    readonly section: string | null;
    readonly rendered: boolean;
    readonly isLink: boolean;
    readonly hasActionAttribute: boolean;
}

export interface SectionInfo {
    readonly key: string;
    readonly element: HTMLElement;
    readonly header: HTMLElement | null;
}

export interface Snapshot {
    readonly entries: readonly Entry[];
    readonly byKey: ReadonlyMap<string, Entry>;
    /** Every present item in collection order, rendered or not. */
    readonly fullOrder: readonly string[];
    /** Rendered items in collection order. */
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
    return { entries, byKey, fullOrder, order, sections, empty: entries.length === 0, signature: fullOrder.join('\u0000') };
}

// The row policy, press interpretation, selection algebra, focus recovery and drop logic live in
// `internal/collection-model.ts` (shared with grid list). Re-exported here for the listbox's callers.
export {
    clearAfter,
    dropTargetAtPoint,
    dropTargets,
    interpretPress,
    isInert,
    isSelectable,
    isSelected,
    isSelectionEmpty,
    itemPolicy,
    NO_MODIFIERS,
    recoverFocusedKey,
    resolveSelect,
    sameParent,
    selectAllAfter,
    selectionAfter,
    type Box,
    type Gesture,
    type Intent,
    type ItemPolicy,
    type Modifiers,
    type PointerKind,
    type PolicyContext,
    type PressConfig,
    type PressInput,
    type SelectionState,
} from '../../internal/collection-model';

// ---------------------------------------------------------------------------
// Interactive descendants (2.5)
// ---------------------------------------------------------------------------

const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]';

/** The first interactive descendant of `item` that belongs to this instance, or null. */
export function findInteractive(item: HTMLElement, root: HTMLElement): HTMLElement | null {
    for (const el of item.querySelectorAll<HTMLElement>(INTERACTIVE)) {
        if (boundaryOf(el, root) !== root) continue;
        return el;
    }
    return null;
}

export interface DropContext {
    readonly options: Norm;
    readonly snapshot: Snapshot;
}

export function eligibleDropOperation(
    c: DropContext,
    types: DragTypes,
    allowed: readonly DropOperation[],
    target: DropTarget,
    session: { isInternal: boolean; keys: ReadonlySet<string> | null },
): DropOperation {
    return sharedEligible({ dragAndDrop: c.options.dragAndDrop, snapshot: c.snapshot }, types, allowed, target, session);
}

export function describeKeys(value: Iterable<ListBoxKey>): string[] {
    return [...value].map(String);
}
