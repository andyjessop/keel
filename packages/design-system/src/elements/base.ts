/**
 * The shared light-DOM custom-element adapter. A family element subclasses
 * `UiElement`, describes its scalar attributes, required parts and how to
 * attach its canonical controller, and registers its tag with `register`.
 *
 * The element itself owns only its lifecycle: upgrade, waiting for parts,
 * option precedence, batched part reconciliation, readiness projection and
 * disconnect/reconnect. All behaviour stays in the controller.
 *
 * Lifecycle machine (one flat owner per element):
 *
 *   detached  --CONNECT-->        waiting   (observe subtree, probe parts)
 *   waiting   --PROBED complete-> attaching (attach controller)
 *   waiting   --PROBED partial--> waiting   (ignored, keeps observing)
 *   attaching --ATTACHED-->       ready     (data-ui-ready="true")
 *   attaching --FAILED-->         failed    (error reported, data-ui-ready="false")
 *   ready     --MUTATED-->        ready     (probe: refresh, reattach, or back to waiting)
 *   ready     --OPTIONS|ATTRIBUTE--> ready  (controller.update with the complete composed snapshot;
 *                                          a refused update restores the last accepted snapshot and throws to the caller)
 *   failed    --MUTATED|OPTIONS|ATTRIBUTE--> failed (probe; a complete structure retries attachment)
 *   any       --DISCONNECT-->     detached  (preserve declared values, destroy, stop observing)
 */
import type { Controller } from '../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, type Snapshot } from '../internal/machine';
import { createScope, type Scope } from '../internal/scope';

export type AttributeType = 'boolean' | 'string' | 'number' | { readonly enum: readonly string[] };

export interface AttributeSpec<O> {
    readonly key: keyof O & string;
    readonly type: AttributeType;
}

/** Attributes always observed in the subtree. Families add their own through `observedSubtreeAttributes`. */
export const BASE_SUBTREE_ATTRIBUTES = ['id', 'disabled', 'data-ui-part', 'data-ui-key', 'data-ui-value', 'label', 'for', 'name'];

type Options = Record<string, unknown>;

interface Context {
    readonly explicit: Options;
    /** The last explicit snapshot the controller accepted; restored when an update is refused. */
    readonly accepted: Options;
    /** Fields whose attribute changed after the latest `.options` assignment. */
    readonly overrides: ReadonlySet<string>;
    /** Uncontrolled semantic values kept across disconnect/reconnect. */
    readonly preserved: Options;
    readonly structure: readonly unknown[] | null;
}

type State = 'detached' | 'waiting' | 'attaching' | 'ready' | 'failed';

type Event =
    | { type: 'CONNECT' }
    | { type: 'DISCONNECT' }
    | { type: 'MUTATED' }
    | { type: 'PROBED'; complete: boolean; structure: readonly unknown[] }
    | { type: 'ATTACHED' }
    | { type: 'FAILED'; error: unknown }
    | { type: 'OPTIONS'; value: Options }
    | { type: 'ATTRIBUTE'; key: string }
    | { type: 'PRESERVED'; value: Options }
    | { type: 'UPDATED' }
    | { type: 'UPDATE_FAILED' };

type Effect =
    | { type: 'observe' }
    | { type: 'probe' }
    | { type: 'attach' }
    | { type: 'reattach' }
    | { type: 'refresh' }
    | { type: 'update' }
    | { type: 'release' }
    | { type: 'report'; error: unknown };

function sameStructure(a: readonly unknown[] | null, b: readonly unknown[]): boolean {
    return !!a && a.length === b.length && a.every((item, index) => item === b[index]);
}

