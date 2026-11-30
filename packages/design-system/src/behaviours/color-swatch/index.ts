/**
 * ColorSwatch controller (contract `color-swatch`, revision 1).
 *
 * A swatch shows a colour and names it. The root element is the swatch: the
 * controller gives it `role="img"`, a localised `aria-roledescription` and an
 * `aria-label` made from the colour's name, and exposes the accepted colour to
 * the host as an inert custom property and, optionally, as the `fill` of an SVG
 * paint part. It dispatches no events, holds no listener, timer or observer,
 * and has no value, selection or form behaviour.
 *
 * One flat machine owns the dynamic binding. `aria-label` and
 * `aria-labelledby` are both host input and controller output: a value that
 * differs from the controller's last write is a new host value, and the latest
 * host value is written back on destroy.
 *
 * This module is importable without a DOM. It re-exports the colour model so
 * browser tests and consumers can reach it through this entry.
 */
import { type Controller, generateId, lifetime, owned } from '../../internal/controller';
import { type Color, ColorError } from '../../internal/color';
import { localeOf } from '../../internal/locale';
import { accept, createOwner, defineMachine, ignore, type Snapshot } from '../../internal/machine';
import { describeResolved, resolveColorName, resolveSwatchColor } from './describe';

export * from '../../internal/color';
export {
    DEFAULT_SWATCH_COLOR,
    describeColorSwatch,
    type SwatchDescription,
    type SwatchDescriptionInput,
} from './describe';

export interface ColorSwatchOptions {
    /** A supported colour string or a Color. Absent, null or '' displays transparent white. */
    color?: string | Color | null;
    /** An accessible colour name that replaces the generated one. Blank means none. */
    colorName?: string;
}

export interface ColorSwatchHandle extends Controller<ColorSwatchOptions> {
    /** The accepted colour. */
    readonly color: Color;
    /** `color.toString('css')`. */
    readonly cssColor: string;
    /** The colour name in effect: the override, `transparent`, or the generated name. */
    readonly resolvedName: string;
    /** The exact `aria-label` the controller wrote. */
    readonly accessibleLabel: string;
}

type State = 'active' | 'destroyed';

/** Host attributes read when an event is created, before it is dispatched. */
interface Observation {
    readonly locale: string;
    readonly label: string | null;
    readonly labelledBy: string | null;
    readonly id: string;
    /** A free generated id, supplied only when the controller will need one. */
    readonly candidateId: string | null;
}

interface Context {
    readonly color: Color;
    readonly nameOverride: string;
    readonly locale: string;
    /** Adopted host `aria-label`; null when the host has none. */
    readonly hostLabel: string | null;
    /** Adopted host `aria-labelledby`; null when the host has none. */
    readonly hostLabelledBy: string | null;
    /** The host's own id, '' when it supplied none. */
    readonly hostId: string;
    /** The id the controller wrote, or null. */
    readonly generatedId: string | null;
    readonly name: string;
    /** The `aria-label` last projected; null before the first projection. */
    readonly label: string | null;
    /** The `aria-labelledby` last projected; null when none is written. */
    readonly labelledBy: string | null;
    readonly css: string;
    readonly roleDescription: string;
}

type Event =
    | { type: 'UPDATE'; color: Color; nameOverride: string; observation: Observation }
    | { type: 'REFRESH'; observation: Observation }
    | { type: 'DESTROY' };
type Effect = { type: 'release' };

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const COLOR_PROPERTY = '--ui-color-swatch-color';

function tokens(value: string | null): string[] {
    return (value ?? '').split(/\s+/).filter(Boolean);
}

/** A value equal to the controller's last write is its own output; anything else is the host's. */
function adopt(observed: string | null, written: string | null, current: string | null): string | null {
    return observed === written ? current : observed;
}

function sameContext(a: Context, b: Context): boolean {
    return (Object.keys(a) as Array<keyof Context>).every((key) => a[key] === b[key]);
}

/** Pure: adopt host values, then recompute every derived output. */
function derive(base: Context, observation: Observation): Context {
    const hostLabel = adopt(observation.label, base.label, base.hostLabel);
    const hostLabelledBy = adopt(observation.labelledBy, base.labelledBy, base.hostLabelledBy);
    const hostId = base.generatedId !== null && observation.id === base.generatedId ? '' : observation.id;
    const hostTokens = tokens(hostLabelledBy);
    let generatedId: string | null = null;
    let ownId = hostId;
    if (hostTokens.length > 0 && hostId === '') {
        generatedId = base.generatedId ?? observation.candidateId;
        ownId = generatedId ?? '';
    }
    const labelledBy =
        hostTokens.length > 0 ? [ownId, ...hostTokens.filter((token) => token !== ownId)].filter(Boolean).join(' ') : null;
    const description = describeResolved(base.color, base.nameOverride, hostLabel, observation.locale);
    return {
        ...base,
        locale: observation.locale,
        hostLabel,
        hostLabelledBy,
        hostId,
        generatedId,
        name: description.name,
        label: description.label,
        labelledBy,
        css: base.color.toString('css'),
        roleDescription: description.roleDescription,
    };
}

