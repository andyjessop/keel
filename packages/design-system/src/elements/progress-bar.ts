/**
 * `<ui-progress-bar>`: a light-DOM host for one `[data-ui-part="progress-bar"]` element.
 * The host sets the value as attributes (`value`, `min-value`, `max-value`, `value-label`,
 * `locale`, and the presence flag `is-indeterminate`); `formatOptions` is a structured option
 * and is set through `.options`. `attachProgressBar` writes the part's role and ARIA values. The
 * element is ready once the part is present and attached. It dispatches no events, because a
 * progress indicator reports progress and does not request changes.
 */
import { attachProgressBar, type ProgressBarHandle, type ProgressBarOptions } from '../behaviours/progress-bar';
import { owned } from '../internal/controller';
import { register, UiElement } from './base';

export class UiProgressBarElement extends UiElement<ProgressBarOptions, ProgressBarHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'number' },
        'min-value': { key: 'minValue', type: 'number' },
        'max-value': { key: 'maxValue', type: 'number' },
        'is-indeterminate': { key: 'isIndeterminate', type: 'boolean' },
        'value-label': { key: 'valueLabel', type: 'string' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // `lang` changes the value text's locale. The controller's own writes are not observed.
    static override observedSubtreeAttributes = ['lang'];

    protected readonly family = 'progress-bar';

    protected partsComplete(): boolean {
        // Presence only: a duplicate or native part is reported by the attachment (contract section 2).
        return owned<HTMLElement>(this, '[data-ui-part="progress-bar"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return owned<HTMLElement>(this, '[data-ui-part="progress-bar"]');
    }
    protected attachController(options: ProgressBarOptions): ProgressBarHandle {
        return attachProgressBar(this, options);
    }
    protected eventOptions(): Partial<ProgressBarOptions> {
        return {};
    }

    /** The normalised value, or undefined while not attached. Kept while indeterminate, though not exposed. */
    get value(): number | undefined {
        return this.handle?.output.value;
    }
    /** The normalised minimum, or undefined while not attached. */
    get minValue(): number | undefined {
        return this.handle?.output.minValue;
    }
    /** The normalised maximum, or undefined while not attached. */
    get maxValue(): number | undefined {
        return this.handle?.output.maxValue;
    }
    /** Whether progress is not known. False while not attached. */
    get isIndeterminate(): boolean {
        return this.handle?.output.isIndeterminate ?? false;
    }
    /** The percentage of the range, from 0 to 100, or undefined while indeterminate or not attached. */
    get percentage(): number | undefined {
        return this.handle?.output.percentage;
    }
    /** The formatted value text, or undefined while indeterminate or not attached. */
    get valueText(): string | undefined {
        return this.handle?.output.valueText;
    }
}

register('ui-progress-bar', UiProgressBarElement);
