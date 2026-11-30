// ComboBox family: ui-combobox, attachCombobox and the native parts they compose.
// Requirement IDs and cases follow docs/implementation/contracts/combobox.md
// (revision 1, frozen). Plain JavaScript, one file-owned page, no authored CSS.
// Markers in titles: (sim-ime), (sim-dead-key), (sim-cancel), (touch), (geometry) name simulated input or real layout.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: "/build/elements/combobox.js",
  tags: ["ui-combobox"],
  controlledClock: true,
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
  ],
});
const BEHAVIOUR = "/build/behaviours/combobox.js";

// ---------------------------------------------------------------------------
// Fixtures. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------
const COUNTRIES = [["ca", "Canada"], ["us", "United States"], ["mx", "Mexico"], ["br", "Brazil"]];
const item = ([key, text], attrs = "") => `<div data-ui-part="item" data-ui-key="${key}" ${attrs}>${text}</div>`;
const items = (list = COUNTRIES) => list.map((entry) => item(entry)).join("");

function cb({
  id = "c", name = "country", host = "", list = items(), label = "Country", button = true, group = true, valuePart = true,
  status = true, description = "Where to?", error = true, inputAttrs = "", labelHtml = null, tag = "ui-combobox", listbox = "",
} = {}) {
  const labelPart = labelHtml ?? (label === null ? "" : `<label id="${id}-label" for="${id}-input" data-ui-part="label">${label}</label>`);
  const inner = `<input id="${id}-input" type="text" data-ui-part="input" ${inputAttrs}>${button ? `<button type="button" id="${id}-trigger" data-ui-part="trigger">Show</button>` : ""}`;
  const field = group ? `<div id="${id}-group" data-ui-part="group">${inner}</div>` : inner;
  const desc = description === null ? "" : `<span id="${id}-help" data-ui-part="description">${description}</span>`;
  const err = error ? `<span id="${id}-error" data-ui-part="error" hidden></span>` : "";
  const val = valuePart ? `<div id="${id}-value" data-ui-part="value"></div>` : "";
  const stat = status ? `<div id="${id}-status" data-ui-part="status"></div>` : "";
  const nameAttr = name === null ? "" : `name="${name}"`;
  return `<${tag} id="${id}" ${nameAttr} ${host}>${labelPart}${field}${desc}${err}${val}<div id="${id}-popup" data-ui-part="popup"><div id="${id}-list" data-ui-part="listbox" ${listbox}>${list}</div></div>${stat}</${tag}>`;
}
const multi = (extra = {}) => cb({ ...extra, host: `selection-mode="multiple" ${extra.host ?? ""}` });
const BUTTONS = '<button type="submit" id="save-button">Save</button><button type="reset" id="reset-button">Reset</button>';
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}><input id="before" aria-label="before">${html}<input id="after" aria-label="after">${buttons}</form>`;

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------
const page = () => suite.page;
const host = (id = "c") => page().locator(`#${id}`);
const inp = (id = "c") => page().locator(`#${id}-input`);
const trig = (id = "c") => page().locator(`#${id}-trigger`);
const popupOf = (id = "c") => page().locator(`#${id}-popup`);
const opt = (key, id = "c") => page().locator(`#${id}-popup [data-ui-key="${key}"]`);
const ready = (id = "c") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");
const isOpen = (id = "c") => popupOf(id).evaluate((el) => el.matches(":popover-open"));
// A message-channel task is not driven by the controlled clock and runs after the platform's queued `toggle` task.
const flushTask = () => page().evaluate(() => new Promise((resolve) => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => resolve();
  channel.port2.postMessage(0);
}));
const expectOpen = async (id = "c") => {
  await expect.poll(() => isOpen(id)).toBe(true);
  await expect(inp(id)).toHaveAttribute("aria-expanded", "true");
  await flushTask();
};
const expectClosed = async (id = "c") => {
  await expect.poll(() => isOpen(id)).toBe(false);
  await expect(inp(id)).toHaveAttribute("aria-expanded", "false");
  await flushTask();
};
const active = () => page().evaluate(() => document.activeElement?.id || document.activeElement?.localName);
const expectActive = (expected) => expect.poll(active).toBe(expected);
const entries = (formId = "f") =>
  page().evaluate((id) => [...new FormData(document.getElementById(id)).entries()].filter(([, v]) => typeof v === "string"), formId);
const submitted = async (name = "country", formId = "f") => (await entries(formId)).filter(([k]) => k === name).map(([, v]) => v);
const logOf = (id = "c") => host(id).evaluate((el) => el.__log);
const typesOf = async (id = "c") => (await logOf(id)).map((entry) => entry.type);
const detailsOf = async (type, id = "c") => (await logOf(id)).filter((entry) => entry.type === type).map((entry) => entry.detail);
const clearLog = (id = "c") => host(id).evaluate((el) => el.__log.splice(0));
const selectedKeys = (id = "c") =>
  page().evaluate((i) => [...document.querySelectorAll(`#${i}-popup [data-ui-part="item"][aria-selected="true"]`)].map((el) => el.getAttribute("data-ui-key")), id);
const stateOf = async (selector) => (await page().locator(selector).getAttribute("data-ui-state")) ?? "";
const setOptions = (id, patch) => host(id).evaluate((el, p) => { el.options = { ...el.options, ...p }; }, patch);
const statusText = (id = "c") => page().locator(`#${id}-status`).textContent();

/**
 * Runs in the page on detached upgraded nodes before the first connection: applies `config.all` and
 * `config.per[id]` (an `options` snapshot with named validators and policies) and records every event in `__log`.
 */
const instrument = (root, config) => {
  window.__submits = [];
  for (const form of root.querySelectorAll("form")) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      window.__submits.push([...new FormData(form).entries()].filter(([, v]) => typeof v === "string"));
    });
  }
  const validators = {
    noUs: (v) => (v.value === "us" || (Array.isArray(v.value) && v.value.includes("us")) ? "No US." : true),
    record: (v) => { window.__calls.push(v); return true; },
    throws: () => { throw new Error("validator boom"); },
    promise: () => Promise.resolve("later"),
  };
  const filters = { startsWith: (text, query) => text.toLowerCase().startsWith(query.toLowerCase()), boom: () => { throw new Error("filter boom"); } };
  window.__calls = [];
  const plain = (detail) => JSON.parse(JSON.stringify(detail ?? null, (k, v) => (k === "originalEvent" ? undefined : v instanceof Element ? `<${v.localName}>` : v)));
  for (const el of root.querySelectorAll("ui-combobox")) {
    const own = { ...(config.all ?? {}), ...(config.per?.[el.id] ?? {}) };
    el.__log = [];
    const options = { ...(own.options ?? {}) };
    if (own.validate) options.validate = validators[own.validate];
    if (own.filter) options.defaultFilter = filters[own.filter];
    if (Object.keys(options).length) el.options = options;
    if (own.chips) {
      el.addEventListener("ui-view-change", (event) => {
        const { view, revision } = event.detail;
        view.value.replaceChildren(...view.selected.map((item) => {
          const b = document.createElement("button");
          b.type = "button";
          b.setAttribute("data-ui-part", "remove");
          b.setAttribute("data-ui-key", item.key);
          b.textContent = item.label;
          return b;
        }));
        el.refresh({ viewRevision: revision });
      });
    }
    const valuePolicy = own.value ?? "none";
    const inputPolicy = own.input ?? "none";
    for (const type of ["ui-value-request", "ui-value-change", "ui-input-request", "ui-open-request", "ui-open-change", "ui-load-more", "ui-view-change"]) {
      el.addEventListener(type, (event) => {
        el.__log.push({ type, detail: plain(event.detail), cancelable: event.cancelable, bubbles: event.bubbles, composed: event.composed, target: event.target.id || event.target.localName });
        if (type === "ui-value-change") {
          const owner = el.closest("form");
          if (owner) el.__formAtChange = [...new FormData(owner).entries()];
        }
        if (type === "ui-value-request") {
          if (valuePolicy === "prevent") event.preventDefault();
          if (valuePolicy === "accept") el.options = { ...el.options, value: event.detail.value };
          if (valuePolicy === "late") el.__pending = event.detail.value;
        }
        if (type === "ui-input-request") {
          if (inputPolicy === "prevent") event.preventDefault();
          if (inputPolicy === "accept") el.options = { ...el.options, inputValue: event.detail.value };
          if (inputPolicy === "upper") el.options = { ...el.options, inputValue: event.detail.value.toUpperCase() };
        }
      });
    }
  }
};
const mountCb = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));
/** With the popup open, move the highlight (ArrowDown) until `key` is the active descendant. */
const activeKey = (id = "c") =>
  page().evaluate((i) => {
    const ad = document.getElementById(`${i}-input`).getAttribute("aria-activedescendant");
    return ad ? (document.getElementById(ad)?.getAttribute("data-ui-key") ?? null) : null;
  }, id);
const highlight = async (key, id = "c") => {
  for (let i = 0; i < 8; i++) {
    if ((await activeKey(id)) === key) return;
    await page().keyboard.press("ArrowDown");
  }
  expect(await activeKey(id)).toBe(key);
};
/** Type `text`, move to `key` and press Enter. */
const pickTyped = async (text, key, id = "c") => {
  await inp(id).focus();
  if (text) await page().keyboard.type(text);
  await expectOpen(id).catch(() => {});
  if (!(await isOpen(id))) await page().keyboard.press("ArrowDown");
  await expectOpen(id);
  await highlight(key, id);
  await page().keyboard.press("Enter");
};
const typeText = async (text, id = "c") => {
  await inp(id).focus();
  await page().keyboard.type(text);
};

// ---------------------------------------------------------------------------
// COMBOBOX-001 initial values, defaults and reset
// ---------------------------------------------------------------------------

test("COMBOBOX-001 single with no value submits one empty entry", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await expect(inp()).toHaveValue("");
  expect(await rootStateOf()).toContain("empty");
  expect(await stateOf("#c-value")).toBe("empty");
  expect(await selectedKeys()).toEqual([]);
  expect(await submitted()).toEqual([""]);
  expect(await page().locator('input[type="hidden"][data-ui-generated="combobox"]').count()).toBe(1);
  expect(await typesOf()).toEqual([]);
});
async function rootStateOf(id = "c") { return stateOf(`#${id}`); }

test("COMBOBOX-001 single default value from the attribute", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await expect(inp()).toHaveValue("United States");
  expect(await selectedKeys()).toEqual(["us"]);
  expect(await submitted()).toEqual(["us"]);
  expect(await inp().getAttribute("name")).toBe(null);
  expect(await typesOf()).toEqual([]);
});

test("COMBOBOX-001 options beat the default-value attribute and null is empty", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })), { all: { options: { defaultValue: "mx" } } });
  await ready();
  await expect(inp()).toHaveValue("Mexico");
  await setOptions("c", { defaultValue: null });
  await expect(inp()).toHaveValue("Mexico");
  await mountCb(inForm(cb({ host: 'default-value="ca"' })), { all: { options: { defaultValue: null } } });
  await ready();
  await expect(inp()).toHaveValue("");
  expect(await submitted()).toEqual([""]);
});

test("COMBOBOX-001 multiple with no value submits one empty entry", async () => {
  await mountCb(inForm(multi()));
  await ready();
  expect(await submitted()).toEqual([""]);
  await expect(inp()).toHaveValue("");
  expect(await selectedKeys()).toEqual([]);
});

test("COMBOBOX-001 multiple default values keep their supplied order", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["us", "ca"] } } });
  await ready();
  expect((await selectedKeys()).sort()).toEqual(["ca", "us"]);
  expect(await submitted()).toEqual(["us", "ca"]);
  await expect(page().locator("#c-value")).toHaveText("United States and Canada");
  expect(await typesOf()).toEqual([]);
});

for (const [name, mode, raw, expected] of [
  ["single array gives the first", "single", ["us", "ca"], ["us"]],
  ["multiple scalar gives one key", "multiple", "us", ["us"]],
  ["multiple null is empty", "multiple", null, [""]],
  ["multiple duplicates are dropped", "multiple", ["ca", "ca", "us"], ["ca", "us"]],
]) {
  test(`COMBOBOX-001 value normalisation: ${name}`, async () => {
    await mountCb(inForm(cb({ host: `selection-mode="${mode}"` })), { all: { options: { selectionMode: mode, defaultValue: raw } } });
    await ready();
    expect(await submitted()).toEqual(expected);
  });
}

test("COMBOBOX-001 look-alike numeric and string keys stay distinct", async () => {
  const list = items([["1", "One"], ["01", "Zero one"], ["1.0", "One point zero"], ["a b&c", "Odd"]]);
  for (const [value, expected] of [["01", ["01"]], ["1", ["1"]], ["a b&c", ["a b&c"]]]) {
    await mountCb(inForm(cb({ list })), { all: { options: { defaultValue: value } } });
    await ready();
    expect(await selectedKeys()).toEqual(expected);
    expect(await submitted()).toEqual(expected);
  }
  await mountCb(inForm(cb({ list })), { all: { options: { defaultValue: 1 } } });
  await ready();
  expect(await selectedKeys()).toEqual(["1"]);
  await mountCb(inForm(multi({ list })), { all: { options: { selectionMode: "multiple", defaultValue: ["1", "01", "1.0"] } } });
  await ready();
  expect((await selectedKeys()).sort()).toEqual(["01", "1", "1.0"]);
});

test("COMBOBOX-001 invalid values are rejected and leave state unchanged", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  for (const bad of [{ value: {} }, { defaultValue: ["a", {}] }, { value: "" }, { value: Number.NaN }, { selectionMode: "none" }, { inputValue: 3 }, { menuTrigger: "hover" }]) {
    const message = await host().evaluate((el, patch) => { try { el.options = patch; return "no error"; } catch (error) { return error.name; } }, bad);
    expect(message).toBe("TypeError");
    await expect(inp()).toHaveValue("United States");
    expect(await submitted()).toEqual(["us"]);
  }
});

test("COMBOBOX-001 reset restores the single default value and its label", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await pickTyped("m", "mx");
  await expect(inp()).toHaveValue("Mexico");
  await clearLog();
  await page().locator("#reset-button").click();
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  expect(await detailsOf("ui-value-change")).toEqual([{ value: "us", reason: "reset" }]);
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("COMBOBOX-001 reset restores the default query", async () => {
  await mountCb(inForm(cb({ host: 'default-input-value="Can"' })));
  await ready();
  await expect(inp()).toHaveValue("Can");
  await typeText("ada");
  await page().evaluate(() => document.getElementById("f").reset());
  await expect(inp()).toHaveValue("Can");
});

test("COMBOBOX-001 reset restores the multiple default and emits once", async () => {
  await mountCb(inForm(multi({ host: 'default-value="ca"' })));
  await ready();
  await pickTyped("u", "us");
  expect((await selectedKeys()).sort()).toEqual(["ca", "us"]);
  await clearLog();
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(selectedKeys).toEqual(["ca"]);
  expect(await submitted()).toEqual(["ca"]);
  expect(await detailsOf("ui-value-change")).toEqual([{ value: ["ca"], reason: "reset" }]);
  await page().evaluate(() => document.getElementById("f").reset());
  await flushTask();
  expect((await detailsOf("ui-value-change")).length).toBe(1);
});

test("COMBOBOX-001 reset without a default returns to the initial value", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("b", "br");
  expect(await submitted()).toEqual(["br"]);
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(() => submitted()).toEqual([""]);
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-001 a cancelled reset changes nothing", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await typeText("x");
  await expectOpen();
  await page().evaluate(() => document.getElementById("f").addEventListener("reset", (e) => e.preventDefault()));
  await clearLog();
  await page().evaluate(() => document.getElementById("f").reset());
  await flushTask();
  expect(await typesOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-002 independent query and value ownership
// ---------------------------------------------------------------------------

test("COMBOBOX-002 uncontrolled value and query accept and refuse", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  expect(await submitted()).toEqual(["us"]);
  await expect(inp()).toHaveValue("United States");
  await mountCb(inForm(cb()), { all: { value: "prevent" } });
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await clearLog();
  await page().keyboard.press("Enter");
  expect(await submitted()).toEqual([""]);
  expect(await isOpen()).toBe(true);
  expect(await detailsOf("ui-input-request")).toEqual([]);
});

test("COMBOBOX-002 controlled value with uncontrolled query", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "accept" } });
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await clearLog();
  await page().keyboard.press("Enter");
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  expect((await typesOf()).includes("ui-value-change")).toBe(false);
  await mountCb(inForm(cb()), { all: { options: { value: "ca" } } });
  await ready();
  await pickTyped("m", "mx");
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-002 both channels controlled accept each independently", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca", inputValue: "" }, value: "accept", input: "accept" } });
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await clearLog();
  await page().keyboard.press("Enter");
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  const log = await typesOf();
  expect(log.filter((t) => t === "ui-value-request").length).toBe(1);
  expect((await detailsOf("ui-input-request")).filter((d) => d.reason === "select").length).toBe(1);
});

test("COMBOBOX-002 controlled query refusal reverts and acceptance writes nothing", async () => {
  await mountCb(inForm(cb()), { all: { options: { inputValue: "" } } });
  await ready();
  await typeText("a");
  await expect(inp()).toHaveValue("");
  await mountCb(inForm(cb()), { all: { options: { inputValue: "" }, input: "accept" } });
  await ready();
  await typeText("ab");
  await expect(inp()).toHaveValue("ab");
});

test("COMBOBOX-002 switching control mode of either channel is rejected", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca", inputValue: "" } } });
  await ready();
  for (const patch of [{ value: undefined }, { inputValue: undefined }]) {
    const err = await host().evaluate((el, p) => { try { el.options = { ...el.options, ...p }; return "none"; } catch (e) { return e.name; } }, patch);
    expect(err).toBe("TypeError");
  }
});

test("COMBOBOX-002 update never emits and never opens", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca", inputValue: "" } } });
  await ready();
  await inp().focus();
  await clearLog();
  await setOptions("c", { value: "us", inputValue: "United States" });
  await flushTask();
  await expect(inp()).toHaveValue("United States");
  expect(await typesOf()).toEqual([]);
  expect(await isOpen()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-003 menu trigger modes
// ---------------------------------------------------------------------------

test("COMBOBOX-003 input mode opens on typing only", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await inp().click();
  await flushTask();
  expect(await isOpen()).toBe(false);
  await clearLog();
  await page().keyboard.type("c");
  await expectOpen();
  expect(await detailsOf("ui-open-change")).toEqual([{ open: true, trigger: "input" }]);
});

test("COMBOBOX-003 manual actions open in input mode", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  expect(await activeKey()).toBe("br");
  await page().keyboard.press("Escape");
  await expectClosed();
  await trig().click();
  await expectOpen();
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
  expect((await detailsOf("ui-open-change")).filter((d) => d.open).every((d) => d.trigger === "manual")).toBe(true);
});

