/**
 * `<ui-meter>`: a light-DOM host for one native `<meter data-ui-part="meter">`.
 * The host sets the value as attributes (`value`, `min-value`, `max-value`,
 * `value-label`, `locale`); `formatOptions` is a structured option and is set
 * through `.options`. `attachMeter` writes the native part's range and text. The
 * element is ready once the part is present and attached; it dispatches no events,
 * because a meter has no user change to report.
 */
import { attachMeter, type MeterHandle, type MeterOptions } from '../behaviours/meter';
import { owned } from '../internal/controller';
import { register, UiElement } from './base';

export class UiMeterElement extends UiElement<MeterOptions, MeterHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'number' },
        'min-value': { key: 'minValue', type: 'number' },
        'max-value': { key: 'maxValue', type: 'number' },
        'value-label': { key: 'valueLabel', type: 'string' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // `lang` changes the value text's locale. The controller's own writes are not observed.
    static override observedSubtreeAttributes = ['lang'];

    protected readonly family = 'meter';

    protected partsComplete(): boolean {
        // Presence only: a duplicate or non-native part is reported by the attachment (contract section 2).
        return owned<HTMLElement>(this, '[data-ui-part="meter"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return owned<HTMLElement>(this, '[data-ui-part="meter"]');
    }
    protected attachController(options: MeterOptions): MeterHandle {
        return attachMeter(this, options);
    }
    protected eventOptions(): Partial<MeterOptions> {
        return {};
    }

    /** The normalised value, or undefined while not attached. */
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
    /** The percentage of the range, from 0 to 100, or undefined while not attached. */
    get percentage(): number | undefined {
        return this.handle?.output.percentage;
    }
    /** The formatted value text, or an empty string while not attached. */
    get valueText(): string {
        return this.handle?.output.valueText ?? '';
    }
}

register('ui-meter', UiMeterElement);
