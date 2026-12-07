import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const ListItem = ({ className, ...props }: ComponentProps<'li'>): ReactNode => {
    return <li className={cx('ui-item', className)} {...props} />;
};
