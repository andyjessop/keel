import { attachLink, type LinkHandle, type LinkOptions } from '../behaviours/link';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `<ui-link>`: a thin light-DOM wrapper around one `[data-ui-part="link"]`
 * element. The part is a native `<a href>` for a link that navigates, or an
 * ordinary element for a link without a destination. The element never replaces
 * the anchor, and it adds no navigation of its own. Behaviour lives in
 * `attachLink`; this class supplies attributes, readiness and events.
 */
export class LinkElement extends UiElement<LinkOptions, LinkHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
        'exclude-from-tab-order': { key: 'excludeFromTabOrder', type: 'boolean' },
        'prevent-focus-on-press': { key: 'preventFocusOnPress', type: 'boolean' },
    } as const;
    protected readonly family = 'link';
    /** Autofocus belongs to the first successful attachment of this element, not to a reconnect or reattach. */
    #attachedOnce = false;

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachLink then reports the duplicate.
        return owned(this, '[data-ui-part="link"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [owned(this, '[data-ui-part="link"]')[0] ?? null];
    }
    protected attachController(options: LinkOptions): LinkHandle {
        const handle = attachLink(this, { ...options, autoFocus: options.autoFocus === true && !this.#attachedOnce });
        this.#attachedOnce = true;
        return handle;
    }
    protected eventOptions(): Partial<LinkOptions> {
        return {
            onAction: (detail) => {
                emit(this, 'ui-action', detail);
            },
            onPressPhase: (detail) => {
                emit(this, 'ui-press', detail);
            },
            // A cancelled request (emit returns false) makes the behaviour prevent the native navigation.
            onNavigateRequest: (detail) => emit(this, 'ui-navigate-request', detail),
        };
    }
    /** Focus the link part. A no-op while the element is not attached or the link is disabled. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-link', LinkElement);
