import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** Observe the reset after native and delegated handlers have had a chance to cancel it. */
export function useFormReset(input: RefObject<HTMLInputElement | null>, onReset: (event: Event) => void) {
    const action = useRef(onReset);
    const editRevision = useRef(0);
    useLayoutEffect(() => {
        action.current = onReset;
    });
    useEffect(() => {
        const field = input.current;
        const form = field?.form;
        if (!field || !form) return;
        function reset(event: Event) {
            const revision = editRevision.current;
            setTimeout(() => {
                if (revision !== editRevision.current || event.defaultPrevented) return;
                if (field?.isConnected && field === input.current && field.form === form) action.current(event);
            });
        }
        form.addEventListener('reset', reset);
        return () => form.removeEventListener('reset', reset);
    });
    return () => { editRevision.current++; };
}
