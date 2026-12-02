// Menu family conformance. Contract: docs/implementation/contracts/menu.md
// (revision 1). Plain JavaScript, one file-owned page, no authored CSS. Items sit in
// `div role="none"` rows so they stack in the unstyled document; geometry uses native
// intrinsic sizes only (canvas spacers, text, dir attributes).
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks } from "./support/diagnostics.js";

const ENTRY = "/build/elements/menu.js";
const BEHAVIOUR = "/build/behaviours/menu.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-menu"],
  controlledClock: true,
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    // A modal root menu prevents document scrolling while open (popover contract A-7).
    { selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] },
  ],
});

// ---------------------------------------------------------------- fixtures

const ITEMS = [["rename", "Rename"], ["duplicate", "Duplicate"], ["archive", "Archive"], ["delete", "Delete"]];
const row = (inner) => `<div role="none">${inner}</div>`;
const item = (key, text = key, attrs = "") => row(`<button type="button" data-ui-part="item" data-ui-key="${key}" ${attrs}>${text}</button>`);
const link = (key, text = key, attrs = "") => row(`<a data-ui-part="item" data-ui-key="${key}" ${attrs}>${text}</a>`);
const items = (list = ITEMS, attrs = {}) => list.map(([key, text]) => item(key, text, attrs[key] ?? "")).join("");
const submenu = (key, text, body, { id = `${key}-menu`, wrapper = "", trigger = "", popup = "", named = true } = {}) =>
  `<div data-ui-part="submenu" ${wrapper}>${row(`<button type="button" data-ui-part="trigger" data-ui-key="${key}" ${trigger}>${text}</button>`)}<div id="${id}" data-ui-part="popup" ${named ? `aria-label="${text}"` : ""} ${popup}>${body}</div></div>`;
const section = (key, header, body, attrs = "") => `<div data-ui-part="section" data-ui-key="${key}" ${attrs}><span data-ui-part="header">${header}</span>${body}</div>`;

/** A menu: trigger, popup `#m`, items. `body` replaces the popup's content. */
function menu({ root = "", trigger = "", popup = "", body, label = "Actions", id = "m", after = "" } = {}) {
  return `<ui-menu ${root}><button type="button" data-ui-part="trigger" ${trigger}>${label}</button><div id="${id}" data-ui-part="popup" aria-label="${label}" ${popup}>${body ?? items()}</div></ui-menu>${after}`;
}
/** A menu whose popup holds a submenu `share` (with `mail`, `copy` and a nested `more` submenu) after the root items. */
const withSub = (extra = "", subOptions = {}) =>
  items() +
  submenu("share", "Share", item("mail", "Mail") + item("copy", "Copy link") + submenu("more", "More", item("a", "Alpha") + item("b", "Beta")), subOptions) +
  extra;
const AFTER = '<input id="after" aria-label="After">';

/** Record every Menu event on each menu element, before connection. */
function installLog(root) {
  for (const element of root.querySelectorAll("ui-menu")) {
    element.__log = [];
    for (const name of ["ui-open-request", "ui-open-change", "ui-value-request", "ui-value-change", "ui-action", "ui-load-more"]) {
      element.addEventListener(name, (event) => {
        const d = event.detail ?? {};
        element.__log.push({
          name: name.slice(3),
          target: event.target === element ? "root" : (event.target.getAttribute?.("data-ui-key") ?? event.target.localName),
          value: d.value, reason: d.reason, key: d.key ?? null, open: d.open, level: d.level, channel: d.channel,
          cancelable: event.cancelable, href: d.href, ctrl: d.ctrlKey, shift: d.shiftKey, meta: d.metaKey, hasElement: d.element instanceof Element, original: !!d.originalEvent,
          keys: Object.keys(d).sort(), hasId: "id" in d, bubbles: event.bubbles, composed: event.composed,
        });
      });
    }
  }
}

/** Mount markup with event logging, run `init(root)` on the detached fixture, wait for readiness. */
async function mount(html, init, argument) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init, argument);
  });
  const page = suite.page;
  if (await page.locator("ui-menu").count()) await expect(page.locator("ui-menu").first()).toHaveAttribute("data-ui-ready", "true");
  return page;
}
/** Mount without waiting for readiness (invalid structures). */
async function mountRaw(html, init) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init);
  });
  return suite.page;
}

const rendered = (page) => page.evaluate(() => new Promise((resolve) => {
  const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); });
  observer.observe(document.documentElement);
}));
// The popover delivers its notifications on the platform's `toggle` task, which needs a render turn.
const log = async (page, index = 0) => {
  await rendered(page);
  return page.evaluate((i) => document.querySelectorAll("ui-menu")[i].__log, index);
};
const events = async (page, name, index = 0) => (await log(page, index)).filter((entry) => entry.name === name);
const names = async (page, index = 0) => (await log(page, index)).map((entry) => entry.name);
const requests = async (page, index = 0) => (await events(page, "open-request", index)).map((e) => [e.value, e.reason]);
const changes = async (page, index = 0) => (await events(page, "open-change", index)).filter((e) => e.level === 0).map((e) => e.open);
const actions = async (page, index = 0) => (await events(page, "action", index)).map((e) => e.key);
const clearLog = (page, index = 0) => page.evaluate((i) => { document.querySelectorAll("ui-menu")[i].__log.length = 0; }, index);
const isOpen = (page, selector = "#m") => page.evaluate((s) => document.querySelector(s).matches(":popover-open"), selector);
const expectOpen = async (page, open, selector = "#m") => { await expect.poll(() => isOpen(page, selector)).toBe(open); };
const rect = (page, selector) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, selector);
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a?.getAttribute?.("data-ui-key") || a?.id || a?.getAttribute?.("data-ui-part") || a?.localName; });
const expectFocus = (page, key) => expect.poll(() => active(page)).toBe(key);
const trigger = (page) => page.locator('ui-menu > [data-ui-part="trigger"]').first();
const item$ = (page, key) => page.locator(`[data-ui-key="${key}"]`);
const frame = (n = 2) => suite.advance(16 * n);
const attribute = (page, selector, name) => page.evaluate(([s, n]) => document.querySelector(s).getAttribute(n), [selector, name]);

/** A trusted pointer press at the centre of `locator` (repeated only if no pointerdown arrived, D-047). */
async function press(locator, options) {
  const result = await pointerPress(suite.page, locator, options);
  await rendered(suite.page);
  return result;
}
/** Open by keyboard: focus the trigger and press Enter (first item focused). */
async function open(page, key = "Enter") {
  await trigger(page).focus();
  await page.keyboard.press(key);
  await expectOpen(page, true);
  // Entry focus is applied when the popover's toggle is observed; wait for it before more input.
  await expect.poll(() => page.evaluate(() => document.getElementById("m").contains(document.activeElement))).toBe(true);
}

test.afterEach(async () => {
  await suite.page.evaluate(() => window.scrollTo(0, 0));
});

// ----------------------------------------------------------------- MENU-001

test("MENU-001 mouse press opens on pointer down once with the popup focused", async () => {
  const page = await mount(menu());
  await press(trigger(page), { release: false });
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("m");
  await page.mouse.up();
  await rendered(page);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "trigger"]]);
  expect(await changes(page)).toEqual([true]);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
});

test("MENU-001 second mouse press closes without reopening", async () => {
  const page = await mount(menu());
  await press(trigger(page));
  await expectOpen(page, true);
  await press(trigger(page));
  await expectOpen(page, false);
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"]]);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  await expect.poll(() => active(page)).toBe("trigger");
});

for (const key of ["Enter", "Space"]) {
  test(`MENU-001 ${key} on the trigger opens with the first item focused`, async () => {
    const page = await mount(menu());
    await open(page, key);
    await expectFocus(page, "rename");
    expect(await requests(page)).toEqual([[true, "trigger"]]);
  });
}

for (const [key, target] of [["ArrowDown", "rename"], ["ArrowUp", "delete"], ["Alt+ArrowDown", "rename"], ["Alt+ArrowUp", "delete"]]) {
  test(`MENU-001 ${key} on the trigger opens at ${target}`, async () => {
    const page = await mount(menu());
    await trigger(page).focus();
    await page.keyboard.press(key);
    await expectOpen(page, true);
    await expectFocus(page, target);
  });
}

test("MENU-001 a modified arrow key on the trigger does not open", async () => {
  const page = await mount(menu());
  await trigger(page).focus();
  await page.keyboard.press("Control+ArrowDown");
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("MENU-001 a composing arrow key on the trigger does not open", async () => {
  const page = await mount(menu());
  await trigger(page).focus();
  await trigger(page).evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", isComposing: true, bubbles: true, cancelable: true })));
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("MENU-001 an arrow key on a disabled trigger does not open", async () => {
  const page = await mount(menu());
  await page.evaluate(() => { document.querySelector("ui-menu").options = { disabled: true }; });
  await trigger(page).focus();
  await page.keyboard.press("ArrowDown");
  await frame();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([]);
});

test("MENU-001 a touch tap opens on release and a second tap closes", async () => {
  const page = await mount(menu());
  await trigger(page).tap();
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("m");
  await trigger(page).tap();
  await expectOpen(page, false);
});

test("MENU-001 a virtual click opens with the first item focused", async () => {
  const page = await mount(menu());
  await trigger(page).evaluate((el) => el.click());
  await expectOpen(page, true);
  await expectFocus(page, "rename");
});

test("MENU-001 one press produces one request and one change", async () => {
  const page = await mount(menu());
  await open(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => changes(page)).toEqual([true, false]);
  expect((await events(page, "open-request")).length).toBe(2);
});

test("MENU-001 rapid presses toggle once each", async () => {
  const page = await mount(menu());
  await press(trigger(page));
  await press(trigger(page));
  await press(trigger(page));
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "trigger"], [true, "trigger"]]);
});

test("MENU-001 the trigger click default is cancelled so a submit trigger does not submit", async () => {
  const page = await mount(`<form id="f">${menu({ trigger: 'type="submit"' }).replace('type="button" data-ui-part="trigger"', 'data-ui-part="trigger"')}</form>`, (root) => {
    window.__submitted = 0;
    root.querySelector("form").addEventListener("submit", (event) => { event.preventDefault(); window.__submitted += 1; });
  });
  await open(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await press(trigger(page));
  await expect.poll(() => isOpen(page)).toBe(true);
  expect(await page.evaluate(() => window.__submitted)).toBe(0);
});

test("MENU-001 a host popovertarget does not cause a second toggle", async () => {
  const page = await mount(menu({ trigger: 'popovertarget="m"' }));
  await press(trigger(page));
  await expectOpen(page, true);
  await frame();
  await expectOpen(page, true);
  expect(await attribute(page, '[data-ui-part="trigger"]', "popovertarget")).toBeNull();
  await page.evaluate(() => document.querySelector("ui-menu").remove());
});

// A trigger region for a context menu: a focusable canvas, so its rectangle is known without CSS.
const ctxMenu = (extra = "") => `<ui-menu trigger="contextMenu" ${extra}><canvas data-ui-part="trigger" width="300" height="200" tabindex="0"></canvas><div id="m" data-ui-part="popup" aria-label="Actions">${items()}</div></ui-menu><p id="out">outside text</p>`;
const hostClicks = (root) => {
  window.__clicks = [];
  root.querySelector('[data-ui-part="trigger"]').addEventListener("click", (event) => { window.__clicks.push(event.defaultPrevented); });
};
const touchEvent = (page, type, selector) => page.evaluate(([name, s]) => {
  const target = name === "pointerdown" ? document.querySelector(s) : document;
  const r = document.querySelector(s).getBoundingClientRect();
  target.dispatchEvent(new PointerEvent(name, { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 }));
}, [type, selector]);

test("MENU-001 long press opens after 500 ms with the first item focused", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }));
  await press(trigger(page), { release: false });
  await suite.advance(499);
  await expectOpen(page, false);
  await suite.advance(1);
  await expectOpen(page, true);
  await expectFocus(page, "rename");
  await page.mouse.up();
  await rendered(page);
  await expectOpen(page, true);
});

test("MENU-001 a release before the threshold does not open", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }), hostClicks);
  await press(trigger(page), { release: false });
  await suite.advance(300);
  await page.mouse.up();
  await suite.advance(400);
  await expectOpen(page, false);
  expect(await page.evaluate(() => window.__clicks)).toEqual([false]);
  expect(await requests(page)).toEqual([]);
});

test("MENU-001 a plain click on a long-press trigger is left untouched", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }), hostClicks);
  await press(trigger(page));
  await frame();
  await expectOpen(page, false);
  expect(await page.evaluate(() => window.__clicks)).toEqual([false]);
});

test("MENU-001 the click ending a long press is suppressed", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }), hostClicks);
  await press(trigger(page), { release: false });
  await suite.advance(500);
  await expectOpen(page, true);
  await page.mouse.up();
  await rendered(page);
  await expectOpen(page, true);
  expect(await page.evaluate(() => window.__clicks)).toEqual([]);
});

test("MENU-001 a touch long press opens", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }));
  await touchEvent(page, "pointerdown", '[data-ui-part="trigger"]');
  await suite.advance(500);
  await expectOpen(page, true);
  await touchEvent(page, "pointerup", '[data-ui-part="trigger"]');
});

test("MENU-001 a cancelled touch long press does not open", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }));
  await touchEvent(page, "pointerdown", '[data-ui-part="trigger"]');
  await suite.advance(300);
  await touchEvent(page, "pointercancel", '[data-ui-part="trigger"]');
  await suite.advance(600);
  await expectOpen(page, false);
});

for (const [key, target] of [["Alt+Enter", "rename"], ["Alt+Space", "rename"], ["Alt+ArrowDown", "rename"], ["Alt+ArrowUp", "delete"]]) {
  test(`MENU-001 ${key} opens a long-press menu at ${target}`, async () => {
    const page = await mount(menu({ root: 'trigger="longPress"' }));
    await trigger(page).focus();
    await page.keyboard.press(key.replace("Space", " "));
    await expectOpen(page, true);
    await expectFocus(page, target);
  });
}

for (const key of ["Enter", "Space", "ArrowDown"]) {
  test(`MENU-001 plain ${key} does not open a long-press menu`, async () => {
    const page = await mount(menu({ root: 'trigger="longPress"' }), hostClicks);
    await trigger(page).focus();
    await page.keyboard.press(key);
    await frame();
    await expectOpen(page, false);
    if (key !== "ArrowDown") expect((await page.evaluate(() => window.__clicks)).length).toBe(1);
  });
}

test("MENU-001 a right click opens the context menu at the pointer", async () => {
  const page = await mount(ctxMenu(), (root) => {
    window.__ctx = [];
    root.querySelector("canvas").addEventListener("contextmenu", (event) => { window.__ctx.push(event.defaultPrevented); });
  });
  const box = await trigger(page).boundingBox();
  const x = Math.round(box.x + 100);
  const y = Math.round(box.y + 60);
  await page.mouse.click(x, y, { button: "right" });
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("m");
  const popup = await rect(page, "#m");
  expect(Math.abs(popup.left - x)).toBeLessThanOrEqual(1);
  expect(Math.abs(popup.top - y)).toBeLessThanOrEqual(1);
  await rendered(page);
  await expectOpen(page, true);
});

test("MENU-001 a keyboard-originated context menu anchors at the trigger centre", async () => {
  const page = await mount(ctxMenu());
  await trigger(page).focus();
  await page.keyboard.press("a");
  await trigger(page).evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 0, clientY: 0 })));
  await expectOpen(page, true);
  const box = await trigger(page).boundingBox();
  const popup = await rect(page, "#m");
  expect(Math.abs(popup.left - (box.x + box.width / 2))).toBeLessThanOrEqual(1.5);
  expect(Math.abs(popup.top - (box.y + box.height / 2))).toBeLessThanOrEqual(1.5);
});

test("MENU-001 a second right click moves the open menu to the new point", async () => {
  const page = await mount(ctxMenu());
  const box = await trigger(page).boundingBox();
  await page.mouse.click(box.x + 50, box.y + 50, { button: "right" });
  await expectOpen(page, true);
  await page.mouse.click(box.x + 150, box.y + 120, { button: "right" });
  await rendered(page);
  await frame();
  await expectOpen(page, true);
  await expect.poll(async () => Math.round((await rect(page, "#m")).left)).toBe(Math.round(box.x + 150));
  expect(await requests(page)).toEqual([[true, "trigger"]]);
});

test("MENU-001 a left click or Enter does not open a context menu", async () => {
  const page = await mount(ctxMenu());
  await press(trigger(page));
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await frame();
  await expectOpen(page, false);
});

test("MENU-001 a left press on the region closes an open context menu", async () => {
  const page = await mount(ctxMenu());
  const box = await trigger(page).boundingBox();
  await page.mouse.click(box.x + 50, box.y + 50, { button: "right" });
  await expectOpen(page, true);
  await press(trigger(page));
  await expectOpen(page, false);
});

test("MENU-001 a right click outside closes the context menu", async () => {
  const page = await mount(ctxMenu());
  const box = await trigger(page).boundingBox();
  await page.mouse.click(box.x + 50, box.y + 50, { button: "right" });
  await expectOpen(page, true);
  await page.locator("#out").click({ button: "right" });
  await expectOpen(page, false);
});

test("MENU-001 a context menu survives its own pointer release", async () => {
  const page = await mount(ctxMenu());
  const box = await trigger(page).boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
  await rendered(page);
  await frame();
  await expectOpen(page, true);
});

for (const mode of ["press", "longPress", "keyboard", "contextMenu"]) {
  test(`MENU-001 a disabled ${mode} menu cannot be opened`, async () => {
    const root = mode === "contextMenu" ? 'disabled' : `disabled trigger="${mode === "keyboard" ? "press" : mode}"`;
    const page = await mount(mode === "contextMenu" ? ctxMenu(root) : menu({ root }));
    if (mode === "press") await press(trigger(page));
    else if (mode === "longPress") {
      await press(trigger(page), { release: false });
      await suite.advance(600);
      await page.mouse.up();
    } else if (mode === "keyboard") {
      await trigger(page).focus();
      await page.keyboard.press("ArrowDown");
    } else {
      const box = await trigger(page).boundingBox();
      await page.mouse.click(box.x + 40, box.y + 40, { button: "right" });
    }
    await frame();
    await expectOpen(page, false);
    expect(await events(page, "open-request")).toEqual([]);
  });
}

test("MENU-001 defaultOpen opens once and notifies once", async () => {
  const page = await mount(menu({ root: "default-open" }));
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("m");
  await expect.poll(() => changes(page)).toEqual([true]);
  expect(await requests(page)).toEqual([]);
});

