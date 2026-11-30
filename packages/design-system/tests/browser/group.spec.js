// Group family suite (contract `group`, revision 1, frozen on 6ea84eb).
// Requirement IDs GROUP-001 to GROUP-011 are the brief's; GROUP-101 to 107 are
// the IDs the contract adds. Each case title starts with its requirement ID.
// Rows 27 and 28 touch: they run in chromium and webkit with an emulated-touch
// context (hasTouch, file-wide) and record a Firefox evidence gap, because
// Playwright's Firefox has no touch emulation in this harness (A-6).
// "(simulated)" marks a case that dispatches a synthetic event.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const ENTRY = "/build/elements/group.js";
const BEHAVIOUR = "/build/behaviours/group.js";
// Engine facts measured in Phase B (A-7), in two full runs per engine. Row 28: Firefox has no
// touch emulation here, so it is an evidence gap. Row 58: a pointer focus into a text input
// matches the native :has(:focus-visible) in all three engines, so the CSS path would show a
// ring the source hides; that is why data-ui-focus-visible is projected (contract SG-7).
const ENGINE_FACTS = {
  28: { chromium: true, webkit: true },
  58: { chromium: true, firefox: true, webkit: true },
};

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-group"],
  contextOptions: { hasTouch: true },
  styleOwnership: [],
  verifyReleased: expectReleased,
});

// Every registered ui-* event name (src/internal/events.ts).
const EVENTS = [
  "ui-value-request", "ui-value-change", "ui-input-request", "ui-expanded-request", "ui-expanded-change",
  "ui-focus-request", "ui-sort-request", "ui-open-request", "ui-open-change", "ui-action", "ui-press",
  "ui-remove-request", "ui-load-more", "ui-files", "ui-drag-start", "ui-drag-move", "ui-drag-end",
  "ui-drop-enter", "ui-drop-move", "ui-drop-exit", "ui-drop-activate", "ui-drop", "ui-column-resize",
  "ui-toast-change", "ui-view-change", "ui-submit-request",
];

const page = () => suite.page;
const group = (n = 0) => page().locator("ui-group").nth(n);
const tokens = (locator) => locator.getAttribute("data-ui-state");
const focusVisible = (locator) => locator.getAttribute("data-ui-focus-visible");
const info = (locator) =>
  locator.evaluate((el) => ({
    role: el.getAttribute("role"),
    ready: el.getAttribute("data-ui-ready"),
    root: el.getAttribute("data-ui-root"),
    state: el.getAttribute("data-ui-state"),
    focusVisible: el.getAttribute("data-ui-focus-visible"),
    ariaDisabled: el.getAttribute("aria-disabled"),
    ariaInvalid: el.getAttribute("aria-invalid"),
    ariaReadonly: el.getAttribute("aria-readonly"),
    style: el.getAttribute("style"),
    className: el.getAttribute("class"),
  }));

/** Record every ui-* event dispatched anywhere in the document. */
async function recordEvents() {
  await page().evaluate((names) => {
    const log = [];
    const handler = (event) => log.push(event.type);
    for (const name of names) document.addEventListener(name, handler, true);
    window.__groupEvents = {
      log,
      remove: () => { for (const name of names) document.removeEventListener(name, handler, true); },
    };
  }, EVENTS);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__groupEvents?.remove(); delete window.__groupEvents; }));
}
const eventsSeen = () => page().evaluate(() => window.__groupEvents.log.slice());

/** Host focus listeners on the group: records whether relatedTarget was inside it. */
async function recordFocus(index = 0) {
  await page().evaluate((n) => {
    const root = document.querySelectorAll("ui-group")[n];
    const log = [];
    const focusin = (e) => log.push({ type: "focusin", relatedInside: root.contains(e.relatedTarget) });
    const focusout = (e) => log.push({ type: "focusout", relatedInside: root.contains(e.relatedTarget) });
    root.addEventListener("focusin", focusin);
    root.addEventListener("focusout", focusout);
    window.__groupFocus = { log, remove: () => { root.removeEventListener("focusin", focusin); root.removeEventListener("focusout", focusout); } };
  }, index);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__groupFocus?.remove(); delete window.__groupFocus; }));
}
const focusSeen = () => page().evaluate(() => window.__groupFocus.log.slice());

/** Direct attachment of the plain part `[data-ui-part="group"]`; the caller must destroy it. */
const attachDirect = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { attachGroup } = await import(url);
    window.__groupHandle = attachGroup(document.querySelector("#fixture [data-ui-part=group]"), options);
  }, { url: BEHAVIOUR, options });
const releaseDirect = () =>
  page().evaluate(() => { window.__groupHandle?.destroy(); delete window.__groupHandle; });

const tab = () => page().keyboard.press("Tab");
const isFirefox = (testInfo) => testInfo.project.name === "firefox";
const gap = (testInfo, text) => testInfo.annotations.push({ type: "evidence-gap", description: text });

// ---------------------------------------------------------------------------
// GROUP-001 roles and names
// ---------------------------------------------------------------------------
test("GROUP-001 an enhanced group without a role attribute is exposed as group", async () => {
  await suite.mount(`<ui-group aria-label="Controls"><input aria-label="In"></ui-group>`);
  await expect(page().getByRole("group", { name: "Controls" })).toHaveCount(1);
  await expect(group()).toHaveAttribute("role", "group");
});

