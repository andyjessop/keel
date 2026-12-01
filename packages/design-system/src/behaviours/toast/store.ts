/**
 * The toast queue behind `createToastStore`.
 *
 * Two kinds of flat owner cooperate here. The queue owner decides admission and
 * order: the newest toast is first, the first `maxVisibleToasts` entries are
 * visible and the rest wait. Each toast has its own item owner, which owns that
 * toast's remaining time and its pause reasons. Only a visible toast runs its
 * timer, so a queued toast cannot expire before it has been shown. Removing a
 * toast admits the next queued toast, and that toast starts its timer exactly
 * once.
 *
 * Source: React Aria's `ToastQueue` and `Timer` (react-stately/src/toast/
 * useToastState.ts at aadf9e27, lines 130-217). Keel differences are recorded in
 * the toast contract: a default cap of three, timers that start on admission
 * rather than on mount, reason-based pauses that also apply to later admissions,
 * a close notification for clear(), and a silent destroy.
 */
import { accept, accepted, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { createScope, type Scope } from '../../internal/scope';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';
/** Why a toast left the queue. `timeout` is its duration ending; `action` is its action completing. */
export type CloseReason = 'timeout' | 'dismiss' | 'action' | 'clear';
/** The kind of queue change a `wrapUpdate` call wraps. */
export type UpdateKind = 'add' | 'remove' | 'clear';

export interface ToastButton {
    readonly label: string;
    /** Runs when the action is activated. Its return value is ignored; a throw keeps the toast open and rethrows. */
    readonly run?: () => void;
}

export interface ToastMessage {
    /** The text announced and shown. */
    readonly message: string;
    /** Visual intent only. It is not an operation result and does not change `data-ui-result`. */
    readonly kind?: ToastKind;
    /** Announce assertively instead of politely. It does not change admission order. */
    readonly urgent?: boolean;
    /** Milliseconds visible before timing out. `Infinity` keeps it open. Omitted: 5000, or no timeout for errors and actions. */
    readonly duration?: number;
    readonly action?: ToastButton;
    /** Called exactly once when the toast leaves the queue, for whichever reason. Not called by `destroy()`. */
    readonly onClose?: (reason: CloseReason) => void;
}

/** A read-only view of a visible toast. */
export interface Toast {
    readonly id: string;
    readonly message: string;
    readonly kind?: ToastKind;
    readonly urgent: boolean;
    /** True when the toast does not time out: an explicit `Infinity`, an error, or one with an action. */
    readonly persistent: boolean;
    readonly action: ToastButton | null;
}

export interface ToastStoreOptions {
    /** Visible toasts at once. Positive integer or `Infinity`. Default 3. */
    readonly maxVisibleToasts?: number;
    /** Wraps each queue change's subscriber notification, for example in `document.startViewTransition`. */
    readonly wrapUpdate?: (update: () => void, kind: UpdateKind) => void;
    /** Document whose `visibilitychange` pauses every toast while hidden. Default: the global document when one exists. */
    readonly document?: Document;
}

export interface ToastStore {
    /** Add a toast. It is shown at once when there is room, otherwise queued. Returns its stable ID. */
    push: (message: ToastMessage) => string;
    /** Close a toast as a dismissal. Returns false when it is not in the queue. */
    dismiss: (id: string) => boolean;
    /** Run the toast's action, then close it with reason `action`. Returns false when there is no such action. */
    activate: (id: string) => boolean;
    /** Close every toast. Each one notifies its `onClose` once with reason `clear`. */
    clear: () => void;
    /** Add or remove one pause reason on one toast. Reasons are independent; the toast runs only when none remain. */
    pause: (id: string, reason: string, paused: boolean) => void;
    /** Add or remove a pause reason for every toast, including toasts admitted later. */
    pauseAll: (reason: string) => void;
    resumeAll: (reason: string) => void;
    /** Subscribe to queue changes. The listener is not called on subscription; read `getSnapshot()` for the current state. */
    subscribe: (listener: () => void) => () => void;
    /** The visible toasts, newest first. The same array is returned until the queue changes. */
    getSnapshot: () => readonly Toast[];
    /** How many toasts are waiting behind the visible ones. */
    queued: () => number;
    /** Stop every timer and subscription. Silent: no `onClose` runs. Idempotent. */
    destroy: () => void;
}

export const DEFAULT_MAX_VISIBLE_TOASTS = 3;
export const DEFAULT_TOAST_DURATION = 5000;

// ---------------------------------------------------------------- one toast

interface ToastRecord {
    readonly id: string;
    readonly message: string;
    readonly kind?: ToastKind;
    readonly urgent: boolean;
    readonly persistent: boolean;
    /** Total visible time in milliseconds; `Infinity` for a persistent toast. */
    readonly duration: number;
    readonly action: ToastButton | null;
    readonly onClose?: (reason: CloseReason) => void;
}

type ItemState = 'queued' | 'visible' | 'paused' | 'closed';

interface ItemContext {
    /** Milliseconds of visible time still owed. */
    readonly remaining: number;
    /** When the running timer started, from the caller's clock. Null when not running. */
    readonly startedAt: number | null;
    /** Increments on every timer start, so a stale expiry is recognised and ignored. */
    readonly generation: number;
    readonly reasons: readonly string[];
}

type ItemEvent =
    | { readonly type: 'ADMIT'; readonly now: number }
    | { readonly type: 'DEMOTE'; readonly now: number }
    | { readonly type: 'PAUSE'; readonly reason: string; readonly now: number }
    | { readonly type: 'RESUME'; readonly reason: string; readonly now: number }
    | { readonly type: 'EXPIRE'; readonly generation: number }
    | { readonly type: 'CLOSE'; readonly reason: CloseReason }
    | { readonly type: 'DESTROY' };

type ItemEffect =
    | { readonly type: 'start'; readonly generation: number; readonly milliseconds: number }
    | { readonly type: 'stop' }
    | { readonly type: 'close'; readonly reason: CloseReason }
    | { readonly type: 'expired' };

const itemMachine = defineMachine<ItemState, ItemContext, ItemEvent, ItemEffect>({
    id: 'toast-item',
    states: ['queued', 'visible', 'paused', 'closed'],
    any: {
        DESTROY: (s) => accept('closed', s.context, { type: 'stop' }),
    },
    on: {
        queued: {
            ADMIT: (s, e) => {
                if (s.context.reasons.length) return accept('paused', { ...s.context, startedAt: null });
                const generation = s.context.generation + 1;
                return accept(
                    'visible',
                    { ...s.context, startedAt: e.now, generation },
                    ...startEffects(generation, s.context.remaining),
                );
            },
            PAUSE: (s, e) => {
                if (s.context.reasons.includes(e.reason)) return ignore(s, 'reason already present');
                return accept('queued', { ...s.context, reasons: [...s.context.reasons, e.reason] });
            },
            RESUME: (s, e) => {
                if (!s.context.reasons.includes(e.reason)) return ignore(s, 'reason not present');
                return accept('queued', { ...s.context, reasons: s.context.reasons.filter((r) => r !== e.reason) });
            },
            CLOSE: (s, e) => accept('closed', s.context, { type: 'close', reason: e.reason }),
        },
        visible: {
            PAUSE: (s, e) => {
                const remaining = spent(s.context, e.now);
                return accept(
                    'paused',
                    { remaining, startedAt: null, generation: s.context.generation, reasons: [e.reason] },
                    { type: 'stop' },
                );
            },
            DEMOTE: (s, e) =>
                accept(
                    'queued',
                    { ...s.context, remaining: spent(s.context, e.now), startedAt: null },
                    { type: 'stop' },
                ),
            EXPIRE: (s, e) => {
                if (e.generation !== s.context.generation) return ignore(s, 'stale timer');
                return accept('closed', s.context, { type: 'close', reason: 'timeout' }, { type: 'expired' });
            },
            CLOSE: (s, e) => accept('closed', s.context, { type: 'stop' }, { type: 'close', reason: e.reason }),
            ADMIT: (s) => ignore(s, 'already visible'),
            RESUME: (s) => ignore(s, 'not paused'),
        },
        paused: {
            PAUSE: (s, e) => {
                if (s.context.reasons.includes(e.reason)) return ignore(s, 'reason already present');
                return accept('paused', { ...s.context, reasons: [...s.context.reasons, e.reason] });
            },
            RESUME: (s, e) => {
                if (!s.context.reasons.includes(e.reason)) return ignore(s, 'reason not present');
                const reasons = s.context.reasons.filter((r) => r !== e.reason);
                if (reasons.length) return accept('paused', { ...s.context, reasons });
                // Resume with what remains, never with the full duration again.
                const generation = s.context.generation + 1;
                return accept(
                    'visible',
                    { ...s.context, reasons, startedAt: e.now, generation },
                    ...startEffects(generation, s.context.remaining),
                );
            },
            DEMOTE: (s) => accept('queued', s.context),
            CLOSE: (s, e) => accept('closed', s.context, { type: 'close', reason: e.reason }),
            ADMIT: (s) => ignore(s, 'already admitted'),
        },
    },
});

function spent(context: ItemContext, now: number): number {
    if (context.startedAt === null || context.remaining === Infinity) return context.remaining;
    return Math.max(0, context.remaining - (now - context.startedAt));
}

function startEffects(generation: number, milliseconds: number): ItemEffect[] {
    return milliseconds === Infinity ? [] : [{ type: 'start', generation, milliseconds }];
}

// ---------------------------------------------------------------- the queue

type QueueState = 'open' | 'closed';

interface QueueContext {
    /** Every toast in the queue, newest first. The first `max` are visible. */
    readonly order: readonly string[];
    readonly records: ReadonlyMap<string, ToastRecord>;
    /** Pause reasons that apply to every toast, visible or queued. */
    readonly groups: readonly string[];
}

type QueueEvent =
    | { readonly type: 'PUSH'; readonly record: ToastRecord; readonly now: number }
    | { readonly type: 'REMOVE'; readonly id: string; readonly reason: CloseReason; readonly now: number }
    | { readonly type: 'CLEAR' }
    | { readonly type: 'GROUP'; readonly reason: string; readonly paused: boolean; readonly now: number }
    | { readonly type: 'DESTROY' };

type QueueEffect =
    | { readonly type: 'create'; readonly record: ToastRecord; readonly reasons: readonly string[] }
    | { readonly type: 'admit'; readonly id: string; readonly now: number }
    | { readonly type: 'demote'; readonly id: string; readonly now: number }
    | { readonly type: 'retire'; readonly id: string; readonly reason: CloseReason }
    | { readonly type: 'group'; readonly id: string; readonly reason: string; readonly paused: boolean; readonly now: number }
    | { readonly type: 'notify'; readonly kind: UpdateKind }
    | { readonly type: 'destroy' };

function queueMachine(max: number) {
    const visibleOf = (order: readonly string[]): string[] => order.slice(0, max);
    return defineMachine<QueueState, QueueContext, QueueEvent, QueueEffect>({
        id: 'toast-queue',
        states: ['open', 'closed'],
        on: {
            open: {
                PUSH: (s, e) => {
                    const before = visibleOf(s.context.order);
                    const order = [e.record.id, ...s.context.order];
                    const after = visibleOf(order);
                    const records = new Map(s.context.records).set(e.record.id, e.record);
                    const effects: QueueEffect[] = [{ type: 'create', record: e.record, reasons: s.context.groups }];
                    effects.push(...admissions(before, after, e.now));
                    effects.push({ type: 'notify', kind: 'add' });
                    return accept('open', { order, records, groups: s.context.groups }, ...effects);
                },
                REMOVE: (s, e) => {
                    if (!s.context.order.includes(e.id)) return ignore(s, 'not in the queue');
                    const before = visibleOf(s.context.order);
                    const order = s.context.order.filter((id) => id !== e.id);
                    const records = new Map(s.context.records);
                    records.delete(e.id);
                    const effects: QueueEffect[] = [{ type: 'retire', id: e.id, reason: e.reason }];
                    effects.push(...admissions(before, visibleOf(order), e.now));
                    effects.push({ type: 'notify', kind: 'remove' });
                    return accept('open', { order, records, groups: s.context.groups }, ...effects);
                },
                CLEAR: (s) => {
                    const effects: QueueEffect[] = s.context.order.map((id) => ({ type: 'retire', id, reason: 'clear' }));
                    effects.push({ type: 'notify', kind: 'clear' });
                    return accept('open', { order: [], records: new Map(), groups: s.context.groups }, ...effects);
                },
                GROUP: (s, e) => {
                    const has = s.context.groups.includes(e.reason);
                    if (e.paused === has) return ignore(s, 'group reason unchanged');
                    const groups = e.paused
                        ? [...s.context.groups, e.reason]
                        : s.context.groups.filter((reason) => reason !== e.reason);
                    const effects: QueueEffect[] = s.context.order.map((id) => ({
                        type: 'group',
                        id,
                        reason: e.reason,
                        paused: e.paused,
                        now: e.now,
                    }));
                    return accept('open', { ...s.context, groups }, ...effects);
                },
                DESTROY: (s) => accept('closed', { order: [], records: new Map(), groups: s.context.groups }, { type: 'destroy' }),
            },
        },
    });

    /** Admission and demotion for the difference between two visible lists. */
    function admissions(before: readonly string[], after: readonly string[], now: number): QueueEffect[] {
        const effects: QueueEffect[] = [];
        for (const id of before) if (!after.includes(id)) effects.push({ type: 'demote', id, now });
        for (const id of after) if (!before.includes(id)) effects.push({ type: 'admit', id, now });
        return effects;
    }
}

// ---------------------------------------------------------------- the store

function validateDuration(duration: number | undefined): number {
    if (duration === undefined) return Number.NaN;
    if (duration === Infinity) return Infinity;
    if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) return duration;
    throw new TypeError(`A toast duration must be a positive finite number or Infinity, not ${String(duration)}`);
}

