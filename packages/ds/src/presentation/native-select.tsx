'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import { type InputAppearance, inputSections } from './input-sections';

export const Select = ({
    className, controlSize, controlRadius, variant, leadingSection, trailingSection, loading, ...props
}: ComponentProps<'select'> & InputAppearance): ReactNode => {
    const control = <select {...props} data-ui-size={controlSize} data-ui-radius={controlRadius} data-variant={variant}
        aria-busy={loading || props['aria-busy']} className={cx('ui-select', className)} />;
    return inputSections(control, leadingSection, trailingSection, loading);
};

export const NativeSelect = Select;
