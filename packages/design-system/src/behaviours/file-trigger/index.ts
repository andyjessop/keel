/**
 * File trigger: a native `<button>` that opens a native `<input type="file">`,
 * which the host keeps in the same wrapper. The browser owns the chooser and
 * the FileList. This controller only connects the two: activation clears the
 * input and calls `input.click()` (source FileTrigger.tsx L71-77), and each
 * change delivers the input's FileList (source L88). It never uploads anything.
 *
 * Flat machine `file-trigger` (one owner per attachment):
 *   idle      --ACTIVATE-->  choosing   (clear the input, open the chooser) [rejected when disabled]
 *   choosing  --ACTIVATE-->  choosing   (open again; see the contract, decision FT-6)
 *   idle|choosing --CHANGE--> idle      (deliver the FileList once, reason chooser|input; nothing when empty or disabled)
 *   choosing  --CANCEL-->    idle       (no delivery: a cancelled chooser is not an error)
 *   idle      --CANCEL-->    idle       (ignored: no chooser is open)
 *   idle|choosing --NATIVE-->  same     (disabled changed: press gate and state token)
 *   any       --DESTROY-->   stopped    (release every listener, observer and press)
 *
 * The native disabled state of the trigger and input is authoritative. Every
 * observation (activation, change, native mutation) reads it from the DOM at
 * the moment it happens and passes it in the event, so the transition table
 * stays pure. This module has no top-level reference to `window`, `document`,
 * `HTMLElement` or `HTMLInputElement`, and imports no element.
 */
import { type Controller, lifetime, part } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, reject, type Snapshot, type Step } from '../../internal/machine';
import { claimNativeButton, defaultButtonType, isClaimed, isNativeButton, observeNativeDisabled } from '../../internal/native-button';
import { attachPress, type ActivationDetail, type PressHandle } from '../../internal/press';
import { projectTokens } from '../../internal/state';

/** Why the files arrived: `chooser` when this controller opened the chooser, `input` for any other change of the input. */
export type FileSelectReason = 'chooser' | 'input';

export interface FileTriggerOptions {
    /** MIME types or extensions the chooser offers, written as the input's `accept` (joined with commas). */
    acceptedFileTypes?: readonly string[];
    /** Allow more than one file. Default false. */
    allowsMultiple?: boolean;
    /** Choose directories (`webkitdirectory`) instead of files. Default false. */
    acceptDirectory?: boolean;
    /** Ask for camera capture (`capture`): `user` for the front camera, `environment` for the rear one. */
    defaultCamera?: 'user' | 'environment';
    /** Disable the trigger and the input. Default false. */
    disabled?: boolean;
    /** Called once per delivered selection with the input's FileList. Direct attachment only; the element dispatches `ui-files`. */
    onSelect?: (files: FileList, reason: FileSelectReason) => void;
}

export interface FileTriggerHandle extends Controller<FileTriggerOptions> {}

interface Normalised {
    readonly acceptedFileTypes: readonly string[] | undefined;
    readonly allowsMultiple: boolean;
    readonly acceptDirectory: boolean;
    readonly defaultCamera: 'user' | 'environment' | undefined;
    readonly disabled: boolean;
    readonly onSelect: FileTriggerOptions['onSelect'];
}

const CAMERAS = ['user', 'environment'] as const;

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`File trigger option ${name} must be a boolean`);
    return value === true;
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`File trigger option ${name} must be a function`);
    return value;
}

/** Validate a complete option snapshot and apply the defaults. Throws `TypeError` before anything is touched. */
function normalise(options: FileTriggerOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    const types = o['acceptedFileTypes'];
    if (types !== undefined && (!Array.isArray(types) || !types.every((type) => typeof type === 'string')))
        throw new TypeError('File trigger option acceptedFileTypes must be an array of strings');
    const camera = o['defaultCamera'];
    if (camera !== undefined && !CAMERAS.includes(camera as (typeof CAMERAS)[number]))
        throw new TypeError('File trigger option defaultCamera must be user or environment');
    return {
        acceptedFileTypes: types as readonly string[] | undefined,
        allowsMultiple: flag('allowsMultiple', o['allowsMultiple']),
        acceptDirectory: flag('acceptDirectory', o['acceptDirectory']),
        defaultCamera: camera as 'user' | 'environment' | undefined,
        disabled: flag('disabled', o['disabled']),
        onSelect: callback('onSelect', o['onSelect'] as FileTriggerOptions['onSelect']),
    };
}