const lifecycle = defineMachine<State, Context, Event, Effect>({
    id: 'element-lifecycle',
    states: ['detached', 'waiting', 'attaching', 'ready', 'failed'],
    any: {
        OPTIONS: (s, e) => {
            const context = { ...s.context, explicit: e.value, overrides: new Set<string>(), preserved: {} };
            if (s.state === 'ready') return accept(s.state, context, { type: 'update' });
            // A failed attachment may have failed on invalid options; corrected options retry it.
            if (s.state === 'failed') return accept(s.state, context, { type: 'probe' });
            return accept(s.state, context);
        },
        ATTRIBUTE: (s, e) => {
            const overrides = new Set(s.context.overrides).add(e.key);
            const context = { ...s.context, overrides };
            if (s.state === 'ready') return accept(s.state, context, { type: 'update' });
            if (s.state === 'failed') return accept(s.state, context, { type: 'probe' });
            return accept(s.state, context);
        },
        PRESERVED: (s, e) => accept(s.state, { ...s.context, preserved: e.value }),
        UPDATED: (s) => accept(s.state, { ...s.context, accepted: s.context.explicit }),
        // The controller refused the snapshot: the previous accepted snapshot stays in force.
        UPDATE_FAILED: (s) => accept(s.state, { ...s.context, explicit: s.context.accepted, overrides: new Set<string>() }),
        DISCONNECT: (s) =>
            s.state === 'detached'
                ? ignore(s, 'already detached')
                : accept('detached', { ...s.context, structure: null }, { type: 'release' }),
    },
    on: {
        detached: {
            CONNECT: (s) => accept('waiting', s.context, { type: 'observe' }, { type: 'probe' }),
        },
        waiting: {
            MUTATED: (s) => accept('waiting', s.context, { type: 'probe' }),
            PROBED: (s, e) =>
                e.complete
                    ? accept('attaching', { ...s.context, structure: e.structure }, { type: 'attach' })
                    : ignore(s, 'required parts are incomplete'),
        },
        attaching: {
            ATTACHED: (s) => accept('ready', { ...s.context, accepted: s.context.explicit }),
            FAILED: (s, e) => accept('failed', s.context, { type: 'report', error: e.error }),
        },
        ready: {
            MUTATED: (s) => accept('ready', s.context, { type: 'probe' }),
            PROBED: (s, e) => {
                if (!e.complete) return accept('waiting', { ...s.context, structure: null }, { type: 'release' });
                if (!sameStructure(s.context.structure, e.structure))
                    return accept('attaching', { ...s.context, structure: e.structure }, { type: 'reattach' });
                return accept('ready', s.context, { type: 'refresh' });
            },
        },
        failed: {
            MUTATED: (s) => accept('failed', s.context, { type: 'probe' }),
            PROBED: (s, e) =>
                e.complete
                    ? accept('attaching', { ...s.context, structure: e.structure }, { type: 'attach' })
                    : ignore(s, 'required parts are incomplete'),
        },
    },
});

function parseAttribute(value: string | null, type: AttributeType): unknown {
    if (type === 'boolean') return value !== null;
    if (value === null) return undefined;
    if (type === 'string') return value;
    if (type === 'number') {
        const parsed = Number(value);
        return value.trim() !== '' && Number.isFinite(parsed) ? parsed : undefined;
    }
    return type.enum.includes(value) ? value : undefined;
}

export abstract class UiElement<O extends object, H extends Controller<O> = Controller<O>> extends HTMLElement {
    /** Scalar attributes mapped to option fields, keyed by attribute name. */
    static attributeOptions: Readonly<Record<string, AttributeSpec<never>>> = {};
    /** Extra subtree attributes whose change requires part reconciliation. */
    static observedSubtreeAttributes: readonly string[] = [];
    /** Properties other than `options` to recover when assigned before upgrade. */
    static upgradeProperties: readonly string[] = [];

    static get observedAttributes(): string[] {
        // biome-ignore lint/complexity/noThisInStatic: each subclass declares its own attribute map.
        return Object.keys(this.attributeOptions);
    }

    #owner: MachineOwner<State, Context, Event> | undefined;
    #scope: Scope | undefined;
    #handle: H | undefined;
    #observer: MutationObserver | undefined;
    #flush = false;
    /** True while attachController runs; refresh calls made then are replayed once the handle exists. */
    #attaching = false;
    #pendingRefresh: unknown[] = [];

    /** The family identifier, used for diagnostics. */
    protected abstract readonly family: string;
    /** True when every required part is present. */
    protected abstract partsComplete(): boolean;
    /** Identities of required structural parts. A change destroys and reattaches the controller. */
    protected abstract structure(): readonly unknown[];
    /** Attach the canonical controller with a complete options snapshot. */
    protected abstract attachController(options: O): H;
    /** Callback options that dispatch this element's DOM events. */
    protected abstract eventOptions(): Partial<O>;
    /** Uncontrolled semantic values to keep across disconnect. Default: none. */
    protected preserve(_handle: H, _options: O): Partial<O> {
        return {};
    }

