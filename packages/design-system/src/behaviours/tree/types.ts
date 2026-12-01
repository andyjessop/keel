/**
 * Public types of the tree controller (contract `docs/implementation/contracts/tree.md`).
 * The controller and the element import these; the React adapter imports them through
 * `behaviours/tree`.
 */
import type { SelectionBehavior, SelectionMode } from '../../internal/collection';
import type { ChangeHandler, Controller } from '../../internal/controller';
import type {
    DragEndDetail,
    DragItem,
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

export type TreeDisabledBehavior = 'all' | 'selection';
export type TreeKeyboardNavigationBehavior = 'arrow' | 'tab';
export type TreeSelectionReason = 'pointer' | 'keyboard' | 'escape';
export type TreeExpansionReason = 'pointer' | 'keyboard';
/** `double-click` is the secondary action of a row in replace mode (decision 17). */
export type TreeActionReason = 'pointer' | 'keyboard' | 'double-click';

export interface TreeSelectionRequest {
    /** The next selection, in collection order. */
    value: string[];
    reason: TreeSelectionReason;
    originalEvent?: Event;
}

export interface TreeSelectionChange {
    value: string[];
    reason: TreeSelectionReason;
}

export interface TreeExpansionRequest {
    /** The next expanded keys. */
    value: string[];
    key: string;
    reason: TreeExpansionReason;
    originalEvent?: Event;
}

export interface TreeExpansionChange {
    value: string[];
    key: string;
    reason: TreeExpansionReason;
}

export interface TreeActionDetail {
    key: string;
    reason: TreeActionReason;
    element: HTMLElement;
}

/** Keyboard and pointer drag and drop of rows (contract decision 35). The host applies the change. */
export interface TreeDragAndDrop {
    /** The items a drag of `keys` carries. A function, and not `disabled`, makes the rows draggable. */
    getItems?: (keys: ReadonlySet<string>) => readonly DragItem[];
    getAllowedDropOperations?: () => readonly DropOperation[];
    /** The request kinds the host handles. A drop with no handler for its route is refused. */
    routes?: readonly DropRoute[];
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?: (types: DragTypes, allowed: readonly DropOperation[], target: DropTarget) => DropOperation;
    shouldAcceptItemDrop?: (target: ItemDropTarget, types: DragTypes) => boolean;
    dropActivateDelay?: number;
    disabled?: boolean;
}

export interface TreeDragStart extends DragStartDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface TreeDragMove extends DragMoveDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface TreeDragEnd extends DragEndDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
/** `route` is the request kind the drop resolved to, or null when no handler took it. */
export interface TreeDropRequest extends DropRequest {
    route: DropRoute | null;
}

export interface TreeLoadMoreDetail {
    reason: 'sentinel';
}

export interface TreeOptions {
    selectionMode?: SelectionMode;
    selectionBehavior?: SelectionBehavior;
    disabledBehavior?: TreeDisabledBehavior;
    disallowEmptySelection?: boolean;
    /** Arrow mode (the default) moves through a row's content with Left and Right; tab mode leaves a row's keys to its content. */
    keyboardNavigationBehavior?: TreeKeyboardNavigationBehavior;
    /** Controlled selection. Fixed for the attachment. */
    selectedKeys?: readonly string[];
    defaultSelectedKeys?: readonly string[];
    /** Controlled expansion. Fixed for the attachment. */
    expandedKeys?: readonly string[];
    defaultExpandedKeys?: readonly string[];
    /** Activation of a row fires `onAction` (contract decision 17). */
    actions?: boolean;
    /** Keyboard and pointer drag and drop (decision 35). */
    dragAndDrop?: TreeDragAndDrop;
    /** The host's load is in flight: the load-more part shows its row while this is true (decision 32). */
    loading?: boolean;
    /** How far before the load-more part, in viewport heights, the load is requested. The source default is 1. */
    scrollOffset?: number;
    onSelectionChange?: ChangeHandler<TreeSelectionRequest>;
    onSelectionCommit?: (change: TreeSelectionChange) => void;
    onExpandedChange?: ChangeHandler<TreeExpansionRequest>;
    onExpandedCommit?: (change: TreeExpansionChange) => void;
    onAction?: (detail: TreeActionDetail) => void;
    onDragStart?: (detail: TreeDragStart) => boolean | void;
    onDragMove?: (detail: TreeDragMove) => void;
    onDragEnd?: (detail: TreeDragEnd) => void;
    onDropEnter?: (detail: DropEnterDetail) => void;
    onDropMove?: (detail: DropMoveDetail) => void;
    onDropExit?: (detail: DropExitDetail) => void;
    onDropActivate?: (detail: DropActivateDetail) => void;
    /** Return false to refuse the drop. The tree never changes the DOM for a drop; the host does. */
    onDrop?: (request: TreeDropRequest) => boolean | void;
    onLoadMore?: (detail: TreeLoadMoreDetail) => void;
}

export interface TreeHandle extends Controller<TreeOptions> {
    readonly selectedKeys: string[];
    readonly expandedKeys: string[];
    focusKey(key: string, options?: { preventScroll?: boolean }): boolean;
}
