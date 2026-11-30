// Popover family conformance. Contract: docs/implementation/contracts/popover.md
// (revision 1). Plain JavaScript, one file-owned page, no authored CSS. Geometry
// uses native intrinsic sizes only (canvas spacers, text, dir attributes).
import { expect, test } from "@playwright/test";
import { pointerPress, pointerPressAt } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const ENTRY = "/build/elements/popover.js";
const BEHAVIOUR = "/build/behaviours/popover.js";
const INTERNALS = "/build/testing/internals.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-popover"],
  controlledClock: true,
  verifyReleased: expectReleased,
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    { selector: '[data-ui-part="arrow"]', properties: ["position", "top", "right", "bottom", "left"] },
  ],
});

const PLACEMENTS = [
  "bottom", "bottom left", "bottom right", "bottom start", "bottom end",
  "top", "top left", "top right", "top start", "top end",
  "left", "left top", "left bottom",
  "start", "start top", "start bottom",
  "right", "right top", "right bottom",
  "end", "end top", "end bottom",
];

// ---------------------------------------------------------------- fixtures

/** A popover: trigger, popup with an input, optional arrow. Attribute strings extend each part. */
function popover({ id = "details", label = "Details", root = "", trigger = "", popup = "", content = '<p>Details content</p><input type="text" aria-label="Name" id="name">', arrow = false } = {}) {
  const tip = arrow ? '<canvas data-ui-part="arrow" width="12" height="12"></canvas>' : "";
  return `<ui-popover ${root}><button type="button" data-ui-part="trigger" ${trigger}>${label}</button><div id="${id}" data-ui-part="popup" popover="auto" aria-label="${label}" ${popup}>${content}${tip}</div></ui-popover>`;
}

/** Native spacers that place whatever follows near the middle of the 1280x800 viewport. */
const MIDDLE = '<canvas width="1" height="300"></canvas><br><canvas width="560" height="1"></canvas>';
/** Place the anchor near the bottom edge of the viewport. */
const BOTTOM = '<canvas width="1" height="740"></canvas><br><canvas width="560" height="1"></canvas>';
/** Place the anchor near the right edge of the viewport. */
const RIGHT = '<canvas width="1160" height="1"></canvas>';

/** Record `ui-open-request` and `ui-open-change` on every popover in the fixture, before connection. */
function installLog(root) {
  for (const element of root.querySelectorAll("ui-popover")) {
    element.__log = [];
    // Events bubble, so a nested popover's events also reach its ancestors; count only the element's own.
    element.addEventListener("ui-open-request", (event) => {
      if (event.target !== element) return;
      element.__log.push({ name: "request", value: event.detail.value, reason: event.detail.reason, hasEvent: !!event.detail.originalEvent, eventType: event.detail.originalEvent?.type, cancelable: event.cancelable });
    });
    element.addEventListener("ui-open-change", (event) => {
      if (event.target !== element) return;
      element.__log.push({ name: "change", open: event.detail.open });
    });
  }
}

/** Mount markup with event logging, then run `init(root)` (a page function) on the detached fixture. */
async function mount(html, init, argument) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init, argument);
  });
  const page = suite.page;
  if (await page.locator("ui-popover").count()) await expect(page.locator("ui-popover").first()).toHaveAttribute("data-ui-ready", "true");
  return page;
}

/** Mount without waiting for readiness, for structures that are deliberately incomplete or invalid. */
async function mountRaw(html, init) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init);
  });
  return suite.page;
}

const log = (page, index = 0) => page.evaluate((i) => document.querySelectorAll("ui-popover")[i].__log, index);
const changes = async (page, index = 0) => (await log(page, index)).filter((entry) => entry.name === "change").map((entry) => entry.open);
const requests = async (page, index = 0) => (await log(page, index)).filter((entry) => entry.name === "request").map((entry) => [entry.value, entry.reason]);
const clearLog = (page, index = 0) => page.evaluate((i) => { document.querySelectorAll("ui-popover")[i].__log.length = 0; }, index);
const isOpen = (page, selector = "#details") => page.evaluate((s) => document.querySelector(s).matches(":popover-open"), selector);
const expectOpen = async (page, open, selector = "#details") => { await expect.poll(() => isOpen(page, selector)).toBe(open); };
const rect = (page, selector) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, selector);
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a?.id || a?.getAttribute?.("data-ui-part") || a?.localName; });
const trigger = (page) => page.locator('ui-popover [data-ui-part="trigger"]').first();
/**
 * A trusted pointer press at the centre of `locator`. The case uses real mouse input rather than
 * `locator.click()`, whose injected hit-target listener intermittently throws in WebKit
 * ("The provided value is non-finite") and is then reported as an uncaught browser error.
 */
async function press(locator) {
  // Shared helper: repeats the press only if no pointerdown reached the target (decision D-047).
  await pointerPress(suite.page, locator);
  // Let the platform's queued toggle task run, so two quick presses are not coalesced into one toggle event.
  await rendered(suite.page);
}
/** Keyboard activation of the trigger: used where a case does not need a pointer (WebKit can miss clicks under load). */
async function activate(page) {
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await rendered(page);
}
const frame = (n = 2) => suite.advance(16 * n);
const attribute = (page, selector, name) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [selector, name]);

test.afterEach(async () => {
  await suite.page.evaluate(() => window.scrollTo(0, 0));
});

// ---------------------------------------------------------------- POPOVER-001

test("POPOVER-001 trigger click opens once with one request and one change", async () => {
  const page = await mount(popover());
  await press(trigger(page));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  await expect(trigger(page)).toHaveAttribute("popovertarget", "details");
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-state", "open");
});

test("POPOVER-001 second trigger click closes without reopening", async () => {
  const page = await mount(popover());
  await press(trigger(page));
  await expectOpen(page, true);
  await press(trigger(page));
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"]]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

for (const key of ["Enter", "Space"]) {
  test(`POPOVER-001 ${key} on the trigger toggles once`, async () => {
    const page = await mount(popover());
    await trigger(page).focus();
    await page.keyboard.press(key);
    await expectOpen(page, true);
    await expect.poll(() => changes(page)).toEqual([true]);
    await page.keyboard.press(key);
    await expectOpen(page, false);
    await expect.poll(() => changes(page)).toEqual([true, false]);
    expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"]]);
  });
}

test("POPOVER-001 host-authored popovertarget is claimed without a second toggle", async () => {
  const page = await mount(popover({ trigger: 'popovertarget="details" popovertargetaction="toggle"' }));
  await activate(page);
  await expectOpen(page, true);
  await activate(page);
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"]]);
  await expect(trigger(page)).toHaveAttribute("popovertarget", "details");
});

test("POPOVER-001 trigger honours popovertargetaction show", async () => {
  const page = await mount(popover({ trigger: 'popovertargetaction="show"' }));
  await activate(page);
  await expectOpen(page, true);
  await activate(page);
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
});

test("POPOVER-001 trigger honours popovertargetaction hide", async () => {
  const page = await mount(popover({ trigger: 'popovertargetaction="hide"' }));
  await activate(page);
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await activate(page);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "trigger"]]);
});

test("POPOVER-001 an external native invoker opens once with reason native", async () => {
  const page = await mount(`${popover()}<button type="button" id="external" popovertarget="details">External</button>`);
  await press(page.locator("#external"));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([[true, "native"]]);
  await press(page.locator("#external"));
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("POPOVER-001 coalesced hide then show while open produces no notification", async () => {
  const page = await mount(popover());
  await activate(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await clearLog(page);
  await page.evaluate(() => { const el = document.querySelector("ui-popover"); el.hide(); el.show(); });
  await expectOpen(page, true);
  await frame();
  expect(await changes(page)).toEqual([]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
});

test("POPOVER-001 coalesced show then hide while closed produces no notification", async () => {
  const page = await mount(popover());
  await page.evaluate(() => { const el = document.querySelector("ui-popover"); el.show(); el.hide(); });
  await expectOpen(page, false);
  await frame();
  expect(await changes(page)).toEqual([]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("POPOVER-001 defaultOpen opens once and notifies once", async () => {
  const page = await mount(popover({ root: "default-open" }));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-001 declarative native popover works without the controller", async () => {
  await suite.mount(`<div><button type="button" id="native" popovertarget="plain">Open</button><div id="plain" popover="auto">Plain</div></div>`);
  const page = suite.page;
  await press(page.locator("#native"));
  await expectOpen(page, true, "#plain");
  await press(page.locator("#native"));
  await expectOpen(page, false, "#plain");
  expect(await page.evaluate(() => document.querySelector("#plain").getAttributeNames())).toEqual(["id", "popover"]);
});

// ---------------------------------------------------------------- POPOVER-002

test("POPOVER-002 Escape closes natively and restores focus to the trigger", async () => {
  const page = await mount(popover());
  await trigger(page).focus();
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.locator("#name").focus();
  await clearLog(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([false]);
  expect(await requests(page)).toEqual([]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  expect(await active(page)).toBe("trigger");
});

test("POPOVER-002 Escape closes with focus on the trigger", async () => {
  const page = await mount(popover());
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect(await active(page)).toBe("trigger");
});

test("POPOVER-002 outside press closes natively and keeps the focus destination", async () => {
  const page = await mount(`${popover()}<input id="elsewhere" aria-label="Elsewhere">`);
  await press(trigger(page));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await clearLog(page);
  await press(page.locator("#elsewhere"));
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([false]);
  expect(await requests(page)).toEqual([]);
  expect(await active(page)).toBe("elsewhere");
});

test("POPOVER-002 external hidePopover is observed", async () => {
  const page = await mount(popover());
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => document.querySelector("#details").hidePopover());
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await expect(page.locator("ui-popover")).not.toHaveAttribute("data-ui-state", /open/);
  await expect(page.locator("#details")).not.toHaveAttribute("data-ui-placement", /.+/);
});

test("POPOVER-002 stale controlled intent does not reopen a dismissed popup", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { open: true }; });
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { open: true }; });
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-002 the host reopens by moving intent false then true", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { open: true }; });
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { open: false }; });
  await frame();
  await expectOpen(page, false);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { open: true }; });
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true, false, true]);
});

test("POPOVER-002 coalesced external hide and show leave state unchanged", async () => {
  const page = await mount(popover());
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => changes(page)).toEqual([true]);
  const before = await readResources(page);
  await page.evaluate(() => { const popup = document.querySelector("#details"); popup.hidePopover(); popup.showPopover(); });
  await expectOpen(page, true);
  await frame();
  expect(await changes(page)).toEqual([true]);
  const after = await readResources(page);
  expect(after.totals.observers).toBe(before.totals.observers);
  expect(after.totals.listeners).toBe(before.totals.listeners);
});

test("POPOVER-002 a host beforetoggle veto leaves the popup closed", async () => {
  const page = await mount(popover());
  await page.evaluate(() => {
    document.querySelector("#details").addEventListener("beforetoggle", (event) => { if (event.newState === "open") event.preventDefault(); });
    document.querySelector("#details").showPopover();
  });
  await frame();
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
  await expect(page.locator("ui-popover")).not.toHaveAttribute("data-ui-state", /open/);
});

// ---------------------------------------------------------------- POPOVER-003

/** Wait for a real rendering opportunity, in which pending ResizeObserver callbacks have been delivered. */
const rendered = (page) => page.evaluate(() => new Promise((resolve) => {
  const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); });
  observer.observe(document.documentElement);
}));

/** Advance frames until the popup's and arrow's inline geometry stops changing (a resize can re-measure once). */
async function settled(page) {
  let previous;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await rendered(page);
    await frame();
    const now = await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="popup"], [data-ui-part="arrow"]')].map((el) => el.getAttribute("style")).join("|"));
    if (now === previous) return;
    previous = now;
  }
}

/** Open through the public command and return the anchor and popup rectangles. */
async function placed(page) {
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await settled(page);
  return { anchor: await rect(page, '[data-ui-part="trigger"]'), popup: await rect(page, "#details") };
}
const near = (actual, expected, tolerance = 1.5) => expect(Math.abs(actual - expected), `${actual} should be within ${tolerance} of ${expected}`).toBeLessThanOrEqual(tolerance);

/** The physical meaning of a placement, written independently of the implementation. */
function expectedPlacement(placement, direction) {
  const [first, second] = placement.split(" ");
  const rtl = direction === "rtl";
  const side = first === "start" ? (rtl ? "right" : "left") : first === "end" ? (rtl ? "left" : "right") : first;
  let edge = "center";
  if (side === "top" || side === "bottom") {
    if (second === "left") edge = "left";
    else if (second === "right") edge = "right";
    else if (second === "start") edge = rtl ? "right" : "left";
    else if (second === "end") edge = rtl ? "left" : "right";
  } else if (second === "top") edge = "top";
  else if (second === "bottom") edge = "bottom";
  return { side, edge };
}

function expectGeometry({ anchor, popup }, { side, edge }, gap = 6) {
  if (side === "bottom") near(popup.top, anchor.bottom + gap);
  if (side === "top") near(popup.bottom, anchor.top - gap);
  if (side === "right") near(popup.left, anchor.right + gap);
  if (side === "left") near(popup.right, anchor.left - gap);
  const centre = (r, horizontal) => (horizontal ? (r.left + r.right) / 2 : (r.top + r.bottom) / 2);
  const horizontal = side === "top" || side === "bottom";
  if (edge === "center") near(centre(popup, horizontal), centre(anchor, horizontal));
  if (edge === "left") near(popup.left, anchor.left);
  if (edge === "right") near(popup.right, anchor.right);
  if (edge === "top") near(popup.top, anchor.top);
  if (edge === "bottom") near(popup.bottom, anchor.bottom);
}

for (const direction of ["ltr", "rtl"]) {
  for (const placement of PLACEMENTS) {
    test(`POPOVER-003 placement ${placement} resolves in ${direction}`, async () => {
      const page = await mount(MIDDLE + popover({ root: `dir="${direction}" placement="${placement}"` }));
      const geometry = await placed(page);
      const expected = expectedPlacement(placement, direction);
      await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", expected.side);
      expectGeometry(geometry, expected);
    });
  }
}

test("POPOVER-003 default placement is bottom start", async () => {
  const page = await mount(MIDDLE + popover());
  const geometry = await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "bottom");
  expectGeometry(geometry, { side: "bottom", edge: "left" });
});

test("POPOVER-003 placement takes precedence over side and align", async () => {
  const page = await mount(MIDDLE + popover({ root: 'placement="top"' }), (root) => {
    root.querySelector("ui-popover").options = { side: "bottom", align: "end" };
  });
  const geometry = await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "top");
  expectGeometry(geometry, { side: "top", edge: "center" });
});

for (const offset of [0, 20, -4]) {
  test(`POPOVER-003 offset ${offset} sets the main-axis gap`, async () => {
    const page = await mount(MIDDLE + popover({ root: `offset="${offset}"` }));
    const geometry = await placed(page);
    expectGeometry(geometry, { side: "bottom", edge: "left" }, offset);
  });
}

for (const [align, cross, shift] of [["start", 30, 30], ["center", 30, 30], ["end", 30, 30]]) {
  test(`POPOVER-003 crossOffset moves a ${align}-aligned popup by the same amount`, async () => {
    const page = await mount(MIDDLE + popover(), (root, value) => {
      root.querySelector("ui-popover").options = { side: "bottom", align: value, crossOffset: 0 };
    }, align);
    const base = await placed(page);
    await page.evaluate((offset) => { document.querySelector("ui-popover").options = { side: "bottom", align: document.querySelector("ui-popover").options.align, crossOffset: offset }; }, cross);
    await frame();
    const moved = await rect(page, "#details");
    near(moved.left - base.popup.left, shift);
  });
}

