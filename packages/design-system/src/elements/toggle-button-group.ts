import {
    attachToggleButtonGroup,
    groupValidity,
    type ToggleButtonGroupHandle,
    type ToggleButtonGroupOptions,
} from '../behaviours/toggle-button-group';
import { emit, register, UiElement } from './base';

/**
 * `<ui-toggle-button-group>`: a light-DOM wrapper around owned native `<button data-ui-part="toggle">`
 * items. It never replaces them. Behaviour lives in `attachToggleButtonGroup`. This class supplies the
 * attributes, readiness, DOM events and the `selectedKeys` readout.
 *
 * `selectedKeys` and `defaultSelectedKeys` are properties only: a key list is not a scalar attribute.
 */
export class ToggleButtonGroupElement extends UiElement<ToggleButtonGroupOptions, ToggleButtonGroupHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['single', 'multiple'] } },
        orientation: { key: 'orientation', type: { enum: ['horizontal', 'vertical'] } },
        'disallow-empty-selection': { key: 'disallowEmptySelection', type: 'boolean' },
        disabled: { key: 'disabled', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-value'];
    protected readonly family = 'toggle-button-group';

    protected partsComplete(): boolean {
        // An empty group is valid. Invalid items are reported through the structure below.
        return true;
    }
    /** The validity of the owned items. A change between valid and invalid reattaches the group (G-17). */
    protected structure(): readonly unknown[] {
        return [groupValidity(this)];
    }
    protected attachController(options: ToggleButtonGroupOptions): ToggleButtonGroupHandle {
        return attachToggleButtonGroup(this, options);
    }
    protected eventOptions(): Partial<ToggleButtonGroupOptions> {
        return {
            // emit returns false when the request was cancelled with preventDefault(), which refuses an uncontrolled change.
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            // Item press phases are dispatched on the item, not on the group.
            onPressPhase: (detail, item) => {
                emit(item, 'ui-press', detail);
            },
        };
    }
    /** An uncontrolled selection survives disconnect and reattach; a controlled one never does. */
    protected override preserve(handle: ToggleButtonGroupHandle, options: ToggleButtonGroupOptions): Partial<ToggleButtonGroupOptions> {
        return options.selectedKeys === undefined ? { defaultSelectedKeys: handle.selectedKeys } : {};
    }
    /** The accepted selection in collection order, or null while the element is not attached. */
    get selectedKeys(): string[] | null {
        return this.handle?.selectedKeys ?? null;
    }
}

register('ui-toggle-button-group', ToggleButtonGroupElement);
