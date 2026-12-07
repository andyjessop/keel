import type { ReactNode } from 'react';

export const Stepper = ({
    steps,
    current,
    label = 'Progress',
}: {
    steps: ReactNode[];
    current: number;
    label?: string;
}): ReactNode => {
    return (
        <ol className="ui-stepper" aria-label={label}>
            {steps.map((step, i) => (
                <li
                    key={typeof step === 'string' || typeof step === 'number' ? String(step) : `step-${String(i)}`}
                    aria-current={i === current ? 'step' : undefined}
                    data-complete={i < current}
                >
                    <span className="ui-step-marker" aria-hidden="true">
                        {i < current ? '✓' : i + 1}
                    </span>
                    {step}
                    {i < current && <span className="ui-visually-hidden"> (complete)</span>}
                </li>
            ))}
        </ol>
    );
};
