import type { ComboboxOption } from '@keel/ds/combobox';

export type Status = 'open' | 'investigating' | 'resolved';
export const statuses: Record<Status, string> = { open: 'Open', investigating: 'Investigating', resolved: 'Resolved' };
export type Sort = 'opened' | 'due' | 'priority' | 'team';
export type Column = 'team' | 'priority' | 'opened' | 'due';
export const columns: Record<Column, string> = { team: 'Team', priority: 'Priority', opened: 'Opened', due: 'SLA deadline' };
export const columnKeys = Object.keys(columns) as Column[];

type Filters = { search: string; period: string; statuses: Status[]; teams: string[] };
export type Query = Filters & { page: number; sort: Sort; direction: 'asc' | 'desc' };
export type Case = {
    id: number; title: string; team: string; teamLabel: string; region: string;
    priority: 'P1' | 'P2' | 'P3' | 'P4'; status: Status; opened: string; due: string;
    resolved: string | null; overdue: number;
};
export type Snapshot = {
    rows: Case[]; page: number; pages: number; pageSize: number; asOf: string;
    period: number;
    metrics: Metrics;
    previous: Metrics | null;
    priorities: { priority: Case['priority']; count: number }[];
    trend: { date: string; count: number }[];
    breakdown: { code: string; label: string; count: number }[];
};
export type Metrics = { total: number; active: number; overdue: number; critical: number; resolved: number; medianHours: number | null };

type List = { phase: 'loading' } | { phase: 'ready'; data: Snapshot } | { phase: 'failed'; message: string };
type LookupResult = { phase: 'loading' } | { phase: 'ready'; options: ComboboxOption[] } | { phase: 'failed'; message: string };
type Lookup = { attempt: number; query: string; result: LookupResult };
export type WorkspaceSettings = {
    density: 'comfortable' | 'compact';
    showIntake: boolean;
    showWorkload: boolean;
    slaTarget: number;
    overdueCost: number;
    currency: string;
};
type ChartPreference = 'showIntake' | 'showWorkload';
export type PassphraseSample = 'short' | 'long';
type Overlay =
    | { kind: 'none' }
    | { kind: 'details'; item: Case }
    | { kind: 'settings'; charts: Pick<WorkspaceSettings, ChartPreference> }
    | { kind: 'resolve'; phase: 'review' | 'saving' | 'failed'; ids: number[] };
type State = {
    draft: Filters; applied: Query; attempt: number; list: List; lookup: Lookup; selected: number[];
    visibleColumns: Column[]; overlay: Overlay; notice?: { type: 'resolved'; count: number } | { type: 'selection-limit' };
    snapshot?: Snapshot; theme: 'light' | 'dark'; settings: WorkspaceSettings; sample?: PassphraseSample;
};
type Event =
    | { type: 'edit'; field: 'search' | 'period'; value: string }
    | { type: 'status'; value: Status; checked: boolean }
    | { type: 'teams'; value: string[] }
    | { type: 'team-query'; query: string }
    | { type: 'lookup-retry' }
    | { type: 'lookup-result'; attempt: number; result: LookupResult }
    | { type: 'apply'; filters: Filters }
    | { type: 'status-preset'; statuses: Status[] }
    | { type: 'team-drilldown'; code: string }
    | { type: 'reset' | 'retry' }
    | { type: 'page'; page: number }
    | { type: 'sort'; column: Sort }
    | { type: 'list-result'; attempt: number; result: List }
    | { type: 'toggle-rows'; ids: number[]; checked: boolean }
    | { type: 'clear-selection' }
    | { type: 'columns'; ids: string[] }
    | { type: 'details'; item: Case }
    | { type: 'settings' }
    | { type: 'chart-preference'; id: ChartPreference; checked: boolean }
    | { type: 'preview-sample'; sample?: PassphraseSample }
    | { type: 'apply-settings'; values: Omit<WorkspaceSettings, ChartPreference> }
    | { type: 'resolve' | 'start-resolve' | 'resolve-failed' | 'dismiss' | 'toggle-theme' }
    | { type: 'resolved'; count: number };

const defaultFilters: Filters = { search: '', period: '14', statuses: [], teams: [] };
const defaultQuery: Query = { ...defaultFilters, page: 1, sort: 'opened', direction: 'desc' };
export const selectionLimit = 100;
export const initial: State = {
    draft: defaultFilters, applied: defaultQuery, list: { phase: 'loading' }, attempt: 0,
    lookup: { attempt: 0, query: '', result: { phase: 'loading' } },
    selected: [], visibleColumns: columnKeys, overlay: { kind: 'none' }, theme: 'light',
    settings: { density: 'comfortable', showIntake: true, showWorkload: true, slaTarget: 90, overdueCost: 0, currency: 'GBP' },
};

function load(state: State, applied: Query): State {
    return { ...state, applied, attempt: state.attempt + 1, list: { phase: 'loading' } };
}

function searchTeams(lookup: Lookup, query: string): Lookup {
    return { attempt: lookup.attempt + 1, query, result: { phase: 'loading' } };
}

