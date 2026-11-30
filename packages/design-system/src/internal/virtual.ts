/**
 * Virtual layout (contract `virtualizer`, revision 1): the geometry classes,
 * the layout protocol and the four built-in layouts. Ported from the pinned
 * React Aria Stately layouts (aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2):
 * `virtualizer/{Point,Size,Rect,LayoutInfo,Layout}.ts`, `layout/ListLayout.ts`,
 * `layout/GridLayout.ts`, `layout/WaterfallLayout.ts`, `layout/TableLayout.ts`.
 *
 * Nothing here touches the DOM at the top level, so the module is importable
 * without a document. The renderer (behaviours/virtualizer) owns every node.
 *
 * Deliberate differences are recorded in the contract (SD-n). The largest is
 * that `ListLayout` and `TableLayout` rebuild their whole layout on each update
 * from remembered sizes instead of building lazily (SD-26). Positions are the
 * same; only the cost differs.
 */
import { CollectionError, type CollectionSourceEntry } from './collection';
import type { DropTarget, ItemDropTarget, RootDropTarget } from './dnd';

// ---------------------------------------------------------------------------
// Geometry (virtualizer/Point.ts, Size.ts, Rect.ts)
// ---------------------------------------------------------------------------

export class Point {
    x: number;
    y: number;
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
    copy(): Point {
        return new Point(this.x, this.y);
    }
    equals(point: Point): boolean {
        return this.x === point.x && this.y === point.y;
    }
    isOrigin(): boolean {
        return this.x === 0 && this.y === 0;
    }
}

export class Size {
    width: number;
    height: number;
    constructor(width = 0, height = 0) {
        this.width = Math.max(width, 0);
        this.height = Math.max(height, 0);
    }
    get area(): number {
        return this.width * this.height;
    }
    copy(): Size {
        return new Size(this.width, this.height);
    }
    equals(other: Size): boolean {
        return this.width === other.width && this.height === other.height;
    }
}

export type RectCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export class Rect {
    x: number;
    y: number;
    width: number;
    height: number;
    constructor(x = 0, y = 0, width = 0, height = 0) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
    }
    get maxX(): number {
        return this.x + this.width;
    }
    get maxY(): number {
        return this.y + this.height;
    }
    get area(): number {
        return this.width * this.height;
    }
    get topLeft(): Point {
        return new Point(this.x, this.y);
    }
    get topRight(): Point {
        return new Point(this.maxX, this.y);
    }
    get bottomLeft(): Point {
        return new Point(this.x, this.maxY);
    }
    get bottomRight(): Point {
        return new Point(this.maxX, this.maxY);
    }
    /** Inclusive edges; a zero-area rectangle intersects nothing (source, without its test branch). */
    intersects(rect: Rect): boolean {
        return this.area > 0 && rect.area > 0 && this.x <= rect.x + rect.width && rect.x <= this.x + this.width && this.y <= rect.y + rect.height && rect.y <= this.y + this.height;
    }
    containsRect(rect: Rect): boolean {
        return this.x <= rect.x && this.y <= rect.y && this.maxX >= rect.maxX && this.maxY >= rect.maxY;
    }
    containsPoint(point: Point): boolean {
        return this.x <= point.x && this.y <= point.y && this.maxX >= point.x && this.maxY >= point.y;
    }
    getCornerInRect(rect: Rect): RectCorner | null {
        for (const key of ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const) {
            if (rect.containsPoint(this[key])) return key;
        }
        return null;
    }
    equals(rect: Rect): boolean {
        return rect.x === this.x && rect.y === this.y && rect.width === this.width && rect.height === this.height;
    }
    pointEquals(point: Point | Rect): boolean {
        return this.x === point.x && this.y === point.y;
    }
    sizeEquals(size: Size | Rect): boolean {
        return this.width === size.width && this.height === size.height;
    }
    union(other: Rect): Rect {
        const x = Math.min(this.x, other.x);
        const y = Math.min(this.y, other.y);
        return new Rect(x, y, Math.max(this.maxX, other.maxX) - x, Math.max(this.maxY, other.maxY) - y);
    }
    intersection(other: Rect): Rect {
        if (!this.intersects(other)) return new Rect(0, 0, 0, 0);
        const x = Math.max(this.x, other.x);
        const y = Math.max(this.y, other.y);
        return new Rect(x, y, Math.min(this.maxX, other.maxX) - x, Math.min(this.maxY, other.maxY) - y);
    }
    copy(): Rect {
        return new Rect(this.x, this.y, this.width, this.height);
    }
}

// ---------------------------------------------------------------------------
// LayoutInfo (virtualizer/LayoutInfo.ts)
// ---------------------------------------------------------------------------

export class LayoutInfo {
    type: string;
    key: string;
    parentKey: string | null;
    content: unknown;
    rect: Rect;
    estimatedSize: boolean;
    isSticky: boolean;
    opacity: number;
    transform: string | null;
    zIndex: number;
    allowOverflow: boolean;
    constructor(type: string, key: string, rect: Rect) {
        this.type = type;
        this.key = key;
        this.parentKey = null;
        this.content = null;
        this.rect = rect;
        this.estimatedSize = false;
        this.isSticky = false;
        this.opacity = 1;
        this.transform = null;
        this.zIndex = 0;
        this.allowOverflow = false;
    }
    copy(): LayoutInfo {
        const next = new LayoutInfo(this.type, this.key, this.rect.copy());
        next.estimatedSize = this.estimatedSize;
        next.opacity = this.opacity;
        next.transform = this.transform;
        next.parentKey = this.parentKey;
        next.content = this.content;
        next.isSticky = this.isSticky;
        next.zIndex = this.zIndex;
        next.allowOverflow = this.allowOverflow;
        return next;
    }
}

// ---------------------------------------------------------------------------
// Model: entries, nodes and the ordered collection the layouts read
// ---------------------------------------------------------------------------

/** One entry of the virtualised model, mounted or not (contract section 4.1). */
export interface VirtualEntry extends CollectionSourceEntry {
    readonly type: string;
    readonly parentKey: string | null;
    readonly level: number;
    readonly index: number;
    readonly isLoading?: boolean;
    readonly colIndex?: number;
    readonly colSpan?: number;
    readonly content?: unknown;
}

export interface VirtualModel {
    entries(): readonly VirtualEntry[];
}

export interface VirtualNode {
    readonly key: string;
    readonly type: string;
    readonly parentKey: string | null;
    readonly level: number;
    readonly index: number;
    readonly isLoading: boolean;
    readonly colIndex: number;
    readonly colSpan: number;
    readonly content: unknown;
    readonly entry: VirtualEntry;
    readonly children: VirtualNode[];
}

/**
 * The entries as a tree plus a depth-first order. Layouts read it through the
 * same method names the source collection offers (getItem, getKeyBefore,
 * getKeyAfter, getFirstKey, getLastKey, size) so the arithmetic ports directly.
 * `size` counts root nodes (the source's collection size for items).
 */
export class VirtualCollection {
    readonly roots: VirtualNode[] = [];
    readonly flat: string[] = [];
    private readonly byKey = new Map<string, VirtualNode>();

