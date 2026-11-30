/**
 * Virtualizer controller (contract `virtualizer`, revision 1).
 *
 * The root element is the scroll viewport. Its one `render-region` child is the
 * only element the renderer sizes. The renderer mounts host elements for the
 * keys a layout reports as visible, positions them with functional geometry,
 * measures estimated items and recycles elements by type. It never creates an
 * element itself: the host's `render` callback does.
 *
 * One attachment runs one reconciliation pass at a time. A pass reads the
 * viewport size and scroll offset, updates the layout when something it depends
 * on changed, mounts and unmounts keys, measures estimated items and reorders
 * the DOM when nothing is scrolling. Up to three passes run synchronously; any
 * further measurement work continues in the lifetime's frame (CI-8). The
 * scroll-end timer and the frame are counted by the lifetime, so disconnecting
 * releases them.
 *
 * This module is importable without a DOM. The element registers itself in
 * `src/elements/virtualizer.ts`.
 */
import { lifetime, type LifetimeControls } from '../../internal/controller';
import type { Controller } from '../../internal/controller';
import type { DropTarget, ItemDropTarget } from '../../internal/dnd';
import { emit } from '../../internal/events';
import { directionOf } from '../../internal/navigation';
import { observeSentinel, type SentinelHandle } from '../../internal/sentinel';
import { type Scope } from '../../internal/scope';
import { projectExtension } from '../../internal/state';
import {
    Layout,
    LayoutInfo,
    Point,
    Rect,
    ScrollAnchorTracker,
    Size,
    VirtualCollection,
    type LayoutHost,
    type ScrollAnchorInfo,
    type VirtualEntry,
    type VirtualModel,
} from '../../internal/virtual';

export * from '../../internal/virtual';

/** What a host callback receives for one key. */
export interface VirtualView {
    readonly key: string;
    readonly type: string;
    /** The model entry, or `null` for a key the layout generated (skeleton cards). */
    readonly entry: VirtualEntry | null;
    readonly content: unknown;
    readonly layoutInfo: LayoutInfo;
    readonly parentKey: string | null;
    readonly level: number;
    readonly index: number;
}

export type ViewRender = (view: VirtualView, recycled: HTMLElement | null) => HTMLElement;
export type ViewUpdate = (view: VirtualView, element: HTMLElement) => void;
export type ViewDispose = (element: HTMLElement, key: string) => void;

export interface VirtualizerOptions {
    /** A layout instance, or a `Layout` subclass the renderer instantiates once. */
    layout: Layout<any> | (new (...args: never[]) => Layout<any>);
    /** Layout-specific options. Complete snapshot; omitted fields take the layout's defaults. */
    layoutOptions?: object;
    model: VirtualModel;
    render: ViewRender;
    update?: ViewUpdate;
    dispose?: ViewDispose;
    renderDropIndicator?: (target: ItemDropTarget) => HTMLElement | null;
    scrollDirection?: 'horizontal' | 'vertical' | 'both';
    /** A CSS length (`'300px'`, `'50%'`) or a number of pixels. Unset: the host's CSS sizes the root. */
    viewportWidth?: string | number | null;
    viewportHeight?: string | number | null;
    shouldObserveItemSize?: boolean;
}

export interface VirtualizerHandle extends Controller<VirtualizerOptions> {
    /** Re-read the model and reconcile. Measured sizes of unchanged entries are kept. */
    refresh(): void;
    /** Mount `key`, scroll the nearest offset that shows it, and return its element (or `null`). */
    reveal(key: string): HTMLElement | null;
    /** Replace the set of keys that stay mounted, with their ancestors, outside the visible range. */
    retain(keys: Iterable<string>): void;
    elementFor(key: string): HTMLElement | null;
    mountedKeys(): string[];
    layoutInfo(key: string): LayoutInfo | null;
    rectOf(key: string): Rect | null;
    visibleRect(): Rect;
    contentSize(): Size;
    keyAtPoint(clientX: number, clientY: number): string | null;
    dropTargetAtPoint(clientX: number, clientY: number, isValid: (target: DropTarget) => boolean): DropTarget | null;
    scrollBy(dx: number, dy: number): void;
    /** Show the drop indicator for `target` (renderDropIndicator), or hide it with `null`. */
    setDropTarget(target: ItemDropTarget | null): void;
    destroy(): void;
}

