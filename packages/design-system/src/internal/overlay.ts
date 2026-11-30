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
 * (focus is inside `surface`, or was lost to the body) and `target` is
 * connected and focusable. An outside interaction that moved focus elsewhere
 * keeps its destination.
 */
export function restoreFocus(target: HTMLElement | null | undefined, surface: Element): boolean {
    if (!target?.isConnected) return false;
    const active = surface.ownerDocument.activeElement;
    const owned = !active || active === surface.ownerDocument.body || surface.contains(active);
    if (!owned) return false;
    if (target.matches(':disabled') || target.closest('[inert]')) return false;
    target.focus({ preventScroll: true });
    return surface.ownerDocument.activeElement === target;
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

    function cssNumber(name: string, fallback: number): number {
        const raw = win.getComputedStyle(popup).getPropertyValue(name).trim();
        if (!raw) return fallback;
        const parsed = Number.parseFloat(raw);
        return Number.isFinite(parsed) && /^-?[\d.]+(px)?$/.test(raw) ? parsed : fallback;
    }

    function measure(): void {
        pending = false;
        if (!scope.alive) return;
        const a = anchor.getBoundingClientRect();
        const viewport = win.visualViewport;
        const left = viewport?.offsetLeft ?? 0;
        const top = viewport?.offsetTop ?? 0;
        const width = viewport?.width ?? win.innerWidth;
        const height = viewport?.height ?? win.innerHeight;
        let clipped = a.bottom <= top || a.top >= top + height || a.right <= left || a.left >= left + width;
        for (let parent = anchor.parentElement; parent && !clipped; parent = parent.parentElement) {
            const css = win.getComputedStyle(parent);
            if (!/(auto|scroll|hidden|clip)/.test(css.overflow + css.overflowX + css.overflowY)) continue;
            const r = parent.getBoundingClientRect();
            if (a.bottom <= r.top || a.top >= r.bottom || a.right <= r.left || a.left >= r.right) clipped = true;
        }
        if (!anchor.isConnected || !popup.isConnected || (!a.width && !a.height) || clipped) {
            onAnchorLost();
            return;
        }
        const gap = options.offset ?? cssNumber('--ui-popup-gap', 6);
        const pad = options.padding ?? cssNumber('--ui-popup-viewport-padding', 8);
        // Longhands only: a shorthand cannot be restored once its longhands change.
        life.style(popup, 'position', 'fixed');
        life.style(popup, 'right', 'auto');
        life.style(popup, 'bottom', 'auto');
        for (const side of ['top', 'right', 'bottom', 'left']) life.style(popup, `margin-${side}`, '0px');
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
            x = a.right - b.width - cross;
            y = a.bottom - b.height - cross;
        }
        if (vertical) y = chosen === 'top' ? a.top - b.height - gap : a.bottom + gap;
        else x = chosen === 'left' ? a.left - b.width - gap : a.right + gap;
        life.style(popup, 'left', `${Math.round(Math.max(left + pad, Math.min(x, left + width - b.width - pad)))}px`);
        life.style(popup, 'top', `${Math.round(Math.max(top + pad, Math.min(y, top + height - b.height - pad)))}px`);
        side = chosen;
        projectExtension(life, popup, 'data-ui-placement', chosen);
    }

    function schedule(): void {
        if (pending || !scope.alive) return;
        pending = true;
        cancelFrame = scope.frame(measure);
    }

    const observer = new ResizeObserver(schedule);
    observer.observe(anchor);
    observer.observe(popup);
    scope.observe(observer);
    scope.listen(win, 'scroll', schedule, true);
    scope.listen(win, 'resize', schedule);
    if (win.visualViewport) {
        scope.listen(win.visualViewport, 'resize', schedule);
        scope.listen(win.visualViewport, 'scroll', schedule);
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
        },
    };
}
