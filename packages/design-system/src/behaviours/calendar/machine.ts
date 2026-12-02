/**
 * The two flat machines of the calendar (contract section 6).
 *
 * `calendar` (model owner) holds the accepted selection, focused date and
 * visible window and decides what every input means. `view` (view owner)
 * tracks which descriptor revision the host has rendered and acknowledged and
 * is the only place that projects cells or moves DOM focus into the grids.
 * Transitions are pure and synchronous (the host's `isDateUnavailable`
 * validator is the one callback they may call); every DOM read or write is an
 * effect that reports what it observed as an event.
 */
import type { Calendar, CalendarDate, DateValue } from '../../internal/date';
import { isSameDay } from '../../internal/date';
import { accept, defineMachine, ignore, reject, type Machine } from '../../internal/machine';
import {
    availability,
    type Core,
    effectiveOptions,
    type Env,
    followWindow,
    initialStart,
    isEqualDuration,
    isOutOfBounds,
    keyTarget,
    moveTo,
    nextUnavailable,
    pageTarget,
    parseIso,
    pickerDate,
    previousUnavailable,
    proposal,
    rangeText,
    constrainValue,
    selectionText,
    sameValues,
    toDisplay,
    visibleEnd,
    type Target,
    alignCenter,
    type Model,
} from './model';
import type { Normalised } from './options';
import type { CalendarCellView, CalendarOverlay, CalendarView, FocusReason, SelectReason, ViewReason } from './types';

// ------------------------------------------------------------------ model owner

export type ModelState = 'starting' | 'active' | 'stopped';

export interface Pending {
    readonly date: string;
    readonly start: CalendarDate;
}

export interface ModelCtx extends Core {
    /** The validated snapshot; `opts` is this with the overlay's bounds and availability applied. */
    readonly base: Normalised;
    readonly epoch: number;
    readonly pending: Pending | null;
    readonly focusWithin: boolean;
    readonly selectionText: string;
    readonly rangeText: string;
    /** A pointer press asked for DOM focus on the accepted focused date; applied at the next RESYNC. */
    readonly intent: boolean;
}

export type ModelEvent =
    | { type: 'INIT'; options: Normalised; env: Env; cal: Calendar; today: CalendarDate }
    | { type: 'UPDATE'; options: Normalised; env: Env; cal: Calendar; today: CalendarDate }
    | { type: 'REFRESH'; env: Env; cal: Calendar; today: CalendarDate }
    | { type: 'KEY'; key: string; shift: boolean; direction: 'ltr' | 'rtl'; originalEvent?: Event }
    | { type: 'CLICK'; date: string; reason: SelectReason; originalEvent?: Event }
    | { type: 'PRESS_FOCUS'; date: string; reason: SelectReason; originalEvent?: Event }
    | { type: 'OVERLAY'; overlay: CalendarOverlay | null }
    | { type: 'MOVE_FOCUS'; date: string; reason: SelectReason; originalEvent?: Event }
    | { type: 'FOCUSED'; date: string; originalEvent?: Event }
    | { type: 'FOCUS_WITHIN'; within: boolean }
    | { type: 'PAGE'; direction: 'previous' | 'next'; originalEvent?: Event }
    | { type: 'PICK'; kind: 'month' | 'year'; id: string; originalEvent?: Event }
    | { type: 'COMMIT_VALUE'; values: readonly DateValue[]; reason: SelectReason; epoch: number }
    | { type: 'COMMIT_FOCUS'; target: Target; reason: FocusReason; epoch: number }
    | { type: 'RESYNC' }
    | { type: 'FOCUS' }
    | { type: 'DESTROY' };

export type FocusIntent = 'follow' | 'auto' | 'handle' | 'button' | 'pointer';

export type ModelEffect =
    | { type: 'projectRoot' }
    | { type: 'rebind' }
    | { type: 'publish'; reason: ViewReason }
    | { type: 'requestValue'; values: readonly DateValue[]; date: DateValue; reason: SelectReason; epoch: number; originalEvent?: Event }
    | { type: 'requestFocus'; target: Target; reason: FocusReason; epoch: number; originalEvent?: Event }
    | { type: 'notifyChange'; values: readonly DateValue[]; reason: SelectReason }
    | { type: 'followPress'; date: string; reason: SelectReason; originalEvent?: Event }
    | { type: 'announce'; text: string; clearAfter?: number }
    | { type: 'wantFocus'; kind: FocusIntent }
    | { type: 'mirrorFocus' }
    | { type: 'resync' }
    | { type: 'notifyFocus'; reason: FocusReason | 'options' | 'refresh' }
    | { type: 'release' };

