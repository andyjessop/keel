import { createAnnouncer } from '../../internal/announce';
import { type Controller, lifetime, optionalPart, part } from '../../internal/controller';
import {
    acceptsTypes,
    type ClipboardSpec,
    type DndAnnouncer,
    type DndMessages,
    type DragType,
    type DragTypes,
    type DropActivateDetail,
    type DropEnterDetail,
    type DropExitDetail,
    type DropItem,
    type DropMoveDetail,
    type DropOperation,
    type DropRequest,
    type DropTargetHandle,
    type DropTargetSpec,
    dndMessagesFor,
    dragTypesFromTransfer,
    registerClipboard,
    registerDropTarget,
    resolveOperation,
    validateAcceptedTypes,
} from '../../internal/dnd';
import { localeOf } from '../../internal/locale';
import { accept, accepted, createOwner, defineMachine, ignore, type MachineOwner, reject, type Step } from '../../internal/machine';
import { recordLateCallback } from '../../internal/resources';
import { type Activity, projectActivity, projectTokens, type Result } from '../../internal/state';

export type {
    DndMessages,
    DragTypes,
    DropActivateDetail,
    DropEnterDetail,
    DropExitDetail,
    DropItem,
    DropMoveDetail,
    DropOperation,
    DropRequest,
    DropTarget,
    DirectoryDropItem,
    FileDropItem,
    TextDropItem,
} from '../../internal/dnd';

export interface ReadContext {
    signal: AbortSignal;
    reason: DropRequest['reason'];
    dropOperation: Exclude<DropOperation, 'cancel'>;
}

export interface DropZoneOptions {
    disabled?: boolean;
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?: (types: DragTypes, allowedOperations: readonly DropOperation[]) => DropOperation;
    readItems?: (items: readonly DropItem[], context: ReadContext) => Promise<readonly DropItem[] | undefined | void>;
    dropActivateDelay?: number;
    messages?: Partial<DndMessages>;
    onDropEnter?: (detail: DropEnterDetail) => void;
    onDropMove?: (detail: DropMoveDetail) => void;
    onDropExit?: (detail: DropExitDetail) => void;
    onDropActivate?: (detail: DropActivateDetail) => void;
    onDrop?: (request: DropRequest) => boolean | void;
}

export interface DropZoneHandle extends Controller<DropZoneOptions> {
    /** Abandon the pending `readItems` operation. Returns whether one was pending. */
    cancel: () => boolean;
    /** The rejection of the latest failed read, or `undefined`. */
    readonly readError: unknown;
}

type State = 'idle' | 'reading' | 'destroyed';
interface Pending {
    request: DropRequest;
    reader: DropZoneOptions['readItems'];
}
interface Context {
    options: DropZoneOptions;
    hostDisabled: boolean;
    operation: number;
    pending: Pending | null;
    asynchronous: boolean;
    result: Result;
    readError: unknown;
}
type Event =
    | { type: 'UPDATE'; options: DropZoneOptions; hostDisabled: boolean }
    | { type: 'REFRESH'; hostDisabled: boolean }
    | { type: 'DROP'; request: DropRequest }
    | { type: 'PASTE'; request: DropRequest; eligible: boolean }
    | { type: 'READ_DONE'; operation: number; items: readonly DropItem[] }
    | { type: 'READ_FAILED'; operation: number; error: unknown }
    | { type: 'REFUSED'; operation: number }
    | { type: 'CANCEL'; reason: 'api' }
    | { type: 'ROOT_CLICK'; focusable: boolean }
    | { type: 'DESTROY' };
type Effect =
    | { type: 'forward' }
    | { type: 'startRead'; operation: number; pending: Pending }
    | { type: 'cancelRead' }
    | { type: 'deliver'; request: DropRequest; operation: number }
    | { type: 'focusControl' }
    | { type: 'release' };

export function validateOptions(options: DropZoneOptions): void {
    validateAcceptedTypes(options.acceptedDragTypes);
}

const disabledOf = (c: Context): boolean => Boolean(c.options.disabled) || c.hostDisabled;

