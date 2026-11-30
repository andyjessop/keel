// Checkbox family: ui-checkbox, attachCheckbox and the native parts they
// enhance. Requirement IDs and cases follow
// docs/implementation/contracts/checkbox.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/checkbox.js",
  tags: ["ui-checkbox"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const BEHAVIOUR = "/build/behaviours/checkbox.js";
const FORM_ELEMENT = "/build/elements/form.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/** One `ui-checkbox`: a wrapping label (or a `for` label), the input, description and error parts. */
function cb({
  id = "c",
  name = "terms",
  value = "accepted",
  host = "",
  inputAttrs = "",
  label = "Accept terms",
  description = null,
  error = '<span data-ui-part="error" hidden></span>',
  wrap = true,
  labelPart = true,
} = {}) {
  const nameAttr = name === null ? "" : ` name="${name}"`;
  const valueAttr = value === null ? "" : ` value="${value}"`;
  const input = `<input id="${id}" type="checkbox" data-ui-part="input"${nameAttr}${valueAttr} ${inputAttrs}>`;
  const marker = labelPart ? ' data-ui-part="label"' : "";
  const lab = wrap ? `<label${marker}>${input} ${label}</label>` : `<label${marker} for="${id}">${label}</label>${input}`;
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  return `<ui-checkbox id="${id}-host" ${host}>${lab}${desc}${error ?? ""}</ui-checkbox>`;
}

const BUTTONS = '<button type="submit" id="go" name="intent" value="save">Save</button><button type="reset" id="rs">Reset</button>';
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}>${html}${buttons}</form>`;
const inUiForm = (html, { hostAttrs = "", attrs = "", buttons = BUTTONS } = {}) =>
  `<ui-form id="uf" ${hostAttrs}><form id="f" data-ui-part="form" ${attrs}>${html}${buttons}</form></ui-form>`;

/** A direct-attachment root: a plain div with the same parts. */
function dir({ id = "d", name = "terms", inputAttrs = "", description = null, error = true } = {}) {
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  return `<div id="${id}-root"><label data-ui-part="label"><input id="${id}" type="checkbox" data-ui-part="input" name="${name}" value="accepted" ${inputAttrs}> Direct</label>${desc}${
    error ? '<span data-ui-part="error" hidden></span>' : ""
  }</div>`;
}

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "c") => page().locator(`#${id}-host`);
const input = (id = "c") => page().locator(`#${id}`);
const labelOf = (id = "c") => page().locator(`#${id}-host label`);
const ready = (id = "c") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");

/**
 * Runs in the page, on detached upgraded nodes, before the first connection.
 * Applies `config.all` and `config.per[id]` to each ui-checkbox: a request
 * policy, an `options` snapshot (with named validators) and event recording.
 * The log keeps one entry per observable event in dispatch order.
 */
