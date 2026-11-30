/**
 * Native-button wiring shared by every family whose root is a native
 * `<button>`: button, toggle-button and, later, search-field, toolbar and
 * toggle-button-group (decision D-066).
 *
 * Each helper is behaviour-neutral. It holds the code that the button family
 * previously kept inline in `behaviours/button/index.ts`, moved without change.
 * None of them composes a family's machine, and none of them projects a
 * family's state. Families keep their own machines and call these helpers at
 * the same points in attachment that the button always did.
 */
import type { LifetimeControls } from './controller';

const HTML = 'http://www.w3.org/1999/xhtml';

/** True for an element in the HTML namespace whose local name is `button`. */
export function isNativeButton(element: Element): element is HTMLButtonElement {
    return element.localName === 'button' && element.namespaceURI === HTML;
}

/** Native buttons that an attachment currently controls. A second attachment to one is an error. */
const claimed = new WeakSet<Element>();

/** True while some attachment controls `button`. */
export function isClaimed(button: Element): boolean {
    return claimed.has(button);
}

/**
 * Claim `button` for the attachment `life`. The claim ends with the attachment.
 * A button and a toggle button can therefore never both own one element.
 * The caller checks `isClaimed` first and throws its own family message.
 */
export function claimNativeButton(life: LifetimeControls, button: HTMLButtonElement): void {
    claimed.add(button);
    life.defer(() => claimed.delete(button));
}

/**
 * A button without a `type` attribute defaults to `button`, like the source.
 * An explicit host `type` (including submit and reset) is never written, and the
 * write is removed on destroy only if it is still unchanged (controller ownership).
 */
export function defaultButtonType(life: LifetimeControls, button: HTMLButtonElement): void {
    if (!button.hasAttribute('type')) life.attr(button, 'type', 'button');
}

/**
 * Observe the native `disabled` attribute. `onChange` receives the current
 * `:disabled` state, read at the time of the mutation. The observer is counted
 * by the attachment and disconnected when it ends.
 */
export function observeNativeDisabled(life: LifetimeControls, button: HTMLButtonElement, onChange: (disabled: boolean) => void): void {
    const observer = new MutationObserver(() => onChange(button.matches(':disabled')));
    observer.observe(button, { attributes: true, attributeFilter: ['disabled'] });
    life.observe(observer);
}

/**
 * Track whether the most recent pointer release was from a non-primary button.
 * The shared press service reports `up` for any release over the target, but a
 * secondary or middle button never activates, so a family can drop those `up`
 * phases. The two capture listeners are registered on `button` in the order
 * the button family used: the press-start listener first (it runs before the
 * press service's own, and calls `onPointerDown`), then the release listener.
 * Returns a reader for the flag.
 */
export function trackPrimaryRelease(life: LifetimeControls, button: HTMLButtonElement, onPointerDown: () => void): () => boolean {
    let secondary = false;
    life.listen(
        button,
        'pointerdown',
        () => {
            secondary = false;
            onPointerDown();
        },
        true,
    );
    life.listen(
        button,
        'pointerup',
        (event) => {
            const e = event as PointerEvent;
            secondary = e.button !== 0 || !e.isPrimary;
        },
        true,
    );
    return () => secondary;
}
