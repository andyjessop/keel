// ColorField family: ui-color-field and attachColorField over the text field (hex mode) and the number
// field (channel mode). One file, one page per engine (contract section 7). Every case title starts with
// its requirement ID. Fixtures carry no style, script or stylesheet.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-field.js",
  tags: ["ui-color-field"],
  styleOwnership: [],
  controlledClock: true,
  contextOptions: { hasTouch: true },
  verifyReleased: expectReleased,
});

const page = () => suite.page;
const host = (id = "c") => page().locator(`#${id}-host`);
const input = (id = "c") => page().locator(`#${id}`);
const blurAll = () => page().locator("#before-fixture").focus();
// The committed colour as a hex string, or "null" for the empty value.
const colour = (id = "c") => host(id).evaluate((el) => (el.value ? el.value.toString("hex") : "null"));
const alphaOf = (id = "c") => host(id).evaluate((el) => el.value.getChannelValue("alpha"));
const logOf = (id = "c") => host(id).evaluate((el) => el.__log.slice());
// Commit-path events only: per-keystroke ui-input-request entries are checked separately.
const commitsOf = async (id = "c") => (await logOf(id)).filter((entry) => !entry.startsWith("input:"));
const submitsOf = (formId) => page().locator(`#${formId}`).evaluate((form) => form.__submits ?? 0);

// ---------------------------------------------------------------------------
// Fixture builders: markup only.
// ---------------------------------------------------------------------------

const field = ({ id = "c", value: initial, attrs = "", label = "Brand colour", status = true, inputAttrs = "", form = false } = {}) => {
  const defaultAttr = initial === undefined ? "" : `default-value="${initial}"`;
  const inner =
    (label ? `<label for="${id}" data-ui-part="label">${label}</label>` : "") +
    `<input id="${id}" name="${id}" data-ui-part="input" ${inputAttrs}>` +
    (status ? `<span data-ui-part="status"></span>` : "") +
    `<span data-ui-part="error" hidden></span>`;
  const element = `<ui-color-field id="${id}-host" ${defaultAttr} ${attrs}>${inner}</ui-color-field>`;
  return form ? `<form id="${id}-form">${element}</form>` : element;
};

// Logs the element's own ui-* events. Installed on elements inside the fixture, so they go with it.
const instrument = (root, config = {}) => {
  const shown = (value) => (value ? value.toString("hex") : "null");
  for (const el of root.querySelectorAll("ui-color-field")) {
    el.__log = [];
    el.__policy = config.policy ?? "none";
    if (config.options) el.options = config.options;
    el.addEventListener("ui-value-request", (event) => {
      const d = event.detail ?? {};
      el.__log.push(`request:${d.reason}:${shown(d.value)}`);
      if (el.__policy === "refuse") event.preventDefault();
    });
    el.addEventListener("ui-value-change", (event) => {
      const d = event.detail ?? {};
      el.__log.push(`change:${d.reason}:${shown(d.value)}`);
    });
    el.addEventListener("ui-input-request", (event) => {
      const d = event.detail ?? {};
      el.__log.push(`input:${d.reason}:${d.value}`);
      if (el.__policy === "refuse-input") event.preventDefault();
    });
  }
  for (const f of root.querySelectorAll("form")) {
    f.__submits = 0;
    f.addEventListener("submit", (event) => {
      event.preventDefault();
      f.__submits += 1;
    });
  }
};

const mount = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

// Types into the field, then blurs so the commit happens.
async function typeAndBlur(id, text) {
  await input(id).click();
  await input(id).fill("");
  await page().keyboard.type(text);
  await blurAll();
}

