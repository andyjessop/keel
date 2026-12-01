/**
 * The two flat machines of NumberField (contract section 6).
 *
 * `number-editor` owns the committed number and its request protocol. Every
 * change is a request: the transition sets `pending` and emits a `request`
 * effect; the controller asks the host, and reports back with `REQUESTED`.
 * Only an accepted, uncontrolled request changes `committed`.
 *
 * `stepper-repeat` owns the press-and-hold repeat of one stepper (source
 * `useSpinButton`, 179-205 and 262-283). Its timers are effects; a timer that
 * fires reports `TICK` with the generation it was scheduled in, so a stale
 * tick is ignored.
 *
 * Transitions are pure. Facts that need the DOM or the locale (the parsed
 * text, the next step, whether a bound is reached) are computed by the
 * controller and passed in on the event.
 */
import { accept, defineMachine, ignore, type Snapshot, type Step } from '../../internal/machine';
import type { NumberValueReason } from './types';

// ---------------------------------------------------------------------------
// number-editor
// ---------------------------------------------------------------------------

export type EditorState = 'resting' | 'detached';

export interface EditorContext {
    /** True when the host supplies the value (options.value was defined at attachment). */
    readonly controlled: boolean;
    /** The committed number, NaN when empty. Uncontrolled: the accepted number. Controlled: the host's value. */
    readonly committed: number;
    /** The one request awaiting the host's answer, if any. */
    readonly pending: { readonly id: number; readonly value: number; readonly reason: NumberValueReason } | null;
    readonly nextId: number;
}

export type EditorEvent =
    /** A commit on blur, Enter or paste. `target` is null when the text cannot be parsed. */
    | { type: 'COMMIT'; reason: NumberValueReason; target: number | null; originalEvent?: Event }
    /** One step or bound jump. `next` is already snapped by the controller. */
    | { type: 'STEP'; reason: NumberValueReason; next: number; originalEvent?: Event }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    /** Options replaced. `committed` is the host's value when controlled. */
    | { type: 'OPTIONS'; controlled: boolean; committed: number; formatChanged: boolean }
    /** The edit text changed; the hidden submission value follows it. */
    | { type: 'INPUT' }
    | { type: 'DESTROY' };

export type EditorEffect =
    | { type: 'request'; id: number; value: number; reason: NumberValueReason; originalEvent?: Event }
    /** Write the text for this number (formatted by the controller). */
    | { type: 'text'; value: number }
    /** An accepted uncontrolled change: notify, and announce when focused. */
    | { type: 'accepted'; value: number; reason: NumberValueReason }
    | { type: 'hidden' };

type ES = Step<EditorState, EditorContext, EditorEffect>;

function request(ctx: EditorContext, value: number, reason: NumberValueReason, originalEvent?: Event): ES {
    const id = ctx.nextId;
    return accept(
        'resting',
        { ...ctx, nextId: id + 1, pending: { id, value, reason } },
        { type: 'request', id, value, reason, ...(originalEvent ? { originalEvent } : {}) },
    );
}

function changeTo(s: Snapshot<EditorState, EditorContext>, value: number, reason: NumberValueReason, originalEvent?: Event): ES {
    const context = s.context;
    // A value equal to the committed one is never requested (source useControlledState, Object.is).
    if (Object.is(value, context.committed)) return accept('resting', context, { type: 'text', value: context.committed });
    return request(context, value, reason, originalEvent);
}

export const numberEditorMachine = defineMachine<EditorState, EditorContext, EditorEvent, EditorEffect>({
    id: 'number-editor',
    states: ['resting', 'detached'],
    on: {
        resting: {
            COMMIT: (s, e): ES => {
                // An unparseable edit reverts to the committed number (source commit, 225-228).
                if (e.target === null) return accept('resting', s.context, { type: 'text', value: s.context.committed });
                return changeTo(s, e.target, e.reason, e.originalEvent);
            },
            STEP: (s, e): ES => changeTo(s, e.next, e.reason, e.originalEvent),
            REQUESTED: (s, e): ES => {
                const pending = s.context.pending;
                if (!pending || pending.id !== e.id) return ignore(s, 'stale request');
                const cleared = { ...s.context, pending: null };
                // A refused request, or a controlled field, leaves the number alone and shows it again.
                if (e.cancelled || s.context.controlled) return accept('resting', cleared, { type: 'text', value: s.context.committed });
                return accept(
                    'resting',
                    { ...cleared, committed: pending.value },
                    { type: 'text', value: pending.value },
                    { type: 'accepted', value: pending.value, reason: pending.reason },
                    { type: 'hidden' },
                );
            },
            OPTIONS: (s, e): ES => {
                const effects: EditorEffect[] = [];
                const changed = !Object.is(e.committed, s.context.committed);
                const committed = e.controlled ? e.committed : s.context.committed;
                if (e.controlled && changed) effects.push({ type: 'text', value: committed }, { type: 'hidden' });
                else if (e.formatChanged) effects.push({ type: 'text', value: committed });
                return accept('resting', { ...s.context, controlled: e.controlled, committed }, ...effects);
            },
            INPUT: (s): ES => accept('resting', s.context, { type: 'hidden' }),
            DESTROY: (s): ES => accept('detached', s.context),
        },
    },
});

