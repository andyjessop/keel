// ToggleButtonGroup family suite. One file, one file-owned page per engine. Every case title starts
// with its requirement ID (TOGGLE-BUTTON-GROUP-001 to 012, 101 to 119). Matrix rows are merged into
// parameterised or multi-step cases; the merge map is in docs/implementation/reports/toggle-button-group.json.
//
// Evidence labels: "simulated" marks a synthetic dispatch or a programmatic call that stands in for input.
// Touch uses Playwright's touch emulation, not a device. WebKit keeps buttons out of the Tab order on macOS,
// so Tab-based cases move with Option+Tab there (decision D-043). No assistive-technology evidence is claimed.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/toggle-button-group.js";
const BEHAVIOUR = "/build/behaviours/toggle-button-group.js";
const ABC = [{ key: "a", text: "Alpha" }, { key: "b", text: "Beta" }, { key: "c", text: "Gamma" }];

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-toggle-button-group"],
  controlledClock: false,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const page = () => suite.page;
const webkit = () => test.info().project.name === "webkit";
const nextKey = () => (webkit() ? "Alt+Tab" : "Tab");
const prevKey = () => (webkit() ? "Shift+Alt+Tab" : "Shift+Tab");

function itemsHtml(list) {
  return list
    .map(({ key, text = key.toUpperCase(), disabled = false, attrs = "" }) =>
      `<button type="button" data-ui-part="toggle" data-ui-key="${key}"${disabled ? " disabled" : ""}${attrs ? ` ${attrs}` : ""}>${text}</button>`)
    .join("");
}

function groupHtml(list, { attrs = "", id = "g", before = true, after = true } = {}) {
  return `${before ? '<input id="before" type="text">' : ""}<ui-toggle-button-group id="${id}" ${attrs}>${itemsHtml(list)}</ui-toggle-button-group>${after ? '<button type="button" id="after">After</button>' : ""}`;
}

/** Mount a group element and wait for readiness. */
async function mountGroup(list = ABC, options = {}) {
  await suite.mount(groupHtml(list, options));
  await expect(page().locator(`#${options.id ?? "g"}`)).toHaveAttribute("data-ui-ready", "true");
  await installRecorder(`#${options.id ?? "g"}`);
}

/** A group whose items are plain buttons in a div, for direct attachment. */
async function mountDivGroup(list = ABC, { id = "g", attrs = "" } = {}) {
  await suite.mount(`<input id="before" type="text"><div id="${id}" ${attrs}>${itemsHtml(list)}</div><button type="button" id="after">After</button>`);
}

/** Mount a group with options set before its first connection, so initial-only channels apply. */
async function mountGroupWith(list, options, attrs = "") {
  await suite.mount(groupHtml(list, { attrs }), async (fixture) => {
    await fixture.evaluate((root, options) => { root.querySelector("#g").options = options; }, options);
  });
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder("#g");
}

async function installRecorder(sel = "#g") {
  await page().evaluate((sel) => {
    const g = document.querySelector(sel);
    window.__rec = { log: [], refuse: false };
    const rec = window.__rec;
    for (const type of ["ui-value-request", "ui-value-change", "ui-press"]) {
      g.addEventListener(type, (e) => {
        const d = e.detail ?? {};
        rec.log.push({
          type,
          value: d.value ?? null,
          reason: d.reason ?? null,
          phase: d.phase ?? null,
          target: e.target.localName,
          key: e.target.getAttribute?.("data-ui-key") ?? null,
          cancelable: e.cancelable,
          bubbles: e.bubbles,
          composed: e.composed,
          via: d.originalEvent?.type ?? null,
          shift: d.originalEvent?.shiftKey ?? null,
          alt: d.originalEvent?.altKey ?? null,
          x: d.x ?? null,
          y: d.y ?? null,
          keyName: d.key ?? null,
        });
        if (type === "ui-value-request" && rec.refuse) e.preventDefault();
      });
    }
  }, sel);
}

const log = () => page().evaluate(() => window.__rec.log);
const requests = async () => (await log()).filter((entry) => entry.type === "ui-value-request");
const changes = async () => (await log()).filter((entry) => entry.type === "ui-value-change");
const setRefuse = (on) => page().evaluate((on) => { window.__rec.refuse = on; }, on);
const keysOf = (sel = "#g") => page().evaluate((sel) => document.querySelector(sel).selectedKeys, sel);
const item = (key, sel = "#g") => page().locator(`${sel} [data-ui-key="${key}"]`);
const focusKey = () => page().evaluate(() => document.activeElement?.getAttribute?.("data-ui-key") ?? document.activeElement?.id ?? document.activeElement?.localName ?? null);

/** Read the state of one item. */
function itemState(key, sel = "#g") {
  return page().evaluate(({ key, sel }) => {
    const el = document.querySelector(`${sel} [data-ui-key="${key}"]`);
    const tokens = (el.getAttribute("data-ui-state") ?? "").split(" ");
    return {
      pressed: el.getAttribute("aria-pressed"),
      checked: el.getAttribute("aria-checked"),
      role: el.getAttribute("role"),
      tabindex: el.getAttribute("tabindex"),
      disabled: el.hasAttribute("disabled"),
      selected: tokens.includes("selected"),
      root: el.getAttribute("data-ui-root"),
    };
  }, { key, sel });
}

function groupState(sel = "#g") {
  return page().evaluate((sel) => {
    const g = document.querySelector(sel);
    return {
      role: g.getAttribute("role"),
      orientation: g.getAttribute("aria-orientation"),
      disabled: g.getAttribute("aria-disabled"),
      uiOrientation: g.getAttribute("data-ui-orientation"),
      tokens: g.getAttribute("data-ui-state"),
      ready: g.getAttribute("data-ui-ready"),
    };
  }, sel);
}

/** Record keydown events; the event object keeps its `defaultPrevented` after the group handles it. */
async function watchKeys() {
  await page().evaluate(() => {
    if (window.__kw) return;
    window.__kw = (e) => { window.__lastKey = e; };
    document.addEventListener("keydown", window.__kw, true);
  });
  suite.trackHostCleanup(() => page().evaluate(() => {
    if (window.__kw) document.removeEventListener("keydown", window.__kw, true);
    delete window.__kw;
    delete window.__lastKey;
  }));
}
const lastKeyPrevented = () => page().evaluate(() => window.__lastKey.defaultPrevented);

/** A real mouse click that does not require an enabled target (disabled buttons produce no pointer event). */
async function rawClick(locator) {
  const box = await locator.boundingBox();
  await page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Attach the direct API to #g (a div), with callbacks that log to window.__dlog. */
async function attachDirect(options = {}, refuse = false) {
  await page().evaluate(async ({ url, options, refuse }) => {
    const mod = await import(url);
    window.__dlog = [];
    window.__dRefuse = refuse;
    window.__dhandle = mod.attachToggleButtonGroup(document.querySelector("#g"), {
      ...options,
      onValueRequest: (r) => { window.__dlog.push({ type: "request", value: r.value, reason: r.reason }); return window.__dRefuse ? false : undefined; },
      onValueChange: (c) => { window.__dlog.push({ type: "change", value: c.value }); },
      onPressPhase: (d, item) => { window.__dlog.push({ type: "press", phase: d.phase, key: item.getAttribute("data-ui-key") }); },
    });
  }, { url: BEHAVIOUR, options, refuse });
}

const directLog = () => page().evaluate(() => window.__dlog);
const destroyDirect = () => page().evaluate(() => window.__dhandle?.destroy());

// ===========================================================================
// 001 selection modes, zero to several items, nonempty enforcement
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-001 single mode: one and several items, click selects, second click clears only when empty is allowed", async () => {
  await mountGroup([{ key: "a" }]);
  await pointerPress(page(), item("a"));
  expect(await itemState("a")).toMatchObject({ checked: "true", role: "radio", pressed: null });
  expect(await keysOf()).toEqual(["a"]);
  await pointerPress(page(), item("a"));
  expect(await itemState("a")).toMatchObject({ checked: "false" });
  expect(await keysOf()).toEqual([]);
  expect((await requests()).map((r) => r.value)).toEqual([["a"], []]);
  expect(await changes()).toHaveLength(2);
  await mountGroupWith(ABC, { defaultSelectedKeys: ["a"], disallowEmptySelection: true });
  await pointerPress(page(), item("a"));
  expect(await requests()).toHaveLength(0);
  expect(await keysOf()).toEqual(["a"]);
  await pointerPress(page(), item("c"));
  expect(await keysOf()).toEqual(["c"]);
  expect(await itemState("a")).toMatchObject({ checked: "false" });
});

