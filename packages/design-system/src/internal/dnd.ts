/**
 * Accessible drag and drop (K22) and the transfer and clipboard half of K23.
 *
 * One module serves DropZone and every collection that has draggable items,
 * item/before/after/root drop targets and reordering. It is framework
 * independent and importable without a DOM: nothing here touches `window`,
 * `document`, `navigator` or any DOM class until a function is called.
 *
 * Layout of this file:
 *   1. Vocabulary and constants
 *   2. Messages (English and every locale of the pinned source, see dnd-strings.ts)
 *   3. Transfer model: reading and writing a `DataTransfer`
 *   4. Operations and eligibility (pure)
 *   5. Registration interfaces
 *   6. Hiding content outside a keyboard session (aria-hidden, reference counted)
 *   7. The session service and its flat machine (one per Document)
 *   8. The drag source binder
 *   9. The drop target binder and its flat machine (one per registration)
 *  10. The clipboard binder and its flat machine
 *  11. Drop routing for collections
 *
 * The module emits no DOM events. It calls the callbacks in each spec, and the
 * owning family dispatches its `ui-*` events from them. It never changes a
 * source collection: an outcome is reported, and the host does the work.
 */
import type { Announcer } from './announce';
import type { Controller, LifetimeControls } from './controller';
import { lifetime, unmodified } from './controller';
import { type DndStringKey, DND_STRINGS, type DndStringTable } from './dnd-strings';
import { localeOf } from './locale';
import { accept, createOwner, defineMachine, ignore, type MachineOwner, reject, type Step } from './machine';
import { directionOf, moveForKey } from './navigation';
import { hideOutside } from './overlay';
import { acquire } from './resources';
import type { Scope } from './scope';
import { createScope } from './scope';
import { projectExtension } from './state';

// ---------------------------------------------------------------------------
// 1. Vocabulary and constants
// ---------------------------------------------------------------------------

export type DropOperation = 'copy' | 'link' | 'move' | 'cancel';
export type DragType = string | symbol;
export interface DragItem {
    [type: string]: string;
}
export interface DragTypes {
    has(type: DragType | readonly DragType[]): boolean;
}

export type DropPosition = 'on' | 'before' | 'after';
export interface RootDropTarget {
    type: 'root';
}
export interface ItemDropTarget {
    type: 'item';
    key: string;
    dropPosition: DropPosition;
}
export type DropTarget = RootDropTarget | ItemDropTarget;

export interface TextDropItem {
    kind: 'text';
    types: ReadonlySet<string>;
    getText(type: string): Promise<string>;
}
export interface FileDropItem {
    kind: 'file';
    type: string;
    name: string;
    getFile(): Promise<File>;
    getText(): Promise<string>;
}
export interface DirectoryDropItem {
    kind: 'directory';
    name: string;
    getEntries(): AsyncIterable<FileDropItem | DirectoryDropItem>;
}
export type DropItem = TextDropItem | FileDropItem | DirectoryDropItem;

/** How a drag or drop is performed. */
export type DragModality = 'pointer' | 'keyboard' | 'virtual';
export type DropModality = 'pointer' | 'keyboard' | 'virtual' | 'clipboard';
export type DropReason = 'drop' | 'keyboard' | 'virtual' | 'paste';
export type DropExitReason = 'leave' | 'drop' | 'cancel' | 'ineligible' | 'disabled' | 'target-changed';

export const DIRECTORY_DRAG_TYPE: symbol = Symbol.for('keel.ui.dnd.directory');
export const CUSTOM_DRAG_TYPE = 'application/vnd.keel.items+json';
export const GENERIC_DRAG_TYPE = 'application/octet-stream';
const NATIVE_DRAG_TYPES: ReadonlySet<string> = new Set(['text/plain', 'text/uri-list', 'text/html']);
const DEFAULT_ACTIVATE_DELAY = 800;

/** Client coordinates minus the target's border-box origin. */
export interface DropPoint {
    x: number;
    y: number;
}
export interface DropEnterDetail extends DropPoint {
    target: DropTarget;
    dropOperation: Exclude<DropOperation, 'cancel'>;
    modality: DropModality;
    originalEvent?: Event;
}
export type DropMoveDetail = DropEnterDetail;
export interface DropExitDetail extends DropPoint {
    target: DropTarget;
    modality: DropModality;
    reason: DropExitReason;
    originalEvent?: Event;
}
export interface DropActivateDetail extends DropPoint {
    target: DropTarget;
    modality: DropModality;
    originalEvent?: Event;
}
export interface DropRequest extends DropPoint {
    value: readonly DropItem[];
    reason: DropReason;
    dropOperation: Exclude<DropOperation, 'cancel'>;
    target: DropTarget;
    isInternal: boolean;
    keys: ReadonlySet<string> | null;
    originalEvent?: Event;
}
export interface DragStartDetail {
    x: number;
    y: number;
    modality: DragModality;
    keys: ReadonlySet<string> | null;
    originalEvent?: Event;
}
export interface DragMoveDetail {
    x: number;
    y: number;
    modality: 'pointer';
    keys: ReadonlySet<string> | null;
    originalEvent?: Event;
}
export interface DragEndDetail {
    x: number;
    y: number;
    dropOperation: DropOperation;
    isInternal: boolean;
    keys: ReadonlySet<string> | null;
    modality: DragModality;
    reason: 'drop' | 'cancel' | 'refused' | 'source-removed';
    originalEvent?: Event;
}

export function sameDropTarget(a: DropTarget | null, b: DropTarget | null): boolean {
    if (a === b) return true;
    if (!a || !b || a.type !== b.type) return false;
    if (a.type === 'root') return true;
    const other = b as ItemDropTarget;
    return a.key === other.key && a.dropPosition === other.dropPosition;
}

// ---------------------------------------------------------------------------
// 2. Messages
// ---------------------------------------------------------------------------

export type DndMessages = Readonly<Record<DndStringKey | 'pasteComplete', string>>;

const ENGLISH = DND_STRINGS['en-US'] as DndStringTable;
export const DEFAULT_DND_MESSAGES: DndMessages = Object.freeze({ ...ENGLISH, pasteComplete: 'Paste complete.' });

function findClose(text: string, start: number): number {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}' && --depth === 0) return i;
    }
    return -1;
}

