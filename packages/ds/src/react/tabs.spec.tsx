import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { Tabs } from './tabs';

const items = [
    {value:'a', label:'One', content:'First'},
    {value:'b', label:'Two', content:'Second', disabled:true},
    {value:'c', label:'Three', content:'Third'}
];

it('supports automatic vertical navigation, wraparound and vetoing selection', async () => {
    const change = vi.fn(() => false);
    const screen = await render(<Tabs label="Sections" items={items} orientation="vertical" activation="automatic" onValueChange={change}/>);
    await userEvent.click(screen.getByRole('tab',{name:'One'}));
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(screen.getByRole('tab',{name:'Three'})).toHaveFocus();
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('First');
    expect(change.mock.calls).toHaveLength(1);
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(screen.getByRole('tab',{name:'One'})).toHaveFocus();
});
it('keeps focus and selection separate when controlled and permits a null selection', async () => {
    const change = vi.fn();
    const screen = await render(<Tabs label="Sections" items={items} value={null} onValueChange={change}/>);
    await expect.element(screen.getByRole('tab',{name:'One'})).toHaveAttribute('tabindex','0');
    await userEvent.click(screen.getByRole('tab',{name:'Three'}));
    expect(change.mock.calls[0]?.[0].value).toBe('c');
    await expect.element(screen.getByRole('tab',{name:'Three'})).toHaveAttribute('aria-selected','false');
    await screen.rerender(<Tabs label="Sections" items={items} value="c" onValueChange={change}/>);
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('Third');
});
it('moves to an enabled tab when the selected item disappears and handles an empty list', async () => {
    const screen = await render(<Tabs label="Sections" items={items} defaultValue="c"/>);
    await screen.rerender(<Tabs label="Sections" items={items.slice(0,2)}/>);
    await expect.element(screen.getByRole('tab',{name:'One'})).toHaveAttribute('aria-selected','true');
    await screen.rerender(<Tabs label="Sections" items={items}/>);
    await expect.element(screen.getByRole('tabpanel')).toHaveTextContent('First');
    await screen.rerender(<Tabs label="Sections" items={[]}/>);
    expect(screen.container.querySelector('[role=tabpanel]')).toBeNull();
});
