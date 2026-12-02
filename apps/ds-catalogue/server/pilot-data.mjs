import { DatabaseSync } from 'node:sqlite';

const teams = [
    ['FIN', 'Finance support', 'Europe'],
    ['OPS', 'Platform operations', 'Europe'],
    ['CX', 'Customer experience', 'Americas'],
    ['IAM', 'Identity and access', 'Americas'],
    ['DATA', 'Data services', 'Europe'],
    ['NET', 'Network operations', 'Asia Pacific'],
    ['PAY', 'Payments support', 'Asia Pacific'],
    ['SEC', 'Security operations', 'Europe'],
];
const topics = [
    'Invoice export stuck in queue', 'Webhook delivery delayed', 'Account recovery blocked',
    'Permissions missing after team transfer', 'Daily reconciliation mismatch', 'Gateway timeout on sync',
    'Duplicate notifications', 'Scheduled report did not run', 'Connection pool exhausted',
    'Payment retry did not settle', 'Dashboard totals out of sync', 'Import failed validation',
];
const statuses = ['open', 'investigating', 'resolved'];
const priority = ['P1', 'P2', 'P3', 'P4'];
const day = 86_400_000;
const now = Date.parse('2026-12-01T12:00:00Z');
const iso = time => new Date(time).toISOString();
const sortFields = { opened: 'c.opened', due: 'c.due', priority: 'c.priority', team: 't.label' };
const pageSize = 10;

export class InvalidRequest extends Error {}

