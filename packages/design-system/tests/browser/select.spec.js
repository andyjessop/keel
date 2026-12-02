// Select family: ui-select, attachSelect and the native parts they compose.
// Requirement IDs and cases follow docs/implementation/contracts/select.md
// (revision 1, frozen). Plain JavaScript, one file-owned page, no authored CSS.
// Markers in titles: (sim-autofill), (sim-ime) and (touch) name simulated input.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPress, pointerPressAt } from "./support/input.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];
// Contract 8.2: the nine properties Select writes on the hidden select. `white-space` is a shorthand whose
// longhands Chromium reports through `style.item()`; the audit lists them as the same write.
const HIDDEN_PROPERTIES = [
  "position", "top", "left", "width", "height", "overflow-x", "overflow-y", "clip-path", "white-space",
  "white-space-collapse", "white-space-trim", "text-wrap-mode", "text-wrap",
];

const suite = componentFile(test, {
  entry: "/build/elements/select.js",
  tags: ["ui-select"],
  controlledClock: true,
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    { selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] },
    { selector: 'select[data-ui-part="input"]', properties: HIDDEN_PROPERTIES },
  ],
});

const BEHAVIOUR = "/build/behaviours/select.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

const ANIMALS = [["cat", "Cat"], ["dog", "Dog"], ["owl", "Owl"], ["eel", "Eel"]];
const item = ([key, text], attrs = "") => `<div data-ui-part="item" data-ui-key="${key}" ${attrs}>${text}</div>`;
const items = (list = ANIMALS) => list.map((entry) => item(entry)).join("");

/** One `ui-select` with its label, trigger, description, error, popup and hidden input part. */
function sel({
  id = "s", name = "animal", host = "", trigger = "", label = "Animal", list = items(), listbox = "", popup = "",
  description = "Pick the closest match.", error = true, input = "", labelHtml = null, tag = "ui-select", popupId = `${id}-popup`, valueAttrs = "",
} = {}) {
  const labelPart = labelHtml ?? (label === null ? "" : `<span id="${id}-label" data-ui-part="label">${label}</span>`);
  const desc = description === null ? "" : `<span id="${id}-help" data-ui-part="description">${description}</span>`;
  const err = error ? `<span id="${id}-error" data-ui-part="error" hidden></span>` : "";
  const nameAttr = name === null ? "" : `name="${name}"`;
  return `<${tag} id="${id}" ${nameAttr} ${host}>${labelPart}<button type="button" id="${id}-trigger" data-ui-part="trigger" ${trigger}><span data-ui-part="value" ${valueAttrs}></span></button>${desc}${err}<div ${popupId === null ? "" : `id="${popupId}"`} data-ui-part="popup" ${popup}><div id="${id}-list" data-ui-part="listbox" ${listbox}>${list}</div></div><select data-ui-part="input" id="${id}-input" ${input}></select></${tag}>`;
}
const multi = (extra = {}) => sel({ ...extra, host: `selection-mode="multiple" ${extra.host ?? ""}` });

const BUTTONS = '<button type="submit" id="save-button">Save</button><button type="reset" id="reset-button">Reset</button>';
/** A native form around markup, with a submit and a reset button. */
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}>${html}${buttons}</form>`;
const inUiForm = (html, { hostAttrs = "", attrs = "", buttons = BUTTONS } = {}) =>
  `<ui-form id="uf" ${hostAttrs}><form id="f" data-ui-part="form" ${attrs}>${html}${buttons}</form></ui-form>`;

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "s") => page().locator(`#${id}`);
const trig = (id = "s") => page().locator(`#${id}-trigger`);
const popupOf = (id = "s") => page().locator(`#${id}-popup`);
const opt = (key, id = "s") => page().locator(`#${id}-popup [data-ui-key="${key}"]`);
const ready = (id = "s") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");
const valueText = (id = "s") => page().locator(`#${id}-trigger [data-ui-part="value"]`);
const isOpen = (id = "s") => popupOf(id).evaluate((el) => el.matches(":popover-open"));
// Visibility is native; `aria-expanded` follows the popover's observation of the platform toggle, so waiting
// for both means the popover and Select have settled before the next input.
// A message-channel task is not driven by the controlled clock and runs after the platform's queued `toggle` task.
const flushTask = () => page().evaluate(() => new Promise((resolve) => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => resolve();
  channel.port2.postMessage(0);
}));
const expectOpen = async (id = "s") => {
  await expect.poll(() => isOpen(id)).toBe(true);
  await expect(trig(id)).toHaveAttribute("aria-expanded", "true");
  await flushTask();
};
const expectClosed = async (id = "s") => {
  await expect.poll(() => isOpen(id)).toBe(false);
  await expect(trig(id)).toHaveAttribute("aria-expanded", "false");
  await flushTask();
};
const active = () => page().evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute("data-ui-key") || document.activeElement?.localName);
const expectActive = (expected) => expect.poll(active).toBe(expected);
const entries = (formId = "f") =>
  page().evaluate((id) => [...new FormData(document.getElementById(id)).entries()].filter(([, v]) => typeof v === "string"), formId);
const submitted = async (name = "animal", formId = "f") => (await entries(formId)).filter(([k]) => k === name).map(([, v]) => v);
const logOf = (id = "s") => host(id).evaluate((el) => el.__log);
const typesOf = async (id = "s") => (await logOf(id)).map((entry) => entry.type);
const detailsOf = async (type, id = "s") => (await logOf(id)).filter((entry) => entry.type === type).map((entry) => entry.detail);
const clearLog = (id = "s") => host(id).evaluate((el) => el.__log.splice(0));
const selectedKeys = (id = "s") =>
  page().evaluate((i) => [...document.querySelectorAll(`#${i}-popup [data-ui-part="item"][aria-selected="true"]`)].map((el) => el.getAttribute("data-ui-key")), id);
const stateOf = async (selector) => (await page().locator(selector).getAttribute("data-ui-state")) ?? "";
const rootState = (id = "s") => stateOf(`#${id}`);

/**
 * Runs in the page, on detached upgraded nodes, before the first connection.
 * Applies `config.all` and `config.per[id]` to each ui-select: an `options`
 * snapshot (with named validators), a value policy and an open policy, and
 * records every Select event with its detail in `__log`.
 */
const instrument = (root, config) => {
  const uiForm = root.querySelector("ui-form");
  if (uiForm && config.form) uiForm.options = config.form;
  window.__submits = [];
  for (const form of root.querySelectorAll("form")) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      window.__submits.push(true);
    });
  }
  const validators = {
    noOwl: (v) => (v === "owl" || (Array.isArray(v) && v.includes("owl")) ? "No owls." : true),
    always: () => "Not valid.",
    record: (v) => {
      window.__calls.push(v);
      return true;
    },
  };
  window.__calls = [];
  const plain = (detail) =>
    JSON.parse(JSON.stringify(detail ?? null, (k, v) => (k === "originalEvent" ? undefined : v instanceof Element ? `<${v.localName}>` : v)));
  for (const el of root.querySelectorAll("ui-select")) {
    const own = { ...(config.all ?? {}), ...(config.per?.[el.id] ?? {}) };
    el.__log = [];
    const options = { ...(own.options ?? {}) };
    if (own.validate) options.validate = validators[own.validate];
    if (Object.keys(options).length) el.options = options;
    const valuePolicy = own.value ?? "none";
    const openPolicy = own.open ?? "none";
    for (const type of ["ui-value-request", "ui-value-change", "ui-open-request", "ui-open-change", "ui-load-more", "ui-view-change"]) {
      el.addEventListener(type, (event) => {
        el.__log.push({
          type, detail: plain(event.detail), cancelable: event.cancelable, bubbles: event.bubbles,
          composed: event.composed, target: event.target.id || event.target.localName, defaultPrevented: false,
        });
        if (type === "ui-value-change") {
          const owner = el.closest("form");
          if (owner) el.__formAtChange = [...new FormData(owner).entries()];
        }
        if (type === "ui-value-request") {
          if (valuePolicy === "prevent") event.preventDefault();
          if (valuePolicy === "accept") el.options = { ...el.options, value: event.detail.value };
          if (valuePolicy === "late") el.__pending = event.detail.value;
        }
        if (type === "ui-open-request") {
          if (openPolicy === "prevent") event.preventDefault();
          if (openPolicy === "accept") el.options = { ...el.options, open: event.detail.value };
        }
      });
    }
  }
};
const mountSel = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));
const setOptions = (id, patch) => host(id).evaluate((el, p) => { el.options = { ...el.options, ...p }; }, patch);
const callsOf = () => page().evaluate(() => window.__calls);

/** Focus the trigger and press `keys`. */
async function onTrigger(id, ...keys) {
  await trig(id).focus();
  for (const key of keys) await page().keyboard.press(key);
}
/** Open with the keyboard and wait for the popup. */
async function openByKey(id = "s", key = "ArrowDown") {
  await onTrigger(id, key);
  await expectOpen(id);
}
/** Pick an item with Enter after opening: moves with ArrowDown from the focused item. */
async function pickByKeys(id, key, { open = true } = {}) {
  if (open) await openByKey(id);
  await opt(key, id).focus();
  await page().keyboard.press("Enter");
}

// ---------------------------------------------------------------------------
// SELECT-001 native and rich variants, capability subsets
// ---------------------------------------------------------------------------

test("SELECT-001 the native select variant works with no element", async () => {
  await suite.mount(inForm('<label for="n">Animal</label><select id="n" name="animal" required><option value="">&nbsp;</option><option value="cat">Cat</option><option value="dog">Dog</option><option value="owl">Owl</option></select>'));
  await page().locator("#n").focus();
  await page().keyboard.type("d");
  expect(await submitted()).toEqual(["dog"]);
  expect(await page().evaluate(() => document.getElementById("n").validity.valid)).toBe(true);
  await page().evaluate(() => document.getElementById("f").reset());
  expect(await page().evaluate(() => document.getElementById("n").validity.valueMissing)).toBe(true);
  expect(await page().evaluate(() => document.getElementById("f").requestSubmit.length >= 0 && document.getElementById("f").checkValidity())).toBe(false);
  expect(await page().evaluate(() => [...document.getElementById("fixture").querySelectorAll("*")].some((el) => [...el.attributes].some((a) => a.name.startsWith("data-ui-"))))).toBe(false);
});

test("SELECT-001 native and rich variants do not share enhancement state", async () => {
  await mountSel(inForm(`<select id="n" name="plain"><option value="a">A</option></select>${sel()}`));
  await ready();
  expect(await page().evaluate(() => {
    const n = document.getElementById("n");
    return [n.hasAttribute("data-ui-state"), n.hasAttribute("data-ui-ready"), n.hasAttribute("data-ui-root")];
  })).toEqual([false, false, false]);
  expect(await host().getAttribute("data-ui-root")).toBe("select");
  expect(await page().evaluate(() => [...document.getElementById("f").elements].filter((el) => el.name === "animal").length)).toBe(1);
});

test("SELECT-001 rich single mode completes the whole flow", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.press("Enter");
  await expectOpen();
  await expectActive("cat");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  await expectClosed();
  await expect(valueText()).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
  await expectActive("s-trigger");
});

test("SELECT-001 rich multiple mode completes the whole flow", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  await page().keyboard.press("Enter");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  expect(await isOpen()).toBe(true);
  await page().keyboard.press("Escape");
  await expectClosed();
  await expect(valueText()).toHaveText("Cat and Owl");
  expect(await submitted()).toEqual(["cat", "owl"]);
});

test("SELECT-001 direct attachment matches the element", async () => {
  await suite.mount(inForm(`<div id="d">${sel({ id: "x", tag: "div" }).replace(/^<div id="x"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`));
  const log = await page().evaluate(async (url) => {
    const { attachSelect } = await import(url);
    const root = document.getElementById("d");
    const events = [];
    const handle = attachSelect(root, {
      name: "animal",
      onValueRequest: (r) => { events.push(["request", r.value, r.reason]); },
      onValueChange: (c) => { events.push(["change", c.value, c.reason]); },
      onOpenRequest: (r) => { events.push(["open-request", r.value, r.reason]); },
      onOpenChange: (open) => { events.push(["open-change", open]); },
    });
    window.__handle = handle;
    return events;
  }, BEHAVIOUR);
  expect(log).toEqual([]);
  await page().locator("#x-trigger").focus();
  await page().keyboard.press("ArrowDown");
  await expect.poll(() => page().locator("#x-popup").evaluate((el) => el.matches(":popover-open"))).toBe(true);
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  await expect(page().locator("#x-trigger [data-ui-part='value']")).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
  await expect.poll(() => page().evaluate(() => window.__handle.isOpen)).toBe(false);
  await page().evaluate(() => { window.__handle.destroy(); window.__handle.destroy(); });
  expect(await page().evaluate(() => document.getElementById("d").hasAttribute("data-ui-root"))).toBe(false);
});

// ---------------------------------------------------------------------------
// SELECT-002 initial values, defaults and reset
// ---------------------------------------------------------------------------

test("SELECT-002 single with no value shows the placeholder and submits empty", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await expect(valueText()).toHaveText("Select an item");
  expect(await rootState()).toContain("empty");
  expect(await stateOf("#s-trigger [data-ui-part='value']")).toBe("empty");
  expect(await entries()).toEqual([["animal", ""]]);
  expect(await selectedKeys()).toEqual([]);
  expect(await logOf()).toEqual([]);
});

test("SELECT-002 single default value from the attribute", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await expect(valueText()).toHaveText("Dog");
  expect(await selectedKeys()).toEqual(["dog"]);
  expect(await submitted()).toEqual(["dog"]);
  expect(await rootState()).not.toContain("empty");
  expect(await logOf()).toEqual([]);
});

test("SELECT-002 options beat the default-value attribute and null is empty", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })), { all: { options: { defaultValue: "owl" } } });
  await ready();
  await expect(valueText()).toHaveText("Owl");
  await mountSel(inForm(sel({ host: 'default-value="dog"' })), { all: { options: { defaultValue: null } } });
  await ready();
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual([""]);
});

test("SELECT-002 multiple with no value submits nothing", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual([]);
  expect(await rootState()).toContain("empty");
  await openByKey();
  expect(await selectedKeys()).toEqual([]);
});

test("SELECT-002 multiple default values", async () => {
  await mountSel(inForm(multi()), { all: { options: { defaultValue: ["cat", "owl"] } } });
  await ready();
  await expect(valueText()).toHaveText("Cat and Owl");
  expect(await submitted()).toEqual(["cat", "owl"]);
  expect(await selectedKeys()).toEqual(["cat", "owl"]);
  expect(await logOf()).toEqual([]);
});

