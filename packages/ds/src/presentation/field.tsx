'use client';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from './shared';

export const Field = ({
    label,
    labelAction,
    hint,
    error,
    success,
    required,
    children,
    id: provided,
    className,
    ...props
}: Omit<ComponentProps<'div'>, 'children'> & {
    label: ReactNode;
    labelAction?: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    success?: ReactNode;
    required?: boolean;
    children: (props: { required?: boolean; 'data-success'?: boolean; id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode;
}): ReactNode => {
    const generated = useId();
    const id = provided ?? generated;
    const description =
        [hint ? `${id}-hint` : null, error ? `${id}-error` : success ? `${id}-success` : null].filter(Boolean).join(' ') || undefined;
    const caption = <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>;
    return (
        <div className={cx('ui-field', className)} {...props}>
            {labelAction != null ? <div className="ui-field-label-row">{caption}{labelAction}</div> : caption}
            {children({
                id,
                ...(required === undefined ? {} : {required}),
                'data-success': !error && success ? true : undefined,
                'aria-describedby': description,
                'aria-invalid': error ? true : undefined,
            })}
            {hint && <small id={`${id}-hint`}>{hint}</small>}
            {!error && success && <small className="ui-success" id={`${id}-success`}>{success}</small>}
            {error && (
                <small className="ui-error" id={`${id}-error`}>
                    {error}
                </small>
            )}
        </div>
    );
};
