import { statuses, type Snapshot } from './workflow';

function download(filename: string, rows: (string | number)[][]) {
    const csv = rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n';
    const link = document.createElement('a');
    link.download = filename;
    link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    link.click();
}

export function downloadCasePage(data: Snapshot) {
    download(`service-desk-page-${data.page}.csv`, [
        ['Case', 'Title', 'Status', 'Team', 'Priority', 'Opened (UTC)', 'SLA deadline (UTC)'],
        ...data.rows.map(item => [`SR-${item.id}`, item.title, statuses[item.status], item.teamLabel, item.priority, item.opened, item.due]),
    ]);
}

export function downloadSummary(data: Snapshot) {
    download('service-desk-summary.csv', [
        ['As at (UTC)', 'Matching cases', 'Active', 'Overdue', 'Critical open', 'Resolved', 'Median resolution hours'],
        [data.asOf, data.metrics.total, data.metrics.active, data.metrics.overdue, data.metrics.critical,
            data.metrics.resolved, data.metrics.medianHours ?? ''],
    ]);
}