for (const [command, target] of [["open()", "rename"], ["open('last')", "delete"], ["open(null)", "m"], ["show()", "rename"]]) {
  test(`MENU-001 the ${command} command chooses the entry target`, async () => {
    const page = await mount(menu());
    await page.evaluate((c) => new Function("el", `el.${c}`)(document.querySelector("ui-menu")), command);
    await expectOpen(page, true);
    await expectFocus(page, target);
    if (command === "show()") {
      await page.evaluate(() => document.querySelector("ui-menu").hide());
      await expectOpen(page, false);
    }
  });
}

test("MENU-001 changing the trigger mode closes the tree and rewires the trigger", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => { document.querySelector("ui-menu").options = { trigger: "longPress" }; });
  await expectOpen(page, false);
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await frame();
  await expectOpen(page, false);
  await press(trigger(page), { release: false });
  await suite.advance(500);
  await expectOpen(page, true);
  await page.mouse.up();
});

// ----------------------------------------------------------------- MENU-002

const keyOf = (page) => active(page);
const tabstops = (page) => page.evaluate(() => [...document.querySelectorAll('[data-ui-part="item"]')].map((el) => el.getAttribute("tabindex")));
const hoverTo = async (page, key) => {
  const box = await item$(page, key).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

for (const [name, attrs, init] of [
  ["native disabled", { rename: "disabled" }, null],
  ["aria-disabled", { rename: 'aria-disabled="true"' }, null],
  ["data-ui-disabled", { rename: "data-ui-disabled" }, null],
  ["disabledKeys", {}, (root) => { root.querySelector("ui-menu").options = { disabledKeys: ["rename"] }; }],
]) {
  test(`MENU-002 the first enabled item is the entry target (${name})`, async () => {
    const page = await mount(menu({ body: items(ITEMS, attrs) }), init);
    await open(page);
    await expectFocus(page, "duplicate");
  });
}

test("MENU-002 the last enabled item is the entry target for ArrowUp", async () => {
  const page = await mount(menu({ body: items(ITEMS, { delete: "disabled" }) }));
  await trigger(page).focus();
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "archive");
});

const mixed = () => item("one", "One") + item("two", "Two", "disabled") + item("three", "Three") + "<hr>" + section("tail", "Tail", item("four", "Four") + item("five", "Five"));

test("MENU-002 arrows skip disabled items", async () => {
  const page = await mount(menu({ body: mixed() }));
  await open(page);
  await expectFocus(page, "one");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "three");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "one");
});

test("MENU-002 arrows skip separators", async () => {
  const page = await mount(menu({ body: mixed() }));
  await open(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "four");
});

test("MENU-002 arrows cross sections and skip headers", async () => {
  const page = await mount(menu({ body: mixed() }));
  await open(page, "ArrowUp");
  await expectFocus(page, "five");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "four");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "three");
});

test("MENU-002 focus wraps by default", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "delete");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "rename");
});

test("MENU-002 focus stops at the ends when wrap is off", async () => {
  const page = await mount(menu(), (root) => { root.querySelector("ui-menu").options = { shouldFocusWrap: false }; });
  await open(page);
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "rename");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "delete");
});

test("MENU-002 wrap restores when the option returns to its default", async () => {
  const page = await mount(menu(), (root) => { root.querySelector("ui-menu").options = { shouldFocusWrap: false }; });
  await open(page);
  await page.evaluate(() => { document.querySelector("ui-menu").options = {}; });
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "delete");
});

test("MENU-002 Home and End reach the first and last enabled items", async () => {
  const page = await mount(menu({ body: items(ITEMS, { rename: "disabled", delete: "disabled" }) }));
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "archive");
  await page.keyboard.press("Home");
  await expectFocus(page, "duplicate");
});

test("MENU-002 Home and End work without disabled items", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "delete");
  await page.keyboard.press("Home");
  await expectFocus(page, "rename");
});

const many = Array.from({ length: 60 }, (_, i) => [`k${i}`, `Item ${i}`]);
const indexOfKey = (page) => active(page).then((key) => Number(key?.slice(1)));

test("MENU-002 PageDown and PageUp answer the last and first item when the menu does not scroll", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("PageDown");
  await expectFocus(page, "delete");
  await page.keyboard.press("PageUp");
  await expectFocus(page, "rename");
});

test("MENU-002 PageDown moves by a visible page when the popup scrolls", async () => {
  const page = await mount(menu({ body: items(many) }));
  await open(page);
  expect(await page.evaluate(() => { const p = document.getElementById("m"); return p.scrollHeight > p.clientHeight; })).toBe(true);
  await page.keyboard.press("PageDown");
  await expect.poll(() => indexOfKey(page)).toBeGreaterThan(8);
  const down = await indexOfKey(page);
  expect(down).toBeLessThan(59);
});

test("MENU-002 PageUp returns by a visible page when the popup scrolls", async () => {
  const page = await mount(menu({ body: items(many) }));
  await open(page);
  await page.keyboard.press("PageDown");
  await expect.poll(() => indexOfKey(page)).toBeGreaterThan(8);
  await page.keyboard.press("PageUp");
  await expect.poll(() => indexOfKey(page)).toBeLessThan(3);
});

test("MENU-002 a typed character moves to the next match", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("a");
  await expectFocus(page, "archive");
});

test("MENU-002 typed characters accumulate into a prefix", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("d");
  await page.keyboard.press("e");
  await expectFocus(page, "delete");
});

test("MENU-002 a repeated character cycles through matches", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("d");
  await expectFocus(page, "duplicate");
  await page.keyboard.press("d");
  await expectFocus(page, "delete");
  await page.keyboard.press("d");
  await expectFocus(page, "duplicate");
});

for (const typed of ["e", "E"]) {
  test(`MENU-002 typeahead ignores case and accents (${typed})`, async () => {
    const page = await mount(menu({ body: items([["plain", "Plain"], ["eclair", "Éclair"], ["other", "Other"]]) }));
    await open(page);
    await page.keyboard.press(typed);
    await expectFocus(page, "eclair");
  });
}

test("MENU-002 the typeahead buffer resets after 1000 ms", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("d");
  await expectFocus(page, "duplicate");
  await suite.advance(1000);
  await page.keyboard.press("a");
  await expectFocus(page, "archive");
});

test("MENU-002 data-ui-text overrides the typeahead label", async () => {
  const page = await mount(menu({ body: items(ITEMS, { rename: 'data-ui-text="Zebra"' }) }));
  await open(page);
  await page.keyboard.press("z");
  await expectFocus(page, "rename");
});

test("MENU-002 typeahead skips disabled items", async () => {
  const page = await mount(menu({ body: items(ITEMS, { duplicate: "disabled" }) }));
  await open(page);
  await page.keyboard.press("d");
  await expectFocus(page, "delete");
});

test("MENU-002 an unmatched character leaves focus and is not prevented", async () => {
  const page = await mount(menu(), (root) => {
    window.__kd = [];
    root.querySelector("ui-menu").addEventListener("keydown", (event) => { window.__kd.push([event.key, event.defaultPrevented]); });
  });
  await open(page);
  await page.keyboard.press("q");
  await expectFocus(page, "rename");
  expect((await page.evaluate(() => window.__kd)).filter(([key]) => key === "q")).toEqual([["q", false]]);
});

test("MENU-002 Space extends an active search", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("d");
  await page.keyboard.press("Space");
  await frame();
  await expect.poll(async () => (await actions(page)).length).toBe(0);
  await expectOpen(page, true);
});

test("MENU-002 Space activates once the search has expired", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("d");
  await suite.advance(1000);
  await page.keyboard.press("Space");
  await expect.poll(() => actions(page)).toEqual(["duplicate"]);
});

test("MENU-002 a modified key is not typeahead", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("Control+a");
  await frame();
  await expectFocus(page, "rename");
});

test("MENU-002 a composing key is not typeahead", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "rename").evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "d", isComposing: true, bubbles: true, cancelable: true })));
  await frame();
  await expectFocus(page, "rename");
});

test("MENU-002 typeahead searches the level that holds focus", async () => {
  const page = await mount(menu({ body: withSub() }));
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "share");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("c");
  await expectFocus(page, "copy");
  await page.keyboard.press("d");
  await expectFocus(page, "copy");
});

test("MENU-002 an empty menu focuses the named popup", async () => {
  const page = await mount(menu({ body: '<div data-ui-part="empty" hidden>No actions</div>' }));
  await open(page);
  await expectFocus(page, "m");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "m");
  await expect(page.locator("#m")).toHaveAttribute("data-ui-state", "empty");
  await expect(page.locator('[data-ui-part="empty"]')).toBeVisible();
});

test("MENU-002 the empty part is hidden while the menu has items", async () => {
  const page = await mount(menu({ body: items() + '<div data-ui-part="empty">No actions</div>' }));
  await open(page);
  await expect(page.locator('[data-ui-part="empty"]')).toBeHidden();
  expect(await attribute(page, "#m", "data-ui-state")).toBeNull();
});

test("MENU-002 an all-disabled menu focuses the popup", async () => {
  const page = await mount(menu({ body: items(ITEMS, Object.fromEntries(ITEMS.map(([key]) => [key, "disabled"]))) }));
  await open(page);
  await expectFocus(page, "m");
  expect((await tabstops(page)).filter((value) => value === "0")).toEqual([]);
});

test("MENU-002 hovering an item focuses it", async () => {
  const page = await mount(menu());
  await open(page);
  await hoverTo(page, "archive");
  await expectFocus(page, "archive");
  await hoverTo(page, "rename");
  await expectFocus(page, "rename");
  expect(await events(page, "value-request")).toEqual([]);
  expect(await actions(page)).toEqual([]);
});

test("MENU-002 a stationary pointer does not move focus", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => {
    // Engines round the real pointer position; replay exactly the last position they reported.
    document.addEventListener("pointermove", (event) => { window.__lastPointer = [event.clientX, event.clientY]; }, true);
  });
  await hoverTo(page, "archive");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "duplicate");
  await page.evaluate(() => {
    const [px, py] = window.__lastPointer;
    document.elementFromPoint(px, py).dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: px, clientY: py, bubbles: true }));
  });
  await frame();
  await expectFocus(page, "duplicate");
});

test("MENU-002 hovering a disabled item does not move focus", async () => {
  const page = await mount(menu({ body: items(ITEMS, { archive: "disabled" }) }));
  await open(page);
  await hoverTo(page, "archive");
  await frame();
  await expectFocus(page, "rename");
});

test("MENU-002 a touch pointer move does not move focus", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "archive").evaluate((el) => el.dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch", clientX: 5, clientY: 5, bubbles: true })));
  await frame();
  await expectFocus(page, "rename");
});

test("MENU-002 the mouse takes over from the keyboard on the first move", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "duplicate");
  await hoverTo(page, "delete");
  await expectFocus(page, "delete");
});

test("MENU-002 exactly one item is the tab stop while open", async () => {
  const page = await mount(menu());
  await open(page);
  expect(await tabstops(page)).toEqual(["0", "-1", "-1", "-1"]);
  await page.keyboard.press("ArrowDown");
  expect(await tabstops(page)).toEqual(["-1", "0", "-1", "-1"]);
  expect(await attribute(page, "#m", "tabindex")).toBe("-1");
});

test("MENU-002 every item is out of the tab order when the menu is closed", async () => {
  const page = await mount(menu());
  expect(await tabstops(page)).toEqual(["-1", "-1", "-1", "-1"]);
  await open(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => tabstops(page)).toEqual(["-1", "-1", "-1", "-1"]);
});

for (const [name, remove, expected] of [
  ["a focused middle item is replaced by the next", "archive", "delete"],
  ["a focused last item is replaced by the previous", "delete", "archive"],
]) {
  test(`MENU-002 removing the focused item: ${name}`, async () => {
    const page = await mount(menu());
    await open(page);
    await page.keyboard.press("End");
    if (remove === "archive") {
      await page.keyboard.press("ArrowUp");
    }
    await expectFocus(page, remove);
    await item$(page, remove).evaluate((el) => el.remove());
    await expectFocus(page, expected);
  });
}

test("MENU-002 removing every item moves focus to the popup", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => { for (const el of document.querySelectorAll("#m [data-ui-part=item]")) el.remove(); });
  await expectFocus(page, "m");
});

test("MENU-002 disabling the focused item moves focus to the popup", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => { document.querySelector("ui-menu").options = { disabledKeys: ["rename"] }; });
  await expectFocus(page, "m");
});

// ----------------------------------------------------------------- MENU-003

/** Open by keyboard, then run a trusted pointer press on `key`. */
async function activateByMouse(page, key) {
  await open(page);
  await press(item$(page, key));
}

test("MENU-003 a mouse click fires one action and closes", async () => {
  const page = await mount(menu());
  await activateByMouse(page, "archive");
  await expect.poll(() => actions(page)).toEqual(["archive"]);
  expect((await events(page, "action"))[0]).toMatchObject({ reason: "pointer", target: "archive", hasElement: true });
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("MENU-003 Enter fires one action", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => actions(page)).toEqual(["duplicate"]);
  expect((await events(page, "action"))[0].reason).toBe("keyboard");
  await expectOpen(page, false);
});

test("MENU-003 Space fires one action", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("Space");
  await expect.poll(() => actions(page)).toEqual(["rename"]);
  expect((await events(page, "action"))[0].reason).toBe("keyboard");
  await expectOpen(page, false);
});

test("MENU-003 a held Enter fires one action", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await rendered(page);
  expect(await actions(page)).toEqual(["rename"]);
  await expectOpen(page, false);
});

test("MENU-003 a tap fires one action with reason touch", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "duplicate").tap();
  await expect.poll(() => actions(page)).toEqual(["duplicate"]);
  expect((await events(page, "action"))[0].reason).toBe("touch");
});

test("MENU-003 a virtual click fires one action with reason virtual", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "duplicate").evaluate((el) => el.click());
  await expect.poll(() => actions(page)).toEqual(["duplicate"]);
  expect((await events(page, "action"))[0].reason).toBe("virtual");
});

test("MENU-003 pressing then leaving an item fires no action", async () => {
  const page = await mount(menu());
  await open(page);
  await press(item$(page, "archive"), { release: false });
  await page.mouse.move(640, 700, { steps: 4 });
  await page.mouse.up();
  await rendered(page);
  expect(await actions(page)).toEqual([]);
  await expectOpen(page, true);
  await expect(item$(page, "archive")).not.toHaveAttribute("data-ui-state", /pressed/);
});

test("MENU-003 a cancelled touch press fires no action", async () => {
  const page = await mount(menu());
  await open(page);
  await touchEvent(page, "pointerdown", '[data-ui-key="archive"]');
  await touchEvent(page, "pointercancel", '[data-ui-key="archive"]');
  await frame();
  expect(await actions(page)).toEqual([]);
});

test("MENU-003 a Space press interrupted by blur fires no action", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.down("Space");
  await item$(page, "rename").evaluate((el) => el.blur());
  await page.keyboard.up("Space");
  await rendered(page);
  expect(await actions(page)).toEqual([]);
});

for (const [name, attrs, init] of [
  ["native disabled", { archive: "disabled" }, null],
  ["aria-disabled", { archive: 'aria-disabled="true"' }, null],
  ["data-ui-disabled", { archive: "data-ui-disabled" }, null],
  ["disabledKeys", {}, (root) => { root.querySelector("ui-menu").options = { disabledKeys: ["archive"] }; }],
]) {
  test(`MENU-003 a disabled item cannot be activated (${name})`, async () => {
    const page = await mount(menu({ body: items(ITEMS, attrs) }), init);
    await open(page);
    await press(item$(page, "archive"));
    await frame();
    expect(await actions(page)).toEqual([]);
    expect(await events(page, "value-request")).toEqual([]);
    await expectOpen(page, true);
    // A native disabled button receives no mouse events, so the browser moves focus to the popup (engine behaviour).
    if (name === "native disabled") await expect.poll(() => page.evaluate(() => document.getElementById("m").contains(document.activeElement))).toBe(true);
    else await expectFocus(page, "rename");
  });
}

test("MENU-003 an item disabled during a press fires no action", async () => {
  const page = await mount(menu());
  await open(page);
  await press(item$(page, "archive"), { release: false });
  await page.evaluate(() => { document.querySelector("ui-menu").options = { disabledKeys: ["archive"] }; });
  await page.mouse.up();
  await rendered(page);
  expect(await actions(page)).toEqual([]);
});

/** Press the trigger, drag onto `target` (a locator or a point) and release. */
async function dragRelease(page, target, { hold = null } = {}) {
  await press(trigger(page), { release: false });
  if (hold) await suite.advance(hold);
  await expectOpen(page, true);
  const point = target.x === undefined ? await target.boundingBox().then((box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })) : target;
  await page.mouse.move(point.x, point.y, { steps: 5 });
  await page.mouse.up();
  await rendered(page);
}

test("MENU-003 releasing on an item after pressing the trigger activates it", async () => {
  const page = await mount(menu());
  await dragRelease(page, item$(page, "archive"));
  await expect.poll(() => actions(page)).toEqual(["archive"]);
  await expectOpen(page, false);
});

test("MENU-003 releasing on blank space after pressing the trigger activates nothing", async () => {
  const page = await mount(menu());
  await dragRelease(page, { x: 640, y: 600 });
  await frame();
  expect(await actions(page)).toEqual([]);
  await expectOpen(page, true);
});

test("MENU-003 releasing on a disabled item after pressing the trigger activates nothing", async () => {
  const page = await mount(menu({ body: items(ITEMS, { archive: "disabled" }) }));
  await dragRelease(page, item$(page, "archive"));
  await frame();
  expect(await actions(page)).toEqual([]);
  await expectOpen(page, true);
});

test("MENU-003 releasing on a submenu trigger after pressing the trigger does not open it", async () => {
  const page = await mount(menu({ body: withSub() }));
  await dragRelease(page, item$(page, "share"));
  expect(await actions(page)).toEqual([]);
  await expectOpen(page, true);
  await expectOpen(page, false, "#share-menu");
});

test("MENU-003 releasing on an item after a long press activates it", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }));
  await dragRelease(page, item$(page, "duplicate"), { hold: 500 });
  await expect.poll(() => actions(page)).toEqual(["duplicate"]);
});

test("MENU-003 one activation never produces two actions", async () => {
  const page = await mount(menu({ body: items(ITEMS), root: 'selection-mode="multiple"' }));
  await open(page);
  await press(item$(page, "archive"));
  await frame();
  expect((await events(page, "action")).length).toBe(1);
  expect((await events(page, "value-request")).length).toBe(1);
});

