/**
 * Pure geometry, channel stepping and naming for `ui-color-area`. Nothing here
 * touches the DOM, so it can be imported without one. The formulas follow the
 * pinned React Aria source: react-stately useColorAreaState.ts (lines 185-227 for
 * setColorFromPoint, getThumbPosition and the steps), react-aria useColorArea.ts
 * (lines 193-196 and 255-260 for keyboard steps) and useColorAreaGradient.ts
 * (lines 118-144 for the thumb placement under RTL).
 */
import { type Color, type ColorChannel, ColorError, type ColorSpace, getColorChannels, isColorSpace, parseColor } from '../../internal/color';
import { snapToStep } from '../../internal/locale';
import type { Direction } from '../../internal/navigation';

/** The two channels the pointer and keyboard edit, and the one the area holds fixed. */
export interface Axes {
    readonly x: ColorChannel;
    readonly y: ColorChannel;
    readonly z: ColorChannel;
}

/** The axis a key or a pointer edit moved, used to choose which native input takes focus. */
export type Axis = 'x' | 'y';

/** The English strings the source ships for `@react-aria/color`. Other locales are an evidence gap. */
export const AREA_STRINGS = {
    colorPicker: 'Color picker',
    twoDimensionalSlider: '2D slider',
    colorNameAndValue: '{name}: {value}',
    colorInputLabel: '{label}, {channelLabel}',
} as const;

export const WHITE = '#ffffff';

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

/**
 * Resolve an option value to a colour in `colorSpace` when one is given. Strings
 * go through the shared parser, so an unsupported string throws a ColorError.
 */
export function resolveColor(value: string | Color, colorSpace: ColorSpace | undefined): Color {
    const parsed = typeof value === 'string' ? parseColor(value) : value;
    return colorSpace === undefined ? parsed : parsed.toFormat(colorSpace);
}

/**
 * The x, y and z channels for a colour. Axes not given fall back to the shared
 * default: the first channel other than the other explicit axis, then the first
 * remaining one (Color.ts lines 130-137). Duplicate or foreign channels throw.
 */
export function axesOf(color: Color, xChannel?: ColorChannel, yChannel?: ColorChannel): Axes {
    const axes = color.getColorSpaceAxes({ xChannel, yChannel });
    return { x: axes.xChannel, y: axes.yChannel, z: axes.zChannel };
}

/** Validate a colour space name; the shared channel list throws a ColorError for anything else. */
export function assertSpace(space: unknown): asserts space is ColorSpace | undefined {
    if (space === undefined) return;
    if (!isColorSpace(space)) throw new ColorError('space', `Unsupported color space: ${String(space)}`, space);
    getColorChannels(space);
}

/**
 * The thumb position as fractions of the area, before any RTL flip. `x` grows to
 * the right and `y` grows downwards, so a higher y channel value sits nearer the top
 * (react-stately useColorAreaState.ts lines 203-207).
 */
export function thumbFraction(color: Color, axes: Axes): { x: number; y: number } {
    const rx = color.getChannelRange(axes.x);
    const ry = color.getChannelRange(axes.y);
    const x = (color.getChannelValue(axes.x) - rx.minValue) / (rx.maxValue - rx.minValue);
    const y = 1 - (color.getChannelValue(axes.y) - ry.minValue) / (ry.maxValue - ry.minValue);
    return { x, y };
}

/**
 * The CSS `left` and `top` percentages for the thumb. Under RTL the horizontal
 * fraction is mirrored (useColorAreaGradient.ts lines 118-122 and 135-144).
 */
export function thumbPlacement(fraction: { x: number; y: number }, direction: Direction): { left: number; top: number } {
    const x = direction === 'rtl' ? 1 - fraction.x : fraction.x;
    return { left: x * 100, top: fraction.y * 100 };
}

/**
 * Map a point on the area (fractions, already mirrored for RTL) to the two
 * channels. Each channel is clamped, then snapped to its step. The comparison
 * before snapping mirrors the source (useColorAreaState.ts lines 185-202), so a
 * change that rounds back to the current value is still applied.
 */
export function colorFromPoint(color: Color, axes: Axes, x: number, y: number): Color {
    const rx = color.getChannelRange(axes.x);
    const ry = color.getChannelRange(axes.y);
    let nx = rx.minValue + clamp01(x) * (rx.maxValue - rx.minValue);
    let ny = ry.minValue + (1 - clamp01(y)) * (ry.maxValue - ry.minValue);
    let next: Color | undefined;
    if (nx !== color.getChannelValue(axes.x)) {
        nx = snapToStep(nx, rx.minValue, rx.maxValue, rx.step);
        next = color.withChannelValue(axes.x, nx);
    }
    if (ny !== color.getChannelValue(axes.y)) {
        ny = snapToStep(ny, ry.minValue, ry.maxValue, ry.step);
        next = (next ?? color).withChannelValue(axes.y, ny);
    }
    return next ?? color;
}