for (const [name, markup, defaultValue, text, formValues] of [
  ["single array gives its first key", sel(), ["dog", "cat"], "Dog", ["dog"]],
  ["multiple scalar gives one key", multi(), "dog", "Dog", ["dog"]],
  ["multiple null gives empty", multi(), null, "Select an item", []],
  ["multiple duplicates are dropped", multi(), ["cat", "cat", "dog"], "Cat and Dog", ["cat", "dog"]],
]) {
  test(`SELECT-002 value normalisation in both modes: ${name}`, async () => {
    await mountSel(inForm(markup), { all: { options: { defaultValue } } });
    await ready();
    await expect(valueText()).toHaveText(text);
    expect(await submitted()).toEqual(formValues);
  });
}

test("SELECT-002 invalid values are rejected and leave state unchanged", async () => {
  await mountSel(inForm(sel()), { all: { options: { defaultValue: "dog" } } });
  await ready();
  for (const bad of [{ value: {} }, { defaultValue: ["a", {}] }, { value: "" }, { value: Number.NaN }, { selectionMode: "none" }]) {
    const outcome = await host().evaluate((el, patch) => {
      try {
        el.options = { ...patch };
        return "accepted";
      } catch (error) {
        return error.name;
      }
    }, bad);
    expect(outcome).toBe("TypeError");
    await expect(valueText()).toHaveText("Dog");
    expect(await submitted()).toEqual(["dog"]);
  }
});

test("SELECT-002 reset restores the single default", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await pickByKeys("s", "cat");
  await expect(valueText()).toHaveText("Cat");
  await clearLog();
  await page().locator("#reset-button").click();
  await expect(valueText()).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
  expect(await selectedKeys()).toEqual(["dog"]);
  const log = await logOf();
  expect(log.filter((e) => e.type === "ui-value-request")).toEqual([]);
  expect(log.filter((e) => e.type === "ui-value-change").map((e) => e.detail)).toEqual([{ value: "dog", reason: "reset" }]);
});

test("SELECT-002 reset restores the multiple default and emits once", async () => {
  await mountSel(inForm(multi()), { all: { options: { defaultValue: ["cat"] } } });
  await ready();
  await openByKey();
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  await expect(valueText()).toHaveText("Cat and Dog");
  await clearLog();
  await page().locator("#reset-button").click();
  await expect(valueText()).toHaveText("Cat");
  expect(await submitted()).toEqual(["cat"]);
  expect((await detailsOf("ui-value-change")).map((d) => d.reason)).toEqual(["reset"]);
  await page().locator("#reset-button").click();
  await suite.advance(50);
  expect(await detailsOf("ui-value-change")).toHaveLength(1);
});

test("SELECT-002 reset without a default returns to the initial value", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "owl");
  await expect(valueText()).toHaveText("Owl");
  await page().locator("#reset-button").click();
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual([""]);
});

test("SELECT-002 a cancelled reset changes nothing", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await page().locator("#f").evaluate((form) => form.addEventListener("reset", (event) => event.preventDefault()));
  await pickByKeys("s", "cat");
  await clearLog();
  await page().locator("#reset-button").click();
  await suite.advance(50);
  await expect(valueText()).toHaveText("Cat");
  expect((await typesOf()).filter((type) => type.startsWith("ui-value"))).toEqual([]);
});

// ---------------------------------------------------------------------------
// SELECT-003 controlled value, acceptance and refusal
// ---------------------------------------------------------------------------

test("SELECT-003 controlled single accepts a request", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" }, value: "accept" } });
  await ready();
  await pickByKeys("s", "dog");
  await expect(valueText()).toHaveText("Dog");
  expect(await selectedKeys()).toEqual(["dog"]);
  expect(await submitted()).toEqual(["dog"]);
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "dog", reason: "keyboard" }]);
  expect(await typesOf()).not.toContain("ui-value-change");
});

test("SELECT-003 controlled single refusal leaves value and label consistent", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(valueText()).toHaveText("Cat");
  expect(await selectedKeys()).toEqual(["cat"]);
  expect(await submitted()).toEqual(["cat"]);
  expect(await host().evaluate((el) => el.value)).toBe("cat");
  await pickByKeys("s", "dog");
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual(["dog", "dog"]);
});

test("SELECT-003 late acceptance commits and no timeout transfers ownership", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" }, value: "late" } });
  await ready();
  await pickByKeys("s", "dog");
  await suite.advance(2000);
  await expect(valueText()).toHaveText("Cat");
  await setOptions("s", { value: await host().evaluate((el) => el.__pending) });
  await expect(valueText()).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
});

test("SELECT-003 null is a controlled empty value", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: null }, value: "accept" } });
  await ready();
  await expect(valueText()).toHaveText("Select an item");
  await pickByKeys("s", "owl");
  await expect(valueText()).toHaveText("Owl");
  await setOptions("s", { value: null });
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual([""]);
});

test("SELECT-003 a different host value is adopted without a change event", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await setOptions("s", { value: "eel" });
  await expect(valueText()).toHaveText("Eel");
  await expect.poll(() => typesOf()).toEqual(["ui-open-request", "ui-open-change", "ui-value-request", "ui-open-request", "ui-open-change"]);
});

test("SELECT-003 a synchronous acceptance commits once", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" }, value: "accept" } });
  await ready();
  await host().evaluate((el) => {
    el.__texts = 0;
    new MutationObserver((records) => { el.__texts += records.length; }).observe(el.querySelector('[data-ui-part="value"]'), { childList: true, characterData: true, subtree: true });
  });
  await pickByKeys("s", "dog");
  await expect(valueText()).toHaveText("Dog");
  await suite.advance(50);
  expect(await detailsOf("ui-value-request")).toHaveLength(1);
  expect(await host().evaluate((el) => el.__texts)).toBe(1);
  expect(await submitted()).toEqual(["dog"]);
});

test("SELECT-003 a second gesture supersedes a pending request", async () => {
  await mountSel(inForm(multi()), { all: { options: { value: [] } } });
  await ready();
  await openByKey();
  await opt("cat").focus();
  await page().keyboard.press("Enter");
  expect(await selectedKeys()).toEqual([]);
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  expect(await selectedKeys()).toEqual([]);
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([["cat"], ["dog"]]);
});

test("SELECT-003 controlled multiple acceptance and refusal", async () => {
  await mountSel(inForm(multi()), { all: { options: { value: [] } } });
  await ready();
  await openByKey();
  await opt("cat").focus();
  await page().keyboard.press("Enter");
  await setOptions("s", { value: ["cat"] });
  await expect(valueText()).toHaveText("Cat");
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  expect(await host().evaluate((el) => el.value)).toEqual(["cat"]);
  expect(await selectedKeys()).toEqual(["cat"]);
  expect(await submitted()).toEqual(["cat"]);
  expect(await isOpen()).toBe(true);
});

test("SELECT-003 switching control mode is rejected", async () => {
  await mountSel(inForm(sel()));
  await mountSel(inForm(sel()), { per: { s: { options: { value: "cat" } } } });
  await ready();
  const outcome = await host().evaluate((el) => {
    try { el.options = { value: undefined }; return "accepted"; } catch (error) { return error.name; }
  });
  expect(outcome).toBe("TypeError");
  await mountSel(inForm(sel()));
  await ready();
  const other = await host().evaluate((el) => {
    try { el.options = { value: "cat" }; return "accepted"; } catch (error) { return error.name; }
  });
  expect(other).toBe("TypeError");
  await expect(valueText()).toHaveText("Select an item");
});

test("SELECT-003 update never emits and an unchanged value keeps pending", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await clearLog();
  await setOptions("s", { placeholder: "Pick" });
  expect(await logOf()).toEqual([]);
  await expect(valueText()).toHaveText("Cat");
  await setOptions("s", { value: "dog" });
  await expect(valueText()).toHaveText("Dog");
  expect(await typesOf()).not.toContain("ui-value-request");
  expect(await typesOf()).not.toContain("ui-value-change");
});

test("SELECT-003 uncontrolled cancellation and acceptance", async () => {
  await mountSel(inForm(sel()), { all: { value: "prevent" } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(valueText()).toHaveText("Select an item");
  expect(await typesOf()).not.toContain("ui-value-change");
  await host().evaluate((el) => { el.__log.length = 0; });
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expect(valueText()).toHaveText("Dog");
  expect((await typesOf()).filter((t) => t === "ui-value-change")).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// SELECT-004 close policy
// ---------------------------------------------------------------------------

test("SELECT-004 single closes on select", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await clearLog();
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  await expectClosed();
  await expect.poll(async () => (await typesOf()).length).toBe(4);
  expect(await typesOf()).toEqual(["ui-value-request", "ui-value-change", "ui-open-request", "ui-open-change"]);
  expect((await detailsOf("ui-open-request"))[0]).toMatchObject({ value: false, reason: "command" });
  await expectActive("s-trigger");
});

test("SELECT-004 multiple stays open on select", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  for (const key of ["cat", "dog"]) {
    await opt(key).focus();
    await page().keyboard.press("Enter");
  }
  await opt("cat").focus();
  await page().keyboard.press("Enter");
  expect(await isOpen()).toBe(true);
  await expectActive("cat");
  expect(await host().evaluate((el) => el.value)).toEqual(["dog"]);
});

test("SELECT-004 single can be told to stay open", async () => {
  await mountSel(inForm(sel()), { all: { options: { shouldCloseOnSelect: false } } });
  await ready();
  await pickByKeys("s", "dog");
  expect(await isOpen()).toBe(true);
  await expect(valueText()).toHaveText("Dog");
});

test("SELECT-004 multiple can be told to close, by option and attribute", async () => {
  await mountSel(inForm(multi()), { all: { options: { shouldCloseOnSelect: true } } });
  await ready();
  await pickByKeys("s", "cat");
  await expectClosed();
  await mountSel(inForm(multi({ host: "close-on-select" })));
  await ready();
  await pickByKeys("s", "cat");
  await expectClosed();
});

test("SELECT-004 re-picking the selected item closes without a request", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  expect(await typesOf()).not.toContain("ui-value-request");
  expect(await typesOf()).not.toContain("ui-value-change");
  await openByKey();
  await pointerPress(page(), opt("dog"));
  await expectClosed();
  expect(await typesOf()).not.toContain("ui-value-request");
});

test("SELECT-004 close follows the gesture, not the outcome", async () => {
  await mountSel(inForm(sel()), { all: { value: "prevent" } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(valueText()).toHaveText("Select an item");
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(valueText()).toHaveText("Cat");
});

test("SELECT-004 close on select is a request in controlled-open mode", async () => {
  await mountSel(inForm(sel()), { all: { options: { open: true }, open: "none" } });
  await ready();
  await expectOpen();
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  await suite.advance(50);
  expect(await isOpen()).toBe(true);
  expect((await detailsOf("ui-open-request")).at(-1)).toMatchObject({ value: false, reason: "command" });
  await setOptions("s", { open: false });
  await expectClosed();
});

// ---------------------------------------------------------------------------
// SELECT-005 keyboard, typeahead, pointer and touch
// ---------------------------------------------------------------------------

const TYPEAHEAD = [["cat", "Cat"], ["cow", "Cow"], ["dog", "Dog"], ["owl", "Owl"], ["oak", "Oak"]];
const typeaheadList = () => TYPEAHEAD.map((entry) => item(entry, entry[0] === "owl" ? "data-ui-disabled" : "")).join("");
const valueOf = (id = "s") => host(id).evaluate((el) => el.value);

test("SELECT-005 ArrowDown and ArrowUp open at the first and last item", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await onTrigger("s", "ArrowDown");
  await expectOpen();
  await expectActive("cat");
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  await expectActive("eel");
  const requests = await detailsOf("ui-open-request");
  expect(requests.map((d) => [d.value, d.reason])).toEqual([[true, "command"], [true, "command"]]);
});

test("SELECT-005 Enter and Space open the popup", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.press("Enter");
  await expectOpen();
  await expectActive("cat");
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.press("Space");
  await expectOpen();
  await expectActive("cat");
  const opens = (await detailsOf("ui-open-request")).filter((d) => d.value === true);
  expect(opens.map((d) => d.reason)).toEqual(["trigger", "trigger"]);
});

test("SELECT-005 opening focuses the selected item", async () => {
  await mountSel(inForm(sel({ host: 'default-value="owl"' })));
  await ready();
  await onTrigger("s", "ArrowUp");
  await expectOpen();
  await expectActive("owl");
});

test("SELECT-005 popup navigation moves focus only", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  for (const [key, expected] of [["ArrowDown", "dog"], ["ArrowDown", "owl"], ["ArrowUp", "dog"], ["End", "eel"], ["Home", "cat"]]) {
    await page().keyboard.press(key);
    await expectActive(expected);
  }
  expect(await typesOf()).not.toContain("ui-value-request");
  expect(await valueOf()).toBe(null);
});

test("SELECT-005 Enter and Space pick one item once", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await page().keyboard.press("Enter");
  await expectClosed();
  await openByKey();
  await expectActive("cat");
  await page().keyboard.press("Space");
  await expectClosed();
  await openByKey();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Space");
  await expectClosed();
  const requests = await detailsOf("ui-value-request");
  expect(requests).toEqual([{ value: "cat", reason: "keyboard" }, { value: "dog", reason: "keyboard" }]);
  expect(await detailsOf("ui-value-change")).toHaveLength(2);
});

test("SELECT-005 pointer opens on press and picks on release", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pointerPress(page(), trig(), { release: false });
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "trigger"]]);
  await page().mouse.up();
  await suite.advance(50);
  expect(await isOpen()).toBe(true);
  expect(await detailsOf("ui-open-request")).toHaveLength(1);
  await pointerPress(page(), opt("dog"), { release: false });
  expect(await typesOf()).not.toContain("ui-value-request");
  await page().mouse.up();
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "dog", reason: "pointer" }]);
});

test("SELECT-005 touch tap opens on the click and picks (touch)", async () => {
  await mountSel(inForm(sel()));
  await ready();
  const box = await trig().boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => d.reason)).toEqual(["trigger"]);
  const target = await opt("owl").boundingBox();
  await page().touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "owl", reason: "touch" }]);
});

test("SELECT-005 a virtual click opens on the click", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().evaluate((button) => button.click());
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "trigger"]]);
  await trig().evaluate((button) => button.click());
  await expectClosed();
});

test("SELECT-005 a pen press opens on press start (sim-pen)", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().evaluate((button) => {
    const init = { pointerType: "pen", isPrimary: true, button: 0, buttons: 1, pointerId: 7, bubbles: true, cancelable: true, composed: true };
    button.dispatchEvent(new PointerEvent("pointerdown", init));
    button.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, detail: 1 }));
  });
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "trigger"]]);
});

test("SELECT-005 closed typeahead selects without opening", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.type("d");
  await expect(valueText()).toHaveText("Dog");
  expect(await isOpen()).toBe(false);
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "dog", reason: "typeahead" }]);
});

