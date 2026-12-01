/**
 * The interaction machine of the preview trigger: one flat machine that decides
 * when a preview opens and closes. It is pure. The controller in `index.ts`
 * executes the effects, reads the DOM and reports what it observes as events.
 *
 * Three kinds of holding keep a preview open. `pointer` is the pointer on the
 * trigger or inside the safe area between trigger and popup (`safe-area.ts`).
 * `focus` is keyboard-visible focus on the trigger, and `popupFocus` is focus
 * inside the popup. While none of them holds the preview, a departure grace
 * timer (`closeDelay`) runs, and reentering cancels that exact timer.
 *
 * Escape closes at once and moves the preview to `suppressed`, where it stays
 * until whatever held it (the pointer or the trigger's focus) lets go. That is
 * the source's `ignoreFocus` rule: focus returned by Escape must not reopen it.
 */
import { accept, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { type PreviewOpenReason, type PreviewTriggerOptions, type Resolved, resolve, validateOptions } from './options';

export type PState = 'closed' | 'waiting' | 'opening' | 'open' | 'leaving' | 'closing' | 'suppressed' | 'stopped';

export interface PContext {
    readonly raw: PreviewTriggerOptions;
    readonly options: Resolved;
    readonly controlled: boolean;
    readonly intent: boolean | undefined;
    readonly pointer: boolean;
    readonly focus: boolean;
    readonly popupFocus: boolean;
    /** The reason of the open request in flight or in progress. */
    readonly openReason: PreviewOpenReason;
    /** The reason the departure grace timer will use when it closes the preview. */
    readonly leaveReason: PreviewOpenReason;
    /** Escape was the last close; only then does a held trigger suppress reopening. */
    readonly closedByEscape: boolean;
    /** A long press asked for this opening: focus moves into the popup once it is shown. */
    readonly focusOnOpen: boolean;
    readonly epoch: number;
    readonly generation: number;
    readonly request: number;
    readonly pending: boolean;
    readonly instant: boolean;
    readonly cause: Event | null;
}

export type PEvent =
    | { type: 'UPDATE'; options: PreviewTriggerOptions }
    | { type: 'SHOW' }
    | { type: 'HIDE' }
    | { type: 'INTENT'; open: boolean }
    | { type: 'TRIGGER_ENTER'; warm: boolean; event?: Event }
    | { type: 'TRIGGER_LEAVE'; event?: Event }
    | { type: 'TRIGGER_FOCUS'; visible: boolean; warm: boolean; event?: Event }
    | { type: 'TRIGGER_BLUR'; event?: Event }
    | { type: 'POPUP_FOCUS'; inside: boolean; event?: Event }
    | { type: 'AREA'; inside: boolean }
    | { type: 'LONG_PRESS'; warm: boolean; event?: Event }
    | { type: 'ESCAPE'; event?: Event }
    | { type: 'SCROLL'; event?: Event }
    | { type: 'OPEN_TIMER'; epoch: number; generation: number }
    | { type: 'CLOSE_TIMER'; epoch: number; generation: number }
    | { type: 'COMMIT'; value: boolean; request: number }
    | { type: 'REFUSED'; value: boolean; request: number }
    | { type: 'OBSERVED'; open: boolean; source: 'sample' | 'toggle' }
    | { type: 'YIELD' }
    | { type: 'DESTROY' };

export type PEffect =
    | { type: 'request'; value: boolean; reason: PreviewOpenReason; event?: Event; id: number }
    | { type: 'nativeShow'; instant: boolean }
    | { type: 'nativeHide'; instant: boolean }
    | { type: 'armOpen'; ms: number; epoch: number }
    | { type: 'armClose'; ms: number; epoch: number }
    | { type: 'cancelTimer' }
    | { type: 'watch' }
    | { type: 'unwatch' }
    | { type: 'focusPopup' }
    | { type: 'engage' }
    | { type: 'shown' }
    | { type: 'hidden'; ms: number }
    | { type: 'sync' }
    | { type: 'release' };

type S = Snapshot<PState, PContext>;
type R = Step<PState, PContext, PEffect>;

/** Holding the preview open: the pointer, the trigger's focus or focus in the popup. */
const held = (c: PContext): boolean => c.pointer || c.focus || c.popupFocus;
/** Qualifying for an opening: the pointer or the trigger's focus. */
const qualifies = (c: PContext): boolean => c.pointer || c.focus;
const stale = (s: S, e: { epoch: number; generation: number }): boolean => e.epoch !== s.context.epoch || e.generation !== s.context.generation;

export function initialContext(raw: PreviewTriggerOptions, generation: number): PContext {
    const options = resolve(raw);
    return {
        raw,
        options,
        controlled: options.open !== undefined,
        intent: options.open === undefined ? undefined : false,
        pointer: false,
        focus: false,
        popupFocus: false,
        openReason: 'hover',
        leaveReason: 'leave',
        closedByEscape: false,
        focusOnOpen: false,
        epoch: 0,
        generation,
        request: 0,
        pending: false,
        instant: false,
        cause: null,
    };
}

/** The request routine: a controlled host whose intent already matches is not asked again. */
function ask(c: PContext, value: boolean, reason: PreviewOpenReason, event?: Event): { ctx: PContext; effects: PEffect[] } {
    if (c.controlled && c.intent === value) {
        return { ctx: c, effects: [value ? { type: 'nativeShow', instant: c.instant } : { type: 'nativeHide', instant: c.instant }] };
    }
    const id = c.request + 1;
    return { ctx: { ...c, request: id, pending: true }, effects: [{ type: 'request', value, reason, event, id }] };
}

/** Start an opening for `reason`: after `delay` unless the warm-up applies (or the delay is zero). */
function begin(c: PContext, reason: 'hover' | 'focus', warm: boolean, event?: Event): R {
    const epoch = c.epoch + 1;
    const base: PContext = { ...c, epoch, openReason: reason, instant: warm, cause: event ?? null };
    if (!warm && c.options.delay > 0) {
        return accept('waiting', { ...base, instant: false }, { type: 'engage' }, { type: 'armOpen', ms: c.options.delay, epoch });
    }
    const { ctx, effects } = ask(base, true, reason, event);
    return accept('opening', ctx, { type: 'engage' }, ...effects);
}

/** Close now and ask (or, when controlled, wait) for the request. Escape also marks the close for suppression. */
function closeNow(s: S, c: PContext, reason: PreviewOpenReason, event?: Event): R {
    const next: PContext = { ...c, epoch: c.epoch + 1, leaveReason: reason, closedByEscape: reason === 'escape', focusOnOpen: false };
    const cancel: PEffect[] = s.state === 'leaving' ? [{ type: 'cancelTimer' }] : [];
    const { ctx, effects } = ask({ ...next, instant: false }, false, reason, event);
    return accept('closing', ctx, ...cancel, ...effects);
}

/** Start the departure grace (`closeDelay`) that ends in a close request. Zero closes at once. */
function startLeave(c: PContext, reason: PreviewOpenReason, event?: Event): R {
    if (c.options.closeDelay <= 0) return closeNow({ state: 'open', context: c }, c, reason, event);
    const epoch = c.epoch + 1;
    return accept('leaving', { ...c, epoch, leaveReason: reason, cause: event ?? null }, { type: 'armClose', ms: c.options.closeDelay, epoch });
}

/** A suppressed preview that nothing holds any more returns to closed and stops watching. */
function release(c: PContext): R {
    if (held(c)) return accept('suppressed', c);
    return accept('closed', { ...c, closedByEscape: false }, { type: 'unwatch' });
}

/** Apply a changed host intent (controlled mode) to the current state. */
function intentStep(s: S, c: PContext, open: boolean): R {
    if (open) {
        if (c.options.disabled) return ignore(s, 'disabled');
        switch (s.state) {
            case 'closed':
            case 'suppressed':
                return accept('opening', { ...c, instant: false }, { type: 'watch' }, { type: 'nativeShow', instant: false });
            case 'waiting':
                return accept('opening', { ...c, epoch: c.epoch + 1, instant: false }, { type: 'cancelTimer' }, { type: 'nativeShow', instant: false });
            case 'opening':
                return accept('opening', { ...c, pending: false }, { type: 'nativeShow', instant: c.instant });
            case 'leaving':
                return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
            case 'closing':
                return accept('open', { ...c, request: c.request + 1, pending: false });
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
            return accept('closing', { ...c, leaveReason: 'command', instant: false }, { type: 'nativeHide', instant: false });
        case 'leaving':
            return accept('closing', { ...c, leaveReason: 'command', epoch: c.epoch + 1 }, { type: 'cancelTimer' }, { type: 'nativeHide', instant: false });
        case 'closing':
            return accept('closing', { ...c, pending: false }, { type: 'nativeHide', instant: c.instant });
        default:
            return ignore(s, 'already closed');
    }
}

/** A changed options snapshot. Disabling closes at once without asking; a different control mode is refused. */
function update(s: S, e: Extract<PEvent, { type: 'UPDATE' }>): R {
    const problem = validateOptions(e.options);
    if (problem) return reject(s, `invalid option: ${problem}`);
    const options = resolve(e.options);
    const c0 = s.context;
    if ((options.open !== undefined) !== c0.controlled) return reject(s, 'control mode cannot change during an attachment');
    const previous = c0.options;
    let c: PContext = { ...c0, raw: e.options, options };
    let state: PState = s.state;
    const effects: PEffect[] = [{ type: 'sync' }];
    if (options.disabled && !previous.disabled) {
        switch (state) {
            case 'waiting':
                state = 'closed';
                c = { ...c, epoch: c.epoch + 1, pointer: false, focus: false, popupFocus: false };
                effects.push({ type: 'cancelTimer' }, { type: 'unwatch' });
                break;
            case 'opening':
                state = 'closed';
                c = { ...c, request: c.request + 1, pending: false, pointer: false, focus: false, popupFocus: false };
                effects.push({ type: 'unwatch' });
                break;
            case 'open':
            case 'leaving':
                if (state === 'leaving') effects.push({ type: 'cancelTimer' });
                state = 'closing';
                c = { ...c, epoch: c.epoch + 1, leaveReason: 'command', pointer: false, focus: false, popupFocus: false, instant: false };
                effects.push({ type: 'nativeHide', instant: false });
                break;
            case 'suppressed':
                state = 'closed';
                c = { ...c, pointer: false, focus: false, popupFocus: false, closedByEscape: false };
                effects.push({ type: 'unwatch' });
                break;
            default:
                break;
        }
    }
    if (c.controlled && options.open !== c0.intent && options.open !== undefined) {
        c = { ...c, intent: options.open };
        const step = intentStep({ state, context: c }, c, options.open);
        if (step.disposition.kind === 'accepted') return accept(step.snapshot.state, step.snapshot.context, ...effects, ...step.effects);
    }
    return accept(state, c, ...effects);
}

export const interactionMachine = defineMachine<PState, PContext, PEvent, PEffect>({
    id: 'preview-trigger',
    states: ['closed', 'waiting', 'opening', 'open', 'leaving', 'closing', 'suppressed', 'stopped'],
    any: {
        UPDATE: (s, e) => (s.state === 'stopped' ? ignore(s, 'stopped') : update(s, e)),
        DESTROY: (s) =>
            s.state === 'stopped' ? ignore(s, 'stopped') : accept('stopped', s.context, { type: 'cancelTimer' }, { type: 'unwatch' }, { type: 'release' }),
        TRIGGER_ENTER: (s, e) => {
            const c0 = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (c0.options.disabled) return ignore(s, 'disabled');
            const c = { ...c0, pointer: true };
            switch (s.state) {
                case 'closed':
                    return begin(c, 'hover', e.warm, e.event);
                case 'leaving':
                    return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...c, request: c.request + 1, pending: false });
                    return accept('closing', c);
                default:
                    return accept(s.state, c);
            }
        },
        TRIGGER_LEAVE: (s) => {
            const c0 = s.context;
            if (s.state === 'stopped') return ignore(s, 'stopped');
            switch (s.state) {
                case 'waiting': {
                    const c = { ...c0, pointer: false };
                    if (qualifies(c)) return accept('waiting', c);
                    return accept('closed', { ...c, epoch: c0.epoch + 1 }, { type: 'cancelTimer' }, { type: 'unwatch' });
                }
                case 'opening': {
                    const c = { ...c0, pointer: false };
                    if (qualifies(c)) return accept('opening', c);
                    return accept('closed', { ...c, request: c0.request + 1, pending: false }, { type: 'unwatch' });
                }
                case 'suppressed':
                    return release({ ...c0, pointer: false });
                case 'closed':
                    return accept('closed', { ...c0, pointer: false });
                default:
                    // Open, leaving or closing: the safe area decides, because the pointer may be travelling into the popup.
                    return accept(s.state, c0);
            }
        },
        TRIGGER_FOCUS: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (!e.visible) return handleBlur(s, { ...s.context, focus: false }, e.event);
            const c = { ...s.context, focus: true };
            if (c.options.disabled) return accept(s.state, c);
            switch (s.state) {
                case 'closed':
                    return begin(c, 'focus', e.warm, e.event);
                case 'leaving':
                    return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...c, request: c.request + 1, pending: false });
                    return accept('closing', c);
                default:
                    return accept(s.state, c);
            }
        },
        TRIGGER_BLUR: (s, e) => (s.state === 'stopped' ? ignore(s, 'stopped') : handleBlur(s, { ...s.context, focus: false }, e.event)),
        POPUP_FOCUS: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            const c = { ...s.context, popupFocus: e.inside };
            if (e.inside) {
                if (s.state === 'leaving') return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                if (s.state === 'closing' && c.pending) return accept('open', { ...c, request: c.request + 1, pending: false });
                return accept(s.state, c);
            }
            switch (s.state) {
                case 'open':
                    return qualifies(c) ? accept('open', c) : startLeave(c, 'blur', e.event);
                case 'suppressed':
                    return release(c);
                default:
                    return accept(s.state, c);
            }
        },
        AREA: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            const c = { ...s.context, pointer: e.inside };
            if (e.inside) {
                if (s.state === 'leaving') return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                if (s.state === 'closing' && c.pending) return accept('open', { ...c, request: c.request + 1, pending: false });
                return accept(s.state, c);
            }
            switch (s.state) {
                case 'open':
                    return qualifies(c) ? accept('open', c) : startLeave(c, 'leave');
                case 'suppressed':
                    return release(c);
                default:
                    return accept(s.state, c);
            }
        },
        LONG_PRESS: (s, e) => {
            const c0 = s.context;
            if (s.state === 'stopped' || c0.options.disabled) return ignore(s, 'not permitted');
            const focused = { ...c0, focusOnOpen: true };
            switch (s.state) {
                case 'closed':
                case 'suppressed':
                    return opening(focused, e.warm, e.event);
                case 'waiting':
                    return opening({ ...focused, epoch: c0.epoch + 1 }, e.warm, e.event, { type: 'cancelTimer' });
                case 'opening':
                    return accept('opening', focused);
                case 'leaving':
                    // The preview is already visible, so there is nothing to focus: the grace timer is cancelled.
                    return accept('open', { ...c0, epoch: c0.epoch + 1 }, { type: 'cancelTimer' });
                default:
                    return ignore(s, 'already open');
            }
        },
        ESCAPE: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            switch (s.state) {
                case 'open':
                case 'leaving':
                    return closeNow(s, s.context, 'escape', e.event);
                default:
                    return ignore(s, 'not visible');
            }
        },
        SCROLL: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (s.state !== 'open') return ignore(s, 'not open');
            return startLeave(s.context, 'scroll', e.event);
        },
        OPEN_TIMER: (s, e) => {
            const c = s.context;
            if (s.state !== 'waiting' || stale(s, e)) return ignore(s, 'stale timer');
            if (c.options.disabled || !qualifies(c)) return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'unwatch' });
            const { ctx, effects } = ask({ ...c, instant: false }, true, c.openReason, c.cause ?? undefined);
            return accept('opening', ctx, ...effects);
        },
        CLOSE_TIMER: (s, e) => {
            const c = s.context;
            if (s.state !== 'leaving' || stale(s, e)) return ignore(s, 'stale timer');
            if (qualifies(c) || c.popupFocus) return accept('open', { ...c, epoch: c.epoch + 1 });
            return closeNow({ state: 'leaving', context: c }, c, c.leaveReason, c.cause ?? undefined);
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
                    const cancel: PEffect[] = s.state === 'waiting' ? [{ type: 'cancelTimer' }] : [];
                    return accept('opening', { ...c, instant: false, epoch: c.epoch + 1, openReason: 'command' }, { type: 'watch' }, ...cancel, { type: 'nativeShow', instant: false });
                }
                case 'leaving':
                    return accept('open', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' });
                case 'closing':
                    if (c.pending) return accept('open', { ...c, request: c.request + 1, pending: false });
                    return ignore(s, 'hide in flight');
                default:
                    return ignore(s, 'already open');
            }
        },
        HIDE: (s) => {
            const c = s.context;
            switch (s.state) {
                case 'waiting':
                    return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' }, { type: 'unwatch' });
                case 'opening':
                    return accept('closed', { ...c, request: c.request + 1, pending: false }, { type: 'unwatch' });
                case 'open':
                case 'leaving': {
                    if (c.controlled && c.intent !== false) {
                        const { ctx, effects } = ask(c, false, 'command');
                        const cancel: PEffect[] = s.state === 'leaving' ? [{ type: 'cancelTimer' }] : [];
                        return accept(s.state, ctx, ...cancel, ...effects);
                    }
                    return closeNow(s, c, 'command');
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
            if (s.state === 'opening' && e.value) return accept('closed', { ...c, pending: false }, { type: 'unwatch' });
            if (s.state === 'closing' && !e.value) return accept('open', { ...c, pending: false });
            return ignore(s, 'no matching request');
        },
        OBSERVED: (s, e) => {
            const c = s.context;
            switch (s.state) {
                case 'closed':
                case 'opening': {
                    // A controlled host that withdrew its intent while the show was in flight: hide again.
                    if (e.open && s.state === 'closed' && c.controlled && c.intent === false) return accept('closed', c, { type: 'nativeHide', instant: true });
                    if (e.open) {
                        const focus: PEffect[] = c.focusOnOpen ? [{ type: 'focusPopup' }] : [];
                        return accept('open', { ...c, pending: false, focusOnOpen: false }, { type: 'watch' }, { type: 'shown' }, ...focus);
                    }
                    return s.state === 'opening' ? accept('closed', { ...c, pending: false }, { type: 'unwatch' }) : ignore(s, 'unchanged');
                }
                case 'open':
                case 'leaving': {
                    if (e.open) return ignore(s, 'unchanged');
                    const next: PContext = { ...c, epoch: c.epoch + 1 };
                    const effects: PEffect[] = [{ type: 'cancelTimer' }, { type: 'hidden', ms: c.options.closeDelay }];
                    if (c.closedByEscape && held(c)) return accept('suppressed', next, ...effects);
                    return accept('closed', { ...next, closedByEscape: false }, ...effects, { type: 'unwatch' });
                }
                case 'closing': {
                    if (e.open) return accept('open', { ...c, pending: false });
                    const effects: PEffect[] = [{ type: 'hidden', ms: c.options.closeDelay }];
                    if (c.closedByEscape && held(c)) return accept('suppressed', { ...c, pending: false, instant: false }, ...effects);
                    return accept('closed', { ...c, pending: false, instant: false, closedByEscape: false }, ...effects, { type: 'unwatch' });
                }
                default:
                    return ignore(s, 'nothing to observe');
            }
        },
        YIELD: (s) => {
            const c = s.context;
            switch (s.state) {
                case 'waiting':
                    return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' }, { type: 'unwatch' });
                case 'opening':
                    return accept('closed', { ...c, request: c.request + 1, pending: false }, { type: 'unwatch' });
                case 'open':
                case 'leaving':
                    return accept('closing', { ...c, epoch: c.epoch + 1, instant: true, closedByEscape: false }, ...(s.state === 'leaving' ? [{ type: 'cancelTimer' } as PEffect] : []), { type: 'nativeHide', instant: true });
                default:
                    return ignore(s, 'nothing to yield');
            }
        },
    },
    on: {},
});

