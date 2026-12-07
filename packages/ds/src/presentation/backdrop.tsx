import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Backdrop = ({ className, ...props }: ComponentProps<'div'>): ReactNode => {
    return <div aria-hidden="true" className={cx('ui-backdrop', className)} {...props} />;
};
