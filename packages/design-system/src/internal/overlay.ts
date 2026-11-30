/**
 * Popup visibility, dismissal and stacking (K14), positioning (K15) and focus
 * entry and restoration (K16).
 *
 * Native top-layer primitives are authoritative: `popover` (auto/manual) and
 * modal `<dialog>`. Their actual visibility is read from the element
 * (`:popover-open`, `dialog.open`), never from a parallel flag. The browser
 * already stacks nested auto popovers and modal dialogs and closes the topmost
 * on Escape or light dismiss; controllers observe `toggle`, `close` and
 * `cancel` rather than reimplementing that.
 */
import type { LifetimeControls } from './controller';
import type { Scope } from './scope';
import { projectExtension } from './state';

export function isOpen(surface: HTMLElement): boolean {
    if (surface instanceof HTMLDialogElement) return surface.open;
    return surface.matches(':popover-open');
}

const TABBABLE = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'audio[controls]',
    'video[controls]',
    '[contenteditable]:not([contenteditable="false"])',
    'summary',
    '[tabindex]',
].join(',');

/** Sequentially focusable descendants of `container`, in DOM order. */
export function tabbables(container: Element): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => {
        if (el.tabIndex < 0 || el.closest('[inert]')) return false;
        if (el.closest('[hidden]') || (el.closest('details:not([open])') && !el.matches('summary'))) return false;
        return el.getClientRects().length > 0 || el === el.ownerDocument.activeElement;
    });
}

/**
 * Restore focus to `target` only when the closing surface still owns focus
 * (focus is inside `surface`, was lost to the body, or is on `alsoOwned`) and
 * `target` is connected and focusable. An outside interaction that moved focus
 * elsewhere keeps its destination. `alsoOwned` covers the platform having
 * already restored focus (to a popover invoker) before the controller runs.
 */
export function restoreFocus(target: HTMLElement | null | undefined, surface: Element, alsoOwned?: Element | null): boolean {
    if (!target?.isConnected) return false;
    const active = surface.ownerDocument.activeElement;
    const owned = !active || active === surface.ownerDocument.body || surface.contains(active) || (!!alsoOwned && active === alsoOwned);
    if (!owned) return false;
    if (target.matches(':disabled') || target.closest('[inert]')) return false;
    target.focus({ preventScroll: true });
    return surface.ownerDocument.activeElement === target;
}

/**
 * Hide everything outside `keep` from assistive technology while the returned
 * release function has not been called: `aria-hidden="true"` on the siblings
 * along each kept element's ancestor path up to `body`, reference counted per
 * document so nested or overlapping callers compose, including elements
 * inserted while active. Each attribute is restored on the last release only
 * if it still equals the write. Used by modal popovers and drag sessions.
 */
export function hideOutside(scope: Scope, keep: readonly Element[]): () => void {
    const doc = keep[0]?.ownerDocument;
    if (!doc?.body) return () => undefined;
    const state = hiddenState(doc);
    const kept = new Set(keep);
    const hidden: Element[] = [];
    const visit = (root: Element): void => {
        for (const child of Array.from(root.children)) {
            if ([...kept].some((k) => child === k || child.contains(k))) {
                if (![...kept].includes(child)) visit(child);
                continue;
            }
            if (child.localName === 'script' || child.localName === 'style' || child.localName === 'template') continue;
            hide(state, child);
            hidden.push(child);
        }
    };
    visit(doc.body);
    const observer = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of Array.from(record.addedNodes)) {
                if (!(node instanceof Element) || [...kept].some((k) => node === k || node.contains(k) || k.contains(node))) continue;
                if (hidden.some((h) => h.contains(node))) continue;
                hide(state, node);
                hidden.push(node);
            }
        }
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    const release = scope.observe(observer);
    let done = false;
    const stop = (): void => {
        if (done) return;
        done = true;
        release();
        for (const el of hidden) unhide(state, el);
        hidden.length = 0;
    };
    scope.defer(stop);
    return stop;
}

interface HiddenEntry {
    count: number;
    before: string | null;
}
const hiddenStates = new WeakMap<Document, Map<Element, HiddenEntry>>();
function hiddenState(doc: Document): Map<Element, HiddenEntry> {
    let state = hiddenStates.get(doc);
    if (!state) {
        state = new Map();
        hiddenStates.set(doc, state);
    }
    return state;
}
function hide(state: Map<Element, HiddenEntry>, el: Element): void {
    const entry = state.get(el);
    if (entry) {
        entry.count += 1;
        return;
    }
    state.set(el, { count: 1, before: el.getAttribute('aria-hidden') });
    el.setAttribute('aria-hidden', 'true');
}
function unhide(state: Map<Element, HiddenEntry>, el: Element): void {
    const entry = state.get(el);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count > 0) return;
    state.delete(el);
    if (el.getAttribute('aria-hidden') !== 'true') return;
    if (entry.before === null) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', entry.before);
}

