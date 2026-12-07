'use client';
import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { toastCopy, type ToastStore, type Toast, type ToastNotifications } from './toast-store';
import { Button } from '../presentation/button';
import { Icon } from '../presentation/icon';
import type { Tone } from '../presentation/shared';

const empty: readonly Toast[] = [];

function toastTone(kind: Toast['kind']): Tone {
    if (kind === 'error') return 'danger';
    if (kind === 'warning') return 'warning';
    if (kind === 'info') return 'info';
    return 'success';
}

function toastGlyph(tone: Tone): string {
    if (tone === 'danger') return '×';
    if (tone === 'warning') return '!';
    if (tone === 'info') return 'i';
    return '✓';
}

type ViewportProps = { label?: string } & (
    | { store: ToastStore; notifications?: never }
    | { notifications: ToastNotifications; store?: never }
);

export function ToastViewport({ store, notifications, label = 'Notifications' }: ViewportProps): ReactNode {
    if (store) return <ExternalViewport store={store} label={label} />;
    return (
        <ToastList
            messages={notifications.messages}
            pause={notifications.pause}
            dismiss={notifications.dismiss}
            label={label}
        />
    );
}

function ExternalViewport({ store, label }: { store: ToastStore; label: string }): ReactNode {
    const messages = useSyncExternalStore(store.subscribe, store.getSnapshot, () => empty);
    return <ToastList messages={messages} pause={store.pause} dismiss={store.dismiss} label={label} pauseScope={store} />;
}

function ToastList({
    messages,
    pause,
    dismiss,
    label,
    pauseScope,
}: Pick<ToastNotifications, 'messages' | 'pause' | 'dismiss'> & { label: string; pauseScope?: ToastStore }): ReactNode {
    const viewport = useId();
    const activePauses = useRef(new Map<string, Set<string>>());
    const pauseOwner = useRef(pause);
    useLayoutEffect(() => { pauseOwner.current = pause; });
    useLayoutEffect(() => {
        const release = pause;
        return () => {
            for (const [id, reasons] of activePauses.current)
                for (const reason of reasons) release(id, reason, false);
            activePauses.current.clear();
        };
    }, [pauseScope]);
    useLayoutEffect(() => {
        for (const id of activePauses.current.keys()) {
            if (!messages.some(message => message.id === id)) activePauses.current.delete(id);
        }
    }, [messages]);

    function setPaused(id: string, source: 'hover' | 'focus', paused: boolean) {
        const reason = 'viewport:' + viewport + ':' + source;
        const reasons = activePauses.current.get(id) ?? new Set<string>();
        if (paused) reasons.add(reason);
        else reasons.delete(reason);
        if (reasons.size) activePauses.current.set(id, reasons);
        else activePauses.current.delete(id);
        pauseOwner.current(id, reason, paused);
    }

    return (
        <section className="ui-toast-viewport" aria-label={label}>
            <div className="ui-visually-hidden" aria-live="polite" aria-atomic="true">
                {messages
                    .filter((t) => !t.urgent)
                    .map((t) => t.message)
                    .join('. ')}
            </div>
            <div className="ui-visually-hidden" aria-live="assertive" aria-atomic="true">
                {messages
                    .filter((t) => t.urgent)
                    .map((t) => t.message)
                    .join('. ')}
            </div>
            {messages.map((t) => {
                const tone = toastTone(t.kind);
                const { title, description } = toastCopy(t.message);
                return (
                    <div
                        className="ui-toast"
                        data-tone={tone}
                        key={t.id}
                        onPointerEnter={() => {
                            setPaused(t.id, 'hover', true);
                        }}
                        onPointerLeave={() => {
                            setPaused(t.id, 'hover', false);
                        }}
                        onFocus={() => {
                            setPaused(t.id, 'focus', true);
                        }}
                        onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) setPaused(t.id, 'focus', false);
                        }}
                    >
                        <span className="ui-toast-icon" aria-hidden="true">
                            {toastGlyph(tone)}
                        </span>
                        <div className="ui-toast-body">
                            <strong className="ui-toast-title">{title}</strong>
                            {description ? <p className="ui-toast-message">{description}</p> : null}
                        </div>
                        <div className="ui-toast-actions">
                            {t.action && (
                                <Button variant="outline" type="button" onClick={t.action.run}>
                                    {t.action.label}
                                </Button>
                            )}
                            <Button
                                className="ui-icon-button"
                                variant="ghost"
                                type="button"
                                aria-label={`Dismiss ${t.message}`}
                                onClick={() => {
                                    dismiss(t.id);
                                }}
                            >
                                <Icon>
                                    <path d="m6 6 12 12M18 6 6 18" />
                                </Icon>
                            </Button>
                        </div>
                    </div>
                );
            })}
        </section>
    );
}
