/**
 * Modal dialog controller (contract `modal`, revision 1).
 *
 * One native modal `<dialog>` is the whole surface: the platform owns modality,
 * the top layer, inertness and actual visibility. This controller owns the
 * request protocol, dismissal policy (Escape, backdrop press, close parts),
 * initial focus and conditional restoration, the optional trigger relationship,
 * naming fallbacks, modality side effects (outside hiding, scroll prevention,
 * the modal registry) and the optional presence lifecycle.
 *
 * Three flat owners: V `visibility` (the transition authority), P `presence`
 * (entering and exiting phases) and G `press` (the backdrop gesture). No second
 * focus trap and no simulated modality: `showModal()` and `close()` are used and
 * their results are observed, never mirrored in a competing flag.
 *
 * This module is importable without a DOM and never imports an element.
 */
import {
    type Controller,
    generateId,
    lifetime,
    owned,
    optionalPart,
    type Visibility,
} from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, reject, type Snapshot, type Step } from '../../internal/machine';
import { currentModality, type Modality, observeModality } from '../../internal/modality';
import { hideOutside, isTopmostModal as isTopmost, preventScroll, registerModal, restoreFocus, tabbables } from '../../internal/overlay';
import { waitForAnimations } from '../../internal/presence';
import { recordLateCallback } from '../../internal/resources';
import type { Scope } from '../../internal/scope';
import { type Activity, projectActivity, projectExtension, projectTokens, type Result } from '../../internal/state';

export type { Visibility } from '../../internal/controller';

/** The reasons this family produces. A subset of the registry-wide union in `overlay.ts`. */
export const OPEN_REASONS = ['trigger', 'command', 'escape', 'outside-press', 'close-button', 'native'] as const;
export type OpenReason = (typeof OPEN_REASONS)[number];

export interface DialogOpenRequest {
    value: boolean;
    reason: OpenReason;
    originalEvent?: Event;
}

export interface RestoreFocusDetails {
    modality: Modality | null;
    defaultTarget: HTMLElement | null;
}

export interface DialogOptions {
    /** Open once at each attachment when uncontrolled. Ignored when `open` is defined. */
    defaultOpen?: boolean;
    /** Controlled open intent. Defined at first attachment selects controlled mode for the attachment. */
    open?: boolean;
    /** Notification of actual visibility. */
    onOpenChange?: (open: boolean) => void;
    /** Cancelable request. Returning `false` cancels it (uncontrolled only). */
    onOpenRequest?: (request: DialogOpenRequest) => boolean | void;
    /** Synchronous: the platform's `cancel` event. `preventDefault()` vetoes it where it is cancelable. */
    onCancel?: (event: Event) => void;
    /** Close when a press starts and ends on the backdrop. Default false (source `isDismissable`). */
    backdropDismiss?: boolean;
    /** Escape does not dismiss. Default false (source `isKeyboardDismissDisabled`). */
    keyboardDismissDisabled?: boolean;
    shouldCloseOnInteractOutside?: (element: Element) => boolean;
    initialFocus?: HTMLElement | (() => HTMLElement | null);
    restoreFocus?: boolean | HTMLElement | ((details: RestoreFocusDetails) => HTMLElement | boolean | null);
    /** Explicit restoration target when opening is not started by a trigger press or `show(invoker)`. */
    invoker?: HTMLElement | null;
    /** The DialogTrigger: a press opens or closes; `aria-expanded` and `aria-controls` are written. */
    trigger?: HTMLElement | null;
    onEnter?: (element: HTMLElement) => void | Promise<void>;
    onExit?: (element: HTMLElement) => void | Promise<void>;
    /** Upper bound on any entry or exit wait, in milliseconds. 0 disables waiting. Default 3000. */
    presenceTimeout?: number;
    activity?: Activity;
    result?: Result;
}

export interface DialogHandle extends Controller<DialogOptions>, Visibility {
    /** True when the dialog is open and modal. */
    readonly open: boolean;
}

/** True iff `dialog` is the innermost open modal registered in its document. */
export function isTopmostModal(dialog: HTMLElement): boolean {
    return isTopmost(dialog);
}

const DEFAULT_PRESENCE_TIMEOUT = 3000;
const FIELD = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
const ACTIVITIES: readonly string[] = ['idle', 'loading', 'working'];
const RESULTS: readonly string[] = ['none', 'success', 'error', 'cancelled'];

function fail(option: string, expected: string): never {
    throw new TypeError(`dialog option ${option} must be ${expected}`);
}
function isElement(value: unknown): value is HTMLElement {
    return typeof value === 'object' && value !== null && (value as Node).nodeType === 1;
}

