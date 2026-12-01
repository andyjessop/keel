/**
 * The interaction owner for `ui-color-slider`: one native range input that adjusts one
 * colour channel. It is the slider's single-thumb machine (`../slider/machine.ts`) with two
 * differences that a colour channel needs.
 *
 *   - Page steps use the channel's own page size (the colour model's `pageSize`, such as 17
 *     for red), not the slider's tenth-of-span rule. The page size travels in the context.
 *   - A channel or colour-space change during a drag cancels the session (`CANCEL`), so an
 *     older pointer sample can never be applied to a replacement channel.
 *
 * The machine holds channel numbers only. The controller keeps the colour they belong to,
 * so the accepted colour is the controller's, and this machine decides when a value may move.
 *
 *   idle     --POINTER_DOWN-->  pointer   (capture the pointer; a track press may propose)
 *   pointer  --POINTER_UP-->    idle      (end with the pointer's reason)
 *   pointer  --POINTER_CANCEL-> idle      (end with reason "cancel")
 *   pointer  --CANCEL-->        idle      (a channel, space or disabled change: end "cancel")
 *   any      --DESTROY-->       stopped
 */
import { accept, defineMachine, ignore, type Snapshot, type Step } from '../../internal/machine';
import {
    keyAction,
    movedValue,
    movementFraction,
    percentOfValue,
    type Direction,
    type Orientation,
    type Range,
    settledValue,
    valueOfPercent,
} from '../slider/model';

export type ColorSliderState = 'idle' | 'pointer' | 'stopped';
export type Reason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'native' | 'reset';
export type EndReason = Reason | 'cancel';

export interface Session {
    readonly kind: 'thumb' | 'track';
    readonly pointerId: number;
    readonly pointerType: string;
    /** Track fraction of the thumb; null until the first move, then taken from the accepted value. */
    readonly position: number | null;
    readonly lastX: number;
    readonly lastY: number;
    readonly changed: boolean;
}

export interface Proposal {
    readonly id: number;
    /** The channel value after this proposal. */
    readonly value: number;
    readonly reason: Reason;
    readonly endAfter: boolean;
    readonly native: boolean;
    readonly event?: Event;
}

export interface Ctx {
    readonly controlled: boolean;
    /** The accepted channel value, in the configured colour space. */
    readonly accepted: number;
    /** The channel value of the default colour (the reset target). */
    readonly defaults: number;
    readonly range: Range;
    /** The channel's own page size (the colour model's `pageSize`). */
    readonly pageSize: number;
    readonly orientation: Orientation;
    readonly disabled: boolean;
    readonly direction: Direction;
    readonly session: Session | null;
    /** A native key step whose `change` has not arrived yet: the key that made it. */
    readonly pendingEnd: string | null;
    readonly outstanding: Proposal | null;
    /** Controlled: a request was accepted and the host has not applied it yet. */
    readonly awaiting: boolean;
    readonly deferredReset: boolean;
    readonly nextId: number;
}

export type Ev =
    | {
          type: 'OPTIONS';
          /** The channel value of the accepted colour under the new options. */
          value: number;
          defaults: number;
          range: Range;
          pageSize: number;
          orientation: Orientation;
          disabled: boolean;
      }
    | { type: 'REFRESH'; direction: Direction }
    | {
          type: 'POINTER_DOWN';
          kind: 'thumb' | 'track';
          fraction: number;
          pointerId: number;
          pointerType: string;
          button: number;
          alt: boolean;
          ctrl: boolean;
          meta: boolean;
          clientX: number;
          clientY: number;
          direction: Direction;
          disabled: boolean;
          down: PointerEvent;
      }
    | { type: 'POINTER_SAMPLE'; pointerId: number; clientX: number; clientY: number; size: number; direction: Direction }
    | { type: 'POINTER_UP'; pointerId: number }
    | { type: 'POINTER_CANCEL'; pointerId: number }
    | { type: 'CANCEL' }
    | { type: 'KEYDOWN'; key: string; shift: boolean; alt: boolean; ctrl: boolean; meta: boolean; direction: Direction; disabled: boolean; event: Event }
    | { type: 'KEYUP'; key: string }
    | { type: 'NATIVE_INPUT'; value: number; event: Event }
    | { type: 'NATIVE_CHANGE' }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'RESET' }
    | { type: 'DESTROY' };

