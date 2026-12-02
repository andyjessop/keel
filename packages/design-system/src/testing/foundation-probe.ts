/**
 * Test-support only. Not exported by the package and not a Keel component.
 * A minimal controller and element built on the shared runtime, used by
 * tests/browser/foundation.spec.js to prove the machine runtime, resource
 * ledger, attachment ownership and element lifecycle in real browsers.
 */
import { type Controller, lifetime, part, setValue } from '../internal/controller';
import { emit } from '../internal/events';
import { accept, createOwner, defineMachine, ignore, reject } from '../internal/machine';
import { projectActivity, projectTokens } from '../internal/state';
import { register, UiElement } from '../elements/base';

export interface ProbeOptions {
    value?: number;
    defaultValue?: number;
    disabled?: boolean;
    delay?: number;
    load?: (signal: AbortSignal) => Promise<number>;
    onValueChange?: (request: { value: number; reason: 'increment' | 'delayed' | 'loaded' }) => boolean | undefined;
}

type State = 'idle' | 'waiting' | 'loading' | 'destroyed';
interface Context {
    readonly options: ProbeOptions;
    readonly value: number;
    readonly operation: number;
}
type Event =
    | { type: 'INCREMENT'; reason: 'increment' | 'delayed' | 'loaded'; amount: number }
    | { type: 'DELAY' }
    | { type: 'TIMER'; operation: number }
    | { type: 'LOAD' }
    | { type: 'LOADED'; operation: number; value: number }
    | { type: 'LOAD_FAILED'; operation: number }
    | { type: 'UPDATE'; options: ProbeOptions }
    | { type: 'COMMIT'; value: number }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'request'; value: number; reason: 'increment' | 'delayed' | 'loaded' }
    | { type: 'startTimer'; operation: number; delay: number }
    | { type: 'startLoad'; operation: number }
    | { type: 'cancelWork' }
    | { type: 'release' };

const controlled = (o: ProbeOptions): boolean => o.value !== undefined;

const probeMachine = defineMachine<State, Context, Event, Effect>({
    id: 'probe',
    states: ['idle', 'waiting', 'loading', 'destroyed'],
    any: {
        UPDATE: (s, e) => {
            if (controlled(e.options) !== controlled(s.context.options))
                return reject(s, 'control mode cannot change during an attachment');
            const value = controlled(e.options) ? (e.options.value as number) : s.context.value;
            return accept(s.state, { ...s.context, options: e.options, value });
        },
        COMMIT: (s, e) =>
            controlled(s.context.options) ? reject(s, 'controlled value waits for the host') : accept(s.state, { ...s.context, value: e.value }),
        DESTROY: (s) => accept('destroyed', s.context, { type: 'cancelWork' }, { type: 'release' }),
        INCREMENT: (s, e) =>
            s.context.options.disabled
                ? reject(s, 'disabled')
                : accept(s.state, s.context, { type: 'request', value: s.context.value + e.amount, reason: e.reason }),
    },
    on: {
        idle: {
            DELAY: (s) =>
                s.context.options.disabled
                    ? reject(s, 'disabled')
                    : accept(
                          'waiting',
                          { ...s.context, operation: s.context.operation + 1 },
                          { type: 'startTimer', operation: s.context.operation + 1, delay: s.context.options.delay ?? 50 },
                      ),
            LOAD: (s) =>
                accept('loading', { ...s.context, operation: s.context.operation + 1 }, {
                    type: 'startLoad',
                    operation: s.context.operation + 1,
                }),
        },
        waiting: {
            TIMER: (s, e) =>
                e.operation === s.context.operation
                    ? accept('idle', s.context, { type: 'request', value: s.context.value + 1, reason: 'delayed' })
                    : ignore(s, 'stale timer'),
        },
        loading: {
            LOAD: (s) =>
                accept('loading', { ...s.context, operation: s.context.operation + 1 }, { type: 'cancelWork' }, {
                    type: 'startLoad',
                    operation: s.context.operation + 1,
                }),
            LOADED: (s, e) =>
                e.operation === s.context.operation
                    ? accept('idle', s.context, { type: 'request', value: e.value, reason: 'loaded' })
                    : ignore(s, 'superseded load'),
            LOAD_FAILED: (s, e) => (e.operation === s.context.operation ? accept('idle', s.context) : ignore(s, 'superseded load')),
        },
        destroyed: {
            INCREMENT: (s) => ignore(s, 'destroyed'),
            UPDATE: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
            COMMIT: (s) => ignore(s, 'destroyed'),
        },
    },
});

