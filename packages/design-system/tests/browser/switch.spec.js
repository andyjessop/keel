// Switch family: ui-switch, attachSwitch and the native parts they enhance.
// Requirement IDs and cases follow docs/implementation/contracts/switch.md
// (revision 1, frozen). Every matrix row has at least one case whose title
// starts with its requirement ID. Engine facts are measured as SWITCH-101
// cases in each browser project, not assumed.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/switch.js",
  tags: ["ui-switch"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const BEHAVIOUR = "/build/behaviours/switch.js";
const FORM_ELEMENT = "/build/elements/form.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/** One `ui-switch`: the wrapping label (the button), the input, description and error. */
function sw({
  id = "s",
  name = "alerts",
  value = "enabled",
  host = "",
  inputAttrs = "",
  label = "Alerts",
  role = true,
  description = "Receive notifications.",
  error = true,
  errorContent = false,
  wrap = true,
} = {}) {
  const nameAttr = name === null ? "" : ` name="${name}"`;
  const valueAttr = value === null ? "" : ` value="${value}"`;
  const roleAttr = role ? ' role="switch"' : "";
  const input = `<input id="${id}" type="checkbox"${roleAttr} data-ui-part="input"${nameAttr}${valueAttr} ${inputAttrs}>`;
  const lab = wrap ? `<label data-ui-part="label">${input} ${label}</label>` : `<label data-ui-part="label" for="${id}">${label}</label>${input}`;
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  const content = errorContent ? ' data-ui-content="host"' : "";
  const text = errorContent ? "Required." : "";
  const err = error ? `<span data-ui-part="error" id="${id}-error" hidden${content}>${text}</span>` : "";
  return `<ui-switch id="${id}-host" ${host}>${lab}${desc}${err}</ui-switch>`;
}

/** The switch's parts without the `ui-switch` element, for direct attachment to a plain root. */
const PLAIN_PARTS = '<label data-ui-part="label"><input id="s" type="checkbox" role="switch" data-ui-part="input" name="alerts" value="enabled"> Alerts</label><span data-ui-part="description" id="s-help">Receive notifications.</span><span data-ui-part="error" id="s-error" hidden></span>';

const BUTTONS = '<button type="submit" id="go" name="intent" value="save">Save</button><button type="reset" id="rs">Reset</button>';
const inForm = (html, { attrs = "" } = {}) => `<form id="f" ${attrs}>${html}${BUTTONS}</form>`;

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const hostOf = (id = "s") => page().locator(`#${id}-host`);
const inputOf = (id = "s") => page().locator(`#${id}`);
const labelOf = (id = "s") => page().locator(`#${id}-host label`).first();

/**
 * Record the observable events for the switch `id` in `window.__log`. Entries:
 * `request:<value>:<reason>`, `valuechange:<value>:<reason>`,
 * `press:<phase>[:<pressed>]:<pointerType>` and `native:<click|input|change>:<checked>`.
 * `window.__refuse` refuses each request; `window.__acceptSync` accepts it synchronously.
 */
async function watch(id = "s") {
  await page().evaluate((id) => {
    const host = document.getElementById(`${id}-host`);
    const control = document.getElementById(id);
    window.__log = [];
    window.__refuse = false;
    window.__acceptSync = false;
    const log = (entry) => window.__log.push(entry);
    host.addEventListener("ui-value-request", (event) => {
      log(`request:${event.detail.value}:${event.detail.reason}`);
      if (window.__refuse) event.preventDefault();
      if (window.__acceptSync) host.options = { ...host.options, checked: event.detail.value };
    });
    host.addEventListener("ui-value-change", (event) => log(`valuechange:${event.detail.value}:${event.detail.reason}`));
    host.addEventListener("ui-press", (event) => {
      const d = event.detail;
      log(`press:${d.phase}${d.phase === "change" ? `:${d.pressed}` : ""}:${d.pointerType}`);
    });
    for (const type of ["click", "input", "change"]) {
      control.addEventListener(type, () => log(`native:${type}:${control.checked}`));
    }
  }, id);
}

const log = () => page().evaluate(() => window.__log.slice());
const events = (entries) => entries.filter((entry) => !entry.startsWith("native:") && !entry.startsWith("press:"));
const requests = (entries) => entries.filter((entry) => entry.startsWith("request:"));

/** The observable state of the switch `id`. */
const read = (id = "s") =>
  page().evaluate((id) => {
    const control = document.getElementById(id);
    const host = document.getElementById(`${id}-host`);
    return {
      checked: control.checked,
      role: control.getAttribute("role"),
      ariaReadonly: control.getAttribute("aria-readonly"),
      ariaInvalid: control.getAttribute("aria-invalid"),
      ariaDescribedby: control.getAttribute("aria-describedby"),
      tokens: (host.getAttribute("data-ui-state") ?? "").split(" ").filter(Boolean),
      ready: host.getAttribute("data-ui-ready"),
    };
  }, id);

/** Real `FormData(form)` entries, as [name, value] pairs. */
const formEntries = (formId = "f") =>
  page().evaluate((id) => [...new FormData(document.getElementById(id))], formId);

const ready = (id = "s") => expect(hostOf(id)).toHaveAttribute("data-ui-ready", "true");

/** Submit the form with Enter on the submit button, which native validation can block. */
const pressGo = () => page().locator("#go").press("Enter");

/** Remove the switch host and put it back in the same place, which disconnects and reconnects the element. */
async function disconnectAndReconnect(id = "s") {
  await page().evaluate((id) => {
    const host = document.getElementById(`${id}-host`);
    const parent = host.parentNode;
    const next = host.nextSibling;
    host.remove();
    parent.insertBefore(host, next);
  }, id);
}

// ---------------------------------------------------------------------------
// Scenarios shared by a requirement case and the alternative-order case (SWITCH-012).
// ---------------------------------------------------------------------------

async function scenarioSpaceToggle() {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await inputOf().focus();
  await page().keyboard.press("Space");
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
}

async function scenarioRefusal() {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__refuse = true; });
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  expect(events(await log())).toEqual(["request:true:input"]);
}

