/**
 * Public DOM state projection: `data-ui-ready`, `data-ui-activity`,
 * `data-ui-result` and the space-separated `data-ui-state` tokens. These are
 * read-only outputs derived from accepted machine state and native
 * observations. They are never commands and never the source of truth.
 */
import type { LifetimeControls } from './controller';

export const STATE_TOKENS = [
    'disabled',
    'readonly',
    'invalid',
    'empty',
    'stale',
    'open',
    'expanded',
    'selected',
    'checked',
    'mixed',
    'pressed',
    'highlighted',
    'current',
    'dirty',
    'touched',
] as const;
export type StateToken = (typeof STATE_TOKENS)[number];

export type Activity = 'idle' | 'loading' | 'working';
export type Result = 'none' | 'success' | 'error' | 'cancelled';

/**
 * Family extension attributes. These are separate attributes, never additions
 * to the common token list. Each has one documented owner family or service.
 */
export const STATE_EXTENSIONS = {
    /** Actual placement side of a positioned popup, or the edge a sheet rests on (`center` for a centred sheet). Owners: shared positioning, sheet. */
    'data-ui-placement': ['top', 'bottom', 'left', 'right', 'center'],
    /** Resolved swipe direction of a sheet: the sides it may be dragged off. Owner: sheet. */
    'data-ui-swipe-direction': ['top', 'bottom', 'vertical', 'left', 'right', 'horizontal'],
    /** Marks a sheet that has open nested sheets above it (source `data-has-descendants`). Owner: sheet. */
    'data-ui-has-descendants': ['true'],
    /** Presence phase while an exit or entry is in progress. Owner: shared presence. */
    'data-ui-transition': ['entering', 'exiting'],
    /** An item or surface that is the source of an active drag. Owner: shared drag and drop; also a slider-type thumb while it is being dragged (slider family); also a sheet while a swipe holds its pointer. */
    'data-ui-dragging': ['true'],
    /** Current drop position on a target. Owner: shared drag and drop. */
    'data-ui-drop-target': ['on', 'before', 'after', 'root'],
    /** A column or panel being resized. Owner: table. */
    'data-ui-resizing': ['true'],
    /** Position of a date in a selected range. Owner: range-calendar. */
    'data-ui-range': ['start', 'end', 'middle', 'single'],
    /** Orientation of a composite. */
    'data-ui-orientation': ['horizontal', 'vertical'],
    /** Focus-visible modality on a composite whose DOM focus stays elsewhere. Owner: shared modality. */
    'data-ui-focus-visible': ['true'],
    /** An item outside the current calendar month or otherwise unavailable but present. */
    'data-ui-outside': ['true'],
    /** An item or date that cannot be selected but can still be focused. */
    'data-ui-unavailable': ['true'],
    /** A row that is an ancestor of the current page's row, whether it is expanded or collapsed. Owner: navigation-tree (the rows above the current page). */
    'data-ui-current-ancestor': ['true'],
    /** Layout of a collection. Owner: the collection family. */
    'data-ui-layout': ['stack', 'grid'],
    /** The kind of component that opened a popup. Owner: popover (written by the family that opens it). */
    'data-ui-trigger': ['popover', 'menu', 'select', 'combobox', 'dialog', 'date-picker', 'preview', 'tooltip'],
} as const satisfies Record<string, readonly string[]>;
export type StateExtension = keyof typeof STATE_EXTENSIONS;

export function validToken(token: string): token is StateToken {
    return (STATE_TOKENS as readonly string[]).includes(token);
}

/** Serialise tokens in canonical order. Unknown tokens throw. */
export function serialiseTokens(tokens: Iterable<StateToken | false | null | undefined>): string | null {
    const set = new Set<string>();
    for (const token of tokens) {
        if (!token) continue;
        if (!validToken(token)) throw new Error(`Unknown data-ui-state token ${token}`);
        set.add(token);
    }
    const ordered = STATE_TOKENS.filter((token) => set.has(token));
    return ordered.length ? ordered.join(' ') : null;
}

interface TokenRecord {
    /** Host value before any controller contributed. null: absent. */
    readonly original: string | null;
    /** The value last written by the merge. */
    written: string | null;
    readonly contributions: Map<LifetimeControls, Set<StateToken>>;
}
const tokenRecords = new WeakMap<Element, TokenRecord>();

function writeMerged(el: Element, record: TokenRecord): void {
    const union = new Set<StateToken>();
    for (const set of record.contributions.values()) for (const token of set) union.add(token);
    const value = serialiseTokens(union);
    record.written = value;
    if (el.getAttribute('data-ui-state') === value) return;
    if (value === null) el.removeAttribute('data-ui-state');
    else el.setAttribute('data-ui-state', value);
}

/**
 * Project this attachment's token set on `el`. Several attachments composed
 * on one element (for example a select root that is also a popover and a
 * field root) each contribute their own set; the attribute holds the union in
 * canonical order. When the last contributor's lifetime ends, the host's
 * original value is restored if the attribute still holds the merged write.
 */
export function projectTokens(
    life: LifetimeControls,
    el: Element,
    tokens: Iterable<StateToken | false | null | undefined>,
): void {
    if (!life.alive) return;
    const set = new Set<StateToken>();
    for (const token of tokens) {
        if (!token) continue;
        if (!validToken(token)) throw new Error(`Unknown data-ui-state token ${token}`);
        set.add(token);
    }
    let record = tokenRecords.get(el);
    if (!record) {
        record = { original: el.getAttribute('data-ui-state'), written: null, contributions: new Map() };
        tokenRecords.set(el, record);
    }
    const active = record;
    if (!active.contributions.has(life)) {
        life.defer(() => {
            active.contributions.delete(life);
            if (active.contributions.size) {
                if (el.getAttribute('data-ui-state') === active.written) writeMerged(el, active);
                return;
            }
            tokenRecords.delete(el);
            if (el.getAttribute('data-ui-state') !== active.written) return;
            if (active.original === null) el.removeAttribute('data-ui-state');
            else el.setAttribute('data-ui-state', active.original);
        });
    }
    active.contributions.set(life, set);
    writeMerged(el, active);
}

export function projectActivity(life: LifetimeControls, el: Element, activity: Activity, result: Result): void {
    life.attr(el, 'data-ui-activity', activity);
    life.attr(el, 'data-ui-result', result);
}

export function projectExtension<K extends StateExtension>(
    life: LifetimeControls,
    el: Element,
    name: K,
    value: (typeof STATE_EXTENSIONS)[K][number] | null,
): void {
    if (value !== null && !(STATE_EXTENSIONS[name] as readonly string[]).includes(value))
        throw new Error(`Invalid ${name} value ${value}`);
    life.attr(el, name, value);
}