function validateCap(max: number | undefined): number {
    if (max === undefined) return DEFAULT_MAX_VISIBLE_TOASTS;
    if (max === Infinity) return Infinity;
    if (Number.isInteger(max) && max >= 1) return max;
    throw new TypeError(`maxVisibleToasts must be a positive integer or Infinity, not ${String(max)}`);
}

function viewOf(record: ToastRecord): Toast {
    return {
        id: record.id,
        message: record.message,
        kind: record.kind,
        urgent: record.urgent,
        persistent: record.persistent,
        action: record.action,
    };
}

/** Create an explicit toast store. Nothing is global: each call is a separate queue with its own timers. */
export function createToastStore(options: ToastStoreOptions = {}): ToastStore {
    const max = validateCap(options.maxVisibleToasts);
    const doc: Document | undefined =
        options.document ?? (typeof document === 'undefined' ? undefined : document);
    const wrap = options.wrapUpdate ?? ((update: () => void) => update());
    const machine = queueMachine(max);
    const scope: Scope = createScope('toast-store', doc);
    const listeners = new Set<() => void>();
    const items = new Map<string, MachineOwner<ItemState, ItemContext, ItemEvent>>();
    const releases = new Map<string, () => void>();
    let sequence = 0;
    let destroyed = false;
    let snapshot: readonly Toast[] = [];

    function notify(kind: UpdateKind): void {
        wrap(() => {
            for (const listener of [...listeners]) listener();
        }, kind);
    }

    // The record is captured when the item is created: by the time an item closes, the queue has already removed it.
    function runItem(effect: ItemEffect, record: ToastRecord, self: MachineOwner<ItemState, ItemContext, ItemEvent>): void {
        const id = record.id;
        switch (effect.type) {
            case 'start': {
                releases.get(id)?.();
                const release = scope.timeout(() => {
                    releases.delete(id);
                    self.send({ type: 'EXPIRE', generation: effect.generation });
                }, effect.milliseconds);
                releases.set(id, release);
                return;
            }
            case 'stop':
                releases.get(id)?.();
                releases.delete(id);
                return;
            case 'close': {
                releases.get(id)?.();
                releases.delete(id);
                record.onClose?.(effect.reason);
                return;
            }
            case 'expired':
                // A timed-out toast leaves the queue the same way a dismissed one does.
                owner.send({ type: 'REMOVE', id, reason: 'timeout', now: Date.now() });
                return;
        }
    }

    const owner: MachineOwner<QueueState, QueueContext, QueueEvent> = createOwner(
        machine,
        { state: 'open', context: { order: [], records: new Map(), groups: [] } },
        {
            owner: 'toast-store',
            commit: (next, previous) => {
                if (next.context.order !== previous.context.order) {
                    snapshot = next.context.order
                        .slice(0, max)
                        .map((id) => next.context.records.get(id))
                        .filter((record): record is ToastRecord => record !== undefined)
                        .map((record) => viewOf(record));
                }
            },
            run: (effect) => {
                switch (effect.type) {
                    case 'create': {
                        const { record, reasons } = effect;
                        const remaining = record.duration;
                        const item = createOwner(
                            itemMachine,
                            { state: 'queued', context: { remaining, startedAt: null, generation: 0, reasons } },
                            {
                                owner: 'toast-item',
                                run: (itemEffect, self) => runItem(itemEffect, record, self),
                            },
                        );
                        items.set(record.id, item);
                        return;
                    }
                    case 'admit':
                        items.get(effect.id)?.send({ type: 'ADMIT', now: effect.now });
                        return;
                    case 'demote':
                        items.get(effect.id)?.send({ type: 'DEMOTE', now: effect.now });
                        return;
                    case 'retire': {
                        const item = items.get(effect.id);
                        item?.send({ type: 'CLOSE', reason: effect.reason });
                        item?.stop();
                        items.delete(effect.id);
                        return;
                    }
                    case 'group': {
                        const event: ItemEvent = effect.paused
                            ? { type: 'PAUSE', reason: effect.reason, now: effect.now }
                            : { type: 'RESUME', reason: effect.reason, now: effect.now };
                        items.get(effect.id)?.send(event);
                        return;
                    }
                    case 'notify':
                        notify(effect.kind);
                        return;
                    case 'destroy':
                        for (const [id, item] of items) {
                            item.send({ type: 'DESTROY' });
                            item.stop();
                            releases.get(id)?.();
                        }
                        items.clear();
                        releases.clear();
                        return;
                }
            },
        },
    );

    if (doc) {
        scope.listen(doc, 'visibilitychange', () => {
            owner.send({ type: 'GROUP', reason: 'hidden', paused: doc.hidden, now: Date.now() });
        });
        if (doc.hidden) owner.send({ type: 'GROUP', reason: 'hidden', paused: true, now: Date.now() });
    }

    function assertOpen(): void {
        if (destroyed) throw new Error('Toast store is destroyed');
    }

    return {
        push(message) {
            assertOpen();
            if (typeof message.message !== 'string') throw new TypeError('A toast needs a message string');
            const explicit = validateDuration(message.duration);
            const persistent =
                explicit === Infinity || (Number.isNaN(explicit) && (message.action !== undefined || message.kind === 'error'));
            const duration = persistent ? Infinity : Number.isNaN(explicit) ? DEFAULT_TOAST_DURATION : explicit;
            sequence += 1;
            const record: ToastRecord = {
                id: `toast-${sequence}`,
                message: message.message,
                kind: message.kind,
                urgent: message.urgent === true,
                persistent,
                duration,
                action: message.action ?? null,
                onClose: message.onClose,
            };
            owner.send({ type: 'PUSH', record, now: Date.now() });
            return record.id;
        },
        dismiss(id) {
            assertOpen();
            return accepted(owner.send({ type: 'REMOVE', id, reason: 'dismiss', now: Date.now() }));
        },
        activate(id) {
            assertOpen();
            const record = owner.snapshot.context.records.get(id);
            if (!record?.action || !owner.snapshot.context.order.includes(id)) return false;
            // Run first. If the action throws, the toast stays open and the error reaches the caller.
            record.action.run?.();
            return accepted(owner.send({ type: 'REMOVE', id, reason: 'action', now: Date.now() }));
        },
        clear() {
            assertOpen();
            owner.send({ type: 'CLEAR' });
        },
        pause(id, reason, paused) {
            if (destroyed) return;
            const item = items.get(id);
            const now = Date.now();
            item?.send(paused ? { type: 'PAUSE', reason, now } : { type: 'RESUME', reason, now });
        },
        pauseAll(reason) {
            assertOpen();
            owner.send({ type: 'GROUP', reason, paused: true, now: Date.now() });
        },
        resumeAll(reason) {
            assertOpen();
            owner.send({ type: 'GROUP', reason, paused: false, now: Date.now() });
        },
        subscribe(listener) {
            assertOpen();
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        getSnapshot: () => snapshot,
        queued: () => Math.max(0, owner.snapshot.context.order.length - snapshot.length),
        destroy() {
            if (destroyed) return;
            destroyed = true;
            owner.send({ type: 'DESTROY' });
            owner.stop();
            listeners.clear();
            scope.destroy();
            snapshot = [];
        },
    };
}
