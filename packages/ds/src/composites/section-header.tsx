import type { ReactNode } from 'react';

export interface SectionHeaderProps {
    title: string;
    heading?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
    id?: string;
    description?: ReactNode;
    actions?: ReactNode;
}

export function SectionHeader({ title, heading: Heading = 'h2', id, description, actions }: SectionHeaderProps) {
    return (
        <header className="ui-section-header">
            <div><Heading id={id}>{title}</Heading>{description != null && <p>{description}</p>}</div>
            {actions != null && <div className="ui-section-actions">{actions}</div>}
        </header>
    );
}
