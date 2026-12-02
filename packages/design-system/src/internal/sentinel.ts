/**
 * Load-more sentinel observation (K18), shared by every collection loader.
 *
 * Observes `element` with an IntersectionObserver whose root is the nearest
 * ancestor scroll container (computed overflow-x or overflow-y of auto or
 * scroll), else the viewport, and whose rootMargin is `0px M% M% M%` with
 * M = 100 × scrollOffset. `onChange(visible)` reports each intersection change.
 * The observer is owned by a child scope and counted; `rebuild()` recreates it
 * (after the collection's key list or the offset changes, so a sentinel that
 * is still visible reports again).
 */
import type { Scope } from './scope';

export interface SentinelOptions {
    /** Fraction of the root's size to look ahead by. 0 means exactly at the edge. */
    readonly scrollOffset: number;
    readonly onChange: (visible: boolean) => void;
}

export interface SentinelHandle {
    rebuild: () => void;
    destroy: () => void;
}

function scrollParent(element: Element): Element | null {
    const view = element.ownerDocument.defaultView;
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (node === element.ownerDocument.body || node === element.ownerDocument.documentElement) return null;
        const css = view?.getComputedStyle(node);
        if (css && /(auto|scroll)/.test(`${css.overflowX} ${css.overflowY}`)) return node;
    }
    return null;
}

export function observeSentinel(scope: Scope, element: Element, options: SentinelOptions): SentinelHandle {
    let current: Scope | null = null;
    const build = (): void => {
        current?.destroy();
        const child = scope.child('sentinel');
        current = child;
        const margin = `${Math.max(0, options.scrollOffset) * 100}%`;
        const observer = new IntersectionObserver(
            (entries) => {
                if (!child.alive) return;
                for (const entry of entries) if (entry.target === element) options.onChange(entry.isIntersecting);
            },
            { root: scrollParent(element), rootMargin: `0px ${margin} ${margin} ${margin}` },
        );
        observer.observe(element);
        child.observe(observer);
    };
    build();
    return {
        rebuild: build,
        destroy() {
            current?.destroy();
            current = null;
        },
    };
}
