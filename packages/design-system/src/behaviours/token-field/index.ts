/**
 * TokenField: a contenteditable editor whose content is a `TokenFieldValue`
 * (ordered text and atomic token segments plus a selected range). It ports
 * React Aria's `useTokenField.ts` and `TokenFieldValue.ts` at commit aadf9e27.
 *
 * Structure: the host supplies one empty `[data-ui-part="input"]` element (the
 * editing surface). The controller renders the document into it as one child
 * node per segment: a text node for text, or a wrapper `span` for a token that
 * holds zero-width spaces around a `[data-ui-part="token"]` element. Because the
 * children map one to one onto the segments, a DOM position converts to a model
 * position by its child index, and back again.
 *
 * Every edit goes through one flat machine (`editorMachine`) that owns the
 * document: idle, editing (a host request is pending) and composing (an IME
 * composition is open). The browser's own edit is always cancelled in
 * `beforeinput`; the new document is rendered from the model afterwards.
 *
 * This module has no top-level reference to `window`, `document` or
 * `HTMLElement`, and imports no element.
 */
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { lifetime, optionalPart, part, setValue, type Controller, type Request } from '../../internal/controller';
import { observeFormReset, projectFieldRelations } from '../../internal/field';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Snapshot, type Step } from '../../internal/machine';
import { localeOf } from '../../internal/locale';
import { projectTokens } from '../../internal/state';
import { SelectedRange, TokenFieldValue, type Position, type TokenFieldSegment, Direction, sameSegments } from './model';

export { SelectedRange, TokenFieldValue, Direction, sameSegments } from './model';
export type { Position, TextSegment, TokenFieldSegment, TokenSegment } from './model';

/** Why the document changed. Every commit and every request carries one. */
export type TokenValueReason =
    | 'insert'
    | 'paste'
    | 'drop'
    | 'newline'
    | 'delete'
    | 'cut'
    | 'undo'
    | 'redo'
    | 'composition'
    | 'reset';

export interface TokenFieldSubmitRequest<T = unknown> {
    value: TokenFieldValue<T>;
    originalEvent: Event;
}

export interface TokenFieldOptions<T = unknown> {
    /** Controlled document. Its presence fixes the control mode for this attachment. */
    value?: TokenFieldValue<T> | readonly TokenFieldSegment<T>[];
    /** Initial document when uncontrolled. Ignored after attachment unless the element preserves it. */
    defaultValue?: TokenFieldValue<T> | readonly TokenFieldSegment<T>[];
    /** Whether Shift+Enter (and an unhandled Enter) may insert a newline. */
    allowsNewlines?: boolean;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    /** The accessibility role of the editing surface. */
    role?: 'textbox' | 'searchbox' | 'combobox';
    /** The form field name. The document is submitted through a controller-owned hidden input. */
    name?: string;
    /** Cancelable request to change the document. Returning false refuses it. */
    onValueRequest?: (request: Request<TokenFieldValue<T>, TokenValueReason>) => boolean | void;
    /** Notice that the document really changed after acceptance. */
    onValueChange?: (change: { value: TokenFieldValue<T>; reason: TokenValueReason }) => void;
    /** Cancelable notice that Enter asked to submit. Returning false means the host consumed the key. */
    onSubmitRequest?: (request: TokenFieldSubmitRequest<T>) => boolean | void;
}

export interface TokenFieldHandle<T = unknown> extends Controller<TokenFieldOptions<T>> {
    /** The displayed document, including its selected range. */
    readonly value: TokenFieldValue<T>;
    /** Focus the editing surface. */
    focus: (options?: FocusOptions) => void;
}

/** The clipboard format for typed segments. This is React Aria's identifier, kept so copied tokens paste between the two libraries. */
const CLIPBOARD_MIME_TYPE = 'application/vnd.react-aria.tokens+json';
const ZERO_WIDTH_SPACE = '​';
const FORM_FORMAT_VERSION = 1;

type EditorState = 'idle' | 'editing' | 'composing';

interface Pending<T> {
    readonly generation: number;
    /** The document before the edit. A refusal restores it. */
    readonly from: TokenFieldValue<T>;
    /** The proposed document. */
    readonly doc: TokenFieldValue<T>;
    readonly reason: TokenValueReason;
    readonly originalEvent?: Event;
}

interface Composition<T> {
    /** The accepted document before the composition began. */
    readonly base: TokenFieldValue<T>;
    /** The range the composition replaces, in `base` coordinates. */
    readonly range: SelectedRange;
}

interface EditorContext<T> {
    /** The document last shown or being edited. */
    readonly doc: TokenFieldValue<T>;
    readonly generation: number;
    readonly pending: Pending<T> | null;
    readonly composition: Composition<T> | null;
}