export type Side = 'top' | 'bottom' | 'left' | 'right';
export type Align = 'start' | 'center' | 'end';
export interface PlacementOptions {
    readonly side?: Side;
    readonly align?: Align;
    /** Gap between anchor and popup, in CSS pixels. Default: resolved `--ui-popup-gap` or 6. */
    readonly offset?: number;
    /** Cross-axis offset, in CSS pixels. */
    readonly crossOffset?: number;
    /** Minimum distance from the viewport edge. Default: `--ui-popup-viewport-padding` or 8. */
    readonly padding?: number;
    /** Flip to the opposite side when it has more room. Default true. */
    readonly flip?: boolean;
    /** Override the maximum height constraint. */
    readonly maxHeight?: number;
    /** Region the popup must stay inside, intersected with the visual viewport. Default: the visual viewport. */
    readonly boundary?: Element | null;
    /**
     * Replaces anchor.getBoundingClientRect() for placement and clipping tests.
     * null or undefined: use the anchor's rectangle. A zero-sized rectangle is a
     * valid point anchor and is not "lost". The anchor must still be connected.
     */
    readonly targetRect?: (anchor: Element) => DOMRectReadOnly | null | undefined;
    /** false: place at start and on update() only; ignore scroll, resize and observer triggers. Default true. */
    readonly autoUpdate?: boolean;
    /** Called after each successful placement, after styles are written (once synchronously at start). */
    readonly onPlaced?: (placed: Placed) => void;
}

export interface Placed {
    /** Resolved side after flipping. */
    readonly side: Side;
    /** The rectangle placed against. */
    readonly anchor: DOMRectReadOnly;
    /** The popup's rectangle after left and top were written. */
    readonly popup: DOMRectReadOnly;
}

/** The 22 placement strings of the React Aria source. */
export const PLACEMENTS = [
    'bottom',
    'bottom left',
    'bottom right',
    'bottom start',
    'bottom end',
    'top',
    'top left',
    'top right',
    'top start',
    'top end',
    'left',
    'left top',
    'left bottom',
    'start',
    'start top',
    'start bottom',
    'right',
    'right top',
    'right bottom',
    'end',
    'end top',
    'end bottom',
] as const;
export type Placement = (typeof PLACEMENTS)[number];

/**
 * Resolve a placement string to the positioning service's side and logical
 * alignment for `direction`. `attachPosition` itself swaps start and end for
 * vertical sides in RTL, so physical left/right alignments are pre-swapped here.
 */
export function resolvePlacement(placement: Placement, direction: 'ltr' | 'rtl'): { side: Side; align: Align } {
    const rtl = direction === 'rtl';
    const [first, second] = placement.split(' ') as [string, string | undefined];
    let side: Side;
    if (first === 'start') side = rtl ? 'right' : 'left';
    else if (first === 'end') side = rtl ? 'left' : 'right';
    else side = first as Side;
    const vertical = side === 'top' || side === 'bottom';
    let align: Align = 'center';
    if (second === 'start' || second === 'top') align = 'start';
    else if (second === 'end' || second === 'bottom') align = 'end';
    else if (second === 'left') align = vertical && rtl ? 'end' : 'start';
    else if (second === 'right') align = vertical && rtl ? 'start' : 'end';
    return { side, align };
}

/** Inline style properties written by `attachPosition`. Families list these in their style ownership tables. */
export const POSITION_STYLE_PROPERTIES = [
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'max-width',
    'max-height',
    'overflow-x',
    'overflow-y',
    'position-area',
] as const;

export interface Positioning {
    /** Recompute now (batched to the next frame). */
    update: () => void;
    readonly side: Side | null;
    stop: () => void;
}

/**
 * Position `popup` next to `anchor` with fixed-position geometry while the
 * returned handle is active. Scroll, resize, element resize and visual viewport
 * changes are batched into animation frames. When the anchor is disconnected,
 * zero-sized or clipped out of view, `onAnchorLost` is called. Styles are
 * written through `life.style` so destroy restores them; placement is
 * projected as `data-ui-placement` on the popup.
 */
