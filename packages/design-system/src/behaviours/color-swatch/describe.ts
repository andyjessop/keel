/**
 * The pure colour-swatch naming rule, shared by the controller and the tests.
 * It performs no DOM reads and no writes.
 */
import { type Color, ColorError, getAccessibleColorName, getColorString, normalizeColor, parseColor } from '../../internal/color';

/** What a swatch displays when no colour is supplied: transparent white. */
export const DEFAULT_SWATCH_COLOR = '#fff0';

export interface SwatchDescriptionInput {
    color?: string | Color | null;
    colorName?: string | null;
    /** The host's own `aria-label`, appended after the colour name. */
    label?: string | null;
    locale: string;
}

export interface SwatchDescription {
    color: Color;
    /** The colour name in effect: the override, `transparent` or the generated name. */
    name: string;
    /** The exact `aria-label`: the name, then the host label, separated by a comma. */
    label: string;
    /** The localised `aria-roledescription`. */
    roleDescription: string;
}

/**
 * `undefined`, `null` and `''` mean "no colour" and display the transparent
 * default. Any other value must be a supported colour string or a Color.
 */
export function resolveSwatchColor(color: string | Color | null | undefined): Color {
    if (color === undefined || color === null || color === '') return parseColor(DEFAULT_SWATCH_COLOR);
    return normalizeColor(color);
}

/** A trimmed colour-name override, or '' for none. */
export function resolveColorName(colorName: unknown): string {
    if (colorName === undefined || colorName === null) return '';
    if (typeof colorName !== 'string') throw new ColorError('type', 'colorName must be a string', colorName);
    return colorName.trim();
}

/** Compose the name, label and role description for already-resolved inputs. */
export function describeResolved(color: Color, nameOverride: string, hostLabel: string | null, locale: string): SwatchDescription {
    const name = nameOverride || getAccessibleColorName(color, locale);
    const label = [name, (hostLabel ?? '').trim()].filter(Boolean).join(', ');
    return { color, name, label, roleDescription: getColorString('colorSwatch', locale) };
}

export function describeColorSwatch(input: SwatchDescriptionInput): SwatchDescription {
    return describeResolved(resolveSwatchColor(input.color), resolveColorName(input.colorName), input.label ?? null, input.locale);
}