function toggle<T>(values: T[], items: T[], checked: boolean): T[] {
    return checked ? [...new Set([...values, ...items])] : values.filter(item => !items.includes(item));
}

export function workflow(state: State, event: Event): State {
    switch (event.type) {
        case 'edit':
            return { ...state, draft: { ...state.draft, [event.field]: event.value } };
        case 'status':
            return { ...state, draft: { ...state.draft, statuses: toggle(state.draft.statuses, [event.value], event.checked) } };
        case 'teams':
            return { ...state, draft: { ...state.draft, teams: event.value } };
        case 'team-query':
            return event.query === state.lookup.query ? state : { ...state, lookup: searchTeams(state.lookup, event.query) };
        case 'lookup-retry':
            return { ...state, lookup: searchTeams(state.lookup, state.lookup.query) };
        case 'lookup-result':
            return event.attempt === state.lookup.attempt ? { ...state, lookup: { ...state.lookup, result: event.result } } : state;
        case 'apply':
            return load({ ...state, selected: [], notice: undefined, lookup: searchTeams(state.lookup, '') },
                { ...state.applied, ...event.filters, page: 1 });
        case 'status-preset':
            return load({ ...state, draft: { ...state.draft, statuses: event.statuses }, selected: [], notice: undefined },
                { ...state.applied, statuses: event.statuses, page: 1 });
        case 'team-drilldown': {
            const teams = [event.code];
            return load({ ...state, draft: { ...state.draft, teams }, selected: [], notice: undefined,
                lookup: searchTeams(state.lookup, '') }, { ...state.applied, teams, page: 1 });
        }
        case 'reset':
            return load({ ...state, draft: defaultFilters, selected: [], notice: undefined,
                lookup: searchTeams(state.lookup, '') }, defaultQuery);
        case 'retry':
            return load(state, state.applied);
        case 'page':
            return load(state, { ...state.applied, page: event.page });
        case 'sort': {
            const direction = event.column === state.applied.sort && state.applied.direction === 'asc' ? 'desc' : 'asc';
            return load(state, { ...state.applied, page: 1, sort: event.column, direction });
        }
        case 'list-result':
            return event.attempt === state.attempt
                ? { ...state, list: event.result, snapshot: event.result.phase === 'ready' ? event.result.data : state.snapshot }
                : state;
        case 'toggle-rows': {
            if (state.list.phase !== 'ready') return state;
            const { rows } = state.list.data;
            const validIds = event.ids.filter(id => rows.some(row => row.id === id && row.status !== 'resolved'));
            const selected = toggle(state.selected, validIds, event.checked);
            return selected.length > selectionLimit
                ? { ...state, notice: { type: 'selection-limit' } }
                : { ...state, selected, notice: undefined };
        }
        case 'clear-selection':
            return { ...state, selected: [], notice: undefined };
        case 'columns':
            return { ...state, visibleColumns: columnKeys.filter(column => event.ids.includes(column)) };
        case 'details':
            return { ...state, overlay: { kind: 'details', item: event.item } };
        case 'settings':
            return { ...state, overlay: { kind: 'settings',
                charts: { showIntake: state.settings.showIntake, showWorkload: state.settings.showWorkload } } };
        case 'chart-preference':
            return state.overlay.kind === 'settings' ? { ...state, overlay: {
                ...state.overlay, charts: { ...state.overlay.charts, [event.id]: event.checked },
            } } : state;
        case 'preview-sample':
            return { ...state, sample: event.sample };
        case 'apply-settings':
            return state.overlay.kind === 'settings' ? { ...state,
                settings: { ...event.values, ...state.overlay.charts }, overlay: { kind: 'none' },
            } : state;
        case 'resolve':
            return state.selected.length ? { ...state, overlay: { kind: 'resolve', phase: 'review', ids: state.selected } } : state;
        case 'start-resolve':
        case 'resolve-failed':
            return state.overlay.kind === 'resolve'
                ? { ...state, overlay: { ...state.overlay, phase: event.type === 'start-resolve' ? 'saving' : 'failed' } }
                : state;
        case 'dismiss':
            return state.overlay.kind === 'resolve' && state.overlay.phase === 'saving' ? state : { ...state, overlay: { kind: 'none' } };
        case 'resolved':
            return load({ ...state, selected: [], overlay: { kind: 'none' },
                notice: { type: 'resolved', count: event.count } }, state.applied);
        case 'toggle-theme':
            return { ...state, theme: state.theme === 'light' ? 'dark' : 'light' };
    }
}

export function caseParams(query: Query): URLSearchParams {
    const params = new URLSearchParams({
        page: String(query.page), period: query.period, search: query.search, sort: query.sort, direction: query.direction,
    });
    query.teams.forEach(team => { params.append('team', team); });
    query.statuses.forEach(status => { params.append('status', status); });
    return params;
}

export async function pilotRequest<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch('/api/service-desk/' + path, options);
    if (!response.ok) throw Error(`The service desk returned ${response.status}.`);
    return response.json();
}
