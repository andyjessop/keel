import { createToastStore, toastCopy } from './toast-store';

afterEach(() => {
    vi.useRealTimers();
});
it('splits title and description from a sentence pair', () => {
    expect(toastCopy('Wallet added. Import started.')).toEqual({
        title: 'Wallet added.',
        description: 'Import started.',
    });
    expect(toastCopy('Saved')).toEqual({ title: 'Saved' });
});
it('shows newest first, retains remaining timeout and combines pause reasons', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    const first = store.push({ message: 'First' });
    const second = store.push({ message: 'Second', kind: 'error' });
    const third = store.push({ message: 'Third', action: { label: 'Undo', run: () => undefined } });
    const fourth = store.push({ message: 'Fourth' });
    expect(store.getSnapshot().map((t) => t.id)).toEqual([fourth, third, second]);
    expect(store.getSnapshot().map((t) => t.id)).not.toContain(first);
    vi.advanceTimersByTime(2_000);
    store.pause(fourth, 'hover', true);
    store.pause(fourth, 'focus', true);
    vi.advanceTimersByTime(10_000);
    store.pause(fourth, 'hover', false);
    vi.advanceTimersByTime(5_000);
    expect(store.getSnapshot()[0]?.id).toBe(fourth);
    store.pause(fourth, 'focus', false);
    vi.advanceTimersByTime(2_999);
    expect(store.getSnapshot()[0]?.id).toBe(fourth);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().map((t) => t.id)).toEqual([third, second, first]);
    store.destroy();
    expect(vi.getTimerCount()).toBe(0);
});
it('stores are isolated and destruction removes timers and subscriptions', () => {
    vi.useFakeTimers();
    const a = createToastStore();
    const b = createToastStore();
    const notify = vi.fn();
    a.subscribe(notify);
    a.push({ message: 'A' });
    b.push({ message: 'B' });
    a.destroy();
    expect(notify).toHaveBeenCalledTimes(2);
    expect(a.getSnapshot()).toEqual([]);
    vi.advanceTimersByTime(5_000);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(b.getSnapshot()).toEqual([]);
    expect(() => a.push({ message: 'No' })).toThrow('destroyed');
    b.destroy();
});

it('restores a timer after a hovered toast leaves the visible queue and returns', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    const first = store.push({ message: 'First', duration: 1000 });
    vi.advanceTimersByTime(250);
    store.pause(first, 'hover', true);
    for (const message of ['2', '3', '4']) store.push({ message, duration: Infinity });
    vi.advanceTimersByTime(3000);
    store.dismiss(store.getSnapshot()[0]!.id);
    expect(store.getSnapshot().at(-1)?.id).toBe(first);
    vi.advanceTimersByTime(749);
    expect(store.getSnapshot().at(-1)?.id).toBe(first);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().map((t) => t.id)).not.toContain(first);
    store.destroy();
});

it('pauses timed notifications for a hidden document and resumes with the balance', () => {
    vi.useFakeTimers();
    const owner = document.implementation.createHTMLDocument();
    let hidden = false;
    Object.defineProperty(owner, 'hidden', { get: () => hidden });
    const store = createToastStore(owner);
    const id = store.push({ message: 'Timed', duration: 100 });
    vi.advanceTimersByTime(30);
    hidden = true;
    owner.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(500);
    expect(store.getSnapshot()[0]?.id).toBe(id);
    hidden = false;
    owner.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(70);
    expect(store.getSnapshot()).toEqual([]);
    store.destroy();
});
