/**
 * `ui-color-area`: a two-dimensional colour editor made of two native range
 * inputs (x and y channel) and a positioned thumb over a pointer surface. The
 * behaviour follows the pinned React Aria source, with the differences recorded
 * in docs/implementation/contracts/color-area.md. Behaviour lives here and in
 * `machine.ts`; the element (`src/elements/color-area.ts`) only supplies
 * attributes, readiness and events. Nothing here touches `window`, `document` or
 * `HTMLElement` at module load, so the module can be imported without a DOM.
 */
import { type Color, type ColorChannel, type ColorSpace, colorsEqual } from '../../internal/color';
import { type Controller, lifetime, setValue } from '../../internal/controller';
import { observeFormReset } from '../../internal/field';
import { trackPointer } from '../../internal/gesture';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Direction } from '../../internal/navigation';
import { directionOf } from '../../internal/navigation';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import {
    type Axes,
    type Axis,
    AREA_STRINGS,
    assertSpace,
    axesOf,
    colorFromPoint,
    defaultInputLabel,
    keyAmount,
    keyStep,
    previewCss,
    resolveColor,
    stepChannel,
    thumbFraction,
    thumbPlacement,
    valueText,
    WHITE,
} from './model';
import { colorAreaMachine, type Ctx, type Effect, type EndReason, type Ev, type Reason, type State } from './machine';
import { assertColorAreaOptions, scanStructure } from './native';

export type { Reason, EndReason } from './machine';
export type { Axes, Axis } from './model';
export { COLOR_CHANNELS, COLOR_SPACES, type Color, type ColorChannel, type ColorSpace } from '../../internal/color';
export { AREA_STRINGS, previewCss, thumbFraction, thumbPlacement, colorFromPoint, stepChannel, valueText, keyStep } from './model';
export { scanStructure, type ColorAreaStructure } from './native';

/** The request detail: the colour the controller wants to commit, and why. */
export interface ColorAreaRequest {
    readonly value: Color;
    readonly reason: Reason;
    readonly originalEvent?: Event;
}

/** Sent after an uncontrolled change has been accepted. Never sent for `update()`. */
export interface ColorAreaChange {
    readonly value: Color;
    readonly reason: Reason;
}

/** Sent once when an adjustment ends. `cancel` means the session ended without a release. */
export interface ColorAreaCommit {
    readonly value: Color;
    readonly reason: EndReason;
}

export interface ColorAreaOptions {
    /** A colour string or a Color. Controlled while defined. */
    value?: string | Color;
    /** The initial colour when `value` is not given. Defaults to white (#ffffff). */
    defaultValue?: string | Color;
    colorSpace?: ColorSpace;
    xChannel?: ColorChannel;
    yChannel?: ColorChannel;
    xName?: string;
    yName?: string;
    form?: string;
    disabled?: boolean;
    locale?: string;
    /** Return false (or call preventDefault on the element event) to reject a proposed change. */
    onValueRequest?: (request: ColorAreaRequest) => boolean | void;
    onValueChange?: (change: ColorAreaChange) => void;
    onValueCommit?: (commit: ColorAreaCommit) => void;
}

export interface ColorAreaHandle extends Controller<ColorAreaOptions> {
    update(options: ColorAreaOptions): void;
    refresh(): void;
    destroy(): void;
    /** The accepted colour, in the colour space of the area. */
    readonly value: Color;
    readonly defaultValue: Color;
    readonly disabled: boolean;
    readonly axes: Axes;
    /** True while a pointer press or a key step is in progress. */
    readonly dragging: boolean;
}

interface Derived {
    readonly accepted: Color;
    readonly defaults: Color;
    readonly axes: Axes;
}

function reasonOf(pointerType: string): Reason {
    if (pointerType === 'touch') return 'touch';
    if (pointerType === 'pen') return 'pen';
    return 'pointer';
}

function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

