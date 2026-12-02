'use client';
import type { ComponentProps } from 'react';
import { NumberField } from '../presentation/number-field';
import { Field } from '../presentation/field';
import { NativeSelect } from '../presentation/native-select';

export function MoneyField({ label, currencyLabel = 'Currency', currencies, currency, hint, error, ...amount }:
    Omit<ComponentProps<typeof NumberField>, 'children'> & {
        label: string;
        currencyLabel?: string;
        currencies: readonly { value: string; label: string }[];
        currency: Pick<ComponentProps<'select'>, 'name' | 'value' | 'defaultValue' | 'onChange' | 'disabled'>;
        hint?: string;
        error?: string;
    }) {
    return (
        <Field label={label} hint={hint} error={error} required={amount.required} id={amount.id}>
            {field => <div className="ui-paired-fields">
                <NumberField step="any" {...amount} {...field}
                    aria-describedby={[field['aria-describedby'], amount['aria-describedby']].filter(Boolean).join(' ') || undefined}
                    aria-invalid={field['aria-invalid'] ?? amount['aria-invalid']} />
                <NativeSelect {...currency} form={amount.form} disabled={amount.disabled || currency.disabled}
                    aria-label={currencyLabel}>
                    {currencies.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </NativeSelect>
            </div>}
        </Field>
    );
}
