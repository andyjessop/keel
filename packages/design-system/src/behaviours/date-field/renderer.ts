/**
 * The opt-in generated-parts renderer (contract A-6, calendar's CA-01 and CA-03).
 *
 * Off by default. With `generateParts` the view owner uses it to create the
 * segment inputs, literals and zone text inside the host's `input` container,
 * so a plain HTML page needs no rendering code. It owns the child nodes of
 * that container and nothing else. Nodes are reused by key: a structural
 * revision that keeps a key keeps its node, and the focused node survives.
 *
 * The renderer writes structure only: the element and its key, the literal and
 * zone text, and the input element type. Each segment's value, placeholder and
 * ARIA state are written by the controller's projection on every change, so a
 * keystroke never depends on a re-render.
 */
import type { DateFieldView } from './index';

export interface Renderer {
    render: (container: HTMLElement, view: DateFieldView) => void;
}

export function createRenderer(): Renderer {
    return {
        render(container: HTMLElement, view: DateFieldView): void {
            const doc = container.ownerDocument;
            const existing = new Map<string, HTMLElement>();
            for (const child of Array.from(container.children)) {
                const key = child.getAttribute('data-ui-key');
                if (key !== null && child instanceof HTMLElement) existing.set(key, child);
            }
            const next: HTMLElement[] = [];
            for (const segment of view.segments) {
                if (segment.type === 'literal') {
                    const node = reuse(existing, segment.key, 'span', doc);
                    node.setAttribute('data-ui-part', 'literal');
                    node.setAttribute('aria-hidden', 'true');
                    if (node.textContent !== segment.text) node.textContent = segment.text;
                    next.push(node);
                } else if (segment.type === 'timeZoneName') {
                    const node = reuse(existing, segment.key, 'span', doc);
                    node.setAttribute('data-ui-part', 'zone');
                    if (node.textContent !== segment.text) node.textContent = segment.text;
                    next.push(node);
                } else {
                    const node = reuse(existing, segment.key, 'input', doc);
                    if (!(node instanceof HTMLInputElement)) continue;
                    node.setAttribute('data-ui-part', 'segment');
                    if (node.type !== 'text') node.type = 'text';
                    next.push(node);
                }
            }
            // Keep the nodes that are still described; the focused one stays in the tree because it is reused.
            container.replaceChildren(...next);
        },
    };
}

function reuse(existing: Map<string, HTMLElement>, key: string, tag: 'span' | 'input', doc: Document): HTMLElement {
    const found = existing.get(key);
    if (found && found.localName === tag) {
        existing.delete(key);
        found.setAttribute('data-ui-key', key);
        return found;
    }
    const node = doc.createElement(tag);
    node.setAttribute('data-ui-key', key);
    return node;
}
