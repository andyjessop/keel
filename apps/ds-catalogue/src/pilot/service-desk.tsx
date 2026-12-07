import { memo, useCallback, useEffect, useReducer, useRef } from 'react';
import { AccountMenu } from '@keel/ds/account-menu';
import { Alert } from '@keel/ds/alert';
import { Badge } from '@keel/ds/badge';
import { Button } from '@keel/ds/button';
import { Checkbox } from '@keel/ds/checkbox';
import type { ComboboxOption } from '@keel/ds/combobox';
import { ConfirmDialog } from '@keel/ds/confirm-dialog';
import { Drawer } from '@keel/ds/drawer';
import { FilterChip } from '@keel/ds/filter-chip';
import { LineChart } from '@keel/ds/line-chart';
import { ColumnsChooser } from '@keel/ds/columns-chooser';
import { DetailsList } from '@keel/ds/details-list';
import { FilterToolbar } from '@keel/ds/filter-toolbar';
import { IdentityRow } from '@keel/ds/identity-row';
import { MenuButton } from '@keel/ds/menu-button';
import { NavigationList } from '@keel/ds/navigation-list';
import { ProfileCard } from '@keel/ds/profile-card';
import { ProgressCard } from '@keel/ds/progress-card';
import { RemotePicker } from '@keel/ds/remote-picker';
import { SectionFooter } from '@keel/ds/section-footer';
import { SectionHeader } from '@keel/ds/section-header';
import { SelectionToolbar } from '@keel/ds/selection-toolbar';
import { SplitButton } from '@keel/ds/split-button';
import { StatCard } from '@keel/ds/stat-card';
import { StatGroup } from '@keel/ds/stat-group';
import { StatsPanel } from '@keel/ds/stats-panel';
import { TableFrame } from '@keel/ds/table-frame';
import { Select } from '@keel/ds/select';
import { Table } from '@keel/ds/table';
import { TextField } from '@keel/ds/text-field';
import {
    caseParams, columns, columnKeys, initial, pilotRequest, selectionLimit, statuses, workflow,
    type Case, type Column, type Snapshot, type Status, type WorkspaceSettings,
} from './workflow';
import { PassphrasePreview, WorkspaceSettingsForm } from './workspace-settings';
import { downloadCasePage, downloadSummary } from './queue-download';

const periods = [7, 14, 30, 60].map(period => ({ value: String(period), label: `Last ${period} days` }));
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const timestamp = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const count = new Intl.NumberFormat('en-GB');
const presets: Record<string, Status[]> = { all: [], active: ['open', 'investigating'], resolved: ['resolved'] };
const destinations = [{ label: 'Operations', links: [
    { label: 'Queue at a glance', href: '#queue-overview', keywords: 'metrics stats totals' },
    { label: 'Work queue', href: '#work-queue', keywords: 'cases table' },
    { label: 'SLA outlook', href: '#sla-outlook', keywords: 'deadlines cost target' },
] }];

function statusBadge(item: Case) {
    return <Badge variant="light" tone={item.status === 'resolved' ? 'success' : item.status === 'investigating' ? 'warning' : 'info'}>
        {statuses[item.status]}
    </Badge>;
}

function caseCell(item: Case, column: Column) {
    switch (column) {
        case 'team':
            return <IdentityRow name={item.teamLabel} initials={item.team} detail={item.region} />;
        case 'priority':
            return <Badge variant="light" tone={item.priority === 'P1' ? 'danger' : 'neutral'}>{item.priority}</Badge>;
        case 'opened':
            return <time dateTime={item.opened}>{timestamp.format(new Date(item.opened))}</time>;
        case 'due':
            return <><time dateTime={item.due}>{timestamp.format(new Date(item.due))}</time>
                {Boolean(item.overdue) && <div className="due-status"><Badge variant="light" tone="danger">Overdue</Badge></div>}</>;
    }
}

