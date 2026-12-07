'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import type { ControlSize } from './control-sizing';

export const Switch = ({ className, controlSize, ...props }: Omit<ComponentProps<'input'>, 'type' | 'role'> & {controlSize?: ControlSize}): ReactNode => {
    return <input {...props} data-ui-size={controlSize} type="checkbox" role="switch" className={cx('ui-switch', className)} />;
};
