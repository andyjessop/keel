import {
    attachNavigationTree,
    type NavigationTreeHandle,
    type NavigationTreeNavigateRequest,
    type NavigationTreeOptions,
} from '../behaviours/navigation-tree';
import type { TreeExpansionChange, TreeExpansionRequest } from '../behaviours/tree';
import { emit, register, UiElement } from './base';

/**
 * `ui-navigation-tree`: the light-DOM adapter around the navigation tree controller. Attributes map to options,
 * expansion and navigation callbacks become registered DOM events, and the handle's getters are proxied. Behaviour
 * lives in `behaviours/navigation-tree`.
 */
export class NavigationTreeElement extends UiElement<NavigationTreeOptions, NavigationTreeHandle> {
    static override attributeOptions = {
        'selected-route': { key: 'selectedRoute', type: 'string' },
    } as const;

    protected readonly family = 'navigation-tree';

    /** There is no required part: an empty navigation tree is ready and has no rows. */
    protected partsComplete(): boolean {
        return true;
    }
    /** No structural part, so a change never reattaches the controller. */
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: NavigationTreeOptions): NavigationTreeHandle {
        return attachNavigationTree(this, options);
    }
    protected eventOptions(): Partial<NavigationTreeOptions> {
        return {
            onExpandedChange: (request: TreeExpansionRequest) => emit(this, 'ui-expanded-request', request),
            onExpandedCommit: (change: TreeExpansionChange) => {
                emit(this, 'ui-expanded-change', change);
            },
            // The target is the link that was activated, so a router listener can read the link it belongs to.
            onNavigateRequest: (request: NavigationTreeNavigateRequest, link: HTMLElement) => emit(link, 'ui-navigate-request', request),
        };
    }
    /** Uncontrolled expansion survives disconnect and reconnect. */
    protected override preserve(handle: NavigationTreeHandle, options: NavigationTreeOptions): Partial<NavigationTreeOptions> {
        return options.expandedKeys === undefined ? { defaultExpandedKeys: handle.expandedKeys } : {};
    }

    get expandedKeys(): readonly string[] {
        return this.handle?.expandedKeys ?? [];
    }
}

register('ui-navigation-tree', NavigationTreeElement);
