import { attachFileTrigger, type FileTriggerHandle, type FileTriggerOptions } from '../behaviours/file-trigger';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `<ui-file-trigger>`: a thin light-DOM wrapper around one native
 * `<button data-ui-part="trigger">` and one `<input type="file" data-ui-part="input">`.
 * It never replaces either element. Behaviour lives in `attachFileTrigger`; this
 * class supplies attributes, readiness and the `ui-files` event.
 *
 * `acceptedFileTypes` is an array, so it is an option property only, never an attribute.
 */
export class FileTriggerElement extends UiElement<FileTriggerOptions, FileTriggerHandle> {
    static override attributeOptions = {
        'allows-multiple': { key: 'allowsMultiple', type: 'boolean' },
        'accept-directory': { key: 'acceptDirectory', type: 'boolean' },
        'default-camera': { key: 'defaultCamera', type: { enum: ['user', 'environment'] } },
        disabled: { key: 'disabled', type: 'boolean' },
    } as const;
    protected readonly family = 'file-trigger';

    protected partsComplete(): boolean {
        // Two or more of either part is deliberately "complete": attachFileTrigger then reports the duplicate.
        return owned(this, '[data-ui-part="trigger"]').length > 0 && owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [owned(this, '[data-ui-part="trigger"]')[0] ?? null, owned(this, '[data-ui-part="input"]')[0] ?? null];
    }
    protected attachController(options: FileTriggerOptions): FileTriggerHandle {
        return attachFileTrigger(this, options);
    }
    protected eventOptions(): Partial<FileTriggerOptions> {
        return {
            onSelect: (files, reason) => {
                emit(this, 'ui-files', { files, reason });
            },
        };
    }
}

register('ui-file-trigger', FileTriggerElement);
