'use client';
import { useContext, useId, type KeyboardEvent, type FocusEvent, type MouseEvent, type ReactNode } from 'react';
import { type Reason, TreeContext, ancestors, available, treeItems } from './tree-context';

export interface TreeItemProps {
    id: string;
    label: ReactNode;
    children?: ReactNode;
    leading?: ReactNode;
    href?: string;
    disabled?: boolean;
    selectable?: boolean;
}

export function TreeItem({
    id,
    label,
    children,
    leading,
    href,
    disabled,
    selectable = true,
}: TreeItemProps): ReactNode {
    const instance = useId();
    const tree = useContext(TreeContext);
    const branch = children !== undefined;
    const expanded = !!tree?.expandedIds?.includes(id);

    function expand(next: boolean, reason: Reason, originalEvent: Event) {
        if (branch && !disabled && next !== expanded) tree?.expand?.({ id, expanded: next, reason, originalEvent });
    }
    function select(reason: Reason, originalEvent: Event) {
        if (!disabled && selectable) tree?.select?.({ id, reason, originalEvent });
    }
    function click(event: MouseEvent<HTMLElement>) {
        if (disabled) return;
        tree?.focus(id);
        const reason = event.detail === 0 ? 'keyboard' : 'pointer';
        const onLabel =
            reason === 'keyboard' ||
            (event.target instanceof Element && !!event.target.closest('[data-ui-part="label"]'));
        if (branch && (!onLabel || !selectable)) {
            event.preventDefault();
            expand(!expanded, reason, event.nativeEvent);
        } else {
            select(reason, event.nativeEvent);
            if (onLabel) expand(true, reason, event.nativeEvent);
        }
    }
    function keyDown(event: KeyboardEvent<HTMLElement>) {
        if (disabled || event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
        const current = event.currentTarget;
        const root = current.closest<HTMLElement>('[role="tree"]');
        if (!root) return;
        const visible = treeItems(root).filter(available);
        const index = visible.indexOf(current);
        let next: HTMLElement | undefined;
        switch (event.key) {
            case 'ArrowDown':
                next = visible[index + 1];
                break;
            case 'ArrowUp':
                next = visible[index - 1];
                break;
            case 'Home':
                next = visible[0];
                break;
            case 'End':
                next = visible.at(-1);
                break;
            case 'ArrowRight':
                if (!expanded) expand(true, 'keyboard', event.nativeEvent);
                else next = visible.find((item) => current.nextElementSibling?.contains(item));
                break;
            case 'ArrowLeft':
                if (expanded) expand(false, 'keyboard', event.nativeEvent);
                else next = visible.find((item) => item.dataset.uiValue === ancestors(current)[0]);
                break;
            case 'Enter':
                // Let a link activate natively; its click handler sends one selection request.
                if (href && selectable && (!branch || expanded)) return;
                if (branch && (!expanded || !selectable)) expand(!expanded, 'keyboard', event.nativeEvent);
                else select('keyboard', event.nativeEvent);
                break;
            case ' ':
                if (branch) expand(!expanded, 'keyboard', event.nativeEvent);
                else select('keyboard', event.nativeEvent);
                break;
            default:
                return;
        }
        event.preventDefault();
        next?.focus();
    }
    const attributes = {
        role: 'treeitem',
        id: instance + '-item',
        className: 'ui-tree-item',
        'aria-expanded': branch ? expanded : undefined,
        'aria-selected': tree?.selectedId === id,
        'data-ui-part': 'item',
        'data-ui-value': id,
        'data-ui-selectable': String(selectable),
        'data-ui-selected-path': tree?.selectedPath.includes(id) ? '' : undefined,
        'data-ui-expanded': branch && expanded ? '' : undefined,
        tabIndex: !disabled && tree?.tabStop === id ? 0 : -1,
        onFocus: (event: FocusEvent<HTMLElement>) => { tree?.trackFocus(event); tree?.focus(id); },
        onBlur: tree?.trackBlur,
        onClick: click,
        onKeyDown: keyDown,
    };
    const content = (
        <>
            <span className="ui-tree-disclosure" aria-hidden="true">
                {branch ? '›' : null}
            </span>
            {leading && (
                <span className="ui-tree-leading" aria-hidden="true">
                    {leading}
                </span>
            )}
            <span className="ui-tree-label" data-ui-part="label">
                {label}
            </span>
        </>
    );
    return (
        <li className="ui-tree-node" role="none">
            {href && !disabled ? (
                <a {...attributes} href={href}>
                    {content}
                </a>
            ) : (
                <button {...attributes} type="button" disabled={disabled}>
                    {content}
                </button>
            )}
            {branch && (
                <ul
                    className="ui-tree-group"
                    role="group"
                    data-ui-part="group"
                    data-ui-owner={id}
                    aria-labelledby={attributes.id}
                    hidden={!expanded}
                >
                    {children}
                </ul>
            )}
        </li>
    );
}
