/**
 * Focus observation and input modality (capability K04).
 *
 * One reference-counted service per Document records whether the most recent
 * user interaction was a keyboard, pointer or virtual (assistive technology or
 * programmatic) one. Composites use it to decide whether logical highlight
 * should be shown as focus-visible while DOM focus stays elsewhere, and to
 * label activations. Ordinary focus and hover styling uses the browser's own
 * :focus-visible and :hover; this service never duplicates DOM focus.
 *
 * Two views exist. The default view is the global modality, which every
 * keydown switches to keyboard. A subscriber that passes `textFieldKeys: true`
 * sees a second view that ignores keystrokes typed into a text field, except
 * Tab and Escape. This is the rule of the source's `useFocusVisible`
 * (react-aria `packages/@react-aria/interactions/src/useFocusVisible.ts`,
 * `isKeyboardFocusEvent` lines 376 to 402, `FOCUS_VISIBLE_INPUT_KEYS` lines 59 to
 * 62, `nonTextInputTypes` lines 360 to 370). The global value is unchanged for
 * every other subscriber.
 */
import { acquire } from './resources';
import type { Scope } from './scope';

export type Modality = 'keyboard' | 'pointer' | 'virtual';

export interface ModalityOptions {
    /** Ignore keystrokes typed into a text field, except Tab and Escape. Default false. */
    readonly textFieldKeys?: boolean;
}

/** Keys that still switch the text-field view to keyboard (`FOCUS_VISIBLE_INPUT_KEYS`). */
const TEXT_FIELD_EXCEPTION_KEYS: ReadonlySet<string> = new Set(['Tab', 'Escape']);

/** Input types that are not text fields (`nonTextInputTypes`). */
const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
    'checkbox',
    'radio',
    'range',
    'color',
    'file',
    'image',
    'button',
    'submit',
    'reset',
]);

type Listener = (modality: Modality) => void;

interface Service {
    /** The global value: every keydown that the old rule accepted switches it to keyboard. */
    modality: Modality;
    /** The value seen by `textFieldKeys` subscribers: text-field keystrokes do not switch it. */
    view: Modality;
    subscribers: Set<Listener>;
    textFieldSubscribers: Set<Listener>;
    release: () => void;
}

const services = new WeakMap<Document, Service>();

/** True when a keydown targets a text field and its key is not a text-field exception. */
function ignoredByTextFieldView(doc: Document, event: KeyboardEvent): boolean {
    const target = doc.activeElement;
    if (!target) return false;
    const isText =
        (target.localName === 'input' && !NON_TEXT_INPUT_TYPES.has((target as HTMLInputElement).type)) ||
        target.localName === 'textarea' ||
        (target as HTMLElement).isContentEditable === true;
    return isText && !TEXT_FIELD_EXCEPTION_KEYS.has(event.key);
}

function start(doc: Document): Service {
    const releaseService = acquire('services', 'modality');
    const releaseListeners: Array<() => void> = [];
    const service: Service = {
        modality: 'virtual',
        view: 'virtual',
        subscribers: new Set(),
        textFieldSubscribers: new Set(),
        release: () => undefined,
    };
    const notify = (listeners: Set<Listener>, modality: Modality): void => {
        for (const subscriber of [...listeners]) subscriber(modality);
    };
    /** `textFieldIgnored` is true for a keystroke the text-field view does not count. */
    const set = (modality: Modality, textFieldIgnored = false): void => {
        if (service.modality !== modality) {
            service.modality = modality;
            notify(service.subscribers, modality);
        }
        if (!textFieldIgnored && service.view !== modality) {
            service.view = modality;
            notify(service.textFieldSubscribers, modality);
        }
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
        set('keyboard', ignoredByTextFieldView(doc, e));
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
 * The returned getter reads the same view the subscriber was given: the global
 * value by default, or the text-field view when `options.textFieldKeys` is true.
 */
export function observeModality(
    scope: Scope,
    doc: Document,
    listener?: Listener,
    options: ModalityOptions = {},
): () => Modality {
    let service = services.get(doc);
    if (!service) {
        service = start(doc);
        services.set(doc, service);
    }
    const active = service;
    const subscriber = listener ?? (() => undefined);
    const filtered = options.textFieldKeys === true;
    const set = filtered ? active.textFieldSubscribers : active.subscribers;
    set.add(subscriber);
    scope.subscribe(() => {
        set.delete(subscriber);
        if (!active.subscribers.size && !active.textFieldSubscribers.size && services.get(doc) === active) {
            services.delete(doc);
            active.release();
        }
    });
    return filtered ? () => active.view : () => active.modality;
}

/** The current global modality for `doc`, or `virtual` when no component observes it. */
export function currentModality(doc: Document): Modality {
    return services.get(doc)?.modality ?? 'virtual';
}
