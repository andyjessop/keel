import type { ComponentProps } from 'react';
import { cx } from '../presentation/shared';

export function CardGrid({ className, ...props }: ComponentProps<'div'>) {
    return <div {...props} className={cx('ui-card-grid', className)} />;
}