test("SELECT-005 typeahead prefix, cycling, wrapping and disabled items", async () => {
  await mountSel(inForm(sel({ list: typeaheadList() })));
  await ready();
  await trig().focus();
  await page().keyboard.type("o");
  expect(await valueOf()).toBe("oak");
  await suite.advance(1100);
  await page().keyboard.type("c");
  expect(await valueOf()).toBe("cat");
  await page().keyboard.type("c");
  expect(await valueOf()).toBe("cow");
  await page().keyboard.type("c");
  expect(await valueOf()).toBe("cat");
  await suite.advance(1100);
  await page().keyboard.type("co");
  expect(await valueOf()).toBe("cow");
});

test("SELECT-005 the typeahead buffer expires after one second", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.type("d");
  expect(await valueOf()).toBe("dog");
  await suite.advance(1000);
  await page().keyboard.type("c");
  expect(await valueOf()).toBe("cat");
});

test("SELECT-005 a non-matching character raises nothing", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.type("x");
  expect(await detailsOf("ui-value-request")).toEqual([]);
  await page().keyboard.type("d");
  expect(await valueOf()).toBe("dog");
});

test("SELECT-005 Space opens or extends the search", async () => {
  await mountSel(inForm(sel({ list: items([["ab", "A b"], ["dog", "Dog"]]) })));
  await ready();
  await trig().focus();
  await page().keyboard.press("Space");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.type("a");
  expect(await valueOf()).toBe("ab");
  await page().keyboard.press("Space");
  await page().keyboard.type("b");
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "ab", reason: "typeahead" }]);
});

test("SELECT-005 multiple mode ignores typeahead and stepping", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await host().evaluate((el) => { el.__prevented = []; el.addEventListener("keydown", (e) => el.__prevented.push(e.defaultPrevented)); });
  await trig().focus();
  await page().keyboard.type("d");
  await page().keyboard.press("ArrowLeft");
  await page().keyboard.press("ArrowRight");
  expect(await detailsOf("ui-value-request")).toEqual([]);
  expect(await host().evaluate((el) => el.__prevented)).toEqual([false, false, false]);
});

test("SELECT-005 left and right step through enabled keys", async () => {
  const list = items([["cat", "Cat"], ["dog", "Dog"], ["owl", "Owl"], ["eel", "Eel"]]).replace('data-ui-key="owl"', 'data-ui-key="owl" data-ui-disabled');
  await mountSel(inForm(sel({ list })), { all: { options: { defaultValue: "dog" } } });
  await ready();
  await trig().focus();
  await page().keyboard.press("ArrowLeft");
  expect(await valueOf()).toBe("cat");
  await page().keyboard.press("ArrowLeft");
  expect(await valueOf()).toBe("cat");
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("dog");
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("eel");
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("eel");
  const requests = await detailsOf("ui-value-request");
  expect(requests.map((d) => [d.value, d.reason])).toEqual([["cat", "keyboard"], ["dog", "keyboard"], ["eel", "keyboard"]]);
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("cat");
});

test("SELECT-005 modified and composing keys are ignored (sim-ime)", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  for (const chord of ["Control+d", "Alt+d", "Meta+d"]) await page().keyboard.press(chord);
  const prevented = await trig().evaluate((button) => {
    const outcomes = [];
    for (const init of [{ key: "d", isComposing: true }, { key: "Process", keyCode: 229 }]) {
      const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
      button.dispatchEvent(event);
      outcomes.push(event.defaultPrevented);
    }
    return outcomes;
  });
  expect(prevented).toEqual([false, false]);
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("SELECT-005 typeahead inside the open popup moves focus only", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await page().keyboard.type("e");
  await expectActive("eel");
  expect(await typesOf()).not.toContain("ui-value-request");
});

test("SELECT-005 a second trigger press closes", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pointerPress(page(), trig());
  await expectOpen();
  await pointerPress(page(), trig());
  await expectClosed();
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "trigger"], [false, "trigger"]]);
});

test("SELECT-005 each eligible gesture raises one request", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  await expectClosed();
  await openByKey();
  await page().keyboard.press("Enter");
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "dog", reason: "keyboard" }]);
  expect(await detailsOf("ui-value-change")).toEqual([{ value: "dog", reason: "keyboard" }]);
});

// ---------------------------------------------------------------------------
// SELECT-006 placeholder, sections, disabled items, empty collections, unknown selections, naming
// ---------------------------------------------------------------------------

const SECTIONED = [
  `<section data-ui-part="section" data-ui-key="mammals"><div data-ui-part="header">Mammals</div>${item(["cat", "Cat"])}${item(["dog", "Dog"])}</section>`,
  `<section data-ui-part="section" data-ui-key="birds"><div data-ui-part="header">Birds</div>${item(["owl", "Owl"], "data-ui-disabled")}${item(["eel", "Eel"])}</section>`,
].join("");
const submits = () => page().evaluate(() => window.__submits.length);

test("SELECT-006 placeholder text and precedence", async () => {
  await mountSel(inForm(sel({ id: "a" }) + multi({ id: "b" }) + sel({ id: "c", host: 'placeholder="Pick"' }) + sel({ id: "d", host: 'placeholder="Pick"' }) + sel({ id: "e" })), {
    per: { d: { options: { placeholder: "Choose" } }, e: { options: { placeholder: "" } } },
  });
  await ready("a");
  await expect(valueText("a")).toHaveText("Select an item");
  await expect(valueText("b")).toHaveText("Select an item");
  await expect(valueText("c")).toHaveText("Pick");
  await expect(valueText("d")).toHaveText("Choose");
  await expect(valueText("e")).toHaveText("");
  for (const id of ["a", "b", "c", "d", "e"]) expect(await stateOf(`#${id}-trigger [data-ui-part="value"]`)).toBe("empty");
});

test("SELECT-006 the placeholder is never an item", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  expect(await page().locator("#s-popup [role=option]").count()).toBe(4);
  expect(await page().evaluate(() => [...document.querySelectorAll("#s-popup [role=option]")].map((el) => el.textContent))).toEqual(["Cat", "Dog", "Owl", "Eel"]);
  expect(await page().locator("#s-popup").getByText("Select an item").count()).toBe(0);
  expect(await page().evaluate(() => [...document.getElementById("s-input").options].map((o) => o.value))).toEqual(["", "cat", "dog", "owl", "eel"]);
});

test("SELECT-006 trigger and popup names", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  const valueId = await valueText().getAttribute("id");
  expect(valueId).toBeTruthy();
  expect(await trig().getAttribute("aria-labelledby")).toBe(`${valueId} s-label`);
  await expect(page().getByRole("button", { name: "Dog Animal" })).toBeVisible();
  expect(await trig().getAttribute("aria-describedby")).toBe("s-help");
  await openByKey();
  await expect(page().getByRole("listbox", { name: "Animal" })).toBeVisible();
});

test("SELECT-006 sections keep naming and cross-section picking", async () => {
  await mountSel(inForm(sel({ list: SECTIONED })));
  await ready();
  await openByKey();
  await expect(page().getByRole("group", { name: "Mammals" })).toBeVisible();
  await expect(page().getByRole("group", { name: "Birds" })).toBeVisible();
  expect(await page().locator("#s-popup [role=group] [role=option]").count()).toBe(4);
  await page().keyboard.press("End");
  await expectActive("eel");
  await page().keyboard.press("Enter");
  await expectClosed();
  expect(await valueOf()).toBe("eel");
  await trig().focus();
  await page().keyboard.type("c");
  expect(await valueOf()).toBe("cat");
  expect(await page().evaluate(() => document.querySelectorAll("#s-input optgroup").length)).toBe(0);
});

test("SELECT-006 disabled items are inert in the popup, typeahead and stepping", async () => {
  await mountSel(inForm(sel({ list: SECTIONED })), { all: { options: { disabledKeys: ["dog"], defaultValue: "cat" } } });
  await ready();
  await openByKey();
  await expectActive("cat");
  await page().keyboard.press("ArrowDown");
  await expectActive("eel");
  await pointerPress(page(), opt("dog"));
  await pointerPress(page(), opt("owl"));
  expect(await isOpen()).toBe(true);
  expect(await typesOf()).not.toContain("ui-value-request");
  await page().keyboard.press("Escape");
  await expectClosed();
  await trig().focus();
  await page().keyboard.type("d");
  await suite.advance(1100);
  await page().keyboard.type("o");
  await suite.advance(1100);
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("eel");
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual(["eel"]);
});

test("SELECT-006 a selected key that becomes disabled stays selected", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await setOptions("s", { disabledKeys: ["dog"] });
  await expect(valueText()).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
  expect(await valueOf()).toBe("dog");
  await openByKey();
  expect(await selectedKeys()).toEqual(["dog"]);
  expect(await opt("dog").getAttribute("aria-disabled")).toBe("true");
});

test("SELECT-006 an empty collection cannot be opened", async () => {
  await mountSel(inForm(sel({ list: "" })));
  await ready();
  await pointerPress(page(), trig());
  await suite.advance(50);
  await onTrigger("s", "ArrowDown", "Enter");
  await host().evaluate((el) => el.show());
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect(await logOf()).toEqual([]);
  expect(await trig().getAttribute("aria-expanded")).toBe("false");
});

test("SELECT-006 allowsEmptyCollection opens and shows the empty state", async () => {
  await mountSel(inForm(sel({ list: '<div data-ui-part="empty" id="s-empty" hidden>No animals.</div>', host: "allows-empty-collection" })));
  await ready();
  await expect(page().locator("#s-empty")).toBeHidden();
  await onTrigger("s", "ArrowDown");
  await expectOpen();
  await expect(page().locator("#s-empty")).toBeVisible();
  await expectActive("s-list");
  await page().keyboard.press("Escape");
  await expectClosed();
});

test("SELECT-006 a collection that empties while open stays open", async () => {
  await mountSel(inForm(sel({ list: `${items()}<div data-ui-part="empty" id="s-empty" hidden>No animals.</div>` })));
  await ready();
  await openByKey();
  await host().evaluate((el) => { for (const node of el.querySelectorAll('[data-ui-part="item"]')) node.remove(); });
  await expect(page().locator("#s-empty")).toBeVisible();
  expect(await isOpen()).toBe(true);
  expect(await typesOf()).not.toContain("ui-value-request");
});

test("SELECT-006 an unknown selected key is preserved and submitted", async () => {
  await mountSel(inForm(sel()), { all: { options: { defaultValue: "zzz" } } });
  await ready();
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual(["zzz"]);
  expect(await rootState()).not.toContain("empty");
  expect(await stateOf("#s-trigger [data-ui-part='value']")).toBe("empty");
  expect(await valueOf()).toBe("zzz");
  expect(await page().evaluate(() => [...document.getElementById("s-input").options].map((o) => o.value))).toContain("zzz");
});

test("SELECT-006 a late-loaded selected item resolves its label", async () => {
  await mountSel(inForm(sel()), { all: { options: { defaultValue: "zzz" } } });
  await ready();
  await host().evaluate((el) => el.querySelector('[data-ui-part="listbox"]').insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="zzz">Zebra</div>'));
  await expect(valueText()).toHaveText("Zebra");
  expect(await logOf()).toEqual([]);
  expect(await page().evaluate(() => [...document.getElementById("s-input").options].map((o) => o.text))).toContain("Zebra");
  expect(await submitted()).toEqual(["zzz"]);
});

test("SELECT-006 removing the selected item keeps the value", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await host().evaluate((el) => { el.__dog = el.querySelector('[data-ui-key="dog"]'); el.__dog.remove(); });
  await expect(valueText()).toHaveText("Select an item");
  expect(await submitted()).toEqual(["dog"]);
  expect(await valueOf()).toBe("dog");
  await host().evaluate((el) => el.querySelector('[data-ui-part="listbox"]').append(el.__dog));
  await expect(valueText()).toHaveText("Dog");
});

test("SELECT-006 removing the focused item recovers focus", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await opt("dog").focus();
  await host().evaluate((el) => el.querySelector('[data-ui-key="dog"]').remove());
  await expectActive("owl");
  expect(await typesOf()).not.toContain("ui-value-request");
  expect(await valueOf()).toBe(null);
});

test("SELECT-006 generated ids are unique and restored", async () => {
  await mountSel(inForm(sel({ id: "a", popupId: null }) + sel({ id: "b", popupId: null, name: "other" })));
  await ready("a");
  await ready("b");
  const ids = await page().evaluate(() => [...document.querySelectorAll("[data-ui-part='value'], [data-ui-part='popup']")].map((el) => el.id));
  expect(ids.every(Boolean)).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
  await suite.mount(`<div id="d">${sel({ id: "x", tag: "div", popupId: null }).replace(/^<div id="x"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`);
  const before = await page().evaluate(async (url) => {
    const { attachSelect } = await import(url);
    const root = document.getElementById("d");
    window.__handle = attachSelect(root, {});
    return [...root.querySelectorAll("[data-ui-part='value'], [data-ui-part='popup']")].map((el) => el.id);
  }, BEHAVIOUR);
  expect(before.every(Boolean)).toBe(true);
  const after = await page().evaluate(() => {
    window.__handle.destroy();
    return [...document.querySelectorAll("#d [data-ui-part='value'], #d [data-ui-part='popup']")].map((el) => el.id);
  });
  expect(after).toEqual(["", ""]);
});

// ---------------------------------------------------------------------------
// SELECT-007 FormData exactness
// ---------------------------------------------------------------------------

const COUNTRIES = [["us", "United States"], ["ca", "Canada"]];

test("SELECT-007 the key is submitted, not the label", async () => {
  await mountSel(inForm(sel({ list: items(COUNTRIES) })));
  await ready();
  await pickByKeys("s", "us");
  await expect(valueText()).toHaveText("United States");
  expect(await submitted()).toEqual(["us"]);
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "us", reason: "keyboard" }]);
});

test("SELECT-007 one form representation, no double submission", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  expect(await page().evaluate(() => [...document.getElementById("f").elements].filter((el) => el.name === "animal").length)).toBe(1);
  expect(await submitted()).toEqual(["dog"]);
  expect(await page().evaluate(() => document.querySelectorAll("#s-trigger[name], #s-list[name], #s[name='x']").length)).toBe(0);
  expect(await page().evaluate(() => document.getElementById("s-trigger").hasAttribute("name"))).toBe(false);
});

test("SELECT-007 multiple submits repeated entries in option order", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  await opt("owl").focus();
  await page().keyboard.press("Enter");
  await opt("cat").focus();
  await page().keyboard.press("Enter");
  expect(await submitted()).toEqual(["cat", "owl"]);
  expect(await valueOf()).toEqual(["cat", "owl"]);
});

test("SELECT-007 empty submission rules", async () => {
  await mountSel(inForm(sel({ id: "a", name: "one" }) + multi({ id: "b", name: "many" })));
  await ready("a");
  expect(await submitted("one")).toEqual([""]);
  expect(await submitted("many")).toEqual([]);
});

