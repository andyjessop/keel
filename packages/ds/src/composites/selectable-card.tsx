'use client';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Checkbox } from '../presentation/checkbox';
import { Radio } from '../presentation/radio';

export interface SelectableCardProps extends Omit<ComponentProps<'input'>, 'type' | 'title' | 'children' | 'role'> {
    type?: 'checkbox' | 'radio';
    title: string;
    description?: string;
    detail?: ReactNode;
}

export function SelectableCard({ title, description, detail, type = 'checkbox', className, ...props }: SelectableCardProps) {
    const id = useId();
    const Choice = type === 'radio' ? Radio : Checkbox;
    return (
        <label className={['ui-selectable-card', className].filter(Boolean).join(' ')}>
            <Choice {...props} aria-labelledby={props['aria-labelledby'] ?? id + '-label'}
                aria-describedby={[description && id + '-description', props['aria-describedby']].filter(Boolean).join(' ') || undefined} />
            <span className="ui-choice-card-content">
                <strong id={id + '-label'}>{title}</strong>
                {description && <span id={id + '-description'}>{description}</span>}
                {detail}
            </span>
        </label>
    );
}
