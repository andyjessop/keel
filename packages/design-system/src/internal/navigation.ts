/**
 * Keyboard navigation helpers (capabilities K05 and K06): logical directions
 * with RTL, roving tabindex, active descendants, typeahead and the shortcut
 * and composition policy. Pure functions plus small scope-owned helpers; the
 * owning family's machine decides what a key means and when focus moves.
 */
import type { LifetimeControls } from './controller';
import type { Scope } from './scope';

export type Orientation = 'horizontal' | 'vertical';
export type Direction = 'ltr' | 'rtl';
export type Move = 'next' | 'previous' | 'first' | 'last' | 'pageNext' | 'pagePrevious';

/** Resolved writing direction of `el`. */
export function directionOf(el: Element): Direction {
    const view = el.ownerDocument.defaultView;
    return view?.getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr';
}

/**
 * Map a key to a logical move for a one-dimensional composite. Horizontal
 * arrows follow `direction`. With `orientation` omitted both axes move.
 */
export function moveForKey(key: string, orientation: Orientation | 'both', direction: Direction): Move | null {
    const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    if (key === 'Home') return 'first';
    if (key === 'End') return 'last';
    if (key === 'PageDown') return 'pageNext';
    if (key === 'PageUp') return 'pagePrevious';
    if (orientation !== 'horizontal' && key === 'ArrowDown') return 'next';
    if (orientation !== 'horizontal' && key === 'ArrowUp') return 'previous';
    if (orientation !== 'vertical' && key === forward) return 'next';
    if (orientation !== 'vertical' && key === backward) return 'previous';
    return null;
}

/**
 * Index reached from `current` by `move` among `count` items, skipping indices
 * for which `available` is false. Returns -1 when nothing is available.
 * `wrap` continues past the ends; `page` is the page size for page moves.
 */
export function moveIndex(
    count: number,
    current: number,
    move: Move,
    available: (index: number) => boolean,
    { wrap = false, page = 10 }: { wrap?: boolean; page?: number } = {},
): number {
    if (count <= 0) return -1;
    const scan = (start: number, step: 1 | -1, limit: number): number => {
        for (let i = start, n = 0; n < limit; n++) {
            if (i < 0 || i >= count) {
                if (!wrap) return -1;
                i = (i + count) % count;
            }
            if (available(i)) return i;
            i += step;
        }
        return -1;
    };
    switch (move) {
        case 'first':
            return scan(0, 1, count);
        case 'last':
            return scan(count - 1, -1, count);
        case 'next':
            return current < 0 ? scan(0, 1, count) : scan(current + 1, 1, count);
        case 'previous':
            return current < 0 ? scan(count - 1, -1, count) : scan(current - 1, -1, count);
        case 'pageNext': {
            const target = Math.min(count - 1, Math.max(0, current) + page);
            const found = scan(target, -1, target + 1);
            return found > current ? found : scan(Math.max(0, current), 1, count);
        }
        case 'pagePrevious': {
            const target = Math.max(0, current - page);
            const found = scan(target, 1, count - target);
            return found !== -1 && found < current ? found : scan(Math.max(0, current), -1, current + 1);
        }
        default:
            return -1;
    }
}

/** Roving tabindex: exactly `active` (if any) is in the sequential tab order. */
export function projectRoving(life: LifetimeControls, items: readonly HTMLElement[], active: HTMLElement | null): void {
    for (const item of items) life.attr(item, 'tabindex', item === active ? '0' : '-1');
}

/**
 * Point `owner` (the element holding DOM focus) at `item` with
 * aria-activedescendant. `item` must be connected and carry an ID; a missing
 * or removed item clears the reference rather than pointing at nothing.
 */
export function projectActiveDescendant(life: LifetimeControls, owner: HTMLElement, item: HTMLElement | null): void {
    const valid = item?.isConnected && item.id ? item.id : null;
    life.attr(owner, 'aria-activedescendant', valid);
}

/** An unmodified single printable character, outside composition. */
export function isTypeaheadKey(event: KeyboardEvent): boolean {
    return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing;
}

/** True for keys that must keep their native text-editing meaning in an input. */
export function isEditingShortcut(event: KeyboardEvent): boolean {
    if (event.isComposing || event.key === 'Process' || event.keyCode === 229) return true;
    if ((event.ctrlKey || event.metaKey) && ['a', 'c', 'v', 'x', 'z', 'y'].includes(event.key.toLowerCase())) return true;
    return false;
}

export interface Typeahead {
    /**
     * Add `char` to the buffer and return the index of the first available item,
     * searching forward from `from` (inclusive of the following item), whose
     * label starts with the buffer, case-insensitively. A repeated single
     * character cycles through matches. Returns -1 when none match.
     */
    search: (char: string, labels: readonly string[], from: number, available: (index: number) => boolean) => number;
    /** True while a search buffer is active, so Space extends the search. */
    readonly active: boolean;
    reset: () => void;
}

/** Typeahead whose reset timer is owned by `scope`. Default timeout 1000 ms. */
export function createTypeahead(scope: Scope, timeout = 1000): Typeahead {
    let buffer = '';
    let cancel: () => void = () => undefined;
    const reset = (): void => {
        cancel();
        cancel = () => undefined;
        buffer = '';
    };
    return {
        search(char, labels, from, available) {
            cancel();
            const repeated = buffer.length > 0 && [...buffer].every((c) => c === char.toLowerCase());
            buffer += char.toLowerCase();
            cancel = scope.timeout(reset, timeout);
            const count = labels.length;
            const needle = repeated ? char.toLowerCase() : buffer;
            const start = repeated || buffer.length === 1 ? from + 1 : from;
            for (let n = 0; n < count; n++) {
                const i = (((start + n) % count) + count) % count;
                if (available(i) && (labels[i] ?? '').trim().toLowerCase().startsWith(needle)) return i;
            }
            return -1;
        },
        get active() {
            return buffer.length > 0;
        },
        reset,
    };
}

/** Normalised visible label for typeahead and announcements. */
export function textLabel(el: Element): string {
    return (el.getAttribute('data-ui-text') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
}
