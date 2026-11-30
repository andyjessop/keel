// Tooltip family conformance. Contract: docs/implementation/contracts/tooltip.md
// (revision 1). Plain JavaScript, one file-owned page, no authored CSS. Time is
// the controlled clock; hover is real mouse movement; Tab is real keyboard input.
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const ENTRY = "/build/elements/tooltip.js";
const BEHAVIOUR = "/build/behaviours/tooltip.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-tooltip"],
  controlledClock: true,
  contextOptions: { hasTouch: true },
  verifyReleased: expectReleased,
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    { selector: '[data-ui-part="arrow"]', properties: ["position", "top", "right", "bottom", "left"] },
    // A modal ui-dialog around a tooltip prevents document scrolling while open (the dialog's own writes).
    { selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] },
  ],
});

// ---------------------------------------------------------------- fixtures

const BEFORE = '<input id="before" type="text" aria-label="before">';
/** One tooltip. Ids are `t<n>` (trigger), `tip<n>` (popup). Attribute strings extend each part. */
function tip({ n = 1, label = "Copy", text = "Copy the reference", root = "", trigger = "", popup = "", arrow = false, content = null } = {}) {
  const a = arrow ? '<canvas data-ui-part="arrow" width="8" height="8"></canvas>' : "";
  return `<ui-tooltip ${root}><button type="button" id="t${n}" data-ui-part="trigger" tabindex="0" ${trigger}>${label}</button><div id="tip${n}" data-ui-part="popup" ${popup}>${content ?? text}${a}</div></ui-tooltip>`;
}
const one = (opts) => BEFORE + tip(opts);
const two = (a, b) => BEFORE + tip({ n: 1, ...a }) + " " + tip({ n: 2, label: "Paste", text: "Paste it", ...b });
/** Native spacers placing what follows near the middle of the 1280x800 viewport. */
const MIDDLE = '<canvas width="1" height="300"></canvas><br><canvas width="560" height="1"></canvas>';

/** Record `ui-open-request` and `ui-open-change` on every tooltip, before connection. */
function installLog(root) {
  for (const element of root.querySelectorAll("ui-tooltip")) {
    element.__log = [];
    element.addEventListener("ui-open-request", (event) => {
      if (event.target !== element) return;
      element.__log.push({ name: "request", value: event.detail.value, reason: event.detail.reason, eventType: event.detail.originalEvent?.type, cancelable: event.cancelable });
    });
    element.addEventListener("ui-open-change", (event) => {
      if (event.target !== element) return;
      element.__log.push({ name: "change", open: event.detail.open });
    });
  }
}

async function mount(html, init, argument) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init, argument);
  });
  const page = suite.page;
  for (const element of await page.locator("ui-tooltip").all()) await expect(element).toHaveAttribute("data-ui-ready", "true");
  return page;
}
async function mountRaw(html, init) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init);
  });
  return suite.page;
}

const log = (page, index = 0) => page.evaluate((i) => document.querySelectorAll("ui-tooltip")[i].__log, index);
const changes = async (page, index = 0) => (await log(page, index)).filter((e) => e.name === "change").map((e) => e.open);
const requests = async (page, index = 0) => (await log(page, index)).filter((e) => e.name === "request").map((e) => [e.value, e.reason]);
const isOpen = (page, n = 1) => page.evaluate((i) => document.getElementById(`tip${i}`).matches(":popover-open"), n);
const expectOpen = async (page, open, n = 1) => { await expect.poll(() => isOpen(page, n)).toBe(open); };
const active = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.localName);
const attr = (page, selector, name) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [selector, name]);
const centre = async (page, selector) => {
  const box = await page.locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** Real mouse movement onto the centre of `selector` (two steps, so a pointermove follows the enter). */
async function hover(page, selector = "#t1") {
  const { x, y } = await centre(page, selector);
  await page.mouse.move(x - 3, y, { steps: 2 });
  await page.mouse.move(x, y, { steps: 2 });
}
const AWAY = { x: 1200, y: 760 };
const leave = (page) => page.mouse.move(AWAY.x, AWAY.y, { steps: 2 });
/** Tab from #before to the trigger. */
async function tabTo(page) {
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("t1");
}
const advance = (n) => suite.advance(n);
/** A real rendering opportunity (observers run), then two fake frames for batched measurements. */
const rendered = (page) => page.evaluate(() => new Promise((resolve) => {
  const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); });
  observer.observe(document.documentElement);
}));
const settled = async (page) => { await rendered(page); await advance(32); await rendered(page); await advance(32); };
const options = (page, value, selector = "ui-tooltip") => page.evaluate(([s, v]) => { document.querySelector(s).options = v; }, [selector, value]);
const settleOpen = async (page, n = 1) => { await advance(0); await expectOpen(page, true, n); };

test.afterEach(async () => {
  await suite.page.evaluate(() => window.scrollTo(0, 0));
  await suite.page.mouse.move(AWAY.x, AWAY.y);
});

// ---------------------------------------------------------------- TOOLTIP-001

test("TOOLTIP-001 keyboard focus opens at once", async () => {
  const page = await mount(one());
  await tabTo(page);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([[true, "focus"]]);
  expect(await active(page)).toBe("t1");
});

test("TOOLTIP-001 hover opens after the default delay", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await advance(1);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  expect((await log(page)).find((e) => e.name === "request").eventType).toBe("pointerenter");
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-001 pen hover opens after the delay (simulation)", async () => {
  const page = await mount(one());
  // Trusted pen input cannot be generated (G-01): a synthetic pen pointerenter.
  await page.evaluate(() => document.getElementById("t1").dispatchEvent(new PointerEvent("pointerenter", { pointerType: "pen", bubbles: false })));
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

/** Set `.options` on the first tooltip before connection. */
const withOptions = (opts) => [(root, value) => { root.querySelector("ui-tooltip").options = value; }, opts];
const mountWith = (html, opts) => mount(html, ...withOptions(opts));

for (const delay of [0, 120, 1500]) {
  test(`TOOLTIP-001 explicit delay of ${delay}`, async () => {
    const page = await mountWith(one(), { delay });
    await hover(page);
    if (delay === 0) {
      await expectOpen(page, true);
      return;
    }
    await advance(delay - 1);
    await expectOpen(page, false);
    await advance(1);
    await expectOpen(page, true);
  });
}

for (const [name, opts] of [["delay", { delay: 100, hoverDelay: 250 }], ["hoverDelay", { hoverDelay: 250 }]]) {
  test(`TOOLTIP-001 ${name === "delay" ? "delay overrides hoverDelay" : "hoverDelay is an alias"}`, async () => {
    const page = await mountWith(one(), opts);
    const wanted = opts.delay ?? opts.hoverDelay;
    await hover(page);
    await advance(wanted - 1);
    await expectOpen(page, false);
    await advance(1);
    await expectOpen(page, true);
  });
}

test("TOOLTIP-001 pointer departure closes after the default grace", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await leave(page);
  await advance(99);
  await expectOpen(page, true);
  await advance(1);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"], [false, "leave"]]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

for (const [name, opts, grace] of [["closeDelay 0", { closeDelay: 0 }, 0], ["closeDelay 400", { closeDelay: 400 }, 400], ["leaveDelay 400", { leaveDelay: 400 }, 400]]) {
  test(`TOOLTIP-001 explicit ${name}`, async () => {
    const page = await mountWith(one(), { delay: 0, ...opts });
    await hover(page);
    await expectOpen(page, true);
    await leave(page);
    if (grace > 0) {
      await advance(grace - 1);
      await expectOpen(page, true);
      await advance(1);
    }
    await expectOpen(page, false);
  });
}

test("TOOLTIP-001 blur closes without grace", async () => {
  const page = await mount(one());
  await tabTo(page);
  await expectOpen(page, true);
  // Focus moves away without a key press on the trigger (a Tab keydown would be a press).
  await page.locator("#before").focus();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "focus"], [false, "blur"]]);
});

