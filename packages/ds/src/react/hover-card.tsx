'use client';
import { useEffect, useReducer, type ReactNode } from 'react';
import { Popover, type PopoverProps } from './popover';

type State = { phase: 'closed' | 'open' | 'leaving' | 'dismissed'; hover: boolean; focus: boolean };
type Event = 'enter' | 'leave' | 'focus' | 'blur' | 'open' | 'dismiss' | 'timeout';
const closed: State = { phase: 'closed', hover: false, focus: false };
function hoverCard(state: State, event: Event): State {
    switch (event) {
        case 'dismiss':
            return { ...state, phase: 'dismissed' };
        case 'timeout':
            return state.phase === 'leaving' ? closed : state;
        case 'open':
            return { ...state, phase: 'open' };
        case 'enter':
            return { ...state, hover: true, phase: 'open' };
        case 'focus':
            return { ...state, focus: true, phase: state.phase === 'dismissed' ? 'dismissed' : 'open' };
        case 'blur':
        case 'leave': {
            const hover = event === 'leave' ? false : state.hover;
            const focus = event === 'blur' ? false : state.focus;
            if (hover || focus) return { ...state, hover, focus };
            return state.phase === 'open' || state.phase === 'leaving' ? { phase: 'leaving', hover, focus } : closed;
        }
    }
}

/** Focus and hover can independently keep the card open while the user moves into its content. */
export function HoverCard({
    leaveDelay = 160,
    ...props
}: Pick<PopoverProps, 'label' | 'trigger' | 'children' | 'side' | 'align'> & { leaveDelay?: number }): ReactNode {
    const [state, send] = useReducer(hoverCard, closed);
    useEffect(() => {
        if (state.phase !== 'leaving') return;
        const timer = setTimeout(() => send('timeout'), leaveDelay);
        return () => clearTimeout(timer);
    }, [state.phase, leaveDelay]);
    return (
        <div
            data-ui-root="hover-card"
            onPointerEnter={(event) => {
                if (event.pointerType !== 'touch') send('enter');
            }}
            onPointerLeave={(event) => {
                if (event.pointerType !== 'touch') send('leave');
            }}
            onFocus={(event) => {
                if (event.target.matches(':focus-visible') || event.target.closest('[popover]')) send('focus');
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) send('blur');
            }}
        >
            <Popover
                {...props}
                open={state.phase === 'open' || state.phase === 'leaving'}
                onOpenChange={(open) => send(open ? 'open' : 'dismiss')}
            />
        </div>
    );
}
