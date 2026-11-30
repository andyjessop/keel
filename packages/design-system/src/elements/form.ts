/**
 * `ui-form`: a light-DOM wrapper around one native `<form data-ui-part="form">`.
 * All behaviour lives in `attachForm`; this element owns only its lifecycle.
 */
import { attachForm, type FormHandle, type FormOptions, type ValidationErrors, type ValidationResult } from '../behaviours/form';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiFormElement extends UiElement<FormOptions, FormHandle> {
    static override attributeOptions = {
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = [
        'required',
        'pattern',
        'minlength',
        'maxlength',
        'min',
        'max',
        'step',
        'type',
        'readonly',
        'form',
        'data-ui-validation-behavior',
        'data-ui-content',
    ];
    protected readonly family = 'form';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="form"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return owned(this, '[data-ui-part="form"]');
    }
    protected attachController(options: FormOptions): FormHandle {
        return attachForm(this, options);
    }
    protected eventOptions(): Partial<FormOptions> {
        return { onViewChange: (change) => void emit(this, 'ui-view-change', change) };
    }
    /** Keep server errors the user has already cleared from reappearing when the element is moved. */
    protected override preserve(handle: FormHandle): Partial<FormOptions> {
        return { validationErrors: handle.remainingServerErrors() };
    }

    /** The displayed validation of the first managed field with this name, or null. */
    validation(name: string): ValidationResult | null {
        return this.handle?.validation(name) ?? null;
    }
    /** The server snapshot minus the names the user has cleared. */
    remainingServerErrors(): ValidationErrors {
        return this.handle?.remainingServerErrors() ?? {};
    }
}

register('ui-form', UiFormElement);
