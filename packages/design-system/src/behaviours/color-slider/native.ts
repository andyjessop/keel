/**
 * Structure and option validation for `ui-color-slider`. These functions read the DOM and check plain values
 * and change nothing, so a failed scan leaves the markup alone.
 *
 *   <ui-color-slider>
 *     <label data-ui-part="label" for="hue">Hue</label>
 *     <output data-ui-part="output"></output>
 *     <div data-ui-part="track">
 *       <svg width="200" height="20" aria-hidden="true"></svg>
 *       <input type="range" data-ui-part="thumb" name="hue">
 *     </div>
 *   </ui-color-slider>
 *
 * The label and output are optional. The track and the one thumb inside it are required. The track's SVG is
 * fixture content that gives a measurable track; the controller does not write it.
 */
import { owned } from '../../internal/controller';
import { COLOR_CHANNELS, COLOR_SPACES, type ColorChannel, type ColorSpace } from '../../internal/color';

export interface ColorSliderStructure {
    readonly track: HTMLElement | null;
    readonly thumb: HTMLInputElement | null;
    readonly label: HTMLElement | null;
    readonly output: HTMLElement | null;
    /** Null when valid. A problem leaves the element unready and is reported with `reportError`. */
    readonly problem: string | null;
}

const NONE: ColorSliderStructure = { track: null, thumb: null, label: null, output: null, problem: null };

/** Scan the owned parts of `root` and say whether they form a usable colour slider. */
export function scanStructure(root: HTMLElement): ColorSliderStructure {
    const fail = (problem: string): ColorSliderStructure => ({ ...NONE, problem });
    const tracks = owned<HTMLElement>(root, '[data-ui-part="track"]');
    if (tracks.length !== 1) return fail(`A color slider needs exactly one track part, found ${tracks.length}`);
    const track = tracks[0] as HTMLElement;
    const thumbs = owned<HTMLInputElement>(root, 'input[data-ui-part="thumb"]');
    if (thumbs.length !== 1) return fail(`A color slider needs exactly one thumb input, found ${thumbs.length}`);
    const thumb = thumbs[0] as HTMLInputElement;
    if (thumb.type !== 'range') return fail('The thumb part must be an input of type range');
    if (!track.contains(thumb)) return fail('The thumb must be inside the track part');
    const labels = owned<HTMLElement>(root, '[data-ui-part="label"]');
    const outputs = owned<HTMLElement>(root, '[data-ui-part="output"]');
    if (labels.length > 1) return fail(`A color slider takes at most one label part, found ${labels.length}`);
    if (outputs.length > 1) return fail(`A color slider takes at most one output part, found ${outputs.length}`);
    return { track, thumb, label: labels[0] ?? null, output: outputs[0] ?? null, problem: null };
}

export function isSpace(value: unknown): value is ColorSpace {
    return typeof value === 'string' && (COLOR_SPACES as readonly string[]).includes(value);
}

export function isChannel(value: unknown): value is ColorChannel {
    return typeof value === 'string' && (COLOR_CHANNELS as readonly string[]).includes(value);
}

/**
 * Option validation shared by direct attachment, `update()` and the element. Colour strings are checked by the
 * colour model, which throws a ColorError for unsupported text. This function rejects only shapes it can judge
 * without parsing. The channel is required, and whether it belongs to the colour's space is checked against the
 * colour itself, so that check lives with the derivation.
 */
export function assertColorSliderOptions(source: object): void {
    const options = source as Record<string, unknown>;
    if (options.channel === undefined) throw new TypeError('channel is required');
    if (!isChannel(options.channel)) throw new TypeError('channel must be a colour channel name');
    for (const name of ['value', 'defaultValue'] as const) {
        const value = options[name];
        if (value === undefined) continue;
        if (value === null) throw new TypeError(`${name} cannot be null`);
        if (typeof value !== 'string' && !(typeof value === 'object' && value !== null)) throw new TypeError(`${name} must be a colour string or a Color`);
    }
    if (options.colorSpace !== undefined && !isSpace(options.colorSpace)) throw new TypeError('colorSpace must be rgb, hsl or hsb');
    if (options.orientation !== undefined && options.orientation !== 'horizontal' && options.orientation !== 'vertical') {
        throw new TypeError('orientation must be horizontal or vertical');
    }
    for (const name of ['name', 'form', 'locale'] as const) {
        if (options[name] !== undefined && typeof options[name] !== 'string') throw new TypeError(`${name} must be a string`);
    }
    if (options.disabled !== undefined && typeof options.disabled !== 'boolean') throw new TypeError('disabled must be a boolean');
}
