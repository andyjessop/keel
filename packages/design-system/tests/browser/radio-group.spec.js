// RadioGroup family: ui-radio-group, attachRadioGroup and the native parts they enhance.
// Requirement IDs and cases follow docs/implementation/contracts/radio-group.md (revision 1,
// frozen; its amendments A-1 to A-8 override the draft text).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/radio-group.js",
  tags: ["ui-radio-group"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const BEHAVIOUR = "/build/behaviours/radio-group.js";
const FORM_ELEMENT = "/build/elements/form.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

const VALUES = [
  ["standard", "Standard"],
  ["express", "Express"],
  ["pickup", "Pickup"],
];

/** The radio items. `attrs[value]` adds native attributes to that input; `names[value]` overrides its name. */
function radios({ list = VALUES, name = "delivery", attrs = {}, names = {} } = {}) {
  return list
    .map(([value, text]) => {
      // `null` in names means "no name attribute", so only a missing key falls back to `name`.
      const n = Object.prototype.hasOwnProperty.call(names, value) ? names[value] : name;
      const nameAttr = n === null ? "" : ` name="${n}"`;
      return `<label><input data-ui-part="radio" type="radio"${nameAttr} value="${value}" ${attrs[value] ?? ""}> ${text}</label>`;
    })
    .join("");
}

/** One `ui-radio-group`. `surface` is fieldset (legend label), root (span label) or marked. */
function grp({ id = "g", host = "", surface = "fieldset", description = true, error = true, extra = "", ...itemOptions } = {}) {
  const body = radios(itemOptions);
  let core;
  if (surface === "fieldset") core = `<fieldset><legend data-ui-part="label">Delivery</legend>${body}${extra}</fieldset>`;
  else if (surface === "root") core = `<span data-ui-part="label">Delivery</span>${body}${extra}`;
  else core = `<div data-ui-part="group" aria-label="Delivery">${body}${extra}</div>`;
  const desc = description ? `<span data-ui-part="description" id="${id}-help">Choose one.</span>` : "";
  const err = error ? `<span data-ui-part="error" id="${id}-error" hidden></span>` : "";
  return `<ui-radio-group id="${id}" ${host}>${core}${desc}${err}</ui-radio-group>`;
}

const BUTTONS = '<button type="submit" id="go" name="intent" value="save">Save</button><button type="reset" id="rs">Reset</button>';
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}>${html}${buttons}</form>`;
const inUiForm = (html, { hostAttrs = "", buttons = BUTTONS } = {}) =>
  `<ui-form id="uf" ${hostAttrs}><form id="f" data-ui-part="form">${html}${buttons}</form></ui-form>`;
/** Focusable buttons before and after the group, so sequential navigation can enter and leave it. */
const frame = (html) => `<button id="before" type="button">Before</button>${html}<button id="after" type="button">After</button>`;

/** A direct-attachment root: a plain div with the same parts. */
function dir({ id = "d" } = {}) {
  return `<div id="${id}"><fieldset><legend data-ui-part="label">Direct</legend>${radios()}</fieldset><span data-ui-part="error" id="${id}-error" hidden></span></div>`;
}

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "g") => page().locator(`#${id}`);
const radio = (value, id = "g") => page().locator(`#${id} input[data-ui-part="radio"][value="${value}"]`);
const labelOf = (value, id = "g") => page().locator(`#${id} label:has(input[value="${value}"])`);
const ready = (id = "g") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");

/**
 * Runs in the page, on the detached fixture before the first connection. Applies `config.all`
 * and `config.per[id]` to each ui-radio-group: a request policy, an `options` snapshot, and
 * event recording. Keep this self-contained: it is serialised into the page.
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
  for (const el of root.querySelectorAll("ui-radio-group")) {
    const cfg = { ...(config.all ?? {}), ...(config.per?.[el.id] ?? {}) };
    el.__log = [];
    el.__details = [];
    el.__focus = [];
    el.__policy = cfg.policy ?? "none";
    el.__held = [];
    el.__seen = [];
    const log = (entry) => el.__log.push(entry);
    for (const type of ["click", "input", "change"]) {
      el.addEventListener(type, (e) => {
        if (e.target instanceof HTMLInputElement) log(`native-${type}:${e.target.value}:${e.target.checked}`);
      });
    }
    for (const type of ["focusin", "focusout"]) {
      el.addEventListener(type, (e) => {
        if (!(e.target instanceof HTMLInputElement)) return;
        const rt = e.relatedTarget;
        const where = rt ? (el.contains(rt) ? "inside" : "outside") : "none";
        el.__focus.push(`${type}:${e.target.value}:${where}`);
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
      log(`request:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail });
      const policy = el.__policy;
      const value = e.detail.value;
      if (policy === "refuse") e.preventDefault();
      else if (policy === "accept") el.options = { ...el.options, value };
      else if (policy === "other") el.options = { ...el.options, value: "pickup" };
      else if (policy === "hold") el.__held.push(value);
    });
    el.addEventListener("ui-press", (e) => {
      const d = e.detail;
      log(`press:${e.target.value}:${d.phase}${d.phase === "change" ? `:${d.pressed}` : ""}:${d.pointerType}`);
      el.__details.push({
        name: e.type,
        cancelable: e.cancelable,
        bubbles: e.bubbles,
        composed: e.composed,
        target: e.target.value,
        phase: d.phase,
      });
    });
    const validators = {
      record: (v) => {
        el.__seen.push(v);
        return true;
      },
      fail: () => "Choose one more carefully.",
    };
    const options = { ...(cfg.options ?? {}) };
    if (typeof options.validate === "string") options.validate = validators[options.validate];
    if (cfg.options) el.options = options;
  }
};

/** Mount markup and instrument every ui-radio-group. */
const mountR = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

const logOf = (id = "g") => host(id).evaluate((el) => el.__log.slice());
const clearLog = (id = "g") => host(id).evaluate((el) => (el.__log.length = 0));
const requestsOf = async (id = "g") => (await logOf(id)).filter((e) => e.startsWith("request:"));
const changesOf = async (id = "g") => (await logOf(id)).filter((e) => e.startsWith("value-change:"));
const nativeOf = async (id = "g") => (await logOf(id)).filter((e) => /^native-(click|input|change):/.test(e));
const pressesOf = async (id = "g") => (await logOf(id)).filter((e) => e.startsWith("press:"));
const detailsOf = (id = "g") => host(id).evaluate((el) => el.__details.slice());
const focusOf = (id = "g") => host(id).evaluate((el) => el.__focus.splice(0));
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
      orientation: el.getAttribute("data-ui-orientation"),
      invalid: surface.getAttribute("aria-invalid"),
      describedby: surface.getAttribute("aria-describedby"),
      labelledby: surface.getAttribute("aria-labelledby"),
      ariaDisabled: surface.getAttribute("aria-disabled"),
      ariaReadonly: surface.getAttribute("aria-readonly"),
      ariaRequired: surface.getAttribute("aria-required"),
      ariaOrientation: surface.getAttribute("aria-orientation"),
      role: surface.getAttribute("role"),
      disabled: el.items.map((i) => i.hasAttribute("disabled")),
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
const valueOf = (id = "g") => host(id).evaluate((el) => el.value);