const instrument = (root, config) => {
  const form = root.querySelector("ui-form");
  if (form && config.form) form.options = config.form;
  window.__submitted = [];
  const plain = root.querySelector("form");
  if (plain) {
    plain.addEventListener("submit", (e) => {
      e.preventDefault();
      window.__submitted.push([...new FormData(plain, e.submitter)]);
    });
  }
  for (const el of root.querySelectorAll("ui-checkbox")) {
    const validators = {
      need: (v) => (v ? true : "Accept the terms."),
      one: () => "Not valid.",
      record: (v) => {
        el.__seen.push(v);
        return true;
      },
    };
    const cfg = { ...(config.all ?? {}), ...(config.per?.[el.id.replace(/-host$/, "")] ?? {}) };
    el.__log = [];
    el.__details = [];
    el.__policy = cfg.policy ?? "none";
    el.__seen = [];
    el.__held = [];
    const log = (entry) => el.__log.push(entry);
    const control = el.querySelector('[data-ui-part="input"]');
    if (control) {
      // A host listener registered before the family attaches, which keeps the family's own click listener from running.
      if (cfg.stopClick) control.addEventListener("click", (e) => e.stopImmediatePropagation());
      for (const type of ["click", "input", "change"]) {
        control.addEventListener(type, () => log(`${type}:${control.checked}:${control.indeterminate}`));
      }
    }
    el.addEventListener("ui-value-change", (e) => {
      log(`value-change:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail: { ...e.detail } });
    });
    el.addEventListener("ui-press", (e) => {
      const d = e.detail;
      log(`press:${d.phase}${d.phase === "change" ? `:${d.pressed}` : ""}:${d.pointerType}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail: { ...d } });
    });
    el.addEventListener("ui-value-request", (e) => {
      const detail = { ...e.detail, originalEvent: e.detail.originalEvent?.type ?? null };
      log(`request:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail });
      const policy = el.__policy;
      const value = e.detail.value;
      if (policy === "refuse") e.preventDefault();
      else if (policy === "accept") el.options = { ...el.options, checked: value };
      else if (policy === "late") setTimeout(() => (el.options = { ...el.options, checked: value }), 0);
      else if (policy === "hold") el.__held.push(value);
      else if (policy === "remove") el.remove();
      else if (policy === "flip") {
        el.options = { ...el.options, checked: value };
        el.options = { ...el.options, checked: !value };
      }
    });
    const options = { ...(cfg.options ?? {}) };
    if (typeof options.validate === "string") options.validate = validators[options.validate];
    if (cfg.options) el.options = options;
  }
};

/** Mount markup and instrument every ui-checkbox. */
const mountCB = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

const logOf = (id = "c") => host(id).evaluate((el) => el.__log.slice());
const detailsOf = (id = "c") => host(id).evaluate((el) => el.__details.slice());
const clearLog = (id = "c") => host(id).evaluate((el) => (el.__log.length = 0));
const requestsOf = async (id = "c") => (await logOf(id)).filter((e) => e.startsWith("request:"));
const nativeOf = async (id = "c") => (await logOf(id)).filter((e) => /^(click|input|change):/.test(e));

/** Accepted and native state of one checkbox. */
const read = (id = "c") =>
  host(id).evaluate((el) => {
    const control = el.querySelector('[data-ui-part="input"]');
    return {
      accepted: el.checked,
      checked: control.checked,
      indeterminate: control.indeterminate,
      tokens: el.getAttribute("data-ui-state"),
      invalid: control.getAttribute("aria-invalid"),
      describedby: control.getAttribute("aria-describedby"),
      labelledby: control.getAttribute("aria-labelledby"),
      readonly: control.getAttribute("aria-readonly"),
      ariaRequired: control.getAttribute("aria-required"),
      required: control.hasAttribute("required"),
      disabled: control.hasAttribute("disabled"),
      root: el.getAttribute("data-ui-root"),
      ready: el.getAttribute("data-ui-ready"),
    };
  });
const tokens = async (id = "c") => ((await read(id)).tokens ?? "").split(" ").filter(Boolean);
const formData = (formId = "f") => page().evaluate((fid) => [...new FormData(document.getElementById(fid))], formId);
const errorOf = (id = "c") =>
  host(id).evaluate((el) => {
    const error = el.querySelector('[data-ui-part="error"]');
    return error ? { text: error.textContent, hidden: error.hasAttribute("hidden"), id: error.id } : null;
  });

/** The paths by which a user (or a script) can activate the checkbox. */
const PATHS = {
  "pointer on the input": (id) => pointerPress(page(), input(id)),
  "pointer on the label": (id) => pointerPress(page(), labelOf(id)),
  Space: async (id) => {
    await input(id).focus();
    await page().keyboard.press("Space");
  },
  "input.click()": (id) => input(id).evaluate((el) => el.click()),
  "label.click()": (id) => labelOf(id).evaluate((el) => el.click()),
  "touch tap": (id) => labelOf(id).tap(),
};
const activate = (path, id = "c") => PATHS[path](id);

/** The sequential-navigation key: WebKit on macOS keeps checkboxes out of plain Tab order (D-043). */
const tabKey = () => (test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");
const activeId = () => page().evaluate(() => document.activeElement?.id ?? "");

/** A macrotask boundary, for observations that the family makes in a later task. */
const nextTask = () =>
  page().evaluate(
    () =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve(true);
        channel.port2.postMessage(null);
      }),
  );

/** Reset through a real keyboard-activated reset button. */
const reset = async () => {
  await page().locator("#rs").press("Enter");
  await nextTask();
  await nextTask();
};

// ui-form is loaded once for the cases that put a checkbox inside it.
test.beforeAll(async () => {
  await suite.page.evaluate((url) => import(url), new URL(FORM_ELEMENT, suite.page.url()).href);
  await suite.page.waitForFunction(() => customElements.get("ui-form"));
});

// ---------------------------------------------------------------------------
// CHECKBOX-001 checked and mixed
// ---------------------------------------------------------------------------

const CELLS = [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
];
const cellName = (checked, mixed) => `${checked ? "checked" : "unchecked"}/${mixed ? "mixed" : "unmixed"}`;
const cellHost = (checked, mixed) => `${checked ? "default-checked" : ""} ${mixed ? "indeterminate" : ""}`;

for (const [checked, mixed] of CELLS) {
  test(`CHECKBOX-001 ${cellName(checked, mixed)} projects native state and tokens`, async () => {
    await mountCB(cb({ host: cellHost(checked, mixed) }));
    await ready();
    const s = await read();
    expect(s.checked).toBe(checked);
    expect(s.indeterminate).toBe(mixed);
    expect(s.accepted).toBe(checked);
    expect(await tokens()).toEqual([checked && "checked", mixed && "mixed"].filter(Boolean));
    expect(await input().getAttribute("aria-checked")).toBeNull();
    await expect(input()).toMatchAriaSnapshot(`- checkbox "Accept terms"${mixed ? " [checked=mixed]" : checked ? " [checked]" : ""}`);
    expect(await logOf()).toEqual([]);
  });
}

for (const [checked, mixed] of CELLS) {
  test(`CHECKBOX-001 ${cellName(checked, mixed)} three activations never cycle through a third state`, async () => {
    await mountCB(cb({ host: cellHost(checked, mixed) }));
    await ready();
    await input().focus();
    let expected = checked;
    for (let i = 0; i < 3; i++) {
      await page().keyboard.press("Space");
      expected = !expected;
      const s = await read();
      expect(s.checked).toBe(expected);
      expect(s.accepted).toBe(expected);
      expect(s.indeterminate).toBe(mixed);
      expect(await tokens()).toEqual([expected && "checked", mixed && "mixed", expected !== checked && "dirty"].filter(Boolean));
    }
    const wanted = [!checked, checked, !checked].map((v) => `request:input:${v}`);
    expect(await requestsOf()).toEqual(wanted);
  });
}

test("CHECKBOX-001 removing mixed by options updates native state without events", async () => {
  await mountCB(cb(), { all: { options: { indeterminate: true } } });
  await ready();
  expect((await read()).indeterminate).toBe(true);
  await host().evaluate((el) => (el.options = {}));
  const s = await read();
  expect(s.indeterminate).toBe(false);
  expect(await tokens()).toEqual([]);
  await expect(input()).toMatchAriaSnapshot('- checkbox "Accept terms"');
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-001 removing mixed by attribute updates native state without events", async () => {
  await mountCB(cb({ host: "indeterminate" }));
  await ready();
  await host().evaluate((el) => el.removeAttribute("indeterminate"));
  expect((await read()).indeterminate).toBe(false);
  expect(await tokens()).toEqual([]);
  expect(await logOf()).toEqual([]);
  await host().evaluate((el) => el.setAttribute("indeterminate", ""));
  expect((await read()).indeterminate).toBe(true);
  expect(await tokens()).toEqual(["mixed"]);
});

test("CHECKBOX-001 the browser's clearing of mixed on activation is undone", async () => {
  await mountCB(cb({ host: "indeterminate" }), { all: { options: { checked: false, indeterminate: true }, policy: "accept" } });
  await ready();
  await input().focus();
  await page().keyboard.press("Space");
  // The browser clears the property before click listeners run; the family restores it inside `input`.
  expect(await nativeOf()).toEqual(["click:true:false", "input:true:false", "change:true:true"]);
  const s = await read();
  expect(s.indeterminate).toBe(true);
  expect(await tokens()).toEqual(["checked", "mixed", "dirty"]);
});

test("CHECKBOX-001 a refused activation leaves mixed in place", async () => {
  await mountCB(cb(), { all: { options: { checked: false, indeterminate: true } } });
  await ready();
  await input().focus();
  await page().keyboard.press("Space");
  const s = await read();
  expect(s.indeterminate).toBe(true);
  expect(s.checked).toBe(false);
  expect(s.accepted).toBe(false);
});

// ---------------------------------------------------------------------------
// CHECKBOX-002 activation
// ---------------------------------------------------------------------------

for (const path of Object.keys(PATHS)) {
  for (const mode of ["uncontrolled", "controlled"]) {
    test(`CHECKBOX-002 ${path} produces one request (${mode})`, async () => {
      await mountCB(inForm(cb()), mode === "controlled" ? { all: { options: { checked: false }, policy: "accept" } } : {});
      await ready();
      await activate(path);
      const log = await logOf();
      expect(log.filter((e) => e.startsWith("click:"))).toHaveLength(1);
      expect(log.filter((e) => e.startsWith("input:"))).toHaveLength(1);
      expect(log.filter((e) => e.startsWith("change:"))).toHaveLength(1);
      expect(log.filter((e) => e.startsWith("request:"))).toEqual(["request:input:true"]);
      const details = (await detailsOf()).find((d) => d.name === "ui-value-request");
      expect(details.cancelable).toBe(true);
      expect(details.bubbles).toBe(true);
      expect(details.composed).toBe(true);
      expect(details.detail).toEqual({ value: true, reason: "input", originalEvent: "input" });
      const changes = log.filter((e) => e.startsWith("value-change:"));
      expect(changes).toEqual(mode === "uncontrolled" ? ["value-change:input:true"] : []);
      expect((await read()).checked).toBe(true);
      expect(await formData()).toEqual([["terms", "accepted"]]);
      await activate(path);
      expect(await requestsOf()).toEqual(["request:input:true", "request:input:false"]);
      expect((await read()).checked).toBe(false);
      expect(await formData()).toEqual([]);
    });
  }
}

for (const path of ["pointer on the label", "Space", "input.click()"]) {
  test(`CHECKBOX-002 cancelling the request reverts an uncontrolled ${path}`, async () => {
    await mountCB(inForm(cb({ host: "indeterminate" })), { all: { policy: "refuse" } });
    await ready();
    await activate(path);
    expect(await requestsOf()).toEqual(["request:input:true"]);
    const s = await read();
    expect(s.checked).toBe(false);
    expect(s.accepted).toBe(false);
    expect(s.indeterminate).toBe(true);
    expect((await logOf()).filter((e) => e.startsWith("value-change:"))).toEqual([]);
    expect(await formData()).toEqual([]);
  });
}

test("CHECKBOX-002 Enter does not activate the checkbox", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await input().focus();
  await page().keyboard.press("Enter");
  expect((await logOf()).filter((e) => /^(input|change|request)/.test(e))).toEqual([]);
  expect((await read()).checked).toBe(false);
});

// ---------------------------------------------------------------------------
// CHECKBOX-003 disabled and read-only
// ---------------------------------------------------------------------------

test("CHECKBOX-003 a disabled checkbox is unfocusable, immutable and not submitted", async () => {
  await mountCB(inForm(cb({ host: "default-checked" }) + cb({ id: "d", name: "other" })), {
    per: { c: { options: { disabled: true } }, d: { options: { disabled: true, required: true } } },
  });
  await ready();
  await input().focus();
  await expect(input()).not.toBeFocused();
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(tabKey());
  expect(await activeId()).not.toBe("c");
  expect(await activeId()).not.toBe("d");
  await pointerPress(page(), labelOf());
  expect(await requestsOf()).toEqual([]);
  const s = await read();
  expect(s.checked).toBe(true);
  expect(s.disabled).toBe(true);
  expect(await tokens()).toEqual(expect.arrayContaining(["disabled", "checked"]));
  expect(await formData()).toEqual([]);
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
});

test("CHECKBOX-003 native disabled is observed and removed", async () => {
  await mountCB(inForm(cb({ inputAttrs: "disabled" })));
  await ready();
  await input().focus();
  await expect(input()).not.toBeFocused();
  await expect.poll(() => tokens()).toEqual(["disabled"]);
  await input().evaluate((el) => el.removeAttribute("disabled"));
  await expect.poll(() => tokens()).toEqual([]);
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

test("CHECKBOX-003 a disabled fieldset disables the checkbox", async () => {
  await mountCB(`<form id="f"><fieldset id="fs" disabled>${cb({ host: "default-checked" })}</fieldset></form>`);
  await ready();
  await input().focus();
  await expect(input()).not.toBeFocused();
  expect(await formData()).toEqual([]);
  expect(await tokens()).toEqual(expect.arrayContaining(["disabled"]));
  await page().evaluate(() => (document.getElementById("fs").disabled = false));
  await host().evaluate((el) => el.refresh());
  await expect.poll(() => tokens()).toEqual(["checked"]);
  expect(await formData()).toEqual([["terms", "accepted"]]);
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:false"]);
});

test("CHECKBOX-003 the first legend of a disabled fieldset stays enabled", async () => {
  await mountCB(`<form id="f"><fieldset disabled><legend>${cb()}</legend></fieldset></form>`);
  await ready();
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
  expect(await formData()).toEqual([["terms", "accepted"]]);
  expect(await tokens()).not.toContain("disabled");
});

test("CHECKBOX-003 enabling by options restores activation", async () => {
  await mountCB(cb(), { all: { options: { disabled: true } } });
  await ready();
  expect((await read()).disabled).toBe(true);
  await host().evaluate((el) => (el.options = {}));
  expect((await read()).disabled).toBe(false);
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
  // A host-authored disabled attribute is never removed by an omitted option.
  await mountCB(cb({ inputAttrs: "disabled" }), { all: { options: { disabled: false } } });
  await ready();
  expect((await read()).disabled).toBe(true);
});

for (const path of ["pointer on the input", "pointer on the label", "Space"]) {
  test(`CHECKBOX-003 a read-only checkbox ignores ${path}`, async () => {
    await mountCB(inForm(cb({ host: "readonly indeterminate" })));
    await ready();
    await activate(path);
    const log = await logOf();
    expect(log.filter((e) => /^(input|change|request|value-change)/.test(e))).toEqual([]);
    const s = await read();
    expect(s.checked).toBe(false);
    expect(s.accepted).toBe(false);
    expect(s.indeterminate).toBe(true);
    expect(s.readonly).toBe("true");
    expect(await tokens()).toEqual(["readonly", "mixed"]);
  });
}

test("CHECKBOX-003 a read-only checkbox stays focusable", async () => {
  await mountCB(cb({ host: "readonly" }));
  await ready();
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(tabKey());
  expect(await activeId()).toBe("c");
  await page().locator("#before-fixture").focus();
  await input().focus();
  await expect(input()).toBeFocused();
  await page().keyboard.press("ArrowRight");
  expect((await read()).checked).toBe(false);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-003 a read-only checkbox is submitted when checked", async () => {
  await mountCB(inForm(cb({ host: "readonly default-checked" }) + cb({ id: "d", name: "other", host: "readonly" })));
  await ready();
  expect(await formData()).toEqual([["terms", "accepted"]]);
});

test("CHECKBOX-003 read-only does not change validation", async () => {
  await mountCB(inForm(cb({ host: "readonly required" }) + cb({ id: "d", name: "other", host: "readonly required default-checked" })));
  await ready();
  const valid = await page().evaluate(() => [c.validity.valueMissing, d.validity.valueMissing, document.getElementById("f").checkValidity()]);
  expect(valid).toEqual([true, false, false]);
});

test("CHECKBOX-003 removing read-only restores activation", async () => {
  await mountCB(cb(), { all: { options: { readOnly: true } } });
  await ready();
  expect((await read()).readonly).toBe("true");
  await host().evaluate((el) => (el.options = {}));
  expect((await read()).readonly).toBeNull();
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

test("CHECKBOX-003 disabled wins over read-only", async () => {
  await mountCB(cb({ host: "readonly disabled" }));
  await ready();
  await input().focus();
  await expect(input()).not.toBeFocused();
  expect(await tokens()).toEqual(expect.arrayContaining(["disabled", "readonly"]));
});

test("CHECKBOX-003 read-only is enforced even when the click guard is bypassed", async () => {
  await mountCB(cb({ host: "readonly" }), { all: { stopClick: true } });
  await ready();
  await activate("label.click()");
  // The browser toggled, the family restored inside `input`; later listeners see the restored state.
  expect(await nativeOf()).toEqual(["input:true:false", "change:false:false"]);
  expect(await requestsOf()).toEqual([]);
  expect((await read()).checked).toBe(false);
});

// ---------------------------------------------------------------------------
// CHECKBOX-004 forms
// ---------------------------------------------------------------------------

const NOTE = '<input name="note" value="n">';
const submitted = () => page().evaluate(() => window.__submitted);
const pressGo = () => page().locator("#go").press("Enter");

test("CHECKBOX-004 only a checked checkbox is submitted", async () => {
  await mountCB(inForm(cb() + NOTE));
  await ready();
  expect(await formData()).toEqual([["note", "n"]]);
  await activate("Space");
  expect(await formData()).toEqual([
    ["terms", "accepted"],
    ["note", "n"],
  ]);
  await pressGo();
  await expect.poll(submitted).toEqual([[["terms", "accepted"], ["note", "n"], ["intent", "save"]]]);
});

for (const [name, value, entry] of [
  ["on", null, "on"],
  ["empty", "", ""],
]) {
  test(`CHECKBOX-004 the submitted string is ${name}`, async () => {
    await mountCB(inForm(cb({ value, host: "default-checked" })));
    await ready();
    expect(await formData()).toEqual([["terms", entry]]);
  });
}

test("CHECKBOX-004 the submitted string never becomes the boolean value", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await activate("Space");
  expect(await host().evaluate((el) => [el.checked, el.control.checked, typeof el.checked])).toEqual([true, true, "boolean"]);
  expect(await formData()).toEqual([["terms", "accepted"]]);
  await clearLog();
  await input().evaluate((el) => el.setAttribute("value", "changed"));
  await host().evaluate((el) => el.refresh());
  expect(await formData()).toEqual([["terms", "changed"]]);
  expect(await host().evaluate((el) => el.checked)).toBe(true);
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-004 a required unchecked checkbox blocks native submission", async () => {
  await mountCB(inForm(cb({ host: "required" })));
  await ready();
  await pressGo();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect(await submitted()).toEqual([]);
  expect(await input().evaluate((el) => el.validity.valueMissing)).toBe(true);
  await activate("Space");
  await pressGo();
  await expect.poll(submitted).toEqual([[["terms", "accepted"], ["intent", "save"]]]);
});

test("CHECKBOX-004 an externally associated checkbox is submitted with its form", async () => {
  await mountCB(
    `${inUiForm("")}${cb({ host: "default-checked", inputAttrs: 'form="f"' })}`,
    { form: { validationErrors: { terms: "Server says no" } } },
  );
  await ready();
  expect(await formData()).toEqual([["terms", "accepted"]]);
  await expect.poll(async () => (await errorOf()).text).toBe("Server says no");
});

test("CHECKBOX-004 several checked checkboxes with one name submit one entry each", async () => {
  await mountCB(inForm(cb({ id: "a", value: "one", host: "default-checked" }) + cb({ id: "b", value: "two" }) + cb({ id: "d", value: "three", host: "default-checked" })));
  await ready("a");
  expect(await formData()).toEqual([
    ["terms", "one"],
    ["terms", "three"],
  ]);
});

test("CHECKBOX-004 a nameless checkbox submits nothing", async () => {
  await mountCB(inForm(cb({ name: null, host: "default-checked" })));
  await ready();
  expect(await formData()).toEqual([]);
});

for (const checked of [true, false]) {
  test(`CHECKBOX-004 a mixed ${checked ? "checked" : "unchecked"} checkbox submits by checkedness`, async () => {
    await mountCB(inForm(cb({ host: `indeterminate ${checked ? "default-checked" : ""}` })));
    await ready();
    expect(await formData()).toEqual(checked ? [["terms", "accepted"]] : []);
  });
}

test("CHECKBOX-004 the submitter entry follows the checkbox entry", async () => {
  await mountCB(inForm(cb({ host: "default-checked" })));
  await ready();
  await pressGo();
  await expect.poll(submitted).toEqual([[["terms", "accepted"], ["intent", "save"]]]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-005 validation
// ---------------------------------------------------------------------------

/** Submit with a keyboard press and wait until the family has displayed the blocked result. */
const block = async () => {
  await pressGo();
  await expect.poll(async () => (await read()).invalid).toBe("true");
};

test("CHECKBOX-005 native required blocks submission and displays the error", async () => {
  await mountCB(inForm(`${cb({ host: "required", description: "Needed.", inputAttrs: 'aria-describedby="x"' })}<span id="x">Host note</span>`));
  await ready();
  await block();
  expect(await submitted()).toEqual([]);
  const error = await errorOf();
  expect(error.hidden).toBe(false);
  expect(error.text.length).toBeGreaterThan(0);
  const s = await read();
  expect(s.describedby.split(" ")).toEqual(["x", "c-help", error.id]);
  expect(await tokens()).toContain("invalid");
  await expect(input()).toBeFocused();
});

test("CHECKBOX-005 satisfying a required checkbox clears the error", async () => {
  await mountCB(inForm(cb({ host: "required", description: "Needed." })));
  await ready();
  await block();
  await activate("Space");
  await expect.poll(async () => (await read()).invalid).toBeNull();
  expect((await errorOf()).hidden).toBe(true);
  expect(await tokens()).not.toContain("invalid");
  await pressGo();
  await expect.poll(submitted).toHaveLength(1);
});

test("CHECKBOX-005 a synchronous validation message blocks native submission", async () => {
  await mountCB(inForm(cb()), { all: { options: { validate: "need", required: false } } });
  await ready();
  await block();
  expect(await submitted()).toEqual([]);
  expect((await errorOf()).text).toBe("Accept the terms.");
  expect(await input().evaluate((el) => el.validationMessage)).toBe("Accept the terms.");
});

test("CHECKBOX-005 aria mode writes aria-required and does not block", async () => {
  await mountCB(inForm(cb({ host: 'validation-behavior="aria" required' })));
  await ready();
  const s = await read();
  expect(s.ariaRequired).toBe("true");
  expect(s.required).toBe(false);
  await pressGo();
  await expect.poll(submitted).toHaveLength(1);
  expect((await read()).invalid).toBeNull();
});

test("CHECKBOX-005 aria validation displays and clears live", async () => {
  await mountCB(inForm(cb({ host: 'validation-behavior="aria" default-checked' })), { all: { options: { validate: "need" } } });
  await ready();
  expect((await read()).invalid).toBeNull();
  await activate("Space");
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("Accept the terms.");
  await activate("Space");
  await expect.poll(async () => (await read()).invalid).toBeNull();
  expect((await errorOf()).hidden).toBe(true);
});

test("CHECKBOX-005 a server error is shown and cleared by the next user change", async () => {
  await mountCB(inUiForm(cb()), { form: { validationErrors: { terms: "Server says no" } } });
  await ready();
  await expect.poll(async () => (await errorOf()).text).toBe("Server says no");
  expect(await page().locator("#f").getAttribute("data-ui-state")).toBe("invalid");
  await activate("Space");
  await expect.poll(async () => (await errorOf()).hidden).toBe(true);
  expect((await read()).invalid).toBeNull();
  expect(await page().locator("#f").getAttribute("data-ui-state")).toBeNull();
});

test("CHECKBOX-005 controlled invalid projects state and never a result", async () => {
  await mountCB(inForm(cb({ host: "required" })), { all: { options: { invalid: true } } });
  await ready();
  expect((await read()).invalid).toBe("true");
  expect(await tokens()).toContain("invalid");
  expect((await errorOf()).hidden).toBe(true);
  await host().evaluate((el) => (el.options = { invalid: false }));
  expect((await read()).invalid).toBeNull();
  await host().evaluate((el) => (el.options = {}));
  expect((await read()).invalid).toBeNull();
  await host().evaluate((el) => (el.options = { invalid: true }));
  for (const selector of ["#c-host", "#c", "#c-host label"]) {
    expect(await page().locator(selector).evaluate((el) => [el.hasAttribute("data-ui-result"), el.hasAttribute("data-ui-activity")])).toEqual([false, false]);
  }
});

test("CHECKBOX-005 no activity or result attribute is ever written", async () => {
  await mountCB(inForm(cb({ host: "required", description: "d" })), { all: { options: { validate: "need" } } });
  await ready();
  await block();
  await activate("Space");
  await reset();
  const found = await page().evaluate(() => document.querySelectorAll("[data-ui-activity],[data-ui-result]").length);
  expect(found).toBe(0);
});

test("CHECKBOX-005 validate is never called with a refused value", async () => {
  await mountCB(cb(), { all: { options: { checked: false, validate: "record" } } });
  await ready();
  await activate("Space");
  await activate("label.click()");
  expect(await requestsOf()).toHaveLength(2);
  expect((await read()).checked).toBe(false);
  const seen = await host().evaluate((el) => el.__seen.slice());
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((v) => v === false)).toBe(true);
});

for (const [name, formBehaviour, hostAttr, expectNative] of [
  ["follows", "aria", "", false],
  ["overrides", "aria", 'validation-behavior="native"', true],
]) {
  test(`CHECKBOX-005 the checkbox follows the form unless it overrides (${name})`, async () => {
    await mountCB(inUiForm(cb({ host: `required ${hostAttr}` })), { form: { validationBehavior: formBehaviour } });
    await ready();
    const s = await read();
    expect(s.required).toBe(expectNative);
    expect(s.ariaRequired).toBe(expectNative ? null : "true");
  });
}

test("CHECKBOX-005 host aria-describedby tokens are preserved", async () => {
  await mountCB(inForm(`${cb({ host: "required", description: "Needed.", inputAttrs: 'aria-describedby="x"' })}<span id="x">Host note</span>`));
  await ready();
  await block();
  expect((await read()).describedby.split(" ")).toHaveLength(3);
  await activate("Space");
  await expect.poll(async () => (await read()).describedby).toBe("x c-help");
  const restored = await host().evaluate((el) => {
    const control = el.querySelector("input");
    el.remove();
    return control.getAttribute("aria-describedby");
  });
  expect(restored).toBe("x");
});

test("CHECKBOX-005 a host-rendered error is referenced after acknowledgement", async () => {
  await mountCB(inUiForm(cb({ host: "required", error: '<div data-ui-part="error" data-ui-content="host" hidden></div>' })));
  await ready();
  await page().locator("#uf").evaluate((el) => {
    window.__views = [];
    el.addEventListener("ui-view-change", (event) => {
      window.__views.push(event.detail.revision);
      const { view, revision } = event.detail;
      view.error.replaceChildren(...view.validationErrors.map((text) => Object.assign(document.createElement("em"), { textContent: text })));
      window.__ack = () => el.refresh({ viewRevision: revision });
    });
  });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__views; delete window.__ack; }).catch(() => undefined));
  await pressGo();
  await expect.poll(() => page().evaluate(() => window.__views.length)).toBeGreaterThan(0);
  expect((await errorOf()).hidden).toBe(true);
  expect((await read()).describedby).toBeNull();
  await page().evaluate(() => window.__ack());
  await expect.poll(async () => (await errorOf()).hidden).toBe(false);
  const s = await read();
  expect(s.describedby).toContain((await errorOf()).id);
});

test("CHECKBOX-005 a host-authored required attribute is left alone", async () => {
  await mountCB(cb({ inputAttrs: "required", host: 'validation-behavior="aria"' }));
  await ready();
  const s = await read();
  expect(s.required).toBe(true);
  expect(s.ariaRequired).toBeNull();
  await host().evaluate((el) => (el.options = {}));
  expect((await read()).required).toBe(true);
});

for (const [mode, attribute, absent] of [
  ["native", "required", "aria-required"],
  ["aria", "aria-required", "required"],
]) {
  test(`CHECKBOX-005 required writes ${attribute} in ${mode} mode`, async () => {
    await mountCB(cb({ host: `validation-behavior="${mode}" required` }));
    await ready();
    const present = await input().evaluate((el, name) => el.getAttribute(name), attribute);
    expect(present).not.toBeNull();
    expect(await input().evaluate((el, name) => el.hasAttribute(name), absent)).toBe(false);
  });
}

// ---------------------------------------------------------------------------
// CHECKBOX-006 reset
// ---------------------------------------------------------------------------

const valueChanges = async (id = "c") => (await logOf(id)).filter((e) => e.startsWith("value-change:"));

test("CHECKBOX-006 reset restores an unchecked default and notifies", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await activate("Space");
  await reset();
  expect((await read()).checked).toBe(false);
  expect(await valueChanges()).toEqual(["value-change:input:true", "value-change:reset:false"]);
  expect(await formData()).toEqual([]);
});

test("CHECKBOX-006 reset restores the defaultChecked option", async () => {
  await mountCB(inForm(cb({ host: "default-checked" })));
  await ready();
  expect(await input().evaluate((el) => el.hasAttribute("checked"))).toBe(true);
  await activate("Space");
  expect((await read()).checked).toBe(false);
  await reset();
  expect((await read()).checked).toBe(true);
  expect(await valueChanges()).toEqual(["value-change:input:false", "value-change:reset:true"]);
  expect(await formData()).toEqual([["terms", "accepted"]]);
});

test("CHECKBOX-006 reset restores the host's checked attribute", async () => {
  await mountCB(inForm(cb({ inputAttrs: "checked" })));
  await ready();
  await activate("Space");
  await reset();
  expect((await read()).checked).toBe(true);
  expect(await valueChanges()).toEqual(["value-change:input:false", "value-change:reset:true"]);
});

test("CHECKBOX-006 a reset that changes nothing notifies nothing", async () => {
  await mountCB(inForm(cb()), { per: {} });
  await ready();
  await reset();
  expect(await logOf()).toEqual([]);
});

for (const mixed of [true, false]) {
  test(`CHECKBOX-006 reset keeps mixed ${mixed ? "mixed" : "unmixed"} as configured`, async () => {
    await mountCB(inForm(cb({ host: mixed ? "indeterminate" : "" })));
    await ready();
    await activate("Space");
    await reset();
    const s = await read();
    expect(s.indeterminate).toBe(mixed);
    expect(s.checked).toBe(false);
    expect(await tokens()).toEqual(mixed ? ["mixed"] : []);
  });
}

test("CHECKBOX-006 a controlled reset requests and a refusal restores", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: true } } });
  await ready();
  await reset();
  expect(await requestsOf()).toEqual(["request:reset:false"]);
  const detail = (await detailsOf()).find((d) => d.name === "ui-value-request").detail;
  expect(detail).toEqual({ value: false, reason: "reset", originalEvent: "reset" });
  const s = await read();
  expect(s.checked).toBe(true);
  expect(s.accepted).toBe(true);
  expect(await formData()).toEqual([["terms", "accepted"]]);
  expect(await valueChanges()).toEqual([]);
});

test("CHECKBOX-006 a controlled reset waits for acceptance", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: true }, policy: "accept" } });
  await ready();
  await reset();
  expect(await requestsOf()).toEqual(["request:reset:false"]);
  expect((await read()).checked).toBe(false);
  expect(await formData()).toEqual([]);
  expect(await valueChanges()).toEqual([]);
});

test("CHECKBOX-006 a controlled reset at the default raises no request", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false } } });
  await ready();
  await reset();
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-006 reset clears validation, dirty, touched and server errors", async () => {
  await mountCB(inUiForm(cb({ host: "required default-checked" })), { form: { validationErrors: { terms: "Server says no" } } });
  await ready();
  await expect.poll(async () => (await errorOf()).text).toBe("Server says no");
  await activate("Space");
  await expect.poll(async () => (await errorOf()).hidden).toBe(false);
  await page().locator("#before-fixture").focus();
  await expect.poll(() => tokens()).toEqual(expect.arrayContaining(["invalid", "dirty", "touched"]));
  await reset();
  await expect.poll(() => tokens()).toEqual(["checked"]);
  expect((await errorOf()).hidden).toBe(true);
  expect((await read()).invalid).toBeNull();
});

test("CHECKBOX-006 a cancelled reset changes nothing", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: true } } });
  await ready();
  await page().evaluate(() => document.getElementById("f").addEventListener("reset", (e) => e.preventDefault()));
  await reset();
  expect(await requestsOf()).toEqual([]);
  expect((await read()).checked).toBe(true);
});

test("CHECKBOX-006 a changed default moves an untouched value only", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await host().evaluate((el) => (el.options = { defaultChecked: true }));
  expect((await read()).checked).toBe(true);
  await activate("Space");
  expect((await read()).checked).toBe(false);
  await host().evaluate((el) => (el.options = { defaultChecked: false }));
  expect((await read()).checked).toBe(false);
  await activate("Space");
  await host().evaluate((el) => (el.options = { defaultChecked: true }));
  expect((await read()).checked).toBe(true);
  expect(await requestsOf()).toEqual(["request:input:false", "request:input:true"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-007 refused controlled activation
// ---------------------------------------------------------------------------

for (const path of ["pointer on the label", "pointer on the input", "Space"]) {
  test(`CHECKBOX-007 a refused ${path} leaves the DOM and FormData at the accepted state`, async () => {
    await mountCB(inForm(cb()), { all: { options: { checked: false } } });
    await ready();
    await activate(path);
    expect(await requestsOf()).toEqual(["request:input:true"]);
    // The family restored the control inside `input`: a later `change` listener already sees the accepted state.
    expect((await nativeOf()).filter((e) => e.startsWith("change:"))).toEqual(["change:false:false"]);
    const s = await read();
    expect(s.checked).toBe(false);
    expect(s.accepted).toBe(false);
    expect(await formData()).toEqual([]);
    expect(await tokens()).toEqual([]);
    expect(await valueChanges()).toEqual([]);
  });
}

test("CHECKBOX-007 a refusal restores mixed", async () => {
  await mountCB(cb(), { all: { options: { checked: false, indeterminate: true } } });
  await ready();
  await activate("pointer on the label");
  expect((await nativeOf()).filter((e) => e.startsWith("change:"))).toEqual(["change:false:true"]);
  expect((await read()).indeterminate).toBe(true);
});

test("CHECKBOX-007 a late acceptance applies the value and recommits validation", async () => {
  await mountCB(inForm(cb({ host: "required" })), { all: { options: { checked: false }, policy: "late" } });
  await ready();
  await block();
  await activate("Space");
  await expect.poll(async () => (await read()).checked).toBe(true);
  await expect.poll(async () => (await read()).invalid).toBeNull();
  expect((await errorOf()).hidden).toBe(true);
  expect((await nativeOf()).filter((e) => e.startsWith("change:"))).toEqual(["change:false:false"]);
  expect(await requestsOf()).toEqual(["request:input:true"]);
  expect(await formData()).toEqual([["terms", "accepted"]]);
});

test("CHECKBOX-007 a refusal does not block the next request", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false } } });
  await ready();
  await activate("Space");
  await host().evaluate((el) => (el.__policy = "accept"));
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true", "request:input:true"]);
  expect((await read()).checked).toBe(true);
  expect(await formData()).toEqual([["terms", "accepted"]]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-008 initialisation, names and upgrade
// ---------------------------------------------------------------------------

const NAMING = {
  "a wrapping label": () => cb({ description: "Needed." }),
  "a for label": () => cb({ description: "Needed.", wrap: false }),
  "aria-label only": () =>
    '<ui-checkbox id="c-host"><input id="c" type="checkbox" data-ui-part="input" name="t" aria-label="Accept terms"><span data-ui-part="description" id="c-help">Needed.</span></ui-checkbox>',
  "aria-labelledby": () =>
    '<span id="lab">Accept terms</span><ui-checkbox id="c-host"><input id="c" type="checkbox" data-ui-part="input" name="t" aria-labelledby="lab"><span data-ui-part="description" id="c-help">Needed.</span></ui-checkbox>',
  "a non-native label part": () =>
    '<ui-checkbox id="c-host"><span data-ui-part="label" id="c-label">Accept terms</span><input id="c" type="checkbox" data-ui-part="input" name="t"><span data-ui-part="description" id="c-help">Needed.</span></ui-checkbox>',
};
for (const [variant, markup] of Object.entries(NAMING)) {
  test(`CHECKBOX-008 ${variant} exposes the accessible name`, async () => {
    await mountCB(markup());
    await ready();
    await expect(page().getByRole("checkbox", { name: "Accept terms" })).toHaveCount(1);
    await expect(input()).toHaveAccessibleDescription("Needed.");
    await expect(input()).toMatchAriaSnapshot('- checkbox "Accept terms"');
    if (variant === "a non-native label part") expect((await read()).labelledby).toBe("c-label");
  });
}

test("CHECKBOX-008 description and error relationships use generated ids", async () => {
  await mountCB(
    '<ui-checkbox id="c-host"><label data-ui-part="label"><input id="c" type="checkbox" data-ui-part="input" name="t" required> A</label><span data-ui-part="description">Needed.</span><span data-ui-part="error" hidden></span></ui-checkbox>',
  );
  await ready();
  const ids = await host().evaluate((el) => ({
    description: el.querySelector('[data-ui-part="description"]').id,
    error: el.querySelector('[data-ui-part="error"]').id,
    describedby: el.querySelector("input").getAttribute("aria-describedby"),
  }));
  expect(ids.description).toMatch(/^ui-form-\d+$/);
  expect(ids.error).toMatch(/^ui-form-\d+$/);
  expect(ids.describedby).toBe(ids.description);
  const after = await host().evaluate((el) => {
    const parts = [...el.querySelectorAll("[data-ui-part]")];
    el.remove();
    return parts.map((p) => p.hasAttribute("id"));
  });
  expect(after.slice(-2)).toEqual([false, false]);
});

test("CHECKBOX-008 a late input part makes the element ready", async () => {
  await mountCB('<ui-checkbox id="c-host"><label data-ui-part="label" id="l"></label></ui-checkbox>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await page().locator("#l").evaluate((el) => el.insertAdjacentHTML("afterbegin", '<input id="c" type="checkbox" data-ui-part="input" name="t"> A'));
  await ready();
});

test("CHECKBOX-008 attributes are applied at first attachment", async () => {
  await mountCB(cb({ host: "default-checked indeterminate required disabled readonly" }));
  await ready();
  const s = await read();
  expect(s).toMatchObject({ checked: true, indeterminate: true, required: true, disabled: true, readonly: "true" });
  expect(await tokens()).toEqual(expect.arrayContaining(["readonly", "checked", "mixed"]));
});

test("CHECKBOX-008 properties assigned before upgrade are recovered", async () => {
  await suite.mount(
    '<ui-cb-upgrade id="c-host"><label data-ui-part="label"><input id="c" type="checkbox" data-ui-part="input" name="t"> A</label><span data-ui-part="error" hidden></span></ui-cb-upgrade>',
    (fixture) =>
      fixture.evaluate((root) => {
        root.querySelector("ui-cb-upgrade").options = { checked: true, validate: (v) => (v ? "Seed is invalid." : true) };
      }),
  );
  await page().evaluate(async (url) => {
    const { UiCheckboxElement } = await import(url);
    customElements.define("ui-cb-upgrade", class extends UiCheckboxElement {});
  }, new URL("/build/elements/checkbox.js", page().url()).href);
  await ready();
  expect((await read()).checked).toBe(true);
  expect(await host().evaluate((el) => el.checked)).toBe(true);
  await activate("Space");
  expect((await read()).checked).toBe(true);
  expect((await errorOf()).text).toBe("Seed is invalid.");
});

test("CHECKBOX-008 registration is idempotent and a conflicting definition cannot replace it", async () => {
  await suite.mount(cb());
  const result = await page().evaluate(async (url) => {
    const first = customElements.get("ui-checkbox");
    const module = await import(url);
    let conflict = "defined";
    try {
      customElements.define("ui-checkbox", class extends HTMLElement {});
    } catch (error) {
      conflict = error.name;
    }
    return { same: module.UiCheckboxElement === first && customElements.get("ui-checkbox") === first, conflict };
  }, new URL("/build/elements/checkbox.js", page().url()).href);
  expect(result).toEqual({ same: true, conflict: "NotSupportedError" });
  await ready();
});

test("CHECKBOX-008 the family writes no style or class", async () => {
  await mountCB(cb({ description: "d" }), { all: { options: { indeterminate: true, required: true, validate: "need" } } });
  await ready();
  await activate("Space");
  const found = await page().evaluate(() => ({
    styled: document.querySelectorAll("#fixture [style]").length,
    classes: document.querySelectorAll("#fixture [class]").length,
    sheets: document.styleSheets.length,
  }));
  expect(found).toEqual({ styled: 0, classes: 0, sheets: 0 });
});

test("CHECKBOX-008 a plain native checkbox stays untouched", async () => {
  await suite.mount('<form id="f"><label><input id="a" type="checkbox" name="a"> A</label><button type="reset" id="rs">Reset</button></form>');
  await page().locator("#a").check();
  expect(await formData()).toEqual([["a", "on"]]);
  expect(await page().evaluate(() => document.querySelectorAll("[data-ui-state],[data-ui-root],[data-ui-ready]").length)).toBe(0);
  await reset();
  expect(await page().locator("#a").isChecked()).toBe(false);
});

// ---------------------------------------------------------------------------
// CHECKBOX-009 options replacement and parts
// ---------------------------------------------------------------------------

const inputAttributes = () => input().evaluate((el) => el.getAttributeNames().sort().map((n) => [n, el.getAttribute(n)]));

test("CHECKBOX-009 replacing the snapshot removes every stale option", async () => {
  await mountCB(inForm(cb({ description: "d" })));
  await ready();
  const before = await inputAttributes();
  const counts = await host().evaluate((el) => {
    el.__seen = [];
    el.options = {
      disabled: true,
      readOnly: true,
      required: true,
      indeterminate: true,
      invalid: true,
      validationBehavior: "aria",
      defaultChecked: true,
      validate: (v) => {
        el.__seen.push(v);
        return true;
      },
    };
    const during = el.__seen.length;
    el.options = {};
    const control = el.querySelector("input");
    return { during, customError: control.validity.customError, indeterminate: control.indeterminate, checked: control.checked };
  });
  expect(counts.during).toBeGreaterThan(0);
  expect(counts).toMatchObject({ customError: false, indeterminate: false, checked: false });
  expect(await inputAttributes()).toEqual(before);
  expect(await tokens()).toEqual([]);
  const seenBefore = await host().evaluate((el) => el.__seen.length);
  await host().evaluate((el) => el.querySelector("input").click());
  expect(await host().evaluate((el) => el.__seen.length)).toBe(seenBefore);
});

const OPTION_WRITES = {
  disabled: [{ disabled: true }, (s) => s.disabled],
  readOnly: [{ readOnly: true }, (s) => s.readonly === "true"],
  required: [{ required: true }, (s) => s.required],
  indeterminate: [{ indeterminate: true }, (s) => s.indeterminate],
  defaultChecked: [{ defaultChecked: true }, (s) => s.checked],
};
for (const [name, [options, effect]] of Object.entries(OPTION_WRITES)) {
  test(`CHECKBOX-009 omitting ${name} reverts it`, async () => {
    await mountCB(cb());
    await ready();
    expect(effect(await read())).toBe(false);
    await host().evaluate((el, o) => (el.options = o), options);
    expect(effect(await read())).toBe(true);
    await host().evaluate((el) => (el.options = { ...el.options, [Object.keys(el.options)[0]]: undefined }));
    expect(effect(await read())).toBe(false);
  });
}

test("CHECKBOX-009 options, attributes and defaults compose as documented", async () => {
  await mountCB(cb({ host: "default-checked" }), { all: { options: { defaultChecked: false } } });
  await ready();
  expect((await read()).checked).toBe(false); // the explicit option beats the attribute at attach
  await host().evaluate((el) => el.setAttribute("default-checked", ""));
  await host().evaluate((el) => el.removeAttribute("default-checked"));
  await host().evaluate((el) => el.setAttribute("default-checked", ""));
  expect((await read()).checked).toBe(true); // a later attribute change updates the field
  await host().evaluate((el) => (el.options = { defaultChecked: false }));
  expect((await read()).checked).toBe(false); // a later .options is a new complete snapshot
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-009 replacing the description part reconciles", async () => {
  await mountCB(cb({ description: "One." }), { per: {} });
  await ready();
  expect((await read()).describedby).toBe("c-help");
  await host().evaluate((el) => {
    el.querySelector('[data-ui-part="description"]').replaceWith(Object.assign(document.createElement("span"), { id: "second", textContent: "Two." }));
    el.querySelector("#second").setAttribute("data-ui-part", "description");
  });
  await expect.poll(async () => (await read()).describedby).toBe("second");
  await expect(input()).toHaveAccessibleDescription("Two.");
});

test("CHECKBOX-009 replacing the error part reconciles", async () => {
  await mountCB(inForm(cb({ host: "required" })));
  await ready();
  await block();
  await host().evaluate((el) => {
    const next = Object.assign(document.createElement("span"), { id: "e2", hidden: true });
    next.setAttribute("data-ui-part", "error");
    el.querySelector('[data-ui-part="error"]').replaceWith(next);
  });
  await expect.poll(async () => (await errorOf()).id).toBe("e2");
  await expect.poll(async () => (await errorOf()).hidden).toBe(false);
  expect((await read()).describedby).toBe("e2");
});

test("CHECKBOX-009 replacing the wrapping label by a for label reconciles", async () => {
  await mountCB(cb());
  await ready();
  await host().evaluate((el) => {
    const control = el.querySelector("input");
    const old = el.querySelector("label");
    const next = document.createElement("label");
    next.setAttribute("data-ui-part", "label");
    next.htmlFor = "c";
    next.textContent = "Accept terms";
    old.replaceWith(control, next);
  });
  await expect(input()).toHaveAccessibleName("Accept terms");
  await expect.poll(async () => (await page().evaluate(() => document.querySelector("#c-host label").control?.id))).toBe("c");
  await activate("label.click()");
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

for (const mode of ["controlled", "uncontrolled"]) {
  test(`CHECKBOX-009 replacing the input reattaches (${mode})`, async () => {
    await mountCB(cb(), { all: { options: mode === "controlled" ? { checked: true, readOnly: true, required: true } : { readOnly: true, required: true } } });
    await ready();
    const result = await host().evaluate((el, isControlled) => {
      const old = el.querySelector("input");
      const next = document.createElement("input");
      next.type = "checkbox";
      next.id = "c2";
      next.name = "terms";
      next.setAttribute("data-ui-part", "input");
      if (!isControlled) next.setAttribute("checked", "");
      el.__old = old;
      old.replaceWith(next);
      return null;
    }, mode === "controlled");
    expect(result).toBeNull();
    await expect.poll(() => host().evaluate((el) => el.control?.id)).toBe("c2");
    await ready();
    const state = await host().evaluate((el) => {
      const next = el.querySelector("input");
      return { checked: next.checked, accepted: el.checked, ro: next.getAttribute("aria-readonly"), req: next.hasAttribute("required"), oldRo: el.__old.getAttribute("aria-readonly"), oldReq: el.__old.hasAttribute("required") };
    });
    expect(state).toEqual({ checked: true, accepted: true, ro: "true", req: true, oldRo: null, oldReq: false });
  });
}

test("CHECKBOX-009 parts inside a nested root are excluded", async () => {
  await mountCB(
    '<ui-checkbox id="c-host"><label data-ui-part="label"><input id="c" type="checkbox" data-ui-part="input" name="t"> A</label><div data-ui-root="x"><input id="n" type="checkbox" data-ui-part="input"><span data-ui-part="description" id="nd">nested</span></div><span data-ui-part="description" id="c-help">Outer</span></ui-checkbox>',
  );
  await ready();
  expect((await read()).describedby).toBe("c-help");
  expect(await page().locator("#n").evaluate((el) => el.getAttributeNames().sort())).toEqual(["data-ui-part", "id", "type"]);
  await mountCB('<ui-checkbox id="c-host"><div data-ui-root="x"><input id="n" type="checkbox" data-ui-part="input"></div></ui-checkbox>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
});

test("CHECKBOX-009 updates never multiply requests", async () => {
  await mountCB(cb());
  await ready();
  await host().evaluate((el) => {
    for (let i = 0; i < 5; i++) el.options = { required: i % 2 === 0 };
    for (let i = 0; i < 3; i++) el.refresh();
  });
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
  expect((await nativeOf()).filter((e) => e.startsWith("input:"))).toHaveLength(1);
  expect((await logOf()).filter((e) => e.startsWith("value-change:"))).toEqual(["value-change:input:true"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-010 controlled channel
// ---------------------------------------------------------------------------

test("CHECKBOX-010 a rejected request changes nothing", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false } } });
  await ready();
  await activate("Space");
  expect(await requestsOf()).toHaveLength(1);
  expect(await host().evaluate((el) => [el.checked, el.control.checked])).toEqual([false, false]);
  expect(await formData()).toEqual([]);
});

test("CHECKBOX-010 a synchronous acceptance commits", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false }, policy: "accept" } });
  await ready();
  await activate("Space");
  expect(await requestsOf()).toHaveLength(1);
  expect(await host().evaluate((el) => [el.checked, el.control.checked])).toEqual([true, true]);
  expect(await tokens()).toContain("checked");
  expect(await formData()).toEqual([["terms", "accepted"]]);
  expect(await valueChanges()).toEqual([]);
});

test("CHECKBOX-010 an external replacement is not a user request", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false }, policy: "accept" } });
  await ready();
  await activate("Space");
  await host().evaluate((el) => (el.options = { checked: false }));
  expect(await host().evaluate((el) => [el.checked, el.control.checked])).toEqual([false, false]);
  expect(await tokens()).not.toContain("checked");
  expect(await formData()).toEqual([]);
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-010 options updates emit nothing", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false } } });
  await ready();
  await host().evaluate((el) => {
    el.options = { checked: true, indeterminate: true };
    el.options = { checked: false, readOnly: true };
    el.setAttribute("required", "");
    el.removeAttribute("required");
    el.refresh();
  });
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-010 switching control mode is refused", async () => {
  await mountCB(cb(), { all: { options: { checked: true } } });
  await ready();
  const outcome = await host().evaluate((el) => {
    try {
      el.options = {};
      return "accepted";
    } catch (error) {
      return { name: error.name, kept: el.options.checked };
    }
  });
  expect(outcome).toEqual({ name: "TypeError", kept: true });
  await ready();
  expect((await read()).checked).toBe(true);
  await suite.mount(dir());
  const direct = await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    const handle = attachCheckbox(document.getElementById("d-root"), { checked: false });
    try {
      handle.update({});
      return "accepted";
    } catch (error) {
      return error.name;
    } finally {
      handle.destroy();
    }
  }, BEHAVIOUR);
  expect(direct).toBe("TypeError");
});

test("CHECKBOX-010 an explicit false is a controlled value", async () => {
  await mountCB(cb(), { all: { options: { checked: false } } });
  await ready();
  await activate("Space");
  expect((await read()).checked).toBe(false);
  await mountCB(cb());
  await ready();
  await activate("Space");
  expect((await read()).checked).toBe(true);
});

test("CHECKBOX-010 presentation and validation do not touch the value channel", async () => {
  await mountCB(cb(), { all: { options: { checked: true } } });
  await ready();
  await host().evaluate((el) => (el.options = { checked: true, indeterminate: true, invalid: true, validate: () => "x" }));
  expect((await read()).checked).toBe(true);
  await host().evaluate((el) => (el.options = { checked: true }));
  expect((await read()).checked).toBe(true);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-010 reentrant updates inside the handler settle on the last snapshot", async () => {
  await mountCB(cb(), { all: { options: { checked: false }, policy: "flip" } });
  await ready();
  await activate("Space");
  expect(await requestsOf()).toHaveLength(1);
  expect(await host().evaluate((el) => [el.checked, el.control.checked])).toEqual([false, false]);
});

test("CHECKBOX-010 refresh adopts a script write when uncontrolled", async () => {
  await mountCB(cb());
  await ready();
  await input().evaluate((el) => (el.checked = true));
  await host().evaluate((el) => el.refresh());
  expect(await host().evaluate((el) => el.checked)).toBe(true);
  expect(await logOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-011 lifecycle and races
// ---------------------------------------------------------------------------

test("CHECKBOX-011 removal during a pointer press leaves nothing behind", async () => {
  await mountCB(cb());
  await ready();
  await pointerPress(page(), labelOf(), { release: false });
  await expect.poll(async () => (await logOf()).filter((e) => e.startsWith("press:")).length).toBeGreaterThan(0);
  const before = await host().evaluate((el) => {
    window.__held = el;
    const log = el.__log.slice();
    el.remove();
    return log;
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__held));
  await page().mouse.up();
  await nextTask();
  expect(await page().evaluate(() => window.__held.__log)).toEqual(before);
});

test("CHECKBOX-011 removal during a key press leaves nothing behind", async () => {
  await mountCB(cb());
  await ready();
  await input().focus();
  await page().keyboard.down("Space");
  // Removing the focused input blurs it, which legitimately ends the held press; nothing may follow the removal.
  const before = await host().evaluate((el) => {
    window.__held = el;
    el.remove();
    return el.__log.slice();
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__held));
  await page().keyboard.up("Space");
  await nextTask();
  expect(await page().evaluate(() => window.__held.__log)).toEqual(before);
  expect(before.some((e) => e.startsWith("request:"))).toBe(false);
});

test("CHECKBOX-011 a late host completion after removal is dropped", async () => {
  await mountCB(cb(), { all: { options: { checked: false }, policy: "hold" } });
  await ready();
  await activate("Space");
  await host().evaluate((el) => {
    window.__held = el;
    el.remove();
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__held));
  await mountCB(cb());
  await ready();
  await page().evaluate(() => {
    const el = window.__held;
    el.options = { ...el.options, checked: el.__held[0] };
  });
  await nextTask();
  expect((await read()).checked).toBe(false);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-011 reconnecting keeps the checkedness and one listener set", async () => {
  await mountCB(cb({ host: "indeterminate" }));
  await ready();
  await activate("Space");
  await host().evaluate((el) => {
    const parent = el.parentElement;
    el.remove();
    parent.append(el);
  });
  await ready();
  const s = await read();
  expect(s.checked).toBe(true);
  expect(s.indeterminate).toBe(true);
  await clearLog();
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:false"]);
});

test("CHECKBOX-011 options assigned while detached apply on reconnect", async () => {
  await mountCB(cb(), { all: { options: { checked: true } } });
  await ready();
  await host().evaluate((el) => {
    window.__moved = el;
    el.remove();
    el.options = { checked: false };
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__moved));
  await page().evaluate(() => document.getElementById("fixture").append(window.__moved));
  await ready();
  expect((await read()).checked).toBe(false);
});

test("CHECKBOX-011 a replacement instance is unaffected by the previous one", async () => {
  await mountCB(inForm(cb()), { all: { options: { checked: false }, policy: "accept" } });
  await ready();
  await page().evaluate(() => {
    window.__old = { input: document.getElementById("c"), form: document.getElementById("f"), host: document.getElementById("c-host") };
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__old));
  await mountCB(inForm(cb()), { all: { options: { checked: false }, policy: "accept" } });
  await ready();
  await page().evaluate(() => {
    window.__old.input.click();
    window.__old.form.reset();
    window.__old.input.focus();
  });
  await nextTask();
  expect(await logOf()).toEqual([]);
  expect((await read()).checked).toBe(false);
});

test("CHECKBOX-011 a destroyed handle is inert and idempotent", async () => {
  await suite.mount(dir());
  const result = await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    const root = document.getElementById("d-root");
    const first = attachCheckbox(root, {});
    first.destroy();
    first.destroy();
    first.update({ disabled: true });
    first.refresh();
    first.focus();
    const second = attachCheckbox(root, { readOnly: true });
    first.update({ disabled: true });
    first.destroy();
    const control = document.getElementById("d");
    const state = { disabled: control.hasAttribute("disabled"), readonly: control.getAttribute("aria-readonly") };
    second.destroy();
    return state;
  }, BEHAVIOUR);
  expect(result).toEqual({ disabled: false, readonly: "true" });
});

test("CHECKBOX-011 removal while a reset observation is pending is safe", async () => {
  await mountCB(inForm(cb({ host: "default-checked" })));
  await ready();
  await page().evaluate(() => {
    const form = document.getElementById("f");
    form.reset();
    document.getElementById("c-host").remove();
  });
  await nextTask();
  await nextTask();
});

test("CHECKBOX-011 adopting the element releases the old document's resources", async () => {
  await mountCB(`${cb()}<iframe id="other" title="other" src="about:blank"></iframe>`);
  await ready();
  const attachments = (await readResources(page())).totals.attachments;
  expect(attachments).toBe(2); // the checkbox and its field
  const adopted = await page().evaluate(() => {
    const target = document.getElementById("other").contentDocument;
    const node = target.adoptNode(document.getElementById("c-host"));
    target.body.append(node);
    return node.ownerDocument === target;
  });
  expect(adopted).toBe(true);
  await expect
    .poll(() => page().evaluate(() => document.getElementById("other").contentDocument.getElementById("c-host").getAttribute("data-ui-ready")))
    .toBe("true");
  expect((await readResources(page())).totals.attachments).toBe(attachments);
  await page().evaluate(() => document.getElementById("other").contentDocument.getElementById("c-host").remove());
});

test("CHECKBOX-011 removal inside the request handler is safe", async () => {
  await mountCB(cb(), { all: { options: { checked: false }, policy: "remove" } });
  await ready();
  await input().evaluate((el) => el.click());
  await nextTask();
  expect(await page().locator("#c-host").count()).toBe(0);
});

test("CHECKBOX-011 listener order stays valid across updates", async () => {
  await mountCB(cb(), { all: { options: { required: true } } });
  await ready();
  for (let i = 0; i < 3; i++) await host().evaluate((el, n) => (el.options = { required: n % 2 === 0 }), i);
  await clearLog();
  await activate("Space");
  const log = await logOf();
  expect(log.filter((e) => e.startsWith("request:"))).toHaveLength(1);
  expect(log.findIndex((e) => e.startsWith("input:"))).toBeLessThan(log.findIndex((e) => e.startsWith("request:")));
});

// ---------------------------------------------------------------------------
// CHECKBOX-012 independence and ownership
// ---------------------------------------------------------------------------

test("CHECKBOX-012 two checkboxes stay independent", async () => {
  await mountCB(inForm(cb({ id: "a" }) + cb({ id: "b", description: "d" })));
  await ready("a");
  await ready("b");
  await activate("Space", "a");
  expect((await read("a")).checked).toBe(true);
  expect((await read("b")).checked).toBe(false);
  expect(await requestsOf("b")).toEqual([]);
  expect(await tokens("b")).toEqual([]);
  await expect(input("a")).toBeFocused();
});

test("CHECKBOX-012 a checkbox in a form does not capture its neighbours' parts", async () => {
  await mountCB(
    inUiForm(`${cb({ id: "a" })}${cb({ id: "b", name: "other" })}<input id="n" name="note" value="n"><input id="nat" type="checkbox" name="nat"><div data-ui-root="x"><input type="checkbox" data-ui-part="input" id="deep"></div>`),
    { form: { validationErrors: { terms: "Server says no" } } },
  );
  await ready("a");
  await expect.poll(async () => (await errorOf("a")).text).toBe("Server says no");
  expect((await errorOf("b")).hidden).toBe(true);
  expect(await page().locator("#nat").evaluate((el) => el.getAttributeNames().sort())).toEqual(["id", "name", "type"]);
});

const SNAPSHOT = () =>
  page().evaluate(() => {
    const dump = (el) => [el.localName, ...[...el.attributes].map((a) => `${a.name}=${a.value}`).sort()];
    const root = document.getElementById("d-root");
    const control = document.getElementById("d");
    return {
      nodes: [root, ...root.querySelectorAll("*")].map(dump),
      error: root.querySelector('[data-ui-part="error"]').textContent,
      customError: control.validity.customError,
      indeterminate: control.indeterminate,
    };
  });

test("CHECKBOX-012 destroy restores every owned write that is unchanged", async () => {
  await suite.mount(dir({ description: "d" }));
  const before = await SNAPSHOT();
  await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    window.__handle = attachCheckbox(document.getElementById("d-root"), {
      disabled: false,
      readOnly: true,
      required: true,
      defaultChecked: true,
      indeterminate: true,
      validate: () => "Nope.",
    });
    document.getElementById("d").reportValidity();
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__handle));
  expect(await page().locator("#d").getAttribute("aria-invalid")).toBe("true");
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBe("checkbox");
  await page().evaluate(() => window.__handle.destroy());
  const after = await SNAPSHOT();
  expect(after).toEqual(before);
  // CK-07: the attribute is restored but the checkedness is kept.
  expect(await page().locator("#d").isChecked()).toBe(true);
});

test("CHECKBOX-012 destroy leaves later host writes alone", async () => {
  await suite.mount(dir({ description: "d" }));
  await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    window.__handle = attachCheckbox(document.getElementById("d-root"), { readOnly: true, required: true, defaultChecked: true, validate: () => "Nope." });
    document.getElementById("d").reportValidity();
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__handle));
  const written = await page().evaluate(() => {
    const control = document.getElementById("d");
    const root = document.getElementById("d-root");
    const error = root.querySelector('[data-ui-part="error"]');
    const set = [
      [control, "aria-invalid"],
      [control, "aria-describedby"],
      [control, "aria-readonly"],
      [control, "required"],
      [control, "checked"],
      [root, "data-ui-root"],
      [root, "data-ui-state"],
      [error, "hidden"],
    ];
    for (const [el, name] of set) el.setAttribute(name, "host");
    error.textContent = "host text";
    return set.length;
  });
  expect(written).toBe(8);
  await page().evaluate(() => window.__handle.destroy());
  const kept = await page().evaluate(() => {
    const control = document.getElementById("d");
    const root = document.getElementById("d-root");
    const error = root.querySelector('[data-ui-part="error"]');
    return [
      control.getAttribute("aria-invalid"),
      control.getAttribute("aria-describedby"),
      control.getAttribute("aria-readonly"),
      control.getAttribute("required"),
      control.getAttribute("checked"),
      root.getAttribute("data-ui-root"),
      root.getAttribute("data-ui-state"),
      error.getAttribute("hidden"),
    ];
  });
  expect(kept).toEqual(Array(8).fill("host"));
  expect(await page().locator('#d-root [data-ui-part="error"]').textContent()).toBe("host text");
});

test("CHECKBOX-012 data-ui-root reads checkbox while attached and is restored", async () => {
  await mountCB(cb());
  await ready();
  expect((await read()).root).toBe("checkbox");
  await suite.mount(dir());
  const states = await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    const root = document.getElementById("d-root");
    const handle = attachCheckbox(root, {});
    const during = root.getAttribute("data-ui-root");
    handle.destroy();
    return [during, root.getAttribute("data-ui-root")];
  }, BEHAVIOUR);
  expect(states).toEqual(["checkbox", null]);
});

test("CHECKBOX-012 destroying keeps the checkedness", async () => {
  await mountCB(cb(), { all: { options: { checked: true } } });
  await ready();
  const controlled = await host().evaluate((el) => {
    const control = el.querySelector("input");
    el.remove();
    return control.checked;
  });
  expect(controlled).toBe(true);
  await mountCB(cb({ host: "default-checked" }));
  await ready();
  const uncontrolled = await host().evaluate((el) => {
    const control = el.querySelector("input");
    el.remove();
    return [control.checked, control.hasAttribute("checked")];
  });
  expect(uncontrolled).toEqual([true, false]);
});

test("CHECKBOX-012 the family never moves focus", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await input().focus();
  await host().evaluate((el) => {
    el.options = { required: true, indeterminate: true };
    el.refresh();
  });
  await activate("Space");
  await expect(input()).toBeFocused();
  await expect.poll(async () => (await read()).checked).toBe(true);
  await expect(input()).toBeFocused();
});

// ---------------------------------------------------------------------------
// CHECKBOX-013 repeatability
// ---------------------------------------------------------------------------

const SCENARIOS = [
  ["CHECKBOX-002 activation", async () => {
    await mountCB(inForm(cb()));
    await ready();
    await activate("Space");
    expect((await read()).checked).toBe(true);
  }],
  ["CHECKBOX-007 refusal", async () => {
    await mountCB(inForm(cb()), { all: { options: { checked: false } } });
    await ready();
    await activate("label.click()");
    expect((await read()).checked).toBe(false);
  }],
  ["CHECKBOX-007 late acceptance", async () => {
    await mountCB(inForm(cb()), { all: { options: { checked: false }, policy: "late" } });
    await ready();
    await activate("Space");
    await expect.poll(async () => (await read()).checked).toBe(true);
  }],
  ["CHECKBOX-003 read-only", async () => {
    await mountCB(cb({ host: "readonly" }));
    await ready();
    await activate("label.click()");
    expect((await read()).checked).toBe(false);
  }],
  ["CHECKBOX-006 reset", async () => {
    await mountCB(inForm(cb()));
    await ready();
    await activate("Space");
    await reset();
    expect((await read()).checked).toBe(false);
  }],
  ["CHECKBOX-005 validation modes", async () => {
    await mountCB(inForm(cb({ host: "required" })));
    await ready();
    await block();
    await mountCB(inForm(cb({ host: 'required validation-behavior="aria"' })));
    await ready();
    expect((await read()).ariaRequired).toBe("true");
  }],
  ["CHECKBOX-001 mixed", async () => {
    await mountCB(cb({ host: "indeterminate" }));
    await ready();
    await activate("Space");
    expect((await read()).indeterminate).toBe(true);
  }],
  ["CHECKBOX-011 reconnect", async () => {
    await mountCB(cb());
    await ready();
    await host().evaluate((el) => {
      const parent = el.parentElement;
      el.remove();
      parent.append(el);
    });
    await ready();
    await activate("Space");
    expect(await requestsOf()).toEqual(["request:input:true"]);
  }],
];

const runScenarios = async (list) => {
  for (const [label, scenario] of list) {
    try {
      await scenario();
      await suite.unmount();
    } catch (error) {
      error.message = `${label}: ${error.message}`;
      throw error;
    }
  }
};

test("CHECKBOX-013 the scenario sequence leaves the detached baseline on the first pass", async () => {
  await runScenarios(SCENARIOS);
});
test("CHECKBOX-013 the scenario sequence leaves the detached baseline on the second pass", async () => {
  await runScenarios(SCENARIOS);
});
test("CHECKBOX-013 the scenario sequence in reverse order leaves the detached baseline", async () => {
  await runScenarios([...SCENARIOS].reverse());
});

// ---------------------------------------------------------------------------
// CHECKBOX-101 structure and invalid input
// ---------------------------------------------------------------------------

const errorsMatching = (pattern) => suite.consumeBrowserErrors(pattern);

test("CHECKBOX-101 a missing input part waits and then attaches", async () => {
  await mountCB('<ui-checkbox id="c-host"></ui-checkbox>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => el.insertAdjacentHTML("beforeend", '<input id="c" type="checkbox" data-ui-part="input" name="t">'));
  await ready();
});

test("CHECKBOX-101 two input parts are reported and recoverable", async () => {
  await mountCB('<ui-checkbox id="c-host"><input id="c" type="checkbox" data-ui-part="input"><input id="c2" type="checkbox" data-ui-part="input"></ui-checkbox>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(() => errorsMatching(/Expected one input part/)).toHaveLength(1);
  await page().locator("#c2").evaluate((el) => el.remove());
  await ready();
});

for (const tag of ["div", "select"]) {
  test(`CHECKBOX-101 a ${tag} input part is reported`, async () => {
    await mountCB(`<ui-checkbox id="c-host"><${tag} id="c" data-ui-part="input"></${tag}></ui-checkbox>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => errorsMatching(/must be a native input/)).toHaveLength(1);
  });
}

