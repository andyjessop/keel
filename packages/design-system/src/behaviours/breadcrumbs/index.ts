/**
 * Breadcrumbs: a labelled `<nav>` landmark around an ordered list of crumbs. Each crumb is a native
 * anchor (a link, composed from the link family through `attachLink`) or plain text. The host renders
 * the trail in document order and gives every crumb a stable `data-ui-key`. The controller reads that
 * trail, treats the last crumb as the current location, disables activation for the current crumb and
 * for disabled crumbs, and reports each activation of an enabled crumb as a keyed `ui-action`.
 *
 * Plain markup (no element is needed for a static trail):
 *
 *   <nav data-ui-part="breadcrumbs"><ol>
 *     <li data-ui-part="breadcrumb" data-ui-key="home"><a href="/" data-ui-part="link">Home</a></li>
 *     <li data-ui-part="breadcrumb" data-ui-key="settings"><span data-ui-part="label">Settings</span></li>
 *   </ol></nav>
 *
 * Flat machine `breadcrumbs` (one owner per attachment):
 *   attaching --INIT-->        ready      (reconcile the link handles; commit projects the trail)
 *   ready     --UPDATE-->      ready      (complete snapshot; reconcile; commit)
 *   ready     --REFRESH-->     ready      (scan the DOM; the scan reports OBSERVED)
 *   ready     --OBSERVED-->    ready      (trail changed: commit and reconcile; else ignored)
 *   ready     --ACTIVATE-->    ready      (notify ui-action) [rejected when the crumb is current, disabled or unknown]
 *   any       --DESTROY-->     stopped    (release link handles, observer and lifetime)
 *
 * The `breadcrumbs` owner never acts on a link directly. Each linked crumb has its own `link` owner,
 * which reports its activation back as ACTIVATE and raises the navigation request through a callback.
 *
 * This module has no top-level reference to `window`, `document` or `HTMLElement` and imports no element.
 */
import { type Controller, lifetime, owned, part } from '../../internal/controller';
import { type CollectionItem, scanCollection } from '../../internal/collection';
import { localeOf } from '../../internal/locale';
import { accept, createOwner, defineMachine, ignore, reject } from '../../internal/machine';
import type { PointerKind } from '../../internal/press';
import { projectTokens } from '../../internal/state';
import { attachLink, type LinkHandle, type LinkNavigateRequest, type LinkOptions } from '../link';
import { breadcrumbsLabelFor } from './strings';

/** Why a crumb was activated. Mouse is reported as `pointer`, as in the collection families (D-046). */
export type BreadcrumbActionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';

/** One permitted activation of an enabled crumb, the detail of `ui-action`. */
export interface BreadcrumbActionDetail {
    /** The crumb's `data-ui-key`. */
    readonly key: string;
    readonly reason: BreadcrumbActionReason;
    /** The crumb (`li`) that was activated. */
    readonly element: HTMLElement;
    /** The crumb's `href` attribute, or null when the crumb has no link. */
    readonly href: string | null;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
    /** The click that activated the crumb. */
    readonly originalEvent: MouseEvent;
}

/** A request to navigate client-side from a linked crumb: the link's detail plus the crumb's key and element. */
export interface BreadcrumbNavigateRequest extends LinkNavigateRequest {
    readonly key: string;
    /** The crumb (`li`) whose link was activated. */
    readonly element: HTMLElement;
}

export interface BreadcrumbsOptions {
    /** Disable every crumb's activation, as a group. Default false. */
    disabled?: boolean;
    /** One permitted activation of an enabled crumb. Direct attachment only; the element dispatches `ui-action`. */
    onAction?: (detail: BreadcrumbActionDetail) => void;
    /**
     * Cancelable request to navigate client-side from a linked crumb (the link family's request, decision D-071).
     * Return false to cancel: the native navigation is then prevented. Direct attachment only; the element
     * dispatches `ui-navigate-request`.
     */
    onNavigateRequest?: (detail: BreadcrumbNavigateRequest) => boolean | void;
}

