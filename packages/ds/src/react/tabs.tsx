'use client';
import { useId, useLayoutEffect, useReducer, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

import { useFocusRecovery } from './internal/use-focus-recovery';

export interface TabItem {
    value: string;
    label: ReactNode;
    content: ReactNode;
    disabled?: boolean;
}
interface TabRequest {
    value: string;
    reason: 'activate' | 'navigate';
    originalEvent: Event;
}
export interface TabsProps {
    className?: string;
    style?: CSSProperties;
    label: string;
    items: readonly TabItem[];
    value?: string | null;
    defaultValue?: string | null;
    activation?: 'manual' | 'automatic';
    orientation?: 'horizontal' | 'vertical';
    onValueChange?: (request: TabRequest) => boolean | void;
}

type TabState = { controlled: boolean; selected: string | null; focused: string | null };
type TabEvent =
    | { type: 'focus' | 'activate'; value: string }
    | { type: 'items-changed'; selected: string | null; focused: string | null };

function tabsReducer(state: TabState, event: TabEvent): TabState {
    switch (event.type) {
        case 'items-changed':
            return { ...state, selected: event.selected, focused: event.focused };
        case 'focus':
            return state.focused === event.value ? state : { ...state, focused: event.value };
        case 'activate':
            return { ...state, focused: event.value, selected: state.controlled ? null : event.value };
    }
}

export function Tabs({ className, style, label, items, value, defaultValue, activation = 'manual', orientation = 'horizontal', onValueChange }: TabsProps): ReactNode {
    const id = useId();
    const list = useRef<HTMLDivElement>(null);
    const focus = useFocusRecovery();
    if (new Set(items.map(item => item.value)).size !== items.length || items.some(item => !item.value)) {
        throw new Error('Tabs require unique, non-empty values');
    }
    const available = items.filter(item => !item.disabled).map(item => item.value);
    const [state, dispatch] = useReducer(tabsReducer, {
        controlled: value !== undefined,
        selected: value === undefined ? defaultValue ?? null : null,
        focused: null,
    });
    if (state.controlled !== (value !== undefined)) throw new Error('Tabs cannot switch control mode');
    const chosen = value !== undefined ? value : state.selected;
    const selected = chosen !== null && available.includes(chosen) ? chosen : value === undefined ? available[0] ?? null : null;
    const focused = state.focused !== null && available.includes(state.focused) ? state.focused : selected ?? available[0] ?? null;
    if ((!state.controlled && state.selected !== selected) || focused !== state.focused) {
        dispatch({ type: 'items-changed', selected: state.controlled ? null : selected, focused });
    }
    useLayoutEffect(() => {
        focus.recover(item => !item.matches(':disabled'), list.current?.querySelector<HTMLElement>('[tabindex="0"]'));
    });
    function activate(next: string, reason: TabRequest['reason'], originalEvent: Event): void {
        if (next !== selected && onValueChange?.({ value: next, reason, originalEvent }) === false) {
            dispatch({ type: 'focus', value: next });
            return;
        }
        dispatch({ type: 'activate', value: next });
    }
    function navigate(event: KeyboardEvent<HTMLButtonElement>, current: string): void {
        if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
        const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
        const forward = orientation === 'vertical' ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
        const backward = orientation === 'vertical' ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
        let index = available.indexOf(current);
        switch (event.key) {
            case 'Home': index = 0; break;
            case 'End': index = available.length - 1; break;
            case forward: index = (index + 1) % available.length; break;
            case backward: index = (index - 1 + available.length) % available.length; break;
            default: return;
        }
        const next = available[index];
        if (!next) return;
        event.preventDefault();
        const tabId = id + '-tab-' + encodeURIComponent(next);
        event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('#' + CSS.escape(tabId))?.focus();
        if (activation === 'automatic') activate(next, 'navigate', event.nativeEvent);
    }
    return (
        <div style={style} className={['ui-tabs', className].filter(Boolean).join(' ')} data-ui-root="tabs" data-orientation={orientation}>
            <div ref={list} className="ui-tabs-list" data-ui-part="list" role="tablist" aria-label={label} aria-orientation={orientation}>
                {items.map(item => (
                    <button key={item.value} id={id + '-tab-' + encodeURIComponent(item.value)} type="button" className="ui-tab"
                        data-ui-part="tab" data-ui-value={item.value} data-label={typeof item.label === 'string' ? item.label : undefined}
                        data-active={item.value === selected ? '' : undefined} disabled={item.disabled} role="tab"
                        aria-controls={id + '-panel-' + encodeURIComponent(item.value)} aria-selected={item.value === selected}
                        tabIndex={item.value === focused ? 0 : -1}
                        onFocus={event => { focus.onFocus(event); dispatch({ type: 'focus', value: item.value }); }}
                        onBlur={focus.onBlur}
                        onKeyDown={event => navigate(event, item.value)}
                        onClick={event => activate(item.value, 'activate', event.nativeEvent)}>{item.label}</button>
                ))}
            </div>
            {items.map(item => (
                <div key={item.value} id={id + '-panel-' + encodeURIComponent(item.value)} role="tabpanel"
                    className="ui-tab-panel" data-ui-part="panel" data-ui-value={item.value}
                    aria-labelledby={id + '-tab-' + encodeURIComponent(item.value)}
                    hidden={item.value !== selected} tabIndex={0}>{item.content}</div>
            ))}
        </div>
    );
}