    constructor(entries: readonly VirtualEntry[]) {
        const seen = new Set<string>();
        const nodes = new Map<string, VirtualNode>();
        for (const entry of entries) {
            if (typeof entry.key !== 'string' || entry.key === '') throw new CollectionError('virtual entry requires a non-empty string key');
            if (seen.has(entry.key)) throw new CollectionError(`virtual entry has duplicate key "${entry.key}"`);
            seen.add(entry.key);
            const node = {
                key: entry.key,
                type: entry.type,
                parentKey: entry.parentKey,
                level: entry.level,
                index: entry.index,
                isLoading: entry.isLoading === true,
                colIndex: entry.colIndex ?? 0,
                colSpan: entry.colSpan ?? 1,
                content: entry.content ?? null,
                entry,
                children: [] as VirtualNode[],
            };
            nodes.set(entry.key, node);
        }
        for (const node of nodes.values()) {
            if (node.parentKey === null) continue;
            const parent = nodes.get(node.parentKey);
            if (!parent) throw new CollectionError(`virtual entry "${node.key}" has an unknown parent "${node.parentKey}"`);
            parent.children.push(node);
        }
        for (const node of nodes.values()) {
            if (node.parentKey === null) this.roots.push(node);
        }
        const visit = (node: VirtualNode): void => {
            this.byKey.set(node.key, node);
            this.flat.push(node.key);
            for (const child of node.children) visit(child);
        };
        for (const root of this.roots) visit(root);
    }

    get size(): number {
        return this.roots.length;
    }
    getItem(key: string): VirtualNode | undefined {
        return this.byKey.get(key);
    }
    getKeys(): readonly string[] {
        return this.flat;
    }
    getKeyBefore(key: string): string | null {
        const index = this.flat.indexOf(key);
        return index > 0 ? (this.flat[index - 1] ?? null) : null;
    }
    getKeyAfter(key: string): string | null {
        const index = this.flat.indexOf(key);
        return index !== -1 && index < this.flat.length - 1 ? (this.flat[index + 1] ?? null) : null;
    }
    getFirstKey(): string | null {
        return this.roots[0]?.key ?? null;
    }
    getLastKey(): string | null {
        return this.roots[this.roots.length - 1]?.key ?? null;
    }
    [Symbol.iterator](): Iterator<VirtualNode> {
        return this.roots[Symbol.iterator]();
    }
}

// ---------------------------------------------------------------------------
// Layout protocol (virtualizer/Layout.ts, types.ts)
// ---------------------------------------------------------------------------

export interface InvalidationContext<O = unknown> {
    contentChanged?: boolean;
    offsetChanged?: boolean;
    sizeChanged?: boolean;
    widthChanged?: boolean;
    heightChanged?: boolean;
    itemSizeChanged?: boolean;
    layoutOptionsChanged?: boolean;
    layoutOptions?: O;
}

/** What the renderer exposes to a layout while it is attached. */
export interface LayoutHost {
    readonly collection: VirtualCollection;
    readonly visibleRect: Rect;
    readonly size: Size;
    isPersistedKey(key: string): boolean;
    keyAtPoint(point: Point): string | null;
}

/** The layout protocol. Built-in layouts and host layouts implement the same members. */
export abstract class Layout<O = any> {
    /** The renderer the layout is attached to, or `null` once replaced. */
    virtualizer: LayoutHost | null = null;

    abstract getVisibleLayoutInfos(rect: Rect): LayoutInfo[];
    abstract getLayoutInfo(key: string): LayoutInfo | null;
    abstract getContentSize(): Size;

    shouldInvalidate(newRect: Rect, oldRect: Rect): boolean {
        return newRect.width !== oldRect.width || newRect.height !== oldRect.height;
    }
    shouldInvalidateLayoutOptions(newOptions: O, oldOptions: O): boolean {
        return newOptions !== oldOptions;
    }
    update(_context: InvalidationContext<O>): void {}
    updateItemSize?(key: string, size: Size): boolean;
    getDropTargetLayoutInfo?(target: ItemDropTarget): LayoutInfo;
    getDropTargetFromPoint?(x: number, y: number, isValidDropTarget: (target: DropTarget) => boolean): DropTarget | null;
    /** Source's `UNSTABLE_getScrollAnchorInfo`, kept as an optional protocol method (amendment A-3). */
    UNSTABLE_getScrollAnchorInfo?(layoutOptions: O | undefined): ScrollAnchorInfo | null;

    getItemRect(key: string): Rect | null {
        return this.getLayoutInfo(key)?.rect ?? null;
    }
    getVisibleRect(): Rect {
        return this.virtualizer!.visibleRect;
    }
}

export interface ScrollAnchorInfo {
    edge: 'start' | 'end';
    axis: 'x' | 'y';
    threshold: number;
    isAnchorable?: (layoutInfo: LayoutInfo) => boolean;
    isEdgeContent?: (key: string) => boolean;
}

export type Orientation = 'horizontal' | 'vertical';

interface TreeInfo {
    readonly info: LayoutInfo;
    readonly children: TreeInfo[];
}

/** Shared bookkeeping for layouts that build every item. */
abstract class BuildingLayout<O extends object> extends Layout<O> {
    protected readonly own: O;
    protected infos = new Map<string, LayoutInfo>();
    protected tree: TreeInfo[] = [];
    protected contentSize = new Size();
    /** Last measured or built size per key, kept across updates (source `layoutNodes`). */
    protected memory = new Map<string, { entry: VirtualEntry; width: number; height: number; estimated: boolean }>();

    constructor(options: O) {
        super();
        this.own = options;
    }

    protected effective(context: InvalidationContext<O>): O {
        return { ...this.own, ...(context.layoutOptions ?? {}) } as O;
    }

    getLayoutInfo(key: string): LayoutInfo | null {
        return this.infos.get(key) ?? null;
    }
    getContentSize(): Size {
        return this.contentSize;
    }
    getVisibleLayoutInfos(rect: Rect): LayoutInfo[] {
        const out: LayoutInfo[] = [];
        const visit = (nodes: TreeInfo[]): void => {
            for (const node of nodes) {
                if (this.isVisible(node.info, rect)) {
                    out.push(node.info);
                    visit(node.children);
                }
            }
        };
        visit(this.tree);
        return out;
    }
    protected isVisible(info: LayoutInfo, rect: Rect): boolean {
        return info.rect.intersects(rect) || info.isSticky || info.type === 'header' || info.type === 'loader' || !!this.virtualizer?.isPersistedKey(info.key);
    }
}

// ---------------------------------------------------------------------------
// ListLayout (layout/ListLayout.ts)
// ---------------------------------------------------------------------------

export interface ListLayoutOptions {
    orientation?: Orientation;
    rowSize?: number;
    estimatedRowSize?: number;
    headingSize?: number;
    estimatedHeadingSize?: number;
    loaderSize?: number;
    dropIndicatorThickness?: number;
    gap?: number;
    padding?: number;
}

const DEFAULT_HEIGHT = 48;

export class ListLayout<O extends ListLayoutOptions = ListLayoutOptions> extends BuildingLayout<O> {
    protected orientation: Orientation = 'vertical';
    protected rowSize: number | null = null;
    protected estimatedRowSize: number | null = null;
    protected headingSize: number | null = null;
    protected estimatedHeadingSize: number | null = null;
    protected loaderSize: number | null = null;
    protected dropIndicatorThickness = 2;
    protected gap = 0;
    protected padding = 0;

    constructor(options: O = {} as O) {
        super(options);
        this.resolve(this.own);
    }

    protected resolve(o: ListLayoutOptions): void {
        this.orientation = o.orientation ?? 'vertical';
        this.rowSize = o.rowSize ?? null;
        this.estimatedRowSize = o.estimatedRowSize ?? null;
        this.headingSize = o.headingSize ?? null;
        this.estimatedHeadingSize = o.estimatedHeadingSize ?? null;
        this.loaderSize = o.loaderSize ?? null;
        this.dropIndicatorThickness = o.dropIndicatorThickness || 2;
        this.gap = o.gap || 0;
        this.padding = o.padding || 0;
    }

