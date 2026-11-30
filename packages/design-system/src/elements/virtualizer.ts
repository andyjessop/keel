import { attachVirtualizer, type VirtualizerHandle, type VirtualizerOptions } from '../behaviours/virtualizer';
import type { ItemDropTarget } from '../internal/dnd';
import { owned } from '../internal/controller';
import { register, UiElement } from './base';

/**
 * `<ui-virtualizer>`: the element is the scroll viewport. Its one
 * `[data-ui-part="render-region"]` child is the only element the renderer sizes.
 * Structured inputs (layouts, the model and the render callbacks) are options.
 * Only the viewport size and the scroll direction are attributes.
 */
export class UiVirtualizerElement extends UiElement<VirtualizerOptions, VirtualizerHandle> {
    static override attributeOptions = {
        'scroll-direction': { key: 'scrollDirection', type: { enum: ['horizontal', 'vertical', 'both'] } },
        'viewport-width': { key: 'viewportWidth', type: 'number' },
        'viewport-height': { key: 'viewportHeight', type: 'number' },
        'should-observe-item-size': { key: 'shouldObserveItemSize', type: 'boolean' },
    } as const;

    protected readonly family = 'virtualizer';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="render-region"]').length === 1;
    }
    protected structure(): readonly unknown[] {
        return owned(this, '[data-ui-part="render-region"]');
    }
    protected attachController(options: VirtualizerOptions): VirtualizerHandle {
        return attachVirtualizer(this, options);
    }
    protected eventOptions(): Partial<VirtualizerOptions> {
        return {};
    }

    reveal(key: string): HTMLElement | null {
        return this.handle?.reveal(key) ?? null;
    }
    retain(keys: Iterable<string>): void {
        this.handle?.retain(keys);
    }
    elementFor(key: string): HTMLElement | null {
        return this.handle?.elementFor(key) ?? null;
    }
    mountedKeys(): string[] {
        return this.handle?.mountedKeys() ?? [];
    }
    keyAtPoint(clientX: number, clientY: number): string | null {
        return this.handle?.keyAtPoint(clientX, clientY) ?? null;
    }
    /** Scrolls the viewport by an offset (HTMLElement.scrollBy keeps its own signature). */
    /** Show the drop indicator for a target (renderDropIndicator), or hide it. */
    setDropTarget(target: ItemDropTarget | null): void {
        this.handle?.setDropTarget(target);
    }
    scrollViewportBy(dx: number, dy: number): void {
        this.handle?.scrollBy(dx, dy);
    }
}

register('ui-virtualizer', UiVirtualizerElement);
