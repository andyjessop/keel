/**
 * `ui-color-slider`: one native range input that adjusts one channel of a colour (hue, red, lightness, alpha and
 * so on). The accepted colour is the value owner. The channel is the only thing this controller changes, so every
 * other channel of the colour survives an edit. Behaviour lives here and in `machine.ts`; the element
 * (`src/elements/color-slider.ts`) supplies attributes, readiness and events.
 *
 * The pinned React Aria source is `useColorSlider.ts` and `useColorSliderState.ts` at aadf9e27. Differences are
 * recorded in docs/implementation/contracts/color-slider.md. Nothing here touches `window`, `document` or
 * `HTMLElement` at module load, so the module can be imported without a DOM.
 */
import { type Color, type ColorChannel, type ColorSpace, normalizeColor } from '../../internal/color';
import { type Controller, generateId, lifetime, setText, setValue } from '../../internal/controller';
import { observeFormReset } from '../../internal/field';
import { trackPointer } from '../../internal/gesture';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { directionOf } from '../../internal/navigation';
import type { Scope } from '../../internal/scope';
import { projectExtension, projectTokens } from '../../internal/state';
import { pressFraction, type Orientation, type Range, settledValue, thumbPlacement } from '../slider/model';
import { assertColorSliderOptions, scanStructure, type ColorSliderStructure } from './native';
import { displayColorOf, previewCss, rangeOf, valueText } from './model';
import { colorSliderMachine, type Ctx, type Effect, type EndReason, type Ev, type Reason, type ColorSliderState } from './machine';

export type { Reason, EndReason } from './machine';
export { COLOR_CHANNELS, COLOR_SPACES, type Color, type ColorChannel, type ColorSpace } from '../../internal/color';
export { scanStructure, type ColorSliderStructure } from './native';
export { displayColorOf, previewCss, rangeOf, valueText } from './model';

/** The request detail: the colour the controller wants to commit, and why. */
export interface ColorSliderRequest {
    readonly value: Color;
    readonly reason: Reason;
    readonly originalEvent?: Event;
}

/** Sent after an uncontrolled change has been accepted. Never sent for `update()`. */
export interface ColorSliderChange {
    readonly value: Color;
    readonly reason: Reason;
}

/** Sent once when an adjustment ends. `cancel` means the session ended without a release. */
export interface ColorSliderCommit {
    readonly value: Color;
    readonly reason: EndReason;
}

export interface ColorSliderOptions {
    /** The channel this slider adjusts. Required, and it must belong to the colour's space. */
    channel: ColorChannel;
    /** Converts the colour to this space before the channel is read. Without it the colour keeps its own space. */
    colorSpace?: ColorSpace;
    /** A colour string or a Color. Controlled while defined. */
    value?: string | Color;
    /** The default colour, used for reset. Required with no `value`. */
    defaultValue?: string | Color;
    orientation?: Orientation;
    disabled?: boolean;
    name?: string;
    form?: string;
    locale?: string;
    /** Return false (or call preventDefault on the element event) to reject a proposed change. */
    onValueRequest?: (request: ColorSliderRequest) => boolean | void;
    onValueChange?: (change: ColorSliderChange) => void;
    onValueCommit?: (commit: ColorSliderCommit) => void;
}

export interface ColorSliderHandle extends Controller<ColorSliderOptions> {
    update(options: ColorSliderOptions): void;
    refresh(): void;
    destroy(): void;
    /** The accepted colour, in the colour space of the slider. */
    readonly value: Color;
    /** The default colour, in the colour space of the slider. */
    readonly defaultValue: Color;
    readonly channel: ColorChannel;
    readonly colorSpace: ColorSpace;
    readonly orientation: Orientation;
    readonly disabled: boolean;
    /** The accepted channel value as the slider shows it, such as "50%" or "120°". */
    readonly formattedValue: string;
    /** True while a pointer press or a key step is in progress. */
    readonly dragging: boolean;
}

/** The colour configuration a set of options resolves to. Derived before anything changes, so a refusal leaves the slider as it was. */
interface Config {
    readonly colour: Color;
    readonly defaults: Color;
    readonly channel: ColorChannel;
    readonly space: ColorSpace | undefined;
    readonly range: Range;
    readonly pageSize: number;
}

