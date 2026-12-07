import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { Combobox, type ComboboxProps } from './combobox';
import '../css/index.css';

const options = [
    { value: 'a', label: 'Apple' },
    { value: 'p', label: 'Pear', disabled: true },
    { value: 'b', label: 'Banana' },
];
function form(props: Partial<ComboboxProps> = {}) {
    return (
        <form onSubmit={(event) => event.preventDefault()}>
            <button type="button">Next</button>
            <Combobox label="Fruit" name="fruit" options={options} {...props} />
            <button type="reset">Reset</button>
        </form>
    );
}
function submission() {
    return new FormData(document.querySelector('form')!).get('fruit');
}
it('keeps controlled text and submission unchanged until the host accepts the request', async () => {
    const onValueChange = vi.fn();
    const screen = await render(form({ value: 'a', inputValue: 'Apple', onValueChange }));
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await input.click();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ value: 'b', label: 'Banana', reason: 'select' }),
    );
    expect(submission()).toBe('a');
    await expect.element(input).toHaveValue('Apple');
    await screen.rerender(form({ value: 'b', inputValue: 'Banana', onValueChange }));
    await expect.element(input).toHaveValue('Banana');
    expect(submission()).toBe('b');
    expect(onValueChange).toHaveBeenCalledTimes(1);
});

it('retains the selected value and label across option removal, and drops a stale highlight', async () => {
    const screen = await render(form({ defaultValue: 'a' }));
    const input = screen.getByRole('combobox');
    await input.click();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(input).toHaveAttribute('aria-activedescendant');
    await screen.rerender(form({ defaultValue: 'a', options: [options[2]] }));
    await expect.element(input).not.toHaveAttribute('aria-activedescendant');
    await screen.rerender(form({ defaultValue: 'a' }));
    await expect.element(input).not.toHaveAttribute('aria-activedescendant');
    await input.fill('ba');
    await userEvent.keyboard('{Tab}');
    await expect.element(input).toHaveValue('Apple');
    expect(submission()).toBe('a');
});

it('leaves text editing to the browser during composition and restores uncontrolled form defaults', async () => {
    const screen = await render(form({ defaultValue: 'a' }));
    const input = screen.getByRole('combobox');
    await input.click();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    input.element().dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    await userEvent.keyboard('{Enter}');
    expect(submission()).toBe('a');
    input.element().dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await userEvent.keyboard('{Home}{End}{Enter}');
    await expect.element(input).toHaveValue('Banana');
    expect(submission()).toBe('b');
    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.element(input).toHaveValue('Apple');
    expect(submission()).toBe('a');
});

it('accepts a pointer selection once, ignores disabled choices and honours request vetoes', async () => {
    const onValueChange = vi.fn(() => false);
    const screen = await render(form({ onValueChange }));
    const input = screen.getByRole('combobox');
    await input.click();
    await userEvent.keyboard('{ArrowDown}');
    const disabled = screen.getByRole('option', { name: 'Pear' });
    await expect.element(disabled).toHaveAttribute('aria-disabled', 'true');
    await disabled.click({force: true});
    expect(onValueChange).not.toHaveBeenCalled();
    await screen.getByRole('option', { name: 'Banana' }).click();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(submission()).toBe('');
    await expect.element(input).toHaveAttribute('aria-expanded', 'true');
    onValueChange.mockReturnValue(true);
    await screen.getByRole('option', { name: 'Banana' }).click();
    expect(onValueChange).toHaveBeenCalledTimes(2);
    await expect.element(input).toHaveValue('Banana');
    await expect.element(input).toHaveFocus();
    expect(submission()).toBe('b');
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
});

it('closes on dismissal, disabling and Escape and reports loading and empty results', async () => {
    const onOpenChange = vi.fn();
    const screen = await render(form({ options: [], loading: true, onOpenChange }));
    const input = screen.getByRole('combobox');
    await input.click();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(screen.getByRole('status')).toHaveTextContent('Loading results');
    await expect.element(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true');
    await screen.rerender(form({ options: [], onOpenChange }));
    await expect.element(screen.getByText('No results')).toBeVisible();
    await expect.element(screen.getByRole('status')).toHaveTextContent('0 results available');
    await screen.getByRole('button', { name: 'Next' }).click();
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
    await input.click();
    await userEvent.keyboard('{ArrowDown}{Escape}');
    await expect.element(input).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await screen.rerender(form({ onOpenChange, disabled: true }));
    await expect.element(input).toBeDisabled();
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
    expect(submission()).toBeNull();
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false, true, false, true, false]);
});
