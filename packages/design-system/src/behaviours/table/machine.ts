/**
 * The Table's flat machines (lesson 10: `defineMachine` and `createOwner`, as grid-list does).
 *
 * Six independent owners, each with its own small state space. None of them touches the
 * DOM in a transition. A transition decides what happens and returns effects; the controller
 * runs those effects, and any DOM fact an effect needs (a width, a row's position, whether
 * a sentinel is visible) comes back as an event.
 *
 *   N  navigation   outside | inside: the single roving focus identity and focus recovery.
 *   S  selection    idle: a committed selection change becomes one host request.
 *   O  sort         idle: a sort request on a sortable column becomes one host request.
 *   R  resize       idle | dragging: one keyboard step, or one pointer session.
 *   X  expansion    idle: one expansion request for a branch row.
 *   L  loader       off | armed | requested: one load-more request per visible cycle.
 */
import { accept, defineMachine, ignore, reject } from '../../internal/machine';
import type { PressReason, SelectionReason, SortDescriptor, SortDirection } from './types';

// ---------------------------------------------------------------------------
// N: navigation
// ---------------------------------------------------------------------------

export type NavState = 'outside' | 'inside' | 'destroyed';
export interface NavContext {
    /** The identity of the focused row and the column ordinal it sits on. */
    readonly id: string | null;
    readonly ordinal: number;
}
export type NavEvent =
    | { type: 'FOCUS'; id: string; ordinal: number }
    | { type: 'LEAVE' }
    | { type: 'MOVE'; id: string; ordinal: number }
    | { type: 'RESTORE' }
    | { type: 'DESTROY' };
export type NavEffect = { type: 'roving' } | { type: 'focus'; id: string; ordinal: number } | { type: 'release' };

export const navigationMachine = defineMachine<NavState, NavContext, NavEvent, NavEffect>({
    id: 'table-navigation',
    states: ['outside', 'inside', 'destroyed'],
    any: {
        DESTROY: (s) =>
            s.state === 'destroyed' ? ignore(s, 'already destroyed') : accept<NavState, NavContext, NavEffect>('destroyed', s.context, { type: 'release' }),
    },
    on: {
        outside: {
            FOCUS: (s, e) => accept<NavState, NavContext, NavEffect>('inside', { id: e.id, ordinal: e.ordinal }, { type: 'roving' }),
            LEAVE: (s) => ignore(s, 'focus is not in the grid'),
            MOVE: (s) => ignore(s, 'a keyboard move needs focus in the grid'),
            RESTORE: (s) => ignore(s, 'focus is not in the grid'),
        },
        inside: {
            FOCUS: (s, e) => accept<NavState, NavContext, NavEffect>('inside', { id: e.id, ordinal: e.ordinal }, { type: 'roving' }),
            LEAVE: (s) => accept<NavState, NavContext, NavEffect>('outside', s.context),
            MOVE: (s, e) => accept<NavState, NavContext, NavEffect>('inside', { id: e.id, ordinal: e.ordinal }, { type: 'roving' }, { type: 'focus', id: e.id, ordinal: e.ordinal }),
            // A host reorder or removal took focus with it. Put it back on the same row identity.
            RESTORE: (s) => {
                if (s.context.id === null) return reject(s, 'no focused row to restore');
                return accept<NavState, NavContext, NavEffect>('inside', s.context, { type: 'focus', id: s.context.id, ordinal: s.context.ordinal });
            },
        },
        destroyed: {},
    },
});

// ---------------------------------------------------------------------------
// S: selection
// ---------------------------------------------------------------------------

/** A computed selection the controller proposes. The keys are `'all'` or a set of row keys. */
export interface SelectionProposal {
    readonly selection: unknown;
    readonly anchor: string | null;
    readonly cursor: string | null;
    readonly value: 'all' | string[];
}
export type SelectionState = 'idle';
export type SelectionEvent = { type: 'CHANGE'; proposal: SelectionProposal; reason: SelectionReason; changed: boolean; event?: Event };
export type SelectionEffect = { type: 'request'; proposal: SelectionProposal; reason: SelectionReason; event?: Event };