test("SELECT-007 disabled controls and the first-legend exception", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a", host: 'default-value="cat" disabled' }) + `<fieldset disabled>${sel({ id: "b", name: "b", host: 'default-value="cat"' })}</fieldset>` + `<fieldset disabled><legend>${sel({ id: "c", name: "c", host: 'default-value="cat"' })}</legend></fieldset>`));
  await ready("a");
  expect(await submitted("a")).toEqual([]);
  expect(await submitted("b")).toEqual([]);
  expect(await submitted("c")).toEqual(["cat"]);
});

test("SELECT-007 external form association through the form attribute", async () => {
  await mountSel(`<form id="f"><button type="submit">Save</button></form><form id="other">${sel({ host: 'default-value="cat" form="f"' })}</form>`);
  await ready();
  expect(await submitted("animal", "f")).toEqual(["cat"]);
  expect(await submitted("animal", "other")).toEqual([]);
  expect(await page().evaluate(() => document.getElementById("s-input").form?.id)).toBe("f");
});

test("SELECT-007 no name, no entry", async () => {
  await mountSel(inForm(sel({ name: null, host: 'default-value="cat"' })));
  await ready();
  expect(await entries()).toEqual([]);
  await pickByKeys("s", "dog");
  await expect(valueText()).toHaveText("Dog");
});

test("SELECT-007 look-alike keys stay distinct and numbers are strings", async () => {
  const list = items([["1", "One"], ["01", "Zero one"], ["1.0", "One point zero"]]);
  await mountSel(inForm(sel({ list })));
  await ready();
  for (const key of ["1", "01", "1.0"]) {
    await pickByKeys("s", key);
    await expectClosed();
    expect(await submitted()).toEqual([key]);
  }
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual(["1", "01", "1.0"]);
  await mountSel(inForm(sel({ list })), { all: { options: { defaultValue: 1 } } });
  await ready();
  await expect(valueText()).toHaveText("One");
  expect(await submitted()).toEqual(["1"]);
});

test("SELECT-007 special characters submit exactly", async () => {
  const key = "a&b=c +%é";
  await mountSel(inForm(sel({ list: items([[key, "Odd"]]) })));
  await ready();
  await pickByKeys("s", key);
  expect(await submitted()).toEqual([key]);
});

test("SELECT-007 unresolved selected keys are submitted", async () => {
  await mountSel(inForm(sel({ id: "a", name: "one" }) + multi({ id: "b", name: "many" })), {
    per: { a: { options: { defaultValue: "zzz" } }, b: { options: { defaultValue: ["zzz", "dog"] } } },
  });
  await ready("a");
  expect(await submitted("one")).toEqual(["zzz"]);
  expect(await submitted("many")).toEqual(["dog", "zzz"]);
});

test("SELECT-007 FormData is current when the change event fires", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  expect(await host().evaluate((el) => el.__formAtChange)).toEqual([["animal", "dog"]]);
});

test("SELECT-007 large collections keep one correct representation", async () => {
  const many = (n) => items(Array.from({ length: n }, (_, i) => [`k${i}`, `Item ${i}`]));
  await mountSel(inForm(sel({ list: many(301), host: "required" })), { all: { options: { defaultValue: "k5" } } });
  await ready();
  const optionsOf = () => page().evaluate(() => [...document.getElementById("s-input").options].map((o) => o.value));
  expect(await optionsOf()).toEqual(["", "k5"]);
  expect(await submitted()).toEqual(["k5"]);
  expect(await page().evaluate(() => document.getElementById("s-input").validity.valid)).toBe(true);
  await pickByKeys("s", "k7");
  expect(await optionsOf()).toEqual(["", "k7"]);
  expect(await submitted()).toEqual(["k7"]);
  await page().locator("#reset-button").click();
  await expect(valueText()).toHaveText("Item 5");
  expect(await optionsOf()).toEqual(["", "k5"]);
  expect(await page().evaluate(() => document.getElementById("s-input").validity.valid)).toBe(true);
  await mountSel(inForm(sel({ list: many(301), host: "required" })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("s-input").validity.valueMissing)).toBe(true);
  await mountSel(inForm(sel({ list: many(300) })));
  await ready();
  expect((await optionsOf()).length).toBe(301);
});

test("SELECT-007 a refused request leaves FormData unchanged", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  expect(await submitted()).toEqual(["cat"]);
});

// ---------------------------------------------------------------------------
// SELECT-008 required, validation, server errors, disabled and reset
// ---------------------------------------------------------------------------

const UI_FORM = "/build/elements/form.js";
const useUiForm = () => page().evaluate(async (url) => { await import(url); }, UI_FORM);
const errorPart = (id = "s") => page().locator(`#${id}-error`);
const clickSave = () => page().locator("#save-button").click();
const validityOf = (id = "s") => page().evaluate((i) => {
  const v = document.getElementById(`${i}-input`).validity;
  return { valueMissing: v.valueMissing, customError: v.customError, valid: v.valid };
}, id);

test("SELECT-008 required single blocks submission and focuses the trigger", async () => {
  await mountSel(inForm(sel({ host: "required" })));
  await ready();
  await clickSave();
  expect(await submits()).toBe(0);
  expect((await validityOf()).valueMissing).toBe(true);
  await expect(errorPart()).toBeVisible();
  expect(((await errorPart().textContent()) ?? "").trim()).not.toBe("");
  expect(await rootState()).toContain("invalid");
  expect(await trig().getAttribute("aria-describedby")).toBe("s-help s-error");
  await expectActive("s-trigger");
});

test("SELECT-008 choosing a value clears the error", async () => {
  await mountSel(inForm(sel({ host: "required" })));
  await ready();
  await clickSave();
  await expect(errorPart()).toBeVisible();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(errorPart()).toBeHidden();
  expect(await rootState()).not.toContain("invalid");
  await clickSave();
  expect(await submits()).toBe(1);
});

test("SELECT-008 required multiple", async () => {
  await mountSel(inForm(multi({ host: "required" })));
  await ready();
  await clickSave();
  expect(await submits()).toBe(0);
  expect((await validityOf()).valueMissing).toBe(true);
  await openByKey();
  await page().keyboard.press("Enter");
  await page().keyboard.press("Escape");
  await expectClosed();
  expect((await validityOf()).valid).toBe(true);
  await clickSave();
  expect(await submits()).toBe(1);
});

test("SELECT-008 required in aria mode never blocks", async () => {
  await mountSel(inForm(sel({ host: 'required validation-behavior="aria"' })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("s-input").required)).toBe(false);
  await clickSave();
  expect(await submits()).toBe(1);
  expect(await submitted()).toEqual([""]);
  expect(await page().locator("#s-list").getAttribute("aria-required")).toBe("true");
});

test("SELECT-008 custom validation in native mode", async () => {
  await mountSel(inForm(sel()), { all: { validate: "noOwl" } });
  await ready();
  await pickByKeys("s", "owl");
  await expectClosed();
  await expect(errorPart()).toBeVisible();
  await expect(errorPart()).toHaveText("No owls.");
  expect((await validityOf()).customError).toBe(true);
  await clickSave();
  expect(await submits()).toBe(0);
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(errorPart()).toBeHidden();
  expect((await validityOf()).valid).toBe(true);
});

test("SELECT-008 custom validation in aria mode", async () => {
  await mountSel(inForm(sel({ host: 'validation-behavior="aria"' })), { all: { validate: "noOwl" } });
  await ready();
  await pickByKeys("s", "owl");
  await expect(errorPart()).toHaveText("No owls.");
  await clickSave();
  expect(await submits()).toBe(1);
});

test("SELECT-008 validate sees only non-empty values", async () => {
  await mountSel(inForm(sel({ id: "a", name: "one" }) + multi({ id: "b", name: "many" })), { all: { validate: "record" } });
  await ready("a");
  expect(await callsOf()).toEqual([]);
  await pickByKeys("a", "owl");
  await expectClosed("a");
  await openByKey("b");
  await page().keyboard.press("Enter");
  await opt("dog", "b").focus();
  await page().keyboard.press("Enter");
  const calls = await callsOf();
  expect(calls).toContain("owl");
  expect(calls).toContainEqual(["cat", "dog"]);
  expect(calls.every((call) => call !== null && call !== "" && !(Array.isArray(call) && call.length === 0))).toBe(true);
});

test("SELECT-008 the controlled invalid state", async () => {
  for (const behaviour of ["native", "aria"]) {
    await mountSel(inForm(sel({ host: `validation-behavior="${behaviour}"` })), { all: { options: { invalid: true } } });
    await ready();
    expect(await rootState()).toContain("invalid");
    expect(await page().locator("#s-list").getAttribute("aria-invalid")).toBe("true");
    await setOptions("s", { invalid: false });
    await expect.poll(() => rootState()).not.toContain("invalid");
    expect(await page().locator("#s-list").getAttribute("aria-invalid")).toBe(null);
    await setOptions("s", { invalid: undefined });
    expect(await rootState()).not.toContain("invalid");
  }
});

test("SELECT-008 server errors through ui-form", async () => {
  await useUiForm();
  const errors = { animal: "Taken" };
  await mountSel(inUiForm(sel()), { form: { validationErrors: errors } });
  await ready();
  await expect(errorPart()).toBeVisible();
  await expect(errorPart()).toHaveText("Taken");
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(errorPart()).toBeHidden();
  await page().locator("#uf").evaluate((el, e) => { el.options = { validationErrors: { ...e } }; }, errors);
  await expect(errorPart()).toBeVisible();
  await mountSel(inUiForm(sel()), { form: { validationErrors: errors }, all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(errorPart()).toBeVisible();
});

test("SELECT-008 a disabled required select does not validate", async () => {
  await mountSel(inForm(sel({ host: "required disabled" })));
  await ready();
  await clickSave();
  expect(await submits()).toBe(1);
  expect(await entries()).toEqual([]);
});

test("SELECT-008 validation through external form association", async () => {
  await mountSel(`<form id="f"><button type="submit" id="save-button">Save</button></form><div>${sel({ host: 'required form="f"' })}</div>`);
  await ready();
  await clickSave();
  expect(await submits()).toBe(0);
  expect((await validityOf()).valueMissing).toBe(true);
  await expectActive("s-trigger");
});

test("SELECT-008 reset clears the displayed error", async () => {
  await mountSel(inForm(sel({ host: "required" })));
  await ready();
  await clickSave();
  await expect(errorPart()).toBeVisible();
  await page().locator("#reset-button").click();
  await expect(errorPart()).toBeHidden();
  await expect.poll(() => rootState()).not.toContain("invalid");
});

test("SELECT-008 validation behaviour precedence", async () => {
  await useUiForm();
  const requiredOf = () => page().evaluate(() => document.getElementById("s-input").required);
  await mountSel(inForm(sel({ host: "required" })));
  await ready();
  expect(await requiredOf()).toBe(true);
  await mountSel(inUiForm(sel({ host: "required" }), { hostAttrs: 'validation-behavior="aria"' }));
  await ready();
  expect(await requiredOf()).toBe(false);
  await mountSel(inUiForm(sel({ host: 'required data-ui-validation-behavior="native"' }), { hostAttrs: 'validation-behavior="aria"' }));
  await ready();
  expect(await requiredOf()).toBe(true);
  await mountSel(inUiForm(sel({ host: 'required data-ui-validation-behavior="aria"' }), { hostAttrs: 'validation-behavior="native"' }), { all: { options: { validationBehavior: "native" } } });
  await ready();
  expect(await requiredOf()).toBe(true);
});

test("SELECT-008 describedby merges host and field tokens", async () => {
  await mountSel(inForm(`<span id="hint">Hint</span>${sel({ host: "required", trigger: 'aria-describedby="hint"' })}`));
  await ready();
  expect(await trig().getAttribute("aria-describedby")).toBe("hint s-help");
  await clickSave();
  await expect(errorPart()).toBeVisible();
  expect(await trig().getAttribute("aria-describedby")).toBe("hint s-help s-error");
  await pickByKeys("s", "cat");
  await expectClosed();
  await expect(errorPart()).toBeHidden();
  expect(await trig().getAttribute("aria-describedby")).toBe("hint s-help");
});

test("SELECT-008 dirty follows the baseline", async () => {
  await mountSel(inForm(sel({ host: 'default-value="cat"' })));
  await ready();
  expect(await rootState()).not.toContain("dirty");
  await pickByKeys("s", "dog");
  await expectClosed();
  expect(await rootState()).toContain("dirty");
  await page().locator("#reset-button").click();
  await expect.poll(() => rootState()).not.toContain("dirty");
});

test("SELECT-008 the first invalid select receives focus", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a", host: "required" }) + sel({ id: "b", name: "b", host: "required" })));
  await ready("a");
  await clickSave();
  await expectActive("a-trigger");
});

// ---------------------------------------------------------------------------
// SELECT-009 focus, dismissal and restoration
// ---------------------------------------------------------------------------

const BETWEEN = (select) => inForm(`<input id="before" aria-label="Before">${select}<input id="after" aria-label="After">`);

test("SELECT-009 Escape closes and restores focus", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await page().keyboard.press("Escape");
  await expectClosed();
  await expectActive("s-trigger");
});

test("SELECT-009 an outside press on the page restores focus", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await pointerPressAt(page(), 1200, 700);
  await expectClosed();
  await expectActive("s-trigger");
});

test("SELECT-009 an outside press keeps the destination's focus", async () => {
  await mountSel(inForm(`<input id="other" aria-label="Other">${sel()}`));
  await ready();
  await openByKey();
  await pointerPress(page(), page().locator("#other"));
  await expectClosed();
  await expectActive("other");
});

test("SELECT-009 Tab and Shift+Tab leave from the trigger", async () => {
  await mountSel(BETWEEN(sel()));
  await ready();
  await openByKey();
  await page().keyboard.press("Tab");
  await expectClosed();
  await expectActive("after");
  await openByKey();
  await page().keyboard.press("Shift+Tab");
  await expectClosed();
  await expectActive("before");
});

test("SELECT-009 picking restores focus to the trigger", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expectActive("s-trigger");
  await pointerPress(page(), trig());
  await expectOpen();
  await pointerPress(page(), opt("owl"));
  await expectClosed();
  await expectActive("s-trigger");
});

test("SELECT-009 multiple keeps focus in the popup", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  expect(await isOpen()).toBe(true);
  await expectActive("dog");
});

test("SELECT-009 disabling an open select closes it safely", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await setOptions("s", { disabled: true });
  await expectClosed();
  expect(await active()).not.toBe("s-trigger");
  expect(await trig().isDisabled()).toBe(true);
});

test("SELECT-009 focus on open lands as the contract says", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await expectActive("cat");
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  await expectActive("eel");
  await page().keyboard.press("Escape");
  await mountSel(inForm(sel({ host: 'default-value="owl"' })));
  await ready();
  await openByKey();
  await expectActive("owl");
  await mountSel(inForm(sel({ list: '<div data-ui-part="empty" hidden>None</div>', host: "allows-empty-collection" })));
  await ready();
  await openByKey();
  await expectActive("s-list");
});