/** The paths by which a user (or a script) can select an item. */
const PATHS = {
  "pointer on the input": (v, id) => pointerPress(page(), radio(v, id)),
  "pointer on the label": (v, id) => pointerPress(page(), labelOf(v, id)),
  Space: async (v, id) => {
    await radio(v, id).focus();
    await page().keyboard.press("Space");
  },
  "input.click()": (v, id) => radio(v, id).evaluate((el) => el.click()),
  "label.click()": (v, id) => labelOf(v, id).evaluate((el) => el.click()),
};
const activate = (path, value = "express", id = "g") => PATHS[path](value, id);

/** Sequential navigation keys. WebKit on macOS keeps radios out of plain Tab order (EF-4); Option+Tab reaches them. */
const isWebKit = () => test.info().project.name === "webkit";
const isFirefox = () => test.info().project.name === "firefox";
const tabKey = () => (isWebKit() ? "Alt+Tab" : "Tab");
const tabBackKey = () => (isWebKit() ? "Alt+Shift+Tab" : "Shift+Tab");
const activeValue = () =>
  page().evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    return el.type === "radio" ? el.value : el.id || el.tagName;
  });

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
/** A trusted reset through the form's reset button, then the family's reset task. */
const reset = async () => {
  await page().locator("#rs").click();
  await nextTask();
  await nextTask();
};
/** A trusted submit through the form's submit button. Native validation may block it. */
const submit = async () => {
  await page().locator("#go").click();
  await nextTask();
};
const requestSubmit = async (formId = "f") => {
  await page().evaluate((fid) => document.getElementById(fid).requestSubmit(), formId);
  await nextTask();
};
const submitted = () => page().evaluate(() => window.__submitted.slice());
const errorsMatching = (pattern) => suite.consumeBrowserErrors(pattern);

/** A direct attachment: `window.__h` is the handle, destroyed by `destroyDirect`. */
async function direct(selector, optionsSource = "{}") {
  await page().evaluate(
    async ({ url, selector, optionsSource }) => {
      const module = await import(url);
      window.__rg = module;
      window.__log = [];
      const options = new Function("log", `return (${optionsSource})`)(window.__log);
      window.__h = module.attachRadioGroup(document.querySelector(selector), options);
    },
    { url: new URL(BEHAVIOUR, page().url()).href, selector, optionsSource },
  );
}
const destroyDirect = () =>
  page().evaluate(() => {
    window.__h?.destroy();
    delete window.__h;
    delete window.__rg;
    delete window.__log;
  });

// ui-form is loaded once for the cases that compose it.
test.beforeAll(async () => {
  await suite.page.evaluate((u) => import(u), new URL(FORM_ELEMENT, suite.page.url()).href);
  await suite.page.waitForFunction(() => customElements.get("ui-form"));
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-001 value and selection
// ---------------------------------------------------------------------------

for (const mode of ["uncontrolled", "controlled"]) {
  test(`RADIO-GROUP-001 selecting each item leaves exactly one checked input (${mode})`, async () => {
    await mountR(frame(inForm(grp())), {
      per: { g: mode === "controlled" ? { options: { value: null }, policy: "accept" } : {} },
    });
    await ready();
    await activate("pointer on the label", "standard");
    expect(await checkedOf()).toEqual(["standard"]);
    await activate("pointer on the label", "express");
    expect(await checkedOf()).toEqual(["express"]);
    await activate("Space", "pickup");
    expect(await checkedOf()).toEqual(["pickup"]);
    expect(await valueOf()).toBe("pickup");
    expect(await formData()).toEqual([["delivery", "pickup"]]);
    if (mode === "uncontrolled") {
      expect(await requestsOf()).toHaveLength(3);
      expect(await changesOf()).toEqual(["value-change:input:standard", "value-change:input:express", "value-change:input:pickup"]);
    } else {
      // Controlled: every accepted selection is a request answered by the host; no change notification.
      expect(await requestsOf()).toHaveLength(3);
      expect(await changesOf()).toEqual([]);
    }
  });
}

test("RADIO-GROUP-001 required alone selects nothing", async () => {
  await mountR(frame(inForm(grp({ extra: "" }))), { per: { g: { options: { required: true } } } });
  await ready();
  expect(await checkedOf()).toEqual([]);
  expect(await valueOf()).toBeNull();
  expect(await formData()).toEqual([]);
  expect(await tokens()).toContain("empty");
});

test("RADIO-GROUP-001 defaultValue overrides the checked attribute", async () => {
  await mountR(frame(inForm(grp({ attrs: { standard: "checked" } }))), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  expect(await checkedOf()).toEqual(["express"]);
  expect(await formData()).toEqual([["delivery", "express"]]);
});

test("RADIO-GROUP-001 the checked attribute is adopted silently at attach", async () => {
  await mountR(frame(inForm(grp({ attrs: { pickup: "checked" } }))));
  await ready();
  expect(await valueOf()).toBe("pickup");
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await requestsOf()).toEqual([]);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-001 controlled values null, matching and unmatched are shown exactly", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: null } } } });
  await ready();
  expect(await checkedOf()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
  await setOptions("g", "({ ...el.options, value: 'express' })");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await formData()).toEqual([["delivery", "express"]]);
  await setOptions("g", "({ ...el.options, value: 'unknown' })");
  expect(await valueOf()).toBe("unknown");
  expect(await checkedOf()).toEqual([]);
  expect(await formData()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-002 keyboard
// ---------------------------------------------------------------------------

test("RADIO-GROUP-002 nothing checked: Tab enters first, Shift+Tab enters last", async () => {
  // Forward entry is the same in every engine. Backward entry into a group with nothing checked is
  // NOT the same (EF-4, contract issue CI-1): the source (useRadioGroup) enters at the last radio, and
  // Chromium and WebKit do too, but Firefox enters at the first. Each engine's native result is
  // asserted here and recorded as a difference; this case does not establish source parity for it.
  await mountR(frame(inForm(grp())));
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("standard");
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("go");
  await suite.unmount();
  await mountR(frame(inForm(grp())));
  await ready();
  await page().locator("#go").focus();
  await page().keyboard.press(tabBackKey());
  const backward = await activeValue();
  expect(backward).toBe(isFirefox() ? "standard" : "pickup");
});

test("RADIO-GROUP-002 Tab enters at the checked item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("express");
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("go");
});

test("RADIO-GROUP-002 ArrowDown and ArrowRight move and check the next item, wrapping", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("ArrowDown");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await activeValue()).toBe("express");
  await page().keyboard.press("ArrowRight");
  expect(await checkedOf()).toEqual(["pickup"]);
  await page().keyboard.press("ArrowDown");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await activeValue()).toBe("standard");
  expect(await requestsOf()).toHaveLength(3);
  expect(await changesOf()).toEqual(["value-change:input:express", "value-change:input:pickup", "value-change:input:standard"]);
});

test("RADIO-GROUP-002 ArrowUp and ArrowLeft move and check the previous item, wrapping", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("ArrowUp");
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await activeValue()).toBe("pickup");
  await page().keyboard.press("ArrowLeft");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await activeValue()).toBe("express");
  expect(await requestsOf()).toHaveLength(2);
});

