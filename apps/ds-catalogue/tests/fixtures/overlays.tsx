import { StrictMode, useReducer, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import '@keel/ds/styles.css';
import { Menu } from '@keel/ds/menu';
import { Popover } from '@keel/ds/popover';
import { Dialog } from '@keel/ds/dialog';
import { ConfirmDialog } from '@keel/ds/confirm-dialog';
import { Tooltip } from '@keel/ds/tooltip';
import type { Visibility } from '@keel/ds/dialog';

function Fixture() {
    const [events, log] = useReducer((previous: string[], event: string) => [...previous, event], []);
    const [limited, change] = useReducer((value: boolean) => !value, false);
    const [open, request] = useReducer((_value: boolean, value: boolean) => value, false);
    const [locked, lock] = useReducer((value: boolean) => !value, false);
    const [mounted, mount] = useReducer((value: boolean) => !value, true);
    const [pending, pend] = useReducer((value: boolean) => !value, false);
    const optedOut = useRef<Visibility>(null);
    const ref = useRef<Visibility>(null);
    const panel = useRef<Visibility>(null);
    const items = [
        { id: 'a', label: 'Alpha' },
        { id: 'd', label: 'Disabled', disabled: true },
        { id: 'b', label: 'Beta' },
        { id: 'c', label: 'Bravo' },
    ];
    return (
        <>
            <button onClick={change}>Change items</button>
            <input aria-label="Before" />
            <Menu label="Actions" items={limited ? items.slice(0, 3) : items} onAction={log} />
            <input aria-label="After" />
            <Popover
                ref={panel}
                label="Account"
                trigger="Show account"
                className="root-class"
                popupClassName="popup-class"
                onOpenChange={(v) => log('popup ' + v)}
            >
                Account details
            </Popover>
            <Popover
                label="Notifications"
                trigger={
                    <svg aria-hidden="true" width="12" height="12">
                        <circle cx="6" cy="6" r="4" />
                    </svg>
                }
            >
                Activity
            </Popover>
            <Popover label="Profile" trigger={<strong>Open account</strong>}>
                Account details
            </Popover>
            <button onClick={() => panel.current?.show()}>Show by reference</button>
            <button onClick={() => panel.current?.hide()}>Hide by reference</button>
            <button onClick={(e) => ref.current?.show(e.currentTarget)}>Uncontrolled</button>
            <Dialog ref={ref} title="Edit name" onOpenChange={(v) => log('dialog ' + v)}>
                <input aria-label="Name" />
            </Dialog>
            <button onClick={() => request(true)}>Controlled</button>
            <button onClick={lock}>Toggle dismiss veto</button>
            <Dialog
                open={open}
                backdropDismiss
                title="Preferences"
                onOpenChange={(v) => {
                    log('request ' + v);
                    if (!locked) request(v);
                }}
                initialFocus={() => document.querySelector<HTMLButtonElement>('#preferred')}
                footer={<button id="preferred">Preferred focus</button>}
            >
                <input aria-label="Language" />
            </Dialog>
            <button onClick={() => pend()}>Toggle pending</button>
            <ConfirmExample pending={pending} log={log} />
            <button onClick={(e) => optedOut.current?.show(e.currentTarget)}>Explicit backdrop opt-out</button>
            <ConfirmDialog
                title="Review changes"
                ref={optedOut}
                backdropDismiss={false}
                confirmLabel="Apply"
                onConfirm={() => optedOut.current?.hide()}
            />
            <button onClick={mount}>Toggle tooltip</button>
            {mounted && (
                <Tooltip label="Description" hoverDelay={100} leaveDelay={100}>
                    Read help
                </Tooltip>
            )}
            <output aria-label="Events">{events.join('|')}</output>
        </>
    );
}
function ConfirmExample({ pending, log }: { pending: boolean; log: (event: string) => void }) {
    const modal = useRef<Visibility>(null);
    return (
        <>
            <button onClick={(e) => modal.current?.show(e.currentTarget)}>Confirm example</button>
            <ConfirmDialog
                ref={modal}
                title="Discard?"
                confirmLabel="Discard"
                confirmPending={pending}
                onConfirm={() => {
                    log('confirm');
                    modal.current?.hide();
                }}
            />
        </>
    );
}
function Placements() {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, max-content)', gap: '2rem', justifyContent: 'center', paddingBlock: '7rem' }}>
            {(['top', 'bottom', 'left', 'right'] as const).flatMap(side =>
                (['start', 'center', 'end'] as const).map(align => {
                    const label = side + ' ' + align;
                    return <Popover key={label} side={side} align={align} label={label} trigger={label}>A wider panel for measurement</Popover>;
                })
            )}
        </div>
    );
}
createRoot(document.querySelector('#root')!).render(
    <StrictMode>
        {location.search === '?placements' ? <Placements /> : <Fixture />}
    </StrictMode>,
);