async function scenarioDisconnect() {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), labelOf(), { release: false });
  await disconnectAndReconnect();
  await ready();
  // Release away from the switch: a release over the reconnected label is a real click on the new attachment.
  const outside = await page().locator("#before-fixture").boundingBox();
  await page().mouse.move(outside.x + outside.width / 2, outside.y + outside.height / 2);
  await page().mouse.up();
  const entries = await log();
  expect(requests(entries)).toEqual([]);
  expect(entries.filter((e) => e.startsWith("valuechange"))).toEqual([]);
  expect(entries.filter((e) => e === "press:end:mouse")).toEqual([]);
  // Exercise the same target again: the reconnected switch handles a fresh press once.
  await page().evaluate(() => window.__log.splice(0));
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
}

async function scenarioDestroy() {
  await suite.mount(sw({ host: "readonly", inputAttrs: 'aria-describedby="host-note"' }));
  await ready();
  await page().evaluate(() => {
    window.__ctl = document.getElementById("s");
    window.__ctl.setAttribute("role", "checkbox");
  });
  const hostHandle = await hostOf().elementHandle();
  await page().evaluate((el) => el.remove(), hostHandle);
  const after = await page().evaluate(() => {
    const control = window.__ctl;
    return {
      role: control.getAttribute("role"),
      ariaReadonly: control.getAttribute("aria-readonly"),
      describedby: control.getAttribute("aria-describedby") ?? "",
    };
  });
  expect(after.role).toBe("checkbox");
  expect(after.ariaReadonly).toBeNull();
  expect(after.describedby.split(" ")).toContain("host-note");
}

// ---------------------------------------------------------------------------
// SWITCH-001 toggle with label, input, Space and native click.
// ---------------------------------------------------------------------------

test("SWITCH-001 a label click toggles once and emits one request and one change", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  const state = await read();
  expect(state.checked).toBe(true);
  expect(state.role).toBe("switch");
  await expect(page().getByRole("switch", { name: "Alerts", checked: true })).toHaveCount(1);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
});

test("SWITCH-001 Space on the focused input toggles once on release", async () => {
  await scenarioSpaceToggle();
});

test("SWITCH-001 a pointer click on the input toggles once", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), inputOf());
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
});

test("SWITCH-001 input.click() toggles once like a native activation", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await page().evaluate(() => document.getElementById("s").click());
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
});

test("SWITCH-001 clicking the description does not toggle the switch", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), page().locator("#s-help"));
  expect((await read()).checked).toBe(false);
  expect(events(await log())).toEqual([]);
});

// ---------------------------------------------------------------------------
// SWITCH-002 controlled refusal, synchronous acceptance and later acceptance.
// ---------------------------------------------------------------------------

test("SWITCH-002 a refused controlled request leaves the switch unchecked", async () => {
  await scenarioRefusal();
});

test("SWITCH-002 a host accepting synchronously inside the request commits once", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__acceptSync = true; });
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toEqual(["request:true:input"]);
});

test("SWITCH-002 a later host acceptance converges without a second request", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__refuse = true; });
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  await page().evaluate(() => {
    window.__refuse = false;
    document.getElementById("s-host").options = { checked: true };
  });
  await expect.poll(async () => (await read()).checked).toBe(true);
  expect(requests(await log())).toEqual(["request:true:input"]);
});

