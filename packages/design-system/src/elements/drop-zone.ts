import { attachDropZone, type DropZoneHandle, type DropZoneOptions } from '../behaviours/drop-zone';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class DropZoneElement extends UiElement<DropZoneOptions, DropZoneHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'drop-activate-delay': { key: 'dropActivateDelay', type: 'number' },
    } as const;
    protected readonly family = 'drop-zone';

    private controls(): HTMLElement[] {
        return owned(this, '[data-ui-part="drop-control"]');
    }
    /** Waits only while there is no control. Duplicates and non-buttons attach and fail loudly. */
    protected partsComplete(): boolean {
        return this.controls().length >= 1;
    }
    protected structure(): readonly unknown[] {
        return [this.controls()[0] ?? null, owned(this, '[data-ui-part="status"]')[0] ?? null];
    }
    protected attachController(options: DropZoneOptions): DropZoneHandle {
        return attachDropZone(this, options);
    }
    protected eventOptions(): Partial<DropZoneOptions> {
        return {
            onDropEnter: (detail) => {
                emit(this, 'ui-drop-enter', detail);
            },
            onDropMove: (detail) => {
                emit(this, 'ui-drop-move', detail);
            },
            onDropExit: (detail) => {
                emit(this, 'ui-drop-exit', detail);
            },
            onDropActivate: (detail) => {
                emit(this, 'ui-drop-activate', detail);
            },
            onDrop: (request) => emit(this, 'ui-drop', request),
        };
    }
    /** Abandon the pending `readItems` operation. Returns whether one was pending. */
    cancel(): boolean {
        return this.handle?.cancel() ?? false;
    }
    get readError(): unknown {
        return this.handle?.readError;
    }
}

register('ui-drop-zone', DropZoneElement);
