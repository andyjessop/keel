'use client';
import { useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import type { AlignedData, Options } from 'uplot';
import { toUnixSeconds } from '../chart-data';
import { Accordion } from '../presentation/accordion';
import { Table } from '../presentation/table';
import { cx } from '../presentation/shared';
import { UPlot } from './uplot';
import UPlotLib from 'uplot';
import type { LineChartProps } from './line-chart';
import '../css/charts.css';

type ChartPalette = {
    stroke: string;
    fill: string;
    grid: string;
    axis: string;
    font: string;
    surface: string;
    endPadding: number;
    lineWidth: number;
    pointSize: number;
    cursorSize: number;
    ruleWidth: number;
    axisLabelSize: number;
    axisSize: number;
    axisSpace: number;
    axisGap: number;
    valueAxisMin: number;
    valueAxisSpace: number;
    valueAxisPadding: number;
    barWidth: number;
    barMaxSize: number;
};

function chartPalette(current: ChartPalette | null, event: {type: 'appearanceMeasured'; palette: ChartPalette}): ChartPalette {
    if (current && Object.entries(current).every(([key, value]) => Object.is(value, event.palette[key as keyof ChartPalette]))) return current;
    return event.palette;
}

function readPalette(element: HTMLElement): ChartPalette {
    // Resolve light-dark(), colour mixes and relative font units in the chart's theme scope.
    // Canvas cannot resolve CSS custom properties, and uPlot requires pixel font sizes.
    const probe = document.createElement('span');
    probe.style.fontFamily = 'var(--ui-line-chart-font-family, var(--ui-body-font, system-ui))';
    probe.style.fontSize = 'var(--ui-line-chart-font-size, var(--ui-caption-size, 0.75rem))';
    element.append(probe);
    const resolve = (value: string): string => {
        probe.style.color = value;
        return getComputedStyle(probe).color;
    };
    const stroke = resolve('var(--ui-line-chart-stroke, var(--ui-chart-1))');
    const fill = resolve(`color-mix(in srgb, ${stroke} var(--ui-chart-fill-weight), transparent)`);
    const grid = resolve('var(--ui-line-chart-grid, var(--ui-chart-grid))');
    const axis = resolve('var(--ui-line-chart-axis, var(--ui-chart-axis))');
    const surface = resolve('var(--ui-surface)');
    const style = getComputedStyle(probe);
    const font = `${style.fontSize} ${style.fontFamily}`;
    const length = (token: string): number => {
        probe.style.width = `var(${token})`;
        return Number.parseFloat(getComputedStyle(probe).width);
    };
    // Resolve lengths through a box so rem-based host overrides remain valid for canvas.
    probe.style.display = 'block';
    const dimensions = {
        endPadding: length('--ui-chart-end-padding'),
        lineWidth: length('--ui-chart-line-width'),
        pointSize: length('--ui-chart-point-size'),
        cursorSize: length('--ui-chart-cursor-size'),
        ruleWidth: length('--ui-border-width'),
        axisLabelSize: length('--ui-chart-axis-label-size'),
        axisSize: length('--ui-chart-axis-size'),
        axisSpace: length('--ui-chart-axis-space'),
        axisGap: length('--ui-chart-axis-gap'),
        valueAxisMin: length('--ui-chart-value-axis-min'),
        valueAxisSpace: length('--ui-chart-value-axis-space'),
        valueAxisPadding: length('--ui-chart-value-axis-padding'),
    };
    probe.style.width = 'var(--ui-bar-chart-max-size, 3rem)';
    const barMaxSize = Number.parseFloat(getComputedStyle(probe).width);
    const barWidth = Number.parseFloat(getComputedStyle(element).getPropertyValue('--ui-bar-chart-width')) || 0.6;
    probe.remove();
    return { stroke, fill, grid, axis, surface, font, ...dimensions, barWidth, barMaxSize };
}

function defaultFormatX(value: number): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(value * 1_000),
    );
}

function defaultFormatY(value: number): string {
    return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(value);
}

/**
 * Design-system line chart built on the local uPlot React host.
 * Canvas colours come from `--ui-chart-*` / optional `--ui-line-chart-*` tokens.
 */
