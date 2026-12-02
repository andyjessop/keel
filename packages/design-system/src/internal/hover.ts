/**
 * Pointer transit towards a submenu (K03).
 *
 * The pure half of the source's `useSafelyMouseToSubmenu`: when a submenu is
 * open and the pointer leaves its trigger, is the pointer heading towards the
 * submenu? A family keeps the timers and the movement counter in its own flat
 * machine; this module holds only the constants and the angle test, so
 * tooltip, preview-trigger and menu agree on the geometry. No DOM reads.
 */
export const TRANSIT = {
    /** The counter starts here and a move towards the submenu never raises it above it. */
    allowedInvalidMovements: 2,
    /** Pointer samples closer together than this (milliseconds) are ignored. */
    throttleMs: 50,
    /** Quiet time after a move towards the submenu before the hover rule is re-evaluated. */
    quietMs: 1000,
    /** Delay between the end of a quiet period and the re-evaluation. */
    recheckMs: 100,
    /** Angular padding (radians) added to each edge of the corridor: 15 degrees. */
    anglePadding: Math.PI / 12,
} as const;

export interface TransitSample {
    readonly x: number;
    readonly y: number;
}

/**
 * Is the move from `previous` to `current` heading towards `rect`, the
 * rectangle of a submenu that opened on `side` of the pointer (`right`: the
 * submenu is to the right of the trigger)? Uses the two-argument arctangent to
 * compare the direction of the move with the directions from `previous` to the
 * submenu's top and bottom edges, each padded by `TRANSIT.anglePadding`.
 */
export function towardsSubmenu(
    previous: TransitSample,
    current: TransitSample,
    rect: { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number },
    side: 'left' | 'right',
): boolean {
    const toSubmenuX = side === 'right' ? rect.left - previous.x : previous.x - rect.right;
    const top = Math.atan2(previous.y - rect.top, toSubmenuX) + TRANSIT.anglePadding;
    const bottom = Math.atan2(previous.y - rect.bottom, toSubmenuX) - TRANSIT.anglePadding;
    const pointer = Math.atan2(previous.y - current.y, side === 'left' ? -(current.x - previous.x) : current.x - previous.x);
    return pointer < top && pointer > bottom;
}