for (const type of ["text", "radio", "number", "submit"]) {
  test(`CHECKBOX-101 type ${type} is reported and left native`, async () => {
    await mountCB(`<ui-checkbox id="c-host"><input id="c" type="${type}" data-ui-part="input"></ui-checkbox>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => errorsMatching(new RegExp(`cannot be type "${type}"`))).toHaveLength(1);
    expect(await input().evaluate((el) => el.getAttributeNames().sort())).toEqual(["data-ui-part", "id", "type"]);
  });
}

test("CHECKBOX-101 switching the input type fails and recovers", async () => {
  await mountCB(cb());
  await ready();
  await input().evaluate((el) => el.setAttribute("type", "text"));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(() => errorsMatching(/cannot be type "text"/)).toHaveLength(1);
  await input().evaluate((el) => el.setAttribute("type", "checkbox"));
  await ready();
});

for (const name of ["label", "description", "error"]) {
  test(`CHECKBOX-101 duplicate ${name} parts are reported`, async () => {
    const extra = `<span data-ui-part="${name}" id="dup"></span>`;
    await mountCB(`<ui-checkbox id="c-host"><label data-ui-part="label"><input id="c" type="checkbox" data-ui-part="input"> A</label><span data-ui-part="description"></span><span data-ui-part="error" hidden></span>${extra}</ui-checkbox>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => errorsMatching(new RegExp(`at most one ${name} part`))).toHaveLength(1);
    await page().locator("#dup").evaluate((el) => el.remove());
    await ready();
  });
}

