import type { ReactNode } from 'react';

export function SelectionToolbar({ label = 'Selection actions', count, children }: {
    label?: string;
    count: number;
    children: ReactNode;
}) {
    return (
        <div className="ui-selection-toolbar" role="group" aria-label={label}>
            <span role="status">{count} selected</span>
            <div className="ui-section-actions">{children}</div>
        </div>
    );
}
