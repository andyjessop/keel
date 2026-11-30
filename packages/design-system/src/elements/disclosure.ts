import { attachDisclosure, type DisclosureHandle, type DisclosureOptions, PANEL_ROLES } from '../behaviours/disclosure';
import { owned } from '../internal/controller';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-disclosure>`: a thin light-DOM adapter around `attachDisclosure`. Parts
 * are `trigger` (a `<button>`, or the `<summary>` of a `<details>`) and
 * `panel`. Structured and controlled values (`expanded`, callbacks) are
 * properties only.
 */
export class DisclosureElement extends UiElement<DisclosureOptions, DisclosureHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'default-expanded': { key: 'defaultExpanded', type: 'boolean' },
        'panel-role': { key: 'panelRole', type: { enum: PANEL_ROLES } },
        'skip-animation': { key: 'skipAnimation', type: 'boolean' },
    } as const;
    /** The panel's own labelling decides whether the controller writes `aria-labelledby`. */
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby'];

    protected readonly family = 'disclosure';

    private partOf(name: string): HTMLElement | null {
        return owned(this, `[data-ui-part="${name}"]`)[0] ?? null;
    }
    protected partsComplete(): boolean {
        return !!this.partOf('trigger') && !!this.partOf('panel');
    }
    protected structure(): readonly unknown[] {
        return [this.partOf('trigger'), this.partOf('panel')];
    }
    protected attachController(options: DisclosureOptions): DisclosureHandle {
        return attachDisclosure(this, options);
    }
    protected eventOptions(): Partial<DisclosureOptions> {
        return {
            onExpandedRequest: (request) => emit(this, 'ui-expanded-request', request),
            onExpandedChange: (change) => {
                emit(this, 'ui-expanded-change', change);
            },
        };
    }
    protected override preserve(handle: DisclosureHandle, options: DisclosureOptions): Partial<DisclosureOptions> {
        // A controlled disclosure belongs to its host; an uncontrolled one keeps what the user chose.
        return options.expanded === undefined ? { defaultExpanded: handle.expanded } : {};
    }

    get expanded(): boolean {
        return this.handle?.expanded ?? false;
    }
    expand(): void {
        this.handle?.expand();
    }
    collapse(): void {
        this.handle?.collapse();
    }
    toggle(): void {
        this.handle?.toggle();
    }
    setExpanded(expanded: boolean): void {
        this.handle?.setExpanded(expanded);
    }
}

register('ui-disclosure', DisclosureElement);
