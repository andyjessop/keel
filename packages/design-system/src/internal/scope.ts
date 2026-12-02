/**
 * Resource scopes. Every listener, timer, frame, observer, pointer capture,
 * subscription and operation that a controller acquires goes through a scope,
 * which counts it in the shared ledger and releases it exactly once: either
 * when the caller cancels it or when the scope is destroyed.
 *
 * A scope can create child scopes for resources that live for one phase, such
 * as the listeners and position observers that exist only while a popup is open.
 * Destroying a parent destroys its children first.
 */
import { acquire, recordLateCallback, type ResourceKind } from './resources';

export interface Operation {
    /** Monotonic within the scope. Compare with the latest id before committing. */
    readonly id: number;
    readonly signal: AbortSignal;
    /** Mark the operation finished. Idempotent. */
    settle: () => void;
    /** Abort it. Idempotent. */
    cancel: (reason?: unknown) => void;
    readonly active: boolean;
}

export interface Scope {
    readonly owner: string;
    readonly alive: boolean;
    listen: (
        target: EventTarget,
        type: string,
        handler: (event: Event) => void,
        options?: boolean | AddEventListenerOptions,
    ) => () => void;
    timeout: (callback: () => void, milliseconds: number) => () => void;
    interval: (callback: () => void, milliseconds: number) => () => void;
    frame: (callback: (time: number) => void) => () => void;
    /**
     * Run `callback` in a later task (a MessageChannel message), counted as a
     * timer. Use it to observe the result of a synchronous browser algorithm
     * that finishes after its event, such as form reset restoring values.
     * Unlike `timeout(…, 0)` it does not depend on an installed fake clock.
     */
    task: (callback: () => void) => () => void;
    /** Count an observer created by the caller and disconnect it on release. */
    observe: <T extends { disconnect: () => void }>(observer: T) => () => void;
    /** Capture a pointer on `element` and release it on cancel or scope end. */
    capture: (element: Element, pointerId: number) => () => void;
    /** Count an external subscription and call `unsubscribe` on release. */
    subscribe: (unsubscribe: () => void) => () => void;
    /** Start an abortable operation counted until settled, cancelled or the scope ends. */
    operation: () => Operation;
    /** Run uncounted cleanup when the scope ends. */
    defer: (cleanup: () => void) => void;
    child: (label?: string) => Scope;
    destroy: () => void;
}

function viewOf(target: EventTarget | undefined): Window & typeof globalThis {
    const doc = target instanceof Node ? target.ownerDocument ?? (target as Document) : undefined;
    return (doc?.defaultView ?? globalThis) as Window & typeof globalThis;
}

export function createScope(owner: string, view?: EventTarget): Scope {
    let alive = true;
    const releases = new Set<() => void>();
    const deferred: Array<() => void> = [];
    const children = new Set<Scope>();
    const win = viewOf(view);
    let operations = 0;

    function hold(kind: ResourceKind, dispose: () => void): () => void {
        const uncount = acquire(kind, owner);
        let held = true;
        const release = (): void => {
            if (!held) return;
            held = false;
            releases.delete(release);
            try {
                dispose();
            } finally {
                uncount();
            }
        };
        releases.add(release);
        return release;
    }

    function dead(): () => void {
        recordLateCallback();
        return () => undefined;
    }

    const scope: Scope = {
        owner,
        get alive() {
            return alive;
        },
        listen(target, type, handler, options) {
            if (!alive) return dead();
            target.addEventListener(type, handler, options);
            const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
            return hold('listeners', () => {
                target.removeEventListener(type, handler, capture);
            });
        },
        timeout(callback, milliseconds) {
            if (!alive) return dead();
            let release: () => void = () => undefined;
            const handle = win.setTimeout(() => {
                release();
                callback();
            }, milliseconds);
            release = hold('timers', () => {
                win.clearTimeout(handle);
            });
            return release;
        },
        interval(callback, milliseconds) {
            if (!alive) return dead();
            const handle = win.setInterval(callback, milliseconds);
            return hold('timers', () => {
                win.clearInterval(handle);
            });
        },
        frame(callback) {
            if (!alive) return dead();
            let release: () => void = () => undefined;
            const handle = win.requestAnimationFrame((time) => {
                release();
                callback(time);
            });
            release = hold('frames', () => {
                win.cancelAnimationFrame(handle);
            });
            return release;
        },
        task(callback) {
            if (!alive) return dead();
            const channel = new win.MessageChannel();
            let release: () => void = () => undefined;
            channel.port1.onmessage = () => {
                release();
                callback();
            };
            release = hold('timers', () => {
                channel.port1.onmessage = null;
                channel.port1.close();
                channel.port2.close();
            });
            channel.port2.postMessage(null);
            return release;
        },
        observe(observer) {
            if (!alive) {
                observer.disconnect();
                return dead();
            }
            return hold('observers', () => {
                observer.disconnect();
            });
        },
        capture(element, pointerId) {
            if (!alive) return dead();
            try {
                element.setPointerCapture(pointerId);
            } catch {
                // The pointer is no longer active; nothing was captured.
                return () => undefined;
            }
            return hold('captures', () => {
                if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
            });
        },
        subscribe(unsubscribe) {
            if (!alive) {
                unsubscribe();
                return dead();
            }
            return hold('subscriptions', unsubscribe);
        },
        operation() {
            const controller = new AbortController();
            const id = ++operations;
            if (!alive) {
                controller.abort();
                return { id, signal: controller.signal, settle: () => undefined, cancel: () => undefined, active: false };
            }
            let active = true;
            // Releasing an operation that is still active (scope end) aborts it.
            const release = hold('operations', () => {
                if (!active) return;
                active = false;
                if (!controller.signal.aborted) controller.abort();
            });
            return {
                id,
                signal: controller.signal,
                settle() {
                    if (!active) return;
                    // Settling is not cancellation: release the count without aborting.
                    active = false;
                    release();
                },
                cancel(reason?: unknown) {
                    if (!active) return;
                    active = false;
                    controller.abort(reason);
                    release();
                },
                get active() {
                    return active;
                },
            };
        },
        defer(cleanup) {
            if (!alive) {
                cleanup();
                return;
            }
            deferred.push(cleanup);
        },
        child(label) {
            const nested = createScope(label ? `${owner}/${label}` : owner, view);
            if (!alive) {
                nested.destroy();
                return nested;
            }
            children.add(nested);
            nested.defer(() => children.delete(nested));
            return nested;
        },
        destroy() {
            if (!alive) return;
            alive = false;
            let failure: unknown;
            for (const nested of [...children].reverse()) {
                try {
                    nested.destroy();
                } catch (error: unknown) {
                    failure ??= error;
                }
            }
            for (const release of [...releases].reverse()) {
                try {
                    release();
                } catch (error: unknown) {
                    failure ??= error;
                }
            }
            for (const cleanup of deferred.reverse()) {
                try {
                    cleanup();
                } catch (error: unknown) {
                    failure ??= error;
                }
            }
            deferred.length = 0;
            if (failure !== undefined) throw failure;
        },
    };
    return scope;
}
