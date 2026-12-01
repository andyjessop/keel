'use client';
import { useCallback, useId, useImperativeHandle, useLayoutEffect, useReducer, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import type { ControlSizing } from '../presentation/control-sizing';
import { useFormReset } from './internal/use-form-reset';
import { useControlledPopup } from './internal/native-popover';
import { usePopupPosition, type PositionOptions } from './internal/use-popup-position';

export interface ComboboxOption {
    value: string;
    label: string;
    disabled?: boolean;
    group?: string;
}
type ChangeReason = 'select' | 'clear' | 'reset';
type InputReason = ChangeReason | 'input' | 'blur';
export interface ComboboxProps extends PositionOptions, ControlSizing {
    label: string;
    name?: string;
    ref?: Ref<HTMLInputElement>;
    open?: boolean;
    clearable?: boolean;
    searchable?: boolean;
    /** Set to false when the owner supplies the matches for the current query. */
    filterOptions?: boolean;
    selectOnly?: boolean;
    lookupError?: string;
    onRetry?: () => void;
    emptyMessage?: string;
    loadingMessage?: string;
    readOnly?: boolean;

    placeholder?: string;
    description?: string;
    invalid?: boolean;
    options: readonly ComboboxOption[];
    value?: string | null;
    defaultValue?: string | null;
    inputValue?: string;
    defaultInputValue?: string;
    disabled?: boolean;
    loading?: boolean;
    onValueChange?: (request: Selection & { reason: ChangeReason; originalEvent?: Event }) => boolean | void;
    onInputValueChange?: (request: { value: string; reason: InputReason; originalEvent?: Event }) => boolean | void;
    onOpenChange?: (open: boolean) => void;
}

interface ComboboxInputContent {
    leading: ReactNode;
    trailing?: ReactNode;
}

type Selection = { value: string | null; label: string };
type Popup = { open: false } | { open: true; active: string | undefined; search?: { prefix: string; time: number } };
interface State {
    selection: Selection;
    query: string;
    editing: boolean;
    composition: string | null;
    popup: Popup;
    requestedSelection?: Selection;
}
type Action =
    | { type: 'edit'; query: string; accepted: boolean }
    | { type: 'navigate'; active: string | undefined }
    | { type: 'typeahead'; key: string; time: number; options: ComboboxOption[]; selected: string | null }
    | { type: 'close' | 'open' }
    | { type: 'committed' | 'reset' | 'blur'; selection?: Selection; query?: string; requestedSelection?: Selection; keepOpen?: boolean }
    | { type: 'selectionChanged'; selection: Selection }
    | { type: 'composition'; text: string | null };

function reduce(state: State, action: Action): State {
    switch (action.type) {
        case 'edit':
            return {
                ...state,
                query: action.accepted ? action.query : state.query,
                editing: true,
                composition: state.composition === null ? null : action.query,
                popup: { open: true, active: undefined },
            };
        case 'typeahead': {
            const previous = state.popup.open ? state.popup.search : undefined;
            const key = action.key.toLocaleLowerCase();
            const prefix = previous && action.time - previous.time < 600 ? previous.prefix + key : key;
            const cycling = [...prefix].every(letter => letter === key);
            const query = cycling ? key : prefix;
            const active = (state.popup.open ? state.popup.active : undefined) ?? action.selected;
            const index = action.options.findIndex(option => option.value === active);
            const start = Math.max(0, cycling ? index + 1 : index);
            const ordered = [...action.options.slice(start), ...action.options.slice(0, start)];
            const match = ordered.find(option => option.label.toLocaleLowerCase().startsWith(query));
            return { ...state, popup: { open: true, active: match?.value ?? active ?? undefined,
                search: { prefix, time: action.time } } };
        }
        case 'navigate':
            return { ...state, popup: { open: true, active: action.active } };
        case 'open':
            return { ...state, popup: { open: true, active: undefined } };
        case 'close':
            return state.popup.open ? { ...state, popup: { open: false } } : state;
        case 'composition':
            return { ...state, composition: action.text };
        case 'selectionChanged':
            return { ...state, selection: action.selection,
                requestedSelection: action.selection.value === state.requestedSelection?.value ? undefined : state.requestedSelection,
                query: state.editing || state.composition !== null ? state.query : action.selection.label };
        case 'committed':
        case 'reset':
        case 'blur':
            return {
                editing: false,
                selection: action.selection ?? state.selection,
                query: action.query ?? state.query,
                popup: action.keepOpen ? state.popup : { open: false },
                composition: null,
                requestedSelection: action.type === 'blur' ? state.requestedSelection : action.requestedSelection,
            };
    }
}

function defaults(props: ComboboxProps, value: string | null): Selection {
    const label = props.options.find((option) => option.value === value)?.label ?? '';
    return { value, label };
}

export function Combobox(props: ComboboxProps & { inputContent?: ComboboxInputContent }): ReactNode {
    const { label, options, value, inputValue, disabled, side, align, loading, selectOnly, inputContent } = props;
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const control = useRef<HTMLDivElement>(null);
    useImperativeHandle(props.ref, () => input.current!, []);
    const list = useRef<HTMLDivElement>(null);
    const initial = useRef(props);
    const [state, send] = useReducer(reduce, props, (p): State => {
        const selection = defaults(p, p.value !== undefined ? p.value : (p.defaultValue ?? null));
        if (!p.options.some((option) => option.value === selection.value)) selection.label = p.defaultInputValue ?? '';
        return {
            selection,
            editing: false,
            query: p.inputValue ?? p.defaultInputValue ?? selection.label,
            popup: { open: false },
            composition: null,
        };
    });
    if (
        (initial.current.value !== undefined) !== (value !== undefined) ||
        (initial.current.inputValue !== undefined) !== (inputValue !== undefined)
    ) {
        throw new Error('Combobox cannot switch control mode');
    }
    if (new Set(options.map((option) => option.value)).size !== options.length) {
        throw new Error('Combobox option values must be unique');
    }
    const selected = value !== undefined ? value : state.selection.value;
    const selectedLabel =
        options.find((option) => option.value === selected)?.label ??
        (state.requestedSelection?.value === selected ? state.requestedSelection.label : undefined) ??
        (selected === state.selection.value ? state.selection.label : '');
    const query = state.composition ?? inputValue ?? (state.editing || selected === null ? state.query : selectedLabel);
    const locked = disabled || props.readOnly;
    const lookupError = loading ? undefined : props.lookupError;
    const open = (props.open ?? state.popup.open) && !locked;
    function dispatch(action: Action) {
        if (action.type === 'edit' || action.type === 'committed' || (action.type === 'composition' && action.text !== null))
            supersedeReset();
        if (props.open !== undefined) {
            switch (action.type) {
                case 'edit': case 'open': case 'navigate': case 'typeahead':
                    if (!props.open && !locked) props.onOpenChange?.(true);
                    break;
                case 'close': case 'blur': case 'committed': case 'reset':
                    if (props.open && action.type !== 'blur') props.onOpenChange?.(false);
                    break;
            }
            if (action.type === 'close') return;
            if (action.type === 'blur' || action.type === 'committed' || action.type === 'reset')
                return send({ ...action, keepOpen: props.open });
        }
        send(action);
    }
    const active = state.popup.open ? state.popup.active : undefined;
    const visibleOptions = loading || lookupError ? [] : props.searchable && props.filterOptions !== false && state.editing
        ? options.filter(option => option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
        : options;
    const groups = new Map<string | undefined, ComboboxOption[]>();
    for (const option of visibleOptions) {
        const group = groups.get(option.group);
        if (group) group.push(option);
        else groups.set(option.group, [option]);
    }
    const enabled = Array.from(groups.values()).flat().filter((option) => !option.disabled);
    const highlighted = enabled.find((option) => option.value === active);
    const optionId = (v: string) => id + '-option-' + encodeURIComponent(v);

    const notify = useRef(props.onOpenChange);
    useLayoutEffect(() => { notify.current = props.onOpenChange; }, [props.onOpenChange]);
    const close = useCallback(() => {
        if (props.open === undefined) send({ type: 'close' });
        else if (props.open) notify.current?.(false);
    }, [props.open]);
    const trackDismissal = useControlledPopup(props.open, locked, list, input, input, close);
    const position = usePopupPosition(id, control, list, { side, align }, close);

    // Keep the accepted label available when the host filters that option out of its results.
    useLayoutEffect(() => {
        if (state.selection.value !== selected || state.selection.label !== selectedLabel)
            send({ type: 'selectionChanged', selection: { value: selected, label: selectedLabel } });
    }, [selected, selectedLabel, state.selection]);

    useLayoutEffect(() => {
        if (locked) send({ type: 'blur', query: selectedLabel });
        else if (props.open === false) send({ type: 'close' });
        else if (active !== undefined && !highlighted) send({ type: 'navigate', active: undefined });
    }, [active, highlighted, locked, props.open, selectedLabel]);

    useLayoutEffect(() => {
        const popup = list.current;
        if (!popup || props.open !== undefined) return;
        if (!open) {
            if (popup.matches(':popover-open')) popup.hidePopover();
            return;
        }
        if (!popup.matches(':popover-open')) popup.showPopover();
    }, [open, props.open]);

    useLayoutEffect(() => {
        if (open && highlighted)
            input.current?.ownerDocument
                .getElementById(optionId(highlighted.value))
                ?.scrollIntoView({ block: 'nearest' });
    }, [open, highlighted?.value]);

    const requestQuery = (text: string, reason: InputReason, event: Event) => {
        const accepted = props.onInputValueChange?.({ value: text, reason, originalEvent: event }) !== false;
        return accepted && inputValue === undefined ? text : undefined;
    };

    function resetSelection(event: Event) {
        const original = initial.current;
        const id = original.defaultValue ?? null;
        const next = defaults(props, id);
        if (!options.some(option => option.value === id))
            next.label = id === selected ? selectedLabel : defaults(original, id).label;
        const accepted = props.onValueChange?.({ ...next, reason: 'reset', originalEvent: event }) !== false;
        const labelAfterReset = value === undefined && accepted ? original.defaultInputValue ?? next.label : selectedLabel;
        dispatch({
            type: 'reset',
            selection: accepted && value === undefined ? next : undefined,
            query: requestQuery(labelAfterReset, 'reset', event),
        });
    }
    const supersedeReset = useFormReset(input, resetSelection);

    function commit(option: ComboboxOption | null, event: Event) {
        if (locked || (option && (loading || lookupError || option.disabled))) return false;
        const selection = { value: option?.value ?? null, label: option?.label ?? '' };
        const reason = option ? 'select' : 'clear';
        if (props.onValueChange?.({ ...selection, reason, originalEvent: event }) === false) return false;
        const requestedQuery = requestQuery(selection.label, reason, event);
        dispatch({
            type: 'committed',
            selection: value === undefined ? selection : undefined,
            requestedSelection: value !== undefined ? selection : undefined,
            query: value === undefined && selection.value === null ? '' :
                requestedQuery !== undefined && value !== undefined ? selectedLabel : requestedQuery,
        });
        input.current?.focus();
        return true;
    }

    function openSelection() {
        const current = enabled.find(option => option.value === selected) ?? enabled[0];
        dispatch({ type: 'navigate', active: current?.value });
    }

    function keyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (
            locked ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.nativeEvent.isComposing ||
            state.composition !== null
        )
            return;
        if (selectOnly) {
            const key = event.key;
            if (key === ' ' || key === 'Enter') {
                event.preventDefault();
                if (open && highlighted) commit(highlighted, event.nativeEvent);
                else if (open) {
                    if (!loading && !lookupError) dispatch({ type: 'close' });
                }
                else openSelection();
                return;
            }
            if (key === 'Home' || key === 'End') {
                event.preventDefault();
                dispatch({ type: 'navigate', active: (key === 'Home' ? enabled[0] : enabled.at(-1))?.value });
                return;
            }
            if (key === 'Tab' && open && highlighted) {
                commit(highlighted, event.nativeEvent);
                return;
            }
            if (key.length === 1) {
                event.preventDefault();
                dispatch({ type: 'typeahead', key, time: event.timeStamp, options: enabled, selected });
                return;
            }
        }
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                event.preventDefault();
                const index = enabled.findIndex((option) => option.value === (active ?? (selectOnly ? selected : undefined)));
                const next =
                    event.key === 'ArrowDown'
                        ? Math.min(index + 1, enabled.length - 1)
                        : index === -1
                          ? enabled.length - 1
                          : Math.max(0, index - 1);
                dispatch({ type: 'navigate', active: enabled[next]?.value });
                break;
            }
            case 'Enter':
                if (open) {
                    event.preventDefault();
                    if (highlighted) commit(highlighted, event.nativeEvent);
                }
                break;
            case 'Escape':
                if (!open) return;
                event.preventDefault();
                event.stopPropagation();
                dispatch({ type: 'close' });
                break;
            case 'Tab':
                dispatch({ type: 'close' });
                break;
        }
    }

    function renderOption(option: ComboboxOption) {
        return (
            <div
                className="ui-option"
                id={optionId(option.value)}
                role="option"
                key={option.value}
                aria-selected={option.value === selected}
                aria-disabled={!!option.disabled}
                data-ui-part="option"
                data-ui-value={option.value}
                data-highlighted={open && option.value === highlighted?.value ? '' : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => commit(option, event.nativeEvent)}
            >
                {option.label}
            </div>
        );
    }

    return (
        <div data-ui-root="combobox" className="ui-field">
            <label id={id + '-label'} htmlFor={id}>{label}</label>
            <div
                ref={control}
                style={position.anchorStyle}
                className={inputContent ? 'ui-combobox-control ui-combobox-with-content ui-input' : 'ui-combobox-control'}
                data-ui-size={inputContent ? props.controlSize : undefined}
                data-ui-radius={inputContent ? props.controlRadius : undefined}
            >
                <div className="ui-combobox-input-area">
                    {inputContent?.leading}
                    <input
                        id={id}
                        ref={input}
                        data-ui-size={props.controlSize}
                        data-ui-radius={props.controlRadius}
                        data-ui-part="input"
                        className={selectOnly ? 'ui-select ui-select-only' : 'ui-input'}
                        type={selectOnly ? 'button' : 'text'}
                        role="combobox"
                        aria-autocomplete={selectOnly ? undefined : 'list'}
                        aria-readonly={props.readOnly || undefined}
                        aria-labelledby={id + '-label'}
                        aria-expanded={open}
                        aria-controls={id + '-list'}
                        aria-activedescendant={open && highlighted ? optionId(highlighted.value) : undefined}
                        aria-describedby={[props.description && id + '-description', lookupError && id + '-lookup-error'].filter(Boolean).join(' ') || undefined}
                        aria-invalid={props.invalid || undefined}
                        placeholder={props.placeholder}
                        disabled={disabled}
                        readOnly={props.readOnly}
                        value={selectOnly ? (selectedLabel || props.placeholder || '') : query}
                        onChange={(event) => {
                            const text = event.target.value;
                            dispatch({
                                type: 'edit',
                                query: text,
                                accepted: requestQuery(text, 'input', event.nativeEvent) !== undefined,
                            });
                        }}
                        onClick={locked ? undefined : selectOnly
                            ? () => open ? dispatch({ type: 'close' }) : openSelection()
                            : props.searchable ? () => dispatch({ type: 'open' }) : undefined}
                        onKeyDown={keyDown}
                        onCompositionStart={(event) => dispatch({ type: 'composition', text: event.currentTarget.value })}
                        onCompositionEnd={() => dispatch({ type: 'composition', text: null })}
                        onBlur={(event) =>
                            dispatch({ type: 'blur', query: requestQuery(selectedLabel, 'blur', event.nativeEvent) })
                        }
                    />
                </div>
                {inputContent?.trailing}
                {props.clearable && !props.readOnly && selected !== null && (
                    <button className="ui-combobox-clear" type="button" disabled={disabled}
                        aria-label={'Clear ' + label} onMouseDown={event => event.preventDefault()}
                        onClick={event => commit(null, event.nativeEvent)}>×</button>
                )}
            </div>
            {lookupError && <small id={id + '-lookup-error'} className="ui-error" role="status">{lookupError}</small>}
            {lookupError && props.onRetry && <button type="button" className="ui-button" disabled={locked} onClick={() => {
                input.current?.focus();
                dispatch({ type: 'open' });
                props.onRetry?.();
            }}>Retry lookup</button>}
            {props.description && <small id={id + '-description'}>{props.description}</small>}
            <div
                id={id + '-list'}
                {...position.popupProps}
                ref={list}
                data-ui-part="popup"
                className="ui-popup"
                popover={props.open === undefined ? 'auto' : 'manual'}
                role="listbox"
                aria-label={label}
                aria-busy={!!loading}
                onBeforeToggle={(event) => {
                    if (event.target !== event.currentTarget) return;
                    position.onBeforeToggle(event);
                    trackDismissal(event);
                    if (props.open !== undefined) return;
                    if (event.newState === 'closed') send({ type: 'close' });
                    props.onOpenChange?.(event.newState === 'open');
                }}
            >
                {Array.from(groups, ([group, members]) => {
                    const choices = members.map(renderOption);
                    return group === undefined ? choices : (
                        <div key={'group-' + group} role="group" aria-label={group}>
                            <div className="ui-option-group-label" aria-hidden="true">{group}</div>
                            {choices}
                        </div>
                    );
                })}
                {!visibleOptions.length && <p>{lookupError ?? (loading ? (props.loadingMessage ?? 'Loading…') : (props.emptyMessage ?? 'No results'))}</p>}
            </div>
            <span data-ui-part="status" role="status" aria-live="polite" className="ui-visually-hidden">
                {lookupError ? '' : loading ? 'Loading results' : visibleOptions.length + ' results available'}
            </span>
            {props.name && (
                <input
                    type="hidden"
                    name={props.name}
                    data-ui-part="value"
                    value={selected ?? ''}
                    disabled={disabled}
                />
            )}
        </div>
    );
}
