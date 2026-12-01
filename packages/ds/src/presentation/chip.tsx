import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Chip = ({
    children,
    onDelete,
    deleteLabel,
    className,
    ...props
}: ComponentProps<'span'> &
    ({ onDelete?: never; deleteLabel?: never } | { onDelete: () => void; deleteLabel: string })): ReactNode => {
    return (
        <span className={cx('ui-chip', className)} {...props}>
            {children}
            {onDelete && (
                <button type="button" className="ui-chip-remove" aria-label={deleteLabel} onClick={onDelete}>
                    <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <path d="m3.25 3.25 5.5 5.5m0-5.5-5.5 5.5"/>
                    </svg>
                </button>
            )}
        </span>
    );
};