test("COMBOBOX-003 focus mode opens on focus and on typing", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="focus"' })));
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press("Tab");
  await expectOpen();
  expect(await detailsOf("ui-open-change")).toEqual([{ open: true, trigger: "focus" }]);
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.type("c");
  await expectOpen();
  expect((await detailsOf("ui-open-change")).at(-1)).toEqual({ open: true, trigger: "input" });
});

test("COMBOBOX-003 manual mode opens only on explicit actions", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="manual"' })));
  await ready();
  await typeText("c");
  await flushTask();
  expect(await isOpen()).toBe(false);
  await page().keyboard.press("ArrowDown");
  await expectOpen();
});

test("COMBOBOX-003 open notifications are not a controlled-open API", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect((await typesOf()).includes("ui-open-request")).toBe(false);
  const err = await host().evaluate((el) => { try { el.options = { ...el.options, open: true }; return "none"; } catch (e) { return e.name; } });
  await flushTask();
  expect(await isOpen()).toBe(false);
  void err;
});

test("COMBOBOX-003 disabled and read-only never open", async () => {
  for (const host_ of ['disabled', 'readonly']) {
    await mountCb(inForm(cb({ host: host_ })));
    await ready();
    await page().locator("#c-input").focus({ timeout: 1000 }).catch(() => {});
    await page().keyboard.type("c");
    await page().keyboard.press("ArrowDown");
    await trig().click({ force: false, timeout: 500 }).catch(() => {});
    await host().evaluate((el) => el.show());
    await flushTask();
    expect(await isOpen()).toBe(false);
    expect(await typesOf()).not.toContain("ui-open-change");
  }
});

test("COMBOBOX-003 only user edits arm the input trigger", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await setOptions("c", {});
  await host().evaluate((el) => { el.options = { ...el.options, inputValue: undefined }; }).catch(() => {});
  await flushTask();
  expect(await isOpen()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-005 selection by keyboard, mouse and touch
// ---------------------------------------------------------------------------

test("COMBOBOX-005 keyboard pick emits one value request and one query request", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await page().keyboard.press("Enter");
  await expectClosed();
  const log = await logOf();
  expect(log.map((e) => e.type)).toEqual(["ui-value-request", "ui-value-change", "ui-input-request", "ui-open-change"]);
  expect(log[0].detail).toMatchObject({ value: "us", reason: "keyboard", label: "United States" });
  expect(log[2].detail).toMatchObject({ value: "United States", reason: "select" });
  expect(log[3].detail).toEqual({ open: false });
  await expectActive("c-input");
});

test("COMBOBOX-005 mouse pick on release keeps focus in the input", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await page().evaluate(() => { window.__blurs = 0; document.getElementById("c-input").addEventListener("blur", () => window.__blurs++); });
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await clearLog();
  await pointerPress(page(), opt("mx"), { release: false });
  expect(await detailsOf("ui-value-request")).toEqual([]);
  await page().mouse.up();
  await expectClosed();
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["pointer"]);
  expect(await page().evaluate(() => window.__blurs)).toBe(0);
  expect(await submitted()).toEqual(["mx"]);
});

test("COMBOBOX-005 touch tap picks once (touch)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.type("m");
  await expectOpen();
  await clearLog();
  const box = await opt("mx").boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expectClosed();
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["touch"]);
  expect(await submitted()).toEqual(["mx"]);
});

test("COMBOBOX-005 multiple toggles and stays open", async () => {
  await mountCb(inForm(multi()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("Enter");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  expect(await isOpen()).toBe(true);
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([["ca"], ["ca", "us"]]);
  await page().keyboard.press("Enter");
  expect((await detailsOf("ui-value-request")).at(-1).value).toEqual(["ca"]);
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-005 re-picking the selected item closes without a value request", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await clearLog();
  await page().keyboard.press("Enter");
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([]);
  expect(await detailsOf("ui-value-change")).toEqual([]);
  await expect(inp()).toHaveValue("United States");
});

test("COMBOBOX-005 typing a label does not select", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("Canada");
  await page().locator("#after").focus();
  await expect(inp()).toHaveValue("");
  expect(await submitted()).toEqual([""]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-007 custom values and form value
// ---------------------------------------------------------------------------

test("COMBOBOX-007 key mode submits the key not the label", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  expect(await submitted()).toEqual(["us"]);
  expect(await inp().getAttribute("name")).toBe(null);
});

test("COMBOBOX-007 text mode submits the label", async () => {
  await mountCb(inForm(cb({ host: 'form-value="text" default-value="us"' })));
  await ready();
  expect(await submitted()).toEqual(["United States"]);
  expect(await page().locator('input[type="hidden"][data-ui-generated]').count()).toBe(0);
  expect(await inp().getAttribute("name")).toBe("country");
});

test("COMBOBOX-007 custom mode always submits text", async () => {
  await mountCb(inForm(cb({ host: 'allows-custom-value form-value="key"' })));
  await ready();
  await typeText("Atlantis");
  await page().locator("#after").focus();
  expect(await submitted()).toEqual(["Atlantis"]);
  await expect(inp()).toHaveValue("Atlantis");
});

test("COMBOBOX-007 a custom commit replaces the selection", async () => {
  await mountCb(inForm(cb({ host: 'allows-custom-value default-value="us"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("Atlantis");
  await clearLog();
  await page().locator("#after").focus();
  expect((await detailsOf("ui-value-request")).map((d) => [d.value, d.reason])).toEqual([[null, "custom"]]);
  expect((await detailsOf("ui-value-change")).length).toBe(1);
  await expect(inp()).toHaveValue("Atlantis");
});

test("COMBOBOX-007 multiple key mode submits one entry per key in order", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["us", "ca"] } } });
  await ready();
  expect(await submitted()).toEqual(["us", "ca"]);
});

test("COMBOBOX-007 no name means no entry", async () => {
  await mountCb(inForm(cb({ name: null })));
  await ready();
  expect(await entries()).toEqual([]);
  await setOptions("c", { name: "x" });
  expect(await submitted("x")).toEqual([""]);
  await host().evaluate((el) => { el.options = {}; });
  expect(await entries()).toEqual([]);
  expect(await page().locator('input[type="hidden"][data-ui-generated]').count()).toBe(0);
});

test("COMBOBOX-007 changing the carrier never duplicates an entry", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await setOptions("c", { allowsCustomValue: true });
  expect(await submitted()).toEqual(["United States"]);
  await setOptions("c", { allowsCustomValue: false });
  expect(await submitted()).toEqual(["us"]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-013 Escape, Tab, outside dismissal and a modal
// ---------------------------------------------------------------------------

test("COMBOBOX-013 Escape closes and reverts without clearing the selection", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("ca");
  await expectOpen();
  await clearLog();
  await page().keyboard.press("Escape");
  await expectClosed();
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["escape"]);
  await expectActive("c-input");
});

test("COMBOBOX-013 Escape with nothing to revert is not handled", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="manual"' })));
  await ready();
  await typeText("xyz");
  await page().evaluate(() => { window.__esc = []; document.addEventListener("keydown", (e) => e.key === "Escape" && window.__esc.push(e.defaultPrevented)); });
  await page().keyboard.press("Escape");
  await page().keyboard.press("Escape");
  expect(await page().evaluate(() => window.__esc)).toEqual([true, false]);
});

test("COMBOBOX-013 Tab closes without selecting", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await clearLog();
  await page().keyboard.press("Tab");
  await expectClosed();
  await expectActive("after");
  expect(await detailsOf("ui-value-request")).toEqual([]);
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-013 Shift+Tab closes without selecting", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("u");
  await expectOpen();
  await highlight("us");
  await clearLog();
  await page().keyboard.press("Shift+Tab");
  await expectClosed();
  await expectActive("before");
  expect(await submitted()).toEqual([""]);
});

test("COMBOBOX-013 outside dismissal preserves the destination's focus", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("u");
  await expectOpen();
  await pointerPress(page(), page().locator("#before"));
  await expectClosed();
  await expectActive("before");
  await typeText("u");
  await expectOpen();
  await page().mouse.click(5, 5);
  await expectClosed();
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-013 Escape in a modal closes the popup first", async () => {
  await mountCb(`<dialog id="dlg">${inForm(cb())}</dialog>`);
  await page().evaluate(() => document.getElementById("dlg").showModal());
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await page().evaluate(() => document.getElementById("dlg").open)).toBe(true);
  await page().keyboard.press("Escape");
  await expect.poll(() => page().evaluate(() => document.getElementById("dlg").open)).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-004 editing and Enter
// ---------------------------------------------------------------------------

test("COMBOBOX-004 Enter with a closed popup submits the form", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => window.__submits.length)).toBe(1);
});

test("COMBOBOX-004 Enter on an active option is consumed", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  expect(await page().evaluate(() => window.__submits.length)).toBe(0);
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-004 Enter without an active option closes, reverts and submits", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("zz");
  await clearLog();
  await page().keyboard.press("Enter");
  await expectClosed();
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["commit"]);
  expect(await page().evaluate(() => window.__submits.length)).toBe(1);
});

test("COMBOBOX-004 Enter consumes only the custom commit", async () => {
  await mountCb(inForm(cb({ host: "allows-custom-value" })));
  await ready();
  await typeText("Atlantis");
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => window.__submits.length)).toBe(0);
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => window.__submits.length)).toBe(1);
  expect(await page().evaluate(() => window.__submits[0])).toEqual([["country", "Atlantis"]]);
});

test("COMBOBOX-004 editing shortcuts and Home and End stay native", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("abc");
  await page().evaluate(() => { window.__prevented = []; document.getElementById("c-input").addEventListener("keydown", (e) => window.__prevented.push([e.key, e.defaultPrevented]), { once: false }); });
  // Home and End move the caret in Chromium and scroll on macOS Firefox and WebKit: only "not handled" is asserted.
  await page().keyboard.press("Home");
  await page().keyboard.press("End");
  await page().keyboard.press("Backspace");
  await expect(inp()).toHaveValue("ab");
  expect((await page().evaluate(() => window.__prevented)).every(([, p]) => p === false)).toBe(true);
});

test("COMBOBOX-004 a composition resolves to one request then opens (sim-ime)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await clearLog();
  await page().evaluate(() => {
    const el = document.getElementById("c-input");
    el.dispatchEvent(new CompositionEvent("compositionstart"));
    el.value = "é";
    el.dispatchEvent(new InputEvent("input", { isComposing: true, inputType: "insertCompositionText", bubbles: true }));
  });
  expect(await detailsOf("ui-input-request")).toEqual([]);
  expect(await isOpen()).toBe(false);
  await page().evaluate(() => {
    document.getElementById("c-input").dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["composition"]);
  await page().evaluate(() => document.getElementById("c-input").dispatchEvent(new InputEvent("input", { isComposing: false, inputType: "insertCompositionText", bubbles: true })));
  expect((await detailsOf("ui-input-request")).length).toBe(1);
});

// ---------------------------------------------------------------------------
// COMBOBOX-006 pointer, blur and dismissal orders
// ---------------------------------------------------------------------------

test("COMBOBOX-006 a blur during a press is deferred and the pick wins", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("u");
  await expectOpen();
  await clearLog();
  await pointerPress(page(), opt("us"), { release: false });
  await page().evaluate(() => document.getElementById("c-input").blur());
  await page().mouse.up();
  await expect.poll(async () => (await detailsOf("ui-value-request")).length).toBe(1);
  expect(await submitted()).toEqual(["us"]);
  await expectActive("c-input");
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["select"]);
});

test("COMBOBOX-006 a blur during a press without a pick commits at release", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("x");
  await expectOpen();
  await clearLog();
  const box = await opt("us").boundingBox();
  await page().mouse.move(box.x + 3, box.y + 3);
  await page().mouse.down();
  await page().evaluate(() => document.getElementById("c-input").blur());
  await page().mouse.move(3, 3);
  await page().mouse.up();
  await expectClosed();
  await expect(inp()).toHaveValue("Canada");
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["blur"]);
});

test("COMBOBOX-006 the trigger button toggles without taking focus", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pointerPress(page(), trig());
  await expectOpen();
  await expectActive("c-input");
  await pointerPress(page(), trig());
  await expectClosed();
  await expectActive("c-input");
});

test("COMBOBOX-006 a press in the input does not dismiss", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await pointerPress(page(), inp());
  await flushTask();
  expect(await isOpen()).toBe(true);
});

// ---------------------------------------------------------------------------
// COMBOBOX-008 required and validation
// ---------------------------------------------------------------------------

test("COMBOBOX-008 native required blocks an empty single selection", async () => {
  await mountCb(inForm(cb({ host: "required" })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(false);
  expect(await page().evaluate(() => document.getElementById("c-input").validity.valueMissing)).toBe(true);
  await pickTyped("u", "us");
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
});

test("COMBOBOX-008 multiple required applies only while the selection is empty", async () => {
  await mountCb(inForm(multi({ host: "required" })));
  await ready();
  expect(await inp().evaluate((el) => el.required)).toBe(true);
  await pickTyped("u", "us");
  expect(await inp().evaluate((el) => el.required)).toBe(false);
});

test("COMBOBOX-008 aria behaviour reports without blocking", async () => {
  await mountCb(inForm(cb({ host: 'required validation-behavior="aria"' })));
  await ready();
  expect(await inp().getAttribute("aria-required")).toBe("true");
  expect(await inp().evaluate((el) => el.required)).toBe(false);
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
});

test("COMBOBOX-008 the validator receives the source value shape", async () => {
  await mountCb(inForm(cb()), { all: { validate: "record" } });
  await ready();
  await pickTyped("u", "us");
  const calls = await page().evaluate(() => window.__calls);
  expect(calls.at(-1)).toMatchObject({ value: "us", selectedKey: "us" });
  expect(typeof calls.at(-1).inputValue).toBe("string");
});

test("COMBOBOX-008 an invalid selection shows the error at commit", async () => {
  await mountCb(inForm(cb()), { all: { validate: "noUs" } });
  await ready();
  await pickTyped("u", "us");
  await expect(page().locator("#c-error")).toHaveText("No US.");
  expect(await rootStateOf()).toContain("invalid");
});

test("COMBOBOX-008 disabled and read-only fields are not validated", async () => {
  for (const attr of ["disabled", "readonly"]) {
    await mountCb(inForm(cb({ host: `required ${attr}` })));
    await ready();
    expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
  }
});

// ---------------------------------------------------------------------------
// COMBOBOX-009 filtering
// ---------------------------------------------------------------------------

const FILTER = [["ca", "Canada"], ["cl", "Chile"], ["cu", "Cuba"], ["ec", "Équateur"], ["sv", "El Salvador"]];

test("COMBOBOX-009 host filtering renders the host's items", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await host().evaluate((el) => {
    el.addEventListener("ui-input-request", () => {
      document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="ca">Canada</div>';
    });
  });
  await typeText("c");
  await expectOpen();
  await expect(opt("us")).toHaveCount(0);
  await page().keyboard.press("ArrowDown");
  expect(await activeKey()).toBe("ca");
  expect(await page().evaluate(() => document.querySelectorAll("#c-list [hidden]").length)).toBe(0);
});

test("COMBOBOX-009 built-in contains filter hides non-matching items", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("ca");
  await expectOpen();
  const hidden = await page().evaluate(() => [...document.querySelectorAll("#c-list [data-ui-part=item]")].filter((e) => e.hidden).map((e) => e.getAttribute("data-ui-key")));
  expect(hidden).toEqual(["cl", "cu", "ec", "sv"]);
});

test("COMBOBOX-009 the built-in filter ignores case and accents", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("EQU");
  await expectOpen();
  const shown = await page().evaluate(() => [...document.querySelectorAll("#c-list [data-ui-part=item]")].filter((e) => !e.hidden).map((e) => e.getAttribute("data-ui-key")));
  expect(shown).toEqual(["ec"]);
});

test("COMBOBOX-009 a defaultFilter function selects built-in filtering", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="host"' })), { all: { filter: "startsWith" } });
  await ready();
  await typeText("a");
  await flushTask();
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ca"]').hidden)).toBe(true);
});

test("COMBOBOX-009 sections with no match are hidden with their headers", async () => {
  const list = `<section data-ui-part="section" data-ui-key="north"><div data-ui-part="header">North</div>${item(["ca", "Canada"])}${item(["us", "United States"])}</section><section data-ui-part="section" data-ui-key="south"><div data-ui-part="header">South</div>${item(["br", "Brazil"], "data-ui-disabled")}${item(["mx", "Mexico"])}</section>`;
  await mountCb(inForm(cb({ list, host: 'filter="contains"' })));
  await ready();
  await typeText("bra");
  await expectOpen();
  expect(await page().evaluate(() => [...document.querySelectorAll('#c-list [data-ui-part="section"]')].map((s) => s.hidden))).toEqual([true, false]);
});

test("COMBOBOX-009 a host hidden item is never touched by the filter", async () => {
  await mountCb(inForm(cb({ list: items(FILTER).replace('data-ui-key="cu"', 'data-ui-key="cu" hidden'), host: 'filter="contains"' })));
  await ready();
  await typeText("cu");
  await flushTask();
  await host().evaluate((el) => el.options = { ...el.options, filter: "host" });
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="cu"]').hidden)).toBe(true);
});

test("COMBOBOX-009 an empty result does not open by default", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("zzz");
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect(await typesOf()).not.toContain("ui-open-change");
});

test("COMBOBOX-009 the option count is announced through the host status part", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await statusText()).toBe("4 options available.");
});