/** Blur, or a focus that is not keyboard-visible, releases the trigger's focus hold. */
function handleBlur(s: S, c: PContext, event?: Event): R {
    switch (s.state) {
        case 'stopped':
            return ignore(s, 'stopped');
        case 'waiting':
            if (qualifies(c)) return accept('waiting', c);
            return accept('closed', { ...c, epoch: c.epoch + 1 }, { type: 'cancelTimer' }, { type: 'unwatch' });
        case 'opening':
            if (qualifies(c)) return accept('opening', c);
            return accept('closed', { ...c, request: c.request + 1, pending: false }, { type: 'unwatch' });
        case 'open':
            return qualifies(c) || c.popupFocus ? accept('open', c) : startLeave(c, 'blur', event);
        case 'suppressed':
            return release(c);
        default:
            return accept(s.state, c);
    }
}

/** Open for a long press: immediate (warm-up skips the delay) and focus moves into the popup when it shows. */
function opening(c: PContext, warm: boolean, event?: Event, ...before: PEffect[]): R {
    const epoch = c.epoch + 1;
    const base: PContext = { ...c, epoch, openReason: 'press', instant: warm, cause: event ?? null, focusOnOpen: true };
    const { ctx, effects } = ask(base, true, 'press', event);
    return accept('opening', ctx, { type: 'engage' }, ...before, ...effects);
}

