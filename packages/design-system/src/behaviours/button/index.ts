/**
 * Button: a native `<button>` enhanced with the shared press phases, a
 * host-owned pending condition and result, focus policies and public state
 * projections. The native button stays the semantic and form owner; the host
 * owns the pending work and its outcome. The controller never starts or
 * finishes that work and never invents a result.
 *
 * Flat machine `button` (one owner per attachment):
 *   attaching --INIT-->        idle | working   (pending option decides)
 *   idle      --UPDATE-->      idle | working   (syncPress, announce on change)
 *   working   --UPDATE-->      idle | working
 *   idle|working --NATIVE-->   same             (native :disabled observed)
 *   idle|working --REFRESH-->  same             (observe :disabled again)
 *   idle|working --PHASE-->    same             (pressed token, notify host)
 *   idle      --ACTIVATE-->    idle             (notify host)  [rejected when disabled]
 *   working   --ACTIVATE-->    rejected         (pending)
 *   idle|working --FOCUS-->    same             (focus the native button)
 *   any       --DESTROY-->     stopped          (release everything)
 *
 * The press service (internal/press) owns the press machine; the element
 * lifecycle owner (elements/base) owns readiness. This module has no top-level
 * reference to `window`, `document` or `HTMLElement` and imports no element.
 */
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { type Controller, lifetime, optionalPart, part, setText } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, reject } from '../../internal/machine';
import { type ActivationDetail, attachPress, type PointerKind, type PressDetail, type PressHandle } from '../../internal/press';
import { projectActivity, projectTokens } from '../../internal/state';

export type { PointerKind, PressDetail };

export type ButtonResult = 'none' | 'success' | 'error' | 'cancelled';

const RESULTS: readonly ButtonResult[] = ['none', 'success', 'error', 'cancelled'];

export interface ButtonActionDetail {
    /** The native button's `id`, or null when it has none. */
    readonly id: string | null;
    readonly pointerType: PointerKind;
    /** The native click that activated the button. */
    readonly originalEvent: MouseEvent;
}

export interface ButtonOptions {
    /** Host-owned pending condition. Default false. */
    pending?: boolean;
    /** Host-owned terminal outcome. Default 'none'. Projected only while not pending. */
    result?: ButtonResult;
    /** Focus the button once when the attachment is created. Default false. */
    autoFocus?: boolean;
    /** Write tabindex="-1" so Tab skips the button. Default false. */
    excludeFromTabOrder?: boolean;
    /** Prevent a pointer press from moving focus to the button. Default false. */
    preventFocusOnPress?: boolean;
    /** Announced in the status region when pending starts and the button has focus. Default ''. */
    pendingLabel?: string;
    /** Announced in the status region when pending ends and the button has focus. Default ''. */
    settledLabel?: string;
    /** Live-region element for announcements. Overrides the `status` part. Fixed for an attachment. */
    status?: HTMLElement | null;
    /** One enabled activation. Direct attachment only; the element dispatches `ui-action`. */
    onAction?: (detail: ButtonActionDetail) => void;
    /** Press phases. Direct attachment only; the element dispatches `ui-press`. */
    onPressPhase?: (detail: PressDetail) => void;
}

export interface ButtonHandle extends Controller<ButtonOptions> {
    focus: (options?: FocusOptions) => void;
}

interface Normalised {
    readonly pending: boolean;
    readonly result: ButtonResult;
    readonly autoFocus: boolean;
    readonly excludeFromTabOrder: boolean;
    readonly preventFocusOnPress: boolean;
    readonly pendingLabel: string;
    readonly settledLabel: string;
    readonly status: HTMLElement | null | undefined;
    readonly onAction: ButtonOptions['onAction'];
    readonly onPressPhase: ButtonOptions['onPressPhase'];
}

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Button option ${name} must be a boolean`);
    return value === true;
}
function text(name: string, value: unknown): string {
    if (value !== undefined && typeof value !== 'string') throw new TypeError(`Button option ${name} must be a string`);
    return value ?? '';
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Button option ${name} must be a function`);
    return value;
}

/** Validate a complete option snapshot and apply the defaults. Throws `TypeError` before anything is touched. */
function normalise(options: ButtonOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    const result = o['result'];
    if (result !== undefined && !RESULTS.includes(result as ButtonResult))
        throw new TypeError(`Button option result must be one of ${RESULTS.join(', ')}`);
    const status = o['status'];
    if (status !== undefined && status !== null && (typeof status !== 'object' || (status as Node).nodeType !== 1))
        throw new TypeError('Button option status must be an element or null');
    return {
        pending: flag('pending', o['pending']),
        result: (result as ButtonResult | undefined) ?? 'none',
        autoFocus: flag('autoFocus', o['autoFocus']),
        excludeFromTabOrder: flag('excludeFromTabOrder', o['excludeFromTabOrder']),
        preventFocusOnPress: flag('preventFocusOnPress', o['preventFocusOnPress']),
        pendingLabel: text('pendingLabel', o['pendingLabel']),
        settledLabel: text('settledLabel', o['settledLabel']),
        status: status as HTMLElement | null | undefined,
        onAction: callback('onAction', o['onAction'] as ButtonOptions['onAction']),
        onPressPhase: callback('onPressPhase', o['onPressPhase'] as ButtonOptions['onPressPhase']),
    };
}

