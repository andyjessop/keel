/**
 * Toolbar (`ui-toolbar`): a container whose arrow keys move focus among the
 * focusable controls inside it. The toolbar owns only that navigation. It writes
 * no tabindex, changes no child value, and never handles a child's own keys.
 *
 * Source: react-aria `useToolbar.ts` and `Toolbar.tsx` (pinned aadf9e27). The
 * behaviour is the source's: arrows move through every focusable descendant in
 * document order, without wrapping (`useToolbar.ts` 77-122). Tab sends focus to
 * the first or last descendant and lets the browser leave (96-107). Focus that
 * comes back from outside by keyboard returns to the last item that had focus
 * (124-146). A toolbar nested in another toolbar gets role `group` and no keys
 * (60-66, 155-157). The differences are listed in `docs/implementation/contracts/toolbar.md`.
 *
 * Two owners would be the usual split, but this family has one: focus is either
 * inside the toolbar or not, and everything else (the orientation, the nested
 * flag, the restore target) is context. The machine decides; the listeners read
 * the DOM and send observations. This module is importable without a DOM.
 */
import { lifetime, type LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Step } from '../../internal/machine';
import { observeModality } from '../../internal/modality';
import { directionOf } from '../../internal/navigation';
import { projectExtension } from '../../internal/state';

export type ToolbarOrientation = 'horizontal' | 'vertical';

export interface ToolbarOptions {
    /** `horizontal` (default) or `vertical`. Selects the arrow keys and `aria-orientation`. */
    readonly orientation?: ToolbarOrientation;
}

export interface ToolbarHandle {
    /** Replace the complete option snapshot. An omitted orientation is `horizontal`. */
    update: (options: ToolbarOptions) => void;
    /** Re-read whether the toolbar is nested in another toolbar, and project the role again. */
    refresh: () => void;
    /** Release everything this attachment owns. Idempotent. */
    destroy: () => void;
}

// ---------------------------------------------------------------------------
// Focus candidates: the source's focusable test (`utils/isFocusable.ts`, 17-46).
// ---------------------------------------------------------------------------

/** The source's focusable selector, built the same way: each native entry excludes hidden elements. */
const NATIVE_FOCUSABLE = [
    'input:not([disabled]):not([type=hidden])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'button:not([disabled])',
    'a[href]',
    'area[href]',
    'summary',
    'iframe',
    'object',
    'embed',
    'audio[controls]',
    'video[controls]',
    '[contenteditable]:not([contenteditable^="false"])',
    'permission',
];
const FOCUSABLE_SELECTOR = `${NATIVE_FOCUSABLE.join(':not([hidden]),')},[tabindex]:not([disabled]):not([hidden])`;

function isInert(element: Element): boolean {
    for (let node: Element | null = element; node; node = node.parentElement) {
        if ((node as HTMLElement).inert === true) return true;
    }
    return false;
}

/** Visible in the rendering sense (`checkVisibility`), as the source's `isElementVisible` uses it when available. */
function isVisible(element: Element): boolean {
    if (typeof element.checkVisibility === 'function') return element.checkVisibility({ visibilityProperty: true });
    return element.getClientRects().length > 0;
}

function isFocusable(element: Element): boolean {
    return element.matches(FOCUSABLE_SELECTOR) && !isInert(element) && isVisible(element);
}

/**
 * A tree walker over the focusable descendants of `root`, in document order. Descendants of
 * non-focusable elements are still visited (`FILTER_SKIP`), as the source's walker does.
 */
function candidateWalker(root: HTMLElement): TreeWalker {
    return root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
        acceptNode: (node) => (isFocusable(node as Element) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
    });
}

function allCandidates(root: HTMLElement): HTMLElement[] {
    const walker = candidateWalker(root);
    const found: HTMLElement[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) found.push(node as HTMLElement);
    return found;
}

/**
 * The next (or previous) candidate from `from`, as the source's `focusNext` and `focusPrevious`
 * compute it (`FocusScope.tsx` 960-1010). When `from` is not inside the root, forward starts at
 * the first candidate and backward at the last. There is no wrapping.
 */
