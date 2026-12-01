/**
 * `attachColorPicker`: one accepted colour shared by the colour editors inside a
 * composition. The picker renders nothing of its own. Its children are the host's
 * own markup (`ui-color-area`, `ui-color-slider`, `ui-color-wheel`, `ui-color-field`,
 * `ui-color-swatch-picker`, `ui-color-swatch`), found by tag, and it writes their
 * colour through their public `.options`. There is no React-style context: the
 * picker is the only place that holds the colour.
 *
 * Source: react-spectrum aadf9e27, ColorPicker.tsx 58-83 (the provider) and
 * useColorPickerState.ts 16-28 (controlled or uncontrolled value, `#000000`
 * default, null ignored).
 */
import { type Color, colorsEqual, normalizeColor } from '../../internal/color';
import { type Controller, lifetime } from '../../internal/controller';
import { createOwner, type MachineOwner } from '../../internal/machine';
import { colorPickerMachine, type Ctx, type Ev, type Effect, type Reason, type State } from './machine';

export type { Reason } from './machine';

/** Editors the picker synchronises. Each takes `.options.value` (or `.options.color` for the swatch). */
export const COLOR_PICKER_CHILD_TAGS = [
    'ui-color-area',
    'ui-color-slider',
    'ui-color-wheel',
    'ui-color-field',
    'ui-color-swatch-picker',
    'ui-color-swatch',
] as const;

const CHILD_SELECTOR = COLOR_PICKER_CHILD_TAGS.join(',');
const SOURCE_DEFAULT = '#000000';

/** The request the picker reports before accepting a child's proposal. `value` is never null here. */
export interface ColorPickerRequest {
    readonly value: Color;
    readonly reason: Reason;
    readonly originalEvent?: Event;
}

/** Sent after an uncontrolled change has been accepted and every child has been updated. Never sent for `update()`. */
export interface ColorPickerChange {
    readonly value: Color;
    readonly reason: Reason;
}

export interface ColorPickerOptions {
    /** A colour string or Color. Controlled while defined; a controlled picker changes only when the host updates it. */
    value?: string | Color;
    /** The starting colour when `value` is not given. Defaults to `#000000`, as the source does. */
    defaultValue?: string | Color;
    /** Return false (or call `preventDefault()` on the element event) to refuse a child's proposed colour. */
    onValueRequest?: (request: ColorPickerRequest) => boolean | void;
    onValueChange?: (change: ColorPickerChange) => void;
}

export interface ColorPickerHandle extends Controller<ColorPickerOptions> {
    update(options: ColorPickerOptions): void;
    refresh(): void;
    destroy(): void;
    /** The accepted colour that every child currently shows. */
    readonly value: Color;
    /** The colour an uncontrolled picker starts from. */
    readonly defaultValue: Color;
    readonly controlled: boolean;
}

/** A child editor as the picker sees it: an element whose `.options` may not exist before it upgrades. */
type Editor = HTMLElement & { options?: Record<string, unknown> };

function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

function assertOptions(options: ColorPickerOptions): void {
    for (const key of ['value', 'defaultValue'] as const) {
        const value: unknown = options[key];
        if (value === undefined) continue;
        if (typeof value !== 'string' && (typeof value !== 'object' || value === null)) {
            throw new TypeError(`${key} must be a colour string or a Color`);
        }
    }
}

/** The picker that owns `child`: the nearest ancestor whose root is a colour picker (`data-ui-root="color-picker"`). */
function ownerOf(child: Element): Element | null {
    return child.parentElement?.closest('[data-ui-root="color-picker"]') ?? null;
}

function isChildTag(el: Element): boolean {
    return (COLOR_PICKER_CHILD_TAGS as readonly string[]).includes(el.localName);
}

function isChildNode(node: Node): boolean {
    if (!(node instanceof Element)) return false;
    return isChildTag(node) || node.querySelector(CHILD_SELECTOR) !== null;
}

