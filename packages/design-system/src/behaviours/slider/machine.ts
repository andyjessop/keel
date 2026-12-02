/**
 * The slider interaction owner (contract section 7). One flat machine per
 * attachment with three states: `idle`, `pointer` (one pointer session) and
 * `stopped`. Transitions are pure and synchronous. They decide what happens and
 * list effects; the owner in `index.ts` writes the DOM, dispatches events and
 * reports request outcomes back as `REQUESTED`.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import {
    keyAction,
    movedValue,
    movementFraction,
    pageSizeOf,
    percentOfValue,
    type Direction,
    type Orientation,
    pressTarget,
    type Range,
    restrictValues,
    settledValue,
    valueOfPercent,
} from './model';

export type SliderState = 'idle' | 'pointer' | 'stopped';
export type Reason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'native' | 'reset' | 'command';
export type EndReason = Reason | 'cancel';

export interface Session {
    readonly index: number;
    readonly kind: 'thumb' | 'track';
    readonly pointerId: number;
    readonly pointerType: string;
    /** Track fraction of the thumb; `null` until the first move, then taken from the accepted value. */
    readonly position: number | null;
    readonly lastX: number;
    readonly lastY: number;
    readonly changed: boolean;
}

export interface Proposal {
    readonly id: number;
    readonly index: number;
    /** The complete value array after this proposal. */
    readonly value: readonly number[];
    readonly reason: Reason;
    readonly endAfter: boolean;
    readonly native: boolean;
    readonly event?: Event;
}

export interface Ctx {
    readonly controlled: boolean;
    readonly scalar: boolean;
    readonly keys: readonly string[];
    readonly accepted: readonly number[];
    readonly defaults: readonly number[];
    readonly range: Range;
    readonly orientation: Orientation;
    readonly disabled: boolean;
    readonly direction: Direction;
    readonly session: Session | null;
    /** A native key step whose `change` has not arrived yet: its index, key and reason are known. */
    readonly pendingEnd: { readonly index: number; readonly key: string } | null;
    readonly outstanding: Proposal | null;
    /** Controlled: the thumb whose request was accepted and waits for the host to apply it. */
    readonly awaiting: number | null;
    readonly deferredReset: boolean;
    readonly nextId: number;
}

export type Ev =
    | { type: 'OPTIONS'; value: readonly number[] | undefined; defaults: readonly number[]; range: Range; orientation: Orientation; disabled: boolean }
    | { type: 'REFRESH'; direction: Direction }
    | {
          type: 'POINTER_DOWN';
          kind: 'thumb' | 'track';
          index: number;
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
          disabled: readonly boolean[];
          down: PointerEvent;
      }
    | { type: 'POINTER_SAMPLE'; pointerId: number; clientX: number; clientY: number; size: number; direction: Direction }
    | { type: 'POINTER_UP'; pointerId: number }
    | { type: 'POINTER_CANCEL'; pointerId: number }
    | {
          type: 'KEYDOWN';
          index: number;
          key: string;
          shift: boolean;
          alt: boolean;
          ctrl: boolean;
          meta: boolean;
          direction: Direction;
          disabled: readonly boolean[];
          event: Event;
      }
    | { type: 'KEYUP'; index: number; key: string }
    | { type: 'NATIVE_INPUT'; index: number; value: number; event: Event }
    | { type: 'NATIVE_CHANGE'; index: number }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'PROPOSE'; index: number; value: number; reason: Reason; native: boolean; endAfter: boolean }
    | { type: 'RESET' }
    | {
          type: 'COMMAND';
          index: number;
          name: 'set' | 'percent' | 'increment' | 'decrement';
          value: number;
          stepSize: number;
          disabled: boolean;
      }
    | { type: 'DESTROY' };

export type Effect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'changed'; index: number; value: readonly number[]; reason: Reason; dispatchInput: boolean }
    | { type: 'end'; index: number; reason: EndReason; dispatchChange: boolean }
    | { type: 'capture'; index: number; kind: 'thumb' | 'track'; down: PointerEvent }
    | { type: 'release' }
    | { type: 'focus'; index: number }
    | { type: 'prevent'; event: Event }
    | { type: 'inputFor'; index: number }
    | { type: 'resetAll' }
    | { type: 'destroy' };

