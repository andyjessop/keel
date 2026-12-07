import type { ReactNode } from 'react';

export const CircularProgress = ({
    value,
    max = 100,
    label,
}: {
    value?: number;
    max?: number;
    label: string;
}): ReactNode => {
    const validMax = max > 0 ? max : 100;
    const percent = value === undefined ? undefined : Math.max(0, Math.min(100, (value / validMax) * 100));
    return (
        <svg
            className="ui-circular-progress"
            viewBox="0 0 40 40"
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={validMax}
            aria-valuenow={value === undefined ? undefined : Math.max(0, Math.min(validMax, value))}
            data-indeterminate={value === undefined}
        >
            <circle className="ui-progress-track" cx="20" cy="20" r="16" />
            <circle
                className="ui-progress-value"
                cx="20"
                cy="20"
                r="16"
                pathLength="100"
                strokeDasharray={`${percent ?? 25} 100`}
            />
        </svg>
    );
};
