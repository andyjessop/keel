import { useLayoutEffect, useRef, type RefObject, type ToggleEvent } from 'react';

interface Layer {
    element: HTMLElement;
    escape?: () => void;
    outside?: (event: MouseEvent) => void;
    passiveOutside?: boolean;
}

const documents = new WeakMap<Document, { layers: Layer[]; dispose: () => void }>();

function createStack(doc: Document) {
    const layers: Layer[] = [];
    function top(outside = false) {
        for (let index = layers.length - 1; index >= 0; index--) {
            const layer = layers[index];
            if (!(outside && layer.passiveOutside) && layer.element.matches(':popover-open, dialog[open]')) return layer;
        }
    }
    function key(event: KeyboardEvent) {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        const escape = top()?.escape;
        if (!escape) return;
        event.preventDefault();
        event.stopPropagation();
        escape();
    }
    function click(event: MouseEvent) {
        if (!event.defaultPrevented) top(true)?.outside?.(event);
    }
    doc.addEventListener('keydown', key, true);
    doc.addEventListener('click', click);
    return {
        layers,
        dispose() {
            doc.removeEventListener('keydown', key, true);
            doc.removeEventListener('click', click);
        },
    };
}

/** Register actual opening order. A native layer can reserve Escape for the browser. */
export function registerOverlay(layer: Layer): () => void {
    const doc = layer.element.ownerDocument;
    const stack = documents.get(doc) ?? createStack(doc);
    documents.set(doc, stack);
    stack.layers.push(layer);
    return () => {
        stack.layers.splice(stack.layers.indexOf(layer), 1);
        if (!stack.layers.length) {
            stack.dispose();
            documents.delete(doc);
        }
    };
}

export function usePopoverDismissal(
    popup: RefObject<HTMLElement | null>,
    escape?: () => void,
    outside?: (event: MouseEvent) => void,
): (event: ToggleEvent<HTMLElement>) => void {
    const handlers = useRef({ escape, outside });
    const release = useRef<(() => void) | undefined>(undefined);
    useLayoutEffect(() => { handlers.current = { escape, outside }; });
    function attach(element: HTMLElement) {
        release.current = registerOverlay({
            element,
            get escape() { return handlers.current.escape; },
            get outside() { return handlers.current.outside; },
            get passiveOutside() { return !!handlers.current.escape && !handlers.current.outside; },
        });
    }
    useLayoutEffect(() => {
        if (popup.current?.matches(':popover-open') && !release.current) attach(popup.current);
        return () => { release.current?.(); release.current = undefined; };
    }, [popup]);
    return event => {
        if (event.target !== event.currentTarget) return;
        release.current?.();
        release.current = undefined;
        if (event.newState === 'open') attach(event.currentTarget);
    };
}