function Summary({ data }: { data: Snapshot }) {
    const { metrics, previous, period } = data;
    const within = metrics.active ? (metrics.active - metrics.overdue) / metrics.active : null;
    const resolved = metrics.total ? metrics.resolved / metrics.total : null;
    function comparison(value: number | null, before: number | null | undefined, favourable?: 'up' | 'down') {
        if (value === null || !before) return;
        const amount = (value - before) / before;
        const tone = !favourable || amount === 0 ? 'neutral' as const
            : (amount > 0) === (favourable === 'up') ? 'success' as const : 'danger' as const;
        return { amount, tone, comparison: `vs prior ${period} days` };
    }
    return (
        <div className="overview">
            <StatGroup label="Queue totals">
                <StatCard label="Matching cases" value={metrics.total} locale="en-GB"
                    change={comparison(metrics.total, previous?.total)} indicator="Cases opened in this period" />
                <StatCard label="Active" value={metrics.active} locale="en-GB"
                    change={comparison(metrics.active, previous?.active)} indicator="Open or investigating" />
                <StatCard label="Overdue" value={metrics.overdue} locale="en-GB" tone={metrics.overdue ? 'danger' : undefined}
                    change={comparison(metrics.overdue, previous?.overdue, 'down')} indicator="Active beyond their deadline" />
                <StatCard label="Critical open" value={metrics.critical} locale="en-GB"
                    change={comparison(metrics.critical, previous?.critical, 'down')} indicator="Active priority-one cases" />
                <StatCard label="Within SLA" value={within} locale="en-GB"
                    format={{ style: 'percent', maximumFractionDigits: 1 }} indicator="Share of active cases" />
                <StatCard label="Resolved" value={metrics.resolved} locale="en-GB"
                    change={comparison(metrics.resolved, previous?.resolved)} indicator="Cases closed from this period" />
                <StatCard label="Resolution rate" value={resolved} locale="en-GB"
                    format={{ style: 'percent', maximumFractionDigits: 1 }} indicator="Share of matching cases resolved" />
                <StatCard label="Median time to resolve" value={metrics.medianHours} locale="en-GB"
                    format={{ style: 'unit', unit: 'hour', maximumFractionDigits: 1 }}
                    change={comparison(metrics.medianHours, previous?.medianHours, 'down')} indicator="Across resolved cases" />
            </StatGroup>
        </div>
    );
}

const Analytics = memo(function Analytics({ data, settings, onTeam, updating }: {
    data: Snapshot;
    settings: WorkspaceSettings;
    onTeam: (code: string) => void;
    updating: boolean;
}) {
    const max = data.breakdown[0]?.count ?? 1;
    const withinSla = data.metrics.active - data.metrics.overdue;
    const percentage = data.metrics.active ? Math.round(100 * withinSla / data.metrics.active) : undefined;
    return (
        <div className="analytics">
            {settings.showIntake && <section className="panel trend" aria-labelledby="trend-heading">
                <h3 id="trend-heading">Case intake</h3>
                <p>Matching cases by opened date</p>
                {data.metrics.total > 0 ? (
                    <LineChart label="Matching cases opened per day" seriesLabel="Cases opened"
                        points={data.trend.map(point => ({ x: point.date, y: point.count }))}
                        formatX={seconds => date.format(seconds * 1000)} />
                ) : <p>No cases in this period.</p>}
            </section>}
            <section id="sla-outlook">
                <ProgressCard title="SLA outlook" label="Active cases by deadline"
                    description={percentage === undefined ? 'No active cases'
                        : `${percentage}% within SLA · target ${settings.slaTarget}%`}
                    segments={[
                        { label: 'Within SLA', value: withinSla, tone: 'success' },
                        { label: 'Overdue', value: data.metrics.overdue, tone: 'danger' },
                    ]}
                    footer={settings.overdueCost > 0 ? <StatCard label="Estimated overdue cost" locale="en-GB"
                        value={settings.overdueCost * data.metrics.overdue}
                        format={{ style: 'currency', currency: settings.currency }} /> : undefined} />
            </section>
            <ProgressCard title="Priority mix" label="Matching cases by priority"
                segments={(['P1', 'P2', 'P3', 'P4'] as const).map((priority, index) => ({
                    label: priority,
                    value: data.priorities.find(group => group.priority === priority)?.count ?? 0,
                    tone: (['danger', 'warning', 'accent', 'neutral'] as const)[index],
                }))} />
            {settings.showWorkload && <section className="panel workload" aria-labelledby="workload-heading">
                <h3 id="workload-heading">Active by team</h3>
                {data.breakdown.length ? (
                    <ul>
                        {data.breakdown.map(team => (
                            <li key={team.code}>
                                <Button variant="ghost" disabled={updating} aria-label={`Filter queue to ${team.label}`}
                                    onClick={() => onTeam(team.code)}>{team.label}</Button><strong>{team.count}</strong>
                                <meter min={0} value={team.count} max={max} aria-label={`Active cases for ${team.label}`} />
                            </li>
                        ))}
                    </ul>
                ) : <p>No active cases match these filters.</p>}
            </section>}
        </div>
    );
});

