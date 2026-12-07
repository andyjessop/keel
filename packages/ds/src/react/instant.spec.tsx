import { render } from 'vitest-browser-react';
import { Instant } from './instant';

afterEach(() => vi.useRealTimers());

it('ticks across a deadline and keeps an explicitly pinned reference time fixed', async () => {
    vi.useFakeTimers();
    const start = Date.UTC(2026, 11, 1, 10);
    vi.setSystemTime(start);
    const value = new Date(start + 60_000).toISOString();
    const screen = await render(<Instant value={value} display="relative" deadline />);
    await expect.element(screen.getByText('in 1 minute', { exact: true })).toBeVisible();
    await vi.advanceTimersByTimeAsync(60_000);
    await expect.element(screen.getByText('Expired', { exact: true })).toBeVisible();
    await screen.rerender(<Instant now={start} value={value} display="relative" deadline />);
    await vi.advanceTimersByTimeAsync(120_000);
    await expect.element(screen.getByText('in 1 minute', { exact: true })).toBeVisible();
});
