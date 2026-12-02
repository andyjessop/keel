// Toolbar family suite (contract `toolbar`, docs/implementation/contracts/toolbar.md).
// Requirement IDs TOOLBAR-001 to TOOLBAR-011 are the brief's. Each matrix row is one test whose
// title starts with its row ID; variants inside a row run as a loop and name the variant in the
// assertion message. "(simulated)" marks a case that dispatches a synthetic event.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ENTRY = "/build/elements/toolbar.js";
const BEHAVIOUR = "/build/behaviours/toolbar.js";
const TOGGLE_ENTRY = "/build/elements/toggle-button-group.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-toolbar"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const page = () => suite.page;
const bar = (n = 0) => page().locator("ui-toolbar").nth(n);
const press = (key) => page().keyboard.press(key);
const focusedId = () => page().evaluate(() => document.activeElement?.id || null);
const expectFocus = (id) => expect(page().locator(`#${id}`)).toBeFocused();
const attr = (locator, name) => locator.getAttribute(name);

/** Three plain buttons, A to C, inside a labelled toolbar. */
const abc = (attrs = "") =>
  `<ui-toolbar aria-label="Text" ${attrs}><button id="a1" type="button">A</button><button id="a2" type="button">B</button><button id="a3" type="button">C</button></ui-toolbar>`;

// ---------------------------------------------------------------------------
// TOOLBAR-001 arrow navigation order
// ---------------------------------------------------------------------------

test("TOOLBAR-001 horizontal LTR: ArrowRight and ArrowLeft walk the items in order and stop at each end", async () => {
  await suite.mount(abc());
  await expect(bar()).toHaveAttribute("role", "toolbar");
  await expect(bar()).toHaveAttribute("aria-orientation", "horizontal");
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("a2");
  await press("ArrowRight");
  await expectFocus("a3");
  await press("ArrowRight"); // no wrap: the last item keeps focus
  await expectFocus("a3");
  await press("ArrowLeft");
  await expectFocus("a2");
  await press("ArrowLeft");
  await expectFocus("a1");
  await press("ArrowLeft");
  await expectFocus("a1");
});

test("TOOLBAR-001 vertical: ArrowDown and ArrowUp move focus, and the horizontal arrows do nothing", async () => {
  await suite.mount(abc('orientation="vertical"'));
  await expect(bar()).toHaveAttribute("aria-orientation", "vertical");
  await expect(bar()).toHaveAttribute("data-ui-orientation", "vertical");
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("a1");
  await press("ArrowDown");
  await expectFocus("a2");
  await press("ArrowDown");
  await expectFocus("a3");
  await press("ArrowUp");
  await expectFocus("a2");
});

test("TOOLBAR-001 RTL: horizontal arrows reverse, and vertical arrows do not", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text" dir="rtl"><button id="a1" type="button">A</button><button id="a2" type="button">B</button><button id="a3" type="button">C</button></ui-toolbar>`);
  await page().locator("#a1").focus();
  await press("ArrowLeft"); // in RTL, Left is forward
  await expectFocus("a2");
  await press("ArrowRight"); // and Right is back
  await expectFocus("a1");
  await suite.mount(`<ui-toolbar aria-label="Text" dir="rtl" orientation="vertical"><button id="a1" type="button">A</button><button id="a2" type="button">B</button></ui-toolbar>`);
  await page().locator("#a1").focus();
  await press("ArrowDown"); // vertical is not reversed
  await expectFocus("a2");
});

test("TOOLBAR-001 Home and End are not toolbar keys: focus stays on the current item", async () => {
  // The pinned source has no Home or End handling (useToolbar.ts 77-122), so the toolbar keeps them out.
  await suite.mount(abc());
  await page().locator("#a2").focus();
  await press("Home");
  await expectFocus("a2");
  await press("End");
  await expectFocus("a2");
});

// ---------------------------------------------------------------------------
// TOOLBAR-002 Tab entry and exit
// ---------------------------------------------------------------------------

// The Tab route uses text inputs in a vertical toolbar. Engines differ on which controls the native
// Tab sequence includes: WebKit on macOS skips buttons and links by default, and reaches text
// fields (the engine fact is measured by its own case below). A vertical toolbar lets ArrowDown
// move between single-line text fields, because Left and Right belong to the caret there.
const tabbableMarkup = () =>
  `<input id="before" type="text" aria-label="Before"><ui-toolbar aria-label="Text" orientation="vertical"><input id="a1" type="text" aria-label="A"><input id="a2" type="text" aria-label="B"><input id="a3" type="text" aria-label="C"></ui-toolbar><input id="after" type="text" aria-label="After">`;