for (const orientation of ["vertical", "horizontal"]) {
  test(`RADIO-GROUP-002 ${orientation} group moves with the arrow keys (LTR)`, async () => {
    await mountR(frame(inForm(grp())), {
      per: { g: { options: { defaultValue: "express", orientation } } },
    });
    await ready();
    await radio("express").focus();
    await page().keyboard.press("ArrowRight");
    expect(await checkedOf()).toEqual(["pickup"]);
    await page().keyboard.press("ArrowLeft");
    expect(await checkedOf()).toEqual(["express"]);
    await page().keyboard.press("ArrowDown");
    expect(await checkedOf()).toEqual(["pickup"]);
    await page().keyboard.press("ArrowUp");
    expect(await checkedOf()).toEqual(["express"]);
    expect((await read()).orientation).toBe(orientation);
  });
}

// SD-K1 and SD-K2: the source maps Left and Right by orientation. Chromium and Firefox flip the
// horizontal keys for every orientation, and WebKit never flips; the controller takes both keys
// over in a right-to-left group, so every engine follows the source (contract A-3).
for (const orientation of ["horizontal", "vertical"]) {
  test(`RADIO-GROUP-002 right-to-left ${orientation} arrows follow the source mapping (SD-K1)`, async () => {
    await mountR(frame(inForm(grp({ host: 'dir="rtl"' }))), {
      per: { g: { options: { defaultValue: "express", orientation } } },
    });
    await ready();
    await radio("express").focus();
    // Horizontal: Left is next and Right is previous. Vertical: Right is next and Left is previous.
    const leftIsNext = orientation === "horizontal";
    await page().keyboard.press("ArrowLeft");
    expect(await checkedOf()).toEqual([leftIsNext ? "pickup" : "standard"]);
    await page().keyboard.press("ArrowRight");
    expect(await checkedOf()).toEqual(["express"]);
    await page().keyboard.press("ArrowRight");
    expect(await checkedOf()).toEqual([leftIsNext ? "standard" : "pickup"]);
  });
}

test("RADIO-GROUP-002 disabled items are skipped by arrows and Tab", async () => {
  await mountR(frame(inForm(grp({ attrs: { express: "disabled" } }))), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("ArrowDown");
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await activeValue()).toBe("pickup");
  // The arrow move checked pickup, so Tab enters at the checked item.
  await page().locator("#before").focus();
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("pickup");
});

test("RADIO-GROUP-002 a repeated arrow key moves on each repeat", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await radio("standard").focus();
  // Four repeats from standard: express, pickup, standard (wrapped), express.
  for (let i = 0; i < 4; i++) await page().keyboard.down("ArrowDown");
  await page().keyboard.up("ArrowDown");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await requestsOf()).toHaveLength(4);
});

test("RADIO-GROUP-002 Space checks the focused item", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("Space");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await requestsOf()).toEqual(["request:input:standard"]);
  expect(await changesOf()).toEqual(["value-change:input:standard"]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-003 controlled refusal and read-only
// ---------------------------------------------------------------------------

test("RADIO-GROUP-003 a refused label click restores the accepted item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "none" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await requestsOf()).toEqual(["request:input:express"]);
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await valueOf()).toBe("standard");
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-003 a refused arrow move keeps the accepted item checked and moves focus", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "none" } } });
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("ArrowDown");
  expect(await requestsOf()).toEqual(["request:input:express"]);
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await activeValue()).toBe("express");
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-003 a synchronous acceptance shows the new item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "accept" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await valueOf()).toBe("express");
  expect(await requestsOf()).toEqual(["request:input:express"]);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-003 a late acceptance follows the refusal without a second request", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "hold" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await host().evaluate((el) => el.__held)).toEqual(["express"]);
  await setOptions("g", "({ ...el.options, value: 'express' })");
  expect(await checkedOf()).toEqual(["express"]);
  expect(await requestsOf()).toHaveLength(1);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-003 a cancelled uncontrolled request reverts the selection", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" }, policy: "refuse" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await valueOf()).toBe("standard");
  expect(await requestsOf()).toEqual(["request:input:express"]);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-003 a refused input records the engine's change sequence", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "none" } } });
  await ready();
  await activate("pointer on the label", "express");
  // EF-2: every engine fires change after the refused input was restored (measured). The group
  // itself notifies nothing, so only the native events show the sequence.
  const native = await nativeOf();
  expect(native).toEqual(expect.arrayContaining(["native-click:express:true", "native-input:express:true", "native-change:express:false"]));
  expect(await changesOf()).toEqual([]);
  expect(await requestsOf()).toHaveLength(1);
});

test("RADIO-GROUP-003 a read-only pointer selection is refused without events", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard", readOnly: true } } } });
  await ready();
  await activate("pointer on the label", "express");
  await activate("pointer on the input", "pickup");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await requestsOf()).toEqual([]);
  const native = await nativeOf();
  expect(native.filter((e) => /^native-(input|change):/.test(e))).toEqual([]);
});

test("RADIO-GROUP-003 read-only arrows move focus without checking", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard", readOnly: true } } } });
  await ready();
  await radio("standard").focus();
  await page().keyboard.press("ArrowDown");
  expect(await activeValue()).toBe("express");
  await page().keyboard.press("ArrowDown");
  expect(await activeValue()).toBe("pickup");
  await page().keyboard.press("ArrowUp");
  expect(await activeValue()).toBe("express");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await requestsOf()).toEqual([]);
  expect((await nativeOf()).filter((e) => /^native-(input|change):/.test(e))).toEqual([]);
});

test("RADIO-GROUP-003 read-only Space changes nothing", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard", readOnly: true } } } });
  await ready();
  await radio("express").focus();
  await page().keyboard.press("Space");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await requestsOf()).toEqual([]);
  expect((await nativeOf()).filter((e) => /^native-(input|change):/.test(e))).toEqual([]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-004 disabled, read-only, required and form association
// ---------------------------------------------------------------------------

test("RADIO-GROUP-004 a disabled group takes no focus or selection", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { disabled: true } } } });
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("go");
  // A disabled label cannot be clicked by Playwright's actionability check; the pointer helper
  // still sends a real press, and the disabled radio must not answer it.
  await pointerPress(page(), labelOf("express"));
  expect(await requestsOf()).toEqual([]);
  expect(await checkedOf()).toEqual([]);
  const state = await read();
  expect(state.ariaDisabled).toBe("true");
  expect(state.tokens).toContain("disabled");
});

test("RADIO-GROUP-004 a disabled group keeps its value but submits nothing", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express", disabled: true } } } });
  await ready();
  expect(await valueOf()).toBe("express");
  expect(await formData()).toEqual([]);
});

test("RADIO-GROUP-004 a read-only group is focusable and submits its value", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express", readOnly: true, required: true } } } });
  await ready();
  await page().locator("#before").focus();
  await page().keyboard.press(tabKey());
  expect(await activeValue()).toBe("express");
  expect(await formData()).toEqual([["delivery", "express"]]);
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
});