test("GROUP-001 region named by aria-label is exposed as a named region", async () => {
  await suite.mount(`<ui-group role="region" aria-label="Filters"><input aria-label="Q"></ui-group>`);
  await expect(page().getByRole("region", { name: "Filters" })).toHaveCount(1);
});

test("GROUP-001 region named by aria-labelledby takes the heading text", async () => {
  await suite.mount(`<h2 id="results-title">Results</h2><ui-group role="region" aria-labelledby="results-title"><p>Rows</p></ui-group>`);
  await expect(page().getByRole("region", { name: "Results" })).toHaveCount(1);
});

test("GROUP-001 presentation role writes no group semantics and keeps child roles", async () => {
  await suite.mount(`<ui-group role="presentation"><button type="button">Save</button></ui-group>`);
  await expect(page().getByRole("group")).toHaveCount(0);
  await expect(page().getByRole("region")).toHaveCount(0);
  await expect(page().getByRole("button", { name: "Save", exact: true })).toHaveCount(1);
});

test("GROUP-001 descendants keep their own roles and names", async () => {
  await suite.mount(`<ui-group aria-label="Mix"><input aria-label="Name"><input type="radio" name="r" aria-label="A"><button type="button">Go</button></ui-group>`);
  await expect(group().getByRole("textbox", { name: "Name" })).toHaveCount(1);
  await expect(group().getByRole("radio", { name: "A" })).toHaveCount(1);
  await expect(group().getByRole("button", { name: "Go", exact: true })).toHaveCount(1);
});

test("GROUP-001 region without a name stays unready until it is named", async () => {
  await suite.mount(`<ui-group role="region"><input aria-label="In"></ui-group>`);
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  expect(await info(group())).toMatchObject({ state: null, root: null });
  await group().evaluate((el) => el.setAttribute("aria-label", "Named"));
  await expect(group()).toHaveAttribute("data-ui-ready", "true");
  await expect(group()).toHaveAttribute("data-ui-root", "group");
});

test("GROUP-001 removing a region's name returns it to unready", async () => {
  await suite.mount(`<ui-group role="region" aria-label="Named"><input aria-label="In"></ui-group>`);
  await expect(group()).toHaveAttribute("data-ui-ready", "true");
  await group().evaluate((el) => el.removeAttribute("aria-label"));
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  expect(await info(group())).toMatchObject({ state: null, root: null });
});

// ---------------------------------------------------------------------------
// GROUP-002 focus boundary and focus-within
// ---------------------------------------------------------------------------
// Text inputs, not buttons: WebKit on macOS keeps buttons out of the Tab order (D-043), so the same key sequence needs inputs.
const PAIR = `<ui-group aria-label="Pair"><input aria-label="Start"><input aria-label="Next"></ui-group><input aria-label="Outside">`;

test("GROUP-002 focusin and focusout show only the entry and exit of the group", async () => {
  await suite.mount(PAIR);
  await recordFocus(0);
  await tab(); // into Start
  await tab(); // to Next (internal)
  await tab(); // to Outside (exit)
  expect(await focusSeen()).toEqual([
    { type: "focusin", relatedInside: false },
    { type: "focusout", relatedInside: true },
    { type: "focusin", relatedInside: true },
    { type: "focusout", relatedInside: false },
  ]);
  expect(await focusSeen()).toHaveLength(4);
});

test("GROUP-002 focus-within holds through internal movement and clears on exit", async () => {
  await suite.mount(PAIR);
  const within = () => group().evaluate((el) => el.matches(":focus-within"));
  await tab();
  expect(await within()).toBe(true);
  await tab();
  expect(await within()).toBe(true);
  await tab();
  expect(await within()).toBe(false);
});

test("GROUP-002 a child focused before attach gives native focus-within but no projection", async () => {
  await suite.mount(`<div data-ui-part="group" role="group" aria-label="Pre"><input id="pre" aria-label="Pre input"></div>`);
  await page().locator("#pre").focus();
  await attachDirect({});
  try {
    const result = await page().locator("#pre").evaluate((el) => ({ within: el.closest("[data-ui-part=group]").matches(":focus-within"), focusVisible: el.closest("[data-ui-part=group]").getAttribute("data-ui-focus-visible") }));
    // Source parity (useFocusRing.ts 47 to 49): the projection starts outside, the native pseudo-class does not.
    expect(result).toEqual({ within: true, focusVisible: null });
  } finally {
    await releaseDirect();
  }
});

