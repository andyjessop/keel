import type { Color, ColorChannel, ColorSpace } from '../../internal/color';
import type { ValidationBehavior, ValidationResult } from '../form';
import type { ColorReason } from './machine';

export type { ColorReason };

export interface ColorValueRequest {
    /** The proposed colour, or null for the empty value. */
    readonly value: Color | null;
    readonly reason: ColorReason;
    /** The key, pointer, wheel or form event that asked for the change, when there is one. */
    readonly originalEvent?: Event;
}

export interface ColorValueChange {
    readonly value: Color | null;
    readonly reason: ColorReason;
}

export interface ColorInputRequest {
    /** The proposed edit text (partial text is allowed in hex mode). */
    readonly value: string;
    readonly reason: 'input' | 'composition';
    readonly originalEvent?: Event;
}

export interface ColorFieldOptions {
    /** Controlled when defined. Null or the empty string is the controlled empty value. */
    value?: string | Color | null;
    /** The reset target. Without it, reset goes to the colour the field had when it was attached (source defaultColorValue). */
    defaultValue?: string | Color | null;
    /** Hex mode when absent. Otherwise edit this channel of `colorSpace`. */
    channel?: ColorChannel;
    /** Required for hue, saturation and lightness channels. Red, green, blue and alpha default to rgb. */
    colorSpace?: ColorSpace;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    /** Controlled invalid state. Undefined is not controlled. */
    invalid?: boolean;
    validationBehavior?: ValidationBehavior;
    /** True disables the wheel. The wheel is also ignored when disabled, read-only or outside the field. */
    wheelDisabled?: boolean;
    /** Direct attachment: return false to refuse a committed change. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: ColorValueRequest) => boolean | void;
    /** Direct attachment: an accepted change. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: ColorValueChange) => void;
    /** Direct attachment: return false to refuse an edit. The element replaces it with `ui-input-request`. */
    onInputRequest?: (request: ColorInputRequest) => boolean | void;
}

export interface ColorFieldHandle {
    /** Replace the complete options snapshot. Switching mode or controlled state is refused and leaves the field unchanged. */
    update: (options: ColorFieldOptions) => void;
    /** Re-read the DOM text, the locale and the validation. */
    refresh: () => void;
    destroy: () => void;
    focus: (options?: FocusOptions) => void;
    /** The committed colour, or null for the empty value. */
    readonly value: Color | null;
    /** The edit text as the user sees it. */
    readonly text: string;
    /** The displayed validation. */
    validation: () => ValidationResult;
}
