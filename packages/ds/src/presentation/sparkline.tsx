import { useId, type ReactNode } from 'react';
import { cx } from './shared';
import { toUnixSeconds, type LineChartPoint } from '../chart-data';

export type SparklineProps = {
    /** Accessible name for the condensed series. */
    label: string;
    points: readonly LineChartPoint[];
    className?: string;
};

/** Static SVG. The browser scales the graphic and resolves colours from its theme. */
export const Sparkline = ({ label, points, className }: SparklineProps): ReactNode => {
    const gradient = useId();
    const valid = points
        .map(({ x, y }) => ({ x: toUnixSeconds(x), y }))
        .filter(({ x, y }) => Number.isFinite(x) && Number.isFinite(y));
    let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
    for (const { x, y } of valid) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }
    const coords = valid.map(({ x, y }) => ({
        x: maxX === minX ? 50 : 2 + (96 * (x - minX)) / (maxX - minX),
        y: maxY === minY ? 20 : 38 - (36 * (y - minY)) / (maxY - minY),
    }));
    const line = coords.map(({ x, y }, index) => (index ? 'L' : 'M') + x + ' ' + y).join(' ');
    const first = coords[0],
        last = coords.at(-1);
    return (
        <figure className={cx('ui-sparkline', className)} aria-label={label}>
            <figcaption className="ui-visually-hidden">{label}</figcaption>
            {first && last ? (
                <svg className="ui-sparkline-plot" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                        <linearGradient id={gradient} x2="0" y2="1">
                            <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
                            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                        </linearGradient>
                    </defs>
                    <path d={line + 'L' + last.x + ' 40L' + first.x + ' 40Z'} fill={'url(#' + gradient + ')'} />
                    <path
                        d={coords.length === 1 ? line + 'h0.01' : line}
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>
            ) : (
                <div className="ui-sparkline-empty" aria-hidden="true" />
            )}
        </figure>
    );
};