test("TOOLTIP-001 delay and close-delay attributes", async () => {
  const page = await mount(one({ root: 'delay="300" close-delay="50"' }));
  await hover(page);
  await advance(299);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  await leave(page);
  await advance(50);
  await expectOpen(page, false);
  await advance(600); // let the warm-up cool-down end
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("delay", "800"));
  await hover(page);
  await advance(799);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- TOOLTIP-002

test("TOOLTIP-002 focus-only mode ignores hover", async () => {
  const page = await mountWith(one(), { trigger: "focus" });
  await hover(page);
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-002 focus-only mode opens on focus", async () => {
  const page = await mountWith(one(), { trigger: "focus" });
  await tabTo(page);
  await expectOpen(page, true);
});

test("TOOLTIP-002 pointer press closes and suppresses", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await pointerPress(page, page.locator("#t1"));
  await expectOpen(page, false);
  await advance(5000);
  await expectOpen(page, false);
  expect((await requests(page)).at(-1)).toEqual([false, "press"]);
});

test("TOOLTIP-002 suppression ends when the hover ends", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await pointerPress(page, page.locator("#t1"));
  await expectOpen(page, false);
  await leave(page);
  await advance(600); // past the warm-up cool-down, so the full delay applies
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

for (const key of ["Enter", "a"]) {
  test(`TOOLTIP-002 key ${key} on the trigger closes`, async () => {
    const page = await mount(one());
    await tabTo(page);
    await expectOpen(page, true);
    await page.keyboard.press(key);
    await expectOpen(page, false);
    expect((await requests(page)).at(-1)).toEqual([false, "press"]);
  });
}

test("TOOLTIP-002 shouldCloseOnPress false keeps it open (pointer)", async () => {
  const page = await mountWith(one(), { shouldCloseOnPress: false });
  await hover(page);
  await advance(500);
  await pointerPress(page, page.locator("#t1"));
  await advance(10);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
});

test("TOOLTIP-002 shouldCloseOnPress false keeps it open (key)", async () => {
  const page = await mountWith(one(), { shouldCloseOnPress: false });
  await tabTo(page);
  await page.keyboard.press("Enter");
  await advance(10);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "focus"]]);
});

test("TOOLTIP-002 press while waiting cancels the pending open", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(300);
  await pointerPress(page, page.locator("#t1"));
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-002 disabled ignores hover", async () => {
  const page = await mount(one({ root: "disabled" }));
  await hover(page);
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-002 disabled ignores focus", async () => {
  const page = await mount(one({ root: "disabled" }));
  await tabTo(page);
  await advance(10);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-002 disabling while waiting cancels the intent", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(300);
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("disabled", ""));
  await advance(5000);
  await expectOpen(page, false);
});

test("TOOLTIP-002 disabling an open tooltip closes it and re-enabling does not reopen", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("disabled", ""));
  await expectOpen(page, false);
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-state", "disabled");
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await page.evaluate(() => document.querySelector("ui-tooltip").removeAttribute("disabled"));
  await advance(5000);
  await expectOpen(page, false);
  await leave(page);
  await advance(10);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- TOOLTIP-003

const synthetic = (page, type, init, selector = "#t1") =>
  page.evaluate(([s, t, i]) => document.querySelector(s).dispatchEvent(new PointerEvent(t, { bubbles: t !== "pointerenter" && t !== "pointerleave", cancelable: true, ...i })), [selector, type, init]);

test("TOOLTIP-003 a real tap does not open a tooltip", async () => {
  const page = await mount(one());
  if (test.info().project.name === "firefox") {
    // G-02: no trusted touch in Firefox; the same outcome through the simulation.
    await synthetic(page, "pointerenter", { pointerType: "touch" });
    await synthetic(page, "pointerdown", { pointerType: "touch" });
  } else {
    const { x, y } = await centre(page, "#t1");
    await page.touchscreen.tap(x, y);
  }
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-003 a touch hover event is ignored (simulation)", async () => {
  const page = await mount(one());
  await synthetic(page, "pointerenter", { pointerType: "touch" });
  await synthetic(page, "pointermove", { pointerType: "touch" });
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("TOOLTIP-003 a touch scroll gesture leaves no state behind (simulation)", async () => {
  const page = await mount(one());
  await synthetic(page, "pointerenter", { pointerType: "touch" });
  await synthetic(page, "pointercancel", { pointerType: "touch" });
  await synthetic(page, "pointerleave", { pointerType: "touch" });
  await advance(5000);
  await expectOpen(page, false);
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-003 a touch press closes an open tooltip (simulation)", async () => {
  const page = await mount(one());
  await tabTo(page);
  await expectOpen(page, true);
  await synthetic(page, "pointerdown", { pointerType: "touch" });
  await expectOpen(page, false);
  expect((await requests(page)).at(-1)).toEqual([false, "press"]);
});

// ---------------------------------------------------------------- TOOLTIP-004

const popupCentre = (page, n = 1) => centre(page, `#tip${n}`);

test("TOOLTIP-004 transit to the tooltip keeps it open without repeated notifications", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  const target = await popupCentre(page);
  await page.mouse.move(target.x, target.y, { steps: 12 });
  await advance(50);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-004 resting on the tooltip holds it open and leaving closes it once", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  const target = await popupCentre(page);
  await page.mouse.move(target.x, target.y, { steps: 12 });
  await advance(5000);
  await expectOpen(page, true);
  await leave(page);
  await advance(100);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"], [false, "leave"]]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("TOOLTIP-004 re-entry cancels the departure timer", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await leave(page);
  await advance(60);
  await hover(page);
  await advance(5000);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-004 pointer departure does not close while keyboard focus remains", async () => {
  const page = await mount(one());
  await tabTo(page);
  await expectOpen(page, true);
  await hover(page);
  await leave(page);
  await advance(5000);
  await expectOpen(page, true);
  await page.locator("#before").focus();
  await expectOpen(page, false);
});

test("TOOLTIP-004 focus-only mode ignores popup hover", async () => {
  const page = await mountWith(one(), { trigger: "focus" });
  await tabTo(page);
  await expectOpen(page, true);
  const target = await popupCentre(page);
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.locator("#before").focus();
  await expectOpen(page, false);
});

test("TOOLTIP-004 repeated enter and leave opens once", async () => {
  const page = await mount(one());
  for (let i = 0; i < 3; i++) {
    await hover(page);
    await advance(100);
    await leave(page);
    await advance(10);
  }
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
});

test("TOOLTIP-004 a hovered popup that hides leaves no hover state", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  const target = await popupCentre(page);
  await page.mouse.move(target.x, target.y, { steps: 8 });
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await leave(page);
  await advance(600);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- TOOLTIP-005

/** Record whether the Escape keydown was default-prevented, in registration order after the tooltip's own listener. */
const watchEscape = (page) =>
  page.evaluate(() => {
    window.__escape = [];
    const listener = (event) => { if (event.key === "Escape") window.__escape.push(event.defaultPrevented); };
    document.addEventListener("keydown", listener, true);
    window.__escapeStop = () => document.removeEventListener("keydown", listener, true);
  });
const cleanEscape = (page) => suite.trackHostCleanup(() => page.evaluate(() => { window.__escapeStop?.(); delete window.__escape; delete window.__escapeStop; }));

test("TOOLTIP-005 Escape closes the tooltip", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await watchEscape(page);
  cleanEscape(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"], [false, "escape"]]);
  expect(await page.evaluate(() => window.__escape)).toEqual([true]);
});

test("TOOLTIP-005 hover does not reopen after Escape", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.keyboard.press("Escape");
  const { x, y } = await centre(page, "#t1");
  await page.mouse.move(x + 4, y, { steps: 3 });
  await page.mouse.move(x - 4, y, { steps: 3 });
  await advance(5000);
  await expectOpen(page, false);
});

test("TOOLTIP-005 suppression ends with the initiating hover", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.keyboard.press("Escape");
  await leave(page);
  await advance(600);
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-005 suppression ends with the initiating focus", async () => {
  const page = await mount(one());
  await tabTo(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await advance(5000);
  await expectOpen(page, false);
  await page.locator("#before").focus();
  await page.locator("#before").press("Shift+Tab").catch(() => undefined);
  await tabTo(page);
  await expectOpen(page, true);
});

test("TOOLTIP-005 a new initiator clears suppression", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await tabTo(page);
  await expectOpen(page, true);
});

test("TOOLTIP-005 Escape leaves a native modal dialog open", async () => {
  const page = await mount(`<dialog id="dlg"><input id="first" type="text" autofocus aria-label="first">${tip()}</dialog>`);
  await page.evaluate(() => {
    window.__cancels = 0;
    document.getElementById("dlg").addEventListener("cancel", () => { window.__cancels++; });
    document.getElementById("dlg").showModal();
  });
  suite.trackHostCleanup(() => page.evaluate(() => { document.getElementById("dlg")?.close(); delete window.__cancels; }));
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await page.evaluate(() => [document.getElementById("dlg").open, window.__cancels])).toEqual([true, 0]);
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.getElementById("dlg").open)).toBe(false);
});

