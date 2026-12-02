/**
 * Presence (K24): keep an exiting surface present until its CSS animations or
 * transitions finish, with stale-completion guards.
 *
 * Keel adds no animation itself. Hosts may style entry and exit with CSS
 * keyed on `data-ui-transition`; the controller waits for the animations the
 * browser reports on the element and its subtree, then completes. With no
 * running animations (the unstyled suite, reduced motion) completion happens
 * in the next microtask. A newer transition or destroy supersedes an older one.
 */
import type { Scope } from './scope';

export interface PresenceWait {
    cancel: () => void;
}

export interface PresenceOptions {
    /**
     * Stop waiting after this many milliseconds and complete anyway. Omitted or
     * 0: no timeout. Owned by the scope (counted as a timer).
     */
    readonly timeout?: number;
    /** Also wait for infinite animations (which never finish). Default false. */
    readonly includeInfinite?: boolean;
}

/**
 * Call `done` once every finite animation currently running on `el` (including
 * its subtree) has finished or been cancelled, or when `timeout` elapses.
 * `scope` owns the wait; destroying it or calling `cancel` means `done` is
 * never called. With no running animations, `done` runs in a microtask.
 */
export function waitForAnimations(scope: Scope, el: Element, done: () => void, options: PresenceOptions = {}): PresenceWait {
    const operation = scope.operation();
    let cancelTimer: () => void = () => undefined;
    const complete = (): void => {
        if (!operation.active) return;
        cancelTimer();
        operation.settle();
        done();
    };
    const running = typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }) : [];
    const animations = options.includeInfinite
        ? running
        : running.filter((animation) => animation.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY);
    if (options.timeout && options.timeout > 0 && animations.length) cancelTimer = scope.timeout(complete, options.timeout);
    Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(complete);
    return {
        cancel: () => {
            cancelTimer();
            operation.cancel();
        },
    };
}
