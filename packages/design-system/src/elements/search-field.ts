/**
 * `ui-search-field`: a light-DOM wrapper around one native input (`data-ui-part="input"`),
 * an optional native clear button (`data-ui-part="clear"`), and the form field's label,
 * description and error parts. All behaviour lives in `attachSearchField`; this class
 * supplies attributes, readiness and events.
 */
import {
    attachSearchField,
    searchFieldStructure,
    type SearchFieldHandle,
    type SearchFieldOptions,
} from '../behaviours/search-field';
import type { ValidationResult } from '../behaviours/text-field';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiSearchFieldElement extends UiElement<SearchFieldOptions, SearchFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = [
        'required',
        'pattern',
        'minlength',
        'maxlength',
        'type',
        'readonly',
        'form',
        'data-ui-validation-behavior',
        'data-ui-content',
    ];
    protected readonly family = 'search-field';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachSearchField then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return searchFieldStructure(this);
    }
    protected attachController(options: SearchFieldOptions): SearchFieldHandle {
        return attachSearchField(this, options);
    }
    protected eventOptions(): Partial<SearchFieldOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onSubmitRequest: (request) => emit(this, 'ui-submit-request', request),
        };
    }

    /** The accepted query; empty while the element is not attached. */
    get value(): string {
        return this.handle?.value ?? '';
    }
    /** True while an IME composition is in progress. */
    get composing(): boolean {
        return this.handle?.composing ?? false;
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Focus the input part. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-search-field', UiSearchFieldElement);
