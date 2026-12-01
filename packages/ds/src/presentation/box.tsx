import type { ReactNode } from 'react';
import { cx } from './shared';
import type { DivProps } from './layout-props';

export const Box = ({ className, ...props }: DivProps): ReactNode => {
    return <div className={cx('ui-box', className)} {...props} />;
};
