// CheckboxGroup family: ui-checkbox-group, attachCheckboxGroup and the native
// parts they enhance. Requirement IDs and cases follow
// docs/implementation/contracts/checkbox-group.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/checkbox-group.js",
  tags: ["ui-checkbox-group"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const BEHAVIOUR = "/build/behaviours/checkbox-group.js";
const FORM_ELEMENT = "/build/elements/form.js";
const CHECKBOX_ELEMENT = "/build/elements/checkbox.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

const ITEMS = [
  ["email", "Email"],
  ["sms", "SMS"],
  ["push", "Push"],
];

/** The items: a wrapping label per item. `attrs[value]` adds native attributes to that input. */
function items({ list = ITEMS, name = "channels", attrs = {}, names = {} } = {}) {
  return list
    .map(([value, text]) => {
      const n = names[value] ?? name;
      const nameAttr = n === null ? "" : ` name="${n}"`;
      return `<label><input data-ui-part="item" type="checkbox"${nameAttr} value="${value}" ${attrs[value] ?? ""}> ${text}</label>`;
    })
    .join("");
}

/** One `ui-checkbox-group`. `surface` is fieldset (legend label), root (span label) or marked. */
function grp({
  id = "g",
  host = "",
  surface = "fieldset",
  description = null,
  error = true,
  extra = "",
  ...itemOptions
} = {}) {
  const body = items(itemOptions);
  let core;
  if (surface === "fieldset") core = `<fieldset><legend data-ui-part="label">Channels</legend>${body}${extra}</fieldset>`;
  else if (surface === "root") core = `<span data-ui-part="label">Channels</span>${body}${extra}`;
  else core = `<div data-ui-part="group" aria-label="Channels">${body}${extra}</div>`;
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  const err = error ? `<span data-ui-part="error" id="${id}-error" hidden></span>` : "";
  return `<ui-checkbox-group id="${id}" ${host}>${core}${desc}${err}</ui-checkbox-group>`;
}

const BUTTONS = '<button type="submit" id="go" name="intent" value="save">Save</button><button type="reset" id="rs">Reset</button>';
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}>${html}${buttons}</form>`;
const inUiForm = (html, { hostAttrs = "", attrs = "", buttons = BUTTONS } = {}) =>
  `<ui-form id="uf" ${hostAttrs}><form id="f" data-ui-part="form" ${attrs}>${html}${buttons}</form></ui-form>`;

/** A direct-attachment root: a plain div with the same parts. */
function dir({ id = "d" } = {}) {
  return `<div id="${id}"><fieldset><legend data-ui-part="label">Direct</legend>${items()}</fieldset><span data-ui-part="error" id="${id}-error" hidden></span></div>`;
}

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "g") => page().locator(`#${id}`);
const item = (value, id = "g") => page().locator(`#${id} input[data-ui-part="item"][value="${value}"]`);
const labelOf = (value, id = "g") => page().locator(`#${id} label:has(input[value="${value}"])`);
const ready = (id = "g") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");

/**
 * Runs in the page, on detached upgraded nodes, before the first connection.
 * Applies `config.all` and `config.per[id]` to each ui-checkbox-group: a request
 * policy, an `options` snapshot (named validators) and event recording.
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
  for (const el of root.querySelectorAll("ui-checkbox-group")) {
    const cfg = { ...(config.all ?? {}), ...(config.per?.[el.id] ?? {}) };
    const validators = {
      email: (v) => (v.includes("email") ? true : "Email is needed."),
      smsNeedsEmail: (v) => (v.includes("sms") && !v.includes("email") ? "SMS needs Email too." : true),
      noSms: (v) => (v.includes("sms") ? "No SMS." : true),
      record: (v) => {
        el.__seen.push([...v]);
        return true;
      },
    };
    el.__log = [];
    el.__details = [];
    el.__policy = cfg.policy ?? "none";
    el.__seen = [];
    el.__held = [];
    const log = (entry) => el.__log.push(entry);
    for (const type of ["click", "input", "change"]) {
      el.addEventListener(type, (e) => {
        if (e.target instanceof HTMLInputElement) log(`${type}:${e.target.value}:${e.target.checked}`);
      });
    }
    el.addEventListener("ui-value-change", (e) => {
      if (e.target !== el) return;
      log(`value-change:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail: { ...e.detail } });
    });
    el.addEventListener("ui-value-request", (e) => {
      if (e.target !== el) return;
      const detail = { ...e.detail, originalEvent: e.detail.originalEvent?.type ?? null };
      log(`request:${e.detail.reason}:${e.detail.value}:${e.detail.item ?? ""}:${e.detail.checked ?? ""}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail });
      const policy = el.__policy;
      const value = e.detail.value;
      if (policy === "refuse") e.preventDefault();
      else if (policy === "accept") el.options = { ...el.options, value };
      else if (policy === "other") el.options = { ...el.options, value: ["push"] };
      else if (policy === "hold") el.__held.push(value);
      else if (policy === "remove") el.remove();
    });
    el.addEventListener("ui-press", (e) => {
      const d = e.detail;
      log(`press:${e.target.value}:${d.phase}${d.phase === "change" ? `:${d.pressed}` : ""}:${d.pointerType}`);
    });
    const options = { ...(cfg.options ?? {}) };
    if (typeof options.validate === "string") options.validate = validators[options.validate];
    if (cfg.options) el.options = options;
  }
};

/** Mount markup and instrument every ui-checkbox-group. */
const mountG = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

const logOf = (id = "g") => host(id).evaluate((el) => el.__log.slice());
const detailsOf = (id = "g") => host(id).evaluate((el) => el.__details.slice());
const clearLog = (id = "g") => host(id).evaluate((el) => (el.__log.length = 0));
const requestsOf = async (id = "g") => (await logOf(id)).filter((e) => e.startsWith("request:"));
const changesOf = async (id = "g") => (await logOf(id)).filter((e) => e.startsWith("value-change:"));
const nativeOf = async (id = "g") => (await logOf(id)).filter((e) => /^(click|input|change):/.test(e));
const setOptions = (id, source) => host(id).evaluate((el, code) => (el.options = new Function("el", `return (${code})`)(el)), source);

/** Accepted and native state of one group. */
const read = (id = "g") =>
  host(id).evaluate((el) => {
    const surface = el.querySelector("fieldset, [data-ui-part=group]") ?? el;
    return {
      value: el.value,
      checked: el.items.filter((i) => i.checked).map((i) => i.value),
      tokens: el.getAttribute("data-ui-state"),
      ready: el.getAttribute("data-ui-ready"),
      root: el.getAttribute("data-ui-root"),
      invalid: surface.getAttribute("aria-invalid"),
      describedby: surface.getAttribute("aria-describedby"),
      labelledby: surface.getAttribute("aria-labelledby"),
      ariaDisabled: surface.getAttribute("aria-disabled"),
      role: surface.getAttribute("role"),
      disabled: el.items.map((i) => i.hasAttribute("disabled")),
      readonly: el.items.map((i) => i.getAttribute("aria-readonly")),
      ariaRequired: el.items.map((i) => i.getAttribute("aria-required")),
      required: el.items.map((i) => i.hasAttribute("required")),
    };
  });
const tokens = async (id = "g") => ((await read(id)).tokens ?? "").split(" ").filter(Boolean);
const formData = (formId = "f") => page().evaluate((fid) => [...new FormData(document.getElementById(fid))], formId);
const errorOf = (id = "g") =>
  host(id).evaluate((el) => {
    const error = el.querySelector('[data-ui-part="error"]');
    return error ? { text: error.textContent, hidden: error.hasAttribute("hidden"), id: error.id } : null;
  });
const checkedOf = (id = "g") => host(id).evaluate((el) => el.items.filter((i) => i.checked).map((i) => i.value));

/** The paths by which a user (or a script) can activate an item. */
const PATHS = {
  "pointer on the input": (v, id) => pointerPress(page(), item(v, id)),
  "pointer on the label": (v, id) => pointerPress(page(), labelOf(v, id)),
  Space: async (v, id) => {
    await item(v, id).focus();
    await page().keyboard.press("Space");
  },
  "input.click()": (v, id) => item(v, id).evaluate((el) => el.click()),
  "label.click()": (v, id) => labelOf(v, id).evaluate((el) => el.click()),
  "touch tap": (v, id) => labelOf(v, id).tap(),
};
const activate = (path, value = "email", id = "g") => PATHS[path](value, id);
/** A programmatic toggle through the keyboard: focus the item and press Space. */
const space = (value, id = "g") => PATHS.Space(value, id);

