import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Timeline = ({ className, ...props }: ComponentProps<'ol'>): ReactNode => {
    return <ol className={cx('ui-timeline', className)} {...props} />;
};