const HTML = 'http://www.w3.org/1999/xhtml';
function isButton(el: Element): el is HTMLButtonElement {
    return el.localName === 'button' && el.namespaceURI === HTML;
}

/** Native buttons that an attachment currently controls. A second attachment to one is an error. */
const claimed = new WeakSet<Element>();

type State = 'attaching' | 'idle' | 'working' | 'stopped';
interface Context {
    readonly options: Normalised;
    /** Latest native observation of `button.matches(':disabled')`. */
    readonly disabled: boolean;
    /** Latest `pressed` from a press `change` phase. */
    readonly pressed: boolean;
}
type Event =
    | { type: 'INIT' }
    | { type: 'UPDATE'; options: Normalised }
    | { type: 'NATIVE'; disabled: boolean }
    | { type: 'REFRESH' }
    | { type: 'PHASE'; detail: PressDetail }
    | { type: 'ACTIVATE'; detail: ActivationDetail }
    | { type: 'FOCUS'; options: FocusOptions | undefined }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'syncPress' }
    | { type: 'announce'; entering: boolean }
    | { type: 'focusInitial' }
    | { type: 'focus'; options: FocusOptions | undefined }
    | { type: 'observe' }
    | { type: 'notifyPhase'; detail: PressDetail }
    | { type: 'notifyAction'; detail: ActivationDetail }
    | { type: 'release' };

const stateFor = (options: Normalised): State => (options.pending ? 'working' : 'idle');

