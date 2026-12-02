/**
 * The token field document model: ordered text and token segments plus one
 * selected range, with undo and redo history. This is a port of React Aria's
 * `TokenFieldValue.ts` (react-stately, commit aadf9e27). It performs no DOM
 * work, so the controller can use it in any environment.
 *
 * Positions are `{index, offset}`. `index` is the segment, `offset` is a
 * UTF-16 offset inside a text segment. A token has no interior positions: its
 * offset is 0 (before the token) or its text length (after it). Every edit
 * returns a new document; the old one stays valid, and the `previous` and
 * `next` links form the undo history.
 */

export interface TextSegment {
    type: 'text';
    text: string;
}

export interface TokenSegment<T = unknown> {
    type: 'token';
    text: string;
    /** An arbitrary value associated with the token. Typed, not serialised by forms. */
    value?: T;
}

export type TokenFieldSegment<T = unknown> = TextSegment | TokenSegment<T>;

export interface Position {
    /** Index of the segment in the list. */
    index: number;
    /** Text offset within the segment, in UTF-16 code units. */
    offset: number;
}

function comparePositions(a: Position, b: Position): number {
    if (a.index === b.index) return a.offset - b.offset;
    return a.index - b.index;
}

/** A selection between an anchor and a current (caret) position. */
export class SelectedRange {
    anchor: Position;
    current: Position;

    /** With one position the selection is collapsed. */
    constructor(anchor: Position, current: Position = anchor) {
        this.anchor = anchor;
        this.current = current;
    }

    get isCollapsed(): boolean {
        return this.anchor.index === this.current.index && this.anchor.offset === this.current.offset;
    }

    /** The side of the selection nearer the start of the document. */
    get start(): Position {
        return comparePositions(this.anchor, this.current) < 0 ? this.anchor : this.current;
    }

    /** The side of the selection nearer the end of the document. */
    get end(): Position {
        return comparePositions(this.anchor, this.current) < 0 ? this.current : this.anchor;
    }

    isEqual(other: SelectedRange): boolean {
        if (this === other) return true;
        return (
            this.anchor.index === other.anchor.index &&
            this.anchor.offset === other.anchor.offset &&
            this.current.index === other.current.index &&
            this.current.offset === other.current.offset
        );
    }
}

export enum Direction {
    Forward = 1,
    Backward = -1,
}

export interface TokenFieldValueOptions {
    selectedRange?: SelectedRange | null;
}

function createTextSegment(text: string): TextSegment {
    return { type: 'text', text };
}

/** Split one segment at `offset`. A token never splits: it goes wholly to one side. */
function splitSegment<T>(
    segment: TokenFieldSegment<T> | undefined,
    offset: number,
): [TokenFieldSegment<T> | null, TokenFieldSegment<T> | null] {
    if (!segment) {
        const empty = createTextSegment('');
        return [offset > 0 ? empty : null, offset > 0 ? null : empty];
    }
    if (segment.type === 'token') {
        return [offset > 0 ? { ...segment } : null, offset > 0 ? null : { ...segment }];
    }
    return [
        offset > 0 ? { type: 'text', text: segment.text.slice(0, offset) } : null,
        offset < segment.text.length ? createTextSegment(segment.text.slice(offset)) : null,
    ];
}

/** Append `insert` to `segments`, merging adjacent text so the list has no two text segments in a row. */
function appendSegments<T>(segments: TokenFieldSegment<T>[], insert: readonly TokenFieldSegment<T>[]): void {
    for (const segment of insert) {
        if (segment.type === 'text' && segment.text.length === 0) continue;
        const last = segments[segments.length - 1];
        if (last && last.type === 'text' && segment.type === 'text') {
            segments[segments.length - 1] = { type: 'text', text: last.text + segment.text };
        } else {
            segments.push(segment);
        }
    }
}

function findInText(text: string, search: string | RegExp, direction: Direction, fromOffset?: number): number {
    if (typeof search === 'string') {
        if (direction === Direction.Backward) {
            return text.lastIndexOf(search, fromOffset !== undefined ? fromOffset - 1 : text.length - 1);
        }
        return text.indexOf(search, fromOffset ?? 0);
    }
    if (direction === Direction.Forward) {
        const start = fromOffset ?? 0;
        const index = text.slice(start).search(search);
        return index >= 0 ? start + index : -1;
    }
    const limit = fromOffset !== undefined ? fromOffset : text.length;
    if (limit < 0) return -1;
    const re = search.flags.includes('g') ? search : new RegExp(search.source, `${search.flags}g`);
    const matches = Array.from(text.slice(0, limit).matchAll(re));
    return matches.at(-1)?.index ?? -1;
}

