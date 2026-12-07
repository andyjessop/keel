import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { usePopoverDismissal } from './overlay-dismissal';
import { usePopupPosition, type PositionOptions } from './use-popup-position';

export interface PopoverOptions extends PositionOptions {
    defaultOpen?: boolean;
    open?: boolean;
    disabled?: boolean;
    onOpenChange?: (open: boolean) => void;
}

/** Uncontrolled invokers use native light dismissal. A controlled owner must accept a dismissal first. */
export function useNativePopover(id: string, { side, align, disabled, defaultOpen, open, onOpenChange }: PopoverOptions) {
    const trigger = useRef<HTMLButtonElement>(null);
    const anchor = useRef<HTMLSpanElement>(null);
    const popup = useRef<HTMLDivElement>(null);
    const request = useCallback((next: boolean) => {
        if (next && disabled) return;
        if (open !== undefined) {
            if (next !== open) onOpenChange?.(next);
        } else if (popup.current?.isConnected) {
            popup.current.togglePopover(next);
        }
    }, [disabled, open, onOpenChange]);
    // A parent may replace its callback during beforetoggle, before the browser opens the panel.
    // Keep the observer attached and call the latest owner when its anchor disappears.
    const requestRef = useRef(request);
    useLayoutEffect(() => { requestRef.current = request; }, [request]);
    const close = useCallback(() => requestRef.current(false), []);
    const position = usePopupPosition(id, anchor, popup, { side, align }, close);
    useLayoutEffect(() => {
        if (open === undefined && defaultOpen && !disabled) popup.current?.showPopover();
    }, []);
    const trackDismissal = useControlledPopup(open, disabled, popup, anchor, trigger, close);
    useLayoutEffect(() => {
        if (open === undefined && disabled && popup.current?.matches(':popover-open')) popup.current.hidePopover();
    }, [open, disabled]);
    return { anchor, trigger, popup, request, ...position,
        onBeforeToggle: (event: Parameters<typeof trackDismissal>[0]) => {
            position.onBeforeToggle(event);
            trackDismissal(event);
        },
        triggerProps: open === undefined ? { popoverTarget: id } : {
            'aria-expanded': open && !disabled,
            onClick: () => request(!open),
        },
        mode: open === undefined ? 'auto' as const : 'manual' as const,
    };
}

export function useControlledPopup(open: boolean | undefined, disabled: boolean | undefined,
    popup: RefObject<HTMLElement | null>, anchor: RefObject<HTMLElement | null>,
    invoker: RefObject<HTMLElement | null>, dismiss: () => void) {
    useLayoutEffect(() => {
        const panel = popup.current;
        if (!panel || open === undefined) return;
        if (open && !disabled && !panel.matches(':popover-open')) {
            panel.showPopover();
        } else if ((open === false || disabled) && panel.matches(':popover-open')) {
            const restore = panel.contains(panel.ownerDocument.activeElement);
            panel.hidePopover();
            if (restore) invoker.current?.focus();
        }
    }, [open, disabled, popup, invoker]);
    const controlled = open !== undefined;
    return usePopoverDismissal(popup, controlled ? dismiss : undefined, controlled ? event => {
        const path = event.composedPath();
        if (popup.current && !path.includes(popup.current) && (!anchor.current || !path.includes(anchor.current)))
            dismiss();
    } : undefined);
}
