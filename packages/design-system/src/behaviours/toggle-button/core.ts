/**
 * ToggleButton: a native `<button>` that holds one committed boolean value,
 * `selected`, projected as `aria-pressed`, together with the shared press phases.
 * The press gesture (`pressed`) and the committed value (`selected`) are
 * independent: a press never changes the value, and a change never waits for a press.
 *
 * Flat machine `toggle-button` (one owner per attachment):
 *   attaching --INIT-->               ready
 *   ready     --OPTIONS-->            ready   (complete snapshot; controlled to uncontrolled refused; uncontrolled to controlled adopted)
 *   ready     --NATIVE-->             ready   (native :disabled observed)
 *   ready     --REFRESH-->            ready   (re-read :disabled, rewrite the projection)
 *   ready     --PHASE-->              ready   (pressed token; phase forwarded)
 *   ready     --ACTIVATE-->           ready   (proposal, request dispatched)  | rejected (disabled, request in progress)
 *   ready     --REQUEST_RESULT-->     ready   (uncontrolled and not refused: commit and notify) | stale or cleared
 *   ready     --FOCUS-->              ready
 *   attaching|ready --DESTROY-->      stopped (release everything)
 *
 * The press service (`internal/press`) owns the press machine. The native-button
 * wiring (claimed set, native `disabled` observation, non-primary release filter,
 * absent-only `type`) is shared through `internal/native-button` (decision D-066).
 * This module has no top-level reference to `window`, `document` or `HTMLElement`
 * and imports no element.
 */
import { lifetime, part, type Controller } from '../../internal/controller';
import {
    claimNativeButton,
    defaultButtonType,
    isClaimed,
    isNativeButton,
    observeNativeDisabled,
    trackPrimaryRelease,
} from '../../internal/native-button';
import { accept, createOwner, defineMachine, ignore, reject } from '../../internal/machine';
import { type ActivationDetail, attachPress, type PressDetail, type PressHandle } from '../../internal/press';
import { projectTokens } from '../../internal/state';

export type { PointerKind, PressDetail } from '../../internal/press';

export type ToggleButtonReason = 'press';

export interface ToggleButtonRequest {
    /** The proposed selection: the opposite of the committed value. */
    readonly value: boolean;
    readonly reason: ToggleButtonReason;
    /** The native click that activated the toggle. */
    readonly originalEvent?: MouseEvent;
}

export interface ToggleButtonChange {
    /** The committed selection after an accepted uncontrolled change. */
    readonly value: boolean;
    readonly reason: ToggleButtonReason;
}

export interface ToggleButtonOptions {
    /** Controlled selection when defined. `null` or a non-boolean is a TypeError. Default undefined (uncontrolled). */
    selected?: boolean;
    /** Uncontrolled initial value only. Changes after attachment are ignored. Default: see precedence in `attachToggleButton`. */
    defaultSelected?: boolean;
    /** Write tabindex="-1" so Tab skips the toggle. Default false. */
    excludeFromTabOrder?: boolean;
    /** Prevent a pointer press from moving focus to the toggle. Default false. */
    preventFocusOnPress?: boolean;
    /** Focus the toggle once when the attachment is created. Default false. */
    autoFocus?: boolean;
    /**
     * Cancelable request for every eligible activation. Return `false` to refuse an
     * uncontrolled change. A throw is reported and does not refuse. Direct attachment
     * only; the element dispatches `ui-value-request`.
     */
    onValueRequest?: (request: ToggleButtonRequest) => boolean | void;
    /** Accepted uncontrolled change only. Direct attachment only; the element dispatches `ui-value-change`. */
    onValueChange?: (change: ToggleButtonChange) => void;
    /** Press phases. Direct attachment only; the element dispatches `ui-press`. */
    onPressPhase?: (detail: PressDetail) => void;
}

export interface ToggleButtonHandle extends Controller<ToggleButtonOptions> {
    /** Focus the native toggle when attached and not disabled; otherwise a no-op. */
    focus: (options?: FocusOptions) => void;
    /** The committed selection. */
    readonly selected: boolean;
    /** The native toggle part of this attachment. */
    readonly control: HTMLButtonElement;
    /** The `data-ui-key` read at attachment, or null. */
    readonly key: string | null;
}