const buttonMachine = defineMachine<State, Context, Event, Effect>({
    id: 'button',
    states: ['attaching', 'idle', 'working', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', s.context, { type: 'release' }),
    },
    on: {
        attaching: {
            INIT: (s) => accept(stateFor(s.context.options), s.context, { type: 'focusInitial' }),
        },
        idle: {
            UPDATE: (s, e) => {
                const next = stateFor(e.options);
                const effects: Effect[] = [{ type: 'syncPress' }];
                if (next === 'working') effects.push({ type: 'announce', entering: true });
                return accept(next, { ...s.context, options: e.options }, ...effects);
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
            ACTIVATE: (s, e) =>
                s.context.disabled ? reject(s, 'disabled') : accept(s.state, s.context, { type: 'notifyAction', detail: e.detail }),
            FOCUS: (s, e) => (s.context.disabled ? ignore(s, 'disabled') : accept(s.state, s.context, { type: 'focus', options: e.options })),
        },
        working: {
            UPDATE: (s, e) => {
                const next = stateFor(e.options);
                const effects: Effect[] = [{ type: 'syncPress' }];
                if (next === 'idle') effects.push({ type: 'announce', entering: false });
                return accept(next, { ...s.context, options: e.options }, ...effects);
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
            ACTIVATE: (s) => reject(s, s.context.disabled ? 'disabled' : 'pending'),
            FOCUS: (s, e) => (s.context.disabled ? ignore(s, 'disabled') : accept(s.state, s.context, { type: 'focus', options: e.options })),
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

/**
 * Attach button behaviour. `root` is the native `<button>` itself, or a wrapper
 * element that owns exactly one `[data-ui-part="button"]` native button and, optionally, one
 * `[data-ui-part="status"]` live region.
 */
export function attachButton(root: HTMLElement, initial: ButtonOptions = {}): ButtonHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'button');
    let button: HTMLButtonElement;
    let region: HTMLElement | null;
    let partStatus: HTMLElement | null = null;
    try {
        const found = isButton(root) ? root : part(root, 'button');
        if (!isButton(found)) throw new TypeError('The button part must be a native <button> element');
        if (claimed.has(found)) throw new Error('Button is already attached');
        button = found;
        partStatus = isButton(root) ? null : optionalPart(root, 'status');
        region = first.status !== undefined ? first.status : partStatus;
        checkRegion(button, region);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    claimed.add(button);
    life.defer(() => claimed.delete(button));

    // A button without a `type` attribute defaults to `button`, like the source. An
    // explicit host `type` (including submit and reset) is never written.
    if (!button.hasAttribute('type')) life.attr(button, 'type', 'button');

    let open = true;
    /** True while the pointerup being dispatched is not a primary-button release. */
    let secondaryRelease = false;
    let hostAria: string | null = null;
    let hostTabindex: string | null = null;
    let excluded = false;
    let lastMessage = '';
    let press: PressHandle | undefined;
    let announcer: Announcer | undefined;
    if (region) {
        const live = region;
        announcer = createAnnouncer(life, live, 'assertive');
        life.defer(() => {
            if (lastMessage && live.textContent === lastMessage) setText(live, '');
        });
    }

    const owner = createOwner(
        buttonMachine,
        { state: 'attaching', context: { options: first, disabled: button.matches(':disabled'), pressed: false } },
        {
            owner: 'button',
            commit(next, previous) {
                if (next.state === 'stopped') return;
                const { options } = next.context;
                const working = next.state === 'working';
                projectActivity(life, button, working ? 'working' : 'idle', working ? 'none' : options.result);
                projectTokens(life, button, [next.context.disabled && 'disabled', next.context.pressed && 'pressed']);
                if (working) {
                    if (previous.state !== 'working') hostAria = button.getAttribute('aria-disabled');
                    life.attr(button, 'aria-disabled', 'true');
                } else if (previous.state === 'working' && button.getAttribute('aria-disabled') === 'true') {
                    life.attr(button, 'aria-disabled', hostAria);
                }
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
                            pending: options.pending,
                            preventFocusOnPress: options.preventFocusOnPress,
                            onPhase: onPhase,
                            onActivate: onActivate,
                        });
                        return;
                    case 'announce': {
                        if (!announcer) return;
                        const message = effect.entering ? options.pendingLabel : options.settledLabel;
                        const focused = button.ownerDocument.activeElement === button;
                        if (message && focused) {
                            lastMessage = message;
                            announcer.announce(message);
                        } else if (!effect.entering) {
                            announcer.clear();
                        }
                        return;
                    }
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
                    case 'notifyAction':
                        options.onAction?.({
                            id: button.id || null,
                            pointerType: effect.detail.pointerType,
                            originalEvent: effect.detail.originalEvent,
                        });
                        return;
                    case 'release':
                        open = false;
                        press?.destroy();
                        // Destroying the lifetime cancels the announcer's repeat frame; the region text is cleaned up
                        // by the deferred check registered at attach (only text still equal to our last message).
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
        // The shared press service reports `up` for any release over the target, including a
        // secondary or middle button. Only a primary release is a press release (contract: BUTTON-001).
        if (detail.phase === 'up' && secondaryRelease && detail.pointerType !== 'keyboard') return;
        if (open && owner.alive) owner.send({ type: 'PHASE', detail });
    }
    function onActivate(detail: ActivationDetail): void {
        if (open && owner.alive) owner.send({ type: 'ACTIVATE', detail });
    }

    // The native disabled state is observed, not duplicated. Three inputs report it:
    // the attribute observer, a re-read at every pointer press start (a disabled
    // fieldset ancestor raises no event) and refresh(). The press-start listener is
    // registered before the press service's own, so it runs first.
    const observer = new MutationObserver(() => {
        if (open && owner.alive) owner.send({ type: 'NATIVE', disabled: button.matches(':disabled') });
    });
    observer.observe(button, { attributes: true, attributeFilter: ['disabled'] });
    life.observe(observer);
    life.listen(
        button,
        'pointerdown',
        () => {
            secondaryRelease = false;
            if (open && owner.alive) owner.send({ type: 'REFRESH' });
        },
        true,
    );
    life.listen(
        button,
        'pointerup',
        (event) => {
            const e = event as PointerEvent;
            secondaryRelease = e.button !== 0 || !e.isPrimary;
        },
        true,
    );
    press = attachPress(button, life, {
        disabled: owner.snapshot.context.disabled,
        pending: first.pending,
        preventFocusOnPress: first.preventFocusOnPress,
        onPhase,
        onActivate,
    });
    owner.send({ type: 'INIT' });

    function checkRegion(owningButton: HTMLButtonElement, candidate: HTMLElement | null | undefined): void {
        if (!candidate) return;
        if (candidate === owningButton || owningButton.contains(candidate) || candidate.contains(owningButton))
            throw new TypeError('The status region must be outside the native button');
        if (candidate.ownerDocument !== owningButton.ownerDocument) throw new TypeError('The status region must be in the button document');
    }

    return {
        update(options) {
            if (!owner.alive) return;
            const next = normalise(options);
            const resolved = next.status !== undefined ? next.status : partStatus;
            if ((resolved ?? null) !== (region ?? null)) throw new TypeError('The status region cannot change during an attachment');
            owner.send({ type: 'UPDATE', options: next });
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
    };
}