/** The sequential-navigation key: WebKit on macOS keeps checkboxes out of plain Tab order (D-043). */
const tabKey = () => (test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");
const activeValue = () => page().evaluate(() => document.activeElement?.value ?? document.activeElement?.id ?? "");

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
const reset = async () => {
  await page().locator("#rs").press("Enter");
  await nextTask();
  await nextTask();
};
const submit = async () => {
  await page().locator("#go").press("Enter");
  await nextTask();
};
const submitted = () => page().evaluate(() => window.__submitted.slice());
const errorsMatching = (pattern) => suite.consumeBrowserErrors(pattern);

/** A direct attachment: `window.__h` is the handle, destroyed in `finally`. */
async function direct(selector, optionsSource = "{}") {
  await page().evaluate(
    async ({ url, selector, optionsSource }) => {
      const module = await import(url);
      window.__cg = module;
      window.__log = [];
      const options = new Function("log", `return (${optionsSource})`)(window.__log);
      window.__h = module.attachCheckboxGroup(document.querySelector(selector), options);
    },
    { url: new URL(BEHAVIOUR, page().url()).href, selector, optionsSource },
  );
}
const destroyDirect = () =>
  page().evaluate(() => {
    window.__h?.destroy();
    delete window.__h;
    delete window.__cg;
    delete window.__log;
  });

// ui-form and the standalone checkbox are loaded once for the cases that compose them.
test.beforeAll(async () => {
  for (const url of [FORM_ELEMENT, CHECKBOX_ELEMENT]) await suite.page.evaluate((u) => import(u), new URL(url, suite.page.url()).href);
  await suite.page.waitForFunction(() => customElements.get("ui-form") && customElements.get("ui-checkbox"));
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-001 value selection and FormData
// ---------------------------------------------------------------------------

for (const mode of ["uncontrolled", "controlled"]) {
  test(`CHECKBOX-GROUP-001 selecting and deselecting in any order keeps DOM, array and FormData in agreement (${mode})`, async () => {
    await mountG(inForm(grp()), { all: mode === "controlled" ? { policy: "accept", options: { value: [] } } : {} });
    await ready();
    const steps = [["sms", ["sms"]], ["email", ["sms", "email"]], ["push", ["sms", "email", "push"]], ["email", ["sms", "push"]]];
    for (const [value, expected] of steps) {
      await space(value);
      const s = await read();
      expect(s.value).toEqual(expected);
      expect(s.checked.sort()).toEqual([...expected].sort());
    }
    expect((await requestsOf()).map((r) => r.split(":")[2])).toEqual(["sms", "sms,email", "sms,email,push", "sms,push"]);
    expect(await formData()).toEqual([["channels", "sms"], ["channels", "push"]]);
    expect((await changesOf()).length).toBe(mode === "uncontrolled" ? 4 : 0);
  });
}

test("CHECKBOX-GROUP-001 the array keeps acceptance order while FormData keeps DOM order", async () => {
  await mountG(inForm(grp()));
  await ready();
  await space("push");
  await space("email");
  expect((await read()).value).toEqual(["push", "email"]);
  expect(await formData()).toEqual([["channels", "email"], ["channels", "push"]]);
});

test("CHECKBOX-GROUP-001 items with different names submit under their own names", async () => {
  await mountG(inForm(grp({ names: { sms: "b" }, name: "a" })));
  await ready();
  for (const v of ["email", "sms", "push"]) await space(v);
  expect(await formData()).toEqual([["a", "email"], ["b", "sms"], ["a", "push"]]);
});

test("CHECKBOX-GROUP-001 checked attributes are adopted silently at attach", async () => {
  await mountG(inForm(grp({ attrs: { sms: "checked" } })));
  await ready();
  const s = await read();
  expect(s.value).toEqual(["sms"]);
  expect(s.checked).toEqual(["sms"]);
  expect(await tokens()).not.toContain("empty");
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-GROUP-001 defaultValue overrides checked attributes", async () => {
  await mountG(inForm(grp({ attrs: { sms: "checked" } })), { all: { options: { defaultValue: ["email", "push"] } } });
  await ready();
  expect((await read()).checked).toEqual(["email", "push"]);
  expect(await formData()).toEqual([["channels", "email"], ["channels", "push"]]);
});

test("CHECKBOX-GROUP-001 an empty group submits nothing", async () => {
  await mountG(inForm(grp()));
  await ready();
  expect(await formData()).toEqual([]);
  expect((await read()).value).toEqual([]);
  expect(await tokens()).toContain("empty");
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-002 required
// ---------------------------------------------------------------------------

const REQUIRED = { host: "required" };

test("CHECKBOX-GROUP-002 a required group with nothing selected blocks submission", async () => {
  await mountG(inForm(grp(REQUIRED)));
  await ready();
  await submit();
  expect(await submitted()).toEqual([]);
  const info = await page().evaluate(() => {
    const f = document.getElementById("f");
    const first = f.querySelector("input[value=email]");
    return { valid: f.checkValidity(), missing: first.validity.valueMissing, active: document.activeElement?.value };
  });
  expect(info).toEqual({ valid: false, missing: true, active: "email" });
  const v = await host("g").evaluate((el) => el.validation());
  expect(v.isInvalid).toBe(true);
  expect((await errorOf()).text.length).toBeGreaterThan(0);
});

for (const pick of ["email", "sms", "push"]) {
  test(`CHECKBOX-GROUP-002 selecting only ${pick} satisfies required`, async () => {
    await mountG(inForm(grp(REQUIRED)));
    await ready();
    await space(pick);
    await submit();
    expect(await submitted()).toEqual([[["channels", pick], ["intent", "save"]]]);
    expect(await checkedOf()).toEqual([pick]);
  });
}

test("CHECKBOX-GROUP-002 deselecting the last value makes the group invalid again", async () => {
  await mountG(inForm(grp(REQUIRED)));
  await ready();
  await space("email");
  await space("email");
  await submit();
  expect(await submitted()).toEqual([]);
  expect((await errorOf()).hidden).toBe(false);
});

test("CHECKBOX-GROUP-002 required is written natively on one item and in ARIA on all while empty", async () => {
  await mountG(inForm(grp(REQUIRED)));
  await ready();
  let s = await read();
  expect(s.required).toEqual([true, false, false]);
  expect(s.ariaRequired).toEqual(["true", "true", "true"]);
  await space("email");
  s = await read();
  expect(s.required).toEqual([false, false, false]);
  expect(s.ariaRequired).toEqual([null, null, null]);
  await space("email");
  s = await read();
  expect(s.required).toEqual([true, false, false]);
  expect(s.ariaRequired).toEqual(["true", "true", "true"]);
});

test("CHECKBOX-GROUP-002 aria behaviour reports required to assistive technology only", async () => {
  await mountG(inForm(grp({ host: 'required validation-behavior="aria"' })));
  await ready();
  const s = await read();
  expect(s.required).toEqual([false, false, false]);
  expect(s.ariaRequired).toEqual(["true", "true", "true"]);
  await submit();
  expect(await submitted()).toHaveLength(1);
  expect((await errorOf()).hidden).toBe(true);
});

test("CHECKBOX-GROUP-002 the required carrier is the first enabled item", async () => {
  await mountG(inForm(grp({ ...REQUIRED, attrs: { email: "disabled" } })));
  await ready();
  expect((await read()).required).toEqual([false, true, false]);
  await item("email").evaluate((el) => el.removeAttribute("disabled"));
  await host("g").evaluate((el) => el.refresh());
  expect((await read()).required).toEqual([true, false, false]);
});

test("CHECKBOX-GROUP-002 a required group whose items are all disabled does not block", async () => {
  await mountG(inForm(grp({ host: "required disabled" })));
  await ready();
  const s = await read();
  expect(s.required).toEqual([false, false, false]);
  await submit();
  expect(await submitted()).toHaveLength(1);
  expect((await errorOf()).hidden).toBe(true);
});

test("CHECKBOX-GROUP-002 the required message is the engine's own", async () => {
  await mountG(inForm(grp(REQUIRED)));
  await ready();
  await submit();
  const { message, probe } = await page().evaluate(() => {
    const p = document.createElement("input");
    p.type = "checkbox";
    p.required = true;
    return { message: document.querySelector("#g").validation().validationErrors[0], probe: p.validationMessage };
  });
  expect(message.length).toBeGreaterThan(0);
  expect(message).toBe(probe);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-003 keyboard
// ---------------------------------------------------------------------------

const SENTINELS = (html) => `<button id="before">before</button>${html}<button id="after">after</button>`;

test("CHECKBOX-GROUP-003 Tab and Shift+Tab visit every enabled item in order", async () => {
  await mountG(SENTINELS(grp()));
  await ready();
  await page().locator("#before").focus();
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await page().keyboard.press(tabKey());
    seen.push(await activeValue());
  }
  expect(seen).toEqual(["email", "sms", "push"]);
  for (let i = 0; i < 2; i++) {
    await page().keyboard.press(`Shift+${tabKey()}`);
    seen.push(await activeValue());
  }
  expect(seen.slice(3)).toEqual(["sms", "email"]);
  expect(await nativeOf()).toEqual([]);
});

for (const mode of ["uncontrolled", "controlled"]) {
  test(`CHECKBOX-GROUP-003 Space toggles only the focused item (${mode})`, async () => {
    await mountG(grp(), { all: mode === "controlled" ? { policy: "accept", options: { value: [] } } : {} });
    await ready();
    await space("sms");
    expect(await checkedOf()).toEqual(["sms"]);
    await page().keyboard.press("Space");
    expect(await checkedOf()).toEqual([]);
    expect(await requestsOf()).toEqual(["request:input:sms:sms:true", "request:input::sms:false"]);
  });
}

test("CHECKBOX-GROUP-003 arrow keys neither move focus nor change the value", async () => {
  await mountG(grp());
  await ready();
  await item("email").focus();
  for (const key of ["ArrowDown", "ArrowRight", "Home", "End"]) await page().keyboard.press(key);
  expect(await activeValue()).toBe("email");
  expect((await read()).value).toEqual([]);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-GROUP-003 Enter does not toggle an item", async () => {
  await mountG(grp());
  await ready();
  await item("email").focus();
  await page().keyboard.press("Enter");
  expect(await requestsOf()).toEqual([]);
  expect(await nativeOf()).toEqual([]);
  expect(await checkedOf()).toEqual([]);
});

test("CHECKBOX-GROUP-003 a disabled item is skipped by Tab", async () => {
  await mountG(SENTINELS(grp({ attrs: { sms: "disabled" } })));
  await ready();
  await page().locator("#before").focus();
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await page().keyboard.press(tabKey());
    seen.push(await activeValue());
  }
  expect(seen).toEqual(["email", "push"]);
  await page().keyboard.press("Space");
  expect(await checkedOf()).toEqual(["push"]);
});

test("CHECKBOX-GROUP-003 a read-only group stays in the tab order", async () => {
  await mountG(SENTINELS(grp({ host: "readonly" })));
  await ready();
  await page().locator("#before").focus();
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await page().keyboard.press(tabKey());
    seen.push(await activeValue());
    await page().keyboard.press("Space");
  }
  expect(seen).toEqual(["email", "sms", "push"]);
  expect(await checkedOf()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-004 disabled and read-only
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-004 a disabled group is inert, unsubmitted and keeps its value", async () => {
  await mountG(inForm(grp({ host: "disabled" })), { all: { options: { disabled: true, value: ["email"] } } });
  await ready();
  const s = await read();
  expect(s.disabled).toEqual([true, true, true]);
  expect(s.ariaDisabled).toBe("true");
  expect(await tokens()).toContain("disabled");
  expect(s.value).toEqual(["email"]);
  await labelOf("sms").evaluate((el) => el.click());
  expect(await requestsOf()).toEqual([]);
  await item("email").focus().catch(() => undefined);
  expect(await activeValue()).not.toBe("email");
  expect(await formData()).toEqual([]);
});

test("CHECKBOX-GROUP-004 group disabled never removes an item's own disabled", async () => {
  await mountG(grp({ attrs: { sms: "disabled" } }));
  await ready();
  await setOptions("g", "({disabled: true})");
  expect((await read()).disabled).toEqual([true, true, true]);
  await setOptions("g", "({})");
  expect((await read()).disabled).toEqual([false, true, false]);
});

test("CHECKBOX-GROUP-004 a disabled item is excluded from FormData but kept in the value", async () => {
  await mountG(inForm(grp({ attrs: { sms: "disabled" } })), { all: { policy: "accept", options: { value: ["email", "sms"] } } });
  await ready();
  expect(await formData()).toEqual([["channels", "email"]]);
  expect((await read()).value).toEqual(["email", "sms"]);
  await space("email");
  expect((await requestsOf())[0]).toBe("request:input:sms:email:false");
  expect((await read()).value).toEqual(["sms"]);
});

for (const path of ["pointer on the label", "Space"]) {
  test(`CHECKBOX-GROUP-004 a read-only group cannot be changed by ${path === "Space" ? "Space" : "pointer"}`, async () => {
    await mountG(inForm(grp({ host: "readonly" })), { all: { options: { readOnly: true, defaultValue: ["email"] } } });
    await ready();
    await activate(path, "sms");
    expect(await requestsOf()).toEqual([]);
    expect(await nativeOf()).not.toContain(expect.stringMatching(/^input:/));
    expect(await checkedOf()).toEqual(["email"]);
    const s = await read();
    expect(s.readonly).toEqual(["true", "true", "true"]);
    expect(await tokens()).toContain("readonly");
    expect(await formData()).toEqual([["channels", "email"]]);
    await item("sms").focus();
    expect(await activeValue()).toBe("sms");
  });
}

test("CHECKBOX-GROUP-004 read-only and a disabled item combine", async () => {
  await mountG(inForm(grp({ host: "readonly", attrs: { sms: "disabled checked" } })));
  await ready();
  await space("email");
  expect(await checkedOf()).toEqual(["sms"]);
  expect(await formData()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-GROUP-004 a programmatic click on a read-only item is refused", async () => {
  await mountG(grp({ host: "readonly" }));
  await ready();
  await item("sms").evaluate((el) => el.click());
  expect(await requestsOf()).toEqual([]);
  expect((await nativeOf()).filter((e) => e.startsWith("input:"))).toEqual([]);
  expect(await checkedOf()).toEqual([]);
});

test("CHECKBOX-GROUP-004 a disabled ancestor fieldset disables the items", async () => {
  await mountG(inForm(`<fieldset id="outer" disabled><legend>x</legend>${grp({ attrs: { email: "checked" } })}</fieldset>`));
  await ready();
  expect(await formData()).toEqual([]);
  expect(await tokens()).toContain("disabled");
  await item("sms").focus().catch(() => undefined);
  expect(await activeValue()).not.toBe("sms");
  await page().evaluate(() => document.getElementById("outer").removeAttribute("disabled"));
  await host("g").evaluate((el) => el.refresh());
  expect(await formData()).toEqual([["channels", "email"]]);
  expect(await tokens()).not.toContain("disabled");
  await space("sms");
  expect(await checkedOf()).toEqual(["email", "sms"]);
});

test("CHECKBOX-GROUP-004 the first legend of a disabled fieldset stays enabled", async () => {
  await mountG(inForm(`<fieldset disabled><legend>${grp({ surface: "root" })}</legend></fieldset>`));
  await ready();
  await space("sms");
  expect(await checkedOf()).toEqual(["sms"]);
  expect(await formData()).toEqual([["channels", "sms"]]);
});

test("CHECKBOX-GROUP-004 the disabled attribute toggles the group", async () => {
  await mountG(grp(), { all: { options: { value: ["push"], policy: "accept" } } });
  await ready();
  await host("g").evaluate((el) => el.setAttribute("disabled", ""));
  await expect.poll(async () => (await read()).disabled).toEqual([true, true, true]);
  expect((await read()).value).toEqual(["push"]);
  expect(await tokens()).toContain("disabled");
  await host("g").evaluate((el) => el.removeAttribute("disabled"));
  await expect.poll(async () => (await read()).disabled).toEqual([false, false, false]);
  expect(await tokens()).not.toContain("disabled");
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-005 dynamic items
// ---------------------------------------------------------------------------

const remove = (value) => item(value).evaluate((el) => el.closest("label").remove());
const insertItem = (value, attrs = "") =>
  host("g").evaluate(
    (el, { value, attrs }) => {
      const label = document.createElement("label");
      label.innerHTML = `<input data-ui-part="item" type="checkbox" name="channels" value="${value}" ${attrs}> ${value}`;
      el.querySelector("fieldset").append(label);
    },
    { value, attrs },
  );
const refresh = () => host("g").evaluate((el) => el.refresh());

for (const mode of ["uncontrolled", "controlled"]) {
  test(`CHECKBOX-GROUP-005 a removed selected item keeps its value and returns checked (${mode})`, async () => {
    await mountG(inForm(grp()), { all: { options: mode === "controlled" ? { value: ["email", "sms"] } : { defaultValue: ["email", "sms"] } } });
    await ready();
    const saved = await item("sms").evaluate((el) => {
      window.__saved = el.closest("label");
      return true;
    });
    expect(saved).toBe(true);
    await remove("sms");
    await refresh();
    expect((await read()).value).toEqual(["email", "sms"]);
    expect(await requestsOf()).toEqual([]);
    expect(await formData()).toEqual([["channels", "email"]]);
    await host("g").evaluate((el) => el.querySelector("fieldset").append(window.__saved));
    await refresh();
    expect(await checkedOf()).toEqual(["email", "sms"]);
    expect(await formData()).toEqual([["channels", "email"], ["channels", "sms"]]);
    await page().evaluate(() => delete window.__saved);
  });
}

test("CHECKBOX-GROUP-005 inserting and removing unselected items changes no value", async () => {
  await mountG(grp(), { all: { options: { defaultValue: ["email"] } } });
  await ready();
  await remove("push");
  await insertItem("fax");
  await refresh();
  expect((await read()).value).toEqual(["email"]);
  expect(await requestsOf()).toEqual([]);
  expect(await changesOf()).toEqual([]);
  expect(await checkedOf()).toEqual(["email"]);
  await space("fax");
  expect((await read()).value).toEqual(["email", "fax"]);
});

test("CHECKBOX-GROUP-005 a newly inserted checked item is adopted silently when uncontrolled", async () => {
  await mountG(grp());
  await ready();
  await insertItem("fax", "checked");
  await refresh();
  expect((await read()).value).toEqual(["fax"]);
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-GROUP-005 a controlled group overrides a newly inserted item's checkedness", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] } } });
  await ready();
  await insertItem("fax", "checked");
  await refresh();
  expect((await read()).value).toEqual(["email"]);
  expect(await checkedOf()).toEqual(["email"]);
});

test("CHECKBOX-GROUP-005 a controlled value without a matching item is preserved", async () => {
  await mountG(inForm(grp()), { all: { policy: "accept", options: { value: ["email", "fax"] } } });
  await ready();
  expect((await read()).value).toEqual(["email", "fax"]);
  expect(await formData()).toEqual([["channels", "email"]]);
  await space("sms");
  expect((await requestsOf())[0]).toBe("request:input:email,fax,sms:sms:true");
  await insertItem("fax");
  await refresh();
  // The accepted value still names "fax"; once an item with that value exists it is checked and submitted.
  expect((await read()).value).toEqual(["email", "fax", "sms"]);
  expect(await checkedOf()).toEqual(["email", "sms", "fax"]);
  expect(await formData()).toEqual([["channels", "email"], ["channels", "sms"], ["channels", "fax"]]);
});

test("CHECKBOX-GROUP-005 a duplicate item value is reported and recovers", async () => {
  await mountG(grp(), { all: { options: { defaultValue: ["sms"] } } });
  await ready();
  await insertItem("sms");
  await expect(host("g")).toHaveAttribute("data-ui-ready", "false");
  expect((await errorsMatching(/Duplicate checkbox group item value "sms"/)).length).toBeGreaterThan(0);
  await host("g").evaluate((el) => el.querySelector("fieldset").lastElementChild.remove());
  await ready();
  expect((await read()).value).toEqual(["sms"]);
});

test("CHECKBOX-GROUP-005 reordering items keeps checkedness by value", async () => {
  await mountG(grp(), { all: { options: { defaultValue: ["sms"] } } });
  await ready();
  await host("g").evaluate((el) => {
    const fs = el.querySelector("fieldset");
    for (const label of [...fs.querySelectorAll("label")].reverse()) fs.append(label);
  });
  await refresh();
  expect(await checkedOf()).toEqual(["sms"]);
  expect(await host("g").evaluate((el) => el.items.map((i) => i.value))).toEqual(["push", "sms", "email"]);
  expect(await requestsOf()).toEqual([]);
});

test("CHECKBOX-GROUP-005 removing the focused item leaves the group usable", async () => {
  await mountG(grp());
  await ready();
  await item("sms").focus();
  await remove("sms");
  await refresh();
  expect(await page().evaluate(() => document.activeElement === document.body || !document.getElementById("g").contains(document.activeElement) || document.activeElement.isConnected)).toBe(true);
  await space("email");
  expect((await read()).value).toEqual(["email"]);
});

test("CHECKBOX-GROUP-005 a group may lose and regain all its items", async () => {
  await mountG(grp({ host: "required" }), { all: { options: { defaultValue: ["email"] } } });
  await ready();
  for (const v of ["email", "sms", "push"]) await remove(v);
  await refresh();
  expect((await read()).value).toEqual(["email"]);
  await insertItem("email");
  await insertItem("sms");
  await refresh();
  expect(await checkedOf()).toEqual(["email"]);
  await space("sms");
  expect((await read()).value).toEqual(["email", "sms"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-006 labelling, descriptions and errors
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-006 group and item descriptions coexist", async () => {
  await mountG(
    `<span id="smsnote">Standard rates apply.</span>${grp({ description: "Pick the ways we may contact you.", attrs: { sms: 'aria-describedby="smsnote"' } })}`,
  );
  await ready();
  await expect(page().getByRole("group", { name: "Channels" })).toHaveCount(1);
  await expect(page().getByRole("group", { name: "Channels" })).toHaveAccessibleDescription("Pick the ways we may contact you.");
  await expect(page().getByRole("checkbox", { name: "SMS" })).toHaveAccessibleDescription("Standard rates apply.");
  await expect(page().getByRole("checkbox", { name: "Email" })).toHaveCount(1);
  expect((await read()).describedby).toContain("g-help");
  expect(await item("sms").getAttribute("aria-describedby")).toBe("smsnote");
});

test("CHECKBOX-GROUP-006 an invalid group message does not change item names", async () => {
  await mountG(inForm(grp({ host: "required", description: "Help" })));
  await ready();
  await submit();
  const s = await read();
  expect(s.invalid).toBe("true");
  expect(s.describedby).toContain("g-error");
  expect(await host("g").evaluate((el) => el.items.map((i) => i.getAttribute("aria-invalid")))).toEqual([null, null, null]);
  expect(await host("g").evaluate((el) => el.items.map((i) => i.getAttribute("aria-describedby")))).toEqual([null, null, null]);
  for (const [v, t] of ITEMS) await expect(page().getByRole("checkbox", { name: t })).toHaveCount(1);
});

test("CHECKBOX-GROUP-006 aria validation reports live and clears", async () => {
  await mountG(grp({ host: 'validation-behavior="aria"' }), { all: { options: { validate: "noSms" } } });
  await ready();
  await space("sms");
  expect((await errorOf()).hidden).toBe(false);
  expect((await errorOf()).text).toBe("No SMS.");
  await space("sms");
  expect((await errorOf()).hidden).toBe(true);
  expect((await read()).invalid).toBeNull();
});

test("CHECKBOX-GROUP-006 host aria-describedby tokens survive", async () => {
  await mountG(inForm(grp({ host: "required", description: "Help" }).replace("<fieldset>", '<fieldset aria-describedby="host-note">')) + '<span id="host-note">note</span>');
  await ready();
  const tokensNow = async () => (await read()).describedby.split(" ");
  expect(await tokensNow()).toEqual(expect.arrayContaining(["host-note", "g-help"]));
  await submit();
  expect((await tokensNow())[0]).toBe("host-note");
  expect(await tokensNow()).toContain("g-error");
  await space("email");
  expect(await tokensNow()).toEqual(expect.arrayContaining(["host-note"]));
  expect(await tokensNow()).not.toContain("g-error");
});

for (const surface of ["fieldset", "root", "marked"]) {
  test(`CHECKBOX-GROUP-006 the ${surface} surface is the group`, async () => {
    await mountG(grp({ surface }));
    await ready();
    await expect(page().getByRole("group", { name: "Channels" })).toHaveCount(1);
    await expect(page().getByRole("group")).toHaveCount(1);
    const role = await host("g").evaluate((el) => ({ root: el.getAttribute("role"), roles: el.querySelectorAll("[role]").length }));
    expect(role.root).toBe(surface === "root" ? "group" : null);
  });
}

test("CHECKBOX-GROUP-006 a cleared error hides its part", async () => {
  await mountG(inForm(grp({ host: "required" })));
  await ready();
  await submit();
  expect((await errorOf()).hidden).toBe(false);
  await space("email");
  const e = await errorOf();
  expect(e.hidden).toBe(true);
  expect(e.text).toBe("");
  expect((await read()).describedby ?? "").not.toContain("g-error");
});

test("CHECKBOX-GROUP-006 a host aria-label names the group", async () => {
  await mountG(`<ui-checkbox-group id="g"><div data-ui-part="group" aria-label="Host name">${items()}</div></ui-checkbox-group>`);
  await ready();
  await expect(page().getByRole("group", { name: "Host name" })).toHaveCount(1);
  expect((await read()).labelledby).toBeNull();
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-007 reset
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-007 reset restores the markup defaults and notifies once", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })));
  await ready();
  await space("sms");
  expect(await tokens()).toContain("dirty");
  await clearLog();
  await reset();
  await expect.poll(() => checkedOf()).toEqual(["email"]);
  expect((await read()).value).toEqual(["email"]);
  expect(await changesOf()).toEqual(["value-change:reset:email"]);
  expect(await requestsOf()).toEqual([]);
  expect(await tokens()).not.toContain("dirty");
});

test("CHECKBOX-GROUP-007 reset restores defaultValue rather than the attributes", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })), { all: { options: { defaultValue: ["push"] } } });
  await ready();
  await space("sms");
  await clearLog();
  await reset();
  await expect.poll(() => checkedOf()).toEqual(["push"]);
  expect((await read()).value).toEqual(["push"]);
  expect(await changesOf()).toEqual(["value-change:reset:push"]);
});

test("CHECKBOX-GROUP-007 reset clears server errors", async () => {
  await mountG(inUiForm(grp()), { form: { validationErrors: { channels: "Pick another" } } });
  await ready();
  expect((await errorOf()).text).toBe("Pick another");
  await reset();
  await expect.poll(async () => (await errorOf()).hidden).toBe(true);
  expect((await read()).invalid).toBeNull();
});

test("CHECKBOX-GROUP-007 reset clears a validation error", async () => {
  await mountG(inForm(grp({ host: "required" })));
  await ready();
  await submit();
  expect((await errorOf()).hidden).toBe(false);
  await reset();
  await expect.poll(async () => (await errorOf()).hidden).toBe(true);
  expect(await tokens()).not.toContain("invalid");
  expect(await tokens()).not.toContain("touched");
});

test("CHECKBOX-GROUP-007 a refused controlled reset leaves the accepted value", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })), { all: { options: { value: ["email", "sms"] } } });
  await ready();
  await reset();
  await expect.poll(async () => (await requestsOf()).length).toBe(1);
  expect((await requestsOf())[0]).toBe("request:reset:email::");
  await expect.poll(() => checkedOf()).toEqual(["email", "sms"]);
  expect((await read()).value).toEqual(["email", "sms"]);
  expect(await changesOf()).toEqual([]);
});

