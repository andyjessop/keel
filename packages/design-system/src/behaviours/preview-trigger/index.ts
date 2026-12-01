/**
 * Preview trigger controller: a trigger (a link, say) that shows a non-modal
 * popup with interactive content on hover, keyboard-visible focus or long press.
 * Visibility, placement, dismissal and the arrow belong to the popover behaviour,
 * composed through `attachPopover` with `triggerAction: 'none'` and
 * `triggerAttributes: false`, so the trigger's link activation stays native.
 * This file owns the trigger relationship (its ARIA), the safe area, the long
 * press, the warm-up and the Tab and Escape rules. All decisions are in
 * `machine.ts`; this file executes its effects and reports what it observes.
 *
 * Source: React Aria PreviewTrigger.tsx and tooltip/usePreviewTrigger.ts at aadf9e27.
 */
import { generateId, lifetime, optionalPart, part, setText } from '../../internal/controller';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { localeOf } from '../../internal/locale';
import { observeModality } from '../../internal/modality';
import { isOpen, tabbables } from '../../internal/overlay';
import { attachPress, type PressHandle } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { joinWarmup, type WarmupHandle } from '../../internal/warmup';
import { attachPopover, type PopoverHandle, type PopoverOptions } from '../popover';
import { initialContext, interactionMachine, type PContext, type PEffect, type PEvent, type PState } from './machine';
import { type PreviewTriggerHandle, type PreviewTriggerOptions, validateOptions } from './options';
import { isInSafeArea, type SafeAreaBox } from './safe-area';
import { previewStringsFor } from './strings';

export {
    DEFAULT_CLOSE_DELAY,
    DEFAULT_DELAY,
    PLACEMENTS,
    type Placement,
    type PreviewOpenReason,
    type PreviewOpenRequest,
    type PreviewTriggerHandle,
    type PreviewTriggerOptions,
} from './options';

let generations = 0;

const box = (element: Element): SafeAreaBox => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
};
const pointerKind = (event: Event): string => (event as PointerEvent).pointerType ?? '';

