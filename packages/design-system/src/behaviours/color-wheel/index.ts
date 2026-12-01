/**
 * `ui-color-wheel`: hue adjustment on a circular track. A press on the ring sets the
 * hue to the angle of the press, and a press on the thumb moves it by the pointer's
 * own movement. Keys step the hue, and the native range input is the form value and
 * the keyboard focus. The behaviour follows the pinned React Aria source, with the
 * differences recorded in docs/implementation/contracts/color-wheel.md. The element
 * (`src/elements/color-wheel.ts`) only supplies attributes, readiness and events.
 * Nothing here touches `window`, `document` or `HTMLElement` at module load, so the
 * module can be imported without a DOM.
 */
import { type Color, colorsEqual, parseColor } from '../../internal/color';
import { generateId, type Controller, lifetime, setValue } from '../../internal/controller';
import { observeFormReset } from '../../internal/field';
import { type PointerSample, trackPointer } from '../../internal/gesture';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { type Ctx, colorWheelMachine, type Effect, type EndReason, type Ev, type Reason, type Session, type State } from './machine';
import { adjustHue, angleOf, assertRadii, keyAdjustment, pointOf, previewCss, type Radii, valueText, withHue } from './model';
import { assertColorWheelOptions, scanStructure } from './native';

export type { EndReason, Reason } from './machine';
export type { Radii } from './model';
export { angleOf, assertRadii, decrementHue, incrementHue, keyAdjustment, pointOf, previewCss, valueText, withHue } from './model';
export { type ColorWheelStructure, scanStructure } from './native';
export { type Color, type ColorChannel, type ColorSpace, COLOR_CHANNELS, COLOR_SPACES } from '../../internal/color';

/** The request detail: the colour the controller wants to commit, and why. */
export interface ColorWheelRequest {
    readonly value: Color;
    readonly reason: Reason;
    readonly originalEvent?: Event;
}

/** Sent after an uncontrolled change has been accepted. Never sent for `update()`. */
export interface ColorWheelChange {
    readonly value: Color;
    readonly reason: Reason;
}

/** Sent once when an adjustment ends. `cancel` means the session ended without a release. */
export interface ColorWheelCommit {
    readonly value: Color;
    readonly reason: EndReason;
}

export interface ColorWheelOptions {
    /** An HSL or HSB colour, as a string or a Color. Controlled while defined. */
    value?: string | Color;
    /** The initial colour when `value` is not given. Defaults to hsl(0, 100%, 50%). */
    defaultValue?: string | Color;
    /** The outer radius of the ring, in CSS pixels from the track's centre. Required. */
    outerRadius: number;
    /** The inner radius of the ring. Required, and less than `outerRadius`. */
    innerRadius: number;
    disabled?: boolean;
    name?: string;
    form?: string;
    locale?: string;
    /** Return false (or call preventDefault on the element event) to reject a proposed change. */
    onValueRequest?: (request: ColorWheelRequest) => boolean | void;
    onValueChange?: (change: ColorWheelChange) => void;
    onValueCommit?: (commit: ColorWheelCommit) => void;
}

export interface ColorWheelHandle extends Controller<ColorWheelOptions> {
    update(options: ColorWheelOptions): void;
    refresh(): void;
    destroy(): void;
    /** The accepted colour, in HSL or HSB. */
    readonly value: Color;
    readonly defaultValue: Color;
    readonly disabled: boolean;
    /** True while a press or a key step is in progress. */
    readonly dragging: boolean;
}

interface Derived {
    readonly accepted: Color;
    readonly defaults: Color;
    readonly radii: Radii;
}

const DEFAULT_COLOR = parseColor('hsl(0, 100%, 50%)');

/** A colour in HSL or HSB. The wheel adjusts hue in either space; other spaces convert to HSL. */
function inWheelSpace(color: Color): Color {
    const space = color.getColorSpace();
    return space === 'hsl' || space === 'hsb' ? color : color.toFormat('hsl');
}

function resolve(value: string | Color): Color {
    return inWheelSpace(typeof value === 'string' ? parseColor(value) : value);
}

