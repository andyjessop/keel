/**
 * Disclosure options: the public types and the validation of a complete
 * options snapshot. Nothing here touches the DOM.
 */
import type { Controller } from '../../internal/controller';

/**
 * Why a change of expansion is being asked for.
 * - `trigger`: the trigger was activated.
 * - `command`: `expand()`, `collapse()`, `toggle()` or `setExpanded()`.
 * - `find`: the browser revealed the collapsed custom panel (`beforematch`).
 * - `native`: the native `<details>` was opened or closed by something other than this controller.
 */
export const EXPANDED_REASONS = ['trigger', 'command', 'find', 'native'] as const;
export type ExpandedReason = (typeof EXPANDED_REASONS)[number];

export const PANEL_ROLES = ['group', 'region'] as const;
export type PanelRole = (typeof PANEL_ROLES)[number];

export interface ExpandedRequest {
    /** The requested expanded state. */
    readonly value: boolean;
    /** The root's `data-ui-key`, or null. */
    readonly key: string | null;
    readonly reason: ExpandedReason;
    /** The click (`trigger`), `beforematch` (`find`) or `toggle` (`native`) event. Absent for `command`. */
    readonly originalEvent?: Event;
}

export interface ExpandedChange {
    readonly value: boolean;
    readonly key: string | null;
    readonly reason: ExpandedReason;
}

export interface DisclosureOptions {
    /** Host-controlled expansion. Defined at first attachment selects controlled mode. Never an attribute. */
    expanded?: boolean;
    /** Initial expansion when uncontrolled. In the native composition the authored `open` is the fallback. */
    defaultExpanded?: boolean;
    /** Blocks user, command and platform-initiated changes. Does not close an open disclosure. Default false. */
    disabled?: boolean;
    /** Role written on the panel. Default `group`. */
    panelRole?: PanelRole;
    /** Apply the final state at once: no presence phase and no wait for animations. Custom composition only. Default false. */
    skipAnimation?: boolean;
    /** Request to change expansion. Return `false` to cancel (uncontrolled mode only). */
    onExpandedRequest?: (request: ExpandedRequest) => boolean | undefined | void;
    /** Notification after an accepted uncontrolled change has been applied. */
    onExpandedChange?: (change: ExpandedChange) => void;
}

export interface DisclosureHandle extends Controller<DisclosureOptions> {
    expand: () => void;
    collapse: () => void;
    toggle: () => void;
    setExpanded: (expanded: boolean) => void;
    /** The committed expansion. False once destroyed. */
    readonly expanded: boolean;
}

function boolean(name: string, value: unknown): string | null {
    return value === undefined || typeof value === 'boolean' ? null : `${name} must be a boolean`;
}
function callback(name: string, value: unknown): string | null {
    return value === undefined || typeof value === 'function' ? null : `${name} must be a function`;
}

/** The first problem with a complete options snapshot, or null when it is valid. */
export function validateOptions(options: DisclosureOptions | undefined): string | null {
    const o = (options ?? {}) as Record<string, unknown>;
    return (
        boolean('expanded', o['expanded']) ??
        boolean('defaultExpanded', o['defaultExpanded']) ??
        boolean('disabled', o['disabled']) ??
        boolean('skipAnimation', o['skipAnimation']) ??
        (o['panelRole'] === undefined || PANEL_ROLES.includes(o['panelRole'] as PanelRole)
            ? null
            : `panelRole must be one of ${PANEL_ROLES.join(', ')}`) ??
        callback('onExpandedRequest', o['onExpandedRequest']) ??
        callback('onExpandedChange', o['onExpandedChange'])
    );
}
