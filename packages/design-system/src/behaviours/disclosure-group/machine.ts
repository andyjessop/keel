/**
 * Flat machines of the disclosure group (contract section 6). Pure: no DOM,
 * no I/O. The controller in `index.ts` projects snapshots and runs effects.
 *
 * G `expansion` owns the committed key set, requests, commands, disabled
 * gating and the single-mode rule. F `focus` owns focus memory and continuity
 * when an item is removed or moved.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import {
    type GroupReason,
    type ItemInfo,
    nextSet,
    orderedKeys,
    type ParsedOptions,
    sameSet,
    trimSingle,
} from './options';

// ------------------------------------------------------------------ machine G

export type GState = 'ready' | 'destroyed';

export interface InFlight {
    readonly id: number;
    readonly next: readonly string[];
    readonly key: string | null;
    readonly reason: GroupReason;
}

export interface GContext {
    readonly options: ParsedOptions;
    /** `expandedKeys !== undefined` at first attachment, then fixed. */
    readonly controlled: boolean;
    /** The committed key set in insertion order. */
    readonly expanded: readonly string[];
    readonly items: readonly ItemInfo[];
    readonly generation: number;
    readonly requestId: number;
    readonly inFlight: InFlight | null;
    /** The last dynamic-invalid message, so a distinct message is reported once. */
    readonly reported: string | null;
}

export type GEvent =
    | {
          type: 'UPDATE';
          options: ParsedOptions;
          /** Controlled: the host set. Initial uncontrolled: the default set. Otherwise null. */
          keys: readonly string[] | null;
          items: readonly ItemInfo[] | null;
          initial: boolean;
      }
    | { type: 'ITEMS'; items: readonly ItemInfo[] }
    | { type: 'INVALID'; message: string }
    | { type: 'REQUEST'; key: string; value: boolean; reason: GroupReason; originalEvent?: Event }
    | { type: 'COMMAND'; kind: 'toggle'; key: string }
    | { type: 'COMMAND'; kind: 'set'; keys: readonly string[] }
    | { type: 'NORMALIZE'; generation: number }
    | { type: 'COMMIT'; id: number }
    | { type: 'CANCELLED'; id: number }
    | { type: 'DESTROY' };

export type GEffect =
    | { type: 'bind' }
    | {
          type: 'request';
          id: number;
          value: string[];
          key: string | null;
          reason: GroupReason;
          originalEvent?: Event;
          controlled: boolean;
      }
    | { type: 'notify'; value: string[]; key: string | null; reason: GroupReason }
    | { type: 'scheduleNormalize'; generation: number }
    /** Put an event behind the in-flight request's commit so a listener's own calls run after it. */
    | { type: 'requeue'; event: GEvent }
    | { type: 'report'; message: string }
    | { type: 'release' };

export function initialContext(options: ParsedOptions): GContext {
    return {
        options,
        controlled: options.expandedKeys !== undefined,
        expanded: [],
        items: [],
        generation: 0,
        requestId: 0,
        inFlight: null,
        reported: null,
    };
}

type GSnapshot = Snapshot<GState, GContext>;
type GStep = Step<GState, GContext, GEffect>;

/** The single request routine (contract 6.1 ASK). */
function ask(s: GSnapshot, next: readonly string[], key: string | null, reason: GroupReason, originalEvent?: Event): GStep {
    const c = s.context;
    if (sameSet(next, c.expanded)) return ignore(s, 'unchanged');
    const id = c.requestId + 1;
    const context: GContext = { ...c, requestId: id, inFlight: c.controlled ? null : { id, next, key, reason } };
    return accept<GState, GContext, GEffect>('ready', context, {
        type: 'request',
        id,
        value: orderedKeys(next, c.items),
        key,
        reason,
        ...(originalEvent ? { originalEvent } : {}),
        controlled: c.controlled,
    });
}

