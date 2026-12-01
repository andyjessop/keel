import { useEffect, useReducer, type ReactNode } from 'react';
import { AccountMenu } from '@keel/ds/account-menu';
import { Badge } from '@keel/ds/badge';
import { Button } from '@keel/ds/button';
import { CardGrid } from '@keel/ds/card-grid';
import { ColumnsChooser } from '@keel/ds/columns-chooser';
import type { ComboboxOption } from '@keel/ds/combobox';
import { DetailsList } from '@keel/ds/details-list';
import { FilterChip } from '@keel/ds/filter-chip';
import { FilterToolbar } from '@keel/ds/filter-toolbar';
import { IdentityRow } from '@keel/ds/identity-row';
import { MenuButton } from '@keel/ds/menu-button';
import { MoneyField } from '@keel/ds/money-field';
import { NavigationList } from '@keel/ds/navigation-list';
import { PasswordStrengthField } from '@keel/ds/password-strength-field';
import { PreferencesCard } from '@keel/ds/preferences-card';
import { ProfileCard } from '@keel/ds/profile-card';
import { Progress } from '@keel/ds/progress';
import { ProgressCard } from '@keel/ds/progress-card';
import { RemotePicker, type RemotePickerResult } from '@keel/ds/remote-picker';
import { SectionFooter } from '@keel/ds/section-footer';
import { SectionHeader } from '@keel/ds/section-header';
import { SectionedCard } from '@keel/ds/sectioned-card';
import { Select } from '@keel/ds/select';
import { SelectableCard } from '@keel/ds/selectable-card';
import { SelectableCardGroup } from '@keel/ds/selectable-card-group';
import { SelectionToolbar } from '@keel/ds/selection-toolbar';
import { SliderField } from '@keel/ds/slider-field';
import { SplitButton } from '@keel/ds/split-button';
import { Stack } from '@keel/ds/stack';
import { StatCard } from '@keel/ds/stat-card';
import { StatGroup } from '@keel/ds/stat-group';
import { StatsPanel } from '@keel/ds/stats-panel';
import { Table } from '@keel/ds/table';
import { TableFrame } from '@keel/ds/table-frame';
import { TextField } from '@keel/ds/text-field';
import { entry, sample, section } from './catalogue';
import { pilotRequest, type Snapshot } from './pilot/workflow';

const owner = { name: 'Amira Patel', initials: 'AP', detail: 'Platform operations' };
const links = [
    { label: 'Reporting', links: [{ label: 'Work queue', href: '/pilot/', keywords: 'cases SLA' }, { label: 'Report workflow', href: '#reports' }] },
    { label: 'Design system', links: [{ label: 'Data table', href: '#datatable' }, { label: 'Stat card', href: '#statcard', keywords: 'metrics' }] },
];

function Submission({ children, submitLabel = 'Preview submission' }: { children: ReactNode; submitLabel?: string }) {
    const [receipt, send] = useReducer(
        (_receipt: string, event: { type: 'submit'; data: FormData } | { type: 'reset' }) =>
            event.type === 'reset' ? '' : [...event.data].map(([key, value]) => `${key}: ${value}`).join(', ') || 'No choices',
        '',
    );
    return <form className="composition-demo-form" onSubmit={event => {
        event.preventDefault();
        send({ type: 'submit', data: new FormData(event.currentTarget) });
    }} onReset={() => send({ type: 'reset' })}>
        <Stack>
            {children}
            <div className="demo-row"><Button type="submit">{submitLabel}</Button><Button type="reset" variant="outline">Reset</Button></div>
            {receipt && <small role="status">{receipt}</small>}
        </Stack>
    </form>;
}

function SelectableExample() {
    return <Submission>
        <SelectableCardGroup legend="Delivery schedule">
            <SelectableCard name="schedule" value="daily" type="radio" title="Daily" description="Every weekday at 09:00" defaultChecked />
            <SelectableCard name="schedule" value="weekly" type="radio" title="Weekly" description="Each Monday at 09:00" />
            <SelectableCard name="schedule" value="instant" type="radio" title="Instant" description="Unavailable on this plan" disabled />
        </SelectableCardGroup>
        <SelectableCardGroup legend="Included reports">
            <SelectableCard name="report" value="cases" title="Open cases" defaultChecked />
            <SelectableCard name="report" value="sla" title="SLA breaches" />
        </SelectableCardGroup>
    </Submission>;
}

