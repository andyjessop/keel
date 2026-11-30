// Copy to the assigned component's one canonical <component>.spec.js file.
// Replace the example contract, import URL, tag, parts and requirements.
// This template is not a completed component test and is not discovered by config.
import { test, expect } from '@playwright/test';
import { componentFile } from './component-file.js';

const suite = componentFile(test, {
  entry: '/REPLACE_WITH_BUILT_COMPONENT_ENTRY.js',
  tags: ['ui-example'],
  // Add only exact geometry properties owned by the component contract.
  styleOwnership: [],
  verifyReleased: async page => {
    // Bind to the shared read-only test-support resource ledger. It must report
    // active instances and resources, not reset or dispose of them.
    const snapshot = await page.evaluate(async () => {
      const diagnostics = await import('/REPLACE_WITH_TEST_SUPPORT_ENTRY.js');
      return diagnostics.snapshot();
    });
    expect(snapshot).toEqual({ /* the recorded detached baseline */ });
  },
});

test('EXAMPLE-001 describes one observable requirement', async () => {
  await suite.mount(`
    <ui-example>
      <button type="button" data-ui-part="trigger">Open example</button>
      <div id="example-content" data-ui-part="content" hidden>Content</div>
    </ui-example>`, async fixture => {
    await fixture.evaluate(root => {
      // Set the complete structured options before the first connection.
      root.querySelector('ui-example').options = { disabled: false };
    });
  });
  const page = suite.page;
  await expect(page.locator('ui-example')).toHaveAttribute('data-ui-ready', 'true');
  await page.getByRole('button', { name: 'Open example' }).click();
  await expect(page.getByText('Content', { exact: true })).toBeVisible();
});
