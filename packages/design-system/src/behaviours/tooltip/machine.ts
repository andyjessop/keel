/**
 * The two flat machines of the tooltip: T (`interaction`), the single
 * transition authority, and Q (`hover-gate`), which decides whether a trigger
 * `pointerenter` is a qualifying hover. Both are pure; the controller in
 * `index.ts` executes the effects and reports observations as events.
 * See docs/implementation/contracts/tooltip.md section 6.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { type Resolved, resolve, type TooltipOpenReason, type TooltipOptions, validateOptions } from './options';

export type TState = 'closed' | 'waiting' | 'opening' | 'open' | 'leaving' | 'closing' | 'suppressed' | 'stopped';
export type CloseReason = 'leave' | 'blur' | 'press' | 'escape' | 'scroll' | 'command' | 'intent' | 'disabled' | 'yield';

export interface Held {
    readonly hover: boolean;
    readonly focus: boolean;
}
const NONE: Held = { hover: false, focus: false };

export interface TContext {
    readonly raw: TooltipOptions;
    readonly options: Resolved;
    readonly controlled: boolean;
    readonly intent: boolean | undefined;
    readonly hoverTrigger: boolean;
    readonly hoverPopup: boolean;
    readonly focus: boolean;
    readonly held: Held;
    readonly epoch: number;
    readonly generation: number;
    readonly request: number;
    readonly pending: boolean;
    readonly instant: boolean;
    readonly cause: Event | null;
    readonly closeReason: CloseReason | null;
}

export type TEvent =
    | { type: 'UPDATE'; options: TooltipOptions }
    | { type: 'SHOW' }
    | { type: 'HIDE' }
    | { type: 'HOVER_ENTER'; part: 'trigger' | 'popup'; warm: boolean; event?: Event }
    | { type: 'HOVER_LEAVE'; part: 'trigger' | 'popup'; event?: Event }
    | { type: 'FOCUS_ENTER'; warm: boolean; event?: Event }
    | { type: 'FOCUS_LEAVE'; event?: Event }
    | { type: 'PRESS'; event?: Event }
    | { type: 'ESCAPE'; event?: Event }
    | { type: 'SCROLL'; event?: Event }
    | { type: 'OPEN_TIMER'; epoch: number; generation: number }
    | { type: 'CLOSE_TIMER'; epoch: number; generation: number }
    | { type: 'COMMIT'; value: boolean; request: number }
    | { type: 'REFUSED'; value: boolean; request: number }
    | { type: 'INTENT'; open: boolean }
    | { type: 'OBSERVED'; open: boolean; source: 'sample' | 'toggle' }
    | { type: 'YIELD' }
    | { type: 'DESTROY' };

export type TEffect =
    | { type: 'request'; value: boolean; reason: TooltipOpenReason; event?: Event; id: number }
    | { type: 'nativeShow'; instant: boolean }
    | { type: 'nativeHide'; instant: boolean }
    | { type: 'armOpen'; ms: number; epoch: number }
    | { type: 'armClose'; ms: number; epoch: number }
    | { type: 'cancelTimer' }
    | { type: 'startEscape' }
    | { type: 'stopEscape' }
    | { type: 'engage' }
    | { type: 'shown' }
    | { type: 'hidden'; ms: number }
    | { type: 'sync' }
    | { type: 'release' };

type S = Snapshot<TState, TContext>;
type R = Step<TState, TContext, TEffect>;

const hovering = (c: TContext): boolean => c.hoverTrigger || c.hoverPopup;
const qualifies = (c: TContext): boolean => hovering(c) || c.focus;
const heldNow = (c: TContext): Held => ({ hover: hovering(c), focus: c.focus });
const isEmpty = (h: Held): boolean => !h.hover && !h.focus;

export function initialContext(raw: TooltipOptions, generation: number): TContext {
    const options = resolve(raw);
    return {
        raw,
        options,
        controlled: options.open !== undefined,
        intent: options.open === undefined ? undefined : false,
        hoverTrigger: false,
        hoverPopup: false,
        focus: false,
        held: NONE,
        epoch: 0,
        generation,
        request: 0,
        pending: false,
        instant: false,
        cause: null,
        closeReason: null,
    };
}

/** The request routine: a controlled host whose intent already matches is not asked. */
function ask(c: TContext, value: boolean, reason: TooltipOpenReason, event?: Event): { ctx: TContext; effects: TEffect[] } {
    if (c.controlled && c.intent === value) {
        return { ctx: c, effects: [value ? { type: 'nativeShow', instant: c.instant } : { type: 'nativeHide', instant: c.instant }] };
    }
    const id = c.request + 1;
    return { ctx: { ...c, request: id, pending: true }, effects: [{ type: 'request', value, reason, event, id }] };
}