function neighbour(root: HTMLElement, from: Element, forward: boolean): HTMLElement | null {
    const inside = root.contains(from);
    if (forward) {
        const walker = candidateWalker(root);
        if (inside) walker.currentNode = from;
        return walker.nextNode() as HTMLElement | null;
    }
    if (!inside) return allCandidates(root).at(-1) ?? null;
    const walker = candidateWalker(root);
    walker.currentNode = from;
    return walker.previousNode() as HTMLElement | null;
}

function edgeCandidate(root: HTMLElement, last: boolean): HTMLElement | null {
    if (last) return allCandidates(root).at(-1) ?? null;
    return candidateWalker(root).nextNode() as HTMLElement | null;
}

/**
 * The candidate that takes over when the focused element was removed. The removal record keeps
 * the siblings the removed node sat between. The next candidate after that point wins, as the
 * source's "next focusable" would; if nothing follows, the one before it is used.
 */
function successor(root: HTMLElement, record: MutationRecord): HTMLElement | null {
    const candidates = allCandidates(root);
    const next = record.nextSibling;
    if (next && root.contains(next)) {
        const found = candidates.find((c) => c === next || (next.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
        if (found) return found;
    }
    const previous = record.previousSibling;
    if (previous && root.contains(previous)) {
        for (let i = candidates.length - 1; i >= 0; i--) {
            const c = candidates[i] as HTMLElement;
            if (c === previous || previous.contains(c)) return c;
            const position = previous.compareDocumentPosition(c);
            if ((position & Node.DOCUMENT_POSITION_PRECEDING) !== 0 && (position & Node.DOCUMENT_POSITION_CONTAINS) === 0) return c;
        }
    }
    return candidates[0] ?? null;
}

// ---------------------------------------------------------------------------
// Keys: which key means what, and which keys a text field keeps.
// ---------------------------------------------------------------------------

type Intent = { readonly kind: 'step'; readonly forward: boolean } | { readonly kind: 'edge'; readonly last: boolean };

/**
 * The toolbar's meaning of a key. Horizontal toolbars use Left and Right, reversed in RTL
 * (`useToolbar.ts` 68 and 78-95). Vertical toolbars use Up and Down. Tab goes to an edge.
 * Home and End are not toolbar keys in the source, so they are not handled here either.
 */
function intentOf(event: KeyboardEvent, orientation: ToolbarOrientation, rtl: boolean): Intent | null {
    if (event.key === 'Tab') return { kind: 'edge', last: !event.shiftKey };
    if (orientation === 'horizontal' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        const right = event.key === 'ArrowRight';
        return { kind: 'step', forward: right !== rtl };
    }
    if (orientation === 'vertical' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        return { kind: 'step', forward: event.key === 'ArrowDown' };
    }
    return null;
}

/** Input types that hold editable text. Other input types take the toolbar's keys, as in the source. */
const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number']);

/**
 * Keys that the focused text field keeps for its own editing. Left and Right always move the caret
 * in a text field. Up and Down are kept by a textarea, a contenteditable region and a number field,
 * where they edit the text or the value. A single-line text field lets them through to the toolbar.
 * This is a Keel difference from the source (see the contract); the brief requires it.
 */
function fieldKeepsKey(target: Element, key: string): boolean {
    const multiline = target instanceof HTMLTextAreaElement || (target as HTMLElement).isContentEditable === true;
    const textual = multiline || (target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type));
    if (!textual) return false;
    if (key === 'ArrowLeft' || key === 'ArrowRight') return true;
    return multiline || (target instanceof HTMLInputElement && target.type === 'number');
}

function isNested(root: HTMLElement): boolean {
    return !!root.parentElement?.closest('[role="toolbar"]');
}

// ---------------------------------------------------------------------------
// The owner: focus inside or outside, the last focused item, and the decision for each key.
// ---------------------------------------------------------------------------

type State = 'unfocused' | 'focused' | 'stopped';

interface Context {
    readonly orientation: ToolbarOrientation;
    /** False while nested in another toolbar: no focus tracking and no keys. */
    readonly active: boolean;
    /** The element that holds focus inside the toolbar, or null. */
    readonly focused: Element | null;
    /** The last element focus left from, restored on a keyboard return. An element reference. */
    readonly last: Element | null;
    /**
     * Focus was dropped to nowhere (no related target). That is either a click on the page or the
     * removal of the focused element, which some engines report as a focusout while the element is
     * still connected. It stays pending until a later task checks which it was. `after` and `before`
     * are the candidates either side of the element, taken while it was still in the tree.
     */
    readonly pending: { readonly element: Element; readonly after: Element | null; readonly before: Element | null } | null;
}

type Event =
    | { readonly type: 'OPTIONS'; readonly orientation: ToolbarOrientation }
    | { readonly type: 'REFRESH'; readonly active: boolean }
    | { readonly type: 'FOCUS_IN'; readonly element: Element; readonly restore: Element | null }
    | {
          readonly type: 'FOCUS_OUT';
          readonly toInside: boolean;
          readonly related: boolean;
          readonly element: Element;
          readonly after: Element | null;
          readonly before: Element | null;
      }
    | { readonly type: 'SETTLE'; readonly connected: boolean; readonly neighbour: Element | null }
    | { readonly type: 'KEY'; readonly target: Element; readonly intent: Intent; readonly element: Element | null; readonly event: KeyboardEvent }
    | { readonly type: 'RECOVER'; readonly neighbour: Element | null }
    | { readonly type: 'DESTROY' };

type Effect =
    | { readonly type: 'focus'; readonly element: Element; readonly scroll: boolean }
    | { readonly type: 'consume'; readonly event: KeyboardEvent }
    | { readonly type: 'settle' };

function focusEffect(element: Element, scroll: boolean): Effect[] {
    return [{ type: 'focus', element, scroll }];
}

/** A key the toolbar handles: move focus (or find nothing at the edge), then stop the key here. */
function keyStep(snapshot: { state: State; context: Context }, event: Extract<Event, { type: 'KEY' }>) {
    const { context, state } = snapshot;
    if (event.intent.kind === 'edge') {
        // The source records the Tab origin and moves focus to the edge, then lets the browser leave.
        const move = event.element && event.element !== event.target ? focusEffect(event.element, false) : [];
        return accept(state, { ...context, last: event.target }, ...move);
    }
    const move = event.element ? focusEffect(event.element, true) : [];
    return accept(state, context, ...move, { type: 'consume', event: event.event });
}

/** Focus left the toolbar: the origin is recorded only if none is held (source onBlur, lines 126-130). */
function leave(s: { readonly context: Context }, element: Element): Step<State, Context, Effect> {
    return accept('unfocused', { ...s.context, focused: null, pending: null, last: s.context.last ?? element });
}

const toolbarMachine = defineMachine<State, Context, Event, Effect>({
    id: 'toolbar',
    states: ['unfocused', 'focused', 'stopped'],
    any: {
        OPTIONS: (s, e) => (s.state === 'stopped' ? ignore(s, 'stopped') : accept(s.state, { ...s.context, orientation: e.orientation })),
        REFRESH: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            if (!e.active) return accept('unfocused', { ...s.context, active: false, focused: null, last: null });
            return accept(s.state, { ...s.context, active: true });
        },
        DESTROY: (s) => accept('stopped', { ...s.context, focused: null, last: null }),
    },
    on: {
        unfocused: {
            FOCUS_IN: (s, e) => {
                // Entering from outside: the last-focused item is restored only for keyboard entry (`useToolbar.ts` 135-146).
                const move = e.restore ? focusEffect(e.restore, false) : [];
                return accept('focused', { ...s.context, focused: e.element, last: null }, ...move);
            },
            FOCUS_OUT: (s) => ignore(s, 'focus is not inside the toolbar'),
            KEY: keyStep,
            RECOVER: (s) => ignore(s, 'focus is not inside the toolbar'),
            SETTLE: (s) => ignore(s, 'no focus loss is pending'),
        },
        focused: {
            FOCUS_IN: (s, e) => accept('focused', { ...s.context, focused: e.element, pending: null }),
            FOCUS_OUT: (s, e) => {
                if (e.toInside) return ignore(s, 'internal move');
                if (e.related) return leave(s, e.element);
                // Focus went nowhere: a click on the page, or a removal the browser reports before it happens.
                return accept(
                    'focused',
                    { ...s.context, pending: { element: e.element, after: e.after, before: e.before } },
                    { type: 'settle' },
                );
            },
            KEY: keyStep,
            RECOVER: (s, e) => {
                if (!e.neighbour) return accept('unfocused', { ...s.context, focused: null, pending: null });
                return accept('focused', { ...s.context, focused: e.neighbour, pending: null }, ...focusEffect(e.neighbour, false));
            },
            SETTLE: (s, e) => {
                const pending = s.context.pending;
                if (!pending) return ignore(s, 'no focus loss is pending');
                if (e.connected) return leave(s, pending.element);
                // The element was removed: focus goes to the candidate that followed it, or else the one before it.
                if (!e.neighbour) return accept('unfocused', { ...s.context, focused: null, pending: null });
                return accept('focused', { ...s.context, focused: e.neighbour, pending: null }, ...focusEffect(e.neighbour, false));
            },
        },
    },
});

