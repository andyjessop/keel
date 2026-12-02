/**
 * Popover controller: a native `popover` popup anchored to a trigger.
 *
 * The browser owns actual visibility. This module owns requested opening,
 * dismissal policy, focus policy and the lifetime of positioning. All added
 * behaviour is in two flat machines (`machine.ts`); this file executes their
 * effects and reports what it observes as events. See
 * docs/implementation/contracts/popover.md.
 */
import { enabled, lifetime, optionalPart, part, requireId } from '../../internal/controller';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { observeModality } from '../../internal/modality';
import { directionOf } from '../../internal/navigation';
import {
    attachPosition,
    hideOutside,
    isOpen,
    isTopmostModal,
    type Placed,
    type Positioning,
    preventScroll,
    registerModal,
    restoreFocus,
    tabbables,
} from '../../internal/overlay';
import { waitForAnimations, type PresenceWait } from '../../internal/presence';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    initialContext,
    presenceMachine,
    type PContext,
    type PEvent,
    type PState,
    type VContext,
    type VEffect,
    type VEvent,
    type VState,
    visibilityMachine,
} from './machine';
import {
    isManaged,
    isModal,
    type PopoverHandle,
    type PopoverOpenRequest,
    type PopoverOptions,
    popoverMode,
    sideAndAlign,
    validateOptions,
} from './options';

export {
    PLACEMENTS,
    POPUP_TYPES,
    INITIAL_FOCUS,
    TRIGGER_ACTIONS,
    TRIGGER_TYPES,
    resolvePlacement,
    type InitialFocus,
    type OpenReason,
    type Placement,
    type PopoverHandle,
    type PopoverOpenRequest,
    type PopoverOptions,
    type PopupType,
    type RestoreFocus,
    type RestoreFocusDetails,
    type TriggerAction,
    type TriggerType,
} from './options';

const ARROW_PROPERTIES = ['position', 'top', 'right', 'bottom', 'left'] as const;
const POPUP_CUSTOM_PROPERTIES = ['--ui-trigger-width', '--ui-trigger-anchor-point'] as const;
/** How long after a resize a scroll is treated as part of that resize rather than a user scroll. */
const RESIZE_QUIET_MS = 500;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);
/** A pixel length with at most two decimals, which every engine serialises back unchanged (the restore rule compares strings). */
const px = (value: number): string => `${Math.round(value * 100) / 100}px`;

function isButtonLike(el: HTMLElement): boolean {
    return (
        el instanceof HTMLButtonElement ||
        (el instanceof HTMLInputElement && ['button', 'submit', 'reset', 'image'].includes(el.type))
    );
}

