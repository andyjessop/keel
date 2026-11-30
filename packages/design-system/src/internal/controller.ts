/**
 * Attachment ownership shared by every controller: the direct handle shape,
 * instance boundaries, part queries and conditional restoration of the
 * attributes, styles and properties a controller writes.
 */
import { acquire } from './resources';
import { createScope, type Scope } from './scope';

export interface Controller<Options> {
    update: (options: Options) => void;
    refresh: () => void;
    destroy: () => void;
}
export interface Request<T, Reason extends string> {
    value: T;
    reason: Reason;
    originalEvent?: Event;
}
export interface Visibility {
    show: (invoker?: HTMLElement) => void;
    hide: () => void;
}
export type ChangeHandler<T> = ((request: T) => boolean) | ((request: T) => void);

const attachments = new WeakMap<HTMLElement, Set<string>>();

/** True for an element that starts its own component instance boundary. */
export function isInstanceRoot(element: Element): boolean {
    return element.hasAttribute('data-ui-root') || element.localName.startsWith('ui-');
}

/**
 * The nearest instance root that contains `element`, excluding `element` itself.
 * Part queries use this so a nested component's parts never leak to its ancestor.
 */
export function boundaryOf(element: Element, root: Element): Element | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (node === root) return root;
        if (isInstanceRoot(node)) return node;
    }
    return null;
}

/** Descendants of `root` matching `selector` that belong to this instance. */
export function owned<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string): T[] {
    return Array.from(root.querySelectorAll<T>(selector)).filter((el) => boundaryOf(el, root) === root);
}
/** Exactly one owned part, or throw a descriptive error. */
export function part<T extends HTMLElement = HTMLElement>(root: HTMLElement, name: string): T {
    const found = owned<T>(root, `[data-ui-part="${name}"]`);
    if (found.length !== 1 || !found[0])
        throw new Error(`Expected one ${name} part in ${root.localName}, found ${found.length}`);
    return found[0];
}
/** Zero or one owned part. Duplicates throw. */
export function optionalPart<T extends HTMLElement = HTMLElement>(root: HTMLElement, name: string): T | null {
    const found = owned<T>(root, `[data-ui-part="${name}"]`);
    if (found.length > 1) throw new Error(`Expected at most one ${name} part in ${root.localName}`);
    return found[0] ?? null;
}
export function enabled(el: HTMLElement): boolean {
    return !el.matches(':disabled,[disabled],[aria-disabled="true"]');
}
export function unmodified(event: KeyboardEvent): boolean {
    return !event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing;
}
const idCounters = new WeakMap<Document, number>();

/**
 * Generate a document-unique ID `ui-<family>-<n>` for a controller-owned
 * relationship when the host supplied none. Skips IDs already in use. The
 * caller writes it with `life.attr(el, 'id', id)` so destroy removes it.
 */
export function generateId(doc: Document, family: string): string {
    let next = idCounters.get(doc) ?? 0;
    let id: string;
    do {
        next += 1;
        id = `ui-${family}-${next}`;
    } while (doc.getElementById(id));
    idCounters.set(doc, next);
    return id;
}

/**
 * Write controller-owned text only when it differs. Some engines report a
 * mutation for an identical write, which would otherwise wake observers.
 */
export function setText(el: Element, text: string): void {
    if (el.textContent !== text) el.textContent = text;
}
/** Write a controller-owned form value only when it differs. */
export function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLOutputElement | HTMLSelectElement, value: string): void {
    if (el.value !== value) el.value = value;
}

export function requireId(el: HTMLElement): string {
    if (!el.id) throw new Error(`${el.localName} part requires a stable ID`);
    return el.id;
}

interface Written {
    /** null means the attribute or property was absent before the first write. */
    before: string | null;
    beforePriority: string;
    /** The last written value as the engine stored it. */
    last: string | null;
}

export interface LifetimeControls extends Scope {
    /** Write an owned attribute (null removes it). Restored on destroy only if unchanged since. */
    attr: (el: Element, name: string, value: string | null) => void;
    /**
     * Write an owned inline style property. Only functional geometry listed in the
     * family's style ownership table may be written. Restored with its original
     * priority on destroy if the current value still equals the last write.
     */
    style: (el: HTMLElement | SVGElement, property: string, value: string | null) => void;
    /**
     * Restore now, conditionally, the listed style properties on `el` (all
     * properties written on `el` when omitted) and forget them: a property whose
     * current value still equals the last write gets its original value and
     * priority back (or is removed); a newer host value is left alone.
     */
    restoreStyles: (el: HTMLElement | SVGElement, properties?: readonly string[]) => void;
    /** The same rule for attributes. */
    restoreAttrs: (el: Element, names?: readonly string[]) => void;
    /**
     * Own some tokens of a space-separated attribute such as `aria-describedby`
     * or `aria-labelledby`, leaving every other token to the host or another
     * lifetime. After each call the tokens this lifetime contributes are exactly
     * `wanted` (empty entries ignored): owned tokens no longer wanted are removed
     * and new ones appended. A token already present when first wanted belongs to
     * whoever put it there and is never removed by this lifetime. On destroy the
     * owned tokens are removed and nothing else changes; an attribute left with no
     * tokens is removed.
     */
    tokens: (el: Element, name: string, wanted: readonly (string | null | undefined)[]) => void;
    /** Legacy cleanup list. Prefer `defer`. */
    cleanup: Array<() => void>;
}

