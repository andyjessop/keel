/**
 * DisclosureGroup controller: coordinates several `ui-disclosure` items under
 * one expanded key set (single or multiple expansion, controlled or
 * uncontrolled, group disabling, dynamic children and focus continuity).
 *
 * All added behaviour is in two flat machines (`machine.ts`); this file
 * executes their effects and reports what it observes as events. Items are
 * reached only through their public interface: `data-ui-key`, `.options`
 * (the group writes `expanded`, and `disabled: true` while it is disabled),
 * `ui-expanded-request` and the `data-ui-state` projection. The module never
 * imports an element. See docs/implementation/contracts/disclosure-group.md.
 */
import { CollectionError, scanCollection } from '../../internal/collection';
import { boundaryOf, lifetime, owned } from '../../internal/controller';
import { createOwner } from '../../internal/machine';
import { projectTokens } from '../../internal/state';
import {
    type FContext,
    type FEffect,
    type FEvent,
    type FState,
    focusMachine,
    type GContext,
    type GEffect,
    type GEvent,
    type GState,
    expansionMachine,
    initialContext,
    type Present,
} from './machine';
import {
    type DisclosureGroupHandle,
    type DisclosureGroupOptions,
    type DisclosureItemLike,
    type GroupExpandedChange,
    type GroupExpandedRequest,
    type ItemInfo,
    parseKey,
    parseKeys,
    parseOptions,
} from './options';

export type {
    DisclosureGroupHandle,
    DisclosureGroupOptions,
    DisclosureItemLike,
    GroupExpandedChange,
    GroupExpandedRequest,
    GroupReason,
} from './options';

const ITEM = 'ui-disclosure';

/** What the group wrote into an item's options, so it can restore the host's own values. */
interface Binding {
    /** The attachment that last bound the item. A late restore from an older attachment is ignored. */
    token: object;
    /** True while the group's `disabled: true` is in the item's options. */
    wroteDisabled: boolean;
    /** The host's `disabled` option before the group wrote it (undefined: absent). */
    originalDisabled: unknown;
}
const bindings = new WeakMap<Element, Binding>();

function ownDisabled(el: HTMLElement): boolean {
    const binding = bindings.get(el);
    const options = (el as DisclosureItemLike).options;
    const option = binding?.wroteDisabled ? binding.originalDisabled === true : options?.disabled === true;
    return el.hasAttribute('disabled') || option;
}

