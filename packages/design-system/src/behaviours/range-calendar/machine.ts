/**
 * The two flat machines of the range calendar (contract section 6).
 *
 * `range` owns the committed range, the anchor and the selection session;
 * `pointer` owns one pointer gesture (touch delay, drag, release). Transitions
 * are pure and synchronous (the host's availability callback is the one
 * callback they may call); every DOM read or write is an effect or a listener
 * that reports what it observed as an event.
 */
import { type Calendar, type CalendarDate, isSameDay, parseDate, toCalendar } from '../../internal/date';
import { accept, defineMachine, ignore, reject, type Machine } from '../../internal/machine';
import {
    advanceTarget,
    committed,
    endpointsInvalid,
    makeRange,
    type Ordered,
    proposed,
    type RangeCore,
    sameRange,
    select,
} from './model';
import type { RangeNorm } from './options';
import type { CommitBehavior, RangeReason, RangeValue } from './types';

export type RangeState = 'starting' | 'resting' | 'choosingEnd' | 'detached';

export interface RangeCtx extends RangeCore {
    readonly session: number;
    /** The pointer gesture that started this session, or null. */
    readonly gesture: number | null;
    /** The session was started by pressing an end of the committed range. */
    readonly boundary: boolean;
    readonly epoch: number;
}

export interface Seen {
    readonly cal: Calendar;
    readonly focused: CalendarDate;
    readonly visibleStart: CalendarDate;
}

export type PointerKind = 'mouse' | 'pen' | 'touch';

export type RangeEvent =
    | ({ type: 'INIT'; options: RangeNorm } & Seen)
    | ({ type: 'UPDATE'; options: RangeNorm } & Seen)
    | ({ type: 'REFRESH' } & Seen)
    | { type: 'PREVIEW_END'; focused: CalendarDate; visibleStart: CalendarDate }
    | { type: 'PRESS_START'; date: string; gesture: number; pointerType: PointerKind; delayed: boolean; originalEvent?: Event }
    | { type: 'TAP_START'; date: string; pointerType: PointerKind; originalEvent?: Event }
    | { type: 'ACTIVATE'; date: string; reason: 'keyboard' | 'virtual'; originalEvent?: Event }
    | { type: 'RELEASE'; date: string; session: number; pressedHere: boolean; pointerType: PointerKind; originalEvent?: Event }
    | { type: 'OUTSIDE_RELEASE'; session: number; originalEvent?: Event }
    | { type: 'BLUR'; session: number }
    | { type: 'CANCEL'; reason: 'escape' | 'gesture' | 'options'; gesture?: number }
    | { type: 'FOLLOW'; date: string; reason: RangeReason & ('pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual'); originalEvent?: Event }
    | { type: 'COMMIT_VALUE'; range: RangeValue | null; reason: RangeReason; epoch: number }
    | { type: 'DESTROY' };

type FocusKind = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';

export type RangeEffect =
    | { type: 'pushOptions' }
    | { type: 'publishOverlay' }
    | { type: 'requestValue'; range: Ordered | null; reason: RangeReason; epoch: number; originalEvent?: Event }
    | { type: 'notifyChange'; range: RangeValue | null; reason: RangeReason }
    | { type: 'follow'; date: string; reason: FocusKind; originalEvent?: Event }
    | { type: 'moveFocus'; date: string; reason: FocusKind; originalEvent?: Event }
    | { type: 'advance'; date: CalendarDate; originalEvent?: Event }
    | { type: 'tellPointer'; state: 'started' | 'ended'; gesture: number | null; session: number }
    | { type: 'release' };

const focusKind = (pointerType: PointerKind): FocusKind => (pointerType === 'mouse' ? 'pointer' : pointerType);
const releaseReason = focusKind;

const display = (iso: string, cal: Calendar): CalendarDate => toCalendar(parseDate(iso), cal);
const original = (event: Event | undefined): { originalEvent?: Event } => (event ? { originalEvent: event } : {});

function seen(ctx: RangeCtx, e: Seen): RangeCtx {
    return { ...ctx, cal: e.cal, focused: e.focused, visibleStart: e.visibleStart };
}

