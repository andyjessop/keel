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
    } as const;
    /** Attributes the controller does not write, whose change must reconcile the parts. */
    static override observedSubtreeAttributes = ['data-ui-key', 'data-ui-part', 'data-ui-sortable', 'data-ui-disabled', 'data-min-width', 'data-max-width'];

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
            onColumnResize: (detail) => {
                emit(this, 'ui-column-resize', detail);
            },
        };
    }
    /** Uncontrolled selection survives disconnect and reconnect. */
    protected override preserve(handle: TableHandle, options: TableOptions): Partial<TableOptions> {
        return options.selectedKeys === undefined ? { defaultSelectedKeys: handle.selectedKeys } : {};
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
}

register('ui-table', TableElement);