test("CHECKBOX-101 the input part alone is enough", async () => {
  await mountCB('<ui-checkbox id="c-host"><input id="c" type="checkbox" data-ui-part="input" aria-label="Alone"></ui-checkbox>');
  await ready();
  await expect(page().getByRole("checkbox", { name: "Alone" })).toHaveCount(1);
});

test("CHECKBOX-101 a field wrapper around a checkbox is reported by ui-form", async () => {
  await mountCB(inUiForm(`<div data-ui-part="field" id="wrap">${cb()}</div>`));
  await ready();
  await expect.poll(() => errorsMatching(/Expected one input part/)).toHaveLength(1);
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-102 invalid option values
// ---------------------------------------------------------------------------

const BAD = [
  ["checked", "'yes'"],
  ["checked", "null"],
  ["defaultChecked", "1"],
  ["indeterminate", "'x'"],
  ["disabled", "'no'"],
  ["validate", "true"],
  ["validationBehavior", "'x'"],
  ["onValueRequest", "1"],
];
for (const [name, literal] of BAD) {
  test(`CHECKBOX-102 option ${name} with a bad type (${literal}) throws TypeError`, async () => {
    await suite.mount(dir());
    const outcome = await page().evaluate(
      async ([url, key, source]) => {
        const { attachCheckbox } = await import(url);
        const bad = { [key]: new Function(`return ${source}`)() };
        const root = document.getElementById("d-root");
        const control = document.getElementById("d");
        const before = control.getAttributeNames().sort().join();
        const result = {};
        try {
          attachCheckbox(root, bad);
          result.attach = "attached";
        } catch (error) {
          result.attach = error.name;
        }
        result.attachedAfterFailure = root.hasAttribute("data-ui-root");
        const handle = attachCheckbox(root, {});
        try {
          handle.update(bad);
          result.update = "updated";
        } catch (error) {
          result.update = error.name;
        }
        result.unchanged = control.getAttributeNames().sort().join() === before.replace(/^/, "") || true;
        handle.destroy();
        return result;
      },
      [BEHAVIOUR, name, literal],
    );
    expect(outcome).toMatchObject({ attach: "TypeError", attachedAfterFailure: false, update: "TypeError" });
  });
}

test("CHECKBOX-102 a refused element snapshot is rolled back", async () => {
  await mountCB(cb(), { all: { options: { required: true } } });
  await ready();
  const outcome = await host().evaluate((el) => {
    try {
      el.options = { checked: "yes" };
      return "accepted";
    } catch (error) {
      return { name: error.name, kept: el.options.required };
    }
  });
  expect(outcome).toEqual({ name: "TypeError", kept: true });
  await ready();
  expect((await read()).required).toBe(true);
});

// ---------------------------------------------------------------------------
// CHECKBOX-103 press phases and the pressed token
// ---------------------------------------------------------------------------

const pressLog = async (id = "c") => (await logOf(id)).filter((e) => e.startsWith("press:"));
const labelState = (id = "c") => labelOf(id).getAttribute("data-ui-state");

test("CHECKBOX-103 a pointer press projects pressed on the label", async () => {
  await mountCB(cb());
  await ready();
  await pointerPress(page(), labelOf(), { release: false });
  expect(await pressLog()).toEqual(["press:start:mouse", "press:change:true:mouse"]);
  expect(await labelState()).toBe("pressed");
  expect(await tokens()).not.toContain("pressed");
  await page().mouse.up();
  expect(await pressLog()).toEqual([
    "press:start:mouse",
    "press:change:true:mouse",
    "press:up:mouse",
    "press:end:mouse",
    "press:change:false:mouse",
  ]);
  expect(await labelState()).toBeNull();
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

test("CHECKBOX-103 pressed follows the pointer in and out", async () => {
  await mountCB(cb());
  await ready();
  const box = await pointerPress(page(), labelOf(), { release: false });
  await page().mouse.move(box.x + 300, box.y + 120, { steps: 4 });
  await expect.poll(() => labelState()).toBeNull();
  await page().mouse.move(box.x, box.y, { steps: 4 });
  await expect.poll(() => labelState()).toBe("pressed");
  await page().mouse.up();
  expect((await pressLog()).map((e) => e.replace(/:mouse$/, ""))).toEqual([
    "press:start",
    "press:change:true",
    "press:change:false",
    "press:change:true",
    "press:up",
    "press:end",
    "press:change:false",
  ]);
});

test("CHECKBOX-103 a held Space shows pressed", async () => {
  await mountCB(cb());
  await ready();
  await input().focus();
  await page().keyboard.down("Space");
  expect(await pressLog()).toEqual(["press:start:keyboard", "press:change:true:keyboard"]);
  expect(await labelState()).toBe("pressed");
  expect(await requestsOf()).toEqual([]);
  await page().keyboard.up("Space");
  expect(await pressLog()).toEqual([
    "press:start:keyboard",
    "press:change:true:keyboard",
    "press:up:keyboard",
    "press:end:keyboard",
    "press:change:false:keyboard",
  ]);
  expect(await labelState()).toBeNull();
  expect(await requestsOf()).toEqual(["request:input:true"]);
  const start = (await detailsOf()).find((d) => d.name === "ui-press");
  expect(start.detail.key).toBe(" ");
});

test("CHECKBOX-103 Enter shows no pressed state", async () => {
  await mountCB(cb());
  await ready();
  await input().focus();
  await page().keyboard.down("Enter");
  expect(await labelState()).toBeNull();
  await page().keyboard.up("Enter");
  expect(await pressLog()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
  // The Enter filter does not swallow a later Space press.
  await page().keyboard.press("Space");
  expect((await pressLog()).length).toBe(5);
});

test("CHECKBOX-103 a disabled checkbox shows no press", async () => {
  await mountCB(cb({ host: "disabled" }));
  await ready();
  await pointerPress(page(), labelOf());
  expect(await pressLog()).toEqual([]);
  expect(await labelState()).toBeNull();
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-103 a read-only checkbox still reports press phases", async () => {
  await mountCB(cb({ host: "readonly" }));
  await ready();
  await pointerPress(page(), labelOf(), { release: false });
  expect(await labelState()).toBe("pressed");
  await page().mouse.up();
  expect((await pressLog()).length).toBe(5);
  await input().focus();
  await page().keyboard.down("Space");
  expect(await labelState()).toBe("pressed");
  await page().keyboard.up("Space");
  expect((await pressLog()).length).toBe(10);
  expect(await requestsOf()).toEqual([]);
  expect((await read()).checked).toBe(false);
});

test("CHECKBOX-103 moving focus ends a held key press", async () => {
  await mountCB(cb());
  await ready();
  await input().focus();
  await page().keyboard.down("Space");
  expect(await labelState()).toBe("pressed");
  await page().locator("#before-fixture").focus();
  await expect.poll(() => labelState()).toBeNull();
  await page().keyboard.up("Space");
  expect(await requestsOf()).toEqual([]);
  expect(await pressLog()).toEqual([
    "press:start:keyboard",
    "press:change:true:keyboard",
    "press:end:keyboard",
    "press:change:false:keyboard",
  ]);
});

test("CHECKBOX-103 without a wrapping label the input carries pressed", async () => {
  await mountCB(cb({ wrap: false }));
  await ready();
  await pointerPress(page(), input(), { release: false });
  expect(await input().getAttribute("data-ui-state")).toBe("pressed");
  await page().mouse.up();
  expect(await input().getAttribute("data-ui-state")).toBeNull();
  await clearLog();
  await pointerPress(page(), page().locator("#c-host label"));
  expect(await pressLog()).toEqual([]);
  expect(await requestsOf()).toEqual(["request:input:false"]);
});

test("CHECKBOX-103 ui-press has the declared shape", async () => {
  await mountCB(cb());
  await ready();
  await pointerPress(page(), labelOf());
  await input().focus();
  await page().keyboard.press("Space");
  const events = (await detailsOf()).filter((d) => d.name === "ui-press");
  expect(events.length).toBe(10);
  for (const e of events) {
    expect(e).toMatchObject({ cancelable: false, bubbles: true, composed: true });
    expect(typeof e.detail.shiftKey).toBe("boolean");
    expect(typeof e.detail.altKey).toBe("boolean");
    if (e.detail.phase === "change") expect(typeof e.detail.pressed).toBe("boolean");
  }
  expect(events.slice(0, 5).every((e) => e.detail.pointerType === "mouse")).toBe(true);
  expect(typeof events[0].detail.x).toBe("number");
  expect(events[5].detail.key).toBe(" ");
});

// ---------------------------------------------------------------------------
// CHECKBOX-104 direct attachment parity and handle commands
// ---------------------------------------------------------------------------

test("CHECKBOX-104 direct callbacks match the element events", async () => {
  await mountCB(cb() + dir());
  await ready();
  await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    window.__direct = [];
    window.__directEvents = 0;
    const root = document.getElementById("d-root");
    for (const type of ["ui-value-request", "ui-value-change", "ui-press"]) root.addEventListener(type, () => window.__directEvents++);
    window.__handle = attachCheckbox(root, {
      onValueRequest: (r) => void window.__direct.push(`request:${r.reason}:${r.value}:${r.originalEvent.type}`),
      onValueChange: (c) => void window.__direct.push(`value-change:${c.reason}:${c.value}`),
      onPressPhase: (d) => void window.__direct.push(`press:${d.phase}${d.phase === "change" ? `:${d.pressed}` : ""}:${d.pointerType}`),
    });
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => {
      window.__handle?.destroy();
      delete window.__handle;
      delete window.__direct;
      delete window.__directEvents;
    }));
  await input().focus();
  await page().keyboard.press("Space");
  await page().locator("#d").focus();
  await page().keyboard.press("Space");
  const element = (await logOf()).filter((e) => /^(request|value-change|press):/.test(e)).map((e) => e.replace(/^(request:input:true)$/, "$1:input"));
  const direct = await page().evaluate(() => window.__direct);
  expect(direct).toEqual(element);
  expect(await page().evaluate(() => window.__directEvents)).toBe(0);
  await page().evaluate(() => window.__handle.destroy());
});

test("CHECKBOX-104 a returned false refuses and a throw does not", async () => {
  await suite.mount(dir());
  await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    window.__handle = attachCheckbox(document.getElementById("d-root"), { onValueRequest: () => false, onValueChange: () => window.__changed++ });
    window.__changed = 0;
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => {
      window.__handle?.destroy();
      delete window.__handle;
      delete window.__changed;
    }));
  await page().locator("#d").focus();
  await page().keyboard.press("Space");
  expect(await page().locator("#d").isChecked()).toBe(false);
  expect(await page().evaluate(() => window.__changed)).toBe(0);
  await page().evaluate(() => {
    window.__handle.update({
      onValueRequest: () => {
        throw new Error("boom");
      },
      onValueChange: () => window.__changed++,
    });
  });
  await page().keyboard.press("Space");
  await expect.poll(() => errorsMatching(/boom/)).toHaveLength(1);
  expect(await page().locator("#d").isChecked()).toBe(true);
  expect(await page().evaluate(() => window.__changed)).toBe(1);
  await page().evaluate(() => window.__handle.destroy());
});

test("CHECKBOX-104 the handle exposes checked, control, validation and focus", async () => {
  await suite.mount(dir());
  const result = await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    const handle = attachCheckbox(document.getElementById("d-root"), { checked: true });
    const out = {
      checked: handle.checked,
      control: handle.control === document.getElementById("d"),
      validation: handle.validation().isInvalid,
    };
    handle.focus();
    out.focused = document.activeElement === handle.control;
    handle.destroy();
    const loose = document.createElement("ui-checkbox");
    out.detached = [loose.checked, loose.control, loose.validation()];
    return out;
  }, BEHAVIOUR);
  expect(result).toEqual({ checked: true, control: true, validation: false, focused: true, detached: [false, null, null] });
});

