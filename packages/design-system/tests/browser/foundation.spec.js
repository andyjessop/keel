// Shared infrastructure evidence: the file-owned page harness, the flat machine
// runtime, the resource ledger, attachment ownership and the custom-element
// lifecycle base. Not a component family suite. The probe element is test
// support (src/testing/foundation-probe.ts) and is not shipped.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { pointerPress } from "./support/input.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";
import { pointerDrag } from "./support/input.js";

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
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one increment part/)).length).toBe(1);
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

const INTERNALS = "/build/testing/internals.js";

/** Attach shared press handling to #target through a scope owned by the case. */
async function pressFixture(page, options = {}) {
  await page.evaluate(
    async ({ url, options }) => {
      const { lifetime, attachPress } = await import(url);
      const root = document.getElementById("press-root");
      const life = lifetime(root, "press-probe");
      window.__press = { log: [], life };
      const handle = attachPress(document.getElementById("target"), life, {
        ...options,
        onPhase: (detail) => window.__press.log.push(`${detail.phase}:${detail.pointerType}${detail.pressed === undefined ? "" : `:${detail.pressed}`}`),
        onActivate: (detail) => window.__press.log.push(`activate:${detail.pointerType}`),
      });
      window.__press.handle = handle;
      root.addEventListener("remove-press", () => life.destroy());
    },
    { url: INTERNALS, options },
  );
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__press));
}

const pressMarkup = `
  <div id="press-root">
    <form id="press-form"><button id="target" name="intent" value="go">Press me</button></form>
  </div>`;

test("FOUNDATION-015 press reports phases once and one activation per mouse click", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page);
  await page.evaluate(() => document.getElementById("press-form").addEventListener("submit", (e) => e.preventDefault()));
  await page.getByRole("button", { name: "Press me" }).click();
  expect(await page.evaluate(() => window.__press.log)).toEqual([
    "start:mouse",
    "change:mouse:true",
    "up:mouse",
    "end:mouse",
    "change:mouse:false",
    "activate:mouse",
  ]);
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
});

test("FOUNDATION-016 press: leaving cancels activation, re-entering restores it", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page);
  const box = await page.getByRole("button", { name: "Press me" }).boundingBox();
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 200, box.y + 200);
  await page.mouse.up();
  expect(await page.evaluate(() => window.__press.log)).toEqual(["start:mouse", "change:mouse:true", "change:mouse:false", "end:mouse"]);
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
});

test("FOUNDATION-017 press: pending suppresses activation and form submission but keeps focus", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page, { pending: true });
  await page.evaluate(() => {
    window.__press.submits = 0;
    document.getElementById("press-form").addEventListener("submit", (e) => {
      e.preventDefault();
      window.__press.submits++;
    });
  });
  const button = page.getByRole("button", { name: "Press me" });
  await button.click();
  // Engine difference: WebKit does not focus a button on mouse click, so focus
  // retention is asserted for keyboard use only.
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  expect(await page.evaluate(() => [window.__press.log, window.__press.submits])).toEqual([[], 0]);
  await page.evaluate(() => window.__press.handle.update({ pending: false, onActivate: () => window.__press.log.push("activate") }));
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [window.__press.log, window.__press.submits])).toEqual([["activate"], 1]);
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
});

test("FOUNDATION-018 press: keyboard activation is labelled and Enter repeat does not activate again", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page);
  await page.evaluate(() => document.getElementById("press-form").addEventListener("submit", (e) => e.preventDefault()));
  await page.getByRole("button", { name: "Press me" }).focus();
  await page.keyboard.down("Enter");
  await page.evaluate(() =>
    document.getElementById("target").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true })),
  );
  await page.keyboard.up("Enter");
  const log = await page.evaluate(() => window.__press.log);
  expect(log.filter((entry) => entry.startsWith("activate"))).toEqual(["activate:keyboard"]);
  expect(log[0]).toBe("start:keyboard");
  await page.keyboard.press("Space");
  expect((await page.evaluate(() => window.__press.log)).filter((e) => e.startsWith("activate"))).toEqual(["activate:keyboard", "activate:keyboard"]);
  await page.evaluate(() => document.getElementById("target").click());
  expect((await page.evaluate(() => window.__press.log)).at(-1)).toBe("activate:virtual");
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
});

test("FOUNDATION-019 the modality service is reference counted per document", async () => {
  await suite.mount(`<div id="a"></div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, observeModality } = await import(url);
    const { resourceSnapshot } = await import("/build/testing/diagnostics.js");
    const one = createScope("modality-a", document);
    const two = createScope("modality-b", document);
    const read = observeModality(one, document);
    observeModality(two, document);
    const during = resourceSnapshot().totals.services;
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    const keyboard = read();
    one.destroy();
    const afterOne = resourceSnapshot().totals.services;
    two.destroy();
    return { during, keyboard, afterOne, after: resourceSnapshot().totals };
  }, INTERNALS);
  expect(result.during).toBe(1);
  expect(result.keyboard).toBe("keyboard");
  expect(result.afterOne).toBe(1);
  await expectReleased(page);
});

test("FOUNDATION-020 navigation moves skip unavailable items, wrap on request and follow RTL", async () => {
  await suite.mount(`<div id="nav"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { moveForKey, moveIndex } = await import(url);
    const available = (i) => i !== 1 && i !== 4;
    return {
      next: moveIndex(5, 0, "next", available),
      endNoWrap: moveIndex(5, 3, "next", available),
      endWrap: moveIndex(5, 3, "next", available, { wrap: true }),
      first: moveIndex(5, 3, "first", available),
      last: moveIndex(5, 0, "last", available),
      none: moveIndex(0, 0, "next", available),
      rtlRight: moveForKey("ArrowRight", "horizontal", "rtl"),
      ltrRight: moveForKey("ArrowRight", "horizontal", "ltr"),
      verticalIgnoresLeft: moveForKey("ArrowLeft", "vertical", "ltr"),
    };
  }, INTERNALS);
  expect(result).toEqual({
    next: 2,
    endNoWrap: -1,
    endWrap: 0,
    first: 0,
    last: 3,
    none: -1,
    rtlRight: "previous",
    ltrRight: "next",
    verticalIgnoresLeft: null,
  });
});

