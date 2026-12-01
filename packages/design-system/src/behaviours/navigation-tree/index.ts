/**
 * The navigation tree controller (contract `docs/implementation/contracts/navigation-tree.md`).
 *
 * A navigation tree is a tree whose rows hold links. It composes two controllers that already exist
 * and does not copy either one: `attachTree` (rows, expansion, the tab-mode keyboard model and the roving
 * stop) and `attachLink` (each navigable anchor, press phases and the D-071 navigation request). This
 * controller adds what the source's `NavigationTree` adds on top of `Tree`: the route match (which row is
 * current), the ancestor markers of that row, the move of the roving stop to the current row, the reveal of
 * the current row inside the tree's own scroll container, and a branch toggle when a link-less link in a
 * branch is pressed (NavigationTree.tsx 444).
 *
 * One flat `defineMachine` owner (`navigation-tree`) runs every accepted change: `attaching`, `ready` and
 * `stopped`. Its commit projects the accepted state onto the DOM. A MutationObserver reports structural
 * changes as events, and the owner decides what to re-read. The tree's own machine keeps keys, focus and
 * expansion; this owner never duplicates those transitions.
 *
 * Owned writes, all through the lifetime and all restored on destroy: `aria-current="page"` on the current
 * link, `data-ui-focus-mode="child"` on a row that has an href, `data-ui-arrow-navigation` on every row,
 * and the `data-ui-current-ancestor` extension on ancestor rows.
 */
import { type ChangeHandler, type Controller, boundaryOf, lifetime, owned } from '../../internal/controller';
import { directionOf } from '../../internal/navigation';
import { accept, createOwner, defineMachine, ignore } from '../../internal/machine';
import { projectExtension } from '../../internal/state';
import { attachLink, hasDestination, type LinkHandle, type LinkNavigateRequest } from '../link';
import {
    attachTree,
    type TreeExpansionChange,
    type TreeExpansionRequest,
    type TreeHandle,
    type TreeOptions,
} from '../tree';

export type NavigationTreeNavigateRequest = LinkNavigateRequest;

export interface NavigationTreeOptions {
    /** The route the host is on. A row whose link `href` equals it is current. `null` or absent marks nothing. */
    selectedRoute?: string | null;
    /** Controlled expansion, fixed for the attachment. Independent of the route. */
    expandedKeys?: readonly string[];
    defaultExpandedKeys?: readonly string[];
    /** Cancelable expansion request, as the tree raises it. */
    onExpandedChange?: ChangeHandler<TreeExpansionRequest>;
    /** Non-cancelable notice after an accepted, uncontrolled expansion change. */
    onExpandedCommit?: (change: TreeExpansionChange) => void;
    /**
     * Cancelable request to navigate client-side after an enabled link activation the native anchor would navigate. Return false to
     * cancel: the link controller then prevents the native navigation. Direct attachment only; the element dispatches
     * `ui-navigate-request` on the link.
     */
    onNavigateRequest?: (request: NavigationTreeNavigateRequest, link: HTMLElement) => boolean | void;
}

export interface NavigationTreeHandle extends Controller<NavigationTreeOptions> {
    /** The expanded keys in the order the tree holds them. */
    readonly expandedKeys: string[];
}

const ITEM = '[data-ui-part="item"]';
const LINK = '[data-ui-part="link"]';
const GROUP = '[data-ui-part="group"]';
const TOGGLE = '[data-ui-part="toggle"]';
/** The controls a press on a row body must not treat as a row press. A subset of the tree's own INTERACTIVE selector. */
const CONTROL = 'a[href], button, input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="textbox"]';

type State = 'attaching' | 'ready' | 'stopped';

interface Normalised {
    readonly route: string | null;
    readonly onNavigateRequest: NavigationTreeOptions['onNavigateRequest'];
}

interface Context {
    readonly options: Normalised;
}

type Event = { type: 'INIT' } | { type: 'UPDATE'; options: Normalised } | { type: 'STRUCTURE' } | { type: 'EXPANDED' } | { type: 'DESTROY' };

