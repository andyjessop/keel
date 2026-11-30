/**
 * The two flat machines of the popover.
 *
 * V (`visibility`) is the single transition authority for open intent,
 * requests, native observations, dismissal, geometry and dismissal lifetimes,
 * focus and notifications. P (`presence`) projects entering and exiting. Both
 * are pure: they return the next snapshot and the effects to run; the
 * controller in `index.ts` executes the effects and reports what it observes
 * as further events.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import type { Placed } from '../../internal/overlay';
import {
    dismissalChanged,
    geometryChanged,
    isManaged,
    isModal,
    type OpenReason,
    type PopoverOptions,
    validateOptions,
} from './options';

export type VState = 'closed' | 'opening' | 'open' | 'closing' | 'destroyed';

export interface Pending {
    readonly value: boolean;
    readonly reason: OpenReason;
}

export interface VContext {
    readonly options: PopoverOptions;
    /** Fixed at the first attachment: `options.open !== undefined`. */
    readonly controlled: boolean;
    /** Last accepted `open` value, `undefined` when uncontrolled. */
    readonly intent: boolean | undefined;
    readonly pending: Pending | null;
    /** Incremented on every transition into `open`. Guards dismissal events and `READY`. */
    readonly generation: number;
    /** Incremented whenever geometry starts or restarts. Guards `PLACED` and `ANCHOR_LOST`. */
    readonly epoch: number;
    /** Last visibility published through `ui-open-change`. */
    readonly reported: boolean;
    /** Why the controller itself is closing the popup, or `null` for a close the platform made. */
    readonly closeReason: CloseReason | null;
}

export type CloseReason = OpenReason | 'intent' | 'anchor-lost' | 'disabled';

export type PressAction = 'toggle' | 'show' | 'hide';
export type ObserveSource = 'toggle' | 'sample' | 'refresh';

export type VEvent =
    | { type: 'UPDATE'; options: PopoverOptions }
    | { type: 'REFRESH' }
    | { type: 'SHOW'; reason: 'command' | 'default-open' }
    | { type: 'HIDE'; reason: 'command' }
    | { type: 'PRESS'; action: PressAction; event: Event }
    | { type: 'ESCAPE'; generation: number; event: Event }
    | { type: 'OUTSIDE'; generation: number; event: Event }
    | { type: 'FOCUS_OUT'; generation: number; event: Event }
    | { type: 'SCROLL'; generation: number; event: Event }
    | { type: 'NATIVE_BEFORE_OPEN'; event: Event }
    | { type: 'NATIVE_BEFORE_CLOSE'; event: Event }
    | { type: 'OBSERVED'; open: boolean; source: ObserveSource }
    | { type: 'COMMIT'; value: boolean; reason: OpenReason }
    | { type: 'READY'; generation: number }
    | { type: 'PLACED'; epoch: number; placed: Placed }
    | { type: 'ANCHOR_LOST'; epoch: number }
    | { type: 'DESTROY' };

export type VEffect =
    | { type: 'request'; value: boolean; reason: OpenReason; event?: Event; native?: boolean }
    | { type: 'nativeShow' }
    | { type: 'nativeHide' }
    | { type: 'startDismissal'; generation: number }
    | { type: 'restartDismissal' }
    | { type: 'stopDismissal' }
    | { type: 'startGeometry'; epoch: number }
    | { type: 'restartGeometry'; epoch: number }
    | { type: 'stopGeometry' }
    | { type: 'applyPlacement'; placed: Placed }
    | { type: 'snapshotFocus' }
    | { type: 'focusEnter' }
    | { type: 'focusRestore'; skip: boolean }
    | { type: 'presence'; phase: 'ENTER' | 'EXIT' | 'SKIP' }
    | { type: 'notify'; open: boolean }
    | { type: 'veto'; event: Event }
    | { type: 'consume'; event: Event }
    | { type: 'ready'; generation: number }
    | { type: 'sample' }
    | { type: 'release' };

type S = Snapshot<VState, VContext>;
type R = Step<VState, VContext, VEffect>;

/** Commit a request that is allowed (or whose intent already matched): ask the platform to change. */
function commit(s: S, value: boolean, reason: CloseReason): R {
    const c = { ...s.context, pending: null };
    if (value) {
        if (c.options.disabled) return accept(s.state, c);
        if (s.state === 'closed') return accept('opening', c, { type: 'nativeShow' });
        return ignore(s, 'already open');
    }
    if (s.state === 'open') return accept('closing', { ...c, closeReason: reason }, { type: 'snapshotFocus' }, { type: 'nativeHide' });
    return ignore(s, 'already closed');
}

