'use client';
import { useReducer, useMemo, type ReactNode } from 'react';
import { Button } from '../presentation/button';
import { Table, type TableAppearance } from '../presentation/table';

export interface Column<T> {
    numeric?: boolean;
    key: string;
    header: string;
    value: (row: T) => string | number;
    render?: (row: T) => ReactNode;
    sortable?: boolean;
}

type TableState = { page: number; sort?: { key: string; direction: 1 | -1 } };

type TableEvent = { type: 'sort'; key: string } | { type: 'go-to-page'; page: number } | { type: 'sort-unavailable' };

function tableReducer(state: TableState, event: TableEvent): TableState {
    switch (event.type) {
        case 'sort':
            return { page: 0, sort: { key: event.key, direction: state.sort?.key === event.key && state.sort.direction === 1 ? -1 : 1 } };
        case 'sort-unavailable':
            return { page: 0 };
        case 'go-to-page':
            return { ...state, page: event.page };
    }
}

const sortDirection = (
    sort: { key: string; direction: 1 | -1 } | undefined,
    key: string,
): 'ascending' | 'descending' | undefined => {
    if (sort?.key !== key) {
        return undefined;
    }
    if (sort.direction === 1) {
        return 'ascending';
    }
    return 'descending';
};

/** Semantic table with sorting and pagination; not a virtualised ARIA grid. */
export const DataTable = <T,>({
    rows,
    columns,
    rowKey,
    caption,
    pageSize = 10,
    emptyContent = 'No results.',
    loadState,
    stickyHeader, striped, columnDividers,
}: {
    rows: T[];
    columns: Column<T>[];
    rowKey: (row: T) => string;
    caption: string;
    pageSize?: number;
    emptyContent?: ReactNode;
    loadState?: { status: 'loading' | 'error'; content?: ReactNode } | { status: 'ready' };
} & TableAppearance): ReactNode => {
    const [{sort, page}, dispatch] = useReducer(tableReducer, {page: 0});
    if (sort && !columns.some(column => column.key === sort.key && column.sortable)) dispatch({type: 'sort-unavailable'});
    const size = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10;
    const sorted = useMemo(() => {
        const column = columns.find((c) => c.key === sort?.key);
        if (!column || !sort) {
            return rows;
        }
        return [...rows].sort((left, right) => {
            const leftValue = column.value(left);
            const rightValue = column.value(right);
            const comparison =
                typeof leftValue === 'number' && typeof rightValue === 'number'
                    ? leftValue - rightValue
                    : String(leftValue).localeCompare(String(rightValue));
            return comparison * sort.direction;
        });
    }, [rows, columns, sort]);
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const current = Math.min(page, pages - 1);
    const ready = !loadState || loadState.status === 'ready';
    if (ready && page !== current) dispatch({ type: 'go-to-page', page: current });
    const hasRows = ready && rows.length > 0;
    let message = emptyContent;
    if (loadState?.status === 'loading') message = loadState.content ?? 'Loading results…';
    if (loadState?.status === 'error') message = loadState.content ?? 'Could not load results.';
    return (
        <div className="ui-data-table" data-status={ready ? (hasRows ? 'ready' : 'empty') : loadState?.status}>
            {/* Scrollable overflow region must be keyboard-reachable. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <div className="ui-table-scroll" tabIndex={0} role="region" aria-label={caption}>
                <Table stickyHeader={stickyHeader} striped={striped} columnDividers={columnDividers}>
                    <caption>{caption}</caption>
                    <thead>
                        <tr>
                            {columns.map((c) => (
                                <th key={c.key} data-numeric={c.numeric || undefined} scope="col" aria-sort={sortDirection(sort, c.key)}>
                                    {c.sortable ? (
                                        <button
                                            type="button" disabled={!hasRows}
                                            className="ui-sort"
                                            onClick={() => {
                                                dispatch({ type: 'sort', key: c.key });
                                            }}
                                        >
                                            {c.header}
                                            <span aria-hidden="true">{sort?.key !== c.key ? '↕' : sort.direction === 1 ? '↑' : '↓'}</span>
                                        </button>
                                    ) : (
                                        c.header
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {!hasRows && <tr><td colSpan={Math.max(1, columns.length)}>
                            <div role={loadState?.status === 'error' ? 'alert' : 'status'}>{message}</div>
                        </td></tr>}
                        {hasRows && sorted.slice(current * size, (current + 1) * size).map((row) => (
                            <tr key={rowKey(row)}>
                                {columns.map((c) => (
                                    <td key={c.key} data-numeric={c.numeric || undefined}>{c.render?.(row) ?? c.value(row)}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </div>
            {hasRows && <nav aria-label={`${caption} pages`} className="ui-pagination">
                <Button
                    variant="outline"
                    disabled={current === 0}
                    onClick={() => {
                        dispatch({ type: 'go-to-page', page: current - 1 });
                    }}
                >
                    Previous
                </Button>
                <span role="status">
                    Page {current + 1} of {pages}
                </span>
                <Button
                    variant="outline"
                    disabled={current === pages - 1}
                    onClick={() => {
                        dispatch({ type: 'go-to-page', page: current + 1 });
                    }}
                >
                    Next
                </Button>
            </nav>}
        </div>
    );
};
