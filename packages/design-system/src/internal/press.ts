/**
 * Shared press interaction (capability K02).
 *
 * The native `click` event stays the single activation authority: it already
 * covers mouse, touch, pen, Enter, Space, assistive-technology and programmatic
 * activation, and it is what submits forms. This service adds the press phases
 * around it (start, end, up and pressed changes), suppresses activation while
 * disabled or pending, suppresses repeated Enter activations and identifies the
 * input modality of each activation.
 *
 * Flat machine: idle | pointer-inside | pointer-outside | keyboard.
 *   idle           --POINTER_DOWN-->   pointer-inside (start, change true)
 *   pointer-inside --POINTER_LEAVE-->  pointer-outside (change false)
 *   pointer-outside--POINTER_ENTER-->  pointer-inside (change true)
 *   pointer-*      --POINTER_UP-->     idle (up if inside, end, change false)
 *   pointer-*      --POINTER_CANCEL--> idle (end, change false)
 *   idle           --KEY_DOWN-->       keyboard (start, change true)
 *   keyboard       --KEY_UP|BLUR-->    idle (up when released, end, change false)
 *   any            --CLICK-->          activation when permitted, else suppressed
 *   any            --UPDATE disabled|pending--> idle (press ends, no activation)
 *   any            --DESTROY-->        stopped (listeners released)
 * POINTER_UP over the target without a prior start reports `up` only.
 * A long press ends with a CLEAR_LONG_PRESS 100 ms after the release (a timer in the press
 * scope), or at once on a key press, so a later activation is not suppressed as its click.
 */
import { accept, createOwner, defineMachine, ignore, reject } from './machine';
import type { Scope } from './scope';

export type PointerKind = 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';
export type PressPhase = 'start' | 'end' | 'up' | 'change';

export interface PressDetail {
    readonly phase: PressPhase;
    readonly pointerType: PointerKind;
    /** Present for `change`. */
    readonly pressed?: boolean;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
    /** Pointer position relative to the target's border box, in CSS pixels. Pointer phases only. */
    readonly x?: number;
    readonly y?: number;
    /** The key that drives a keyboard press. Keyboard phases only. */
    readonly key?: string;
}

export interface ActivationDetail {
    readonly pointerType: PointerKind;
    readonly originalEvent: MouseEvent;
}

export interface PressOptions {
    /** Suppresses press and activation. Native disabled already blocks clicks. */
    readonly disabled?: boolean;
    /** Keeps focus and keyboard reachability but suppresses activation and new presses. */
    readonly pending?: boolean;
    /** Prevent pointer presses from moving focus to the target. */
    readonly preventFocusOnPress?: boolean;
    readonly onPhase?: (detail: PressDetail) => void;
    /** One permitted activation. */
    readonly onActivate?: (detail: ActivationDetail) => void;
    /**
     * Long press (source useLongPress): when a pointer press of one of
     * `pointerTypes` (default touch, mouse, pen) stays down for `threshold`
     * milliseconds (default 500), `onLongPress` is called once and the click
     * that ends that press does not activate. Touch context menus are
     * suppressed while a long-pressable press is in progress.
     */
    /**
     * Filter the raw events this press handles (pointerdown, pointerup, mousedown, keydown,
     * keyup and click). Returning false ignores the event, for example one that started in an
     * interactive child of a collection row. Default: accept all. Decision D-063.
     */
    readonly accepts?: (event: globalThis.Event) => boolean;
    readonly longPress?: {
        readonly threshold?: number;
        readonly pointerTypes?: readonly PointerKind[];
        readonly onLongPress: (detail: PressDetail) => void;
    };
}

export interface PressHandle {
    update: (options: PressOptions) => void;
    readonly pressed: boolean;
    destroy: () => void;
}

