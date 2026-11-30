/**
 * Tooltip warm-up and cool-down (K03), one service per Document.
 *
 * Once a tooltip has been shown the document is warm: the next tooltip opens
 * at once (and skips its animation) until a cool-down after the last one hid
 * has elapsed. Only one tooltip is visible at a time: a member that begins an
 * interaction makes every other member yield. The service exists while at
 * least one member has joined; the last member leaving releases it and its
 * timer. Flat machine: cold | warm | cooling.
 */
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from './machine';
import { acquire } from './resources';
import { createScope, type Scope } from './scope';

/** After the last tooltip hides, how long the document stays warm at least (source TOOLTIP_COOLDOWN). */
export const WARMUP_COOLDOWN_MS = 500;

export interface WarmupMember {
    /** Another member engaged. Close at once, with no grace and no exit animation. */
    readonly yield: () => void;
}

export interface WarmupHandle {
    /** True from the first `shown()` until the cool-down after the last `hidden()` elapses. */
    readonly warm: boolean;
    /** This member begins a qualifying interaction: every other member's `yield` runs. */
    engage(): void;
    /** This member is now visible: warm, cool-down cancelled. */
    shown(): void;
    /** This member is no longer visible: start the cool-down of max(500, closeDelayMs). */
    hidden(closeDelayMs: number): void;
    /** Leave the service. Idempotent; also runs when the scope ends. */
    leave(): void;
}

type State = 'cold' | 'warm' | 'cooling';
interface Context {
    readonly epoch: number;
}
type Event =
    | { type: 'SHOWN' }
    | { type: 'HIDDEN'; ms: number }
    | { type: 'ENGAGE'; member: WarmupMember }
    | { type: 'COOLDOWN_END'; epoch: number };
type Effect = { type: 'arm'; ms: number; epoch: number } | { type: 'disarm' } | { type: 'yield'; member: WarmupMember };

const machine = defineMachine<State, Context, Event, Effect>({
    id: 'warmup',
    states: ['cold', 'warm', 'cooling'],
    any: {
        ENGAGE: (s, e) => accept(s.state, s.context, { type: 'yield', member: e.member }),
    },
    on: {
        cold: {
            SHOWN: (s) => accept('warm', s.context),
            HIDDEN: (s) => ignore(s, 'nothing to cool down'),
        },
        warm: {
            SHOWN: (s) => accept('warm', s.context, { type: 'disarm' }),
            HIDDEN: (s, e) => {
                const epoch = s.context.epoch + 1;
                return accept('cooling', { epoch }, { type: 'arm', ms: Math.max(WARMUP_COOLDOWN_MS, e.ms), epoch });
            },
        },
        cooling: {
            SHOWN: (s) => accept('warm', { epoch: s.context.epoch + 1 }, { type: 'disarm' }),
            HIDDEN: (s, e) => {
                const epoch = s.context.epoch + 1;
                return accept('cooling', { epoch }, { type: 'disarm' }, { type: 'arm', ms: Math.max(WARMUP_COOLDOWN_MS, e.ms), epoch });
            },
            COOLDOWN_END: (s, e) => (e.epoch === s.context.epoch ? accept('cold', s.context) : ignore(s, 'stale epoch')),
        },
    },
});

interface Service {
    readonly members: Set<WarmupMember>;
    readonly visible: Set<WarmupMember>;
    readonly owner: MachineOwner<State, Context, Event>;
    readonly scope: Scope;
    readonly release: () => void;
}

const services = new WeakMap<Document, Service>();

function create(doc: Document): Service {
    const releaseService = acquire('services', 'warmup');
    const scope = createScope('warmup', doc);
    let cancel: () => void = () => undefined;
    const owner: MachineOwner<State, Context, Event> = createOwner(
        machine,
        { state: 'cold', context: { epoch: 0 } },
        {
            owner: 'warmup',
            run(effect) {
                switch (effect.type) {
                    case 'arm':
                        cancel();
                        cancel = scope.timeout(() => {
                            owner.send({ type: 'COOLDOWN_END', epoch: effect.epoch });
                        }, effect.ms);
                        return;
                    case 'disarm':
                        cancel();
                        cancel = () => undefined;
                        return;
                    case 'yield':
                        for (const other of [...service.members]) if (other !== effect.member) other.yield();
                        return;
                }
            },
        },
    );
    const service: Service = {
        members: new Set(),
        visible: new Set(),
        owner,
        scope,
        release: () => {
            owner.stop();
            scope.destroy();
            releaseService();
        },
    };
    return service;
}

/** Join the document's service, creating it for the first member. The membership is owned by `scope`. */
export function joinWarmup(scope: Scope, doc: Document, member: WarmupMember): WarmupHandle {
    let service = services.get(doc);
    if (!service) {
        service = create(doc);
        services.set(doc, service);
    }
    const active = service;
    active.members.add(member);
    let joined = true;
    const handle: WarmupHandle = {
        get warm() {
            return active.owner.snapshot.state !== 'cold';
        },
        engage() {
            if (joined) active.owner.send({ type: 'ENGAGE', member });
        },
        shown() {
            if (!joined) return;
            active.visible.add(member);
            active.owner.send({ type: 'SHOWN' });
        },
        hidden(closeDelayMs) {
            if (!joined) return;
            active.visible.delete(member);
            active.owner.send({ type: 'HIDDEN', ms: closeDelayMs });
        },
        leave() {
            if (!joined) return;
            const wasVisible = active.visible.has(member);
            if (wasVisible && active.members.size > 1) handle.hidden(0);
            joined = false;
            active.members.delete(member);
            active.visible.delete(member);
            unsubscribe();
            if (!active.members.size && services.get(doc) === active) {
                services.delete(doc);
                active.release();
            }
        },
    };
    const unsubscribe = scope.subscribe(() => {
        handle.leave();
    });
    return handle;
}