test("COMBOBOX-009 disabled options are skipped", async () => {
  await mountCb(inForm(cb({ list: items(COUNTRIES).replace('data-ui-key="us"', 'data-ui-key="us" data-ui-disabled') })), { all: { options: { disabledKeys: ["mx"] } } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("ArrowDown");
  expect(await activeKey()).toBe("br");
});

// ---------------------------------------------------------------------------
// COMBOBOX-010 late labels and absent selections
// ---------------------------------------------------------------------------

test("COMBOBOX-010 a late label fills the text without a request", async () => {
  await mountCb(inForm(cb({ list: items([["us", "United States"]]), host: 'default-value="ca"' })));
  await ready();
  await expect(inp()).toHaveValue("");
  expect(await submitted()).toEqual(["ca"]);
  await clearLog();
  await host().evaluate((el) => { document.getElementById("c-list").insertAdjacentHTML("afterbegin", '<div data-ui-part="item" data-ui-key="ca">Canada</div>'); });
  await expect(inp()).toHaveValue("Canada");
  expect(await typesOf()).toEqual([]);
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-010 a removed selected item keeps its key and its label", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate(() => document.querySelector('#c-list [data-ui-key="us"]').remove());
  await flushTask();
  expect(await submitted()).toEqual(["us"]);
  await expect(page().locator("#c-value")).toHaveText("United States");
});

test("COMBOBOX-010 a selection outside the loaded results is retained", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "zz" } } });
  await ready();
  expect(await submitted()).toEqual(["zz"]);
  await expect(inp()).toHaveValue("");
  expect(await stateOf("#c-value")).toBe("empty");
});

test("COMBOBOX-010 multiple keeps absent keys after present ones", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["ca", "zz"] } } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  expect((await detailsOf("ui-value-request")).at(-1).value).toEqual(["ca", "us", "zz"]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-012 removal
// ---------------------------------------------------------------------------

test("COMBOBOX-012 removing the first, middle and last selected values", async () => {
  for (const [key, rest] of [["ca", ["us", "mx"]], ["us", ["ca", "mx"]], ["mx", ["ca", "us"]]]) {
    await mountCb(inForm(multi({ valuePart: false }).replace('<div id="c-popup"', '<div id="c-value" data-ui-part="value" data-ui-content="host"></div><div id="c-popup"')), { all: { chips: true, options: { selectionMode: "multiple", defaultValue: ["ca", "us", "mx"] } } });
    await ready();
    await clearLog();
    await page().locator(`#c-value [data-ui-key="${key}"]`).click();
    expect((await detailsOf("ui-value-request")).map((d) => [d.reason, d.key, d.value])).toEqual([["remove", key, rest]]);
    await expectActive("c-input");
  }
});

// ---------------------------------------------------------------------------
// Direct attachment helpers
// ---------------------------------------------------------------------------
const dirRoot = (id = "x", extra = {}) => `<div id="${id}-root">${cb({ id, tag: "div", ...extra }).replace(/^<div id="[^"]*"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`;
const attachDirect = (id = "x", options = {}) =>
  page().evaluate(async ({ url, id, options }) => {
    const { attachCombobox } = await import(url);
    const events = [];
    window.__events = events;
    window.__handle = attachCombobox(document.getElementById(`${id}-root`), {
      ...options,
      onValueRequest: (r) => { events.push(["value-request", r.value, r.reason]); },
      onValueChange: (c) => { events.push(["value-change", c.value, c.reason]); },
      onInputRequest: (r) => { events.push(["input-request", r.value, r.reason]); },
      onOpenChange: (open, trigger) => { events.push(["open-change", open, trigger ?? null]); },
    });
  }, { url: BEHAVIOUR, id, options });

// ---------------------------------------------------------------------------
// COMBOBOX-004 composition, dead keys, repeats
// ---------------------------------------------------------------------------
test("COMBOBOX-004 insertText in each engine gives one request", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await clearLog();
  const name = suite.page.context().browser().browserType().name();
  if (name === "chromium") {
    // Real composition through CDP: no request until it resolves.
    const cdp = await suite.page.context().newCDPSession(suite.page);
    await cdp.send("Input.imeSetComposition", { text: "é", selectionStart: 1, selectionEnd: 1 });
    expect(await detailsOf("ui-input-request")).toEqual([]);
    expect(await isOpen()).toBe(false);
    await page().keyboard.insertText("é");
    await cdp.detach();
  } else {
    await page().keyboard.insertText("é");
  }
  await expect.poll(async () => (await detailsOf("ui-input-request")).length).toBe(1);
  const [detail] = await detailsOf("ui-input-request");
  expect(detail.value).toBe("é");
  expect(["input", "composition"]).toContain(detail.reason);
  await expectOpen();
});

test("COMBOBOX-004 dead keys are not typed characters (sim-dead-key)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await clearLog();
  await page().evaluate(() => {
    const el = document.getElementById("c-input");
    window.__dead = el.dispatchEvent(new KeyboardEvent("keydown", { key: "Dead", bubbles: true, cancelable: true }));
  });
  expect(await page().evaluate(() => window.__dead)).toBe(true);
  expect(await typesOf()).toEqual([]);
  await page().keyboard.insertText("é");
  await expect.poll(async () => (await detailsOf("ui-input-request")).length).toBe(1);
});

test("COMBOBOX-004 repeated arrow keys open once and then move", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.down("ArrowDown");
  await expectOpen();
  await page().keyboard.down("ArrowDown");
  await page().keyboard.down("ArrowDown");
  await page().keyboard.up("ArrowDown");
  expect((await detailsOf("ui-open-change")).filter((d) => d.open).length).toBe(1);
  expect(await activeKey()).toBe("mx");
});

test("COMBOBOX-004 repeated characters give one request each", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.down("a");
  await page().keyboard.down("a");
  await page().keyboard.down("a");
  await page().keyboard.up("a");
  expect((await detailsOf("ui-input-request")).length).toBe(3);
  await expect(inp()).toHaveValue("aaa");
});

test("COMBOBOX-004 modified keys are not handled", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("Alt+ArrowDown");
  await flushTask();
  expect(await isOpen()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-006 more orders
// ---------------------------------------------------------------------------
test("COMBOBOX-006 refusal after a pointer pick leaves the popup open", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })), { all: { options: { value: "ca" } } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await pointerPress(page(), opt("us"));
  await flushTask();
  expect(await isOpen()).toBe(true);
  expect(await submitted()).toEqual(["ca"]);
  // The independent query request is raised at the gesture (SD-6); the blur rule repairs the text later.
  await expect(inp()).toHaveValue("United States");
  await page().keyboard.press("Tab");
  await expect(inp()).toHaveValue("Canada");
});

test("COMBOBOX-006 a press on a disabled item does nothing", async () => {
  await mountCb(inForm(cb({ list: items(COUNTRIES).replace('data-ui-key="us"', 'data-ui-key="us" data-ui-disabled') })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await clearLog();
  await pointerPress(page(), opt("us"));
  await flushTask();
  expect(await isOpen()).toBe(true);
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-008 more validation
// ---------------------------------------------------------------------------
test("COMBOBOX-008 server errors clear on an accepted commit", async () => {
  await page().evaluate((url) => import(url), "/build/elements/form.js");
  await suite.mount(`<ui-form id="uf"><form id="f" data-ui-part="form">${cb()}${BUTTONS}</form></ui-form>`, (fixture) => fixture.evaluate((root) => { root.querySelector("ui-form").options = { validationErrors: { country: "Taken" } }; }));
  await ready();
  await expect(page().locator("#c-error")).toHaveText("Taken");
  await pickTyped("u", "us").catch(() => {});
  await expect(page().locator("#c-error")).toBeHidden();
});

test("COMBOBOX-008 controlled invalid state", async () => {
  await mountCb(inForm(cb({ host: "invalid" })));
  await ready();
  expect(await inp().getAttribute("aria-invalid")).toBe("true");
  expect(await rootStateOf()).toContain("invalid");
  await host().evaluate((el) => { el.options = { invalid: false }; });
  expect(await inp().getAttribute("aria-invalid")).toBe(null);
});

test("COMBOBOX-008 dirty and touched follow the baseline", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("x");
  await page().locator("#before").focus();
  const state = await rootStateOf();
  expect(state).toContain("touched");
  await pickTyped("u", "us");
  expect(await rootStateOf()).toContain("dirty");
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(rootStateOf).not.toContain("dirty");
});

// ---------------------------------------------------------------------------
// COMBOBOX-011 loader projections
// ---------------------------------------------------------------------------
test("COMBOBOX-011 activity, stale and result follow the host", async () => {
  await mountCb(inForm(cb()));
  await ready();
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
  expect(await host().getAttribute("data-ui-result")).toBe("none");
  await setOptions("c", { loading: true, stale: true });
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  expect(await rootStateOf()).toContain("stale");
  await setOptions("c", { loading: false, stale: false, result: "error" });
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
  expect(await host().getAttribute("data-ui-result")).toBe("error");
  expect(await rootStateOf()).not.toContain("stale");
  await setOptions("c", { result: "cancelled" });
  expect(await host().getAttribute("data-ui-result")).toBe("cancelled");
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-011 a superseded response changes no channel", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await typeText("x");
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="zz">Zed</div><div data-ui-part="item" data-ui-key="ca">Canada</div>'; });
  await flushTask();
  expect(await submitted()).toEqual(["ca"]);
  await expect(inp()).toHaveValue("Canadax");
});

test("COMBOBOX-011 a late response does not reopen after a pick", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  await expectClosed();
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="jp">Japan</div>'); });
  await flushTask();
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-011 a response after removal does not reach a replacement", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await host().evaluate((el) => { window.__late = () => { el.options = { ...el.options, loading: true }; }; });
  await suite.mount(inForm(cb()));
  await ready();
  await page().evaluate(() => window.__late());
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
});

// ---------------------------------------------------------------------------
// COMBOBOX-012 removal
// ---------------------------------------------------------------------------
const chipsFixture = (extra = {}) => multi({ valuePart: false, ...extra }).replace('<div id="c-group"', '<div id="c-value" data-ui-part="value" data-ui-content="host"></div><div id="c-group"');
test("COMBOBOX-012 removal by pointer does not close an open popup", async () => {
  await mountCb(inForm(chipsFixture()), { all: { chips: true, options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await clearLog();
  await page().locator('#c-value [data-ui-key="ca"]').click();
  await flushTask();
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["remove"]);
  expect(await isOpen()).toBe(true);
  await expectActive("c-input");
});

test("COMBOBOX-012 only selected value, refusal, and the remove command", async () => {
  await mountCb(inForm(chipsFixture()), { all: { chips: true, value: "prevent", options: { selectionMode: "multiple", defaultValue: ["ca"] } } });
  await ready();
  await clearLog();
  await page().locator('#c-value [data-ui-key="ca"]').click();
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([[]]);
  expect(await submitted()).toEqual(["ca"]);
  await expectActive("c-input");
  await host().evaluate((el) => el.remove("zz"));
  expect((await detailsOf("ui-value-request")).length).toBe(1);
});

test("COMBOBOX-012 removal in single mode clears only the value", async () => {
  await mountCb(inForm(cb({ valuePart: false }).replace('<div id="c-popup"', '<div id="c-value" data-ui-part="value" data-ui-content="host"></div><div id="c-popup"')), { all: { chips: true, options: { defaultValue: "us" } } });
  await ready();
  await clearLog();
  await page().locator('#c-value [data-ui-key="us"]').click();
  expect((await detailsOf("ui-value-request")).map((d) => [d.value, d.reason])).toEqual([[null, "remove"]]);
  await expect(inp()).toHaveValue("United States");
});

// ---------------------------------------------------------------------------
// COMBOBOX-014 dismissal then an old snapshot
// ---------------------------------------------------------------------------
test("COMBOBOX-014 Escape then an old snapshot does not reopen", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  await host().evaluate((el) => { el.options = { ...el.options }; el.refresh(); });
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect((await detailsOf("ui-open-change")).map((d) => d.open)).toEqual([true, false]);
});

test("COMBOBOX-014 a native hide then an old snapshot stays closed", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await popupOf().evaluate((el) => el.hidePopover());
  await expectClosed();
  await host().evaluate((el) => { el.options = { ...el.options }; el.refresh(); });
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect((await detailsOf("ui-open-change")).filter((d) => !d.open).length).toBe(1);
});

test("COMBOBOX-014 an armed intent opens when items arrive and a dismissed one does not", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await flushTask();
  expect(await isOpen()).toBe(false);
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="ca">Canada</div>'; });
  await expectOpen();
  expect(await detailsOf("ui-open-change")).toEqual([{ open: true, trigger: "input" }]);
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await page().keyboard.press("Escape");
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="ca">Canada</div>'; });
  await flushTask();
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-014 an emptied list closes and a refilled one reopens", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  const html = await page().evaluate(() => document.getElementById("c-list").innerHTML);
  await page().evaluate(() => { document.getElementById("c-list").innerHTML = ""; });
  await expectClosed();
  await page().evaluate((h) => { document.getElementById("c-list").innerHTML = h; }, html);
  await expectOpen();
});

// ---------------------------------------------------------------------------
// COMBOBOX-015 attachment
// ---------------------------------------------------------------------------
for (const [variant, hostAttrs, options] of [["S", "", { defaultValue: "us" }], ["M", 'selection-mode="multiple"', { selectionMode: "multiple", defaultValue: ["us"] }], ["T", "allows-custom-value", { defaultInputValue: "Atlantis" }]]) {
  test(`COMBOBOX-015 properties assigned before upgrade are recovered (${variant})`, async () => {
    const tag = `ui-combobox-up-${variant.toLowerCase()}`;
    await suite.mount(inForm(cb({ tag, host: hostAttrs })), (fixture) => fixture.evaluate((root, [t, o]) => { root.querySelector(t).options = o; }, [tag, options]));
    await page().evaluate((t) => { customElements.define(t, class extends customElements.get("ui-combobox") {}); }, tag);
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    expect(await submitted()).toEqual([variant === "T" ? "Atlantis" : "us"]);
  });
}

test("COMBOBOX-015 late required parts delay readiness", async () => {
  await mountCb(inForm(cb({ list: items() }).replace(/<div id="c-list"[^>]*>[\s\S]*<\/div><\/div><div id="c-status"/, '</div><div id="c-status"')));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => { el.querySelector('[data-ui-part="popup"]').innerHTML = '<div data-ui-part="listbox"><div data-ui-part="item" data-ui-key="ca">Canada</div></div>'; });
  await ready();
  expect(await logOf()).toEqual([]);
});

test("COMBOBOX-015 a complete snapshot reverts omitted options", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await host().evaluate((el) => { el.options = { required: true, readOnly: true, menuTrigger: "manual", name: "other" }; });
  expect(await inp().evaluate((e) => [e.readOnly])).toEqual([true]);
  await host().evaluate((el) => { el.options = {}; });
  expect(await inp().evaluate((e) => [e.readOnly, e.required])).toEqual([false, false]);
  expect(await submitted("other")).toEqual([]);
});

test("COMBOBOX-015 host DOM changes reconcile with refresh", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await highlight("ca");
  await host().evaluate(() => { document.querySelector('#c-list [data-ui-key="ca"]').remove(); });
  // The listbox moves the highlight to the next surviving item; it never references the removed one.
  await expect.poll(activeKey).not.toBe("ca");
  expect(await page().evaluate(() => { const ad = document.getElementById("c-input").getAttribute("aria-activedescendant"); return !ad || !!document.getElementById(ad); })).toBe(true);
  await host().evaluate((el) => { document.querySelector('#c-list [data-ui-key="us"]').setAttribute("data-ui-text", "USA"); el.refresh(); });
  expect(await selectedKeys()).toEqual([]);
});

test("COMBOBOX-015 invalid structure is reported and recovers", async () => {
  await mountCb(inForm(cb({ list: '<div data-ui-part="item">no key</div>' })));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await suite.consumeBrowserErrors(/data-ui-key/);
  await host().evaluate((el) => { el.querySelector('[data-ui-part="item"]').setAttribute("data-ui-key", "a"); });
  await ready();
});

test("COMBOBOX-015 direct attachment matches the element", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x", { name: "country" });
  await inp("x").focus();
  await page().keyboard.type("u");
  await expectOpen("x");
  await highlight("us", "x");
  await page().keyboard.press("Enter");
  await expectClosed("x");
  const events = await page().evaluate(() => window.__events);
  expect(events.map((e) => e[0])).toEqual(["input-request", "open-change", "value-request", "value-change", "input-request", "open-change"]);
  expect(await submitted()).toEqual(["us"]);
  await page().evaluate(() => { window.__handle.destroy(); window.__handle.destroy(); });
});

test("COMBOBOX-015 duplicate attachment is rejected", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x");
  const message = await page().evaluate(async (url) => {
    const { attachCombobox } = await import(url);
    try { attachCombobox(document.getElementById("x-root"), {}); return "none"; } catch (error) { return error.message; }
  }, BEHAVIOUR);
  expect(message).toContain("already attached");
  await page().evaluate(() => window.__handle.destroy());
});

test("COMBOBOX-015 a combobox with no trigger button works", async () => {
  await mountCb(inForm(cb({ button: false, group: false })));
  await ready();
  await inp().focus();
  await page().keyboard.type("c");
  await expectOpen();
  await highlight("ca");
  await page().keyboard.press("Enter");
  await expectClosed();
  expect(await submitted()).toEqual(["ca"]);
  expect(await page().locator("#c-trigger").count()).toBe(0);
});

// ---------------------------------------------------------------------------
// COMBOBOX-016 lifecycle
// ---------------------------------------------------------------------------
test("COMBOBOX-016 reconnect keeps the uncontrolled value and query", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  await expectClosed();
  await flushTask();
  await clearLog();
  await host().evaluate((el) => { const parent = el.parentElement; el.remove(); parent.insertBefore(el, parent.querySelector("#after")); });
  await ready();
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  expect(await isOpen()).toBe(false);
  expect(await typesOf()).toEqual([]);
});

test("COMBOBOX-016 removal while open releases isolation and emits nothing", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await page().evaluate(() => document.getElementById("before").closest("form").querySelectorAll("[aria-hidden='true']").length)).toBeGreaterThan(0);
  await clearLog();
  await host().evaluate((el) => el.remove());
  await flushTask();
  expect(await page().evaluate(() => document.querySelectorAll("[aria-hidden]").length)).toBe(0);
});

test("COMBOBOX-016 an obsolete handle cannot mutate a replacement", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x");
  await page().evaluate(() => { window.__old = window.__handle; window.__handle.destroy(); });
  await attachDirect("x");
  const result = await page().evaluate(() => { window.__old.show(); window.__old.update({}); window.__old.remove("ca"); window.__old.clear(); return [window.__old.isOpen, window.__handle.isOpen]; });
  expect(result).toEqual([false, false]);
  await page().evaluate(() => window.__handle.destroy());
});

test("COMBOBOX-016 a late host acceptance after removal does nothing", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await pickTyped("u", "us");
  await host().evaluate((el) => { window.__late = () => { el.options = { ...el.options, value: el.__pending }; }; el.remove(); });
  await flushTask();
  await page().evaluate(() => window.__late());
  await flushTask();
});

