'use client';
import { useImperativeHandle, useReducer, useRef, type ComponentProps, type ReactNode } from 'react';
import { Field } from '../presentation/field';
import { Button } from '../presentation/button';
import { useFormReset } from './internal/use-form-reset';

export interface FileInputProps
    extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'defaultValue' | 'children' | 'placeholder'> {
    label: string;
    hint?: ReactNode;
    error?: ReactNode;
    placeholder?: string;
    clearable?: boolean;
}

type FileEvent = { type: 'files-changed' | 'form-reset'; names: string[] };
function fileNames(_previous: string[], event: FileEvent): string[] {
    return event.names;
}

export function FileInput({
    label,
    hint,
    error,
    placeholder = 'No file selected',
    clearable = true,
    readOnly,
    ref,
    required,
    disabled,
    form,
    id,
    onChange,
    className,
    ...props
}: FileInputProps): ReactNode {
    const input = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => input.current!, []);
    const [names, send] = useReducer(fileNames, []);
    useFormReset(input, () =>
        send({ type: 'form-reset', names: Array.from(input.current?.files ?? [], (file) => file.name) }),
    );
    function clear() {
        const field = input.current;
        if (!field || field.matches(':disabled') || readOnly) return;
        field.value = '';
        field.focus();
        field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const display = names.length ? names.join(', ') : placeholder;
    return (
        <Field label={label} hint={hint} error={error} id={id} required={required}>
            {(field) => {
                const associations = {
                    'aria-invalid': field['aria-invalid'] ?? props['aria-invalid'],
                    'aria-describedby':
                        [field['aria-describedby'], props['aria-describedby']].filter(Boolean).join(' ') || undefined,
                };
                return (
                    <div className="ui-file-row">
                        <div className="ui-file-control">
                            <input
                                {...props}
                                {...field}
                                ref={input}
                                form={form}
                                type="file"
                                className={className}
                                id={readOnly ? undefined : field.id}
                                hidden={readOnly}
                                disabled={disabled}
                                required={required && !readOnly}
                                {...associations}
                                onChange={(event) => {
                                    send({
                                        type: 'files-changed',
                                        names: Array.from(event.currentTarget.files ?? [], (file) => file.name),
                                    });
                                    onChange?.(event);
                                }}
                            />
                            {readOnly ? (
                                <input
                                    className="ui-input"
                                    {...field}
                                    {...associations}
                                    required={false}
                                    readOnly
                                    disabled={disabled}
                                    value={display}
                                />
                            ) : (
                                <span aria-hidden="true" className="ui-input ui-file-face">
                                    <span className="ui-file-choose">
                                        {props.multiple ? 'Choose files' : 'Choose file'}
                                    </span>
                                    <span>{display}</span>
                                </span>
                            )}
                        </div>
                        {clearable && !readOnly && names.length > 0 && (
                            <Button variant="outline" aria-label={'Clear ' + label} disabled={disabled} onClick={clear}>
                                Clear
                            </Button>
                        )}
                    </div>
                );
            }}
        </Field>
    );
}