/** A list of text and token segments with a selected range and undo history. */
export class TokenFieldValue<T = unknown> {
    static readonly Direction = Direction;
    static readonly SelectedRange = SelectedRange;

    readonly segments: readonly TokenFieldSegment<T>[];
    selectedRange: SelectedRange;
    // Linked list of the undo and redo history. Each entry is the document before or after one edit.
    private previous: TokenFieldValue<T> | null = null;
    private next: TokenFieldValue<T> | null = null;
    private isCoalescing = true;

    constructor(segments: readonly TokenFieldSegment<T>[], options?: TokenFieldValueOptions) {
        this.segments = segments;
        this.selectedRange = options?.selectedRange ?? new SelectedRange({ index: 0, offset: 0 });
    }

    private createFieldValue(segments: readonly TokenFieldSegment<T>[]): TokenFieldValue<T> {
        return new TokenFieldValue<T>(segments);
    }

    get caretPosition(): Position {
        return this.selectedRange.current;
    }

    /** The same document with another selection. Returns `this` when nothing changes. */
    withSelectedRange(selectedRange: SelectedRange): TokenFieldValue<T> {
        if (this.selectedRange.isEqual(selectedRange)) return this;
        const result = this.createFieldValue(this.segments);
        result.selectedRange = selectedRange;
        result.previous = this.previous;
        result.next = this.next;
        result.isCoalescing = this.isCoalescing;
        return result;
    }

    withCaretPosition(position: Position): TokenFieldValue<T> {
        return this.withSelectedRange(new SelectedRange(position));
    }

    private clampPosition(position: Position): Position {
        if (this.segments.length > 0 && position.index >= this.segments.length) {
            const last = this.segments[this.segments.length - 1];
            return { index: this.segments.length - 1, offset: last.text.length };
        }
        if (position.index < 0) return { index: 0, offset: 0 };
        return position;
    }

    /** Replace the text between two positions. `coalesce` lets this edit join the previous one in history. */
    replaceRange(start: Position, end: Position, text: string, coalesce = true): TokenFieldValue<T> {
        return this.replaceRangeWithSegments(start, end, text.length > 0 ? [createTextSegment(text)] : [], coalesce);
    }

    /** Replace the content between two positions with segments (text or tokens). */
    replaceRangeWithSegments(
        startAt: Position,
        endAt: Position,
        insert: readonly TokenFieldSegment<T>[],
        coalesce = true,
    ): TokenFieldValue<T> {
        const start = this.clampPosition(startAt);
        const end = this.clampPosition(endAt);
        const startSegment = this.segments[start.index];
        const endSegment = this.segments[end.index];
        const [startSplit] = splitSegment(startSegment, start.offset);
        const [, endSplit] = splitSegment(endSegment, end.offset);

        const newSegments: TokenFieldSegment<T>[] = this.segments.slice(0, start.index);
        if (startSplit) appendSegments(newSegments, [startSplit]);
        if (insert.length) appendSegments(newSegments, insert);

        const lastSegment = newSegments[newSegments.length - 1];
        const lastIsText = lastSegment !== undefined && lastSegment.type === 'text';
        const caret: Position = {
            index: lastIsText ? newSegments.length - 1 : newSegments.length,
            offset: lastIsText ? lastSegment.text.length : 0,
        };

        if (endSplit) appendSegments(newSegments, [endSplit]);
        appendSegments(newSegments, this.segments.slice(end.index + 1));

        const result = this.createFieldValue(newSegments);
        result.selectedRange = new SelectedRange(caret);
        result.isCoalescing = coalesce;
        if (this.isCoalescing && coalesce && this.previous) {
            // Join the existing history entry: the entry before this edit stays the undo target.
            result.previous = this.previous;
            result.previous.next = result;
        } else {
            result.previous = this;
            this.selectedRange = new SelectedRange(start, end);
            this.next = result;
        }
        return result;
    }

    /**
     * The boundary before or after `position` that a word or grapheme edit should reach.
     * `segmenter` is an `Intl.Segmenter`. Tokens are atomic: crossing one returns its far side.
     */
    findBoundaryWithSegmenter(positionAt: Position, segmenter: Intl.Segmenter, direction: Direction): Position | null {
        const position = this.clampPosition(positionAt);
        for (let i = position.index; i >= 0 && i < this.segments.length; i += direction) {
            const segment = this.segments[i];
            if (segment.type === 'token') {
                const crossing =
                    i !== position.index || (direction === Direction.Backward ? position.offset > 0 : position.offset === 0);
                if (crossing) {
                    const index = i + direction;
                    return {
                        index: index >= 0 ? index : 0,
                        offset: direction === Direction.Backward && index >= 0 ? this.segments[index].text.length : 0,
                    };
                }
                continue;
            }
            let offset = direction === Direction.Backward ? segment.text.length : 0;
            if (i === position.index) offset = position.offset;
            if (direction === Direction.Backward) offset--;
            if (offset < 0 || offset >= segment.text.length) continue;

            let part = segmenter.segment(segment.text).containing(offset);
            while (part && part.isWordLike === false) {
                offset += direction;
                if (offset < 0 || offset >= segment.text.length) {
                    part = undefined;
                    break;
                }
                part = segmenter.segment(segment.text).containing(offset);
            }
            if (part) {
                return {
                    index: i,
                    offset: direction === Direction.Backward ? part.index : part.index + part.segment.length,
                };
            }
        }
        return null;
    }

