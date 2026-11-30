/**
 * DOM side of the calendar: part discovery and validation, the cell scan, the
 * single-writer projections and the focus application (contract sections 2.4,
 * 5.1, 5.3 and 7). Nothing here decides what an input means; the machines do.
 * No top-level reference to `window`, `document` or `HTMLElement`.
 */
import { CollectionError, scanCollection } from '../../internal/collection';
import { generateId, type LifetimeControls, optionalPart, owned, setText } from '../../internal/controller';
import { projectExtension, projectTokens, type StateToken } from '../../internal/state';
import type { Model } from './model';
import type { RenderedCell } from './machine';
import type { CalendarCellView, CalendarView } from './types';

const HTML = 'http://www.w3.org/1999/xhtml';
const isTag = (el: Element, name: string): boolean => el.localName === name && el.namespaceURI === HTML;

export interface Parts {
    readonly grids: readonly HTMLTableElement[];
    readonly headers: readonly (HTMLElement | null)[];
    readonly bodies: readonly (HTMLElement | null)[];
    readonly headings: readonly HTMLElement[];
    readonly previous: HTMLButtonElement | null;
    readonly next: HTMLButtonElement | null;
    readonly status: HTMLElement | null;
    readonly error: HTMLElement | null;
    readonly monthPicker: HTMLSelectElement | null;
    readonly yearPicker: HTMLSelectElement | null;
}

function single<T extends HTMLElement>(root: HTMLElement, name: string, tag: string, scope: HTMLElement = root): T | null {
    const found = optionalPart<T>(scope, name);
    if (found && !isTag(found, tag)) throw new TypeError(`The ${name} part must be a native <${tag}> element`);
    return found;
}

/** Every owned part, validated. Throws `Error` or `TypeError` naming the problem (contract 2.4). */
export function discoverParts(root: HTMLElement): Parts {
    const grids = owned<HTMLElement>(root, '[data-ui-part="grid"]');
    if (!grids.length) throw new Error('Expected at least one grid part in the calendar');
    for (const grid of grids) if (!isTag(grid, 'table')) throw new TypeError('The grid part must be a native <table> element');
    const headers = grids.map((grid) => optionalPart(grid, 'grid-header'));
    const bodies = grids.map((grid) => optionalPart(grid, 'grid-body'));
    return {
        grids: grids as HTMLTableElement[],
        headers,
        bodies,
        headings: owned(root, '[data-ui-part="heading"]'),
        previous: single<HTMLButtonElement>(root, 'previous', 'button'),
        next: single<HTMLButtonElement>(root, 'next', 'button'),
        status: optionalPart(root, 'status'),
        error: optionalPart(root, 'error'),
        monthPicker: single<HTMLSelectElement>(root, 'month-picker', 'select'),
        yearPicker: single<HTMLSelectElement>(root, 'year-picker', 'select'),
    };
}

/** Elements that carry controller-owned writes outside the cells; used to release the ones that left. */
export function allParts(parts: Parts): Element[] {
    const list: Element[] = [...parts.grids, ...parts.headings];
    for (const part of [...parts.headers, ...parts.bodies, parts.previous, parts.next, parts.status, parts.error, parts.monthPicker, parts.yearPicker])
        if (part) list.push(part);
    return list;
}

// --- scan ----------------------------------------------------------------------------

/** Read the rendered cells of the owned grids and match them with the descriptor. Throws on a malformed render. */
export function scanGrids(parts: Parts, view: CalendarView): { cells: Map<string, RenderedCell>; foreign: Element[] } {
    const wanted = new Map<string, CalendarCellView>();
    for (const grid of view.grids) for (const week of grid.weeks) for (const cell of week.cells) if (cell) wanted.set(cell.key, cell);
    const cells = new Map<string, RenderedCell>();
    const seen = new Set<string>();
    const foreign: Element[] = [];
    parts.grids.forEach((grid) => {
        for (const item of scanCollection(grid, '[data-ui-part="cell"]')) {
            if (seen.has(item.key)) throw new CollectionError(`calendar has duplicate data-ui-key "${item.key}"`);
            seen.add(item.key);
            const buttons = owned(item.element, '[data-ui-part="date"]');
            if (buttons.length !== 1) throw new Error(`The cell "${item.key}" must contain exactly one date part, found ${buttons.length}`);
            const button = buttons[0] as HTMLElement;
            if (!isTag(button, 'button')) throw new TypeError(`The date part of cell "${item.key}" must be a native <button> element`);
            const known = wanted.get(item.key);
            if (!known) {
                foreign.push(item.element, button);
                continue;
            }
            cells.set(item.key, { td: item.element, button: button as HTMLButtonElement, view: known });
        }
    });
    return { cells, foreign };
}

// --- projection ----------------------------------------------------------------------

const cellViews = new WeakMap<CalendarView, ReadonlyMap<string, CalendarCellView>>();

