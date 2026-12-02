import {
    attachTree,
    type TreeActionDetail,
    type TreeDragEnd,
    type TreeDragMove,
    type TreeDragStart,
    type TreeDropRequest,
    type TreeExpansionChange,
    type TreeExpansionRequest,
    type TreeHandle,
    type TreeLoadMoreDetail,
    type TreeOptions,
    type TreeSelectionChange,
    type TreeSelectionRequest,
} from '../behaviours/tree';
import { emit, register, UiElement } from './base';

/**
 * `ui-tree`: the light-DOM adapter around the tree controller. Attributes map to
 * options, controller callbacks become registered DOM events, and commands proxy
 * to the handle. Behaviour lives in `behaviours/tree`.
 */
export class TreeElement extends UiElement<TreeOptions, TreeHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['none', 'single', 'multiple'] } },
        'selection-behavior': { key: 'selectionBehavior', type: { enum: ['toggle', 'replace'] } },
        'disabled-behavior': { key: 'disabledBehavior', type: { enum: ['all', 'selection'] } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        'keyboard-navigation-behavior': { key: 'keyboardNavigationBehavior', type: { enum: ['arrow', 'tab'] } },
        actions: { key: 'actions', type: 'boolean' },
        loading: { key: 'loading', type: 'boolean' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-owner', 'data-ui-has-children', 'data-ui-disabled', 'data-ui-focus-mode', 'data-ui-arrow-navigation', 'aria-disabled', 'data-ui-text'];

    protected readonly family = 'tree';

    /** There is no required part: an empty tree is ready and has no rows. */
    protected partsComplete(): boolean {
        return true;
    }
    /** No structural part, so a change never reattaches the controller. */
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: TreeOptions): TreeHandle {
        return attachTree(this, options);
    }
    protected eventOptions(): Partial<TreeOptions> {
        return {
            onSelectionChange: (request: TreeSelectionRequest) => emit(this, 'ui-value-request', request),
            onSelectionCommit: (change: TreeSelectionChange) => {
                emit(this, 'ui-value-change', change);
            },
            onExpandedChange: (request: TreeExpansionRequest) => emit(this, 'ui-expanded-request', request),
            onExpandedCommit: (change: TreeExpansionChange) => {
                emit(this, 'ui-expanded-change', change);
            },
            onAction: (detail: TreeActionDetail) => {
                emit(detail.element, 'ui-action', detail);
            },
            // The event's target is the load-more part that asked, so a host can tell which branch it belongs to (D-32a).
            onLoadMore: (detail: TreeLoadMoreDetail, part: HTMLElement) => {
                emit(part, 'ui-load-more', detail);
            },
            onDragStart: (detail: TreeDragStart) => emit(detail.element, 'ui-drag-start', detail),
            onDragMove: (detail: TreeDragMove) => {
                emit(detail.element, 'ui-drag-move', detail);
            },
            onDragEnd: (detail: TreeDragEnd) => {
                emit(detail.element, 'ui-drag-end', detail);
            },
            onDropEnter: (detail) => {
                emit(this, 'ui-drop-enter', detail);
            },
            onDropMove: (detail) => {
                emit(this, 'ui-drop-move', detail);
            },
            onDropExit: (detail) => {
                emit(this, 'ui-drop-exit', detail);
            },
            onDropActivate: (detail) => {
                emit(this, 'ui-drop-activate', detail);
            },
            onDrop: (request: TreeDropRequest) => emit(this, 'ui-drop', request),
        };
    }
    /** Uncontrolled selection and expansion survive disconnect and reconnect. */
    protected override preserve(handle: TreeHandle, options: TreeOptions): Partial<TreeOptions> {
        return {
            ...(options.selectedKeys === undefined ? { defaultSelectedKeys: handle.selectedKeys } : {}),
            ...(options.expandedKeys === undefined ? { defaultExpandedKeys: handle.expandedKeys } : {}),
        };
    }

    focusKey(key: string, options?: { preventScroll?: boolean }): boolean {
        return this.handle?.focusKey(key, options) ?? false;
    }
    /** Move the roving stop to `key` without focusing it (decision 39). False for a missing or ineligible key. */
    setStop(key: string): boolean {
        return this.handle?.setStop(key) ?? false;
    }
    get selectedKeys(): readonly string[] {
        return this.handle?.selectedKeys ?? [];
    }
    get expandedKeys(): readonly string[] {
        return this.handle?.expandedKeys ?? [];
    }
}

register('ui-tree', TreeElement);