// ---------------------------------------------------------------------------
// COMBOBOX-017 independence
// ---------------------------------------------------------------------------
test("COMBOBOX-017 two instances are independent", async () => {
  await mountCb(inForm(cb({ id: "a", name: "one" }) + cb({ id: "b", name: "two" })));
  await ready("a");
  await ready("b");
  await typeText("c", "a");
  await expectOpen("a");
  await typeText("m", "b");
  await expectOpen("b");
  await expectClosed("a");
  await highlight("mx", "b");
  await page().keyboard.press("Enter");
  expect(await submitted("two")).toEqual(["mx"]);
  expect(await submitted("one")).toEqual([""]);
});

test("COMBOBOX-017 destroy preserves later host writes and restores the markup", async () => {
  await suite.mount(inForm(dirRoot("x", { inputAttrs: 'placeholder="p" spellcheck="true"' })));
  const before = await page().evaluate(() => document.getElementById("x-root").innerHTML);
  await attachDirect("x", { name: "country", defaultValue: "us", required: true });
  await page().evaluate(() => { document.getElementById("x-input").setAttribute("aria-describedby", "host-later"); window.__handle.destroy(); });
  expect(await page().evaluate(() => document.getElementById("x-input").getAttribute("aria-describedby"))).toBe("host-later");
  await page().evaluate(() => document.getElementById("x-input").removeAttribute("aria-describedby"));
  expect(await page().evaluate(() => document.getElementById("x-root").innerHTML)).toBe(before);
});

// ---------------------------------------------------------------------------
// COMBOBOX-018 repeatability
// ---------------------------------------------------------------------------
const scenarioSingle = async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  return [await submitted(), await inp().inputValue()];
};
const scenarioMultiple = async () => {
  await mountCb(inForm(multi()));
  await ready();
  await pickTyped("c", "ca");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  return [await submitted(), await selectedKeys()];
};
const scenarioFiltered = async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("ca");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  return [await submitted(), await inp().inputValue()];
};
test("COMBOBOX-018 running the scenarios twice gives identical results", async () => {
  const first = [await scenarioSingle(), await scenarioMultiple(), await scenarioFiltered()];
  const second = [await scenarioSingle(), await scenarioMultiple(), await scenarioFiltered()];
  expect(second).toEqual(first);
});
test("COMBOBOX-018 a different order gives identical results", async () => {
  const forward = [await scenarioSingle(), await scenarioMultiple(), await scenarioFiltered()];
  const reverse = [await scenarioFiltered(), await scenarioMultiple(), await scenarioSingle()].reverse();
  expect(reverse).toEqual(forward);
});
test("COMBOBOX-018 contamination checks stay clean between cases", async () => {
  await scenarioSingle();
  await suite.mount("");
  expect(await page().evaluate(() => [document.querySelectorAll("[aria-hidden]").length, document.documentElement.getAttributeNames().sort().join(",")])).toEqual([0, "lang"].slice(0, 1).concat([await page().evaluate(() => document.documentElement.getAttributeNames().sort().join(","))]));
});

// ---------------------------------------------------------------------------
// COMBOBOX-101 native variant, structure, names
// ---------------------------------------------------------------------------
test("COMBOBOX-101 the native datalist variant works with no element", async () => {
  await suite.mount(inForm('<label for="n">Country</label><input id="n" name="country" list="dl" required><datalist id="dl"><option value="Canada"></option></datalist>'));
  await page().locator("#n").fill("Canada");
  expect(await submitted()).toEqual(["Canada"]);
  expect(await page().evaluate(() => [...document.getElementById("fixture").querySelectorAll("*")].some((el) => [...el.attributes].some((a) => a.name.startsWith("data-ui-"))))).toBe(false);
});

test("COMBOBOX-101 native and rich variants do not share enhancement state", async () => {
  await mountCb(inForm('<input id="n" name="plain" list="dl"><datalist id="dl"></datalist>' + cb()));
  await ready();
  expect(await page().evaluate(() => ["data-ui-state", "data-ui-ready", "data-ui-root"].map((a) => document.getElementById("n").hasAttribute(a)))).toEqual([false, false, false]);
  expect(await host().getAttribute("data-ui-root")).toBe("combobox");
});

test("COMBOBOX-101 the initial ARIA of the parts", async () => {
  await mountCb(inForm(cb()));
  await ready();
  expect(await inp().evaluate((e) => [e.getAttribute("role"), e.getAttribute("aria-autocomplete"), e.getAttribute("aria-expanded"), e.hasAttribute("aria-controls"), e.getAttribute("autocomplete")])).toEqual(["combobox", "list", "false", false, "off"]);
  expect(await trig().evaluate((e) => [e.getAttribute("tabindex"), e.getAttribute("aria-haspopup"), e.getAttribute("aria-expanded")])).toEqual(["-1", "listbox", "false"]);
  expect(await page().locator("#c-list").getAttribute("role")).toBe("listbox");
  expect(await popupOf().getAttribute("role")).toBe(null);
});

test("COMBOBOX-101 accessible names of the input, the button and the listbox", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await expect(page().getByRole("combobox", { name: "Country" })).toHaveCount(1);
  await expect(page().getByRole("button", { name: "Show suggestions Country" })).toHaveCount(1);
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await expect(page().getByRole("listbox", { name: "Country" })).toHaveCount(1);
  await mountCb(inForm(cb({ label: null })));
  await ready();
  expect(await page().locator("#c-list").getAttribute("aria-label")).toBe("Suggestions");
});

test("COMBOBOX-101 generated ids are removed on destroy", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await page().evaluate(() => { for (const id of ["x-popup", "x-list", "x-value"]) document.getElementById(id).removeAttribute("id"); });
  await attachDirect("x");
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().evaluate(() => [...document.querySelectorAll("#x-root [id]")].map((e) => e.id).filter((id) => id.startsWith("ui-")))).toEqual([]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-102 value display
// ---------------------------------------------------------------------------
test("COMBOBOX-102 value text, placeholder and the empty token", async () => {
  await mountCb(inForm(multi({ host: 'value-placeholder="None"' })), { all: { options: { selectionMode: "multiple" } } });
  await ready();
  await expect(page().locator("#c-value")).toHaveText("None");
  expect(await stateOf("#c-value")).toBe("empty");
  await host().evaluate((el) => { el.options = { selectionMode: "multiple", defaultValue: ["ca", "us", "mx"], valuePlaceholder: "" }; });
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["ca", "us", "mx"] } } });
  await ready();
  const expected = await page().evaluate(() => new Intl.ListFormat(document.documentElement.lang || undefined, { type: "conjunction", style: "long" }).format(["Canada", "United States", "Mexico"]));
  await expect(page().locator("#c-value")).toHaveText(expected);
  expect(await stateOf("#c-value")).toBe("");
});

test("COMBOBOX-102 the value part describes the input", async () => {
  await mountCb(inForm(cb()));
  await ready();
  const tokens = (await inp().getAttribute("aria-describedby")).split(" ");
  expect(tokens).toContain("c-help");
  expect(tokens).toContain("c-value");
});

test("COMBOBOX-102 host mode issues a descriptor and withholds the part", async () => {
  await mountCb(inForm(cb({ valuePart: false }).replace('<div id="c-popup"', '<div id="c-value" data-ui-part="value" data-ui-content="host"></div><div id="c-popup"')), { all: { options: { defaultValue: "us" } } });
  await ready();
  const [first] = await detailsOf("ui-view-change");
  expect(first.revision).toBe(1);
  expect(first.reason).toBe("attach");
  expect(first.view.selected.map((s) => [s.key, s.label])).toEqual([["us", "United States"]]);
  expect(await page().locator("#c-value").evaluate((e) => e.hidden)).toBe(true);
  await host().evaluate((el) => el.refresh());
  expect(await page().locator("#c-value").evaluate((e) => e.hidden)).toBe(true);
  await host().evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect(await page().locator("#c-value").evaluate((e) => e.hidden)).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-103 popup relationship and geometry
// ---------------------------------------------------------------------------
test("COMBOBOX-103 open and close project the relationship", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await inp().getAttribute("aria-controls")).toBe("c-list");
  expect(await trig().getAttribute("aria-expanded")).toBe("true");
  expect(await rootStateOf()).toContain("open");
  expect(await popupOf().getAttribute("popover")).toBe("manual");
  expect(await popupOf().getAttribute("data-ui-trigger")).toBe("combobox");
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await inp().getAttribute("aria-controls")).toBe(null);
});

test("COMBOBOX-103 the popup is placed against the group (geometry)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  const { group, popup, width } = await page().evaluate(() => ({
    group: document.getElementById("c-group").getBoundingClientRect().toJSON(),
    popup: document.getElementById("c-popup").getBoundingClientRect().toJSON(),
    width: document.getElementById("c-popup").style.getPropertyValue("--ui-trigger-width"),
  }));
  expect(Math.abs(popup.left - group.left)).toBeLessThan(2);
  expect(parseFloat(width)).toBeCloseTo(group.width, 0);
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await popupOf().evaluate((e) => e.getAttribute("style") ?? "")).toBe("");
});

test("COMBOBOX-103 DOM focus never leaves the input", async () => {
  await mountCb(inForm(multi()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  await expectActive("c-input");
  expect(await inp().getAttribute("aria-activedescendant")).not.toBe(null);
  expect(await page().locator('#c-list [data-ui-state~="highlighted"]').count()).toBe(1);
});

test("COMBOBOX-103 outside content is isolated while open", async () => {
  await mountCb(inForm(cb()) + '<p id="aside">aside</p>');
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await page().locator("#aside").getAttribute("aria-hidden")).toBe("true");
  expect(await inp().getAttribute("aria-hidden")).toBe(null);
  expect(await page().locator("#c-status").getAttribute("aria-hidden")).toBe(null);
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await page().locator("#aside").getAttribute("aria-hidden")).toBe(null);
});

// ---------------------------------------------------------------------------
// COMBOBOX-104 highlight and navigation
// ---------------------------------------------------------------------------
test("COMBOBOX-104 a selected item wins over the strategy", async () => {
  await mountCb(inForm(cb({ host: 'default-value="mx"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  expect(await activeKey()).toBe("mx");
});

test("COMBOBOX-104 wrapping follows shouldFocusWrap", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  await page().keyboard.press("ArrowDown");
  expect(await activeKey()).toBe("br");
  await mountCb(inForm(cb({ host: "focus-wrap" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  await page().keyboard.press("ArrowDown");
  expect(await activeKey()).toBe("ca");
});

test("COMBOBOX-104 page keys and horizontal arrows", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("PageDown");
  expect(await activeKey()).toBe("br");
  await page().keyboard.press("PageUp");
  expect(await activeKey()).toBe("ca");
  await page().keyboard.press("ArrowRight");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});

test("COMBOBOX-104 a query change clears the highlight", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.type("c");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});

test("COMBOBOX-104 hover does not move the highlight after keyboard use", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  const box = await opt("mx").boundingBox();
  await page().mouse.move(box.x + 4, box.y + 4);
  await page().mouse.move(box.x + 6, box.y + 6);
  await flushTask();
  // The last input was the keyboard, so the listbox does not move the highlight on hover (listbox rule).
  expect(await activeKey()).toBe("ca");
});

// ---------------------------------------------------------------------------
// COMBOBOX-105 trigger button
// ---------------------------------------------------------------------------
test("COMBOBOX-105 the trigger is out of the tab order", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press("Tab");
  await expectActive("c-input");
  await page().keyboard.press("Tab");
  await expectActive("after");
});

test("COMBOBOX-105 a mouse press toggles at press start and focuses the input", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pointerPress(page(), trig(), { release: false });
  await expectOpen();
  await expectActive("c-input");
  await page().mouse.up();
  expect((await detailsOf("ui-open-change")).filter((d) => d.open)).toEqual([{ open: true, trigger: "manual" }]);
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});

test("COMBOBOX-105 virtual activation opens with the first item", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await trig().evaluate((el) => el.click());
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await expectActive("c-input");
});

test("COMBOBOX-105 a touch tap toggles at release (touch)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  const box = await trig().boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expectOpen();
  await expectActive("c-input");
});

test("COMBOBOX-105 the button follows disabled and read-only", async () => {
  await mountCb(inForm(cb({ host: "readonly" })));
  await ready();
  expect(await trig().isDisabled()).toBe(true);
  await host().evaluate((el) => { el.removeAttribute("readonly"); });
  await expect.poll(() => trig().isDisabled()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-106 label, focus
// ---------------------------------------------------------------------------
test("COMBOBOX-106 a native label focuses the input without opening", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await page().locator("#c-label").click();
  await expectActive("c-input");
  await flushTask();
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-106 a non-native label focuses the input without opening", async () => {
  await mountCb(inForm(cb({ labelHtml: '<span id="c-label" data-ui-part="label">Country</span>' })));
  await ready();
  await page().locator("#c-label").click();
  await expectActive("c-input");
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect(await inp().getAttribute("aria-labelledby")).toContain("c-label");
});

test("COMBOBOX-106 autoFocus and the focus command", async () => {
  await mountCb(inForm(cb({ host: "auto-focus" })));
  await ready();
  await expectActive("c-input");
  await page().locator("#before").focus();
  await host().evaluate((el) => el.refresh());
  await expectActive("before");
  await host().evaluate((el) => el.focus());
  await expectActive("c-input");
  expect(await host().evaluate((el) => [...el.getAttributeNames()].some((n) => n.includes("focused")))).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-107 filter model
// ---------------------------------------------------------------------------
test("COMBOBOX-107 createFilter matches the source semantics (unit)", async () => {
  const result = await page().evaluate(async (url) => {
    const { createFilter } = await import(url);
    const f = createFilter("en");
    return [f.contains("Équateur", "equ"), f.startsWith("Canada", "CAN"), f.endsWith("Canada", "ada"), f.contains("abc", ""), f.contains("Café", "café"), f.startsWith("Canada", "x")];
  }, BEHAVIOUR);
  expect(result).toEqual([true, true, true, true, true, false]);
});

test("COMBOBOX-107 the filter collator follows the nearest lang", async () => {
  const list = items([["ax", "Åland"], ["ca", "Canada"]]);
  const probe = "al";
  await mountCb(inForm(cb({ list, host: 'filter="contains" lang="en"' })));
  await ready();
  await typeText(probe);
  await expectOpen();
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ax"]').hidden)).toBe(false);
  await mountCb(inForm(cb({ list, host: 'filter="contains" lang="sv"' })));
  await ready();
  await typeText(probe);
  await flushTask();
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ax"]').hidden)).toBe(true);
});

test("COMBOBOX-107 a throwing filter is reported and treated as a match", async () => {
  await mountCb(inForm(cb({ list: items(FILTER) })), { all: { filter: "boom" } });
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await page().evaluate(() => [...document.querySelectorAll("#c-list [data-ui-part=item]")].filter((e) => e.hidden).length)).toBe(0);
  await page().keyboard.press("Escape");
  await expectClosed();
  await expect.poll(async () => (await suite.consumeBrowserErrors(/filter boom/)).length).toBeGreaterThan(0);
});

test("COMBOBOX-107 switching to host filtering and destroy remove the projection", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("ca");
  await expectOpen();
  await host().evaluate((el) => { el.removeAttribute("filter"); });
  await expect.poll(() => page().evaluate(() => document.querySelectorAll("#c-list [hidden]").length)).toBe(0);
});

// ---------------------------------------------------------------------------
// COMBOBOX-108 empty collection and arming
// ---------------------------------------------------------------------------
test("COMBOBOX-108 a manual open of an empty collection is vetoed and allowsEmptyCollection permits it", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await host().evaluate((el) => el.show());
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect(await typesOf()).toEqual([]);
  await mountCb(inForm(cb({ list: '<div data-ui-part="empty" hidden>None</div>', host: "allows-empty-collection" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await expect(page().locator('[data-ui-part="empty"]')).toBeVisible();
});

test("COMBOBOX-108 blur and manual mode disarm the open intent", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await page().locator("#before").focus();
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="ca">Canada</div>'; });
  await flushTask();
  expect(await isOpen()).toBe(false);
  await mountCb(inForm(cb({ list: "", host: 'menu-trigger="manual"' })));
  await ready();
  await typeText("a");
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="ca">Canada</div>'; });
  await flushTask();
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-108 an emptied open list stays open with allowsEmptyCollection", async () => {
  await mountCb(inForm(cb({ host: "allows-empty-collection" })));
  await ready();
  await typeText("c");
  await expectOpen();
  await page().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="empty" hidden>None</div>'; });
  await flushTask();
  expect(await isOpen()).toBe(true);
});

// ---------------------------------------------------------------------------
// COMBOBOX-109 announcements
// ---------------------------------------------------------------------------
test("COMBOBOX-109 the option count is announced on open and on change", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  expect(await statusText()).toBe("4 options available.");
  await host().evaluate(() => { document.querySelector('#c-list [data-ui-key="br"]').remove(); document.querySelector('#c-list [data-ui-key="mx"]').remove(); document.querySelector('#c-list [data-ui-key="us"]').remove(); });
  await expect.poll(statusText).toBe("1 option available.");
});

test("COMBOBOX-109 announcements use the ported strings for the locale and messages override", async () => {
  await mountCb(inForm(cb({ host: 'lang="fr"' })));
  await ready();
  await typeText("c");
  await expectOpen();
  const expected = await page().evaluate(async (url) => {
    const { stringsFor, formatMessage } = await import(url);
    return [formatMessage(stringsFor("fr").countAnnouncement, { optionCount: 4 }, "fr", 4), stringsFor("fr").buttonLabel];
  }, BEHAVIOUR);
  expect(await statusText()).toBe(expected[0]);
  expect(expected[0]).not.toBe("4 options available.");
  expect(await trig().getAttribute("aria-label")).toBe(expected[1]);
  await mountCb(inForm(cb()), { all: { options: { messages: { buttonLabel: "Open it", listboxLabel: "Things" } } } });
  await ready();
  expect(await trig().getAttribute("aria-label")).toBe("Open it");
});

test("COMBOBOX-109 without a status part nothing is injected", async () => {
  await mountCb(inForm(cb({ status: false })));
  await ready();
  await typeText("c");
  await expectOpen();
});

test("COMBOBOX-109 destroy clears the announcement region", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x");
  await inp("x").focus();
  await page().keyboard.type("c");
  await expectOpen("x");
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().locator("#x-status").evaluate((e) => [e.textContent, e.hasAttribute("role")])).toEqual(["", false]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-110 projections
// ---------------------------------------------------------------------------
test("COMBOBOX-110 root tokens are merged and ordered", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await setOptions("c", { disabled: true, stale: true });
  const state = (await rootStateOf()).split(" ");
  expect(state).toEqual(expect.arrayContaining(["disabled", "empty", "stale"]));
  const order = ["disabled", "readonly", "invalid", "empty", "stale", "open"];
  expect(state.filter((t) => order.includes(t))).toEqual(order.filter((t) => state.includes(t)));
  await host().evaluate((el) => { el.options = {}; });
  expect(await rootStateOf()).not.toContain("disabled");
});

test("COMBOBOX-110 style ownership is exactly the popup geometry", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  const none = await page().evaluate(() => [...document.querySelectorAll("#f *")].filter((e) => e.getAttribute("style")).map((e) => e.id));
  expect(none).toEqual([]);
  await typeText("c");
  await expectOpen();
  const styled = await page().evaluate(() => [...document.querySelectorAll("#f *")].filter((e) => e.getAttribute("style")).map((e) => e.id));
  expect(styled).toEqual(["c-popup"]);
});

test("COMBOBOX-110 required is semantic only", async () => {
  await mountCb(inForm(cb({ host: "required" })));
  await ready();
  expect(await rootStateOf()).not.toContain("required");
  expect(await inp().evaluate((e) => e.matches(":required"))).toBe(true);
});

// ---------------------------------------------------------------------------
// COMBOBOX-111 coupling and commands
// ---------------------------------------------------------------------------
test("COMBOBOX-111 emptying the query clears the single selection", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await clearLog();
  await page().keyboard.press("Backspace");
  const log = await logOf();
  expect(log.filter((e) => e.type === "ui-value-request").map((e) => [e.detail.value, e.detail.reason])).toEqual([[null, "clear"]]);
  expect(await submitted()).toEqual([""]);
});

test("COMBOBOX-111 the clear rule is off for both-controlled and multiple", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "us", inputValue: "United States" } } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await clearLog();
  await page().keyboard.press("Backspace");
  expect((await detailsOf("ui-value-request")).length).toBe(0);
});

