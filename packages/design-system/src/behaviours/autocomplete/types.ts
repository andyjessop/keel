/**
 * Public types of the Autocomplete behaviour (contract `autocomplete`, revision 1).
 * Type-only: importing this file has no effect at run time.
 *
 * Autocomplete binds a text input to a collection that stays rendered. It owns
 * the query and the filter; the collection (a ListBox) owns selection and
 * actions. Only the query is a value of this family.
 */
import type { Controller } from '../../internal/controller';
import type { ListBoxOptions } from '../listbox';

/**
 * Filter for one collection item. `textValue` is the item's text (its
 * `data-ui-text`, or its text content with whitespace collapsed), `inputValue`
 * is the accepted query, and `element` is the item itself.
 */
export type AutocompleteFilter = (textValue: string, inputValue: string, element: HTMLElement) => boolean;

/** Why a query changed. `input` is a typed edit; `composition` is the end of an IME composition. */
export type AutocompleteInputReason = 'input' | 'composition';

export interface AutocompleteInputRequest {
    /** The proposed query, exactly as the input now shows it. */
    readonly value: string;
    readonly reason: AutocompleteInputReason;
    /** The `inputType` of the native event that proposed it, such as `insertText`. */
    readonly inputType: string;
    readonly originalEvent?: Event;
}

/** The collection options an autocomplete passes through. The autocomplete sets `virtualFocus` and `source` itself. */
export type AutocompleteCollectionOptions = Omit<ListBoxOptions, 'virtualFocus' | 'source'>;

export interface AutocompleteOptions {
    /** The query (controlled). Its presence fixes the control mode for the attachment. */
    inputValue?: string;
    /** The initial query (uncontrolled). Ignored when `inputValue` is present. */
    defaultInputValue?: string;
    /** Item filter. Without it nothing is filtered, as in React Aria. */
    filter?: AutocompleteFilter;
    /** Do not highlight the first item after typing forward. Default false. */
    disableAutoFocusFirst?: boolean;
    /** Make the collection directly tabbable instead of moving the highlight through the input. Default false. */
    disableVirtualFocus?: boolean;
    /** Options for the bound collection (selection, actions, disabled keys and so on). */
    collection?: AutocompleteCollectionOptions;
    /** Internal: the uncontrolled query carried by the element across reconnects. */
    restoredInputValue?: string;
    /** Cancelable request to change the query. Returning `false` refuses the proposed query. */
    onInputRequest?: (request: AutocompleteInputRequest) => boolean | void;
}

export interface AutocompleteHandle extends Controller<AutocompleteOptions> {
    /** Reconcile the filter and the collection with the accepted query. Does not request a change. */
    refresh: () => void;
    /** The accepted query. */
    readonly inputValue: string;
    /** The key of the highlighted item, or null. */
    readonly focusedKey: string | null;
    /** Increases each time an accepted query changes, so a host can discard results from an older query. */
    readonly generation: number;
}
