import { expect, test } from '@playwright/test';

test('combines status chips, search highlighting and numeric sorting in a report', async ({ page }) => {
    await page.goto('/#filterchip');
    const report = page.locator('.stage');
    const query = report.getByRole('textbox', { name: 'Find reports' });
    await query.fill('REVENUE');
    await expect(report.locator('mark')).toHaveText(['revenue', 'revenue']);
    const published = report.getByRole('checkbox', { name: 'Published' });
    const mark = published.locator('..').locator('.ui-filter-chip-check');
    await expect(mark).toBeVisible();
    await expect(mark).toHaveCSS('opacity', '0.25');
    const unchecked = await mark.evaluate(el => {
        const style = getComputedStyle(el, '::before');
        return { border: style.borderInlineStartStyle, radius: style.borderTopLeftRadius };
    });
    expect(unchecked).toEqual({ border: 'solid', radius: '50%' });
    await published.focus();
    await published.press('Space');
    await expect(mark).toHaveCSS('opacity', '1');
    expect(await mark.evaluate(el => getComputedStyle(el, '::before').content)).toContain('✓');
    await expect(report.locator('tbody tr')).toHaveCount(1);
    await expect(report.locator('tbody')).toContainText('Monthly revenue');
    await report.getByRole('checkbox', { name: 'Draft' }).check();
    await report.getByRole('button', { name: 'Views' }).click();
    await expect(report.locator('tbody tr').first()).toContainText('Quarterly revenue');
    const cell = report.locator('tbody tr').first().locator('td').last();
    await expect(cell).toHaveCSS('text-align', 'end');
    await expect(cell).toHaveCSS('border-inline-start-style', 'solid');
    const colours = await report
        .locator('tbody td:first-child')
        .evaluateAll((cells) => cells.map((c) => getComputedStyle(c).backgroundColor));
    expect(new Set(colours).size).toBe(2);
    await query.fill('[.*');
    await expect(report.getByText('No results.')).toBeVisible();
});

test('grid columns stack and then share a row as their container widens', async ({ page }) => {
    await page.goto('/#grid');
    const grid = page.locator('.ui-grid[data-columns]');
    const measure = async (width: number) =>
        grid.evaluate((el, size) => {
            (el as HTMLElement).style.width = size + 'px';
            return [...el.children].map((c) => {
                const r = c.getBoundingClientRect();
                return { y: r.y, w: r.width };
            });
        }, width);
    const narrow = await measure(350);
    expect(narrow[1].y).toBeGreaterThan(narrow[0].y);
    expect(narrow[0].w).toBeCloseTo(narrow[1].w, 0);
    const wide = await measure(730);
    expect(wide[0].y).toBe(wide[1].y);
    expect(wide[0].w).toBeGreaterThan(1.9 * wide[1].w);
});

test('reviews selected files, clears the native form value, reselects and resets', async ({ page }) => {
    await page.goto('/#fileinput');
    const sample = page.locator('.stage');
    const input = sample.getByLabel('CSV reports');
    const files = ['tests/fixtures/reports/first.csv', 'tests/fixtures/reports/second.csv'];
    await input.setInputFiles(files);
    await sample.getByRole('button', { name: 'Review files' }).click();
    await expect(sample.getByRole('status')).toContainText('first.csv, second.csv');
    await sample.getByRole('button', { name: 'Clear CSV reports' }).click();
    await expect(input).toBeFocused();
    expect(await input.evaluate((el) => (el as HTMLInputElement).files!.length)).toBe(0);
    await expect(sample.getByText('No file selected')).toBeVisible();
    await input.setInputFiles(files[0]);
    await sample.getByRole('button', { name: 'Reset' }).click();
    await expect(sample.getByText('No file selected')).toBeVisible();
    expect(await input.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);
});
