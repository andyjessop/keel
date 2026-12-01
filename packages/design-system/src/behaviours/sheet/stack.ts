/**
 * The document-scoped sheet stack (contract `sheet`, S-15). It holds the open
 * sheets of one document in opening order. A sheet's stack index is its
 * position, and it has descendants when another sheet opened after it is still
 * open. Membership is released through the scope that joined, so a closed or
 * destroyed sheet leaves no entry behind. Escape and outside-press ownership are
 * not decided here: they stay with the modal registry.
 *
 * Importable without a DOM: it only touches the document it is given.
 */
import type { Scope } from '../../internal/scope';

interface Stack {
    readonly entries: object[];
    readonly listeners: Set<() => void>;
}

const stacks = new WeakMap<Document, Stack>();

function stackOf(doc: Document): Stack {
    let stack = stacks.get(doc);
    if (!stack) {
        stack = { entries: [], listeners: new Set() };
        stacks.set(doc, stack);
    }
    return stack;
}

function notify(stack: Stack): void {
    for (const listener of [...stack.listeners]) listener();
}

/** Add `token` to the document's stack until `scope` ends. Every other sheet is told that the order changed. */
export function joinSheetStack(doc: Document, token: object, scope: Scope): void {
    const stack = stackOf(doc);
    stack.entries.push(token);
    let done = false;
    scope.subscribe(() => {
        if (done) return;
        done = true;
        const index = stack.entries.indexOf(token);
        if (index !== -1) stack.entries.splice(index, 1);
        notify(stack);
    });
    notify(stack);
}

/** The position of `token` in the document's stack and the number of open sheets, or null when it is not in the stack. */
export function sheetStackPosition(doc: Document, token: object): { index: number; count: number } | null {
    const { entries } = stackOf(doc);
    const index = entries.indexOf(token);
    return index === -1 ? null : { index, count: entries.length };
}

/** Call `listener` whenever the document's stack changes, until `scope` ends. */
export function subscribeSheetStack(doc: Document, scope: Scope, listener: () => void): void {
    const stack = stackOf(doc);
    stack.listeners.add(listener);
    scope.subscribe(() => {
        stack.listeners.delete(listener);
    });
}