type State = 'idle' | 'pointer-inside' | 'pointer-outside' | 'keyboard' | 'stopped';
interface Context {
    readonly options: PressOptions;
    readonly pointerId: number | null;
    readonly pointerType: PointerKind;
    readonly key: string | null;
    /** Modality of the most recent press, used to label the following click. */
    readonly lastModality: PointerKind | null;
    /** The current pointer press reached the long-press threshold; its click does not activate. */
    readonly longPressed: boolean;
}
interface Modifiers {
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    x?: number;
    y?: number;
    key?: string;
}
type Event =
    | ({ type: 'POINTER_DOWN'; pointerId: number; pointerType: PointerKind } & Modifiers)
    | ({ type: 'POINTER_ENTER' } & Modifiers)
    | ({ type: 'POINTER_LEAVE' } & Modifiers)
    | ({ type: 'POINTER_UP'; pointerId: number; pointerType: PointerKind; inside: boolean } & Modifiers)
    | ({ type: 'POINTER_CANCEL' } & Modifiers)
    | ({ type: 'KEY_DOWN'; key: string; repeat: boolean } & Modifiers)
    | ({ type: 'KEY_UP'; key: string } & Modifiers)
    | { type: 'BLUR' }
    | { type: 'CLICK'; event: MouseEvent }
    | { type: 'LONG_PRESS'; pointerId: number }
    | { type: 'CLEAR_LONG_PRESS' }
    | { type: 'UPDATE'; options: PressOptions }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'phase'; detail: PressDetail }
    | { type: 'activate'; detail: ActivationDetail }
    | { type: 'suppress'; event: MouseEvent }
    | { type: 'track'; longPress: boolean }
    | { type: 'longpress'; detail: PressDetail }
    | { type: 'scheduleClear' }
    | { type: 'untrack' }
    | { type: 'release' };

const blocked = (o: PressOptions): boolean => Boolean(o.disabled || o.pending);
const mods = (e: Partial<Modifiers>): Modifiers => {
    const m: Modifiers = {
        shiftKey: Boolean(e.shiftKey),
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
    };
    if (e.x !== undefined) m.x = e.x;
    if (e.y !== undefined) m.y = e.y;
    if (e.key !== undefined) m.key = e.key;
    return m;
};
const phase = (p: PressPhase, pointerType: PointerKind, m: Modifiers, pressed?: boolean): Effect => ({
    type: 'phase',
    detail: pressed === undefined ? { phase: p, pointerType, ...m } : { phase: p, pointerType, pressed, ...m },
});
const pressKey = (key: string): boolean => key === 'Enter' || key === ' ';
const none: Modifiers = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

function endPress(context: Context, m: Modifiers, up: boolean): Effect[] {
    const effects: Effect[] = [];
    if (up) effects.push(phase('up', context.pointerType, m));
    effects.push(phase('end', context.pointerType, m), phase('change', context.pointerType, m, false), { type: 'untrack' });
    return effects;
}

/**
 * After a long press ends, the click that the release produces is still suppressed for
 * CLICK_WINDOW_MS, and then the suppression lapses. Source: useLongPress.ts lines 121 to 131,
 * which removes its click listener 100 ms after pointerup. Only a long press needs a timer.
 */
export const CLICK_WINDOW_MS = 100;
function clearSoon(context: Context): Effect[] {
    return context.longPressed ? [{ type: 'scheduleClear' }] : [];
}

