/**
 * Menu controller: one tree owner for a trigger, a popup and any number of
 * nested submenus. Every level's popup is an attachment of the popover family;
 * this module adds the trigger modes, keyboard and pointer interaction,
 * selection channels, submenu intent and load-more signalling on top, in four
 * flat machines (`machines.ts`). See docs/implementation/contracts/menu.md.
 */
import { CollectionError } from '../../internal/collection';
import { generateId, lifetime, type LifetimeControls } from '../../internal/controller';
import { createAnnouncer, type Announcer } from '../../internal/announce';
import { createListDelegate, itemRect } from '../../internal/list-delegate';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { currentModality, observeModality } from '../../internal/modality';
import { createTypeahead, directionOf, isTypeaheadKey, textLabel } from '../../internal/navigation';
import { localeOf } from '../../internal/locale';
import { isOpen } from '../../internal/overlay';
import { attachPress, type PressDetail, type PressHandle, type PressOptions } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectTokens } from '../../internal/state';
import { observeSentinel, type SentinelHandle } from '../../internal/sentinel';
import { attachPopover, type PopoverHandle, type PopoverOptions } from '../popover';
import {
    eligible,
    hoverMachine,
    initialContext,
    initialH,
    type HContext,
    type HEffect,
    type HEvent,
    type HState,
    type MContext,
    type MEffect,
    type MEvent,
    type MState,
    type Mods,
    sentinelMachine,
    type SContext,
    type SEffect,
    type SEvent,
    type SState,
    treeMachine,
    triggerMachine,
    type XContext,
    type XEffect,
    type XEvent,
    type XState,
} from './machines';
import {
    channelMode,
    isItemDisabled,
    isNativeTrigger,
    isSelectedKey,
    ITEM_SELECTOR,
    type ItemEntry,
    type LevelModel,
    type Model,
    findWrappers,
    resolveRoot,
    resolveWrapper,
    rootPart,
    scanTree,
} from './model';
import {
    type ActionReason,
    isLoading,
    type MenuHandle,
    type MenuOptions,
    type NormalOptions,
    normaliseOptions,
} from './options';
import { longPressMessageFor } from './strings';

export { towardsSubmenu, TRANSIT } from '../../internal/hover';
export { MenuStructureError, resolveChannel, selectionAfter } from './model';
export { closeOnSelectDefault } from './options';
export type {
    ActionDetail,
    ChannelOptions,
    FocusStrategy,
    LoadMoreDetail,
    MenuHandle,
    MenuMessages,
    MenuOptions,
    OpenChange,
    SelectionChange,
    SelectionReason,
    SelectionRequest,
    SelectionMode,
    TriggerMode,
} from './options';
export { PLACEMENTS, resolvePlacement } from '../popover';

interface LevelRuntime {
    readonly id: string;
    readonly depth: number;
    readonly wrapper: HTMLElement | null;
    readonly trigger: HTMLElement;
    readonly popup: HTMLElement;
    readonly handle: PopoverHandle;
}

interface ItemRuntime {
    readonly scope: Scope;
    readonly press: PressHandle;
    started: boolean;
}

interface SentinelRuntime {
    readonly owner: MachineOwner<SState, SContext, SEvent>;
    element: HTMLElement;
    levelId: string;
    handle: SentinelHandle | null;
    signature: string;
}

const NO_MODS: Mods = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
const modsOf = (event: Event | undefined): Mods => {
    const e = event as Partial<MouseEvent> | undefined;
    return { shiftKey: !!e?.shiftKey, ctrlKey: !!e?.ctrlKey, metaKey: !!e?.metaKey, altKey: !!e?.altKey };
};
const reasonOf = (pointerType: string): ActionReason =>
    pointerType === 'mouse' ? 'pointer' : pointerType === 'touch' || pointerType === 'pen' || pointerType === 'keyboard' ? pointerType : 'virtual';