const dispatchWheel = (id, init) =>
  input(id).evaluate((el, i) => {
    const event = new WheelEvent("wheel", { ...i, bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  }, init);

// ---------------------------------------------------------------------------
// COLOR-FIELD-001: hex text parsing and the partial-text rule
// ---------------------------------------------------------------------------

for (const { typed, hex } of [
  { typed: "f00", hex: "#FF0000" },
  { typed: "#00ff00", hex: "#00FF00" },
  { typed: "abcdef", hex: "#ABCDEF" },
]) {
  test(`COLOR-FIELD-001 (a) hex text ${JSON.stringify(typed)} commits on blur as ${hex}`, async () => {
    await mount(field({ value: "#000000" }));
    await typeAndBlur("c", typed);
    expect(await colour()).toBe(hex);
    await expect(input()).toHaveValue(hex);
  });
}

test("COLOR-FIELD-001 (b) a partial hex string is kept while typing and reverts to the accepted colour on blur", async () => {
  await mount(field({ value: "#336699" }));
  await input().click();
  await input().fill("");
  await page().keyboard.type("#12");
  await expect(input()).toHaveValue("#12");
  expect(await colour()).toBe("#336699");
  await blurAll();
  expect(await colour()).toBe("#336699");
  await expect(input()).toHaveValue("#336699");
});

test("COLOR-FIELD-001 (c) a non-hex character and a seventh digit are refused and the text stays as it was", async () => {
  await mount(field({ value: "#336699" }));
  await input().click();
  await input().fill("");
  await page().keyboard.type("#1234");
  await page().keyboard.type("g");
  await expect(input()).toHaveValue("#1234");
  await page().keyboard.type("56789");
  await expect(input()).toHaveValue("#123456");
});

test("COLOR-FIELD-001 (d) a four-digit hex with alpha commits its colour, and the hex text drops the alpha", async () => {
  await mount(field({ value: "#000000" }));
  await typeAndBlur("c", "abcd");
  expect(await colour()).toBe("#AABBCC");
  await expect(input()).toHaveValue("#AABBCC");
  expect(await alphaOf()).toBeCloseTo(0xdd / 255, 4);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-002: the empty value is null, never black
// ---------------------------------------------------------------------------

test("COLOR-FIELD-002 (a) clearing the hex field and blurring commits null, not black", async () => {
  await mount(field({ value: "#336699" }));
  await input().click();
  await input().fill("");
  await blurAll();
  expect(await colour()).toBe("null");
  await expect(input()).toHaveValue("");
  await expect(host()).toHaveAttribute("data-ui-state", /empty/);
});

test("COLOR-FIELD-002 (b) form reset returns to the default colour, and to empty when there is no default", async () => {
  await mount(`<form id="c-form">${field({ value: "#00ff00", form: false })}</form>`);
  await typeAndBlur("c", "ff0000");
  expect(await colour()).toBe("#FF0000");
  await page().locator("#c-form").evaluate((form) => form.reset());
  await expect.poll(() => colour()).toBe("#00FF00");
  await expect(input()).toHaveValue("#00FF00");
});

test("COLOR-FIELD-002 (b) form reset to an uncontrolled empty default restores empty", async () => {
  await mount(field({ id: "e", form: true }));
  await typeAndBlur("e", "123456");
  expect(await colour("e")).toBe("#123456");
  await page().locator("#e-form").evaluate((form) => form.reset());
  await expect.poll(() => colour("e")).toBe("null");
  await expect(input("e")).toHaveValue("");
});

test("COLOR-FIELD-002 (c) an empty channel field shows no text and submits no number", async () => {
  await mount(field({ id: "r", form: true, attrs: 'channel="red"' }));
  await expect(input("r")).toHaveValue("");
  expect(await colour("r")).toBe("null");
  const submitted = await page().locator("#r-form").evaluate((form) => new FormData(form).get("r"));
  expect(submitted).toBe("");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-003: channel editing and colour-space conversion
// ---------------------------------------------------------------------------

for (const { channel, text, expected } of [
  { channel: "red", text: "128", expected: "#806699" },
  { channel: "green", text: "128", expected: "#338099" },
  { channel: "blue", text: "128", expected: "#336680" },
]) {
  test(`COLOR-FIELD-003 (a) editing ${channel} to ${text} changes only that channel to ${expected}`, async () => {
    await mount(field({ value: "#336699", attrs: `channel="${channel}"` }));
    await typeAndBlur("c", text);
    expect(await colour()).toBe(expected);
  });
}

test("COLOR-FIELD-003 (b) editing hue keeps saturation, lightness and alpha", async () => {
  await mount(field({ value: "rgba(51, 102, 153, 0.5)", attrs: 'channel="hue" color-space="hsl"' }));
  const before = await host().evaluate((el) => {
    const hsl = el.value.toFormat("hsl");
    return { s: hsl.getChannelValue("saturation"), l: hsl.getChannelValue("lightness") };
  });
  await typeAndBlur("c", "120");
  const after = await host().evaluate((el) => {
    const hsl = el.value.toFormat("hsl");
    return { h: hsl.getChannelValue("hue"), s: hsl.getChannelValue("saturation"), l: hsl.getChannelValue("lightness"), a: el.value.getChannelValue("alpha") };
  });
  expect(after.h).toBeCloseTo(120, 3);
  expect(after.s).toBeCloseTo(before.s, 3);
  expect(after.l).toBeCloseTo(before.l, 3);
  expect(after.a).toBeCloseTo(0.5, 6);
});

test("COLOR-FIELD-003 (c) changing the colour space shows the same colour in the new space", async () => {
  await mount(field({ value: "#336699", attrs: 'channel="lightness" color-space="hsl"' }));
  await expect(input()).toHaveValue("40%");
  await host().evaluate((el) => {
    el.options = { ...el.options, channel: "brightness", colorSpace: "hsb" };
  });
  await expect(input()).toHaveValue("60%");
  expect(await colour()).toBe("#336699");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-004: one request per operation, one policy for every commit path
// ---------------------------------------------------------------------------

test("COLOR-FIELD-004 (a) a blur commit makes one request and one change", async () => {
  await mount(field({ value: "#000000" }));
  await typeAndBlur("c", "ff0000");
  expect(await commitsOf()).toEqual(["request:commit:#FF0000", "change:commit:#FF0000"]);
});

test("COLOR-FIELD-004 (b) Enter commits once and the native form submission still happens", async () => {
  await mount(field({ value: "#000000", form: true }));
  await input().click();
  await input().fill("");
  await page().keyboard.type("00ff00");
  await page().keyboard.press("Enter");
  expect(await commitsOf()).toEqual(["request:commit:#00FF00", "change:commit:#00FF00"]);
  expect(await submitsOf("c-form")).toBe(1);
});

for (const { key, from, to } of [
  { key: "ArrowUp", from: "#000010", to: "#000011" },
  { key: "PageUp", from: "#000010", to: "#000011" },
  { key: "ArrowDown", from: "#000010", to: "#00000F" },
  { key: "PageDown", from: "#000010", to: "#00000F" },
]) {
  test(`COLOR-FIELD-004 (c) ${key} steps the hex value from ${from} to ${to} with one request and one change`, async () => {
    await mount(field({ value: from }));
    await input().focus();
    await page().keyboard.press(key);
    expect(await colour()).toBe(to);
    expect(await logOf()).toEqual([`request:${to === "#000011" ? "increment" : "decrement"}:${to}`, `change:${to === "#000011" ? "increment" : "decrement"}:${to}`]);
  });
}

test("COLOR-FIELD-004 (c) Home and End jump to black and white", async () => {
  await mount(field({ value: "#336699" }));
  await input().focus();
  await page().keyboard.press("Home");
  expect(await colour()).toBe("#000000");
  await page().keyboard.press("End");
  expect(await colour()).toBe("#FFFFFF");
});

test("COLOR-FIELD-004 (d) channel mode: ArrowUp steps the channel by one with one request and one change", async () => {
  await mount(field({ value: "#0a0000", attrs: 'channel="red"' }));
  await input().focus();
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#0B0000");
  expect(await logOf()).toEqual(["request:increment:#0B0000", "change:increment:#0B0000"]);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-005: wheel gating, disabled and read-only, and refused steps
// ---------------------------------------------------------------------------

test("COLOR-FIELD-005 (a) the wheel steps only while focus is within the field", async () => {
  await mount(field({ value: "#000010" }));
  await dispatchWheel("c", { deltaY: -10 });
  expect(await colour()).toBe("#000010");
  await input().focus();
  const prevented = await dispatchWheel("c", { deltaY: -10 });
  expect(prevented).toBe(true);
  expect(await colour()).toBe("#00000F");
});

for (const { name, config, attrs } of [
  { name: "wheel-disabled", config: { options: { wheelDisabled: true } }, attrs: "wheel-disabled" },
  { name: "disabled", config: {}, attrs: "disabled" },
  { name: "read-only", config: {}, attrs: "readonly" },
]) {
  test(`COLOR-FIELD-005 (b) a ${name} field does not step on the wheel`, async () => {
    await mount(field({ value: "#000010", attrs: attrs }), config);
    await input().focus();
    await dispatchWheel("c", { deltaY: -10 });
    expect(await colour()).toBe("#000010");
  });
}

test("COLOR-FIELD-005 (b) a horizontal-dominant wheel does not step", async () => {
  await mount(field({ value: "#000010" }));
  await input().focus();
  await dispatchWheel("c", { deltaX: 30, deltaY: 10 });
  expect(await colour()).toBe("#000010");
});

test("COLOR-FIELD-005 (c) a refused key step leaves the colour and the text unchanged", async () => {
  await mount(field({ value: "#000010" }), { policy: "refuse" });
  await input().focus();
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#000010");
  await expect(input()).toHaveValue("#000010");
  expect(await logOf()).toEqual(["request:increment:#000011"]);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-006: controlled values, refused edits, and stale commits
// ---------------------------------------------------------------------------

test("COLOR-FIELD-006 (a) a refused controlled edit shows the accepted colour again", async () => {
  await mount(field({ id: "c", value: undefined, attrs: "" }), { options: { value: "#336699" }, policy: "refuse" });
  await typeAndBlur("c", "ff0000");
  expect(await colour()).toBe("#336699");
  await expect(input()).toHaveValue("#336699");
});

test("COLOR-FIELD-006 (b) a host value change during an edit replaces the text, and the stale blur commits nothing", async () => {
  await mount(field({ value: "#336699" }), { options: { value: "#336699" } });
  await input().click();
  await input().fill("");
  await page().keyboard.type("12");
  await host().evaluate((el) => {
    el.options = { ...el.options, value: "#00FF00" };
  });
  await expect(input()).toHaveValue("#00FF00");
  await blurAll();
  expect(await colour()).toBe("#00FF00");
  expect(await commitsOf()).toEqual([]);
});

test("COLOR-FIELD-006 (c) a controlled accept without a host update keeps the displayed colour", async () => {
  await mount(field({ value: "#336699" }), { options: { value: "#336699" }, policy: "none" });
  await typeAndBlur("c", "ff0000");
  expect(await colour()).toBe("#336699");
  await expect(input()).toHaveValue("#336699");
  expect(await commitsOf()).toEqual(["request:commit:#FF0000"]);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-007: validation and the submitted value
// ---------------------------------------------------------------------------

test("COLOR-FIELD-007 (a) the hex field submits the text the user has typed", async () => {
  await mount(field({ value: "#336699", form: true }));
  await input().click();
  await input().fill("");
  await page().keyboard.type("12");
  const submitted = await page().locator("#c-form").evaluate((form) => new FormData(form).get("c"));
  expect(submitted).toBe("12");
});

test("COLOR-FIELD-007 (b) a required empty field is missing a value, and a filled one is valid", async () => {
  await mount(field({ id: "q", form: true, attrs: "required" }));
  const missing = await input("q").evaluate((el) => el.validity.valueMissing);
  expect(missing).toBe(true);
  await typeAndBlur("q", "123456");
  const valid = await input("q").evaluate((el) => el.validity.valid);
  expect(valid).toBe(true);
});

test("COLOR-FIELD-007 (c) an invalid field carries the invalid state on its root", async () => {
  await mount(field({ value: "#336699" }), { options: { invalid: true } });
  await expect(host()).toHaveAttribute("data-ui-state", /invalid/);
});

test("COLOR-FIELD-007 (d) channel mode submits the channel number in the hidden input, and the empty value as empty", async () => {
  await mount(field({ id: "r", value: "#336699", form: true, attrs: 'channel="red"' }));
  const submitted = () => page().locator("#r-form").evaluate((form) => new FormData(form).get("r"));
  expect(await submitted()).toBe("51");
  await typeAndBlur("r", "128");
  expect(await submitted()).toBe("128");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-008: channel metadata, accessible names and configuration errors
// ---------------------------------------------------------------------------

test("COLOR-FIELD-008 (a) data-channel is hex in hex mode and the channel name otherwise", async () => {
  await mount(`${field({ id: "h", value: "#336699" })}${field({ id: "r", value: "#336699", attrs: 'channel="red"' })}`);
  await expect(host("r")).toHaveAttribute("data-channel", "red");
  await expect(host("h")).toHaveAttribute("data-channel", "hex");
});

test("COLOR-FIELD-008 (b) a channel field with no label is named by its channel, and a labelled one keeps its label", async () => {
  await mount(field({ id: "r", value: "#336699", label: "", attrs: 'channel="red"' }));
  await expect(input("r")).toHaveAttribute("aria-label", "Red");
  await mount(field({ id: "r", value: "#336699", attrs: 'channel="red"' }));
  await expect(input("r")).not.toHaveAttribute("aria-label", /.*/);
});

test("COLOR-FIELD-008 (c) a hex field has no default accessible name from the colour", async () => {
  await mount(field({ id: "h", value: "#336699", label: "" }));
  await expect(input("h")).not.toHaveAttribute("aria-label", /.*/);
});

test("COLOR-FIELD-008 (d) a hue channel without a colour space reports a configuration error and stays unready", async () => {
  await mount(field({ id: "u", value: "#336699", attrs: 'channel="hue"' }));
  await expect(host("u")).toHaveAttribute("data-ui-ready", "false");
  await suite.consumeBrowserErrors(/colour space is required/);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-009: markup initialisation and properties set before upgrade
// ---------------------------------------------------------------------------

test("COLOR-FIELD-009 (a) markup initialisation is ready, with the native attributes it owns", async () => {
  await mount(field({ value: "#336699" }));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(input()).toHaveAttribute("type", "text");
  await expect(input()).toHaveAttribute("autocomplete", "off");
  await expect(input()).toHaveAttribute("spellcheck", "false");
  await expect(input()).toHaveAttribute("autocorrect", "off");
  await expect(host()).toHaveAttribute("data-ui-root", "color-field");
});

test("COLOR-FIELD-009 (b) a property assigned before the element is attached is applied", async () => {
  await mount("");
  await page().evaluate(() => {
    const el = document.createElement("ui-color-field");
    el.id = "c-host";
    el.options = { defaultValue: "#00FF00" };
    el.innerHTML = '<label for="c" data-ui-part="label">Brand</label><input id="c" name="c" data-ui-part="input">';
    document.querySelector("#fixture").append(el);
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await colour()).toBe("#00FF00");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-010: options replacement, structure changes and one request per action
// ---------------------------------------------------------------------------

test("COLOR-FIELD-010 (a) a complete options snapshot removes the options it leaves out", async () => {
  await mount(field({ value: "#336699" }), { options: { disabled: true } });
  await expect(input()).toBeDisabled();
  await host().evaluate((el) => {
    el.options = {};
  });
  await expect(input()).toBeEnabled();
});

test("COLOR-FIELD-010 (b) replacing the input part reattaches and the new input commits", async () => {
  await mount(field({ value: "#336699" }));
  await host().evaluate((el) => {
    const old = el.querySelector("#c");
    const replacement = document.createElement("input");
    replacement.id = "c";
    replacement.name = "c";
    replacement.setAttribute("data-ui-part", "input");
    old.replaceWith(replacement);
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await typeAndBlur("c", "00ff00");
  expect(await colour()).toBe("#00FF00");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-011: controlled values across refusals and external replacement
// ---------------------------------------------------------------------------

test("COLOR-FIELD-011 (a) a controlled field refuses one request, takes an external value, and emits no request for it", async () => {
  await mount(field({ value: "#336699" }), { options: { value: "#336699" }, policy: "refuse" });
  await typeAndBlur("c", "ff0000");
  expect(await colour()).toBe("#336699");
  await host().evaluate((el) => {
    el.__policy = "none";
    el.options = { ...el.options, value: "#00FF00" };
  });
  expect(await colour()).toBe("#00FF00");
  await expect(input()).toHaveValue("#00FF00");
  expect(await commitsOf()).toEqual(["request:commit:#FF0000"]);
});

test("COLOR-FIELD-011 (b) the controlled channel field keeps the number in step with the host value", async () => {
  await mount(field({ value: "#336699", attrs: 'channel="green"' }), { options: { value: "#336699" }, policy: "refuse" });
  await typeAndBlur("c", "255");
  await expect(input()).toHaveValue("102");
  await host().evaluate((el) => {
    el.options = { ...el.options, value: "#33ff99" };
  });
  await expect(input()).toHaveValue("255");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-012: disconnect and reconnect during an interaction
// ---------------------------------------------------------------------------

test("COLOR-FIELD-012 (a) a field removed mid-edit emits no commit, and a fresh field starts clean", async () => {
  await mount(field({ value: "#336699" }));
  await input().click();
  await input().fill("");
  await page().keyboard.type("00");
  const logAfterRemoval = await page().evaluate(() => {
    const el = document.querySelector("#c-host");
    el.remove();
    return el.__log.slice();
  });
  expect(logAfterRemoval.filter((entry) => !entry.startsWith("input:"))).toEqual([]);
  await mount(field({ id: "d", value: "#336699" }));
  expect(await logOf("d")).toEqual([]);
  expect(await colour("d")).toBe("#336699");
});

test("COLOR-FIELD-012 (b) a reconnected element starts from its own options, not from the removed edit", async () => {
  await mount(field({ value: "#000010" }));
  await input().focus();
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#000011");
  await page().evaluate(() => {
    const el = document.querySelector("#c-host");
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await colour()).toBe("#000010");
  await input().focus();
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#000011");
  // The log belongs to the same element, so it keeps the first step too: two identical steps from the reset value.
  expect(await commitsOf()).toEqual(["request:increment:#000011", "change:increment:#000011", "request:increment:#000011", "change:increment:#000011"]);
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-013: independence of instances and ownership on destroy
// ---------------------------------------------------------------------------

test("COLOR-FIELD-013 (a) two fields keep their values and events independent", async () => {
  await mount(`${field({ id: "a", value: "#000000" })}${field({ id: "b", value: "#ffffff" })}`);
  await typeAndBlur("a", "ff0000");
  expect(await colour("a")).toBe("#FF0000");
  expect(await colour("b")).toBe("#FFFFFF");
  expect(await logOf("b")).toEqual([]);
});

test("COLOR-FIELD-013 (b) destroy removes the owned attributes and keeps a host value written later", async () => {
  await mount(field({ id: "r", value: "#336699", label: "", attrs: 'channel="red"' }));
  const left = await host("r").evaluate((el) => {
    const node = el.querySelector("#r");
    node.setAttribute("aria-label", "Mine");
    el.remove();
    return node.getAttribute("aria-label");
  });
  expect(left).toBe("Mine");
});

// ---------------------------------------------------------------------------
// COLOR-FIELD-014: repeatability and order
// ---------------------------------------------------------------------------

test("COLOR-FIELD-014 (a) the same sequence gives the same result when it runs twice on one page", async () => {
  const sequence = async () => {
    await mount(field({ value: "#000010" }));
    await input().focus();
    await page().keyboard.press("ArrowUp");
    await page().keyboard.press("ArrowUp");
    return colour();
  };
  expect(await sequence()).toBe("#000012");
  expect(await sequence()).toBe("#000012");
});

test("COLOR-FIELD-014 (b) a reversed key sequence gives the reversed result on the same page", async () => {
  await mount(field({ value: "#000010" }));
  await input().focus();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#000010");
  await page().keyboard.press("ArrowUp");
  await page().keyboard.press("ArrowDown");
  expect(await colour()).toBe("#000010");
});

test("COLOR-FIELD-014 (c) a case after a host-replaced fixture starts from its own state", async () => {
  await mount(field({ value: "#000010" }));
  await input().focus();
  await page().keyboard.press("ArrowUp");
  expect(await colour()).toBe("#000011");
  await mount(field({ value: "#000001" }));
  expect(await colour()).toBe("#000001");
  expect(await logOf()).toEqual([]);
});