function ColumnExample() {
    const columns = [{ id: 'name', label: 'Case', required: true }, { id: 'team', label: 'Team' }, { id: 'status', label: 'Status' }];
    const [visible, send] = useReducer(
        (_ids: string[], event: { type: 'columns'; ids: string[] }) => event.ids, ['name', 'team', 'status'],
    );
    const display = columns.filter(column => visible.includes(column.id));
    const cells = { name: 'SR-4201', team: 'Platform operations', status: 'Investigating' } as const;
    return <Stack>
        <div className="demo-row"><ColumnsChooser columns={columns} value={visible}
            onChange={ids => send({ type: 'columns', ids })} /></div>
        <TableFrame label="Case table frame">
            <Table aria-label="Case preview"><thead><tr>{display.map(column => <th key={column.id} scope="col">{column.label}</th>)}</tr></thead>
                <tbody><tr>{display.map(column => <td key={column.id}>{cells[column.id as keyof typeof cells]}</td>)}</tr></tbody></Table>
        </TableFrame>
    </Stack>;
}

function SelectionExample() {
    const [selected, send] = useReducer(
        (_count: number, event: 'select' | 'clear') => event === 'select' ? 3 : 0, 0,
    );
    return <Stack>
        <SelectionToolbar count={selected}><Button variant="ghost" disabled={!selected} onClick={() => send('clear')}>Clear selection</Button></SelectionToolbar>
        <Button onClick={() => send('select')}>Select three cases</Button>
    </Stack>;
}

const menuItems = [
    { id: 'daily', label: 'Daily report' },
    { id: 'weekly', label: 'Weekly report' },
    { id: 'monthly', label: 'Monthly report', disabled: true },
];
function MenuExample({ kind }: { kind: 'account' | 'menu' | 'split' }) {
    const [action, send] = useReducer((_action: string, event: { type: 'action'; name: string }) => event.name, '');
    const request = (id: string) => send({ type: 'action', name: id });
    const menu = { items: menuItems, onAction: request };
    return <Stack>
        <div className="demo-row">
            {kind === 'account' && <AccountMenu account={owner} {...menu}
                items={[{ id: 'profile', label: 'Profile' }, { id: 'settings', label: 'Settings' }]} />}
            {kind === 'menu' && <MenuButton label="Report frequency" {...menu} />}
            {kind === 'split' && <SplitButton label="Run daily report" onAction={() => request('daily')}
                menu={{ label: 'Other report frequencies', ...menu }} />}
        </div>
        {action && <small role="status">Selected {action}</small>}
    </Stack>;
}

function PreferencesExample() {
    const [weekly, send] = useReducer(
        (_weekly: boolean, event: { type: 'change'; checked: boolean }) => event.checked, true,
    );
    return <PreferencesCard title="Report notifications" preferences={[
        { id: 'weekly', label: 'Weekly summary', description: 'Every Monday morning', checked: weekly },
        { id: 'urgent', label: 'Urgent outage alerts', description: 'Required for on-call teams', checked: true, disabled: true },
    ]} onChange={(id, checked) => { if (id === 'weekly') send({ type: 'change', checked }); }} />;
}

function StrengthExample() {
    const [password, send] = useReducer(
        (_password: string, event: { type: 'edit'; value: string }) => event.value, '',
    );
    const score = password.length >= 12 ? 4 : password.length >= 8 ? 2 : 1;
    return <PasswordStrengthField label="Choose a password" value={password}
        labelAction={<a href="#passwordinput">Password guidelines</a>} hint="Use at least 12 characters."
        strength={password ? { score, label: score === 4 ? 'Strong' : score === 2 ? 'Fair' : 'Weak' } : undefined}
        onChange={event => send({ type: 'edit', value: event.target.value })} />;
}

type Stats = { period: string; attempt: number; phase: 'loading' | 'ready' | 'error'; snapshot?: Snapshot };
type StatsEvent = { type: 'period'; period: string } | { type: 'retry' }
    | { type: 'complete'; attempt: number; snapshot?: Snapshot };
function stats(state: Stats, event: StatsEvent): Stats {
    switch (event.type) {
        case 'period':
        case 'retry':
            return { ...state, period: event.type === 'period' ? event.period : state.period, phase: 'loading', attempt: state.attempt + 1 };
        case 'complete':
            return event.attempt === state.attempt ? { ...state, snapshot: event.snapshot ?? state.snapshot,
                phase: event.snapshot ? 'ready' : 'error' } : state;
    }
}