// ---------------------------------------------------------------------------
// Effects and the scroll of a partly visible target.
// ---------------------------------------------------------------------------

function moved(before: DOMRect, after: DOMRect): boolean {
    return Math.abs(before.left - after.left) > 1 || Math.abs(before.top - after.top) > 1;
}

/**
 * Bring a focused target into view, as the source's `scrollIntoViewport` does (`scrollIntoView.ts`
 * 170-195). The normal branch scrolls the nearest edge and then centres the toolbar if the target
 * moved. A document with `overflow: hidden` (a scroll lock) takes a different branch: only the
 * scrolling ancestors inside the toolbar move, so the locked page does not.
 */
function scrollIntoViewport(target: HTMLElement, toolbar: HTMLElement): void {
    if (!target.isConnected) return;
    const doc = target.ownerDocument;
    const rootElement = doc.scrollingElement ?? doc.documentElement;
    const locked = doc.defaultView?.getComputedStyle(rootElement).overflow === 'hidden';
    const before = target.getBoundingClientRect();
    if (!locked) {
        target.scrollIntoView?.({ block: 'nearest' });
        if (moved(before, target.getBoundingClientRect())) {
            toolbar.scrollIntoView?.({ block: 'center', inline: 'center' });
            target.scrollIntoView?.({ block: 'nearest' });
        }
        return;
    }
    for (let node = target.parentElement; node && node !== rootElement; node = node.parentElement) {
        const style = doc.defaultView?.getComputedStyle(node);
        if (!style || !/(auto|scroll)/.test(`${style.overflowX} ${style.overflowY}`)) continue;
        revealWithin(node, target);
    }
}

