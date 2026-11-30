/**
 * Pure model of the Select family: option checks, value normalisation, the
 * collection model, the displayed text and the hidden select's option plan.
 * No DOM access, no machine and no resources.
 */
import type { FocusStrategy, SelectionMode, SelectKeyInput, SelectOptions, SelectValueInput } from './types';

export interface Entry {
    readonly key: string;
    readonly label: string;
    readonly disabled: boolean;
}

/** More entries than this and the hidden select holds only the blank option and the selected keys (P-3). */
export const NATIVE_OPTION_LIMIT = 300;

/** Coerce one supplied key. The empty string, a non-finite number and any other type are a `TypeError`. */
export function normaliseKey(raw: unknown): string {
    if (typeof raw === 'string') {
        if (raw === '') throw new TypeError('A select key must not be the empty string');
        return raw;
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
    throw new TypeError(`A select key must be a string or a finite number, not ${typeof raw}`);
}

/**
 * Normalise a supplied value for `mode` (contract 5.2).
 * Single: an array gives its first element; nullish gives empty.
 * Multiple: an array gives its distinct keys in first-occurrence order; a scalar gives `[key]`; nullish gives empty.
 */
export function normaliseValue(mode: SelectionMode, raw: SelectValueInput | undefined): readonly string[] {
    if (raw === undefined || raw === null) return [];
    if (Array.isArray(raw)) {
        const keys: string[] = [];
        for (const item of raw as readonly unknown[]) {
            const key = normaliseKey(item);
            if (!keys.includes(key)) keys.push(key);
        }
        return mode === 'single' ? keys.slice(0, 1) : keys;
    }
    return [normaliseKey(raw)];
}

/** The public shape of a committed value: a key or null (single), a fresh array (multiple). */
export function publicValue(mode: SelectionMode, keys: readonly string[]): string | null | string[] {
    return mode === 'single' ? (keys[0] ?? null) : [...keys];
}

export function sameKeys(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((key, index) => key === b[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const POPOVER_KEYS = [
    'placement',
    'offset',
    'crossOffset',
    'containerPadding',
    'shouldFlip',
    'maxHeight',
    'boundaryElement',
    'shouldUpdatePosition',
    'skipAnimation',
] as const;

/** Throws `TypeError` for an invalid snapshot (contract 3.1). */
export function assertSelectOptions(options: unknown): asserts options is SelectOptions {
    if (!isRecord(options)) throw new TypeError('Select options must be an object');
    const o = options;
    if (o['selectionMode'] !== undefined && o['selectionMode'] !== 'single' && o['selectionMode'] !== 'multiple')
        throw new TypeError("selectionMode must be 'single' or 'multiple'");
    if (o['validationBehavior'] !== undefined && o['validationBehavior'] !== 'native' && o['validationBehavior'] !== 'aria')
        throw new TypeError("validationBehavior must be 'native' or 'aria'");
    const mode: SelectionMode = o['selectionMode'] === 'multiple' ? 'multiple' : 'single';
    for (const name of ['value', 'defaultValue'] as const) normaliseValue(mode, o[name] as SelectValueInput | undefined);
    for (const name of ['selectedKey', 'defaultSelectedKey'] as const) {
        const raw = o[name];
        if (raw !== undefined && raw !== null) normaliseKey(raw);
    }
    for (const name of ['restoredValue', 'restoredBaseline'] as const) {
        const raw = o[name];
        if (raw !== undefined) normaliseValue('multiple', raw as SelectValueInput);
    }
    const disabledKeys = o['disabledKeys'];
    if (disabledKeys !== undefined) {
        if (typeof disabledKeys === 'string' || typeof (disabledKeys as Iterable<unknown>)?.[Symbol.iterator] !== 'function')
            throw new TypeError('disabledKeys must be an iterable of keys');
        for (const key of disabledKeys as Iterable<unknown>) normaliseKey(key);
    }
    for (const name of ['disabled', 'required', 'invalid', 'shouldCloseOnSelect', 'allowsEmptyCollection', 'open', 'defaultOpen', 'autoFocus', 'loading'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'boolean') throw new TypeError(`${name} must be a boolean or undefined`);
    }
    for (const name of ['name', 'form', 'autoComplete', 'placeholder'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'string') throw new TypeError(`${name} must be a string or undefined`);
    }
    for (const name of ['validate', 'onValueRequest', 'onValueChange', 'onOpenRequest', 'onOpenChange', 'onLoadMore', 'onViewChange'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'function') throw new TypeError(`${name} must be a function or undefined`);
    }
    const offset = o['scrollOffset'];
    if (offset !== undefined && (typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0))
        throw new TypeError('scrollOffset must be a finite number of at least 0');
    const popover = o['popover'];
    if (popover !== undefined) {
        if (!isRecord(popover)) throw new TypeError('popover must be an object');
        for (const key of Object.keys(popover)) {
            if (!(POPOVER_KEYS as readonly string[]).includes(key)) throw new TypeError(`popover.${key} is not a supported popover setting`);
        }
    }
    const messages = o['messages'];
    if (messages !== undefined && !isRecord(messages)) throw new TypeError('messages must be an object');
}

export interface Resolved {
    readonly mode: SelectionMode;
    /** `undefined`: uncontrolled. */
    readonly value: readonly string[] | undefined;
    readonly defaultValue: readonly string[] | undefined;
    readonly disabledKeys: ReadonlySet<string>;
    readonly shouldClose: boolean;
}

/** Resolve the value channels, folding the deprecated single-mode aliases in (contract 3.1). */
export function resolveOptions(options: SelectOptions): Resolved {
    const mode: SelectionMode = options.selectionMode === 'multiple' ? 'multiple' : 'single';
    const aliasValue = mode === 'single' ? options.selectedKey : undefined;
    const aliasDefault = mode === 'single' ? options.defaultSelectedKey : undefined;
    const rawValue = options.value !== undefined ? options.value : (aliasValue as SelectValueInput | undefined);
    const rawDefault = options.defaultValue !== undefined ? options.defaultValue : (aliasDefault as SelectValueInput | undefined);
    return {
        mode,
        value: rawValue === undefined ? undefined : normaliseValue(mode, rawValue),
        defaultValue: rawDefault === undefined ? undefined : normaliseValue(mode, rawDefault),
        disabledKeys: new Set([...(options.disabledKeys ?? [])].map((key: SelectKeyInput) => normaliseKey(key))),
        shouldClose: options.shouldCloseOnSelect ?? mode === 'single',
    };
}

/** Labels of the selected keys that have an entry, in value order (unresolved keys contribute nothing). */
export function selectedLabels(entries: readonly Entry[], keys: readonly string[]): string[] {
    const labels: string[] = [];
    for (const key of keys) {
        const entry = entries.find((candidate) => candidate.key === key);
        if (entry) labels.push(entry.label);
    }
    return labels;
}

/** The displayed text of the selected labels: the label (single) or the list-formatted string (multiple). */
export function formatSelected(mode: SelectionMode, locale: string, labels: readonly string[]): string {
    if (labels.length === 0) return '';
    if (mode === 'single') return labels[0] ?? '';
    try {
        return new Intl.ListFormat(locale, { type: 'conjunction', style: 'long' }).format(labels);
    } catch {
        return new Intl.ListFormat('en-US', { type: 'conjunction', style: 'long' }).format(labels);
    }
}

export interface NativeOption {
    readonly value: string;
    readonly text: string;
}

/**
 * The hidden select's options (contract 2.5): a blank option first in single
 * mode, then every entry (only the selected ones above the limit), then one
 * option per selected key that has no entry.
 */
export function nativeOptionPlan(mode: SelectionMode, entries: readonly Entry[], selected: readonly string[]): NativeOption[] {
    const plan: NativeOption[] = [];
    if (mode === 'single') plan.push({ value: '', text: ' ' });
    const chosen = new Set(selected);
    const limited = entries.length > NATIVE_OPTION_LIMIT;
    const known = new Set<string>();
    for (const entry of entries) {
        known.add(entry.key);
        if (limited && !chosen.has(entry.key)) continue;
        plan.push({ value: entry.key, text: entry.label });
    }
    for (const key of selected) if (!known.has(key)) plan.push({ value: key, text: key });
    return plan;
}

/** The enabled neighbour of `current` in `direction`, or the first enabled entry when nothing is selected. */
export function stepTarget(entries: readonly Entry[], current: string | null, direction: 1 | -1): string | null {
    const enabled = entries.filter((entry) => !entry.disabled);
    if (current === null) return enabled[0]?.key ?? null;
    const index = entries.findIndex((entry) => entry.key === current);
    if (index === -1) return enabled[0]?.key ?? null;
    for (let i = index + direction; i >= 0 && i < entries.length; i += direction) {
        const entry = entries[i];
        if (entry && !entry.disabled) return entry.key;
    }
    return null;
}

/** The key that receives focus when the popup opens (contract 7.3). */
export function focusTarget(entries: readonly Entry[], selected: readonly string[], strategy: FocusStrategy): string | null {
    for (const key of selected) {
        const entry = entries.find((candidate) => candidate.key === key);
        if (entry && !entry.disabled) return entry.key;
    }
    const enabled = entries.filter((entry) => !entry.disabled);
    return (strategy === 'last' ? enabled.at(-1) : enabled[0])?.key ?? null;
}