function validateOptions(options: DialogOptions): void {
    const o = options as Record<string, unknown>;
    for (const key of ['defaultOpen', 'open', 'backdropDismiss', 'keyboardDismissDisabled']) {
        if (o[key] !== undefined && typeof o[key] !== 'boolean') fail(key, 'a boolean');
    }
    for (const key of ['onOpenChange', 'onOpenRequest', 'onCancel', 'shouldCloseOnInteractOutside', 'onEnter', 'onExit']) {
        if (o[key] !== undefined && typeof o[key] !== 'function') fail(key, 'a function');
    }
    if (o.initialFocus !== undefined && typeof o.initialFocus !== 'function' && !isElement(o.initialFocus)) {
        fail('initialFocus', 'an element or a function');
    }
    if (o.restoreFocus !== undefined && typeof o.restoreFocus !== 'boolean' && typeof o.restoreFocus !== 'function' && !isElement(o.restoreFocus)) {
        fail('restoreFocus', 'a boolean, an element or a function');
    }
    for (const key of ['invoker', 'trigger']) {
        if (o[key] !== undefined && o[key] !== null && !isElement(o[key])) fail(key, 'an element or null');
    }
    const timeout = o.presenceTimeout;
    if (timeout !== undefined && (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout < 0)) {
        fail('presenceTimeout', 'a finite number of milliseconds, 0 or more');
    }
    if (o.activity !== undefined && !ACTIVITIES.includes(o.activity as string)) fail('activity', 'idle, loading or working');
    if (o.result !== undefined && !RESULTS.includes(o.result as string)) fail('result', 'none, success, error or cancelled');
}

function sampleOpen(dialog: HTMLDialogElement): boolean {
    if (!dialog.open) return false;
    try {
        return dialog.matches(':modal');
    } catch {
        return true;
    }
}

// ---------------------------------------------------------------------------
// Machine V: visibility
// ---------------------------------------------------------------------------

type State = 'closed' | 'opening' | 'open' | 'closing' | 'destroyed';
type Reason = OpenReason;
interface Pending {
    value: boolean;
    reason: Reason;
}
interface Context {
    options: DialogOptions;
    controlled: boolean;
    intent: boolean | undefined;
    pending: Pending | null;
    generation: number;
    entered: boolean;
}
type VEvent =
    | { type: 'UPDATE'; options: DialogOptions }
    | { type: 'ATTACH'; adopt: boolean }
    | { type: 'REFRESH' }
    | { type: 'SHOW'; reason: 'command' | 'default-open'; invoker?: HTMLElement }
    | { type: 'HIDE'; reason: 'command' }
    | { type: 'PRESS'; event: Event; invoker: HTMLElement | null }
    | { type: 'ESCAPE'; generation: number; event: KeyboardEvent }
    | { type: 'OUTSIDE'; generation: number; target: EventTarget | null; event: Event }
    | { type: 'OUTSIDE_OK'; generation: number; event: Event }
    | { type: 'CLOSE_PART'; event: Event }
    | { type: 'CANCEL'; event: Event }
    | { type: 'ASK_NATIVE'; event: Event }
    | { type: 'BEFORE_CLOSE' }
    | { type: 'OBSERVED'; open: boolean; source: 'sample' | 'mutation' | 'close' | 'adopt' }
    | { type: 'COMMIT'; value: boolean; reason: Reason | 'intent' | 'default-open'; invoker?: HTMLElement }
    | { type: 'ENTERED'; generation: number }
    | { type: 'NOTIFY'; generation: number }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'request'; value: boolean; reason: Reason; event?: Event; commit: boolean; invoker?: HTMLElement; refuse?: Event }
    | { type: 'self'; event: VEvent }
    | { type: 'nativeShow'; invoker?: HTMLElement }
    | { type: 'nativeHide' }
    | { type: 'closeDescendants' }
    | { type: 'startModality' }
    | { type: 'stopModality' }
    | { type: 'startDismissal'; generation: number }
    | { type: 'stopDismissal' }
    | { type: 'enter'; generation: number }
    | { type: 'exit'; generation: number }
    | { type: 'queueNotify'; generation: number }
    | { type: 'focusEnter' }
    | { type: 'snapshotFocus' }
    | { type: 'focusRestore' }
    | { type: 'notify'; open: boolean }
    | { type: 'consume'; event: Event }
    | { type: 'callCancel'; event: Event; controlled: boolean }
    | { type: 'checkOutside'; generation: number; target: EventTarget | null; event: Event }
    | { type: 'sampleNow' }
    | { type: 'presenceSkip' }
    | { type: 'release' };

type Snap = Snapshot<State, Context>;
type VStep = Step<State, Context, Effect>;

function commitOpen(s: Snap, invoker?: HTMLElement): VStep {
    return accept('opening', { ...s.context, pending: null }, { type: 'nativeShow', invoker });
}
function commitClose(s: Snap): VStep {
    return accept('closing', { ...s.context, pending: null }, { type: 'snapshotFocus' }, { type: 'closeDescendants' }, { type: 'nativeHide' });
}
function commitValue(s: Snap, value: boolean, invoker?: HTMLElement): VStep {
    if (value) return s.state === 'closed' ? commitOpen(s, invoker) : ignore(s, 'already open');
    return s.state === 'open' ? commitClose(s) : ignore(s, 'already closed');
}