export function attachPosition(
    life: LifetimeControls,
    anchor: HTMLElement,
    popup: HTMLElement,
    options: PlacementOptions,
    onAnchorLost: () => void,
): Positioning {
    const scope: Scope = life.child('position');
    const win = anchor.ownerDocument.defaultView as Window;
    let side: Side | null = null;
    let cancelFrame: () => void = () => undefined;
    let pending = false;

    /**
     * Resolve a length custom property to pixels through an owned margin, so
     * themed values such as var() and calc() resolve as the browser computes them.
     */
    function resolveLength(name: string, fallback: number): number {
        life.style(popup, 'margin-top', `var(${name}, ${fallback}px)`);
        const value = Number.parseFloat(win.getComputedStyle(popup).marginTop);
        life.style(popup, 'margin-top', '0px');
        return Number.isFinite(value) ? value : fallback;
    }

    function region(): { left: number; top: number; width: number; height: number } {
        const viewport = win.visualViewport;
        let left = viewport?.offsetLeft ?? 0;
        let top = viewport?.offsetTop ?? 0;
        let right = left + (viewport?.width ?? win.innerWidth);
        let bottom = top + (viewport?.height ?? win.innerHeight);
        if (options.boundary?.isConnected) {
            const b = options.boundary.getBoundingClientRect();
            left = Math.max(left, b.left);
            top = Math.max(top, b.top);
            right = Math.min(right, b.right);
            bottom = Math.min(bottom, b.bottom);
        }
        return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    }

    function measure(): void {
        pending = false;
        if (!scope.alive) return;
        const custom = anchor.isConnected ? options.targetRect?.(anchor) : null;
        const a = custom ?? anchor.getBoundingClientRect();
        const { left, top, width, height } = region();
        let clipped = a.bottom < top || a.top > top + height || a.right < left || a.left > left + width;
        for (let parent = anchor.parentElement; parent && !clipped; parent = parent.parentElement) {
            const css = win.getComputedStyle(parent);
            if (!/(auto|scroll|hidden|clip)/.test(css.overflow + css.overflowX + css.overflowY)) continue;
            const r = parent.getBoundingClientRect();
            if (a.bottom < r.top || a.top > r.bottom || a.right < r.left || a.left > r.right) clipped = true;
        }
        const unusable = !custom && !a.width && !a.height;
        if (!anchor.isConnected || !popup.isConnected || unusable || clipped) {
            onAnchorLost();
            return;
        }
        const gap = options.offset ?? resolveLength('--ui-popup-gap', 6);
        const pad = options.padding ?? resolveLength('--ui-popup-viewport-padding', 8);
        // Longhands only: a shorthand cannot be restored once its longhands change.
        life.style(popup, 'position', 'fixed');
        life.style(popup, 'position-area', 'none');
        life.style(popup, 'right', 'auto');
        life.style(popup, 'bottom', 'auto');
        for (const edge of ['top', 'right', 'bottom', 'left']) life.style(popup, `margin-${edge}`, '0px');
        life.style(popup, 'max-width', `${Math.max(0, width - pad * 2)}px`);
        life.style(popup, 'max-height', `${Math.max(0, options.maxHeight ?? height - pad * 2)}px`);
        life.style(popup, 'overflow-x', 'auto');
        life.style(popup, 'overflow-y', 'auto');
        const b = popup.getBoundingClientRect();
        let chosen: Side = options.side ?? 'bottom';
        const available = { top: a.top - top, bottom: top + height - a.bottom, left: a.left - left, right: left + width - a.right };
        const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
        const need = (chosen === 'top' || chosen === 'bottom' ? b.height : b.width) + gap + pad;
        if (options.flip !== false && available[chosen] < need && available[opposite[chosen]] > available[chosen]) chosen = opposite[chosen];
        const vertical = chosen === 'top' || chosen === 'bottom';
        let align = options.align ?? 'start';
        if (vertical && win.getComputedStyle(anchor).direction === 'rtl' && align !== 'center') align = align === 'start' ? 'end' : 'start';
        const cross = options.crossOffset ?? 0;
        let x = a.left + cross;
        let y = a.top + cross;
        if (align === 'center') {
            x = a.left + (a.width - b.width) / 2 + cross;
            y = a.top + (a.height - b.height) / 2 + cross;
        } else if (align === 'end') {
            x = a.right - b.width + cross;
            y = a.bottom - b.height + cross;
        }
        if (vertical) y = chosen === 'top' ? a.top - b.height - gap : a.bottom + gap;
        else x = chosen === 'left' ? a.left - b.width - gap : a.right + gap;
        life.style(popup, 'left', `${Math.round(Math.max(left + pad, Math.min(x, left + width - b.width - pad)))}px`);
        life.style(popup, 'top', `${Math.round(Math.max(top + pad, Math.min(y, top + height - b.height - pad)))}px`);
        side = chosen;
        projectExtension(life, popup, 'data-ui-placement', chosen);
        options.onPlaced?.({ side: chosen, anchor: DOMRectReadOnly.fromRect(a), popup: DOMRectReadOnly.fromRect(popup.getBoundingClientRect()) });
    }

    function schedule(): void {
        if (pending || !scope.alive) return;
        pending = true;
        cancelFrame = scope.frame(measure);
    }
    function automatic(): void {
        if (options.autoUpdate !== false) schedule();
    }

    const observer = new ResizeObserver(automatic);
    observer.observe(anchor);
    observer.observe(popup);
    scope.observe(observer);
    scope.listen(win, 'scroll', automatic, true);
    scope.listen(win, 'resize', automatic);
    if (win.visualViewport) {
        scope.listen(win.visualViewport, 'resize', automatic);
        scope.listen(win.visualViewport, 'scroll', automatic);
    }
    measure();
    return {
        update: schedule,
        get side() {
            return side;
        },
        stop() {
            cancelFrame();
            scope.destroy();
            life.restoreStyles(popup, POSITION_STYLE_PROPERTIES);
            life.restoreAttrs(popup, ['data-ui-placement']);
        },
    };
}