for (const align of ["start", "end"]) {
  test(`POPOVER-003 logical ${align} alignment follows the anchor direction`, async () => {
    const page = await mount(MIDDLE + popover({ root: 'dir="rtl"' }), (root, value) => {
      root.querySelector("ui-popover").options = { side: "bottom", align: value };
    }, align);
    const geometry = await placed(page);
    expectGeometry(geometry, { side: "bottom", edge: align === "start" ? "right" : "left" });
  });
}

test("POPOVER-003 direction is sampled when the popup opens", async () => {
  const page = await mount(MIDDLE + popover({ root: 'placement="bottom left"' }));
  await page.evaluate(() => { document.querySelector("ui-popover").setAttribute("dir", "rtl"); });
  const geometry = await placed(page);
  expectGeometry(geometry, { side: "bottom", edge: "left" });
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
});

// ---------------------------------------------------------------- POPOVER-004

const WIDE = '<canvas width="300" height="40" aria-label="Wide content"></canvas>';

test("POPOVER-004 flips to the opposite side when it has more room", async () => {
  const page = await mount(BOTTOM + popover({ content: WIDE }));
  const geometry = await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "top");
  expect(geometry.popup.top).toBeGreaterThanOrEqual(0);
  expect(geometry.popup.bottom).toBeLessThanOrEqual(geometry.anchor.top);
});

test("POPOVER-004 does not flip when the opposite side has less room", async () => {
  const page = await mount(popover({ content: WIDE, root: 'placement="top"' }));
  await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "bottom");
});

test("POPOVER-004 shouldFlip false keeps the requested side", async () => {
  const page = await mount(BOTTOM + popover({ content: WIDE }), (root) => {
    root.querySelector("ui-popover").options = { shouldFlip: false };
  });
  const geometry = await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "bottom");
  expect(geometry.popup.bottom).toBeLessThanOrEqual(792.5);
});

for (const side of ["left", "right"]) {
  test(`POPOVER-004 ${side} side flips at the ${side === "left" ? "left" : "right"} viewport edge`, async () => {
    const markup = side === "left" ? popover({ content: WIDE, root: 'placement="left"' }) : RIGHT + popover({ content: WIDE, root: 'placement="right"' });
    const page = await mount(markup);
    const geometry = await placed(page);
    await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", side === "left" ? "right" : "left");
    expect(geometry.popup.left).toBeGreaterThanOrEqual(0);
    expect(geometry.popup.right).toBeLessThanOrEqual(1280);
  });
}

test("POPOVER-004 popup shifts to stay inside the cross-axis boundary", async () => {
  const page = await mount(RIGHT + popover({ content: WIDE }));
  const geometry = await placed(page);
  expect(geometry.popup.right).toBeLessThanOrEqual(1280 - 8 + 1);
  expect(geometry.popup.right).toBeGreaterThanOrEqual(1280 - 8 - 1);
});

for (const padding of [24, 8, 0]) {
  test(`POPOVER-004 containerPadding ${padding} is honoured at the edge`, async () => {
    const root = padding === 8 ? "" : `container-padding="${padding}"`;
    const page = await mount(RIGHT + popover({ content: WIDE, root }));
    const geometry = await placed(page);
    near(1280 - geometry.popup.right, padding, 1.5);
  });
}

/** Padding plus border of the popup on one axis (the unstyled popup is content-box). */
const boxExtra = (page, axis) => page.evaluate((a) => {
  const css = getComputedStyle(document.querySelector("#details"));
  const keys = a === "y" ? ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"] : ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"];
  return keys.reduce((sum, key) => sum + (Number.parseFloat(css[key]) || 0), 0);
}, axis);

test("POPOVER-004 tall content is constrained and scrollable", async () => {
  const page = await mount(popover({ content: '<canvas width="100" height="1500" aria-label="Tall"></canvas>' }));
  const geometry = await placed(page);
  const metrics = await page.evaluate(() => { const p = document.querySelector("#details"); return { maxHeight: p.style.maxHeight, overflowY: p.style.overflowY, scrollable: p.scrollHeight > p.clientHeight }; });
  // The service subtracts content-box padding and border so the outer box fits the 784px region (decision D-041).
  const extra = await boxExtra(page, "y");
  expect(metrics.maxHeight).toBe(`${Math.floor(784 - extra)}px`);
  expect(metrics.overflowY).toBe("auto");
  expect(metrics.scrollable).toBe(true);
  expect(geometry.popup.height).toBeLessThanOrEqual(784);
  expect(geometry.popup.top).toBeGreaterThanOrEqual(8 - 1);
});

test("POPOVER-004 wide content is constrained and scrollable", async () => {
  const page = await mount(popover({ content: '<canvas width="1500" height="20" aria-label="Wide"></canvas>' }));
  await placed(page);
  const metrics = await page.evaluate(() => { const p = document.querySelector("#details"); return { maxWidth: p.style.maxWidth, overflowX: p.style.overflowX, scrollable: p.scrollWidth > p.clientWidth }; });
  expect(metrics.maxWidth).toBe(`${Math.floor(1264 - (await boxExtra(page, "x")))}px`);
  expect(metrics.overflowX).toBe("auto");
  expect(metrics.scrollable).toBe(true);
});

test("POPOVER-004 maxHeight bounds the popup", async () => {
  const page = await mount(popover({ content: '<canvas width="100" height="500" aria-label="Tall"></canvas>', root: 'max-height="200"' }));
  const geometry = await placed(page);
  // maxHeight bounds the outer box: the written content max-height excludes padding and border.
  expect(await attribute(page, "#details", "style")).toContain(`max-height: ${Math.floor(200 - (await boxExtra(page, "y")))}px`);
  expect(Math.round(geometry.popup.height)).toBeLessThanOrEqual(200);
  expect(Math.round(geometry.popup.height)).toBeGreaterThanOrEqual(199);
});

test("POPOVER-004 a custom boundary constrains placement", async () => {
  const page = await mount(`<fieldset id="boundary"><canvas width="500" height="300" aria-label="Boundary"></canvas><br>${popover({ content: WIDE })}</fieldset>`, (root) => {
    root.querySelector("ui-popover").options = { boundaryElement: root.querySelector("#boundary") };
  });
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await frame();
  const boundary = await rect(page, "#boundary");
  const popup = await rect(page, "#details");
  expect(popup.left).toBeGreaterThanOrEqual(boundary.left + 8 - 1);
  expect(popup.right).toBeLessThanOrEqual(boundary.right - 8 + 1);
  expect(popup.top).toBeGreaterThanOrEqual(boundary.top + 8 - 1);
  expect(popup.bottom).toBeLessThanOrEqual(boundary.bottom - 8 + 1);
});

test("POPOVER-004 padding larger than the viewport degrades without errors", async () => {
  const page = await mount(popover({ root: 'container-padding="900"' }));
  await placed(page);
  const style = await page.evaluate(() => { const s = document.querySelector("#details").style; return [s.maxWidth, s.maxHeight]; });
  expect(style).toEqual(["0px", "0px"]);
});

test("POPOVER-004 arrow is centred on the anchor", async () => {
  const page = await mount(MIDDLE + popover({ arrow: true, content: WIDE }));
  const { anchor } = await placed(page);
  const arrow = await rect(page, '[data-ui-part="arrow"]');
  near((arrow.left + arrow.right) / 2, (anchor.left + anchor.right) / 2);
});

for (const boundary of [0, 12]) {
  test(`POPOVER-004 arrow respects arrowBoundaryOffset ${boundary}`, async () => {
    const page = await mount(MIDDLE + popover({ arrow: true, content: WIDE, root: `cross-offset="-420" arrow-boundary-offset="${boundary}"` }));
    await placed(page);
    const arrow = await rect(page, '[data-ui-part="arrow"]');
    const popup = await page.evaluate(() => { const p = document.querySelector("#details"); const r = p.getBoundingClientRect(); return { right: r.left + p.clientLeft + p.clientWidth }; });
    expect(popup.right - arrow.right).toBeGreaterThanOrEqual(boundary - 1);
    near(popup.right - arrow.right, boundary, 1.5);
  });
}

for (const side of ["left", "right"]) {
  test(`POPOVER-004 arrow on the ${side} side uses top`, async () => {
    const page = await mount(MIDDLE + popover({ arrow: true, content: WIDE, root: `placement="${side}"` }));
    await placed(page);
    const style = await page.evaluate(() => { const s = document.querySelector('[data-ui-part="arrow"]').style; return { top: s.top, left: s.left, right: s.right, bottom: s.bottom, position: s.position }; });
    expect(style.top).toMatch(/px$/);
    expect(style.position).toBe("absolute");
    if (side === "left") expect(style).toMatchObject({ left: "100%", right: "" });
    else expect(style).toMatchObject({ right: "100%", left: "" });
  });
}

test("POPOVER-004 chooses the side with more room when both are short", async () => {
  const page = await mount('<canvas width="1" height="395"></canvas><br>' + popover({ content: '<canvas width="100" height="700" aria-label="Tall"></canvas>' }));
  const geometry = await placed(page);
  expect(geometry.popup.top).toBeGreaterThanOrEqual(8 - 1);
  expect(geometry.popup.bottom).toBeLessThanOrEqual(800 - 8 + 1);
  const side = await attribute(page, "#details", "data-ui-placement");
  expect(["top", "bottom"]).toContain(side);
});

// ---------------------------------------------------------------- POPOVER-005

const TALL_PAGE = '<br><canvas width="1" height="1600" aria-label="Spacer"></canvas>';
const MODAL = (root) => { root.querySelector("ui-popover").options = { nonModal: false }; };

/** Close any open popover so an inline style written on the document element is restored before the case ends. */
const closeAll = (page) => page.evaluate(() => { for (const el of document.querySelectorAll("ui-popover")) el.hide(); });

test("POPOVER-005 anchor resize repositions the popup", async () => {
  const page = await mount(MIDDLE + popover({ root: 'placement="bottom end"' }));
  const before = await placed(page);
  near(before.popup.right, before.anchor.right);
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').textContent = "Details with a much longer label"; });
  await settled(page);
  const anchor = await rect(page, '[data-ui-part="trigger"]');
  expect(anchor.right).toBeGreaterThan(before.anchor.right + 20);
  near((await rect(page, "#details")).right, anchor.right);
});

test("POPOVER-005 document scroll repositions a modal popup", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE, MODAL);
  const before = await placed(page);
  await page.evaluate(() => window.scrollTo(0, 40));
  await settled(page);
  const anchor = await rect(page, '[data-ui-part="trigger"]');
  near(anchor.top, before.anchor.top - 40);
  near((await rect(page, "#details")).top, anchor.bottom + 6);
  await closeAll(page);
  await expectOpen(page, false);
});

test("POPOVER-005 nested scroll container repositions the child popup", async () => {
  const child = popover({ id: "child", label: "Child", content: "<p>Child content</p>", root: 'id="child-root"' });
  const parent = `<ui-popover id="parent-root"><button type="button" data-ui-part="trigger">Parent</button><div id="parent" data-ui-part="popup" popover="auto" aria-label="Parent"><canvas width="10" height="150"></canvas><br>${child}<br><canvas width="10" height="1600"></canvas></div></ui-popover>`;
  // The document is made tall so the document element's box covers the fixed popups; see the report on html overflow.
  const page = await mount(parent + TALL_PAGE, (root) => {
    root.querySelector("#child-root").options = { nonModal: false };
  });
  await page.evaluate(() => document.querySelector("#parent-root").show());
  await expectOpen(page, true, "#parent");
  await page.evaluate(() => document.querySelector("#child-root").show());
  await expectOpen(page, true, "#child");
  await settled(page);
  const before = await rect(page, "#child-root [data-ui-part='trigger']");
  await page.evaluate(() => { document.querySelector("#parent").scrollTop = 40; });
  await settled(page);
  const anchor = await rect(page, "#child-root [data-ui-part='trigger']");
  near(anchor.top, before.top - 40);
  near((await rect(page, "#child")).top, anchor.bottom + 6);
  await closeAll(page);
});

test("POPOVER-005 viewport resize repositions the popup", async () => {
  const page = await mount(MIDDLE + popover({ content: WIDE }));
  suite.trackHostCleanup(() => page.setViewportSize({ width: 1280, height: 800 }));
  await placed(page);
  await page.setViewportSize({ width: 600, height: 600 });
  await settled(page);
  const popup = await rect(page, "#details");
  expect(popup.right).toBeLessThanOrEqual(600 - 8 + 1);
  await expectOpen(page, true);
});

test("POPOVER-005 a closed popup receives no position updates", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE);
  const idle = (await readResources(page)).totals;
  await placed(page);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await expect.poll(async () => (await readResources(page)).totals).toEqual(idle);
  await page.evaluate(() => {
    window.__mutations = 0;
    window.__observer = new MutationObserver((records) => { window.__mutations += records.length; });
    window.__observer.observe(document.querySelector("#details"), { attributes: true });
    window.scrollTo(0, 30);
    window.dispatchEvent(new Event("resize"));
  });
  suite.trackHostCleanup(() => page.evaluate(() => { window.__observer?.disconnect(); delete window.__observer; delete window.__mutations; }));
  await frame(3);
  expect(await page.evaluate(() => window.__mutations)).toBe(0);
});

test("POPOVER-005 only the current open generation observes geometry", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  const first = (await readResources(page)).totals;
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await settled(page);
  const second = (await readResources(page)).totals;
  expect(second.observers).toBe(first.observers);
  expect(second.listeners).toBe(first.listeners);
  expect(second.frames).toBeLessThanOrEqual(1);
});

test("POPOVER-005 shouldUpdatePosition false defers to explicit refresh", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE, (root) => { root.querySelector("ui-popover").options = { nonModal: false, shouldUpdatePosition: false }; });
  await placed(page);
  const before = await rect(page, "#details");
  await page.evaluate(() => window.scrollTo(0, 50));
  await settled(page);
  near((await rect(page, "#details")).top, before.top);
  await page.evaluate(() => document.querySelector("ui-popover").refresh());
  await settled(page);
  near((await rect(page, "#details")).top, before.top - 50);
  await closeAll(page);
});

test("POPOVER-005 repositioning is batched into animation frames", async () => {
  const page = await mount(MIDDLE + popover(), (root) => {
    window.__measures = 0;
    root.querySelector("ui-popover").options = { getTargetRect: () => { window.__measures += 1; return null; } };
  });
  await placed(page);
  await settled(page);
  const before = await page.evaluate(() => window.__measures);
  // Synthetic scroll events (a platform observation): twenty of them in one task.
  await page.evaluate(() => { for (let i = 0; i < 20; i += 1) window.dispatchEvent(new Event("scroll")); });
  await settled(page);
  expect((await page.evaluate(() => window.__measures)) - before).toBe(1);
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__measures; }));
});

test("POPOVER-005 placement options change while open", async () => {
  const page = await mount(MIDDLE + popover());
  const before = await placed(page);
  const resources = (await readResources(page)).totals;
  await page.evaluate(() => { document.querySelector("ui-popover").options = { offset: 30 }; });
  const moved = await rect(page, "#details");
  near(moved.top, before.anchor.bottom + 30);
  const after = (await readResources(page)).totals;
  expect(after.observers).toBe(resources.observers);
  expect(after.listeners).toBe(resources.listeners);
});