function parseChoices(source: string): Map<string, string> {
    const choices = new Map<string, string>();
    let i = 0;
    while (i < source.length) {
        while (i < source.length && /\s/.test(source.charAt(i))) i++;
        const keyStart = i;
        while (i < source.length && !/[\s{]/.test(source.charAt(i))) i++;
        const key = source.slice(keyStart, i);
        while (i < source.length && /\s/.test(source.charAt(i))) i++;
        if (source[i] !== '{') break;
        const close = findClose(source, i);
        if (close < 0) break;
        choices.set(key, source.slice(i + 1, close));
        i = close + 1;
    }
    return choices;
}

function formatArgument(body: string, values: Record<string, string | number>, locale: string, original: string): string {
    const comma = body.indexOf(',');
    const name = (comma < 0 ? body : body.slice(0, comma)).trim();
    if (!(name in values)) return original;
    const value = values[name] as string | number;
    if (comma < 0) return String(value);
    const rest = body.slice(comma + 1).trim();
    const second = rest.indexOf(',');
    if (second < 0 || rest.slice(0, second).trim() !== 'plural') return String(value);
    const count = Number(value);
    const choices = parseChoices(rest.slice(second + 1));
    const chosen = choices.get(`=${count}`) ?? choices.get(new Intl.PluralRules(locale).select(count)) ?? choices.get('other') ?? '';
    return formatMessage(chosen.replace(/#/g, new Intl.NumberFormat(locale).format(count)), values, locale);
}

/** Replace `{name}` and `{count, plural, one {...} other {...}}`. An unknown name is left as written. */
export function formatMessage(template: string, values: Record<string, string | number> = {}, locale = 'en-US'): string {
    let out = '';
    let i = 0;
    while (i < template.length) {
        if (template[i] !== '{') {
            out += template[i];
            i++;
            continue;
        }
        const close = findClose(template, i);
        if (close < 0) {
            out += template.slice(i);
            break;
        }
        out += formatArgument(template.slice(i + 1, close), values, locale, template.slice(i, close + 1));
        i = close + 1;
    }
    return out;
}

/** The string table for `locale`: exact match, then same language, then English. */
export function dndStringsFor(locale: string): DndStringTable {
    const parts = locale.replace('_', '-').split('-');
    const language = (parts[0] ?? 'en').toLowerCase();
    const rest = parts.slice(1).map((part) => part.toUpperCase());
    const exact = DND_STRINGS[`${language}-${rest.find((part) => part.length === 2) ?? ''}`];
    if (exact) return exact;
    if (language === 'zh') {
        const traditional = rest.includes('HANT') || rest.some((part) => ['TW', 'HK', 'MO'].includes(part));
        return DND_STRINGS[traditional ? 'zh-TW' : 'zh-CN'] as DndStringTable;
    }
    const alias = language === 'no' || language === 'nn' ? 'nb' : language;
    const key = Object.keys(DND_STRINGS).find((tag) => tag.toLowerCase().startsWith(`${alias}-`));
    return (key ? DND_STRINGS[key] : ENGLISH) as DndStringTable;
}

/** Messages for `locale`, with Keel's `pasteComplete` and the host's overrides applied. */
export function dndMessagesFor(locale: string, overrides?: Partial<DndMessages>): DndMessages {
    const table = dndStringsFor(locale);
    const english = table === ENGLISH;
    return { ...table, pasteComplete: english ? DEFAULT_DND_MESSAGES.pasteComplete : table.dropComplete, ...overrides };
}

// ---------------------------------------------------------------------------
// 3. Transfer model
// ---------------------------------------------------------------------------

export function isTextDropItem(item: DropItem): item is TextDropItem {
    return item.kind === 'text';
}
export function isFileDropItem(item: DropItem): item is FileDropItem {
    return item.kind === 'file';
}
export function isDirectoryDropItem(item: DropItem): item is DirectoryDropItem {
    return item.kind === 'directory';
}

class TransferTypes implements DragTypes {
    constructor(
        private readonly types: ReadonlySet<string>,
        private readonly unknownTypes: boolean,
    ) {}

    has(type: DragType | readonly DragType[]): boolean {
        if (Array.isArray(type)) return (type as readonly DragType[]).some((entry) => this.has(entry));
        if (this.unknownTypes || type === '*/*') return true;
        if (type === DIRECTORY_DRAG_TYPE) return this.types.has(GENERIC_DRAG_TYPE);
        if (typeof type !== 'string') return false;
        if (type.endsWith('/*')) {
            const prefix = type.slice(0, -2);
            for (const entry of this.types) if (entry.startsWith(prefix)) return true;
            return false;
        }
        return this.types.has(type);
    }
}

function itemsOf(transfer: DataTransfer): DataTransferItem[] {
    const list = transfer.items as Iterable<DataTransferItem> | undefined;
    return list ? Array.from(list) : [];
}

/** Drag types of a native transfer. Safari lists `Files` without items: then every query matches. */
export function dragTypesFromTransfer(transfer: DataTransfer): DragTypes {
    const types = new Set<string>();
    let hasFiles = false;
    for (const item of itemsOf(transfer)) {
        if (item.type === CUSTOM_DRAG_TYPE) continue;
        if (item.kind === 'file') hasFiles = true;
        types.add(item.type || GENERIC_DRAG_TYPE);
    }
    const listed = Array.from(transfer.types ?? []);
    return new TransferTypes(types, !hasFiles && listed.includes('Files'));
}

export function typesOfItems(items: readonly DragItem[]): ReadonlySet<string> {
    const types = new Set<string>();
    for (const item of items) for (const type of Object.keys(item)) types.add(type);
    return types;
}

export function dragTypesFromItems(items: readonly DragItem[]): DragTypes {
    return new TransferTypes(typesOfItems(items), false);
}

function blobToText(blob: Blob): Promise<string> {
    if (typeof blob.text === 'function') return blob.text();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
    });
}

function fileItem(file: File): FileDropItem {
    return {
        kind: 'file',
        type: file.type || GENERIC_DRAG_TYPE,
        name: file.name,
        getFile: () => Promise.resolve(file),
        getText: () => blobToText(file),
    };
}

interface EntryLike {
    isFile: boolean;
    isDirectory: boolean;
    name: string;
    createReader?: () => { readEntries: (done: (entries: EntryLike[]) => void, fail: (error: unknown) => void) => void };
    file?: (done: (file: File) => void, fail: (error: unknown) => void) => void;
}

async function* entriesOf(entry: EntryLike): AsyncIterable<FileDropItem | DirectoryDropItem> {
    const reader = entry.createReader?.();
    if (!reader) return;
    let batch: EntryLike[];
    do {
        batch = await new Promise<EntryLike[]>((resolve, reject) => reader.readEntries(resolve, reject));
        for (const child of batch) {
            if (child.isFile && child.file) {
                const file = child.file;
                yield fileItem(await new Promise<File>((resolve, reject) => file.call(child, resolve, reject)));
            } else if (child.isDirectory) yield directoryItem(child);
        }
    } while (batch.length > 0);
}

function directoryItem(entry: EntryLike): DirectoryDropItem {
    return { kind: 'directory', name: entry.name, getEntries: () => entriesOf(entry) };
}

function textItem(types: ReadonlySet<string>, read: (type: string) => string | undefined): TextDropItem {
    return {
        kind: 'text',
        types,
        getText: (type) =>
            types.has(type) ? Promise.resolve(read(type) ?? '') : Promise.reject(new RangeError(`No data of type ${type}`)),
    };
}

/**
 * A synchronous snapshot of what was dropped or pasted. It must run inside the
 * native event: browsers clear the data afterwards. Accessors on the returned
 * items are promises over data captured here.
 */
export function readTransfer(transfer: DataTransfer): DropItem[] {
    const result: DropItem[] = [];
    const listed = Array.from(transfer.types ?? []);
    if (listed.includes(CUSTOM_DRAG_TYPE)) {
        try {
            const parsed = JSON.parse(transfer.getData(CUSTOM_DRAG_TYPE)) as Array<Record<string, string>>;
            const custom = parsed.map((entry) => textItem(new Set(Object.keys(entry)), (type) => entry[type]));
            return custom;
        } catch {
            // Not our JSON: fall through to the native items.
        }
    }
    const strings = new Map<string, string>();
    for (const item of itemsOf(transfer)) {
        if (item.kind === 'string') {
            strings.set(item.type || GENERIC_DRAG_TYPE, transfer.getData(item.type));
        } else if (item.kind === 'file') {
            const entry = (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null) as EntryLike | null;
            const file = item.getAsFile();
            if (entry?.isDirectory) result.push(directoryItem(entry));
            else if (file) result.push(fileItem(file));
        }
    }
    if (strings.size > 0) result.push(textItem(new Set(strings.keys()), (type) => strings.get(type)));
    return result;
}

export function dropItemsFromDragItems(items: readonly DragItem[]): TextDropItem[] {
    return items.map((item) => textItem(new Set(Object.keys(item)), (type) => item[type]));
}

export function writeTransfer(transfer: DataTransfer, items: readonly DragItem[]): void {
    const grouped = new Map<string, string[]>();
    let needsCustom = false;
    const custom: Array<Record<string, string>> = [];
    for (const item of items) {
        const types = Object.keys(item);
        if (types.length > 1) needsCustom = true;
        const entry: Record<string, string> = {};
        for (const type of types) {
            let list = grouped.get(type);
            if (list) needsCustom = true;
            else {
                list = [];
                grouped.set(type, list);
            }
            entry[type] = item[type] as string;
            list.push(item[type] as string);
        }
        custom.push(entry);
    }
    for (const [type, values] of grouped) {
        transfer.items.add(NATIVE_DRAG_TYPES.has(type) ? values.join('\n') : (values[0] as string), type);
    }
    if (needsCustom) transfer.items.add(JSON.stringify(custom), CUSTOM_DRAG_TYPE);
}

// ---------------------------------------------------------------------------
// 4. Operations and eligibility
// ---------------------------------------------------------------------------

const ALL_OPERATIONS: readonly DropOperation[] = ['move', 'copy', 'link'];
const EFFECT_ALLOWED: Readonly<Record<string, readonly DropOperation[]>> = {
    none: [],
    uninitialized: ALL_OPERATIONS,
    all: ALL_OPERATIONS,
    copy: ['copy'],
    move: ['move'],
    link: ['link'],
    copyMove: ['move', 'copy'],
    copyLink: ['copy', 'link'],
    linkMove: ['move', 'link'],
};

export function operationsForEffectAllowed(effectAllowed: string): DropOperation[] {
    return [...(EFFECT_ALLOWED[effectAllowed] ?? ALL_OPERATIONS)];
}

export function effectAllowedForOperations(operations: readonly DropOperation[]): string {
    const move = operations.includes('move');
    const copy = operations.includes('copy');
    const link = operations.includes('link');
    if (move && copy && link) return 'all';
    if (move && copy) return 'copyMove';
    if (copy && link) return 'copyLink';
    if (move && link) return 'linkMove';
    if (move) return 'move';
    if (copy) return 'copy';
    if (link) return 'link';
    return 'none';
}

export function dropEffectFor(operation: DropOperation): 'none' | 'copy' | 'link' | 'move' {
    return operation === 'cancel' ? 'none' : operation;
}

export function operationForDropEffect(effect: string): DropOperation {
    return effect === 'copy' || effect === 'link' || effect === 'move' ? effect : 'cancel';
}

export interface ModifierKeys {
    alt: boolean;
    ctrl: boolean;
    meta: boolean;
    shift: boolean;
}

/** Modifier keys pick operations; the result is intersected with `allowed`. `apple` selects the platform map. */
export function narrowByModifiers(allowed: readonly DropOperation[], keys: ModifierKeys, apple: boolean): DropOperation[] {
    const selected = new Set<DropOperation>();
    if (apple) {
        if (keys.alt) selected.add('copy');
        if (keys.ctrl) selected.add('link');
        if (keys.meta) selected.add('move');
    } else {
        if (keys.alt) selected.add('link');
        if (keys.shift) selected.add('move');
        if (keys.ctrl) selected.add('copy');
    }
    return selected.size === 0 ? [...allowed] : allowed.filter((operation) => selected.has(operation));
}

export function resolveOperation(allowed: readonly DropOperation[], requested: DropOperation): DropOperation {
    return requested !== 'cancel' && allowed.includes(requested) ? requested : 'cancel';
}

export function acceptsTypes(types: DragTypes, accepted: 'all' | readonly DragType[]): boolean {
    return accepted === 'all' || types.has(accepted);
}

export function validateAcceptedTypes(accepted: unknown): void {
    if (accepted !== undefined && accepted !== 'all' && !Array.isArray(accepted)) {
        throw new TypeError("acceptedDragTypes must be 'all' or an array of types");
    }
}

function isApplePlatform(view: Window): boolean {
    return /^(Mac|iPhone|iPad|iPod)/.test(view.navigator.platform);
}
function isIPad(view: Window): boolean {
    return /^iPad/.test(view.navigator.platform) || (view.navigator.platform === 'MacIntel' && view.navigator.maxTouchPoints > 1);
}
function viewOf(el: Element): Window {
    return el.ownerDocument.defaultView as Window;
}
/** A click made by assistive technology or script rather than a pointer: no click count and no pointer type. */
function isVirtualClick(event: MouseEvent): boolean {
    return event.detail === 0 && !(event as PointerEvent).pointerType;
}

// ---------------------------------------------------------------------------
// 5. Registration interfaces
// ---------------------------------------------------------------------------

/** An announcer plus, optionally, its live region so a session knows which element to leave visible. */
export interface DndAnnouncer extends Announcer {
    readonly region?: HTMLElement;
}

export interface DragSourceSpec {
    element: HTMLElement;
    disabled?: boolean;
    getItems(): readonly DragItem[];
    getAllowedDropOperations?(): readonly DropOperation[];
    keys?(): ReadonlySet<string>;
    collection?: HTMLElement;
    draggedElements?(): readonly HTMLElement[];
    affordance?: HTMLElement;
    pointerSource?: 'element' | 'affordance';
    startKeys?: 'Enter' | 'Alt+Enter';
    dragImage?(items: readonly DragItem[]): { element: Element; x?: number; y?: number } | null;
    announcer?: DndAnnouncer;
    messages?: Partial<DndMessages>;
    onDragStart?(detail: DragStartDetail): boolean | void;
    onDragMove?(detail: DragMoveDetail): void;
    onDragEnd?(detail: DragEndDetail): void;
}

export interface CollectionDropDelegate {
    targetAtPoint(clientX: number, clientY: number, isValid: (target: DropTarget) => boolean): DropTarget | null;
    targets(): readonly DropTarget[];
    has(target: DropTarget): boolean;
    reveal(target: DropTarget): HTMLElement | null;
    label(target: DropTarget): string;
    orientation?: 'vertical' | 'horizontal';
    /**
     * Where a keyboard or virtual session enters the collection (source
     * useDroppableCollection.onDropEnter: after the focused key, or after the
     * last selected key). Return null to fall back to the first valid target.
     */
    initialTarget?(types: DragTypes, isValid: (target: DropTarget) => boolean): DropTarget | null;
}

/** What a target's operation resolver can know about the current session. */
export interface DropSessionInfo {
    /** True when the drag started in the collection this target belongs to (source collection === target element). */
    readonly isInternal: boolean;
    /** Keys of the dragged collection items, when the source is a collection. */
    readonly keys: ReadonlySet<string> | null;
}

export interface DropTargetSpec {
    element: HTMLElement;
    disabled?: boolean;
    focusTarget?: HTMLElement;
    activateElement?: HTMLElement;
    acceptedDragTypes?: 'all' | readonly DragType[];
    getDropOperation?(types: DragTypes, allowed: readonly DropOperation[], target: DropTarget, session: DropSessionInfo): DropOperation;
    acceptsItemDrop?(target: ItemDropTarget, types: DragTypes): boolean;
    collection?: CollectionDropDelegate;
    dropActivateDelay?: number;
    announcer?: DndAnnouncer;
    messages?: Partial<DndMessages>;
    onDropEnter?(detail: DropEnterDetail): void;
    onDropMove?(detail: DropMoveDetail): void;
    onDropExit?(detail: DropExitDetail): void;
    onDropActivate?(detail: DropActivateDetail): void;
    onDrop?(request: DropRequest): boolean | void;
}

export interface DragSourceHandle extends Controller<DragSourceSpec> {
    start(modality?: 'keyboard' | 'virtual'): boolean;
}
export interface DropTargetHandle extends Controller<DropTargetSpec> {
    readonly target: DropTarget | null;
}

export interface DragSessionInfo {
    active: boolean;
    mode: 'native' | 'keyboard' | null;
    modality: DragModality | null;
    source: HTMLElement | null;
    keys: ReadonlySet<string> | null;
    target: { element: HTMLElement; target: DropTarget } | null;
}

function activateDelay(spec: { dropActivateDelay?: number }): number {
    const delay = spec.dropActivateDelay;
    return typeof delay === 'number' && Number.isFinite(delay) && delay >= 0 ? Math.floor(delay) : DEFAULT_ACTIVATE_DELAY;
}

// ---------------------------------------------------------------------------
// 6. Hiding content outside a keyboard session
// ---------------------------------------------------------------------------

interface Isolation {
    update(keep: readonly Element[]): void;
    release(): void;
}

/**
 * Hide everything outside `keep` from assistive technology with the shared
 * `hideOutside` helper (reference counted, observes insertions, restores each
 * attribute only if it still equals the write). The helper takes a fixed keep
 * list, so a change to the valid targets applies it again.
 */
function isolate(scope: Scope): Isolation {
    let stop: (() => void) | null = null;
    let current: Scope | null = null;
    const clear = (): void => {
        stop?.();
        current?.destroy();
        stop = null;
        current = null;
    };
    return {
        update(keep) {
            clear();
            current = scope.child('isolation');
            stop = hideOutside(current, keep);
        },
        release: clear,
    };
}

// ---------------------------------------------------------------------------
// 7. The session service
// ---------------------------------------------------------------------------

interface SourceReg {
    readonly kind: 'source';
    spec: DragSourceSpec;
    readonly life: LifetimeControls;
    alive: boolean;
}
interface TargetReg {
    readonly kind: 'target';
    spec: DropTargetSpec;
    readonly life: LifetimeControls;
    owner: MachineOwner<TState, TContext, TEvent>;
    alive: boolean;
    /** The last verdict returned by `spec.onDrop`; read by the session after `deliver`. */
    verdict: boolean;
}

interface StartInfo {
    items: readonly DragItem[];
    allowed: readonly DropOperation[];
    keys: ReadonlySet<string> | null;
    x: number;
    y: number;
    originalEvent?: Event;
}
interface Entry {
    reg: TargetReg;
    first: DropTarget;
}
interface Sample {
    valid: readonly Entry[];
    /** The operation for the current target now, or `cancel`. */
    operation: DropOperation;
    sourceUsable: boolean;
}
const EMPTY_SAMPLE: Sample = { valid: [], operation: 'cancel', sourceUsable: true };

type SState = 'idle' | 'native' | 'keyboard' | 'dropping';
interface Session {
    id: number;
    mode: 'native' | 'keyboard';
    modality: DragModality;
    source: SourceReg;
    start: StartInfo;
    target: TargetReg | null;
    sub: DropTarget | null;
    operation: DropOperation;
    outcome: 'none' | 'dropped' | 'refused';
}
interface SContext {
    sources: ReadonlySet<SourceReg>;
    targets: ReadonlySet<TargetReg>;
    pending: SourceReg | null;
    session: Session | null;
    generation: number;
}
type SEvent =
    | { type: 'SOURCE_ADDED'; reg: SourceReg }
    | { type: 'SOURCE_UPDATED'; reg: SourceReg }
    | { type: 'SOURCE_REMOVED'; reg: SourceReg }
    | { type: 'TARGET_ADDED'; reg: TargetReg }
    | { type: 'TARGET_UPDATED'; reg: TargetReg }
    | { type: 'TARGET_REMOVED'; reg: TargetReg }
    | { type: 'KEY_DOWN_SOURCE'; reg: SourceReg; match: boolean }
    | { type: 'KEY_UP_SOURCE'; reg: SourceReg; start: StartInfo | null }
    | { type: 'CLICK_SOURCE'; reg: SourceReg; virtual: boolean; modality?: 'keyboard' | 'virtual'; start: StartInfo | null }
    | { type: 'START_API'; reg: SourceReg; modality: 'keyboard' | 'virtual'; start: StartInfo | null; sample: Sample }
    | { type: 'NATIVE_START'; reg: SourceReg; start: StartInfo }
    | { type: 'MARK'; session: number }
    | { type: 'NATIVE_TARGET'; reg: TargetReg; target: DropTarget | null; operation: DropOperation }
    | { type: 'NATIVE_DROP'; reg: TargetReg; verdict: boolean; operation: DropOperation; target: DropTarget }
    | { type: 'NATIVE_END'; reg: SourceReg; x: number; y: number; dropEffect: string }
    | {
          type: 'KEY';
          phase: 'down' | 'up';
          key: string;
          shift: boolean;
          alt: boolean;
          ctrl: boolean;
          meta: boolean;
          activateFocus: boolean;
          sample: Sample;
          nav: DropTarget | null;
      }
    | { type: 'ADVANCE'; direction: 1 | -1; sample: Sample }
    | { type: 'SET_TARGET'; reg: TargetReg; target: DropTarget; sample: Sample }
    | { type: 'CLICK_TARGET'; element: Element; virtual: boolean; sample: Sample; entry: Entry | null }
    | { type: 'FOCUS_ESCAPED' }
    | { type: 'REVALIDATE'; sample: Sample; lost: boolean }
    | { type: 'CANCEL'; reason: 'api' | 'destroy' }
    | { type: 'DELIVERED'; verdict: boolean; operation: DropOperation };

interface Ref {
    reg: TargetReg;
    target: DropTarget;
}
type SEffect =
    | { type: 'scheduleMark'; session: number }
    | { type: 'markDragging' }
    | { type: 'beginKeyboard'; advance: boolean }
    | { type: 'retarget'; from: Ref | null; to: Ref | null; reason: DropExitReason; sample: Sample }
    | { type: 'activate' }
    | { type: 'deliver'; target: Ref; sample: Sample }
    | { type: 'resample'; lost: boolean }
    | { type: 'describe' }
    | { type: 'refocus' }
    | { type: 'nativeEnd'; session: Session; x: number; y: number; operation: DropOperation; reason: DragEndDetail['reason']; notify: boolean }
    | { type: 'keyboardEnd'; session: Session; operation: DropOperation; reason: DragEndDetail['reason']; exit: Ref | null; exitReason: DropExitReason; announce: 'complete' | 'canceled' | null; notify: boolean; restoreFocus: boolean };

const add = <T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => new Set(set).add(value);
const remove = <T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
    const next = new Set(set);
    next.delete(value);
    return next;
};