export function attachPreviewTrigger(root: HTMLElement, initial: PreviewTriggerOptions = {}): PreviewTriggerHandle {
    const invalid = validateOptions(initial);
    if (invalid) throw new TypeError(`attachPreviewTrigger: ${invalid}`);
    const life = lifetime(root, 'preview-trigger');
    let trigger: HTMLElement;
    let popup: HTMLElement;
    let arrow: HTMLElement | null;
    try {
        trigger = part(root, 'trigger');
        popup = part(root, 'popup');
        arrow = optionalPart(root, 'arrow');
        if (arrow && !popup.contains(arrow)) throw new Error('The arrow part must be inside the popup part');
        // The popover and the trigger relationship need a stable popup ID (generated when the host gave none).
        if (!popup.id) life.attr(popup, 'id', generateId(root.ownerDocument, 'preview-trigger'));
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const doc = root.ownerDocument;
    const win = doc.defaultView as Window;
    const modality = observeModality(life, doc, () => syncDescribedBy());
    const generation = ++generations;
    let raw: PreviewTriggerOptions = initial;
    let skip = false;
    let warm: WarmupHandle | undefined;
    let cancelTimer: () => void = () => undefined;
    let watch: Scope | undefined;
    let lastInside: boolean | null = null;
    let popover: PopoverHandle | undefined;
    let press: PressHandle | undefined;
    let description: HTMLElement | null = null;

    const warmth = (): boolean => warm?.warm ?? false;
    const context = (): PContext => owner.snapshot.context;
    const visible = (): boolean => isOpen(popup);

    // The hidden description a touch user hears on the trigger (source useLongPress accessibilityDescription).
    // Source: useDescription appends it to document.body. Keel keeps it inside the root, so the controller
    // writes nothing outside its own attachment (a recorded difference).
    if ('ontouchstart' in win) {
        const node = doc.createElement('span');
        node.id = generateId(doc, 'preview-trigger');
        node.hidden = true;
        setText(node, previewStringsFor(localeOf(root)).longPressMessage);
        root.append(node);
        life.cleanup.push(() => node.remove());
        description = node;
    }
    // Source: a dialog role and a focusable popup (PreviewTrigger is a dialog in Popover.tsx lines 297 to 306 and 368 to 369).
    if (!popup.hasAttribute('role') && !popup.querySelector('[role=dialog]')) life.attr(popup, 'role', 'dialog');
    if (!popup.hasAttribute('tabindex')) life.attr(popup, 'tabindex', '-1');
    projectExtension(life, popup, 'data-ui-trigger', 'preview');
    life.attr(trigger, 'aria-haspopup', 'dialog');

    // ------------------------------------------------------------ projection
    /** Projects actual visibility and the owned state: tokens on the root, ARIA on the trigger. */
    function project(): void {
        if (!owner.alive) return;
        const isVisible = visible();
        projectTokens(life, root, [context().options.disabled && 'disabled', isVisible && 'open']);
        life.attr(trigger, 'aria-expanded', String(isVisible));
        if (isVisible) life.attr(trigger, 'aria-controls', popup.id);
        else life.restoreAttrs(trigger, ['aria-controls']);
        syncDescribedBy();
    }
    /** Owned tokens of `aria-describedby`: the hidden description (touch, not keyboard) and the popup while visible. */
    function syncDescribedBy(): void {
        if (!owner.alive) return;
        const describe = description !== null && !context().options.disabled && modality() !== 'keyboard';
        life.tokens(trigger, 'aria-describedby', [describe ? description?.id : null, visible() ? popup.id : null]);
    }

    // ---------------------------------------------------------- popover
    function popoverOptions(): PopoverOptions {
        const o = raw;
        return {
            triggerElement: trigger,
            triggerAction: 'none',
            triggerAttributes: false,
            triggerType: 'preview',
            nonModal: true,
            keyboardDismissDisabled: false,
            closeOnFocusOut: false,
            restoreFocus: true,
            initialFocus: 'none',
            placement: o.placement,
            side: o.side,
            align: o.align,
            offset: o.offset,
            crossOffset: o.crossOffset,
            containerPadding: o.containerPadding,
            shouldFlip: o.shouldFlip,
            arrowBoundaryOffset: o.arrowBoundaryOffset,
            skipAnimation: skip,
            // Actual visibility, delivered by the popover after the native state is observed (ui-open-change).
            onOpenChange: (open) => {
                raw.onOpenChange?.(open);
            },
            onOpenRequest: (request) => {
                // The popover's own managed dismissals (Escape, outside press, focus out) are decided here,
                // by this machine. A scroll of an ancestor closes the preview through the grace path.
                if (request.reason === 'scroll') owner.send({ type: 'SCROLL', event: request.originalEvent });
                return false;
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

    // ---------------------------------------------------------- effects
    function sample(): void {
        owner.send({ type: 'OBSERVED', open: visible(), source: 'sample' });
    }
    function reportArea(inside: boolean): void {
        if (inside === lastInside) return;
        lastInside = inside;
        owner.send({ type: 'AREA', inside });
    }
    function startWatch(): void {
        if (watch) return;
        const scope = life.child('watch');
        watch = scope;
        lastInside = null;
        // Source useSafeArea: pointer samples while open, and the pointer leaving the document.
        scope.listen(win, 'pointermove', (event) => {
            const e = event as PointerEvent;
            if (e.pointerType === 'touch') return;
            reportArea(isInSafeArea({ x: e.clientX, y: e.clientY }, box(trigger), visible() ? box(popup) : null));
        });
        scope.listen(doc.documentElement, 'pointerleave', () => reportArea(false));
        // Escape acts only while focus is on the trigger or in the popup (source onTriggerKeyDown and the popover's own focus scope).
        scope.listen(
            doc,
            'keydown',
            (event) => {
                const key = event as KeyboardEvent;
                if (key.key !== 'Escape' || key.isComposing) return;
                const state = owner.snapshot.state;
                if (state !== 'open' && state !== 'leaving') return;
                const active = doc.activeElement;
                if (!active || !(trigger.contains(active) || popup.contains(active))) return;
                key.preventDefault();
                owner.send({ type: 'ESCAPE', event: key });
            },
            true,
        );
    }
    function stopWatch(): void {
        watch?.destroy();
        watch = undefined;
        lastInside = null;
    }
    const longPressOptions = () =>
        context().options.disabled
            ? undefined
            : {
                  // Source useLongPress: touch only, 500 ms by default (useLongPress.ts lines 57 and 76 to 79).
                  pointerTypes: ['touch' as const],
                  onLongPress: () => owner.send({ type: 'LONG_PRESS', warm: warmth() }),
              };

    function execute(effect: PEffect, self: MachineOwner<PState, PContext, PEvent>): void {
        switch (effect.type) {
            case 'request': {
                const detail = effect.event
                    ? { value: effect.value, reason: effect.reason, originalEvent: effect.event }
                    : { value: effect.value, reason: effect.reason };
                const allowed = raw.onOpenRequest?.(detail) !== false;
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
            case 'watch':
                startWatch();
                return;
            case 'unwatch':
                stopWatch();
                return;
            case 'focusPopup':
                popup.focus({ preventScroll: true });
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
                press?.update({ longPress: longPressOptions() });
                popover?.update(popoverOptions());
                project();
                return;
            }
            case 'release':
                cancelTimer();
                stopWatch();
                warm?.leave();
                warm = undefined;
                popover?.destroy();
                self.stop();
                life.destroy();
                return;
        }
    }

    const owner: MachineOwner<PState, PContext, PEvent> = createOwner(
        interactionMachine,
        { state: 'closed', context: initialContext(initial, generation) },
        { owner: 'preview-trigger', commit: () => project(), run: execute },
    );

    // ---------------------------------------------------------- listeners
    press = attachPress(trigger, life, { longPress: longPressOptions() });
    life.listen(trigger, 'pointerenter', (event) => {
        const kind = pointerKind(event);
        if (kind === 'mouse' || kind === 'pen') owner.send({ type: 'TRIGGER_ENTER', warm: warmth(), event });
    });
    life.listen(trigger, 'pointerleave', (event) => {
        if (pointerKind(event) !== 'touch') owner.send({ type: 'TRIGGER_LEAVE', event });
    });
    life.listen(trigger, 'focus', (event) => {
        owner.send({ type: 'TRIGGER_FOCUS', visible: modality() !== 'pointer', warm: warmth(), event });
    });
    life.listen(trigger, 'blur', (event) => {
        owner.send({ type: 'TRIGGER_BLUR', event });
    });
    life.listen(trigger, 'keydown', (event) => {
        // Source onTriggerKeyDown: while the preview is open, Tab moves into its first tabbable control.
        const key = event as KeyboardEvent;
        if (key.key !== 'Tab' || key.shiftKey || !visible()) return;
        const first = tabbables(popup)[0];
        if (!first) return;
        key.preventDefault();
        first.focus();
    });
    life.listen(popup, 'focusin', () => {
        owner.send({ type: 'POPUP_FOCUS', inside: true });
    });
    life.listen(popup, 'focusout', (event) => {
        const next = (event as FocusEvent).relatedTarget;
        if (next instanceof Node && popup.contains(next)) return;
        owner.send({ type: 'POPUP_FOCUS', inside: false });
    });
    life.listen(popup, 'toggle', () => {
        owner.send({ type: 'OBSERVED', open: visible(), source: 'toggle' });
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
            life.attr(trigger, 'aria-haspopup', 'dialog');
            popover?.refresh();
            project();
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
