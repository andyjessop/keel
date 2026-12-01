/**
 * Sheet controller (contract `sheet`, S-01 to S-22, with the orchestrator's
 * rulings: `data-ui-placement` is reused, the stack index is the owned custom
 * property `--ui-sheet-stack-index`, and the drag offset is the owned custom
 * property `--ui-sheet-drag-offset`; no transform, transition or animation is
 * written).
 *
 * A sheet is a modal dialog that rests on one edge of the viewport and can be
 * dragged off it. The modal controller (`attachDialog`) owns everything a dialog
 * already does: the open protocol, Escape and outside dismissal, focus, scroll
 * lock, outside hiding, presence and restoration. This module adds the gesture
 * (one flat machine S), the snap geometry, the nested stack and the placement
 * styles. Its root is the container that holds one `sheet` part and an optional
 * `trigger` part; the element `ui-sheet` is such a container.
 *
 * Importable without a DOM. It never imports an element.
 */
import { type Controller, lifetime, optionalPart, part, type Visibility } from '../../internal/controller';
import { trackPointer } from '../../internal/gesture';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Snapshot, type Step } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { attachDialog, type DialogHandle, type DialogOpenRequest, type DialogOptions } from '../dialog';
import { joinSheetStack, sheetStackPosition, subscribeSheetStack } from './stack';

export type SheetPosition = 'top' | 'bottom' | 'left' | 'right' | 'start' | 'end' | 'center';
export type SheetSwipeDirection = 'top' | 'bottom' | 'vertical' | 'left' | 'right' | 'start' | 'end' | 'horizontal';
export type SheetOpenReason = DialogOpenRequest['reason'] | 'swipe';

export interface SheetOpenRequest {
    value: boolean;
    reason: SheetOpenReason;
    originalEvent?: Event;
}

export interface SheetOptions extends Omit<DialogOptions, 'backdropDismiss' | 'keyboardDismissDisabled' | 'onOpenRequest'> {
    /** Edge the sheet rests on. Default `bottom`. `start` and `end` follow the direction. */
    position?: SheetPosition;
    /** The sides the sheet may be dragged off. Default: the resolved position (`vertical` for `center`). */
    swipeDirection?: SheetSwipeDirection;
    /** Visible sizes in order: a number is pixels, a `%` string is a share of the sheet's size. The first one is the initial rest. */
    snapPoints?: Array<number | string>;
    /** Forbids swipe and outside or Escape dismissal. The explicit close part still closes. Default false. */
    preventDismissal?: boolean;
    /** Cancelable request. Returning `false` refuses it (uncontrolled sheets are then not closed). */
    onOpenRequest?: (request: SheetOpenRequest) => boolean | void;
}

export interface SheetHandle extends Controller<SheetOptions>, Visibility {
    /** True when the sheet is open and modal. */
    readonly open: boolean;
}

// Thresholds and sentinels. A slop of 4 px decides drag or scroll; a 24 px last segment is a flick (SD-02).
const SLOP_PX = 4;
const FLICK_PX = 24;
const EXPANDED = -1;
const DISMISS = -2;

const POSITIONS: readonly string[] = ['top', 'bottom', 'left', 'right', 'start', 'end', 'center'];
const SWIPES: readonly string[] = ['top', 'bottom', 'vertical', 'left', 'right', 'start', 'end', 'horizontal'];
const SNAP_PERCENT = /^\d+(\.\d+)?%$/;

// Functional geometry the controller owns (contract section 6). Longhands only (D-016).
const EDGES: Record<'top' | 'bottom' | 'left' | 'right', Record<string, string>> = {
    bottom: { top: 'auto', bottom: '0px', left: '0px', right: '0px' },
    top: { top: '0px', bottom: 'auto', left: '0px', right: '0px' },
    left: { left: '0px', right: 'auto', top: '0px', bottom: '0px' },
    right: { right: '0px', left: 'auto', top: '0px', bottom: '0px' },
};
const OWNED_STYLES = [
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'max-width',
    'max-height',
    'overflow-y',
    '--ui-sheet-drag-offset',
    '--ui-sheet-stack-index',
];
const OWNED_ATTRS = ['data-ui-placement', 'data-ui-swipe-direction', 'data-ui-dragging', 'data-ui-has-descendants'];

function fail(option: string, expected: string): never {
    throw new TypeError(`sheet option ${option} must be ${expected}`);
}

