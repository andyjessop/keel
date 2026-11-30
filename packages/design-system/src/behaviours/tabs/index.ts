/**
 * Tabs: a host-rendered tab list and its panels. The host owns markup,
 * content and each tab's stable `data-ui-key`; this controller owns the ARIA
 * roles and states, the roving tab stop, the selection value channel (a
 * cancelable request, then a commit), keyboard and pointer interaction, link
 * tab activation, the visibility and inertness of panels and their presence
 * phases, and an optional measured selection indicator.
 *
 * Flat machines (contract section 8): `machine.ts` (T, selection and focus),
 * `presence.ts` (P, one per panel key) and `indicator.ts` (I). This module is
 * the adapter that observes the DOM, reports it as events and executes
 * effects. It has no top-level reference to `window`, `document` or
 * `HTMLElement` and imports no element.
 */
import { scanCollection } from '../../internal/collection';
import { generateId, lifetime, owned } from '../../internal/controller';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { createTypeahead, directionOf, isTypeaheadKey, moveForKey } from '../../internal/navigation';
import { attachPress, type PointerKind, type PressDetail, type PressHandle } from '../../internal/press';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { createIndicator, type Indicator } from './indicator';
import {
    type ActionInfo,
    type Ctx,
    type Dom,
    entryOf,
    initialContext,
    tabStopOf,
    tabsMachine,
    type TabsEffect,
    type TabsEvent,
    type TabsState,
    disabledOf,
} from './machine';
import { type Collection, hasTabbable, normalise, type TabEntry, TabsStructureError, visibleText } from './model';
import { createPanelOwner, type PanelOwner } from './presence';
import type { TabsActionDetail, TabsHandle, TabsOptions, TabsRequest } from './types';

export type {
    TabKey,
    TabsActionDetail,
    TabsChange,
    TabsHandle,
    TabsOptions,
    TabsReason,
    TabsRequest,
    TabsView,
    TabsViewChange,
} from './types';
export { describeView, fallbackKey, hasTabbable, resolveSelection, TabsStructureError } from './model';

const LIST = '[data-ui-part="list"]';
const KEYS = ['data-ui-key', 'data-ui-value'] as const;

/** The structure identity the element compares: the list part. */
export function tabsStructure(root: HTMLElement): readonly unknown[] {
    return [owned(root, LIST)[0] ?? null];
}

/** True when at least one list part is present (two is "complete": attach reports the duplicate). */
export function tabsPartsComplete(root: HTMLElement): boolean {
    return owned(root, LIST).length > 0;
}

function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

function findList(root: HTMLElement): HTMLElement {
    const lists = owned(root, LIST);
    if (lists.length > 1) throw new TabsStructureError(`Expected one list part in ${root.localName}, found ${lists.length}`);
    if (!lists[0]) throw new Error(`Expected one list part in ${root.localName}, found 0`);
    return lists[0];
}

const isNativeTab = (el: HTMLElement): boolean => el.localName === 'button' || (el.localName === 'a' && el.hasAttribute('href'));