export function createPilotData(path) {
    const db = new DatabaseSync(path);
    db.exec(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS teams (code TEXT PRIMARY KEY, label TEXT NOT NULL, region TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS cases (
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, team TEXT NOT NULL REFERENCES teams(code),
            priority TEXT NOT NULL, status TEXT NOT NULL, opened TEXT NOT NULL, due TEXT NOT NULL,
            resolved TEXT
        );
        CREATE INDEX IF NOT EXISTS cases_opened ON cases(opened);
    `);
    if (!db.prepare('SELECT 1 FROM teams LIMIT 1').get()) {
        db.exec('BEGIN');
        const insertTeam = db.prepare('INSERT INTO teams VALUES (?, ?, ?)');
        const insertCase = db.prepare('INSERT INTO cases VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        for (const team of teams) insertTeam.run(...team);
        let n = 0;
        for (let daysAgo = 0; daysAgo < 60; daysAgo += 1) {
            const first = 5 + ((Math.floor(daysAgo / 2) * 11) % 14);
            const openedThatDay = daysAgo % 2 === 0 ? first : 24 - first;
            for (let slot = 0; slot < openedThatDay; slot += 1, n += 1) {
                const opened = now - daysAgo * day - slot * 35 * 60_000;
                const team = teams[(n + daysAgo * 3) % teams.length][0];
                const severity = priority[(n * 7 + daysAgo) % priority.length];
                const status = (n * 7) % 17 < 7 ? 'resolved' : statuses[n % 2];
                const due = opened + (severity === 'P1' ? 4 : severity === 'P2' ? 12 : 48) * 3_600_000;
                const resolved = status === 'resolved' ? iso(Math.min(now, opened + ((n % 11) + 2) * 3_600_000)) : null;
                insertCase.run(4201 + n, topics[(n + daysAgo * 5) % topics.length], team, severity, status, iso(opened), iso(due), resolved);
            }
        }
        db.exec('COMMIT');
    }
    const historyStart = db.prepare('SELECT date(min(opened)) AS date FROM cases').get().date;

    function aggregate(from, values) {
        const totals = db.prepare(`
            SELECT count(*) AS total,
                count(*) FILTER (WHERE c.status != 'resolved') AS active,
                count(*) FILTER (WHERE c.status != 'resolved' AND c.due < ?) AS overdue,
                count(*) FILTER (WHERE c.priority = 'P1' AND c.status != 'resolved') AS critical,
                count(*) FILTER (WHERE c.status = 'resolved') AS resolved
            ${from}
        `).get(iso(now), ...values);
        const durations = db.prepare(`
            SELECT (unixepoch(c.resolved) - unixepoch(c.opened)) / 3600.0 AS hours
            ${from} AND c.resolved IS NOT NULL ORDER BY hours
        `).all(...values);
        const medianHours = durations.length
            ? (durations[Math.floor(durations.length / 2)].hours + durations[Math.floor((durations.length - 1) / 2)].hours) / 2
            : null;
        return { ...totals, medianHours };
    }

    return {
        close: () => db.close(),
        lookup(query) {
            return db.prepare(`
                SELECT code AS value, label, region AS "group" FROM teams
                WHERE instr(lower(label), ?) > 0 OR instr(lower(code), ?) > 0 ORDER BY label
            `).all(query, query);
        },
        cases(params) {
            const period = Number(params.get('period') ?? 14);
            const requestedPage = Number(params.get('page') ?? 1);
            const sort = params.get('sort') ?? 'opened';
            const direction = params.get('direction') ?? 'desc';
            const search = (params.get('search') ?? '').trim().toLowerCase();
            const selectedTeams = [...new Set(params.getAll('team'))];
            const selectedStatuses = [...new Set(params.getAll('status'))];
            if (![7, 14, 30, 60].includes(period) ||
                !Number.isSafeInteger(requestedPage) || requestedPage < 1 ||
                !Object.hasOwn(sortFields, sort) || !['asc', 'desc'].includes(direction) ||
                search.length > 100 || selectedTeams.some(code => !teams.some(team => team[0] === code)) ||
                selectedStatuses.some(status => !statuses.includes(status))) throw new InvalidRequest('Invalid report filters.');
            const since = new Date(now - (period - 1) * day).toISOString().slice(0, 10);
            const conditions = ['c.opened >= ?'];
            const values = [since];
            if (search) {
                conditions.push("instr(lower(c.title || ' SR-' || c.id), ?) > 0");
                values.push(search);
            }
            if (selectedTeams.length) {
                conditions.push('c.team IN (' + selectedTeams.map(() => '?').join(', ') + ')');
                values.push(...selectedTeams);
            }
            if (selectedStatuses.length) {
                conditions.push('c.status IN (' + selectedStatuses.map(() => '?').join(', ') + ')');
                values.push(...selectedStatuses);
            }
            const from = 'FROM cases c JOIN teams t ON t.code = c.team WHERE ' + conditions.join(' AND ');
            const metrics = aggregate(from, values);
            const previousSince = iso(now - (2 * period - 1) * day).slice(0, 10);
            const previous = previousSince >= historyStart
                ? aggregate(from + ' AND c.opened < ?', [previousSince, ...values.slice(1), since]) : null;
            const pages = Math.max(1, Math.ceil(metrics.total / pageSize));
            const page = Math.min(requestedPage, pages);
            const rows = db.prepare(`
                SELECT c.*, t.label AS teamLabel, t.region,
                    (c.status != 'resolved' AND c.due < ?) AS overdue
                ${from} ORDER BY ${sortFields[sort]} ${direction}, c.id ASC LIMIT ? OFFSET ?
            `).all(iso(now), ...values, pageSize, (page - 1) * pageSize);
            const openedCounts = db.prepare(`
                SELECT substr(c.opened, 1, 10) AS date, count(*) AS count ${from} GROUP BY date ORDER BY date
            `).all(...values);
            const countByDate = new Map(openedCounts.map(point => [point.date, point.count]));
            const trend = Array.from({ length: period }, (_, index) => {
                const date = iso(now - (period - 1 - index) * day).slice(0, 10);
                return { date, count: countByDate.get(date) ?? 0 };
            });
            const breakdown = db.prepare(`
                SELECT t.code, t.label, count(*) AS count ${from} AND c.status != 'resolved'
                GROUP BY t.code ORDER BY count DESC, t.label
            `).all(...values);
            const priorities = db.prepare(`
                SELECT c.priority, count(*) AS count ${from} GROUP BY c.priority ORDER BY c.priority
            `).all(...values);
            return { rows, page, pages, pageSize, period, metrics, previous, priorities, trend, breakdown, asOf: iso(now) };
        },
        resolve(ids) {
            if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
                ids.some(id => !Number.isSafeInteger(id) || id < 1)) throw new InvalidRequest('Supply between 1 and 100 case IDs.');
            const unique = [...new Set(ids)];
            const parameters = unique.map(() => '?').join(', ');
            const known = db.prepare('SELECT count(*) AS count FROM cases WHERE id IN (' + parameters + ')').get(...unique);
            if (known.count !== unique.length) throw new InvalidRequest('One or more cases do not exist.');
            const result = db.prepare(`
                UPDATE cases SET status = 'resolved', resolved = ? WHERE status != 'resolved' AND id IN (${parameters})
            `).run(iso(now), ...unique);
            return { updated: result.changes };
        },
    };
}