test("TOOLTIP-005 Escape leaves a ui-dialog open", async () => {
  await suite.page.evaluate(() => import("/build/elements/dialog.js"));
  const page = await mount(`<ui-dialog id="host" default-open><dialog data-ui-part="dialog" aria-label="D"><input id="first" type="text" autofocus aria-label="first">${tip()}</dialog></ui-dialog>`);
  await expect.poll(() => page.evaluate(() => document.querySelector("dialog").open)).toBe(true);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await page.evaluate(() => document.querySelector("dialog").open)).toBe(true);
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.querySelector("dialog").open)).toBe(false);
});

test("TOOLTIP-005 Escape is not consumed while nothing is visible", async () => {
  const page = await mount(`<dialog id="dlg"><input id="first" type="text" autofocus aria-label="first">${tip()}</dialog>`);
  await page.evaluate(() => document.getElementById("dlg").showModal());
  suite.trackHostCleanup(() => page.evaluate(() => document.getElementById("dlg")?.close()));
  await hover(page);
  await advance(100);
  await expectOpen(page, false);
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.getElementById("dlg").open)).toBe(false);
});

test("TOOLTIP-005 composing Escape is ignored (simulation)", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  const prevented = await page.evaluate(() => {
    const event = new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- TOOLTIP-006

const described = (page) => attr(page, "#t1", "aria-describedby");
const withDescribed = (value) => [(root, v) => root.querySelector("#t1").setAttribute("aria-describedby", v), value];

test("TOOLTIP-006 existing tokens are kept and the id added once", async () => {
  const page = await mount(one(), ...withDescribed("hint help"));
  expect(await described(page)).toBe("hint help tip1");
  await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); el.options = { delay: 10 }; el.refresh(); });
  expect(await described(page)).toBe("hint help tip1");
});

test("TOOLTIP-006 an absent attribute is removed on destroy", async () => {
  const page = await mount(one());
  expect(await described(page)).toBe("tip1");
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const t = document.getElementById("t1"); el.remove(); const value = t.getAttribute("aria-describedby"); document.getElementById("fixture").append(el); return value; });
  expect(after).toBeNull();
});

test("TOOLTIP-006 a pre-existing tooltip token is not removed", async () => {
  const page = await mount(one(), ...withDescribed("tip1"));
  expect(await described(page)).toBe("tip1");
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const t = document.getElementById("t1"); el.remove(); const value = t.getAttribute("aria-describedby"); document.getElementById("fixture").append(el); return value; });
  expect(after).toBe("tip1");
});

test("TOOLTIP-006 destroy removes only its own token", async () => {
  const page = await mount(one(), ...withDescribed("hint"));
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const t = document.getElementById("t1"); t.setAttribute("aria-describedby", `${t.getAttribute("aria-describedby")} extra`); el.remove(); const value = t.getAttribute("aria-describedby"); document.getElementById("fixture").append(el); return value; });
  expect(after).toBe("hint extra");
});

test("TOOLTIP-006 a host rewrite that drops the token is repaired", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.getElementById("t1").setAttribute("aria-describedby", "other"));
  await advance(0);
  await expect.poll(() => described(page)).toBe("other tip1");
});

test("TOOLTIP-006 a changed popup id replaces its token", async () => {
  const page = await mount(one(), ...withDescribed("hint"));
  await page.evaluate(() => { document.getElementById("tip1").id = "renamed"; });
  await advance(0);
  await expect.poll(() => described(page)).toBe("hint renamed");
});

test("TOOLTIP-006 the tooltip describes and never names the trigger", async () => {
  const page = await mount(one() + tip({ n: 2, label: "", trigger: 'aria-label="Paste"', text: "Paste it" }));
  await expect(page.getByRole("button", { name: "Copy" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Paste" })).toHaveCount(1);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await expect(page.getByRole("button", { name: "Copy" })).toHaveAccessibleDescription("Copy the reference");
  for (const name of ["aria-label", "aria-labelledby", "aria-description"]) expect(await attr(page, "#t1", name)).toBeNull();
  await expect(page.getByRole("button", { name: "Paste" })).toHaveAttribute("aria-label", "Paste");
});

test("TOOLTIP-006 a nameless trigger stays nameless", async () => {
  const page = await mount(one({ label: "" }));
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await expect(page.locator("#t1")).toHaveAccessibleName("");
  for (const name of ["aria-label", "aria-labelledby"]) expect(await attr(page, "#t1", name)).toBeNull();
});

// ---------------------------------------------------------------- TOOLTIP-007

const DIRECT_ROOT = (content = "text") =>
  `<div id="r"><button type="button" id="t1" data-ui-part="trigger" tabindex="0">Copy</button><div id="tip1" data-ui-part="popup">${content}</div></div>`;
const FOCUSABLE_CONTENT = {
  button: "<button>x</button>",
  link: '<a href="#x">x</a>',
  input: "<input>",
  textarea: "<textarea></textarea>",
  tabindex: '<span tabindex="-1">x</span>',
  contenteditable: '<span contenteditable="true">x</span>',
};
for (const [name, content] of Object.entries(FOCUSABLE_CONTENT)) {
  test(`TOOLTIP-007 interactive popup content is rejected (${name})`, async () => {
    const page = await mountRaw(DIRECT_ROOT(content));
    const result = await page.evaluate(async ([url]) => {
      const { attachTooltip } = await import(url);
      const root = document.getElementById("r");
      try { attachTooltip(root); return { threw: null }; } catch (error) { return { threw: error.message, root: root.hasAttribute("data-ui-root"), described: document.getElementById("t1").hasAttribute("aria-describedby"), role: document.getElementById("tip1").hasAttribute("role") }; }
    }, [BEHAVIOUR]);
    expect(result).toEqual({ threw: "Tooltip content must be non-interactive text", root: false, described: false, role: false });
  });
}

test("TOOLTIP-007 the element reports focusable content and stays unready", async () => {
  const page = await mountRaw(one({ content: "<button>x</button>" }));
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/non-interactive text/)).toHaveLength(1);
  expect(await described(page)).toBeNull();
});

test("TOOLTIP-007 content gained after attachment is rejected and recoverable", async () => {
  const page = await mount(one());
  await page.evaluate(() => { const b = document.createElement("button"); b.id = "extra"; b.textContent = "x"; document.getElementById("tip1").append(b); });
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/non-interactive text/)).length).toBeGreaterThan(0);
  await page.evaluate(() => document.getElementById("extra").remove());
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
});

test("TOOLTIP-007 inline text content is allowed", async () => {
  const page = await mount(one({ arrow: true, content: "Press <kbd>Ctrl</kbd> <em>and</em> <span>C</span>" }));
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expect(page.getByRole("tooltip")).toContainText("Press Ctrl and C");
});

test("TOOLTIP-007 no tooltip interaction moves focus", async () => {
  const page = await mount(one() + '<input id="after" type="text" aria-label="after">');
  const seen = [];
  const start = await active(page);
  await hover(page); await advance(500); seen.push(await active(page));
  await page.keyboard.press("Escape"); seen.push(await active(page));
  await leave(page);
  await tabTo(page); seen.push(await active(page));
  await page.locator("#t1").evaluate((el) => el.blur()); seen.push(await active(page));
  expect(seen).toEqual([start, start, "t1", "body"]);
  await tabTo(page);
  await page.keyboard.press("Tab");
  expect(await active(page)).toBe("after");
});

// ---------------------------------------------------------------- TOOLTIP-008

test("TOOLTIP-008 a removed waiting timer cannot open a replacement", async () => {
  const page = await mount(one());
  const before = await lateCallbacks(page);
  await hover(page);
  await advance(300);
  await suite.unmount();
  await advance(5000);
  expect(await lateCallbacks(page)).toBe(before);
  // The replacement sits elsewhere, so the resting pointer is not over its trigger.
  await mount(BEFORE + MIDDLE + tip());
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-008 a removed grace timer cannot close a replacement", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await leave(page);
  await advance(50);
  await suite.unmount();
  await mount(one());
  await tabTo(page);
  await advance(5000);
  await expectOpen(page, true);
});

test("TOOLTIP-008 reconnecting discards pending timers", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(300);
  await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); el.remove(); document.getElementById("fixture").append(el); });
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
  // The old timer would have fired 200 ms from now. Firefox re-dispatches the pointer events for a resting
  // pointer after the reconnect, which is a genuine new hover with its own full delay, so stop short of it.
  await advance(400);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