test("GROUP-002 focus-within holds after a pointer press on a child", async () => {
  await suite.mount(PAIR);
  await page().locator("input").first().click();
  expect(await page().evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe("Start");
  await tab();
  expect(await page().evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe("Next");
  expect(await group().evaluate((el) => el.matches(":focus-within"))).toBe(true);
});

// ---------------------------------------------------------------------------
// GROUP-003 disabled, read-only and invalid
// ---------------------------------------------------------------------------
test("GROUP-003 disabled group projects its token and leaves children enabled", async () => {
  await suite.mount(`<ui-group aria-label="D" disabled><input aria-label="Name"><button type="button">Go</button></ui-group>`);
  expect(await tokens(group())).toBe("disabled");
  expect(await group().evaluate((el) => el.getAttribute("aria-disabled"))).toBe(null);
  expect(await page().getByRole("textbox", { name: "Name" }).isDisabled()).toBe(false);
  expect(await page().getByRole("button", { name: "Go", exact: true }).isEnabled()).toBe(true);
  await page().getByRole("textbox", { name: "Name" }).click();
  await page().keyboard.type("x");
  await expect(page().getByRole("textbox", { name: "Name" })).toHaveValue("x");
});

test("GROUP-003 a disabled group keeps child values in FormData, unlike a disabled fieldset", async () => {
  await suite.mount(`<form id="f"><fieldset disabled><input name="fs" value="1" aria-label="FS"></fieldset><ui-group disabled><input name="gp" value="2" aria-label="GP"></ui-group></form>`);
  const entries = await page().evaluate(() => [...new FormData(document.getElementById("f")).entries()]);
  expect(entries).toEqual([["gp", "2"]]);
  expect(await page().getByLabel("GP", { exact: true }).isDisabled()).toBe(false);
  expect(await page().getByLabel("FS", { exact: true }).isDisabled()).toBe(true);
});

test("GROUP-003 read-only projects its token and writes no ARIA on the group", async () => {
  await suite.mount(`<ui-group aria-label="R" readonly><input aria-label="Value" value="a"></ui-group>`);
  expect(await tokens(group())).toBe("readonly");
  expect(await group().evaluate((el) => el.getAttribute("aria-readonly"))).toBe(null);
  await page().getByLabel("Value", { exact: true }).click();
  await page().keyboard.type("b");
  await expect(page().getByLabel("Value", { exact: true })).toHaveValue("ab");
});

test("GROUP-003 invalid projects its token and writes no ARIA", async () => {
  await suite.mount(`<ui-group aria-label="I" invalid><input aria-label="Req" required></ui-group>`);
  expect(await tokens(group())).toBe("invalid");
  expect(await group().evaluate((el) => el.getAttribute("aria-invalid"))).toBe(null);
  expect(await page().getByLabel("Req", { exact: true }).evaluate((el) => el.checkValidity())).toBe(false);
});

const COMBOS = [
  [false, false, false, null],
  [true, false, false, "disabled"],
  [false, true, false, "readonly"],
  [false, false, true, "invalid"],
  [true, true, false, "disabled readonly"],
  [true, false, true, "disabled invalid"],
  [false, true, true, "readonly invalid"],
  [true, true, true, "disabled readonly invalid"],
];
const COMBO_TITLES = [
  "GROUP-003 disabled=false readonly=false invalid=false projects no tokens",
  "GROUP-003 disabled=true readonly=false invalid=false projects disabled only",
  "GROUP-003 disabled=false readonly=true invalid=false projects readonly only",
  "GROUP-003 disabled=false readonly=false invalid=true projects invalid only",
  "GROUP-003 disabled=true readonly=true invalid=false projects disabled and readonly",
  "GROUP-003 disabled=true readonly=false invalid=true projects disabled and invalid",
  "GROUP-003 disabled=false readonly=true invalid=true projects readonly and invalid",
  "GROUP-003 disabled=true readonly=true invalid=true projects all three",
];
COMBOS.forEach(([d, r, i, expected], index) => {
  test(COMBO_TITLES[index], async () => {
    const attributes = [d && "disabled", r && "readonly", i && "invalid"].filter(Boolean).join(" ");
    await suite.mount(`<ui-group aria-label="C" ${attributes}><input aria-label="In"></ui-group>`);
    expect(await tokens(group())).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// GROUP-004 hover and touch
// ---------------------------------------------------------------------------
const NEST = `<ui-group aria-label="Nest"><div><input aria-label="A"></div><input aria-label="B"></ui-group><p>Elsewhere</p>`;

test("GROUP-004 :hover covers the group across nested children and clears on leave", async () => {
  await suite.mount(NEST);
  const hovered = () => group().evaluate((el) => el.matches(":hover"));
  await page().getByLabel("A", { exact: true }).hover();
  expect(await hovered()).toBe(true);
  await page().getByLabel("B", { exact: true }).hover();
  expect(await hovered()).toBe(true);
  await page().getByText("Elsewhere").hover();
  expect(await hovered()).toBe(false);
});

test("GROUP-004 pointerenter and pointerleave fire once on the group", async () => {
  await suite.mount(NEST);
  await page().evaluate(() => {
    const el = document.querySelector("ui-group");
    window.__pointer = { enter: 0, leave: 0 };
    el.addEventListener("pointerenter", () => { window.__pointer.enter += 1; });
    el.addEventListener("pointerleave", () => { window.__pointer.leave += 1; });
  });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__pointer; }));
  await page().getByLabel("A", { exact: true }).hover();
  await page().getByLabel("B", { exact: true }).hover();
  expect(await page().evaluate(() => window.__pointer)).toEqual({ enter: 1, leave: 0 });
  await page().getByText("Elsewhere").hover();
  expect(await page().evaluate(() => window.__pointer)).toEqual({ enter: 1, leave: 1 });
});

test("GROUP-004 a disabled group keeps native :hover (recorded difference)", async () => {
  await suite.mount(`<ui-group aria-label="D"><input aria-label="X"></ui-group>`);
  await page().getByLabel("X", { exact: true }).hover();
  await group().evaluate((el) => { el.options = { disabled: true }; });
  const result = await group().evaluate((el) => ({
    hover: el.matches(":hover"),
    gated: el.matches(":hover:not([data-ui-state~='disabled'])"),
    token: el.getAttribute("data-ui-state"),
  }));
  // Source: useHover.ts line 237 ends hover while disabled. Keel's native :hover cannot be gated in JavaScript (A-5).
  expect(result).toEqual({ hover: true, gated: false, token: "disabled" });
});

test("GROUP-004 a touch tap dispatches nothing and projects nothing", async ({}, testInfo) => {
  if (isFirefox(testInfo)) return gap(testInfo, "Firefox touch emulation is unavailable in this harness (A-6)");
  await suite.mount(`<ui-group aria-label="T"><input aria-label="Tap"></ui-group>`);
  await recordEvents();
  const box = await page().getByLabel("Tap", { exact: true }).boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  expect(await eventsSeen()).toEqual([]);
  expect(await tokens(group())).toBe(null);
  expect(await focusVisible(group())).toBe(null);
});

test("GROUP-004 :hover after a touch tap matches the recorded engine value", async ({}, testInfo) => {
  if (isFirefox(testInfo)) return gap(testInfo, "Firefox touch emulation is unavailable in this harness (A-6)");
  await suite.mount(`<ui-group aria-label="T"><input aria-label="Tap"></ui-group>`);
  const box = await page().getByLabel("Tap", { exact: true }).boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const hovered = await group().evaluate((el) => el.matches(":hover"));
  testInfo.annotations.push({ type: "engine-fact", description: `${testInfo.project.name}: :hover after tap = ${hovered}` });
  expect(hovered).toBe(ENGINE_FACTS[28][testInfo.project.name]);
});

// ---------------------------------------------------------------------------
// GROUP-005 removal and replacement during focus
// ---------------------------------------------------------------------------
test("GROUP-005 removing the focused child clears focus state without a focusout", async () => {
  await suite.mount(`<ui-group aria-label="R"><input id="go" aria-label="Go"><button type="button">Other</button></ui-group>`);
  await page().locator("#go").focus();
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
  await page().evaluate(() => document.getElementById("go").remove());
  await expect.poll(() => group().evaluate((el) => el.matches(":focus-within"))).toBe(false);
  expect(await focusVisible(group())).toBe(null);
});

test("GROUP-005 replacing the group during a pending observation leaves no stale focus", async () => {
  await suite.mount(`<ui-group aria-label="Old"><input id="old-in" aria-label="Old input"></ui-group>`);
  await page().locator("#old-in").focus();
  await page().evaluate(() => {
    const old = document.querySelector("ui-group");
    const input = document.getElementById("old-in");
    input.remove(); // a pending observation of the child list
    const fresh = document.createElement("ui-group");
    fresh.setAttribute("aria-label", "Fresh");
    fresh.innerHTML = '<input aria-label="New input">';
    old.replaceWith(fresh);
  });
  await expect(page().getByRole("group", { name: "Fresh" })).toHaveCount(1);
  expect(await info(group())).toMatchObject({ focusVisible: null });
  expect(await group().evaluate((el) => el.matches(":focus-within"))).toBe(false);
});

test("GROUP-005 a replaced group's listeners never fire after removal", async () => {
  await suite.mount(`<ui-group aria-label="Keep"><input aria-label="Keep input"></ui-group>`);
  await page().evaluate(() => {
    const old = document.querySelector("ui-group");
    window.__replaced = { old, count: 0 };
    old.addEventListener("focusin", () => { window.__replaced.count += 1; });
    old.replaceWith(Object.assign(document.createElement("ui-group"), { innerHTML: '<input aria-label="Fresh input">' }));
  });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__replaced; }));
  await page().getByLabel("Fresh input", { exact: true }).focus();
  expect(await page().evaluate(() => window.__replaced.count)).toBe(0);
  expect(await page().evaluate(() => window.__replaced.old.hasAttribute("data-ui-focus-visible"))).toBe(false);
});

