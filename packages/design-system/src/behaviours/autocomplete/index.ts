/**
 * Autocomplete controller (contract `autocomplete`, revision 1).
 *
 * An autocomplete binds a text input to a collection that stays rendered. The
 * input owns the query; the collection (a ListBox, attached here) owns selection
 * and actions. Filtering writes owned `hidden` attributes on the collection's
 * items and sections, and the ListBox snapshot treats hidden items as not
 * rendered, so the collection's own navigation and successor rules apply.
 *
 * One flat machine owns the query:
 *   Q  idle | composing | destroyed. A typed edit becomes a cancelable request; an
 *      accepted request becomes the accepted query and reconciles the collection
 *      once. Composition is held until its end (AUTOCOMPLETE-003, which the brief
 *      governs over the source; RA 295-323 filters on every change). Escape proposes
 *      an empty query.
 *
 * This module is importable without a DOM: nothing here touches `window`,
 * `document` or `HTMLElement` at the top level, and it registers nothing.
 */
import { generateId, lifetime, owned, part } from '../../internal/controller';
import { emit } from '../../internal/events';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Snapshot, type Step } from '../../internal/machine';
import { textLabel } from '../../internal/navigation';
import { attachListBox, type ListBoxHandle, type ListBoxOptions } from '../listbox';
import type {
    AutocompleteFilter,
    AutocompleteHandle,
    AutocompleteInputReason,
    AutocompleteInputRequest,
    AutocompleteOptions,
} from './types';

export type * from './types';

const ITEM = '[data-ui-part="item"]';
const SECTION = '[data-ui-part="section"]';

/** Input types that insert text at the caret as the user types forward. Source: useAutocomplete onChange, `insertText` path. */
const FORWARD_INPUT_TYPES: ReadonlySet<string> = new Set(['insertText', 'insertCompositionText', 'insertFromComposition']);

export class AutocompleteStructureError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AutocompleteStructureError';
    }
}

// ---------------------------------------------------------------------------
// Structure
// ---------------------------------------------------------------------------

/** True when the root owns exactly one input part and one collection part. */
export function autocompletePartsComplete(root: HTMLElement): boolean {
    return owned(root, '[data-ui-part="input"]').length === 1 && owned(root, '[data-ui-part="collection"]').length === 1;
}

/** Identities of the two structural parts. A replaced part reattaches the controller. */
export function autocompleteStructure(root: HTMLElement): readonly unknown[] {
    return [owned(root, '[data-ui-part="input"]')[0] ?? null, owned(root, '[data-ui-part="collection"]')[0] ?? null];
}

/**
 * A filter that matches when `textValue` contains the query, ignoring case and
 * accents, using the collation of `locale`. The caller chooses the locale, so
 * the policy is explicit. Without a supported locale it uses en-US.
 */
export function containsFilter(locale: string): AutocompleteFilter {
    const options: Intl.CollatorOptions = { usage: 'search', sensitivity: 'base' };
    let collator: Intl.Collator;
    try {
        collator = new Intl.Collator(locale, options);
    } catch {
        collator = new Intl.Collator('en-US', options);
    }
    return (textValue, inputValue) => {
        const query = inputValue.normalize('NFC');
        if (query === '') return true;
        const text = textValue.normalize('NFC');
        for (let start = 0; start + query.length <= text.length; start++) {
            if (collator.compare(text.slice(start, start + query.length), query) === 0) return true;
        }
        return false;
    };
}

// ---------------------------------------------------------------------------
// Machine Q: the query owner
// ---------------------------------------------------------------------------

interface Proposal {
    readonly id: number;
    readonly value: string;
    readonly reason: AutocompleteInputReason;
    readonly inputType: string;
    /** Release the highlight once the change is accepted (Escape). */
    readonly release: boolean;
    readonly originalEvent?: Event;
}

type QState = 'idle' | 'composing' | 'destroyed';

interface QContext {
    /** The accepted query. The input shows it. */
    readonly accepted: string;
    readonly pending: Proposal | null;
    readonly serial: number;
}

type QEvent =
    | { type: 'INPUT'; value: string; inputType: string; composing: boolean; event: Event }
    | { type: 'COMPOSITION_START' }
    | { type: 'COMPOSITION_END'; value: string; event: Event }
    | { type: 'CLEAR'; event: Event }
    | { type: 'REQUESTED'; id: number; cancelled: boolean }
    | { type: 'SET'; value: string }
    | { type: 'REFRESH' }
    | { type: 'DESTROY' };

