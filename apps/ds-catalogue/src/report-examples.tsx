import { useReducer } from 'react';
import { Button } from '@keel/ds/button';
import { DataTable } from '@keel/ds/data-table';
import { FileInput } from '@keel/ds/file-input';
import { FilterChip } from '@keel/ds/filter-chip';
import { Highlight } from '@keel/ds/highlight';
import { Stack } from '@keel/ds/stack';
import { TextField } from '@keel/ds/text-field';

const reports = [
    { name: 'Monthly revenue', status: 'Published', views: 1264 },
    { name: 'Quarterly revenue', status: 'Draft', views: 38 },
    { name: 'Support requests', status: 'Published', views: 156 },
];
type Filter = { query: string; statuses: string[] };
type Event = { type: 'search'; query: string } | { type: 'toggle'; status: string };
function filter(state: Filter, event: Event): Filter {
    if (event.type === 'search') return { ...state, query: event.query };
    const statuses = state.statuses.includes(event.status)
        ? state.statuses.filter((status) => status !== event.status)
        : [...state.statuses, event.status];
    return { ...state, statuses };
}
export function ReportFilters() {
    const [state, send] = useReducer(filter, { query: '', statuses: [] });
    const rows = reports.filter(
        (row) =>
            (!state.statuses.length || state.statuses.includes(row.status)) &&
            row.name.toLowerCase().includes(state.query.toLowerCase()),
    );
    return (
        <Stack>
            <TextField
                label="Find reports"
                value={state.query}
                onChange={(event) => send({ type: 'search', query: event.target.value })}
            />
            <fieldset>
                <legend>Status</legend>
                <div className="demo-row">
                    {['Published', 'Draft'].map((status) => (
                        <FilterChip
                            key={status}
                            name="status"
                            value={status}
                            checked={state.statuses.includes(status)}
                            onChange={() => send({ type: 'toggle', status })}
                        >
                            {status}
                        </FilterChip>
                    ))}
                </div>
            </fieldset>
            <DataTable
                caption="Reports"
                rows={rows}
                rowKey={(row) => row.name}
                striped
                columnDividers
                columns={[
                    {
                        key: 'name',
                        header: 'Report',
                        value: (row) => row.name,
                        render: (row) => <Highlight text={row.name} query={state.query} />,
                    },
                    { key: 'views', header: 'Views', value: (row) => row.views, numeric: true, sortable: true },
                ]}
            />
        </Stack>
    );
}
export function ImportFiles() {
    const [receipt, submit] = useReducer((_previous: string, names: string[]) => names.join(', '), '');
    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                submit(
                    new FormData(event.currentTarget)
                        .getAll('reports')
                        .flatMap((file) => (file instanceof File && file.name ? [file.name] : [])),
                );
            }}
            onReset={() => submit([])}
        >
            <Stack>
                <FileInput
                    label="CSV reports"
                    name="reports"
                    accept=".csv,text/csv"
                    multiple
                    required
                    hint="Choose one or more CSV files."
                />
                <div className="demo-row">
                    <Button type="submit">Review files</Button>
                    <Button type="reset" variant="outline">
                        Reset
                    </Button>
                </div>
                {receipt && <small role="status">Selected for review: {receipt}</small>}
            </Stack>
        </form>
    );
}
