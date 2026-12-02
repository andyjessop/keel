'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import { type InputAppearance, inputSections } from './input-sections';

export const Input = ({
    className, controlSize, controlRadius, variant, leadingSection, trailingSection, loading, ...props
}: ComponentProps<'input'> & InputAppearance): ReactNode => {
    const control = <input {...props} data-ui-size={controlSize} data-ui-radius={controlRadius} data-variant={variant}
        aria-busy={loading || props['aria-busy']} className={cx('ui-input', className)} />;
    return inputSections(control, leadingSection, trailingSection, loading);
};
