/**
 * Preview trigger options: public types, validation of a complete options
 * snapshot, and the resolved values the machine uses. Nothing here touches the DOM.
 */
import type { Controller, Visibility } from '../../internal/controller';
import { type Align, type OpenReason as RegistryOpenReason, PLACEMENTS, type Placement, type Side } from '../../internal/overlay';

export { PLACEMENTS };
export type { Placement };

/** Source defaults: `delay` 600 and `closeDelay` 200 (PreviewTrigger.tsx lines 29 and 35). */
export const DEFAULT_DELAY = 600;
export const DEFAULT_CLOSE_DELAY = 200;

/** Why the preview asks to change visibility. `escape` is the only reason that suppresses reopening. */
export type PreviewOpenReason = Extract<RegistryOpenReason, 'hover' | 'focus' | 'leave' | 'blur' | 'press' | 'escape' | 'scroll' | 'command'>;

export interface PreviewOpenRequest {
    readonly value: boolean;
    readonly reason: PreviewOpenReason;
    readonly originalEvent?: Event;
}

export interface PreviewTriggerOptions {
    /** Ignores pointer, focus and long-press intent and closes an open preview. Default false. */
    disabled?: boolean;
    /** Milliseconds from hover or keyboard focus to opening, unless the warm-up applies. Default 600. */
    delay?: number;
    /** Milliseconds of departure grace after both trigger and preview lose their interaction. Default 200. */
    closeDelay?: number;
    /** Join the per-document warm-up service. Default true. Ignored when controlled. */
    warmup?: boolean;
    /** Host-controlled open intent. Defined at first attachment selects controlled mode. */
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** Return `false` to cancel a request (uncontrolled mode only; controlled mode never commits by itself). */
    onOpenRequest?: (request: PreviewOpenRequest) => boolean | undefined | void;
    placement?: Placement;
    side?: Side;
    align?: Align;
    offset?: number;
    crossOffset?: number;
    containerPadding?: number;
    shouldFlip?: boolean;
    arrowBoundaryOffset?: number;
}

export interface PreviewTriggerHandle extends Controller<PreviewTriggerOptions>, Visibility {}

export interface Resolved {
    readonly delay: number;
    readonly closeDelay: number;
    readonly disabled: boolean;
    readonly warmup: boolean;
    readonly open: boolean | undefined;
}

export function resolve(options: PreviewTriggerOptions): Resolved {
    return {
        delay: options.delay ?? DEFAULT_DELAY,
        closeDelay: options.closeDelay ?? DEFAULT_CLOSE_DELAY,
        disabled: options.disabled ?? false,
        warmup: options.warmup ?? true,
        open: options.open,
    };
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The first problem with `options`, or `null` when the snapshot is valid. */
export function validateOptions(options: PreviewTriggerOptions): string | null {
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
        oneOf('placement', PLACEMENTS),
        oneOf('side', ['top', 'bottom', 'left', 'right']),
        oneOf('align', ['start', 'center', 'end']),
        bool('disabled'),
        bool('defaultOpen'),
        bool('open'),
        bool('warmup'),
        bool('shouldFlip'),
        fn('onOpenChange'),
        fn('onOpenRequest'),
        num('delay', 0),
        num('closeDelay', 0),
        num('offset', null),
        num('crossOffset', null),
        num('containerPadding', 0),
        num('arrowBoundaryOffset', 0),
    ];
    for (const problem of checks) if (problem) return problem;
    return null;
}