// ---------------------------------------------------------------------------
// GROUP-006 markup, property before upgrade, invalid structure
// ---------------------------------------------------------------------------
test("GROUP-006 markup initialised by innerHTML is named and projected without a stylesheet", async () => {
  await suite.mount(`<ui-group role="region" aria-labelledby="addr-title" disabled readonly invalid><h3 id="addr-title">Address</h3><input aria-label="Street"></ui-group>`);
  await expect(page().getByRole("region", { name: "Address" })).toHaveCount(1);
  expect(await tokens(group())).toBe("disabled readonly invalid");
  await expect(group()).toHaveAttribute("data-ui-ready", "true");
});

test("GROUP-006 options assigned before upgrade are recovered", async () => {
  await suite.mount("", async (fixture) => {
    await fixture.evaluate(async (root, entry) => {
      const { UiGroupElement } = await import(entry);
      const tag = "ui-group-probe-33";
      const el = document.createElement(tag);
      el.options = { disabled: true };
      el.setAttribute("aria-label", "Probe");
      el.innerHTML = '<input aria-label="Probe input">';
      root.append(el);
      customElements.define(tag, class extends UiGroupElement {});
    }, ENTRY);
  });
  const probe = page().locator("ui-group-probe-33");
  await expect(probe).toHaveAttribute("data-ui-ready", "true");
  expect(await tokens(probe)).toBe("disabled");
});

