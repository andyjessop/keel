'use client';
import { createContext, type FocusEvent } from 'react';
import type { TreeProps } from './tree';

export type Reason = 'pointer' | 'keyboard';

export function treeItems(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>('[role="treeitem"]')).filter(
        (item) => item.closest('[role="tree"]') === root,
    );
}

export function available(item: HTMLElement): boolean {
    const hiddenGroup = item.closest('[role="group"][hidden]');
    return !item.matches(':disabled') && (!hiddenGroup || hiddenGroup.closest('[role="tree"]') !== item.closest('[role="tree"]'));
}

export function ancestors(item?: HTMLElement) {
    const ids: string[] = [];
    let group = item?.closest<HTMLElement>('[role="group"]');
    const root = item?.closest('[role="tree"]');
    while (group && group.closest('[role="tree"]') === root) {
        if (group.dataset.uiOwner) ids.push(group.dataset.uiOwner);
        group = group.parentElement?.closest('[role="group"]');
    }
    return ids;
}

export const TreeContext = createContext<{
    tabStop?: string;
    selectedPath: readonly string[];
    expandedIds?: readonly string[];
    selectedId?: string | null;
    trackFocus: (event: FocusEvent<HTMLElement>) => void;
    trackBlur: (event: FocusEvent<HTMLElement>) => void;
    focus: (id: string) => void;
    expand?: TreeProps['onExpandedChange'];
    select?: TreeProps['onSelectionChange'];
} | null>(null);
