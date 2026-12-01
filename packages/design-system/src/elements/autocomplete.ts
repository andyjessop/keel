/**
 * `ui-autocomplete`: the light-DOM adapter around the Autocomplete controller.
 * All behaviour lives in `behaviours/autocomplete`. The element maps its
 * attributes to options, the request callback to a cancelable DOM event, and
 * exposes the accepted query and generation as read-only properties.
 */
import {
    type AutocompleteHandle,
    type AutocompleteOptions,
    attachAutocomplete,
    autocompletePartsComplete,
    autocompleteStructure,
} from '../behaviours/autocomplete';
import { emit, register, UiElement } from './base';

export class UiAutocompleteElement extends UiElement<AutocompleteOptions, AutocompleteHandle> {
    static override attributeOptions = {
        'default-input-value': { key: 'defaultInputValue', type: 'string' },
        'disable-auto-focus-first': { key: 'disableAutoFocusFirst', type: 'boolean' },
        'disable-virtual-focus': { key: 'disableVirtualFocus', type: 'boolean' },
    } as const;
    /** Host changes that alter what the filter sees or what the collection exposes. */
    static override observedSubtreeAttributes = ['hidden', 'data-ui-text', 'aria-disabled'];

    protected readonly family = 'autocomplete';

    protected partsComplete(): boolean {
        return autocompletePartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return autocompleteStructure(this);
    }
    protected attachController(options: AutocompleteOptions): AutocompleteHandle {
        return attachAutocomplete(this, options);
    }
    protected eventOptions(): Partial<AutocompleteOptions> {
        return {
            onInputRequest: (request) => emit(this, 'ui-input-request', request),
        };
    }
    /** An uncontrolled query survives disconnect and reconnect. A controlled one belongs to the host. */
    protected override preserve(handle: AutocompleteHandle, options: AutocompleteOptions): Partial<AutocompleteOptions> {
        return options.inputValue === undefined ? { restoredInputValue: handle.inputValue } : {};
    }

    /** The accepted query. Empty until the element is ready. */
    get inputValue(): string {
        return this.handle?.inputValue ?? '';
    }
    /** The key of the highlighted item, or null. */
    get focusedKey(): string | null {
        return this.handle?.focusedKey ?? null;
    }
    /** Increases each time the accepted query changes. */
    get generation(): number {
        return this.handle?.generation ?? 0;
    }
}

register('ui-autocomplete', UiAutocompleteElement);
