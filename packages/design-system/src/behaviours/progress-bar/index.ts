/**
 * Progress bar (`ui-progress-bar`): a read-only indicator of an operation's progress.
 *
 * The host owns the value and whether it is known. The controller normalises them (see
 * `model.ts`) and projects them onto the owned part, a `<div data-ui-part="progress-bar">`
 * that the controller gives `role="progressbar"`. It writes `aria-valuemin`, `aria-valuemax`,
 * and, while determinate, `aria-valuenow` and `aria-valuetext`. While indeterminate it removes
 * the value semantics, as the source does. It also writes the percentage as the owned custom
 * property `--ui-progress-bar-percentage` on the root, for a host fill to read. It never
 * requests a change, never announces updates, never owns the operation it reports and never
 * gives the indicator a tab stop. The host names the indicator with `aria-labelledby` or
 * `aria-label` on the part, because the source adds no default name.
 *
 * Source: react-aria `useProgressBar.ts` (role and ARIA values, lines 106-116) and
 * react-aria-components `ProgressBar.tsx` (pinned aadf9e27). The closest integrated family is
 * `meter`, which shares the normalisation rules and the value text through `numberFormatter`.
 *
 * This module is importable without a DOM: nothing runs until `attachProgressBar`.
 */
import { lifetime, owned, type LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { localeOf } from '../../internal/locale';
import { derive, type ProgressBarOutput } from './model';

export interface ProgressBarOptions {
    /** The current value. Undefined reads as 0. Default 0. */
    readonly value?: number;
    /** The smallest value. Default 0. */
    readonly minValue?: number;
    /** The largest value. Default 100. */
    readonly maxValue?: number;
    /** True when progress is not known. Removes the value semantics. Default false. */
    readonly isIndeterminate?: boolean;
    /** The number format of the value text. Default `{ style: 'percent' }`. Option only. */
    readonly formatOptions?: Intl.NumberFormatOptions;
    /** Text that replaces the formatted value text. An empty string is no override. */
    readonly valueLabel?: string;
    /** The locale of the value text. Undefined uses the nearest `lang`, then the document's. */
    readonly locale?: string;
}

export interface ProgressBarHandle {
    /** Replace the complete option snapshot. Omitted fields take their defaults. */
    update: (options: ProgressBarOptions) => void;
    /** Re-read the locale and re-project the output onto the part. */
    refresh: () => void;
    /** The normalised output. Stale after `destroy`. */
    readonly output: ProgressBarOutput;
    /** Release everything this attachment owns. Idempotent. */
    destroy: () => void;
}

/** The custom property that carries the percentage, from 0 to 100, on the root. Absent while indeterminate. */
export const PERCENTAGE_PROPERTY = '--ui-progress-bar-percentage';

/** A part the controller cannot use. Thrown by direct attachment and reported by the element. */
export class ProgressBarStructureError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ProgressBarStructureError';
    }
}

type State = 'determinate' | 'indeterminate' | 'stopped';

interface Context {
    readonly options: ProgressBarOptions;
    /** The locale of the root as last read from the DOM. */
    readonly hostLocale: string;
    readonly output: ProgressBarOutput;
}

type Event =
    | { readonly type: 'OPTIONS'; readonly options: ProgressBarOptions; readonly hostLocale: string }
    | { readonly type: 'OBSERVE'; readonly hostLocale: string }
    | { readonly type: 'DESTROY' };

/** The machine performs no effects: the projection runs on each accepted step. */
type Effect = never;

/** The state an accepted option snapshot leads to. The flag alone decides it; the value is kept in both. */
function stateFor(options: ProgressBarOptions): 'determinate' | 'indeterminate' {
    return options.isIndeterminate ? 'indeterminate' : 'determinate';
}

const progressMachine = defineMachine<State, Context, Event, Effect>({
    id: 'progress-bar',
    states: ['determinate', 'indeterminate', 'stopped'],
    any: {
        OPTIONS: (s, e) =>
            accept(stateFor(e.options), {
                ...s.context,
                options: e.options,
                hostLocale: e.hostLocale,
                output: outputOf(e.options, e.hostLocale),
            }),
        // Re-projection is idempotent: the lifetime writes only what differs, so a refresh with nothing changed is harmless.
        OBSERVE: (s, e) => accept(s.state === 'indeterminate' ? 'indeterminate' : 'determinate', {
            ...s.context,
            hostLocale: e.hostLocale,
            output: outputOf(s.context.options, e.hostLocale),
        }),
        DESTROY: (s) => accept('stopped', s.context),
    },
    on: {
        stopped: {
            OPTIONS: (s) => ignore(s, 'stopped'),
            OBSERVE: (s) => ignore(s, 'stopped'),
        },
    },
});

