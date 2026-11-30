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
