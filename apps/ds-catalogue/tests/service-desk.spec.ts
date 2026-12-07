import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';
import { initial, workflow, type Snapshot } from '../src/pilot/workflow';

const api = '/api/service-desk';
const queue = (page: Page) => page.getByRole('table', { name: 'Cases' });
const teamField = (page: Page) => page.getByRole('combobox', { name: 'Teams' });

test('keeps selected teams inline until the search field runs out of room', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/pilot/');

    const teams = teamField(page);
    await teams.fill('OPS');
    await page.getByRole('option', { name: 'Platform operations' }).click();
    const selected = page.getByRole('group', { name: 'Selected Teams' });
    const platform = selected.getByText('Platform operations');
    const control = page.locator('.ui-combobox-control').filter({ has: teams });
    const firstChip = (await platform.boundingBox())!;
    const query = (await teams.boundingBox())!;
    expect(query.x).toBeGreaterThan(firstChip.x + firstChip.width);
    expect(query.y + query.height / 2).toBeCloseTo(firstChip.y + firstChip.height / 2, 0);

    await teams.fill('SEC');
    await page.getByRole('option', { name: 'Security operations' }).click();
    const security = selected.getByText('Security operations');
    expect((await security.boundingBox())!.y).toBe((await platform.boundingBox())!.y);

    await page.setViewportSize({ width: 375, height: 900 });
    const narrowField = (await control.boundingBox())!;
    const wrappedChip = (await security.boundingBox())!;
    expect(wrappedChip.y).toBeGreaterThan((await platform.boundingBox())!.y);
    expect(wrappedChip.x).toBeGreaterThan(narrowField.x);
    expect(wrappedChip.x + wrappedChip.width).toBeLessThan(narrowField.x + narrowField.width);
    expect(wrappedChip.y + wrappedChip.height).toBeLessThan(narrowField.y + narrowField.height);

    await teams.fill('FIN');
    await expect(page.getByRole('option', { name: 'Finance support' })).toBeVisible();
    const results = (await page.getByRole('listbox', { name: 'Teams' }).boundingBox())!;
    expect(results.x).toBeCloseTo(narrowField.x, 0);
    expect(results.width).toBeGreaterThanOrEqual(narrowField.width - 1);

    await page.getByRole('button', { name: 'Remove Security operations' }).click();
    await expect(security).toHaveCount(0);
    await expect(teams).toBeFocused();
    await page.getByRole('button', { name: 'Clear Teams' }).click();
    await expect(selected).toHaveCount(0);
    await expect(teams).toBeFocused();
});

test('runs keyboard lookup, native form submission, stable server pagination, sorting and reset', async ({ page }) => {
    await page.goto('/pilot/');
    await expect(queue(page).getByRole('row')).toHaveCount(11);
    await expect(page.getByText('168 matching cases')).toBeVisible();

    const teams = teamField(page);
    await teams.fill('OPS');
    await expect(page.getByRole('option', { name: 'Platform operations' })).toBeVisible();
    await teams.press('ArrowDown');
    await expect(teams).toHaveAttribute('aria-activedescendant', /option-OPS$/);
    await teams.press('Enter');
    await expect(page.getByRole('group', { name: 'Selected Teams' })).toContainText('Platform operations');
    await expect(page.getByText('168 matching cases')).toBeVisible();
    const period = page.getByRole('combobox', { name: 'Opened' });
    await period.focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(period).toHaveValue('Last 60 days');

    const applied = page.waitForRequest(request => new URL(request.url()).searchParams.get('team') === 'OPS');
    const apply = page.getByRole('button', { name: 'Apply filters' });
    await apply.focus();
    await page.keyboard.press('Enter');
    const parameters = new URL((await applied).url()).searchParams;
    expect(parameters.getAll('team')).toEqual(['OPS']);
    expect(parameters.get('period')).toBe('60');
    await expect(queue(page).getByRole('row').nth(1)).toContainText('Platform operations');
    const before = await queue(page).getByRole('button', { name: /^View SR-/ }).allTextContents();

    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText(/Page 2 of /)).toBeVisible();
    const after = await queue(page).getByRole('button', { name: /^View SR-/ }).allTextContents();
    expect(before).not.toEqual(after);

    const sorting = page.waitForRequest(request => new URL(request.url()).searchParams.get('sort') === 'due');
    await queue(page).getByRole('button', { name: 'SLA deadline' }).click();
    expect(new URL((await sorting).url()).searchParams.get('page')).toBe('1');
    await expect(queue(page).getByRole('columnheader', { name: 'SLA deadline' })).toHaveAttribute('aria-sort', 'ascending');
    const deadlineCells = queue(page).locator('td:last-child time');
    await expect(deadlineCells).toHaveCount(10);
    const deadlines = await deadlineCells.evaluateAll(elements => elements.map(el => el.getAttribute('datetime')));
    expect(deadlines).toEqual([...deadlines].sort());

    const reset = page.getByRole('button', { name: 'Reset', exact: true });
    await reset.focus();
    await page.keyboard.press('Enter');
    await expect(reset).toBeFocused();
    await expect(page.getByRole('group', { name: 'Selected Teams' })).toHaveCount(0);
    await expect(period).toHaveValue('Last 14 days');
    await expect(page.getByText('168 matching cases')).toBeVisible();
    await expect(queue(page).getByRole('columnheader', { name: 'Opened' })).toHaveAttribute('aria-sort', 'descending');
});

