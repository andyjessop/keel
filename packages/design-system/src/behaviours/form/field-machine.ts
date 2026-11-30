/**
 * The field owner's machine: pure transitions for one field's validation
 * display. It reads no DOM and calls no host code. The adapter in `field.ts`
 * observes native state in the `observe` effect and reports it back as
 * `OBSERVED`.
 *
 *   pristine --COMMIT with an invalid result--> reported
 *   reported --COMMIT with a valid result-----> pristine
 *   reported --RESET--------------------------> pristine
 *   any      --DESTROY--------------------------> detached (terminal)
 */
import { accept, defineMachine, ignore, type Snapshot, type Step } from '../../internal/machine';
import { type FormConfig, sameConfig } from './context';
import { asMessages, customResult, nativeResult, sameResult, VALID } from './native';
import type {
    FieldSource,
    ValidateResult,
    ValidationBehavior,
    ValidationResult,
    ValidityDetails,
    ViewReason,
} from './types';

export type FieldState = 'pristine' | 'reported' | 'detached';

export interface Settings {
    readonly validate: ((value: unknown) => ValidateResult) | undefined;
    readonly invalid: boolean | undefined;
    readonly behaviour: ValidationBehavior | undefined;
    readonly names: readonly string[] | undefined;
    readonly source: FieldSource<unknown>;
    readonly events: 'native' | 'manual';
}

export interface Observed {
    readonly value: unknown;
    readonly baseline: unknown;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    /** Native constraint flags with custom validity cleared (customError is false). */
    readonly details: ValidityDetails;
    readonly nativeMessage: string;
    readonly client: readonly string[];
    readonly names: readonly string[];
    readonly attr: ValidationBehavior | undefined;
}

export interface Cause {
    readonly kind: 'attach' | 'options' | 'refresh' | 'input' | 'commit' | 'invalid' | 'reset';
    /** Commit the validation result and clear the field's server errors. */
    readonly commit: boolean;
    /** Move focus to the control (first invalid element of a blocked submission). */
    readonly first: boolean;
}

export interface Ctx {
    readonly settings: Settings;
    readonly form: FormConfig;
    readonly observed: Observed | null;
    /** Increments for every event that changes what an observation must report. */
    readonly revision: number;
    readonly edited: boolean;
    readonly touched: boolean;
    readonly committed: ValidationResult;
    /** The strongest cause of an observation that was superseded before it arrived. */
    readonly pendingCause: Cause | null;
    readonly hostContent: boolean;
    /** 0 while the revision is not yet known; null when nothing waits for the host. */
    readonly pendingView: number | null;
    readonly acked: number;
    readonly lastShown: ValidationResult;
    /** The invalid flag last reported to the form. */
    readonly notified: boolean;
    /** The server snapshot current when the form's `reset` event fired; null before any reset. */
    readonly resetSnapshot: number | null;
}

export type FieldEvent =
    | { type: 'START' }
    | { type: 'OPTIONS'; settings: Settings }
    | { type: 'REFRESH'; hostContent: boolean }
    | { type: 'FORM_CONFIG'; config: FormConfig }
    | { type: 'EDITED' }
    | { type: 'COMMITTED' }
    | { type: 'INVALID'; first: boolean }
    | { type: 'BLURRED' }
    | { type: 'RESET_SEEN' }
    | { type: 'RESET' }
    | { type: 'OBSERVED'; revision: number; cause: Cause; observed: Observed }
    | { type: 'VIEW_ISSUED'; revision: number | null }
    | { type: 'ACK'; revision: number }
    | { type: 'DESTROY' };

export type FieldEffect =
    | { type: 'observe'; cause: Cause }
    | { type: 'syncValidity' }
    | { type: 'notifyForm'; invalid?: boolean; clear?: readonly string[] }
    | { type: 'requestView'; reason: ViewReason }
    | { type: 'focusControl' }
    | { type: 'release' };

type S = Snapshot<FieldState, Ctx>;
type St = Step<FieldState, Ctx, FieldEffect>;

const cause = (kind: Cause['kind'], commit = false, first = false): Cause => ({ kind, commit, first });

const REASONS: Record<Cause['kind'], ViewReason> = {
    attach: 'attach',
    options: 'options',
    refresh: 'refresh',
    input: 'edit',
    commit: 'commit',
    invalid: 'invalid',
    reset: 'reset',
};

export function stronger(a: Cause | null, b: Cause | null): Cause {
    if (!a) return b as Cause;
    if (!b) return a;
    if (a.commit) return a;
    if (b.commit) return b;
    if (a.first) return a;
    return b.first ? b : a;
}

