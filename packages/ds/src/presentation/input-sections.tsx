'use client';
import type { ReactNode } from 'react';
import type { ControlSizing } from './control-sizing';

export interface InputAppearance extends ControlSizing {
    variant?: 'default' | 'filled' | 'unstyled';
    leadingSection?: ReactNode;
    trailingSection?: ReactNode;
    loading?: boolean;
}

export function inputSections(input: ReactNode, leading: ReactNode, trailing: ReactNode, loading?: boolean): ReactNode {
    return (
        <span className="ui-input-shell">
            {leading != null && <span data-ui-part="leading">{leading}</span>}
            {input}
            {(loading || trailing != null) && <span data-ui-part="trailing">
                {loading ? <span className="ui-field-spinner" aria-hidden="true" /> : trailing}
            </span>}
        </span>
    );
}
