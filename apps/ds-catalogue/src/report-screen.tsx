import { useEffect, useReducer, useRef } from 'react';
import { Button } from '@keel/ds/button';
import type { ComboboxOption } from '@keel/ds/combobox';
import { ConfirmDialog } from '@keel/ds/confirm-dialog';
import { DataTable, type Column } from '@keel/ds/data-table';
import { MultiSelect } from '@keel/ds/multi-select';
import { Select } from '@keel/ds/select';
import { Stack } from '@keel/ds/stack';
import { TextField } from '@keel/ds/text-field';

const teams = [
    { value: 'FIN', label: 'Finance' },
    { value: 'OPS', label: 'Operations' },
    { value: 'PROD', label: 'Product' },
];
const statuses = [
    { value: '', label: 'All statuses' },
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
];
const reports = [
    { id: 'revenue', title: 'Monthly revenue', team: 'FIN', status: 'published', views: 1264 },
    { id: 'expenses', title: 'Quarterly expenses', team: 'FIN', status: 'draft', views: 38 },
    { id: 'cash', title: 'Cash flow', team: 'FIN', status: 'published', views: 284 },
    { id: 'support', title: 'Support requests', team: 'OPS', status: 'published', views: 156 },
    { id: 'response', title: 'Response times', team: 'OPS', status: 'draft', views: 83 },
    { id: 'activation', title: 'Product activation', team: 'PROD', status: 'published', views: 460 },
    { id: 'retention', title: 'Customer retention', team: 'PROD', status: 'published', views: 520 },
];
type Report = (typeof reports)[number];
type Filters = { title: string; status: string; teamIds: string[] };
type Lookup =
    | { phase: 'loading'; attempt: number; query: string }
    | { phase: 'ready'; attempt: number; options: readonly ComboboxOption[] };
type Archive = { report: Report; phase: 'ready' | 'pending' | 'failed' };
type State = { filters: Filters; lookup: Lookup; archive: Archive | null; archivedIds: string[]; tableVersion: number; message: string };
type Event =
    | { type: 'search'; query: string }
    | { type: 'results'; attempt: number; options: readonly ComboboxOption[] }
    | { type: 'apply'; filters: Filters }
    | { type: 'restore-teams' | 'reset' | 'dismiss-archive' }
    | { type: 'review-archive'; report: Report }
    | { type: 'archive-started' | 'archive-failed' | 'archive-completed'; report: Report };
const defaults: Filters = { title: '', status: '', teamIds: [] };
const initial: State = {
    filters: defaults,
    lookup: { phase: 'ready', attempt: 0, options: teams },
    archive: null,
    archivedIds: [],
    tableVersion: 0,
    message: '',
};
function reportWorkflow(state: State, event: Event): State {
    switch (event.type) {
        case 'search':
            return { ...state, lookup: { phase: 'loading', attempt: state.lookup.attempt + 1, query: event.query } };
        case 'results':
            if (state.lookup.phase !== 'loading' || state.lookup.attempt !== event.attempt) return state;
            return { ...state, lookup: { phase: 'ready', attempt: event.attempt, options: event.options } };
        case 'restore-teams':
            return { ...state, lookup: { phase: 'ready', attempt: state.lookup.attempt + 1, options: teams } };
        case 'apply': {
            const { title, status, teamIds } = event.filters;
            return { ...state, filters: event.filters,
                message: `Applied filters. Report name: ${title || 'Any'}. Status: ${status || 'Any'}. Team IDs: ${teamIds.join(', ') || 'Any'}.` };
        }
        case 'reset':
            return { ...state, filters: defaults, tableVersion: state.tableVersion + 1, message: 'Filters reset.',
                lookup: { phase: 'ready', attempt: state.lookup.attempt + 1, options: teams } };
        case 'review-archive':
            return { ...state, archive: { report: event.report, phase: 'ready' }, message: '' };
        case 'dismiss-archive':
            return state.archive?.phase === 'pending' ? state : { ...state, archive: null };
        case 'archive-started':
            return { ...state, archive: { report: event.report, phase: 'pending' } };
        case 'archive-failed':
            return { ...state, archive: { report: event.report, phase: 'failed' } };
        case 'archive-completed':
            return { ...state, archive: null, archivedIds: [...state.archivedIds, event.report.id],
                message: `${event.report.title} archived.` };
    }
}