type QEffect =
    | { type: 'request'; proposal: Proposal }
    | { type: 'reconcile'; query: string; inputType: string; release: boolean }
    | { type: 'revert'; query: string };

type QStep = Step<QState, QContext, QEffect>;
type QSnapshot = Snapshot<QState, QContext>;

/** Propose a new query. An unchanged value is ignored. The proposal is answered later through REQUESTED. */
function propose(s: QSnapshot, value: string, reason: AutocompleteInputReason, inputType: string, release: boolean, originalEvent?: Event): QStep {
    if (value === s.context.accepted) return ignore(s, 'query unchanged');
    const serial = s.context.serial + 1;
    const proposal: Proposal = { id: serial, value, reason, inputType, release, ...(originalEvent ? { originalEvent } : {}) };
    return accept('idle', { ...s.context, serial, pending: proposal }, { type: 'request', proposal });
}

/** The end of a composition is one proposal, whatever order the engine reports its events in. */
function endComposition(s: QSnapshot, value: string, originalEvent: Event): QStep {
    const step = propose(s, value, 'input', 'insertCompositionText', false, originalEvent);
    return step.disposition.kind === 'accepted' ? step : accept('idle', s.context);
}

/** The host's answer to a proposal. A stale answer (for a superseded proposal) is ignored. */
function answer(s: QSnapshot, id: number, cancelled: boolean): QStep {
    const pending = s.context.pending;
    if (!pending || pending.id !== id) return ignore(s, 'stale answer');
    if (cancelled) return accept(s.state, { ...s.context, pending: null }, { type: 'revert', query: s.context.accepted });
    return accept(
        s.state,
        { ...s.context, accepted: pending.value, pending: null },
        { type: 'reconcile', query: pending.value, inputType: pending.inputType, release: pending.release },
    );
}

function setQuery(s: QSnapshot, value: string): QStep {
    if (value === s.context.accepted) return ignore(s, 'query unchanged');
    return accept(
        'idle',
        { ...s.context, accepted: value, pending: null },
        { type: 'reconcile', query: value, inputType: '', release: false },
    );
}

const query = defineMachine<QState, QContext, QEvent, QEffect>({
    id: 'autocomplete-query',
    states: ['idle', 'composing', 'destroyed'],
    on: {
        idle: {
            INPUT: (s, e) => (e.composing ? accept('composing', s.context) : propose(s, e.value, 'input', e.inputType, false, e.event)),
            COMPOSITION_START: (s) => accept('composing', s.context),
            COMPOSITION_END: (s) => ignore(s, 'no composition in progress'),
            CLEAR: (s, e) => propose(s, '', 'escape', '', true, e.event),
            REQUESTED: (s, e) => answer(s, e.id, e.cancelled),
            SET: (s, e) => setQuery(s, e.value),
            REFRESH: (s) => accept('idle', s.context, { type: 'reconcile', query: s.context.accepted, inputType: '', release: false }),
            DESTROY: (s) => accept('destroyed', s.context),
        },
        composing: {
            // Typing during composition changes nothing: the text is not a query yet.
            INPUT: (s, e) => (e.composing ? ignore(s, 'composition in progress') : endComposition(s, e.value, e.event)),
            COMPOSITION_START: (s) => ignore(s, 'composition in progress'),
            COMPOSITION_END: (s, e) => endComposition(s, e.value, e.event),
            CLEAR: (s) => ignore(s, 'composition in progress'),
            REQUESTED: (s, e) => answer(s, e.id, e.cancelled),
            SET: (s) => ignore(s, 'composition in progress'),
            REFRESH: (s) => ignore(s, 'composition in progress'),
            DESTROY: (s) => accept('destroyed', s.context),
        },
        destroyed: {},
    },
});

// ---------------------------------------------------------------------------
// Attachment
// ---------------------------------------------------------------------------