test("FOUNDATION-021 typeahead matches prefixes, cycles a repeated letter and resets on its timer", async () => {
  await suite.mount(`<div id="ta"></div>`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { createScope, createTypeahead } = await import(url);
    const scope = createScope("typeahead", document);
    window.__ta = { scope, ta: createTypeahead(scope, 500), labels: ["Apple", "Banana", "Blueberry", "Cherry", "berry"] };
  }, INTERNALS);
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__ta));
  const search = (char, from) => page.evaluate(([c, f]) => window.__ta.ta.search(c, window.__ta.labels, f, () => true), [char, from]);
  expect(await search("b", 0)).toBe(1);
  expect(await search("l", 1)).toBe(2);
  await suite.advance(500);
  expect(await search("b", 2)).toBe(4);
  expect(await search("b", 4)).toBe(1);
  await page.evaluate(() => window.__ta.scope.destroy());
});

test("FOUNDATION-022 selection policies: single, multiple toggle/replace/range, disallow empty, all", async () => {
  await suite.mount(`<div id="sel"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { applySelection, selectAll, clearSelection, selectionDetail } = await import(url);
    const order = ["a", "b", "c", "d"];
    const selectable = (k) => k !== "c";
    const single = { mode: "single", behavior: "replace", disallowEmpty: true };
    const multi = { mode: "multiple", behavior: "toggle", disallowEmpty: false };
    const detail = (r) => [selectionDetail(r.selection, order), r.anchor, r.changed];
    return {
      singleKeep: detail(applySelection(single, new Set(["a"]), "a", "a", "toggle", order, selectable)),
      singleMove: detail(applySelection(single, new Set(["a"]), "a", "b", "replace", order, selectable)),
      disabled: detail(applySelection(multi, new Set(), null, "c", "toggle", order, selectable)),
      toggle: detail(applySelection(multi, new Set(["a"]), "a", "b", "toggle", order, selectable)),
      range: detail(applySelection(multi, new Set(["a"]), "a", "d", "extend", order, selectable)),
      all: selectionDetail(selectAll(multi, new Set()).selection, order),
      clearRefused: detail(clearSelection(single, new Set(["a"]))),
    };
  }, INTERNALS);
  expect(result).toEqual({
    singleKeep: [["a"], "a", false],
    singleMove: [["b"], "b", true],
    disabled: [[], null, false],
    toggle: [["a", "b"], "b", true],
    range: [["a", "b", "d"], "a", true],
    all: "all",
    clearRefused: [["a"], null, false],
  });
});

test("FOUNDATION-023 numeric stepping snaps without floating-point drift and respects bounds", async () => {
  await suite.mount(`<div id="num"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { snapToStep, numberParser } = await import(url);
    return [
      snapToStep(0.30000000000000004, 0, 1, 0.1),
      snapToStep(7, 0, 10, 3),
      snapToStep(11, 0, 10, 3),
      snapToStep(-4, 0, 10, 1),
      numberParser("de-DE").parse("1.234,5"),
    ];
  }, INTERNALS);
  expect(result).toEqual([0.3, 6, 9, 0, 1234.5]);
});

test("FOUNDATION-024 positioning places a native popover, projects placement and releases its observers", async () => {
  await suite.mount(`
    <div id="pos-root">
      <button type="button" id="anchor">Anchor</button>
      <div id="pop" popover="manual">Popup content</div>
    </div>`);
  const page = suite.page;
  const during = await page.evaluate(async (url) => {
    const { lifetime, attachPosition } = await import(url);
    const root = document.getElementById("pos-root");
    const pop = document.getElementById("pop");
    const life = lifetime(root, "position-probe");
    pop.showPopover();
    const positioning = attachPosition(life, document.getElementById("anchor"), pop, { side: "bottom", align: "start" }, () => undefined);
    const anchor = document.getElementById("anchor").getBoundingClientRect();
    const rect = pop.getBoundingClientRect();
    const result = { side: positioning.side, placement: pop.getAttribute("data-ui-placement"), below: rect.top >= anchor.bottom, position: pop.style.position };
    pop.hidePopover();
    life.destroy();
    result.restoredStyle = pop.getAttribute("style");
    result.restoredPlacement = pop.getAttribute("data-ui-placement");
    return result;
  }, INTERNALS);
  expect(during).toEqual({ side: "bottom", placement: "bottom", below: true, position: "fixed", restoredStyle: null, restoredPlacement: null });
  await expectReleased(page);
});

test("FOUNDATION-025 production consumer bundles keep custom-element registration", async () => {
  await suite.mount(`<div id="registration"></div>`);
  const page = suite.page;
  const consumers = await page.evaluate(async () => (await fetch("/build/consumers/index.json")).json());
  expect(consumers.length).toBeGreaterThan(0);
  const missing = await page.evaluate(async (names) => {
    const absent = [];
    for (const name of names) {
      await import(`/build/consumers/${name}.js`);
      if (!customElements.get(`ui-${name}`)) absent.push(name);
    }
    return absent;
  }, consumers.map((consumer) => consumer.name));
  expect(missing).toEqual([]);
});

