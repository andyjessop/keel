import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const BottomNavigation = ({ className, ...props }: ComponentProps<'nav'>): ReactNode => {
    return <nav aria-label="Primary" className={cx('ui-bottom-navigation', className)} {...props} />;
};
