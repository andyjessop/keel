import { expect, test } from '@playwright/test';

test('applies and resets a dashboard filter using the picker, period and free-text tags', async ({ page }) => {
    await page.goto('/#select');
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Apply filters' }) });
    const picker = form.getByRole('combobox', { name: 'Status' });
    await picker.focus();
    await picker.press('o');
    await picker.press('v');
    await expect(picker).toHaveValue('All statuses');
    await expect(form.locator('[data-highlighted]')).toHaveText('Overdue');
    await picker.press('Escape');
    await expect(picker).toHaveValue('All statuses');
    await picker.press('Enter');
    await picker.press('End');
    await expect(form.locator('[data-highlighted]')).toHaveText('Closed');
    await picker.press('Enter');
    await expect(picker).toHaveValue('Closed');
    const period = form.getByRole('radio', { name: '30 days' });
    await period.focus();
    await period.press('ArrowRight');
    await expect(form.getByRole('radio', { name: '90 days' })).toBeChecked();
    const tags = form.getByRole('textbox', { name: 'Tags' });
    await tags.fill('support');
    await tags.press('Enter');
    await tags.fill('SUPPORT');
    await tags.press(',');
    await tags.fill('obsolete');
    await tags.press(',');
    await tags.press('Backspace');
    await form.getByRole('button', { name: 'Apply filters' }).click();
    await expect(form.getByRole('status').filter({ hasText: '90 days' })).toHaveText(
        'Closed · 90 days · priority · support',
    );
    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(picker).toHaveValue('All statuses');
    await expect(period).toBeChecked();
    await expect(form.getByRole('button', { name: 'Remove support' })).toHaveCount(0);
    await expect(form.getByRole('button', { name: 'Remove priority' })).toBeVisible();
});

test('revealing a password preserves the typed value and the field can be masked again', async ({ page }) => {
    await page.goto('/#passwordinput');
    const sample = page.locator('.stage');
    const field = sample.getByLabel('Password', { exact: true });
    const toggle = sample.getByRole('button', { name: 'Show password' });
    await field.fill('catalogue-example');
    await toggle.press('Enter');
    await expect(field).toHaveAttribute('type', 'text');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await toggle.press('Space');
    await expect(field).toHaveAttribute('type', 'password');
    await expect(field).toHaveValue('catalogue-example');
});

test('a sidebar group discloses destinations and opens a formatted report value', async ({ page }) => {
    await page.goto('/#navlink');
    const nav = page.getByRole('navigation', { name: 'Reporting' });
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'Exports' })).toHaveAttribute('aria-disabled', 'true');
    const group = nav.locator('summary');
    await group.press('Enter');
    await expect(nav.getByRole('link', { name: 'Revenue' })).toBeHidden();
    await group.press('Enter');
    await nav.getByRole('link', { name: 'Revenue' }).click();
    await expect(page.locator('.stage')).toContainText('£48,219.75');
    await expect(page.getByText('24.7%', { exact: true })).toBeVisible();
    await page.goto('/#indicator');
    await expect(page.getByText('99+', { exact: true })).toBeVisible();
    await expect(page.locator('.stage .ui-visually-hidden')).toHaveText('12 unread messages');
});

test.describe('touch filter selection', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
    test('selects a dashboard status by tapping its styled option', async ({ page }) => {
        await page.goto('/#select');
        const picker = page.getByRole('combobox', { name: 'Status' });
        await picker.tap();
        await page.getByRole('option', { name: 'Overdue' }).tap();
        await expect(picker).toHaveValue('Overdue');
        await expect(picker).toHaveAttribute('aria-expanded', 'false');
    });
});

test('every Select variant uses the styled picker and an invalid choice can be corrected', async ({page}) => {
    await page.goto('/#select');
    const main = page.locator('main');
    const sample = (name: string) => main.getByRole('article').filter({has: page.getByRole('heading', {name, exact:true})});
    await expect(main.locator('select')).toHaveCount(0);
    const invalid = sample('Invalid').getByRole('combobox');
    await expect(invalid).toHaveAttribute('aria-invalid','true');
    await expect(invalid).toHaveAccessibleDescription('Choose a team to continue.');
    await invalid.click();
    await sample('Invalid').getByRole('option', {name:'Research'}).click();
    await expect(invalid).toHaveValue('Research');
    await expect(invalid).not.toHaveAttribute('aria-invalid','true');
    await expect(sample('Disabled').getByRole('combobox')).toBeDisabled();
    const multiple = sample('Multiple');
    await multiple.getByRole('combobox').click();
    await multiple.getByRole('option', {name:'Engineering'}).click();
    await expect(multiple.getByRole('button', {name:'Remove Engineering'})).toBeVisible();
    await expect(multiple.getByRole('button', {name:'Remove Design'})).toBeVisible();
    await main.locator('.stage').getByRole('combobox').click();
    await expect(main.locator('.stage').getByRole('listbox')).toBeVisible();
});
