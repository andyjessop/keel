/**
 * ColorSwatchPicker controller (contract `color-swatch-picker`, revision 0).
 *
 * A single-selection colour picker. The root is also the root of a ListBox
 * (`attachListBox`), so keyboard, pointer, typeahead and layout behaviour are
 * the listbox's. This controller adds the colour rules: each item's colour comes
 * from its `data-color`, identity is the normalised `#RRGGBBAA` string, the
 * accepted colour is a value channel with the request/answer protocol, and
 * names come from the colour model.
 *
 * Owned by this module: the item identity (`data-ui-key`), the item's text
 * (`data-ui-text`), the item's accessible name when the host gave none, the
 * root's default name, and the `color` attribute of a nested `ui-color-swatch`
 * that has none. Each is restored on destroy only while it still equals the
 * controller's last write.
 *
 * This module is importable without a DOM: nothing here touches `window` or
 * `document` at the top level, and it registers nothing.
 */
import { type Controller, lifetime, owned } from '../../internal/controller';
import { type Color, ColorError, colorIdentity, getAccessibleColorName, normalizeColor } from '../../internal/color';
import { localeOf } from '../../internal/locale';
import { createOwner } from '../../internal/machine';
import { attachListBox, type ListBoxHandle, type ListBoxOptions, type SelectionReason } from '../listbox';
import { type ColourMap, colourMachine, type PickerEffect } from './machine';

/** Source default: the picker never sets a colour, so `useColorPickerState` falls back to black (`props.defaultValue || '#000000'`). */
const DEFAULT_COLOR = '#000000';
/** Source default for `layout` (`ColorSwatchPicker.tsx` line 85). */
const DEFAULT_LAYOUT: ColorSwatchPickerLayout = 'grid';
/** English default name (`react-aria-components/intl/en-US.json`, key `colorSwatchPicker`, used at `ColorSwatchPicker.tsx` line 83). */
const DEFAULT_LABEL = 'Color swatches';

export type ColorSwatchPickerLayout = 'grid' | 'stack';

export interface ColorSwatchPickerRequest {
    /** The colour the user asked for. */
    readonly value: Color;
    readonly reason: SelectionReason;
    readonly originalEvent?: Event;
}

export interface ColorSwatchPickerChange {
    readonly value: Color;
    readonly reason: SelectionReason;
}

export interface ColorSwatchPickerOptions {
    /** Controlled colour. Any value other than `undefined` makes the picker controlled for the whole attachment. */
    value?: string | Color;
    /** Uncontrolled starting colour. Default `#000000`. */
    defaultValue?: string | Color;
    /** `grid` (default) or `stack`. Passed to the listbox, which chooses the arrow-key rule. */
    layout?: ColorSwatchPickerLayout;
    /** Called before an accepted change. Returning `false` refuses it. */
    onValueRequest?: (request: ColorSwatchPickerRequest) => boolean | void;
    /** Called after an accepted change in uncontrolled mode. Never called for `update()`. */
    onValueChange?: (change: ColorSwatchPickerChange) => void;
}

export interface ColorSwatchPickerHandle extends Controller<ColorSwatchPickerOptions> {
    /** The accepted colour. */
    readonly value: Color;
    readonly layout: ColorSwatchPickerLayout;
}

/** A structural problem with the items or the options. Nothing is left attached. */
export class ColorSwatchPickerError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ColorSwatchPickerError';
    }
}

interface ScannedItem {
    readonly element: HTMLElement;
    readonly key: string;
    readonly color: Color;
    readonly colorText: string;
}

/** Parse one option value. `null`, a non-colour type and unsupported text are all rejected. */
function parseValue(value: unknown, field: string): Color {
    if (value === null) {
        throw new ColorSwatchPickerError(`${field} must be a colour; leave it undefined to make the picker uncontrolled`);
    }
    if (typeof value !== 'string' && typeof value !== 'object') {
        throw new ColorError('type', `${field} must be a colour string or Color, got ${typeof value}`, value);
    }
    return normalizeColor(value as string | Color);
}

function assertOptions(options: ColorSwatchPickerOptions): void {
    if (options.value !== undefined) parseValue(options.value, 'value');
    if (options.defaultValue !== undefined) parseValue(options.defaultValue, 'defaultValue');
    if (options.layout !== undefined && options.layout !== 'grid' && options.layout !== 'stack') {
        throw new ColorSwatchPickerError(`layout must be "grid" or "stack", got ${String(options.layout)}`);
    }
}

/**
 * Read every owned item. Each needs a `data-color` that parses. Two items with
 * the same normalised identity are rejected, so the same colour can never be
 * two selectable items (contract decision 4).
 */
function scanItems(root: HTMLElement): ScannedItem[] {
    const seen = new Set<string>();
    const items: ScannedItem[] = [];
    for (const element of owned<HTMLElement>(root, '[data-ui-part="item"]')) {
        const text = element.getAttribute('data-color');
        if (text === null) throw new ColorSwatchPickerError('Every item needs a data-color attribute');
        let color: Color;
        try {
            color = normalizeColor(text);
        } catch {
            throw new ColorSwatchPickerError(`Item data-color "${text}" is not a supported colour`);
        }
        const key = colorIdentity(color);
        if (seen.has(key)) throw new ColorSwatchPickerError(`Two items share the colour ${key}; each item needs its own colour`);
        seen.add(key);
        items.push({ element, key, color, colorText: text });
    }
    return items;
}

