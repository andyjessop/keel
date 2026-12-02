/**
 * Read-only resource accounting shared by every controller in a document realm.
 *
 * Every listener, timer, animation frame, observer, pointer capture, subscription,
 * in-flight operation, machine owner and attachment acquired through the shared
 * runtime is counted here, and released through the same handle. Tests read
 * `resourceSnapshot()` after removing a fixture and expect the detached baseline.
 *
 * The ledger lives on `globalThis` under a registered symbol so that two bundled
 * copies of this module in one realm still report one set of counts.
 */
export type ResourceKind =
    | 'attachments'
    | 'machines'
    | 'listeners'
    | 'timers'
    | 'frames'
    | 'observers'
    | 'captures'
    | 'subscriptions'
    | 'operations'
    | 'services';

export const RESOURCE_KINDS: readonly ResourceKind[] = [
    'attachments',
    'machines',
    'listeners',
    'timers',
    'frames',
    'observers',
    'captures',
    'subscriptions',
    'operations',
    'services',
];

interface Ledger {
    totals: Map<ResourceKind, number>;
    detail: Map<string, number>;
    lateCommits: number;
    errors: string[];
}

const LEDGER_KEY = Symbol.for('keel.ui.resources.v1');

function ledger(): Ledger {
    const host = globalThis as unknown as Record<symbol, Ledger | undefined>;
    let found = host[LEDGER_KEY];
    if (!found) {
        found = { totals: new Map(), detail: new Map(), lateCommits: 0, errors: [] };
        host[LEDGER_KEY] = found;
    }
    return found;
}

function adjust(kind: ResourceKind, owner: string, delta: number): void {
    const book = ledger();
    book.totals.set(kind, (book.totals.get(kind) ?? 0) + delta);
    const key = `${owner}:${kind}`;
    const next = (book.detail.get(key) ?? 0) + delta;
    if (next === 0) book.detail.delete(key);
    else book.detail.set(key, next);
}

/**
 * Count one acquisition. The returned release function is idempotent, so a
 * resource can never be released twice or drive a count below its baseline.
 */
export function acquire(kind: ResourceKind, owner: string): () => void {
    adjust(kind, owner, 1);
    let held = true;
    return () => {
        if (!held) return;
        held = false;
        adjust(kind, owner, -1);
    };
}

/**
 * A callback arrived after its generation or phase lost authority and was
 * discarded. Counting these lets tests prove that stale work was rejected
 * rather than silently never scheduled.
 */
export function recordLateCallback(): void {
    ledger().lateCommits += 1;
}

export interface ResourceSnapshot {
    totals: Record<ResourceKind, number>;
    /** Non-zero counts keyed by `<owner>:<kind>`, for diagnosing a leak. */
    detail: Record<string, number>;
    /** Stale callbacks that were discarded since the page loaded. Monotonic. */
    lateCallbacks: number;
}

/** Reads the counts. Never disposes of or resets anything. */
export function resourceSnapshot(): ResourceSnapshot {
    const book = ledger();
    const totals = {} as Record<ResourceKind, number>;
    for (const kind of RESOURCE_KINDS) totals[kind] = book.totals.get(kind) ?? 0;
    return {
        totals,
        detail: Object.fromEntries([...book.detail].sort(([a], [b]) => a.localeCompare(b))),
        lateCallbacks: book.lateCommits,
    };
}
