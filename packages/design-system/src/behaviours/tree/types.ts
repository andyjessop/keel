/**
 * Public types of the tree controller (contract `docs/implementation/contracts/tree.md`).
 * The controller and the element import these; the React adapter imports them through
 * `behaviours/tree`.
 */
import type { SelectionBehavior, SelectionMode } from '../../internal/collection';
import type { ChangeHandler, Controller } from '../../internal/controller';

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
    onSelectionChange?: ChangeHandler<TreeSelectionRequest>;
    onSelectionCommit?: (change: TreeSelectionChange) => void;
    onExpandedChange?: ChangeHandler<TreeExpansionRequest>;
    onExpandedCommit?: (change: TreeExpansionChange) => void;
    onAction?: (detail: TreeActionDetail) => void;
}

export interface TreeHandle extends Controller<TreeOptions> {
    readonly selectedKeys: string[];
    readonly expandedKeys: string[];
    focusKey(key: string, options?: { preventScroll?: boolean }): boolean;
}
