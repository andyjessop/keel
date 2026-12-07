import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { TextField } from '../presentation/text-field';
import { Combobox } from './combobox';
import { ConfirmDialog } from './confirm-dialog';
import { MultiSelect } from './multi-select';
import { Select } from './select';

const fruit = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];
const formData = () => new FormData(document.querySelector('form')!);

it('keeps focus, text and browser-owned files when input adornments change', async () => {
    const view = (loading: boolean) => (
        <form>
            <TextField name="draft" label="Draft" loading={loading} leadingSection={loading ? '›' : undefined} />
            <TextField name="file" label="Attachment" loading={loading} type="file" />
        </form>
    );
    const screen = await render(view(false));
    const draft = screen.getByRole('textbox', { name: 'Draft' });
    const file = screen.getByLabelText('Attachment');
    await file.upload(new File(['draft'], 'draft.csv'));
    await draft.fill('work in progress');
    const before = draft.element();
    for (const loading of [true, false]) {
        await screen.rerender(view(loading));
        expect(draft.element()).toBe(before);
        expect(document.activeElement).toBe(before);
        expect(formData().get('draft')).toBe('work in progress');
        expect((formData().get('file') as File).name).toBe('draft.csv');
    }
});

it('consumes Enter on a veto, while loading with retained options and when the result set is empty', async () => {
    const submit = vi.fn(event => event.preventDefault());
    const select = vi.fn(() => false);
    const view = (loading = false, options = fruit) => (
        <form onSubmit={submit}>
            <Combobox label="Fruit" name="fruit" options={options} loading={loading} searchable
                onValueChange={select} defaultValue="b" />
            <button type="submit">Apply</button>
        </form>
    );
    const screen = await render(view());
    const picker = screen.getByRole('combobox');
    await picker.click();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(select).toHaveBeenCalledOnce();
    expect(submit).not.toHaveBeenCalled();
    await screen.rerender(view(true));
    await expect.element(screen.getByText('Loading…', { exact: true })).toBeVisible();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(select).toHaveBeenCalledOnce();
    expect(submit).not.toHaveBeenCalled();
    await screen.rerender(view(false, []));
    await userEvent.keyboard('{Enter}');
    expect(submit).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}{Enter}');
    expect(submit).toHaveBeenCalledOnce();
    expect(formData().get('fruit')).toBe('b');
});

it('does not commit a stale Select option on Tab or retain its highlight when loading finishes', async () => {
    const changed = vi.fn();
    const view = (loading: boolean) => (
        <form>
            <Select name="fruit" label="Fruit" options={fruit} loading={loading} onValueChange={changed} />
            <button type="button">Next</button>
        </form>
    );
    const screen = await render(view(false));
    const picker = screen.getByRole('combobox');
    (picker.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(picker).toHaveAttribute('aria-activedescendant');
    await screen.rerender(view(true));
    await userEvent.keyboard('{Tab}');
    expect(changed).not.toHaveBeenCalled();
    expect(formData().get('fruit')).toBe('');
    await expect.element(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
});

it('shows authoritative remote MultiSelect matches and posts only the chosen ID', async () => {
    const screen = await render(
        <form>
            <MultiSelect label="Airports" name="airport" options={[{ value: 'LHR', label: 'Heathrow' }]} filterOptions={false} />
        </form>,
    );
    await screen.getByRole('combobox').fill('LHR');
    await expect.element(screen.getByRole('option', { name: 'Heathrow' })).toBeVisible();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(formData().getAll('airport')).toEqual(['LHR']);
    await expect.element(screen.getByRole('combobox')).toHaveValue('');
});

it('keeps the delayed selection label and resolves reset labels from the latest options', async () => {
    const select = vi.fn();
    const view = (value: string | null, options: typeof fruit) => (
        <form>
            <Combobox value={value} defaultValue="b" options={options} label="Fruit" name="fruit" onValueChange={select} />
        </form>
    );
    const screen = await render(view(null, fruit.slice(0, 1)));
    (screen.getByRole('combobox').element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await screen.rerender(view('a', fruit.slice(1)));
    await expect.element(screen.getByRole('combobox')).toHaveValue('Apple');
    expect(formData().get('fruit')).toBe('a');
    document.querySelector('form')!.reset();
    await expect.poll(() => select.mock.lastCall?.[0]).toMatchObject({ reason: 'reset', value: 'b', label: 'Banana' });
});

it('starts one confirmation for rapid activation and re-enables it after rejection', async () => {
    let reject!: (error: Error) => void;
    const first = new Promise<void>((_resolve, fail) => { reject = fail; });
    const confirm = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(undefined);
    const screen = await render(<ConfirmDialog open title="Confirm" confirmLabel="Archive" onConfirm={confirm} />);
    const button = screen.getByRole('button', { name: 'Archive' });
    const element = button.element() as HTMLButtonElement;
    element.click();
    element.click();
    await expect.element(screen.getByRole('button', { name: 'Pending' })).toBeDisabled();
    expect(confirm).toHaveBeenCalledOnce();
    reject(new Error('Unreachable'));
    await expect.element(screen.getByRole('status')).toHaveTextContent('Confirmation failed. Try again.');
    await expect.element(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => confirm.mock.calls.length).toBe(2);
    await expect.element(button).toBeEnabled();
});
