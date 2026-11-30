/**
 * Calendar: a date grid, its heading, paging buttons and month and year
 * pickers over the shared date model (@internationalized/date).
 *
 * The host renders the structure (or, with `generateParts`, the opt-in
 * renderer does); the controller owns every semantic attribute, the single
 * tab stop and DOM focus inside the grids. Two flat machines (see
 * `machine.ts`): `calendar` owns the accepted value, focused date and visible
 * window; `view` owns which descriptor revision the host has rendered.
 * This module has no top-level reference to `window`, `document` or
 * `HTMLElement` and imports no element.
 */
import { attachButton, type ButtonHandle } from '../button';
import { type LifetimeControls, lifetime } from '../../internal/controller';
import {
    createCalendar,
    getLocalTimeZone,
    today as todayIn,
    type Calendar,
    type CalendarDate,
    type DateValue,
} from '../../internal/date';
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { directionOf } from '../../internal/navigation';
import {
    allParts,
    discoverParts,
    focusTarget,
    type Parts,
    projectCells,
    projectRoot,
    restoreHeadings,
    scanGrids,
} from './dom';
import {
    initialModelContext,
    initialViewContext,
    modelMachine,
    type ModelCtx,
    type ModelEvent,
    type ModelState,
    type RenderedCell,
    viewMachine,
    type ViewCtx,
    type ViewEvent,
    type ViewState,
} from './machine';
import { build, type Env, type Model, parseIso, resolveCalendar } from './model';
import { type Normalised, normalise, overlayOf } from './options';
import { createRenderer } from './renderer';
import type { CalendarHandle, CalendarOptions, FocusChange, FocusRequest, SelectReason, ValueChange, ValueRequest, ViewChange } from './types';

export type {
    CalendarOverlay,
    CalendarRange,
    FocusChange,
    CalendarCellView,
    CalendarGridView,
    CalendarHandle,
    CalendarOptions,
    CalendarPickerView,
    CalendarSelectionMode,
    CalendarView,
    CalendarWeekView,
    CalendarWeekdayView,
    DateInput,
    DateValue,
    DayOfWeekName,
    FocusReason,
    FocusRequest,
    HeadingFormat,
    MonthPickerFormat,
    PageBehavior,
    SelectReason,
    SelectionAlignment,
    ValueChange,
    ValueRequest,
    ViewChange,
    ViewReason,
    WeekdayStyle,
    YearPickerFormat,
} from './types';
export {
    alignCenter,
    alignEnd,
    alignStart,
    build as buildCalendarView,
    constrainStart,
    constrainValue,
    followWindow,
    keyTarget,
    normaliseValue,
    pageTarget,
    previousAvailableDate,
} from './model';
export type { Core as CalendarCore, Env as CalendarEnv, Model as CalendarModel, Target as CalendarTarget } from './model';
export { CalendarDate, CalendarDateTime, createCalendar, parseDate, toCalendar, ZonedDateTime } from '../../internal/date';
export { CALENDAR_STRINGS, formatString, stringsFor } from './strings';
export type { CalendarStringKey, CalendarStrings } from './strings';
export { normalise as normaliseCalendarOptions } from './options';

/** Revision numbers never repeat for one root across attachments (CA-11). */
const highWater = new WeakMap<Element, number>();

const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

function flag(argument: unknown): number | undefined {
    if (argument === undefined) return undefined;
    if (typeof argument !== 'object' || argument === null) throw new TypeError('refresh expects an object such as {viewRevision}');
    const revision = (argument as { viewRevision?: unknown }).viewRevision;
    if (revision === undefined) return undefined;
    if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1)
        throw new TypeError('refresh viewRevision must be a positive integer');
    return revision;
}

const toIso = (values: readonly DateValue[], multiple: boolean): string | readonly string[] =>
    multiple ? values.map((value) => value.toString()) : (values[0]?.toString() ?? '');

