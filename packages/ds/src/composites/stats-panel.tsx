import type { ReactNode } from 'react';
import { Alert } from '../presentation/alert';
import { Button } from '../presentation/button';
import { SectionedCard } from './sectioned-card';

type Status = { phase: 'ready' } | { phase: 'loading'; message?: string }
    | { phase: 'error'; message: string; onRetry?: () => void };

export function StatsPanel({ title, description, controls, status = { phase: 'ready' }, children }: {
    title: string;
    description?: ReactNode;
    controls?: ReactNode;
    status?: Status;
    children?: ReactNode;
}) {
    return (
        <SectionedCard title={title} description={description} actions={controls}>
            <div className="ui-stats-panel-content">
                {status.phase === 'loading' && <p role="status">{status.message ?? 'Updating stats…'}</p>}
                {status.phase === 'error' && <Alert tone="danger" role="alert"
                    action={status.onRetry && <Button onClick={status.onRetry}>Retry stats</Button>}>{status.message}</Alert>}
                <div aria-busy={status.phase === 'loading' || undefined}>{children}</div>
            </div>
        </SectionedCard>
    );
}
