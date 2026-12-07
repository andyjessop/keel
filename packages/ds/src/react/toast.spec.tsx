import { render } from 'vitest-browser-react';
import { useToasts } from './use-toasts';
import { ToastViewport } from './toast-viewport';

function Kitchen() {
    const notifications = useToasts();
    return (
        <>
            <button type="button" onClick={() => notifications.push({ message: 'Saved', duration: 1000 })}>
                Save
            </button>
            <ToastViewport notifications={notifications} />
        </>
    );
}

afterEach(() => vi.useRealTimers());

it('the React-owned queue shows a notification and dismisses it on expiry or request', async () => {
    vi.useFakeTimers();
    const screen = await render(<Kitchen />);
    const save = screen.getByRole('button', { name: 'Save', exact: true });
    await save.click();
    const dismiss = screen.getByRole('button', { name: 'Dismiss Saved' });
    await expect.element(dismiss).toBeVisible();
    await vi.advanceTimersByTimeAsync(1000);
    await expect.element(dismiss).not.toBeInTheDocument();
    await save.click();
    await dismiss.click();
    await expect.element(dismiss).not.toBeInTheDocument();
});
