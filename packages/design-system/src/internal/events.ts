/**
 * The central registry of Keel component events. Every custom event a
 * component dispatches is named here, with its cancellation rule, so two
 * families can never invent different names for the same capability.
 *
 * All events bubble and are composed. A family contract specifies the exact
 * detail type, reasons and ordering for the events it uses.
 */
export const UI_EVENTS = {
    /** Cancelable request to change the family's primary committed value. `{value, reason, originalEvent?, ...}` */
    'ui-value-request': { cancelable: true },
    /** Non-cancelable notice that the committed value actually changed after acceptance. `{value, reason}` */
    'ui-value-change': { cancelable: false },
    /** Cancelable request to change query or edit text, separate from committed value. `{value, reason, originalEvent?}` */
    'ui-input-request': { cancelable: true },
    /** Cancelable request to change the expansion channel. `{value, key, reason, originalEvent?}`; `value` is the family's expansion value: a boolean for one disclosure, a key array (`string[]`) for a group or tree; `key` is the item key or null. */
    'ui-expanded-request': { cancelable: true },
    /** Non-cancelable notice that expansion actually changed after an accepted uncontrolled request. `{value, key, reason}` */
    'ui-expanded-change': { cancelable: false },
    /** Cancelable request to move a controlled focus value (for example a calendar's focused date). */
    'ui-focus-request': { cancelable: true },
    /** Cancelable request to change a sort descriptor. `{value: {column, direction}, reason, originalEvent?}` */
    'ui-sort-request': { cancelable: true },
    /** Cancelable host-intent request to open or close a surface. `{value: boolean, reason, originalEvent?}` */
    'ui-open-request': { cancelable: true },
    /** Non-cancelable observation of actual visibility. `{open}` */
    'ui-open-change': { cancelable: false },
    /** One completed activation of an enabled action with stable identity. `{id?, key?, ...}` */
    'ui-action': { cancelable: false },
    /** Press phases from the shared press service. `{phase: 'start'|'end'|'up'|'change', pointerType, pressed?}` */
    'ui-press': { cancelable: false },
    /** Cancelable request to remove items (tags, tokens). `{keys, reason, originalEvent?}` */
    'ui-remove-request': { cancelable: true },
    /** The host should load more items. `{reason}` */
    'ui-load-more': { cancelable: false },
    /** Files chosen by a file trigger. `{files, reason}` */
    'ui-files': { cancelable: false },
    /** Drag and drop session notifications. Detail shapes are in the drag-and-drop contract. */
    'ui-drag-start': { cancelable: true },
    'ui-drag-move': { cancelable: false },
    'ui-drag-end': { cancelable: false },
    'ui-drop-enter': { cancelable: false },
    'ui-drop-move': { cancelable: false },
    'ui-drop-exit': { cancelable: false },
    /** A drop target was activated by hovering or Alt+Enter during a drag (for example to open a folder). */
    'ui-drop-activate': { cancelable: false },
    /** Cancelable drop or reorder request. The host decides what moving data means. */
    'ui-drop': { cancelable: true },
    /** Column resize phases. `{phase: 'start'|'resize'|'end', widths}` */
    'ui-column-resize': { cancelable: false },
    /** Toast queue or viewport snapshot for host rendering. */
    'ui-toast-change': { cancelable: false },
    /** Read-only host-rendering descriptor. `{view, revision, reason}` */
    'ui-view-change': { cancelable: false },
    /** Non-cancelable notice that an adjustment session ended (a drag released or cancelled, a key step finished). `{value, reason}`. Source `onChangeEnd`. */
    'ui-value-commit': { cancelable: false },
    /** Cancelable notice that Enter asked to submit. Cancelling means the host handled it, so the key is consumed and the native submit does not run. `{value, originalEvent}` */
    'ui-submit-request': { cancelable: true },
    /**
     * Cancelable request to navigate client-side after an enabled link activation that the native anchor would navigate
     * (same origin, no target other than `_self`, no download, no modifier key). `{href, target, reason, originalEvent}`:
     * `href` is the link's `href` attribute, `target` its `target` attribute or null, and `reason` is `'press'`.
     * Cancelling prevents the native navigation, so the host navigates itself (in a Keel app, by dispatching a router action).
     */
    'ui-navigate-request': { cancelable: true },
} as const satisfies Record<string, { cancelable: boolean }>;

export type UiEventName = keyof typeof UI_EVENTS;

/** Dispatch a registered event from `target`. Returns false when a cancelable event was cancelled. */
export function emit(target: EventTarget, name: UiEventName, detail: unknown): boolean {
    const spec = UI_EVENTS[name];
    if (!spec) throw new Error(`Unregistered Keel event ${String(name)}`);
    return target.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable: spec.cancelable }));
}