function validateOptions(options: SheetOptions): void {
    const o = options as Record<string, unknown>;
    if (o.position !== undefined && !POSITIONS.includes(o.position as string)) fail('position', 'top, bottom, left, right, start, end or center');
    if (o.swipeDirection !== undefined && !SWIPES.includes(o.swipeDirection as string)) fail('swipeDirection', 'a swipe direction');
    if (o.preventDismissal !== undefined && typeof o.preventDismissal !== 'boolean') fail('preventDismissal', 'a boolean');
    if (o.onOpenRequest !== undefined && typeof o.onOpenRequest !== 'function') fail('onOpenRequest', 'a function');
    if (o.snapPoints !== undefined) {
        if (!Array.isArray(o.snapPoints)) fail('snapPoints', 'an array');
        for (const point of o.snapPoints as unknown[]) {
            const ok =
                (typeof point === 'number' && Number.isFinite(point) && point >= 0) ||
                (typeof point === 'string' && SNAP_PERCENT.test(point));
            if (!ok) fail('snapPoints', 'non-negative pixel numbers or percentage strings such as "50%"');
        }
    }
}

function resolveSide(value: string, direction: string): string {
    if (value === 'start') return direction === 'rtl' ? 'right' : 'left';
    if (value === 'end') return direction === 'rtl' ? 'left' : 'right';
    return value;
}

function hiddenFor(value: number | string, size: number): number {
    const visible = typeof value === 'number' ? value : (Number.parseFloat(value) / 100) * size;
    return Math.min(size, Math.max(0, size - visible));
}

// ---------------------------------------------------------------------------
// Geometry. The offset is signed along the swipe axis: 0 is fully revealed, and
// a positive offset on an after-side sheet (bottom, right) hides it.
// ---------------------------------------------------------------------------

interface Candidate {
    readonly key: number;
    readonly o: number;
}
interface Geometry {
    readonly position: 'top' | 'bottom' | 'left' | 'right' | 'center';
    readonly swipe: 'top' | 'bottom' | 'vertical' | 'left' | 'right' | 'horizontal';
    readonly axis: 'x' | 'y';
    readonly dual: boolean;
    /** Hiding direction of a single-side sheet: +1 for after (bottom, right), -1 for before. */
    readonly s: 1 | -1;
    /** Pointer-to-offset ratio. */
    readonly k: number;
    readonly size: number;
    readonly lo: number;
    readonly hi: number;
    readonly candidates: readonly Candidate[];
}

function geometryOf(dialog: HTMLElement, options: SheetOptions): Geometry {
    const direction = getComputedStyle(dialog).direction;
    const position = resolveSide(options.position ?? 'bottom', direction) as Geometry['position'];
    const swipe = resolveSide(options.swipeDirection ?? (position === 'center' ? 'vertical' : position), direction) as Geometry['swipe'];
    const axis: 'x' | 'y' = swipe === 'top' || swipe === 'bottom' || swipe === 'vertical' ? 'y' : 'x';
    const before = swipe === 'top' || swipe === 'left' || swipe === 'vertical' || swipe === 'horizontal';
    const after = swipe === 'bottom' || swipe === 'right' || swipe === 'vertical' || swipe === 'horizontal';
    const dual = before && after;
    const s: 1 | -1 = after ? 1 : -1;
    const size = axis === 'y' ? dialog.offsetHeight : dialog.offsetWidth;
    const dismissable = options.preventDismissal !== true;
    // Snap points apply to single-side sheets that rest on an edge (D-5 defers centre and dual geometry).
    const hidden = !dual && position !== 'center' ? (options.snapPoints ?? []).map((value) => hiddenFor(value, size)) : [];
    const maxHidden = dismissable ? size : Math.max(0, ...hidden);
    const lo = dual ? -maxHidden : Math.min(0, s * maxHidden);
    const hi = dual ? maxHidden : Math.max(0, s * maxHidden);
    const candidates: Candidate[] = [{ key: EXPANDED, o: 0 }];
    for (const [index, h] of hidden.entries()) candidates.push({ key: index, o: s * h });
    if (dismissable) {
        if (dual) candidates.push({ key: DISMISS, o: size }, { key: DISMISS, o: -size });
        else candidates.push({ key: DISMISS, o: s * size });
    }
    return { position, swipe, axis, dual, s, k: dual ? 1 : s, size, lo, hi, candidates };
}