for (const trigger of ["trusted reset button", "scripted form.reset()"]) {
  test(`FOUNDATION-026 form reset is observed after native values are restored (${trigger})`, async () => {
    await suite.mount(`
      <form id="reset-form">
        <input name="title" value="Default" aria-label="Title">
        <button type="reset">Reset</button>
      </form>`);
    const page = suite.page;
    await page.evaluate(async (url) => {
      const { createScope, observeFormReset } = await import(url);
      const scope = createScope("reset-probe", document);
      window.__reset = { scope, seen: [] };
      observeFormReset(scope, document.querySelector('[name="title"]'), ({ cancelled }) => {
        window.__reset.seen.push([document.querySelector('[name="title"]').value, cancelled]);
      });
    }, INTERNALS);
    suite.trackHostCleanup(async () => page.evaluate(() => delete window.__reset));
    await page.getByLabel("Title").fill("Edited");
    if (trigger === "trusted reset button") await page.getByRole("button", { name: "Reset" }).click();
    else await page.evaluate(() => document.getElementById("reset-form").reset());
    await expect.poll(() => page.evaluate(() => window.__reset.seen)).toEqual([["Default", false]]);
    await page.evaluate(() => window.__reset.scope.destroy());
  });
}

test("FOUNDATION-027 a cancelled reset is reported as cancelled and generated IDs skip IDs in use", async () => {
  await suite.mount(`
    <form id="reset-form"><input name="title" value="Default" aria-label="Title"></form>
    <p id="ui-sample-1">Taken</p>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, observeFormReset, generateId } = await import(url);
    const scope = createScope("reset-probe", document);
    const seen = [];
    const form = document.getElementById("reset-form");
    form.addEventListener("reset", (event) => event.preventDefault());
    observeFormReset(scope, form.elements.title, ({ cancelled }) => seen.push([form.elements.title.value, cancelled]));
    form.elements.title.value = "Edited";
    form.reset();
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(null);
      channel.port2.postMessage(null);
    });
    scope.destroy();
    return { seen, id: generateId(document, "sample") };
  }, INTERNALS);
  expect(result).toEqual({ seen: [["Edited", true]], id: "ui-sample-2" });
});

for (const path of ["options", "attribute"]) {
  test(`FOUNDATION-028 a failed element retries when corrected ${path} arrive`, async () => {
    await suite.mount(probe('delay="-1"'));
    const page = suite.page;
    await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(async () => (await suite.consumeBrowserErrors(/delay must not be negative/)).length).toBe(1);
    await page.evaluate((how) => {
      const element = document.querySelector("ui-test-probe");
      if (how === "options") element.options = { delay: 5, defaultValue: 4 };
      else element.setAttribute("delay", "5");
    }, path);
    await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
    await expect(page.getByLabel("Count")).toHaveText(path === "options" ? "4" : "0");
  });
}

test("FOUNDATION-029 hideOutside hides non-kept content, composes nested callers and restores conditionally", async () => {
  await suite.mount(`
    <section id="outside-a"><p>Outside A</p></section>
    <section id="host"><div id="keep">Keep</div><div id="sibling">Sibling</div></section>
    <aside id="outside-b" aria-hidden="false">Outside B</aside>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, hideOutside } = await import(url);
    const read = () =>
      Object.fromEntries(
        ["before-fixture", "after-fixture", "outside-a", "sibling", "outside-b", "keep", "host"].map((id) => [id, document.getElementById(id).getAttribute("aria-hidden")]),
      );
    const one = createScope("hide-a", document);
    const two = createScope("hide-b", document);
    const stopOne = hideOutside(one, [document.getElementById("keep")]);
    const during = read();
    const stopTwo = hideOutside(two, [document.getElementById("keep")]);
    const late = document.createElement("p");
    late.id = "late";
    document.getElementById("outside-a").after(late);
    await Promise.resolve();
    const lateHidden = late.getAttribute("aria-hidden");
    stopOne();
    const afterOne = read();
    document.getElementById("sibling").setAttribute("aria-hidden", "false");
    stopTwo();
    late.remove();
    one.destroy();
    two.destroy();
    return { during, lateHidden, afterOne, after: read() };
  }, INTERNALS);
  expect(result.during).toEqual({
    "before-fixture": "true",
    "after-fixture": "true",
    "outside-a": "true",
    sibling: "true",
    "outside-b": "true",
    keep: null,
    host: null,
  });
  expect(result.lateHidden).toBe("true");
  expect(result.afterOne).toEqual(result.during);
  expect(result.after).toEqual({
    "before-fixture": null,
    "after-fixture": null,
    "outside-a": null,
    sibling: "false",
    "outside-b": "false",
    keep: null,
    host: null,
  });
  await expectReleased(page);
});

test("FOUNDATION-030 placement strings resolve to side and logical alignment in LTR and RTL", async () => {
  await suite.mount(`<div id="placement"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { resolvePlacement } = await import(url);
    const cases = ["bottom", "bottom left", "bottom right", "top start", "left top", "right bottom", "start", "end top"];
    return Object.fromEntries(cases.map((p) => [p, [resolvePlacement(p, "ltr"), resolvePlacement(p, "rtl")].map((r) => `${r.side}/${r.align}`).join(" ")]));
  }, INTERNALS);
  expect(result).toEqual({
    bottom: "bottom/center bottom/center",
    "bottom left": "bottom/start bottom/end",
    "bottom right": "bottom/end bottom/start",
    "top start": "top/start top/start",
    "left top": "left/start left/start",
    "right bottom": "right/end right/end",
    start: "left/center right/center",
    "end top": "right/start left/start",
  });
});

test("FOUNDATION-031 stopping positioning restores geometry now; themed calc() gaps resolve to pixels", async () => {
  await suite.mount(`
    <div id="pos-root">
      <button type="button" id="anchor">Anchor</button>
      <div id="pop" popover="manual">Popup content</div>
    </div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { lifetime, attachPosition } = await import(url);
    const root = document.getElementById("pos-root");
    const pop = document.getElementById("pop");
    const life = lifetime(root, "position-probe");
    pop.style.setProperty("--ui-popup-gap", "calc(2px * 5)");
    pop.showPopover();
    const placed = [];
    const positioning = attachPosition(life, document.getElementById("anchor"), pop, { side: "bottom", align: "start", onPlaced: (p) => placed.push(p.side) }, () => undefined);
    const gap = Math.round(pop.getBoundingClientRect().top - document.getElementById("anchor").getBoundingClientRect().bottom);
    positioning.stop();
    const afterStop = { position: pop.style.position, placement: pop.getAttribute("data-ui-placement") };
    pop.style.removeProperty("--ui-popup-gap");
    // The case's own custom-property write leaves an empty style attribute behind.
    if (pop.getAttribute("style") === "") pop.removeAttribute("style");
    pop.hidePopover();
    life.destroy();
    return { gap, placed, afterStop, style: pop.getAttribute("style") };
  }, INTERNALS);
  expect(result).toEqual({ gap: 10, placed: ["bottom"], afterStop: { position: "", placement: null }, style: null });
  await expectReleased(page);
});