for (const defaultOpen of [false, true]) {
  test(`TOOLTIP-008 reconnecting resets visibility and flags (default-open ${defaultOpen})`, async () => {
    const page = await mount(one({ root: defaultOpen ? "default-open" : "" }));
    if (!defaultOpen) { await hover(page); await advance(500); }
    await expectOpen(page, true);
    await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); el.remove(); document.getElementById("fixture").append(el); });
    await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
    await expectOpen(page, defaultOpen);
  });
}

test("TOOLTIP-008 a destroyed handle's timers and commands are inert", async () => {
  const page = await mountRaw(DIRECT_ROOT());
  await page.evaluate(async ([url]) => {
    const { attachTooltip } = await import(url);
    const handle = attachTooltip(document.getElementById("r"));
    window.__handle = handle;
  }, [BEHAVIOUR]);
  const { x, y } = await centre(page, "#t1");
  await page.mouse.move(x - 3, y, { steps: 2 });
  await page.mouse.move(x, y, { steps: 2 });
  await advance(300);
  await page.evaluate(() => { window.__handle.destroy(); });
  await advance(5000);
  await page.evaluate(() => { window.__handle.show(); });
  await expectOpen(page, false);
  await page.evaluate(() => { delete window.__handle; });
});

for (const order of ["leave first", "timer first"]) {
  test(`TOOLTIP-008 leave and open-timer race (${order})`, async () => {
    const page = await mount(one());
    await hover(page);
    if (order === "leave first") {
      await advance(499);
      await leave(page);
      await advance(1);
      await expectOpen(page, false);
      expect(await requests(page)).toEqual([]);
    } else {
      await advance(500);
      await leave(page);
      await advance(100);
      await expectOpen(page, false);
      expect(await requests(page)).toEqual([[true, "hover"], [false, "leave"]]);
    }
  });
}

// ---------------------------------------------------------------- TOOLTIP-009

const wait = async () => { await advance(600); };
async function openAndClose(page, n = 1, selector = `#t${n}`) {
  await hover(page, selector);
  await advance(500);
  await expectOpen(page, true, n);
  await leave(page);
  await advance(100);
  await expectOpen(page, false, n);
}

test("TOOLTIP-009 the second tooltip opens at once while warm", async () => {
  const page = await mount(two());
  await openAndClose(page, 1);
  await hover(page, "#t2");
  await expectOpen(page, true, 2);
  expect(await requests(page, 1)).toEqual([[true, "hover"]]);
});

for (const gap of [499, 500]) {
  test(`TOOLTIP-009 the cool-down ends at ${gap} ms`, async () => {
    const page = await mount(two());
    await openAndClose(page, 1);
    await advance(gap);
    await hover(page, "#t2");
    if (gap === 499) {
      await expectOpen(page, true, 2);
    } else {
      await expectOpen(page, false, 2);
      await advance(499);
      await expectOpen(page, false, 2);
      await advance(1);
      await expectOpen(page, true, 2);
    }
  });
}

test("TOOLTIP-009 the cool-down follows a long closeDelay", async () => {
  const page = await mount(two({ root: 'close-delay="900"' }));
  await hover(page, "#t1");
  await advance(500);
  await leave(page);
  await advance(900);
  await expectOpen(page, false, 1);
  await advance(899);
  await hover(page, "#t2");
  await expectOpen(page, true, 2);
  await openClose2(page);
  async function openClose2(p) { await leave(p); await advance(100); }
  await advance(900);
  await hover(page, "#t2");
  await advance(499);
  await expectOpen(page, false, 2);
});

test("TOOLTIP-009 another tooltip's interaction yields the visible one", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(500);
  await expectOpen(page, true, 1);
  await hover(page, "#t2");
  await expectOpen(page, true, 2);
  await expectOpen(page, false, 1);
  expect(await requests(page, 0)).toEqual([[true, "hover"]]);
  await expect.poll(() => changes(page, 0)).toEqual([true, false]);
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="popup"]')].filter((p) => p.matches(":popover-open")).length)).toBe(1);
});

test("TOOLTIP-009 keyboard focus on another tooltip yields the visible one", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(500);
  await page.keyboard.press("Shift");
  await page.locator("#t2").focus();
  await expectOpen(page, true, 2);
  await expectOpen(page, false, 1);
});

test("TOOLTIP-009 warmup false opts a tooltip out", async () => {
  const page = await mount(two({}, {}), (root) => { root.querySelectorAll("ui-tooltip")[1].options = { warmup: false }; });
  await hover(page, "#t1");
  await advance(500);
  await hover(page, "#t2");
  await advance(100);
  expect(await requests(page, 0)).toEqual([[true, "hover"], [false, "leave"]]);
  await advance(1000);
  await hover(page, "#t1");
  await leave(page);
  await advance(100);
  await advance(10);
  await hover(page, "#t2");
  await advance(499);
  await expectOpen(page, false, 2);
  await advance(1);
  await expectOpen(page, true, 2);
});

test("TOOLTIP-009 controlled tooltips do not take part", async () => {
  const page = await mount(two(), (root) => { root.querySelectorAll("ui-tooltip")[1].options = { open: false }; });
  await tabTo(page);
  await expectOpen(page, true, 1);
  await hover(page, "#t2");
  await advance(500);
  expect(await requests(page, 1)).toEqual([[true, "hover"]]);
  await expectOpen(page, true, 1);
});

test("TOOLTIP-009 the shared service is released with its last member", async () => {
  const page = await mount(two());
  await openAndClose(page, 1);
  const held = await readResources(page);
  expect(held.detail["warmup:services"]).toBe(1);
  expect(held.detail["warmup:timers"]).toBe(1);
  await suite.unmount();
  const after = await readResources(page);
  expect(after.totals.services).toBe(0);
  expect(after.totals.timers).toBe(0);
  expect(after.detail["warmup:services"]).toBeUndefined();
});

test("TOOLTIP-009 warm-up is per document", async () => {
  const page = await mount(`${two()}<iframe id="frame" src="/harness.html" width="500" height="200"></iframe>`);
  await expect.poll(() => page.frames().length).toBe(2);
  const frame = page.frames().find((f) => f !== page.mainFrame());
  await expect.poll(() => frame.evaluate(() => !!document.getElementById("fixture"))).toBe(true);
  await frame.evaluate(async () => {
    await import("/build/elements/tooltip.js");
    document.getElementById("fixture").innerHTML = '<ui-tooltip><button type="button" id="ft" data-ui-part="trigger" tabindex="0">Frame</button><div id="ftip" data-ui-part="popup">in frame</div></ui-tooltip>';
  });
  await openAndClose(page, 1);
  const box = await frame.locator("#ft").boundingBox();
  await page.mouse.move(box.x + box.width / 2 - 3, box.y + box.height / 2, { steps: 2 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  await advance(499);
  expect(await frame.evaluate(() => document.getElementById("ftip").matches(":popover-open"))).toBe(false);
  await advance(1);
  await expect.poll(() => frame.evaluate(() => document.getElementById("ftip").matches(":popover-open"))).toBe(true);
});

// ---------------------------------------------------------------- TOOLTIP-010

const rect = (page, selector) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, selector);
const show = (page) => page.evaluate(() => document.querySelector("ui-tooltip").show());
const placement = (page) => attr(page, "#tip1", "data-ui-placement");
const near = (a, b, tolerance = 1.5) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tolerance);

test("TOOLTIP-010 default placement is bottom start", async () => {
  const page = await mount(BEFORE + MIDDLE + tip());
  await show(page);
  await expectOpen(page, true);
  expect(await placement(page)).toBe("bottom");
  const t = await rect(page, "#t1");
  const p = await rect(page, "#tip1");
  near(p.left, t.left);
  near(p.top - t.bottom, 6);
});

for (const side of ["top", "bottom", "left", "right"]) {
  test(`TOOLTIP-010 placement ${side}`, async () => {
    const page = await mountWith(BEFORE + MIDDLE + tip(), { placement: side });
    await show(page);
    await expectOpen(page, true);
    expect(await placement(page)).toBe(side);
    const t = await rect(page, "#t1");
    const p = await rect(page, "#tip1");
    if (side === "top") { near(t.top - p.bottom, 6); near(p.left + p.width / 2, t.left + t.width / 2); }
    if (side === "bottom") { near(p.top - t.bottom, 6); near(p.left + p.width / 2, t.left + t.width / 2); }
    if (side === "left") { near(t.left - p.right, 6); near(p.top + p.height / 2, t.top + t.height / 2); }
    if (side === "right") { near(p.left - t.right, 6); near(p.top + p.height / 2, t.top + t.height / 2); }
  });
}

