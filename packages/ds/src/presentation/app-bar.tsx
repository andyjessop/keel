import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const AppBar = ({ className, ...props }: ComponentProps<'header'>): ReactNode => {
    return <header className={cx('ui-app-bar', className)} {...props} />;
};
