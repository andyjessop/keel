import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

async function openSettings(page: Page) {
    await page.getByRole('button', { name: 'Workspace menu' }).click();
    await page.getByRole('menuitem', { name: 'Workspace settings' }).click();
    const drawer = page.getByRole('dialog', { name: 'Workspace settings' });
    await expect(drawer).toBeVisible();
    return drawer;
}

test('applies the workspace settings to the real dashboard and restores focus', async ({ page }) => {
    await page.goto('/pilot/');
    const drawer = await openSettings(page);
    await drawer.getByRole('radio', { name: 'Compact' }).check();
    await drawer.getByRole('switch', { name: 'Team workload' }).uncheck();
    const target = drawer.getByRole('spinbutton', { name: 'Target within SLA (%)' });
    await target.fill('77');
    await expect(target).toHaveAttribute('aria-invalid', 'true');
    await drawer.getByRole('button', { name: 'Apply settings' }).click();
    await expect(drawer).toBeVisible();
    await target.fill('80');
    await expect(drawer.getByRole('slider')).toHaveValue('80');
    await drawer.getByRole('spinbutton', { name: 'Cost per overdue case' }).fill('25');
    await drawer.getByRole('combobox', { name: 'Currency' }).selectOption('EUR');
    await drawer.getByRole('button', { name: 'Apply settings' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('button', { name: 'Workspace menu' })).toBeFocused();
    await expect(page.locator('.service-desk')).toHaveAttribute('data-ui-density', 'compact');
    await expect(page.getByRole('region', { name: 'Active by team' })).toHaveCount(0);
    const sla = page.getByRole('article', { name: 'SLA outlook' });
    await expect(sla).toContainText('target 80%');
    const overdue = await page.getByRole('group', { name: 'Queue totals' }).locator('.ui-stat-card')
        .filter({ hasText: 'Overdue' }).locator('.ui-stat-value').textContent();
    const total = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }).format(Number(overdue?.replaceAll(',', '')) * 25);
    await expect(sla).toContainText(total);
    await openSettings(page);
    await expect(drawer.getByRole('radio', { name: 'Compact' })).toBeChecked();
    await expect(drawer.getByRole('switch', { name: 'Team workload' })).not.toBeChecked();
    await expect(drawer.getByRole('spinbutton', { name: 'Target within SLA (%)' })).toHaveValue('80');
});

