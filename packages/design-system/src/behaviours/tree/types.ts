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
/** `touch` is the reason of a touch long press (decision 36, ruling D-36a): the shared reason vocabulary has it. */
export type TreeSelectionReason = 'pointer' | 'keyboard' | 'escape' | 'touch';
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

/**
 * One row of a virtualised tree's source (decision 37). `entries()` lists every row in document order, mounted or not, and
 * the tree derives visibility from `parentKey` and the expanded keys. `hasChildren` marks a branch whose children are not in
 * the list yet (a lazy branch).
 */
export interface TreeSourceEntry {
    readonly key: string;
    readonly textValue: string;
    readonly parentKey: string | null;
    readonly disabled?: boolean;
    readonly hasChildren?: boolean;
}

/** A rectangle in the layout's own coordinates. */
export interface TreeRect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/** The layout the page keys measure with (decision 14). The virtualizer handle satisfies it, and it answers for unmounted keys. */
export interface TreeLayout {
    rectOf(key: string): TreeRect | null;
    visibleRect(): TreeRect;
    contentSize(): { readonly width: number; readonly height: number };
}

/**
 * The model of a virtualised tree (decision 37). The host mounts the visible rows with a virtualizer on the same root and
 * passes this object as the tree's `source`. The tree never mounts rows itself.
 */
export interface TreeSource {
    entries(): readonly TreeSourceEntry[];
    /** Mount `key` if needed, scroll it into view, and return its element, or null when the key is not visible. */
    reveal(key: string): HTMLElement | null;
    /** Keep these keys mounted while they are outside the visible window (the focused row). */
    retain?(keys: readonly string[]): void;
    /** Layout rectangles for page keys. Without it, page keys measure only mounted rows. */
    layout?: TreeLayout;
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
    /** A virtualised model (decision 37). Omitted for a tree whose rows are all in the DOM. */
    source?: TreeSource;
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
    /** `part` is the load-more part that asked, so a host can tell which branch it belongs to (decision 32, D-32a). */
    onLoadMore?: (detail: TreeLoadMoreDetail, part: HTMLElement) => void;
}

export interface TreeHandle extends Controller<TreeOptions> {
    readonly selectedKeys: string[];
    readonly expandedKeys: string[];
    focusKey(key: string, options?: { preventScroll?: boolean }): boolean;
    /** Move the roving tab stop to `key` without focusing it. False for a missing or ineligible key (contract decision 39). */
    setStop(key: string): boolean;
}
