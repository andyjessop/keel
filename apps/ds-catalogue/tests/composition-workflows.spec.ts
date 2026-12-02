import { expect, test } from '@playwright/test';

test('submits native radio and checkbox cards and restores defaults on reset', async ({ page }) => {
    await page.goto('/#selectablecard');
    const stage = page.locator('.stage');
    const daily = stage.getByRole('radio', { name: 'Daily' });
    const weekly = stage.getByRole('radio', { name: 'Weekly' });
    const sla = stage.getByRole('checkbox', { name: 'SLA breaches' });
    await expect(daily).toBeChecked();
    await expect(stage.getByRole('radio', { name: 'Instant' })).toBeDisabled();
    await daily.focus();
    await page.keyboard.press('ArrowRight');
    await expect(weekly).toBeChecked();
    await sla.locator('..').click();
    await expect(sla).toBeChecked();
    await stage.getByRole('button', { name: 'Preview submission' }).click();
    await expect(stage.getByRole('status')).toHaveText('schedule: weekly, report: cases, report: sla');
    await stage.getByRole('button', { name: 'Reset' }).click();
    await expect(daily).toBeChecked();
    await expect(sla).not.toBeChecked();
});

test('enforces required columns and toggles optional columns without closing the picker', async ({ page }) => {
    await page.goto('/#columnschooser');
    const stage = page.locator('.stage');
    await stage.getByRole('button', { name: 'Columns' }).click();
    const group = stage.getByRole('group', { name: 'Visible columns' });
    await expect(group.getByRole('checkbox', { name: 'Case' })).toBeDisabled();
    await expect(group.getByRole('checkbox', { name: 'Case' })).toBeChecked();
    await group.getByRole('checkbox', { name: 'Team' }).uncheck();
    await expect(group).toBeVisible();
    await expect(stage.getByRole('columnheader', { name: 'Team' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(group).not.toBeVisible();
    await expect(stage.getByRole('columnheader', { name: 'Case' })).toBeVisible();
});

test('distinguishes a split button’s primary action and preserves keyboard menu focus', async ({ page }) => {
    await page.goto('/#splitbutton');
    const stage = page.locator('.stage');
    await stage.getByRole('button', { name: 'Run daily report', exact: true }).click();
    await expect(stage.getByRole('status')).toHaveText('Selected daily');
    const trigger = stage.getByRole('button', { name: 'Other report frequencies' });
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    await expect(stage.getByRole('menuitem', { name: 'Daily report' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(stage.getByRole('menuitem', { name: 'Weekly report' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(stage.getByRole('status')).toHaveText('Selected weekly');
    await expect(trigger).toBeFocused();
});

test('keeps form values separate for amount and currency, then resets them together', async ({ page }) => {
    await page.goto('/#moneyfield');
    const stage = page.locator('.stage');
    const amount = stage.getByRole('spinbutton', { name: 'Monthly budget' });
    const currency = stage.getByRole('combobox', { name: 'Currency' });
    await amount.fill('19.75');
    await currency.selectOption('EUR');
    await stage.getByRole('button', { name: 'Preview submission' }).click();
    await expect(stage.getByRole('status')).toHaveText('amount: 19.75, currency: EUR');
    await stage.getByRole('button', { name: 'Reset' }).click();
    await expect(amount).toHaveValue('125.5');
    await expect(currency).toHaveValue('GBP');
});

test('preserves invalid numeric drafts and synchronises and resets the paired slider', async ({ page }) => {
    await page.goto('/#sliderfield');
    const stage = page.locator('.stage');
    const number = stage.getByRole('spinbutton', { name: 'Capacity' });
    const slider = stage.getByRole('slider', { name: 'Capacity slider' });
    await number.fill('13');
    await expect(number).toHaveAttribute('aria-invalid', 'true');
    await expect(slider).toHaveValue('25');
    await stage.getByRole('button', { name: 'Preview submission' }).click();
    await expect(stage.getByRole('status')).toHaveCount(0);
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(number).toHaveValue('30');
    await expect(number).not.toHaveAttribute('aria-invalid');
    await stage.getByRole('button', { name: 'Preview submission' }).click();
    await expect(stage.getByRole('status')).toHaveText('capacity: 30');
    await stage.getByRole('button', { name: 'Reset' }).click();
    await expect(number).toHaveValue('25');
    await expect(slider).toHaveValue('25');
});

test('shows earlier stats if refresh fails, then updates them on retry', async ({ page, request }) => {
    const snapshot = async (period: number) => (await (await request.get('/api/service-desk/cases?period=' + period)).json()).metrics.total;
    const previous = String(await snapshot(7));
    const updated = String(await snapshot(30));
    await page.route('**/api/service-desk/cases?period=30', route => route.abort());
    await page.goto('/#statspanel');
    const stage = page.locator('.stage');
    const total = stage.locator('.ui-stat-card').filter({ hasText: 'Total' }).locator('.ui-stat-value');
    await expect(total).toHaveText(previous);
    await stage.getByRole('combobox', { name: 'Stats period' }).click();
    await stage.getByRole('option', { name: 'Last 30 days' }).click();
    await expect(stage.getByRole('alert')).toContainText('Showing previous values');
    await expect(total).toHaveText(previous);
    await page.unroute('**/api/service-desk/cases?period=30');
    await stage.getByRole('button', { name: 'Retry stats' }).click();
    await expect(total).toHaveText(updated);
    await expect(stage.getByRole('alert')).toHaveCount(0);
});

test('searches grouped destinations by keyword and announces empty results', async ({ page }) => {
    await page.goto('/#navigationlist');
    const stage = page.locator('.stage');
    const search = stage.getByRole('searchbox', { name: 'Find in Workspace' });
    await search.fill('SLA');
    await expect(stage.getByRole('link')).toHaveCount(1);
    await expect(stage.getByRole('link', { name: 'Work queue' })).toHaveAttribute('aria-current', 'page');
    await search.fill('zzz');
    await expect(stage.getByRole('status')).toHaveText('No matching destinations.');
});

test('keeps a remote single selection’s label and submits its ID after results change', async ({ page }) => {
    await page.goto('/#remotepicker');
    const stage = page.locator('.stage');
    const picker = stage.getByRole('combobox', { name: 'Owning team' });
    await picker.fill('OPS');
    await expect(stage.getByRole('option', { name: 'Platform operations' })).toBeVisible();
    await picker.press('ArrowDown');
    await picker.press('Enter');
    await expect(picker).toHaveValue('Platform operations');
    await stage.getByRole('button', { name: 'Preview submission' }).click();
    await expect(stage.getByRole('status').filter({ hasText: 'team:' })).toHaveText('team: OPS');
    await stage.getByRole('button', { name: 'Reset' }).click();
    await expect(picker).toHaveValue('');
});

test('exposes password guidance independently of its label and announces the supplied score', async ({ page }) => {
    await page.goto('/#passwordstrengthfield');
    const stage = page.locator('.stage');
    const password = stage.getByLabel('Choose a password', { exact: true });
    await expect(stage.getByRole('link', { name: 'Password guidelines' })).toBeVisible();
    await password.fill('long-sample-password');
    await expect(stage.getByRole('progressbar', { name: 'Password strength' })).toHaveJSProperty('value', 4);
    await expect(stage.getByRole('status')).toHaveText('Strong');
    await expect(password).toHaveAccessibleDescription(/Use at least 12 characters.*Strong|Strong.*Use at least 12 characters/);
});