/**
 * The single request routine. A request is sent to the host (a controlled host
 * decides; an uncontrolled host may cancel); a controlled request whose value
 * already equals the host's intent proceeds without asking.
 */
function ask(s: S, value: boolean, reason: OpenReason, event?: Event): R {
    const c = s.context;
    if (value && c.options.disabled) return reject(s, 'disabled');
    if (value === (s.state === 'open')) return ignore(s, value ? 'already open' : 'already closed');
    if (c.controlled) {
        if (c.intent === value) return commit(s, value, reason);
        return accept(s.state, { ...c, pending: { value, reason } }, { type: 'request', value, reason, event });
    }
    return accept(s.state, c, { type: 'request', value, reason, event });
}

function withEffects(step: R, ...effects: VEffect[]): R {
    if (step.disposition.kind !== 'accepted') return step;
    return { ...step, effects: [...effects, ...step.effects] };
}

function update(s: S, options: PopoverOptions): R {
    const c = s.context;
    const problem = validateOptions(options);
    if (problem) return reject(s, `invalid option: ${problem}`);
    if ((options.open !== undefined) !== c.controlled) return reject(s, 'control mode cannot change during an attachment');
    const previous = c.options;
    let next: VContext = { ...c, options, pending: null };
    let state: VState = s.state;
    const effects: VEffect[] = [];
    if (s.state === 'open') {
        if (geometryChanged(previous, options)) {
            next = { ...next, epoch: next.epoch + 1 };
            effects.push({ type: 'restartGeometry', epoch: next.epoch });
        }
        if (dismissalChanged(previous, options)) effects.push({ type: 'restartDismissal' });
        if (options.skipAnimation && !previous.skipAnimation) effects.push({ type: 'presence', phase: 'SKIP' });
        if (options.disabled && !previous.disabled) {
            state = 'closing';
            next = { ...next, closeReason: 'disabled' };
            effects.push({ type: 'snapshotFocus' }, { type: 'nativeHide' });
        }
    }
    if (c.controlled && options.open !== c.intent) {
        next = { ...next, intent: options.open };
        if (options.open === true) {
            if (state === 'closed' && !options.disabled) {
                state = 'opening';
                effects.push({ type: 'nativeShow' });
            }
        } else if (state === 'open') {
            state = 'closing';
            next = { ...next, closeReason: c.pending?.value === false ? c.pending.reason : 'intent' };
            effects.push({ type: 'snapshotFocus' }, { type: 'nativeHide' });
        }
    }
    return accept(state, next, ...effects);
}

function opened(s: S, source: ObserveSource): R {
    const generation = s.context.generation + 1;
    const epoch = s.context.epoch + 1;
    // An open first seen on `toggle` (another party opened it) is notified now;
    // one this controller opened is notified when its own `toggle` arrives.
    const notify = source === 'toggle' && !s.context.reported;
    const effects: VEffect[] = [
        { type: 'startDismissal', generation },
        { type: 'startGeometry', epoch },
        { type: 'ready', generation },
    ];
    if (notify) effects.push({ type: 'notify', open: true });
    return accept('open', { ...s.context, generation, epoch, pending: null, closeReason: null, reported: notify || s.context.reported }, ...effects);
}

function closed(s: S, e: Extract<VEvent, { type: 'OBSERVED' }>): R {
    const c = s.context;
    const notify = e.source === 'toggle' && c.reported;
    const effects: VEffect[] = [{ type: 'stopDismissal' }, { type: 'stopGeometry' }];
    if (!c.options.skipAnimation) effects.push({ type: 'presence', phase: 'EXIT' });
    effects.push({ type: 'focusRestore', skip: c.closeReason === 'focus-out' });
    if (notify) effects.push({ type: 'notify', open: false });
    return accept('closed', { ...c, pending: null, closeReason: null, reported: notify ? false : c.reported }, ...effects);
}