/**
 * Turn options into the accepted colour, its defaults and its axes. Throws a
 * ColorError (unsupported colour, unknown or contradictory channel) or a
 * TypeError, so the caller can refuse the whole snapshot. `previous` is the state
 * an update starts from: an uncontrolled colour is kept, and only converted when
 * the colour space changes.
 */
function derive(options: ColorAreaOptions, previous: { accepted: Color; defaults: Color } | null): Derived {
    const space = options.colorSpace;
    assertSpace(space);
    const accepted =
        options.value !== undefined
            ? resolveColor(options.value, space)
            : previous
              ? resolveColor(previous.accepted, space)
              : resolveColor(options.defaultValue ?? WHITE, space);
    let defaults: Color;
    if (options.defaultValue !== undefined) defaults = resolveColor(options.defaultValue, space);
    else if (previous) defaults = previous.defaults;
    else defaults = accepted;
    const axes = axesOf(accepted, options.xChannel, options.yChannel);
    return { accepted, defaults, axes: { x: axes.x, y: axes.y, z: axes.z } };
}

export function attachColorArea(root: HTMLElement, initial: ColorAreaOptions = {}): ColorAreaHandle {
    assertColorAreaOptions(initial as Record<string, unknown>);
    const first = scanStructure(root);
    if (first.problem) throw new Error(first.problem);
    const area = first.area as HTMLElement;
    const thumb = first.thumb as HTMLElement;
    const xInput = first.xInput as HTMLInputElement;
    const yInput = first.yInput as HTMLInputElement;
    const controlled = initial.value !== undefined;

    let derived = derive(initial, null);
    let accepted: Color = derived.accepted;
    let defaults: Color = derived.defaults;
    let axes: Axes = derived.axes;
    let current: ColorAreaOptions = initial;

    const life = lifetime(root, 'color-area');
    let owner!: MachineOwner<State, Ctx, Ev>;
    let sessionScope: Scope | undefined;
    let formScope: Scope | undefined;
    let roleOwned = false;
    // Geometry of the press in progress: the fraction the thumb is at, and the last pointer sample.
    let live = false;
    let position: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    // Source focusedInput, and the two source "value changed" flags (useColorArea.ts 94, 106-107).
    let focusedAxis: Axis | null = null;
    let keyboardChanged = false;
    let inputChanged = false;
    // The root's aria-label is host input and controller output (colour-swatch CI-4): the host's value is
    // kept here, and `rootWritten` is what the controller last wrote, so a different value means the host changed it.
    let hostLabel: string | null = root.getAttribute('aria-label');
    let rootWritten: string | null = hostLabel;
    // Host labels are read once, before any write, so an input the host labelled keeps its label.
    const hostLabelled = { x: inputLabelled(xInput), y: inputLabelled(yInput) };

    function inputLabelled(input: HTMLInputElement): boolean {
        return input.hasAttribute('aria-label') || input.hasAttribute('aria-labelledby') || (input.labels?.length ?? 0) > 0;
    }

    const direction = (): Direction => directionOf(root);
    const localeNow = (): string => current.locale ?? localeOf(root);
    const disabledNow = (): boolean => current.disabled === true;
    const afterInput = (): boolean => keyboardChanged || inputChanged;

    // --- projection: every accepted change writes the owned DOM (contract section 6) ---------
    function tabIndexFor(axis: Axis): string | null {
        if (axis === 'x') return focusedAxis === 'y' ? '-1' : null;
        return focusedAxis === 'y' ? null : '-1';
    }
    function hiddenFor(axis: Axis): string | null {
        if (keyboardChanged) return null;
        if (axis === 'x') return focusedAxis === 'y' ? 'true' : null;
        return focusedAxis === 'y' ? null : 'true';
    }

    function projectInput(input: HTMLInputElement, axis: Axis, orientation: 'horizontal' | 'vertical', name: string | undefined, form: string | undefined, labelled: boolean): void {
        const channel = axes[axis];
        const range = accepted.getChannelRange(channel);
        const locale = localeNow();
        const display = accepted.withChannelValue('alpha', 1);
        const reference = defaults.toFormat(accepted.getColorSpace());
        life.attr(input, 'min', String(range.minValue));
        life.attr(input, 'max', String(range.maxValue));
        life.attr(input, 'step', String(range.step));
        life.attr(input, 'value', String(reference.getChannelValue(channel)));
        setValue(input, String(accepted.getChannelValue(channel)));
        life.attr(input, 'aria-roledescription', AREA_STRINGS.twoDimensionalSlider);
        life.attr(input, 'aria-valuetext', valueText(display, axes, channel, locale, afterInput()));
        life.attr(input, 'aria-orientation', orientation);
        life.attr(input, 'tabindex', tabIndexFor(axis));
        life.attr(input, 'aria-hidden', hiddenFor(axis));
        if (disabledNow()) life.attr(input, 'disabled', '');
        else life.restoreAttrs(input, ['disabled']);
        if (name !== undefined) life.attr(input, 'name', name);
        else life.restoreAttrs(input, ['name']);
        if (form !== undefined) life.attr(input, 'form', form);
        else life.restoreAttrs(input, ['form']);
        if (!labelled) life.attr(input, 'aria-label', defaultInputLabel(hostLabel));
        else life.restoreAttrs(input, ['aria-label']);
    }

    /**
     * The group name: the source composes "{aria-label}, Color picker" when the host gives a label, and writes
     * nothing otherwise on desktop (useColorArea.ts lines 499-505). A host value that differs from the last write
     * is a new host value; it is recorded before the composed one is written, so destroy restores the host's value.
     */
    function projectGroupLabel(): void {
        const now = root.getAttribute('aria-label');
        if (now !== rootWritten) {
            // Dropping the record without writing keeps the host's new value and makes it the one destroy restores.
            life.restoreAttrs(root, ['aria-label']);
            hostLabel = now;
        }
        const label = hostLabel?.trim() ?? '';
        if (label !== '') life.attr(root, 'aria-label', `${label}, ${AREA_STRINGS.colorPicker}`);
        else life.restoreAttrs(root, ['aria-label']);
        rootWritten = root.getAttribute('aria-label');
    }

    function project(): void {
        if (!life.alive) return;
        const dir = direction();
        const disabled = disabledNow();
        projectGroupLabel();
        const place = thumbPlacement(thumbFraction(accepted, axes), dir);
        life.style(area, 'position', 'relative');
        life.style(area, 'touch-action', 'none');
        life.style(thumb, 'position', 'absolute');
        life.style(thumb, 'left', `${place.left}%`);
        life.style(thumb, 'top', `${place.top}%`);
        life.style(thumb, 'transform', 'translate(-50%, -50%)');
        life.style(thumb, 'touch-action', 'none');
        life.style(thumb, '--ui-color-area-preview', previewCss(accepted));
        life.attr(thumb, 'role', 'presentation');
        projectExtension(life, thumb, 'data-ui-dragging', owner.snapshot.context.session ? 'true' : null);
        projectTokens(life, thumb, [disabled && 'disabled']);
        if (roleOwned) life.attr(root, 'role', 'group');
        projectTokens(life, root, [disabled && 'disabled']);
        projectInput(xInput, 'x', 'horizontal', current.xName, current.form, hostLabelled.x);
        projectInput(yInput, 'y', 'vertical', current.yName, current.form, hostLabelled.y);
    }

    // --- value protocol: one request per proposed change, then accept (uncontrolled) or wait for the host ----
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
        const detail: ColorAreaRequest = { value: next, reason, ...(event ? { originalEvent: event } : {}) };
        reportOn(() => {
            cancelled = current.onValueRequest?.(detail) === false;
        });
        if (cancelled) return false;
        // Controlled: the host owns the value, so the display waits for its next `value` update.
        if (controlled) return true;
        accepted = next;
        project();
        reportOn(() => current.onValueChange?.({ value: next, reason }));
        return true;
    }

    // --- sessions: the owner decides; these functions run the DOM and host effects ------------
    function focusAxis(axis: Axis): void {
        (axis === 'x' ? xInput : yInput).focus({ preventScroll: true });
    }

    function startSession(kind: 'area' | 'thumb' | 'key', pointerId: number | null, reason: Reason, down?: PointerEvent): void {
        owner.send({ type: 'START', kind, pointerId, reason, ...(down ? { down } : {}) } as Ev);
        project();
    }

    function endSession(reason: Reason | 'cancel'): void {
        if (reason === 'cancel') owner.send({ type: 'CANCEL' });
        else owner.send({ type: 'END', reason });
        project();
    }

    /** Pointer press: a press on the thumb moves nothing at once; a press on the area jumps the thumb there. */
    function onPointerDown(pointer: PointerEvent): void {
        if (!owner.alive || disabledNow() || owner.snapshot.state !== 'idle') return;
        if (pointer.pointerType === 'mouse' && (pointer.button !== 0 || pointer.altKey || pointer.ctrlKey || pointer.metaKey)) return;
        // A press in the area is always the controller's: the browser's native range drag is suppressed.
        pointer.preventDefault();
        const onThumb = thumb.contains(pointer.target as Node);
        const reason = reasonOf(pointer.pointerType);
        const rect = area.getBoundingClientRect();
        keyboardChanged = false;
        if (!onThumb) {
            if (!(rect.width > 0 && rect.height > 0)) return;
            let x = (pointer.clientX - rect.left) / rect.width;
            const y = (pointer.clientY - rect.top) / rect.height;
            if (direction() === 'rtl') x = 1 - x;
            if (x < 0 || x > 1 || y < 0 || y > 1) return;
            propose(colorFromPoint(accepted, axes, x, y), reason, pointer);
            project();
        }
        focusAxis('x');
        startSession(onThumb ? 'thumb' : 'area', pointer.pointerId, reason, pointer);
    }

    /** Keys: arrows and page keys adjust one channel and commit at once, as react-aria does per keystroke. */
    function onKeyDown(event: KeyboardEvent): void {
        if (!owner.alive || disabledNow() || owner.snapshot.state !== 'idle') return;
        const step = keyStep(event.key, direction());
        if (!step) return;
        const arrow = event.key.startsWith('Arrow');
        // Page and Home/End shortcuts match only unmodified keys; anything else stays native.
        if (!arrow && (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        const channel = axes[step.axis];
        const amount = keyAmount(accepted, channel, step, event.shiftKey);
        startSession('key', null, 'keyboard');
        keyboardChanged = true;
        focusedAxis = step.axis;
        focusAxis(step.axis);
        propose(stepChannel(accepted, channel, step.sign, amount), 'keyboard', event);
        endSession('keyboard');
    }

    /** Native input events from the range inputs (for example an assistive technology adjustment). */
    function onNativeInput(event: Event): void {
        if (!owner.alive || disabledNow() || !event.isTrusted) return;
        const input = event.target as HTMLInputElement;
        const axis: Axis = input === xInput ? 'x' : 'y';
        const value = Number.parseFloat(input.value);
        inputChanged = true;
        if (Number.isFinite(value)) propose(accepted.withChannelValue(axes[axis], value), 'native', event);
        project();
    }

    function onPointerMove(sample: { clientX: number; clientY: number }): void {
        if (!live || !owner.alive) return;
        if (last === null || position === null) {
            // The first sample is the press itself (or the start of tracking), so it sets the origin only.
            last = { x: sample.clientX, y: sample.clientY };
            position = thumbFraction(accepted, axes);
            return;
        }
        const rect = area.getBoundingClientRect();
        if (!(rect.width > 0 && rect.height > 0)) return;
        const dx = sample.clientX - last.x;
        const dy = sample.clientY - last.y;
        last = { x: sample.clientX, y: sample.clientY };
        // Relative to the thumb's own position, as the source does (useColorArea.ts lines 212-214).
        position = {
            x: position.x + ((direction() === 'rtl' ? -1 : 1) * dx) / rect.width,
            y: position.y + dy / rect.height,
        };
        const reason = owner.snapshot.context.session?.reason ?? 'pointer';
        propose(colorFromPoint(accepted, axes, position.x, position.y), reason);
        project();
    }

    // --- effects ------------------------------------------------------------------------------
    const run = (effect: Effect, self: MachineOwner<State, Ctx, Ev>): void => {
        switch (effect.type) {
            case 'track': {
                live = true;
                position = null;
                last = null;
                const scope = life.child('gesture');
                sessionScope = scope;
                trackPointer(scope, area, effect.down, {
                    reference: area,
                    onMove: (sample) => onPointerMove(sample),
                    onEnd: (_sample, cancelled) => {
                        if (!self.alive || !live) return;
                        const reason = self.snapshot.context.session?.reason ?? 'pointer';
                        endSession(cancelled ? 'cancel' : reason);
                        focusAxis(focusedAxis ?? 'x');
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
            case 'stopped':
                formScope?.destroy();
                formScope = undefined;
                life.destroy();
                self.stop();
                return;
        }
    };

    owner = createOwner(colorAreaMachine, { state: 'idle', context: { session: null, generation: 0 } }, {
        owner: 'color-area',
        commit: () => undefined,
        run,
    });
    life.defer(() => owner.stop());

    try {
        roleOwned = !root.hasAttribute('role');
        formScope = life.child('form');
        // Form reset: restore the default after the browser has restored the native inputs (contract 4.7).
        observeFormReset(formScope, xInput, ({ cancelled }) => {
            if (cancelled || !owner.alive) return;
            const target = defaults.toFormat(accepted.getColorSpace());
            propose(target, 'reset');
            project();
        });
        life.listen(area, 'pointerdown', (event) => onPointerDown(event as PointerEvent));
        life.listen(area, 'keydown', (event) => onKeyDown(event as KeyboardEvent));
        life.listen(area, 'input', (event) => onNativeInput(event));
        life.listen(area, 'focusin', (event) => {
            const target = event.target;
            focusedAxis = target === xInput ? 'x' : target === yInput ? 'y' : focusedAxis;
            project();
        });
        life.listen(area, 'focusout', (event) => {
            const next = (event as FocusEvent).relatedTarget as Node | null;
            if (next && area.contains(next)) return;
            keyboardChanged = false;
            inputChanged = false;
            project();
        });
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
            assertColorAreaOptions(options as Record<string, unknown>);
            if ((options.value !== undefined) !== controlled) {
                throw new TypeError('A color area cannot switch between controlled and uncontrolled');
            }
            const scan = scanStructure(root);
            if (scan.problem) throw new Error(scan.problem);
            if (scan.area !== area || scan.thumb !== thumb || scan.xInput !== xInput || scan.yInput !== yInput) {
                throw new Error('A color area part change needs a reattach, not an update');
            }
            // Derive first: a refused snapshot throws here and leaves the controller as it was.
            const next = derive(options, { accepted, defaults });
            // A colour value reconciles an adjustment in progress; a configuration change (space, channels, disabled) ends it.
            const previous = current;
            const configurationChanged =
                previous.colorSpace !== options.colorSpace ||
                previous.xChannel !== options.xChannel ||
                previous.yChannel !== options.yChannel ||
                (previous.disabled === true) !== (options.disabled === true);
            if (configurationChanged && owner.snapshot.state === 'dragging') endSession('cancel');
            current = options;
            accepted = next.accepted;
            defaults = next.defaults;
            axes = next.axes;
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
            return defaults.toFormat(accepted.getColorSpace());
        },
        get disabled() {
            return disabledNow();
        },
        get axes() {
            return { ...axes };
        },
        get dragging() {
            return owner.snapshot.state === 'dragging';
        },
    };
}