test("CHECKBOX-GROUP-007 an accepted controlled reset applies the baseline", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })), { all: { policy: "accept", options: { value: ["email", "sms"] } } });
  await ready();
  await reset();
  await expect.poll(() => checkedOf()).toEqual(["email"]);
  expect((await read()).value).toEqual(["email"]);
  expect(await changesOf()).toEqual([]);
});

test("CHECKBOX-GROUP-007 a late accepted controlled reset applies once", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })), { all: { policy: "hold", options: { value: ["email", "sms"] } } });
  await ready();
  await reset();
  await expect.poll(async () => (await requestsOf()).length).toBe(1);
  expect(await checkedOf()).toEqual(["email", "sms"]);
  const held = await host("g").evaluate((el) => el.__held[0]);
  await setOptions("g", `({value: ${JSON.stringify(held)}})`);
  expect(await checkedOf()).toEqual(["email"]);
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-GROUP-007 a cancelled reset does nothing", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })));
  await ready();
  await space("sms");
  await page().evaluate(() => document.getElementById("f").addEventListener("reset", (e) => e.preventDefault()));
  await clearLog();
  await reset();
  expect(await checkedOf()).toEqual(["email", "sms"]);
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-GROUP-007 a reset at the baseline raises nothing", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })));
  await ready();
  await reset();
  expect(await logOf()).toEqual([]);
  expect((await read()).value).toEqual(["email"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-008 initialisation, names and upgrade
// ---------------------------------------------------------------------------

for (const surface of ["fieldset", "root", "marked"]) {
  test(`CHECKBOX-GROUP-008 ${surface} markup initialises with names and state`, async () => {
    await mountG(grp({ surface, description: "Help" }), { all: { options: { defaultValue: ["sms"] } } });
    await ready();
    await expect(page().getByRole("group", { name: "Channels" })).toHaveCount(1);
    for (const [, text] of ITEMS) await expect(page().getByRole("checkbox", { name: text })).toHaveCount(1);
    await expect(page().getByRole("checkbox", { name: "SMS" })).toBeChecked();
    const s = await read();
    expect(s.root).toBe("checkbox-group");
    expect(await host("g").evaluate((el) => el.items.map((i) => i.getAttribute("aria-checked")))).toEqual([null, null, null]);
    expect(await page().evaluate(() => document.querySelectorAll("#g [style]").length)).toBe(0);
  });
}

test("CHECKBOX-GROUP-008 options assigned before upgrade are recovered", async () => {
  await suite.mount(
    `<ui-cg-upgrade id="g"><fieldset><legend data-ui-part="label">U</legend>${items()}</fieldset><span data-ui-part="error" hidden></span></ui-cg-upgrade>`,
    (fixture) =>
      fixture.evaluate((root) => {
        root.querySelector("ui-cg-upgrade").options = { value: ["sms"], disabled: true };
      }),
  );
  await page().evaluate(async (url) => {
    const { UiCheckboxGroupElement } = await import(url);
    customElements.define("ui-cg-upgrade", class extends UiCheckboxGroupElement {});
  }, new URL("/build/elements/checkbox-group.js", page().url()).href);
  await ready();
  const s = await read();
  expect(s.value).toEqual(["sms"]);
  expect(s.checked).toEqual(["sms"]);
  expect(s.disabled).toEqual([true, true, true]);
});

const ATTRIBUTE_CASES = {
  disabled: { markup: "disabled", probe: (s) => s.disabled, on: [true, true, true], off: [false, false, false] },
  readonly: { markup: "readonly", probe: (s) => s.readonly, on: ["true", "true", "true"], off: [null, null, null] },
  required: { markup: "required", probe: (s) => s.ariaRequired, on: ["true", "true", "true"], off: [null, null, null] },
  "validation-behavior": { markup: 'required validation-behavior="aria"', probe: (s) => s.required, on: [false, false, false], off: [true, false, false] },
};
for (const [name, { markup, probe, on, off }] of Object.entries(ATTRIBUTE_CASES)) {
  test(`CHECKBOX-GROUP-008 the ${name} attribute maps to its option`, async () => {
    await mountG(inForm(grp({ host: markup })));
    await ready();
    expect(probe(await read())).toEqual(on);
    await host("g").evaluate((el, n) => el.removeAttribute(n), name);
    await expect.poll(async () => probe(await read())).toEqual(off);
  });
}

test("CHECKBOX-GROUP-008 an empty group is ready and accepts items later", async () => {
  await mountG('<ui-checkbox-group id="g"><fieldset><legend data-ui-part="label">Empty</legend></fieldset></ui-checkbox-group>');
  await ready();
  expect((await read()).value).toEqual([]);
  await insertItem("email");
  await refresh();
  await space("email");
  expect((await read()).value).toEqual(["email"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-009 options replacement and refresh
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-009 replacing the options reverts every omitted field", async () => {
  await mountG(grp({ attrs: { push: "disabled" } }), { all: { options: { disabled: true, readOnly: true, required: true, validate: "email" } } });
  await ready();
  await setOptions("g", "({})");
  const s = await read();
  expect(s.disabled).toEqual([false, false, true]);
  expect(s.readonly).toEqual([null, null, null]);
  expect(s.ariaRequired).toEqual([null, null, null]);
  expect(s.ariaDisabled).toBeNull();
  expect(await tokens()).toEqual(["empty"]);
  expect((await errorOf()).hidden).toBe(true);
});

test("CHECKBOX-GROUP-009 a replaced validator is never called again", async () => {
  await mountG(grp(), { all: { options: { validate: "record" } } });
  await ready();
  await space("email");
  const before = await host("g").evaluate((el) => el.__seen.length);
  expect(before).toBeGreaterThan(0);
  await setOptions("g", "({validate: (v) => true})");
  await space("sms");
  expect(await host("g").evaluate((el) => el.__seen.length)).toBe(before);
});

test("CHECKBOX-GROUP-009 replacing label, description and error parts is reconciled", async () => {
  await mountG(inForm(grp({ host: "required", description: "Old help" })));
  await ready();
  await host("g").evaluate((el) => {
    el.querySelector("[data-ui-part=description]").remove();
    el.querySelector("[data-ui-part=error]").remove();
    el.querySelector("legend").remove();
    const fs = el.querySelector("fieldset");
    fs.insertAdjacentHTML("afterbegin", '<legend data-ui-part="label" id="nl">New</legend>');
    el.insertAdjacentHTML("beforeend", '<span data-ui-part="description" id="nd">New help</span><span data-ui-part="error" id="ne" hidden></span>');
  });
  await refresh();
  await submit();
  const s = await read();
  expect(s.describedby).toContain("nd");
  expect(s.describedby).toContain("ne");
  expect(s.describedby).not.toContain("g-help");
  expect(s.labelledby).toBe("nl");
});

test("CHECKBOX-GROUP-009 nested components are excluded from the outer group", async () => {
  await mountG(grp({ extra: `<div id="inner-wrap">${grp({ id: "inner", error: false }).replace(/channels/g, "inner")}</div><ui-checkbox id="solo"><label data-ui-part="label"><input type="checkbox" data-ui-part="input" name="solo" value="x"> Solo</label></ui-checkbox>` }));
  await ready("g");
  await ready("inner");
  expect(await host("g").evaluate((el) => el.items.map((i) => i.value))).toEqual(["email", "sms", "push"]);
  await setOptions("g", "({disabled: true})");
  expect(await page().evaluate(() => [...document.querySelectorAll("#inner input, #solo input")].map((i) => i.disabled))).toEqual([false, false, false, false]);
});

test("CHECKBOX-GROUP-009 an options update raises no request and a click raises one", async () => {
  await mountG(grp());
  await ready();
  await setOptions("g", "({defaultValue: ['push']})");
  expect(await requestsOf()).toEqual([]);
  await space("email");
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-GROUP-009 replacing the surface reattaches and keeps the value", async () => {
  await mountG(grp());
  await ready();
  await space("sms");
  await host("g").evaluate((el) => {
    const old = el.querySelector("fieldset");
    const replacement = document.createElement("fieldset");
    replacement.innerHTML = old.innerHTML;
    old.replaceWith(replacement);
  });
  await ready();
  await expect.poll(async () => (await read()).value).toEqual(["sms"]);
  expect(await checkedOf()).toEqual(["sms"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-010 controlled channel
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-010 a rejected request leaves DOM, value and FormData unchanged", async () => {
  await mountG(inForm(grp()), { all: { options: { value: ["email"] } } });
  await ready();
  await space("sms");
  expect(await requestsOf()).toEqual(["request:input:email,sms:sms:true"]);
  expect(await checkedOf()).toEqual(["email"]);
  expect((await read()).value).toEqual(["email"]);
  expect(await formData()).toEqual([["channels", "email"]]);
  expect(await changesOf()).toEqual([]);
});

test("CHECKBOX-GROUP-010 a synchronously accepted request applies", async () => {
  await mountG(inForm(grp()), { all: { policy: "accept", options: { value: ["email"] } } });
  await ready();
  await space("push");
  expect(await checkedOf()).toEqual(["email", "push"]);
  expect((await read()).value).toEqual(["email", "push"]);
  expect(await formData()).toEqual([["channels", "email"], ["channels", "push"]]);
  expect(await changesOf()).toEqual([]);
});

test("CHECKBOX-GROUP-010 the host may accept a different array", async () => {
  await mountG(inForm(grp()), { all: { policy: "other", options: { value: [] } } });
  await ready();
  await space("sms");
  expect(await checkedOf()).toEqual(["push"]);
  expect((await read()).value).toEqual(["push"]);
});

test("CHECKBOX-GROUP-010 an external replacement emits no request", async () => {
  await mountG(inForm(grp()), { all: { options: { value: ["email"] } } });
  await ready();
  await setOptions("g", "({value: ['email','push']})");
  expect(await checkedOf()).toEqual(["email", "push"]);
  expect(await logOf()).toEqual([]);
  expect(await tokens()).toEqual(expect.arrayContaining(["dirty"]));
  await setOptions("g", "({value: []})");
  expect(await tokens()).toContain("empty");
});

test("CHECKBOX-GROUP-010 an empty array is a controlled value", async () => {
  await mountG(grp(), { all: { options: { value: [] } } });
  await ready();
  await space("sms");
  expect(await requestsOf()).toHaveLength(1);
  expect(await checkedOf()).toEqual([]);
  await setOptions("g", "({value: ['email']})");
  expect(await checkedOf()).toEqual(["email"]);
});

test("CHECKBOX-GROUP-010 the control mode cannot change", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] } } });
  await ready();
  const threw = await host("g").evaluate((el) => {
    try {
      el.options = { defaultValue: ["sms"] };
      return false;
    } catch (error) {
      return error instanceof TypeError || error.name;
    }
  });
  expect(threw).toBeTruthy();
  expect((await read()).value).toEqual(["email"]);
  await ready();
  await mountG(dir());
  await direct("#d", "{}");
  try {
    const msg = await page().evaluate(() => {
      try {
        window.__h.update({ value: ["a"] });
        return null;
      } catch (e) {
        return e.name;
      }
    });
    expect(msg).toBe("TypeError");
  } finally {
    await destroyDirect();
  }
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-011 lifecycle and races
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-011 a late acceptance after removal does nothing", async () => {
  await mountG(inForm(grp()), { all: { policy: "hold", options: { value: ["email"] } } });
  await ready();
  await space("sms");
  const held = await host("g").evaluate((el) => {
    window.__old = el;
    return el.__held[0];
  });
  await mountG(inForm(grp()), { all: { options: { value: ["email"] } } });
  await ready();
  await page().evaluate((v) => {
    window.__old.options = { ...window.__old.options, value: v };
  }, held);
  expect(await checkedOf()).toEqual(["email"]);
  expect(await logOf()).toEqual([]);
  expect(await page().evaluate(() => window.__old.isConnected)).toBe(false);
  await page().evaluate(() => delete window.__old);
});

