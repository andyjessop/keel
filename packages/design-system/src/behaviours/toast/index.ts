/**
 * Toast viewport: the region, its live announcements, focus recovery and F6
 * navigation, bound to host-rendered items. The queue itself lives in store.ts.
 *
 * The host renders the visible toasts into the `list` part as keyed items
 * (`data-ui-part="toast"`, `data-ui-key`), using the snapshot it receives with
 * `onToastChange`. The viewport then binds semantics and input onto those items.
 * It never creates, moves or removes items itself.
 *
 * Source: React Aria's `useToastRegion` (react-aria/src/toast/useToastRegion.ts
 * at aadf9e27) and `useToast` (useToast.ts), and RAC's `Toast.tsx`. Keel differences
 * are listed in the toast contract.
 */
import { CollectionError } from '../../internal/collection';
import { owned, part, generateId, lifetime, type Controller, type LifetimeControls } from '../../internal/controller';
import { createAnnouncer } from '../../internal/announce';
import { observeModality } from '../../internal/modality';
import { localeOf } from '../../internal/locale';
import { projectTokens } from '../../internal/state';
import { createToastStore, type Toast, type ToastStore, type ToastStoreOptions } from './store';
import { formatToastMessage, toastStringsFor } from './strings';

export * from './store';
export { formatToastMessage, toastStringsFor, TOAST_STRINGS, type ToastStringTable } from './strings';

export interface ToastChangeDetail {
    /** The visible toasts, newest first. */
    readonly toasts: readonly Toast[];
    /** How many toasts are waiting behind them. */
    readonly queued: number;
}

export interface ToastViewportOptions {
    /** An explicit store. Its lifetime belongs to the caller. Omitted: the viewport creates and owns one. */
    readonly store?: ToastStore;
    /** Owned store only: visible toasts at once, fixed for the attachment. */
    readonly maxVisibleToasts?: number;
    /** Owned store only: wraps subscriber notifications. */
    readonly wrapUpdate?: ToastStoreOptions['wrapUpdate'];
    /** Region name. Omitted: the localised "N notifications" label, which follows the visible count. */
    readonly label?: string | null;
    /** An item's action completed. Reported after the action ran and the toast closed. */
    readonly onAction?: (detail: { readonly key: string }) => void;
    /** The visible toasts changed, or the viewport attached. The host renders from this snapshot. */
    readonly onToastChange?: (detail: ToastChangeDetail) => void;
}

export interface ToastHandle extends Controller<ToastViewportOptions> {
    /** The store this viewport shows. */
    readonly store: ToastStore;
}

/** Split a `Folio`-style sentence pair into a title and a description when possible. */
export function toastCopy(message: string): { title: string; description?: string } {
    const match = /^(.*?[.!?])\s+(.+)$/.exec(message.trim());
    if (match?.[1] && match[2]) return { title: match[1], description: match[2] };
    return { title: message };
}

interface RegionEntry {
    readonly root: HTMLElement;
    /** The element inside the region that last had focus, for F6 to return to. */
    readonly lastInside: () => HTMLElement | null;
}

/** Every attached viewport per document, for F6 navigation between regions. */
const regions = new WeakMap<Document, Set<RegionEntry>>();

