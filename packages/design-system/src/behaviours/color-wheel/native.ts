/**
 * Structure and option-shape validation for `ui-color-wheel`. These functions read
 * the DOM and check plain values, and they change nothing, so a failed scan leaves
 * the markup alone. The markup is the brief's anatomy:
 *
 *   <ui-color-wheel aria-label="Hue">
 *     <svg data-ui-part="track" width="200" height="200" aria-hidden="true"><circle ...></circle></svg>
 *     <input type="range" data-ui-part="input" name="hue" aria-label="Hue">
 *     <span data-ui-part="thumb"></span>
 *   </ui-color-wheel>
 *
 * The three parts are siblings. The source nests the thumb inside the track; the
 * controller measures the track's centre, so the thumb may sit beside it (SD-W3).
 */
import { owned } from '../../internal/controller';

export interface ColorWheelStructure {
    readonly track: HTMLElement | null;
    readonly thumb: HTMLElement | null;
    readonly input: HTMLInputElement | null;
    /** Null when valid. A problem leaves the element unready and is reported with `reportError`. */
    readonly problem: string | null;
}

const NONE: ColorWheelStructure = { track: null, thumb: null, input: null, problem: null };

/** Scan the owned parts of `root` and say whether they form a usable colour wheel. */
export function scanStructure(root: HTMLElement): ColorWheelStructure {
    const fail = (problem: string): ColorWheelStructure => ({ ...NONE, problem });
    const tracks = owned<HTMLElement>(root, '[data-ui-part="track"]');
    if (tracks.length !== 1) return fail(`A color wheel needs exactly one track part, found ${tracks.length}`);
    const thumbs = owned<HTMLElement>(root, '[data-ui-part="thumb"]');
    if (thumbs.length !== 1) return fail(`A color wheel needs exactly one thumb part, found ${thumbs.length}`);
    const inputs = owned<HTMLInputElement>(root, 'input[data-ui-part="input"]');
    if (inputs.length !== 1) return fail(`A color wheel needs exactly one input part, found ${inputs.length}`);
    const input = inputs[0] as HTMLInputElement;
    if (input.type !== 'range') return fail('The input part must be an input of type range');
    return { track: tracks[0] as HTMLElement, thumb: thumbs[0] as HTMLElement, input, problem: null };
}

/**
 * Option validation shared by direct attachment and the element. Colour strings are
 * parsed later by the colour model, which throws a ColorError for unsupported text,
 * and the radii are checked by `assertRadii`. This function rejects only shapes it
 * can judge without parsing.
 */
export function assertColorWheelOptions(options: Record<string, unknown>): void {
    for (const name of ['value', 'defaultValue'] as const) {
        const value = options[name];
        if (value === undefined) continue;
        if (value === null) throw new TypeError(`${name} cannot be null`);
        if (typeof value !== 'string' && !(typeof value === 'object' && value !== null)) throw new TypeError(`${name} must be a colour string or a Color`);
    }
    for (const name of ['name', 'form', 'locale'] as const) {
        if (options[name] !== undefined && typeof options[name] !== 'string') throw new TypeError(`${name} must be a string`);
    }
    if (options.disabled !== undefined && typeof options.disabled !== 'boolean') throw new TypeError('disabled must be a boolean');
}
