/**
 * Keel's small flat state machine runtime.
 *
 * A machine is a pure, synchronous transition function:
 *
 *     transition(snapshot, event) -> { snapshot, effects, disposition }
 *
 * It performs no DOM writes and no I/O. An owner holds the current snapshot,
 * serialises events through one queue, commits each accepted snapshot (the
 * owner's projection writes the DOM) and then runs that step's effects in
 * order. Effects report what they observe by sending further events, which
 * join the queue; they never assign state directly.
 *
 * There are no nested states, no parallel regions and no actors. A component
 * with several independent lifecycles uses several flat owners and sends
 * explicit messages between them.
 */
import { acquire, recordLateCallback } from './resources';

export interface UiEvent {
    readonly type: string;
}

export type Disposition =
    | { readonly kind: 'accepted' }
    | { readonly kind: 'ignored'; readonly reason: string }
    | { readonly kind: 'rejected'; readonly reason: string };

/** The result of `send` when the event joined a queue that is already draining. */
export interface Queued {
    readonly kind: 'queued';
}

export interface Snapshot<S extends string, C> {
    readonly state: S;
    readonly context: C;
}

export interface Step<S extends string, C, F> {
    readonly snapshot: Snapshot<S, C>;
    readonly effects: readonly F[];
    readonly disposition: Disposition;
}

export type Handler<S extends string, C, E extends UiEvent, F, T extends E['type']> = (
    snapshot: Snapshot<S, C>,
    event: Extract<E, { type: T }>,
) => Step<S, C, F>;

export type HandlerTable<S extends string, C, E extends UiEvent, F> = {
    readonly [T in E['type']]?: Handler<S, C, E, F, T>;
};

export interface MachineDefinition<S extends string, C, E extends UiEvent, F> {
    /** A stable name, used for diagnostics and the resource ledger. */
    readonly id: string;
    readonly states: readonly S[];
    /** Handlers per state. An event with no handler is ignored with a reason. */
    readonly on: { readonly [K in S]?: HandlerTable<S, C, E, F> };
    /** Handlers that apply in every state unless the state supplies its own. */
    readonly any?: HandlerTable<S, C, E, F>;
}

export interface Machine<S extends string, C, E extends UiEvent, F> extends MachineDefinition<S, C, E, F> {
    transition: (snapshot: Snapshot<S, C>, event: E) => Step<S, C, F>;
    /** Every `[state, eventType]` pair with a handler, for documentation and coverage. */
    transitions: () => ReadonlyArray<readonly [S | '*', string]>;
}

const ACCEPTED: Disposition = Object.freeze({ kind: 'accepted' });

/** Accept the event, move to `state` with `context`, and run `effects` afterwards. */
export function accept<S extends string, C, F>(state: S, context: C, ...effects: F[]): Step<S, C, F> {
    return { snapshot: { state, context }, effects, disposition: ACCEPTED };
}

/** The event is legal but has nothing to do now. The snapshot is unchanged. */
export function ignore<S extends string, C, F>(snapshot: Snapshot<S, C>, reason: string): Step<S, C, F> {
    return { snapshot, effects: [], disposition: { kind: 'ignored', reason } };
}

/** The event asked for something that is not permitted. The snapshot is unchanged. */
export function reject<S extends string, C, F>(snapshot: Snapshot<S, C>, reason: string): Step<S, C, F> {
    return { snapshot, effects: [], disposition: { kind: 'rejected', reason } };
}

export function defineMachine<S extends string, C, E extends UiEvent, F>(
    definition: MachineDefinition<S, C, E, F>,
): Machine<S, C, E, F> {
    const { states, on, any } = definition;
    for (const state of Object.keys(on)) {
        if (!states.includes(state as S)) throw new Error(`${definition.id}: unknown state ${state}`);
    }
    function transition(snapshot: Snapshot<S, C>, event: E): Step<S, C, F> {
        const own = on[snapshot.state] as Record<string, Handler<S, C, E, F, E['type']>> | undefined;
        const shared = any as Record<string, Handler<S, C, E, F, E['type']>> | undefined;
        const handler = own?.[event.type] ?? shared?.[event.type];
        if (!handler) return ignore(snapshot, `${event.type} has no transition in ${snapshot.state}`);
        return handler(snapshot, event as Extract<E, { type: E['type'] }>);
    }
    function transitions(): ReadonlyArray<readonly [S | '*', string]> {
        const list: Array<readonly [S | '*', string]> = [];
        for (const state of states) for (const type of Object.keys(on[state] ?? {})) list.push([state, type]);
        for (const type of Object.keys(any ?? {})) list.push(['*', type]);
        return list;
    }
    return { ...definition, transition, transitions };
}

