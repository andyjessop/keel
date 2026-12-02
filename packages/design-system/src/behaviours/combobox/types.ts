/**
 * Public types of the ComboBox behaviour (contract `combobox`, revision 1).
 * Type-only: importing this file has no effect at run time.
 */
import type { Controller } from '../../internal/controller';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';
import type { ListBoxMessages } from '../listbox';
import type { PopoverOptions } from '../popover';

export type { ValidateResult, ValidationBehavior, ValidationResult };

export type SelectionMode = 'single' | 'multiple';
export type ComboBoxKeyInput = string | number;
export type ComboBoxValueInput = ComboBoxKeyInput | null | readonly ComboBoxKeyInput[];
export type MenuTrigger = 'input' | 'focus' | 'manual';
export type FocusStrategy = 'first' | 'last' | null;
export type FilterMode = 'host' | 'contains';
export type FormValueMode = 'key' | 'text';
export type ResultState = 'none' | 'success' | 'error' | 'cancelled';

export type ValueReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'clear' | 'custom' | 'remove' | 'reset';
export type InputReason = 'input' | 'composition' | 'select' | 'blur' | 'commit' | 'escape' | 'clear' | 'reset';

export interface ComboBoxValueRequest {
    /** Single: the key or null. Multiple: keys in collection order, then keys without an item in their previous order. */
    readonly value: string | null | string[];
    readonly reason: ValueReason;
    /** Single: the label of the proposed key, `''` for null or unknown. Multiple: `''`. */
    readonly label: string;
    /** Reason `remove`: the removed key. */
    readonly key?: string;
    readonly originalEvent?: Event;
}
export interface ComboBoxValueChange {
    readonly value: string | null | string[];
    readonly reason: ValueReason;
}
export interface ComboBoxInputRequest {
    readonly value: string;
    readonly reason: InputReason;
    readonly inputType?: string;
    readonly originalEvent?: Event;
}
export interface ComboBoxValidationValue {
    readonly value: string | null | string[];
    readonly inputValue: string;
    readonly selectedKey: string | null;
}

export interface SelectedItem {
    readonly key: string;
    readonly label: string;
    readonly element: HTMLElement | null;
}
export interface ComboBoxViewDescriptor {
    readonly value: HTMLElement;
    readonly selected: readonly SelectedItem[];
    readonly selectedText: string;
    readonly isPlaceholder: boolean;
}
export type ViewReason = 'attach' | 'value' | 'collection' | 'options' | 'refresh';
export interface ComboBoxViewChange {
    readonly view: ComboBoxViewDescriptor;
    readonly revision: number;
    readonly reason: ViewReason;
}

export type ComboBoxPopoverOptions = Pick<
    PopoverOptions,
    'placement' | 'offset' | 'crossOffset' | 'containerPadding' | 'shouldFlip' | 'maxHeight' | 'boundaryElement' | 'shouldUpdatePosition' | 'skipAnimation'
>;

export interface ComboBoxMessages extends ListBoxMessages {
    buttonLabel: string;
    listboxLabel: string;
    countAnnouncement: string;
    selectedAnnouncement: string;
    focusAnnouncement: string;
}

export interface ComboBoxOptions {
    selectionMode?: SelectionMode;
    value?: ComboBoxValueInput;
    defaultValue?: ComboBoxValueInput;
    selectedKey?: ComboBoxKeyInput | null;
    defaultSelectedKey?: ComboBoxKeyInput | null;
    inputValue?: string;
    defaultInputValue?: string;
    disabledKeys?: Iterable<ComboBoxKeyInput>;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    validate?: (value: ComboBoxValidationValue) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    name?: string;
    form?: string;
    formValue?: FormValueMode;
    allowsCustomValue?: boolean;
    allowsEmptyCollection?: boolean;
    menuTrigger?: MenuTrigger;
    filter?: FilterMode;
    defaultFilter?: (textValue: string, inputValue: string) => boolean;
    shouldFocusWrap?: boolean;
    autoFocus?: boolean;
    valuePlaceholder?: string;
    loading?: boolean;
    stale?: boolean;
    result?: ResultState;
    scrollOffset?: number;
    popover?: ComboBoxPopoverOptions;
    messages?: Partial<ComboBoxMessages>;
    /** Internal: carried by the element across reconnects. */
    restoredValue?: readonly string[];
    restoredBaseline?: readonly string[];
    restoredInputValue?: string;
    onValueRequest?: (request: ComboBoxValueRequest) => boolean | void;
    onValueChange?: (change: ComboBoxValueChange) => void;
    onInputRequest?: (request: ComboBoxInputRequest) => boolean | void;
    onOpenChange?: (open: boolean, trigger?: MenuTrigger) => void;
    onLoadMore?: (detail: { reason: 'sentinel' }) => void;
    onViewChange?: (change: ComboBoxViewChange) => void;
}

export interface ComboBoxHandle extends Controller<ComboBoxOptions> {
    refresh: (argument?: { viewRevision?: number }) => void;
    show: (focus?: FocusStrategy) => void;
    hide: () => void;
    toggle: (focus?: FocusStrategy) => void;
    focus: (options?: FocusOptions) => void;
    clear: () => void;
    remove: (key: string) => void;
    readonly value: string | null | string[];
    readonly inputValue: string;
    readonly isOpen: boolean;
    readonly isEmpty: boolean;
    readonly selectedText: string;
    readonly composing: boolean;
    validation: () => ValidationResult;
}