const navigationTreeMachine = defineMachine<State, Context, Event, never>({
    id: 'navigation-tree',
    states: ['attaching', 'ready', 'stopped'],
    any: {
        DESTROY: (s) => (s.state === 'stopped' ? ignore(s, 'stopped') : accept<State, Context, never>('stopped', s.context)),
    },
    on: {
        attaching: {
            INIT: (s) => accept<State, Context, never>('ready', s.context),
        },
        ready: {
            UPDATE: (s, e) => accept<State, Context, never>('ready', { ...s.context, options: e.options }),
            STRUCTURE: (s) => accept<State, Context, never>('ready', s.context),
            EXPANDED: (s) => accept<State, Context, never>('ready', s.context),
        },
        stopped: {
            INIT: (s) => ignore(s, 'stopped'),
            UPDATE: (s) => ignore(s, 'stopped'),
            STRUCTURE: (s) => ignore(s, 'stopped'),
            EXPANDED: (s) => ignore(s, 'stopped'),
        },
    },
});

function normalise(options: NavigationTreeOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    const route = o['selectedRoute'];
    if (route !== undefined && route !== null && typeof route !== 'string') {
        throw new TypeError('NavigationTree option selectedRoute must be a string, null or undefined');
    }
    const callback = o['onNavigateRequest'];
    if (callback !== undefined && typeof callback !== 'function') throw new TypeError('NavigationTree option onNavigateRequest must be a function');
    return {
        route: typeof route === 'string' ? route : null,
        onNavigateRequest: callback as NavigationTreeOptions['onNavigateRequest'],
    };
}

/** The tree options this controller passes down. Route and navigation callbacks stay here. */
function treeOptionsOf(options: NavigationTreeOptions): TreeOptions {
    return {
        selectionMode: 'none',
        keyboardNavigationBehavior: 'tab',
        expandedKeys: options.expandedKeys,
        defaultExpandedKeys: options.defaultExpandedKeys,
        onExpandedChange: options.onExpandedChange,
        onExpandedCommit: options.onExpandedCommit,
    };
}

/** One row of the navigation tree at a moment in time. */
interface RowInfo {
    readonly key: string;
    readonly el: HTMLElement;
    /** The row's first link with a non-empty `href`, or null. */
    readonly anchor: HTMLElement | null;
    /** The `href` of `anchor`, or null. */
    readonly href: string | null;
    /** The key of the row whose group holds this row, or null at the top. */
    readonly owner: string | null;
}

/**
 * Attach a navigation tree to `root`. The root holds the rows as `ui-tree` does (`data-ui-part="item"` keyed by
 * `data-ui-key`), and each navigable row holds a `data-ui-part="link"` anchor with an `href`.
 */