test("FOUNDATION-032 nested isolation: the newest caller wins and the previous isolation returns", async () => {
  await suite.mount(`
    <section id="page">Page</section>
    <div id="parent-modal">Parent</div>
    <div id="later-host"></div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, hideOutside } = await import(url);
    const hidden = (id) => document.getElementById(id).getAttribute("aria-hidden");
    const parent = createScope("parent", document);
    hideOutside(parent, [document.getElementById("parent-modal")]);
    const child = document.createElement("div");
    child.id = "child-modal";
    document.getElementById("later-host").append(child);
    await new Promise((resolve) => queueMicrotask(resolve));
    const before = { host: hidden("later-host"), parent: hidden("parent-modal") };
    const childScope = createScope("child", document);
    hideOutside(childScope, [child]);
    const during = { host: hidden("later-host"), child: hidden("child-modal"), parent: hidden("parent-modal"), page: hidden("page") };
    childScope.destroy();
    const after = { host: hidden("later-host"), parent: hidden("parent-modal"), page: hidden("page") };
    child.remove();
    parent.destroy();
    return { before, during, after, final: [hidden("page"), hidden("parent-modal"), hidden("later-host"), document.getElementById("before-fixture").getAttribute("aria-hidden")] };
  }, INTERNALS);
  expect(result).toEqual({
    before: { host: "true", parent: null },
    during: { host: null, child: null, parent: "true", page: "true" },
    after: { host: "true", parent: null, page: "true" },
    final: [null, null, null, null],
  });
  await expectReleased(page);
});

test("FOUNDATION-033 the scroll lock is reference counted and restores the root's own styles", async () => {
  await suite.mount(`<div id="lock"></div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, preventScroll } = await import(url);
    const root = document.documentElement;
    const a = createScope("lock-a", document);
    const b = createScope("lock-b", document);
    preventScroll(a, document);
    preventScroll(b, document);
    const during = [root.style.overflowX, root.style.overflowY];
    a.destroy();
    const afterOne = [root.style.overflowX, root.style.overflowY];
    b.destroy();
    return { during, afterOne, style: root.getAttribute("style") };
  }, INTERNALS);
  expect(result).toEqual({ during: ["hidden", "hidden"], afterOne: ["hidden", "hidden"], style: null });
  await expectReleased(page);
});

test("FOUNDATION-034 the modal registry reports the topmost open modal", async () => {
  await suite.mount(`<dialog id="one"></dialog><dialog id="two"></dialog>`);
  const result = await suite.page.evaluate(async (url) => {
    const { createScope, registerModal, isTopmostModal } = await import(url);
    const one = document.getElementById("one");
    const two = document.getElementById("two");
    const s1 = createScope("m1", document);
    const s2 = createScope("m2", document);
    registerModal(s1, one);
    const first = [isTopmostModal(one), isTopmostModal(two)];
    registerModal(s2, two);
    const second = [isTopmostModal(one), isTopmostModal(two)];
    s2.destroy();
    const third = [isTopmostModal(one), isTopmostModal(two)];
    s1.destroy();
    return { first, second, third, none: isTopmostModal(one) };
  }, INTERNALS);
  expect(result).toEqual({ first: [true, false], second: [false, true], third: [true, false], none: false });
  await expectReleased(suite.page);
});

test("FOUNDATION-035 presence waits for finite animations, ignores infinite ones and honours a timeout", async () => {
  await suite.mount(`<div id="anim"><span id="child">Animated</span></div>`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { createScope, waitForAnimations } = await import(url);
    const el = document.getElementById("anim");
    const scope = createScope("presence", document);
    window.__presence = { scope, log: [] };
    el.querySelector("#child").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, iterations: Number.POSITIVE_INFINITY });
    waitForAnimations(scope, el, () => window.__presence.log.push("infinite-only"));
    const finite = el.animate([{ opacity: 1 }, { opacity: 0.5 }], { duration: 300 });
    waitForAnimations(scope, el, () => window.__presence.log.push("finite"));
    waitForAnimations(scope, el, () => window.__presence.log.push("timeout"), { timeout: 100 });
    window.__presence.finite = finite;
  }, INTERNALS);
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__presence));
  await expect.poll(() => page.evaluate(() => window.__presence.log)).toEqual(["infinite-only"]);
  await suite.advance(100);
  await expect.poll(() => page.evaluate(() => window.__presence.log)).toEqual(["infinite-only", "timeout"]);
  await suite.advance(200);
  await expect.poll(() => page.evaluate(() => window.__presence.log)).toEqual(["infinite-only", "timeout", "finite"]);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.cancel();
    window.__presence.scope.destroy();
  });
});

