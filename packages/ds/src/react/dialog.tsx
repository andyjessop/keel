'use client';
import { useId, useImperativeHandle, useLayoutEffect, useRef, type PointerEvent, type ReactNode, type Ref } from 'react';
import { Button } from '../presentation/button';
import { Icon } from '../presentation/icon';
import { registerOverlay } from './internal/overlay-dismissal';

/** Optional imperative handle for native dialog and popover elements. */
export interface Visibility {
    show: (invoker?: HTMLElement) => void;
    hide: () => void;
}

export interface DialogProps {
    modal?: boolean;
    title: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    className?: string;
    closeLabel?: string;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    onCancel?: (event: Event) => void;
    initialFocus?: HTMLElement | (() => HTMLElement | null);
    backdropDismiss?: boolean;
    controlled?: boolean;
    open?: boolean;
    invokerId?: string;
    ref?: Ref<Visibility>;
}

const fields = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])';

const controls = 'a[href], button:not([disabled]), ' + fields + ', [tabindex]:not([tabindex="-1"])';

function defaultFocus(dialog: HTMLDialogElement): HTMLElement | null {
    const content = dialog.querySelector('.ui-dialog-content');
    return (
        content?.querySelector<HTMLElement>(fields) ??
        content?.querySelector<HTMLElement>(controls) ??
        dialog.querySelector('.ui-dialog-footer')?.querySelector<HTMLElement>(controls) ??
        null
    );
}

function nativeLightDismiss(dialog: HTMLDialogElement): boolean {
    return 'closedBy' in dialog;
}

function onBackdrop(event: PointerEvent<HTMLDialogElement>): boolean {
    const rect = event.currentTarget.getBoundingClientRect();
    return (
        event.target === event.currentTarget &&
        (event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom)
    );
}

