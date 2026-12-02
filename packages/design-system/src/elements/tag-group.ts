import { attachTagGroup, type TagGroupHandle, type TagGroupOptions } from '../behaviours/tag-group';
import { emit, register, UiElement } from './base';
import { owned } from '../internal/controller';

/**
 * `ui-tag-group`: the thin light-DOM adapter around the TagGroup controller.
 * All behaviour lives in `behaviours/tag-group`; this class maps scalar
 * attributes to options, callbacks to DOM events and commands to the handle.
 */
export class TagGroupElement extends UiElement<TagGroupOptions, TagGroupHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['none', 'single', 'multiple'] } },
        'selection-behavior': { key: 'selectionBehavior', type: { enum: ['toggle', 'replace'] } },
        'escape-key-behavior': { key: 'escapeKeyBehavior', type: { enum: ['clearSelection', 'none'] } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        'allows-removing': { key: 'allowsRemoving', type: 'boolean' },
        'select-on-press-up': { key: 'shouldSelectOnPressUp', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-key', 'data-ui-text', 'data-ui-action', 'data-ui-disabled', 'aria-disabled', 'hidden', 'disabled'];

    protected readonly family = 'tag-group';

    /** The list is the one required part. Without it the group cannot hold tags and reports the error. */
    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="list"]').length === 1;
    }
    /** Replacing the list reattaches the controller; label, description and empty parts never do. */
    protected structure(): readonly unknown[] {
        return owned(this, '[data-ui-part="list"]');
    }
    protected attachController(options: TagGroupOptions): TagGroupHandle {
        return attachTagGroup(this, options);
    }
    protected eventOptions(): Partial<TagGroupOptions> {
        return {
            onSelectionChange: (request) => emit(this, 'ui-value-request', request),
            onSelectionCommit: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onRemove: (request) => emit(this, 'ui-remove-request', request),
            onNavigate: (detail) => emit(this, 'ui-navigate-request', detail),
            // Action events are dispatched on the tag, as grid-list dispatches `ui-action` on its row.
            onAction: (detail) => {
                emit(detail.element, 'ui-action', detail);
            },
        };
    }
    /** Uncontrolled selection survives disconnect and reconnect. */
    protected override preserve(handle: TagGroupHandle, options: TagGroupOptions): Partial<TagGroupOptions> {
        return options.selectedKeys === undefined ? { defaultSelectedKeys: handle.selectedKeys } : {};
    }

    focusKey(key: string | null, options?: { preventScroll?: boolean }): boolean {
        return this.handle?.focusKey(key, options) ?? false;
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

register('ui-tag-group', TagGroupElement);
