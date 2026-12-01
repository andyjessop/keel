import { expect, test, type Locator } from '@playwright/test';

test.afterEach(async ({ page }) => {
    expect((await page.pageErrors()).map(error => error.stack ?? error.message)).toEqual([]);
});


async function bounds(locator: Locator) {
    await expect(locator).toBeVisible();
    const box = await locator.boundingBox();
    if (!box) throw new Error('Element has no visible bounds');
    return box;
}

for (const width of [390, 1280]) {
    test.describe('Interactive catalogue at ' + width + 'px', () => {
        test.use({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });

        test('the accordion heading stays under the pointer in the preview and both state examples', async ({
            page,
        }) => {
            await page.goto('/#accordion');
            const headings = page.locator('main summary');
            await expect(headings).toHaveCount(3);
            for (const summary of await headings.all()) {
                await summary.scrollIntoViewIfNeeded();
                const before = await bounds(summary);
                await summary.click();
                expect(await bounds(summary)).toEqual(before);
                await summary.press('Enter');
                expect(await bounds(summary)).toEqual(before);
            }
        });

        test('collapsed tree children disappear and the branch stays in place', async ({ page }) => {
            await page.goto('/#tree');
            const branch = page.getByRole('treeitem', { name: 'Form controls' });
            const leaf = page.getByText('Text field', { exact: true });
            const before = await bounds(branch);
            await expect(leaf).toBeHidden();
            await branch.press('ArrowRight');
            await expect(leaf).toBeVisible();
            expect(await bounds(branch)).toEqual(before);
            await branch.press('ArrowLeft');
            await expect(leaf).toBeHidden();
        });

        test('the results panel spans its combobox input, and the menu trigger stays in place after an action', async ({
            page,
        }) => {
            await page.goto('/#combobox');
            const input = page.locator('.stage input[role="combobox"]');
            await input.press('ArrowDown');
            const box = await bounds(input);
            const list = page.getByRole('listbox');
            await expect.poll(async () => Math.abs((await bounds(list)).width - box.width)).toBeLessThan(1.1);

            await page.goto('/#menu');
            const trigger = page.locator('.stage').getByRole('button', { name: 'Draft actions' });
            await trigger.focus();
            const before = await bounds(trigger);
            await trigger.press('ArrowDown');
            await page.getByRole('menuitem', { name: 'Save draft' }).press('Enter');
            await expect(page.locator('.stage [role=status]')).toHaveText('Saved');
            const after = await bounds(trigger);
            expect(after.x).toBeCloseTo(before.x, 0);
            expect(after.y).toBeCloseTo(before.y, 0);
        });

        test('pagination keeps its next link on the same row for the full page range', async ({ page }) => {
            await page.goto('/#pagination');
            const pagination = page.locator('.stage nav');
            const next = pagination.getByRole('link', { name: 'Next', exact: true });
            const start = await bounds(next);
            for (let n = 2; n <= 7; n++) {
                await next.click();
                await expect(pagination.getByRole('link', { name: 'Page ' + n, exact: true })).toHaveAttribute(
                    'aria-current',
                    'page',
                );
                const box = await bounds(next);
                expect(box.x).toBeCloseTo(start.x, 0);
                expect(box.y).toBeCloseTo(start.y, 0);
                const pageLink = await bounds(pagination.getByRole('link', { name: 'Page ' + n, exact: true }));
                expect(Math.abs(pageLink.y - box.y)).toBeLessThan(2);
            }
        });
    });
}

test('standalone component CSS honours hidden and leaves until-found to the browser', async ({ page }) => {
    await page.goto('/tests/fixtures/native/');
    const results = await page.evaluate(() => {
        const group = document.createElement('div');
        group.className = 'ui-stack';
        document.body.append(group);
        group.hidden = true;
        const hidden = getComputedStyle(group).display;
        group.setAttribute('hidden', 'until-found');
        const findable = getComputedStyle(group).display;
        group.remove();
        return { hidden, findable };
    });
    expect(results.hidden).toBe('none');
    expect(results.findable).not.toBe('none');
});

test('hovering the invoker leaves the open popover stationary', async ({ page }) => {
    await page.goto('/#popover');
    const trigger = page.locator('.stage button').first();
    await trigger.click();
    await page.mouse.move(2, 2);
    const panel = page.locator('.stage :popover-open');
    await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    const before = await bounds(panel);
    await trigger.hover();
    await trigger.evaluate(async (el) => {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        await Promise.all(el.getAnimations().map((anim) => anim.finished));
    });
    const after = await bounds(panel);
    expect(after.x).toBeCloseTo(before.x, 1);
    expect(after.y).toBeCloseTo(before.y, 1);
});

test('speed dial actions stay in one column on every visible frame when opening and closing', async ({ page }) => {
    await page.goto('/#speeddial');
    const trigger = page.locator('.stage button').first();
    await trigger.waitFor();
    const frames = await trigger.evaluate(async (button) => {
        if (!(button instanceof HTMLButtonElement)) throw new Error('Missing SpeedDial button');
        const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
        const links = Array.from(panel.querySelectorAll('a'));
        const visible: { stacked: boolean; x: number; y: number }[] = [];
        button.click();
        for (let frame = 0; frame < 32; frame++) {
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (frame === 15) button.click();
            const r = panel.getBoundingClientRect();
            if (r.width && r.height) {
                const [a, b] = links.map((link) => link.getBoundingClientRect());
                visible.push({ stacked: b.top >= a.bottom && Math.abs(a.x - b.x) < 1, x: r.x, y: r.y });
            }
        }
        return visible;
    });
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.every((frame) => frame.stacked)).toBe(true);
    for (const frame of frames) {
        expect(frame.x).toBeCloseTo(frames[0].x, 0);
        expect(frame.y).toBeCloseTo(frames[0].y, 0);
    }
    await expect(page.locator('.stage [popover]')).toBeHidden();
});

test('outside clicks dismiss default drawers and both idle and pending confirmation previews', async ({ page }) => {
    for (const name of ['drawer', 'confirmdialog']) {
        await page.goto('/#' + name);
        const triggers = page
            .locator('.stage,.sample-stage')
            .getByRole('button', { name: name === 'drawer' ? 'Open drawer' : 'Open confirmation' });
        await expect(triggers).toHaveCount(name === 'drawer' ? 5 : 2);
        for (const trigger of await triggers.all()) {
            await trigger.click();
            const modal = page.locator('dialog[open]');
            await expect(modal).toBeVisible();
            const rect = (await modal.boundingBox())!;
            const viewport = page.viewportSize()!;
            const corner = [[3, 3], [viewport.width - 3, 3], [3, viewport.height - 3]].find(([x,y]) =>
                x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height);
            expect(corner).toBeDefined();
            await page.mouse.click(corner![0], corner![1]);
            await expect(modal).toHaveCount(0);
        }
    }
});