function StatsExample() {
    const [state, send] = useReducer(stats, { period: '7', attempt: 0, phase: 'loading' });
    useEffect(() => {
        const controller = new AbortController();
        const attempt = state.attempt;
        void pilotRequest<Snapshot>('cases?' + new URLSearchParams({ period: state.period }), { signal: controller.signal }).then(
            snapshot => send({ type: 'complete', attempt, snapshot }),
            () => { if (!controller.signal.aborted) send({ type: 'complete', attempt }); },
        );
        return () => controller.abort();
    }, [state.attempt, state.period]);
    return <StatsPanel title="Case intake" description="Matched cases in the selected period"
        controls={<Select label="Stats period" value={state.period}
            options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }]}
            onValueChange={event => { if (event.reason === 'select' && event.value) send({ type: 'period', period: event.value }); }} />}
        status={state.phase === 'error'
            ? { phase: 'error', message: state.snapshot ? 'Could not refresh stats. Showing previous values.' : 'Could not load stats.',
                onRetry: () => send({ type: 'retry' }) }
            : { phase: state.phase }}>
        <StatGroup label="Case counts">
            <StatCard label="Total" value={state.snapshot?.metrics.total ?? null} locale="en-GB" />
            <StatCard label="Active" value={state.snapshot?.metrics.active ?? null} locale="en-GB" />
        </StatGroup>
    </StatsPanel>;
}

type TeamLookup = { attempt: number; query: string; result: RemotePickerResult };
type TeamEvent = { type: 'query'; query: string } | { type: 'retry' }
    | { type: 'result'; attempt: number; result: RemotePickerResult };
function teamLookup(state: TeamLookup, event: TeamEvent): TeamLookup {
    if (event.type === 'result') {
        return event.attempt === state.attempt ? { ...state, result: event.result } : state;
    }
    if (event.type === 'query' && event.query === state.query) return state;
    return { attempt: state.attempt + 1, query: event.type === 'query' ? event.query : state.query, result: { phase: 'loading' } };
}

function LookupExample() {
    const [state, send] = useReducer(teamLookup, { attempt: 0, query: '', result: { phase: 'loading' } });
    useEffect(() => {
        const controller = new AbortController();
        const { attempt, query } = state;
        void pilotRequest<ComboboxOption[]>('teams?' + new URLSearchParams({ q: query }), { signal: controller.signal }).then(
            options => send({ type: 'result', attempt, result: { phase: 'ready', options } }),
            () => {
                if (!controller.signal.aborted) send({ type: 'result', attempt, result: { phase: 'error', message: 'Could not load teams.' } });
            },
        );
        return () => controller.abort();
    }, [state.attempt, state.query]);
    return <Submission>
        <RemotePicker label="Owning team" name="team" result={state.result} placeholder="Try OPS" clearable
            onQueryChange={query => send({ type: 'query', query })} onRetry={() => send({ type: 'retry' })} />
    </Submission>;
}

const currencyOptions = [{ value: 'GBP', label: 'GBP' }, { value: 'EUR', label: 'EUR' }, { value: 'USD', label: 'USD' }];

