import { attachTable, type TableHandle, type TableOptions } from '../behaviours/table';
import { emit, register, UiElement } from './base';

/**
 * `ui-table`: the light-DOM adapter around the Table controller. The host
 * renders a native `<table data-ui-part="table">` inside the element. All
 * behaviour lives in `behaviours/table`; this class maps scalar attributes to
 * options, callbacks to DOM events and commands to the handle.
 *
 * A static table needs no element. Only the interactive grid uses `ui-table`.
 */
export class TableElement extends UiElement<TableOptions, TableHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['none', 'single', 'multiple'] } },
        'selection-behavior': { key: 'selectionBehavior', type: { enum: ['toggle', 'replace'] } },
        'disabled-behavior': { key: 'disabledBehavior', type: { enum: ['all', 'selection'] } },
        'escape-key-behavior': { key: 'escapeKeyBehavior', type: { enum: ['clearSelection', 'none'] } },
        'keyboard-navigation-behavior': { key: 'keyboardNavigationBehavior', type: { enum: ['arrow', 'tab'] } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        loading: { key: 'loading', type: 'boolean' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
    } as const;
    /** Attributes the controller does not write, whose change must reconcile the parts. */
    static override observedSubtreeAttributes = [
        'data-ui-key',
        'data-ui-part',
        'data-ui-sortable',
        'data-ui-disabled',
        'data-ui-parent',
        'data-ui-has-children',
        'data-ui-level',
        'data-ui-action',
        'data-ui-tree-column',
        'data-ui-direction',
        'data-width',
        'data-min-width',
        'data-max-width',
    ];

    protected readonly family = 'table';

    /** The grid needs its `<table>` part. */
    protected partsComplete(): boolean {
        return this.querySelector('[data-ui-part="table"]') !== null;
    }
    /** Optional and row parts never reattach the controller. */
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: TableOptions): TableHandle {
        return attachTable(this, options);
    }
    protected eventOptions(): Partial<TableOptions> {
        return {
            onSelectionChange: (request) => emit(this, 'ui-value-request', request),
            onSelectionCommit: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onSortRequest: (request) => emit(this, 'ui-sort-request', request),
            // The resizer is a value part (useTableColumnResize: a range input whose value is the width).
            // Its width request is cancelable on the resizer; a commit notice ends the adjustment.
            onColumnResizeRequest: (request) =>
                emit(this.resizerFor(request.key), 'ui-value-request', { value: request.width, key: request.key, reason: request.reason }),
            onColumnResize: (detail) => {
                emit(this, 'ui-column-resize', detail);
                if (detail.phase === 'end' && detail.key !== undefined) {
                    emit(this.resizerFor(detail.key), 'ui-value-commit', {
                        value: detail.widths.get(detail.key) ?? null,
                        key: detail.key,
                        reason: detail.reason,
                    });
                }
            },
            onExpandedRequest: (request) => emit(this, 'ui-expanded-request', request),
            onExpandedChange: (change) => emit(this, 'ui-expanded-change', change),
            onAction: (detail) => emit(this, 'ui-action', detail),
            onLoadMore: (detail) => emit(this, 'ui-load-more', detail),
            // Drag events go on the row being dragged; drop events go on the table. Names are the registered ones.
            onDragStart: (detail) => emit(detail.element, 'ui-drag-start', detail),
            onDragMove: (detail) => emit(detail.element, 'ui-drag-move', detail),
            onDragEnd: (detail) => emit(detail.element, 'ui-drag-end', detail),
            onDropEnter: (detail) => emit(this, 'ui-drop-enter', detail),
            onDropMove: (detail) => emit(this, 'ui-drop-move', detail),
            onDropExit: (detail) => emit(this, 'ui-drop-exit', detail),
            onDropActivate: (detail) => emit(this, 'ui-drop-activate', detail),
            onDrop: (request) => emit(this, 'ui-drop', request),
        };
    }
    /** The resizer of the column with this key. The controller owns the element; events are dispatched on it. */
    private resizerFor(key: string | undefined): HTMLElement {
        const resizer = this.querySelector<HTMLElement>(
            `[data-ui-part="column"][data-ui-key="${key ?? ''}"] [data-ui-part="column-resizer"]`,
        );
        return resizer ?? this;
    }
    /** Uncontrolled selection and expansion survive disconnect and reconnect. */
    protected override preserve(handle: TableHandle, options: TableOptions): Partial<TableOptions> {
        const kept: Partial<TableOptions> = {};
        if (options.selectedKeys === undefined) kept.defaultSelectedKeys = handle.selectedKeys;
        if (options.expandedKeys === undefined) kept.defaultExpandedKeys = [...handle.expandedKeys];
        return kept;
    }

    focusKey(key: string | null, cell?: number): boolean {
        return this.handle?.focusKey(key, cell) ?? false;
    }
    get focusedKey(): string | null {
        return this.handle?.focusedKey ?? null;
    }
    get selectedKeys(): 'all' | ReadonlySet<string> {
        return this.handle?.selectedKeys ?? new Set<string>();
    }
    get sortDescriptor() {
        return this.handle?.sortDescriptor ?? null;
    }
    get expandedKeys(): ReadonlySet<string> {
        return this.handle?.expandedKeys ?? new Set<string>();
    }
}

register('ui-table', TableElement);
