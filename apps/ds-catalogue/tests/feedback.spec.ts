import { expect, test } from '@playwright/test';

test('copies the package name from the live component and clears its feedback', async ({ context, page, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
    await page.goto('/#copybutton');
    const preview = page.getByRole('region', { name: 'Component preview' });
    await preview.getByRole('button', { name: 'Copy package name' }).click();
    await expect(preview.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('@keel/ds');
    await expect(preview.getByRole('button', { name: 'Copy package name' })).toBeVisible();
});

test('shows and dismisses a notification in the docs and paints both kinds of charts', async ({ page }) => {
    await page.goto('/#toastviewport');
    const preview = page.getByRole('region', { name: 'Component preview' });
    await preview.getByRole('button', { name: 'Show success' }).click();
    const dismiss = preview.getByRole('button', { name: /Dismiss Saved/ });
    await dismiss.click();
    await expect(dismiss).toHaveCount(0);
    await page
        .getByRole('navigation', { name: 'Components', exact: true })
        .getByRole('link', { name: 'Sparkline', exact: true })
        .click();
    await expect(preview.locator('svg.ui-sparkline-plot path[stroke]')).toBeVisible();
    await page
        .getByRole('navigation', { name: 'Components', exact: true })
        .getByRole('link', { name: 'LineChart', exact: true })
        .click();
    await expect(preview.locator('canvas')).toBeVisible();
    await preview.getByText('View chart data', { exact: true }).click();
    await expect(preview.getByRole('cell', { name: '12', exact: true })).toBeVisible();
});

test('keeps the remove action inside the chip and shows its keyboard focus', async ({page}) => {
    await page.goto('/#chip');
    const card = page.locator('.specimen').filter({ has: page.getByRole('heading', {name:'Removable', exact:true}) });
    const chip = card.locator('.ui-chip');
    const remove = chip.getByRole('button', {name:'Remove design filter'});
    const label = page.locator('.specimen').filter({ has: page.getByRole('heading', {name:'Label', exact:true}) }).locator('.ui-chip');
    await expect(chip).toBeVisible();
    const [removable, plain] = await Promise.all([chip.boundingBox(), label.boundingBox()]);
    expect(Math.abs(removable!.height - plain!.height)).toBeLessThanOrEqual(2);
    await remove.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(remove).toBeFocused();
    expect(await remove.evaluate(node => getComputedStyle(node).outlineStyle)).not.toBe('none');
    await remove.press('Space');
    await card.getByRole('button', {name:'Restore filter'}).click();
    await expect(remove).toBeVisible();
});

test.describe('touch chip', () => {
    test.use({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
    test('accepts a touch outside the visible cross without making the pill taller', async ({page}) => {
        await page.goto('/#chip');
        const preview = page.getByRole('region', {name:'Component preview'});
        const remove = preview.getByRole('button', {name:'Remove design filter'});
        const rect = await remove.boundingBox();
        await page.touchscreen.tap(rect!.x + rect!.width / 2, rect!.y - 7);
        await expect(preview.getByRole('button', {name:'Restore filter'})).toBeVisible();
    });
});

test('exposes sort direction and leaves space between a table and its pager', async ({page}) => {
    await page.goto('/#datatable');
    const preview = page.getByRole('region', {name:'Component preview'});
    const sort = preview.getByRole('button',{name:'Views'});
    await sort.click();
    await expect(preview.locator('th[aria-sort="ascending"]')).toContainText('↑');
    await sort.click();
    await expect(preview.locator('th[aria-sort="descending"]')).toContainText('↓');
    const table = await preview.locator('.ui-table-scroll').boundingBox();
    const pager = await preview.getByRole('navigation', {name:'Weekly activity pages'}).boundingBox();
    expect(pager!.y - table!.y - table!.height).toBeGreaterThanOrEqual(8);
});

test('aligns the alert indicator with the first line when a message wraps', async ({page}) => {
    await page.goto('/#alert');
    for (const alert of [
        page.locator('.stage .ui-alert'),
        page.locator('.specimen').filter({has:page.getByRole('heading', {name:'Wrapping text'})}).locator('.ui-alert'),
    ]) {
        const offset = await alert.evaluate(element => {
            const range = document.createRange();
            range.selectNodeContents(element.querySelector('.ui-alert-body')!);
            const firstLine = range.getClientRects()[0];
            const icon = element.querySelector('.ui-alert-icon')!.getBoundingClientRect();
            return Math.abs(firstLine.y + firstLine.height / 2 - icon.y - icon.height / 2);
        });
        expect(offset).toBeLessThan(3);
    }
});

test('overlaps labelled avatars and stops skeleton motion when requested', async ({page}) => {
    await page.goto('/#avatargroup');
    const group = page.locator('.stage').getByRole('group',{name:'Project team'});
    await expect(group.getByRole('img')).toHaveCount(4);
    const [first, second] = await Promise.all(['Alex Morgan','Jordan Lee'].map(name => group.getByRole('img',{name}).locator('..').boundingBox()));
    expect(second!.x).toBeLessThan(first!.x + first!.width);
    await page.goto('/#skeleton');
    const circle = page.locator('.stage [data-shape="avatar"]');
    expect(await circle.evaluate(node => node.clientWidth === node.clientHeight)).toBe(true);
    const pulse = page.locator('.specimen').filter({has:page.getByRole('heading',{name:'Pulse'})}).locator('.ui-skeleton');
    const fixed = page.locator('.specimen').filter({has:page.getByRole('heading',{name:'Static'})}).locator('.ui-skeleton');
    await expect(pulse).toHaveCSS('animation-name','ui-pulse');
    await expect(fixed).toHaveCSS('animation-name','none');
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(pulse).toHaveCSS('animation-name','none');
});
