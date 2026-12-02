import {
    attachMenu,
    type MenuHandle,
    type MenuOptions,
    type SelectionMode,
} from '../behaviours/menu';
import { menuPartsComplete, menuStructure } from '../behaviours/menu/model';
import { ESCAPE_BEHAVIOURS, SELECTION_MODES, TRIGGER_MODES } from '../behaviours/menu/options';
import { PLACEMENTS } from '../internal/overlay';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-menu>`: a thin light-DOM adapter around `attachMenu`. Parts are the
 * root `trigger` and `popup`, with items, sections and `submenu` wrappers
 * inside the popup. Structured options (key sets, channels, functions) are
 * properties only; `open` is never an attribute.
 */
export class MenuElement extends UiElement<MenuOptions, MenuHandle> {
    static override attributeOptions = {
        trigger: { key: 'trigger', type: { enum: TRIGGER_MODES } },
        disabled: { key: 'disabled', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        placement: { key: 'placement', type: { enum: PLACEMENTS } },
        offset: { key: 'offset', type: 'number' },
        'cross-offset': { key: 'crossOffset', type: 'number' },
        'container-padding': { key: 'containerPadding', type: 'number' },
        'max-height': { key: 'maxHeight', type: 'number' },
        'skip-animation': { key: 'skipAnimation', type: 'boolean' },
        'selection-mode': { key: 'selectionMode', type: { enum: SELECTION_MODES } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        'escape-key-behavior': { key: 'escapeKeyBehavior', type: { enum: ESCAPE_BEHAVIOURS } },
        'submenu-delay': { key: 'submenuDelay', type: 'number' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
        loading: { key: 'loading', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = [
        'data-ui-item',
        'data-ui-text',
        'data-ui-disabled',
        'aria-disabled',
        'data-ui-close-on-select',
        'data-ui-selection-mode',
        'data-ui-disallow-empty-selection',
        'data-ui-delay',
        'data-ui-scroll-offset',
        'hidden',
        'href',
    ] as const;

    protected readonly family = 'menu';

    protected partsComplete(): boolean {
        return menuPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return menuStructure(this);
    }
    protected attachController(options: MenuOptions): MenuHandle {
        return attachMenu(this, options);
    }
    protected eventOptions(): Partial<MenuOptions> {
        return {
            onOpenRequest: (request) => (emit(this, 'ui-open-request', request) ? undefined : false),
            onLevelOpenChange: ({ element, open, level, key }) => {
                emit(element, 'ui-open-change', { open, level, key });
            },
            onValueRequest: (request) => (emit(request.element, 'ui-value-request', request) ? undefined : false),
            onValueChange: (change) => {
                emit(change.element, 'ui-value-change', change);
            },
            onAction: (detail) => {
                emit(detail.element, 'ui-action', detail);
            },
            onLoadMore: (detail) => {
                emit(detail.element ?? this, 'ui-load-more', { reason: detail.reason, key: detail.key });
            },
        };
    }
    protected override preserve(handle: MenuHandle, options: MenuOptions): Partial<MenuOptions> {
        const saved = handle.uncontrolled();
        const out: { defaultSelectedKeys?: 'all' | string[]; channels?: Record<string, NonNullable<MenuOptions['channels']>[string]> } = {};
        if (saved['']) out.defaultSelectedKeys = saved[''];
        const channels: Record<string, NonNullable<MenuOptions['channels']>[string]> = { ...(options.channels ?? {}) };
        let any = false;
        for (const [id, keys] of Object.entries(saved)) {
            if (id === '') continue;
            channels[id] = { ...(options.channels?.[id] ?? {}), defaultSelectedKeys: keys };
            any = true;
        }
        if (any) out.channels = channels;
        return out;
    }

    open(focus?: 'first' | 'last' | null): void {
        this.handle?.open(focus);
    }
    show(): void {
        this.handle?.show();
    }
    hide(): void {
        this.handle?.hide();
    }
    get isOpen(): boolean {
        return this.handle?.isOpen ?? false;
    }
    get openSubmenus(): readonly string[] {
        return this.handle?.openSubmenus ?? [];
    }
    get focusedKey(): string | null {
        return this.handle?.focusedKey ?? null;
    }
    selectedKeys(channel?: string): 'all' | ReadonlySet<string> {
        return this.handle?.selectedKeys(channel) ?? new Set();
    }
}

register('ui-menu', MenuElement);
export type { SelectionMode };