// ----------------------------------------------------------------- MENU-004

const linkBody = (attrs = {}) =>
  link("a", "Alpha", `href="#a" ${attrs.a ?? ""}`) + link("b", "Beta", `href="#blank" target="_blank" rel="noopener" ${attrs.b ?? ""}`) + link("c", "Gamma", `href="#c" ${attrs.c ?? ""}`);
const hashes = (root) => {
  window.__hashes = [];
  if (window.__hashHandler) window.removeEventListener("hashchange", window.__hashHandler);
  window.__hashHandler = () => window.__hashes.push(location.hash);
  window.addEventListener("hashchange", window.__hashHandler);
  root.querySelector('[data-ui-key="a"]').addEventListener("click", (event) => {
    window.__clicks = (window.__clicks ?? []).concat([[event.defaultPrevented, document.getElementById("m").matches(":popover-open")]]);
  });
};

test.afterEach(async () => {
  // Reset only when a case left a hash: WebKit refuses more than 100 replaceState calls per 10 seconds.
  await suite.page.evaluate(() => { if (location.hash) history.replaceState(null, "", location.pathname + location.search); });
});

/** Close any extra page a native link opened; the harness requires one page. */
async function closeExtraPages(page) {
  for (const extra of page.context().pages()) if (extra !== page) await extra.close();
}

test("MENU-004 clicking a link item navigates natively once", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  await press(item$(page, "a"));
  await expect.poll(() => page.evaluate(() => window.__hashes)).toEqual(["#a"]);
  await expect.poll(() => actions(page)).toEqual(["a"]);
  expect((await events(page, "action"))[0].href).toBe("#a");
  await expectOpen(page, false);
  expect(await page.evaluate(() => window.__clicks)).toEqual([[false, true]]);
});

test("MENU-004 Enter on a link navigates once", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.__hashes)).toEqual(["#a"]);
  await expect.poll(() => actions(page)).toEqual(["a"]);
});

test("MENU-004 Space on a link navigates once", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  await page.keyboard.press("Space");
  await expect.poll(() => page.evaluate(() => window.__hashes)).toEqual(["#a"]);
  await expect.poll(() => actions(page)).toEqual(["a"]);
});

for (const modifier of ["Shift", "ControlOrMeta"]) {
  test(`MENU-004 a ${modifier} click on a link keeps native modifier behaviour`, async () => {
    const page = await mount(menu({ body: linkBody() }), hashes);
    await open(page);
    const opened = page.context().waitForEvent("page", { timeout: 2000 }).catch(() => null);
    await page.keyboard.down(modifier);
    await press(item$(page, "c"));
    await page.keyboard.up(modifier);
    await expect.poll(() => actions(page)).toEqual(["c"]);
    const [detail] = await events(page, "action");
    if (modifier === "Shift") expect(detail.shift).toBe(true);
    else expect(detail.ctrl || detail.meta).toBe(true);
    // WebKit does not open a tab for a modified click on a same-document link (engine difference, gap G-5).
    const extra = await opened;
    if (test.info().project.name !== "webkit") expect(extra).not.toBeNull();
    await closeExtraPages(page);
  });
}

test("MENU-004 a target blank link opens a new page without duplicate actions", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  const opened = page.context().waitForEvent("page", { timeout: 3000 }).catch(() => null);
  await press(item$(page, "b"));
  await expect.poll(() => actions(page)).toEqual(["b"]);
  expect(await opened).not.toBeNull();
  await closeExtraPages(page);
  expect(await page.evaluate(() => location.hash)).toBe("");
});

test("MENU-004 a middle click produces no action", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  const opened = page.context().waitForEvent("page", { timeout: 1500 }).catch(() => null);
  const box = await item$(page, "c").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "middle" });
  await rendered(page);
  await opened;
  await closeExtraPages(page);
  expect(await actions(page)).toEqual([]);
  await expectOpen(page, true);
});

test("MENU-004 a link item closes the tree even in a multiple menu", async () => {
  const page = await mount(menu({ body: linkBody(), root: 'selection-mode="multiple"' }), hashes);
  await open(page);
  await press(item$(page, "a"));
  await expectOpen(page, false);
});

test("MENU-004 a disabled link neither navigates nor acts", async () => {
  const page = await mount(menu({ body: linkBody({ a: 'aria-disabled="true"' }) }), hashes);
  await open(page);
  await press(item$(page, "a"));
  await frame();
  expect(await page.evaluate(() => window.__hashes)).toEqual([]);
  expect(await actions(page)).toEqual([]);
});

test("MENU-004 closing after a link waits for the browser's activation", async () => {
  const page = await mount(menu({ body: linkBody() }), hashes);
  await open(page);
  await press(item$(page, "a"));
  await expectOpen(page, false);
  expect((await page.evaluate(() => window.__clicks))[0][1]).toBe(true);
});

// ----------------------------------------------------------------- MENU-005

const FONT = [["bold", "Bold"], ["italic", "Italic"], ["underline", "Underline"]];
const sectioned = (attrs = "") =>
  section("view", "View", item("list", "List") + item("grid", "Grid"), attrs) +
  section("sort", "Sort", item("name", "Name") + item("date", "Date"), attrs);
const checked = (page, key) => item$(page, key).getAttribute("aria-checked");
const valueRequests = async (page) => (await events(page, "value-request")).map((e) => [e.value, e.reason, e.key, e.channel]);
const valueChanges = async (page) => (await events(page, "value-change")).map((e) => e.value);
/** Page-side host for the root channel: `mode` is accept, second, sync or veto; `selected` makes it controlled. */
const selectionHost = (root, { mode, selected }) => {
  const element = root.querySelector("ui-menu");
  if (selected) element.options = { selectedKeys: new Set(selected) };
  element.addEventListener("ui-value-request", (event) => {
    if (mode === "second") window.__n = (window.__n ?? 0) + 1;
    if (mode === "accept" || mode === "sync" || (mode === "second" && window.__n === 2)) {
      element.options = { ...element.options, selectedKeys: new Set(event.detail.value) };
    }
    if (mode === "veto") event.preventDefault();
  });
};

test("MENU-005 roles follow the channel mode: none", async () => {
  const page = await mount(menu({ body: items(FONT) }));
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitem");
  expect(await checked(page, "bold")).toBeNull();
});

test("MENU-005 roles follow the channel mode: single", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="single"' }));
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitemradio");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "false");
});

test("MENU-005 roles follow the channel mode: multiple, and a submenu trigger stays a menuitem", async () => {
  const page = await mount(menu({ body: items(FONT) + submenu("more", "More", item("a", "A")), root: 'selection-mode="multiple"' }));
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitemcheckbox");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "false");
  await expect(item$(page, "more")).toHaveAttribute("role", "menuitem");
  expect(await checked(page, "more")).toBeNull();
});

test("MENU-005 single selection commits and closes", async () => {
  const page = await mount(menu({ body: sectioned('data-ui-selection-mode="single"') }));
  await open(page);
  await press(item$(page, "grid"));
  await expect.poll(() => valueRequests(page)).toEqual([[["grid"], "pointer", "grid", "view"]]);
  await expect.poll(() => valueChanges(page)).toEqual([["grid"]]);
  expect(await names(page)).toEqual(expect.arrayContaining(["value-request", "value-change", "action"]));
  await expectOpen(page, false);
  await expect(item$(page, "grid")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "grid")).toHaveAttribute("data-ui-state", /selected/);
});

test("MENU-005 clicking the selected radio item deselects it", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="single"' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: ["bold"] }; });
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
  await open(page);
  await press(item$(page, "bold"));
  await expect.poll(() => valueRequests(page)).toEqual([[[], "pointer", "bold", null]]);
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "false");
});

test("MENU-005 disallowEmptySelection keeps the last single selection", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="single" disallow-empty-selection' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: ["bold"] }; });
  await open(page);
  await press(item$(page, "bold"));
  await frame();
  expect(await valueRequests(page)).toEqual([]);
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
});

test("MENU-005 multiple selection toggles and reports collection order", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }));
  await open(page);
  await press(item$(page, "italic"));
  await press(item$(page, "bold"));
  await press(item$(page, "italic"));
  await expect.poll(() => valueRequests(page).then((r) => r.map((x) => x[0]))).toEqual([["italic"], ["bold", "italic"], ["bold"]]);
  await expectOpen(page, true);
  expect(await valueChanges(page)).toEqual([["italic"], ["bold", "italic"], ["bold"]]);
});

test("MENU-005 multiple refuses to remove the last key when empty is disallowed", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple" disallow-empty-selection' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: ["bold"] }; });
  await open(page);
  await press(item$(page, "bold"));
  await frame();
  expect(await valueRequests(page)).toEqual([]);
  await press(item$(page, "italic"));
  await press(item$(page, "bold"));
  await expect.poll(() => valueRequests(page).then((r) => r.map((x) => x[0]))).toEqual([["bold", "italic"], ["italic"]]);
});

test("MENU-005 select-all marks every enabled item", async () => {
  const page = await mount(menu({ body: items(FONT, { italic: "disabled" }), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: "all" }; });
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "false");
  await expect(item$(page, "underline")).toHaveAttribute("aria-checked", "true");
  expect(await page.evaluate(() => document.querySelector("ui-menu").selectedKeys())).toBe("all");
});

test("MENU-005 toggling one item out of all gives explicit keys", async () => {
  const page = await mount(menu({ body: items(FONT, { italic: "disabled" }), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: "all" }; });
  await open(page);
  await press(item$(page, "bold"));
  await expect.poll(() => valueRequests(page).then((r) => r.map((x) => x[0]))).toEqual([["underline"]]);
});

test("MENU-005 a controlled channel changes only when the host accepts", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), selectionHost, { mode: "accept", selected: ["bold"] });
  await open(page);
  await press(item$(page, "italic"));
  await expect.poll(() => valueRequests(page)).toEqual([[["bold", "italic"], "pointer", "italic", null]]);
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => valueChanges(page)).toEqual([["bold", "italic"]]);
});

test("MENU-005 a controlled host that does not accept leaves the selection", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { selectedKeys: new Set(["bold"]) }; });
  await open(page);
  await press(item$(page, "italic"));
  await expect.poll(() => valueRequests(page).then((r) => r.length)).toBe(1);
  await frame();
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "false");
  expect(await valueChanges(page)).toEqual([]);
});

test("MENU-005 a second gesture replaces the pending controlled request", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), selectionHost, { mode: "second", selected: [] });
  await open(page);
  await press(item$(page, "italic"));
  await press(item$(page, "underline"));
  await expect(item$(page, "underline")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "false");
  expect(await valueChanges(page)).toEqual([["underline"]]);
});

test("MENU-005 a synchronous host assignment commits once", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), selectionHost, { mode: "sync", selected: [] });
  await open(page);
  await press(item$(page, "italic"));
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await frame();
  expect(await valueChanges(page)).toEqual([["italic"]]);
});

test("MENU-005 cancelling an uncontrolled request keeps the previous selection", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), selectionHost, { mode: "veto" });
  await open(page);
  await press(item$(page, "italic"));
  await expect.poll(() => valueRequests(page).then((r) => r.length)).toBe(1);
  await frame();
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "false");
  expect(await valueChanges(page)).toEqual([]);
});

test("MENU-005 selected keys that are not rendered are kept and projected on arrival", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { selectedKeys: new Set(["zeta"]) }; });
  await page.evaluate(() => {
    const row = document.createElement("div");
    row.setAttribute("role", "none");
    row.innerHTML = '<button type="button" data-ui-part="item" data-ui-key="zeta">Zeta</button>';
    document.getElementById("m").append(row);
  });
  await expect(item$(page, "zeta")).toHaveAttribute("aria-checked", "true");
  expect(await valueRequests(page)).toEqual([]);
});

test("MENU-005 sections hold independent selections", async () => {
  const page = await mount(menu({ body: sectioned('data-ui-selection-mode="single"') }));
  await open(page);
  await press(item$(page, "grid"));
  await expect.poll(() => valueRequests(page)).toEqual([[["grid"], "pointer", "grid", "view"]]);
  await open(page);
  await press(item$(page, "date"));
  await expect.poll(() => valueRequests(page)).toEqual([[["grid"], "pointer", "grid", "view"], [["date"], "pointer", "date", "sort"]]);
  await expect(item$(page, "grid")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "date")).toHaveAttribute("aria-checked", "true");
});

test("MENU-005 a section's key names its channel and sections stay separate", async () => {
  const page = await mount(menu({ body: sectioned('data-ui-selection-mode="multiple"') }));
  await open(page);
  await press(item$(page, "list"));
  await press(item$(page, "name"));
  await expect.poll(() => valueRequests(page).then((r) => r.map((x) => x[3]))).toEqual(["view", "sort"]);
  expect(await page.evaluate(() => [document.querySelector("ui-menu").selectedKeys("view"), document.querySelector("ui-menu").selectedKeys("sort")].map((s) => [...s]))).toEqual([["list"], ["name"]]);
});

test("MENU-005 a section without its own mode shares the menu channel", async () => {
  const page = await mount(menu({ body: item("x", "X") + section("loose", "Loose", item("y", "Y")), root: 'selection-mode="multiple"' }));
  await open(page);
  await press(item$(page, "y"));
  await expect.poll(() => valueRequests(page)).toEqual([[["y"], "pointer", "y", null]]);
});

test("MENU-005 a section with mode none overrides the menu mode", async () => {
  const page = await mount(menu({ body: item("x", "X") + section("plain", "Plain", item("y", "Y"), 'data-ui-selection-mode="none"'), root: 'selection-mode="multiple"' }));
  await expect(item$(page, "x")).toHaveAttribute("role", "menuitemcheckbox");
  await expect(item$(page, "y")).toHaveAttribute("role", "menuitem");
});

test("MENU-005 a submenu level has its own selection channel", async () => {
  const page = await mount(menu({ body: items() + submenu("share", "Share", item("mail", "Mail") + item("copy", "Copy")) }), (root) => { root.querySelector("ui-menu").options = { channels: { share: { selectionMode: "single" } } }; });
  await expect(item$(page, "mail")).toHaveAttribute("role", "menuitemradio");
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await press(item$(page, "copy"));
  await expect.poll(() => valueRequests(page)).toEqual([[["copy"], "pointer", "copy", "share"]]);
  await expectOpen(page, false);
  await expectOpen(page, false, "#share-menu");
});

test("MENU-005 changing the selection mode rewrites roles and keeps the keys", async () => {
  const page = await mount(menu({ body: items(FONT) }), (root) => { root.querySelector("ui-menu").options = { selectionMode: "multiple", defaultSelectedKeys: ["bold"] }; });
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitemcheckbox");
  await page.evaluate(() => { document.querySelector("ui-menu").options = { selectionMode: "none", defaultSelectedKeys: ["bold"] }; });
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitem");
  expect(await checked(page, "bold")).toBeNull();
  await page.evaluate(() => { document.querySelector("ui-menu").options = { selectionMode: "single", defaultSelectedKeys: ["bold"] }; });
  await expect(item$(page, "bold")).toHaveAttribute("role", "menuitemradio");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
});

for (const [name, first, second] of [
  ["root uncontrolled to controlled", {}, { selectedKeys: ["bold"] }],
  ["root controlled to uncontrolled", { selectedKeys: ["bold"] }, {}],
  ["a named channel uncontrolled to controlled", { channels: { share: { selectionMode: "single" } } }, { channels: { share: { selectionMode: "single", selectedKeys: [] } } }],
  ["a named channel controlled to uncontrolled", { channels: { share: { selectionMode: "single", selectedKeys: [] } } }, { channels: { share: { selectionMode: "single" } } }],
]) {
  test(`MENU-005 a control-mode switch is rejected: ${name}`, async () => {
    const page = await mount(menu({ body: items(FONT) + submenu("share", "Share", item("mail", "Mail")) }), (root, options) => { root.querySelector("ui-menu").options = options; }, first);
    const outcome = await page.evaluate((next) => {
      const element = document.querySelector("ui-menu");
      try { element.options = next; return "accepted"; } catch (error) { return error.name; }
    }, second);
    expect(outcome).toBe("TypeError");
    expect(await page.evaluate(() => document.querySelector("ui-menu").getAttribute("data-ui-ready"))).toBe("true");
  });
}

test("MENU-005 defaultSelectedKeys applies once", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { defaultSelectedKeys: ["bold"] }; });
  await open(page);
  await press(item$(page, "italic"));
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await page.evaluate(() => { document.querySelector("ui-menu").options = { selectionMode: "multiple", defaultSelectedKeys: ["bold"] }; });
  await frame();
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
});

test("MENU-005 a host update emits no value change", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { selectedKeys: new Set() }; });
  await page.evaluate(() => { document.querySelector("ui-menu").options = { selectedKeys: new Set(["bold"]) }; });
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
  await frame();
  expect(await events(page, "value-change")).toEqual([]);
  expect(await events(page, "value-request")).toEqual([]);
});

test("MENU-005 keys are strings and survive punctuation", async () => {
  const page = await mount(menu({ body: items([["1", "One"], ["a b", "Space"], ["x/y", "Slash"]]), root: 'selection-mode="multiple"' }));
  await open(page);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => valueRequests(page).then((r) => r.map((x) => x[0]))).toEqual([["1"], ["1", "x/y"]]);
});

// ----------------------------------------------------------------- MENU-006

const closeMenu = (mode) => menu({ body: items(FONT), root: mode === "none" ? "" : `selection-mode="${mode}"` });
const expectDismissed = async (page, dismissed) => {
  if (dismissed) await expectOpen(page, false);
  else {
    await rendered(page);
    await frame();
    await expectOpen(page, true);
  }
};

for (const [reason, expected] of [
  ["pointer", { none: true, single: true, multiple: false }],
  ["Enter", { none: true, single: true, multiple: true }],
  ["Space", { none: true, single: false, multiple: false }],
]) {
  for (const mode of ["none", "single", "multiple"]) {
    test(`MENU-006 the default close rule: ${reason} on a ${mode} channel ${expected[mode] ? "closes" : "stays open"}`, async () => {
      const page = await mount(closeMenu(mode));
      await open(page);
      if (reason === "pointer") await press(item$(page, "italic"));
      else await page.keyboard.press(reason);
      await expect.poll(async () => (await events(page, "action")).length).toBe(1);
      await expectDismissed(page, expected[mode]);
    });
  }
}

