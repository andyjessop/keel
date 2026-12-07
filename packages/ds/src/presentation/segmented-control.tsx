'use client';
import { useId, type ReactNode } from 'react';

export interface SegmentedControlProps {
    label: string;
    options: readonly { value: string; label: string; disabled?: boolean }[];
    name?: string;
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    disabled?: boolean;
    required?: boolean;
    orientation?: 'horizontal' | 'vertical';
}

export function SegmentedControl({ label, options, name, value, defaultValue, onValueChange, disabled,
    required, orientation = 'horizontal' }: SegmentedControlProps): ReactNode {
    const generated = useId();
    const initial = defaultValue ?? options.find(option => !option.disabled)?.value;
    return <fieldset className="ui-segmented" disabled={disabled}>
        <legend className="ui-visually-hidden">{label}</legend>
        <div className="ui-segments" data-orientation={orientation}>
            {options.map(option => <label key={option.value}>
                <input type="radio" name={name ?? generated} value={option.value} disabled={option.disabled}
                    required={required} className="ui-visually-hidden"
                    checked={value === undefined ? undefined : option.value === value}
                    defaultChecked={value === undefined ? option.value === initial : undefined}
                    onChange={() => onValueChange?.(option.value)} />
                <span>{option.label}</span>
            </label>)}
        </div>
    </fieldset>;
}
