/**
 * The menu collection model: one scan of the DOM into an immutable snapshot
 * of levels (the root popup and one level per `submenu` wrapper), their items,
 * sections and optional parts, plus the pure functions that read it (channel
 * resolution, selection results, navigation targets).
 *
 * Per-level scanning relies on `data-ui-root`: an attached `submenu` wrapper is
 * an instance boundary, so the shared `owned()` query of its parent excludes
 * everything inside it. The wrapper's trigger is then merged into the parent
 * level in document order (contract 8.6, MN-06).
 */
import { boundaryOf, isInstanceRoot, owned } from '../../internal/controller';
import {
    applySelection,
    CollectionError,
    type Selection,
    scanCollection,
    type SelectionPolicy,
    selectionDetail,
} from '../../internal/collection';
import { createListDelegate, type DelegateEntry } from '../../internal/list-delegate';
import { textLabel } from '../../internal/navigation';
import { channelOf, type NormalOptions, type SelectionMode } from './options';

export class MenuStructureError extends CollectionError {
    override name = 'MenuStructureError';
}

export const ITEM_SELECTOR = '[data-ui-part="item"], [data-ui-item]';
export const SECTION_SELECTOR = '[data-ui-part="section"]';
export const WRAPPER_SELECTOR = '[data-ui-part="submenu"]';
const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]';

export interface ItemEntry {
    readonly key: string;
    readonly element: HTMLElement;
    readonly textValue: string;
    /** Disabled by markup (native, host aria-disabled, data-ui-disabled). */
    readonly disabledHost: boolean;
    readonly levelId: string;
    readonly depth: number;
    /** The selection channel this item belongs to: '' root, otherwise a section or submenu trigger key. */
    readonly channel: string;
    readonly sectionElement: HTMLElement | null;
    /** True when the item is the trigger of a submenu. */
    readonly submenu: boolean;
    readonly link: boolean;
    readonly closeAttr: boolean | undefined;
    /** The close-on-select setting of the enclosing section (option, then attribute), if any. */
    readonly sectionClose: boolean | undefined;
}
export interface SectionEntry {
    readonly element: HTMLElement;
    readonly key: string | null;
    readonly header: HTMLElement | null;
    readonly levelId: string;
}
export interface LevelModel {
    readonly id: string;
    readonly depth: number;
    readonly parentId: string | null;
    readonly popup: HTMLElement;
    readonly wrapper: HTMLElement | null;
    readonly trigger: HTMLElement;
    readonly items: readonly ItemEntry[];
    readonly sections: readonly SectionEntry[];
    readonly loadMore: HTMLElement | null;
    readonly loadMoreKey: string | null;
    readonly empty: HTMLElement | null;
}
export interface ChannelAttrs {
    readonly mode: SelectionMode | undefined;
    readonly disallowEmpty: boolean | undefined;
    readonly close: boolean | undefined;
}
export interface Model {
    readonly levels: readonly LevelModel[];
    readonly byId: ReadonlyMap<string, LevelModel>;
    readonly items: ReadonlyMap<string, ItemEntry>;
    /** Attribute-given channel settings keyed by channel id (section keys and wrapper trigger keys). */
    readonly attrs: ReadonlyMap<string, ChannelAttrs>;
    readonly signature: string;
}

const tri = (value: string | null): boolean | undefined => (value === 'true' ? true : value === 'false' ? false : undefined);

function channelAttrs(el: Element): ChannelAttrs {
    const mode = el.getAttribute('data-ui-selection-mode');
    return {
        mode: mode === 'none' || mode === 'single' || mode === 'multiple' ? mode : undefined,
        disallowEmpty: el.hasAttribute('data-ui-disallow-empty-selection') ? true : undefined,
        close: tri(el.getAttribute('data-ui-close-on-select')),
    };
}

/** True when `el` sits inside an instance root other than a submenu wrapper below `root`. */
function insideForeign(el: Element, root: Element): boolean {
    for (let node = el.parentElement; node && node !== root; node = node.parentElement) {
        if (isInstanceRoot(node) && !node.matches(WRAPPER_SELECTOR)) return true;
    }
    return false;
}

/** The `submenu` wrappers under `root`, in document order, excluding foreign instances. */
export function findWrappers(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(WRAPPER_SELECTOR)).filter((el) => !insideForeign(el, root));
}

/** Parts of the root level: owned by the root and not inside any wrapper. */
export function rootPart(root: HTMLElement, name: string): HTMLElement[] {
    return owned(root, `[data-ui-part="${name}"]`).filter((el) => {
        const wrapper = el.closest(WRAPPER_SELECTOR);
        return !(wrapper && root.contains(wrapper) && wrapper !== root);
    });
}