export interface BreadcrumbsHandle extends Controller<BreadcrumbsOptions> {}

interface Normalised {
    readonly disabled: boolean;
    readonly onAction: BreadcrumbsOptions['onAction'];
    readonly onNavigateRequest: BreadcrumbsOptions['onNavigateRequest'];
}

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Breadcrumbs option ${name} must be a boolean`);
    return value === true;
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Breadcrumbs option ${name} must be a function`);
    return value;
}

/** Validate a complete option snapshot and apply the defaults. Throws `TypeError` before anything is touched. */
function normalise(options: BreadcrumbsOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    return {
        disabled: flag('disabled', o['disabled']),
        onAction: callback('onAction', o['onAction'] as BreadcrumbsOptions['onAction']),
        onNavigateRequest: callback('onNavigateRequest', o['onNavigateRequest'] as BreadcrumbsOptions['onNavigateRequest']),
    };
}

/** One crumb as the controller sees it right now: its item, its content part and its host-marked disabled state. */
interface Crumb {
    readonly key: string;
    /** The `li` with `data-ui-part="breadcrumb"`. */
    readonly element: HTMLElement;
    /** The crumb's `link` part (an anchor, or an element with the link role) or its `label` part (text). */
    readonly content: HTMLElement;
    readonly link: boolean;
    /** Native disabled, aria-disabled="true" or data-ui-disabled on the crumb, as the host wrote it. */
    readonly disabled: boolean;
}

interface Trail {
    readonly crumbs: readonly Crumb[];
}

/**
 * Read the trail in document order. Throws CollectionError for a missing or duplicate key, and a plain Error for a
 * crumb that does not have exactly one `link` or `label` part.
 */
function scanTrail(nav: HTMLElement): Trail {
    const items: readonly CollectionItem[] = scanCollection(nav, '[data-ui-part="breadcrumb"]');
    return {
        crumbs: items.map((item) => {
            const parts = owned<HTMLElement>(item.element, '[data-ui-part="link"], [data-ui-part="label"]');
            const content = parts[0];
            if (parts.length !== 1 || !content) {
                throw new Error(`Breadcrumb "${item.key}" needs exactly one link or label part, found ${parts.length}`);
            }
            return {
                key: item.key,
                element: item.element,
                content,
                link: content.getAttribute('data-ui-part') === 'link',
                disabled: item.disabled,
            };
        }),
    };
}

function sameTrail(a: Trail, b: Trail): boolean {
    return (
        a.crumbs.length === b.crumbs.length &&
        a.crumbs.every((crumb, index) => {
            const other = b.crumbs[index];
            return (
                other !== undefined &&
                crumb.key === other.key &&
                crumb.element === other.element &&
                crumb.content === other.content &&
                crumb.disabled === other.disabled
            );
        })
    );
}

/** The last crumb is the current location (Breadcrumb.tsx:142, `node.nextKey == null`). */
function isCurrent(trail: Trail, key: string): boolean {
    return trail.crumbs[trail.crumbs.length - 1]?.key === key;
}

/** A crumb refuses activation when the group is disabled, the crumb is disabled, or it is the current location (Breadcrumb.tsx:146). */
function refusesActivation(context: Context, crumb: Crumb): boolean {
    return context.options.disabled || crumb.disabled || isCurrent(context.trail, crumb.key);
}

function reasonOf(pointerType: PointerKind): BreadcrumbActionReason {
    return pointerType === 'mouse' ? 'pointer' : pointerType;
}

/** The per-link record the controller keeps: the crumb the anchor currently belongs to, and the link's last disabled state. */
interface LinkRecord {
    key: string;
    element: HTMLElement;
    disabled: boolean;
    handle: LinkHandle | undefined;
}

