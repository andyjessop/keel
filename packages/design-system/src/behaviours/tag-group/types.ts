/**
 * Public types of the TagGroup behaviour (contract `tag-group`, revision 1).
 * Type-only: importing this file has no effect at run time.
 */
import type { Controller } from '../../internal/controller';
import type { Selection, SelectionBehavior, SelectionMode } from '../../internal/collection';

export type { Selection, SelectionBehavior, SelectionMode };

export type TagKey = string;
export type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'select-all' | 'escape';
export type RemoveReason = 'keyboard' | 'pointer';
/** Action reasons follow the collection vocabulary (decision D-046); a tag has no double-click action. */
export type ActionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';

/**
 * A tag marked `data-ui-action` was activated. The element dispatches `ui-action` on the tag
 * (source `TagProps.onAction`, grid-list `ui-action`).
 */
export interface ActionDetail {
    key: TagKey;
    reason: ActionReason;
    /** The tag. The element dispatches `ui-action` on it. */
    element: HTMLElement;
    /** The `href` of the tag's link part, or null. */
    href: string | null;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    originalEvent?: Event;
}

/** Cancelable request to change the selection. `value` is `'all'` or the keys in collection order. */
export interface SelectionRequest {
    value: 'all' | string[];
    reason: SelectionReason;
    originalEvent?: Event;
}

/** The selection after an accepted uncontrolled change. Never sent for `update()`. */
export interface SelectionChange {
    value: 'all' | string[];
    reason: SelectionReason | 'remove';
}

/**
 * Cancelable request to remove tags. `keys` is the set the user asked for: the
 * focused tag alone, or every selected tag when the focused tag is selected.
 * The host accepts by removing those items from its collection; it refuses by
 * returning false.
 */
export interface RemoveRequest {
    keys: string[];
    reason: RemoveReason;
    originalEvent?: Event;
}

/** A tag link was activated and the native navigation may be taken over by the host. */
export interface NavigateDetail {
    href: string;
    target: string | null;
    reason: 'press';
    originalEvent: Event;
}

export interface TagGroupMessages {
    removeButtonLabel: string;
    removeDescription: string;
}

export interface TagGroupOptions {
    /** `none` by default. Source default: `TagGroup` uses `useListState`, which defaults to `none`. */
    selectionMode?: SelectionMode;
    /** Controlled selection. Omit to leave selection uncontrolled. */
    selectedKeys?: Iterable<TagKey> | 'all';
    /** Initial uncontrolled selection. */
    defaultSelectedKeys?: Iterable<TagKey> | 'all';
    /** Source default `toggle` (`AriaTagGroupProps.selectionBehavior`, useTagGroup.ts line 62). */
    selectionBehavior?: SelectionBehavior;
    disallowEmptySelection?: boolean;
    /** Source `shouldSelectOnPressUp` (useTagGroup.ts line 63 to 64): select on release rather than on press. */
    shouldSelectOnPressUp?: boolean;
    /** Tags that cannot be selected, acted on or removed. */
    disabledKeys?: Iterable<TagKey>;
    /** Source default `clearSelection` (useTagGroup.ts line 78). Escape clears selection. */
    escapeKeyBehavior?: 'clearSelection' | 'none';
    /** Whether the group offers removal. Without it Delete, Backspace and remove buttons make no request. */
    allowsRemoving?: boolean;
    messages?: Partial<TagGroupMessages>;
    onSelectionChange?: (request: SelectionRequest) => boolean | void;
    onSelectionCommit?: (change: SelectionChange) => void;
    onRemove?: (request: RemoveRequest) => boolean | void;
    onNavigate?: (detail: NavigateDetail) => boolean | void;
    onAction?: (detail: ActionDetail) => void;
}

export interface TagGroupHandle extends Controller<TagGroupOptions> {
    /** Move focus to the tag with `key`. Returns false when no enabled tag has that key. */
    focusKey: (key: TagKey | null, options?: { preventScroll?: boolean }) => boolean;
    readonly focusedKey: TagKey | null;
    readonly selectedKeys: 'all' | ReadonlySet<TagKey>;
    readonly selectionBehavior: SelectionBehavior;
    readonly isEmpty: boolean;
}
