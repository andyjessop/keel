'use client';
import type { ComponentProps, ReactNode } from 'react';
import { passwordManagerInputProps, type PasswordManagerPolicy } from './password-manager';
import { Field } from './field';
import { Input } from './input';
import type { InputAppearance } from './input-sections';

export const TextField = ({
    label,
    labelAction,
    hint,
    error,
    success,
    required,
    passwordManager,
    autoComplete,
    ...props
}: ComponentProps<'input'> & InputAppearance & {
    label: ReactNode;
    labelAction?: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    success?: ReactNode;
    /** Hint password-manager extensions; does not replace an explicit `autoComplete`. */
    passwordManager?: PasswordManagerPolicy;
}): ReactNode => {
    const pmProps = passwordManager
        ? passwordManagerInputProps(passwordManager, { autoComplete })
        : {};
    return (
        <Field label={label} labelAction={labelAction} hint={hint} error={error} success={success} required={required} id={props.id}>
            {(field) => (
                <Input
                    {...props}
                    {...field}
                    aria-invalid={field['aria-invalid'] ?? props['aria-invalid']}
                    aria-describedby={[...new Set([props['aria-describedby'], field['aria-describedby']]
                        .filter(Boolean).join(' ').split(/\s+/).filter(Boolean))].join(' ') || undefined}
                    {...pmProps}
                    {...(autoComplete !== undefined ? { autoComplete } : {})}
                />
            )}
        </Field>
    );
};
