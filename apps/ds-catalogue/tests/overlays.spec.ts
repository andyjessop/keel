import { expect, test } from '@playwright/test';

test.afterEach(async ({ page }) => {
    expect((await page.pageErrors()).map(error => error.stack ?? error.message)).toEqual([]);
});


test.beforeEach(async ({ page }) => {
    await page.goto('/tests/fixtures/overlays.html');
});

test('menu roves focus, skips disabled items, cycles a repeated initial and invokes one action', async ({ page }) => {
    const menu = page.getByRole('button', { name: 'Actions' });
    await menu.focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Bravo' })).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Beta' })).toBeFocused();
    await page.keyboard.press('b');
    await expect(page.getByRole('menuitem', { name: 'Bravo' })).toBeFocused();
    await page.keyboard.press('b');
    await expect(page.getByRole('menuitem', { name: 'Beta' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menu).toBeFocused();
    await expect(page.getByLabel('Events')).toHaveText('b');
    await expect(page.getByRole('menu')).toBeHidden();
});

test('menu handles Tab, Shift+Tab, Escape, outside focus and removal of the focused item', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Actions' });
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: 'After', exact: true })).toBeFocused();
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('textbox', { name: 'Before', exact: true })).toBeFocused();
    await trigger.click();
    await expect(page.getByRole('menuitem', { name: 'Alpha' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.getByRole('textbox', { name: 'Before', exact: true }).click();
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(page.getByRole('textbox', { name: 'Before', exact: true })).toBeFocused();
    await trigger.focus();
    await page.keyboard.press('ArrowUp');
    await page.getByRole('button', { name: 'Change items' }).evaluate((el) => {
        if (!(el instanceof HTMLButtonElement)) throw new Error('Expected button');
        el.click();
    });
    await expect(page.getByRole('menuitem', { name: 'Beta' })).toBeFocused();
});

test('popover honours the native invoker, class slots, position, dismissal and ref', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Show account', exact: true });
    const panel = page.locator('.root-class > .ui-popover.popup-class');
    await trigger.click();
    await expect(panel).toBeVisible();
    await expect(page.getByLabel('Events')).toHaveText('popup true');
    const anchor = await trigger.boundingBox(),
        pop = await panel.boundingBox();
    expect(pop!.y).toBeGreaterThanOrEqual(anchor!.y + anchor!.height - 1);
    expect(Math.abs(pop!.x - anchor!.x)).toBeLessThan(3);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page.getByRole('button', { name: 'Show by reference' }).click();
    await expect(panel).toBeVisible();
    await page.getByRole('button', { name: 'Hide by reference' }).evaluate((el) => {
        if (!(el instanceof HTMLButtonElement)) throw new Error('Expected button');
        el.click();
    });
    await expect(panel).toBeHidden();
    await expect(page.getByLabel('Events')).toHaveText('popup true|popup false|popup true|popup false');
});

test('native dialogs focus content, honour controlled dismissal veto and restore focus', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Uncontrolled', exact: true });
    await trigger.click();
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(page.getByLabel('Events')).toHaveText('dialog true|dialog false');
    const controlled = page.getByRole('button', { name: 'Controlled', exact: true });
    await page.getByRole('button', { name: 'Toggle dismiss veto' }).click();
    await controlled.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Preferred focus' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Preferences' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Preferences' }).getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByLabel('Events')).toHaveText('dialog true|dialog false|request false|request false');
    await page.getByRole('button', { name: 'Toggle dismiss veto', includeHidden: true }).evaluate((el) => {
        if (!(el instanceof HTMLButtonElement)) throw new Error('Expected button');
        el.click();
    });
    await page.mouse.click(2, 2);
    await expect(page.getByRole('dialog', { name: 'Preferences' })).toBeHidden();
    await expect(controlled).toBeFocused();
});

