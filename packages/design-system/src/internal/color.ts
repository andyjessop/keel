/**
 * The framework-independent colour value model shared by every colour family.
 *
 * This module is pure: it has no top-level `window`, `document` or
 * `HTMLElement`, no React and no DOM types in its signatures. It supports the
 * audited RGB, HSL and HSB spaces with alpha, a bounded colour grammar,
 * conversions, formatting, channel ranges and localised colour names.
 *
 * The conversion formulas, channel ranges, formatting and OKLCH-based colour
 * naming follow Adobe's React Spectrum `react-stately/src/color/Color.ts` at
 * the pinned audit commit aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2
 * (Apache-2.0, Copyright 2020 Adobe). Keel differences from that source are
 * listed in the colour-swatch contract (SD-1 to SD-14) and the colour-swatch
 * documentation.
 */
import { COLOR_STRINGS, type ColorStrings, DEFAULT_COLOR_LOCALE } from './color-strings';
import { numberFormatter } from './locale';

export type { ColorStrings } from './color-strings';

export type ColorFormat = 'hex' | 'hexa' | 'rgb' | 'rgba' | 'hsl' | 'hsla' | 'hsb' | 'hsba';
export type ColorSpace = 'rgb' | 'hsl' | 'hsb';
export type ColorChannel = 'hue' | 'saturation' | 'brightness' | 'lightness' | 'red' | 'green' | 'blue' | 'alpha';

export interface ColorChannelRange {
    minValue: number;
    maxValue: number;
    step: number;
    pageSize: number;
}
export type ColorAxes = { xChannel: ColorChannel; yChannel: ColorChannel; zChannel: ColorChannel };

export const COLOR_SPACES: readonly ColorSpace[] = ['rgb', 'hsl', 'hsb'];
export const COLOR_FORMATS: readonly ColorFormat[] = ['hex', 'hexa', 'rgb', 'rgba', 'hsl', 'hsla', 'hsb', 'hsba'];
export const COLOR_CHANNELS: readonly ColorChannel[] = [
    'hue',
    'saturation',
    'brightness',
    'lightness',
    'red',
    'green',
    'blue',
    'alpha',
];

export function isColorSpace(value: unknown): value is ColorSpace {
    return typeof value === 'string' && (COLOR_SPACES as readonly string[]).includes(value);
}
export function isColorFormat(value: unknown): value is ColorFormat {
    return typeof value === 'string' && (COLOR_FORMATS as readonly string[]).includes(value);
}
export function isColorChannel(value: unknown): value is ColorChannel {
    return typeof value === 'string' && (COLOR_CHANNELS as readonly string[]).includes(value);
}

export type ColorErrorReason = 'syntax' | 'type' | 'channel' | 'format' | 'space' | 'value' | 'locale';

/** Every failure of the colour model. `reason` says which kind of input was wrong. */
export class ColorError extends Error {
    override readonly name = 'ColorError';
    readonly reason: ColorErrorReason;
    readonly input?: unknown;
    constructor(reason: ColorErrorReason, message: string, input?: unknown) {
        super(message);
        this.reason = reason;
        if (input !== undefined) this.input = input;
    }
}

/** An immutable colour value. */
export interface Color {
    /** Converts the colour to the given format's space and returns a colour. */
    toFormat(format: ColorFormat): Color;
    /** Converts the colour to a string in the given format. Defaults to `'css'`. */
    toString(format?: ColorFormat | 'css'): string;
    /** Returns an equal duplicate. */
    clone(): Color;
    /** Converts to rgb and returns the 24-bit integer. */
    toHexInt(): number;
    /** The numeric value of a channel. Throws `ColorError('channel')` for a channel this space lacks. */
    getChannelValue(channel: ColorChannel): number;
    /** A new colour with one channel set (clamped to its range; hue wraps). */
    withChannelValue(channel: ColorChannel, value: number): Color;
    getChannelRange(channel: ColorChannel): ColorChannelRange;
    /** A localised channel name for labels. */
    getChannelName(channel: ColorChannel, locale: string): string;
    getChannelFormatOptions(channel: ColorChannel): Intl.NumberFormatOptions;
    formatChannelValue(channel: ColorChannel, locale: string): string;
    getColorSpace(): ColorSpace;
    getColorSpaceAxes(xyChannels: { xChannel?: ColorChannel; yChannel?: ColorChannel }): ColorAxes;
    getColorChannels(): [ColorChannel, ColorChannel, ColorChannel];
    /** A localised description such as "vibrant red". */
    getColorName(locale: string): string;
    /** A localised lower-case hue word such as "red", or "gray" for an achromatic colour. */
    getHueName(locale: string): string;
    /** Same space and identical channels and alpha. */
    equals(other: Color): boolean;
}