/** The single request routine (contract 6.1). */
function ask(s: Snap, value: boolean, reason: Reason, event?: Event, invoker?: HTMLElement | null): VStep {
    const visible = s.state === 'open';
    if (value === visible) return ignore(s, value ? 'already open' : 'already closed');
    const c = s.context;
    const consume: Effect[] = reason === 'escape' && event && c.controlled ? [{ type: 'consume', event }] : [];
    if (c.controlled && c.intent !== value) {
        return accept(s.state, { ...c, pending: { value, reason } }, { type: 'request', value, reason, event, commit: false, invoker: invoker ?? undefined }, ...consume);
    }
    if (c.controlled) {
        const step = commitValue(s, value, invoker ?? undefined);
        return consume.length ? { ...step, effects: [...consume, ...step.effects] } : step;
    }
    return accept(s.state, c, {
        type: 'request',
        value,
        reason,
        event,
        commit: reason !== 'escape',
        invoker: invoker ?? undefined,
        refuse: reason === 'escape' ? event : undefined,
    });
}

function openedStep(s: Snap, adopt: boolean): VStep {
    const generation = s.context.generation + 1;
    const effects: Effect[] = [{ type: 'startModality' }, { type: 'startDismissal', generation }];
    if (!adopt) effects.push({ type: 'enter', generation });
    effects.push({ type: 'queueNotify', generation });
    return accept('open', { ...s.context, generation, pending: null, entered: adopt }, ...effects);
}
function closedStep(s: Snap): VStep {
    return accept(
        'closed',
        { ...s.context, pending: null },
        { type: 'stopDismissal' },
        { type: 'closeDescendants' },
        { type: 'stopModality' },
        { type: 'focusRestore' },
        { type: 'exit', generation: s.context.generation },
        { type: 'notify', open: false },
    );
}

function applyOptions(s: Snap, options: DialogOptions): VStep {
    const c = s.context;
    if ((options.open !== undefined) !== c.controlled) return reject(s, 'control mode cannot change during an attachment');
    const effects: Effect[] = [];
    let intent = c.intent;
    if (c.controlled && options.open !== c.intent) {
        intent = options.open;
        if (s.state === 'closed' && options.open) effects.push({ type: 'self', event: { type: 'COMMIT', value: true, reason: 'intent' } });
        if (s.state === 'open' && !options.open) effects.push({ type: 'self', event: { type: 'COMMIT', value: false, reason: 'intent' } });
    }
    if (options.presenceTimeout === 0 && c.options.presenceTimeout !== 0) effects.push({ type: 'presenceSkip' });
    return accept(s.state, { ...c, options, intent, pending: null }, ...effects);
}

