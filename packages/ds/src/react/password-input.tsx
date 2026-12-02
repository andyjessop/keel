'use client';
import { useId, useImperativeHandle, useReducer, useRef, type ComponentProps, type ReactNode } from 'react';
import { TextField } from '../presentation/text-field';
import { useFormReset } from './internal/use-form-reset';

export interface PasswordInputProps extends Omit<ComponentProps<typeof TextField>, 'type' | 'trailingSection'> {
    visible?: boolean;
    defaultVisible?: boolean;
    onVisibleChange?: (visible: boolean) => void;
}
type VisibilityEvent = 'reveal' | 'conceal';
function visibility(_visible: boolean, event: VisibilityEvent) {
    return event === 'reveal';
}

export function PasswordInput({
    visible,
    defaultVisible = false,
    onVisibleChange,
    ref,
    ...props
}: PasswordInputProps): ReactNode {
    const [internal, dispatch] = useReducer(visibility, defaultVisible);
    const generated = useId();
    const id = props.id ?? generated;
    const input = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => input.current!, []);
    const revealed = visible ?? internal;
    function request(event: VisibilityEvent) {
        if (visible === undefined) dispatch(event);
        onVisibleChange?.(event === 'reveal');
    }
    const supersedeReset = useFormReset(input, () => {
        if (revealed) request('conceal');
    });
    return (
        <TextField
            {...props}
            id={id}
            ref={input}
            type={revealed ? 'text' : 'password'}
            trailingSection={
                <button
                    type="button"
                    className="ui-password-reveal"
                    disabled={props.disabled}
                    aria-label="Show password"
                    aria-pressed={revealed}
                    aria-controls={id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { supersedeReset(); request(revealed ? 'conceal' : 'reveal'); }}
                >
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        aria-hidden="true"
                    >
                        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="2.5" />
                        {revealed && <path d="m3 3 18 18" />}
                    </svg>
                </button>
            }
        />
    );
}