type SSnap = { state: SState; context: SContext };

const RESAMPLE: SEffect = { type: 'resample', lost: false };
const resampling = (state: SState): SEffect[] => (state === 'keyboard' ? [RESAMPLE] : []);


function fallbackOperation(session: Session, operation: DropOperation): DropOperation {
    return operation === 'cancel' ? session.start.allowed[0] ?? 'cancel' : operation;
}

function cancelKeyboard(s: SSnap, session: Session, reason: DropExitReason, notify: boolean, restoreFocus: boolean): Step<SState, SContext, SEffect> {
    const exit = session.target && session.sub ? { reg: session.target, target: session.sub } : null;
    return accept('idle', { ...s.context, session: null }, {
        type: 'keyboardEnd',
        session,
        operation: 'cancel',
        reason: 'cancel',
        exit,
        exitReason: reason,
        announce: 'canceled',
        notify,
        restoreFocus,
    } as SEffect);
}

function nextEntry(sample: Sample, current: TargetReg | null, direction: 1 | -1): Entry | null | undefined {
    const valid = sample.valid;
    if (valid.length === 0) return undefined;
    const index = current ? valid.findIndex((entry) => entry.reg === current) : -1;
    if (direction === 1) {
        if (index < 0) return valid[0] as Entry;
        if (index === valid.length - 1) return sample.sourceUsable ? null : (valid[0] as Entry);
        return valid[index + 1] as Entry;
    }
    if (index < 0) return valid[valid.length - 1] as Entry;
    if (index === 0) return sample.sourceUsable ? null : (valid[valid.length - 1] as Entry);
    return valid[index - 1] as Entry;
}

const sessionMachine = defineMachine<SState, SContext, SEvent, SEffect>({
    id: 'dnd-session',
    states: ['idle', 'native', 'keyboard', 'dropping'],
    any: {
        SOURCE_ADDED: (s, e) => accept(s.state, { ...s.context, sources: add(s.context.sources, e.reg) }),
        SOURCE_UPDATED: (s, e) =>
            e.reg.alive
                ? accept(s.state, { ...s.context, sources: add(s.context.sources, e.reg) }, ...resampling(s.state))
                : ignore(s, 'registration is gone'),
        TARGET_ADDED: (s, e) => accept(s.state, { ...s.context, targets: add(s.context.targets, e.reg) }, ...resampling(s.state)),
        TARGET_UPDATED: (s, e) =>
            e.reg.alive
                ? accept(s.state, { ...s.context, targets: add(s.context.targets, e.reg) }, ...resampling(s.state))
                : ignore(s, 'registration is gone'),
        SOURCE_REMOVED: (s, e) => {
            const context = {
                ...s.context,
                sources: remove(s.context.sources, e.reg),
                pending: s.context.pending === e.reg ? null : s.context.pending,
            };
            const session = s.context.session;
            if (!session || session.source !== e.reg || s.state === 'dropping') return accept(s.state, context);
            if (s.state === 'native') {
                return accept('idle', { ...context, session: null }, {
                    type: 'nativeEnd',
                    session,
                    x: session.start.x,
                    y: session.start.y,
                    operation: 'cancel',
                    reason: 'source-removed',
                    notify: true,
                });
            }
            return cancelKeyboard({ state: s.state, context }, session, 'cancel', false, false);
        },
        TARGET_REMOVED: (s, e) => {
            const context = { ...s.context, targets: remove(s.context.targets, e.reg) };
            const session = s.context.session;
            if (!session || session.target !== e.reg) return accept(s.state, context);
            if (s.state === 'native') return accept(s.state, { ...context, session: { ...session, target: null, sub: null } });
            if (s.state === 'keyboard')
                return accept(s.state, { ...context, session: { ...session, target: null, sub: null } }, { type: 'resample', lost: true });
            return accept(s.state, context);
        },
    },
    on: {
        idle: {
            KEY_DOWN_SOURCE: (s, e) =>
                e.match && e.reg.alive && !e.reg.spec.disabled
                    ? accept('idle', { ...s.context, pending: e.reg })
                    : ignore(s, 'not a start key'),
            KEY_UP_SOURCE: (s, e) => {
                const pending = s.context.pending === e.reg;
                const context = { ...s.context, pending: null };
                if (!pending || !e.start) return pending ? accept('idle', context) : ignore(s, 'no matching keydown');
                return startKeyboard(context, e.reg, 'keyboard', e.start);
            },
            CLICK_SOURCE: (s, e) =>
                e.virtual && e.start && !e.reg.spec.disabled ? startKeyboard(s.context, e.reg, e.modality ?? 'virtual', e.start) : ignore(s, 'pointer click'),
            START_API: (s, e) =>
                e.start && !e.reg.spec.disabled ? startKeyboard(s.context, e.reg, e.modality, e.start) : reject(s, 'cannot start'),
            NATIVE_START: (s, e) => {
                if (e.reg.spec.disabled) return reject(s, 'disabled');
                const session: Session = {
                    id: s.context.generation + 1,
                    mode: 'native',
                    modality: 'pointer',
                    source: e.reg,
                    start: e.start,
                    target: null,
                    sub: null,
                    operation: 'cancel',
                    outcome: 'none',
                };
                return accept('native', { ...s.context, generation: session.id, session }, { type: 'scheduleMark', session: session.id });
            },
        },
        native: {
            MARK: (s, e) =>
                s.context.session?.id === e.session ? accept('native', s.context, { type: 'markDragging' }) : ignore(s, 'stale frame'),
            NATIVE_TARGET: (s, e) => {
                const session = s.context.session;
                if (!session) return ignore(s, 'no session');
                const sameTarget = session.target === e.reg;
                if (!e.target && !sameTarget) return ignore(s, 'not the current target');
                return accept('native', {
                    ...s.context,
                    session: { ...session, target: e.target ? e.reg : null, sub: e.target, operation: e.operation },
                });
            },
            NATIVE_DROP: (s, e) => {
                const session = s.context.session;
                if (!session) return ignore(s, 'no session');
                return accept('native', {
                    ...s.context,
                    session: { ...session, outcome: e.verdict ? 'dropped' : 'refused', operation: e.operation, target: e.reg, sub: e.target },
                });
            },
            NATIVE_END: (s, e) => {
                const session = s.context.session;
                if (!session || session.source !== e.reg) return ignore(s, 'not the session source');
                let operation: DropOperation;
                let reason: DragEndDetail['reason'];
                if (session.outcome === 'dropped') {
                    operation = session.operation;
                    reason = 'drop';
                } else if (session.outcome === 'refused') {
                    operation = 'cancel';
                    reason = 'refused';
                } else {
                    operation = operationForDropEffect(e.dropEffect);
                    reason = operation === 'cancel' ? 'cancel' : 'drop';
                }
                return accept('idle', { ...s.context, session: null }, {
                    type: 'nativeEnd',
                    session,
                    x: e.x,
                    y: e.y,
                    operation,
                    reason,
                    notify: true,
                });
            },
            NATIVE_START: (s) => reject(s, 'a drag is already active'),
            START_API: (s) => reject(s, 'a drag is already active'),
            KEY_UP_SOURCE: (s) => reject(s, 'a drag is already active'),
            CLICK_SOURCE: (s) => reject(s, 'a drag is already active'),
        },
        keyboard: {
            NATIVE_START: (s) => reject(s, 'a drag is already active'),
            START_API: (s) => reject(s, 'a drag is already active'),
            CLICK_SOURCE: (s) => reject(s, 'a drag is already active'),
            KEY_UP_SOURCE: (s) => reject(s, 'a drag is already active'),
            KEY: (s, e) => {
                const session = s.context.session as Session;
                const ctx = s.context;
                if (e.phase === 'down') {
                    if (e.key === 'Escape') return cancelKeyboard(s, session, 'cancel', true, true);
                    if (e.key === 'Tab' && !e.ctrl && !e.alt && !e.meta)
                        return advance(s, e.shift ? -1 : 1, e.sample);
                    if (e.nav && session.target) return setTarget(s, session.target, e.nav, e.sample);
                    return ignore(s, 'suppressed');
                }
                if (e.key !== 'Enter') return ignore(s, 'suppressed');
                if (e.alt || e.activateFocus) return session.target ? accept('keyboard', ctx, { type: 'activate' }) : ignore(s, 'no target');
                if (!session.target || !session.sub) return cancelKeyboard(s, session, 'cancel', true, true);
                if (e.sample.operation === 'cancel') return reject(s, 'no longer eligible');
                return accept('dropping', { ...ctx, session: { ...session, operation: e.sample.operation } }, {
                    type: 'deliver',
                    target: { reg: session.target, target: session.sub },
                    sample: e.sample,
                });
            },
            ADVANCE: (s, e) => advance(s, e.direction, e.sample),
            SET_TARGET: (s, e) => setTarget(s, e.reg, e.target, e.sample),
            CLICK_TARGET: (s, e) => {
                const session = s.context.session as Session;
                if (!e.virtual) return ignore(s, 'pointer click');
                if (session.source.spec.element.contains(e.element)) return cancelKeyboard(s, session, 'cancel', true, true);
                if (!e.entry) return ignore(s, 'not a valid target');
                const target = { reg: e.entry.reg, target: e.entry.first };
                return accept('dropping', { ...s.context, session: { ...session, target: target.reg, sub: target.target } }, {
                    type: 'retarget',
                    from: session.target && session.sub ? { reg: session.target, target: session.sub } : null,
                    to: target,
                    reason: 'target-changed',
                    sample: e.sample,
                }, { type: 'deliver', target, sample: e.sample });
            },
            FOCUS_ESCAPED: (s) => accept('keyboard', s.context, { type: 'refocus' }),
            REVALIDATE: (s, e) => {
                const session = s.context.session as Session;
                const current = session.target;
                const valid = current ? e.sample.valid.some((entry) => entry.reg === current) && e.sample.operation !== 'cancel' : !e.lost;
                if (valid) return accept('keyboard', s.context, { type: 'describe' });
                const first = e.sample.valid[0] ?? null;
                const from = current?.alive && session.sub ? { reg: current, target: session.sub } : null;
                const to = first ? { reg: first.reg, target: first.first } : null;
                return accept('keyboard', { ...s.context, session: { ...session, target: to?.reg ?? null, sub: to?.target ?? null } }, {
                    type: 'retarget',
                    from,
                    to,
                    reason: current?.spec.disabled ? 'disabled' : 'ineligible',
                    sample: e.sample,
                }, { type: 'describe' });
            },
            CANCEL: (s) => cancelKeyboard(s, s.context.session as Session, 'cancel', true, true),
        },
        dropping: {
            DELIVERED: (s, e) => {
                const session = s.context.session as Session;
                const exit = session.target && session.sub ? { reg: session.target, target: session.sub } : null;
                const operation = e.verdict ? fallbackOperation(session, e.operation) : 'cancel';
                return accept('idle', { ...s.context, session: null }, {
                    type: 'keyboardEnd',
                    session,
                    operation,
                    reason: e.verdict ? 'drop' : 'refused',
                    exit,
                    exitReason: 'drop',
                    announce: e.verdict ? 'complete' : 'canceled',
                    notify: true,
                    restoreFocus: false,
                });
            },
        },
    },
});