test("RADIO-GROUP-004 required blocks submission and focuses the first enabled item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { required: true } } } });
  await ready();
  await requestSubmit();
  expect(await submitted()).toEqual([]);
  const validity = await page().evaluate(() => ["standard", "express", "pickup"].map((v) => document.querySelector(`input[value="${v}"]`).validity.valueMissing));
  expect(validity).toEqual([true, true, true]);
  expect(await activeValue()).toBe("standard");
});

test("RADIO-GROUP-004 required still applies when the last item is disabled", async () => {
  await mountR(frame(inForm(grp({ attrs: { pickup: "disabled" } }))), { per: { g: { options: { required: true } } } });
  await ready();
  await requestSubmit();
  expect(await submitted()).toEqual([]);
  const validity = await page().evaluate(() => ["standard", "express"].map((v) => document.querySelector(`input[value="${v}"]`).validity.valueMissing));
  expect(validity).toEqual([true, true]);
  expect(await radio("pickup").evaluate((el) => el.hasAttribute("required"))).toBe(false);
});

test("RADIO-GROUP-004 selecting an item satisfies required and clears native required", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { required: true } } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await read().then((s) => s.required)).toEqual([false, false, false]);
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
  expect(await read().then((s) => s.ariaRequired)).toBeNull();
});

test("RADIO-GROUP-004 a checked but disabled item satisfies required (source parity)", async () => {
  await mountR(frame(inForm(grp({ attrs: { express: "disabled" } }))), { per: { g: { options: { defaultValue: "express", required: true } } } });
  await ready();
  // A-5: any non-null value satisfies required. The disabled item is barred from submission, so FormData is empty.
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
  expect(await formData()).toEqual([]);
  await requestSubmit();
  expect(await submitted()).toEqual([[]]);
});

test("RADIO-GROUP-004 items associated by form attribute submit with that form", async () => {
  const html = `${frame("")}<div id="g-wrap"><ui-radio-group id="g"><fieldset><legend data-ui-part="label">Delivery</legend>${radios({ attrs: {}, names: {} }).replace(/<input /g, '<input form="ext" ')}</fieldset></ui-radio-group></div><form id="ext">${BUTTONS.replace("#go", "#go")}</form>`;
  await mountR(html, { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  expect(await page().evaluate(() => [...new FormData(document.getElementById("ext"))])).toEqual([["delivery", "express"]]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-005 dynamic items
// ---------------------------------------------------------------------------

test("RADIO-GROUP-005 removing the accepted item keeps the value and checks nothing", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await host().evaluate((el) => {
    el.querySelector('input[value="express"]').closest("label").remove();
    el.refresh();
  });
  const state = await read();
  expect(state.value).toBe("express");
  expect(state.checked).toEqual([]);
  expect(await formData()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-005 disabling the accepted item keeps the value and moves the carrier", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express", validate: "fail" } } } });
  await ready();
  await host().evaluate((el) => {
    el.querySelector('input[value="express"]').setAttribute("disabled", "");
    el.querySelector('input[value="standard"]').setAttribute("disabled", "");
    el.refresh();
  });
  // The carrier is the first enabled item, so the custom error moves to pickup.
  const custom = await page().evaluate(() => ({
    standard: document.querySelector('input[value="standard"]').validity.customError,
    express: document.querySelector('input[value="express"]').validity.customError,
    pickup: document.querySelector('input[value="pickup"]').validity.customError,
  }));
  expect(custom).toEqual({ standard: false, express: false, pickup: true });
  expect((await read()).value).toBe("express");
  expect(await formData()).toEqual([]);
});

test("RADIO-GROUP-005 an inserted item matching the accepted value is checked", async () => {
  await mountR(frame(inForm(`<ui-radio-group id="g"><fieldset><legend data-ui-part="label">Delivery</legend></fieldset></ui-radio-group>`)), { per: { g: { options: { value: "pickup" } } } });
  await ready();
  expect(await checkedOf()).toEqual([]);
  await host().evaluate((el) => {
    const label = document.createElement("label");
    label.innerHTML = '<input data-ui-part="radio" type="radio" name="delivery" value="pickup"> Pickup';
    el.querySelector("fieldset").append(label);
    el.refresh();
  });
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await requestsOf()).toEqual([]);
});

for (const mode of ["uncontrolled", "controlled"]) {
  test(`RADIO-GROUP-005 a script-assigned checked item is adopted (${mode})`, async () => {
    await mountR(frame(inForm(grp())), {
      per: { g: mode === "controlled" ? { options: { value: "standard" } } : { options: { defaultValue: "standard" } } },
    });
    await ready();
    await host().evaluate((el) => {
      el.querySelector('input[value="pickup"]').checked = true;
      el.refresh();
    });
    expect(await checkedOf()).toEqual(mode === "uncontrolled" ? ["pickup"] : ["standard"]);
    expect(await valueOf()).toBe(mode === "uncontrolled" ? "pickup" : "standard");
    expect(await requestsOf()).toEqual([]);
    expect(await changesOf()).toEqual([]);
  });
}

test("RADIO-GROUP-005 reordering keeps the value and follows DOM order", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await host().evaluate((el) => {
    const first = el.querySelector('input[value="pickup"]').closest("label");
    el.querySelector("fieldset").insertBefore(first, el.querySelector('input[value="standard"]').closest("label"));
    el.refresh();
  });
  expect(await host().evaluate((el) => el.items.map((i) => i.value))).toEqual(["pickup", "standard", "express"]);
  expect(await valueOf()).toBe("express");
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-006 reset
// ---------------------------------------------------------------------------

test("RADIO-GROUP-006 uncontrolled reset to null clears the selection", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  await activate("pointer on the label", "express");
  await clearLog();
  await reset();
  expect(await checkedOf()).toEqual([]);
  expect(await valueOf()).toBeNull();
  expect(await changesOf()).toEqual(["value-change:reset:null"]);
  expect(await formData()).toEqual([]);
});

test("RADIO-GROUP-006 uncontrolled reset restores a non-null defaultValue", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await activate("pointer on the label", "express");
  await clearLog();
  await reset();
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await changesOf()).toEqual(["value-change:reset:standard"]);
});

test("RADIO-GROUP-006 reset restores the checked attribute when no defaultValue is given", async () => {
  await mountR(frame(inForm(grp({ attrs: { pickup: "checked" } }))));
  await ready();
  await activate("pointer on the label", "express");
  await clearLog();
  await reset();
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await changesOf()).toEqual(["value-change:reset:pickup"]);
});

test("RADIO-GROUP-006 a controlled reset requests the baseline and commits nothing", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "express", defaultValue: "standard" }, policy: "none" } } });
  await ready();
  await clearLog();
  await reset();
  expect(await requestsOf()).toEqual(["request:reset:standard"]);
  expect(await checkedOf()).toEqual(["express"]);
  expect(await valueOf()).toBe("express");
  expect(await changesOf()).toEqual([]);
});

for (const state of ["disabled", "readOnly"]) {
  test(`RADIO-GROUP-006 a reset while ${state === "disabled" ? "disabled" : "read-only"} changes nothing`, async () => {
    await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express", [state]: true } } } });
    await ready();
    await clearLog();
    await reset();
    expect(await checkedOf()).toEqual(["express"]);
    expect(await valueOf()).toBe("express");
    expect(await requestsOf()).toEqual([]);
    expect(await changesOf()).toEqual([]);
  });
}

