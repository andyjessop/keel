// Shared infrastructure evidence: the file-owned page harness, the flat machine
// runtime, the resource ledger, attachment ownership and the custom-element
// lifecycle base. Not a component family suite. The probe element is test
// support (src/testing/foundation-probe.ts) and is not shipped.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const PROBE = "/build/testing/foundation-probe.js";

const suite = componentFile(test, {
  entry: PROBE,
  tags: ["ui-test-probe"],
  controlledClock: true,
  verifyReleased: expectReleased,
});

const probe = (attributes = "") => `
  <ui-test-probe ${attributes}>
    <button type="button" data-ui-part="increment">Increment</button>
    <output data-ui-part="output" aria-label="Count"></output>
  </ui-test-probe>`;

let filePage;
test.beforeAll(() => {
  filePage = suite.page;
});

test("FOUNDATION-001 reuses one file page and drives a native fixture", async () => {
  expect(suite.page).toBe(filePage);
  await suite.mount(`
    <form id="native">
      <label>Name <input name="name" value="Ada"></label>
      <button name="intent" value="save">Save</button>
    </form>`);
  const page = suite.page;
  const submitted = await page.evaluate(() => {
    const form = document.getElementById("native");
    return new Promise((resolve) => {
      form.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();
          resolve([...new FormData(form, event.submitter)]);
        },
        { once: true },
      );
      form.querySelector("button").click();
    });
  });
  expect(submitted).toEqual([
    ["name", "Ada"],
    ["intent", "save"],
  ]);
});

test("FOUNDATION-002 a fresh case starts from an empty fixture and fresh instance", async () => {
  expect(suite.page).toBe(filePage);
  await suite.mount(probe('default-value="3"'));
  const page = suite.page;
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.getByLabel("Count")).toHaveText("3");
  await page.getByRole("button", { name: "Increment" }).click();
  await expect(page.getByLabel("Count")).toHaveText("4");
  const counts = await readResources(page);
  expect(counts.totals.attachments).toBe(1);
  expect(counts.totals.listeners).toBeGreaterThan(0);
});

test("FOUNDATION-003 waits for late parts with data-ui-ready false", async () => {
  await suite.mount(`<ui-test-probe><button type="button" data-ui-part="increment">Increment</button></ui-test-probe>`);
  const page = suite.page;
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "false");
  expect((await readResources(page)).totals.attachments).toBe(0);
  await page.evaluate(() => {
    const output = document.createElement("output");
    output.dataset.uiPart = "output";
    output.setAttribute("aria-label", "Count");
    document.querySelector("ui-test-probe").append(output);
  });
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.getByLabel("Count")).toHaveText("0");
});

test("FOUNDATION-004 explicit options win over attributes, later attributes update their field", async () => {
  await suite.mount(probe('default-value="5" disabled'), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-test-probe").options = { defaultValue: 9 };
    });
  });
  const page = suite.page;
  await expect(page.getByLabel("Count")).toHaveText("9");
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-state", "disabled");
  await page.getByRole("button", { name: "Increment" }).click();
  await expect(page.getByLabel("Count")).toHaveText("9");
  await page.evaluate(() => document.querySelector("ui-test-probe").removeAttribute("disabled"));
  await expect(page.locator("ui-test-probe")).not.toHaveAttribute("data-ui-state", /disabled/);
  await page.getByRole("button", { name: "Increment" }).click();
  await expect(page.getByLabel("Count")).toHaveText("10");
});

test("FOUNDATION-005 recovers options assigned before upgrade", async () => {
  const page = suite.page;
  await suite.mount(`<ui-test-probe-upgrade><button type="button" data-ui-part="increment">Increment</button><output data-ui-part="output" aria-label="Count"></output></ui-test-probe-upgrade>`, async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-test-probe-upgrade").options = { defaultValue: 42 };
    });
  });
  await expect(page.getByLabel("Count")).toBeEmpty();
  await page.evaluate(() => {
    const Probe = customElements.get("ui-test-probe");
    customElements.define("ui-test-probe-upgrade", class extends Probe {});
  });
  await expect(page.getByLabel("Count")).toHaveText("42");
  await expect(page.locator("ui-test-probe-upgrade")).toHaveAttribute("data-ui-ready", "true");
});

