import {
    attachTree,
    type TreeActionDetail,
    type TreeExpansionChange,
    type TreeExpansionRequest,
    type TreeHandle,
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
    } as const;
    static override observedSubtreeAttributes = ['data-ui-owner', 'data-ui-has-children', 'data-ui-disabled', 'data-ui-focus-mode', 'aria-disabled', 'data-ui-text'];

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
    get selectedKeys(): readonly string[] {
        return this.handle?.selectedKeys ?? [];
    }
    get expandedKeys(): readonly string[] {
        return this.handle?.expandedKeys ?? [];
    }
}

register('ui-tree', TreeElement);