type EditorEvent<T> =
    | { type: 'EDIT'; apply: (doc: TokenFieldValue<T>) => TokenFieldValue<T>; reason: TokenValueReason; originalEvent?: Event }
    | { type: 'SELECT'; range: SelectedRange }
    | { type: 'COMPOSITION_START'; range: SelectedRange }
    | { type: 'COMPOSITION_UPDATE'; apply: (doc: TokenFieldValue<T>) => TokenFieldValue<T> }
    | { type: 'COMPOSITION_END'; originalEvent?: Event }
    | { type: 'DECIDE'; generation: number; accepted: boolean }
    | { type: 'HOST_VALUE'; value: TokenFieldValue<T> };

type EditorEffect<T> =
    | { type: 'request'; pending: Pending<T> }
    | { type: 'changed'; pending: Pending<T> }
    | { type: 'sync' }
    | { type: 'announce'; range: SelectedRange };

/** Accept a document change only through the host's request. Refusal restores the prior document. */
function editTo<T>(
    s: Snapshot<EditorState, EditorContext<T>>,
    candidate: TokenFieldValue<T>,
    reason: TokenValueReason,
    originalEvent?: Event,
): Step<EditorState, EditorContext<T>, EditorEffect<T>> {
    const doc = s.context.doc;
    if (sameSegments(candidate, doc)) {
        // Selection-only: no request, no history change beyond the selection itself.
        doc.endCoalescing();
        return accept<EditorState, EditorContext<T>, EditorEffect<T>>('idle', { ...s.context, doc: candidate }, { type: 'announce', range: candidate.selectedRange });
    }
    const generation = s.context.generation + 1;
    const pending: Pending<T> = { generation, from: doc, doc: candidate, reason, originalEvent };
    return accept<EditorState, EditorContext<T>, EditorEffect<T>>('editing', { ...s.context, generation, pending }, { type: 'request', pending });
}

function editorMachine<T>() {
    return defineMachine<EditorState, EditorContext<T>, EditorEvent<T>, EditorEffect<T>>({
    id: 'token-field-editor',
    states: ['idle', 'editing', 'composing'],
    on: {
        idle: {
            EDIT: (s, e) => {
                const candidate = e.apply(s.context.doc);
                if (candidate === s.context.doc) return ignore(s, 'the edit changes nothing');
                return editTo(s, candidate, e.reason, e.originalEvent);
            },
            COMPOSITION_START: (s, e) =>
                accept('composing', {
                    ...s.context,
                    composition: { base: s.context.doc, range: e.range },
                    doc: s.context.doc.withSelectedRange(e.range),
                }),
            SELECT: (s, e) => {
                if (e.range.isEqual(s.context.doc.selectedRange)) return ignore(s, 'selection unchanged');
                s.context.doc.endCoalescing();
                return accept('idle', { ...s.context, doc: s.context.doc.withSelectedRange(e.range) }, { type: 'announce', range: e.range });
            },
            HOST_VALUE: (s, e) => accept('idle', { ...s.context, doc: e.value, pending: null, composition: null }, { type: 'sync' }),
        },
        editing: {
            DECIDE: (s, e) => {
                const pending = s.context.pending;
                if (!pending || pending.generation !== e.generation) return ignore(s, 'stale decision');
                if (e.accepted) {
                    return accept('idle', { ...s.context, doc: pending.doc, pending: null }, { type: 'changed', pending });
                }
                return accept('idle', { ...s.context, doc: pending.from, pending: null }, { type: 'sync' });
            },
            HOST_VALUE: (s, e) => accept('idle', { ...s.context, doc: e.value, pending: null, composition: null }, { type: 'sync' }),
        },
        composing: {
            COMPOSITION_UPDATE: (s, e) => accept('composing', { ...s.context, doc: e.apply(s.context.doc) }),
            COMPOSITION_END: (s) => {
                const composition = s.context.composition;
                if (!composition) return accept('idle', { ...s.context, composition: null }, { type: 'sync' });
                const provisional = s.context.doc;
                const { start, end } = composition.range;
                // The composed text is whatever sits between the pinned start and the caret in the provisional document.
                const composed = provisional.slice(start, provisional.caretPosition);
                const candidate = composition.base.replaceRangeWithSegments(start, end, composed.segments, false);
                if (sameSegments(candidate, composition.base)) {
                    return accept('idle', { ...s.context, doc: candidate.withSelectedRange(candidate.selectedRange), composition: null }, { type: 'sync' });
                }
                const generation = s.context.generation + 1;
                const pending: Pending<T> = { generation, from: composition.base, doc: candidate, reason: 'composition' };
                return accept('editing', { ...s.context, generation, pending, composition: null, doc: candidate }, { type: 'request', pending });
            },
            HOST_VALUE: (s, e) => accept('idle', { ...s.context, doc: e.value, pending: null, composition: null }, { type: 'sync' }),
        },
    },
    });
}

function isMacPlatform(view: { navigator: { userAgent: string } }): boolean {
    return /Mac|iPhone|iPad|iPod/.test(view.navigator.userAgent);
}

