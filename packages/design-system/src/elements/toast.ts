import { attachToast, createToastStore, type ToastHandle, type ToastStore, type ToastViewportOptions } from '../behaviours/toast';
import { owned } from '../internal/controller';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

const PARTS = ['polite', 'urgent', 'list'] as const;

/**
 * `<ui-toast>`: a light-DOM viewport. Its parts are `polite` and `urgent` (empty
 * live regions present before the first announcement) and `list` (the host
 * renders keyed `data-ui-part="toast"` items into it from `ui-toast-change`).
 *
 * Without an explicit `options.store` the element owns a store and destroys it on
 * disconnect; reconnecting starts a fresh queue. An explicit store belongs to the
 * caller and is never destroyed by the element. `maxVisibleToasts` is read when the
 * owned store is created, so set it through `.options` before connecting.
 */
export class ToastElement extends UiElement<ToastViewportOptions, ToastHandle> {
    static override attributeOptions = {
        label: { key: 'label', type: 'string' },
    } as const;

    protected readonly family = 'toast';
    #owned: ToastStore | undefined;

    /** The store this viewport shows: the explicit one from `.options.store`, otherwise the element's owned queue. */
    get store(): ToastStore {
        return this.options.store ?? this.#ensureOwned();
    }

    #ensureOwned(): ToastStore {
        if (!this.#owned) {
            const options = this.options;
            this.#owned = createToastStore({
                maxVisibleToasts: options.maxVisibleToasts,
                wrapUpdate: options.wrapUpdate,
                document: this.ownerDocument,
            });
        }
        return this.#owned;
    }

    protected partsComplete(): boolean {
        return PARTS.every((name) => owned(this, `[data-ui-part="${name}"]`).length === 1);
    }
    protected structure(): readonly unknown[] {
        return PARTS.map((name) => owned(this, `[data-ui-part="${name}"]`)[0] ?? null);
    }
    protected attachController(options: ToastViewportOptions): ToastHandle {
        // The cap is consumed by the owned store when it is created, not by the viewport.
        const { maxVisibleToasts: _cap, wrapUpdate: _wrap, ...viewport } = options;
        return attachToast(this, viewport);
    }
    protected eventOptions(): Partial<ToastViewportOptions> {
        return {
            store: this.options.store ?? this.#ensureOwned(),
            onAction: (detail) => {
                emit(this, 'ui-action', detail);
            },
            onToastChange: (detail) => {
                emit(this, 'ui-toast-change', detail);
            },
        };
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.#owned?.destroy();
        this.#owned = undefined;
    }
}

register('ui-toast', ToastElement);
