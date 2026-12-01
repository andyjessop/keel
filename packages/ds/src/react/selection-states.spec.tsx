import { useReducer } from 'react';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Combobox } from './combobox';
import { MultiSelect } from './multi-select';
import { TextField } from '../presentation/text-field';
import { Menu } from './menu';
import { Tooltip } from './tooltip';
import { Popover } from './popover';
import { Skeleton } from '../presentation/skeleton';
import '../css/index.css';

const fruit = [
    { value: 'a', label: 'Apple', group: 'Fresh' },
    { value: 'b', label: 'Banana', group: 'Fresh' },
    { value: 'c', label: 'Cherry', group: 'Stored', disabled: true },
];
function submitted() {
    return new FormData(document.querySelector('form')!).getAll('fruit');
}

it('keeps the submitted ID and idle label together and preserves a draft until blur', async () => {
    const changed = vi.fn();
    const form = (value: string | null) => (
        <form>
            <Combobox
                label="Fruit"
                name="fruit"
                options={fruit}
                searchable
                clearable
                value={value}
                onValueChange={changed}
            />
            <button type="button">Next</button>
        </form>
    );
    const screen = await render(form('a'));
    const input = screen.getByRole('combobox');
    await screen.rerender(form('b'));
    await expect.element(input).toHaveValue('Banana');
    expect(submitted()).toEqual(['b']);
    await input.fill('Ap');
    await screen.rerender(form(null));
    await expect.element(input).toHaveValue('Ap');
    expect(submitted()).toEqual(['']);
    await userEvent.keyboard('{Tab}');
    await expect.element(input).toHaveValue('');
    await screen.rerender(form('a'));
    await screen.getByRole('button', { name: 'Clear Fruit' }).click();
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ reason: 'clear', value: null }));
    await expect.element(input).toHaveValue('Apple');
    await input.click();
    await screen.getByRole('option', { name: 'Banana' }).click();
    await expect.element(input).toHaveValue('Apple');
    expect(submitted()).toEqual(['a']);
});

it('merges external help and generated validation and removes obsolete associations', async () => {
    const renderField = (error?: string) => (
        <>
            <p id="external">External help</p>
            <TextField
                id="email"
                label="Email"
                aria-invalid="grammar"
                aria-describedby="external email-hint"
                hint="Work email"
                error={error}
            />
        </>
    );
    const screen = await render(renderField('Invalid address'));
    const input = screen.getByRole('textbox');
    await expect.element(input).toHaveAttribute('aria-invalid', 'true');
    await expect.element(input).toHaveAttribute('aria-describedby', 'external email-hint email-error');
    await screen.rerender(renderField());
    await expect.element(input).toHaveAttribute('aria-invalid', 'grammar');
    await expect.element(input).toHaveAttribute('aria-describedby', 'external email-hint');
});

it('adds and removes pills, excludes disabled fields, honours cancelled resets, and submits repeated IDs', async () => {
    const form = (disabled = false, cancelReset = false) => (
        <form
            onReset={(e) => {
                if (cancelReset) e.preventDefault();
            }}
        >
            <MultiSelect label="Fruit" options={fruit} defaultValue={['a', 'c']} disabled={disabled} name="fruit" />
            <button type="reset">Reset</button>
        </form>
    );
    const screen = await render(form());
    const input = screen.getByRole('combobox');
    await input.fill('Ban');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(submitted()).toEqual(['a', 'c', 'b']);
    await userEvent.keyboard('{Backspace}');
    expect(submitted()).toEqual(['a', 'c']);
    await screen.getByRole('button', { name: 'Clear Fruit' }).click();
    expect(submitted()).toEqual(['c']);
    await screen.rerender(form(false, true));
    await screen.getByRole('button', { name: 'Reset' }).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(submitted()).toEqual(['c']);
    await screen.rerender(form());
    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(submitted).toEqual(['a', 'c']);
    await screen.rerender(form(true));
    expect(submitted()).toEqual([]);
});

it('keeps controlled pills authoritative when removal is rejected or options disappear', async () => {
    const change = vi.fn(() => false);
    const form = (options = fruit, value = ['a']) => (
        <form>
            <MultiSelect label="Fruit" name="fruit" value={value} options={options} onValueChange={change} />
        </form>
    );
    const screen = await render(form());
    await screen.rerender(form([]));
    await screen.getByRole('button', { name: 'Remove Apple' }).click();
    expect(change).toHaveBeenLastCalledWith({ value: [], reason: 'remove' });
    expect(submitted()).toEqual(['a']);
    await screen.rerender(form(fruit, ['b']));
    await expect.element(screen.getByRole('button', { name: 'Remove Banana' })).toBeVisible();
    expect(submitted()).toEqual(['b']);
});

