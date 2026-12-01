/**
 * Meter (`ui-meter`): a read-only measurement shown on a native `<meter>`.
 *
 * The host owns the value. The controller normalises it (see `model.ts`), writes
 * the native `<meter>` part's `min`, `max`, `value` and `aria-valuetext`, and
 * exposes the percentage as the owned custom property `--ui-meter-percentage` on
 * the root, for a host fill to read. It never requests a change, never announces
 * updates, never infers progress from the number and never gives the meter a
 * tab stop. The native `<meter>` supplies the role and the range semantics.
 *
 * Source: react-aria `useMeter.ts` (role `meter`, lines 34-44) and react-aria-components
 * `Meter.tsx` (pinned aadf9e27). The closest integrated family for value text is `slider`
 * (`locale`, `formatOptions` and `aria-valuetext` through `numberFormatter`).
 *
 * This module is importable without a DOM: nothing runs until `attachMeter`.
 */
import { lifetime, owned, type LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { localeOf } from '../../internal/locale';
import { derive, type MeterOutput } from './model';

export interface MeterOptions {
    /** The measured value. Undefined reads as 0. Default 0. */
    readonly value?: number;
    /** The smallest value. Default 0. */
    readonly minValue?: number;
    /** The largest value. Default 100. */
    readonly maxValue?: number;
    /** The number format of the value text. Default `{ style: 'percent' }`. Option only. */
    readonly formatOptions?: Intl.NumberFormatOptions;
    /** Text that replaces the formatted value text. An empty string is no override. */
    readonly valueLabel?: string;
    /** The locale of the value text. Undefined uses the nearest `lang`, then the document's. */
    readonly locale?: string;
}

export interface MeterHandle {
    /** Replace the complete option snapshot. Omitted fields take their defaults. */
    update: (options: MeterOptions) => void;
    /** Re-read the locale and re-project the output onto the native part. */
    refresh: () => void;
    /** The normalised output. Stale after `destroy`. */
    readonly output: MeterOutput;
    /** Release everything this attachment owns. Idempotent. */
    destroy: () => void;
}

/** The custom property that carries the percentage, from 0 to 100, on the root. */
export const PERCENTAGE_PROPERTY = '--ui-meter-percentage';

/** A part the controller cannot use. Thrown by direct attachment and reported by the element. */
export class MeterStructureError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MeterStructureError';
    }
}

type State = 'ready' | 'stopped';

interface Context {
    readonly options: MeterOptions;
    /** The locale of the root as last read from the DOM. */
    readonly hostLocale: string;
    readonly output: MeterOutput;
}

type Event =
    | { readonly type: 'OPTIONS'; readonly options: MeterOptions; readonly hostLocale: string }
    | { readonly type: 'OBSERVE'; readonly hostLocale: string }
    | { readonly type: 'DESTROY' };

/** The machine performs no effects: the projection runs on each accepted step. */
type Effect = never;

const meterMachine = defineMachine<State, Context, Event, Effect>({
    id: 'meter',
    states: ['ready', 'stopped'],
    any: {
        OPTIONS: (s, e) => {
            const options = e.options;
            return accept('ready', { ...s.context, options, hostLocale: e.hostLocale, output: outputOf(options, e.hostLocale) });
        },
        // Re-projection is idempotent: the lifetime writes only what differs, so a refresh with nothing changed is harmless.
        OBSERVE: (s, e) => accept('ready', { ...s.context, hostLocale: e.hostLocale, output: outputOf(s.context.options, e.hostLocale) }),
        DESTROY: (s) => accept('stopped', s.context),
    },
    on: {
        stopped: {
            OPTIONS: (s) => ignore(s, 'stopped'),
            OBSERVE: (s) => ignore(s, 'stopped'),
        },
    },
});