export type Effect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'changed'; value: number; reason: Reason; dispatchInput: boolean }
    | { type: 'end'; reason: EndReason; dispatchChange: boolean }
    | { type: 'capture'; kind: 'thumb' | 'track'; down: PointerEvent }
    | { type: 'release' }
    | { type: 'focus' }
    | { type: 'prevent'; event: Event }
    | { type: 'inputFor' }
    | { type: 'resetAll' }
    | { type: 'destroy' };

type Snap = Snapshot<ColorSliderState, Ctx>;
type Out = Step<ColorSliderState, Ctx, Effect>;
type E<T extends Ev['type']> = Extract<Ev, { type: T }>;

/** The pointer type's reason (contract section 5): a mouse press is `pointer`. */
export function reasonOf(pointerType: string): Reason {
    if (pointerType === 'touch') return 'touch';
    if (pointerType === 'pen') return 'pen';
    return 'pointer';
}

function propose(c: Ctx, value: number, reason: Reason, endAfter: boolean, native: boolean, event?: Event): { ctx: Ctx; proposal: Proposal } {
    const proposal: Proposal = { id: c.nextId, value, reason, endAfter, native, ...(event ? { event } : {}) };
    return { ctx: { ...c, outstanding: proposal, nextId: c.nextId + 1 }, proposal };
}

function pointerDown(s: Snap, e: E<'POINTER_DOWN'>): Out {
    const c = s.context;
    if (e.button !== 0) return ignore(s, 'button');
    if (e.pointerType === 'mouse' && (e.alt || e.ctrl || e.meta)) return ignore(s, 'modifier');
    if (c.disabled || e.disabled) return ignore(s, 'disabled');
    const session: Session = {
        kind: e.kind,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        position: null,
        lastX: e.clientX,
        lastY: e.clientY,
        changed: false,
    };
    let next: Ctx = { ...c, session, direction: e.direction };
    const effects: Effect[] = [{ type: 'prevent', event: e.down }, { type: 'focus' }];
    if (e.kind === 'track') {
        const press = valueOfPercent(e.fraction, c.range);
        const target = settledValue([c.accepted], 0, press, c.range);
        if (target !== c.accepted) {
            const made = propose(next, target, reasonOf(e.pointerType), false, false, e.down);
            next = made.ctx;
            effects.push({ type: 'request', proposal: made.proposal });
        }
    }
    // The request is queued before the capture, so the capture's first sample sees the accepted press value.
    effects.push({ type: 'capture', kind: e.kind, down: e.down });
    return accept('pointer', next, ...effects);
}

function pointerSample(s: Snap, e: E<'POINTER_SAMPLE'>): Out {
    const c = s.context;
    const session = c.session;
    if (!session || session.pointerId !== e.pointerId) return ignore(s, 'other-pointer');
    const start = session.position ?? percentOfValue(c.accepted, c.range);
    const delta = movementFraction(e.clientX - session.lastX, e.clientY - session.lastY, e.size, c.orientation, e.direction);
    const position = Math.min(1, Math.max(0, start + delta));
    const nextSession: Session = { ...session, position, lastX: e.clientX, lastY: e.clientY };
    const base: Ctx = { ...c, session: nextSession, direction: e.direction };
    const target = settledValue([c.accepted], 0, valueOfPercent(position, c.range), c.range);
    if (!(e.size > 0) || target === c.accepted) return accept('pointer', base);
    const made = propose(base, target, reasonOf(session.pointerType), false, false);
    return accept('pointer', made.ctx, { type: 'request', proposal: made.proposal });
}

