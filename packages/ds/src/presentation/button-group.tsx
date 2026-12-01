'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const ButtonGroup = ({ className, orientation = 'horizontal', ...props }: ComponentProps<'div'> & {
    orientation?: 'horizontal' | 'vertical';
}): ReactNode => {
    return <div data-orientation={orientation} role="group" className={cx('ui-button-group', className)} {...props} />;
};
