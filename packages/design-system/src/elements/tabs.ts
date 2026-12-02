/**
 * `ui-tabs`: a light-DOM wrapper around a host-rendered tab list and its
 * panels. All behaviour lives in `attachTabs`; this class supplies attributes,
 * readiness and events. Callbacks are replaced by the DOM events of the Tabs
 * contract: `ui-value-request`, `ui-value-change`, `ui-action` (on the link
 * tab) and `ui-view-change`.
 */
import { attachTabs, tabsPartsComplete, tabsStructure, type TabsHandle, type TabsOptions } from '../behaviours/tabs';
import { emit, register, UiElement } from './base';

export class TabsElement extends UiElement<TabsOptions, TabsHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
        activation: { key: 'activation', type: { enum: ['manual', 'automatic'] } },
        orientation: { key: 'orientation', type: { enum: ['horizontal', 'vertical'] } },
        'panel-mount': { key: 'panelMount', type: { enum: ['retained', 'selected'] } },
        disabled: { key: 'disabled', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-text', 'data-ui-disabled', 'data-ui-gated', 'aria-disabled', 'href'];
    protected readonly family = 'tabs';

    protected partsComplete(): boolean {
        return tabsPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return tabsStructure(this);
    }
    protected attachController(options: TabsOptions): TabsHandle {
        return attachTabs(this, options);
    }
    protected eventOptions(): Partial<TabsOptions> {
        return {
            onValueChange: (request) => emit(this, 'ui-value-request', request),
            onValueCommit: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onAction: (detail) => {
                emit(detail.element, 'ui-action', detail);
            },
            onViewChange: (detail) => {
                emit(this, 'ui-view-change', detail);
            },
        };
    }
    /** Uncontrolled only: keep the committed value across disconnect and reconnect. */
    protected override preserve(handle: TabsHandle, options: TabsOptions): Partial<TabsOptions> {
        return options.value === undefined ? { defaultValue: handle.value } : {};
    }

    /** The committed selection, or null. */
    get value(): string | null {
        return this.handle?.value ?? null;
    }
    /** The tab that holds the roving tab stop, or null. */
    get focusedKey(): string | null {
        return this.handle?.focusedKey ?? null;
    }
    get viewRevision(): number {
        return this.handle?.viewRevision ?? 0;
    }
    get acknowledgedRevision(): number {
        return this.handle?.acknowledgedRevision ?? 0;
    }
    /** Focus a tab without selecting it. False while not attached or when the tab cannot take focus. */
    focusKey(key: string | number | null, options?: { preventScroll?: boolean }): boolean {
        return this.handle?.focusKey(key, options) ?? false;
    }
}

register('ui-tabs', TabsElement);