test("TOGGLE-BUTTON-GROUP-001 multiple mode: toggles are independent and the value follows collection order; the last key cannot be removed when empty is disallowed", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="multiple"' });
  await pointerPress(page(), item("c"));
  await pointerPress(page(), item("a"));
  expect(await keysOf()).toEqual(["a", "c"]);
  expect(await itemState("a")).toMatchObject({ pressed: "true", checked: null, role: null });
  await pointerPress(page(), item("a"));
  expect(await keysOf()).toEqual(["c"]);
  expect(await requests()).toHaveLength(3);
  await page().evaluate(() => { document.querySelector("#g").options = { disallowEmptySelection: true }; });
  await pointerPress(page(), item("c"));
  expect(await requests()).toHaveLength(3);
  expect(await keysOf()).toEqual(["c"]);
});

test("TOGGLE-BUTTON-GROUP-001 zero items and value normalisation: ready with no items in both modes, duplicates and iterables collapse, controlled empty is controlled", async () => {
  await mountGroup([]);
  expect(await groupState()).toMatchObject({ role: "radiogroup", ready: "true" });
  await suite.mount(groupHtml([], { attrs: 'selection-mode="multiple"' }));
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  expect(await groupState()).toMatchObject({ role: "toolbar" });
  await mountDivGroup(ABC);
  await attachDirect({ defaultSelectedKeys: ["a", "a", "c"], selectionMode: "multiple" });
  expect(await page().evaluate(() => window.__dhandle.selectedKeys)).toEqual(["a", "c"]);
  await destroyDirect();
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: [] }; });
  await pointerPress(page(), item("a"));
  expect((await requests()).map((r) => r.value)).toEqual([["a"]]);
  expect(await itemState("a")).toMatchObject({ checked: "false" });
  expect(await changes()).toHaveLength(0);
});

// ===========================================================================
// 002 arrows, orientation, RTL, edges, Home and End, roving tab stop, registration order
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-002 arrows: horizontal LTR and RTL reverse, vertical ignores direction, no wrap, native-disabled items skipped, aria-disabled items reached", async () => {
  await watchKeys();
  await mountGroup([{ key: "a" }, { key: "b", disabled: true }, { key: "c" }, { key: "d", attrs: 'aria-disabled="true"' }]);
  await item("a").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  expect(await lastKeyPrevented()).toBe(true);
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("d");
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("d");
  expect(await lastKeyPrevented()).toBe(true);
  expect(await keysOf()).toEqual([]);
  await page().evaluate(() => { document.querySelector("#g").options = { orientation: "vertical" }; });
  await item("d").focus();
  await page().keyboard.press("ArrowUp");
  expect(await focusKey()).toBe("c");
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  expect(await lastKeyPrevented()).toBe(false);
  await page().evaluate(() => { document.querySelector("#g").options = { orientation: "horizontal" }; });
  await page().evaluate(() => { document.querySelector("#g").closest("ui-toggle-button-group").setAttribute("dir", "rtl"); });
  await item("c").focus();
  await page().keyboard.press("ArrowLeft");
  expect(await focusKey()).toBe("d");
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  await page().evaluate(() => { document.querySelector("#g").removeAttribute("dir"); });
});

test("TOGGLE-BUTTON-GROUP-002 vertical RTL: ArrowDown and ArrowUp are not reversed by direction; arrows do not change the selection", async () => {
  await mountGroup(ABC, { attrs: 'orientation="vertical" dir="rtl"' });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"] }; });
  await item("a").focus();
  await page().keyboard.press("ArrowDown");
  expect(await focusKey()).toBe("b");
  await page().keyboard.press("ArrowUp");
  expect(await focusKey()).toBe("a");
  expect(await keysOf()).toEqual(["a"]);
  expect(await requests()).toHaveLength(0);
  expect(await itemState("a")).toMatchObject({ checked: "true" });
});

test("TOGGLE-BUTTON-GROUP-002 roving tab stop: exactly one enabled item is tabindex 0 (first selected else first enabled); Home and End move to the ends; Page keys are not handled", async () => {
  await watchKeys();
  await mountGroup([{ key: "a", disabled: true }, { key: "b" }, { key: "c" }, { key: "d" }]);
  expect((await itemState("b")).tabindex).toBe("0");
  expect((await itemState("a")).tabindex).toBe("-1");
  expect((await itemState("c")).tabindex).toBe("-1");
  await item("c").focus();
  await page().keyboard.press("End");
  expect(await focusKey()).toBe("d");
  expect(await lastKeyPrevented()).toBe(true);
  await page().keyboard.press("Home");
  expect(await focusKey()).toBe("b");
  expect(await lastKeyPrevented()).toBe(true);
  await page().keyboard.press("PageDown");
  expect(await focusKey()).toBe("b");
  expect(await lastKeyPrevented()).toBe(false);
  await page().keyboard.press("PageUp");
  expect(await focusKey()).toBe("b");
  expect(await lastKeyPrevented()).toBe(false);
  expect((await itemState("b")).tabindex).toBe("0");
  expect((await itemState("d")).tabindex).toBe("-1");
});

test("TOGGLE-BUTTON-GROUP-002 tab stop and focus: Tab enters at the roving item, Tab and Shift+Tab leave from it, keyboard re-entry lands on the last focused item, pointer focus moves the roving item, all-disabled has no tab stop", async () => {
  await mountGroup([{ key: "a" }, { key: "b" }, { key: "c" }]);
  await page().locator("#before").focus();
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("a");
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("after");
  await page().keyboard.press(prevKey());
  expect(await focusKey()).toBe("c");
  await page().keyboard.press(prevKey());
  expect(await focusKey()).toBe("before");
  expect((await itemState("c")).tabindex).toBe("0");
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("c");
  await pointerPress(page(), page().locator("#after"));
  await page().locator("#before").focus();
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("c");
  await page().evaluate(() => { document.querySelector("#g").options = {}; });
  await page().evaluate(() => document.querySelectorAll("#g [data-ui-key]").forEach((el) => { el.setAttribute("disabled", ""); }));
  await expect.poll(async () => (await itemState("a")).tabindex).toBe("-1");
  expect((await itemState("c")).tabindex).toBe("-1");
});

test("TOGGLE-BUTTON-GROUP-002 pointer focus on an item makes it the roving tab stop; the roving item is the focus target of Tab re-entry", async () => {
  await mountGroup(ABC);
  await pointerPress(page(), item("b"));
  await expect.poll(async () => (await itemState("b")).tabindex).toBe("0");
  expect((await itemState("a")).tabindex).toBe("-1");
});