export const selectionMachine = defineMachine<SelectionState, Record<string, never>, SelectionEvent, SelectionEffect>({
    id: 'table-selection',
    states: ['idle'],
    on: {
        idle: {
            CHANGE: (s, e) =>
                e.changed
                    ? accept<SelectionState, Record<string, never>, SelectionEffect>('idle', s.context, { type: 'request', proposal: e.proposal, reason: e.reason, event: e.event })
                    : ignore(s, 'selection unchanged'),
        },
    },
});

// ---------------------------------------------------------------------------
// O: sort
// ---------------------------------------------------------------------------

export type SortState = 'idle';
export type SortEvent = { type: 'SORT'; column: string; sortable: boolean; current: SortDescriptor | null; reason: PressReason; event?: Event };
export type SortEffect = { type: 'request'; value: SortDescriptor; reason: PressReason; event?: Event };

/** The next direction: the first request ascends, a repeat on the same column reverses (useTableState.ts:164-172). */
export function nextSort(column: string, current: SortDescriptor | null): SortDescriptor {
    const direction: SortDirection = current?.column === column && current.direction === 'ascending' ? 'descending' : 'ascending';
    return { column, direction };
}

export const sortMachine = defineMachine<SortState, Record<string, never>, SortEvent, SortEffect>({
    id: 'table-sort',
    states: ['idle'],
    on: {
        idle: {
            SORT: (s, e) => {
                if (!e.sortable) return ignore(s, 'the column does not sort');
                return accept<SortState, Record<string, never>, SortEffect>('idle', s.context, { type: 'request', value: nextSort(e.column, e.current), reason: e.reason, event: e.event });
            },
        },
    },
});

// ---------------------------------------------------------------------------
// R: column resize
// ---------------------------------------------------------------------------

export type ResizeState = 'idle' | 'dragging' | 'destroyed';
export interface Bounds {
    readonly min: number;
    readonly max: number;
}
export interface ResizeContext {
    readonly column: string | null;
    readonly pointerId: number | null;
    readonly startX: number;
    readonly startWidth: number;
    readonly width: number;
    readonly sign: 1 | -1;
    readonly bounds: Bounds;
}
const NO_RESIZE: ResizeContext = { column: null, pointerId: null, startX: 0, startWidth: 0, width: 0, sign: 1, bounds: { min: 0, max: Number.POSITIVE_INFINITY } };
export type ResizeEvent =
    | { type: 'STEP'; column: string; from: number; grow: boolean; bounds: Bounds }
    | { type: 'START'; column: string; pointerId: number; startX: number; startWidth: number; sign: 1 | -1; bounds: Bounds }
    | { type: 'MOVE'; pointerId: number; clientX: number }
    | { type: 'RESULT'; width: number; accepted: boolean }
    | { type: 'END'; pointerId: number; cancel: boolean }
    | { type: 'DESTROY' };
export type ResizeEffect =
    | { type: 'resizeStep'; column: string; width: number }
    | { type: 'begin'; column: string; pointerId: number }
    | { type: 'request'; column: string; width: number }
    | { type: 'finish'; column: string; cancel: boolean; width: number; startWidth: number }
    | { type: 'release' };

/** One keyboard step is 10 CSS pixels (useTableColumnResize.ts:285-294). */
export const RESIZE_STEP = 10;