test('cancelling settings drops the draft', async ({ page }) => {
    await page.goto('/pilot/');
    const drawer = await openSettings(page);
    await drawer.getByRole('radio', { name: 'Compact' }).check();
    await drawer.getByRole('switch', { name: 'Case intake' }).uncheck();
    await drawer.getByRole('button', { name: 'Cancel settings' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('region', { name: 'Case intake' })).toBeVisible();
    await openSettings(page);
    await expect(drawer.getByRole('radio', { name: 'Comfortable' })).toBeChecked();
    await expect(drawer.getByRole('switch', { name: 'Case intake' })).toBeChecked();
});

test('previews sample passphrases and clears the sample when re-opened', async ({ page }) => {
    await page.goto('/pilot/');
    const preview = page.getByText('Passphrase strength preview', { exact: true });
    await preview.click();
    await page.getByRole('button', { name: 'Short sample' }).click();
    await expect(page.getByRole('progressbar', { name: 'Password strength' })).toHaveJSProperty('value', 1);
    await page.getByRole('button', { name: 'Long sample' }).click();
    await expect(page.getByRole('progressbar', { name: 'Password strength' })).toHaveJSProperty('value', 4);
    await preview.click();
    await expect(page.getByLabel('Sample passphrase', { exact: true })).not.toBeVisible();
    await preview.click();
    await expect(page.getByLabel('Sample passphrase', { exact: true })).toHaveValue('');
});

test('filters via the preset menu and exports the matching queue page and summary', async ({ page }) => {
    await page.goto('/pilot/');
    await page.getByRole('button', { name: 'Queue presets' }).click();
    await page.getByRole('menuitem', { name: 'Resolved cases' }).click();
    await expect(page.getByRole('checkbox', { name: 'Resolved', exact: true })).toBeChecked();
    const tbody = page.getByRole('table', { name: 'Cases' }).locator('tbody');
    await expect(tbody.getByText('Resolved', { exact: true })).toHaveCount(10);
    const pageDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export page CSV' }).click();
    const csv = await pageDownload;
    expect(csv.suggestedFilename()).toBe('service-desk-page-1.csv');
    const readCsv = async (download: typeof csv) => {
        let contents = '';
        for await (const chunk of await download.createReadStream()) contents += String(chunk);
        return contents;
    };
    const contents = await readCsv(csv);
    expect(contents).toContain('"Case","Title","Status"');
    expect(contents.match(/,"Resolved",/g)).toHaveLength(10);
    await page.getByRole('button', { name: 'More export options' }).click();
    const summaryDownload = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Export summary CSV' }).click();
    const summary = await summaryDownload;
    expect(summary.suggestedFilename()).toBe('service-desk-summary.csv');
    expect(await readCsv(summary)).toContain('"Matching cases","Active","Overdue"');
});

test('finds a section and shows the owning team in the case drawer', async ({ page }) => {
    await page.goto('/pilot/');
    await page.getByText('Jump to a section', { exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Dashboard sections' });
    await nav.getByRole('searchbox').fill('deadlines');
    await expect(nav.getByRole('link')).toHaveCount(1);
    await nav.getByRole('link', { name: 'SLA outlook' }).click();
    await expect(page).toHaveURL(/#sla-outlook$/);
    const item = page.getByRole('button', { name: /^View SR-/ }).first();
    await item.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('article', { name: 'Owning team' })).toContainText('Finance support');
    await drawer.getByRole('button', { name: 'Close case details' }).click();
    await expect(drawer).toBeHidden();
    await expect(item).toBeFocused();
});

test('shows live comparison cards and drills from workload into the matching team queue', async ({ page, request }) => {
    const baseline = await (await request.get('/api/service-desk/cases?period=14')).json() as import('../src/pilot/workflow').Snapshot;
    expect(baseline.previous?.total).toBeGreaterThan(0);
    expect(baseline.priorities.reduce((total, item) => total + item.count, 0)).toBe(baseline.metrics.total);
    await page.goto('/pilot/');
    const stats = page.getByRole('group', { name: 'Queue totals' });
    await expect(stats.locator('.ui-stat-card')).toHaveCount(8);
    await expect(stats.getByText('Median time to resolve', { exact: true })).toBeVisible();
    await expect(stats.getByText('vs prior 14 days').first()).toBeVisible();
    await expect(page.getByRole('article', { name: 'Priority mix' }).getByText('P1', { exact: true })).toBeVisible();
    const teamRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get('team') === 'OPS');
    await page.getByRole('button', { name: 'Filter queue to Platform operations' }).click();
    expect(new URL((await teamRequest).url()).searchParams.get('page')).toBe('1');
    await expect(page.getByRole('group', { name: 'Selected Teams' })).toContainText('Platform operations');
    const queue = page.getByRole('table', { name: 'Cases' });
    await expect(queue.getByRole('row').nth(1)).toContainText('Platform operations');
    await expect(page.getByRole('heading', { name: 'Work queue' })).toBeFocused();
    const period = page.getByRole('combobox', { name: 'Opened' });
    await period.click();
    await page.getByRole('option', { name: 'Last 60 days' }).click();
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByText(/prior period unavailable/)).toBeVisible();
    await expect(stats.getByText(/vs prior/)).toHaveCount(0);
});

test('keeps dashboard settings usable at phone width and passes accessibility checks in both themes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/pilot/');
    for (const dark of [false, true]) {
        if (dark) await page.getByRole('button', { name: 'Dark mode' }).click();
        const drawer = await openSettings(page);
        await expect(drawer).toHaveCSS('opacity', '1');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        const content = await drawer.locator('.ui-dialog-content').evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth }));
        expect(content.scroll).toBeLessThanOrEqual(content.client);
        await page.addScriptTag({ content: axe.source });
        const violations = await drawer.evaluate(async element => {
            const result = await window.axe.run(element, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            });
            return result.violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => ({ target: node.target, detail: node.failureSummary })) }));
        });
        expect(violations).toEqual([]);
        await drawer.getByRole('button', { name: 'Cancel settings' }).click();
        await expect(drawer).toBeHidden();
    }
});
