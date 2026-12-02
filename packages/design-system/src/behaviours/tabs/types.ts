import type { ChangeHandler, Controller } from '../../internal/controller';

/** A tab or panel identity. Markup keys are strings; option values may be numbers (coerced with `String`). */
export type TabKey = string | number;

/**
 * Why a selection was requested: the input kind of an explicit activation, or
 * `focus` when selection follows focus (automatic activation).
 */
export type TabsReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'focus';

export interface TabsRequest {
    value: string;
    reason: TabsReason;
    originalEvent?: Event;
}

export interface TabsChange {
    value: string | null;
    reason: TabsReason | 'recovery';
}

export interface TabsActionDetail {
    key: string;
    reason: 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
    /** The link tab. The event is dispatched on it. */
    element: HTMLElement;
    href: string;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    /** The native click, still dispatching: a host may call `preventDefault()` on it. */
    originalEvent: Event;
}

export interface TabsView {
    selectedKey: string | null;
    panels: ReadonlyArray<{
        key: string;
        mount: boolean;
        phase: 'selected' | 'exiting' | 'inactive';
    }>;
}

export interface TabsViewChange {
    view: TabsView;
    revision: number;
    reason: 'initial' | 'selection' | 'options' | 'collection' | 'presence';
}

export interface TabsOptions {
    value?: TabKey | null;
    defaultValue?: TabKey | null;
    activation?: 'manual' | 'automatic';
    orientation?: 'horizontal' | 'vertical';
    disabled?: boolean;
    disabledKeys?: Iterable<TabKey>;
    shouldFocusWrap?: boolean;
    panelMount?: 'retained' | 'selected';
    forceMountKeys?: Iterable<TabKey>;
    onValueChange?: ChangeHandler<TabsRequest>;
    onValueCommit?: (change: TabsChange) => void;
    onAction?: (detail: TabsActionDetail) => void;
    onViewChange?: (detail: TabsViewChange) => void;
}

export interface TabsHandle extends Controller<TabsOptions> {
    refresh: (argument?: { viewRevision: number }) => void;
    focusKey: (key: TabKey | null, options?: { preventScroll?: boolean }) => boolean;
    getState: () => { value: string | null };
    readonly value: string | null;
    readonly focusedKey: string | null;
    readonly viewRevision: number;
    readonly acknowledgedRevision: number;
}
