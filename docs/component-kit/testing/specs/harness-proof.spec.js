import { test, expect } from '@playwright/test';
import { componentFile } from '../component-file.js';

const suite = componentFile(test, {
  entry: '/testing/harness-probe.js',
  tags: ['harness-probe'],
  controlledClock: true,
  verifyReleased: async page => {
    expect(await page.evaluate(async () => {
      const { probeDiagnostics } = await import('/testing/harness-probe.js');
      return probeDiagnostics();
    })).toEqual({ listeners: 0, timers: 0, instances: 0, lateCommits: 0 });
  },
});

const markup = `
  <harness-probe>
    <button type="button" data-probe="increment">Increment</button>
    <button type="button" data-probe="delay">Increment later</button>
    <output aria-label="Count">0</output>
  </harness-probe>`;

let originalPage;
test.beforeAll(() => { originalPage = suite.page; });

test('HARNESS-001 reuses the file page and operates native buttons', async () => {
  expect(suite.page).toBe(originalPage);
  await suite.mount(markup);
  await suite.page.getByRole('button', { name: 'Increment', exact: true }).click();
  await expect(suite.page.getByLabel('Count')).toHaveText('1');
});

test('HARNESS-002 starts the next case from an empty document fixture', async () => {
  expect(suite.page).toBe(originalPage);
  await suite.mount(markup);
  await expect(suite.page.getByLabel('Count')).toHaveText('0');
  await suite.page.getByRole('button', { name: 'Increment', exact: true }).focus();
  await suite.page.keyboard.press('Space');
  await expect(suite.page.getByLabel('Count')).toHaveText('1');
});

test('HARNESS-003 sets properties before the first connection', async () => {
  await suite.mount(markup, async fixture => {
    await fixture.evaluate(root => { root.querySelector('harness-probe').seed = 7; });
  });
  await expect(suite.page.getByLabel('Count')).toHaveText('7');
});

test('HARNESS-004 controls timer boundaries without sleeps', async () => {
  await suite.mount(markup);
  await suite.page.getByRole('button', { name: 'Increment later' }).click();
  await suite.advance(49);
  await expect(suite.page.getByLabel('Count')).toHaveText('0');
  await suite.advance(1);
  await expect(suite.page.getByLabel('Count')).toHaveText('1');
});

test('HARNESS-005 disconnects before remount and rejects stale timer work', async () => {
  await suite.mount(markup);
  await suite.page.getByRole('button', { name: 'Increment later' }).click();
  await suite.unmount();
  await suite.advance(100);
  await suite.mount(markup);
  await expect(suite.page.getByLabel('Count')).toHaveText('0');
});

test('HARNESS-006 fixture replacement does not accumulate listeners', async () => {
  for (let index = 0; index < 3; index++) {
    await suite.mount(markup);
    await suite.page.getByRole('button', { name: 'Increment', exact: true }).click();
    await expect(suite.page.getByLabel('Count')).toHaveText('1');
  }
});

test('HARNESS-007 rejects fixture-authored CSS', async () => {
  await expect(suite.mount('<div style="height: 100px">Styled fixture</div>'))
    .rejects.toThrow('plain markup without CSS');
  await suite.mount('<button type="button">Unstyled fixture</button>');
  await expect(suite.page.getByRole('button', { name: 'Unstyled fixture' })).toBeVisible();
});