/** Is `date` an end of a valid committed range that a press could drag? Returns the other end. */
function boundaryOther(ctx: RangeCtx, date: CalendarDate): CalendarDate | null {
    const range = committed(ctx);
    if (!range) return null;
    if (ctx.opts.invalid || endpointsInvalid(ctx)) return null;
    if (isSameDay(date, range.start)) return range.end;
    if (isSameDay(date, range.end)) return range.start;
    return null;
}

const ended = (ctx: RangeCtx): RangeCtx => ({ ...ctx, anchor: null, session: ctx.session + 1, gesture: null, boundary: false });

function settle(prev: RangeCtx, next: RangeCtx): RangeEffect[] {
    return [{ type: 'publishOverlay' }, { type: 'tellPointer', state: 'ended', gesture: prev.gesture, session: next.session }];
}

/** The commit-behaviour triggers (`OUTSIDE_RELEASE` and `BLUR`): the session ends first, then the policy runs. */
function policy(ctx: RangeCtx, reason: 'outside-release' | 'blur', event?: Event): [RangeCtx, RangeEffect[]] {
    const next = ended(ctx);
    const effects: RangeEffect[] = [];
    const behaviour: CommitBehavior = ctx.opts.commitBehavior;
    if (behaviour === 'select') {
        const end = ctx.anchor ? select(ctx, ctx.focused) : null;
        if (ctx.anchor && end) effects.push({ type: 'requestValue', range: makeRange(ctx.anchor, end) as Ordered, reason, epoch: ctx.epoch, ...original(event) });
    } else if (behaviour === 'clear') {
        effects.push({ type: 'requestValue', range: null, reason, epoch: ctx.epoch, ...original(event) });
    }
    effects.push(...settle(ctx, next));
    return [next, effects];
}

const go = (state: RangeState, context: RangeCtx, ...effects: RangeEffect[]) => accept<RangeState, RangeCtx, RangeEffect>(state, context, ...effects);
const skip = (snapshot: { state: RangeState; context: RangeCtx }, reason: string) => ignore<RangeState, RangeCtx, RangeEffect>(snapshot, reason);
const deny = (snapshot: { state: RangeState; context: RangeCtx }, reason: string) => reject<RangeState, RangeCtx, RangeEffect>(snapshot, reason);

