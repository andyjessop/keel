import type { ComponentProps, ReactNode } from 'react';
import { cx, type Tone } from './shared';

export const Badge = ({
    className,
    tone = 'accent',
    variant = 'filled',
    ...props
}: ComponentProps<'span'> & { tone?: Tone; variant?: 'filled' | 'light' | 'dot' }): ReactNode => {
    return <span className={cx('ui-badge', className)} data-tone={tone} data-variant={variant} {...props} />;
};