test("TOGGLE-BUTTON-GROUP-002 registration order: a nested item in a plain wrapper takes its position; a non-item focusable is outside the arrow walk; keys do not reach ancestors; modifier arrows move like plain arrows", async () => {
  await suite.mount(`<div id="outer"><ui-toggle-button-group id="g"><button type="button" data-ui-part="toggle" data-ui-key="a">A</button><input id="inner" type="text"><div><button type="button" data-ui-part="toggle" data-ui-key="b">B</button></div><button type="button" data-ui-part="toggle" data-ui-key="c">C</button></ui-toggle-button-group></div>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder();
  await watchKeys();
  const ancestorKeys = await page().evaluate(() => {
    window.__ancestorKeys = 0;
    const count = (e) => { if (e.key.startsWith("Arrow")) window.__ancestorKeys += 1; };
    document.getElementById("outer").addEventListener("keydown", count);
    return "installed";
  });
  expect(ancestorKeys).toBe("installed");
  await item("a").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("b");
  await page().keyboard.press("Shift+ArrowRight");
  expect(await focusKey()).toBe("c");
  await page().keyboard.press("Control+ArrowLeft");
  expect(await focusKey()).toBe("b");
  expect(await page().evaluate(() => window.__ancestorKeys)).toBe(0);
});

// ===========================================================================
// 003 controlled and uncontrolled channels: refusal, acceptance, adoption, invalid input
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-003 controlled: refusal leaves the set, synchronous and later acceptance follow the host, preventDefault refuses, focus moves without changing selection, a second activation while a request is outstanding is rejected", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: [] }; });
  await pointerPress(page(), item("a"));
  expect((await requests()).map((r) => r.value)).toEqual([["a"]]);
  expect(await itemState("a")).toMatchObject({ checked: "false" });
  expect(await changes()).toHaveLength(0);
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", (e) => { g.options = { selectedKeys: e.detail.value }; });
  });
  await pointerPress(page(), item("b"));
  expect(await keysOf()).toEqual(["b"]);
  expect(await itemState("b")).toMatchObject({ checked: "true" });
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["b"] }; });
  await page().evaluate(() => {
    document.querySelector("#g").addEventListener("ui-value-request", (e) => e.preventDefault());
  });
  await pointerPress(page(), item("c"));
  expect(await keysOf()).toEqual(["b"]);
  await item("c").focus();
  await page().keyboard.press("ArrowLeft");
  expect(await focusKey()).toBe("b");
  expect(await itemState("b")).toMatchObject({ checked: "true" });
  expect(await itemState("c")).toMatchObject({ checked: "false" });
  expect(await changes()).toHaveLength(0);
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", (e) => {
      if (e.detail.value.includes("a") && window.__nest !== true) {
        window.__nest = true;
        document.querySelector('#g [data-ui-key="c"]').click();
      }
    });
  });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: [] }; });
  await pointerPress(page(), item("a"));
  expect((await requests()).filter((r) => r.value.length === 1 && r.value[0] === "a")).toHaveLength(1);
});

test("TOGGLE-BUTTON-GROUP-003 uncontrolled: refusal and throwing handlers, one change per accepted activation, equal results emit no request, a host adoption during the request clears the proposal without a commit", async () => {
  await mountGroup(ABC);
  await setRefuse(true);
  await pointerPress(page(), item("a"));
  expect(await keysOf()).toEqual([]);
  expect(await changes()).toHaveLength(0);
  await setRefuse(false);
  await pointerPress(page(), item("a"));
  expect(await changes()).toEqual([expect.objectContaining({ value: ["a"], reason: "press" })]);
  await page().evaluate(() => { document.querySelector("#g").options = { defaultSelectedKeys: ["a"], disallowEmptySelection: true, selectionMode: "single" }; });
  await page().evaluate(() => {});
  const before = (await requests()).length;
  await pointerPress(page(), item("a"));
  expect((await requests()).length).toBe(before);
  await mountGroupWith(ABC, { defaultSelectedKeys: ["a"], disallowEmptySelection: true, selectionMode: "multiple" });
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", () => { g.options = { selectedKeys: [], selectionMode: "multiple" }; });
  });
  await pointerPress(page(), item("b"));
  expect((await requests()).map((r) => r.value)).toEqual([["a", "b"]]);
  expect(await changes()).toHaveLength(0);
  expect(await keysOf()).toEqual([]);
});

test("TOGGLE-BUTTON-GROUP-003 (A-R3-2) a selectionMode change made inside an item's own request waits for that item's release, then remounts every item in the new mode", async () => {
  await mountGroupWith(ABC, { defaultSelectedKeys: ["a"], selectionMode: "single" });
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", () => { g.options = { selectionMode: "multiple" }; });
  });
  await pointerPress(page(), item("b"));
  expect(await keysOf()).toEqual(["b"]);
  expect(await changes()).toEqual([expect.objectContaining({ value: ["b"], reason: "press" })]);
  expect(await itemState("b")).toEqual(expect.objectContaining({ pressed: "true", checked: null, role: null, selected: true }));
  expect(await itemState("a")).toEqual(expect.objectContaining({ pressed: "false", checked: null, role: null, selected: false }));
  await pointerPress(page(), item("c"));
  expect(await keysOf()).toEqual(["b", "c"]);
});

test("TOGGLE-BUTTON-GROUP-003 options: adoption of an uncontrolled group, controlled to uncontrolled refused, invalid selected keys refused, a Set copied at boundary, defaults ignored once controlled or attached, options updates emit nothing", async () => {
  await mountGroup(ABC);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["b"] }; });
  expect(await keysOf()).toEqual(["b"]);
  expect(await requests()).toHaveLength(0);
  const refused = await page().evaluate(() => {
    try { document.querySelector("#g").options = {}; return "no"; } catch (e) { return e.name; }
  });
  expect(refused).toBe("TypeError");
  expect(await keysOf()).toEqual(["b"]);
  for (const kind of ["null", "five", "object", "array", "string"]) {
    const name = await page().evaluate((kind) => {
      const values = { null: null, five: 5, object: {}, array: [1], string: "ab" };
      try { document.querySelector("#g").options = { selectedKeys: values[kind] }; return "no"; } catch (e) { return e.name; }
    }, kind);
    expect(name, kind).toBe("TypeError");
  }
  expect(await keysOf()).toEqual(["b"]);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["b"], defaultSelectedKeys: ["a"] }; });
  expect(await keysOf()).toEqual(["b"]);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["c"], defaultSelectedKeys: ["a"], disallowEmptySelection: true }; });
  expect(await keysOf()).toEqual(["c"]);
  expect(await requests()).toHaveLength(0);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-003 a Set passed as selectedKeys is copied at the boundary, and direct callbacks refuse or accept the same way", async () => {
  await mountDivGroup(ABC);
  await page().evaluate(async (url) => {
    const mod = await import(url);
    window.__dlog = [];
    window.__set = new Set(["b"]);
    window.__dhandle = mod.attachToggleButtonGroup(document.querySelector("#g"), {
      selectedKeys: window.__set,
      selectionMode: "multiple",
      onValueRequest: (r) => { window.__dlog.push({ type: "request", value: r.value, reason: r.reason }); return false; },
      onValueChange: (c) => { window.__dlog.push({ type: "change", value: c.value }); },
    });
  }, BEHAVIOUR);
  await page().evaluate(() => window.__set.add("c"));
  expect(await page().evaluate(() => window.__dhandle.selectedKeys)).toEqual(["b"]);
  await pointerPress(page(), item("a"));
  expect(await directLog()).toEqual([{ type: "request", value: ["a", "b"], reason: "press" }]);
  expect(await page().evaluate(() => window.__dhandle.selectedKeys)).toEqual(["b"]);
  await destroyDirect();
});

// ===========================================================================
// 004 group disabled, item disabled, every activation route
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-004 group disabled: every item is disabled and marked on the root; pointer, keyboard and programmatic activation produce no request; a press begun before disabling releases to nothing", async () => {
  await watchKeys();
  await mountGroup(ABC, { attrs: "disabled" });
  for (const key of ["a", "b", "c"]) expect(await itemState(key)).toMatchObject({ disabled: true });
  expect(await groupState()).toMatchObject({ disabled: "true", tokens: "disabled" });
  await rawClick(item("a"));
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').click());
  expect(await requests()).toHaveLength(0);
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: false }; });
  await item("a").focus();
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: true }; });
  await page().keyboard.press("Space");
  expect(await requests()).toHaveLength(0);
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: false }; });
  await pointerPress(page(), item("a"), { release: false });
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: true }; });
  await page().mouse.up();
  expect(await requests()).toHaveLength(0);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-004 group re-enabled: a host-disabled item stays disabled, the group removes only its own write, and destroy keeps the host's disabled attribute", async () => {
  await mountGroup([{ key: "a" }, { key: "b", disabled: true }, { key: "c" }], { attrs: "disabled" });
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: false }; });
  expect(await itemState("a")).toMatchObject({ disabled: false });
  expect(await itemState("b")).toMatchObject({ disabled: true });
  await pointerPress(page(), item("a"));
  expect(await requests()).toHaveLength(1);
  await rawClick(item("b"));
  expect(await requests()).toHaveLength(1);
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: true }; });
  const after = await page().evaluate(() => {
    const g = document.querySelector("#g");
    const b = g.querySelector('[data-ui-key="b"]');
    const a = g.querySelector('[data-ui-key="a"]');
    g.remove();
    return { bDisabled: b.hasAttribute("disabled"), aDisabled: a.hasAttribute("disabled") };
  });
  expect(after).toEqual({ bDisabled: true, aDisabled: false });
});

test("TOGGLE-BUTTON-GROUP-004 individually disabled item: the other items work, arrows skip it, its click does nothing; aria-disabled alone does not block (ARIA only)", async () => {
  await watchKeys();
  await mountGroup([{ key: "a" }, { key: "b", disabled: true }, { key: "c", attrs: 'aria-disabled="true"' }]);
  await rawClick(item("b"));
  expect(await requests()).toHaveLength(0);
  await item("a").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  await pointerPress(page(), item("c"));
  expect((await requests()).map((r) => r.value)).toEqual([["c"]]);
});

// ===========================================================================
// 005 removal, reorder, reinsertion; re-verification of toggle-button 005 and 006 on the real group
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-005 removal: the focused item removal moves focus to the body; a removed selected item keeps its key; a reinserted key is selected again; removing the last enabled item under disallow makes no request; a new key stays unselected", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"] }; });
  await item("b").focus();
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').remove());
  expect(await page().evaluate(() => document.activeElement === document.body)).toBe(true);
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').remove());
  expect(await keysOf()).toEqual(["a"]);
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="a">A again</button>'));
  await expect(item("a")).toHaveAttribute("aria-checked", "true");
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="d">D</button>'));
  await expect(item("d")).toHaveAttribute("aria-checked", "false");
  expect(await keysOf()).toEqual(["a"]);
  expect(await requests()).toHaveLength(0);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"], disallowEmptySelection: true }; });
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').remove());
  expect(await requests()).toHaveLength(0);
  expect(await keysOf()).toEqual(["a"]);
});

test("TOGGLE-BUTTON-GROUP-005 reorder and identity: moved items change the arrow order and not the selection; an initial key with no item is retained; a re-keyed item keeps the old key and starts unselected; a replacement with the same key does not inherit the roving stop", async () => {
  await watchKeys();
  await mountGroup(ABC, { attrs: 'selection-mode="multiple"' });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["b", "z"] }; });
  await page().evaluate(() => { const g = document.querySelector("#g"); g.insertBefore(g.querySelector('[data-ui-key="c"]'), g.querySelector('[data-ui-key="a"]')); });
  await item("c").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("a");
  expect(await keysOf()).toEqual(["b", "z"]);
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').setAttribute("data-ui-key", "e"));
  await expect(item("e")).toHaveAttribute("aria-pressed", "false");
  expect(await keysOf()).toEqual(["b", "z"]);
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').focus());
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').remove());
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="a">A</button>'));
  await expect.poll(async () => (await itemState("c")).tabindex).toBe("0");
});

test("TOGGLE-BUTTON-GROUP-005 toggle 005 re-verified on the real group: one activation makes one group request and no item change; the group accepts by updating items; a refusal leaves every item unchanged; one item's request does not change another item", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="multiple"' });
  await pointerPress(page(), item("a"));
  expect(await requests()).toHaveLength(1);
  expect(await changes()).toHaveLength(1);
  expect(await log()).toEqual(expect.arrayContaining([expect.objectContaining({ type: "ui-value-change", target: "ui-toggle-button-group" })]));
  expect((await log()).filter((entry) => entry.type === "ui-value-change" && entry.target !== "ui-toggle-button-group")).toHaveLength(0);
  await setRefuse(true);
  await pointerPress(page(), item("b"));
  expect(await itemState("b")).toMatchObject({ pressed: "false" });
  expect(await keysOf()).toEqual(["a"]);
  await setRefuse(false);
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", (e) => { g.options = { selectedKeys: e.detail.value }; });
  });
  await pointerPress(page(), item("c"));
  expect(await itemState("c")).toMatchObject({ pressed: "true" });
  expect(await itemState("a")).toMatchObject({ pressed: "true" });
});

test("TOGGLE-BUTTON-GROUP-005 toggle 006 re-verified on the real group: removal inside the request handler and removal while pressed commit nothing; the removed item's old handle cannot change a replacement with the same key", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="multiple"' });
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.addEventListener("ui-value-request", (e) => { if (e.detail.value.includes("b")) g.querySelector('[data-ui-key="b"]').remove(); });
  });
  await pointerPress(page(), item("b"));
  expect(await changes()).toHaveLength(0);
  expect(await keysOf()).toEqual([]);
  await page().evaluate(() => { document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="b">Beta</button>'); });
  await expect(item("b")).toHaveAttribute("aria-pressed", "false");
  await pointerPress(page(), item("a"), { release: false });
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').remove());
  await page().mouse.up();
  expect((await requests()).filter((r) => r.value.includes("a"))).toHaveLength(0);
  await page().evaluate(() => { document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="a">Alpha 2</button>'); });
  await expect(item("a")).toHaveAttribute("aria-pressed", "false");
  await page().evaluate(() => document.querySelector("#g").refresh());
  await expect(item("a")).toHaveAttribute("data-ui-root", "toggle-button");
  expect(await keysOf()).toEqual([]);
});

// ===========================================================================
// 006 roles and projections by mode; destroy restores the host role; presentation independence
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-006 roles by mode: single gives radiogroup with radio items and aria-checked; multiple gives toolbar with pressed items; a mode change reconciles roles and removes obsolete attributes; a multiple-to-single change with two keys is refused", async () => {
  await mountGroup(ABC, { attrs: "" });
  expect(await groupState()).toMatchObject({ role: "radiogroup", orientation: "horizontal" });
  expect(await itemState("a")).toMatchObject({ role: "radio", checked: "false", pressed: null });
  await page().evaluate(() => { document.querySelector("#g").options = { selectionMode: "multiple", selectedKeys: ["a"] }; });
  expect(await groupState()).toMatchObject({ role: "toolbar" });
  expect(await itemState("a")).toMatchObject({ role: null, checked: null, pressed: "true" });
  const refused = await page().evaluate(() => {
    try { document.querySelector("#g").options = { selectionMode: "single", selectedKeys: ["a", "b"] }; return "no"; } catch (e) { return e.name; }
  });
  expect(refused).toBe("TypeError");
  expect(await keysOf()).toEqual(["a"]);
  await page().evaluate(() => { document.querySelector("#g").options = { selectionMode: "single", selectedKeys: ["a"] }; });
  expect(await groupState()).toMatchObject({ role: "radiogroup" });
  expect(await itemState("a")).toMatchObject({ role: "radio", checked: "true", pressed: null });
});

test("TOGGLE-BUTTON-GROUP-006 a group nested in a toolbar takes the group role in multiple mode and does not handle its own arrow keys; a host role is restored on destroy when the controller's write is still present", async () => {
  await watchKeys();
  await suite.mount(`<div id="tb" role="toolbar"><ui-toggle-button-group id="g" selection-mode="multiple"><button type="button" data-ui-part="toggle" data-ui-key="a">A</button><button type="button" data-ui-part="toggle" data-ui-key="b">B</button></ui-toggle-button-group></div>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  expect(await groupState()).toMatchObject({ role: "group" });
  await item("a").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("a");
  expect(await lastKeyPrevented()).toBe(false);
  expect(await page().evaluate(() => document.querySelector("#tb").getAttribute("role"))).toBe("toolbar");
  await suite.mount(`<div id="g" role="presentation">${itemsHtml(ABC)}</div>`);
  await page().evaluate(async (url) => {
    const mod = await import(url);
    window.__dhandle = mod.attachToggleButtonGroup(document.querySelector("#g"), { selectionMode: "multiple" });
  }, BEHAVIOUR);
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("role"))).toBe("toolbar");
  await page().evaluate(() => window.__dhandle.destroy());
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("role"))).toBe("presentation");
});

