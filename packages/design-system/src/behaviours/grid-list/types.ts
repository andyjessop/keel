/**
 * Public types of the GridList behaviour (contract `grid-list`, revision 1).
 * Type-only: importing this file has no effect at run time.
 */
import type { CollectionSource, CollectionSourceEntry } from '../../internal/collection';
import type { Controller } from '../../internal/controller';
import type {
    DragEndDetail,
    DragItem,
    DragModality,
    DragMoveDetail,
    DragStartDetail,
    DragType,
    DragTypes,
    DropActivateDetail,
    DropEnterDetail,
    DropExitDetail,
    DropMoveDetail,
    DropOperation,
    DropRequest,
    DropRoute,
    DropTarget,
    ItemDropTarget,
} from '../../internal/dnd';

export type {
    DragItem,
    DragModality,
    DragType,
    DragTypes,
    DropActivateDetail,
    DropEnterDetail,
    DropExitDetail,
    DropMoveDetail,
    DropOperation,
    DropRequest,
    DropRoute,
    DropTarget,
    ItemDropTarget,
};

export type SelectionMode = 'none' | 'single' | 'multiple';
export type SelectionBehavior = 'toggle' | 'replace';
export type DisabledBehavior = 'all' | 'selection';
export type GridListKey = string | number;
export type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'select-all' | 'escape' | 'focus' | 'drop';
export type ActionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'double-click';
export type KeyboardNavigationBehavior = 'arrow' | 'tab';

export interface SelectionRequest {
    /** `'all'` or the keys in collection order (keys that are not in the DOM follow, in their previous order). */
    value: 'all' | string[];
    reason: SelectionReason;
    originalEvent?: Event;
}

export interface SelectionChange {
    value: 'all' | string[];
    reason: SelectionReason;
}

export interface ActionDetail {
    key: string;
    reason: ActionReason;
    /** The row. The element dispatches `ui-action` on it. */
    element: HTMLElement;
    /** The `href` of the row's `link` part, or null. */
    href: string | null;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    originalEvent?: Event;
}

export interface LoadMoreDetail {
    reason: 'sentinel';
}

export interface GridListDragStart extends DragStartDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface GridListDragMove extends DragMoveDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface GridListDragEnd extends DragEndDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface GridListDropRequest extends DropRequest {
    route: DropRoute | null;
}

export interface GridListDragAndDrop {
    getItems?: (keys: ReadonlySet<string>) => readonly DragItem[];
    getAllowedDropOperations?: () => readonly DropOperation[];
    routes?: readonly DropRoute[];
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?: (types: DragTypes, allowed: readonly DropOperation[], target: DropTarget) => DropOperation;
    shouldAcceptItemDrop?: (target: ItemDropTarget, types: DragTypes) => boolean;
    dropActivateDelay?: number;
    disabled?: boolean;
    /** Source `useDragAndDrop` `pointerDragSource`: drag from the whole row (default) or only from the `drag-handle`. */
    pointerDragSource?: 'item' | 'handle';
}

export interface GridListMessages {
    loadingMore: string;
    noResults: string;
    selectedItem: string;
    deselectedItem: string;
    selectedCount: string;
    selectedAll: string;
    longPressToSelect: string;
    selectLabel: string;
}

export type GridListSourceEntry = CollectionSourceEntry;
export type GridListCollectionSource = CollectionSource;

export interface GridListOptions {
    selectionMode?: SelectionMode;
    selectedKeys?: Iterable<GridListKey> | 'all';
    defaultSelectedKeys?: Iterable<GridListKey> | 'all';
    disallowEmptySelection?: boolean;
    selectionBehavior?: SelectionBehavior;
    disabledKeys?: Iterable<GridListKey>;
    disabledBehavior?: DisabledBehavior;
    layout?: 'stack' | 'grid';
    orientation?: 'vertical' | 'horizontal';
    keyboardNavigationBehavior?: KeyboardNavigationBehavior;
    disallowTypeAhead?: boolean;
    escapeKeyBehavior?: 'clearSelection' | 'none';
    shouldSelectOnPressUp?: boolean;
    autoFocus?: boolean | 'first' | 'last' | 'true';
    actions?: boolean;
    loading?: boolean;
    scrollOffset?: number;
    dragAndDrop?: GridListDragAndDrop;
    source?: GridListCollectionSource;
    messages?: Partial<GridListMessages>;
    onSelectionChange?: (request: SelectionRequest) => boolean | void;
    onSelectionCommit?: (change: SelectionChange) => void;
    onAction?: (detail: ActionDetail) => void;
    onLoadMore?: (detail: LoadMoreDetail) => void;
    onDragStart?: (detail: GridListDragStart) => boolean | void;
    onDragMove?: (detail: GridListDragMove) => void;
    onDragEnd?: (detail: GridListDragEnd) => void;
    onDropEnter?: (detail: DropEnterDetail) => void;
    onDropMove?: (detail: DropMoveDetail) => void;
    onDropExit?: (detail: DropExitDetail) => void;
    onDropActivate?: (detail: DropActivateDetail) => void;
    onDrop?: (request: GridListDropRequest) => boolean | void;
}

export interface GridListHandle extends Controller<GridListOptions> {
    focusKey: (key: string | null, options?: { preventScroll?: boolean }) => boolean;
    readonly focusedKey: string | null;
    readonly selectedKeys: 'all' | ReadonlySet<string>;
    readonly selectionBehavior: SelectionBehavior;
    readonly isEmpty: boolean;
}
