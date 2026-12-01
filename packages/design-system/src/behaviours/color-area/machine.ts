/**
 * The adjustment session owner for `ui-color-area`. One session is one drag from
 * press to release, or one keystroke (a key starts and ends a session at once,
 * as react-aria useMove does for arrows and useColorArea.ts does for page keys).
 *
 *   idle      --START-->  dragging   (track the pointer when there is one)
 *   dragging  --END-->    idle       (commit with the release reason)
 *   dragging  --CANCEL--> idle       (commit with reason "cancel")
 *   idle      --CANCEL--> idle       (nothing to end)
 *   any       --DESTROY-> stopped    (release everything; ignore later events)
 *
 * The machine holds no colour. The controller owns the accepted colour and
 * reads the session here, so each transition has one authority.
 */
import { accept, defineMachine, ignore, type Machine } from '../../internal/machine';

export type Reason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'native' | 'reset';
export type EndReason = Reason | 'cancel';

export interface Session {
    readonly kind: 'area' | 'thumb' | 'key';
    /** The pointer that started a press, or null for a keystroke. */
    readonly pointerId: number | null;
    readonly reason: Reason;
    /** Increases on every START so callbacks from an older session can be recognised as stale. */
    readonly generation: number;
}

export interface Ctx {
    readonly session: Session | null;
    readonly generation: number;
}

export type State = 'idle' | 'dragging' | 'stopped';

export type Ev =
    | { type: 'START'; kind: Session['kind']; pointerId: number | null; reason: Reason; down?: PointerEvent }
    | { type: 'END'; reason: Reason }
    | { type: 'CANCEL' }
    | { type: 'DESTROY' };

export type Effect =
    | { type: 'track'; down: PointerEvent }
    | { type: 'release' }
    | { type: 'commit'; reason: EndReason }
    | { type: 'stopped' };

export const colorAreaMachine: Machine<State, Ctx, Ev, Effect> = defineMachine<State, Ctx, Ev, Effect>({
    id: 'color-area',
    states: ['idle', 'dragging', 'stopped'],
    any: {
        DESTROY: (s) => {
            const effects: Effect[] = [{ type: 'release' }, { type: 'stopped' }];
            return accept('stopped', { ...s.context, session: null }, ...effects);
        },
    },
    on: {
        idle: {
            START: (s, e) => {
                const generation = s.context.generation + 1;
                const session: Session = { kind: e.kind, pointerId: e.pointerId, reason: e.reason, generation };
                const effects: Effect[] = e.pointerId === null || e.down === undefined ? [] : [{ type: 'track', down: e.down }];
                return accept('dragging', { session, generation }, ...effects);
            },
            END: (s) => ignore(s, 'no session to end'),
            CANCEL: (s) => ignore(s, 'no session to cancel'),
        },
        dragging: {
            START: (s) => ignore(s, 'a session is already running'),
            END: (s, e) => {
                const reason = e.reason;
                return accept('idle', { ...s.context, session: null }, { type: 'release' }, { type: 'commit', reason });
            },
            CANCEL: (s) => accept('idle', { ...s.context, session: null }, { type: 'release' }, { type: 'commit', reason: 'cancel' }),
        },
        stopped: {
            START: (s) => ignore(s, 'the controller is destroyed'),
            END: (s) => ignore(s, 'the controller is destroyed'),
            CANCEL: (s) => ignore(s, 'the controller is destroyed'),
        },
    },
});
