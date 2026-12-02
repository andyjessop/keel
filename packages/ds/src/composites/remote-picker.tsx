'use client';
import { Combobox, type ComboboxOption, type ComboboxProps } from '../react/combobox';
import { MultiSelect, type MultiSelectProps } from '../react/multi-select';

export type RemotePickerResult =
    | { phase: 'loading' }
    | { phase: 'ready'; options: readonly ComboboxOption[] }
    | { phase: 'error'; message: string };

type Owner = {
    result: RemotePickerResult;
    onQueryChange: (query: string) => void;
    onRetry?: () => void;
};
type Owned = 'options' | 'loading' | 'lookupError' | 'onRetry' | 'inputValue' | 'defaultInputValue'
    | 'onInputValueChange' | 'filterOptions' | 'searchable' | 'selectOnly';

export type RemotePickerProps = Owner & (
    (Omit<MultiSelectProps, Owned> & { multiple: true; query: string }) |
    (Omit<ComboboxProps, Owned> & { multiple?: false })
);

export function RemotePicker({ result, onQueryChange, onRetry, ...props }: RemotePickerProps) {
    const lookup: Pick<ComboboxProps, 'inputValue' | 'options' | 'loading' | 'lookupError' | 'onRetry' | 'filterOptions' | 'onInputValueChange'> = {
        options: result.phase === 'ready' ? result.options : [],
        loading: result.phase === 'loading',
        lookupError: result.phase === 'error' ? result.message : undefined,
        onRetry,
        filterOptions: false,
        onInputValueChange: event => {
            if (event.reason === 'input') onQueryChange(event.value);
            if (event.reason === 'clear' || event.reason === 'reset' || event.reason === 'select' ||
                (!props.multiple && event.reason === 'blur' && result.phase !== 'error'))
                onQueryChange('');
        },
    };
    if (props.multiple) {
        const { multiple: _multiple, query, ...picker } = props;
        return <MultiSelect {...picker} {...lookup} inputValue={query} />;
    }
    const { multiple: _multiple, ...picker } = props;
    return <Combobox {...picker} {...lookup} searchable />;
}
