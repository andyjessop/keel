/**
 * Range calendar: one `{start, end}` range chosen on the calendar's grids.
 *
 * The calendar attachment (`../calendar`) does everything shared (parts, the
 * view protocol, focus, paging, pickers, announcements) and projects the
 * selection the range owner hands it as an overlay (calendar contract
 * revision 3). This module adds two flat machines (see `machine.ts`): `range`
 * owns the committed range, the anchor and the selection session; `pointer`
 * owns one pointer gesture. This module has no top-level reference to
 * `window`, `document` or `HTMLElement` and imports no element.
 */
import { type LifetimeControls, lifetime } from '../../internal/controller';
import { type Calendar, type CalendarDate, type CalendarIdentifier, parseDate, toCalendar, toCalendarDate } from '../../internal/date';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import {
    alignCenter,
    attachCalendar,
    type CalendarCellView,
    type CalendarHandle,
    type CalendarOptions,
    type CalendarView,
    createCalendar,
    type FocusChange,
} from '../calendar';
import {
    initialPointerContext,
    type PointerCtx,
    type PointerEffect,
    type PointerEvent_,
    type PointerKind,
    type PointerState,
    pointerMachine,
    type RangeCtx,
    type RangeEffect,
    type RangeEvent,
    type RangeState,
    rangeMachine,
    type ReleaseKind,
    requestValueOf,
    type Seen,
} from './machine';
import { advanceTarget, buildOverlay, committed, highlighted, isoRange, type Ordered } from './model';
import { type Normalised, normaliseRange } from './options';
import type { RangeCalendarHandle, RangeCalendarOptions, RangeValue, RangeValueChange, RangeValueRequest } from './types';

export type {
    CommitBehavior,
    RangeCalendarHandle,
    RangeCalendarOptions,
    RangeInput,
    RangeReason,
    RangeValue,
    RangeValueChange,
    RangeValueRequest,
} from './types';
export { normaliseRange } from './options';

const reportedCallbacks = new WeakSet<object>();
const TOUCH_DELAY = 200;
/** The nearest instance root: an element or attachment that owns its own parts. The Button attachments on previous and next are ours (they carry a part marker). */
const INSTANCE = 'ui-calendar, ui-range-calendar, [data-ui-root]:not([data-ui-part])';

const kindOf = (type: string): PointerKind => (type === 'touch' ? 'touch' : type === 'pen' ? 'pen' : 'mouse');
const cellMaps = new WeakMap<CalendarView, Map<string, CalendarCellView>>();
function cellMap(view: CalendarView): Map<string, CalendarCellView> {
    let found = cellMaps.get(view);
    if (!found) {
        found = new Map();
        for (const grid of view.grids) for (const week of grid.weeks) for (const cell of week.cells) if (cell) found.set(cell.key, cell);
        cellMaps.set(view, found);
    }
    return found;
}

function identifierFor(locale: string): CalendarIdentifier {
    try {
        return new Intl.DateTimeFormat(locale).resolvedOptions().calendar as CalendarIdentifier;
    } catch {
        return 'gregory';
    }
}

