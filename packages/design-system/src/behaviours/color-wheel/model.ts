/**
 * Pure geometry, hue stepping and naming for `ui-color-wheel`. Nothing here
 * touches the DOM, so the module can be imported without one. The formulas are
 * the pinned React Aria source, cited per function:
 *   useColorWheelState.ts 77-113  rounding, modulo, angle and point conversion
 *   useColorWheelState.ts 155-202 setHue, increment and decrement
 *   useColorWheelState.ts 181-183 thumb position
 *   useColorWheel.ts 98-109       keyboard direction (arrows are not mirrored under RTL)
 *   useColorWheel.ts 180-192      track hit test: the ring between the two radii
 */
import type { Color } from '../../internal/color';

export interface Radii {
    readonly inner: number;
    readonly outer: number;
}

/**
 * Validate the ring. The source requires both radii and does not check them, so Keel
 * refuses anything the hit test could never use: a non-finite value, a negative
 * inner radius, or an outer radius that is not greater than the inner one (which
 * also rejects a zero-width ring and a reversed one). A refused snapshot throws
 * before anything changes.
 */
export function assertRadii(inner: unknown, outer: unknown): Radii {
    if (typeof inner !== 'number' || !Number.isFinite(inner)) throw new TypeError('innerRadius must be a finite number');
    if (typeof outer !== 'number' || !Number.isFinite(outer)) throw new TypeError('outerRadius must be a finite number');
    if (inner < 0) throw new RangeError('innerRadius must not be negative');
    if (outer <= inner) throw new RangeError('outerRadius must be greater than innerRadius');
    return { inner, outer };
}

/** A JavaScript-style modulo that is never negative (useColorWheelState.ts 81-83). */
export function mod(n: number, m: number): number {
    return ((n % m) + m) % m;
}

export function roundToStep(value: number, step: number): number {
    return Math.round(value / step) * step;
}

/** The largest multiple of the step below a value; a value that is itself a whole number gives one less (useColorWheelState.ts 85-92). */
export function roundDown(value: number): number {
    const floor = Math.floor(value);
    return floor === value ? value - 1 : floor;
}

function degToRad(deg: number): number {
    return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
    return (rad * 180) / Math.PI;
}

/**
 * The hue of a point relative to the centre. 0 is three o'clock and the angle grows
 * clockwise on screen, because screen y grows downwards. Equals atan2 of the point,
 * so the radius only scales the point and does not change the angle.
 */
export function angleOf(x: number, y: number, radius: number): number {
    const deg = radToDeg(Math.atan2(y / radius, x / radius));
    return (deg + 360) % 360;
}

/** The point on a circle of `radius` at `hue`, relative to the centre (useColorWheelState.ts 103-108). */
export function pointOf(hue: number, radius: number): { x: number; y: number } {
    const rad = degToRad(360 - hue + 90);
    return { x: Math.sin(rad) * radius, y: Math.cos(rad) * radius };
}

/**
 * Set the hue as the source's setHue does (useColorWheelState.ts 155-165): a value above
 * 360 becomes 0, then the value is wrapped and rounded to the step. Exactly 360 can
 * survive the rounding, and the model keeps it, so a press just under 360 degrees stores
 * 360. Returns the same colour instance when the hue does not change.
 */
export function withHue(color: Color, requested: number): Color {
    const { step } = color.getChannelRange('hue');
    let value = requested;
    if (value > 360) value = 0;
    value = roundToStep(mod(value, 360), step);
    if (color.getChannelValue('hue') === value) return color;
    return color.withChannelValue('hue', value);
}

/** Increase the hue by `stepSize` (at least the channel step). A result at or past 360 wraps to 0 (useColorWheelState.ts 184-192). */
export function incrementHue(color: Color, stepSize = 1): Color {
    const range = color.getChannelRange('hue');
    const hue = color.getChannelValue('hue');
    const size = Math.max(stepSize, range.step);
    let next = hue + size;
    if (next >= range.maxValue) next = range.minValue;
    return withHue(color, roundToStep(mod(next, 360), size));
}

/** Decrease the hue by `stepSize`. From 0 it wraps to the last multiple below 360 (useColorWheelState.ts 193-202). */
export function decrementHue(color: Color, stepSize = 1): Color {
    const range = color.getChannelRange('hue');
    const hue = color.getChannelValue('hue');
    const size = Math.max(stepSize, range.step);
    if (hue === 0) return withHue(color, roundDown(360 / size) * size);
    return withHue(color, roundToStep(mod(hue - size, 360), size));
}

/**
 * What a key does to the hue. Arrow Up and Right increase and Down and Left decrease,
 * and Shift makes an arrow step a page (useColorWheel.ts 98-109). PageUp and PageDown
 * step a page only with no modifier, because the source matches shortcuts exactly
 * (createKeyboardShortcutHandler.ts 201-216). Home and End are not handled here: the
 * native range input moves them, as it does in the source.
 */
export function keyAdjustment(
    key: string,
    modifiers: { readonly shiftKey: boolean; readonly altKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean },
): { readonly sign: 1 | -1; readonly page: boolean } | null {
    switch (key) {
        case 'ArrowUp':
        case 'Up':
        case 'ArrowRight':
        case 'Right':
            return { sign: 1, page: modifiers.shiftKey };
        case 'ArrowDown':
        case 'Down':
        case 'ArrowLeft':
        case 'Left':
            return { sign: -1, page: modifiers.shiftKey };
        case 'PageUp':
        case 'PageDown': {
            if (modifiers.shiftKey || modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey) return null;
            return { sign: key === 'PageUp' ? 1 : -1, page: true };
        }
        default:
            return null;
    }
}

/** Apply one keyboard adjustment. The step is the channel's step, or its page size when `page` is true. */
export function adjustHue(color: Color, sign: 1 | -1, page: boolean): Color {
    const range = color.getChannelRange('hue');
    const amount = page ? range.pageSize : range.step;
    return sign > 0 ? incrementHue(color, amount) : decrementHue(color, amount);
}

/**
 * The thumb preview: the pure hue at full saturation and half lightness, opaque
 * (useColorWheel.ts reads the display colour, useColorWheelState.ts 214-220).
 */
export function previewCss(color: Color): string {
    return color
        .toFormat('hsl')
        .withChannelValue('saturation', 100)
        .withChannelValue('lightness', 50)
        .withChannelValue('alpha', 1)
        .toString('css');
}

/** The accessible value text, such as "120°, green" (useColorWheel.ts 366). */
export function valueText(color: Color, locale: string): string {
    return `${color.formatChannelValue('hue', locale)}, ${color.getHueName(locale)}`;
}
