import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Breadcrumbs = ({ children, className, ...props }: ComponentProps<'nav'>): ReactNode => {
    return (
        <nav aria-label="Breadcrumbs" className={cx('ui-breadcrumbs', className)} {...props}>
            <ol>{children}</ol>
        </nav>
    );
};
