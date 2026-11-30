/**
 * `ui-combobox`: the thin light-DOM adapter around the ComboBox controller.
 * All behaviour lives in `behaviours/combobox`; this class maps scalar
 * attributes to options, callbacks to DOM events and commands to the handle.
 */
import {
    attachCombobox,
    type ComboBoxHandle,
    type ComboBoxOptions,
    comboBoxPartsComplete,
    comboBoxStructure,
    type FocusStrategy,
    publicValue,
    type ValidationResult,
} from '../behaviours/combobox';
import { emit, register, UiElement } from './base';

export class UiComboboxElement extends UiElement<ComboBoxOptions, ComboBoxHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['single', 'multiple'] } },
        'default-value': { key: 'defaultValue', type: 'string' },
        'default-input-value': { key: 'defaultInputValue', type: 'string' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
        'form-value': { key: 'formValue', type: { enum: ['key', 'text'] } },
        'menu-trigger': { key: 'menuTrigger', type: { enum: ['input', 'focus', 'manual'] } },
        filter: { key: 'filter', type: { enum: ['host', 'contains'] } },
        result: { key: 'result', type: { enum: ['none', 'success', 'error', 'cancelled'] } },
        name: { key: 'name', type: 'string' },
        form: { key: 'form', type: 'string' },
        'value-placeholder': { key: 'valuePlaceholder', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
        'allows-custom-value': { key: 'allowsCustomValue', type: 'boolean' },
        'allows-empty-collection': { key: 'allowsEmptyCollection', type: 'boolean' },
        'focus-wrap': { key: 'shouldFocusWrap', type: 'boolean' },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
        loading: { key: 'loading', type: 'boolean' },
        stale: { key: 'stale', type: 'boolean' },
        'scroll-offset': { key: 'scrollOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-text', 'data-ui-disabled', 'aria-disabled', 'hidden', 'data-ui-content', 'data-ui-key'];

    protected readonly family = 'combobox';

    protected partsComplete(): boolean {
        return comboBoxPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return comboBoxStructure(this);
    }
    protected attachController(options: ComboBoxOptions): ComboBoxHandle {
        return attachCombobox(this, options);
    }
    protected eventOptions(): Partial<ComboBoxOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onInputRequest: (request) => emit(this, 'ui-input-request', request),
            onOpenChange: (open, trigger) => {
                emit(this, 'ui-open-change', open ? { open, trigger } : { open });
            },
            onLoadMore: (detail) => {
                emit(this, 'ui-load-more', detail);
            },
            onViewChange: (change) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    /** An uncontrolled committed value, the reset baseline and the query survive disconnect and reconnect. */
    protected override preserve(handle: ComboBoxHandle, options: ComboBoxOptions): Partial<ComboBoxOptions> {
        const keys = (value: unknown): string[] => (Array.isArray(value) ? [...value] : value === null || value === undefined ? [] : [String(value)]);
        const out: Partial<ComboBoxOptions> = {};
        if (options.value === undefined && options.selectedKey === undefined) {
            out.restoredValue = keys(handle.value);
            const baseline = options.defaultValue !== undefined ? keys(options.defaultValue) : options.defaultSelectedKey !== undefined ? keys(options.defaultSelectedKey) : undefined;
            if (!baseline) out.restoredBaseline = options.restoredBaseline ?? [];
        }
        if (options.inputValue === undefined) out.restoredInputValue = handle.inputValue;
        return out;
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
    clear(): void {
        this.handle?.clear();
    }
    remove(key?: string): void {
        if (key === undefined) super.remove();
        else this.handle?.remove(key);
    }
    get value(): string | null | string[] {
        return this.handle?.value ?? publicValue(this.options.selectionMode === 'multiple' ? 'multiple' : 'single', []);
    }
    get inputValue(): string {
        return this.handle?.inputValue ?? '';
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
    get composing(): boolean {
        return this.handle?.composing ?? false;
    }
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
}

register('ui-combobox', UiComboboxElement);