/** Field override, then the wrapper attribute, then the form, then native. */
export function behaviourOf(c: Ctx): ValidationBehavior {
    return c.settings.behaviour ?? c.observed?.attr ?? c.form.behaviour;
}

export function namesOf(c: Ctx): readonly string[] {
    return c.settings.names ?? c.observed?.names ?? [];
}

function serverMessages(c: Ctx): string[] {
    const errors = c.form.errors;
    if (!errors) return [];
    const out: string[] = [];
    for (const name of namesOf(c)) {
        if (c.form.cleared.has(name) || !Object.hasOwn(errors, name)) continue;
        out.push(...asMessages(errors[name]));
    }
    return out;
}

/** The realtime result that drives native custom validity: controlled, then server, then client. */
export function customOf(c: Ctx): ValidationResult {
    if (c.settings.invalid !== undefined) return c.settings.invalid ? customResult([]) : VALID;
    const server = serverMessages(c);
    if (server.length) return customResult(server);
    const client = c.observed?.client ?? [];
    return client.length ? customResult(client) : VALID;
}

/** The result a user sees. Native: controlled, server, committed. Aria: controlled, server, client, committed. */
export function display(c: Ctx): ValidationResult {
    if (c.settings.invalid !== undefined) return c.settings.invalid ? customResult([]) : VALID;
    const server = serverMessages(c);
    if (server.length) return customResult(server);
    if (behaviourOf(c) === 'aria') {
        const client = c.observed?.client ?? [];
        if (client.length) return customResult(client);
    }
    return c.committed;
}

function commitResult(c: Ctx): ValidationResult {
    if (behaviourOf(c) !== 'native' || !c.observed) return VALID;
    const client = c.observed.client;
    if (client.length) return customResult(client);
    return nativeResult(c.observed.details, c.observed.nativeMessage);
}

function sameSettings(a: Settings, b: Settings): boolean {
    const names = a.names === b.names || (!!a.names && !!b.names && a.names.length === b.names.length && a.names.every((n, i) => n === b.names?.[i]));
    return (
        names &&
        a.validate === b.validate &&
        a.invalid === b.invalid &&
        a.behaviour === b.behaviour &&
        a.source === b.source &&
        a.events === b.events
    );
}

/** Finish a step: normalise, derive the state, and add the effects every display change needs. */
function settle(s: S, next: Ctx, reason: ViewReason, ...effects: FieldEffect[]): St {
    let c = next;
    // Committed results only exist in native mode (source parity: aria mode shows no committed result).
    if (behaviourOf(c) !== 'native' && c.committed.isInvalid) c = { ...c, committed: VALID };
    const now = display(c);
    const out: FieldEffect[] = [...effects, { type: 'syncValidity' }];
    if (now.isInvalid !== c.notified) {
        c = { ...c, notified: now.isInvalid };
        out.push({ type: 'notifyForm', invalid: now.isInvalid });
    }
    if (c.hostContent && !sameResult(now, c.lastShown)) {
        c = { ...c, lastShown: now, pendingView: now.isInvalid ? 0 : null };
        out.push({ type: 'requestView', reason });
    } else if (!now.isInvalid && c.pendingView !== null) {
        c = { ...c, pendingView: null };
    }
    return accept(c.committed.isInvalid ? 'reported' : 'pristine', c, ...out);
}

function union(a: ReadonlySet<string>, names: readonly string[]): ReadonlySet<string> {
    return new Set([...a, ...names]);
}

const detached = (s: S): St => ignore(s, 'detached');

