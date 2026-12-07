import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { TagsInput } from './tags-input';
import { PasswordInput } from './password-input';
import { SegmentedControl } from '../presentation/segmented-control';
import { Combobox } from './combobox';
import { Indicator } from '../presentation/indicator';

it('splits pasted tags, trims them, preserves the first spelling and honours a cancelled form reset', async () => {
    const view = (cancel = false, disabled = false) => (
        <form
            onReset={(event) => {
                if (cancel) event.preventDefault();
            }}
        >
            <TagsInput name="tag" label="Labels" defaultValue={['Ops']} disabled={disabled} />
        </form>
    );
    const screen = await render(view(true));
    const input = screen.getByRole('textbox').element() as HTMLInputElement;
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', 'audit, ops\r\n Finance ,audit');
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: clipboard }));
    const ids = () => new FormData(input.form!).getAll('tag');
    await expect.poll(ids).toEqual(['Ops', 'audit', 'Finance']);
    input.form!.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ids()).toEqual(['Ops', 'audit', 'Finance']);
    await screen.rerender(view());
    input.form!.reset();
    await expect.poll(ids).toEqual(['Ops']);
    await screen.rerender(view(false, true));
    expect(ids()).toEqual([]);
});

it('accepts a comma input without a keydown and waits for composition before committing a tag', async () => {
    const screen = await render(
        <form>
            <TagsInput label="Topics" name="topic" />
        </form>,
    );
    const field = screen.getByRole('textbox');
    const input = field.element() as HTMLInputElement;
    const values = () => new FormData(input.form!).getAll('topic');
    await field.fill('One,tw');
    await expect.poll(values).toEqual(['One']);
    await expect.element(field).toHaveValue('tw');
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
    expect(values()).toEqual(['One']);
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await userEvent.keyboard('{Enter}');
    await expect.poll(values).toEqual(['One', 'tw']);
});

it('keeps controlled selections and visibility under their owner’s control', async () => {
    const tagsChanged = vi.fn(() => false),
        visibilityChanged = vi.fn(),
        periodChanged = vi.fn(),
        selectionChanged = vi.fn();
    const options = [
        { value: 'one', label: 'One' },
        { value: 'two', label: 'Two' },
    ];
    const screen = await render(
        <form>
            <TagsInput label="Labels" name="tag" value={['one']} onValueChange={tagsChanged} />
            <PasswordInput label="Secret" visible={false} onVisibleChange={visibilityChanged} />
            <SegmentedControl
                label="Period"
                name="period"
                options={options}
                value="one"
                onValueChange={periodChanged}
            />
            <Combobox
                selectOnly
                label="Status"
                name="status"
                options={options}
                value="one"
                onValueChange={selectionChanged}
            />
        </form>,
    );
    await screen.getByRole('button', { name: 'Remove one' }).click();
    expect(tagsChanged).toHaveBeenCalledWith([]);
    await screen.getByRole('button', { name: 'Show password' }).click();
    expect(visibilityChanged).toHaveBeenCalledWith(true);
    await expect.element(screen.getByLabelText('Secret')).toHaveAttribute('type', 'password');
    await screen.getByRole('radio', { name: 'Two' }).click();
    expect(periodChanged).toHaveBeenCalledWith('two');
    const status = screen.getByRole('combobox');
    await status.click();
    await userEvent.keyboard('{End}{Enter}');
    expect(selectionChanged).toHaveBeenCalledWith(expect.objectContaining({ value: 'two' }));
    await expect.element(status).toHaveValue('One');
    expect(Object.fromEntries(new FormData(document.querySelector('form')!))).toEqual({
        tag: 'one',
        period: 'one',
        status: 'one',
    });
});

it('hides zero indicators by default and exposes them when requested', async () => {
    const view = (showZero: boolean) => (
        <Indicator label="No unread messages" count={0} showZero={showZero}>
            Inbox
        </Indicator>
    );
    const screen = await render(view(false));
    expect(document.querySelector('.ui-indicator-mark')).toBeNull();
    await screen.rerender(view(true));
    await expect.element(screen.getByText('0')).toBeVisible();
});
