/**
 * Disclosure controller: a trigger that expands and collapses a panel.
 *
 * Two compositions share one controller. The native composition enhances a
 * `<details>` whose `<summary>` is the trigger; the browser owns `details.open`
 * and the controller cancels the platform's own toggle so that it alone decides.
 * The custom composition is a `<button>` trigger and a panel whose `hidden`
 * the controller owns (`until-found`, so the browser can reveal it).
 *
 * All added behaviour is in two flat machines (`machine.ts`); this file
 * executes their effects and reports what it observes as events. See
 * docs/implementation/contracts/disclosure.md.
 */
import { generateId, lifetime, part } from '../../internal/controller';
import { createOwner } from '../../internal/machine';
import { attachPress, type PressHandle } from '../../internal/press';
import { type PresenceWait, waitForAnimations } from '../../internal/presence';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    type Composition,
    type EContext,
    type EEffect,
    type EEvent,
    type EState,
    expansionMachine,
    initialContext,
    type PContext,
    type PEffect,
    type PEvent,
    type PState,
    presenceMachine,
} from './machine';
import {
    type DisclosureHandle,
    type DisclosureOptions,
    type ExpandedChange,
    type ExpandedRequest,
    validateOptions,
} from './options';

export {
    type DisclosureHandle,
    type DisclosureOptions,
    EXPANDED_REASONS,
    type ExpandedChange,
    type ExpandedReason,
    type ExpandedRequest,
    PANEL_ROLES,
    type PanelRole,
} from './options';

const WIDTH = '--ui-disclosure-panel-width';
const HEIGHT = '--ui-disclosure-panel-height';