test("FOUNDATION-036 a refused options update throws to the caller and keeps the previous snapshot in force", async () => {
  await suite.mount(probe());
  const page = suite.page;
  await page.evaluate(() => {
    document.querySelector("ui-test-probe").options = { defaultValue: 2, delay: 10 };
  });
  const thrown = await page.evaluate(() => {
    try {
      document.querySelector("ui-test-probe").options = { defaultValue: 2, delay: -5 };
      return null;
    } catch (error) {
      return error.message;
    }
  });
  expect(thrown).toBe("Probe delay must not be negative");
  expect(await page.evaluate(() => document.querySelector("ui-test-probe").options)).toEqual({ defaultValue: 2, delay: 10 });
  await expect(page.locator("ui-test-probe")).toHaveAttribute("data-ui-ready", "true");
});

test("FOUNDATION-037 a scroll-locked root does not clip anchors, and re-serialised styles still restore", async () => {
  await suite.mount(`
    <div id="pos-root">
      <button type="button" id="anchor">Anchor</button>
      <div id="pop" popover="manual">Popup content</div>
    </div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { lifetime, attachPosition, createScope, preventScroll } = await import(url);
    const root = document.getElementById("pos-root");
    const pop = document.getElementById("pop");
    const lock = createScope("lock", document);
    preventScroll(lock, document);
    const life = lifetime(root, "position-probe");
    let lost = 0;
    pop.showPopover();
    const positioning = attachPosition(life, document.getElementById("anchor"), pop, { side: "bottom" }, () => lost++);
    life.style(root, "margin-left", "10.123456789px");
    positioning.stop();
    pop.hidePopover();
    life.destroy();
    lock.destroy();
    return { lost, side: positioning.side, rootStyle: root.getAttribute("style"), htmlStyle: document.documentElement.getAttribute("style") };
  }, INTERNALS);
  expect(result).toEqual({ lost: 0, side: "bottom", rootStyle: null, htmlStyle: null });
  await expectReleased(page);
});

test("FOUNDATION-038 range extension replaces only the previous range and keeps other keys", async () => {
  await suite.mount(`<div id="range"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { extendSelection, selectionDetail } = await import(url);
    const order = ["a", "b", "c", "d", "e", "f"];
    const multi = { mode: "multiple", behavior: "toggle", disallowEmpty: false };
    const selectable = (k) => k !== "e";
    const view = (r) => [selectionDetail(r.selection, order), r.anchor, r.current];
    const first = extendSelection(multi, new Set(["a", "c"]), "c", "c", "d", order, selectable);
    const second = extendSelection(multi, first.selection, first.anchor, first.current, "f", order, selectable);
    const back = extendSelection(multi, second.selection, second.anchor, second.current, "b", order, selectable);
    const fromAll = extendSelection(multi, "all", null, null, "d", order, selectable);
    const single = extendSelection({ mode: "single", behavior: "replace", disallowEmpty: false }, new Set(["a"]), "a", "a", "c", order, selectable);
    return { first: view(first), second: view(second), back: view(back), fromAll: view(fromAll), single: view(single) };
  }, INTERNALS);
  expect(result).toEqual({
    first: [["a", "c", "d"], "c", "d"],
    second: [["a", "c", "d", "f"], "c", "f"],
    back: [["a", "b", "c"], "c", "b"],
    fromAll: [["d"], "d", "d"],
    single: [["c"], "c", "c"],
  });
});