/** The cells of `view` by key. The rendered nodes keep only their key; state always comes from the latest descriptor. */
export function cellsOf(view: CalendarView): ReadonlyMap<string, CalendarCellView> {
    let found = cellViews.get(view);
    if (!found) {
        const map = new Map<string, CalendarCellView>();
        for (const grid of view.grids) for (const week of grid.weeks) for (const cell of week.cells) if (cell) map.set(cell.key, cell);
        cellViews.set(view, map);
        found = map;
    }
    return found;
}

/** Pick the one tab stop: the focused date's cell, else the first rendered enabled cell. */
export function tabStop(cells: ReadonlyMap<string, RenderedCell>, view: CalendarView): string | null {
    const states = cellsOf(view);
    if (view.focusedCell && cells.has(view.focusedCell) && !states.get(view.focusedCell)?.disabled) return view.focusedCell;
    for (const key of cells.keys()) if (!states.get(key)?.disabled) return key;
    return null;
}

/** Write every cell attribute and token for the acknowledged render (the single writer, CA-01). */
export function projectCells(
    life: LifetimeControls,
    cells: ReadonlyMap<string, RenderedCell>,
    previous: ReadonlyMap<string, RenderedCell>,
    view: CalendarView,
    errorId: string | null,
    parts: Parts,
): void {
    for (const [key, old] of previous) {
        const now = cells.get(key);
        if (now?.td !== old.td) life.restoreAttrs(old.td);
        if (now?.button !== old.button) life.restoreAttrs(old.button);
    }
    const stop = tabStop(cells, view);
    const states = cellsOf(view);
    const overlayOn = view.selection !== undefined;
    for (const [key, { td, button }] of cells) {
        const cell = states.get(key);
        if (!cell) continue;
        const tokens: (StateToken | false)[] = [cell.selected && 'selected', cell.today && 'current', cell.disabled && 'disabled', cell.invalid && 'invalid'];
        projectTokens(life, td, tokens);
        projectExtension(life, td, 'data-ui-outside', cell.outsideMonth || cell.outsideVisibleRange ? 'true' : null);
        projectExtension(life, td, 'data-ui-unavailable', cell.unavailable ? 'true' : null);
        life.attr(td, 'aria-selected', cell.selected ? 'true' : null);
        life.attr(td, 'aria-disabled', cell.disabled || cell.unavailable ? 'true' : null);
        life.attr(td, 'aria-invalid', cell.invalid ? 'true' : null);
        life.attr(button, 'tabindex', key === stop ? '0' : '-1');
        life.attr(button, 'disabled', cell.disabled ? '' : null);
        life.attr(button, 'aria-disabled', cell.unavailable ? 'true' : null);
        life.attr(button, 'aria-label', cell.label);
        life.attr(button, 'aria-current', cell.today ? 'date' : null);
        life.attr(button, 'aria-invalid', cell.invalid ? 'true' : null);
        life.attr(button, 'aria-describedby', cell.invalid && errorId ? errorId : null);
        // Range selection (overlay) projections: written only while an overlay exists or an earlier write must be cleared.
        if (overlayOn || td.hasAttribute('data-ui-range')) projectExtension(life, td, 'data-ui-range', cell.range ?? null);
        if (overlayOn || button.hasAttribute('aria-description')) life.attr(button, 'aria-description', cell.prompt ?? null);
    }
    syncPicker(parts.monthPicker, view.monthPicker.value);
    syncPicker(parts.yearPicker, view.yearPicker.value);
}

function syncPicker(select: HTMLSelectElement | null, value: string): void {
    if (!select) return;
    const has = Array.from(select.options).some((option) => option.value === value);
    if (has && select.value !== value) select.value = value;
}

// --- root-level projection -------------------------------------------------------------

const ownedLabels = new WeakMap<Element, string>();
const headingText = new WeakMap<Element, { before: string; last: string }>();

function hasName(el: HTMLElement): boolean {
    const label = el.getAttribute('aria-label');
    if (label && label !== ownedLabels.get(el)) return true;
    if (el.hasAttribute('aria-labelledby')) return true;
    if (el.localName !== 'select' && (el.textContent ?? '').trim() !== '') return true;
    const labels = (el as HTMLSelectElement).labels;
    return Boolean(labels?.length);
}

/** A default `aria-label` only while the part has no name source (CA-09). */
function defaultName(life: LifetimeControls, el: HTMLElement | null, label: string): void {
    if (!el) return;
    if (hasName(el)) {
        if (ownedLabels.has(el) && el.getAttribute('aria-label') === ownedLabels.get(el)) {
            life.attr(el, 'aria-label', null);
            ownedLabels.delete(el);
        }
        return;
    }
    ownedLabels.set(el, label);
    life.attr(el, 'aria-label', label);
}

export interface RootProjection {
    readonly previousHadFocus: boolean;
    readonly nextHadFocus: boolean;
    readonly previousChanged: boolean;
    readonly nextChanged: boolean;
}