function onePart(scope: HTMLElement, name: string, what: string): HTMLElement {
    const found = owned(scope, `[data-ui-part="${name}"]`).filter((el) => {
        const wrapper = el.closest(WRAPPER_SELECTOR);
        return !(wrapper && scope.contains(wrapper) && wrapper !== scope);
    });
    if (found.length !== 1 || !found[0]) throw new MenuStructureError(`Expected one ${name} part in ${what}, found ${found.length}`);
    return found[0];
}

export function resolveRoot(root: HTMLElement, trigger: string): { trigger: HTMLElement; popup: HTMLElement } {
    const triggerEl = onePart(root, 'trigger', root.localName);
    const popup = onePart(root, 'popup', root.localName);
    if (!popup.id) throw new MenuStructureError('The popup part requires a stable ID');
    if (trigger !== 'contextMenu' && !isNativeTrigger(triggerEl))
        throw new MenuStructureError('The menu trigger must be a native button when the trigger mode is press or longPress');
    return { trigger: triggerEl, popup };
}

export function resolveWrapper(wrapper: HTMLElement): { trigger: HTMLElement; popup: HTMLElement } {
    const trigger = onePart(wrapper, 'trigger', 'a submenu');
    const popup = onePart(wrapper, 'popup', 'a submenu');
    if (!(trigger instanceof HTMLButtonElement)) throw new MenuStructureError('A submenu trigger must be a native button');
    if (!popup.id) throw new MenuStructureError('A submenu popup requires a stable ID');
    if (!wrapper.contains(popup) || !wrapper.contains(trigger)) throw new MenuStructureError('A submenu needs its trigger and popup');
    return { trigger, popup };
}

export function isNativeTrigger(el: HTMLElement): boolean {
    return el instanceof HTMLButtonElement || (el instanceof HTMLInputElement && ['button', 'submit', 'reset', 'image'].includes(el.type));
}

export interface ScanContext {
    readonly root: HTMLElement;
    readonly popup: HTMLElement;
    readonly trigger: HTMLElement;
    readonly options: NormalOptions;
    readonly isDisabled: (el: HTMLElement) => boolean;
    /** Write `data-ui-key` for a legacy `data-ui-item` element. */
    readonly alias: (el: HTMLElement) => void;
}

function checkInteractive(el: HTMLElement, key: string): void {
    for (const inner of el.querySelectorAll<HTMLElement>(INTERACTIVE)) {
        if (boundaryOf(inner, el) !== el) continue;
        throw new MenuStructureError(`item "${key}" contains ${inner.localName}; menu items cannot contain interactive content`);
    }
}