const closeTo = (c: TContext, held: Held): { state: TState; ctx: TContext } =>
    isEmpty(held) ? { state: 'closed', ctx: { ...c, held: NONE } } : { state: 'suppressed', ctx: { ...c, held } };

function begin(s: S, c: TContext, part: 'focus' | 'hover', warm: boolean, event?: Event): R {
    const o = c.options;
    const base = { ...c, held: NONE, instant: warm, cause: event ?? null };
    if (part === 'hover' && !(warm || o.delay <= 0)) {
        const epoch = c.epoch + 1;
        return accept('waiting', { ...base, epoch, instant: false }, { type: 'engage' }, { type: 'armOpen', ms: o.delay, epoch });
    }
    const { ctx, effects } = ask({ ...base, epoch: c.epoch + 1 }, true, part, event);
    return accept('opening', ctx, { type: 'engage' }, ...effects);
}

function closeVisible(s: S, c: TContext, reason: CloseReason, held: Held, event?: Event, askReason?: TooltipOpenReason): R {
    const withEpoch = { ...c, epoch: c.epoch + 1, closeReason: reason, held };
    const cancel: TEffect[] = s.state === 'leaving' ? [{ type: 'cancelTimer' }] : [];
    if (!askReason) return accept('closing', withEpoch, ...cancel, { type: 'nativeHide', instant: reason === 'yield' });
    const { ctx, effects } = ask({ ...withEpoch, instant: false }, false, askReason, event);
    return accept('closing', ctx, ...cancel, ...effects);
}

/** Apply a changed host intent (controlled mode) to the current state. */
function intentStep(s: S, c: TContext, open: boolean): R {
    if (open) {
        if (c.options.disabled) return ignore(s, 'disabled');
        switch (s.state) {
            case 'closed':
            case 'suppressed':
                return accept('opening', { ...c, held: NONE, instant: false }, { type: 'nativeShow', instant: false });
            case 'waiting':
                return accept('opening', { ...c, epoch: c.epoch + 1, instant: false }, { type: 'cancelTimer' }, { type: 'nativeShow', instant: false });
            case 'opening':
                return accept('opening', { ...c, pending: false }, { type: 'nativeShow', instant: c.instant });
            case 'leaving':
                return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
            case 'closing':
                return accept('open', { ...c, request: c.request + 1, pending: false, held: NONE });
            default:
                return ignore(s, 'already open');
        }
    }
    switch (s.state) {
        case 'waiting':
            return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
        case 'opening':
            return accept('closed', { ...c, request: c.request + 1, pending: false });
        case 'open':
            return accept('closing', { ...c, closeReason: 'intent', instant: false }, { type: 'nativeHide', instant: false });
        case 'leaving':
            return accept('closing', { ...c, closeReason: 'intent', epoch: c.epoch + 1 }, { type: 'cancelTimer' }, { type: 'nativeHide', instant: false });
        case 'closing':
            return accept('closing', { ...c, pending: false }, { type: 'nativeHide', instant: c.instant });
        default:
            return ignore(s, 'already closed');
    }
}

function update(s: S, e: Extract<TEvent, { type: 'UPDATE' }>): R {
    const problem = validateOptions(e.options);
    if (problem) return reject(s, `invalid option: ${problem}`);
    const options = resolve(e.options);
    const c0 = s.context;
    if ((options.open !== undefined) !== c0.controlled) return reject(s, 'control mode cannot change during an attachment');
    const previous = c0.options;
    let c: TContext = { ...c0, raw: e.options, options };
    let state: TState = s.state;
    const effects: TEffect[] = [{ type: 'sync' }];
    const disabledNow = options.disabled && !previous.disabled;
    if (disabledNow) {
        switch (state) {
            case 'waiting':
                state = 'closed';
                c = { ...c, epoch: c.epoch + 1 };
                effects.push({ type: 'cancelTimer' });
                break;
            case 'opening':
                state = 'closed';
                c = { ...c, request: c.request + 1, pending: false };
                break;
            case 'open':
            case 'leaving':
                if (state === 'leaving') effects.push({ type: 'cancelTimer' });
                state = 'closing';
                c = { ...c, epoch: c.epoch + 1, closeReason: 'disabled', held: NONE, instant: false };
                effects.push({ type: 'nativeHide', instant: false });
                break;
            case 'suppressed':
                state = 'closed';
                c = { ...c, held: NONE };
                break;
            default:
                break;
        }
    } else if (state === 'waiting' && options.trigger === 'focus') {
        state = 'closed';
        c = { ...c, epoch: c.epoch + 1 };
        effects.push({ type: 'cancelTimer' });
    }
    if (c.controlled && options.open !== c0.intent && options.open !== undefined) {
        c = { ...c, intent: options.open };
        const step = intentStep({ state, context: c }, c, options.open);
        if (step.disposition.kind === 'accepted') return accept(step.snapshot.state, step.snapshot.context, ...effects, ...step.effects);
    }
    return accept(state, c, ...effects);
}