function atKey(g: Geometry, key: number): Candidate {
    return g.candidates.find((c) => c.key === key) ?? g.candidates[0] ?? { key: EXPANDED, o: 0 };
}

function nearest(pool: readonly Candidate[], o: number): Candidate {
    let best: Candidate = pool[0] ?? { key: EXPANDED, o: 0 };
    for (const c of pool) {
        const d = Math.abs(c.o - o);
        const bd = Math.abs(best.o - o);
        if (d < bd || (d === bd && Math.abs(c.o) < Math.abs(best.o))) best = c;
    }
    return best;
}

/** The release target. A flick (non-zero `flick`) goes to the nearest candidate beyond `o` in that direction. */
function choose(g: Geometry, o: number, flick: number, allowDismiss: boolean): Candidate {
    const pool = g.candidates.filter((c) => allowDismiss || c.key !== DISMISS);
    if (flick !== 0) {
        const ahead = pool.filter((c) => (c.o - o) * flick > 0);
        if (ahead.length) return nearest(ahead, o);
    }
    return nearest(pool, o);
}

// ---------------------------------------------------------------------------
// Machine S: gesture. Flat: resting, tracking (pointer down, no decision yet),
// dragging (captured), settling (a generation-tagged frame delivers the commit).
// ---------------------------------------------------------------------------

type GState = 'resting' | 'tracking' | 'dragging' | 'settling';
interface GContext {
    /** Key of the candidate the sheet rests on. */
    readonly rest: number;
    /** Key of the candidate a settle is heading to. */
    readonly target: number;
    /** The committed signed offset. */
    readonly offset: number;
    readonly generation: number;
    readonly pointerId: number | null;
    /** Along-axis coordinate at pointerdown. */
    readonly start: number;
    /** The position and offset at which the drag was captured. */
    readonly anchor: { readonly along: number; readonly offset: number } | null;
    /** The last two drag samples, for the flick rule. */
    readonly prev: number;
    readonly last: number;
}
type GEvent =
    | { type: 'OPENED'; g: Geometry }
    | { type: 'SYNC'; g: Geometry }
    | { type: 'CLOSED' }
    | { type: 'START'; pointerId: number; along: number }
    | { type: 'MOVE'; pointerId: number; along: number; g: Geometry; scrollTop: number | null; event: PointerEvent }
    | { type: 'END'; pointerId: number; along: number; g: Geometry; event: Event }
    | { type: 'CANCEL'; g: Geometry }
    | { type: 'SETTLE'; generation: number }
    | { type: 'REFUSED'; g: Geometry };
type GEffect =
    | { type: 'capture'; event: PointerEvent }
    | { type: 'release' }
    | { type: 'frame'; generation: number }
    | { type: 'cancelFrame' }
    | { type: 'dismiss'; event: Event };

type GSnap = Snapshot<GState, GContext>;
type GStep = Step<GState, GContext, GEffect>;

function settleTo(s: GSnap, target: Candidate, effects: GEffect[]): GStep {
    const generation = s.context.generation + 1;
    return accept(
        'settling',
        { ...s.context, target: target.key, offset: target.o, generation, pointerId: null, anchor: null },
        ...effects,
    );
}

/** A settle that never dismisses: used by cancel, a refused dismissal and a geometry change. */
function settleNearest(s: GSnap, g: Geometry): GStep {
    const target = choose(g, s.context.offset, 0, false);
    const generation = s.context.generation + 1;
    return settleTo(s, target, [{ type: 'cancelFrame' }, { type: 'release' }, { type: 'frame', generation }]);
}