export function ServiceDesk() {
    const [state, send] = useReducer(workflow, initial);
    const { applied, draft, list, lookup, overlay, selected, settings } = state;
    const queueHeading = useRef<HTMLHeadingElement>(null);
    const data = list.phase === 'ready' ? list.data : undefined;
    const detail = overlay.kind === 'details' ? overlay.item : undefined;
    const resolving = overlay.kind === 'resolve' ? overlay : undefined;
    const editingSettings = overlay.kind === 'settings' ? overlay : undefined;
    const drillIntoTeam = useCallback((code: string) => {
        queueHeading.current?.focus();
        send({ type: 'team-drilldown', code });
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const attempt = state.attempt;
        void pilotRequest<Snapshot>('cases?' + caseParams(applied), { signal: controller.signal }).then(
            data => send({ type: 'list-result', attempt, result: { phase: 'ready', data } }),
            () => {
                if (!controller.signal.aborted) send({ type: 'list-result', attempt,
                    result: { phase: 'failed', message: 'Could not load the work queue.' } });
            },
        );
        return () => controller.abort();
    }, [applied, state.attempt]);

    useEffect(() => {
        const controller = new AbortController();
        const attempt = lookup.attempt;
        const params = new URLSearchParams({ q: lookup.query });
        void pilotRequest<ComboboxOption[]>('teams?' + params, { signal: controller.signal }).then(
            options => send({ type: 'lookup-result', attempt, result: { phase: 'ready', options } }),
            () => {
                if (!controller.signal.aborted) send({ type: 'lookup-result', attempt,
                    result: { phase: 'failed', message: 'Could not load teams.' } });
            },
        );
        return () => controller.abort();
    }, [lookup.attempt, lookup.query]);

    useEffect(() => {
        if (state.notice?.type === 'resolved') queueHeading.current?.focus();
    }, [state.notice]);

    async function resolve() {
        if (!resolving) return;
        send({ type: 'start-resolve' });
        try {
            const result = await pilotRequest<{ updated: number }>('resolve', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids: resolving.ids }),
            });
            send({ type: 'resolved', count: result.updated });
        } catch (error) {
            send({ type: 'resolve-failed' });
            throw error;
        }
    }

    const pageIds = data?.rows.filter(item => item.status !== 'resolved').map(item => item.id) ?? [];
    const selectedOnPage = pageIds.filter(id => selected.includes(id)).length;
    const visible = columnKeys.filter(column => state.visibleColumns.includes(column));

    return (
        <div className="ui-theme service-desk" data-ui-theme={state.theme} data-ui-density={settings.density}>
            <a className="skip-link" href="#work-queue">Skip to work queue</a>
            <header className="desk-header">
                <a href="/" className="desk-brand"><img src="/keel.svg" alt="" width="28" height="28" /> Keel catalogue</a>
                <span>Operations / Service desk</span>
                <div className="button-row">
                    <Button variant="ghost" aria-pressed={state.theme === 'dark'} onClick={() => send({ type: 'toggle-theme' })}>Dark mode</Button>
                    <AccountMenu label="Workspace menu" account={{ name: 'Operations', initials: 'OP' }}
                        items={[{ id: 'settings', label: 'Workspace settings' }]}
                        onAction={() => send({ type: 'settings' })} />
                </div>
            </header>
            <main className="desk-main">
                <div className="desk-title">
                    <SectionHeader title="Service desk" heading="h1"
                        description="Monitor incoming cases, review SLA deadlines and resolve work across teams."
                        actions={<SplitButton label="Export page CSV" disabled={!data?.rows.length}
                            onAction={() => { if (data) downloadCasePage(data); }}
                            menu={{ label: 'More export options', items: [{ id: 'summary', label: 'Export summary CSV' }],
                                onAction: () => { if (data) downloadSummary(data); } }} />} />
                    <details className="desk-jump">
                        <summary>Jump to a section</summary>
                        <NavigationList label="Dashboard sections" groups={destinations} />
                    </details>
                </div>
                <FilterToolbar className="filters" label="Queue filters" onReset={() => send({ type: 'reset' })}
                    onSubmit={event => {
                        event.preventDefault();
                        const values = new FormData(event.currentTarget);
                        send({ type: 'apply', filters: {
                            search: String(values.get('search') ?? '').trim(),
                            period: String(values.get('period') ?? ''),
                            statuses: values.getAll('status') as Status[],
                            teams: values.getAll('team').map(String),
                        } });
                    }}
                    additional={<fieldset>
                        <legend>Status</legend>
                        <div className="button-row">
                            {(Object.keys(statuses) as Status[]).map(status => (
                                <FilterChip key={status} name="status" value={status} checked={draft.statuses.includes(status)}
                                    onChange={event => send({ type: 'status', value: status, checked: event.target.checked })}>
                                    {statuses[status]}
                                </FilterChip>
                            ))}
                        </div>
                    </fieldset>}
                    actions={<>
                        <MenuButton label="Queue presets" triggerVariant="outline"
                            items={[{ id: 'all', label: 'All statuses' }, { id: 'active', label: 'Active cases' }, { id: 'resolved', label: 'Resolved cases' }]}
                            onAction={id => send({ type: 'status-preset', statuses: presets[id] })} />
                        <Button type="reset" variant="ghost">Reset</Button><Button type="submit">Apply filters</Button>
                    </>}>
                    <TextField name="search" label="Find a case" type="search" placeholder="Title or case ID" maxLength={100}
                        value={draft.search} onChange={event => send({ type: 'edit', field: 'search', value: event.target.value })} />
                    <RemotePicker multiple label="Teams" name="team" value={draft.teams} placeholder="Search name or code"
                        query={lookup.query}
                        result={lookup.result.phase === 'failed' ? { phase: 'error', message: lookup.result.message } : lookup.result}
                        onRetry={() => send({ type: 'lookup-retry' })}
                        onValueChange={event => { if (event.reason !== 'reset') send({ type: 'teams', value: event.value }); }}
                        onQueryChange={query => send({ type: 'team-query', query })} />
                    <Select label="Opened" name="period" options={periods} value={draft.period} defaultValue={initial.draft.period}
                        onValueChange={event => {
                            if (event.reason === 'select' && event.value)
                                send({ type: 'edit', field: 'period', value: event.value });
                        }} />
                </FilterToolbar>

                <div id="queue-overview">
                    <StatsPanel title="Queue at a glance"
                        description={list.phase === 'failed' ? state.snapshot ? 'Showing the previous totals.' : 'Totals unavailable.'
                            : state.snapshot && `${state.snapshot.period} days to ${date.format(new Date(state.snapshot.asOf))} · UTC${state.snapshot.previous ? '' : ' · prior period unavailable'}`}
                        status={list.phase === 'loading' ? { phase: 'loading', message: 'Updating queue and charts…' } : undefined}>
                        {state.snapshot && <Summary data={state.snapshot} />}
                    </StatsPanel>
                </div>
                <div className="desk-workspace">
                    <section className="panel queue" aria-labelledby="work-queue">
                        <div className="queue-heading">
                            <div>
                                <h2 id="work-queue" tabIndex={-1} ref={queueHeading}>Work queue</h2>
                                <p role="status">{data && `${count.format(data.metrics.total)} matching cases`}</p>
                            </div>
                            <SelectionToolbar count={selected.length}>
                                <Button variant="ghost" disabled={!selected.length}
                                    onClick={() => send({ type: 'clear-selection' })}>Clear selection</Button>
                                <Button disabled={!selected.length}
                                    onClick={() => send({ type: 'resolve' })}>Resolve selected</Button>
                                <ColumnsChooser columns={columnKeys.map(id => ({ id, label: columns[id] }))}
                                    value={visible} onChange={ids => send({ type: 'columns', ids })} />
                            </SelectionToolbar>
                        </div>
                        <TableFrame className="queue-scroll" label="Scrollable work queue" aria-busy={list.phase === 'loading'}>
                            <Table stickyHeader striped aria-label="Cases">
                                <thead><tr>
                                    <th scope="col">
                                        <Checkbox aria-label="Select unresolved cases on this page" disabled={!pageIds.length}
                                            checked={pageIds.length > 0 && selectedOnPage === pageIds.length}
                                            indeterminate={selectedOnPage > 0 && selectedOnPage < pageIds.length}
                                            onChange={event => send({ type: 'toggle-rows', ids: pageIds, checked: event.target.checked })} />
                                    </th>
                                    <th scope="col">Case</th>
                                    <th scope="col">Status</th>
                                    {visible.map(column => <th key={column} scope="col"
                                        aria-sort={applied.sort === column ? applied.direction === 'asc' ? 'ascending' : 'descending' : undefined}>
                                        <button type="button" className="ui-sort"
                                            onClick={() => send({ type: 'sort', column })}>
                                            {columns[column]} <span aria-hidden="true">{applied.sort === column ? applied.direction === 'asc' ? '↑' : '↓' : '↕'}</span>
                                        </button>
                                    </th>)}
                                </tr></thead>
                                <tbody>
                                    {list.phase === 'loading' && <tr><td colSpan={3 + visible.length}>Loading cases…</td></tr>}
                                    {list.phase === 'failed' && <tr><td colSpan={3 + visible.length}>
                                        <Alert tone="danger" role="alert" action={<Button onClick={() => {
                                            queueHeading.current?.focus();
                                            send({ type: 'retry' });
                                        }}>Retry queue</Button>}>{list.message}</Alert>
                                    </td></tr>}
                                    {data?.rows.length === 0 && <tr><td colSpan={3 + visible.length}>No cases match these filters.</td></tr>}
                                    {data?.rows.map(item => (
                                        <tr key={item.id} data-selected={selected.includes(item.id) || undefined}>
                                            <td><Checkbox aria-label={`Select SR-${item.id}`} checked={selected.includes(item.id)} disabled={item.status === 'resolved'}
                                                onChange={event => send({ type: 'toggle-rows', ids: [item.id], checked: event.target.checked })} /></td>
                                            <td className="case-cell">
                                                <Button variant="ghost" aria-label={`View SR-${item.id}: ${item.title}`}
                                                    onClick={() => send({ type: 'details', item })}>{item.title}</Button>
                                                <small>SR-{item.id}</small>
                                            </td>
                                            <td>{statusBadge(item)}</td>
                                            {visible.map(column => <td key={column}>{caseCell(item, column)}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </TableFrame>
                        <nav className="queue-footer" aria-label="Work queue pages">
                            <span>{data ? `Page ${data.page} of ${data.pages}` : 'Page updating'}</span>
                            <div className="button-row">
                                <Button variant="outline" aria-disabled={!data || data.page <= 1}
                                    onClick={() => { if (data && data.page > 1) send({ type: 'page', page: data.page - 1 }); }}>Previous</Button>
                                <Button variant="outline" aria-disabled={!data || data.page >= data.pages}
                                    onClick={() => { if (data && data.page < data.pages) send({ type: 'page', page: data.page + 1 }); }}>Next</Button>
                            </div>
                        </nav>
                        <p className="queue-message" role="status">
                            {state.notice?.type === 'selection-limit' && `Select up to ${selectionLimit} cases at a time.`}
                            {state.notice?.type === 'resolved' && (state.notice.count === 0
                                ? 'The selected cases were already resolved.'
                                : state.notice.count === 1 ? '1 case resolved.' : `${state.notice.count} cases resolved.`)}
                        </p>
                    </section>
                    {state.snapshot && <Analytics data={state.snapshot} settings={settings} onTeam={drillIntoTeam} updating={!data} />}
                </div>
                <PassphrasePreview sample={state.sample} onSample={sample => send({ type: 'preview-sample', sample })} />
            </main>
            <Drawer open={Boolean(detail)} onOpenChange={open => { if (!open) send({ type: 'dismiss' }); }}
                title={detail ? `SR-${detail.id}` : 'Case details'}>
                {detail && <div className="case-details">
                    <h3>{detail.title}</h3>
                    <div className="button-row">{statusBadge(detail)}{caseCell(detail, 'priority')}</div>
                    <ProfileCard title="Owning team" name={detail.teamLabel} initials={detail.team} detail={detail.region} />
                    <DetailsList items={[
                        { label: 'Opened · UTC', value: caseCell(detail, 'opened') },
                        { label: 'SLA deadline · UTC', value: caseCell(detail, 'due') },
                        ...(detail.resolved ? [{ label: 'Resolved · UTC', value: timestamp.format(new Date(detail.resolved)) }] : []),
                    ]} />
                    <SectionFooter actions={<Button variant="outline" onClick={() => send({ type: 'dismiss' })}>Close case details</Button>} />
                </div>}
            </Drawer>
            <Drawer open={Boolean(editingSettings)} onOpenChange={open => { if (!open) send({ type: 'dismiss' }); }}
                title="Workspace settings" className="desk-settings-drawer">
                {editingSettings && <WorkspaceSettingsForm settings={settings} charts={editingSettings.charts}
                    onPreference={(id, checked) => send({ type: 'chart-preference', id, checked })}
                    onApply={values => send({ type: 'apply-settings', values })}
                    onCancel={() => send({ type: 'dismiss' })} />}
            </Drawer>
            <ConfirmDialog open={Boolean(resolving)} onOpenChange={open => { if (!open) send({ type: 'dismiss' }); }}
                title={resolving?.ids.length === 1 ? 'Resolve 1 case?' : `Resolve ${resolving?.ids.length ?? 0} cases?`}
                description="The selected cases will be marked resolved, including any selected on earlier pages."
                confirmLabel="Resolve cases" pendingLabel="Resolving…" onConfirm={resolve}
                statusMessage={resolving?.phase === 'failed' ? 'Could not resolve the cases. Try again.' : undefined} />
        </div>
    );
}
