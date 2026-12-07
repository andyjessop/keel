'use client';
import type { ReactNode } from 'react';
import type { LineChartPoint } from '../chart-data';
import { CartesianChart } from './cartesian-chart';

export type LineChartProps = {
    /** Accessible name for the chart. */
    label: string;
    points: readonly LineChartPoint[];
    /** Series label used in the live legend/cursor values. */
    seriesLabel?: string;
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
    /** Compact axis labels can differ from exact legend and data-table values. */
    formatYTick?: (value: number) => string;
    className?: string;
    /** When true, show the label as a visible figcaption. Default hides it for host headings. */
    showCaption?: boolean;
};

/** Time-series chart using the shared uPlot renderer. */
export const LineChart = (props: LineChartProps): ReactNode => <CartesianChart {...props} />;