export const expansionMachine = defineMachine<GState, GContext, GEvent, GEffect>({
    id: 'disclosure-group-expansion',
    states: ['ready', 'destroyed'],
    on: {
        ready: {
            UPDATE: (s, e) => {
                const c = s.context;
                const items = e.items ?? c.items;
                const multiple = e.options.allowsMultipleExpanded;
                let expanded = c.expanded;
                let generation = c.generation;
                let changed = false;
                if (e.keys && (e.initial || !sameSet(e.keys, expanded))) {
                    expanded = [...e.keys];
                    changed = true;
                    if (!e.initial) generation += 1;
                }
                const effects: GEffect[] = [{ type: 'bind' }];
                const inconsistent = !multiple && expanded.length > 1;
                if (inconsistent && !c.controlled) {
                    expanded = trimSingle(expanded, items);
                    if (!e.initial) generation += 1;
                    effects.push({ type: 'notify', value: orderedKeys(expanded, items), key: null, reason: 'normalize' });
                } else if (inconsistent && c.controlled && (e.initial || changed || c.options.allowsMultipleExpanded !== multiple)) {
                    effects.push({ type: 'scheduleNormalize', generation });
                }
                return accept('ready', { ...c, options: e.options, items, expanded, generation, inFlight: null }, ...effects);
            },
            ITEMS: (s, e) => accept('ready', { ...s.context, items: e.items, reported: null }, { type: 'bind' }),
            INVALID: (s, e) =>
                s.context.reported === e.message
                    ? ignore(s, 'already reported')
                    : accept('ready', { ...s.context, reported: e.message }, { type: 'report', message: e.message }),
            REQUEST: (s, e) => {
                const c = s.context;
                if (c.inFlight) return accept('ready', c, { type: 'requeue', event: e });
                if (c.options.disabled) return reject(s, 'disabled');
                if (!c.items.some((item) => item.key === e.key)) return ignore(s, 'unknown item');
                return ask(s, nextSet(c.expanded, e.key, e.value, c.options.allowsMultipleExpanded), e.key, e.reason, e.originalEvent);
            },
            COMMAND: (s, e) => {
                const c = s.context;
                if (c.inFlight) return accept('ready', c, { type: 'requeue', event: e });
                if (c.options.disabled) return reject(s, 'disabled');
                if (e.kind === 'toggle') {
                    if (c.items.some((item) => item.key === e.key && item.disabled)) return reject(s, 'disabled');
                    return ask(s, nextSet(c.expanded, e.key, !c.expanded.includes(e.key), c.options.allowsMultipleExpanded), e.key, 'command');
                }
                const next = c.options.allowsMultipleExpanded ? e.keys : trimSingle(e.keys, c.items);
                return ask(s, next, null, 'command');
            },
            NORMALIZE: (s, e) => {
                const c = s.context;
                if (e.generation !== c.generation || !c.controlled || c.options.allowsMultipleExpanded || c.expanded.length < 2)
                    return ignore(s, 'stale normalisation');
                return ask(s, trimSingle(c.expanded, c.items), null, 'normalize');
            },
            COMMIT: (s, e) => {
                const c = s.context;
                if (!c.inFlight || c.inFlight.id !== e.id) return ignore(s, 'stale request');
                const { next, key, reason } = c.inFlight;
                return accept(
                    'ready',
                    { ...c, expanded: [...next], generation: c.generation + 1, inFlight: null },
                    { type: 'bind' },
                    { type: 'notify', value: orderedKeys(next, c.items), key, reason },
                );
            },
            CANCELLED: (s, e) =>
                s.context.inFlight?.id === e.id ? accept('ready', { ...s.context, inFlight: null }) : ignore(s, 'stale request'),
            DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
        },
        destroyed: {},
    },
    any: {},
});

// ------------------------------------------------------------------ machine F

export type FState = 'outside' | 'inside' | 'destroyed';

export interface FHeld {
    readonly key: string;
    readonly element: Element;
}

export interface FContext {
    /** The item that holds focus while `inside`. */
    readonly held: FHeld | null;
    /** Recorded by a focusout with a null relatedTarget, cleared at the next reconcile or task. */
    readonly lost: FHeld | null;
    /** Item keys of the last reconcile in document order. */
    readonly order: readonly string[];
}