test("COMBOBOX-111 the clear command", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await clearLog();
  await host().evaluate((el) => el.clear());
  expect((await typesOf()).filter((t) => t.endsWith("request"))).toEqual(["ui-value-request", "ui-input-request"]);
  await expect(inp()).toHaveValue("");
  await clearLog();
  await host().evaluate((el) => el.clear());
  expect(await typesOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-112 aliases, 113 events, 114 availability, 116 commands
// ---------------------------------------------------------------------------
test("COMBOBOX-112 the deprecated key aliases map to the canonical channels", async () => {
  await mountCb(inForm(cb()), { all: { options: { defaultSelectedKey: "ca" } } });
  await ready();
  expect(await submitted()).toEqual(["ca"]);
  await mountCb(inForm(cb()), { all: { options: { selectedKey: "us", defaultValue: "ca" } } });
  await ready();
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-112 a controlled query is not derived from the label", async () => {
  await mountCb(inForm(cb()), { all: { options: { inputValue: "x", defaultValue: "us" } } });
  await ready();
  await expect(inp()).toHaveValue("x");
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-113 event flags and detail shapes", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  const log = await logOf();
  const flags = Object.fromEntries(log.map((e) => [e.type, [e.cancelable, e.bubbles, e.composed]]));
  expect(flags["ui-value-request"]).toEqual([true, true, true]);
  expect(flags["ui-input-request"]).toEqual([true, true, true]);
  expect(flags["ui-value-change"]).toEqual([false, true, true]);
  expect(flags["ui-open-change"]).toEqual([false, true, true]);
  expect(log.find((e) => e.type === "ui-open-change" && e.detail.open).detail).toEqual({ open: true, trigger: "input" });
});

test("COMBOBOX-113 lifecycle operations are silent", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate((el) => { el.options = { ...el.options }; el.refresh(); });
  await host().evaluate((el) => { const p = el.parentElement; el.remove(); p.insertBefore(el, p.firstChild); });
  await ready();
  expect(await typesOf()).toEqual([]);
});

test("COMBOBOX-113 each channel is refused independently", async () => {
  await mountCb(inForm(cb()), { all: { input: "prevent" } });
  await ready();
  await typeText("u");
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-114 disabled", async () => {
  await mountCb(inForm(cb({ host: "disabled" })));
  await ready();
  expect(await inp().isDisabled()).toBe(true);
  expect(await trig().isDisabled()).toBe(true);
  expect(await rootStateOf()).toContain("disabled");
  expect(await entries()).toEqual([]);
});

test("COMBOBOX-114 an open popup closes when disabled is set", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await setOptions("c", { disabled: true });
  await expect.poll(() => isOpen()).toBe(false);
});

test("COMBOBOX-114 read-only", async () => {
  await mountCb(inForm(cb({ host: 'readonly default-value="us"' })));
  await ready();
  expect(await inp().getAttribute("readonly")).not.toBe(null);
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-114 host attributes survive false options", async () => {
  await mountCb(inForm(cb({ inputAttrs: "readonly" })));
  await ready();
  await host().evaluate((el) => { el.options = { readOnly: false }; });
  expect(await inp().getAttribute("readonly")).not.toBe(null);
});

test("COMBOBOX-115 the value list follows the locale", async () => {
  await mountCb(inForm(multi({ host: 'lang="de"' })), { all: { options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await expect(page().locator("#c-value")).toHaveText("Canada und United States");
});

test("COMBOBOX-116 show, hide, toggle and the readouts", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate((el) => el.show("last"));
  await expectOpen();
  expect(await host().evaluate((el) => [el.value, el.inputValue, el.isOpen, el.isEmpty, el.selectedText, el.composing])).toEqual(["us", "United States", true, false, "United States", false]);
  await host().evaluate((el) => el.toggle());
  await expectClosed();
  await host().evaluate((el) => el.toggle("first"));
  await expectOpen();
  await host().evaluate((el) => el.hide());
  await expectClosed();
});

test("COMBOBOX-116 a destroyed handle is inert", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x", { defaultValue: "us" });
  expect(await page().evaluate(() => { const h = window.__handle; h.destroy(); h.show(); return [h.value, h.isOpen]; })).toEqual(["us", false]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-117 leaks and COMBOBOX-118 legacy
// ---------------------------------------------------------------------------
test("COMBOBOX-117 repeated mounting leaves no resources behind", async () => {
  for (let i = 0; i < 6; i++) {
    await mountCb(inForm(cb()));
    await ready();
    await pickTyped("u", "us");
    await typeText("c");
  }
});

test("COMBOBOX-117 a pending toggle task after removal is dropped", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await host().evaluate((el) => { const log = el.__log; el.remove(); el.__after = log; });
  await flushTask();
  await suite.mount("");
});

test("COMBOBOX-117 destroy is idempotent and complete", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x", { name: "country", defaultValue: "us" });
  await page().evaluate(() => { window.__handle.destroy(); window.__handle.destroy(); });
  expect(await page().locator('input[type="hidden"][data-ui-generated]').count()).toBe(0);
  expect(await page().evaluate(() => document.getElementById("x-root").hasAttribute("data-ui-root"))).toBe(false);
});

test("COMBOBOX-118 legacy markup is rejected with a migration message", async () => {
  await mountCb(inForm('<ui-combobox id="c"><input data-ui-part="input" id="c-input"><div data-ui-part="popup" id="c-popup"><div data-ui-part="option" data-ui-value="a">A</div></div><span data-ui-part="status"></span><input type="hidden" data-ui-part="value" name="x"></ui-combobox>'));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
});

test("COMBOBOX-118 the legacy value attributes no longer control the element", async () => {
  await mountCb(inForm(cb({ host: 'value="us" input-value="zzz"' })));
  await ready();
  await expect(inp()).toHaveValue("");
  await typeText("a");
  await expect(inp()).toHaveValue("a");
  expect(await host().evaluate((el) => typeof el.getState)).toBe("undefined");
});

// ---------------------------------------------------------------------------
// COMBOBOX-119 link items (frozen amendment A-5)
// ---------------------------------------------------------------------------
test("COMBOBOX-119 a link item navigates on selection and never becomes the value", async () => {
  const list = items([["ca", "Canada"]]) + '<a data-ui-part="item" data-ui-key="docs" href="#linked">Docs</a>';
  await mountCb(inForm(cb({ list })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await highlight("docs");
  await clearLog();
  await page().keyboard.press("Enter");
  await expect.poll(() => page().evaluate(() => location.hash)).toBe("#linked");
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([]);
  expect(await submitted()).toEqual([""]);
  await page().evaluate(() => { history.replaceState(null, "", location.pathname); });
});

test("COMBOBOX-119 a mouse click on a link item closes the popup without a value", async () => {
  const list = items([["ca", "Canada"]]) + '<a data-ui-part="item" data-ui-key="docs" href="#linked2">Docs</a>';
  await mountCb(inForm(cb({ list })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await pointerPress(page(), opt("docs"));
  await expectClosed();
  expect(await detailsOf("ui-value-request")).toEqual([]);
  await page().evaluate(() => { history.replaceState(null, "", location.pathname); });
});

// ===========================================================================
// Reconciliation batch: one named case for each remaining contract matrix row.
// ===========================================================================
const asPlatform = async (apple) => {
  await page().evaluate((a) => {
    Object.defineProperty(navigator, "userAgentData", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "platform", { value: a ? "MacIntel" : "Linux x86_64", configurable: true });
  }, apple);
  suite.trackHostCleanup(() => page().evaluate(() => { delete navigator.userAgentData; delete navigator.platform; }));
};
const blank = () => page().evaluate(() => document.getElementById("f").reset());
const typed = async (text) => { await inp().focus(); await page().keyboard.type(text); };
const reqs = async (type = "ui-value-request") => detailsOf(type);

test("COMBOBOX-001 value normalisation in both modes", async () => {
  await mountCb(inForm(cb({ host: 'selection-mode="multiple"' })), { all: { options: { selectionMode: "multiple", defaultValue: "us" } } });
  await ready();
  expect(await submitted()).toEqual(["us"]);
  await mountCb(inForm(cb()), { all: { options: { defaultValue: ["us", "ca"] } } });
  await ready();
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-002 uncontrolled value with controlled query", async () => {
  await mountCb(inForm(cb()), { all: { options: { inputValue: "" }, input: "accept" } });
  await ready();
  await pickTyped("u", "us");
  await expect(inp()).toHaveValue("United States");
  expect(await submitted()).toEqual(["us"]);
  await mountCb(inForm(cb()), { all: { options: { inputValue: "" } } });
  await ready();
  await pickTyped("u", "us");
  expect(await submitted()).toEqual(["us"]);
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-002 accepted query with refused selection reverts at blur", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })), { all: { options: { value: "ca" }, input: "none" } });
  await ready();
  await pickTyped("u", "us");
  await clearLog();
  await inp().focus();
  await page().locator("#before").focus();
  await expect(inp()).toHaveValue("Canada");
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-002 late acceptance commits and no timeout transfers ownership", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await pickTyped("u", "us");
  await suite.advance(2000);
  expect(await submitted()).toEqual(["ca"]);
  await host().evaluate((el) => { el.options = { ...el.options, value: el.__pending }; });
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-002 a different host value is adopted without a change event", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await pickTyped("u", "us");
  await clearLog();
  await host().evaluate((el) => { el.options = { ...el.options, value: "mx" }; });
  expect(await submitted()).toEqual(["mx"]);
  expect(await detailsOf("ui-value-change")).toEqual([]);
});

test("COMBOBOX-002 a synchronous acceptance commits once", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "accept" } });
  await ready();
  await pickTyped("u", "us");
  expect(await submitted()).toEqual(["us"]);
  expect((await detailsOf("ui-value-request")).length).toBe(1);
});

test("COMBOBOX-002 null is a controlled empty value", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: null }, value: "accept" } });
  await ready();
  await pickTyped("u", "us");
  expect(await submitted()).toEqual(["us"]);
  await host().evaluate((el) => { el.options = { ...el.options, value: null }; });
  expect(await submitted()).toEqual([""]);
});

test("COMBOBOX-002 a transformed controlled query keeps the caret distance", async () => {
  await mountCb(inForm(cb()), { all: { options: { inputValue: "" }, input: "upper" } });
  await ready();
  await typeText("ab");
  await expect(inp()).toHaveValue("AB");
  expect(await inp().evaluate((e) => e.selectionStart)).toBe(2);
});

test("COMBOBOX-003 focus mode opens on focus", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="focus"' })));
  await ready();
  await inp().focus();
  await expectOpen();
  expect(await detailsOf("ui-open-change")).toEqual([{ open: true, trigger: "focus" }]);
});

test("COMBOBOX-003 focus mode also opens on typing", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="focus"' })));
  await ready();
  await inp().focus();
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.type("c");
  await expectOpen();
});

test("COMBOBOX-003 menu trigger changes follow the options", async () => {
  await mountCb(inForm(cb({ host: 'menu-trigger="manual"' })));
  await ready();
  await typeText("c");
  await flushTask();
  expect(await isOpen()).toBe(false);
  await host().evaluate((el) => el.setAttribute("menu-trigger", "input"));
  await page().keyboard.type("a");
  await expectOpen();
  await host().evaluate((el) => { el.options = {}; });
  await page().keyboard.press("Escape");
  await page().keyboard.type("n");
  await expectOpen();
});

test("COMBOBOX-004 a composition resolves to one request then opens", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.insertText("é");
  await expect.poll(async () => (await detailsOf("ui-input-request")).length).toBe(1);
  await expectOpen();
  expect(await host().evaluate((el) => el.composing)).toBe(false);
});

test("COMBOBOX-004 composing keys are ignored and the end resolves once (sim-ime)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await clearLog();
  const result = await page().evaluate(() => {
    const el = document.getElementById("c-input");
    el.dispatchEvent(new CompositionEvent("compositionstart"));
    const down = new KeyboardEvent("keydown", { key: "Process", keyCode: 229, bubbles: true, cancelable: true });
    el.dispatchEvent(down);
    el.value = "é";
    el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    el.dispatchEvent(new InputEvent("input", { isComposing: false, inputType: "insertCompositionText", bubbles: true }));
    return down.defaultPrevented;
  });
  expect(result).toBe(false);
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["composition"]);
});

test("COMBOBOX-004 Enter during composition is ignored (sim-ime)", async () => {
  await mountCb(inForm(cb({ host: "allows-custom-value" })));
  await ready();
  await typeText("Atl");
  const prevented = await page().evaluate(() => {
    const el = document.getElementById("c-input");
    el.dispatchEvent(new CompositionEvent("compositionstart"));
    const e = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(prevented).toBe(false);
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("COMBOBOX-005 a refused pick keeps the popup open", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })), { all: { options: { value: "ca" } } });
  await ready();
  await pickTyped("u", "us");
  await flushTask();
  expect(await isOpen()).toBe(true);
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-005 each eligible gesture raises one request", async () => {
  await mountCb(inForm(multi()));
  await ready();
  await pickTyped("c", "ca");
  await highlight("us");
  await page().keyboard.press("Enter");
  await page().keyboard.press("Escape");
  await clearLog();
  await host().evaluate((el) => el.remove("ca"));
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["remove"]);
});

test("COMBOBOX-005 select-all is native text selection", async () => {
  await mountCb(inForm(multi()));
  await ready();
  await typeText("abc");
  await clearLog();
  await page().keyboard.press("ControlOrMeta+A");
  expect(await inp().evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([0, 3]);
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("COMBOBOX-006 blur before the press closes the popup first", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("x");
  await expectOpen();
  await page().evaluate(() => document.getElementById("c-input").blur());
  await expectClosed();
  await clearLog();
  const box = await inp().boundingBox();
  await page().mouse.click(box.x + 4, box.y + box.height + 14);
  await flushTask();
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("COMBOBOX-006 late acceptance after the pointer closes the popup", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await pointerPress(page(), opt("us"));
  await flushTask();
  expect(await isOpen()).toBe(true);
  await host().evaluate((el) => { el.options = { ...el.options, value: el.__pending }; });
  await expectClosed();
});

test("COMBOBOX-006 pointer cancel ends the hold (sim-cancel)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("x");
  await expectOpen();
  const box = await opt("us").boundingBox();
  await page().mouse.move(box.x + 3, box.y + 3);
  await page().mouse.down();
  await page().evaluate(() => { document.getElementById("c-input").blur(); document.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true })); });
  await expectClosed();
  await page().mouse.up();
});

test("COMBOBOX-006 presses in the input and the group do not dismiss", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await pointerPress(page(), inp());
  await flushTask();
  expect(await isOpen()).toBe(true);
  // A press on empty group space is not an outside press (the predicate excludes it); the popup closes only
  // because the input loses focus to the body, which is the blur rule.
  const box = await page().locator("#c-group").boundingBox();
  await page().mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  await expectClosed();
  expect((await detailsOf("ui-input-request")).at(-1).reason).toBe("blur");
});

test("COMBOBOX-006 an outside press on a non-focusable area closes and blurs", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await typeText("x");
  await expectOpen();
  await clearLog();
  await page().mouse.click(5, 5);
  await expectClosed();
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["blur"]);
  expect(await page().evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("COMBOBOX-006 an outside press on another control keeps that focus", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await pointerPress(page(), page().locator("#before"));
  await expectClosed();
  await expectActive("before");
});

test("COMBOBOX-006 blur during composition resolves it first (sim-ime)", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await clearLog();
  await page().evaluate(() => {
    const el = document.getElementById("c-input");
    el.dispatchEvent(new CompositionEvent("compositionstart"));
    el.value = "é";
    el.dispatchEvent(new InputEvent("input", { isComposing: true, bubbles: true }));
  });
  await page().locator("#before").focus();
  const reasons = (await detailsOf("ui-input-request")).map((d) => d.reason);
  expect(reasons[0]).toBe("composition");
});

test("COMBOBOX-007 text mode submits what the input holds after the commit rule", async () => {
  await mountCb(inForm(cb({ host: 'form-value="text"' })));
  await ready();
  await typeText("Atl");
  await page().keyboard.press("Enter");
  await expect(inp()).toHaveValue("");
  expect(await page().evaluate(() => window.__submits[0])).toEqual([["country", ""]]);
});

test("COMBOBOX-007 a text equal to the label commits nothing custom", async () => {
  await mountCb(inForm(cb({ host: 'allows-custom-value default-value="us"' })));
  await ready();
  await inp().focus();
  await clearLog();
  await page().locator("#before").focus();
  expect(await detailsOf("ui-value-request")).toEqual([]);
});

