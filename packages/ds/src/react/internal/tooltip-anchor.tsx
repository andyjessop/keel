import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { usePopoverDismissal } from './overlay-dismissal';
import { usePopupPosition, type PositionOptions } from './use-popup-position';

export interface TooltipOptions extends PositionOptions {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    hoverDelay?: number;
    leaveDelay?: number;
    disabled?: boolean;
}
type Phase = 'hidden' | 'waiting' | 'visible' | 'leaving' | 'suppressed';
interface TooltipState {
    phase: Phase;
    hover: boolean;
    focus: boolean;
}
type TooltipEvent = 'enter' | 'leave' | 'focus' | 'blur' | 'delay-ended' | 'dismiss' | 'disable';
const initial: TooltipState = { phase: 'hidden', hover: false, focus: false };
function tooltipReducer(state: TooltipState, event: TooltipEvent): TooltipState {
    switch (event) {
        case 'disable':
            return initial;
        case 'dismiss':
            return { ...state, phase: state.hover || state.focus ? 'suppressed' : 'hidden' };
        case 'delay-ended':
            if (state.phase === 'waiting') return { ...state, phase: 'visible' };
            if (state.phase === 'leaving') return initial;
            return state;
        case 'enter':
            return {
                ...state,
                hover: true,
                phase: state.phase === 'hidden' ? 'waiting' : state.phase === 'leaving' ? 'visible' : state.phase,
            };
        case 'focus':
            return { ...state, focus: true, phase: state.phase === 'suppressed' ? 'suppressed' : 'visible' };
        case 'leave':
        case 'blur': {
            const hover = event === 'leave' ? false : state.hover;
            const focus = event === 'blur' ? false : state.focus;
            if (hover || focus) return { ...state, hover, focus };
            return state.phase === 'visible' || state.phase === 'leaving'
                ? { hover, focus, phase: 'leaving' }
                : initial;
        }
    }
}

interface TriggerProps extends HTMLAttributes<HTMLElement> {
    ref: (node: HTMLElement | null) => void;
    'data-ui-part': 'trigger';
}
export function TooltipAnchor({
    children,
    label,
    options = {},
    className,
}: {
    children: (props: TriggerProps) => ReactNode;
    label: string;
    options?: TooltipOptions;
    className?: string;
}): ReactNode {
    const id = useId();
    const anchor = useRef<HTMLElement>(null);
    const popup = useRef<HTMLSpanElement>(null);
    const [state, dispatch] = useReducer(tooltipReducer, initial);
    const wantsOpen = !options.disabled && (state.phase === 'visible' || state.phase === 'leaving');
    const visible = !options.disabled && (options.open ?? wantsOpen);
    const lastNotification = useRef(wantsOpen);
    const owner = useRef(options.onOpenChange);
    useLayoutEffect(() => { owner.current = options.onOpenChange; }, [options.onOpenChange]);
    useEffect(() => {
        if (lastNotification.current !== wantsOpen) {
            lastNotification.current = wantsOpen;
            owner.current?.(wantsOpen);
        }
    }, [wantsOpen]);

    const openedByOwner = useRef(false);
    useLayoutEffect(() => {
        openedByOwner.current = !!options.open && !wantsOpen;
    }, [options.open, wantsOpen]);
    const dismiss = useCallback(() => {
        if (openedByOwner.current) owner.current?.(false);
        dispatch('dismiss');
    }, []);
    const position = usePopupPosition(id, anchor, popup, options, dismiss);

    useEffect(() => {
        if (options.disabled) {
            dispatch('disable');
            return;
        }
        if (state.phase !== 'waiting' && state.phase !== 'leaving') return;
        const delay = state.phase === 'waiting' ? (options.hoverDelay ?? 500) : (options.leaveDelay ?? 100);
        const timer = setTimeout(() => dispatch('delay-ended'), delay);
        return () => clearTimeout(timer);
    }, [options.disabled, options.hoverDelay, options.leaveDelay, state.phase]);
    const trackDismissal = usePopoverDismissal(popup, dismiss);
    useLayoutEffect(() => {
        const panel = popup.current;
        if (!visible || !panel || !anchor.current) return;
        panel.showPopover();
        return () => {
            if (panel.matches(':popover-open')) panel.hidePopover();
        };
    }, [visible, dismiss]);
    const pointer: Pick<HTMLAttributes<HTMLElement>, 'onPointerEnter' | 'onPointerLeave'> = {
        onPointerEnter: (event) => {
            if (!options.disabled && event.pointerType !== 'touch') dispatch('enter');
        },
        onPointerLeave: (event) => {
            if (event.pointerType !== 'touch') dispatch('leave');
        },
    };
    return (
        <span data-ui-root="tooltip" className={className}>
            {children({
                ...pointer,
                style: position.anchorStyle,
                ref: (node) => {
                    anchor.current = node;
                },
                'data-ui-part': 'trigger',
                'aria-describedby': id,
                onFocus: () => {
                    if (!options.disabled) dispatch('focus');
                },
                onBlur: () => dispatch('blur'),
            })}
            <span
                {...pointer}
                id={id}
                {...position.popupProps}
                onBeforeToggle={event => { position.onBeforeToggle(event); trackDismissal(event); }}
                ref={popup}
                data-ui-part="popup"
                role="tooltip"
                popover="manual"
                className="ui-tooltip"
            >
                {label}
            </span>
        </span>
    );
}
