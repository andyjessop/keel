/**
 * `ui-slider`: one or more native range inputs (thumbs) on a track, with the
 * source's coordinated value rules, pointer and keyboard behaviour, and the
 * form family's field in group mode. Behaviour lives here and in `machine.ts`;
 * the element (`src/elements/slider.ts`) only supplies attributes, readiness and
 * events. This module has no top-level reference to `window`, `document` or
 * `HTMLElement`, so it can be imported without a DOM.
 */
import { trackPointer } from '../../internal/gesture';
import { generateId, lifetime, optionalPart, setText, setValue } from '../../internal/controller';
import { CollectionError } from '../../internal/collection';
import { observeFormReset } from '../../internal/field';
import { localeOf, numberFormatter } from '../../internal/locale';
import { createOwner, type MachineOwner } from '../../internal/machine';
import type { Scope } from '../../internal/scope';
import { projectTokens } from '../../internal/state';
import { attachField, type FieldHandle, type FieldOptions, type ValidateResult, type ValidationResult } from '../form';
import { assertSliderOptions, asArray, problemError, reportHostError, scanStructure, type SliderStructure } from './native';
import {
    fillGeometry,
    type Direction,
    type Orientation,
    pageSizeOf,
    pressFraction,
    type Range,
    restrictValues,
    thumbBounds,
    thumbPlacement,
} from './model';
import { type Ctx, type Effect, type EndReason, type Ev, type Reason, reasonOf, type Session, sliderMachine, type SliderState } from './machine';

export type { Reason, EndReason } from './machine';
export { scanStructure, type SliderStructure } from './native';
export { asArray } from './native';
export * from './model';

/** A number for one thumb, or one entry per thumb in thumb order. */
export type SliderValue = number | readonly number[];

export interface SliderRequest {
    readonly value: SliderValue;
    readonly index: number;
    readonly key: string;
    readonly reason: Reason;
    readonly originalEvent?: Event;
}

export interface SliderChange {
    readonly value: SliderValue;
    readonly index: number;
    readonly key: string;
    readonly reason: Reason | EndReason;
}

export interface SliderOptions {
    value?: SliderValue;
    defaultValue?: SliderValue;
    minValue?: number;
    maxValue?: number;
    step?: number;
    orientation?: Orientation;
    disabled?: boolean;
    formatOptions?: Intl.NumberFormatOptions;
    locale?: string;
    fillOffset?: number;
    validate?: (value: number[]) => ValidateResult;
    invalid?: boolean;
    validationBehavior?: 'native' | 'aria';
    onValueRequest?: (request: SliderRequest) => boolean | void;
    onValueChange?: (change: SliderChange) => void;
    onValueCommit?: (commit: SliderChange) => void;
    /** Internal: uncontrolled values by thumb key, carried over a disconnect or reattach by the element. */
    restoredValue?: Readonly<Record<string, number>>;
}

export interface SliderHandle {
    update(options: SliderOptions): void;
    refresh(): void;
    destroy(): void;
    readonly value: SliderValue;
    readonly defaultValue: SliderValue;
    readonly step: number;
    readonly pageSize: number;
    readonly orientation: Orientation;
    readonly disabled: boolean;
    readonly keys: readonly string[];
    readonly formattedValue: string;
    readonly focusedThumb: string | null;
    formattedThumb(key: string): string;
    thumbBounds(key: string): { min: number; max: number };
    isThumbDragging(key: string): boolean;
    setThumbValue(key: string, value: number): void;
    setThumbPercent(key: string, percent: number): void;
    incrementThumb(key: string, stepSize?: number): void;
    decrementThumb(key: string, stepSize?: number): void;
    focusThumb(key: string): void;
    validation(): ValidationResult;
}

const VALID: ValidationResult = Object.freeze({
    isInvalid: false,
    validationErrors: Object.freeze([]) as readonly string[],
    validationDetails: Object.freeze({
        badInput: false,
        customError: false,
        patternMismatch: false,
        rangeOverflow: false,
        rangeUnderflow: false,
        stepMismatch: false,
        tooLong: false,
        tooShort: false,
        typeMismatch: false,
        valueMissing: false,
        valid: true,
    }),
});