function outputOf(options: MeterOptions, hostLocale: string): MeterOutput {
    return derive(
        {
            value: options.value,
            minValue: options.minValue,
            maxValue: options.maxValue,
            valueLabel: options.valueLabel,
            formatOptions: options.formatOptions,
        },
        options.locale ?? hostLocale,
    );
}

/** Validate a complete snapshot. A wrong type is a TypeError, as the element reports it. */
function checkOptions(value: unknown): MeterOptions {
    if (typeof value !== 'object' || value === null) throw new TypeError('meter options must be an object');
    const source = value as Record<string, unknown>;
    const result: { -readonly [K in keyof MeterOptions]?: MeterOptions[K] } = {};
    for (const key of ['value', 'minValue', 'maxValue'] as const) {
        const field = source[key];
        if (field === undefined) continue;
        if (typeof field !== 'number') throw new TypeError(`meter option ${key} must be a number or undefined`);
        result[key] = field;
    }
    const formatOptions = source.formatOptions;
    if (formatOptions !== undefined) {
        if (typeof formatOptions !== 'object' || formatOptions === null)
            throw new TypeError('meter option formatOptions must be an object or undefined');
        result.formatOptions = formatOptions as Intl.NumberFormatOptions;
    }
    for (const key of ['valueLabel', 'locale'] as const) {
        const field = source[key];
        if (field === undefined) continue;
        if (typeof field !== 'string') throw new TypeError(`meter option ${key} must be a string or undefined`);
        result[key] = field;
    }
    return result;
}

/** The owned part: exactly one native `<meter>` marked `data-ui-part="meter"`. */
function scanPart(root: HTMLElement): HTMLElement {
    const parts = owned<HTMLElement>(root, '[data-ui-part="meter"]');
    if (parts.length !== 1) throw new MeterStructureError(`meter needs exactly one meter part, found ${parts.length}`);
    const part = parts[0] as HTMLElement;
    if (part.localName !== 'meter') throw new MeterStructureError(`the meter part must be a native meter element, not ${part.localName}`);
    return part;
}

/**
 * Attach the meter controller to `root`. The root holds one native `<meter data-ui-part="meter">`;
 * the element form `ui-meter` uses this same function.
 */
export function attachMeter(root: HTMLElement, initial: MeterOptions = {}): MeterHandle {
    const options = checkOptions(initial);
    const hostLocale = localeOf(root);
    // Lifetime first, so a second attachment of the same root fails before anything is written.
    const life = lifetime(root, 'meter');
    try {
        const part = scanPart(root);
        const project = (next: { readonly state: State; readonly context: Context }): void => {
            if (next.state === 'stopped') return;
            const output = next.context.output;
            life.attr(part, 'min', String(output.minValue));
            life.attr(part, 'max', String(output.maxValue));
            life.attr(part, 'value', String(output.value));
            life.attr(part, 'aria-valuetext', output.valueText);
            life.style(root, PERCENTAGE_PROPERTY, String(output.percentage));
        };
        const machine = createOwner(
            meterMachine,
            { state: 'ready', context: { options, hostLocale, output: outputOf(options, hostLocale) } },
            { owner: 'meter', commit: project },
        );
        project(machine.snapshot);
        life.defer(() => machine.stop());
        return buildHandle(life, root, part, machine);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
}

function buildHandle(life: LifetimeControls, root: HTMLElement, part: HTMLElement, owner: MachineOwner<State, Context, Event>): MeterHandle {
    let destroyed = false;
    return {
        update(next) {
            owner.send({ type: 'OPTIONS', options: checkOptions(next), hostLocale: localeOf(root) });
        },
        refresh() {
            // A replaced part would leave the controller writing to a node that is no longer in the document.
            if (owner.alive && scanPart(root) !== part)
                throw new MeterStructureError('the meter part was replaced; destroy this attachment and attach again');
            owner.send({ type: 'OBSERVE', hostLocale: localeOf(root) });
        },
        get output() {
            return owner.snapshot.context.output;
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            owner.send({ type: 'DESTROY' });
            life.destroy();
        },
    };
}
