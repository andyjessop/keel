'use client';
import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './button';

export const ToggleButton = ({
    pressed,
    onPressedChange,
    onClick,
    ...props
}: ButtonProps & {
    pressed: boolean;
    onPressedChange: (pressed: boolean) => void;
}): ReactNode => {
    return (
        <Button
            {...props}
            aria-pressed={pressed}
            onClick={(e) => {
                onClick?.(e);
                if (!e.defaultPrevented) onPressedChange(!pressed);
            }}
        />
    );
};
