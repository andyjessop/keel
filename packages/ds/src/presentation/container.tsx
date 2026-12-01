import type { ReactNode } from 'react';
import { cx } from './shared';
import type { DivProps } from './layout-props';

export const Container = ({ className, ...props }: DivProps): ReactNode => {
    return <div className={cx('ui-container', className)} {...props} />;
};
