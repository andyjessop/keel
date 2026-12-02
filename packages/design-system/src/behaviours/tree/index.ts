/**
 * The tree controller (contract revision 2: `docs/implementation/contracts/tree.md`).
 *
 * A tree is light DOM: rows (`data-ui-part="item"`, keyed by `data-ui-key`), groups
 * (`data-ui-part="group"`, `data-ui-owner` naming the row that owns them) and
 * sections (`data-ui-part="section"`) are siblings inside their parent's
 * container. The controller reads that structure, keeps expansion, selection and
 * focus by key, and writes only the ARIA, roving tabindex, `hidden` and state-token
 * attributes it owns. Requests (selection, expansion, action) leave as callbacks;
 * the element turns them into DOM events.
 *
 * One flat `defineMachine` owner (`tree`) holds every interaction, in the pattern of
 * `grid-list` (decision 25). Its states are `idle` (focus is outside the tree) and
 * `focused` (focus is inside). The DOM listeners read the page and report what
 * happened as events: a key, a press, a focus change, a structure scan. The owner
 * then projects the accepted state onto the attributes, and runs effects that call
 * the host or move focus.
 *
 * The shared rules come from `internal/collection-model.ts` (press interpretation,
 * selection gestures, select-all and clear) and `internal/collection.ts`. The tree
 * adds what is specific to it: visibility, the lazy-children rule, and the arrow
 * ring inside a row.
 *
 * A virtualised tree (decision 37) is the same controller with a different structure
 * source. Its rows come from `source.entries()`, and a row's element is whatever a
 * virtualizer has mounted under the root, or null. The controller asks the source to
 * reveal a row before it focuses it, keeps the focused row mounted, and reads the DOM
 * again when the mounted rows change.
 */