export const rangeMachine: Machine<RangeState, RangeCtx, RangeEvent, RangeEffect> = defineMachine<RangeState, RangeCtx, RangeEvent, RangeEffect>({
    id: 'range',
    states: ['starting', 'resting', 'choosingEnd', 'detached'],
    any: {
        DESTROY: (s) => go('detached', s.context, { type: 'release' }),
    },
    on: {
        starting: {
            INIT: (s, e) => {
                const ctx: RangeCtx = {
                    ...s.context,
                    opts: e.options,
                    value: e.options.valueControlled ? e.options.value : e.options.defaultValue,
                    cal: e.cal,
                    focused: e.focused,
                    visibleStart: e.visibleStart,
                };
                return go('resting', ctx);
            },
        },
        resting: {
            UPDATE: (s, e) => {
                const prev = s.context;
                if (e.options.valueControlled !== prev.opts.valueControlled || e.options.focusControlled !== prev.opts.focusControlled)
                    return deny(s, 'control mode cannot change during an attachment');
                const next: RangeCtx = {
                    ...seen(prev, e),
                    opts: e.options,
                    value: e.options.valueControlled ? e.options.value : prev.value,
                    epoch: prev.epoch + 1,
                };
                return go('resting', next, { type: 'pushOptions' }, { type: 'publishOverlay' });
            },
            REFRESH: (s, e) => {
                const prev = s.context;
                const next = seen(prev, e);
                if (next.cal.identifier === prev.cal.identifier && isSameDay(next.focused, prev.focused) && isSameDay(next.visibleStart, prev.visibleStart))
                    return skip(s, 'unchanged');
                return go('resting', next, { type: 'publishOverlay' });
            },
            PREVIEW_END: (s, e) => go('resting', { ...s.context, focused: e.focused, visibleStart: e.visibleStart }),
            PRESS_START: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.disabled) return deny(s, 'disabled');
                if (ctx.opts.readOnly) return go('resting', ctx, { type: 'moveFocus', date: e.date, reason: focusKind(e.pointerType), ...original(e.originalEvent) });
                const date = display(e.date, ctx.cal);
                const other = boundaryOther(ctx, date);
                const anchor = other ?? select(ctx, date);
                if (!anchor) return skip(s, 'no available date');
                const next: RangeCtx = { ...ctx, anchor, session: ctx.session + 1, gesture: e.gesture, boundary: other !== null };
                return go(
                    'choosingEnd',
                    next,
                    { type: 'moveFocus', date: e.date, reason: focusKind(e.pointerType), ...original(e.originalEvent) },
                    { type: 'publishOverlay' },
                    { type: 'tellPointer', state: 'started', gesture: e.gesture, session: next.session },
                );
            },
            TAP_START: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.disabled) return deny(s, 'disabled');
                if (ctx.opts.readOnly) return deny(s, 'readOnly');
                const anchor = select(ctx, display(e.date, ctx.cal));
                if (!anchor) return skip(s, 'no available date');
                const next: RangeCtx = { ...ctx, anchor, session: ctx.session + 1, gesture: null, boundary: false };
                return go('choosingEnd', next, { type: 'moveFocus', date: e.date, reason: focusKind(e.pointerType), ...original(e.originalEvent) }, { type: 'publishOverlay' });
            },
            ACTIVATE: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.disabled) return deny(s, 'disabled');
                if (ctx.opts.readOnly) return deny(s, 'readOnly');
                const date = display(e.date, ctx.cal);
                const anchor = select(ctx, date);
                if (!anchor) return skip(s, 'no available date');
                const next: RangeCtx = { ...ctx, anchor, session: ctx.session + 1, gesture: null, boundary: false };
                const effects: RangeEffect[] = [{ type: 'publishOverlay' }];
                if (e.reason === 'keyboard') effects.push({ type: 'advance', date: anchor, ...original(e.originalEvent) });
                else effects.push({ type: 'moveFocus', date: e.date, reason: 'virtual', ...original(e.originalEvent) });
                return go('choosingEnd', next, ...effects);
            },
            RELEASE: (s) => skip(s, 'no session'),
            OUTSIDE_RELEASE: (s) => skip(s, 'no session'),
            BLUR: (s) => skip(s, 'no session'),
            CANCEL: (s) => skip(s, 'no session'),
            FOLLOW: (s, e) => go('resting', s.context, { type: 'moveFocus', date: e.date, reason: e.reason, ...original(e.originalEvent) }),
            COMMIT_VALUE: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.valueControlled) return deny(s, 'controlled value waits for the host');
                if (e.epoch !== ctx.epoch) return skip(s, 'stale commit');
                const changed = !sameRange(ctx.value, e.range);
                const next: RangeCtx = { ...ctx, value: e.range };
                const effects: RangeEffect[] = [{ type: 'publishOverlay' }];
                if (changed) effects.push({ type: 'notifyChange', range: e.range, reason: e.reason });
                return go('resting', next, ...effects);
            },
        },
        choosingEnd: {
            PREVIEW_END: (s, e) => go('choosingEnd', { ...s.context, focused: e.focused, visibleStart: e.visibleStart }, { type: 'publishOverlay' }),
            UPDATE: (s, e) => {
                const prev = s.context;
                if (e.options.valueControlled !== prev.opts.valueControlled || e.options.focusControlled !== prev.opts.focusControlled)
                    return deny(s, 'control mode cannot change during an attachment');
                const value = e.options.valueControlled ? e.options.value : prev.value;
                const next: RangeCtx = { ...seen(prev, e), opts: e.options, value, epoch: prev.epoch + 1 };
                const replaced = e.options.valueControlled && !sameRange(prev.value, value);
                if (replaced || e.options.disabled || e.options.readOnly) {
                    const done = ended(next);
                    return go('resting', done, { type: 'pushOptions' }, ...settle(prev, done));
                }
                return go('choosingEnd', next, { type: 'pushOptions' }, { type: 'publishOverlay' });
            },
            REFRESH: (s, e) => {
                const prev = s.context;
                const next = seen(prev, e);
                const anchor = prev.anchor && next.cal.identifier !== prev.cal.identifier ? toCalendar(prev.anchor, next.cal) : prev.anchor;
                if (next.cal.identifier === prev.cal.identifier && isSameDay(next.focused, prev.focused) && isSameDay(next.visibleStart, prev.visibleStart))
                    return skip(s, 'unchanged');
                return go('choosingEnd', { ...next, anchor }, { type: 'publishOverlay' });
            },
            PRESS_START: (s) => skip(s, 'session active'),
            TAP_START: (s) => skip(s, 'session active'),
            RELEASE: (s, e) => {
                const ctx = s.context;
                if (e.session !== ctx.session) return skip(s, 'obsolete session');
                if (e.pressedHere) {
                    if (!ctx.boundary) return skip(s, 'start press');
                    // A boundary press released on its own cell restarts the selection from that date.
                    const anchor = display(e.date, ctx.cal);
                    return go('choosingEnd', { ...ctx, anchor, session: ctx.session + 1, boundary: false }, { type: 'publishOverlay' });
                }
                return complete(s, ctx, e.date, releaseReason(e.pointerType), e.originalEvent);
            },
            ACTIVATE: (s, e) => complete(s, s.context, e.date, e.reason, e.originalEvent),
            OUTSIDE_RELEASE: (s, e) => {
                if (e.session !== s.context.session) return skip(s, 'obsolete session');
                const [next, effects] = policy(s.context, 'outside-release', e.originalEvent);
                return go('resting', next, ...effects);
            },
            BLUR: (s, e) => {
                if (e.session !== s.context.session) return skip(s, 'obsolete session');
                const [next, effects] = policy(s.context, 'blur');
                return go('resting', next, ...effects);
            },
            CANCEL: (s, e) => {
                const ctx = s.context;
                if (e.reason === 'gesture' && (ctx.gesture === null || ctx.gesture !== e.gesture)) return skip(s, 'another gesture');
                const next = ended(ctx);
                return go('resting', next, ...settle(ctx, next));
            },
            FOLLOW: (s, e) => go('choosingEnd', s.context, { type: 'moveFocus', date: e.date, reason: e.reason, ...original(e.originalEvent) }),
            COMMIT_VALUE: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.valueControlled) return deny(s, 'controlled value waits for the host');
                if (e.epoch !== ctx.epoch) return skip(s, 'stale commit');
                const changed = !sameRange(ctx.value, e.range);
                const effects: RangeEffect[] = [{ type: 'publishOverlay' }];
                if (changed) effects.push({ type: 'notifyChange', range: e.range, reason: e.reason });
                return go('choosingEnd', { ...ctx, value: e.range }, ...effects);
            },
        },
        detached: {
            INIT: (s) => skip(s, 'detached'),
            UPDATE: (s) => skip(s, 'detached'),
            REFRESH: (s) => skip(s, 'detached'),
            PREVIEW_END: (s) => skip(s, 'detached'),
            PRESS_START: (s) => skip(s, 'detached'),
            TAP_START: (s) => skip(s, 'detached'),
            ACTIVATE: (s) => skip(s, 'detached'),
            RELEASE: (s) => skip(s, 'detached'),
            OUTSIDE_RELEASE: (s) => skip(s, 'detached'),
            BLUR: (s) => skip(s, 'detached'),
            CANCEL: (s) => skip(s, 'detached'),
            FOLLOW: (s) => skip(s, 'detached'),
            COMMIT_VALUE: (s) => skip(s, 'detached'),
            DESTROY: (s) => skip(s, 'detached'),
        },
    },
});