    shouldInvalidateLayoutOptions(next: O, prev: O): boolean {
        return (
            next.rowSize !== prev.rowSize ||
            next.orientation !== prev.orientation ||
            next.estimatedRowSize !== prev.estimatedRowSize ||
            next.headingSize !== prev.headingSize ||
            next.estimatedHeadingSize !== prev.estimatedHeadingSize ||
            next.loaderSize !== prev.loaderSize ||
            next.dropIndicatorThickness !== prev.dropIndicatorThickness ||
            next.gap !== prev.gap ||
            next.padding !== prev.padding
        );
    }

    update(context: InvalidationContext<O>): void {
        this.resolve(this.effective(context));
        this.build();
    }

    protected get horizontal(): boolean {
        return this.orientation === 'horizontal';
    }

    /** Main-axis lengths of the viewport and the cross-axis length. */
    protected viewportMain(): number {
        return this.horizontal ? this.virtualizer!.size.width : this.virtualizer!.size.height;
    }
    protected viewportCross(): number {
        return this.horizontal ? this.virtualizer!.size.height : this.virtualizer!.size.width;
    }
    /** Rectangle from main position, main size, cross position and cross size. */
    protected rectOf(main: number, mainSize: number, cross: number, crossSize: number): Rect {
        return this.horizontal ? new Rect(main, cross, mainSize, crossSize) : new Rect(cross, main, crossSize, mainSize);
    }

    protected build(): void {
        const collection = this.virtualizer!.collection;
        const empty = collection.size === 0;
        const pad = this.padding;
        this.infos = new Map();
        const nextMemory = new Map<string, { entry: VirtualEntry; width: number; height: number; estimated: boolean }>();
        this.tree = [];
        let offset = empty ? 0 : pad;
        for (const root of collection) {
            const built = this.buildNode(root, offset, pad, null, nextMemory);
            this.tree.push(built);
            offset = built.info.rect[this.horizontal ? 'maxX' : 'maxY'] + this.gap;
        }
        offset = Math.max(offset - this.gap, 0);
        offset += empty ? 0 : pad;
        this.contentSize = this.horizontal ? new Size(offset, this.virtualizer!.size.height) : new Size(this.virtualizer!.size.width, offset);
        this.memory = nextMemory;
    }

    /** Builds one node at main position `main` and cross position `cross`. */
    protected buildNode(node: VirtualNode, main: number, cross: number, parentKey: string | null, out: Map<string, { entry: VirtualEntry; width: number; height: number; estimated: boolean }>): TreeInfo {
        const pad = this.padding;
        const crossSize = this.viewportCross() - pad - cross;
        let info: LayoutInfo;
        const children: TreeInfo[] = [];
        if (node.type === 'section') {
            let offset = main;
            for (const child of node.children) {
                const built = this.buildNode(child, offset, cross, node.key, out);
                children.push(built);
                offset = built.info.rect[this.horizontal ? 'maxX' : 'maxY'] + this.gap;
            }
            offset -= this.gap;
            info = new LayoutInfo('section', node.key, this.rectOf(main, offset - main, cross, crossSize));
        } else if (node.type === 'loader') {
            const size = node.isLoading ? (this.loaderSize ?? this.rowSize ?? this.estimatedRowSize ?? DEFAULT_HEIGHT) : 0;
            info = new LayoutInfo('loader', node.key, this.rectOf(main, size, cross, crossSize));
        } else if (node.type === 'header') {
            const prev = this.memory.get(node.key);
            let size = this.headingSize;
            let estimated = false;
            if (size == null) {
                if (prev) {
                    size = prev.height;
                    estimated = prev.width !== crossSize || prev.entry !== node.entry || prev.estimated;
                } else {
                    size = this.estimatedHeadingSize ?? DEFAULT_HEIGHT;
                    estimated = true;
                }
            }
            info = new LayoutInfo('header', node.key, this.rectOf(main, size, cross, crossSize));
            info.estimatedSize = estimated;
        } else {
            const prev = this.memory.get(node.key);
            let size = this.rowSize;
            let estimated = false;
            if (size == null) {
                if (prev) {
                    size = prev.height;
                    estimated = prev.width !== crossSize || prev.entry !== node.entry || prev.estimated;
                } else {
                    size = this.estimatedRowSize ?? DEFAULT_HEIGHT;
                    estimated = true;
                }
            }
            info = new LayoutInfo(node.type, node.key, this.rectOf(main, size, cross, crossSize));
            info.estimatedSize = estimated;
        }
        info.parentKey = parentKey;
        info.allowOverflow = true;
        info.content = node.content;
        this.infos.set(node.key, info);
        out.set(node.key, { entry: node.entry, width: crossSize, height: info.rect[this.horizontal ? 'width' : 'height'], estimated: info.estimatedSize });
        return { info, children };
    }

    updateItemSize(key: string, size: Size): boolean {
        const info = this.infos.get(key);
        if (!info) return false;
        const main = this.horizontal ? size.width : size.height;
        const prop = this.horizontal ? 'width' : 'height';
        const memory = this.memory.get(key);
        if (memory) memory.estimated = false;
        info.estimatedSize = false;
        if (info.rect[prop] === main) return false;
        // Update the shared info in place: the tree and the map hold the same object.
        // Later rows move on the next update(), as in the source.
        info.rect[prop] = main;
        if (memory) memory.height = main;
        return true;
    }

    getDropTargetFromPoint(pointX: number, pointY: number, isValidDropTarget: (target: DropTarget) => boolean): DropTarget | null {
        const host = this.virtualizer!;
        const x = pointX + host.visibleRect.x;
        const y = pointY + host.visibleRect.y;
        const gap = this.gap;
        const horizontal = this.horizontal;
        const searchRect = horizontal ? new Rect(Math.max(0, x - gap), y, Math.max(1, gap * 2), 1) : new Rect(x, Math.max(0, y - gap), 1, Math.max(1, gap * 2));
        const candidates = this.getVisibleLayoutInfos(searchRect);
        let key: string | null = null;
        let minDistance = Infinity;
        for (const candidate of candidates) {
            if (!candidate.rect.intersects(searchRect)) continue;
            const position = horizontal ? x : y;
            const start = horizontal ? candidate.rect.x : candidate.rect.y;
            const end = horizontal ? candidate.rect.maxX : candidate.rect.maxY;
            const dist = Math.min(Math.abs(start - position), Math.abs(end - position));
            if (dist < minDistance) {
                minDistance = dist;
                key = candidate.key;
            }
        }
        if (key == null || host.collection.size === 0) return { type: 'root' } satisfies RootDropTarget;
        const info = this.getLayoutInfo(key);
        if (!info) return null;
        const rect = info.rect;
        const position = horizontal ? x : y;
        const start = horizontal ? rect.x : rect.y;
        const end = horizontal ? rect.maxX : rect.maxY;
        const size = horizontal ? rect.width : rect.height;
        const target: ItemDropTarget = { type: 'item', key: info.key, dropPosition: 'on' };
        const at = (dropPosition: 'before' | 'after' | 'on'): ItemDropTarget => ({ ...target, dropPosition });
        if (!isValidDropTarget(target)) {
            if (position <= start + size / 2 && isValidDropTarget(at('before'))) return at('before');
            if (isValidDropTarget(at('after'))) return at('after');
            return target;
        }
        if (position <= start + 10 && isValidDropTarget(at('before'))) return at('before');
        if (position >= end - 10 && isValidDropTarget(at('after'))) return at('after');
        return target;
    }