function startKeyboard(context: SContext, reg: SourceReg, modality: 'keyboard' | 'virtual', start: StartInfo): Step<SState, SContext, SEffect> {
    const session: Session = {
        id: context.generation + 1,
        mode: 'keyboard',
        modality,
        source: reg,
        start,
        target: null,
        sub: null,
        operation: 'cancel',
        outcome: 'none',
    };
    return accept('keyboard', { ...context, generation: session.id, session, pending: null }, {
        type: 'beginKeyboard',
        advance: modality === 'keyboard',
    });
}

function advance(s: SSnap, direction: 1 | -1, sample: Sample): Step<SState, SContext, SEffect> {
    const session = s.context.session as Session;
    const next = nextEntry(sample, session.target, direction);
    if (next === undefined) return ignore(s, 'no valid target');
    const from = session.target && session.sub ? { reg: session.target, target: session.sub } : null;
    const to = next ? { reg: next.reg, target: next.first } : null;
    return accept('keyboard', { ...s.context, session: { ...session, target: to?.reg ?? null, sub: to?.target ?? null } }, {
        type: 'retarget',
        from,
        to,
        reason: 'target-changed',
        sample,
    });
}

function setTarget(s: SSnap, reg: TargetReg, target: DropTarget, sample: Sample): Step<SState, SContext, SEffect> {
    const session = s.context.session as Session;
    if (sameDropTarget(session.sub, target) && session.target === reg) return ignore(s, 'unchanged');
    const from = session.target && session.sub ? { reg: session.target, target: session.sub } : null;
    return accept('keyboard', { ...s.context, session: { ...session, target: reg, sub: target } }, {
        type: 'retarget',
        from,
        to: { reg, target },
        reason: 'target-changed',
        sample,
    });
}

// --- the service ----------------------------------------------------------

interface Observers {
    subscribers: Set<(info: DragSessionInfo) => void>;
    info: () => DragSessionInfo;
}
const INACTIVE: DragSessionInfo = { active: false, mode: null, modality: null, source: null, keys: null, target: null };
const observers = new WeakMap<Document, Observers>();
const infoKey = (info: DragSessionInfo): string =>
    `${info.active}|${info.mode}|${info.modality}|${info.source ? 1 : 0}|${info.target ? JSON.stringify(info.target.target) : ''}`;

interface Service {
    readonly doc: Document;
    readonly scope: Scope;
    readonly owner: MachineOwner<SState, SContext, SEvent>;
    /** The target keyboard order starts from, fixed for the length of a session. */
    anchor: TargetReg | null;
    refs: number;
    release: () => void;
}
const services = new WeakMap<Document, Service>();

function infoOf(context: SContext, state: SState): DragSessionInfo {
    const session = context.session;
    if (!session || state === 'idle') return INACTIVE;
    const element = session.target && session.sub ? (session.target.spec.collection?.reveal(session.sub) ?? session.target.spec.element) : null;
    return {
        active: true,
        mode: session.mode,
        modality: session.modality,
        source: session.source.spec.element,
        keys: session.start.keys,
        target: session.target && session.sub && element ? { element, target: session.sub } : null,
    };
}

function observersOf(doc: Document): Observers {
    let found = observers.get(doc);
    if (!found) {
        found = {
            subscribers: new Set(),
            info: () => {
                const service = services.get(doc);
                return service ? infoOf(service.owner.snapshot.context, service.owner.snapshot.state) : INACTIVE;
            },
        };
        observers.set(doc, found);
    }
    return found;
}

/** Read-only subscription to the document's drag session. Owned by `scope`; starts no listeners. */
export function observeDragSession(scope: Scope, doc: Document, listener?: (info: DragSessionInfo) => void): () => DragSessionInfo {
    const entry = observersOf(doc);
    const subscriber = listener ?? (() => undefined);
    entry.subscribers.add(subscriber);
    scope.subscribe(() => {
        entry.subscribers.delete(subscriber);
    });
    return entry.info;
}

function messagesOf(spec: { element: HTMLElement; messages?: Partial<DndMessages> }): DndMessages {
    return dndMessagesFor(localeOf(spec.element), spec.messages);
}

function variant(session: Session, source: SourceReg): 'Keyboard' | 'Touch' | 'Virtual' {
    if (session.modality === 'keyboard') return 'Keyboard';
    const coarse = viewOf(source.spec.element).matchMedia?.('(pointer: coarse)').matches;
    return coarse ? 'Touch' : 'Virtual';
}

function entryElement(reg: TargetReg, target: DropTarget): HTMLElement {
    return reg.spec.collection?.reveal(target) ?? reg.spec.focusTarget ?? reg.spec.element;
}

function centre(el: HTMLElement): DropPoint {
    const rect = el.getBoundingClientRect();
    return { x: rect.width / 2, y: rect.height / 2 };
}

/** Evaluate a target for a set of dragged items. Host validators run here, as observations. */
function evaluate(reg: TargetReg, target: DropTarget, types: DragTypes, allowed: readonly DropOperation[]): DropOperation {
    const spec = reg.spec;
    if (spec.disabled || !acceptsTypes(types, spec.acceptedDragTypes ?? 'all')) return 'cancel';
    if (target.type === 'item' && target.dropPosition === 'on' && spec.acceptsItemDrop && !spec.acceptsItemDrop(target, types)) return 'cancel';
    const current = services.get(spec.element.ownerDocument)?.owner.snapshot.context.session ?? null;
    const internal = !!current && !!current.source.spec.collection && current.source.spec.collection === spec.element;
    const session: DropSessionInfo = { isInternal: internal, keys: internal ? current.start.keys : null };
    const requested = spec.getDropOperation ? spec.getDropOperation(types, allowed, target, session) : (allowed[0] ?? 'cancel');
    return resolveOperation(allowed, requested);
}

function usable(el: HTMLElement): boolean {
    return el.isConnected && !el.closest('[inert], [aria-hidden="true"], [hidden]');
}

function firstValidSub(reg: TargetReg, types: DragTypes, allowed: readonly DropOperation[]): DropTarget | null {
    const delegate = reg.spec.collection;
    if (!delegate) return evaluate(reg, { type: 'root' }, types, allowed) === 'cancel' ? null : { type: 'root' };
    const isValid = (target: DropTarget): boolean => delegate.has(target) && evaluate(reg, target, types, allowed) !== 'cancel';
    const preferred = delegate.initialTarget?.(types, isValid);
    if (preferred && isValid(preferred)) return preferred;
    for (const target of delegate.targets()) {
        if (delegate.has(target) && evaluate(reg, target, types, allowed) !== 'cancel') return target;
    }
    return null;
}