export interface OwnerHooks<S extends string, C, E extends UiEvent, F> {
    /** Label used in the resource ledger, normally the family id. */
    readonly owner: string;
    /**
     * Count this owner in the `machines` ledger while it is alive. Default true.
     * An owner that holds no external resource of its own (an element lifecycle
     * that persists while detached) may opt out; its resources are counted by scope.
     */
    readonly counted?: boolean;
    /**
     * Project the accepted snapshot. Called once per accepted step, before that
     * step's effects run. Projection may read the DOM and write owned fields.
     */
    readonly commit?: (next: Snapshot<S, C>, previous: Snapshot<S, C>, event: E) => void;
    /** Execute one effect. Results are reported by calling `send`. */
    readonly run?: (effect: F, owner: MachineOwner<S, C, E>) => void;
    /** Optional observation hook for diagnostics. Must not send events. */
    readonly inspect?: (record: TransitionRecord<S, E>) => void;
}

export interface TransitionRecord<S extends string, E extends UiEvent> {
    readonly event: E;
    readonly from: S;
    readonly to: S;
    readonly disposition: Disposition;
}

export interface MachineOwner<S extends string, C, E extends UiEvent> {
    /**
     * Enqueue an event. The outermost call drains the queue before returning
     * and returns the disposition of its own event. A reentrant call (from a
     * projection, effect or host callback while draining) returns `queued`.
     */
    send: (event: E) => Disposition | Queued;
    readonly snapshot: Snapshot<S, C>;
    /** False after `stop()`. Stale callbacks that send afterwards are counted and dropped. */
    readonly alive: boolean;
    /** The most recent transitions, newest last, for debugging. */
    readonly history: ReadonlyArray<TransitionRecord<S, E>>;
    /** Stop accepting events and release the owner's ledger entry. Idempotent. */
    stop: () => void;
}

const HISTORY_LIMIT = 32;

export function createOwner<S extends string, C, E extends UiEvent, F>(
    machine: Machine<S, C, E, F>,
    initial: Snapshot<S, C>,
    hooks: OwnerHooks<S, C, E, F>,
): MachineOwner<S, C, E> {
    let snapshot = initial;
    let alive = true;
    let draining = false;
    const queue: E[] = [];
    const history: Array<TransitionRecord<S, E>> = [];
    const release = hooks.counted === false ? () => undefined : acquire('machines', `${hooks.owner}/${machine.id}`);

    function process(event: E): Disposition {
        const previous = snapshot;
        const step = machine.transition(previous, event);
        const record = {
            event,
            from: previous.state,
            to: step.snapshot.state,
            disposition: step.disposition,
        };
        history.push(record);
        if (history.length > HISTORY_LIMIT) history.shift();
        hooks.inspect?.(record);
        if (step.disposition.kind !== 'accepted') return step.disposition;
        snapshot = step.snapshot;
        let failure: unknown;
        try {
            hooks.commit?.(snapshot, previous, event);
        } catch (error: unknown) {
            failure = error;
        }
        for (const effect of step.effects) {
            try {
                hooks.run?.(effect, owner);
            } catch (error: unknown) {
                failure ??= error;
            }
        }
        if (failure !== undefined) throw failure;
        return step.disposition;
    }

    function send(event: E): Disposition | Queued {
        if (!alive) {
            recordLateCallback();
            return { kind: 'ignored', reason: 'owner stopped' };
        }
        if (draining) {
            queue.push(event);
            return { kind: 'queued' };
        }
        draining = true;
        let result: Disposition | undefined;
        let failure: unknown;
        try {
            result = process(event);
        } catch (error: unknown) {
            failure = error;
        }
        while (queue.length && alive) {
            const next = queue.shift() as E;
            try {
                process(next);
            } catch (error: unknown) {
                failure ??= error;
            }
        }
        queue.length = 0;
        draining = false;
        if (failure !== undefined) throw failure;
        return result ?? { kind: 'ignored', reason: 'owner stopped' };
    }

    const owner: MachineOwner<S, C, E> = {
        send,
        get snapshot() {
            return snapshot;
        },
        get alive() {
            return alive;
        },
        get history() {
            return history;
        },
        stop() {
            if (!alive) return;
            alive = false;
            queue.length = 0;
            release();
        },
    };
    return owner;
}

/** True when `send` processed the event and accepted it. */
export function accepted(result: Disposition | Queued): boolean {
    return result.kind === 'accepted';
}
