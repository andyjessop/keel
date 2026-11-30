/**
 * Tooltip controller: delayed hover and immediate focus intent, departure
 * grace, Escape ownership, controlled open intent and warm-up, composed on the
 * popover (`attachPopover`) for visibility, placement and the arrow. All
 * added behaviour is in two flat machines (`machine.ts`); this file executes
 * their effects and reports what it observes as events. See
 * docs/implementation/contracts/tooltip.md.
 */
import { generateId, lifetime, optionalPart, part } from '../../internal/controller';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { observeModality } from '../../internal/modality';
import { isOpen } from '../../internal/overlay';
import { projectTokens } from '../../internal/state';
import type { Scope } from '../../internal/scope';
import { joinWarmup, type WarmupHandle } from '../../internal/warmup';
import { attachPopover, type PopoverHandle, type PopoverOptions } from '../popover';
import {
    hoverGateMachine,
    initialContext,
    interactionMachine,
    type QEvent,
    type QState,
    type TContext,
    type TEffect,
    type TEvent,
    type TState,
} from './machine';
import { type TooltipHandle, type TooltipOptions, validateOptions } from './options';

export {
    DEFAULT_CLOSE_DELAY,
    DEFAULT_DELAY,
    PLACEMENTS,
    TRIGGER_MODES,
    type Placement,
    type TooltipHandle,
    type TooltipOpenReason,
    type TooltipOpenRequest,
    type TooltipOptions,
    type TooltipTriggerMode,
} from './options';

const FOCUSABLE =
    'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** True when `popup` has content that a keyboard user could focus (static, layout-free). */
export function hasFocusableContent(popup: HTMLElement): boolean {
    return Array.from(popup.querySelectorAll<HTMLElement>(FOCUSABLE)).some((el) => !(el instanceof HTMLInputElement && el.type === 'hidden'));
}

let generations = 0;

