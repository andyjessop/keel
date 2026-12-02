import { render } from 'vitest-browser-react';
import { FileInput } from './file-input';

it('preserves the files on a cancelled reset and submits the same files in read-only mode', async () => {
    const view = (readOnly = false, disabled = false) => <form onReset={event => event.preventDefault()}>
        <FileInput label="Attachment" name="attachment" readOnly={readOnly} disabled={disabled}/>
    </form>;
    const screen = await render(view());
    const input = screen.getByLabelText('Attachment').element() as HTMLInputElement;
    const files = new DataTransfer();
    files.items.add(new File(['hello'], 'notes.txt'));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.form!.reset();
    await new Promise(resolve => setTimeout(resolve, 0));
    const submitted = () => new FormData(input.form!).get('attachment') as File | null;
    expect(submitted()?.name).toBe('notes.txt');
    await screen.rerender(view(true));
    await expect.element(screen.getByLabelText('Attachment')).toHaveValue('notes.txt');
    expect(submitted()?.name).toBe('notes.txt');
    expect(input.hidden).toBe(true);
    await screen.rerender(view(true,true));
    expect(submitted()).toBeNull();
});