for (const [value, mode, closes] of [["false", "none", false], ["true", "multiple", true]]) {
  test(`MENU-006 an item attribute of ${value} overrides the default`, async () => {
    const page = await mount(menu({ body: items(FONT, { bold: `data-ui-close-on-select="${value}"` }), root: mode === "none" ? "" : `selection-mode="${mode}"` }));
    await open(page);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await events(page, "action")).length).toBe(1);
    await expectDismissed(page, closes);
  });
}

test("MENU-006 a section attribute beats the menu option", async () => {
  const page = await mount(menu({ body: section("s", "S", items(FONT), 'data-ui-close-on-select="true"') }), (root) => { root.querySelector("ui-menu").options = { shouldCloseOnSelect: false }; });
  await open(page);
  await page.keyboard.press("Enter");
  await expectDismissed(page, true);
});

test("MENU-006 an item attribute beats the section and the menu option beats the default", async () => {
  const page = await mount(menu({ body: section("s", "S", items(FONT, { bold: 'data-ui-close-on-select="false"' }), 'data-ui-close-on-select="true"') }), (root) => { root.querySelector("ui-menu").options = { shouldCloseOnSelect: true }; });
  await open(page);
  await page.keyboard.press("Enter");
  await expectDismissed(page, false);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expectDismissed(page, true);
});

test("MENU-006 a selection that does not close still fires one action and keeps focus", async () => {
  const page = await mount(closeMenu("multiple"));
  await open(page);
  await press(item$(page, "italic"));
  await expect.poll(async () => (await events(page, "action")).length).toBe(1);
  await rendered(page);
  await expectOpen(page, true);
  await expectFocus(page, "italic");
  expect(await changes(page)).toEqual([true]);
});

test("MENU-006 a controlled host can refuse the close after selection", async () => {
  const page = await mount(menu({ body: items(FONT) }), (root) => { root.querySelector("ui-menu").options = { open: true }; });
  await expectOpen(page, true);
  await page.keyboard.press("Tab").catch(() => undefined);
  await item$(page, "bold").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => requests(page)).toContainEqual([false, "command"]);
  await rendered(page);
  await expectOpen(page, true);
});

test("MENU-006 selecting in a submenu closes the whole tree, deepest level first", async () => {
  const page = await mount(menu({ body: withSub() }));
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("End");
  await expectFocus(page, "more");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "a");
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual(["share", "more"]);
  await clearLog(page);
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await events(page, "open-change")).filter((e) => !e.open).length).toBe(3);
  expect((await events(page, "open-change")).filter((e) => !e.open).map((e) => e.level)).toEqual([2, 1, 0]);
  await expectOpen(page, false, "#share-menu");
  await expectOpen(page, false, "#more-menu");
});

// ----------------------------------------------------------------- MENU-007

/** Sibling submenus and a wide plain item below them, for hover and corridor geometry. */
const hoverBody = () =>
  submenu("share", "Share", item("mail", "Mail") + item("copy", "Copy link")) +
  item("wide", "A wide sibling item whose label is long enough to reach under the submenu");
const move = async (page, x, y) => {
  await page.mouse.move(x, y);
  await suite.advance(60);
};
const centre = async (page, key) => {
  const box = await item$(page, key).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};
const submenuOpen = (page, id = "share-menu") => isOpen(page, `#${id}`);
/** Move onto `key` with a few small steps (the first pointer event after an open only sets the baseline). */
async function hoverOnto(page, key) {
  const { x, y } = await centre(page, key);
  await page.mouse.move(x - 4, y, { steps: 2 });
  await page.mouse.move(x, y, { steps: 2 });
}

test("MENU-007 hovering a submenu trigger opens it after 200 ms", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(199);
  expect(await submenuOpen(page)).toBe(false);
  await suite.advance(1);
  await expectOpen(page, true, "#share-menu");
  await expectFocus(page, "share");
});

test("MENU-007 a hover open does not move focus into the submenu", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  expect(await page.evaluate(() => document.getElementById("share-menu").contains(document.activeElement))).toBe(false);
});

for (const [name, attributes, init, delay] of [
  ["the option", "", (root) => { root.querySelector("ui-menu").options = { submenuDelay: 50 }; }, 50],
  ["the wrapper override", 'data-ui-delay="500"', null, 500],
]) {
  test(`MENU-007 the delay follows ${name}`, async () => {
    const page = await mount(menu({ body: submenu("share", "Share", item("mail", "Mail"), { wrapper: attributes }) + item("rest", "Rest") }), init);
    await open(page);
    await hoverOnto(page, "share");
    await suite.advance(delay - 1);
    expect(await submenuOpen(page)).toBe(false);
    await suite.advance(1);
    await expectOpen(page, true, "#share-menu");
  });
}

test("MENU-007 leaving the trigger before the delay cancels the open", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  await hoverOnto(page, "wide");
  await suite.advance(1000);
  expect(await submenuOpen(page)).toBe(false);
});

test("MENU-007 switching to another submenu trigger keeps one open path", async () => {
  const page = await mount(menu({ body: submenu("one", "One", item("a", "A")) + submenu("two", "Two", item("b", "B")) + item("rest", "Rest") }));
  await open(page);
  await hoverOnto(page, "one");
  await suite.advance(200);
  await expectOpen(page, true, "#one-menu");
  await hoverOnto(page, "two");
  await expectOpen(page, false, "#one-menu");
  await suite.advance(200);
  await expectOpen(page, true, "#two-menu");
  expect(await page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual(["two"]);
});

test("MENU-007 hovering a plain sibling closes the open submenu", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  const box = await item$(page, "wide").boundingBox();
  await page.mouse.move(box.x + 10, box.y + box.height / 2, { steps: 2 });
  await page.mouse.move(box.x + 14, box.y + box.height / 2, { steps: 2 });
  await expectOpen(page, false, "#share-menu");
  await expectFocus(page, "wide");
});

test("MENU-007 clicking a submenu trigger opens it now without an action", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await press(item$(page, "share"));
  await expectOpen(page, true, "#share-menu");
  await expectFocus(page, "share");
  expect(await events(page, "action")).toEqual([]);
  expect(await events(page, "value-request")).toEqual([]);
});

for (const key of ["ArrowRight", "Enter", "Space"]) {
  test(`MENU-007 ${key} on a submenu trigger opens it at its first item`, async () => {
    const page = await mount(menu({ body: hoverBody() }));
    await open(page);
    await expectFocus(page, "share");
    await page.keyboard.press(key);
    await expectOpen(page, true, "#share-menu");
    await expectFocus(page, "mail");
    expect(await events(page, "action")).toEqual([]);
  });
}

test("MENU-007 ArrowRight on an open submenu trigger enters it", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
});

test("MENU-007 ArrowLeft closes the submenu and returns focus to its trigger", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("ArrowLeft");
  await expectOpen(page, false, "#share-menu");
  await expectFocus(page, "share");
  await expectOpen(page, true);
});

/** Walk the pointer from the trigger's centre towards a point inside the submenu, 60 ms per step. */
async function walk(page, from, to, steps = 6) {
  for (let i = 1; i <= steps; i += 1) await move(page, from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
}

test("MENU-007 moving towards the submenu does not close it", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  const from = await centre(page, "share");
  const to = await centre(page, "copy");
  await move(page, from.x, from.y);
  await walk(page, from, { x: to.x - 4, y: to.y }, 6);
  expect(await submenuOpen(page)).toBe(true);
  await expectFocus(page, "share");
});

test("MENU-007 moving away from the submenu closes it", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  const from = await centre(page, "share");
  const wide = await item$(page, "wide").boundingBox();
  await move(page, from.x, from.y);
  await walk(page, from, { x: wide.x + 6, y: wide.y + wide.height / 2 }, 5);
  await expectOpen(page, false, "#share-menu");
});

test("MENU-007 a stalled transit re-evaluates the hover after the timeout", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  const from = await centre(page, "share");
  const to = await centre(page, "copy");
  const submenuBox = await rect(page, "#share-menu");
  await move(page, from.x, from.y);
  // Stop over the wide sibling just left of the submenu: the last move was towards it, then nothing moves.
  await walk(page, from, { x: submenuBox.left - 3, y: to.y }, 6);
  await suite.advance(1000);
  await suite.advance(100);
  await expectOpen(page, false, "#share-menu");
});

const transitRect = { left: 100, right: 200, top: 0, bottom: 100 };
const classify = (page, moves) =>
  page.evaluate(async ([url, list, rect]) => {
    const { towardsSubmenu } = await import(url);
    return list.map(([from, to, side]) => towardsSubmenu(from, to, rect, side));
  }, [BEHAVIOUR, moves, transitRect]);

test("MENU-007 the transit test accepts moves towards the submenu", async () => {
  const result = await classify(suite.page, [
    [{ x: 0, y: 50 }, { x: 50, y: 50 }, "right"],
    [{ x: 300, y: 50 }, { x: 250, y: 50 }, "left"],
  ]);
  expect(result).toEqual([true, true]);
});

test("MENU-007 the transit test rejects moves away from the submenu", async () => {
  const result = await classify(suite.page, [
    [{ x: 0, y: 50 }, { x: -50, y: 50 }, "right"],
    [{ x: 0, y: 50 }, { x: 0, y: 400 }, "right"],
  ]);
  expect(result).toEqual([false, false]);
});

for (const [name, attrs, init] of [
  ["native disabled", { wrapper: "", trigger: "disabled" }, null],
  ["disabledKeys", { wrapper: "", trigger: "" }, (root) => { root.querySelector("ui-menu").options = { disabledKeys: ["share"] }; }],
]) {
  test(`MENU-007 a disabled submenu trigger cannot open (${name})`, async () => {
    const page = await mount(menu({ body: submenu("share", "Share", item("mail", "Mail"), attrs) + item("rest", "Rest") }), init);
    await open(page);
    await page.keyboard.press("End");
    await hoverOnto(page, "share");
    await suite.advance(1000);
    await press(item$(page, "share"));
    await suite.advance(300);
    expect(await submenuOpen(page)).toBe(false);
    expect(await actions(page)).toEqual([]);
  });
}

test("MENU-007 nested submenus keep one path and close deepest first", async () => {
  const page = await mount(menu({ body: withSub() }));
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("End");
  await expectFocus(page, "more");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "a");
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual(["share", "more"]);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual(["share"]);
  await expectOpen(page, true, "#share-menu");
});

test("MENU-007 closing the root closes every open submenu", async () => {
  const page = await mount(menu({ body: withSub() }));
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("End");
  await expectFocus(page, "more");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "a");
  await page.evaluate(() => document.querySelector("ui-menu").hide());
  await expectOpen(page, false);
  await expectOpen(page, false, "#share-menu");
  await expectOpen(page, false, "#more-menu");
});

test("MENU-007 a hover timer firing after the tree closed does nothing", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await suite.advance(500);
  expect(await submenuOpen(page)).toBe(false);
  await expectOpen(page, false);
});

test("MENU-007 the submenu trigger projects its open state", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await expect(item$(page, "share")).toHaveAttribute("aria-haspopup", "menu");
  await expect(item$(page, "share")).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await expect(item$(page, "share")).toHaveAttribute("aria-expanded", "true");
  await expect(item$(page, "share")).toHaveAttribute("aria-controls", "share-menu");
  await expect(item$(page, "share")).toHaveAttribute("data-ui-state", /expanded/);
  expect(await attribute(page, "[data-ui-part=submenu]", "data-ui-state")).toBe("open");
  await expect(item$(page, "share")).not.toHaveAttribute("data-ui-state", /highlighted/);
  await expect(item$(page, "mail")).toHaveAttribute("data-ui-state", /highlighted/);
});

test("MENU-007 focus leaving a submenu closes it without stealing focus", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await item$(page, "wide").focus();
  await expectOpen(page, false, "#share-menu");
  await expectFocus(page, "wide");
});

// ----------------------------------------------------------------- MENU-008

test("MENU-008 submenu keys follow RTL: ArrowLeft opens and ArrowRight closes", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'dir="rtl"' }));
  await open(page);
  await expectFocus(page, "share");
  await page.keyboard.press("ArrowLeft");
  await expectOpen(page, true, "#share-menu");
  await expectFocus(page, "mail");
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, false, "#share-menu");
  await expectFocus(page, "share");
});

test("MENU-008 the LTR opening key does nothing in RTL", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'dir="rtl"' }));
  await open(page);
  await page.keyboard.press("ArrowRight");
  await frame();
  await expectOpen(page, false, "#share-menu");
  await expectFocus(page, "share");
});

test("MENU-008 vertical navigation is unchanged in RTL", async () => {
  const page = await mount(menu({ root: 'dir="rtl"' }));
  await open(page);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "duplicate");
  await page.keyboard.press("End");
  await expectFocus(page, "delete");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "archive");
  await page.keyboard.press("Home");
  await expectFocus(page, "rename");
});

test("MENU-008 the submenu opens on the inline-end side in RTL", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'dir="rtl"' }));
  await open(page);
  await page.keyboard.press("ArrowLeft");
  await expectOpen(page, true, "#share-menu");
  const trigger$ = await rect(page, '[data-ui-key="share"]');
  const popup = await rect(page, "#share-menu");
  expect(popup.right).toBeLessThanOrEqual(trigger$.left + 1);
});

test("MENU-008 the transit corridor mirrors in RTL", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'dir="rtl"' }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  const from = await centre(page, "share");
  const submenuBox = await rect(page, "#share-menu");
  const to = await centre(page, "copy");
  await move(page, from.x, from.y);
  await walk(page, from, { x: submenuBox.right + 3, y: to.y }, 6);
  expect(await submenuOpen(page)).toBe(true);
  await expectFocus(page, "share");
});

test("MENU-008 a runtime direction change applies to the next key", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await page.evaluate(() => document.querySelector("ui-menu").setAttribute("dir", "rtl"));
  await page.keyboard.press("ArrowLeft");
  await expectOpen(page, true, "#share-menu");
});

// ----------------------------------------------------------------- MENU-009

async function openShare(page) {
  await open(page);
  await expectFocus(page, "share");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
}

test("MENU-009 Escape closes only the active child menu", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#share-menu");
  await expectOpen(page, true);
  await expectFocus(page, "share");
});

test("MENU-009 a second Escape closes the root and restores focus", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#share-menu");
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("MENU-009 Escape closes a hover-opened submenu from its trigger item", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#share-menu");
  await expectOpen(page, true);
});

test("MENU-009 a parent dialog stays open until its own dismissal", async () => {
  const page = await mount(`<dialog id="dlg">${menu({ body: hoverBody() })}</dialog>`);
  await page.evaluate(() => document.getElementById("dlg").showModal());
  await openShare(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false, "#share-menu");
  expect(await page.evaluate(() => document.getElementById("dlg").open)).toBe(true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await page.evaluate(() => document.getElementById("dlg").open)).toBe(true);
  await trigger(page).focus();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.getElementById("dlg").open)).toBe(false);
});

test("MENU-009 an Escape that closes a level is consumed", async () => {
  const page = await mount(menu());
  await open(page);
  // Registered after the open, so it runs after the popover's own document listener (bubble order).
  await page.evaluate(() => {
    window.__escapes = [];
    window.__escapeListener = (event) => { if (event.key === "Escape") window.__escapes.push(event.defaultPrevented); };
    document.addEventListener("keydown", window.__escapeListener);
  });
  suite.trackHostCleanup(() => page.evaluate(() => { document.removeEventListener("keydown", window.__escapeListener); delete window.__escapeListener; delete window.__escapes; }));
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await page.evaluate(() => window.__escapes)).toEqual([true]);
});

test("MENU-009 a composing Escape does not close the menu", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "rename").evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true })));
  await frame();
  await expectOpen(page, true);
});

test("MENU-009 Escape is requested with the reason escape", async () => {
  const page = await mount(menu());
  await open(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[true, "trigger"], [false, "escape"]]);
});

// ----------------------------------------------------------------- MENU-010

const ROOM = '<canvas width="1" height="220"></canvas><br><p id="out">Outside text</p>';

test("MENU-010 an outside press on a focusable element keeps that focus", async () => {
  const page = await mount(menu({ after: AFTER }));
  await open(page);
  await press(page.locator("#after"));
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("after");
});

test("MENU-010 an outside press on non-focusable content closes the menu and focus returns to the trigger", async () => {
  // The popover restores focus when the press left it on the body (it still owns focus): source parity.
  const page = await mount(menu({ after: ROOM }));
  await open(page);
  await press(page.locator("#out"));
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("MENU-010 a press that starts inside the menu does not dismiss it", async () => {
  const page = await mount(menu({ after: ROOM }));
  await open(page);
  await press(item$(page, "archive"), { release: false });
  const out = await page.locator("#out").boundingBox();
  await page.mouse.move(out.x + 5, out.y + 5, { steps: 3 });
  await page.mouse.up();
  await rendered(page);
  await expectOpen(page, true);
  expect(await actions(page)).toEqual([]);
});

test("MENU-010 a press on the parent menu closes the submenu first", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await clearLog(page);
  await press(item$(page, "wide"));
  await expect.poll(() => actions(page)).toEqual(["wide"]);
  await expect.poll(async () => (await events(page, "open-change")).filter((e) => !e.open).map((e) => e.level)).toEqual([1, 0]);
});

test("MENU-010 a press outside the tree closes every level", async () => {
  const page = await mount(menu({ body: hoverBody(), after: ROOM }));
  await openShare(page);
  await press(page.locator("#out"));
  await expectOpen(page, false);
  await expectOpen(page, false, "#share-menu");
});

test("MENU-010 Tab closes the menu and continues from the trigger", async () => {
  const page = await mount(menu({ after: AFTER + '<input id="after2" aria-label="After two">' }));
  await open(page);
  await page.keyboard.press("Tab");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("after");
  await page.keyboard.press("Tab");
  await expect.poll(() => active(page)).toBe("after2");
});

test("MENU-010 Shift+Tab closes the menu and continues backwards", async () => {
  const page = await mount('<input id="before" aria-label="Before">' + menu());
  await open(page);
  await page.keyboard.press("Shift+Tab");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("before");
});

test("MENU-010 Tab in a submenu closes the whole tree", async () => {
  const page = await mount(menu({ body: hoverBody(), after: AFTER }));
  await openShare(page);
  await page.keyboard.press("Tab");
  await expectOpen(page, false);
  await expectOpen(page, false, "#share-menu");
  await expect.poll(() => active(page)).toBe("after");
});

test("MENU-010 Tab from a context menu continues from the opener's focus", async () => {
  const page = await mount('<input id="before" aria-label="Before">' + ctxMenu());
  await page.locator("#before").focus();
  await trigger(page).evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 40 })));
  await expectOpen(page, true);
  await page.evaluate(() => document.querySelector('[data-ui-key="rename"]').focus());
  await page.keyboard.press("Tab");
  await expectOpen(page, false);
  await expect.poll(() => active(page)).toBe("trigger");
});