test("CHECKBOX-GROUP-011 an uncontrolled value survives reconnect", async () => {
  await mountG(grp(), { all: { options: { defaultValue: ["email"] } } });
  await ready();
  await space("sms");
  await page().evaluate(() => {
    const el = document.getElementById("g");
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await ready();
  await expect.poll(async () => (await read()).value).toEqual(["email", "sms"]);
  expect(await checkedOf()).toEqual(["email", "sms"]);
  await clearLog();
  await space("push");
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-GROUP-011 a controlled value is reapplied on reconnect", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] } } });
  await ready();
  await page().evaluate(() => {
    const el = document.getElementById("g");
    const parent = el.parentNode;
    el.remove();
    el.options = { value: ["push"] };
    parent.append(el);
  });
  await ready();
  await expect.poll(() => checkedOf()).toEqual(["push"]);
});

test("CHECKBOX-GROUP-011 an old item reference cannot affect a new instance", async () => {
  await mountG(grp());
  await ready();
  await page().evaluate(() => {
    window.__oldItem = document.querySelector("#g input[value=sms]");
  });
  await mountG(grp());
  await ready();
  await page().evaluate(() => window.__oldItem.click());
  expect(await requestsOf()).toEqual([]);
  expect((await read()).value).toEqual([]);
  await page().evaluate(() => delete window.__oldItem);
});

test("CHECKBOX-GROUP-011 a pending reset sample is dropped on removal", async () => {
  await mountG(inForm(grp({ attrs: { email: "checked" } })), { all: { options: { value: ["email", "sms"] } } });
  await ready();
  await page().evaluate(() => {
    window.__g = document.getElementById("g");
    document.getElementById("f").reset();
    window.__g.remove();
  });
  await nextTask();
  await nextTask();
  expect(await page().evaluate(() => window.__g.__log.length)).toBe(0);
  await page().evaluate(() => delete window.__g);
});

test("CHECKBOX-GROUP-011 destroying inside a request handler is safe", async () => {
  await mountG(dir());
  await direct("#d", "{ onValueRequest: () => { window.__h.destroy(); log.push('req'); } }");
  try {
    await item("sms", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__log)).toEqual(["req"]);
    await item("push", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__log)).toEqual(["req"]);
    await page().evaluate(() => {
      window.__h.destroy();
      window.__h.destroy();
    });
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-011 an update inside a request handler is queued", async () => {
  await mountG(dir());
  await direct("#d", "{ value: ['email'], onValueRequest: (r) => { log.push(r.value.join()); window.__h.update({ value: ['push'] }); } }");
  try {
    await item("sms", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__log)).toEqual(["email,sms"]);
    expect(await page().evaluate(() => window.__h.value)).toEqual(["push"]);
    expect(await checkedOf("d").catch(() => null)).toBe(null);
    expect(await page().evaluate(() => [...document.querySelectorAll("#d input")].filter((i) => i.checked).map((i) => i.value))).toEqual(["push"]);
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-011 an old handle cannot mutate a replacement attachment", async () => {
  await mountG(dir());
  await direct("#d", "{}");
  try {
    const result = await page().evaluate(() => {
      const old = window.__h;
      old.destroy();
      window.__h = window.__cg.attachCheckboxGroup(document.querySelector("#d"), { defaultValue: ["sms"] });
      old.update({ defaultValue: ["push"], disabled: true });
      old.refresh();
      old.focus();
      old.destroy();
      return { value: window.__h.value, disabled: [...document.querySelectorAll("#d input")].map((i) => i.disabled) };
    });
    expect(result).toEqual({ value: ["sms"], disabled: [false, false, false] });
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-011 adoption into another document rebinds", async () => {
  await mountG(`${grp()}<iframe id="other" title="other" src="about:blank"></iframe>`, { all: { options: { defaultValue: ["email"] } } });
  await ready();
  const before = (await readResources(page())).totals.attachments;
  expect(before).toBe(2); // the group and its field
  const adopted = await page().evaluate(() => {
    const target = document.getElementById("other").contentDocument;
    const node = target.adoptNode(document.getElementById("g"));
    target.body.append(node);
    return node.ownerDocument === target;
  });
  expect(adopted).toBe(true);
  await expect
    .poll(() => page().evaluate(() => document.getElementById("other").contentDocument.getElementById("g").getAttribute("data-ui-ready")))
    .toBe("true");
  expect((await readResources(page())).totals.attachments).toBe(before);
  await page().evaluate(() => document.getElementById("other").contentDocument.getElementById("g").remove());
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-012 independence and ownership
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-012 two simultaneous groups are independent", async () => {
  await mountG(inForm(grp({ id: "a", name: "a" }) + grp({ id: "b", name: "b" })));
  await ready("a");
  await ready("b");
  await space("sms", "a");
  expect((await read("a")).value).toEqual(["sms"]);
  expect((await read("b")).value).toEqual([]);
  expect(await logOf("b")).toEqual([]);
  expect(await formData()).toEqual([["a", "sms"]]);
});

test("CHECKBOX-GROUP-012 a nested group keeps its own value and focus", async () => {
  await mountG(grp({ id: "outer", extra: `<div>${grp({ id: "innerg", name: "in", error: false })}</div>` }));
  await ready("outer");
  await ready("innerg");
  await space("sms", "innerg");
  expect((await read("innerg")).value).toEqual(["sms"]);
  expect((await read("outer")).value).toEqual([]);
  expect(await requestsOf("outer")).toEqual([]);
});

test("CHECKBOX-GROUP-012 a ui-checkbox inside the group is not an item", async () => {
  await mountG(
    grp({ extra: '<ui-checkbox id="solo"><label data-ui-part="label"><input type="checkbox" data-ui-part="input" name="solo" value="x"> Solo</label></ui-checkbox>' }),
    { all: { options: { disabled: true } } },
  );
  await ready();
  await expect(host("solo")).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => document.querySelector("#solo input").disabled)).toBe(false);
  expect(await host("g").evaluate((el) => el.items.length)).toBe(3);
});