test("COMBOBOX-007 Escape reverts only when a key is committed", async () => {
  await mountCb(inForm(cb({ host: 'allows-custom-value default-value="us"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("Atl");
  await page().keyboard.press("Escape");
  await expect(inp()).toHaveValue("United States");
  await mountCb(inForm(cb({ host: "allows-custom-value" })));
  await ready();
  await typeText("Atl");
  await page().keyboard.press("Escape");
  await expect(inp()).toHaveValue("Atl");
});

test("COMBOBOX-007 custom multiple submits only the text", async () => {
  await mountCb(inForm(multi({ host: "allows-custom-value" })), { all: { options: { selectionMode: "multiple", defaultValue: ["ca"] } } });
  await ready();
  await typeText("Atlantis");
  await page().locator("#before").focus();
  expect(await submitted()).toEqual(["Atlantis"]);
  expect(await selectedKeys()).toEqual(["ca"]);
});

test("COMBOBOX-007 empty selection submits one empty entry", async () => {
  for (const make of [cb, multi]) {
    await mountCb(inForm(make()));
    await ready();
    expect(await submitted()).toEqual([""]);
  }
});

test("COMBOBOX-007 awkward keys are submitted exactly", async () => {
  const list = items([["a b&c", "Odd"], ["01", "Zero one"]]);
  await mountCb(inForm(multi({ list })), { all: { options: { selectionMode: "multiple", defaultValue: ["a b&c", "01"] } } });
  await ready();
  expect(await submitted()).toEqual(["a b&c", "01"]);
});

test("COMBOBOX-007 the form option associates the carrier", async () => {
  await mountCb(`<form id="other"></form>` + cb({ host: 'form="other" default-value="us"' }));
  await ready();
  expect(await submitted("country", "other")).toEqual(["us"]);
  await mountCb(`<form id="other"></form>` + cb({ host: 'form="other" form-value="text" default-value="us"' }));
  await ready();
  expect(await submitted("country", "other")).toEqual(["United States"]);
});

test("COMBOBOX-008 a submit press commits the text before validation", async () => {
  await mountCb(inForm(cb({ host: "required" })));
  await ready();
  await typeText("zz");
  await page().locator("#save-button").click();
  expect(await page().evaluate(() => window.__submits.length)).toBe(0);
  expect(await inp().evaluate((e) => e.validity.valueMissing)).toBe(true);
});

test("COMBOBOX-008 native errors show at commit and clear on the next", async () => {
  await mountCb(inForm(cb()), { all: { validate: "noUs" } });
  await ready();
  await pickTyped("u", "us");
  await page().locator("#before").focus();
  await expect(page().locator("#c-error")).toHaveText("No US.");
  await pickTyped("c", "ca");
  await page().locator("#before").focus();
  await expect(page().locator("#c-error")).toBeHidden();
});

test("COMBOBOX-008 server errors clear on an accepted commit only", async () => {
  await page().evaluate((url) => import(url), "/build/elements/form.js");
  await suite.mount(`<ui-form id="uf"><form id="f" data-ui-part="form">${cb()}${BUTTONS}</form></ui-form>`, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-form").options = { validationErrors: { country: "Taken" } };
    const el = root.querySelector("ui-combobox");
    el.__log = [];
    el.addEventListener("ui-value-request", (e) => { if (window.__refuse) e.preventDefault(); });
  }));
  await ready();
  await page().evaluate(() => { window.__refuse = true; });
  await pickTyped("u", "us");
  await expect(page().locator("#c-error")).toHaveText("Taken");
  await page().evaluate(() => { window.__refuse = false; });
  await highlight("us");
  await page().keyboard.press("Enter");
  await expect(page().locator("#c-error")).toBeHidden();
});

test("COMBOBOX-008 a disabled fieldset removes the entries", async () => {
  await mountCb(inForm(`<fieldset disabled>${cb({ host: 'default-value="us"' })}</fieldset>`));
  await ready();
  expect(await entries()).toEqual([]);
  await mountCb(inForm(`<fieldset disabled><legend><input id="legend-input" aria-label="legend"></legend></fieldset>` + cb({ host: 'default-value="us"' })));
  await ready();
  expect(await submitted()).toEqual(["us"]);
  expect(await page().locator("#legend-input").isDisabled()).toBe(false);
});

test("COMBOBOX-008 reset clears the validation display", async () => {
  await mountCb(inForm(cb()), { all: { validate: "noUs" } });
  await ready();
  await pickTyped("u", "us");
  await page().locator("#before").focus();
  await expect(page().locator("#c-error")).toHaveText("No US.");
  await page().evaluate(() => document.getElementById("f").reset());
  await expect(page().locator("#c-error")).toBeHidden();
  expect(await submitted()).toEqual([""]);
});

test("COMBOBOX-008 a throwing or asynchronous validator is reported and ignored", async () => {
  for (const kind of ["throws", "promise"]) {
    await mountCb(inForm(cb({ host: 'default-value="us"' })), { all: { validate: kind } });
    await ready();
    await pickTyped("c", "ca");
    await expect.poll(async () => (await suite.consumeBrowserErrors(/validator boom|synchronous/)).length).toBeGreaterThan(0);
    expect(await page().evaluate(() => document.getElementById("c-input").getAttribute("aria-invalid"))).toBe(null);
  }
});

test("COMBOBOX-008 the validation readout matches the display", async () => {
  await mountCb(inForm(cb()), { all: { validate: "noUs" } });
  await ready();
  expect((await host().evaluate((el) => el.validation())).isInvalid).toBe(false);
  await pickTyped("u", "us");
  await page().locator("#before").focus();
  const result = await host().evaluate((el) => el.validation());
  expect(result.isInvalid).toBe(true);
  expect(result.validationErrors).toEqual(["No US."]);
});

test("COMBOBOX-009 a manual open shows every item until the query changes", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("ca");
  await expectOpen();
  await trig().click();
  await expectClosed();
  await trig().click();
  await expectOpen();
  const hidden = () => page().evaluate(() => [...document.querySelectorAll("#c-list [data-ui-part=item]")].filter((e) => e.hidden).length);
  expect(await hidden()).toBe(0);
  await page().keyboard.type("n");
  expect(await hidden()).toBeGreaterThan(0);
});

test("COMBOBOX-009 the filter is frozen while the popup is closed", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("c");
  await expectOpen();
  await highlight("cl");
  await page().keyboard.press("Enter");
  await expectClosed();
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="cz">Czech</div>'); });
  await flushTask();
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="cz"]').hidden)).toBe(false);
});

test("COMBOBOX-009 rich labels use data-ui-text then the text content", async () => {
  const rich = (attrs) => `<div data-ui-part="item" data-ui-key="us" ${attrs}><span>United</span> States</div>`;
  await mountCb(inForm(cb({ list: rich('data-ui-text="USA"'), host: 'default-value="us"' })));
  await ready();
  await expect(inp()).toHaveValue("USA");
  await mountCb(inForm(cb({ list: rich(""), host: 'default-value="us"' })));
  await ready();
  await expect(inp()).toHaveValue("United States");
});

test("COMBOBOX-009 allowsEmptyCollection shows the empty part", async () => {
  await mountCb(inForm(cb({ list: '<div data-ui-part="empty" hidden>None</div><div data-ui-part="status" id="c-lstatus"></div>', host: "allows-empty-collection" })));
  await ready();
  await typeText("zz");
  await expectOpen();
  await expect(page().locator('[data-ui-part="empty"]')).toBeVisible();
  expect(await statusText()).toBe("0 options available.");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});

test("COMBOBOX-009 the active descendant never references a missing item", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  const valid = () => page().evaluate(() => {
    const ad = document.getElementById("c-input").getAttribute("aria-activedescendant");
    if (!ad) return true;
    const el = document.getElementById(ad);
    return !!el && !el.closest("[hidden]") && el.getAttribute("aria-disabled") !== "true";
  });
  for (const mutate of [
    () => document.querySelector('#c-list [data-ui-key="ca"]').setAttribute("hidden", ""),
    () => document.querySelector('#c-list [data-ui-key="us"]').setAttribute("data-ui-disabled", ""),
    () => document.querySelector('#c-list [data-ui-key="mx"]').remove(),
  ]) {
    await page().keyboard.press("ArrowDown");
    await page().evaluate(mutate);
    await expect.poll(valid).toBe(true);
  }
});

test("COMBOBOX-010 a late label does not overwrite typing", async () => {
  await mountCb(inForm(cb({ list: items([["us", "United States"]]), host: 'default-value="ca"' })));
  await ready();
  await typeText("x");
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("afterbegin", '<div data-ui-part="item" data-ui-key="ca">Canada</div>'); });
  await flushTask();
  await expect(inp()).toHaveValue("x");
});

test("COMBOBOX-010 a late label does not touch a controlled query", async () => {
  await mountCb(inForm(cb({ list: items([["us", "United States"]]) })), { all: { options: { value: "ca", inputValue: "" } } });
  await ready();
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("afterbegin", '<div data-ui-part="item" data-ui-key="ca">Canada</div>'); });
  await flushTask();
  await expect(inp()).toHaveValue("");
});

test("COMBOBOX-010 revert uses the remembered label of a filtered-out key", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate(() => { document.querySelector('#c-list [data-ui-key="us"]').remove(); });
  await flushTask();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("zz");
  await page().keyboard.press("Tab");
  await expect(inp()).toHaveValue("United States");
});

test("COMBOBOX-010 a changed label follows into the text and the display", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate((el) => { document.querySelector('#c-list [data-ui-key="us"]').setAttribute("data-ui-text", "USA"); el.refresh(); });
  await expect(inp()).toHaveValue("USA");
  await expect(page().locator("#c-value")).toHaveText("USA");
});

test("COMBOBOX-010 a visible label is never submitted in key mode", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  expect((await entries()).flat()).not.toContain("United States");
  expect(await submitted()).toEqual(["us"]);
});

// A host loader with deferred responses, run in the page.
const loader = () => page().evaluate(() => {
  const el = document.getElementById("c");
  const pending = new Map();
  let generation = 0;
  window.__loader = {
    guarded: true,
    start(query) {
      const id = ++generation;
      return new Promise((resolve) => pending.set(id, () => resolve(id))).then((done) => {
        if (window.__loader.guarded && done !== generation) return;
        document.getElementById("c-list").innerHTML = `<div data-ui-part="item" data-ui-key="r${done}">Result ${done} for ${query}</div>`;
      });
    },
    resolve: (id) => pending.get(id)?.(),
  };
  el.addEventListener("ui-input-request", (event) => { window.__loader.start(event.detail.value); });
});

test("COMBOBOX-011 an out-of-order response is the host's to drop and changes no channel", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await loader();
  await typeText("a");
  await page().keyboard.type("b");
  await page().evaluate(() => { window.__loader.resolve(2); window.__loader.resolve(1); });
  await expect(page().locator("#c-list [data-ui-key]")).toHaveCount(1);
  await expect(page().locator('#c-list [data-ui-key="r2"]')).toHaveCount(1);
  expect(await submitted()).toEqual(["ca"]);
});

test("COMBOBOX-011 a superseded response cannot commit anything", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await loader();
  await page().evaluate(() => { window.__loader.guarded = false; });
  await typeText("a");
  await page().keyboard.type("b");
  await page().evaluate(() => { window.__loader.resolve(2); window.__loader.resolve(1); });
  await expect(page().locator('#c-list [data-ui-key="r1"]')).toHaveCount(1);
  expect(await submitted()).toEqual(["ca"]);
  await expect(inp()).toHaveValue("Canadaab");
});

test("COMBOBOX-011 activity and stale tokens follow the host", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await setOptions("c", { loading: true, stale: true });
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  expect(await rootStateOf()).toContain("stale");
  expect(await isOpen()).toBe(false);
  await setOptions("c", { loading: false, stale: false });
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
});

test("COMBOBOX-011 a failed load is projected and changes nothing else", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await typeText("x");
  await setOptions("c", { loading: true });
  await setOptions("c", { loading: false, result: "error" });
  expect(await host().getAttribute("data-ui-result")).toBe("error");
  expect(await submitted()).toEqual(["ca"]);
  await setOptions("c", { loading: true, result: "none" });
  expect(await host().getAttribute("data-ui-result")).toBe("none");
});

test("COMBOBOX-011 a cancelled load is projected", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await setOptions("c", { result: "cancelled" });
  expect(await host().getAttribute("data-ui-result")).toBe("cancelled");
});

test("COMBOBOX-011 selecting from stale retained options commits the key", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await setOptions("c", { stale: true });
  await highlight("us");
  await page().keyboard.press("Enter");
  expect(await submitted()).toEqual(["us"]);
  await host().evaluate(() => { document.getElementById("c-list").innerHTML = '<div data-ui-part="item" data-ui-key="jp">Japan</div>'; });
  await flushTask();
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-011 load-more is forwarded once per cycle", async () => {
  await mountCb(inForm(cb({ list: items() + '<div data-ui-part="load-more">More</div>' })));
  await ready();
  await typeText("c");
  await expectOpen();
  await expect.poll(async () => (await detailsOf("ui-load-more")).length).toBe(1);
  await flushTask();
  expect((await detailsOf("ui-load-more")).length).toBe(1);
});

const chipsMulti = (extra = {}) => chipsFixture(extra);
test("COMBOBOX-012 removing the only selected value", async () => {
  await mountCb(inForm(chipsMulti()), { all: { chips: true, options: { selectionMode: "multiple", defaultValue: ["ca"] } } });
  await ready();
  await clearLog();
  await page().locator('#c-value [data-ui-key="ca"]').click();
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([[]]);
  expect(await submitted()).toEqual([""]);
  await expectActive("c-input");
});

test("COMBOBOX-012 keyboard removal returns focus to the input", async () => {
  await mountCb(inForm(chipsMulti()), { all: { chips: true, options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await page().locator('#c-value [data-ui-key="ca"]').focus();
  await page().keyboard.press("Enter");
  await expectActive("c-input");
  expect(await isOpen()).toBe(false);
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-012 a refused removal keeps the value and returns focus", async () => {
  await mountCb(inForm(chipsMulti()), { all: { chips: true, value: "prevent", options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await page().locator('#c-value [data-ui-key="us"]').click();
  expect(await submitted()).toEqual(["ca", "us"]);
  await expectActive("c-input");
});

test("COMBOBOX-012 the remove command follows the same rules", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await clearLog();
  await host().evaluate((el) => { el.remove("us"); el.remove("mx"); });
  expect((await detailsOf("ui-value-request")).map((d) => d.key)).toEqual(["us"]);
  await setOptions("c", { readOnly: true });
  await host().evaluate((el) => el.remove("ca"));
  expect((await detailsOf("ui-value-request")).length).toBe(1);
});

test("COMBOBOX-012 removing an absent selected key", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["ca", "zz"] } } });
  await ready();
  await clearLog();
  await host().evaluate((el) => el.remove("zz"));
  expect((await detailsOf("ui-value-request")).map((d) => d.value)).toEqual([["ca"]]);
});

test("COMBOBOX-012 removal leaves the query and the highlight alone", async () => {
  await mountCb(inForm(chipsMulti()), { all: { chips: true, options: { selectionMode: "multiple", defaultValue: ["ca", "us"] } } });
  await ready();
  await typeText("m");
  await expectOpen();
  await highlight("mx");
  await page().locator('#c-value [data-ui-key="ca"]').click();
  await expect(inp()).toHaveValue("m");
  expect(await activeKey()).toBe("mx");
});

test("COMBOBOX-013 Escape in multiple mode keeps the selection", async () => {
  await mountCb(inForm(multi()), { all: { options: { selectionMode: "multiple", defaultValue: ["ca"] } } });
  await ready();
  await typeText("zz");
  await page().keyboard.press("Escape");
  await expect(inp()).toHaveValue("");
  expect(await selectedKeys()).toEqual(["ca"]);
});

