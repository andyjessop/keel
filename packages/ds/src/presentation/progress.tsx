import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const Progress = ({ className, label, ...props }: ComponentProps<'progress'> & { label: string }): ReactNode => {
    return <progress aria-label={label} className={cx('ui-progress', className)} {...props} />;
};