test('rejects a stale lookup and a stale queue response, then recovers from transport failures', async ({ page }) => {
    let releaseSlowLookup!: () => void;
    const slowLookup = new Promise<void>(resolve => { releaseSlowLookup = resolve; });
    await page.route('**/api/service-desk/teams?*', async route => {
        const query = new URL(route.request().url()).searchParams.get('q');
        if (query === 'F') {
            const response = await route.fetch();
            await slowLookup;
            await route.fulfill({ response }).catch(() => undefined);
        } else if (query === 'SEC') await route.abort();
        else await route.continue();
    });

    await page.goto('/pilot/');
    const teams = teamField(page);
    const started = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'F');
    await teams.fill('F');
    await started;
    await expect(page.getByRole('listbox', { name: 'Teams' })).toHaveAttribute('aria-busy', 'true');
    await teams.press('Enter');
    await expect(page.getByText('168 matching cases')).toBeVisible();
    await teams.fill('OPS');
    await expect(page.getByRole('option', { name: 'Platform operations' })).toBeVisible();
    releaseSlowLookup();
    await expect(page.getByRole('option', { name: 'Finance support' })).toHaveCount(0);

    await teams.fill('SEC');
    await expect(page.getByText('Could not load teams.').first()).toBeVisible();
    await page.unroute('**/api/service-desk/teams?*');
    // The open list sits over the field's error and Retry button, so dismiss it first. Without this, a pointer
    // click on Retry hits the list and engines recover by scrolling the field out of view, which closes the list.
    await teams.press('Escape');
    await page.getByRole('button', { name: 'Retry lookup' }).click();
    await expect(page.getByRole('option', { name: 'Security operations' })).toBeVisible();
    await teams.press('Escape');

    let releaseSlowQueue!: () => void;
    const slowQueue = new Promise<void>(resolve => { releaseSlowQueue = resolve; });
    await page.route('**/api/service-desk/cases?*', async route => {
        const search = new URL(route.request().url()).searchParams.get('search');
        if (search === 'webhook') {
            const response = await route.fetch();
            await slowQueue;
            await route.fulfill({ response }).catch(() => undefined);
        } else if (search === 'timeout') await route.abort();
        else await route.continue();
    });
    const search = page.getByRole('searchbox', { name: 'Find a case' });
    await search.fill('webhook');
    const slowStarted = page.waitForRequest(request => new URL(request.url()).searchParams.get('search') === 'webhook');
    await search.press('Enter');
    await slowStarted;
    await expect(queue(page).getByText('Loading cases…')).toBeVisible();
    await search.fill('invoice');
    await search.press('Enter');
    await expect(queue(page).getByRole('button', { name: /Invoice export/ }).first()).toBeVisible();
    releaseSlowQueue();
    await expect(queue(page).getByRole('button', { name: /Webhook delivery/ })).toHaveCount(0);
    await search.fill('timeout');
    await search.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Could not load the work queue.');
    await page.unroute('**/api/service-desk/cases?*');
    await page.getByRole('button', { name: 'Retry queue' }).click();
    await expect(queue(page).getByRole('button', { name: /Gateway timeout/ }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Work queue' })).toBeFocused();
    await search.fill('no-case-can-have-this-name');
    await search.press('Enter');
    await expect(queue(page).getByText('No cases match these filters.')).toBeVisible();
});

test('keeps selection across pages, retries one bulk write and reads the saved results after reload', async ({ page, browserName }) => {
    await page.goto('/pilot/');
    const team = { chromium: 'FIN', firefox: 'OPS', webkit: 'CX' }[browserName];
    const teams = teamField(page);
    await teams.fill(team);
    const options = page.getByRole('listbox', { name: 'Teams' }).getByRole('option');
    await expect(options).toHaveCount(1);
    await teams.press('ArrowDown');
    await teams.press('Enter');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByText(/Page 1 of [2-9]/)).toBeVisible();

    const ids: number[] = [];
    async function selectRow() {
        const row = queue(page).getByRole('checkbox', { name: /^Select SR-/ }).filter({ visible: true });
        const available = row.and(queue(page).locator('input:enabled')).first();
        const label = await available.getAttribute('aria-label');
        ids.push(Number(label?.match(/\d+$/)?.[0]));
        await available.check();
    }
    await selectRow();
    await expect(queue(page).getByRole('checkbox', { name: 'Select unresolved cases on this page' })).toHaveJSProperty('indeterminate', true);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText(/Page 2 of /)).toBeVisible();
    await selectRow();
    await expect(page.getByText('2 selected')).toBeVisible();

    const writes: number[][] = [];
    let releaseWrite!: () => void;
    const delayedWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
    await page.route('**/api/service-desk/resolve', async route => {
        writes.push((route.request().postDataJSON() as { ids: number[] }).ids);
        if (writes.length === 1) {
            await delayedWrite;
            await route.abort();
        } else await route.continue();
    });

    await page.getByRole('button', { name: 'Resolve selected' }).click();
    const dialog = page.getByRole('dialog', { name: 'Resolve 2 cases?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Resolve cases' }).click();
    await expect(dialog.getByRole('button', { name: 'Resolving…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    expect(writes).toEqual([ids]);
    releaseWrite();
    await expect(dialog.getByRole('status')).toContainText('Could not resolve the cases.');
    const retry = dialog.getByRole('button', { name: 'Resolve cases' });
    await expect(retry).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('2 cases resolved.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Work queue' })).toBeFocused();
    expect(writes).toEqual([ids, ids]);

    await page.reload();
    const search = page.getByRole('searchbox', { name: 'Find a case' });
    for (const id of ids) {
        await search.fill('SR-' + id);
        await search.press('Enter');
        await expect(queue(page).getByRole('row').filter({ hasText: 'SR-' + id })).toContainText('Resolved');
        await expect(queue(page).getByRole('checkbox', { name: 'Select SR-' + id })).toBeDisabled();
    }
});