// ---------------------------------------------------------------------------
// stepper-repeat
// ---------------------------------------------------------------------------

export type RepeatState = 'idle' | 'pressed' | 'repeating' | 'detached';

export interface RepeatContext {
    readonly direction: '+' | '-' | null;
    /** A timer is scheduled (source `isSpinning`). */
    readonly spinning: boolean;
    /** A touch press was released before it ended (source `isUp`). */
    readonly touchUp: boolean;
    /** Incremented for each schedule; a tick from an older schedule is ignored. */
    readonly generation: number;
}

export type RepeatEvent =
    | { type: 'PRESS'; direction: '+' | '-'; touch: boolean }
    /** `movable` is observed by the controller from the accepted number and the limits. */
    | { type: 'TICK'; generation: number; movable: boolean }
    | { type: 'RELEASE'; touch: boolean }
    | { type: 'END'; touch: boolean }
    | { type: 'CANCEL' }
    | { type: 'DESTROY' };

export type RepeatEffect =
    | { type: 'step'; direction: '+' | '-' }
    | { type: 'schedule'; delay: number; generation: number; direction: '+' | '-' }
    | { type: 'cancel' };

type RS = Step<RepeatState, RepeatContext, RepeatEffect>;

/** Initial press: 400 ms for a mouse or keyboard press, 600 ms for touch (source 220-228). */
const FIRST_DELAY = 400;
const TOUCH_DELAY = 600;
const REPEAT_DELAY = 60;

function stopped(s: Snapshot<RepeatState, RepeatContext>, state: RepeatState, extra: Partial<RepeatContext> = {}, ...effects: RepeatEffect[]): RS {
    return accept(state, { ...s.context, spinning: false, direction: null, ...extra }, { type: 'cancel' }, ...effects);
}

export const stepperRepeatMachine = defineMachine<RepeatState, RepeatContext, RepeatEvent, RepeatEffect>({
    id: 'stepper-repeat',
    states: ['idle', 'pressed', 'repeating', 'detached'],
    on: {
        idle: {
            PRESS: (s, e): RS => {
                const generation = s.context.generation + 1;
                const base = { direction: e.direction, spinning: true, touchUp: false, generation };
                if (e.touch) {
                    // Touch waits: a release before the delay steps once (source onPressEnd, 278-287).
                    return accept('pressed', base, { type: 'schedule', delay: TOUCH_DELAY, generation, direction: e.direction });
                }
                return accept(
                    'pressed',
                    base,
                    { type: 'step', direction: e.direction },
                    { type: 'schedule', delay: FIRST_DELAY, generation, direction: e.direction },
                );
            },
        },
        pressed: {
            TICK: (s, e): RS => tick(s, e),
            RELEASE: (s, e): RS => stopped(s, 'idle', { touchUp: e.touch }),
            END: (s, e): RS => endPress(s, e),
            CANCEL: (s): RS => stopped(s, 'idle', { touchUp: false }),
            DESTROY: (s): RS => accept('detached', { ...s.context, spinning: false }, { type: 'cancel' }),
        },
        repeating: {
            TICK: (s, e): RS => tick(s, e),
            RELEASE: (s, e): RS => stopped(s, 'idle', { touchUp: e.touch }),
            END: (s, e): RS => endPress(s, e),
            CANCEL: (s): RS => stopped(s, 'idle', { touchUp: false }),
            DESTROY: (s): RS => accept('detached', { ...s.context, spinning: false }, { type: 'cancel' }),
        },
        detached: {},
    },
});

function tick(s: Snapshot<RepeatState, RepeatContext>, e: { generation: number; movable: boolean }): RS {
    const ctx = s.context;
    if (e.generation !== ctx.generation || !ctx.direction) return ignore(s, 'stale tick');
    if (!e.movable) return stopped(s, 'idle', { touchUp: ctx.touchUp });
    const generation = ctx.generation + 1;
    return accept(
        'repeating',
        { ...ctx, spinning: true, generation },
        { type: 'step', direction: ctx.direction },
        { type: 'schedule', delay: REPEAT_DELAY, generation, direction: ctx.direction },
    );
}

function endPress(s: Snapshot<RepeatState, RepeatContext>, e: { touch: boolean }): RS {
    const ctx = s.context;
    const direction = ctx.direction;
    // A touch that never spun steps once on release (source onPressEnd, 278-287).
    const stepOnce = e.touch && !ctx.spinning && ctx.touchUp && direction !== null;
    return stopped(s, 'idle', { touchUp: false }, ...(stepOnce ? [{ type: 'step' as const, direction }] : []));
}
