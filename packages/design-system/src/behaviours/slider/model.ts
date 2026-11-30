/**
 * Pure value model for `ui-slider` (contract sections 4.2, 6.2 to 6.4 and 9).
 *
 * Everything here is arithmetic: snapping, neighbour bounds, the keyboard
 * mapping, the track press target and the fill and thumb geometry. It has no
 * DOM access and no imports from the element, so a dependant such as
 * color-slider can reuse it. The snapping functions port the pinned source
 * (`snapValueToStep`, `getPercentValue`, `useSliderState`) rather than the
 * shared `snapToStep`, so every neighbour case matches the source order.
 */

export type Orientation = 'horizontal' | 'vertical';
export type Direction = 'ltr' | 'rtl';

export interface Range {
    readonly min: number;
    readonly max: number;
    readonly step: number;
}

/** Round to the decimal precision of `step` (source `roundToStepPrecision`). */
export function roundToStepPrecision(value: number, step: number): number {
    let rounded = value;
    let precision = 0;
    const text = step.toString();
    const e = text.toLowerCase().indexOf('e-');
    if (e > 0) {
        precision = Math.abs(Math.floor(Math.log10(Math.abs(step)))) + e;
    } else {
        const point = text.indexOf('.');
        if (point >= 0) precision = text.length - point;
    }
    if (precision > 0) {
        const pow = 10 ** precision;
        rounded = Math.round(rounded * pow) / pow;
    }
    return rounded;
}

/** Source `snapValueToStep(value, lower, upper, step)`: nearest step from `lower`, then bounded. */
export function snapThumb(value: number, lower: number | undefined, upper: number | undefined, step: number): number {
    const min = Number(lower);
    const max = Number(upper);
    const remainder = (value - (Number.isNaN(min) ? 0 : min)) % step;
    let snapped = roundToStepPrecision(
        Math.abs(remainder) * 2 >= step ? value + Math.sign(remainder) * (step - Math.abs(remainder)) : value - remainder,
        step,
    );
    if (!Number.isNaN(min)) {
        if (snapped < min) snapped = min;
        else if (!Number.isNaN(max) && snapped > max) snapped = min + Math.floor(roundToStepPrecision((max - min) / step, step)) * step;
    } else if (!Number.isNaN(max) && snapped > max) {
        snapped = Math.floor(roundToStepPrecision(max / step, step)) * step;
    }
    return roundToStepPrecision(snapped, step);
}

/** The bounds of thumb `index`: its neighbours' accepted values, or the global limits at the ends. */
export function thumbBounds(values: readonly number[], index: number, min: number, max: number): { min: number; max: number } {
    return {
        min: index === 0 ? min : (values[index - 1] as number),
        max: index === values.length - 1 ? max : (values[index + 1] as number),
    };
}

/**
 * Normalise a whole value array (source `restrictValues`). Each entry is snapped
 * against its neighbours in the **original** array, so `[80, 20]` becomes `[20, 80]`.
 */
export function restrictValues(values: readonly number[], range: Range): number[] {
    return values.map((value, index) => {
        const lower = index === 0 ? range.min : (values[index - 1] as number);
        const upper = index === values.length - 1 ? range.max : (values[index + 1] as number);
        return snapThumb(value, lower, upper, range.step);
    });
}

/** Source `getValuePercent`: the fraction of the global span, zero for an empty span. */
export function percentOfValue(value: number, range: Range): number {
    const span = range.max - range.min;
    if (!(span > 0)) return 0;
    return (value - range.min) / span;
}

/** Source `getPercentValue`: a track fraction to a value on the global grid, clamped. */
export function valueOfPercent(percent: number, range: Range): number {
    const raw = percent * (range.max - range.min) + range.min;
    const rounded = Math.round((raw - range.min) / range.step) * range.step + range.min;
    return Math.min(range.max, Math.max(range.min, rounded));
}

/** Source `useSliderState` page size: a tenth of the global span, snapped from zero, at least one step. */
export function pageSizeOf(range: Range): number {
    const calc = (range.max - range.min) / 10;
    return Math.max(snapThumb(calc, 0, calc + range.step, range.step), range.step);
}

/**
 * The value a step or page move from `values[index]` reaches (source `incrementThumb` and
 * `decrementThumb`): snapped on the global grid first, then through the thumb's neighbour bounds
 * (the `updateValue` step). `sign` is +1 or -1; `amount` is a step or a page.
 */
export function movedValue(values: readonly number[], index: number, sign: 1 | -1, amount: number, range: Range): number {
    const size = Math.max(amount, range.step);
    const raw = (values[index] as number) + sign * size;
    const globalSnap = snapThumb(raw, range.min, range.max, range.step);
    const bounds = thumbBounds(values, index, range.min, range.max);
    return snapThumb(globalSnap, bounds.min, bounds.max, range.step);
}

