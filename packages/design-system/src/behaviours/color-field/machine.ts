/**
 * The colour edit owner (`colour-editor` in the contract). It holds the
 * accepted colour and the one request that awaits the host. Both modes use
 * it: hex mode edits the text itself, channel mode edits through the
 * number-field controller, which the owner keeps in step with `render`.
 *
 * Transitions are pure. The controller computes the facts a transition needs
 * (whether a proposed colour is the same as the accepted one) and passes them
 * on the event. Effects do the host callbacks and the DOM writes, and report
 * back by sending events.
 */
import { accept, defineMachine, ignore, type Snapshot } from '../../internal/machine';
import type { Color } from '../../internal/color';

export type ColorReason = 'commit' | 'increment' | 'decrement' | 'increment-to-max' | 'decrement-to-min' | 'reset';

export type FieldState = 'resting' | 'detached';

export interface PendingRequest {
    readonly id: number;
    readonly value: Color | null;
    readonly reason: ColorReason;
}

export interface FieldContext {
    /** Fixed for one attachment. When controlled, `committed` is the host's value. */
    readonly controlled: boolean;
    /** The accepted colour, or null for the empty value. */
    readonly committed: Color | null;
    /** The request awaiting the host's answer, if any. */
    readonly pending: PendingRequest | null;
    readonly nextId: number;
}

export type FieldEvent =
    | { readonly type: 'PROPOSE'; readonly value: Color | null; readonly reason: ColorReason; readonly same: boolean; readonly originalEvent?: Event }
    | { readonly type: 'REVERT' }
    | { readonly type: 'REQUESTED'; readonly id: number; readonly cancelled: boolean }
    | { readonly type: 'OPTIONS'; readonly controlled: boolean; readonly committed: Color | null; readonly changed: boolean; readonly formatChanged: boolean }
    | { readonly type: 'DESTROY' };

export type FieldEffect =
    | { readonly type: 'request'; readonly id: number; readonly value: Color | null; readonly reason: ColorReason; readonly originalEvent?: Event }
    | { readonly type: 'render' }
    | { readonly type: 'accepted'; readonly value: Color | null; readonly reason: ColorReason };

type FS = Snapshot<FieldState, FieldContext>;
type Step = ReturnType<typeof accept<FieldState, FieldContext, FieldEffect>>;

function request(context: FieldContext, value: Color | null, reason: ColorReason, originalEvent?: Event): Step {
    const id = context.nextId;
    return accept<FieldState, FieldContext, FieldEffect>(
        'resting',
        { ...context, nextId: id + 1, pending: { id, value, reason } },
        { type: 'request', id, value, reason, ...(originalEvent ? { originalEvent } : {}) },
    );
}

export const colourEditorMachine = defineMachine<FieldState, FieldContext, FieldEvent, FieldEffect>({
    id: 'colour-editor',
    states: ['resting', 'detached'],
    on: {
        resting: {
            PROPOSE: (s: FS, e): Step => {
                // A value equal to the accepted one is never requested. The text is written again so it shows that colour (source safelySetColorValue).
                if (e.same) return accept('resting', s.context, { type: 'render' });
                return request(s.context, e.value, e.reason, e.originalEvent);
            },
            REVERT: (s: FS): Step => accept('resting', s.context, { type: 'render' }),
            REQUESTED: (s: FS, e): Step => {
                const pending = s.context.pending;
                if (!pending || pending.id !== e.id) return ignore(s, 'stale request');
                const cleared = { ...s.context, pending: null };
                // A refused request, or a controlled field, leaves the colour alone and shows it again.
                if (e.cancelled || s.context.controlled) return accept('resting', cleared, { type: 'render' });
                return accept(
                    'resting',
                    { ...cleared, committed: pending.value },
                    { type: 'render' },
                    { type: 'accepted', value: pending.value, reason: pending.reason },
                );
            },
            OPTIONS: (s: FS, e): Step => {
                const effects: FieldEffect[] = [];
                const committed = e.controlled ? e.committed : s.context.committed;
                if ((e.controlled && e.changed) || e.formatChanged) effects.push({ type: 'render' });
                return accept('resting', { ...s.context, controlled: e.controlled, committed }, ...effects);
            },
            DESTROY: (s: FS): Step => accept('detached', s.context),
        },
    },
});