type State = 'idle' | 'choosing' | 'stopped';
interface Context {
    readonly options: Normalised;
    /** Latest observation of the native disabled state of the trigger or the input. */
    readonly disabled: boolean;
    /**
     * True from an accepted activation until a selection is delivered. It labels the
     * delivery `chooser`. A `cancel` event does not clear it, because Firefox fires
     * `cancel` as the chooser opens (under Playwright) and before the files arrive.
     */
    readonly viaChooser: boolean;
}
type Event =
    | { type: 'UPDATE'; options: Normalised; disabled: boolean }
    | { type: 'NATIVE'; disabled: boolean }
    | { type: 'ACTIVATE'; disabled: boolean }
    | { type: 'CHANGE'; files: FileList | null; disabled: boolean }
    | { type: 'CANCEL' }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'syncPress' }
    | { type: 'open' }
    | { type: 'deliver'; files: FileList; reason: FileSelectReason }
    | { type: 'release' };

/** A change delivers only when there are files and the trigger is enabled. Either way the chooser is no longer open. */
function settle(s: Snapshot<State, Context>, e: Extract<Event, { type: 'CHANGE' }>, state: State): Step<State, Context, Effect> {
    const reason: FileSelectReason = s.context.viaChooser ? 'chooser' : 'input';
    const next = { ...s.context, disabled: e.disabled, viaChooser: false };
    if (!e.files || e.files.length === 0 || e.disabled) return accept(state, next);
    return accept(state, next, { type: 'deliver', files: e.files, reason });
}

const fileTriggerMachine = defineMachine<State, Context, Event, Effect>({
    id: 'file-trigger',
    states: ['idle', 'choosing', 'stopped'],
    any: {
        DESTROY: (s) => accept('stopped', s.context, { type: 'release' }),
    },
    on: {
        idle: {
            UPDATE: (s, e) => accept(s.state, { ...s.context, options: e.options, disabled: e.disabled }, { type: 'syncPress' }),
            NATIVE: (s, e) =>
                e.disabled === s.context.disabled
                    ? ignore(s, 'unchanged')
                    : accept(s.state, { ...s.context, disabled: e.disabled }, { type: 'syncPress' }),
            ACTIVATE: (s, e) =>
                e.disabled
                    ? reject(s, 'disabled')
                    : accept('choosing', { ...s.context, disabled: e.disabled, viaChooser: true }, { type: 'open' }),
            // Accepted from idle too: a change with no chooser open is a direct use of the input (reason input).
            CHANGE: (s, e) => settle(s, e, 'idle'),
            CANCEL: (s) => ignore(s, 'no chooser is open'),
        },
        choosing: {
            UPDATE: (s, e) => accept(s.state, { ...s.context, options: e.options, disabled: e.disabled }, { type: 'syncPress' }),
            NATIVE: (s, e) =>
                e.disabled === s.context.disabled
                    ? ignore(s, 'unchanged')
                    : accept(s.state, { ...s.context, disabled: e.disabled }, { type: 'syncPress' }),
            // Accepted again rather than rejected: an engine that never reports cancel would otherwise leave the trigger dead.
            ACTIVATE: (s, e) =>
                e.disabled
                    ? reject(s, 'disabled')
                    : accept(s.state, { ...s.context, disabled: e.disabled, viaChooser: true }, { type: 'open' }),
            CHANGE: (s, e) => settle(s, e, 'idle'),
            CANCEL: (s) => accept('idle', s.context),
        },
        stopped: {
            UPDATE: (s) => ignore(s, 'stopped'),
            NATIVE: (s) => ignore(s, 'stopped'),
            ACTIVATE: (s) => ignore(s, 'stopped'),
            CHANGE: (s) => ignore(s, 'stopped'),
            CANCEL: (s) => ignore(s, 'stopped'),
            DESTROY: (s) => ignore(s, 'stopped'),
        },
    },
});

/**
 * Copy a FileList into a new one. The input's own FileList is cleared when the input
 * is reset (Chromium and WebKit empty the old list; Firefox keeps it), so the host
 * receives a snapshot whose File references stay valid across later activations.
 */
function snapshotFiles(files: FileList): FileList {
    const transfer = new DataTransfer();
    for (const file of Array.from(files)) transfer.items.add(file);
    return transfer.files;
}

/**
 * Attach file-trigger behaviour. `root` owns one `[data-ui-part="trigger"]` native
 * `<button>` and one `[data-ui-part="input"]` `<input type="file">`. The host hides
 * the input (the `hidden` attribute or its own CSS); the controller writes no
 * visual styles.
 */
