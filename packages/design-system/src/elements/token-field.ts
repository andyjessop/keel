/**
 * `ui-token-field`: a light-DOM wrapper around one empty
 * `[data-ui-part="input"]` editing surface, with optional label, description
 * and status parts. All behaviour lives in `attachTokenField`; this class
 * supplies attributes, readiness and events.
 */
import {
    attachTokenField,
    type TokenFieldHandle,
    type TokenFieldOptions,
    type TokenFieldSubmitRequest,
    type TokenMentionRequest,
    type TokenValueReason,
} from '../behaviours/token-field';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';
import type { TokenFieldValue } from '../behaviours/token-field/model';
import type { Request } from '../internal/controller';

export class UiTokenFieldElement extends UiElement<TokenFieldOptions, TokenFieldHandle> {
    static override attributeOptions = {
        'allows-newlines': { key: 'allowsNewlines', type: 'boolean' },
        disabled: { key: 'isDisabled', type: 'boolean' },
        readonly: { key: 'isReadOnly', type: 'boolean' },
        role: { key: 'role', type: { enum: ['textbox', 'searchbox', 'combobox'] } },
        name: { key: 'name', type: 'string' },
    } as const;
    static override observedSubtreeAttributes = ['data-ui-part', 'contenteditable'];
    protected readonly family = 'token-field';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachTokenField then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [
            owned(this, '[data-ui-part="input"]')[0] ?? null,
            owned(this, '[data-ui-part="label"]')[0] ?? null,
            owned(this, '[data-ui-part="description"]')[0] ?? null,
            owned(this, '[data-ui-part="status"]')[0] ?? null,
        ];
    }
    protected attachController(options: TokenFieldOptions): TokenFieldHandle {
        return attachTokenField(this, options);
    }
    protected eventOptions(): Partial<TokenFieldOptions> {
        return {
            onValueRequest: (request: Request<TokenFieldValue, TokenValueReason>) => emit(this, 'ui-value-request', request),
            onValueChange: (change: { value: TokenFieldValue; reason: TokenValueReason }) => {
                emit(this, 'ui-value-change', change);
            },
            onSubmitRequest: (request: TokenFieldSubmitRequest) => emit(this, 'ui-submit-request', request),
            onInputRequest: (request: TokenMentionRequest) => emit(this, 'ui-input-request', request),
        };
    }
    /** Uncontrolled documents survive a disconnect and reconnect, as the source's state does while mounted. */
    protected override preserve(handle: TokenFieldHandle, options: TokenFieldOptions): Partial<TokenFieldOptions> {
        return options.value === undefined ? { defaultValue: handle.value } : {};
    }

    /** The displayed document, or null while the element is not attached. */
    get value(): TokenFieldValue | null {
        return this.handle?.value ?? null;
    }
    /** Focus the editing surface. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-token-field', UiTokenFieldElement);