test("SWITCH-002 switching control mode throws and leaves the state unchanged", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: true };
  }));
  await ready();
  const outcome = await hostOf().evaluate((el) => {
    try {
      el.options = {};
      return "accepted";
    } catch (error) {
      return { name: error.name, kept: el.options.checked };
    }
  });
  expect(outcome).toEqual({ name: "TypeError", kept: true });
  expect((await read()).checked).toBe(true);
  await suite.mount(`<div id="d-host">${PLAIN_PARTS}</div>`);
  const direct = await page().evaluate(async (url) => {
    const { attachSwitch } = await import(url);
    const handle = attachSwitch(document.getElementById("d-host"), { checked: false });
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

// ---------------------------------------------------------------------------
// SWITCH-003 read-only and disabled, and form submission.
// ---------------------------------------------------------------------------

test("SWITCH-003 disabled suppresses every gesture and submission", async () => {
  await suite.mount(inForm(sw({ host: "disabled" })));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  await inputOf().focus().catch(() => {});
  await page().evaluate(() => document.getElementById("s").click());
  expect((await read()).checked).toBe(false);
  expect(await log()).toEqual([]);
  expect((await read()).tokens).toContain("disabled");
  expect(await formEntries()).not.toContainEqual(["alerts", "enabled"]);
});

test("SWITCH-003 read-only prevents change and keeps focus", async () => {
  await suite.mount(inForm(sw({ host: "readonly" })));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  await inputOf().focus();
  await page().keyboard.press("Space");
  const state = await read();
  expect(state.checked).toBe(false);
  expect(state.ariaReadonly).toBe("true");
  expect(state.tokens).toContain("readonly");
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("s");
  expect(requests(await log())).toEqual([]);
  expect(events(await log())).toEqual([]);
});

test("SWITCH-003 a read-only checked switch still submits", async () => {
  await suite.mount(inForm(sw({ host: "readonly", inputAttrs: "checked" })));
  await ready();
  expect(await formEntries()).toContainEqual(["alerts", "enabled"]);
});

test("SWITCH-003 a switch associated with an external form submits through it", async () => {
  await suite.mount(`<form id="other"></form>${sw({ inputAttrs: 'checked form="other"' })}`);
  await ready();
  const entries = await page().evaluate(() => {
    const other = [...new FormData(document.getElementById("other"))];
    return { other, associated: document.getElementById("s").form?.id ?? null };
  });
  expect(entries.other).toContainEqual(["alerts", "enabled"]);
  expect(entries.associated).toBe("other");
});

test("SWITCH-003 submission encodings match real FormData", async () => {
  const cases = [
    { html: sw({ inputAttrs: "checked" }), expected: [["alerts", "enabled"]] },
    { html: sw({ inputAttrs: "checked", value: null }), expected: [["alerts", "on"]] },
    { html: sw({ inputAttrs: "checked", value: "" }), expected: [["alerts", ""]] },
    { html: sw({ inputAttrs: "checked", name: null }), expected: [] },
    { html: sw({}), expected: [] },
  ];
  for (const { html, expected } of cases) {
    await suite.mount(inForm(html));
    await ready();
    const entries = (await formEntries()).filter(([name]) => name === "alerts");
    expect(entries).toEqual(expected);
  }
});

// ---------------------------------------------------------------------------
// SWITCH-004 validation on the field composition.
// ---------------------------------------------------------------------------

test("SWITCH-004 native required blocks submission until checked", async () => {
  await suite.mount(inForm(sw({ host: "required" })));
  await ready();
  const blocked = await page().evaluate(() => {
    const input = document.getElementById("s");
    return { valueMissing: input.validity.valueMissing, formValid: document.getElementById("f").checkValidity() };
  });
  expect(blocked).toEqual({ valueMissing: true, formValid: false });
  await pointerPress(page(), labelOf());
  expect(await page().evaluate(() => document.getElementById("s").validity.valid)).toBe(true);
});

test("SWITCH-004 aria required marks the input without blocking submission", async () => {
  await suite.mount(inForm(sw({ host: 'required validation-behavior="aria"' })));
  await ready();
  const state = await page().evaluate(() => {
    const input = document.getElementById("s");
    return {
      ariaRequired: input.getAttribute("aria-required"),
      required: input.hasAttribute("required"),
      formValid: document.getElementById("f").checkValidity(),
    };
  });
  expect(state).toEqual({ ariaRequired: "true", required: false, formValid: true });
});

test("SWITCH-004 controlled invalid follows the option only", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { invalid: true };
  }));
  await ready();
  expect((await read()).ariaInvalid).toBe("true");
  expect((await read()).tokens).toContain("invalid");
  expect(await page().evaluate(() => document.getElementById("s-error").hidden)).toBe(true);
  await page().evaluate(() => { document.getElementById("s-host").options = { invalid: false }; });
  expect((await read()).ariaInvalid).toBeNull();
  expect((await read()).tokens).not.toContain("invalid");
});

test("SWITCH-004 validate sees only accepted values", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    const seen = [];
    window.__seen = seen;
    root.querySelector("ui-switch").options = {
      validate: (value) => {
        seen.push(value);
        return value ? true : "Turn on to continue.";
      },
    };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__refuse = true; });
  await pointerPress(page(), labelOf());
  expect(await page().evaluate(() => window.__seen.includes(true))).toBe(false);
  await page().evaluate(() => { window.__refuse = false; });
  await pointerPress(page(), labelOf());
  expect(await page().evaluate(() => window.__seen.at(-1))).toBe(true);
});

test("SWITCH-004 omitted validation options give the compact source behaviour", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  const state = await page().evaluate(() => ({
    required: document.getElementById("s").hasAttribute("required"),
    ariaRequired: document.getElementById("s").getAttribute("aria-required"),
    ariaInvalid: document.getElementById("s").getAttribute("aria-invalid"),
    formValid: document.getElementById("f").checkValidity(),
  }));
  expect(state).toEqual({ required: false, ariaRequired: null, ariaInvalid: null, formValid: true });
  expect((await read()).tokens).not.toContain("invalid");
});

