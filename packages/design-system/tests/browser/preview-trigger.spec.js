// Preview trigger family conformance. Contract: docs/implementation/contracts/preview-trigger.md.
// Plain JavaScript, one file-owned page, no authored CSS. Time is the controlled clock; hover and
// Tab are real mouse and keyboard input. Touch long press has no shared helper (input.js drives the
// mouse only), so those cases dispatch touch PointerEvents on the trigger and say so in the case.
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const ENTRY = "/build/elements/preview-trigger.js";
const BEHAVIOUR = "/build/behaviours/preview-trigger.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-preview-trigger"],
  controlledClock: true,
  contextOptions: { hasTouch: true },
  verifyReleased: expectReleased,
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    { selector: '[data-ui-part="arrow"]', properties: ["position", "top", "right", "bottom", "left"] },
  ],
});

// ---------------------------------------------------------------- fixtures

const BEFORE = '<input id="before" type="text" aria-label="before">';
const AFTER = '<input id="after" type="text" aria-label="after">';
/** One preview. Ids are `t<n>` (trigger link), `tip<n>` (popup) and `follow<n>` (a control inside the popup). */
function preview({ n = 1, root = "", trigger = "", popup = "", content = null, arrow = false } = {}) {
  const a = arrow ? '<canvas data-ui-part="arrow" width="8" height="8"></canvas>' : "";
  const body = content ?? `<button type="button" id="follow${n}">Follow</button>`;
  return `<ui-preview-trigger ${root}><a href="#preview-target" id="t${n}" data-ui-part="trigger" ${trigger}>Profile ${n}</a><div id="tip${n}" data-ui-part="popup" ${popup}>${body}${a}</div></ui-preview-trigger>`;
}
const one = (opts) => BEFORE + preview(opts) + AFTER;
const two = (a = {}, b = {}) => BEFORE + preview({ n: 1, ...a }) + " " + preview({ n: 2, ...b }) + AFTER;

/** Record `ui-open-request` and `ui-open-change` on every preview, before connection. */
function installLog(root) {
  for (const element of root.querySelectorAll("ui-preview-trigger")) {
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
  for (const element of await page.locator("ui-preview-trigger").all()) await expect(element).toHaveAttribute("data-ui-ready", "true");
  return page;
}

const log = (page, index = 0) => page.evaluate((i) => document.querySelectorAll("ui-preview-trigger")[i].__log, index);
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
/**
 * Keyboard focus onto the trigger of preview n. Chromium and Firefox reach the link with Tab. WebKit (macOS
 * default) does not put links in the Tab sequence, so Tab from #before lands on #after and the trigger is then
 * focused by script. The Tab keypress has already set keyboard modality, so the focus is still keyboard-visible.
 * Engine difference recorded in the contract (section 8), not hidden: the assertion holds in every engine.
 */
async function tabTo(page, selector = "#t1") {
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  if (test.info().project.name === "webkit") {
    await expect.poll(() => active(page)).toBe("after");
    await page.locator(selector).focus();
  }
  await expect.poll(() => active(page)).toBe(selector.slice(1));
}
const advance = (n) => suite.advance(n);
/** A real rendering opportunity (observers run), then two fake frames for batched measurements. */
const rendered = (page) => page.evaluate(() => new Promise((resolve) => {
  const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); });
  observer.observe(document.documentElement);
}));
const settled = async (page) => { await rendered(page); await advance(32); await rendered(page); await advance(32); };
const setOptions = (page, value, selector = "ui-preview-trigger") => page.evaluate(([s, v]) => { document.querySelector(s).options = v; }, [selector, value]);
/** Touch long press on the trigger: a touch pointerdown, then the caller advances time and may lift the pointer. */
const touchDown = (page, selector = "#t1", pointerId = 7) => page.evaluate(([s, id]) => {
  const el = document.querySelector(s);
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", pointerId: id, isPrimary: true, button: 0, buttons: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, composed: true }));
}, [selector, pointerId]);
const touchMove = (page, x, y, pointerId = 7) => page.evaluate(([px, py, id]) => {
  document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch", pointerId: id, isPrimary: true, button: -1, buttons: 1, clientX: px, clientY: py, bubbles: true, composed: true }));
}, [x, y, pointerId]);
const touchUp = (page, pointerId = 7) => page.evaluate((id) => {
  document.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", pointerId: id, isPrimary: true, button: 0, buttons: 0, clientX: 0, clientY: 0, bubbles: true, composed: true }));
}, pointerId);
const touchCancel = (page, pointerId = 7) => page.evaluate((id) => {
  document.dispatchEvent(new PointerEvent("pointercancel", { pointerType: "touch", pointerId: id, isPrimary: true, bubbles: true, composed: true }));
}, pointerId);

