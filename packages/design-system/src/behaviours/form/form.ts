/**
 * Form attachment. The form owner is a flat machine over the native `<form>`:
 * it publishes the form's validation behaviour and server-error snapshot to
 * the per-form context, binds a field (see `field.ts`) to every valid
 * `[data-ui-part="field"]` wrapper, aggregates the form-level `invalid` token,
 * and issues view revisions for host-rendered error content.
 *
 * The native form stays the submission, reset and constraint-validation
 * boundary. Nothing here submits, cancels or retries anything.
 */
import { isInstanceRoot, lifetime, owned, part } from '../../internal/controller';
import { observeFormReset } from '../../internal/field';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { projectTokens } from '../../internal/state';
import { publishForm } from './context';
import { attachField, discoverParts, type FieldParts, hasHostContent } from './field';
import { assertFormOptions, isTextControl, reportHostError } from './native';
import type {
    FieldHandle,
    FieldOptions,
    FormHandle,
    FormOptions,
    FormViewDescriptor,
    ValidationBehavior,
    ViewReason,
} from './types';

interface Group extends FieldParts {
    readonly wrapper: HTMLElement;
    readonly host: boolean;
}

type FormState = 'active' | 'destroyed';

interface FormCtx {
    readonly options: FormOptions;
    readonly behaviour: ValidationBehavior;
    readonly groups: readonly Group[];
    readonly invalid: boolean;
    /** The last issued view revision. */
    readonly revision: number;
    /** The highest acknowledged view revision. */
    readonly acked: number;
}

type FormEvent =
    | { type: 'START'; options: FormOptions }
    | { type: 'OPTIONS'; options: FormOptions }
    | { type: 'REFRESH'; ack: number | undefined }
    | { type: 'DISCOVERED'; groups: readonly Group[]; refresh: boolean }
    | { type: 'FIELD_INVALID'; invalid: boolean }
    | { type: 'VIEW_REQUESTED'; view: FormViewDescriptor; reason: ViewReason; issued: (revision: number | null) => void }
    | { type: 'RESET_OBSERVED'; snapshotId: number }
    | { type: 'DESTROY' };

type FormEffect =
    | { type: 'publish' }
    | { type: 'discover'; refresh: boolean }
    | { type: 'reconcile'; refresh: boolean }
    | { type: 'emitView'; view: FormViewDescriptor; reason: ViewReason; issued: (revision: number | null) => void }
    | { type: 'ackFields'; revision: number }
    | { type: 'clearAll'; snapshotId: number }
    | { type: 'release' };

function sameGroups(a: readonly Group[], b: readonly Group[]): boolean {
    return (
        a.length === b.length &&
        a.every((group, index) => {
            const other = b[index];
            return (
                !!other &&
                group.wrapper === other.wrapper &&
                group.control === other.control &&
                group.label === other.label &&
                group.description === other.description &&
                group.error === other.error &&
                group.host === other.host
            );
        })
    );
}

const behaviourOf = (options: FormOptions): ValidationBehavior => options.validationBehavior ?? 'native';

