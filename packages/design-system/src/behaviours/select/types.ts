/**
 * Public types of the Select behaviour (contract `select`, revision 1).
 * Type-only: importing this file has no effect at run time.
 */
import type { Controller } from '../../internal/controller';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';
import type { ListBoxMessages } from '../listbox';
import type { PopoverOptions } from '../popover';

export type { ValidateResult, ValidationBehavior, ValidationResult };

export type SelectionMode = 'single' | 'multiple';
/** A supplied key. Numbers are coerced with `String(n)`; the empty string is invalid. */
export type SelectKeyInput = string | number;
/** What a host may supply as a value. Normalised by `normaliseValue`. */
export type SelectValueInput = SelectKeyInput | null | readonly SelectKeyInput[];
export type FocusStrategy = 'first' | 'last' | null;

export type ValueReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'typeahead' | 'autofill' | 'reset';

export interface SelectValueRequest {
    /** Single: the key or null. Multiple: keys in collection order, then keys that have no item in their previous order. */
    readonly value: string | null | string[];
    readonly reason: ValueReason;
    readonly originalEvent?: Event;
}

export interface SelectValueChange {
    readonly value: string | null | string[];
    readonly reason: ValueReason;
}

export interface SelectOpenRequest {
    readonly value: boolean;
    readonly reason: 'trigger' | 'command' | 'native';
    readonly originalEvent?: Event;
}

export interface SelectedItem {
    readonly key: string;
    readonly label: string;
    readonly element: HTMLElement;
}

export interface SelectViewDescriptor {
    readonly value: HTMLElement;
    readonly selected: readonly SelectedItem[];
    readonly selectedText: string;
    readonly isPlaceholder: boolean;
}

export type ViewReason = 'attach' | 'value' | 'collection' | 'options' | 'refresh';

export interface SelectViewChange {
    readonly view: SelectViewDescriptor;
    readonly revision: number;
    readonly reason: ViewReason;
}

/** The popover settings Select forwards unchanged. */
export type SelectPopoverOptions = Pick<
    PopoverOptions,
    | 'placement'
    | 'offset'
    | 'crossOffset'
    | 'containerPadding'
    | 'shouldFlip'
    | 'maxHeight'
    | 'boundaryElement'
    | 'shouldUpdatePosition'
    | 'skipAnimation'
>;

export interface SelectOptions {
    selectionMode?: SelectionMode;
    /** Controlled when not `undefined` at the first attachment. */
    value?: SelectValueInput;
    defaultValue?: SelectValueInput;
    /** Deprecated source aliases of `value` and `defaultValue` (single mode only). */
    selectedKey?: SelectKeyInput | null;
    defaultSelectedKey?: SelectKeyInput | null;
    disabledKeys?: Iterable<SelectKeyInput>;
    disabled?: boolean;
    required?: boolean;
    /** Controlled invalid state. `undefined` is not controlled. */
    invalid?: boolean;
    validate?: (value: string | readonly string[]) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    name?: string;
    form?: string;
    autoComplete?: string;
    placeholder?: string;
    shouldCloseOnSelect?: boolean;
    allowsEmptyCollection?: boolean;
    /** Host open intent. Defined at the first attachment selects controlled intent. */
    open?: boolean;
    defaultOpen?: boolean;
    autoFocus?: boolean;
    loading?: boolean;
    scrollOffset?: number;
    popover?: SelectPopoverOptions;
    messages?: Partial<ListBoxMessages>;
    /** Internal: carried by the element across reconnects. Not documented API. */
    restoredValue?: readonly string[];
    /** Internal: the reset baseline carried by the element across reconnects. */
    restoredBaseline?: readonly string[];
    onValueRequest?: (request: SelectValueRequest) => boolean | void;
    onValueChange?: (change: SelectValueChange) => void;
    onOpenRequest?: (request: SelectOpenRequest) => boolean | void;
    onOpenChange?: (open: boolean) => void;
    onLoadMore?: (detail: { reason: 'sentinel' }) => void;
    onViewChange?: (change: SelectViewChange) => void;
}

export interface SelectHandle extends Controller<SelectOptions> {
    refresh: (argument?: { viewRevision?: number }) => void;
    show: (focus?: FocusStrategy) => void;
    hide: () => void;
    toggle: (focus?: FocusStrategy) => void;
    focus: (options?: FocusOptions) => void;
    readonly value: string | null | string[];
    readonly isOpen: boolean;
    readonly isEmpty: boolean;
    readonly selectedText: string;
    validation: () => ValidationResult;
}