const gestureMachine = defineMachine<GState, GContext, GEvent, GEffect>({
    id: 'sheet-gesture',
    states: ['resting', 'tracking', 'dragging', 'settling'],
    any: {
        OPENED: (s, e) => {
            const rest = e.g.candidates.some((c) => c.key === 0) ? 0 : EXPANDED;
            const c = atKey(e.g, rest);
            return accept(
                'resting',
                { ...s.context, rest, target: rest, offset: c.o, pointerId: null, anchor: null },
                { type: 'cancelFrame' },
                { type: 'release' },
            );
        },
        CLOSED: (s) =>
            accept(
                'resting',
                { ...s.context, rest: EXPANDED, target: EXPANDED, offset: 0, pointerId: null, anchor: null },
                { type: 'cancelFrame' },
                { type: 'release' },
            ),
    },
    on: {
        resting: {
            START: (s, e) =>
                accept('tracking', { ...s.context, pointerId: e.pointerId, start: e.along, anchor: null, prev: e.along, last: e.along }),
            SYNC: (s, e) => accept('resting', { ...s.context, offset: atKey(e.g, s.context.rest).o }),
        },
        tracking: {
            START: (s) => ignore(s, 'a pointer is already tracked'),
            MOVE: (s, e) => {
                if (e.pointerId !== s.context.pointerId) return ignore(s, 'another pointer');
                const delta = e.along - s.context.start;
                if (Math.abs(delta) < SLOP_PX) return ignore(s, 'within the slop');
                const g = e.g;
                const toward = g.dual ? delta > 0 : delta * g.s > 0;
                // Scroll versus swipe (S-07): the sheet drags unless the content owns a movement it can scroll.
                const drag = g.axis === 'x' || s.context.offset !== 0 || (toward && (e.scrollTop === null || e.scrollTop <= 0));
                if (!drag) return accept('resting', { ...s.context, pointerId: null });
                return accept(
                    'dragging',
                    { ...s.context, anchor: { along: e.along, offset: s.context.offset }, prev: s.context.start, last: e.along },
                    { type: 'capture', event: e.event },
                );
            },
            END: (s, e) =>
                e.pointerId === s.context.pointerId ? accept('resting', { ...s.context, pointerId: null, anchor: null }) : ignore(s, 'another pointer'),
            CANCEL: (s) => accept('resting', { ...s.context, pointerId: null, anchor: null }),
            SYNC: (s, e) => accept('tracking', { ...s.context, offset: atKey(e.g, s.context.rest).o }),
        },
        dragging: {
            MOVE: (s, e) => {
                const anchor = s.context.anchor;
                if (e.pointerId !== s.context.pointerId || !anchor) return ignore(s, 'another pointer');
                const offset = Math.min(e.g.hi, Math.max(e.g.lo, anchor.offset + (e.along - anchor.along) * e.g.k));
                return accept('dragging', { ...s.context, offset, prev: s.context.last, last: e.along });
            },
            END: (s, e) => {
                const segment = s.context.last - s.context.prev;
                const flick = Math.abs(segment) >= FLICK_PX ? Math.sign(segment) : 0;
                const target = choose(e.g, s.context.offset, flick, true);
                const generation = s.context.generation + 1;
                const effects: GEffect[] = [{ type: 'release' }];
                if (target.key === DISMISS) effects.push({ type: 'dismiss', event: e.event });
                else effects.push({ type: 'frame', generation });
                return settleTo(s, target, effects);
            },
            CANCEL: (s, e) => settleNearest(s, e.g),
            SYNC: (s, e) => settleNearest(s, e.g),
        },
        settling: {
            START: (s, e) =>
                accept(
                    'tracking',
                    { ...s.context, pointerId: e.pointerId, start: e.along, anchor: null, prev: e.along, last: e.along },
                    { type: 'cancelFrame' },
                ),
            SETTLE: (s, e) =>
                e.generation === s.context.generation
                    ? accept('resting', { ...s.context, rest: s.context.target, pointerId: null, anchor: null })
                    : ignore(s, 'stale generation'),
            REFUSED: (s, e) => settleNearest(s, e.g),
            SYNC: (s, e) => settleNearest(s, e.g),
        },
    },
});

// ---------------------------------------------------------------------------
// Attachment
// ---------------------------------------------------------------------------

/**
 * Attach a sheet to `root`, a container with one `sheet` part (a native `<dialog>`) and an optional `trigger` part.
 * The dialog's own controller is attached to the `sheet` part; the sheet adds the gesture and the stack projection.
 */
