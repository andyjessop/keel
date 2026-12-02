/**
 * Locale resolution and number formatting/parsing (K19).
 *
 * A component's locale is the nearest `lang` attribute, then the document's,
 * then the browser's. Number parsing uses @internationalized/number
 * (Apache-2.0, framework-independent), which understands locale numbering
 * systems, grouping and currency/percent/unit styles.
 */
import { NumberFormatter, NumberParser } from '@internationalized/number';

export function localeOf(el: Element): string {
    const tagged = el.closest('[lang]')?.getAttribute('lang');
    if (tagged) return tagged;
    const docLang = el.ownerDocument.documentElement.getAttribute('lang');
    if (docLang) return docLang;
    return el.ownerDocument.defaultView?.navigator.language ?? 'en-US';
}

const formatters = new Map<string, NumberFormatter>();

/** Cached number formatter for `locale` and `options`. */
export function numberFormatter(locale: string, options: Intl.NumberFormatOptions = {}): NumberFormatter {
    const key = `${locale}|${JSON.stringify(options)}`;
    let formatter = formatters.get(key);
    if (!formatter) {
        formatter = new NumberFormatter(locale, options);
        formatters.set(key, formatter);
    }
    return formatter;
}

/** A locale-aware parser for text typed by a user. */
export function numberParser(locale: string, options: Intl.NumberFormatOptions = {}): NumberParser {
    return new NumberParser(locale, options);
}

/** Percentage of `value` between `min` and `max`, clamped to 0..1. */
export function fraction(value: number, min: number, max: number): number {
    if (max <= min) return 0;
    return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** Clamp and snap `value` to `step` from `min`, without floating-point drift. */
export function snapToStep(value: number, min: number, max: number, step: number): number {
    if (!Number.isFinite(value)) return min;
    const clamped = Math.min(max, Math.max(min, value));
    if (!(step > 0)) return clamped;
    const decimals = Math.max(decimalsOf(step), decimalsOf(min));
    const snapped = Math.round((clamped - min) / step) * step + min;
    const fixed = Number(snapped.toFixed(decimals));
    return fixed > max ? Number((fixed - step).toFixed(decimals)) : fixed;
}

function decimalsOf(value: number): number {
    const text = String(value);
    const exponent = text.match(/e-(\d+)$/);
    if (exponent) return Number(exponent[1]);
    const dot = text.indexOf('.');
    return dot === -1 ? 0 : text.length - dot - 1;
}
