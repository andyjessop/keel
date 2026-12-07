import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Divider = ({ className, ...props }: ComponentProps<'hr'>): ReactNode => {
    return <hr className={cx('ui-divider', className)} {...props} />;
};
