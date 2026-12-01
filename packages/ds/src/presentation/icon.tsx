import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Icon = ({
    className,
    children,
    label,
    ...props
}: ComponentProps<'svg'> & { label?: string }): ReactNode => {
    return (
        <svg
            viewBox="0 0 24 24"
            className={cx('ui-icon', className)}
            role={label ? 'img' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            {...props}
        >
            {children}
        </svg>
    );
};
