import type { ReactNode } from 'react';
import { cx } from './shared';
import type { DivProps } from './layout-props';

export const Stack = ({
    className,
    direction = 'column',
    ...props
}: DivProps & { direction?: 'row' | 'column' }): ReactNode => {
    return <div className={cx('ui-stack', className)} data-direction={direction} {...props} />;
};