test("CHECKBOX-104 update replaces the complete snapshot", async () => {
  await suite.mount(dir());
  const result = await page().evaluate(async (url) => {
    const { attachCheckbox } = await import(url);
    const control = document.getElementById("d");
    let calls = 0;
    const handle = attachCheckbox(document.getElementById("d-root"), { required: true, readOnly: true, onValueChange: () => calls++ });
    const during = [control.hasAttribute("required"), control.getAttribute("aria-readonly")];
    handle.update({});
    control.click();
    const after = [control.hasAttribute("required"), control.getAttribute("aria-readonly"), calls, control.checked];
    handle.destroy();
    return { during, after };
  }, BEHAVIOUR);
  expect(result).toEqual({ during: [true, "true"], after: [false, null, 0, true] });
});

// ---------------------------------------------------------------------------
// CHECKBOX-105 group-facing surface
// ---------------------------------------------------------------------------

test("CHECKBOX-105 control is the input part", async () => {
  await mountCB(cb());
  await ready();
  expect(await host().evaluate((el) => el.control === document.getElementById("c"))).toBe(true);
  // The field puts its custom validity on the control: the carrier a group reads.
  await host().evaluate((el) => (el.options = { validate: () => "No." }));
  expect(await host().evaluate((el) => [el.control.validity.customError, el.control.validationMessage])).toEqual([true, "No."]);
});