// ---------------------------------------------------------------------------
// Numbers

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/** Round to `digits` decimal places. */
function toFixedNumber(value: number, digits: number): number {
    const pow = 10 ** digits;
    return Math.round(value * pow) / pow;
}

/** Wrap a hue into [0, 360). Exactly 360 stays 360. */
export function normalizeHue(hue: number): number {
    if (hue === 360) return hue;
    return ((hue % 360) + 360) % 360;
}

function byte(value: number): number {
    return clamp(Math.round(value), 0, 255);
}

// ---------------------------------------------------------------------------
// Channels, ranges and formats

const SPACE_CHANNELS: Readonly<Record<ColorSpace, readonly [ColorChannel, ColorChannel, ColorChannel]>> = {
    rgb: ['red', 'green', 'blue'],
    hsl: ['hue', 'saturation', 'lightness'],
    hsb: ['hue', 'saturation', 'brightness'],
};

export function getColorChannels(space: ColorSpace): [ColorChannel, ColorChannel, ColorChannel] {
    if (!isColorSpace(space)) throw new ColorError('space', `Unsupported color space: ${String(space)}`, space);
    return [...SPACE_CHANNELS[space]];
}

const ALPHA_RANGE: ColorChannelRange = { minValue: 0, maxValue: 1, step: 0.01, pageSize: 0.1 };
const RANGES: Readonly<Record<ColorChannel, ColorChannelRange>> = {
    red: { minValue: 0, maxValue: 255, step: 1, pageSize: 17 },
    green: { minValue: 0, maxValue: 255, step: 1, pageSize: 17 },
    blue: { minValue: 0, maxValue: 255, step: 1, pageSize: 17 },
    hue: { minValue: 0, maxValue: 360, step: 1, pageSize: 15 },
    saturation: { minValue: 0, maxValue: 100, step: 1, pageSize: 10 },
    lightness: { minValue: 0, maxValue: 100, step: 1, pageSize: 10 },
    brightness: { minValue: 0, maxValue: 100, step: 1, pageSize: 10 },
    alpha: ALPHA_RANGE,
};

function formatOptions(channel: ColorChannel): Intl.NumberFormatOptions {
    switch (channel) {
        case 'red':
        case 'green':
        case 'blue':
            return { style: 'decimal' };
        case 'hue':
            return { style: 'unit', unit: 'degree', unitDisplay: 'narrow' };
        default:
            return { style: 'percent' };
    }
}

function formatSpace(format: ColorFormat): ColorSpace {
    if (format.startsWith('hsl')) return 'hsl';
    if (format.startsWith('hsb')) return 'hsb';
    return 'rgb';
}

// ---------------------------------------------------------------------------
// Locale and strings

const stringRegistrations = new Map<string, Array<Partial<ColorStrings>>>();

/** A canonical locale tag, or null when the tag is not valid. */
function canonicalLocale(locale: unknown): string | null {
    if (typeof locale !== 'string' || locale === '') return null;
    try {
        return Intl.getCanonicalLocales(locale)[0] ?? null;
    } catch {
        return null;
    }
}

/** A locale that `Intl` accepts: the tag itself, or en-US. */
function safeLocale(locale: string): string {
    return canonicalLocale(locale) ?? DEFAULT_COLOR_LOCALE;
}

function knownLocales(): string[] {
    return [...new Set([...Object.keys(COLOR_STRINGS), ...stringRegistrations.keys()])];
}

