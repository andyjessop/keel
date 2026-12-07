import type { ReactNode } from 'react';
import type { Tone } from './shared';

export function Indicator({ children, count, max = 99, showZero, label, tone = 'accent' }: {
    children: ReactNode;
    count?: number;
    max?: number;
    showZero?: boolean;
    label: string;
    tone?: Tone;
}): ReactNode {
    const visible = count === undefined || count > 0 || (showZero && count === 0);
    return <span className="ui-indicator">
        {children}
        {visible && <>
            <span className="ui-badge ui-indicator-mark" data-tone={tone} data-dot={count === undefined || undefined} aria-hidden="true">
                {count !== undefined && (count > max ? max + '+' : count)}
            </span>
            <span className="ui-visually-hidden">{label}</span>
        </>}
    </span>;
}