function observed(s: S, e: Extract<VEvent, { type: 'OBSERVED' }>): R {
    const c = s.context;
    switch (s.state) {
        case 'closed':
            if (e.open) return opened(s, e.source);
            if (e.source === 'toggle' && c.reported) return accept('closed', { ...c, reported: false }, { type: 'notify', open: false });
            return ignore(s, 'unchanged');
        case 'opening':
            return e.open ? opened(s, e.source) : accept('closed', { ...c, pending: null });
        case 'open':
            if (!e.open) return closed(s, e);
            if (e.source === 'toggle' && !c.reported) return accept('open', { ...c, reported: true }, { type: 'notify', open: true });
            return ignore(s, 'unchanged; coalesced toggle');
        case 'closing':
            if (!e.open) return closed(s, e);
            return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'startGeometry', epoch: c.epoch + 1 });
        default:
            return ignore(s, 'destroyed');
    }
}

const inProgress = (s: S): R => ignore(s, 'transition in progress');

export const visibilityMachine = defineMachine<VState, VContext, VEvent, VEffect>({
    id: 'visibility',
    states: ['closed', 'opening', 'open', 'closing', 'destroyed'],
    any: {
        UPDATE: (s, e) => update(s, e.options),
        OBSERVED: (s, e) => observed(s, e),
        DESTROY: (s) => (s.state === 'destroyed' ? ignore(s, 'destroyed') : accept('destroyed', s.context, { type: 'release' })),
    },
    on: {
        closed: {
            REFRESH: (s) => accept('closed', s.context, { type: 'sample' }),
            SHOW: (s, e) => {
                const c = s.context;
                if (c.options.disabled) return reject(s, 'disabled');
                if (e.reason === 'command' && c.controlled && c.intent !== true)
                    return accept('closed', { ...c, pending: { value: true, reason: 'command' } }, { type: 'request', value: true, reason: 'command' });
                return accept('opening', { ...c, pending: null }, { type: 'nativeShow' });
            },
            HIDE: (s) => ignore(s, 'already closed'),
            COMMIT: (s, e) => commit(s, e.value, e.reason),
            PRESS: (s, e) => {
                if (e.action === 'hide') return ignore(s, 'trigger action is hide');
                return ask(s, true, 'trigger', e.event);
            },
            NATIVE_BEFORE_OPEN: (s, e) => {
                const c = s.context;
                if (c.options.disabled) return accept('closed', c, { type: 'veto', event: e.event });
                if (c.controlled) {
                    if (c.intent === true) return accept('closed', c);
                    return accept(
                        'closed',
                        { ...c, pending: { value: true, reason: 'native' } },
                        { type: 'request', value: true, reason: 'native', event: e.event },
                        { type: 'veto', event: e.event },
                    );
                }
                return accept('closed', c, { type: 'request', value: true, reason: 'native', event: e.event, native: true });
            },
        },
        opening: {
            NATIVE_BEFORE_OPEN: (s) => accept('opening', s.context),
            REFRESH: inProgress,
            SHOW: inProgress,
            HIDE: inProgress,
            PRESS: inProgress,
            COMMIT: inProgress,
            ESCAPE: inProgress,
            OUTSIDE: inProgress,
            FOCUS_OUT: inProgress,
            SCROLL: inProgress,
        },
        open: {
            READY: (s, e) => {
                if (e.generation !== s.context.generation) return ignore(s, 'stale generation');
                const effects: VEffect[] = [{ type: 'focusEnter' }];
                if (!s.context.options.skipAnimation) effects.push({ type: 'presence', phase: 'ENTER' });
                return accept('open', s.context, ...effects);
            },
            PLACED: (s, e) =>
                e.epoch === s.context.epoch ? accept('open', s.context, { type: 'applyPlacement', placed: e.placed }) : ignore(s, 'stale epoch'),
            ANCHOR_LOST: (s, e) =>
                e.epoch === s.context.epoch
                    ? accept('closing', { ...s.context, closeReason: 'anchor-lost' }, { type: 'stopGeometry' }, { type: 'snapshotFocus' }, { type: 'nativeHide' })
                    : ignore(s, 'stale epoch'),
            SHOW: (s) => ignore(s, 'already open'),
            HIDE: (s) => {
                const c = s.context;
                if (c.controlled && c.intent !== false)
                    return accept('open', { ...c, pending: { value: false, reason: 'command' } }, { type: 'request', value: false, reason: 'command' });
                return commit(s, false, 'command');
            },
            COMMIT: (s, e) => commit(s, e.value, e.reason),
            PRESS: (s, e) => {
                if (e.action === 'show') return ignore(s, 'trigger action is show');
                return ask(s, false, 'trigger', e.event);
            },
            ESCAPE: (s, e) => {
                const c = s.context;
                if (e.generation !== c.generation) return ignore(s, 'stale generation');
                if (c.options.keyboardDismissDisabled) return accept('open', c, { type: 'consume', event: e.event });
                if (!isManaged(c.options)) return ignore(s, 'native dismissal handles escape');
                return withEffects(ask(s, false, 'escape', e.event), { type: 'consume', event: e.event });
            },
            OUTSIDE: (s, e) => {
                const c = s.context;
                if (e.generation !== c.generation) return ignore(s, 'stale generation');
                if (!isManaged(c.options) || c.options.nonModal === true) return ignore(s, 'not dismissible by this press');
                return ask(s, false, 'outside-press', e.event);
            },
            FOCUS_OUT: (s, e) => {
                const c = s.context;
                if (e.generation !== c.generation) return ignore(s, 'stale generation');
                if (c.options.closeOnFocusOut === false) return ignore(s, 'focus-out dismissal off');
                return ask(s, false, 'focus-out', e.event);
            },
            SCROLL: (s, e) => {
                const c = s.context;
                if (e.generation !== c.generation) return ignore(s, 'stale generation');
                if (isModal(c.options)) return ignore(s, 'modal popovers prevent scrolling instead');
                return ask(s, false, 'scroll', e.event);
            },
            NATIVE_BEFORE_CLOSE: (s) => accept('open', s.context, { type: 'snapshotFocus' }),
            NATIVE_BEFORE_OPEN: (s) => ignore(s, 'already open'),
            REFRESH: (s) => accept('open', s.context, { type: 'sample' }),
        },
        closing: {
            REFRESH: inProgress,
            SHOW: inProgress,
            HIDE: inProgress,
            PRESS: inProgress,
            COMMIT: inProgress,
            ESCAPE: inProgress,
            OUTSIDE: inProgress,
            FOCUS_OUT: inProgress,
            SCROLL: inProgress,
            NATIVE_BEFORE_OPEN: inProgress,
            NATIVE_BEFORE_CLOSE: inProgress,
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            OBSERVED: (s) => ignore(s, 'destroyed'),
        },
    },
});