for (const kind of ["aria-readonly", "role", "disabled"]) {
  test(`CHECKBOX-GROUP-012 destroy keeps a later host change to ${kind}`, async () => {
    await mountG(dir());
    const opts = kind === "role" ? "{}" : "{ readOnly: true, disabled: true }";
    await direct("#d", opts);
    const result = await page().evaluate((k) => {
      const i = document.querySelector("#d input[value=sms]");
      const surface = document.querySelector("#d fieldset");
      if (k === "aria-readonly") i.setAttribute("aria-readonly", "host");
      if (k === "disabled") i.removeAttribute("disabled");
      if (k === "role") {
        document.querySelector("#d").setAttribute("role", "region");
      }
      window.__h.destroy();
      return { ar: i.getAttribute("aria-readonly"), d: i.hasAttribute("disabled"), role: document.querySelector("#d").getAttribute("role"), other: document.querySelector("#d input[value=email]").hasAttribute("disabled") };
    }, kind);
    if (kind === "aria-readonly") expect(result.ar).toBe("host");
    if (kind === "disabled") expect(result.d).toBe(false);
    if (kind === "role") expect(result.role).toBe("region");
    if (kind !== "role") expect(result.other).toBe(false);
    await destroyDirect();
  });
}

test("CHECKBOX-GROUP-012 destroy restores original attributes and never changes checkedness", async () => {
  await mountG(`<div id="d" role="group" aria-label="x">${items({ attrs: { sms: "disabled", push: "checked" } })}</div>`);
  await direct("#d", "{ disabled: true, readOnly: true, required: true, value: ['email'] }");
  const result = await page().evaluate(() => {
    window.__h.destroy();
    const inputs = [...document.querySelectorAll("#d input")];
    return {
      disabled: inputs.map((i) => i.hasAttribute("disabled")),
      extras: inputs.map((i) => [i.getAttribute("aria-readonly"), i.getAttribute("aria-required"), i.hasAttribute("required")]),
      checked: inputs.map((i) => i.checked),
      role: document.querySelector("#d").getAttribute("role"),
      surfaceDisabled: document.querySelector("#d").getAttribute("aria-disabled"),
      state: document.querySelector("#d").getAttribute("data-ui-state"),
    };
  });
  expect(result.disabled).toEqual([false, true, false]);
  expect(result.extras).toEqual([[null, null, false], [null, null, false], [null, null, false]]);
  expect(result.checked).toEqual([true, false, false]);
  expect(result.role).toBe("group");
  expect(result.surfaceDisabled).toBeNull();
  expect(result.state).toBeNull();
  await destroyDirect();
});

