/**
 * ColorField: an editable colour, in two modes.
 *
 * Hex mode (no `channel`) edits `#RRGGBB` text. The text is a text field
 * (`../text-field`), and the colour owner in `machine.ts` holds the accepted
 * colour. Channel mode (`channel` set) edits one channel of a colour space.
 * The visible input is a number field (`../number-field`), and the same owner
 * holds the accepted colour. The number field is always controlled by that
 * owner: an accepted edit changes the colour, the owner re-renders the number,
 * and a refused edit leaves the number where it was.
 *
 * Both modes share one value rule: an empty field is the value `null`, and
 * never black. Parsing, formatting and the colour arithmetic come from the
 * shared colour model in `src/internal/color.ts`. The channel mode's parser,
 * formatter and stepping come from number-field, as the source's
 * `useColorChannelField` uses `useNumberField`.
 *
 * The root carries `data-ui-root="color-field"`, written last. This module has
 * no top-level reference to `window`, `document` or `HTMLElement`, and imports
 * no element.
 */
import { attachNumberField, type NumberFieldHandle, type NumberFieldOptions } from '../number-field';
import type { NumberValueRequest } from '../number-field/types';
import { attachTextField, type TextFieldHandle, type TextFieldOptions } from '../text-field';
import { reportHostError } from '../text-field/native';
import { lifetime, owned, part, unmodified, type LifetimeControls } from '../../internal/controller';
import {
    COLOR_CHANNELS,
    COLOR_SPACES,
    colorsEqual,
    getColorChannels,
    normalizeColor,
    parseColor,
    tryParseColor,
    type Color,
    type ColorChannel,
    type ColorSpace,
} from '../../internal/color';
import { observeFormReset } from '../../internal/field';
import { localeOf } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { projectTokens } from '../../internal/state';
import { colourEditorMachine, type ColorReason, type FieldContext, type FieldEffect, type FieldEvent } from './machine';
import type { ColorFieldHandle, ColorFieldOptions, ColorInputRequest, ColorValueRequest } from './types';

export type {
    ColorFieldHandle,
    ColorFieldOptions,
    ColorInputRequest,
    ColorValueChange,
    ColorValueRequest,
} from './types';
export type { ColorReason } from './machine';

const BLACK = parseColor('#000000');
const WHITE = parseColor('#FFFFFF');
/** The source's edit rule (`useColorFieldState.ts` 190): an optional `#` and up to six hex digits, or nothing. */
const HEX_BUFFER = /^#?[0-9a-f]{0,6}$/i;
const RGB_CHANNELS: readonly ColorChannel[] = ['red', 'green', 'blue', 'alpha'];
const CALLBACKS = ['onValueRequest', 'onValueChange', 'onInputRequest'] as const;

/** The structure identity the element compares: the input part. */
export function colorFieldStructure(root: HTMLElement): readonly unknown[] {
    return [owned(root, '[data-ui-part="input"]')[0] ?? null, owned(root, '[data-ui-part="input"]').length];
}

function assertCallbacks(options: ColorFieldOptions): void {
    for (const name of CALLBACKS) {
        const value = (options as Record<string, unknown>)[name];
        if (value !== undefined && typeof value !== 'function') throw new TypeError(`Colour field option ${name} must be a function`);
    }
}

/**
 * A host colour: a string in the supported grammar, a colour, or the empty value.
 * Anything else is refused with a TypeError before the field changes, so an
 * unsupported string never becomes an invented colour.
 */
function toColour(value: string | Color | null | undefined): Color | null {
    if (value === undefined || value === null || value === '') return null;
    try {
        return normalizeColor(value);
    } catch {
        throw new TypeError(`Colour field value is not a supported colour: ${String(value)}`);
    }
}

/** The colour space a channel edits in. Red, green, blue and alpha exist in rgb, so rgb is the default for them. */
function spaceFor(channel: ColorChannel, colorSpace: ColorSpace | undefined): ColorSpace {
    if (!COLOR_CHANNELS.includes(channel)) throw new TypeError(`Unsupported colour channel: ${String(channel)}`);
    const space = colorSpace ?? (RGB_CHANNELS.includes(channel) ? 'rgb' : undefined);
    if (space === undefined) throw new TypeError(`A colour space is required to edit the ${channel} channel`);
    if (!COLOR_SPACES.includes(space)) throw new TypeError(`Unsupported colour space: ${String(space)}`);
    if (!getColorChannels(space).includes(channel)) throw new TypeError(`The ${channel} channel is not part of the ${space} colour space`);
    return space;
}

interface Scale {
    /** Divides a channel value into the number the field shows. Percent channels whose range ends at 100 show 0 to 1 (source useColorChannelFieldState 48). */
    readonly multiplier: number;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly formatOptions: Intl.NumberFormatOptions;
}

