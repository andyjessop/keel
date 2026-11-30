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

/**
 * Call `done` once every animation currently running on `el` (including its
 * subtree) has finished or been cancelled. `scope` owns the wait; destroying it
 * or calling `cancel` means `done` is never called.
 */
export function waitForAnimations(scope: Scope, el: Element, done: () => void): PresenceWait {
    const operation = scope.operation();
    const animations = typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }) : [];
    const finished = animations.map((animation) => animation.finished.catch(() => undefined));
    Promise.all(finished).then(() => {
        if (!operation.active) return;
        operation.settle();
        done();
    });
    return { cancel: () => operation.cancel() };
}