/**
 * The locale whose dictionary applies to `locale`: an exact match among the
 * built-in and registered locales, then the bare language, then the first
 * known locale of the same language, then en-US. An invalid tag gives en-US.
 */
export function resolveColorLocale(locale: string): string {
    const tag = canonicalLocale(locale);
    if (!tag) return DEFAULT_COLOR_LOCALE;
    const known = knownLocales();
    const exact = known.find((key) => key.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const language = new Intl.Locale(tag).language;
    const bare = known.find((key) => key.toLowerCase() === language.toLowerCase());
    if (bare) return bare;
    return known.find((key) => key.toLowerCase().startsWith(`${language.toLowerCase()}-`)) ?? DEFAULT_COLOR_LOCALE;
}

export type ColorStringKey = keyof ColorStrings;

/** Dictionaries to consult for `locale`, most specific first. */
function candidates(locale: string): Array<Partial<ColorStrings>> {
    const tag = safeLocale(locale);
    const wanted = [tag.toLowerCase(), new Intl.Locale(tag).language.toLowerCase()];
    const list: Array<Partial<ColorStrings>> = [];
    for (const name of wanted) {
        for (const [key, entries] of stringRegistrations) {
            if (key.toLowerCase() !== name) continue;
            for (let index = entries.length - 1; index >= 0; index--) list.push(entries[index] as Partial<ColorStrings>);
        }
    }
    const builtIn = COLOR_STRINGS[resolveColorLocale(tag)];
    if (builtIn) list.push(builtIn);
    return list;
}

/** A localised string. Missing keys fall back to en-US key by key. */
export function getColorString(key: ColorStringKey, locale: string): string {
    for (const dictionary of [...candidates(locale), ...candidates(DEFAULT_COLOR_LOCALE)]) {
        const value = dictionary[key];
        if (value !== undefined) return value;
    }
    return key;
}

/**
 * Add strings for a locale (for example a language the built-in table lacks).
 * Registrations stack and the latest one that has a key wins. The returned
 * function removes exactly this registration.
 */
export function registerColorStrings(locale: string, strings: Partial<ColorStrings>): () => void {
    const tag = canonicalLocale(locale);
    if (!tag) throw new ColorError('locale', `Invalid locale tag: ${String(locale)}`, locale);
    const existing = knownLocales().find((key) => key.toLowerCase() === tag.toLowerCase()) ?? tag;
    const entry = { ...strings };
    const list = stringRegistrations.get(existing) ?? [];
    list.push(entry);
    stringRegistrations.set(existing, list);
    return () => {
        const current = stringRegistrations.get(existing);
        if (!current) return;
        const index = current.indexOf(entry);
        if (index !== -1) current.splice(index, 1);
        if (!current.length) stringRegistrations.delete(existing);
    };
}

function fill(template: string, values: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_match, name: string) => values[name] ?? '');
}

// ---------------------------------------------------------------------------
// The colour value

const BRAND = Symbol.for('keel.ui.color.v1');

type Triple = readonly [number, number, number];

class ColorValue implements Color {
    readonly #space: ColorSpace;
    readonly #values: Triple;
    readonly #alpha: number;

    constructor(space: ColorSpace, values: Triple, alpha: number) {
        this.#space = space;
        this.#values = values;
        this.#alpha = alpha;
        Object.defineProperty(this, BRAND, { value: true });
        Object.freeze(this);
    }

    getColorSpace(): ColorSpace {
        return this.#space;
    }

