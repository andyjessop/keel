import { useRef, useReducer, type ReactNode } from 'react';
import { Button } from '../presentation/button';
import { Combobox } from './combobox';
import { Dialog } from './dialog';
import { Menu } from './menu';
import { Popover } from './popover';
import { Tabs } from './tabs';
import { TextField } from '../presentation/text-field';
import { Theme } from '../presentation/theme';
import { Tooltip } from './tooltip';
import { ToastViewport } from './toast-viewport';
import { useToasts } from './use-toasts';
import type { Visibility } from './dialog';

/** Representative consumer used by interaction tests and the bundle budget. */
export const ApplicationFixture = (): ReactNode => {
    const [{country, query}, dispatch] = useReducer(
        (state: {country: string | null; query: string}, event:
            | {type: 'query'; text: string}
            | {type: 'choose'; country: string | null; text: string}) =>
            event.type === 'choose' ? {country: event.country, query: event.text} : {...state, query: event.text},
        {country: null, query: ''},
    );
    const notifications = useToasts();
    const dialog = useRef<Visibility>(null);
    return (
        <Theme scheme="light">
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    notifications.push({ message: 'Saved' });
                }}
            >
                <TextField label="Name" name="name" />
                <Combobox
                    label="Country"
                    name="country"
                    value={country}
                    inputValue={query}
                    options={['France', 'Finland', 'Germany']
                        .filter((label) => label.toLowerCase().includes(query.toLowerCase()))
                        .map((label) => ({ value: label, label }))}
                    onValueChange={({ value, label }) => {
                        dispatch({ type: 'choose', country: value, text: label });
                    }}
                    onInputValueChange={({ value }) => {
                        dispatch({ type: 'query', text: value });
                    }}
                />
                <Button type="submit">Save</Button>
            </form>
            <Menu
                label="Actions"
                items={[{ id: 'notify', label: 'Notify' }]}
                onAction={() => notifications.push({ message: 'Saved' })}
            />
            <Button onClick={(event) => dialog.current?.show(event.currentTarget)}>Open dialog</Button>
            <Dialog ref={dialog} title="Edit profile">
                <TextField label="Display name" />
                <Button onClick={() => dialog.current?.hide()}>Done</Button>
            </Dialog>
            <Popover label="Details" trigger="Details">
                Additional information
            </Popover>
            <Tooltip label="Supplementary information">Help</Tooltip>
            <Tabs
                label="Profile"
                items={[
                    { value: 'overview', label: 'Overview', content: 'Profile overview' },
                    { value: 'disabled', label: 'Disabled', disabled: true, content: 'Unavailable' },
                    { value: 'activity', label: 'Activity', content: 'Recent activity' },
                ]}
            />
            <ToastViewport notifications={notifications} />
        </Theme>
    );
};