export const resizeMachine = defineMachine<ResizeState, ResizeContext, ResizeEvent, ResizeEffect>({
    id: 'table-resize',
    states: ['idle', 'dragging', 'destroyed'],
    any: {
        DESTROY: (s) =>
            s.state === 'destroyed'
                ? ignore(s, 'already destroyed')
                : accept<ResizeState, ResizeContext, ResizeEffect>('destroyed', NO_RESIZE, ...(s.context.column !== null && s.state === 'dragging' ? [{ type: 'finish' as const, column: s.context.column, cancel: true, width: s.context.startWidth, startWidth: s.context.startWidth }] : []), { type: 'release' }),
    },
    on: {
        idle: {
            STEP: (s, e) => {
                const next = Math.max(e.bounds.min, Math.min(e.bounds.max, e.from + (e.grow ? RESIZE_STEP : -RESIZE_STEP)));
                // A step at a bound emits nothing.
                if (next === e.from) return ignore(s, 'the column is at its bound');
                return accept<ResizeState, ResizeContext, ResizeEffect>('idle', s.context, { type: 'resizeStep', column: e.column, width: next });
            },
            START: (s, e) => {
                const context: ResizeContext = { column: e.column, pointerId: e.pointerId, startX: e.startX, startWidth: e.startWidth, width: e.startWidth, sign: e.sign, bounds: e.bounds };
                return accept<ResizeState, ResizeContext, ResizeEffect>('dragging', context, { type: 'begin', column: e.column, pointerId: e.pointerId });
            },
            MOVE: (s) => ignore(s, 'no resize is in progress'),
            RESULT: (s) => ignore(s, 'no resize is in progress'),
            END: (s) => ignore(s, 'no resize is in progress'),
        },
        dragging: {
            MOVE: (s, e) => {
                const c = s.context;
                if (e.pointerId !== c.pointerId) return ignore(s, 'another pointer');
                const width = Math.max(c.bounds.min, Math.min(c.bounds.max, c.startWidth + (e.clientX - c.startX) * c.sign));
                if (width === c.width) return ignore(s, 'the width did not change');
                return accept<ResizeState, ResizeContext, ResizeEffect>('dragging', { ...c, width }, { type: 'request', column: c.column ?? '', width });
            },
            RESULT: (s, e) => {
                const c = s.context;
                // A refused width is not applied: the session keeps the last accepted width.
                if (!e.accepted) return ignore(s, 'the host refused the width');
                return accept<ResizeState, ResizeContext, ResizeEffect>('dragging', { ...c, width: e.width });
            },
            END: (s, e) => {
                const c = s.context;
                if (e.pointerId !== c.pointerId || c.column === null) return ignore(s, 'another pointer');
                return accept<ResizeState, ResizeContext, ResizeEffect>('idle', NO_RESIZE, {
                    type: 'finish',
                    column: c.column,
                    cancel: e.cancel,
                    width: c.width,
                    startWidth: c.startWidth,
                });
            },
            STEP: (s) => ignore(s, 'a pointer resize is in progress'),
            START: (s) => ignore(s, 'a resize is already in progress'),
        },
        destroyed: {},
    },
});

// ---------------------------------------------------------------------------
// X: expansion
// ---------------------------------------------------------------------------

export type ExpansionState = 'idle';
export type ExpansionEvent = { type: 'TOGGLE'; key: string; expanded: boolean; current: boolean; hasChildren: boolean; reason: PressReason };
export type ExpansionEffect = { type: 'request'; key: string; expanded: boolean; reason: PressReason };

/**
 * A branch row expands or collapses on request. A leaf row, or a row already in the requested
 * state, has nothing to do (useTableRow.ts:98-130).
 */
export const expansionMachine = defineMachine<ExpansionState, Record<string, never>, ExpansionEvent, ExpansionEffect>({
    id: 'table-expansion',
    states: ['idle'],
    on: {
        idle: {
            TOGGLE: (s, e) => {
                if (!e.hasChildren) return ignore(s, 'the row has no children');
                if (e.current === e.expanded) return ignore(s, 'the row is already in that state');
                return accept<ExpansionState, Record<string, never>, ExpansionEffect>('idle', s.context, { type: 'request', key: e.key, expanded: e.expanded, reason: e.reason });
            },
        },
    },
});

// ---------------------------------------------------------------------------
// L: load more
// ---------------------------------------------------------------------------