it('only opens or dismisses a controlled popover after its owner accepts', async () => {
    const change = vi.fn();
    const panel = (open: boolean) => (
        <>
            <Popover label="Details" trigger="Details" open={open} onOpenChange={change}>
                <button>Inside</button>
            </Popover>
            <button style={{ position: 'fixed', right: 0, bottom: 0 }}>Outside</button>
        </>
    );
    const screen = await render(panel(false));
    await screen.getByRole('button', { name: 'Details' }).click();
    expect(change).toHaveBeenLastCalledWith(true);
    expect(document.querySelector(':popover-open')).toBeNull();
    await screen.rerender(panel(true));
    await screen.getByRole('button', { name: 'Inside' }).click();
    await userEvent.keyboard('{Escape}');
    expect(change).toHaveBeenLastCalledWith(false);
    await expect.element(screen.getByRole('button', { name: 'Inside' })).toBeVisible();
    await screen.getByRole('button', { name: 'Outside' }).click();
    await screen.rerender(panel(false));
    expect(document.querySelector(':popover-open')).toBeNull();
    await expect.element(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();
});

it('preserves child geometry and native input state while a skeleton hides and reveals it', async () => {
    const renderChild = (visible: boolean) => (
        <Skeleton visible={visible}>
            <input aria-label="Name" defaultValue="Alex" />
        </Skeleton>
    );
    const screen = await render(renderChild(false));
    const input = screen.getByRole('textbox');
    await input.fill('Draft');
    const original = input.element(),
        rect = original.getBoundingClientRect();
    await screen.rerender(renderChild(true));
    expect(original.closest('[inert]')).not.toBeNull();
    expect(original.getBoundingClientRect().width).toBe(rect.width);
    await screen.rerender(renderChild(false));
    await expect.element(input).toHaveValue('Draft');
    expect(input.element()).toBe(original);
});

it('respects a controlled listbox owner, grouped options, failed requests and read-only input', async () => {
    const change = vi.fn();
    const view = (open: boolean, readOnly = false) => (
        <Combobox
            label="Fruit"
            options={fruit}
            value="a"
            searchable
            clearable
            open={open}
            onOpenChange={change}
            readOnly={readOnly}
        />
    );
    const screen = await render(view(false));
    const input = screen.getByRole('combobox');
    await input.click();
    expect(change).toHaveBeenLastCalledWith(true);
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
    await screen.rerender(view(true));
    await expect.element(screen.getByRole('group', { name: 'Fresh' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(change).toHaveBeenLastCalledWith(false);
    await expect.element(input).toHaveAttribute('aria-expanded', 'true');
    await screen.rerender(view(true, true));
    await expect.element(input).toHaveAttribute('readonly');
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
    await expect.element(input).toHaveValue('Apple');
});

it('remembers the last-item keyboard request until the controlled menu opens', async () => {
    const change = vi.fn();
    const menu = (open: boolean) => (
        <Menu
            label="Actions"
            items={[
                { id: 'copy', label: 'Copy' },
                { id: 'move', label: 'Move' },
                { id: 'remove', label: 'Remove', disabled: true },
            ]}
            open={open}
            onOpenChange={change}
        />
    );
    const screen = await render(menu(false));
    const trigger = screen.getByRole('button', { name: 'Actions' });
    trigger.element().focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(change).toHaveBeenLastCalledWith(true);
    expect(document.querySelector(':popover-open')).toBeNull();
    await screen.rerender(menu(true));
    const move = screen.getByRole('menuitem', { name: 'Move', exact: true });
    await expect.element(move).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(change).toHaveBeenLastCalledWith(false);
    await expect.element(move).toHaveFocus();
    await screen.rerender(menu(false));
    await expect.element(trigger).toHaveFocus();
});

it('lets the owner reject a tooltip dismissal opened without hovering', async () => {
    const change = vi.fn();
    const view = (open: boolean) => (
        <Tooltip open={open} onOpenChange={change} label="Copies the address">
            Copy
        </Tooltip>
    );
    const screen = await render(view(true));
    await expect.element(screen.getByRole('tooltip')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(change).toHaveBeenCalledExactlyOnceWith(false);
    await expect.element(screen.getByRole('tooltip')).toBeVisible();
    await screen.rerender(view(false));
    expect(document.querySelector(':popover-open')).toBeNull();
});

it('uses the parent selection committed during the native reset event', async () => {
    const changed = vi.fn();
    function Form() {
        const [value, reset] = useReducer(() => 'b', 'a');
        return (
            <form onReset={() => reset()}>
                <Combobox label="Fruit" name="fruit" options={fruit} value={value} onValueChange={changed} />
                <button type="reset">Reset</button>
            </form>
        );
    }
    const screen = await render(<Form />);
    const input = screen.getByRole('combobox');
    await input.fill('Draft');
    document.querySelector('form')!.reset();
    await expect.poll(() => changed.mock.calls.length).toBe(1);
    await expect.element(input).toHaveValue('Banana');
    expect(submitted()).toEqual(['b']);
});
