import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const PermanentDrawer = ({ className, ...props }: ComponentProps<'aside'>): ReactNode => {
    return <aside className={cx('ui-permanent-drawer', className)} {...props} />;
};