function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

/**
 * Turn options into the colour configuration (source useColorSliderState.ts 59-87). `previous` is what an update
 * starts from: an uncontrolled colour and the default are kept, and only converted when the colour space changes.
 * Throws a ColorError for an unsupported colour or a channel outside the colour's space, or a TypeError when the
 * snapshot has no colour at all.
 */
function derive(options: ColorSliderOptions, previous: { colour: Color; defaults: Color } | null): Config {
    const space = options.colorSpace;
    const convert = (color: Color): Color => (space === undefined ? color : color.toFormat(space));
    let colour: Color;
    if (options.value !== undefined) colour = convert(normalizeColor(options.value));
    else if (previous) colour = convert(previous.colour);
    else if (options.defaultValue !== undefined) colour = convert(normalizeColor(options.defaultValue));
    else throw new TypeError('A color slider requires a value or a defaultValue');
    let defaults: Color;
    if (options.defaultValue !== undefined) defaults = convert(normalizeColor(options.defaultValue));
    else if (previous) defaults = convert(previous.defaults);
    else defaults = colour;
    // Throws a ColorError when the channel is not in the colour's space (the colour model's own rule).
    const range = rangeOf(colour, options.channel);
    const pageSize = colour.getChannelRange(options.channel).pageSize;
    return { colour, defaults, channel: options.channel, space, range, pageSize };
}