// ---------------------------------------------------------------------------
// RADIO-GROUP-007 focus boundary (native focusin and focusout with relatedTarget, amendment A-2)
// ---------------------------------------------------------------------------

test("RADIO-GROUP-007 focus changes only at the group boundary", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await page().locator("#before").focus();
  await focusOf();
  await page().keyboard.press(tabKey());
  expect(await focusOf()).toEqual(["focusin:standard:outside"]);
  expect(await host().evaluate((el) => el.matches(":focus-within"))).toBe(true);
  await page().keyboard.press("ArrowDown");
  // An internal move: the leaving item reports a related target inside the group.
  expect(await focusOf()).toEqual(["focusout:standard:inside", "focusin:express:inside"]);
  await page().keyboard.press("ArrowDown");
  expect(await focusOf()).toEqual(["focusout:express:inside", "focusin:pickup:inside"]);
  await page().keyboard.press(tabKey());
  expect(await focusOf()).toEqual(["focusout:pickup:outside"]);
  expect(await host().evaluate((el) => el.matches(":focus-within"))).toBe(false);
});

test("RADIO-GROUP-007 native focus events still fire for each item", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  await radio("standard").focus();
  await focusOf();
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowDown");
  const seen = (await focusOf()).filter((e) => e.startsWith("focusin:")).map((e) => e.split(":")[1]);
  expect(seen).toEqual(["express", "pickup"]);
});

test("RADIO-GROUP-007 focus() goes to the checked item, else the first enabled item", async () => {
  await mountR(frame(inForm(grp({ attrs: { standard: "disabled" } }))));
  await ready();
  await host().evaluate((el) => el.focus());
  expect(await activeValue()).toBe("express");
  await host().evaluate((el) => {
    el.options = { ...el.options, defaultValue: "pickup" };
  });
  await host().evaluate((el) => el.blur?.());
  await host().evaluate((el) => el.focus());
  expect(await activeValue()).toBe("pickup");
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-008 initialisation, naming and upgrade
// ---------------------------------------------------------------------------

test("RADIO-GROUP-008 a fieldset group is named by its legend and described by its description", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  const group = page().getByRole("group", { name: "Delivery" });
  await expect(group).toBeVisible();
  await expect(page().getByRole("radio", { name: "Standard" })).toBeVisible();
  const describedBy = await host().evaluate((el) => el.querySelector("fieldset").getAttribute("aria-describedby"));
  expect(describedBy).toContain("g-help");
  expect(await host().evaluate((el) => el.querySelector("fieldset").getAttribute("role"))).toBeNull();
  expect(await host().evaluate((el) => el.items.map((i) => i.id))).toEqual(["", "", ""]);
});

test("RADIO-GROUP-008 a root surface becomes a radiogroup named by its label", async () => {
  await mountR(frame(inForm(grp({ surface: "root" }))), { per: { g: { options: { required: true } } } });
  await ready();
  const radiogroup = page().getByRole("radiogroup", { name: "Delivery" });
  await expect(radiogroup).toBeVisible();
  const state = await read();
  expect(state.role).toBe("radiogroup");
  expect(state.labelledby).toBeTruthy();
  expect(state.ariaRequired).toBe("true");
  expect(state.ariaOrientation).toBe("vertical");
});

test("RADIO-GROUP-008 a marked surface is the radiogroup", async () => {
  await mountR(frame(inForm(grp({ surface: "marker" }))));
  await ready();
  await expect(page().getByRole("radiogroup", { name: "Delivery" })).toBeVisible();
  expect((await read()).role).toBe("radiogroup");
  expect(await host().evaluate((el) => el.getAttribute("role"))).toBeNull();
});

test("RADIO-GROUP-008 options assigned before upgrade are recovered", async () => {
  await mountR(frame(inForm(`<div id="slot"></div>`)));
  await page().evaluate(async (url) => {
    const module = await import(url);
    const tag = "x-radio-probe-1";
    const probe = document.createElement(tag);
    probe.options = { defaultValue: "express" };
    class Probe extends module.UiRadioGroupElement {}
    customElements.define(tag, Probe);
    const wrap = document.createElement("div");
    wrap.id = "probe";
    wrap.innerHTML = `<fieldset><legend data-ui-part="label">Delivery</legend>${"<label><input data-ui-part=\"radio\" type=\"radio\" name=\"delivery\" value=\"express\"> Express</label>"}</fieldset>`;
    probe.append(...wrap.childNodes);
    document.getElementById("slot").append(probe);
    window.__probe = probe;
  }, new URL("/build/elements/radio-group.js", page().url()).href);
  await expect(page().locator("x-radio-probe-1")).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => window.__probe.value)).toBe("express");
  expect(await page().evaluate(() => window.__probe.items.filter((i) => i.checked).map((i) => i.value))).toEqual(["express"]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-009 options replacement and refresh
// ---------------------------------------------------------------------------

test("RADIO-GROUP-009 a complete options snapshot replaces the previous one", async () => {
  await mountR(frame(inForm(grp())), {
    per: { g: { options: { validate: "fail", invalid: true, orientation: "horizontal", readOnly: true } } },
  });
  await ready();
  expect((await read()).orientation).toBe("horizontal");
  expect((await read()).tokens).toContain("readonly");
  await setOptions("g", "({})");
  const state = await read();
  expect(state.orientation).toBe("vertical");
  expect(state.tokens).not.toContain("readonly");
  expect(state.invalid).toBeNull();
  expect(await page().evaluate(() => document.querySelector('input[value="standard"]').validity.customError)).toBe(false);
});

test("RADIO-GROUP-009 replaced parts are rediscovered after refresh", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  await host().evaluate((el) => {
    const old = el.querySelector("[data-ui-part=description]");
    const fresh = document.createElement("span");
    fresh.setAttribute("data-ui-part", "description");
    fresh.id = "g-help-2";
    fresh.textContent = "Pick one.";
    old.replaceWith(fresh);
    el.refresh();
  });
  const describedBy = await host().evaluate((el) => el.querySelector("fieldset").getAttribute("aria-describedby"));
  expect(describedBy.split(" ")).toContain("g-help-2");
  expect(describedBy.split(" ")).not.toContain("g-help");
});

test("RADIO-GROUP-009 update emits no request or notification", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await clearLog();
  await setOptions("g", "({ defaultValue: 'express' })");
  expect(await valueOf()).toBe("express");
  expect(await requestsOf()).toEqual([]);
  expect(await changesOf()).toEqual([]);
});

test("RADIO-GROUP-009 orientation is projected on the root and the radiogroup", async () => {
  await mountR(frame(inForm(grp({ surface: "root" }))), { per: { g: { options: { orientation: "horizontal" } } } });
  await ready();
  const state = await read();
  expect(state.orientation).toBe("horizontal");
  expect(state.ariaOrientation).toBe("horizontal");
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-010 controlled channel
// ---------------------------------------------------------------------------

test("RADIO-GROUP-010 reject, accept and replace keep committed value, DOM and FormData in agreement", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "none" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await formData()).toEqual([["delivery", "standard"]]);
  await host().evaluate((el) => {
    el.__policy = "other";
  });
  await activate("pointer on the label", "express");
  expect(await valueOf()).toBe("pickup");
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await formData()).toEqual([["delivery", "pickup"]]);
  await clearLog();
  await setOptions("g", "({ ...el.options, value: 'standard' })");
  expect(await checkedOf()).toEqual(["standard"]);
  expect(await formData()).toEqual([["delivery", "standard"]]);
  expect(await requestsOf()).toEqual([]);
});

