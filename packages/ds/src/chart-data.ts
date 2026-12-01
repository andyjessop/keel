export type LineChartPoint = {
    /** ISO date string, or unix seconds. */
    x: string | number;
    y: number;
};

export function toUnixSeconds(x: string | number): number {
    if (typeof x === 'number') {
        return x > 1_000_000_000_000 ? x / 1_000 : x;
    }
    const milliseconds = Date.parse(x);
    return Number.isFinite(milliseconds) ? milliseconds / 1_000 : Number.NaN;
}