test('keeps the page checkbox in place so the same control can select and clear the page', async ({ page }) => {
    for (const viewport of [{ width: 1280, height: 680 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        await page.goto('/pilot/');
        const table = queue(page);
        await expect(table.getByRole('row')).toHaveCount(11);
        const selectPage = table.getByRole('checkbox', { name: 'Select unresolved cases on this page' });
        await selectPage.evaluate(element => {
            window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight + 20);
        });
        const before = (await selectPage.boundingBox())!;
        await selectPage.click();
        await expect(selectPage).toBeChecked();
        const after = (await selectPage.boundingBox())!;
        expect(after.x).toBeCloseTo(before.x, 0);
        expect(after.y).toBeCloseTo(before.y, 0);
        await expect(selectPage).toBeInViewport({ ratio: 1 });
        await selectPage.click();
        await expect(selectPage).not.toBeChecked();
        await expect(table.getByRole('checkbox', { checked: true })).toHaveCount(0);
        await expect(selectPage).toBeInViewport({ ratio: 1 });
    }
});

test('restores drawer focus, toggles visible columns and retains those choices through a refresh', async ({ page }) => {
    await page.goto('/pilot/');
    const details = queue(page).getByRole('button', { name: /^View SR-/ }).first();
    await details.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByText('Owning team')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();
    await expect(details).toBeFocused();
    await page.getByRole('button', { name: 'Columns' }).click();
    const picker = page.getByRole('group', { name: 'Visible columns' });
    await picker.getByRole('checkbox', { name: 'Team' }).uncheck();
    await expect(queue(page).getByRole('columnheader', { name: 'Team' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(picker).not.toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText(/Page 2 of /)).toBeVisible();
    await expect(queue(page).getByRole('columnheader', { name: 'Team' })).toHaveCount(0);
});

test('keeps the Case intake chart and expanded data table inside the card as the dashboard resizes', async ({ page }) => {
    await page.setViewportSize({ width: 990, height: 900 });
    await page.goto('/pilot/');
    const card = page.getByRole('region', { name: 'Case intake' });
    const canvas = card.locator('canvas');
    await expect(canvas).toBeVisible();
    await card.getByText('View chart data', { exact: true }).click();
    const table = card.getByRole('table', { name: 'Matching cases opened per day' });
    await expect(table.getByRole('row')).toHaveCount(15);

    for (const width of [990, 1100, 390, 1440]) {
        await test.step(`Fit the chart and table at ${width}px`, async () => {
            await page.setViewportSize({ width, height: 900 });
            await expect.poll(async () => {
                const figure = (await card.getByRole('figure').boundingBox())!;
                const plot = (await canvas.boundingBox())!;
                const data = (await table.boundingBox())!;
                const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
                return Math.max(
                    Math.abs(plot.width - figure.width),
                    Math.abs(data.width - figure.width),
                    pageWidth - width,
                );
            }).toBeLessThanOrEqual(1);
        });
    }
});

test('scans light and dark main content, then reads the chart data as a table', async ({ page }) => {
    await page.goto('/pilot/');
    await expect(page.locator('html')).toHaveAttribute('data-app-theme', 'tide');
    await expect(queue(page).getByRole('row')).toHaveCount(11);
    await page.addScriptTag({ content: axe.source });
    for (const mode of ['light', 'dark']) {
        await expect(page.locator('.service-desk')).toHaveAttribute('data-ui-theme', mode);
        await expect(page.getByRole('button', { name: 'Apply filters' })).toHaveCSS(
            'background-color', mode === 'light' ? 'rgb(0, 107, 102)' : 'rgb(133, 221, 204)',
        );
        const violations = await page.evaluate(async () => {
            const result = await window.axe.run({
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            });
            return result.violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target) }));
        });
        expect(violations).toEqual([]);
        if (mode === 'light') await page.getByRole('button', { name: 'Dark mode' }).click();
    }
    const disclosure = page.getByText('View chart data', { exact: true });
    await disclosure.click();
    const chart = page.getByRole('table', { name: 'Matching cases opened per day' });
    await expect(chart.getByRole('row')).toHaveCount(15);
    const columnPadding = await chart.getByRole('columnheader', { name: 'Date' })
        .evaluate(el => getComputedStyle(el).paddingInlineStart);
    expect(parseFloat(columnPadding)).toBeGreaterThan(0);
    await expect(disclosure).toHaveCSS('padding-inline-start', columnPadding);
    await expect(disclosure).toHaveCSS('padding-inline-end', columnPadding);
});