/** The value a thumb takes for a requested absolute value: snapped through its neighbour bounds. */
export function settledValue(values: readonly number[], index: number, value: number, range: Range): number {
    const bounds = thumbBounds(values, index, range.min, range.max);
    return snapThumb(value, bounds.min, bounds.max, range.step);
}

export type KeyAction = { readonly kind: 'native' } | { readonly kind: 'takeover'; readonly sign: 1 | -1; readonly page: boolean };

/**
 * Keyboard classification (contract 6.2). Plain arrows in LTR and vertical, Home and End stay
 * native. Shift with any arrow, PageUp and PageDown are taken over. Left and Right in RTL are taken
 * over in every engine. Keys with Alt, Ctrl or Meta are native.
 */
export function keyAction(
    key: string,
    modifiers: { readonly shift: boolean; readonly alt: boolean; readonly ctrl: boolean; readonly meta: boolean },
    direction: Direction,
): KeyAction {
    if (modifiers.alt || modifiers.ctrl || modifiers.meta) return { kind: 'native' };
    const rtl = direction === 'rtl';
    switch (key) {
        case 'PageUp':
            return { kind: 'takeover', sign: 1, page: true };
        case 'PageDown':
            return { kind: 'takeover', sign: -1, page: true };
        case 'ArrowUp':
            return modifiers.shift ? { kind: 'takeover', sign: 1, page: true } : { kind: 'native' };
        case 'ArrowDown':
            return modifiers.shift ? { kind: 'takeover', sign: -1, page: true } : { kind: 'native' };
        case 'ArrowRight':
            if (modifiers.shift) return { kind: 'takeover', sign: rtl ? -1 : 1, page: true };
            return rtl ? { kind: 'takeover', sign: -1, page: false } : { kind: 'native' };
        case 'ArrowLeft':
            if (modifiers.shift) return { kind: 'takeover', sign: rtl ? 1 : -1, page: true };
            return rtl ? { kind: 'takeover', sign: 1, page: false } : { kind: 'native' };
        default:
            return { kind: 'native' };
    }
}

/**
 * The fraction a pointer movement adds to a thumb position (source `useSliderThumb` `onMove`).
 * Horizontal LTR moves right to increase; RTL and vertical negate the movement.
 */
export function movementFraction(dx: number, dy: number, size: number, orientation: Orientation, direction: Direction): number {
    if (!(size > 0)) return 0;
    if (orientation === 'vertical') return -dy / size;
    return (direction === 'rtl' ? -dx : dx) / size;
}

/**
 * The track fraction of a press (source `onDownTrack`): the offset along the track, flipped for RTL
 * and for vertical (top is the maximum). `offset` is measured from the track's start edge.
 */
export function pressFraction(offset: number, size: number, orientation: Orientation, direction: Direction): number {
    if (!(size > 0)) return 0;
    const percent = offset / size;
    return orientation === 'vertical' || direction === 'rtl' ? 1 - percent : percent;
}

/**
 * The thumb index for a track press (source `onDownTrack`). `values` is ascending; `value` is the press
 * value. Ties pick the later thumb; a press past every thumb picks the last one.
 */
export function closestThumb(values: readonly number[], value: number): number {
    const split = values.findIndex((candidate) => value - candidate < 0);
    if (split === 0) return 0;
    if (split === -1) return values.length - 1;
    const left = values[split - 1] as number;
    const right = values[split] as number;
    return Math.abs(left - value) < Math.abs(right - value) ? split - 1 : split;
}

/** Thumb position along the track, as a percentage (source `thumbPosition`): inverted for vertical and RTL. */
export function thumbPlacement(value: number, range: Range, orientation: Orientation, direction: Direction): number {
    const fraction = percentOfValue(value, range);
    return (orientation === 'vertical' || direction === 'rtl' ? 1 - fraction : fraction) * 100;
}

/** Fill geometry (source `SliderFill`): from the first thumb (or the offset) to the last thumb. */
export function fillGeometry(
    values: readonly number[],
    offset: number,
    range: Range,
    firstBounds: { min: number; max: number },
): { start: number; size: number } {
    const clamped = Math.min(firstBounds.max, Math.max(firstBounds.min, offset));
    const startPercent = values.length > 1 ? percentOfValue(values[0] as number, range) * 100 : percentOfValue(clamped, range) * 100;
    const endPercent = values.length > 0 ? percentOfValue(values[values.length - 1] as number, range) * 100 : 0;
    const start = Math.min(startPercent, endPercent);
    const end = Math.max(startPercent, endPercent);
    return { start, size: Math.max(0, end - start) };
}

/** The closest thumb to a press along with its press value, for the track press rule. */
export function pressTarget(values: readonly number[], fraction: number, range: Range): { value: number; index: number } {
    const value = valueOfPercent(fraction, range);
    return { value, index: closestThumb(values, value) };
}