const focusReasonView = (reason: FocusReason): ViewReason => (reason === 'page' ? 'page' : reason === 'picker' ? 'picker' : 'navigate');

function cellDisabled(ctx: ModelCtx, date: CalendarDate): boolean {
    const end = visibleEnd(ctx.start, ctx.opts.duration);
    return ctx.opts.disabled || date.compare(ctx.start) < 0 || date.compare(end) > 0 || isOutOfBounds(date, ctx.opts.min, ctx.opts.max);
}

function describe(core: Core): { selectionText: string; rangeText: string } {
    return {
        selectionText: selectionText(core),
        rangeText: rangeText(core, core.start, visibleEnd(core.start, core.opts.duration), true),
    };
}

function announceEffects(prev: ModelCtx, next: ModelCtx): ModelEffect[] {
    const effects: ModelEffect[] = [];
    if (next.rangeText !== prev.rangeText && !next.focusWithin) effects.push({ type: 'announce', text: next.rangeText });
    if (next.selectionText !== prev.selectionText && next.selectionText) effects.push({ type: 'announce', text: next.selectionText, clearAfter: 4000 });
    return effects;
}

/** Initial context. */
function initial(options: Normalised, env: Env, cal: Calendar, today: CalendarDate): ModelCtx {
    const values = options.valueControlled ? options.value : options.defaultValue;
    const overlay = options.overlay;
    const eff = effectiveOptions(options, overlay);
    const base = { opts: eff, env, cal, today, values, overlay };
    let focused: CalendarDate;
    if (options.focusControlled && options.focusedValue) focused = constrainValue(toDisplay(options.focusedValue, cal), eff.min, eff.max);
    else if (options.defaultFocusedValue) focused = constrainValue(toDisplay(options.defaultFocusedValue, cal), eff.min, eff.max);
    else if (values[0]) focused = constrainValue(toDisplay(values[0], cal), eff.min, eff.max);
    else focused = constrainValue(today, eff.min, eff.max);
    const start = initialStart({ opts: eff, env }, focused);
    const core: Core = { ...base, focused, start };
    return { ...core, base: options, epoch: 0, pending: null, focusWithin: false, ...describe(core), intent: false };
}

/** Re-derive the context after new options and/or environment. */
function reconcile(prev: ModelCtx, options: Normalised, env: Env, cal: Calendar, today: CalendarDate, overlay: CalendarOverlay | null): ModelCtx {
    const calendarChanged = prev.cal.identifier !== cal.identifier;
    const eff = effectiveOptions(options, overlay);
    const values = options.valueControlled ? options.value : prev.values;
    let focused: CalendarDate;
    if (options.focusControlled && options.focusedValue) focused = toDisplay(options.focusedValue, cal);
    else focused = calendarChanged ? toDisplay(prev.focused, cal) : prev.focused;
    focused = constrainValue(focused, eff.min, eff.max);
    const carry = { opts: eff, env, cal, today, values, overlay, focused, start: prev.start };
    let start = prev.start;
    if (calendarChanged) start = alignCenter(focused, options.duration, env.locale, eff.min, eff.max, options.firstDayOfWeek);
    else if (!isEqualDuration(prev.opts.duration, options.duration) || prev.opts.selectionAlignment !== options.selectionAlignment)
        start = initialStart({ opts: eff, env }, focused);
    let pending = prev.pending;
    if (pending && options.focusControlled && isSameDay(parseIso(pending.date), focused)) {
        start = pending.start;
    }
    pending = null;
    start = followWindow({ opts: eff, env }, focused, start);
    const core: Core = { ...carry, start };
    return { ...prev, ...core, base: options, pending, epoch: prev.epoch + 1, ...describe(core) };
}

function sameFocus(a: ModelCtx, b: ModelCtx): boolean {
    return isSameDay(a.focused, b.focused);
}

function focusOrWindowChanged(a: ModelCtx, b: ModelCtx): boolean {
    return !isSameDay(a.focused, b.focused) || !isSameDay(a.start, b.start);
}