test("SELECT-009 removal while open leaves focus and the page clean", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await suite.unmount();
  expect(await page().evaluate(() => document.querySelectorAll("[aria-hidden]").length)).toBe(0);
  expect(await page().evaluate(() => document.documentElement.getAttribute("style"))).toBe(null);
  expect(await page().evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
});

// ---------------------------------------------------------------------------
// SELECT-010 open intent versus actual visibility
// ---------------------------------------------------------------------------

test("SELECT-010 controlled open request and acceptance", async () => {
  await mountSel(inForm(sel()), { all: { options: { open: false } } });
  await ready();
  await pointerPress(page(), trig());
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "trigger"]]);
  await setOptions("s", { open: true });
  await expectOpen();
  expect((await detailsOf("ui-open-change"))).toEqual([{ open: true }]);
});

test("SELECT-010 a refused open request leaves the popup closed", async () => {
  await mountSel(inForm(sel()), { all: { options: { open: false } } });
  await ready();
  await onTrigger("s", "Enter");
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect(await detailsOf("ui-open-change")).toEqual([]);
  expect(await trig().getAttribute("aria-expanded")).toBe("false");
});

test("SELECT-010 native dismissal cannot be undone by stale open intent", async () => {
  await mountSel(inForm(sel()), { all: { options: { open: true } } });
  await ready();
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect((await detailsOf("ui-open-change")).map((d) => d.open)).toEqual([true, false]);
  await setOptions("s", { open: true });
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  await setOptions("s", { open: false });
  await setOptions("s", { open: true });
  await expectOpen();
});

test("SELECT-010 outside-press dismissal is not reopened by stale intent", async () => {
  await mountSel(inForm(sel()), { all: { options: { open: true } } });
  await ready();
  await expectOpen();
  await pointerPressAt(page(), 1200, 700);
  await expectClosed();
  await setOptions("s", { open: true });
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
});

test("SELECT-010 defaultOpen applies once per attachment", async () => {
  await mountSel(inForm(sel({ host: "default-open" })));
  await ready();
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  await setOptions("s", { placeholder: "x" });
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  await host().evaluate((el) => { const parent = el.parentElement; el.remove(); parent.append(el); });
  await expectOpen();
});

test("SELECT-010 commands follow the open protocol", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await host().evaluate((el) => el.show());
  await expectOpen();
  await host().evaluate((el) => el.hide());
  await expectClosed();
  await host().evaluate((el) => el.toggle());
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "command"], [false, "command"], [true, "command"]]);
  await mountSel(inForm(sel()), { all: { options: { open: false } } });
  await ready();
  await host().evaluate((el) => el.show());
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect((await detailsOf("ui-open-request")).map((d) => [d.value, d.reason])).toEqual([[true, "command"]]);
  await mountSel(inForm(sel({ host: "disabled" })));
  await ready();
  await host().evaluate((el) => el.show());
  await suite.advance(50);
  expect(await logOf()).toEqual([]);
});

test("SELECT-010 vetoes emit no open request", async () => {
  await mountSel(inForm(sel({ list: "" })));
  await ready();
  await host().evaluate((el) => el.show());
  await suite.advance(50);
  expect(await logOf()).toEqual([]);
  await mountSel(inForm(sel({ list: "", host: "allows-empty-collection" })));
  await ready();
  await host().evaluate((el) => el.show());
  await expectOpen();
  expect((await detailsOf("ui-open-request")).map((d) => d.value)).toEqual([true]);
});

test("SELECT-010 ui-open-change reports actual changes only", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await clearLog();
  await host().evaluate((el) => { el.hide(); el.show(); });
  await suite.advance(50);
  await flushTask();
  expect(await isOpen()).toBe(true);
  expect(await detailsOf("ui-open-change")).toEqual([]);
});

// ---------------------------------------------------------------------------
// SELECT-011 multiple display, order and duplicates
// ---------------------------------------------------------------------------

for (const [count, text] of [[1, "Cat"], [2, "Cat and Dog"], [3, "Cat, Dog, and Owl"], [4, "Cat, Dog, Owl, and Eel"]]) {
  test(`SELECT-011 selected labels are list-formatted (${count})`, async () => {
    await mountSel(inForm(multi({ host: 'lang="en"' })), { all: { options: { defaultValue: ["cat", "dog", "owl", "eel"].slice(0, count) } } });
    await ready();
    await expect(valueText()).toHaveText(text);
  });
}

test("SELECT-011 the list format follows the locale", async () => {
  await mountSel(inForm(multi({ id: "a", host: 'lang="de"' }) + multi({ id: "b", name: "b", host: 'lang="fr"' })), { all: { options: { defaultValue: ["cat", "dog"] } } });
  await ready("a");
  await expect(valueText("a")).toHaveText("Cat und Dog");
  await expect(valueText("b")).toHaveText("Cat et Dog");
});

test("SELECT-011 host order is kept for display, duplicates dropped", async () => {
  await mountSel(inForm(multi()), { all: { options: { value: ["owl", "cat", "owl"] } } });
  await ready();
  await expect(valueText()).toHaveText("Owl and Cat");
  expect(await submitted()).toEqual(["cat", "owl"]);
  expect(await valueOf()).toEqual(["owl", "cat"]);
});

test("SELECT-011 requests are in collection order without duplicates", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  for (const key of ["owl", "cat", "owl", "owl"]) {
    await opt(key).focus();
    await page().keyboard.press("Enter");
  }
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([["owl"], ["cat", "owl"], ["cat"], ["cat", "owl"]]);
});

test("SELECT-011 host updates reorder display silently", async () => {
  await mountSel(inForm(multi()), { all: { options: { value: ["dog", "cat"] } } });
  await ready();
  await expect(valueText()).toHaveText("Dog and Cat");
  await setOptions("s", { value: ["cat", "dog"] });
  await expect(valueText()).toHaveText("Cat and Dog");
  expect(await logOf()).toEqual([]);
});

test("SELECT-011 unresolved keys keep identity and drop out of the text", async () => {
  await mountSel(inForm(multi()), { all: { options: { defaultValue: ["cat", "zzz", "owl"] } } });
  await ready();
  await expect(valueText()).toHaveText("Cat and Owl");
  expect(await submitted()).toEqual(["cat", "owl", "zzz"]);
  await openByKey();
  await opt("dog").focus();
  await page().keyboard.press("Enter");
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([["cat", "dog", "owl", "zzz"]]);
});

// ---------------------------------------------------------------------------
// SELECT-012 attachment, upgrade, options and structure
// ---------------------------------------------------------------------------

/** A direct-attachment root: a plain div carrying the same parts as `sel()`. */
const dirRoot = (id = "x", extra = {}) =>
  `<div id="${id}-root">${sel({ id, tag: "div", ...extra }).replace(/^<div id="[^"]*"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`;
const attachDirect = (id = "x", options = {}) =>
  page().evaluate(async ({ url, id, options }) => {
    const { attachSelect } = await import(url);
    const events = [];
    window.__events = events;
    window.__handle = attachSelect(document.getElementById(`${id}-root`), {
      ...options,
      onValueRequest: (r) => { events.push(["request", r.value, r.reason]); },
      onValueChange: (c) => { events.push(["change", c.value, c.reason]); },
      onOpenRequest: (r) => { events.push(["open-request", r.value, r.reason]); },
      onOpenChange: (open) => { events.push(["open-change", open]); },
    });
  }, { url: BEHAVIOUR, id, options });

test("SELECT-012 options assigned before upgrade are recovered", async () => {
  await suite.mount(inForm(sel({ tag: "ui-select-probe" })), (fixture) =>
    fixture.evaluate((root) => { root.querySelector("ui-select-probe").options = { defaultValue: "dog" }; }));
  await page().evaluate(() => {
    const Production = customElements.get("ui-select");
    customElements.define("ui-select-probe", class extends Production {});
  });
  await ready();
  await expect(valueText()).toHaveText("Dog");
  expect(await submitted()).toEqual(["dog"]);
});

test("SELECT-012 late required parts attach without error", async () => {
  await mountSel(inForm(sel({ list: items() }).replace(/<div id="s-list"[^>]*>[\s\S]*<\/div><\/div><select/, "</div><select")));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => {
    el.querySelector('[data-ui-part="popup"]').innerHTML = '<div data-ui-part="listbox"><div data-ui-part="item" data-ui-key="cat">Cat</div></div>';
  });
  await ready();
  expect(await logOf()).toEqual([]);
});

test("SELECT-012 a complete options snapshot reverts omitted fields", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await host().evaluate((el) => { el.options = { placeholder: "x", disabled: true }; });
  await expect(valueText()).toHaveText("x");
  expect(await trig().isDisabled()).toBe(true);
  await host().evaluate((el) => { el.options = {}; });
  await expect(valueText()).toHaveText("Select an item");
  expect(await trig().isDisabled()).toBe(false);
});

test("SELECT-012 attribute and option precedence", async () => {
  await mountSel(inForm(sel({ host: 'placeholder="Attr" selection-mode="bogus"' })), { all: { options: { placeholder: "Opt" } } });
  await ready();
  await expect(valueText()).toHaveText("Opt");
  expect(await host().evaluate((el) => el.hasAttribute("selection-mode"))).toBe(true);
  expect(await page().evaluate(() => document.getElementById("s-input").multiple)).toBe(false);
  await host().evaluate((el) => el.setAttribute("placeholder", "New"));
  await expect(valueText()).toHaveText("New");
});

test("SELECT-012 synchronous and batched reconciliation", async () => {
  await mountSel(inForm(sel()));
  await ready();
  const after = await host().evaluate((el) => {
    el.querySelector('[data-ui-part="listbox"]').insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="fox">Fox</div>');
    el.refresh();
    return [...el.querySelector("select").options].map((o) => o.value);
  });
  expect(after).toContain("fox");
  await host().evaluate((el) => el.querySelector('[data-ui-part="listbox"]').insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="gnu">Gnu</div>'));
  await expect.poll(() => page().evaluate(() => [...document.getElementById("s-input").options].map((o) => o.value))).toContain("gnu");
});

test("SELECT-012 invalid collection input is reported and recovered", async () => {
  await mountSel(inForm(sel({ list: items() + item(["cat", "Again"]) })));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/duplicate/i)).length).toBeGreaterThan(0);
  await host().evaluate((el) => el.querySelector('[data-ui-key="cat"]:last-of-type').remove());
  await ready();
  await mountSel(inForm(sel({ list: items() + '<div data-ui-part="item">No key</div>' })));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/data-ui-key/)).length).toBeGreaterThan(0);
});

test("SELECT-012 structural violations are reported", async () => {
  const cases = [
    [sel().replace('<div id="s-list" data-ui-part="listbox"', '<ui-listbox id="s-list" data-ui-part="listbox"').replace("</div></div><select", "</ui-listbox></div><select"), /plain element/],
    [sel().replace(/<span data-ui-part="value"[^>]*><\/span><\/button>/, '</button><span data-ui-part="value"></span>'), /inside the trigger/],
    [sel({ list: `${items()}<a data-ui-part="item" data-ui-key="lnk" href="#x">Link</a>` }), /links/],
    [sel({ list: `${items()}<div data-ui-part="item" data-ui-key="btn"><button type="button">Inner</button></div>` }), /interactive/i],
  ];
  for (const [markup, pattern] of cases) {
    await mountSel(inForm(markup));
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    expect((await suite.consumeBrowserErrors(pattern)).length).toBeGreaterThan(0);
  }
});

test("SELECT-012 replacing a required part reattaches and keeps the value", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await host().evaluate((el) => {
    const popup = el.querySelector('[data-ui-part="popup"]');
    const fresh = document.createElement("div");
    fresh.id = "s-popup";
    fresh.setAttribute("data-ui-part", "popup");
    fresh.innerHTML = '<div data-ui-part="listbox"><div data-ui-part="item" data-ui-key="cat">Cat</div><div data-ui-part="item" data-ui-key="dog">Dog</div></div>';
    popup.replaceWith(fresh);
  });
  await expect.poll(() => host().getAttribute("data-ui-ready")).toBe("true");
  await expect(valueText()).toHaveText("Dog");
  expect(await isOpen()).toBe(false);
  expect(await submitted()).toEqual(["dog"]);
});

test("SELECT-012 changing the selection mode renormalises", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await setOptions("s", { selectionMode: "multiple" });
  await expect(valueText()).toHaveText("Dog");
  expect(await valueOf()).toEqual(["dog"]);
  expect(await page().evaluate(() => document.getElementById("s-input").multiple)).toBe(true);
  expect(await logOf()).toEqual([]);
  await setOptions("s", { selectionMode: "single" });
  expect(await valueOf()).toBe("dog");
});

test("SELECT-012 a refused snapshot keeps the previous one", async () => {
  await mountSel(inForm(sel()));
  await ready();
  const outcome = await host().evaluate((el) => {
    try { el.options = { popover: { bogus: 1 } }; return "accepted"; } catch (error) { return error.name; }
  });
  expect(outcome).toBe("TypeError");
  await host().evaluate((el) => el.show());
  await expectOpen();
});

test("SELECT-012 direct attachment guards and idempotence", async () => {
  await suite.mount(dirRoot());
  const outcomes = await page().evaluate(async (url) => {
    const { attachSelect } = await import(url);
    const root = document.getElementById("x-root");
    const detached = root.cloneNode(true);
    const messages = [];
    try { attachSelect(detached, {}); } catch (error) { messages.push(error.message); }
    const handle = attachSelect(root, {});
    try { attachSelect(root, {}); } catch (error) { messages.push(error.message); }
    handle.update({}); handle.update({}); handle.refresh(); handle.refresh(); handle.destroy(); handle.destroy();
    return messages;
  }, BEHAVIOUR);
  expect(outcomes[0]).toMatch(/connected/);
  expect(outcomes[1]).toMatch(/already attached/);
});

test("SELECT-012 update, refresh and reconnect add no requests", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await setOptions("s", { placeholder: "x" });
  await host().evaluate((el) => { el.refresh(); const parent = el.parentElement; el.remove(); parent.append(el); });
  await ready();
  expect(await detailsOf("ui-value-request")).toHaveLength(1);
  expect(await detailsOf("ui-value-change")).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// SELECT-013 lifecycle, removal and stale work
// ---------------------------------------------------------------------------

const recordLate = () =>
  page().evaluate(() => {
    window.__late = [];
    for (const type of ["ui-value-request", "ui-value-change", "ui-open-request", "ui-open-change", "ui-load-more"]) {
      document.addEventListener(type, () => window.__late.push(type));
    }
  });

test("SELECT-013 removal releases every resource", async () => {
  await mountSel(inForm(sel() + multi({ id: "m", name: "m" })));
  await ready();
  await openByKey();
  await suite.unmount();
  const snapshot = await readResources(page());
  expect(Object.values(snapshot.totals).every((count) => count === 0)).toBe(true);
  expect(snapshot.detail).toEqual({});
});

test("SELECT-013 reconnect preserves the uncontrolled value", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await host().evaluate((el) => { const parent = el.parentElement; el.remove(); parent.append(el); });
  await ready();
  await expect(valueText()).toHaveText("Dog");
  expect(await isOpen()).toBe(false);
  await page().locator("#reset-button").click();
  await expect(valueText()).toHaveText("Select an item");
});