interface Normalised {
    /** Controlled when defined. */
    readonly selected: boolean | undefined;
    /** Uncontrolled initial value when defined; otherwise the host's `aria-pressed` or false decides. */
    readonly defaultSelected: boolean | undefined;
    readonly excludeFromTabOrder: boolean;
    readonly preventFocusOnPress: boolean;
    readonly autoFocus: boolean;
    readonly onValueRequest: ToggleButtonOptions['onValueRequest'];
    readonly onValueChange: ToggleButtonOptions['onValueChange'];
    readonly onPressPhase: ToggleButtonOptions['onPressPhase'];
}

function optionalBoolean(name: string, value: unknown): boolean | undefined {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Toggle button option ${name} must be a boolean`);
    return value as boolean | undefined;
}
function flag(name: string, value: unknown): boolean {
    return optionalBoolean(name, value) === true;
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Toggle button option ${name} must be a function`);
    return value;
}

/** Validate a complete option snapshot. Throws `TypeError` before anything is touched. */
function normalise(options: ToggleButtonOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    return {
        selected: optionalBoolean('selected', o['selected']),
        defaultSelected: optionalBoolean('defaultSelected', o['defaultSelected']),
        excludeFromTabOrder: flag('excludeFromTabOrder', o['excludeFromTabOrder']),
        preventFocusOnPress: flag('preventFocusOnPress', o['preventFocusOnPress']),
        autoFocus: flag('autoFocus', o['autoFocus']),
        onValueRequest: callback('onValueRequest', o['onValueRequest'] as ToggleButtonOptions['onValueRequest']),
        onValueChange: callback('onValueChange', o['onValueChange'] as ToggleButtonOptions['onValueChange']),
        onPressPhase: callback('onPressPhase', o['onPressPhase'] as ToggleButtonOptions['onPressPhase']),
    };
}

type State = 'attaching' | 'ready' | 'stopped';
interface Context {
    readonly options: Normalised;
    /** Fixed at attachment; an update may only adopt controlled mode (one way, see OPTIONS). */
    readonly controlled: boolean;
    /** The committed selection. */
    readonly accepted: boolean;
    /** Latest native observation of `button.matches(':disabled')`. */
    readonly disabled: boolean;
    /** Latest `pressed` from a press `change` phase. */
    readonly pressed: boolean;
    /** The request being dispatched, or null. Cleared by REQUEST_RESULT. */
    readonly proposal: { readonly id: number; readonly value: boolean } | null;
    readonly nextId: number;
}
type Event =
    | { type: 'INIT' }
    | { type: 'OPTIONS'; options: Normalised }
    | { type: 'NATIVE'; disabled: boolean }
    | { type: 'REFRESH' }
    | { type: 'PHASE'; detail: PressDetail }
    | { type: 'ACTIVATE'; detail: ActivationDetail }
    | { type: 'REQUEST_RESULT'; id: number; cancelled: boolean }
    | { type: 'FOCUS'; options: FocusOptions | undefined }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'syncPress' }
    | { type: 'focusInitial' }
    | { type: 'focus'; options: FocusOptions | undefined }
    | { type: 'observe' }
    | { type: 'notifyPhase'; detail: PressDetail }
    | { type: 'dispatchRequest'; id: number; value: boolean; originalEvent: MouseEvent }
    | { type: 'notifyChange'; value: boolean }
    | { type: 'release' };