for (const offset of [0, 20]) {
  test(`TOOLTIP-010 offset ${offset} sets the gap`, async () => {
    const page = await mountWith(BEFORE + MIDDLE + tip(), { placement: "bottom", offset });
    await show(page);
    await expectOpen(page, true);
    const t = await rect(page, "#t1");
    const p = await rect(page, "#tip1");
    near(p.top - t.bottom, offset);
  });
}

test("TOOLTIP-010 flips by default", async () => {
  const page = await mountWith(one(), { placement: "top" });
  await show(page);
  await expectOpen(page, true);
  expect(await placement(page)).toBe("bottom");
});

test("TOOLTIP-010 shouldFlip false keeps the requested side", async () => {
  const page = await mountWith(one(), { placement: "top", shouldFlip: false });
  await show(page);
  await expectOpen(page, true);
  expect(await placement(page)).toBe("top");
});

test("TOOLTIP-010 the arrow follows the placement", async () => {
  const page = await mountWith(BEFORE + MIDDLE + tip({ arrow: true }), { placement: "top" });
  await show(page);
  await expectOpen(page, true);
  const arrow = await page.evaluate(() => { const a = document.querySelector('[data-ui-part="arrow"]'); return { position: a.style.position, top: a.style.top, left: a.style.left, transform: a.style.transform, placement: a.getAttribute("data-ui-placement"), hidden: a.getAttribute("aria-hidden"), role: a.getAttribute("role") }; });
  expect(arrow).toMatchObject({ position: "absolute", top: "100%", transform: "", placement: "top", hidden: "true", role: "presentation" });
  expect(arrow.left).toMatch(/px$/);
});

for (const boundary of [0, 10]) {
  test(`TOOLTIP-010 arrowBoundaryOffset ${boundary} keeps the arrow off the edge`, async () => {
    const page = await mountWith(BEFORE + MIDDLE + tip({ label: "i", text: "A longer description here", arrow: true }), { placement: "bottom start", arrowBoundaryOffset: boundary });
    await show(page);
    await expectOpen(page, true);
    const left = await page.evaluate(() => parseFloat(document.querySelector('[data-ui-part="arrow"]').style.left));
    expect(left).toBeGreaterThanOrEqual(boundary - 0.5);
    if (boundary === 10) expect(left).toBeLessThanOrEqual(boundary + 0.5);
  });
}

test("TOOLTIP-010 logical alignment follows direction", async () => {
  const page = await mountWith(`<div dir="rtl">${BEFORE + MIDDLE + tip({ text: "A fairly long description for the trigger" })}</div>`, { placement: "bottom start" });
  await show(page);
  await expectOpen(page, true);
  const t = await rect(page, "#t1");
  const p = await rect(page, "#tip1");
  near(p.right, t.right);
});

test("TOOLTIP-010 anchor replaces the trigger as the placement target", async () => {
  const page = await mount(BEFORE + MIDDLE + tip() + '<button type="button" id="other">Other target here</button>', (root) => { root.querySelector("ui-tooltip").options = { placement: "bottom", anchor: root.querySelector("#other") }; });
  await show(page);
  await expectOpen(page, true);
  const o = await rect(page, "#other");
  const p = await rect(page, "#tip1");
  near(p.left + p.width / 2, o.left + o.width / 2, 2);
  near(p.top - o.bottom, 6);
});

// ---------------------------------------------------------------- TOOLTIP-011

test("TOOLTIP-011 options assigned before upgrade are recovered", async () => {
  // A reserved, unregistered tag: its parts and an own `options` property exist before the class registers.
  const page = await mountRaw(one().replace(/ui-tooltip/g, "ui-tooltip-up"), (root) => { root.querySelector("ui-tooltip-up").options = { delay: 100 }; });
  await page.evaluate(() => {
    const Base = customElements.get("ui-tooltip");
    customElements.define("ui-tooltip-up", class extends Base {});
  });
  await expect(page.locator("ui-tooltip-up")).toHaveAttribute("data-ui-ready", "true");
  await hover(page);
  await advance(99);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-011 a late popup attaches without error", async () => {
  const page = await mountRaw(`${BEFORE}<ui-tooltip><button type="button" id="t1" data-ui-part="trigger" tabindex="0">Copy</button></ui-tooltip>`);
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => document.querySelector("ui-tooltip").insertAdjacentHTML("beforeend", '<div id="tip1" data-ui-part="popup">late</div>'));
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
});

test("TOOLTIP-011 duplicate parts are reported and recoverable", async () => {
  const page = await mountRaw(one() .replace("</ui-tooltip>", '<div id="dup" data-ui-part="popup">dup</div></ui-tooltip>'));
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/Expected one popup part/)).toHaveLength(1);
  await page.evaluate(() => document.getElementById("dup").remove());
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
});

test("TOOLTIP-011 a complete snapshot reverts omitted options", async () => {
  const page = await mountWith(one(), { delay: 100, trigger: "focus" });
  await options(page, {});
  await hover(page);
  await advance(100);
  await expectOpen(page, false);
  await advance(400);
  await expectOpen(page, true);
});

test("TOOLTIP-011 attribute changes reconcile without duplicate requests", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("disabled", ""));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("TOOLTIP-011 option, attribute and default precedence", async () => {
  const page = await mountWith(one({ root: 'delay="900"' }), { delay: 100 });
  await hover(page);
  await advance(100);
  await expectOpen(page, true);
  await leave(page);
  await advance(700);
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("delay", "700"));
  await hover(page);
  await advance(699);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-011 commands before readiness are inert", async () => {
  const page = await mountRaw(`${BEFORE}<ui-tooltip><button type="button" id="t1" data-ui-part="trigger" tabindex="0">Copy</button></ui-tooltip>`);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await page.evaluate(() => document.querySelector("ui-tooltip").insertAdjacentHTML("beforeend", '<div id="tip1" data-ui-part="popup">late</div>'));
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
  await expectOpen(page, false);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
});

test("TOOLTIP-011 direct attachment and the element share one controller", async () => {
  const page = await mountRaw(BEFORE + DIRECT_ROOT());
  await page.evaluate(async ([url]) => {
    const { attachTooltip } = await import(url);
    window.__handle = attachTooltip(document.getElementById("r"));
  }, [BEHAVIOUR]);
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  await page.evaluate(() => { window.__handle.destroy(); delete window.__handle; });
  await expectOpen(page, false);
});

// ---------------------------------------------------------------- TOOLTIP-012

test("TOOLTIP-012 fixture replacement while open releases silently", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.evaluate(() => { window.__old = document.querySelector("ui-tooltip").__log; });
  await expect.poll(() => changes(page)).toEqual([true]);
  await suite.unmount();
  await advance(10);
  expect(await page.evaluate(() => window.__old.map((e) => e.name + (e.open ?? e.value)))).toEqual(["requesttrue", "changetrue"]);
  await page.evaluate(() => { delete window.__old; });
});

test("TOOLTIP-012 disconnect and reconnect", async () => {
  const page = await mount(one());
  const written = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const popup = document.getElementById("tip1"); const before = [popup.getAttribute("role"), popup.getAttribute("popover")]; el.remove(); const after = [popup.getAttribute("role"), el.hasAttribute("data-ui-root")]; document.getElementById("fixture").append(el); return { before, after }; });
  expect(written).toEqual({ before: ["tooltip", "manual"], after: [null, false] });
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "true");
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
});

