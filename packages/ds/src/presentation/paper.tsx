import type { ReactNode } from 'react';
import { cx } from './shared';
import type { DivProps } from './layout-props';

export const Paper = ({ className, ...props }: DivProps): ReactNode => {
    return <div className={cx('ui-paper', className)} {...props} />;
};