    /** The attached controller, when ready. Family commands proxy through it. */
    protected get handle(): H | undefined {
        return this.#handle;
    }

    get options(): O {
        return (this.#machine().snapshot.context.explicit ?? {}) as O;
    }
    set options(value: O) {
        this.#machine().send({ type: 'OPTIONS', value: { ...(value as Options) } });
    }

    /** Reconcile ordinary DOM changes now. Families with view descriptors accept `{viewRevision}`. */
    refresh(argument?: unknown): void {
        if (this.#attaching) {
            // A host listener reacting synchronously to an event dispatched during attachment
            // (for example a view descriptor) must not lose its acknowledgement.
            this.#pendingRefresh.push(argument);
            return;
        }
        const handle = this.#handle as (H & { refresh: (argument?: unknown) => void }) | undefined;
        handle?.refresh(argument);
    }

    connectedCallback(): void {
        this.#recover();
        this.#machine().send({ type: 'CONNECT' });
    }
    disconnectedCallback(): void {
        this.#owner?.send({ type: 'DISCONNECT' });
    }
    adoptedCallback(): void {
        // Disconnect has already released old-document resources; connect reacquires.
    }
    attributeChangedCallback(name: string, previous: string | null, next: string | null): void {
        if (previous === next || !this.#owner) return;
        const spec = (this.constructor as typeof UiElement).attributeOptions[name];
        if (spec) this.#owner.send({ type: 'ATTRIBUTE', key: spec.key });
    }

    #recover(): void {
        const properties = ['options', ...(this.constructor as typeof UiElement).upgradeProperties];
        for (const key of properties) {
            if (!Object.prototype.hasOwnProperty.call(this, key)) continue;
            const value: unknown = Reflect.get(this, key);
            Reflect.deleteProperty(this, key);
            Reflect.set(this, key, value);
        }
    }

    #machine(): MachineOwner<State, Context, Event> {
        if (this.#owner) return this.#owner;
        const initial: Snapshot<State, Context> = {
            state: 'detached',
            context: { explicit: {}, accepted: {}, overrides: new Set(), preserved: {}, structure: null },
        };
        this.#owner = createOwner(lifecycle, initial, {
            owner: `element:${this.localName}`,
            // The lifecycle owner holds no resource itself while detached; its
            // observer and controller are counted separately.
            counted: false,
            commit: (next) => {
                const ready = next.state === 'ready' ? 'true' : 'false';
                if (this.getAttribute('data-ui-ready') !== ready) this.setAttribute('data-ui-ready', ready);
            },
            run: (effect, owner) => {
                this.#run(effect, owner);
            },
        });
        return this.#owner;
    }

    #compose(context: Context): O {
        const specs = (this.constructor as typeof UiElement).attributeOptions as Record<string, AttributeSpec<O>>;
        const fromAttributes: Options = {};
        for (const [name, spec] of Object.entries(specs)) {
            const value = parseAttribute(this.getAttribute(name), spec.type);
            if (value !== undefined && (spec.type !== 'boolean' || value === true)) fromAttributes[spec.key] = value;
        }
        const merged: Options = { ...fromAttributes, ...context.explicit };
        for (const [name, spec] of Object.entries(specs)) {
            if (!context.overrides.has(spec.key)) continue;
            const value = parseAttribute(this.getAttribute(name), spec.type);
            if (value === undefined) delete merged[spec.key];
            else merged[spec.key] = value;
        }
        return { ...merged, ...context.preserved, ...(this.eventOptions() as Options) } as O;
    }

    #run(effect: Effect, owner: MachineOwner<State, Context, Event>): void {
        try {
            this.#execute(effect, owner);
        } finally {
            // Mutations made synchronously by the controller while reconciling are
            // its own writes, not host changes. Discarding them prevents a feedback
            // loop where a write that the engine reports even when the value is
            // unchanged (Firefox replaces an <output>'s text node) triggers another
            // reconciliation.
            if (effect.type !== 'observe' && effect.type !== 'probe') this.#observer?.takeRecords();
        }
    }

    #execute(effect: Effect, owner: MachineOwner<State, Context, Event>): void {
        const context = owner.snapshot.context;
        switch (effect.type) {
            case 'observe': {
                this.#scope?.destroy();
                const scope = createScope(`element:${this.localName}`, this);
                this.#scope = scope;
                const observer = new MutationObserver(() => {
                    if (this.#flush || !scope.alive) return;
                    this.#flush = true;
                    queueMicrotask(() => {
                        this.#flush = false;
                        if (scope.alive) owner.send({ type: 'MUTATED' });
                    });
                });
                observer.observe(this, {
                    subtree: true,
                    childList: true,
                    characterData: true,
                    attributes: true,
                    attributeFilter: [
                        ...BASE_SUBTREE_ATTRIBUTES,
                        ...(this.constructor as typeof UiElement).observedSubtreeAttributes,
                    ],
                });
                scope.observe(observer);
                this.#observer = observer;
                scope.defer(() => {
                    if (this.#observer === observer) this.#observer = undefined;
                });
                return;
            }
            case 'probe':
                owner.send({ type: 'PROBED', complete: this.partsComplete(), structure: this.structure() });
                return;
            case 'reattach': {
                // Replacing a structural part keeps the uncontrolled semantic values, as reconnecting does.
                const handle = this.#handle;
                const preserved = handle ? (this.preserve(handle, this.#compose(context)) as Options) : {};
                this.#destroyHandle();
                const carried = { ...context.preserved, ...preserved };
                if (handle) owner.send({ type: 'PRESERVED', value: carried });
                this.#attach(owner, { ...context, preserved: carried });
                return;
            }
            case 'attach':
                this.#attach(owner, context);
                return;
            case 'refresh':
                this.#handle?.refresh();
                return;
            case 'update': {
                const handle = this.#handle;
                if (!handle) return;
                try {
                    handle.update(this.#compose(context));
                } catch (error: unknown) {
                    // Keep the last accepted snapshot in force, then surface the error to the
                    // caller: the .options setter or attribute change throws synchronously.
                    owner.send({ type: 'UPDATE_FAILED' });
                    throw error;
                }
                owner.send({ type: 'UPDATED' });
                return;
            }
            case 'release': {
                const handle = this.#handle;
                const preserved = handle ? this.preserve(handle, this.#compose(context)) : {};
                this.#destroyHandle();
                if (!this.isConnected) {
                    this.#scope?.destroy();
                    this.#scope = undefined;
                }
                if (handle) owner.send({ type: 'PRESERVED', value: { ...(preserved as Options) } });
                return;
            }
            case 'report': {
                const view = this.ownerDocument.defaultView;
                if (view) view.reportError(effect.error);
                else throw effect.error;
                return;
            }
            default:
                return;
        }
    }

    #attach(owner: MachineOwner<State, Context, Event>, context: Context): void {
        this.#attaching = true;
        this.#pendingRefresh = [];
        try {
            this.#handle = this.attachController(this.#compose(context));
        } catch (error: unknown) {
            this.#attaching = false;
            this.#pendingRefresh = [];
            owner.send({ type: 'FAILED', error });
            return;
        } finally {
            this.#attaching = false;
        }
        owner.send({ type: 'ATTACHED' });
        const pending = this.#pendingRefresh;
        this.#pendingRefresh = [];
        for (const argument of pending) this.refresh(argument);
    }

    #destroyHandle(): void {
        const handle = this.#handle;
        this.#handle = undefined;
        handle?.destroy();
    }
}

/**
 * Register `implementation` as `name`. Re-registering the same class is a
 * no-op; a different class for an existing tag throws.
 */
export function register(name: string, implementation: CustomElementConstructor): void {
    const previous = customElements.get(name);
    if (previous && previous !== implementation)
        throw new Error(`${name} already has an incompatible definition; load one installed version per document`);
    if (!previous) customElements.define(name, implementation);
}

/** Dispatch helper for element event options. Returns false when cancelled. */
export { emit } from '../internal/events';