export const fieldMachine = defineMachine<FieldState, Ctx, FieldEvent, FieldEffect>({
    id: 'field',
    states: ['pristine', 'reported', 'detached'],
    any: {
        START: (s) => accept(s.state, s.context, { type: 'observe', cause: cause('attach') }),
        OPTIONS: (s, e) => {
            if (sameSettings(s.context.settings, e.settings)) return ignore(s, 'identical settings');
            const next = { ...s.context, settings: e.settings, revision: s.context.revision + 1 };
            return settle(s, next, 'options', { type: 'observe', cause: cause('options') });
        },
        REFRESH: (s, e) => {
            const c = s.context;
            const next = {
                ...c,
                hostContent: e.hostContent,
                pendingView: e.hostContent ? c.pendingView : null,
                revision: c.revision + 1,
            };
            return settle(s, next, 'refresh', { type: 'observe', cause: cause('refresh') });
        },
        FORM_CONFIG: (s, e) => {
            if (sameConfig(s.context.form, e.config)) return ignore(s, 'identical form configuration');
            const reason: ViewReason = e.config.snapshotId !== s.context.form.snapshotId ? 'server-errors' : 'options';
            return settle(s, { ...s.context, form: e.config }, reason);
        },
        EDITED: (s) => {
            const c = s.context;
            return accept(
                s.state,
                { ...c, edited: true, revision: c.revision + 1 },
                { type: 'observe', cause: cause('input') },
            );
        },
        COMMITTED: (s) =>
            accept(
                s.state,
                { ...s.context, revision: s.context.revision + 1 },
                { type: 'observe', cause: cause('commit', true) },
            ),
        INVALID: (s, e) => {
            const c = s.context;
            if (behaviourOf(c) !== 'native') return ignore(s, 'aria mode never blocks submission');
            // Commit only when nothing is displayed, so a server error the user has not fixed stays.
            const commit = !display(c).isInvalid;
            return accept(
                s.state,
                { ...c, revision: c.revision + 1 },
                { type: 'observe', cause: cause('invalid', commit, e.first) },
            );
        },
        BLURRED: (s) =>
            s.context.edited && !s.context.touched
                ? accept(s.state, { ...s.context, touched: true })
                : ignore(s, 'no edit to complete'),
        RESET_SEEN: (s) => accept(s.state, { ...s.context, resetSnapshot: s.context.form.snapshotId }),
        RESET: (s) => {
            const c = s.context;
            // The reset clears the server errors that existed when it happened. A snapshot the host
            // supplied since (before this observation ran) is newer than the reset and stays.
            const names = c.resetSnapshot === null || c.resetSnapshot === c.form.snapshotId ? namesOf(c) : [];
            const next: Ctx = {
                ...c,
                committed: VALID,
                edited: false,
                touched: false,
                revision: c.revision + 1,
                pendingCause: null,
                resetSnapshot: null,
                form: { ...c.form, cleared: union(c.form.cleared, names) },
            };
            return settle(s, next, 'reset', { type: 'notifyForm', clear: names }, { type: 'observe', cause: cause('reset') });
        },
        OBSERVED: (s, e) => {
            const c = s.context;
            if (e.revision !== c.revision) {
                // Superseded. Keep the cause if it carries a commit or a focus request.
                if (!e.cause.commit && !e.cause.first) return ignore(s, 'stale observation');
                return accept(s.state, { ...c, pendingCause: stronger(c.pendingCause, e.cause) });
            }
            const why = stronger(e.cause, c.pendingCause);
            let next: Ctx = { ...c, observed: e.observed, pendingCause: null };
            const effects: FieldEffect[] = [];
            if (why.commit) {
                const names = namesOf(next);
                next = { ...next, committed: commitResult(next), form: { ...next.form, cleared: union(next.form.cleared, names) } };
                effects.push({ type: 'notifyForm', clear: names });
            }
            if (why.first) effects.push({ type: 'focusControl' });
            return settle(s, next, REASONS[why.kind], ...effects);
        },
        VIEW_ISSUED: (s, e) => {
            const c = s.context;
            if (c.pendingView === null || e.revision === null) return ignore(s, 'nothing waits for a revision');
            return accept(s.state, { ...c, pendingView: e.revision <= c.acked ? null : e.revision });
        },
        ACK: (s, e) => {
            const c = s.context;
            const acked = Math.max(c.acked, e.revision);
            const release = c.pendingView !== null && c.pendingView !== 0 && e.revision >= c.pendingView;
            if (acked === c.acked && !release) return ignore(s, 'nothing to acknowledge');
            return accept(s.state, { ...c, acked, pendingView: release ? null : c.pendingView });
        },
        DESTROY: (s) => accept('detached', s.context, { type: 'release' }),
    },
    on: {
        detached: {
            START: detached,
            OPTIONS: detached,
            REFRESH: detached,
            FORM_CONFIG: detached,
            RESET_SEEN: detached,
            EDITED: detached,
            COMMITTED: detached,
            INVALID: detached,
            BLURRED: detached,
            RESET: detached,
            OBSERVED: detached,
            VIEW_ISSUED: detached,
            ACK: detached,
            DESTROY: detached,
        },
    },
});

export function initialContext(settings: Settings, form: FormConfig, hostContent: boolean): Ctx {
    return {
        settings,
        form,
        observed: null,
        revision: 0,
        edited: false,
        touched: false,
        committed: VALID,
        pendingCause: null,
        hostContent,
        pendingView: null,
        acked: 0,
        lastShown: VALID,
        notified: false,
        resetSnapshot: null,
    };
}
