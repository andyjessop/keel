'use client';
import type { ComponentProps, ReactNode } from 'react';
import { cx, type Tone } from './shared';
import type { ControlSizing } from './control-sizing';

export type ButtonProps = ComponentProps<'button'> & ControlSizing & {
    loading?: boolean;
    variant?: 'solid' | 'outline' | 'ghost';
    tone?: Tone;
};

export const Button = ({
    className,
    variant = 'solid',
    tone = 'accent',
    type = 'button',
    loading = false,
    controlSize,
    controlRadius,
    disabled,
    ...props
}: ButtonProps): ReactNode => {
    const buttonType = type === 'submit' || type === 'reset' ? type : 'button';
    return (
        <button
            {...props}
            // Default is button. Submit and reset are forwarded from the caller.
            // eslint-disable-next-line react/button-has-type
            type={buttonType}
            disabled={loading || disabled}
            aria-busy={loading || props['aria-busy']}
            data-loading={loading || undefined}
            data-ui-size={controlSize}
            data-ui-radius={controlRadius}
            data-variant={variant}
            data-tone={tone}
            className={cx('ui-button', className)}
            draggable={false}
        />
    );
};