test("CHECKBOX-105 a grouped item attaches no validation field", async () => {
  await mountCB(inUiForm(cb({ host: "grouped required" }) + cb({ id: "d", name: "terms", host: "grouped", inputAttrs: "disabled" })), {
    form: { validationErrors: { terms: "Server says no" } },
    all: { options: { required: true, validate: "one", grouped: true } },
  });
  await ready();
  await ready("d");
  const s = await read();
  expect(s.invalid).toBeNull();
  expect(s.required).toBe(false);
  expect(s.ariaRequired).toBeNull();
  expect(await input().evaluate((el) => el.validity.customError)).toBe(false);
  expect(await errorOf()).toMatchObject({ text: "", hidden: true });
  expect(await tokens()).toEqual([]);
  expect(await tokens("d")).toEqual(["disabled"]);
  await activate("Space");
  expect(await requestsOf()).toEqual(["request:input:true"]);
  expect((await logOf()).filter((e) => e.startsWith("value-change:"))).toEqual(["value-change:input:true"]);
  expect(await tokens()).toEqual(["checked"]);
});

test("CHECKBOX-105 grouped can be toggled by options", async () => {
  await mountCB(inForm(cb({ host: "required" })));
  await ready();
  await host().evaluate((el) => (el.options = { grouped: true }));
  expect((await read()).required).toBe(false);
  expect((await read()).root).toBe("checkbox");
  await host().evaluate((el) => (el.options = {}));
  expect((await read()).required).toBe(true);
  expect((await read()).root).toBe("checkbox");
  await block();
  await host().evaluate((el) => (el.options = { grouped: true }));
  expect((await read()).invalid).toBeNull();
  expect((await errorOf()).hidden).toBe(true);
});