/** A key chord in a fixed modifier order: Control, Alt, Meta, Shift, then the key. */
function chordOf(event: KeyboardEvent): string {
    const parts: string[] = [];
    if (event.ctrlKey) parts.push('Control');
    if (event.altKey) parts.push('Alt');
    if (event.metaKey) parts.push('Meta');
    if (event.shiftKey) parts.push('Shift');
    parts.push(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    return parts.join('+');
}

/** Whether `inputType` is a composition insertion, which browsers fire outside the composition event order. */
function isCompositionInput(inputType: string): boolean {
    return inputType === 'insertCompositionText' || inputType === 'insertFromComposition' || inputType === 'deleteCompositionText';
}

function samePosition(a: Position, b: Position): boolean {
    return a.index === b.index && a.offset === b.offset;
}

/** Copy the segments, merging adjacent text and dropping empty text. The result is a document the model can use. */
function toDocument<T>(source: TokenFieldValue<T> | readonly TokenFieldSegment<T>[] | undefined): TokenFieldValue<T> {
    if (source instanceof TokenFieldValue) return source as TokenFieldValue<T>;
    const segments: TokenFieldSegment<T>[] = [];
    for (const segment of source ?? []) {
        if (segment.type === 'text' && segment.text.length === 0) continue;
        const last = segments[segments.length - 1];
        if (segment.type === 'text' && last && last.type === 'text') {
            segments[segments.length - 1] = { type: 'text', text: last.text + segment.text };
        } else {
            segments.push({ ...segment });
        }
    }
    return new TokenFieldValue<T>(segments);
}

/** The form payload: segment kinds and text. Typed token values are not part of the form, and hosts read them from `value`. */
export function serialiseForForm<T>(doc: TokenFieldValue<T>): string {
    return JSON.stringify({
        version: FORM_FORMAT_VERSION,
        segments: doc.segments.map((segment) => ({ type: segment.type, text: segment.text })),
    });
}

/** Parse clipboard or drag data. Malformed data is ignored, never inserted. */
function parseSegments<T>(json: string): TokenFieldSegment<T>[] | null {
    try {
        const data: unknown = JSON.parse(json);
        if (Array.isArray(data) && data.length > 0 && data.every(isValidSegment)) return data as TokenFieldSegment<T>[];
    } catch {
        // Ignore invalid clipboard data.
    }
    return null;
}

function isValidSegment(segment: unknown): segment is TokenFieldSegment {
    if (typeof segment !== 'object' || segment === null) return false;
    const candidate = segment as { type?: unknown; text?: unknown };
    return (candidate.type === 'text' || candidate.type === 'token') && typeof candidate.text === 'string';
}

export function attachTokenField<T = unknown>(root: HTMLElement, initial: TokenFieldOptions<T> = {}): TokenFieldHandle<T> {
    const life = lifetime(root, 'token-field');
    let input: HTMLElement;
    let label: HTMLElement | null;
    let description: HTMLElement | null;
    let status: HTMLElement | null;
    try {
        input = part<HTMLElement>(root, 'input');
        label = optionalPart(root, 'label');
        description = optionalPart(root, 'description');
        status = optionalPart(root, 'status');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const doc = root.ownerDocument;
    const originalNodes = [...input.childNodes];
    life.defer(() => {
        input.replaceChildren(...originalNodes);
    });

    let options: TokenFieldOptions<T> = initial;
    const controlled = initial.value !== undefined;
    const defaultDocument = toDocument(initial.defaultValue);
    const initialDocument = controlled ? toDocument(initial.value) : defaultDocument;
    // The document the host last supplied. A controlled field shows only this, plus edits the host has passed back.
    let hostDocument: TokenFieldValue<T> = initialDocument;
    let hidden: HTMLInputElement | null = null;

    const locale = localeOf(root);
    const graphemeSegmenter = new Intl.Segmenter(locale, { granularity: 'grapheme' });
    const wordSegmenter = new Intl.Segmenter(locale, { granularity: 'word' });
    const mac = isMacPlatform(doc.defaultView ?? globalThis);
    const announcer: Announcer | undefined = status ? createAnnouncer(life, status, 'assertive') : undefined;

    // Transfer state read by the browser's paste, drop and insert events.
    let transferred: TokenFieldSegment<T>[] | null = null;
    // Plain text read from the paste event itself. Some engines do not pass a dataTransfer to beforeinput.
    let pastedText: string | null = null;
    let dropPosition: Position | null = null;

    let rendered: TokenFieldValue<T> | null = null;
    let owner!: MachineOwner<EditorState, EditorContext<T>, EditorEvent<T>>;

    const isEditable = (): boolean => !options.isDisabled && !options.isReadOnly;

    // --- DOM <-> model positions -------------------------------------------------------------------------

    function indexOfNode(node: Node): number {
        let index = 0;
        for (let n = node.previousSibling; n; n = n.previousSibling) index++;
        return index;
    }

    /** Move a position onto its canonical form: end of the text before a token, or start of the segment after one. */
    function canonical(position: Position): Position {
        const { index, offset } = position;
        if (offset === 0 && index > 0) {
            const previous = input.childNodes[index - 1];
            const child = input.childNodes[index];
            if (previous?.nodeType === Node.TEXT_NODE && (!child || child.nodeType === Node.ELEMENT_NODE)) {
                return { index: index - 1, offset: previous.textContent?.length ?? 0 };
            }
        }
        return position;
    }

    /** The model position of a DOM point. `isRangeEnd` is true for the end of a non-collapsed range. */
    function modelPosition(node: Node, offset: number, isRangeEnd = false): Position {
        if (node === input) return canonical({ index: offset, offset: 0 });
        let top: Node = node;
        while (top.parentNode && top.parentNode !== input) top = top.parentNode;
        if (top.parentNode !== input) return { index: 0, offset: 0 };
        const index = indexOfNode(top);
        if (top.nodeType === Node.TEXT_NODE) return { index, offset: node === top ? offset : 0 };
        if (top.nodeType !== Node.ELEMENT_NODE) return { index, offset: 0 };
        // A token wrapper: [zero-width space, token, zero-width space].
        const wrapper = top;
        const tokenElement = wrapper.childNodes[1];
        let atEnd: boolean;
        if (node === wrapper) atEnd = offset > 1;
        else if (node === tokenElement || tokenElement?.contains(node)) atEnd = isRangeEnd || offset > 0;
        else atEnd = node === wrapper.childNodes[2];
        return atEnd ? canonical({ index: index + 1, offset: 0 }) : canonical({ index, offset: 0 });
    }

    /** The DOM point for a model position. Tokens are entered from outside, never inside. */
    function domPosition(position: Position): [Node, number] {
        const index = Math.max(0, Math.min(input.childNodes.length, position.index));
        const child = input.childNodes[index];
        if (!child) return [input, index];
        if (child.nodeType === Node.ELEMENT_NODE) return position.offset > 0 ? [input, index + 1] : [input, index];
        const length = child.textContent?.length ?? 0;
        return [child, Math.max(0, Math.min(length, position.offset))];
    }

    function domRangeToModel(range: Range | StaticRange): SelectedRange {
        const anchor = modelPosition(range.startContainer, range.startOffset, false);
        const current = modelPosition(range.endContainer, range.endOffset, !range.collapsed);
        return new SelectedRange(anchor, current);
    }

    /** The current DOM selection as a model range, or null when it is outside the editing surface. */
    function readSelection(): SelectedRange | null {
        const selection = doc.getSelection();
        if (!selection || selection.rangeCount === 0 || !selection.anchorNode || !selection.focusNode) return null;
        if (!input.contains(selection.anchorNode) || !input.contains(selection.focusNode)) return null;
        const anchor = modelPosition(selection.anchorNode, selection.anchorOffset, false);
        const current = modelPosition(selection.focusNode, selection.focusOffset, !selection.isCollapsed);
        return new SelectedRange(anchor, current);
    }

    /**
     * Put the DOM selection where the model says, but only when the field has focus and the
     * positions differ. The resulting selectionchange maps back to the same model range, so
     * the editor ignores it (SELECT with an equal range is a no-op).
     */
    function syncSelection(range: SelectedRange): void {
        if (doc.activeElement !== input) return;
        const selection = doc.getSelection();
        if (!selection) return;
        const [anchorNode, anchorOffset] = domPosition(range.anchor);
        const [focusNode, focusOffset] = domPosition(range.current);
        if (
            selection.anchorNode === anchorNode &&
            selection.anchorOffset === anchorOffset &&
            selection.focusNode === focusNode &&
            selection.focusOffset === focusOffset
        ) {
            return;
        }
        selection.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
    }

    // --- rendering ---------------------------------------------------------------------------------------

    function tokenNode(segment: TokenFieldSegment<T> & { type: 'token' }, selected: boolean): Node {
        const wrapper = doc.createElement('span');
        const token = doc.createElement('span');
        token.setAttribute('data-ui-part', 'token');
        token.setAttribute('data-ui-generated', 'token');
        token.setAttribute('contenteditable', 'false');
        // Functional only: a token selects as one unit in every engine (source useToken.ts 53-62).
        token.style.setProperty('user-select', 'all');
        token.style.setProperty('-webkit-user-select', 'all');
        if (selected) token.setAttribute('data-ui-state', 'selected');
        token.textContent = segment.text;
        wrapper.append(doc.createTextNode(ZERO_WIDTH_SPACE), token, doc.createTextNode(ZERO_WIDTH_SPACE));
        return wrapper;
    }

    function selectedTokenIndexes(value: TokenFieldValue<T>): Set<number> {
        const selected = new Set<number>();
        const range = value.selectedRange;
        if (range.isCollapsed) return selected;
        const { start, end } = range;
        value.segments.forEach((segment, index) => {
            if (segment.type !== 'token') return;
            const fromStart = start.index < index || (start.index === index && start.offset === 0);
            const toEnd = end.index > index || (end.index === index && end.offset > 0);
            if (fromStart && toEnd) selected.add(index);
        });
        return selected;
    }

    function renderDocument(next: TokenFieldValue<T>): void {
        const selected = selectedTokenIndexes(next);
        const nodes: Node[] = next.segments.map((segment, index) =>
            segment.type === 'text' ? doc.createTextNode(segment.text) : tokenNode(segment, selected.has(index)),
        );
        if (next.segments.at(-1)?.text.endsWith('\n')) nodes.push(doc.createElement('br'));
        input.replaceChildren(...nodes);
        rendered = next;
    }

    function projectState(next: TokenFieldValue<T>): void {
        const tokens: Array<'disabled' | 'readonly' | 'empty'> = [];
        if (options.isDisabled) tokens.push('disabled');
        if (options.isReadOnly) tokens.push('readonly');
        if (next.segments.length === 0) tokens.push('empty');
        projectTokens(life, root, tokens);
        if (hidden) setValue(hidden, serialiseForForm(next));
    }

    function applyAttributes(): void {
        const editable = isEditable();
        life.attr(input, 'contenteditable', editable ? 'true' : 'false');
        life.attr(input, 'role', options.role ?? 'textbox');
        life.attr(input, 'aria-multiline', options.allowsNewlines ? 'true' : 'false');
        life.attr(input, 'aria-readonly', options.isReadOnly ? 'true' : 'false');
        life.attr(input, 'aria-disabled', options.isDisabled ? 'true' : 'false');
        life.style(input, 'white-space', 'pre-wrap');
        projectFieldRelations(life, input, { label, description });
    }

    // --- the form participant -------------------------------------------------------------------------

    function ensureHidden(): void {
        if (!options.name) {
            if (hidden) {
                hidden.remove();
                hidden = null;
            }
            return;
        }
        if (!hidden) {
            hidden = doc.createElement('input');
            hidden.type = 'hidden';
            hidden.setAttribute('data-ui-generated', 'token-field');
            root.append(hidden);
            life.defer(() => hidden?.remove());
        }
        hidden.name = options.name;
    }

    // --- the editor owner -----------------------------------------------------------------------------

    owner = createOwner<EditorState, EditorContext<T>, EditorEvent<T>, EditorEffect<T>>(
        editorMachine<T>(),
        {
            state: 'idle',
            context: { doc: initialDocument, generation: 0, pending: null, composition: null },
        },
        {
            owner: 'token-field',
            commit: (next) => {
                const current = next.context.doc;
                if (next.state === 'composing') return;
                if (!rendered || !sameSegments(rendered, current)) renderDocument(current);
                projectState(current);
                if (next.state === 'idle') syncSelection(current.selectedRange);
            },
            run: (effect) => {
                if (effect.type === 'request') {
                    const pending = effect.pending;
                    const accepted = options.onValueRequest?.({
                        value: pending.doc,
                        reason: pending.reason,
                        originalEvent: pending.originalEvent,
                    });
                    owner.send({ type: 'DECIDE', generation: pending.generation, accepted: accepted !== false });
                    return;
                }
                if (effect.type === 'changed') {
                    const { pending } = effect;
                    if (!sameSegments(pending.from, pending.doc)) {
                        options.onValueChange?.({ value: pending.doc, reason: pending.reason });
                    }
                    // A controlled field shows the host's value: an accepted edit stays only if the host passed it back.
                    if (controlled && hostDocument !== pending.doc) owner.send({ type: 'HOST_VALUE', value: hostDocument });
                    return;
                }
                if (effect.type === 'sync') {
                    renderDocument(owner.snapshot.context.doc);
                    projectState(owner.snapshot.context.doc);
                    syncSelection(owner.snapshot.context.doc.selectedRange);
                    return;
                }
                if (effect.type === 'announce') {
                    announceAt(effect.range);
                }
            },
        },
    );
    life.defer(() => owner.stop());

    // --- announcements (source useTokenField.ts 980-1001) ---------------------------------------------

    function announceAt(range: SelectedRange): void {
        if (!announcer) return;
        const current = owner.snapshot.context.doc;
        if (range.isCollapsed) {
            let segment = current.segments[range.current.index];
            if (segment && segment.type !== 'token') {
                if (range.current.offset === 0) segment = current.segments[range.current.index - 1];
                else if (range.current.offset === segment.text.length) segment = current.segments[range.current.index + 1];
            }
            if (segment?.type === 'token') announcer.announce(segment.text);
            return;
        }
        const selected = current.slice(range.start, range.end).segments;
        if (selected.length === 1 && selected[0].type === 'token') announcer.announce(selected[0].text);
    }

    // --- editing -------------------------------------------------------------------------------------------

    function targetsOf(event: InputEvent): SelectedRange | null {
        const ranges = typeof event.getTargetRanges === 'function' ? event.getTargetRanges() : [];
        const range: Range | StaticRange | undefined = ranges[0];
        if (range) return domRangeToModel(range);
        return readSelection();
    }

    function sendEdit(apply: (value: TokenFieldValue<T>) => TokenFieldValue<T>, reason: TokenValueReason, originalEvent?: Event): void {
        owner.send({ type: 'EDIT', apply, reason, originalEvent });
    }

    function onBeforeInput(event: InputEvent): void {
        if (owner.snapshot.state === 'composing' && !event.isComposing) owner.send({ type: 'COMPOSITION_END' });
        if (event.isComposing || (owner.snapshot.state === 'composing' && isCompositionInput(event.inputType))) {
            // Composition input is not cancelable. Track it in the provisional document and commit at composition end.
            const range = targetsOf(event);
            if (!range) return;
            if (owner.snapshot.state !== 'composing') owner.send({ type: 'COMPOSITION_START', range });
            const data = event.data ?? '';
            owner.send({ type: 'COMPOSITION_UPDATE', apply: (current) => current.replaceRange(range.start, range.end, data, true) });
            return;
        }
        event.preventDefault();
        if (!isEditable()) return;
        // A caret the user just moved reaches the model through selectionchange, which the browser may
        // dispatch after this keystroke. Reconcile first, so the edit ends the previous coalescing run.
        const live = readSelection();
        if (live && !live.isEqual(owner.snapshot.context.doc.selectedRange)) owner.send({ type: 'SELECT', range: live });
        const range = targetsOf(event);
        if (!range) return;
        const start = range.start;
        const end = range.end;
        const multiline = !!options.allowsNewlines;
        const shouldCoalesce = event.inputType === 'insertText' || event.inputType === 'insertCompositionText';

        switch (event.inputType) {
            case 'insertText':
            case 'insertReplacementText':
            case 'insertFromPaste':
            case 'insertFromYank':
            case 'insertFromDrop': {
                let data: TokenFieldSegment<T>[] = [{ type: 'text', text: event.data ?? '' }];
                if (transferred) {
                    data = transferred;
                    transferred = null;
                } else if (event.dataTransfer) {
                    const parsed = event.dataTransfer.types.includes(CLIPBOARD_MIME_TYPE)
                        ? parseSegments<T>(event.dataTransfer.getData(CLIPBOARD_MIME_TYPE))
                        : null;
                    if (parsed) data = parsed;
                    else if (event.dataTransfer.types.includes('text/plain')) data = [{ type: 'text', text: event.dataTransfer.getData('text/plain') }];
                } else if (pastedText !== null) {
                    data = [{ type: 'text', text: pastedText }];
                }
                pastedText = null;
                let insertAt = { start, end };
                if (event.inputType === 'insertFromDrop' && dropPosition) {
                    insertAt = { start: dropPosition, end: dropPosition };
                    dropPosition = null;
                }
                if (!multiline) data = data.map((segment) => ({ ...segment, text: segment.text.replace(/[\r\n]+/g, ' ') }));
                const reason: TokenValueReason = event.inputType === 'insertFromDrop' ? 'drop' : event.inputType === 'insertFromPaste' ? 'paste' : 'insert';
                sendEdit(
                    (current) => current.replaceRangeWithSegments(insertAt.start, insertAt.end, data, shouldCoalesce),
                    reason,
                    event,
                );
                return;
            }
            case 'insertParagraph': {
                // Enter submits when the host handles submission (source useTokenField.ts 261-267).
                if (options.onSubmitRequest) {
                    options.onSubmitRequest({ value: owner.snapshot.context.doc, originalEvent: event });
                    return;
                }
                if (multiline) sendEdit((current) => current.replaceRange(start, end, '\n'), 'newline', event);
                return;
            }
            case 'insertLineBreak': {
                if (multiline) sendEdit((current) => current.replaceRange(start, end, '\n'), 'newline', event);
                return;
            }
            case 'deleteContentBackward':
            case 'deleteContentForward':
            case 'deleteWordBackward':
            case 'deleteWordForward':
            case 'deleteHardLineForward':
            case 'deleteHardLineBackward':
            case 'deleteSoftLineForward':
            case 'deleteSoftLineBackward':
            case 'deleteContent':
            case 'deleteByCut':
            case 'deleteCompositionText': {
                // Browsers may report a target range narrower than the grapheme or word they delete (a
                // combining mark alone, for example). A selection is deleted as a whole; a caret is
                // deleted by the model's own grapheme, word or token boundary from the caret.
                const selection = readSelection() ?? range;
                if (!selection.isCollapsed) {
                    sendEdit((current) => current.replaceRange(selection.start, selection.end, ''), 'delete', event);
                    return;
                }
                const apply = deletion(event.inputType, selection.current);
                if (apply) sendEdit(apply, 'delete', event);
                return;
            }
            case 'deleteByDrag': {
                sendEdit((current) => {
                    const endOffset = start.index === end.index ? end.offset : (current.segments[start.index]?.text.length ?? 0);
                    const change = current.replaceRange(start, end, '');
                    if (dropPosition && dropPosition.index === start.index && dropPosition.offset >= start.offset) {
                        dropPosition = { index: dropPosition.index, offset: dropPosition.offset - (endOffset - start.offset) };
                    }
                    return change;
                }, 'delete', event);
                return;
            }
            default:
                return;
        }
    }

    function deletion(inputType: string, position: Position): ((current: TokenFieldValue<T>) => TokenFieldValue<T>) | null {
        switch (inputType) {
            case 'deleteContentBackward':
                return (current) => current.delete(position, graphemeSegmenter, Direction.Backward);
            case 'deleteContentForward':
                return (current) => current.delete(position, graphemeSegmenter, Direction.Forward);
            case 'deleteWordBackward':
                return (current) => current.delete(position, wordSegmenter, Direction.Backward);
            case 'deleteWordForward':
                return (current) => current.delete(position, wordSegmenter, Direction.Forward);
            case 'deleteHardLineForward':
            case 'deleteSoftLineForward':
                return (current) => current.deleteLine(position, Direction.Forward);
            case 'deleteHardLineBackward':
            case 'deleteSoftLineBackward':
                return (current) => current.deleteLine(position, Direction.Backward);
            default:
                return null;
        }
    }

    function onCompositionStart(): void {
        if (!isEditable()) return;
        const range = readSelection();
        if (!range) return;
        // Normalise the composition range out of any token (source useTokenField.ts 151-168).
        syncSelection(range);
        owner.send({ type: 'COMPOSITION_START', range });
    }

    // --- keyboard -------------------------------------------------------------------------------------------

    function moveSelection(direction: 'left' | 'right', granularity: 'character' | 'word', extend = false): boolean {
        const selection = doc.getSelection();
        if (!selection || selection.rangeCount === 0 || !selection.focusNode || !selection.anchorNode) return false;
        // A non-empty selection collapses to its edge without help.
        if (!extend && !selection.isCollapsed) return false;
        // Use the browser's own caret movement so bidirectional text is handled, and repeat past zero-width spaces.
        const before = modelPosition(selection.focusNode, selection.focusOffset);
        for (;;) {
            const focusNode: Node | null = selection.focusNode;
            const focusOffset: number = selection.focusOffset;
            selection.modify(extend ? 'extend' : 'move', direction, granularity);
            if (selection.focusNode === focusNode && selection.focusOffset === focusOffset) return false;
            if (focusNode && !samePosition(before, modelPosition(selection.focusNode, selection.focusOffset))) return true;
        }
    }

    function setCursor(range: SelectedRange): void {
        syncSelection(range);
        owner.send({ type: 'SELECT', range });
    }

    const wordMod = mac ? 'Alt' : 'Control';
    const shortcuts: Record<string, () => boolean | void> = {
        ...(mac
            ? {
                  'Control+a': () => shortcuts.Home?.(),
                  'Control+e': () => shortcuts.End?.(),
                  'Control+f': () => shortcuts.ArrowRight?.(),
                  'Control+b': () => shortcuts.ArrowLeft?.(),
              }
            : {}),
        // Undo and redo are handled here; while composing, the browser's own undo applies.
        [mac ? 'Meta+z' : 'Control+z']: () => {
            if (owner.snapshot.state === 'composing') return false;
            sendEdit((current) => current.undo(), 'undo');
        },
        [mac ? 'Meta+Shift+z' : 'Control+y']: () => {
            if (owner.snapshot.state === 'composing') return false;
            sendEdit((current) => current.redo(), 'redo');
        },
        ArrowLeft: () => moveSelection('left', 'character'),
        [`${wordMod}+ArrowLeft`]: () => moveSelection('left', 'word'),
        'Shift+ArrowLeft': () => moveSelection('left', 'character', true),
        [`Shift+${wordMod}+ArrowLeft`]: () => moveSelection('left', 'word', true),
        ArrowRight: () => moveSelection('right', 'character'),
        [`${wordMod}+ArrowRight`]: () => moveSelection('right', 'word'),
        'Shift+ArrowRight': () => moveSelection('right', 'character', true),
        [`Shift+${wordMod}+ArrowRight`]: () => moveSelection('right', 'word', true),
        Home: () => {
            const range = readSelection();
            if (!range) return false;
            const boundary = owner.snapshot.context.doc.findLineBoundary(range.start, Direction.Backward);
            if (!boundary) return false;
            setCursor(new SelectedRange(boundary));
            return true;
        },
        End: () => {
            const range = readSelection();
            if (!range) return false;
            const boundary = owner.snapshot.context.doc.findLineBoundary(range.end, Direction.Forward);
            if (!boundary) return false;
            setCursor(new SelectedRange(boundary));
            return true;
        },
    };

    function onKeyDown(event: KeyboardEvent): void {
        if (!isEditable() || owner.snapshot.state === 'composing') return;
        const handler = shortcuts[chordOf(event)];
        if (!handler) return;
        const result = handler();
        if (result !== false) event.preventDefault();
    }

    // --- clipboard, drag and selection events ----------------------------------------------------------

    function writeClipboard(event: ClipboardEvent | DragEvent): void {
        const transfer = 'clipboardData' in event ? event.clipboardData : event.dataTransfer;
        if ('clipboardData' in event) event.preventDefault();
        const range = readSelection();
        if (!range) return;
        const slice = owner.snapshot.context.doc.slice(range.start, range.end);
        transfer?.setData(CLIPBOARD_MIME_TYPE, JSON.stringify(slice.segments));
        transfer?.setData('text/plain', slice.toString());
        if (event.type === 'cut' && isEditable()) {
            sendEdit((current) => current.replaceRange(range.start, range.end, '', false), 'cut');
        }
    }

    function onSelectionChange(): void {
        if (owner.snapshot.state === 'composing') return;
        const range = readSelection();
        if (!range) return;
        owner.send({ type: 'SELECT', range });
    }

    life.listen(input, 'beforeinput', (event) => onBeforeInput(event as InputEvent));
    life.listen(input, 'compositionstart', () => onCompositionStart());
    life.listen(input, 'compositionend', () => owner.send({ type: 'COMPOSITION_END' }));
    life.listen(input, 'keydown', (event) => onKeyDown(event as KeyboardEvent));
    life.listen(input, 'copy', (event) => writeClipboard(event as ClipboardEvent));
    life.listen(input, 'cut', (event) => writeClipboard(event as ClipboardEvent));
    life.listen(input, 'dragstart', (event) => writeClipboard(event as DragEvent));
    life.listen(input, 'paste', (event) => {
        const data = (event as ClipboardEvent).clipboardData;
        if (!data) return;
        if (data.types.includes(CLIPBOARD_MIME_TYPE)) transferred = parseSegments<T>(data.getData(CLIPBOARD_MIME_TYPE));
        pastedText = data.getData('text/plain');
    });
    life.listen(input, 'drop', (event) => {
        const drag = event as DragEvent;
        const caret = (doc as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null })
            .caretPositionFromPoint?.(drag.clientX, drag.clientY);
        if (caret) dropPosition = modelPosition(caret.offsetNode, caret.offset);
        if (drag.dataTransfer?.types.includes(CLIPBOARD_MIME_TYPE)) transferred = parseSegments<T>(drag.dataTransfer.getData(CLIPBOARD_MIME_TYPE));
    });
    life.listen(input, 'blur', (event) => {
        // A blur that the user caused drops the range and leaves a caret (source useTokenField.ts 413-430).
        if (!event.isTrusted) return;
        const selection = doc.getSelection();
        if (!selection || selection.isCollapsed) return;
        selection.removeAllRanges();
        owner.send({ type: 'SELECT', range: new SelectedRange(owner.snapshot.context.doc.caretPosition) });
    });
    life.listen(input, 'mousedown', (event) => {
        // Triple click selects whole lines so tokens are included (source useTokenField.ts 432-448).
        const mouse = event as MouseEvent;
        if (mouse.detail !== 3) return;
        const range = readSelection();
        if (!range) return;
        const current = owner.snapshot.context.doc;
        const start = current.findLineBoundary(range.start, Direction.Backward);
        const end = current.findLineBoundary(range.end, Direction.Forward);
        if (!start || !end) return;
        mouse.preventDefault();
        setCursor(new SelectedRange(start, end));
    });
    life.listen(doc, 'selectionchange', () => onSelectionChange());

    if (label) {
        const labelElement = label;
        life.listen(labelElement, 'click', () => {
            if (!options.isDisabled) input.focus();
        });
    }

    // --- form reset -----------------------------------------------------------------------------------------
    observeFormReset(life, input, ({ cancelled }) => {
        if (cancelled) return;
        sendEdit(() => defaultDocument.withSelectedRange(new SelectedRange({ index: 0, offset: 0 })), 'reset');
    });

    // --- initial projection -----------------------------------------------------------------------------------
    applyAttributes();
    ensureHidden();
    renderDocument(initialDocument);
    projectState(initialDocument);
    syncSelection(initialDocument.selectedRange);

    const handle: TokenFieldHandle<T> = {
        get value() {
            return owner.snapshot.context.doc as TokenFieldValue<T>;
        },
        focus(focusOptions?: FocusOptions) {
            input.focus(focusOptions);
        },
        update(next: TokenFieldOptions<T>) {
            if ((next.value !== undefined) !== controlled) {
                throw new Error('A token field cannot switch between controlled and uncontrolled');
            }
            options = next;
            applyAttributes();
            ensureHidden();
            if (controlled) {
                const incoming = toDocument(next.value);
                if (incoming !== hostDocument) {
                    hostDocument = incoming;
                    owner.send({ type: 'HOST_VALUE', value: incoming });
                }
            }
        },
        refresh() {
            projectState(owner.snapshot.context.doc as TokenFieldValue<T>);
        },
        destroy() {
            life.destroy();
        },
    };
    return handle;
}