export const initialContext = (options: PopoverOptions): VContext => ({
    options,
    controlled: options.open !== undefined,
    // A controlled host starts with intent "closed"; an initial `open: true` is then a change of intent.
    intent: options.open === undefined ? undefined : false,
    pending: null,
    generation: 0,
    epoch: 0,
    reported: false,
    closeReason: null,
});

// ------------------------------------------------------------------ presence

export type PState = 'idle' | 'entering' | 'exiting';
export interface PContext {
    readonly op: number;
}
export type PEvent =
    | { type: 'ENTER' }
    | { type: 'EXIT' }
    | { type: 'DONE'; op: number }
    | { type: 'SKIP' }
    | { type: 'DESTROY' };
export type PEffect =
    | { type: 'project'; phase: 'entering' | 'exiting' | null }
    | { type: 'wait'; op: number }
    | { type: 'cancel' };

type PS = Snapshot<PState, PContext>;

const begin = (s: PS, phase: 'entering' | 'exiting', cancel: boolean) => {
    const op = s.context.op + 1;
    const effects: PEffect[] = cancel ? [{ type: 'cancel' }] : [];
    effects.push({ type: 'project', phase }, { type: 'wait', op });
    return accept(phase, { op }, ...effects);
};

export const presenceMachine = defineMachine<PState, PContext, PEvent, PEffect>({
    id: 'presence',
    states: ['idle', 'entering', 'exiting'],
    any: {
        SKIP: (s) => accept('idle', s.context, { type: 'cancel' }, { type: 'project', phase: null }),
        DESTROY: (s) => accept('idle', s.context, { type: 'cancel' }, { type: 'project', phase: null }),
    },
    on: {
        idle: {
            ENTER: (s) => begin(s, 'entering', false),
            EXIT: (s) => begin(s, 'exiting', false),
            DONE: (s) => ignore(s, 'nothing to complete'),
        },
        entering: {
            DONE: (s, e) => (e.op === s.context.op ? accept('idle', s.context, { type: 'project', phase: null }) : ignore(s, 'stale operation')),
            EXIT: (s) => begin(s, 'exiting', true),
            ENTER: (s) => ignore(s, 'already entering'),
        },
        exiting: {
            DONE: (s, e) => (e.op === s.context.op ? accept('idle', s.context, { type: 'project', phase: null }) : ignore(s, 'stale operation')),
            ENTER: (s) => begin(s, 'entering', true),
            EXIT: (s) => ignore(s, 'already exiting'),
        },
    },
});