    getDropTargetLayoutInfo(target: ItemDropTarget): LayoutInfo {
        let info = this.getLayoutInfo(target.key)!;
        const t = this.dropIndicatorThickness;
        let rect: Rect;
        if (target.dropPosition === 'before') {
            rect = this.horizontal
                ? new Rect(Math.max(0, info.rect.x - t / 2), info.rect.y, t, info.rect.height)
                : new Rect(info.rect.x, Math.max(0, info.rect.y - t / 2), info.rect.width, t);
        } else if (target.dropPosition === 'after') {
            const targetNode = this.virtualizer!.collection.getItem(target.key);
            if (targetNode) {
                const level = targetNode.level;
                let current = this.virtualizer!.collection.getKeyAfter(target.key);
                while (current != null) {
                    const node = this.virtualizer!.collection.getItem(current);
                    if (!node || node.level <= level) break;
                    info = this.getLayoutInfo(current) || info;
                    current = this.virtualizer!.collection.getKeyAfter(current);
                }
            }
            rect = this.horizontal
                ? new Rect(info.rect.maxX - t / 2, info.rect.y, t, info.rect.height)
                : new Rect(info.rect.x, info.rect.maxY - t / 2, info.rect.width, t);
        } else {
            rect = info.rect;
        }
        return new LayoutInfo('dropIndicator', `${target.key}:${target.dropPosition}`, rect);
    }
}

// ---------------------------------------------------------------------------
// GridLayout (layout/GridLayout.ts)
// ---------------------------------------------------------------------------

export interface GridLayoutOptions {
    minItemSize?: Size;
    maxItemSize?: Size;
    preserveAspectRatio?: boolean;
    minSpace?: Size;
    maxHorizontalSpace?: number;
    maxColumns?: number;
    dropIndicatorThickness?: number;
    loaderHeight?: number;
    direction?: 'ltr' | 'rtl';
}

export class GridLayout<O extends GridLayoutOptions = GridLayoutOptions> extends BuildingLayout<O> {
    protected gap: Size = new Size(18, 18);
    protected dropIndicatorThickness = 2;
    protected numColumns = 0;
    protected direction: 'ltr' | 'rtl' = 'ltr';
    private margin = 0;

    constructor(options: O = {} as O) {
        super(options);
    }

    shouldInvalidateLayoutOptions(next: O, prev: O): boolean {
        const same = (a: Size | undefined, b: Size | undefined, fallback: Size): boolean => (a ?? fallback).equals(b ?? fallback);
        return (
            next.maxColumns !== prev.maxColumns ||
            next.dropIndicatorThickness !== prev.dropIndicatorThickness ||
            next.preserveAspectRatio !== prev.preserveAspectRatio ||
            !same(next.minItemSize, prev.minItemSize, new Size(200, 200)) ||
            !same(next.maxItemSize, prev.maxItemSize, new Size(Infinity, Infinity)) ||
            !same(next.minSpace, prev.minSpace, new Size(18, 18)) ||
            next.maxHorizontalSpace !== prev.maxHorizontalSpace ||
            next.loaderHeight !== prev.loaderHeight ||
            next.direction !== prev.direction
        );
    }

    update(context: InvalidationContext<O>): void {
        const o = this.effective(context);
        const minItemSize = o.minItemSize ?? new Size(200, 200);
        const maxItemSize = o.maxItemSize ?? new Size(Infinity, Infinity);
        const preserveAspectRatio = o.preserveAspectRatio ?? false;
        const minSpace = o.minSpace ?? new Size(18, 18);
        const maxHorizontalSpace = o.maxHorizontalSpace ?? Infinity;
        const maxColumns = o.maxColumns ?? Infinity;
        this.dropIndicatorThickness = o.dropIndicatorThickness ?? 2;
        let loaderHeight = o.loaderHeight ?? 48;
        this.direction = o.direction ?? 'ltr';
        const host = this.virtualizer!;
        const virtualizerWidth = host.size.width;
        const maxItemWidth = Math.min(maxItemSize.width, virtualizerWidth);
        const maxItemHeight = Number.isFinite(maxItemSize.height) ? maxItemSize.height : Math.floor((minItemSize.height / minItemSize.width) * maxItemWidth);
        const columns = Math.floor(virtualizerWidth / (minItemSize.width + minSpace.width));
        const numColumns = Math.max(1, Math.min(maxColumns, columns));
        this.numColumns = numColumns;
        const width = virtualizerWidth - minSpace.width * Math.max(0, numColumns);
        let itemWidth = Math.floor(width / numColumns);
        itemWidth = Math.max(minItemSize.width, Math.min(maxItemWidth, itemWidth));
        const t = (itemWidth - minItemSize.width) / Math.max(1, maxItemWidth - minItemSize.width);
        let itemHeight = minItemSize.height + Math.floor((maxItemHeight - minItemSize.height) * t);
        itemHeight = Math.max(minItemSize.height, Math.min(maxItemHeight, itemHeight));
        const horizontalSpacing = Math.min(Math.max(maxHorizontalSpace, minSpace.width), Math.floor((virtualizerWidth - numColumns * itemWidth) / (numColumns + 1)));
        this.gap = new Size(horizontalSpacing, minSpace.height);
        this.margin = Math.floor((virtualizerWidth - numColumns * itemWidth - horizontalSpacing * (numColumns + 1)) / 2);

        const nodes = host.collection.roots;
        let collectionSize = host.collection.size;
        // A skeleton within the last two items adds one row for the skeletons.
        for (let i = nodes.length - 1, n = 0; i >= 0 && n < 2; i--, n++) {
            if (nodes[i]?.type === 'skeleton') {
                collectionSize++;
                break;
            }
        }
        let rows = Math.ceil(collectionSize / numColumns);
        let next = 0;
        let y = rows > 0 ? minSpace.height : 0;
        const previous = this.infos;
        const infos = new Map<string, LayoutInfo>();
        let skeleton: VirtualNode | null = null;
        let skeletonCount = 0;
        for (let row = 0; row < rows; row++) {
            let maxHeight = 0;
            const rowInfos: LayoutInfo[] = [];
            for (let col = 0; col < numColumns; col++) {
                const node: VirtualNode | undefined = skeleton ?? nodes[next++];
                if (!node) break;
                if (node.type === 'loader') continue;
                if (node.type === 'skeleton') skeleton = node;
                const key = skeleton ? `${skeleton.key}-${skeletonCount++}` : node.key;
                const old = previous.get(key);
                const content = skeleton ? (old && (old.content as { key?: string } | null)?.key === key ? old.content : { ...skeleton.entry, key }) : node.entry;
                const x = horizontalSpacing + col * (itemWidth + horizontalSpacing) + this.margin;
                let height = itemHeight;
                let estimatedSize = !preserveAspectRatio;
                if (old && estimatedSize) {
                    height = old.rect.height;
                    estimatedSize = !!context.layoutOptionsChanged || !!context.sizeChanged || old.estimatedSize || old.content !== content;
                }
                const info = new LayoutInfo(node.type, key, new Rect(x, y, itemWidth, height));
                info.estimatedSize = estimatedSize;
                info.allowOverflow = true;
                info.content = content;
                infos.set(key, info);
                rowInfos.push(info);
                maxHeight = Math.max(maxHeight, info.rect.height);
            }
            for (const info of rowInfos) info.rect.height = maxHeight;
            y += maxHeight + minSpace.height;
            // Keep adding skeleton rows until the viewport is filled.
            if (skeleton && row === rows - 1 && y < host.size.height) rows++;
        }
        const lastNode = nodes[nodes.length - 1];
        if (lastNode?.type === 'loader') {
            if (skeletonCount > 0 || !lastNode.isLoading) loaderHeight = 0;
            const loaderWidth = virtualizerWidth - horizontalSpacing * 2;
            const info = new LayoutInfo('loader', lastNode.key, new Rect(horizontalSpacing, y, loaderWidth, loaderHeight));
            info.content = lastNode.entry;
            infos.set(lastNode.key, info);
            y = info.rect.maxY;
        }
        this.infos = infos;
        this.tree = [];
        this.contentSize = new Size(host.size.width, y);
    }

