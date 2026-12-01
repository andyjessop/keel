import { useCallback, useLayoutEffect, useRef, type CSSProperties, type RefObject, type ToggleEvent } from 'react';
import { followWithoutCssAnchor } from './fallback-position';

export interface PositionOptions {
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
}

export function usePopupPosition(
    id: string,
    anchor: RefObject<HTMLElement | null>,
    popup: RefObject<HTMLElement | null>,
    { side = 'bottom', align = 'start' }: PositionOptions,
    onAnchorLost: () => void,
) {
    // React IDs can include an application-supplied prefix. Encode it as one CSS identifier, including during SSR.
    const name = '--ui-anchor-' + id.replace(/[^a-zA-Z0-9-]/g, char => '_' + char.charCodeAt(0).toString(16) + '_');
    const release = useRef<(() => void) | undefined>(undefined);

    const stop = useCallback(() => {
        release.current?.();
        release.current = undefined;
    }, []);

    const follow = useCallback(() => {
        stop();
        const target = anchor.current;
        const panel = popup.current;
        const win = target?.ownerDocument.defaultView;
        if (!target || !panel?.matches(':popover-open') || !win) return;
        if (
            'IntersectionObserver' in win &&
            win.CSS.supports('anchor-name: --ui-anchor') &&
            win.CSS.supports('position-area: bottom span-right')
        ) {
            const observer = new win.IntersectionObserver(entries => {
                if (entries.some(entry => !entry.isIntersecting)) onAnchorLost();
            });
            observer.observe(target);
            release.current = () => observer.disconnect();
        } else {
            const detach = followWithoutCssAnchor(target, panel, { side, align }, onAnchorLost, win);
            // The first measurement can synchronously close a panel whose anchor is already clipped.
            if (panel.matches(':popover-open')) release.current = detach;
            else detach();
        }
    }, [anchor, popup, side, align, onAnchorLost, stop]);

    useLayoutEffect(() => {
        follow();
        return stop;
    }, [follow, stop]);

    function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
        if (event.target !== event.currentTarget) return;
        stop();
        const win = event.currentTarget.ownerDocument.defaultView;
        if (event.newState === 'open' && win) {
            // beforetoggle runs while the panel is still hidden. Measure the visible panel before painting it.
            const frame = win.requestAnimationFrame(follow);
            release.current = () => win.cancelAnimationFrame(frame);
        }
    }

    return {
        anchorStyle: { anchorName: name } satisfies CSSProperties,
        popupProps: {
            style: { positionAnchor: name } satisfies CSSProperties,
            'data-ui-anchor-align': align,
            'data-ui-anchor-side': side,
        },
        onBeforeToggle,
    };
}
