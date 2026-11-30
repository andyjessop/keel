'use client';
import { useId, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { attachDialog, type DialogHandle, type DialogOptions } from '../behaviours/dialog';
import { Button } from '../native/controls';
import { Icon } from '../native/display';
import type { Visibility } from '../internal/controller';

/** The legacy controller options. The richer controller options are not part of the React API. */
type LegacyDialogOptions = Pick<DialogOptions, 'defaultOpen' | 'onOpenChange' | 'onCancel' | 'initialFocus' | 'backdropDismiss'>;

export interface DialogProps extends LegacyDialogOptions {
    title: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    className?: string;
    closeLabel?: string;
    /** Dismiss UI calls onOpenChange(false) only; the host decides by changing `open`. */
    controlled?: boolean;
    /** When set, the host owns open state; dismiss UI calls onOpenChange(false) and `open` drives the dialog. */
    open?: boolean;
    invokerId?: string;
    ref?: Ref<Visibility>;
}
export const Dialog = ({
    title,
    description,
    children,
    footer,
    className = '',
    closeLabel = 'Close',
    open,
    invokerId,
    ref,
    controlled: controlledProp,
    onOpenChange,
    ...options
}: DialogProps): ReactNode => {
    const id = useId();
    const root = useRef<HTMLDialogElement>(null);
    const handle = useRef<DialogHandle | null>(null);
    const controlled = controlledProp ?? open !== undefined;
    const snapshot = (): DialogOptions => {
        const invoker = invokerId ? document.getElementById(invokerId) : null;
        const base: DialogOptions = { ...options, invoker: invoker instanceof HTMLElement ? invoker : null };
        // Controlled: the host answers dismissal requests by changing `open`. Uncontrolled: actual visibility.
        if (controlled) {
            return {
                ...base,
                open: open ?? true,
                onOpenRequest: (request) => {
                    onOpenChange?.(request.value);
                },
            };
        }
        return { ...base, onOpenChange };
    };
    const latest = useRef(snapshot);
    latest.current = snapshot;
    useLayoutEffect(() => {
        if (root.current) handle.current = attachDialog(root.current, latest.current());
        return () => {
            handle.current?.destroy();
            handle.current = null;
        };
    }, []);
    useLayoutEffect(() => {
        handle.current?.update(latest.current());
    }, [open, invokerId, controlled, onOpenChange, options.defaultOpen, options.onCancel, options.initialFocus, options.backdropDismiss]);
    useImperativeHandle(
        ref,
        () => ({ show: (invoker) => handle.current?.show(invoker), hide: () => handle.current?.hide() }),
        [],
    );
    return (
        <dialog
            ref={root}
            data-ui-root="dialog"
            className={`ui-dialog ui-dialog-sectioned ${className}`}
            aria-labelledby={`${id}-title`}
            aria-describedby={description ? `${id}-description` : undefined}
        >
            <div className="ui-dialog-heading">
                <h2 id={`${id}-title`}>{title}</h2>
                <Button data-ui-part="close" className="ui-icon-button" variant="ghost" aria-label={closeLabel}>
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
export const Drawer = ({ className = '', ...props }: DialogProps): ReactNode => {
    return <Dialog {...props} className={`ui-drawer ${className}`} />;
};
