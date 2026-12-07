import type { ReactNode } from 'react';

export function StatGroup({ label, children }: { label: string; children: ReactNode }) {
    return <div className="ui-stat-group" role="group" aria-label={label}>{children}</div>;
}