export function attachSheet(root: HTMLElement, initial: SheetOptions = {}): SheetHandle {
    const life = lifetime(root, 'sheet');
    let dialog: HTMLDialogElement;
    try {
        dialog = part(root, 'sheet') as HTMLDialogElement;
        if (dialog.localName !== 'dialog') throw new Error('Sheet part must be a native dialog');
        validateOptions(initial);
        optionalPart(root, 'trigger');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const doc = dialog.ownerDocument;
    const controlled = initial.open !== undefined;
    let current: SheetOptions = initial;
    let dialogHandle: DialogHandle | null = null;
    let stackScope: Scope | null = null;
    let dragScope: Scope | null = null;
    let settleScope: Scope | null = null;
    const token = {};

    const measure = (): Geometry => geometryOf(dialog, current);
    const alongOf = (x: number, y: number): number => (measure().axis === 'y' ? y : x);

    // ----- projection (commit) -----
    function projectStack(): void {
        const position = stackScope && dialog.open ? sheetStackPosition(doc, token) : null;
        if (!position) {
            life.style(dialog, '--ui-sheet-stack-index', null);
            projectExtension(life, dialog, 'data-ui-has-descendants', null);
            return;
        }
        life.style(dialog, '--ui-sheet-stack-index', String(position.index));
        projectExtension(life, dialog, 'data-ui-has-descendants', position.index < position.count - 1 ? 'true' : null);
    }

    function project(next: GSnap): void {
        if (!dialog.open) {
            life.restoreStyles(dialog, OWNED_STYLES);
            life.restoreAttrs(dialog, OWNED_ATTRS);
            projectTokens(life, dialog, []);
            return;
        }
        const g = measure();
        projectExtension(life, dialog, 'data-ui-placement', g.position);
        projectExtension(life, dialog, 'data-ui-swipe-direction', g.swipe);
        if (g.position !== 'center') {
            life.style(dialog, 'position', 'fixed');
            for (const [name, value] of Object.entries(EDGES[g.position])) life.style(dialog, name, value);
            for (const edge of ['margin-top', 'margin-right', 'margin-bottom', 'margin-left']) life.style(dialog, edge, '0px');
        }
        life.style(dialog, 'max-height', '100dvh');
        life.style(dialog, 'overflow-y', 'auto');
        if (g.axis === 'x') life.style(dialog, 'max-width', '100dvw');
        const offset = next.context.offset;
        life.style(dialog, '--ui-sheet-drag-offset', offset === 0 ? null : `${offset}px`);
        projectTokens(life, dialog, [offset === 0 && 'expanded']);
        projectExtension(life, dialog, 'data-ui-dragging', next.state === 'dragging' ? 'true' : null);
        projectStack();
    }

    // ----- gesture machine -----
    const owner: MachineOwner<GState, GContext, GEvent> = createOwner(
        gestureMachine,
        {
            state: 'resting',
            context: { rest: EXPANDED, target: EXPANDED, offset: 0, generation: 0, pointerId: null, start: 0, anchor: null, prev: 0, last: 0 },
        },
        {
            owner: 'sheet',
            commit: (next) => project(next),
            run(effect, self) {
                switch (effect.type) {
                    case 'capture': {
                        dragScope?.destroy();
                        const scope = life.child('drag');
                        dragScope = scope;
                        const pointerId = effect.event.pointerId;
                        trackPointer(scope, dialog, effect.event, {
                            reference: dialog,
                            onMove: (sample) => {
                                // The decision sample is already the drag's anchor; it is not a second move.
                                if (sample.event === effect.event) return;
                                self.send({ type: 'MOVE', pointerId, along: alongOf(sample.clientX, sample.clientY), g: measure(), scrollTop: null, event: sample.event });
                            },
                            onEnd: (sample, cancelled) => {
                                if (cancelled || !sample) self.send({ type: 'CANCEL', g: measure() });
                                else self.send({ type: 'END', pointerId, along: alongOf(sample.clientX, sample.clientY), g: measure(), event: sample.event });
                            },
                        });
                        return;
                    }
                    case 'release':
                        dragScope?.destroy();
                        dragScope = null;
                        return;
                    case 'frame': {
                        settleScope?.destroy();
                        const scope = life.child('settle');
                        settleScope = scope;
                        const generation = effect.generation;
                        scope.frame(() => self.send({ type: 'SETTLE', generation }));
                        return;
                    }
                    case 'cancelFrame':
                        settleScope?.destroy();
                        settleScope = null;
                        return;
                    case 'dismiss': {
                        const request: SheetOpenRequest = { value: false, reason: 'swipe', originalEvent: effect.event };
                        const proceed = current.onOpenRequest?.(request) !== false;
                        if (!self.alive) return;
                        if (proceed && !controlled) {
                            // The dialog closes without a second request; the close is observed as CLOSED.
                            dialogHandle?.hide();
                            return;
                        }
                        // Refused, or controlled: the host decides, so the sheet returns to its nearest rest.
                        self.send({ type: 'REFUSED', g: measure() });
                        return;
                    }
                }
            },
        },
    );
    life.defer(() => owner.stop());

    // ----- stack and presence hooks -----
    function leaveStack(): void {
        stackScope?.destroy();
        stackScope = null;
    }

    const dialogOptions = (options: SheetOptions): DialogOptions => {
        const next: Record<string, unknown> = { ...options };
        for (const key of ['position', 'swipeDirection', 'snapPoints', 'preventDismissal', 'onOpenRequest', 'onOpenChange']) delete next[key];
        const trigger = optionalPart(root, 'trigger');
        return {
            ...next,
            trigger,
            backdropDismiss: options.preventDismissal !== true,
            keyboardDismissDisabled: options.preventDismissal === true,
            onOpenChange: (open: boolean) => {
                if (open) {
                    if (!stackScope) {
                        stackScope = life.child('stack');
                        joinSheetStack(doc, token, stackScope);
                    }
                    owner.send({ type: 'OPENED', g: measure() });
                } else {
                    leaveStack();
                    owner.send({ type: 'CLOSED' });
                }
                current.onOpenChange?.(open);
            },
            onOpenRequest: (request: DialogOpenRequest) => current.onOpenRequest?.(request),
        } as DialogOptions;
    };

    subscribeSheetStack(doc, life, projectStack);
    dialogHandle = attachDialog(dialog, dialogOptions(initial));

    // ----- pointer listeners (routed by state) -----
    const eligible = (target: EventTarget | null): boolean => {
        if (!(target instanceof Element)) return false;
        if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-ui-part="close"]')) return false;
        return target.closest('dialog') === dialog;
    };
    const scrollTopAt = (target: EventTarget | null): number | null => {
        if (!(target instanceof HTMLElement)) return null;
        for (let node: HTMLElement | null = target; node; node = node.parentElement) {
            if (node.scrollHeight > node.clientHeight && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node.scrollTop;
            if (node === dialog) break;
        }
        return null;
    };
    life.listen(dialog, 'pointerdown', (event) => {
        const e = event as PointerEvent;
        if (e.button !== 0 || !dialog.open || !eligible(e.target)) return;
        owner.send({ type: 'START', pointerId: e.pointerId, along: alongOf(e.clientX, e.clientY) });
    });
    life.listen(dialog, 'pointermove', (event) => {
        if (owner.snapshot.state !== 'tracking') return;
        const e = event as PointerEvent;
        owner.send({ type: 'MOVE', pointerId: e.pointerId, along: alongOf(e.clientX, e.clientY), g: measure(), scrollTop: scrollTopAt(e.target), event: e });
    });
    life.listen(dialog, 'pointerup', (event) => {
        if (owner.snapshot.state !== 'tracking') return;
        const e = event as PointerEvent;
        owner.send({ type: 'END', pointerId: e.pointerId, along: alongOf(e.clientX, e.clientY), g: measure(), event: e });
    });
    life.listen(dialog, 'pointercancel', () => {
        if (owner.snapshot.state !== 'tracking') return;
        owner.send({ type: 'CANCEL', g: measure() });
    });

    // A size change re-resolves snap geometry; a percentage snap keeps its meaning (S-03).
    const sizes = new ResizeObserver(() => owner.send({ type: 'SYNC', g: measure() }));
    sizes.observe(dialog);
    life.observe(sizes);

    return {
        get open() {
            return dialogHandle?.open ?? false;
        },
        show(invoker) {
            dialogHandle?.show(invoker);
        },
        hide() {
            dialogHandle?.hide();
        },
        update(options) {
            if (!life.alive) return;
            validateOptions(options);
            const previous = current;
            current = options;
            try {
                dialogHandle?.update(dialogOptions(options));
            } catch (error: unknown) {
                current = previous;
                throw error;
            }
            owner.send({ type: 'SYNC', g: measure() });
        },
        refresh() {
            if (!life.alive) return;
            owner.send({ type: 'SYNC', g: measure() });
            dialogHandle?.refresh();
        },
        destroy() {
            dialogHandle?.destroy();
            life.destroy();
        },
    };
}
