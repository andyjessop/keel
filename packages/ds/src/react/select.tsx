'use client';
import type { ComponentProps, ReactNode } from 'react';
import { NativeSelect } from '../presentation/native-select';
import { Combobox, type ComboboxProps } from './combobox';
import { MultiSelect, type MultiSelectProps } from './multi-select';

type SingleSelectProps = Omit<ComboboxProps,
    'selectOnly' | 'searchable' | 'inputValue' | 'defaultInputValue' | 'onInputValueChange'> & { multiple?: false };
type MultipleSelectProps = MultiSelectProps & { multiple: true };
export type SelectProps = SingleSelectProps | MultipleSelectProps | ComponentProps<typeof NativeSelect>;

export function Select(props: SelectProps): ReactNode {
    // Existing callers with option children depend on native events, refs and form behaviour.
    if (!('options' in props)) return <NativeSelect {...props} />;
    if (props.multiple) {
        const { multiple, ...picker } = props;
        return <MultiSelect {...picker} />;
    }
    const { multiple, ...picker } = props;
    return <Combobox {...picker} selectOnly />;
}
