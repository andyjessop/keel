/**
 * The adjustment session owner for `ui-color-wheel`. A session is one press from
 * pointer-down to release, or one keystroke (a key starts and ends a session at
 * once, as the source's keyboard shortcuts do, useColorWheel.ts 77-91 and 238-263).
 *
 *   idle      --START-->  dragging   (track the pointer when the press came from a pointer)
 *   dragging  --END-->    idle       (commit with the release reason)
 *   dragging  --CANCEL--> idle       (commit with reason "cancel")
 *   idle      --CANCEL--> idle       (nothing to end)
 *   any       --DESTROY-> detached   (release everything; ignore later events)
 *
 * Pointer moves are not transitions. The tracker reports them while the owner is
 * dragging. The DOM reads that decide whether a press lies on the ring happen in the
 * pointer listener before START is sent, so a press outside the ring never starts a
 * session. The machine holds no colour: the controller owns the accepted colour.
 */
import { accept, defineMachine, ignore, type Machine } from '../../internal/machine';

export type Reason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'native' | 'reset';
export type EndReason = Reason | 'cancel';

export interface SessionRadii {
    readonly inner: number;
    readonly outer: number;
}

export interface Session {
    /** `track` for a press on the ring, `thumb` for a press on the handle, `key` for a keystroke. */
    readonly kind: 'track' | 'thumb' | 'key';
    /** The pointer that started the press, or null for a keystroke. */
    readonly pointerId: number | null;
    readonly reason: Reason;
    /** The ring the session was started on. A change to it cancels the session (see the controller's update). */
    readonly radii: SessionRadii | null;
    /** Increases on every START so that a callback from an older session can be recognised as stale. */
    readonly generation: number;
}

export interface Ctx {
    readonly session: Session | null;
    readonly generation: number;
}

export type State = 'idle' | 'dragging' | 'detached';

export type Ev =
    | { type: 'START'; kind: Session['kind']; pointerId: number | null; reason: Reason; radii: SessionRadii | null; down?: PointerEvent }
    | { type: 'END'; reason: Reason }
    | { type: 'CANCEL' }
    | { type: 'DESTROY' };

export type Effect = { type: 'track'; down: PointerEvent } | { type: 'release' } | { type: 'commit'; reason: EndReason } | { type: 'detached' };

export const colorWheelMachine: Machine<State, Ctx, Ev, Effect> = defineMachine<State, Ctx, Ev, Effect>({
    id: 'color-wheel',
    states: ['idle', 'dragging', 'detached'],
    any: {
        DESTROY: (s) => accept('detached', { ...s.context, session: null }, { type: 'release' }, { type: 'detached' }),
    },
    on: {
        idle: {
            START: (s, e) => {
                const generation = s.context.generation + 1;
                const session: Session = { kind: e.kind, pointerId: e.pointerId, reason: e.reason, radii: e.radii, generation };
                const effects: Effect[] = e.kind === 'key' || e.down === undefined ? [] : [{ type: 'track', down: e.down }];
                return accept('dragging', { session, generation }, ...effects);
            },
            END: (s) => ignore(s, 'no session to end'),
            CANCEL: (s) => ignore(s, 'no session to cancel'),
        },
        dragging: {
            START: (s) => ignore(s, 'a session is already running'),
            END: (s, e) => accept('idle', { ...s.context, session: null }, { type: 'release' }, { type: 'commit', reason: e.reason }),
            CANCEL: (s) => accept('idle', { ...s.context, session: null }, { type: 'release' }, { type: 'commit', reason: 'cancel' }),
        },
        detached: {
            START: (s) => ignore(s, 'the controller is detached'),
            END: (s) => ignore(s, 'the controller is detached'),
            CANCEL: (s) => ignore(s, 'the controller is detached'),
        },
    },
});
