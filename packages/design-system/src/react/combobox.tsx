'use client';
import { useId, type ReactNode } from 'react';
import { attachCombobox, type ComboBoxOptions, type ComboBoxValueRequest } from '../behaviours/combobox';
import type { ChangeHandler, Request } from '../internal/controller';
import { useController } from './use-controller';

export interface ComboboxOption {
    value: string;
    label: string;
    disabled?: boolean;
}
export interface ValueRequest extends Request<string | null, 'select' | 'clear' | 'reset'> {
    label: string;
}
/** The adapter keeps its original narrow props; the controller options are mapped from them. */
/** Popup placement hints, kept from the removed legacy positioning module. */
interface PositionOptions {
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
}

export interface ComboboxProps extends PositionOptions {
    options: readonly ComboboxOption[];
    value?: string | null;
    defaultValue?: string | null;
    inputValue?: string;
    defaultInputValue?: string;
    disabled?: boolean;
    loading?: boolean;
    onValueChange?: ChangeHandler<ValueRequest>;
    onInputValueChange?: ChangeHandler<Request<string, 'input' | 'select' | 'blur' | 'clear' | 'reset'>>;
    onOpenChange?: (open: boolean) => void;
    label: string;
    name?: string;
    placeholder?: string;
    description?: string;
    invalid?: boolean;
}

const legacyReason = (reason: ComboBoxValueRequest['reason']): ValueRequest['reason'] => (reason === 'clear' || reason === 'reset' ? reason : 'select');

export const Combobox = ({ label, name, placeholder, description, invalid, options, side, align, onValueChange, onInputValueChange, onOpenChange, ...rest }: ComboboxProps): ReactNode => {
    const id = useId();
    const controller: ComboBoxOptions = {
        ...(rest.value !== undefined ? { value: rest.value } : {}),
        ...(rest.defaultValue !== undefined ? { defaultValue: rest.defaultValue } : {}),
        ...(rest.inputValue !== undefined ? { inputValue: rest.inputValue } : {}),
        ...(rest.defaultInputValue !== undefined ? { defaultInputValue: rest.defaultInputValue } : {}),
        ...(rest.disabled !== undefined ? { disabled: rest.disabled } : {}),
        ...(rest.loading !== undefined ? { loading: rest.loading } : {}),
        ...(invalid !== undefined ? { invalid } : {}),
        ...(name ? { name } : {}),
        ...(side ? { popover: { placement: side === 'top' || side === 'bottom' ? (align && align !== 'center' ? `${side} ${align}` : side) : side } } : {}),
        disabledKeys: options.filter((option) => option.disabled).map((option) => option.value),
        onValueRequest: (request) =>
            onValueChange?.({ value: request.value as string | null, label: request.label, reason: legacyReason(request.reason), ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}) }) as boolean | undefined,
        onInputRequest: (request) =>
            onInputValueChange?.({
                value: request.value,
                reason: request.reason === 'composition' ? 'input' : request.reason === 'commit' || request.reason === 'escape' ? 'blur' : request.reason,
                ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}),
            }) as boolean | undefined,
        ...(onOpenChange ? { onOpenChange: (open: boolean) => onOpenChange(open) } : {}),
    };
    const { root } = useController(attachCombobox, controller);
    const selected = options.find((option) => option.value === (rest.value ?? rest.defaultValue));
    return (
        <div ref={root} data-ui-root="combobox" className="ui-field">
            <label htmlFor={id}>{label}</label>
            <div data-ui-part="group">
                <input
                    id={id}
                    data-ui-part="input"
                    className="ui-input"
                    aria-describedby={description ? `${id}-description` : undefined}
                    placeholder={placeholder}
                    defaultValue={rest.inputValue ?? rest.defaultInputValue ?? selected?.label ?? ''}
                />
            </div>
            {description && <small id={`${id}-description`}>{description}</small>}
            <div id={`${id}-list`} data-ui-part="popup" className="ui-popup" aria-label={label}>
                <div data-ui-part="listbox" id={`${id}-listbox`}>
                    {options.map((option) => (
                        <div className="ui-option" data-ui-part="item" data-ui-key={option.value} key={option.value}>
                            {option.label}
                        </div>
                    ))}
                    <div data-ui-part="empty" hidden>
                        {rest.loading ? 'Loading…' : 'No results'}
                    </div>
                </div>
            </div>
            <span data-ui-part="status" className="ui-visually-hidden" />
        </div>
    );
};