test("TOOLBAR-002 Tab and Shift+Tab from the middle item leave the toolbar in the matching direction", async () => {
  await suite.mount(tabbableMarkup());
  await page().locator("#a2").focus();
  await press("Tab");
  await expectFocus("after");
  await page().locator("#a2").focus();
  await press("Shift+Tab");
  await expectFocus("before");
});

test("TOOLBAR-002 Tab from the first item jumps to the last item and leaves on the same press", async () => {
  // The source moves focus to the last item and lets the browser perform the Tab (useToolbar.ts 96-107).
  await suite.mount(tabbableMarkup());
  await page().locator("#before").focus();
  await press("Tab"); // entry: the browser's own Tab reaches the first item
  await expectFocus("a1");
  await press("Tab"); // exit: focus is sent to the last item, then the browser leaves it
  await expectFocus("after");
});

test("TOOLBAR-002 keyboard return restores the last focused item", async () => {
  await suite.mount(tabbableMarkup());
  await page().locator("#before").focus();
  await press("Tab");
  await expectFocus("a1");
  await press("ArrowDown");
  await expectFocus("a2");
  await press("Tab");
  await expectFocus("after");
  // Shift+Tab lands on the last item natively; the toolbar then restores the item focus left from.
  await press("Shift+Tab");
  await expectFocus("a2");
});

test("TOOLBAR-002 engine fact: the native Tab sequence reaches a button in this engine", async ({}, testInfo) => {
  // Measured, not assumed. Chromium and Firefox tab to a button; WebKit on macOS does not by default.
  // This is why the route cases above use text inputs.
  await suite.mount(`<button id="before" type="button">Before</button><button id="after" type="button">After</button>`);
  await page().locator("#before").focus();
  await press("Tab");
  const reached = (await focusedId()) === "after";
  expect(reached).toBe(testInfo.project.name !== "webkit");
});

// ---------------------------------------------------------------------------
// TOOLBAR-003 disabled, hidden and removed controls
// ---------------------------------------------------------------------------

test("TOOLBAR-003 disabled and hidden controls are skipped by the arrow keys", async () => {
  await suite.mount(`<ui-toolbar aria-label="Mixed"><button id="a1" type="button">A</button><button id="b" type="button" disabled>B</button><button id="c" type="button" hidden>C</button><button id="d" type="button">D</button></ui-toolbar>`);
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("d");
  await press("ArrowLeft");
  await expectFocus("a1");
});

test("TOOLBAR-003 an aria-disabled control stays in the navigation order, as in the source", async () => {
  // The source tests focusability, not aria-disabled (isFocusable.ts 17-46), so the item is reached.
  await suite.mount(`<ui-toolbar aria-label="Mixed"><button id="a1" type="button">A</button><button id="b" type="button" aria-disabled="true">B</button><button id="c" type="button">C</button></ui-toolbar>`);
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("b");
  await press("ArrowRight");
  await expectFocus("c");
});

test("TOOLBAR-003 a removed control is never reached", async () => {
  await suite.mount(abc());
  await page().evaluate(() => document.getElementById("a2").remove());
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("a3");
});

// ---------------------------------------------------------------------------
// TOOLBAR-004 nested toggle groups
// ---------------------------------------------------------------------------

test("TOOLBAR-004 a toggle group inside a toolbar gets role group, and the toolbar's arrows move through its buttons", async () => {
  await page().evaluate((url) => import(url), TOGGLE_ENTRY);
  await suite.mount(`<ui-toolbar aria-label="Edit"><button id="x" type="button">X</button><ui-toggle-button-group id="g" aria-label="Align"><button id="t1" type="button" data-ui-part="toggle" data-ui-key="l">L</button><button id="t2" type="button" data-ui-part="toggle" data-ui-key="r">R</button></ui-toggle-button-group><button id="y" type="button">Y</button></ui-toolbar>`);
  await expect(page().locator("#g")).toHaveAttribute("role", "radiogroup");
  await expect(bar()).toHaveAttribute("role", "toolbar");
  await page().locator("#x").focus();
  await press("ArrowRight");
  await expectFocus("t1");
  await press("ArrowRight");
  await expectFocus("t2");
  await press("ArrowRight");
  await expectFocus("y");
  await press("ArrowLeft");
  await expectFocus("t2");
});