test("GROUP-006 attributes present at connection project on the first attachment", async () => {
  await suite.mount(`<ui-group aria-label="A" disabled readonly invalid><input aria-label="In"></ui-group>`);
  expect(await tokens(group())).toBe("disabled readonly invalid");
});

test("GROUP-006 an unsupported role value is unready and reports the error", async () => {
  await suite.mount(`<ui-group role="button" aria-label="Bad"><input aria-label="In"></ui-group>`);
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  const reported = await suite.consumeBrowserErrors(/group role must be/);
  expect(reported).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// GROUP-007 options replacement, precedence, refresh, no request
// ---------------------------------------------------------------------------
test("GROUP-008 not applicable: the group has no value channel, so no interaction or update emits a value event", async () => {
  await suite.mount(`<ui-group id="g" role="group" aria-label="Controls"><input aria-label="A"><button type="button">B</button></ui-group>`);
  const page = suite.page;
  await page.evaluate(() => {
    window.__groupEvents = [];
    for (const type of ["ui-value-request", "ui-value-change", "ui-input-request", "ui-value-commit"]) document.addEventListener(type, (event) => window.__groupEvents.push(event.type), true);
  });
  await page.locator("#g input").fill("x");
  await page.locator("#g button").focus();
  await page.keyboard.press("Enter");
  await page.evaluate(() => { const g = document.getElementById("g"); g.setAttribute("disabled", ""); g.removeAttribute("disabled"); g.refresh(); });
  expect(await page.evaluate(() => window.__groupEvents)).toEqual([]);
  expect(await page.evaluate(() => ["value", "defaultValue", "selectedKeys"].filter((name) => name in document.getElementById("g")))).toEqual([]);
});

test("GROUP-007 a complete snapshot reverts an omitted disabled to its fallback", async () => {
  await suite.mount(`<ui-group aria-label="S" aria-disabled="true"><input aria-label="In"></ui-group>`);
  // The host's aria-disabled is the fallback (Group.tsx line 108), so no option means disabled.
  expect(await tokens(group())).toBe("disabled");
  await group().evaluate((el) => { el.options = { disabled: false, invalid: true }; });
  expect(await tokens(group())).toBe("invalid");
  await group().evaluate((el) => { el.options = {}; });
  expect(await tokens(group())).toBe("disabled");
});

test("GROUP-007 an attribute change after .options overrides its field", async () => {
  await suite.mount(`<ui-group aria-label="P"><input aria-label="In"></ui-group>`);
  await group().evaluate((el) => { el.options = { disabled: false }; });
  expect(await tokens(group())).toBe(null);
  await group().evaluate((el) => el.setAttribute("disabled", ""));
  await expect(group()).toHaveAttribute("data-ui-state", "disabled");
  await group().evaluate((el) => el.removeAttribute("disabled"));
  await expect(group()).not.toHaveAttribute("data-ui-state");
});

test("GROUP-007 refresh reconciles a changed name without stale state", async () => {
  await suite.mount(`<ui-group aria-label="Old" disabled><input aria-label="In"></ui-group>`);
  await group().evaluate((el) => { el.setAttribute("aria-label", "New"); el.setAttribute("role", "presentation"); el.refresh(); });
  await expect(page().getByRole("group")).toHaveCount(0);
  expect(await tokens(group())).toBe("disabled");
});

test("GROUP-007 options updates and refresh dispatch no DOM event", async () => {
  await suite.mount(`<ui-group aria-label="E"><input aria-label="In"></ui-group>`);
  await recordEvents();
  await page().getByLabel("In", { exact: true }).focus();
  await group().evaluate((el) => { el.options = { disabled: true, readOnly: true }; el.refresh(); el.options = { invalid: true }; });
  expect(await eventsSeen()).toEqual([]);
});

// GROUP-008 has no case: the group has no value channel (contract section "Value channels").

// ---------------------------------------------------------------------------
// GROUP-009 disconnect, reconnect, pending reconcile
// ---------------------------------------------------------------------------
test("GROUP-009 reconnecting starts from a fresh attachment", async () => {
  await suite.mount(`<ui-group aria-label="G" disabled><input id="inside" aria-label="In"></ui-group>`);
  await page().locator("#inside").focus();
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
  await page().evaluate(() => {
    const el = document.querySelector("ui-group");
    el.remove();
    document.getElementById("fixture").append(el);
  });
  await expect(group()).toHaveAttribute("data-ui-state", "disabled");
  expect(await focusVisible(group())).toBe(null);
  await page().locator("#inside").focus();
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
});

test("GROUP-009 a pending reconcile after detach projects nothing", async () => {
  await suite.mount(`<ui-group aria-label="P" disabled><input aria-label="In"></ui-group>`);
  const detached = await page().evaluate(() => {
    const el = document.querySelector("ui-group");
    el.querySelector("input").remove(); // a pending child-list observation
    el.remove();
    return { state: el.getAttribute("data-ui-state"), root: el.getAttribute("data-ui-root") };
  });
  expect(detached).toEqual({ state: null, root: null });
});

// ---------------------------------------------------------------------------
// GROUP-010 instances, nesting, destroy, composition boundary
// ---------------------------------------------------------------------------
test("GROUP-010 two sibling groups keep independent tokens and focus", async () => {
  await suite.mount(`<ui-group aria-label="A" disabled><input aria-label="a1"></ui-group><ui-group aria-label="B"><input aria-label="b1"></ui-group>`);
  await page().getByLabel("b1", { exact: true }).focus();
  await expect(group(1)).toHaveAttribute("data-ui-focus-visible", "true");
  expect(await focusVisible(group(0))).toBe(null);
  expect(await tokens(group(0))).toBe("disabled");
  expect(await tokens(group(1))).toBe(null);
});

test("GROUP-010 outer focus-within holds inside a nested group and disabling the inner leaves the outer", async () => {
  await suite.mount(`<ui-group aria-label="Outer"><input aria-label="o"><ui-group aria-label="Inner" disabled><input aria-label="i"></ui-group></ui-group>`);
  await page().getByLabel("i", { exact: true }).focus();
  expect(await group(0).evaluate((el) => el.matches(":focus-within"))).toBe(true);
  expect(await tokens(group(0))).toBe(null);
  expect(await page().getByLabel("o", { exact: true }).isDisabled()).toBe(false);
  expect(await tokens(group(1))).toBe("disabled");
});

test("GROUP-010 destroy removes only controller-owned writes", async () => {
  await suite.mount(`<ui-group aria-label="D" disabled><input aria-label="In"></ui-group>`);
  await group().evaluate((el) => el.setAttribute("data-host", "kept"));
  const element = await group().elementHandle();
  await element.evaluate((el) => el.remove());
  const after = await element.evaluate((el) => ({
    host: el.getAttribute("data-host"),
    state: el.getAttribute("data-ui-state"),
    root: el.getAttribute("data-ui-root"),
    role: el.getAttribute("role"),
  }));
  expect(after).toEqual({ host: "kept", state: null, root: null, role: null });
});

test("GROUP-010 a plain group part does not hide its descendants from the outer root", async () => {
  await suite.mount(`<div id="outer" data-ui-root="outer"><div role="group" data-ui-part="group"><input data-ui-part="input"></div></div>`);
  const visible = await page().evaluate(() => {
    const outer = document.getElementById("outer");
    return [...outer.querySelectorAll('[data-ui-part="input"]')].filter((el) => el.closest("[data-ui-root]") === outer).length;
  });
  expect(visible).toBe(1);
});

test("GROUP-010 a ui-group boundary hides its parts from the outer root", async () => {
  await suite.mount(`<div id="outer" data-ui-root="outer"><ui-group aria-label="Wrap"><input data-ui-part="input"></ui-group></div>`);
  const visible = await page().evaluate(() => {
    const outer = document.getElementById("outer");
    // The instance-boundary rule of controller.ts: a ui-* element or a data-ui-root element is a boundary.
    const boundary = (el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (node === outer) return outer;
        if (node.localName.startsWith("ui-") || node.hasAttribute("data-ui-root")) return node;
      }
      return null;
    };
    return [...outer.querySelectorAll('[data-ui-part="input"]')].filter((el) => boundary(el) === outer).length;
  });
  expect(visible).toBe(0);
});

// ---------------------------------------------------------------------------
// GROUP-011 repetition and alternative order on one page
// ---------------------------------------------------------------------------
const SCENARIO_FOCUS = `<ui-group aria-label="Focus"><input aria-label="F1"></ui-group>`;
const SCENARIO_DISABLED = `<ui-group aria-label="Dis" disabled readonly><input aria-label="D1"></ui-group>`;

test("GROUP-011 the lifecycle scenario repeated on one page returns to baseline", async () => {
  for (let pass = 0; pass < 2; pass += 1) {
    await suite.mount(SCENARIO_FOCUS);
    await page().getByLabel("F1", { exact: true }).focus();
    await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
    await suite.unmount();
  }
});

test("GROUP-011 the scenarios in reversed order leave no residue", async () => {
  await suite.mount(SCENARIO_DISABLED);
  expect(await tokens(group())).toBe("disabled readonly");
  await suite.unmount();
  await suite.mount(SCENARIO_FOCUS);
  await page().getByLabel("F1", { exact: true }).focus();
  expect(await tokens(group())).toBe(null);
  await suite.unmount();
});

// ---------------------------------------------------------------------------
// GROUP-101 role default and direct role validity
// ---------------------------------------------------------------------------
test("GROUP-101 the default role is written only when absent and restored on destroy", async () => {
  await suite.mount(`<div data-ui-part="group" aria-label="Direct"><input aria-label="In"></div><div data-ui-part="group" role="region" aria-label="Host"></div>`);
  const result = await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    const [plain, region] = document.querySelectorAll("#fixture [data-ui-part=group]");
    const one = attachGroup(plain, {});
    const two = attachGroup(region, {});
    const written = [plain.getAttribute("role"), region.getAttribute("role")];
    one.destroy();
    two.destroy();
    return { written, after: [plain.getAttribute("role"), region.getAttribute("role")] };
  }, BEHAVIOUR);
  expect(result).toEqual({ written: ["group", "region"], after: [null, "region"] });
});