function scaleFor(channel: ColorChannel, space: ColorSpace): Scale {
    const base = BLACK.toFormat(space);
    const range = base.getChannelRange(channel);
    const formatOptions = base.getChannelFormatOptions(channel);
    const multiplier = formatOptions.style === 'percent' && range.maxValue === 100 ? 100 : 1;
    return {
        multiplier,
        min: range.minValue / multiplier,
        max: range.maxValue / multiplier,
        step: range.step / multiplier,
        formatOptions,
    };
}

/** The number shown for a colour: the channel in the field's space, scaled. Null is NaN (empty). */
function numberOf(colour: Color | null, channel: ColorChannel, space: ColorSpace, multiplier: number): number {
    if (colour === null) return NaN;
    return colour.toFormat(space).getChannelValue(channel) / multiplier;
}

/** The text a colour is shown as in hex mode. */
function hexText(colour: Color | null): string {
    return colour === null ? '' : colour.toString('hex');
}

/** The colour a typed string names, or null when it is not a supported colour (source parseColor, 128-133). */
function parseBuffer(text: string): Color | null {
    if (text === '') return null;
    return tryParseColor(text.startsWith('#') ? text : `#${text}`);
}

/**
 * Whether two colours need no request. Hex mode compares the 24-bit value, as
 * the source's `safelySetColorValue` does (line 113). Channel mode compares
 * every channel and the alpha.
 */
function sameColour(a: Color | null, b: Color | null, hex: boolean): boolean {
    if (a === null || b === null) return a === b;
    return hex ? a.toHexInt() === b.toHexInt() : colorsEqual(a, b);
}