export interface ProbeHandle extends Controller<ProbeOptions> {
    getValue: () => number;
    delay: () => void;
    load: () => void;
}

export function attachProbe(root: HTMLElement, initial: ProbeOptions = {}): ProbeHandle {
    if (initial.delay !== undefined && initial.delay < 0) throw new Error('Probe delay must not be negative');
    const life = lifetime(root, 'probe');
    let increment: HTMLElement;
    let output: HTMLOutputElement;
    try {
        increment = part(root, 'increment');
        output = part<HTMLOutputElement>(root, 'output');
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    let cancelTimer: () => void = () => undefined;
    let cancelLoad: () => void = () => undefined;
    const owner = createOwner(
        probeMachine,
        { state: 'idle', context: { options: initial, value: initial.value ?? initial.defaultValue ?? 0, operation: 0 } },
        {
            owner: 'probe',
            commit(next) {
                if (next.state === 'destroyed') return;
                setValue(output, String(next.context.value));
                projectTokens(life, root, [next.context.options.disabled && 'disabled']);
                projectActivity(life, root, next.state === 'loading' ? 'loading' : next.state === 'waiting' ? 'working' : 'idle', 'none');
            },
            run(effect, self) {
                switch (effect.type) {
                    case 'request': {
                        const { options } = self.snapshot.context;
                        const allowed = options.onValueChange?.({ value: effect.value, reason: effect.reason }) !== false;
                        if (allowed && !controlled(options)) self.send({ type: 'COMMIT', value: effect.value });
                        return;
                    }
                    case 'startTimer':
                        cancelTimer = life.timeout(() => self.send({ type: 'TIMER', operation: effect.operation }), effect.delay);
                        return;
                    case 'startLoad': {
                        const op = life.operation();
                        cancelLoad = () => op.cancel();
                        const loader = self.snapshot.context.options.load;
                        if (!loader) {
                            op.settle();
                            self.send({ type: 'LOAD_FAILED', operation: effect.operation });
                            return;
                        }
                        loader(op.signal).then(
                            (value) => {
                                op.settle();
                                self.send({ type: 'LOADED', operation: effect.operation, value });
                            },
                            () => {
                                op.settle();
                                self.send({ type: 'LOAD_FAILED', operation: effect.operation });
                            },
                        );
                        return;
                    }
                    case 'cancelWork':
                        cancelTimer();
                        cancelLoad();
                        return;
                    case 'release':
                        self.stop();
                        life.destroy();
                        return;
                    default:
                        return;
                }
            },
        },
    );
    life.listen(increment, 'click', () => {
        owner.send({ type: 'INCREMENT', reason: 'increment', amount: 1 });
    });
    owner.send({ type: 'UPDATE', options: initial });
    return {
        getValue: () => owner.snapshot.context.value,
        delay: () => owner.send({ type: 'DELAY' }),
        load: () => owner.send({ type: 'LOAD' }),
        refresh: () => owner.send({ type: 'UPDATE', options: owner.snapshot.context.options }),
        update: (options) => {
            if (options.delay !== undefined && options.delay < 0) throw new Error('Probe delay must not be negative');
            owner.send({ type: 'UPDATE', options });
        },
        destroy: () => {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}

export class ProbeElement extends UiElement<ProbeOptions, ProbeHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'number' },
        'default-value': { key: 'defaultValue', type: 'number' },
        disabled: { key: 'disabled', type: 'boolean' },
        delay: { key: 'delay', type: 'number' },
    } as const;
    protected readonly family = 'probe';
    protected partsComplete(): boolean {
        return !!this.querySelector('[data-ui-part="increment"]') && !!this.querySelector('[data-ui-part="output"]');
    }
    protected structure(): readonly unknown[] {
        return [this.querySelector('[data-ui-part="increment"]'), this.querySelector('[data-ui-part="output"]')];
    }
    protected attachController(options: ProbeOptions): ProbeHandle {
        return attachProbe(this, options);
    }
    protected eventOptions(): Partial<ProbeOptions> {
        return {
            onValueChange: (request) => emit(this, 'ui-value-request', request),
        };
    }
    protected override preserve(handle: ProbeHandle, options: ProbeOptions): Partial<ProbeOptions> {
        return options.value === undefined ? { defaultValue: handle.getValue() } : {};
    }
    get value(): number | undefined {
        return this.handle?.getValue();
    }
    delay(): void {
        this.handle?.delay();
    }
    load(): void {
        this.handle?.load();
    }
}

register('ui-test-probe', ProbeElement);
