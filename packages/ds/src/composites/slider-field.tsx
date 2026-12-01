'use client';
import { useReducer, useRef } from 'react';
import { Field } from '../presentation/field';
import { NumberField } from '../presentation/number-field';
import { Slider } from '../presentation/slider';
import { useFormReset } from '../react/internal/use-form-reset';

type Bounds = { min: number; max: number; step: number };
type State = { value: number; draft: string; invalid: boolean; bounds: Bounds };
type Event = { type: 'number'; draft: string; value: number; valid: boolean }
    | { type: 'range' | 'reset'; value: number }
    | { type: 'bounds'; bounds: Bounds };

function fit(value: number, { min, max, step }: Bounds): number {
    const bounded = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
    const availableSteps = Math.floor(Number(((max - min) / step).toPrecision(15)));
    const steps = Math.min(availableSteps, Math.round((bounded - min) / step));
    return Number((min + steps * step).toPrecision(15));
}

function numericDraft(state: State, event: Event): State {
    if (event.type === 'number') {
        return { ...state, value: event.valid ? event.value : state.value, draft: event.draft, invalid: !event.valid };
    }
    const bounds = event.type === 'bounds' ? event.bounds : state.bounds;
    const value = event.type === 'bounds' ? fit(state.value, bounds) : event.value;
    return { value, draft: String(value), invalid: false, bounds };
}

export function SliderField({ label, name, min = 0, max = 100, step = 1, defaultValue = min, disabled, form, onValueChange }: {
    label: string;
    name?: string;
    min?: number;
    max?: number;
    step?: number;
    defaultValue?: number;
    disabled?: boolean;
    form?: string;
    onValueChange?: (value: number) => void;
}) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min || !Number.isFinite(step) || step <= 0)
        throw new RangeError('SliderField needs finite bounds and a positive step');
    const bounds = { min, max, step };
    const resetValue = fit(defaultValue, bounds);
    const [state, send] = useReducer(numericDraft, resetValue, value => ({ value, draft: String(value), invalid: false, bounds }));
    if (min !== state.bounds.min || max !== state.bounds.max || step !== state.bounds.step) send({ type: 'bounds', bounds });
    const input = useRef<HTMLInputElement>(null);
    const markEdit = useFormReset(input, () => {
        send({ type: 'reset', value: resetValue });
        onValueChange?.(resetValue);
    });
    const error = state.invalid ? `Enter a value between ${min} and ${max} in steps of ${step}.` : undefined;
    return (
        <Field label={label} error={error} required>
            {field => <div className="ui-paired-fields ui-slider-field">
                <NumberField {...field} ref={input} name={name} form={form} min={min} max={max} step={step} disabled={disabled}
                    value={state.draft} onChange={event => {
                        const number = event.currentTarget;
                        markEdit();
                        send({ type: 'number', draft: number.value, value: number.valueAsNumber, valid: number.validity.valid });
                        if (number.validity.valid) onValueChange?.(number.valueAsNumber);
                    }} />
                <Slider aria-label={label + ' slider'} min={min} max={max} step={step} value={state.value} disabled={disabled}
                    onChange={event => {
                        const value = event.currentTarget.valueAsNumber;
                        markEdit();
                        send({ type: 'range', value });
                        onValueChange?.(value);
                    }} />
            </div>}
        </Field>
    );
}
