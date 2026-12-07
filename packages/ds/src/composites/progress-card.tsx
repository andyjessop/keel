import { useId, type ReactNode } from 'react';
import { Progress } from '../presentation/progress';
import { CircularProgress } from '../presentation/circular-progress';
import { SectionedCard } from './sectioned-card';

type Segment = { label: string; value: number; tone?: 'accent' | 'success' | 'warning' | 'danger' | 'neutral' };
type ProgressDisplay = { value?: number; max?: number; variant?: 'bar' | 'ring'; segments?: never }
    | { segments: readonly Segment[]; value?: never; max?: never; variant?: never };

export function ProgressCard({ title, description, footer, label = 'Progress', ...display }: ProgressDisplay & {
    title: string;
    description?: ReactNode;
    footer?: ReactNode;
    label?: string;
}) {
    const id = useId();
    const segments = display.segments?.filter(segment => Number.isFinite(segment.value) && segment.value >= 0);
    const total = segments?.reduce((sum, segment) => sum + segment.value, 0) ?? 0;
    const max = typeof display.max === 'number' && display.max > 0 && Number.isFinite(display.max) ? display.max : 100;
    const value = typeof display.value === 'number' && Number.isFinite(display.value)
        ? Math.min(max, Math.max(0, display.value)) : undefined;
    return (
        <SectionedCard title={title} description={description} footer={footer}>
            {segments ? <div role="group" aria-labelledby={id} className="ui-progress-breakdown">
                <strong id={id}>{label}</strong>
                <div className="ui-progress-segments" aria-hidden="true">
                    {total > 0 && segments.map(segment => (
                        <span key={segment.label} data-tone={segment.tone}
                            style={{ flexBasis: (100 * segment.value / total) + '%' }} />
                    ))}
                </div>
                <dl>{segments.map(segment => <div key={segment.label}>
                    <dt><span className="ui-progress-key" data-tone={segment.tone} aria-hidden="true" />{segment.label}</dt>
                    <dd>{segment.value}</dd>
                </div>)}</dl>
            </div> : <div className="ui-progress-measure">
                {display.variant === 'ring' ? <CircularProgress label={label} value={value} max={max} />
                    : <Progress label={label} value={value} max={max} />}
                {value !== undefined && <span aria-hidden="true">{value} / {max}</span>}
            </div>}
        </SectionedCard>
    );
}