// ---------------------------------------------------------------- POPOVER-006

const POINT = (root) => { root.querySelector("ui-popover").options = { getTargetRect: () => new DOMRect(400, 420, 0, 0) }; };

test("POPOVER-006 a point rectangle positions the popup", async () => {
  const page = await mount(popover(), POINT);
  await placed(page);
  const popup = await rect(page, "#details");
  near(popup.left, 400);
  near(popup.top, 420 + 6);
});

test("POPOVER-006 a text range rectangle positions the popup", async () => {
  const page = await mount(`<p id="text">Select some text here</p>${popover()}`, (root) => {
    const text = root.querySelector("#text").firstChild;
    root.querySelector("ui-popover").options = {
      getTargetRect: () => { const range = document.createRange(); range.setStart(text, 7); range.setEnd(text, 11); return range.getBoundingClientRect(); },
    };
  });
  await placed(page);
  const range = await page.evaluate(() => { const text = document.querySelector("#text").firstChild; const r = document.createRange(); r.setStart(text, 7); r.setEnd(text, 11); const b = r.getBoundingClientRect(); return { left: b.left, bottom: b.bottom }; });
  const popup = await rect(page, "#details");
  near(popup.left, range.left);
  near(popup.top, range.bottom + 6);
});

for (const missing of ["null", "undefined"]) {
  test(`POPOVER-006 a ${missing} rectangle falls back to the anchor`, async () => {
    const page = await mount(MIDDLE + popover(), (root, value) => {
      root.querySelector("ui-popover").options = { getTargetRect: () => (value === "null" ? null : undefined) };
    }, missing);
    const geometry = await placed(page);
    expectGeometry(geometry, { side: "bottom", edge: "left" });
  });
}

test("POPOVER-006 the provider is re-read on each measurement", async () => {
  const page = await mount(popover(), (root) => {
    window.__point = { x: 300, y: 300 };
    window.__targets = [];
    root.querySelector("ui-popover").options = { getTargetRect: (target) => { window.__targets.push(target.localName); return new DOMRect(window.__point.x, window.__point.y, 0, 0); } };
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__point; delete window.__targets; }));
  await placed(page);
  near((await rect(page, "#details")).left, 300);
  await page.evaluate(() => { window.__point = { x: 500, y: 350 }; document.querySelector("ui-popover").refresh(); });
  await settled(page);
  const popup = await rect(page, "#details");
  near(popup.left, 500);
  near(popup.top, 356);
  expect(await page.evaluate(() => [...new Set(window.__targets)])).toEqual(["button"]);
});

test("POPOVER-006 a zero-sized rectangle is a valid point", async () => {
  const page = await mount(popover(), POINT);
  await placed(page);
  await frame(4);
  await expectOpen(page, true);
  expect(await changes(page)).toEqual([true]);
});

test("POPOVER-006 custom rectangles move no host DOM", async () => {
  const page = await mount(popover(), POINT);
  const snapshot = () => page.evaluate(() => ({
    body: [...document.body.children].map((el) => el.id),
    popupParent: document.querySelector("#details").parentElement.localName,
    index: [...document.querySelector("ui-popover").children].map((el) => el.getAttribute("data-ui-part")),
  }));
  const before = await snapshot();
  await placed(page);
  expect(await snapshot()).toEqual(before);
});

// ---------------------------------------------------------------- POPOVER-007

const NESTED = (parentRoot = "", childRoot = "") =>
  `<ui-popover id="parent-root" ${parentRoot}><button type="button" data-ui-part="trigger" id="parent-trigger">Parent</button><div id="parent" data-ui-part="popup" popover="auto" aria-label="Parent"><p id="parent-text">Parent content</p><input id="parent-input" aria-label="Parent input"><ui-popover id="child-root" ${childRoot}><button type="button" data-ui-part="trigger" id="child-trigger">Child</button><div id="child" data-ui-part="popup" popover="auto" aria-label="Child"><p id="child-text">Child content</p><input id="child-input" aria-label="Child input"></div></ui-popover></div></ui-popover>`;

/** Open the parent and then the child with real trigger presses, waiting for each notification. */
async function openNested(page) {
  await press(page.locator("#parent-trigger"));
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 0)).toEqual([true]);
  await press(page.locator("#child-trigger"));
  await expectOpen(page, true, "#child");
  await expect.poll(() => changes(page, 1)).toEqual([true]);
}

/** Open the single popover and wait for its notification. */
async function open(page, index = 0) {
  await page.evaluate((i) => document.querySelectorAll("ui-popover")[i].show(), index);
  await expect.poll(() => changes(page, index)).toContain(true);
}

for (const how of ["pointer", "keyboard"]) {
  test(`POPOVER-007 opening by ${how} does not steal focus`, async () => {
    const page = await mount(popover());
    if (how === "pointer") await activate(page);
    else { await trigger(page).focus(); await page.keyboard.press("Enter"); }
    await expectOpen(page, true);
    expect(await page.evaluate(() => document.querySelector("#details").contains(document.activeElement))).toBe(false);
  });
}

for (const setting of ["none", "first", "popup"]) {
  test(`POPOVER-007 initialFocus ${setting} places focus after opening`, async () => {
    const page = await mount(popover({ root: `initial-focus="${setting}"` }));
    await open(page);
    await settled(page);
    const expected = { none: "before-fixture", first: "name", popup: "details" }[setting];
    expect(await active(page)).toBe(expected);
    const tabindex = await attribute(page, "#details", "tabindex");
    if (setting === "popup") {
      expect(tabindex).toBe("-1");
      await page.evaluate(() => document.querySelector("ui-popover").removeAttribute("initial-focus"));
      expect(await attribute(page, "#details", "tabindex")).toBeNull();
    } else expect(tabindex).toBeNull();
  });
}

test("POPOVER-007 native autofocus is not overridden", async () => {
  const page = await mount(popover({ root: 'initial-focus="first"', content: '<input id="first" aria-label="First"><input id="wanted" autofocus aria-label="Wanted">' }));
  await open(page);
  expect(await active(page)).toBe("wanted");
});

test("POPOVER-007 default restoration returns to the element focused at open", async () => {
  const page = await mount(`${popover()}<button type="button" id="other">Other</button>`);
  await page.locator("#other").focus();
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await active(page)).toBe("other");
});

test("POPOVER-007 default restoration falls back to the trigger", async () => {
  const page = await mount(popover());
  await page.evaluate(() => document.activeElement.blur());
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("POPOVER-007 restoreFocus false releases focus", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { restoreFocus: false }; });
  await trigger(page).focus();
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("body");
});

test("POPOVER-007 restoreFocus accepts an element", async () => {
  const page = await mount(`${popover()}<button type="button" id="chosen">Chosen</button>`, (root) => {
    root.querySelector("ui-popover").options = { restoreFocus: root.querySelector("#chosen") };
  });
  await trigger(page).focus();
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("chosen");
});

for (const [name, result] of [["an element", "element"], ["true", "true"], ["false", "false"], ["null", "null"]]) {
  test(`POPOVER-007 restoreFocus function returning ${name} receives modality and default target`, async () => {
    const page = await mount(`${popover()}<button type="button" id="chosen">Chosen</button>`, (root, value) => {
      window.__details = [];
      root.querySelector("ui-popover").options = {
        restoreFocus: ({ modality, defaultTarget }) => {
          window.__details.push({ modality, isTrigger: defaultTarget === root.querySelector('[data-ui-part="trigger"]') });
          return { element: root.querySelector("#chosen"), true: true, false: false, null: null }[value];
        },
      };
    }, result);
    suite.trackHostCleanup(() => page.evaluate(() => { delete window.__details; }));
    await trigger(page).focus();
    await open(page);
    await page.locator("#name").focus();
    await page.keyboard.press("Escape");
    await expectOpen(page, false);
    await expect.poll(() => page.evaluate(() => window.__details.length)).toBe(1);
    const expected = { element: "chosen", true: "trigger", false: "body", null: "body" }[result];
    await expect.poll(() => active(page)).toBe(expected);
    expect(await page.evaluate(() => window.__details)).toEqual([{ modality: "keyboard", isTrigger: true }]);
  });
}

test("POPOVER-007 restoreFocus function sees pointer modality after a pointer close", async () => {
  const page = await mount(popover(), (root) => {
    window.__modes = [];
    root.querySelector("ui-popover").options = { restoreFocus: ({ modality }) => { window.__modes.push(modality); return true; } };
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__modes; }));
  await press(trigger(page));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await press(trigger(page));
  await expectOpen(page, false);
  await expect.poll(() => page.evaluate(() => window.__modes)).toEqual(["pointer"]);
});

for (const kind of ["removed", "disabled", "inert"]) {
  test(`POPOVER-007 an ${kind} restore target is skipped`, async () => {
    const page = await mount(`${popover()}<button type="button" id="chosen">Chosen</button>`, (root) => {
      root.querySelector("ui-popover").options = { restoreFocus: root.querySelector("#chosen") };
    });
    await open(page);
    await page.locator("#name").focus();
    await page.evaluate((how) => {
      const el = document.querySelector("#chosen");
      if (how === "removed") el.remove();
      if (how === "disabled") el.disabled = true;
      if (how === "inert") el.inert = true;
    }, kind);
    await page.keyboard.press("Escape");
    await expectOpen(page, false);
    await frame();
    expect(await active(page)).not.toBe("chosen");
  });
}

test("POPOVER-007 outside press preserves the focus destination", async () => {
  const page = await mount(`${popover()}<input id="elsewhere" aria-label="Elsewhere">`);
  await trigger(page).focus();
  await open(page);
  await page.locator("#name").focus();
  await press(page.locator("#elsewhere"));
  await expectOpen(page, false);
  await frame();
  expect(await active(page)).toBe("elsewhere");
});

test("POPOVER-007 outside press on blank space restores focus", async () => {
  const page = await mount(popover());
  await trigger(page).focus();
  await open(page);
  await page.locator("#name").focus();
  await pointerPressAt(page, 1250, 760);
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("POPOVER-007 nonModal ignores outside presses", async () => {
  const page = await mount(popover({ root: "non-modal" }));
  await open(page);
  await pointerPressAt(page, 1250, 760);
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await expect(page.locator("#details")).toHaveAttribute("popover", "manual");
});

test("POPOVER-007 nonModal still closes on Escape", async () => {
  const page = await mount(popover({ root: "non-modal" }));
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect(await requests(page)).toEqual([[false, "escape"]]);
});

test("POPOVER-007 tabbing out closes the popup by default", async () => {
  const page = await mount(`${popover()}<input id="after-input" aria-label="After">`);
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Tab");
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "focus-out"]]);
  expect(await active(page)).toBe("after-input");
});

test("POPOVER-007 closeOnFocusOut false leaves the popup open", async () => {
  const page = await mount(`${popover()}<input id="after-input" aria-label="After">`, (root) => {
    root.querySelector("ui-popover").options = { closeOnFocusOut: false };
  });
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Tab");
  await frame();
  await expectOpen(page, true);
  expect(await active(page)).toBe("after-input");
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-007 focus-out ignores focus lost to the body", async () => {
  const page = await mount(popover());
  await open(page);
  await page.locator("#name").focus();
  await page.evaluate(() => document.activeElement.blur());
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-007 focus-out ignores focus moving into a nested popup", async () => {
  const page = await mount(NESTED());
  await openNested(page);
  await page.locator("#child-input").focus();
  await frame();
  await expectOpen(page, true, "#parent");
  await expectOpen(page, true, "#child");
  expect(await requests(page, 0)).toEqual([[true, "trigger"]]);
});

test("POPOVER-007 pressing the trigger while focus is inside the popup closes it once", async () => {
  const page = await mount(popover());
  await open(page);
  await page.locator("#name").focus();
  await clearLog(page);
  await press(trigger(page));
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([false]);
  expect(await requests(page)).toEqual([[false, "trigger"]]);
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-007 keyboard focus moving to the trigger closes the popup", async () => {
  const page = await mount(popover());
  await open(page);
  await page.locator("#name").focus();
  await clearLog(page);
  // A key press sets keyboard modality; moving focus to the trigger is then a focus-out, not a press.
  // (Shift+Tab is not used because WebKit's Tab order skips buttons.)
  await page.keyboard.press("Shift");
  await trigger(page).focus();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "focus-out"]]);
});

test("POPOVER-007 Escape closes nested native popovers innermost first", async () => {
  const page = await mount(NESTED());
  await openNested(page);
  await page.locator("#child-input").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  await expect.poll(() => active(page)).toBe("child-trigger");
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#parent");
  await expect.poll(() => changes(page, 0)).toEqual([true, false]);
});

test("POPOVER-007 outside presses resolve to the innermost popup", async () => {
  const page = await mount(NESTED());
  await openNested(page);
  await press(page.locator("#child-input"));
  await frame();
  await expectOpen(page, true, "#child");
  await expectOpen(page, true, "#parent");
  await press(page.locator("#parent-text"));
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
});

test("POPOVER-007 managed nested popovers close innermost first", async () => {
  const page = await mount(NESTED("non-modal", "non-modal"));
  await openNested(page);
  await page.locator("#child-input").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  expect(await requests(page, 0)).toEqual([[true, "trigger"]]);
  expect(await requests(page, 1)).toEqual([[true, "trigger"], [false, "escape"]]);
  await page.locator("#parent-input").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#parent");
});

test("POPOVER-007 closing a parent closes its child once", async () => {
  const page = await mount(NESTED());
  await openNested(page);
  await page.evaluate(() => document.querySelector("#parent-root").hide());
  await expectOpen(page, false, "#parent");
  await expectOpen(page, false, "#child");
  await expect.poll(() => changes(page, 0)).toEqual([true, false]);
  await expect.poll(() => changes(page, 1)).toEqual([true, false]);
});

for (const mode of ["native", "managed"]) {
  test(`POPOVER-007 a handled Escape keeps a ${mode} popup open`, async () => {
    const page = await mount(popover({ root: mode === "managed" ? "non-modal" : "" }));
    await open(page);
    await page.evaluate(() => document.querySelector("#name").addEventListener("keydown", (event) => { if (event.key === "Escape") event.preventDefault(); }));
    await page.locator("#name").focus();
    await page.keyboard.press("Escape");
    await frame();
    await expectOpen(page, true);
    expect(await requests(page)).toEqual([]);
  });
}

for (const mode of ["native", "managed"]) {
  test(`POPOVER-007 keyboardDismissDisabled keeps Escape from closing a ${mode} popup`, async () => {
    const page = await mount(`${popover({ root: "keyboard-dismiss-disabled" })}<input id="elsewhere" aria-label="Elsewhere">`, (root, value) => {
      root.querySelector("ui-popover").options = { closeOnFocusOut: false, keyboardDismissDisabled: true, ...(value === "managed" ? { shouldCloseOnInteractOutside: () => true } : {}) };
    }, mode);
    await open(page);
    await page.locator("#name").focus();
    await page.keyboard.press("Escape");
    await frame();
    await expectOpen(page, true);
    await trigger(page).focus();
    await page.keyboard.press("Escape");
    await frame();
    await expectOpen(page, true);
    await activate(page);
    await expectOpen(page, false);
    await open(page);
    await press(page.locator("#elsewhere"));
    await expectOpen(page, false);
  });
}