test("SELECT-013 reconnect of a controlled select uses the host value", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await host().evaluate((el) => { const parent = el.parentElement; el.remove(); parent.append(el); });
  await ready();
  await expect(valueText()).toHaveText("Cat");
});

test("SELECT-013 removal while open leaves no late effects", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  await recordLate();
  await suite.unmount();
  await suite.advance(5000);
  await page().keyboard.press("Escape");
  await pointerPressAt(page(), 1200, 700);
  expect(await page().evaluate(() => window.__late)).toEqual([]);
  expect(await page().evaluate(() => document.querySelectorAll("[aria-hidden]").length)).toBe(0);
  expect(await page().evaluate(() => document.documentElement.getAttribute("style"))).toBe(null);
});

test("SELECT-013 a replacement does not receive stale work", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await host().evaluate((el) => { window.__old = el; });
  await pickByKeys("s", "dog");
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await page().evaluate(() => { try { window.__old.options = { value: "dog" }; } catch { /* a detached element has no attachment */ } });
  await suite.advance(100);
  await expect(valueText()).toHaveText("Cat");
  expect(await logOf()).toEqual([]);
  await pickByKeys("s", "owl");
  expect(await detailsOf("ui-value-request")).toHaveLength(1);
});

test("SELECT-013 no load-more after removal", async () => {
  await mountSel(inForm(sel({ list: `${items()}<div data-ui-part="load-more" id="s-more">Loading</div>` })));
  await ready();
  await openByKey();
  // Wait until the legitimate request has been delivered (the observer reports after the popup is visible).
  await expect.poll(async () => (await detailsOf("ui-load-more")).length).toBeGreaterThan(0);
  for (let settled = 0, last = -1; settled < 2; ) {
    await suite.advance(100);
    await flushTask();
    const count = (await detailsOf("ui-load-more")).length;
    settled = count === last ? settled + 1 : 0;
    last = count;
  }
  await recordLate();
  await suite.unmount();
  await suite.advance(5000);
  expect(await page().evaluate(() => window.__late)).toEqual([]);
});

test("SELECT-013 an obsolete handle cannot mutate a replacement", async () => {
  await suite.mount(inForm(dirRoot()));
  await attachDirect();
  await page().evaluate(() => { window.__first = window.__handle; window.__first.destroy(); });
  await attachDirect();
  const probe = await page().evaluate(() => {
    const first = window.__first;
    first.show();
    first.update({ placeholder: "stale" });
    first.focus();
    first.hide();
    return { value: first.value, open: window.__handle.isOpen, text: document.querySelector("#x-trigger [data-ui-part=value]").textContent };
  });
  expect(probe.open).toBe(false);
  expect(probe.text).toBe("Select an item");
  expect(probe.value).toBe(null);
  await page().evaluate(() => window.__handle.destroy());
});

test("SELECT-013 a form reset after removal does nothing", async () => {
  await mountSel(inForm(sel({ host: 'default-value="cat"' })));
  await ready();
  await recordLate();
  await page().evaluate(() => { window.__form = document.getElementById("f"); document.getElementById("s").remove(); });
  await page().evaluate(() => window.__form.reset());
  await suite.advance(100);
  expect(await page().evaluate(() => window.__late)).toEqual([]);
});

test("SELECT-013 adoption releases and reacquires", async () => {
  await mountSel(inForm(sel({ host: 'default-value="dog"' })));
  await ready();
  await page().evaluate(() => {
    const frame = document.createElement("iframe");
    frame.id = "frame";
    document.getElementById("fixture").append(frame);
    window.__frame = frame;
  });
  await page().evaluate(() => {
    const el = document.getElementById("s");
    const doc = window.__frame.contentDocument;
    doc.body.append(doc.adoptNode(el));
  });
  await expect.poll(() => page().evaluate(() => window.__frame.contentDocument.getElementById("s")?.getAttribute("data-ui-ready"))).toBe("true");
  await page().evaluate(() => {
    const el = window.__frame.contentDocument.getElementById("s");
    document.getElementById("f").prepend(document.adoptNode(el));
  });
  await ready();
  await expect(valueText()).toHaveText("Dog");
  await pickByKeys("s", "owl");
  await expect(valueText()).toHaveText("Owl");
});

// ---------------------------------------------------------------------------
// SELECT-014 independence and ownership
// ---------------------------------------------------------------------------

test("SELECT-014 two instances are independent", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + sel({ id: "b", name: "b" })));
  await ready("a");
  await pickByKeys("a", "dog");
  await expectClosed("a");
  await openByKey("a");
  await openByKey("b");
  await expectClosed("a");
  await page().keyboard.press("Enter");
  await expectClosed("b");
  expect(await submitted("a")).toEqual(["dog"]);
  expect(await submitted("b")).toEqual(["cat"]);
  expect((await detailsOf("ui-value-request", "a")).length).toBe(1);
  expect((await detailsOf("ui-value-request", "b")).length).toBe(1);
});

test("SELECT-014 a select inside a popover closes independently", async () => {
  await page().evaluate(async () => { await import("/build/elements/popover.js"); });
  await mountSel(`<ui-popover id="pp"><button type="button" id="pp-trigger" data-ui-part="trigger">Menu</button><div id="pp-popup" data-ui-part="popup" aria-label="Menu">${sel()}</div></ui-popover>`);
  await ready();
  await onTrigger("pp", "Enter");
  await expect.poll(() => page().locator("#pp-popup").evaluate((el) => el.matches(":popover-open"))).toBe(true);
  await trig().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await page().locator("#pp-popup").evaluate((el) => el.matches(":popover-open"))).toBe(true);
  await trig().focus();
  await page().keyboard.press("Escape");
  await expect.poll(() => page().locator("#pp-popup").evaluate((el) => el.matches(":popover-open"))).toBe(false);
});

test("SELECT-014 ui-form leaves the select to its own field", async () => {
  await useUiForm();
  await mountSel(inUiForm(sel({ host: "required" })));
  await ready();
  await clickSave();
  await expect(errorPart()).toBeVisible();
  expect(await submits()).toBe(0);
});

test("SELECT-014 destroy keeps later host writes", async () => {
  await suite.mount(inForm(dirRoot()));
  await attachDirect();
  await page().evaluate(() => {
    document.getElementById("x-popup").id = "hostpop";
    document.getElementById("x-input").setAttribute("name", "renamed");
    document.getElementById("x-trigger").setAttribute("aria-describedby", "extra");
    document.getElementById("x-trigger").setAttribute("aria-labelledby", "mine");
    window.__handle.destroy();
  });
  const left = await page().evaluate(() => ({
    popup: document.querySelector('[data-ui-part="popup"]').id,
    name: document.getElementById("x-input").getAttribute("name"),
    describedby: document.getElementById("x-trigger").getAttribute("aria-describedby"),
    labelledby: document.getElementById("x-trigger").getAttribute("aria-labelledby"),
    expanded: document.getElementById("x-trigger").hasAttribute("aria-expanded"),
    haspopup: document.getElementById("x-trigger").hasAttribute("aria-haspopup"),
  }));
  expect(left).toEqual({ popup: "hostpop", name: "renamed", describedby: "extra", labelledby: "mine", expanded: false, haspopup: false });
});

test("SELECT-014 the three lifetimes restore the root cleanly", async () => {
  await suite.mount(inForm(dirRoot()));
  await page().evaluate(() => document.getElementById("x-root").setAttribute("data-ui-state", "host"));
  await attachDirect();
  const during = await page().evaluate(() => document.getElementById("x-root").getAttribute("data-ui-root"));
  expect(during).toBe("select");
  await page().evaluate(() => window.__handle.destroy());
  const after = await page().evaluate(() => [...document.getElementById("x-root").attributes].map((a) => [a.name, a.value]).filter(([n]) => n !== "id"));
  expect(after).toEqual([["data-ui-state", "host"]]);
  await mountSel(inForm(sel()));
  await ready();
  await suite.unmount();
  expect(await page().evaluate(() => document.getElementById("s"))).toBe(null);
});

test("SELECT-014 same-named item parts do not collide with Select's parts", async () => {
  const rich = ANIMALS.map(([key, text]) => item([key, `<span data-ui-part="label">${text}</span><span data-ui-part="description">About ${text}</span>`])).join("");
  await mountSel(inForm(sel({ list: rich })));
  await ready();
  expect(await trig().getAttribute("aria-labelledby")).toContain("s-label");
  await openByKey();
  expect(await page().locator("#s-popup [data-ui-part=label]").first().getAttribute("id")).toBeTruthy();
  expect(await page().locator("#s-label").getAttribute("id")).toBe("s-label");
  expect(await trig().getAttribute("aria-describedby")).toBe("s-help");
});

test("SELECT-014 identical keys in two instances do not interact", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + sel({ id: "b", name: "b" })));
  await ready("a");
  await pickByKeys("a", "owl");
  await expectClosed("a");
  await expect(valueText("b")).toHaveText("Select an item");
  expect(await selectedKeys("b")).toEqual([]);
  await openByKey("b");
  await expectActive("cat");
  expect(await page().evaluate(() => document.activeElement.closest("ui-select").id)).toBe("b");
  expect(await selectedKeys("a")).toEqual(["owl"]);
});

// ---------------------------------------------------------------------------
// SELECT-015 repeatability
// ---------------------------------------------------------------------------

const FLOWS = {
  async single() {
    await mountSel(inForm(sel()));
    await ready();
    await pickByKeys("s", "dog");
    await expectClosed();
    await expect(valueText()).toHaveText("Dog");
    expect(await submitted()).toEqual(["dog"]);
  },
  async multiple() {
    await mountSel(inForm(multi()));
    await ready();
    await openByKey();
    await page().keyboard.press("Enter");
    await opt("owl").focus();
    await page().keyboard.press("Enter");
    await page().keyboard.press("Escape");
    await expectClosed();
    await expect(valueText()).toHaveText("Cat and Owl");
    expect(await submitted()).toEqual(["cat", "owl"]);
  },
  async form() {
    await mountSel(inForm(sel({ host: "required" })));
    await ready();
    await clickSave();
    expect(await submits()).toBe(0);
    await pickByKeys("s", "cat");
    await expectClosed();
    await clickSave();
    expect(await submits()).toBe(1);
  },
};

for (const round of [1, 2]) {
  test(`SELECT-015 flows repeat on the same page (round ${round})`, async () => {
    for (const flow of Object.values(FLOWS)) await flow();
  });
}

test("SELECT-015 reverse order gives the same results", async () => {
  for (const flow of Object.values(FLOWS).reverse()) await flow();
});

test("SELECT-015 repeated open and remove does not accumulate", async () => {
  for (let round = 0; round < 5; round++) {
    await mountSel(inForm(sel()));
    await ready();
    await openByKey();
    await suite.unmount();
    expect(await page().evaluate(() => document.querySelectorAll(":popover-open").length)).toBe(0);
    const snapshot = await readResources(page());
    expect(Object.values(snapshot.totals).every((count) => count === 0)).toBe(true);
  }
});

// ---------------------------------------------------------------------------
// SELECT-101 value display and naming
// ---------------------------------------------------------------------------

test("SELECT-101 labels come from data-ui-text or normalised content", async () => {
  const list = item(["cat", "Cat"]) + item(["dog", "Dog"], 'data-ui-text="Doggo"') + `<div data-ui-part="item" data-ui-key="owl"><span>Owl</span>
    <small>night</small></div>`;
  await mountSel(inForm(sel({ list })));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await expect(valueText()).toHaveText("Doggo");
  expect(await page().evaluate(() => [...document.getElementById("s-input").options].find((o) => o.value === "dog").text)).toBe("Doggo");
  await pickByKeys("s", "owl");
  await expectClosed();
  await expect(valueText()).toHaveText("Owl night");
  await trig().focus();
  await page().keyboard.type("dogg");
  await expect(valueText()).toHaveText("Doggo");
});

test("SELECT-101 trigger naming tokens merge with host tokens", async () => {
  await mountSel(inForm(`<span id="extra">Extra</span>${sel({ id: "a", name: "a", label: null, trigger: 'aria-label="Pet"' })}${sel({ id: "b", name: "b", trigger: 'aria-labelledby="extra"' })}`));
  await ready("a");
  const valueIdA = await valueText("a").getAttribute("id");
  expect(valueIdA).toBeTruthy();
  expect(await trig("a").getAttribute("aria-labelledby")).toBe(`${valueIdA} a-trigger`);
  const valueIdB = await valueText("b").getAttribute("id");
  expect(await trig("b").getAttribute("aria-labelledby")).toBe(`extra ${valueIdB} b-label`);
});

test("SELECT-101 the value text is written only on change", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await host().evaluate((el) => {
    el.__mutations = 0;
    new MutationObserver((records) => { el.__mutations += records.length; }).observe(el.querySelector('[data-ui-part="value"]'), { childList: true, characterData: true, subtree: true, attributes: true });
  });
  await host().evaluate((el) => { el.refresh(); el.refresh(); el.options = { ...el.options }; });
  await suite.advance(50);
  expect(await host().evaluate((el) => el.__mutations)).toBe(0);
  await expect(valueText()).toHaveText("Dog");
});

// ---------------------------------------------------------------------------
// SELECT-102 host-rendered value content
// ---------------------------------------------------------------------------

const HOST_VALUE = 'data-ui-content="host"';
const hostOf = async () => (await detailsOf("ui-view-change")).map((d) => ({ revision: d.revision, reason: d.reason, view: d.view }));

test("SELECT-102 host mode issues a descriptor and withholds the part", async () => {
  await mountSel(inForm(sel({ valueAttrs: HOST_VALUE })));
  await ready();
  const views = await hostOf();
  expect(views).toHaveLength(1);
  expect(views[0]).toMatchObject({ revision: 1, reason: "attach", view: { isPlaceholder: true, selectedText: "", selected: [] } });
  expect(await valueText().getAttribute("hidden")).not.toBe(null);
  expect(((await valueText().textContent()) ?? "").trim()).toBe("");
});

test("SELECT-102 only the newest acknowledgement reveals the part", async () => {
  await mountSel(inForm(sel({ valueAttrs: HOST_VALUE })));
  await ready();
  await host().evaluate((el) => el.refresh());
  expect(await valueText().getAttribute("hidden")).not.toBe(null);
  await pickByKeys("s", "dog");
  await expectClosed();
  expect((await hostOf()).map((v) => v.revision)).toEqual([1, 2]);
  await host().evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect(await valueText().getAttribute("hidden")).not.toBe(null);
  await host().evaluate((el) => el.refresh({ viewRevision: 2 }));
  expect(await valueText().getAttribute("hidden")).toBe(null);
});

