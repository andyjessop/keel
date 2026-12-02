/**
 * Pointer movement and bounded adjustment (K21).
 *
 * `trackPointer` captures one pointer on an element and reports positions
 * relative to a reference rectangle until release, cancellation or lost
 * capture. Its listeners and the capture are owned by a child scope, so
 * destroying the attachment mid-gesture releases everything. `stepForKey`
 * maps keys to value steps for sliders and two-dimensional areas.
 */
import type { Direction, Orientation } from './navigation';
import type { Scope } from './scope';

export interface PointerSample {
    /** Pointer position as a fraction (0..1, clamped) of the reference rectangle. */
    readonly x: number;
    readonly y: number;
    readonly clientX: number;
    readonly clientY: number;
    readonly pointerType: string;
    readonly event: PointerEvent;
}

export interface TrackOptions {
    /** Element whose bounding rectangle defines 0..1 coordinates. */
    readonly reference: Element;
    readonly onMove: (sample: PointerSample) => void;
    /** `cancelled` is true for pointercancel or lost capture. */
    readonly onEnd: (sample: PointerSample | null, cancelled: boolean) => void;
}

function sample(reference: Element, event: PointerEvent): PointerSample {
    const rect = reference.getBoundingClientRect();
    const x = rect.width ? (event.clientX - rect.left) / rect.width : 0;
    const y = rect.height ? (event.clientY - rect.top) / rect.height : 0;
    return {
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y)),
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: event.pointerType,
        event,
    };
}

/**
 * Track the pointer that produced `down` on `target`. Returns a cancel function.
 * The first sample is reported immediately.
 */
export function trackPointer(scope: Scope, target: Element, down: PointerEvent, options: TrackOptions): () => void {
    const gesture = scope.child('gesture');
    const id = down.pointerId;
    let ended = false;
    const finish = (last: PointerSample | null, cancelled: boolean): void => {
        if (ended) return;
        ended = true;
        gesture.destroy();
        options.onEnd(last, cancelled);
    };
    gesture.capture(target, id);
    gesture.listen(target, 'pointermove', (event) => {
        const e = event as PointerEvent;
        if (e.pointerId === id) options.onMove(sample(options.reference, e));
    });
    gesture.listen(target, 'pointerup', (event) => {
        const e = event as PointerEvent;
        if (e.pointerId === id) finish(sample(options.reference, e), false);
    });
    gesture.listen(target, 'pointercancel', (event) => {
        if ((event as PointerEvent).pointerId === id) finish(null, true);
    });
    gesture.listen(target, 'lostpointercapture', (event) => {
        if ((event as PointerEvent).pointerId === id) finish(null, true);
    });
    options.onMove(sample(options.reference, down));
    return () => finish(null, true);
}

export interface KeyStep {
    /** Steps to move along the primary axis; positive increases the value. */
    readonly delta?: number;
    /** Jump to the minimum or maximum. */
    readonly to?: 'min' | 'max';
    /** Which axis of a two-dimensional control the key moves. */
    readonly axis: 'x' | 'y';
}

/**
 * Key handling for value adjusters. Arrow Up/Right increase (Right decreases
 * in RTL for horizontal controls), PageUp/PageDown move `pageSteps`, Home/End
 * jump to min/max. A vertical one-dimensional control maps both arrow axes.
 */
export function stepForKey(key: string, orientation: Orientation | 'both', direction: Direction, pageSteps: number): KeyStep | null {
    const rtl = direction === 'rtl';
    switch (key) {
        case 'ArrowUp':
            return { delta: 1, axis: 'y' };
        case 'ArrowDown':
            return { delta: -1, axis: 'y' };
        case 'ArrowRight':
            return { delta: rtl ? -1 : 1, axis: 'x' };
        case 'ArrowLeft':
            return { delta: rtl ? 1 : -1, axis: 'x' };
        case 'PageUp':
            return { delta: pageSteps, axis: orientation === 'horizontal' ? 'x' : 'y' };
        case 'PageDown':
            return { delta: -pageSteps, axis: orientation === 'horizontal' ? 'x' : 'y' };
        case 'Home':
            return { to: 'min', axis: orientation === 'vertical' ? 'y' : 'x' };
        case 'End':
            return { to: 'max', axis: orientation === 'vertical' ? 'y' : 'x' };
        default:
            return null;
    }
}
