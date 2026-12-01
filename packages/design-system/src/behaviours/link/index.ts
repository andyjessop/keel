/**
 * Link: a native `<a href>` enhanced with the shared press phases, a disabled
 * state, a current marker read from the host's `aria-current`, and focus
 * policies. The anchor stays the navigation owner: the controller never writes
 * `href`, `target`, `rel`, `download` or other navigation attributes, and it
 * never prevents an enabled click. A link without a destination (no `href`) is
 * an ordinary element with the link role; activating it dispatches `ui-action`
 * and never navigates.
 *
 * Flat machine `link` (one owner per attachment):
 *   attaching --INIT-->        ready
 *   ready     --UPDATE-->      ready    (syncPress; commit projects disabled and focus policy)
 *   ready     --REFRESH-->     ready    (observe href and aria-current)
 *   ready     --OBSERVED-->    ready    (destination or current changed: commit; else ignored)
 *   ready     --PHASE-->       ready    (pressed token, notify host)
 *   ready     --ACTIVATE-->    ready    (notify host; request client navigation when the source would) [rejected when disabled]
 *   ready     --FOCUS-->       ready    (focus the link) [ignored when disabled]
 *   any       --DESTROY-->     stopped  (release everything)
 *
 * The press service (internal/press) owns the press phases and suppresses the
 * click while disabled. This module has no top-level reference to `window`,
 * `document` or `HTMLElement` and imports no element.
 */
import { type Controller, lifetime, part } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, reject } from '../../internal/machine';
import { type ActivationDetail, attachPress, type PointerKind, type PressDetail, type PressHandle } from '../../internal/press';
import { projectTokens } from '../../internal/state';

export type { PointerKind, PressDetail };

const HTML = 'http://www.w3.org/1999/xhtml';

export interface LinkActionDetail {
    /** The link's `id`, or null when it has none. */
    readonly id: string | null;
    readonly pointerType: PointerKind;
    /** The click that activated the link. For a link without a destination this is a synthetic click made for Enter. */
    readonly originalEvent: MouseEvent;
}

/** A request for client-side navigation, the detail of `ui-navigate-request`. */
export interface LinkNavigateRequest {
    /** The link's `href` attribute, as written. */
    readonly href: string;
    /** The link's `target` attribute, or null when it has none. */
    readonly target: string | null;
    /** What caused the activation. A press (pointer or keyboard) is the only cause today. */
    readonly reason: 'press';
    /** The click that activated the link. */
    readonly originalEvent: MouseEvent;
}

export interface LinkOptions {
    /** Prevent navigation and activation, remove the link from the tab order and mark it disabled. Default false. */
    disabled?: boolean;
    /** Focus the link once when the attachment is created. Default false. */
    autoFocus?: boolean;
    /** Write tabindex="-1" so Tab skips the link. Default false. */
    excludeFromTabOrder?: boolean;
    /** Prevent a pointer press from moving focus to the link. Forced on while disabled. Default false. */
    preventFocusOnPress?: boolean;
    /** One permitted activation, including a modified click. Navigation is unaffected. Direct attachment only; the element dispatches `ui-action`. */
    onAction?: (detail: LinkActionDetail) => void;
    /** Press phases. Direct attachment only; the element dispatches `ui-press`. */
    onPressPhase?: (detail: PressDetail) => void;
    /**
     * Cancelable request to navigate client-side, raised when the source would hand an enabled activation to a router
     * (see `navigationRequest`). Return false to cancel: the controller then prevents the native navigation. Direct
     * attachment only; the element dispatches `ui-navigate-request`. Without a callback the native anchor navigates.
     */
    onNavigateRequest?: (detail: LinkNavigateRequest) => boolean | void;
}

export interface LinkHandle extends Controller<LinkOptions> {
    focus: (options?: FocusOptions) => void;
}

interface Normalised {
    readonly disabled: boolean;
    readonly autoFocus: boolean;
    readonly excludeFromTabOrder: boolean;
    readonly preventFocusOnPress: boolean;
    readonly onAction: LinkOptions['onAction'];
    readonly onPressPhase: LinkOptions['onPressPhase'];
    readonly onNavigateRequest: LinkOptions['onNavigateRequest'];
}

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Link option ${name} must be a boolean`);
    return value === true;
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Link option ${name} must be a function`);
    return value;
}

/** Validate a complete option snapshot and apply the defaults. Throws `TypeError` before anything is touched. */
function normalise(options: LinkOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    return {
        disabled: flag('disabled', o['disabled']),
        autoFocus: flag('autoFocus', o['autoFocus']),
        excludeFromTabOrder: flag('excludeFromTabOrder', o['excludeFromTabOrder']),
        preventFocusOnPress: flag('preventFocusOnPress', o['preventFocusOnPress']),
        onAction: callback('onAction', o['onAction'] as LinkOptions['onAction']),
        onPressPhase: callback('onPressPhase', o['onPressPhase'] as LinkOptions['onPressPhase']),
        onNavigateRequest: callback('onNavigateRequest', o['onNavigateRequest'] as LinkOptions['onNavigateRequest']),
    };
}