test("POPOVER-007 IME composition Escape does not dismiss", async () => {
  const page = await mount(popover({ root: "non-modal" }));
  await open(page);
  await page.locator("#name").focus();
  // A synthetic KeyboardEvent: a platform observation, not trusted IME input.
  await page.evaluate(() => document.querySelector("#name").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true })));
  await frame();
  await expectOpen(page, true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
});

/** A managed popover with two outside buttons and a predicate that records what it is asked about. */
const FILTERED = `${popover()}<button type="button" id="blocked">Blocked</button><button type="button" id="allowed">Allowed</button>`;
const filterInit = (root) => {
  window.__asked = [];
  root.querySelector("ui-popover").options = { closeOnFocusOut: false, shouldCloseOnInteractOutside: (element) => { window.__asked.push(element.id); return element.id !== "blocked"; } };
};
const cleanAsked = (page) => suite.trackHostCleanup(() => page.evaluate(() => { delete window.__asked; }));

test("POPOVER-007 shouldCloseOnInteractOutside ignores a refused press", async () => {
  const page = await mount(FILTERED, filterInit);
  cleanAsked(page);
  await open(page);
  await press(page.locator("#blocked"));
  await frame();
  await expectOpen(page, true);
  expect(await page.evaluate(() => window.__asked)).toEqual(["blocked"]);
});

test("POPOVER-007 shouldCloseOnInteractOutside closes on an accepted press", async () => {
  const page = await mount(FILTERED, filterInit);
  cleanAsked(page);
  await open(page);
  await press(page.locator("#name"));
  await press(page.locator("#allowed"));
  await expectOpen(page, false);
  expect(await page.evaluate(() => window.__asked)).toEqual(["allowed"]);
  expect(await requests(page)).toContainEqual([false, "outside-press"]);
});

test("POPOVER-007 a press that starts outside and ends inside does not dismiss", async () => {
  const page = await mount(FILTERED, filterInit);
  cleanAsked(page);
  await open(page);
  const outside = await page.locator("#allowed").boundingBox();
  const inside = await page.locator("#details").boundingBox();
  await page.mouse.move(outside.x + 2, outside.y + 2);
  await page.mouse.down();
  await page.mouse.move(inside.x + 4, inside.y + 4);
  await page.mouse.up();
  await frame();
  await expectOpen(page, true);
  expect(await page.evaluate(() => window.__asked)).toEqual([]);
});

test("POPOVER-007 ordinary content keeps native tab order", async () => {
  const page = await mount(popover({ content: '<input id="one" aria-label="One"><input id="two" aria-label="Two"><input id="three" aria-label="Three">' }), (root) => {
    root.querySelector("ui-popover").options = { closeOnFocusOut: false };
  });
  await open(page);
  await page.locator("#one").focus();
  await page.keyboard.press("Tab");
  expect(await active(page)).toBe("two");
  await page.keyboard.press("Tab");
  expect(await active(page)).toBe("three");
  await page.keyboard.press("Shift+Tab");
  expect(await active(page)).toBe("two");
});

for (const mode of ["default", "non-modal"]) {
  test(`POPOVER-007 no host DOM outside the popup is modified in ${mode} mode`, async () => {
    const page = await mount(`<main-content id="host"><p>Host paragraph</p></main-content>${popover({ root: mode === "default" ? "" : "non-modal" })}${TALL_PAGE}`);
    await open(page);
    const modified = await page.evaluate(() => ({
      hidden: [...document.querySelectorAll("[aria-hidden]")].filter((el) => !el.closest('[data-ui-part="popup"]')).length,
      inert: document.querySelectorAll("[inert]").length,
      htmlStyle: document.documentElement.getAttribute("style"),
      body: [...document.body.children].map((el) => el.id),
    }));
    expect(modified).toEqual({ hidden: 0, inert: 0, htmlStyle: null, body: ["before-fixture", "fixture", "after-fixture"] });
  });
}

// ---------------------------------------------------------------- direct attachment helpers

const DIRECT = (extra = {}) => `<div id="root" ${extra.root ?? ""}><button type="button" data-ui-part="trigger" ${extra.trigger ?? ""}>Details</button><div id="details" data-ui-part="popup" ${extra.popup ?? 'popover="auto"'} aria-label="Details"><p>Details content</p><input id="name" aria-label="Name"></div></div>`;

/**
 * Attach the controller directly to `#root`. `factory(events, argument)` runs in the page and returns the
 * options; callbacks should push into `events`. The handle is stored on the root as `__handle`.
 */
function attachDirect(page, factory, argument, selector = "#root") {
  return page.evaluate(async ([url, source, arg, sel]) => {
    const { attachPopover } = await import(url);
    const root = document.querySelector(sel);
    root.__events ??= [];
    const options = new Function("events", "arg", `return (${source})(events, arg)`)(root.__events, arg);
    root.__handle = attachPopover(root, options);
  }, [BEHAVIOUR, factory.toString(), argument, selector]);
}
const direct = (events) => ({
  onOpenChange: (open) => events.push({ name: "change", open }),
  onOpenRequest: (request) => { events.push({ name: "request", value: request.value, reason: request.reason }); },
});
const directEvents = (page, selector = "#root") => page.evaluate((s) => document.querySelector(s).__events, selector);
const handle = (page, method, ...args) => page.evaluate(([m, a]) => document.querySelector("#root").__handle[m](...a), [method, args]);

// ---------------------------------------------------------------- POPOVER-008

test("POPOVER-008 removing the trigger part of an element destroys the attachment and closes silently", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => document.querySelector('[data-ui-part="trigger"]').remove());
  await expectOpen(page, false);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await frame();
  expect(await changes(page)).toEqual([true]);
});

test("POPOVER-008 removing the anchor of a directly attached popover closes it once", async () => {
  const page = await mount(MIDDLE + DIRECT());
  await attachDirect(page, direct);
  await handle(page, "show");
  await expectOpen(page, true);
  await settled(page);
  await expect.poll(() => directEvents(page)).toEqual([{ name: "change", open: true }]);
  await page.evaluate(() => document.querySelector('[data-ui-part="trigger"]').remove());
  await settled(page);
  await expectOpen(page, false);
  await expect.poll(() => directEvents(page)).toEqual([{ name: "change", open: true }, { name: "change", open: false }]);
  await handle(page, "destroy");
});

test("POPOVER-008 an unrendered anchor closes the popup", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = true; });
  await settled(page);
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-008 an anchor clipped by an overflow ancestor closes the popup", async () => {
  const child = popover({ id: "child", label: "Child", content: "<p>Child content</p>", root: 'id="child-root"' });
  const parent = `<ui-popover id="parent-root"><button type="button" data-ui-part="trigger">Parent</button><div id="parent" data-ui-part="popup" popover="auto" aria-label="Parent"><canvas width="10" height="150"></canvas><br>${child}<br><canvas width="10" height="1600"></canvas></div></ui-popover>`;
  const page = await mount(parent + TALL_PAGE, (root) => { root.querySelector("#child-root").options = { nonModal: false }; });
  await page.evaluate(() => document.querySelector("#parent-root").show());
  await expectOpen(page, true, "#parent");
  await page.evaluate(() => document.querySelector("#child-root").show());
  await expectOpen(page, true, "#child");
  await expect.poll(() => changes(page, 1)).toEqual([true]);
  await page.evaluate(() => { document.querySelector("#parent").scrollTop = 600; });
  await settled(page);
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 1)).toEqual([true, false]);
});

test("POPOVER-008 an anchor scrolled out of the viewport closes the popup", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE, MODAL);
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => window.scrollTo(0, 1200));
  await settled(page);
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("POPOVER-008 removing a custom anchor closes the popup", async () => {
  const page = await mount(`<button type="button" id="custom-anchor">Anchor</button>${popover()}`, (root) => {
    root.querySelector("ui-popover").options = { anchor: root.querySelector("#custom-anchor") };
  });
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => document.querySelector("#custom-anchor").remove());
  await settled(page);
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("POPOVER-008 the popup reopens cleanly after anchor loss", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  const first = (await readResources(page)).totals;
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = true; });
  await settled(page);
  await expectOpen(page, false);
  const idle = (await readResources(page)).totals;
  expect(idle.observers).toBeLessThan(first.observers);
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = false; });
  await placed(page);
  const second = (await readResources(page)).totals;
  expect(second).toEqual(first);
});

test("POPOVER-008 an unusable anchor at open never notifies open", async () => {
  const page = await mount(popover());
  const idle = (await readResources(page)).totals;
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = true; document.querySelector("ui-popover").show(); });
  await frame(3);
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
  await expect(page.locator("ui-popover")).not.toHaveAttribute("data-ui-state", /open/);
  expect((await readResources(page)).totals).toEqual(idle);
});

// ---------------------------------------------------------------- POPOVER-009

test("POPOVER-009 close restores a pre-existing host inline style", async () => {
  const page = await mount(MIDDLE + popover(), (root) => { root.querySelector("#details").style.maxHeight = "123px"; });
  await placed(page);
  expect(await page.evaluate(() => document.querySelector("#details").style.maxHeight)).toBe(`${Math.floor(784 - (await boxExtra(page, "y")))}px`);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  expect(await attribute(page, "#details", "style")).toBe("max-height: 123px;");
});

test("POPOVER-009 a newer host style write survives close", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  await page.evaluate(() => { const style = document.querySelector("#details").style; style.top = "5px"; style.maxHeight = "50px"; });
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  expect(await page.evaluate(() => { const style = document.querySelector("#details").style; return [style.top, style.maxHeight, style.position, style.left]; })).toEqual(["5px", "50px", "", ""]);
});

test("POPOVER-009 destroy while open closes silently and restores", async () => {
  const page = await mount(MIDDLE + DIRECT());
  const before = await page.evaluate(() => ({ popup: document.querySelector("#details").getAttributeNames(), trigger: document.querySelector('[data-ui-part="trigger"]').getAttributeNames(), root: document.querySelector("#root").getAttributeNames() }));
  await attachDirect(page, direct);
  await handle(page, "show");
  await expectOpen(page, true);
  await expect.poll(() => directEvents(page)).toEqual([{ name: "change", open: true }]);
  await handle(page, "destroy");
  await expectOpen(page, false);
  await frame();
  expect(await directEvents(page)).toEqual([{ name: "change", open: true }]);
  const after = await page.evaluate(() => ({ popup: document.querySelector("#details").getAttributeNames(), trigger: document.querySelector('[data-ui-part="trigger"]').getAttributeNames(), root: document.querySelector("#root").getAttributeNames() }));
  expect(after).toEqual(before);
});

test("POPOVER-009 close removes placement projections", async () => {
  const page = await mount(MIDDLE + popover({ arrow: true }));
  await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "bottom");
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await expect.poll(() => attribute(page, "#details", "data-ui-transition")).toBeNull();
  expect(await page.evaluate(() => ({
    popup: document.querySelector("#details").getAttribute("style"),
    arrow: document.querySelector('[data-ui-part="arrow"]').getAttribute("style"),
    arrowPlacement: document.querySelector('[data-ui-part="arrow"]').getAttribute("data-ui-placement"),
    placement: document.querySelector("#details").getAttribute("data-ui-placement"),
    trigger: document.querySelector("#details").getAttribute("data-ui-trigger"),
  }))).toEqual({ popup: null, arrow: null, arrowPlacement: null, placement: null, trigger: "popover" });
});

test("POPOVER-009 destroy restores trigger attributes conditionally", async () => {
  const page = await mount(DIRECT({ trigger: 'disabled aria-controls="original"' }));
  await attachDirect(page, direct);
  const trigger = '[data-ui-part="trigger"]';
  expect(await attribute(page, trigger, "disabled")).toBeNull();
  expect(await attribute(page, trigger, "aria-controls")).toBe("details");
  await page.evaluate((s) => document.querySelector(s).setAttribute("aria-controls", "host-later"), trigger);
  await handle(page, "destroy");
  expect(await attribute(page, trigger, "aria-controls")).toBe("host-later");
  expect(await attribute(page, trigger, "disabled")).toBe("");
  expect(await attribute(page, trigger, "aria-expanded")).toBeNull();
  expect(await attribute(page, trigger, "popovertarget")).toBeNull();
});

for (const [name, popup, expected] of [["a host-authored manual value", 'popover="manual"', "manual"], ["no value", "", null]]) {
  test(`POPOVER-009 the popover attribute returns to ${name}`, async () => {
    const page = await mount(DIRECT({ popup }));
    await attachDirect(page, direct);
    expect(await attribute(page, "#details", "popover")).toBe("auto");
    await handle(page, "destroy");
    expect(await attribute(page, "#details", "popover")).toBe(expected);
  });
}

test("POPOVER-009 a host change to the popover attribute after attach is preserved", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, direct);
  await page.evaluate(() => document.querySelector("#details").setAttribute("popover", "manual"));
  await handle(page, "destroy");
  expect(await attribute(page, "#details", "popover")).toBe("manual");
});

test("POPOVER-009 destroy removes root projections", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, direct);
  expect(await attribute(page, "#root", "data-ui-root")).toBe("popover");
  await handle(page, "show");
  await expect.poll(() => attribute(page, "#root", "data-ui-state")).toBe("open");
  await handle(page, "destroy");
  expect(await page.evaluate(() => document.querySelector("#root").getAttributeNames())).toEqual(["id"]);
});

// ---------------------------------------------------------------- POPOVER-010

test("POPOVER-010 opens and closes in the unstyled harness", async () => {
  const page = await mount(popover());
  expect(await page.evaluate(() => [document.styleSheets.length, document.querySelectorAll("style, link[rel~=stylesheet]").length])).toEqual([0, 0]);
  await activate(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await activate(page);
  await expectOpen(page, false);
});

test("POPOVER-010 geometry is measured from real layout", async () => {
  const page = await mount(MIDDLE + popover());
  const geometry = await placed(page);
  const computed = await page.evaluate(() => { const style = getComputedStyle(document.querySelector("#details")); return { position: style.position, left: style.left, top: style.top }; });
  expect(computed.position).toBe("fixed");
  near(Number.parseFloat(computed.left), geometry.popup.left);
  near(Number.parseFloat(computed.top), geometry.popup.top);
  expect(geometry.anchor.width).toBeGreaterThan(0);
  expect(geometry.popup.width).toBeGreaterThan(geometry.anchor.width);
});

test("POPOVER-010 inline style writes stay inside the ownership table", async () => {
  const page = await mount(MIDDLE + popover({ arrow: true }));
  await placed(page);
  const written = await page.evaluate(() => {
    const names = (el) => [...el.style].sort();
    return { popup: names(document.querySelector("#details")), arrow: names(document.querySelector('[data-ui-part="arrow"]')), html: document.documentElement.getAttribute("style") };
  });
  const popupAllowed = [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"];
  for (const name of written.popup) expect(popupAllowed, name).toContain(name);
  for (const name of written.arrow) expect(["position", "top", "right", "bottom", "left"], name).toContain(name);
  expect(written.html).toBeNull();
});

// ---------------------------------------------------------------- POPOVER-011

test("POPOVER-011 properties assigned before upgrade are recovered", async () => {
  const page = suite.page;
  await suite.mount(popover().replace(/ui-popover/g, "ui-popover-pre"), async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-popover-pre").options = { offset: 30, open: true }; });
  });
  await page.evaluate(() => customElements.define("ui-popover-pre", class extends customElements.get("ui-popover") {}));
  await expect(page.locator("ui-popover-pre")).toHaveAttribute("data-ui-ready", "true");
  await expectOpen(page, true);
  await settled(page);
  const gap = (await rect(page, "#details")).top - (await rect(page, '[data-ui-part="trigger"]')).bottom;
  near(gap, 30);
});

test("POPOVER-011 a late popup attaches when the structure is complete", async () => {
  const page = await mountRaw('<ui-popover><button type="button" data-ui-part="trigger">Details</button></ui-popover>');
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => {
    const popup = document.createElement("div");
    popup.id = "details";
    popup.setAttribute("data-ui-part", "popup");
    popup.setAttribute("popover", "auto");
    popup.textContent = "Late";
    document.querySelector("ui-popover").append(popup);
  });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
  await activate(page);
  await expectOpen(page, true);
});