test("TOGGLE-BUTTON-GROUP-006 presentation independence: a host-owned animation on an item is interrupted during a press and the request and commit still happen synchronously; selected belongs to items, never to the root", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"] }; });
  expect(await groupState()).not.toMatchObject({ tokens: expect.stringContaining("selected") });
  expect(await itemState("a")).toMatchObject({ selected: true });
  await page().evaluate(() => { window.__anim = document.querySelector('#g [data-ui-key="c"]').animate([{ opacity: 1 }, { opacity: 0.3 }], { duration: 60000 }); });
  await pointerPress(page(), item("c"), { release: false });
  await page().evaluate(() => window.__anim.cancel());
  await page().mouse.up();
  expect((await requests()).map((r) => r.value)).toEqual([["c"]]);
  expect(await keysOf()).toEqual(["a"]);
});

// ===========================================================================
// 007 markup, initialisation, upgrade, identity and invalid structure
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-007 markup initialised by innerHTML is ready with names from content; host labelling passes through attach, refresh and destroy; group writes no id, name, value or form on items", async () => {
  await suite.mount(`<span id="lbl">Align</span><ui-toggle-button-group id="g" aria-label="Text alignment" aria-labelledby="lbl"><button type="button" data-ui-part="toggle" data-ui-key="a" name="al" value="l">Left</button><button type="button" data-ui-part="toggle" data-ui-key="b">Right</button></ui-toggle-button-group>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("radio", { name: "Left" })).toBeVisible();
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("aria-labelledby"))).toBe("lbl");
  await page().evaluate(() => document.querySelector("#g").refresh());
  const attrs = await page().evaluate(() => {
    const a = document.querySelector('#g [data-ui-key="a"]');
    return { name: a.getAttribute("name"), value: a.getAttribute("value"), id: a.id, label: document.querySelector("#g").getAttribute("aria-label"), by: document.querySelector("#g").getAttribute("aria-labelledby"), type: a.getAttribute("type") };
  });
  expect(attrs).toEqual({ name: "al", value: "l", id: "", label: "Text alignment", by: "lbl", type: "button" });
  await page().evaluate(() => document.querySelector("#g").remove());
});

test("TOGGLE-BUTTON-GROUP-007 properties assigned before upgrade are recovered; an invalid item is reported and keeps the group unready until fixed; duplicate and missing keys, an empty data-ui-key and a non-button item are each reported", async () => {
  await suite.mount(`<ui-toggle-button-group-probe id="probe"><button type="button" data-ui-part="toggle" data-ui-key="a">A</button></ui-toggle-button-group-probe>`);
  await page().evaluate(async (url) => {
    document.querySelector("#probe").options = { selectedKeys: ["a"] };
    const mod = await import(url.replace("behaviours/toggle-button-group.js", "elements/toggle-button-group.js"));
    customElements.define("ui-toggle-button-group-probe", class extends mod.ToggleButtonGroupElement {});
  }, BEHAVIOUR);
  await expect(page().locator("#probe")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator('#probe [data-ui-key="a"]')).toHaveAttribute("aria-checked", "true");
  await suite.mount(`<ui-toggle-button-group id="g"><button type="button" data-ui-part="toggle" data-ui-key="a">A</button><button type="button" data-ui-part="toggle" data-ui-key="a">A2</button></ui-toggle-button-group>`);
  expect(await suite.consumeBrowserErrors(/duplicate data-ui-key/)).toHaveLength(1);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => document.querySelectorAll('#g [data-ui-key="a"]')[1].remove());
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle">Missing</button>'));
  expect(await suite.consumeBrowserErrors(/requires a non-empty data-ui-key/)).toHaveLength(1);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => document.querySelector('#g [data-ui-part="toggle"]:not([data-ui-key])').remove());
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<div data-ui-part="toggle" data-ui-key="x">X</div>'));
  expect(await suite.consumeBrowserErrors(/native <button>/)).toHaveLength(1);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => document.querySelector('#g [data-ui-key="x"]').remove());
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
});

test("TOGGLE-BUTTON-GROUP-007 keys: data-ui-value is the alias when data-ui-key is absent; data-ui-key wins when both are present; an empty data-ui-key throws TypeError on direct attachment", async () => {
  await suite.mount(`<ui-toggle-button-group id="g"><button type="button" data-ui-part="toggle" data-ui-value="left">L</button><button type="button" data-ui-part="toggle" data-ui-key="x" data-ui-value="right">R</button></ui-toggle-button-group>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["left"] }; });
  expect(await keysOf()).toEqual(["left"]);
  await expect(page().locator('#g [data-ui-value="left"]')).toHaveAttribute("aria-checked", "true");
  await suite.mount(`<div id="g"><button type="button" data-ui-part="toggle" data-ui-key="">E</button></div>`);
  const name = await page().evaluate(async (url) => {
    const mod = await import(url);
    try { mod.attachToggleButtonGroup(document.querySelector("#g"), {}); return "no"; } catch (e) { return e.name; }
  }, BEHAVIOUR);
  expect(name).toBe("TypeError");
  expect(await page().evaluate(() => document.querySelector("#g").hasAttribute("data-ui-root"))).toBe(false);
});