export function attachNavigationTree(root: HTMLElement, initial: NavigationTreeOptions = {}): NavigationTreeHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'navigation-tree');
    const doc = root.ownerDocument;

    /** The current options, kept so the tree and the links read the latest callbacks. */
    let latest: NavigationTreeOptions = { ...initial };
    /** The links with an attached controller, keyed by element. */
    const links = new Map<HTMLElement, LinkHandle>();
    /** The current-row elements whose reveal has already happened, so a reveal runs once per appearance. */
    const revealed = new Set<HTMLElement>();
    /** The route the roving stop was last moved to (decision 7). */
    let syncedRoute: string | null = null;
    let observer: MutationObserver | null = null;

    // Row attributes come before the tree is attached, because the tree reads them when it reads the structure.
    syncRowAttributes();

    let tree: TreeHandle;
    try {
        tree = attachTree(root, treeOptionsOf(initial));
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const owner = createOwner(
        navigationTreeMachine,
        { state: 'attaching', context: { options: first } },
        {
            owner: 'navigation-tree',
            commit(next) {
                if (next.state === 'stopped') return;
                syncLinks();
                project(next.context.options.route);
            },
            run() {
                // The owner has no effects: commit does the work, and `release` is done by `destroy`.
            },
        },
    );

    function ownerKeyOf(row: HTMLElement): string | null {
        const group = row.parentElement?.closest<HTMLElement>(GROUP) ?? null;
        if (!group || !root.contains(group) || boundaryOf(group, root) !== root) return null;
        return group.getAttribute('data-ui-owner');
    }

    /** Every row in document order, with its first navigable link. */
    function scan(): RowInfo[] {
        const rows: RowInfo[] = [];
        for (const el of owned<HTMLElement>(root, ITEM)) {
            const key = el.getAttribute('data-ui-key');
            if (!key) continue;
            let anchor: HTMLElement | null = null;
            let href: string | null = null;
            for (const link of el.querySelectorAll<HTMLElement>(LINK)) {
                if (link.closest(ITEM) !== el || boundaryOf(link, root) !== root) continue;
                const value = link.getAttribute('href');
                if (value !== null && value !== '' && hasDestination(link)) {
                    anchor = link;
                    href = value;
                    break;
                }
            }
            rows.push({ key, el, anchor, href, owner: ownerKeyOf(el) });
        }
        return rows;
    }

    /** Row attributes the controller owns: the child focus mode for a row with a link, and arrow navigation for every row. */
    function syncRowAttributes(): void {
        for (const row of scan()) {
            if (row.href !== null) life.attr(row.el, 'data-ui-focus-mode', 'child');
            else life.restoreAttrs(row.el, ['data-ui-focus-mode']);
            life.attr(row.el, 'data-ui-arrow-navigation', '');
        }
    }

    /** Attach a link controller to every link under the root, and release the ones that have left. */
    function syncLinks(): void {
        const present = new Set<HTMLElement>();
        for (const link of owned<HTMLElement>(root, LINK)) {
            present.add(link);
            if (links.has(link)) continue;
            links.set(
                link,
                attachLink(link, {
                    onNavigateRequest: (request) => latest.onNavigateRequest?.(request, link),
                }),
            );
        }
        for (const [link, handle] of [...links]) {
            if (present.has(link) && link.isConnected) continue;
            handle.destroy();
            links.delete(link);
        }
    }

    /** The row's key owner chain, from the row up, without repeats. */
    function ancestorsOf(rows: readonly RowInfo[], start: RowInfo | undefined): Set<string> {
        const byKey = new Map(rows.map((row) => [row.key, row] as const));
        const ancestors = new Set<string>();
        let owner = start?.owner ?? null;
        while (owner !== null && owner !== '' && !ancestors.has(owner)) {
            ancestors.add(owner);
            owner = byKey.get(owner)?.owner ?? null;
        }
        return ancestors;
    }

    /** The highest collapsed row above `key`, or `key` when every row above it is expanded (source closestVisibleKey, 325 to 340). */
    function closestVisibleKey(rows: readonly RowInfo[], key: string, expanded: ReadonlySet<string>): string {
        const byKey = new Map(rows.map((row) => [row.key, row] as const));
        let target = key;
        let owner = byKey.get(key)?.owner ?? null;
        const seen = new Set<string>();
        while (owner !== null && owner !== '' && !seen.has(owner)) {
            seen.add(owner);
            if (!expanded.has(owner)) target = owner;
            owner = byKey.get(owner)?.owner ?? null;
        }
        return target;
    }

    /** Scroll a current row into the centre of the tree's own scroll container, and nothing else (NavigationTree.tsx 230 to 241). */
    function reveal(row: HTMLElement): void {
        let container: HTMLElement | null = row.parentElement;
        while (container && container !== root.ownerDocument.documentElement) {
            const overflow = doc.defaultView?.getComputedStyle(container).overflowY ?? '';
            if (/(auto|scroll)/.test(overflow) && container.scrollHeight > container.clientHeight) break;
            container = container.parentElement;
        }
        if (!container || container === doc.documentElement || !root.contains(container)) return;
        const box = container.getBoundingClientRect();
        const target = row.getBoundingClientRect();
        container.scrollTop += target.top + target.height / 2 - (box.top + box.height / 2);
    }

    /** Write the current markers and the ancestor markers for the route, then move the stop and reveal the current row. */
    function project(route: string | null): void {
        const rows = scan();
        const current = route === null ? [] : rows.filter((row) => row.href === route);
        const firstMatch = current[0];
        const ancestors = firstMatch ? ancestorsOf(rows, firstMatch) : new Set<string>();

        for (const row of rows) {
            projectExtension(life, row.el, 'data-ui-current-ancestor', ancestors.has(row.key) ? 'true' : null);
        }
        for (const row of rows) {
            if (row.anchor === null) continue;
            if (route !== null && row.href === route) life.attr(row.anchor, 'aria-current', 'page');
            else life.restoreAttrs(row.anchor, ['aria-current']);
        }

        // Decision 7: the roving stop moves once per route value, to the closest visible row above the match.
        if (route !== null && route !== syncedRoute && firstMatch) {
            syncedRoute = route;
            tree.setStop(closestVisibleKey(rows, firstMatch.key, new Set(tree.expandedKeys)));
        }

        // Decision 9: reveal a current row when it becomes rendered; forget it when it leaves the rendered state.
        const currentEls = new Set(current.map((row) => row.el));
        for (const el of [...revealed]) {
            if (!currentEls.has(el) || !el.isConnected || el.getClientRects().length === 0) revealed.delete(el);
        }
        for (const row of current) {
            if (row.el.getClientRects().length === 0 || revealed.has(row.el)) continue;
            revealed.add(row.el);
            reveal(row.el);
        }
    }

    /** Toggle a branch the way a press on it should: through its toggle part, or through the tree's own arrow keys when it has none. */
    function toggleBranch(row: HTMLElement, key: string): void {
        const toggle = owned<HTMLElement>(row, TOGGLE)[0];
        if (toggle) {
            toggle.click();
            return;
        }
        // The expand key is Right in left-to-right text and Left in right-to-left text; collapse is the opposite key.
        const rtl = directionOf(root) === 'rtl';
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
        const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
        const expanded = tree.expandedKeys.includes(key);
        row.dispatchEvent(new KeyboardEvent('keydown', { key: expanded ? collapseKey : expandKey, bubbles: true, cancelable: true }));
    }

    /** Whether a row is a branch: it has a group of children, or the `data-ui-has-children` marker. */
    function isBranchRow(row: HTMLElement): boolean {
        if (row.hasAttribute('data-ui-has-children')) return true;
        const key = row.getAttribute('data-ui-key');
        return key !== null && owned<HTMLElement>(root, GROUP).some((group) => group.getAttribute('data-ui-owner') === key);
    }

    // A link-less link inside a branch toggles the branch when it is activated (NavigationTree.tsx 444). Only this path is ported:
    // the tree already toggles a branch whose row body is pressed or that is entered with Enter (NavigationTree.tsx 164 is the
    // tree's own primary action for a row with no action), and it does not see a press on a nested link, so the two never both
    // run for one press. The click here is a press on the link, which the tree classifies as nested (see the key listener above).
    life.listen(root, 'click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest(TOGGLE) && root.contains(target)) return;
        const link = target.closest<HTMLElement>(LINK);
        const row = link?.closest<HTMLElement>(ITEM) ?? null;
        if (!link || !row || !root.contains(row) || boundaryOf(row, root) !== root) return;
        const key = row.getAttribute('data-ui-key');
        if (!key || !isBranchRow(row) || hasDestination(link)) return;
        toggleBranch(row, key);
    });

    // Keys from a link in a row. The tree treats a link as a nested component, because its link controller marks the
    // anchor as an instance root, so it ignores the link's keys. The source's row does the same job by re-dispatching Up and Down
    // to the collection (useGridListItem.ts 299-311) and by expanding or collapsing on Right and Left (480-523). This listener
    // re-dispatches the same keys from the row, where the tree handles them as its own row keys.
    life.listen(root, 'keydown', (event) => {
        const e = event as KeyboardEvent;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const link = target.closest<HTMLElement>(LINK);
        const row = link?.closest<HTMLElement>(ITEM) ?? null;
        if (!link || !row || !root.contains(row) || boundaryOf(row, root) !== root || !row.hasAttribute('data-ui-arrow-navigation')) return;
        const key = row.getAttribute('data-ui-key');
        if (!key) return;
        const rtl = directionOf(root) === 'rtl';
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
        const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            if (e.altKey) return;
        } else if (e.key === expandKey) {
            // Right expands only a collapsed branch; an expanded one leaves the key alone (source lines 480 to 486).
            if (!isBranchRow(row) || tree.expandedKeys.includes(key)) return;
        } else if (e.key !== collapseKey) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        row.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true }));
    });

    observer = new MutationObserver(() => {
        if (owner.alive) owner.send({ type: 'STRUCTURE' });
    });
    observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'data-ui-key', 'data-ui-part', 'data-ui-owner', 'data-ui-has-children'],
    });
    life.observe(observer);

    life.defer(() => {
        owner.stop();
        for (const handle of links.values()) handle.destroy();
        links.clear();
        revealed.clear();
    });

    owner.send({ type: 'INIT' });

    return {
        update(options) {
            if (!owner.alive) return;
            const next = normalise(options);
            latest = { ...options };
            tree.update(treeOptionsOf(options));
            owner.send({ type: 'UPDATE', options: next });
        },
        refresh() {
            if (!owner.alive) return;
            tree.refresh();
            owner.send({ type: 'STRUCTURE' });
        },
        destroy() {
            if (!owner.alive) return;
            observer?.disconnect();
            tree.destroy();
            owner.send({ type: 'DESTROY' });
            life.destroy();
        },
        get expandedKeys() {
            return tree.expandedKeys;
        },
    };
}
