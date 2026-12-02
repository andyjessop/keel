// Adapted from docs/component-kit/testing/component-file.js for the Keel
// design-system package. Owned by the orchestrator; component workers use it
// unchanged. Additions: harness path, consumeBrowserErrors, and an in-page
// uncaught-error collector (WebKit coalesces identical repeated console
// messages, so Playwright's pageerror alone misses a repeated error).
import assert from 'node:assert/strict';

/**
 * Register once at the top level of one component's .spec.js file.
 *
 * A manually created context/page is owned by this file's beforeAll/afterAll.
 * Do not request Playwright's per-test `page` or `context` fixture in its tests.
 * `verifyReleased` is a read-only assertion against shared resource diagnostics.
 */
export function componentFile(test, {
  entry,
  tags = [],
  harnessPath = '/harness.html',
  styleOwnership = [],
  verifyReleased,
  scripted = Boolean(entry) || tags.length > 0,
  controlledClock = false,
  contextOptions = {},
} = {}) {
  if (scripted) {
    assert.equal(typeof verifyReleased, 'function',
      'Scripted component files must supply a read-only resource assertion in verifyReleased');
  }
  test.describe.configure({ mode: 'default' });

  let context;
  let page;
  let fixture;
  let baseline;
  let epoch;
  let pageErrors = [];
  // Messages a case consumed; a matching late pageerror is discounted once each.
  let consumed = [];
  // Errors thrown by Playwright's own injected hit-testing (not page code); recorded, not failed.
  let toolErrors = [];
  let consoleErrors = [];
  let hostCleanups = [];
  let traceStarted = false;
  let chunkStarted = false;

  const remember = async (failures, work) => {
    try { await work(); } catch (error) { failures.push(error); }
  };

  async function settle() {
    // A browser task boundary plus microtasks. Do not drain arbitrary timers.
    await page.evaluate(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  async function assertStyleBoundary() {
    const violations = await page.evaluate(ownership => {
      const problems = [];
      if (document.querySelector('style, link[rel~="stylesheet"]')) {
        problems.push('Authored stylesheet or style element');
      }
      if (document.adoptedStyleSheets.length) problems.push('Adopted stylesheet');
      for (const element of document.querySelectorAll('[style]')) {
        for (let index = 0; index < element.style.length; index++) {
          const property = element.style.item(index);
          // Inside the fixture any declared rule applies; outside it only an explicit
          // root-element rule (a scroll lock's owned html properties) can apply.
          const inFixture = document.getElementById('fixture').contains(element);
          const isRoot = element === document.documentElement;
          const permitted = (inFixture || isRoot)
            && ownership.some(rule => (inFixture || rule.selector === 'html') && element.matches(rule.selector)
              && rule.properties.includes(property));
          if (!permitted) problems.push(`${element.localName}: unowned ${property}`);
        }
      }
      return problems;
    }, styleOwnership);
    assert.deepEqual(violations, [], 'The unstyled fixture boundary was crossed');
  }

  async function assertDocumentBaseline() {
    const actual = await page.evaluate(() => ({
      children: [...document.body.children].map(element => element.id),
      documentAttributes: [...document.documentElement.attributes].map(a => [a.name, a.value]).sort(),
      bodyAttributes: [...document.body.attributes].map(a => [a.name, a.value]).sort(),
      cookies: document.cookie,
      localStorage: { ...localStorage },
      sessionStorage: { ...sessionStorage },
      openDialogs: document.querySelectorAll('dialog[open]').length,
      openPopovers: document.querySelectorAll(':popover-open').length,
      selectedText: document.getSelection()?.toString() ?? '',
    }));
    assert.deepEqual(actual, baseline, 'A test or component changed the persistent harness document');
    assert.equal(context.pages().length, 1, 'Unexpected additional browser page');
  }

  async function unmount() {
    if (!fixture || page.isClosed()) return;
    await fixture.evaluate(element => { element.innerHTML = ''; });
    await settle();
    await verifyReleased?.(page);
  }

  test.beforeAll(async ({ browser }, testInfo) => {
    const configured = testInfo.project.use;
    const baseURL = configured.baseURL;
    assert.ok(baseURL, 'Set use.baseURL to the selected worktree test server');
    context = await browser.newContext({
      ...configured.contextOptions,
      ...contextOptions,
      baseURL,
    });
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    traceStarted = true;
    page = await context.newPage();
    page.setDefaultTimeout(3_000);
    page.on('pageerror', error => {
      const message = String(error);
      if (/non-finite/.test(message) && /elementsFromPoint/.test(error.stack ?? '')) {
        toolErrors.push(error.stack);
        return;
      }
      const index = consumed.findIndex(entry => message.includes(entry));
      if (index === -1) pageErrors.push(message);
      else consumed.splice(index, 1);
    });
    await context.addInitScript(() => {
      const errors = [];
      Object.defineProperty(window, '__keelHarnessErrors', { value: errors });
      window.addEventListener('error', event => {
        const stack = String(event.error?.stack ?? '');
        // Playwright's own hit-target check in WebKit, not the page under test (decision D-035).
        if (/non-finite/.test(String(event.message)) && /elementsFromPoint/.test(stack)) return;
        errors.push(String(event.error?.message ?? event.message));
      });
      window.addEventListener('unhandledrejection', event => {
        errors.push(String(event.reason?.message ?? event.reason));
      });
    });
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    if (controlledClock) {
      epoch = new Date('2026-01-01T12:00:00.000Z');
      await page.clock.install({ time: epoch });
      await page.clock.pauseAt(new Date(epoch.getTime() + 1000));
    }
    // One navigation per file attempt; under machine load it can exceed the 3 s interaction default.
    await page.goto(harnessPath, { waitUntil: 'load', timeout: 30_000 });
    // Input warm-up: under load a freshly created page (seen in WebKit) can drop
    // the first synthesised mouse input. Wait until a real press on the
    // persistent sentinel is delivered before any case runs (decision D-047).
    await page.bringToFront();
    await page.evaluate(() => {
      window.__keelWarm = false;
      document.getElementById('before-fixture').addEventListener('pointerdown', () => { window.__keelWarm = true; }, { once: true });
    });
    for (let attempt = 0; attempt < 20; attempt++) {
      const box = await page.locator('#before-fixture').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.up();
      if (await page.evaluate(() => window.__keelWarm)) break;
      await page.mouse.move(0, 0);
    }
    assert.equal(await page.evaluate(() => window.__keelWarm), true, 'The page never received mouse input');
    await page.evaluate(() => { delete window.__keelWarm; });
    fixture = await page.$('#fixture');
    assert.ok(fixture, 'The harness must provide #fixture');
    baseline = await page.evaluate(() => ({
      children: [...document.body.children].map(element => element.id),
      documentAttributes: [...document.documentElement.attributes].map(a => [a.name, a.value]).sort(),
      bodyAttributes: [...document.body.attributes].map(a => [a.name, a.value]).sort(),
      cookies: document.cookie,
      localStorage: { ...localStorage },
      sessionStorage: { ...sessionStorage },
      openDialogs: document.querySelectorAll('dialog[open]').length,
      openPopovers: document.querySelectorAll(':popover-open').length,
      selectedText: document.getSelection()?.toString() ?? '',
    }));
    if (entry) {
      await page.evaluate(async url => { await import(url); }, new URL(entry, baseURL).href);
    }
    await page.waitForFunction(names => names.every(name => customElements.get(name)), tags);
    await verifyReleased?.(page);
    await assertStyleBoundary();
    assert.deepEqual(pageErrors, [], 'Entry import caused an uncaught error');
    assert.deepEqual(consoleErrors, [], 'Entry import logged an error');
  });

  test.beforeEach(async ({}, testInfo) => {
    assert.deepEqual(pageErrors, [], 'A previous case emitted a late uncaught error');
    assert.deepEqual(consoleErrors, [], 'A previous case emitted a late console error');
    pageErrors = [];
    consoleErrors = [];
    hostCleanups = [];
    consumed = [];
    await page.evaluate(() => window.__keelHarnessErrors.splice(0));
    await assertDocumentBaseline();
    assert.equal(await fixture.evaluate(element => element.childNodes.length), 0);
    await page.mouse.move(0, 0);
    await page.locator('#before-fixture').focus();
    await context.tracing.startChunk({ title: testInfo.title });
    chunkStarted = true;
  });

  test.afterEach(async ({}, testInfo) => {
    if (!page || page.isClosed()) return;
    const failures = [];
    // Inspect before removing the component so forbidden style cannot disappear.
    await remember(failures, assertStyleBoundary);
    await remember(failures, unmount);
    // Host observers remain attached through disconnect and resource checks.
    for (const cleanup of hostCleanups.reverse()) await remember(failures, cleanup);
    hostCleanups = [];
    await remember(failures, async () => {
      for (const key of ['Shift', 'Control', 'Alt', 'Meta']) await page.keyboard.up(key);
      for (const button of ['left', 'middle', 'right']) await page.mouse.up({ button });
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.getSelection()?.removeAllRanges());
      await page.locator('#before-fixture').focus();
      await assertDocumentBaseline();
    });
    await remember(failures, async () => assert.deepEqual(pageErrors, [], 'Uncaught browser error'));
    await remember(failures, async () =>
      assert.deepEqual(await page.evaluate(() => window.__keelHarnessErrors.splice(0)), [], 'Uncaught browser error'));
    await remember(failures, async () => assert.deepEqual(consoleErrors, [], 'Browser console error'));
    for (const stack of toolErrors.splice(0)) {
      testInfo.annotations.push({ type: 'playwright-tool-error', description: stack });
    }
    const failed = failures.length > 0 || testInfo.status !== testInfo.expectedStatus;
    if (chunkStarted) {
      if (failed) {
        const path = testInfo.outputPath('trace.zip');
        await context.tracing.stopChunk({ path });
        await testInfo.attach('browser trace', { path, contentType: 'application/zip' });
      } else {
        await context.tracing.stopChunk();
      }
      chunkStarted = false;
    }
    if (failures.length) throw new AggregateError(failures, 'Component cleanup or harness invariant failed');
  });

  test.afterAll(async () => {
    if (!context) return;
    try {
      if (fixture && page && !page.isClosed()) await unmount();
      if (chunkStarted) await context.tracing.stopChunk();
      if (traceStarted) await context.tracing.stop();
      await fixture?.dispose();
    } finally {
      await context.close();
    }
  });

  return {
    get page() { return page; },
    get context() { return context; },
    async mount(html, initialise) {
      await unmount();
      // Reject test-authored CSS before connecting any parsed element.
      await fixture.evaluate((element, markup) => {
        const template = document.createElement('template');
        template.innerHTML = markup;
        if (template.content.querySelector('style, [style], link[rel~="stylesheet"], script')) {
          throw new Error('Mount fixtures must contain plain markup without CSS or scripts');
        }
        element.remove();
        element.innerHTML = markup;
      }, html);
      try {
        // Set structured .options/properties on detached, already-upgraded nodes.
        // The first connectedCallback therefore sees the intended ownership mode.
        if (initialise) await initialise(fixture, page);
        await fixture.evaluate(element => {
          document.getElementById('after-fixture').before(element);
        });
        await settle();
        await assertStyleBoundary();
      } catch (error) {
        await fixture.evaluate(element => {
          element.innerHTML = '';
          document.getElementById('after-fixture').before(element);
        });
        throw error;
      }
    },
    unmount,
    trackHostCleanup(cleanup) {
      assert.equal(typeof cleanup, 'function');
      hostCleanups.push(cleanup);
    },
    /**
     * Remove and return the uncaught browser errors captured since this case
     * started that match `pattern`. A case that deliberately supplies invalid
     * markup asserts its reported error this way; any other error still fails
     * the case in afterEach.
     */
    /**
     * Remove and return the uncaught browser errors captured since this case
     * started whose message matches `pattern`. Async: reads the in-page
     * collector. A case that deliberately supplies invalid input asserts its
     * reported error this way; any other error still fails the case.
     */
    async consumeBrowserErrors(pattern) {
      const matched = await page.evaluate(source => {
        const regex = new RegExp(source.pattern, source.flags);
        const errors = window.__keelHarnessErrors;
        const taken = errors.filter(message => regex.test(message));
        const kept = errors.filter(message => !regex.test(message));
        errors.splice(0, errors.length, ...kept);
        return taken;
      }, { pattern: pattern.source, flags: pattern.flags.replace('g', '') });
      for (const message of matched) {
        const index = pageErrors.findIndex(entry => entry.includes(message));
        if (index === -1) consumed.push(message);
        else pageErrors.splice(index, 1);
      }
      return matched;
    },
    async advance(milliseconds) {
      assert.ok(controlledClock, 'Enable controlledClock once for this file');
      assert.ok(Number.isFinite(milliseconds) && milliseconds >= 0);
      await page.clock.runFor(milliseconds);
      await settle();
    },
  };
}
