'use client';
import { useId, type ComponentProps } from 'react';
import { PasswordInput } from '../react/password-input';
import { Progress } from '../presentation/progress';

export function PasswordStrengthField({ strength, ...props }: ComponentProps<typeof PasswordInput> & {
    strength?: { score: 0 | 1 | 2 | 3 | 4; label: string };
}) {
    const id = useId();
    const description = [props['aria-describedby'], strength && id].filter(Boolean).join(' ') || undefined;
    return (
        <div className="ui-password-strength">
            <PasswordInput {...props} aria-describedby={description} />
            {strength && <div className="ui-password-strength-feedback">
                <Progress value={strength.score} max={4} label="Password strength" />
                <small id={id} role="status">{strength.label}</small>
            </div>}
        </div>
    );
}