    /** The position of the nearest line break before or after `position`, or the document edge. */
    findLineBoundary(position: Position, direction: Direction): Position | null {
        const found = this.findText(position, direction, '\n');
        if (found) return found;
        if (direction === Direction.Backward) return { index: 0, offset: 0 };
        const last = this.segments[this.segments.length - 1];
        return { index: this.segments.length - 1, offset: last ? last.text.length : 0 };
    }

    /** The nearest match of `search` in a text segment before or after `position`. Tokens are skipped. */
    findText(position: Position, direction: Direction, search: string | RegExp): Position | null {
        if (this.segments.length === 0) return null;
        for (let i = position.index; i >= 0 && i < this.segments.length; i += direction) {
            const segment = this.segments[i];
            if (segment.type !== 'text') continue;
            const offset = findInText(segment.text, search, direction, i === position.index ? position.offset : undefined);
            if (offset >= 0) return { index: i, offset };
        }
        return null;
    }

    /** Delete one word or grapheme from `position` in `direction`. */
    delete(position: Position, segmenter: Intl.Segmenter, direction: Direction, coalesce = true): TokenFieldValue<T> {
        const boundary = this.findBoundaryWithSegmenter(position, segmenter, direction);
        if (boundary) {
            return this.replaceRange(
                direction === Direction.Backward ? boundary : position,
                direction === Direction.Backward ? position : boundary,
                '',
                coalesce,
            );
        }
        return this.withSelectedRange(new SelectedRange(position));
    }

    /** Delete to the next or previous line break. */
    deleteLine(position: Position, direction: Direction, coalesce = true): TokenFieldValue<T> {
        if (this.segments.length === 0) return this;
        const boundary = this.findLineBoundary(position, direction);
        if (boundary) {
            return this.replaceRange(
                direction === Direction.Backward ? boundary : position,
                direction === Direction.Backward ? position : boundary,
                '',
                coalesce,
            );
        }
        return this.withSelectedRange(new SelectedRange(position));
    }

    /** A new document holding the content between two positions. */
    slice(startAt: Position, endAt: Position): TokenFieldValue<T> {
        const start = this.clampPosition(startAt);
        const end = this.clampPosition(endAt);
        if (start.index === end.index && start.offset === end.offset) return this.createFieldValue([]);
        if (start.index === end.index) {
            const segment = this.segments[start.index];
            if (segment.type === 'text') {
                return this.createFieldValue([{ type: 'text', text: segment.text.slice(start.offset, end.offset) }]);
            }
            return this.createFieldValue([segment]);
        }
        const [, startSplit] = splitSegment(this.segments[start.index], start.offset);
        const [endSplit] = splitSegment(this.segments[end.index], end.offset);
        const result: TokenFieldSegment<T>[] = [];
        if (startSplit) result.push(startSplit);
        result.push(...this.segments.slice(start.index + 1, end.index));
        if (endSplit) result.push(endSplit);
        return this.createFieldValue(result);
    }

    /** The text of the document with every token's text included. */
    toString(): string {
        return this.segments.map((segment) => segment.text).join('');
    }

    /** The document before the last edit in the history, or this one. */
    undo(): TokenFieldValue<T> {
        return this.previous ?? this;
    }

    /** The document after the last undo, or this one. */
    redo(): TokenFieldValue<T> {
        return this.next ?? this;
    }

    /** Stop the next edit joining this one in history. Called when the selection moves on its own. */
    endCoalescing(): void {
        this.isCoalescing = false;
    }
}

/** True when two documents have the same segments (kinds, text and token values). */
export function sameSegments<T>(a: TokenFieldValue<T>, b: TokenFieldValue<T>): boolean {
    if (a === b) return true;
    if (a.segments.length !== b.segments.length) return false;
    return a.segments.every((segment, index) => {
        const other = b.segments[index];
        if (segment.type !== other.type || segment.text !== other.text) return false;
        return segment.type === 'text' || (other.type === 'token' && segment.value === other.value);
    });
}
