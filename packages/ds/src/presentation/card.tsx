import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Card = ({ className, ...props }: ComponentProps<'article'>): ReactNode => {
    return <article className={cx('ui-card', className)} {...props} />;
};