    getVisibleLayoutInfos(rect: Rect): LayoutInfo[] {
        const out: LayoutInfo[] = [];
        for (const info of this.infos.values()) {
            if (info.rect.intersects(rect) || this.virtualizer!.isPersistedKey(info.key) || info.type === 'loader') out.push(info);
        }
        return out;
    }

    updateItemSize(key: string, size: Size): boolean {
        const info = this.infos.get(key);
        if (!info) return false;
        if (size.height !== info.rect.height) {
            const next = info.copy();
            next.rect.height = size.height;
            next.estimatedSize = false;
            this.infos.set(key, next);
            return true;
        }
        return false;
    }

    getDropTargetFromPoint(pointX: number, pointY: number, isValidDropTarget: (target: DropTarget) => boolean): DropTarget {
        if (this.infos.size === 0) return { type: 'root' };
        const host = this.virtualizer!;
        const y = pointY + host.visibleRect.y;
        // RTL positions use `right: x`, so pointer x is mirrored into layout space (source comment).
        const shifted = pointX + host.visibleRect.x;
        const x = this.direction === 'rtl' && this.numColumns > 1 ? this.contentSize.width - shifted : shifted;
        let key: string | null = null;
        let minDistance = Infinity;
        if (this.numColumns === 1) {
            const search = new Rect(x, Math.max(0, y - this.gap.height), 1, Math.max(1, this.gap.height * 2));
            for (const candidate of this.getVisibleLayoutInfos(search)) {
                if (!candidate.rect.intersects(search)) continue;
                const dist = Math.min(Math.abs(candidate.rect.y - y), Math.abs(candidate.rect.maxY - y));
                if (dist < minDistance) {
                    minDistance = dist;
                    key = candidate.key;
                }
            }
        } else {
            const search = new Rect(Math.max(0, x - this.gap.width), y, this.gap.width * 2, 1);
            for (const candidate of this.getVisibleLayoutInfos(search)) {
                if (!candidate.rect.intersects(search)) continue;
                const dist = Math.min(Math.abs(candidate.rect.x - x), Math.abs(candidate.rect.maxX - x));
                if (dist < minDistance) {
                    minDistance = dist;
                    key = candidate.key;
                }
            }
        }
        const info = key != null ? this.getLayoutInfo(key) : null;
        if (!info) return { type: 'root' };
        const target: ItemDropTarget = { type: 'item', key: info.key, dropPosition: 'on' };
        const pos = this.numColumns === 1 ? y : x;
        const start = this.numColumns === 1 ? info.rect.y : info.rect.x;
        const size = this.numColumns === 1 ? info.rect.height : info.rect.width;
        const at = (dropPosition: 'before' | 'after'): ItemDropTarget => ({ ...target, dropPosition });
        if (isValidDropTarget(target)) {
            if (pos < start + 5) return at('before');
            if (pos > start + size - 5) return at('after');
            return target;
        }
        const mid = start + size / 2;
        if (pos <= mid && isValidDropTarget(at('before'))) return at('before');
        if (pos >= mid && isValidDropTarget(at('after'))) return at('after');
        return target;
    }

    getDropTargetLayoutInfo(target: ItemDropTarget): LayoutInfo {
        const info = this.getLayoutInfo(target.key)!;
        const t = this.dropIndicatorThickness;
        let rect: Rect;
        if (this.numColumns === 1) {
            rect = new Rect(info.rect.x, target.dropPosition === 'before' ? info.rect.y - this.gap.height / 2 - t / 2 : info.rect.maxY + this.gap.height / 2 - t / 2, info.rect.width, t);
        } else {
            rect = new Rect(target.dropPosition === 'before' ? info.rect.x - this.gap.width / 2 - t / 2 : info.rect.maxX + this.gap.width / 2 - t / 2, info.rect.y, t, info.rect.height);
        }
        return new LayoutInfo('dropIndicator', `${target.key}:${target.dropPosition}`, rect);
    }
}

// ---------------------------------------------------------------------------
// WaterfallLayout (layout/WaterfallLayout.ts)
// ---------------------------------------------------------------------------

export interface WaterfallLayoutOptions {
    minItemSize?: Size;
    maxItemSize?: Size;
    minSpace?: Size;
    maxHorizontalSpace?: number;
    maxColumns?: number;
    dropIndicatorThickness?: number;
    loaderHeight?: number;
}

class WaterfallInfo extends LayoutInfo {
    column = 0;
    index = 0;
    override copy(): WaterfallInfo {
        const next = super.copy() as WaterfallInfo;
        const copied = new WaterfallInfo(this.type, this.key, next.rect);
        Object.assign(copied, { ...next }, { column: this.column, index: this.index });
        return copied;
    }
}

export class WaterfallLayout<O extends WaterfallLayoutOptions = WaterfallLayoutOptions> extends Layout<O> {
    private infos = new Map<string, WaterfallInfo>();
    private contentSize = new Size();
    protected numColumns = 0;
    protected dropIndicatorThickness = 2;
    private margin = 0;
    private readonly own: O;

    constructor(options: O = {} as O) {
        super();
        this.own = options;
    }

    shouldInvalidateLayoutOptions(next: O, prev: O): boolean {
        const same = (a: Size | undefined, b: Size | undefined, fallback: Size): boolean => (a ?? fallback).equals(b ?? fallback);
        return (
            next.maxColumns !== prev.maxColumns ||
            next.dropIndicatorThickness !== prev.dropIndicatorThickness ||
            !same(next.minItemSize, prev.minItemSize, new Size(200, 200)) ||
            !same(next.maxItemSize, prev.maxItemSize, new Size(Infinity, Infinity)) ||
            !same(next.minSpace, prev.minSpace, new Size(18, 18)) ||
            next.maxHorizontalSpace !== prev.maxHorizontalSpace ||
            next.loaderHeight !== prev.loaderHeight
        );
    }

