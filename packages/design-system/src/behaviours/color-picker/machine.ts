/**
 * The accepted-colour owner for `ui-color-picker`. It holds the one colour that
 * every child editor shows, and the revision that counts accepted changes.
 *
 *   ready    --PROPOSED-->  ready    (accept the child's colour, fan it out, one change)
 *   ready    --HOST_VALUE-> ready    (controlled host value or update: fan out, no change)
 *   ready    --SYNC-->      ready    (children were added, removed or refreshed: fan out again)
 *   any      --DESTROY-->   stopped  (no further fan-out or notification)
 *   stopped  --*-->         stopped  (ignored)
 *
 * The machine holds the accepted colour. The controller decides whether a child
 * proposal may be accepted (the host's `onValueRequest`, controlled or not) before
 * it sends PROPOSED, so each transition has one authority.
 */
import type { Color } from '../../internal/color';
import { accept, defineMachine, ignore, type Machine } from '../../internal/machine';

/** What the user did in the child editor, as its own event reports it (for example `pointer`, `keyboard`). */
export type Reason = string;

export interface Ctx {
    readonly accepted: Color;
    /** Counts accepted colours. Children echo nothing, so this only changes when the colour does. */
    readonly revision: number;
}

export type State = 'ready' | 'stopped';

export type Ev =
    | { type: 'PROPOSED'; value: Color; reason: Reason }
    | { type: 'HOST_VALUE'; value: Color }
    | { type: 'SYNC' }
    | { type: 'DESTROY' };

export type Effect = { type: 'broadcast'; value: Color } | { type: 'change'; value: Color; reason: Reason } | { type: 'stopped' };

export const colorPickerMachine: Machine<State, Ctx, Ev, Effect> = defineMachine<State, Ctx, Ev, Effect>({
    id: 'color-picker',
    states: ['ready', 'stopped'],
    any: {
        DESTROY: (s) => accept<State, Ctx, Effect>('stopped', s.context, { type: 'stopped' }),
    },
    on: {
        ready: {
            PROPOSED: (s, e) =>
                accept<State, Ctx, Effect>(
                    'ready',
                    { accepted: e.value, revision: s.context.revision + 1 },
                    { type: 'broadcast', value: e.value },
                    { type: 'change', value: e.value, reason: e.reason },
                ),
            HOST_VALUE: (s, e) =>
                accept<State, Ctx, Effect>('ready', { accepted: e.value, revision: s.context.revision + 1 }, { type: 'broadcast', value: e.value }),
            SYNC: (s) => accept<State, Ctx, Effect>('ready', s.context, { type: 'broadcast', value: s.context.accepted }),
        },
        stopped: {
            PROPOSED: (s) => ignore(s, 'the controller is destroyed'),
            HOST_VALUE: (s) => ignore(s, 'the controller is destroyed'),
            SYNC: (s) => ignore(s, 'the controller is destroyed'),
        },
    },
});