/**
 * Move one channel by `amount`. An increment that would pass the maximum stops at
 * the maximum; anything else is snapped (useColorAreaState.ts lines 208-227). The
 * same colour instance comes back when the value does not change.
 */
export function stepChannel(color: Color, channel: ColorChannel, sign: 1 | -1, amount: number): Color {
    const range = color.getChannelRange(channel);
    const value = color.getChannelValue(channel);
    let next: number;
    if (sign > 0) {
        next = value + amount > range.maxValue ? range.maxValue : snapToStep(value + amount, range.minValue, range.maxValue, range.step);
    } else {
        next = snapToStep(value - amount, range.minValue, range.maxValue, range.step);
    }
    return next === value ? color : color.withChannelValue(channel, next);
}

/** What a key does: which axis it moves, in which direction, and whether it uses the page step. */
export interface KeyStep {
    readonly axis: Axis;
    readonly sign: 1 | -1;
    /** Arrow keys use the page step only with Shift and only when it is larger than the channel step. */
    readonly shiftable: boolean;
    /** Page and Home/End keys always move by the page step. */
    readonly page: boolean;
}

/**
 * Map a key to its step, or null when the key is not one the area handles. The
 * mapping is react-aria useMove (arrows, which ignore modifiers) plus the page
 * shortcuts in useColorArea.ts lines 123-167. Under RTL the horizontal keys swap.
 */
export function keyStep(key: string, direction: Direction): KeyStep | null {
    const rtl = direction === 'rtl';
    switch (key) {
        case 'ArrowRight':
            return { axis: 'x', sign: rtl ? -1 : 1, shiftable: true, page: false };
        case 'ArrowLeft':
            return { axis: 'x', sign: rtl ? 1 : -1, shiftable: true, page: false };
        case 'ArrowUp':
            return { axis: 'y', sign: 1, shiftable: true, page: false };
        case 'ArrowDown':
            return { axis: 'y', sign: -1, shiftable: true, page: false };
        case 'PageUp':
            return { axis: 'y', sign: 1, shiftable: false, page: true };
        case 'PageDown':
            return { axis: 'y', sign: -1, shiftable: false, page: true };
        case 'Home':
            return { axis: 'x', sign: rtl ? 1 : -1, shiftable: false, page: true };
        case 'End':
            return { axis: 'x', sign: rtl ? -1 : 1, shiftable: false, page: true };
        default:
            return null;
    }
}

/**
 * The amount a key moves a channel. `shift` only matters for arrow keys. Each
 * channel has its own step and page size; the source reads them from the colour
 * model (Color.ts channel ranges).
 */
export function keyAmount(color: Color, channel: ColorChannel, key: KeyStep, shift: boolean): number {
    const range = color.getChannelRange(channel);
    if (key.page) return range.pageSize;
    if (key.shiftable && shift && range.pageSize > range.step) return range.pageSize;
    return range.step;
}

function fill(template: string, values: Readonly<Record<string, string>>): string {
    return template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');
}

/** One channel as "name: value", such as "Red: 255". */
function pair(color: Color, channel: ColorChannel, locale: string): string {
    return fill(AREA_STRINGS.colorNameAndValue, {
        name: color.getChannelName(channel, locale),
        value: color.formatChannelValue(channel, locale),
    });
}

/**
 * The accessible value text of one channel input (useColorArea.ts lines 440-463).
 * Right after the user changes this input, it names only that channel. Before any
 * change it names the input's channel, the other edited channel and the fixed one,
 * so a screen reader hears the whole colour when it first arrives.
 */
export function valueText(color: Color, axes: Axes, channel: ColorChannel, locale: string, afterInput: boolean): string {
    const other = channel === axes.y ? axes.x : axes.y;
    const spoken = afterInput
        ? pair(color, channel, locale)
        : [pair(color, channel, locale), pair(color, other, locale), pair(color, axes.z, locale)].join(', ');
    return `${spoken}, ${color.getColorName(locale)}`;
}

/** A label for an input that has no label of its own: "{label}, Color picker", or "Color picker" alone. */
export function defaultInputLabel(hostLabel: string | null): string {
    const channelLabel = AREA_STRINGS.colorPicker;
    return hostLabel && hostLabel.trim() !== '' ? fill(AREA_STRINGS.colorInputLabel, { label: hostLabel.trim(), channelLabel }) : channelLabel;
}

/** The fully opaque colour the thumb previews (useColorArea.ts getDisplayColor, which forces alpha to 1). */
export function previewCss(color: Color): string {
    return color.withChannelValue('alpha', 1).toString('css');
}