test("POPOVER-011 a late trigger attaches when the structure is complete", async () => {
  const page = await mountRaw('<ui-popover><div id="details" data-ui-part="popup" popover="auto">Content</div></ui-popover>');
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-ui-part", "trigger");
    button.textContent = "Late trigger";
    document.querySelector("ui-popover").prepend(button);
  });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
  await activate(page);
  await expectOpen(page, true);
});

test("POPOVER-011 options replacement reverts omitted fields", async () => {
  const page = await mount(MIDDLE + popover(), (root) => { root.querySelector("ui-popover").options = { offset: 30 }; });
  const first = await placed(page);
  near(first.popup.top - first.anchor.bottom, 30);
  await page.evaluate(() => { document.querySelector("ui-popover").options = {}; });
  await settled(page);
  near((await rect(page, "#details")).top - first.anchor.bottom, 6);
});

test("POPOVER-011 options reconcile synchronously", async () => {
  const page = await mount(popover());
  const result = await page.evaluate(() => {
    const element = document.querySelector("ui-popover");
    element.options = { disabled: true };
    const during = element.querySelector('[data-ui-part="trigger"]').hasAttribute("disabled");
    element.options = {};
    return [during, element.querySelector('[data-ui-part="trigger"]').hasAttribute("disabled")];
  });
  expect(result).toEqual([true, false]);
});

test("POPOVER-011 explicit options win over attributes and a later attribute change updates its field (number)", async () => {
  const page = await mount(MIDDLE + popover({ root: 'offset="30"' }), (root) => { root.querySelector("ui-popover").options = { offset: 10 }; });
  const first = await placed(page);
  near(first.popup.top - first.anchor.bottom, 10);
  await page.evaluate(() => document.querySelector("ui-popover").setAttribute("offset", "20"));
  await settled(page);
  near((await rect(page, "#details")).top - first.anchor.bottom, 20);
});

test("POPOVER-011 explicit options win over attributes and a later attribute change updates its field (boolean)", async () => {
  const page = await mount(popover({ root: "disabled" }), (root) => { root.querySelector("ui-popover").options = { disabled: false }; });
  await expect(trigger(page)).not.toHaveAttribute("disabled", "");
  await page.evaluate(() => { const element = document.querySelector("ui-popover"); element.removeAttribute("disabled"); element.setAttribute("disabled", ""); });
  await expect(trigger(page)).toHaveAttribute("disabled", "");
});

test("POPOVER-011 explicit options win over attributes and a later attribute change updates its field (enum)", async () => {
  const page = await mount(MIDDLE + popover({ root: 'placement="top"' }), (root) => { root.querySelector("ui-popover").options = { placement: "bottom" }; });
  await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "bottom");
  await page.evaluate(() => document.querySelector("ui-popover").setAttribute("placement", "left"));
  await settled(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "left");
});

test("POPOVER-011 boolean attributes use presence semantics", async () => {
  const page = await mount(popover({ root: 'disabled="false"' }));
  await expect(trigger(page)).toHaveAttribute("disabled", "");
  await page.evaluate(() => document.querySelector("ui-popover").removeAttribute("disabled"));
  await expect(trigger(page)).not.toHaveAttribute("disabled", "");
});

test("POPOVER-011 a missing popup waits silently", async () => {
  const page = await mountRaw('<ui-popover><button type="button" data-ui-part="trigger">Details</button></ui-popover>');
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await frame();
});

test("POPOVER-011 a popup without an id reports an error and recovers", async () => {
  const page = await mountRaw('<ui-popover><button type="button" data-ui-part="trigger">Details</button><div data-ui-part="popup" popover="auto">Content</div></ui-popover>');
  await expect.poll(async () => (await suite.consumeBrowserErrors(/part requires a stable ID/)).length).toBe(1);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => { document.querySelector('[data-ui-part="popup"]').id = "details"; });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

test("POPOVER-011 a duplicate trigger reports an error and recovers", async () => {
  const page = await mountRaw(popover().replace("</ui-popover>", '<button type="button" data-ui-part="trigger" id="extra">Extra</button></ui-popover>'));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one trigger part/)).length).toBe(1);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => document.querySelector("#extra").remove());
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

test("POPOVER-011 a duplicate arrow reports an error and recovers", async () => {
  const page = await mountRaw(popover({ arrow: true, content: '<p>Content</p><canvas id="second" data-ui-part="arrow" width="4" height="4"></canvas>' }));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/at most one arrow part/)).length).toBe(1);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => document.querySelector("#second").remove());
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

test("POPOVER-011 a non-button trigger reports an error until triggerAction is none", async () => {
  const page = await mountRaw('<ui-popover><span tabindex="0" data-ui-part="trigger">Span</span><div id="details" data-ui-part="popup" popover="auto">Content</div></ui-popover>');
  await expect.poll(async () => (await suite.consumeBrowserErrors(/must be a native button/)).length).toBe(1);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => document.querySelector("ui-popover").setAttribute("trigger-action", "none"));
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

test("POPOVER-011 reconciliation never duplicates user requests", async () => {
  const page = await mount(popover());
  await page.evaluate(() => { const element = document.querySelector("ui-popover"); element.options = { offset: 10 }; element.refresh(); element.options = { offset: 12 }; });
  await activate(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
  await page.evaluate(() => { const element = document.querySelector("ui-popover"); element.options = { offset: 20 }; element.refresh(); });
  await activate(page);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"]]);
});

test("POPOVER-011 control mode cannot change from uncontrolled to controlled", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, () => ({}));
  const thrown = await page.evaluate(() => { try { document.querySelector("#root").__handle.update({ open: true }); return null; } catch (error) { return error.name; } });
  expect(thrown).toBe("TypeError");
  await frame();
  await expectOpen(page, false);
  await handle(page, "destroy");
});

test("POPOVER-011 control mode cannot change from controlled to uncontrolled", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, () => ({ open: true }));
  await expectOpen(page, true);
  const thrown = await page.evaluate(() => { try { document.querySelector("#root").__handle.update({}); return null; } catch (error) { return error.name; } });
  expect(thrown).toBe("TypeError");
  await expectOpen(page, true);
  await handle(page, "destroy");
});

test("POPOVER-011 the behaviour module imports without a DOM", async () => {
  const page = suite.page;
  await suite.mount("<div></div>");
  const exported = await page.evaluate(async (url) => {
    const absolute = new URL(url, location.href).href;
    const source = `import(${JSON.stringify(absolute)}).then((m) => postMessage(Object.keys(m).sort()), (e) => postMessage("ERROR " + e))`;
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
    try {
      return await new Promise((resolve) => { worker.onmessage = (event) => resolve(event.data); });
    } finally {
      worker.terminate();
    }
  }, BEHAVIOUR);
  expect(exported).toEqual(expect.arrayContaining(["PLACEMENTS", "TRIGGER_TYPES", "attachPopover", "resolvePlacement"]));
});

test("POPOVER-011 re-importing the element entry is idempotent", async () => {
  const page = suite.page;
  await suite.mount("<div></div>");
  const result = await page.evaluate(async (url) => {
    const first = await import(url);
    const second = await import(url);
    return [first.PopoverElement === second.PopoverElement, customElements.get("ui-popover") === first.PopoverElement];
  }, ENTRY);
  expect(result).toEqual([true, true]);
});

// ---------------------------------------------------------------- POPOVER-012

test("POPOVER-012 fixture replacement while open leaves nothing behind", async () => {
  const page = await mount(popover());
  await open(page);
  await page.evaluate(() => { window.__old = document.querySelector("ui-popover"); });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__old; }));
  await mount(popover());
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
  expect(await page.evaluate(() => window.__old.isConnected)).toBe(false);
});

for (const withDefault of [false, true]) {
  test(`POPOVER-012 reconnect resets visibility ${withDefault ? "and re-applies default-open" : ""}`.trim(), async () => {
    const page = await mount(popover({ root: withDefault ? "default-open" : "" }));
    if (!withDefault) await open(page);
    else await expect.poll(() => changes(page)).toEqual([true]);
    await clearLog(page);
    await page.evaluate(() => { const element = document.querySelector("ui-popover"); const parent = element.parentElement; element.remove(); parent.append(element); });
    await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
    if (withDefault) {
      await expectOpen(page, true);
      await expect.poll(() => changes(page)).toEqual([true]);
    } else {
      await frame();
      await expectOpen(page, false);
      expect(await changes(page)).toEqual([]);
    }
  });
}

test("POPOVER-012 duplicate direct attachment is rejected", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, direct);
  const message = await page.evaluate(async (url) => {
    const { attachPopover } = await import(url);
    try { attachPopover(document.querySelector("#root"), {}); return null; } catch (error) { return error.message; }
  }, BEHAVIOUR);
  expect(message).toMatch(/already attached/);
  await handle(page, "show");
  await expectOpen(page, true);
  await handle(page, "destroy");
  await attachDirect(page, direct);
  await handle(page, "show");
  await expectOpen(page, true);
  await handle(page, "destroy");
});

test("POPOVER-012 an obsolete handle cannot affect a replacement", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, direct);
  await page.evaluate(() => { const root = document.querySelector("#root"); root.__old = root.__handle; });
  await handle(page, "destroy");
  await attachDirect(page, direct);
  await page.evaluate(() => { const old = document.querySelector("#root").__old; old.show(); old.hide(); old.update({ offset: 99 }); old.refresh(); old.destroy(); old.destroy(); });
  await frame();
  await expectOpen(page, false);
  await handle(page, "show");
  await expectOpen(page, true);
  expect(await attribute(page, "#root", "data-ui-root")).toBe("popover");
  await handle(page, "destroy");
});

test("POPOVER-012 a pending request does not transfer to a replacement", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { open: false }; });
  await activate(page);
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await page.evaluate(() => { window.__old = document.querySelector("ui-popover"); });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__old; }));
  await mount(popover(), (root) => { root.querySelector("ui-popover").options = { open: false }; });
  await page.evaluate(() => { window.__old.options = { open: true }; });
  await frame(2);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-012 late frames and events after removal are inert", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE);
  await placed(page);
  await page.evaluate(() => { window.__popup = document.querySelector("#details"); window.__style = window.__popup.getAttribute("style"); });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__popup; delete window.__style; }));
  const late = await lateCallbacks(page);
  await suite.unmount();
  await frame(4);
  await page.evaluate(() => { window.dispatchEvent(new Event("scroll")); window.dispatchEvent(new Event("resize")); });
  await frame(4);
  expect(await page.evaluate(() => window.__popup.getAttribute("style"))).not.toBe(await page.evaluate(() => window.__style) + "x");
  expect(await page.evaluate(() => window.__popup.matches(":popover-open"))).toBe(false);
  expect(await lateCallbacks(page)).toBeGreaterThanOrEqual(late);
  await expectReleased(page);
});

test("POPOVER-012 removal inside a notification is safe", async () => {
  const page = await mount(popover(), (root) => {
    const element = root.querySelector("ui-popover");
    element.addEventListener("ui-open-change", (event) => { if (event.detail.open) queueMicrotask(() => element.remove()); });
  });
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect(page.locator("ui-popover")).toHaveCount(0);
  await frame();
  await expectReleased(page);
});

test("POPOVER-012 adoption into another document releases resources", async () => {
  const page = await mount(popover());
  await open(page);
  await page.evaluate(() => {
    const frameElement = document.createElement("iframe");
    frameElement.id = "other-document";
    document.querySelector("#fixture").append(frameElement);
    frameElement.contentDocument.body.append(document.querySelector("ui-popover"));
  });
  const adopted = await page.evaluate(() => {
    const doc = document.querySelector("#other-document").contentDocument;
    const element = doc.querySelector("ui-popover");
    return { ready: element?.getAttribute("data-ui-ready"), open: element?.querySelector("#details").matches(":popover-open") };
  });
  expect(adopted.open).toBe(false);
  expect(adopted.ready).toBe("true");
  expect((await readResources(page)).totals.attachments).toBe(1);
  // Elements inside a removed iframe get no disconnect callback, so take it out of the other document first.
  await page.evaluate(() => document.querySelector("#other-document").contentDocument.querySelector("ui-popover").remove());
});

// ---------------------------------------------------------------- POPOVER-013

const TWO = popover({ id: "first", label: "First" }) + popover({ id: "second", label: "Second" });

test("POPOVER-013 two instances are isolated", async () => {
  const page = await mount(TWO);
  await page.locator("ui-popover").nth(0).getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true, "#first");
  await expect.poll(() => changes(page, 0)).toEqual([true]);
  await page.locator("ui-popover").nth(1).getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true, "#second");
  await expectOpen(page, false, "#first");
  await expect.poll(() => changes(page, 0)).toEqual([true, false]);
  await expect.poll(() => changes(page, 1)).toEqual([true]);
  expect(await attribute(page, "#first", "style")).toBeNull();
  expect(await attribute(page, "#second", "style")).toContain("position: fixed");
  await expect(page.locator("ui-popover").nth(0)).not.toHaveAttribute("data-ui-state", /open/);
  await expect(page.locator("ui-popover").nth(1)).toHaveAttribute("data-ui-state", "open");
});

test("POPOVER-013 managed instances are independent", async () => {
  const page = await mount(popover({ id: "first", label: "First", root: "non-modal" }) + popover({ id: "second", label: "Second", root: "non-modal" }));
  await open(page, 0);
  await open(page, 1);
  await expectOpen(page, true, "#first");
  await expectOpen(page, true, "#second");
  expect(await requests(page, 0)).toEqual([]);
  expect(await requests(page, 1)).toEqual([]);
});

test("POPOVER-013 a nested instance keeps its own parts", async () => {
  const page = await mount(NESTED());
  expect(await page.evaluate(() => ({
    parent: document.querySelector("#parent-trigger").getAttribute("aria-controls"),
    child: document.querySelector("#child-trigger").getAttribute("aria-controls"),
    parentRoot: document.querySelector("#parent-root").getAttribute("data-ui-root"),
    childRoot: document.querySelector("#child-root").getAttribute("data-ui-root"),
  }))).toEqual({ parent: "parent", child: "child", parentRoot: "popover", childRoot: "popover" });
});

test("POPOVER-013 destroying one instance leaves the other intact", async () => {
  const page = await mount(`<div id="a" data-ui-root-host>${DIRECT().replace(/id="root"/, 'id="root-a"').replace('id="details"', 'id="details-a"').replace('id="name"', 'id="name-a"')}</div>${DIRECT().replace('id="details"', 'id="details-b"').replace('id="name"', 'id="name-b"')}`);
  await attachDirect(page, direct, undefined, "#root-a");
  await attachDirect(page, direct, undefined, "#root");
  await page.evaluate(() => document.querySelector("#root").querySelector('[data-ui-part="trigger"]').setAttribute("aria-label", "Host label"));
  await page.evaluate(() => document.querySelector("#root-a").__handle.destroy());
  expect(await attribute(page, "#root-a", "data-ui-root")).toBeNull();
  expect(await attribute(page, "#root", "data-ui-root")).toBe("popover");
  expect(await page.evaluate(() => document.querySelector('#root [data-ui-part="trigger"]').getAttribute("aria-label"))).toBe("Host label");
  await page.evaluate(() => document.querySelector("#root").__handle.show());
  await expectOpen(page, true, "#details-b");
  await handle(page, "destroy");
});

