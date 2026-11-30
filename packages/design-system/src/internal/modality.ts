/**
 * Focus observation and input modality (capability K04).
 *
 * One reference-counted service per Document records whether the most recent
 * user interaction was a keyboard, pointer or virtual (assistive technology or
 * programmatic) one. Composites use it to decide whether logical highlight
 * should be shown as focus-visible while DOM focus stays elsewhere, and to
 * label activations. Ordinary focus and hover styling uses the browser's own
 * :focus-visible and :hover; this service never duplicates DOM focus.
 */
import { acquire } from './resources';
import type { Scope } from './scope';

export type Modality = 'keyboard' | 'pointer' | 'virtual';

interface Service {
    modality: Modality;
    subscribers: Set<(modality: Modality) => void>;
    release: () => void;
}

const services = new WeakMap<Document, Service>();

function start(doc: Document): Service {
    const releaseService = acquire('services', 'modality');
    const releaseListeners: Array<() => void> = [];
    const service: Service = { modality: 'virtual', subscribers: new Set(), release: () => undefined };
    const set = (modality: Modality): void => {
        if (service.modality === modality) return;
        service.modality = modality;
        for (const subscriber of [...service.subscribers]) subscriber(modality);
    };
    const add = (type: string, handler: (event: Event) => void): void => {
        doc.addEventListener(type, handler, true);
        const uncount = acquire('listeners', 'modality');
        releaseListeners.push(() => {
            doc.removeEventListener(type, handler, true);
            uncount();
        });
    };
    add('keydown', (event) => {
        const e = event as KeyboardEvent;
        if (e.metaKey || (e.altKey && e.key !== 'Tab') || e.ctrlKey) return;
        set('keyboard');
    });
    add('pointerdown', () => set('pointer'));
    add('mousedown', () => set('pointer'));
    add('focusin', (event) => {
        // Focus without a preceding key or pointer press came from assistive
        // technology, a script or window focus.
        if (event.target !== doc.activeElement) return;
        if (service.modality === 'pointer' || service.modality === 'keyboard') return;
        set('virtual');
    });
    service.release = () => {
        for (const release of releaseListeners.reverse()) release();
        releaseService();
    };
    return service;
}

/**
 * Subscribe to modality changes for `doc`. The subscription is owned by
 * `scope`; the document listeners exist only while at least one subscriber does.
 */
export function observeModality(scope: Scope, doc: Document, listener?: (modality: Modality) => void): () => Modality {
    let service = services.get(doc);
    if (!service) {
        service = start(doc);
        services.set(doc, service);
    }
    const active = service;
    const subscriber = listener ?? (() => undefined);
    active.subscribers.add(subscriber);
    scope.subscribe(() => {
        active.subscribers.delete(subscriber);
        if (!active.subscribers.size && services.get(doc) === active) {
            services.delete(doc);
            active.release();
        }
    });
    return () => active.modality;
}

/** The current modality for `doc`, or `virtual` when no component observes it. */
export function currentModality(doc: Document): Modality {
    return services.get(doc)?.modality ?? 'virtual';
}
