import type { ReactNode } from 'react';
import { Badge } from '../presentation/badge';
import { NumberFormatter } from '../presentation/number-formatter';

type Change = { amount: number; comparison: string; tone?: 'success' | 'warning' | 'danger' | 'neutral' };

export function StatCard({ label, value, locale, format, tone, change, indicator }: {
    label: string;
    value: number | bigint | string | null;
    locale?: string;
    format?: Intl.NumberFormatOptions;
    tone?: 'danger';
    change?: Change;
    indicator?: ReactNode;
}) {
    return (
        <dl className="ui-stat-card" data-tone={tone}>
            <dt>{label}</dt>
            <dd className="ui-stat-value">
                {(typeof value === 'number' && Number.isFinite(value)) || typeof value === 'bigint'
                    ? <NumberFormatter value={value} locale={locale} options={format} />
                    : typeof value === 'string' ? value : <span className="ui-stat-unavailable">Unavailable</span>}
            </dd>
            {change && <dd className="ui-stat-comparison">
                <Badge tone={change.tone ?? 'neutral'} variant="light">
                    <NumberFormatter value={change.amount} locale={locale} options={{ style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 }} />
                </Badge>
                <span>{change.comparison}</span>
            </dd>}
            {indicator != null && <dd className="ui-stat-indicator">{indicator}</dd>}
        </dl>
    );
}