const stale = (s: S, e: { epoch: number; generation: number }): boolean => e.epoch !== s.context.epoch || e.generation !== s.context.generation;

export const interactionMachine = defineMachine<TState, TContext, TEvent, TEffect>({
    id: 'tooltip',
    states: ['closed', 'waiting', 'opening', 'open', 'leaving', 'closing', 'suppressed', 'stopped'],
    any: {
        UPDATE: (s, e) => (s.state === 'stopped' ? ignore(s, 'stopped') : update(s, e)),
        DESTROY: (s) =>
            s.state === 'stopped'
                ? ignore(s, 'stopped')
                : accept('stopped', s.context, { type: 'cancelTimer' }, { type: 'stopEscape' }, { type: 'release' }),
        HOVER_ENTER: (s, e) => {
            const c = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (c.options.trigger === 'focus') return ignore(s, 'hover ignored in focus mode');
            if (e.part === 'popup') {
                const next = { ...c, hoverPopup: true };
                if (s.state === 'leaving') return accept('open', { ...next, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                if (s.state === 'closing' && c.pending) return accept('open', { ...next, request: c.request + 1, pending: false, held: NONE });
                return accept(s.state, next);
            }
            const next = { ...c, hoverTrigger: true };
            switch (s.state) {
                case 'closed':
                case 'suppressed':
                    if (c.options.disabled) return accept('closed', { ...next, held: NONE });
                    return begin(s, next, 'hover', e.warm, e.event);
                case 'leaving':
                    return accept('open', { ...next, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...next, request: c.request + 1, pending: false, held: NONE });
                    return accept('closing', next);
                default:
                    return accept(s.state, next);
            }
        },
        HOVER_LEAVE: (s, e) => {
            const c0 = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (c0.options.trigger === 'focus') return ignore(s, 'hover ignored in focus mode');
            const c = e.part === 'trigger' ? { ...c0, hoverTrigger: false } : { ...c0, hoverPopup: false };
            switch (s.state) {
                case 'waiting':
                    if (e.part === 'trigger' && !qualifies(c)) return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                    return accept('waiting', c);
                case 'opening':
                    if (!qualifies(c)) return accept('closed', { ...c, request: c.request + 1, pending: false });
                    return accept('opening', c);
                case 'open':
                    if (qualifies(c)) return accept('open', c);
                    if (c.options.closeDelay > 0) {
                        const epoch = c.epoch + 1;
                        return accept('leaving', { ...c, epoch, cause: e.event ?? null }, { type: 'armClose', ms: c.options.closeDelay, epoch });
                    }
                    return closeVisible(s, c, 'leave', NONE, e.event, 'leave');
                case 'suppressed': {
                    const held = { hover: c.held.hover && hovering(c), focus: c.held.focus };
                    const n = closeTo(c, held);
                    return accept(n.state, n.ctx);
                }
                default:
                    return accept(s.state, c);
            }
        },
        FOCUS_ENTER: (s, e) => {
            const c = { ...s.context, focus: true };
            switch (s.state) {
                case 'stopped':
                    return ignore(s, 'stopped');
                case 'closed':
                case 'suppressed':
                    if (c.options.disabled) return accept('closed', { ...c, held: NONE });
                    return begin(s, c, 'focus', e.warm, e.event);
                case 'waiting': {
                    if (c.options.disabled) return accept('waiting', c);
                    const r = begin(s, { ...c, epoch: c.epoch + 1 }, 'focus', e.warm, e.event);
                    return { ...r, effects: [{ type: 'cancelTimer' }, ...r.effects] };
                }
                case 'leaving':
                    return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...c, request: c.request + 1, pending: false, held: NONE });
                    return accept('closing', c);
                default:
                    return accept(s.state, c);
            }
        },
        FOCUS_LEAVE: (s, e) => {
            const c = { ...s.context, focus: false };
            switch (s.state) {
                case 'stopped':
                    return ignore(s, 'stopped');
                case 'opening':
                    if (!qualifies(c)) return accept('closed', { ...c, request: c.request + 1, pending: false });
                    return accept('opening', c);
                case 'open':
                    if (qualifies(c)) return accept('open', c);
                    return closeVisible(s, c, 'blur', NONE, e.event, 'blur');
                case 'suppressed': {
                    const n = closeTo(c, { hover: c.held.hover, focus: false });
                    return accept(n.state, n.ctx);
                }
                default:
                    return accept(s.state, c);
            }
        },
        PRESS: (s, e) => {
            const c = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (!c.options.shouldCloseOnPress) return ignore(s, 'close on press disabled');
            const held = heldNow(c);
            switch (s.state) {
                case 'waiting': {
                    const n = closeTo({ ...c, epoch: c.epoch + 1 }, held);
                    return accept(n.state, n.ctx, { type: 'cancelTimer' });
                }
                case 'opening': {
                    const n = closeTo({ ...c, request: c.request + 1, pending: false }, held);
                    return accept(n.state, n.ctx);
                }
                case 'open':
                case 'leaving':
                    return closeVisible(s, c, 'press', held, e.event, 'press');
                case 'closing':
                    if (c.pending) return accept('closing', { ...c, held: { hover: c.held.hover || held.hover, focus: c.held.focus || held.focus } });
                    return ignore(s, 'hide in flight');
                default:
                    return ignore(s, 'nothing to close');
            }
        },
        ESCAPE: (s, e) => {
            const c = s.context;
            const held = heldNow(c);
            switch (s.state) {
                case 'open':
                case 'leaving':
                    return closeVisible(s, c, 'escape', held, e.event, 'escape');
                case 'closing':
                    if (c.pending) return accept('closing', { ...c, held: { hover: c.held.hover || held.hover, focus: c.held.focus || held.focus } });
                    return ignore(s, 'hide in flight');
                default:
                    return ignore(s, 'not visible');
            }
        },
        SCROLL: (s, e) => {
            const c = s.context;
            const held = heldNow(c);
            switch (s.state) {
                case 'open':
                case 'leaving':
                    return closeVisible(s, c, 'scroll', held, e.event, 'scroll');
                case 'closing':
                    if (c.pending) return accept('closing', { ...c, held: { hover: c.held.hover || held.hover, focus: c.held.focus || held.focus } });
                    return ignore(s, 'hide in flight');
                default:
                    return ignore(s, 'not visible');
            }
        },
        OPEN_TIMER: (s, e) => {
            const c = s.context;
            if (s.state !== 'waiting' || stale(s, e)) return ignore(s, 'stale timer');
            if (!c.hoverTrigger || c.options.disabled || c.options.trigger !== 'hover') return accept('closed', { ...c, epoch: c.epoch + 1 });
            const { ctx, effects } = ask({ ...c, instant: false }, true, 'hover', c.cause ?? undefined);
            return accept('opening', ctx, ...effects);
        },
        CLOSE_TIMER: (s, e) => {
            const c = s.context;
            if (s.state !== 'leaving' || stale(s, e)) return ignore(s, 'stale timer');
            if (qualifies(c)) return accept('open', { ...c, epoch: c.epoch + 1 });
            return closeVisible(s, c, 'leave', NONE, c.cause ?? undefined, 'leave');
        },
        SHOW: (s) => {
            const c = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (c.options.disabled) return reject(s, 'disabled');
            const direct = !c.controlled || c.intent === true;
            switch (s.state) {
                case 'closed':
                case 'suppressed':
                case 'waiting': {
                    if (!direct) {
                        const { ctx, effects } = ask(c, true, 'command');
                        return accept(s.state, ctx, ...effects);
                    }
                    const cancel: TEffect[] = s.state === 'waiting' ? [{ type: 'cancelTimer' }] : [];
                    return accept('opening', { ...c, held: NONE, instant: false, epoch: c.epoch + 1 }, ...cancel, { type: 'nativeShow', instant: false });
                }
                case 'leaving':
                    return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...c, request: c.request + 1, pending: false, held: NONE });
                    return ignore(s, 'hide in flight');
                default:
                    return ignore(s, 'already open');
            }
        },
        HIDE: (s) => {
            const c = s.context;
            switch (s.state) {
                case 'waiting':
                    return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'opening':
                    return accept('closed', { ...c, request: c.request + 1, pending: false });
                case 'open':
                case 'leaving': {
                    const cancel: TEffect[] = s.state === 'leaving' ? [{ type: 'cancelTimer' }] : [];
                    if (c.controlled && c.intent !== false) {
                        const { ctx, effects } = ask(c, false, 'command');
                        return accept(s.state, ctx, ...effects);
                    }
                    return accept('closing', { ...c, epoch: c.epoch + 1, closeReason: 'command', instant: false }, ...cancel, { type: 'nativeHide', instant: false });
                }
                default:
                    return ignore(s, 'already closed');
            }
        },
        INTENT: (s, e) => (s.state === 'stopped' ? ignore(s, 'stopped') : intentStep(s, { ...s.context, intent: e.open }, e.open)),
        COMMIT: (s, e) => {
            const c = s.context;
            if (e.request !== c.request || !c.pending) return ignore(s, 'obsolete answer');
            if (s.state === 'opening' && e.value) return accept('opening', { ...c, pending: false }, { type: 'nativeShow', instant: c.instant });
            if (s.state === 'closing' && !e.value) return accept('closing', { ...c, pending: false }, { type: 'nativeHide', instant: c.instant });
            return ignore(s, 'no matching request');
        },
        REFUSED: (s, e) => {
            const c = s.context;
            if (e.request !== c.request || !c.pending) return ignore(s, 'obsolete answer');
            if (s.state === 'opening' && e.value) return accept('closed', { ...c, pending: false });
            if (s.state === 'closing' && !e.value) return accept('open', { ...c, pending: false, held: NONE });
            return ignore(s, 'no matching request');
        },
        OBSERVED: (s, e) => {
            const c = s.context;
            switch (s.state) {
                case 'closed':
                case 'opening':
                    // A controlled host that withdrew its intent while the show was in flight: hide again.
                    if (e.open && s.state === 'closed' && c.controlled && c.intent === false) return accept('closed', c, { type: 'nativeHide', instant: true });
                    if (e.open) return accept('open', { ...c, pending: false }, { type: 'startEscape' }, { type: 'shown' });
                    return s.state === 'opening' ? accept('closed', { ...c, pending: false }) : ignore(s, 'unchanged');
                case 'open':
                case 'leaving': {
                    if (e.open) return ignore(s, 'unchanged');
                    const n = closeTo({ ...c, epoch: c.epoch + 1 }, heldNow(c));
                    return accept(n.state, n.ctx, { type: 'cancelTimer' }, { type: 'stopEscape' }, { type: 'hidden', ms: c.options.closeDelay });
                }
                case 'closing': {
                    if (e.open) return accept('open', { ...c, held: NONE, pending: false });
                    const n = closeTo({ ...c, pending: false, instant: false }, c.held);
                    return accept(n.state, n.ctx, { type: 'stopEscape' }, { type: 'hidden', ms: c.options.closeDelay });
                }
                default:
                    return ignore(s, 'nothing to observe');
            }
        },
        YIELD: (s) => {
            const c = s.context;
            switch (s.state) {
                case 'waiting':
                    return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'opening':
                    return accept('closed', { ...c, request: c.request + 1, pending: false });
                case 'open':
                case 'leaving':
                    return closeVisible(s, { ...c, instant: true }, 'yield', NONE);
                default:
                    return ignore(s, 'nothing to yield');
            }
        },
    },
    on: {},
});