/**
 * Turn options into the accepted colour, its defaults and the ring. Throws for an
 * unsupported colour or an invalid ring, so the caller can refuse the whole snapshot.
 * `previous` is the state an update starts from: an uncontrolled colour is kept.
 */
function derive(options: ColorWheelOptions, previous: { accepted: Color; defaults: Color } | null): Derived {
    const radii = assertRadii(options.innerRadius, options.outerRadius);
    const accepted =
        options.value !== undefined
            ? resolve(options.value)
            : previous
              ? previous.accepted
              : resolve(options.defaultValue ?? DEFAULT_COLOR);
    const defaults = options.defaultValue !== undefined ? resolve(options.defaultValue) : previous ? previous.defaults : accepted;
    return { accepted, defaults, radii };
}

function reasonOf(pointerType: string): Reason {
    if (pointerType === 'touch') return 'touch';
    if (pointerType === 'pen') return 'pen';
    return 'pointer';
}

/** A mouse press that is not the primary button, or has Alt, Ctrl or Meta held, is not a press (useColorWheel.ts 231-236). */
function ignoredPress(pointer: PointerEvent): boolean {
    return pointer.pointerType === 'mouse' && (pointer.button !== 0 || pointer.altKey || pointer.ctrlKey || pointer.metaKey);
}

function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

/** True when the native input carries its own name: a label, a labelledby reference, or a `<label>`. */
function inputLabelled(input: HTMLInputElement): boolean {
    return input.hasAttribute('aria-label') || input.hasAttribute('aria-labelledby') || (input.labels?.length ?? 0) > 0;
}