test("SWITCH-004 a host-rendered error is referenced after acknowledgement", async () => {
  await page().evaluate(async (url) => { await import(url); }, FORM_ELEMENT);
  // The error text is rendered by the host, so the error part carries data-ui-content="host".
  const hostError = '<div data-ui-part="error" id="s-error" data-ui-content="host" hidden></div>';
  const markup = sw({ host: "required", error: false }).replace("</ui-switch>", `${hostError}</ui-switch>`);
  await suite.mount(`<ui-form id="uf"><form id="f" data-ui-part="form">${markup}${BUTTONS}</form></ui-form>`);
  await expect(page().locator("#uf")).toHaveAttribute("data-ui-ready", "true");
  await ready();
  await page().evaluate(() => {
    window.__views = [];
    document.getElementById("f").addEventListener("submit", (event) => event.preventDefault());
    document.getElementById("uf").addEventListener("ui-view-change", (event) => {
      window.__views.push(event.detail.revision);
      const { view, revision } = event.detail;
      view.error.replaceChildren(...view.validationErrors.map((text) => Object.assign(document.createElement("em"), { textContent: text })));
      window.__ack = () => document.getElementById("uf").refresh({ viewRevision: revision });
    });
  });
  const errorState = () =>
    page().evaluate(() => {
      const error = document.getElementById("s-error");
      return { hidden: error.hasAttribute("hidden"), text: error.textContent, describedby: document.getElementById("s").getAttribute("aria-describedby") ?? "" };
    });
  await pressGo();
  await expect.poll(() => page().evaluate(() => window.__views.length)).toBeGreaterThan(0);
  const before = await errorState();
  expect(before.hidden).toBe(true);
  expect(before.describedby.split(" ")).not.toContain("s-error");
  await page().evaluate(() => window.__ack());
  await expect.poll(async () => (await errorState()).hidden).toBe(false);
  const after = await errorState();
  expect(after.text).toBe(await page().evaluate(() => document.getElementById("s").validationMessage));
  expect(after.describedby.split(" ")).toContain("s-error");
});

// ---------------------------------------------------------------------------
// SWITCH-005 a host failure does not invent state.
// ---------------------------------------------------------------------------

test("SWITCH-005 a failed host operation leaves the switch free of mixed and result state", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  await page().evaluate(() => {
    const host = document.getElementById("s-host");
    host.addEventListener("ui-value-request", (event) => {
      host.options = { ...host.options, checked: event.detail.value };
      Promise.reject(new Error("network failed")).catch(() => {
        host.options = { ...host.options, checked: false };
      });
    });
  });
  await pointerPress(page(), labelOf());
  await expect.poll(async () => (await read()).checked).toBe(false);
  const state = await read();
  expect(state.tokens).not.toContain("mixed");
  expect(state.tokens).not.toContain("invalid");
  expect(await hostOf().getAttribute("data-ui-activity")).toBeNull();
  expect(await hostOf().getAttribute("data-ui-result")).toBeNull();
});

test("SWITCH-005 invalid appears only when the host sets it", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  expect((await read()).tokens).not.toContain("invalid");
  await page().evaluate(() => { document.getElementById("s-host").options = { checked: false, invalid: true }; });
  expect((await read()).tokens).toContain("invalid");
  expect((await read()).ariaInvalid).toBe("true");
});

// ---------------------------------------------------------------------------
// SWITCH-006 reset of uncontrolled and controlled defaults.
// ---------------------------------------------------------------------------

test("SWITCH-006 an uncontrolled reset restores defaultChecked with one change", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  await pointerPress(page(), page().locator("#rs"));
  await expect.poll(async () => (await log()).filter((e) => e === "valuechange:true:reset").length).toBe(1);
  expect((await read()).checked).toBe(true);
  expect(requests(await log()).filter((e) => e.endsWith(":reset"))).toEqual([]);
});

test("SWITCH-006 a controlled reset proposes the native default", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false, defaultChecked: true };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__refuse = true; });
  await pointerPress(page(), page().locator("#rs"));
  await expect.poll(async () => (await log()).includes("request:true:reset")).toBe(true);
  await expect.poll(async () => (await read()).checked).toBe(false);
  await page().evaluate(() => {
    window.__refuse = false;
    document.getElementById("s-host").options = { checked: true, defaultChecked: true };
  });
  await expect.poll(async () => (await read()).checked).toBe(true);
});

test("SWITCH-006 a cancelled reset keeps the switch unchanged", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })));
  await ready();
  await watch();
  await page().evaluate(() => {
    document.getElementById("f").addEventListener("reset", (event) => event.preventDefault());
  });
  await pointerPress(page(), labelOf());
  await pointerPress(page(), page().locator("#rs"));
  expect((await read()).checked).toBe(false);
  expect(events(await log()).filter((e) => e.endsWith(":reset"))).toEqual([]);
  expect(events(await log())).toContain("valuechange:false:input");
});

test("SWITCH-006 the submitted string is independent of the boolean", async () => {
  await suite.mount(inForm(sw({ inputAttrs: "checked" })));
  await ready();
  await pointerPress(page(), labelOf());
  expect((await formEntries()).filter(([n]) => n === "alerts")).toEqual([]);
  await pointerPress(page(), page().locator("#rs"));
  await expect.poll(async () => (await read()).checked).toBe(true);
  expect(await page().evaluate(() => document.getElementById("s").value)).toBe("enabled");
  expect(await formEntries()).toContainEqual(["alerts", "enabled"]);
});

