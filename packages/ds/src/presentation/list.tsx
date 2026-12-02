import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const List = ({ className, ...props }: ComponentProps<'ul'>): ReactNode => {
    return <ul className={cx('ui-list', className)} {...props} />;
};