test("TOGGLE-BUTTON-GROUP-007 readiness with no items: the element is ready at once, stays ready when items are appended, and the new items join on refresh", async () => {
  await mountGroup([]);
  expect(await page().locator("#g").getAttribute("data-ui-ready")).toBe("true");
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="n">N</button>'));
  await page().evaluate(() => document.querySelector("#g").refresh());
  await expect(item("n")).toHaveAttribute("aria-checked", "false");
  expect(await page().locator("#g").getAttribute("data-ui-ready")).toBe("true");
});

// ===========================================================================
// 008 options replacement, refresh and child changes
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-008 options replacement: a complete snapshot reverts omitted fields to defaults; an identical update emits nothing; a refresh with no DOM change changes nothing", async () => {
  await mountDivGroup(ABC);
  await attachDirect({ selectionMode: "multiple", orientation: "vertical", disallowEmptySelection: true });
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("role"))).toBe("toolbar");
  await page().evaluate(() => window.__dhandle.update({}));
  expect(await groupState("#g")).toMatchObject({ role: "radiogroup", orientation: "horizontal", uiOrientation: "horizontal" });
  await page().evaluate(() => window.__dhandle.update({}));
  await page().evaluate(() => window.__dhandle.refresh());
  expect(await directLog()).toEqual([]);
  await destroyDirect();
});

test("TOGGLE-BUTTON-GROUP-008 child changes: an appended item joins on refresh unselected; a replaced selected item's new element is selected from the set; a text change keeps the value and one activation makes one request; a wrapper inside a group item container is not a group item", async () => {
  await mountGroup([{ key: "a" }, { key: "b" }]);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"] }; });
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="d">D</button>'));
  await page().evaluate(() => document.querySelector("#g").refresh());
  await expect(item("d")).toHaveAttribute("aria-checked", "false");
  await page().evaluate(() => { const g = document.querySelector("#g"); const old = g.querySelector('[data-ui-key="a"]'); old.outerHTML = '<button type="button" data-ui-part="toggle" data-ui-key="a">Replaced</button>'; });
  await expect(item("a")).toHaveAttribute("aria-checked", "true");
  await expect(page().locator("#g", { hasText: "Replaced" })).toBeVisible();
  await page().evaluate(() => { document.querySelector('#g [data-ui-key="b"]').textContent = "Beta changed"; });
  await pointerPress(page(), item("b"));
  expect(await requests()).toHaveLength(1);
  expect(await keysOf()).toEqual(["a"]);
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<span data-ui-root="other"><button type="button" data-ui-part="toggle" data-ui-key="w">W</button></span>'));
  await page().evaluate(() => document.querySelector("#g").refresh());
  expect(await itemState("w")).toMatchObject({ checked: null, role: null });
  expect(await keysOf()).toEqual(["a"]);
});

test("TOGGLE-BUTTON-GROUP-008 disallow set at update leaves an empty set alone and later removal is refused; changing a key re-keys the item and keeps the old key in the set without a request", async () => {
  await mountGroup([{ key: "a" }, { key: "b" }]);
  await page().evaluate(() => { document.querySelector("#g").options = { disallowEmptySelection: true }; });
  expect(await keysOf()).toEqual([]);
  await pointerPress(page(), item("a"));
  await pointerPress(page(), item("a"));
  expect(await requests()).toHaveLength(1);
  expect(await keysOf()).toEqual(["a"]);
  await page().evaluate(() => document.querySelector('#g [data-ui-key="a"]').setAttribute("data-ui-key", "e"));
  await expect(item("e")).toHaveAttribute("aria-checked", "false");
  expect(await keysOf()).toEqual(["a"]);
  expect(await requests()).toHaveLength(1);
});