test("FOUNDATION-006 cancelable request rejects an uncontrolled commit; controlled waits for the host", async () => {
  await suite.mount(`${probe()}${probe('value="1"').replace("Count", "Controlled")}`);
  const page = suite.page;
  const log = await page.evaluateHandle(() => {
    const entries = [];
    // Listeners live on the mounted probes, so removing the fixture removes them.
    for (const probe of document.querySelectorAll("ui-test-probe")) {
      probe.addEventListener("ui-value-request", (event) => {
        entries.push(event.detail.value);
        if (event.detail.value === 1 && event.target.getAttribute("value") === null) event.preventDefault();
      });
    }
    return entries;
  });
  const [free, controlled] = await page.locator("ui-test-probe").all();
  await free.getByRole("button").click();
  await expect(page.getByLabel("Count")).toHaveText("0");
  await controlled.getByRole("button").click();
  await expect(page.getByLabel("Controlled")).toHaveText("1");
  await page.evaluate(() => document.querySelectorAll("ui-test-probe")[1].setAttribute("value", "2"));
  await expect(page.getByLabel("Controlled")).toHaveText("2");
  expect(await log.jsonValue()).toEqual([1, 2]);
});

test("FOUNDATION-007 timers follow the controlled clock and die with their owner", async () => {
  await suite.mount(probe('delay="50"'));
  const page = suite.page;
  await page.evaluate(() => document.querySelector("ui-test-probe").delay());
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-activity", "working");
  expect((await readResources(page)).totals.timers).toBe(1);
  await suite.advance(49);
  await expect(page.getByLabel("Count")).toHaveText("0");
  await suite.advance(1);
  await expect(page.getByLabel("Count")).toHaveText("1");
  expect((await readResources(page)).totals.timers).toBe(0);
  await page.evaluate(() => document.querySelector("ui-test-probe").delay());
  await suite.unmount();
  await suite.advance(100);
  await expectReleased(page);
});

test("FOUNDATION-008 a superseded async result cannot commit, and removal aborts pending work", async () => {
  await suite.mount(probe());
  const page = suite.page;
  await page.evaluate(() => {
    const element = document.querySelector("ui-test-probe");
    window.__deferred = [];
    element.options = {
      load: (signal) =>
        new Promise((resolve, reject) => {
          window.__deferred.push({ resolve, signal });
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    };
  });
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__deferred));
  await page.evaluate(() => document.querySelector("ui-test-probe").load());
  await page.evaluate(() => document.querySelector("ui-test-probe").load());
  expect((await readResources(page)).totals.operations).toBe(1);
  const before = await lateCallbacks(page);
  await page.evaluate(() => window.__deferred[1].resolve(20));
  await expect(page.getByLabel("Count")).toHaveText("20");
  await page.evaluate(() => window.__deferred[0].resolve(10));
  // The clock is paused, so flush microtasks rather than waiting on a timer.
  await page.evaluate(async () => {
    for (let index = 0; index < 5; index++) await Promise.resolve();
  });
  await expect(page.getByLabel("Count")).toHaveText("20");
  await page.evaluate(() => document.querySelector("ui-test-probe").load());
  await suite.unmount();
  expect(await page.evaluate(() => window.__deferred[2].signal.aborted)).toBe(true);
  expect(await lateCallbacks(page)).toBeGreaterThanOrEqual(before);
});

test("FOUNDATION-009 reconnect keeps the uncontrolled value and reacquires resources", async () => {
  await suite.mount(probe());
  const page = suite.page;
  await page.getByRole("button", { name: "Increment" }).click();
  await page.getByRole("button", { name: "Increment" }).click();
  await page.evaluate(() => {
    const element = document.querySelector("ui-test-probe");
    const parent = element.parentElement;
    element.remove();
    window.__detached = element;
    parent.append(element);
  });
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__detached));
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.getByLabel("Count")).toHaveText("2");
  expect((await readResources(page)).totals.attachments).toBe(1);
});