function nodeOrder(a: Element, b: Element): number {
    if (a === b) return 0;
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

function sampleOf(service: Service): Sample {
    const { state, context } = service.owner.snapshot;
    const session = context.session;
    if (!session || state === 'idle' || state === 'native') return EMPTY_SAMPLE;
    const types = dragTypesFromItems(session.start.items);
    const allowed = session.start.allowed;
    const entries: Entry[] = [];
    for (const reg of context.targets) {
        if (!reg.alive || reg.spec.disabled || !usable(reg.spec.element)) continue;
        const first = firstValidSub(reg, types, allowed);
        if (first) entries.push({ reg, first });
    }
    entries.sort((a, b) => nodeOrder(a.reg.spec.element, b.reg.spec.element));
    if (entries.length > 1) {
        // The order is fixed when the session starts (announcements move the layout, which must not reshuffle it).
        let start = service.anchor ? entries.findIndex((entry) => entry.reg === service.anchor) : -1;
        if (start < 0) {
            const sourceEl = session.source.spec.element;
            start = entries.findIndex((entry) => entry.reg.spec.element.contains(sourceEl));
            if (start < 0) {
                const origin = sourceEl.getBoundingClientRect();
                let best = Number.POSITIVE_INFINITY;
                entries.forEach((entry, index) => {
                    const rect = entry.reg.spec.element.getBoundingClientRect();
                    const distance = (rect.left - origin.left) ** 2 + (rect.top - origin.top) ** 2;
                    if (distance < best) {
                        best = distance;
                        start = index;
                    }
                });
            }
            service.anchor = (entries[Math.max(0, start)] as Entry).reg;
        }
        entries.push(...entries.splice(0, Math.max(0, start)));
    } else service.anchor = entries[0]?.reg ?? null;
    let operation: DropOperation = 'cancel';
    if (session.target && session.sub && session.target.alive && entries.some((entry) => entry.reg === session.target) && session.target.spec.collection?.has(session.sub) !== false)
        operation = evaluate(session.target, session.sub, types, allowed);
    return { valid: entries, operation, sourceUsable: usable(session.source.spec.element) };
}

function acquireService(doc: Document): Service {
    const existing = services.get(doc);
    if (existing) {
        existing.refs += 1;
        return existing;
    }
    const releaseService = acquire('services', 'dnd');
    const scope = createScope('dnd', doc);
    let keyboardScope: Scope | null = null;
    let isolation: Isolation | null = null;
    let restores: Array<() => void> = [];
    let lastInfo = infoKey(INACTIVE);

    const service = {
        doc,
        scope,
        refs: 1,
        anchor: null as TargetReg | null,
        release: () => undefined,
        owner: undefined as unknown as MachineOwner<SState, SContext, SEvent>,
    } as { -readonly [K in keyof Service]: Service[K] };

    const announce = (session: Session, text: string, fallback: TargetReg | null): void => {
        const speaker = (session.source.alive ? session.source.spec.announcer : undefined) ?? fallback?.spec.announcer ?? session.target?.spec.announcer;
        speaker?.announce(text);
    };

    const writeTemporary = (reg: { life: LifetimeControls }, el: HTMLElement, value: string): void => {
        const before = el.getAttribute('aria-description');
        reg.life.attr(el, 'aria-description', value);
        restores.push(() => {
            if (el.getAttribute('aria-description') === value) reg.life.attr(el, 'aria-description', before);
        });
    };

    const keepFor = (session: Session, sample: Sample): Element[] => {
        const keep: Element[] = [session.source.spec.element];
        const region = session.source.spec.announcer?.region;
        if (region) keep.push(region);
        for (const entry of sample.valid) {
            keep.push(entry.reg.spec.element);
            if (entry.reg.spec.announcer?.region) keep.push(entry.reg.spec.announcer.region);
        }
        if (session.target) {
            const region = session.target.spec.announcer?.region;
            if (region) keep.push(region);
        }
        return keep;
    };

    const describe = (session: Session, sample: Sample): void => {
        for (const restore of restores.splice(0)) restore();
        const v = variant(session, session.source);
        const sourceMessages = messagesOf(session.source.spec);
        writeTemporary(session.source, session.source.spec.element, sourceMessages[`endDrag${v}` as const]);
        for (const entry of sample.valid) {
            if (entry.reg.spec.collection) continue;
            const text = messagesOf(entry.reg.spec)[`dropDescription${v}` as const];
            writeTemporary(entry.reg, entry.reg.spec.focusTarget ?? entry.reg.spec.element, text);
        }
        isolation?.update(keepFor(session, sample));
    };

    const focusRef = (ref: Ref): void => {
        entryElement(ref.reg, ref.target).focus();
    };

    const run = (effect: SEffect, owner: MachineOwner<SState, SContext, SEvent>): void => {
        const context = owner.snapshot.context;
        switch (effect.type) {
            case 'scheduleMark': {
                scope.frame(() => owner.send({ type: 'MARK', session: effect.session }));
                return;
            }
            case 'markDragging': {
                const session = context.session;
                if (!session) return;
                for (const el of dragged(session.source)) projectExtension(session.source.life, el, 'data-ui-dragging', 'true');
                return;
            }
            case 'beginKeyboard': {
                const session = context.session as Session;
                service.anchor = null;
                keyboardScope = scope.child('keyboard');
                isolation = isolate(keyboardScope);
                installKeyboard(keyboardScope);
                for (const el of dragged(session.source)) projectExtension(session.source.life, el, 'data-ui-dragging', 'true');
                const sample = sampleOf(service);
                describe(session, sample);
                const v = variant(session, session.source);
                const text = messagesOf(session.source.spec)[`dragStarted${v}` as const];
                announce(session, text, sample.valid[0]?.reg ?? null);
                if (effect.advance) owner.send({ type: 'ADVANCE', direction: 1, sample });
                return;
            }
            case 'retarget': {
                const session = context.session;
                if (effect.from && (!effect.to || effect.from.reg !== effect.to.reg || !sameDropTarget(effect.from.target, effect.to.target)) && effect.from.reg.alive)
                    effect.from.reg.owner.send({ type: 'KEYBOARD_EXIT', reason: effect.reason });
                if (effect.to) {
                    const types = dragTypesFromItems(session?.start.items ?? []);
                    const operation = evaluate(effect.to.reg, effect.to.target, types, session?.start.allowed ?? []);
                    effect.to.reg.owner.send({ type: 'KEYBOARD_ENTER', target: effect.to.target, operation, point: centre(entryElement(effect.to.reg, effect.to.target)) });
                    focusRef(effect.to);
                } else if (session) session.source.spec.element.focus();
                return;
            }
            case 'activate': {
                const session = context.session;
                session?.target?.owner.send({ type: 'KEYBOARD_ACTIVATE' });
                return;
            }
            case 'resample': {
                if (owner.snapshot.state === 'keyboard') owner.send({ type: 'REVALIDATE', sample: sampleOf(service), lost: effect.lost });
                return;
            }
            case 'describe': {
                const session = owner.snapshot.context.session;
                if (session && owner.snapshot.state === 'keyboard') describe(session, sampleOf(service));
                return;
            }
            case 'refocus': {
                const session = context.session;
                if (!session) return;
                if (session.target && session.sub) focusRef({ reg: session.target, target: session.sub });
                else session.source.spec.element.focus();
                return;
            }
            case 'deliver': {
                const session = context.session as Session;
                const reg = effect.target.reg;
                const point = centre(entryElement(reg, effect.target.target));
                const items = dropItemsFromDragItems(session.start.items);
                const operation = evaluate(reg, effect.target.target, dragTypesFromItems(session.start.items), session.start.allowed);
                reg.verdict = false;
                if (operation === 'cancel') {
                    owner.send({ type: 'DELIVERED', verdict: false, operation });
                    return;
                }
                reg.verdict = true;
                // Internal means the drag started in the collection that receives it, as for native drops.
                const internal = !!session.source.spec.collection && session.source.spec.collection === reg.spec.element;
                reg.owner.send({
                    type: 'KEYBOARD_DROP',
                    items,
                    operation,
                    target: effect.target.target,
                    point,
                    reason: session.modality === 'virtual' ? 'virtual' : 'keyboard',
                    internal: { isInternal: internal, keys: internal ? session.start.keys : null },
                });
                owner.send({ type: 'DELIVERED', verdict: reg.verdict, operation });
                return;
            }
            case 'keyboardEnd': {
                const { session } = effect;
                service.anchor = null;
                if (effect.exit?.reg.alive) effect.exit.reg.owner.send({ type: 'KEYBOARD_EXIT', reason: effect.exitReason });
                const restoreOrder = restores.splice(0);
                for (const restore of restoreOrder) restore();
                isolation?.release();
                isolation = null;
                keyboardScope?.destroy();
                keyboardScope = null;
                for (const el of dragged(session.source)) projectExtension(session.source.life, el, 'data-ui-dragging', null);
                if (effect.notify && session.source.alive) {
                    const rect = session.source.spec.element.getBoundingClientRect();
                    session.source.spec.onDragEnd?.({
                        x: rect.x + rect.width / 2,
                        y: rect.y + rect.height / 2,
                        dropOperation: effect.operation,
                        isInternal: isInternal(session, effect.exit?.reg ?? null),
                        keys: session.start.keys,
                        modality: session.modality,
                        reason: effect.reason,
                    });
                }
                if (effect.announce) {
                    const speaker = effect.exit?.reg ?? null;
                    const text = messagesOf(session.source.alive ? session.source.spec : (speaker?.spec ?? session.source.spec));
                    announce(session, effect.announce === 'complete' ? text.dropComplete : text.dropCanceled, speaker);
                }
                if (effect.restoreFocus && session.source.alive && usable(session.source.spec.element)) session.source.spec.element.focus();
                return;
            }
            case 'nativeEnd': {
                const { session } = effect;
                for (const el of dragged(session.source)) projectExtension(session.source.life, el, 'data-ui-dragging', null);
                if (effect.notify) {
                    session.source.spec.onDragEnd?.({
                        x: effect.x,
                        y: effect.y,
                        dropOperation: effect.operation,
                        isInternal: isInternal(session, session.target),
                        keys: session.start.keys,
                        modality: 'pointer',
                        reason: effect.reason,
                    });
                }
                return;
            }
        }
    };

    const dragged = (reg: SourceReg): readonly HTMLElement[] => reg.spec.draggedElements?.() ?? [reg.spec.element];
    const isInternal = (session: Session, target: TargetReg | null): boolean =>
        !!target && !!session.source.spec.collection && session.source.spec.collection === target.spec.element;

    // --- keyboard session listeners (installed per session in a child scope) -----
    const suppress = (event: Event): void => {
        if (!['pointerup', 'mouseup', 'touchend'].includes(event.type)) event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
    };

    function installKeyboard(kb: Scope): void {
        const send = (event: SEvent): void => {
            service.owner.send(event);
        };
        // Keys pressed while this session is active. The release of a key that went down before the session began (the
        // Enter that clicked an affordance, whose click arrives on key down) belongs to the start, not to the session.
        const down = new Set<string>();
        const key = (phase: 'down' | 'up') => (raw: Event) => {
            const e = raw as KeyboardEvent;
            suppress(e);
            if (phase === 'down') down.add(e.key);
            else if (!down.delete(e.key)) return;
            const session = service.owner.snapshot.context.session;
            if (!session || service.owner.snapshot.state !== 'keyboard') return;
            const sample = sampleOf(service);
            let nav: DropTarget | null = null;
            const reg = session.target;
            const delegate = reg?.spec.collection;
            if (phase === 'down' && reg && delegate && unmodified(e)) nav = navigate(reg, delegate, session.sub, e.key, sample);
            const activate = reg?.spec.activateElement;
            send({
                type: 'KEY',
                phase,
                key: e.key,
                shift: e.shiftKey,
                alt: e.altKey,
                ctrl: e.ctrlKey,
                meta: e.metaKey,
                activateFocus: !!activate && activate.contains(e.target as Node),
                sample,
                nav,
            });
        };
        kb.listen(doc, 'keydown', key('down'), true);
        kb.listen(doc, 'keyup', key('up'), true);
        kb.listen(
            doc,
            'click',
            (raw) => {
                const e = raw as MouseEvent;
                suppress(e);
                const sample = sampleOf(service);
                const element = e.target as Element;
                const entry = sample.valid.find((candidate) => candidate.reg.spec.element.contains(element)) ?? null;
                send({ type: 'CLICK_TARGET', element, virtual: isVirtualClick(e), sample, entry });
            },
            true,
        );
        for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) kb.listen(doc, type, suppress, true);
        kb.listen(
            doc,
            'focusin',
            (raw) => {
                const target = raw.target as Node | null;
                const session = service.owner.snapshot.context.session;
                if (!session || !target) return;
                if (session.source.spec.element.contains(target)) return;
                const sample = sampleOf(service);
                const inside = sample.valid.some((entry) => entry.reg.spec.element.contains(target) || entry.reg.spec.collection?.reveal(entry.first)?.contains(target));
                const region = [session.source.spec.announcer?.region, session.target?.spec.announcer?.region].some((r) => r?.contains(target));
                if (!inside && !region) send({ type: 'FOCUS_ESCAPED' });
            },
            true,
        );
        kb.listen(
            doc,
            'focusout',
            (raw) => {
                if ((raw as FocusEvent).relatedTarget) return;
                kb.task(() => {
                    if (service.owner.snapshot.state === 'keyboard' && (!doc.activeElement || doc.activeElement === doc.body)) send({ type: 'FOCUS_ESCAPED' });
                });
            },
            true,
        );
    }

    function navigate(reg: TargetReg, delegate: CollectionDropDelegate, current: DropTarget | null, key: string, sample: Sample): DropTarget | null {
        const session = service.owner.snapshot.context.session as Session;
        const move = moveForKey(key, delegate.orientation ?? 'vertical', directionOf(reg.spec.element));
        if (!move || !['next', 'previous', 'first', 'last'].includes(move)) return null;
        const types = dragTypesFromItems(session.start.items);
        const list = delegate.targets().filter((target) => delegate.has(target) && evaluate(reg, target, types, session.start.allowed) !== 'cancel');
        if (list.length === 0 || !sample.valid.some((entry) => entry.reg === reg)) return null;
        const index = current ? list.findIndex((target) => sameDropTarget(target, current)) : -1;
        if (move === 'first') return list[0] as DropTarget;
        if (move === 'last') return list[list.length - 1] as DropTarget;
        const next = move === 'next' ? index + 1 : index - 1;
        return list[next] ?? null;
    }

    service.owner = createOwner(
        sessionMachine,
        { state: 'idle', context: { sources: new Set<SourceReg>(), targets: new Set<TargetReg>(), pending: null, session: null, generation: 0 } },
        {
            owner: 'dnd',
            commit(next) {
                const entry = observers.get(doc);
                if (!entry || entry.subscribers.size === 0) return;
                const info = infoOf(next.context, next.state);
                const key = infoKey(info);
                if (key === lastInfo) return;
                lastInfo = key;
                for (const subscriber of [...entry.subscribers]) subscriber(info);
            },
            run,
        },
    );
    service.release = () => {
        service.owner.stop();
        for (const restore of restores.splice(0)) restore();
        isolation?.release();
        scope.destroy();
        services.delete(doc);
        releaseService();
    };
    services.set(doc, service);
    return service;
}