export function attachCalendar(root: HTMLElement, initial: CalendarOptions = {}): CalendarHandle {
    const first = normalise(initial);
    const life: LifetimeControls = lifetime(root, 'calendar');
    let parts: Parts;
    try {
        parts = discoverParts(root);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const doc = root.ownerDocument;
    const writeRole = !root.hasAttribute('role');

    // --- environment observation (read here, handed to the machines as event data) ------
    const observe = (opts: Normalised, firstValue: DateValue | undefined, reuse?: Calendar): { env: Env; cal: Calendar; today: CalendarDate } => {
        const locale = opts.locale ?? localeOf(root);
        const identifier = resolveCalendar(locale);
        const zone = opts.timeZone ?? (firstValue && 'timeZone' in firstValue ? (firstValue as { timeZone: string }).timeZone : getLocalTimeZone());
        const env: Env = { locale, calendar: identifier, timeZone: zone, direction: directionOf(root) };
        const cal = reuse && reuse.identifier === identifier ? reuse : (opts.createCalendar ?? createCalendar)(identifier);
        return { env, cal, today: todayIn(zone) };
    };

    let closing = false;
    let modelOwner!: MachineOwner<ModelState, ModelCtx, ModelEvent>;
    let viewOwner!: MachineOwner<ViewState, ViewCtx, ViewEvent>;
    const buttons = new Map<'previous' | 'next', { el: HTMLButtonElement; handle: ButtonHandle }>();
    let statusEl: HTMLElement | null = null;
    let announcer: Announcer | undefined;
    let lastMessage = '';
    let cancelClear: () => void = () => undefined;
    let projected: ReadonlyMap<string, RenderedCell> = new Map();
    let surplusReported = false;
    let keyActive = false;
    let focusDepth = 0;
    const renderer = first.generateParts ? createRenderer() : null;
    const attachedValueMode = first.valueControlled;
    const attachedFocusMode = first.focusControlled;

    // --- the descriptor memo ---------------------------------------------------------
    let memo: { ctx: ModelCtx; model: Model } | undefined;
    const modelOf = (ctx: ModelCtx): Model => {
        if (memo?.ctx === ctx) return memo.model;
        const model = build(ctx);
        memo = { ctx, model };
        return model;
    };

    const reportHost = (error: Error): void => {
        const view = doc.defaultView;
        if (view) view.reportError(error);
        else throw error;
    };

    const entryOf = (target: EventTarget | null): RenderedCell | null => {
        if (!(target instanceof Element)) return null;
        const button = target.closest('[data-ui-part="date"]');
        if (!button) return null;
        for (const entry of viewOwner.snapshot.context.cells.values()) if (entry.button === button) return entry;
        return null;
    };

    // --- parts binding -----------------------------------------------------------------
    const rebind = (): void => {
        const found = discoverParts(root);
        const before = allParts(parts);
        const now = new Set<Element>(allParts(found));
        parts = found;
        for (const el of before) if (!now.has(el)) life.restoreAttrs(el);
        for (const name of ['previous', 'next'] as const) {
            const el = found[name];
            const current = buttons.get(name);
            if (current && current.el === el) continue;
            if (current) {
                current.handle.destroy();
                buttons.delete(name);
            }
            if (el) {
                const handle = attachButton(el, {
                    onAction: (detail) => {
                        modelOwner.send({ type: 'PAGE', direction: name, originalEvent: detail.originalEvent });
                    },
                });
                buttons.set(name, { el, handle });
            }
        }
        if (found.status !== statusEl) {
            if (statusEl) life.restoreAttrs(statusEl);
            statusEl = found.status;
            announcer = statusEl ? createAnnouncer(life, statusEl, 'polite') : undefined;
        }
    };

    const checkSurplus = (view: { grids: readonly unknown[] }): void => {
        if (surplusReported || view.grids.length <= parts.grids.length) return;
        surplusReported = true;
        reportHost(new Error(`The calendar view has ${view.grids.length} grids but only ${parts.grids.length} grid parts`));
    };

    // --- DOM focus (the only code that focuses a date) ---------------------------------
    const applyFocus = (recover: boolean): void => {
        const ctx = viewOwner.snapshot.context;
        const view = ctx.view;
        if (!view || viewOwner.snapshot.state !== 'settled') return;
        const active = doc.activeElement;
        let lost = false;
        let want = ctx.intent !== null;
        if (!want && recover && ctx.focusWithin && (active === null || active === doc.body)) {
            want = true;
            lost = true;
        }
        if (!want) return;
        const target = focusTarget(ctx.cells, view);
        if (!target) {
            if (lost) modelOwner.send({ type: 'FOCUS_WITHIN', within: false });
            return;
        }
        if (active !== target.button) target.button.focus();
        if (ctx.intent !== null) viewOwner.send({ type: 'INTENT_DONE' });
    };

    // --- requests -----------------------------------------------------------------------
    const request = (callback: ((detail: never) => boolean | undefined) | undefined, detail: unknown): boolean => {
        if (!callback) return true;
        return (callback as (detail: unknown) => boolean | undefined)(detail) !== false;
    };

    // --- model effects --------------------------------------------------------------------
    const runModel = (effect: import('./machine').ModelEffect, owner: MachineOwner<ModelState, ModelCtx, ModelEvent>): void => {
        const ctx = owner.snapshot.context;
        switch (effect.type) {
            case 'rebind':
                rebind();
                return;
            case 'projectRoot': {
                const model = modelOf(ctx);
                const result = projectRoot(
                    life,
                    root,
                    parts,
                    model,
                    { disabled: ctx.opts.disabled, readOnly: ctx.opts.readOnly, multiple: ctx.opts.selectionMode === 'multiple', writeRole },
                    { document: doc },
                );
                if (result.previousHadFocus || result.nextHadFocus) viewOwner.send({ type: 'WANT_FOCUS', kind: 'button' });
                if (result.previousChanged) buttons.get('previous')?.handle.refresh();
                if (result.nextChanged) buttons.get('next')?.handle.refresh();
                return;
            }
            case 'publish':
                viewOwner.send({ type: 'MODEL', model: modelOf(ctx), reason: effect.reason, base: highWater.get(root) ?? 0 });
                return;
            case 'requestValue': {
                if (closing) return;
                const opts = ctx.opts;
                const multiple = opts.selectionMode === 'multiple';
                const detail: ValueRequest = {
                    value: multiple ? effect.values : (effect.values[0] ?? null),
                    iso: toIso(effect.values, multiple),
                    date: effect.date,
                    reason: effect.reason,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                };
                const ok = request(opts.onValueRequest as never, detail);
                if (ok && !opts.valueControlled && !closing)
                    owner.send({ type: 'COMMIT_VALUE', values: effect.values, reason: effect.reason, epoch: effect.epoch });
                return;
            }
            case 'requestFocus': {
                if (closing) return;
                const opts = ctx.opts;
                const detail: FocusRequest = {
                    value: effect.target.date,
                    iso: effect.target.date.toString(),
                    reason: effect.reason,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                };
                const ok = request(opts.onFocusRequest as never, detail);
                if (ok && !opts.focusControlled && !closing)
                    owner.send({ type: 'COMMIT_FOCUS', target: effect.target, reason: effect.reason, epoch: effect.epoch });
                return;
            }
            case 'notifyFocus': {
                if (closing) return;
                const change: FocusChange = {
                    value: ctx.focused,
                    iso: ctx.focused.toString(),
                    reason: effect.reason,
                    visibleStart: ctx.start.toString(),
                };
                ctx.opts.onFocusChange?.(change);
                return;
            }
            case 'notifyChange': {
                if (closing) return;
                const multiple = ctx.opts.selectionMode === 'multiple';
                const detail: ValueChange = {
                    value: multiple ? effect.values : (effect.values[0] ?? null),
                    iso: toIso(effect.values, multiple),
                    reason: effect.reason,
                };
                ctx.opts.onValueChange?.(detail);
                return;
            }
            case 'announce': {
                if (!announcer || closing) return;
                cancelClear();
                cancelClear = () => undefined;
                announcer.announce(effect.text);
                lastMessage = effect.text;
                if (effect.clearAfter) {
                    cancelClear = life.timeout(() => {
                        announcer?.clear();
                        lastMessage = '';
                    }, effect.clearAfter);
                }
                return;
            }
            case 'followPress':
                owner.send({ type: 'PRESS_FOCUS', date: effect.date, reason: effect.reason, ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}) });
                return;
            case 'wantFocus':
                viewOwner.send({ type: 'WANT_FOCUS', kind: effect.kind });
                return;
            case 'mirrorFocus':
                viewOwner.send({ type: 'FOCUS_WITHIN', within: ctx.focusWithin });
                return;
            case 'resync':
                // Moving focus from inside a focusin handler would nest two focus changes: do it a task later.
                if (focusDepth > 0) {
                    life.task(() => {
                        owner.send({ type: 'RESYNC' });
                    });
                } else owner.send({ type: 'RESYNC' });
                return;
            case 'release':
                closeAll();
                return;
        }
    };

    // --- view effects ---------------------------------------------------------------------
    const runView = (effect: import('./machine').ViewEffect, owner: MachineOwner<ViewState, ViewCtx, ViewEvent>): void => {
        const ctx = owner.snapshot.context;
        switch (effect.type) {
            case 'emit': {
                if (effect.deferred) {
                    life.task(() => {
                        owner.send({ type: 'EMIT_DUE' });
                    });
                    return;
                }
                if (closing || !ctx.view) return;
                if (!renderer) checkSurplus(ctx.view);
                const change: ViewChange = { view: ctx.view, revision: ctx.revision, reason: ctx.reason };
                modelOwner.snapshot.context.opts.onViewChange?.(change);
                return;
            }
            case 'generate': {
                if (!renderer || !ctx.view || closing) return;
                checkSurplus(ctx.view);
                renderer.render(parts, ctx.view);
                owner.send({ type: 'ACK', revision: effect.revision });
                return;
            }
            case 'scan': {
                if (!ctx.view) return;
                try {
                    const { cells, foreign } = scanGrids(parts, ctx.view);
                    for (const el of foreign) life.restoreAttrs(el);
                    owner.send({ type: 'SCANNED', revision: effect.revision, cells });
                } catch (error: unknown) {
                    owner.send({ type: 'SCAN_FAILED', revision: effect.revision, error });
                }
                return;
            }
            case 'project': {
                if (!ctx.view || closing) return;
                const errorId = ctx.invalid && parts.error?.id ? parts.error.id : null;
                projectCells(life, ctx.cells, projected, ctx.view, errorId, parts);
                projected = ctx.cells;
                return;
            }
            case 'applyFocus':
                applyFocus(effect.recover);
                return;
            case 'fail':
                throw effect.error;
            case 'release':
                return;
        }
    };

    function closeAll(): void {
        closing = true;
        for (const { handle } of buttons.values()) handle.destroy();
        buttons.clear();
        modelOwner.stop();
        viewOwner.stop();
        life.destroy();
    }

    // --- owners ----------------------------------------------------------------------------
    let seed: ReturnType<typeof observe>;
    try {
        seed = observe(first, first.valueControlled ? first.value[0] : first.defaultValue[0]);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    modelOwner = createOwner(modelMachine, { state: 'starting', context: initialModelContext(first, seed.env, seed.cal, seed.today) }, {
        owner: 'calendar',
        run: runModel,
    });
    viewOwner = createOwner(viewMachine, { state: 'starting', context: initialViewContext }, {
        owner: 'calendar',
        commit: (next, previous) => {
            if (next.context.revision !== previous.context.revision) highWater.set(root, next.context.revision);
        },
        run: runView,
    });
    life.defer(() => {
        restoreHeadings(parts);
        renderer?.clear();
        if (statusEl && lastMessage && statusEl.textContent === lastMessage) statusEl.textContent = '';
        cancelClear();
    });

    // --- delegated listeners --------------------------------------------------------------
    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        const entry = entryOf(e.target);
        if (!entry) return;
        if (e.key === 'Enter' || e.key === ' ') keyActive = true;
        if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Enter' && e.repeat) {
            e.preventDefault();
            return;
        }
        if (!NAV_KEYS.has(e.key)) return;
        if (e.shiftKey && e.key !== 'PageUp' && e.key !== 'PageDown') return;
        if (modelOwner.snapshot.context.opts.disabled) return;
        e.preventDefault();
        if ((e.key === 'Home' || e.key === 'End') && e.repeat) return;
        modelOwner.send({ type: 'KEY', key: e.key, shift: e.shiftKey, direction: directionOf(root), originalEvent: e });
    });
    life.listen(root, 'keyup', () => {
        if (!keyActive) return;
        life.task(() => {
            keyActive = false;
        });
    });
    life.listen(root, 'mousedown', (event) => {
        if (entryOf(event.target)) event.preventDefault();
    });
    life.listen(root, 'click', (event) => {
        const e = event as MouseEvent;
        const entry = entryOf(e.target);
        if (!entry || entry.button.disabled) return;
        let reason: SelectReason;
        if (e.detail === 0) reason = keyActive ? 'keyboard' : 'virtual';
        else {
            const type = (e as PointerEvent).pointerType;
            reason = type === 'touch' ? 'touch' : type === 'pen' ? 'pen' : 'pointer';
        }
        modelOwner.send({ type: 'CLICK', date: entry.view.date, reason, originalEvent: e });
    });
    life.listen(root, 'focusin', (event) => {
        const entry = entryOf(event.target);
        if (!entry) return;
        focusDepth++;
        try {
            modelOwner.send({ type: 'FOCUSED', date: entry.view.date, originalEvent: event });
        } finally {
            focusDepth--;
        }
    });
    life.listen(root, 'focusout', (event) => {
        const e = event as FocusEvent;
        const target = e.target;
        if (!(target instanceof Node) || !parts.grids.some((grid) => grid.contains(target))) return;
        const related = e.relatedTarget;
        if (related instanceof Node) {
            if (!parts.grids.some((grid) => grid.contains(related))) modelOwner.send({ type: 'FOCUS_WITHIN', within: false });
            return;
        }
        // No new focus target: a click on blank space, a window blur, or the focused node being removed
        // by a render. Decide a task later, when a removed node is detached and an active cell is not.
        life.task(() => {
            if (!target.isConnected) return;
            const active = doc.activeElement;
            if (active && parts.grids.some((grid) => grid.contains(active))) return;
            modelOwner.send({ type: 'FOCUS_WITHIN', within: false });
        });
    });
    // A focus move to anything outside the grids drops a pending request for focus (contract 3.2).
    life.listen(
        doc,
        'focusin',
        (event) => {
            const target = event.target;
            if (target instanceof Node && parts.grids.some((grid) => grid.contains(target))) return;
            if (viewOwner.snapshot.context.intent !== null || modelOwner.snapshot.context.focusWithin)
                modelOwner.send({ type: 'FOCUS_WITHIN', within: false });
            viewOwner.send({ type: 'FOCUS_WITHIN', within: false });
        },
        true,
    );
    life.listen(root, 'change', (event) => {
        const target = event.target;
        if (target === parts.monthPicker || target === parts.yearPicker) {
            const select = target as HTMLSelectElement;
            modelOwner.send({ type: 'PICK', kind: target === parts.monthPicker ? 'month' : 'year', id: select.value, originalEvent: event });
        }
    });

    // --- start ----------------------------------------------------------------------------
    try {
        modelOwner.send({ type: 'INIT', options: first, env: seed.env, cal: seed.cal, today: seed.today });
    } catch (error: unknown) {
        closeAll();
        throw error;
    }

    const handle: CalendarHandle = {
        update(options) {
            if (closing) return;
            const next = normalise(options);
            if (next.valueControlled !== attachedValueMode || next.focusControlled !== attachedFocusMode)
                throw new Error('Calendar control mode cannot change during an attachment');
            if (next.selectionMode !== first.selectionMode) throw new Error('Calendar selection mode cannot change during an attachment');
            if (next.generateParts !== first.generateParts) throw new Error('Calendar generateParts cannot change during an attachment');
            discoverParts(root);
            const ctx = modelOwner.snapshot.context;
            const observed = observe(next, next.valueControlled ? next.value[0] : ctx.values[0], ctx.cal);
            const result = modelOwner.send({ type: 'UPDATE', options: next, env: observed.env, cal: observed.cal, today: observed.today });
            if (result.kind === 'rejected') throw new Error(`Calendar update rejected: ${result.reason}`);
        },
        refresh(argument) {
            const revision = flag(argument);
            if (closing) return;
            const ctx = modelOwner.snapshot.context;
            const observed = observe(ctx.opts, ctx.values[0], ctx.cal);
            modelOwner.send({ type: 'REFRESH', env: observed.env, cal: observed.cal, today: observed.today });
            if (revision !== undefined) viewOwner.send({ type: 'ACK', revision });
            else viewOwner.send({ type: 'REFRESH' });
        },
        view() {
            if (closing) return null;
            const ctx = modelOwner.snapshot.context;
            const v = viewOwner.snapshot.context;
            return { view: modelOf(ctx).view, revision: v.revision, reason: v.reason };
        },
        get value() {
            const ctx = modelOwner.snapshot.context;
            return ctx.opts.selectionMode === 'multiple' ? ctx.values : (ctx.values[0] ?? null);
        },
        get focusedValue() {
            return modelOwner.snapshot.context.focused;
        },
        focus() {
            if (closing) return;
            modelOwner.send({ type: 'FOCUS' });
        },
        setOverlay(overlay) {
            const checked = overlayOf(overlay);
            if (closing) return;
            if (!modelOwner.snapshot.context.opts.externalSelection) throw new Error('setOverlay requires the externalSelection option');
            modelOwner.send({ type: 'OVERLAY', overlay: checked });
        },
        moveFocus(iso, reason, originalEvent) {
            if (typeof iso !== 'string') throw new TypeError('moveFocus expects an ISO date string');
            parseIso(iso);
            if (closing) return;
            modelOwner.send({ type: 'MOVE_FOCUS', date: iso, reason, ...(originalEvent ? { originalEvent } : {}) });
        },
        destroy() {
            if (closing) return;
            closing = true;
            viewOwner.send({ type: 'DESTROY' });
            modelOwner.send({ type: 'DESTROY' });
        },
    };
    return handle;
}