test("MENU-010 host intent does not resurrect a menu the platform closed", async () => {
  const page = await mount(menu(), (root) => { root.querySelector("ui-menu").options = { open: true }; });
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("m").hidePopover());
  await expectOpen(page, false);
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, open: true }; });
  await frame();
  await expectOpen(page, false);
});

test("MENU-010 host intent reopens when it moves false then true", async () => {
  const page = await mount(menu(), (root) => { root.querySelector("ui-menu").options = { open: true }; });
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("m").hidePopover());
  await expectOpen(page, false);
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, open: false }; });
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, open: true }; });
  await expectOpen(page, true);
});

test("MENU-010 a controlled host can refuse an outside press", async () => {
  const page = await mount(menu({ after: ROOM }), (root) => { root.querySelector("ui-menu").options = { open: true }; });
  await expectOpen(page, true);
  await press(page.locator("#out"));
  await expect.poll(() => requests(page)).toContainEqual([false, "outside-press"]);
  await rendered(page);
  await expectOpen(page, true);
});

test("MENU-010 focus moving outside closes the menu without restoring", async () => {
  const page = await mount(menu({ after: AFTER }));
  await open(page);
  await page.locator("#after").focus();
  await expectOpen(page, false);
  await expect.poll(() => requests(page)).toContainEqual([false, "focus-out"]);
  await expect.poll(() => active(page)).toBe("after");
});

test("MENU-010 an open root menu prevents document scrolling and restores it", async () => {
  const page = await mount(menu({ after: '<canvas width="1" height="2400"></canvas>' }));
  const overflow = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowY);
  expect(await overflow()).toBe("visible");
  await open(page);
  expect(await overflow()).toBe("hidden");
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(overflow).toBe("visible");
});

test("MENU-010 outside content is hidden from assistive technology while open and restored", async () => {
  const page = await mount(menu({ after: AFTER }));
  await open(page);
  await expect(page.locator("#after")).toHaveAttribute("aria-hidden", "true");
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => attribute(page, "#after", "aria-hidden")).toBeNull();
});

test("MENU-010 scrolling the root popup closes a submenu but not the root", async () => {
  const body = items(Array.from({ length: 40 }, (_, i) => [`k${i}`, `Item ${i}`])) + submenu("share", "Share", item("mail", "Mail"));
  const page = await mount(menu({ body }));
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "share");
  await rendered(page);
  await rendered(page);
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await clearLog(page);
  // Focus already scrolled the popup a little in some engines, so move it to whichever end it is not at.
  await page.evaluate(() => { const popup = document.getElementById("m"); popup.scrollTop = popup.scrollTop > 0 ? 0 : 40; });
  await expectOpen(page, false, "#share-menu");
  await rendered(page);
  await expectOpen(page, true);
});

// ----------------------------------------------------------------- MENU-011

test("MENU-011 sections and headers are non-item groups", async () => {
  const page = await mount(menu({ body: section("view", "View", item("list", "List"), 'data-ui-selection-mode="single"') + item("tail", "Tail") }));
  await expect(page.locator('[data-ui-part="section"]')).toHaveAttribute("role", "group");
  const labelledby = await attribute(page, '[data-ui-part="section"]', "aria-labelledby");
  expect(labelledby).toBeTruthy();
  await expect(page.locator('[data-ui-part="header"]')).toHaveAttribute("role", "presentation");
  expect(await attribute(page, '[data-ui-part="header"]', "id")).toBe(labelledby);
  await open(page);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "tail");
});

test("MENU-011 a header never takes focus when pressed", async () => {
  const page = await mount(menu({ body: section("view", "View", item("list", "List")) }));
  await open(page);
  await press(page.locator('[data-ui-part="header"]'));
  await expectFocus(page, "list");
});

for (const [name, markup] of [["a native hr", "<hr>"], ["a separator part", '<div data-ui-part="separator"></div>']]) {
  test(`MENU-011 separators are skipped (${name})`, async () => {
    const page = await mount(menu({ body: item("one", "One") + markup + item("two", "Two") }));
    if (name === "a separator part") await expect(page.locator('[data-ui-part="separator"]')).toHaveAttribute("role", "separator");
    await open(page);
    await page.keyboard.press("ArrowDown");
    await expectFocus(page, "two");
    await page.keyboard.press("t");
    await expectFocus(page, "two");
  });
}

const rich = () =>
  row('<button type="button" data-ui-part="item" data-ui-key="rename"><span data-ui-part="label">Rename</span><span data-ui-part="description">Change the name</span><kbd data-ui-part="shortcut">F2</kbd><span data-ui-part="indicator">*</span></button>') + item("other", "Other");

test("MENU-011 shortcut text registers no shortcut and is described", async () => {
  const page = await mount(menu({ body: rich() }));
  await open(page);
  await page.keyboard.press("F2");
  await frame();
  expect(await actions(page)).toEqual([]);
  const described = await attribute(page, '[data-ui-key="rename"]', "aria-describedby");
  expect(described?.split(" ").length).toBe(2);
  const text = await page.evaluate(() => document.querySelector('[data-ui-key="rename"]').getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent));
  expect(text).toEqual(["Change the name", "F2"]);
});

test("MENU-011 shortcut text is not read as a second shortcut after the menu closes", async () => {
  const page = await mount(menu({ body: rich() }));
  await page.keyboard.press("F2");
  await frame();
  expect(await actions(page)).toEqual([]);
});

test("MENU-011 label and description parts name and describe the item", async () => {
  const page = await mount(menu({ body: rich() }));
  const named = await page.evaluate(() => { const el = document.querySelector('[data-ui-key="rename"]'); return document.getElementById(el.getAttribute("aria-labelledby")).textContent; });
  expect(named).toBe("Rename");
});

test("MENU-011 the indicator part is hidden from assistive technology", async () => {
  await mount(menu({ body: rich() }));
  await expect(suite.page.locator('[data-ui-part="indicator"]')).toHaveAttribute("aria-hidden", "true");
});

test("MENU-011 the empty part is shown only when the level has no item", async () => {
  const page = await mount(menu({ body: items([["one", "One"]]) + '<div data-ui-part="empty">Nothing</div>' }));
  await expect(page.locator('[data-ui-part="empty"]')).toHaveAttribute("hidden", "");
  await page.evaluate(() => document.querySelector('[data-ui-key="one"]').remove());
  await expect.poll(() => attribute(page, '[data-ui-part="empty"]', "hidden")).toBeNull();
  await expect(page.locator('[data-ui-part="empty"]')).toHaveAttribute("role", "menuitem");
  await expect(page.locator('[data-ui-part="empty"]')).toHaveAttribute("aria-disabled", "true");
});

test("MENU-011 the load-more part is not an item", async () => {
  const page = await mount(menu({ body: items([["one", "One"], ["two", "Two"]]) + '<div data-ui-part="load-more" data-ui-key="more"></div>' }));
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "two");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "one");
});

// ----------------------------------------------------------------- MENU-012

const loadBody = (count, extra = "") =>
  items(Array.from({ length: count }, (_, i) => [`k${i}`, `Item ${i}`])) + '<div data-ui-part="load-more" data-ui-key="more"><span>Loading</span></div><div data-ui-part="status"></div>' + extra;
const loadRequests = async (page) => (await events(page, "load-more")).map((e) => [e.key, e.value ?? e.reason, e.target]);
const setOptions = (page, patch) => page.evaluate((p) => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, ...p }; }, patch);
const append = (page, from, count) => page.evaluate(([start, n]) => {
  for (let i = start; i < start + n; i += 1) {
    const row = document.createElement("div");
    row.setAttribute("role", "none");
    row.innerHTML = `<button type="button" data-ui-part="item" data-ui-key="k${i}">Item ${i}</button>`;
    document.querySelector('[data-ui-part="load-more"]').parentElement.insertBefore(row, document.querySelector('[data-ui-part="load-more"]'));
  }
}, [from, count]);
const scrollPopup = (page, to) => page.evaluate((position) => { const el = document.getElementById("m"); el.scrollTop = position === "end" ? el.scrollHeight : position; }, to);

test("MENU-012 a visible sentinel requests more once when the popup opens", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await open(page);
  await expect.poll(() => loadRequests(page)).toEqual([["more", "sentinel", "more"]]);
  await rendered(page);
  expect((await events(page, "load-more")).length).toBe(1);
});

test("MENU-012 scrolling to the end requests more", async () => {
  const page = await mount(menu({ body: loadBody(150) }));
  await open(page);
  await rendered(page);
  expect(await events(page, "load-more")).toEqual([]);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
});

test("MENU-012 requests never overlap while loading", async () => {
  const page = await mount(menu({ body: loadBody(150) }));
  await open(page);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  await setOptions(page, { loading: true });
  await scrollPopup(page, 0);
  await rendered(page);
  await scrollPopup(page, "end");
  await rendered(page);
  await frame();
  expect((await events(page, "load-more")).length).toBe(1);
});

test("MENU-012 scrolling away and back repeatedly while loading makes no further request", async () => {
  const page = await mount(menu({ body: loadBody(150) }));
  await open(page);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  await setOptions(page, { loading: true });
  for (let i = 0; i < 3; i += 1) {
    await scrollPopup(page, 0);
    await rendered(page);
    await scrollPopup(page, "end");
    await rendered(page);
    await frame();
  }
  expect((await events(page, "load-more")).length).toBe(1);
});

test("MENU-012 a failed load does not loop", async () => {
  const page = await mount(menu({ body: loadBody(150) }));
  await open(page);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  await setOptions(page, { loading: true });
  await setOptions(page, { loading: false });
  await rendered(page);
  await frame();
  await frame();
  expect((await events(page, "load-more")).length).toBe(1);
});

test("MENU-012 scrolling away and back after a failed load retries", async () => {
  const page = await mount(menu({ body: loadBody(150) }));
  await open(page);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  await setOptions(page, { loading: true });
  await setOptions(page, { loading: false });
  await rendered(page);
  await scrollPopup(page, 0);
  await rendered(page);
  await scrollPopup(page, "end");
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(2);
});

test("MENU-012 arriving items rebuild the observer and keep focus by key", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await open(page);
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  await setOptions(page, { loading: true });
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "k1");
  await append(page, 3, 2);
  await setOptions(page, { loading: false });
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(2);
  await expectFocus(page, "k1");
  expect((await tabstops(page)).filter((value) => value === "0").length).toBe(1);
});

test("MENU-012 arriving items apply an existing selection without changing it", async () => {
  const page = await mount(menu({ body: loadBody(3), root: 'selection-mode="multiple"' }), (root) => { root.querySelector("ui-menu").options = { selectedKeys: new Set(["k3"]) }; });
  await open(page);
  await append(page, 3, 2);
  await expect(item$(page, "k3")).toHaveAttribute("aria-checked", "true");
  await expect(item$(page, "k4")).toHaveAttribute("aria-checked", "false");
  expect(await events(page, "value-request")).toEqual([]);
});

test("MENU-012 navigation uses the new order after items arrive", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "k2");
  await append(page, 3, 2);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "k3");
});

test("MENU-012 the loading state is projected", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await setOptions(page, { loading: true });
  await expect(page.locator('[data-ui-part="load-more"]')).toHaveAttribute("data-ui-activity", "loading");
  await expect(page.locator("#m")).toHaveAttribute("data-ui-activity", "loading");
  await expect(page.locator('[data-ui-part="load-more"]')).toHaveAttribute("role", "menuitem");
  await expect(page.locator('[data-ui-part="load-more"]')).toHaveAttribute("tabindex", "-1");
  await setOptions(page, { loading: false });
  await expect(page.locator('[data-ui-part="load-more"]')).toHaveAttribute("data-ui-activity", "idle");
  expect(await attribute(page, '[data-ui-part="load-more"]', "role")).toBeNull();
});

test("MENU-012 a key list marks only the named loaders", async () => {
  const body = loadBody(2) + submenu("share", "Share", item("mail", "Mail") + '<div data-ui-part="load-more" data-ui-key="more2"></div>', {});
  const page = await mount(menu({ body }));
  await setOptions(page, { loading: ["more"] });
  await expect(page.locator('[data-ui-key="more"]')).toHaveAttribute("data-ui-activity", "loading");
  await expect(page.locator('[data-ui-key="more2"]')).toHaveAttribute("data-ui-activity", "idle");
});

test("MENU-012 a submenu loader requests with its own key", async () => {
  const body = item("one", "One") + submenu("share", "Share", item("mail", "Mail") + '<div data-ui-part="load-more" data-ui-key="more2"></div>');
  const page = await mount(menu({ body }));
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await expect.poll(async () => (await events(page, "load-more")).map((e) => e.key)).toContain("more2");
});

test("MENU-012 a late load completion after removal changes nothing", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await open(page);
  await expect.poll(() => events(page, "load-more").then((list) => list.length)).toBe(1);
  const before = await lateCallbacks(page);
  await page.evaluate(() => {
    window.__detached = document.querySelector("ui-menu");
    window.__detached.remove();
  });
  await page.evaluate(() => { window.__detached.options = { loading: false }; });
  await frame();
  expect(await page.evaluate(() => window.__detached.__log.filter((e) => e.name === "load-more").length)).toBe(1);
  expect(await lateCallbacks(page)).toBeGreaterThanOrEqual(before);
  await page.evaluate(() => { delete window.__detached; });
});

// ----------------------------------------------------------------- MENU-013

test("MENU-013 removing an open menu leaves no popup or resource", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await page.evaluate(() => document.querySelector("ui-menu").remove());
  await frame();
  expect(await page.evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
  await expect.poll(() => active(page)).not.toBe("mail");
});

test("MENU-013 removal during a delayed submenu open leaves nothing behind", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  await page.evaluate(() => document.querySelector("ui-menu").remove());
  await suite.advance(500);
  expect(await page.evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
});

test("MENU-013 a late submenu timer after disconnect does nothing", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  await page.evaluate(() => { window.__menu = document.querySelector("ui-menu"); window.__parent = window.__menu.parentElement; window.__menu.remove(); });
  await suite.advance(500);
  await page.evaluate(() => { window.__parent.append(window.__menu); delete window.__menu; delete window.__parent; });
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await expectOpen(page, false);
  expect(await submenuOpen(page)).toBe(false);
});

test("MENU-013 removing an open submenu wrapper closes its popup", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await page.evaluate(() => document.querySelector("[data-ui-part=submenu]").remove());
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  expect(await page.evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual([]);
});

test("MENU-013 removing the trigger item of an open submenu is reported", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await openShare(page);
  await item$(page, "share").evaluate((el) => el.remove());
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one trigger part/)).length).toBe(1);
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "false");
  expect(await page.evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
});

test("MENU-013 no stale roving target remains after removal", async () => {
  const page = await mount(menu());
  await open(page);
  await item$(page, "rename").evaluate((el) => el.remove());
  await expect.poll(() => tabstops(page).then((list) => list.filter((value) => value === "0").length)).toBe(1);
  await expectFocus(page, "duplicate");
});

// ----------------------------------------------------------------- MENU-014

/** The same menu markup as a plain element, for direct attachment. */
const plain = (body = items()) =>
  `<div id="root"><button type="button" data-ui-part="trigger">Actions</button><div id="m" data-ui-part="popup" aria-label="Actions">${body}</div></div>`;

test("MENU-014 options assigned before upgrade are recovered", async () => {
  const page = await mountRaw(menu().replace("<ui-menu", "<ui-test-upgrade").replace("</ui-menu>", "</ui-test-upgrade>"), (root) => {
    root.querySelector("ui-test-upgrade").options = { trigger: "longPress" };
  });
  await page.evaluate(() => { customElements.define("ui-test-upgrade", class extends customElements.get("ui-menu") {}); });
  await expect(page.locator("ui-test-upgrade")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.locator("ui-test-upgrade > [data-ui-part=trigger]")).toHaveAttribute("aria-description", /./);
});

test("MENU-014 required parts that arrive late attach the menu", async () => {
  const page = await mountRaw('<ui-menu><button type="button" data-ui-part="trigger">Actions</button></ui-menu>');
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => {
    const popup = document.createElement("div");
    popup.id = "m";
    popup.setAttribute("data-ui-part", "popup");
    popup.setAttribute("aria-label", "Actions");
    popup.innerHTML = '<div role="none"><button type="button" data-ui-part="item" data-ui-key="a">A</button></div>';
    document.querySelector("ui-menu").append(popup);
  });
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await open(page);
  await expectFocus(page, "a");
});

test("MENU-014 a new options snapshot reverts omitted fields", async () => {
  const page = await mount(menu());
  await setOptions(page, { disabled: true });
  await expect(trigger(page)).toHaveJSProperty("disabled", true);
  await page.evaluate(() => { document.querySelector("ui-menu").options = {}; });
  await expect(trigger(page)).toHaveJSProperty("disabled", false);
});

test("MENU-014 an omitted submenu delay reverts to 200 ms", async () => {
  const page = await mount(menu({ body: hoverBody() }), (root) => { root.querySelector("ui-menu").options = { submenuDelay: 600 }; });
  await page.evaluate(() => { document.querySelector("ui-menu").options = {}; });
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(200);
  await expectOpen(page, true, "#share-menu");
});

test("MENU-014 an explicit option beats its attribute", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'submenu-delay="600"' }), (root) => { root.querySelector("ui-menu").options = { submenuDelay: 100 }; });
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  await expectOpen(page, true, "#share-menu");
});

test("MENU-014 a later attribute change updates its option", async () => {
  const page = await mount(menu({ body: hoverBody(), root: 'submenu-delay="600"' }));
  await page.evaluate(() => document.querySelector("ui-menu").setAttribute("submenu-delay", "50"));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(50);
  await expectOpen(page, true, "#share-menu");
});

test("MENU-014 options reconcile synchronously", async () => {
  const page = await mount(menu());
  const disabled = await page.evaluate(() => {
    document.querySelector("ui-menu").options = { disabled: true };
    return document.querySelector('[data-ui-part="trigger"]').disabled;
  });
  expect(disabled).toBe(true);
});

