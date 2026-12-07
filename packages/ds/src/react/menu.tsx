'use client';
import { useId, useLayoutEffect, useReducer, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useFocusRecovery } from './internal/use-focus-recovery';
import { useNativePopover, type PopoverOptions } from './internal/native-popover';
import { cx } from '../presentation/shared';

export interface MenuAction {
    id: string;
    label: string;
    disabled?: boolean;
    tone?: 'danger';
    group?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
}
export interface MenuProps extends PopoverOptions {
    label: string;
    items: readonly MenuAction[];
    onAction?: (id: string) => void;
    trigger?: ReactNode;
    className?: string;
    triggerClassName?: string;
    triggerVariant?: 'outline' | 'ghost';
}

type MenuState = { phase: 'closed'; focusLast?: boolean } | { phase: 'open'; id?: string; index: number; prefix: string; lastKey: number };
type OpenMenu = Extract<MenuState, { phase: 'open' }>;
type MenuEvent =
    | { type: 'close' }
    | { type: 'prepare-open'; last: boolean }
    | { type: 'open'; items: readonly MenuAction[]; last?: boolean }
    | { type: 'focus'; item: MenuAction; index: number }
    | { type: 'key'; key: string; now: number; items: readonly MenuAction[] };
function focusIndex(state: OpenMenu, items: readonly MenuAction[]): number {
    const index = items.findIndex((item) => item.id === state.id);
    return index >= 0 ? index : Math.min(Math.max(0, state.index), items.length - 1);
}
function reduceMenu(state: MenuState, event: MenuEvent): MenuState {
    switch (event.type) {
        case 'close':
            return { phase: 'closed' };
        case 'prepare-open':
            return state.phase === 'closed' ? {phase: 'closed', focusLast: event.last} : state;
        case 'open': {
            const last = event.last ?? (state.phase === 'closed' && state.focusLast);
            const index = last ? event.items.length - 1 : 0;
            return { phase: 'open', id: event.items[index]?.id, index, prefix: '', lastKey: 0 };
        }
        case 'focus':
            if (state.phase === 'closed' || (state.id === event.item.id && state.index === event.index)) return state;
            return { ...state, id: event.item.id, index: event.index };
        case 'key': {
            if (state.phase === 'closed' || !event.items.length) return state;
            const index = focusIndex(state, event.items);
            const count = event.items.length;
            let next: number;
            switch (event.key) {
                case 'Home':
                    next = 0;
                    break;
                case 'End':
                    next = count - 1;
                    break;
                case 'ArrowDown':
                    next = (index + 1) % count;
                    break;
                case 'ArrowUp':
                    next = (index + count - 1) % count;
                    break;
                default: {
                    const key = event.key.toLowerCase();
                    const prefix = event.now - state.lastKey > 500 ? key : state.prefix + key;
                    const query = prefix === key.repeat(prefix.length) ? key : prefix;
                    const ordered = [...event.items.slice(index + 1), ...event.items.slice(0, index + 1)];
                    const match = ordered.find((item) => item.label.trim().toLowerCase().startsWith(query));
                    return {
                        ...state,
                        prefix,
                        lastKey: event.now,
                        id: match?.id ?? state.id,
                        index: match ? event.items.indexOf(match) : index,
                    };
                }
            }
            return { ...state, id: event.items[next].id, index: next, prefix: '' };
        }
    }
}
function modified(event: KeyboardEvent): boolean {
    return event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing;
}
export const Menu = ({
    label,
    items,
    trigger,
    className,
    triggerClassName,
    triggerVariant,
    onAction,
    onOpenChange,
    ...options
}: MenuProps): ReactNode => {
    const id = useId();
    const focus = useFocusRecovery();
    const native = useNativePopover(id, { ...options, onOpenChange });
    const [state, dispatch] = useReducer(reduceMenu, { phase: 'closed' });
    const enabled = items.filter((item) => !item.disabled);
    const focusId = state.phase === 'open' ? enabled[focusIndex(state, enabled)]?.id : undefined;

    const previousOpen = useRef(false);
    useLayoutEffect(() => {
        const panel = native.popup.current;
        const wasOpen = previousOpen.current;
        previousOpen.current = state.phase === 'open';
        if (state.phase !== 'open' || !panel?.matches(':popover-open')) return;
        const active = panel.ownerDocument.activeElement;
        const target = focusId ? panel.ownerDocument.getElementById(id + '-' + encodeURIComponent(focusId)) : null;
        if (!wasOpen || panel.contains(active) || active === native.trigger.current) {
            (target ?? panel).focus();
        }
    }, [state.phase, focusId, id, native.popup, native.trigger]);

    useLayoutEffect(() => {
        const panel = native.popup.current;
        if (!panel?.matches(':popover-open')) return;
        const target = focusId ? panel.ownerDocument.getElementById(id + '-' + encodeURIComponent(focusId)) : panel;
        focus.recover(item => !item.matches(':disabled'), target ?? panel);
    });

    function closeAndRestoreFocus(): void {
        native.request(false);
        if (options.open === undefined) native.trigger.current?.focus();
    }
    function menuKey(event: KeyboardEvent<HTMLDivElement>): void {
        if (modified(event)) return;
        if (event.key === 'Escape' || event.key === 'Tab') {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
            }
            closeAndRestoreFocus();
            return;
        }
        if (
            ['Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key) ||
            (event.key.length === 1 && event.key !== ' ')
        ) {
            event.preventDefault();
            dispatch({ type: 'key', key: event.key, now: Date.now(), items: enabled });
        }
    }
    const sections: { name?: string; items: MenuAction[] }[] = [];
    for (const item of items) {
        const previous = sections.at(-1);
        if (previous && previous.name === item.group) previous.items.push(item);
        else sections.push({name: item.group, items: [item]});
    }
    function renderAction(item: MenuAction) {
        return (
            <button
                key={item.id}
                id={id + '-' + encodeURIComponent(item.id)}
                type="button"
                className="ui-option"
                role="menuitem"
                tabIndex={-1}
                data-ui-item={item.id}
                disabled={item.disabled}
                aria-disabled={item.disabled || undefined}
                data-tone={item.tone}
                onFocus={event => { focus.onFocus(event); dispatch({ type: 'focus', item, index: enabled.indexOf(item) }); }}
                onBlur={focus.onBlur}
                onClick={() => {
                    closeAndRestoreFocus();
                    onAction?.(item.id);
                }}
            >
                {item.leading && <span aria-hidden="true">{item.leading}</span>}
                {item.label}
                {item.trailing && <span className="ui-menu-trailing">{item.trailing}</span>}
            </button>
        );
    }
    return (
        <div data-ui-root="menu" className={className}>
            <span style={native.anchorStyle} ref={native.anchor} className="ui-popup-invoker">
                <button
                    type="button"
                    ref={native.trigger}
                    className={cx('ui-button', triggerClassName)}
                    data-ui-part="trigger"
                    data-variant={triggerVariant}
                    disabled={options.disabled}
                    aria-haspopup="menu"
                    aria-controls={id}
                    {...native.triggerProps}
                    onClick={() => {
                        dispatch({type: 'prepare-open', last: false});
                        native.triggerProps.onClick?.();
                    }}
                    onKeyDown={(event) => {
                        if (modified(event) || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
                        event.preventDefault();
                        const last = event.key === 'ArrowUp';
                        dispatch(state.phase === 'closed' ? { type: 'prepare-open', last } : { type: 'open', items: enabled, last });
                        native.request(true);
                    }}
                >
                    {trigger ?? label}
                    {trigger != null && typeof trigger !== 'string' && typeof trigger !== 'number' && (
                        <span className="ui-visually-hidden">{label}</span>
                    )}
                </button>
            </span>
            <div
                id={id}
                {...native.popupProps}
                ref={native.popup}
                tabIndex={-1}
                data-ui-part="popup"
                className="ui-popup"
                popover={native.mode}
                role="menu"
                aria-label={label}
                onKeyDown={menuKey}
                onBeforeToggle={(event) => {
                    native.onBeforeToggle(event);
                    if (event.target !== event.currentTarget) return;
                    dispatch(event.newState === 'open' ? { type: 'open', items: enabled } : { type: 'close' });
                    if (options.open === undefined) onOpenChange?.(event.newState === 'open');
                }}
                onToggle={(event) => {
                    if (
                        event.target !== event.currentTarget ||
                        event.newState !== 'open' ||
                        !event.currentTarget.matches(':popover-open')
                    )
                        return;
                    const panel = event.currentTarget;
                    // A native invoker opens after beforetoggle; focus once the popup can receive focus.
                    if (!panel.contains(panel.ownerDocument.activeElement)) {
                        const target = focusId
                            ? panel.ownerDocument.getElementById(id + '-' + encodeURIComponent(focusId))
                            : null;
                        (target ?? panel).focus();
                    }
                }}
            >
                {sections.map(section => section.name ? (
                    <div key={section.items[0].id} role="group" aria-label={section.name}>
                        <div aria-hidden="true" className="ui-option-group-label">{section.name}</div>
                        {section.items.map(renderAction)}
                    </div>
                ) : section.items.map(renderAction))}
            </div>
        </div>
    );
};