export const modelMachine: Machine<ModelState, ModelCtx, ModelEvent, ModelEffect> = defineMachine<ModelState, ModelCtx, ModelEvent, ModelEffect>({
    id: 'calendar',
    states: ['starting', 'active', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', s.context, { type: 'release' }),
    },
    on: {
        starting: {
            INIT: (s, e) => {
                const ctx = initial(e.options, e.env, e.cal, toDisplay(e.today, e.cal));
                const effects: ModelEffect[] = [{ type: 'rebind' }, { type: 'projectRoot' }, { type: 'mirrorFocus' }, { type: 'publish', reason: 'attach' }];
                if (e.options.autoFocus) effects.push({ type: 'wantFocus', kind: 'auto' });
                return accept('active', ctx, ...effects);
            },
        },
        active: {
            UPDATE: (s, e) => {
                const prev = s.context;
                const o = e.options;
                if (o.valueControlled !== prev.opts.valueControlled || o.focusControlled !== prev.opts.focusControlled)
                    return reject(s, 'control mode cannot change during an attachment');
                if (o.selectionMode !== prev.opts.selectionMode) return reject(s, 'selection mode cannot change during an attachment');
                if (o.generateParts !== prev.opts.generateParts) return reject(s, 'generateParts cannot change during an attachment');
                if (o.externalSelection !== prev.opts.externalSelection) return reject(s, 'externalSelection cannot change during an attachment');
                const next = reconcile(prev, o, e.env, e.cal, toDisplay(e.today, e.cal), o.overlay);
                const effects: ModelEffect[] = [{ type: 'rebind' }, { type: 'projectRoot' }, { type: 'publish', reason: 'options' }, ...announceEffects(prev, next), { type: 'resync' }];
                if (prev.focusWithin && !sameFocus(prev, next)) effects.push({ type: 'wantFocus', kind: 'follow' });
                if (focusOrWindowChanged(prev, next)) effects.push({ type: 'notifyFocus', reason: 'options' });
                return accept('active', next, ...effects);
            },
            REFRESH: (s, e) => {
                const prev = s.context;
                const changed =
                    prev.env.locale !== e.env.locale ||
                    prev.env.calendar !== e.env.calendar ||
                    prev.env.timeZone !== e.env.timeZone ||
                    prev.env.direction !== e.env.direction ||
                    !isSameDay(prev.today, e.today);
                if (!changed) return accept('active', prev, { type: 'rebind' }, { type: 'projectRoot' }, { type: 'publish', reason: 'refresh' });
                const next = { ...reconcile(prev, prev.base, e.env, e.cal, toDisplay(e.today, e.cal), prev.overlay ?? null), epoch: prev.epoch };
                const effects: ModelEffect[] = [{ type: 'rebind' }, { type: 'projectRoot' }, { type: 'publish', reason: 'refresh' }, ...announceEffects(prev, next)];
                if (focusOrWindowChanged(prev, next)) effects.push({ type: 'notifyFocus', reason: 'refresh' });
                return accept('active', next, ...effects);
            },
            KEY: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.disabled) return reject(s, 'disabled');
                const target = keyTarget(ctx, e.key, e.shift, e.direction);
                if (!target) return ignore(s, 'no movement');
                const pending = { date: target.date.toString(), start: target.start };
                return accept(
                    'active',
                    { ...ctx, pending },
                    { type: 'requestFocus', target, reason: 'keyboard', epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
                    { type: 'resync' },
                );
            },
            CLICK: (s, e) => {
                const ctx = s.context;
                const date = toDisplay(parseIso(e.date), ctx.cal);
                if (cellDisabled(ctx, date)) return reject(s, 'disabled');
                const effects: ModelEffect[] = [];
                const unavailable = availability(ctx.opts)(date);
                const original = e.originalEvent ? { originalEvent: e.originalEvent } : {};
                if (!unavailable && !ctx.opts.readOnly && !ctx.opts.externalSelection) {
                    const made = proposal(ctx, date);
                    if (!made) return ignore(s, 'no available date');
                    effects.push({ type: 'requestValue', values: made.values, date: made.date, reason: e.reason, epoch: ctx.epoch, ...original });
                }
                const next: ModelCtx = { ...ctx, intent: true };
                // The value is committed first; the press then asks for focus (source order: select, then focus).
                effects.push({ type: 'followPress', date: e.date, reason: e.reason, ...original });
                return accept('active', next, ...effects);
            },
            OVERLAY: (s, e) => {
                const prev = s.context;
                const overlay = e.overlay;
                const opts = effectiveOptions(prev.base, overlay);
                // The narrowed bounds may exclude the accepted focused date: it is shown constrained (no request).
                const focused = constrainValue(prev.focused, opts.min, opts.max);
                const core: Core = { ...prev, opts, overlay, focused };
                const next: ModelCtx = { ...prev, opts, overlay, focused, ...describe(core) };
                const effects: ModelEffect[] = [{ type: 'projectRoot' }, { type: 'publish', reason: 'navigate' }, ...announceEffects(prev, next)];
                if (prev.focusWithin && !sameFocus(prev, next)) effects.push({ type: 'wantFocus', kind: 'follow' });
                if (!sameFocus(prev, next)) effects.push({ type: 'notifyFocus', reason: 'options' });
                return accept('active', next, ...effects);
            },
            MOVE_FOCUS: (s, e) => {
                const ctx = s.context;
                const date = toDisplay(parseIso(e.date), ctx.cal);
                const next: ModelCtx = { ...ctx, intent: true };
                if (cellDisabled(ctx, date) || isSameDay(date, ctx.focused)) return accept('active', next, { type: 'resync' });
                const target = moveTo(ctx, date);
                return accept(
                    'active',
                    { ...next, pending: { date: target.date.toString(), start: target.start } },
                    { type: 'requestFocus', target, reason: e.reason, epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
                    { type: 'resync' },
                );
            },
            PRESS_FOCUS: (s, e) => {
                const ctx = s.context;
                const date = toDisplay(parseIso(e.date), ctx.cal);
                if (cellDisabled(ctx, date) || isSameDay(date, ctx.focused)) return accept('active', ctx, { type: 'resync' });
                const target = moveTo(ctx, date);
                return accept(
                    'active',
                    { ...ctx, pending: { date: target.date.toString(), start: target.start } },
                    { type: 'requestFocus', target, reason: e.reason, epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
                    { type: 'resync' },
                );
            },
            FOCUSED: (s, e) => {
                const ctx = s.context;
                const date = toDisplay(parseIso(e.date), ctx.cal);
                const within = ctx.focusWithin ? ctx : { ...ctx, focusWithin: true };
                const effects: ModelEffect[] = ctx.focusWithin ? [] : [{ type: 'mirrorFocus' }];
                if (cellDisabled(ctx, date)) return accept('active', within, ...effects);
                if (isSameDay(date, ctx.focused)) return accept('active', within, ...effects);
                const target = moveTo(ctx, date);
                effects.push({ type: 'requestFocus', target, reason: 'focus', epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) }, { type: 'resync' });
                return accept('active', { ...within, pending: { date: target.date.toString(), start: target.start } }, ...effects);
            },
            FOCUS_WITHIN: (s, e) =>
                e.within === s.context.focusWithin
                    ? ignore(s, 'unchanged')
                    : accept('active', { ...s.context, focusWithin: e.within }, { type: 'mirrorFocus' }),
            PAGE: (s, e) => {
                const ctx = s.context;
                const blocked = e.direction === 'previous' ? previousUnavailable(ctx) : nextUnavailable(ctx);
                if (ctx.opts.disabled || blocked) return reject(s, 'page unavailable');
                const target = pageTarget(ctx, e.direction === 'next' ? 1 : -1);
                return accept(
                    'active',
                    { ...ctx, pending: { date: target.date.toString(), start: target.start } },
                    { type: 'requestFocus', target, reason: 'page', epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
                    { type: 'resync' },
                );
            },
            PICK: (s, e) => {
                const ctx = s.context;
                const date = ctx.opts.disabled ? null : pickerDate(ctx, e.kind, e.id);
                if (!date) return accept('active', s.context, { type: 'resync' });
                const target = moveTo(ctx, date);
                return accept(
                    'active',
                    { ...ctx, pending: { date: target.date.toString(), start: target.start } },
                    { type: 'requestFocus', target, reason: 'picker', epoch: ctx.epoch, ...(e.originalEvent ? { originalEvent: e.originalEvent } : {}) },
                    { type: 'resync' },
                );
            },
            COMMIT_VALUE: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.valueControlled) return reject(s, 'controlled value waits for the host');
                if (e.epoch !== ctx.epoch) return ignore(s, 'stale commit');
                const changed = !sameValues(ctx.values, e.values);
                const core: Core = { ...ctx, values: e.values };
                const next: ModelCtx = { ...ctx, values: e.values, ...describe(core) };
                const effects: ModelEffect[] = [{ type: 'projectRoot' }, { type: 'publish', reason: 'navigate' }];
                if (changed) effects.push({ type: 'notifyChange', values: e.values, reason: e.reason });
                effects.push(...announceEffects(ctx, next));
                return accept('active', next, ...effects);
            },
            COMMIT_FOCUS: (s, e) => {
                const ctx = s.context;
                if (ctx.opts.focusControlled) return reject(s, 'controlled focus waits for the host');
                if (e.epoch !== ctx.epoch) return ignore(s, 'stale commit');
                const start = followWindow(ctx, e.target.date, e.target.start);
                const core: Core = { ...ctx, focused: e.target.date, start };
                const next: ModelCtx = { ...ctx, focused: e.target.date, start, pending: null, ...describe(core) };
                const effects: ModelEffect[] = [{ type: 'projectRoot' }, { type: 'publish', reason: focusReasonView(e.reason) }, ...announceEffects(ctx, next)];
                if (ctx.focusWithin) effects.push({ type: 'wantFocus', kind: 'follow' });
                if (focusOrWindowChanged(ctx, next)) effects.push({ type: 'notifyFocus', reason: e.reason });
                return accept('active', next, ...effects);
            },
            RESYNC: (s) => {
                const out: ModelEffect[] = [{ type: 'projectRoot' }, { type: 'publish', reason: 'navigate' }];
                if (s.context.intent) out.push({ type: 'wantFocus', kind: 'pointer' });
                else if (s.context.focusWithin) out.push({ type: 'wantFocus', kind: 'follow' });
                return accept('active', { ...s.context, intent: false }, ...out);
            },
            FOCUS: (s) => accept('active', s.context, { type: 'wantFocus', kind: 'handle' }),
        },
        stopped: {
            INIT: (s) => ignore(s, 'stopped'),
            UPDATE: (s) => ignore(s, 'stopped'),
            REFRESH: (s) => ignore(s, 'stopped'),
            KEY: (s) => ignore(s, 'stopped'),
            CLICK: (s) => ignore(s, 'stopped'),
            PRESS_FOCUS: (s) => ignore(s, 'stopped'),
            OVERLAY: (s) => ignore(s, 'stopped'),
            MOVE_FOCUS: (s) => ignore(s, 'stopped'),
            FOCUSED: (s) => ignore(s, 'stopped'),
            FOCUS_WITHIN: (s) => ignore(s, 'stopped'),
            PAGE: (s) => ignore(s, 'stopped'),
            PICK: (s) => ignore(s, 'stopped'),
            COMMIT_VALUE: (s) => ignore(s, 'stopped'),
            COMMIT_FOCUS: (s) => ignore(s, 'stopped'),
            RESYNC: (s) => ignore(s, 'stopped'),
            FOCUS: (s) => ignore(s, 'stopped'),
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

// ------------------------------------------------------------------ view owner

export type ViewState = 'starting' | 'awaiting' | 'settled' | 'stopped';

export interface RenderedCell {
    readonly td: HTMLElement;
    readonly button: HTMLButtonElement;
    readonly view: CalendarCellView;
}

export interface ViewCtx {
    readonly revision: number;
    readonly emitted: number;
    readonly signature: string;
    readonly view: CalendarView | null;
    readonly reason: ViewReason;
    readonly invalid: boolean;
    readonly cells: ReadonlyMap<string, RenderedCell>;
    readonly focusWithin: boolean;
    readonly intent: FocusIntent | null;
}

export type ViewEvent =
    | { type: 'MODEL'; model: Model; reason: ViewReason; base: number }
    | { type: 'ACK'; revision: number }
    | { type: 'SCANNED'; revision: number; cells: ReadonlyMap<string, RenderedCell> }
    | { type: 'SCAN_FAILED'; revision: number; error: unknown }
    | { type: 'REFRESH' }
    | { type: 'WANT_FOCUS'; kind: FocusIntent }
    | { type: 'FOCUS_WITHIN'; within: boolean }
    | { type: 'INTENT_DONE' }
    | { type: 'EMIT_DUE' }
    | { type: 'DESTROY' };

export type ViewEffect =
    | { type: 'emit'; deferred: boolean }
    | { type: 'generate'; revision: number }
    | { type: 'scan'; revision: number }
    | { type: 'project' }
    | { type: 'applyFocus'; recover: boolean }
    | { type: 'fail'; error: unknown }
    | { type: 'release' };

export const viewMachine: Machine<ViewState, ViewCtx, ViewEvent, ViewEffect> = defineMachine<ViewState, ViewCtx, ViewEvent, ViewEffect>({
    id: 'view',
    states: ['starting', 'awaiting', 'settled', 'stopped'],
    any: {
        WANT_FOCUS: (s, e) =>
            accept(s.state, { ...s.context, intent: e.kind }, ...(s.state === 'settled' ? [{ type: 'applyFocus', recover: false } as ViewEffect] : [])),
        FOCUS_WITHIN: (s, e) =>
            accept(s.state, { ...s.context, focusWithin: e.within, intent: e.within ? s.context.intent : null }),
        INTENT_DONE: (s) => accept(s.state, { ...s.context, intent: null }),
        DESTROY: (s) => accept('stopped', { ...s.context, intent: null }, { type: 'release' }),
    },
    on: {
        starting: {
            MODEL: (s, e) => {
                const revision = e.base + 1;
                return accept(
                    'awaiting',
                    { ...s.context, revision, signature: e.model.signature, view: e.model.view, reason: e.reason, invalid: e.model.invalid },
                    { type: 'generate', revision },
                    { type: 'emit', deferred: true },
                );
            },
        },
        awaiting: {
            MODEL: (s, e) => {
                const structural = e.model.signature !== s.context.signature;
                if (!structural) return accept('awaiting', { ...s.context, view: e.model.view, invalid: e.model.invalid });
                const revision = s.context.revision + 1;
                return accept(
                    'awaiting',
                    { ...s.context, revision, emitted: revision, signature: e.model.signature, view: e.model.view, reason: e.reason, invalid: e.model.invalid },
                    { type: 'generate', revision },
                    { type: 'emit', deferred: false },
                );
            },
            ACK: (s, e) => {
                if (e.revision < s.context.revision) return ignore(s, 'obsolete acknowledgement');
                if (e.revision > s.context.revision) return ignore(s, 'unknown revision');
                return accept('settled', s.context, { type: 'scan', revision: e.revision });
            },
            REFRESH: (s) => ignore(s, 'render pending'),
            SCANNED: (s) => ignore(s, 'render pending'),
            SCAN_FAILED: (s) => ignore(s, 'render pending'),
            EMIT_DUE: (s) =>
                s.context.emitted < s.context.revision
                    ? accept('awaiting', { ...s.context, emitted: s.context.revision }, { type: 'emit', deferred: false })
                    : ignore(s, 'already emitted'),
        },
        settled: {
            MODEL: (s, e) => {
                const structural = e.model.signature !== s.context.signature;
                if (!structural)
                    return accept('settled', { ...s.context, view: e.model.view, invalid: e.model.invalid }, { type: 'project' }, { type: 'applyFocus', recover: false });
                const revision = s.context.revision + 1;
                return accept(
                    'awaiting',
                    { ...s.context, revision, emitted: revision, signature: e.model.signature, view: e.model.view, reason: e.reason, invalid: e.model.invalid },
                    { type: 'generate', revision },
                    { type: 'emit', deferred: false },
                );
            },
            ACK: (s) => ignore(s, 'already acknowledged'),
            REFRESH: (s) => accept('settled', s.context, { type: 'scan', revision: s.context.revision }),
            SCANNED: (s, e) =>
                e.revision === s.context.revision
                    ? accept('settled', { ...s.context, cells: e.cells }, { type: 'project' }, { type: 'applyFocus', recover: true })
                    : ignore(s, 'superseded'),
            SCAN_FAILED: (s, e) =>
                e.revision === s.context.revision ? accept('awaiting', s.context, { type: 'fail', error: e.error }) : ignore(s, 'superseded'),
            EMIT_DUE: (s) =>
                s.context.emitted < s.context.revision
                    ? accept('settled', { ...s.context, emitted: s.context.revision }, { type: 'emit', deferred: false })
                    : ignore(s, 'already emitted'),
        },
        stopped: {
            MODEL: (s) => ignore(s, 'stopped'),
            ACK: (s) => ignore(s, 'stopped'),
            SCANNED: (s) => ignore(s, 'stopped'),
            SCAN_FAILED: (s) => ignore(s, 'stopped'),
            REFRESH: (s) => ignore(s, 'stopped'),
            WANT_FOCUS: (s) => ignore(s, 'stopped'),
            FOCUS_WITHIN: (s) => ignore(s, 'stopped'),
            INTENT_DONE: (s) => ignore(s, 'stopped'),
            EMIT_DUE: (s) => ignore(s, 'stopped'),
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

export function initialModelContext(options: Normalised, env: Env, cal: Calendar, today: CalendarDate): ModelCtx {
    return initial(options, env, cal, today);
}
export const initialViewContext: ViewCtx = {
    revision: 0,
    emitted: 0,
    signature: '',
    view: null,
    reason: 'attach',
    invalid: false,
    cells: new Map(),
    focusWithin: false,
    intent: null,
};