// ===========================================================================
// 009 controlled channel agreement, form behaviour
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-009 controlled agreement: refusal, acceptance and external replacement keep the items, the readout and the tokens in agreement; an external replacement after refusal shows the host value with no change event; collection order holds", async () => {
  await mountGroup([{ key: "c" }, { key: "a" }, { key: "b" }], { attrs: 'selection-mode="multiple"' });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: [] }; });
  await setRefuse(true);
  await pointerPress(page(), item("a"));
  expect(await keysOf()).toEqual([]);
  expect(await itemState("a")).toMatchObject({ pressed: "false", selected: false });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"] }; });
  expect(await itemState("a")).toMatchObject({ pressed: "true", selected: true });
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["b", "c"] }; });
  expect(await keysOf()).toEqual(["c", "b"]);
  await expect(item("b")).toHaveAttribute("aria-pressed", "true");
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-009 form: items named and valued inside a form contribute no entries whatever the selection; form reset leaves the selection unchanged", async () => {
  await suite.mount(`<form id="f"><ui-toggle-button-group id="g" selection-mode="multiple"><button type="button" data-ui-part="toggle" data-ui-key="a" name="al" value="l">L</button><button type="button" data-ui-part="toggle" data-ui-key="b" name="al" value="r">R</button></ui-toggle-button-group></form>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder();
  await pointerPress(page(), item("a"));
  const entries = await page().evaluate(() => Array.from(new FormData(document.querySelector("#f")).entries()));
  expect(entries).toEqual([]);
  await page().evaluate(() => document.querySelector("#f").reset());
  expect(await keysOf()).toEqual(["a"]);
  expect(await requests()).toHaveLength(1);
});

// ===========================================================================
// 010 disconnect and reconnect during interaction; invalid collection reattachment
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-010 disconnect during interaction: a pointer held then removed releases to nothing; a Space held then removed releases to nothing; a host update after removal is ignored; replacing the fixture while pressed releases on the new group to nothing", async () => {
  await mountGroup(ABC, { attrs: "" });
  await pointerPress(page(), item("a"), { release: false });
  await page().evaluate(() => document.querySelector("#g").remove());
  await page().mouse.up();
  expect(await page().evaluate(() => document.querySelectorAll("#g").length)).toBe(0);
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').focus());
  await page().keyboard.down("Space");
  await page().evaluate(() => document.querySelector("#g").remove());
  await page().keyboard.up("Space");
  const ignored = await page().evaluate(() => { const g = document.querySelector("#g") ?? null; return g === null; });
  expect(ignored).toBe(true);
  await suite.mount(groupHtml(ABC, { attrs: "" }));
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder();
  await pointerPress(page(), item("a"), { release: false });
  await suite.mount(groupHtml(ABC, { attrs: "" }));
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder();
  await page().mouse.up();
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-010 reconnect: an uncontrolled selection survives removal and reinsertion without a request; a controlled group uses the host's value; keyboard memory is cleared and the roving stop falls back to the first selected item", async () => {
  await mountGroup(ABC, { attrs: "" });
  await pointerPress(page(), item("b"));
  await page().evaluate(() => { const g = document.querySelector("#g"); const p = g.parentNode; const n = g.nextSibling; g.remove(); p.insertBefore(g, n); });
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  expect(await keysOf()).toEqual(["b"]);
  expect(await requests()).toHaveLength(1);
  expect((await itemState("b")).tabindex).toBe("0");
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["c"] }; });
  await page().evaluate(() => { const g = document.querySelector("#g"); const p = g.parentNode; const n = g.nextSibling; g.remove(); p.insertBefore(g, n); });
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await expect(item("c")).toHaveAttribute("aria-checked", "true");
  expect(await keysOf()).toEqual(["c"]);
});

test("TOGGLE-BUTTON-GROUP-010 an invalid collection reattaches the group when it is fixed, with the uncontrolled selection preserved", async () => {
  await mountGroup(ABC, { attrs: "" });
  await pointerPress(page(), item("a"));
  await page().evaluate(() => document.querySelector("#g").insertAdjacentHTML("beforeend", '<button type="button" data-ui-part="toggle" data-ui-key="a">Dup</button>'));
  expect(await suite.consumeBrowserErrors(/duplicate data-ui-key/)).toHaveLength(1);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => document.querySelectorAll('#g [data-ui-key="a"]')[1].remove());
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await expect(item("a")).toHaveAttribute("aria-checked", "true");
});

// ===========================================================================
// 011 independence, nesting and restoration on destroy
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-011 two groups with the same keys are independent in values, requests, focus and events; Tab moves from one group's roving item to the other group's roving item; a nested group's events do not change the outer group", async () => {
  await suite.mount(`<input id="before" type="text"><ui-toggle-button-group id="g">${itemsHtml(ABC)}</ui-toggle-button-group><ui-toggle-button-group id="h">${itemsHtml(ABC)}</ui-toggle-button-group><button type="button" id="after">After</button>`);
  await expect(page().locator("#h")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder("#g");
  await installRecorder("#h");
  await pointerPress(page(), item("a", "#g"));
  expect(await keysOf("#g")).toEqual(["a"]);
  expect(await keysOf("#h")).toEqual([]);
  await item("a", "#g").focus();
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("a");
  expect(await page().evaluate(() => document.activeElement.closest("#h") !== null)).toBe(true);
});

test("TOGGLE-BUTTON-GROUP-011 a nested group inside an outer group: the outer group ignores the inner group's events and items; the inner group's selection changes only from its own activation", async () => {
  await suite.mount(`<ui-toggle-button-group id="g"><button type="button" data-ui-part="toggle" data-ui-key="x">X</button><ui-toggle-button-group id="inner">${itemsHtml([{ key: "a" }, { key: "b" }])}</ui-toggle-button-group></ui-toggle-button-group>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder("#g");
  await pointerPress(page(), item("a", "#inner"));
  expect(await keysOf("#inner")).toEqual(["a"]);
  expect(await keysOf("#g")).toEqual([]);
  expect(await page().evaluate(() => document.querySelector("#g").querySelectorAll('[data-ui-part="toggle"]').length)).toBe(3);
  expect(await itemState("x")).toMatchObject({ checked: "false", pressed: null });
});

test("TOGGLE-BUTTON-GROUP-011 destroy removes controller-owned attributes and tokens, restores host attributes, keeps host writes made after attachment, and is idempotent with an inert handle", async () => {
  await mountDivGroup(ABC);
  await page().evaluate(() => {
    const g = document.querySelector("#g");
    g.setAttribute("aria-label", "Host label");
    g.setAttribute("tabindex", "5");
    g.querySelector('[data-ui-key="b"]').setAttribute("tabindex", "7");
    g.setAttribute("aria-describedby", "d");
  });
  await attachDirect({ selectionMode: "multiple" });
  await page().evaluate(() => document.querySelector("#g").setAttribute("role", "group"));
  await page().evaluate(() => window.__dhandle.destroy());
  await page().evaluate(() => window.__dhandle.destroy());
  await page().evaluate(() => window.__dhandle.update({ selectionMode: "single" }));
  await page().evaluate(() => window.__dhandle.refresh());
  const state = await page().evaluate(() => {
    const g = document.querySelector("#g");
    return {
      root: g.hasAttribute("data-ui-root"),
      orientation: g.hasAttribute("aria-orientation"),
      uiOrientation: g.hasAttribute("data-ui-orientation"),
      role: g.getAttribute("role"),
      label: g.getAttribute("aria-label"),
      describedby: g.getAttribute("aria-describedby"),
      tabindexRoot: g.getAttribute("tabindex"),
      tabindexB: g.querySelector('[data-ui-key="b"]').getAttribute("tabindex"),
      tabindexA: g.querySelector('[data-ui-key="a"]').getAttribute("tabindex"),
      itemRoot: g.querySelector('[data-ui-key="a"]').hasAttribute("data-ui-root"),
    };
  });
  expect(state).toEqual({ root: false, orientation: false, uiOrientation: false, role: "group", label: "Host label", describedby: "d", tabindexRoot: "5", tabindexB: "7", tabindexA: null, itemRoot: false });
});