test("FOUNDATION-039 the list delegate navigates stacks and grids, skips disabled items and follows RTL", async () => {
  await suite.mount(`
    <div id="grid">${Array.from({ length: 6 }, (_, i) => `<canvas width="100" height="20" data-key="k${i}"></canvas>${i % 3 === 2 ? "<br>" : ""}`).join("")}</div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { createListDelegate, itemRect } = await import(url);
    const container = document.getElementById("grid");
    // Three 100px items per 300px-wide row: canvases are inline, so set the container width with a native attribute-free wrapper.
    const keys = [...container.querySelectorAll("canvas")].map((c) => c.dataset.key);
    const entries = () => keys.map((key) => ({ key, textValue: `Item ${key}`, disabled: key === "k1" }));
    const rect = (key) => itemRect(container, container.querySelector(`[data-key="${key}"]`));
    const make = (layout, orientation, direction = "ltr", disabledBehavior = "all") =>
      createListDelegate({
        entries,
        rect,
        visible: () => ({ x: 0, y: 0, width: container.clientWidth, height: container.clientHeight }),
        content: () => ({ width: container.scrollWidth, height: container.scrollHeight }),
        scrollable: () => false,
        layout,
        orientation,
        direction: () => direction,
        disabledBehavior,
      });
    const stack = make("stack", "vertical");
    const horizontalRtl = make("stack", "horizontal", "rtl");
    const grid = make("grid", "vertical");
    const columns = new Set(keys.map((k) => rect(k).x)).size;
    return {
      stackBelow: stack.below("k0"),
      stackNoHorizontal: typeof stack.rightOf,
      selectionBehaviour: make("stack", "vertical", "ltr", "selection").below("k0"),
      rtlRight: horizontalRtl.rightOf("k3"),
      first: stack.first(),
      last: stack.last(),
      page: stack.pageBelow("k0"),
      gridBelow: grid.below("k0"),
      gridAbove: grid.above("k4"),
      columns,
      search: stack.search("item k4", "k0"),
    };
  }, INTERNALS);
  expect(result).toEqual({
    stackBelow: "k2",
    stackNoHorizontal: "undefined",
    selectionBehaviour: "k1",
    rtlRight: "k2",
    first: "k0",
    last: "k5",
    page: "k5",
    gridBelow: "k3",
    gridAbove: null,
    columns: 3,
    search: "k4",
  });
});

test("FOUNDATION-040 typeahead matches accent- and case-insensitively in the given locale", async () => {
  await suite.mount(`<div id="ta"></div>`);
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const { createScope, createTypeahead } = await import(url);
    const scope = createScope("typeahead", document);
    const ta = createTypeahead(scope, 1000, { locale: "fr-FR" });
    const labels = ["Zèbre", "Élan", "écureuil"];
    const first = ta.search("e", labels, -1, () => true);
    const second = ta.search("e", labels, first, () => true);
    scope.destroy();
    return [first, second];
  }, INTERNALS);
  expect(result).toEqual([1, 2]);
  await expectReleased(page);
});

test("FOUNDATION-041 the load-more sentinel reports visibility and releases its observer", async () => {
  await suite.mount(`<div id="list"><p>Item</p><span id="sentinel">Loading</span></div>`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { createScope, observeSentinel } = await import(url);
    const scope = createScope("sentinel", document);
    window.__sentinel = { scope, seen: [] };
    observeSentinel(scope, document.getElementById("sentinel"), { scrollOffset: 0, onChange: (visible) => window.__sentinel.seen.push(visible) });
  }, INTERNALS);
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__sentinel));
  await expect.poll(() => page.evaluate(() => window.__sentinel.seen)).toEqual([true]);
  expect((await readResources(page)).totals.observers).toBe(1);
  await page.evaluate(() => window.__sentinel.scope.destroy());
  await expectReleased(page);
});

test("FOUNDATION-042 long press fires once at the threshold and suppresses that press's activation", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page);
  await page.evaluate(() => {
    // Options with a function must be set inside the page: replace the handle's options with the long-press callback.
    window.__press.handle.update({
      onPhase: (d) => window.__press.log.push(`${d.phase}:${d.pointerType}`),
      onActivate: (d) => window.__press.log.push(`activate:${d.pointerType}`),
      longPress: { threshold: 500, onLongPress: () => window.__press.log.push("long") },
    });
    document.getElementById("press-form").addEventListener("submit", (e) => e.preventDefault());
  });
  const box = await page.getByRole("button", { name: "Press me" }).boundingBox();
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await suite.advance(499);
  expect(await page.evaluate(() => window.__press.log.includes("long"))).toBe(false);
  await suite.advance(1);
  await page.mouse.up();
  const log = await page.evaluate(() => window.__press.log);
  expect(log.filter((e) => e === "long")).toHaveLength(1);
  expect(log.some((e) => e.startsWith("activate"))).toBe(false);
  await page.getByRole("button", { name: "Press me" }).click();
  expect((await page.evaluate(() => window.__press.log)).filter((e) => e.startsWith("activate"))).toEqual(["activate:mouse"]);
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
});

test("FOUNDATION-043 replacing a structural part keeps the uncontrolled value", async () => {
  await suite.mount(probe());
  const page = suite.page;
  await page.getByRole("button", { name: "Increment" }).click();
  await page.getByRole("button", { name: "Increment" }).click();
  await page.evaluate(() => {
    const element = document.querySelector("ui-test-probe");
    const replacement = document.createElement("output");
    replacement.dataset.uiPart = "output";
    replacement.setAttribute("aria-label", "Count");
    element.querySelector('[data-ui-part="output"]').replaceWith(replacement);
  });
  await expect(page.getByLabel("Count")).toHaveText("2");
  expect((await readResources(page)).totals.attachments).toBe(1);
});

test("FOUNDATION-044 scanCollection reads legacy key attributes in priority order", async () => {
  await suite.mount(`<div id="list"><button data-ui-part="tab" data-ui-key="a">A</button><button data-ui-part="tab" data-ui-value="b">B</button><button data-ui-part="tab" data-ui-key="c" data-ui-value="ignored">C</button></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { scanCollection } = await import(url);
    const root = document.getElementById("list");
    const keys = scanCollection(root, '[data-ui-part="tab"]', undefined, { keyAttributes: ["data-ui-key", "data-ui-value"] }).map((item) => item.key);
    let error = "";
    try {
      scanCollection(root, '[data-ui-part="tab"]');
    } catch (caught) {
      error = caught.message;
    }
    return { keys, error };
  }, INTERNALS);
  expect(result).toEqual({ keys: ["a", "b", "c"], error: "div item requires a non-empty data-ui-key" });
});

test("FOUNDATION-045 a refresh made by the host during attachment is replayed once the handle exists", async () => {
  const page = suite.page;
  await page.evaluate(() => {
    const Probe = customElements.get("ui-test-probe");
    if (!customElements.get("ui-test-probe-view")) {
      customElements.define(
        "ui-test-probe-view",
        class extends Probe {
          attachController(options) {
            // A view-owning family would dispatch its first descriptor here; the host acknowledges at once.
            this.dispatchEvent(new CustomEvent("probe-attaching"));
            const handle = super.attachController(options);
            const refresh = handle.refresh;
            this.received = [];
            handle.refresh = (argument) => {
              this.received.push(argument ?? null);
              return refresh(argument);
            };
            return handle;
          }
        },
      );
    }
  });
  await suite.mount(
    `<ui-test-probe-view><button type="button" data-ui-part="increment">Increment</button><output data-ui-part="output" aria-label="Count"></output></ui-test-probe-view>`,
    async (fixture) => {
      await fixture.evaluate((root) => {
        const element = root.querySelector("ui-test-probe-view");
        element.addEventListener("probe-attaching", () => element.refresh({ viewRevision: 1 }));
      });
    },
  );
  await expect(page.locator("ui-test-probe-view")).toHaveAttribute("data-ui-ready", "true");
  expect(await page.evaluate(() => document.querySelector("ui-test-probe-view").received)).toEqual([{ viewRevision: 1 }]);
});