export function attachMenu(root: HTMLElement, initial: MenuOptions = {}): MenuHandle {
    const normal = normaliseOptions(initial);
    const life: LifetimeControls = lifetime(root, 'menu');
    const doc = root.ownerDocument;
    const win = doc.defaultView as Window & typeof globalThis;

    // ------------------------------------------------------------- state
    const levels = new Map<string, LevelRuntime>();
    const items = new Map<HTMLElement, ItemRuntime>();
    const sentinels = new Map<string, SentinelRuntime>();
    const ownedDisabled = new WeakSet<Element>();
    /** Submenu triggers whose native `disabled` the controller wrote because `disabledKeys` names them. */
    const ownedNative = new WeakSet<Element>();
    const ownedLabelledby = new WeakSet<Element>();
    const ownedRole = new WeakSet<Element>();
    const ownedIds = new WeakMap<Element, string>();
    const hostDescribed = new WeakMap<Element, string | null>();
    let rootRuntime!: LevelRuntime;
    let openerFocus: HTMLElement | null = null;
    let pressKey: string | null = null;
    let lastPointer = { x: Number.NaN, y: Number.NaN };
    let searchHit = false;
    let spaceDown: HTMLElement | null = null;
    let announcer: Announcer | null = null;
    let owner!: MachineOwner<MState, MContext, MEvent>;
    let triggerOwner!: MachineOwner<XState, XContext, XEvent>;
    let hoverOwner!: MachineOwner<HState, HContext, HEvent>;
    let triggerScope: Scope | null = null;
    let hoverScope: Scope | null = null;
    let cancelHover: () => void = () => undefined;
    let cancelQuiet: () => void = () => undefined;
    let cancelRecheck: () => void = () => undefined;
    let stopped = false;

    const options = (): NormalOptions => owner.snapshot.context.options;
    const model = (): Model | null => owner.snapshot.context.model;
    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });

    // -------------------------------------------------------- structure
    function ensureId(el: HTMLElement): string {
        if (el.id) return el.id;
        let id = ownedIds.get(el);
        if (!id) {
            id = generateId(doc, 'menu');
            ownedIds.set(el, id);
        }
        life.attr(el, 'id', id);
        return id;
    }

    function hostDisabled(el: HTMLElement): boolean {
        if (el.hasAttribute('data-ui-disabled')) return true;
        if (!ownedNative.has(el) && el.matches(':disabled,[disabled]')) return true;
        return el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el);
    }

    function alias(el: HTMLElement): void {
        const value = el.getAttribute('data-ui-item');
        if (value && !el.getAttribute('data-ui-key')) life.attr(el, 'data-ui-key', value);
    }

    function levelOptions(runtime: { id: string; trigger: HTMLElement; popup: HTMLElement }): PopoverOptions {
        const o = options();
        const raw = o.raw;
        const base: PopoverOptions = {
            triggerType: 'menu',
            triggerAction: 'none',
            shouldCloseOnInteractOutside: () => true,
            closeOnFocusOut: true,
            initialFocus: 'none',
            onOpenRequest: (request) => {
                let allowed = true;
                if (runtime.id === '') allowed = raw.onOpenRequest?.(request) !== false;
                if (allowed && !request.value) owner.send({ type: 'LEVEL_REQUEST', levelId: runtime.id, value: false });
                return allowed ? undefined : false;
            },
            onOpenChange: (open) => {
                if (!stopped) owner.send({ type: 'LEVEL_OBSERVED', levelId: runtime.id, open, notify: true });
            },
        };
        const shared: PopoverOptions = {
            containerPadding: raw.containerPadding,
            shouldFlip: raw.shouldFlip,
            boundaryElement: raw.boundaryElement,
            shouldUpdatePosition: raw.shouldUpdatePosition,
            skipAnimation: raw.skipAnimation,
        };
        if (runtime.id === '') {
            return {
                ...base,
                ...shared,
                disabled: o.disabled,
                open: o.open,
                side: raw.side,
                align: raw.align,
                placement: raw.placement,
                offset: raw.offset ?? (o.trigger === 'contextMenu' ? 0 : undefined),
                crossOffset: raw.crossOffset,
                maxHeight: raw.maxHeight,
                restoreFocus: raw.restoreFocus,
                nonModal: false,
                triggerAttributes: o.trigger !== 'contextMenu',
                getTargetRect: () => {
                    const point = owner.snapshot.context.point;
                    return o.trigger === 'contextMenu' && point ? new DOMRect(point.x, point.y, 0, 0) : null;
                },
            };
        }
        return { ...base, ...shared, placement: 'end top', restoreFocus: () => runtime.trigger, triggerAttributes: false };
    }

    /** Keep the machine in step with the native state: one `toggle` per change, sampled, never trusted for direction. */
    function observeToggle(levelId: string, popup: HTMLElement): void {
        life.listen(popup, 'toggle', () => {
            if (!stopped) owner.send({ type: 'LEVEL_OBSERVED', levelId, open: isOpen(popup), notify: false });
        });
    }

    function popoversUpdate(): void {
        for (const runtime of levels.values()) {
            try {
                runtime.handle.update(levelOptions(runtime));
            } catch (error: unknown) {
                if (!(error instanceof TypeError)) throw error;
            }
            if (runtime.id === '') runtime.handle.refresh();
        }
    }

    function rewriteRoot(el: HTMLElement): void {
        life.attr(el, 'data-ui-root', 'menu');
    }

    function structurePass(): void {
        const wrappers = findWrappers(root);
        for (const runtime of [...levels.values()]) {
            if (runtime.id === '') continue;
            if (!runtime.wrapper || !wrappers.includes(runtime.wrapper) || !runtime.wrapper.isConnected) {
                runtime.handle.destroy();
                levels.delete(runtime.id);
                if (runtime.wrapper) life.restoreAttrs(runtime.wrapper);
            }
        }
        // Innermost first: an attached wrapper is an instance boundary for its parent's queries.
        for (const wrapper of [...wrappers].reverse()) {
            if ([...levels.values()].some((runtime) => runtime.wrapper === wrapper)) continue;
            rewriteRoot(wrapper);
            const { trigger, popup } = resolveWrapper(wrapper);
            alias(trigger);
            const key = trigger.getAttribute('data-ui-key');
            if (!key) throw new CollectionError(`${root.localName} submenu trigger requires a non-empty data-ui-key`);
            const depth = wrappers.filter((other) => other !== wrapper && other.contains(wrapper)).length + 1;
            const stub = { id: key, trigger, popup };
            const handle = attachPopover(wrapper, levelOptions(stub));
            rewriteRoot(wrapper);
            observeToggle(key, popup);
            levels.set(key, { id: key, depth, wrapper, trigger, popup, handle });
        }
    }

    function scan(strict: boolean): void {
        try {
            structurePass();
            const next = scanTree({
                root,
                popup: rootRuntime.popup,
                trigger: rootRuntime.trigger,
                options: options(),
                isDisabled: hostDisabled,
                alias,
            });
            reconcileItems(next);
            reconcileSentinels(next);
            owner.send({ type: 'SCANNED', model: next });
        } catch (error: unknown) {
            if (strict) throw error;
            owner.send({ type: 'SCAN_FAILED', error: error instanceof Error ? error : new Error(String(error)) });
        }
    }

    // --------------------------------------------------------- per item
    const byElement = new WeakMap<Model, Map<Element, ItemEntry>>();
    function itemFor(el: Element | null): ItemEntry | null {
        const m = model();
        if (!m || !el) return null;
        let map = byElement.get(m);
        if (!map) {
            map = new Map([...m.items.values()].map((entry) => [entry.element, entry]));
            byElement.set(m, map);
        }
        return map.get(el) ?? null;
    }

    function closestItem(target: EventTarget | null): ItemEntry | null {
        if (!(target instanceof Element)) return null;
        const m = model();
        if (!m) return null;
        for (let node: Element | null = target; node; node = node.parentElement) {
            const entry = itemFor(node);
            if (entry) return entry;
            if (node === rootRuntime.popup) break;
        }
        return null;
    }

    function itemPressOptions(el: HTMLElement, entry: ItemEntry): PressOptions {
        return {
            disabled: isItemDisabled(options(), entry),
            preventFocusOnPress: entry.submenu,
            onPhase: (detail: PressDetail) => {
                const runtime = items.get(el);
                const current = itemFor(el);
                if (!runtime || !current) return;
                if (detail.phase === 'start') {
                    runtime.started = true;
                    if (detail.pointerType === 'keyboard') pressKey = detail.key ?? null;
                } else if (detail.phase === 'change') {
                    owner.send({ type: 'PRESS_CHANGE', key: current.key, pressed: !!detail.pressed });
                } else if (detail.phase === 'up') {
                    if (!runtime.started && (detail.pointerType === 'mouse' || detail.pointerType === 'pen'))
                        owner.send({ type: 'RELEASE_OVER', key: current.key, mods: { shiftKey: detail.shiftKey, ctrlKey: detail.ctrlKey, metaKey: detail.metaKey, altKey: detail.altKey } });
                } else if (detail.phase === 'end') {
                    runtime.started = false;
                }
            },
            onActivate: (detail) => {
                const current = itemFor(el);
                if (!current) return;
                const reason = reasonOf(detail.pointerType);
                owner.send({
                    type: 'ACTIVATE',
                    key: current.key,
                    reason,
                    via: 'click',
                    actionKey: reason === 'keyboard' ? pressKey : null,
                    mods: modsOf(detail.originalEvent),
                    event: detail.originalEvent,
                });
            },
        };
    }

    function reconcileItems(next: Model): void {
        const present = new Set<HTMLElement>();
        for (const level of next.levels) {
            for (const entry of level.items) {
                present.add(entry.element);
                const existing = items.get(entry.element);
                if (existing) {
                    existing.press.update(itemPressOptions(entry.element, entry));
                    continue;
                }
                const scope = life.child('item');
                const press = attachPress(entry.element, scope, itemPressOptions(entry.element, entry));
                items.set(entry.element, { scope, press, started: false });
                if (entry.submenu) {
                    scope.listen(entry.element, 'mousedown', (event) => {
                        event.preventDefault();
                    });
                    scope.listen(entry.element, 'pointerleave', () => {
                        const current = itemFor(entry.element);
                        if (current) hoverOwner.send({ type: 'HOVER_LEAVE', key: current.key });
                    });
                }
            }
        }
        for (const [el, runtime] of [...items]) {
            if (present.has(el)) continue;
            runtime.scope.destroy();
            items.delete(el);
        }
    }

    // ---------------------------------------------------------- sentinels
    function sentinelValues(levelId: string, element: HTMLElement) {
        const o = options();
        const key = element.getAttribute('data-ui-key') ?? '';
        const attr = Number(element.getAttribute('data-ui-scroll-offset'));
        const offset = element.hasAttribute('data-ui-scroll-offset') && Number.isFinite(attr) && attr >= 0 ? attr : o.scrollOffset;
        return { key, loading: isLoading(o, key), scrollOffset: offset };
    }

    function reconcileSentinels(next: Model): void {
        const seen = new Set<string>();
        for (const level of next.levels) {
            const part = level.loadMore;
            if (!part || !level.loadMoreKey) continue;
            seen.add(level.id);
            const signature = level.items.map((item) => item.key).join(',');
            let runtime = sentinels.get(level.id);
            const values = sentinelValues(level.id, part);
            if (!runtime || runtime.element !== part) {
                runtime?.owner.send({ type: 'DESTROY' });
                runtime?.owner.stop();
                const created = {} as SentinelRuntime;
                const sentinelOwner = createOwner(
                    sentinelMachine,
                    { state: 'off', context: { loading: false, scrollOffset: 1, epoch: 0, visible: false, key: null } },
                    { owner: 'menu', run: (effect, self) => runSentinel(created, effect, self) },
                );
                Object.assign(created, { owner: sentinelOwner, element: part, levelId: level.id, handle: null, signature });
                runtime = created;
                sentinels.set(level.id, runtime);
                sentinelOwner.send({ type: 'PART', key: values.key, loading: values.loading, scrollOffset: values.scrollOffset });
            } else {
                runtime.owner.send({ type: 'OPTIONS', loading: values.loading, scrollOffset: values.scrollOffset });
                const changed = runtime.signature !== signature;
                runtime.signature = signature;
                if (changed) runtime.owner.send({ type: 'KEYS', changed: true });
            }
        }
        for (const [id, runtime] of [...sentinels]) {
            if (seen.has(id)) continue;
            runtime.owner.send({ type: 'DESTROY' });
            runtime.owner.stop();
            sentinels.delete(id);
        }
    }

    function runSentinel(runtime: SentinelRuntime, effect: SEffect, self: MachineOwner<SState, SContext, SEvent>): void {
        switch (effect.type) {
            case 'observe':
                runtime.handle?.destroy();
                runtime.handle = observeSentinel(life.child('sentinel'), runtime.element, {
                    scrollOffset: self.snapshot.context.scrollOffset,
                    onChange: (visible) => {
                        self.send({ type: 'INTERSECT', visible, epoch: self.snapshot.context.epoch });
                    },
                });
                return;
            case 'rebuild':
                if (runtime.handle) runtime.handle.rebuild();
                return;
            case 'unobserve':
                runtime.handle?.destroy();
                runtime.handle = null;
                return;
            case 'project': {
                const loading = self.snapshot.context.loading;
                const part = runtime.element;
                const popup = levels.get(runtime.levelId)?.popup;
                life.attr(part, 'data-ui-activity', loading ? 'loading' : 'idle');
                if (popup) life.attr(popup, 'data-ui-activity', loading ? 'loading' : 'idle');
                if (loading && part.childNodes.length > 0) {
                    life.attr(part, 'role', 'menuitem');
                    life.attr(part, 'tabindex', '-1');
                } else life.restoreAttrs(part, ['role', 'tabindex']);
                return;
            }
            case 'emit': {
                const detail = { reason: 'sentinel' as const, key: self.snapshot.context.key ?? '', element: runtime.element };
                options().raw.onLoadMore?.(detail);
                return;
            }
            case 'announce':
                announcer?.announce(options().messages.loadingMore ?? 'Loading more.');
                return;
        }
    }

    // ----------------------------------------------------- level helpers
    function levelOfTarget(target: EventTarget | null): LevelRuntime | null {
        if (!(target instanceof Element)) return null;
        for (let node: Element | null = target; node && node !== root; node = node.parentElement) {
            for (const runtime of levels.values()) if (runtime.popup === node) return runtime;
            if (isNestedForeign(node)) return null;
        }
        return null;
    }
    function isNestedForeign(node: Element): boolean {
        return (node.hasAttribute('data-ui-root') || node.localName.startsWith('ui-')) && !node.matches('[data-ui-part="submenu"]') && node !== root;
    }

    function levelModel(id: string): LevelModel | undefined {
        return model()?.byId.get(id);
    }

    function openLevelIds(): string[] {
        return [...levels.values()]
            .filter((runtime) => runtime.id !== '' && isOpen(runtime.popup))
            .sort((a, b) => a.depth - b.depth)
            .map((runtime) => runtime.id);
    }

    function hideDeeper(levelId: string): void {
        const depth = levels.get(levelId)?.depth ?? 0;
        const deeper = [...levels.values()]
            .filter((runtime) => runtime.depth > depth && isOpen(runtime.popup))
            .sort((a, b) => b.depth - a.depth);
        for (const runtime of deeper) runtime.handle.hide();
    }

    function focusElement(el: HTMLElement | null | undefined, preventScroll: boolean): void {
        if (el?.isConnected) el.focus({ preventScroll });
    }

    function delegateFor(level: LevelModel) {
        const popup = level.popup;
        return createListDelegate({
            entries: () => level.items.map((item) => ({ key: item.key, textValue: item.textValue, disabled: isItemDisabled(options(), item) })),
            rect: (key) => {
                const entry = model()?.items.get(key);
                return entry ? itemRect(popup, entry.element) : null;
            },
            visible: () => ({ x: popup.scrollLeft, y: popup.scrollTop, width: popup.clientWidth, height: popup.clientHeight }),
            content: () => ({ width: popup.scrollWidth, height: popup.scrollHeight }),
            scrollable: () => popup.scrollHeight > popup.clientHeight || popup.scrollWidth > popup.clientWidth,
            layout: 'stack',
            orientation: 'vertical',
            direction: () => directionOf(popup),
            disabledBehavior: 'all',
        });
    }

    // --------------------------------------------------------- projection
    function describeIds(item: ItemEntry): void {
        const el = item.element;
        const label = el.querySelector<HTMLElement>('[data-ui-part="label"]');
        const description = el.querySelector<HTMLElement>('[data-ui-part="description"]');
        const shortcut = el.querySelector<HTMLElement>('[data-ui-part="shortcut"]');
        const indicator = el.querySelector<HTMLElement>('[data-ui-part="indicator"]');
        if (label) life.attr(el, 'aria-labelledby', ensureId(label));
        else life.restoreAttrs(el, ['aria-labelledby']);
        if (description || shortcut) {
            if (!hostDescribed.has(el)) hostDescribed.set(el, el.getAttribute('aria-describedby'));
            const ids = [hostDescribed.get(el), description ? ensureId(description) : null, shortcut ? ensureId(shortcut) : null].filter(Boolean);
            life.attr(el, 'aria-describedby', ids.join(' '));
        } else life.restoreAttrs(el, ['aria-describedby']);
        if (indicator) life.attr(indicator, 'aria-hidden', 'true');
    }

    function project(next: { state: MState; context: MContext }): void {
        if (next.state === 'destroyed') return;
        const c = next.context;
        const o = c.options;
        const m = c.model;
        const rootOpen = next.state === 'open' || next.state === 'closing';
        // The trigger.
        const trigger = rootRuntime.trigger;
        if (o.trigger === 'contextMenu') life.restoreAttrs(trigger, ['aria-haspopup']);
        else life.attr(trigger, 'aria-haspopup', 'menu');
        if (trigger.hasAttribute('popovertarget')) life.attr(trigger, 'popovertarget', null);
        if (!m) return;
        for (const level of m.levels) {
            const open = level.id === '' ? rootOpen : c.path.includes(level.id);
            life.attr(level.popup, 'role', 'menu');
            life.attr(level.popup, 'tabindex', '-1');
            projectTokens(life, level.popup, [level.items.length === 0 && 'empty']);
            const named = level.popup.hasAttribute('aria-label') || (level.popup.hasAttribute('aria-labelledby') && !ownedLabelledby.has(level.popup));
            if (named) {
                if (ownedLabelledby.has(level.popup)) {
                    ownedLabelledby.delete(level.popup);
                    life.restoreAttrs(level.popup, ['aria-labelledby']);
                }
            } else {
                ownedLabelledby.add(level.popup);
                life.attr(level.popup, 'aria-labelledby', ensureId(level.trigger));
            }
            if (level.empty) {
                if (level.items.length === 0) {
                    life.attr(level.empty, 'hidden', null);
                    life.attr(level.empty, 'role', 'menuitem');
                    life.attr(level.empty, 'aria-disabled', 'true');
                } else {
                    life.attr(level.empty, 'hidden', '');
                    life.restoreAttrs(level.empty, ['role', 'aria-disabled']);
                }
            }
            for (const section of level.sections) {
                if (!section.element.hasAttribute('role') || ownedRole.has(section.element)) {
                    ownedRole.add(section.element);
                    life.attr(section.element, 'role', 'group');
                }
                if (section.header) {
                    life.attr(section.header, 'role', 'presentation');
                    life.attr(section.element, 'aria-labelledby', ensureId(section.header));
                }
            }
            for (const separator of level.popup.querySelectorAll<HTMLElement>('[data-ui-part="separator"]'))
                if (separator.localName !== 'hr' && levelOfTarget(separator) === levels.get(level.id)) life.attr(separator, 'role', 'separator');
            for (const item of level.items) {
                const el = item.element;
                const mode = channelMode(o, m, item.channel);
                life.attr(el, 'role', item.submenu ? 'menuitem' : mode === 'single' ? 'menuitemradio' : mode === 'multiple' ? 'menuitemcheckbox' : 'menuitem');
                const selected = !item.submenu && mode !== 'none' && isSelectedKey(o, m, c.selection[item.channel] ?? new Set<string>(), item.key);
                if (!item.submenu && mode !== 'none') life.attr(el, 'aria-checked', String(selected));
                else life.restoreAttrs(el, ['aria-checked']);
                const keyDisabled = o.disabledKeys.has(item.key) && !item.disabledHost;
                if (keyDisabled) {
                    ownedDisabled.add(el);
                    life.attr(el, 'aria-disabled', 'true');
                } else if (ownedDisabled.has(el)) {
                    ownedDisabled.delete(el);
                    life.restoreAttrs(el, ['aria-disabled']);
                }
                if (item.submenu) {
                    // A submenu trigger is also natively disabled by key (contract 7.2), remembered so it is never taken for the host's.
                    if (keyDisabled && !ownedNative.has(el)) {
                        ownedNative.add(el);
                        life.attr(el, 'disabled', '');
                    } else if (!keyDisabled && ownedNative.has(el)) {
                        ownedNative.delete(el);
                        life.restoreAttrs(el, ['disabled']);
                    }
                }
                const disabled = isItemDisabled(o, item);
                const focusedHere = c.focused?.levelId === level.id && c.focused.key === item.key;
                const expanded = item.submenu && c.path.includes(item.key);
                life.attr(el, 'tabindex', open && focusedHere && !expanded ? '0' : '-1');
                if (item.submenu) {
                    const sub = levels.get(item.key);
                    life.attr(el, 'aria-haspopup', 'menu');
                    life.attr(el, 'aria-expanded', String(expanded));
                    if (sub) life.attr(el, 'aria-controls', sub.popup.id);
                }
                projectTokens(life, el, [disabled && 'disabled', selected && 'selected', c.pressed === item.key && 'pressed', open && focusedHere && !expanded && 'highlighted', expanded && 'expanded']);
                describeIds(item);
            }
        }
    }

    // --------------------------------------------------------- effects
    function requestOpen(source: string): boolean {
        const reason = source === 'command' ? null : 'trigger';
        if (reason) {
            const allowed = options().raw.onOpenRequest?.({ value: true, reason }) !== false;
            if (!allowed) return false;
        }
        return true;
    }

    function runTree(effect: MEffect, self: MachineOwner<MState, MContext, MEvent>): void {
        const c = self.snapshot.context;
        switch (effect.type) {
            case 'structure':
                structurePass();
                return;
            case 'scan':
                scan(false);
                return;
            case 'popovers':
                popoversUpdate();
                return;
            case 'levelShow': {
                const runtime = levels.get(effect.levelId);
                if (!runtime) return;
                if (effect.levelId === '') {
                    if (!requestOpen(effect.source ?? 'command')) {
                        self.send({ type: 'OPEN_REFUSED' });
                        return;
                    }
                    if (c.controlled.open && effect.source !== 'command') return;
                    if (c.options.disabled) return;
                }
                runtime.handle.show();
                if (effect.levelId === '' && !isOpen(runtime.popup) && !c.controlled.open) self.send({ type: 'OPEN_REFUSED' });
                return;
            }
            case 'levelHide':
                hideDeeper(effect.levelId);
                levels.get(effect.levelId)?.handle.hide();
                return;
            case 'hideDeeper':
                hideDeeper(effect.levelId);
                return;
            case 'closeTree': {
                const close = (): void => {
                    if (stopped) return;
                    if (effect.reason === 'trigger') {
                        if (options().raw.onOpenRequest?.({ value: false, reason: 'trigger' }) === false) {
                            self.send({ type: 'CLOSE_REFUSED' });
                            return;
                        }
                        if (self.snapshot.context.controlled.open) return;
                    }
                    if (!self.snapshot.context.controlled.open) hideDeeper('');
                    rootRuntime.handle.hide();
                    if (self.snapshot.state === 'closing' && isOpen(rootRuntime.popup)) self.send({ type: 'CLOSE_REFUSED' });
                };
                if (effect.defer) life.task(close);
                else close();
                return;
            }
            case 'focusKey': {
                const level = levelModel(effect.levelId);
                if (!level) return;
                if (effect.key === null) focusElement(level.popup, effect.preventScroll);
                else focusElement(model()?.items.get(effect.key)?.element, effect.preventScroll);
                return;
            }
            case 'focusEntry': {
                const level = levelModel(effect.levelId);
                const entry = c.entry;
                if (!level || !entry || entry.levelId !== effect.levelId) {
                    if (level && effect.levelId === '') focusElement(level.popup, true);
                    return;
                }
                if (entry.strategy === null) {
                    if (effect.levelId === '') focusElement(level.popup, true);
                    return;
                }
                const list = eligible(c.options, level);
                const target = entry.strategy === 'first' ? list[0] : list[list.length - 1];
                focusElement(target?.element ?? level.popup, false);
                return;
            }
            case 'focusPage': {
                const level = levelModel(effect.levelId);
                const current = c.focused?.levelId === effect.levelId ? c.focused.key : null;
                if (!level || !current) return;
                const delegate = delegateFor(level);
                const key = effect.direction === 1 ? delegate.pageBelow(current) : delegate.pageAbove(current);
                if (key) focusElement(model()?.items.get(key)?.element, false);
                return;
            }
            case 'focusTrigger': {
                const trigger = rootRuntime.trigger;
                if (c.options.trigger !== 'contextMenu' && isNativeTrigger(trigger) && doc.activeElement !== trigger) trigger.focus({ preventScroll: true });
                const active = doc.activeElement;
                openerFocus = active instanceof HTMLElement ? active : null;
                return;
            }
            case 'focusOpener': {
                const trigger = rootRuntime.trigger;
                let target: HTMLElement | null = trigger;
                if (c.options.trigger === 'contextMenu') {
                    target = openerFocus?.isConnected && openerFocus !== doc.body && !rootRuntime.popup.contains(openerFocus) ? openerFocus : trigger.tabIndex >= 0 ? trigger : null;
                }
                if (target) target.focus({ preventScroll: true });
                return;
            }
            case 'search': {
                const level = levelModel(effect.levelId);
                searchHit = false;
                if (!level) return;
                const labels = level.items.map((item) => item.textValue);
                const current = c.focused?.levelId === effect.levelId ? level.items.findIndex((item) => item.key === c.focused?.key) : -1;
                const index = typeahead.search(effect.char, labels, current, (i) => !isItemDisabled(c.options, level.items[i] as ItemEntry));
                const hit = level.items[index];
                if (index >= 0 && hit) {
                    searchHit = true;
                    self.send({ type: 'NAV_TO', levelId: effect.levelId, key: hit.key });
                }
                return;
            }
            case 'request': {
                const item = model()?.items.get(effect.key);
                if (!item) return;
                const detail = {
                    value: effect.value,
                    reason: effect.reason,
                    key: effect.key,
                    channel: effect.channel === '' ? null : effect.channel,
                    element: item.element,
                    ...(effect.event ? { originalEvent: effect.event } : {}),
                };
                const allowed = c.options.raw.onValueRequest?.(detail) !== false;
                if (!c.controlled.channels[effect.channel]) self.send({ type: 'REQUEST_DONE', channel: effect.channel, serial: effect.serial, cancelled: !allowed });
                return;
            }
            case 'change': {
                const item = model()?.items.get(effect.key);
                if (!item) return;
                c.options.raw.onValueChange?.({ value: effect.value, reason: effect.reason, key: effect.key, channel: effect.channel === '' ? null : effect.channel, element: item.element });
                return;
            }
            case 'action': {
                const item = model()?.items.get(effect.key);
                if (!item) return;
                c.options.raw.onAction?.({
                    key: effect.key,
                    reason: effect.reason,
                    element: item.element,
                    href: item.element.getAttribute('href'),
                    ...effect.mods,
                    ...(effect.event ? { originalEvent: effect.event } : {}),
                });
                return;
            }
            case 'notifyOpen': {
                const runtime = levels.get(effect.levelId);
                if (!runtime) return;
                // A menu that opens under a resting pointer gets a synthetic move from the browser: re-baseline hover.
                if (effect.levelId === '') lastPointer = { x: Number.NaN, y: Number.NaN };
                if (!effect.open && effect.levelId === '') typeahead.reset();
                c.options.raw.onLevelOpenChange?.({ open: effect.open, level: runtime.depth, key: effect.levelId === '' ? null : effect.levelId, element: runtime.wrapper ?? root });
                if (effect.levelId === '') c.options.raw.onOpenChange?.(effect.open);
                return;
            }
            case 'announce':
                announcer?.announce(effect.text);
                return;
            case 'reportError':
                win.reportError(effect.error);
                return;
            case 'rehover': {
                const at = doc.elementFromPoint(effect.x, effect.y);
                const entry = closestItem(at);
                if (entry) self.send({ type: 'HOVER', levelId: entry.levelId, key: entry.key });
                return;
            }
            case 'self':
                self.send(effect.event);
                return;
            case 'toX':
                if (triggerOwner.alive) triggerOwner.send(effect.event);
                return;
            case 'toH': {
                if (!hoverOwner.alive) return;
                const event = effect.event;
                hoverOwner.send(event);
                if (event.type === 'OPENED') {
                    const runtime = levels.get(event.levelId);
                    if (runtime) {
                        const popup = runtime.popup.getBoundingClientRect();
                        const trigger = runtime.trigger.getBoundingClientRect();
                        hoverOwner.send({
                            type: 'GEOMETRY',
                            rect: { top: popup.top, bottom: popup.bottom, left: popup.left, right: popup.right },
                            side: popup.left + popup.width / 2 >= trigger.left + trigger.width / 2 ? 'right' : 'left',
                        });
                    }
                }
                return;
            }
            case 'toS':
                for (const runtime of sentinels.values()) {
                    if (effect.event.type === 'OPTIONS') {
                        const values = sentinelValues(runtime.levelId, runtime.element);
                        runtime.owner.send({ type: 'OPTIONS', loading: values.loading, scrollOffset: values.scrollOffset });
                    } else if (effect.event.type === 'LEVEL_OPEN') runtime.owner.send(effect.event);
                }
                return;
            case 'release':
                release();
                return;
        }
    }

    function runTrigger(effect: XEffect, self: MachineOwner<XState, XContext, XEvent>): void {
        switch (effect.type) {
            case 'open':
                owner.send({ type: 'OPEN', focus: effect.focus, source: effect.source, ...(effect.point ? { point: effect.point } : {}) });
                return;
            case 'close':
                owner.send({ type: 'CLOSE', reason: effect.reason });
                return;
            case 'focusTrigger': {
                const trigger = rootRuntime.trigger;
                if (isNativeTrigger(trigger) && doc.activeElement !== trigger) trigger.focus({ preventScroll: true });
                return;
            }
            case 'held':
                owner.send({ type: 'HELD', pointerId: effect.pointerId });
                return;
            case 'settle': {
                const generation = effect.generation;
                life.task(() => {
                    self.send({ type: 'SETTLE', generation });
                });
                return;
            }
            case 'reposition':
                owner.send({ type: 'CONTEXT', point: effect.point });
                return;
            case 'prevent':
                effect.prevent();
                return;
            case 'reconfigure':
                configureTrigger();
                return;
            case 'stop':
                triggerScope?.destroy();
                triggerScope = null;
                self.stop();
                return;
        }
    }

    function runHover(effect: HEffect, self: MachineOwner<HState, HContext, HEvent>): void {
        switch (effect.type) {
            case 'timer': {
                cancelHover();
                const generation = effect.generation;
                cancelHover = life.timeout(() => {
                    self.send({ type: 'TIMER', generation });
                }, effect.delay);
                return;
            }
            case 'cancel':
                cancelHover();
                cancelQuiet();
                cancelRecheck();
                cancelHover = cancelQuiet = cancelRecheck = () => undefined;
                return;
            case 'quiet': {
                cancelQuiet();
                const generation = effect.generation;
                cancelQuiet = life.timeout(() => {
                    self.send({ type: 'QUIET', generation });
                }, 1000);
                return;
            }
            case 'recheck': {
                cancelRecheck();
                const { generation, x, y } = effect;
                cancelRecheck = life.timeout(() => {
                    if (self.snapshot.context.generation === generation) owner.send({ type: 'REHOVER', x, y });
                }, 100);
                return;
            }
            case 'open':
                owner.send({ type: 'SUBMENU_OPEN', key: effect.key, focus: null, gen: effect.generation });
                return;
            case 'transit':
                owner.send({ type: 'TRANSIT', on: effect.on });
                return;
            case 'watch': {
                hoverScope?.destroy();
                const scope = life.child('transit');
                hoverScope = scope;
                const runtime = levels.get(effect.levelId);
                const parent = runtime ? levels.get(model()?.byId.get(effect.levelId)?.parentId ?? '') : undefined;
                scope.listen(doc, 'pointermove', (event) => {
                    const e = event as PointerEvent;
                    const rect = parent?.popup.getBoundingClientRect();
                    const inside = !!rect && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
                    self.send({ type: 'MOVE', x: e.clientX, y: e.clientY, now: performance.now(), pointerType: e.pointerType, insideParent: inside });
                });
                return;
            }
            case 'unwatch':
                hoverScope?.destroy();
                hoverScope = null;
                return;
        }
    }

    /**
     * Reconcile the machines with the popup's actual visibility before a user input is interpreted:
     * the popover delivers its notification on a later task, so a quick second input would otherwise
     * see the previous state.
     */
    function syncOpen(): void {
        const actual = isOpen(rootRuntime.popup);
        const state = owner.snapshot.state;
        if (actual !== (state === 'open' || state === 'closing') && state !== 'destroyed') owner.send({ type: 'LEVEL_OBSERVED', levelId: '', open: actual, notify: false });
        triggerOwner.send({ type: 'OBSERVED', open: actual });
    }

    // ------------------------------------------------------ the trigger
    function applyLongPressDescription(): void {
        const trigger = rootRuntime.trigger;
        const o = options();
        if (o.trigger === 'longPress') {
            if (!trigger.hasAttribute('aria-description') || ownedDescription)
                life.attr(trigger, 'aria-description', o.messages.longPress ?? longPressMessageFor(localeOf(trigger)));
            ownedDescription = true;
        } else if (ownedDescription) {
            ownedDescription = false;
            life.restoreAttrs(trigger, ['aria-description']);
        }
    }
    let ownedDescription = false;
    let suppressClick = false;

    function configureTrigger(): void {
        triggerScope?.destroy();
        const scope = life.child('trigger');
        triggerScope = scope;
        const trigger = rootRuntime.trigger;
        const o = options();
        applyLongPressDescription();
        if (o.trigger === 'contextMenu') {
            scope.listen(trigger, 'contextmenu', (event) => {
                const e = event as MouseEvent;
                syncOpen();
                e.stopPropagation();
                const keyboard = currentModality(doc) === 'keyboard';
                const rect = trigger.getBoundingClientRect();
                const point = keyboard ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: e.clientX, y: e.clientY };
                triggerOwner.send({ type: 'CONTEXT', point, prevent: () => e.preventDefault() });
            });
            scope.listen(trigger, 'pointerdown', (event) => {
                const e = event as PointerEvent;
                syncOpen();
                triggerOwner.send({ type: 'POINTER_DOWN', contextGesture: e.button === 2 || (e.button === 0 && e.ctrlKey) });
            });
            return;
        }
        attachPress(trigger, scope, {
            disabled: o.disabled,
            preventFocusOnPress: true,
            onPhase: (detail) => {
                if (detail.phase === 'start') syncOpen();
                if (detail.phase === 'start') triggerOwner.send({ type: 'PRESS_START', pointerType: detail.pointerType, pointerId: 1 });
                else if (detail.phase === 'end') triggerOwner.send({ type: 'PRESS_END' });
            },
            onActivate: (detail) => {
                syncOpen();
                triggerOwner.send({ type: 'ACTIVATE', pointerType: detail.pointerType });
            },
            ...(o.trigger === 'longPress'
                ? {
                      longPress: {
                          threshold: 500,
                          pointerTypes: ['mouse', 'touch'] as const,
                          onLongPress: (detail: { pointerType: 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual' }) => {
                              suppressClick = true;
                              syncOpen();
                              triggerOwner.send({ type: 'LONG_PRESS', pointerType: detail.pointerType, pointerId: 1 });
                          },
                      },
                  }
                : {}),
        });
        scope.listen(trigger, 'keydown', (event) => {
            const e = event as KeyboardEvent;
            syncOpen();
            triggerOwner.send({ type: 'KEY', key: e.key, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, composing: e.isComposing, prevent: () => e.preventDefault() });
        });
        if (o.trigger === 'press') {
            scope.listen(trigger, 'click', (event) => {
                event.preventDefault();
            });
        } else {
            // The click that ends a long press is the menu's, not the host's: cancel it before any bubble-phase listener runs.
            scope.listen(
                trigger,
                'click',
                (event) => {
                    if (!suppressClick) return;
                    suppressClick = false;
                    event.preventDefault();
                    event.stopImmediatePropagation();
                },
                true,
            );
            scope.listen(trigger, 'pointerdown', () => {
                suppressClick = false;
            }, true);
        }
    }

    // ------------------------------------------------------- listeners
    function onKeydown(event: Event): void {
        const e = event as KeyboardEvent;
        const target = e.target;
        if (!(target instanceof HTMLElement) || e.isComposing) return;
        if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
        const runtime = levelOfTarget(target);
        if (!runtime) return;
        const handled = (): void => {
            e.preventDefault();
            e.stopPropagation();
        };
        if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            owner.send({ type: 'TAB' });
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const nav: Record<string, 'first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious'> = {
            ArrowDown: 'next',
            ArrowUp: 'previous',
            Home: 'first',
            End: 'last',
            PageDown: 'pageNext',
            PageUp: 'pagePrevious',
        };
        const move = nav[e.key];
        if (move) {
            handled();
            owner.send({ type: 'NAV', levelId: runtime.id, move });
            return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const rtl = directionOf(runtime.popup) === 'rtl';
            const openKey = rtl ? 'ArrowLeft' : 'ArrowRight';
            const entry = itemFor(target);
            if (e.key === openKey) {
                if (entry?.submenu) {
                    handled();
                    owner.send({ type: 'SUBMENU_KEY', levelId: runtime.id, key: 'open', fromTrigger: entry.key });
                }
            } else if (runtime.id !== '') {
                handled();
                owner.send({ type: 'SUBMENU_KEY', levelId: runtime.id, key: 'close', fromTrigger: null });
            } else if (entry?.submenu && owner.snapshot.context.path.includes(entry.key)) {
                handled();
                owner.send({ type: 'SUBMENU_KEY', levelId: runtime.id, key: 'close', fromTrigger: entry.key });
            }
            return;
        }
        if (e.key === ' ') {
            const entry = itemFor(target);
            if (entry?.link) {
                e.preventDefault();
                spaceDown = entry.element;
            }
            return;
        }
        if (isTypeaheadKey(e)) {
            searchHit = false;
            owner.send({ type: 'TYPE', levelId: runtime.id, char: e.key });
            if (searchHit) handled();
        }
    }

    function onKeydownCapture(event: Event): void {
        const e = event as KeyboardEvent;
        if (e.key !== ' ' || !typeahead.active || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
        const runtime = levelOfTarget(e.target);
        if (!runtime) return;
        e.preventDefault();
        e.stopPropagation();
        owner.send({ type: 'TYPE', levelId: runtime.id, char: ' ' });
    }

    function onKeyup(event: Event): void {
        const e = event as KeyboardEvent;
        if (e.key !== ' ' || !spaceDown) return;
        const target = spaceDown;
        spaceDown = null;
        if (e.target === target) {
            e.preventDefault();
            target.click();
        }
    }

    function onFocusin(event: Event): void {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const runtime = levelOfTarget(target);
        if (!runtime) return;
        if (target === runtime.popup) {
            owner.send({ type: 'ITEM_FOCUSED', levelId: runtime.id, key: null });
            return;
        }
        const entry = itemFor(target);
        if (entry) owner.send({ type: 'ITEM_FOCUSED', levelId: entry.levelId, key: entry.key });
    }

    function onPointermove(event: Event): void {
        const e = event as PointerEvent;
        if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        const first = Number.isNaN(lastPointer.x);
        const moved = e.clientX !== lastPointer.x || e.clientY !== lastPointer.y;
        lastPointer = { x: e.clientX, y: e.clientY };
        if (first || !moved) return;
        const entry = closestItem(e.target);
        if (entry) owner.send({ type: 'HOVER', levelId: entry.levelId, key: entry.key });
    }

    function onMousedown(event: Event): void {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest('[data-ui-part="header"]')) {
            event.preventDefault();
            return;
        }
        // A press on anything that is not an enabled item keeps focus where it is (a disabled item is inert).
        const entry = closestItem(target);
        if (!entry || isItemDisabled(options(), entry)) event.preventDefault();
    }

    // ----------------------------------------------------------- release
    function release(): void {
        if (stopped) return;
        stopped = true;
        cancelHover();
        cancelQuiet();
        cancelRecheck();
        hoverOwner.send({ type: 'DESTROY' });
        hoverOwner.stop();
        triggerOwner.send({ type: 'DESTROY' });
        triggerOwner.stop();
        for (const runtime of sentinels.values()) {
            runtime.owner.send({ type: 'DESTROY' });
            runtime.owner.stop();
        }
        sentinels.clear();
        for (const runtime of items.values()) runtime.scope.destroy();
        items.clear();
        const runtimes = [...levels.values()].sort((a, b) => a.depth - b.depth);
        for (const runtime of runtimes) runtime.handle.destroy();
        levels.clear();
        announcer?.clear();
        owner.stop();
        life.destroy();
    }

    // ------------------------------------------------------------- setup
    owner = createOwner(
        treeMachine,
        { state: 'closed', context: initialContext(normal) },
        { owner: 'menu', commit: (next) => project(next), run: runTree },
    );
    triggerOwner = createOwner(
        triggerMachine,
        { state: 'idle', context: { trigger: normal.trigger, disabled: normal.disabled, open: false, generation: 0 } },
        { owner: 'menu', run: runTrigger },
    );
    hoverOwner = createOwner(hoverMachine, { state: 'idle', context: initialH }, { owner: 'menu', run: runHover });
    observeModality(life, doc);
    try {
        const parts = resolveRoot(root, normal.trigger);
        rootRuntime = { id: '', depth: 0, wrapper: null, trigger: parts.trigger, popup: parts.popup, handle: undefined as unknown as PopoverHandle };
        structurePass();
        const handle = attachPopover(root, levelOptions(rootRuntime));
        rewriteRoot(root);
        observeToggle('', rootRuntime.popup);
        rootRuntime = { ...rootRuntime, handle };
        levels.set('', rootRuntime);
        const status = rootPart(root, 'status')[0] ?? null;
        if (status) announcer = createAnnouncer(life, status);
        life.listen(rootRuntime.popup, 'keydown', onKeydown);
        life.listen(rootRuntime.popup, 'keydown', onKeydownCapture, true);
        life.listen(rootRuntime.popup, 'keyup', onKeyup);
        life.listen(rootRuntime.popup, 'focusin', onFocusin);
        life.listen(rootRuntime.popup, 'pointermove', onPointermove);
        life.listen(rootRuntime.popup, 'mousedown', onMousedown);
        scan(true);
        configureTrigger();
        if (normal.defaultOpen && normal.open === undefined && !normal.disabled) handle.show();
    } catch (error: unknown) {
        stopped = true;
        try {
            for (const runtime of [...levels.values()].reverse()) runtime.handle.destroy();
        } finally {
            for (const runtime of items.values()) runtime.scope.destroy();
            for (const runtime of sentinels.values()) {
                runtime.owner.stop();
            }
            triggerOwner.stop();
            hoverOwner.stop();
            owner.stop();
            life.destroy();
        }
        throw error;
    }

    const handle: MenuHandle = {
        update(next) {
            if (!owner.alive) return;
            syncOpen();
            const normalised = normaliseOptions(next);
            const result = owner.send({ type: 'UPDATE', options: normalised });
            if (result.kind === 'rejected') throw new TypeError(`update: ${result.reason}`);
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        open(focus = 'first') {
            if (!owner.alive) return;
            syncOpen();
            owner.send({ type: 'OPEN', focus, source: 'command' });
        },
        show() {
            handle.open('first');
        },
        hide() {
            if (!owner.alive) return;
            syncOpen();
            owner.send({ type: 'CLOSE', reason: 'command' });
        },
        get isOpen() {
            return owner.alive && isOpen(rootRuntime.popup);
        },
        get openSubmenus() {
            return owner.alive ? openLevelIds() : [];
        },
        get focusedKey() {
            return owner.snapshot.context.focused?.key ?? null;
        },
        uncontrolled() {
            const c = owner.snapshot.context;
            const out: Record<string, 'all' | string[]> = {};
            for (const [id, selection] of Object.entries(c.selection)) {
                if (c.controlled.channels[id]) continue;
                out[id] = selection === 'all' ? 'all' : [...selection];
            }
            return out;
        },
        selectedKeys(channel = '') {
            const selection = owner.snapshot.context.selection[channel];
            return selection === 'all' ? 'all' : new Set(selection ?? []);
        },
    };
    return handle;
}

export { textLabel, ITEM_SELECTOR };