test("CHECKBOX-GROUP-012 groups sharing a name each contribute their entries", async () => {
  await mountG(inForm(grp({ id: "a" }) + grp({ id: "b" })));
  await ready("a");
  await ready("b");
  await space("email", "a");
  await space("push", "b");
  expect(await formData()).toEqual([["channels", "email"], ["channels", "push"]]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-013 repeatability
// ---------------------------------------------------------------------------

async function sequence() {
  await mountG(inForm(grp({ host: "required" })));
  await ready();
  await submit();
  await space("email");
  await insertItem("fax");
  await refresh();
  await reset();
  await expect.poll(() => checkedOf()).toEqual([]);
}
test("CHECKBOX-GROUP-013 the sequence is repeatable on one page", async () => {
  await sequence();
  await sequence();
});
test("CHECKBOX-GROUP-013 the reversed order leaves the same baseline", async () => {
  await mountG(grp());
  await ready();
  await sequence();
  await mountG(grp(), { all: { options: { value: ["sms"] } } });
  await ready();
  expect((await read()).value).toEqual(["sms"]);
});
test("CHECKBOX-GROUP-013 each replacement returns to the detached baseline", async () => {
  for (let i = 0; i < 3; i++) {
    await mountG(inForm(grp()), { all: { options: { defaultValue: ["email"] } } });
    await ready();
    await space("sms");
  }
  await suite.unmount();
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-101 structure and invalid input
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-101 a group without items is valid", async () => {
  await mountG('<ui-checkbox-group id="g"><span data-ui-part="label">Only a label</span></ui-checkbox-group>');
  await ready();
  expect((await read()).value).toEqual([]);
});

const broken = async (markup, pattern, fix) => {
  await mountG(markup);
  await expect(host("g")).toHaveAttribute("data-ui-ready", "false");
  expect((await errorsMatching(pattern)).length).toBeGreaterThan(0);
  await host("g").evaluate(fix);
  await ready();
};

test("CHECKBOX-GROUP-101 an item without a value is reported and recoverable", async () => {
  await broken(
    `<ui-checkbox-group id="g"><input data-ui-part="item" type="checkbox" id="bad"></ui-checkbox-group>`,
    /non-empty value/,
    (el) => el.querySelector("#bad").setAttribute("value", "ok"),
  );
});

test("CHECKBOX-GROUP-101 an empty item value is reported", async () => {
  await broken(
    `<ui-checkbox-group id="g"><input data-ui-part="item" type="checkbox" value="" id="bad"></ui-checkbox-group>`,
    /non-empty value/,
    (el) => el.querySelector("#bad").setAttribute("value", "ok"),
  );
});

test("CHECKBOX-GROUP-101 duplicate item values are reported", async () => {
  await broken(
    `<ui-checkbox-group id="g"><input data-ui-part="item" type="checkbox" value="a"><input data-ui-part="item" type="checkbox" value="a" id="bad"></ui-checkbox-group>`,
    /Duplicate checkbox group item value "a"/,
    (el) => el.querySelector("#bad").setAttribute("value", "b"),
  );
});

for (const [name, markup, pattern] of [
  ["radio", '<input data-ui-part="item" type="radio" value="a" id="bad">', /type "radio"/],
  ["text", '<input data-ui-part="item" type="text" value="a" id="bad">', /type "text"/],
  ["div", '<div data-ui-part="item" id="bad"></div>', /not <div>/],
]) {
  test(`CHECKBOX-GROUP-101 a ${name} item is reported`, async () => {
    await broken(`<ui-checkbox-group id="g">${markup}</ui-checkbox-group>`, pattern, (el) => el.querySelector("#bad").remove());
  });
}

test("CHECKBOX-GROUP-101 an ambiguous group surface is reported", async () => {
  await broken(
    `<ui-checkbox-group id="g"><fieldset id="one">${items()}</fieldset><fieldset id="two"></fieldset></ui-checkbox-group>`,
    /several fieldsets/,
    (el) => el.querySelector("#one").setAttribute("data-ui-part", "group"),
  );
  await mountG(`<ui-checkbox-group id="g"><div data-ui-part="group"></div><div data-ui-part="group" id="two"></div></ui-checkbox-group>`);
  await expect(host("g")).toHaveAttribute("data-ui-ready", "false");
  expect((await errorsMatching(/at most one group part/)).length).toBeGreaterThan(0);
});

for (const part of ["label", "description", "error"]) {
  test(`CHECKBOX-GROUP-101 duplicate ${part} parts are reported`, async () => {
    await broken(
      `<ui-checkbox-group id="g"><fieldset>${items()}</fieldset><span data-ui-part="${part}"></span><span data-ui-part="${part}" id="bad"></span></ui-checkbox-group>`,
      /at most one/,
      (el) => el.querySelector("#bad").remove(),
    );
  });
}

test("CHECKBOX-GROUP-101 switching an item type fails and recovers", async () => {
  await mountG(grp());
  await ready();
  await space("sms");
  await item("push").evaluate((el) => (el.type = "text"));
  await expect(host("g")).toHaveAttribute("data-ui-ready", "false");
  expect((await errorsMatching(/type "text"/)).length).toBeGreaterThan(0);
  await item("push").evaluate((el) => (el.type = "checkbox"));
  await ready();
  expect((await read()).value).toEqual(["sms"]);
});

test("CHECKBOX-GROUP-101 items inside nested roots are not owned", async () => {
  await mountG(`<ui-checkbox-group id="g"><div>${grp({ id: "n" })}</div></ui-checkbox-group>`);
  await ready("g");
  expect(await host("g").evaluate((el) => el.items.length)).toBe(0);
  expect(await host("n").evaluate((el) => el.items.length)).toBe(3);
});

test("CHECKBOX-GROUP-101 direct attachment disconnected throws", async () => {
  const message = await page().evaluate(async (url) => {
    const { attachCheckboxGroup } = await import(url);
    try {
      attachCheckboxGroup(document.createElement("div"));
      return null;
    } catch (error) {
      return error.message;
    }
  }, new URL(BEHAVIOUR, page().url()).href);
  expect(message).toMatch(/requires a connected root/);
});

test("CHECKBOX-GROUP-101 direct attachment twice throws", async () => {
  await mountG(dir());
  await direct("#d", "{}");
  try {
    const message = await page().evaluate(() => {
      try {
        window.__cg.attachCheckboxGroup(document.querySelector("#d"));
        return null;
      } catch (error) {
        return error.message;
      }
    });
    expect(message).toMatch(/already attached/);
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-101 a field wrapper around a group is reported by ui-form", async () => {
  await mountG(inUiForm(`<div data-ui-part="field">${grp()}</div>`));
  await ready();
  // ui-form consumes the wrapper and reports that it holds no single input part (recorded limit CG-12).
  expect(await errorsMatching(/./)).toEqual(["Expected one input part in div, found 0"]);
  await space("sms");
  expect((await read()).value).toEqual(["sms"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-102 option types
// ---------------------------------------------------------------------------

const BAD_OPTIONS = {
  "value (string)": "{ value: 'a' }",
  "value (null)": "{ value: null }",
  "value (number member)": "{ value: ['a', 1] }",
  "defaultValue (string)": "{ defaultValue: 'a' }",
  "defaultValue (number member)": "{ defaultValue: [1] }",
  "restoredValue (string)": "{ restoredValue: 'a' }",
  disabled: "{ disabled: 'no' }",
  readOnly: "{ readOnly: 1 }",
  required: "{ required: 'x' }",
  invalid: "{ invalid: 'y' }",
  validate: "{ validate: true }",
  validationBehavior: "{ validationBehavior: 'x' }",
  onValueRequest: "{ onValueRequest: 1 }",
};
for (const [name, source] of Object.entries(BAD_OPTIONS)) {
  test(`CHECKBOX-GROUP-102 option ${name} with a bad type throws TypeError`, async () => {
    await mountG(dir());
    await direct("#d", "{ defaultValue: ['sms'] }");
    try {
      const result = await page().evaluate((src) => {
        const bad = new Function(`return (${src})`)();
        const out = {};
        try {
          window.__cg.attachCheckboxGroup(document.createElement("div"), bad);
        } catch (e) {
          out.attach = e.name;
        }
        try {
          window.__h.update(bad);
        } catch (e) {
          out.update = e.name;
        }
        out.value = window.__h.value;
        return out;
      }, source);
      expect(result).toEqual({ attach: "TypeError", update: "TypeError", value: ["sms"] });
    } finally {
      await destroyDirect();
    }
  });
}

test("CHECKBOX-GROUP-102 a refused element snapshot is rolled back", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] } } });
  await ready();
  const threw = await host("g").evaluate((el) => {
    try {
      el.options = { value: "sms" };
      return false;
    } catch {
      return true;
    }
  });
  expect(threw).toBe(true);
  expect((await read()).value).toEqual(["email"]);
  await ready();
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-103 direct attachment and the handle
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-103 direct callbacks match the element events", async () => {
  await mountG(dir() + grp());
  await ready();
  await direct("#d", "{ onValueRequest: (r) => { log.push('request:' + r.value + ':' + r.item + ':' + r.checked + ':' + r.reason); }, onValueChange: (c) => log.push('change:' + c.value + ':' + c.reason) }");
  try {
    await item("sms", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__log)).toEqual(["request:sms:sms:true:input", "change:sms:input"]);
    await space("sms", "g");
    expect(await logOf()).toContain("request:input:sms:sms:true");
    expect(await changesOf()).toEqual(["value-change:input:sms"]);
    expect(await page().evaluate(() => window.__domEvents ?? 0)).toBe(0);
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-103 a returned false refuses and a throw does not", async () => {
  await mountG(dir());
  await direct("#d", "{ onValueRequest: (r) => { if (r.item === 'sms') return false; throw new Error('boom'); } }");
  try {
    await item("sms", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__h.value)).toEqual([]);
    await item("push", "d").evaluate((el) => el.click());
    expect(await page().evaluate(() => window.__h.value)).toEqual(["push"]);
    expect((await errorsMatching(/boom/)).length).toBe(1);
  } finally {
    await destroyDirect();
  }
});

test("CHECKBOX-GROUP-103 the handle exposes value, items, validation and focus", async () => {
  await mountG(dir() + grp());
  await ready();
  await direct("#d", "{ defaultValue: ['sms'] }");
  try {
    const result = await page().evaluate(() => {
      const h = window.__h;
      const value = h.value;
      value.push("x");
      const items = h.items;
      items.length = 0;
      h.focus();
      return { value: h.value, items: h.items.map((i) => i.value), active: document.activeElement?.value, validation: h.validation().isInvalid };
    });
    expect(result).toEqual({ value: ["sms"], items: ["email", "sms", "push"], active: "email", validation: false });
    expect(await page().evaluate(() => [document.getElementById("g").value, document.getElementById("g").items.length])).toEqual([[], 3]);
  } finally {
    await destroyDirect();
  }
  expect(await page().evaluate(() => document.createElement("ui-checkbox-group").value)).toEqual([]);
});

test("CHECKBOX-GROUP-103 update replaces the complete snapshot", async () => {
  await mountG(dir());
  await direct("#d", "{ disabled: true, onValueRequest: (r) => log.push('old') }");
  try {
    const result = await page().evaluate(() => {
      window.__h.update({});
      document.querySelector("#d input[value=sms]").click();
      return { log: window.__log, disabled: [...document.querySelectorAll("#d input")].map((i) => i.disabled), value: window.__h.value };
    });
    expect(result).toEqual({ log: [], disabled: [false, false, false], value: ["sms"] });
  } finally {
    await destroyDirect();
  }
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-104 events and activation paths
// ---------------------------------------------------------------------------

for (const mode of ["uncontrolled", "controlled"]) {
  for (const path of Object.keys(PATHS)) {
    test(`CHECKBOX-GROUP-104 ${path} produces one request (${mode})`, async () => {
      await mountG(inForm(grp()), { all: mode === "controlled" ? { policy: "accept", options: { value: [] } } : {} });
      await ready();
      await activate(path, "sms");
      const log = await logOf();
      expect(log.filter((e) => e.startsWith("input:"))).toEqual(["input:sms:true"]);
      expect(log.filter((e) => e.startsWith("change:"))).toEqual(["change:sms:true"]);
      expect(await requestsOf()).toEqual(["request:input:sms:sms:true"]);
      const details = await detailsOf();
      expect(details[0]).toMatchObject({ name: "ui-value-request", cancelable: true, bubbles: true, composed: true, detail: { value: ["sms"], reason: "input", item: "sms", checked: true, originalEvent: "input" } });
      expect((await changesOf()).length).toBe(mode === "uncontrolled" ? 1 : 0);
      expect(await formData()).toEqual([["channels", "sms"]]);
      await activate(path, "sms");
      expect((await requestsOf())[1]).toBe("request:input::sms:false");
    });
  }
}

for (const path of ["pointer on the label", "Space", "input.click()"]) {
  test(`CHECKBOX-GROUP-104 cancelling the request reverts an uncontrolled ${path}`, async () => {
    await mountG(inForm(grp()), { all: { policy: "refuse" } });
    await ready();
    await activate(path, "sms");
    expect(await requestsOf()).toHaveLength(1);
    expect(await checkedOf()).toEqual([]);
    expect(await changesOf()).toEqual([]);
    expect(await formData()).toEqual([]);
  });
}

test("CHECKBOX-GROUP-104 events arrive in the documented order", async () => {
  // Observed from an ancestor: a listener on the host itself, registered before attach, runs before the group's own.
  await mountG(`<div id="wrap">${grp()}</div>`);
  await ready();
  await page().evaluate(() => {
    window.__order = [];
    const wrap = document.getElementById("wrap");
    for (const type of ["ui-value-request", "ui-value-change", "input", "change"]) wrap.addEventListener(type, (e) => window.__order.push(e.type));
  });
  await space("sms");
  expect(await page().evaluate(() => window.__order)).toEqual(["ui-value-request", "ui-value-change", "input", "change"]);
  await page().evaluate(() => delete window.__order);
});

test("CHECKBOX-GROUP-104 an outer listener can tell an inner group's events by target", async () => {
  await mountG(grp({ id: "outer", extra: `<div>${grp({ id: "innerg", name: "in", error: false })}</div>` }));
  await ready("outer");
  await ready("innerg");
  const seen = await host("outer").evaluate(
    (el) =>
      new Promise((resolve) => {
        const out = [];
        el.addEventListener("ui-value-request", (e) => out.push(e.target.id));
        el.querySelector("#innerg input[value=sms]").click();
        resolve(out);
      }),
  );
  expect(seen).toEqual(["innerg"]);
  expect((await read("outer")).value).toEqual([]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-105 value semantics
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-105 selection appends and deselection filters", async () => {
  await mountG(grp());
  await ready();
  for (const v of ["push", "email", "sms", "email"]) await space(v);
  expect((await requestsOf()).map((r) => r.split(":")[2])).toEqual(["push", "push,email", "push,email,sms", "push,sms"]);
});

test("CHECKBOX-GROUP-105 a controlled array is de-duplicated", async () => {
  await mountG(inForm(grp()), { all: { options: { value: ["email", "email", "sms"] } } });
  await ready();
  expect((await read()).value).toEqual(["email", "sms"]);
  expect(await formData()).toEqual([["channels", "email"], ["channels", "sms"]]);
});

test("CHECKBOX-GROUP-105 reordering a controlled array changes nothing observable", async () => {
  await mountG(grp(), { all: { options: { value: ["email", "sms"] } } });
  await ready();
  await setOptions("g", "({value: ['sms','email']})");
  expect(await logOf()).toEqual([]);
  expect(await checkedOf()).toEqual(["email", "sms"]);
  expect(await tokens()).toContain("dirty");
  await setOptions("g", "({value: []})");
  await setOptions("g", "({value: ['sms','email']})");
  expect(await logOf()).toEqual([]);
});

test("CHECKBOX-GROUP-105 arrays handed out and in are copies", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] }, policy: "none" } });
  await ready();
  const result = await host("g").evaluate((el) => {
    const given = ["sms"];
    el.options = { value: given };
    given.push("push");
    const out = el.value;
    out.push("push");
    return el.value;
  });
  expect(result).toEqual(["sms"]);
  await space("email");
  const held = (await detailsOf())[0].detail.value;
  held.push("zzz");
  expect((await read()).value).toEqual(["sms"]);
});