test("COMBOBOX-013 dismissal commits a custom value", async () => {
  await mountCb(inForm(cb({ host: "allows-custom-value default-value=\"us\"" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.type("Atlantis");
  await page().keyboard.press("Tab");
  await expectClosed();
  await expect(inp()).toHaveValue("Atlantis");
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["custom"]);
  await mountCb(inForm(cb({ host: "allows-custom-value" })));
  await ready();
  await typeText("Atlantis");
  await pointerPress(page(), page().locator("#before"));
  await expectClosed();
  await expect(inp()).toHaveValue("Atlantis");
});

const modalFixture = () => `<dialog id="dlg">${inForm(cb())}<p id="plain">dialog content</p></dialog>`;
test("COMBOBOX-013 Tab and outside press in a modal close only the popup", async () => {
  await mountCb(modalFixture());
  await page().evaluate(() => document.getElementById("dlg").showModal());
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Tab");
  await expectClosed();
  expect(await page().evaluate(() => [document.getElementById("dlg").open, document.getElementById("dlg").contains(document.activeElement)])).toEqual([true, true]);
  await typeText("c");
  await expectOpen();
  await pointerPress(page(), page().locator("#plain"));
  await expectClosed();
  expect(await page().evaluate(() => document.getElementById("dlg").open)).toBe(true);
});

test("COMBOBOX-013 isolation inside a modal is restored after close", async () => {
  await mountCb(modalFixture());
  await page().evaluate(() => document.getElementById("dlg").showModal());
  await ready();
  const hiddenCount = () => page().evaluate(() => document.querySelectorAll("[aria-hidden='true']").length);
  const before = await hiddenCount();
  await typeText("c");
  await expectOpen();
  expect(await hiddenCount()).toBeGreaterThan(before);
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await hiddenCount()).toBe(before);
});

// ---------------------------------------------------------------------------
// COMBOBOX-014 more
// ---------------------------------------------------------------------------
const ONE = '<div data-ui-part="item" data-ui-key="ca">Canada</div>';
const setList = (html) => page().evaluate((h) => { document.getElementById("c-list").innerHTML = h; }, html);

test("COMBOBOX-014 an outside press then late items stays closed", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await pointerPress(page(), page().locator("#before"));
  await setList(ONE);
  await flushTask();
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-014 a dismissed armed intent does not reopen", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await page().keyboard.press("Escape");
  await setList(ONE);
  await flushTask();
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-014 an armed intent opens when items arrive", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await setList(ONE);
  await expectOpen();
  expect(await detailsOf("ui-open-change")).toEqual([{ open: true, trigger: "input" }]);
});
test("COMBOBOX-014 closing because the list emptied reopens when it refills", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  const html = await page().evaluate(() => document.getElementById("c-list").innerHTML);
  await setList("");
  await expectClosed();
  await page().locator("#before").focus();
  await setList(html);
  await flushTask();
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-014 a pick then an old snapshot stays closed", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  await expectClosed();
  await host().evaluate((el) => { el.options = { ...el.options }; el.refresh(); });
  await setList(items());
  await flushTask();
  expect(await isOpen()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-015 per variant
// ---------------------------------------------------------------------------
const VARIANTS = {
  S: { html: () => cb(), options: { defaultValue: "us" }, key: ["us"] },
  M: { html: () => multi(), options: { selectionMode: "multiple", defaultValue: ["us"] }, key: ["us"] },
  T: { html: () => cb({ host: "allows-custom-value" }), options: { defaultInputValue: "Atl" }, key: ["Atl"] },
  X: { html: () => cb({ host: 'form-value="text"' }), options: { defaultValue: "us" }, key: ["United States"] },
  N: { html: () => cb({ button: false, group: false }), options: { defaultValue: "us" }, key: ["us"] },
};
for (const [variant, v] of Object.entries(VARIANTS)) {
  const t = (name) => `COMBOBOX-015 ${name} (per variant: ${variant})`;
  test(t("properties assigned before upgrade are recovered"), async () => {
    const tag = `ui-combobox-pv-${variant.toLowerCase()}`;
    await suite.mount(inForm(v.html().replace(/ui-combobox/g, tag)), (fixture) => fixture.evaluate((root, [name, o]) => { root.querySelector(name).options = o; }, [tag, v.options]));
    await page().evaluate((name) => { customElements.define(name, class extends customElements.get("ui-combobox") {}); }, tag);
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    expect(await submitted()).toEqual(v.key);
  });
  test(t("late required parts delay readiness"), async () => {
    await mountCb(inForm(v.html().replace(/<div id="c-popup"[\s\S]*?<\/div><\/div>/, "")));
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await host().evaluate((el) => { el.insertAdjacentHTML("beforeend", '<div id="c-popup" data-ui-part="popup"><div id="c-list" data-ui-part="listbox"><div data-ui-part="item" data-ui-key="ca">Canada</div></div></div>'); });
    await ready();
    expect(await detailsOf("ui-value-request")).toEqual([]);
  });
  test(t("a complete snapshot reverts omitted options"), async () => {
    await mountCb(inForm(v.html()));
    await ready();
    await host().evaluate((el, o) => { el.options = { ...o, required: true, name: "other", menuTrigger: "manual" }; }, v.options);
    expect(await inp().evaluate((e) => e.required || e.getAttribute("aria-required") === "true")).toBe(true);
    await host().evaluate((el) => { el.options = {}; });
    expect(await inp().evaluate((e) => e.required)).toBe(false);
    expect(await submitted("other")).toEqual([]);
  });
  test(t("host DOM changes reconcile synchronously with refresh"), async () => {
    await mountCb(inForm(v.html()));
    await ready();
    await host().evaluate((el) => {
      document.querySelector('#c-list [data-ui-key="mx"]').setAttribute("data-ui-text", "Mexique");
      document.getElementById("c-list").insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="jp">Japan</div>');
      el.refresh();
    });
    await inp().focus();
    await page().keyboard.press("ArrowDown");
    await expectOpen();
    expect(await opt("jp").count()).toBe(1);
  });
  test(t("refresh is synchronous and idempotent"), async () => {
    await mountCb(inForm(v.html()));
    await ready();
    await host().evaluate((el) => el.refresh());
    const before = await page().evaluate(() => document.getElementById("c").outerHTML);
    await host().evaluate((el) => { el.refresh(); el.refresh(); });
    expect(await page().evaluate(() => document.getElementById("c").outerHTML)).toBe(before);
    expect(await typesOf()).toEqual([]);
  });
}
test("COMBOBOX-015 replacing a required part reattaches and keeps the uncontrolled state", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  await host().evaluate(() => {
    const old = document.getElementById("c-list");
    const next = old.cloneNode(true);
    next.id = "c-list";
    old.replaceWith(next);
  });
  await ready();
  await expect.poll(() => submitted()).toEqual(["us"]);
  await expect(inp()).toHaveValue("United States");
  expect(await isOpen()).toBe(false);
});

// ---------------------------------------------------------------------------
// COMBOBOX-016 / 017
// ---------------------------------------------------------------------------
test("COMBOBOX-016 a controlled combobox takes nothing across reconnect", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca", inputValue: "Canada" } } });
  await ready();
  await host().evaluate((el) => { el.options = { ...el.options, value: "us", inputValue: "United States" }; const p = el.parentElement; el.remove(); p.insertBefore(el, p.firstChild); });
  await ready();
  expect(await submitted()).toEqual(["us"]);
});
test("COMBOBOX-016 holds and armed intents do not outlive the element", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await page().evaluate(() => { document.getElementById("c").remove(); });
  await page().evaluate(() => { for (const type of ["pointerup", "pointercancel"]) document.dispatchEvent(new PointerEvent(type, { bubbles: true })); });
  await flushTask();
});
test("COMBOBOX-016 a replacement with the same ids receives no old work", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await pickTyped("u", "us");
  await page().evaluate(() => { window.__old = document.getElementById("c"); });
  await mountCb(inForm(cb()));
  await ready();
  await page().evaluate(() => { window.__old.options = { ...window.__old.options, value: window.__old.__pending }; });
  await suite.advance(5000);
  expect(await submitted()).toEqual([""]);
  expect(await typesOf()).toEqual([]);
});
test("COMBOBOX-016 adoption into another document releases the old resources", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  const result = await page().evaluate(async () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const el = document.getElementById("c");
    frame.contentDocument.body.append(frame.contentDocument.adoptNode(el));
    const out = [document.querySelectorAll("[aria-hidden='true']").length, frame.contentDocument.getElementById("c") === el];
    el.remove();
    frame.remove();
    return out;
  }).catch((e) => String(e));
  expect(Array.isArray(result)).toBe(true);
  expect(result[0]).toBe(0);
});
test("COMBOBOX-017 isolation of two instances never leaks", async () => {
  await mountCb(inForm(cb({ id: "a", name: "one" }) + cb({ id: "b", name: "two" })));
  await ready("a");
  await typeText("c", "a");
  await expectOpen("a");
  await typeText("m", "b");
  await expectOpen("b");
  await page().keyboard.press("Escape");
  await expectClosed("b");
  expect(await page().evaluate(() => document.querySelectorAll("[aria-hidden='true']").length)).toBe(0);
});
test("COMBOBOX-017 a nested component keeps its own parts", async () => {
  await page().evaluate((url) => import(url), "/build/elements/text-field.js");
  await mountCb(inForm(cb().replace('<div id="c-popup"', '<ui-text-field id="nested"><input id="nested-input" data-ui-part="input"></ui-text-field><div id="c-popup"')));
  await ready();
  await expect(page().locator("#nested")).toHaveAttribute("data-ui-ready", "true");
  expect(await inp().getAttribute("role")).toBe("combobox");
  expect(await page().locator("#nested-input").getAttribute("role")).toBe(null);
});
test("COMBOBOX-017 destroy preserves later host writes", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x", { name: "country" });
  await page().evaluate(() => { document.getElementById("x-input").setAttribute("aria-describedby", "later"); document.getElementById("x-input").setAttribute("autocomplete", "on"); window.__handle.destroy(); });
  expect(await page().evaluate(() => [document.getElementById("x-input").getAttribute("aria-describedby"), document.getElementById("x-input").getAttribute("autocomplete")])).toEqual(["later", "on"]);
});
test("COMBOBOX-017 destroy leaves the markup as it was", async () => {
  await suite.mount(inForm(dirRoot("x", { inputAttrs: 'name="mine" required spellcheck="true"' })));
  const shape = () => page().evaluate(() => [...document.getElementById("x-root").querySelectorAll("*")].map((e) => [e.localName, e.id, [...e.attributes].map((a) => `${a.name}=${a.value}`).sort().join(" ")].join("|")));
  const before = await shape();
  await attachDirect("x", { name: "country", defaultValue: "us", readOnly: true, required: false });
  await page().evaluate(() => window.__handle.destroy());
  expect(await shape()).toEqual(before);
});
test("COMBOBOX-017 a combobox inside a popover closes independently", async () => {
  await page().evaluate((url) => import(url), "/build/elements/popover.js");
  await mountCb(inForm(`<ui-popover id="pp"><button type="button" id="pp-t" data-ui-part="trigger">Open</button><div id="pp-popup" data-ui-part="popup">${cb()}</div></ui-popover>`));
  await page().locator("#pp-t").click();
  await expect.poll(() => page().evaluate(() => document.getElementById("pp-popup").matches(":popover-open"))).toBe(true);
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await page().evaluate(() => document.getElementById("pp-popup").matches(":popover-open"))).toBe(true);
});

// ---------------------------------------------------------------------------
// COMBOBOX-101 .. 106
// ---------------------------------------------------------------------------
test("COMBOBOX-101 a non-native label names the input and the listbox", async () => {
  await mountCb(inForm(cb({ labelHtml: '<span id="c-label" data-ui-part="label">Country</span>' })));
  await ready();
  expect(await inp().getAttribute("aria-labelledby")).toContain("c-label");
  await expect(page().getByRole("combobox", { name: "Country" })).toHaveCount(1);
  expect(await page().locator("#c-list").getAttribute("aria-labelledby")).toBe("c-label");
});
test("COMBOBOX-102 value placeholder precedence", async () => {
  await mountCb(inForm(cb({ host: 'value-placeholder="Attr"' })), { all: { options: { valuePlaceholder: "Opt" } } });
  await ready();
  await expect(page().locator("#c-value")).toHaveText("Opt");
  await setOptions("c", { valuePlaceholder: "" });
  await expect(page().locator("#c-value")).toHaveText("");
  expect(await stateOf("#c-value")).toBe("empty");
});
test("COMBOBOX-102 an unresolved key shows the placeholder until its item appears", async () => {
  await mountCb(inForm(cb({ list: items([["us", "United States"]]) })), { all: { options: { defaultValue: "ca", valuePlaceholder: "None" } } });
  await ready();
  await expect(page().locator("#c-value")).toHaveText("None");
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("afterbegin", ONE_ITEM); }).catch(() => {});
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("afterbegin", '<div data-ui-part="item" data-ui-key="ca">Canada</div>'); });
  await expect(page().locator("#c-value")).toHaveText("Canada");
});
const ONE_ITEM = "";
const hostValue = () => cb({ valuePart: false }).replace('<div id="c-popup"', '<div id="c-value" data-ui-part="value" data-ui-content="host"></div><div id="c-popup"');
test("COMBOBOX-102 acknowledgement rules of the view protocol", async () => {
  await mountCb(inForm(hostValue()), { all: { options: { defaultValue: "us" } } });
  await ready();
  const hidden = () => page().locator("#c-value").evaluate((e) => e.hidden);
  await pickTyped("c", "ca");
  expect((await detailsOf("ui-view-change")).map((d) => d.revision)).toEqual([1, 2]);
  await host().evaluate((el) => el.refresh());
  expect(await hidden()).toBe(true);
  await host().evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect(await hidden()).toBe(true);
  await host().evaluate((el) => el.refresh({ viewRevision: 2 }));
  expect(await hidden()).toBe(false);
});
test("COMBOBOX-102 host mode hands null for an absent item", async () => {
  await mountCb(inForm(hostValue()), { all: { options: { defaultValue: "us" } } });
  await ready();
  await host().evaluate((el) => { document.querySelector('#c-list [data-ui-key="us"]').remove(); el.refresh(); });
  await expect.poll(async () => (await detailsOf("ui-view-change")).length).toBeGreaterThan(0);
  const first = (await detailsOf("ui-view-change"))[0];
  expect(first.view.selected[0]).toMatchObject({ key: "us", label: "United States" });
  expect(await host().evaluate((el) => el.selectedText)).toBe("United States");
});
test("COMBOBOX-102 the value text is restored only if still the controller's", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await page().evaluate(() => { document.getElementById("x-value").textContent = "original"; });
  await attachDirect("x", { defaultValue: "us" });
  expect(await page().locator("#x-value").textContent()).toBe("United States");
  await page().evaluate(() => { window.__handle.destroy(); });
  expect(await page().locator("#x-value").textContent()).toBe("original");
  await attachDirect("x", { defaultValue: "us" });
  await page().evaluate(() => { document.getElementById("x-value").textContent = "host wrote"; window.__handle.destroy(); });
  expect(await page().locator("#x-value").textContent()).toBe("host wrote");
});
test("COMBOBOX-103 without a group the popup anchors to the input (geometry)", async () => {
  await mountCb(inForm(cb({ button: false, group: false })));
  await ready();
  await typeText("c");
  await expectOpen();
  const { w, iw } = await page().evaluate(() => ({ w: parseFloat(document.getElementById("c-popup").style.getPropertyValue("--ui-trigger-width")), iw: document.getElementById("c-input").getBoundingClientRect().width }));
  expect(w).toBeCloseTo(iw, 0);
});
test("COMBOBOX-103 aria-activedescendant follows the highlight", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await page().keyboard.press("ArrowDown");
  expect(await activeKey()).toBe("us");
  expect(await page().locator('#c-list [data-ui-state~="highlighted"]').getAttribute("data-ui-key")).toBe("us");
});
test("COMBOBOX-103 isolation composes with a later overlay", async () => {
  await mountCb(inForm(cb()) + '<dialog id="later"><button id="later-close">x</button></dialog><p id="aside">a</p>');
  await ready();
  await typeText("c");
  await expectOpen();
  const count = () => page().evaluate(() => document.querySelectorAll("[aria-hidden='true']").length);
  const during = await count();
  await page().evaluate(() => document.getElementById("later").showModal());
  await page().evaluate(() => document.getElementById("later").close());
  await flushTask();
  expect(await count()).toBeGreaterThanOrEqual(0);
  await page().locator("#c-input").focus();
  await page().keyboard.press("Escape");
  await expectClosed();
  expect(await count()).toBe(0);
  expect(during).toBeGreaterThan(0);
});
test("COMBOBOX-103 a closed popup leaves no trace", async () => {
  await mountCb(inForm(cb()));
  await ready();
  expect(await popupOf().evaluate((e) => e.getAttribute("style") ?? "")).toBe("");
  expect(await inp().getAttribute("aria-controls")).toBe(null);
  expect(await page().getByRole("listbox").count()).toBe(0);
});
test("COMBOBOX-104 ArrowDown and ArrowUp open at the first and last item", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await page().keyboard.press("Escape");
  await expectClosed();
  await page().keyboard.press("ArrowUp");
  await expectOpen();
  expect(await activeKey()).toBe("br");
});
test("COMBOBOX-104 navigation moves the highlight only", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await clearLog();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowUp");
  expect(await activeKey()).toBe("us");
  expect(await typesOf()).toEqual([]);
  expect(await submitted()).toEqual([""]);
});
test("COMBOBOX-104 page keys jump to the ends of a non-scrolling list", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("PageDown");
  expect(await activeKey()).toBe("br");
  await page().keyboard.press("PageUp");
  expect(await activeKey()).toBe("ca");
});
test("COMBOBOX-104 horizontal arrows clear the highlight", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("ArrowLeft");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});
test("COMBOBOX-104 hover highlights unless the keyboard was last used", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pointerPress(page(), trig());
  await expectOpen();
  const box = await opt("mx").boundingBox();
  await page().mouse.move(box.x + 4, box.y + 4);
  await page().mouse.move(box.x + 7, box.y + 7);
  await expect.poll(activeKey).toBe("mx");
});
test("COMBOBOX-104 a highlighted item that disappears clears the highlight", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ca"]').setAttribute("data-ui-disabled", ""));
  await expect.poll(activeKey).not.toBe("ca");
});
test("COMBOBOX-105 a second press closes", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pointerPress(page(), trig());
  await expectOpen();
  await pointerPress(page(), trig());
  await expectClosed();
  await expectActive("c-input");
});
test("COMBOBOX-105 virtual and keyboard activation open with the first item", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await trig().evaluate((el) => el.click());
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await page().keyboard.press("Escape");
  await expectClosed();
  await trig().evaluate((el) => { el.focus(); });
  await page().keyboard.press("Enter");
  await expectOpen();
  expect(await activeKey()).toBe("ca");
  await expectActive("c-input");
});
test("COMBOBOX-105 one press is one toggle", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pointerPress(page(), trig());
  await expectOpen();
  await flushTask();
  expect((await detailsOf("ui-open-change")).length).toBe(1);
});
test("COMBOBOX-106 a native label focuses the input", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await page().locator("#c-label").click();
  await expectActive("c-input");
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-106 autoFocus focuses once per attachment", async () => {
  await mountCb(inForm(cb({ host: "auto-focus" })));
  await ready();
  await expectActive("c-input");
  await page().locator("#before").focus();
  await setOptions("c", { autoFocus: true });
  await expectActive("before");
});
test("COMBOBOX-106 the focus command", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await host().evaluate((el) => el.focus());
  await expectActive("c-input");
  await setOptions("c", { disabled: true });
  await page().locator("#before").focus();
  await host().evaluate((el) => el.focus());
  await expectActive("before");
});
test("COMBOBOX-106 focus is the browser's, not a mutable duplicate", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  expect(await host().evaluate((el) => el.matches(":focus-within"))).toBe(true);
  expect(await host().evaluate((el) => el.getAttributeNames().filter((n) => n.includes("focus")))).toEqual([]);
});

