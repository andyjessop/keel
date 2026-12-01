import type { ReactNode } from 'react';

export type Detail = { label: string; value?: ReactNode };

export function DetailsList({ items, stacked, missing = 'Unavailable' }: {
    items: readonly Detail[];
    stacked?: boolean;
    missing?: ReactNode;
}) {
    return (
        <dl className="ui-details-list" data-stacked={stacked || undefined}>
            {items.map(({ label, value }) => (
                <div key={label}>
                    <dt>{label}</dt><dd>{value ?? missing}</dd>
                </div>
            ))}
        </dl>
    );
}
