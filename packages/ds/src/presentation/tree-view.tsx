import type { ReactNode } from 'react';
import { Accordion } from './accordion';

export interface TreeNode {
    id: string;
    label: string;
    href?: string;
    children?: TreeNode[];
}

function renderTreeNode(node: TreeNode): ReactNode {
    if (node.children?.length)
        return (
            <Accordion title={node.label}>
                {node.href && (
                    <a className="ui-link" href={node.href}>
                        Open {node.label}
                    </a>
                )}
                {renderTreeNodes(node.children)}
            </Accordion>
        );
    if (node.href)
        return (
            <a className="ui-link" href={node.href}>
                {node.label}
            </a>
        );
    return node.label;
}

function renderTreeNodes(nodes: TreeNode[]): ReactNode {
    return (
        <ul>
            {nodes.map((node) => (
                <li key={node.id}>{renderTreeNode(node)}</li>
            ))}
        </ul>
    );
}

/** Native disclosure navigation, intentionally not an ARIA tree widget. */
export const TreeView = ({ nodes, label }: { nodes: TreeNode[]; label: string }): ReactNode => (
    <nav aria-label={label} className="ui-tree">
        {renderTreeNodes(nodes)}
    </nav>
);
