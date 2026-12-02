'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';

export const RadioGroup = ({
    legend,
    children,
    className,
    ...props
}: ComponentProps<'fieldset'> & { legend: ReactNode }): ReactNode => {
    return (
        <fieldset className={cx('ui-fieldset', className)} {...props}>
            <legend>{legend}</legend>
            {children}
        </fieldset>
    );
};