function beginRead(s: { state: State; context: Context }, request: DropRequest): Step<State, Context, Effect> {
    const operation = s.context.operation + 1;
    const pending: Pending = { request, reader: s.context.options.readItems };
    const effects: Effect[] = s.state === 'reading' ? [{ type: 'cancelRead' }] : [];
    effects.push({ type: 'startRead', operation, pending });
    return accept('reading', { ...s.context, operation, pending, result: 'none' as Result, asynchronous: !!pending.reader }, ...effects);
}

const machine = defineMachine<State, Context, Event, Effect>({
    id: 'drop-zone',
    states: ['idle', 'reading', 'destroyed'],
    any: {
        UPDATE: (s, e) => {
            try {
                validateOptions(e.options);
            } catch {
                return reject(s, 'invalid options');
            }
            const context = { ...s.context, options: e.options, hostDisabled: e.hostDisabled };
            if (s.state === 'reading' && disabledOf(context)) {
                return accept('idle', { ...context, pending: null, asynchronous: false, result: 'cancelled' }, { type: 'cancelRead' }, { type: 'forward' });
            }
            return accept(s.state, context, { type: 'forward' });
        },
        REFRESH: (s, e) => {
            const context = { ...s.context, hostDisabled: e.hostDisabled };
            if (s.state === 'reading' && disabledOf(context))
                return accept('idle', { ...context, pending: null, asynchronous: false, result: 'cancelled' }, { type: 'cancelRead' }, { type: 'forward' });
            return accept(s.state, context, { type: 'forward' });
        },
        ROOT_CLICK: (s, e) => (!disabledOf(s.context) && !e.focusable ? accept(s.state, s.context, { type: 'focusControl' }) : ignore(s, 'not a click on inert content')),
        DESTROY: (s) => accept('destroyed', { ...s.context, pending: null }, { type: 'cancelRead' }, { type: 'release' }),
    },
    on: {
        idle: {
            DROP: (s, e) => (disabledOf(s.context) ? reject(s, 'disabled') : beginRead(s, e.request)),
            PASTE: (s, e) => (disabledOf(s.context) ? ignore(s, 'disabled') : e.eligible ? beginRead(s, e.request) : ignore(s, 'not eligible')),
            READ_DONE: (s) => ignore(s, 'no read pending'),
            READ_FAILED: (s) => ignore(s, 'no read pending'),
            REFUSED: (s, e) =>
                e.operation === s.context.operation ? accept('idle', { ...s.context, result: 'cancelled' }) : ignore(s, 'stale'),
            CANCEL: (s) => ignore(s, 'nothing pending'),
        },
        reading: {
            DROP: (s, e) => (disabledOf(s.context) ? reject(s, 'disabled') : beginRead(s, e.request)),
            PASTE: (s, e) => (disabledOf(s.context) ? ignore(s, 'disabled') : e.eligible ? beginRead(s, e.request) : ignore(s, 'not eligible')),
            READ_DONE: (s, e) => {
                const pending = s.context.pending;
                if (e.operation !== s.context.operation || !pending) return ignore(s, 'stale read');
                const request: DropRequest = { ...pending.request, value: e.items };
                return accept('idle', { ...s.context, pending: null, asynchronous: false, result: 'success', readError: undefined }, {
                    type: 'deliver',
                    request,
                    operation: e.operation,
                });
            },
            READ_FAILED: (s, e) =>
                e.operation === s.context.operation
                    ? accept('idle', { ...s.context, pending: null, asynchronous: false, result: 'error', readError: e.error })
                    : ignore(s, 'stale read'),
            REFUSED: (s) => ignore(s, 'stale'),
            CANCEL: (s) => accept('idle', { ...s.context, pending: null, asynchronous: false, result: 'cancelled' }, { type: 'cancelRead' }),
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            REFRESH: (s) => ignore(s, 'destroyed'),
            ROOT_CLICK: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex],[contenteditable]';

function clickedFocusable(target: EventTarget | null, root: HTMLElement): boolean {
    for (let node = target as Element | null; node; node = node.parentElement) {
        if (node.matches?.(FOCUSABLE)) return true;
        if (node === root) break;
    }
    return false;
}

export function attachDropZone(root: HTMLElement, initial: DropZoneOptions = {}): DropZoneHandle {
    const life = lifetime(root, 'drop-zone');
    let control: HTMLElement;
    let status: HTMLElement | null;
    try {
        control = part(root, 'drop-control');
        if (control.localName !== 'button') throw new Error('The drop-control part of a drop-zone must be a <button>');
        status = optionalPart(root, 'status');
        validateOptions(initial);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    const announcer: DndAnnouncer | undefined = status ? Object.assign(createAnnouncer(life, status), { region: status }) : undefined;
    const controlDisabledBefore = control.getAttribute('disabled');
    let wroteDisabled = false;
    let wroteName = false;
    let cancelOperation: () => void = () => undefined;
    let verdict = true;
    let targetHandle: DropTargetHandle | undefined;
    let clipboard: Controller<ClipboardSpec> | undefined;

    const current = (): DropZoneOptions => owner.snapshot.context.options;
    const hostDisabled = (): boolean => control.hasAttribute('disabled') && !wroteDisabled;
    const messages = (): DndMessages => dndMessagesFor(localeOf(root), current().messages);

    const centre = (): { x: number; y: number } => {
        const rect = root.getBoundingClientRect();
        return { x: rect.width / 2, y: rect.height / 2 };
    };

    const reconcileName = (): void => {
        const hasName = control.hasAttribute('aria-labelledby') || (control.textContent ?? '').trim() !== '' || (control.hasAttribute('aria-label') && !wroteName);
        if (!hasName && !wroteName) {
            life.attr(control, 'aria-label', messages().dropzoneLabel);
            wroteName = true;
        } else if (wroteName && (control.hasAttribute('aria-labelledby') || (control.textContent ?? '').trim() !== '')) {
            life.attr(control, 'aria-label', null);
            wroteName = false;
        }
    };

    const targetSpec = (c: Context): DropTargetSpec => ({
        element: root,
        focusTarget: control,
        disabled: disabledOf(c),
        acceptedDragTypes: c.options.acceptedDragTypes ?? 'all',
        getDropOperation: (types, allowed) => {
            const resolver = current().getDropOperation;
            return resolver ? resolver(types, allowed) : (allowed[0] ?? 'cancel');
        },
        dropActivateDelay: c.options.dropActivateDelay,
        announcer,
        messages: c.options.messages,
        onDropEnter: (detail) => current().onDropEnter?.(detail),
        onDropMove: (detail) => current().onDropMove?.(detail),
        onDropExit: (detail) => current().onDropExit?.(detail),
        onDropActivate: (detail) => current().onDropActivate?.(detail),
        onDrop: (request) => {
            verdict = true;
            const result = owner.send({ type: 'DROP', request });
            return result.kind !== 'rejected' && verdict;
        },
    });

    const clipboardSpec = (c: Context): ClipboardSpec => ({
        element: root,
        disabled: disabledOf(c),
        onPaste: (items: readonly DropItem[], event: ClipboardEvent): boolean => {
            const data = event.clipboardData;
            if (!data) return false;
            const types = dragTypesFromTransfer(data);
            const resolver = current().getDropOperation;
            const operation = acceptsTypes(types, current().acceptedDragTypes ?? 'all')
                ? resolveOperation(['copy'], resolver ? resolver(types, ['copy']) : 'copy')
                : 'cancel';
            const point = centre();
            const request: DropRequest = {
                value: items,
                reason: 'paste',
                dropOperation: 'copy',
                target: { type: 'root' },
                x: point.x,
                y: point.y,
                isInternal: false,
                keys: null,
                originalEvent: event,
            };
            return accepted(owner.send({ type: 'PASTE', request, eligible: operation !== 'cancel' }));
        },
    });

    const owner: MachineOwner<State, Context, Event> = createOwner(
        machine,
        { state: 'idle', context: { options: initial, hostDisabled: false, operation: 0, pending: null, asynchronous: false, result: 'none', readError: undefined } },
        {
            owner: 'drop-zone',
            commit(next) {
                if (next.state === 'destroyed') return;
                const c = next.context;
                projectTokens(life, root, [disabledOf(c) && 'disabled']);
                const activity: Activity = next.state === 'reading' && c.asynchronous ? 'loading' : 'idle';
                projectActivity(life, root, activity, c.result);
                if (c.options.disabled) {
                    life.attr(control, 'disabled', '');
                    wroteDisabled = true;
                } else if (wroteDisabled) {
                    life.attr(control, 'disabled', controlDisabledBefore);
                    wroteDisabled = false;
                }
                // A host-authored `disabled` is read only while the controller has not written its own.
                const fresh = hostDisabled();
                if (fresh !== c.hostDisabled) owner.send({ type: 'REFRESH', hostDisabled: fresh });
            },
            run(effect, self) {
                switch (effect.type) {
                    case 'forward': {
                        const c = self.snapshot.context;
                        reconcileName();
                        if (targetHandle) targetHandle.update(targetSpec(c));
                        else targetHandle = registerDropTarget(life, targetSpec(c));
                        if (clipboard) clipboard.update(clipboardSpec(c));
                        else clipboard = registerClipboard(life, clipboardSpec(c));
                        return;
                    }
                    case 'startRead': {
                        const { pending, operation } = effect;
                        const reader = pending.reader;
                        if (!reader) {
                            self.send({ type: 'READ_DONE', operation, items: pending.request.value });
                            return;
                        }
                        const op = life.operation();
                        cancelOperation = () => op.cancel();
                        const context: ReadContext = {
                            signal: op.signal,
                            reason: pending.request.reason,
                            dropOperation: pending.request.dropOperation,
                        };
                        let started: Promise<readonly DropItem[] | undefined | void>;
                        try {
                            started = reader(pending.request.value, context);
                        } catch (error: unknown) {
                            started = Promise.reject(error);
                        }
                        started.then(
                            (items) => {
                                const stale = !op.active;
                                op.settle();
                                if (stale) recordLateCallback();
                                self.send({ type: 'READ_DONE', operation, items: items ?? pending.request.value });
                            },
                            (error: unknown) => {
                                const stale = !op.active;
                                op.settle();
                                if (stale) recordLateCallback();
                                self.send({ type: 'READ_FAILED', operation, error });
                            },
                        );
                        return;
                    }
                    case 'cancelRead':
                        cancelOperation();
                        cancelOperation = () => undefined;
                        return;
                    case 'deliver': {
                        const { request } = effect;
                        const result = self.snapshot.context.options.onDrop?.(request);
                        if (result === false) {
                            verdict = false;
                            self.send({ type: 'REFUSED', operation: effect.operation });
                            return;
                        }
                        if (request.reason === 'drop' || request.reason === 'paste') {
                            const text = messages();
                            announcer?.announce(request.reason === 'paste' ? text.pasteComplete : text.dropComplete);
                        }
                        return;
                    }
                    case 'focusControl':
                        control.focus({ preventScroll: true });
                        return;
                    case 'release':
                        targetHandle?.destroy();
                        clipboard?.destroy();
                        self.stop();
                        life.destroy();
                        return;
                }
            },
        },
    );

    life.listen(root, 'click', (event) => {
        owner.send({ type: 'ROOT_CLICK', focusable: clickedFocusable(event.target, root) });
    });
    const initialise = (): void => {
        const result = owner.send({ type: 'UPDATE', options: initial, hostDisabled: hostDisabled() });
        if (result.kind === 'rejected') throw new TypeError('Invalid drop-zone options');
    };
    try {
        initialise();
    } catch (error: unknown) {
        owner.send({ type: 'DESTROY' });
        throw error;
    }

    return {
        update(options) {
            if (!owner.alive) return;
            validateOptions(options);
            owner.send({ type: 'UPDATE', options, hostDisabled: hostDisabled() });
        },
        refresh() {
            if (owner.alive) owner.send({ type: 'REFRESH', hostDisabled: hostDisabled() });
        },
        destroy() {
            if (owner.alive) owner.send({ type: 'DESTROY' });
        },
        cancel() {
            if (!owner.alive || owner.snapshot.state !== 'reading') return false;
            owner.send({ type: 'CANCEL', reason: 'api' });
            return true;
        },
        get readError() {
            return owner.snapshot.context.readError;
        },
    };
}