function complete(
    s: { context: RangeCtx; state: RangeState },
    ctx: RangeCtx,
    iso: string,
    reason: FocusKind,
    originalEvent: Event | undefined,
) {
    if (!ctx.anchor) return skip(s, 'no anchor');
    const end = select(ctx, display(iso, ctx.cal));
    if (!end) return skip(s, 'no available date');
    const range = makeRange(ctx.anchor, end) as Ordered;
    const next = ended(ctx);
    return go(
        'resting',
        next,
        { type: 'requestValue', range, reason, epoch: ctx.epoch, ...original(originalEvent) },
        ...settle(ctx, next),
        { type: 'follow', date: iso, reason, ...original(originalEvent) },
    );
}

/** The value a completed request proposes, each end in the calendar and time of the accepted value. */
export function requestValueOf(ctx: Pick<RangeCtx, 'value'>, range: Ordered | null): RangeValue | null {
    return range ? proposed(ctx, range) : null;
}

// ------------------------------------------------------------------ pointer owner

export type PointerState = 'idle' | 'armed' | 'dragging' | 'detached';

export interface PointerCtx {
    readonly gesture: number;
    readonly pointerId: number;
    readonly pointerType: PointerKind;
    readonly origin: string | null;
    readonly left: boolean;
    readonly generation: number;
    readonly session: number;
}

