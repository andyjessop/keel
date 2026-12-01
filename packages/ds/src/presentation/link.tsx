import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Link = ({ className, children, ...props }: ComponentProps<'a'>): ReactNode => {
    return (
        <a className={cx('ui-link', className)} {...props} draggable={false}>
            {children}
        </a>
    );
};
