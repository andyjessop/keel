/**
 * Field naming, descriptions, validation display (K12) and form reset and
 * restoration (K13).
 *
 * Native elements keep their own labels, form participation and constraint
 * validation. These helpers add the relationships a composite needs (label,
 * description and error references that merge with host tokens), validation
 * reporting in either native or ARIA mode, and observation of the owning
 * form's reset.
 */
import type { LifetimeControls } from './controller';
import type { Scope } from './scope';

/** Merge `add` ID tokens into an IDREF list attribute, preserving host tokens and order. */
export function mergeTokens(existing: string | null, add: readonly (string | null | undefined)[], remove: readonly string[] = []): string | null {
    const tokens = (existing ?? '').split(/\s+/).filter(Boolean).filter((t) => !remove.includes(t));
    for (const token of add) if (token && !tokens.includes(token)) tokens.push(token);
    return tokens.length ? tokens.join(' ') : null;
}

export interface FieldRelations {
    readonly label?: HTMLElement | null;
    readonly description?: HTMLElement | null;
    /** The error part; referenced only while `invalid` is true and it has content. */
    readonly error?: HTMLElement | null;
    readonly invalid?: boolean;
}

/**
 * Project label/description/error relationships onto `control`. IDs on the
 * parts are required. Host-supplied tokens in aria-labelledby and
 * aria-describedby are preserved; only this call's tokens are added or removed.
 */
export function projectFieldRelations(life: LifetimeControls, control: HTMLElement, relations: FieldRelations, previous: FieldRelations = {}): void {
    const managed = [previous.label?.id, previous.description?.id, previous.error?.id].filter((id): id is string => !!id);
    const labelIds = relations.label?.id ? [relations.label.id] : [];
    const isNativeLabel = relations.label?.localName === 'label' && (relations.label as HTMLLabelElement).control === control;
    if (!isNativeLabel)
        life.attr(control, 'aria-labelledby', mergeTokens(control.getAttribute('aria-labelledby'), labelIds, managed));
    const showError = !!relations.invalid && !!relations.error && (relations.error.textContent ?? '').trim() !== '';
    const described = [relations.description?.id, showError ? relations.error?.id : null];
    life.attr(control, 'aria-describedby', mergeTokens(control.getAttribute('aria-describedby'), described, managed));
}

export type ValidationBehavior = 'native' | 'aria';

/**
 * Report validity for a native form control.
 * - `native`: set the custom validity message (blocks submission, shows the browser UI on submit).
 * - `aria`: clear custom validity and project aria-invalid only.
 * The empty string means valid.
 */
export function reportValidity(life: LifetimeControls, control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement, message: string, behavior: ValidationBehavior): void {
    if (behavior === 'native') control.setCustomValidity(message);
    else control.setCustomValidity('');
    life.attr(control, 'aria-invalid', message ? 'true' : null);
}

/** The form that owns `control`, following the `form` attribute. */
export function formOf(control: Element): HTMLFormElement | null {
    const associated = (control as HTMLInputElement).form;
    if (associated !== undefined) return associated;
    const id = control.getAttribute('form');
    if (id) {
        const found = control.ownerDocument.getElementById(id);
        return found instanceof HTMLFormElement ? found : null;
    }
    return control.closest('form');
}

export interface ResetObservation {
    /** The form's `reset` event. */
    readonly event: Event;
    /** True when a listener cancelled the reset, so values were not restored. */
    readonly cancelled: boolean;
}

/**
 * Call `onReset` after the owning form's reset has finished restoring native
 * values. Browsers restore values after dispatching `reset`; for a trusted
 * reset-button click a microtask still runs before restoration (observed in
 * Chromium, Firefox and WebKit), so the callback runs in the next task. The
 * listener and the pending task are owned by `scope`.
 */
export function observeFormReset(scope: Scope, control: Element, onReset: (observation: ResetObservation) => void): void {
    const form = formOf(control);
    if (!form) return;
    scope.listen(form, 'reset', (event) => {
        scope.task(() => {
            if (scope.alive) onReset({ event, cancelled: event.defaultPrevented });
        });
    });
}

/** True when `el` is disabled by itself or an ancestor fieldset (respecting the first-legend exception). */
export function disabledByForm(el: Element): boolean {
    return el.matches(':disabled');
}
