/**
 * Pure arrow-key rules for the radio group (contract 5.4, SD-K2, amendment A-3).
 *
 * Native radio groups move on arrows in each engine, but the engines do not agree
 * with the source (useRadioGroup) at the ends and in right-to-left layouts, so the
 * controller takes the key over where any engine differs. This module only decides
 * the target and whether a key must be taken over; it reads no DOM.
 */
import { moveIndex, type Move } from '../../internal/navigation';

export type ArrowKey = 'ArrowDown' | 'ArrowUp' | 'ArrowLeft' | 'ArrowRight';
export const ARROW_KEYS: readonly ArrowKey[] = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];

export function isArrowKey(key: string): key is ArrowKey {
    return (ARROW_KEYS as readonly string[]).includes(key);
}

export interface ArrowContext {
    /** Item values in tree order. */
    readonly values: readonly string[];
    /** Whether each item (by index) can take focus and selection. */
    readonly enabled: readonly boolean[];
    /** The item that currently has focus, by value. */
    readonly from: string;
    readonly key: ArrowKey;
    /** The group's computed direction is right-to-left. */
    readonly rtl: boolean;
    readonly orientation: 'vertical' | 'horizontal';
}

export interface ArrowDecision {
    /** The item the key moves to, or null when nothing can be reached. */
    readonly target: string | null;
    /** Whether the controller must take the key over (prevent native movement and select the target itself). */
    readonly takeover: boolean;
}

/**
 * The source mapping (useRadioGroup): ArrowDown is next and ArrowUp previous in
 * every orientation. ArrowRight and ArrowLeft are next and previous, swapped only
 * for a horizontal group in a right-to-left context.
 */
export function moveOf(key: ArrowKey, rtl: boolean, orientation: 'vertical' | 'horizontal'): Move {
    if (key === 'ArrowDown') return 'next';
    if (key === 'ArrowUp') return 'previous';
    const flip = rtl && orientation === 'horizontal';
    if (key === 'ArrowRight') return flip ? 'previous' : 'next';
    return flip ? 'next' : 'previous';
}

/**
 * Decide the move. `takeover` is true when the native engines disagree with the
 * source: the move would stop at an end (WebKit does not wrap; Chromium and Firefox
 * do), or a Left or Right key in a right-to-left group (Chromium and Firefox flip in
 * every orientation, WebKit never flips; the source flips a horizontal group only).
 */
export function decideArrow(context: ArrowContext): ArrowDecision {
    const { values, enabled, from, key, rtl, orientation } = context;
    const current = values.indexOf(from);
    const move = moveOf(key, rtl, orientation);
    const available = (index: number): boolean => enabled[index] === true;
    const plain = moveIndex(values.length, current, move, available, { wrap: false });
    const wrapped = moveIndex(values.length, current, move, available, { wrap: true });
    const boundary = plain === -1;
    const horizontalKey = key === 'ArrowLeft' || key === 'ArrowRight';
    const target = wrapped === -1 || wrapped === current ? null : (values[wrapped] ?? null);
    return { target, takeover: (boundary || (rtl && horizontalKey)) && target !== null };
}
