/**
 * `<ui-toolbar>`: a light-DOM container for a set of controls. The host supplies the name
 * (`aria-label` or `aria-labelledby`) and the children. `attachToolbar` owns the role, the
 * `aria-orientation` and the orientation state extension, and the arrow-key navigation.
 * The element has no required part, so it is ready as soon as it is connected.
 */
import { attachToolbar, type ToolbarHandle, type ToolbarOptions } from '../behaviours/toolbar';
import { register, UiElement } from './base';

export class UiToolbarElement extends UiElement<ToolbarOptions, ToolbarHandle> {
    static override attributeOptions = {
        orientation: { key: 'orientation', type: { enum: ['horizontal', 'vertical'] } },
    } as const;
    protected readonly family = 'toolbar';

    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: ToolbarOptions): ToolbarHandle {
        return attachToolbar(this, options);
    }
    protected eventOptions(): Partial<ToolbarOptions> {
        return {};
    }
}

register('ui-toolbar', UiToolbarElement);