export function attachRangeCalendar(root: HTMLElement, initial: RangeCalendarOptions = {}): RangeCalendarHandle {
    const first = normaliseRange(initial);
    const doc = root.ownerDocument;
    let current: Normalised = first;
    let closing = false;
    const attachedValueMode = first.range.valueControlled;
    const attachedFocusMode = first.range.focusControlled;

    const report = (fn: object) => (error: unknown): void => {
        if (reportedCallbacks.has(fn)) return;
        reportedCallbacks.add(fn);
        const view = doc.defaultView;
        if (view) view.reportError(error);
        else throw error;
    };
    const reporter = (): ((error: unknown) => void) | undefined => {
        const fn = current.range.isDateUnavailable;
        return fn ? report(fn) : undefined;
    };

    // --- the calendar attachment -----------------------------------------------------
    const locale0 = first.range.locale ?? localeOf(root);
    let calendarCache: Calendar | undefined;
    const calendarFor = (identifier: string): Calendar => {
        if (calendarCache?.identifier === identifier) return calendarCache;
        const make = current.range.createCalendar ?? createCalendar;
        calendarCache = make(identifier as CalendarIdentifier);
        return calendarCache;
    };
    const startValue = (n: Normalised, value: RangeValue | null): RangeValue | null =>
        n.range.valueControlled ? n.range.value : value;

    const calendarOptionsFor = (n: Normalised, value: RangeValue | null, overlay: CalendarOptions['overlay']): CalendarOptions => {
        const o: Record<string, unknown> = { ...n.shared, overlay, onFocusChange: onFocusChange, onFocusRequest, onViewChange };
        const range = startValue(n, value);
        if (range && !n.range.selectionAlignment) {
            const cal = calendarFor(identifierFor(n.range.locale ?? locale0));
            const start = alignCenter(toCalendar(toCalendarDate(range.start), cal), n.range.duration, n.range.locale ?? locale0, n.range.min, n.range.max, n.range.firstDayOfWeek);
            const end = start.add(n.range.duration).subtract({ days: 1 });
            o['selectionAlignment'] = range.end.compare(end) > 0 ? 'start' : 'center';
        }
        if (range && o['timeZone'] === undefined && 'timeZone' in range.start) o['timeZone'] = (range.start as { timeZone: string }).timeZone;
        if (!n.range.focusControlled && (o['defaultFocusedValue'] === undefined || o['defaultFocusedValue'] === null) && range) o['defaultFocusedValue'] = range.start;
        return o as CalendarOptions;
    };

    const onFocusRequest = (request: Parameters<NonNullable<CalendarOptions['onFocusRequest']>>[0]): boolean | undefined =>
        current.range.onFocusRequest?.(request);
    const onViewChange = (change: Parameters<NonNullable<CalendarOptions['onViewChange']>>[0]): void => {
        current.range.onViewChange?.(change);
    };
    const onFocusChange = (change: FocusChange): void => {
        if (closing || !rangeOwner) return;
        rangeOwner.send({ type: 'PREVIEW_END', focused: change.value, visibleStart: parseDate(change.visibleStart) });
    };

    let rangeOwner!: MachineOwner<RangeState, RangeCtx, RangeEvent>;
    let pointerOwner!: MachineOwner<PointerState, PointerCtx, PointerEvent_>;

    const cal0 = calendarFor(identifierFor(locale0));
    const value0 = first.range.valueControlled ? first.range.value : first.range.defaultValue;
    const today0 = (value0 ? toCalendar(toCalendarDate(value0.start), cal0) : toCalendar(parseDate('2000-01-01'), cal0)) as CalendarDate;
    const core0: RangeCtx = {
        opts: first.range,
        cal: cal0,
        value: value0,
        anchor: null,
        focused: today0,
        visibleStart: today0,
        session: 0,
        gesture: null,
        boundary: false,
        epoch: 0,
    };
    const calendar: CalendarHandle = attachCalendar(
        root,
        calendarOptionsFor(first, value0, buildOverlay(core0, reporter())),
    );
    let life: LifetimeControls;
    try {
        life = lifetime(root, 'range-calendar');
    } catch (error: unknown) {
        calendar.destroy();
        throw error;
    }

    // --- observations handed to the machines as event data ----------------------------
    const seen = (): Seen => {
        const v = calendar.view();
        if (!v) return { cal: calendarCache ?? cal0, focused: calendar.focusedValue, visibleStart: calendar.focusedValue };
        return { cal: calendarFor(v.view.calendar), focused: calendar.focusedValue, visibleStart: parseDate(v.view.visibleStart) };
    };

    const cellOf = (target: EventTarget | null): { button: HTMLButtonElement; date: string; selectable: boolean } | null => {
        if (!(target instanceof Element)) return null;
        const button = target.closest('[data-ui-part="date"]');
        if (!(button instanceof HTMLButtonElement)) return null;
        if (button.closest(INSTANCE) !== root) return null;
        const key = button.closest('[data-ui-part="cell"]')?.getAttribute('data-ui-key');
        const view = calendar.view()?.view;
        const cell = key && view ? cellMap(view).get(key) : undefined;
        if (!cell) return null;
        return { button, date: cell.date, selectable: !cell.disabled && !cell.unavailable && !button.disabled && button.getAttribute('aria-disabled') !== 'true' };
    };
    const nested = (target: Element): boolean => target.closest(INSTANCE) !== root;

    // --- effects ---------------------------------------------------------------------
    let cancelTimer: () => void = () => undefined;
    const runRange = (effect: RangeEffect, owner: MachineOwner<RangeState, RangeCtx, RangeEvent>): void => {
        const ctx = owner.snapshot.context;
        switch (effect.type) {
            case 'pushOptions':
                calendar.update(calendarOptionsFor(current, ctx.value, buildOverlay(ctx, reporter())));
                return;
            case 'publishOverlay':
                if (!closing) calendar.setOverlay(buildOverlay(ctx, reporter()));
                return;
            case 'requestValue': {
                if (closing) return;
                const value = requestValueOf(ctx, effect.range as Ordered | null);
                const detail: RangeValueRequest = {
                    value,
                    iso: isoRange(value),
                    reason: effect.reason,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                };
                const ok = ctx.opts.onValueRequest ? ctx.opts.onValueRequest(detail) !== false : true;
                if (ok && !ctx.opts.valueControlled && !closing) owner.send({ type: 'COMMIT_VALUE', range: value, reason: effect.reason, epoch: effect.epoch });
                return;
            }
            case 'notifyChange': {
                if (closing) return;
                const change: RangeValueChange = { value: effect.range, iso: isoRange(effect.range), reason: effect.reason };
                ctx.opts.onValueChange?.(change);
                return;
            }
            case 'follow':
                owner.send({ type: 'FOLLOW', date: effect.date, reason: effect.reason, ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}) });
                return;
            case 'moveFocus':
                if (!closing) calendar.moveFocus(effect.date, effect.reason, effect.originalEvent);
                return;
            case 'advance': {
                if (closing) return;
                const target = advanceTarget(ctx, effect.date, reporter());
                if (target) calendar.moveFocus(target.toString(), 'keyboard', effect.originalEvent);
                return;
            }
            case 'tellPointer':
                pointerOwner.send({ type: 'SESSION', state: effect.state, gesture: effect.gesture, session: effect.session });
                return;
            case 'release':
                closeAll();
                return;
        }
    };
    const runPointer = (effect: PointerEffect, owner: MachineOwner<PointerState, PointerCtx, PointerEvent_>): void => {
        switch (effect.type) {
            case 'startTimer': {
                cancelTimer();
                const generation = effect.generation;
                cancelTimer = life.timeout(() => {
                    owner.send({ type: 'TIMER', generation });
                }, TOUCH_DELAY);
                return;
            }
            case 'clearTimer':
                cancelTimer();
                cancelTimer = () => undefined;
                return;
            case 'toRange':
                if (!closing) rangeOwner.send(effect.event);
                return;
            case 'highlight':
                if (!closing) calendar.moveFocus(effect.date, effect.reason, effect.originalEvent);
                return;
            case 'release':
                cancelTimer();
                return;
        }
    };

    // --- document listeners: held while a gesture or a session exists ------------------
    let outside: Scope | null = null;
    let virtualDown = false;
    let pressedButton = false;
    const syncOutside = (): void => {
        const need =
            !closing &&
            (rangeOwner.snapshot.state === 'choosingEnd' || (pointerOwner.snapshot.state !== 'idle' && pointerOwner.snapshot.state !== 'detached'));
        if (need && !outside) {
            const scope = life.child('range-document');
            outside = scope;
            scope.listen(doc, 'pointerup', onPointerUp, true);
            scope.listen(doc, 'pointercancel', onPointerCancel, true);
            scope.listen(doc, 'touchmove', onTouchMove, { passive: false, capture: true });
        } else if (!need && outside) {
            const scope = outside;
            outside = null;
            scope.destroy();
        }
    };
    const onPointerUp = (event: Event): void => {
        const e = event as PointerEvent;
        pressedButton = false;
        if (virtualDown) {
            virtualDown = false;
            return;
        }
        const target = e.target instanceof Element ? e.target : null;
        const found = cellOf(target);
        let kind: ReleaseKind;
        if (found) kind = found.selectable ? 'cell' : 'inside-button';
        else if (target && root.contains(target) && !nested(target)) kind = target.closest('button, [role="button"]') ? 'inside-button' : 'inside';
        else kind = 'outside';
        if ((kind === 'inside' || kind === 'outside') && !root.contains(doc.activeElement)) return;
        pointerOwner.send({
            type: 'UP',
            date: found ? found.date : null,
            kind,
            pointerType: kindOf(e.pointerType),
            pointerId: e.pointerId,
            session: rangeOwner.snapshot.context.session,
            originalEvent: e,
        });
    };
    const onPointerCancel = (event: Event): void => {
        pointerOwner.send({ type: 'CANCEL', pointerId: (event as PointerEvent).pointerId });
    };
    const onTouchMove = (event: Event): void => {
        const ctx = pointerOwner.snapshot;
        if (ctx.state === 'dragging' && ctx.context.pointerType === 'touch' && event.cancelable) event.preventDefault();
    };

    function closeAll(): void {
        if (closing) return;
        closing = true;
        cancelTimer();
        outside?.destroy();
        outside = null;
        pointerOwner.stop();
        rangeOwner.stop();
        life.destroy();
        calendar.destroy();
    }

    // --- owners ----------------------------------------------------------------------
    rangeOwner = createOwner(rangeMachine, { state: 'starting', context: core0 }, { owner: 'range-calendar', run: runRange, commit: () => syncOutside() });
    pointerOwner = createOwner(pointerMachine, { state: 'idle', context: initialPointerContext }, { owner: 'range-calendar', run: runPointer, commit: () => syncOutside() });
    life.defer(() => {
        cancelTimer();
    });

    // --- delegated listeners ----------------------------------------------------------
    let keyActive = false;
    let keyModified = false;
    life.listen(root, 'pointerdown', (event) => {
        const e = event as PointerEvent;
        const target = e.target instanceof Element ? e.target : null;
        virtualDown = e.width === 0 && e.height === 0;
        pressedButton = Boolean(target && !nested(target) && target.closest('button'));
        if (target && 'hasPointerCapture' in target && (target as HTMLElement).hasPointerCapture(e.pointerId))
            (target as HTMLElement).releasePointerCapture(e.pointerId);
        const found = cellOf(target);
        if (!found) return;
        const ctx = rangeOwner.snapshot.context;
        pointerOwner.send({
            type: 'DOWN',
            date: found.date,
            selectable: found.selectable,
            pointerType: kindOf(e.pointerType),
            pointerId: e.pointerId,
            primary: e.isPrimary,
            button: e.button,
            virtual: virtualDown,
            choosing: rangeOwner.snapshot.state === 'choosingEnd',
            readOnly: ctx.opts.readOnly || ctx.opts.disabled,
            originalEvent: e,
        });
    });
    life.listen(root, 'pointerover', (event) => {
        const e = event as PointerEvent;
        const found = cellOf(e.target);
        if (!found || (e.relatedTarget instanceof Node && found.button.contains(e.relatedTarget))) return;
        pointerOwner.send({
            type: 'ENTER',
            date: found.date,
            selectable: found.selectable,
            pointerType: kindOf(e.pointerType),
            choosing: rangeOwner.snapshot.state === 'choosingEnd',
            originalEvent: e,
        });
    });
    life.listen(root, 'pointerout', (event) => {
        const e = event as PointerEvent;
        const found = cellOf(e.target);
        if (!found || (e.relatedTarget instanceof Node && found.button.contains(e.relatedTarget))) return;
        pointerOwner.send({ type: 'LEAVE', date: found.date });
    });
    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        const target = e.target instanceof Element ? e.target : null;
        if (!target || nested(target)) return;
        if ((e.key === 'Enter' || e.key === ' ') && cellOf(target)) {
            keyActive = true;
            // Engines differ on whether the synthesised click carries the modifiers, so remember them here.
            keyModified = e.ctrlKey || e.metaKey || e.altKey;
        }
        if (e.key === 'Escape' && !e.defaultPrevented && target.closest('[data-ui-part="grid"]') && rangeOwner.snapshot.state === 'choosingEnd')
            rangeOwner.send({ type: 'CANCEL', reason: 'escape' });
    });
    life.listen(root, 'keyup', () => {
        if (!keyActive) return;
        life.task(() => {
            keyActive = false;
            keyModified = false;
        });
    });
    life.listen(root, 'click', (event) => {
        const e = event as MouseEvent;
        if (e.detail > 0 || e.ctrlKey || e.metaKey || e.altKey) return; // a pointer click already acted; modified keys do not select
        if (keyActive && keyModified) return;
        const found = cellOf(e.target);
        if (!found?.selectable) return;
        rangeOwner.send({ type: 'ACTIVATE', date: found.date, reason: keyActive ? 'keyboard' : 'virtual', originalEvent: e });
    });
    life.listen(root, 'focusout', (event) => {
        const e = event as FocusEvent;
        if (rangeOwner.snapshot.state !== 'choosingEnd') return;
        if (e.relatedTarget instanceof Node && root.contains(e.relatedTarget)) return;
        const target = e.target;
        const session = rangeOwner.snapshot.context.session;
        life.task(() => {
            if (rangeOwner.snapshot.state !== 'choosingEnd') return;
            if (!(target instanceof Node) || !target.isConnected) return; // a render removed it; the calendar recovers focus
            if (root.contains(doc.activeElement)) return;
            if (pressedButton) return; // a press on a button inside (WebKit does not focus it)
            rangeOwner.send({ type: 'BLUR', session });
        });
    });
    life.listen(root, 'contextmenu', (event) => {
        const snapshot = pointerOwner.snapshot;
        if ((snapshot.state === 'armed' || snapshot.state === 'dragging') && snapshot.context.pointerType !== 'mouse') event.preventDefault();
    });

    // --- start -----------------------------------------------------------------------
    try {
        rangeOwner.send({ type: 'INIT', options: first.range, ...seen() });
        calendar.setOverlay(buildOverlay(rangeOwner.snapshot.context, reporter()));
    } catch (error: unknown) {
        closeAll();
        throw error;
    }

    const handle: RangeCalendarHandle = {
        update(options) {
            if (closing) return;
            const next = normaliseRange(options);
            if (next.range.valueControlled !== attachedValueMode || next.range.focusControlled !== attachedFocusMode)
                throw new Error('Range calendar control mode cannot change during an attachment');
            current = next;
            const result = rangeOwner.send({ type: 'UPDATE', options: next.range, ...seen() });
            if (result.kind === 'rejected') throw new Error(`Range calendar update rejected: ${result.reason}`);
            rangeOwner.send({ type: 'REFRESH', ...seen() });
        },
        refresh(argument) {
            if (closing) return;
            calendar.refresh(argument);
            rangeOwner.send({ type: 'REFRESH', ...seen() });
        },
        view() {
            return closing ? null : calendar.view();
        },
        get value() {
            return rangeOwner.snapshot.context.value;
        },
        get focusedValue() {
            return calendar.focusedValue;
        },
        get anchorValue() {
            return rangeOwner.snapshot.context.anchor;
        },
        get highlightedRange() {
            const range = highlighted(rangeOwner.snapshot.context);
            return range ? { start: range.start, end: range.end } : null;
        },
        focus() {
            if (!closing) calendar.focus();
        },
        destroy() {
            if (closing) return;
            rangeOwner.send({ type: 'DESTROY' });
        },
    };
    return handle;
}

export { committed };