test("TOOLBAR-004 a nested toggle group keeps its own selection when an item is pressed", async () => {
  await page().evaluate((url) => import(url), TOGGLE_ENTRY);
  await suite.mount(`<ui-toolbar aria-label="Edit"><ui-toggle-button-group id="g" aria-label="Align"><button id="t1" type="button" data-ui-part="toggle" data-ui-key="l">L</button><button id="t2" type="button" data-ui-part="toggle" data-ui-key="r">R</button></ui-toggle-button-group></ui-toolbar>`);
  await pointerPress(page(), page().locator("#t1"));
  await expect(page().locator("#t1")).toHaveAttribute("aria-checked", "true");
  await expect(page().locator("#t2")).toHaveAttribute("aria-checked", "false");
});

// ---------------------------------------------------------------------------
// TOOLBAR-005 text inputs keep their editing keys
// ---------------------------------------------------------------------------

test("TOOLBAR-005 Left and Right in a text input move the caret and do not move focus", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text"><input id="t" type="text" aria-label="Name" value="abc"><button id="b" type="button">B</button></ui-toolbar>`);
  await page().locator("#t").focus();
  // Set the caret directly: End does not move the caret in Firefox or WebKit on macOS under this harness.
  await page().evaluate(() => document.getElementById("t").setSelectionRange(3, 3));
  await press("ArrowLeft");
  await expectFocus("t");
  expect(await page().evaluate(() => document.getElementById("t").selectionStart)).toBe(2);
  await press("ArrowRight");
  await expectFocus("t");
  expect(await page().evaluate(() => document.getElementById("t").selectionStart)).toBe(3);
});

test("TOOLBAR-005 vertical: ArrowDown in a single-line input moves focus, and in a textarea it stays", async () => {
  await suite.mount(`<ui-toolbar aria-label="Stack" orientation="vertical"><input id="t" type="text" aria-label="Name"><textarea id="m" aria-label="Notes"></textarea><button id="b" type="button">B</button></ui-toolbar>`);
  await page().locator("#t").focus();
  await press("ArrowDown");
  await expectFocus("m");
  await press("ArrowDown"); // a textarea keeps Up and Down for its own caret
  await expectFocus("m");
  await page().locator("#t").focus();
  await press("ArrowDown");
  await expectFocus("m");
});

test("TOOLBAR-005 typed characters and spaces are inserted and keep focus in the input", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text"><input id="t" type="text" aria-label="Name"><button id="b" type="button">B</button></ui-toolbar>`);
  await page().locator("#t").focus();
  await page().keyboard.type("a b");
  await expectFocus("t");
  await expect(page().locator("#t")).toHaveValue("a b");
});

// ---------------------------------------------------------------------------
// TOOLBAR-006 removing the focused child
// ---------------------------------------------------------------------------

test("TOOLBAR-006 removing the focused middle control moves focus to the next control and leaves other values alone", async () => {
  await suite.mount(`<ui-toolbar aria-label="Edit"><input id="k" type="checkbox" checked aria-label="Keep"><input id="b" type="text" aria-label="Name" value="kept"><button id="c" type="button">C</button></ui-toolbar>`);
  await page().locator("#b").focus();
  await page().evaluate(() => document.getElementById("b").remove());
  await expectFocus("c");
  await expect(page().locator("#k")).toBeChecked();
});

test("TOOLBAR-006 removing the focused last control moves focus to the previous control", async () => {
  await suite.mount(`<ui-toolbar aria-label="Edit"><button id="a" type="button">A</button><input id="b" type="text" aria-label="Name" value="kept"><button id="c" type="button">C</button></ui-toolbar>`);
  await page().locator("#c").focus();
  await page().evaluate(() => document.getElementById("c").remove());
  await expectFocus("b");
  await expect(page().locator("#b")).toHaveValue("kept");
});

// ---------------------------------------------------------------------------
// TOOLBAR-007 several toolbars on one page
// ---------------------------------------------------------------------------

test("TOOLBAR-007 two toolbars with different names are each found by their own name", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text"><button type="button">Bold</button></ui-toolbar><ui-toolbar aria-label="Align"><button type="button">Left</button></ui-toolbar>`);
  await expect(page().getByRole("toolbar", { name: "Text" })).toHaveCount(1);
  await expect(page().getByRole("toolbar", { name: "Align" })).toHaveCount(1);
});