export function attachDisclosure(root: HTMLElement, initial: DisclosureOptions = {}): DisclosureHandle {
    const invalid = validateOptions(initial);
    if (invalid) throw new TypeError(`attachDisclosure: ${invalid}`);
    const life = lifetime(root, 'disclosure');
    let trigger: HTMLElement;
    let panel: HTMLElement;
    let details: HTMLDetailsElement | null = null;
    try {
        trigger = part(root, 'trigger');
        panel = part(root, 'panel');
        if (root.getAttribute('data-ui-key') === '') throw new TypeError('disclosure key must not be empty');
        if (trigger.localName === 'summary') {
            const parent = trigger.parentElement;
            if (parent?.localName !== 'details')
                throw new Error('disclosure summary trigger must be the summary of a details element');
            details = parent as HTMLDetailsElement;
            if (!root.contains(details)) throw new Error('disclosure summary trigger must be the summary of a details element');
        } else if (trigger.localName !== 'button') {
            throw new Error('disclosure trigger must be a native button or summary');
        }
        if (panel.localName === 'details') throw new Error('disclosure panel must not be a details element');
        if (panel.contains(trigger) || trigger.contains(panel)) throw new Error('disclosure panel must not contain the trigger');
        if (details && !details.contains(panel)) throw new Error('disclosure panel must be inside the details element');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const doc = root.ownerDocument;
    const composition: Composition = details ? 'native' : 'custom';
    const native = details;
    let wait: PresenceWait | undefined;
    let lastDisabled: boolean | undefined;

    const keyOf = (): string | null => {
        const key = root.getAttribute('data-ui-key');
        return key === null || key === '' ? null : key;
    };

    function ensureIds(): void {
        for (const el of [trigger, panel]) if (!el.id) life.attr(el, 'id', generateId(doc, 'disclosure'));
    }

    // ------------------------------------------------------------ projection
    /** Whether the host labelled the panel itself (its own `aria-label`, or an `aria-labelledby` that is not ours). */
    function hostLabelled(): boolean {
        if (panel.hasAttribute('aria-label')) return true;
        const labelled = panel.getAttribute('aria-labelledby');
        return labelled !== null && labelled !== ownLabel;
    }
    let ownLabel: string | null = null;

    function project(next: { state: EState; context: EContext }): void {
        const o = next.context.options;
        const expanded = next.state === 'expanded';
        const disabled = o.disabled === true;
        projectTokens(life, root, [disabled && 'disabled', expanded && 'expanded']);
        ensureIds();
        life.attr(trigger, 'aria-controls', panel.id);
        life.attr(panel, 'role', o.panelRole ?? 'group');
        if (hostLabelled()) {
            if (ownLabel !== null) life.restoreAttrs(panel, ['aria-labelledby']);
            ownLabel = null;
        } else {
            ownLabel = trigger.id;
            life.attr(panel, 'aria-labelledby', trigger.id);
        }
        if (composition === 'custom') {
            life.attr(trigger, 'aria-expanded', String(expanded));
            if (!trigger.hasAttribute('type')) life.attr(trigger, 'type', 'button');
            if (disabled) life.attr(trigger, 'disabled', '');
            else life.restoreAttrs(trigger, ['disabled']);
        } else if (disabled) life.attr(trigger, 'aria-disabled', 'true');
        else life.restoreAttrs(trigger, ['aria-disabled']);
        if (disabled !== lastDisabled) {
            lastDisabled = disabled;
            press.update({ disabled, onActivate });
        }
    }

    // ------------------------------------------------------------- visibility
    const setSize = (width: string, height: string): void => {
        life.style(panel, WIDTH, width);
        life.style(panel, HEIGHT, height);
    };
    const measure = (): void => setSize(`${panel.scrollWidth}px`, `${panel.scrollHeight}px`);
    function show(): void {
        life.attr(panel, 'hidden', null);
        life.attr(panel, 'aria-hidden', null);
        life.restoreAttrs(panel, ['inert']);
    }
    function hide(): void {
        life.attr(panel, 'hidden', 'until-found');
        life.attr(panel, 'aria-hidden', 'true');
        life.restoreAttrs(panel, ['inert']);
    }

    function runApply(kind: string, animate: boolean): void {
        const state = owner.snapshot;
        const expanded = state.state === 'expanded';
        if (native) {
            // `open` is native state: written, never restored.
            if (native.open !== expanded) native.open = expanded;
            return;
        }
        switch (kind) {
            case 'initial':
                if (expanded) show();
                else hide();
                setSize(expanded ? 'auto' : '0px', expanded ? 'auto' : '0px');
                return;
            case 'expand':
                show();
                if (animate) measure();
                else setSize('auto', 'auto');
                return;
            case 'collapse':
                life.attr(panel, 'aria-hidden', 'true');
                if (animate) {
                    life.attr(panel, 'inert', '');
                    measure();
                    // Force a style recalculation so an animation from the measured size to zero can start.
                    panel.getBoundingClientRect();
                    setSize('0px', '0px');
                } else {
                    hide();
                    setSize('0px', '0px');
                }
                return;
            case 'exited':
                hide();
                return;
            case 'entered':
                setSize('auto', 'auto');
                return;
            default:
                // reassert: put every owned write back according to the committed state.
                if (expanded) show();
                else if (state.context.settled) hide();
                else {
                    life.attr(panel, 'aria-hidden', 'true');
                    life.attr(panel, 'inert', '');
                }
        }
    }

    function focusRecover(): void {
        const active = doc.activeElement;
        if (!active || !panel.contains(active)) return;
        trigger.focus({ preventScroll: true });
        const now = doc.activeElement;
        if (now && now !== trigger && panel.contains(now)) (now as HTMLElement).blur();
    }

    // ----------------------------------------------------------- machine runs
    function run(effect: EEffect): void {
        switch (effect.type) {
            case 'focusRecover':
                focusRecover();
                return;
            case 'apply':
                runApply(effect.kind, effect.animate);
                return;
            case 'presence':
                presence?.send({ type: effect.phase, generation: effect.generation });
                return;
            case 'request': {
                const request: ExpandedRequest = {
                    value: effect.value,
                    key: keyOf(),
                    reason: effect.reason,
                    ...(effect.event ? { originalEvent: effect.event } : {}),
                };
                const handler = owner.snapshot.context.options.onExpandedRequest;
                const allowed = handler ? handler(request) !== false : true;
                // A controlled request is only a notification: the host answers with an update.
                if (!effect.controlled) owner.send(allowed ? { type: 'COMMIT', id: effect.id } : { type: 'CANCELLED', id: effect.id });
                return;
            }
            case 'notify': {
                const change: ExpandedChange = { value: effect.value, key: keyOf(), reason: effect.reason };
                owner.snapshot.context.options.onExpandedChange?.(change);
                return;
            }
            case 'reassert':
                if (effect.mode === 'now') runApply('reassert', false);
                else life.task(() => owner.send({ type: 'REASSERT', generation: effect.generation }));
                return;
            case 'sample':
                if (native && native.open !== (owner.snapshot.state === 'expanded')) owner.send({ type: 'NATIVE', open: native.open });
                return;
            case 'release':
                presence?.send({ type: 'DESTROY' });
                life.destroy();
                owner.stop();
                return;
            default:
                return;
        }
    }

    function runPresence(effect: PEffect): void {
        switch (effect.type) {
            case 'project':
                projectExtension(life, panel, 'data-ui-transition', effect.phase);
                return;
            case 'wait': {
                const generation = effect.generation;
                wait?.cancel();
                wait = waitForAnimations(life, panel, () => {
                    presence?.send({ type: 'FINISHED', generation });
                });
                return;
            }
            case 'cancelWait':
                wait?.cancel();
                wait = undefined;
                return;
            case 'done':
                owner.send({ type: 'PRESENCE_DONE', phase: effect.phase, generation: effect.generation });
                return;
            default:
                return;
        }
    }

    const onActivate = (detail: { originalEvent: MouseEvent }): void => {
        // The platform would toggle a details element itself; the controller alone decides.
        if (native) detail.originalEvent.preventDefault();
        owner.send({ type: 'PRESS', event: detail.originalEvent });
    };
    const press: PressHandle = attachPress(trigger, life, { disabled: initial.disabled === true, onActivate });

    const owner = createOwner<EState, EContext, EEvent, EEffect>(
        expansionMachine,
        { state: 'collapsed', context: initialContext(initial, composition) },
        {
            owner: 'disclosure',
            commit: (next) => {
                if (next.state !== 'destroyed') project(next);
            },
            run: (effect) => run(effect),
        },
    );
    const presence =
        composition === 'custom'
            ? createOwner<PState, PContext, PEvent, PEffect>(
                  presenceMachine,
                  { state: 'idle', context: { generation: 0 } },
                  { owner: 'disclosure', run: (effect) => runPresence(effect) },
              )
            : null;
    life.defer(() => {
        presence?.stop();
        owner.stop();
    });

    if (native) {
        life.listen(native, 'toggle', (event) => {
            owner.send({ type: 'NATIVE', open: native.open, event });
        });
    } else {
        life.listen(panel, 'beforematch', (event) => {
            owner.send({ type: 'FIND', event });
        });
    }

    owner.send({ type: 'UPDATE', options: initial, initial: true, nativeOpen: native ? native.open : null });

    return {
        update(options) {
            if (!owner.alive) return;
            const next = options ?? {};
            const problem = validateOptions(next);
            if (problem) throw new TypeError(`DisclosureOptions: ${problem}`);
            if ((next.expanded !== undefined) !== owner.snapshot.context.controlled)
                throw new Error('control mode cannot change during an attachment');
            if (root.getAttribute('data-ui-key') === '') throw new TypeError('disclosure key must not be empty');
            const result = owner.send({ type: 'UPDATE', options: next });
            if (result.kind === 'rejected') throw new Error(result.reason);
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        expand() {
            if (owner.alive) owner.send({ type: 'COMMAND', kind: 'expand' });
        },
        collapse() {
            if (owner.alive) owner.send({ type: 'COMMAND', kind: 'collapse' });
        },
        toggle() {
            if (owner.alive) owner.send({ type: 'COMMAND', kind: 'toggle' });
        },
        setExpanded(expanded) {
            if (typeof expanded !== 'boolean') throw new TypeError('setExpanded requires a boolean');
            if (owner.alive) owner.send({ type: 'COMMAND', kind: 'set', value: expanded });
        },
        get expanded() {
            return owner.alive && owner.snapshot.state === 'expanded';
        },
    };
}