test("MENU-014 updates and refreshes emit no user requests", async () => {
  const page = await mount(menu());
  await open(page);
  await expect.poll(() => changes(page)).toEqual([true]);
  const before = (await log(page)).length;
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); el.options = { ...el.options }; el.refresh(); });
  await frame();
  expect((await log(page)).length).toBe(before);
});

test("MENU-014 direct attachment needs a connected root and rejects a duplicate", async () => {
  const page = await mount(plain());
  const outcome = await page.evaluate(async (url) => {
    const { attachMenu } = await import(url);
    const results = [];
    try { attachMenu(document.createElement("div")); } catch (error) { results.push(error.message); }
    const root = document.getElementById("root");
    const handle = attachMenu(root);
    try { attachMenu(root); } catch (error) { results.push(error.message); }
    try { handle.update({ trigger: "nope" }); } catch (error) { results.push(error.name); }
    handle.destroy();
    return results;
  }, BEHAVIOUR);
  expect(outcome[0]).toMatch(/connected root/);
  expect(outcome[1]).toMatch(/already attached/);
  expect(outcome[2]).toBe("TypeError");
});

test("MENU-014 direct callbacks mirror the events and false refuses an uncontrolled request", async () => {
  const page = await mount(plain(items(FONT)));
  await page.evaluate(async (url) => {
    const { attachMenu } = await import(url);
    const seen = [];
    window.__seen = seen;
    window.__handle = attachMenu(document.getElementById("root"), {
      selectionMode: "multiple",
      onOpenChange: (open) => seen.push(`open:${open}`),
      onAction: (detail) => seen.push(`action:${detail.key}`),
      onValueRequest: (request) => { seen.push(`request:${request.value.join(",")}`); return request.key !== "italic"; },
      onValueChange: (change) => seen.push(`change:${change.value.join(",")}`),
    });
    window.__handle.open();
  }, BEHAVIOUR);
  await expectOpen(page, true);
  await expect.poll(() => page.evaluate(() => window.__seen)).toContain("open:true");
  await page.evaluate(() => document.querySelector('[data-ui-key="bold"]').click());
  await page.evaluate(() => document.querySelector('[data-ui-key="italic"]').click());
  await frame();
  const result = await page.evaluate(() => ({ seen: window.__seen, selected: [...window.__handle.selectedKeys()] }));
  await page.evaluate(() => { window.__handle.destroy(); delete window.__handle; delete window.__seen; });
  expect(result.seen).toEqual(expect.arrayContaining(["open:true", "request:bold", "change:bold", "action:bold", "request:bold,italic", "action:italic"]));
  expect(result.seen).not.toContain("change:bold,italic");
  expect(result.selected).toEqual(["bold"]);
});

const invalid = [
  ["a duplicate key", items([["a", "A"], ["a", "B"]]), /duplicate data-ui-key "a"/],
  ["a missing key", row('<button type="button" data-ui-part="item">A</button>'), /non-empty data-ui-key/],
  ["a key shared by an item and a section", section("same", "S", item("x", "X"), 'data-ui-selection-mode="single"') + item("same", "Same"), /duplicate data-ui-key "same"/],
  ["a non-native item", row('<div data-ui-part="item" data-ui-key="x">X</div>'), /native button/],
  ["a submenu without a popup", '<div data-ui-part="submenu">' + row('<button type="button" data-ui-part="trigger" data-ui-key="s">S</button>') + "</div>", /Expected one popup part/],
];
for (const [name, body, pattern] of invalid) {
  test(`MENU-014 invalid structure is reported and the menu stays unready: ${name}`, async () => {
    const page = await mountRaw(menu({ body }));
    await expect.poll(async () => (await suite.consumeBrowserErrors(pattern)).length).toBeGreaterThan(0);
    await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "false");
  });
}

test("MENU-014 an invalid structure recovers when it is corrected", async () => {
  const page = await mountRaw(menu({ body: items([["a", "A"], ["a", "B"]]) }));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/duplicate data-ui-key/)).length).toBeGreaterThan(0);
  await page.evaluate(() => document.querySelectorAll('[data-ui-key="a"]')[1].setAttribute("data-ui-key", "b"));
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
});

test("MENU-014 item changes reconcile in place", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => {
    const popup = document.getElementById("m");
    const row = document.createElement("div");
    row.setAttribute("role", "none");
    row.innerHTML = '<button type="button" data-ui-part="item" data-ui-key="first">First</button>';
    popup.prepend(row);
  });
  await expect(item$(page, "first")).toHaveAttribute("role", "menuitem");
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "first");
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
});

test("MENU-014 adding a submenu reattaches and the new submenu works", async () => {
  const page = await mount(menu());
  await page.evaluate((html) => document.getElementById("m").insertAdjacentHTML("beforeend", html), submenu("share", "Share", item("mail", "Mail")));
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "share");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
});

test("MENU-014 removing a submenu reattaches", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await page.evaluate(() => document.querySelector("[data-ui-part=submenu]").remove());
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await open(page);
  await page.keyboard.press("End");
  await expectFocus(page, "wide");
});

test("MENU-014 a key that becomes invalid after attach is reported once and the menu keeps working", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => document.querySelector('[data-ui-key="archive"]').setAttribute("data-ui-key", "rename"));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/duplicate data-ui-key/)).length).toBe(1);
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "duplicate");
});

// ----------------------------------------------------------------- MENU-015

test("MENU-015 replacing an open menu releases every resource", async () => {
  const page = await mount(menu({ body: loadBody(3) + hoverBody() }));
  await open(page);
  await hoverOnto(page, "share");
  await suite.advance(100);
  // The harness clears the fixture and checks the detached baseline.
});

test("MENU-015 reconnect preserves an uncontrolled selection and closes the popup", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }));
  await open(page);
  await press(item$(page, "italic"));
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); const parent = el.parentElement; el.remove(); parent.append(el); });
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await expectOpen(page, false);
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
});

test("MENU-015 reconnect applies defaultOpen again", async () => {
  const page = await mount(menu({ root: "default-open" }));
  await expectOpen(page, true);
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); const parent = el.parentElement; el.remove(); parent.append(el); });
  await expectOpen(page, true);
});

test("MENU-015 an obsolete handle cannot affect a replacement attachment", async () => {
  const page = await mount(plain());
  await page.evaluate(async (url) => {
    const { attachMenu } = await import(url);
    const root = document.getElementById("root");
    const old = attachMenu(root);
    old.destroy();
    old.destroy();
    window.__fresh = attachMenu(root);
    old.open();
    old.update({ disabled: true });
    old.hide();
    window.__old = old;
  }, BEHAVIOUR);
  await frame();
  const result = await page.evaluate(() => {
    const state = { oldOpen: window.__old.isOpen, freshOpen: window.__fresh.isOpen, disabled: document.querySelector("[data-ui-part=trigger]").disabled, popup: document.getElementById("m").matches(":popover-open") };
    window.__fresh.destroy();
    delete window.__fresh;
    delete window.__old;
    return state;
  });
  expect(result).toEqual({ oldOpen: false, freshOpen: false, disabled: false, popup: false });
});

test("MENU-015 a second attachment on the same root is rejected until the first is destroyed", async () => {
  const page = await mount(plain());
  const outcome = await page.evaluate(async (url) => {
    const { attachMenu } = await import(url);
    const root = document.getElementById("root");
    const first = attachMenu(root);
    let message = "";
    try { attachMenu(root); } catch (error) { message = error.message; }
    first.destroy();
    const second = attachMenu(root);
    second.destroy();
    return message;
  }, BEHAVIOUR);
  expect(outcome).toMatch(/already attached/);
});

for (const [name, setup] of [
  ["a pending hover timer", async (page) => { await open(page); await hoverOnto(page, "share"); await suite.advance(100); }],
  ["a held press and its long-press timer", async (page) => { await press(trigger(page), { release: false }); await suite.advance(200); }],
  ["an active typeahead buffer", async (page) => { await open(page); await page.keyboard.press("d"); }],
  ["a load-more observer and a pending host update", async (page) => { await open(page); await expect.poll(() => events(page, "load-more").then((l) => l.length)).toBe(1); }],
]) {
  test(`MENU-015 nothing from a removed menu reaches a replacement: ${name}`, async () => {
    const longPress = name.startsWith("a held");
    const body = name.startsWith("a load") ? loadBody(3) : hoverBody() + items();
    const page = await mount(menu({ body, root: longPress ? 'trigger="longPress"' : "" }));
    await setup(page);
    await page.evaluate(() => { window.__old = document.querySelector("ui-menu"); window.__old.remove(); });
    if (longPress) await page.mouse.up();
    await mount(menu({ body, root: longPress ? 'trigger="longPress"' : "" }));
    await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
    await page.evaluate(() => { window.__old.options = { loading: false }; });
    await suite.advance(1500);
    await frame();
    expect(await page.evaluate(() => document.querySelector("ui-menu").__log)).toEqual([]);
    await expectOpen(page, false);
    expect(await page.evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
    await page.evaluate(() => { delete window.__old; });
  });
}

test("MENU-015 adoption into another document releases the old resources", async () => {
  const page = await mount(menu());
  await open(page);
  await page.evaluate(() => {
    const frameElement = document.createElement("iframe");
    frameElement.id = "other-document";
    document.querySelector("#fixture").append(frameElement);
    frameElement.contentDocument.body.append(document.querySelector("ui-menu"));
  });
  const adopted = await page.evaluate(() => {
    const element = document.querySelector("#other-document").contentDocument.querySelector("ui-menu");
    return { ready: element?.getAttribute("data-ui-ready"), open: element?.querySelector("#m").matches(":popover-open") };
  });
  expect(adopted.open).toBe(false);
  expect(adopted.ready).toBe("true");
  await page.evaluate(() => document.querySelector("#other-document").contentDocument.querySelector("ui-menu").remove());
});

// ----------------------------------------------------------------- MENU-016

test("MENU-016 two menus with the same keys are isolated", async () => {
  const page = await mount(menu() + menu({ id: "m2" }));
  await page.locator("ui-menu").nth(0).locator("[data-ui-part=trigger]").focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true);
  await page.keyboard.press("Enter");
  await expect.poll(() => actions(page, 0)).toEqual(["rename"]);
  expect(await actions(page, 1)).toEqual([]);
  await page.locator("ui-menu").nth(1).locator("[data-ui-part=trigger]").focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true, "#m2");
  await expectOpen(page, false);
  expect(await names(page, 1)).not.toContain("action");
});

test("MENU-016 a nested component's items are not the menu's", async () => {
  const page = await mount(menu({ body: item("outer", "Outer") + '<ui-test-nested><button type="button" data-ui-part="item" data-ui-key="outer">Inner</button></ui-test-nested>' + item("last", "Last") }), () => {
    if (!customElements.get("ui-test-nested")) customElements.define("ui-test-nested", class extends HTMLElement {});
  });
  await open(page);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "last");
  expect(await attribute(page, "ui-test-nested button", "role")).toBeNull();
});

test("MENU-016 destroy keeps a host role written after the controller's", async () => {
  const page = await mount(menu());
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); });
  await page.evaluate(() => { document.querySelector('[data-ui-key="rename"]').setAttribute("role", "option"); window.__el.remove(); });
  expect(await page.evaluate(() => window.__el.querySelector('[data-ui-key="rename"]').getAttribute("role"))).toBe("option");
  await page.evaluate(() => { delete window.__el; });
});

test("MENU-016 destroy keeps a host tabindex written after the controller's", async () => {
  const page = await mount(menu());
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); });
  await page.evaluate(() => { document.querySelector('[data-ui-key="rename"]').setAttribute("tabindex", "5"); window.__el.remove(); });
  expect(await page.evaluate(() => window.__el.querySelector('[data-ui-key="rename"]').getAttribute("tabindex"))).toBe("5");
  await page.evaluate(() => { delete window.__el; });
});

test("MENU-016 destroy restores unchanged controller writes to their originals", async () => {
  const markup = menu({ body: items(FONT) + submenu("share", "Share", item("mail", "Mail")), root: 'selection-mode="multiple"' });
  const page = await mount(markup);
  await open(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  const authored = await page.evaluate((html) => {
    const template = document.createElement("template");
    template.innerHTML = html;
    const describe = (el) => [el.localName, ...[...el.attributes].filter((a) => a.name !== "data-ui-ready").map((a) => `${a.name}=${a.value}`).sort()].join(" ");
    return [...template.content.firstElementChild.querySelectorAll("*")].map(describe);
  }, markup);
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); window.__el.remove(); });
  const after = await page.evaluate(() => {
    const describe = (el) => [el.localName, ...[...el.attributes].filter((a) => a.name !== "data-ui-ready").map((a) => `${a.name}=${a.value}`).sort()].join(" ");
    const list = [...window.__el.querySelectorAll("*")].map(describe);
    delete window.__el;
    return list;
  });
  expect(after).toEqual(authored);
});

test("MENU-016 the host's popover attribute is restored on destroy", async () => {
  const page = await mount(menu({ popup: 'popover="auto"' }));
  expect(await attribute(page, "#m", "popover")).toBe("manual");
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); window.__el.remove(); });
  expect(await page.evaluate(() => window.__el.querySelector("#m").getAttribute("popover"))).toBe("auto");
  await page.evaluate(() => { delete window.__el; });
});

// ----------------------------------------------------------------- MENU-017

const scenarios = {
  async openAndSelect(page) {
    await mount(menu({ body: items(FONT), root: 'selection-mode="single"' }));
    await open(page);
    await page.keyboard.press("Enter");
    await expect.poll(() => actions(page)).toEqual(["bold"]);
  },
  async submenuHover(page) {
    await mount(menu({ body: hoverBody() }));
    await open(page);
    await hoverOnto(page, "share");
    await suite.advance(200);
    await expectOpen(page, true, "#share-menu");
  },
  async longPress(page) {
    await mount(menu({ root: 'trigger="longPress"' }));
    await press(trigger(page), { release: false });
    await suite.advance(500);
    await expectOpen(page, true);
    await page.mouse.up();
  },
  async contextMenu(page) {
    await mount(ctxMenu());
    const box = await trigger(page).boundingBox();
    await page.mouse.click(box.x + 40, box.y + 40, { button: "right" });
    await expectOpen(page, true);
  },
  async loadMore(page) {
    await mount(menu({ body: loadBody(3) }));
    await open(page);
    await expect.poll(() => events(page, "load-more").then((l) => l.length)).toBe(1);
  },
  async typeahead(page) {
    await mount(menu());
    await open(page);
    await page.keyboard.press("a");
    await expectFocus(page, "archive");
  },
  async removalWhileOpen(page) {
    await mount(menu({ body: hoverBody() }));
    await open(page);
    await page.evaluate(() => document.querySelector("ui-menu").remove());
  },
  async controlledIntent(page) {
    await mount(menu(), (root) => { root.querySelector("ui-menu").options = { open: true }; });
    await expectOpen(page, true);
  },
};
for (const [name, order] of [["forward", Object.keys(scenarios)], ["again", Object.keys(scenarios)], ["reversed", Object.keys(scenarios).reverse()]]) {
  test(`MENU-017 the scenario set passes ${name} on one page`, async () => {
    for (const scenario of order) {
      await scenarios[scenario](suite.page);
      await suite.unmount();
    }
  });
}

// ----------------------------------------------------------------- MENU-101

/** F-legacy: the markup the React adapter and the old documentation render. */
const legacy = (list = ITEMS) =>
  `<div id="root" data-ui-root="menu"><button type="button" data-ui-part="trigger" disabled aria-haspopup="menu" aria-controls="m" aria-expanded="false">Actions</button>` +
  `<div id="m" data-ui-part="popup" popover="auto" role="menu" aria-label="Actions">${list
    .map(([key, text]) => `<button type="button" role="menuitem" tabindex="-1" data-ui-item="${key}">${text}</button>`)
    .join("")}</div></div>`;
/** Attach with options written as a source string; `seen` collects callback values. */
const attachLegacy = (page, source = "{}") =>
  page.evaluate(async ([url, code]) => {
    const { attachMenu } = await import(url);
    window.__seen = [];
    const options = new Function("seen", `return (${code})`)(window.__seen);
    window.__handle = attachMenu(document.getElementById("root"), options);
  }, [BEHAVIOUR, source]);
const detachLegacy = (page) => page.evaluate(() => { window.__handle.destroy(); delete window.__handle; delete window.__seen; });
const legacyTrigger = (page) => page.locator("#root > [data-ui-part=trigger]");
const seenValues = (page) => page.evaluate(() => window.__seen);

test("MENU-101 legacy data-ui-item items work", async () => {
  const page = await mount(legacy());
  await attachLegacy(page, "{ onAction: (detail) => seen.push(detail.key) }");
  await expect(item$(page, "rename")).toHaveAttribute("data-ui-key", "rename");
  await legacyTrigger(page).focus();
  await page.keyboard.press("Enter");
  await expectOpen(page, true);
  await expect.poll(() => active(page)).toBe("rename");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "duplicate");
  await page.keyboard.press("Enter");
  await expect.poll(() => seenValues(page)).toEqual(["duplicate"]);
  await detachLegacy(page);
  expect(await page.evaluate(() => document.querySelector("[data-ui-item=rename]").getAttribute("data-ui-key"))).toBeNull();
});

test("MENU-101 the legacy rendered markup enhances and restores", async () => {
  const page = await mount(legacy());
  await attachLegacy(page);
  await expect(legacyTrigger(page)).not.toHaveAttribute("disabled", /.*/);
  expect(await attribute(page, "#m", "popover")).toBe("manual");
  await expect(item$(page, "rename")).toHaveAttribute("role", "menuitem");
  await expect(page.locator("#m")).toHaveAttribute("role", "menu");
  await detachLegacy(page);
  expect(await attribute(page, "#m", "popover")).toBe("auto");
  expect(await attribute(page, "#root > [data-ui-part=trigger]", "disabled")).not.toBeNull();
  expect(await attribute(page, "#root > [data-ui-part=trigger]", "aria-expanded")).toBe("false");
  expect(await attribute(page, "[data-ui-item=rename]", "role")).toBe("menuitem");
});

test("MENU-101 legacy options keep their meaning", async () => {
  const page = await mount(legacy());
  await attachLegacy(page, "{ defaultOpen: true, onOpenChange: (open) => seen.push(open) }");
  await expectOpen(page, true);
  await page.evaluate(() => window.__handle.hide());
  await expectOpen(page, false);
  await page.evaluate(() => window.__handle.show());
  await expectOpen(page, true);
  await expect.poll(() => seenValues(page)).toEqual([true, false, true]);
  await page.evaluate(() => window.__handle.update({ disabled: true }));
  await expectOpen(page, false);
  await expect(legacyTrigger(page)).toHaveJSProperty("disabled", true);
  await detachLegacy(page);
});

