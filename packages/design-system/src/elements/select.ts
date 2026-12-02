/**
 * `ui-select`: the thin light-DOM adapter around the Select controller.
 * All behaviour lives in `behaviours/select`; this class maps scalar
 * attributes to options, callbacks to DOM events and commands to the handle.
 */
import {
    attachSelect,
    type FocusStrategy,
    publicValue,
    type SelectHandle,
    type SelectOptions,
    selectPartsComplete,
    selectStructure,
    type ValidationResult,
} from '../behaviours/select';
import { emit, register, UiElement } from './base';

export class UiSelectElement extends UiElement<SelectOptions, SelectHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['single', 'multiple'] } },
        'default-value': { key: 'defaultValue', type: 'string' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
        placeholder: { key: 'placeholder', type: 'string' },
        name: { key: 'name', type: 'string' },
        form: { key: 'form', type: 'string' },
        autocomplete: { key: 'autoComplete', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
        'close-on-select': { key: 'shouldCloseOnSelect', type: 'boolean' },
        'allows-empty-collection': { key: 'allowsEmptyCollection', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
        loading: { key: 'loading', type: 'boolean' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-text', 'data-ui-disabled', 'aria-disabled', 'hidden', 'data-ui-content'];

    protected readonly family = 'select';

    protected partsComplete(): boolean {
        return selectPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return selectStructure(this);
    }
    protected attachController(options: SelectOptions): SelectHandle {
        return attachSelect(this, options);
    }
    protected eventOptions(): Partial<SelectOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onOpenRequest: (request) => emit(this, 'ui-open-request', request),
            onOpenChange: (open) => {
                emit(this, 'ui-open-change', { open });
            },
            onLoadMore: (detail) => {
                emit(this, 'ui-load-more', detail);
            },
            onViewChange: (change) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    /** An uncontrolled committed value (and the reset baseline) survives disconnect and reconnect. */
    protected override preserve(handle: SelectHandle, options: SelectOptions): Partial<SelectOptions> {
        if (options.value !== undefined || options.selectedKey !== undefined) return {};
        const keys = (value: unknown): string[] => (Array.isArray(value) ? [...value] : value === null || value === undefined ? [] : [String(value)]);
        const baseline = options.defaultValue !== undefined ? keys(options.defaultValue) : options.defaultSelectedKey !== undefined ? keys(options.defaultSelectedKey) : undefined;
        return {
            restoredValue: keys(handle.value),
            ...(baseline ? {} : { restoredBaseline: options.restoredBaseline ?? [] }),
        };
    }

    show(focus?: FocusStrategy): void {
        this.handle?.show(focus);
    }
    hide(): void {
        this.handle?.hide();
    }
    toggle(focus?: FocusStrategy): void {
        this.handle?.toggle(focus);
    }
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
    /** The accepted value; empty while the element is not attached. */
    get value(): string | null | string[] {
        return this.handle?.value ?? publicValue(this.options.selectionMode === 'multiple' ? 'multiple' : 'single', []);
    }
    get isOpen(): boolean {
        return this.handle?.isOpen ?? false;
    }
    get isEmpty(): boolean {
        return this.handle?.isEmpty ?? true;
    }
    get selectedText(): string {
        return this.handle?.selectedText ?? '';
    }
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
}

register('ui-select', UiSelectElement);
