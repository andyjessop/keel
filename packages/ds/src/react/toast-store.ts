export interface ToastMessage {
    message: string;
    kind?: 'info' | 'success' | 'warning' | 'error';
    urgent?: boolean;
    duration?: number;
    action?: { label: string; run: () => void };
}
export interface Toast extends ToastMessage {
    id: string;
}
export interface ToastStore {
    push: (message: ToastMessage) => string;
    dismiss: (id: string) => void;
    subscribe: (listener: () => void) => () => void;
    getSnapshot: () => readonly Toast[];
    pause: (id: string, reason: string, paused: boolean) => void;
    destroy: () => void;
}

/** Split a single sentence pair into Folio title + description when possible. */
export function toastCopy(message: string): { title: string; description?: string } {
    const match = /^(.*?[.!?])\s+(.+)$/.exec(message.trim());
    if (match?.[1] && match[2]) return { title: match[1], description: match[2] };
    return { title: message };
}

export interface ToastNotifications {
    messages: readonly Toast[];
    push: ToastStore['push'];
    dismiss: ToastStore['dismiss'];
    pause: ToastStore['pause'];
}

interface TimedToast {
    toast: Toast;
    pauses: readonly string[];
    remaining: number;
    /** A deadline exists only while a finite notification is visible and running. */
    deadline: number | null;
}

type ToastEvent =
    | { type: 'pushed'; toast: Toast }
    | { type: 'dismissed'; id: string }
    | { type: 'pauseChanged'; id: string; reason: string; paused: boolean }
    | { type: 'visibilityChanged'; hidden: boolean }
    | { type: 'elapsed' };

export type TimedToastEvent = ToastEvent & { now: number };
export interface ToastQueue {
    records: readonly TimedToast[];
    hidden: boolean;
}

export const emptyQueue: ToastQueue = { records: [], hidden: false };
const visibleLimit = 3;

export function visibleMessages(queue: ToastQueue): Toast[] {
    return queue.records.slice(0, visibleLimit).map((record) => record.toast);
}

/** Pure transitions shared by React-owned queues and the synchronous external store. */
export function toastQueue(queue: ToastQueue, event: TimedToastEvent): ToastQueue {
    let records = queue.records;
    let hidden = queue.hidden;
    switch (event.type) {
        case 'pushed': {
            const toast = event.toast;
            const remaining = toast.duration ?? (toast.action || toast.kind === 'error' ? Infinity : 5_000);
            records = [{ toast, remaining, pauses: [], deadline: null }, ...records];
            break;
        }
        case 'dismissed':
            records = records.filter((record) => record.toast.id !== event.id);
            break;
        case 'pauseChanged':
            records = records.map((record) => {
                if (record.toast.id !== event.id || record.pauses.includes(event.reason) === event.paused)
                    return record;
                const pauses = event.paused
                    ? [...record.pauses, event.reason]
                    : record.pauses.filter((reason) => reason !== event.reason);
                return { ...record, pauses };
            });
            break;
        case 'visibilityChanged':
            hidden = event.hidden;
            break;
        case 'elapsed':
            records = records.filter(({ deadline }) => deadline === null || deadline > event.now);
            break;
    }
    const next = records.map((record, index) => {
        // A queue eviction unmounts the row. Its pointer and focus cannot remain inside it.
        const pauses =
            index >= visibleLimit
                ? record.pauses.filter((reason) => reason !== 'hover' && reason !== 'focus' && !reason.startsWith('viewport:'))
                : record.pauses;
        const running = index < visibleLimit && !hidden && !pauses.length && Number.isFinite(record.remaining);
        if (running && record.deadline === null)
            return { ...record, pauses, deadline: event.now + Math.max(0, record.remaining) };
        if (!running && record.deadline !== null)
            return { ...record, pauses, deadline: null, remaining: Math.max(0, record.deadline - event.now) };
        return pauses.length === record.pauses.length ? record : { ...record, pauses };
    });
    if (
        hidden === queue.hidden &&
        next.length === queue.records.length &&
        next.every((record, i) => record === queue.records[i])
    )
        return queue;
    return { records: next, hidden };
}

/** Return a disposer. Both adapters have at most one timer regardless of queue length. */
export function scheduleExpiry(queue: ToastQueue, expire: () => void): () => void {
    const next = Math.min(...queue.records.slice(0, visibleLimit).map((record) => record.deadline ?? Infinity));
    if (!Number.isFinite(next)) return () => {};
    let timer: ReturnType<typeof setTimeout>;
    function wait(): void {
        const delay = Math.min(2_147_483_647, Math.max(0, next - Date.now()));
        timer = setTimeout(() => {
            if (Date.now() >= next) expire();
            else wait();
        }, delay);
    }
    wait();
    return () => clearTimeout(timer);
}

export function createToastStore(
    ownerDocument: Document | undefined = typeof document === 'undefined' ? undefined : document,
): ToastStore {
    let queue = { ...emptyQueue, hidden: ownerDocument?.hidden ?? false };
    let messages = visibleMessages(queue);
    let cancelTimer = () => {};
    let sequence = 0;
    let destroyed = false;
    const listeners = new Set<() => void>();

    function send(event: ToastEvent): void {
        if (destroyed) return;
        queue = toastQueue(queue, { ...event, now: Date.now() });
        cancelTimer();
        cancelTimer = scheduleExpiry(queue, () => send({ type: 'elapsed' }));
        const visible = visibleMessages(queue);
        if (visible.length === messages.length && visible.every((message, index) => messages[index] === message))
            return;
        messages = visible;
        for (const listener of listeners) listener();
    }
    const onVisibilityChange = () => send({ type: 'visibilityChanged', hidden: ownerDocument?.hidden ?? false });
    ownerDocument?.addEventListener('visibilitychange', onVisibilityChange);
    return {
        push(message) {
            if (destroyed) throw new Error('Toast store is destroyed');
            const id = 'toast-' + ++sequence;
            send({ type: 'pushed', toast: { ...message, id } });
            return id;
        },
        dismiss: (id) => send({ type: 'dismissed', id }),
        pause: (id, reason, paused) => send({ type: 'pauseChanged', id, reason, paused }),
        getSnapshot: () => messages,
        subscribe(listener) {
            if (destroyed) throw new Error('Toast store is destroyed');
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            cancelTimer();
            queue = emptyQueue;
            messages = [];
            ownerDocument?.removeEventListener('visibilitychange', onVisibilityChange);
            const subscribers = [...listeners];
            listeners.clear();
            for (const listener of subscribers) listener();
        },
    };
}
