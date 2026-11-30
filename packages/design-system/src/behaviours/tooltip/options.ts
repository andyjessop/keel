/**
 * Tooltip options: public types, validation of a complete options snapshot,
 * and the resolved values the machine uses. Nothing here touches the DOM.
 */
import type { Controller, Visibility } from '../../internal/controller';
import { type Align, type OpenReason as RegistryOpenReason, PLACEMENTS, type Placement, type Side } from '../../internal/overlay';

export { PLACEMENTS };
export type { Placement };

export const DEFAULT_DELAY = 500;
export const DEFAULT_CLOSE_DELAY = 100;

export type TooltipTriggerMode = 'hover' | 'focus';
export const TRIGGER_MODES = ['hover', 'focus'] as const;

export type TooltipOpenReason = Extract<
    RegistryOpenReason,
    'hover' | 'focus' | 'leave' | 'blur' | 'press' | 'escape' | 'scroll' | 'command'
>;

export interface TooltipOpenRequest {
    readonly value: boolean;
    readonly reason: TooltipOpenReason;
    readonly originalEvent?: Event;
}

export interface TooltipOptions {
    disabled?: boolean;
    /** Hover delay in ms. Default 500. */
    delay?: number;
    /** Departure grace in ms. Default 100. */
    closeDelay?: number;
    /** Deprecated alias of `delay`. */
    hoverDelay?: number;
    /** Deprecated alias of `closeDelay`. */
    leaveDelay?: number;
    trigger?: TooltipTriggerMode;
    /** Default true. */
    shouldCloseOnPress?: boolean;
    /** Join the per-document warm-up service. Default true. Ignored when controlled. */
    warmup?: boolean;
    /** Host-controlled open intent. Defined at first attachment selects controlled mode. */
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    onOpenRequest?: (request: TooltipOpenRequest) => boolean | undefined | void;
    placement?: Placement;
    side?: Side;
    align?: Align;
    offset?: number;
    crossOffset?: number;
    containerPadding?: number;
    shouldFlip?: boolean;
    arrowBoundaryOffset?: number;
    anchor?: HTMLElement | null;
}

export interface TooltipHandle extends Controller<TooltipOptions>, Visibility {}

export interface Resolved {
    readonly delay: number;
    readonly closeDelay: number;
    readonly trigger: TooltipTriggerMode;
    readonly shouldCloseOnPress: boolean;
    readonly disabled: boolean;
    readonly warmup: boolean;
    readonly open: boolean | undefined;
}

export function resolve(options: TooltipOptions): Resolved {
    return {
        delay: options.delay ?? options.hoverDelay ?? DEFAULT_DELAY,
        closeDelay: options.closeDelay ?? options.leaveDelay ?? DEFAULT_CLOSE_DELAY,
        trigger: options.trigger ?? 'hover',
        shouldCloseOnPress: options.shouldCloseOnPress ?? true,
        disabled: options.disabled ?? false,
        warmup: options.warmup ?? true,
        open: options.open,
    };
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The first problem with `options`, or `null` when the snapshot is valid. */
export function validateOptions(options: TooltipOptions): string | null {
    const o = options as Record<string, unknown>;
    const oneOf = (name: string, list: readonly string[]): string | null =>
        o[name] === undefined || (typeof o[name] === 'string' && list.includes(o[name] as string)) ? null : `Invalid ${name} ${JSON.stringify(o[name])}`;
    const bool = (name: string): string | null => (o[name] === undefined || typeof o[name] === 'boolean' ? null : `${name} must be a boolean`);
    const fn = (name: string): string | null => (o[name] === undefined || typeof o[name] === 'function' ? null : `${name} must be a function`);
    const num = (name: string, min: number | null): string | null =>
        o[name] === undefined || (finite(o[name]) && (min === null || (o[name] as number) >= min))
            ? null
            : `${name} must be a finite number${min === null ? '' : ` of at least ${min}`}`;
    const checks = [
        oneOf('trigger', TRIGGER_MODES),
        oneOf('placement', PLACEMENTS),
        oneOf('side', ['top', 'bottom', 'left', 'right']),
        oneOf('align', ['start', 'center', 'end']),
        bool('disabled'),
        bool('defaultOpen'),
        bool('open'),
        bool('shouldCloseOnPress'),
        bool('warmup'),
        bool('shouldFlip'),
        fn('onOpenChange'),
        fn('onOpenRequest'),
        num('delay', 0),
        num('closeDelay', 0),
        num('hoverDelay', 0),
        num('leaveDelay', 0),
        num('offset', null),
        num('crossOffset', null),
        num('containerPadding', 0),
        num('arrowBoundaryOffset', 0),
        o.anchor === undefined || o.anchor === null || (typeof HTMLElement !== 'undefined' && o.anchor instanceof HTMLElement)
            ? null
            : 'anchor must be an element or null',
    ];
    for (const problem of checks) if (problem) return problem;
    return null;
}