/** Attach a ColorSwatchPicker to `root`. Throws for invalid options or items; nothing is left attached. */
export function attachColorSwatchPicker(root: HTMLElement, initial: ColorSwatchPickerOptions = {}): ColorSwatchPickerHandle {
    assertOptions(initial);
    const life = lifetime(root, 'color-swatch-picker');
    const locale = localeOf(root);
    const controlled = initial.value !== undefined;
    let options: ColorSwatchPickerOptions = { ...initial };
    let layout: ColorSwatchPickerLayout = initial.layout ?? DEFAULT_LAYOUT;
    let ready = false;

    const colourMap = (scanned: readonly ScannedItem[]): ColourMap => new Map(scanned.map((item) => [item.key, item.color] as const));

    /** Write the owned attributes of each item and of any nested swatch that has no colour. Must run before the listbox reads the keys. */
    function writeItems(scanned: readonly ScannedItem[]): void {
        for (const item of scanned) {
            const { element } = item;
            life.attr(element, 'data-ui-key', item.key);
            // The item's text for typeahead and announcements: the source's `textValue` (`ColorSwatchPicker.tsx` line 160).
            life.attr(element, 'data-ui-text', item.color.getColorName(locale));
            if (!element.hasAttribute('aria-label') && !element.hasAttribute('aria-labelledby')) {
                // The source names the item from its child swatch, whose name is the accessible colour name (ColorSwatch.tsx).
                life.attr(element, 'aria-label', getAccessibleColorName(item.color, locale));
            }
            for (const swatch of owned<HTMLElement>(element, 'ui-color-swatch')) {
                if (!swatch.hasAttribute('color')) life.attr(swatch, 'color', item.colorText);
            }
        }
    }

    const initialColor = controlled ? parseValue(initial.value, 'value') : parseValue(initial.defaultValue ?? DEFAULT_COLOR, 'defaultValue');
    const machine = createOwner(
        colourMachine,
        { state: 'detached', context: { controlled, value: initialColor, colours: new Map(), pending: null } },
        {
            owner: 'color-swatch-picker',
            run: (effect: PickerEffect) => runEffect(effect),
        },
    );
    life.defer(() => machine.stop());

    function selectionOptions(): ListBoxOptions {
        return {
            selectionMode: 'single',
            // The listbox is always controlled by the picker: it shows the accepted colour and never commits on its own.
            selectedKeys: [colorIdentity(machine.snapshot.context.value)],
            disallowEmptySelection: true,
            selectionBehavior: 'toggle',
            layout,
            onSelectionChange: (request) => {
                // Source: the listbox is single selection and `disallowEmptySelection`. The picker decides, then updates the listbox.
                const keys = Array.isArray(request.value) ? request.value : [];
                const key = keys[0];
                if (ready && keys.length === 1 && key !== undefined) {
                    machine.send({
                        type: 'REQUEST',
                        key,
                        reason: request.reason,
                        ...(request.originalEvent ? { event: request.originalEvent } : {}),
                    });
                }
                return false;
            },
        };
    }

    function runEffect(effect: PickerEffect): void {
        if (effect.type === 'sync') {
            if (ready) listbox.update(selectionOptions());
        } else if (effect.type === 'ask') {
            const verdict = options.onValueRequest?.({
                value: effect.request.color,
                reason: effect.request.reason,
                ...(effect.request.event ? { originalEvent: effect.request.event } : {}),
            });
            machine.send({ type: 'ANSWER', accepted: verdict !== false });
        } else {
            options.onValueChange?.({ value: effect.value, reason: effect.reason });
        }
    }

    let listbox!: ListBoxHandle;
    try {
        const scanned = scanItems(root);
        writeItems(scanned);
        listbox = attachListBox(root, selectionOptions());
        life.defer(() => listbox.destroy());
        machine.send({ type: 'START', controlled, value: initialColor, colours: colourMap(scanned) });
    } catch (failure: unknown) {
        life.destroy();
        throw failure;
    }
    ready = true;
    // The root is the listbox root and this lifetime writes its own kind last (select does the same).
    life.attr(root, 'data-ui-root', 'color-swatch-picker');
    if (!root.hasAttribute('aria-label') && !root.hasAttribute('aria-labelledby')) {
        life.attr(root, 'aria-label', DEFAULT_LABEL);
    }

    return {
        get value() {
            return machine.snapshot.context.value;
        },
        get layout() {
            return layout;
        },
        update(next: ColorSwatchPickerOptions) {
            assertOptions(next);
            if ((next.value !== undefined) !== controlled) {
                throw new ColorSwatchPickerError('An update cannot switch a picker between controlled and uncontrolled');
            }
            options = { ...next };
            layout = next.layout ?? DEFAULT_LAYOUT;
            if (controlled) machine.send({ type: 'HOST', value: parseValue(next.value, 'value') });
            listbox.update(selectionOptions());
        },
        refresh() {
            const scanned = scanItems(root);
            writeItems(scanned);
            machine.send({ type: 'ITEMS', colours: colourMap(scanned) });
            listbox.refresh();
        },
        destroy() {
            life.destroy();
        },
    };
}