test("GROUP-101 direct attachment rejects an unsupported role", async () => {
  await suite.mount(`<div data-ui-part="group" role="button"></div>`);
  const result = await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    try {
      attachGroup(document.querySelector("#fixture [data-ui-part=group]"), {});
      return null;
    } catch (error) {
      return { name: error.name, root: document.querySelector("#fixture [data-ui-part=group]").getAttribute("data-ui-root") };
    }
  }, BEHAVIOUR);
  expect(result).toEqual({ name: "GroupStructureError", root: null });
});

// ---------------------------------------------------------------------------
// GROUP-102 region naming
// ---------------------------------------------------------------------------
test("GROUP-102 aria-labelledby to a missing id is not a usable name", async () => {
  await suite.mount(`<ui-group role="region" aria-labelledby="missing"><input aria-label="In"></ui-group>`);
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  await suite.unmount();
  await suite.mount(`<div data-ui-part="group" role="region" aria-labelledby="missing"></div>`);
  expect(await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    try { attachGroup(document.querySelector("#fixture [data-ui-part=group]"), {}); return null; }
    catch (error) { return error.name; }
  }, BEHAVIOUR)).toBe("GroupStructureError");
});

test("GROUP-102 aria-labelledby to empty text is not a usable name", async () => {
  await suite.mount(`<h2 id="blank">   </h2><ui-group role="region" aria-labelledby="blank"><input aria-label="In"></ui-group>`);
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  await suite.unmount();
  await suite.mount(`<h2 id="blank">   </h2><div data-ui-part="group" role="region" aria-labelledby="blank"></div>`);
  expect(await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    try { attachGroup(document.querySelector("#fixture [data-ui-part=group]"), {}); return null; }
    catch (error) { return error.name; }
  }, BEHAVIOUR)).toBe("GroupStructureError");
});