export function attachColorPicker(root: HTMLElement, initial: ColorPickerOptions = {}): ColorPickerHandle {
    assertOptions(initial);
    const controlled = initial.value !== undefined;
    let current: ColorPickerOptions = initial;
    let defaults: Color = normalizeColor(initial.defaultValue ?? SOURCE_DEFAULT);
    const start: Color = controlled ? normalizeColor(initial.value as string | Color) : defaults;

    const life = lifetime(root, 'color-picker');
    let owner!: MachineOwner<State, Ctx, Ev>;
    // True only while the picker writes children. A child request raised inside that window is an echo, not a proposal.
    let fanning = false;

    function reportOn(work: () => void): void {
        try {
            work();
        } catch (error: unknown) {
            reportHostError(root, error);
        }
    }

    /** The child editors this picker owns, in document order. Nested pickers keep their own children. */
    function childrenOf(): Editor[] {
        return Array.from(root.querySelectorAll<Editor>(CHILD_SELECTOR)).filter((child) => ownerOf(child) === root);
    }

    /**
     * Write `color` into one child. A child that attached before this picker reached it is uncontrolled, and
     * an uncontrolled child refuses a `value` (a mode switch). Such a child is taken out, given the colour
     * while detached (its snapshot is kept), and put back, so it attaches controlled. Its element then keeps
     * the picker's colour like the others. Removing a focused child loses its focus; see the contract.
     */
    function write(child: Editor, key: string, color: Color): void {
        try {
            child.options = { ...child.options, [key]: color };
            return;
        } catch (error: unknown) {
            // Each family words this its own way (TypeError, or its own error class), so the message decides.
            if (!(error instanceof Error) || !/cannot switch/.test(error.message)) throw error;
        }
        const parent = child.parentNode;
        const next = child.nextSibling;
        child.remove();
        child.options = { ...child.options, [key]: color };
        parent?.insertBefore(child, next);
        child.options = { ...child.options, [key]: color };
    }

    /** Write `color` into every child. A child that refuses the write is reported and the others still update. */
    function broadcast(color: Color): void {
        fanning = true;
        try {
            for (const child of childrenOf()) {
                reportOn(() => write(child, child.localName === 'ui-color-swatch' ? 'color' : 'value', color));
            }
        } finally {
            fanning = false;
        }
    }

    // Run effects after the machine has decided them. Each effect has exactly one place that carries it out.
    const run = (effect: Effect): void => {
        if (effect.type === 'broadcast') broadcast(effect.value);
        else if (effect.type === 'change') reportOn(() => current.onValueChange?.({ value: effect.value, reason: effect.reason }));
    };

    owner = createOwner(colorPickerMachine, { state: 'ready', context: { accepted: start, revision: 0 } }, {
        owner: 'color-picker',
        commit: () => undefined,
        run,
    });
    life.defer(() => owner.stop());

    try {
        // Capture phase on the picker: the child's own event never reaches host listeners above the picker.
        life.listen(
            root,
            'ui-value-request',
            (event) => {
                const child = event.target;
                // Only a child editor is handled here. A nested picker's own request is not, even when it sits inside this picker.
                if (!(child instanceof Element) || !isChildTag(child) || ownerOf(child) !== root) return;
                event.stopPropagation();
                onChildRequest(event);
            },
            { capture: true },
        );

        // Children added or refreshed later must receive the accepted colour. Child internals also mutate
        // the tree (text, parts), so only an insertion of a child triggers a sync: no feedback loop.
        const observer = new MutationObserver((records) => {
            if (!owner.alive) return;
            if (records.some((record) => Array.from(record.addedNodes).some(isChildNode))) owner.send({ type: 'SYNC' });
        });
        observer.observe(root, { childList: true, subtree: true });
        life.observe(observer);

        // Initial fan-out, after the children exist. Children that connect after the picker attach with this value.
        owner.send({ type: 'SYNC' });
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    function onChildRequest(event: Event): void {
        if (!owner.alive || fanning) {
            event.preventDefault();
            return;
        }
        const detail = (event as CustomEvent<{ value: Color | null; reason: Reason; originalEvent?: Event }>).detail;
        // The source's setColor ignores null (useColorPickerState.ts 24). An empty field proposes null; refuse it.
        if (!detail || detail.value === null) {
            event.preventDefault();
            return;
        }
        if (colorsEqual(detail.value, owner.snapshot.context.accepted)) {
            event.preventDefault();
            return;
        }
        let refused = false;
        reportOn(() => {
            refused = current.onValueRequest?.({ value: detail.value as Color, reason: detail.reason, originalEvent: detail.originalEvent }) === false;
        });
        if (refused) {
            event.preventDefault();
            return;
        }
        // A controlled picker waits for the host to update `value`. The child keeps showing the accepted colour meanwhile.
        if (!controlled) owner.send({ type: 'PROPOSED', value: detail.value, reason: detail.reason });
    }

    return {
        update(options) {
            if (!owner.alive) return;
            assertOptions(options);
            if ((options.value !== undefined) !== controlled) {
                throw new TypeError('A colour picker cannot switch between controlled and uncontrolled');
            }
            // Derive first: a refused snapshot throws here and leaves the controller as it was.
            const nextDefaults = normalizeColor(options.defaultValue ?? SOURCE_DEFAULT);
            const next = controlled ? normalizeColor(options.value as string | Color) : null;
            current = options;
            defaults = nextDefaults;
            if (next && !colorsEqual(next, owner.snapshot.context.accepted)) owner.send({ type: 'HOST_VALUE', value: next });
            else owner.send({ type: 'SYNC' });
        },
        refresh() {
            if (!owner.alive) return;
            owner.send({ type: 'SYNC' });
        },
        destroy() {
            if (!owner.alive) return;
            owner.send({ type: 'DESTROY' });
            life.destroy();
        },
        get value() {
            return owner.snapshot.context.accepted;
        },
        get defaultValue() {
            return defaults;
        },
        get controlled() {
            return controlled;
        },
    };
}