function releaseServiceRef(service: Service): void {
    service.refs -= 1;
    if (service.refs <= 0) service.release();
}

// ---------------------------------------------------------------------------
// 8. The drag source binder
// ---------------------------------------------------------------------------

function validateSource(spec: DragSourceSpec): void {
    if (!spec.element || typeof spec.getItems !== 'function') throw new TypeError('A drag source needs an element and getItems');
}

function startInfo(spec: DragSourceSpec, x: number, y: number, originalEvent?: Event): StartInfo {
    const info: StartInfo = {
        items: spec.getItems(),
        allowed: spec.getAllowedDropOperations ? [...spec.getAllowedDropOperations()] : [...ALL_OPERATIONS],
        keys: spec.keys ? spec.keys() : null,
        x,
        y,
    };
    if (originalEvent) info.originalEvent = originalEvent;
    return info;
}

function elementCentre(el: HTMLElement): DropPoint {
    const rect = el.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Embed a drag source in the caller's lifetime. */
export function registerDragSource(life: LifetimeControls, initial: DragSourceSpec): DragSourceHandle {
    validateSource(initial);
    const doc = initial.element.ownerDocument;
    const service = acquireService(doc);
    const scope = life.child('drag-source');
    const reg: SourceReg = { kind: 'source', spec: initial, life, alive: true };
    const originals = new Map<HTMLElement, string | null>();
    const descriptions = new Map<HTMLElement, string | null>();
    let bind: Scope | null = null;
    let last = { x: Number.NaN, y: Number.NaN };

    const remember = (el: HTMLElement): void => {
        if (!originals.has(el)) originals.set(el, el.getAttribute('draggable'));
        if (!descriptions.has(el)) descriptions.set(el, el.getAttribute('aria-description'));
    };
    const pointerElement = (spec: DragSourceSpec): HTMLElement => (spec.pointerSource === 'affordance' && spec.affordance ? spec.affordance : spec.element);

    const project = (spec: DragSourceSpec): void => {
        const owner = pointerElement(spec);
        for (const el of [spec.element, spec.affordance].filter((x): x is HTMLElement => !!x)) {
            remember(el);
            if (el !== owner) life.attr(el, 'draggable', originals.get(el) ?? null);
        }
        remember(owner);
        life.attr(owner, 'draggable', spec.disabled ? 'false' : 'true');
        const messages = messagesOf(spec);
        const idle = spec.disabled ? null : messages[spec.startKeys === 'Alt+Enter' && !spec.affordance ? 'dragDescriptionKeyboardAlt' : 'dragDescriptionKeyboard'];
        const describe = spec.affordance ?? spec.element;
        if (service.owner.snapshot.state === 'idle' || service.owner.snapshot.context.session?.source !== reg) life.attr(describe, 'aria-description', idle);
    };

    const startFor = (x: number, y: number, event?: Event): StartInfo => startInfo(reg.spec, x, y, event);
    const detailFor = (start: StartInfo, modality: DragModality): DragStartDetail => {
        const detail: DragStartDetail = { x: start.x, y: start.y, modality, keys: start.keys };
        if (start.originalEvent) detail.originalEvent = start.originalEvent;
        return detail;
    };
    /** Build the start snapshot and run the host's veto. Null means vetoed. */
    const tryStart = (modality: DragModality, x: number, y: number, event?: Event): StartInfo | null => {
        const start = startFor(x, y, event);
        return reg.spec.onDragStart?.(detailFor(start, modality)) === false ? null : start;
    };

    const matchesStart = (e: KeyboardEvent): boolean => {
        if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey) return false;
        return reg.spec.startKeys === 'Alt+Enter' ? e.altKey : !e.altKey;
    };

    const install = (spec: DragSourceSpec): void => {
        bind?.destroy();
        const b = scope.child('bind');
        bind = b;
        const send = (event: SEvent): void => {
            service.owner.send(event);
        };
        // Whether the next click was produced by Enter or Space on the source or its affordance (key down marks it; the mark
        // outlives the release only until the next task, which is after the click a Space release produces).
        let keyClick = false;
        const takeKeyClick = (): boolean => {
            const was = keyClick;
            keyClick = false;
            return was;
        };
        for (const el of [spec.element, spec.affordance].filter((x): x is HTMLElement => !!x)) {
            b.listen(el, 'keydown', (raw) => {
                const k = (raw as KeyboardEvent).key;
                if (k === 'Enter' || k === ' ') keyClick = true;
            }, true);
            b.listen(el, 'keyup', () => {
                b.task(() => {
                    keyClick = false;
                });
            }, true);
        }
        const pointer = pointerElement(spec);
        b.listen(pointer, 'dragstart', (raw) => {
            const e = raw as DragEvent;
            if (e.defaultPrevented || reg.spec.disabled) return;
            const transfer = e.dataTransfer;
            if (!transfer) return;
            if (service.owner.snapshot.state !== 'idle') {
                e.preventDefault();
                return;
            }
            e.stopPropagation();
            const start = tryStart('pointer', e.clientX, e.clientY, e);
            if (!start) {
                e.preventDefault();
                return;
            }
            transfer.clearData?.();
            writeTransfer(transfer, start.items);
            transfer.effectAllowed = effectAllowedForOperations(start.allowed) as DataTransfer['effectAllowed'];
            const image = reg.spec.dragImage?.(start.items) ?? null;
            const rect = reg.spec.element.getBoundingClientRect();
            if (image) transfer.setDragImage(image.element, image.x ?? e.clientX - rect.x, image.y ?? e.clientY - rect.y);
            else if (reg.spec.pointerSource === 'affordance') transfer.setDragImage(reg.spec.element, e.clientX - rect.x, e.clientY - rect.y);
            last = { x: e.clientX, y: e.clientY };
            send({ type: 'NATIVE_START', reg, start });
        });
        b.listen(pointer, 'drag', (raw) => {
            const e = raw as DragEvent;
            const session = service.owner.snapshot.context.session;
            if (session?.source !== reg || (e.clientX === last.x && e.clientY === last.y)) return;
            last = { x: e.clientX, y: e.clientY };
            reg.spec.onDragMove?.({ x: e.clientX, y: e.clientY, modality: 'pointer', keys: session.start.keys, originalEvent: e });
        });
        b.listen(pointer, 'dragend', (raw) => {
            const e = raw as DragEvent;
            const session = service.owner.snapshot.context.session;
            if (session?.source !== reg) return;
            e.stopPropagation();
            send({ type: 'NATIVE_END', reg, x: e.clientX, y: e.clientY, dropEffect: e.dataTransfer?.dropEffect ?? 'none' });
        });
        if (spec.affordance) {
            b.listen(spec.affordance, 'click', (raw) => {
                const e = raw as MouseEvent;
                if (!isVirtualClick(e) || reg.spec.disabled) return;
                e.preventDefault();
                e.stopPropagation();
                const point = elementCentre(reg.spec.element);
                // A click that Enter or Space produced is keyboard interaction (source useDrag: keyboard presses start a keyboard drag);
                // only a click with no key behind it is virtual.
                const modality = takeKeyClick() ? 'keyboard' : 'virtual';
                const start = service.owner.snapshot.state === 'idle' ? tryStart(modality, point.x, point.y, e) : null;
                send({ type: 'CLICK_SOURCE', reg, virtual: true, modality, start });
            });
            return;
        }
        b.listen(spec.element, 'keydown', (raw) => {
            const e = raw as KeyboardEvent;
            if (e.target !== reg.spec.element || reg.spec.disabled) return;
            const match = matchesStart(e);
            if (match) {
                e.preventDefault();
                e.stopPropagation();
            }
            send({ type: 'KEY_DOWN_SOURCE', reg, match });
        });
        b.listen(spec.element, 'keyup', (raw) => {
            const e = raw as KeyboardEvent;
            if (e.target !== reg.spec.element || !matchesStart(e)) return;
            e.preventDefault();
            e.stopPropagation();
            const pending = service.owner.snapshot.context.pending === reg;
            const point = elementCentre(reg.spec.element);
            send({ type: 'KEY_UP_SOURCE', reg, start: pending ? tryStart('keyboard', point.x, point.y, e) : null });
        });
        b.listen(spec.element, 'click', (raw) => {
            const e = raw as MouseEvent;
            if (!isVirtualClick(e) || reg.spec.disabled || service.owner.snapshot.state !== 'idle') return;
            e.preventDefault();
            e.stopPropagation();
            const point = elementCentre(reg.spec.element);
            const modality = takeKeyClick() ? 'keyboard' : 'virtual';
            send({ type: 'CLICK_SOURCE', reg, virtual: true, modality, start: tryStart(modality, point.x, point.y, e) });
        });
    };

    install(initial);
    project(initial);
    service.owner.send({ type: 'SOURCE_ADDED', reg });
    let destroyed = false;
    const destroy = (): void => {
        if (destroyed) return;
        destroyed = true;
        service.owner.send({ type: 'SOURCE_REMOVED', reg });
        reg.alive = false;
        bind?.destroy();
        for (const [el, original] of originals) life.attr(el, 'draggable', original);
        for (const [el, original] of descriptions) life.attr(el, 'aria-description', original);
        scope.destroy();
        releaseServiceRef(service);
    };
    life.defer(destroy);
    return {
        update(spec) {
            if (destroyed) return;
            validateSource(spec);
            const previous = reg.spec;
            reg.spec = spec;
            // Listeners read reg.spec when they run; reinstall only when the elements they listen on change,
            // so an update cannot drop a keyboard start in progress (found by listbox, decision D-053).
            if (spec.element !== previous.element || pointerElement(spec) !== pointerElement(previous)) install(spec);
            project(spec);
            service.owner.send({ type: 'SOURCE_UPDATED', reg });
        },
        refresh() {
            if (destroyed) return;
            project(reg.spec);
        },
        destroy,
        start(modality = 'keyboard') {
            if (destroyed) return false;
            const point = elementCentre(reg.spec.element);
            const idle = service.owner.snapshot.state === 'idle';
            const start = idle ? tryStart(modality, point.x, point.y) : null;
            const result = service.owner.send({ type: 'START_API', reg, modality, start, sample: EMPTY_SAMPLE });
            return result.kind === 'accepted';
        },
    };
}