// ---------------------------------------------------------------- POPOVER-014

test("POPOVER-014 repeated open and close returns to the baseline", async () => {
  const page = await mount(MIDDLE + popover());
  const baseline = (await readResources(page)).totals;
  for (let cycle = 0; cycle < 3; cycle += 1) {
    await placed(page);
    await expect.poll(() => changes(page)).toHaveLength(cycle * 2 + 1);
    await page.evaluate(() => document.querySelector("ui-popover").hide());
    await expectOpen(page, false);
    await expect.poll(() => changes(page)).toHaveLength(cycle * 2 + 2);
    await expect.poll(async () => (await readResources(page)).totals).toEqual(baseline);
  }
});

test("POPOVER-014 scenarios in a different order leave the same baseline", async () => {
  const scenarios = [
    async (page) => { await activate(page); await expectOpen(page, true); await activate(page); await expectOpen(page, false); },
    async (page) => { await page.evaluate(() => document.querySelector("ui-popover").show()); await expectOpen(page, true); await page.keyboard.press("Escape"); await expectOpen(page, false); },
    async (page) => { await expectOpen(page, true); },
    async (page) => { await page.evaluate(() => document.querySelector("ui-popover").show()); await expectOpen(page, true); await page.evaluate(() => document.querySelector("ui-popover").remove()); },
  ];
  const markup = [popover(), popover(), popover({ root: "default-open" }), popover()];
  const paired = scenarios.map((scenario, index) => [scenario, markup[index]]);
  for (const order of [paired, [...paired].reverse()]) {
    for (const [scenario, html] of order) {
      const page = await mount(html);
      await scenario(page);
      await suite.unmount();
      expect(await page.evaluate(() => document.querySelector("#fixture").childNodes.length)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.hasAttribute("style"))).toBe(false);
    }
  }
});

// ---------------------------------------------------------------- POPOVER-101

test("POPOVER-101 React-rendered markup shape enhances unchanged", async () => {
  // The exact shape src/react/popover.tsx renders: a disabled trigger until enhancement.
  const page = await mount('<div id="root" data-ui-root="popover"><button class="ui-button" type="button" data-ui-part="trigger" data-variant="outline" disabled aria-controls="rid" aria-expanded="false" aria-label="Account"><span>Open</span></button><div id="rid" class="ui-popover" data-ui-part="popup" popover="auto" aria-label="Account"><p>Panel body</p></div></div>');
  expect(await attribute(page, '[data-ui-part="trigger"]', "disabled")).toBe("");
  await attachDirect(page, direct);
  expect(await attribute(page, '[data-ui-part="trigger"]', "disabled")).toBeNull();
  await press(page.locator('[data-ui-part="trigger"]'));
  await expectOpen(page, true, "#rid");
  await expect(page.locator('[data-ui-part="trigger"]')).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator('[data-ui-part="trigger"]')).toHaveAttribute("aria-controls", "rid");
  await press(page.locator('[data-ui-part="trigger"]'));
  await expectOpen(page, false, "#rid");
  await handle(page, "destroy");
  expect(await attribute(page, '[data-ui-part="trigger"]', "disabled")).toBe("");
});

for (const direction of ["ltr", "rtl"]) {
  for (const side of ["top", "bottom", "left", "right"]) {
    for (const align of ["start", "center", "end"]) {
      if (direction === "rtl" && (side === "left" || side === "right")) continue;
      test(`POPOVER-101 legacy side ${side} and align ${align} place as before (${direction})`, async () => {
        const page = await mount(MIDDLE + popover({ root: `dir="${direction}"` }), (root, option) => { root.querySelector("ui-popover").options = option; }, { side, align });
        const geometry = await placed(page);
        const rtl = direction === "rtl";
        const edge = side === "top" || side === "bottom"
          ? { start: rtl ? "right" : "left", center: "center", end: rtl ? "left" : "right" }[align]
          : { start: "top", center: "center", end: "bottom" }[align];
        await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", side);
        expectGeometry(geometry, { side, edge });
      });
    }
  }
}

test("POPOVER-101 direct attachment onOpenChange and handle methods keep their contract", async () => {
  const page = await mount(DIRECT());
  await attachDirect(page, direct);
  await handle(page, "show", null);
  await expectOpen(page, true);
  await expect.poll(() => directEvents(page)).toEqual([{ name: "change", open: true }]);
  await handle(page, "hide");
  await expectOpen(page, false);
  await expect.poll(() => directEvents(page)).toEqual([{ name: "change", open: true }, { name: "change", open: false }]);
  await handle(page, "destroy");
});

test("POPOVER-101 element show and hide proxy to the handle", async () => {
  const page = await mountRaw('<ui-popover><button type="button" data-ui-part="trigger">Details</button></ui-popover>');
  await page.evaluate(() => { const element = document.querySelector("ui-popover"); element.show(); element.hide(); });
  await page.evaluate(() => {
    const popup = document.createElement("div");
    popup.id = "details";
    popup.setAttribute("data-ui-part", "popup");
    popup.setAttribute("popover", "auto");
    popup.textContent = "Late";
    document.querySelector("ui-popover").append(popup);
  });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
  await expectOpen(page, false);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
});

test("POPOVER-101 retired attributes are ignored", async () => {
  const page = await mount(popover({ root: 'value="x" input-value="y"' }));
  await activate(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
});

// ---------------------------------------------------------------- POPOVER-102

const controlled = (root, value) => { root.querySelector("ui-popover").options = { open: value }; };

test("POPOVER-102 controlled open waits for the host", async () => {
  const page = await mount(popover(), controlled, false);
  await activate(page);
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await frame();
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("POPOVER-102 controlled acceptance can be delayed", async () => {
  const page = await mount(popover(), controlled, false);
  await activate(page);
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await expectOpen(page, false);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { open: true }; });
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("POPOVER-102 controlled acceptance can be synchronous", async () => {
  const page = await mount(popover(), (root) => {
    const element = root.querySelector("ui-popover");
    element.options = { open: false };
    element.addEventListener("ui-open-request", (event) => { element.options = { open: event.detail.value }; });
  });
  await activate(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
});

test("POPOVER-102 a refused controlled request leaves the popup closed", async () => {
  const page = await mount(popover(), controlled, false);
  await activate(page);
  await activate(page);
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"], [true, "trigger"]]);
  await expectOpen(page, false);
});

for (const accept of [false, true]) {
  test(`POPOVER-102 controlled close is ${accept ? "accepted" : "refused"}`, async () => {
    const page = await mount(popover(), controlled, true);
    await expectOpen(page, true);
    await expect.poll(() => changes(page)).toEqual([true]);
    await activate(page);
    await expect.poll(() => requests(page)).toEqual([[false, "trigger"]]);
    await frame();
    await expectOpen(page, true);
    if (accept) {
      await page.evaluate(() => { document.querySelector("ui-popover").options = { open: false }; });
      await expectOpen(page, false);
      await expect.poll(() => changes(page)).toEqual([true, false]);
    }
  });
}

test("POPOVER-102 initial controlled intent opens once and ignores defaultOpen", async () => {
  const page = await mount(popover({ root: "default-open" }), controlled, true);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-102 controlled false ignores defaultOpen", async () => {
  const page = await mount(popover({ root: "default-open" }), controlled, false);
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-102 controlled intent vetoes an external showPopover", async () => {
  const page = await mount(popover(), controlled, false);
  await page.evaluate(() => document.querySelector("#details").showPopover());
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "native"]]);
  expect(await changes(page)).toEqual([]);
});

test("POPOVER-102 controlled intent vetoes an external native invoker", async () => {
  const page = await mount(`${popover()}<button type="button" id="external" popovertarget="details">External</button>`, controlled, false);
  await press(page.locator("#external"));
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "native"]]);
});

test("POPOVER-102 a trigger press reopens when intent already matches", async () => {
  const page = await mount(popover(), controlled, true);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await press(trigger(page));
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true, false, true]);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-102 any update clears a pending request", async () => {
  const page = await mount(popover(), controlled, false);
  await activate(page);
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { open: false, offset: 20 }; });
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-102 show is a request in controlled mode", async () => {
  const page = await mount(popover(), controlled, false);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "command"]]);
});

test("POPOVER-102 hide is a request in controlled mode", async () => {
  const page = await mount(popover(), controlled, true);
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[false, "command"]]);
});

// ---------------------------------------------------------------- POPOVER-103

const cancelling = (root) => { root.querySelector("ui-popover").addEventListener("ui-open-request", (event) => event.preventDefault()); };

test("POPOVER-103 cancelling an open request keeps the popup closed", async () => {
  const page = await mount(popover(), cancelling);
  await activate(page);
  await frame();
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
});

test("POPOVER-103 cancelling a close request keeps the popup open", async () => {
  const page = await mount(popover());
  await activate(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => document.querySelector("ui-popover").addEventListener("ui-open-request", (event) => event.preventDefault()));
  await activate(page);
  await frame();
  await expectOpen(page, true);
});

test("POPOVER-103 cancelling a native opener request vetoes it", async () => {
  const page = await mount(`${popover()}<button type="button" id="external" popovertarget="details">External</button>`, cancelling);
  await press(page.locator("#external"));
  await frame();
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
});

test("POPOVER-103 cancelling a managed Escape keeps the popup open", async () => {
  const page = await mount(popover({ root: "non-modal" }));
  await open(page);
  await page.evaluate(() => document.querySelector("ui-popover").addEventListener("ui-open-request", (event) => event.preventDefault()));
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[false, "escape"]]);
});

test("POPOVER-103 cancelling a managed outside press keeps the popup open", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { closeOnFocusOut: false, shouldCloseOnInteractOutside: () => true }; });
  await open(page);
  await page.evaluate(() => document.querySelector("ui-popover").addEventListener("ui-open-request", (event) => event.preventDefault()));
  await pointerPressAt(page, 1250, 760);
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[false, "outside-press"]]);
});

for (const answer of ["false", "undefined", "true"]) {
  test(`POPOVER-103 the direct callback returning ${answer} ${answer === "false" ? "cancels" : "proceeds"}`, async () => {
    const page = await mount(DIRECT());
    await attachDirect(page, (events, value) => ({ onOpenRequest: (request) => { events.push({ name: "request", value: request.value, reason: request.reason }); return { false: false, undefined: undefined, true: true }[value]; } }), answer);
    await press(page.locator('[data-ui-part="trigger"]'));
    await frame();
    await expectOpen(page, answer !== "false");
    expect(await directEvents(page)).toEqual([{ name: "request", value: true, reason: "trigger" }]);
    await handle(page, "destroy");
  });
}

test("POPOVER-103 one request per eligible action even when refused", async () => {
  const page = await mount(popover(), (root) => {
    let count = 0;
    root.querySelector("ui-popover").addEventListener("ui-open-request", (event) => { count += 1; if (count === 1) event.preventDefault(); });
  });
  await activate(page);
  await frame();
  await expectOpen(page, false);
  await activate(page);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "trigger"], [true, "trigger"]]);
});

// ---------------------------------------------------------------- POPOVER-104

test("POPOVER-104 disabled blocks opening", async () => {
  const page = await mount(popover({ root: "disabled" }));
  await expect(trigger(page)).toHaveAttribute("disabled", "");
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').click(); document.querySelector("ui-popover").show(); });
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-state", "disabled");
});

test("POPOVER-104 disabling while open closes the popup", async () => {
  const page = await mount(popover());
  await open(page);
  await page.evaluate(() => document.querySelector("ui-popover").setAttribute("disabled", ""));
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-state", "disabled");
});

test("POPOVER-104 disabled vetoes an external native opener", async () => {
  const page = await mount(`${popover({ root: "disabled" })}<button type="button" id="external" popovertarget="details">External</button>`);
  await press(page.locator("#external"));
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-104 disabled vetoes controlled intent", async () => {
  const page = await mount(popover({ root: "disabled" }), controlled, true);
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-104 re-enabling restores opening", async () => {
  const page = await mount(popover({ root: "disabled" }));
  await page.evaluate(() => document.querySelector("ui-popover").removeAttribute("disabled"));
  await expect(trigger(page)).not.toHaveAttribute("disabled", "");
  await activate(page);
  await expectOpen(page, true);
});

test("POPOVER-104 a disabled fieldset disables the trigger natively", async () => {
  const page = await mount(`<fieldset disabled>${popover()}</fieldset>`);
  expect(await page.evaluate(() => document.querySelector('[data-ui-part="trigger"]').matches(":disabled"))).toBe(true);
  await page.evaluate(() => document.querySelector('[data-ui-part="trigger"]').click());
  await frame();
  await expectOpen(page, false);
});

test("POPOVER-104 the trigger's disabled attribute follows the option", async () => {
  const page = await mount(popover());
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').disabled = true; });
  await expect(trigger(page)).not.toHaveAttribute("disabled", "");
});

// ---------------------------------------------------------------- POPOVER-105

for (const path of ["trigger", "escape", "outside", "command", "anchor"]) {
  test(`POPOVER-105 aria-expanded mirrors actual visibility after ${path} closes it`, async () => {
    const page = await mount(MIDDLE + popover() + '<input id="elsewhere" aria-label="Elsewhere">');
    await placed(page);
    await expect.poll(() => changes(page)).toEqual([true]);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    if (path === "trigger") await activate(page);
    if (path === "escape") await page.keyboard.press("Escape");
    if (path === "outside") await press(page.locator("#elsewhere"));
    if (path === "command") await page.evaluate(() => document.querySelector("ui-popover").hide());
    if (path === "anchor") { await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = true; }); await settled(page); }
    await expectOpen(page, false);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });
}

for (const [type, expected] of [["menu", "true"], ["listbox", "listbox"], ["dialog", null], ["tree", null], ["grid", null], [null, null]]) {
  test(`POPOVER-105 popupType ${type ?? "unset"} maps aria-haspopup as the source does`, async () => {
    const page = await mount(popover({ root: type ? `popup-type="${type}"` : "" }));
    expect(await attribute(page, '[data-ui-part="trigger"]', "aria-haspopup")).toBe(expected);
  });
}

test("POPOVER-105 triggerAction none leaves the trigger alone", async () => {
  const page = await mount('<ui-popover trigger-action="none"><input type="text" data-ui-part="trigger" aria-label="Combo"><div id="details" data-ui-part="popup" popover="auto">Content</div></ui-popover>');
  await press(page.locator('[data-ui-part="trigger"]'));
  await frame();
  await expectOpen(page, false);
  expect(await attribute(page, '[data-ui-part="trigger"]', "popovertarget")).toBeNull();
  expect(await requests(page)).toEqual([]);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await expect(page.locator('[data-ui-part="trigger"]')).toHaveAttribute("aria-expanded", "true");
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
});