export function projectRoot(
    life: LifetimeControls,
    root: HTMLElement,
    parts: Parts,
    model: Model,
    flags: { disabled: boolean; readOnly: boolean; multiple: boolean; writeRole: boolean },
    ids: { document: Document },
): RootProjection {
    const { view } = model;
    projectTokens(life, root, [flags.disabled && 'disabled', flags.readOnly && 'readonly', model.invalid && 'invalid', model.empty && 'empty']);
    if (flags.writeRole) {
        const current = root.getAttribute('role');
        if (current === null || current === 'application') life.attr(root, 'role', 'application');
    }
    const hostLabel = (root.getAttribute('aria-label') ?? '').trim();
    const hostLabelledBy = (root.getAttribute('aria-labelledby') ?? '').trim();
    parts.grids.forEach((grid, index) => {
        life.attr(grid, 'role', 'grid');
        const description = model.gridDescriptions[index] ?? model.rangeDescription;
        if (hostLabelledBy) {
            if (!grid.id) life.attr(grid, 'id', generateId(ids.document, 'calendar'));
            life.attr(grid, 'aria-labelledby', `${grid.id} ${hostLabelledBy}`);
            life.attr(grid, 'aria-label', description);
        } else {
            life.attr(grid, 'aria-labelledby', null);
            life.attr(grid, 'aria-label', [hostLabel, description].filter(Boolean).join(', '));
        }
        life.attr(grid, 'aria-readonly', flags.readOnly ? 'true' : null);
        life.attr(grid, 'aria-disabled', flags.disabled ? 'true' : null);
        life.attr(grid, 'aria-multiselectable', flags.multiple ? 'true' : null);
        const header = parts.headers[index];
        if (header) life.attr(header, 'aria-hidden', 'true');
    });
    // Headings: one heading with several grids shows the range title; otherwise heading i shows grid i.
    const rangeTitle = parts.headings.length === 1 && view.grids.length > 1;
    parts.headings.forEach((heading, index) => {
        const text = rangeTitle ? view.title : (view.grids[index]?.heading ?? '');
        const record = headingText.get(heading);
        if (!record) headingText.set(heading, { before: heading.textContent ?? '', last: text });
        else record.last = text;
        setText(heading, text);
        life.attr(heading, 'aria-hidden', 'true');
    });
    // Previous and next: native disabled, observed before the write.
    const write = (button: HTMLButtonElement | null, available: boolean): { had: boolean; changed: boolean } => {
        if (!button) return { had: false, changed: false };
        const want = !available || flags.disabled;
        const was = button.hasAttribute('disabled');
        const had = want && !was && button.ownerDocument.activeElement === button;
        life.attr(button, 'disabled', want ? '' : null);
        return { had, changed: was !== want };
    };
    const previous = write(parts.previous, view.previous.available);
    const next = write(parts.next, view.next.available);
    defaultName(life, parts.previous, view.previous.label);
    defaultName(life, parts.next, view.next.label);
    for (const [picker, data] of [
        [parts.monthPicker, view.monthPicker],
        [parts.yearPicker, view.yearPicker],
    ] as const) {
        if (!picker) continue;
        life.attr(picker, 'disabled', flags.disabled ? '' : null);
        defaultName(life, picker, data.label);
    }
    // Error part: shown only while the effective invalid flag is set and it has text.
    if (parts.error) {
        const error = parts.error;
        if (!error.id) life.attr(error, 'id', generateId(ids.document, 'calendar'));
        const show = model.invalid && (error.textContent ?? '').trim() !== '';
        life.attr(error, 'hidden', show ? null : '');
    }
    return { previousHadFocus: previous.had, nextHadFocus: next.had, previousChanged: previous.changed, nextChanged: next.changed };
}

/** Restore heading text at destroy, only when it still equals the last write. */
export function restoreHeadings(parts: Parts): void {
    for (const heading of parts.headings) {
        const record = headingText.get(heading);
        if (record && heading.textContent === record.last) heading.textContent = record.before;
        headingText.delete(heading);
    }
}

// --- focus ---------------------------------------------------------------------------

export function isoDistance(a: string, b: string): number {
    return Math.abs(Date.parse(a) - Date.parse(b));
}

/** The date button focus should go to for `view`'s focused date, or the nearest enabled one. */
export function focusTarget(cells: ReadonlyMap<string, RenderedCell>, view: CalendarView): RenderedCell | null {
    const states = cellsOf(view);
    const preferred = view.focusedCell ? cells.get(view.focusedCell) : undefined;
    if (preferred && !states.get(view.focusedCell as string)?.disabled && preferred.button.isConnected) return preferred;
    let best: RenderedCell | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const [key, entry] of cells) {
        const state = states.get(key);
        if (!state || state.disabled || !entry.button.isConnected) continue;
        const distance = isoDistance(state.date, view.focused);
        if (distance < bestDistance) {
            best = entry;
            bestDistance = distance;
        }
    }
    return best;
}