test.describe('narrow touch screen', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
    test('keeps horizontal scrolling in the queue and applies a status by touch', async ({ page }) => {
        await page.goto('/pilot/');
        await expect(queue(page).getByRole('row')).toHaveCount(11);
        const geometry = await page.evaluate(() => {
            const table = document.querySelector('.queue-scroll')!;
            return [document.documentElement.scrollWidth, table.clientWidth, table.scrollWidth];
        });
        expect(geometry[0]).toBeLessThanOrEqual(390);
        expect(geometry[2]).toBeGreaterThan(geometry[1]);
        await page.getByRole('checkbox', { name: 'Investigating', exact: true }).tap();
        await page.getByRole('button', { name: 'Apply filters' }).tap();
        await expect(queue(page).getByRole('row').nth(1)).toHaveText(/Investigating/);
        await expect(queue(page).getByRole('row').filter({ hasText: 'Resolved' })).toHaveCount(0);
    });
});

test('filters and aggregates hundreds of real rows, validates requests and keeps updates idempotent', async ({ request }) => {
    const overview = await (await request.get(api + '/cases?period=60&sort=opened')).json();
    expect(overview.metrics.total).toBe(720);
    expect(overview.metrics.active + overview.metrics.resolved).toBe(720);
    expect(overview.trend.reduce((total: number, row: { count: number }) => total + row.count, 0)).toBe(720);
    expect(overview.breakdown.reduce((total: number, row: { count: number }) => total + row.count, 0)).toBe(overview.metrics.active);
    const last = await (await request.get(api + '/cases?period=60&page=100000')).json();
    expect(last.page).toBe(last.pages);
    expect(last.rows).toHaveLength(10);
    for (const params of ['page=0', 'page=1.5', 'period=3', 'sort=constructor', 'direction=wrong', 'team=unknown', 'status=unknown']) {
        expect((await request.get(api + '/cases?' + params)).status()).toBe(400);
    }
    const resolved = (await (await request.get(api + '/cases?period=60&status=resolved&page=9999')).json()).rows[0].id;
    const other = last.rows.find((row: { status: string }) => row.status !== 'resolved').id;
    expect((await request.post(api + '/resolve', { data: { ids: [other, 999999] } })).status()).toBe(400);
    const untouched = await (await request.get(api + '/cases?period=60&search=SR-' + other)).json();
    expect(untouched.rows[0].status).not.toBe('resolved');
    expect(await (await request.post(api + '/resolve', { data: { ids: [resolved, resolved] } })).json()).toEqual({ updated: 0 });
});