test("SELECT-102 selection changes issue new descriptors", async () => {
  await mountSel(inForm(multi({ valueAttrs: HOST_VALUE })));
  await ready();
  await openByKey();
  for (const key of ["owl", "cat"]) {
    await opt(key).focus();
    await page().keyboard.press("Enter");
  }
  const views = await hostOf();
  expect(views.map((v) => v.revision)).toEqual([1, 2, 3]);
  expect(views[2].view.selected).toEqual([{ key: "cat", label: "Cat", element: "<div>" }, { key: "owl", label: "Owl", element: "<div>" }].sort(() => 0).slice(0, 2).reverse().reverse());
  expect(views[2].view.isPlaceholder).toBe(false);
  expect(views[2].view.selectedText).toBe("Cat and Owl");
});

test("SELECT-102 destroy restores the host-mode part", async () => {
  await suite.mount(inForm(dirRoot("x", { valueAttrs: HOST_VALUE })));
  await page().evaluate(async (url) => {
    const { attachSelect } = await import(url);
    window.__views = [];
    window.__handle = attachSelect(document.getElementById("x-root"), { onViewChange: (change) => window.__views.push(change.revision) });
    document.querySelector("#x-trigger [data-ui-part=value]").textContent = "Host content";
  }, BEHAVIOUR);
  expect(await page().evaluate(() => window.__views)).toEqual([1]);
  expect(await page().evaluate(() => document.querySelector("#x-trigger [data-ui-part=value]").hasAttribute("hidden"))).toBe(true);
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().evaluate(() => document.querySelector("#x-trigger [data-ui-part=value]").hasAttribute("hidden"))).toBe(false);
  expect(await page().evaluate(() => document.querySelector("#x-trigger [data-ui-part=value]").textContent)).toBe("Host content");
});

// ---------------------------------------------------------------------------
// SELECT-103 async loading
// ---------------------------------------------------------------------------

const loadable = (extra = "") => sel({ list: `${items()}<div data-ui-part="load-more" id="s-more">Loading animals</div>${extra}` });

test("SELECT-103 load-more is forwarded once and activity is projected", async () => {
  await mountSel(inForm(loadable()));
  await ready();
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
  await openByKey();
  await expect.poll(async () => (await detailsOf("ui-load-more")).length).toBe(1);
  expect(await detailsOf("ui-load-more")).toEqual([{ reason: "sentinel" }]);
  await setOptions("s", { loading: true });
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  await suite.advance(100);
  expect(await detailsOf("ui-load-more")).toHaveLength(1);
  await setOptions("s", { loading: false });
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
  await host().evaluate((el) => el.querySelector('[data-ui-part="load-more"]').insertAdjacentHTML("beforebegin", '<div data-ui-part="item" data-ui-key="ant">Ant</div>'));
  await expect.poll(async () => (await detailsOf("ui-load-more")).length).toBe(2);
});

test("SELECT-103 no load-more while closed and no loop after failure", async () => {
  await mountSel(inForm(loadable()));
  await ready();
  await suite.advance(500);
  expect(await detailsOf("ui-load-more")).toEqual([]);
  await openByKey();
  await expect.poll(async () => (await detailsOf("ui-load-more")).length).toBe(1);
  await setOptions("s", { loading: true });
  await setOptions("s", { loading: false });
  await suite.advance(500);
  expect(await detailsOf("ui-load-more")).toHaveLength(1);
});

test("SELECT-103 a selection outside the loaded page survives loading", async () => {
  await mountSel(inForm(loadable()), { all: { options: { defaultValue: "later" } } });
  await ready();
  expect(await submitted()).toEqual(["later"]);
  await host().evaluate((el) => el.querySelector('[data-ui-part="listbox"]').insertAdjacentHTML("afterbegin", '<div data-ui-part="item" data-ui-key="later">Later</div>'));
  await expect(valueText()).toHaveText("Later");
  expect(await submitted()).toEqual(["later"]);
  expect(await valueOf()).toBe("later");
  expect(await typesOf()).not.toContain("ui-value-request");
});

test("SELECT-103 loading is announced in the host status part", async () => {
  await mountSel(inForm(loadable('<div data-ui-part="status" id="s-status"></div>')), { all: { options: { messages: { loadingMore: "Fetching animals" } } } });
  await ready();
  await openByKey();
  await setOptions("s", { loading: true });
  await expect(page().locator("#s-status")).toHaveText("Fetching animals");
  expect(await page().evaluate(() => document.querySelectorAll("[aria-live]").length)).toBeLessThanOrEqual(1);
});

// ---------------------------------------------------------------------------
// SELECT-104 native-select edits, autofill and autocomplete
// ---------------------------------------------------------------------------

const autofill = (values) =>
  page().evaluate((keys) => {
    const select = document.getElementById("s-input");
    for (const option of select.options) option.selected = keys.includes(option.value);
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, values);

test("SELECT-104 autofill edit of the hidden select is one request (sim-autofill)", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await autofill(["dog"]);
  await expect(valueText()).toHaveText("Dog");
  expect(await detailsOf("ui-value-request")).toEqual([{ value: "dog", reason: "autofill" }]);
  expect(await detailsOf("ui-value-change")).toEqual([{ value: "dog", reason: "autofill" }]);
  expect(await submitted()).toEqual(["dog"]);
});

test("SELECT-104 a refused autofill edit is reverted (sim-autofill)", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" } } });
  await ready();
  await autofill(["dog"]);
  await expect(valueText()).toHaveText("Cat");
  expect(await page().evaluate(() => document.getElementById("s-input").value)).toBe("cat");
  expect(await detailsOf("ui-value-request")).toHaveLength(1);
  await mountSel(inForm(sel()), { all: { value: "prevent" } });
  await ready();
  await autofill(["owl"]);
  expect(await page().evaluate(() => document.getElementById("s-input").value)).toBe("");
  await expect(valueText()).toHaveText("Select an item");
});

test("SELECT-104 multiple autofill (sim-autofill)", async () => {
  await mountSel(inForm(multi()));
  await ready();
  await autofill(["owl", "cat"]);
  expect(await detailsOf("ui-value-request")).toEqual([{ value: ["cat", "owl"], reason: "autofill" }]);
  await expect(valueText()).toHaveText("Cat and Owl");
});

test("SELECT-104 autocomplete reaches the hidden select", async () => {
  await suite.mount(inForm(dirRoot()));
  await attachDirect("x", { autoComplete: "country" });
  const read = () => page().evaluate(() => document.getElementById("x-input").getAttribute("autocomplete"));
  expect(await read()).toBe("country");
  await page().evaluate(() => window.__handle.update({}));
  expect(await read()).toBe(null);
  await page().evaluate(() => window.__handle.update({ autoComplete: "language" }));
  expect(await read()).toBe("language");
  await page().evaluate(() => window.__handle.destroy());
  expect(await read()).toBe(null);
});

test("SELECT-104 Select's own writes are not observed as edits", async () => {
  await mountSel(inForm(sel()), { all: { options: { value: "cat" }, value: "accept" } });
  await ready();
  await pickByKeys("s", "dog");
  await expectClosed();
  await setOptions("s", { value: "owl" });
  await suite.advance(50);
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["keyboard"]);
});

// ---------------------------------------------------------------------------
// SELECT-105 the hidden native select
// ---------------------------------------------------------------------------

test("SELECT-105 the hidden select is hidden from users and assistive technology", async () => {
  await mountSel(BETWEEN(sel({ id: "a", name: "a" }) + multi({ id: "b", name: "b" })));
  await ready("a");
  const attrs = await page().evaluate(() => ["a", "b"].map((id) => {
    const el = document.getElementById(`${id}-input`);
    return [el.getAttribute("aria-hidden"), el.getAttribute("tabindex"), el.getAttribute("name"), el.multiple];
  }));
  expect(attrs).toEqual([["true", "-1", "a", false], ["true", "-1", "b", true]]);
  expect(await page().getByRole("combobox").count()).toBe(0);
  expect(await page().getByRole("listbox").count()).toBe(0);
  // Engine difference (D-043): WebKit on macOS keeps buttons out of the Tab order; Option+Tab walks every control.
  const tab = test.info().project.name === "webkit" ? "Alt+Tab" : "Tab";
  await page().locator("#before").focus();
  await page().keyboard.press(tab);
  await expectActive("a-trigger");
  await page().keyboard.press(tab);
  await expectActive("b-trigger");
});

test("SELECT-105 option structure and default selection", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + multi({ id: "b", name: "b" })), { per: { a: { options: { defaultValue: "dog" } }, b: { options: { defaultValue: ["cat", "zzz"] } } } });
  await ready("a");
  const read = (id) => page().evaluate((i) => [...document.getElementById(`${i}-input`).options].map((o) => [o.value, o.text, o.defaultSelected, o.selected]), id);
  expect(await read("a")).toEqual([["", " ", false, false], ["cat", "Cat", false, false], ["dog", "Dog", true, true], ["owl", "Owl", false, false], ["eel", "Eel", false, false]]);
  expect(await read("b")).toEqual([["cat", "Cat", true, true], ["dog", "Dog", false, false], ["owl", "Owl", false, false], ["eel", "Eel", false, false], ["zzz", "zzz", true, true]]);
  await pickByKeys("a", "cat");
  await expectClosed("a");
  await page().locator("#reset-button").click();
  await expect.poll(() => page().evaluate(() => document.getElementById("a-input").value)).toBe("dog");
});

test("SELECT-105 the hidden select is visually hidden but rendered", async () => {
  await suite.mount(inForm(dirRoot()));
  await attachDirect();
  const probe = await page().evaluate(() => {
    const el = document.getElementById("x-input");
    const names = [...el.style].filter(Boolean);
    const rect = el.getBoundingClientRect();
    return {
      names,
      display: getComputedStyle(el).display,
      position: getComputedStyle(el).position,
      rendered: el.getClientRects().length > 0,
      size: [Math.round(rect.width), Math.round(rect.height)],
      hit: document.elementFromPoint(rect.left + 0.5, rect.top + 0.5) === el,
    };
  });
  expect(probe.display).not.toBe("none");
  expect(probe.position).toBe("fixed");
  expect(probe.rendered).toBe(true);
  // Engine difference: Firefox keeps a select's own padding and border outside its 1px box (12px wide); clip-path hides it in every engine.
  expect(probe.size[0]).toBeLessThanOrEqual(20);
  expect(probe.hit).toBe(false);
  expect(probe.names.every((name) => HIDDEN_PROPERTIES.includes(name))).toBe(true);
  expect(probe.names).toContain("clip-path");
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().evaluate(() => document.getElementById("x-input").hasAttribute("style"))).toBe(false);
  expect(await page().evaluate(() => document.getElementById("x-input").children.length)).toBe(0);
});

test("SELECT-105 focus on the hidden select is redirected to the trigger", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await page().evaluate(() => document.getElementById("s-input").focus());
  await expectActive("s-trigger");
});

test("SELECT-105 a pre-filled hidden select is invalid input", async () => {
  await mountSel(inForm(sel().replace('<select data-ui-part="input" id="s-input" ></select>', '<select data-ui-part="input" id="s-input"><option value="x">X</option></select>')));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/no children/)).length).toBeGreaterThan(0);
});

test("SELECT-105 options are rebuilt only when the collection differs", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await page().evaluate(() => { window.__options = [...document.getElementById("s-input").options]; });
  await pickByKeys("s", "dog");
  await expectClosed();
  await pickByKeys("s", "owl");
  await expectClosed();
  expect(await page().evaluate(() => [...document.getElementById("s-input").options].every((o, i) => o === window.__options[i]))).toBe(true);
  await host().evaluate((el) => el.querySelector('[data-ui-key="eel"]').textContent = "Eel!");
  await expect.poll(() => page().evaluate(() => [...document.getElementById("s-input").options].at(-1).text)).toBe("Eel!");
});

// ---------------------------------------------------------------------------
// SELECT-106 label click
// ---------------------------------------------------------------------------

test("SELECT-106 clicking the label focuses without opening", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + sel({ id: "b", name: "b", host: "disabled" })));
  await ready("a");
  await page().locator("#a-label").click();
  await expectActive("a-trigger");
  expect(await isOpen("a")).toBe(false);
  expect(await detailsOf("ui-open-request", "a")).toEqual([]);
  await page().locator("#b-label").click();
  expect(await active()).not.toBe("b-trigger");
});

// ---------------------------------------------------------------------------
// SELECT-107 popover composition
// ---------------------------------------------------------------------------

test("SELECT-107 trigger and popup relationship", async () => {
  await suite.mount(inForm(dirRoot("x", { popupId: null })));
  await attachDirect();
  const read = () => page().evaluate(() => {
    const trigger = document.getElementById("x-trigger");
    const popup = document.querySelector("#x-root [data-ui-part=popup]");
    return {
      haspopup: trigger.getAttribute("aria-haspopup"), expanded: trigger.getAttribute("aria-expanded"),
      controls: trigger.getAttribute("aria-controls") === popup.id && popup.id !== "", target: trigger.getAttribute("popovertarget") === popup.id,
      popover: popup.getAttribute("popover"), kind: popup.getAttribute("data-ui-trigger"),
    };
  });
  expect(await read()).toEqual({ haspopup: "listbox", expanded: "false", controls: true, target: true, popover: "auto", kind: "select" });
  await page().evaluate(() => window.__handle.show());
  await expect.poll(async () => (await read()).expanded).toBe("true");
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().evaluate(() => document.querySelector("#x-root [data-ui-part=popup]").hasAttribute("id"))).toBe(false);
});

test("SELECT-107 popup geometry is only the listed longhands", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await openByKey();
  const probe = await page().evaluate(() => {
    const popup = document.getElementById("s-popup");
    const trigger = document.getElementById("s-trigger");
    const t = trigger.getBoundingClientRect();
    const p = popup.getBoundingClientRect();
    return {
      names: [...popup.style],
      width: parseFloat(popup.style.getPropertyValue("--ui-trigger-width")),
      triggerWidth: t.width,
      placement: popup.getAttribute("data-ui-placement"),
      below: p.top >= t.bottom - 1,
    };
  });
  expect(probe.names.every((name) => [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"].includes(name))).toBe(true);
  expect(Math.abs(probe.width - probe.triggerWidth)).toBeLessThan(1.5);
  expect(probe.placement).toBe("bottom");
  expect(probe.below).toBe(true);
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await popupOf().evaluate((el) => [...el.style].length)).toBe(0);
});

test("SELECT-107 popover placement options pass through", async () => {
  await mountSel(inForm(`<canvas width="1" height="300"></canvas><br>${sel()}`), { all: { options: { popover: { placement: "top end", offset: 20 } } } });
  await ready();
  await openByKey();
  const probe = await page().evaluate(() => {
    const popup = document.getElementById("s-popup").getBoundingClientRect();
    const trigger = document.getElementById("s-trigger").getBoundingClientRect();
    return { placement: document.getElementById("s-popup").getAttribute("data-ui-placement"), gap: trigger.top - popup.bottom };
  });
  expect(probe.placement).toBe("top");
  expect(probe.gap).toBeGreaterThan(15);
});

test("SELECT-107 the popup is modal and restores the page", async () => {
  await mountSel(inForm(`<input id="outside" aria-label="Outside">${sel()}`));
  await ready();
  expect(await page().evaluate(() => document.getElementById("outside").hasAttribute("aria-hidden"))).toBe(false);
  await openByKey();
  expect(await page().evaluate(() => document.getElementById("outside").getAttribute("aria-hidden"))).toBe("true");
  expect(await page().evaluate(() => document.getElementById("s-trigger").hasAttribute("aria-hidden"))).toBe(false);
  expect(await page().evaluate(() => document.documentElement.style.overflowY)).toBe("hidden");
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await page().evaluate(() => document.getElementById("outside").hasAttribute("aria-hidden"))).toBe(false);
  expect(await page().evaluate(() => document.documentElement.style.overflowY)).toBe("");
});