export type ReleaseKind = 'cell' | 'inside-button' | 'inside' | 'outside';

export type PointerEvent_ =
    | {
          type: 'DOWN';
          date: string;
          selectable: boolean;
          pointerType: PointerKind;
          pointerId: number;
          primary: boolean;
          button: number;
          virtual: boolean;
          choosing: boolean;
          readOnly: boolean;
          originalEvent?: Event;
      }
    | { type: 'ENTER'; date: string; selectable: boolean; pointerType: PointerKind; choosing: boolean; originalEvent?: Event }
    | { type: 'LEAVE'; date: string }
    | { type: 'UP'; date: string | null; kind: ReleaseKind; pointerType: PointerKind; pointerId: number; session: number; originalEvent?: Event }
    | { type: 'CANCEL'; pointerId: number }
    | { type: 'TIMER'; generation: number }
    | { type: 'SESSION'; state: 'started' | 'ended'; gesture: number | null; session: number }
    | { type: 'DESTROY' };

export type PointerEffect =
    | { type: 'startTimer'; generation: number }
    | { type: 'clearTimer' }
    | { type: 'toRange'; event: RangeEvent }
    | { type: 'highlight'; date: string; reason: FocusKind; originalEvent?: Event }
    | { type: 'release' };

const fresh = (pointerType: PointerKind, pointerId: number, date: string, gesture: number, generation: number): PointerCtx => ({
    gesture,
    pointerId,
    pointerType,
    origin: date,
    left: false,
    generation,
    session: 0,
});

const initialPointer: PointerCtx = { gesture: 0, pointerId: -1, pointerType: 'mouse', origin: null, left: false, generation: 0, session: 0 };
export const initialPointerContext = initialPointer;

const pgo = (state: PointerState, context: PointerCtx, ...effects: PointerEffect[]) => accept<PointerState, PointerCtx, PointerEffect>(state, context, ...effects);
const pskip = (snapshot: { state: PointerState; context: PointerCtx }, reason: string) => ignore<PointerState, PointerCtx, PointerEffect>(snapshot, reason);

type PointerHandlerTable = Machine<PointerState, PointerCtx, PointerEvent_, PointerEffect>;

