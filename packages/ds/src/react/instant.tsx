'use client';
import { useEffect, useReducer, type ReactNode } from 'react';
import { TooltipAnchor, type TooltipOptions } from './internal/tooltip-anchor';
import { formatInstantDisplay, type FormatInstantInput } from './format';
import { cx } from '../presentation/shared';

export interface InstantProps extends Omit<FormatInstantInput, 'nowMs' | 'iso'> {
    value: string;
    className?: string;
    invalidLabel?: string;
    /** Pin the reference time. Live relative labels refresh once per minute. */
    now?: number;
    live?: boolean;
    tooltipOptions?: TooltipOptions;
}

function InstantLabel({
    value,
    now,
    display,
    deadline,
    locale,
    timeZone,
    className,
    tooltipOptions,
    invalidLabel = 'Unknown time',
}: InstantProps): ReactNode {
    const { dateTime, valid, label, tooltipAbsolute } = formatInstantDisplay({
        iso: value,
        nowMs: now,
        display,
        deadline,
        locale,
        timeZone,
    });
    if (!tooltipAbsolute) {
        return (
            <time dateTime={dateTime} className={cx('ui-instant', className)}>
                {valid ? label : invalidLabel}
            </time>
        );
    }
    return (
        <TooltipAnchor label={tooltipAbsolute} options={tooltipOptions} className={className}>
            {(props) => (
                <time {...props} className="ui-instant" dateTime={dateTime} tabIndex={0}>
                    {label}
                </time>
            )}
        </TooltipAnchor>
    );
}

function clockTick(_now: number, event: { type: 'tick'; now: number }): number {
    return event.now;
}

function ClockedInstant(props: InstantProps): ReactNode {
    const [now, dispatch] = useReducer(clockTick, undefined, Date.now);
    useEffect(() => {
        if (props.live === false) return;
        dispatch({ type: 'tick', now: Date.now() });
        const timer = setInterval(() => dispatch({ type: 'tick', now: Date.now() }), 60_000);
        return () => clearInterval(timer);
    }, [props.live]);
    return <InstantLabel {...props} now={now} />;
}

export const Instant = (props: InstantProps): ReactNode => {
    if (
        props.now !== undefined ||
        (props.display === 'absolute' && !props.deadline) ||
        !Number.isFinite(Date.parse(props.value))
    ) {
        return <InstantLabel {...props} />;
    }
    return <ClockedInstant {...props} />;
};
