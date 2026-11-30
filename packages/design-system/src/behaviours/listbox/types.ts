/**
 * Public types of the ListBox behaviour (contract `listbox`, revision 1).
 * Type-only: importing this file has no effect at run time.
 */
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
export type ListBoxKey = string | number;
export type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'select-all' | 'escape' | 'focus' | 'drop';
export type ActionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'double-click';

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
    /** The item. The element dispatches `ui-action` on it. */
    element: HTMLElement;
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

export interface ListBoxDragStart extends DragStartDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface ListBoxDragMove extends DragMoveDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface ListBoxDragEnd extends DragEndDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface ListBoxDropRequest extends DropRequest {
    route: DropRoute | null;
}

export interface ListBoxDragAndDrop {
    getItems?: (keys: ReadonlySet<string>) => readonly DragItem[];
    getAllowedDropOperations?: () => readonly DropOperation[];
    routes?: readonly DropRoute[];
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?: (types: DragTypes, allowed: readonly DropOperation[], target: DropTarget) => DropOperation;
    shouldAcceptItemDrop?: (target: ItemDropTarget, types: DragTypes) => boolean;
    dropActivateDelay?: number;
    disabled?: boolean;
}

export interface ListBoxMessages {
    loadingMore: string;
    noResults: string;
}

/** One entry of a mounted-subset renderer's collection (6.12). */
export interface ListBoxSourceEntry {
    key: string;
    textValue: string;
    disabled?: boolean;
    section?: string | null;
}
export interface ListBoxCollectionSource {
    entries: () => readonly ListBoxSourceEntry[];
    reveal: (key: string) => HTMLElement | null;
}

export interface ListBoxOptions {
    selectionMode?: SelectionMode;
    selectedKeys?: Iterable<ListBoxKey> | 'all';
    defaultSelectedKeys?: Iterable<ListBoxKey> | 'all';
    disallowEmptySelection?: boolean;
    selectionBehavior?: SelectionBehavior;
    disabledKeys?: Iterable<ListBoxKey>;
    disabledBehavior?: DisabledBehavior;
    layout?: 'stack' | 'grid';
    orientation?: 'vertical' | 'horizontal';
    shouldFocusWrap?: boolean;
    shouldFocusOnHover?: boolean;
    shouldSelectOnPressUp?: boolean;
    escapeKeyBehavior?: 'clearSelection' | 'none';
    autoFocus?: boolean | 'first' | 'last' | 'true';
    actions?: boolean;
    loading?: boolean;
    scrollOffset?: number;
    dragAndDrop?: ListBoxDragAndDrop;
    virtualFocus?: { owner: HTMLElement };
    source?: ListBoxCollectionSource;
    messages?: Partial<ListBoxMessages>;
    onSelectionChange?: (request: SelectionRequest) => boolean | void;
    onSelectionCommit?: (change: SelectionChange) => void;
    onAction?: (detail: ActionDetail) => void;
    onLoadMore?: (detail: LoadMoreDetail) => void;
    onDragStart?: (detail: ListBoxDragStart) => boolean | void;
    onDragMove?: (detail: ListBoxDragMove) => void;
    onDragEnd?: (detail: ListBoxDragEnd) => void;
    onDropEnter?: (detail: DropEnterDetail) => void;
    onDropMove?: (detail: DropMoveDetail) => void;
    onDropExit?: (detail: DropExitDetail) => void;
    onDropActivate?: (detail: DropActivateDetail) => void;
    onDrop?: (request: ListBoxDropRequest) => boolean | void;
}

export type HighlightTarget = string | null | 'first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious';

export interface ListBoxHandle extends Controller<ListBoxOptions> {
    focusKey: (key: string | null, options?: { preventScroll?: boolean }) => boolean;
    highlight: (target: HighlightTarget) => string | null;
    activateHighlighted: (event?: Event) => boolean;
    readonly focusedKey: string | null;
    readonly selectedKeys: 'all' | ReadonlySet<string>;
    readonly selectionBehavior: SelectionBehavior;
    readonly isEmpty: boolean;
}