export function attachTabs(root: HTMLElement, initial: TabsOptions = {}): TabsHandle {
    const norm = normalise(initial);
    const life = lifetime(root, 'tabs');
    let list: HTMLElement;
    try {
        list = findList(root);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const doc = root.ownerDocument;
    let options = initial;
    const controlled = norm.value !== undefined;

    // Bookkeeping that breaks feedback loops: what this attachment wrote (7.2).
    const ownedDisabled = new Set<Element>();
    const ownedInert = new Set<Element>();
    const ownedLabelled = new Set<Element>();
    const generated = new WeakMap<Element, string>();
    const presses = new Map<HTMLElement, { handle: PressHandle; scope: Scope; disabled: boolean }>();
    const panelOwners = new Map<string, PanelOwner>();
    let indicator: Indicator | undefined;
    let swallowSpaceUp = false;
    const typeahead = createTypeahead(life, 1000, { locale: () => localeOf(root) });
    let owner!: MachineOwner<TabsState, Ctx, TabsEvent>;

    const context = (): Ctx => owner.snapshot.context;

    // --- reading the DOM ------------------------------------------------------------------
    const hostDisabled = (el: HTMLElement): boolean => {
        if (el.hasAttribute('data-ui-gated')) return el.getAttribute('data-ui-disabled') === 'true';
        if (el.hasAttribute('data-ui-disabled')) return true;
        if (el.matches(':disabled')) return true;
        return el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el);
    };

    function read(): Collection {
        const items = scanCollection(root, '[data-ui-part="tab"]', undefined, { isDisabled: hostDisabled, keyAttributes: KEYS });
        const panelItems = scanCollection(root, '[data-ui-part="panel"]', undefined, { keyAttributes: KEYS });
        for (const item of items) {
            if (!list.contains(item.element)) throw new TabsStructureError(`${root.localName} tab "${item.key}" is outside the list part`);
            if (!isNativeTab(item.element))
                throw new TabsStructureError(`${root.localName} tab "${item.key}" must be a <button> or an <a href>`);
        }
        if (owned(root, '[data-ui-part="indicator"]').length > 1) throw new TabsStructureError(`${root.localName} has more than one indicator part`);
        const tabs: TabEntry[] = items.map((item) => ({
            key: item.key,
            element: item.element,
            text: item.textValue,
            label: visibleText(item.element),
            hostDisabled: item.disabled,
            link: item.element.localName === 'a',
        }));
        return { tabs, panels: new Map(panelItems.map((item) => [item.key, item.element])) };
    }

    function observe(collection: Collection | null): Dom {
        const active = doc.activeElement;
        const tabs = collection?.tabs ?? context().collection.tabs;
        const panels = collection?.panels ?? context().collection.panels;
        const tab = active ? tabs.find((entry) => entry.element === active || entry.element.contains(active)) : undefined;
        let panelKey: string | null = null;
        if (active) for (const [key, el] of panels) if (el.contains(active)) panelKey = key;
        return {
            activeTabKey: tab?.key ?? null,
            activeInsideList: !!active && list.contains(active),
            activePanelKey: panelKey,
            activeIsBodyOrOutside: !active || active === doc.body || !root.contains(active),
        };
    }

    // --- projection (the owner's commit hook) -----------------------------------------------
    const ensureId = (el: HTMLElement): string => {
        if (el.id) return el.id;
        const id = generated.get(el) ?? generateId(doc, 'tabs');
        generated.set(el, id);
        life.attr(el, 'id', id);
        return id;
    };

    const keyOfElement = (el: HTMLElement): string | undefined => context().collection.tabs.find((entry) => entry.element === el)?.key;

    const plainActivation = (el: HTMLElement, event: MouseEvent): boolean => {
        if (el.localName !== 'a') return true;
        const target = el.getAttribute('target');
        return (
            event.button === 0 &&
            !event.shiftKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            (!target || target.toLowerCase() === '_self') &&
            !el.hasAttribute('download')
        );
    };

    const pressOptions = (el: HTMLElement, disabled: boolean) => ({
        disabled,
        onPhase: (detail: PressDetail) => {
            if (detail.phase !== 'change' || !owner.alive) return;
            const key = keyOfElement(el);
            if (key !== undefined) owner.send({ type: 'PRESS', key, on: detail.pressed === true });
        },
        onActivate: (detail: { pointerType: PointerKind; originalEvent: MouseEvent }) => {
            if (!owner.alive) return;
            const key = keyOfElement(el);
            if (key !== undefined)
                owner.send({ type: 'ACTIVATE', key, kind: detail.pointerType, event: detail.originalEvent, plain: plainActivation(el, detail.originalEvent) });
        },
    });

    function project(c: Ctx): void {
        const { norm: n, collection } = c;
        life.attr(root, 'data-orientation', n.orientation);
        projectExtension(life, root, 'data-ui-orientation', n.orientation);
        life.attr(list, 'role', 'tablist');
        life.attr(list, 'aria-orientation', n.orientation);
        projectExtension(life, list, 'data-ui-orientation', n.orientation);
        projectTokens(life, root, [n.disabled && 'disabled', !collection.tabs.length && 'empty']);
        const stop = tabStopOf(c);

        // Press handles follow the tabs.
        const present = new Set(collection.tabs.map((entry) => entry.element));
        for (const [el, record] of presses) {
            if (present.has(el)) continue;
            record.scope.destroy();
            presses.delete(el);
        }
        for (const entry of collection.tabs) {
            const el = entry.element;
            const disabled = disabledOf(c, entry);
            const record = presses.get(el);
            if (!record) {
                const scope = life.child('tab');
                presses.set(el, { handle: attachPress(el, scope, pressOptions(el, disabled)), scope, disabled });
            } else if (record.disabled !== disabled) {
                record.disabled = disabled;
                record.handle.update(pressOptions(el, disabled));
            }
        }

        for (const entry of collection.tabs) {
            const el = entry.element;
            ensureId(el);
            const panel = collection.panels.get(entry.key);
            const selected = entry.key === c.shown;
            const disabled = disabledOf(c, entry);
            life.attr(el, 'role', 'tab');
            life.attr(el, 'aria-selected', String(selected));
            life.attr(el, 'aria-controls', panel ? ensureId(panel) : null);
            if (el.hasAttribute('data-ui-gated')) life.attr(el, 'disabled', el.getAttribute('data-ui-disabled') === 'true' ? '' : null);
            const signalled = el.matches(':disabled') || (el.getAttribute('aria-disabled') === 'true' && !ownedDisabled.has(el));
            if (disabled && !signalled) {
                life.attr(el, 'aria-disabled', 'true');
                ownedDisabled.add(el);
            } else if (ownedDisabled.has(el)) {
                life.restoreAttrs(el, ['aria-disabled']);
                ownedDisabled.delete(el);
            }
            life.attr(el, 'tabindex', entry.key === stop ? '0' : '-1');
            life.attr(el, 'data-active', selected ? '' : null);
            life.attr(el, 'data-label', entry.label || null);
            projectTokens(life, el, [selected && 'selected', disabled && 'disabled', c.pressedKey === entry.key && 'pressed']);
        }

        for (const [key, el] of collection.panels) {
            ensureId(el);
            life.attr(el, 'role', 'tabpanel');
            const tab = collection.tabs.find((entry) => entry.key === key);
            const authored = el.hasAttribute('aria-label') || (el.hasAttribute('aria-labelledby') && !ownedLabelled.has(el));
            if (tab && !authored) {
                life.attr(el, 'aria-labelledby', ensureId(tab.element));
                ownedLabelled.add(el);
            } else if (ownedLabelled.has(el)) {
                life.restoreAttrs(el, ['aria-labelledby']);
                ownedLabelled.delete(el);
            }
            if (tab && key === c.shown && !hasTabbable(el)) life.attr(el, 'tabindex', '0');
            else life.restoreAttrs(el, ['tabindex']);
        }
    }

    // --- effects ---------------------------------------------------------------------------
    const focusTab = (key: string | null, preventScroll: boolean): void => {
        const entry = entryOf(context(), key);
        entry?.element.focus({ preventScroll });
    };

    function syncPanels(animate: boolean): void {
        const c = context();
        const keys = new Set<string>([...c.collection.tabs.map((entry) => entry.key), ...c.collection.panels.keys()]);
        for (const key of keys) {
            let panel = panelOwners.get(key);
            if (!panel) {
                panel = createPanelOwner(life, ownedInert, () => {
                    if (owner.alive) owner.send({ type: 'SETTLED', key });
                });
                panelOwners.set(key, panel);
            }
            panel.send({ type: 'SELECT', on: key === c.shown, animate });
            panel.send({ type: 'ELEMENT', element: c.collection.panels.get(key) ?? null });
        }
        for (const [key, panel] of [...panelOwners]) {
            if (keys.has(key)) continue;
            panel.send({ type: 'STOP' });
            panelOwners.delete(key);
        }
    }

    function syncIndicator(): void {
        const c = context();
        const part = owned(root, '[data-ui-part="indicator"]')[0] ?? null;
        if (!part && !indicator) return;
        indicator ??= createIndicator(life);
        indicator.target({
            tab: entryOf(c, c.shown)?.element ?? null,
            list,
            tabs: c.collection.tabs.map((entry) => entry.element),
        });
        indicator.part(part);
    }

    const actionDetail = (info: ActionInfo): TabsActionDetail | null => {
        const entry = entryOf(context(), info.key);
        if (!entry) return null;
        return {
            key: info.key,
            reason: info.kind === 'mouse' ? 'pointer' : info.kind,
            element: entry.element,
            href: (entry.element as HTMLAnchorElement).href,
            shiftKey: info.event.shiftKey,
            ctrlKey: info.event.ctrlKey,
            metaKey: info.event.metaKey,
            altKey: info.event.altKey,
            originalEvent: info.event,
        };
    };

    function run(effect: TabsEffect, self: MachineOwner<TabsState, Ctx, TabsEvent>): void {
        switch (effect.type) {
            case 'scan': {
                let collection: Collection | null = null;
                let error: Error | null = null;
                try {
                    collection = read();
                } catch (caught: unknown) {
                    error = caught instanceof Error ? caught : new Error(String(caught));
                }
                self.send({ type: 'COLLECTION', collection, error, dom: observe(collection) });
                return;
            }
            case 'recoverFocus': {
                const c = self.snapshot.context;
                const panel = c.collection.panels.get(effect.from);
                const active = doc.activeElement;
                if (!panel || !active || !panel.contains(active)) return;
                const target = entryOf(c, effect.to);
                if (target && !disabledOf(c, target)) target.element.focus();
                else focusTab(tabStopOf(c), false);
                return;
            }
            case 'focusDom':
                focusTab(effect.key, effect.preventScroll);
                return;
            case 'request': {
                const detail: TabsRequest = {
                    value: effect.value,
                    reason: effect.reason,
                    ...(effect.event ? { originalEvent: effect.event } : {}),
                };
                let cancelled = false;
                try {
                    cancelled = options.onValueChange?.(detail) === false;
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                if (self.alive) self.send({ type: 'REQUEST_DONE', serial: effect.serial, cancelled, action: effect.action });
                return;
            }
            case 'change':
                try {
                    options.onValueCommit?.({ value: effect.value, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'action': {
                const detail = actionDetail(effect.info);
                if (!detail) return;
                try {
                    options.onAction?.(detail);
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            }
            case 'panels':
                syncPanels(effect.animate);
                return;
            case 'begin':
                for (const panel of panelOwners.values()) panel.send({ type: 'BEGIN' });
                return;
            case 'indicator':
                syncIndicator();
                return;
            case 'view':
                try {
                    options.onViewChange?.({ view: effect.view, revision: effect.revision, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            case 'clearLost':
                life.task(() => {
                    if (self.alive) self.send({ type: 'LOST_CLEARED' });
                });
                return;
            case 'clickLink':
                entryOf(self.snapshot.context, effect.key)?.element.click();
                return;
            case 'reportError':
                reportHostError(root, effect.error);
                return;
            case 'release':
                for (const panel of panelOwners.values()) panel.send({ type: 'STOP' });
                panelOwners.clear();
                indicator?.stop();
                indicator = undefined;
                life.destroy();
                self.stop();
                return;
            default:
                return;
        }
    }

    // Read once before anything is acquired so invalid markup throws with no lifetime left behind.
    let first: Collection;
    try {
        first = read();
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    owner = createOwner(tabsMachine, { state: 'idle', context: initialContext(norm) }, {
        owner: 'tabs',
        commit(next) {
            if (next.state !== 'destroyed') project(next.context);
        },
        run,
    });
    life.defer(() => owner.stop());

    // --- native listeners ------------------------------------------------------------------
    const entryAt = (target: EventTarget | null): TabEntry | undefined =>
        target instanceof Node ? context().collection.tabs.find((entry) => entry.element === target || entry.element.contains(target)) : undefined;

    life.listen(list, 'focusin', (event) => {
        const e = event as FocusEvent;
        const related = e.relatedTarget as Node | null;
        owner.send({ type: 'FOCUS_IN', key: entryAt(e.target)?.key ?? null, entering: !(related && list.contains(related)) });
    });
    life.listen(list, 'focusout', (event) => {
        const e = event as FocusEvent;
        const related = e.relatedTarget as Node | null;
        swallowSpaceUp = false;
        owner.send({ type: 'FOCUS_OUT', leaving: !(related && list.contains(related)), lost: related === null });
    });
    life.listen(list, 'mousedown', (event) => {
        const entry = entryAt(event.target);
        if (entry && disabledOf(context(), entry)) event.preventDefault();
    });
    life.listen(list, 'keydown', (event) => {
        if (!(event instanceof KeyboardEvent)) return;
        if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const c = context();
        const index = c.collection.tabs.findIndex((entry) => entry.element === event.target);
        const entry = c.collection.tabs[index];
        if (!entry) return;
        if (event.key === ' ' && !typeahead.active) {
            if (entry.link) {
                event.preventDefault();
                owner.send({ type: 'SPACE_DOWN', key: entry.key });
            }
            return;
        }
        if (isTypeaheadKey(event)) {
            const found = typeahead.search(
                event.key,
                c.collection.tabs.map((tab) => tab.text),
                index,
                (i) => !disabledOf(c, c.collection.tabs[i] as TabEntry),
            );
            if (found === -1) typeahead.reset();
            owner.send({ type: 'TYPE', match: found === -1 ? null : (c.collection.tabs[found] as TabEntry).key });
            if (event.key === ' ') {
                event.preventDefault();
                swallowSpaceUp = true;
            }
            return;
        }
        const move = moveForKey(event.key, c.norm.orientation === 'vertical' ? 'both' : 'horizontal', directionOf(list));
        if (!move || move === 'pageNext' || move === 'pagePrevious') return;
        const result = owner.send({ type: 'NAVIGATE', move, from: entry.key });
        if (result.kind === 'accepted') event.preventDefault();
    });
    life.listen(list, 'keyup', (event) => {
        if (!(event instanceof KeyboardEvent) || event.key !== ' ') return;
        if (swallowSpaceUp) {
            swallowSpaceUp = false;
            event.preventDefault();
            return;
        }
        const entry = context().collection.tabs.find((tab) => tab.element === event.target);
        if (entry?.link) owner.send({ type: 'SPACE_UP', key: entry.key });
    });

    owner.send({ type: 'COLLECTION', collection: first, error: null, dom: observe(first) });

    return {
        update(next) {
            const n = normalise(next);
            if ((n.value !== undefined) !== controlled) throw new TypeError('Tabs cannot switch between controlled and uncontrolled');
            if (!owner.alive) return;
            options = next;
            owner.send({ type: 'UPDATE', norm: n });
        },
        refresh(argument) {
            if (argument !== undefined && (argument === null || typeof argument !== 'object' || !Number.isInteger(argument.viewRevision)))
                throw new TypeError('refresh expects { viewRevision: integer }');
            if (!owner.alive) return;
            if (argument) owner.send({ type: 'ACK', revision: argument.viewRevision });
            owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        focusKey(key, focusOptions) {
            if (!owner.alive) return false;
            const result = owner.send({
                type: 'FOCUS_KEY',
                key: key === null ? null : String(key),
                preventScroll: focusOptions?.preventScroll === true,
            });
            return result.kind === 'accepted';
        },
        getState: () => ({ value: context().shown }),
        get value() {
            return context().shown;
        },
        get focusedKey() {
            return tabStopOf(context());
        },
        get viewRevision() {
            return context().revision;
        },
        get acknowledgedRevision() {
            return context().acknowledged;
        },
    };
}