test('confirmation initially focuses Cancel, handles Cancel and Confirm and disables pending actions', async ({
    page,
}) => {
    const trigger = page.getByRole('button', { name: 'Confirm example' });
    await trigger.click();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await trigger.click();
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(page.getByLabel('Events')).toHaveText('confirm');
    await page.getByRole('button', { name: 'Toggle pending' }).click();
    await trigger.click();
    await expect(page.getByRole('button', { name: 'Pending', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
});

test('tooltip waits for hover, survives travel, suppresses after Escape and opens for keyboard focus', async ({
    page,
}) => {
    const trigger = page.getByRole('button', { name: 'Read help' }),
        tip = page.getByRole('tooltip');
    await trigger.hover();
    await expect(tip).toBeVisible();
    await tip.hover();
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await page.getByRole('textbox', { name: 'After', exact: true }).hover();
    await trigger.focus();
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await page.getByRole('textbox', { name: 'After', exact: true }).focus();
    await trigger.focus();
    await expect(tip).toBeVisible();
    await page.getByRole('button', { name: 'Toggle tooltip' }).click();
    await expect(trigger).toHaveCount(0);
    await expect(tip).toHaveCount(0);
});

test('geometry and light-dismiss fallbacks keep the same placement and backdrop semantics', async ({ page }) => {
    await page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (property: string, value?: string) =>
            property === 'anchor-name: --ui-anchor'
                ? false
                : value === undefined
                  ? supports(property)
                  : supports(property, value);
        Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', { configurable: true, value: undefined });
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'closedBy');
    });
    await page.reload();
    const trigger = page.getByRole('button', { name: 'Show account', exact: true });
    await trigger.click();
    const panel = page.locator('.root-class > .ui-popover');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS('position', 'fixed');
    await expect.poll(async () => panel.evaluate((el) => el.style.left)).not.toBe('');
    const a = await trigger.boundingBox(),
        b = await panel.boundingBox();
    expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height - 1);
    expect(Math.abs(a!.x - b!.x)).toBeLessThan(3);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Controlled', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Preferences' });
    await expect(dialog).toBeVisible();
    // Prevent Chromium's built-in light-dismiss from masking the compatibility path.
    await dialog.evaluate((el) => el.setAttribute('closedby', 'closerequest'));
    // End a pointer gesture outside after starting in the dialog.
    const d = await dialog.boundingBox();
    await page.mouse.move(d!.x + 8, d!.y + 8);
    await page.mouse.down();
    await page.mouse.move(2, 2);
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    await page.mouse.click(2, 2);
    await expect(dialog).toBeHidden();
});

test('a confirmation can opt out of backdrop dismissal while retaining Escape', async ({ page }) => {
    await page.getByRole('button', { name: 'Explicit backdrop opt-out' }).click();
    const modal = page.getByRole('dialog', { name: 'Review changes' });
    await expect(modal).toBeVisible();
    await page.mouse.click(3, 120);
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
});

test('popover trigger names include the visible text and name an icon-only trigger', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Show account', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open account Profile', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

test('an open popup follows a direction change and dismisses when its anchor scrolls away', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Show account', exact: true });
    const panel = page.locator('.root-class > .ui-popover');
    await page.addStyleTag({ content: 'body { min-height: 250vh } .root-class { margin-inline: 25% }' });
    await trigger.click();
    await expect(panel).toBeVisible();

    // On browsers with native CSS anchors, a direction change is a CSS-only update.
    if (await page.evaluate(() => CSS.supports('position-area: bottom span-right') && CSS.supports('anchor-name: --ui-anchor'))) {
        await expect.poll(() => panel.evaluate(el => el.style.left)).toBe('');
        await page.locator('.root-class').evaluate(el => el.setAttribute('dir', 'rtl'));
        await expect.poll(async () => {
            const a = await trigger.boundingBox();
            const b = await panel.boundingBox();
            return Math.abs(a!.x + a!.width - b!.x - b!.width);
        }).toBeLessThan(2);
    }

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(panel).toBeHidden();
    await trigger.click();
    await expect(panel).toBeVisible();
});

test('all four sides and three alignments follow their trigger in both text directions', async ({ page }) => {
    await page.goto('/tests/fixtures/overlays.html?placements');
    await expect(page.getByRole('button')).toHaveCount(12);
    for (const dir of ['ltr', 'rtl']) {
        await page.locator('html').evaluate((el, direction) => el.setAttribute('dir', direction), dir);
        for (const trigger of await page.getByRole('button').all()) {
            await trigger.click();
            const panel = page.locator(':popover-open');
            const side = await panel.getAttribute('data-ui-anchor-side');
            const align = await panel.getAttribute('data-ui-anchor-align');
            await expect.poll(async () => {
                const a = await trigger.boundingBox();
                const b = await panel.boundingBox();
                if (!a || !b) return Infinity;
                const vertical = side === 'top' || side === 'bottom';
                const gap = side === 'top' ? a.y - b.y - b.height : side === 'bottom' ? b.y - a.y - a.height
                    : side === 'left' ? a.x - b.x - b.width : b.x - a.x - a.width;
                if (gap < 0) return Infinity;
                const start = vertical ? b.x - a.x : b.y - a.y;
                const sizeDifference = vertical ? b.width - a.width : b.height - a.height;
                const end = vertical && dir === 'rtl' ? align === 'start' : align === 'end';
                return Math.abs(start + (align === 'center' ? sizeDifference / 2 : end ? sizeDifference : 0));
            }, { message: [dir, side, align].join(' ') }).toBeLessThan(2);
            await page.keyboard.press('Escape');
        }
    }
});

test('the preferred side flips when the popup would run off the screen', async ({ page }) => {
    await page.goto('/tests/fixtures/overlays.html?placements');
    const trigger = page.getByRole('button', { name: 'bottom start', exact: true });
    const panel = page.locator(':popover-open');
    await trigger.evaluate(el => {
        const root = el.closest<HTMLElement>('[data-ui-root="popover"]')!;
        Object.assign(root.style, { position: 'fixed', bottom: '1px', left: '35vw' });
    });
    await trigger.click();
    await expect.poll(async () => {
        const a = await trigger.boundingBox();
        const b = await panel.boundingBox();
        return a && b ? a.y - b.y - b.height : -Infinity;
    }).toBeGreaterThanOrEqual(0);
});