// ---------------------------------------------------------------------------
// SWITCH-007 initialisation and upgrade.
// ---------------------------------------------------------------------------

test("SWITCH-007 full markup gives the switch its name, role and relationships", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await expect(page().getByRole("switch", { name: "Alerts" })).toHaveAccessibleDescription("Receive notifications.");
  expect((await read()).role).toBe("switch");
});

test("SWITCH-007 options assigned before upgrade are recovered", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    // Build the markup in an inert document, which has no custom element definitions, so the
    // element is genuinely un-upgraded when the option is assigned. Adoption does not upgrade it:
    // the upgrade happens on connection, and the element recovers the own property then.
    const inert = document.implementation.createHTMLDocument("");
    inert.body.innerHTML = root.innerHTML;
    const element = inert.querySelector("ui-switch");
    window.__upgradedBefore = element instanceof customElements.get("ui-switch");
    element.options = { defaultChecked: true };
    root.innerHTML = "";
    root.append(document.adoptNode(inert.querySelector("form")));
  }));
  expect(await page().evaluate(() => window.__upgradedBefore)).toBe(false);
  await ready();
  expect((await read()).checked).toBe(true);
});

test("SWITCH-007 readiness waits for the input part", async () => {
  await suite.mount(`<ui-switch id="s-host"><label data-ui-part="label">Alerts</label></ui-switch>`);
  expect(await hostOf().getAttribute("data-ui-ready")).toBe("false");
  await page().evaluate(() => {
    const label = document.querySelector("#s-host label");
    label.insertAdjacentHTML("afterbegin", '<input id="s" type="checkbox" role="switch" data-ui-part="input" name="alerts"> ');
  });
  await ready();
});

test("SWITCH-007 a non-checkbox input is reported and stays unready", async () => {
  await suite.mount(`<ui-switch id="s-host"><label data-ui-part="label"><input id="s" type="text" data-ui-part="input"> Alerts</label></ui-switch>`);
  await expect.poll(async () => (await suite.consumeBrowserErrors(/cannot be type "text"/)).length).toBe(1);
  expect(await hostOf().getAttribute("data-ui-ready")).toBe("false");
});

// ---------------------------------------------------------------------------
// SWITCH-008 snapshot replacement and parts.
// ---------------------------------------------------------------------------

test("SWITCH-008 a complete snapshot replaces every omitted option", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = {
      disabled: true,
      readOnly: true,
      required: true,
      invalid: true,
      defaultChecked: true,
      validate: () => true,
    };
  }));
  await ready();
  expect((await read()).checked).toBe(true);
  await page().evaluate(() => { document.getElementById("s-host").options = {}; });
  const state = await read();
  expect(state.checked).toBe(false);
  expect(state.ariaReadonly).toBeNull();
  expect(state.ariaInvalid).toBeNull();
  expect(await page().evaluate(() => {
    const input = document.getElementById("s");
    return { disabled: input.disabled, required: input.required, checkedAttr: input.hasAttribute("checked") };
  })).toEqual({ disabled: false, required: false, checkedAttr: false });
});

test("SWITCH-008 replaced parts reconcile after refresh and nested parts stay excluded", async () => {
  await suite.mount(inForm(sw({ inputAttrs: 'aria-describedby="host-note"' })));
  await ready();
  await page().evaluate(() => {
    document.getElementById("s-help").remove();
    document.getElementById("s-host").insertAdjacentHTML("beforeend", '<span data-ui-part="description" id="s-help2">New help.</span>');
    document.getElementById("s-host").insertAdjacentHTML("beforeend", '<div data-ui-root><span data-ui-part="description" id="nested-help">Nested.</span></div>');
    document.getElementById("s-host").refresh();
  });
  await expect.poll(async () => (await read()).ariaDescribedby).toContain("s-help2");
  const described = (await read()).ariaDescribedby ?? "";
  expect(described).toContain("host-note");
  expect(described.split(" ")).not.toContain("s-help");
  expect(described).not.toContain("nested-help");
});

test("SWITCH-008 one user action produces one request and one change", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  await page().evaluate(() => { document.getElementById("s-host").options = {}; });
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
});

// ---------------------------------------------------------------------------
// SWITCH-009 controlled value channels.
// ---------------------------------------------------------------------------

test("SWITCH-009 the checked channel commits, submits and projects the same value", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: false };
  }));
  await ready();
  await watch();
  await page().evaluate(() => { window.__refuse = true; });
  await pointerPress(page(), labelOf());
  await page().evaluate(() => { window.__refuse = false; window.__acceptSync = true; });
  await pointerPress(page(), labelOf());
  await page().evaluate(() => { window.__acceptSync = false; document.getElementById("s-host").options = { checked: false }; });
  const state = await read();
  expect(state.checked).toBe(false);
  expect(state.tokens).not.toContain("checked");
  expect(await formEntries()).not.toContainEqual(["alerts", "enabled"]);
  expect(requests(await log())).toHaveLength(2);
});

// ---------------------------------------------------------------------------
// SWITCH-010 disconnect and reconnect.
// ---------------------------------------------------------------------------

test("SWITCH-010 disconnecting during a press leaves no stale listener", async () => {
  await scenarioDisconnect();
});