test("POPOVER-105 anchor overrides the trigger for positioning", async () => {
  const page = await mount(`${MIDDLE}<button type="button" id="custom" aria-label="Custom anchor">Custom</button><br><canvas width="1" height="200"></canvas>${popover()}`);
  await placed(page);
  const trigger0 = await rect(page, '[data-ui-part="trigger"]');
  near((await rect(page, "#details")).top, trigger0.bottom + 6);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { anchor: document.querySelector("#custom") }; });
  const custom = await rect(page, "#custom");
  near((await rect(page, "#details")).top, custom.bottom + 6);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { anchor: null }; });
  near((await rect(page, "#details")).top, trigger0.bottom + 6);
});

test("POPOVER-105 a changed popup id is reconciled", async () => {
  const page = await mount(popover());
  await page.evaluate(() => { document.querySelector("#details").id = "renamed"; });
  await expect(trigger(page)).toHaveAttribute("aria-controls", "renamed");
  await expect(trigger(page)).toHaveAttribute("popovertarget", "renamed");
  await activate(page);
  await expectOpen(page, true, "#renamed");
});

// ---------------------------------------------------------------- POPOVER-106

/** Start a long Web Animation from `beforetoggle`, so the controller sees a running animation on the popup. */
const animate = (when) => (root, phases) => {
  window.__animations = [];
  const popup = root.querySelector('[data-ui-part="popup"]');
  popup.addEventListener("beforetoggle", (event) => {
    if (phases.includes(event.newState)) window.__animations.push(popup.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1_000_000 }));
  });
};
const finish = (page, index) => page.evaluate((i) => window.__animations[i].finish(), index);
const phase = (page) => attribute(page, "#details", "data-ui-transition");
const cleanAnimations = (page) => suite.trackHostCleanup(() => page.evaluate(() => { for (const animation of window.__animations ?? []) animation.cancel(); delete window.__animations; }));

test("POPOVER-106 entering is projected while animations run", async () => {
  const page = await mount(popover(), animate(), ["open"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => phase(page)).toBe("entering");
  await finish(page, 0);
  await expect.poll(() => phase(page)).toBeNull();
});

test("POPOVER-106 exiting is projected while animations run", async () => {
  const page = await mount(popover(), animate(), ["closed"]);
  cleanAnimations(page);
  await open(page);
  expect(await phase(page)).toBeNull();
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await expect.poll(() => phase(page)).toBe("exiting");
  await finish(page, 0);
  await expect.poll(() => phase(page)).toBeNull();
});

test("POPOVER-106 no animation leaves no transition attribute", async () => {
  const page = await mount(popover());
  await open(page);
  await frame();
  expect(await phase(page)).toBeNull();
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await frame();
  expect(await phase(page)).toBeNull();
});

test("POPOVER-106 closing during entering switches to exiting and ignores the old completion", async () => {
  const page = await mount(popover(), animate(), ["open", "closed"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => phase(page)).toBe("entering");
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expect.poll(() => phase(page)).toBe("exiting");
  await finish(page, 0);
  await frame();
  expect(await phase(page)).toBe("exiting");
  await finish(page, 1);
  await expect.poll(() => phase(page)).toBeNull();
});

test("POPOVER-106 reopening during exiting switches to entering and ignores the old completion", async () => {
  const page = await mount(popover(), animate(), ["open", "closed"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await finish(page, 0);
  await expect.poll(() => phase(page)).toBeNull();
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expect.poll(() => phase(page)).toBe("exiting");
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => phase(page)).toBe("entering");
  await finish(page, 1);
  await frame();
  expect(await phase(page)).toBe("entering");
  await finish(page, 2);
  await expect.poll(() => phase(page)).toBeNull();
});

test("POPOVER-106 skipAnimation suppresses the phases", async () => {
  const page = await mount(popover({ root: "skip-animation" }), animate(), ["open", "closed"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await frame();
  expect(await phase(page)).toBeNull();
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await frame();
  expect(await phase(page)).toBeNull();
});

test("POPOVER-106 destroy during a phase releases the wait", async () => {
  const page = await mount(DIRECT(), animate(), ["open"]);
  cleanAnimations(page);
  await attachDirect(page, direct);
  await handle(page, "show");
  await expect.poll(() => phase(page)).toBe("entering");
  await handle(page, "destroy");
  expect(await phase(page)).toBeNull();
  await expect.poll(async () => (await readResources(page)).totals.operations).toBe(0);
});

test("POPOVER-106 open does not wait for the exit animation", async () => {
  const page = await mount(popover(), animate(), ["closed"]);
  cleanAnimations(page);
  await open(page);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expect.poll(() => phase(page)).toBe("exiting");
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await expect(page.locator("ui-popover")).not.toHaveAttribute("data-ui-state", /open/);
  await finish(page, 0);
});

// ---------------------------------------------------------------- POPOVER-107

test("POPOVER-107 arrow carries presentation semantics and the resolved side", async () => {
  const page = await mount(MIDDLE + popover({ arrow: true }));
  await placed(page);
  const arrow = '[data-ui-part="arrow"]';
  expect(await attribute(page, arrow, "aria-hidden")).toBe("true");
  expect(await attribute(page, arrow, "role")).toBe("presentation");
  expect(await attribute(page, arrow, "data-ui-placement")).toBe("bottom");
});

for (const side of ["top", "bottom", "left", "right"]) {
  test(`POPOVER-107 arrow edge follows the ${side} side`, async () => {
    const page = await mount(MIDDLE + popover({ arrow: true, root: `placement="${side}"` }));
    await placed(page);
    const style = await page.evaluate(() => { const s = document.querySelector('[data-ui-part="arrow"]').style; return { position: s.position, top: s.top, right: s.right, bottom: s.bottom, left: s.left }; });
    expect(style.position).toBe("absolute");
    expect(style[side]).toBe("100%");
    const cross = side === "top" || side === "bottom" ? "left" : "top";
    expect(style[cross]).toMatch(/px$/);
    const others = ["top", "right", "bottom", "left"].filter((edge) => edge !== side && edge !== cross);
    for (const edge of others) expect(style[edge]).toBe("");
    expect(await attribute(page, '[data-ui-part="arrow"]', "data-ui-placement")).toBe(side);
  });
}

test("POPOVER-107 arrow follows a flip", async () => {
  const page = await mount(BOTTOM + popover({ arrow: true, content: WIDE }));
  await placed(page);
  await expect(page.locator("#details")).toHaveAttribute("data-ui-placement", "top");
  expect(await page.evaluate(() => document.querySelector('[data-ui-part="arrow"]').style.top)).toBe("100%");
});

test("POPOVER-107 the arrow part is optional and may arrive late", async () => {
  const page = await mount(MIDDLE + popover());
  await placed(page);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await page.evaluate(() => {
    const arrow = document.createElement("canvas");
    arrow.setAttribute("data-ui-part", "arrow");
    arrow.width = 12;
    arrow.height = 12;
    document.querySelector("#details").append(arrow);
  });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
  await placed(page);
  expect(await page.evaluate(() => document.querySelector('[data-ui-part="arrow"]').style.position)).toBe("absolute");
});

test("POPOVER-107 a nested instance's arrow is not the parent's", async () => {
  const child = popover({ id: "child", label: "Child", root: 'id="child-root"', arrow: true, content: "<p>Child</p>" });
  const page = await mount(`<ui-popover id="parent-root"><button type="button" data-ui-part="trigger">Parent</button><div id="parent" data-ui-part="popup" popover="auto" aria-label="Parent"><p>Parent</p>${child}</div></ui-popover>`);
  await page.evaluate(() => document.querySelector("#parent-root").show());
  await expectOpen(page, true, "#parent");
  await settled(page);
  expect(await page.evaluate(() => document.querySelector('#child [data-ui-part="arrow"]').getAttribute("style"))).toBeNull();
  expect(await attribute(page, '#child [data-ui-part="arrow"]', "data-ui-placement")).toBeNull();
});

// ---------------------------------------------------------------- POPOVER-108

test("POPOVER-108 root state tokens follow actual visibility and disabled", async () => {
  const page = await mount(popover());
  const root = page.locator("ui-popover");
  expect(await attribute(page, "ui-popover", "data-ui-state")).toBeNull();
  await open(page);
  await expect(root).toHaveAttribute("data-ui-state", "open");
  await page.evaluate(() => document.querySelector("ui-popover").setAttribute("disabled", ""));
  await expect(root).toHaveAttribute("data-ui-state", "disabled");
  expect(await page.evaluate(() => [document.querySelector("ui-popover").hasAttribute("data-ui-activity"), document.querySelector("ui-popover").hasAttribute("data-ui-result")])).toEqual([false, false]);
});

test("POPOVER-108 readiness is projected on the element", async () => {
  const page = await mountRaw('<ui-popover><button type="button" data-ui-part="trigger">Details</button><div data-ui-part="popup" popover="auto">No id</div></ui-popover>');
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/part requires a stable ID/)).length).toBe(1);
  await page.evaluate(() => { document.querySelector('[data-ui-part="popup"]').id = "details"; });
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

for (const type of ["popover", "menu", "select", "combobox", "dialog", "date-picker", "preview"]) {
  test(`POPOVER-108 data-ui-trigger names the ${type} component`, async () => {
    const page = await mount(popover({ root: `trigger-type="${type}"` }));
    expect(await attribute(page, "#details", "data-ui-trigger")).toBe(type);
  });
}

test("POPOVER-108 an unknown trigger type is ignored", async () => {
  const page = await mount(popover({ root: 'trigger-type="carousel"' }));
  expect(await attribute(page, "#details", "data-ui-trigger")).toBe("popover");
});

test("POPOVER-108 data-ui-placement exists only while open", async () => {
  const page = await mount(MIDDLE + popover());
  expect(await attribute(page, "#details", "data-ui-placement")).toBeNull();
  await placed(page);
  expect(await attribute(page, "#details", "data-ui-placement")).toBe("bottom");
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  expect(await attribute(page, "#details", "data-ui-placement")).toBeNull();
});

test("POPOVER-108 trigger width is projected", async () => {
  const page = await mount(MIDDLE + popover());
  const { anchor } = await placed(page);
  const read = () => page.evaluate(() => Number.parseFloat(document.querySelector("#details").style.getPropertyValue("--ui-trigger-width")));
  near(await read(), anchor.width);
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').textContent = "Details with a much longer label"; });
  await settled(page);
  const wider = await rect(page, '[data-ui-part="trigger"]');
  near(await read(), wider.width);
  expect(wider.width).toBeGreaterThan(anchor.width);
});

// ---------------------------------------------------------------- POPOVER-109

for (const [name, root, expected] of [["default options", "", "auto"], ["nonModal", "non-modal", "manual"], ["a predicate", "predicate", "manual"], ["nonModal and a predicate", "non-modal predicate", "manual"]]) {
  test(`POPOVER-109 the popover mode with ${name} is ${expected}`, async () => {
    const page = await mount(popover({ root: root.replace("predicate", "").trim() }), (element, wantsPredicate) => {
      if (wantsPredicate) root_options(element);
      function root_options(host) { host.querySelector("ui-popover").options = { shouldCloseOnInteractOutside: () => true }; }
    }, root.includes("predicate"));
    expect(await attribute(page, "#details", "popover")).toBe(expected);
  });
}

test("POPOVER-109 changing the dismissal mode closes an open popup", async () => {
  const page = await mount(popover());
  await open(page);
  await page.evaluate(() => { document.querySelector("ui-popover").options = { nonModal: true }; });
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect(await attribute(page, "#details", "popover")).toBe("manual");
});

test("POPOVER-109 a host popover attribute is claimed and restored", async () => {
  const page = await mount(DIRECT({ popup: 'popover="manual"' }));
  await attachDirect(page, direct);
  expect(await attribute(page, "#details", "popover")).toBe("auto");
  await handle(page, "destroy");
  expect(await attribute(page, "#details", "popover")).toBe("manual");
});

test("POPOVER-109 a native outside press is observed, not requested", async () => {
  const page = await mount(popover());
  await open(page);
  await pointerPressAt(page, 1250, 760);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-109 a managed outside press is requested", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { closeOnFocusOut: false, shouldCloseOnInteractOutside: () => true }; });
  await open(page);
  await pointerPressAt(page, 1250, 760);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "outside-press"]]);
});

test("POPOVER-109 the trigger is not an outside target", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { closeOnFocusOut: false, shouldCloseOnInteractOutside: () => true }; });
  await open(page);
  const triggerBox = await trigger(page).boundingBox();
  await page.mouse.move(1250, 760);
  await page.mouse.down();
  await page.mouse.move(triggerBox.x + 3, triggerBox.y + 3);
  await page.mouse.up();
  await frame();
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await press(trigger(page));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "trigger"]]);
});

// ---------------------------------------------------------------- POPOVER-110

const MANAGED = (root) => { root.querySelector("ui-popover").options = { closeOnFocusOut: true, shouldCloseOnInteractOutside: () => true }; };

test("POPOVER-110 a managed Escape request carries its reason and original event", async () => {
  const page = await mount(popover(), MANAGED);
  await open(page);
  await page.locator("#name").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect((await log(page)).filter((entry) => entry.name === "request" && !entry.value)).toEqual([{ name: "request", value: false, reason: "escape", hasEvent: true, eventType: "keydown", cancelable: true }]);
});

test("POPOVER-110 a managed outside press request carries its reason and original event", async () => {
  const page = await mount(popover(), (root) => { root.querySelector("ui-popover").options = { closeOnFocusOut: false, shouldCloseOnInteractOutside: () => true }; });
  await open(page);
  await pointerPressAt(page, 1250, 760);
  await expectOpen(page, false);
  expect((await log(page)).filter((entry) => entry.name === "request")).toEqual([{ name: "request", value: false, reason: "outside-press", hasEvent: true, eventType: "pointerup", cancelable: true }]);
});

test("POPOVER-110 a managed focus-out request carries its reason and original event", async () => {
  const page = await mount(`${popover()}<input id="after-input" aria-label="After">`, MANAGED);
  await open(page);
  await page.locator("#name").focus();
  await page.locator("#after-input").focus();
  await expectOpen(page, false);
  expect((await log(page)).filter((entry) => entry.name === "request")).toEqual([{ name: "request", value: false, reason: "focus-out", hasEvent: true, eventType: "focusout", cancelable: true }]);
});

for (const reason of ["escape", "outside-press", "focus-out"]) {
  test(`POPOVER-110 a controlled host can refuse a managed ${reason} dismissal`, async () => {
    const page = await mount(`${popover()}<input id="after-input" aria-label="After">`, (root) => { root.querySelector("ui-popover").options = { open: true, closeOnFocusOut: true, shouldCloseOnInteractOutside: () => true }; });
    await expectOpen(page, true);
    await expect.poll(() => changes(page)).toEqual([true]);
    await page.locator("#name").focus();
    if (reason === "escape") await page.keyboard.press("Escape");
    if (reason === "outside-press") await pointerPressAt(page, 1250, 760);
    if (reason === "focus-out") await page.locator("#after-input").focus();
    await expect.poll(async () => (await requests(page)).some(([, why]) => why === reason)).toBe(true);
    await frame();
    await expectOpen(page, true);
  });
}