/** Move a scroll container by the least amount that shows `target` inside it. */
function revealWithin(container: HTMLElement, target: HTMLElement): void {
    const frame = container.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    if (item.top < frame.top) container.scrollTop -= frame.top - item.top;
    else if (item.bottom > frame.bottom) container.scrollTop += item.bottom - frame.bottom;
    if (item.left < frame.left) container.scrollLeft -= frame.left - item.left;
    else if (item.right > frame.right) container.scrollLeft += item.right - frame.right;
}

function checkOptions(value: unknown): ToolbarOptions {
    if (typeof value !== 'object' || value === null) throw new TypeError('toolbar options must be an object');
    const orientation = (value as { orientation?: unknown }).orientation;
    if (orientation !== undefined && orientation !== 'horizontal' && orientation !== 'vertical')
        throw new TypeError(`toolbar orientation must be horizontal or vertical, not ${String(orientation)}`);
    return { orientation: orientation as ToolbarOrientation | undefined };
}

/**
 * Attach the toolbar controller to `root`. The root is any element; the element form `ui-toolbar`
 * uses this same function. The attachment owns the role, `aria-orientation` and the orientation
 * state extension, and restores them on destroy.
 */
export function attachToolbar(root: HTMLElement, initial: ToolbarOptions = {}): ToolbarHandle {
    const options = checkOptions(initial);
    const life: LifetimeControls = lifetime(root, 'toolbar');
    try {
        const doc = root.ownerDocument;
        const modality = observeModality(life, doc);
        const project = (next: { readonly state: State; readonly context: Context }): void => {
            if (next.state === 'stopped') return;
            life.attr(root, 'role', next.context.active ? 'toolbar' : 'group');
            life.attr(root, 'aria-orientation', next.context.orientation);
            projectExtension(life, root, 'data-ui-orientation', next.context.orientation);
        };
        const run = (effect: Effect, owner: MachineOwner<State, Context, Event>): void => {
            if (effect.type === 'consume') {
                effect.event.preventDefault();
                effect.event.stopPropagation();
                return;
            }
            if (effect.type === 'settle') {
                // A later task (counted by the lifetime): by then a removal has completed, and a click on the page has removed nothing.
                life.task(() => settle(owner));
                return;
            }
            (effect.element as HTMLElement).focus?.();
            if (effect.scroll) scrollIntoViewport(effect.element as HTMLElement, root);
        };
        const settle = (owner: MachineOwner<State, Context, Event>): void => {
            const pending = owner.snapshot.context.pending;
            if (!pending) return;
            const connected = pending.element.isConnected;
            const neighbour = connected || !root.isConnected
                ? null
                : [pending.after, pending.before].find((c): c is Element => c !== null && root.contains(c)) ?? null;
            owner.send({ type: 'SETTLE', connected, neighbour });
        };
        const machine: MachineOwner<State, Context, Event> = createOwner(
            toolbarMachine,
            {
                state: 'unfocused',
                context: {
                    orientation: options.orientation ?? 'horizontal',
                    active: !isNested(root),
                    focused: null,
                    last: null,
                    pending: null,
                },
            },
            { owner: 'toolbar', commit: project, run },
        );
        project(machine.snapshot);
        life.defer(() => machine.stop());

        life.listen(
            root,
            'keydown',
            (raw) => {
                const event = raw as KeyboardEvent;
                const target = event.target;
                if (!(target instanceof Element) || !root.contains(target)) return;
                const { orientation, active } = machine.snapshot.context;
                if (!active) return;
                const intent = intentOf(event, orientation, directionOf(root) === 'rtl');
                if (!intent) return;
                // A text field keeps its own editing keys, so the toolbar lets them through untouched.
                if (intent.kind === 'step' && fieldKeepsKey(target, event.key)) return;
                const element =
                    intent.kind === 'edge' ? edgeCandidate(root, intent.last) : neighbour(root, target, intent.forward);
                machine.send({ type: 'KEY', target, intent, element, event });
            },
            true,
        );
        life.listen(root, 'focusin', (raw) => {
            const { active, last } = machine.snapshot.context;
            const target = (raw as FocusEvent).target;
            if (!active || !(target instanceof Element)) return;
            const related = (raw as FocusEvent).relatedTarget as Node | null;
            const fromInside = related !== null && root.contains(related);
            // Restore the last-focused item only for a keyboard entry from outside (source 141).
            const restore = !fromInside && modality() === 'keyboard' && last && root.contains(last) ? last : null;
            machine.send({ type: 'FOCUS_IN', element: target, restore });
        });
        life.listen(root, 'focusout', (raw) => {
            const target = (raw as FocusEvent).target;
            if (!machine.snapshot.context.active || !(target instanceof Element)) return;
            const related = (raw as FocusEvent).relatedTarget as Node | null;
            // Read the neighbours now, while the element may still be in the tree.
            const dropped = related === null;
            machine.send({
                type: 'FOCUS_OUT',
                toInside: related !== null && root.contains(related),
                related: related !== null,
                element: target,
                after: dropped ? neighbour(root, target, true) : null,
                before: dropped ? neighbour(root, target, false) : null,
            });
        });

        // A focused child that is removed leaves no focusout in some engines, so the observer decides.
        // The focus owner recovers focus to the successor the removal left behind, and never to the removed node.
        const observer = new MutationObserver((records) => {
            const focused = machine.snapshot.context.focused;
            if (!focused || root.contains(focused) || root.contains(doc.activeElement)) return;
            const record = records.find((r) => [...r.removedNodes].some((n) => n === focused || n.contains(focused)));
            const next = record ? successor(root, record) : null;
            machine.send({ type: 'RECOVER', neighbour: next });
        });
        observer.observe(root, { childList: true, subtree: true });
        life.observe(observer);

        return buildHandle(life, root, machine);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
}

function buildHandle(life: LifetimeControls, root: HTMLElement, machine: MachineOwner<State, Context, Event>): ToolbarHandle {
    let destroyed = false;
    return {
        update(next) {
            const { orientation } = checkOptions(next);
            machine.send({ type: 'OPTIONS', orientation: orientation ?? 'horizontal' });
        },
        refresh() {
            machine.send({ type: 'REFRESH', active: !isNested(root) });
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            machine.send({ type: 'DESTROY' });
            life.destroy();
        },
    };
}