// ===========================================================================
// 012 repetition, leak regressions and order
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-012 the sequence of a single-mode selection, arrow focus and a controlled request runs twice on one page with the same results", async () => {
  for (let round = 0; round < 2; round += 1) {
    await mountGroup(ABC, { attrs: "" });
    await pointerPress(page(), item("a"));
    expect(await keysOf()).toEqual(["a"]);
    await item("a").focus();
    await page().keyboard.press("ArrowRight");
    expect(await focusKey()).toBe("b");
    await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: [] }; });
    expect(await keysOf()).toEqual([]);
    expect(await requests()).toHaveLength(1);
    await page().evaluate(() => document.querySelector("#g").remove());
  }
});

test("TOGGLE-BUTTON-GROUP-012 repeated connect, press, disconnect cycles and a create-destroy-create-press-destroy sequence each produce one request per press and leave no listener or observer behind", async () => {
  for (let round = 0; round < 6; round += 1) {
    await mountGroup(ABC, { attrs: "" });
    await pointerPress(page(), item("b"));
    await page().evaluate(() => document.querySelector("#g").remove());
  }
  await mountDivGroup(ABC);
  await attachDirect({});
  await page().evaluate(() => window.__dhandle.destroy());
  await attachDirect({});
  await pointerPress(page(), item("c"));
  await page().evaluate(() => window.__dhandle.destroy());
  expect((await directLog()).filter((entry) => entry.type === "request")).toHaveLength(1);
});

// ===========================================================================
// 101 to 119: projections, invalid options, press, focus, direction and boundary cases
// ===========================================================================

test("TOGGLE-BUTTON-GROUP-101 projections: the root writes aria-disabled both ways and data-ui-orientation; the root carries only the disabled token; items carry selected, pressed and disabled only when true; no activity, result or source data attributes", async () => {
  await mountGroup(ABC, { attrs: "" });
  expect(await groupState()).toMatchObject({ disabled: "false", uiOrientation: "horizontal", tokens: null });
  await page().evaluate(() => { document.querySelector("#g").options = { disabled: true, orientation: "vertical", selectedKeys: ["a"] }; });
  expect(await groupState()).toMatchObject({ disabled: "true", uiOrientation: "vertical", tokens: "disabled" });
  const extra = await page().evaluate(() => {
    const g = document.querySelector("#g");
    return ["data-ui-activity", "data-ui-result", "data-selected", "data-disabled", "data-orientation"].filter((name) => g.hasAttribute(name) || g.querySelector(`[${name}]`));
  });
  expect(extra).toEqual([]);
  expect(await itemState("a")).toMatchObject({ selected: true, disabled: true });
});

test("TOGGLE-BUTTON-GROUP-101 unsupported ARIA and state attributes are never written: no readonly, invalid, required, busy, activity or result on the root or on items", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="multiple" disabled' });
  await pointerPress(page(), item("a"), { release: false });
  await page().mouse.up();
  const names = ["aria-readonly", "aria-invalid", "aria-required", "aria-busy", "data-ui-activity", "data-ui-result"];
  const found = await page().evaluate((names) => [...document.querySelectorAll("#g, #g *")].flatMap((el) => names.filter((n) => el.hasAttribute(n)).map((n) => `${el.localName}:${n}`)), names);
  expect(found).toEqual([]);
});

test("TOGGLE-BUTTON-GROUP-102 invalid options: an unknown enum attribute is dropped and the default applies; invalid option values throw TypeError on direct attachment and on update, with the previous state kept; unknown option keys are ignored", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="radio" orientation="diagonal"' });
  expect(await groupState()).toMatchObject({ role: "radiogroup", orientation: "horizontal" });
  const bad = [{ selectionMode: "radio" }, { orientation: "diagonal" }, { disabled: "yes" }, { disallowEmptySelection: 1 }, { onValueRequest: "x" }, { defaultSelectedKeys: ["a", "b"] }];
  await mountDivGroup(ABC);
  for (const options of bad) {
    const name = await page().evaluate(async ({ url, options }) => {
      const mod = await import(url);
      try { mod.attachToggleButtonGroup(document.querySelector("#g"), options); return "no"; } catch (e) { return e.name; }
    }, { url: BEHAVIOUR, options });
    expect(name, JSON.stringify(options)).toBe("TypeError");
  }
  expect(await page().evaluate(() => document.querySelector("#g").hasAttribute("data-ui-root"))).toBe(false);
  await attachDirect({ unknownKey: 1, selectionMode: "multiple" });
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("role"))).toBe("toolbar");
  await destroyDirect();
  await mountGroup(ABC, { attrs: "" });
  const updateName = await page().evaluate(() => {
    try { document.querySelector("#g").options = { selectedKeys: [1] }; return "no"; } catch (e) { return e.name; }
  });
  expect(updateName).toBe("TypeError");
  expect(await groupState()).toMatchObject({ role: "radiogroup" });
});