test("POPOVER-110 anchor loss is never requested", async () => {
  const page = await mount(MIDDLE + popover(), MANAGED);
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => { document.querySelector('[data-ui-part="trigger"]').hidden = true; });
  await settled(page);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

// ---------------------------------------------------------------- POPOVER-111

for (const [name, bad, pattern] of [
  ["an unknown placement", { placement: "diagonal" }, /placement/],
  ["a non-finite offset", { offset: Number.NaN }, /offset/],
  ["a negative container padding", { containerPadding: -1 }, /containerPadding/],
  ["a non-positive maxHeight", { maxHeight: 0 }, /maxHeight/],
  ["a non-function getTargetRect", { getTargetRect: 5 }, /getTargetRect/],
  ["a bad restoreFocus", { restoreFocus: "yes" }, /restoreFocus/],
]) {
  test(`POPOVER-111 ${name} is rejected on attach and on update`, async () => {
    const page = await mount(DIRECT());
    const result = await page.evaluate(async ([url, option]) => {
      const { attachPopover } = await import(url);
      const root = document.querySelector("#root");
      const fail = (action) => { try { action(); return null; } catch (error) { return `${error.name}: ${error.message}`; } };
      const attached = fail(() => attachPopover(root, option));
      const handle = attachPopover(root, {});
      const updated = fail(() => handle.update(option));
      handle.show();
      const stillWorks = document.querySelector("#details").matches(":popover-open");
      handle.destroy();
      return { attached, updated, stillWorks };
    }, [BEHAVIOUR, bad]);
    expect(result.attached).toMatch(pattern);
    expect(result.attached).toMatch(/^TypeError/);
    expect(result.updated).toMatch(pattern);
    expect(result.stillWorks).toBe(true);
  });
}

test("POPOVER-111 an out-of-range enumerated attribute is ignored", async () => {
  const page = await mount(MIDDLE + popover({ root: 'placement="diagonal" initial-focus="always"' }));
  const geometry = await placed(page);
  expectGeometry(geometry, { side: "bottom", edge: "left" });
  expect(await active(page)).toBe("before-fixture");
});

test("POPOVER-111 an unparseable numeric attribute is ignored", async () => {
  const page = await mount(MIDDLE + popover({ root: 'offset="abc"' }));
  const geometry = await placed(page);
  expectGeometry(geometry, { side: "bottom", edge: "left" });
});

// ---------------------------------------------------------------- POPOVER-112

test("POPOVER-112 exported placement helpers match the contract", async () => {
  await suite.mount("<div></div>");
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const module = await import(url);
    const table = {};
    for (const direction of ["ltr", "rtl"]) for (const placement of module.PLACEMENTS) table[`${direction} ${placement}`] = module.resolvePlacement(placement, direction);
    return { placements: [...module.PLACEMENTS], triggers: [...module.TRIGGER_TYPES], table };
  }, BEHAVIOUR);
  expect(result.placements).toEqual(PLACEMENTS);
  expect(result.triggers).toEqual(["popover", "menu", "select", "combobox", "dialog", "date-picker", "preview", "tooltip"]);
  for (const direction of ["ltr", "rtl"]) {
    for (const placement of PLACEMENTS) {
      const { side, edge } = expectedPlacement(placement, direction);
      const rtl = direction === "rtl";
      const vertical = side === "top" || side === "bottom";
      const align = edge === "center" ? "center" : vertical ? ({ left: rtl ? "end" : "start", right: rtl ? "start" : "end" })[edge] : ({ top: "start", bottom: "end" })[edge];
      expect(result.table[`${direction} ${placement}`], `${direction} ${placement}`).toEqual({ side, align });
    }
  }
});

// ---------------------------------------------------------------- POPOVER-114 (frozen amendment A-7: modal behaviour)

const TWO_INPUTS = '<input id="one" aria-label="One"><input id="two" aria-label="Two">';
const MODAL_PAGE = `<div id="authored" aria-hidden="false">Authored</div><input id="outside" aria-label="Outside">`;
const hiddenOutside = (page) => page.evaluate(() => [...document.querySelectorAll("[aria-hidden]")].filter((el) => !el.closest('[data-ui-part="arrow"]')).map((el) => `${el.id || el.localName}=${el.getAttribute("aria-hidden")}`).sort());
const html = (page) => page.evaluate(() => ({ style: document.documentElement.getAttribute("style"), overflowY: document.documentElement.style.overflowY, overflowX: document.documentElement.style.overflowX, padding: document.documentElement.style.paddingRight }));

test("POPOVER-114 Tab wraps from the last stop to the first", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }), MODAL);
  await open(page);
  await page.locator("#two").focus();
  await page.keyboard.press("Tab");
  expect(await active(page)).toBe("one");
  await expectOpen(page, true);
  await closeAll(page);
});

test("POPOVER-114 Shift+Tab wraps from the first stop to the last", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }), MODAL);
  await open(page);
  await page.locator("#one").focus();
  await page.keyboard.press("Shift+Tab");
  expect(await active(page)).toBe("two");
  await expectOpen(page, true);
  await closeAll(page);
});

test("POPOVER-114 Tab from the trigger enters the popup", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }), MODAL);
  await open(page);
  await trigger(page).focus();
  await page.keyboard.press("Tab");
  expect(await active(page)).toBe("one");
  await closeAll(page);
});

test("POPOVER-114 outside content is hidden from assistive technology and restored on close", async () => {
  const page = await mount(MODAL_PAGE + popover({ content: TWO_INPUTS }), MODAL);
  await expect.poll(() => hiddenOutside(page)).toEqual(["authored=false"]);
  await open(page);
  const hidden = await hiddenOutside(page);
  expect(hidden).toEqual(expect.arrayContaining(["authored=true", "outside=true", "before-fixture=true", "after-fixture=true"]));
  expect(hidden).not.toContain("fixture=true");
  expect(hidden.join(" ")).not.toMatch(/details=/);
  expect(await page.evaluate(() => [document.querySelector("#details").closest("[aria-hidden]"), document.querySelector('[data-ui-part="trigger"]').closest("[aria-hidden]")])).toEqual([null, null]);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await expect.poll(() => hiddenOutside(page)).toEqual(["authored=false"]);
});

test("POPOVER-114 document scrolling is prevented while open and restored on close", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }) + TALL_PAGE, MODAL);
  await expect.poll(async () => (await html(page)).style).toBeNull();
  await open(page);
  expect(await html(page)).toMatchObject({ overflowX: "hidden", overflowY: "hidden" });
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 400);
  await frame(2);
  await page.mouse.wheel(0, 400);
  await frame(2);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  await expect.poll(async () => (await html(page)).style).toBeNull();
  // The same wheel input scrolls the page once the lock is gone, which shows the input itself works.
  await expect.poll(async () => { await page.mouse.wheel(0, 400); return page.evaluate(() => window.scrollY); }).toBeGreaterThan(0);
});

test("POPOVER-114 scrollbar padding is written only when the scrollbar has width", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }) + TALL_PAGE, MODAL);
  const scrollbar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  const base = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).paddingRight) || 0);
  await open(page);
  const state = await html(page);
  if (scrollbar > 0) expect(Number.parseFloat(state.padding)).toBeCloseTo(base + scrollbar, 0);
  else expect(state.padding).toBe("");
  await closeAll(page);
  await expectOpen(page, false);
  await expect.poll(async () => (await html(page)).style).toBeNull();
});

test("POPOVER-114 a host-authored document style is restored, not removed", async () => {
  const page = await mount(popover({ content: TWO_INPUTS }) + TALL_PAGE, MODAL);
  await page.evaluate(() => { document.documentElement.style.overflowY = "scroll"; });
  await open(page);
  expect((await html(page)).overflowY).toBe("hidden");
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
  expect((await html(page)).overflowY).toBe("scroll");
  await page.evaluate(() => document.documentElement.removeAttribute("style"));
});

test("POPOVER-114 a non-modal child keeps the modal parent's lock until the parent closes", async () => {
  const page = await mount(MODAL_PAGE + NESTED() + TALL_PAGE, (root) => { root.querySelector("#parent-root").options = { nonModal: false }; });
  await press(page.locator("#parent-trigger"));
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 0)).toEqual([true]);
  await press(page.locator("#child-trigger"));
  await expectOpen(page, true, "#child");
  await expect.poll(() => changes(page, 1)).toEqual([true]);
  await page.locator("#child-input").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 1)).toEqual([true, false]);
  expect((await html(page)).overflowY).toBe("hidden");
  expect(await hiddenOutside(page)).toContain("authored=true");
  await page.evaluate(() => document.querySelector("#parent-root").hide());
  await expectOpen(page, false, "#parent");
  await expect.poll(async () => (await html(page)).style).toBeNull();
  await expect.poll(() => hiddenOutside(page)).toEqual(["authored=false"]);
});

test("POPOVER-114 nested modal popovers compose and restore in either order", async () => {
  const page = await mount(MODAL_PAGE + NESTED() + TALL_PAGE, (root) => {
    root.querySelector("#parent-root").options = { nonModal: false };
    root.querySelector("#child-root").options = { nonModal: false };
  });
  await press(page.locator("#parent-trigger"));
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 0)).toEqual([true]);
  await press(page.locator("#child-trigger"));
  await expectOpen(page, true, "#child");
  await expect.poll(() => changes(page, 1)).toEqual([true]);
  expect(await page.evaluate(() => [document.querySelector("#parent").closest("[aria-hidden]"), document.querySelector("#child").closest("[aria-hidden]")])).toEqual([null, null]);
  await page.locator("#child-input").focus();
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  await expect.poll(() => changes(page, 1)).toEqual([true, false]);
  expect((await html(page)).overflowY).toBe("hidden");
  expect(await hiddenOutside(page)).toContain("authored=true");
  await page.evaluate(() => document.querySelector("#parent-root").hide());
  await expectOpen(page, false, "#parent");
  await expect.poll(async () => (await html(page)).style).toBeNull();
  await expect.poll(() => hiddenOutside(page)).toEqual(["authored=false"]);
});

test("POPOVER-114 an outside press closes a modal popover and restores everything", async () => {
  const page = await mount(MODAL_PAGE + popover({ content: TWO_INPUTS }) + TALL_PAGE, MODAL);
  await open(page);
  await pointerPressAt(page, 1250, 760);
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await expect.poll(async () => (await html(page)).style).toBeNull();
  await expect.poll(() => hiddenOutside(page)).toEqual(["authored=false"]);
});

// ---------------------------------------------------------------- POPOVER-115 (frozen amendment A-8: close on scroll)

test("POPOVER-115 a document scroll closes a non-modal popup with a scroll request", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE);
  await placed(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => window.scrollTo(0, 50));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "scroll"]]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("POPOVER-115 a scroll container around the trigger closes the child but not the parent", async () => {
  const page = await mount(NESTED().replace('<ui-popover id="child-root"', '<canvas width="10" height="100"></canvas><br><ui-popover id="child-root"').replace("</ui-popover></div></ui-popover>", '</ui-popover><br><canvas width="10" height="1600"></canvas></div></ui-popover>'));
  await openNested(page);
  await settled(page);
  await page.evaluate(() => { document.querySelector("#parent").scrollTop = 30; });
  await expectOpen(page, false, "#child");
  await expectOpen(page, true, "#parent");
  expect(await requests(page, 1)).toEqual([[true, "trigger"], [false, "scroll"]]);
  expect(await requests(page, 0)).toEqual([[true, "trigger"]]);
});

test("POPOVER-115 scrolling inside the popup itself does not close it", async () => {
  const page = await mount(popover({ content: '<canvas width="100" height="1500" aria-label="Tall"></canvas>' }));
  await open(page);
  await settled(page);
  await page.evaluate(() => { document.querySelector("#details").scrollTop = 60; });
  await frame(2);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
});

test("POPOVER-115 a scroll right after a viewport resize is ignored until the quiet period passes", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE);
  suite.trackHostCleanup(() => page.setViewportSize({ width: 1280, height: 800 }));
  suite.trackHostCleanup(() => page.evaluate(() => { window.removeEventListener("resize", window.__count); window.visualViewport?.removeEventListener("resize", window.__count); delete window.__count; delete window.__resized; }));
  await placed(page);
  // Wait until both the window and the visual viewport have reported the resize, so no later event restarts the quiet period.
  await page.evaluate(() => { window.__resized = 0; window.__count = () => { window.__resized += 1; }; window.addEventListener("resize", window.__count); window.visualViewport?.addEventListener("resize", window.__count); });
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect.poll(() => page.evaluate(() => window.__resized)).toBeGreaterThanOrEqual(await page.evaluate(() => (window.visualViewport ? 2 : 1)));
  await page.evaluate(() => window.scrollTo(0, 40));
  await frame(2);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await suite.advance(600);
  await page.evaluate(() => window.scrollTo(0, 80));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "scroll"]]);
});

test("POPOVER-115 a controlled host can refuse a scroll dismissal", async () => {
  const page = await mount(MIDDLE + popover() + TALL_PAGE, controlled, true);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => window.scrollTo(0, 50));
  await expect.poll(() => requests(page)).toEqual([[false, "scroll"]]);
  await frame();
  await expectOpen(page, true);
});

test("POPOVER-115 a managed non-modal popup also closes on scroll", async () => {
  const page = await mount(MIDDLE + popover({ root: "non-modal" }) + TALL_PAGE);
  await placed(page);
  await page.evaluate(() => window.scrollTo(0, 50));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "scroll"]]);
});

// ---------------------------------------------------------------- POPOVER-116 (orchestrator addition, decision D-050)

test("POPOVER-116 triggerAttributes false leaves the trigger to its owner and restores earlier writes", async () => {
  const page = await mount(popover());
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  await page.evaluate(() => {
    const element = document.querySelector("ui-popover");
    element.querySelector('[data-ui-part="trigger"]').setAttribute("disabled", "");
    element.options = { triggerAttributes: false, triggerAction: "none" };
  });
  await expect(trigger(page)).not.toHaveAttribute("aria-expanded", /.*/);
  await expect(trigger(page)).not.toHaveAttribute("aria-controls", /.*/);
  await expect(trigger(page)).not.toHaveAttribute("popovertarget", /.*/);
  await expect(trigger(page)).toHaveAttribute("disabled", "");
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expectOpen(page, true);
  await expect(trigger(page)).not.toHaveAttribute("aria-expanded", /.*/);
  await page.evaluate(() => document.querySelector("ui-popover").hide());
  await expectOpen(page, false);
});

// ---------------------------------------------------------------- POPOVER-117 (orchestrator addition, decision D-060)

test("POPOVER-117 an explicit triggerElement replaces the trigger part and is fixed per attachment", async () => {
  await mountRaw(`<div id="host"><input id="anchor" aria-label="Search"><div id="pop" data-ui-part="popup" popover>Results</div></div>`);
  const page = suite.page;
  const result = await page.evaluate(async () => {
    const { attachPopover } = await import("/build/behaviours/popover.js");
    const host = document.getElementById("host");
    const input = document.getElementById("anchor");
    const handle = attachPopover(host, { triggerElement: input, triggerAction: "none", triggerAttributes: false });
    handle.show();
    const open = document.getElementById("pop").matches(":popover-open");
    let error = "";
    try {
      handle.update({ triggerElement: null, triggerAction: "none", triggerAttributes: false });
    } catch (caught) {
      error = caught.message;
    }
    let toggleError = "";
    try {
      const other = document.createElement("div");
      other.innerHTML = '<span id="t2">x</span><div id="p2" data-ui-part="popup" popover>y</div>';
      host.after(other);
      attachPopover(other, { triggerElement: other.querySelector("#t2") });
    } catch (caught) {
      toggleError = caught.message;
    }
    handle.hide();
    handle.destroy();
    document.getElementById("p2")?.parentElement.remove();
    return { open, error, toggleError };
  });
  expect(result).toEqual({
    open: true,
    error: "popover triggerElement is fixed per attachment",
    toggleError: 'The popover trigger must be a native button when triggerAction is "toggle"',
  });
});