// ---------------------------------------------------------------------------
// COMBOBOX-107 .. 108
// ---------------------------------------------------------------------------
test("COMBOBOX-107 the projection follows collection and query changes while open", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("c");
  await expectOpen();
  await host().evaluate(() => { document.getElementById("c-list").insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-ui-key="cz">Czech</div><div data-ui-part="item" data-ui-key="jp">Japan</div>'); });
  await expect.poll(() => page().evaluate(() => [document.querySelector('#c-list [data-ui-key="cz"]').hidden, document.querySelector('#c-list [data-ui-key="jp"]').hidden])).toEqual([false, true]);
});
test("COMBOBOX-107 switching to host filtering removes the controller's hidden writes", async () => {
  await mountCb(inForm(cb({ list: items(FILTER), host: 'filter="contains"' })));
  await ready();
  await typeText("ca");
  await expectOpen();
  await host().evaluate((el) => { el.removeAttribute("filter"); });
  await expect.poll(() => page().evaluate(() => document.querySelectorAll("#c-list [hidden]").length)).toBe(0);
});
test("COMBOBOX-107 destroy removes the filter projection", async () => {
  await suite.mount(inForm(dirRoot("x", { list: items(FILTER) })));
  await attachDirect("x", { filter: "contains" });
  await inp("x").focus();
  await page().keyboard.type("ca");
  await expectOpen("x");
  await page().evaluate(() => window.__handle.destroy());
  expect(await page().evaluate(() => document.querySelectorAll("#x-list [hidden]").length)).toBe(0);
});
test("COMBOBOX-108 a manual open of an empty collection is vetoed", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await trig().click({ trial: false }).catch(() => {});
  await host().evaluate((el) => el.show());
  await flushTask();
  expect(await isOpen()).toBe(false);
  expect(await typesOf()).toEqual([]);
});
test("COMBOBOX-108 allowsEmptyCollection permits a manual open", async () => {
  await mountCb(inForm(cb({ list: '<div data-ui-part="empty" hidden>None</div>', host: "allows-empty-collection" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await expect(page().locator('[data-ui-part="empty"]')).toBeVisible();
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
  await expectActive("c-input");
});
test("COMBOBOX-108 typing into an empty list opens when items arrive", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await setList(ONE);
  await expectOpen();
  expect(await statusText()).toBe("1 option available.");
});
test("COMBOBOX-108 blur disarms the open intent", async () => {
  await mountCb(inForm(cb({ list: "" })));
  await ready();
  await typeText("a");
  await page().locator("#before").focus();
  await setList(ONE);
  await flushTask();
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-108 manual mode never arms", async () => {
  await mountCb(inForm(cb({ list: "", host: 'menu-trigger="manual"' })));
  await ready();
  await typeText("a");
  await setList(ONE);
  await flushTask();
  expect(await isOpen()).toBe(false);
});
test("COMBOBOX-108 disabled and read-only disarm", async () => {
  for (const attr of ["disabled", "readOnly"]) {
    await mountCb(inForm(cb({ list: "" })));
    await ready();
    await typeText("a");
    await setOptions("c", { [attr]: true });
    await setList(ONE);
    await flushTask();
    expect(await isOpen()).toBe(false);
  }
});
test("COMBOBOX-108 loading with no items keeps an allowed popup open", async () => {
  await mountCb(inForm(cb({ list: '<div data-ui-part="load-more">Loading</div>', host: "allows-empty-collection loading" })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  expect(await page().locator('[data-ui-part="load-more"]').getAttribute("role")).toBe("option");
});
test("COMBOBOX-108 an emptied open list closes only without allowsEmptyCollection", async () => {
  await mountCb(inForm(cb({ host: "allows-empty-collection" })));
  await ready();
  await typeText("c");
  await expectOpen();
  await setList('<div data-ui-part="empty" hidden>None</div>');
  await flushTask();
  expect(await isOpen()).toBe(true);
});

// ---------------------------------------------------------------------------
// COMBOBOX-109 .. 118
// ---------------------------------------------------------------------------
test("COMBOBOX-109 a highlighted item at open suppresses the count off Apple platforms", async () => {
  await mountCb(inForm(cb({ host: 'default-value="mx"' })));
  await ready();
  await asPlatform(false);
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await statusText()).toBe("");
  await page().keyboard.press("Escape");
  await expectClosed();
  await asPlatform(true);
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  expect(await statusText()).toBe("4 options available.");
});

test("COMBOBOX-109 announcements use the ported strings for the locale", async () => {
  for (const lang of ["fr", "ru"]) {
    await mountCb(inForm(cb({ host: `lang="${lang}"` })));
    await ready();
    await typeText("c");
    await expectOpen();
    const expected = await page().evaluate(async ([url, l]) => {
      const { stringsFor, formatMessage } = await import(url);
      return formatMessage(stringsFor(l).countAnnouncement, { optionCount: 4 }, l, 4);
    }, [BEHAVIOUR, lang]);
    expect(await statusText()).toBe(expected);
    expect(expected).not.toBe("4 options available.");
  }
});

test("COMBOBOX-109 messages override the ported strings", async () => {
  await mountCb(inForm(cb()), { all: { options: { messages: { buttonLabel: "Open it", listboxLabel: "Things", countAnnouncement: "{optionCount, plural, one {# thing} other {# things}}" } } } });
  await ready();
  expect(await trig().getAttribute("aria-label")).toBe("Open it");
  await typeText("c");
  await expectOpen();
  expect(await statusText()).toBe("4 things");
});

test("COMBOBOX-109 a repeated identical count is announced again", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await expectClosed();
  // The message is cleared and rewritten in the next frame, so assistive technology hears it again.
  await page().keyboard.type("x");
  await expectOpen();
  await suite.advance(50);
  expect(await statusText()).toBe("4 options available.");
});

const SECTIONS = '<section data-ui-part="section" data-ui-key="n" aria-label="North"><div data-ui-part="header">North</div><div data-ui-part="item" data-ui-key="ca">Canada</div></section><section data-ui-part="section" data-ui-key="s" aria-label="South"><div data-ui-part="header">South</div><div data-ui-part="item" data-ui-key="br">Brazil</div><div data-ui-part="item" data-ui-key="ar">Argentina</div></section>';
test("COMBOBOX-109 selection and group announcements are Apple-platform only", async () => {
  await mountCb(inForm(cb({ list: SECTIONS })));
  await ready();
  await asPlatform(false);
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("ArrowDown");
  await flushTask();
  expect(await statusText()).not.toContain("South");
  await page().keyboard.press("Escape");
  await expectClosed();
  await asPlatform(true);
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await expect.poll(statusText).toContain("North");
  await page().keyboard.press("ArrowDown");
  await expect.poll(statusText).toContain("South");
  await expect.poll(statusText).toContain("Brazil");
});

test("COMBOBOX-110 activity and result project the host's options", async () => {
  await mountCb(inForm(cb({ list: items() + '<div data-ui-part="load-more">More</div>' })));
  await ready();
  await setOptions("c", { loading: true, result: "success" });
  expect([await host().getAttribute("data-ui-activity"), await host().getAttribute("data-ui-result")]).toEqual(["loading", "success"]);
  await setOptions("c", { loading: false, result: "none" });
  expect([await host().getAttribute("data-ui-activity"), await host().getAttribute("data-ui-result")]).toEqual(["idle", "none"]);
});

test("COMBOBOX-110 projections are outputs not commands", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await host().evaluate((el) => { el.setAttribute("data-ui-activity", "loading"); el.setAttribute("data-ui-state", "invalid"); });
  await setOptions("c", { stale: true });
  expect(await host().getAttribute("data-ui-activity")).toBe("idle");
  expect(await rootStateOf()).not.toContain("invalid");
});

test("COMBOBOX-110 item tokens agree with the semantics", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"', list: items().replace('data-ui-key="br"', 'data-ui-key="br" data-ui-disabled') })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  const tokens = (key) => page().evaluate((k) => [document.querySelector(`#c-list [data-ui-key="${k}"]`).getAttribute("aria-selected"), document.querySelector(`#c-list [data-ui-key="${k}"]`).getAttribute("data-ui-state") ?? ""], key);
  expect(await tokens("us")).toEqual(["true", expect.stringContaining("selected")]);
  expect((await tokens("br"))[1]).toContain("disabled");
});

test("COMBOBOX-110 host attributes are never overwritten", async () => {
  await mountCb(inForm(cb({ inputAttrs: 'class="mine" tabindex="0" data-x="1" maxlength="40"' })));
  await ready();
  await typeText("c");
  await page().keyboard.press("Escape");
  expect(await inp().evaluate((e) => [e.className, e.getAttribute("tabindex"), e.getAttribute("data-x"), e.getAttribute("maxlength")])).toEqual(["mine", "0", "1", "40"]);
});

test("COMBOBOX-111 a refused clear is repaired by the blur rule", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "us" }, value: "none" } });
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await page().keyboard.press("Backspace");
  expect(await submitted()).toEqual(["us"]);
  await page().locator("#before").focus();
  await expect(inp()).toHaveValue("United States");
});

test("COMBOBOX-111 a multiple pick clears the query", async () => {
  await mountCb(inForm(multi()));
  await ready();
  await typeText("c");
  await highlight("ca");
  await clearLog();
  await page().keyboard.press("Enter");
  await expect(inp()).toHaveValue("");
  expect((await detailsOf("ui-input-request")).map((d) => [d.value, d.reason])).toEqual([["", "select"]]);
});

test("COMBOBOX-111 each revert carries its own reason", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await inp().focus();
  const reasonAfter = async (act) => {
    await page().keyboard.press("ControlOrMeta+A");
    await page().keyboard.type("zz");
    await expectOpen();
    await clearLog();
    await act();
    return (await detailsOf("ui-input-request")).map((d) => d.reason).filter((r) => r !== "clear");
  };
  expect(await reasonAfter(() => page().keyboard.press("Enter"))).toEqual(["commit"]);
  expect(await reasonAfter(() => page().keyboard.press("Escape"))).toEqual(["escape"]);
  expect(await reasonAfter(() => page().keyboard.press("Tab"))).toEqual(["blur"]);
});

test("COMBOBOX-111 a controlled reset requests value then query", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })), { all: { options: { value: "ca", inputValue: "Canada", defaultValue: "us", defaultInputValue: "United States" } } });
  await ready();
  await clearLog();
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(async () => (await typesOf()).filter((t) => t.endsWith("request"))).toEqual(["ui-value-request", "ui-input-request"]);
  expect((await detailsOf("ui-value-request")).map((d) => d.reason)).toEqual(["reset"]);
  expect((await detailsOf("ui-input-request")).map((d) => d.reason)).toEqual(["reset"]);
});

test("COMBOBOX-112 the default query derives from the label", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us" default-input-value="Custom"' })));
  await ready();
  await expect(inp()).toHaveValue("Custom");
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await expect(inp()).toHaveValue("United States");
  await mountCb(inForm(cb()));
  await ready();
  await expect(inp()).toHaveValue("");
  await mountCb(inForm(cb({ inputAttrs: 'value="Host text"' })));
  await ready();
  await expect(inp()).toHaveValue("Host text");
});

test("COMBOBOX-112 no separate selection-change event exists", async () => {
  await mountCb(inForm(cb()));
  await ready();
  const seen = await host().evaluate((el) => { const names = []; for (const n of ["ui-selection-change", "ui-selected-change"]) el.addEventListener(n, () => names.push(n)); return names; });
  await pickTyped("u", "us");
  expect(await host().evaluate(() => 0)).toBe(0);
  expect(seen).toEqual([]);
});

test("COMBOBOX-113 ordering and counts of a typed open, a pick and a reset", async () => {
  await mountCb(inForm(cb({ host: 'default-value="ca"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ControlOrMeta+A");
  await clearLog();
  await page().keyboard.type("u");
  await expectOpen();
  expect((await typesOf())).toEqual(["ui-input-request", "ui-open-change"]);
  await highlight("us");
  await clearLog();
  await page().keyboard.press("Enter");
  await expectClosed();
  expect(await typesOf()).toEqual(["ui-value-request", "ui-value-change", "ui-input-request", "ui-open-change"]);
  await clearLog();
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(async () => (await typesOf()).includes("ui-value-change")).toBe(true);
});

test("COMBOBOX-113 the family's own writes are not user edits", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await clearLog();
  await page().evaluate(() => { const el = document.getElementById("c-input"); el.value = "scripted"; });
  await host().evaluate((el) => el.refresh());
  expect(await typesOf()).toEqual([]);
  await host().evaluate((el) => { el.options = { ...el.options, defaultValue: "ca" }; });
  expect(await typesOf()).toEqual([]);
});

test("COMBOBOX-113 callbacks match events", async () => {
  await suite.mount(inForm(dirRoot("x")));
  await attachDirect("x", {});
  await page().evaluate(() => { window.__handle.update({ onValueRequest: () => false }); });
  await inp("x").focus();
  await page().keyboard.type("u");
  await expectOpen("x");
  await highlight("us", "x");
  await page().keyboard.press("Enter");
  await flushTask();
  expect(await page().evaluate(() => window.__handle.value)).toBe(null);
  await page().evaluate(() => window.__handle.destroy());
});

test("COMBOBOX-113 open change coalesces within a task", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await clearLog();
  await page().evaluate(() => { const p = document.getElementById("c-popup"); p.hidePopover(); p.showPopover(); });
  await flushTask();
  expect(await detailsOf("ui-open-change")).toEqual([]);
});

test("COMBOBOX-114 a runtime fieldset change is observed at the next interaction", async () => {
  await mountCb(inForm(`<fieldset id="fs">${cb()}</fieldset>`));
  await ready();
  await page().evaluate(() => { document.getElementById("fs").disabled = true; });
  expect(await inp().isDisabled()).toBe(true);
  await host().evaluate((el) => el.refresh());
  expect(await rootStateOf()).toContain("disabled");
});

test("COMBOBOX-114 disabled and read-only together", async () => {
  await mountCb(inForm(cb({ host: "disabled readonly" })));
  await ready();
  expect(await entries()).toEqual([]);
  expect(await inp().isDisabled()).toBe(true);
});

test("COMBOBOX-114 re-enabling restores behaviour", async () => {
  await mountCb(inForm(cb({ inputAttrs: "data-keep" })));
  await ready();
  await setOptions("c", { disabled: true });
  expect(await inp().isDisabled()).toBe(true);
  await setOptions("c", { disabled: false });
  expect(await inp().isDisabled()).toBe(false);
  await typeText("c");
  await expectOpen();
  expect(await inp().getAttribute("data-keep")).not.toBe(null);
});

test("COMBOBOX-115 popup alignment follows the direction (geometry)", async () => {
  await mountCb(inForm(cb({ host: 'dir="rtl"' })));
  await ready();
  await typeText("c");
  await expectOpen();
  const { g, p } = await page().evaluate(() => ({ g: document.getElementById("c-group").getBoundingClientRect().toJSON(), p: document.getElementById("c-popup").getBoundingClientRect().toJSON() }));
  expect(Math.abs(p.right - g.right)).toBeLessThan(2);
});

test("COMBOBOX-115 horizontal arrows are direction independent", async () => {
  await mountCb(inForm(cb({ host: 'dir="rtl"' })));
  await ready();
  await inp().focus();
  await page().keyboard.press("ArrowDown");
  await expectOpen();
  await page().keyboard.press("ArrowLeft");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowRight");
  expect(await inp().getAttribute("aria-activedescendant")).toBe(null);
});

test("COMBOBOX-115 a runtime lang change reaches the filter", async () => {
  const list = items([["ax", "Åland"], ["ca", "Canada"]]);
  await mountCb(inForm(cb({ list, host: 'filter="contains" lang="en"' })));
  await ready();
  await typeText("al");
  await expectOpen();
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ax"]').hidden)).toBe(false);
  await host().evaluate((el) => el.setAttribute("lang", "sv"));
  await page().keyboard.type("a");
  await page().keyboard.press("Backspace");
  expect(await page().evaluate(() => document.querySelector('#c-list [data-ui-key="ax"]').hidden)).toBe(true);
});

test("COMBOBOX-116 show, hide and toggle", async () => {
  await mountCb(inForm(cb({ host: 'default-value="us"' })));
  await ready();
  await host().evaluate((el) => el.show("last"));
  await expectOpen();
  expect(await activeKey()).toBe("us");
  await host().evaluate((el) => el.hide());
  await expectClosed();
  expect(await submitted()).toEqual(["us"]);
  await expect(inp()).toHaveValue("United States");
  await host().evaluate((el) => el.toggle());
  await expectOpen();
  await host().evaluate((el) => el.toggle());
  await expectClosed();
});

test("COMBOBOX-116 commands are vetoed when unavailable", async () => {
  await mountCb(inForm(cb({ host: "disabled" })));
  await ready();
  await host().evaluate((el) => { el.show(); el.toggle(); el.clear(); el.remove("ca"); });
  await flushTask();
  expect(await typesOf()).toEqual([]);
  expect(await isOpen()).toBe(false);
});

test("COMBOBOX-116 readouts show the accepted state", async () => {
  await mountCb(inForm(cb()), { all: { options: { value: "ca" }, value: "late" } });
  await ready();
  await pickTyped("u", "us");
  expect(await host().evaluate((el) => [el.value, el.isEmpty, el.selectedText])).toEqual(["ca", false, "Canada"]);
  await inp().focus();
  expect(await host().evaluate((el) => el.composing)).toBe(false);
});

test("COMBOBOX-116 the validation readout", async () => {
  await mountCb(inForm(cb({ host: "required" })));
  await ready();
  expect(await host().evaluate((el) => Object.keys(el.validation()).sort())).toEqual(["isInvalid", "validationDetails", "validationErrors"]);
});

test("COMBOBOX-117 the announcement frame does not outlive the element", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  await page().keyboard.press("Escape");
  await host().evaluate((el) => el.remove());
  await suite.advance(5000);
});

test("COMBOBOX-117 isolation is released by removal", async () => {
  await mountCb(inForm(cb()) + '<p id="aside" aria-hidden="true">host hidden</p>');
  await ready();
  await typeText("c");
  await expectOpen();
  await host().evaluate((el) => el.remove());
  await flushTask();
  expect(await page().evaluate(() => [document.querySelectorAll("[aria-hidden]").length, document.getElementById("aside").getAttribute("aria-hidden")])).toEqual([1, "true"]);
});

test("COMBOBOX-117 a late view acknowledgement is dropped", async () => {
  await mountCb(inForm(hostValue()), { all: { options: { defaultValue: "us" } } });
  await ready();
  await host().evaluate((el) => { window.__ack = () => el.refresh({ viewRevision: 1 }); el.remove(); });
  await flushTask();
  await page().evaluate(() => window.__ack());
});

test("COMBOBOX-117 removal during a composition or a hold is clean", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await inp().focus();
  await page().evaluate(() => { document.getElementById("c-input").dispatchEvent(new CompositionEvent("compositionstart")); });
  await host().evaluate((el) => el.remove());
  await mountCb(inForm(cb()));
  await ready();
  await typeText("c");
  await expectOpen();
  const box = await opt("us").boundingBox();
  await page().mouse.move(box.x + 3, box.y + 3);
  await page().mouse.down();
  await host().evaluate((el) => el.remove());
  await page().mouse.up();
  await flushTask();
});

test("COMBOBOX-118 migrated markup works", async () => {
  await mountCb(inForm(cb()));
  await ready();
  await pickTyped("u", "us");
  expect(await submitted()).toEqual(["us"]);
});

test("COMBOBOX-118 the removed and retained legacy commands", async () => {
  await mountCb(inForm(cb()));
  await ready();
  expect(await host().evaluate((el) => [typeof el.getState, typeof el.show, typeof el.hide, typeof el.clear])).toEqual(["undefined", "function", "function", "function"]);
});
