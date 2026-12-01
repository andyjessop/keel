'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import type { ControlSize } from './control-sizing';

export const Radio = ({ className, controlSize, ...props }: Omit<ComponentProps<'input'>, 'type'> & {controlSize?: ControlSize}): ReactNode => {
    return <input {...props} data-ui-size={controlSize} type="radio" className={cx('ui-choice', className)} />;
};
