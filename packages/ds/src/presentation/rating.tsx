'use client';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from './shared';
import type { ControlSize } from './control-sizing';

export const Rating = ({
    label,
    name,
    value,
    defaultValue,
    onValueChange,
    className, style, controlSize, max = 5,
    disabled = false,
}: {
    label: string;
    name?: string;
    value?: number;
    defaultValue?: number;
    onValueChange?: (value: number) => void;
    className?: string;
    style?: ComponentProps<'fieldset'>['style'];
    controlSize?: ControlSize;
    max?: number;
    disabled?: boolean;
}): ReactNode => {
    const id = useId();
    const count = Number.isFinite(max) ? Math.max(1, Math.floor(max)) : 5;
    const selected = value !== undefined && Number.isInteger(value) && value >= 1 && value <= count ? value : undefined;
    return (
        <fieldset className={cx('ui-rating', className)} data-ui-size={controlSize} style={style} disabled={disabled}>
            <legend>{label}</legend>
            {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
                <label key={n} htmlFor={`${id}-${String(n)}`}>
                    <input
                        id={`${id}-${String(n)}`}
                        type="radio"
                        name={name ?? id}
                        value={n}
                        checked={value === undefined ? undefined : selected === n}
                        defaultChecked={value === undefined ? defaultValue === n : undefined}
                        onChange={() => {
                            onValueChange?.(n);
                        }}
                    />
                    <span aria-hidden="true" data-filled={value === undefined ? undefined : selected !== undefined && n <= selected}>
                        ★
                    </span>
                    <span className="ui-visually-hidden">
                        {n} of {count}
                    </span>
                </label>
            ))}
        </fieldset>
    );
};