test("TOOLTIP-012 duplicate attachment is rejected", async () => {
  const page = await mount(one());
  const message = await page.evaluate(async ([url]) => {
    const { attachTooltip } = await import(url);
    try { attachTooltip(document.querySelector("ui-tooltip")); return null; } catch (error) { return error.message; }
  }, [BEHAVIOUR]);
  expect(message).toBe("tooltip is already attached");
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

test("TOOLTIP-012 an obsolete handle is inert", async () => {
  const page = await mountRaw(DIRECT_ROOT());
  const result = await page.evaluate(async ([url]) => {
    const { attachTooltip } = await import(url);
    const handle = attachTooltip(document.getElementById("r"));
    handle.destroy();
    handle.destroy();
    for (const call of [() => handle.update({ delay: 5 }), () => handle.show(), () => handle.hide(), () => handle.refresh()]) call();
    return document.getElementById("tip1").matches(":popover-open");
  }, [BEHAVIOUR]);
  expect(result).toBe(false);
});

test("TOOLTIP-012 an old handle cannot touch a replacement", async () => {
  const page = await mountRaw(DIRECT_ROOT());
  await page.evaluate(async ([url]) => {
    const { attachTooltip } = await import(url);
    const root = document.getElementById("r");
    const first = attachTooltip(root);
    first.destroy();
    window.__second = attachTooltip(root);
    window.__first = first;
    window.__second.show();
  }, [BEHAVIOUR]);
  await expectOpen(page, true);
  await page.evaluate(() => window.__first.hide());
  await advance(10);
  await expectOpen(page, true);
  await page.evaluate(() => { window.__second.destroy(); delete window.__first; delete window.__second; });
});

test("TOOLTIP-012 the composed popover and root attributes clean up", async () => {
  const page = await mount(one());
  const result = await page.evaluate(async () => {
    const { attachPopover } = await import("/build/behaviours/popover.js");
    const el = document.querySelector("ui-tooltip");
    let message = null;
    try { attachPopover(el); } catch (error) { message = error.message; }
    const attached = el.getAttribute("data-ui-root");
    el.remove();
    const after = el.hasAttribute("data-ui-root");
    document.getElementById("fixture").append(el);
    return { message, attached, after };
  });
  expect(result).toEqual({ message: "popover is already attached", attached: "tooltip", after: false });
});

// ---------------------------------------------------------------- TOOLTIP-013

test("TOOLTIP-013 two instances are isolated", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(500);
  await expectOpen(page, true, 1);
  expect(await page.evaluate(() => [document.querySelectorAll("ui-tooltip")[1].getAttribute("data-ui-state"), document.getElementById("tip2").matches(":popover-open")])).toEqual([null, false]);
  expect(await log(page, 1)).toEqual([]);
  expect(await requests(page, 0)).toEqual([[true, "hover"]]);
});

test("TOOLTIP-013 a tooltip inside a popover popup is independent", async () => {
  await suite.page.evaluate(() => import("/build/elements/popover.js"));
  const page = await mount(`<ui-popover><button type="button" id="pt" data-ui-part="trigger">Menu</button><div id="pop" data-ui-part="popup" popover="auto" aria-label="Menu popup">${tip()}</div></ui-popover>`.replace("<ui-popover>", "<ui-popover>"));
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => page.evaluate(() => document.getElementById("pop").matches(":popover-open"))).toBe(true);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await page.evaluate(() => document.getElementById("pop").matches(":popover-open"))).toBe(true);
  await expect(page.locator("ui-popover")).toHaveAttribute("data-ui-ready", "true");
});

test("TOOLTIP-013 destroy keeps a later host role", async () => {
  const page = await mount(one());
  const role = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const popup = document.getElementById("tip1"); popup.setAttribute("role", "note"); el.remove(); const value = popup.getAttribute("role"); document.getElementById("fixture").append(el); return value; });
  expect(role).toBe("note");
});

test("TOOLTIP-013 destroy keeps a later host geometry write", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  const top = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const popup = document.getElementById("tip1"); popup.style.top = "7px"; el.remove(); const value = popup.style.top; popup.style.removeProperty("top"); document.getElementById("fixture").append(el); return value; });
  expect(top).toBe("7px");
});

test("TOOLTIP-013 data-ui-state is restored when unchanged", async () => {
  const page = await mount(one(), (root) => root.querySelector("ui-tooltip").setAttribute("data-ui-state", "host"));
  const result = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const attached = el.getAttribute("data-ui-state"); el.remove(); const after = el.getAttribute("data-ui-state"); document.getElementById("fixture").append(el); return { attached, after }; });
  expect(result.after).toBe("host");
});

test("TOOLTIP-013 data-ui-state keeps a later host write", async () => {
  const page = await mount(one());
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); el.setAttribute("data-ui-state", "later"); el.remove(); const value = el.getAttribute("data-ui-state"); el.removeAttribute("data-ui-state"); document.getElementById("fixture").append(el); return value; });
  expect(after).toBe("later");
});

// ---------------------------------------------------------------- TOOLTIP-014

async function scenario(page, first, second) {
  await mount(two());
  const a = first, b = second;
  await page.keyboard.press("Shift"); // keyboard modality, so the programmatic focus qualifies
  await page.locator(`#t${a}`).focus();
  await expectOpen(page, true, a);
  await hover(page, `#t${b}`);
  await expectOpen(page, true, b);
  await expectOpen(page, false, a);
  await page.keyboard.press("Escape");
  await expectOpen(page, false, b);
  const observed = [await requests(page, a - 1), await requests(page, b - 1)];
  await leave(page);
  await advance(700);
  await suite.unmount();
  return observed;
}
let baselineTotals;
for (const pass of [1, 2]) {
  test(`TOOLTIP-014 composite scenario pass ${pass}`, async () => {
    const page = suite.page;
    baselineTotals ??= (await readResources(page)).totals;
    const observed = await scenario(page, 1, 2);
    expect(observed[1]).toEqual([[true, "hover"], [false, "escape"]]);
    expect((await readResources(page)).totals).toEqual(baselineTotals);
  });
}
test("TOOLTIP-014 composite scenario in reverse order", async () => {
  const page = suite.page;
  const before = (await readResources(page)).totals;
  const observed = await scenario(page, 2, 1);
  expect(observed[1]).toEqual([[true, "hover"], [false, "escape"]]);
  expect((await readResources(page)).totals).toEqual(before);
});

// ---------------------------------------------------------------- TOOLTIP-101

test("TOOLTIP-101 the legacy React markup keeps working", async () => {
  const page = await mount(`${BEFORE}<ui-tooltip><button type="button" id="t1" class="ui-button" data-ui-part="trigger" aria-describedby="tip1" tabindex="0">Copy</button><span id="tip1" data-ui-part="popup" role="tooltip" popover="manual" class="ui-tooltip">Copy the reference</span></ui-tooltip>`);
  expect(await described(page)).toBe("tip1");
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const t = document.getElementById("t1"); el.remove(); const v = t.getAttribute("aria-describedby"); document.getElementById("fixture").append(el); return v; });
  expect(after).toBe("tip1");
});

for (const [side, align] of [["top", "center"], ["right", "start"], ["left", "end"]]) {
  test(`TOOLTIP-101 legacy side and align (${side} ${align})`, async () => {
    const page = await mountWith(BEFORE + MIDDLE + tip(), { side, align });
    await show(page);
    await expectOpen(page, true);
    expect(await placement(page)).toBe(side);
    const t = await rect(page, "#t1");
    const p = await rect(page, "#tip1");
    if (side === "top") near(p.left + p.width / 2, t.left + t.width / 2);
    if (side === "right") { near(p.left - t.right, 6); near(p.top, t.top); }
    if (side === "left") { near(t.left - p.right, 6); near(p.bottom, t.bottom); }
  });
}

test("TOOLTIP-101 a missing popup id is generated and removed", async () => {
  const page = await mount(`${BEFORE}<ui-tooltip><button type="button" id="t1" data-ui-part="trigger" tabindex="0">Copy</button><div data-ui-part="popup" id="">no id</div></ui-tooltip>`.replace(' id=""', ""));
  const id = await page.evaluate(() => document.querySelector('[data-ui-part="popup"]').id);
  expect(id).toMatch(/^ui-tooltip-\d+$/);
  expect(await described(page)).toBe(id);
  const after = await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); const popup = el.querySelector('[data-ui-part="popup"]'); el.remove(); const v = popup.getAttribute("id"); document.getElementById("fixture").append(el); return v; });
  expect(after).toBeNull();
});

// ---------------------------------------------------------------- TOOLTIP-102

/** A controlled host that answers every request with the requested value. */
const accepting = (root, initial) => {
  const el = root.querySelector("ui-tooltip");
  el.options = initial;
  el.addEventListener("ui-open-request", (event) => { el.options = { ...el.options, open: event.detail.value }; });
};
const controlled = (open) => [(root, value) => { root.querySelector("ui-tooltip").options = { open: value }; }, open];

test("TOOLTIP-102 controlled hover asks and waits", async () => {
  const page = await mount(one(), ...controlled(false));
  await hover(page);
  await advance(500);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await expectOpen(page, false);
});

