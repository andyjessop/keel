import { attachListBox, type HighlightTarget, type ListBoxHandle, type ListBoxOptions } from '../behaviours/listbox';
import { emit, register, UiElement } from './base';

/**
 * `ui-listbox`: the thin light-DOM adapter around the ListBox controller.
 * All behaviour lives in `behaviours/listbox`; this class maps scalar
 * attributes to options, callbacks to DOM events and commands to the handle.
 */
export class ListBoxElement extends UiElement<ListBoxOptions, ListBoxHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['none', 'single', 'multiple'] } },
        'selection-behavior': { key: 'selectionBehavior', type: { enum: ['toggle', 'replace'] } },
        'disabled-behavior': { key: 'disabledBehavior', type: { enum: ['all', 'selection'] } },
        layout: { key: 'layout', type: { enum: ['stack', 'grid'] } },
        orientation: { key: 'orientation', type: { enum: ['vertical', 'horizontal'] } },
        'escape-key-behavior': { key: 'escapeKeyBehavior', type: { enum: ['clearSelection', 'none'] } },
        'auto-focus': { key: 'autoFocus', type: { enum: ['true', 'first', 'last'] } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        'focus-wrap': { key: 'shouldFocusWrap', type: 'boolean' },
        'focus-on-hover': { key: 'shouldFocusOnHover', type: 'boolean' },
        'select-on-press-up': { key: 'shouldSelectOnPressUp', type: 'boolean' },
        actions: { key: 'actions', type: 'boolean' },
        loading: { key: 'loading', type: 'boolean' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-text', 'data-ui-action', 'data-ui-disabled', 'aria-disabled', 'hidden', 'href'];

    protected readonly family = 'listbox';

    /** There is no required part: an empty listbox is ready and shows its empty state. */
    protected partsComplete(): boolean {
        return true;
    }
    /** Optional parts never reattach the controller. */
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: ListBoxOptions): ListBoxHandle {
        return attachListBox(this, options);
    }
    protected eventOptions(): Partial<ListBoxOptions> {
        return {
            // The DOM cannot see listeners, so an element declares item actions explicitly.
            actions: this.hasAttribute('actions') || (this.options.actions ?? false),
            onSelectionChange: (request) => emit(this, 'ui-value-request', request),
            onSelectionCommit: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onAction: (detail) => {
                emit(detail.element, 'ui-action', detail);
            },
            onLoadMore: (detail) => {
                emit(this, 'ui-load-more', detail);
            },
            onDragStart: (detail) => emit(detail.element, 'ui-drag-start', detail),
            onDragMove: (detail) => {
                emit(detail.element, 'ui-drag-move', detail);
            },
            onDragEnd: (detail) => {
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
            onDrop: (request) => emit(this, 'ui-drop', request),
        };
    }
    /** Uncontrolled selection survives disconnect and reconnect. */
    protected override preserve(handle: ListBoxHandle, options: ListBoxOptions): Partial<ListBoxOptions> {
        return options.selectedKeys === undefined ? { defaultSelectedKeys: handle.selectedKeys } : {};
    }

    focusKey(key: string | null, options?: { preventScroll?: boolean }): boolean {
        return this.handle?.focusKey(key, options) ?? false;
    }
    highlight(target: HighlightTarget): string | null {
        return this.handle?.highlight(target) ?? null;
    }
    activateHighlighted(event?: Event): boolean {
        return this.handle?.activateHighlighted(event) ?? false;
    }
    get focusedKey(): string | null {
        return this.handle?.focusedKey ?? null;
    }
    get selectedKeys(): 'all' | ReadonlySet<string> {
        return this.handle?.selectedKeys ?? new Set<string>();
    }
    get selectionBehavior(): 'toggle' | 'replace' {
        return this.handle?.selectionBehavior ?? 'toggle';
    }
    get isEmpty(): boolean {
        return this.handle?.isEmpty ?? true;
    }
}

register('ui-listbox', ListBoxElement);
