/**
 * Popover options: the public types, the validation of a complete options
 * snapshot, and the pure derivations from it (dismissal mode, popover
 * attribute, placement). Nothing here touches the DOM.
 */
import type { Visibility, Controller } from '../../internal/controller';
import type { Modality } from '../../internal/modality';
import { type Align, type OpenReason as RegistryOpenReason, PLACEMENTS, type Placement, resolvePlacement, type Side } from '../../internal/overlay';

export { PLACEMENTS, resolvePlacement };
export type { Placement };

/** Why a change of visibility is being asked for. */
export type OpenReason = Exclude<RegistryOpenReason, 'close-button'>;

export interface PopoverOpenRequest {
    readonly value: boolean;
    readonly reason: OpenReason;
    readonly originalEvent?: Event;
}

/** The component that opened the popup. Projected as `data-ui-trigger`. */
export const TRIGGER_TYPES = ['popover', 'menu', 'select', 'combobox', 'dialog', 'date-picker', 'preview', 'tooltip'] as const;
export type TriggerType = (typeof TRIGGER_TYPES)[number];

export const POPUP_TYPES = ['dialog', 'menu', 'listbox', 'tree', 'grid'] as const;
export type PopupType = (typeof POPUP_TYPES)[number];

export const INITIAL_FOCUS = ['none', 'first', 'popup'] as const;
export type InitialFocus = (typeof INITIAL_FOCUS)[number];

export const TRIGGER_ACTIONS = ['toggle', 'none'] as const;
export type TriggerAction = (typeof TRIGGER_ACTIONS)[number];

const SIDES = ['top', 'bottom', 'left', 'right'] as const;
const ALIGNS = ['start', 'center', 'end'] as const;

export interface RestoreFocusDetails {
    readonly modality: Modality | null;
    readonly defaultTarget: HTMLElement | null;
}
export type RestoreFocus =
    | boolean
    | HTMLElement
    | ((details: RestoreFocusDetails) => HTMLElement | boolean | null | undefined);

export interface PopoverOptions {
    /** Disable the popover: the trigger is disabled, opening is vetoed, an open popup closes. Default false. */
    disabled?: boolean;
    /** Open once when the attachment starts (uncontrolled). Ignored when `open` is defined. */
    defaultOpen?: boolean;
    /** Requested side. Ignored when `placement` is defined. Default `bottom`. */
    side?: Side;
    /** Logical alignment. Ignored when `placement` is defined. Default `start`. */
    align?: Align;
    /** Notification of actual visibility, delivered on the platform's `toggle` task. */
    onOpenChange?: (open: boolean) => void;
    /** Host-controlled open intent. Defined at first attachment selects controlled mode. Never an attribute. */
    open?: boolean;
    /** Request to change visibility. Return `false` to cancel (uncontrolled mode only). */
    onOpenRequest?: (request: PopoverOpenRequest) => boolean | undefined | void;
    placement?: Placement;
    /** Main-axis gap in CSS px. Default: `--ui-popup-gap`, else 6. */
    offset?: number;
    crossOffset?: number;
    /** Minimum distance to the boundary in CSS px. Default: `--ui-popup-viewport-padding`, else 8. */
    containerPadding?: number;
    /** Flip to the opposite side when it has more room. Default true. */
    shouldFlip?: boolean;
    maxHeight?: number;
    boundaryElement?: Element | null;
    /** Element the popup is placed against. Default: the trigger part. */
    anchor?: HTMLElement | null;
    getTargetRect?: (target: Element) => DOMRectReadOnly | null | undefined;
    /** false: place on open, on `refresh()` and on `update()` only. Default true. */
    shouldUpdatePosition?: boolean;
    arrowBoundaryOffset?: number;
    /**
     * `undefined` (default): Keel's non-modal popover with native light dismiss.
     * `true`: non-modal with managed dismissal; outside presses never dismiss.
     * `false`: the source's modal behaviour: focus containment, outside content
     * hidden from assistive technology and document scrolling prevented.
     */
    nonModal?: boolean;
    keyboardDismissDisabled?: boolean;
    shouldCloseOnInteractOutside?: (element: Element) => boolean;
    /** Close when focus moves from inside the popup to an element outside it. Default true. */
    closeOnFocusOut?: boolean;
    restoreFocus?: RestoreFocus;
    initialFocus?: InitialFocus;
    skipAnimation?: boolean;
    triggerType?: TriggerType;
    triggerAction?: TriggerAction;
    popupType?: PopupType;
    /**
     * Write the trigger relationship attributes (aria-expanded, aria-controls,
     * aria-haspopup, popovertarget and the controller's disabled). Default true.
     * false: the trigger is left entirely to its owner (a context-menu target,
     * or a submenu trigger whose host disabled state must survive). Decision D-050.
     */
    triggerAttributes?: boolean;
    /**
     * The trigger element, instead of looking up the `trigger` part. Option only (not an
     * attribute), fixed per attachment. Any element is allowed when `triggerAction` is `none`;
     * a native button is still required for `toggle`. Decision D-060.
     */
    triggerElement?: HTMLElement | null;
}

