/**
 * The safe area that keeps a preview open while the pointer travels from its
 * trigger to its popup. A direct port of the geometry in React Aria's
 * `useSafeArea` (packages/react-aria/src/tooltip/useSafeArea.ts, lines 41 to 169
 * at aadf9e27): the union of the padded trigger rectangle, the padded popup
 * rectangle and the convex hull joining their corners. Pure: no DOM reads.
 */

export interface SafeAreaPoint {
    readonly x: number;
    readonly y: number;
}

export interface SafeAreaBox {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/** Padding added around each rectangle, in CSS pixels (useSafeArea.ts line 43). */
export const SAFE_AREA_PADDING = 8;

export function isInSafeArea(point: SafeAreaPoint, trigger: SafeAreaBox, popup: SafeAreaBox | null): boolean {
    if (rectContains(trigger, point)) return true;
    if (!popup) return false;
    if (rectContains(popup, point)) return true;
    const hull = convexHull([...rectCorners(trigger), ...rectCorners(popup)]);
    return hull.length >= 3 && isPointInPolygon(point, hull);
}

function rectContains(rect: SafeAreaBox, point: SafeAreaPoint): boolean {
    return (
        point.x >= rect.left - SAFE_AREA_PADDING &&
        point.x <= rect.right + SAFE_AREA_PADDING &&
        point.y >= rect.top - SAFE_AREA_PADDING &&
        point.y <= rect.bottom + SAFE_AREA_PADDING
    );
}

function rectCorners(rect: SafeAreaBox): SafeAreaPoint[] {
    const left = rect.left - SAFE_AREA_PADDING;
    const right = rect.right + SAFE_AREA_PADDING;
    const top = rect.top - SAFE_AREA_PADDING;
    const bottom = rect.bottom + SAFE_AREA_PADDING;
    return [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
    ];
}

/** Monotone chain convex hull (useSafeArea.ts lines 122 to 152). */
function convexHull(points: SafeAreaPoint[]): SafeAreaPoint[] {
    const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    if (sorted.length < 3) return sorted;
    const cross = (o: SafeAreaPoint, a: SafeAreaPoint, b: SafeAreaPoint) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower: SafeAreaPoint[] = [];
    for (const p of sorted) {
        while (lower.length >= 2 && cross(lower[lower.length - 2] as SafeAreaPoint, lower[lower.length - 1] as SafeAreaPoint, p) <= 0) lower.pop();
        lower.push(p);
    }
    const upper: SafeAreaPoint[] = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
        const p = sorted[i] as SafeAreaPoint;
        while (upper.length >= 2 && cross(upper[upper.length - 2] as SafeAreaPoint, upper[upper.length - 1] as SafeAreaPoint, p) <= 0) upper.pop();
        upper.push(p);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

/** Ray casting (useSafeArea.ts lines 155 to 169). */
function isPointInPolygon(point: SafeAreaPoint, polygon: SafeAreaPoint[]): boolean {
    const { x, y } = point;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = (polygon[i] as SafeAreaPoint).x;
        const yi = (polygon[i] as SafeAreaPoint).y;
        const xj = (polygon[j] as SafeAreaPoint).x;
        const yj = (polygon[j] as SafeAreaPoint).y;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}