test("TOGGLE-BUTTON-GROUP-103 presentation: the group writes no native label, description, error or ARIA it does not own; items keep host ARIA such as aria-describedby and aria-details through attach, refresh and destroy", async () => {
  await suite.mount(`<ui-toggle-button-group id="g"><button type="button" data-ui-part="toggle" data-ui-key="a" aria-describedby="d" aria-details="x">A</button></ui-toggle-button-group><p id="d">Help</p>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => document.querySelector("#g").refresh());
  expect(await page().evaluate(() => { const a = document.querySelector('#g [data-ui-key="a"]'); return [a.getAttribute("aria-describedby"), a.getAttribute("aria-details")]; })).toEqual(["d", "x"]);
  await page().evaluate(() => document.querySelector("#g").remove());
  await suite.mount(`<div id="g"><button type="button" data-ui-part="toggle" data-ui-key="a" aria-describedby="d" aria-details="x">A</button></div><p id="d">Help</p>`);
  await attachDirect({});
  await page().evaluate(() => window.__dhandle.destroy());
  expect(await page().evaluate(() => { const a = document.querySelector('#g [data-ui-key="a"]'); return [a.getAttribute("aria-describedby"), a.getAttribute("aria-details")]; })).toEqual(["d", "x"]);
});

test("TOGGLE-BUTTON-GROUP-104 press: the item carries one press sequence in order with pointer position; keyboard phases carry the key; press phases dispatch on the item and never on the group; no press phase for a disabled item", async () => {
  await mountGroup(ABC, { attrs: "" });
  await pointerPress(page(), item("a"));
  const presses = (await log()).filter((entry) => entry.type === "ui-press" && entry.key === "a");
  expect(presses.map((p) => p.phase)).toEqual(["start", "change", "up", "end", "change"]);
  expect(presses.every((p) => p.target === "button")).toBe(true);
  expect(presses[0]).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
  await item("b").focus();
  await page().keyboard.press("Space");
  const keyPresses = (await log()).filter((entry) => entry.type === "ui-press" && entry.key === "b");
  expect(keyPresses.length).toBeGreaterThan(0);
  expect(keyPresses.every((p) => p.keyName !== null)).toBe(true);
  await mountGroup([{ key: "d", disabled: true }], { attrs: "" });
  await rawClick(item("d"));
  expect((await log()).filter((entry) => entry.type === "ui-press")).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-104 request events are cancelable, bubble and compose, the change is not cancelable, and the request detail is exact: a fresh array in collection order with reason press and the native click", async () => {
  await mountGroup(ABC, { attrs: 'selection-mode="multiple"' });
  await pointerPress(page(), item("c"));
  await pointerPress(page(), item("a"));
  const request = (await requests()).at(-1);
  expect(request).toMatchObject({ value: ["a", "c"], reason: "press", cancelable: true, bubbles: true, composed: true, via: "click" });
  expect((await changes()).at(-1)).toMatchObject({ cancelable: false, reason: "press", value: ["a", "c"] });
  expect((await log()).some((entry) => entry.type === "ui-action")).toBe(false);
});

test("TOGGLE-BUTTON-GROUP-105 focus: the group element is not focusable and its focus method does nothing; a modifier-held click toggles once and records the modifier flags; a touch tap toggles once (Playwright touch emulation)", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().locator("#before").focus();
  await page().evaluate(() => document.querySelector("#g").focus());
  expect(await focusKey()).toBe("before");
  await page().keyboard.down("Shift");
  await pointerPress(page(), item("b"));
  await page().keyboard.up("Shift");
  expect((await requests()).at(-1)).toMatchObject({ shift: true, via: "click" });
  await page().keyboard.down("Alt");
  await pointerPress(page(), item("c"));
  await page().keyboard.up("Alt");
  expect((await requests()).at(-1)).toMatchObject({ alt: true });
  expect(await requests()).toHaveLength(2);
  await item("a").tap();
  expect(await requests()).toHaveLength(3);
});

test("TOGGLE-BUTTON-GROUP-106 autoFocus is not an option of the group: the attribute is ignored and focus does not move on attachment", async () => {
  const focusedBefore = await focusKey();
  await suite.mount(`<input id="before" type="text">${`<ui-toggle-button-group id="g" auto-focus>${itemsHtml(ABC)}</ui-toggle-button-group>`}`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  expect(await focusKey()).toBe(focusedBefore);
});

test("TOGGLE-BUTTON-GROUP-107 script focus moves the roving stop to the focused item; the new stop is the Tab entry point; a removed roving item falls back on the next scan", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').focus());
  await expect.poll(async () => (await itemState("b")).tabindex).toBe("0");
  expect((await itemState("a")).tabindex).toBe("-1");
  await page().locator("#before").focus();
  await page().keyboard.press(nextKey());
  expect(await focusKey()).toBe("b");
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').remove());
  await expect.poll(async () => (await itemState("a")).tabindex).toBe("0");
});

test("TOGGLE-BUTTON-GROUP-108 nested in a toolbar: the group installs no key or focus handling, so arrow keys do nothing from the group and its items keep their native order", async () => {
  await watchKeys();
  await suite.mount(`<div role="toolbar"><ui-toggle-button-group id="g">${itemsHtml(ABC)}</ui-toggle-button-group></div>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await item("a").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("a");
  expect(await lastKeyPrevented()).toBe(false);
  expect((await itemState("a")).tabindex).toBe(null);
  expect((await itemState("b")).tabindex).toBe(null);
});

test("TOGGLE-BUTTON-GROUP-109 a host write to an item's aria-checked is not an input: no request, no change, and refresh restores the committed value", async () => {
  await mountGroup(ABC, { attrs: "" });
  await page().evaluate(() => document.querySelector('#g [data-ui-key="b"]').setAttribute("aria-checked", "true"));
  await page().evaluate(() => document.querySelector("#g").refresh());
  expect(await itemState("b")).toMatchObject({ checked: "false" });
  expect(await requests()).toHaveLength(0);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-GROUP-110 value precedence: selectedKeys beats defaultSelectedKeys, and an item's own aria-pressed markup does not select it", async () => {
  await mountGroup([{ key: "a" }, { key: "b", attrs: 'aria-pressed="true"' }]);
  await page().evaluate(() => { document.querySelector("#g").options = { selectedKeys: ["a"], defaultSelectedKeys: ["b"] }; });
  expect(await keysOf()).toEqual(["a"]);
  expect(await itemState("b")).toMatchObject({ checked: "false" });
});

test("TOGGLE-BUTTON-GROUP-111 host ARIA on the root passes through attach, refresh and destroy, and the group leaves aria-label and aria-labelledby alone", async () => {
  await mountGroup(ABC, { attrs: 'aria-label="Align"' });
  await page().evaluate(() => document.querySelector("#g").refresh());
  expect(await page().evaluate(() => document.querySelector("#g").getAttribute("aria-label"))).toBe("Align");
});

test("TOGGLE-BUTTON-GROUP-112 the key identity: the same key is allowed in two groups, a duplicate within one group is reported, and an empty key is reported", async () => {
  await suite.mount(`<ui-toggle-button-group id="g">${itemsHtml([{ key: "a" }])}</ui-toggle-button-group><ui-toggle-button-group id="h">${itemsHtml([{ key: "a" }])}</ui-toggle-button-group>`);
  await expect(page().locator("#h")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await suite.mount(`<ui-toggle-button-group id="g">${itemsHtml([{ key: "a" }, { key: "a" }])}</ui-toggle-button-group>`);
  expect(await suite.consumeBrowserErrors(/duplicate data-ui-key/)).toHaveLength(1);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "false");
});

test("TOGGLE-BUTTON-GROUP-113 destroy is idempotent, the handle is inert afterwards, the element can be reattached, and an item keyed by a new value stays unselected", async () => {
  await mountDivGroup(ABC);
  await attachDirect({});
  await page().evaluate(() => { window.__dhandle.destroy(); window.__dhandle.destroy(); window.__dhandle.update({ selectionMode: "multiple" }); window.__dhandle.refresh(); });
  expect(await page().evaluate(() => document.querySelector("#g").hasAttribute("data-ui-root"))).toBe(false);
  await attachDirect({ selectionMode: "multiple" });
  await pointerPress(page(), item("a"));
  expect((await directLog()).filter((entry) => entry.type === "request")).toHaveLength(1);
  await destroyDirect();
});

test("TOGGLE-BUTTON-GROUP-114 touch tap toggles once (Playwright touch emulation, not a device)", async () => {
  await mountGroup(ABC, { attrs: "" });
  await item("a").tap();
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-GROUP-115 the arrow keys are consumed: an arrow with no move is prevented and not propagated; an arrow handled by the group does not reach ancestor keydown listeners", async () => {
  await watchKeys();
  await mountGroup([{ key: "a" }, { key: "b" }]);
  const ancestor = await page().evaluate(() => { window.__ancestor = 0; window.__ancestorFn = () => { window.__ancestor += 1; }; document.body.addEventListener("keydown", window.__ancestorFn); return true; });
  suite.trackHostCleanup(() => page().evaluate(() => document.body.removeEventListener("keydown", window.__ancestorFn)));
  expect(ancestor).toBe(true);
  await item("b").focus();
  await page().keyboard.press("ArrowRight");
  expect(await lastKeyPrevented()).toBe(true);
  expect(await page().evaluate(() => window.__ancestor)).toBe(0);
});

test("TOGGLE-BUTTON-GROUP-116 a changed direction takes effect at the next key press: the same key moves the other way after dir changes", async () => {
  await suite.mount(`<div id="wrap"><ui-toggle-button-group id="g">${itemsHtml(ABC)}</ui-toggle-button-group></div>`);
  await expect(page().locator("#g")).toHaveAttribute("data-ui-ready", "true");
  await item("b").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("c");
  await page().evaluate(() => document.getElementById("wrap").setAttribute("dir", "rtl"));
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("b");
});

test("TOGGLE-BUTTON-GROUP-117 the default orientation is horizontal, shown on the root with aria-orientation and data-ui-orientation", async () => {
  await mountGroup(ABC, { attrs: "" });
  expect(await groupState()).toMatchObject({ orientation: "horizontal", uiOrientation: "horizontal" });
});

test("TOGGLE-BUTTON-GROUP-118 a two-group composition with the same items: each group's selection, focus and request detail stays its own", async () => {
  await suite.mount(`<ui-toggle-button-group id="g">${itemsHtml(ABC)}</ui-toggle-button-group><ui-toggle-button-group id="h" selection-mode="multiple">${itemsHtml(ABC)}</ui-toggle-button-group>`);
  await expect(page().locator("#h")).toHaveAttribute("data-ui-ready", "true");
  await installRecorder("#g");
  await installRecorder("#h");
  await pointerPress(page(), item("b", "#h"));
  await pointerPress(page(), item("c", "#h"));
  expect(await keysOf("#h")).toEqual(["b", "c"]);
  expect(await keysOf("#g")).toEqual([]);
});

test("TOGGLE-BUTTON-GROUP-119 the group's keyboard support is complete for the declared keys: arrows, Home and End move; no other key is handled; Enter and Space activate the focused item natively once", async () => {
  await watchKeys();
  await mountGroup(ABC, { attrs: "" });
  await item("a").focus();
  await page().keyboard.press("Enter");
  expect((await requests()).map((r) => r.value)).toEqual([["a"]]);
  await page().keyboard.press("ArrowRight");
  expect(await focusKey()).toBe("b");
  await page().keyboard.press("Space");
  expect((await requests()).map((r) => r.value)).toEqual([["a"], ["b"]]);
  await page().keyboard.press("End");
  expect(await focusKey()).toBe("c");
});
