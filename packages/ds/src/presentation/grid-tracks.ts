export function gridTracks(value: number): number {
    return Number.isFinite(value) ? Math.min(12, Math.max(1, Math.trunc(value))) : 1;
}
