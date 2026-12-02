/**
 * ToggleButton public entry. The controller lives in `core.ts`, which holds the flat
 * `toggle-button` machine, the press wiring and the projection. This file only fixes the
 * projection to `pressed` (`aria-pressed`) for the public `attachToggleButton`.
 *
 * The toggle-button-group family uses `item.ts` for single-mode items. That entry is internal
 * and is not re-exported here, so it is not part of the package's public surface.
 */
import { attachToggleButtonCore, type ToggleButtonHandle, type ToggleButtonOptions } from './core';

export type {
    PointerKind,
    PressDetail,
    ToggleButtonChange,
    ToggleButtonHandle,
    ToggleButtonOptions,
    ToggleButtonReason,
    ToggleButtonRequest,
} from './core';

/**
 * Attach toggle-button behaviour. `root` is the native `<button>` itself, or a
 * wrapper that owns exactly one `[data-ui-part="toggle"]` native button.
 *
 * Initial committed value, in precedence order: `selected` (controlled), then
 * `defaultSelected`, then the host's `aria-pressed` when it is `"true"`, else false.
 */
export function attachToggleButton(root: HTMLElement, initial: ToggleButtonOptions = {}): ToggleButtonHandle {
    return attachToggleButtonCore(root, initial, 'pressed');
}