function reportHostError(root: Element, error: unknown): void {
    const view = root.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

/**
 * Attach an autocomplete to `root`, which must contain one `input` part and one
 * `collection` part. The collection is attached as a ListBox with virtual focus
 * owned by the input, unless `disableVirtualFocus` is set.
 */
export function attachAutocomplete(root: HTMLElement, initial: AutocompleteOptions = {}): AutocompleteHandle {
    const input = part<HTMLInputElement>(root, 'input');
    const collection = part<HTMLElement>(root, 'collection');
    if (input.localName !== 'input') throw new AutocompleteStructureError('The input part must be an <input> element');
    const life = lifetime(root, 'autocomplete');
    const controlled = initial.inputValue !== undefined;
    let opts: AutocompleteOptions = { ...initial };
    let destroyed = false;

    // The input's own text is restored on destroy only if the controller wrote it last.
    const originalText = input.value;
    let written: string | null = null;
    function writeInput(value: string): void {
        if (input.value !== value) input.value = value;
        written = value;
    }
    life.defer(() => {
        if (written !== null && input.value === written && originalText !== written) input.value = originalText;
    });

    // Filter pass state. A pass runs only when the accepted query, the item texts or the filter changed.
    let filtered = false;
    let lastSignature = '';
    let lastFilter: AutocompleteFilter | undefined;
    const ownedHidden = new Set<Element>();

    function filterPass(text: string): void {
        const items = owned<HTMLElement>(collection, ITEM);
        const texts = items.map((el) => textLabel(el));
        const signature = JSON.stringify([text, items.map((el) => el.getAttribute('data-ui-key') ?? ''), texts]);
        const fn = opts.filter;
        if (filtered && signature === lastSignature && fn === lastFilter) return;
        filtered = true;
        lastSignature = signature;
        lastFilter = fn;
        items.forEach((el, index) => {
            // A hidden item the host chose is not ours to match or to restore.
            if (el.hasAttribute('hidden') && !ownedHidden.has(el)) return;
            let match = true;
            if (fn) {
                try {
                    match = Boolean(fn(texts[index] ?? '', text, el));
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                    match = true;
                }
            }
            if (match) {
                if (ownedHidden.delete(el)) life.restoreAttrs(el, ['hidden']);
            } else {
                life.attr(el, 'hidden', '');
                ownedHidden.add(el);
            }
        });
        for (const section of owned<HTMLElement>(collection, SECTION)) {
            const sectionItems = owned<HTMLElement>(section, ITEM);
            const anyVisible = sectionItems.some((el) => !el.hasAttribute('hidden'));
            if (sectionItems.length > 0 && !anyVisible) {
                if (!section.hasAttribute('hidden') || ownedHidden.has(section)) {
                    life.attr(section, 'hidden', '');
                    ownedHidden.add(section);
                }
            } else if (ownedHidden.delete(section)) life.restoreAttrs(section, ['hidden']);
        }
    }

    /** Reconcile after an accepted query or a refresh. `inputType` and `release` decide where the highlight goes. */
    function reconcile(text: string, inputType: string, release: boolean): void {
        filterPass(text);
        listbox.refresh();
        if (FORWARD_INPUT_TYPES.has(inputType) && !opts.disableAutoFocusFirst) listbox.highlight('first');
        else if (release || /insert|delete|history/.test(inputType)) listbox.highlight(null);
    }

    function listboxOptionsFor(next: AutocompleteOptions): ListBoxOptions {
        const options: ListBoxOptions = { ...(next.collection ?? {}) };
        delete options.source;
        // The ListBox turns actions on when an onAction callback exists (listbox model: `actions` defaults to that).
        // The forwarder below always exists, so the host's own default is made explicit here: selection stays
        // selection unless the host asked for actions.
        const hostAction = next.collection?.onAction;
        options.actions = next.collection?.actions ?? typeof hostAction === 'function';
        // The ListBox behaviour reports actions to a callback; the element contract is a `ui-action` event on the item.
        options.onAction = (detail) => {
            emit(detail.element, 'ui-action', detail);
            hostAction?.(detail);
        };
        if (next.disableVirtualFocus) delete options.virtualFocus;
        else options.virtualFocus = { owner: input };
        return options;
    }

    // Source inputProps (useAutocomplete.ts 563-575): the input names its collection and asks the browser for no
    // assistance of its own. The collection needs an ID for the relationship; a generated one is removed on destroy.
    if (!collection.id) life.attr(collection, 'id', generateId(root.ownerDocument, 'autocomplete'));
    life.attr(input, 'aria-controls', collection.id);
    life.attr(input, 'aria-autocomplete', 'list');
    life.attr(input, 'autocomplete', 'off');
    life.attr(input, 'autocorrect', 'off');
    life.attr(input, 'spellcheck', 'false');
    life.attr(input, 'enterkeyhint', 'go');

    // The collection is attached before the query owner exists, so the owner's effects can use it.
    let listbox: ListBoxHandle;
    try {
        listbox = attachListBox(collection, listboxOptionsFor(opts));
    } catch (failure: unknown) {
        life.destroy();
        throw failure;
    }
    life.defer(() => listbox.destroy());

    function run(effect: QEffect, self: MachineOwner<QState, QContext, QEvent>): void {
        switch (effect.type) {
            case 'request': {
                const p = effect.proposal;
                const detail: AutocompleteInputRequest = {
                    value: p.value,
                    reason: p.reason,
                    inputType: p.inputType,
                    ...(p.originalEvent ? { originalEvent: p.originalEvent } : {}),
                };
                let cancelled = false;
                try {
                    cancelled = opts.onInputRequest?.(detail) === false;
                } catch (failure: unknown) {
                    reportHostError(root, failure);
                }
                if (self.alive) self.send({ type: 'REQUESTED', id: p.id, cancelled });
                return;
            }
            case 'reconcile':
                writeInput(effect.query);
                reconcile(effect.query, effect.inputType, effect.release);
                return;
            case 'revert':
                writeInput(effect.query);
                return;
        }
    }

    const owner: MachineOwner<QState, QContext, QEvent> = createOwner(
        query,
        { state: 'idle', context: { accepted: controlled ? (initial.inputValue as string) : (initial.restoredInputValue ?? initial.defaultInputValue ?? ''), pending: null, serial: 0 } },
        { owner: 'autocomplete', run },
    );
    life.defer(() => owner.stop());

    life.listen(input, 'input', (event) => {
        const e = event as InputEvent;
        owner.send({ type: 'INPUT', value: input.value, inputType: e.inputType ?? '', composing: e.isComposing === true, event });
    });
    life.listen(input, 'compositionstart', () => {
        owner.send({ type: 'COMPOSITION_START' });
    });
    life.listen(input, 'compositionend', (event) => {
        owner.send({ type: 'COMPOSITION_END', value: input.value, event });
    });
    life.listen(input, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing || e.keyCode === 229 || e.key === 'Process') return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const virtual = !opts.disableVirtualFocus;
        switch (e.key) {
            case 'ArrowDown':
            case 'ArrowUp':
                if (!virtual) return;
                e.preventDefault();
                listbox.highlight(e.key === 'ArrowDown' ? 'next' : 'previous');
                return;
            case 'PageDown':
            case 'PageUp':
                if (!virtual) return;
                e.preventDefault();
                listbox.highlight(e.key === 'PageDown' ? 'pageNext' : 'pagePrevious');
                return;
            case 'Home':
            case 'End':
                // With nothing highlighted, Shift+Home and Shift+End keep their text-selection meaning.
                if (!virtual || (listbox.focusedKey === null && e.shiftKey)) return;
                e.preventDefault();
                listbox.highlight(e.key === 'Home' ? 'first' : 'last');
                return;
            case 'Enter':
                // Enter activates the highlighted item. With nothing highlighted it stays the field's own Enter.
                if (virtual && listbox.focusedKey !== null) {
                    e.preventDefault();
                    listbox.activateHighlighted(e);
                }
                return;
            case 'Escape':
                // Source: a search field clears a non-empty value on Escape (RA useSearchField.ts 80-88). With an
                // empty query Escape is left alone, so an enclosing dialog can still close.
                if (owner.snapshot.context.accepted === '') return;
                e.preventDefault();
                owner.send({ type: 'CLEAR', event: e });
                return;
            default:
        }
    });
    life.listen(input, 'pointerdown', (event) => {
        const e = event as PointerEvent;
        if (e.button !== 0 || e.pointerType === 'touch' || opts.disableVirtualFocus) return;
        if (listbox.focusedKey !== null) listbox.highlight(null);
    });

    owner.send({ type: 'REFRESH' });

    const handle: AutocompleteHandle = {
        update(next) {
            if (destroyed) return;
            if ((next.inputValue !== undefined) !== controlled) {
                throw new AutocompleteStructureError('The autocomplete control mode (inputValue) is fixed for an attachment');
            }
            // Apply the collection first: a refused collection snapshot must leave the query state unchanged.
            listbox.update(listboxOptionsFor(next));
            opts = { ...next };
            if (controlled && next.inputValue !== undefined) owner.send({ type: 'SET', value: next.inputValue });
            owner.send({ type: 'REFRESH' });
        },
        refresh() {
            if (!destroyed) owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            owner.send({ type: 'DESTROY' });
            life.destroy();
        },
        get inputValue() {
            return owner.snapshot.context.accepted;
        },
        get focusedKey() {
            return destroyed ? null : listbox.focusedKey;
        },
    };
    return handle;
}