test("SWITCH-010 a late acceptance on a detached handle does not affect a new attachment", async () => {
  await suite.mount(`<div id="d-host"><label data-ui-part="label"><input id="d" type="checkbox" data-ui-part="input" name="alerts" value="enabled"> Alerts</label><span data-ui-part="description">Help.</span></div>`);
  const outcome = await page().evaluate(async (url) => {
    const { attachSwitch } = await import(url);
    const root = document.getElementById("d-host");
    const first = attachSwitch(root, { checked: false });
    first.destroy();
    first.update({ checked: true });
    const second = attachSwitch(root, { checked: false });
    const result = second.checked;
    second.destroy();
    return result;
  }, BEHAVIOUR);
  expect(outcome).toBe(false);
});

test("SWITCH-010 a pending reset task is dropped when the switch is removed", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  await page().evaluate(() => {
    document.getElementById("f").addEventListener("reset", () => document.getElementById("s-host").remove(), { once: true });
    document.getElementById("rs").click();
  });
  await page().evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(events(await log()).filter((e) => e.startsWith("valuechange") && e.endsWith(":reset"))).toEqual([]);
});

test("SWITCH-010 reconnect starts from the control's checkedness", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await pointerPress(page(), labelOf());
  await disconnectAndReconnect();
  await ready();
  expect((await read()).checked).toBe(true);
  expect((await read()).tokens).toContain("checked");
});

// ---------------------------------------------------------------------------
// SWITCH-011 independence, destroy and nested composition.
// ---------------------------------------------------------------------------

test("SWITCH-011 two switches keep their values, parts and events separate", async () => {
  await suite.mount(inForm(sw({ id: "s", name: "alerts" }) + sw({ id: "t", name: "news", label: "News", description: "Weekly." })));
  await ready("s");
  await ready("t");
  await watch("s");
  await watch("t");
  await pointerPress(page(), labelOf("s"));
  expect((await read("s")).checked).toBe(true);
  expect((await read("t")).checked).toBe(false);
  expect(events(await log())).toEqual(["request:true:input", "valuechange:true:input"]);
  expect(await page().evaluate(() => window.__log.length)).toBeGreaterThan(0);
});

test("SWITCH-011 destroy restores only controller-owned attributes that still match", async () => {
  await scenarioDestroy();
});

test("SWITCH-011 a switch inside a form resets with it and is not bound by ui-form", async () => {
  await page().evaluate(async (url) => { await import(url); }, FORM_ELEMENT);
  await suite.mount(`<ui-form id="uf"><form id="f" data-ui-part="form">${sw({ inputAttrs: "checked" })}<input id="note" name="note" value="n" data-ui-part="input"><button type="reset" id="rs">Reset</button></form></ui-form>`);
  await ready();
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  await pointerPress(page(), page().locator("#rs"));
  await expect.poll(async () => (await read()).checked).toBe(true);
  await expect(page().locator("#uf")).toHaveAttribute("data-ui-ready", "true");
});

// ---------------------------------------------------------------------------
// SWITCH-012 repeatability and alternative order.
// ---------------------------------------------------------------------------

test("SWITCH-012 the case sequence repeats on one page with the same outcomes", async () => {
  for (let pass = 0; pass < 2; pass++) {
    await scenarioSpaceToggle();
    await scenarioRefusal();
    await scenarioDisconnect();
    await scenarioDestroy();
  }
});

test("SWITCH-012 a reversed order of the interaction cases gives the same outcomes", async () => {
  await scenarioDestroy();
  await scenarioDisconnect();
  await scenarioRefusal();
  await scenarioSpaceToggle();
});

// ---------------------------------------------------------------------------
// SWITCH-101 onward: enter filtering, measured engine facts, press phases,
// role ownership, owned writes, defaults, read-only fallback, dirty and touched,
// native events, invalid options, duplicate parts and host listener errors.
// ---------------------------------------------------------------------------

test("SWITCH-101 Enter never toggles the switch or emits a press", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  // Enter on a checkbox inside a form submits it natively; the fixture stops that navigation.
  await page().evaluate(() => {
    document.getElementById("f").addEventListener("submit", (event) => {
      event.preventDefault();
      window.__submits = (window.__submits ?? 0) + 1;
    });
  });
  await inputOf().focus();
  await page().keyboard.press("Enter");
  expect((await read()).checked).toBe(false);
  expect(await log()).toEqual([]);
});

test("SWITCH-101 the input is exposed as a switch whose checked state follows the toggle", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await expect(page().getByRole("switch", { name: "Alerts", checked: false })).toHaveCount(1);
  await pointerPress(page(), labelOf());
  await expect(page().getByRole("switch", { name: "Alerts", checked: true })).toHaveCount(1);
});

test("SWITCH-101 aria-readonly is present on a read-only switch and the exposure is recorded", async () => {
  await suite.mount(inForm(sw({ host: "readonly" })));
  await ready();
  expect((await read()).ariaReadonly).toBe("true");
  const snapshot = await page().getByRole("switch", { name: "Alerts" }).ariaSnapshot();
  expect(snapshot).toContain("switch");
  expect(snapshot).toContain("Alerts");
});