export const CartesianChart = ({
    label,
    points,
    seriesLabel = 'Value',
    formatX = defaultFormatX,
    formatY = defaultFormatY,
    formatYTick = formatY,
    className,
    showCaption = false,
    categories,
    categoryLabel = 'Category',
}: LineChartProps & { categories?: readonly string[]; categoryLabel?: string }): ReactNode => {
    const hostRef = useRef<HTMLElement>(null);
    const [palette, dispatch] = useReducer(chartPalette, null);
    useEffect(() => {
        const host = hostRef.current;
        if (!host) return;
        const refresh = () => dispatch({type: 'appearanceMeasured', palette: readPalette(host)});
        refresh();
        const observer = new MutationObserver(refresh);
        for (let scope: HTMLElement | null = host; scope; scope = scope.parentElement) {
            observer.observe(scope, {
                attributes: true,
                attributeFilter: ['data-app-theme', 'data-ui-theme', 'data-ui-density', 'class', 'style'],
            });
        }
        const preferences = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(forced-colors: active)'].map(
            (query) => window.matchMedia(query),
        );
        for (const query of preferences) query.addEventListener('change', refresh);
        return () => {
            observer.disconnect();
            for (const query of preferences) query.removeEventListener('change', refresh);
        };
    }, []);

    const aligned = useMemo((): { data: AlignedData; count: number; rows: { key: string; x: number; y: number }[] } => {
        const xs: number[] = [];
        const ys: number[] = [];
        const rows: { key: string; x: number; y: number }[] = [];
        const occurrences = new Map<number, number>();
        for (const point of points) {
            const x = categories ? Number(point.x) : toUnixSeconds(point.x);
            if (!Number.isFinite(x) || !Number.isFinite(point.y)) continue;
            xs.push(x);
            ys.push(point.y);
            const occurrence = (occurrences.get(x) ?? 0) + 1;
            occurrences.set(x, occurrence);
            rows.push({ key: `${x}:${occurrence}`, x, y: point.y });
        }
        return { data: [xs, ys], count: xs.length, rows };
    }, [points, categories]);

    const singleX = !categories && aligned.count === 1 ? aligned.rows[0].x : undefined;
    const options = useMemo((): Omit<Options, 'width' | 'height'> | null => {
        if (!palette) return null;
        return {
            class: 'ui-line-chart-uplot',
            padding: [null, palette.endPadding, null, null],
            cursor: {
                drag: { x: false, y: false },
                y: false,
                points: {
                    size: palette.cursorSize,
                    width: palette.lineWidth,
                    stroke: palette.surface,
                    fill: palette.stroke,
                },
            },
            legend: {
                show: true,
                live: true,
            },
            scales: {
                x: categories
                    ? { time: false, range: () => [-0.5, Math.max(0.5, categories.length - 0.5)] }
                    : { time: true, range: singleX === undefined ? undefined : () => [singleX - 43_200, singleX + 43_200] },
                y: categories
                    ? { range: (_plot, min, max) => UPlotLib.rangeNum(Math.min(0, min), Math.max(0, max), 0.1, true) }
                    : { auto: true },
            },
            series: [
                {
                    label: categories ? categoryLabel : 'Date',
                    value: (_plot, value) =>
                        typeof value === 'number' && Number.isFinite(value) ? formatX(value) : '—',
                },
                {
                    label: seriesLabel,
                    stroke: palette.stroke,
                    fill: (plot) => {
                        if (categories) return palette.stroke;
                        const { top, height } = plot.bbox;
                        // uPlot requests a legend colour before it measures the plot.
                        if (!Number.isFinite(top + height)) return palette.fill;
                        const gradient = plot.ctx.createLinearGradient(0, top, 0, top + height);
                        gradient.addColorStop(0, palette.fill);
                        gradient.addColorStop(1, 'transparent');
                        return gradient;
                    },
                    paths: categories
                        ? UPlotLib.paths.bars?.({ size: [palette.barWidth, palette.barMaxSize] })
                        : UPlotLib.paths.spline?.(),
                    width: palette.lineWidth,
                    cap: 'round',
                    points: {
                        show: !categories && aligned.count > 0 && aligned.count <= 24,
                        size: palette.pointSize,
                        width: palette.lineWidth,
                        stroke: palette.stroke,
                        fill: palette.surface,
                    },
                    value: (_uplot, value) => (typeof value === 'number' ? formatY(value) : '—'),
                },
            ],
            axes: [
                {
                    stroke: palette.axis,
                    font: palette.font,
                    label: categories ? categoryLabel : 'Date',
                    splits: categories ? () => categories.map((_label, index) => index) : singleX === undefined ? undefined : () => [singleX],
                    labelFont: palette.font,
                    labelSize: palette.axisLabelSize,
                    size: palette.axisSize,
                    space: palette.axisSpace,
                    gap: palette.axisGap,
                    grid: { show: false },
                    border: { show: true, stroke: palette.grid, width: palette.ruleWidth },
                    ticks: { show: false },
                    values: (_uplot, splits) => splits.map((value) => formatX(value)),
                },
                {
                    stroke: palette.axis,
                    font: palette.font,
                    label: seriesLabel,
                    labelFont: palette.font,
                    labelSize: palette.axisLabelSize,
                    // uPlot passes null during init despite its declared string[] signature.
                    size: (plot: UPlotLib, values: string[] | null) => {
                        plot.ctx.font = palette.font;
                        return Math.max(
                            palette.valueAxisMin,
                            ...(values ?? []).map(
                                (value) => plot.ctx.measureText(value).width + palette.valueAxisPadding,
                            ),
                        );
                    },
                    space: palette.valueAxisSpace,
                    gap: palette.axisGap,
                    grid: { stroke: palette.grid, width: palette.ruleWidth },
                    border: { show: true, stroke: palette.grid, width: palette.ruleWidth },
                    ticks: { show: false },
                    values: (_uplot, splits) => splits.map((value) => formatYTick(value)),
                },
            ],
        };
    }, [aligned.count, categories, categoryLabel, formatX, formatY, formatYTick, palette, seriesLabel, singleX]);

    const caption = showCaption ? (
        <figcaption>{label}</figcaption>
    ) : (
        <figcaption className="ui-visually-hidden">{label}</figcaption>
    );

    let body: ReactNode = <div className="ui-line-chart-plot" aria-hidden="true" />;
    if (aligned.count === 0) {
        body = <p className="ui-line-chart-empty">No values to plot.</p>;
    } else if (options) {
        body = <UPlot className="ui-line-chart-plot" options={options} data={aligned.data} />;
    }

    return (
        <figure ref={hostRef} className={cx('ui-line-chart', className)} aria-label={label}>
            {caption}
            {body}
            {aligned.count > 0 ? (
                <Accordion title="View chart data" className="ui-chart-data">
                    <Table>
                        <caption className="ui-visually-hidden">{label}</caption>
                        <thead>
                            <tr>
                                <th scope="col">{categories ? categoryLabel : 'Date'}</th>
                                <th scope="col" data-numeric>
                                    {seriesLabel}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {aligned.rows.map(({ key, x, y }) => (
                                <tr key={key}>
                                    <td>{formatX(x)}</td>
                                    <td data-numeric>{formatY(y)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                </Accordion>
            ) : null}
        </figure>
    );
};