type Snap = Snapshot<SliderState, Ctx>;
type Out = Step<SliderState, Ctx, Effect>;
type E<T extends Ev['type']> = Extract<Ev, { type: T }>;

/** The pointer type's reason (contract 7.2): mouse is `pointer`. */
export function reasonOf(pointerType: string): Reason {
    if (pointerType === 'touch') return 'touch';
    if (pointerType === 'pen') return 'pen';
    return 'pointer';
}

/** A new proposal that replaces one thumb's value. The caller decides whether it is worth making. */
function propose(
    c: Ctx,
    index: number,
    value: number,
    reason: Reason,
    endAfter: boolean,
    native: boolean,
    event?: Event,
): { ctx: Ctx; proposal: Proposal } {
    const next = c.accepted.map((current, position) => (position === index ? value : current));
    const proposal: Proposal = {
        id: c.nextId,
        index,
        value: next,
        reason,
        endAfter,
        native,
        ...(event ? { event } : {}),
    };
    return { ctx: { ...c, outstanding: proposal, nextId: c.nextId + 1 }, proposal };
}

function pointerDown(s: Snap, e: E<'POINTER_DOWN'>): Out {
    const c = s.context;
    if (e.button !== 0) return ignore(s, 'button');
    if (e.pointerType === 'mouse' && (e.alt || e.ctrl || e.meta)) return ignore(s, 'modifier');
    let index = e.index;
    let press: number | undefined;
    if (e.kind === 'track') {
        const target = pressTarget(c.accepted, e.fraction, c.range);
        index = target.index;
        press = target.value;
    }
    if (c.disabled || e.disabled[index]) return ignore(s, 'disabled');
    const session: Session = {
        index,
        kind: e.kind,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        position: null,
        lastX: e.clientX,
        lastY: e.clientY,
        changed: false,
    };
    let next: Ctx = { ...c, session, direction: e.direction };
    const effects: Effect[] = [{ type: 'prevent', event: e.down }, { type: 'focus', index }];
    if (press !== undefined) {
        const target = settledValue(c.accepted, index, press, c.range);
        if (target !== c.accepted[index]) {
            const made = propose(next, index, target, reasonOf(e.pointerType), false, false, e.down);
            next = made.ctx;
            effects.push({ type: 'request', proposal: made.proposal });
        }
    }
    // The request is queued before the capture, so the capture's first sample sees the accepted press value.
    effects.push({ type: 'capture', index, kind: e.kind, down: e.down });
    return accept('pointer', next, ...effects);
}

function pointerSample(s: Snap, e: E<'POINTER_SAMPLE'>): Out {
    const c = s.context;
    const session = c.session;
    if (!session || session.pointerId !== e.pointerId) return ignore(s, 'other-pointer');
    const start = session.position ?? percentOfValue(c.accepted[session.index] as number, c.range);
    const delta = movementFraction(e.clientX - session.lastX, e.clientY - session.lastY, e.size, c.orientation, e.direction);
    const position = Math.min(1, Math.max(0, start + delta));
    const nextSession: Session = { ...session, position, lastX: e.clientX, lastY: e.clientY };
    const base: Ctx = { ...c, session: nextSession, direction: e.direction };
    const target = settledValue(c.accepted, session.index, valueOfPercent(position, c.range), c.range);
    if (!(e.size > 0) || target === c.accepted[session.index]) return accept('pointer', base);
    const made = propose(base, session.index, target, reasonOf(session.pointerType), false, false);
    return accept('pointer', made.ctx, { type: 'request', proposal: made.proposal });
}

function endSession(s: Snap, pointerId: number, cancelled: boolean): Out {
    const c = s.context;
    const session = c.session;
    if (!session || session.pointerId !== pointerId) return ignore(s, 'other-pointer');
    const reason: EndReason = cancelled ? 'cancel' : reasonOf(session.pointerType);
    const effects: Effect[] = [
        { type: 'release' },
        { type: 'end', index: session.index, reason, dispatchChange: session.changed },
    ];
    if (c.deferredReset) effects.push({ type: 'resetAll' });
    return accept('idle', { ...c, session: null, deferredReset: false }, ...effects);
}

