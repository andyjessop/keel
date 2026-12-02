/**
 * Colour-specific values for `ui-color-slider`. Nothing here touches the DOM.
 *
 * The formulas follow the pinned React Aria source: react-stately useColorSliderState.ts
 * (lines 113-130 for the display colour, 131-133 for the value label) and react-aria
 * useColorSlider.ts (lines 131-137 for the value text suffix, lines 88-127 for the gradient
 * that this family does not write). The channel arithmetic itself is the slider's, in
 * `../slider/model.ts`.
 */
import { type Color, type ColorChannel, parseColor } from '../../internal/color';
import type { Range } from '../slider/model';

/** The channel's range as the slider model reads it. The colour model's pageSize is kept separately. */
export function rangeOf(colour: Color, channel: ColorChannel): Range {
    const range = colour.getChannelRange(channel);
    return { min: range.minValue, max: range.maxValue, step: range.step };
}

/**
 * The colour the thumb previews (useColorSliderState.ts 113-130). Hue previews a fully saturated, light
 * colour at that hue. Red, green, blue, saturation, lightness and brightness force alpha to 1. The alpha
 * channel previews the colour itself, so its own transparency stays visible.
 */
export function displayColorOf(colour: Color, channel: ColorChannel): Color {
    switch (channel) {
        case 'hue':
            return parseColor(`hsl(${colour.getChannelValue('hue')}, 100%, 50%)`);
        case 'alpha':
            return colour;
        default:
            return colour.withChannelValue('alpha', 1);
    }
}

/**
 * The accessible value text (useColorSliderState.ts 131-133, then useColorSlider.ts 131-137). The formatted
 * channel value is followed by the hue name for hue, the colour name for the other opaque channels, and
 * nothing for alpha.
 */
export function valueText(colour: Color, display: Color, channel: ColorChannel, locale: string): string {
    const text = colour.formatChannelValue(channel, locale);
    if (channel === 'hue') return `${text}, ${display.getHueName(locale)}`;
    if (channel === 'alpha') return text;
    return `${text}, ${display.getColorName(locale)}`;
}

/** The custom property that carries the thumb's preview colour. */
export function previewCss(display: Color): string {
    return display.toString('css');
}