export function attachPopover(root: HTMLElement, initial: PopoverOptions = {}): PopoverHandle {
    const invalid = validateOptions(initial);
    if (invalid) throw new TypeError(`attachPopover: ${invalid}`);
    const life = lifetime(root, 'popover');
    let trigger: HTMLElement;
    let popup: HTMLElement;
    let arrow: HTMLElement | null;
    try {
        // An explicit trigger element (fixed per attachment) replaces the part lookup, so a composite
        // without a trigger button (a combobox anchored to its input) can still own a popover (D-060).
        trigger = initial.triggerElement ?? part(root, 'trigger');
        popup = part(root, 'popup');
        requireId(popup);
        arrow = optionalPart(root, 'arrow');
        if (arrow && !popup.contains(arrow)) throw new Error('The arrow part must be inside the popup part');
        if (initial.triggerAction !== 'none' && !isButtonLike(trigger))
            throw new Error('The popover trigger must be a native button when triggerAction is "toggle"');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const doc = root.ownerDocument;
    const win = doc.defaultView as Window;
    const modality = observeModality(life, doc);
    const presenceScope = life.child('presence');

    // Resources owned by effects. Written only by effects, never by transitions.
    let position: Positioning | undefined;
    let dismissal: Scope | undefined;
    let wait: PresenceWait | undefined;
    let focusedAtOpen: HTMLElement | null = null;
    let focusInside = false;

    const options = (): PopoverOptions => owner.snapshot.context.options;
    const anchorOf = (): HTMLElement => options().anchor ?? trigger;

    // ------------------------------------------------------------ projection
    function project(next: { state: VState; context: VContext }): void {
        if (next.state === 'destroyed') return;
        const o = next.context.options;
        const open = next.state === 'open' || next.state === 'closing';
        projectTokens(life, root, [o.disabled && 'disabled', open && 'open']);
        if (o.triggerAttributes === false) {
            // The trigger belongs to its owner (decision D-050): restore anything previously written.
            life.restoreAttrs(trigger, ['aria-expanded', 'aria-controls', 'aria-haspopup', 'disabled', 'popovertarget']);
        } else {
            life.attr(trigger, 'aria-expanded', String(open));
            if (popup.id) life.attr(trigger, 'aria-controls', popup.id);
            life.attr(trigger, 'disabled', o.disabled ? '' : null);
            if (o.triggerAction === 'none') life.restoreAttrs(trigger, ['popovertarget']);
            else if (popup.id) life.attr(trigger, 'popovertarget', popup.id);
            const haspopup = o.popupType === 'menu' ? 'true' : o.popupType === 'listbox' ? 'listbox' : null;
            if (haspopup) life.attr(trigger, 'aria-haspopup', haspopup);
            else life.restoreAttrs(trigger, ['aria-haspopup']);
        }
        life.attr(popup, 'popover', popoverMode(o));
        projectExtension(life, popup, 'data-ui-trigger', o.triggerType ?? 'popover');
        if (o.initialFocus === 'popup') {
            if (!popup.hasAttribute('tabindex')) life.attr(popup, 'tabindex', '-1');
        } else life.restoreAttrs(popup, ['tabindex']);
        if (arrow) {
            life.attr(arrow, 'aria-hidden', 'true');
            life.attr(arrow, 'role', 'presentation');
        }
    }

    // ------------------------------------------------------------- geometry
    function startGeometry(self: MachineOwner<VState, VContext, VEvent>, epoch: number): void {
        if (position) return;
        const o = options();
        const anchor = anchorOf();
        const { side, align } = sideAndAlign(o, directionOf(anchor));
        position = attachPosition(
            life,
            anchor,
            popup,
            {
                side,
                align,
                offset: o.offset,
                crossOffset: o.crossOffset,
                padding: o.containerPadding,
                flip: o.shouldFlip,
                maxHeight: o.maxHeight,
                boundary: o.boundaryElement,
                targetRect: o.getTargetRect,
                autoUpdate: o.shouldUpdatePosition,
                onPlaced: (placed) => {
                    self.send({ type: 'PLACED', epoch, placed });
                },
            },
            () => {
                self.send({ type: 'ANCHOR_LOST', epoch });
            },
        );
    }

    function stopGeometry(): void {
        position?.stop();
        position = undefined;
        life.restoreStyles(popup, POPUP_CUSTOM_PROPERTIES);
        if (arrow) {
            life.restoreStyles(arrow, ARROW_PROPERTIES);
            life.restoreAttrs(arrow, ['data-ui-placement']);
        }
    }

    function applyPlacement(placed: Placed): void {
        const { side, anchor: a, popup: p } = placed;
        const vertical = side === 'top' || side === 'bottom';
        const origin = vertical ? p.left + popup.clientLeft : p.top + popup.clientTop;
        const size = vertical ? popup.clientWidth : popup.clientHeight;
        const start = vertical ? a.left : a.top;
        const extent = vertical ? a.width : a.height;
        const preferred = start + extent / 2 - origin;
        let anchorPoint = clamp(preferred, 0, size);
        life.style(popup, '--ui-trigger-width', px(a.width));
        if (arrow) {
            const w = arrow.getBoundingClientRect().width;
            const boundary = options().arrowBoundaryOffset ?? 0;
            const overAnchor = clamp(preferred, start - origin + w / 2, start + extent - origin - w / 2);
            const centre = clamp(overAnchor, w / 2 + boundary, size - w / 2 - boundary);
            anchorPoint = centre;
            const cross = vertical ? 'left' : 'top';
            life.style(arrow, 'position', 'absolute');
            for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
                if (edge === side) life.style(arrow, edge, '100%');
                else if (edge === cross) life.style(arrow, edge, px(centre - w / 2));
                else life.style(arrow, edge, null);
            }
            projectExtension(life, arrow, 'data-ui-placement', side);
        }
        const far = side === 'top' || side === 'left' ? (vertical ? p.height : p.width) : 0;
        const x = vertical ? anchorPoint : far;
        const y = vertical ? far : anchorPoint;
        life.style(popup, '--ui-trigger-anchor-point', `${px(x)} ${px(y)}`);
    }

    // ------------------------------------------------------------ dismissal
    function startDismissal(self: MachineOwner<VState, VContext, VEvent>, generation: number): void {
        stopDismissal();
        const scope = life.child('dismissal');
        dismissal = scope;
        const o = options();
        const managed = isManaged(o);
        const modal = isModal(o);
        const innerOverlayOpen = (): boolean => !!popup.querySelector(':popover-open, dialog[open]');
        const outside = (event: Event): Element | null => {
            const target = event.composedPath()[0] ?? event.target;
            if (!(target instanceof Element)) return null;
            if (popup.contains(target) || trigger.contains(target)) return null;
            return target;
        };
        const allowed = (target: Element): boolean => {
            const filter = options().shouldCloseOnInteractOutside;
            return filter?.(target) !== false;
        };

        if (managed || o.keyboardDismissDisabled || modal) {
            scope.listen(doc, 'keydown', (event) => {
                const key = event as KeyboardEvent;
                if (key.defaultPrevented || key.isComposing || innerOverlayOpen()) return;
                // A modal popover yields Escape and Tab to a modal surface opened above it.
                if (modal && !isTopmostModal(popup)) return;
                if (key.key === 'Escape' && (managed || options().keyboardDismissDisabled)) {
                    self.send({ type: 'ESCAPE', generation, event: key });
                } else if (key.key === 'Tab' && modal) {
                    containTab(key);
                }
            });
        }
        if (managed && o.nonModal !== true) {
            let started: Element | null = null;
            scope.listen(doc, 'pointerdown', (event) => {
                started = outside(event);
            }, true);
            scope.listen(doc, 'pointerup', (event) => {
                const was = started;
                started = null;
                const target = outside(event);
                if (!was || !target || !allowed(target) || (modal && !isTopmostModal(popup))) return;
                self.send({ type: 'OUTSIDE', generation, event });
            }, true);
        }
        if (o.closeOnFocusOut !== false) {
            scope.listen(popup, 'focusout', (event) => {
                const related = (event as FocusEvent).relatedTarget;
                if (!(related instanceof Element) || popup.contains(related) || !isOpen(popup)) return;
                if (trigger.contains(related) && modality() === 'pointer') return;
                if (!allowed(related)) return;
                self.send({ type: 'FOCUS_OUT', generation, event });
            });
        }
        if (modal) {
            const keep = [popup, trigger, ...(anchorOf() === trigger ? [] : [anchorOf()])];
            registerModal(scope, popup);
            hideOutside(scope, keep);
            preventScroll(scope, doc);
        } else {
            let resizing = false;
            let cancelQuiet: () => void = () => undefined;
            const quiet = (): void => {
                resizing = true;
                cancelQuiet();
                cancelQuiet = scope.timeout(() => {
                    resizing = false;
                }, RESIZE_QUIET_MS);
            };
            scope.listen(win, 'resize', quiet);
            if (win.visualViewport) scope.listen(win.visualViewport, 'resize', quiet);
            scope.listen(win, 'scroll', (event) => {
                const target = event.target;
                if (resizing || (target instanceof Node && popup.contains(target))) return;
                const anchor = anchorOf();
                if (target === doc || (target instanceof Node && target.contains(anchor)))
                    self.send({ type: 'SCROLL', generation, event });
            }, true);
        }
    }

    function stopDismissal(): void {
        dismissal?.destroy();
        dismissal = undefined;
    }

    /** Wrap Tab and Shift+Tab inside the popup (source FocusScope containment). */
    function containTab(event: KeyboardEvent): void {
        const stops = tabbables(popup);
        const first = stops[0];
        const last = stops[stops.length - 1];
        if (!first || !last) {
            event.preventDefault();
            return;
        }
        const active = doc.activeElement;
        const within = !!active && popup.contains(active);
        if (event.shiftKey && (!within || active === first)) {
            event.preventDefault();
            last.focus({ preventScroll: true });
        } else if (!event.shiftKey && (!within || active === last)) {
            event.preventDefault();
            first.focus({ preventScroll: true });
        }
    }

    // ----------------------------------------------------------------- focus
    function focusRestoreTarget(): HTMLElement | null {
        const o = options();
        const defaultTarget =
            focusedAtOpen?.isConnected && focusedAtOpen !== doc.body ? focusedAtOpen : trigger;
        const setting = o.restoreFocus ?? true;
        if (typeof setting === 'function') {
            const result = setting({ modality: modality(), defaultTarget });
            if (result === true) return defaultTarget;
            return result instanceof HTMLElement ? result : null;
        }
        if (setting === true) return defaultTarget;
        return setting === false ? null : setting;
    }

    function focusRestore(skip: boolean): void {
        // Focus moving out of the popup is already on its way to a destination; do not fight it.
        const target = skip ? null : focusRestoreTarget();
        const active = doc.activeElement;
        if (skip) focusInside = false;
        else if (target) restoreFocus(target, popup, focusInside ? focusedAtOpen : null);
        else if (focusInside && active instanceof HTMLElement && active === focusedAtOpen && active !== doc.body) active.blur();
        focusInside = false;
        focusedAtOpen = null;
    }

    function focusEnter(): void {
        const setting = options().initialFocus ?? 'none';
        if (setting === 'none' || popup.contains(doc.activeElement)) return;
        if (setting === 'popup') popup.focus({ preventScroll: true });
        else tabbables(popup)[0]?.focus({ preventScroll: true });
    }

    // --------------------------------------------------------------- effects
    function execute(effect: VEffect, self: MachineOwner<VState, VContext, VEvent>): void {
        switch (effect.type) {
            case 'request': {
                const detail: PopoverOpenRequest = effect.event
                    ? { value: effect.value, reason: effect.reason, originalEvent: effect.event }
                    : { value: effect.value, reason: effect.reason };
                const allowed = options().onOpenRequest?.(detail) !== false;
                if (effect.native) {
                    if (!allowed) effect.event?.preventDefault();
                    return;
                }
                if (!self.snapshot.context.controlled && allowed)
                    self.send({ type: 'COMMIT', value: effect.value, reason: effect.reason });
                return;
            }
            case 'nativeShow':
                focusedAtOpen = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
                try {
                    popup.showPopover();
                } catch {
                    // Not showable (disconnected, or already open); the sample below reports the truth.
                }
                self.send({ type: 'OBSERVED', open: isOpen(popup), source: 'sample' });
                return;
            case 'nativeHide':
                try {
                    popup.hidePopover();
                } catch {
                    // Not hidable; the sample below reports the truth.
                }
                self.send({ type: 'OBSERVED', open: isOpen(popup), source: 'sample' });
                return;
            case 'startDismissal':
                startDismissal(self, effect.generation);
                return;
            case 'restartDismissal':
                startDismissal(self, self.snapshot.context.generation);
                return;
            case 'stopDismissal':
                stopDismissal();
                return;
            case 'startGeometry':
                startGeometry(self, effect.epoch);
                return;
            case 'restartGeometry':
                stopGeometry();
                startGeometry(self, effect.epoch);
                return;
            case 'stopGeometry':
                stopGeometry();
                return;
            case 'applyPlacement':
                applyPlacement(effect.placed);
                return;
            case 'snapshotFocus':
                focusInside = popup.contains(doc.activeElement);
                return;
            case 'focusEnter':
                focusEnter();
                return;
            case 'focusRestore':
                focusRestore(effect.skip);
                return;
            case 'presence':
                presence.send({ type: effect.phase });
                return;
            case 'notify':
                options().onOpenChange?.(effect.open);
                return;
            case 'veto':
            case 'consume':
                effect.event.preventDefault();
                return;
            case 'ready':
                self.send({ type: 'READY', generation: effect.generation });
                return;
            case 'sample': {
                const actual = isOpen(popup);
                if (actual !== (self.snapshot.state === 'open')) self.send({ type: 'OBSERVED', open: actual, source: 'refresh' });
                else if (actual) position?.update();
                return;
            }
            case 'release':
                stopDismissal();
                stopGeometry();
                presence.send({ type: 'DESTROY' });
                presence.stop();
                self.stop();
                life.destroy();
                return;
        }
    }

    const presence: MachineOwner<PState, PContext, PEvent> = createOwner(
        presenceMachine,
        { state: 'idle', context: { op: 0 } },
        {
            owner: 'popover',
            run(effect, self) {
                switch (effect.type) {
                    case 'project':
                        if (effect.phase) projectExtension(life, popup, 'data-ui-transition', effect.phase);
                        else life.restoreAttrs(popup, ['data-ui-transition']);
                        return;
                    case 'wait': {
                        const op = effect.op;
                        wait = waitForAnimations(presenceScope, popup, () => {
                            self.send({ type: 'DONE', op });
                        });
                        return;
                    }
                    case 'cancel':
                        wait?.cancel();
                        wait = undefined;
                        return;
                }
            },
        },
    );

    const owner: MachineOwner<VState, VContext, VEvent> = createOwner(
        visibilityMachine,
        { state: 'closed', context: initialContext(initial) },
        {
            owner: 'popover',
            commit: project,
            run: execute,
        },
    );

    // ------------------------------------------------------------ listeners
    life.cleanup.push(() => {
        // Listeners are already released here, so hiding raises no notification.
        if (isOpen(popup)) popup.hidePopover();
    });
    life.listen(popup, 'beforetoggle', (event) => {
        const toggle = event as ToggleEvent;
        if (toggle.newState === 'open') {
            if (owner.snapshot.state === 'closed') focusedAtOpen = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
            owner.send({ type: 'NATIVE_BEFORE_OPEN', event: toggle });
        } else {
            owner.send({ type: 'NATIVE_BEFORE_CLOSE', event: toggle });
        }
    });
    life.listen(popup, 'toggle', () => {
        owner.send({ type: 'OBSERVED', open: isOpen(popup), source: 'toggle' });
    });
    life.listen(
        trigger,
        'click',
        (event) => {
            if (options().triggerAction === 'none' || !enabled(trigger)) return;
            // The platform's own popovertarget activation must not also run (no double toggle).
            event.preventDefault();
            const requested = trigger.getAttribute('popovertargetaction');
            const action = requested === 'show' || requested === 'hide' ? requested : 'toggle';
            owner.send({ type: 'PRESS', action, event });
        },
        true,
    );

    owner.send({ type: 'UPDATE', options: initial });
    if (!owner.snapshot.context.controlled && initial.defaultOpen) owner.send({ type: 'SHOW', reason: 'default-open' });

    return {
        show() {
            owner.send({ type: 'SHOW', reason: 'command' });
        },
        hide() {
            owner.send({ type: 'HIDE', reason: 'command' });
        },
        refresh() {
            owner.send({ type: 'REFRESH' });
        },
        update(next) {
            if (!owner.alive) return;
            if ((next.triggerElement ?? null) !== (initial.triggerElement ?? null)) throw new TypeError('popover triggerElement is fixed per attachment');
            if (next.triggerAction !== 'none' && !isButtonLike(trigger))
                throw new TypeError('The popover trigger must be a native button when triggerAction is "toggle"');
            const result = owner.send({ type: 'UPDATE', options: next });
            if (result.kind === 'rejected') throw new TypeError(`update: ${result.reason}`);
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