test("SWITCH-101 Space toggles on key release, not on key press", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await inputOf().focus();
  await page().keyboard.down("Space");
  expect((await read()).checked).toBe(false);
  await page().keyboard.up("Space");
  expect((await read()).checked).toBe(true);
});

test("SWITCH-101 a native activation fires click, input and change in that order", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), inputOf());
  const order = (await log()).filter((e) => e.startsWith("native:")).map((e) => e.split(":")[1]);
  expect(order).toEqual(["click", "input", "change"]);
});

// ---------------------------------------------------------------------------
// SWITCH-102 press phases.
// ---------------------------------------------------------------------------

test("SWITCH-102 pointer and Space presses emit phases", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  const pointer = await log();
  expect(pointer).toContain("press:start:mouse");
  expect(pointer).toContain("press:change:true:mouse");
  await inputOf().focus();
  await page().keyboard.press("Space");
  expect((await log()).some((e) => e.startsWith("press:") && e.endsWith(":keyboard"))).toBe(true);
});

test("SWITCH-102 disabled emits no press phases", async () => {
  await suite.mount(inForm(sw({ host: "disabled" })));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  expect((await log()).filter((e) => e.startsWith("press:"))).toEqual([]);
});

test("SWITCH-102 a read-only switch reports no press phases and never shows pressed for a pointer", async () => {
  await suite.mount(inForm(sw({ host: "readonly" })));
  await ready();
  await watch();
  await pointerPress(page(), labelOf(), { release: false });
  expect((await read()).tokens).not.toContain("pressed");
  await page().mouse.up();
  expect((await log()).filter((e) => e.startsWith("press:"))).toEqual([]);
  expect((await read()).checked).toBe(false);
});

test("SWITCH-102 a read-only switch reports no press phases and never shows pressed for Space", async () => {
  await suite.mount(inForm(sw({ host: "readonly" })));
  await ready();
  await watch();
  await inputOf().focus();
  await page().keyboard.down("Space");
  expect((await read()).tokens).not.toContain("pressed");
  await page().keyboard.up("Space");
  expect((await log()).filter((e) => e.startsWith("press:"))).toEqual([]);
  expect((await read()).checked).toBe(false);
});

test("SWITCH-102 a label press focuses the input in Chromium and Firefox and not in WebKit (engine difference)", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await pointerPress(page(), labelOf());
  const focused = await page().evaluate(() => document.activeElement?.id === "s");
  // Native focus on a mouse press, as checkbox SD-9 records. The contract keeps native focus, so the expectation follows each engine.
  expect(focused).toBe(test.info().project.name !== "webkit");
});

// ---------------------------------------------------------------------------
// SWITCH-103 role and ARIA ownership.
// ---------------------------------------------------------------------------

test("SWITCH-103 the role is written at attach and removed on destroy when unchanged", async () => {
  await suite.mount(inForm(sw({ role: false })));
  await ready();
  expect((await read()).role).toBe("switch");
  await page().evaluate(() => { window.__ctl = document.getElementById("s"); });
  const hostHandle = await hostOf().elementHandle();
  await page().evaluate((el) => el.remove(), hostHandle);
  expect(await page().evaluate(() => window.__ctl.hasAttribute("role"))).toBe(false);
});

test("SWITCH-103 a host-changed role survives destroy", async () => {
  await scenarioDestroy();
});

test("SWITCH-103 aria-checked is never written on any path", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })));
  await ready();
  await pointerPress(page(), labelOf());
  await pointerPress(page(), page().locator("#rs"));
  await page().evaluate(() => { document.getElementById("s-host").options = { defaultChecked: true }; });
  expect(await page().evaluate(() => document.getElementById("s").hasAttribute("aria-checked"))).toBe(false);
});

// ---------------------------------------------------------------------------
// SWITCH-104 owned writes by black-box diff.
// ---------------------------------------------------------------------------

test("SWITCH-104 the controller never changes host-owned attributes", async () => {
  await suite.mount(inForm(sw({ inputAttrs: 'tabindex="0" class="host"' })));
  await ready();
  const snapshot = () =>
    page().evaluate(() => {
      const input = document.getElementById("s");
      return ["name", "value", "form", "id", "tabindex", "autofocus", "class", "style"].map((n) => [n, input.getAttribute(n)]);
    });
  const before = await snapshot();
  await pointerPress(page(), labelOf());
  await page().evaluate(() => { document.getElementById("s-host").options = { defaultChecked: true }; });
  await disconnectAndReconnect();
  await ready();
  expect(await snapshot()).toEqual(before);
});

// ---------------------------------------------------------------------------
// SWITCH-105 defaultChecked ownership.
// ---------------------------------------------------------------------------

test("SWITCH-105 destroy does not flip checked when the control is unchecked", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })));
  await ready();
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  await page().evaluate(() => { window.__ctl = document.getElementById("s"); });
  const hostHandle = await hostOf().elementHandle();
  await page().evaluate((el) => el.remove(), hostHandle);
  expect(await page().evaluate(() => window.__ctl.checked)).toBe(false);
  expect(await page().evaluate(() => window.__ctl.hasAttribute("checked"))).toBe(false);
});