/** A pass runs at most this many synchronous times; the rest continue in the next frame (CI-8). */
const PASSES_PER_FRAME = 3;
/** Re-measurements of one key per layout generation (CI-8). */
const MEASURES_PER_KEY = 3;
const SCROLL_END_MS = 300;
const EXTEND_WITHIN_MS = 50;
const POOL_LIMIT = 16;
const CSS_LENGTH = /^-?\d+(\.\d+)?(px|%|em|rem|vw|vh)$/;

interface Mounted {
    readonly key: string;
    readonly type: string;
    readonly parentKey: string | null;
    readonly depth: number;
    readonly el: HTMLElement;
    entry: VirtualEntry | null;
    info: LayoutInfo;
}

function instantiate(value: VirtualizerOptions['layout']): Layout<any> {
    if (value instanceof Layout) return value;
    if (typeof value === 'function') return new (value as new () => Layout<any>)();
    throw new TypeError('virtualizer requires a layout instance or a Layout subclass');
}

/** Validates a complete snapshot. Refused snapshots throw and change nothing (contract section 9.3). */
export function validateVirtualizerOptions(options: VirtualizerOptions): void {
    if (!options || (typeof options.layout !== 'function' && !(options.layout instanceof Layout))) throw new TypeError('virtualizer requires a layout (P-1)');
    if (!options.model || typeof options.model.entries !== 'function') throw new TypeError('virtualizer requires a model with entries() (P-2)');
    if (typeof options.render !== 'function') throw new TypeError('virtualizer requires a render callback');
    for (const name of ['viewportWidth', 'viewportHeight'] as const) {
        const value = options[name];
        if (value === undefined || value === null) continue;
        if (typeof value === 'number') {
            if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be a finite non-negative length`);
        } else if (typeof value !== 'string' || !CSS_LENGTH.test(value)) {
            throw new RangeError(`${name} must be a CSS length`);
        }
    }
    const lo = options.layoutOptions as Record<string, unknown> | undefined;
    if (lo) {
        for (const name of ['rowSize', 'estimatedRowSize', 'headingSize', 'estimatedHeadingSize', 'loaderSize', 'gap', 'padding'] as const) {
            const value = lo[name];
            if (value === undefined || value === null) continue;
            if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new RangeError(`layoutOptions.${name} must be a finite non-negative number (P-4)`);
        }
        const thickness = lo.dropIndicatorThickness;
        if (thickness !== undefined && thickness !== null && (typeof thickness !== 'number' || !(thickness > 0))) {
            throw new RangeError('layoutOptions.dropIndicatorThickness must be positive (P-4)');
        }
    }
}

function px(value: number): string | null {
    return Number.isFinite(value) ? `${value}px` : null;
}

function lengthOf(value: string | number | null | undefined): string | null {
    if (value === undefined || value === null) return null;
    return typeof value === 'number' ? `${value}px` : value;
}

/** Attach a virtualizer to `root`, which must hold exactly one `[data-ui-part="render-region"]`. */
export function attachVirtualizer(root: HTMLElement, initial: VirtualizerOptions): VirtualizerHandle {
    validateVirtualizerOptions(initial);
    const regions = Array.from(root.querySelectorAll<HTMLElement>('[data-ui-part="render-region"]')).filter((el) => el.parentElement === root);
    if (regions.length !== 1 || !regions[0]) throw new Error(`Expected one render-region part in ${root.localName}, found ${regions.length}`);
    const region = regions[0];
    const life: LifetimeControls = lifetime(root, 'virtualizer');
    const view = root.ownerDocument.defaultView;

    let options: VirtualizerOptions = initial;
    let layoutOption: VirtualizerOptions['layout'] = initial.layout;
    let layout: Layout<any> = instantiate(initial.layout);
    let alive = true;
    let model: VirtualModel = initial.model;
    let entriesRef: readonly VirtualEntry[] | null = null;
    let collection = new VirtualCollection([]);
    let generation = 0;
    let measureGeneration = -1;
    const measured = new Map<string, number>();
    let dirty = true;
    let layoutReady = false;
    let content = new Size();
    let size = new Size();
    let visible = new Rect();
    let retained = new Set<string>();
    let persisted = new Set<string>();
    const mounted = new Map<string, Mounted>();
    let order: string[] = [];
    const pool = new Map<string, HTMLElement[]>();
    const sentinels = new Map<string, { scope: Scope; handle: SentinelHandle; requested: boolean }>();
    let frameScheduled = false;
    let scrolling = false;
    let scrollEndAt = 0;
    let scrollRelease: (() => void) | null = null;
    let velocity = new Point();
    let velocityStart = 0;
    const tracker = new ScrollAnchorTracker();
    let anchorInfo: ScrollAnchorInfo | null = null;
    let hadItemResize = false;
    let batchIncludedEdgeContent = false;
    let foreignReported = false;
    let indicator: { el: HTMLElement; target: ItemDropTarget } | null = null;
    const host: LayoutHost = {
        get collection() {
            return collection;
        },
        get visibleRect() {
            return visible;
        },
        get size() {
            return size;
        },
        isPersistedKey: (key: string) => persisted.has(key),
        keyAtPoint: (point: Point) => hitKey(point),
    };
    layout.virtualizer = host;

    const now = (): number => view?.performance.now() ?? Date.now();
    const rtl = (): boolean => directionOf(root) === 'rtl';
    const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
    const reportOnce = (error: unknown): void => {
        if (view) view.reportError(error);
        else throw error;
    };

    // ---- root and region style (functional geometry only) -------------------
    function applyRootStyle(): void {
        // A custom element is inline by default, and an inline box has no client size to scroll.
        // Only an inline root is made a block (functional geometry, restored on destroy).
        if (view?.getComputedStyle(root).display === 'inline') life.style(root, 'display', 'block');
        const direction = options.scrollDirection ?? 'both';
        life.style(root, 'overflow-x', direction === 'vertical' ? 'hidden' : 'auto');
        life.style(root, 'overflow-y', direction === 'horizontal' ? 'hidden' : 'auto');
        for (const side of ['top', 'right', 'bottom', 'left']) life.style(root, `padding-${side}`, '0');
        life.style(root, 'width', lengthOf(options.viewportWidth));
        life.style(root, 'height', lengthOf(options.viewportHeight));
    }
    life.style(region, 'position', 'relative');
    applyRootStyle();

    // ---- layout ---------------------------------------------------------------
    function layoutOptionsFor(): object {
        const own = (options.layoutOptions ?? {}) as Record<string, unknown>;
        return { ...own, direction: own.direction ?? (rtl() ? 'rtl' : 'ltr') };
    }

    function runLayout(): void {
        layout.update({
            layoutOptions: layoutOptionsFor(),
            sizeChanged: true,
            layoutOptionsChanged: true,
            itemSizeChanged: false,
            offsetChanged: false,
            widthChanged: true,
            heightChanged: true,
            contentChanged: false,
        });
        content = layout.getContentSize().copy();
        layoutReady = true;
        dirty = false;
        const orientation = (layout as unknown as { orientation?: string }).orientation === 'horizontal' ? 'horizontal' : 'vertical';
        projectExtension(life, root, 'data-ui-orientation', orientation);
    }

    // ---- scroll offset -----------------------------------------------------------
    function readSize(): Size {
        return new Size(root.clientWidth, root.clientHeight);
    }
    function readOffset(): Point {
        // In RTL the spec's offset is zero at the right edge and negative towards the left.
        return new Point(rtl() ? -root.scrollLeft : root.scrollLeft, root.scrollTop);
    }
    function writeOffset(x: number, y: number): void {
        root.scrollLeft = rtl() ? -x : x;
        root.scrollTop = y;
    }

    // ---- keys and hit testing -------------------------------------------------------
    function refreshPersisted(): void {
        const next = new Set<string>();
        for (const key of retained) {
            let cursor: string | null = key;
            while (cursor !== null && !next.has(cursor)) {
                next.add(cursor);
                cursor = collection.getItem(cursor)?.parentKey ?? null;
            }
        }
        persisted = next;
    }
    function hitKey(point: Point): string | null {
        const probe = new Rect(point.x, point.y, 1, 1);
        for (const info of layout.getVisibleLayoutInfos(probe)) {
            if (info.rect.intersects(probe)) return info.key;
        }
        return null;
    }

    // ---- element creation and placement ---------------------------------------------
    function containerFor(parentKey: string | null): HTMLElement {
        if (parentKey === null) return region;
        const parent = mounted.get(parentKey);
        if (!parent) return region;
        return parent.el.querySelector<HTMLElement>(':scope > [data-ui-part="virtual-children"]') ?? parent.el;
    }
    function viewFor(info: LayoutInfo, entry: VirtualEntry | null): VirtualView {
        return {
            key: info.key,
            type: info.type,
            entry,
            content: entry ? (entry.content ?? null) : info.content,
            layoutInfo: info,
            parentKey: info.parentKey,
            level: entry?.level ?? 0,
            index: entry?.index ?? 0,
        };
    }
    function poolKey(parentKey: string | null, type: string): string {
        return `${parentKey ?? ''}\u0000${type}`;
    }
    /** Direct nested views of `el` (inside `virtual-children` when the host supplies one). */
    function childViewElements(el: HTMLElement): HTMLElement[] {
        return Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-ui-key], :scope > [data-ui-part="virtual-children"] > [data-ui-key]'));
    }
    /**
     * The intrinsic main size of a view. The view and its nested views are cleared together, so an
     * absolutely positioned child (a table cell) reports its content, and the row grows to its tallest cell.
     * Transient: every cleared value is restored before returning.
     */
    function measureSize(el: HTMLElement, horizontal: boolean): Size {
        const prop = horizontal ? 'width' : 'height';
        const targets = [el, ...childViewElements(el)];
        const saved = targets.map((target) => target.style.getPropertyValue(prop));
        for (const target of targets) target.style.setProperty(prop, '');
        const own = new Size(el.scrollWidth, el.scrollHeight);
        let main = horizontal ? own.width : own.height;
        for (const child of targets.slice(1)) main = Math.max(main, horizontal ? child.scrollWidth : child.scrollHeight);
        targets.forEach((target, index) => {
            if (saved[index]) target.style.setProperty(prop, saved[index]);
            else target.style.removeProperty(prop);
        });
        return horizontal ? new Size(main, own.height) : new Size(own.width, main);
    }
    function positionEl(el: HTMLElement, info: LayoutInfo, parent: LayoutInfo | undefined): void {
        const relative = parent !== undefined && !(parent.allowOverflow && info.isSticky);
        const x = info.rect.x - (relative ? parent!.rect.x : 0);
        const y = info.rect.y - (relative ? parent!.rect.y : 0);
        life.style(el, 'position', info.isSticky ? 'sticky' : 'absolute');
        life.style(el, 'display', info.isSticky ? 'inline-block' : null);
        if (rtl()) {
            life.style(el, 'left', null);
            life.style(el, 'right', px(x));
        } else {
            life.style(el, 'right', null);
            life.style(el, 'left', px(x));
        }
        life.style(el, 'top', px(y));
        life.style(el, 'width', px(info.rect.width));
        life.style(el, 'height', px(info.rect.height));
        const overflow = info.allowOverflow ? 'visible' : 'hidden';
        life.style(el, 'overflow-x', overflow);
        life.style(el, 'overflow-y', overflow);
        life.style(el, 'z-index', info.zIndex !== 0 ? String(info.zIndex) : null);
        life.style(el, 'opacity', info.opacity !== 1 ? String(info.opacity) : null);
        life.style(el, 'transform', info.transform ?? null);
        life.style(el, 'contain', 'size layout style');
    }
    function position(rec: Mounted, info: LayoutInfo): void {
        const parent = info.parentKey !== null ? mounted.get(info.parentKey)?.info : undefined;
        positionEl(rec.el, info, parent);
    }

    function observeChildren(el: HTMLElement): void {
        if (!options.shouldObserveItemSize || !childObserver) return;
        for (const child of Array.from(el.children)) childObserver.observe(child);
    }
    function unobserveChildren(el: HTMLElement): void {
        if (!childObserver) return;
        for (const child of Array.from(el.children)) childObserver.unobserve(child);
    }

    function releaseSentinel(key: string): void {
        const entry = sentinels.get(key);
        if (!entry) return;
        sentinels.delete(key);
        entry.handle.destroy();
        entry.scope.destroy();
    }

    function unmountOne(rec: Mounted): void {
        mounted.delete(rec.key);
        releaseSentinel(rec.key);
        try {
            options.dispose?.(rec.el, rec.key);
        } catch (error: unknown) {
            reportOnce(error);
        }
        unobserveChildren(rec.el);
        life.restoreStyles(rec.el);
        life.restoreAttrs(rec.el);
        rec.el.remove();
        const key = poolKey(rec.parentKey, rec.type);
        const list = pool.get(key) ?? [];
        if (list.length < POOL_LIMIT) list.push(rec.el);
        pool.set(key, list);
    }

    function mountOrUpdate(info: LayoutInfo): void {
        const node = collection.getItem(info.key);
        const entry = node ? node.entry : null;
        let rec = mounted.get(info.key);
        if (rec && (rec.type !== info.type || rec.parentKey !== info.parentKey)) {
            unmountOne(rec);
            rec = undefined;
        }
        if (!rec) {
            const depth = info.parentKey === null ? 0 : (mounted.get(info.parentKey)?.depth ?? 0) + 1;
            const recycled = pool.get(poolKey(info.parentKey, info.type))?.pop() ?? null;
            let el: HTMLElement;
            try {
                el = options.render(viewFor(info, entry), recycled);
            } catch (error: unknown) {
                reportOnce(error);
                return;
            }
            if (!(el instanceof HTMLElement)) {
                reportOnce(new TypeError(`render must return an HTMLElement for key "${info.key}"`));
                return;
            }
            rec = { key: info.key, type: info.type, parentKey: info.parentKey, depth, el, entry, info };
            mounted.set(info.key, rec);
            life.attr(el, 'data-ui-key', info.key);
            const container = containerFor(info.parentKey);
            if (el.parentElement !== container) container.appendChild(el);
            if (info.type === 'loader') attachSentinel(info.key, el);
            observeChildren(el);
        } else if (rec.entry !== entry) {
            rec.entry = entry;
            try {
                options.update?.(viewFor(info, entry), rec.el);
            } catch (error: unknown) {
                reportOnce(error);
            }
        }
        rec.entry = entry;
        rec.info = info;
        position(rec, info);
    }

    function attachSentinel(key: string, el: HTMLElement): void {
        const scope = life.child(`sentinel:${key}`);
        const entry: { scope: Scope; handle: SentinelHandle; requested: boolean } = {
            scope,
            requested: false,
            handle: observeSentinel(scope, el, {
                scrollOffset: 1,
                onChange: (visibleNow) => {
                    if (!visibleNow || entry.requested || !alive) return;
                    entry.requested = true;
                    const lastRoot = collection.getLastKey() === key;
                    emit(root, 'ui-load-more', { reason: lastRoot ? 'end' : 'start' });
                },
            }),
        };
        sentinels.set(key, entry);
    }

    // ---- one reconciliation pass ----------------------------------------------------------
    function reorderDom(): void {
        const previousIn = new Map<Element, Element | null>();
        for (const key of order) {
            const rec = mounted.get(key);
            if (!rec) continue;
            const container = containerFor(rec.parentKey);
            const previous = previousIn.get(container) ?? null;
            const want = previous ? previous.nextSibling : container.firstChild;
            if (rec.el !== want) container.insertBefore(rec.el, want);
            previousIn.set(container, rec.el);
        }
    }

    /** Returns true when a measurement changed a size and another pass is needed. */
    function pass(): boolean {
        if (!alive) return false;
        const previousSize = size;
        const nextSize = readSize();
        const offset = readOffset();
        if (nextSize.width !== size.width || nextSize.height !== size.height) size = nextSize;
        const rect = new Rect(offset.x, offset.y, nextSize.width, nextSize.height);
        const oldRect = new Rect(visible.x, visible.y, previousSize.width, previousSize.height);
        if (!layoutReady || layout.shouldInvalidate(rect, oldRect)) dirty = true;
        const entries = model.entries();
        if (entries !== entriesRef) {
            entriesRef = entries;
            collection = new VirtualCollection(entries);
            generation++;
            dirty = true;
            refreshPersisted();
        }
        let anchorOffset = offset;
        if (dirty) {
            if (measureGeneration !== generation) {
                measured.clear();
                measureGeneration = generation;
            }
            // The source relayout: capture the anchor before the layout, resolve it after (ScrollAnchor.ts).
            const previousVisible = visible;
            const previousContent = content;
            anchorInfo = layout.UNSTABLE_getScrollAnchorInfo?.(options.layoutOptions) ?? null;
            const anchor = tracker.captureBeforeLayout(
                anchorInfo,
                Array.from(mounted.values(), (rec): [string, LayoutInfo] => [rec.key, layout.getLayoutInfo(rec.key) ?? rec.info]),
                visible,
            );
            runLayout();
            life.style(region, 'width', px(content.width));
            life.style(region, 'height', px(content.height));
            if (anchorInfo) {
                const target = tracker.resolveAfterLayout({
                    anchorInfo,
                    anchor,
                    previousVisibleRect: previousVisible,
                    previousContentSize: previousContent,
                    contentSize: content,
                    itemSizeChanged: hadItemResize,
                    getLayoutInfo: (key: string) => layout.getLayoutInfo(key),
                    changeIsAtEdge: !hadItemResize || batchIncludedEdgeContent,
                });
                if (target) {
                    writeOffset(target.x, target.y);
                    anchorOffset = new Point(target.x, target.y);
                }
            }
            hadItemResize = false;
            batchIncludedEdgeContent = false;
        }
        // Clamp the offset to the content (source Virtualizer.relayout).
        const maxX = Math.max(0, content.width - size.width);
        const maxY = Math.max(0, content.height - size.height);
        const x = clamp(anchorOffset.x, 0, maxX);
        const y = clamp(anchorOffset.y, 0, maxY);
        if (x !== anchorOffset.x || y !== anchorOffset.y) writeOffset(x, y);
        visible = new Rect(x, y, size.width, size.height);
        // Velocity for overscan (source OverscanManager.setVisibleRect).
        const time = now();
        const elapsed = time - velocityStart;
        if (elapsed < 500 && elapsed > 0) {
            if (x !== offset.x || y !== offset.y) {
                velocity = new Point(x - (offset.x), y - (offset.y));
            }
        }
        velocityStart = time;

        const overscan = new Rect(visible.x, visible.y, visible.width, visible.height);
        const extraY = visible.height / 3;
        overscan.height += extraY;
        if (velocity.y < 0) overscan.y -= extraY;
        const extraX = visible.width / 3;
        overscan.width += extraX;
        if (velocity.x < 0) overscan.x -= extraX;

        const desired = new Map<string, LayoutInfo>();
        const ordered: LayoutInfo[] = [];
        for (const info of layout.getVisibleLayoutInfos(overscan)) {
            if (!desired.has(info.key)) {
                desired.set(info.key, info);
                ordered.push(info);
            }
        }
        for (const key of persisted) {
            if (desired.has(key)) continue;
            const chain: string[] = [];
            let cursor: string | null = key;
            while (cursor !== null) {
                chain.unshift(cursor);
                cursor = collection.getItem(cursor)?.parentKey ?? null;
            }
            for (const link of chain) {
                if (desired.has(link)) continue;
                const info = layout.getLayoutInfo(link);
                if (info) {
                    desired.set(link, info);
                    ordered.push(info);
                }
            }
        }
        for (const rec of Array.from(mounted.values()).sort((a, b) => b.depth - a.depth)) {
            if (!desired.has(rec.key)) unmountOne(rec);
        }
        for (const info of ordered) mountOrUpdate(info);
        order = ordered.map((info) => info.key);
        if (!foreignReported) {
            const own = new Set<Element>(Array.from(mounted.values(), (rec) => rec.el));
            if (indicator) own.add(indicator.el);
            if (Array.from(region.children).some((child) => !own.has(child))) {
                foreignReported = true;
                reportOnce(new Error(`virtualizer render region of ${root.localName} contains an element it did not mount`));
            }
        }
        if (indicator) {
            const info = layout.getDropTargetLayoutInfo?.(indicator.target);
            if (info) positionEl(indicator.el, info, undefined);
        }

        // Measure estimated items and apply real sizes to the layout.
        const horizontal = (layout as unknown as { orientation?: string }).orientation === 'horizontal';
        let changed = false;
        for (const rec of Array.from(mounted.values())) {
            if (!rec.info.estimatedSize || rec.el.getClientRects().length === 0) continue;
            const count = measured.get(rec.key) ?? 0;
            if (count >= MEASURES_PER_KEY) continue;
            measured.set(rec.key, count + 1);
            const real = measureSize(rec.el, horizontal);
            if (layout.updateItemSize?.(rec.key, real)) {
                changed = true;
                hadItemResize = true;
                batchIncludedEdgeContent = batchIncludedEdgeContent || (anchorInfo?.isEdgeContent?.(rec.key) ?? true);
            }
        }
        if (changed) dirty = true;
        if (!scrolling) reorderDom();
        if (changed) return true;
        return false;
    }

    /** Runs up to PASSES_PER_FRAME passes now, then continues in the next frame when measurement still changes. */
    function settleNow(): void {
        let again = false;
        for (let i = 0; i < PASSES_PER_FRAME && alive; i++) {
            again = pass();
            if (!again) break;
        }
        if (again && alive) scheduleFrame();
    }

    function scheduleFrame(): void {
        if (frameScheduled || !alive) return;
        frameScheduled = true;
        life.frame(() => {
            frameScheduled = false;
            if (alive) settleNow();
        });
    }

    // ---- observers and listeners -----------------------------------------------------
    const rootObserver = new ResizeObserver(() => scheduleFrame());
    life.observe(rootObserver);
    rootObserver.observe(root);
    const childObserver = new ResizeObserver(() => scheduleFrame());
    life.observe(childObserver);
    life.listen(root, 'scroll', () => {
        if (!alive) return;
        const at = now();
        if (!scrolling) {
            scrolling = true;
            scrollEndAt = at + SCROLL_END_MS;
            scheduleScrollEnd();
        } else if (scrollEndAt <= at + EXTEND_WITHIN_MS) {
            scrollEndAt = at + SCROLL_END_MS;
            scheduleScrollEnd();
        }
        settleNow();
    }, { passive: true });

    function scheduleScrollEnd(): void {
        scrollRelease?.();
        const delay = Math.max(0, scrollEndAt - now());
        scrollRelease = life.timeout(() => {
            scrollRelease = null;
            scrolling = false;
            if (alive) {
                reorderDom();
            }
        }, delay);
    }

    // ---- handle ------------------------------------------------------------------------
    function accept(next: VirtualizerOptions): void {
        const previousLayoutOption = layoutOption;
        options = next;
        model = next.model;
        if (next.layout !== previousLayoutOption) {
            layout.virtualizer = null;
            layout = instantiate(next.layout);
            layout.virtualizer = host;
            layoutOption = next.layout;
            generation++;
            tracker.reset();
        }
        entriesRef = null;
        dirty = true;
        applyRootStyle();
        settleNow();
    }

    const handle: VirtualizerHandle = {
        update(next) {
            if (!alive) return;
            validateVirtualizerOptions(next);
            accept(next);
        },
        refresh() {
            if (!alive) return;
            entriesRef = null;
            dirty = true;
            settleNow();
        },
        reveal(key: string) {
            if (!alive) return null;
            for (let i = 0; i < PASSES_PER_FRAME; i++) {
                const info = layout.getLayoutInfo(key);
                if (!info) return null;
                const r = info.rect;
                let nx = visible.x;
                let ny = visible.y;
                if (r.y < visible.y) ny = r.y;
                else if (r.maxY > visible.y + size.height) ny = r.maxY - size.height;
                if (r.x < visible.x) nx = r.x;
                else if (r.maxX > visible.x + size.width) nx = r.maxX - size.width;
                nx = clamp(nx, 0, Math.max(0, content.width - size.width));
                ny = clamp(ny, 0, Math.max(0, content.height - size.height));
                if (nx === visible.x && ny === visible.y) break;
                writeOffset(nx, ny);
                pass();
            }
            return handle.elementFor(key);
        },
        retain(keys) {
            if (!alive) return;
            retained = new Set(keys);
            refreshPersisted();
            settleNow();
        },
        elementFor(key) {
            return mounted.get(key)?.el ?? null;
        },
        mountedKeys() {
            return order.filter((key) => mounted.has(key));
        },
        layoutInfo(key) {
            return layout.getLayoutInfo(key)?.copy() ?? null;
        },
        rectOf(key) {
            return layout.getLayoutInfo(key)?.rect.copy() ?? null;
        },
        visibleRect() {
            return visible.copy();
        },
        contentSize() {
            return content.copy();
        },
        keyAtPoint(clientX, clientY) {
            const box = root.getBoundingClientRect();
            const x = clientX - box.left - root.clientLeft + visible.x;
            const y = clientY - box.top - root.clientTop + visible.y;
            return hitKey(new Point(x, y));
        },
        dropTargetAtPoint(clientX, clientY, isValid) {
            if (!alive || !layout.getDropTargetFromPoint) return null;
            const box = root.getBoundingClientRect();
            const x = clientX - box.left - root.clientLeft;
            const y = clientY - box.top - root.clientTop;
            return layout.getDropTargetFromPoint(x, y, isValid);
        },
        scrollBy(dx, dy) {
            if (!alive) return;
            writeOffset(visible.x + dx, visible.y + dy);
            settleNow();
        },
        setDropTarget(target) {
            if (!alive) return;
            if (indicator) {
                life.restoreStyles(indicator.el);
                indicator.el.remove();
                indicator = null;
            }
            if (!target || !options.renderDropIndicator) return;
            const el = options.renderDropIndicator(target);
            if (!el) return;
            region.appendChild(el);
            indicator = { el, target };
            settleNow();
        },
        destroy() {
            if (!alive) return;
            alive = false;
            scrollRelease?.();
            scrollRelease = null;
            for (const rec of Array.from(mounted.values()).sort((a, b) => b.depth - a.depth)) unmountOne(rec);
            for (const key of Array.from(sentinels.keys())) releaseSentinel(key);
            if (indicator) {
                life.restoreStyles(indicator.el);
                indicator.el.remove();
                indicator = null;
            }
            layout.virtualizer = null;
            life.destroy();
        },
    };

    // First pass: synchronous, so the element is ready once attached.
    settleNow();
    return handle;
}
