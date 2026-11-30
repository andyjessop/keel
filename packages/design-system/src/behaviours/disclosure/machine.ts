/**
 * The two flat machines of the disclosure.
 *
 * E (`expansion`) is the single transition authority for the committed
 * expansion: requests, platform observations, disabled gating, focus recovery
 * and the notifications. P (`presence`) projects entering and exiting and waits
 * for animations. Both are pure: they return the next snapshot and the effects
 * to run; the controller in `index.ts` executes the effects and reports what it
 * observes as further events. See docs/implementation/contracts/disclosure.md.
 */
import { accept, defineMachine, type HandlerTable, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { type DisclosureOptions, type ExpandedReason, validateOptions } from './options';

export type Composition = 'native' | 'custom';
export type EState = 'collapsed' | 'expanded' | 'destroyed';

export interface InFlight {
    readonly id: number;
    readonly value: boolean;
    readonly reason: ExpandedReason;
}

export interface EContext {
    readonly options: DisclosureOptions;
    readonly composition: Composition;
    /** Fixed at the first attachment: `options.expanded !== undefined`. */
    readonly controlled: boolean;
    /** Incremented on every change of committed expansion. Guards presence and deferred re-assertion. */
    readonly generation: number;
    /** Custom composition: false while a collapsed panel's exit is still running. */
    readonly settled: boolean;
    readonly requestId: number;
    /** Uncontrolled only: the one request whose host callback is running. */
    readonly inFlight: InFlight | null;
}

export type Command = 'expand' | 'collapse' | 'toggle' | 'set';

export type EEvent =
    | { type: 'UPDATE'; options: DisclosureOptions; initial?: boolean; nativeOpen?: boolean | null }
    | { type: 'REFRESH' }
    | { type: 'PRESS'; event: Event }
    | { type: 'COMMAND'; kind: Command; value?: boolean }
    | { type: 'FIND'; event: Event }
    | { type: 'NATIVE'; open: boolean; event?: Event }
    | { type: 'COMMIT'; id: number }
    | { type: 'CANCELLED'; id: number }
    | { type: 'REASSERT'; generation: number }
    | { type: 'PRESENCE_DONE'; phase: 'enter' | 'exit'; generation: number }
    | { type: 'DESTROY' };

/** Which visibility writes `apply` performs. */
export type ApplyKind = 'initial' | 'expand' | 'collapse' | 'exited' | 'entered' | 'reassert';

export type EEffect =
    | { type: 'focusRecover' }
    | { type: 'apply'; kind: ApplyKind; animate: boolean }
    | { type: 'presence'; phase: 'ENTER' | 'EXIT'; generation: number }
    | { type: 'request'; id: number; value: boolean; reason: ExpandedReason; event?: Event; controlled: boolean }
    | { type: 'notify'; value: boolean; reason: ExpandedReason }
    | { type: 'reassert'; mode: 'now' | 'task'; generation: number }
    | { type: 'sample' }
    | { type: 'release' };

type S = Snapshot<EState, EContext>;
type R = Step<EState, EContext, EEffect>;

export function initialContext(options: DisclosureOptions, composition: Composition): EContext {
    return {
        options,
        composition,
        controlled: options.expanded !== undefined,
        generation: 0,
        settled: true,
        requestId: 0,
        inFlight: null,
    };
}

const platform = (reason: ExpandedReason): boolean => reason === 'find' || reason === 'native';

/** Commit `value` as the new committed expansion. `notify` names the reason of an accepted uncontrolled change. */
function apply(s: S, context: EContext, value: boolean, notify: ExpandedReason | null): R {
    const animate = context.composition === 'custom' && !context.options.skipAnimation;
    const generation = context.generation + 1;
    const next: EContext = { ...context, generation, inFlight: null, settled: value || !animate };
    const effects: EEffect[] = [];
    if (!value) effects.push({ type: 'focusRecover' });
    effects.push({ type: 'apply', kind: value ? 'expand' : 'collapse', animate });
    if (animate) effects.push({ type: 'presence', phase: value ? 'ENTER' : 'EXIT', generation });
    if (notify) effects.push({ type: 'notify', value, reason: notify });
    return accept(value ? 'expanded' : 'collapsed', next, ...effects);
}

/** The single request routine. */
function ask(s: S, value: boolean, reason: ExpandedReason, event?: Event): R {
    const c = s.context;
    if (c.options.disabled) {
        // The runtime runs effects only for accepted steps, and the platform change has to be put back.
        if (platform(reason)) return accept(s.state, c, { type: 'reassert', mode: reason === 'find' ? 'task' : 'now', generation: c.generation });
        return reject(s, 'disabled');
    }
    if (value === (s.state === 'expanded')) return ignore(s, value ? 'already expanded' : 'already collapsed');
    const id = c.requestId + 1;
    const effects: EEffect[] = [{ type: 'request', id, value, reason, ...(event ? { event } : {}), controlled: c.controlled }];
    if (c.controlled && platform(reason))
        effects.push({ type: 'reassert', mode: reason === 'find' ? 'task' : 'now', generation: c.generation });
    return accept(s.state, { ...c, requestId: id, inFlight: c.controlled ? null : { id, value, reason } }, ...effects);
}

const common: HandlerTable<EState, EContext, EEvent, EEffect> = {
    UPDATE: (s, e) => {
        const invalid = validateOptions(e.options);
        if (invalid) return reject(s, `invalid option: ${invalid}`);
        const c = s.context;
        if (e.initial) {
            const o = e.options;
            const value = o.expanded ?? o.defaultExpanded ?? e.nativeOpen ?? false;
            return accept(value ? 'expanded' : 'collapsed', { ...c, options: o, controlled: o.expanded !== undefined, settled: true }, {
                type: 'apply',
                kind: 'initial',
                animate: false,
            });
        }
        const wantsControl = e.options.expanded !== undefined;
        // One-way migration (decision D-057): an uncontrolled disclosure may be adopted as controlled
        // (a DisclosureGroup taking over an item that attached first). The host value applies without a
        // request or notification. Controlled to uncontrolled stays rejected.
        if (c.controlled && !wantsControl) return reject(s, 'control mode cannot change during an attachment');
        const context = { ...c, options: e.options, inFlight: null, controlled: c.controlled || wantsControl };
        if (!c.controlled && wantsControl && e.options.expanded !== (s.state === 'expanded'))
            return apply(s, context, e.options.expanded as boolean, null);
        if (c.controlled && e.options.expanded !== (s.state === 'expanded')) return apply(s, context, e.options.expanded as boolean, null);
        return accept(s.state, context);
    },
    REFRESH: (s) =>
        accept(s.state, s.context, { type: 'apply', kind: 'reassert', animate: false }, ...(s.context.composition === 'native' ? ([{ type: 'sample' }] as EEffect[]) : [])),
    PRESS: (s, e) => (s.context.options.disabled ? reject(s, 'disabled') : ask(s, s.state !== 'expanded', 'trigger', e.event)),
    COMMAND: (s, e) => {
        if (s.context.options.disabled) return reject(s, 'disabled');
        const current = s.state === 'expanded';
        const value = e.kind === 'expand' ? true : e.kind === 'collapse' ? false : e.kind === 'toggle' ? !current : (e.value as boolean);
        if (value === current) return ignore(s, value ? 'already expanded' : 'already collapsed');
        return ask(s, value, 'command');
    },
    FIND: (s, e) => (s.state === 'collapsed' ? ask(s, true, 'find', e.event) : ignore(s, 'already expanded')),
    NATIVE: (s, e) => (e.open === (s.state === 'expanded') ? ignore(s, 'unchanged; coalesced or self-initiated toggle') : ask(s, e.open, 'native', e.event)),
    COMMIT: (s, e) => {
        const flight = s.context.inFlight;
        return flight && flight.id === e.id ? apply(s, s.context, flight.value, flight.reason) : ignore(s, 'stale request');
    },
    CANCELLED: (s, e) => {
        const flight = s.context.inFlight;
        if (!flight || flight.id !== e.id) return ignore(s, 'stale request');
        const context = { ...s.context, inFlight: null };
        return platform(flight.reason)
            ? accept(s.state, context, { type: 'reassert', mode: flight.reason === 'find' ? 'task' : 'now', generation: context.generation })
            : accept(s.state, context);
    },
    REASSERT: (s, e) =>
        s.state === 'collapsed' && e.generation === s.context.generation
            ? accept(s.state, s.context, { type: 'apply', kind: 'reassert', animate: false })
            : ignore(s, 'stale generation'),
    PRESENCE_DONE: (s, e) => {
        const c = s.context;
        if (e.generation !== c.generation) return ignore(s, 'stale presence');
        if (e.phase === 'exit' && s.state === 'collapsed' && !c.settled)
            return accept(s.state, { ...c, settled: true }, { type: 'apply', kind: 'exited', animate: false });
        if (e.phase === 'enter' && s.state === 'expanded') return accept(s.state, c, { type: 'apply', kind: 'entered', animate: false });
        return ignore(s, 'stale presence');
    },
    DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
};

const stopped: HandlerTable<EState, EContext, EEvent, EEffect> = Object.fromEntries(
    (['UPDATE', 'REFRESH', 'PRESS', 'COMMAND', 'FIND', 'NATIVE', 'COMMIT', 'CANCELLED', 'REASSERT', 'PRESENCE_DONE', 'DESTROY'] as const).map((type) => [
        type,
        (s: S) => ignore(s, 'destroyed'),
    ]),
);

export const expansionMachine = defineMachine<EState, EContext, EEvent, EEffect>({
    id: 'disclosure-expansion',
    states: ['collapsed', 'expanded', 'destroyed'],
    on: { collapsed: common, expanded: common, destroyed: stopped },
});

// ------------------------------------------------------------------ presence

export type PState = 'idle' | 'entering' | 'exiting' | 'stopped';
export interface PContext {
    readonly generation: number;
}
export type PEvent =
    | { type: 'ENTER'; generation: number }
    | { type: 'EXIT'; generation: number }
    | { type: 'FINISHED'; generation: number }
    | { type: 'CANCEL' }
    | { type: 'DESTROY' };
export type PEffect =
    | { type: 'project'; phase: 'entering' | 'exiting' | null }
    | { type: 'wait'; generation: number }
    | { type: 'cancelWait' }
    | { type: 'done'; phase: 'enter' | 'exit'; generation: number };

type PS = Snapshot<PState, PContext>;

const phaseOf = (state: PState): 'entering' | 'exiting' | null => (state === 'entering' || state === 'exiting' ? state : null);

function begin(s: PS, next: 'entering' | 'exiting', generation: number) {
    const effects: PEffect[] = [{ type: 'cancelWait' }];
    if (phaseOf(s.state) !== next) effects.push({ type: 'project', phase: next });
    effects.push({ type: 'wait', generation });
    return accept<PState, PContext, PEffect>(next, { generation }, ...effects);
}

const finishing = (s: PS, e: { generation: number }) => {
    if (s.state !== 'entering' && s.state !== 'exiting') return ignore<PState, PContext, PEffect>(s, 'not in a phase');
    if (e.generation !== s.context.generation) return ignore<PState, PContext, PEffect>(s, 'stale generation');
    return accept<PState, PContext, PEffect>(
        'idle',
        s.context,
        { type: 'project', phase: null },
        { type: 'done', phase: s.state === 'entering' ? 'enter' : 'exit', generation: e.generation },
    );
};

const live: HandlerTable<PState, PContext, PEvent, PEffect> = {
    ENTER: (s, e) => begin(s, 'entering', e.generation),
    EXIT: (s, e) => begin(s, 'exiting', e.generation),
    FINISHED: finishing,
    CANCEL: (s) => accept('idle', s.context, { type: 'cancelWait' }, { type: 'project', phase: null }),
    DESTROY: (s) => accept('stopped', s.context, { type: 'cancelWait' }),
};

export const presenceMachine = defineMachine<PState, PContext, PEvent, PEffect>({
    id: 'disclosure-presence',
    states: ['idle', 'entering', 'exiting', 'stopped'],
    on: {
        idle: live,
        entering: live,
        exiting: live,
        stopped: Object.fromEntries(
            (['ENTER', 'EXIT', 'FINISHED', 'CANCEL', 'DESTROY'] as const).map((type) => [type, (s: PS) => ignore(s, 'stopped')]),
        ),
    },
});
