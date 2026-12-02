'use client';
import { useEffect, useLayoutEffect, useRef, useReducer, type ReactNode } from 'react';

import { cx } from '../presentation/shared';
import { IconButton } from '../presentation/icon-button';
import type { ButtonProps } from '../presentation/button';
import { Icon } from '../presentation/icon';

const CopyGlyph = (): ReactNode => (
    <Icon strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </Icon>
);

const CopiedGlyph = (): ReactNode => (
    <Icon strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5 9.5 17 19 7.5" />
    </Icon>
);

async function writeClipboard(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
}

/** How long the success tick stays visible before returning to the copy icon. */
const COPIED_FEEDBACK_MS = 2_000;

export type CopyButtonProps = Omit<ButtonProps, 'children' | 'aria-label' | 'onClick'> & {
    /** Text written to the clipboard when the button is activated. */
    value: string;
    /** Accessible name while idle. */
    label: string;
    /** Accessible name after a successful copy. Defaults to "Copied". */
    copiedLabel?: string;
    /** Override clipboard writing. Defaults to `navigator.clipboard.writeText`. */
    copyText?: (text: string) => Promise<void>;
    onCopied?: () => void;
    onCopyError?: (error: unknown) => void;
};

type CopyStatus = { phase: 'idle' | 'writing' | 'copied' };
type CopyEvent = 'requested' | 'succeeded' | 'failed' | 'feedbackElapsed' | 'valueChanged';

function copyStatus(status: CopyStatus, event: CopyEvent): CopyStatus {
    switch (event) {
        case 'requested':
            return { phase: 'writing' };
        case 'succeeded':
            return status.phase === 'writing' ? { phase: 'copied' } : status;
        case 'failed':
            return status.phase === 'writing' ? { phase: 'idle' } : status;
        case 'feedbackElapsed':
            return status.phase === 'copied' ? { phase: 'idle' } : status;
        case 'valueChanged':
            return status.phase === 'copied' ? { phase: 'idle' } : status;
    }
}

/**
 * Icon button that copies `value` and briefly swaps to a success tick.
 * Feedback lives on the control so hosts do not need a status line.
 */
export const CopyButton = ({
    value,
    label,
    copiedLabel = 'Copied',
    copyText,
    onCopied,
    onCopyError,
    className,
    variant = 'outline',
    tone,
    disabled,
    ...props
}: CopyButtonProps): ReactNode => {
    const [status, dispatch] = useReducer(copyStatus, { phase: 'idle' });
    const activeWrite = useRef<{ superseded: boolean } | null>(null);
    useLayoutEffect(() => {
        dispatch('valueChanged');
        return () => {
            if (activeWrite.current) activeWrite.current.superseded = true;
        };
    }, [value]);

    useEffect(() => {
        if (status.phase !== 'copied') return;
        const timer = setTimeout(() => dispatch('feedbackElapsed'), COPIED_FEEDBACK_MS);
        return () => clearTimeout(timer);
    }, [status]);

    async function copy(): Promise<void> {
        if (activeWrite.current !== null) return;
        const request = { superseded: false };
        activeWrite.current = request;
        dispatch('requested');
        try {
            await (copyText ?? writeClipboard)(value);
        } catch (error) {
            activeWrite.current = null;
            dispatch('failed');
            if (!request.superseded) onCopyError?.(error);
            return;
        }
        activeWrite.current = null;
        dispatch(request.superseded ? 'failed' : 'succeeded');
        if (!request.superseded) onCopied?.();
    }

    const copied = status.phase === 'copied';
    return (
        <IconButton
            {...props}
            type="button"
            variant={variant}
            tone={copied ? 'success' : tone}
            disabled={disabled}
            loading={props.loading || status.phase === 'writing'}
            aria-label={copied ? copiedLabel : label}
            data-copied={copied || undefined}
            className={cx('ui-copy-button', className)}
            onClick={copy}
        >
            {copied ? <CopiedGlyph /> : <CopyGlyph />}
        </IconButton>
    );
};
