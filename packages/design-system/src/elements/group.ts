/**
 * `ui-group`: a light-DOM group box. The host supplies its name, role and
 * children; `attachGroup` owns the disabled, read-only and invalid tokens and
 * the focus-visible extension. The element has no required part, so it is
 * ready once it is connected, except for a `region` without a usable name,
 * which waits until it is named.
 */
import { attachGroup, hasAccessibleName, type GroupHandle, type GroupOptions } from '../behaviours/group';
import { register, UiElement } from './base';

export class UiGroupElement extends UiElement<GroupOptions, GroupHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
    } as const;
    /** `role` is a native attribute, not an option (OD-8). The ARIA fallbacks are read too. */
    static override observedSubtreeAttributes = ['role', 'aria-disabled', 'aria-invalid', 'aria-label', 'aria-labelledby'];
    protected readonly family = 'group';

    protected partsComplete(): boolean {
        return this.getAttribute('role') !== 'region' || hasAccessibleName(this);
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: GroupOptions): GroupHandle {
        return attachGroup(this, options);
    }
    protected eventOptions(): Partial<GroupOptions> {
        return {};
    }
}

register('ui-group', UiGroupElement);