import { CollectionError, type Selection, type SelectionBehavior, type SelectionMode } from '../../internal/collection';
import {
    clearAfter,
    dropTargetAtPoint,
    dropTargets,
    eligibleDropOperation,
    interpretPress,
    isInert,
    isSelectable,
    isSelected,
    itemPolicy,
    type Modifiers,
    NO_MODIFIERS,
    type PointerKind,
    type PolicyContext,
    type PressConfig,
    resolveSelect,
    sameParent,
    selectAllAfter,
    selectionAfter,
    type SelectionState,
} from '../../internal/collection-model';
import { boundaryOf, generateId, type LifetimeControls, lifetime, owned } from '../../internal/controller';
import {
    type DragSourceHandle,
    type DragSourceSpec,
    type DropHandlers,
    type DropRoute,
    type DropTarget,
    type DropTargetHandle,
    type DropTargetSpec,
    type DndAnnouncer,
    type DndMessages,
    dndMessagesFor,
    formatMessage,
    observeDragSession,
    registerDragSource,
    registerDropTarget,
    routeDrop,
} from '../../internal/dnd';
import { localeOf } from '../../internal/locale';
import { observeModality } from '../../internal/modality';
import { accept, createOwner, defineMachine, type MachineOwner, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { attachPress, type ActivationDetail, type PressDetail, type PressHandle } from '../../internal/press';
import { observeSentinel, type SentinelHandle } from '../../internal/sentinel';
import { createTypeahead, directionOf, isControlModifier, isNonContiguousModifier, textLabel } from '../../internal/navigation';
import { projectTokens } from '../../internal/state';
import { createAnnouncer } from '../../internal/announce';
import {
    CELL,
    classifyTarget,
    controlOwnsKey,
    derive,
    type Derived,
    firstVisibleChild,
    groupShown,
    isBranch,
    isVisible,
    ITEM,
    levelOf,
    loadMoreLevel,
    modelSnapshot,
    normalise,
    type Norm,
    pageKey,
    policyOf,
    readSourceStructure,
    readStructure,
    reconcileFocus,
    siblingSets,
    STATUS,
    type Structure,
    type TreeLoadMore,
    tabbableChildren,
    TOGGLE,
    type TreeRow,
    ringItems,
    visibleRows,
    wouldCycle,
} from './model';
import { treeStringsFor } from './strings';
import type {
    TreeActionDetail,
    TreeActionReason,
    TreeExpansionChange,
    TreeExpansionReason,
    TreeExpansionRequest,
    TreeHandle,
    TreeOptions,
    TreeSelectionChange,
    TreeSelectionReason,
    TreeSelectionRequest,
    TreeSource,
} from './types';

export type * from './types';

/** Decision 11: the source press rules with no press-up path, since the tree has no `shouldSelectOnPressUp`. */
const PRESS: PressConfig = { pressUp: false, differentOrigin: false };

/** The `input` types that hold text, whose native text drags belong to the browser (decision 35). */
const TEXT_INPUT_TYPES = ['', 'text', 'search', 'email', 'url', 'tel', 'password'];

// ---------------------------------------------------------------------------
// The machine
// ---------------------------------------------------------------------------

type TState = 'idle' | 'focused' | 'destroyed';

/** The label a row is announced and typed with: its element's text when mounted, else the source's text (decision 37). */
function labelOf(row: TreeRow | undefined): string {
    if (!row) return '';
    return row.el ? textLabel(row.el) : (row.text ?? '');
}

/** Source's `isScrollable` (react-aria/src/utils/isScrollable.ts 9-31) for the tree root, which is never the document element. */
function isScrollableNode(node: HTMLElement, view: Window | null): boolean {
    if (!view) return false;
    const style = view.getComputedStyle(node);
    return /(auto|scroll)/.test(style.overflow + style.overflowX + style.overflowY);
}

/**
 * The structure a tree reads: from its source when it has one, otherwise from the DOM. Throws the shared collection error for a
 * missing or duplicate key.
 */
function readTree(root: HTMLElement, source: TreeSource | undefined): Structure {
    const fail = (text: string) => new CollectionError(text);
    return source ? readSourceStructure(root, source.entries(), owned, fail) : readStructure(root, owned, fail);
}
type TSnapshot = Snapshot<TState, TContext>;

interface SelectionRequest {
    readonly serial: number;
    readonly next: SelectionState;
    readonly value: string[];
    readonly reason: TreeSelectionReason;
}

interface ExpansionRequest {
    readonly serial: number;
    readonly next: ReadonlySet<string>;
    readonly key: string;
    readonly reason: TreeExpansionReason;
}

interface TContext {
    readonly options: Norm;
    readonly controlledSelection: boolean;
    readonly controlledExpansion: boolean;
    readonly selection: SelectionState;
    readonly expanded: ReadonlySet<string>;
    readonly derived: Derived;
    readonly focusedKey: string | null;
    /**
     * Whether a row has been focused, navigated to or typed to since attachment. The source's `focusedKey` is null
     * until then, and its first keyboard entry follows the entry rule of decision 20. Keel's `focusedKey` already holds
     * a default row, so this flag stands in for the source's null.
     */
    readonly remembered: boolean;
    /**
     * The selection behaviour in force. It starts as the option. A touch long press switches it to `toggle`, and it
     * returns to `replace` once the committed selection is empty (decision 36, source useMultipleSelectionState 92-112).
     */
    readonly behavior: SelectionBehavior;
    /** The row a press started on, and whether that row had a primary action then (decision 11). */
    readonly pressStart: { readonly key: string; readonly hadPrimary: boolean } | null;
    readonly selectionRequest: SelectionRequest | null;
    readonly expansionRequest: ExpansionRequest | null;
    readonly serial: number;
}

type TEvent =
    | { type: 'UPDATE'; options: Norm }
    | { type: 'REFRESH' }
    | { type: 'COLLECTION'; structure: Structure; activeInside: boolean }
    | { type: 'FOCUS_IN'; target: 'root' | 'row' | 'child'; key: string | null; keyboard: boolean; backward: boolean }
    | { type: 'FOCUS_OUT'; leaving: boolean }
    | { type: 'PRESS_START'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers }
    | { type: 'PRESS_KEY'; key: string; keyName: string; mods: Modifiers; event?: Event }
    | { type: 'PRESS_CLICK'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event }
    | { type: 'LONG_PRESS'; key: string }
    | { type: 'DOUBLE_CLICK'; key: string; mods: Modifiers; event?: Event }
    | { type: 'TOGGLE'; key: string; reason: TreeExpansionReason; event?: Event }
    | { type: 'EXPAND'; key: string; expand: boolean; reason: TreeExpansionReason; event?: Event }
    | { type: 'NAVIGATE'; target: string | null; homeEnd: boolean; mods: Modifiers }
    | { type: 'TYPE'; target: string | null }
    | { type: 'SELECT_ALL' }
    | { type: 'ESCAPE'; event?: Event }
    | { type: 'FOCUS_KEY'; key: string; preventScroll: boolean }
    | { type: 'SET_STOP'; key: string }
    | { type: 'REQUEST_DONE'; serial: number; accepted: boolean }
    | { type: 'EXPAND_DONE'; serial: number; accepted: boolean }
    | { type: 'DESTROY' };

type TEffect =
    | { type: 'scan' }
    | { type: 'focus'; key: string; preventScroll: boolean }
    | { type: 'selectionRequest'; serial: number; value: string[]; reason: TreeSelectionReason; event?: Event }
    | { type: 'selectionCommit'; value: string[]; reason: TreeSelectionReason }
    | { type: 'expansionRequest'; serial: number; value: string[]; key: string; reason: TreeExpansionReason; event?: Event }
    | { type: 'expansionCommit'; value: string[]; key: string; reason: TreeExpansionReason }
    | { type: 'action'; key: string; reason: TreeActionReason; event?: Event }
    | { type: 'reportError'; message: string }
    | { type: 'release' };

type TStep = Step<TState, TContext, TEffect>;

const treeMachineId = 'tree';

/** The policy the shared rules see now, built from the derived structure and the runtime selection behaviour. */
function policyFor(options: Norm, behavior: SelectionBehavior, selection: SelectionState, derived: Derived): PolicyContext {
    return { ...policyOf(options, selection.selection, modelSnapshot(derived, options.selectionMode, options.actions)), behavior };
}

function pcOf(c: TContext): PolicyContext {
    return policyFor(c.options, c.behavior, c.selection, c.derived);
}

function navigableIn(pc: PolicyContext, key: string): boolean {
    const entry = pc.snapshot.byKey.get(key);
    return !!entry && entry.rendered && !isInert(pc, key);
}

/** Visible rows that can take focus, in document order. */
function navigableKeys(c: TContext): string[] {
    const pc = pcOf(c);
    return pc.snapshot.order.filter((key) => navigableIn(pc, key));
}

/**
 * The row focus enters on, when the tree itself was focused (decision 20). A remembered focused row is entered as it
 * was. Otherwise a forward entry takes the first selected row, or the first row, and a backward entry (Shift+Tab from
 * after the tree) takes the last selected row, or the last row. The source reads `firstSelectedKey` and
 * `lastSelectedKey` in collection order (react-stately SelectionManager.ts 186-208).
 */
function entryKey(c: TContext, backward: boolean): string | null {
    const pc = pcOf(c);
    if (c.remembered && c.focusedKey !== null && navigableIn(pc, c.focusedKey)) return c.focusedKey;
    const keys = navigableKeys(c);
    const selected = keys.filter((key) => isSelected(pc, key));
    if (backward) return selected.at(-1) ?? keys.at(-1) ?? null;
    return selected[0] ?? keys[0] ?? null;
}

/** Decision 36: once the committed selection is empty, a `toggle` made by a touch long press returns to the option's `replace`. */
function settleBehavior(c: TContext): TContext {
    const selection = c.selection.selection;
    const empty = selection !== 'all' && selection.size === 0;
    return c.options.selectionBehavior === 'replace' && c.behavior === 'toggle' && empty ? { ...c, behavior: 'replace' } : c;
}

function sameKeys(a: Selection, b: Selection): boolean {
    if (a === 'all' || b === 'all') return a === b;
    return a.size === b.size && [...a].every((key) => b.has(key));
}

/** The selection's keys in collection order, then any keys whose rows are not in the DOM (kept by key). */
function orderValue(c: TContext, selection: Selection): string[] {
    const keys = selection === 'all' ? new Set(pcOf(c).snapshot.fullOrder) : selection;
    const present = c.derived.structure.rows.map((row) => row.key).filter((key) => keys.has(key));
    const absent = [...keys].filter((key) => !c.derived.structure.byKey.has(key));
    return [...present, ...absent];
}

/** Recompute visibility and focus for a structure and an expanded set (decision 27). */
function rederive(c: TContext, structure: Structure, expanded: ReadonlySet<string>): TContext {
    const derived = derive(structure, expanded);
    const pc = policyFor(c.options, c.behavior, c.selection, derived);
    const focusedKey = reconcileFocus(
        c.focusedKey,
        derived,
        (key) => navigableIn(pc, key),
        (key) => isSelected(pc, key),
    );
    return { ...c, derived, expanded, focusedKey };
}

/** A selection request for `next`, if it changes the selection. The host decides; the effect reports its verdict. */
function requestSelection(state: TState, c: TContext, next: SelectionState, reason: TreeSelectionReason, event: Event | undefined, ...more: TEffect[]): TStep {
    if (next === c.selection || sameKeys(next.selection, c.selection.selection)) return accept<TState, TContext, TEffect>(state, c, ...more);
    const serial = c.serial + 1;
    const value = orderValue(c, next.selection);
    const context: TContext = { ...c, serial, selectionRequest: { serial, next, value, reason } };
    const request: TEffect = event ? { type: 'selectionRequest', serial, value, reason, event } : { type: 'selectionRequest', serial, value, reason };
    return accept<TState, TContext, TEffect>(state, context, ...more, request);
}

/** An expansion request for `key`. Refused for a row that is not a branch, is disabled under `all`, or is already in that state. */
function requestExpansion(s: TSnapshot, c: TContext, key: string, expand: boolean, reason: TreeExpansionReason, event?: Event): TStep {
    if (!isBranch(c.derived, key)) return ignore(s, 'not a branch');
    if (isInert(pcOf(c), key)) return reject(s, 'disabled row');
    if (c.expanded.has(key) === expand) return ignore(s, 'already in that state');
    const next = new Set(c.expanded);
    if (expand) next.add(key);
    else next.delete(key);
    const serial = c.serial + 1;
    const value = [...next];
    const context: TContext = { ...c, serial, expansionRequest: { serial, next, key, reason } };
    const request: TEffect = event ? { type: 'expansionRequest', serial, value, key, reason, event } : { type: 'expansionRequest', serial, value, key, reason };
    return accept<TState, TContext, TEffect>(s.state, context, request);
}

/** A selection gesture. The shared rules decide the new selection (decision 11). */
function gesture(state: TState, c: TContext, key: string, pointerType: PointerKind, mods: Modifiers, event?: Event): TStep {
    const next = resolveSelect(pcOf(c), c.selection, key, pointerType, mods, false);
    return requestSelection(state, c, next, pointerType === 'keyboard' ? 'keyboard' : 'pointer', event);
}

/** A primary action. A branch with no action of its own toggles its expansion (decision 8); any other row fires `ui-action`. */
function primary(s: TSnapshot, c: TContext, key: string, reason: 'pointer' | 'keyboard', event?: Event): TStep {
    if (isInert(pcOf(c), key)) return reject(s, 'disabled row');
    if (isBranch(c.derived, key) && c.options.selectionMode === 'none' && !c.options.actions) {
        return requestExpansion(s, c, key, !c.expanded.has(key), reason, event);
    }
    const effect: TEffect = event ? { type: 'action', key, reason, event } : { type: 'action', key, reason };
    return accept<TState, TContext, TEffect>(s.state, c, effect);
}

/**
 * Enter the tree on `key` (decision 20). Only a keyboard entry with nothing remembered may replace the selection, and only
 * with a row that is not selected (source useSelectableCollection 476-507). A pointer, a remembered row or a focus that
 * stays inside the tree keeps the selection. The row is remembered either way, and focus is moved to it.
 */
function enterWith(c: TContext, key: string, keyboard: boolean): TStep {
    const pc = pcOf(c);
    const next: TContext = { ...c, focusedKey: key, remembered: true };
    const focus: TEffect = { type: 'focus', key, preventScroll: false };
    const firstEntry = keyboard && !c.remembered;
    if (firstEntry && c.behavior === 'replace' && !isSelected(pc, key)) {
        return requestSelection('focused', next, selectionAfter(pc, c.selection, key, 'replace'), 'keyboard', undefined, focus);
    }
    return accept<TState, TContext, TEffect>('focused', next, focus);
}

const treeMachine = defineMachine<TState, TContext, TEvent, TEffect>({
    id: treeMachineId,
    states: ['idle', 'focused', 'destroyed'],
    on: {},
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept<TState, TContext, TEffect>('destroyed', s.context, { type: 'release' })),
        UPDATE: (s, e) => {
            const c = s.context;
            const o = e.options;
            // A changed selection-behaviour option resets the runtime value to it (source useMultipleSelectionState 105-112).
            let next: TContext = { ...c, options: o, behavior: o.selectionBehavior !== c.options.selectionBehavior ? o.selectionBehavior : c.behavior };
            if (c.controlledSelection) next = { ...next, selection: { selection: o.selectedKeys ?? new Set<string>(), anchor: null, current: null } };
            if (o.selectionMode !== c.options.selectionMode) next = { ...next, selection: { ...next.selection, anchor: null, current: null } };
            const expanded = c.controlledExpansion ? (o.expandedKeys ?? new Set<string>()) : c.expanded;
            return accept<TState, TContext, TEffect>(s.state, settleBehavior(rederive(next, next.derived.structure, expanded)), { type: 'scan' });
        },
        REFRESH: (s) => accept<TState, TContext, TEffect>(s.state, s.context, { type: 'scan' }),
        COLLECTION: (s, e) => {
            const next = rederive(s.context, e.structure, s.context.expanded);
            return accept<TState, TContext, TEffect>(e.activeInside ? 'focused' : 'idle', next);
        },
        /**
         * Decision 36: a touch long press selects the row as a touch toggle, and switches the selection behaviour to
         * `toggle` even if the host refuses the request (source useSelectableItem 422-433). The press module has already
         * suppressed the click that ends the press.
         */
        LONG_PRESS: (s, e) => {
            const c = s.context;
            if (!itemPolicy(pcOf(c), e.key).longPressEnabled) return ignore(s, 'long press is not enabled for this row');
            const base: TContext = { ...c, behavior: 'toggle' };
            const next = resolveSelect(pcOf(base), base.selection, e.key, 'touch', NO_MODIFIERS, false);
            // Ruling D-36a: the reason is `touch`, as the source's touch toggle and the listbox and grid list report it.
            return requestSelection(s.state, base, next, 'touch', undefined);
        },
        FOCUS_OUT: (s, e) => {
            if (s.state !== 'focused') return ignore(s, 'not focused');
            if (!e.leaving) return ignore(s, 'focus stayed inside');
            return accept<TState, TContext, TEffect>('idle', s.context);
        },
        FOCUS_IN: (s, e) => {
            const c = s.context;
            const pc = pcOf(c);
            if (e.target === 'root') {
                if (s.state === 'focused') return ignore(s, 'already focused');
                const key = entryKey(c, e.backward);
                if (key === null) return accept<TState, TContext, TEffect>('focused', { ...c, remembered: true });
                return enterWith(c, key, e.keyboard);
            }
            if (e.key === null || !navigableIn(pc, e.key)) return ignore(s, 'not navigable');
            // A keyboard entry onto a row, with nothing remembered, is the source's first entry: the roving row Keel holds
            // as the tab stop is the row the source would enter on, and a backward entry goes to the last selected row.
            if (s.state !== 'focused' && e.keyboard && e.target === 'row' && !c.remembered) {
                const key = entryKey(c, e.backward);
                if (key !== null) return enterWith(c, key, e.keyboard);
            }
            // Any other focus (a pointer, a child, or a remembered row) keeps the selection and remembers the row.
            return accept<TState, TContext, TEffect>('focused', { ...c, focusedKey: e.key, remembered: true });
        },
        PRESS_START: (s, e) => {
            const c = s.context;
            const p = itemPolicy(pcOf(c), e.key);
            if (!p.pressable) return reject(s, 'not pressable');
            const intent = interpretPress(p, PRESS, { phase: 'start', pointerType: e.pointerType, key: e.keyName, hadPrimary: p.hasPrimaryAction });
            const started: TContext = { ...c, pressStart: { key: e.key, hadPrimary: p.hasPrimaryAction } };
            if (intent === 'select') return gesture(s.state, started, e.key, e.pointerType, e.mods);
            return accept<TState, TContext, TEffect>(s.state, started);
        },
        PRESS_KEY: (s, e) => {
            const c = s.context;
            const p = itemPolicy(pcOf(c), e.key);
            const hadPrimary = c.pressStart?.key === e.key ? c.pressStart.hadPrimary : p.hasPrimaryAction;
            const cleared: TContext = { ...c, pressStart: null };
            const intent = interpretPress(p, PRESS, { phase: 'press', pointerType: 'keyboard', key: e.keyName, hadPrimary });
            if (intent === 'action') return primary(s, cleared, e.key, 'keyboard', e.event);
            return accept<TState, TContext, TEffect>(s.state, cleared);
        },
        PRESS_CLICK: (s, e) => {
            const c = s.context;
            const p = itemPolicy(pcOf(c), e.key);
            const hadPrimary = c.pressStart?.key === e.key ? c.pressStart.hadPrimary : p.hasPrimaryAction;
            const cleared: TContext = { ...c, pressStart: null };
            const intent = interpretPress(p, PRESS, { phase: 'press', pointerType: e.pointerType, hadPrimary });
            if (intent === 'action') return primary(s, cleared, e.key, 'pointer', e.event);
            if (intent === 'select') return gesture(s.state, cleared, e.key, e.pointerType, e.mods, e.event);
            return accept<TState, TContext, TEffect>(s.state, cleared);
        },
        DOUBLE_CLICK: (s, e) => {
            if (!itemPolicy(pcOf(s.context), e.key).hasSecondaryAction) return ignore(s, 'no secondary action');
            const effect: TEffect = e.event ? { type: 'action', key: e.key, reason: 'double-click', event: e.event } : { type: 'action', key: e.key, reason: 'double-click' };
            return accept<TState, TContext, TEffect>(s.state, s.context, effect);
        },
        TOGGLE: (s, e) => requestExpansion(s, s.context, e.key, !s.context.expanded.has(e.key), e.reason, e.event),
        EXPAND: (s, e) => requestExpansion(s, s.context, e.key, e.expand, e.reason, e.event),
        NAVIGATE: (s, e) => {
            const c = s.context;
            if (e.target === null) return ignore(s, 'no target');
            const pc = pcOf(c);
            if (!navigableIn(pc, e.target)) return ignore(s, 'not navigable');
            const replace = c.behavior === 'replace';
            const multiple = c.options.selectionMode === 'multiple';
            let next = c.selection;
            if (e.homeEnd) {
                if (isControlModifier(e.mods) && e.mods.shiftKey && multiple) next = selectionAfter(pc, next, e.target, 'extend');
                else if (replace) next = selectionAfter(pc, next, e.target, 'replace');
            } else if (e.mods.shiftKey && multiple) next = selectionAfter(pc, next, e.target, 'extend');
            else if (replace && !isNonContiguousModifier(e.mods)) next = selectionAfter(pc, next, e.target, 'replace');
            const moved: TContext = { ...c, focusedKey: e.target, remembered: true };
            return requestSelection(s.state, moved, next, 'keyboard', undefined, { type: 'focus', key: e.target, preventScroll: false });
        },
        TYPE: (s, e) => {
            if (e.target === null) return ignore(s, 'no match');
            return accept<TState, TContext, TEffect>(s.state, { ...s.context, focusedKey: e.target, remembered: true }, { type: 'focus', key: e.target, preventScroll: false });
        },
        SELECT_ALL: (s) => {
            const c = s.context;
            if (c.options.selectionMode !== 'multiple') return ignore(s, 'not multiple');
            const pc = pcOf(c);
            const r = selectAllAfter(pc, c.selection);
            if (r === c.selection) return ignore(s, 'already all selected');
            // The shared rule can answer `all`; a tree stores the visible selectable keys instead (decision 19).
            const next: SelectionState = r.selection === 'all' ? { selection: new Set(pc.snapshot.fullOrder.filter((key) => isSelectable(pc, key))), anchor: null, current: null } : r;
            return requestSelection(s.state, c, next, 'keyboard', undefined);
        },
        ESCAPE: (s, e) => {
            const c = s.context;
            const next = clearAfter(pcOf(c), c.selection);
            if (next === c.selection) return ignore(s, 'nothing to clear');
            return requestSelection(s.state, c, next, 'escape', e.event);
        },
        FOCUS_KEY: (s, e) => {
            const c = s.context;
            if (!navigableIn(pcOf(c), e.key)) return reject(s, 'not focusable');
            return accept<TState, TContext, TEffect>('focused', { ...c, focusedKey: e.key, remembered: true }, { type: 'focus', key: e.key, preventScroll: e.preventScroll });
        },
        // Decision 39 (setStop): move the roving stop without focusing or emitting anything. The commit projects the new stop.
        SET_STOP: (s, e) => {
            const c = s.context;
            if (!navigableIn(pcOf(c), e.key)) return reject(s, 'not focusable');
            return accept<TState, TContext, TEffect>(s.state, { ...c, focusedKey: e.key, remembered: true });
        },
        REQUEST_DONE: (s, e) => {
            const c = s.context;
            const req = c.selectionRequest;
            if (!req || req.serial !== e.serial) return ignore(s, 'stale request');
            // Controlled: the host owns the value and sends it back through `update`. Uncontrolled: an accepted request commits.
            if (!e.accepted || c.controlledSelection) return accept<TState, TContext, TEffect>(s.state, { ...c, selectionRequest: null });
            const next: TContext = settleBehavior({ ...c, selection: req.next, selectionRequest: null });
            return accept<TState, TContext, TEffect>(s.state, next, { type: 'selectionCommit', value: req.value, reason: req.reason });
        },
        EXPAND_DONE: (s, e) => {
            const c = s.context;
            const req = c.expansionRequest;
            if (!req || req.serial !== e.serial) return ignore(s, 'stale request');
            if (!e.accepted || c.controlledExpansion) return accept<TState, TContext, TEffect>(s.state, { ...c, expansionRequest: null });
            const next: TContext = { ...rederive(c, c.derived.structure, req.next), expansionRequest: null };
            return accept<TState, TContext, TEffect>(s.state, next, { type: 'expansionCommit', value: [...req.next], key: req.key, reason: req.reason });
        },
    },
});