function keyDown(s: Snap, e: E<'KEYDOWN'>): Out {
    const c = s.context;
    if (c.disabled || e.disabled[e.index]) return ignore(s, 'disabled');
    const direction = e.direction;
    const base: Ctx = { ...c, direction };
    const action = keyAction(e.key, { shift: e.shift, alt: e.alt, ctrl: e.ctrl, meta: e.meta }, direction);
    if (action.kind === 'native') {
        const stepKey = e.key === 'Home' || e.key === 'End' || e.key.startsWith('Arrow');
        if (!stepKey || e.alt || e.ctrl || e.meta) return ignore(s, 'not-handled');
        // The browser steps natively; the step's change or the key's release closes the adjustment.
        return accept(s.state, { ...base, pendingEnd: { index: e.index, key: e.key } });
    }
    const range = c.range;
    const amount = action.page ? pageSizeOf(range) : range.step;
    const target = movedValue(c.accepted, e.index, action.sign, amount, range);
    const prevent = (): Effect => ({ type: 'prevent', event: e.event });
    if (target === c.accepted[e.index]) {
        // A key at a bound still completes an adjustment (source parity), without a request.
        return s.state === 'idle'
            ? accept(s.state, base, prevent(), { type: 'end', index: e.index, reason: 'keyboard', dispatchChange: false })
            : accept(s.state, base, prevent());
    }
    const endAfter = s.state === 'idle';
    const made = propose(base, e.index, target, 'keyboard', endAfter, false, e.event);
    return accept(s.state, made.ctx, prevent(), { type: 'request', proposal: made.proposal });
}

function keyUp(s: Snap, e: E<'KEYUP'>): Out {
    const c = s.context;
    const pending = c.pendingEnd;
    if (!pending || pending.index !== e.index || pending.key !== e.key) return ignore(s, 'no-pending');
    if (s.state === 'pointer') return accept(s.state, { ...c, pendingEnd: null });
    return accept(s.state, { ...c, pendingEnd: null }, { type: 'end', index: e.index, reason: 'keyboard', dispatchChange: false });
}

function nativeInput(s: Snap, e: E<'NATIVE_INPUT'>): Out {
    const c = s.context;
    if (!Number.isFinite(e.value)) return accept(s.state, c);
    const target = settledValue(c.accepted, e.index, e.value, c.range);
    if (target === c.accepted[e.index]) return accept(s.state, c);
    const reason: Reason = c.pendingEnd ? 'keyboard' : 'native';
    const made = propose(c, e.index, target, reason, false, true, e.event);
    return accept(s.state, made.ctx, { type: 'request', proposal: made.proposal });
}

function nativeChange(s: Snap, e: E<'NATIVE_CHANGE'>): Out {
    const c = s.context;
    // During a pointer session a key step does not end the adjustment; the release does (contract 6.2, SLIDER-135).
    if (s.state === 'pointer') return accept(s.state, { ...c, pendingEnd: null });
    const reason: EndReason = c.pendingEnd ? 'keyboard' : 'native';
    return accept(s.state, { ...c, pendingEnd: null }, { type: 'end', index: e.index, reason, dispatchChange: false });
}

function requested(s: Snap, e: E<'REQUESTED'>): Out {
    const c = s.context;
    const p = c.outstanding;
    if (!p || p.id !== e.id) return ignore(s, 'stale');
    const effects: Effect[] = [];
    let next: Ctx = { ...c, outstanding: null };
    const changed = !e.cancelled && p.value[p.index] !== c.accepted[p.index];
    if (c.controlled) {
        if (changed) {
            next = { ...next, awaiting: p.index };
            if (next.session) next = { ...next, session: { ...next.session, changed: true } };
        }
    } else if (changed) {
        next = { ...next, accepted: [...p.value] };
        if (next.session) next = { ...next, session: { ...next.session, changed: true } };
        effects.push({ type: 'changed', index: p.index, value: [...p.value], reason: p.reason, dispatchInput: !p.native });
    }
    if (p.endAfter) effects.push({ type: 'end', index: p.index, reason: p.reason, dispatchChange: changed });
    return accept(s.state, next, ...effects);
}