    update(context: InvalidationContext<O>): void {
        const o = { ...this.own, ...(context.layoutOptions ?? {}) } as O;
        const minItemSize = o.minItemSize ?? new Size(200, 200);
        const maxItemSize = o.maxItemSize ?? new Size(Infinity, Infinity);
        const minSpace = o.minSpace ?? new Size(18, 18);
        const maxHorizontalSpace = o.maxHorizontalSpace ?? Infinity;
        const maxColumns = o.maxColumns ?? Infinity;
        this.dropIndicatorThickness = o.dropIndicatorThickness ?? 2;
        let loaderHeight = o.loaderHeight ?? 48;
        const host = this.virtualizer!;
        const virtualizerWidth = host.size.width;
        const maxItemWidth = Math.min(maxItemSize.width, virtualizerWidth);
        const maxItemHeight = Number.isFinite(maxItemSize.height) ? maxItemSize.height : Math.floor((minItemSize.height / minItemSize.width) * maxItemWidth);
        const columns = Math.floor(virtualizerWidth / (minItemSize.width + minSpace.width));
        const numColumns = Math.max(1, Math.min(maxColumns, columns));
        const width = virtualizerWidth - minSpace.width * Math.max(0, numColumns);
        let itemWidth = Math.floor(width / numColumns);
        itemWidth = Math.max(minItemSize.width, Math.min(maxItemWidth, itemWidth));
        const t = (itemWidth - minItemSize.width) / Math.max(1, maxItemWidth - minItemSize.width);
        let itemHeight = minItemSize.height + Math.floor((maxItemHeight - minItemSize.height) * t);
        itemHeight = Math.max(minItemSize.height, Math.min(maxItemHeight, itemHeight));
        const horizontalSpacing = Math.min(Math.max(maxHorizontalSpace, minSpace.width), Math.floor((virtualizerWidth - numColumns * itemWidth) / (numColumns + 1)));
        this.margin = Math.floor((virtualizerWidth - numColumns * itemWidth - horizontalSpacing * (numColumns + 1)) / 2);

        const columnHeights: number[] = Array.from({ length: numColumns }, () => minSpace.height);
        const previous = this.infos;
        const infos = new Map<string, WaterfallInfo>();
        let index = 0;
        const shortest = (): number => columnHeights.reduce((best, h, i) => (h < columnHeights[best]! ? i : best), 0);
        const addNode = (key: string, type: string, content: unknown): void => {
            const old = previous.get(key);
            let height = itemHeight;
            let estimatedSize = true;
            if (old && old.rect.width > 0) {
                height = (old.rect.height / old.rect.width) * itemWidth;
                estimatedSize = !!context.sizeChanged || old.estimatedSize || old.content !== content;
            }
            const prevColumn = numColumns === this.numColumns && old && old.index === index && old.rect.y < host.visibleRect.maxY ? old.column : undefined;
            const column = prevColumn ?? shortest();
            const x = horizontalSpacing + column * (itemWidth + horizontalSpacing) + this.margin;
            const y = columnHeights[column]!;
            const info = new WaterfallInfo(type, key, new Rect(x, y, itemWidth, height));
            info.estimatedSize = estimatedSize;
            info.allowOverflow = true;
            info.content = content;
            info.column = column;
            info.index = index++;
            infos.set(key, info);
            columnHeights[column] = columnHeights[column]! + info.rect.height + minSpace.height;
        };
        const nodes = host.collection.roots;
        let skeletonCount = 0;
        for (const node of nodes) {
            if (node.type === 'skeleton') {
                // Add skeleton cards until every column has at least one and the viewport is filled.
                const starting = [...columnHeights];
                while (!columnHeights.every((h, i) => h !== starting[i]) || Math.min(...columnHeights) < host.size.height) {
                    const key = `${node.key}-${skeletonCount++}`;
                    addNode(key, 'skeleton', { ...node.entry, key });
                }
                break;
            } else if (node.type !== 'loader') {
                addNode(node.key, node.type, node.entry);
            }
        }
        const isEmptyOrLoading = host.collection.size === 0 && host.collection.roots[0]?.type !== 'skeleton';
        let maxHeight = isEmptyOrLoading ? 0 : Math.max(...columnHeights);
        const lastNode = nodes[nodes.length - 1];
        if (lastNode?.type === 'loader') {
            if (skeletonCount > 0 || !lastNode.isLoading) loaderHeight = 0;
            const loaderWidth = virtualizerWidth - horizontalSpacing * 2;
            const info = new WaterfallInfo('loader', lastNode.key, new Rect(horizontalSpacing, maxHeight, loaderWidth, loaderHeight));
            info.content = lastNode.entry;
            infos.set(lastNode.key, info);
            maxHeight = info.rect.maxY;
        }
        this.contentSize = new Size(host.size.width, maxHeight);
        this.infos = infos;
        this.numColumns = numColumns;
    }

    /** SD-12: an unknown key returns null (the source returns undefined). */
    getLayoutInfo(key: string): LayoutInfo | null {
        return this.infos.get(key) ?? null;
    }
    getContentSize(): Size {
        return this.contentSize;
    }
    getVisibleLayoutInfos(rect: Rect): LayoutInfo[] {
        const out: LayoutInfo[] = [];
        for (const info of this.infos.values()) {
            if (info.rect.intersects(rect) || this.virtualizer!.isPersistedKey(info.key) || info.type === 'loader') out.push(info);
        }
        return out;
    }
    updateItemSize(key: string, size: Size): boolean {
        const info = this.infos.get(key);
        if (!info) return false;
        if (size.height !== info.rect.height) {
            const next = info.copy();
            next.rect.height = size.height;
            next.estimatedSize = false;
            this.infos.set(key, next);
            return true;
        }
        return false;
    }
    getKeyRightOf(key: string): string | null {
        const info = this.getLayoutInfo(key);
        if (!info) return null;
        const host = this.virtualizer!;
        const rect = new Rect(info.rect.maxX, info.rect.y, host.visibleRect.maxX - info.rect.maxX, info.rect.height);
        let best: string | null = null;
        let bestDistance = Infinity;
        for (const candidate of this.getVisibleLayoutInfos(rect)) {
            if (candidate.key === key) continue;
            const deltaX = candidate.rect.x - rect.x;
            const overlapY = Math.min(candidate.rect.maxY, rect.maxY) - Math.max(candidate.rect.y, rect.y);
            const distance = deltaX - overlapY;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = candidate.key;
            }
        }
        return best;
    }
    getKeyLeftOf(key: string): string | null {
        const info = this.getLayoutInfo(key);
        if (!info) return null;
        const rect = new Rect(0, info.rect.y, info.rect.x, info.rect.height);
        let best: string | null = null;
        let bestDistance = Infinity;
        for (const candidate of this.getVisibleLayoutInfos(rect)) {
            if (candidate.key === key) continue;
            const deltaX = rect.maxX - candidate.rect.maxX;
            const overlapY = Math.min(candidate.rect.maxY, rect.maxY) - Math.max(candidate.rect.y, rect.y);
            const distance = deltaX - overlapY;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = candidate.key;
            }
        }
        return best;
    }
    getKeyRange(from: string, to: string): string[] {
        const a = this.getLayoutInfo(from);
        const b = this.getLayoutInfo(to);
        if (!a || !b) return [];
        const rect = a.rect.union(b.rect);
        const keys: string[] = [];
        for (const info of this.infos.values()) {
            if (rect.intersection(info.rect).area > info.rect.area / 2) keys.push(info.key);
        }
        return keys;
    }
    getDropTargetFromPoint(pointX: number, pointY: number): DropTarget {
        if (this.infos.size === 0) return { type: 'root' };
        const host = this.virtualizer!;
        const x = pointX + host.visibleRect.x;
        const y = pointY + host.visibleRect.y;
        const key = host.keyAtPoint(new Point(x, y));
        if (key == null) return { type: 'root' };
        // Only the `on` position: a waterfall has no deterministic order to reorder.
        return { type: 'item', key, dropPosition: 'on' };
    }
}

// ---------------------------------------------------------------------------
// TableLayout (layout/TableLayout.ts): header row, body row groups, rows and cells.
// ---------------------------------------------------------------------------

export interface TableLayoutOptions extends ListLayoutOptions {
    columnWidths?: ReadonlyMap<string, number>;
    stickyColumns?: ReadonlySet<string>;
}

export class TableLayout<O extends TableLayoutOptions = TableLayoutOptions> extends ListLayout<O> {
    private columnKeys: string[] = [];
    private columnWidthsByIndex: number[] = [];
    private stickyColumnsSet: ReadonlySet<string> = new Set();
    private readonly ownOptions: O;

    constructor(options: O = {} as O) {
        super(options);
        this.ownOptions = options;
    }