function sameArray(a: readonly number[], b: readonly number[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

function directionOf(root: HTMLElement): Direction {
    return root.ownerDocument.defaultView?.getComputedStyle(root).direction === 'rtl' ? 'rtl' : 'ltr';
}

/** Output text for a value array (contract 4.4): one value, a range for two, a unit list for more. */
function formatValues(values: readonly number[], formatter: { format(v: number): string; formatRange(a: number, b: number): string }, locale: string): string {
    if (values.length === 0) return '';
    if (values.length === 1) return formatter.format(values[0] as number);
    if (values.length === 2) return formatter.formatRange(values[0] as number, values[1] as number);
    const list = new Intl.ListFormat(locale, { type: 'unit' });
    return list.format(values.map((value) => formatter.format(value)));
}

export function attachSlider(root: HTMLElement, initial: SliderOptions = {}): SliderHandle {
    assertSliderOptions(initial as Record<string, unknown>);
    const first = scanStructure(root);
    if (first.problem) throw problemError(first);

    const life = lifetime(root, 'slider');
    const doc = root.ownerDocument;
    const controlled = initial.value !== undefined;
    const scalar = typeof initial.value === 'number' || typeof initial.defaultValue === 'number';
    let current: SliderOptions = initial;
    let structure: SliderStructure = first;
    let track = first.track as HTMLElement;
    let thumbs: HTMLInputElement[] = [...first.thumbs];
    let keys: string[] = [...first.keys];
    let fill = first.fill;
    let output = first.output;
    let label = first.label;
    let owner!: MachineOwner<SliderState, Ctx, Ev>;
    let field: FieldHandle<number[]> | undefined;
    let sessionScope: Scope | undefined;
    let formScope: Scope | undefined;
    let roleOwned = false;
    let describedHost: string[] = [];
    const attrDefaults = thumbs.map((thumb) => {
        const text = thumb.getAttribute('value');
        if (text === null || text === '') return undefined;
        const number = Number(text);
        return Number.isFinite(number) ? number : undefined;
    });

    const rangeOf = (options: SliderOptions): Range => ({
        min: options.minValue ?? 0,
        max: options.maxValue ?? 100,
        step: options.step ?? 1,
    });
    const defaultsOf = (options: SliderOptions, count: number): number[] => {
        if (options.defaultValue !== undefined) {
            const list = asArray(options.defaultValue) as readonly number[];
            if (list.length !== count) throw new TypeError(`defaultValue has ${list.length} entries for ${count} thumbs`);
            return [...list];
        }
        return thumbs.map((_, index) => attrDefaults[index] ?? options.minValue ?? 0);
    };

    const range = rangeOf(initial);
    const orientation: Orientation = initial.orientation ?? 'horizontal';
    const restored: readonly number[] | null =
        initial.restoredValue && keys.every((key) => typeof initial.restoredValue?.[key] === 'number')
            ? keys.map((key) => (initial.restoredValue as Readonly<Record<string, number>>)[key] as number)
            : null;
    let defaults: number[];
    try {
        if (scalar && thumbs.length !== 1) throw new TypeError('A scalar value needs exactly one thumb');
        if (controlled && (asArray(initial.value) as readonly number[]).length !== thumbs.length) {
            throw new Error('The value array must have one entry per thumb');
        }
        defaults = defaultsOf(initial, thumbs.length);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const initialCtx: Ctx = {
        controlled,
        scalar,
        keys,
        accepted: restrictValues(controlled ? (asArray(initial.value) as readonly number[]) : (restored ?? defaults), range),
        defaults: restrictValues(defaults, range),
        range,
        orientation,
        disabled: initial.disabled === true,
        direction: directionOf(root),
        session: null,
        pendingEnd: null,
        outstanding: null,
        awaiting: null,
        deferredReset: false,
        nextId: 1,
    };

    const shape = (values: readonly number[]): SliderValue => (scalar ? (values[0] as number) : [...values]);
    const localeNow = (): string => current.locale ?? localeOf(root);
    const formatterNow = () => numberFormatter(localeNow(), current.formatOptions ?? {});
    const formatOne = (value: number): string => formatterNow().format(value);
    const sizeOf = (): number => (owner.snapshot.context.orientation === 'vertical' ? track.getBoundingClientRect().height : track.getBoundingClientRect().width);
    const keyIndex = (key: string): number => {
        const index = keys.indexOf(key);
        if (index === -1) throw new TypeError(`No slider thumb has the key "${key}"`);
        return index;
    };
    const descriptionId = (): string | null => {
        const part = optionalPart<HTMLElement>(root, 'description');
        return part?.id || null;
    };
    const errorId = (): string | null => {
        const part = optionalPart<HTMLElement>(root, 'error');
        return part && !part.hasAttribute('hidden') && part.id ? part.id : null;
    };
    const labelId = (): string => {
        if (label) return label.id;
        if (!root.id) life.attr(root, 'id', generateId(doc, 'slider'));
        return root.id;
    };

    // --- projection: every accepted step writes the owned DOM (contract section 5) ----------
    const project = (c: Ctx): void => {
        const values = c.accepted;
        const formatter = formatterNow();
        const locale = localeNow();
        const description = descriptionId();
        const error = errorId();
        const selfLabel = labelId();
        const vertical = c.orientation === 'vertical';
        for (let index = 0; index < thumbs.length; index++) {
            const thumb = thumbs[index] as HTMLInputElement;
            const bounds = thumbBounds(values, index, c.range.min, c.range.max);
            life.attr(thumb, 'min', String(bounds.min));
            life.attr(thumb, 'max', String(bounds.max));
            life.attr(thumb, 'step', String(c.range.step));
            life.attr(thumb, 'value', String(c.defaults[index]));
            setValue(thumb, String(values[index]));
            life.attr(thumb, 'aria-orientation', c.orientation);
            life.attr(thumb, 'aria-valuetext', formatter.format(values[index] as number));
            life.attr(thumb, 'data-ui-dragging', c.session?.index === index ? 'true' : null);
            life.tokens(thumb, 'aria-labelledby', [selfLabel, thumb.hasAttribute('aria-label') ? thumb.id : null]);
            life.tokens(thumb, 'aria-describedby', [...describedHost, description, error]);
            if (c.disabled) life.attr(thumb, 'disabled', '');
            else life.restoreAttrs(thumb, ['disabled']);
            const place = `${thumbPlacement(values[index] as number, c.range, c.orientation, c.direction)}%`;
            life.style(thumb, 'position', 'absolute');
            life.style(thumb, vertical ? 'left' : 'top', null);
            life.style(thumb, vertical ? 'top' : 'left', place);
            life.style(thumb, 'transform', 'translate(-50%, -50%)');
            life.style(thumb, 'touch-action', 'none');
        }
        life.attr(track, 'data-ui-orientation', c.orientation);
        projectTokens(life, track, [c.disabled && 'disabled']);
        life.style(track, 'position', 'relative');
        life.style(track, 'touch-action', 'none');
        if (fill) {
            const offset = initial.fillOffset ?? c.range.min;
            const first = thumbBounds(values, 0, c.range.min, c.range.max);
            const geometry = fillGeometry(values, offset, c.range, first);
            life.attr(fill, 'data-ui-orientation', c.orientation);
            projectTokens(life, fill, [c.disabled && 'disabled']);
            life.style(fill, 'position', 'absolute');
            if (vertical) {
                life.style(fill, 'inset-inline-start', null);
                life.style(fill, 'bottom', `${geometry.start}%`);
                life.style(fill, 'height', `${geometry.size}%`);
                life.style(fill, 'width', '100%');
            } else {
                life.style(fill, 'bottom', null);
                life.style(fill, 'inset-inline-start', `${geometry.start}%`);
                life.style(fill, 'width', `${geometry.size}%`);
                life.style(fill, 'height', '100%');
            }
        }
        if (output) {
            setText(output, formatValues(values, formatter, locale));
            life.tokens(output, 'for', thumbs.map((thumb) => thumb.id));
            life.attr(output, 'aria-live', 'off');
            life.attr(output, 'data-ui-orientation', c.orientation);
            projectTokens(life, output, [c.disabled && 'disabled']);
        }
        if (roleOwned) life.attr(root, 'role', 'group');
        if (label) life.tokens(root, 'aria-labelledby', [label.id]);
        life.attr(root, 'data-ui-orientation', c.orientation);
        projectTokens(life, root, [c.disabled && 'disabled']);
    };

    // --- listeners: native input is trusted only; the controller's own events are not re-read
    const thumbIndex = (target: EventTarget | null): number => thumbs.indexOf(target as HTMLInputElement);

    // --- effects ----------------------------------------------------------------------------
    const run = (effect: Effect, self: MachineOwner<SliderState, Ctx, Ev>): void => {
        const callbacks = current;
        switch (effect.type) {
            case 'request': {
                const p = effect.proposal;
                const detail: SliderRequest = {
                    value: shape(p.value),
                    index: p.index,
                    key: keys[p.index] as string,
                    reason: p.reason,
                    ...(p.event ? { originalEvent: p.event } : {}),
                };
                let cancelled = false;
                try {
                    cancelled = callbacks.onValueRequest?.(detail) === false;
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                if (self.alive) self.send({ type: 'REQUESTED', id: p.id, cancelled });
                return;
            }
            case 'changed': {
                if (effect.dispatchInput) thumbs[effect.index]?.dispatchEvent(new Event('input', { bubbles: true }));
                try {
                    callbacks.onValueChange?.({ value: shape(effect.value), index: effect.index, key: keys[effect.index] as string, reason: effect.reason });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            }
            case 'end': {
                if (effect.dispatchChange) thumbs[effect.index]?.dispatchEvent(new Event('change', { bubbles: true }));
                try {
                    callbacks.onValueCommit?.({
                        value: shape(self.snapshot.context.accepted),
                        index: effect.index,
                        key: keys[effect.index] as string,
                        reason: effect.reason,
                    });
                } catch (error: unknown) {
                    reportHostError(root, error);
                }
                return;
            }
            case 'capture': {
                const target: Element = effect.kind === 'thumb' ? (thumbs[effect.index] as Element) : track;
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
                            direction: directionOf(root),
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
                thumbs[effect.index]?.focus({ preventScroll: true });
                return;
            case 'prevent':
                effect.event.preventDefault();
                return;
            case 'inputFor':
                thumbs[effect.index]?.dispatchEvent(new Event('input', { bubbles: true }));
                return;
            case 'resetAll': {
                const c = self.snapshot.context;
                c.accepted.forEach((value, index) => {
                    const target = c.defaults[index] as number;
                    if (target !== value) self.send({ type: 'PROPOSE', index, value: target, reason: 'reset', native: true, endAfter: false });
                });
                return;
            }
            case 'destroy':
                sessionScope?.destroy();
                sessionScope = undefined;
                formScope?.destroy();
                formScope = undefined;
                field?.destroy();
                field = undefined;
                life.destroy();
                self.stop();
                return;
        }
    };

    owner = createOwner(
        sliderMachine,
        { state: 'idle', context: initialCtx },
        {
            owner: 'slider',
            commit(next) {
                if (next.state !== 'stopped') project(next.context);
            },
            run,
        },
    );
    life.defer(() => owner.stop());

    const fieldOptions = (options: SliderOptions): FieldOptions<number[]> => ({
        group: { surface: root, items: () => thumbs },
        source: {
            value: () => [...owner.snapshot.context.accepted],
            baseline: () => [...owner.snapshot.context.defaults],
            equals: sameArray,
            isEmpty: (value: number[]) => value.length === 0,
        },
        events: 'native',
        ...(options.validate ? { validate: options.validate } : {}),
        ...(options.invalid !== undefined ? { invalid: options.invalid } : {}),
        ...(options.validationBehavior ? { validationBehavior: options.validationBehavior } : {}),
    });

    try {
        roleOwned = !root.hasAttribute('role');
        describedHost = (root.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
        for (const thumb of thumbs) if (!thumb.id) life.attr(thumb, 'id', generateId(doc, 'slider'));
        if (label && !label.id) life.attr(label, 'id', generateId(doc, 'slider'));
        if (!label && !root.id) life.attr(root, 'id', generateId(doc, 'slider'));
        // Form reset: observed before the field so the slider's reconciliation runs first (contract 4.7).
        const first0 = thumbs[0] as HTMLInputElement;
        formScope = life.child('form');
        observeFormReset(formScope, first0, ({ event, cancelled }) => {
            if (cancelled || !owner.alive) return;
            void event;
            owner.send({ type: 'RESET' });
        });
        life.listen(track, 'pointerdown', (event) => {
            const pointer = event as PointerEvent;
            const index = thumbIndex(pointer.target);
            // A press on a thumb is always the controller's: the browser's native range drag is suppressed,
            // including presses the controller then ignores (modified or non-primary; SLIDER-106).
            if (index !== -1) pointer.preventDefault();
            const disabled = thumbs.map((thumb) => thumb.matches(':disabled'));
            const base = {
                pointerId: pointer.pointerId,
                pointerType: pointer.pointerType,
                button: pointer.button,
                alt: pointer.altKey,
                ctrl: pointer.ctrlKey,
                meta: pointer.metaKey,
                clientX: pointer.clientX,
                clientY: pointer.clientY,
                direction: directionOf(root),
                disabled,
                down: pointer,
            };
            if (index !== -1) {
                owner.send({ type: 'POINTER_DOWN', kind: 'thumb', index, fraction: 0, ...base });
                return;
            }
            const rect = track.getBoundingClientRect();
            const vertical = owner.snapshot.context.orientation === 'vertical';
            const size = vertical ? rect.height : rect.width;
            const offset = vertical ? pointer.clientY - rect.top : pointer.clientX - rect.left;
            const fraction = pressFraction(offset, size, owner.snapshot.context.orientation, base.direction);
            owner.send({ type: 'POINTER_DOWN', kind: 'track', index: -1, fraction, ...base });
        });
        life.listen(root, 'keydown', (event) => {
            const index = thumbIndex(event.target);
            if (index === -1) return;
            const key = event as KeyboardEvent;
            owner.send({
                type: 'KEYDOWN',
                index,
                key: key.key,
                shift: key.shiftKey,
                alt: key.altKey,
                ctrl: key.ctrlKey,
                meta: key.metaKey,
                direction: directionOf(root),
                disabled: thumbs.map((thumb) => thumb.matches(':disabled')),
                event: key,
            });
        });
        life.listen(root, 'keyup', (event) => {
            const index = thumbIndex(event.target);
            if (index !== -1) owner.send({ type: 'KEYUP', index, key: (event as KeyboardEvent).key });
        });
        life.listen(root, 'input', (event) => {
            const index = thumbIndex(event.target);
            if (index === -1 || !event.isTrusted) return;
            owner.send({ type: 'NATIVE_INPUT', index, value: Number.parseFloat((event.target as HTMLInputElement).value), event });
        });
        life.listen(root, 'change', (event) => {
            const index = thumbIndex(event.target);
            if (index === -1 || !event.isTrusted) return;
            owner.send({ type: 'NATIVE_CHANGE', index });
        });
        if (label) {
            life.listen(label, 'click', () => {
                thumbs.find((thumb) => !thumb.matches(':disabled'))?.focus({ preventScroll: true });
            });
        }
        field = attachField<number[]>(root, fieldOptions(initial));
        // attachField writes data-ui-root as form-field; the family value is written last (conventions 5.5).
        life.attr(root, 'data-ui-root', 'slider');
        project(initialCtx);
    } catch (error: unknown) {
        owner.stop();
        sessionScope?.destroy();
        formScope?.destroy();
        field?.destroy();
        life.destroy();
        throw error;
    }

    return {
        update(options) {
            if (!owner.alive) return;
            assertSliderOptions(options as Record<string, unknown>);
            if ((options.value !== undefined) !== controlled) throw new TypeError('A slider cannot switch between controlled and uncontrolled');
            const nextScalar = typeof options.value === 'number' || typeof options.defaultValue === 'number';
            if (nextScalar !== scalar) throw new TypeError('A slider cannot change its value shape');
            const scan = scanStructure(root);
            if (scan.problem) throw problemError(scan);
            if (scan.keys.length !== keys.length || scan.keys.some((key, index) => key !== keys[index])) {
                throw new CollectionError('A slider thumb change needs a reattach, not an update');
            }
            if (options.value !== undefined && (asArray(options.value) as readonly number[]).length !== thumbs.length) {
                throw new TypeError('The value array must have one entry per thumb');
            }
            const nextDefaults = defaultsOf(options, thumbs.length);
            current = options;
            field?.update(fieldOptions(options));
            owner.send({
                type: 'OPTIONS',
                value: options.value === undefined ? undefined : (asArray(options.value) as readonly number[]),
                defaults: nextDefaults,
                range: rangeOf(options),
                orientation: options.orientation ?? 'horizontal',
                disabled: options.disabled === true,
            });
        },
        refresh() {
            if (!owner.alive) return;
            const scan = scanStructure(root);
            if (scan.problem) throw problemError(scan);
            if (scan.keys.length !== keys.length || scan.keys.some((key, index) => key !== keys[index])) {
                throw new CollectionError('A slider thumb change needs a reattach, not a refresh');
            }
            owner.send({ type: 'REFRESH', direction: directionOf(root) });
            field?.refresh();
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        get value() {
            return shape(owner.snapshot.context.accepted);
        },
        get defaultValue() {
            return shape(owner.snapshot.context.defaults);
        },
        get step() {
            return owner.snapshot.context.range.step;
        },
        get pageSize() {
            return pageSizeOf(owner.snapshot.context.range);
        },
        get orientation() {
            return owner.snapshot.context.orientation;
        },
        get disabled() {
            return owner.snapshot.context.disabled;
        },
        get keys() {
            return [...keys];
        },
        get formattedValue() {
            return formatValues(owner.snapshot.context.accepted, formatterNow(), localeNow());
        },
        get focusedThumb() {
            const active = doc.activeElement;
            const index = thumbs.indexOf(active as HTMLInputElement);
            return index === -1 ? null : (keys[index] as string);
        },
        formattedThumb(key) {
            return formatOne(owner.snapshot.context.accepted[keyIndex(key)] as number);
        },
        thumbBounds(key) {
            const c = owner.snapshot.context;
            return thumbBounds(c.accepted, keyIndex(key), c.range.min, c.range.max);
        },
        isThumbDragging(key) {
            return owner.snapshot.context.session?.index === keyIndex(key);
        },
        setThumbValue(key, value) {
            owner.send({ type: 'COMMAND', index: keyIndex(key), name: 'set', value, stepSize: 1, disabled: thumbs[keyIndex(key)]?.matches(':disabled') === true });
        },
        setThumbPercent(key, percent) {
            owner.send({ type: 'COMMAND', index: keyIndex(key), name: 'percent', value: percent, stepSize: 1, disabled: thumbs[keyIndex(key)]?.matches(':disabled') === true });
        },
        incrementThumb(key, stepSize = 1) {
            owner.send({ type: 'COMMAND', index: keyIndex(key), name: 'increment', value: 0, stepSize, disabled: thumbs[keyIndex(key)]?.matches(':disabled') === true });
        },
        decrementThumb(key, stepSize = 1) {
            owner.send({ type: 'COMMAND', index: keyIndex(key), name: 'decrement', value: 0, stepSize, disabled: thumbs[keyIndex(key)]?.matches(':disabled') === true });
        },
        focusThumb(key) {
            thumbs[keyIndex(key)]?.focus({ preventScroll: true });
        },
        validation() {
            return field ? field.validation() : VALID;
        },
    };
}

export type { Session };
export { reasonOf };