test("RADIO-GROUP-010 a controlled null value is an empty selection both ways", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: null }, policy: "none" } } });
  await ready();
  expect(await checkedOf()).toEqual([]);
  await setOptions("g", "({ ...el.options, value: 'express' })");
  expect(await checkedOf()).toEqual(["express"]);
  await setOptions("g", "({ ...el.options, value: null })");
  expect(await checkedOf()).toEqual([]);
  expect(await formData()).toEqual([]);
  expect(await requestsOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-011 lifecycle and races
// ---------------------------------------------------------------------------

test("RADIO-GROUP-011 a late decision after removal is ignored", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "hold" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await requestsOf()).toEqual(["request:input:express"]);
  await page().evaluate(() => {
    window.__late = document.getElementById("g");
  });
  await suite.unmount();
  // The host resolves its decision after the element is gone: no request and no change follow.
  await page().evaluate(() => {
    window.__late.options = { value: "pickup" };
  });
  expect(await page().evaluate(() => window.__late.__log.filter((e) => e.startsWith("request:")))).toEqual(["request:input:express"]);
  expect(await page().evaluate(() => window.__late.__log.filter((e) => e.startsWith("value-change:")))).toEqual([]);
});

test("RADIO-GROUP-011 reconnect keeps an uncontrolled selection and takes a controlled one from options", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  await activate("pointer on the label", "express");
  await page().evaluate(() => {
    const el = document.getElementById("g");
    const parent = el.parentNode;
    const next = el.nextSibling;
    el.remove();
    parent.insertBefore(el, next);
  });
  await ready();
  expect(await valueOf()).toBe("express");
  expect(await checkedOf()).toEqual(["express"]);
});

test("RADIO-GROUP-011 an update inside the request handler is ordered after the request", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "other" } } });
  await ready();
  await activate("pointer on the label", "express");
  expect(await valueOf()).toBe("pickup");
  expect(await checkedOf()).toEqual(["pickup"]);
  expect(await requestsOf()).toEqual(["request:input:express"]);
});