/** Scan the whole tree. Throws `CollectionError` or `MenuStructureError`. */
export function scanTree(ctx: ScanContext): Model {
    const { root, options } = ctx;
    const claimed = new Map<string, string>();
    const claim = (key: string, what: string): void => {
        const previous = claimed.get(key);
        if (previous) throw new CollectionError(`${root.localName} has duplicate data-ui-key "${key}" (${previous} and ${what})`);
        claimed.set(key, what);
    };
    const wrappers = findWrappers(root);
    const wrapperSet = new Set(wrappers);
    const attrs = new Map<string, ChannelAttrs>();
    const levels: LevelModel[] = [];
    const items = new Map<string, ItemEntry>();

    const parentOf = (wrapper: HTMLElement): HTMLElement => {
        for (let node = wrapper.parentElement; node && node !== root; node = node.parentElement) if (wrapperSet.has(node)) return node;
        return root;
    };
    const sources: Array<{ id: string; depth: number; parentId: string | null; wrapper: HTMLElement | null; popup: HTMLElement; trigger: HTMLElement }> = [
        { id: '', depth: 0, parentId: null, wrapper: null, popup: ctx.popup, trigger: ctx.trigger },
    ];
    const idOfWrapper = new Map<HTMLElement, string>();
    for (const wrapper of wrappers) {
        const { trigger, popup } = resolveWrapper(wrapper);
        ctx.alias(trigger);
        const key = trigger.getAttribute('data-ui-key');
        if (!key) throw new CollectionError(`${root.localName} submenu trigger requires a non-empty data-ui-key`);
        idOfWrapper.set(wrapper, key);
        const parent = parentOf(wrapper);
        const parentId = parent === root ? '' : (idOfWrapper.get(parent) ?? '');
        const parentDepth = sources.find((s) => s.id === parentId)?.depth ?? 0;
        sources.push({ id: key, depth: parentDepth + 1, parentId, wrapper, popup, trigger });
        attrs.set(key, channelAttrs(wrapper));
    }

    for (const source of sources) {
        const { popup } = source;
        for (const el of owned(popup, '[data-ui-item]')) if (!el.getAttribute('data-ui-key')) ctx.alias(el);
        const scanned = scanCollection(popup, ITEM_SELECTOR, SECTION_SELECTOR, { isDisabled: ctx.isDisabled });
        const levelItems: ItemEntry[] = [];
        const sectionElements = owned(popup, SECTION_SELECTOR);
        const sections: SectionEntry[] = [];
        for (const section of sectionElements) {
            if (section.parentElement?.closest(SECTION_SELECTOR) && popup.contains(section.parentElement.closest(SECTION_SELECTOR))) throw new MenuStructureError('A section cannot be inside another section');
            const key = section.getAttribute('data-ui-key');
            const sectionAttrs = channelAttrs(section);
            const ownsMode = sectionAttrs.mode !== undefined || (key !== null && options.channels[key]?.selectionMode !== undefined);
            if (ownsMode && !key) throw new MenuStructureError('A section with its own selection channel requires a non-empty data-ui-key');
            if (key) {
                claim(key, 'a section');
                attrs.set(key, sectionAttrs);
            }
            const headers = owned(popup, '[data-ui-part="header"]').filter((h) => h.closest(SECTION_SELECTOR) === section);
            if (headers.length > 1) throw new MenuStructureError('A section can have at most one header');
            sections.push({ element: section, key, header: headers[0] ?? null, levelId: source.id });
        }
        const sectionKeyOwner = (el: HTMLElement): SectionEntry | null => {
            const section = el.parentElement?.closest<HTMLElement>(SECTION_SELECTOR);
            return (section && sections.find((s) => s.element === section)) || null;
        };
        const channelFor = (el: HTMLElement): string => {
            const section = sectionKeyOwner(el);
            if (section?.key) {
                const mode = options.channels[section.key]?.selectionMode ?? attrs.get(section.key)?.mode;
                if (mode !== undefined) return section.key;
            }
            return source.id;
        };
        const make = (el: HTMLElement, key: string, textValue: string, disabledHost: boolean, submenu: boolean): ItemEntry => ({
            key,
            element: el,
            textValue,
            disabledHost,
            levelId: source.id,
            depth: source.depth,
            channel: submenu ? source.id : channelFor(el),
            sectionElement: sectionKeyOwner(el)?.element ?? null,
            submenu,
            link: el instanceof HTMLAnchorElement,
            closeAttr: tri(el.getAttribute('data-ui-close-on-select')),
            sectionClose: ((section) => (section?.key ? (options.channels[section.key]?.shouldCloseOnSelect ?? attrs.get(section.key)?.close) : undefined))(sectionKeyOwner(el)),
        });
        for (const entry of scanned) {
            const el = entry.element;
            const native = el instanceof HTMLButtonElement || (el instanceof HTMLAnchorElement && el.hasAttribute('href'));
            if (!native) throw new MenuStructureError(`item "${entry.key}" must be a native button or an a[href] link`);
            checkInteractive(el, entry.key);
            claim(entry.key, 'an item');
            levelItems.push(make(el, entry.key, entry.textValue, entry.disabled, false));
        }
        // Submenu triggers of wrappers whose parent level is this one.
        for (const other of sources) {
            if (other.parentId !== source.id || !other.wrapper) continue;
            const el = other.trigger;
            checkInteractive(el, other.id);
            claim(other.id, 'a submenu trigger');
            const entry = make(el, other.id, textLabel(el), ctx.isDisabled(el), true);
            levelItems.push(entry);
        }
        levelItems.sort((a, b) => (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        for (const entry of levelItems) items.set(entry.key, entry);
        const loadMore = owned(popup, '[data-ui-part="load-more"]');
        const empties = owned(popup, '[data-ui-part="empty"]');
        if (loadMore.length > 1) throw new MenuStructureError('A menu level can have at most one load-more part');
        if (empties.length > 1) throw new MenuStructureError('A menu level can have at most one empty part');
        let loadMoreKey: string | null = null;
        if (loadMore[0]) {
            loadMoreKey = loadMore[0].getAttribute('data-ui-key');
            if (!loadMoreKey) throw new CollectionError(`${root.localName} load-more part requires a non-empty data-ui-key`);
            claim(loadMoreKey, 'a load-more part');
        }
        levels.push({
            id: source.id,
            depth: source.depth,
            parentId: source.parentId,
            popup,
            wrapper: source.wrapper,
            trigger: source.trigger,
            items: levelItems,
            sections,
            loadMore: loadMore[0] ?? null,
            loadMoreKey,
            empty: empties[0] ?? null,
        });
    }
    const byId = new Map(levels.map((level) => [level.id, level]));
    const signature = levels.map((level) => `${level.id}:${level.items.map((i) => i.key).join(',')}`).join('|');
    return { levels, byId, items, attrs, signature };
}

// ------------------------------------------------------------------ pure reads

export function levelOfKey(model: Model, key: string): LevelModel | undefined {
    const item = model.items.get(key);
    return item ? model.byId.get(item.levelId) : undefined;
}

export function isItemDisabled(options: NormalOptions, item: ItemEntry): boolean {
    return item.disabledHost || options.disabledKeys.has(item.key);
}

/** The mode of a channel: option, then attribute, then `none` for a level channel (undefined for a section without one). */
export function channelMode(options: NormalOptions, model: Model, id: string): SelectionMode {
    return channelOf(options, id)?.selectionMode ?? model.attrs.get(id)?.mode ?? 'none';
}

export function channelDisallowEmpty(options: NormalOptions, model: Model, id: string): boolean {
    return channelOf(options, id)?.disallowEmptySelection ?? model.attrs.get(id)?.disallowEmpty ?? false;
}

export function channelClose(options: NormalOptions, model: Model, id: string): boolean | undefined {
    return channelOf(options, id)?.shouldCloseOnSelect ?? model.attrs.get(id)?.close;
}

export function delegateEntries(options: NormalOptions, level: LevelModel): DelegateEntry[] {
    return level.items.map((item) => ({ key: item.key, textValue: item.textValue, disabled: isItemDisabled(options, item) }));
}

/** A delegate with no geometry: first, last, below and above are pure. */
export function pureDelegate(options: NormalOptions, level: LevelModel, direction: 'ltr' | 'rtl') {
    return createListDelegate({
        entries: () => delegateEntries(options, level),
        rect: () => null,
        visible: () => null,
        content: () => null,
        scrollable: () => false,
        layout: 'stack',
        orientation: 'vertical',
        direction: () => direction,
        disabledBehavior: 'all',
    });
}

/** Result of activating `key` in its channel, or null when nothing changes. */
export function selectionAfter(
    options: NormalOptions,
    model: Model,
    selection: Selection,
    key: string,
): { selection: Selection; value: 'all' | string[]; channel: string } | null {
    const item = model.items.get(key);
    if (!item || item.submenu) return null;
    const channel = item.channel;
    const mode = channelMode(options, model, channel);
    if (mode === 'none') return null;
    const channelItems = model.items.size ? Array.from(model.items.values()).filter((i) => i.channel === channel && !i.submenu) : [];
    const order = channelItems.map((i) => i.key);
    const policy: SelectionPolicy = {
        mode,
        behavior: 'toggle',
        disallowEmpty: channelDisallowEmpty(options, model, channel),
        disabledKeys: options.disabledKeys,
    };
    const selectable = (k: string): boolean => {
        const entry = model.items.get(k);
        return !!entry && !entry.submenu && !isItemDisabled(options, entry);
    };
    const result = applySelection(policy, selection, null, key, 'toggle', order, selectable);
    if (!result.changed) return null;
    return { selection: result.selection, value: selectionDetail(result.selection, order), channel };
}

/** Whether `key` is selected under `selection` (a `'all'` selection covers present enabled items). */
export function isSelectedKey(options: NormalOptions, model: Model, selection: Selection, key: string): boolean {
    const item = model.items.get(key);
    if (!item) return false;
    if (selection === 'all') return !item.submenu && !isItemDisabled(options, item);
    return selection.has(key);
}

/** Resolve a channel id for `section` key etc.: exported for the unit cases. */
export function resolveChannel(options: NormalOptions, model: Model, key: string): string | null {
    const item = model.items.get(key);
    return item ? item.channel : null;
}

/** True when the root `trigger` and `popup` parts both exist (for the element's `partsComplete`). */
export function menuPartsComplete(root: HTMLElement): boolean {
    return rootPart(root, 'trigger').length > 0 && rootPart(root, 'popup').length > 0;
}

/** Identities of the structural parts: a change reattaches the element's controller. */
export function menuStructure(root: HTMLElement): readonly unknown[] {
    const list: unknown[] = [rootPart(root, 'trigger')[0] ?? null, rootPart(root, 'popup')[0] ?? null];
    for (const wrapper of findWrappers(root)) {
        list.push(wrapper, wrapper.querySelector('[data-ui-part="trigger"]'), wrapper.querySelector('[data-ui-part="popup"]'));
    }
    return list;
}
