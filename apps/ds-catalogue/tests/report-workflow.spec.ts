import { expect, test } from '@playwright/test';
import axe from 'axe-core';

test('applies the newest team lookup by keyboard, sorts the report and resets the native form', async ({ page, browserName }) => {
    await page.goto('/#reports');
    const title = page.getByRole('textbox', { name: 'Report name' });
    const teams = page.getByRole('combobox', { name: 'Teams' });
    const table = page.getByRole('table', { name: 'Report results' });
    await title.fill('re');
    await teams.fill('F');
    await expect(teams).toHaveAttribute('aria-expanded', 'true');
    await teams.fill('OPS');
    await teams.press('Enter');
    await expect(page.getByText('Applied filters.', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('option', { name: 'Operations' })).toBeVisible();
    // The older query returns Finance after the latest query has already returned Operations.
    await page.waitForTimeout(1000);
    await expect(page.getByRole('option', { name: 'Finance' })).toHaveCount(0);
    await expect(title).toHaveValue('re');
    await teams.press('ArrowDown');
    await teams.press('Enter');
    await expect(page.getByRole('group', { name: 'Selected Teams' })).toContainText('Operations');
    const macWebKit = browserName === 'webkit' && await page.evaluate(() => navigator.platform.startsWith('Mac'));
    const tab = macWebKit ? 'Alt+Tab' : 'Tab';
    await teams.press(tab);
    await expect(page.getByRole('button', { name: 'Clear Teams' })).toBeFocused();
    await page.keyboard.press(tab);
    await expect(page.getByRole('button', { name: 'Apply filters' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Applied filters.', { exact: false })).toContainText('Team IDs: OPS');
    await expect(table.getByRole('row')).toHaveCount(3);
    await expect(table.getByRole('row').nth(1)).toContainText('Support requests');
    await page.getByRole('button', { name: 'Views' }).click();
    await expect(table.getByRole('row').nth(1)).toContainText('Response times');
    await page.getByRole('button', { name: 'Reset filters' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Reset filters' })).toBeFocused();
    await expect(page.getByRole('group', { name: 'Selected Teams' })).toHaveCount(0);
    await expect(title).toHaveValue('');
    await expect(table.getByRole('row').nth(1)).toContainText('Monthly revenue');
    await expect(table.getByRole('columnheader', { name: 'Views' })).not.toHaveAttribute('aria-sort');
});

test.describe('compact report screen', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('fits a narrow screen and applies a status by touch', async ({ page }) => {
        await page.goto('/#reports');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        await page.getByRole('combobox', { name: 'Status' }).tap();
        await page.getByRole('option', { name: 'Draft' }).tap();
        await page.getByRole('button', { name: 'Apply filters' }).tap();
        await expect(page.getByText('Applied filters.', { exact: false })).toContainText('Status: draft');
        const rows = page.getByRole('table').getByRole('row');
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(1)).toContainText('Quarterly expenses');
        await expect(rows.nth(2)).toContainText('Response times');
    });
});

test('exposes report controls and results to accessibility tooling', async ({ page }) => {
    await page.goto('/#reports');
    await page.addScriptTag({ content: axe.source });
    const issues = await page.evaluate(async () => {
        const result = await window.axe.run('main', {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        });
        return result.violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target) }));
    });
    expect(issues).toEqual([]);
});

test('allows a deliberate archive retry, then restores focus to the report heading', async ({ page }) => {
    await page.goto('/#reports');
    await page.getByRole('button', { name: 'Archive Quarterly expenses' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    const button = dialog.getByRole('button', { name: 'Archive draft' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('button', { name: 'Archiving…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveText('Confirmation failed. Try again.');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Quarterly expenses/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeFocused();
});