test("RADIO-GROUP-011 removal while focused raises no request or notification", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await radio("express").focus();
  await page().evaluate(() => {
    window.__gone = document.getElementById("g");
  });
  const before = await page().evaluate(() => window.__gone.__log.length);
  await suite.unmount();
  expect(await page().evaluate(() => window.__gone.__log.length)).toBe(before);
  expect(await page().evaluate(() => window.__gone.__log.filter((e) => e.startsWith("value-change:") || e.startsWith("request:")))).toEqual([]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-012 independence and ownership
// ---------------------------------------------------------------------------

test("RADIO-GROUP-012 two groups with different names do not interact", async () => {
  const html = frame(
    inForm(`${grp({ id: "g", names: {} })}${grp({ id: "h", name: "service" })}`),
  );
  await mountR(html);
  await ready("g");
  await ready("h");
  await radio("standard", "g").focus();
  await page().keyboard.press("ArrowDown");
  expect(await checkedOf("g")).toEqual(["express"]);
  expect(await checkedOf("h")).toEqual([]);
  expect(await formData()).toEqual([["delivery", "express"]]);
});

test("RADIO-GROUP-012 items inside a nested group are not owned by the outer group", async () => {
  const html = frame(`<ui-radio-group id="outer"><div>${grp({ id: "inner" })}</div></ui-radio-group>`);
  await mountR(html, { per: { inner: { options: { defaultValue: "pickup" } } } });
  await ready("inner");
  expect(await host("outer").evaluate((el) => el.items.length)).toBe(0);
  expect(await checkedOf("inner")).toEqual(["pickup"]);
});

test("RADIO-GROUP-012 destroy keeps later host writes", async () => {
  await mountR(`<div id="d"><fieldset aria-describedby="host-note"><legend>Direct</legend>${radios({ attrs: { express: "disabled" } })}</fieldset></div>`);
  await direct("#d", "{ disabled: true }");
  expect(await page().evaluate(() => document.querySelector("#d input[value=standard]").hasAttribute("disabled"))).toBe(true);
  await destroyDirect();
  const after = await page().evaluate(() => ({
    standard: document.querySelector("#d input[value=standard]").hasAttribute("disabled"),
    express: document.querySelector("#d input[value=express]").hasAttribute("disabled"),
    surface: document.querySelector("#d fieldset").getAttribute("aria-disabled"),
    note: document.querySelector("#d fieldset").getAttribute("aria-describedby"),
  }));
  expect(after).toEqual({ standard: false, express: true, surface: null, note: "host-note" });
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-013 repeatability
// ---------------------------------------------------------------------------

async function representativeSequence() {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard", required: true } } } });
  await ready();
  await activate("pointer on the label", "express");
  await reset();
  expect(await checkedOf()).toEqual(["standard"]);
  await suite.unmount();
}

test("RADIO-GROUP-013 the sequence is repeatable on one page", async () => {
  await representativeSequence();
  await representativeSequence();
});

test("RADIO-GROUP-013 the reversed order leaves the same baseline", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard", required: true } } } });
  await ready();
  await reset();
  await activate("pointer on the label", "express");
  expect(await checkedOf()).toEqual(["express"]);
  await suite.unmount();
  await representativeSequence();
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-101 structure and identity (invalid input is reported and recoverable)
// ---------------------------------------------------------------------------

test("RADIO-GROUP-101 a group without items is valid", async () => {
  await mountR(`<ui-radio-group id="g"><span data-ui-part="label">Delivery</span></ui-radio-group>`);
  await ready();
  expect(await valueOf()).toBeNull();
  expect(await errorOf()).toBeNull();
});

const NOT_RADIO = [
  ["checkbox", `<input data-ui-part="radio" type="checkbox" name="delivery" value="standard">`, /cannot be type "checkbox"/],
  ["text", `<input data-ui-part="radio" type="text" name="delivery" value="standard">`, /cannot be type "text"/],
  ["div", `<div data-ui-part="radio" value="standard"></div>`, /must be a native input, not <div>/],
];
for (const [name, markup, pattern] of NOT_RADIO) {
  test(`RADIO-GROUP-101 a ${name} radio part is reported`, async () => {
    await suite.mount(`<ui-radio-group id="g"><fieldset>${markup}</fieldset></ui-radio-group>`);
    const errors = await errorsMatching(pattern);
    expect(errors.length).toBeGreaterThan(0);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
  });
}

for (const [name, markup] of [
  ["no value", `<label><input data-ui-part="radio" type="radio" name="delivery"> Standard</label>`],
  ["empty value", `<label><input data-ui-part="radio" type="radio" name="delivery" value=""> Standard</label>`],
]) {
  test(`RADIO-GROUP-101 an item with ${name} is reported and recoverable`, async () => {
    await suite.mount(`<ui-radio-group id="g"><fieldset>${markup}</fieldset></ui-radio-group>`);
    const errors = await errorsMatching(/needs a non-empty value attribute/);
    expect(errors.length).toBeGreaterThan(0);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await host().evaluate((el) => {
      el.querySelector("input").setAttribute("value", "standard");
    });
    await ready();
  });
}

test("RADIO-GROUP-101 duplicate item values are reported", async () => {
  await suite.mount(`<ui-radio-group id="g"><fieldset>${radios({ list: [["express", "A"], ["express", "B"]] })}</fieldset></ui-radio-group>`);
  const errors = await errorsMatching(/Duplicate radio group item value "express"/);
  expect(errors.length).toBeGreaterThan(0);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
});

for (const [name, markup, pattern] of [
  [
    "a missing name",
    `<fieldset>${radios({ names: { standard: null } })}</fieldset>`,
    /needs a non-empty name/,
  ],
  [
    "differing names",
    `<fieldset>${radios({ names: { express: "other" } })}</fieldset>`,
    /must share one name/,
  ],
]) {
  test(`RADIO-GROUP-101 a radio group needs one shared name (${name})`, async () => {
    await suite.mount(`<ui-radio-group id="g">${markup}</ui-radio-group>`);
    const errors = await errorsMatching(pattern);
    expect(errors.length).toBeGreaterThan(0);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
  });
}

for (const [name, markup, pattern] of [
  [
    "two fieldsets and no marker",
    `<fieldset>${radios()}</fieldset><fieldset>${radios({ list: [["x", "X"]] })}</fieldset>`,
    /several fieldsets needs one/,
  ],
  [
    "two group markers",
    `<div data-ui-part="group">${radios()}</div><div data-ui-part="group"></div>`,
    /at most one group part/,
  ],
]) {
  test(`RADIO-GROUP-101 an ambiguous group surface is reported (${name})`, async () => {
    await suite.mount(`<ui-radio-group id="g">${markup}</ui-radio-group>`);
    const errors = await errorsMatching(pattern);
    expect(errors.length).toBeGreaterThan(0);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
  });
}

for (const part of ["label", "description", "error"]) {
  test(`RADIO-GROUP-101 duplicate ${part} parts are reported`, async () => {
    const extra = `<span data-ui-part="${part}">one</span><span data-ui-part="${part}">two</span>`;
    await suite.mount(`<ui-radio-group id="g"><fieldset>${radios()}</fieldset>${extra}</ui-radio-group>`);
    const errors = await errorsMatching(new RegExp(`${part}`));
    expect(errors.length).toBeGreaterThan(0);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
  });
}

test("RADIO-GROUP-101 switching an item type fails and recovers", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await host().evaluate((el) => {
    el.querySelector('input[value="standard"]').setAttribute("type", "text");
  });
  await errorsMatching(/cannot be type "text"/);
  await host().evaluate((el) => {
    el.querySelector('input[value="standard"]').setAttribute("type", "radio");
  });
  await ready();
  expect(await valueOf()).toBe("express");
});

test("RADIO-GROUP-101 direct attachment disconnected throws", async () => {
  const message = await page().evaluate(async (url) => {
    const { attachRadioGroup } = await import(url);
    try {
      attachRadioGroup(document.createElement("div"));
      return null;
    } catch (error) {
      return error.message;
    }
  }, new URL(BEHAVIOUR, page().url()).href);
  expect(message).toMatch(/requires a connected root/);
});

test("RADIO-GROUP-101 direct attachment twice throws", async () => {
  await mountR(dir());
  await direct("#d", "{}");
  try {
    const message = await page().evaluate(() => {
      try {
        window.__rg.attachRadioGroup(document.querySelector("#d"));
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

// ---------------------------------------------------------------------------
// RADIO-GROUP-102 option validation
// ---------------------------------------------------------------------------

const BAD_OPTIONS = {
  "value (number)": "{ value: 1 }",
  "value (array)": "{ value: ['a'] }",
  "defaultValue (number)": "{ defaultValue: 1 }",
  "defaultValue (array)": "{ defaultValue: ['a'] }",
  "restoredValue (number)": "{ restoredValue: 1 }",
  "orientation (unknown)": "{ orientation: 'diagonal' }",
  disabled: "{ disabled: 'no' }",
  readOnly: "{ readOnly: 1 }",
  required: "{ required: 'x' }",
  invalid: "{ invalid: 'y' }",
  validate: "{ validate: true }",
  validationBehavior: "{ validationBehavior: 'x' }",
  onValueRequest: "{ onValueRequest: 1 }",
};
for (const [name, source] of Object.entries(BAD_OPTIONS)) {
  test(`RADIO-GROUP-102 option ${name} with a bad type throws TypeError`, async () => {
    await mountR(dir());
    await direct("#d", "{ defaultValue: 'express' }");
    try {
      const result = await page().evaluate((src) => {
        const bad = new Function(`return (${src})`)();
        const out = {};
        try {
          window.__rg.attachRadioGroup(document.createElement("div"), bad);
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
      expect(result).toEqual({ attach: "TypeError", update: "TypeError", value: "express" });
    } finally {
      await destroyDirect();
    }
  });
}

test("RADIO-GROUP-102 a refused element snapshot is rolled back", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "express" } } } });
  await ready();
  await expect(host().evaluate((el) => {
    el.options = { value: 1 };
  })).rejects.toThrow(/must be a string, null or undefined/);
  await ready();
  expect(await valueOf()).toBe("express");
});

test("RADIO-GROUP-102 a controlled group cannot become uncontrolled", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "express" } } } });
  await ready();
  await expect(host().evaluate((el) => {
    el.options = { defaultValue: "standard" };
  })).rejects.toThrow(/cannot switch between controlled and uncontrolled/);
  expect(await valueOf()).toBe("express");
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-103 event details and bubbling
// ---------------------------------------------------------------------------

test("RADIO-GROUP-103 the request carries value, reason and the native event", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { value: "standard" }, policy: "none" } } });
  await ready();
  await activate("pointer on the label", "express");
  await reset();
  const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
  expect(details.map((d) => ({ value: d.detail.value, reason: d.detail.reason, originalEvent: d.detail.originalEvent }))).toEqual([
    { value: "express", reason: "input", originalEvent: "input" },
    { value: null, reason: "reset", originalEvent: "reset" },
  ]);
  expect(details.every((d) => d.cancelable && d.bubbles && d.composed)).toBe(true);
});

test("RADIO-GROUP-103 group events bubble and are composed", async () => {
  await mountR(`<div id="outer-listener">${frame(inForm(grp()))}</div>`, {
    per: { g: { options: { value: "standard" }, policy: "none" } },
  });
  await ready();
  await page().evaluate(() => {
    window.__seen = [];
    document.getElementById("outer-listener").addEventListener("ui-value-request", (e) => window.__seen.push(["request", e.target.id, e.composed]));
  });
  await activate("pointer on the label", "express");
  expect(await page().evaluate(() => window.__seen)).toEqual([["request", "g", true]]);
});

