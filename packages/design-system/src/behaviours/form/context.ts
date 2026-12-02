/**
 * The per-form context. It carries the form's validation behaviour and server
 * error snapshot to its fields, and the fields' messages back to the form.
 *
 * One entry per `<form>` element in a WeakMap (not a module singleton). An
 * entry exists only while it has a publisher or a member, is counted as one
 * `services` resource, and is removed when the last participant leaves. The
 * order in which a form and its fields attach does not matter.
 */
import { acquire } from '../../internal/resources';
import type { Scope } from '../../internal/scope';
import type { FormViewDescriptor, ValidationBehavior, ValidationErrors, ViewReason } from './types';

export interface FormConfig {
    readonly behaviour: ValidationBehavior;
    /** The current server snapshot. Its object identity is the identity of the snapshot. */
    readonly errors: ValidationErrors | undefined;
    readonly snapshotId: number;
    /** Names whose server errors the user has cleared during this snapshot. */
    readonly cleared: ReadonlySet<string>;
}

export interface MemberListeners {
    config: (config: FormConfig) => void;
    ack: (revision: number) => void;
}

export interface FormMember {
    config: () => FormConfig;
    clear: (names: readonly string[]) => void;
    invalid: (flag: boolean) => void;
    /** `issued` receives the view revision, or null when no form is publishing. */
    requestView: (view: FormViewDescriptor, reason: ViewReason, issued: (revision: number | null) => void) => void;
}

export interface PublisherHandlers {
    invalid: (invalid: boolean) => void;
    view: (view: FormViewDescriptor, reason: ViewReason, issued: (revision: number | null) => void) => void;
}

export interface FormPublisher {
    set: (behaviour: ValidationBehavior, errors: ValidationErrors | null | undefined) => void;
    ack: (revision: number) => void;
    /** The snapshot a reset event found. */
    snapshotId: () => number;
    /** Clear every name of the snapshot `expected`; a newer snapshot supplied since is left alone. */
    clearAll: (expected: number) => void;
    remaining: () => ValidationErrors;
}

interface MemberRecord {
    readonly listeners: MemberListeners;
    invalid: boolean;
}

interface Entry {
    config: FormConfig;
    nextId: number;
    readonly members: Map<MemberListeners, MemberRecord>;
    publisher: PublisherHandlers | null;
    aggregate: boolean;
    release: () => void;
}

const EMPTY: ReadonlySet<string> = new Set();
const entries = new WeakMap<HTMLFormElement, Entry>();

function entryOf(form: HTMLFormElement): Entry {
    let entry = entries.get(form);
    if (!entry) {
        entry = {
            config: { behaviour: 'native', errors: undefined, snapshotId: 0, cleared: EMPTY },
            nextId: 0,
            members: new Map(),
            publisher: null,
            aggregate: false,
            release: acquire('services', 'form-context'),
        };
        entries.set(form, entry);
    }
    return entry;
}

function dropIfUnused(form: HTMLFormElement, entry: Entry): void {
    if (entry.publisher || entry.members.size || entries.get(form) !== entry) return;
    entries.delete(form);
    entry.release();
}

function notify(entry: Entry): void {
    for (const record of [...entry.members.values()]) record.listeners.config(entry.config);
}

function recomputeAggregate(entry: Entry): void {
    const any = [...entry.members.values()].some((record) => record.invalid);
    if (any === entry.aggregate) return;
    entry.aggregate = any;
    entry.publisher?.invalid(any);
}

function sameNames(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
    if (a.size !== b.size) return false;
    for (const name of a) if (!b.has(name)) return false;
    return true;
}

/** True when two configs describe the same behaviour, snapshot and cleared names. */
export function sameConfig(a: FormConfig, b: FormConfig): boolean {
    return (
        a === b ||
        (a.behaviour === b.behaviour && a.errors === b.errors && a.snapshotId === b.snapshotId && sameNames(a.cleared, b.cleared))
    );
}

function addCleared(entry: Entry, names: readonly string[]): void {
    if (names.every((name) => entry.config.cleared.has(name))) return;
    entry.config = { ...entry.config, cleared: new Set([...entry.config.cleared, ...names]) };
    notify(entry);
}

/** Join the context of `form`. Membership ends with `scope`. */
export function joinForm(scope: Scope, form: HTMLFormElement, listeners: MemberListeners): FormMember {
    const entry = entryOf(form);
    entry.members.set(listeners, { listeners, invalid: false });
    scope.subscribe(() => {
        entry.members.delete(listeners);
        recomputeAggregate(entry);
        dropIfUnused(form, entry);
    });
    return {
        config: () => entry.config,
        clear: (names) => {
            if (names.length && entry.members.has(listeners)) addCleared(entry, names);
        },
        invalid: (flag) => {
            const record = entry.members.get(listeners);
            if (!record || record.invalid === flag) return;
            record.invalid = flag;
            recomputeAggregate(entry);
        },
        requestView: (view, reason, issued) => {
            if (!entry.publisher) issued(null);
            else entry.publisher.view(view, reason, issued);
        },
    };
}

/** Publish the configuration of `form`. Only one publisher per form; publication ends with `scope`. */
export function publishForm(scope: Scope, form: HTMLFormElement, handlers: PublisherHandlers): FormPublisher {
    const entry = entryOf(form);
    if (entry.publisher) {
        dropIfUnused(form, entry);
        throw new Error('This form already has a form attachment');
    }
    entry.publisher = handlers;
    scope.subscribe(() => {
        if (entry.publisher !== handlers) return;
        entry.publisher = null;
        entry.aggregate = false;
        entry.config = {
            behaviour: 'native',
            errors: undefined,
            snapshotId: ++entry.nextId,
            cleared: EMPTY,
        };
        notify(entry);
        dropIfUnused(form, entry);
    });
    const active = (): boolean => entry.publisher === handlers;
    if (entry.aggregate) handlers.invalid(true);
    return {
        set(behaviour, errors) {
            if (!active()) return;
            const next = errors ?? undefined;
            const sameSnapshot = next === entry.config.errors;
            if (sameSnapshot && behaviour === entry.config.behaviour) return;
            entry.config = {
                behaviour,
                errors: next,
                snapshotId: sameSnapshot ? entry.config.snapshotId : ++entry.nextId,
                cleared: sameSnapshot ? entry.config.cleared : EMPTY,
            };
            notify(entry);
        },
        ack(revision) {
            if (!active()) return;
            for (const record of [...entry.members.values()]) record.listeners.ack(revision);
        },
        snapshotId: () => entry.config.snapshotId,
        clearAll(expected) {
            if (!active() || entry.config.snapshotId !== expected) return;
            addCleared(entry, Object.keys(entry.config.errors ?? {}));
        },
        remaining() {
            const result: Record<string, string | readonly string[]> = {};
            for (const [name, value] of Object.entries(entry.config.errors ?? {})) {
                if (!entry.config.cleared.has(name)) result[name] = value;
            }
            return result;
        },
    };
}
