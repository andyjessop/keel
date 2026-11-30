/**
 * Search field: a text field (`../text-field`) whose optional clear part is a
 * button (`../button`), plus one owner (`machine.ts`) that decides what Escape,
 * Enter and a clear press do. The query, its composition, its validation and
 * its request protocol all belong to the text field. This module adds only the
 * keyboard ownership, the clear button's source behaviour and the localised
 * name for an unnamed clear part.
 *
 * The root carries `data-ui-root="search-field"`, written last so that the
 * text field's and form field's writes do not win (contract 5.5). This module
 * has no top-level reference to `window`, `document` or `HTMLElement` and
 * imports no element.
 */
import { attachButton, type ButtonHandle } from '../button';
import { lifetime, optionalPart, part, owned } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { attachTextField, type TextFieldHandle, type TextFieldOptions, textFieldStructure } from '../text-field';
import { reportHostError } from '../text-field/native';
import { type Ctx, searchFieldMachine, type SearchFieldEffect, type SearchFieldEvent } from './machine';
import { clearSearchLabel } from './strings';
import type { SearchFieldHandle, SearchFieldOptions, SearchFieldSubmitRequest } from './types';

export type { SearchFieldHandle, SearchFieldOptions, SearchFieldSubmitRequest } from './types';
export { clearSearchLabel } from './strings';

/** The structure identity the element compares: the text field's identity plus the clear part and how many there are. */
export function searchFieldStructure(root: HTMLElement): readonly unknown[] {
    const clears = owned(root, '[data-ui-part="clear"]');
    return [...textFieldStructure(root), clears[0] ?? null, clears.length];
}

const CALLBACKS = ['onValueRequest', 'onValueChange', 'onSubmitRequest', 'validate'] as const;
const POINTER_KINDS: readonly string[] = ['mouse', 'pen', 'touch'];

function assertCallbacks(options: SearchFieldOptions): void {
    for (const name of CALLBACKS) {
        const value = (options as Record<string, unknown>)[name];
        if (value !== undefined && typeof value !== 'function') throw new TypeError(`Search field option ${name} must be a function`);
    }
}

