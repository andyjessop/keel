/**
 * Structure and option validation for `ui-slider` (contract sections 2.3, 2.5
 * and 4.1). Everything here reads the DOM or checks plain values. It changes
 * nothing, so a failed scan leaves the markup untouched.
 */
import { optionalPart, owned, part } from '../../internal/controller';
import { CollectionError } from '../../internal/collection';
import type { Orientation } from './model';

export interface SliderStructure {
    readonly track: HTMLElement | null;
    readonly thumbs: readonly HTMLInputElement[];
    readonly keys: readonly string[];
    readonly fill: HTMLElement | null;
    readonly output: HTMLOutputElement | null;
    readonly label: HTMLElement | null;
    /** Null when valid. A key problem is a CollectionError; any other problem is a plain Error. */
    readonly problem: string | null;
    readonly keyProblem: boolean;
}

/** Scan the owned parts of `root` and say whether they form a usable slider. */
export function scanStructure(root: HTMLElement): SliderStructure {
    const none = { track: null, thumbs: [], keys: [], fill: null, output: null, label: null };
    const fail = (problem: string, keyProblem = false): SliderStructure => ({ ...none, problem, keyProblem });
    const tracks = owned<HTMLElement>(root, '[data-ui-part="track"]');
    if (tracks.length !== 1) return fail(`A slider needs exactly one track part, found ${tracks.length}`);
    const track = tracks[0] as HTMLElement;
    const thumbs = owned<HTMLInputElement>(root, 'input[data-ui-part="thumb"]');
    if (thumbs.length === 0) return fail('A slider needs at least one thumb part');
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const thumb of thumbs) {
        const key = thumb.getAttribute('data-ui-key') ?? '';
        if (key === '') return fail('A slider thumb needs a non-empty data-ui-key', true);
        if (seen.has(key)) return fail(`Duplicate slider thumb key "${key}"`, true);
        seen.add(key);
        keys.push(key);
        if (thumb.type !== 'range') return fail('A slider thumb must be an input of type range');
        if (!track.contains(thumb)) return fail('A slider thumb must be inside the track');
    }
    let fill: HTMLElement | null;
    let output: HTMLOutputElement | null;
    let label: HTMLElement | null;
    try {
        fill = optionalPart<HTMLElement>(root, 'fill');
        output = optionalPart<HTMLOutputElement>(root, 'output');
        label = optionalPart<HTMLElement>(root, 'label');
        part(root, 'track');
    } catch (error: unknown) {
        return fail(error instanceof Error ? error.message : String(error));
    }
    if (fill && !track.contains(fill)) return fail('The fill part must be inside the track');
    return { track, thumbs, keys, fill, output, label, problem: null, keyProblem: false };
}

/** Whether a scan's problem is about identity (a CollectionError when attaching directly). */
export function problemError(structure: SliderStructure): Error {
    return structure.keyProblem ? new CollectionError(structure.problem ?? 'invalid key') : new Error(structure.problem ?? 'invalid structure');
}

export function isOrientation(value: unknown): value is Orientation {
    return value === 'horizontal' || value === 'vertical';
}

function finite(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/** Accept a number or an array of finite numbers; anything else is a TypeError. */
export function checkValue(name: string, value: unknown): void {
    if (value === undefined) return;
    if (finite(value)) return;
    if (Array.isArray(value) && value.length > 0 && value.every(finite)) return;
    throw new TypeError(`${name} must be a finite number or a non-empty array of finite numbers`);
}

/** Option validation shared by direct attachment and the element. Throws TypeError. */
export function assertSliderOptions(options: Record<string, unknown>): void {
    checkValue('value', options.value);
    checkValue('defaultValue', options.defaultValue);
    if (options.value === null || options.defaultValue === null) throw new TypeError('value and defaultValue cannot be null');
    if (typeof options.value === 'number' && Array.isArray(options.defaultValue)) throw new TypeError('value and defaultValue must have the same shape');
    if (Array.isArray(options.value) && typeof options.defaultValue === 'number') throw new TypeError('value and defaultValue must have the same shape');
    const min = options.minValue ?? 0;
    const max = options.maxValue ?? 100;
    const step = options.step ?? 1;
    if (!finite(min) || !finite(max) || min > max) throw new TypeError('minValue and maxValue must be finite, with minValue not above maxValue');
    if (!finite(step) || step <= 0) throw new TypeError('step must be a finite number greater than zero');
    if (options.orientation !== undefined && !isOrientation(options.orientation)) throw new TypeError('orientation must be horizontal or vertical');
    if (options.fillOffset !== undefined && !finite(options.fillOffset)) throw new TypeError('fillOffset must be a finite number');
    if (options.locale !== undefined && typeof options.locale !== 'string') throw new TypeError('locale must be a string');
}

/** A value as an array, for thumb-count checks. */
export function asArray(value: number | readonly number[] | undefined): readonly number[] | undefined {
    if (value === undefined) return undefined;
    return typeof value === 'number' ? [value] : value;
}

/** The DOM-independent report for a host callback that throws: it reaches the page's error channel, not the caller. */
export function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}