// ---------------------------------------------------------------------------
// Machine M: the load-more sentinel (decision 32)
// ---------------------------------------------------------------------------

// The single-flight rule of grid-list's machine M: one request per cycle, ended when the host's load settles or the list changes.
type MState = 'off' | 'armed' | 'requested' | 'destroyed';
interface MContext {
    readonly element: HTMLElement | null;
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly level: number;
    readonly epoch: number;
    readonly visible: boolean;
    readonly signature: string;
}
type MEvent =
    | { type: 'PART'; element: HTMLElement | null }
    | { type: 'OPTIONS'; loading: boolean; scrollOffset: number; level: number }
    | { type: 'KEYS'; signature: string }
    | { type: 'INTERSECT'; visible: boolean; epoch: number }
    | { type: 'DESTROY' };
type MEffect = { type: 'observe' } | { type: 'unobserve'; element: HTMLElement | null } | { type: 'emit' } | { type: 'release' };

const loaderMachine = defineMachine<MState, MContext, MEvent, MEffect>({
    id: 'tree-loader',
    states: ['off', 'armed', 'requested', 'destroyed'],
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept<MState, MContext, MEffect>('destroyed', { ...s.context, element: null }, { type: 'unobserve', element: s.context.element }, { type: 'release' })),
        INTERSECT: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            if (s.state === 'off' || e.epoch !== s.context.epoch) return ignore(s, 'stale report');
            const c = s.context;
            if (s.state === 'armed') {
                if (!e.visible) return accept<MState, MContext, MEffect>('armed', { ...c, visible: false });
                if (c.loading) return ignore({ state: s.state, context: { ...c, visible: true } }, 'the host load is in flight');
                return accept<MState, MContext, MEffect>('requested', { ...c, visible: true }, { type: 'emit' });
            }
            if (e.visible) return ignore(s, 'a cycle is open');
            return c.loading ? ignore(s, 'the host load is in flight') : accept<MState, MContext, MEffect>('armed', { ...c, visible: false });
        },
        OPTIONS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            const effects: MEffect[] = [];
            let state = s.state;
            let epoch = c.epoch;
            if (c.loading && !e.loading && state === 'requested') state = 'armed';
            if (e.scrollOffset !== c.scrollOffset && state !== 'off') {
                epoch += 1;
                effects.push({ type: 'observe' });
            }
            if (state === s.state && e.loading === c.loading && e.scrollOffset === c.scrollOffset && e.level === c.level) return ignore(s, 'unchanged');
            return accept<MState, MContext, MEffect>(state, { ...c, loading: e.loading, scrollOffset: e.scrollOffset, level: e.level, epoch }, ...effects);
        },
        KEYS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            if (e.signature === c.signature) return ignore(s, 'nothing changed');
            if (s.state === 'off') return accept<MState, MContext, MEffect>('off', { ...c, signature: e.signature });
            return accept<MState, MContext, MEffect>('armed', { ...c, signature: e.signature, epoch: c.epoch + 1 }, { type: 'observe' });
        },
        PART: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            if (e.element === c.element) return ignore(s, 'same sentinel');
            if (e.element === null) return accept<MState, MContext, MEffect>('off', { ...c, element: null, visible: false }, { type: 'unobserve', element: c.element });
            return accept<MState, MContext, MEffect>('armed', { ...c, element: e.element, epoch: c.epoch + 1, visible: false }, { type: 'unobserve', element: c.element }, { type: 'observe' });
        },
    },
    on: {},
});

