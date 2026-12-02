/**
 * Internal entry for the toggle-button-group family. A single-mode group item is a native
 * button with `role="radio"` and `aria-checked`, and no `aria-pressed`. This entry attaches the
 * same controller with the `checked` projection. It is deliberately not re-exported from
 * `index.ts`, so the public `attachToggleButton` contract is unchanged (decision A-3).
 */
import { attachToggleButtonCore, type ToggleButtonHandle, type ToggleButtonOptions } from './core';

export function attachToggleButtonItem(root: HTMLElement, initial: ToggleButtonOptions = {}): ToggleButtonHandle {
    return attachToggleButtonCore(root, initial, 'checked');
}