/** A standalone drag source with its own lifetime (writes `data-ui-root` on `element`). */
export function attachDragSource(element: HTMLElement, spec: Omit<DragSourceSpec, 'element'>): DragSourceHandle {
    const life = lifetime(element, 'drag-source');
    let handle: DragSourceHandle;
    try {
        handle = registerDragSource(life, { ...spec, element });
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    return {
        update: (next) => handle.update(next),
        refresh: () => handle.refresh(),
        start: (modality) => handle.start(modality),
        destroy() {
            handle.destroy();
            life.destroy();
        },
    };
}

// ---------------------------------------------------------------------------
// 9. The drop target binder
// ---------------------------------------------------------------------------

type TState = 'idle' | 'targeted' | 'destroyed';
interface TContext {
    spec: DropTargetSpec;
    over: readonly Element[];
    target: DropTarget | null;
    operation: DropOperation;
    modality: DropModality;
    x: number;
    y: number;
    generation: number;
}
type TEvent =
    | { type: 'UPDATE'; spec: DropTargetSpec }
    | { type: 'DRAG_ENTER'; el: Element; x: number; y: number; operation: DropOperation; target: DropTarget | null; event: Event }
    | { type: 'DRAG_OVER'; el: Element; x: number; y: number; operation: DropOperation; target: DropTarget | null; event: Event }
    | { type: 'DRAG_LEAVE'; el: Element; relatedInside: boolean; remaining: readonly Element[]; event: Event }
    | { type: 'DROP'; items: DropItem[]; x: number; y: number; operation: DropOperation; target: DropTarget | null; internal: { isInternal: boolean; keys: ReadonlySet<string> | null }; event: Event }
    | { type: 'KEYBOARD_ENTER'; target: DropTarget; operation: DropOperation; point: DropPoint }
    | { type: 'KEYBOARD_EXIT'; reason: DropExitReason }
    | { type: 'KEYBOARD_ACTIVATE' }
    | { type: 'KEYBOARD_DROP'; items: DropItem[]; operation: DropOperation; target: DropTarget; point: DropPoint; reason: DropReason; internal: { isInternal: boolean; keys: ReadonlySet<string> | null } }
    | { type: 'ACTIVATE_TIMER'; generation: number }
    | { type: 'DESTROY' };
type Live = Exclude<DropOperation, 'cancel'>;
type TEffect =
    | { type: 'project'; target: DropTarget | null }
    | { type: 'enter'; target: DropTarget; operation: Live; modality: DropModality; x: number; y: number; event?: Event }
    | { type: 'move'; target: DropTarget; operation: Live; modality: DropModality; x: number; y: number; event?: Event }
    | { type: 'exit'; target: DropTarget; reason: DropExitReason; modality: DropModality; x: number; y: number; event?: Event }
    | { type: 'activate'; target: DropTarget; modality: DropModality; x: number; y: number }
    | { type: 'startTimer'; generation: number; delay: number }
    | { type: 'stopTimer' }
    | { type: 'session'; target: DropTarget | null; operation: DropOperation }
    | { type: 'deliver'; request: DropRequest; native: boolean }
    | { type: 'release' };

const idleContext = (context: TContext, over: readonly Element[]): TContext => ({ ...context, over, target: null, operation: 'cancel' });

function targetedEntry(s: Step<TState, TContext, TEffect>['snapshot'], over: readonly Element[], e: { x: number; y: number; operation: DropOperation; target: DropTarget; event?: Event }, modality: DropModality): Step<TState, TContext, TEffect> {
    const generation = s.context.generation + 1;
    const operation = e.operation as Live;
    const effects: TEffect[] = [
        { type: 'project', target: e.target },
        { type: 'enter', target: e.target, operation, modality, x: e.x, y: e.y, ...(e.event ? { event: e.event } : {}) },
        { type: 'startTimer', generation, delay: activateDelay(s.context.spec) },
    ];
    if (modality === 'pointer') effects.push({ type: 'session', target: e.target, operation });
    return accept('targeted', { ...s.context, over, target: e.target, operation, modality, x: e.x, y: e.y, generation }, ...effects);
}

function leaveEffects(c: TContext, reason: DropExitReason, event?: Event): TEffect[] {
    const effects: TEffect[] = [];
    if (c.target) effects.push({ type: 'exit', target: c.target, reason, modality: c.modality, x: c.x, y: c.y, ...(event ? { event } : {}) });
    effects.push({ type: 'project', target: null }, { type: 'stopTimer' });
    if (c.modality === 'pointer') effects.push({ type: 'session', target: null, operation: 'cancel' });
    return effects;
}

const targetMachine = defineMachine<TState, TContext, TEvent, TEffect>({
    id: 'dnd-target',
    states: ['idle', 'targeted', 'destroyed'],
    any: {
        UPDATE: (s, e) => {
            if (s.state === 'targeted' && e.spec.disabled)
                return accept('idle', { ...idleContext(s.context, []), spec: e.spec }, ...leaveEffects(s.context, 'disabled'));
            return accept(s.state, { ...s.context, spec: e.spec });
        },
        DESTROY: (s) => accept('destroyed', { ...idleContext(s.context, []) }, { type: 'stopTimer' }, { type: 'project', target: null }, { type: 'release' }),
    },
    on: {
        idle: {
            DRAG_ENTER: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                if (e.operation === 'cancel' || !e.target) return accept('idle', { ...s.context, over: [...s.context.over, e.el] });
                return targetedEntry(s, [e.el], { ...e, target: e.target }, 'pointer');
            },
            DRAG_OVER: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                const over = s.context.over.includes(e.el) ? s.context.over : [...s.context.over, e.el];
                if (e.operation === 'cancel' || !e.target) return accept('idle', { ...s.context, over });
                return targetedEntry(s, over, { ...e, target: e.target }, 'pointer');
            },
            DRAG_LEAVE: (s, e) => accept('idle', { ...s.context, over: e.remaining }),
            DROP: (s) => accept('idle', { ...s.context, over: [] }),
            KEYBOARD_ENTER: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                return targetedEntry(s, [], { x: e.point.x, y: e.point.y, operation: e.operation, target: e.target }, 'keyboard');
            },
        },
        targeted: {
            DRAG_ENTER: (s, e) =>
                accept('targeted', { ...s.context, over: s.context.over.includes(e.el) ? s.context.over : [...s.context.over, e.el] }),
            DRAG_OVER: (s, e) => {
                const c = s.context;
                const over = c.over.includes(e.el) ? c.over : [...c.over, e.el];
                if (e.operation === 'cancel' || !e.target)
                    return accept('idle', idleContext({ ...c, over }, over), ...leaveEffects(c, 'ineligible', e.event));
                if (!sameDropTarget(c.target, e.target)) {
                    const generation = c.generation + 1;
                    const operation = e.operation as Live;
                    return accept('targeted', { ...c, over, target: e.target, operation, x: e.x, y: e.y, generation },
                        ...(c.target ? [{ type: 'exit', target: c.target, reason: 'target-changed', modality: 'pointer', x: c.x, y: c.y, event: e.event } as TEffect] : []),
                        { type: 'project', target: e.target },
                        { type: 'enter', target: e.target, operation, modality: 'pointer', x: e.x, y: e.y, event: e.event },
                        { type: 'startTimer', generation, delay: activateDelay(c.spec) },
                        { type: 'session', target: e.target, operation },
                    );
                }
                const moved = e.x !== c.x || e.y !== c.y;
                if (!moved && e.operation === c.operation) return ignore(s, 'unchanged');
                const generation = moved ? c.generation + 1 : c.generation;
                const operation = e.operation as Live;
                return accept('targeted', { ...c, over, operation, x: e.x, y: e.y, generation },
                    ...(moved
                        ? ([
                              { type: 'move', target: e.target, operation, modality: 'pointer', x: e.x, y: e.y, event: e.event },
                              { type: 'startTimer', generation, delay: activateDelay(c.spec) },
                          ] as TEffect[])
                        : []),
                    { type: 'session', target: e.target, operation },
                );
            },
            DRAG_LEAVE: (s, e) => {
                if (e.remaining.length > 0 || e.relatedInside) return accept('targeted', { ...s.context, over: e.remaining });
                return accept('idle', idleContext(s.context, []), ...leaveEffects(s.context, 'leave', e.event));
            },
            DROP: (s, e) => {
                const c = s.context;
                if (e.operation === 'cancel' || !e.target)
                    return accept('idle', idleContext(c, []), ...leaveEffects(c, 'ineligible', e.event));
                const target = e.target;
                const request: DropRequest = {
                    value: e.items,
                    reason: 'drop',
                    dropOperation: e.operation as Live,
                    target,
                    x: e.x,
                    y: e.y,
                    isInternal: e.internal.isInternal,
                    keys: e.internal.keys,
                    originalEvent: e.event,
                };
                return accept('idle', idleContext(c, []),
                    { type: 'deliver', request, native: true },
                    { type: 'exit', target, reason: 'drop', modality: 'pointer', x: e.x, y: e.y, event: e.event },
                    { type: 'project', target: null },
                    { type: 'stopTimer' },
                );
            },
            KEYBOARD_ENTER: (s, e) => {
                const c = s.context;
                if (sameDropTarget(c.target, e.target)) return ignore(s, 'already targeted');
                const generation = c.generation + 1;
                const operation = e.operation as Live;
                return accept('targeted', { ...c, over: [], target: e.target, operation, modality: 'keyboard', x: e.point.x, y: e.point.y, generation },
                    ...(c.target ? [{ type: 'exit', target: c.target, reason: 'target-changed', modality: c.modality, x: c.x, y: c.y } as TEffect] : []),
                    { type: 'project', target: e.target },
                    { type: 'enter', target: e.target, operation, modality: 'keyboard', x: e.point.x, y: e.point.y },
                    { type: 'startTimer', generation, delay: activateDelay(c.spec) },
                );
            },
            KEYBOARD_EXIT: (s, e) => accept('idle', idleContext(s.context, []), ...leaveEffects(s.context, e.reason)),
            KEYBOARD_ACTIVATE: (s) =>
                s.context.target
                    ? accept('targeted', s.context, { type: 'activate', target: s.context.target, modality: s.context.modality, x: s.context.x, y: s.context.y })
                    : ignore(s, 'no target'),
            KEYBOARD_DROP: (s, e) => {
                const request: DropRequest = {
                    value: e.items,
                    reason: e.reason,
                    dropOperation: e.operation as Live,
                    target: e.target,
                    x: e.point.x,
                    y: e.point.y,
                    isInternal: e.internal.isInternal,
                    keys: e.internal.keys,
                };
                return accept('targeted', s.context, { type: 'deliver', request, native: false });
            },
            ACTIVATE_TIMER: (s, e) =>
                e.generation === s.context.generation && s.context.target
                    ? accept('targeted', s.context, { type: 'activate', target: s.context.target, modality: s.context.modality, x: s.context.x, y: s.context.y })
                    : ignore(s, 'stale timer'),
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

function validateTarget(spec: DropTargetSpec): void {
    if (!spec.element) throw new TypeError('A drop target needs an element');
    validateAcceptedTypes(spec.acceptedDragTypes);
}

/** Embed a drop target in the caller's lifetime. */
export function registerDropTarget(life: LifetimeControls, initial: DropTargetSpec): DropTargetHandle {
    validateTarget(initial);
    const doc = initial.element.ownerDocument;
    const service = acquireService(doc);
    const scope = life.child('drop-target');
    let projected: HTMLElement | null = null;
    let cancelTimer: () => void = () => undefined;
    let bind: Scope | null = null;

    const reg = { kind: 'target', spec: initial, life, alive: true, verdict: true } as TargetReg;
    const spec = (): DropTargetSpec => reg.spec;

    const projectTarget = (target: DropTarget | null): void => {
        const el = target ? (target.type === 'root' ? spec().element : (spec().collection?.reveal(target) ?? null)) : null;
        if (projected && projected !== el) projectExtension(life, projected, 'data-ui-drop-target', null);
        projected = el;
        if (el && target) projectExtension(life, el, 'data-ui-drop-target', target.type === 'root' ? 'root' : target.dropPosition);
    };

    const owner = createOwner(
        targetMachine,
        { state: 'idle', context: { spec: initial, over: [], target: null, operation: 'cancel', modality: 'pointer', x: 0, y: 0, generation: 0 } },
        {
            owner: 'dnd-target',
            run(effect, self) {
                switch (effect.type) {
                    case 'project':
                        projectTarget(effect.target);
                        return;
                    case 'enter':
                    case 'move': {
                        const detail: DropEnterDetail = { x: effect.x, y: effect.y, target: effect.target, dropOperation: effect.operation, modality: effect.modality };
                        if (effect.event) detail.originalEvent = effect.event;
                        if (effect.type === 'enter') spec().onDropEnter?.(detail);
                        else spec().onDropMove?.(detail);
                        return;
                    }
                    case 'exit': {
                        const detail: DropExitDetail = { x: effect.x, y: effect.y, target: effect.target, modality: effect.modality, reason: effect.reason };
                        if (effect.event) detail.originalEvent = effect.event;
                        spec().onDropExit?.(detail);
                        return;
                    }
                    case 'activate': {
                        spec().onDropActivate?.({ x: effect.x, y: effect.y, target: effect.target, modality: effect.modality });
                        return;
                    }
                    case 'startTimer':
                        cancelTimer();
                        cancelTimer = scope.timeout(() => self.send({ type: 'ACTIVATE_TIMER', generation: effect.generation }), effect.delay);
                        return;
                    case 'stopTimer':
                        cancelTimer();
                        return;
                    case 'session':
                        service.owner.send({ type: 'NATIVE_TARGET', reg, target: effect.target, operation: effect.operation });
                        return;
                    case 'deliver': {
                        const result = spec().onDrop ? spec().onDrop?.(effect.request) : false;
                        reg.verdict = result !== false;
                        if (effect.native)
                            service.owner.send({ type: 'NATIVE_DROP', reg, verdict: reg.verdict, operation: effect.request.dropOperation, target: effect.request.target });
                        return;
                    }
                    case 'release':
                        cancelTimer();
                        return;
                }
            },
        },
    );
    reg.owner = owner;

    const observe = (e: DragEvent, transfer: DataTransfer): { x: number; y: number; operation: DropOperation; target: DropTarget | null } => {
        const s = spec();
        const view = viewOf(s.element);
        const apple = isApplePlatform(view);
        const types = dragTypesFromTransfer(transfer);
        const session = service.owner.snapshot.context.session;
        let allowed = operationsForEffectAllowed(transfer.effectAllowed);
        if (session?.mode === 'native') allowed = allowed.filter((operation) => session.start.allowed.includes(operation));
        allowed = narrowByModifiers(allowed, { alt: e.altKey, ctrl: e.ctrlKey && !(apple && isIPad(view)), meta: e.metaKey, shift: e.shiftKey }, apple);
        const rect = s.element.getBoundingClientRect();
        const delegate = s.collection;
        const target: DropTarget | null = delegate
            ? delegate.targetAtPoint(e.clientX, e.clientY, (candidate) => evaluate(reg, candidate, types, allowed) !== 'cancel')
            : { type: 'root' };
        const operation = target ? evaluate(reg, target, types, allowed) : 'cancel';
        return { x: e.clientX - rect.x, y: e.clientY - rect.y, operation, target };
    };

    const install = (): void => {
        bind?.destroy();
        const b = scope.child('bind');
        bind = b;
        const el = spec().element;
        const enterOrOver = (type: 'DRAG_ENTER' | 'DRAG_OVER') => (raw: Event) => {
            const e = raw as DragEvent;
            const transfer = e.dataTransfer;
            if (!transfer || spec().disabled) return;
            const seen = observe(e, transfer);
            if (seen.operation !== 'cancel' && seen.target) {
                e.preventDefault();
                e.stopPropagation();
                transfer.dropEffect = dropEffectFor(seen.operation);
            }
            owner.send({ type, el: e.target as Element, x: seen.x, y: seen.y, operation: seen.operation, target: seen.target, event: e });
        };
        b.listen(el, 'dragenter', enterOrOver('DRAG_ENTER'));
        b.listen(el, 'dragover', enterOrOver('DRAG_OVER'));
        b.listen(el, 'dragleave', (raw) => {
            const e = raw as DragEvent;
            if (spec().disabled) return;
            const { state, context } = owner.snapshot;
            if (state === 'idle' && context.over.length === 0) return;
            if (state === 'targeted') {
                e.preventDefault();
                e.stopPropagation();
            }
            const leaving = e.target as Element;
            const related = e.relatedTarget as Node | null;
            owner.send({
                type: 'DRAG_LEAVE',
                el: leaving,
                relatedInside: !!related && el.contains(related),
                remaining: [...context.over.filter((candidate) => candidate !== leaving && el.contains(candidate)), ...(related && el.contains(related) && related.nodeType === 1 ? [related as Element] : [])],
                event: e,
            });
        });
        b.listen(el, 'drop', (raw) => {
            const e = raw as DragEvent;
            const transfer = e.dataTransfer;
            if (!transfer || spec().disabled) return;
            const wasTargeted = owner.snapshot.state === 'targeted';
            const seen = observe(e, transfer);
            const eligible = seen.operation !== 'cancel' && !!seen.target;
            if (!eligible && !wasTargeted) {
                owner.send({ type: 'DROP', items: [], x: seen.x, y: seen.y, operation: 'cancel', target: null, internal: { isInternal: false, keys: null }, event: e });
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            const session = service.owner.snapshot.context.session;
            const isInternal = !!session && session.mode === 'native' && !!session.source.spec.collection && session.source.spec.collection === el;
            owner.send({
                type: 'DROP',
                items: eligible ? readTransfer(transfer) : [],
                x: seen.x,
                y: seen.y,
                operation: seen.operation,
                target: seen.target,
                internal: { isInternal, keys: isInternal && session ? session.start.keys : null },
                event: e,
            });
        });
    };

    install();
    service.owner.send({ type: 'TARGET_ADDED', reg });
    let destroyed = false;
    const destroy = (): void => {
        if (destroyed) return;
        destroyed = true;
        owner.send({ type: 'DESTROY' });
        service.owner.send({ type: 'TARGET_REMOVED', reg });
        reg.alive = false;
        bind?.destroy();
        scope.destroy();
        owner.stop();
        releaseServiceRef(service);
    };
    life.defer(destroy);
    return {
        update(next) {
            if (destroyed) return;
            validateTarget(next);
            reg.spec = next;
            owner.send({ type: 'UPDATE', spec: next });
            install();
            service.owner.send({ type: 'TARGET_UPDATED', reg });
        },
        refresh() {
            if (destroyed) return;
            service.owner.send({ type: 'TARGET_UPDATED', reg });
        },
        destroy,
        get target() {
            return owner.snapshot.context.target;
        },
    };
}

/** A standalone drop target with its own lifetime (writes `data-ui-root` on `element`). */
export function attachDropTarget(element: HTMLElement, spec: Omit<DropTargetSpec, 'element'>): DropTargetHandle {
    const life = lifetime(element, 'drop-target');
    let handle: DropTargetHandle;
    try {
        handle = registerDropTarget(life, { ...spec, element });
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
    return {
        update: (next) => handle.update(next),
        refresh: () => handle.refresh(),
        get target() {
            return handle.target;
        },
        destroy() {
            handle.destroy();
            life.destroy();
        },
    };
}

// ---------------------------------------------------------------------------
// 10. The clipboard binder
// ---------------------------------------------------------------------------

export interface ClipboardSpec {
    element: HTMLElement;
    disabled?: boolean;
    allowEditable?: boolean;
    getItems?(details: { action: 'copy' | 'cut' }): readonly DragItem[];
    onCopy?(): void;
    onCut?(): void;
    onPaste?(items: readonly DropItem[], event: ClipboardEvent): boolean | void;
}

type CState = 'idle' | 'destroyed';
interface CContext {
    spec: ClipboardSpec;
}
type CEvent =
    | { type: 'COPY'; editable: boolean }
    | { type: 'CUT'; editable: boolean }
    | { type: 'PASTE'; editable: boolean }
    | { type: 'UPDATE'; spec: ClipboardSpec }
    | { type: 'DESTROY' };
type CEffect = { type: 'copy' } | { type: 'cut' } | { type: 'paste' } | { type: 'release' };

function editableTarget(target: EventTarget | null, boundary: HTMLElement): boolean {
    for (let node = target as Element | null; node && node !== boundary.parentElement; node = node.parentElement) {
        if (node instanceof (boundary.ownerDocument.defaultView as Window & typeof globalThis).HTMLElement) {
            if (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName)) return true;
        }
        if (node === boundary) break;
    }
    return false;
}

const clipboardMachine = defineMachine<CState, CContext, CEvent, CEffect>({
    id: 'dnd-clipboard',
    states: ['idle', 'destroyed'],
    any: {
        UPDATE: (s, e) => accept(s.state, { spec: e.spec }),
        DESTROY: (s) => accept('destroyed', s.context, { type: 'release' }),
    },
    on: {
        idle: {
            COPY: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                if (e.editable && !s.context.spec.allowEditable) return ignore(s, 'editable target');
                return s.context.spec.getItems ? accept('idle', s.context, { type: 'copy' }) : ignore(s, 'no items to copy');
            },
            CUT: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                if (e.editable && !s.context.spec.allowEditable) return ignore(s, 'editable target');
                return s.context.spec.getItems && s.context.spec.onCut ? accept('idle', s.context, { type: 'cut' }) : ignore(s, 'cut needs getItems and onCut');
            },
            PASTE: (s, e) => {
                if (s.context.spec.disabled) return ignore(s, 'disabled');
                if (e.editable && !s.context.spec.allowEditable) return ignore(s, 'editable target');
                return s.context.spec.onPaste ? accept('idle', s.context, { type: 'paste' }) : ignore(s, 'no paste handler');
            },
        },
        destroyed: {
            UPDATE: (s) => ignore(s, 'destroyed'),
            DESTROY: (s) => ignore(s, 'destroyed'),
        },
    },
});

/** Copy, cut and paste for the non-editable content of `spec.element`. Owned by the caller's lifetime. */
export function registerClipboard(life: LifetimeControls, initial: ClipboardSpec): Controller<ClipboardSpec> {
    const scope = life.child('clipboard');
    let current = initial;
    let pasteItems: readonly DropItem[] = [];
    let pasteEvent: ClipboardEvent | null = null;
    let handled = false;
    const owner = createOwner(clipboardMachine, { state: 'idle', context: { spec: initial } }, {
        owner: 'dnd-clipboard',
        run(effect, self) {
            const spec = self.snapshot.context.spec;
            const event = pasteEvent as ClipboardEvent;
            switch (effect.type) {
                case 'copy':
                case 'cut': {
                    if (!event.clipboardData) return;
                    writeTransfer(event.clipboardData, (spec.getItems as NonNullable<ClipboardSpec['getItems']>)({ action: effect.type }));
                    handled = true;
                    if (effect.type === 'copy') spec.onCopy?.();
                    else spec.onCut?.();
                    return;
                }
                case 'paste':
                    handled = spec.onPaste?.(pasteItems, event) !== false;
                    return;
                case 'release':
                    return;
            }
        },
    });
    const listen = (type: 'copy' | 'cut' | 'paste'): void => {
        scope.listen(initial.element, type, (raw) => {
            const e = raw as ClipboardEvent;
            pasteEvent = e;
            handled = false;
            const editable = editableTarget(e.target, initial.element);
            pasteItems = type === 'paste' && e.clipboardData ? readTransfer(e.clipboardData) : [];
            owner.send({ type: type === 'copy' ? 'COPY' : type === 'cut' ? 'CUT' : 'PASTE', editable });
            if (handled) e.preventDefault();
            pasteEvent = null;
        });
    };
    listen('copy');
    listen('cut');
    listen('paste');
    let destroyed = false;
    const destroy = (): void => {
        if (destroyed) return;
        destroyed = true;
        owner.send({ type: 'DESTROY' });
        scope.destroy();
        owner.stop();
    };
    life.defer(destroy);
    return {
        update(next) {
            if (destroyed) return;
            current = next;
            owner.send({ type: 'UPDATE', spec: current });
        },
        refresh() {},
        destroy,
    };
}

// ---------------------------------------------------------------------------
// 11. Drop routing for collections
// ---------------------------------------------------------------------------

export interface DropHandlers {
    onDrop?(request: DropRequest): void;
    onInsert?(request: DropRequest): void;
    onItemDrop?(request: DropRequest): void;
    onRootDrop?(request: DropRequest): void;
    onReorder?(request: DropRequest): void;
    onMove?(request: DropRequest): void;
}
export type DropRoute = 'drop' | 'reorder' | 'move' | 'insert' | 'itemDrop' | 'rootDrop';

/** Which handler a drop reaches. `null` means none can take it. */
export function routeDrop(request: DropRequest, handlers: DropHandlers, sameParent = true): DropRoute | null {
    if (handlers.onDrop) return 'drop';
    const target = request.target;
    const internal = request.isInternal && request.keys !== null && request.dropOperation === 'move';
    if (internal) {
        if (target.type === 'item' && target.dropPosition !== 'on' && handlers.onReorder && sameParent) return 'reorder';
        if (handlers.onMove) return 'move';
    }
    if (target.type === 'root') return handlers.onRootDrop ? 'rootDrop' : null;
    if (target.dropPosition === 'on') return handlers.onItemDrop ? 'itemDrop' : null;
    return handlers.onInsert ? 'insert' : null;
}

const HANDLER_FOR: Readonly<Record<DropRoute, keyof DropHandlers>> = {
    drop: 'onDrop',
    reorder: 'onReorder',
    move: 'onMove',
    insert: 'onInsert',
    itemDrop: 'onItemDrop',
    rootDrop: 'onRootDrop',
};

/** Call exactly the handler `routeDrop` selects. */
export function dispatchDrop(request: DropRequest, handlers: DropHandlers, sameParent = true): DropRoute | null {
    const route = routeDrop(request, handlers, sameParent);
    if (route) handlers[HANDLER_FOR[route]]?.(request);
    return route;
}