test("CHECKBOX-GROUP-105 a request carries values that have no item", async () => {
  await mountG(grp(), { all: { options: { value: ["email", "fax"] } } });
  await ready();
  await space("sms");
  expect((await detailsOf())[0].detail.value).toEqual(["email", "fax", "sms"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-106 projections
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-106 state tokens appear in canonical order on the root", async () => {
  await mountG(inForm(grp({ host: "readonly" })), { all: { options: { validate: "email", disabled: false } } });
  await ready();
  expect(await tokens()).toEqual(["readonly", "empty"]);
  await setOptions("g", "({readOnly: false, disabled: true, validate: (v) => 'bad', defaultValue: ['sms']})");
  const all = await tokens();
  const order = ["disabled", "readonly", "invalid", "empty", "dirty", "touched"];
  expect([...all].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(all);
  for (const forbidden of ["checked", "mixed", "selected", "pressed", "required"]) expect(all).not.toContain(forbidden);
});

test("CHECKBOX-GROUP-106 tokens follow the accepted value", async () => {
  await mountG(grp(), { all: { options: { value: [] } } });
  await ready();
  const seen = await host("g").evaluate((el) => {
    let during = null;
    el.addEventListener("ui-value-request", () => (during = el.getAttribute("data-ui-state")), { once: true });
    el.querySelector("input[value=sms]").click();
    return { during, after: el.getAttribute("data-ui-state") };
  });
  expect(seen.during).toContain("empty");
  expect(seen.after).toContain("empty");
});

test("CHECKBOX-GROUP-106 role and aria-disabled are written and restored", async () => {
  await mountG(grp({ surface: "root" }) + grp({ id: "h", surface: "root", host: 'role="region"' }));
  await ready();
  await ready("h");
  expect((await read()).role).toBe("group");
  expect(await host("h").getAttribute("role")).toBe("region");
  await setOptions("g", "({disabled: true})");
  expect((await read()).ariaDisabled).toBe("true");
  await setOptions("g", "({})");
  expect((await read()).ariaDisabled).toBeNull();
});

test("CHECKBOX-GROUP-106 item ARIA attributes follow the options", async () => {
  await mountG(grp());
  await ready();
  await setOptions("g", "({readOnly: true, required: true})");
  await insertItem("fax");
  await refresh();
  const s = await read();
  expect(s.readonly).toEqual(["true", "true", "true", "true"]);
  expect(s.ariaRequired).toEqual(["true", "true", "true", "true"]);
  await setOptions("g", "({})");
  const t = await read();
  expect(t.readonly).toEqual([null, null, null, null]);
  expect(t.ariaRequired).toEqual([null, null, null, null]);
});

test("CHECKBOX-GROUP-106 nothing outside the declared projections is written", async () => {
  await mountG(inForm(grp({ host: "required readonly" })), { all: { options: { value: ["sms"] } } });
  await ready();
  const result = await page().evaluate(() => ({
    ariaChecked: [...document.querySelectorAll("#g input")].map((i) => i.getAttribute("aria-checked")),
    activity: document.getElementById("g").hasAttribute("data-ui-activity") || document.getElementById("g").hasAttribute("data-ui-result"),
    styles: document.querySelectorAll("#g [style]").length,
  }));
  expect(result).toEqual({ ariaChecked: [null, null, null], activity: false, styles: 0 });
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-107 dirty, touched, empty
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-107 dirty compares sets with the baseline", async () => {
  await mountG(grp({ attrs: { email: "checked" } }));
  await ready();
  expect(await tokens()).not.toContain("dirty");
  await space("sms");
  expect(await tokens()).toContain("dirty");
  await space("sms");
  expect(await tokens()).not.toContain("dirty");
});

test("CHECKBOX-GROUP-107 touched is set when focus leaves the group after an edit", async () => {
  await mountG(SENTINELS(grp({ id: "g" })), { all: { policy: "refuse" } });
  await ready();
  await space("email");
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("sms");
  expect(await tokens()).not.toContain("touched");
  await page().locator("#after").focus();
  expect(await tokens()).toContain("touched");
});

test("CHECKBOX-GROUP-107 empty means no accepted value", async () => {
  await mountG(grp());
  await ready();
  expect(await tokens()).toContain("empty");
  await space("sms");
  expect(await tokens()).not.toContain("empty");
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-108 ui-form
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-108 server errors reach the group by item name", async () => {
  await mountG(inUiForm(grp()), { form: { validationErrors: { channels: "Pick another" } } });
  await ready();
  const s = await read();
  expect(s.invalid).toBe("true");
  expect((await errorOf()).text).toBe("Pick another");
  await space("sms");
  await expect.poll(async () => (await read()).invalid).toBeNull();
});

test("CHECKBOX-GROUP-108 an error for any item name is shown", async () => {
  await mountG(inUiForm(grp({ names: { sms: "b" }, name: "a" })), { form: { validationErrors: { b: "B is wrong" } } });
  await ready();
  expect((await errorOf()).text).toBe("B is wrong");
  await space("email");
  await expect.poll(async () => (await errorOf()).hidden).toBe(true);
});

for (const behaviour of ["aria", "native"]) {
  test(`CHECKBOX-GROUP-108 the form's ${behaviour} behaviour is followed`, async () => {
    await mountG(inUiForm(grp({ host: "required" }), { hostAttrs: `validation-behavior="${behaviour}"` }), { form: { validationBehavior: behaviour } });
    await ready();
    const s = await read();
    expect(s.required).toEqual([behaviour === "native", false, false]);
    await setOptions("g", "({required: true, validationBehavior: 'aria'})");
    expect((await read()).required).toEqual([false, false, false]);
  });
}

test("CHECKBOX-GROUP-108 native submit focuses the carrier of an invalid group", async () => {
  await mountG(inForm(`<input id="pre" name="pre">${grp({ host: "required" })}`));
  await ready();
  await submit();
  expect(await submitted()).toEqual([]);
  expect(await activeValue()).toBe("email");
});

test("CHECKBOX-GROUP-108 items associated by form attribute join that form", async () => {
  await mountG(
    `<form id="f">${BUTTONS}</form><ui-checkbox-group id="g"><fieldset><legend data-ui-part="label">Outside</legend>${items().replace(/data-ui-part="item"/g, 'data-ui-part="item" form="f"')}</fieldset><span data-ui-part="error" hidden></span></ui-checkbox-group>`,
  );
  await ready();
  await space("push");
  expect(await formData()).toEqual([["channels", "push"]]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-109 host-rendered errors
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-109 host-rendered errors use the view protocol", async () => {
  await mountG(inUiForm(grp({ host: "required" }).replace('<span data-ui-part="error"', '<span data-ui-content="host" data-ui-part="error"')));
  await ready();
  await page().evaluate(() => {
    window.__views = [];
    document.getElementById("uf").addEventListener("ui-view-change", (e) => {
      window.__views.push({ names: [...e.detail.view.names], revision: e.detail.revision });
      e.detail.view.error.textContent = "Rendered by host";
      document.getElementById("uf").refresh({ viewRevision: e.detail.revision });
    });
  });
  await submit();
  await expect.poll(async () => (await page().evaluate(() => window.__views)).length).toBeGreaterThan(0);
  expect((await page().evaluate(() => window.__views))[0].names).toEqual(["channels"]);
  expect((await errorOf()).text).toBe("Rendered by host");
  await page().evaluate(() => delete window.__views);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-110 late acceptance and commit
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-110 a late acceptance commits validation once", async () => {
  await mountG(inForm(grp({ host: "required" })), { all: { policy: "hold", options: { value: [] } } });
  await ready();
  await submit();
  expect((await errorOf()).hidden).toBe(false);
  await space("email");
  expect(await checkedOf()).toEqual([]);
  const held = await host("g").evaluate((el) => el.__held[0]);
  await setOptions("g", `({value: ${JSON.stringify(held)}})`);
  await expect.poll(async () => (await errorOf()).hidden).toBe(true);
});

test("CHECKBOX-GROUP-110 an options update does not clear server errors", async () => {
  await mountG(inUiForm(grp()), { form: { validationErrors: { channels: "Server says no" } }, all: { options: { value: [] } } });
  await ready();
  await setOptions("g", "({value: ['sms']})");
  expect((await errorOf()).text).toBe("Server says no");
  expect((await read()).invalid).toBe("true");
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-111 refresh adoption
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-111 a script assignment is adopted by refresh when uncontrolled", async () => {
  await mountG(grp());
  await ready();
  await item("sms").evaluate((el) => (el.checked = true));
  await refresh();
  expect((await read()).value).toEqual(["sms"]);
  expect(await logOf()).toEqual([]);
  expect(await tokens()).not.toContain("empty");
});

test("CHECKBOX-GROUP-111 a script assignment is overwritten when controlled", async () => {
  await mountG(grp(), { all: { options: { value: ["email"] } } });
  await ready();
  await item("sms").evaluate((el) => (el.checked = true));
  await refresh();
  expect(await checkedOf()).toEqual(["email"]);
  expect((await read()).value).toEqual(["email"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-112 carrier and validation
// ---------------------------------------------------------------------------

const customOn = () => host("g").evaluate((el) => el.items.map((i) => i.validationMessage !== ""));

test("CHECKBOX-GROUP-112 validity moves to the next enabled item", async () => {
  await mountG(inForm(grp()), { all: { options: { validate: "email" } } });
  await ready();
  expect(await customOn()).toEqual([true, false, false]);
  await item("email").evaluate((el) => (el.disabled = true));
  await refresh();
  expect(await customOn()).toEqual([false, true, false]);
  await submit();
  expect(await activeValue()).toBe("sms");
});

test("CHECKBOX-GROUP-112 removing the carrier hands validity on", async () => {
  await mountG(inForm(grp()), { all: { options: { validate: "email" } } });
  await ready();
  await remove("email");
  await refresh();
  expect(await customOn()).toEqual([true, false]);
});

test("CHECKBOX-GROUP-112 a native validate failure blocks submission", async () => {
  await mountG(inForm(grp()), { all: { options: { validate: "noSms" } } });
  await ready();
  await space("sms");
  await submit();
  expect(await submitted()).toEqual([]);
  const info = await host("g").evaluate((el) => ({ message: el.items[0].validationMessage, details: el.validation().validationDetails.customError, errors: el.validation().validationErrors }));
  expect(info.message).toBe("No SMS.");
  expect(info.errors).toEqual(["No SMS."]);
});

test("CHECKBOX-GROUP-112 validate sees only accepted values", async () => {
  await mountG(grp(), { all: { options: { value: ["email"], validate: "record" } } });
  await ready();
  await space("sms");
  await space("push");
  const seen = await host("g").evaluate((el) => el.__seen);
  for (const value of seen) expect(value).toEqual(["email"]);
});

for (const flag of [true, false]) {
  test(`CHECKBOX-GROUP-112 invalid ${flag} overrides validation`, async () => {
    await mountG(grp({ host: 'validation-behavior="aria"' }), { all: { options: { invalid: flag, validate: "email" } } });
    await ready();
    await space("sms");
    const s = await read();
    expect(s.invalid).toBe(flag ? "true" : null);
    expect(await host("g").evaluate((el) => el.hasAttribute("data-ui-activity") || el.hasAttribute("data-ui-result"))).toBe(false);
  });
}

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-113 focus
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-113 focus() focuses the first enabled item", async () => {
  await mountG(grp({ attrs: { email: "disabled" } }));
  await ready();
  await host("g").evaluate((el) => el.focus());
  expect(await activeValue()).toBe("sms");
  await setOptions("g", "({disabled: true})");
  await page().evaluate(() => document.activeElement?.blur());
  await host("g").evaluate((el) => el.focus());
  expect(await activeValue()).not.toBe("sms");
});

test("CHECKBOX-GROUP-113 autofocus and tabindex stay host-owned", async () => {
  await mountG(SENTINELS(grp({ attrs: { sms: 'tabindex="-1"' } })));
  await ready();
  expect(await item("sms").getAttribute("tabindex")).toBe("-1");
  await page().locator("#before").focus();
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await page().keyboard.press(tabKey());
    seen.push(await activeValue());
  }
  expect(seen).toEqual(["email", "push"]);
});

test("CHECKBOX-GROUP-113 pointer focus follows the engine (recorded difference)", async () => {
  await mountG(grp());
  await ready();
  await pointerPress(page(), labelOf("sms"));
  // Chromium and Firefox focus the input on a pointer press; WebKit does not (D-017, D-043).
  const active = await activeValue();
  if (test.info().project.name === "webkit") expect(active).not.toBe("sms");
  else expect(active).toBe("sms");
});

test("CHECKBOX-GROUP-113 focus events reach the host", async () => {
  await mountG(grp());
  await ready();
  const seen = await host("g").evaluate((el) => {
    const out = [];
    el.addEventListener("focusin", (e) => out.push(`in:${e.target.value}`));
    el.addEventListener("focusout", (e) => out.push(`out:${e.target.value}:${e.relatedTarget?.value ?? ""}`));
    el.querySelector("input[value=email]").focus();
    el.querySelector("input[value=sms]").focus();
    return out;
  });
  expect(seen).toEqual(["in:email", "out:email:sms", "in:sms"]);
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-114 per-item press phases and the pressed token (contract A-2)
// ---------------------------------------------------------------------------

const pressLog = async () => (await logOf()).filter((e) => e.startsWith("press:"));
const pressedOn = (value) => page().evaluate((v) => {
  const input = document.querySelector(`#g input[value="${v}"]`);
  const label = input.closest("label");
  return { label: label.getAttribute("data-ui-state"), input: input.getAttribute("data-ui-state") };
}, value);

test("CHECKBOX-GROUP-114 a pointer press projects pressed on the item's label", async () => {
  await mountG(grp());
  await ready();
  await pointerPress(page(), labelOf("sms"), { release: false });
  expect((await pressedOn("sms")).label).toContain("pressed");
  expect((await pressedOn("email")).label).toBeNull();
  expect(await tokens()).not.toContain("pressed");
  await page().mouse.up();
  expect((await pressedOn("sms")).label).toBeNull();
  const log = await pressLog();
  expect(log[0]).toBe("press:sms:start:mouse");
  expect(log).toContain("press:sms:change:true:mouse");
  expect(log).toContain("press:sms:change:false:mouse");
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-GROUP-114 a held Space shows pressed on the focused item only", async () => {
  await mountG(grp());
  await ready();
  await item("push").focus();
  await page().keyboard.down("Space");
  expect((await pressedOn("push")).label).toContain("pressed");
  expect((await pressedOn("sms")).label).toBeNull();
  await page().keyboard.up("Space");
  expect((await pressedOn("push")).label).toBeNull();
  expect((await pressLog()).every((e) => e.startsWith("press:push:"))).toBe(true);
  expect(await requestsOf()).toHaveLength(1);
});

test("CHECKBOX-GROUP-114 Enter shows no pressed state", async () => {
  await mountG(grp());
  await ready();
  await item("push").focus();
  await page().keyboard.down("Enter");
  expect((await pressedOn("push")).label).toBeNull();
  await page().keyboard.up("Enter");
  expect(await pressLog()).toEqual([]);
});

test("CHECKBOX-GROUP-114 a disabled item shows no press", async () => {
  await mountG(grp({ attrs: { sms: "disabled" } }));
  await ready();
  await labelOf("sms").evaluate((el) => el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse" })));
  expect(await pressLog()).toEqual([]);
  expect((await pressedOn("sms")).label).toBeNull();
});

test("CHECKBOX-GROUP-114 a read-only group still reports press", async () => {
  await mountG(grp({ host: "readonly" }));
  await ready();
  await item("sms").focus();
  await page().keyboard.down("Space");
  expect((await pressedOn("sms")).label).toContain("pressed");
  await page().keyboard.up("Space");
  expect(await requestsOf()).toEqual([]);
  expect((await pressLog()).length).toBeGreaterThan(0);
});

test("CHECKBOX-GROUP-114 ui-press is dispatched on the item", async () => {
  await mountG(grp());
  await ready();
  await host("g").evaluate((el) => {
    window.__cgPress = [];
    el.addEventListener("ui-press", (e) =>
      window.__cgPress.push({ target: e.target.value, bubbles: e.bubbles, composed: e.composed, cancelable: e.cancelable, phase: e.detail.phase, pointerType: e.detail.pointerType, key: e.detail.key }),
    );
  });
  await item("sms").focus();
  await page().keyboard.down("Space");
  await page().keyboard.up("Space");
  const events = await page().evaluate(() => window.__cgPress);
  expect(events.map((e) => e.phase)).toEqual(["start", "change", "up", "end", "change"]);
  for (const e of events) expect(e).toMatchObject({ target: "sms", bubbles: true, composed: true, cancelable: false, pointerType: "keyboard", key: " " });
});

// ---------------------------------------------------------------------------
// CHECKBOX-GROUP-115 host-set indeterminate (contract A-2)
// ---------------------------------------------------------------------------

test("CHECKBOX-GROUP-115 a host-set indeterminate projects mixed on the item and is never written", async () => {
  await mountG(grp());
  await item("sms").evaluate((el) => (el.indeterminate = true));
  await ready();
  const mixed = () => host("g").evaluate((el) => el.items.map((i) => (i.getAttribute("data-ui-state") ?? "").includes("mixed")));
  await refresh();
  expect(await mixed()).toEqual([false, true, false]);
  expect(await item("sms").evaluate((el) => el.indeterminate)).toBe(true);
  expect((await tokens()).includes("mixed")).toBe(false);
});

test("CHECKBOX-GROUP-115 the platform clears indeterminate on activation and the token follows", async () => {
  await mountG(grp());
  await item("sms").evaluate((el) => (el.indeterminate = true));
  await ready();
  await refresh();
  await space("sms");
  expect(await item("sms").evaluate((el) => [el.indeterminate, el.checked])).toEqual([false, true]);
  expect(await item("sms").getAttribute("data-ui-state")).toBeNull();
});

test("CHECKBOX-GROUP-115 the group never clears indeterminate on a refused request", async () => {
  await mountG(grp(), { all: { policy: "refuse" } });
  await item("sms").evaluate((el) => (el.indeterminate = true));
  await ready();
  await refresh();
  await item("sms").evaluate((el) => el.click());
  expect(await item("sms").evaluate((el) => el.checked)).toBe(false);
  // The platform cleared it on click; the group must not set it again.
  expect(await item("sms").evaluate((el) => el.indeterminate)).toBe(false);
});