test("MENU-101 enabled items carry no aria-disabled", async () => {
  const page = await mount(menu({ body: items(ITEMS, { duplicate: "disabled" }) }));
  await open(page);
  for (const [key] of ITEMS) {
    if (key !== "duplicate") expect(await attribute(page, `[data-ui-key=${key}]`, "aria-disabled")).toBeNull();
  }
});

test("MENU-101 the action detail is the collection detail", async () => {
  const page = await mount(menu());
  await open(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => actions(page)).toEqual(["rename"]);
  const [entry] = await events(page, "action");
  expect(entry.hasId).toBe(false);
  expect(entry.key).toBe("rename");
  expect(entry.keys).toEqual(expect.arrayContaining(["key", "reason", "element", "href", "shiftKey", "ctrlKey", "metaKey", "altKey"]));
});

// ----------------------------------------------------------------- MENU-102

const hostOpen = (root, value) => { root.querySelector("ui-menu").options = { open: value }; };
const assignOpen = (page, value) => page.evaluate((v) => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, open: v }; }, value);

test("MENU-102 a controlled menu opens only when the host accepts", async () => {
  const page = await mount(menu(), hostOpen, false);
  await press(trigger(page));
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await frame();
  await expectOpen(page, false);
  await assignOpen(page, true);
  await expectOpen(page, true);
  await expect.poll(() => changes(page)).toEqual([true]);
});

test("MENU-102 an unaccepted open request leaves the menu closed", async () => {
  const page = await mount(menu(), hostOpen, false);
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await frame(6);
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
});

test("MENU-102 commands are requests when controlled", async () => {
  const page = await mount(menu(), hostOpen, false);
  await page.evaluate(() => document.querySelector("ui-menu").show());
  await expect.poll(() => requests(page)).toEqual([[true, "command"]]);
  await expectOpen(page, false);
  await assignOpen(page, true);
  await expectOpen(page, true);
  await clearLog(page);
  await page.evaluate(() => document.querySelector("ui-menu").hide());
  await expect.poll(() => requests(page)).toEqual([[false, "command"]]);
  await expectOpen(page, true);
});

test("MENU-102 a host mirroring open changes stays in step", async () => {
  const page = await mount(menu({ after: ROOM }), (root) => {
    const el = root.querySelector("ui-menu");
    el.options = { open: false };
    el.addEventListener("ui-open-request", (event) => { if (event.target === el) el.options = { ...el.options, open: event.detail.value }; });
    el.addEventListener("ui-open-change", (event) => { if (event.target === el) el.options = { ...el.options, open: event.detail.open }; });
  });
  await open(page);
  expect(await page.evaluate(() => document.querySelector("ui-menu").options.open)).toBe(true);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").options.open)).toBe(false);
  // Let the popover deliver its close notification before the menu is opened again.
  await rendered(page);
  await open(page);
  await press(page.locator("#out"));
  await expectOpen(page, false);
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").options.open)).toBe(false);
  await expect.poll(() => changes(page)).toEqual([true, false, true, false]);
});

test("MENU-102 intent is edge-triggered", async () => {
  const page = await mount(menu(), hostOpen, true);
  await expectOpen(page, true);
  await page.evaluate(() => document.getElementById("m").hidePopover());
  await expectOpen(page, false);
  await rendered(page);
  await assignOpen(page, true);
  await frame(6);
  await expectOpen(page, false);
  await assignOpen(page, false);
  await assignOpen(page, true);
  await expectOpen(page, true);
});

test("MENU-102 the open control mode cannot change", async () => {
  const page = await mount(plain());
  const outcome = await page.evaluate(async (url) => {
    const { attachMenu } = await import(url);
    const handle = attachMenu(document.getElementById("root"), { open: false });
    let name = "";
    try { handle.update({}); } catch (error) { name = error.name; }
    const open = handle.isOpen;
    handle.destroy();
    return { name, open };
  }, BEHAVIOUR);
  expect(outcome).toEqual({ name: "TypeError", open: false });
});

// ----------------------------------------------------------------- MENU-103

const refuse = (root, value) => {
  const el = root.querySelector("ui-menu");
  el.addEventListener("ui-open-request", (event) => { if (event.detail.value === value) event.preventDefault(); });
};

test("MENU-103 a cancelled open request keeps the menu closed", async () => {
  const page = await mount(menu(), refuse, true);
  await press(trigger(page));
  await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
  await frame(6);
  await expectOpen(page, false);
  expect(await changes(page)).toEqual([]);
});

for (const key of ["Enter", "ArrowDown", "Alt+ArrowDown"]) {
  test(`MENU-103 a cancelled keyboard open keeps the menu closed: ${key}`, async () => {
    const page = await mount(menu(), refuse, true);
    await trigger(page).focus();
    await page.keyboard.press(key);
    await expect.poll(() => requests(page)).toEqual([[true, "trigger"]]);
    await frame(6);
    await expectOpen(page, false);
    expect(await changes(page)).toEqual([]);
  });
}

test("MENU-103 a cancelled dismissal keeps the menu open: Escape", async () => {
  const page = await mount(menu({ after: ROOM }), refuse, false);
  await open(page);
  await page.keyboard.press("Escape");
  await expect.poll(() => requests(page)).toContainEqual([false, "escape"]);
  await frame(6);
  await expectOpen(page, true);
});

test("MENU-103 a cancelled dismissal keeps the menu open: outside press", async () => {
  const page = await mount(menu({ after: ROOM }), refuse, false);
  await open(page);
  await press(page.locator("#out"));
  await expect.poll(() => requests(page)).toContainEqual([false, "outside-press"]);
  await frame(6);
  await expectOpen(page, true);
});

// ----------------------------------------------------------------- MENU-104

const stateTokens = (page, key) => page.evaluate((k) => (document.querySelector(`[data-ui-key="${k}"]`).getAttribute("data-ui-state") ?? "").split(/\s+/), key);

for (const [source, build] of [
  ["markup", { body: items(ITEMS, { archive: "disabled" }) }],
  ["aria-disabled", { body: items(ITEMS, { archive: 'aria-disabled="true"' }) }],
  ["disabledKeys", { body: items(), init: (root) => { root.querySelector("ui-menu").options = { disabledKeys: ["archive"] }; } }],
]) {
  test(`MENU-104 every source of disabled projects the same state: ${source}`, async () => {
    const page = await mount(menu({ body: build.body }), build.init);
    await open(page);
    expect(await stateTokens(page, "archive")).toContain("disabled");
    // A native `disabled` already carries the semantics; the other two routes publish aria-disabled.
    const native = await page.evaluate(() => document.querySelector('[data-ui-key="archive"]').disabled);
    expect(native || (await attribute(page, '[data-ui-key="archive"]', "aria-disabled")) === "true").toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expectFocus(page, "delete");
    expect(await stateTokens(page, "rename")).not.toContain("disabled");
  });
}

test("MENU-104 the controller never mistakes its own aria-disabled write for the host's", async () => {
  const page = await mount(menu({ body: items(ITEMS, { archive: 'aria-disabled="true"' }) }));
  await setOptions(page, { disabledKeys: ["archive", "delete"] });
  await expect(item$(page, "delete")).toHaveAttribute("aria-disabled", "true");
  await setOptions(page, { disabledKeys: [] });
  expect(await attribute(page, '[data-ui-key="delete"]', "aria-disabled")).toBeNull();
  expect(await attribute(page, '[data-ui-key="archive"]', "aria-disabled")).toBe("true");
  await setOptions(page, { disabledKeys: ["delete"] });
  await setOptions(page, { disabledKeys: [] });
  expect(await attribute(page, '[data-ui-key="delete"]', "aria-disabled")).toBeNull();
  expect(await attribute(page, '[data-ui-key="archive"]', "aria-disabled")).toBe("true");
});

test("MENU-104 the host's aria-disabled survives the key being added and removed", async () => {
  const page = await mount(menu({ body: items(ITEMS, { archive: 'aria-disabled="true"' }) }));
  await setOptions(page, { disabledKeys: ["archive"] });
  await setOptions(page, { disabledKeys: [] });
  expect(await attribute(page, '[data-ui-key="archive"]', "aria-disabled")).toBe("true");
  await open(page);
  expect(await stateTokens(page, "archive")).toContain("disabled");
});

test("MENU-104 disabling a submenu trigger by key is reversible", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await setOptions(page, { disabledKeys: ["share"] });
  await expect(item$(page, "share")).toHaveJSProperty("disabled", true);
  await setOptions(page, { disabledKeys: [] });
  await expect(item$(page, "share")).toHaveJSProperty("disabled", false);
  await open(page);
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, true, "#share-menu");
});

test("MENU-104 disabling the menu closes it and disables the trigger", async () => {
  const page = await mount(menu());
  await open(page);
  await setOptions(page, { disabled: true });
  await expectOpen(page, false);
  await expect(trigger(page)).toHaveJSProperty("disabled", true);
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-state", /disabled/);
});

// ----------------------------------------------------------------- MENU-105

test("MENU-105 the trigger relationship follows actual visibility", async () => {
  const page = await mount(menu());
  await expect(trigger(page)).toHaveAttribute("aria-haspopup", "menu");
  await expect(trigger(page)).toHaveAttribute("aria-controls", "m");
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  await open(page);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  // A host that hides the popover directly is still reflected.
  await open(page);
  await page.evaluate(() => document.getElementById("m").hidePopover());
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("MENU-105 an unnamed popup is labelled by its trigger", async () => {
  const page = await mount(menu().replace('aria-label="Actions"', ""));
  const id = await attribute(page, '[data-ui-part="trigger"]', "id");
  expect(id).toBeTruthy();
  await expect(page.locator("#m")).toHaveAttribute("aria-labelledby", id);
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); window.__el.remove(); });
  const left = await page.evaluate(() => ({ id: window.__el.querySelector("[data-ui-part=trigger]").getAttribute("id"), by: window.__el.querySelector("#m").getAttribute("aria-labelledby") }));
  await page.evaluate(() => { delete window.__el; });
  expect(left).toEqual({ id: null, by: null });
});

test("MENU-105 a named popup keeps its host name", async () => {
  const page = await mount(menu());
  expect(await attribute(page, "#m", "aria-labelledby")).toBeNull();
  await expect(page.locator("#m")).toHaveAttribute("aria-label", "Actions");
});

test("MENU-105 a submenu popup is named by its trigger item", async () => {
  const page = await mount(menu({ body: submenu("share", "Share", item("mail", "Mail"), { named: false }) }));
  const id = await attribute(page, '[data-ui-key="share"]', "id");
  expect(id).toBeTruthy();
  await expect(page.locator("#share-menu")).toHaveAttribute("aria-labelledby", id);
});

// ----------------------------------------------------------------- MENU-106

test("MENU-106 item tokens follow selection, press and focus: selected", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }));
  await open(page);
  expect(await stateTokens(page, "bold")).not.toContain("selected");
  await press(item$(page, "bold"));
  await expect.poll(() => stateTokens(page, "bold")).toContain("selected");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "true");
  await press(item$(page, "bold"));
  await expect.poll(() => stateTokens(page, "bold")).not.toContain("selected");
  await expect(item$(page, "bold")).toHaveAttribute("aria-checked", "false");
});

test("MENU-106 item tokens follow selection, press and focus: pressed", async () => {
  const page = await mount(menu());
  await open(page);
  await press(item$(page, "archive"), { release: false });
  await expect.poll(() => stateTokens(page, "archive")).toContain("pressed");
  await page.mouse.up();
  await expect.poll(() => stateTokens(page, "archive")).not.toContain("pressed");
});

test("MENU-106 item tokens follow selection, press and focus: highlighted", async () => {
  const page = await mount(menu());
  await open(page);
  expect(await stateTokens(page, "rename")).toContain("highlighted");
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, "duplicate");
  expect(await stateTokens(page, "duplicate")).toContain("highlighted");
  expect(await stateTokens(page, "rename")).not.toContain("highlighted");
});

test("MENU-106 the popup projects empty and loading: empty", async () => {
  const page = await mount(menu({ body: "" }));
  await expect(page.locator("#m")).toHaveAttribute("data-ui-state", "empty");
  await page.evaluate(() => document.getElementById("m").insertAdjacentHTML("beforeend", '<div role="none"><button type="button" data-ui-part="item" data-ui-key="a">A</button></div>'));
  await expect.poll(() => attribute(page, "#m", "data-ui-state")).toBeNull();
});

test("MENU-106 the popup projects empty and loading: loading", async () => {
  const page = await mount(menu({ body: loadBody(2) }));
  await expect(page.locator("#m")).toHaveAttribute("data-ui-activity", "idle");
  await setOptions(page, { loading: true });
  await expect(page.locator("#m")).toHaveAttribute("data-ui-activity", "loading");
});

test("MENU-106 the root and wrappers project open and disabled", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  expect(await attribute(page, "ui-menu", "data-ui-state")).toBeNull();
  await open(page);
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-state", /open/);
  expect(await attribute(page, "[data-ui-part=submenu]", "data-ui-state")).toBeNull();
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, true, "#share-menu");
  await expect.poll(() => attribute(page, "[data-ui-part=submenu]", "data-ui-state")).toBe("open");
  await setOptions(page, { disabled: true });
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-state", /disabled/);
  await expect(page.locator("ui-menu")).not.toHaveAttribute("data-ui-state", /open/);
});

test("MENU-106 the popup projects trigger type and placement", async () => {
  const page = await mount(menu());
  await open(page);
  await expect(page.locator("#m")).toHaveAttribute("data-ui-trigger", "menu");
  await expect(page.locator("#m")).toHaveAttribute("data-ui-placement", "bottom");
});

// ----------------------------------------------------------------- MENU-107

test("MENU-107 the popup is a menu with a programmatic tab stop", async () => {
  const page = await mount(menu());
  await expect(page.locator("#m")).toHaveAttribute("role", "menu");
  await expect(page.locator("#m")).toHaveAttribute("tabindex", "-1");
});

test("MENU-107 a host item role is replaced and restored", async () => {
  const page = await mount(menu({ body: items(ITEMS, { archive: 'role="option"' }) }));
  await expect(item$(page, "archive")).toHaveAttribute("role", "menuitem");
  await page.evaluate(() => { window.__el = document.querySelector("ui-menu"); window.__el.remove(); });
  expect(await page.evaluate(() => window.__el.querySelector('[data-ui-key="archive"]').getAttribute("role"))).toBe("option");
  await page.evaluate(() => { delete window.__el; });
});

const LONG_PRESS_EN = "Long press or press Alt + ArrowDown to open menu";
test("MENU-107 the long-press description is written only when the host wrote none: written", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"' }));
  const text = await attribute(page, '[data-ui-part="trigger"]', "aria-description");
  expect(text).toContain("Alt");
  expect(text.toLowerCase()).toContain("long press");
  await setOptions(page, { trigger: "press" });
  await expect.poll(() => attribute(page, '[data-ui-part="trigger"]', "aria-description")).toBeNull();
});

test("MENU-107 the long-press description is written only when the host wrote none: host value", async () => {
  const page = await mount(menu({ root: 'trigger="longPress"', trigger: 'aria-description="Mine"' }));
  await expect(trigger(page)).toHaveAttribute("aria-description", "Mine");
  await setOptions(page, { trigger: "press" });
  await expect(trigger(page)).toHaveAttribute("aria-description", "Mine");
});

test("MENU-107 the long-press description is written only when the host wrote none: locale", async () => {
  const page = await mount(menu({ root: 'trigger="longPress" lang="fr-FR"' }));
  const text = await attribute(page, '[data-ui-part="trigger"]', "aria-description");
  expect(text).toContain("Flèche vers le bas");
  expect(text).not.toBe(LONG_PRESS_EN);
});

// ----------------------------------------------------------------- MENU-108

test("MENU-108 each dismissal arrives as one request with its reason: Escape", async () => {
  const page = await mount(menu());
  await open(page);
  await clearLog(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "escape"]]);
});

test("MENU-108 each dismissal arrives as one request with its reason: outside press", async () => {
  const page = await mount(menu({ after: ROOM }));
  await open(page);
  await clearLog(page);
  await press(page.locator("#out"));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "outside-press"]]);
});

test("MENU-108 each dismissal arrives as one request with its reason: focus-out", async () => {
  const page = await mount(menu({ after: AFTER }));
  await open(page);
  await clearLog(page);
  await page.locator("#after").focus();
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "focus-out"]]);
});

test("MENU-108 each dismissal arrives as one request with its reason: trigger", async () => {
  const page = await mount(menu());
  await press(trigger(page));
  await expectOpen(page, true);
  await clearLog(page);
  await press(trigger(page));
  await expectOpen(page, false);
  expect(await requests(page)).toEqual([[false, "trigger"]]);
});

test("MENU-108 a modal root menu prevents document scrolling, so no scroll request reaches the host", async () => {
  // Contract amendment A-7: the root is modal, so document scroll is prevented and never dismisses it.
  // Only a submenu (non-modal) closes on scroll; MENU-010 covers that level.
  const page = await mount(menu({ after: '<br><canvas width="1" height="2400"></canvas>' }));
  await open(page);
  await clearLog(page);
  await page.evaluate(() => window.scrollTo(0, 4));
  await frame(4);
  await expectOpen(page, true);
  expect(await requests(page)).toEqual([]);
});

test("MENU-108 every level is a manual popover", async () => {
  const page = await mount(menu({ body: withSub(), popup: 'popover="auto"' }));
  for (const id of ["m", "share-menu", "more-menu"]) expect(await attribute(page, `#${id}`, "popover")).toBe("manual");
});

const openDeep = async (page) => {
  await open(page);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "mail");
  await page.keyboard.press("End");
  await expectFocus(page, "more");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "a");
  await expect.poll(() => page.evaluate(() => document.querySelector("ui-menu").openSubmenus)).toEqual(["share", "more"]);
};
for (const [route, run] of [
  ["the hide command", (page) => page.evaluate(() => document.querySelector("ui-menu").hide())],
  ["an outside press", (page) => press(page.locator("#out"))],
]) {
  test(`MENU-108 closing the root never leaves a submenu open: ${route}`, async () => {
    const page = await mount(menu({ body: withSub(), after: ROOM }));
    await openDeep(page);
    await clearLog(page);
    await run(page);
    await expectOpen(page, false);
    await expectOpen(page, false, "#share-menu");
    await expectOpen(page, false, "#more-menu");
    await expect.poll(async () => (await events(page, "open-change")).filter((e) => !e.open).map((e) => e.level)).toEqual([2, 1, 0]);
  });
}

