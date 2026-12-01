import { attachBreadcrumbs, type BreadcrumbsHandle, type BreadcrumbsOptions } from '../behaviours/breadcrumbs';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `<ui-breadcrumbs>`: a thin light-DOM wrapper around one `[data-ui-part="breadcrumbs"]` navigation part.
 * The element adds no navigation of its own. Each crumb's link raises the link family's cancelable
 * `ui-navigate-request` on the crumb, and activations raise `ui-action` on the crumb. Behaviour lives in
 * `attachBreadcrumbs`; this class supplies attributes, readiness and events.
 */
export class BreadcrumbsElement extends UiElement<BreadcrumbsOptions, BreadcrumbsHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
    } as const;
    protected readonly family = 'breadcrumbs';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="breadcrumbs"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [owned(this, '[data-ui-part="breadcrumbs"]')[0] ?? null];
    }
    protected attachController(options: BreadcrumbsOptions): BreadcrumbsHandle {
        return attachBreadcrumbs(this, options);
    }
    protected eventOptions(): Partial<BreadcrumbsOptions> {
        return {
            onAction: (detail) => {
                emit(detail.element, 'ui-action', detail);
            },
            // A cancelled request (emit returns false) makes the link prevent the native navigation.
            onNavigateRequest: (detail) => emit(detail.element, 'ui-navigate-request', detail),
        };
    }
}

register('ui-breadcrumbs', BreadcrumbsElement);