const formMachine = defineMachine<FormState, FormCtx, FormEvent, FormEffect>({
    id: 'form',
    states: ['active', 'destroyed'],
    on: {
        active: {
            START: (s, e) =>
                accept(
                    'active',
                    { ...s.context, options: e.options, behaviour: behaviourOf(e.options) },
                    { type: 'publish' },
                    { type: 'discover', refresh: false },
                ),
            OPTIONS: (s, e) => {
                if (e.options === s.context.options) return ignore(s, 'identical options');
                return accept(
                    'active',
                    { ...s.context, options: e.options, behaviour: behaviourOf(e.options) },
                    { type: 'publish' },
                    { type: 'reconcile', refresh: false },
                );
            },
            REFRESH: (s, e) => {
                const c = s.context;
                if (e.ack === undefined) return accept('active', c, { type: 'discover', refresh: true });
                if (e.ack <= c.acked) return ignore(s, 'obsolete acknowledgement');
                if (e.ack > c.revision) return ignore(s, 'unknown revision');
                return accept(
                    'active',
                    { ...c, acked: e.ack },
                    { type: 'ackFields', revision: e.ack },
                    { type: 'discover', refresh: true },
                );
            },
            DISCOVERED: (s, e) => {
                if (!e.refresh && sameGroups(s.context.groups, e.groups)) return ignore(s, 'no structural change');
                return accept('active', { ...s.context, groups: e.groups }, { type: 'reconcile', refresh: e.refresh });
            },
            FIELD_INVALID: (s, e) =>
                e.invalid === s.context.invalid ? ignore(s, 'unchanged') : accept('active', { ...s.context, invalid: e.invalid }),
            VIEW_REQUESTED: (s, e) =>
                accept(
                    'active',
                    { ...s.context, revision: s.context.revision + 1 },
                    { type: 'emitView', view: e.view, reason: e.reason, issued: e.issued },
                ),
            RESET_OBSERVED: (s, e) => accept('active', s.context, { type: 'clearAll', snapshotId: e.snapshotId }),
            DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
        },
        destroyed: {
            START: (s) => ignore(s, 'destroyed'),
            OPTIONS: (s) => ignore(s, 'destroyed'),
            REFRESH: (s) => ignore(s, 'destroyed'),
            DISCOVERED: (s) => ignore(s, 'destroyed'),
            FIELD_INVALID: (s) => ignore(s, 'destroyed'),
            VIEW_REQUESTED: (s) => ignore(s, 'destroyed'),
            RESET_OBSERVED: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

function fieldOptions(options: FormOptions, name: string): FieldOptions {
    const fields = options.fields;
    const settings = name && fields && Object.hasOwn(fields, name) ? fields[name] : undefined;
    return {
        validate: settings?.validate,
        invalid: settings?.invalid,
        validationBehavior: settings?.validationBehavior,
    };
}

/**
 * Attach form behaviour. `root` is the native `<form>` or a wrapper element
 * that owns exactly one `[data-ui-part="form"]` form.
 */
export function attachForm(root: HTMLElement, initial: FormOptions = {}): FormHandle {
    assertFormOptions(initial);
    const life = lifetime(root, 'form');
    let form: HTMLFormElement;
    let publisher: ReturnType<typeof publishForm>;
    let owner!: MachineOwner<FormState, FormCtx, FormEvent>;
    try {
        const found = root instanceof HTMLFormElement ? root : part(root, 'form');
        if (!(found instanceof HTMLFormElement)) throw new Error(`The form part must be a <form>, not <${found.localName}>`);
        form = found;
        publisher = publishForm(life, form, {
            invalid: (invalid) => {
                if (owner?.alive) owner.send({ type: 'FIELD_INVALID', invalid });
            },
            view: (view, reason, issued) => {
                if (owner?.alive) owner.send({ type: 'VIEW_REQUESTED', view, reason, issued });
                else issued(null);
            },
        });
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }

    const bindings = new Map<HTMLElement, { handle: FieldHandle; group: Group }>();
    const reported = new WeakMap<HTMLElement, string>();
    const reportOnce = (wrapper: HTMLElement, error: unknown): void => {
        const text = error instanceof Error ? error.message : String(error);
        if (reported.get(wrapper) === text) return;
        reported.set(wrapper, text);
        reportHostError(wrapper, error);
    };

    const discover = (): readonly Group[] => {
        const groups: Group[] = [];
        for (const wrapper of owned(root, '[data-ui-part="field"]')) {
            // A wrapper that is itself an instance root is a nested component that binds its own field.
            if (wrapper.localName.startsWith('ui-')) continue;
            if (isInstanceRoot(wrapper) && wrapper.getAttribute('data-ui-root') !== 'form-field') continue;
            let parts: FieldParts;
            try {
                parts = discoverParts(wrapper);
                if (!isTextControl(parts.control))
                    throw new Error(
                        `The input part of a form field must be a text input or textarea, not <${parts.control.localName}> of type "${'type' in parts.control ? parts.control.type : ''}"`,
                    );
            } catch (error: unknown) {
                reportOnce(wrapper, error);
                continue;
            }
            reported.delete(wrapper);
            if (parts.control.form !== form) continue;
            groups.push({ ...parts, wrapper, host: hasHostContent(parts.error) });
        }
        return groups;
    };

    const reconcile = (refresh: boolean): void => {
        const ctx = owner.snapshot.context;
        const wanted = new Map(ctx.groups.map((group) => [group.wrapper, group]));
        for (const [wrapper, binding] of [...bindings]) {
            const group = wanted.get(wrapper);
            if (!group || group.control !== binding.group.control) {
                binding.handle.destroy();
                bindings.delete(wrapper);
            }
        }
        for (const group of ctx.groups) {
            const settings = fieldOptions(ctx.options, group.control.name);
            const existing = bindings.get(group.wrapper);
            try {
                if (existing) {
                    const changed = !sameGroups([existing.group], [group]);
                    existing.group = group;
                    existing.handle.update(settings);
                    if (refresh || changed) existing.handle.refresh();
                } else {
                    bindings.set(group.wrapper, { handle: attachField(group.wrapper, settings), group });
                }
            } catch (error: unknown) {
                reportOnce(group.wrapper, error);
            }
        }
    };

    // The form's own `novalidate` is written only while the behaviour is `aria`.
    let wroteNoValidate = false;
    let noValidateBefore: string | null = null;
    owner = createOwner(
        formMachine,
        { state: 'active', context: { options: {}, behaviour: 'native', groups: [], invalid: false, revision: 0, acked: 0 } },
        {
            owner: 'form',
            commit(next) {
                if (next.state === 'destroyed') return;
                const c = next.context;
                if (c.behaviour === 'aria') {
                    if (!wroteNoValidate) {
                        wroteNoValidate = true;
                        noValidateBefore = form.getAttribute('novalidate');
                    }
                    life.attr(form, 'novalidate', '');
                } else if (wroteNoValidate) {
                    if (form.getAttribute('novalidate') === '') life.attr(form, 'novalidate', noValidateBefore);
                    wroteNoValidate = false;
                }
                projectTokens(life, form, [c.invalid && 'invalid']);
            },
            run(effect, self) {
                switch (effect.type) {
                    case 'publish':
                        publisher.set(self.snapshot.context.behaviour, self.snapshot.context.options.validationErrors);
                        return;
                    case 'discover':
                        self.send({ type: 'DISCOVERED', groups: discover(), refresh: effect.refresh });
                        return;
                    case 'reconcile':
                        reconcile(effect.refresh);
                        return;
                    case 'emitView': {
                        const revision = self.snapshot.context.revision;
                        effect.issued(revision);
                        self.snapshot.context.options.onViewChange?.({ view: effect.view, revision, reason: effect.reason });
                        return;
                    }
                    case 'ackFields':
                        publisher.ack(effect.revision);
                        return;
                    case 'clearAll':
                        publisher.clearAll(effect.snapshotId);
                        return;
                    case 'release':
                        for (const binding of [...bindings.values()]) binding.handle.destroy();
                        bindings.clear();
                        life.destroy();
                        self.stop();
                        return;
                    default:
                        return;
                }
            },
        },
    );
    life.defer(() => owner.stop());
    // A reset clears the server snapshot that existed when it fired, not one supplied before its observation.
    let resetSnapshot = publisher.snapshotId();
    life.listen(form, 'reset', () => {
        resetSnapshot = publisher.snapshotId();
    });
    observeFormReset(life, form, () => {
        if (owner.alive) owner.send({ type: 'RESET_OBSERVED', snapshotId: resetSnapshot });
    });
    owner.send({ type: 'START', options: initial });

    return {
        update(options) {
            assertFormOptions(options);
            if (owner.alive) owner.send({ type: 'OPTIONS', options });
        },
        refresh(argument) {
            if (!owner.alive) return;
            const revision = argument?.viewRevision;
            owner.send({ type: 'REFRESH', ack: typeof revision === 'number' ? revision : undefined });
        },
        validation(name) {
            for (const binding of bindings.values()) {
                if (binding.handle.names.includes(name)) return binding.handle.validation();
            }
            return null;
        },
        remainingServerErrors() {
            return publisher.remaining();
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
