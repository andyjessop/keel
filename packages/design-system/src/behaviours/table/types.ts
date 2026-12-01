/**
 * Public types of the Table behaviour (contract `table`, phase A). Type-only:
 * importing this file has no effect at run time.
 */
import type { SelectionBehavior, SelectionMode } from '../../internal/collection';
import type { Controller } from '../../internal/controller';

export type TableKey = string | number;
export type SortDirection = 'ascending' | 'descending';
export interface SortDescriptor {
    readonly column: string;
    readonly direction: SortDirection;
}
export type DisabledBehavior = 'all' | 'selection';
export type EscapeKeyBehavior = 'clearSelection' | 'none';
export type KeyboardNavigationBehavior = 'arrow' | 'tab';
export type PressReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
export type SelectionReason = PressReason | 'select-all' | 'escape';
export type SortReason = PressReason;
export type ResizeReason = 'pointer' | 'keyboard';
/** Keyed width map. A width is a CSS pixel length of the column header. Entry arrays are accepted too, which lets a host pass widths across a serialising boundary. */
export type ColumnWidths = ReadonlyMap<string, number> | Iterable<readonly [string, number]>;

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
    widths: Map<string, number>;
    /** The column being resized. Set on every phase so the element can address its resizer. */
    key?: string;
    reason?: ResizeReason;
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
    /** Controlled column widths. Undefined leaves widths uncontrolled. */
    columnWidths?: ColumnWidths;
    defaultColumnWidths?: ColumnWidths;
    /** Return false to refuse a selection change. */
    onSelectionChange?: (request: SelectionRequest) => boolean | void;
    onSelectionCommit?: (change: SelectionChange) => void;
    /** Return false to refuse a sort request. */
    onSortRequest?: (request: SortRequest) => boolean | void;
    /** Return false to refuse one width change. A refused change is never applied. */
    onColumnResizeRequest?: (request: ColumnResizeRequest) => boolean | void;
    onColumnResize?: (detail: ColumnResizeDetail) => void;
}

export interface TableHandle extends Controller<TableOptions> {
    /** Move DOM focus to a row's cell (`null` is the header row). Returns false when no such cell is focusable. */
    focusKey: (key: string | null, cell?: number) => boolean;
    readonly focusedKey: string | null;
    readonly selectedKeys: 'all' | ReadonlySet<string>;
    readonly sortDescriptor: SortDescriptor | null;
    readonly columnWidths: ColumnWidths;
}