export function attachSearchField(root: HTMLElement, initial: SearchFieldOptions = {}): SearchFieldHandle {
    assertCallbacks(initial);
    const life = lifetime(root, 'search-field');
    let control: HTMLInputElement | HTMLTextAreaElement;
    let clear: HTMLElement | null;
    try {
        const input = part<HTMLInputElement | HTMLTextAreaElement>(root, 'input');
        control = input;
        clear = optionalPart(root, 'clear');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    // A search field's input is type search unless the host says otherwise. The write is ours and restored on destroy.
    if (control instanceof HTMLInputElement && !control.hasAttribute('type')) life.attr(control, 'type', 'search');

    // The callbacks read the current snapshot, so a complete update replaces them without re-attaching the text field.
    let current: SearchFieldOptions = initial;
    let pendingClearEvent: Event | undefined;
    const textOptions = (o: SearchFieldOptions): TextFieldOptions => ({
        value: o.value,
        defaultValue: o.defaultValue,
        disabled: o.disabled,
        readOnly: o.readOnly,
        required: o.required,
        invalid: o.invalid,
        validate: o.validate,
        validationBehavior: o.validationBehavior,
        onValueRequest: (request) => {
            // A clear proposed by this owner carries the key or click that asked for it.
            const detail = request.reason === 'clear' && pendingClearEvent ? { ...request, originalEvent: pendingClearEvent } : request;
            return current.onValueRequest?.(detail);
        },
        onValueChange: (change) => current.onValueChange?.(change),
    });
    const editable = (): boolean => !control.matches(':disabled') && !control.readOnly;
    const hasText = (): boolean => (field?.value ?? '') !== '' || control.value !== '';
    const clearDisabled = (): boolean => control.disabled || control.readOnly;

    let field: TextFieldHandle | undefined;
    let button: ButtonHandle | undefined;
    let owner!: MachineOwner<'resting' | 'detached', Ctx, SearchFieldEvent>;

    // A clear part without a name gets the localised one (source clearButtonProps). Host names always win.
    if (clear && !clear.hasAttribute('aria-label') && !clear.hasAttribute('aria-labelledby') && clear.textContent?.trim() === '') {
        life.attr(clear, 'aria-label', clearSearchLabel(localeOf(root)));
    }

    try {
        field = attachTextField(root, textOptions(initial));
        if (clear) {
            button = attachButton(clear as HTMLButtonElement, {
                excludeFromTabOrder: true,
                preventFocusOnPress: true,
                onAction: (detail) => {
                    owner.send({
                        type: 'CLEAR',
                        originalEvent: detail.originalEvent,
                        editable: editable(),
                        hasText: hasText(),
                    });
                },
                onPressPhase: (detail) => {
                    // Only a pointer press moves focus into the input (source onPressStart, which keeps the software keyboard open).
                    // A keyboard or virtual activation keeps focus on the button, so its click is the one that clears (SD-7).
                    if (detail.phase === 'start' && POINTER_KINDS.includes(detail.pointerType)) {
                        owner.send({ type: 'PRESS_START', focused: document.activeElement === control });
                    }
                },
            });
        }
    } catch (error: unknown) {
        button?.destroy();
        field?.destroy();
        life.destroy();
        throw error;
    }

    const submit = (event: KeyboardEvent): boolean => {
        const detail: SearchFieldSubmitRequest = { value: field?.value ?? '', originalEvent: event };
        let cancelled = false;
        try {
            cancelled = current.onSubmitRequest?.(detail) === false;
        } catch (error: unknown) {
            reportHostError(root, error);
        }
        return cancelled;
    };
    const consume = (event: Event): void => {
        event.preventDefault();
        event.stopPropagation();
    };
    const syncClear = (disabled: boolean): void => {
        if (!clear) return;
        // Restore the host's own disabled attribute when we did not write it: only a write we made is removed.
        if (disabled) life.attr(clear, 'disabled', '');
        else life.restoreAttrs(clear, ['disabled']);
        button?.refresh();
    };

    const run = (effect: SearchFieldEffect, self: MachineOwner<'resting' | 'detached', Ctx, SearchFieldEvent>): void => {
        switch (effect.type) {
            case 'consume':
                consume(effect.event);
                return;
            case 'submit':
                if (submit(effect.event)) consume(effect.event);
                return;
            case 'clear':
                // A native form reset changes the control before the text field observes it (a message task later).
                // Until then the accepted query is stale, so a clear would be judged against the wrong value.
                // For an uncontrolled field, adopt the DOM value first; the deferred reset observation then finds nothing to do.
                if (current.value === undefined && field && control.value !== field.value) field.refresh();
                // propose is synchronous from this owner's resting state, so the request sees this clear's event.
                pendingClearEvent = effect.originalEvent;
                try {
                    field?.propose('', 'clear');
                } finally {
                    pendingClearEvent = undefined;
                }
                return;
            case 'focusInput':
                if (document.activeElement !== control) control.focus();
                return;
            case 'syncClear':
                syncClear(effect.disabled);
                return;
            case 'release':
                button?.destroy();
                field?.destroy();
                life.destroy();
                self.stop();
                return;
            default:
                return;
        }
    };

    owner = createOwner(
        searchFieldMachine,
        { state: 'resting', context: { clearDisabled: clearDisabled() } },
        {
            owner: 'search-field',
            commit() {},
            run,
        },
    );
    life.defer(() => owner.stop());

    // The key listener is the only native observation: every fact it needs is read here and passed in.
    life.listen(control, 'keydown', (event) => {
        const key = event as KeyboardEvent;
        if (key.key !== 'Escape' && key.key !== 'Enter') return;
        const facts = {
            originalEvent: key,
            composing: key.isComposing,
            editable: editable(),
            hasText: hasText(),
            prevented: key.defaultPrevented,
            repeat: key.repeat,
            modified: key.altKey || key.ctrlKey || key.metaKey || key.shiftKey,
        };
        owner.send(key.key === 'Escape' ? { type: 'ESCAPE', ...facts } : { type: 'ENTER', ...facts });
    });
    syncClear(clearDisabled());
    // The text field and form field wrote the root before us; the family value is written last (contract 5.5).
    life.attr(root, 'data-ui-root', 'search-field');

    return {
        update(options) {
            assertCallbacks(options);
            if (!owner.alive) return;
            field?.update(textOptions(options));
            current = options;
            owner.send({ type: 'OPTIONS', clearDisabled: clearDisabled() });
        },
        refresh() {
            if (!owner.alive) return;
            field?.refresh();
            button?.refresh();
            owner.send({ type: 'REFRESH', clearDisabled: clearDisabled() });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        focus(options) {
            control.focus(options);
        },
        get value() {
            return field?.value ?? '';
        },
        get composing() {
            return field?.composing ?? false;
        },
        validation() {
            return (field as TextFieldHandle).validation();
        },
    };
}