const pressMachine = defineMachine<State, Context, Event, Effect>({
    id: 'press',
    states: ['idle', 'pointer-inside', 'pointer-outside', 'keyboard', 'stopped'],
    any: {
        UPDATE: (s, e) => {
            const context = { ...s.context, options: e.options };
            if (s.state !== 'idle' && blocked(e.options))
                return accept('idle', { ...context, pointerId: null, key: null }, ...endPress(s.context, none, false));
            return accept(s.state, context);
        },
        CLICK: (s, e) => {
            if (blocked(s.context.options)) return accept(s.state, s.context, { type: 'suppress', event: e.event });
            if (s.context.longPressed)
                return accept(s.state, { ...s.context, longPressed: false, lastModality: null }, { type: 'suppress', event: e.event });
            const pointerType: PointerKind =
                e.event.detail === 0 && s.context.lastModality !== 'keyboard' ? 'virtual' : (s.context.lastModality ?? 'virtual');
            return accept(s.state, { ...s.context, lastModality: null }, { type: 'activate', detail: { pointerType, originalEvent: e.event } });
        },
        DESTROY: (s) => {
            const ending = s.state === 'idle' ? [] : endPress(s.context, none, false);
            return accept('stopped', s.context, ...ending, { type: 'release' });
        },
        CLEAR_LONG_PRESS: (s) =>
            s.state === 'stopped' || s.state === 'pointer-inside'
                ? ignore(s, 'not clearable now')
                : accept(s.state, { ...s.context, longPressed: false }),
        POINTER_UP: (s, e) =>
            e.inside && !blocked(s.context.options)
                ? accept(s.state, s.context, phase('up', e.pointerType, mods(e)))
                : ignore(s, 'release without a press on this target'),
    },
    on: {
        idle: {
            POINTER_DOWN: (s, e) =>
                blocked(s.context.options)
                    ? reject(s, s.context.options.pending ? 'pending' : 'disabled')
                    : accept(
                          'pointer-inside',
                          { ...s.context, pointerId: e.pointerId, pointerType: e.pointerType, lastModality: e.pointerType, longPressed: false },
                          {
                              type: 'track',
                              longPress:
                                  !!s.context.options.longPress &&
                                  (s.context.options.longPress.pointerTypes ?? ['touch', 'mouse', 'pen']).includes(e.pointerType),
                          },
                          phase('start', e.pointerType, mods(e)),
                          phase('change', e.pointerType, mods(e), true),
                      ),
            KEY_DOWN: (s, e) => {
                if (!pressKey(e.key)) return ignore(s, 'not a press key');
                if (blocked(s.context.options)) return reject(s, 'blocked');
                if (e.repeat) return ignore(s, 'repeat');
                return accept(
                    'keyboard',
                    { ...s.context, key: e.key, pointerType: 'keyboard', lastModality: 'keyboard', longPressed: false },
                    phase('start', 'keyboard', mods(e)),
                    phase('change', 'keyboard', mods(e), true),
                );
            },
        },
        'pointer-inside': {
            LONG_PRESS: (s, e) =>
                e.pointerId === s.context.pointerId && !s.context.longPressed
                    ? accept('pointer-inside', { ...s.context, longPressed: true }, {
                          type: 'longpress',
                          detail: { phase: 'start', pointerType: s.context.pointerType, ...none },
                      })
                    : ignore(s, 'stale long press'),
            POINTER_LEAVE: (s, e) => accept('pointer-outside', s.context, phase('change', s.context.pointerType, mods(e), false)),
            POINTER_UP: (s, e) =>
                e.pointerId === s.context.pointerId
                    ? accept('idle', { ...s.context, pointerId: null }, ...endPress(s.context, mods(e), true), ...clearSoon(s.context))
                    : ignore(s, 'another pointer'),
            POINTER_CANCEL: (s, e) =>
                accept('idle', { ...s.context, pointerId: null, lastModality: null }, ...endPress(s.context, mods(e), false), ...clearSoon(s.context)),
        },
        'pointer-outside': {
            POINTER_ENTER: (s, e) => accept('pointer-inside', s.context, phase('change', s.context.pointerType, mods(e), true)),
            POINTER_UP: (s, e) =>
                e.pointerId === s.context.pointerId
                    ? accept('idle', { ...s.context, pointerId: null, lastModality: null }, phase('end', s.context.pointerType, mods(e)), {
                          type: 'untrack',
                      }, ...clearSoon(s.context))
                    : ignore(s, 'another pointer'),
            POINTER_CANCEL: (s, e) =>
                accept('idle', { ...s.context, pointerId: null, lastModality: null }, phase('end', s.context.pointerType, mods(e)), {
                    type: 'untrack',
                }, ...clearSoon(s.context)),
        },
        keyboard: {
            KEY_DOWN: (s, e) => (e.repeat || e.key === s.context.key ? ignore(s, 'repeat') : ignore(s, 'another key')),
            KEY_UP: (s, e) =>
                e.key === s.context.key ? accept('idle', { ...s.context, key: null }, ...endPress(s.context, mods(e), true)) : ignore(s, 'another key'),
            BLUR: (s) => accept('idle', { ...s.context, key: null, lastModality: null }, ...endPress(s.context, none, false)),
        },
        stopped: {
            UPDATE: (s) => ignore(s, 'stopped'),
            CLICK: (s) => ignore(s, 'stopped'),
            DESTROY: (s) => ignore(s, 'stopped'),
            POINTER_UP: (s) => ignore(s, 'stopped'),
        },
    },
});