function pause(ms: number) {
    return new Promise<void>(resolve => setTimeout(resolve, ms));
}

export function ReportScreen() {
    const [state, send] = useReducer(reportWorkflow, initial);
    const { filters, lookup, archive } = state;
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (state.archivedIds.length) heading.current?.focus();
    }, [state.archivedIds]);
    useEffect(() => {
        if (lookup.phase !== 'loading') return;
        const query = lookup.query.trim().toLowerCase();
        // Simulate a transport that can deliver an older request after a newer one.
        void pause(query.length <= 1 ? 900 : 450).then(() => {
            const options = teams.filter(team =>
                team.label.toLowerCase().includes(query) || team.value.toLowerCase().includes(query));
            send({ type: 'results', attempt: lookup.attempt, options });
        });
    }, [lookup]);

    const rows = reports.filter(row =>
        !state.archivedIds.includes(row.id) &&
        row.title.toLowerCase().includes(filters.title.toLowerCase()) &&
        (!filters.status || row.status === filters.status) &&
        (!filters.teamIds.length || filters.teamIds.includes(row.team)));
    const columns: Column<Report>[] = [
        { key: 'title', header: 'Report', value: row => row.title, sortable: true },
        { key: 'team', header: 'Team', value: row => teams.find(team => team.value === row.team)!.label },
        { key: 'status', header: 'Status', value: row => row.status === 'draft' ? 'Draft' : 'Published' },
        { key: 'views', header: 'Views', value: row => row.views, sortable: true, numeric: true },
        { key: 'action', header: 'Actions', value: () => '', render: row => row.status === 'draft' && (
            <Button variant="ghost" controlSize="small" aria-label={`Archive ${row.title}`}
                onClick={() => send({ type: 'review-archive', report: row })}>Archive</Button>
        ) },
    ];

    return (
        <div className="ui-theme report-screen">
            <h1 ref={heading} tabIndex={-1}>Reports</h1>
            <p className="intro">Filter the sample reports, sort the results or archive a draft.</p>
            <Stack>
                <form aria-label="Report filters"
                    onReset={() => send({ type: 'reset' })}
                    onSubmit={event => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        send({ type: 'apply', filters: {
                            title: String(data.get('title') ?? '').trim(),
                            status: String(data.get('status') ?? ''),
                            teamIds: data.getAll('team').map(String),
                        } });
                    }}>
                    <div className="report-fields">
                        <TextField name="title" label="Report name" />
                        <Select name="status" label="Status" options={statuses} defaultValue="" />
                        <MultiSelect name="team" label="Teams" placeholder="Search by name or code"
                            filterOptions={false}
                            loading={lookup.phase === 'loading'}
                            options={lookup.phase === 'ready' ? lookup.options : teams}
                            onInputValueChange={event => {
                                if (event.reason === 'input') send({ type: 'search', query: event.value });
                                if (event.reason === 'select' || event.reason === 'blur')
                                    send({ type: 'restore-teams' });
                            }} />
                    </div>
                    <div className="demo-row">
                        <Button type="submit">Apply filters</Button>
                        <Button type="reset" variant="outline">Reset filters</Button>
                    </div>
                </form>
                <div role="status">{state.message || `${rows.length} reports`}</div>
                <DataTable key={state.tableVersion} caption="Report results" rows={rows}
                    columns={columns} rowKey={row => row.id} pageSize={4} striped />
            </Stack>
            <ConfirmDialog
                open={archive !== null}
                onOpenChange={open => { if (!open) send({ type: 'dismiss-archive' }); }}
                title={archive ? `Archive ${archive.report.title}?` : 'Archive report'}
                description="Archiving removes this draft from the sample report list."
                confirmLabel="Archive draft"
                pendingLabel="Archiving…"
                onConfirm={async () => {
                    if (!archive) return;
                    send({ type: 'archive-started', report: archive.report });
                    await pause(650);
                    if (archive.phase !== 'failed') throw new Error('Sample archive request failed');
                    send({ type: 'archive-completed', report: archive.report });
                }}
                onConfirmError={() => { if (archive) send({ type: 'archive-failed', report: archive.report }); }}
            />
        </div>
    );
}