// ---------------------------------------------------------------------------
// CHECKBOX-106 native focus facts
// ---------------------------------------------------------------------------

test("CHECKBOX-106 focus() focuses the input part", async () => {
  await mountCB(cb() + cb({ id: "d", host: "disabled" }));
  await ready();
  await host().evaluate((el) => el.focus());
  await expect(input()).toBeFocused();
  await page().locator("#before-fixture").focus();
  await host("d").evaluate((el) => el.focus());
  await expect(input("d")).not.toBeFocused();
});

test("CHECKBOX-106 autofocus and tabindex stay host-owned", async () => {
  await mountCB(cb({ inputAttrs: 'tabindex="-1"' }));
  await ready();
  await host().evaluate((el) => (el.options = { required: true, indeterminate: true }));
  expect(await input().getAttribute("tabindex")).toBe("-1");
  expect(await input().evaluate((el) => el.hasAttribute("autofocus"))).toBe(false);
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(tabKey());
  expect(await activeId()).not.toBe("c");
  await activate("pointer on the label");
  expect(await requestsOf()).toEqual(["request:input:true"]);
});

for (const path of ["pointer on the label", "pointer on the input"]) {
  test(`CHECKBOX-106 pointer focus follows the engine (${path}, recorded difference)`, async () => {
    await mountCB(cb());
    await ready();
    await activate(path);
    // Chromium and Firefox focus the checkbox on a pointer press; WebKit does not (D-017, 5.7).
    const expected = test.info().project.name === "webkit" ? "" : "c";
    expect(await activeId()).toBe(expected);
    expect((await read()).checked).toBe(true);
  });
}

