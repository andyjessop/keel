import { StrictMode, useReducer } from 'react';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Tree, type TreeExpansionRequest, type TreeProps, type TreeSelectionRequest } from './tree';
import { TreeItem } from './tree-item';
import '../css/index.css';

function Project() {
    return (
        <TreeItem id="project" label="Project A">
            <TreeItem id="disabled" label="Unavailable" disabled />
            <TreeItem id="file" label="File" href="#tree-test-file" />
        </TreeItem>
    );
}
function fixture(props: Omit<TreeProps, 'label' | 'children'>) {
    return (
        <StrictMode>
            <Tree label="Resources" {...props}>
                <TreeItem id="projects" label="Projects" selectable={false}>
                    <Project />
                </TreeItem>
                <TreeItem id="connections" label="Connections" />
            </Tree>
        </StrictMode>
    );
}
function Host({ select }: { select: (event: TreeSelectionRequest) => void }) {
    const [expandedIds, expand] = useReducer(
        (current: string[], event: TreeExpansionRequest) =>
            event.expanded ? [...current, event.id] : current.filter((id) => id !== event.id),
        [],
    );
    return fixture({ expandedIds, onExpandedChange: expand, onSelectionChange: select });
}
it('derives expansion and selection from the host, including the selected path', async () => {
    const onExpandedChange = vi.fn();
    const screen = await render(fixture({ onExpandedChange, selectedId: 'file' }));
    const projects = screen.getByRole('treeitem', { name: 'Projects', exact: true });
    await expect.element(projects).toHaveAttribute('data-ui-selected-path', '');
    await projects.getByText('Projects').click();
    await expect.element(projects).toHaveAttribute('aria-expanded', 'false');
    expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: 'projects', expanded: true, reason: 'pointer' }),
    );
    await screen.rerender(fixture({ expandedIds: ['projects', 'project'], selectedId: 'file' }));
    const file = screen.getByRole('treeitem', { name: 'File' });
    await expect.element(file).toHaveAttribute('aria-selected', 'true');
    await expect.element(file).not.toHaveAttribute('data-ui-selected-path');
    await expect
        .element(screen.getByRole('treeitem', { name: 'Project A' }))
        .toHaveAttribute('data-ui-selected-path', '');
    await expect
        .element(screen.getByRole('treeitem', { name: 'Connections' }))
        .not.toHaveAttribute('data-ui-selected-path');
});

it('distinguishes expansion-only labels from selectable branches and moves focus through visible, enabled items', async () => {
    const select = vi.fn();
    const screen = await render(<Host select={select} />);
    const projects = screen.getByRole('treeitem', { name: 'Projects', exact: true });
    await userEvent.keyboard('{Tab}');
    await expect.element(projects).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    const project = screen.getByRole('treeitem', { name: 'Project A' });
    await expect.element(project).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    const file = screen.getByRole('treeitem', { name: 'File' });
    await expect.element(file).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(select).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'file', reason: 'keyboard' }));
    expect(location.hash).toBe('#tree-test-file');
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    await expect.element(project).toHaveAttribute('aria-expanded', 'false');
    await project.getByText('Project A').click();
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ id: 'project', reason: 'pointer' }));
    await expect.element(project).toHaveAttribute('aria-expanded', 'true');
    select.mockClear();
    await projects.getByText('Projects').click();
    await expect.element(projects).toHaveAttribute('aria-expanded', 'false');
    expect(select).not.toHaveBeenCalled();
    await userEvent.keyboard('{End}');
    await expect.element(screen.getByRole('treeitem', { name: 'Connections' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    await expect.element(projects).toHaveFocus();
});

it('returns the tab stop to a visible ancestor when the host collapses the focused branch', async () => {
    const screen = await render(fixture({ expandedIds: ['projects', 'project'] }));
    const file = screen.getByRole('treeitem', { name: 'File' });
    (file.element() as HTMLElement).focus();
    await expect.element(file).toHaveAttribute('tabindex', '0');
    await screen.rerender(fixture({ expandedIds: [] }));
    await expect
        .element(screen.getByRole('treeitem', { name: 'Projects', exact: true }))
        .toHaveAttribute('tabindex', '0');
});
