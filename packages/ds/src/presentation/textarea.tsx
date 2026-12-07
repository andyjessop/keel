'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './shared';
import { type InputAppearance, inputSections } from './input-sections';

export const Textarea = ({
    className, controlSize, controlRadius, variant, leadingSection, trailingSection, loading, ...props
}: ComponentProps<'textarea'> & InputAppearance): ReactNode => {
    const control = <textarea {...props} data-ui-size={controlSize} data-ui-radius={controlRadius} data-variant={variant}
        aria-busy={loading || props['aria-busy']} className={cx('ui-textarea', className)} />;
    return inputSections(control, leadingSection, trailingSection, loading);
};

export const TextareaAutosize = Textarea;