test("FOUNDATION-010 direct destroy restores only unchanged controller writes", async () => {
  await suite.mount(`
    <div id="direct" data-ui-result="kept">
      <button type="button" data-ui-part="increment">Increment</button>
      <output data-ui-part="output" aria-label="Count"></output>
    </div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { attachProbe } = await import(url);
    const root = document.getElementById("direct");
    const handle = attachProbe(root, { disabled: true });
    const during = {
      root: root.getAttribute("data-ui-root"),
      state: root.getAttribute("data-ui-state"),
      result: root.getAttribute("data-ui-result"),
    };
    let duplicate = "";
    try {
      attachProbe(root, {});
    } catch (error) {
      duplicate = error.message;
    }
    root.setAttribute("data-ui-activity", "host-write");
    handle.destroy();
    handle.destroy();
    handle.update({ disabled: false, defaultValue: 7 });
    return {
      during,
      duplicate,
      after: {
        root: root.getAttribute("data-ui-root"),
        state: root.getAttribute("data-ui-state"),
        activity: root.getAttribute("data-ui-activity"),
        result: root.getAttribute("data-ui-result"),
      },
    };
  }, PROBE);
  expect(result).toEqual({
    during: { root: "probe", state: "disabled", result: "none" },
    duplicate: "probe is already attached",
    after: { root: null, state: null, activity: "host-write", result: "kept" },
  });
  await expectReleased(page);
});

test("FOUNDATION-011 invalid structure reports an error, stays unready and recovers", async () => {
  await suite.mount(`<ui-test-probe>
      <button type="button" data-ui-part="increment">One</button>
      <button type="button" data-ui-part="increment">Two</button>
      <output data-ui-part="output" aria-label="Count"></output>
    </ui-test-probe>`);
  const page = suite.page;
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(() => suite.consumeBrowserErrors(/Expected one increment part/).length).toBe(1);
  await page.evaluate(() => document.querySelectorAll('[data-ui-part="increment"]')[1].remove());
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
});

test("FOUNDATION-012 registration is idempotent and rejects a conflicting implementation", async () => {
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const first = customElements.get("ui-test-probe");
    const module = await import(url);
    let error = "";
    try {
      customElements.define("ui-test-probe", class extends HTMLElement {});
    } catch (caught) {
      error = caught.name;
    }
    return { same: customElements.get("ui-test-probe") === first && module.ProbeElement === first, error };
  }, PROBE);
  expect(result).toEqual({ same: true, error: "NotSupportedError" });
});

test("FOUNDATION-013 nested instances keep independent parts and values", async () => {
  await suite.mount(`
    <ui-test-probe id="outer">
      <button type="button" data-ui-part="increment">Outer</button>
      <output data-ui-part="output" aria-label="Outer count"></output>
      <ui-test-probe id="inner">
        <button type="button" data-ui-part="increment">Inner</button>
        <output data-ui-part="output" aria-label="Inner count"></output>
      </ui-test-probe>
    </ui-test-probe>`);
  const page = suite.page;
  await expect(page.locator("#outer")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.locator("#inner")).toHaveAttribute("data-ui-ready", "true");
  await page.getByRole("button", { name: "Inner" }).click();
  await expect(page.getByLabel("Inner count")).toHaveText("1");
  await expect(page.getByLabel("Outer count")).toHaveText("0");
});

test("FOUNDATION-014 the ledger detects a resource held by a mounted component", async () => {
  await suite.mount(probe());
  const page = suite.page;
  const mounted = await readResources(page);
  expect(mounted.totals.attachments).toBe(1);
  expect(Object.keys(mounted.detail).some((key) => key.startsWith("probe:"))).toBe(true);
  await suite.unmount();
  await expectReleased(page);
});