export function attachColorWheel(root: HTMLElement, initial: ColorWheelOptions): ColorWheelHandle {
    assertColorWheelOptions(initial as unknown as Record<string, unknown>);
    const first = scanStructure(root);
    if (first.problem) throw new Error(first.problem);
    const track = first.track as HTMLElement;
    const thumb = first.thumb as HTMLElement;
    const input = first.input as HTMLInputElement;
    const controlled = initial.value !== undefined;

    const derived = derive(initial, null);
    let accepted: Color = derived.accepted;
    let defaults: Color = derived.defaults;
    let radii: Radii = derived.radii;
    let current: ColorWheelOptions = initial;

    const life = lifetime(root, 'color-wheel');
    let owner!: MachineOwner<State, Ctx, Ev>;
    let sessionScope: Scope | undefined;
    let formScope: Scope | undefined;
    // The gesture in progress. `position` is the thumb's point on the thumb radius, moved by each
    // pointer delta (the source's currentPosition). `last` is the previous pointer sample.
    let live = false;
    let position: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    // The colour the controller last proposed. A controlled host that accepts a request by applying it
    // echoes that colour back through update(); an echo keeps the drag's position (see update).
    let echoed: Color | null = null;
    // Read once, before any write, so a label the host gave the input is never replaced.
    const hostLabelled = inputLabelled(input);
    // The input's aria-label as the controller last left it. A different value means the host wrote the label,
    // and the controller then stops owning it (it is still observed, so a host write must not be overwritten).
    let labelWritten: string | null = null;
    let labelOwnedByHost = false;

    const localeNow = (): string => current.locale ?? localeOf(root);
    const disabledNow = (): boolean => current.disabled === true;
    const thumbRadius = (): number => (radii.inner + radii.outer) / 2;
    const focusInput = (): void => input.focus({ preventScroll: true });

    /**
     * The centre of the ring, in root coordinates. The hit test and the thumb both use the
     * track's measured centre, so they agree whatever size the host gave the track (SD-W4).
     */
    function trackCentre(): { x: number; y: number } {
        const frame = root.getBoundingClientRect();
        const rect = track.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2 - frame.left - root.clientLeft,
            y: rect.top + rect.height / 2 - frame.top - root.clientTop,
        };
    }

    /**
     * The native range input's label. The source names the input from `aria-label`, then
     * `aria-labelledby`, and otherwise from the channel name "Hue" (useColorWheel.ts 296-303).
     * The root's own labels are host input, so they are read and never written (CI-4).
     */
    function projectLabels(locale: string): void {
        if (hostLabelled) return;
        if (input.getAttribute('aria-label') !== labelWritten) labelOwnedByHost = true;
        if (labelOwnedByHost) return;
        const rawLabel = root.getAttribute('aria-label') ?? '';
        const label = rawLabel.trim() === '' ? null : rawLabel;
        const references = (root.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
        if (label !== null && references.length > 0) {
            // Both: the source's own name includes the input itself, first (useLabels), so the input gets an id.
            if (!input.id) life.attr(input, 'id', generateId(input.ownerDocument, 'color-wheel'));
            life.attr(input, 'aria-label', label);
            life.tokens(input, 'aria-labelledby', [input.id, ...references]);
        } else if (label !== null) {
            life.attr(input, 'aria-label', label);
            life.tokens(input, 'aria-labelledby', []);
        } else if (references.length > 0) {
            life.restoreAttrs(input, ['aria-label']);
            life.tokens(input, 'aria-labelledby', references);
        } else {
            life.attr(input, 'aria-label', accepted.getChannelName('hue', locale));
            life.tokens(input, 'aria-labelledby', []);
        }
        labelWritten = input.getAttribute('aria-label');
    }

    function projectInput(): void {
        const locale = localeNow();
        const range = accepted.getChannelRange('hue');
        life.attr(input, 'min', String(range.minValue));
        life.attr(input, 'max', String(range.maxValue));
        life.attr(input, 'step', String(range.step));
        // The attribute is the default, so a form reset returns to it; the property is the accepted hue.
        life.attr(input, 'value', String(defaults.getChannelValue('hue')));
        setValue(input, String(accepted.getChannelValue('hue')));
        life.attr(input, 'aria-valuetext', valueText(accepted, locale));
        if (disabledNow()) life.attr(input, 'disabled', '');
        else life.restoreAttrs(input, ['disabled']);
        if (current.name !== undefined) life.attr(input, 'name', current.name);
        else life.restoreAttrs(input, ['name']);
        if (current.form !== undefined) life.attr(input, 'form', current.form);
        else life.restoreAttrs(input, ['form']);
        projectLabels(locale);
    }

    /** Every accepted change writes the owned DOM: the thumb's place, its preview, the state tokens and the input. */
    function project(): void {
        if (!life.alive) return;
        const disabled = disabledNow();
        const centre = trackCentre();
        const place = pointOf(accepted.getChannelValue('hue'), thumbRadius());
        life.style(root, 'position', 'relative');
        life.style(track, 'touch-action', 'none');
        life.style(thumb, 'position', 'absolute');
        life.style(thumb, 'left', `${(centre.x + place.x).toFixed(3)}px`);
        life.style(thumb, 'top', `${(centre.y + place.y).toFixed(3)}px`);
        life.style(thumb, 'transform', 'translate(-50%, -50%)');
        life.style(thumb, 'touch-action', 'none');
        life.style(thumb, '--ui-color-wheel-preview', previewCss(accepted));
        projectExtension(life, thumb, 'data-ui-dragging', owner.snapshot.context.session ? 'true' : null);
        projectTokens(life, root, [disabled && 'disabled']);
        projectTokens(life, track, [disabled && 'disabled']);
        projectTokens(life, thumb, [disabled && 'disabled']);
        projectInput();
    }

    function reportOn(work: () => void): void {
        try {
            work();
        } catch (error: unknown) {
            reportHostError(root, error);
        }
    }

    /** Propose `next`. Returns true when the change was not rejected. */
    function propose(next: Color, reason: Reason, event?: Event): boolean {
        if (colorsEqual(next, accepted)) return false;
        let cancelled = false;
        const detail: ColorWheelRequest = { value: next, reason, ...(event ? { originalEvent: event } : {}) };
        // Recorded before the request runs: a host may apply the colour synchronously inside the request.
        echoed = next;
        reportOn(() => {
            cancelled = current.onValueRequest?.(detail) === false;
        });
        if (cancelled) {
            echoed = null;
            return false;
        }
        // Controlled: the host owns the colour, so the display waits for its next `value`.
        if (controlled) return true;
        accepted = next;
        project();
        reportOn(() => current.onValueChange?.({ value: next, reason }));
        return true;
    }

    function startSession(kind: Session['kind'], pointerId: number | null, reason: Reason, down?: PointerEvent): void {
        const event: Ev = { type: 'START', kind, pointerId, reason, radii: { ...radii }, ...(down ? { down } : {}) };
        owner.send(event);
        project();
    }

    function endSession(reason: Reason | 'cancel'): void {
        if (reason === 'cancel') owner.send({ type: 'CANCEL' });
        else owner.send({ type: 'END', reason });
        project();
    }

    /**
     * A press on the ring. It sets the hue to the press's angle at once, as the source does
     * (useColorWheel.ts 180-197), and then the drag follows the pointer. A press outside the
     * ring, on a zero-sized track, or while a session runs does nothing.
     */
    function onTrackDown(pointer: PointerEvent): void {
        if (!owner.alive || disabledNow() || owner.snapshot.state !== 'idle' || ignoredPress(pointer)) return;
        const rect = track.getBoundingClientRect();
        if (!(rect.width > 0 && rect.height > 0)) return;
        const x = pointer.clientX - (rect.left + rect.width / 2);
        const y = pointer.clientY - (rect.top + rect.height / 2);
        const radius = Math.hypot(x, y);
        // Strictly between the radii, as the source tests it (useColorWheel.ts 184-189).
        if (!(radii.inner < radius && radius < radii.outer)) return;
        pointer.preventDefault();
        const reason = reasonOf(pointer.pointerType);
        propose(withHue(accepted, angleOf(x, y, radius)), reason, pointer);
        focusInput();
        startSession('track', pointer.pointerId, reason, pointer);
    }

    /** A press on the thumb starts a session without moving the hue (useColorWheel.ts 260-291). */
    function onThumbDown(pointer: PointerEvent): void {
        if (!owner.alive || disabledNow() || owner.snapshot.state !== 'idle' || ignoredPress(pointer)) return;
        pointer.preventDefault();
        const reason = reasonOf(pointer.pointerType);
        focusInput();
        startSession('thumb', pointer.pointerId, reason, pointer);
    }

    /** Keys: arrows and PageUp/PageDown step the hue and commit at once, one keystroke per session. Home and End stay native. */
    function onKeyDown(event: KeyboardEvent): void {
        if (!owner.alive || disabledNow() || owner.snapshot.state !== 'idle') return;
        const action = keyAdjustment(event.key, event);
        if (!action) return;
        event.preventDefault();
        startSession('key', null, 'keyboard');
        propose(adjustHue(accepted, action.sign, action.page), 'keyboard', event);
        endSession('keyboard');
    }

    /** A trusted input event on the range input, for example from an assistive technology. It is a change, not a session, so it commits nothing. */
    function onNativeInput(event: Event): void {
        if (!owner.alive || disabledNow() || !event.isTrusted) return;
        const value = Number.parseFloat(input.value);
        if (Number.isFinite(value)) propose(withHue(accepted, value), 'native', event);
        project();
    }

    function onPointerMove(sample: PointerSample): void {
        if (!live || !owner.alive) return;
        if (last === null) {
            // The press itself sets the origin only, as useMove's onPointerDown does.
            last = { x: sample.clientX, y: sample.clientY };
            position = null;
            return;
        }
        const dx = sample.clientX - last.x;
        const dy = sample.clientY - last.y;
        // A sample that did not move is not a move (useMove.ts 51-53).
        if (dx === 0 && dy === 0) return;
        last = { x: sample.clientX, y: sample.clientY };
        // Relative to the thumb's own point, so the drag follows the pointer's movement (useColorWheel.ts 98-111).
        const from = position ?? pointOf(accepted.getChannelValue('hue'), thumbRadius());
        position = { x: from.x + dx, y: from.y + dy };
        const reason = owner.snapshot.context.session?.reason ?? 'pointer';
        propose(withHue(accepted, angleOf(position.x, position.y, thumbRadius())), reason);
        project();
    }

    const run = (effect: Effect, self: MachineOwner<State, Ctx, Ev>): void => {
        switch (effect.type) {
            case 'track': {
                live = true;
                position = null;
                last = null;
                const scope = life.child('gesture');
                sessionScope = scope;
                const target = self.snapshot.context.session?.kind === 'thumb' ? thumb : track;
                trackPointer(scope, target, effect.down, {
                    reference: track,
                    onMove: (sample) => onPointerMove(sample),
                    onEnd: (_sample, cancelled) => {
                        if (!self.alive || !live) return;
                        const reason = self.snapshot.context.session?.reason ?? 'pointer';
                        endSession(cancelled ? 'cancel' : reason);
                        focusInput();
                    },
                });
                return;
            }
            case 'release':
                live = false;
                position = null;
                last = null;
                sessionScope?.destroy();
                sessionScope = undefined;
                return;
            case 'commit': {
                const callbacks = current;
                reportOn(() => callbacks.onValueCommit?.({ value: accepted, reason: effect.reason }));
                return;
            }
            case 'detached':
                formScope?.destroy();
                formScope = undefined;
                life.destroy();
                self.stop();
                return;
        }
    };

    owner = createOwner(colorWheelMachine, { state: 'idle', context: { session: null, generation: 0 } }, {
        owner: 'color-wheel',
        commit: () => undefined,
        run,
    });
    life.defer(() => owner.stop());

    try {
        formScope = life.child('form');
        // A form reset restores the default colour after the browser has restored the native input (contract 4.7).
        observeFormReset(formScope, input, ({ cancelled }) => {
            if (cancelled || !owner.alive) return;
            propose(defaults.toFormat(accepted.getColorSpace()), 'reset');
            project();
        });
        life.listen(track, 'pointerdown', (event) => onTrackDown(event as PointerEvent));
        life.listen(thumb, 'pointerdown', (event) => onThumbDown(event as PointerEvent));
        life.listen(root, 'keydown', (event) => onKeyDown(event as KeyboardEvent));
        life.listen(input, 'input', (event) => onNativeInput(event));
        // The thumb is placed from the track's measured centre, so a change in the size of the root or the track
        // re-places it. (A pure move of the track without a size change is picked up by the next projection only.)
        if (typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(() => {
                if (owner.alive) project();
            });
            observer.observe(root);
            observer.observe(track);
            life.observe(observer);
        }
        project();
    } catch (error: unknown) {
        owner.stop();
        sessionScope?.destroy();
        formScope?.destroy();
        life.destroy();
        throw error;
    }

    return {
        update(options) {
            if (!owner.alive) return;
            assertColorWheelOptions(options as unknown as Record<string, unknown>);
            if ((options.value !== undefined) !== controlled) {
                throw new TypeError('A color wheel cannot switch between controlled and uncontrolled');
            }
            const scan = scanStructure(root);
            if (scan.problem) throw new Error(scan.problem);
            if (scan.track !== track || scan.thumb !== thumb || scan.input !== input) {
                throw new Error('A color wheel part change needs a reattach, not an update');
            }
            // Derive first: a refused snapshot throws here and leaves the controller as it was.
            const next = derive(options, { accepted, defaults });
            const previous = current;
            // A change to the ring or to `disabled` ends a session in progress before the new configuration applies.
            const ringChanged = next.radii.inner !== radii.inner || next.radii.outer !== radii.outer;
            const disabledChanged = (previous.disabled === true) !== (options.disabled === true);
            if ((ringChanged || disabledChanged) && owner.snapshot.state === 'dragging') endSession('cancel');
            // A replaced colour is a new starting point: the drag continues from it, not from the old thumb point.
            // The exception is the host echoing a request the controller just made. Re-anchoring on the echo would
            // restart the drag from the rounded hue on every move, which the source does not do (it keeps its position).
            const echo = echoed !== null && colorsEqual(next.accepted, echoed);
            if (!echo && !colorsEqual(next.accepted, accepted)) position = null;
            echoed = null;
            current = options;
            accepted = next.accepted;
            defaults = next.defaults;
            radii = next.radii;
            project();
        },
        refresh() {
            if (!owner.alive) return;
            const scan = scanStructure(root);
            if (scan.problem) throw new Error(scan.problem);
            project();
        },
        destroy() {
            if (!owner.alive) return;
            owner.send({ type: 'DESTROY' });
        },
        get value() {
            return accepted;
        },
        get defaultValue() {
            return defaults;
        },
        get disabled() {
            return disabledNow();
        },
        get dragging() {
            return owner.snapshot.state === 'dragging';
        },
    };
}