function propose_(s: Snap, e: E<'PROPOSE'>): Out {
    const c = s.context;
    const target = settledValue(c.accepted, e.index, e.value, c.range);
    if (target === c.accepted[e.index]) return ignore(s, 'unchanged');
    const made = propose(c, e.index, target, e.reason, e.endAfter, e.native);
    return accept(s.state, made.ctx, { type: 'request', proposal: made.proposal });
}

function reset(s: Snap): Out {
    const c = s.context;
    if (s.state === 'pointer') return accept(s.state, { ...c, deferredReset: true });
    return accept(s.state, c, { type: 'resetAll' });
}

function command(s: Snap, e: E<'COMMAND'>): Out {
    const c = s.context;
    if (s.state === 'pointer') return ignore(s, 'session-active');
    if (c.disabled || e.disabled) return reject(s, 'disabled');
    const range = c.range;
    let target: number;
    switch (e.name) {
        case 'set':
            target = settledValue(c.accepted, e.index, e.value, range);
            break;
        case 'percent':
            target = settledValue(c.accepted, e.index, valueOfPercent(e.value, range), range);
            break;
        case 'increment':
            target = movedValue(c.accepted, e.index, 1, e.stepSize, range);
            break;
        case 'decrement':
            target = movedValue(c.accepted, e.index, -1, e.stepSize, range);
            break;
    }
    if (target === c.accepted[e.index]) return ignore(s, 'unchanged');
    const made = propose(c, e.index, target, 'command', false, false);
    return accept(s.state, made.ctx, { type: 'request', proposal: made.proposal });
}

function options(s: Snap, e: E<'OPTIONS'>): Out {
    const c = s.context;
    const base = c.controlled && e.value ? e.value : c.accepted;
    const accepted = restrictValues(base, e.range);
    let next: Ctx = {
        ...c,
        accepted,
        defaults: restrictValues(e.defaults, e.range),
        range: e.range,
        orientation: e.orientation,
        disabled: e.disabled,
    };
    const effects: Effect[] = [];
    if (c.awaiting !== null) {
        next = { ...next, awaiting: null };
        if (accepted[c.awaiting] !== c.accepted[c.awaiting]) effects.push({ type: 'inputFor', index: c.awaiting });
    }
    if (s.state === 'pointer' && e.disabled) {
        const session = c.session as Session;
        return accept(
            'idle',
            { ...next, session: null, deferredReset: false },
            { type: 'release' },
            { type: 'end', index: session.index, reason: 'cancel', dispatchChange: session.changed },
            ...effects,
        );
    }
    return accept(s.state, next, ...effects);
}

function refresh(s: Snap, e: E<'REFRESH'>): Out {
    return accept(s.state, { ...s.context, direction: e.direction });
}

const shared = {
    POINTER_DOWN: pointerDown,
    KEYDOWN: keyDown,
    KEYUP: keyUp,
    NATIVE_INPUT: nativeInput,
    NATIVE_CHANGE: nativeChange,
    REQUESTED: requested,
    RESET: (s: Snap) => reset(s),
    COMMAND: command,
    PROPOSE: propose_,
    OPTIONS: options,
    REFRESH: refresh,
};

export const sliderMachine = defineMachine<SliderState, Ctx, Ev, Effect>({
    id: 'slider/interaction',
    states: ['idle', 'pointer', 'stopped'],
    on: {
        idle: {
            ...shared,
        },
        pointer: {
            ...shared,
            POINTER_DOWN: (s: Snap) => ignore(s, 'session-active'),
            POINTER_SAMPLE: pointerSample,
            POINTER_UP: (s: Snap, e: E<'POINTER_UP'>) => endSession(s, e.pointerId, false),
            POINTER_CANCEL: (s: Snap, e: E<'POINTER_CANCEL'>) => endSession(s, e.pointerId, true),
            COMMAND: (s: Snap) => ignore(s, 'session-active'),
            PROPOSE: (s: Snap) => ignore(s, 'session-active'),
        },
        stopped: {},
    },
    any: {
        DESTROY: (s: Snap): Out =>
            accept(
                'stopped',
                { ...s.context, session: null, pendingEnd: null, outstanding: null, awaiting: null, deferredReset: false },
                { type: 'release' },
                { type: 'destroy' },
            ),
    },
});