type State = 'attaching' | 'ready' | 'stopped';
interface Context {
    readonly options: Normalised;
    readonly trail: Trail;
}
type Event =
    | { type: 'INIT' }
    | { type: 'UPDATE'; options: Normalised }
    | { type: 'REFRESH' }
    | { type: 'OBSERVED'; trail: Trail }
    | { type: 'ACTIVATE'; key: string; pointerType: PointerKind; originalEvent: MouseEvent }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'reconcile' }
    | { type: 'scan' }
    | { type: 'notifyAction'; crumb: Crumb; pointerType: PointerKind; originalEvent: MouseEvent }
    | { type: 'release' };

const breadcrumbsMachine = defineMachine<State, Context, Event, Effect>({
    id: 'breadcrumbs',
    states: ['attaching', 'ready', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', s.context, { type: 'release' }),
    },
    on: {
        attaching: {
            INIT: (s) => accept('ready', s.context, { type: 'reconcile' }),
        },
        ready: {
            UPDATE: (s, e) => accept('ready', { ...s.context, options: e.options }, { type: 'reconcile' }),
            REFRESH: (s) => accept('ready', s.context, { type: 'scan' }),
            OBSERVED: (s, e) =>
                sameTrail(s.context.trail, e.trail)
                    ? ignore(s, 'unchanged')
                    : accept('ready', { ...s.context, trail: e.trail }, { type: 'reconcile' }),
            ACTIVATE: (s, e) => {
                const crumb = s.context.trail.crumbs.find((candidate) => candidate.key === e.key);
                if (!crumb) return reject(s, 'unknown crumb');
                if (refusesActivation(s.context, crumb)) return reject(s, 'disabled or current');
                return accept('ready', s.context, {
                    type: 'notifyAction',
                    crumb,
                    pointerType: e.pointerType,
                    originalEvent: e.originalEvent,
                });
            },
        },
        stopped: {
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

/**
 * Attach breadcrumbs behaviour. `root` is the navigation part itself (a `<nav>` marked `data-ui-part="breadcrumbs"`),
 * or a wrapper that owns exactly one such part.
 */
export function attachBreadcrumbs(root: HTMLElement, initial: BreadcrumbsOptions = {}): BreadcrumbsHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'breadcrumbs');
    let nav: HTMLElement;
    let trail: Trail;
    try {
        nav = root.getAttribute('data-ui-part') === 'breadcrumbs' ? root : part(root, 'breadcrumbs');
        trail = scanTrail(nav);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    let open = true;
    /** Link handles, keyed by the anchor each one owns. */
    const links = new Map<HTMLElement, LinkRecord>();
    /** The crumbs whose `aria-current` and tokens this attachment wrote, with the content part of each. */
    const projected = new Map<HTMLElement, HTMLElement>();

    // The landmark is named by the host, or else by the default label for its locale (useBreadcrumbs.ts:30-38:
    // `ariaLabel || strings.format('breadcrumbs')`). A non-empty host label always wins.
    if (!nav.getAttribute('aria-label')) life.attr(nav, 'aria-label', breadcrumbsLabelFor(localeOf(nav)));

    function project(context: Context): void {
        const { crumbs } = context.trail;
        const last = crumbs.length - 1;
        const present = new Set<HTMLElement>();
        crumbs.forEach((crumb, index) => {
            present.add(crumb.element);
            projected.set(crumb.element, crumb.content);
            const current = index === last;
            // Only the last crumb carries aria-current. A host value on any other crumb is removed for as long as
            // this attachment lives and restored on destroy (Breadcrumb.tsx:145 gives non-current crumbs none).
            life.attr(crumb.content, 'aria-current', current ? 'page' : null);
            projectTokens(life, crumb.element, [
                current && 'current',
                (context.options.disabled || crumb.disabled || current) && 'disabled',
            ]);
        });
        for (const [element, content] of [...projected]) {
            if (present.has(element)) continue;
            projected.delete(element);
            life.restoreAttrs(content, ['aria-current']);
            projectTokens(life, element, []);
        }
    }

    function linkOptions(record: LinkRecord): LinkOptions {
        return {
            disabled: record.disabled,
            onAction: (detail) => {
                if (open && owner.alive) {
                    owner.send({ type: 'ACTIVATE', key: record.key, pointerType: detail.pointerType, originalEvent: detail.originalEvent });
                }
            },
            // The link's own request is cancelled by a `false` return. Breadcrumbs adds the crumb's key and element.
            onNavigateRequest: (detail) => {
                const callbackFor = owner.snapshot.context.options.onNavigateRequest;
                if (!callbackFor) return true;
                return callbackFor({ ...detail, key: record.key, element: record.element }) !== false;
            },
        };
    }

    /** Attach, update or release one link handle for each linked crumb. The anchor identifies the handle. */
    function reconcile(context: Context): void {
        const wanted = new Map<HTMLElement, Crumb>();
        for (const crumb of context.trail.crumbs) if (crumb.link) wanted.set(crumb.content, crumb);
        for (const [anchor, record] of [...links]) {
            if (wanted.has(anchor)) continue;
            links.delete(anchor);
            record.handle?.destroy();
        }
        for (const [anchor, crumb] of wanted) {
            const disabled = refusesActivation(context, crumb);
            const existing = links.get(anchor);
            if (!existing) {
                const record: LinkRecord = { key: crumb.key, element: crumb.element, disabled, handle: undefined };
                links.set(anchor, record);
                record.handle = attachLink(anchor, linkOptions(record));
                continue;
            }
            existing.key = crumb.key;
            existing.element = crumb.element;
            if (existing.disabled !== disabled) {
                existing.disabled = disabled;
                existing.handle?.update(linkOptions(existing));
            }
        }
    }

    function notifyAction(effect: Extract<Effect, { type: 'notifyAction' }>, options: Normalised): void {
        const { crumb, pointerType, originalEvent } = effect;
        options.onAction?.({
            key: crumb.key,
            reason: reasonOf(pointerType),
            element: crumb.element,
            href: crumb.link ? crumb.content.getAttribute('href') : null,
            shiftKey: originalEvent.shiftKey,
            ctrlKey: originalEvent.ctrlKey,
            metaKey: originalEvent.metaKey,
            altKey: originalEvent.altKey,
            originalEvent,
        });
    }

    const owner = createOwner(
        breadcrumbsMachine,
        { state: 'attaching', context: { options: first, trail } },
        {
            owner: 'breadcrumbs',
            commit(next) {
                if (next.state === 'stopped') return;
                project(next.context);
            },
            run(effect, self) {
                switch (effect.type) {
                    case 'reconcile':
                        reconcile(self.snapshot.context);
                        return;
                    case 'scan':
                        self.send({ type: 'OBSERVED', trail: scanTrail(nav) });
                        return;
                    case 'notifyAction':
                        notifyAction(effect, self.snapshot.context.options);
                        return;
                    case 'release':
                        open = false;
                        for (const record of links.values()) record.handle?.destroy();
                        links.clear();
                        self.stop();
                        life.destroy();
                        return;
                    default:
                        return;
                }
            },
        },
    );

    // A host that renders the trail again (a new crumb, a removed one, a changed href or aria-current, a
    // disabled crumb) reaches the owner here. The controller's own writes never match this filter in a way
    // that changes state: an unchanged trail is ignored. Focus is never moved from here.
    const observer = new MutationObserver(() => {
        if (owner.alive) owner.send({ type: 'REFRESH' });
    });
    observer.observe(nav, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['aria-current', 'aria-disabled', 'data-ui-disabled', 'disabled', 'data-ui-key', 'data-ui-part', 'href'],
    });
    life.observe(observer);

    owner.send({ type: 'INIT' });

    return {
        update(options) {
            if (!owner.alive) return;
            owner.send({ type: 'UPDATE', options: normalise(options) });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH' });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