export function attachDisclosureGroup(root: HTMLElement, initial: DisclosureGroupOptions = {}): DisclosureGroupHandle {
    let parsed: ReturnType<typeof parseOptions>;
    try {
        parsed = parseOptions(initial);
    } catch (error: unknown) {
        throw new TypeError(`attachDisclosureGroup: ${(error as Error).message}`);
    }
    const life = lifetime(root, 'disclosure-group');
    const doc = root.ownerDocument;
    const token = {};
    /** key to item element, in document order. */
    let registry = new Map<string, DisclosureItemLike>();
    let byElement = new Map<Element, string>();

    function scan(): { infos: ItemInfo[]; elements: Map<string, DisclosureItemLike> } {
        const found = scanCollection(root, ITEM, undefined, { isDisabled: ownDisabled });
        const elements = new Map<string, DisclosureItemLike>();
        for (const item of found) elements.set(item.key, item.element as DisclosureItemLike);
        return { infos: found.map((item) => ({ key: item.key, disabled: item.disabled })), elements };
    }

    let first: ReturnType<typeof scan>;
    try {
        first = scan();
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    function adopt(elements: Map<string, DisclosureItemLike>): void {
        registry = elements;
        byElement = new Map([...elements].map(([key, el]) => [el, key]));
    }
    adopt(first.elements);

    // ------------------------------------------------------------ item writes
    function writeItem(el: DisclosureItemLike, desired: boolean, groupDisabled: boolean): void {
        const base = (el.options ?? {}) as Record<string, unknown>;
        let binding = bindings.get(el);
        if (!binding) {
            binding = { token, wroteDisabled: false, originalDisabled: undefined };
            bindings.set(el, binding);
        }
        binding.token = token;
        const next: Record<string, unknown> = { ...base, expanded: desired };
        if (groupDisabled) {
            if (!binding.wroteDisabled) {
                binding.originalDisabled = base['disabled'];
                binding.wroteDisabled = true;
            }
            next['disabled'] = true;
        } else if (binding.wroteDisabled) {
            if (binding.originalDisabled === undefined) delete next['disabled'];
            else next['disabled'] = binding.originalDisabled;
            binding.wroteDisabled = false;
        }
        const attached = el.hasAttribute('data-ui-root');
        const tokenMissing = groupDisabled && attached && !(el.getAttribute('data-ui-state') ?? '').split(' ').includes('disabled');
        if (base['expanded'] === desired && base['disabled'] === next['disabled'] && !tokenMissing) return;
        el.options = next as DisclosureItemLike['options'];
    }

    /** Restore what the group wrote. `keepExpanded`: the item is connected, so it stays controlled. */
    function restoreItem(el: DisclosureItemLike, keepExpanded: boolean): void {
        const binding = bindings.get(el);
        if (!binding || binding.token !== token) return;
        const next: Record<string, unknown> = { ...((el.options ?? {}) as Record<string, unknown>) };
        if (!keepExpanded) delete next['expanded'];
        if (binding.wroteDisabled) {
            if (binding.originalDisabled === undefined) delete next['disabled'];
            else next['disabled'] = binding.originalDisabled;
        }
        bindings.delete(el);
        el.options = next as DisclosureItemLike['options'];
    }

    /** Closings first, then openings, then everything else (contract section 4, rule 7). */
    function bind(): void {
        const context = G.snapshot.context;
        const open = new Set(context.expanded);
        const disabled = context.options.disabled;
        const jobs = [...registry].map(([key, el]) => ({ el, desired: open.has(key), current: el.options?.expanded }));
        for (const job of jobs) if (job.current === true && !job.desired) writeItem(job.el, false, disabled);
        for (const job of jobs) if (job.current !== true && job.desired) writeItem(job.el, true, disabled);
        for (const job of jobs) writeItem(job.el, job.desired, disabled);
    }

    // ------------------------------------------------------------- machine G
    function project(next: { state: GState; context: GContext }): void {
        if (next.state === 'destroyed') return;
        projectTokens(life, root, [next.context.options.disabled && 'disabled', next.context.items.length === 0 && 'empty']);
    }

    function runG(effect: GEffect): void {
        switch (effect.type) {
            case 'bind':
                bind();
                return;
            case 'request': {
                const request: GroupExpandedRequest = {
                    value: effect.value,
                    key: effect.key,
                    reason: effect.reason,
                    ...(effect.originalEvent ? { originalEvent: effect.originalEvent } : {}),
                };
                const handler = G.snapshot.context.options.onExpandedRequest;
                let allowed = false;
                try {
                    allowed = handler ? handler(request) !== false : true;
                } finally {
                    // A controlled request is only a notification: the host answers with an update.
                    if (!effect.controlled) G.send(allowed ? { type: 'COMMIT', id: effect.id } : { type: 'CANCELLED', id: effect.id });
                }
                return;
            }
            case 'notify': {
                const change: GroupExpandedChange = { value: effect.value, key: effect.key, reason: effect.reason };
                life.task(() => G.snapshot.context.options.onExpandedChange?.(change));
                return;
            }
            case 'requeue':
                G.send(effect.event);
                return;
            case 'scheduleNormalize':
                life.task(() => {
                    G.send({ type: 'NORMALIZE', generation: effect.generation });
                });
                return;
            case 'report':
                (doc.defaultView ?? globalThis).reportError(new CollectionError(effect.message));
                return;
            case 'release': {
                F.send({ type: 'DESTROY' });
                for (const el of registry.values()) {
                    if (el.isConnected) restoreItem(el, true);
                    // Detached items are still in their own lifecycle's connected state: restore after it has caught up.
                    else queueMicrotask(() => !el.isConnected && restoreItem(el, false));
                }
                life.destroy();
                G.stop();
                return;
            }
            default:
                return;
        }
    }

    const G = createOwner<GState, GContext, GEvent, GEffect>(
        expansionMachine,
        { state: 'ready', context: initialContext(parsed) },
        { owner: 'disclosure-group', commit: project, run: (effect) => runG(effect) },
    );

    // ------------------------------------------------------------- machine F
    const focusOf = (target: unknown): string | null => {
        for (let node = target instanceof Element ? target : null; node && node !== root; node = node.parentElement) {
            const key = byElement.get(node);
            if (key !== undefined) return key;
        }
        return null;
    };
    const triggerOf = (el: HTMLElement): HTMLElement | null => owned(el, '[data-ui-part="trigger"]')[0] ?? null;
    const isLost = (): boolean => {
        const active = doc.activeElement;
        return !active || active === doc.body || active === doc.documentElement;
    };

    function runF(effect: FEffect): void {
        if (effect.type === 'expireLost') {
            life.task(() => {
                F.send({ type: 'LOST_EXPIRED' });
            });
            return;
        }
        if (effect.type !== 'refocus' || !effect.target || !isLost()) return;
        const item = registry.get(effect.target.key);
        if (!item) return;
        const trigger = triggerOf(item);
        const held = effect.target.mode === 'held' && effect.element instanceof HTMLElement ? effect.element : null;
        (held ?? trigger)?.focus({ preventScroll: true });
        if (held && isLost()) trigger?.focus({ preventScroll: true });
    }

    const F = createOwner<FState, FContext, FEvent, FEffect>(
        focusMachine,
        { state: 'outside', context: { held: null, lost: null, order: [] } },
        { owner: 'disclosure-group', run: (effect) => runF(effect) },
    );

    function reconcileFocus(): void {
        const present = new Map<string, Present>();
        for (const [key, el] of registry) {
            const trigger = triggerOf(el);
            present.set(key, { focusable: !!trigger && !trigger.matches(':disabled') });
        }
        const context = F.snapshot.context;
        const holder = context.held ?? context.lost;
        const heldConnected = !!holder && holder.element.isConnected && !!registry.get(holder.key)?.contains(holder.element);
        F.send({ type: 'RECONCILE', order: [...registry.keys()], present, heldConnected, activeLost: isLost() });
    }

    // -------------------------------------------------------------- registry
    /** Rescan, bind and tell both owners. Dynamic invalid keys are reported once and the last valid state is kept. */
    function reconcile(): void {
        let found: ReturnType<typeof scan>;
        try {
            found = scan();
        } catch (error: unknown) {
            if (!(error instanceof CollectionError)) throw error;
            G.send({ type: 'INVALID', message: error.message });
            return;
        }
        const previous = registry;
        adopt(found.elements);
        const current = new Set(found.elements.values());
        for (const el of previous.values()) if (!current.has(el) && !el.isConnected) restoreItem(el, false);
        G.send({ type: 'ITEMS', items: found.infos });
        reconcileFocus();
    }

    // -------------------------------------------------------------- listeners
    life.listen(root, 'ui-expanded-request', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement) || target.localName !== ITEM) return;
        const detail = (event as CustomEvent<{ value: unknown; reason: GroupExpandedRequest['reason']; originalEvent?: Event }>).detail;
        if (typeof detail?.value !== 'boolean') return;
        // Only this group's own items: a nested group or a plain nested disclosure keeps its own protocol.
        if (boundaryOf(target, root) !== root) return;
        event.preventDefault();
        event.stopPropagation();
        if (!byElement.has(target)) reconcile();
        const key = byElement.get(target);
        if (key === undefined) return;
        G.send({
            type: 'REQUEST',
            key,
            value: detail.value,
            reason: detail.reason,
            ...(detail.originalEvent ? { originalEvent: detail.originalEvent } : {}),
        });
    });
    life.listen(root, 'focusin', (event) => {
        F.send({ type: 'FOCUSIN', key: focusOf(event.target), element: event.target as Element });
    });
    life.listen(root, 'focusout', (event) => {
        const related = (event as FocusEvent).relatedTarget;
        F.send({ type: 'FOCUSOUT', relatedNull: related === null, relatedInside: related !== null && focusOf(related) !== null });
    });
    life.defer(() => {
        F.stop();
        G.stop();
    });

    G.send({
        type: 'UPDATE',
        options: parsed,
        keys: parsed.expandedKeys !== undefined ? parsed.expandedKeys : parsed.defaultExpandedKeys,
        items: first.infos,
        initial: true,
    });
    reconcileFocus();

    return {
        update(options) {
            if (!G.alive) return;
            let next: ReturnType<typeof parseOptions>;
            try {
                next = parseOptions(options ?? {});
            } catch (error: unknown) {
                throw new TypeError(`DisclosureGroupOptions: ${(error as Error).message}`);
            }
            const controlled = G.snapshot.context.controlled;
            if ((next.expandedKeys !== undefined) !== controlled) throw new Error('control mode cannot change during an attachment');
            G.send({ type: 'UPDATE', options: next, keys: controlled ? (next.expandedKeys ?? null) : null, items: null, initial: false });
        },
        refresh() {
            if (G.alive) reconcile();
        },
        destroy() {
            if (G.alive) G.send({ type: 'DESTROY' });
        },
        toggleKey(key) {
            const checked = parseKey('toggleKey key', key);
            if (G.alive) G.send({ type: 'COMMAND', kind: 'toggle', key: checked });
        },
        setExpandedKeys(keys) {
            const checked = parseKeys('setExpandedKeys keys', keys);
            if (G.alive) G.send({ type: 'COMMAND', kind: 'set', keys: checked });
        },
        get expandedKeys() {
            return new Set(G.alive ? G.snapshot.context.expanded : []);
        },
    };
}