/**
 * A link navigates only when it is a native anchor with an `href` attribute.
 * This is the source's `href && !isDisabled ? 'a' : 'span'` choice (Link.tsx:102)
 * with the disabled test moved to the `disabled` option: a disabled anchor keeps
 * its `href` and is blocked by the controller instead of being replaced.
 */
export function hasDestination(link: HTMLElement): boolean {
    return link.localName === 'a' && link.namespaceURI === HTML && link.hasAttribute('href');
}

/** The host's `aria-current`. Absent and the value `false` mean not current. */
function isCurrent(link: HTMLElement): boolean {
    const value = link.getAttribute('aria-current');
    return value !== null && value !== 'false';
}

/**
 * The request for an activation that the source hands to a router, or null when the browser's own
 * navigation is left alone. This ports `shouldClientNavigate` (openLink.tsx:92-104) and the conditions
 * in `handleLinkClick` around it (openLink.tsx:211-219):
 *   - a native anchor (hasDestination); a link without one has no navigation to request;
 *   - the click is not already prevented (openLink.tsx:216);
 *   - the `href` is not empty (openLink.tsx:218 requires the href prop). An empty `href=""` still
 *     navigates natively (contract decision 2), but it raises no request;
 *   - no target other than `_self` (openLink.tsx:96, read with getAttribute, see line 93);
 *   - same origin as the page (openLink.tsx:97);
 *   - no download attribute (openLink.tsx:98);
 *   - no Meta, Control, Alt or Shift key on the click (openLink.tsx:99-102).
 */
function navigationRequest(link: HTMLElement, event: MouseEvent): LinkNavigateRequest | null {
    if (!hasDestination(link) || event.defaultPrevented) return null;
    const anchor = link as HTMLAnchorElement;
    const href = anchor.getAttribute('href') ?? '';
    const target = anchor.getAttribute('target');
    if (href === '') return null;
    if (target && target !== '_self') return null;
    if (anchor.origin !== location.origin) return null;
    if (anchor.hasAttribute('download')) return null;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return null;
    return { href, target, reason: 'press', originalEvent: event };
}

/**
 * Space is not a press on a link. The source's usePress accepts only Enter for
 * link roles (usePress.ts:1057), so Space keeps the browser's own meaning. The
 * click that Space would produce does not exist for an anchor anyway.
 */
function notSpace(event: globalThis.Event): boolean {
    if (event.type !== 'keydown' && event.type !== 'keyup') return true;
    const key = (event as KeyboardEvent).key;
    return key !== ' ' && key !== 'Spacebar';
}

type State = 'attaching' | 'ready' | 'stopped';
interface Context {
    readonly options: Normalised;
    /** Latest observation of the native anchor's `href`. */
    readonly destination: boolean;
    /** Latest observation of the host's `aria-current`. */
    readonly current: boolean;
    /** Latest `pressed` from a press `change` phase. */
    readonly pressed: boolean;
}
type Event =
    | { type: 'INIT' }
    | { type: 'UPDATE'; options: Normalised }
    | { type: 'REFRESH' }
    | { type: 'OBSERVED'; destination: boolean; current: boolean }
    | { type: 'PHASE'; detail: PressDetail }
    | { type: 'ACTIVATE'; detail: ActivationDetail }
    | { type: 'FOCUS'; options: FocusOptions | undefined }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'syncPress' }
    | { type: 'observe' }
    | { type: 'focusInitial' }
    | { type: 'focus'; options: FocusOptions | undefined }
    | { type: 'notifyPhase'; detail: PressDetail }
    | { type: 'notifyAction'; detail: ActivationDetail }
    | { type: 'requestNavigation'; detail: ActivationDetail }
    | { type: 'release' };