/** Modifiers plus the pointer position relative to `target`. */
function pointerMods(target: Element, e: PointerEvent): Modifiers {
    const rect = target.getBoundingClientRect();
    return { ...mods(e), x: e.clientX - rect.left, y: e.clientY - rect.top };
}

/** Modifiers plus the key. */
function keyMods(e: KeyboardEvent): Modifiers {
    return { ...mods(e), key: e.key };
}

function pointerKind(type: string): PointerKind {
    return type === 'touch' || type === 'pen' ? type : 'mouse';
}

function inside(target: Element, event: PointerEvent): boolean {
    const rect = target.getBoundingClientRect();
    return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
}

/**
 * Attach press handling to `target`. Listeners are acquired through `scope`, so
 * destroying the owning attachment releases them. Activation remains the native
 * click; the click is cancelled (no form submission, no action) while blocked.
 */
export function attachPress(target: HTMLElement, scope: Scope, initial: PressOptions): PressHandle {
    const tracking = { scope: undefined as Scope | undefined };
    // The pending end of the click window. Cancelled on release, and the scope cancels it too.
    let cancelClear: () => void = () => undefined;
    // A tracked release is seen by the document listener first (capture phase).
    const handled = new WeakSet<globalThis.Event>();
    const owner = createOwner(
        pressMachine,
        { state: 'idle', context: { options: initial, pointerId: null, pointerType: 'mouse', key: null, lastModality: null, longPressed: false } },
        {
            owner: scope.owner,
            run(effect, self) {
                const { options } = self.snapshot.context;
                switch (effect.type) {
                    case 'phase':
                        options.onPhase?.(effect.detail);
                        return;
                    case 'activate':
                        options.onActivate?.(effect.detail);
                        return;
                    case 'suppress':
                        effect.event.preventDefault();
                        effect.event.stopImmediatePropagation();
                        return;
                    case 'longpress':
                        options.longPress?.onLongPress(effect.detail);
                        return;
                    case 'scheduleClear':
                        cancelClear();
                        cancelClear = scope.timeout(() => self.send({ type: 'CLEAR_LONG_PRESS' }), CLICK_WINDOW_MS);
                        return;
                    case 'track': {
                        tracking.scope?.destroy();
                        const child = scope.child('press');
                        tracking.scope = child;
                        const doc = target.ownerDocument;
                        if (effect.longPress && options.longPress) {
                            const pointerId = self.snapshot.context.pointerId ?? -1;
                            child.timeout(() => self.send({ type: 'LONG_PRESS', pointerId }), options.longPress.threshold ?? 500);
                            child.listen(target, 'contextmenu', (event) => {
                                if (self.snapshot.context.pointerType === 'touch') event.preventDefault();
                            });
                        }
                        child.listen(doc, 'pointermove', (event) => {
                            const e = event as PointerEvent;
                            if (e.pointerId !== self.snapshot.context.pointerId) return;
                            const over = inside(target, e);
                            const state = self.snapshot.state;
                            if (over && state === 'pointer-outside') self.send({ type: 'POINTER_ENTER', ...pointerMods(target, e) });
                            if (!over && state === 'pointer-inside') self.send({ type: 'POINTER_LEAVE', ...pointerMods(target, e) });
                        });
                        child.listen(
                            doc,
                            'pointerup',
                            (event) => {
                                const e = event as PointerEvent;
                                handled.add(e);
                                self.send({
                                    type: 'POINTER_UP',
                                    pointerId: e.pointerId,
                                    pointerType: pointerKind(e.pointerType),
                                    inside: inside(target, e),
                                    ...pointerMods(target, e),
                                });
                            },
                            true,
                        );
                        child.listen(doc, 'pointercancel', (event) => {
                            const e = event as PointerEvent;
                            if (e.pointerId === self.snapshot.context.pointerId) self.send({ type: 'POINTER_CANCEL', ...pointerMods(target, e) });
                        });
                        return;
                    }
                    case 'untrack':
                        tracking.scope?.destroy();
                        tracking.scope = undefined;
                        return;
                    case 'release':
                        tracking.scope?.destroy();
                        tracking.scope = undefined;
                        cancelClear();
                        cancelClear = () => undefined;
                        self.stop();
                        return;
                    default:
                        return;
                }
            },
        },
    );
    const local = scope.child('press-target');
    const accepted = (event: globalThis.Event): boolean => owner.snapshot.context.options.accepts?.(event) !== false;
    local.listen(target, 'pointerdown', (event) => {
        if (!accepted(event)) return;
        const e = event as PointerEvent;
        if (!e.isPrimary || e.button !== 0) return;
        owner.send({ type: 'POINTER_DOWN', pointerId: e.pointerId, pointerType: pointerKind(e.pointerType), ...pointerMods(target, e) });
    });
    local.listen(target, 'mousedown', (event) => {
        if (!accepted(event)) return;
        if (owner.snapshot.context.options.preventFocusOnPress) event.preventDefault();
    });
    local.listen(target, 'pointerup', (event) => {
        if (!accepted(event)) return;
        const e = event as PointerEvent;
        // Only the primary button of the primary pointer releases a press.
        if (e.button !== 0 || !e.isPrimary) return;
        // A release that began elsewhere: the document listener is not tracking.
        if (!handled.has(e) && owner.snapshot.state === 'idle')
            owner.send({ type: 'POINTER_UP', pointerId: e.pointerId, pointerType: pointerKind(e.pointerType), inside: true, ...pointerMods(target, e) });
    });
    local.listen(target, 'keydown', (event) => {
        if (!accepted(event)) return;
        const e = event as KeyboardEvent;
        if (e.isComposing) return;
        if (e.repeat && e.key === 'Enter') e.preventDefault();
        owner.send({ type: 'KEY_DOWN', repeat: e.repeat, ...keyMods(e), key: e.key });
    });
    local.listen(target, 'keyup', (event) => {
        if (!accepted(event)) return;
        const e = event as KeyboardEvent;
        owner.send({ type: 'KEY_UP', ...keyMods(e), key: e.key });
    });
    local.listen(target, 'blur', () => {
        owner.send({ type: 'BLUR' });
    });
    local.listen(target, 'click', (event) => {
        if (!accepted(event)) return;
        owner.send({ type: 'CLICK', event: event as MouseEvent });
    });
    const handle: PressHandle = {
        update(options) {
            if (owner.alive) owner.send({ type: 'UPDATE', options });
        },
        get pressed() {
            return owner.snapshot.state === 'pointer-inside' || owner.snapshot.state === 'keyboard';
        },
        destroy() {
            if (!owner.alive) return;
            owner.send({ type: 'DESTROY' });
            local.destroy();
        },
    };
    // Ending the owning scope ends the press, even if the caller never destroys it.
    scope.defer(() => handle.destroy());
    return handle;
}