/**
 * Start an attachment of behaviour `kind` on `root`. The root must be connected
 * and must not already carry the same behaviour.
 */
export function lifetime(root: HTMLElement, kind: string): LifetimeControls {
    if (!root.isConnected) throw new Error(`attach${kind} requires a connected root`);
    const set = attachments.get(root) ?? new Set<string>();
    if (set.has(kind)) throw new Error(`${kind} is already attached`);
    set.add(kind);
    attachments.set(root, set);
    const releaseAttachment = acquire('attachments', kind);
    const scope = createScope(kind, root);
    const attrs = new Map<Element, Map<string, Written>>();
    const styles = new Map<HTMLElement | SVGElement, Map<string, Written>>();
    const owned = new Map<Element, Map<string, Set<string>>>();
    const cleanup: Array<() => void> = [];

    function attr(el: Element, name: string, value: string | null): void {
        if (!scope.alive) return;
        const fields = attrs.get(el) ?? new Map<string, Written>();
        const old = fields.get(name);
        fields.set(name, { before: old ? old.before : el.getAttribute(name), beforePriority: '', last: value });
        attrs.set(el, fields);
        if (el.getAttribute(name) === value) return;
        if (value === null) el.removeAttribute(name);
        else el.setAttribute(name, value);
    }
    function writeTokens(el: Element, name: string, list: readonly string[]): void {
        const value = list.join(' ');
        if (!list.length) {
            if (el.hasAttribute(name)) el.removeAttribute(name);
        } else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    }
    function tokens(el: Element, name: string, wanted: readonly (string | null | undefined)[]): void {
        if (!scope.alive) return;
        const names = owned.get(el) ?? new Map<string, Set<string>>();
        owned.set(el, names);
        const mine = names.get(name) ?? new Set<string>();
        names.set(name, mine);
        const want = [...new Set(wanted.filter((token): token is string => !!token))];
        const current = (el.getAttribute(name) ?? '').split(/\s+/).filter(Boolean);
        const next = current.filter((token) => !mine.has(token) || want.includes(token));
        for (const token of [...mine]) if (!want.includes(token)) mine.delete(token);
        for (const token of want) {
            if (next.includes(token)) continue;
            next.push(token);
            mine.add(token);
        }
        writeTokens(el, name, next);
    }
    function releaseTokens(el: Element): void {
        const names = owned.get(el);
        if (!names) return;
        for (const [name, mine] of names) {
            if (!mine.size) continue;
            const current = (el.getAttribute(name) ?? '').split(/\s+/).filter(Boolean);
            writeTokens(el, name, current.filter((token) => !mine.has(token)));
        }
        owned.delete(el);
    }
    function style(el: HTMLElement | SVGElement, property: string, value: string | null): void {
        if (!scope.alive) return;
        const fields = styles.get(el) ?? new Map<string, Written>();
        const old = fields.get(property);
        const current = el.style.getPropertyValue(property);
        fields.set(property, {
            before: old ? old.before : current === '' ? null : current,
            beforePriority: old ? old.beforePriority : el.style.getPropertyPriority(property),
            last: value,
        });
        styles.set(el, fields);
        if (value === null) el.style.removeProperty(property);
        else el.style.setProperty(property, value);
        // Record what the engine stored: engines re-serialise values (Firefox rounds pixel lengths),
        // and restoration compares against this to detect a newer host write.
        const stored = el.style.getPropertyValue(property);
        const entry = fields.get(property);
        if (entry) entry.last = stored === '' ? null : stored;
        if (el.getAttribute('style') === '') el.removeAttribute('style');
    }
    function restoreAttrsOf(el: Element, names?: readonly string[]): void {
        const fields = attrs.get(el);
        if (!fields) return;
        for (const name of names ?? [...fields.keys()]) {
            const written = fields.get(name);
            if (!written) continue;
            fields.delete(name);
            if (el.getAttribute(name) !== written.last) continue;
            if (written.before === null) el.removeAttribute(name);
            else el.setAttribute(name, written.before);
        }
        if (!fields.size) attrs.delete(el);
    }
    function restoreStylesOf(el: HTMLElement | SVGElement, properties?: readonly string[]): void {
        const fields = styles.get(el);
        if (!fields) return;
        for (const property of properties ?? [...fields.keys()]) {
            const written = fields.get(property);
            if (!written) continue;
            fields.delete(property);
            const now = el.style.getPropertyValue(property);
            if ((now === '' ? null : now) !== written.last) continue;
            if (written.before === null) el.style.removeProperty(property);
            else el.style.setProperty(property, written.before, written.beforePriority);
        }
        if (!fields.size) styles.delete(el);
        if (el.getAttribute('style') === '') el.removeAttribute('style');
    }
    scope.defer(() => {
        for (const fn of cleanup.reverse()) fn();
        cleanup.length = 0;
        for (const el of [...owned.keys()]) releaseTokens(el);
        for (const el of [...attrs.keys()]) restoreAttrsOf(el);
        for (const el of [...styles.keys()]) restoreStylesOf(el);
        set.delete(kind);
        if (!set.size) attachments.delete(root);
        releaseAttachment();
    });
    attr(root, 'data-ui-root', kind);
    return Object.assign(scope, { attr, style, tokens, restoreStyles: restoreStylesOf, restoreAttrs: restoreAttrsOf, cleanup });
}