function endSession(s: Snap, pointerId: number, cancelled: boolean): Out {
    const c = s.context;
    const session = c.session;
    if (!session || session.pointerId !== pointerId) return ignore(s, 'other-pointer');
    const reason: EndReason = cancelled ? 'cancel' : reasonOf(session.pointerType);
    const effects: Effect[] = [{ type: 'release' }, { type: 'end', reason, dispatchChange: session.changed }];
    if (c.deferredReset) effects.push({ type: 'resetAll' });
    return accept('idle', { ...c, session: null, deferredReset: false }, ...effects);
}

function keyDown(s: Snap, e: E<'KEYDOWN'>): Out {
    const c = s.context;
    if (c.disabled || e.disabled) return ignore(s, 'disabled');
    const base: Ctx = { ...c, direction: e.direction };
    const action = keyAction(e.key, { shift: e.shift, alt: e.alt, ctrl: e.ctrl, meta: e.meta }, e.direction);
    if (action.kind === 'native') {
        const stepKey = e.key === 'Home' || e.key === 'End' || e.key.startsWith('Arrow');
        if (!stepKey || e.alt || e.ctrl || e.meta) return ignore(s, 'not-handled');
        // The browser steps natively; the step's change, or the key's release, closes the adjustment.
        return accept(s.state, { ...base, pendingEnd: e.key });
    }
    const amount = action.page ? c.pageSize : c.range.step;
    const target = movedValue([c.accepted], 0, action.sign, amount, c.range);
    const prevent = (): Effect => ({ type: 'prevent', event: e.event });
    if (target === c.accepted) {
        // A key at a bound still completes an adjustment (source parity), without a request.
        return s.state === 'idle'
            ? accept(s.state, base, prevent(), { type: 'end', reason: 'keyboard', dispatchChange: false })
            : accept(s.state, base, prevent());
    }
    const endAfter = s.state === 'idle';
    const made = propose(base, target, 'keyboard', endAfter, false, e.event);
    return accept(s.state, made.ctx, prevent(), { type: 'request', proposal: made.proposal });
}

function keyUp(s: Snap, e: E<'KEYUP'>): Out {
    const c = s.context;
    if (c.pendingEnd === null || c.pendingEnd !== e.key) return ignore(s, 'no-pending');
    if (s.state === 'pointer') return accept(s.state, { ...c, pendingEnd: null });
    return accept(s.state, { ...c, pendingEnd: null }, { type: 'end', reason: 'keyboard', dispatchChange: false });
}

function nativeInput(s: Snap, e: E<'NATIVE_INPUT'>): Out {
    const c = s.context;
    if (!Number.isFinite(e.value)) return accept(s.state, c);
    const target = settledValue([c.accepted], 0, e.value, c.range);
    if (target === c.accepted) return accept(s.state, c);
    const reason: Reason = c.pendingEnd !== null ? 'keyboard' : 'native';
    const made = propose(c, target, reason, false, true, e.event);
    return accept(s.state, made.ctx, { type: 'request', proposal: made.proposal });
}

function nativeChange(s: Snap): Out {
    const c = s.context;
    // During a pointer session a key step does not end the adjustment; the release does.
    if (s.state === 'pointer') return accept(s.state, { ...c, pendingEnd: null });
    const reason: EndReason = c.pendingEnd !== null ? 'keyboard' : 'native';
    return accept(s.state, { ...c, pendingEnd: null }, { type: 'end', reason, dispatchChange: false });
}

function requested(s: Snap, e: E<'REQUESTED'>): Out {
    const c = s.context;
    const p = c.outstanding;
    if (!p || p.id !== e.id) return ignore(s, 'stale');
    const effects: Effect[] = [];
    let next: Ctx = { ...c, outstanding: null };
    const changed = !e.cancelled && p.value !== c.accepted;
    if (c.controlled) {
        if (changed) {
            next = { ...next, awaiting: true };
            if (next.session) next = { ...next, session: { ...next.session, changed: true } };
        }
    } else if (changed) {
        next = { ...next, accepted: p.value };
        if (next.session) next = { ...next, session: { ...next.session, changed: true } };
        effects.push({ type: 'changed', value: p.value, reason: p.reason, dispatchInput: !p.native });
    }
    if (p.endAfter) effects.push({ type: 'end', reason: p.reason, dispatchChange: changed });
    return accept(s.state, next, ...effects);
}