test("TOOLTIP-102 accepting a request opens", async () => {
  const page = await mount(one(), accepting, { open: false });
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-102 an unanswered request leaves it closed", async () => {
  const page = await mount(one(), ...controlled(false));
  await hover(page);
  await advance(5000);
  await expectOpen(page, false);
  expect(await requests(page)).toHaveLength(1);
  await leave(page);
  await advance(10);
  await hover(page);
  await advance(500);
  expect(await requests(page)).toHaveLength(2);
});

test("TOOLTIP-102 controlled close asks and waits", async () => {
  const page = await mount(one(), ...controlled(true));
  await expectOpen(page, true);
  await hover(page);
  await leave(page);
  await advance(100);
  expect(await requests(page)).toEqual([[false, "leave"]]);
  await expectOpen(page, true);
  await options(page, { open: false });
  await expectOpen(page, false);
});

test("TOOLTIP-102 controlled Escape is a request", async () => {
  const page = await mount(one(), ...controlled(true));
  await expectOpen(page, true);
  await watchEscape(page);
  cleanEscape(page);
  await page.keyboard.press("Escape");
  expect(await requests(page)).toEqual([[false, "escape"]]);
  expect(await page.evaluate(() => window.__escape)).toEqual([true]);
  await expectOpen(page, true);
  await options(page, { open: false });
  await expectOpen(page, false);
});

test("TOOLTIP-102 an initial controlled open needs no request", async () => {
  const page = await mount(one(), ...controlled(true));
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-102 stale intent does not reopen a dismissed tooltip", async () => {
  const page = await mount(one(), ...controlled(true));
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("tip1").hidePopover());
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await options(page, { open: true });
  await advance(100);
  await expectOpen(page, false);
  await options(page, { open: false });
  await options(page, { open: true });
  await expectOpen(page, true);
});

for (const [name, from, to] of [["uncontrolled to controlled", undefined, { open: true }], ["controlled to uncontrolled", { open: false }, {}]]) {
  test(`TOOLTIP-102 control mode cannot change (${name})`, async () => {
    const page = await mount(one(), (root, value) => { if (value) root.querySelector("ui-tooltip").options = value; }, from);
    const error = await page.evaluate((next) => { try { document.querySelector("ui-tooltip").options = next; return null; } catch (e) { return e.name; } }, to);
    expect(error).toBe("TypeError");
  });
}

for (const [name, cancelValue] of [["open", true], ["close", false]]) {
  test(`TOOLTIP-102 cancelling an uncontrolled request keeps the state (${name})`, async () => {
    const page = await mount(one(), (root, value) => root.querySelector("ui-tooltip").addEventListener("ui-open-request", (e) => { if (e.detail.value === value) e.preventDefault(); }), cancelValue);
    await hover(page);
    await advance(500);
    if (cancelValue) {
      await expectOpen(page, false);
      expect(await changes(page)).toEqual([]);
    } else {
      await expectOpen(page, true);
      await leave(page);
      await advance(100);
      await expectOpen(page, true);
      expect(await changes(page)).toEqual([true]);
    }
  });
}

test("TOOLTIP-102 a synchronous host answer wins over a stale commit", async () => {
  const page = await mount(one(), accepting, { open: false });
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-102 a synchronous host answer that reverses itself ends closed", async () => {
  const page = await mount(one(), (root, value) => {
    const el = root.querySelector("ui-tooltip");
    el.options = value;
    el.addEventListener("ui-open-request", () => { el.options = { open: true }; el.options = { open: false }; });
  }, { open: false });
  await hover(page);
  await advance(500);
  await advance(10);
  await expectOpen(page, false);
});

test("TOOLTIP-102 a hover that ends before the delay sends no request", async () => {
  const page = await mount(one(), ...controlled(false));
  await hover(page);
  await advance(100);
  await leave(page);
  await advance(5000);
  expect(await requests(page)).toEqual([]);
});

// ---------------------------------------------------------------- TOOLTIP-103