export interface PopoverHandle extends Controller<PopoverOptions>, Visibility {}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The first problem with `options`, or `null` when the snapshot is valid. */
export function validateOptions(options: PopoverOptions): string | null {
    const o = options as Record<string, unknown>;
    const oneOf = (name: string, list: readonly string[]): string | null =>
        o[name] === undefined || (typeof o[name] === 'string' && list.includes(o[name] as string))
            ? null
            : `Invalid ${name} ${JSON.stringify(o[name])}`;
    const bool = (name: string): string | null =>
        o[name] === undefined || typeof o[name] === 'boolean' ? null : `${name} must be a boolean`;
    const fn = (name: string): string | null =>
        o[name] === undefined || typeof o[name] === 'function' ? null : `${name} must be a function`;
    const num = (name: string, ok: (value: number) => boolean, rule: string): string | null =>
        o[name] === undefined || (finite(o[name]) && ok(o[name] as number)) ? null : `${name} must be ${rule}`;
    const element = (name: string): string | null =>
        o[name] === undefined || o[name] === null || o[name] instanceof Element ? null : `${name} must be an element or null`;
    const checks = [
        oneOf('side', SIDES),
        oneOf('align', ALIGNS),
        oneOf('placement', PLACEMENTS),
        oneOf('initialFocus', INITIAL_FOCUS),
        oneOf('triggerType', TRIGGER_TYPES),
        oneOf('triggerAction', TRIGGER_ACTIONS),
        oneOf('popupType', POPUP_TYPES),
        bool('disabled'),
        bool('defaultOpen'),
        bool('open'),
        bool('shouldFlip'),
        bool('shouldUpdatePosition'),
        bool('nonModal'),
        bool('keyboardDismissDisabled'),
        bool('triggerAttributes'),
        o.triggerElement === undefined || o.triggerElement === null || (typeof HTMLElement !== 'undefined' && o.triggerElement instanceof HTMLElement) ? null : 'triggerElement must be an element or null',
        bool('closeOnFocusOut'),
        bool('skipAnimation'),
        fn('onOpenChange'),
        fn('onOpenRequest'),
        fn('getTargetRect'),
        fn('shouldCloseOnInteractOutside'),
        num('offset', () => true, 'a finite number'),
        num('crossOffset', () => true, 'a finite number'),
        num('containerPadding', (n) => n >= 0, 'a finite number of at least 0'),
        num('arrowBoundaryOffset', (n) => n >= 0, 'a finite number of at least 0'),
        num('maxHeight', (n) => n > 0, 'a finite number above 0'),
        element('boundaryElement'),
        element('anchor'),
    ];
    for (const problem of checks) if (problem) return problem;
    const restore = o['restoreFocus'];
    if (restore !== undefined && typeof restore !== 'boolean' && typeof restore !== 'function' && !(restore instanceof HTMLElement))
        return 'restoreFocus must be a boolean, an element or a function';
    return null;
}

/** Whether the popup is dismissed by the controller (a manual popover) rather than by the platform. */
export function isManaged(options: PopoverOptions): boolean {
    return options.nonModal === true || options.shouldCloseOnInteractOutside !== undefined;
}

/** Source modal behaviour: containment, hidden outside content, no document scroll. */
export function isModal(options: PopoverOptions): boolean {
    return options.nonModal === false;
}

/** The `popover` attribute value the controller writes. */
export function popoverMode(options: PopoverOptions): 'auto' | 'manual' {
    return isManaged(options) ? 'manual' : 'auto';
}

/** The side and logical alignment to request from the positioning service. */
export function sideAndAlign(options: PopoverOptions, direction: 'ltr' | 'rtl'): { side: Side; align: Align } {
    if (options.placement) return resolvePlacement(options.placement, direction);
    return { side: options.side ?? 'bottom', align: options.align ?? 'start' };
}

const GEOMETRY_KEYS = [
    'placement',
    'side',
    'align',
    'offset',
    'crossOffset',
    'containerPadding',
    'shouldFlip',
    'maxHeight',
    'boundaryElement',
    'anchor',
    'getTargetRect',
    'shouldUpdatePosition',
    'arrowBoundaryOffset',
] as const;
const DISMISSAL_KEYS = ['nonModal', 'shouldCloseOnInteractOutside', 'keyboardDismissDisabled', 'closeOnFocusOut'] as const;

const differs = (a: PopoverOptions, b: PopoverOptions, keys: readonly (keyof PopoverOptions)[]): boolean =>
    keys.some((key) => !Object.is(a[key], b[key]));

export const geometryChanged = (a: PopoverOptions, b: PopoverOptions): boolean => differs(a, b, GEOMETRY_KEYS);
export const dismissalChanged = (a: PopoverOptions, b: PopoverOptions): boolean => differs(a, b, DISMISSAL_KEYS);
