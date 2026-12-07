'use client';
import { useMemo, type ReactNode } from 'react';
import { CartesianChart } from './cartesian-chart';
import type { LineChartProps } from './line-chart';

/** Categorical bars share the line chart's theme, sizing and live legend. */
export const BarChart = ({
    data,
    categoryLabel = 'Category',
    ...props
}: Omit<LineChartProps, 'points' | 'formatX'> & {
    data: readonly { label: string; value: number }[];
    categoryLabel?: string;
}): ReactNode => {
    const valid = useMemo(() => data.filter((point) => Number.isFinite(point.value)), [data]);
    const categories = useMemo(() => valid.map((point) => point.label), [valid]);
    const points = useMemo(() => valid.map((point, index) => ({ x: index, y: point.value })), [valid]);
    const formatX = useMemo(
        () =>
            (value: number): string =>
                categories[value] ?? '',
        [categories],
    );
    return (
        <CartesianChart
            {...props}
            points={points}
            categories={categories}
            categoryLabel={categoryLabel}
            formatX={formatX}
        />
    );
};