const swatchMachine = defineMachine<State, Context, Event, Effect>({
    id: 'color-swatch',
    states: ['active', 'destroyed'],
    on: {
        active: {
            UPDATE: (s, e) => accept('active', derive({ ...s.context, color: e.color, nameOverride: e.nameOverride }, e.observation)),
            REFRESH: (s, e) => {
                const next = derive(s.context, e.observation);
                return sameContext(s.context, next) ? ignore(s, 'unchanged') : accept('active', next);
            },
            DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            REFRESH: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

function resolveOptions(options: ColorSwatchOptions | undefined): { color: Color; nameOverride: string } {
    const given = options ?? {};
    return { color: resolveSwatchColor(given.color), nameOverride: resolveColorName(given.colorName) };
}

function resolvePaint(root: HTMLElement): Element | null {
    const found = owned<HTMLElement>(root, '[data-ui-part="paint"]') as Element[];
    if (found.length > 1) throw new Error(`Expected at most one paint part in a color swatch, found ${found.length}`);
    const paint = found[0] ?? null;
    if (paint && paint.namespaceURI !== SVG_NAMESPACE)
        throw new Error('A color swatch paint part must be an SVG element');
    return paint;
}

/** Return `name` to the latest host value, but only while it still holds the controller's write. */
function writeBack(root: Element, name: string, written: string | null, host: string | null): void {
    if (written === null || root.getAttribute(name) !== written) return;
    if (host === null) root.removeAttribute(name);
    else root.setAttribute(name, host);
}

const INITIAL: Omit<Context, 'color'> = {
    nameOverride: '',
    locale: 'en-US',
    hostLabel: null,
    hostLabelledBy: null,
    hostId: '',
    generatedId: null,
    name: '',
    label: null,
    labelledBy: null,
    css: '',
    roleDescription: '',
};

/**
 * Attach a swatch to `root`. Throws, leaving nothing behind, for a
 * disconnected root, a duplicate attachment, an invalid paint part or an
 * invalid colour.
 */
export function attachColorSwatch(root: HTMLElement, options: ColorSwatchOptions = {}): ColorSwatchHandle {
    const resolved = resolveOptions(options);
    const life = lifetime(root, 'color-swatch');
    let paint: Element | null;
    try {
        paint = resolvePaint(root);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const initial: Snapshot<State, Context> = { state: 'active', context: { ...INITIAL, color: resolved.color } };
    const owner = createOwner(swatchMachine, initial, {
        owner: 'color-swatch',
        commit(next, previous) {
            if (next.state === 'destroyed') return;
            const now = next.context;
            const before = previous.context;
            life.attr(root, 'role', 'img');
            life.attr(root, 'aria-roledescription', now.roleDescription);
            life.attr(root, 'aria-label', now.label);
            if (now.labelledBy !== null || before.labelledBy !== null) life.attr(root, 'aria-labelledby', now.labelledBy);
            if (now.generatedId !== null) life.attr(root, 'id', now.generatedId);
            else if (before.generatedId !== null && root.getAttribute('id') === before.generatedId) life.attr(root, 'id', null);
            if (paint) life.attr(paint, 'fill', now.css);
            life.style(root, COLOR_PROPERTY, now.css);
        },
        run(effect, self) {
            if (effect.type !== 'release') return;
            const context = self.snapshot.context;
            writeBack(root, 'aria-label', context.label, context.hostLabel);
            writeBack(root, 'aria-labelledby', context.labelledBy, context.hostLabelledBy);
            self.stop();
            life.destroy();
        },
    });
    life.defer(() => {
        owner.stop();
    });

    function observe(): Observation {
        const context = owner.snapshot.context;
        const id = root.getAttribute('id') ?? '';
        const labelledBy = root.getAttribute('aria-labelledby');
        const hostTokens = tokens(adopt(labelledBy, context.labelledBy, context.hostLabelledBy));
        const needsId = hostTokens.length > 0 && context.generatedId === null && id === '';
        return {
            locale: localeOf(root),
            label: root.getAttribute('aria-label'),
            labelledBy,
            id,
            candidateId: needsId ? generateId(root.ownerDocument, 'color-swatch') : null,
        };
    }

    function report(error: unknown): void {
        const view = root.ownerDocument.defaultView;
        if (view) view.reportError(error);
        else throw error;
    }

    try {
        owner.send({ type: 'UPDATE', color: resolved.color, nameOverride: resolved.nameOverride, observation: observe() });
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    return {
        get color() {
            return owner.snapshot.context.color;
        },
        get cssColor() {
            return owner.snapshot.context.css;
        },
        get resolvedName() {
            return owner.snapshot.context.name;
        },
        get accessibleLabel() {
            return owner.snapshot.context.label ?? '';
        },
        update(next) {
            if (!owner.alive) return;
            let accepted: { color: Color; nameOverride: string };
            try {
                accepted = resolveOptions(next);
            } catch (error: unknown) {
                // Rejected before it becomes an event: the snapshot is unchanged.
                report(error instanceof ColorError ? error : new ColorError('type', String(error), next));
                return;
            }
            owner.send({ type: 'UPDATE', color: accepted.color, nameOverride: accepted.nameOverride, observation: observe() });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH', observation: observe() });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