// ---------------------------------------------------------------------------
// SELECT-108 public projections
// ---------------------------------------------------------------------------

test("SELECT-108 root tokens are the merged canonical set", async () => {
  await mountSel(inForm(sel({ host: 'default-value="cat"' })));
  await ready();
  expect(await rootState()).toBe("");
  await openByKey();
  expect(await rootState()).toBe("open");
  await page().keyboard.press("Escape");
  await expectClosed();
  await setOptions("s", { invalid: true });
  await expect.poll(() => rootState()).toBe("invalid");
  await setOptions("s", { invalid: true, disabled: true, defaultValue: undefined });
  await expect.poll(() => rootState()).toContain("disabled");
  expect(await host().getAttribute("data-ui-result")).toBe(null);
  expect(await rootState()).not.toMatch(/touched|readonly/);
});

test("SELECT-108 readiness projection", async () => {
  await mountSel(inForm(sel({ list: "" }).replace(/<div id="s-popup"[\s\S]*<\/div><select/, "<select")));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => el.querySelector("select").insertAdjacentHTML("beforebegin", '<div id="s-popup" data-ui-part="popup"><div data-ui-part="listbox"><div data-ui-part="item" data-ui-key="a">A</div></div></div>'));
  await ready();
});

test("SELECT-108 activity projection", async () => {
  await mountSel(inForm(sel()), { all: { options: { loading: true } } });
  await ready();
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  await setOptions("s", { loading: false });
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
});

test("SELECT-108 item selection projection", async () => {
  for (const markup of [sel(), multi()]) {
    await mountSel(inForm(markup), { all: { options: { defaultValue: ["cat"] } } });
    await ready();
    await openByKey();
    const probe = await page().evaluate(() => [...document.querySelectorAll("#s-popup [data-ui-part=item]")].map((el) => [el.getAttribute("aria-selected"), (el.getAttribute("data-ui-state") ?? "").includes("selected")]));
    expect(probe.every(([aria, token]) => (aria === "true") === token)).toBe(true);
    expect(probe.filter(([aria]) => aria === "true")).toHaveLength(1);
  }
});

// ---------------------------------------------------------------------------
// SELECT-109 locale and direction
// ---------------------------------------------------------------------------

test("SELECT-109 the default placeholder follows the language", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a", host: 'lang="de"' }) + sel({ id: "b", name: "b", host: 'lang="ja"' }) + sel({ id: "c", name: "c", host: 'lang="de"' })), { per: { c: { options: { placeholder: "Mine" } } } });
  await ready("a");
  await expect(valueText("a")).toHaveText("Element wählen");
  await expect(valueText("b")).toHaveText("項目を選択");
  await expect(valueText("c")).toHaveText("Mine");
});

test("SELECT-109 typeahead is accent insensitive in the locale", async () => {
  await mountSel(inForm(sel({ list: items([["ecl", "Éclair"], ["eel", "Eel"]]) })));
  await ready();
  await trig().focus();
  await page().keyboard.type("e");
  expect(await valueOf()).toBe("ecl");
  await page().keyboard.type("e");
  expect(await valueOf()).toBe("eel");
});

test("SELECT-109 left and right stepping is logical in RTL", async () => {
  await mountSel(inForm(sel({ host: 'dir="rtl"' })), { all: { options: { defaultValue: "dog" } } });
  await ready();
  await trig().focus();
  await page().keyboard.press("ArrowLeft");
  expect(await valueOf()).toBe("owl");
  await page().keyboard.press("ArrowRight");
  expect(await valueOf()).toBe("dog");
});

test("SELECT-109 popup alignment follows the direction", async () => {
  await mountSel(inForm(sel({ host: 'dir="rtl"' })));
  await ready();
  await openByKey();
  const probe = await page().evaluate(() => ({
    popup: document.getElementById("s-popup").getBoundingClientRect().right,
    trigger: document.getElementById("s-trigger").getBoundingClientRect().right,
  }));
  expect(Math.abs(probe.popup - probe.trigger)).toBeLessThan(2);
});

// ---------------------------------------------------------------------------
// SELECT-110 commands, autoFocus and readouts
// ---------------------------------------------------------------------------

test("SELECT-110 focus() focuses the trigger", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + sel({ id: "b", name: "b", host: "disabled" })));
  await ready("a");
  await host("a").evaluate((el) => el.focus());
  await expectActive("a-trigger");
  await page().locator("#before-fixture").focus();
  await host("b").evaluate((el) => el.focus());
  expect(await active()).toBe("before-fixture");
});

test("SELECT-110 autoFocus applies once per attachment", async () => {
  await mountSel(inForm(sel({ host: "auto-focus" })));
  await ready();
  await expectActive("s-trigger");
  await page().locator("#before-fixture").focus();
  await host().evaluate((el) => { const parent = el.parentElement; el.remove(); parent.append(el); });
  await ready();
  await expectActive("s-trigger");
});

test("SELECT-110 readouts reflect committed state", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + multi({ id: "b", name: "b" })));
  await ready("a");
  const read = (id) => host(id).evaluate((el) => ({ value: el.value, isOpen: el.isOpen, isEmpty: el.isEmpty, text: el.selectedText, valid: el.validation()?.isInvalid }));
  expect(await read("a")).toEqual({ value: null, isOpen: false, isEmpty: true, text: "", valid: false });
  await openByKey("a");
  expect((await read("a")).isOpen).toBe(true);
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  await expectClosed("a");
  expect(await read("a")).toEqual({ value: "dog", isOpen: false, isEmpty: false, text: "Dog", valid: false });
  await openByKey("b");
  await page().keyboard.press("Enter");
  expect(await host("b").evaluate((el) => { const value = el.value; value.push("zzz"); return el.value; })).toEqual(["cat"]);
});

// ---------------------------------------------------------------------------
// SELECT-111 availability
// ---------------------------------------------------------------------------

test("SELECT-111 the disabled option", async () => {
  await mountSel(inForm(sel({ host: 'disabled default-value="cat"' })));
  await ready();
  expect(await trig().isDisabled()).toBe(true);
  expect(await page().evaluate(() => document.getElementById("s-input").disabled)).toBe(true);
  expect(await rootState()).toContain("disabled");
  await pointerPress(page(), trig()).catch(() => undefined);
  await suite.advance(50);
  expect(await isOpen()).toBe(false);
  expect(await entries()).toEqual([]);
  await setOptions("s", { disabled: false });
  await expect.poll(() => rootState()).not.toContain("disabled");
  expect(await trig().isDisabled()).toBe(false);
  expect(await submitted()).toEqual(["cat"]);
});

test("SELECT-111 disabled fieldsets", async () => {
  await mountSel(inForm(`<fieldset disabled>${sel({ id: "a", name: "a", host: 'default-value="cat"' })}</fieldset><fieldset disabled><legend>${sel({ id: "b", name: "b" })}</legend></fieldset>`));
  await ready("a");
  expect(await trig("a").isDisabled()).toBe(true);
  expect(await rootState("a")).toContain("disabled");
  expect(await submitted("a")).toEqual([]);
  expect(await trig("b").isDisabled()).toBe(false);
  expect(await rootState("b")).not.toContain("disabled");
});

test("SELECT-111 a runtime fieldset change is observed at refresh", async () => {
  await mountSel(inForm(`<fieldset id="fs">${sel({ host: 'default-value="cat"' })}</fieldset>`));
  await ready();
  expect(await rootState()).not.toContain("disabled");
  await page().evaluate(() => { document.getElementById("fs").disabled = true; document.getElementById("s").refresh(); });
  await expect.poll(() => rootState()).toContain("disabled");
  expect(await submitted()).toEqual([]);
});

test("SELECT-111 disabled, invalid and empty are independent", async () => {
  await mountSel(inForm(sel()), { all: { options: { disabled: true, invalid: true } } });
  await ready();
  await expect.poll(() => rootState()).toBe("disabled invalid empty");
  await setOptions("s", { disabled: false });
  await expect.poll(() => rootState()).toBe("invalid empty");
});

// ---------------------------------------------------------------------------
// SELECT-112 deprecated aliases
// ---------------------------------------------------------------------------

test("SELECT-112 deprecated aliases resolve into the canonical channel", async () => {
  await mountSel(inForm(sel({ id: "a", name: "a" }) + sel({ id: "b", name: "b" }) + sel({ id: "c", name: "c" }) + multi({ id: "d", name: "d" }) + sel({ id: "e", name: "e" })), {
    per: {
      a: { options: { selectedKey: "dog" } }, b: { options: { defaultSelectedKey: "owl" } }, c: { options: { value: "cat", selectedKey: "dog" } },
      d: { options: { selectedKey: "dog", defaultSelectedKey: "owl" } }, e: { options: { selectedKey: "dog" } },
    },
  });
  await ready("a");
  await expect(valueText("a")).toHaveText("Dog");
  await expect(valueText("b")).toHaveText("Owl");
  await expect(valueText("c")).toHaveText("Cat");
  await expect(valueText("d")).toHaveText("Select an item");
  await pickByKeys("e", "owl");
  await expectClosed("e");
  await expect(valueText("e")).toHaveText("Dog");
});

// ---------------------------------------------------------------------------
// SELECT-113 events
// ---------------------------------------------------------------------------

test("SELECT-113 event shapes and cancelability", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expect.poll(async () => (await typesOf()).length).toBe(6);
  const log = await logOf();
  const byType = Object.fromEntries([...log].reverse().map((entry) => [entry.type, entry]));
  for (const entry of log) expect([entry.bubbles, entry.composed, entry.target]).toEqual([true, true, "s"]);
  expect(Object.fromEntries(Object.entries(byType).map(([type, entry]) => [type, entry.cancelable]))).toEqual({
    "ui-open-request": true, "ui-open-change": false, "ui-value-request": true, "ui-value-change": false,
  });
  expect(byType["ui-value-request"].detail).toEqual({ value: "dog", reason: "keyboard" });
  expect(byType["ui-open-change"].detail).toEqual({ open: true });
});

test("SELECT-113 event order and counts", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await pickByKeys("s", "dog");
  await expect.poll(async () => (await typesOf()).length).toBe(6);
  expect(await typesOf()).toEqual(["ui-open-request", "ui-open-change", "ui-value-request", "ui-value-change", "ui-open-request", "ui-open-change"]);
  await mountSel(inForm(multi()));
  await ready();
  await openByKey();
  await page().keyboard.press("Enter");
  await expect.poll(async () => (await typesOf()).length).toBe(4);
  expect(await typesOf()).toEqual(["ui-open-request", "ui-open-change", "ui-value-request", "ui-value-change"]);
  await setOptions("s", { placeholder: "x" });
  await host().evaluate((el) => { el.refresh(); const parent = el.parentElement; el.remove(); parent.append(el); });
  await ready();
  await suite.advance(50);
  expect(await typesOf()).toHaveLength(4);
});

// ---------------------------------------------------------------------------
// SELECT-114 black-box leak and late-work regressions
// ---------------------------------------------------------------------------

test("SELECT-114 black-box listener leak regression", async () => {
  await page().evaluate(() => {
    const counts = new Map();
    const originals = new Map();
    for (const target of [document, window]) {
      const add = target.addEventListener;
      const remove = target.removeEventListener;
      originals.set(target, [add, remove]);
      const key = (type, listener, options) => `${type}|${typeof options === "boolean" ? options : Boolean(options?.capture)}`;
      target.addEventListener = function (type, listener, options) {
        const tag = key(type, listener, options);
        const entry = counts.get(tag) ?? new Set();
        entry.add(listener);
        counts.set(tag, entry);
        return add.call(this, type, listener, options);
      };
      target.removeEventListener = function (type, listener, options) {
        counts.get(key(type, listener, options))?.delete(listener);
        return remove.call(this, type, listener, options);
      };
    }
    window.__listenerNet = () => [...counts.values()].reduce((sum, set) => sum + set.size, 0);
    window.__restoreListeners = () => { for (const [target, [add, remove]] of originals) { target.addEventListener = add; target.removeEventListener = remove; } };
  });
  suite.trackHostCleanup(() => page().evaluate(() => { window.__restoreListeners?.(); delete window.__listenerNet; delete window.__restoreListeners; }));
  const base = await page().evaluate(() => window.__listenerNet());
  await mountSel(inForm(sel()));
  await ready();
  for (let i = 0; i < 20; i++) {
    await openByKey();
    await page().keyboard.press("Escape");
    await expectClosed();
  }
  await suite.unmount();
  expect(await page().evaluate(() => window.__listenerNet())).toBe(base);
});

test("SELECT-114 the typeahead timer does not outlive the element", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await trig().focus();
  await page().keyboard.type("d");
  await recordLate();
  await suite.unmount();
  await suite.advance(2000);
  expect(await page().evaluate(() => window.__late)).toEqual([]);
});

test("SELECT-114 destroy leaves the markup as it was", async () => {
  await suite.mount(inForm(dirRoot()));
  const before = await page().evaluate(() => document.getElementById("x-root").outerHTML);
  await attachDirect("x", { name: "animal", required: true, placeholder: "Pick", defaultValue: "dog" });
  await page().evaluate(() => { window.__handle.show(); });
  await expect.poll(() => page().evaluate(() => window.__handle.isOpen)).toBe(true);
  await page().keyboard.press("Escape");
  await page().evaluate(() => window.__handle.destroy());
  await flushTask();
  expect(await page().evaluate(() => document.getElementById("x-root").outerHTML)).toBe(before);
});

test("SELECT-114 a pending toggle task after removal is dropped", async () => {
  await mountSel(inForm(sel()));
  await ready();
  await recordLate();
  await host().evaluate((el) => { el.show(); el.remove(); });
  await suite.advance(500);
  await flushTask();
  expect(await page().evaluate(() => window.__late.filter((type) => type === "ui-open-change"))).toEqual([]);
});