export const compositions = [
    entry('StatCard', 'Show a labelled result and an optional comparison.', <StatCard label="Open cases" value={1264} locale="en-GB"
        change={{ amount: -.08, comparison: 'vs previous week', tone: 'success' }} />, section('Data states',
        sample('Zero is a value', <StatCard label="Outages" value={0} />),
        sample('Unavailable', <StatCard label="Median response time" value={null} />))),
    entry('StatGroup', 'Arrange related statistics with wrapping at narrow widths.', <StatGroup label="Queue totals">
        <StatCard label="Open" value={109} /><StatCard label="Overdue" value={23} tone="danger" /><StatCard label="Resolved" value={81} />
    </StatGroup>),
    entry('DetailsList', 'Display labelled details as a responsive definition list.', <DetailsList items={[
        { label: 'Case', value: 'SR-4201' }, { label: 'Team', value: owner.detail },
        { label: 'Assigned to', value: <IdentityRow {...owner} /> }, { label: 'Resolved at' },
    ]} />),
    entry('IdentityRow', 'Pair an avatar with a person or team’s identifying information.', <IdentityRow {...owner} action={<a href="/pilot/">Cases</a>} />),
    entry('ProfileCard', 'Show an identity and its related actions in a card.', <ProfileCard {...owner} title="Case owner"
        footer={<SectionFooter note="On call" actions={<Button variant="outline">View profile</Button>} />} />),
    entry('ProgressCard', 'Present progress to a target or a breakdown with labelled segments.',
        <ProgressCard title="SLA compliance" label="Cases on time" value={87} max={100} />,
        section('Display variants',
            sample('Ring', <ProgressCard title="Review progress" label="Reviews completed" variant="ring" value={8} max={10} />),
            sample('Breakdown', <ProgressCard title="Cases by status" label="Status total" segments={[
                { label: 'Open', value: 16 }, { label: 'Investigating', value: 12, tone: 'warning' },
                { label: 'Resolved', value: 44, tone: 'success' },
            ]} />))),
    entry('SectionedCard', 'Add a heading, body, optional media and a separate footer.', <SectionedCard title="Weekly report" description="Service desk operations"
        actions={<Badge variant="light">Draft</Badge>} footer={<SectionFooter actions={<Button variant="outline">Open report</Button>} />}>
        24 cases are awaiting review.
    </SectionedCard>),
    entry('TableFrame', 'Give a table its own named, keyboard-reachable scroll region.', <TableFrame label="Team workload">
        <Table aria-label="Workload" stickyHeader><thead><tr><th scope="col">Owner</th><th scope="col">Weekly target</th></tr></thead>
            <tbody><tr><td><IdentityRow {...owner} /></td><td><Progress label="Cases reviewed" value={14} max={20} /></td></tr></tbody></Table>
    </TableFrame>),
    entry('SelectableCard', 'Use the whole card as a native checkbox or radio label.', <SelectableExample />),
    entry('SelectableCardGroup', 'Label a group of checkable cards with a fieldset and legend.', <SelectableExample />),
    entry('FilterToolbar', 'Lay out filter fields, additional choices and form actions.', <FilterToolbar label="Report filters"
        onSubmit={event => event.preventDefault()} actions={<><Button type="reset" variant="ghost">Reset</Button><Button type="submit">Apply</Button></>}
        additional={<FilterChip name="closed" value="yes">Include resolved</FilterChip>}>
        <TextField name="query" label="Case title" />
    </FilterToolbar>),
    entry('SelectionToolbar', 'Keep selection actions in a stable place as the count changes.', <SelectionExample />),
    entry('CardGrid', 'Let cards wrap as their available space changes.', <CardGrid>
        <SectionedCard title="Reporting"><a href="#reports">Open reports</a></SectionedCard>
        <SectionedCard title="Service desk"><a href="/pilot/">Open queue</a></SectionedCard>
    </CardGrid>),
    entry('SectionHeader', 'Give a section a heading, description and related actions.', <SectionHeader title="Reports" description="Operations team"
        actions={<Button variant="outline">New report</Button>} />),
    entry('SectionFooter', 'Place a note and actions at the end of a section.', <SectionFooter note="Changes apply to this view."
        actions={<><Button variant="ghost">Cancel</Button><Button>Save</Button></>} />),
    entry('PasswordStrengthField', 'Show a supplied password strength score and an action alongside the label.', <StrengthExample />),
    entry('ColumnsChooser', 'Toggle optional columns while keeping required columns visible.', <ColumnExample />),
    entry('AccountMenu', 'Open account commands from an identity row.', <MenuExample kind="account" />),
    entry('MenuButton', 'Open a keyboard-navigable action menu from a labelled button.', <MenuExample kind="menu" />),
    entry('SplitButton', 'Put a primary action next to its alternatives.', <MenuExample kind="split" />),
    entry('PreferencesCard', 'Group preferences with accessible descriptions and disabled states.', <PreferencesExample />),
    entry('MoneyField', 'Pair a native amount and currency field with separate form values.', <Submission>
        <MoneyField label="Monthly budget" name="amount" defaultValue={125.5} min={0} required currencies={currencyOptions}
            currency={{ name: 'currency', defaultValue: 'GBP' }} />
    </Submission>),
    entry('SliderField', 'Edit one number using either a precise field or a slider.', <Submission>
        <SliderField label="Capacity" name="capacity" min={0} max={100} step={5} defaultValue={25} />
    </Submission>),
    entry('StatsPanel', 'Keep stats and controls together through loading and failure.', <StatsExample />),
    entry('NavigationList', 'Group links and search labels, group names and keywords.', <NavigationList label="Workspace" groups={links} current="/pilot/" />),
    entry('RemotePicker', 'Use the application’s lookup results in a single or multiple choice field.', <LookupExample />),
];