export const Dialog = ({
    title,
    modal = true,
    description,
    children,
    footer,
    className = '',
    closeLabel = 'Close',
    open,
    invokerId,
    ref,
    controlled = open !== undefined,
    defaultOpen,
    onOpenChange,
    onCancel,
    initialFocus,
    backdropDismiss,
}: DialogProps): ReactNode => {
    const id = useId();
    const root = useRef<HTMLDialogElement>(null);
    const invoker = useRef<HTMLElement | null>(null);
    const backdropPointer = useRef<number | null>(null);
    const openMode = useRef<'modal' | 'non-modal' | null>(null);
    const releaseOverlay = useRef<(() => void) | undefined>(undefined);
    const modeChanges = useRef(0);

    function showNative(dialog: HTMLDialogElement) {
        if (modal) dialog.showModal();
        else dialog.show();
        openMode.current = modal ? 'modal' : 'non-modal';
        releaseOverlay.current?.();
        releaseOverlay.current = registerOverlay({ element: dialog });
    }

    function show(explicitInvoker?: HTMLElement): void {
        const dialog = root.current;
        if (!dialog?.isConnected || dialog.open) return;
        const active = dialog.ownerDocument.activeElement;
        invoker.current =
            explicitInvoker ??
            (invokerId ? dialog.ownerDocument.getElementById(invokerId) : null) ??
            (active instanceof HTMLElement ? active : null);
        showNative(dialog);
        const focus = typeof initialFocus === 'function' ? initialFocus() : (initialFocus ?? defaultFocus(dialog));
        focus?.focus();
        if (!controlled) onOpenChange?.(true);
    }
    function restoreInvoker(): void {
        const dialog = root.current;
        const active = dialog?.ownerDocument.activeElement;
        if (
            dialog &&
            invoker.current?.isConnected &&
            (active === dialog.ownerDocument.body || dialog.contains(active ?? null))
        ) {
            invoker.current.focus();
        }
    }
    function hide(): void {
        if (root.current?.open) root.current.close();
    }
    function dismiss(): void {
        if (controlled) onOpenChange?.(false);
        else hide();
    }
    useLayoutEffect(() => {
        if (open === undefined && defaultOpen) show();
    }, []);
    useLayoutEffect(() => {
        const dialog = root.current;
        if (dialog?.open && !releaseOverlay.current) releaseOverlay.current = registerOverlay({ element: dialog });
        return () => { releaseOverlay.current?.(); releaseOverlay.current = undefined; };
    }, []);
    useLayoutEffect(() => {
        if (open === false) {
            hide();
            return;
        }
        const dialog = root.current;
        const mode = modal ? 'modal' : 'non-modal';
        if (dialog?.open && openMode.current !== mode) {
            const focused = dialog.ownerDocument.activeElement;
            modeChanges.current++;
            backdropPointer.current = null;
            dialog.close();
            showNative(dialog);
            if (focused instanceof HTMLElement && dialog.contains(focused)) focused.focus();
        } else if (open === true || controlled) show(invoker.current ?? undefined);
    }, [open, controlled, modal]);
    useImperativeHandle(ref, () => ({
        show(nextInvoker) {
            if (root.current?.open) return;
            if (!controlled) show(nextInvoker);
            else {
                invoker.current = nextInvoker ?? null;
                onOpenChange?.(true);
            }
        },
        hide() {
            if (root.current?.open) dismiss();
        },
    }));
    return (
        <dialog
            ref={root}
            closedby={backdropDismiss ? 'any' : 'closerequest'}
            onCancel={(event) => {
                if (event.target !== event.currentTarget) return;
                onCancel?.(event.nativeEvent);
                if (controlled && !event.nativeEvent.defaultPrevented) {
                    event.preventDefault();
                    onOpenChange?.(false);
                }
            }}
            onClose={(event) => {
                if (event.target !== event.currentTarget) return;
                if (modeChanges.current > 0) {
                    modeChanges.current--;
                    return;
                }
                if (event.currentTarget.open) return;
                openMode.current = null;
                backdropPointer.current = null;
                releaseOverlay.current?.();
                releaseOverlay.current = undefined;
                restoreInvoker();
                if (!controlled) onOpenChange?.(false);
                else if (open !== false) {
                    // A descendant form with method="dialog" can close the element directly.
                    // Keep the controlled prop authoritative until the owner accepts the request.
                    show(invoker.current ?? undefined);
                    onOpenChange?.(false);
                }
            }}
            onPointerDown={(event) => {
                if (backdropDismiss && !nativeLightDismiss(event.currentTarget)) {
                    if (event.isPrimary) backdropPointer.current = onBackdrop(event) ? event.pointerId : null;
                }
            }}
            onPointerUp={(event) => {
                if (backdropDismiss && !nativeLightDismiss(event.currentTarget)) {
                    if (backdropPointer.current !== event.pointerId) return;
                    backdropPointer.current = null;
                    if (onBackdrop(event)) dismiss();
                }
            }}
            onPointerCancel={event => {
                if (backdropPointer.current === event.pointerId) backdropPointer.current = null;
            }}
            data-ui-root="dialog"
            className={`ui-dialog ui-dialog-sectioned ${className}`}
            aria-labelledby={`${id}-title`}
            aria-describedby={description ? `${id}-description` : undefined}
        >
            <div className="ui-dialog-heading">
                <h2 id={`${id}-title`}>{title}</h2>
                <Button
                    onClick={dismiss}
                    data-ui-part="close"
                    className="ui-icon-button"
                    variant="ghost"
                    aria-label={closeLabel}
                >
                    <Icon>
                        <path d="m6 6 12 12M18 6 6 18" />
                    </Icon>
                </Button>
            </div>
            <div className="ui-dialog-content">
                {description && <p id={`${id}-description`}>{description}</p>}
                {children}
            </div>
            {footer !== undefined && footer !== null && <div className="ui-dialog-footer">{footer}</div>}
        </dialog>
    );
};