export function attachFileTrigger(root: HTMLElement, initial: FileTriggerOptions = {}): FileTriggerHandle {
    const first = normalise(initial);
    const life = lifetime(root, 'file-trigger');
    let trigger: HTMLButtonElement;
    let input: HTMLInputElement;
    try {
        const found = part(root, 'trigger');
        if (!isNativeButton(found)) throw new TypeError('The trigger part must be a native <button> element');
        const picker = part(root, 'input');
        if (picker.localName !== 'input' || (picker as HTMLInputElement).type !== 'file')
            throw new TypeError('The input part must be an <input type="file"> element');
        if (isClaimed(found)) throw new Error('File trigger is already attached');
        trigger = found;
        input = picker as HTMLInputElement;
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    claimNativeButton(life, trigger);
    // A trigger without a type defaults to button, like the source's Button. An explicit type is never written.
    defaultButtonType(life, trigger);

    /** The native disabled state: either element, or an ancestor fieldset, is disabled. */
    const isDisabled = (): boolean => trigger.matches(':disabled') || input.matches(':disabled');

    /** Write the owned attributes for a complete snapshot. Runs before the machine sees the change, so the DOM is current when it reads it. */
    function reconcile(o: Normalised): void {
        // Source FileTrigger.tsx L87-92: accept is the array joined with commas; the others are present only when set.
        life.attr(input, 'accept', o.acceptedFileTypes ? o.acceptedFileTypes.join(',') : null);
        life.attr(input, 'multiple', o.allowsMultiple ? '' : null);
        life.attr(input, 'capture', o.defaultCamera ?? null);
        life.attr(input, 'webkitdirectory', o.acceptDirectory ? '' : null);
        // Brief requirement: disabled reconciles on both parts. A disabled option that is later cleared is restored only if still ours.
        if (o.disabled) {
            life.attr(trigger, 'disabled', '');
            life.attr(input, 'disabled', '');
        } else {
            life.restoreAttrs(trigger, ['disabled']);
            life.restoreAttrs(input, ['disabled']);
        }
    }

    reconcile(first);

    let open = true;
    let press: PressHandle | undefined;

    const owner = createOwner(
        fileTriggerMachine,
        { state: 'idle', context: { options: first, disabled: isDisabled(), viaChooser: false } },
        {
            owner: 'file-trigger',
            commit(next) {
                if (next.state === 'stopped') return;
                projectTokens(life, root, [next.context.disabled && 'disabled']);
            },
            run(effect, self) {
                const { options, disabled } = self.snapshot.context;
                switch (effect.type) {
                    case 'syncPress':
                        // The press service replaces its whole option set, so onActivate must be passed on every update.
                        press?.update({ disabled, onActivate });
                        return;
                    case 'open':
                        // Source L73-76: clear a previous selection so choosing the same file again still fires a change.
                        if (input.value) input.value = '';
                        input.click();
                        return;
                    case 'deliver':
                        options.onSelect?.(snapshotFiles(effect.files), effect.reason);
                        return;
                    case 'release':
                        open = false;
                        press?.destroy();
                        life.destroy();
                        self.stop();
                        return;
                    default:
                        return;
                }
            },
        },
    );
    projectTokens(life, root, [owner.snapshot.context.disabled && 'disabled']);

    function onActivate(_detail: ActivationDetail): void {
        if (open && owner.alive) owner.send({ type: 'ACTIVATE', disabled: isDisabled() });
    }
    function notify(): void {
        if (open && owner.alive) owner.send({ type: 'NATIVE', disabled: isDisabled() });
    }

    // Source L85: the input's own click does not bubble to ancestors that might treat it as a press of their own.
    life.listen(input, 'click', (event) => event.stopPropagation());
    life.listen(input, 'change', () => {
        if (open && owner.alive) owner.send({ type: 'CHANGE', files: input.files, disabled: isDisabled() });
    });
    // Engines that report a dismissed chooser fire `cancel` on the input. Engines that do not never leave `choosing` for good.
    life.listen(input, 'cancel', () => {
        if (open && owner.alive) owner.send({ type: 'CANCEL' });
    });
    observeNativeDisabled(life, trigger, notify);
    {
        const observer = new MutationObserver(notify);
        observer.observe(input, { attributes: true, attributeFilter: ['disabled'] });
        life.observe(observer);
    }
    press = attachPress(trigger, life, { disabled: owner.snapshot.context.disabled, onActivate });

    return {
        update(options) {
            if (!owner.alive) return;
            const next = normalise(options);
            reconcile(next);
            owner.send({ type: 'UPDATE', options: next, disabled: isDisabled() });
        },
        refresh() {
            notify();
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
    };
}