test("FOUNDATION-046 composed attachments merge their state tokens on one element and restore the host value", async () => {
  await suite.mount(`<div id="composed" data-ui-state="host"></div>`);
  const result = await suite.page.evaluate(async (url) => {
    const { createScope, lifetime, projectTokens } = await import(url);
    void createScope;
    const el = document.getElementById("composed");
    const a = lifetime(el, "composed-a");
    const b = lifetime(el, "composed-b");
    projectTokens(a, el, ["open", "disabled"]);
    projectTokens(b, el, ["invalid", "empty"]);
    const both = el.getAttribute("data-ui-state");
    projectTokens(a, el, ["disabled"]);
    const updated = el.getAttribute("data-ui-state");
    a.destroy();
    const afterA = el.getAttribute("data-ui-state");
    b.destroy();
    return { both, updated, afterA, final: el.getAttribute("data-ui-state") };
  }, INTERNALS);
  expect(result).toEqual({ both: "disabled invalid empty open", updated: "disabled invalid empty", afterA: "invalid empty", final: "host" });
});

test("FOUNDATION-048 owned attribute tokens leave host tokens alone, including ones added after attach", async () => {
  await suite.mount(`<input id="tok" aria-describedby="host-a">`);
  const result = await suite.page.evaluate(async (url) => {
    const { lifetime } = await import(url);
    const el = document.getElementById("tok");
    const read = () => el.getAttribute("aria-describedby");
    const out = {};
    const a = lifetime(el, "tokens-a");
    a.tokens(el, "aria-describedby", ["desc", null, "host-a"]);
    out.first = read();
    el.setAttribute("aria-describedby", `${read()} host-b`);
    a.tokens(el, "aria-describedby", ["desc", "error"]);
    out.second = read();
    const b = lifetime(el, "tokens-b");
    b.tokens(el, "aria-describedby", ["value"]);
    out.both = read();
    a.tokens(el, "aria-describedby", ["error"]);
    out.withdrawn = read();
    a.destroy();
    out.afterA = read();
    el.setAttribute("aria-describedby", `${read()} host-c`);
    b.destroy();
    out.afterB = read();
    return out;
  }, INTERNALS);
  expect(result).toEqual({
    // "host-a" was already there when first wanted, so it stays the host's.
    first: "host-a desc",
    second: "host-a desc host-b error",
    both: "host-a desc host-b error value",
    withdrawn: "host-a host-b error value",
    // Destroy removes only owned tokens, even though the host wrote the attribute after the last projection.
    afterA: "host-a host-b value",
    afterB: "host-a host-b host-c",
  });
});

test("FOUNDATION-048 an attribute left with no tokens is removed and field relations keep late host tokens", async () => {
  await suite.mount(`<span id="lab">Label</span><span id="des">Help</span><input id="ctl">`);
  const result = await suite.page.evaluate(async (url) => {
    const { lifetime, projectFieldRelations } = await import(url);
    const control = document.getElementById("ctl");
    const label = document.getElementById("lab");
    const description = document.getElementById("des");
    const out = {};
    const only = lifetime(control, "tokens-only");
    only.tokens(control, "aria-describedby", ["des"]);
    only.destroy();
    out.present = control.hasAttribute("aria-describedby");
    const life = lifetime(control, "tokens-field");
    projectFieldRelations(life, control, { label, description });
    control.setAttribute("aria-describedby", `${control.getAttribute("aria-describedby")} late`);
    projectFieldRelations(life, control, { label, description });
    out.projected = { labelledby: control.getAttribute("aria-labelledby"), describedby: control.getAttribute("aria-describedby") };
    life.destroy();
    out.after = { labelledby: control.getAttribute("aria-labelledby"), describedby: control.getAttribute("aria-describedby") };
    return out;
  }, INTERNALS);
  expect(result).toEqual({
    present: false,
    projected: { labelledby: "lab", describedby: "des late" },
    after: { labelledby: null, describedby: "late" },
  });
});

test("FOUNDATION-047 press accepts filters events from interactive children", async () => {
  await suite.mount(`
    <div id="press-root">
      <div id="target" role="row" tabindex="0">Row <button type="button" id="child">Child</button></div>
    </div>`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { lifetime, attachPress } = await import(url);
    const root = document.getElementById("press-root");
    const life = lifetime(root, "press-probe");
    window.__press = { log: [], life };
    attachPress(document.getElementById("target"), life, {
      accepts: (event) => !event.target.closest("#child"),
      onPhase: (d) => window.__press.log.push(`${d.phase}:${d.pointerType}`),
      onActivate: (d) => window.__press.log.push(`activate:${d.pointerType}`),
    });
  }, INTERNALS);
  suite.trackHostCleanup(async () => page.evaluate(() => delete window.__press));
  await page.locator("#child").click();
  expect(await page.evaluate(() => window.__press.log)).toEqual([]);
  await page.locator("#target").click({ position: { x: 4, y: 4 } });
  expect((await page.evaluate(() => window.__press.log)).filter((e) => e.startsWith("activate"))).toEqual(["activate:mouse"]);
  await page.evaluate(() => window.__press.life.destroy());
});

test("FOUNDATION-049 the default modality view follows every keystroke into a text field", async () => {
  await suite.mount(`<input id="field" aria-label="Field">`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { createScope, observeModality } = await import(url);
    window.__modalityScope = createScope("modality-default", document);
    window.__modalityRead = observeModality(window.__modalityScope, document);
  }, INTERNALS);
  try {
    await page.locator("#field").click();
    const pointed = await page.evaluate(() => window.__modalityRead());
    await page.keyboard.type("a");
    const typed = await page.evaluate(() => window.__modalityRead());
    expect(pointed).toBe("pointer");
    expect(typed).toBe("keyboard");
  } finally {
    await page.evaluate(() => {
      window.__modalityScope.destroy();
      delete window.__modalityScope;
      delete window.__modalityRead;
    });
  }
  await expectReleased(page);
});