function orderedRegions(doc: Document): RegionEntry[] {
    const entries = [...(regions.get(doc) ?? [])].filter(
        (entry) => entry.root.isConnected && entry.root.querySelector('[data-ui-part="toast"]') !== null,
    );
    return entries.sort((a, b) => (a.root.compareDocumentPosition(b.root) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** Attach a toast viewport to a `ui-toast`-shaped root with `polite`, `urgent` and `list` parts. */
export function attachToast(root: HTMLElement, options: ToastViewportOptions = {}): ToastHandle {
    const doc = root.ownerDocument;
    if (options.store !== undefined && options.maxVisibleToasts !== undefined) {
        throw new Error('maxVisibleToasts belongs to an owned store; an explicit store has its own cap');
    }
    const ownsStore = options.store === undefined;
    const store =
        options.store ??
        createToastStore({ maxVisibleToasts: options.maxVisibleToasts, wrapUpdate: options.wrapUpdate, document: doc });
    let life: LifetimeControls;
    try {
        life = lifetime(root, 'toast');
    } catch (error: unknown) {
        if (ownsStore) store.destroy();
        throw error;
    }
    if (ownsStore) life.defer(() => store.destroy());

    const polite = part(root, 'polite');
    const urgent = part(root, 'urgent');
    const list = part(root, 'list');
    const locale = localeOf(root);
    const strings = toastStringsFor(locale);
    let current: ViewportState = { ...options };
    const getModality = observeModality(life, doc);
    const politeAnnouncer = createAnnouncer(life, polite, 'polite');
    const urgentAnnouncer = createAnnouncer(life, urgent, 'assertive');

    // Region: a landmark with a name, focusable from script so F6 can reach it.
    life.attr(root, 'role', 'region');
    life.attr(root, 'tabindex', '-1');

    // Focus state. `within` mirrors focus-within; `outside` is where focus came from when it entered.
    let within = false;
    let outside: HTMLElement | null = null;
    let inside: HTMLElement | null = null;
    let focusedKey: string | null = null;
    let previousKeys: string[] = [];
    const bound = new Set<HTMLElement>();
    const announced = new Set<string>();

    const entry: RegionEntry = { root, lastInside: () => inside };
    if (!regions.has(doc)) regions.set(doc, new Set());
    regions.get(doc)?.add(entry);
    life.defer(() => {
        const set = regions.get(doc);
        set?.delete(entry);
        if (set && set.size === 0) regions.delete(doc);
    });

    function writeLabel(count: number): void {
        const label = current.label || formatToastMessage(strings.notifications, count, locale);
        life.attr(root, 'aria-label', label);
    }

    function setWithin(next: boolean): void {
        if (within === next) return;
        within = next;
        if (next) store.pauseAll('focus');
        else store.resumeAll('focus');
    }

    function focusNow(element: HTMLElement, scroll: boolean): void {
        if (scroll) element.focus();
        else element.focus({ preventScroll: true });
    }

    function itemOf(target: EventTarget | null): HTMLElement | null {
        if (!(target instanceof Element)) return null;
        const item = target.closest<HTMLElement>('[data-ui-part="toast"]');
        return item && root.contains(item) ? item : null;
    }

    /** Announce each toast once, when it first becomes visible. Existing toasts at attach are not replayed. */
    function announceNew(toasts: readonly Toast[]): void {
        const ids = new Set(toasts.map((toast) => toast.id));
        for (const id of [...announced]) if (!ids.has(id)) announced.delete(id);
        const polite: string[] = [];
        const urgentMessages: string[] = [];
        for (const toast of toasts) {
            if (announced.has(toast.id)) continue;
            announced.add(toast.id);
            (toast.urgent ? urgentMessages : polite).push(toast.message);
        }
        if (polite.length) politeAnnouncer.announce(polite.join('. '));
        if (urgentMessages.length) urgentAnnouncer.announce(urgentMessages.join('. '));
    }

    function render(): void {
        const toasts = store.getSnapshot();
        writeLabel(toasts.length);
        projectTokens(life, root, [toasts.length === 0 && 'empty']);
        announceNew(toasts);
        current.onToastChange?.({ toasts, queued: store.queued() });
    }

    /** Bind semantics and the close control onto one host-rendered item. */
    function bind(item: HTMLElement): void {
        life.attr(item, 'role', 'alertdialog');
        life.attr(item, 'aria-modal', 'false');
        life.attr(item, 'tabindex', '0');
        const title = item.querySelector<HTMLElement>('[data-ui-part="title"]');
        const description = item.querySelector<HTMLElement>('[data-ui-part="description"]');
        if (title) {
            if (!title.id) life.attr(title, 'id', generateId(doc, 'toast'));
            if (!item.hasAttribute('aria-labelledby')) life.tokens(item, 'aria-labelledby', [title.id]);
        }
        if (description) {
            if (!description.id) life.attr(description, 'id', generateId(doc, 'toast'));
            if (!item.hasAttribute('aria-describedby')) life.tokens(item, 'aria-describedby', [description.id]);
        }
        const close = item.querySelector<HTMLElement>('[data-ui-part="close"]');
        if (close && !close.hasAttribute('aria-label')) life.attr(close, 'aria-label', strings.close);
        bound.add(item);
    }

    /** Reconcile host-rendered items with the DOM and recover focus when the focused item left. */
    function reconcile(): void {
        const items = owned<HTMLElement>(list, '[data-ui-part="toast"]');
        const keys: string[] = [];
        for (const item of items) {
            const key = item.getAttribute('data-ui-key');
            if (!key) throw new CollectionError('A toast item needs a non-empty data-ui-key');
            if (keys.includes(key)) throw new CollectionError(`Duplicate toast key ${key}`);
            keys.push(key);
        }
        for (const item of bound) {
            if (!items.includes(item)) {
                life.restoreAttrs(item);
                bound.delete(item);
            }
        }
        for (const item of items) bind(item);

        const previous = previousKeys;
        if (focusedKey !== null && !keys.includes(focusedKey)) {
            const removedIndex = previous.indexOf(focusedKey);
            focusedKey = null;
            recoverFocus(previous, keys, removedIndex, items);
        }
        if (within && keys.length === 0 && previous.length > 0 && outside?.isConnected) {
            // The region emptied while it held focus: return focus to where it came from.
            const target = outside;
            setWithin(false);
            outside = null;
            if (getModality() === 'pointer') target.focus({ preventScroll: true });
            else target.focus();
        }
        if (within && !root.contains(doc.activeElement)) {
            // Focus left without a focusout that named a destination (for example the focused item was removed).
            setWithin(false);
            outside = null;
            focusedKey = null;
        }
        previousKeys = keys;
    }

    /** Port of useToastRegion's focus recovery: a removed focused toast gives focus to a neighbour, or back outside in pointer use. */
    function recoverFocus(previous: string[], keys: string[], removedIndex: number, items: HTMLElement[]): void {
        if (removedIndex < 0) return;
        if (getModality() === 'pointer' && outside?.isConnected) {
            outside.focus({ preventScroll: true });
            return;
        }
        const removed = (index: number): boolean => !keys.includes(previous[index] ?? '');
        let prevToast: number | undefined;
        let nextToast: number | undefined;
        let i = 0;
        while (i <= removedIndex) {
            if (!removed(i)) prevToast = Math.max(0, i - 1);
            i++;
        }
        while (i < previous.length) {
            if (!removed(i)) {
                nextToast = i - 1;
                break;
            }
            i++;
        }
        // One toast at a time: both are undefined, and the only remaining item is index 0.
        if (prevToast === undefined && nextToast === undefined) prevToast = 0;
        if (prevToast !== undefined && prevToast >= 0 && prevToast < items.length) {
            focusNow(items[prevToast] as HTMLElement, false);
        } else if (nextToast !== undefined && nextToast >= 0 && nextToast < items.length) {
            focusNow(items[nextToast] as HTMLElement, false);
        }
    }

    // Pause reasons: pointer hover and focus pause every toast; the document's visibility pauses them too.
    life.listen(root, 'pointerenter', (event) => {
        if ((event as PointerEvent).pointerType !== 'touch') store.pauseAll('hover');
    });
    life.listen(root, 'pointerleave', (event) => {
        if ((event as PointerEvent).pointerType !== 'touch') store.resumeAll('hover');
    });
    life.listen(root, 'focusin', (event) => {
        const target = event.target;
        const from = (event as FocusEvent).relatedTarget;
        const item = itemOf(target);
        focusedKey = item?.getAttribute('data-ui-key') ?? null;
        if (target instanceof HTMLElement && root.contains(target)) inside = target;
        if (!within) {
            outside = from instanceof HTMLElement && !root.contains(from) ? from : null;
            setWithin(true);
        }
    });
    life.listen(root, 'focusout', (event) => {
        const to = (event as FocusEvent).relatedTarget;
        if (to instanceof Node && root.contains(to)) return;
        if (to === null) {
            // Focus went nowhere: either the focused item was being removed (Chromium reports that as a
            // focusout) or the user clicked somewhere that takes no focus. Reconcile after the DOM settles,
            // which recovers focus for a removal and clears the state otherwise.
            queueMicrotask(() => {
                if (life.alive) reconcile();
            });
            return;
        }
        focusedKey = null;
        outside = null;
        setWithin(false);
    });
    life.listen(root, 'click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const item = itemOf(target);
        const key = item?.getAttribute('data-ui-key');
        if (!item || !key || !target) return;
        if (target.closest('[data-ui-part="close"]')) {
            store.dismiss(key);
        } else if (target.closest('[data-ui-part="action"]')) {
            if (store.activate(key)) current.onAction?.({ key });
        }
    });

    // F6 cycles through the regions that have toasts. Only the first region handles the key, so it happens once.
    life.listen(
        doc,
        'keydown',
        (event) => {
            const key = event as KeyboardEvent;
            if (key.key !== 'F6') return;
            const ordered = orderedRegions(doc);
            if (ordered[0]?.root !== root) return;
            const backward = key.shiftKey;
            const from = key.target instanceof Node ? key.target : null;
            const index = ordered.findIndex((region) => from !== null && region.root.contains(from));
            const count = ordered.length;
            const nextIndex = index < 0 ? (backward ? count - 1 : 0) : (index + (backward ? -1 : 1) + count) % count;
            const target = ordered[nextIndex];
            if (!target) return;
            key.preventDefault();
            key.stopPropagation();
            const last = target.lastInside();
            if (last && target.root.contains(last) && last.isConnected) last.focus();
            else target.root.focus({ preventScroll: true });
        },
        true,
    );

    // The owned store's queue changes drive announcements, labels and the host snapshot.
    life.subscribe(store.subscribe(render));
    life.defer(() => {
        if (outside?.isConnected && (!doc.activeElement || doc.activeElement === doc.body || root.contains(doc.activeElement))) {
            outside.focus({ preventScroll: true });
        }
    });

    for (const toast of store.getSnapshot()) announced.add(toast.id);
    projectTokens(life, root, [store.getSnapshot().length === 0 && 'empty']);
    writeLabel(store.getSnapshot().length);
    current.onToastChange?.({ toasts: store.getSnapshot(), queued: store.queued() });
    reconcile();

    return {
        store,
        update(next) {
            if (next.store !== undefined && next.store !== store) {
                throw new Error('The toast store cannot change during an attachment');
            }
            if (!ownsStore && next.store === undefined) {
                throw new Error('An explicit toast store cannot be removed during an attachment');
            }
            if (next.maxVisibleToasts !== undefined && ownsStore) {
                throw new Error('maxVisibleToasts is fixed for an owned store; reattach to change it');
            }
            current = { ...next };
            writeLabel(store.getSnapshot().length);
        },
        refresh() {
            reconcile();
        },
        destroy() {
            life.destroy();
        },
    };
}

type ViewportState = ToastViewportOptions;