// ----------------------------------------------------------------- MENU-109

/** Attach with `bad`, then update a good attachment with `bad`; report the error names and whether the menu still works. */
async function rejection(page, bad) {
  const outcome = await page.evaluate(async ([url, options]) => {
    const { attachMenu } = await import(url);
    const root = document.getElementById("root");
    const read = (fn) => { try { fn(); return ""; } catch (error) { return error.name; } };
    const direct = read(() => attachMenu(root, options).destroy());
    const handle = attachMenu(root);
    const update = read(() => handle.update(options));
    window.__handle = handle;
    handle.open();
    return { direct, update };
  }, [BEHAVIOUR, bad]);
  await expectOpen(page, true);
  await page.evaluate(() => { window.__handle.destroy(); delete window.__handle; });
  return outcome;
}
for (const [name, bad] of [
  ["trigger", { trigger: "x" }],
  ["selectionMode", { selectionMode: "x" }],
  ["escapeKeyBehavior", { escapeKeyBehavior: "x" }],
]) {
  test(`MENU-109 invalid enum options are rejected: ${name}`, async () => {
    const page = await mount(plain());
    expect(await rejection(page, bad)).toEqual({ direct: "TypeError", update: "TypeError" });
  });
}
test("MENU-109 invalid enum attributes are ignored", async () => {
  const page = await mountRaw(menu({ root: 'trigger="x" selection-mode="x" escape-key-behavior="x"' }));
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await suite.consumeBrowserErrors(/Invalid/);
  await open(page);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
});
for (const [name, bad] of [
  ["a negative submenuDelay", { submenuDelay: -1 }],
  ["a NaN scrollOffset", { scrollOffset: Number.NaN }],
]) {
  test(`MENU-109 invalid numeric options are rejected: ${name}`, async () => {
    const page = await mount(plain());
    expect(await rejection(page, bad)).toEqual({ direct: "TypeError", update: "TypeError" });
  });
}
for (const [name, bad] of [
  ["selectedKeys as an object", { selectedKeys: {} }],
  ["channels as a number", { channels: 1 }],
  ["loading as a string", { loading: "x" }],
]) {
  test(`MENU-109 invalid structured options are rejected: ${name}`, async () => {
    const page = await mount(plain());
    expect(await rejection(page, bad)).toEqual({ direct: "TypeError", update: "TypeError" });
  });
}

// ----------------------------------------------------------------- MENU-110

test("MENU-110 an activation emits request, change, action, close in order", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="single"' }));
  await open(page);
  await clearLog(page);
  await page.keyboard.press("Enter");
  await expectOpen(page, false);
  await expect.poll(async () => (await names(page)).filter((n) => n !== "open-request")).toEqual(["value-request", "value-change", "action", "open-change"]);
  expect((await events(page, "open-change")).map((e) => e.open)).toEqual([false]);
});

test("MENU-110 item events dispatch on the item and bubble once", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }));
  await page.evaluate(() => {
    const counts = { item: 0, root: 0, change: 0, request: 0 };
    window.__counts = counts;
    const target = document.querySelector('[data-ui-key="italic"]');
    target.addEventListener("ui-action", () => { counts.item += 1; });
    document.querySelector("ui-menu").addEventListener("ui-action", (event) => { if (event.target === target) counts.root += 1; });
    document.querySelector("ui-menu").addEventListener("ui-value-request", (event) => { if (event.target === target) counts.request += 1; });
    document.querySelector("ui-menu").addEventListener("ui-value-change", (event) => { if (event.target === target) counts.change += 1; });
  });
  await open(page);
  await press(item$(page, "italic"));
  await expect.poll(() => actions(page)).toEqual(["italic"]);
  expect(await page.evaluate(() => window.__counts)).toEqual({ item: 1, root: 1, change: 1, request: 1 });
  const [entry] = await events(page, "action");
  expect(entry.target).toBe("italic");
  expect(entry.bubbles).toBe(true);
  expect(entry.composed).toBe(true);
  await page.evaluate(() => { delete window.__counts; });
});

test("MENU-110 event details have the documented shape: action", async () => {
  const page = await mount(menu({ body: link("home", "Home", 'href="#home"') + items(), root: "" }));
  await open(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => actions(page)).toEqual(["home"]);
  const [entry] = await events(page, "action");
  expect(entry.keys.filter((k) => k !== "originalEvent")).toEqual(["altKey", "ctrlKey", "element", "href", "key", "metaKey", "reason", "shiftKey"]);
  expect(entry.hasElement).toBe(true);
  expect(entry.href).toMatch(/#home$/);
  await page.evaluate(() => { location.hash = ""; });
});

test("MENU-110 event details have the documented shape: selection", async () => {
  const page = await mount(menu({ body: sectioned('data-ui-selection-mode="single"') }));
  await open(page);
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await events(page, "value-change")).length).toBe(1);
  const [request] = await events(page, "value-request");
  const [change] = await events(page, "value-change");
  expect(request.keys.filter((k) => k !== "originalEvent")).toEqual(["channel", "element", "key", "reason", "value"]);
  expect(change.keys).toEqual(["channel", "element", "key", "reason", "value"]);
  expect(request.channel).toBeTruthy();
  expect(Array.isArray(request.value)).toBe(true);
  expect(request.cancelable).toBe(true);
  expect(change.cancelable).toBe(false);
});

test("MENU-110 submenu open changes carry level and key and bubble", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, true, "#share-menu");
  await expect.poll(async () => (await events(page, "open-change")).length).toBe(2);
  const sub = (await events(page, "open-change")).find((e) => e.level === 1);
  expect(sub).toMatchObject({ open: true, key: "share", level: 1, target: "div", bubbles: true });
  await page.keyboard.press("ArrowLeft");
  await expectOpen(page, false, "#share-menu");
  await expect.poll(async () => (await events(page, "open-change")).filter((e) => e.level === 1).map((e) => e.open)).toEqual([true, false]);
});

test("MENU-110 updates, refreshes and reconnects are silent", async () => {
  const page = await mount(menu({ body: items(FONT), root: 'selection-mode="multiple"' }));
  await clearLog(page);
  await page.evaluate(() => {
    const el = document.querySelector("ui-menu");
    el.options = { ...el.options, submenuDelay: 300 };
    el.refresh();
    const parent = el.parentElement;
    el.remove();
    parent.append(el);
  });
  await expect(page.locator("ui-menu")).toHaveAttribute("data-ui-ready", "true");
  await frame(6);
  expect(await log(page)).toEqual([]);
});

// ----------------------------------------------------------------- MENU-111

const statusText = (page) => page.evaluate(() => document.querySelector('[data-ui-part="status"]')?.textContent ?? "");
async function untilStatus(page, expected) {
  await expect.poll(async () => { await suite.advance(100); return statusText(page); }).toBe(expected);
}

test("MENU-111 loading is announced once to the status part", async () => {
  const page = await mount(menu({ body: loadBody(3) }));
  await setOptions(page, { loading: true });
  await untilStatus(page, "Loading more.");
  await setOptions(page, { loading: false });
  await suite.advance(2000);
  await setOptions(page, { loading: true, messages: { loadingMore: "Wird geladen" } });
  await untilStatus(page, "Wird geladen");
});

test("MENU-111 an emptied menu announces no results", async () => {
  const page = await mount(menu({ body: item("only", "Only") + '<div data-ui-part="status"></div>' }));
  await open(page);
  await page.evaluate(() => document.querySelector('[data-ui-key="only"]').parentElement.remove());
  await untilStatus(page, "No results.");
});

test("MENU-111 no status part means no announcement and no injection", async () => {
  const page = await mount(menu({ body: item("only", "Only") }));
  const before = await page.evaluate(() => document.body.querySelectorAll("*").length);
  await open(page);
  await page.evaluate(() => document.querySelector('[data-ui-key="only"]').parentElement.remove());
  await suite.advance(2000);
  await setOptions(page, { loading: true });
  await suite.advance(2000);
  const after = await page.evaluate(() => ({ count: document.body.querySelectorAll("*").length, live: document.querySelectorAll("[aria-live], [role=status]").length }));
  expect(after.live).toBe(0);
  expect(after.count).toBe(before - 2);
});

// ----------------------------------------------------------------- MENU-112

const near = (a, b, tolerance = 1.5) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tolerance);

test("MENU-112 the root menu opens below the trigger aligned to the start", async () => {
  const page = await mount(menu());
  await open(page);
  const t = await rect(page, '[data-ui-part="trigger"]');
  const p = await rect(page, "#m");
  near(p.left, t.left);
  expect(p.top).toBeGreaterThanOrEqual(t.bottom - 1);
  expect(p.top - t.bottom).toBeLessThan(40);
  await expect(page.locator("#m")).toHaveAttribute("data-ui-placement", "bottom");
});

test("MENU-112 the root menu flips when there is no room below", async () => {
  const height = (await suite.page.viewportSize()).height;
  const page = await mount(`<canvas width="1" height="${height - 60}"></canvas>` + menu());
  await open(page);
  const t = await rect(page, '[data-ui-part="trigger"]');
  const p = await rect(page, "#m");
  expect(p.bottom).toBeLessThanOrEqual(t.top + 1);
  await expect(page.locator("#m")).toHaveAttribute("data-ui-placement", "top");
});

test("MENU-112 a submenu opens beside its trigger item", async () => {
  const page = await mount(menu({ body: hoverBody() }));
  await open(page);
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, true, "#share-menu");
  const t = await rect(page, '[data-ui-key="share"]');
  const p = await rect(page, "#share-menu");
  expect(p.left).toBeGreaterThanOrEqual(t.right - 1.5);
  near(p.top, t.top, 4);
});

test("MENU-112 popover placement options pass through to the root only: placement", async () => {
  const page = await mount('<canvas width="500" height="1"></canvas>' + menu({ body: hoverBody(), root: 'placement="bottom end"' }));
  await open(page);
  const t = await rect(page, '[data-ui-part="trigger"]');
  const p = await rect(page, "#m");
  near(p.right, t.right);
  await page.keyboard.press("ArrowRight");
  await expectOpen(page, true, "#share-menu");
  const item = await rect(page, '[data-ui-key="share"]');
  const sub = await rect(page, "#share-menu");
  expect(sub.left).toBeGreaterThanOrEqual(item.right - 1.5);
});

test("MENU-112 popover placement options pass through to the root only: offset", async () => {
  const gap = async (extra) => {
    const page = await mount(menu({ root: extra }));
    await open(page);
    const t = await rect(page, '[data-ui-part="trigger"]');
    const p = await rect(page, "#m");
    await page.keyboard.press("Escape");
    await expectOpen(page, false);
    return p.top - t.bottom;
  };
  const base = await gap("offset=\"0\"");
  const wide = await gap("offset=\"30\"");
  near(wide - base, 30);
});

test("MENU-112 a context menu sits at the point with no gap", async () => {
  const page = await mount(ctxMenu());
  const box = await trigger(page).boundingBox();
  const x = Math.round(box.x + 60);
  const y = Math.round(box.y + 50);
  await page.mouse.click(x, y, { button: "right" });
  await expectOpen(page, true);
  const p = await rect(page, "#m");
  near(p.left, x, 2);
  near(p.top, y, 2);
  await page.keyboard.press("Escape");
  await expectOpen(page, false);
  await rendered(page);
  await page.evaluate(() => { const el = document.querySelector("ui-menu"); el.options = { ...el.options, offset: 20 }; });
  await page.mouse.click(x, y, { button: "right" });
  await expectOpen(page, true);
  const q = await rect(page, "#m");
  near(q.top - y, 20, 2);
});

// ----------------------------------------------------------------- MENU-113

/** Attach directly to markup that is wrong; report the error, then fix the markup and attach again. */
async function structure(page, markup, fix, prepare) {
  const outcome = await page.evaluate(async ([url, html, code]) => {
    const { attachMenu } = await import(url);
    const root = document.getElementById("root");
    root.innerHTML = html;
    if (code) new Function(`(${code})()`)();
    try { attachMenu(root); } catch (error) { return { name: error.name, message: error.message }; }
    return null;
  }, [BEHAVIOUR, markup, prepare ? prepare.toString() : ""]);
  if (fix) {
    const works = await page.evaluate(async ([url, html]) => {
      const { attachMenu } = await import(url);
      const root = document.getElementById("root");
      root.innerHTML = html;
      const handle = attachMenu(root);
      handle.destroy();
      return true;
    }, [BEHAVIOUR, fix]);
    expect(works).toBe(true);
  }
  return outcome;
}
const GOOD = '<button type="button" data-ui-part="trigger">Actions</button><div id="m" data-ui-part="popup" aria-label="Actions"><div role="none"><button type="button" data-ui-part="item" data-ui-key="ok">Ok</button></div></div>';
const wrapRoot = (popupBody) => `<button type="button" data-ui-part="trigger">Actions</button><div id="m" data-ui-part="popup" aria-label="Actions">${popupBody}</div>`;

for (const [name, body, className, pattern] of [
  ["the same key in the root and a submenu", item("x", "X") + submenu("share", "Share", item("x", "Again")), "CollectionError", /"x"/],
  ["an item key equal to a section key", section("s", "S", item("one", "One"), 'data-ui-selection-mode="single"') + item("s", "S"), "CollectionError", /"s"/],
]) {
  test(`MENU-113 keys are unique across the whole tree: ${name}`, async () => {
    const page = await mount(`<div id="root"></div>`);
    const error = await structure(page, wrapRoot(body), GOOD);
    expect(error?.name).toBe(className);
    expect(error?.message).toMatch(pattern);
  });
}

for (const [name, body] of [
  ["a submenu without a trigger", '<div data-ui-part="submenu"><div id="s-menu" data-ui-part="popup" aria-label="S"><div role="none"><button type="button" data-ui-part="item" data-ui-key="a">A</button></div></div></div>'],
  ["a submenu with two popups", submenu("share", "Share", item("a", "A")).replace("</div></div>", '</div><div id="extra" data-ui-part="popup" aria-label="E"></div></div>')],
  ["a submenu trigger that is a link", '<div data-ui-part="submenu"><div role="none"><a data-ui-part="trigger" data-ui-key="share" href="#x">Share</a></div><div id="s-menu" data-ui-part="popup" aria-label="S"></div></div>'],
  ["a submenu popup without an id", submenu("share", "Share", item("a", "A")).replace('id="share-menu"', "")],
]) {
  test(`MENU-113 malformed submenus and popups are rejected: ${name}`, async () => {
    const page = await mount(`<div id="root"></div>`);
    const error = await structure(page, wrapRoot(body), GOOD);
    expect(error?.name).toBe("MenuStructureError");
  });
}

for (const [name, body] of [
  ["a div item", '<div role="none"><div data-ui-part="item" data-ui-key="x">X</div></div>'],
  ["an anchor without href", '<div role="none"><a data-ui-part="item" data-ui-key="x">X</a></div>'],
]) {
  test(`MENU-113 items must be native buttons or links: ${name}`, async () => {
    const page = await mount(`<div id="root"></div>`);
    const error = await structure(page, wrapRoot(body), GOOD);
    expect(error?.name).toBe("MenuStructureError");
  });
}

test("MENU-113 interactive content inside an item is rejected", async () => {
  const page = await mount(`<div id="root"></div>`);
  // The HTML parser would close the outer button, so the inner one is added with the DOM.
  const error = await structure(page, wrapRoot('<div role="none"><button type="button" data-ui-part="item" data-ui-key="outer">Outer</button></div>'), GOOD, () => {
    document.querySelector('[data-ui-key="outer"]').append(document.createElement("button"));
  });
  expect(error?.name).toBe("MenuStructureError");
  expect(error?.message).toContain("outer");
});

for (const [name, body] of [
  ["two load-more parts", item("a", "A") + '<div data-ui-part="load-more" data-ui-key="m1"></div><div data-ui-part="load-more" data-ui-key="m2"></div>'],
  ["two empty parts", '<div data-ui-part="empty">None</div><div data-ui-part="empty">Nothing</div>'],
  ["a section inside a section", section("outer", "Outer", section("inner", "Inner", item("a", "A")))],
]) {
  test(`MENU-113 duplicate optional parts are rejected: ${name}`, async () => {
    const page = await mount(`<div id="root"></div>`);
    const error = await structure(page, wrapRoot(body), GOOD);
    expect(error?.name).toBe("MenuStructureError");
  });
}

test("MENU-113 direct attachment throws and leaves nothing behind", async () => {
  const page = await mount(`<div id="root"></div>`);
  const error = await structure(page, wrapRoot(item("a", "A") + item("a", "B")), GOOD);
  expect(error?.name).toBe("CollectionError");
  // A failed attach wrote nothing, and a second attach on the same root works.
  expect(await page.evaluate(() => document.getElementById("root").querySelectorAll("[role=menuitem], [role=menu], [data-ui-root]").length)).toBe(0);
});

// ----------------------------------------------------------------- MENU-114

test("MENU-114 a menu adds nothing to a form submission", async () => {
  const page = await mount(`<form id="f"><input name="a" value="1">${menu({ body: items(FONT), root: 'selection-mode="multiple"' })}</form>`, (root) => {
    window.__submitted = [];
    root.querySelector("form").addEventListener("submit", (event) => { event.preventDefault(); window.__submitted.push([...new FormData(event.target)]); });
  });
  await open(page);
  await press(item$(page, "italic"));
  await expect(item$(page, "italic")).toHaveAttribute("aria-checked", "true");
  await page.evaluate(() => document.getElementById("f").requestSubmit());
  expect(await page.evaluate(() => window.__submitted)).toEqual([[["a", "1"]]]);
  expect(await page.evaluate(() => document.querySelectorAll("#f input[type=hidden]").length)).toBe(0);
  await page.evaluate(() => { delete window.__submitted; });
});

test("MENU-114 the behaviour module is importable and side-effect free", async () => {
  const page = await mount(menu());
  const outcome = await page.evaluate(async (url) => {
    const before = { body: document.body.innerHTML, head: document.head.innerHTML, elements: customElements.get("ui-test-probe") ?? null };
    const module = await import(`${url}?probe=${Date.now()}`);
    return {
      exports: [typeof module.attachMenu, typeof module.towardsSubmenu],
      same: before.body === document.body.innerHTML && before.head === document.head.innerHTML,
    };
  }, BEHAVIOUR);
  expect(outcome).toEqual({ exports: ["function", "function"], same: true });
});