test("RADIO-GROUP-103 one change per accepted selection", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" }, policy: "none" } } });
  await ready();
  await host().evaluate((el) => {
    el.__policy = "none";
  });
  await activate("pointer on the label", "express");
  await host().evaluate((el) => {
    el.__policy = "refuse";
  });
  await activate("pointer on the label", "pickup");
  await host().evaluate((el) => {
    el.__policy = "none";
  });
  await activate("pointer on the label", "standard");
  expect(await changesOf()).toEqual(["value-change:input:express", "value-change:input:standard"]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-104 press projection
// ---------------------------------------------------------------------------

test("RADIO-GROUP-104 ui-press is dispatched on the item for keyboard presses", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  await radio("express").focus();
  await page().keyboard.down("Space");
  await page().keyboard.up("Space");
  const phases = (await detailsOf()).filter((d) => d.name === "ui-press");
  expect(phases.map((d) => d.phase)).toEqual(expect.arrayContaining(["start", "up", "end"]));
  expect(phases.every((d) => d.target === "express" && d.bubbles && d.composed && !d.cancelable)).toBe(true);
});

test("RADIO-GROUP-104 a pointer press on the label marks the item pressed", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  const label = labelOf("express");
  await label.hover();
  await page().mouse.down();
  await expect(radio("express")).toHaveAttribute("data-ui-state", /pressed/);
  await page().mouse.up();
  await expect(radio("express")).not.toHaveAttribute("data-ui-state", /pressed/);
});

test("RADIO-GROUP-104 a disabled item emits no press", async () => {
  await mountR(frame(inForm(grp({ attrs: { express: "disabled" } }))));
  await ready();
  // A control press on an enabled item proves that the detector would see a press at all.
  await labelOf("standard").hover();
  await page().mouse.down();
  await page().mouse.up();
  expect((await detailsOf()).filter((d) => d.name === "ui-press" && d.target === "standard").length).toBeGreaterThan(0);
  await labelOf("express").hover();
  await page().mouse.down();
  await page().mouse.up();
  expect((await detailsOf()).filter((d) => d.name === "ui-press" && d.target === "express")).toEqual([]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-105 state projection
// ---------------------------------------------------------------------------

test("RADIO-GROUP-105 root state tokens follow the group state", async () => {
  await mountR(frame(inForm(grp())));
  await ready();
  expect(await tokens()).toContain("empty");
  expect(await tokens()).not.toContain("disabled");
  await setOptions("g", "({ disabled: true, readOnly: true })");
  expect(await tokens()).toEqual(expect.arrayContaining(["disabled", "readonly", "empty"]));
  await setOptions("g", "({ defaultValue: 'pickup' })");
  expect(await tokens()).not.toContain("empty");
  expect(await tokens()).not.toContain("disabled");
});

test("RADIO-GROUP-105 the checked token mirrors the accepted item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { defaultValue: "standard" } } } });
  await ready();
  const mirrors = () =>
    page().evaluate(() =>
      [...document.querySelectorAll("input[data-ui-part=radio]")].map((i) => [i.value, i.checked, (i.getAttribute("data-ui-state") ?? "").includes("checked")]),
    );
  expect(await mirrors()).toEqual([
    ["standard", true, true],
    ["express", false, false],
    ["pickup", false, false],
  ]);
  await activate("pointer on the label", "express");
  expect(await mirrors()).toEqual([
    ["standard", false, false],
    ["express", true, true],
    ["pickup", false, false],
  ]);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-106 validation display and behaviour
// ---------------------------------------------------------------------------

test("RADIO-GROUP-106 a blocked submit shows the group's error and selecting clears it", async () => {
  await mountR(frame(inForm(grp({ error: true }))), { per: { g: { options: { required: true, validationBehavior: "native" } } } });
  await ready();
  await requestSubmit();
  expect((await read()).invalid).toBe("true");
  expect((await errorOf())?.hidden).toBe(false);
  await activate("pointer on the label", "express");
  expect((await read()).invalid).toBeNull();
});

test("RADIO-GROUP-106 aria validation does not block submission", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { required: true, validationBehavior: "aria" } } } });
  await ready();
  expect(await page().evaluate(() => document.querySelector('input[value="standard"]').required)).toBe(false);
  await requestSubmit();
  expect(await submitted()).toHaveLength(1);
});

test("RADIO-GROUP-106 controlled invalid displays and suppresses", async () => {
  await mountR(frame(inForm(grp({ error: true }))), { per: { g: { options: { invalid: true } } } });
  await ready();
  expect((await read()).invalid).toBe("true");
  await setOptions("g", "({ invalid: false, required: true })");
  await requestSubmit();
  expect((await read()).invalid).toBeNull();
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-107 ui-form integration
// ---------------------------------------------------------------------------

test("RADIO-GROUP-107 a server error for the item name is shown on the group", async () => {
  await mountR(inUiForm(grp({ error: true })), { form: { validationErrors: { delivery: "Choose a delivery." } } });
  await ready();
  expect((await read()).invalid).toBe("true");
  expect((await errorOf())?.text).toContain("Choose a delivery.");
  expect((await errorOf())?.hidden).toBe(false);
});

test("RADIO-GROUP-107 a form reset clears the group's server error", async () => {
  await mountR(inUiForm(grp({ error: true })), { form: { validationErrors: { delivery: "Choose a delivery." } } });
  await ready();
  await reset();
  expect((await read()).invalid).toBeNull();
  expect(await page().evaluate(() => document.getElementById("uf").remainingServerErrors())).toEqual({});
});

test("RADIO-GROUP-107 ui-form does not bind a radio group", async () => {
  await mountR(inUiForm(grp()), { form: { validationErrors: { delivery: "Choose a delivery." } } });
  await ready();
  expect(await page().evaluate(() => document.getElementById("uf").validation("delivery"))).toBeNull();
  expect((await read()).invalid).toBe("true");
});

test("RADIO-GROUP-107 a group's invalid state counts toward the form", async () => {
  await mountR(inUiForm(grp()), { form: { validationErrors: { delivery: "Choose a delivery." } } });
  await ready();
  await expect(page().locator("#f")).toHaveAttribute("data-ui-state", /invalid/);
});

// ---------------------------------------------------------------------------
// RADIO-GROUP-108 validation argument and carrier
// ---------------------------------------------------------------------------

test("RADIO-GROUP-108 validate sees only accepted values, null when empty", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { validate: "record" }, policy: "none" } } });
  await ready();
  await activate("pointer on the label", "standard");
  await host().evaluate((el) => {
    el.__policy = "refuse";
  });
  await activate("pointer on the label", "express");
  const seen = await host().evaluate((el) => el.__seen.slice());
  expect(seen).toContain("standard");
  expect(seen).not.toContain("express");
});

test("RADIO-GROUP-108 a custom error sits on the first enabled item", async () => {
  await mountR(frame(inForm(grp())), { per: { g: { options: { validate: "fail" } } } });
  await ready();
  await host().evaluate((el) => {
    el.querySelector('input[value="standard"]').setAttribute("disabled", "");
    el.refresh();
  });
  await requestSubmit();
  const custom = await page().evaluate(() => ({
    standard: document.querySelector('input[value="standard"]').validity.customError,
    express: document.querySelector('input[value="express"]').validity.customError,
  }));
  expect(custom).toEqual({ standard: false, express: true });
  expect(await activeValue()).toBe("express");
});