// -------------------------------------------------------------------- hover gate

export type QState = 'idle' | 'pending' | 'hovering' | 'stopped';
export type QEvent =
    | { type: 'ENTER'; pointerType: string; keyboard: boolean; event: Event }
    | { type: 'MOVE'; pointerType: string; event: Event }
    | { type: 'LEAVE'; event: Event }
    | { type: 'DESTROY' };
export type QEffect = { type: 'enter'; event: Event } | { type: 'leave'; event: Event };
type QS = Snapshot<QState, null>;

const real = (pointerType: string): boolean => pointerType === 'mouse' || pointerType === 'pen';

export const hoverGateMachine = defineMachine<QState, null, QEvent, QEffect>({
    id: 'hover-gate',
    states: ['idle', 'pending', 'hovering', 'stopped'],
    any: {
        DESTROY: (s: QS) => (s.state === 'stopped' ? ignore(s, 'stopped') : accept('stopped', null)),
    },
    on: {
        idle: {
            ENTER: (s, e) => {
                if (!real(e.pointerType)) return ignore(s, 'not a hover');
                if (e.keyboard) return accept('pending', null);
                return accept('hovering', null, { type: 'enter', event: e.event });
            },
        },
        pending: {
            MOVE: (s, e) => (real(e.pointerType) ? accept('hovering', null, { type: 'enter', event: e.event }) : ignore(s, 'other pointer')),
            LEAVE: () => accept('idle', null),
        },
        hovering: {
            LEAVE: (_s, e) => accept('idle', null, { type: 'leave', event: e.event }),
        },
    },
});