test('keeps pages, metrics and zero-count dates consistent under concurrent filtered requests', async ({ request }) => {
    const combinations = [7, 14, 30, 60].flatMap(period =>
        ['FIN', 'OPS', 'CX', 'IAM', 'NET', 'DATA', 'PAY', 'SEC'].map(team => ({ period, team })));
    await Promise.all(combinations.map(async ({ period, team }) => {
        const query = new URLSearchParams({ team, period: String(period), direction: 'asc', sort: 'due' });
        query.append('status', 'open');
        query.append('status', 'investigating');
        const firstResponse = await request.get(api + '/cases?' + query);
        expect(firstResponse.ok()).toBe(true);
        const first = await firstResponse.json() as Snapshot;
        query.set('page', '2');
        const next = await (await request.get(api + '/cases?' + query)).json() as typeof first;
        expect(first.metrics.total).toBe(first.metrics.active);
        expect(first.metrics.resolved).toBe(0);
        expect(first.metrics.overdue).toBeLessThanOrEqual(first.metrics.active);
        expect(first.trend).toHaveLength(period);
        expect(first.trend.reduce((total, point) => total + point.count, 0)).toBe(first.metrics.total);
        const rows = first.pages > 1 ? [...first.rows, ...next.rows] : first.rows;
        expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
        expect(rows.every(row => row.team === team && row.status !== 'resolved')).toBe(true);
        const deadlines = rows.map(row => row.due);
        expect(deadlines).toEqual([...deadlines].sort());
    }));
});

test('ignores completions from old requests even if they reach the machine after reset', () => {
    const searching = workflow(initial, { type: 'team-query', query: 'OPS' });
    const reset = workflow(searching, { type: 'reset' });
    const lateLookup = workflow(reset, {
        type: 'lookup-result', attempt: searching.lookup.attempt,
        result: { phase: 'ready', options: [{ value: 'OPS', label: 'Platform operations' }] },
    });
    expect(lateLookup).toBe(reset);
    const lateList = workflow(reset, {
        type: 'list-result', attempt: searching.attempt,
        result: { phase: 'failed', message: 'Previous query failed' },
    });
    expect(lateList).toBe(reset);
});