/**
 * Form reset: propose the default channel value as a native change (the browser has already restored
 * the input). During a session the reset waits for the release, so it cannot move a dragged thumb.
 */
function reset(s: Snap): Out {
    const c = s.context;
    if (s.state === 'pointer') return accept(s.state, { ...c, deferredReset: true });
    if (c.accepted === c.defaults) return ignore(s, 'unchanged');
    const made = propose(c, c.defaults, 'reset', false, true);
    return accept(s.state, made.ctx, { type: 'request', proposal: made.proposal });
}

function options(s: Snap, e: E<'OPTIONS'>): Out {
    const c = s.context;
    const accepted = settledValue([e.value], 0, e.value, e.range);
    let next: Ctx = {
        ...c,
        accepted,
        defaults: settledValue([e.defaults], 0, e.defaults, e.range),
        range: e.range,
        pageSize: e.pageSize,
        orientation: e.orientation,
        disabled: e.disabled,
    };
    const effects: Effect[] = [];
    if (c.awaiting) {
        next = { ...next, awaiting: false };
        // The host applied a different value than the native input shows: resynchronise the input.
        if (accepted !== c.accepted) effects.push({ type: 'inputFor' });
    }
    if (s.state === 'pointer' && e.disabled) {
        const session = c.session as Session;
        return accept(
            'idle',
            { ...next, session: null, deferredReset: false },
            { type: 'release' },
            { type: 'end', reason: 'cancel', dispatchChange: session.changed },
            ...effects,
        );
    }
    return accept(s.state, next, ...effects);
}

function cancel(s: Snap): Out {
    const session = s.context.session;
    if (s.state !== 'pointer' || !session) return ignore(s, 'no session to cancel');
    return accept(
        'idle',
        { ...s.context, session: null, deferredReset: false },
        { type: 'release' },
        { type: 'end', reason: 'cancel', dispatchChange: session.changed },
    );
}

function refresh(s: Snap, e: E<'REFRESH'>): Out {
    return accept(s.state, { ...s.context, direction: e.direction });
}

const shared = {
    POINTER_DOWN: pointerDown,
    KEYDOWN: keyDown,
    KEYUP: keyUp,
    NATIVE_INPUT: nativeInput,
    NATIVE_CHANGE: (s: Snap) => nativeChange(s),
    REQUESTED: requested,
    RESET: (s: Snap) => reset(s),
    OPTIONS: options,
    REFRESH: refresh,
};

export const colorSliderMachine = defineMachine<ColorSliderState, Ctx, Ev, Effect>({
    id: 'color-slider/interaction',
    states: ['idle', 'pointer', 'stopped'],
    on: {
        idle: {
            ...shared,
            POINTER_UP: (s: Snap, e: E<'POINTER_UP'>) => endSession(s, e.pointerId, false),
            POINTER_CANCEL: (s: Snap, e: E<'POINTER_CANCEL'>) => endSession(s, e.pointerId, true),
            CANCEL: (s: Snap) => ignore(s, 'no session to cancel'),
        },
        pointer: {
            ...shared,
            POINTER_DOWN: (s: Snap) => ignore(s, 'session-active'),
            POINTER_SAMPLE: pointerSample,
            POINTER_UP: (s: Snap, e: E<'POINTER_UP'>) => endSession(s, e.pointerId, false),
            POINTER_CANCEL: (s: Snap, e: E<'POINTER_CANCEL'>) => endSession(s, e.pointerId, true),
            CANCEL: (s: Snap) => cancel(s),
        },
        stopped: {},
    },
    any: {
        DESTROY: (s: Snap): Out =>
            accept(
                'stopped',
                { ...s.context, session: null, pendingEnd: null, outstanding: null, awaiting: false, deferredReset: false },
                { type: 'release' },
                { type: 'destroy' },
            ),
    },
});
