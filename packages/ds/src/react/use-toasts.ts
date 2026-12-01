'use client';
import { useEffect, useReducer, useRef } from 'react';
import { emptyQueue, scheduleExpiry, toastQueue, visibleMessages, type ToastNotifications } from './toast-store';

export function useToasts(): ToastNotifications {
    const [queue, dispatch] = useReducer(toastQueue, emptyQueue);
    const sequence = useRef(0);
    useEffect(() => {
        const visibility = () => dispatch({ type: 'visibilityChanged', hidden: document.hidden, now: Date.now() });
        visibility();
        document.addEventListener('visibilitychange', visibility);
        return () => document.removeEventListener('visibilitychange', visibility);
    }, []);
    useEffect(() => scheduleExpiry(queue, () => dispatch({ type: 'elapsed', now: Date.now() })), [queue]);
    return {
        messages: visibleMessages(queue),
        push(message) {
            const id = 'toast-' + ++sequence.current;
            dispatch({ type: 'pushed', toast: { ...message, id }, now: Date.now() });
            return id;
        },
        dismiss: (id) => dispatch({ type: 'dismissed', id, now: Date.now() }),
        pause: (id, reason, paused) => dispatch({ type: 'pauseChanged', id, reason, paused, now: Date.now() }),
    };
}