    shouldInvalidateLayoutOptions(next: O, prev: O): boolean {
        return next.columnWidths !== prev.columnWidths || next.stickyColumns !== prev.stickyColumns || super.shouldInvalidateLayoutOptions(next, prev);
    }

    update(context: InvalidationContext<O>): void {
        const o = { ...this.ownOptions, ...(context.layoutOptions ?? {}) } as O;
        this.resolve(o);
        this.stickyColumnsSet = o.stickyColumns ?? new Set();
        this.columnWidthsOption = o.columnWidths;
        this.build();
    }

    private columnWidthsOption: ReadonlyMap<string, number> | undefined;

    protected build(): void {
        const host = this.virtualizer!;
        const collection = host.collection;
        const pad = this.padding;
        this.infos = new Map();
        this.tree = [];
        const nextMemory = new Map<string, { entry: VirtualEntry; width: number; height: number; estimated: boolean }>();
        // Column keys and widths come from the first header row.
        const header = collection.roots.find((node) => node.type === 'tableheader');
        const headerRow = header?.children.find((node) => node.type === 'headerrow');
        const columns = headerRow ? headerRow.children.filter((node) => node.type === 'column').sort((a, b) => a.colIndex - b.colIndex) : [];
        this.columnKeys = columns.map((column) => column.key);
        const fallback = columns.length ? (host.size.width - pad * 2) / columns.length : 0;
        this.columnWidthsByIndex = columns.map((column) => this.columnWidthsOption?.get(column.key) ?? fallback);
        const tableWidth = this.columnWidthsByIndex.reduce((sum, w) => sum + w, 0);

        let y = pad;
        const rootTree: TreeInfo[] = [];
        for (const root of collection) {
            if (root.type === 'tableheader') {
                const headerChildren: TreeInfo[] = [];
                let rowY = pad;
                for (const row of root.children) {
                    const rowInfo = new LayoutInfo('headerrow', row.key, new Rect(pad, rowY, tableWidth, this.headingSize ?? this.estimatedHeadingSize ?? DEFAULT_HEIGHT));
                    rowInfo.parentKey = root.key;
                    this.infos.set(row.key, rowInfo);
                    const cells: TreeInfo[] = [];
                    let x = pad;
                    for (const column of row.children) {
                        const width = this.columnWidthsByIndex[column.colIndex] ?? 0;
                        const sticky = this.stickyColumnsSet.has(column.key);
                        const info = new LayoutInfo('column', column.key, new Rect(x, rowY, width, rowInfo.rect.height));
                        info.parentKey = row.key;
                        info.isSticky = sticky;
                        info.zIndex = sticky ? 2 : 1;
                        info.allowOverflow = true;
                        info.content = column.entry;
                        this.infos.set(column.key, info);
                        cells.push({ info, children: [] });
                        x += width;
                    }
                    rowInfo.rect.height = this.headingSize ?? this.estimatedHeadingSize ?? DEFAULT_HEIGHT;
                    headerChildren.push({ info: rowInfo, children: cells });
                    rowY += rowInfo.rect.height;
                }
                const headerInfo = new LayoutInfo('header', root.key, new Rect(pad, pad, tableWidth, rowY - pad));
                headerInfo.isSticky = true;
                headerInfo.zIndex = 1;
                headerInfo.allowOverflow = true;
                this.infos.set(root.key, headerInfo);
                rootTree.push({ info: headerInfo, children: headerChildren });
                y = rowY + this.gap;
            } else if (root.type === 'tablebody' || root.type === 'tablefooter') {
                const groupY = y;
                const rows: TreeInfo[] = [];
                let rowY = y;
                for (const row of root.children) {
                    const prev = this.memory.get(row.key);
                    let height = this.rowSize;
                    let estimated = false;
                    if (height == null) {
                        if (prev) {
                            height = prev.height;
                            estimated = prev.width !== tableWidth || prev.entry !== row.entry || prev.estimated;
                        } else {
                            height = this.estimatedRowSize ?? DEFAULT_HEIGHT;
                            estimated = true;
                        }
                    }
                    const rowInfo = new LayoutInfo('row', row.key, new Rect(pad, rowY, tableWidth, height));
                    rowInfo.estimatedSize = estimated;
                    rowInfo.parentKey = root.key;
                    rowInfo.allowOverflow = true;
                    this.infos.set(row.key, rowInfo);
                    nextMemory.set(row.key, { entry: row.entry, width: tableWidth, height, estimated });
                    const cells: TreeInfo[] = [];
                    let x = pad;
                    for (const cell of row.children) {
                        const width = this.columnWidthsByIndex[cell.colIndex] ?? 0;
                        const sticky = this.stickyColumnsSet.has(this.columnKeys[cell.colIndex] ?? '');
                        const info = new LayoutInfo('cell', cell.key, new Rect(x, rowY, width, height));
                        info.parentKey = row.key;
                        info.isSticky = sticky;
                        info.zIndex = sticky ? 2 : 1;
                        info.allowOverflow = true;
                        info.content = cell.entry;
                        this.infos.set(cell.key, info);
                        cells.push({ info, children: [] });
                        x += width;
                    }
                    rows.push({ info: rowInfo, children: cells });
                    rowY += height + this.gap;
                }
                const bodyHeight = collection.size === 0 ? host.size.height : Math.max(0, rowY - this.gap - groupY);
                const groupInfo = new LayoutInfo('rowgroup', root.key, new Rect(pad, groupY, tableWidth, bodyHeight));
                groupInfo.allowOverflow = true;
                this.infos.set(root.key, groupInfo);
                rootTree.push({ info: groupInfo, children: rows });
                y = groupY + bodyHeight + this.gap;
            } else if (root.type === 'loader') {
                const size = root.isLoading ? (this.loaderSize ?? this.rowSize ?? this.estimatedRowSize ?? DEFAULT_HEIGHT) : 0;
                const info = new LayoutInfo('loader', root.key, new Rect(pad, y, tableWidth, size));
                info.content = root.entry;
                this.infos.set(root.key, info);
                rootTree.push({ info, children: [] });
                y += size;
            }
        }
        this.memory = nextMemory;
        const bottom = rootTree.reduce((max, node) => Math.max(max, node.info.rect.maxY), pad);
        this.contentSize = new Size(tableWidth + pad * 2, bottom + pad);
        this.tree = rootTree;
    }

    /** Header rows and sticky cells are always included; rows and cells otherwise follow the visible rectangle. */
    getVisibleLayoutInfos(rect: Rect): LayoutInfo[] {
        const out: LayoutInfo[] = [];
        const persisted = (key: string): boolean => !!this.virtualizer?.isPersistedKey(key);
        const visit = (nodes: TreeInfo[]): void => {
            for (const node of nodes) {
                const info = node.info;
                const always = info.type === 'header' || info.type === 'headerrow' || info.type === 'column' || info.type === 'loader';
                if (always || info.isSticky || info.rect.intersects(rect) || persisted(info.key)) {
                    out.push(info);
                    visit(node.children);
                }
            }
        };
        visit(this.tree);
        return out;
    }