const machine = defineMachine<State, Context, VEvent, Effect>({
    id: 'dialog-visibility',
    states: ['closed', 'opening', 'open', 'closing', 'destroyed'],
    any: {
        UPDATE: (s, e) => applyOptions(s, e.options),
        DESTROY: (s) => accept('destroyed', { ...s.context, pending: null }, { type: 'release' }),
    },
    on: {
        closed: {
            ATTACH: (s, e) => {
                if (e.adopt) return accept('closed', s.context, { type: 'self', event: { type: 'OBSERVED', open: true, source: 'adopt' } });
                const c = s.context;
                if (c.controlled) return c.intent ? commitOpen(s) : accept('closed', c);
                return c.options.defaultOpen ? commitOpen(s) : accept('closed', c);
            },
            SHOW: (s, e) => {
                if (e.reason === 'command' && s.context.controlled) return ask(s, true, 'command', undefined, e.invoker);
                return commitOpen(s, e.invoker);
            },
            HIDE: (s) => ignore(s, 'already closed'),
            COMMIT: (s, e) => (e.value ? commitOpen(s, e.invoker) : ignore(s, 'already closed')),
            PRESS: (s, e) => ask(s, true, 'trigger', e.event, e.invoker),
            OBSERVED: (s, e) => (e.open ? openedStep(s, e.source === 'adopt') : ignore(s, 'unchanged')),
            REFRESH: (s) => accept('closed', s.context, { type: 'sampleNow' }),
        },
        opening: {
            OBSERVED: (s, e) => (e.open ? openedStep(s, false) : accept('closed', { ...s.context, pending: null })),
        },
        open: {
            ENTERED: (s, e) =>
                e.generation === s.context.generation && !s.context.entered
                    ? accept('open', { ...s.context, entered: true }, { type: 'focusEnter' })
                    : ignore(s, 'stale or duplicate'),
            NOTIFY: (s, e) => (e.generation === s.context.generation ? accept('open', s.context, { type: 'notify', open: true }) : ignore(s, 'stale generation')),
            SHOW: (s) => ignore(s, 'already open'),
            COMMIT: (s, e) => (e.value ? ignore(s, 'already open') : commitClose(s)),
            HIDE: (s) => (s.context.controlled ? ask(s, false, 'command') : commitClose(s)),
            PRESS: (s, e) => ask(s, false, 'trigger', e.event),
            ESCAPE: (s, e) => {
                if (e.generation !== s.context.generation) return ignore(s, 'stale generation');
                if (s.context.options.keyboardDismissDisabled) return accept('open', s.context, { type: 'consume', event: e.event });
                return ask(s, false, 'escape', e.event);
            },
            OUTSIDE: (s, e) => {
                if (e.generation !== s.context.generation) return ignore(s, 'stale generation');
                if (!s.context.options.backdropDismiss) return ignore(s, 'not dismissible by this press');
                return accept('open', s.context, { type: 'checkOutside', generation: e.generation, target: e.target, event: e.event });
            },
            OUTSIDE_OK: (s, e) => (e.generation === s.context.generation ? ask(s, false, 'outside-press', e.event) : ignore(s, 'stale generation')),
            CLOSE_PART: (s, e) => ask(s, false, 'close-button', e.event),
            CANCEL: (s, e) => accept('open', s.context, { type: 'callCancel', event: e.event, controlled: s.context.controlled }),
            ASK_NATIVE: (s, e) => ask(s, false, 'native', e.event),
            BEFORE_CLOSE: (s) => accept('open', s.context, { type: 'snapshotFocus' }),
            OBSERVED: (s, e) => (e.open ? ignore(s, 'unchanged; coalesced observation') : closedStep(s)),
            REFRESH: (s) => accept('open', s.context, { type: 'sampleNow' }),
        },
        closing: {
            OBSERVED: (s, e) => (e.open ? accept('open', s.context) : closedStep(s)),
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

// ---------------------------------------------------------------------------
// Machine P: presence
// ---------------------------------------------------------------------------

type PhaseState = 'idle' | 'entering' | 'exiting';
type Phase = 'enter' | 'exit';
interface PContext {
    op: number;
    generation: number;
    phase: Phase;
}
type PEvent =
    | { type: 'ENTER'; generation: number }
    | { type: 'EXIT'; generation: number }
    | { type: 'WAIT'; op: number }
    | { type: 'NONE'; op: number }
    | { type: 'DONE'; op: number }
    | { type: 'TIMEOUT'; op: number }
    | { type: 'SKIP' }
    | { type: 'DESTROY' };
type PEffect =
    | { type: 'cancel' }
    | { type: 'project'; phase: 'entering' | 'exiting' | null }
    | { type: 'probe'; phase: Phase; op: number }
    | { type: 'start'; op: number }
    | { type: 'finish'; phase: Phase; generation: number };
type PSnap = Snapshot<PhaseState, PContext>;

const beginPhase = (s: PSnap, phase: Phase, generation: number): Step<PhaseState, PContext, PEffect> => {
    const op = s.context.op + 1;
    return accept('idle', { op, generation, phase }, { type: 'cancel' }, { type: 'project', phase: null }, { type: 'probe', phase, op });
};
const settle = (s: PSnap, e: { op: number }): Step<PhaseState, PContext, PEffect> =>
    e.op === s.context.op
        ? accept('idle', s.context, { type: 'cancel' }, { type: 'project', phase: null }, { type: 'finish', phase: s.context.phase, generation: s.context.generation })
        : ignore(s, 'stale operation');

const presenceMachine = defineMachine<PhaseState, PContext, PEvent, PEffect>({
    id: 'dialog-presence',
    states: ['idle', 'entering', 'exiting'],
    any: {
        ENTER: (s, e) => beginPhase(s, 'enter', e.generation),
        EXIT: (s, e) => beginPhase(s, 'exit', e.generation),
        SKIP: (s) =>
            s.state === 'idle'
                ? ignore(s, 'nothing to skip')
                : accept('idle', { ...s.context, op: s.context.op + 1 }, { type: 'cancel' }, { type: 'project', phase: null }, { type: 'finish', phase: s.context.phase, generation: s.context.generation }),
        DESTROY: (s) => accept('idle', { ...s.context, op: s.context.op + 1 }, { type: 'cancel' }, { type: 'project', phase: null }),
    },
    on: {
        idle: {
            WAIT: (s, e) =>
                e.op === s.context.op
                    ? accept(s.context.phase === 'enter' ? 'entering' : 'exiting', s.context, { type: 'project', phase: s.context.phase === 'enter' ? 'entering' : 'exiting' }, { type: 'start', op: e.op })
                    : ignore(s, 'stale operation'),
            NONE: (s, e) => (e.op === s.context.op ? accept('idle', s.context, { type: 'finish', phase: s.context.phase, generation: s.context.generation }) : ignore(s, 'stale operation')),
            DONE: (s) => ignore(s, 'nothing to complete'),
            TIMEOUT: (s) => ignore(s, 'nothing to complete'),
        },
        entering: {
            WAIT: (s) => ignore(s, 'stale operation'),
            NONE: (s) => ignore(s, 'stale operation'),
            DONE: settle,
            TIMEOUT: settle,
        },
        exiting: {
            WAIT: (s) => ignore(s, 'stale operation'),
            NONE: (s) => ignore(s, 'stale operation'),
            DONE: settle,
            TIMEOUT: settle,
        },
    },
});

// ---------------------------------------------------------------------------
// Machine G: backdrop press
// ---------------------------------------------------------------------------

type GState = 'idle' | 'armed';
interface GContext {
    pointerId: number | null;
}
type GEvent =
    | { type: 'DOWN'; pointerId: number; outside: boolean; primary: boolean }
    | { type: 'UP'; pointerId: number; outside: boolean; target: EventTarget | null; event: Event }
    | { type: 'CANCEL'; pointerId: number }
    | { type: 'RESET' }
    | { type: 'DESTROY' };
type GEffect = { type: 'report'; target: EventTarget | null; event: Event };

const pressMachine = defineMachine<GState, GContext, GEvent, GEffect>({
    id: 'dialog-press',
    states: ['idle', 'armed'],
    any: {
        RESET: (s) => accept('idle', { pointerId: null }),
        DESTROY: (s) => accept('idle', { pointerId: null }),
    },
    on: {
        idle: {
            DOWN: (s, e) => (e.outside && e.primary ? accept('armed', { pointerId: e.pointerId }) : ignore(s, 'press starts inside or is not primary')),
            UP: (s) => ignore(s, 'no press in progress'),
            CANCEL: (s) => ignore(s, 'no press in progress'),
        },
        armed: {
            UP: (s, e) => {
                if (e.pointerId !== s.context.pointerId) return ignore(s, 'other pointer');
                return e.outside ? accept('idle', { pointerId: null }, { type: 'report', target: e.target, event: e.event }) : accept('idle', { pointerId: null });
            },
            CANCEL: (s, e) => (e.pointerId === s.context.pointerId ? accept('idle', { pointerId: null }) : ignore(s, 'other pointer')),
            DOWN: (s, e) => (e.outside && e.primary ? accept('armed', { pointerId: e.pointerId }) : accept('idle', { pointerId: null })),
        },
    },
});

// ---------------------------------------------------------------------------
// Attachment
// ---------------------------------------------------------------------------

export function attachDialog(root: HTMLElement, initial: DialogOptions = {}): DialogHandle {
    const life = lifetime(root, 'dialog');
    let modalDialog: HTMLDialogElement;
    try {
        if (root.localName !== 'dialog') throw new Error('Dialog root must be a native dialog');
        modalDialog = root as HTMLDialogElement;
        if (modalDialog.open && !sampleOpen(modalDialog)) throw new Error('Dialog must not be open non-modally');
        validateOptions(initial);
        optionalPart(root, 'title');
        optionalPart(root, 'description');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const dialog = modalDialog;
    const doc = dialog.ownerDocument;
    const win = doc.defaultView as Window;

    // Closure state (DOM references and per-open resources); written only by effects.
    let trigger: HTMLElement | null = null;
    let releaseTrigger: () => void = () => undefined;
    let previousFocus: HTMLElement | null = null;
    let explicitInvoker: HTMLElement | null = null;
    let snapshot: { taken: boolean; inside: boolean } = { taken: false, inside: false };
    let modalityScope: Scope | null = null;
    let dismissScope: Scope | null = null;
    let waitScope: Scope | null = null;
    let hook: PromiseLike<unknown> | null = null;
    let wroteLabelledby: string | null = null;
    let wroteDescribedby: string | null = null;
    const modality = observeModality(life, doc);
    void modality;

    const current = (): DialogOptions => owner.snapshot.context.options;

    // ----- parts -----
    const titlePart = (): HTMLElement | null => owned(dialog, '[data-ui-part="title"]')[0] ?? null;
    const descriptionPart = (): HTMLElement | null => owned(dialog, '[data-ui-part="description"]')[0] ?? null;
    const closeParts = (): HTMLElement[] => owned(dialog, '[data-ui-part="close"]');
    const region = (name: 'content' | 'footer'): HTMLElement | null =>
        owned(dialog, `[data-ui-part="${name}"]`)[0] ?? owned(dialog, `.ui-dialog-${name}`)[0] ?? null;

    function ensureId(el: HTMLElement): string {
        if (!el.id) life.attr(el, 'id', generateId(doc, 'dialog'));
        return el.id;
    }

    // ----- projection (commit) -----
    function bindTrigger(next: HTMLElement | null): void {
        if (next === trigger) return;
        releaseTrigger();
        releaseTrigger = () => undefined;
        if (trigger) life.restoreAttrs(trigger, ['aria-expanded', 'aria-controls']);
        trigger = next;
        if (next) {
            releaseTrigger = life.listen(next, 'click', (event) => {
                if (event.defaultPrevented) return;
                owner.send({ type: 'PRESS', event, invoker: next });
            });
        }
    }

    function reconcileNaming(): void {
        const hostLabelled = dialog.getAttribute('aria-labelledby');
        const hostNamed =
            (dialog.getAttribute('aria-label') ?? '') !== '' || (hostLabelled !== null && hostLabelled !== wroteLabelledby);
        if (hostNamed) {
            if (wroteLabelledby !== null && hostLabelled === wroteLabelledby) life.restoreAttrs(dialog, ['aria-labelledby']);
            wroteLabelledby = null;
        } else {
            const source = titlePart() ?? trigger;
            const desired = source ? ensureId(source) : null;
            if (desired !== null) life.attr(dialog, 'aria-labelledby', desired);
            else if (wroteLabelledby !== null) life.restoreAttrs(dialog, ['aria-labelledby']);
            wroteLabelledby = desired;
        }
        const hostDescribed = dialog.getAttribute('aria-describedby');
        const description = descriptionPart();
        const hostOwnsDescription = hostDescribed !== null && hostDescribed !== wroteDescribedby;
        if (dialog.getAttribute('role') === 'alertdialog' && description && !hostOwnsDescription) {
            const id = ensureId(description);
            life.attr(dialog, 'aria-describedby', id);
            wroteDescribedby = id;
        } else {
            if (wroteDescribedby !== null && hostDescribed === wroteDescribedby) life.restoreAttrs(dialog, ['aria-describedby']);
            wroteDescribedby = null;
        }
    }

    function project(next: Snap): void {
        const c = next.context;
        bindTrigger(c.options.trigger ?? null);
        const visible = next.state === 'open' || next.state === 'closing';
        projectTokens(life, dialog, [visible && 'open']);
        projectActivity(life, dialog, c.options.activity ?? 'idle', c.options.result ?? 'none');
        if (trigger) {
            life.attr(trigger, 'aria-expanded', visible ? 'true' : 'false');
            life.attr(trigger, 'aria-controls', ensureId(dialog));
        }
        reconcileNaming();
    }

    // ----- focus -----
    function takeSnapshot(): void {
        const active = doc.activeElement;
        snapshot = { taken: true, inside: !!active && dialog.contains(active) };
    }

    function focusIn(el: HTMLElement | null | undefined): boolean {
        if (!el?.isConnected || el === dialog || !dialog.contains(el)) return false;
        // Not preventScroll: the platform's own focusing step may already have scrolled a long dialog to
        // its choice, so the target is scrolled into view (contract difference, reported).
        el.focus();
        return doc.activeElement === el;
    }

    function focusEntry(): void {
        const wanted = current().initialFocus;
        const explicit = typeof wanted === 'function' ? wanted() : (wanted ?? null);
        if (focusIn(explicit)) return;
        const active = doc.activeElement;
        if (active instanceof HTMLElement && active !== dialog && dialog.contains(active) && active.hasAttribute('autofocus')) return;
        const notClose = (el: HTMLElement): boolean => !el.closest('[data-ui-part="close"]');
        const content = region('content');
        if (content) {
            const found = tabbables(content).filter(notClose);
            const field = found.find((el) => el.matches(FIELD));
            if (focusIn(field) || focusIn(found[0])) return;
        }
        const footer = region('footer');
        if (footer) focusIn(tabbables(footer).filter(notClose)[0]);
    }

    function restoreFocusAtClose(): void {
        const options = current();
        const priorOpen = previousFocus?.isConnected && previousFocus !== doc.body && !dialog.contains(previousFocus) ? previousFocus : null;
        const defaultTarget = explicitInvoker ?? options.invoker ?? priorOpen ?? trigger ?? null;
        const wasInside = snapshot.taken ? snapshot.inside : true;
        const alsoOwned = snapshot.taken && !snapshot.inside ? null : previousFocus;
        const setting = options.restoreFocus;
        let target: HTMLElement | null = defaultTarget;
        let restore = true;
        if (typeof setting === 'function') {
            const result = setting({ modality: currentModality(doc), defaultTarget });
            if (result === true) target = defaultTarget;
            else if (result === false || result === null) restore = false;
            else target = result;
        } else if (setting === false) {
            restore = false;
        } else if (isElement(setting)) {
            target = setting;
        }
        if (restore) {
            restoreFocus(target, dialog, alsoOwned);
        } else {
            const active = doc.activeElement;
            if (wasInside && active instanceof HTMLElement && active !== doc.body && active === previousFocus) active.blur();
        }
        previousFocus = null;
        explicitInvoker = null;
        snapshot = { taken: false, inside: false };
    }

    // ----- escape ownership filter (contract 5.4) -----
    function escapeOwned(event: KeyboardEvent): boolean {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return false;
        if (!isTopmost(dialog)) return false;
        const target = event.target instanceof Element ? event.target : null;
        const nearest = target?.closest('dialog[open]') ?? null;
        if (nearest && nearest !== dialog) return false;
        return !dialog.querySelector('dialog[open], :popover-open');
    }

    function outside(event: PointerEvent): boolean {
        if (event.target !== dialog) return false;
        const r = dialog.getBoundingClientRect();
        return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    }

    // ----- presence -----
    function finiteAnimations(): Animation[] {
        const all = typeof dialog.getAnimations === 'function' ? dialog.getAnimations({ subtree: true }) : [];
        return all.filter((a) => a.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY);
    }

    const presence: MachineOwner<PhaseState, PContext, PEvent> = createOwner(
        presenceMachine,
        { state: 'idle', context: { op: 0, generation: 0, phase: 'enter' } },
        {
            owner: 'dialog-presence',
            run(effect, self) {
                switch (effect.type) {
                    case 'cancel':
                        waitScope?.destroy();
                        waitScope = null;
                        hook = null;
                        return;
                    case 'project':
                        projectExtension(life, dialog, 'data-ui-transition', effect.phase);
                        return;
                    case 'probe': {
                        const fn = effect.phase === 'enter' ? current().onEnter : current().onExit;
                        let result: unknown;
                        try {
                            result = fn?.(dialog);
                        } catch {
                            result = undefined;
                        }
                        const thenable = typeof (result as PromiseLike<unknown> | undefined)?.then === 'function';
                        const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
                        const timeout = current().presenceTimeout ?? DEFAULT_PRESENCE_TIMEOUT;
                        if (timeout === 0 || reduced || (!thenable && finiteAnimations().length === 0)) {
                            self.send({ type: 'NONE', op: effect.op });
                            return;
                        }
                        hook = thenable ? (result as PromiseLike<unknown>) : null;
                        self.send({ type: 'WAIT', op: effect.op });
                        return;
                    }
                    case 'start': {
                        const scope = life.child('presence');
                        waitScope = scope;
                        const op = effect.op;
                        let pending = 0;
                        const one = (): void => {
                            pending -= 1;
                            if (pending <= 0 && scope.alive) self.send({ type: 'DONE', op });
                        };
                        if (finiteAnimations().length) {
                            pending += 1;
                            waitForAnimations(scope, dialog, one);
                        }
                        if (hook) {
                            pending += 1;
                            const operation = scope.operation();
                            const settled = (): void => {
                                if (!operation.active) {
                                    recordLateCallback();
                                    return;
                                }
                                operation.settle();
                                one();
                            };
                            Promise.resolve(hook).then(settled, settled);
                        }
                        const timeout = current().presenceTimeout ?? DEFAULT_PRESENCE_TIMEOUT;
                        scope.timeout(() => {
                            if (scope.alive) self.send({ type: 'TIMEOUT', op });
                        }, timeout);
                        return;
                    }
                    case 'finish':
                        if (effect.phase === 'enter') owner.send({ type: 'ENTERED', generation: effect.generation });
                        return;
                }
            },
        },
    );

    // ----- press -----
    const press: MachineOwner<GState, GContext, GEvent> = createOwner(
        pressMachine,
        { state: 'idle', context: { pointerId: null } },
        {
            owner: 'dialog-press',
            run(effect) {
                if (effect.type === 'report') {
                    owner.send({ type: 'OUTSIDE', generation: owner.snapshot.context.generation, target: effect.target, event: effect.event });
                }
            },
        },
    );

    // ----- visibility owner -----
    const controlled = initial.open !== undefined;
    const owner: MachineOwner<State, Context, VEvent> = createOwner(
        machine,
        { state: 'closed', context: { options: initial, controlled, intent: initial.open, pending: null, generation: 0, entered: false } },
        {
            owner: 'dialog',
            commit(next) {
                if (next.state === 'destroyed') return;
                project(next);
            },
            run(effect, self) {
                switch (effect.type) {
                    case 'self':
                        self.send(effect.event);
                        return;
                    case 'request': {
                        const detail: DialogOpenRequest = { value: effect.value, reason: effect.reason };
                        if (effect.event) detail.originalEvent = effect.event;
                        const proceed = current().onOpenRequest?.(detail) !== false;
                        if (!self.alive) return;
                        if (proceed && effect.commit) self.send({ type: 'COMMIT', value: effect.value, reason: effect.reason, invoker: effect.invoker });
                        if (!proceed && effect.refuse) effect.refuse.preventDefault();
                        return;
                    }
                    case 'consume':
                        effect.event.preventDefault();
                        return;
                    case 'nativeShow': {
                        const active = doc.activeElement;
                        previousFocus = active instanceof HTMLElement && active !== doc.body ? active : null;
                        explicitInvoker = effect.invoker ?? null;
                        try {
                            dialog.showModal();
                        } catch {
                            // InvalidStateError: open non-modally, or not connected. The sample reports it.
                        }
                        self.send({ type: 'OBSERVED', open: sampleOpen(dialog), source: 'sample' });
                        return;
                    }
                    case 'nativeHide':
                        dialog.close();
                        self.send({ type: 'OBSERVED', open: sampleOpen(dialog), source: 'sample' });
                        return;
                    case 'closeDescendants':
                        for (const child of Array.from(dialog.querySelectorAll<HTMLDialogElement>('dialog[open]')).reverse()) child.close();
                        return;
                    case 'startModality': {
                        const scope = life.child('modality');
                        modalityScope = scope;
                        registerModal(scope, dialog);
                        hideOutside(scope, [dialog]);
                        preventScroll(scope, doc);
                        return;
                    }
                    case 'stopModality':
                        modalityScope?.destroy();
                        modalityScope = null;
                        return;
                    case 'startDismissal': {
                        const { generation } = effect;
                        dismissScope?.destroy();
                        const scope = life.child('dismiss');
                        dismissScope = scope;
                        press.send({ type: 'RESET' });
                        scope.listen(doc, 'keydown', (event) => {
                            const key = event as KeyboardEvent;
                            if (escapeOwned(key)) self.send({ type: 'ESCAPE', generation, event: key });
                        });
                        scope.listen(dialog, 'pointerdown', (event) => {
                            const e = event as PointerEvent;
                            press.send({ type: 'DOWN', pointerId: e.pointerId, outside: outside(e), primary: e.button === 0 });
                        });
                        scope.listen(dialog, 'pointerup', (event) => {
                            const e = event as PointerEvent;
                            press.send({ type: 'UP', pointerId: e.pointerId, outside: outside(e), target: e.target, event: e });
                        });
                        scope.listen(dialog, 'pointercancel', (event) => {
                            press.send({ type: 'CANCEL', pointerId: (event as PointerEvent).pointerId });
                        });
                        return;
                    }
                    case 'stopDismissal':
                        dismissScope?.destroy();
                        dismissScope = null;
                        press.send({ type: 'RESET' });
                        return;
                    case 'enter':
                        presence.send({ type: 'ENTER', generation: effect.generation });
                        return;
                    case 'exit':
                        presence.send({ type: 'EXIT', generation: effect.generation });
                        return;
                    case 'queueNotify':
                        self.send({ type: 'NOTIFY', generation: effect.generation });
                        return;
                    case 'focusEnter':
                        focusEntry();
                        return;
                    case 'snapshotFocus':
                        takeSnapshot();
                        return;
                    case 'focusRestore':
                        restoreFocusAtClose();
                        return;
                    case 'notify':
                        current().onOpenChange?.(effect.open);
                        return;
                    case 'callCancel': {
                        const { event } = effect;
                        current().onCancel?.(event);
                        if (effect.controlled && event.cancelable && !event.defaultPrevented) {
                            event.preventDefault();
                            self.send({ type: 'ASK_NATIVE', event });
                        }
                        return;
                    }
                    case 'checkOutside': {
                        const predicate = current().shouldCloseOnInteractOutside;
                        const target = effect.target instanceof Element ? effect.target : dialog;
                        if (predicate?.(target) !== false) self.send({ type: 'OUTSIDE_OK', generation: effect.generation, event: effect.event });
                        return;
                    }
                    case 'sampleNow':
                        self.send({ type: 'OBSERVED', open: sampleOpen(dialog), source: 'sample' });
                        return;
                    case 'presenceSkip':
                        presence.send({ type: 'SKIP' });
                        return;
                    case 'release':
                        dismissScope?.destroy();
                        presence.send({ type: 'DESTROY' });
                        presence.stop();
                        press.stop();
                        modalityScope?.destroy();
                        self.stop();
                        life.destroy();
                        return;
                }
            },
        },
    );

    // Platform observations. These listeners live for the attachment.
    life.listen(dialog, 'cancel', (event) => {
        owner.send({ type: 'CANCEL', event });
    });
    life.listen(dialog, 'close', () => {
        owner.send({ type: 'OBSERVED', open: sampleOpen(dialog), source: 'close' });
    });
    life.listen(dialog, 'beforetoggle', (event) => {
        if ((event as { newState?: string }).newState === 'closed') owner.send({ type: 'BEFORE_CLOSE' });
    });
    life.listen(dialog, 'click', (event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-ui-part="close"]') : null;
        if (target && closeParts().includes(target)) owner.send({ type: 'CLOSE_PART', event });
    });
    const mutations = new MutationObserver(() => {
        owner.send({ type: 'OBSERVED', open: sampleOpen(dialog), source: 'mutation' });
    });
    mutations.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    life.observe(mutations);
    // Last: runs after the listeners above are released, so the close is silent.
    life.cleanup.push(() => {
        for (const child of Array.from(dialog.querySelectorAll<HTMLDialogElement>('dialog[open]')).reverse()) child.close();
        if (dialog.open) dialog.close();
    });

    try {
        owner.send({ type: 'ATTACH', adopt: sampleOpen(dialog) });
    } catch (error: unknown) {
        owner.send({ type: 'DESTROY' });
        throw error;
    }

    return {
        get open() {
            return owner.alive && sampleOpen(dialog);
        },
        show(invoker) {
            if (owner.alive) owner.send({ type: 'SHOW', reason: 'command', invoker });
        },
        hide() {
            if (owner.alive) owner.send({ type: 'HIDE', reason: 'command' });
        },
        update(options) {
            if (!owner.alive) return;
            validateOptions(options);
            owner.send({ type: 'UPDATE', options });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