test("FOUNDATION-050 the text-field view ignores typed keystrokes but keeps Tab and Escape, while the global value still follows them", async () => {
  await suite.mount(`<input id="one" aria-label="One"><input id="two" aria-label="Two">`);
  const page = suite.page;
  await page.evaluate(async (url) => {
    const { createScope, observeModality } = await import(url);
    window.__modalityScopes = [createScope("modality-global", document), createScope("modality-text", document)];
    window.__modalityGlobal = observeModality(window.__modalityScopes[0], document);
    window.__modalityView = observeModality(window.__modalityScopes[1], document, undefined, { textFieldKeys: true });
  }, INTERNALS);
  const read = () => page.evaluate(() => ({ global: window.__modalityGlobal(), view: window.__modalityView() }));
  try {
    await page.locator("#one").click();
    expect(await read()).toEqual({ global: "pointer", view: "pointer" });
    await page.keyboard.type("ab");
    expect(await read()).toEqual({ global: "keyboard", view: "pointer" });
    await page.keyboard.press("Tab");
    expect(await read()).toEqual({ global: "keyboard", view: "keyboard" });
    await page.locator("#one").click();
    expect(await read()).toEqual({ global: "pointer", view: "pointer" });
    await page.keyboard.press("Escape");
    expect(await read()).toEqual({ global: "keyboard", view: "keyboard" });
  } finally {
    await page.evaluate(() => {
      for (const scope of window.__modalityScopes) scope.destroy();
      delete window.__modalityScopes;
      delete window.__modalityGlobal;
      delete window.__modalityView;
    });
  }
  await expectReleased(page);
});

test("FOUNDATION-051 press: a keyboard activation after a long press is not suppressed, the click window closes 100 ms after release, and destroy cancels the timer", async () => {
  await suite.mount(pressMarkup);
  const page = suite.page;
  await pressFixture(page);
  await page.evaluate(() => {
    window.__press.handle.update({
      onPhase: (d) => window.__press.log.push(`${d.phase}:${d.pointerType}`),
      onActivate: (d) => window.__press.log.push(`activate:${d.pointerType}`),
      longPress: { threshold: 500, onLongPress: () => window.__press.log.push("long") },
    });
    document.getElementById("press-form").addEventListener("submit", (e) => e.preventDefault());
  });
  const button = page.getByRole("button", { name: "Press me" });
  const timers = async () => (await readResources(page)).totals.timers;
  const base = await timers();
  const activations = async () => (await page.evaluate(() => window.__press.log)).filter((e) => e.startsWith("activate"));

  // A long press, released: the click that the release produces is suppressed (source parity).
  await pointerPress(page, button, { release: false });
  await suite.advance(500);
  await page.mouse.up();
  expect(await activations()).toEqual([]);
  expect(await page.evaluate(() => window.__press.log.filter((e) => e === "long").length)).toBe(1);
  // The click window is one pending timer on the press scope.
  expect(await timers()).toBe(base + 1);

  // Within the window, a keyboard activation is not the long press's click: it activates.
  await button.focus();
  await page.keyboard.press("Enter");
  expect(await activations()).toEqual(["activate:keyboard"]);

  // A second long press; once 100 ms have passed since its release, a virtual activation is not suppressed.
  await pointerPress(page, button, { release: false });
  await suite.advance(500);
  await page.mouse.up();
  await suite.advance(100);
  expect(await timers()).toBe(base);
  await page.evaluate(() => document.getElementById("target").click());
  expect(await activations()).toEqual(["activate:keyboard", "activate:virtual"]);

  // A third long press, released, and the press is destroyed before the window closes: the timer is cancelled.
  await pointerPress(page, button, { release: false });
  await suite.advance(500);
  await page.mouse.up();
  expect(await timers()).toBe(base + 1);
  await page.evaluate(() => document.getElementById("press-root").dispatchEvent(new Event("remove-press")));
  expect(await timers()).toBe(base);
});

test("FOUNDATION-052 pointerDrag delivers a verified press, real moves and a release to the target", async () => {
  await suite.mount(`<button type="button" id="drag-target">Drag me</button>`);
  const page = suite.page;
  await page.evaluate(() => {
    window.__dragLog = [];
    // The release point is outside the button, so the record is kept on the document.
    const record = (event) => window.__dragLog.push({ type: event.type, x: event.clientX, target: event.target.id });
    for (const type of ["pointerdown", "pointermove", "pointerup"]) document.addEventListener(type, record, true);
    window.__dragStop = () => {
      for (const type of ["pointerdown", "pointermove", "pointerup"]) document.removeEventListener(type, record, true);
    };
  });
  const drag = await pointerDrag(page, page.locator("#drag-target"), { dx: 60, dy: 0, steps: 3 });
  const log = await page.evaluate(() => window.__dragLog.slice());
  const start = log.findIndex((entry) => entry.type === "pointerdown");
  const after = log.slice(start);
  // The first event after the verified press is the press itself, the last is the release, and the moves between them
  // end at the requested point. Moves before the press (the aim steps) are excluded by the slice.
  expect(after[0]).toEqual({ type: "pointerdown", x: after[0].x, target: "drag-target" });
  expect(after.at(-1).type).toBe("pointerup");
  const moves = after.filter((entry) => entry.type === "pointermove");
  expect(Math.abs(moves.at(-1).x - drag.endX)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.at(-1).x - drag.endX)).toBeLessThanOrEqual(1);
  await page.evaluate(() => {
    window.__dragStop();
    delete window.__dragStop;
    delete window.__dragLog;
  });
  await expectReleased(page);
});

