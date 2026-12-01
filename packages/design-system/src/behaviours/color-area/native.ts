/**
 * Structure and option validation for `ui-color-area`. Reads the DOM and checks
 * plain values, and changes nothing, so a failed scan leaves the markup alone.
 *
 * The markup the controller expects is the brief's anatomy:
 *
 *   <ui-color-area aria-label="...">
 *     <div data-ui-part="area">
 *       <input type="range" data-ui-part="x-input">
 *       <input type="range" data-ui-part="y-input">
 *       <span data-ui-part="thumb"></span>
 *     </div>
 *   </ui-color-area>
 *
 * The source nests both inputs inside its thumb. Keel keeps them beside the thumb
 * (a recorded difference), so the area is the pointer surface and the keyboard scope.
 */
import { owned } from '../../internal/controller';
import { type ColorChannel, COLOR_CHANNELS, type ColorSpace, COLOR_SPACES } from '../../internal/color';

export interface ColorAreaStructure {
    readonly area: HTMLElement | null;
    readonly thumb: HTMLElement | null;
    readonly xInput: HTMLInputElement | null;
    readonly yInput: HTMLInputElement | null;
    /** Null when valid. A problem leaves the element unready and is reported with `reportError`. */
    readonly problem: string | null;
}

const NONE: ColorAreaStructure = { area: null, thumb: null, xInput: null, yInput: null, problem: null };

/** Scan the owned parts of `root` and say whether they form a usable colour area. */
export function scanStructure(root: HTMLElement): ColorAreaStructure {
    const fail = (problem: string): ColorAreaStructure => ({ ...NONE, problem });
    const areas = owned<HTMLElement>(root, '[data-ui-part="area"]');
    if (areas.length !== 1) return fail(`A color area needs exactly one area part, found ${areas.length}`);
    const area = areas[0] as HTMLElement;
    const thumbs = owned<HTMLElement>(root, '[data-ui-part="thumb"]');
    if (thumbs.length !== 1) return fail(`A color area needs exactly one thumb part, found ${thumbs.length}`);
    const thumb = thumbs[0] as HTMLElement;
    const xs = owned<HTMLInputElement>(root, 'input[data-ui-part="x-input"]');
    const ys = owned<HTMLInputElement>(root, 'input[data-ui-part="y-input"]');
    if (xs.length !== 1 || ys.length !== 1) return fail('A color area needs exactly one x-input and one y-input part');
    const xInput = xs[0] as HTMLInputElement;
    const yInput = ys[0] as HTMLInputElement;
    if (xInput.type !== 'range' || yInput.type !== 'range') return fail('The x-input and y-input parts must be inputs of type range');
    if (!area.contains(thumb) || !area.contains(xInput) || !area.contains(yInput)) return fail('The thumb and both inputs must be inside the area part');
    return { area, thumb, xInput, yInput, problem: null };
}

export function isSpace(value: unknown): value is ColorSpace {
    return typeof value === 'string' && (COLOR_SPACES as readonly string[]).includes(value);
}

export function isChannel(value: unknown): value is ColorChannel {
    return typeof value === 'string' && (COLOR_CHANNELS as readonly string[]).includes(value);
}

/**
 * Option validation shared by direct attachment and the element. Colour strings
 * are checked later by the colour model, which throws a ColorError for unsupported
 * text. This function rejects only shapes it can judge without parsing.
 */
export function assertColorAreaOptions(options: Record<string, unknown>): void {
    for (const name of ['value', 'defaultValue'] as const) {
        const value = options[name];
        if (value === undefined) continue;
        if (value === null) throw new TypeError(`${name} cannot be null`);
        if (typeof value !== 'string' && !(typeof value === 'object' && value !== null)) throw new TypeError(`${name} must be a colour string or a Color`);
    }
    if (options.colorSpace !== undefined && !isSpace(options.colorSpace)) throw new TypeError('colorSpace must be rgb, hsl or hsb');
    for (const name of ['xChannel', 'yChannel'] as const) {
        if (options[name] !== undefined && !isChannel(options[name])) throw new TypeError(`${name} must be a colour channel name`);
    }
    for (const name of ['xName', 'yName', 'form', 'locale'] as const) {
        if (options[name] !== undefined && typeof options[name] !== 'string') throw new TypeError(`${name} must be a string`);
    }
    if (options.disabled !== undefined && typeof options.disabled !== 'boolean') throw new TypeError('disabled must be a boolean');
}
