import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Typography = ({
    as: Tag = 'p',
    variant = 'body',
    className,
    ...props
}: ComponentProps<'p'> & {
    as?: 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
    variant?: 'body' | 'caption' | 'label' | 'heading' | 'display';
}): ReactNode => {
    return <Tag className={cx('ui-type', className)} data-variant={variant} {...props} />;
};