// ---------------------------------------------------------------------------
// GROUP-103 focus-visible within (CI-3)
// ---------------------------------------------------------------------------
const FOCUS_FIELD = `<ui-group aria-label="Field"><input aria-label="Text"></ui-group><input aria-label="After">`;

test("GROUP-103 a pointer focus does not project focus-visible", async () => {
  await suite.mount(FOCUS_FIELD);
  await page().getByLabel("Text", { exact: true }).click();
  expect(await focusVisible(group())).toBe(null);
  expect(await page().getByLabel("Text", { exact: true }).evaluate((el) => el === document.activeElement)).toBe(true);
});

test("GROUP-103 a Tab entry projects focus-visible", async () => {
  await suite.mount(FOCUS_FIELD);
  await page().locator("body").focus();
  await page().locator("#before-fixture").focus();
  await tab();
  expect(await page().getByLabel("Text", { exact: true }).evaluate((el) => el === document.activeElement)).toBe(true);
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
});

test("GROUP-103 a script focus after keyboard interaction projects focus-visible", async () => {
  await suite.mount(FOCUS_FIELD);
  await page().locator("#before-fixture").focus();
  await tab(); // into Text (keyboard)
  await tab(); // to After: outside
  await expect(group()).not.toHaveAttribute("data-ui-focus-visible");
  await page().getByLabel("Text", { exact: true }).focus(); // script focus, no preceding input
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
});

test("GROUP-103 typing in a text child after a pointer focus does not project focus-visible", async () => {
  await suite.mount(FOCUS_FIELD);
  await page().getByLabel("Text", { exact: true }).click();
  await page().keyboard.type("a");
  expect(await focusVisible(group())).toBe(null);
});

test("GROUP-103 typing after a Tab entry keeps focus-visible", async () => {
  await suite.mount(FOCUS_FIELD);
  await page().locator("#before-fixture").focus();
  await tab();
  await page().keyboard.type("b");
  await expect(group()).toHaveAttribute("data-ui-focus-visible", "true");
});

test("GROUP-103 native :has(:focus-visible) after a pointer text focus matches the recorded engine value", async ({}, testInfo) => {
  await suite.mount(FOCUS_FIELD);
  await page().getByLabel("Text", { exact: true }).click();
  const native = await group().evaluate((el) => el.matches(":has(:focus-visible)"));
  testInfo.annotations.push({ type: "engine-fact", description: `${testInfo.project.name}: :has(:focus-visible) after pointer text focus = ${native}` });
  expect(native).toBe(ENGINE_FACTS[58][testInfo.project.name]);
});