function outputOf(options: ProgressBarOptions, hostLocale: string): ProgressBarOutput {
    return derive(
        {
            value: options.value,
            minValue: options.minValue,
            maxValue: options.maxValue,
            isIndeterminate: options.isIndeterminate === true,
            valueLabel: options.valueLabel,
            formatOptions: options.formatOptions,
        },
        options.locale ?? hostLocale,
    );
}

/** Validate a complete snapshot. A wrong type is a TypeError, as the element reports it. */
function checkOptions(value: unknown): ProgressBarOptions {
    if (typeof value !== 'object' || value === null) throw new TypeError('progress bar options must be an object');
    const source = value as Record<string, unknown>;
    const result: { -readonly [K in keyof ProgressBarOptions]?: ProgressBarOptions[K] } = {};
    for (const key of ['value', 'minValue', 'maxValue'] as const) {
        const field = source[key];
        if (field === undefined) continue;
        if (typeof field !== 'number') throw new TypeError(`progress bar option ${key} must be a number or undefined`);
        result[key] = field;
    }
    const isIndeterminate = source.isIndeterminate;
    if (isIndeterminate !== undefined) {
        if (typeof isIndeterminate !== 'boolean') throw new TypeError('progress bar option isIndeterminate must be a boolean or undefined');
        result.isIndeterminate = isIndeterminate;
    }
    const formatOptions = source.formatOptions;
    if (formatOptions !== undefined) {
        if (typeof formatOptions !== 'object' || formatOptions === null)
            throw new TypeError('progress bar option formatOptions must be an object or undefined');
        result.formatOptions = formatOptions as Intl.NumberFormatOptions;
    }
    for (const key of ['valueLabel', 'locale'] as const) {
        const field = source[key];
        if (field === undefined) continue;
        if (typeof field !== 'string') throw new TypeError(`progress bar option ${key} must be a string or undefined`);
        result[key] = field;
    }
    return result;
}

/**
 * The owned part: exactly one `data-ui-part="progress-bar"` element. It may be any element except
 * a native `<progress>` or `<meter>`, which already carry their own value semantics that would
 * conflict with the `role` and ARIA values written here.
 */
function scanPart(root: HTMLElement): HTMLElement {
    const parts = owned<HTMLElement>(root, '[data-ui-part="progress-bar"]');
    if (parts.length !== 1) throw new ProgressBarStructureError(`progress bar needs exactly one progress-bar part, found ${parts.length}`);
    const part = parts[0] as HTMLElement;
    if (part.localName === 'progress' || part.localName === 'meter')
        throw new ProgressBarStructureError(`the progress-bar part must not be a native ${part.localName} element`);
    return part;
}

/**
 * Attach the progress bar controller to `root`. The root holds one `[data-ui-part="progress-bar"]`
 * element; the element form `ui-progress-bar` uses this same function.
 */
export function attachProgressBar(root: HTMLElement, initial: ProgressBarOptions = {}): ProgressBarHandle {
    const options = checkOptions(initial);
    const hostLocale = localeOf(root);
    // Lifetime first, so a second attachment of the same root fails before anything is written.
    const life = lifetime(root, 'progress-bar');
    try {
        const part = scanPart(root);
        const project = (next: { readonly state: State; readonly context: Context }): void => {
            if (next.state === 'stopped') return;
            const output = next.context.output;
            life.attr(part, 'role', 'progressbar');
            life.attr(part, 'aria-valuemin', String(output.minValue));
            life.attr(part, 'aria-valuemax', String(output.maxValue));
            // Indeterminate: the value semantics are removed rather than given a made-up number (`useProgressBar.ts` lines 109, 112).
            life.attr(part, 'aria-valuenow', output.isIndeterminate ? null : String(output.value));
            life.attr(part, 'aria-valuetext', output.valueText ?? null);
            life.style(root, PERCENTAGE_PROPERTY, output.percentage === undefined ? null : String(output.percentage));
        };
        const machine = createOwner(
            progressMachine,
            { state: stateFor(options), context: { options, hostLocale, output: outputOf(options, hostLocale) } },
            { owner: 'progress-bar', commit: project },
        );
        project(machine.snapshot);
        life.defer(() => machine.stop());
        return buildHandle(life, root, part, machine);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
}

function buildHandle(
    life: LifetimeControls,
    root: HTMLElement,
    part: HTMLElement,
    owner: MachineOwner<State, Context, Event>,
): ProgressBarHandle {
    let destroyed = false;
    return {
        update(next) {
            owner.send({ type: 'OPTIONS', options: checkOptions(next), hostLocale: localeOf(root) });
        },
        refresh() {
            // A replaced part would leave the controller writing to a node that is no longer in the document.
            if (owner.alive && scanPart(root) !== part)
                throw new ProgressBarStructureError('the progress-bar part was replaced; destroy this attachment and attach again');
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