export interface Present {
    /** The item's trigger can take focus. */
    readonly focusable: boolean;
}

export type FEvent =
    | { type: 'FOCUSIN'; key: string | null; element: Element }
    | { type: 'FOCUSOUT'; relatedNull: boolean; relatedInside: boolean }
    | { type: 'LOST_EXPIRED' }
    | {
          type: 'RECONCILE';
          order: readonly string[];
          present: ReadonlyMap<string, Present>;
          /** The held element is connected and still inside its item. */
          heldConnected: boolean;
          /** document.activeElement is null, body or the root element. */
          activeLost: boolean;
      }
    | { type: 'DESTROY' };

export type FTarget = { readonly key: string; readonly mode: 'held' | 'trigger' } | null;

export type FEffect = { type: 'expireLost' } | { type: 'refocus'; target: FTarget; element: Element | null } | { type: 'release' };

/**
 * Where focus goes after its holder was removed or moved (contract 5.3).
 * Pure: the item with the held key if it is still present (the held element,
 * else its trigger); else the nearest following item of the previous order
 * that survives and whose trigger can take focus, else the nearest preceding.
 */
export function recoveryTarget(
    held: FHeld,
    previousOrder: readonly string[],
    present: ReadonlyMap<string, Present>,
    heldConnected: boolean,
): FTarget {
    const here = present.get(held.key);
    if (here) {
        if (heldConnected) return { key: held.key, mode: 'held' };
        if (here.focusable) return { key: held.key, mode: 'trigger' };
    }
    const index = previousOrder.indexOf(held.key);
    const following = index === -1 ? [] : previousOrder.slice(index + 1);
    const preceding = index === -1 ? [] : previousOrder.slice(0, index).reverse();
    for (const key of [...following, ...preceding]) {
        if (key !== held.key && present.get(key)?.focusable) return { key, mode: 'trigger' };
    }
    return null;
}

export const focusMachine = defineMachine<FState, FContext, FEvent, FEffect>({
    id: 'disclosure-group-focus',
    states: ['outside', 'inside', 'destroyed'],
    on: {
        outside: {
            FOCUSIN: (s, e) =>
                e.key === null ? ignore(s, 'not an item of this group') : accept('inside', { ...s.context, held: { key: e.key, element: e.element }, lost: null }),
            FOCUSOUT: (s) => ignore(s, 'not inside'),
            LOST_EXPIRED: (s) => (s.context.lost ? accept('outside', { ...s.context, lost: null }) : ignore(s, 'nothing recorded')),
            RECONCILE: (s, e) => reconcile(s, e),
            DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
        },
        inside: {
            FOCUSIN: (s, e) =>
                e.key === null ? ignore(s, 'not an item of this group') : accept('inside', { ...s.context, held: { key: e.key, element: e.element }, lost: null }),
            FOCUSOUT: (s, e) => {
                if (e.relatedNull) return accept('outside', { ...s.context, held: null, lost: s.context.held }, { type: 'expireLost' });
                if (e.relatedInside) return accept('inside', s.context);
                return accept('outside', { ...s.context, held: null, lost: null });
            },
            LOST_EXPIRED: (s) => (s.context.lost ? accept('inside', { ...s.context, lost: null }) : ignore(s, 'nothing recorded')),
            RECONCILE: (s, e) => reconcile(s, e),
            DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
        },
        destroyed: {},
    },
});

function reconcile(s: Snapshot<FState, FContext>, e: Extract<FEvent, { type: 'RECONCILE' }>): Step<FState, FContext, FEffect> {
    const c = s.context;
    const holder = c.held ?? c.lost;
    if (e.activeLost && holder) {
        const target = recoveryTarget(holder, c.order, e.present, e.heldConnected);
        return accept('outside', { held: null, lost: null, order: e.order }, { type: 'refocus', target, element: holder.element });
    }
    return accept(s.state, { ...c, lost: null, order: e.order });
}