// ---------------------------------------------------------------------------
// The attachment
// ---------------------------------------------------------------------------

interface Binding {
    readonly element: HTMLElement;
    readonly scope: ReturnType<LifetimeControls['child']>;
    press: PressHandle | null;
    /** The press options this binding was last given: pressable, and whether a touch long press is armed. */
    sig: string;
}

/** The long-press threshold of the source's useLongPress (500 ms). */
const LONG_PRESS_MS = 500;

function reportFailure(root: HTMLElement, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
}

export function attachTree(root: HTMLElement, initial: TreeOptions = {}): TreeHandle {
    const life = lifetime(root, 'tree');
    const doc = root.ownerDocument;
    const first = normalise(initial);
    const controlledSelection = first.selectedKeys !== undefined;
    const controlledExpansion = first.expandedKeys !== undefined;

    let structure: Structure;
    try {
        structure = readTree(root, first.source);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });
    /** Names and labels this controller wrote, so a host name is never overwritten (grid-list rule). */
    const ownedLabel = new WeakSet<Element>();
    const ownedLabelledby = new WeakSet<Element>();
    const ownedSectionName = new WeakSet<Element>();
    const bindings = new Map<string, Binding>();
    /** Whether the last input was a key, for keyboard focus entry and toggle reasons (the shared modality service). */
    const modality = observeModality(life, doc);
    let lastPointer = '';
    /** True while a touch press on a row with a long press armed is in progress (decision 36): its native drag is refused. */
    let touchArmed = false;
    /** Drag sources by row key, and the one drop target of the tree (decision 35). */
    const sources = new Map<string, { element: HTMLElement; handle: DragSourceHandle; sig: string }>();
    let targetHandle: DropTargetHandle | null = null;
    let targetSig = '';
    const dragSession = observeDragSession(life, doc);
    /** The load-more part owners, one per owner key (decision 32 and D-32a). Created and stopped as the parts come and go. */
    const loaders = new Map<string, MachineOwner<MState, MContext, MEvent>>();
    /** The status part announcements are written into, and the announcer that writes it (decision 35). */
    let announcer: DndAnnouncer | null = null;
    let announcerEl: HTMLElement | null = null;
    /** The virtual-rows observer: rescans when the rows mounted in a virtualised tree change (decision 37). */
    let mountObserver: MutationObserver | null = null;

    const ctx = (): TContext => tree.snapshot.context;
    const modsOf = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): Modifiers => ({
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
    });

    function ensureId(el: HTMLElement): string {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'tree'));
        return el.id;
    }

    /**
     * The row whose element is `node` or contains it, or null when the node is outside this tree's own rows. A mounted row the
     * structure has not seen yet (a row the source just revealed) is accepted, and its element is taken from the node.
     */
    function rowOfNode(node: Element): TreeRow & { el: HTMLElement } | null {
        for (let el: Element | null = node; el && el !== root; el = el.parentElement) {
            if (!(el instanceof HTMLElement) || !el.matches(ITEM)) continue;
            if (boundaryOf(el, root) !== root) return null;
            const key = el.getAttribute('data-ui-key');
            const row = key ? ctx().derived.structure.byKey.get(key) : undefined;
            if (!row) return null;
            if (row.el === el) return row as TreeRow & { el: HTMLElement };
            if (row.el === null && ctx().options.source) return { ...row, el };
            return null;
        }
        return null;
    }

    /**
     * The element of a row (decision 37). A virtualised tree asks its source to reveal the row every time: the source mounts it if
     * needed, and scrolls the nearest edge into view, and does nothing when the row is already in view. A DOM tree has the element.
     */
    function elementOf(key: string): HTMLElement | null {
        const row = ctx().derived.structure.byKey.get(key);
        if (!row) return null;
        const source = ctx().options.source;
        if (!source) return row.el;
        const el = source.reveal(key);
        // A row mounted in this task has no tabindex until the structure is read again, and a div without one cannot take focus.
        // The tree owns the roving tabindex, so it writes the value the next projection would write for a row that is not the stop.
        if (el && !el.hasAttribute('tabindex')) life.attr(el, 'tabindex', '-1');
        return el;
    }

    /** The visible navigable keys from `from` in the given direction, without wrapping (decision 14). */
    function moveTarget(from: string | null, move: 'next' | 'previous' | 'first' | 'last'): string | null {
        const keys = navigableKeys(ctx());
        if (move === 'first') return keys[0] ?? null;
        if (move === 'last') return keys.at(-1) ?? null;
        if (from === null) return move === 'next' ? (keys[0] ?? null) : (keys.at(-1) ?? null);
        const index = keys.indexOf(from);
        if (index === -1) return null;
        if (move === 'next') return keys[index + 1] ?? null;
        return index > 0 ? (keys[index - 1] ?? null) : null;
    }

    /**
     * A child's arrow keys in tab mode when its row allows arrow navigation (decision 38). Up and Down move to the row above or
     * below, as the source re-dispatches them to the collection (useGridListItem.ts 299-311). Right expands a collapsed branch,
     * and Left collapses an expanded one or moves focus to the parent row. Both only while the row is the focused key (480-523).
     * Every other key stays with the child.
     */
    function tabChildArrows(row: TreeRow & { el: HTMLElement }, e: KeyboardEvent, expandKey: string, collapseKey: string): void {
        const c = ctx();
        const d = c.derived;
        const consume = (): void => {
            e.preventDefault();
            e.stopPropagation();
        };
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            if (e.altKey) return;
            consume();
            tree.send({ type: 'NAVIGATE', target: moveTarget(row.key, e.key === 'ArrowDown' ? 'next' : 'previous'), homeEnd: false, mods: modsOf(e) });
            return;
        }
        if (c.focusedKey !== row.key) return;
        if (e.key === expandKey) {
            if (isBranch(d, row.key) && !c.expanded.has(row.key)) {
                consume();
                tree.send({ type: 'EXPAND', key: row.key, expand: true, reason: 'keyboard', event: e });
            }
            return;
        }
        if (e.key === collapseKey) {
            if (isBranch(d, row.key) && c.expanded.has(row.key)) {
                consume();
                tree.send({ type: 'EXPAND', key: row.key, expand: false, reason: 'keyboard', event: e });
                return;
            }
            const parent = row.owner === null ? undefined : d.structure.byKey.get(row.owner);
            if (parent && navigableIn(pcOf(c), parent.key)) {
                consume();
                focusRow(parent.key, false);
            }
        }
    }

    /**
     * Arrow mode inside a row (decision 16): Right or Left moves across the row's content, returning to
     * the row at the forward end and wrapping to the last item at the backward end, as the source does.
     */
    function moveWithin(row: TreeRow & { el: HTMLElement }, from: HTMLElement, forward: boolean): void {
        const items = ringItems(row.el);
        if (from === row.el) {
            (forward ? items[0] : items.at(-1))?.focus();
            return;
        }
        const index = items.findIndex((el) => el === from || el.contains(from));
        if (index === -1) return;
        if (forward) (items[index + 1] ?? row.el).focus();
        else (index > 0 ? items[index - 1] : items.at(-1))?.focus();
    }

    /**
     * Focus a row. A child-focus row hands focus to its first tabbable child (decision 13). In a virtualised tree the source has
     * already scrolled the row into view, so the browser's own scroll on focus is suppressed: engines align that scroll differently
     * (Firefox centres the element), and the virtualizer's nearest-edge position is the one that counts.
     */
    function focusRow(key: string, preventScroll: boolean): void {
        const row = ctx().derived.structure.byKey.get(key);
        if (!row) return;
        const el = elementOf(key);
        if (!el) return;
        const skip = preventScroll || !!ctx().options.source;
        const active = doc.activeElement;
        if (active instanceof Node && active !== el && el.contains(active)) return;
        if (row.focusChild) {
            const target = tabbableChildren(el)[0];
            if (target) {
                target.focus({ preventScroll: skip });
                return;
            }
        }
        el.focus({ preventScroll: skip });
    }

    /** The key a page key moves to from `key` (decision 14). */
    function pageTargetFrom(key: string, down: boolean): string | null {
        const c = ctx();
        const layout = c.options.source?.layout ?? domLayout();
        return pageKey(key, down, navigableKeys(c), layout, isScrollableNode(root, doc.defaultView));
    }

    /** The page layout of a DOM tree: the source's DOMLayoutDelegate (react-aria/src/selection/DOMLayoutDelegate.ts 23-60). */
    function domLayout() {
        return {
            rectOf(key: string) {
                const el = ctx().derived.structure.byKey.get(key)?.el;
                if (!el) return null;
                const box = root.getBoundingClientRect();
                const item = el.getBoundingClientRect();
                return {
                    x: item.left - box.left - root.clientLeft + root.scrollLeft,
                    y: item.top - box.top - root.clientTop + root.scrollTop,
                    width: item.width,
                    height: item.height,
                };
            },
            visibleRect: () => ({ x: root.scrollLeft, y: root.scrollTop, width: root.clientWidth, height: root.clientHeight }),
            contentSize: () => ({ width: root.scrollWidth, height: root.scrollHeight }),
        };
    }

    /**
     * Decision 27: when the focused row is about to be hidden, focus moves to the row the state chose
     * before the hide is written. Runs in the commit, so the hidden state never has focus inside it.
     */
    function handOffFocus(c: TContext): void {
        const active = doc.activeElement;
        if (!(active instanceof HTMLElement) || !root.contains(active)) return;
        const row = rowOfNode(active);
        if (!row || isVisible(c.derived, row.key)) return;
        const target = c.focusedKey === null ? undefined : c.derived.structure.byKey.get(c.focusedKey);
        if (target && isVisible(c.derived, target.key)) focusRow(target.key, true);
    }

    /** Write the owned ARIA, roving tabindex, tokens, `hidden` and names for an accepted state. */
    function project(c: TContext): void {
        const d = c.derived;
        const pc = pcOf(c);
        const mode: SelectionMode = c.options.selectionMode;
        const strings = treeStringsFor(localeOf(root));
        life.attr(root, 'role', 'treegrid');
        life.attr(root, 'aria-multiselectable', mode === 'multiple' ? 'true' : null);
        // Decision 22: the tree is a tab stop only when no row holds the roving stop.
        life.attr(root, 'tabindex', c.focusedKey === null ? '0' : '-1');
        // A virtualised tree reports its size, as the source does when `isVirtualized` (useGridList.ts 206-209). The count is the visible rows.
        if (c.options.source) {
            life.attr(root, 'aria-rowcount', String(visibleRows(d).length));
            life.attr(root, 'aria-colcount', '1');
        } else life.restoreAttrs(root, ['aria-rowcount', 'aria-colcount']);
        const siblings = siblingSets(d);
        for (const row of d.structure.rows) {
            const { key } = row;
            // A row that is not mounted has no element to write to. Its positions are written when it mounts (decision 37).
            const el = row.el;
            if (!el) continue;
            const branch = isBranch(d, key);
            const expanded = c.expanded.has(key);
            const selected = isSelected(pc, key);
            life.attr(el, 'role', 'row');
            life.attr(el, 'aria-level', String(levelOf(d, key)));
            const list = siblings.get(row.container) ?? [];
            life.attr(el, 'aria-posinset', String(list.indexOf(row) + 1));
            life.attr(el, 'aria-setsize', String(list.length));
            life.attr(el, 'aria-expanded', branch ? String(expanded) : null);
            // Decision 21: only a row that can be selected reports aria-selected.
            life.attr(el, 'aria-selected', isSelectable(pc, key) ? String(selected) : null);
            projectTokens(life, el, [branch && expanded && 'expanded', selected && 'selected', row.disabled && 'disabled']);
            if (isInert(pc, key)) life.restoreAttrs(el, ['tabindex']);
            else if (row.arrowNavigation && row.focusChild && c.options.keyboardNavigationBehavior === 'tab') life.attr(el, 'tabindex', '-1');
            else life.attr(el, 'tabindex', c.focusedKey === key ? '0' : '-1');
            for (const toggle of owned<HTMLElement>(el, TOGGLE)) {
                life.attr(toggle, 'tabindex', '-1');
                const hostNamed = (toggle.hasAttribute('aria-label') && !ownedLabel.has(toggle)) || (toggle.hasAttribute('aria-labelledby') && !ownedLabelledby.has(toggle));
                if (hostNamed) continue;
                // Decision 31: the name is Expand or Collapse. As the source's useLabels does, the toggle is also labelled by its row.
                life.attr(toggle, 'aria-label', expanded ? strings.collapse : strings.expand);
                ownedLabel.add(toggle);
                life.tokens(toggle, 'aria-labelledby', [ensureId(toggle), ensureId(el)]);
                ownedLabelledby.add(toggle);
            }
        }
        for (const group of d.structure.groups) {
            life.attr(group.el, 'role', 'rowgroup');
            life.attr(group.el, 'hidden', groupShown(d, group.owner, c.expanded) ? null : '');
        }
        for (const section of d.structure.sections) {
            life.attr(section.el, 'role', 'rowgroup');
            if (section.header) {
                life.attr(section.header, 'role', 'row');
                // A host-given aria-label (never written here) is combined with the heading, as the source's useLabels does.
                const ownLabel = section.el.hasAttribute('aria-label');
                life.tokens(section.el, 'aria-labelledby', [ownLabel ? ensureId(section.el) : null, ensureId(section.header)]);
                ownedSectionName.add(section.el);
            } else if (ownedSectionName.has(section.el)) {
                life.restoreAttrs(section.el, ['aria-labelledby']);
                ownedSectionName.delete(section.el);
            }
        }
    }

    /**
     * Create, update or remove each row's press (decision 11 and 24: presses that start in a control are the control's).
     * Runs after every accepted change, since a row's long press depends on the selection and the behaviour in force.
     * A press is updated only when its pressable state or long-press arming changes, so a press in progress is not disturbed.
     */
    function bindRows(c: TContext): void {
        const pc = pcOf(c);
        for (const [key, binding] of [...bindings]) {
            const row = c.derived.structure.byKey.get(key);
            if (!row || row.el !== binding.element) {
                binding.press?.destroy();
                binding.scope.destroy();
                bindings.delete(key);
            }
        }
        for (const row of c.derived.structure.rows) {
            const { key } = row;
            const el = row.el;
            if (!el) continue;
            const policy = itemPolicy(pc, key);
            let binding = bindings.get(key);
            if (!binding) {
                binding = { element: el, scope: life.child(`row:${key}`), press: null, sig: '' };
                bindings.set(key, binding);
            }
            const sig = `${policy.pressable}|${policy.longPressEnabled}`;
            if (binding.sig === sig) continue;
            binding.sig = sig;
            if (!policy.pressable) {
                binding.press?.destroy();
                binding.press = null;
                continue;
            }
            // Decision 36: the long press exists only when the row has an action and allows selection, as the source's `longPressEnabled`.
            const options = {
                accepts: (event: Event): boolean => {
                    const kind = classifyTarget(event.target, el).kind;
                    return event instanceof KeyboardEvent ? kind === 'row' : kind === 'row' || kind === 'content';
                },
                onPhase: (d: PressDetail): void => {
                    if (d.phase === 'start') {
                        touchArmed = d.pointerType === 'touch' && itemPolicy(pcOf(ctx()), key).longPressEnabled;
                        tree.send({ type: 'PRESS_START', key, pointerType: d.pointerType, keyName: d.key, mods: modsOf(d) });
                    } else if (d.phase === 'end') touchArmed = false;
                    else if (d.phase === 'up' && d.pointerType === 'keyboard') tree.send({ type: 'PRESS_KEY', key, keyName: d.key ?? '', mods: modsOf(d) });
                },
                onActivate: (d: ActivationDetail): void => {
                    tree.send({ type: 'PRESS_CLICK', key, pointerType: d.pointerType, mods: modsOf(d.originalEvent), event: d.originalEvent });
                },
                ...(policy.longPressEnabled ? { longPress: { pointerTypes: ['touch' as PointerKind], threshold: LONG_PRESS_MS, onLongPress: () => tree.send({ type: 'LONG_PRESS', key }) } } : {}),
            };
            if (!binding.press) binding.press = attachPress(el, binding.scope, options);
            else binding.press.update(options);
        }
    }

    /** The keys a drag from `key` carries: the selection when the row is selected, otherwise the row alone (source useDraggableCollection). */
    function keysForDrag(c: TContext, key: string): ReadonlySet<string> {
        const p = pcOf(c);
        if (!isSelected(p, key)) return new Set([key]);
        return new Set(c.derived.structure.rows.map((row) => row.key).filter((k) => isVisible(c.derived, k) && isSelected(p, k)));
    }

    /** The visible rows in document order: the keys drop targets and the drag handles range over. */
    function visibleOrder(c: TContext): string[] {
        return visibleRows(c.derived).map((row) => row.key);
    }

    /** Whether the row for `key` is in this tree now, visible and attached (decision 35: a stale target is refused). An unmounted row is not attached. */
    function presentNow(c: TContext, key: string): boolean {
        const row = c.derived.structure.byKey.get(key);
        return !!row && isVisible(c.derived, key) && !!row.el && root.contains(row.el);
    }

    /** Register, update or remove the drag sources and the drop target to match the current options and rows (decision 35). */
    function reconcileDnd(c: TContext): void {
        const dnd = c.options.dragAndDrop;
        const draggable = !!dnd && typeof dnd.getItems === 'function' && !dnd.disabled;
        const pc = pcOf(c);
        // A row is draggable while it is visible and not disabled, as a row that cannot be pressed cannot be dragged.
        const rows = draggable
            ? c.derived.structure.rows.filter((row): row is TreeRow & { el: HTMLElement } => isVisible(c.derived, row.key) && !isInert(pc, row.key) && row.el !== null)
            : [];
        const wanted = new Set(rows.map((row) => row.key));
        for (const [key, source] of [...sources]) {
            const row = c.derived.structure.byKey.get(key);
            if (!wanted.has(key) || !row || row.el !== source.element) {
                source.handle.destroy();
                sources.delete(key);
            }
        }
        for (const row of rows) {
            const { el, key } = row;
            const startKeys = itemPolicy(pc, key).hasAction ? 'Alt+Enter' : 'Enter';
            // A drag of several rows is described with the count, as grid list does (its sourceSpec 1503-1511). The tree has no handle.
            const count = keysForDrag(ctx(), key).size;
            const sig = `${startKeys}|${announcer ? 1 : 0}|${count > 1 ? count : 0}`;
            const existing = sources.get(key);
            if (existing && existing.sig === sig) continue;
            const messages = dndMessagesFor(localeOf(root), undefined);
            const messageOverrides: Partial<DndMessages> =
                count > 1 ? { dragDescriptionKeyboard: formatMessage(messages.dragSelectedKeyboard, { count }, localeOf(root)), dragDescriptionKeyboardAlt: formatMessage(messages.dragSelectedKeyboardAlt, { count }, localeOf(root)) } : {};
            const spec: DragSourceSpec = {
                element: el,
                disabled: !!dnd?.disabled,
                ...(announcer ? { announcer } : {}),
                messages: messageOverrides,
                getItems: () => (ctx().options.dragAndDrop?.getItems ? [...(ctx().options.dragAndDrop?.getItems?.(keysForDrag(ctx(), key)) ?? [])] : []),
                ...(dnd?.getAllowedDropOperations ? { getAllowedDropOperations: () => [...(ctx().options.dragAndDrop?.getAllowedDropOperations?.() ?? ['move', 'copy', 'link'])] } : {}),
                keys: () => keysForDrag(ctx(), key),
                collection: root,
                draggedElements: () => [...keysForDrag(ctx(), key)].map((k) => ctx().derived.structure.byKey.get(k)?.el).filter((x): x is HTMLElement => !!x),
                startKeys,
                onDragStart: (detail) => ctx().options.raw.onDragStart?.({ ...detail, key, element: el, keys: detail.keys ?? keysForDrag(ctx(), key) }),
                onDragMove: (detail) => ctx().options.raw.onDragMove?.({ ...detail, key, element: el, keys: detail.keys ?? keysForDrag(ctx(), key) }),
                onDragEnd: (detail) => ctx().options.raw.onDragEnd?.({ ...detail, key, element: el, keys: detail.keys ?? new Set([key]) }),
            };
            if (existing) {
                existing.handle.update(spec);
                existing.sig = sig;
            } else sources.set(key, { element: el, handle: registerDragSource(life, spec), sig });
        }
        const routes = dnd?.routes ?? [];
        if (dnd && routes.length > 0) {
            const sig = `${dnd.disabled}|${dnd.acceptedDragTypes === 'all' ? 'all' : String(dnd.acceptedDragTypes)}|${dnd.dropActivateDelay}|${Boolean(dnd.shouldAcceptItemDrop)}|${announcer ? 1 : 0}`;
            if (!targetHandle) {
                targetHandle = registerDropTarget(life, targetSpec());
                targetSig = sig;
            } else if (targetSig !== sig) {
                targetHandle.update(targetSpec());
                targetSig = sig;
            }
        } else if (targetHandle) {
            targetHandle.destroy();
            targetHandle = null;
            targetSig = '';
        }
    }

    /** The label a drop target is announced with, from the shared drag and drop messages (decision 35). */
    function labelFor(target: DropTarget): string {
        const c = ctx();
        const m = dndMessagesFor(localeOf(root), undefined);
        const locale = localeOf(root);
        const text = (k: string): string => labelOf(c.derived.structure.byKey.get(k)) || k;
        if (target.type === 'root') return m.dropOnRoot;
        const order = visibleOrder(c);
        const at = order.indexOf(target.key);
        if (target.dropPosition === 'on') return formatMessage(m.dropOnItem, { itemText: text(target.key) }, locale);
        if (target.dropPosition === 'before') {
            const previous = at > 0 ? (order[at - 1] as string) : null;
            return previous === null
                ? formatMessage(m.insertBefore, { itemText: text(target.key) }, locale)
                : formatMessage(m.insertBetween, { beforeItemText: text(previous), afterItemText: text(target.key) }, locale);
        }
        const next = at >= 0 && at < order.length - 1 ? (order[at + 1] as string) : null;
        return next === null
            ? formatMessage(m.insertAfter, { itemText: text(target.key) }, locale)
            : formatMessage(m.insertBetween, { beforeItemText: text(target.key), afterItemText: text(next) }, locale);
    }

    /** The drop target spec for the tree root (decision 35). The shared module owns the drag session; the tree owns eligibility and the request. */
    function targetSpec(): DropTargetSpec {
        const c = ctx();
        const dnd = c.options.dragAndDrop;
        const dropCtx = () => ({ dragAndDrop: ctx().options.dragAndDrop, snapshot: pcOf(ctx()).snapshot });
        const raw = () => ctx().options.raw;
        return {
            element: root,
            disabled: !!dnd?.disabled,
            ...(announcer ? { announcer } : {}),
            acceptedDragTypes: dnd?.acceptedDragTypes ?? 'all',
            getDropOperation: (types, allowed, target) => {
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                const keys = internal ? info.keys : null;
                // Decision 35: a cycle is never eligible, whatever the routes say.
                if (wouldCycle(ctx().derived, target, keys)) return 'cancel';
                return eligibleDropOperation(dropCtx(), types, allowed, target, { isInternal: internal, keys });
            },
            ...(dnd?.shouldAcceptItemDrop ? { acceptsItemDrop: (target, types) => ctx().options.dragAndDrop?.shouldAcceptItemDrop?.(target, types) ?? true } : {}),
            ...(dnd?.dropActivateDelay !== undefined ? { dropActivateDelay: dnd.dropActivateDelay } : {}),
            collection: {
                targets: () => dropTargets(visibleOrder(ctx())),
                has: (t) => t.type === 'root' || presentNow(ctx(), t.key),
                reveal: (t) => (t.type === 'root' ? root : (elementOf(t.key) ?? null)),
                label: labelFor,
                orientation: 'vertical',
                targetAtPoint: (x, y, isValid) => {
                    const cc = ctx();
                    const target = dropTargetAtPoint(
                        visibleOrder(cc),
                        (k) => cc.derived.structure.byKey.get(k)?.el?.getBoundingClientRect() ?? null,
                        x,
                        y,
                        isValid,
                        'stack',
                        'vertical',
                        directionOf(root),
                    );
                    if (isValid(target)) return target;
                    return isValid({ type: 'root' }) ? { type: 'root' } : null;
                },
                initialTarget: (_types, isValid) => {
                    // The source's keyboard entry: after the focused row, or after the last selected row (useDroppableCollection).
                    const cc = ctx();
                    const p = pcOf(cc);
                    const order = visibleOrder(cc);
                    let key = cc.focusedKey;
                    let position: 'before' | 'after' = 'after';
                    if (key !== null && isSelected(p, key)) {
                        const selected = order.filter((k) => isSelected(p, k));
                        if (selected.length > 1 && selected[0] === key) position = 'before';
                        else key = selected.at(-1) ?? key;
                    }
                    if (key === null) key = order.filter((k) => isSelected(p, k)).at(-1) ?? null;
                    if (key === null) return null;
                    const target: DropTarget = { type: 'item', key, dropPosition: position };
                    return isValid(target) ? target : null;
                },
            },
            onDropEnter: (detail) => raw().onDropEnter?.(detail),
            onDropMove: (detail) => raw().onDropMove?.(detail),
            onDropExit: (detail) => raw().onDropExit?.(detail),
            onDropActivate: (detail) => {
                expandOnDropHover(detail.target);
                raw().onDropActivate?.(detail);
            },
            onDrop: (incoming) => {
                const cc = ctx();
                const info = dragSession();
                const internal = info.active && !!info.source && root.contains(info.source);
                const request = internal && !incoming.isInternal ? { ...incoming, isInternal: true, keys: info.keys } : incoming;
                // Decision 35: a stale target, or a cycle, is refused before the host hears of it. The tree changes no DOM.
                if (request.target.type === 'item' && !presentNow(cc, request.target.key)) return false;
                if (wouldCycle(cc.derived, request.target, request.keys)) return false;
                const handlers: DropHandlers = {};
                const noop = (): void => undefined;
                const names: Record<DropRoute, keyof DropHandlers> = { drop: 'onDrop', reorder: 'onReorder', move: 'onMove', insert: 'onInsert', itemDrop: 'onItemDrop', rootDrop: 'onRootDrop' };
                for (const route of cc.options.dragAndDrop?.routes ?? []) handlers[names[route]] = noop;
                const parent = request.target.type === 'item' ? sameParent(pcOf(cc).snapshot, request.target, request.keys) : true;
                const route = routeDrop(request, handlers, parent);
                if (route === null) return false;
                const verdict = raw().onDrop?.({ ...request, route }) !== false;
                if (verdict && info.mode === 'keyboard') restoreFocusAfterDrop(request.keys);
                return verdict;
            },
        };
    }

    /**
     * After a keyboard drop, focus should stay with the dragged row. The drag module moves focus to the drop target, and the
     * host's move can take it out of the tree, so once the move has had a turn the first dragged row takes focus back, if it
     * is still in the tree. This follows grid-list, which hands focus to the moved item.
     */
    function restoreFocusAfterDrop(keys: ReadonlySet<string> | null): void {
        const first = keys ? [...keys][0] : undefined;
        if (first === undefined) return;
        life.timeout(() => {
            if (presentNow(ctx(), first)) tree.send({ type: 'FOCUS_KEY', key: first, preventScroll: false });
        }, 50);
    }

    /** Decision 35: a collapsed branch under a dragged item opens, as the source's onDropActivate does. */
    function expandOnDropHover(target: DropTarget): void {
        if (target.type !== 'item' || target.dropPosition !== 'on') return;
        const c = ctx();
        if (!isBranch(c.derived, target.key) || c.expanded.has(target.key)) return;
        const info = dragSession();
        tree.send({ type: 'EXPAND', key: target.key, expand: true, reason: info.modality === 'keyboard' ? 'keyboard' : 'pointer' });
    }

    const tree: MachineOwner<TState, TContext, TEvent> = createOwner(
        treeMachine,
        {
            state: 'idle',
            context: {
                options: first,
                controlledSelection,
                controlledExpansion,
                selection: { selection: first.selectedKeys ?? first.defaultSelectedKeys, anchor: null, current: null },
                expanded: first.expandedKeys ?? first.defaultExpandedKeys,
                derived: derive(structure, first.expandedKeys ?? first.defaultExpandedKeys),
                focusedKey: null,
                remembered: false,
                behavior: first.selectionBehavior,
                pressStart: null,
                selectionRequest: null,
                expansionRequest: null,
                serial: 0,
            },
        },
        {
            owner: 'tree',
            commit(next) {
                if (next.state === 'destroyed') return;
                syncAnnouncer();
                syncRetained(next.context);
                syncMountObserver(next.context);
                handOffFocus(next.context);
                project(next.context);
                bindRows(next.context);
                reconcileDnd(next.context);
                syncLoaders(next.context);
            },
            run(effect, self) {
                const c = self.snapshot.context;
                switch (effect.type) {
                    case 'scan':
                        scan();
                        return;
                    case 'focus':
                        focusRow(effect.key, effect.preventScroll);
                        return;
                    case 'selectionRequest': {
                        const request: TreeSelectionRequest = { value: effect.value, reason: effect.reason, ...(effect.event ? { originalEvent: effect.event } : {}) };
                        const verdict = c.options.raw.onSelectionChange?.(request);
                        self.send({ type: 'REQUEST_DONE', serial: effect.serial, accepted: verdict !== false });
                        return;
                    }
                    case 'selectionCommit': {
                        const change: TreeSelectionChange = { value: effect.value, reason: effect.reason };
                        c.options.raw.onSelectionCommit?.(change);
                        return;
                    }
                    case 'expansionRequest': {
                        const request: TreeExpansionRequest = { value: effect.value, key: effect.key, reason: effect.reason, ...(effect.event ? { originalEvent: effect.event } : {}) };
                        const verdict = c.options.raw.onExpandedChange?.(request);
                        self.send({ type: 'EXPAND_DONE', serial: effect.serial, accepted: verdict !== false });
                        return;
                    }
                    case 'expansionCommit': {
                        const change: TreeExpansionChange = { value: effect.value, key: effect.key, reason: effect.reason };
                        c.options.raw.onExpandedCommit?.(change);
                        return;
                    }
                    case 'action': {
                        const element = c.derived.structure.byKey.get(effect.key)?.el;
                        if (!element) return;
                        const detail: TreeActionDetail = { key: effect.key, reason: effect.reason, element };
                        c.options.raw.onAction?.(detail);
                        return;
                    }
                    case 'reportError':
                        reportFailure(root, new Error(effect.message));
                        return;
                    case 'release':
                        releaseAll();
                        return;
                }
            },
        },
    );

    // -- machine M: one owner per load-more part (decision 32, D-32a) ------------------
    /** A loader owner for one load-more part. Each part keeps grid-list's single-flight rule for itself. */
    function makeLoader(): MachineOwner<MState, MContext, MEvent> {
        let sentinel: SentinelHandle | null = null;
        const owner: MachineOwner<MState, MContext, MEvent> = createOwner(
            loaderMachine,
            { state: 'off', context: { element: null, loading: false, scrollOffset: 1, level: 1, epoch: 0, visible: false, signature: '' } },
            {
                owner: 'tree',
                commit(next) {
                    const el = next.context.element;
                    if (!el || next.state === 'destroyed') return;
                    life.attr(el, 'data-ui-activity', next.context.loading ? 'loading' : 'idle');
                    // The row shows only while the host loads and the part has content (decision 32, as grid-list 6.12).
                    const content = (el.textContent ?? '').trim() !== '' || el.children.length > 0;
                    const cell = owned<HTMLElement>(el, CELL)[0];
                    if (next.context.loading && content) {
                        life.attr(el, 'role', 'row');
                        life.attr(el, 'aria-level', String(next.context.level));
                        if (cell) life.attr(cell, 'role', 'gridcell');
                    } else {
                        life.restoreAttrs(el, ['role', 'aria-level']);
                        if (cell) life.restoreAttrs(cell, ['role']);
                    }
                },
                run(effect) {
                    const c = owner.snapshot.context;
                    switch (effect.type) {
                        case 'observe': {
                            sentinel?.destroy();
                            sentinel = null;
                            if (!c.element) return;
                            const epoch = c.epoch;
                            sentinel = observeSentinel(life, c.element, { scrollOffset: c.scrollOffset, onChange: (visible) => owner.send({ type: 'INTERSECT', visible, epoch }) });
                            return;
                        }
                        case 'unobserve':
                            sentinel?.destroy();
                            sentinel = null;
                            if (effect.element) {
                                life.restoreAttrs(effect.element, ['data-ui-activity', 'role', 'aria-level']);
                                const cell = owned<HTMLElement>(effect.element, CELL)[0];
                                if (cell) life.restoreAttrs(cell, ['role']);
                            }
                            return;
                        case 'emit':
                            if (c.element) ctx().options.raw.onLoadMore?.({ reason: 'sentinel' }, c.element);
                            return;
                        case 'release':
                            sentinel?.destroy();
                            sentinel = null;
                            return;
                    }
                },
            },
        );
        return owner;
    }

    /** The loader owners follow the load-more parts of the structure: one per owner key, created and stopped as the parts come and go. */
    function syncLoaders(c: TContext): void {
        const signature = visibleOrder(c).join('\u0001');
        const wanted = new Map<string, TreeLoadMore>();
        for (const part of c.derived.structure.loadMores) wanted.set(part.owner ?? '', part);
        for (const [key, owner] of [...loaders]) {
            if (wanted.has(key)) continue;
            owner.send({ type: 'PART', element: null });
            owner.send({ type: 'DESTROY' });
            owner.stop();
            loaders.delete(key);
        }
        for (const [key, part] of wanted) {
            let owner = loaders.get(key);
            if (!owner) {
                owner = makeLoader();
                loaders.set(key, owner);
            }
            owner.send({ type: 'PART', element: part.el });
            owner.send({ type: 'OPTIONS', loading: c.options.loading, scrollOffset: c.options.scrollOffset, level: loadMoreLevel(c.derived, part.el) });
            owner.send({ type: 'KEYS', signature });
        }
    }

    /** The status part, and the announcer that writes into it (decision 35). The tree never creates a live region. */
    function syncAnnouncer(): void {
        const el = owned<HTMLElement>(root, STATUS)[0] ?? null;
        if (el === announcerEl) return;
        if (announcerEl) life.restoreAttrs(announcerEl, ['role', 'aria-live', 'aria-atomic']);
        announcerEl = el;
        announcer = el ? Object.assign(createAnnouncer(life, el), { region: el }) : null;
    }

    /**
     * The source's retained keys: the focused row stays mounted while the window moves (decision 37, VIRTUALIZER-111). It is
     * re-applied on every commit, so a virtualizer that is attached after the tree still learns which row to keep.
     */
    function syncRetained(c: TContext): void {
        const source = c.options.source;
        if (!source?.retain) return;
        source.retain(c.focusedKey === null ? [] : [c.focusedKey]);
    }

    /** Observe the mounts of a virtualised tree, so a row the virtualizer mounts or unmounts is read on the next task (decision 37). */
    function syncMountObserver(c: TContext): void {
        if (!c.options.source) {
            mountObserver?.disconnect();
            mountObserver = null;
            return;
        }
        if (mountObserver) return;
        const observer = new MutationObserver(() => {
            if (tree.alive && ctx().options.source) scan();
        });
        life.observe(observer);
        observer.observe(root, { childList: true, subtree: true });
        mountObserver = observer;
    }

    function releaseAll(): void {
        for (const binding of bindings.values()) {
            binding.press?.destroy();
            binding.scope.destroy();
        }
        bindings.clear();
        for (const source of sources.values()) source.handle.destroy();
        sources.clear();
        targetHandle?.destroy();
        targetHandle = null;
        for (const owner of loaders.values()) {
            owner.send({ type: 'DESTROY' });
            owner.stop();
        }
        loaders.clear();
        mountObserver?.disconnect();
        mountObserver = null;
        announcer = null;
        tree.stop();
        life.destroy();
    }

    /** Re-read the page. A read that fails is reported, and the last good structure stays in place. */
    function scan(): void {
        try {
            const next = readTree(root, ctx().options.source);
            const activeInside = doc.activeElement !== null && root.contains(doc.activeElement);
            tree.send({ type: 'COLLECTION', structure: next, activeInside });
        } catch (error: unknown) {
            reportFailure(root, error);
        }
    }

    // -- DOM listeners: read the page and report to the machine ------------------------
    life.listen(
        root,
        'pointerdown',
        (event) => {
            lastPointer = (event as PointerEvent).pointerType;
        },
        true,
    );

    life.listen(root, 'focusin', (event) => {
        const e = event as FocusEvent;
        const keyboard = modality() === 'keyboard';
        const related = e.relatedTarget as Node | null;
        // The source's entry rule reads whether focus came from after the collection (useSelectableCollection 500-504).
        const backward = related !== null && !!(root.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (e.target === root) {
            tree.send({ type: 'FOCUS_IN', target: 'root', key: null, keyboard, backward });
            return;
        }
        const row = e.target instanceof Element ? rowOfNode(e.target) : null;
        if (!row) return;
        if (e.target === row.el) {
            tree.send({ type: 'FOCUS_IN', target: 'row', key: row.key, keyboard, backward });
            // A child-focus row (decision 13) passes focus on to its first tabbable child.
            if (row.focusChild && !(related && row.el.contains(related))) tabbableChildren(row.el)[0]?.focus({ preventScroll: true });
            return;
        }
        tree.send({ type: 'FOCUS_IN', target: 'child', key: row.key, keyboard, backward });
    });

    // Decision 36 and the text rule of grid-list: a native drag from a touch long press is refused, and a text drag from an
    // input inside a row belongs to the browser, so the row's drag source does not see it.
    life.listen(
        root,
        'dragstart',
        (event) => {
            if (touchArmed && lastPointer === 'touch') {
                event.preventDefault();
                return;
            }
            const target = event.target;
            const row = target instanceof Element && target !== root ? rowOfNode(target) : null;
            if (!row || target === row.el || !(target instanceof HTMLElement)) return;
            const textEntry = target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TEXT_INPUT_TYPES.includes(target.type)) || target.isContentEditable;
            if (textEntry) event.stopPropagation();
        },
        true,
    );

    life.listen(root, 'focusout', (event) => {
        const related = (event as FocusEvent).relatedTarget as Node | null;
        tree.send({ type: 'FOCUS_OUT', leaving: !related || !root.contains(related) });
    });

    life.listen(root, 'mousedown', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        // Decision 9: a toggle does not take focus on press. Decision 13: a disabled row is not pressable.
        if (target.closest(TOGGLE) && root.contains(target)) {
            event.preventDefault();
            return;
        }
        const row = rowOfNode(target);
        if (row && isInert(pcOf(ctx()), row.key)) event.preventDefault();
    });

    life.listen(root, 'click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const toggle = target.closest(TOGGLE);
        if (!toggle) return;
        const row = rowOfNode(toggle);
        if (!row) return;
        tree.send({ type: 'TOGGLE', key: row.key, reason: modality() === 'keyboard' ? 'keyboard' : 'pointer', event });
    });

    life.listen(root, 'dblclick', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const row = rowOfNode(target);
        if (!row || lastPointer !== 'mouse') return;
        const kind = classifyTarget(target, row.el).kind;
        if (kind === 'interactive' || kind === 'nested') return;
        if (!itemPolicy(pcOf(ctx()), row.key).hasSecondaryAction) return;
        event.preventDefault();
        tree.send({ type: 'DOUBLE_CLICK', key: row.key, mods: modsOf(event as MouseEvent), event });
    });

    /**
     * Page keys (decision 14): the row a page key lands on is requested like an arrow move, so Shift extends the selection and the
     * replace behaviour selects it. Nothing happens when the layout has no extent for the start row (the source returns null there).
     */
    function pageMove(from: string, down: boolean, e: KeyboardEvent): void {
        const target = pageTargetFrom(from, down);
        if (target === null) return;
        tree.send({ type: 'NAVIGATE', target, homeEnd: false, mods: modsOf(e) });
    }

    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing || e.keyCode === 229) return;
        const c = ctx();
        const arrow = c.options.keyboardNavigationBehavior === 'arrow';
        const rtl = directionOf(root) === 'rtl';
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
        const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
        const key = e.key;
        const consume = (): void => {
            e.preventDefault();
            e.stopPropagation();
        };

        // Where the key came from: the tree itself, a row, or a control inside a row.
        let row: (TreeRow & { el: HTMLElement }) | null = null;
        let control: HTMLElement | null = null;
        let fromChild = false;
        if (e.target !== root) {
            if (!(e.target instanceof HTMLElement)) return;
            row = rowOfNode(e.target);
            if (!row) return;
            if (e.target !== row.el) {
                const cls = classifyTarget(e.target, row.el);
                if (cls.kind !== 'interactive') return;
                control = cls.control;
                fromChild = true;
            }
        }

        if (fromChild && row && control) {
            // Tab mode leaves a row's keys to its content, except the arrow keys of a row that allows arrow navigation (decision 38).
            if (!arrow && row.arrowNavigation) {
                tabChildArrows(row, e, expandKey, collapseKey);
                return;
            }
            // Tab mode leaves a row's keys to its content. Arrow mode leaves the control the keys it owns.
            if (!arrow || controlOwnsKey(control, e, arrow)) return;
            if (key === 'PageDown' || key === 'PageUp') {
                consume();
                pageMove(row.key, key === 'PageDown', e);
                return;
            }
            if (key === 'ArrowLeft' || key === 'ArrowRight') {
                consume();
                moveWithin(row, e.target as HTMLElement, key === expandKey);
                return;
            }
            if (key === 'ArrowUp' || key === 'ArrowDown') {
                if (e.altKey) return;
                consume();
                tree.send({ type: 'NAVIGATE', target: moveTarget(row.key, key === 'ArrowDown' ? 'next' : 'previous'), homeEnd: false, mods: modsOf(e) });
                return;
            }
            if (key === 'Home' || key === 'End') {
                consume();
                tree.send({ type: 'NAVIGATE', target: moveTarget(row.key, key === 'Home' ? 'first' : 'last'), homeEnd: true, mods: modsOf(e) });
                return;
            }
        } else if (row && !fromChild) {
            // The row itself: expansion keys first (decision 6 and 33), then the arrow ring (decision 16).
            const d = c.derived;
            const pc = pcOf(c);
            if (key === expandKey) {
                if (isBranch(d, row.key) && !c.expanded.has(row.key)) {
                    consume();
                    tree.send({ type: 'EXPAND', key: row.key, expand: true, reason: 'keyboard', event: e });
                    return;
                }
                if (isBranch(d, row.key)) {
                    const child = firstVisibleChild(d, row.key, (k) => navigableIn(pc, k));
                    if (child) {
                        consume();
                        focusRow(child.key, false);
                        return;
                    }
                }
                if (arrow) {
                    consume();
                    moveWithin(row, row.el, true);
                    return;
                }
            }
            if (key === collapseKey) {
                if (isBranch(d, row.key) && c.expanded.has(row.key)) {
                    consume();
                    tree.send({ type: 'EXPAND', key: row.key, expand: false, reason: 'keyboard', event: e });
                    return;
                }
                // Decision 7: a leaf or a collapsed row moves focus to its parent row.
                const parent = row.owner === null ? undefined : d.structure.byKey.get(row.owner);
                if (parent && navigableIn(pc, parent.key)) {
                    consume();
                    focusRow(parent.key, false);
                    return;
                }
                if (arrow) {
                    consume();
                    moveWithin(row, row.el, false);
                    return;
                }
            }
        }

        if (row && !fromChild && (key === 'PageDown' || key === 'PageUp')) {
            consume();
            pageMove(row.key, key === 'PageDown', e);
            return;
        }
        // Vertical and end keys move between rows, from the row or the tree itself. A child's own vertical keys were handled above.
        const vertical = key === 'ArrowUp' || key === 'ArrowDown';
        const end = key === 'Home' || key === 'End';
        if (vertical || end) {
            consume();
            const move = end ? (key === 'Home' ? 'first' : 'last') : key === 'ArrowDown' ? 'next' : 'previous';
            tree.send({ type: 'NAVIGATE', target: moveTarget(row?.key ?? null, move), homeEnd: end, mods: modsOf(e) });
            return;
        }
        // A press that the row handles must not scroll the page (decision 11, Space is never an action).
        if (row && !fromChild && (key === ' ' || key === 'Enter') && itemPolicy(pcOf(c), row.key).pressable) e.preventDefault();
        if (key === 'Escape') {
            consume();
            tree.send({ type: 'ESCAPE', event: e });
            return;
        }
        if ((key === 'a' || key === 'A') && isControlModifier(e) && !e.altKey) {
            consume();
            tree.send({ type: 'SELECT_ALL' });
            return;
        }
        if (key.length === 1 && key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            // Typeahead (decision 15) over the visible navigable rows.
            const keys = navigableKeys(c);
            const labels = keys.map((k) => labelOf(c.derived.structure.byKey.get(k)));
            const hit = typeahead.search(key, labels, row ? keys.indexOf(row.key) : -1, () => true);
            if (hit !== -1) {
                consume();
                tree.send({ type: 'TYPE', target: keys[hit] ?? null });
            }
        }
    });

    const handle: TreeHandle = {
        update(next) {
            if (!tree.alive) return;
            if ((next.selectedKeys !== undefined) !== controlledSelection) throw new Error('Tree selection cannot switch between controlled and uncontrolled');
            if ((next.expandedKeys !== undefined) !== controlledExpansion) throw new Error('Tree expansion cannot switch between controlled and uncontrolled');
            tree.send({ type: 'UPDATE', options: normalise(next) });
        },
        refresh() {
            if (tree.alive) tree.send({ type: 'REFRESH' });
        },
        destroy() {
            if (tree.alive) tree.send({ type: 'DESTROY' });
        },
        focusKey(key, options) {
            if (!tree.alive) return false;
            return tree.send({ type: 'FOCUS_KEY', key, preventScroll: options?.preventScroll ?? false }).kind === 'accepted';
        },
        setStop(key) {
            if (!tree.alive) return false;
            return tree.send({ type: 'SET_STOP', key }).kind === 'accepted';
        },
        get selectedKeys() {
            return orderValue(ctx(), ctx().selection.selection);
        },
        get expandedKeys() {
            return [...ctx().expanded];
        },
    };

    try {
        tree.send({ type: 'UPDATE', options: first });
    } catch (error: unknown) {
        tree.stop();
        life.destroy();
        throw error;
    }
    return handle;
}
