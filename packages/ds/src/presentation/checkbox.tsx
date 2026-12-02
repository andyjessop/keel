'use client';
import { useCallback, type ComponentProps, type ReactNode } from 'react';
import { cx } from './shared';
import type { ControlSize } from './control-sizing';

export const Checkbox = ({
    indeterminate = false,
    controlSize,
    className,
    ref,
    onChange,
    ...props
}: Omit<ComponentProps<'input'>, 'type'> & { indeterminate?: boolean; controlSize?: ControlSize }): ReactNode => {
    // Mixed is a DOM property. The browser owns checked, reset and keyboard input.
    const inputRef = useCallback((node: HTMLInputElement | null) => {
        if (node) node.indeterminate = indeterminate;
        if (typeof ref === 'function') return ref(node);
        if (ref) ref.current = node;
    }, [indeterminate, ref]);
    return (
        <input
            {...props}
            data-ui-size={controlSize}
            type="checkbox"
            className={cx('ui-choice', className)}
            ref={inputRef}
            onChange={event => {
                event.currentTarget.indeterminate = indeterminate;
                onChange?.(event);
            }}
        />
    );
};