test("TOOLTIP-103 show is immediate and needs no initiator", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await advance(5000);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("TOOLTIP-103 hide closes at once", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("TOOLTIP-103 show is refused while disabled", async () => {
  const page = await mount(one({ root: "disabled" }));
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await advance(10);
  await expectOpen(page, false);
});

test("TOOLTIP-103 defaultOpen applies once per attachment", async () => {
  const page = await mount(one({ root: "default-open" }));
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  await page.evaluate(() => { document.querySelector("ui-tooltip").options = { delay: 300 }; });
  await advance(100);
  await expectOpen(page, false);
});

test("TOOLTIP-103 defaultOpen is reapplied after reconnecting", async () => {
  const page = await mount(one({ root: "default-open" }));
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  await page.evaluate(() => { const el = document.querySelector("ui-tooltip"); el.remove(); document.getElementById("fixture").append(el); });
  await expectOpen(page, true);
});

test("TOOLTIP-103 controlled show is a request", async () => {
  const page = await mount(one(), ...controlled(false));
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  expect(await requests(page)).toEqual([[true, "command"]]);
  await expectOpen(page, false);
});

test("TOOLTIP-103 a commanded tooltip closes through the normal exits", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await hover(page);
  await leave(page);
  await advance(100);
  await expectOpen(page, false);
});

// ---------------------------------------------------------------- TOOLTIP-104

const INVALID = [
  ["delay", { delay: -1 }], ["NaN", { delay: Number.NaN }], ["closeDelay", { closeDelay: Number.POSITIVE_INFINITY }],
  ["trigger", { trigger: "click" }], ["placement", { placement: "middle" }], ["callback", { onOpenRequest: 5 }],
];
for (const [name, bad] of INVALID) {
  test(`TOOLTIP-104 invalid option ${name}`, async () => {
    const page = await mountRaw(DIRECT_ROOT());
    const result = await page.evaluate(async ([url, value]) => {
      const { attachTooltip } = await import(url);
      const root = document.getElementById("r");
      const out = {};
      try { attachTooltip(root, value); out.attach = null; } catch (e) { out.attach = e.name; }
      out.clean = !root.hasAttribute("data-ui-root");
      const handle = attachTooltip(root, {});
      try { handle.update(value); out.update = null; } catch (e) { out.update = e.name; }
      handle.show();
      out.open = document.getElementById("tip1").matches(":popover-open");
      handle.destroy();
      return out;
    }, [BEHAVIOUR, bad]);
    expect(result).toEqual({ attach: "TypeError", clean: true, update: "TypeError", open: true });
  });
}

test("TOOLTIP-104 invalid attributes are ignored", async () => {
  const page = await mount(one({ root: 'delay="abc" trigger="x"' }));
  await hover(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-104 a refused snapshot is restored", async () => {
  const page = await mountWith(one(), { delay: 200 });
  const error = await page.evaluate(() => { try { document.querySelector("ui-tooltip").options = { delay: -5 }; return null; } catch (e) { return e.name; } });
  expect(error).toBe("TypeError");
  await hover(page);
  await advance(199);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("TOOLTIP-104 zero and fractional delays are valid", async () => {
  const page = await mountWith(one(), { delay: 0.5, closeDelay: 0 });
  await hover(page);
  await advance(1);
  await expectOpen(page, true);
  await leave(page);
  await expectOpen(page, false);
});

// ---------------------------------------------------------------- TOOLTIP-105

const animate = (root, phases) => {
  window.__animations = [];
  const popup = root.querySelector('[data-ui-part="popup"]');
  popup.addEventListener("beforetoggle", (event) => {
    if (phases.includes(event.newState)) window.__animations.push(popup.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1_000_000 }));
  });
};
const cleanAnimations = (page) => suite.trackHostCleanup(() => page.evaluate(() => { for (const a of window.__animations ?? []) a.cancel(); delete window.__animations; }));
const phase = (page, n = 1) => attr(page, `#tip${n}`, "data-ui-transition");

test("TOOLTIP-105 a cold open projects the entering phase", async () => {
  const page = await mount(one(), animate, ["open"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expect.poll(() => phase(page)).toBe("entering");
  await page.evaluate(() => window.__animations[0].finish());
  await expect.poll(() => phase(page)).toBeNull();
});

test("TOOLTIP-105 a close projects the exiting phase", async () => {
  const page = await mount(one(), animate, ["closed"]);
  cleanAnimations(page);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  expect(await phase(page)).toBeNull();
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expect.poll(() => phase(page)).toBe("exiting");
  await page.evaluate(() => window.__animations[0].finish());
  await expect.poll(() => phase(page)).toBeNull();
});

test("TOOLTIP-105 a warm swap skips the animation", async () => {
  const page = await mount(two(), (root, phases) => {
    window.__animations = [];
    for (const popup of root.querySelectorAll('[data-ui-part="popup"]'))
      popup.addEventListener("beforetoggle", (event) => { if (phases.includes(event.newState)) window.__animations.push(popup.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1_000_000 })); });
  }, ["open", "closed"]);
  cleanAnimations(page);
  await hover(page, "#t1");
  await advance(500);
  await expectOpen(page, true, 1);
  await page.evaluate(() => { for (const a of window.__animations) a.finish(); });
  await hover(page, "#t2");
  await expectOpen(page, true, 2);
  expect(await phase(page, 2)).toBeNull();
  expect(await phase(page, 1)).toBeNull();
});

// ---------------------------------------------------------------- TOOLTIP-106

const SCROLLER = (inner) => `<ui-popover><button type="button" id="pt" data-ui-part="trigger">Menu</button><div id="pop" data-ui-part="popup" popover="auto" aria-label="Scrolling">${inner}<div><canvas width="1" height="1200"></canvas></div></div></ui-popover>`;

test("TOOLTIP-106 an ancestor scroll closes the tooltip", async () => {
  await suite.page.evaluate(() => import("/build/elements/popover.js"));
  const page = await mount(SCROLLER(tip()));
  await page.evaluate(() => document.querySelector("ui-popover").show());
  await expect.poll(() => page.evaluate(() => document.getElementById("pop").matches(":popover-open"))).toBe(true);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.evaluate(() => { document.getElementById("pop").scrollTop = 40; });
  await settled(page);
  await expectOpen(page, false);
  expect((await requests(page)).at(-1)).toEqual([false, "scroll"]);
  await advance(5000);
  await expectOpen(page, false);
});

test("TOOLTIP-106 a document scroll closes the tooltip", async () => {
  const page = await mount(`${BEFORE}${tip()}<div><canvas width="1" height="3000"></canvas></div>`);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await page.evaluate(() => window.scrollTo(0, 200));
  await settled(page);
  await expectOpen(page, false);
  expect((await requests(page)).at(-1)).toEqual([false, "scroll"]);
});

test("TOOLTIP-106 an anchor that is lost closes without a request", async () => {
  const page = await mount(`<button type="button" id="custom-anchor">Anchor</button>${one()}`, (root) => {
    root.querySelector("ui-tooltip").options = { anchor: root.querySelector("#custom-anchor") };
  });
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("custom-anchor").remove());
  await settled(page);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
});

test("TOOLTIP-106 scrolling before the delay does not cancel the open", async () => {
  const page = await mount(`${BEFORE}${tip()}<div><canvas width="1" height="3000"></canvas></div>`);
  await hover(page);
  await advance(200);
  await page.evaluate(() => window.scrollTo(0, 4));
  await settled(page);
  await advance(300);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- TOOLTIP-107

test("TOOLTIP-107 a script cannot open the popup directly", async () => {
  const page = await mount(one());
  await page.evaluate(() => { try { document.getElementById("tip1").showPopover(); } catch {} });
  await advance(100);
  await expectOpen(page, false);
  expect(await log(page)).toEqual([]);
});

test("TOOLTIP-107 an external hide is observed and suppresses", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await page.evaluate(() => document.getElementById("tip1").hidePopover());
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await advance(5000);
  await expectOpen(page, false);
  await leave(page);
  await advance(700);
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

test("TOOLTIP-107 coalesced external toggles leave state unchanged", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.evaluate(() => { const popup = document.getElementById("tip1"); popup.hidePopover(); popup.showPopover(); });
  await advance(50);
  expect(await changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
});

test("TOOLTIP-107 removing the popup while open is silent", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("tip1").remove());
  await expect(page.locator("ui-tooltip")).toHaveAttribute("data-ui-ready", "false");
  await advance(10);
  expect(await changes(page)).toEqual([true]);
});

test("TOOLTIP-107 notification order for an opening", async () => {
  const page = await mount(one());
  await page.evaluate(() => {
    const el = document.querySelector("ui-tooltip");
    window.__order = [];
    el.addEventListener("ui-open-request", () => window.__order.push("request"));
    document.getElementById("tip1").addEventListener("beforetoggle", (e) => { if (e.newState === "open") window.__order.push("native"); });
    el.addEventListener("ui-open-change", () => window.__order.push("change"));
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__order; }));
  await hover(page);
  await advance(500);
  await expect.poll(() => page.evaluate(() => window.__order)).toEqual(["request", "native", "change"]);
});

// ---------------------------------------------------------------- TOOLTIP-108

test("TOOLTIP-108 root state tokens", async () => {
  const page = await mount(one());
  const state = () => attr(page, "ui-tooltip", "data-ui-state");
  expect(await state()).toBeNull();
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expect.poll(state).toBe("open");
  await page.evaluate(() => document.querySelector("ui-tooltip").setAttribute("disabled", ""));
  await expect.poll(state).toBe("disabled");
});

test("TOOLTIP-108 popup projections", async () => {
  const page = await mount(one());
  expect(await page.evaluate(() => { const p = document.getElementById("tip1"); return [p.getAttribute("role"), p.getAttribute("popover"), p.getAttribute("data-ui-trigger"), p.getAttribute("data-ui-placement")]; })).toEqual(["tooltip", "manual", "tooltip", null]);
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  expect(await placement(page)).toMatch(/^(top|bottom|left|right)$/);
});

test("TOOLTIP-108 the trigger carries no disclosure attributes", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  expect(await page.evaluate(() => [...document.getElementById("t1").attributes].map((a) => a.name).sort())).toEqual(["aria-describedby", "data-ui-part", "id", "tabindex", "type"]);
});

test("TOOLTIP-108 no activity or result projection", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  expect(await page.evaluate(() => [document.querySelector("ui-tooltip").hasAttribute("data-ui-activity"), document.querySelector("ui-tooltip").hasAttribute("data-ui-result")])).toEqual([false, false]);
});

test("TOOLTIP-108 only functional geometry is written and restored", async () => {
  const page = await mount(BEFORE + MIDDLE + tip({ arrow: true }));
  await page.evaluate(() => document.querySelector("ui-tooltip").show());
  await expectOpen(page, true);
  const written = await page.evaluate(() => [...document.getElementById("tip1").style].sort());
  expect(written.length).toBeGreaterThan(0);
  await page.evaluate(() => document.querySelector("ui-tooltip").hide());
  await expectOpen(page, false);
  expect(await page.evaluate(() => [document.getElementById("tip1").getAttribute("style"), document.querySelector('[data-ui-part="arrow"]').getAttribute("style")])).toEqual([null, null]);
});

// ---------------------------------------------------------------- TOOLTIP-109

test("TOOLTIP-109 click focus does not open", async () => {
  const page = await mountWith(one(), { shouldCloseOnPress: false });
  await pointerPress(page, page.locator("#t1"));
  await advance(5000);
  expect((await requests(page)).filter(([, reason]) => reason === "focus")).toEqual([]);
});

test("TOOLTIP-109 programmatic focus opens", async () => {
  const page = await mount(one());
  await page.locator("#t1").focus();
  await expectOpen(page, true);
});

test("TOOLTIP-109 a real movement after a key press qualifies", async () => {
  const page = await mount(one());
  await page.keyboard.press("Shift");
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

test("TOOLTIP-109 an enter with no movement under keyboard modality does not qualify (simulation)", async () => {
  const page = await mount(one());
  await page.keyboard.press("Shift");
  await synthetic(page, "pointerenter", { pointerType: "mouse" });
  await advance(5000);
  await expectOpen(page, false);
  await synthetic(page, "pointerleave", { pointerType: "mouse" });
  await hover(page);
  await advance(500);
  await expectOpen(page, true);
});

test("TOOLTIP-109 an unknown pointer type is not a hover (simulation)", async () => {
  const page = await mount(one());
  await synthetic(page, "pointerenter", { pointerType: "" });
  await advance(5000);
  await expectOpen(page, false);
});

test("TOOLTIP-109 Tab after a pointer press qualifies", async () => {
  const page = await mount(one());
  await pointerPress(page, page.locator("#before"));
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("t1");
  await expectOpen(page, true);
});
