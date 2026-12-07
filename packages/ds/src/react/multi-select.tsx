'use client';
import { useReducer, useRef, type ReactNode } from 'react';
import { Chip } from '../presentation/chip';
import { Button } from '../presentation/button';
import { Combobox, type ComboboxOption, type ComboboxProps } from './combobox';

type Reason = 'select' | 'remove' | 'clear' | 'reset';
export interface MultiSelectProps
    extends Omit<ComboboxProps, 'value' | 'defaultValue' | 'onValueChange' | 'ref' | 'searchable' | 'selectOnly'> {
    value?: readonly string[];
    defaultValue?: readonly string[];
    onValueChange?: (request: { value: string[]; reason: Reason }) => boolean | void;
}

type MembershipEvent =
    | { type: 'select'; item: ComboboxOption }
    | { type: 'remove'; value: string }
    | { type: 'clear' }
    | { type: 'reset'; items: ComboboxOption[] }
    | { type: 'reconcile'; items: ComboboxOption[] };

function membership(state: ComboboxOption[], event: MembershipEvent): ComboboxOption[] {
    switch (event.type) {
        case 'select':
            return event.item.disabled || state.some((item) => item.value === event.item.value)
                ? state
                : [...state, event.item];
        case 'remove':
            return state.filter((item) => item.disabled || item.value !== event.value);
        case 'clear':
            return state.filter((item) => item.disabled);
        case 'reset':
        case 'reconcile':
            return event.items;
    }
}

function resolve(ids: readonly string[], options: readonly ComboboxOption[], previous: readonly ComboboxOption[]) {
    const known = new Map([...previous, ...options].map((option) => [option.value, option]));
    return [...new Set(ids)].map((value) => known.get(value) ?? { value, label: value });
}

/** The combobox owns the search interaction. The membership machine owns committed pills. */
export function MultiSelect({
    value,
    defaultValue,
    onValueChange,
    label,
    name,
    options,
    disabled,
    readOnly,
    clearable = true,
    ...props
}: MultiSelectProps): ReactNode {
    const input = useRef<HTMLInputElement>(null);
    const defaults = useRef(defaultValue ?? []);
    const controlled = useRef(value !== undefined);
    const [stored, dispatch] = useReducer(membership, value ?? defaults.current, (ids) => resolve(ids, options, []));
    if (controlled.current !== (value !== undefined)) throw new Error('MultiSelect cannot switch control mode');
    const chosen = resolve(value ?? stored.map((item) => item.value), options, stored);
    if (
        chosen.length !== stored.length ||
        chosen.some(
            (item, index) =>
                item.value !== stored[index]?.value ||
                item.label !== stored[index]?.label ||
                item.disabled !== stored[index]?.disabled,
        )
    ) {
        dispatch({ type: 'reconcile', items: chosen });
    }
    const selected = new Set(chosen.map((item) => item.value));
    const remaining = options.filter((item) => !selected.has(item.value));
    function request(event: Exclude<MembershipEvent, { type: 'reconcile' }>) {
        if (event.type !== 'reset' && (disabled || readOnly)) return false;
        const next = membership(chosen, event);
        if (onValueChange?.({ value: next.map((item) => item.value), reason: event.type }) === false) return false;
        if (!controlled.current) dispatch(event);
        return true;
    }
    function remove(item: ComboboxOption) {
        request({ type: 'remove', value: item.value });
        input.current?.focus();
    }
    const inputContent = chosen.length > 0 ? {
        leading: (
            <div role="group" aria-label={'Selected ' + label} className="ui-selection-pills">
                {chosen.map((item) =>
                    disabled || readOnly || item.disabled ? (
                        <Chip key={item.value}>{item.label}</Chip>
                    ) : (
                        <Chip key={item.value} deleteLabel={'Remove ' + item.label} onDelete={() => remove(item)}>
                            {item.label}
                        </Chip>
                    ),
                )}
            </div>
        ),
        trailing: clearable && !disabled && !readOnly && chosen.some((item) => !item.disabled) && (
            <Button
                variant="ghost"
                controlSize="small"
                aria-label={'Clear ' + label}
                onClick={() => {
                    request({ type: 'clear' });
                    input.current?.focus();
                }}
            >
                Clear
            </Button>
        ),
    } : undefined;
    return (
        <div
            className="ui-field"
            data-ui-root="multi-select"
            onKeyDown={(event) => {
                if (
                    event.target === input.current &&
                    event.key === 'Backspace' &&
                    !event.nativeEvent.isComposing &&
                    !input.current?.value &&
                    !disabled &&
                    !readOnly
                ) {
                    const last = chosen
                        .slice()
                        .reverse()
                        .find((item) => !item.disabled);
                    if (last) {
                        event.preventDefault();
                        remove(last);
                    }
                }
            }}
        >
            <Combobox
                {...props}
                ref={input}
                label={label}
                inputContent={inputContent}
                options={remaining}
                value={null}
                disabled={disabled}
                readOnly={readOnly}
                searchable
                onInputValueChange={(event) =>
                    props.onInputValueChange?.(event.reason === 'select' ? { ...event, value: '' } : event)
                }
                onValueChange={(selection) => {
                    if (selection.reason === 'reset')
                        return request({ type: 'reset', items: resolve(defaults.current, options, stored) });
                    const option = remaining.find((item) => item.value === selection.value);
                    return option ? request({ type: 'select', item: option }) : false;
                }}
            />
            {name &&
                chosen.map((item) => (
                    <input key={item.value} type="hidden" name={name} value={item.value} disabled={disabled} />
                ))}
        </div>
    );
}
