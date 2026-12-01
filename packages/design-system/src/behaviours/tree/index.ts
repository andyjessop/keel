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
 */
import { CollectionError, type Selection, type SelectionMode } from '../../internal/collection';
import {
    clearAfter,
    interpretPress,
    isInert,
    isSelectable,
    isSelected,
    itemPolicy,
    type Modifiers,
    type PointerKind,
    type PolicyContext,
    type PressConfig,
    resolveSelect,
    selectAllAfter,
    selectionAfter,
    type SelectionState,
} from '../../internal/collection-model';
import { boundaryOf, generateId, type LifetimeControls, lifetime, owned } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { observeModality } from '../../internal/modality';
import { accept, createOwner, defineMachine, type MachineOwner, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { attachPress, type ActivationDetail, type PressDetail, type PressHandle } from '../../internal/press';
import { createTypeahead, directionOf, isControlModifier, isNonContiguousModifier, textLabel } from '../../internal/navigation';
import { projectTokens } from '../../internal/state';
import {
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
    modelSnapshot,
    normalise,
    type Norm,
    policyOf,
    readStructure,
    reconcileFocus,
    siblingSets,
    type Structure,
    tabbableChildren,
    TOGGLE,
    type TreeRow,
    ringItems,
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
} from './types';

export type * from './types';

/** Decision 11: the source press rules with no press-up path, since the tree has no `shouldSelectOnPressUp`. */
const PRESS: PressConfig = { pressUp: false, differentOrigin: false };

// ---------------------------------------------------------------------------
// The machine
// ---------------------------------------------------------------------------

type TState = 'idle' | 'focused' | 'destroyed';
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
    | { type: 'FOCUS_IN'; target: 'root' | 'row' | 'child'; key: string | null; keyboard: boolean }
    | { type: 'FOCUS_OUT'; leaving: boolean }
    | { type: 'PRESS_START'; key: string; pointerType: PointerKind; keyName: string | undefined; mods: Modifiers }
    | { type: 'PRESS_KEY'; key: string; keyName: string; mods: Modifiers; event?: Event }
    | { type: 'PRESS_CLICK'; key: string; pointerType: PointerKind; mods: Modifiers; event?: Event }
    | { type: 'DOUBLE_CLICK'; key: string; mods: Modifiers; event?: Event }
    | { type: 'TOGGLE'; key: string; reason: TreeExpansionReason; event?: Event }
    | { type: 'EXPAND'; key: string; expand: boolean; reason: TreeExpansionReason; event?: Event }
    | { type: 'NAVIGATE'; target: string | null; homeEnd: boolean; mods: Modifiers }
    | { type: 'TYPE'; target: string | null }
    | { type: 'SELECT_ALL' }
    | { type: 'ESCAPE'; event?: Event }
    | { type: 'FOCUS_KEY'; key: string; preventScroll: boolean }
    | { type: 'REQUEST_DONE'; serial: number; accepted: boolean }
    | { type: 'EXPAND_DONE'; serial: number; accepted: boolean }
    | { type: 'DESTROY' };

type TEffect =
    | { type: 'scan' }
    | { type: 'bind' }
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

/** The policy the shared rules see now, built from the derived structure, so it matches what the controller last read. */
function pcOf(c: TContext): PolicyContext {
    return policyOf(c.options, c.selection.selection, modelSnapshot(c.derived, c.options.selectionMode, c.options.actions));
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

/** The key that focus enters on: the focused row when still navigable, else the first selected one, else the first one. */
function entryKey(c: TContext): string | null {
    const pc = pcOf(c);
    if (c.focusedKey !== null && navigableIn(pc, c.focusedKey)) return c.focusedKey;
    const keys = navigableKeys(c);
    return keys.find((key) => isSelected(pc, key)) ?? keys[0] ?? null;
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
    const pc = policyOf(c.options, c.selection.selection, modelSnapshot(derived, c.options.selectionMode, c.options.actions));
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

const treeMachine = defineMachine<TState, TContext, TEvent, TEffect>({
    id: treeMachineId,
    states: ['idle', 'focused', 'destroyed'],
    on: {},
    any: {
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept<TState, TContext, TEffect>('destroyed', s.context, { type: 'release' })),
        UPDATE: (s, e) => {
            const c = s.context;
            const o = e.options;
            let next: TContext = { ...c, options: o };
            if (c.controlledSelection) next = { ...next, selection: { selection: o.selectedKeys ?? new Set<string>(), anchor: null, current: null } };
            if (o.selectionMode !== c.options.selectionMode) next = { ...next, selection: { ...next.selection, anchor: null, current: null } };
            const expanded = c.controlledExpansion ? (o.expandedKeys ?? new Set<string>()) : c.expanded;
            return accept<TState, TContext, TEffect>(s.state, rederive(next, next.derived.structure, expanded), { type: 'scan' });
        },
        REFRESH: (s) => accept<TState, TContext, TEffect>(s.state, s.context, { type: 'scan' }),
        COLLECTION: (s, e) => {
            const next = rederive(s.context, e.structure, s.context.expanded);
            return accept<TState, TContext, TEffect>(e.activeInside ? 'focused' : 'idle', next, { type: 'bind' });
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
                const key = entryKey(c);
                if (key === null) return accept<TState, TContext, TEffect>('focused', c);
                const next: TContext = { ...c, focusedKey: key };
                const focus: TEffect = { type: 'focus', key, preventScroll: false };
                // Decision 20: entering the tree from outside replaces the selection with a row that is not selected.
                if (c.options.selectionBehavior === 'replace' && e.keyboard && !isSelected(pc, key)) {
                    return requestSelection('focused', next, selectionAfter(pc, c.selection, key, 'replace'), 'keyboard', undefined, focus);
                }
                return accept<TState, TContext, TEffect>('focused', next, focus);
            }
            if (e.key === null || !navigableIn(pc, e.key)) return ignore(s, 'not navigable');
            const key = e.key;
            const next: TContext = { ...c, focusedKey: key };
            if (s.state !== 'focused' && e.keyboard && c.options.selectionBehavior === 'replace' && !isSelected(pc, key)) {
                return requestSelection('focused', next, selectionAfter(pc, c.selection, key, 'replace'), 'keyboard', undefined);
            }
            return accept<TState, TContext, TEffect>('focused', next);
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
            const replace = c.options.selectionBehavior === 'replace';
            const multiple = c.options.selectionMode === 'multiple';
            let next = c.selection;
            if (e.homeEnd) {
                if (isControlModifier(e.mods) && e.mods.shiftKey && multiple) next = selectionAfter(pc, next, e.target, 'extend');
                else if (replace) next = selectionAfter(pc, next, e.target, 'replace');
            } else if (e.mods.shiftKey && multiple) next = selectionAfter(pc, next, e.target, 'extend');
            else if (replace && !isNonContiguousModifier(e.mods)) next = selectionAfter(pc, next, e.target, 'replace');
            const moved: TContext = { ...c, focusedKey: e.target };
            return requestSelection(s.state, moved, next, 'keyboard', undefined, { type: 'focus', key: e.target, preventScroll: false });
        },
        TYPE: (s, e) => {
            if (e.target === null) return ignore(s, 'no match');
            return accept<TState, TContext, TEffect>(s.state, { ...s.context, focusedKey: e.target }, { type: 'focus', key: e.target, preventScroll: false });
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
            return accept<TState, TContext, TEffect>('focused', { ...c, focusedKey: e.key }, { type: 'focus', key: e.key, preventScroll: e.preventScroll });
        },
        REQUEST_DONE: (s, e) => {
            const c = s.context;
            const req = c.selectionRequest;
            if (!req || req.serial !== e.serial) return ignore(s, 'stale request');
            // Controlled: the host owns the value and sends it back through `update`. Uncontrolled: an accepted request commits.
            if (!e.accepted || c.controlledSelection) return accept<TState, TContext, TEffect>(s.state, { ...c, selectionRequest: null });
            const next: TContext = { ...c, selection: req.next, selectionRequest: null };
            return accept<TState, TContext, TEffect>(s.state, next, { type: 'selectionCommit', value: req.value, reason: req.reason });
        },
        EXPAND_DONE: (s, e) => {
            const c = s.context;
            const req = c.expansionRequest;
            if (!req || req.serial !== e.serial) return ignore(s, 'stale request');
            if (!e.accepted || c.controlledExpansion) return accept<TState, TContext, TEffect>(s.state, { ...c, expansionRequest: null });
            const next: TContext = { ...rederive(c, c.derived.structure, req.next), expansionRequest: null };
            return accept<TState, TContext, TEffect>(s.state, next, { type: 'expansionCommit', value: [...req.next], key: req.key, reason: req.reason }, { type: 'bind' });
        },
    },
});

// ---------------------------------------------------------------------------
// The attachment
// ---------------------------------------------------------------------------

interface Binding {
    readonly element: HTMLElement;
    readonly scope: ReturnType<LifetimeControls['child']>;
    press: PressHandle | null;
}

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
        structure = readStructure(root, owned, (text) => new CollectionError(text));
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

    /** The row whose element is `node` or contains it, or null when the node is outside this tree's own rows. */
    function rowOfNode(node: Element): TreeRow | null {
        for (let el: Element | null = node; el && el !== root; el = el.parentElement) {
            if (!(el instanceof HTMLElement) || !el.matches(ITEM)) continue;
            if (boundaryOf(el, root) !== root) return null;
            const key = el.getAttribute('data-ui-key');
            const row = key ? ctx().derived.structure.byKey.get(key) : undefined;
            return row && row.el === el ? row : null;
        }
        return null;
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
     * Arrow mode inside a row (decision 16): Right or Left moves across the row's content, returning to
     * the row at the forward end and wrapping to the last item at the backward end, as the source does.
     */
    function moveWithin(row: TreeRow, from: HTMLElement, forward: boolean): void {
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

    /** Focus a row. A child-focus row hands focus to its first tabbable child (decision 13). */
    function focusRow(key: string, preventScroll: boolean): void {
        const row = ctx().derived.structure.byKey.get(key);
        if (!row) return;
        const active = doc.activeElement;
        if (active instanceof Node && active !== row.el && row.el.contains(active)) return;
        if (row.focusChild) {
            const target = tabbableChildren(row.el)[0];
            if (target) {
                target.focus({ preventScroll });
                return;
            }
        }
        row.el.focus({ preventScroll });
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
        if (target && isVisible(c.derived, target.key)) target.el.focus({ preventScroll: true });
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
        const siblings = siblingSets(d);
        for (const row of d.structure.rows) {
            const { el, key } = row;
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

    /** Create, update or remove each row's press (decision 11 and 24: presses that start in a control are the control's). */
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
            const { el, key } = row;
            const policy = itemPolicy(pc, key);
            let binding = bindings.get(key);
            if (!binding) {
                binding = { element: el, scope: life.child(`row:${key}`), press: null };
                bindings.set(key, binding);
            }
            const options = {
                accepts: (event: Event): boolean => {
                    const kind = classifyTarget(event.target, el).kind;
                    return event instanceof KeyboardEvent ? kind === 'row' : kind === 'row' || kind === 'content';
                },
                onPhase: (d: PressDetail): void => {
                    if (d.phase === 'start') tree.send({ type: 'PRESS_START', key, pointerType: d.pointerType, keyName: d.key, mods: modsOf(d) });
                    else if (d.phase === 'up' && d.pointerType === 'keyboard') tree.send({ type: 'PRESS_KEY', key, keyName: d.key ?? '', mods: modsOf(d) });
                },
                onActivate: (d: ActivationDetail): void => {
                    tree.send({ type: 'PRESS_CLICK', key, pointerType: d.pointerType, mods: modsOf(d.originalEvent), event: d.originalEvent });
                },
            };
            if (policy.pressable && !binding.press) binding.press = attachPress(el, binding.scope, options);
            else if (policy.pressable && binding.press) binding.press.update(options);
            else if (!policy.pressable && binding.press) {
                binding.press.destroy();
                binding.press = null;
            }
        }
    }

    function releaseAll(): void {
        for (const binding of bindings.values()) {
            binding.press?.destroy();
            binding.scope.destroy();
        }
        bindings.clear();
        tree.stop();
        life.destroy();
    }

    /** Re-read the page. A read that fails is reported, and the last good structure stays in place. */
    function scan(): void {
        try {
            const next = readStructure(root, owned, (text) => new CollectionError(text));
            const activeInside = doc.activeElement !== null && root.contains(doc.activeElement);
            tree.send({ type: 'COLLECTION', structure: next, activeInside });
        } catch (error: unknown) {
            reportFailure(root, error);
        }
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
                handOffFocus(next.context);
                project(next.context);
            },
            run(effect, self) {
                const c = self.snapshot.context;
                switch (effect.type) {
                    case 'scan':
                        scan();
                        return;
                    case 'bind':
                        bindRows(c);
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
                        const row = c.derived.structure.byKey.get(effect.key);
                        if (!row) return;
                        const detail: TreeActionDetail = { key: effect.key, reason: effect.reason, element: row.el };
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
        if (e.target === root) {
            tree.send({ type: 'FOCUS_IN', target: 'root', key: null, keyboard });
            return;
        }
        const row = e.target instanceof Element ? rowOfNode(e.target) : null;
        if (!row) return;
        if (e.target === row.el) {
            const related = e.relatedTarget as Node | null;
            tree.send({ type: 'FOCUS_IN', target: 'row', key: row.key, keyboard });
            // A child-focus row (decision 13) passes focus on to its first tabbable child.
            if (row.focusChild && !(related && row.el.contains(related))) tabbableChildren(row.el)[0]?.focus({ preventScroll: true });
            return;
        }
        tree.send({ type: 'FOCUS_IN', target: 'child', key: row.key, keyboard });
    });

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
        let row: TreeRow | null = null;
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
            // Tab mode leaves a row's keys to its content. Arrow mode leaves the control the keys it owns.
            if (!arrow || controlOwnsKey(control, e, arrow)) return;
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
                        child.el.focus();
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
                    parent.el.focus();
                    return;
                }
                if (arrow) {
                    consume();
                    moveWithin(row, row.el, false);
                    return;
                }
            }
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
            const labels = keys.map((k) => textLabel(c.derived.structure.byKey.get(k)?.el as HTMLElement));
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
