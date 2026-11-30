import { attachDisclosureGroup, type DisclosureGroupHandle, type DisclosureGroupOptions } from '../behaviours/disclosure-group';
import { parseKey, parseKeys } from '../behaviours/disclosure-group/options';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-disclosure-group>`: a thin light-DOM adapter around `attachDisclosureGroup`.
 * Its children are `ui-disclosure` items with unique `data-ui-key`s. It has no
 * required part, so an empty group is ready. The key sets (`expandedKeys`,
 * `defaultExpandedKeys`) are properties only; scalar options are attributes.
 * Import `elements/disclosure` as well: the group does not register it.
 */
export class DisclosureGroupElement extends UiElement<DisclosureGroupOptions, DisclosureGroupHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'allows-multiple-expanded': { key: 'allowsMultipleExpanded', type: 'boolean' },
    } as const;

    protected readonly family = 'disclosure-group';

    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: DisclosureGroupOptions): DisclosureGroupHandle {
        return attachDisclosureGroup(this, options);
    }
    protected eventOptions(): Partial<DisclosureGroupOptions> {
        return {
            onExpandedRequest: (request) => emit(this, 'ui-expanded-request', request),
            onExpandedChange: (change) => {
                emit(this, 'ui-expanded-change', change);
            },
        };
    }
    protected override preserve(handle: DisclosureGroupHandle, options: DisclosureGroupOptions): Partial<DisclosureGroupOptions> {
        // A controlled group belongs to its host; an uncontrolled one keeps what the user chose.
        return options.expandedKeys === undefined ? { defaultExpandedKeys: [...handle.expandedKeys] } : {};
    }

    get expandedKeys(): ReadonlySet<string> {
        return this.handle?.expandedKeys ?? new Set();
    }
    toggleKey(key: string): void {
        parseKey('toggleKey key', key);
        this.handle?.toggleKey(key);
    }
    setExpandedKeys(keys: Iterable<string>): void {
        const checked = parseKeys('setExpandedKeys keys', keys);
        this.handle?.setExpandedKeys(checked);
    }
}

register('ui-disclosure-group', DisclosureGroupElement);