const toggleMachine = defineMachine<State, Context, Event, Effect>({
    id: 'toggle-button',
    states: ['attaching', 'ready', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', { ...s.context, proposal: null }, { type: 'release' }),
    },
    on: {
        attaching: {
            INIT: (s) => accept('ready', s.context, { type: 'syncPress' }, { type: 'focusInitial' }),
        },
        ready: {
            OPTIONS: (s, e) => {
                if (s.context.controlled && e.options.selected === undefined) return reject(s, 'mode');
                // Uncontrolled to controlled is the one-way adoption decided by O-3 (D-057 precedent).
                const controlled = s.context.controlled || e.options.selected !== undefined;
                const accepted = e.options.selected !== undefined ? e.options.selected : s.context.accepted;
                return accept('ready', { ...s.context, options: e.options, controlled, accepted }, { type: 'syncPress' });
            },
            NATIVE: (s, e) =>
                e.disabled === s.context.disabled
                    ? ignore(s, 'unchanged')
                    : accept(s.state, { ...s.context, disabled: e.disabled }, { type: 'syncPress' }),
            REFRESH: (s) => accept(s.state, s.context, { type: 'observe' }),
            PHASE: (s, e) =>
                accept(s.state, e.detail.phase === 'change' ? { ...s.context, pressed: e.detail.pressed === true } : s.context, {
                    type: 'notifyPhase',
                    detail: e.detail,
                }),
            ACTIVATE: (s, e) => {
                if (s.context.disabled) return reject(s, 'disabled');
                if (s.context.proposal) return reject(s, 'request in progress');
                const value = !s.context.accepted;
                return accept(
                    s.state,
                    { ...s.context, proposal: { id: s.context.nextId, value }, nextId: s.context.nextId + 1 },
                    { type: 'dispatchRequest', id: s.context.nextId, value, originalEvent: e.detail.originalEvent },
                );
            },
            REQUEST_RESULT: (s, e) => {
                if (!s.context.proposal || s.context.proposal.id !== e.id) return ignore(s, 'stale');
                const { value } = s.context.proposal;
                // A controlled value only changes through the host's update; an uncontrolled refusal leaves it as it was.
                if (e.cancelled || s.context.controlled) {
                    return accept(s.state, { ...s.context, proposal: null });
                }
                return accept(
                    s.state,
                    { ...s.context, accepted: value, proposal: null },
                    { type: 'notifyChange', value },
                );
            },
            FOCUS: (s, e) => (s.context.disabled ? ignore(s, 'disabled') : accept(s.state, s.context, { type: 'focus', options: e.options })),
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

function reportCallbackError(target: HTMLElement, error: unknown): void {
    const view = target.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else queueMicrotask(() => {
        throw error;
    });
}

/**
 * Attach toggle-button behaviour. `root` is the native `<button>` itself, or a
 * wrapper that owns exactly one `[data-ui-part="toggle"]` native button.
 *
 * Initial committed value, in precedence order: `selected` (controlled), then
 * `defaultSelected`, then the host's `aria-pressed` when it is `"true"`, else false.
 */
/**
 * How the committed value is projected onto the native button. `pressed` is the public
 * projection (`aria-pressed`). `checked` is internal: the toggle-button-group family uses it for
 * single-mode items, which are `role="radio"` with `aria-checked` and no `aria-pressed`.
 */
export type ItemProjection = 'pressed' | 'checked';

/** The one controller behind both entries. Not part of the package entry: see `index.ts` and `item.ts`. */
export function attachToggleButtonCore(root: HTMLElement, initial: ToggleButtonOptions, projection: ItemProjection): ToggleButtonHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'toggle-button');
    let button: HTMLButtonElement;
    let key: string | null;
    try {
        const found = isNativeButton(root) ? root : part(root, 'toggle');
        if (!isNativeButton(found)) throw new TypeError('The toggle part must be a native <button> element');
        if (isClaimed(found)) throw new Error('Toggle button is already attached');
        const keyAttribute = found.getAttribute('data-ui-key');
        if (keyAttribute === '') throw new TypeError('The toggle data-ui-key must not be empty');
        button = found;
        key = keyAttribute;
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    claimNativeButton(life, button);

    // The host's aria-pressed is read before this attachment's first write.
    const hostPressed = button.getAttribute('aria-pressed');
    defaultButtonType(life, button);

    const controlled = first.selected !== undefined;
    const initialValue = first.selected ?? first.defaultSelected ?? hostPressed === 'true';

    let open = true;
    let hostTabindex: string | null = null;
    let excluded = false;
    let press: PressHandle | undefined;
    let secondaryRelease: () => boolean = () => false;

    const owner = createOwner(
        toggleMachine,
        {
            state: 'attaching',
            context: {
                options: first,
                controlled,
                accepted: initialValue,
                disabled: button.matches(':disabled'),
                pressed: false,
                proposal: null,
                nextId: 1,
            },
        },
        {
            owner: 'toggle-button',
            commit(next) {
                if (next.state === 'stopped') return;
                const { accepted, disabled, pressed, options } = next.context;
                if (projection === 'checked') {
                    life.attr(button, 'role', 'radio');
                    life.attr(button, 'aria-checked', accepted ? 'true' : 'false');
                    life.attr(button, 'aria-pressed', null);
                } else {
                    life.attr(button, 'aria-pressed', accepted ? 'true' : 'false');
                }
                projectTokens(life, button, [accepted && 'selected', pressed && 'pressed', disabled && 'disabled']);
                if (options.excludeFromTabOrder) {
                    if (!excluded) hostTabindex = button.getAttribute('tabindex');
                    excluded = true;
                    life.attr(button, 'tabindex', '-1');
                } else if (excluded) {
                    excluded = false;
                    if (button.getAttribute('tabindex') === '-1') life.attr(button, 'tabindex', hostTabindex);
                }
            },
            run(effect, self) {
                const { options, disabled } = self.snapshot.context;
                switch (effect.type) {
                    case 'syncPress':
                        press?.update({
                            disabled,
                            pending: false,
                            preventFocusOnPress: options.preventFocusOnPress,
                            onPhase,
                            onActivate,
                        });
                        return;
                    case 'focusInitial':
                        if (options.autoFocus && !disabled) button.focus();
                        return;
                    case 'focus':
                        button.focus(effect.options);
                        return;
                    case 'observe':
                        self.send({ type: 'NATIVE', disabled: button.matches(':disabled') });
                        return;
                    case 'notifyPhase':
                        options.onPressPhase?.(effect.detail);
                        return;
                    case 'dispatchRequest': {
                        const request: ToggleButtonRequest = { value: effect.value, reason: 'press', originalEvent: effect.originalEvent };
                        let cancelled = false;
                        try {
                            // Only an explicit `false` refuses; an element's dispatch returns false when preventDefault() was called.
                            cancelled = options.onValueRequest?.(request) === false;
                        } catch (error: unknown) {
                            reportCallbackError(button, error);
                        }
                        self.send({ type: 'REQUEST_RESULT', id: effect.id, cancelled });
                        return;
                    }
                    case 'notifyChange':
                        options.onValueChange?.({ value: effect.value, reason: 'press' });
                        return;
                    case 'release':
                        open = false;
                        press?.destroy();
                        life.destroy();
                        self.stop();
                        return;
                    default:
                        return;
                }
            },
        },
    );

    function onPhase(detail: PressDetail): void {
        // Only a primary release is a press release (the button family's rule, shared through native-button.ts).
        if (detail.phase === 'up' && secondaryRelease() && detail.pointerType !== 'keyboard') return;
        if (open && owner.alive) owner.send({ type: 'PHASE', detail });
    }
    function onActivate(detail: ActivationDetail): void {
        if (open && owner.alive) owner.send({ type: 'ACTIVATE', detail });
    }

    // The native disabled state is observed, never written. See button/index.ts for the three inputs.
    observeNativeDisabled(life, button, (disabled) => {
        if (open && owner.alive) owner.send({ type: 'NATIVE', disabled });
    });
    secondaryRelease = trackPrimaryRelease(life, button, () => {
        if (open && owner.alive) owner.send({ type: 'REFRESH' });
    });
    press = attachPress(button, life, {
        disabled: owner.snapshot.context.disabled,
        pending: false,
        preventFocusOnPress: first.preventFocusOnPress,
        onPhase,
        onActivate,
    });
    owner.send({ type: 'INIT' });

    return {
        update(options) {
            if (!owner.alive) return;
            const next = normalise(options);
            if (owner.snapshot.context.controlled && next.selected === undefined)
                throw new TypeError('A controlled toggle button cannot become uncontrolled during an attachment');
            owner.send({ type: 'OPTIONS', options: next });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH' });
        },
        focus(options) {
            if (owner.alive) owner.send({ type: 'FOCUS', options });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        get selected() {
            return owner.snapshot.context.accepted;
        },
        get control() {
            return button;
        },
        get key() {
            return key;
        },
    };
}