const linkMachine = defineMachine<State, Context, Event, Effect>({
    id: 'link',
    states: ['attaching', 'ready', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', s.context, { type: 'release' }),
    },
    on: {
        attaching: {
            INIT: (s) => accept('ready', s.context, { type: 'focusInitial' }),
        },
        ready: {
            UPDATE: (s, e) => accept('ready', { ...s.context, options: e.options }, { type: 'syncPress' }),
            REFRESH: (s) => accept('ready', s.context, { type: 'observe' }),
            OBSERVED: (s, e) =>
                e.destination === s.context.destination && e.current === s.context.current
                    ? ignore(s, 'unchanged')
                    : accept('ready', { ...s.context, destination: e.destination, current: e.current }),
            PHASE: (s, e) =>
                accept(
                    'ready',
                    e.detail.phase === 'change' ? { ...s.context, pressed: e.detail.pressed === true } : s.context,
                    { type: 'notifyPhase', detail: e.detail },
                ),
            ACTIVATE: (s, e) =>
                s.context.options.disabled
                    ? reject(s, 'disabled')
                    : accept(
                          'ready',
                          s.context,
                          { type: 'notifyAction', detail: e.detail },
                          { type: 'requestNavigation', detail: e.detail },
                      ),
            FOCUS: (s, e) =>
                s.context.options.disabled
                    ? ignore(s, 'disabled')
                    : accept('ready', s.context, { type: 'focus', options: e.options }),
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

/**
 * Attach link behaviour. `root` is the link part itself (a native `<a>` or any
 * element marked `data-ui-part="link"`), or a wrapper that owns exactly one such part.
 */
export function attachLink(root: HTMLElement, initial: LinkOptions = {}): LinkHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'link');
    let link: HTMLElement;
    try {
        link = root.getAttribute('data-ui-part') === 'link' ? root : part(root, 'link');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    // A host `role` other than `link` belongs to the host, so the controller does not replace it.
    const hostRole = link.getAttribute('role');
    const roleIsFree = hostRole === null || hostRole === 'link';

    let open = true;
    let press: PressHandle | undefined;

    const owner = createOwner(
        linkMachine,
        {
            state: 'attaching',
            context: { options: first, destination: hasDestination(link), current: isCurrent(link), pressed: false },
        },
        {
            owner: 'link',
            commit(next) {
                if (next.state === 'stopped') return;
                const { options, destination, current, pressed } = next.context;
                // Each of these is written only while the controller owns it, and restored on destroy.
                // An enabled native anchor gets no tabindex (the native default is focusable) and no role.
                own('aria-disabled', options.disabled ? 'true' : null);
                own('role', !destination && roleIsFree ? 'link' : null);
                own('tabindex', options.disabled || options.excludeFromTabOrder ? '-1' : destination ? null : '0');
                projectTokens(life, link, [options.disabled && 'disabled', pressed && 'pressed', current && 'current']);
            },
            run(effect, self) {
                const { options } = self.snapshot.context;
                switch (effect.type) {
                    case 'syncPress':
                        press?.update(pressOptions(self.snapshot.context.options));
                        return;
                    case 'observe':
                        self.send({ type: 'OBSERVED', destination: hasDestination(link), current: isCurrent(link) });
                        return;
                    case 'focusInitial':
                        if (options.autoFocus && !options.disabled) link.focus();
                        return;
                    case 'focus':
                        link.focus(effect.options);
                        return;
                    case 'notifyPhase':
                        options.onPressPhase?.(effect.detail);
                        return;
                    case 'notifyAction':
                        options.onAction?.({
                            id: link.id || null,
                            pointerType: effect.detail.pointerType,
                            originalEvent: effect.detail.originalEvent,
                        });
                        return;
                    case 'requestNavigation': {
                        // The click is still being dispatched here, so a cancel can stop the native navigation.
                        const request = navigationRequest(link, effect.detail.originalEvent);
                        if (request === null) return;
                        const proceed = options.onNavigateRequest ? options.onNavigateRequest(request) !== false : true;
                        if (!proceed) effect.detail.originalEvent.preventDefault();
                        return;
                    }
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

    /** Write an owned attribute, or give back the host's value when the controller no longer wants it. */
    function own(name: string, value: string | null): void {
        if (value === null) life.restoreAttrs(link, [name]);
        else life.attr(link, name, value);
    }

    function pressOptions(options: Normalised) {
        return {
            disabled: options.disabled,
            // A disabled link must not take focus from a pointer either: the source's disabled span is not focusable.
            preventFocusOnPress: options.preventFocusOnPress || options.disabled,
            accepts: notSpace,
            onPhase,
            onActivate,
        };
    }

    function onPhase(detail: PressDetail): void {
        if (open && owner.alive) owner.send({ type: 'PHASE', detail });
    }
    function onActivate(detail: ActivationDetail): void {
        if (open && owner.alive) owner.send({ type: 'ACTIVATE', detail });
    }

    press = attachPress(link, life, pressOptions(first));

    // A disabled anchor keeps its native meaning for nothing: the browser would otherwise open a
    // middle-click in a new tab. The source's disabled span has no such behaviour, so the controller
    // cancels the auxiliary click. The primary click is already cancelled by the press service.
    life.listen(link, 'auxclick', (event) => {
        if (owner.snapshot.context.options.disabled) event.preventDefault();
    });

    // A link without a destination is not an anchor, so Enter does not click it. Enter activates it
    // here instead, through a click that the press service sees as a keyboard activation. The press
    // listener on the same target runs first, so the press starts before this click.
    life.listen(link, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        if (hasDestination(link) || e.key !== 'Enter' || e.repeat || e.isComposing) return;
        if (owner.snapshot.context.options.disabled) return;
        e.preventDefault();
        link.click();
    });

    // Host changes to the navigation target or the current marker reach the owner here, so a
    // plain-HTML host does not have to call refresh(). Only these two attributes are observed:
    // the controller's own writes (role, tabindex, aria-disabled, data-ui-state) never match.
    const observer = new MutationObserver(() => {
        if (owner.alive) owner.send({ type: 'REFRESH' });
    });
    observer.observe(link, { attributes: true, attributeFilter: ['href', 'aria-current'] });
    life.observe(observer);

    owner.send({ type: 'INIT' });

    return {
        update(options) {
            if (!owner.alive) return;
            owner.send({ type: 'UPDATE', options: normalise(options) });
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