test("SWITCH-105 a host edit to the checked attribute survives destroy", async () => {
  await suite.mount(inForm(sw({ host: "default-checked" })));
  await ready();
  await page().evaluate(() => {
    window.__ctl = document.getElementById("s");
    window.__ctl.setAttribute("checked", "host");
  });
  const hostHandle = await hostOf().elementHandle();
  await page().evaluate((el) => el.remove(), hostHandle);
  expect(await page().evaluate(() => window.__ctl.getAttribute("checked"))).toBe("host");
});

// ---------------------------------------------------------------------------
// SWITCH-106 mixed is never projected.
// ---------------------------------------------------------------------------

test("SWITCH-106 mixed is never projected and indeterminate is untouched", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await page().evaluate(() => { document.getElementById("s").indeterminate = true; });
  await pointerPress(page(), labelOf());
  expect((await read()).tokens).not.toContain("mixed");
  expect(await page().evaluate(() => document.getElementById("s").indeterminate)).toBe(false);
});

// ---------------------------------------------------------------------------
// SWITCH-107 read-only fallback when the click guard is bypassed.
// ---------------------------------------------------------------------------

test("SWITCH-107 read-only restores through the input fallback when click is bypassed", async () => {
  await suite.mount(inForm(sw({ host: "readonly" })), (fixture) => fixture.evaluate((root) => {
    root.querySelector("#s").addEventListener("click", (event) => event.stopImmediatePropagation());
  }));
  await ready();
  await watch();
  await pointerPress(page(), labelOf());
  expect((await read()).checked).toBe(false);
  expect(requests(await log())).toEqual([]);
});

// ---------------------------------------------------------------------------
// SWITCH-108 dirty and touched.
// ---------------------------------------------------------------------------

test("SWITCH-108 dirty follows the default baseline", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await pointerPress(page(), labelOf());
  expect((await read()).tokens).toContain("dirty");
  await pointerPress(page(), labelOf());
  expect((await read()).tokens).not.toContain("dirty");
});

test("SWITCH-108 touched follows a live edit and reset clears it", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await inputOf().focus();
  await page().keyboard.press("Space");
  await page().locator("#before-fixture").focus();
  expect((await read()).tokens).toContain("touched");
  await pointerPress(page(), page().locator("#rs"));
  await expect.poll(async () => (await read()).tokens).not.toContain("touched");
});

// ---------------------------------------------------------------------------
// SWITCH-109 native focus and keys pass through.
// ---------------------------------------------------------------------------

test("SWITCH-109 focus and arrow keys pass through as native events only", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await page().evaluate(() => {
    window.__focus = 0;
    window.__keys = 0;
    const input = document.getElementById("s");
    input.addEventListener("focus", () => { window.__focus += 1; });
    input.addEventListener("keydown", () => { window.__keys += 1; });
  });
  await inputOf().focus();
  await page().keyboard.press("ArrowDown");
  expect(await page().evaluate(() => [window.__focus, window.__keys])).toEqual([1, 1]);
  expect(requests(await log())).toEqual([]);
});

// ---------------------------------------------------------------------------
// SWITCH-110 invalid option values.
// ---------------------------------------------------------------------------

test("SWITCH-110 a non-boolean checked option is reported and stays unready", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { checked: null };
  }));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/checked must be a boolean/)).length).toBe(1);
  expect(await hostOf().getAttribute("data-ui-ready")).toBe("false");
});

test("SWITCH-110 an unknown validation behaviour is reported and stays unready", async () => {
  await suite.mount(inForm(sw()), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-switch").options = { validationBehavior: "maybe" };
  }));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/validationBehavior must be/)).length).toBe(1);
  expect(await hostOf().getAttribute("data-ui-ready")).toBe("false");
});

// ---------------------------------------------------------------------------
// SWITCH-111 duplicate input part.
// ---------------------------------------------------------------------------

test("SWITCH-111 two input parts are reported and stay unready", async () => {
  await suite.mount(`<ui-switch id="s-host"><label data-ui-part="label"><input id="s" type="checkbox" data-ui-part="input"> <input id="t" type="checkbox" data-ui-part="input"> Alerts</label></ui-switch>`);
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one input part/)).length).toBe(1);
  expect(await hostOf().getAttribute("data-ui-ready")).toBe("false");
  const direct = await page().evaluate(async (url) => {
    const { attachSwitch } = await import(url);
    const root = document.getElementById("s-host");
    try {
      attachSwitch(root, {});
      return "attached";
    } catch (error) {
      return error.message;
    }
  }, BEHAVIOUR);
  expect(direct).toMatch(/Expected one input part/);
});

// ---------------------------------------------------------------------------
// SWITCH-112 a throwing host listener is reported and the change still commits.
// ---------------------------------------------------------------------------

test("SWITCH-112 a throwing request listener is reported and the change still commits", async () => {
  await suite.mount(inForm(sw()));
  await ready();
  await watch();
  await page().evaluate(() => {
    document.getElementById("s-host").addEventListener("ui-value-request", () => {
      throw new Error("listener boom");
    });
  });
  await pointerPress(page(), labelOf());
  await expect.poll(async () => (await suite.consumeBrowserErrors(/listener boom/)).length).toBeGreaterThan(0);
  expect((await read()).checked).toBe(true);
  expect(events(await log())).toContain("valuechange:true:input");
});