export function attachColorSlider(root: HTMLElement, initial: ColorSliderOptions): ColorSliderHandle {
    assertColorSliderOptions(initial);
    const first = scanStructure(root);
    if (first.problem) throw new Error(first.problem);
    const track = first.track as HTMLElement;
    const thumb = first.thumb as HTMLInputElement;
    const controlled = initial.value !== undefined;
    let cfg: Config = derive(initial, null);
    let current: ColorSliderOptions = initial;
    let structure: ColorSliderStructure = first;

    const life = lifetime(root, 'color-slider');
    const doc = root.ownerDocument;
    let owner!: MachineOwner<ColorSliderState, Ctx, Ev>;
    let sessionScope: Scope | undefined;
    let formScope: Scope | undefined;
    let roleOwned = false;
    let describedHost: string[] = [];
    // Whether the host labelled the root before attachment. A controller-written default name is used only without it.
    const hostLabelledAtAttach = root.hasAttribute('aria-labelledby');
    // The root's aria-label is host input and controller output (colour-swatch CI-4, colour-area decision 19):
    // hostLabel is the host's value, and rootWritten is what the controller last wrote.
    let hostLabel: string | null = root.getAttribute('aria-label');
    let rootWritten: string | null = hostLabel;

    const localeNow = (): string => current.locale ?? localeOf(root);
    const directionNow = () => directionOf(root);
    const disabledNow = (): boolean => current.disabled === true;

    /** The colour for a channel value, with every other channel of the current colour kept. */
    const colourWith = (value: number): Color => cfg.colour.withChannelValue(cfg.channel, value);
    /** The accepted colour: the configured colour with the accepted channel value. */
    const colourNow = (): Color => colourWith(owner.snapshot.context.accepted);

    const labelId = (): string => {
        if (structure.label) {
            if (!structure.label.id) life.attr(structure.label, 'id', generateId(doc, 'color-slider'));
            return structure.label.id;
        }
        if (!root.id) life.attr(root, 'id', generateId(doc, 'color-slider'));
        return root.id;
    };

    /**
     * The group name (useColorSlider.ts 63-66 and 74-75). Without a label part, or a host name, the group is named
     * by the channel, as the source does. A host value that differs from the last write is a new host value, and
     * destroy restores it.
     */
    function projectGroupLabel(colour: Color, locale: string): void {
        const now = root.getAttribute('aria-label');
        if (now !== rootWritten) {
            life.restoreAttrs(root, ['aria-label']);
            hostLabel = now;
        }
        const hostNamed = (hostLabel ?? '').trim() !== '' || hostLabelledAtAttach;
        if (!structure.label && !hostNamed) life.attr(root, 'aria-label', colour.getChannelName(cfg.channel, locale));
        else life.restoreAttrs(root, ['aria-label']);
        rootWritten = root.getAttribute('aria-label');
    }

    // --- projection: every accepted change writes the owned DOM (contract section 6) ---------
    function project(c: Ctx): void {
        if (!life.alive) return;
        const colour = colourWith(c.accepted);
        const display = displayColorOf(colour, cfg.channel);
        const locale = localeNow();
        const vertical = c.orientation === 'vertical';
        const disabled = c.disabled;
        const place = `${thumbPlacement(c.accepted, c.range, c.orientation, c.direction)}%`;

        life.attr(thumb, 'min', String(c.range.min));
        life.attr(thumb, 'max', String(c.range.max));
        life.attr(thumb, 'step', String(c.range.step));
        life.attr(thumb, 'value', String(c.defaults));
        setValue(thumb, String(c.accepted));
        life.attr(thumb, 'aria-orientation', c.orientation);
        life.attr(thumb, 'aria-valuetext', valueText(colour, display, cfg.channel, locale));
        projectExtension(life, thumb, 'data-ui-dragging', c.session ? 'true' : null);
        life.tokens(thumb, 'aria-labelledby', [labelId(), thumb.hasAttribute('aria-label') ? thumb.id : null]);
        life.tokens(thumb, 'aria-describedby', describedHost);
        if (disabled) life.attr(thumb, 'disabled', '');
        else life.restoreAttrs(thumb, ['disabled']);
        if (current.name !== undefined) life.attr(thumb, 'name', current.name);
        else life.restoreAttrs(thumb, ['name']);
        if (current.form !== undefined) life.attr(thumb, 'form', current.form);
        else life.restoreAttrs(thumb, ['form']);
        life.style(thumb, 'position', 'absolute');
        life.style(thumb, vertical ? 'left' : 'top', null);
        life.style(thumb, vertical ? 'top' : 'left', place);
        life.style(thumb, 'transform', 'translate(-50%, -50%)');
        life.style(thumb, 'touch-action', 'none');
        life.style(thumb, '--ui-color-slider-preview', previewCss(display));
        projectTokens(life, thumb, [disabled && 'disabled']);

        life.attr(track, 'data-ui-orientation', c.orientation);
        projectTokens(life, track, [disabled && 'disabled']);
        life.style(track, 'position', 'relative');
        life.style(track, 'touch-action', 'none');

        const output = structure.output;
        if (output) {
            setText(output, colour.formatChannelValue(cfg.channel, locale));
            life.tokens(output, 'for', [thumb.id]);
            life.attr(output, 'aria-live', 'off');
            life.attr(output, 'data-ui-orientation', c.orientation);
            projectTokens(life, output, [disabled && 'disabled']);
        }
        const label = structure.label;
        if (label) life.tokens(root, 'aria-labelledby', [label.id]);
        if (roleOwned) life.attr(root, 'role', 'group');
        projectGroupLabel(colour, locale);
        life.attr(root, 'data-ui-orientation', c.orientation);
        projectTokens(life, root, [disabled && 'disabled']);
    }

    // --- value protocol: one request per proposed change, then accept (uncontrolled) or wait for the host ---
    function reportOn(work: () => void): void {
        try {
            work();
        } catch (error: unknown) {
            reportHostError(root, error);
        }
    }

    // --- effects ------------------------------------------------------------------------------
    const run = (effect: Effect, self: MachineOwner<ColorSliderState, Ctx, Ev>): void => {
        switch (effect.type) {
            case 'request': {
                const proposal = effect.proposal;
                const detail: ColorSliderRequest = {
                    value: colourWith(proposal.value),
                    reason: proposal.reason,
                    ...(proposal.event ? { originalEvent: proposal.event } : {}),
                };
                let cancelled = false;
                reportOn(() => {
                    cancelled = current.onValueRequest?.(detail) === false;
                });
                if (self.alive) self.send({ type: 'REQUESTED', id: proposal.id, cancelled });
                return;
            }
            case 'changed': {
                if (effect.dispatchInput) thumb.dispatchEvent(new Event('input', { bubbles: true }));
                reportOn(() => current.onValueChange?.({ value: colourWith(effect.value), reason: effect.reason }));
                return;
            }
            case 'end': {
                if (effect.dispatchChange) thumb.dispatchEvent(new Event('change', { bubbles: true }));
                const callbacks = current;
                reportOn(() =>
                    callbacks.onValueCommit?.({ value: colourNow(), reason: effect.reason }),
                );
                return;
            }
            case 'capture': {
                const target: Element = effect.kind === 'thumb' ? thumb : track;
                const scope = life.child('session');
                sessionScope = scope;
                const pointerId = effect.down.pointerId;
                trackPointer(scope, target, effect.down, {
                    reference: track,
                    onMove: (sample) =>
                        self.send({
                            type: 'POINTER_SAMPLE',
                            pointerId,
                            clientX: sample.clientX,
                            clientY: sample.clientY,
                            size: sizeOf(),
                            direction: directionNow(),
                        }),
                    onEnd: (_sample, cancelled) =>
                        self.send(cancelled ? { type: 'POINTER_CANCEL', pointerId } : { type: 'POINTER_UP', pointerId }),
                });
                return;
            }
            case 'release':
                sessionScope?.destroy();
                sessionScope = undefined;
                return;
            case 'focus':
                thumb.focus({ preventScroll: true });
                return;
            case 'prevent':
                effect.event.preventDefault();
                return;
            case 'inputFor':
                thumb.dispatchEvent(new Event('input', { bubbles: true }));
                return;
            case 'resetAll':
                // A reset that waited for the release runs now, as a fresh reset.
                self.send({ type: 'RESET' });
                return;
            case 'destroy':
                sessionScope?.destroy();
                sessionScope = undefined;
                formScope?.destroy();
                formScope = undefined;
                life.destroy();
                self.stop();
                return;
        }
    };

    const sizeOf = (): number => {
        const rect = track.getBoundingClientRect();
        return owner.snapshot.context.orientation === 'vertical' ? rect.height : rect.width;
    };

    const initialAccepted = settledValue([cfg.colour.getChannelValue(cfg.channel)], 0, cfg.colour.getChannelValue(cfg.channel), cfg.range);
    const initialCtx: Ctx = {
        controlled,
        accepted: initialAccepted,
        defaults: settledValue([cfg.defaults.getChannelValue(cfg.channel)], 0, cfg.defaults.getChannelValue(cfg.channel), cfg.range),
        range: cfg.range,
        pageSize: cfg.pageSize,
        orientation: current.orientation ?? 'horizontal',
        disabled: disabledNow(),
        direction: directionNow(),
        session: null,
        pendingEnd: null,
        outstanding: null,
        awaiting: false,
        deferredReset: false,
        nextId: 1,
    };

    owner = createOwner(colorSliderMachine, { state: 'idle', context: initialCtx }, {
        owner: 'color-slider',
        commit(next) {
            if (next.state !== 'stopped') project(next.context);
        },
        run,
    });
    life.defer(() => owner.stop());

    try {
        roleOwned = !root.hasAttribute('role');
        describedHost = (root.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
        if (!thumb.id) life.attr(thumb, 'id', generateId(doc, 'color-slider'));
        if (structure.label && !structure.label.id) life.attr(structure.label, 'id', generateId(doc, 'color-slider'));
        // Form reset: observed before the thumb's own handling, so the reconciliation runs after the browser's reset (contract 4.7).
        formScope = life.child('form');
        observeFormReset(formScope, thumb, ({ cancelled }) => {
            if (cancelled || !owner.alive) return;
            owner.send({ type: 'RESET' });
        });
        life.listen(track, 'pointerdown', (event) => {
            const pointer = event as PointerEvent;
            const onThumb = pointer.target === thumb;
            // A press on the thumb is always the controller's: the browser's native range drag is suppressed,
            // including presses the controller then ignores (modified or non-primary), as the slider does.
            if (onThumb) pointer.preventDefault();
            const base = {
                pointerId: pointer.pointerId,
                pointerType: pointer.pointerType,
                button: pointer.button,
                alt: pointer.altKey,
                ctrl: pointer.ctrlKey,
                meta: pointer.metaKey,
                clientX: pointer.clientX,
                clientY: pointer.clientY,
                direction: directionNow(),
                disabled: thumb.matches(':disabled'),
                down: pointer,
            };
            if (onThumb) {
                owner.send({ type: 'POINTER_DOWN', kind: 'thumb', fraction: 0, ...base });
                return;
            }
            const rect = track.getBoundingClientRect();
            const vertical = owner.snapshot.context.orientation === 'vertical';
            const size = vertical ? rect.height : rect.width;
            const offset = vertical ? pointer.clientY - rect.top : pointer.clientX - rect.left;
            const fraction = pressFraction(offset, size, owner.snapshot.context.orientation, base.direction);
            owner.send({ type: 'POINTER_DOWN', kind: 'track', fraction, ...base });
        });
        life.listen(root, 'keydown', (event) => {
            if (event.target !== thumb) return;
            const key = event as KeyboardEvent;
            owner.send({
                type: 'KEYDOWN',
                key: key.key,
                shift: key.shiftKey,
                alt: key.altKey,
                ctrl: key.ctrlKey,
                meta: key.metaKey,
                direction: directionNow(),
                disabled: thumb.matches(':disabled'),
                event: key,
            });
        });
        life.listen(root, 'keyup', (event) => {
            if (event.target === thumb) owner.send({ type: 'KEYUP', key: (event as KeyboardEvent).key });
        });
        life.listen(root, 'input', (event) => {
            if (event.target !== thumb || !event.isTrusted) return;
            owner.send({ type: 'NATIVE_INPUT', value: Number.parseFloat(thumb.value), event });
        });
        life.listen(root, 'change', (event) => {
            if (event.target !== thumb || !event.isTrusted) return;
            owner.send({ type: 'NATIVE_CHANGE' });
        });
        if (structure.label) {
            life.listen(structure.label, 'click', () => {
                if (!thumb.matches(':disabled')) thumb.focus({ preventScroll: true });
            });
        }
        project(initialCtx);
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
            assertColorSliderOptions(options);
            if ((options.value !== undefined) !== controlled) {
                throw new TypeError('A color slider cannot switch between controlled and uncontrolled');
            }
            const scan = scanStructure(root);
            if (scan.problem) throw new Error(scan.problem);
            if (scan.track !== structure.track || scan.thumb !== structure.thumb || scan.label !== structure.label || scan.output !== structure.output) {
                throw new Error('A color slider part change needs a reattach, not an update');
            }
            // Derive first: a refused snapshot throws here and leaves the controller as it was.
            const next = derive(options, options.value === undefined ? { colour: colourNow(), defaults: cfg.defaults } : { colour: cfg.colour, defaults: cfg.defaults });
            // A channel, space or disabled change ends a session in progress as a cancel (SD-6), before the new configuration applies.
            const configurationChanged =
                cfg.channel !== next.channel || cfg.space !== next.space || disabledNow() !== (options.disabled === true);
            if (configurationChanged && owner.snapshot.state === 'pointer') owner.send({ type: 'CANCEL' });
            current = options;
            cfg = next;
            owner.send({
                type: 'OPTIONS',
                value: next.colour.getChannelValue(next.channel),
                defaults: next.defaults.getChannelValue(next.channel),
                range: next.range,
                pageSize: next.pageSize,
                orientation: options.orientation ?? 'horizontal',
                disabled: options.disabled === true,
            });
        },
        refresh() {
            if (!owner.alive) return;
            const scan = scanStructure(root);
            if (scan.problem) throw new Error(scan.problem);
            if (scan.track !== structure.track || scan.thumb !== structure.thumb || scan.label !== structure.label || scan.output !== structure.output) {
                throw new Error('A color slider part change needs a reattach, not a refresh');
            }
            structure = scan;
            owner.send({ type: 'REFRESH', direction: directionNow() });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        get value() {
            return colourNow();
        },
        get defaultValue() {
            return cfg.defaults;
        },
        get channel() {
            return cfg.channel;
        },
        get colorSpace() {
            return cfg.colour.getColorSpace();
        },
        get orientation() {
            return owner.snapshot.context.orientation;
        },
        get disabled() {
            return owner.snapshot.context.disabled;
        },
        get formattedValue() {
            return colourNow().formatChannelValue(cfg.channel, localeNow());
        },
        get dragging() {
            return owner.snapshot.state === 'pointer';
        },
    };
}