// ---------------------------------------------------------------------------
// GROUP-104 projection policy
// ---------------------------------------------------------------------------
test("GROUP-104 the group dispatches no ui-* event and projects no hover or focus-within token", async () => {
  await suite.mount(`<ui-group aria-label="Q" disabled><input aria-label="In"></ui-group><button type="button">After</button>`);
  await recordEvents();
  await page().getByLabel("In", { exact: true }).hover();
  await page().getByLabel("In", { exact: true }).click();
  await page().keyboard.type("z");
  await tab();
  expect(await eventsSeen()).toEqual([]);
  const allowed = ["disabled", "readonly", "invalid"];
  for (const token of ((await tokens(group())) ?? "").split(" ").filter(Boolean)) expect(allowed).toContain(token);
  expect(await tokens(group())).toBe("disabled");
});

// ---------------------------------------------------------------------------
// GROUP-105 host ARIA fallbacks (source parity, no writes)
// ---------------------------------------------------------------------------
test("GROUP-105 host aria-disabled true disables the group when no option is given", async () => {
  await suite.mount(`<ui-group aria-label="H" aria-disabled="true"><input aria-label="In"></ui-group>`);
  expect(await tokens(group())).toBe("disabled");
  expect(await info(group())).toMatchObject({ ariaDisabled: "true", ariaInvalid: null });
});

test("GROUP-105 host aria-invalid true makes the group invalid when no option is given", async () => {
  await suite.mount(`<ui-group aria-label="H" aria-invalid="true"><input aria-label="In"></ui-group>`);
  expect(await tokens(group())).toBe("invalid");
  expect(await info(group())).toMatchObject({ ariaInvalid: "true", ariaDisabled: null });
});

test("GROUP-105 an explicit disabled false overrides host aria-disabled", async () => {
  await suite.mount(`<ui-group aria-label="H" aria-disabled="true"><input aria-label="In"></ui-group>`);
  await group().evaluate((el) => { el.options = { disabled: false }; });
  expect(await tokens(group())).toBe(null);
});

test("GROUP-105 host aria-disabled false does not disable the group", async () => {
  await suite.mount(`<ui-group aria-label="H" aria-disabled="false"><input aria-label="In"></ui-group>`);
  expect(await tokens(group())).toBe(null);
});

// ---------------------------------------------------------------------------
// GROUP-106 appearance boundary
// ---------------------------------------------------------------------------
test("GROUP-106 the group writes no style and no default class", async () => {
  await suite.mount(`<ui-group aria-label="Plain" disabled readonly invalid><input aria-label="In"></ui-group>`);
  await page().getByLabel("In", { exact: true }).click();
  const writes = await info(group());
  expect(writes.style).toBe(null);
  expect(writes.className).toBe(null);
});

// ---------------------------------------------------------------------------
// GROUP-107 direct attachment failures
// ---------------------------------------------------------------------------
test("GROUP-107 a non-boolean option throws before any attachment", async () => {
  await suite.mount(`<div data-ui-part="group" aria-label="T"></div>`);
  const result = await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    const root = document.querySelector("#fixture [data-ui-part=group]");
    try { attachGroup(root, { disabled: "yes" }); return null; }
    catch (error) { return { name: error.name, root: root.getAttribute("data-ui-root") }; }
  }, BEHAVIOUR);
  expect(result).toEqual({ name: "TypeError", root: null });
});

test("GROUP-107 a duplicate attachment throws and leaves the first intact", async () => {
  await suite.mount(`<div data-ui-part="group" aria-label="T"></div>`);
  await attachDirect({ disabled: true });
  try {
    const result = await page().evaluate(async (url) => {
      const { attachGroup } = await import(url);
      try { attachGroup(document.querySelector("#fixture [data-ui-part=group]"), {}); return null; }
      catch (error) { return error.message; }
    }, BEHAVIOUR);
    expect(result).toMatch(/already attached/);
    expect(await tokens(page().locator("#fixture [data-ui-part=group]"))).toBe("disabled");
  } finally {
    await releaseDirect();
  }
});

test("GROUP-107 a disconnected root throws", async () => {
  await suite.mount(`<div></div>`);
  const message = await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    try { attachGroup(document.createElement("div"), {}); return null; }
    catch (error) { return error.message; }
  }, BEHAVIOUR);
  expect(message).toMatch(/requires a connected root/);
});

test("GROUP-107 direct attachment rejects an unnamed region", async () => {
  await suite.mount(`<div data-ui-part="group" role="region"></div>`);
  const name = await page().evaluate(async (url) => {
    const { attachGroup } = await import(url);
    try { attachGroup(document.querySelector("#fixture [data-ui-part=group]"), {}); return null; }
    catch (error) { return error.name; }
  }, BEHAVIOUR);
  expect(name).toBe("GroupStructureError");
});

test("GROUP-107 an invalid update keeps the previous snapshot", async () => {
  await suite.mount(`<div data-ui-part="group" aria-label="U"></div>`);
  await attachDirect({ disabled: true });
  try {
    const message = await page().evaluate(() => {
      try { window.__groupHandle.update({ invalid: 1 }); return null; }
      catch (error) { return error.name; }
    });
    expect(message).toBe("TypeError");
    expect(await tokens(page().locator("#fixture [data-ui-part=group]"))).toBe("disabled");
  } finally {
    await releaseDirect();
  }
});