    getDropTargetFromPoint(pointX: number, pointY: number, isValidDropTarget: (target: DropTarget) => boolean): DropTarget | null {
        const host = this.virtualizer!;
        const x = pointX + host.visibleRect.x;
        const y = pointY + host.visibleRect.y;
        const gap = this.gap;
        const search = new Rect(x, Math.max(0, y - gap), 1, Math.max(1, gap * 2));
        let key: string | null = null;
        let minDistance = Infinity;
        for (const candidate of this.getVisibleLayoutInfos(search)) {
            if (candidate.type !== 'row' || !candidate.rect.intersects(search)) continue;
            const dist = Math.min(Math.abs(candidate.rect.y - y), Math.abs(candidate.rect.maxY - y));
            if (dist < minDistance) {
                minDistance = dist;
                key = candidate.key;
            }
        }
        if (key == null || host.collection.size === 0) return { type: 'root' };
        const info = this.getLayoutInfo(key);
        if (!info) return null;
        const rect = info.rect;
        const target: ItemDropTarget = { type: 'item', key: info.key, dropPosition: 'on' };
        const at = (dropPosition: 'before' | 'after'): ItemDropTarget => ({ ...target, dropPosition });
        if (!isValidDropTarget(target)) {
            if (y <= rect.y + rect.height / 2 && isValidDropTarget(at('before'))) return at('before');
            if (isValidDropTarget(at('after'))) return at('after');
            return target;
        }
        if (y <= rect.y + 10 && isValidDropTarget(at('before'))) return at('before');
        if (y >= rect.maxY - 10 && isValidDropTarget(at('after'))) return at('after');
        return target;
    }
}

// ---------------------------------------------------------------------------
// Scroll anchoring (virtualizer/ScrollAnchor.ts, pinned source). Driven by a layout's
// optional UNSTABLE_getScrollAnchorInfo hook (amendment A-3). No built-in layout implements it.
// ---------------------------------------------------------------------------

export type ScrollAnchorAxis = 'x' | 'y';
export interface ScrollAnchor {
    key: string;
    corner: RectCorner;
    offset: number;
}

const dimensionOf = (axis: ScrollAnchorAxis): 'width' | 'height' => (axis === 'x' ? 'width' : 'height');

export function computeScrollAnchorTarget(
    anchor: ScrollAnchor,
    axis: ScrollAnchorAxis,
    getLayoutInfo: (key: string) => LayoutInfo | null,
    visibleRect: Rect,
    contentSize: Size,
): number | null {
    const finalInfo = getLayoutInfo(anchor.key);
    if (!finalInfo) return null;
    const adjustment = finalInfo.rect[anchor.corner][axis] - visibleRect[axis] - anchor.offset;
    if (adjustment === 0) return null;
    const target = visibleRect[axis] + adjustment;
    const dimension = dimensionOf(axis);
    const max = Math.max(0, contentSize[dimension] - visibleRect[dimension]);
    const clamped = Math.max(0, Math.min(max, target));
    return clamped !== visibleRect[axis] ? clamped : null;
}

export function captureScrollAnchor(
    edge: 'start' | 'end',
    axis: ScrollAnchorAxis,
    visibleRect: Rect,
    visibleLayoutInfos: Iterable<[string, LayoutInfo]>,
    isAnchorable: (info: LayoutInfo) => boolean = () => true,
): ScrollAnchor | null {
    const dimension = dimensionOf(axis);
    const corner: RectCorner = axis === 'x' ? (edge === 'end' ? 'topLeft' : 'topRight') : edge === 'end' ? 'topLeft' : 'bottomLeft';
    const viewportExtent = visibleRect[dimension];
    let best: ScrollAnchor | null = null;
    let fallback: ScrollAnchor | null = null;
    for (const [key, info] of visibleLayoutInfos) {
        if (!info || !isAnchorable(info)) continue;
        const overlap = info.rect.intersection(visibleRect)[dimension];
        if (info.rect.area <= 0 || overlap <= 0) continue;
        const offset = info.rect[corner][axis] - visibleRect[axis];
        const leadingEdgeVisible = edge === 'end' ? offset >= 0 : offset <= viewportExtent;
        if (leadingEdgeVisible) {
            if (!best || (edge === 'end' ? offset < best.offset : offset > best.offset)) best = { key, corner, offset };
        } else if (!fallback || (edge === 'end' ? offset > fallback.offset : offset < fallback.offset)) {
            fallback = { key, corner, offset };
        }
    }
    return best ?? fallback;
}

function edgeSnapTarget(edge: 'start' | 'end', axis: ScrollAnchorAxis, contentSize: Size, previousVisibleRect: Rect): number {
    if (edge === 'start') return 0;
    const dimension = dimensionOf(axis);
    return Math.max(0, contentSize[dimension] - previousVisibleRect[dimension]);
}

function isNearEdge(visibleRect: Rect, contentSize: Size, edge: 'start' | 'end', axis: ScrollAnchorAxis, threshold: number): boolean {
    if (edge === 'start') return visibleRect[axis] <= threshold;
    const dimension = dimensionOf(axis);
    return contentSize[dimension] - (visibleRect[axis] + visibleRect[dimension]) <= threshold;
}

function withOffset(axis: ScrollAnchorAxis, target: number, previous: Rect): Rect {
    return axis === 'x' ? new Rect(target, previous.y, previous.width, previous.height) : new Rect(previous.x, target, previous.width, previous.height);
}

export class ScrollAnchorTracker {
    private hasSnappedToEdge = false;

    /** Forget the first-layout flag, for example when the layout instance changes. */
    reset(): void {
        this.hasSnappedToEdge = false;
    }

    captureBeforeLayout(info: ScrollAnchorInfo | null, preLayoutInfos: Iterable<[string, LayoutInfo]>, visibleRect: Rect): ScrollAnchor | null {
        if (!info) return null;
        return captureScrollAnchor(info.edge, info.axis, visibleRect, preLayoutInfos, info.isAnchorable);
    }

    /** The post-layout decision (source ScrollAnchorTracker.resolveAfterLayout). Returns the new offset or null. */
    resolveAfterLayout(options: {
        anchorInfo: ScrollAnchorInfo | null;
        anchor: ScrollAnchor | null;
        previousVisibleRect: Rect;
        previousContentSize: Size;
        contentSize: Size;
        itemSizeChanged: boolean;
        getLayoutInfo: (key: string) => LayoutInfo | null;
        changeIsAtEdge: boolean;
    }): Rect | null {
        const { anchorInfo, anchor, previousVisibleRect, previousContentSize, contentSize, itemSizeChanged, getLayoutInfo, changeIsAtEdge } = options;
        if (!anchorInfo || previousVisibleRect.area === 0) return null;
        const axis = anchorInfo.axis;
        const dimension = dimensionOf(axis);
        const contentSizeDelta = contentSize[dimension] - previousContentSize[dimension];
        const isFirstAnchoredLayout = !this.hasSnappedToEdge;
        this.hasSnappedToEdge = true;
        if (!(isFirstAnchoredLayout || contentSizeDelta !== 0 || itemSizeChanged)) return null;
        const wasNearAnchorEdge = isFirstAnchoredLayout || isNearEdge(previousVisibleRect, previousContentSize, anchorInfo.edge, axis, anchorInfo.threshold);
        const effectiveAnchor = isFirstAnchoredLayout ? null : anchor;
        const effectiveChangeIsAtEdge = isFirstAnchoredLayout || changeIsAtEdge;
        const followEdge = wasNearAnchorEdge && itemSizeChanged && contentSizeDelta !== 0 && effectiveChangeIsAtEdge;
        if (effectiveAnchor && !followEdge) {
            const target = computeScrollAnchorTarget(effectiveAnchor, axis, getLayoutInfo, previousVisibleRect, contentSize);
            if (target != null) return withOffset(axis, target, previousVisibleRect);
        }
        if (wasNearAnchorEdge && (!itemSizeChanged || contentSizeDelta !== 0) && effectiveChangeIsAtEdge) {
            const target = withOffset(axis, edgeSnapTarget(anchorInfo.edge, axis, contentSize, previousVisibleRect), previousVisibleRect);
            return target.equals(previousVisibleRect) ? null : target;
        }
        return null;
    }
}