export function attachTooltip(root: HTMLElement, initial: TooltipOptions = {}): TooltipHandle {
    const invalid = validateOptions(initial);
    if (invalid) throw new TypeError(`attachTooltip: ${invalid}`);
    const life = lifetime(root, 'tooltip');
    let trigger: HTMLElement;
    let popup: HTMLElement;
    let popover: PopoverHandle | undefined;
    try {
        trigger = part(root, 'trigger');
        popup = part(root, 'popup');
        const arrow = optionalPart(root, 'arrow');
        if (arrow && !popup.contains(arrow)) throw new Error('The arrow part must be inside the popup part');
        if (hasFocusableContent(popup)) throw new Error('Tooltip content must be non-interactive text');
        if (!popup.id) life.attr(popup, 'id', generateId(root.ownerDocument, 'tooltip'));
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const doc = root.ownerDocument;
    const modality = observeModality(life, doc);
    const generation = ++generations;
    let skip = false;
    let warm: WarmupHandle | undefined;
    let cancelTimer: () => void = () => undefined;
    let escapeScope: Scope | undefined;

    let raw: TooltipOptions = initial;
    const options = (): TooltipOptions => raw;
    const context = (): TContext => owner.snapshot.context;

    // ------------------------------------------------------- describedby token
    let contributed = false;
    let written: string | null = null;
    let original: string | null = null;
    let tokenId: string | null = null;
    const tokensOf = (value: string | null): string[] => (value ?? '').split(/\s+/).filter(Boolean);
    function mergeDescribedBy(): void {
        const current = trigger.getAttribute('aria-describedby');
        const id = popup.id;
        const tokens = tokensOf(current);
        if (!contributed && tokenId === null) original = current;
        if (tokenId !== null && tokenId !== id && contributed) {
            const without = tokens.filter((t) => t !== tokenId);
            if (without.length !== tokens.length) tokens.splice(0, tokens.length, ...without);
            contributed = false;
        }
        tokenId = id;
        if (!tokens.includes(id)) {
            tokens.push(id);
            contributed = true;
            written = tokens.join(' ');
            trigger.setAttribute('aria-describedby', written);
        } else if (current === written) {
            // unchanged
        } else if (!contributed) {
            written = null;
        }
    }
    function restoreDescribedBy(): void {
        if (!contributed || tokenId === null) return;
        const current = trigger.getAttribute('aria-describedby');
        if (current === written) {
            if (original === null) trigger.removeAttribute('aria-describedby');
            else trigger.setAttribute('aria-describedby', original);
        } else {
            const rest = tokensOf(current).filter((t) => t !== tokenId);
            if (rest.length) trigger.setAttribute('aria-describedby', rest.join(' '));
            else if (original === null) trigger.removeAttribute('aria-describedby');
            else trigger.setAttribute('aria-describedby', '');
        }
        contributed = false;
    }

    // ------------------------------------------------------------- popover
    function popoverOptions(): PopoverOptions {
        const o = options();
        return {
            triggerAction: 'none',
            triggerAttributes: false,
            triggerType: 'tooltip',
            nonModal: true,
            keyboardDismissDisabled: false,
            closeOnFocusOut: false,
            restoreFocus: false,
            initialFocus: 'none',
            placement: o.placement,
            side: o.side,
            align: o.align,
            offset: o.offset,
            crossOffset: o.crossOffset,
            containerPadding: o.containerPadding,
            shouldFlip: o.shouldFlip,
            arrowBoundaryOffset: o.arrowBoundaryOffset,
            anchor: o.anchor,
            skipAnimation: skip,
            onOpenRequest: (request) => {
                if (request.reason === 'scroll') owner.send({ type: 'SCROLL', event: request.originalEvent });
                return false;
            },
            onOpenChange: (open) => {
                options().onOpenChange?.(open);
            },
        };
    }
    function setSkip(value: boolean): void {
        if (skip === value || !popover) return;
        skip = value;
        popover.update(popoverOptions());
    }
    try {
        popover = attachPopover(root, popoverOptions());
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    life.attr(popup, 'role', 'tooltip');
    mergeDescribedBy();
    life.attr(root, 'data-ui-root', 'tooltip');

    // ------------------------------------------------------------ effects
    function sample(): void {
        owner.send({ type: 'OBSERVED', open: isOpen(popup), source: 'sample' });
    }
    function execute(effect: TEffect, self: MachineOwner<TState, TContext, TEvent>): void {
        switch (effect.type) {
            case 'request': {
                const detail = effect.event
                    ? { value: effect.value, reason: effect.reason, originalEvent: effect.event }
                    : { value: effect.value, reason: effect.reason };
                const allowed = options().onOpenRequest?.(detail) !== false;
                if (!allowed) self.send({ type: 'REFUSED', value: effect.value, request: effect.id });
                else if (!context().controlled) self.send({ type: 'COMMIT', value: effect.value, request: effect.id });
                return;
            }
            case 'nativeShow':
                setSkip(effect.instant);
                popover?.show();
                sample();
                return;
            case 'nativeHide':
                setSkip(effect.instant);
                popover?.hide();
                sample();
                return;
            case 'armOpen':
            case 'armClose': {
                cancelTimer();
                const type = effect.type === 'armOpen' ? 'OPEN_TIMER' : 'CLOSE_TIMER';
                const epoch = effect.epoch;
                cancelTimer = life.timeout(() => {
                    self.send({ type, epoch, generation });
                }, effect.ms);
                return;
            }
            case 'cancelTimer':
                cancelTimer();
                cancelTimer = () => undefined;
                return;
            case 'startEscape': {
                escapeScope?.destroy();
                const scope = life.child('escape');
                escapeScope = scope;
                scope.listen(
                    doc,
                    'keydown',
                    (event) => {
                        const key = event as KeyboardEvent;
                        if (key.key !== 'Escape' || key.isComposing) return;
                        key.preventDefault();
                        key.stopPropagation();
                        self.send({ type: 'ESCAPE', event: key });
                    },
                    true,
                );
                return;
            }
            case 'stopEscape':
                escapeScope?.destroy();
                escapeScope = undefined;
                return;
            case 'engage':
                warm?.engage();
                return;
            case 'shown':
                warm?.shown();
                return;
            case 'hidden':
                warm?.hidden(effect.ms);
                return;
            case 'sync': {
                const c = context();
                raw = c.raw;
                projectTokens(life, root, [c.options.disabled && 'disabled']);
                const wants = !c.controlled && c.options.warmup;
                if (wants && !warm) {
                    warm = joinWarmup(life, doc, {
                        yield: () => {
                            owner.send({ type: 'YIELD' });
                        },
                    });
                } else if (!wants && warm) {
                    warm.leave();
                    warm = undefined;
                }
                popover?.update(popoverOptions());
                return;
            }
            case 'release':
                cancelTimer();
                escapeScope?.destroy();
                escapeScope = undefined;
                warm?.leave();
                warm = undefined;
                gate.send({ type: 'DESTROY' });
                gate.stop();
                popover?.destroy();
                restoreDescribedBy();
                self.stop();
                life.destroy();
                return;
        }
    }

    const owner: MachineOwner<TState, TContext, TEvent> = createOwner(
        interactionMachine,
        { state: 'closed', context: initialContext(initial, generation) },
        { owner: 'tooltip', run: execute },
    );
    const gate: MachineOwner<QState, null, QEvent> = createOwner(
        hoverGateMachine,
        { state: 'idle', context: null },
        {
            owner: 'tooltip',
            run(effect) {
                if (effect.type === 'enter')
                    owner.send({ type: 'HOVER_ENTER', part: 'trigger', warm: warm?.warm ?? false, event: effect.event });
                else owner.send({ type: 'HOVER_LEAVE', part: 'trigger', event: effect.event });
            },
        },
    );

    // ----------------------------------------------------------- listeners
    const pointerType = (event: Event): string => (event as PointerEvent).pointerType ?? '';
    life.listen(trigger, 'pointerenter', (event) => {
        gate.send({ type: 'ENTER', pointerType: pointerType(event), keyboard: modality() === 'keyboard', event });
    });
    life.listen(trigger, 'pointermove', (event) => {
        gate.send({ type: 'MOVE', pointerType: pointerType(event), event });
    });
    life.listen(trigger, 'pointerleave', (event) => {
        gate.send({ type: 'LEAVE', event });
    });
    life.listen(trigger, 'focus', (event) => {
        if (modality() !== 'pointer') owner.send({ type: 'FOCUS_ENTER', warm: warm?.warm ?? false, event });
    });
    life.listen(trigger, 'blur', (event) => {
        owner.send({ type: 'FOCUS_LEAVE', event });
    });
    life.listen(trigger, 'pointerdown', (event) => {
        owner.send({ type: 'PRESS', event });
    });
    life.listen(trigger, 'keydown', (event) => {
        owner.send({ type: 'PRESS', event });
    });
    const hoverPopup = (type: 'HOVER_ENTER' | 'HOVER_LEAVE') => (event: Event) => {
        const kind = pointerType(event);
        if (kind !== 'mouse' && kind !== 'pen') return;
        if (type === 'HOVER_ENTER') owner.send({ type, part: 'popup', warm: false, event });
        else owner.send({ type, part: 'popup', event });
    };
    life.listen(popup, 'pointerenter', hoverPopup('HOVER_ENTER'));
    life.listen(popup, 'pointerleave', hoverPopup('HOVER_LEAVE'));
    life.listen(popup, 'toggle', () => {
        owner.send({ type: 'OBSERVED', open: isOpen(popup), source: 'toggle' });
    });

    owner.send({ type: 'UPDATE', options: initial });
    if (!context().controlled && initial.defaultOpen && !context().options.disabled) owner.send({ type: 'SHOW' });

    return {
        show() {
            owner.send({ type: 'SHOW' });
        },
        hide() {
            owner.send({ type: 'HIDE' });
        },
        refresh() {
            if (!owner.alive) return;
            if (hasFocusableContent(popup)) throw new Error('Tooltip content must be non-interactive text');
            life.attr(popup, 'role', 'tooltip');
            mergeDescribedBy();
            popover?.refresh();
        },
        update(next) {
            if (!owner.alive) return;
            const result = owner.send({ type: 'UPDATE', options: next });
            if (result.kind === 'rejected') throw new TypeError(`update: ${result.reason}`);
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
