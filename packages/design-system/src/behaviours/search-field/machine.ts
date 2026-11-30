/**
 * The search field's keyboard and clear owner (contract 6.1). It decides,
 * from facts observed on each key or press, whether Escape clears, whether
 * Enter submits, and whether a clear press acts. It owns no value, no
 * composition and no focus of its own: the text field owns the query and
 * composition, and the button owns activation.
 */
import { accept, defineMachine, ignore, type Step } from '../../internal/machine';

export type SearchFieldState = 'resting' | 'detached';

export interface Ctx {
    /** The clear part's controller-owned native `disabled` state. */
    readonly clearDisabled: boolean;
}

/** Facts observed on the key by the listener, never inferred here. */
interface KeyFacts {
    readonly originalEvent: KeyboardEvent;
    readonly composing: boolean;
    readonly editable: boolean;
    readonly hasText: boolean;
    readonly prevented: boolean;
    readonly repeat: boolean;
    readonly modified: boolean;
}

export type SearchFieldEvent =
    | ({ type: 'ESCAPE' } & KeyFacts)
    | ({ type: 'ENTER' } & KeyFacts)
    | { type: 'CLEAR'; originalEvent?: Event; editable: boolean; hasText: boolean }
    | { type: 'PRESS_START'; focused: boolean }
    | { type: 'OPTIONS'; clearDisabled: boolean }
    | { type: 'REFRESH'; clearDisabled: boolean }
    | { type: 'DESTROY' };

export type SearchFieldEffect =
    | { type: 'consume'; event: Event }
    | { type: 'submit'; event: KeyboardEvent }
    | { type: 'clear'; originalEvent?: Event }
    | { type: 'focusInput' }
    | { type: 'syncClear'; disabled: boolean }
    | { type: 'release' };

type S = Step<SearchFieldState, Ctx, SearchFieldEffect>;

/**
 * Why a key is not ours, in the order the source's `useKeyboard` applies: an
 * earlier owner's prevention, repeats, modified keys and composition are
 * left alone; disabled or read-only fields do not handle keys at all.
 */
function keyIgnored(e: KeyFacts): string | null {
    if (e.prevented) return 'prevented by an earlier owner';
    if (e.repeat) return 'repeat';
    if (e.modified) return 'modified key';
    if (e.composing) return 'composing';
    if (!e.editable) return 'not editable';
    return null;
}

export const searchFieldMachine = defineMachine<SearchFieldState, Ctx, SearchFieldEvent, SearchFieldEffect>({
    id: 'search-field',
    states: ['resting', 'detached'],
    on: {
        resting: {
            ESCAPE: (s, e): S => {
                const why = keyIgnored(e);
                if (why) return ignore(s, why);
                // Escape on an empty field is not ours; it propagates (source: returns false when empty).
                if (!e.hasText) return ignore(s, 'empty');
                return accept(
                    'resting',
                    s.context,
                    { type: 'consume', event: e.originalEvent },
                    { type: 'clear', originalEvent: e.originalEvent },
                );
            },
            ENTER: (s, e): S => {
                const why = keyIgnored(e);
                if (why) return ignore(s, why);
                return accept('resting', s.context, { type: 'submit', event: e.originalEvent });
            },
            CLEAR: (s, e): S => {
                if (!e.editable) return ignore(s, 'not editable');
                if (!e.hasText) return ignore(s, 'empty');
                return accept('resting', s.context, { type: 'clear', originalEvent: e.originalEvent }, { type: 'focusInput' });
            },
            PRESS_START: (s, e): S => (e.focused ? accept('resting', s.context) : accept('resting', s.context, { type: 'focusInput' })),
            OPTIONS: (s, e): S =>
                accept('resting', { ...s.context, clearDisabled: e.clearDisabled }, { type: 'syncClear', disabled: e.clearDisabled }),
            REFRESH: (s, e): S =>
                accept('resting', { ...s.context, clearDisabled: e.clearDisabled }, { type: 'syncClear', disabled: e.clearDisabled }),
            DESTROY: (s): S => accept('detached', s.context, { type: 'release' }),
        },
    },
});