export type LoaderState = 'off' | 'armed' | 'requested' | 'destroyed';
export interface LoaderContext {
    readonly loading: boolean;
    readonly scrollOffset: number;
    readonly epoch: number;
    readonly signature: string;
    readonly element: boolean;
    readonly visible: boolean;
}
export type LoaderEvent =
    | { type: 'ELEMENT'; present: boolean }
    | { type: 'OPTIONS'; loading: boolean; scrollOffset: number }
    | { type: 'KEYS'; signature: string }
    | { type: 'INTERSECT'; visible: boolean; epoch: number }
    | { type: 'DESTROY' };
export type LoaderEffect = { type: 'observe' } | { type: 'unobserve' } | { type: 'emit' } | { type: 'release' };

export const loaderMachine = defineMachine<LoaderState, LoaderContext, LoaderEvent, LoaderEffect>({
    id: 'table-load-more',
    states: ['off', 'armed', 'requested', 'destroyed'],
    any: {
        DESTROY: (s) =>
            s.state === 'destroyed'
                ? ignore(s, 'already destroyed')
                : accept<LoaderState, LoaderContext, LoaderEffect>('destroyed', { ...s.context, element: false, visible: false }, { type: 'unobserve' }, { type: 'release' }),
        ELEMENT: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            if (e.present === s.context.element) return ignore(s, 'unchanged');
            if (!e.present) return accept<LoaderState, LoaderContext, LoaderEffect>('off', { ...s.context, element: false, visible: false }, { type: 'unobserve' });
            return accept<LoaderState, LoaderContext, LoaderEffect>('armed', { ...s.context, element: true, epoch: s.context.epoch + 1, visible: false }, { type: 'observe' });
        },
        KEYS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            if (e.signature === s.context.signature) return ignore(s, 'the rows did not change');
            if (s.state === 'off') return accept<LoaderState, LoaderContext, LoaderEffect>('off', { ...s.context, signature: e.signature });
            // The rows moved, so a sentinel that is still visible must report again.
            return accept<LoaderState, LoaderContext, LoaderEffect>('armed', { ...s.context, signature: e.signature, epoch: s.context.epoch + 1, visible: false }, { type: 'observe' });
        },
        OPTIONS: (s, e) => {
            if (s.state === 'destroyed') return ignore(s, 'destroyed');
            const c = s.context;
            const effects: LoaderEffect[] = [];
            let state = s.state;
            let epoch = c.epoch;
            // The host finished the load: a requested cycle re-arms and reports again if the sentinel is still in view.
            if (state === 'requested' && c.loading && !e.loading) state = 'armed';
            if (state !== 'off' && (e.scrollOffset !== c.scrollOffset || state !== s.state)) {
                epoch += 1;
                effects.push({ type: 'observe' });
            }
            if (state === s.state && e.loading === c.loading && e.scrollOffset === c.scrollOffset) return ignore(s, 'unchanged');
            return accept<LoaderState, LoaderContext, LoaderEffect>(state, { ...c, loading: e.loading, scrollOffset: e.scrollOffset, epoch, visible: state === s.state ? c.visible : false }, ...effects);
        },
        INTERSECT: (s, e) => {
            if (s.state === 'destroyed' || s.state === 'off') return ignore(s, 'no sentinel');
            if (e.epoch !== s.context.epoch) return ignore(s, 'a report from an earlier observer');
            const c = s.context;
            if (s.state === 'armed') {
                if (!e.visible) return accept<LoaderState, LoaderContext, LoaderEffect>('armed', { ...c, visible: false });
                if (c.loading) return ignore({ state: s.state, context: { ...c, visible: true } }, 'the host load is in flight');
                return accept<LoaderState, LoaderContext, LoaderEffect>('requested', { ...c, visible: true }, { type: 'emit' });
            }
            // requested: a cycle is open until the sentinel leaves view and the load has finished.
            if (e.visible) return ignore(s, 'a cycle is open');
            return c.loading ? ignore(s, 'the host load is in flight') : accept<LoaderState, LoaderContext, LoaderEffect>('armed', { ...c, visible: false });
        },
    },
    on: {},
});