    getColorChannels(): [ColorChannel, ColorChannel, ColorChannel] {
        return [...SPACE_CHANNELS[this.#space]];
    }

    #has(channel: ColorChannel): boolean {
        return channel === 'alpha' || SPACE_CHANNELS[this.#space].includes(channel);
    }

    #require(channel: ColorChannel): void {
        if (!this.#has(channel)) throw new ColorError('channel', `Unsupported color channel: ${String(channel)}`, channel);
    }

    getChannelValue(channel: ColorChannel): number {
        this.#require(channel);
        if (channel === 'alpha') return this.#alpha;
        return this.#values[SPACE_CHANNELS[this.#space].indexOf(channel)] as number;
    }

    withChannelValue(channel: ColorChannel, value: number): Color {
        this.#require(channel);
        if (typeof value !== 'number' || !Number.isFinite(value))
            throw new ColorError('value', `Channel value must be a finite number: ${String(value)}`, value);
        const range = RANGES[channel];
        const next = channel === 'hue' ? normalizeHue(value) : clamp(value, range.minValue, range.maxValue);
        if (channel === 'alpha') return new ColorValue(this.#space, this.#values, next);
        const index = SPACE_CHANNELS[this.#space].indexOf(channel);
        const values = [...this.#values] as [number, number, number];
        values[index] = next;
        return new ColorValue(this.#space, values, this.#alpha);
    }

    getChannelRange(channel: ColorChannel): ColorChannelRange {
        this.#require(channel);
        return { ...RANGES[channel] };
    }

    getChannelFormatOptions(channel: ColorChannel): Intl.NumberFormatOptions {
        this.#require(channel);
        return formatOptions(channel);
    }

    formatChannelValue(channel: ColorChannel, locale: string): string {
        const options = this.getChannelFormatOptions(channel);
        let value = this.getChannelValue(channel);
        if (channel === 'saturation' || channel === 'lightness' || channel === 'brightness') value /= 100;
        return numberFormatter(safeLocale(locale), options).format(value);
    }

    getChannelName(channel: ColorChannel, locale: string): string {
        if (!isColorChannel(channel)) throw new ColorError('channel', `Unsupported color channel: ${String(channel)}`, channel);
        return getColorString(channel, locale);
    }

    getColorSpaceAxes(xyChannels: { xChannel?: ColorChannel; yChannel?: ColorChannel }): ColorAxes {
        const channels = SPACE_CHANNELS[this.#space];
        const { xChannel, yChannel } = xyChannels;
        for (const channel of [xChannel, yChannel]) {
            if (channel !== undefined && !channels.includes(channel))
                throw new ColorError('channel', `Channel ${String(channel)} does not belong to the ${this.#space} space`, channel);
        }
        if (xChannel !== undefined && xChannel === yChannel)
            throw new ColorError('channel', `The x and y axes must differ: ${xChannel}`, xChannel);
        const x = xChannel ?? channels.find((channel) => channel !== yChannel);
        const y = yChannel ?? channels.find((channel) => channel !== x);
        const z = channels.find((channel) => channel !== x && channel !== y);
        return { xChannel: x as ColorChannel, yChannel: y as ColorChannel, zChannel: z as ColorChannel };
    }

    clone(): Color {
        return new ColorValue(this.#space, this.#values, this.#alpha);
    }

    equals(other: Color): boolean {
        return colorsEqual(this, other);
    }

    toFormat(format: ColorFormat): Color {
        if (!isColorFormat(format)) throw new ColorError('format', `Unsupported color format: ${String(format)}`, format);
        const target = formatSpace(format);
        if (target === this.#space) return this;
        return convert(this.#space, target, this.#values, this.#alpha);
    }

    toHexInt(): number {
        const rgb = this.toFormat('rgb') as ColorValue;
        const [red, green, blue] = rgb.#values;
        return (byte(red) << 16) | (byte(green) << 8) | byte(blue);
    }

    toString(format: ColorFormat | 'css' = 'css'): string {
        if (format !== 'css' && !isColorFormat(format))
            throw new ColorError('format', `Unsupported color format: ${String(format)}`, format);
        if (format === 'css') {
            if (this.#space === 'rgb') return this.toString('rgba');
            if (this.#space === 'hsl') return this.toString('hsla');
            return this.toFormat('hsl').toString('css');
        }
        if (formatSpace(format) !== this.#space) return this.toFormat(format).toString(format);
        const [a, b, c] = this.#values;
        switch (format) {
            case 'hex':
            case 'hexa': {
                const channels = [a, b, c].map((value) => byte(value).toString(16).padStart(2, '0'));
                if (format === 'hexa') channels.push(byte(this.#alpha * 255).toString(16).padStart(2, '0'));
                return `#${channels.join('').toUpperCase()}`;
            }
            case 'rgb':
                return `rgb(${a}, ${b}, ${c})`;
            case 'rgba':
                return `rgba(${a}, ${b}, ${c}, ${this.#alpha})`;
            case 'hsl':
            case 'hsb':
                return `${format}(${a}, ${toFixedNumber(b, 2)}%, ${toFixedNumber(c, 2)}%)`;
            default:
                return `${format}(${a}, ${toFixedNumber(b, 2)}%, ${toFixedNumber(c, 2)}%, ${this.#alpha})`;
        }
    }

    getColorName(locale: string): string {
        const tag = safeLocale(locale);
        const [lightness, chroma, hue] = toOKLCH(this);
        const alpha = this.#alpha;
        if (lightness > 0.999 || lightness < 0.001) {
            // SD-5: white and black keep their transparency.
            const word = getColorString(lightness > 0.999 ? 'white' : 'black', tag);
            return alpha < 1 ? transparentName(tag, '', '', word, alpha) : word;
        }
        const [hueWord, adjusted] = oklchHue(lightness, chroma, hue, tag);
        let chromaKey: ColorStringKey | '' = '';
        if (chroma <= 0.1 && chroma >= GRAY_THRESHOLD) chromaKey = adjusted >= 0.7 ? 'pale' : 'grayish';
        else if (chroma >= 0.15) chromaKey = 'vibrant';
        let lightnessKey: ColorStringKey | '' = '';
        if (adjusted < 0.3) lightnessKey = 'very dark';
        else if (adjusted < MAX_DARK_LIGHTNESS) lightnessKey = 'dark';
        else if (adjusted < 0.7) lightnessKey = '';
        else if (adjusted < 0.85) lightnessKey = 'light';
        else lightnessKey = 'very light';
        const chromaWord = chromaKey ? getColorString(chromaKey, tag) : '';
        const lightnessWord = lightnessKey ? getColorString(lightnessKey, tag) : '';
        if (alpha < 1) return transparentName(tag, lightnessWord, chromaWord, hueWord, alpha);
        return tidy(fill(getColorString('colorName', tag), { lightness: lightnessWord, chroma: chromaWord, hue: hueWord }));
    }

    getHueName(locale: string): string {
        const tag = safeLocale(locale);
        const [lightness, chroma, hue] = toOKLCH(this);
        return oklchHue(lightness, chroma, hue, tag)[0];
    }
}

function tidy(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

function transparentName(locale: string, lightness: string, chroma: string, hue: string, alpha: number): string {
    const percentTransparent = numberFormatter(locale, { style: 'percent' }).format(1 - alpha);
    return tidy(fill(getColorString('transparentColorName', locale), { lightness, chroma, hue, percentTransparent }));
}

// ---------------------------------------------------------------------------
// Conversions (formulas from the Wikipedia articles the source cites)

function convert(from: ColorSpace, to: ColorSpace, values: Triple, alpha: number): Color {
    if (from === 'rgb') return to === 'hsb' ? rgbToHsb(values, alpha) : rgbToHsl(values, alpha);
    if (from === 'hsb') return to === 'hsl' ? hsbToHsl(values, alpha) : hsbToRgb(values, alpha);
    return to === 'hsb' ? hslToHsb(values, alpha) : hslToRgb(values, alpha);
}

function sextantHue(red: number, green: number, blue: number, max: number, chroma: number): number {
    let hue: number;
    if (max === red) hue = (green - blue) / chroma + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / chroma + 2;
    else hue = (red - green) / chroma + 4;
    return hue / 6;
}

function rgbToHsb([r, g, b]: Triple, alpha: number): Color {
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const min = Math.min(red, green, blue);
    const brightness = Math.max(red, green, blue);
    const chroma = brightness - min;
    const saturation = brightness === 0 ? 0 : chroma / brightness;
    const hue = chroma === 0 ? 0 : sextantHue(red, green, blue, brightness, chroma);
    return new ColorValue(
        'hsb',
        [toFixedNumber(hue * 360, 2), toFixedNumber(saturation * 100, 2), toFixedNumber(brightness * 100, 2)],
        alpha,
    );
}

function rgbToHsl([r, g, b]: Triple, alpha: number): Color {
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const min = Math.min(red, green, blue);
    const max = Math.max(red, green, blue);
    const lightness = (max + min) / 2;
    const chroma = max - min;
    let hue = 0;
    let saturation = 0;
    if (chroma !== 0) {
        saturation = chroma / (lightness < 0.5 ? max + min : 2 - max - min);
        hue = sextantHue(red, green, blue, max, chroma);
    }
    return new ColorValue(
        'hsl',
        [toFixedNumber(hue * 360, 2), toFixedNumber(saturation * 100, 2), toFixedNumber(lightness * 100, 2)],
        alpha,
    );
}

function hsbToHsl([hue, s, b]: Triple, alpha: number): Color {
    let saturation = s / 100;
    const brightness = b / 100;
    const lightness = brightness * (1 - saturation / 2);
    saturation = lightness === 0 || lightness === 1 ? 0 : (brightness - lightness) / Math.min(lightness, 1 - lightness);
    return new ColorValue(
        'hsl',
        [toFixedNumber(hue, 2), toFixedNumber(saturation * 100, 2), toFixedNumber(lightness * 100, 2)],
        alpha,
    );
}

function hsbToRgb([hue, s, b]: Triple, alpha: number): Color {
    const saturation = s / 100;
    const brightness = b / 100;
    const fn = (n: number): number => {
        const k = (n + hue / 60) % 6;
        return brightness - saturation * brightness * Math.max(Math.min(k, 4 - k, 1), 0);
    };
    return new ColorValue('rgb', [Math.round(fn(5) * 255), Math.round(fn(3) * 255), Math.round(fn(1) * 255)], alpha);
}

function hslToHsb([hue, s, l]: Triple, alpha: number): Color {
    const saturation = s / 100;
    const lightness = l / 100;
    const brightness = lightness + saturation * Math.min(lightness, 1 - lightness);
    const next = brightness === 0 ? 0 : 2 * (1 - lightness / brightness);
    return new ColorValue(
        'hsb',
        [toFixedNumber(hue, 2), toFixedNumber(next * 100, 2), toFixedNumber(brightness * 100, 2)],
        alpha,
    );
}

function hslToRgb([hue, s, l]: Triple, alpha: number): Color {
    const saturation = s / 100;
    const lightness = l / 100;
    const a = saturation * Math.min(lightness, 1 - lightness);
    const fn = (n: number): number => {
        const k = (n + hue / 30) % 12;
        return lightness - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    };
    return new ColorValue('rgb', [Math.round(fn(0) * 255), Math.round(fn(8) * 255), Math.round(fn(4) * 255)], alpha);
}

// ---------------------------------------------------------------------------
// Colour names (OKLCH, https://www.w3.org/TR/css-color-4/#color-conversion-code)

// Lightness threshold between orange and brown.
const ORANGE_LIGHTNESS_THRESHOLD = 0.68;
// Lightness threshold between pure yellow and "yellow green".
const YELLOW_GREEN_LIGHTNESS_THRESHOLD = 0.85;
// The maximum lightness considered to be "dark".
const MAX_DARK_LIGHTNESS = 0.55;
// The chroma threshold between gray and colour.
const GRAY_THRESHOLD = 0.001;
const OKLCH_HUES: ReadonlyArray<readonly [number, ColorStringKey]> = [
    [0, 'pink'],
    [15, 'red'],
    [48, 'orange'],
    [94, 'yellow'],
    [135, 'green'],
    [175, 'cyan'],
    [264, 'blue'],
    [284, 'purple'],
    [320, 'magenta'],
    [349, 'pink'],
];

/** The hue word (lower case) and the lightness to use for the lightness word. */
function oklchHue(lightness: number, chroma: number, hue: number, locale: string): [string, number] {
    let l = lightness;
    if (chroma < GRAY_THRESHOLD) return [getColorString('gray', locale), l];
    for (let index = 0; index < OKLCH_HUES.length; index++) {
        const [start, startName] = OKLCH_HUES[index] as readonly [number, ColorStringKey];
        const [next, nextName] = OKLCH_HUES[index + 1] ?? ([360, 'pink'] as const);
        if (hue >= start && hue < next) {
            let name: string = startName;
            // Split orange into brown and orange by lightness.
            if (name === 'orange') {
                if (l < ORANGE_LIGHTNESS_THRESHOLD) name = 'brown';
                else l = l - ORANGE_LIGHTNESS_THRESHOLD + MAX_DARK_LIGHTNESS;
            }
            // At least halfway to the next hue: name both.
            if (hue > start + (next - start) / 2 && name !== nextName) name = `${name} ${nextName}`;
            else if (name === 'yellow' && l < YELLOW_GREEN_LIGHTNESS_THRESHOLD) name = 'yellow green';
            return [getColorString(name as ColorStringKey, locale).toLocaleLowerCase(locale), l];
        }
    }
    throw new ColorError('value', 'Unexpected hue', hue);
}

function toOKLCH(color: Color): [number, number, number] {
    const rgb = color.toFormat('rgb');
    const [red, green, blue] = [
        rgb.getChannelValue('red') / 255,
        rgb.getChannelValue('green') / 255,
        rgb.getChannelValue('blue') / 255,
    ].map(linearise) as [number, number, number];
    const [x, y, z] = multiply(
        [
            506752 / 1228815,
            87881 / 245763,
            12673 / 70218,
            87098 / 409605,
            175762 / 245763,
            12673 / 175545,
            7918 / 409605,
            87881 / 737289,
            1001167 / 1053270,
        ],
        red,
        green,
        blue,
    );
    const [a, b, c] = multiply(
        [
            0.819022437996703, 0.3619062600528904, -0.1288737815209879, 0.0329836539323885, 0.9292868615863434,
            0.0361446663506424, 0.0481771893596242, 0.2642395317527308, 0.6335478284694309,
        ],
        x,
        y,
        z,
    );
    const [l, labA, labB] = multiply(
        [
            0.210454268309314, 0.7936177747023054, -0.0040720430116193, 1.9779985324311684, -2.4285922420485799,
            0.450593709617411, 0.0259040424655478, 0.7827717124575296, -0.8086757549230774,
        ],
        Math.cbrt(a),
        Math.cbrt(b),
        Math.cbrt(c),
    );
    const hue = (Math.atan2(labB, labA) * 180) / Math.PI;
    return [l, Math.sqrt(labA ** 2 + labB ** 2), hue >= 0 ? hue : hue + 360];
}

function linearise(value: number): number {
    const sign = value < 0 ? -1 : 1;
    const abs = Math.abs(value);
    if (abs <= 0.04045) return value / 12.92;
    return sign * ((abs + 0.055) / 1.055) ** 2.4;
}

function multiply(m: number[], x: number, y: number, z: number): [number, number, number] {
    return [
        (m[0] as number) * x + (m[1] as number) * y + (m[2] as number) * z,
        (m[3] as number) * x + (m[4] as number) * y + (m[5] as number) * z,
        (m[6] as number) * x + (m[7] as number) * y + (m[8] as number) * z,
    ];
}

// ---------------------------------------------------------------------------
// Parsing

const NUMBER = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const SPACE = '[ \\t\\r\\n]*';
const HEX = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = new RegExp(
    `^rgba?\\(${SPACE}(${NUMBER})${SPACE},${SPACE}(${NUMBER})${SPACE},${SPACE}(${NUMBER})(?:${SPACE},${SPACE}(${NUMBER}))?${SPACE}\\)$`,
);
const HS3 = new RegExp(
    `^(hsl|hsb)\\(${SPACE}(${NUMBER})${SPACE},${SPACE}(${NUMBER})%${SPACE},${SPACE}(${NUMBER})%${SPACE}\\)$`,
);
const HS4 = new RegExp(
    `^(hsla|hsba)\\(${SPACE}(${NUMBER})${SPACE},${SPACE}(${NUMBER})%${SPACE},${SPACE}(${NUMBER})%${SPACE},${SPACE}(${NUMBER})${SPACE}\\)$`,
);

function syntax(value: string): ColorError {
    return new ColorError('syntax', `Invalid color value: ${value}`, value);
}

function parseNumber(text: string, input: string): number {
    const value = Number(text);
    if (!Number.isFinite(value)) throw syntax(input);
    return value;
}

/** Parses a colour from a string. Throws `ColorError` for anything outside the supported grammar. */
export function parseColor(value: string): Color {
    if (typeof value !== 'string') throw new ColorError('type', `Expected a color string, got ${typeof value}`, value);
    if (HEX.test(value)) {
        const digits = value.slice(1);
        const expanded = digits.length < 6 ? digits.replace(/./g, '$&$&') : digits;
        const bytes = expanded.match(/../g)?.map((pair) => Number.parseInt(pair, 16)) ?? [];
        const alpha = bytes[3] === undefined ? 1 : bytes[3] / 255;
        return new ColorValue('rgb', [bytes[0] as number, bytes[1] as number, bytes[2] as number], alpha);
    }
    const rgb = RGB.exec(value);
    if (rgb) {
        const [r, g, b, a] = [rgb[1], rgb[2], rgb[3], rgb[4]].map((part) =>
            part === undefined ? undefined : parseNumber(part, value),
        );
        return new ColorValue(
            'rgb',
            [clamp(r as number, 0, 255), clamp(g as number, 0, 255), clamp(b as number, 0, 255)],
            clamp(a ?? 1, 0, 1),
        );
    }
    const three = HS3.exec(value);
    const four = three ? null : HS4.exec(value);
    const match = three ?? four;
    if (match) {
        const space = (match[1] as string).slice(0, 3) as ColorSpace;
        const [h, s, l, a] = [match[2], match[3], match[4], match[5]].map((part) =>
            part === undefined ? undefined : parseNumber(part, value),
        );
        return new ColorValue(
            space,
            [normalizeHue(h as number), clamp(s as number, 0, 100), clamp(l as number, 0, 100)],
            clamp(a ?? 1, 0, 1),
        );
    }
    throw syntax(value);
}

/** Like `parseColor`, but returns null for anything that is not a supported colour string. */
export function tryParseColor(value: unknown): Color | null {
    if (typeof value !== 'string') return null;
    try {
        return parseColor(value);
    } catch {
        return null;
    }
}

/** True for a colour produced by this module (also across two bundled copies of it). */
export function isColor(value: unknown): value is Color {
    return typeof value === 'object' && value !== null && Reflect.get(value, BRAND) === true;
}

/**
 * A string is parsed; a Keel colour is returned as is; a structurally
 * compatible colour from another implementation is rebuilt in its own space.
 */
export function normalizeColor(value: string | Color): Color {
    if (typeof value === 'string') return parseColor(value);
    if (isColor(value)) return value;
    if (typeof value === 'object' && value !== null) {
        const foreign = value as Partial<Color>;
        if (typeof foreign.getColorSpace === 'function' && typeof foreign.toString === 'function') {
            try {
                const space = foreign.getColorSpace();
                if (isColorSpace(space)) {
                    const format: ColorFormat = space === 'rgb' ? 'rgba' : space === 'hsl' ? 'hsla' : 'hsba';
                    return parseColor(foreign.toString(format));
                }
            } catch {
                // Fall through to the type error below.
            }
        }
    }
    throw new ColorError('type', `Expected a color string or Color, got ${typeof value}`, value);
}

// ---------------------------------------------------------------------------
// Comparison and names

/** Same space and strictly equal channels and alpha. */
export function colorsEqual(a: Color, b: Color): boolean {
    if (a.getColorSpace() !== b.getColorSpace()) return false;
    const channels = a.getColorChannels();
    return (
        channels.every((channel) => a.getChannelValue(channel) === b.getChannelValue(channel)) &&
        a.getChannelValue('alpha') === b.getChannelValue('alpha')
    );
}

/** The 8-bit sRGB identity (`#RRGGBBAA`) used to de-duplicate colours across spaces. */
export function colorIdentity(color: Color): string {
    return color.toString('hexa');
}

/** An alpha of exactly 0 is "transparent"; any other colour gets its generated name. */
export function getAccessibleColorName(color: Color, locale: string): string {
    return color.getChannelValue('alpha') === 0 ? getColorString('transparent', locale) : color.getColorName(locale);
}