test("TOOLBAR-007 arrow keys never carry focus from one toolbar into another", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text"><button id="a1" type="button">A</button><button id="a2" type="button">B</button></ui-toolbar><ui-toolbar aria-label="Align"><button id="b1" type="button">C</button><button id="b2" type="button">D</button></ui-toolbar>`);
  await page().locator("#a2").focus();
  await press("ArrowRight");
  await expectFocus("a2");
  await page().locator("#b1").focus();
  await press("ArrowLeft");
  await expectFocus("b1");
});

// ---------------------------------------------------------------------------
// TOOLBAR-008 attachment contract: properties, options and reconciliation
// ---------------------------------------------------------------------------

test("TOOLBAR-008 an orientation set as a property before attachment is used from the first attach", async () => {
  await suite.mount(`<ui-toolbar aria-label="Stack"><button id="a1" type="button">A</button><button id="a2" type="button">B</button></ui-toolbar>`, async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-toolbar").options = { orientation: "vertical" };
    });
  });
  await expect(bar()).toHaveAttribute("aria-orientation", "vertical");
  await page().locator("#a1").focus();
  await press("ArrowDown");
  await expectFocus("a2");
});

test("TOOLBAR-008 a complete options snapshot is applied synchronously, and an omitted orientation returns to horizontal", async () => {
  await suite.mount(abc());
  const seen = await page().evaluate(() => {
    const el = document.querySelector("ui-toolbar");
    el.options = { orientation: "vertical" };
    const vertical = [el.getAttribute("aria-orientation"), el.getAttribute("data-ui-orientation")];
    el.options = {};
    const horizontal = [el.getAttribute("aria-orientation"), el.getAttribute("data-ui-orientation")];
    return { vertical, horizontal };
  });
  expect(seen).toEqual({ vertical: ["vertical", "vertical"], horizontal: ["horizontal", "horizontal"] });
});

test("TOOLBAR-008 an unknown orientation attribute falls back to the horizontal default", async () => {
  await suite.mount(abc('orientation="diagonal"'));
  await expect(bar()).toHaveAttribute("aria-orientation", "horizontal");
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("a2");
});

// ---------------------------------------------------------------------------
// TOOLBAR-009 disconnect, reconnect, duplicate attachment and obsolete handles
// ---------------------------------------------------------------------------

test("TOOLBAR-009 after a disconnect and reconnect one key press moves one step, so no listener is duplicated", async () => {
  await suite.mount(`<ui-toolbar aria-label="Text"><button id="a1" type="button">A</button><button id="a2" type="button">B</button><button id="a3" type="button">C</button><button id="a4" type="button">D</button></ui-toolbar>`);
  await page().evaluate(() => {
    const el = document.querySelector("ui-toolbar");
    el.remove();
    document.getElementById("fixture").append(el);
  });
  await expect(bar()).toHaveAttribute("role", "toolbar");
  await page().locator("#a1").focus();
  await press("ArrowRight");
  await expectFocus("a2");
});

test("TOOLBAR-009 a duplicate attachment throws, and a handle used after destroy writes nothing", async () => {
  await suite.mount(`<div id="plain" aria-label="Plain"><button type="button">A</button></div>`);
  const result = await page().evaluate(async (url) => {
    const { attachToolbar } = await import(url);
    const el = document.getElementById("plain");
    const handle = attachToolbar(el, { orientation: "horizontal" });
    let duplicate = null;
    try {
      attachToolbar(el);
    } catch (error) {
      duplicate = error.message;
    }
    handle.destroy();
    handle.destroy();
    handle.update({ orientation: "vertical" });
    handle.refresh();
    return {
      duplicate,
      role: el.getAttribute("role"),
      orientation: el.getAttribute("aria-orientation"),
      root: el.getAttribute("data-ui-root"),
    };
  }, BEHAVIOUR);
  expect(result.duplicate).toMatch(/already attached/);
  expect(result).toMatchObject({ role: null, orientation: null, root: null });
});

