'use client';
import { useLayoutEffect, useReducer, useRef, type ReactNode } from 'react';
import { Button } from '../presentation/button';
import { Dialog, type DialogProps } from './dialog';

export interface ConfirmDialogProps extends Omit<DialogProps, 'footer'> {
    confirmLabel: string;
    cancelLabel?: string;
    /** Return the operation's promise to suppress repeat activation until it settles. */
    onConfirm: () => unknown;
    onConfirmError?: (error: unknown) => void;
    confirmPending?: boolean;
    pendingLabel?: string;
    statusMessage?: ReactNode;
}

type Confirmation =
    | { phase: 'ready' | 'failed' }
    | { phase: 'pending'; attempt: symbol };
type ConfirmationEvent =
    | { type: 'confirm' | 'complete' | 'fail'; attempt: symbol }
    | { type: 'closed' };

function confirmation(state: Confirmation, event: ConfirmationEvent): Confirmation {
    switch (event.type) {
        case 'confirm':
            return state.phase === 'pending' ? state : { phase: 'pending', attempt: event.attempt };
        case 'complete':
        case 'fail':
            if (state.phase !== 'pending' || state.attempt !== event.attempt) return state;
            return { phase: event.type === 'fail' ? 'failed' : 'ready' };
        case 'closed':
            return state.phase === 'ready' ? state : { phase: 'ready' };
    }
}

/** Modal destructive confirmation: explicit cancel plus a danger-toned confirm action. */
export const ConfirmDialog = ({
    confirmLabel,
    cancelLabel = 'Cancel',
    onConfirm,
    onConfirmError,
    confirmPending = false,
    pendingLabel = 'Pending',
    statusMessage,
    onOpenChange,
    children,
    ...dialogProps
}: ConfirmDialogProps): ReactNode => {
    const [state, send] = useReducer(confirmation, { phase: 'ready' });
    const confirmButton = useRef<HTMLButtonElement>(null);
    const pending = confirmPending || state.phase === 'pending';
    const active = useRef<symbol | null>(null);
    const controlled = dialogProps.controlled ?? dialogProps.open !== undefined;
    function closeSession() {
        active.current = null;
        send({ type: 'closed' });
    }
    useLayoutEffect(() => {
        if (dialogProps.open === false) closeSession();
    }, [dialogProps.open]);
    useLayoutEffect(() => () => { active.current = null; }, []);

    function confirm() {
        if (confirmPending || active.current) return;
        const attempt = Symbol();
        active.current = attempt;
        send({ type: 'confirm', attempt });
        function settle(type: 'complete' | 'fail', error?: unknown) {
            if (active.current !== attempt || !confirmButton.current?.closest('dialog[open]')) return;
            active.current = null;
            send({ type, attempt });
            if (type === 'fail') onConfirmError?.(error);
        }
        try {
            const result = onConfirm();
            if (result === undefined) settle('complete');
            else Promise.resolve(result).then(() => settle('complete'), error => settle('fail', error));
        } catch (error) {
            settle('fail', error);
        }
    }
    useLayoutEffect(() => {
        const button = confirmButton.current;
        if (state.phase === 'failed' && !pending && button?.closest('dialog[open]')) button.focus();
    }, [state.phase, pending]);

    return (
        <Dialog
            backdropDismiss
            {...dialogProps}
            onOpenChange={open => {
                if (!controlled) closeSession();
                onOpenChange?.(open);
            }}
            footer={
                <>
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={pending}
                        onClick={(event) => {
                            if (controlled) onOpenChange?.(false);
                            else event.currentTarget.closest('dialog')?.close();
                        }}
                    >
                        {cancelLabel}
                    </Button>
                    <Button
                        type="button"
                        tone="danger"
                        ref={confirmButton}
                        loading={pending}
                        onClick={confirm}
                    >
                        {pending ? pendingLabel : confirmLabel}
                    </Button>
                </>
            }
        >
            {statusMessage || state.phase === 'failed' ? (
                <div className="ui-dialog-status" role="status">
                    {statusMessage ?? 'Confirmation failed. Try again.'}
                </div>
            ) : null}
            {children}
        </Dialog>
    );
};