test.afterEach(async () => {
  await suite.page.evaluate(() => { window.scrollTo(0, 0); history.replaceState(null, "", location.pathname); });
  await suite.page.mouse.move(AWAY.x, AWAY.y);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-001

test("PREVIEW-TRIGGER-001 (a) hover opens after the default 600 ms warm-up delay", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(599);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await advance(1);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  expect((await log(page)).find((e) => e.name === "request").eventType).toBe("pointerenter");
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("PREVIEW-TRIGGER-001 (b) keyboard-visible focus opens after the same delay, not at once", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(599);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "focus"]]);
  expect(await active(page)).toBe("t1");
});

test("PREVIEW-TRIGGER-001 (c) rapid Tab transit through the trigger never opens a preview", async () => {
  const page = await mount(one());
  await tabTo(page);
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("after");
  await advance(2000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  expect(await changes(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-001 (d) a second preview opens at once while the document is warm", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(600);
  await expectOpen(page, true, 1);
  await leave(page);
  await advance(200);
  await expectOpen(page, false, 1);
  await hover(page, "#t2");
  await expectOpen(page, true, 2);
  expect(await requests(page, 1)).toEqual([[true, "hover"]]);
  await leave(page);
  await advance(200);
  await expectOpen(page, false, 2);
});

test("PREVIEW-TRIGGER-001 (e) a touch long press opens at once after 500 ms and moves focus into the popup", async () => {
  const page = await mount(one());
  await touchDown(page);
  await advance(499);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("tip1");
  expect(await requests(page)).toEqual([[true, "press"]]);
  await touchUp(page);
  await advance(0);
  await expectOpen(page, true);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-002

test("PREVIEW-TRIGGER-002 (a) pointer travelling slowly from trigger to preview keeps it open", async () => {
  const page = await mount(one({ content: `<button type="button" id="follow1">Follow</button>` }));
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  const trigger = await page.locator("#t1").boundingBox();
  const popup = await page.locator("#tip1").boundingBox();
  // A point in the gap between the trigger and the popup, then the popup's centre: each is more than closeDelay (200 ms) apart.
  const gap = { x: trigger.x + trigger.width / 2, y: trigger.y + trigger.height + 3 };
  await page.mouse.move(gap.x, gap.y, { steps: 2 });
  await advance(300);
  await expectOpen(page, true);
  await page.mouse.move(popup.x + popup.width / 2, popup.y + popup.height / 2, { steps: 4 });
  await advance(500);
  await expectOpen(page, true);
  expect(await changes(page)).toEqual([true]);
});

test("PREVIEW-TRIGGER-002 (b) pointer moving between two controls in the preview keeps it open", async () => {
  const page = await mount(one({ content: '<button type="button" id="p1a">First</button><button type="button" id="p1b">Second</button>' }));
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  const first = await centre(page, "#p1a");
  const second = await centre(page, "#p1b");
  await page.mouse.move(first.x, first.y, { steps: 2 });
  await advance(400);
  await page.mouse.move(second.x, second.y, { steps: 3 });
  await advance(400);
  await expectOpen(page, true);
  expect(await changes(page)).toEqual([true]);
});

test("PREVIEW-TRIGGER-002 (c) the pointer leaving the trigger and preview closes it only after the 200 ms grace", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  await leave(page);
  await advance(199);
  await expectOpen(page, true);
  await advance(1);
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([true, false]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-003

test("PREVIEW-TRIGGER-003 (a) Tab from the trigger moves into the preview's first control", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(600);
  await expectOpen(page, true);
  expect(await active(page)).toBe("t1");
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("follow1");
  await advance(1000);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-003 (b) Tab out of the preview closes it after the grace and leaves focus on the next control", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(600);
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("follow1");
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("after");
  await advance(199);
  await expectOpen(page, true);
  await advance(1);
  await expectOpen(page, false);
});

test("PREVIEW-TRIGGER-003 (c) Escape in the preview closes it at once and returns focus to the trigger", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(600);
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("follow1");
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("t1");
  expect(await requests(page)).toEqual([[true, "focus"], [false, "escape"]]);
  await advance(1000);
  await expectOpen(page, false);
  expect(await active(page)).toBe("t1");
});

test("PREVIEW-TRIGGER-003 (d) Escape on the trigger closes it and does not reopen while focus stays there", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(600);
  await expectOpen(page, true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await advance(2000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "focus"], [false, "escape"]]);
  // Leaving the trigger ends the interaction that Escape suppressed; the next Tab opens after the delay again.
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("after");
  await tabTo(page);
  await advance(599);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-003 (e) focus returned by Escape from the preview never reopens it", async () => {
  const page = await mount(one());
  await tabTo(page);
  await advance(600);
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("follow1");
  await page.keyboard.press("Escape");
  await expect.poll(() => active(page)).toBe("t1");
  await advance(3000);
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([true, false]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-004

test("PREVIEW-TRIGGER-004 (a) an ordinary click on the trigger link stays native: not prevented, and it navigates", async () => {
  const page = await mount(one());
  await page.evaluate(() => {
    window.__clicks = [];
    document.getElementById("t1").addEventListener("click", (event) => window.__clicks.push(event.defaultPrevented), { once: true });
  });
  await pointerPress(page, page.locator("#t1"));
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#preview-target");
  expect(await page.evaluate(() => window.__clicks)).toEqual([false]);
  expect(await requests(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-004 (b) a modified click (Ctrl) is left to the browser and is not cancelled", async () => {
  const page = await mount(one());
  const notCancelled = await page.evaluate(() => {
    const link = document.getElementById("t1");
    const event = new MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    return !event.defaultPrevented;
  });
  expect(notCancelled).toBe(true);
  expect(await requests(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-004 (c) a touch long press that the pointer leaves before 500 ms never opens the preview", async () => {
  const page = await mount(one());
  await touchDown(page);
  const trigger = await page.locator("#t1").boundingBox();
  await touchMove(page, trigger.x + trigger.width / 2, trigger.y - 80);
  await advance(600);
  await expectOpen(page, false);
  await touchUp(page);
  expect(await requests(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-004 (d) a touch gesture cancelled by scrolling never opens the preview", async () => {
  const page = await mount(one());
  await touchDown(page);
  await touchCancel(page);
  await advance(600);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-004 (e) a long press with no click does not swallow the next keyboard activation", async () => {
  const page = await mount(one());
  await touchDown(page);
  await advance(500);
  await expectOpen(page, true);
  await touchUp(page);
  await page.evaluate(() => history.replaceState(null, "", "#start"));
  await tabTo(page);
  await page.keyboard.press("Enter");
  // A native activation navigates to the link's fragment. A click the press service suppressed would not.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#preview-target");
});

test("PREVIEW-TRIGGER-004 (f) control: keyboard activation navigates when no long press preceded it", async () => {
  const page = await mount(one());
  await page.evaluate(() => history.replaceState(null, "", "#start"));
  await tabTo(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#preview-target");
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-005

test("PREVIEW-TRIGGER-005 (a) reentering the trigger within the grace cancels that close", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  await leave(page);
  await advance(150);
  await hover(page);
  await advance(1000);
  await expectOpen(page, true);
  expect(await changes(page)).toEqual([true]);
});

test("PREVIEW-TRIGGER-005 (b) returning focus to the trigger within the grace cancels that close", async () => {
  const page = await mount(one({ content: '<button type="button" id="follow1">Follow</button>' }));
  await tabTo(page);
  await advance(600);
  await expectOpen(page, true);
  await page.locator("#after").focus();
  await advance(150);
  await expectOpen(page, true);
  await page.locator("#t1").focus();
  await advance(1000);
  await expectOpen(page, true);
  expect(await changes(page)).toEqual([true]);
});

for (const closeDelay of [0, 50, 200]) {
  test(`PREVIEW-TRIGGER-005 (c) closeDelay ${closeDelay} ms closes exactly at that boundary`, async () => {
    const page = await mount(one(), (fixture, value) => { fixture.querySelector("ui-preview-trigger").options = { closeDelay: value }; }, closeDelay);
    await hover(page);
    await advance(600);
    await expectOpen(page, true);
    await leave(page);
    if (closeDelay === 0) {
      await expectOpen(page, false);
    } else {
      await advance(closeDelay - 1);
      await expectOpen(page, true);
      await advance(1);
      await expectOpen(page, false);
    }
    expect(await changes(page)).toEqual([true, false]);
  });
}

// ---------------------------------------------------------------- PREVIEW-TRIGGER-006

test("PREVIEW-TRIGGER-006 (a) a disabled trigger never opens on hover, focus or long press", async () => {
  const page = await mount(one(), (fixture) => { fixture.querySelector("ui-preview-trigger").options = { disabled: true }; });
  await hover(page);
  await advance(2000);
  await expectOpen(page, false);
  await leave(page);
  await tabTo(page);
  await advance(2000);
  await expectOpen(page, false);
  await touchDown(page);
  await advance(1000);
  await touchUp(page);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  expect(await page.evaluate(() => document.querySelector("ui-preview-trigger").getAttribute("data-ui-state"))).toBe("disabled");
});

test("PREVIEW-TRIGGER-006 (b) disabling a waiting trigger cancels its pending opening", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(300);
  await setOptions(page, { disabled: true });
  await advance(2000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-006 (c) disabling an open preview closes it at once, without grace", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  await setOptions(page, { disabled: true });
  await expectOpen(page, false);
  await advance(1000);
  expect(await changes(page)).toEqual([true, false]);
});

test("PREVIEW-TRIGGER-006 (d) disconnecting the element closes its preview and reconnecting does not reopen it", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  await page.evaluate(() => {
    window.__removed = document.querySelector("ui-preview-trigger");
    window.__removed.remove();
  });
  // Destroy hides the popup silently: the popup is detached with its element and no change is reported.
  await expect.poll(() => page.evaluate(() => window.__removed.querySelector('[data-ui-part="popup"]').matches(":popover-open"))).toBe(false);
  // Move the pointer away before reinsertion: Firefox dispatches pointerenter on a node that appears under a
  // stationary pointer, which would be a new hover, not a reconnection.
  await leave(page);
  await page.evaluate(() => { document.getElementById("before").after(window.__removed); });
  await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "true");
  await advance(1000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  expect(await changes(page)).toEqual([true]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-007

test("PREVIEW-TRIGGER-007 (a) a second trigger engaging during warm-up cancels the first pending opening", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(300);
  await hover(page, "#t2");
  await advance(600);
  await expectOpen(page, false, 1);
  await expectOpen(page, true, 2);
  expect(await requests(page, 0)).toEqual([]);
  expect(await requests(page, 1)).toEqual([[true, "hover"]]);
});

test("PREVIEW-TRIGGER-007 (b) a second preview engaging closes the open one at once, without grace", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(600);
  await expectOpen(page, true, 1);
  await hover(page, "#t2");
  await expectOpen(page, false, 1);
  await expectOpen(page, true, 2);
  expect(await changes(page, 0)).toEqual([true, false]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-008

test("PREVIEW-TRIGGER-008 (a) a controlled preview asks for opening but shows only when the host agrees", async () => {
  const page = await mount(one(), (fixture) => { fixture.querySelector("ui-preview-trigger").options = { open: false }; });
  await hover(page);
  await advance(600);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  await setOptions(page, { open: true });
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-008 (b) cancelling a request leaves an uncontrolled preview closed and reports no change", async () => {
  const page = await mount(one(), (fixture) => {
    fixture.querySelector("ui-preview-trigger").addEventListener("ui-open-request", (event) => event.preventDefault());
  });
  await hover(page);
  await advance(600);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "hover"]]);
  expect(await changes(page)).toEqual([]);
});

test("PREVIEW-TRIGGER-008 (c) a native dismissal reports actual visibility and leaves the controlled intent alone", async () => {
  const page = await mount(one(), (fixture) => { fixture.querySelector("ui-preview-trigger").options = { open: true }; });
  await expectOpen(page, true);
  expect(await attr(page, "#t1", "aria-expanded")).toBe("true");
  await page.evaluate(() => document.getElementById("tip1").hidePopover());
  await expectOpen(page, false);
  expect(await attr(page, "#t1", "aria-expanded")).toBe("false");
  expect(await page.evaluate(() => document.querySelector("ui-preview-trigger").options.open)).toBe(true);
  expect(await requests(page)).toEqual([]);
  expect(await changes(page)).toEqual([true, false]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-009

test("PREVIEW-TRIGGER-009 (a) options set before upgrade are honoured on the first connection", async () => {
  const page = await mount(one(), (fixture) => { fixture.querySelector("ui-preview-trigger").options = { delay: 0 }; });
  await hover(page);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
});

test("PREVIEW-TRIGGER-009 (b) a missing popup part waits for the parts and is ready once they arrive", async () => {
  await suite.mount(BEFORE + '<ui-preview-trigger><a href="#preview-target" id="t1" data-ui-part="trigger">Profile</a></ui-preview-trigger>' + AFTER);
  const page = suite.page;
  await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => {
    const element = document.querySelector("ui-preview-trigger");
    element.insertAdjacentHTML("beforeend", '<div id="tip1" data-ui-part="popup"><button type="button" id="follow1">Follow</button></div>');
  });
  await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "true");
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-009 (c) a complete options replacement restores the defaults for omitted fields", async () => {
  const page = await mount(one());
  await setOptions(page, { delay: 100 });
  await hover(page);
  await advance(99);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
  await leave(page);
  await advance(200);
  await advance(600);
  await setOptions(page, {});
  await hover(page);
  await advance(599);
  await expectOpen(page, false);
  await advance(1);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-009 (d) an attribute change reconciles at once, without a render or a wait", async () => {
  const page = await mount(one());
  await page.evaluate(() => document.querySelector("ui-preview-trigger").setAttribute("delay", "0"));
  await hover(page);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-009 (e) default-open makes exactly one request on attachment", async () => {
  const page = await mount(one({ root: "default-open" }));
  await expectOpen(page, true);
  // Source: the initial open is a state, not a user request, so no ui-open-request is dispatched.
  expect(await requests(page)).toEqual([]);
  await expect.poll(() => changes(page)).toEqual([true]);
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-010

test("PREVIEW-TRIGGER-010 (a) a replaced fixture leaves no listener, timer or warm-up state for the next case", async () => {
  const page = await mount(one());
  await hover(page);
  await advance(200);
  await leave(page);
  await suite.mount(one(), async (fixture) => { await fixture.evaluate(installLog); });
  await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "true");
  await advance(2000);
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "hover"]]);
});

test("PREVIEW-TRIGGER-010 (b) attaching a second controller to the same root throws, and the first keeps working", async () => {
  const page = await mount(one());
  const message = await page.evaluate(async (path) => {
    const { attachPreviewTrigger } = await import(path);
    try {
      attachPreviewTrigger(document.querySelector("ui-preview-trigger"));
      return "no error";
    } catch (error) {
      return String(error.message);
    }
  }, BEHAVIOUR);
  expect(message).toMatch(/already attached/);
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
});

test("PREVIEW-TRIGGER-010 (c) a destroyed direct handle ignores later commands and updates without throwing", async () => {
  const page = await mount(BEFORE + '<div id="host"><a href="#preview-target" id="t1" data-ui-part="trigger">Profile</a><div id="tip1" data-ui-part="popup"><button type="button" id="follow1">Follow</button></div></div>' + AFTER);
  const result = await page.evaluate(async (path) => {
    const { attachPreviewTrigger } = await import(path);
    const root = document.createElement("span");
    root.id = "direct";
    root.innerHTML = '<a href="#x" id="d1" data-ui-part="trigger">Direct</a><div id="dtip" data-ui-part="popup"><button type="button">Inside</button></div>';
    document.getElementById("after").before(root);
    const handle = attachPreviewTrigger(root, { delay: 0 });
    handle.destroy();
    handle.show();
    handle.update({ delay: 5 });
    handle.destroy();
    return { open: document.getElementById("dtip").matches(":popover-open"), role: root.querySelector('[data-ui-part="popup"]').hasAttribute("role") };
  }, BEHAVIOUR);
  expect(result).toEqual({ open: false, role: false });
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-011

test("PREVIEW-TRIGGER-011 (a) two instances keep separate state, requests and popups", async () => {
  const page = await mount(two());
  await hover(page, "#t1");
  await advance(600);
  await expectOpen(page, true, 1);
  await expectOpen(page, false, 2);
  expect(await requests(page, 1)).toEqual([]);
  await leave(page);
  await advance(200);
  await hover(page, "#t2");
  await advance(600);
  await expectOpen(page, true, 2);
  expect(await requests(page, 0)).toEqual([[true, "hover"], [false, "leave"]]);
  expect(await requests(page, 1)).toEqual([[true, "hover"]]);
});

test("PREVIEW-TRIGGER-011 (b) a nested trigger inside a popup keeps its own parts and the outer parts stay with the outer", async () => {
  const inner = '<ui-preview-trigger id="inner"><a href="#inner" id="ti" data-ui-part="trigger">Inner</a><div id="tipi" data-ui-part="popup"><button type="button" id="innerFollow">Inner follow</button></div></ui-preview-trigger>';
  const page = await mount(one({ content: `<button type="button" id="follow1">Follow</button>${inner}` }));
  await hover(page);
  await advance(600);
  await expectOpen(page, true, 1);
  expect(await attr(page, "#t1", "aria-expanded")).toBe("true");
  expect(await page.evaluate(() => document.getElementById("ti").getAttribute("aria-expanded"))).toBe("false");
  expect(await page.evaluate(() => document.getElementById("t1").getAttribute("aria-controls"))).toBe("tip1");
});

test("PREVIEW-TRIGGER-011 (c) destroy restores only the attributes the controller last wrote and keeps host writes", async () => {
  const page = await mount(one({ trigger: 'aria-describedby="host-note" data-host="before"' }));
  await hover(page);
  await advance(600);
  await expectOpen(page, true);
  expect(await attr(page, "#t1", "aria-describedby")).toMatch(/host-note/);
  expect(await attr(page, "#t1", "aria-describedby")).toMatch(/tip1/);
  await page.evaluate(() => document.getElementById("t1").setAttribute("data-host", "after"));
  await page.evaluate(() => {
    window.__removed = document.querySelector("ui-preview-trigger");
    window.__removed.remove();
  });
  const after = await page.evaluate(() => {
    const trigger = window.__removed.querySelector("#t1");
    return {
      describedBy: trigger.getAttribute("aria-describedby"),
      expanded: trigger.getAttribute("aria-expanded"),
      host: trigger.getAttribute("data-host"),
      controls: trigger.getAttribute("aria-controls"),
    };
  });
  expect(after).toEqual({ describedBy: "host-note", expanded: null, host: "after", controls: null });
});

// ---------------------------------------------------------------- PREVIEW-TRIGGER-012

const SCENARIOS = {
  hover: async (page) => {
    await hover(page);
    await advance(600);
    await expectOpen(page, true);
    await leave(page);
    await advance(200);
    await expectOpen(page, false);
  },
  focus: async (page) => {
    await tabTo(page);
    await advance(600);
    await expectOpen(page, true);
    await page.keyboard.press("Escape");
    await expectOpen(page, false);
  },
  press: async (page) => {
    await touchDown(page);
    await advance(500);
    await expectOpen(page, true);
    await touchUp(page);
    await page.keyboard.press("Escape");
    await expectOpen(page, false);
  },
};
const ORDERS = {
  forward: ["hover", "focus", "press"],
  reverse: ["press", "focus", "hover"],
};

for (const [order, sequence] of Object.entries(ORDERS)) {
  test(`PREVIEW-TRIGGER-012 (${order}) independent scenarios on one reused page reach the same baseline`, async () => {
    const page = await mount(one());
    for (const name of sequence) {
      await suite.mount(one(), async (fixture) => { await fixture.evaluate(installLog); });
      await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "true");
      await SCENARIOS[name](page);
      await advance(1000);
      await expectOpen(page, false);
    }
  });
}

test("PREVIEW-TRIGGER-012 (repeat) the hover scenario run twice on the same page", async () => {
  const page = await mount(one());
  for (let round = 0; round < 2; round++) {
    await suite.mount(one(), async (fixture) => { await fixture.evaluate(installLog); });
    await expect(page.locator("ui-preview-trigger")).toHaveAttribute("data-ui-ready", "true");
    await SCENARIOS.hover(page);
  }
  expect(await requests(page)).toEqual([[true, "hover"], [false, "leave"]]);
});