export const pointerMachine: PointerHandlerTable = defineMachine<PointerState, PointerCtx, PointerEvent_, PointerEffect>({
    id: 'pointer',
    states: ['idle', 'armed', 'dragging', 'detached'],
    any: {
        DESTROY: (s) => pgo('detached', s.context, { type: 'clearTimer' }, { type: 'release' }),
    },
    on: {
        idle: {
            DOWN: (s, e) => {
                const ctx = s.context;
                if (e.virtual || !e.primary || e.button !== 0 || !e.selectable) return pskip(s, 'ineligible press');
                if (e.readOnly) return pskip(s, 'read-only');
                if (e.choosing) return pskip(s, 'session active');
                const gesture = ctx.gesture + 1;
                if (e.pointerType === 'touch') {
                    const generation = ctx.generation + 1;
                    return pgo('armed', fresh(e.pointerType, e.pointerId, e.date, gesture, generation), { type: 'startTimer', generation });
                }
                return pgo(
                    'idle',
                    fresh(e.pointerType, e.pointerId, e.date, gesture, ctx.generation),
                    {
                        type: 'toRange',
                        event: { type: 'PRESS_START', date: e.date, gesture, pointerType: e.pointerType, delayed: false, ...original(e.originalEvent) },
                    },
                );
            },
            ENTER: (s, e) =>
                e.choosing && e.selectable && e.pointerType !== 'touch'
                    ? pgo('idle', s.context, { type: 'highlight', date: e.date, reason: focusKind(e.pointerType), ...original(e.originalEvent) })
                    : pskip(s, 'no highlight'),
            LEAVE: (s) => pskip(s, 'idle'),
            UP: (s, e) => {
                if (e.kind === 'cell' && e.date)
                    return pgo('idle', s.context, {
                        type: 'toRange',
                        event: { type: 'RELEASE', date: e.date, session: e.session, pressedHere: false, pointerType: e.pointerType, ...original(e.originalEvent) },
                    });
                if (e.kind === 'outside' || e.kind === 'inside')
                    return pgo('idle', s.context, { type: 'toRange', event: { type: 'OUTSIDE_RELEASE', session: e.session, ...original(e.originalEvent) } });
                return pskip(s, 'no policy');
            },
            CANCEL: (s) => pskip(s, 'idle'),
            TIMER: (s) => pskip(s, 'stale timer'),
            SESSION: (s, e) =>
                e.state === 'started' && e.gesture !== null && e.gesture === s.context.gesture
                    ? pgo('dragging', { ...s.context, session: e.session })
                    : pskip(s, 'not this gesture'),
        },
        armed: {
            DOWN: (s) => pskip(s, 'armed'),
            ENTER: (s) => pskip(s, 'armed'),
            LEAVE: (s, e) => (e.date === s.context.origin ? pgo('idle', s.context, { type: 'clearTimer' }) : pskip(s, 'other cell')),
            UP: (s, e) =>
                e.kind === 'cell' && e.date !== null && e.date === s.context.origin
                    ? pgo('idle', s.context, { type: 'clearTimer' }, { type: 'toRange', event: { type: 'TAP_START', date: e.date, pointerType: s.context.pointerType, ...original(e.originalEvent) } })
                    : pgo('idle', s.context, { type: 'clearTimer' }),
            CANCEL: (s, e) => (e.pointerId === s.context.pointerId ? pgo('idle', s.context, { type: 'clearTimer' }) : pskip(s, 'other pointer')),
            TIMER: (s, e) =>
                e.generation === s.context.generation && s.context.origin
                    ? pgo('armed', s.context, {
                          type: 'toRange',
                          event: { type: 'PRESS_START', date: s.context.origin, gesture: s.context.gesture, pointerType: s.context.pointerType, delayed: true },
                      })
                    : pskip(s, 'stale timer'),
            SESSION: (s, e) =>
                e.state === 'started' && e.gesture === s.context.gesture
                    ? pgo('dragging', { ...s.context, session: e.session })
                    : e.state === 'ended'
                      ? pgo('idle', s.context, { type: 'clearTimer' })
                      : pskip(s, 'not this gesture'),
        },
        dragging: {
            DOWN: (s) => pskip(s, 'dragging'),
            ENTER: (s, e) =>
                e.selectable
                    ? pgo('dragging', s.context, { type: 'highlight', date: e.date, reason: focusKind(e.pointerType), ...original(e.originalEvent) })
                    : pskip(s, 'not selectable'),
            LEAVE: (s, e) => (e.date === s.context.origin && !s.context.left ? pgo('dragging', { ...s.context, left: true }) : pskip(s, 'other cell')),
            UP: (s, e) => {
                const ctx = s.context;
                if (e.kind === 'cell' && e.date)
                    return pgo('idle', ctx, {
                        type: 'toRange',
                        event: {
                            type: 'RELEASE',
                            date: e.date,
                            session: e.session,
                            pressedHere: !ctx.left && e.date === ctx.origin,
                            pointerType: ctx.pointerType,
                            ...original(e.originalEvent),
                        },
                    });
                if (e.kind === 'outside' || e.kind === 'inside')
                    return pgo('idle', ctx, { type: 'toRange', event: { type: 'OUTSIDE_RELEASE', session: e.session, ...original(e.originalEvent) } });
                return pgo('idle', ctx);
            },
            CANCEL: (s, e) =>
                e.pointerId === s.context.pointerId
                    ? pgo('idle', s.context, { type: 'toRange', event: { type: 'CANCEL', reason: 'gesture', gesture: s.context.gesture } })
                    : pskip(s, 'other pointer'),
            TIMER: (s) => pskip(s, 'stale timer'),
            SESSION: (s, e) => (e.state === 'ended' ? pgo('idle', s.context) : pskip(s, 'started')),
        },
        detached: {
            DOWN: (s) => pskip(s, 'detached'),
            ENTER: (s) => pskip(s, 'detached'),
            LEAVE: (s) => pskip(s, 'detached'),
            UP: (s) => pskip(s, 'detached'),
            CANCEL: (s) => pskip(s, 'detached'),
            TIMER: (s) => pskip(s, 'detached'),
            SESSION: (s) => pskip(s, 'detached'),
            DESTROY: (s) => pskip(s, 'detached'),
        },
    },
});

export { advanceTarget };
