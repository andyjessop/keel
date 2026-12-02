/**
 * The ColorSwatchPicker value owner (contract `color-swatch-picker`, section 5).
 *
 * One flat, pure machine owns the accepted colour. It never touches the DOM:
 * the controller reports what the listbox did as events, and runs the three
 * effects below in order after each accepted step.
 *
 *   detached   --START-->                       settled
 *   settled    --REQUEST (known, changed)-->    requesting   effect: ask
 *   settled    --HOST / ITEMS-->                settled      effect: sync (controlled only for HOST)
 *   requesting --ANSWER accepted, uncontrolled--> settled    effects: sync, notify
 *   requesting --ANSWER accepted, controlled-->   settled    effect: sync (the host must update the value)
 *   requesting --ANSWER refused-->               settled      effect: sync
 *   requesting --HOST-->                         settled      effect: sync (the host decided; the pending request is dropped)
 *   any        --STOP-->                         detached
 *
 * `ask` calls the host's request callback synchronously and reports its
 * verdict as ANSWER. A host update made inside that callback arrives before the
 * ANSWER and drops the pending request, so the late ANSWER is ignored.
 */
import type { Color } from '../../internal/color';
import { colorIdentity } from '../../internal/color';
import { accept, defineMachine, ignore, reject } from '../../internal/machine';

/** Map from normalised identity (`#RRGGBBAA`) to the colour of a live item. */
export type ColourMap = ReadonlyMap<string, Color>;

export type PickerState = 'detached' | 'settled' | 'requesting';

export type PickerReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'select-all' | 'escape' | 'focus' | 'drop';

export interface PendingRequest {
    readonly key: string;
    readonly color: Color;
    readonly reason: PickerReason;
    readonly event?: Event;
}

export interface PickerContext {
    /** Fixed for an attachment: true when the host supplied a value. */
    readonly controlled: boolean;
    /** The accepted colour. Kept even when no item matches it (section 5.5). */
    readonly value: Color;
    readonly colours: ColourMap;
    readonly pending: PendingRequest | null;
}

export type PickerEvent =
    | { readonly type: 'START'; readonly controlled: boolean; readonly value: Color; readonly colours: ColourMap }
    | { readonly type: 'REQUEST'; readonly key: string; readonly reason: PickerReason; readonly event?: Event }
    | { readonly type: 'ANSWER'; readonly accepted: boolean }
    | { readonly type: 'HOST'; readonly value: Color }
    | { readonly type: 'ITEMS'; readonly colours: ColourMap }
    | { readonly type: 'STOP' };

export type PickerEffect =
    | { readonly type: 'sync' }
    | { readonly type: 'ask'; readonly request: PendingRequest }
    | { readonly type: 'notify'; readonly value: Color; readonly reason: PickerReason };

/** A factory, so each use has the full union type and TypeScript does not narrow the constant. */
const sync = (): PickerEffect => ({ type: 'sync' });

export const colourMachine = defineMachine<PickerState, PickerContext, PickerEvent, PickerEffect>({
    id: 'color-swatch-picker',
    states: ['detached', 'settled', 'requesting'],
    on: {
        detached: {
            START: (_snapshot, event) =>
                accept(
                    'settled',
                    { controlled: event.controlled, value: event.value, colours: event.colours, pending: null },
                    sync(),
                ),
        },
        settled: {
            REQUEST: (snapshot, event) => {
                const { context } = snapshot;
                const color = context.colours.get(event.key);
                // A key that is no longer an item is stale, and the current colour is not asked for again.
                if (!color) return ignore(snapshot, 'unknown item');
                if (colorIdentity(color) === colorIdentity(context.value)) return ignore(snapshot, 'already accepted');
                const pending: PendingRequest = { key: event.key, color, reason: event.reason, ...(event.event ? { event: event.event } : {}) };
                return accept('requesting', { ...context, pending }, { type: 'ask', request: pending });
            },
            HOST: (snapshot, event) => {
                if (!snapshot.context.controlled) return reject(snapshot, 'uncontrolled picker');
                return accept('settled', { ...snapshot.context, value: event.value }, sync());
            },
            ITEMS: (snapshot, event) => accept('settled', { ...snapshot.context, colours: event.colours }, sync()),
            STOP: (snapshot) => accept('detached', { ...snapshot.context, pending: null }),
        },
        requesting: {
            ANSWER: (snapshot, event) => {
                const { context } = snapshot;
                if (!context.pending) return ignore(snapshot, 'no pending request');
                const { pending } = context;
                if (event.accepted && !context.controlled) {
                    return accept(
                        'settled',
                        { ...context, value: pending.color, pending: null },
                        sync(),
                        { type: 'notify', value: pending.color, reason: pending.reason },
                    );
                }
                return accept('settled', { ...context, pending: null }, sync());
            },
            HOST: (snapshot, event) => {
                if (!snapshot.context.controlled) return reject(snapshot, 'uncontrolled picker');
                return accept('settled', { ...snapshot.context, value: event.value, pending: null }, sync());
            },
            ITEMS: (snapshot, event) => accept('requesting', { ...snapshot.context, colours: event.colours }, sync()),
            STOP: (snapshot) => accept('detached', { ...snapshot.context, pending: null }),
        },
    },
});
