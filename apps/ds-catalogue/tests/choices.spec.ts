import { expect, test } from '@playwright/test';

test('choose a filtered category from the combobox on a touch screen', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: {width:390,height:844} });
    try {
        const page = await context.newPage();
        await page.goto('/#combobox');
        const preview = page.getByRole('region', {name:'Component preview'});
        const field = preview.getByRole('combobox', {name:'Category'});
        await field.fill('Lay');
        await expect(preview.getByRole('option')).toHaveCount(1);
        await preview.getByRole('option',{name:'Layout'}).tap();
        await expect(field).toHaveValue('Layout');
        await expect(field).toHaveAttribute('aria-expanded','false');
    } finally {
        await context.close();
    }
});

test('open a branch, select a leaf and collapse it using the keyboard', async ({page}) => {
    await page.goto('/#tree');
    const tree = page.getByRole('tree', {name:'Component folders'});
    const branch = tree.getByRole('treeitem',{name:'Form controls'});
    await branch.focus();
    await branch.press('ArrowRight');
    await expect(branch).toHaveAttribute('aria-expanded','true');
    await branch.press('ArrowRight');
    const leaf = tree.getByRole('treeitem',{name:'Text field'});
    await expect(leaf).toBeFocused();
    await leaf.press('Enter');
    await expect(leaf).toHaveAttribute('aria-selected','true');
    await leaf.press('ArrowLeft');
    await branch.press('ArrowLeft');
    await expect(branch).toHaveAttribute('aria-expanded','false');
    await expect(branch).toBeFocused();
});

test('hover identifies a combobox option while the committed choice stays selected', async ({ page }) => {
    await page.goto('/#combobox');
    const preview = page.locator('.stage');
    const input = preview.getByRole('combobox', { name: 'Category' });
    await input.click();
    const actions = preview.getByRole('option', { name: 'Actions' });
    await actions.click();
    await input.click();
    const layout = preview.getByRole('option', { name: 'Layout' });
    const idle = await layout.evaluate(el => getComputedStyle(el).backgroundColor);
    await layout.hover();
    await expect(layout).not.toHaveCSS('background-color', idle);
    await expect(layout).toHaveAttribute('aria-selected', 'false');
    await expect(actions).toHaveAttribute('aria-selected', 'true');
    await expect(input).toHaveValue('Actions');
});