export function attachColorField(root: HTMLElement, initial: ColorFieldOptions = {}): ColorFieldHandle {
    assertCallbacks(initial);
    const life = lifetime(root, 'color-field');
    let input: HTMLInputElement;
    try {
        input = part<HTMLInputElement>(root, 'input');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    try {
        return start(root, input, life, initial);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
}

function start(root: HTMLElement, input: HTMLInputElement, life: LifetimeControls, initial: ColorFieldOptions): ColorFieldHandle {
    const hex = initial.channel === undefined;
    let channel: ColorChannel | undefined = initial.channel;
    let space: ColorSpace | undefined = hex ? undefined : spaceFor(initial.channel as ColorChannel, initial.colorSpace);
    let current: ColorFieldOptions = initial;
    const controlled = initial.value !== undefined;
    const locale = localeOf(root);
    const mountColour = controlled ? toColour(initial.value) : toColour(initial.defaultValue);
    let alive = true;
    let field: TextFieldHandle | undefined;
    let numberField: NumberFieldHandle | undefined;
    let owner!: MachineOwner<'resting' | 'detached', FieldContext, FieldEvent>;

    /** The reset target: the current defaultValue, or the colour the field had when it was attached (source 196). */
    const resetTarget = (): Color | null => toColour(current.defaultValue) ?? mountColour;

    // --- host callbacks and the element's request protocol -------------------------------
    const emitRequest = (value: Color | null, reason: ColorReason, originalEvent?: Event): boolean => {
        const request: ColorValueRequest = { value, reason, ...(originalEvent ? { originalEvent } : {}) };
        let cancelled = false;
        try {
            cancelled = current.onValueRequest?.(request) === false;
        } catch (error: unknown) {
            reportHostError(root, error);
        }
        return !cancelled;
    };
    const emitInput = (request: ColorInputRequest): boolean => {
        try {
            return current.onInputRequest?.(request) !== false;
        } catch (error: unknown) {
            reportHostError(root, error);
            return true;
        }
    };

    // --- projections ---------------------------------------------------------------------
    const projectRoot = (): void => {
        if (!alive) return;
        const validation = hex ? field?.validation() : numberField?.validation();
        const text = hex ? (field?.value ?? '') : (numberField?.text ?? '');
        projectTokens(life, root, [
            current.disabled === true && 'disabled',
            current.readOnly === true && 'readonly',
            (current.invalid === true || validation?.isInvalid === true) && 'invalid',
            text === '' && owner.snapshot.context.committed === null && 'empty',
        ]);
        life.attr(root, 'data-channel', hex ? 'hex' : (channel as string));
    };

    const numberOptionsFor = (o: ColorFieldOptions): NumberFieldOptions => {
        const ch = channel as ColorChannel;
        const sp = space as ColorSpace;
        const scale = scaleFor(ch, sp);
        return {
            value: numberOf(owner.snapshot.context.committed, ch, sp, scale.multiplier),
            defaultValue: numberOf(resetTarget(), ch, sp, scale.multiplier),
            minValue: scale.min,
            maxValue: scale.max,
            step: scale.step,
            formatOptions: scale.formatOptions,
            disabled: o.disabled === true,
            readOnly: o.readOnly === true,
            required: o.required === true,
            invalid: o.invalid,
            validationBehavior: o.validationBehavior,
            wheelDisabled: o.wheelDisabled === true,
            onValueRequest: channelRequest,
            onInputRequest: (request) => emitInput({ value: request.value, reason: request.reason, ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}) }),
        };
    };

    const hexOptions = (o: ColorFieldOptions): TextFieldOptions => ({
        defaultValue: hexText(resetTarget()),
        disabled: o.disabled === true,
        readOnly: o.readOnly === true,
        required: o.required === true,
        invalid: o.invalid,
        validationBehavior: o.validationBehavior,
        onValueRequest: hexRequest,
    });

    // --- channel mode: the number controller's request becomes a colour request ----------
    /**
     * The number field is controlled, so it never accepts a number itself. The
     * colour owner decides, and the number is re-rendered through `render`. The
     * reset is refused here: the colour field observes the form reset itself,
     * which avoids a second request when the number already matches the default.
     */
    const channelRequest = (request: NumberValueRequest): boolean => {
        if (request.reason === 'reset') return false;
        const ch = channel as ColorChannel;
        const sp = space as ColorSpace;
        const scale = scaleFor(ch, sp);
        const committed = owner.snapshot.context.committed;
        // An empty field edits from black (source useConvertColor, 76-84), and the result is in the field's space.
        const base = (committed ?? BLACK).toFormat(sp);
        const next = Number.isNaN(request.value) ? null : base.withChannelValue(ch, request.value * scale.multiplier);
        propose(next, request.reason, request.originalEvent);
        return false;
    };

    // --- hex mode: the text is the edit buffer ---------------------------------------------
    /** Only a partial hex string is an edit the field can hold; anything else is refused before the host sees it (source 146-149). */
    const hexRequest = (request: { value: string; reason: string; originalEvent?: Event }): boolean => {
        if (request.reason !== 'input' && request.reason !== 'composition') return true;
        if (!HEX_BUFFER.test(request.value)) return false;
        return emitInput({ value: request.value, reason: request.reason, ...(request.originalEvent ? { originalEvent: request.originalEvent } : {}) });
    };

    const propose = (value: Color | null, reason: ColorReason, originalEvent?: Event): void => {
        if (!alive) return;
        const same = sameColour(value, owner.snapshot.context.committed, hex);
        const event: FieldEvent = { type: 'PROPOSE', value, reason, same, ...(originalEvent ? { originalEvent } : {}) };
        owner.send(event);
    };

    /** Commit the hex text on blur or Enter (source commit, 135-161). */
    const commitText = (originalEvent?: Event): void => {
        const text = field?.value ?? '';
        if (text === '') {
            propose(null, 'commit', originalEvent);
            return;
        }
        const parsed = parseBuffer(text);
        if (parsed === null) {
            owner.send({ type: 'REVERT' });
            return;
        }
        propose(parsed, 'commit', originalEvent);
    };

    /** One step from the parsed buffer, by one hex value, clamped to 0 to FFFFFF (source addColorValue, 208-218). */
    const step = (direction: 1 | -1, originalEvent?: Event): void => {
        const base = parseBuffer(field?.value ?? '') ?? BLACK;
        const colourInt = base.toHexInt();
        const clamped = Math.min(Math.max(colourInt + direction, 0), 0xffffff);
        const next = clamped === colourInt ? base : parseColor(`#${clamped.toString(16).padStart(6, '0').toUpperCase()}`);
        propose(next, direction > 0 ? 'increment' : 'decrement', originalEvent);
    };

    // --- effects: the one place the owner talks to the host and the DOM -------------------
    /** Write the displayed colour. Hex mode writes its text; channel mode re-renders the number. */
    const render = (): void => {
        if (!alive) return;
        if (hex) {
            const text = hexText(owner.snapshot.context.committed);
            if (field && field.value !== text) field.propose(text, 'command');
        } else {
            numberField?.update(numberOptionsFor(current));
        }
        projectRoot();
    };

    const runEffect = (effect: FieldEffect, self: MachineOwner<'resting' | 'detached', FieldContext, FieldEvent>): void => {
        switch (effect.type) {
            case 'request': {
                const cancelled = !emitRequest(effect.value, effect.reason, effect.originalEvent);
                if (self.alive) self.send({ type: 'REQUESTED', id: effect.id, cancelled });
                return;
            }
            case 'render':
                render();
                return;
            case 'accepted':
                try {
                    current.onValueChange?.({ value: effect.value, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            default:
                return;
        }
    };

    owner = createOwner(
        colourEditorMachine,
        { state: 'resting', context: { controlled, committed: mountColour, pending: null, nextId: 1 } },
        { owner: 'color-field', commit() {}, run: runEffect },
    );
    life.defer(() => owner.stop());

    // --- attach the controller for the mode --------------------------------------------------
    if (hex) {
        // Source useColorField passes type 'text' to the formatted text field (line 162).
        if (!input.hasAttribute('type')) life.attr(input, 'type', 'text');
        life.attr(input, 'autocomplete', 'off');
        life.attr(input, 'spellcheck', 'false');
        life.attr(input, 'autocorrect', 'off');
        input.value = hexText(mountColour);
        field = attachTextField(root, hexOptions(initial));
        life.defer(() => field?.destroy());
    } else {
        numberField = attachNumberField(root, numberOptionsFor(initial));
        life.defer(() => numberField?.destroy());
        // Source useColorChannelField 38-43: a channel name labels the input unless the field is labelled some other way.
        if (!input.hasAttribute('aria-label') && !input.hasAttribute('aria-labelledby') && !(input.labels && input.labels.length > 0)) {
            life.attr(input, 'aria-label', BLACK.getChannelName(channel as ColorChannel, locale));
        }
    }

    // --- events on the input ------------------------------------------------------------------
    life.listen(input, 'input', () => projectRoot());
    observeFormReset(life, input, ({ cancelled }) => {
        if (!cancelled) propose(resetTarget(), 'reset');
    });
    if (hex) {
        life.listen(input, 'blur', () => commitText());
        life.listen(input, 'keydown', (event) => {
            const key = event as KeyboardEvent;
            if (current.disabled === true || current.readOnly === true) return;
            if (!unmodified(key) || key.shiftKey) return;
            switch (key.key) {
                case 'Enter':
                    // Enter commits and does not prevent the native form submission (source useColorField 134-139).
                    commitText(key);
                    return;
                case 'ArrowUp':
                case 'PageUp':
                    step(1, key);
                    break;
                case 'ArrowDown':
                case 'PageDown':
                    step(-1, key);
                    break;
                case 'Home':
                    propose(BLACK, 'decrement-to-min', key);
                    break;
                case 'End':
                    propose(WHITE, 'increment-to-max', key);
                    break;
                default:
                    return;
            }
            key.preventDefault();
            key.stopPropagation();
        });
        // The wheel steps only while focus is in the field and it is editable (source useColorField 114-129; useScrollWheel).
        life.listen(
            input,
            'wheel',
            (event) => {
                const wheel = event as WheelEvent;
                if (current.wheelDisabled === true || current.disabled === true || current.readOnly === true || !root.matches(':focus-within')) return;
                if (wheel.ctrlKey) return;
                wheel.preventDefault();
                wheel.stopPropagation();
                if (Math.abs(wheel.deltaY) <= Math.abs(wheel.deltaX)) return;
                if (wheel.deltaY > 0) step(1, wheel);
                else if (wheel.deltaY < 0) step(-1, wheel);
            },
            { passive: false },
        );
    }

    projectRoot();
    life.attr(root, 'data-ui-root', 'color-field');

    return {
        update(options) {
            assertCallbacks(options);
            if ((options.channel === undefined ? 'hex' : 'channel') !== (hex ? 'hex' : 'channel')) {
                throw new TypeError('A colour field cannot switch between hex and channel mode');
            }
            if ((options.value !== undefined) !== controlled) {
                throw new TypeError('A colour field cannot switch between controlled and uncontrolled');
            }
            // Every refusal happens before the field changes (lesson: refused updates leave state unchanged).
            const nextSpace = hex ? undefined : spaceFor(options.channel as ColorChannel, options.colorSpace);
            const nextCommitted = controlled ? toColour(options.value) : undefined;
            toColour(options.defaultValue);
            const committedBefore = owner.snapshot.context.committed;
            const formatChanged = nextSpace !== space || options.channel !== channel;
            const changed = controlled && !sameColour(nextCommitted ?? null, committedBefore, hex);
            current = options;
            channel = options.channel;
            space = nextSpace;
            if (!alive) return;
            if (hex) field?.update(hexOptions(options));
            owner.send({
                type: 'OPTIONS',
                controlled,
                committed: controlled ? (nextCommitted ?? null) : committedBefore,
                changed,
                formatChanged,
            });
            if (!hex) numberField?.update(numberOptionsFor(options));
            projectRoot();
        },
        refresh() {
            if (!alive) return;
            field?.refresh();
            numberField?.refresh();
            projectRoot();
        },
        destroy() {
            if (!alive) return;
            alive = false;
            life.destroy();
        },
        focus(options) {
            input.focus(options);
        },
        get value() {
            return owner.snapshot.context.committed;
        },
        get text() {
            return hex ? (field?.value ?? '') : (numberField?.text ?? '');
        },
        validation() {
            return hex ? field!.validation() : numberField!.validation();
        },
    };
}
