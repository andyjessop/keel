'use client';
import { useLayoutEffect, useReducer, useRef, type ReactNode } from 'react';
import { useFocusRecovery } from './internal/use-focus-recovery';
import { cx } from '../presentation/shared';
import { type Reason, TreeContext, ancestors, available, treeItems } from './tree-context';

export interface TreeExpansionRequest {
    id: string;
    expanded: boolean;
    reason: Reason;
    originalEvent: Event;
}

export interface TreeSelectionRequest {
    id: string;
    reason: Reason;
    originalEvent: Event;
}

export interface TreeProps {
    label: string;
    children: ReactNode;
    className?: string;
    expandedIds?: readonly string[];
    selectedId?: string | null;
    onExpandedChange?: (request: TreeExpansionRequest) => void;
    onSelectionChange?: (request: TreeSelectionRequest) => void;
}

interface State {
    tabStop?: string;
    selectedPath: readonly string[];
}

type Action =
    | { type: 'focus'; id: string }
    | {
          type: 'itemsChanged';
          visible: string[];
          selected?: string | null;
          selectedPath: string[];
          ancestors: string[];
      };

function reduce(state: State, action: Action): State {
    if (action.type === 'focus') return action.id === state.tabStop ? state : { ...state, tabStop: action.id };
    // A collapsed branch takes over the tab stop from its previously visible child.
    const tabStop =
        [state.tabStop, ...action.ancestors, action.selected].find(
            (id): id is string => id != null && action.visible.includes(id),
        ) ?? action.visible[0];
    if (
        tabStop === state.tabStop &&
        state.selectedPath.length === action.selectedPath.length &&
        state.selectedPath.every((id, index) => id === action.selectedPath[index])
    )
        return state;
    return { tabStop, selectedPath: action.selectedPath };
}

export function Tree({
    label,
    children,
    className,
    expandedIds,
    selectedId,
    onSelectionChange,
    onExpandedChange,
}: TreeProps): ReactNode {
    const focus = useFocusRecovery();
    const focusedParents = useRef<string[]>([]);
    const root = useRef<HTMLDivElement>(null);
    const [state, dispatch] = useReducer(reduce, { selectedPath: [] });
    useLayoutEffect(() => {
        const node = root.current;
        if (!node) return;
        // Read rendered order so fragments, conditional children and components that render TreeItem work alike.
        function synchronise() {
            if (!node) return;
            const items = treeItems(node);
            const ids = items.map((i) => i.dataset.uiValue!);
            if (ids.includes('') || new Set(ids).size !== ids.length)
                throw new Error('Tree items require unique non-empty identifiers');
            const visible = items.filter(available);
            const prior = items.find((i) => i.dataset.uiValue === state.tabStop);
            const parents = prior ? ancestors(prior) : focusedParents.current;
            dispatch({
                type: 'itemsChanged',
                visible: visible.map((i) => i.dataset.uiValue!),
                selected: selectedId,
                selectedPath: ancestors(items.find((i) => i.dataset.uiValue === selectedId)),
                ancestors: parents,
            });
            const replacement =
                parents.map((id) => visible.find((item) => item.dataset.uiValue === id)).find(Boolean) ?? visible[0];
            focus.recover(available, replacement);
        }
        synchronise();
        const observer = new MutationObserver(synchronise);
        observer.observe(node, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['disabled', 'hidden', 'data-ui-value'],
        });
        return () => observer.disconnect();
    }, [selectedId, state.tabStop]);
    return (
        <TreeContext.Provider
            value={{
                ...state,
                selectedId,
                expandedIds,
                focus: (id) => dispatch({ type: 'focus', id }),
                trackFocus: event => {
                    focusedParents.current = ancestors(event.currentTarget);
                    focus.onFocus(event);
                },
                trackBlur: focus.onBlur,
                select: onSelectionChange,
                expand: onExpandedChange,
            }}
        >
            <div ref={root} role="tree" data-ui-root="tree" className={cx('ui-tree', className)} aria-label={label}>
                <ul className="ui-tree-root" role="none">
                    {children}
                </ul>
            </div>
        </TreeContext.Provider>
    );
}