test("TOOLBAR-009 removing a toolbar that holds focus leaves focus on the page and starts no recovery", async () => {
  await suite.mount(`<button id="outside" type="button">Outside</button>${abc()}`);
  await page().locator("#a2").focus();
  await page().evaluate(() => document.querySelector("ui-toolbar").remove());
  await expect(page().locator("body")).toBeVisible();
  // Give the observer its microtask: a live observer would move focus into the detached toolbar, which cannot happen.
  await page().evaluate(() => new Promise((resolve) => queueMicrotask(resolve)));
  expect(await page().evaluate(() => document.activeElement === document.body)).toBe(true);
});

// ---------------------------------------------------------------------------
// TOOLBAR-010 isolation, nesting and destroy
// ---------------------------------------------------------------------------

test("TOOLBAR-010 two sibling toolbars keep separate orientations", async () => {
  await suite.mount(`<ui-toolbar aria-label="Vertical" orientation="vertical"><button id="a1" type="button">A</button><button id="a2" type="button">B</button></ui-toolbar><ui-toolbar aria-label="Horizontal"><button id="b1" type="button">C</button><button id="b2" type="button">D</button></ui-toolbar>`);
  await expect(bar(0)).toHaveAttribute("aria-orientation", "vertical");
  await expect(bar(1)).toHaveAttribute("aria-orientation", "horizontal");
  await page().locator("#a1").focus();
  await press("ArrowDown");
  await expectFocus("a2");
  await page().locator("#b1").focus();
  await press("ArrowDown");
  await expectFocus("b1");
  await press("ArrowRight");
  await expectFocus("b2");
});

test("TOOLBAR-010 a toolbar nested in a toolbar has role group, and the outer toolbar owns its arrow keys", async () => {
  await suite.mount(`<ui-toolbar aria-label="Outer"><button id="o1" type="button">O1</button><ui-toolbar aria-label="Inner"><button id="i1" type="button">I1</button><button id="i2" type="button">I2</button></ui-toolbar><button id="o2" type="button">O2</button></ui-toolbar>`);
  await expect(page().locator('ui-toolbar[aria-label="Inner"]')).toHaveAttribute("role", "group");
  await expect(page().locator('ui-toolbar[aria-label="Outer"]')).toHaveAttribute("role", "toolbar");
  await page().locator("#i1").focus();
  await press("ArrowRight");
  await expectFocus("i2");
  await press("ArrowRight");
  await expectFocus("o2");
});

test("TOOLBAR-010 destroy restores the host's own role and orientation and keeps later host changes", async () => {
  await suite.mount(`<ui-toolbar id="t" aria-label="Host" role="presentation" aria-orientation="vertical"><button type="button">A</button></ui-toolbar>`);
  await expect(bar()).toHaveAttribute("role", "toolbar");
  await page().evaluate(() => {
    const el = document.getElementById("t");
    el.setAttribute("data-host", "kept");
    window.__hostToolbar = el;
    el.remove();
  });
  const restored = await page().evaluate(() => {
    const el = window.__hostToolbar;
    delete window.__hostToolbar;
    return { role: el.getAttribute("role"), orientation: el.getAttribute("aria-orientation"), host: el.getAttribute("data-host"), root: el.getAttribute("data-ui-root") };
  });
  expect(restored).toEqual({ role: "presentation", orientation: "vertical", host: "kept", root: null });
});

// ---------------------------------------------------------------------------
// TOOLBAR-011 repetition and alternative order on one page
// ---------------------------------------------------------------------------

test("TOOLBAR-011 the same keyboard scenario repeated on one page gives the same result each time", async () => {
  for (let run = 1; run <= 2; run++) {
    await suite.mount(abc());
    await page().locator("#a1").focus();
    await press("ArrowRight");
    await expectFocus("a2");
    await press("ArrowRight");
    await expectFocus("a3");
    await press("ArrowRight");
    await expectFocus("a3");
  }
});

test("TOOLBAR-011 vertical and horizontal scenarios in either order leave no residue", async () => {
  const vertical = async () => {
    await suite.mount(abc('orientation="vertical"'));
    await page().locator("#a1").focus();
    await press("ArrowDown");
    await expectFocus("a2");
  };
  const horizontal = async () => {
    await suite.mount(abc());
    await page().locator("#a1").focus();
    await press("ArrowDown");
    await expectFocus("a1");
    await press("ArrowRight");
    await expectFocus("a2");
  };
  await vertical();
  await horizontal();
  await vertical();
  expect(await attr(bar(), "aria-orientation")).toBe("vertical");
  await horizontal();
  expect(await attr(bar(), "aria-orientation")).toBe("horizontal");
});
