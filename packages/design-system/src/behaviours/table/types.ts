/**
 * Public types of the Table behaviour (contract `table`). Type-only: importing this file
 * has no effect at run time.
 */
import type { SelectionBehavior, SelectionMode } from '../../internal/collection';
import type { Controller } from '../../internal/controller';
import type {
    DragEndDetail,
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
import type { ColumnSize } from './layout';

export type { ColumnSize, ColumnStaticSize } from './layout';

export type TableKey = string | number;
export type SortDirection = 'ascending' | 'descending';
export interface SortDescriptor {
    readonly column: string;
    readonly direction: SortDirection;
}
/** `selection` is the runtime default when the option is absent (useTableState.ts:147); `all` is set explicitly. */
export type DisabledBehavior = 'all' | 'selection';
export type EscapeKeyBehavior = 'clearSelection' | 'none';
export type KeyboardNavigationBehavior = 'arrow' | 'tab';
export type PressReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
export type SelectionReason = PressReason | 'select-all' | 'escape';
export type SortReason = PressReason;
export type ResizeReason = 'pointer' | 'keyboard';
export type ExpansionReason = PressReason;
/**
 * Keyed column sizes. A value is a CSS pixel number, a percentage (`'30%'`) or a flexible share (`'2fr'`).
 * Entry arrays are accepted too, so a host can pass widths across a serialising boundary.
 */
export type ColumnWidths = ReadonlyMap<string, ColumnSize> | Iterable<readonly [string, ColumnSize]>;

export interface SelectionRequest {
    /** `'all'` or the keys in collection order. */
    value: 'all' | string[];
    reason: SelectionReason;
    originalEvent?: Event;
}
export interface SelectionChange {
    value: 'all' | string[];
    reason: SelectionReason;
}
export interface SortRequest {
    value: SortDescriptor;
    reason: SortReason;
    originalEvent?: Event;
}
export interface ColumnResizeRequest {
    key: string;
    width: number;
    reason: ResizeReason;
}
export interface ColumnResizeDetail {
    phase: 'start' | 'resize' | 'end';
    /** Measured pixel widths of every leaf column. */
    widths: Map<string, number>;
    /** The column being resized. Set on every phase so the element can address its resizer. */
    key?: string;
    reason?: ResizeReason;
}
export interface ExpandedRequest {
    key: string;
    /** The requested expansion state. */
    value: boolean;
    reason: ExpansionReason;
    originalEvent?: Event;
}
export interface ExpandedChange {
    key: string;
    value: boolean;
    reason: ExpansionReason;
}
export interface ActionDetail {
    key: string;
    reason: PressReason;
    element: HTMLElement;
    /** The `href` of the row's link, when the row holds one. */
    href: string | null;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    originalEvent?: Event;
}
export interface LoadMoreDetail {
    reason: 'sentinel';
    direction: 'start' | 'end';
}

/** The keys a drag carries, as `getItems` sees them: the row dragged, or every selected row when it is selected. */
export interface TableDragItem {
    readonly [type: string]: string;
}
export interface TableDragAndDrop {
    /** The items a drag of `keys` carries. Required to make rows draggable. */
    getItems?: (keys: ReadonlySet<string>) => readonly TableDragItem[];
    getAllowedDropOperations?: () => readonly DropOperation[];
    /**
     * Which requests a drop may make. `reorder` moves a row between its siblings, `move` reparents it,
     * `insert` takes an outside drop between rows, `itemDrop` drops onto a row and `rootDrop` drops on the table.
     */
    routes?: readonly DropRoute[];
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?: (types: DragTypes, allowed: readonly DropOperation[], target: DropTarget) => DropOperation;
    shouldAcceptItemDrop?: (target: ItemDropTarget, types: DragTypes) => boolean;
    dropActivateDelay?: number;
    disabled?: boolean;
}
export interface TableDragStart extends DragStartDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface TableDragMove extends DragMoveDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
export interface TableDragEnd extends DragEndDetail {
    key: string;
    element: HTMLElement;
    keys: ReadonlySet<string>;
}
/** A drop request. `route` says which handler it reaches; null means no route can take it, so it is refused. */
export interface TableDropRequest extends DropRequest {
    route: DropRoute | null;
}

export interface TableOptions {
    selectionMode?: SelectionMode;
    selectedKeys?: Iterable<TableKey> | 'all';
    defaultSelectedKeys?: Iterable<TableKey> | 'all';
    disallowEmptySelection?: boolean;
    selectionBehavior?: SelectionBehavior;
    disabledKeys?: Iterable<TableKey>;
    disabledBehavior?: DisabledBehavior;
    escapeKeyBehavior?: EscapeKeyBehavior;
    keyboardNavigationBehavior?: KeyboardNavigationBehavior;
    /** Controlled sort. `undefined` leaves the sort uncontrolled; `null` means controlled and unsorted. */
    sortDescriptor?: SortDescriptor | null;
    defaultSortDescriptor?: SortDescriptor | null;
    /** Controlled column sizes. Undefined leaves widths uncontrolled. */
    columnWidths?: ColumnWidths;
    defaultColumnWidths?: ColumnWidths;
    /** Expanded branch rows. Undefined leaves expansion uncontrolled. */
    expandedKeys?: Iterable<TableKey>;
    defaultExpandedKeys?: Iterable<TableKey>;
    /** A load-more row is loading: no new request is sent until it is false again. */
    loading?: boolean;
    /** How far ahead of the sentinel a load starts, as a fraction of the scroll container (source default 1). */
    scrollOffset?: number;
    /** Return false to refuse a selection change. */
    onSelectionChange?: (request: SelectionRequest) => boolean | void;
    onSelectionCommit?: (change: SelectionChange) => void;
    /** Return false to refuse a sort request. */
    onSortRequest?: (request: SortRequest) => boolean | void;
    /** Return false to refuse one width change. A refused change is never applied. */
    onColumnResizeRequest?: (request: ColumnResizeRequest) => boolean | void;
    onColumnResize?: (detail: ColumnResizeDetail) => void;
    /** Return false to refuse an expansion change. */
    onExpandedRequest?: (request: ExpandedRequest) => boolean | void;
    onExpandedChange?: (change: ExpandedChange) => void;
    onAction?: (detail: ActionDetail) => void;
    onLoadMore?: (detail: LoadMoreDetail) => void;
    /** Row reordering and reparenting. Rows are draggable only when `getItems` is set. */
    dragAndDrop?: TableDragAndDrop;
    /** Return false to cancel a drag before it starts. */
    onDragStart?: (detail: TableDragStart) => boolean | void;
    onDragMove?: (detail: TableDragMove) => void;
    onDragEnd?: (detail: TableDragEnd) => void;
    onDropEnter?: (detail: DropEnterDetail) => void;
    onDropMove?: (detail: DropMoveDetail) => void;
    onDropExit?: (detail: DropExitDetail) => void;
    onDropActivate?: (detail: DropActivateDetail) => void;
    /** Return false to refuse a drop. The host applies the change itself, and a refused drop changes nothing. */
    onDrop?: (request: TableDropRequest) => boolean | void;
}

export interface TableHandle extends Controller<TableOptions> {
    /** Move DOM focus to a row's cell (`null` is the first header row). Returns false when no such cell is focusable. */
    focusKey: (key: string | null, cell?: number) => boolean;
    readonly focusedKey: string | null;
    readonly selectedKeys: 'all' | ReadonlySet<string>;
    readonly sortDescriptor: SortDescriptor | null;
    readonly columnWidths: ReadonlyMap<string, ColumnSize>;
    readonly expandedKeys: ReadonlySet<string>;
}
