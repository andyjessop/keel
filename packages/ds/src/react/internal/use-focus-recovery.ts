import { useRef, type FocusEvent } from 'react';

/** Remember the focused item across a commit which may remove its DOM node. */
export function useFocusRecovery() {
    const focused = useRef<HTMLElement | null>(null);
    return {
        onFocus(event: FocusEvent<HTMLElement>) {
            focused.current = event.currentTarget;
        },
        onBlur(event: FocusEvent<HTMLElement>) {
            const item = event.currentTarget;
            if (event.relatedTarget) {
                if (focused.current === item) focused.current = null;
                return;
            }
            // Native blur can fire while React is still replacing the item.
            queueMicrotask(() => {
                if (focused.current === item && item.isConnected &&
                    !item.matches(':disabled') && !item.closest('[hidden]') &&
                    item.ownerDocument.activeElement !== item) focused.current = null;
            });
        },
        recover(isAvailable: (item: HTMLElement) => boolean, target: HTMLElement | null | undefined) {
            const item = focused.current;
            if (!item || (item.isConnected && isAvailable(item))) return;
            focused.current = null;
            const doc = item.ownerDocument;
            if (target?.isConnected && (doc.activeElement === doc.body || doc.activeElement === item)) target.focus();
        },
    };
}