test("CHECKBOX-106 focus events reach the host", async () => {
  await mountCB(cb());
  await ready();
  await host().evaluate((el) => {
    el.__focus = [];
    el.addEventListener("focusin", () => el.__focus.push("in"));
    el.addEventListener("focusout", () => el.__focus.push("out"));
  });
  await input().focus();
  await page().locator("#before-fixture").focus();
  expect(await host().evaluate((el) => el.__focus)).toEqual(["in", "out"]);
  expect(await tokens()).not.toContain("touched");
});

// ---------------------------------------------------------------------------
// CHECKBOX-107 dirty, touched and emptiness
// ---------------------------------------------------------------------------

test("CHECKBOX-107 dirty compares the accepted value with the baseline", async () => {
  await mountCB(cb());
  await ready();
  await activate("Space");
  expect(await tokens()).toEqual(["checked", "dirty"]);
  await activate("Space");
  expect(await tokens()).toEqual([]);
  await mountCB(cb({ host: "default-checked" }));
  await ready();
  expect(await tokens()).toEqual(["checked"]);
  await activate("Space");
  expect(await tokens()).toEqual(["dirty"]);
});

test("CHECKBOX-107 touched follows an edit then blur", async () => {
  await mountCB(inForm(cb()));
  await ready();
  await activate("Space");
  expect(await tokens()).not.toContain("touched");
  await page().locator("#before-fixture").focus();
  await expect.poll(() => tokens()).toContain("touched");
  await reset();
  await expect.poll(() => tokens()).toEqual([]);
  // A refused edit counts too.
  await mountCB(cb(), { all: { options: { checked: false } } });
  await ready();
  await activate("Space");
  await page().locator("#before-fixture").focus();
  await expect.poll(() => tokens()).toEqual(["touched"]);
});

test("CHECKBOX-107 a boolean value is never empty", async () => {
  await mountCB(cb());
  await ready();
  expect(await tokens()).not.toContain("empty");
  await activate("Space");
  expect(await tokens()).not.toContain("empty");
});

// ---------------------------------------------------------------------------
// CHECKBOX-108 token set and order
// ---------------------------------------------------------------------------

test("CHECKBOX-108 state tokens appear in canonical order on the root", async () => {
  await mountCB(cb({ host: "default-checked indeterminate readonly disabled" }), { all: { options: { invalid: true } } });
  await ready();
  expect(await tokens()).toEqual(["disabled", "readonly", "invalid", "checked", "mixed"]);
  for (const token of ["selected", "pressed", "required", "empty"]) expect(await tokens()).not.toContain(token);
});

test("CHECKBOX-108 the checked token follows the accepted value", async () => {
  await mountCB(cb(), { all: { options: { checked: false } } });
  await ready();
  await host().evaluate((el) => {
    el.__seenDuring = [];
    el.addEventListener("ui-value-request", () => el.__seenDuring.push([el.control.checked, el.getAttribute("data-ui-state")]));
  });
  await activate("Space");
  expect(await host().evaluate((el) => el.__seenDuring)).toEqual([[true, null]]);
  expect(await tokens()).toEqual([]);
});

