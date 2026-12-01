// NumberField family: ui-number-field and attachNumberField over the text field, the button and
// the group. One file, one page per engine (contract section 9). Every case title starts with its
// requirement ID. Fixtures carry no style, script or stylesheet.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/number-field.js",
  tags: ["ui-number-field"],
  styleOwnership: [],
  controlledClock: true,
  contextOptions: { hasTouch: true },
  verifyReleased: expectReleased,
});

const page = () => suite.page;
const host = (id = "n") => page().locator(`#${id}-host`);
const input = (id = "n") => page().locator(`#${id}`);
const inc = (id = "n") => page().locator(`#${id}-host [data-ui-part="increment"]`);
const dec = (id = "n") => page().locator(`#${id}-host [data-ui-part="decrement"]`);
const blurAll = () => page().locator("#before-fixture").focus();
const value = (id = "n") => host(id).evaluate((el) => (Number.isNaN(el.value) ? "NaN" : el.value));
const logOf = (id = "n") => host(id).evaluate((el) => el.__log.slice());
const count = (id = "n", prefix) => host(id).evaluate((el, p) => el.__log.filter((line) => line.startsWith(p)).length, prefix);

// ---------------------------------------------------------------------------
// Fixture builders: markup only.
// ---------------------------------------------------------------------------

const field = ({
  id = "n",
  value: initial = "",
  attrs = "",
  lang = "",
  label = "Quantity",
  steppers = true,
  group = true,
  status = true,
  inputAttrs = "",
} = {}) => {
  const langAttr = lang ? `lang="${lang}"` : "";
  const inner =
    `<label for="${id}" data-ui-part="label">${label}</label>` +
    (group
      ? `<div data-ui-part="group">` +
        (steppers ? `<button type="button" id="${id}-dec" data-ui-part="decrement">−</button>` : "") +
        `<input id="${id}" name="${id}" data-ui-part="input" ${inputAttrs}>` +
        (steppers ? `<button type="button" id="${id}-inc" data-ui-part="increment">+</button>` : "") +
        `</div>`
      : `<input id="${id}" name="${id}" data-ui-part="input" ${inputAttrs}>`) +
    (status ? `<span data-ui-part="status"></span>` : "") +
    `<span data-ui-part="error" hidden></span>`;
  const defaultAttr = initial === "" ? "" : `default-value="${initial}"`;
  return `<ui-number-field id="${id}-host" ${langAttr} ${defaultAttr} ${attrs}>${inner}</ui-number-field>`;
};

// Logs the element's own ui-* events. Installed on elements inside the fixture, so they go with it.
const instrument = (root, config = {}) => {
  for (const el of root.querySelectorAll("ui-number-field")) {
    el.__log = [];
    el.__policy = config.policy ?? "none";
    if (config.options) el.options = config.options;
    for (const name of ["ui-value-request", "ui-value-change", "ui-input-request"]) {
      el.addEventListener(name, (event) => {
        const d = event.detail ?? {};
        const shown = Number.isNaN(d.value) ? "NaN" : d.value;
        el.__log.push(`${name.replace("ui-", "")}:${d.reason ?? ""}:${shown}`);
        if (name === "ui-value-request" && el.__policy === "refuse") event.preventDefault();
        if (name === "ui-input-request" && el.__policy === "refuse-input") event.preventDefault();
      });
    }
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

// Types into the focused input, then blurs so the commit happens.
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
// NUMBER-FIELD-001: partial text
// ---------------------------------------------------------------------------

for (const { lang, partials } of [
  { lang: "en-US", partials: ["-", "-1", "1.", "-1."] },
  { lang: "de-DE", partials: ["-", "-1", "1,", "-1,"] },
]) {
  test(`NUMBER-FIELD-001 (a) partial text ${JSON.stringify(partials)} is kept in ${lang} while the number is not committed`, async () => {
    await mount(field({ lang }));
    for (const text of partials) {
      await input().click();
      await input().fill("");
      await page().keyboard.type(text);
      await expect(input()).toHaveValue(text);
    }
    expect(await value()).toBe("NaN");
  });
}

test("NUMBER-FIELD-001 (b) a letter is refused and the text reverts to the last accepted text", async () => {
  await mount(field({ value: "12" }));
  await input().click();
  await input().press("End");
  await page().keyboard.type("a");
  await expect(input()).toHaveValue("12");
});

// Synthetic composition, as text-field's spec does (protocol evidence only, not IME conformance).
const composeIn = (el, text) => {
  el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, composed: true }));
  el.value = text;
  el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertCompositionText", data: text, isComposing: true }));
  el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, composed: true, data: text }));
};

test("NUMBER-FIELD-001 (d) an IME composition that is not a valid number is refused, and a valid one is kept", async () => {
  await mount(field({ value: "12" }));
  await input().click();
  await input().press("End");
  await input().evaluate(composeIn, "12a");
  await expect(input()).toHaveValue("12");
  await input().evaluate(composeIn, "123");
  await expect(input()).toHaveValue("123");
});

test("NUMBER-FIELD-001 (c) a valid number is accepted and formatted on blur", async () => {
  await mount(field({ value: "" }));
  await typeAndBlur("n", "1234");
  await expect(input()).toHaveValue("1,234");
  expect(await value()).toBe(1234);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-002: bounds
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-002 (a) snap clamps to the maximum on commit", async () => {
  await mount(field({ attrs: 'max-value="10" min-value="0"' }));
  await typeAndBlur("n", "20");
  expect(await value()).toBe(10);
  await expect(input()).toHaveValue("10");
});

for (const { min, typed, expected } of [
  { min: -3, typed: "-9", expected: -3 },
  { min: 1, typed: "0", expected: 1 },
]) {
  test(`NUMBER-FIELD-002 (a) snap clamps ${typed} to the minimum ${min} on commit`, async () => {
    await mount(field({ attrs: `min-value="${min}"` }));
    await typeAndBlur("n", typed);
    expect(await value()).toBe(expected);
  });
}

test("NUMBER-FIELD-002 (b) validate keeps an out-of-range value and reports it invalid", async () => {
  await mount(field({ attrs: 'max-value="10" commit-behavior="validate"' }));
  await typeAndBlur("n", "20");
  expect(await value()).toBe(20);
  expect(await host().evaluate((el) => el.getAttribute("data-ui-state") ?? "")).toContain("invalid");
});

test("NUMBER-FIELD-002 (c) a value exactly on a bound is kept unchanged", async () => {
  await mount(field({ attrs: 'min-value="0" max-value="10"' }));
  await typeAndBlur("n", "10");
  expect(await value()).toBe(10);
  await typeAndBlur("n", "0");
  expect(await value()).toBe(0);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-003: step alignment
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-003 (a) the step aligns from the supplied minimum", async () => {
  await mount(field({ attrs: 'min-value="1" step="2"' }));
  await typeAndBlur("n", "4");
  expect(await value()).toBe(5);
});

test("NUMBER-FIELD-003 (b) without a minimum the step base is zero", async () => {
  await mount(field({ attrs: 'step="0.5"' }));
  await typeAndBlur("n", "1.3");
  expect(await value()).toBe(1.5);
});

test("NUMBER-FIELD-003 (c) a fractional step rounds to its precision", async () => {
  await mount(field({ attrs: 'step="0.25"' }));
  await typeAndBlur("n", "1.1");
  expect(await value()).toBe(1);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-004: locale, format, digits and paste
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-004 (a) de-DE parses 1.234,5 and formats it back", async () => {
  await mount(field({ lang: "de-DE" }));
  await typeAndBlur("n", "1.234,5");
  expect(await value()).toBe(1234.5);
  await expect(input()).toHaveValue("1.234,5");
});

test("NUMBER-FIELD-004 (b) percent style parses and formats", async () => {
  await mount(field({}), { options: { formatOptions: { style: "percent" } } });
  await typeAndBlur("n", "50");
  expect(await value()).toBe(0.5);
  await expect(input()).toHaveValue("50%");
});

test("NUMBER-FIELD-004 (c) Arabic-Indic digits are parsed", async () => {
  await mount(field({ lang: "ar-EG" }));
  await typeAndBlur("n", "١٢");
  expect(await value()).toBe(12);
});

test("NUMBER-FIELD-004 (d) a whole-field paste is committed directly", async () => {
  await mount(field({ value: "1" }));
  await input().click();
  // Firefox ignores the clipboardData member of the ClipboardEvent constructor, so the data is attached to the
  // event explicitly. The controller reads it through the same property in every engine.
  await input().evaluate((el) => {
    el.select();
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { getData: () => "2500" } });
    el.dispatchEvent(event);
  });
  await expect(input()).toHaveValue("2,500");
  expect(await value()).toBe(2500);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-005: one numeric scale
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-005 (a) the steppers and the keys move the same scale", async () => {
  await mount(field({ value: "3", attrs: 'min-value="0" max-value="9"' }));
  await inc().click();
  expect(await value()).toBe(4);
  await dec().click();
  expect(await value()).toBe(3);
  await input().focus();
  for (const [key, expected] of [
    ["ArrowUp", 4],
    ["PageUp", 5],
    ["ArrowDown", 4],
    ["PageDown", 3],
    ["End", 9],
    ["Home", 0],
  ]) {
    await page().keyboard.press(key);
    expect(await value(), key).toBe(expected);
  }
});

test("NUMBER-FIELD-005 (b) a wheel with deltaY > 0 increments and the page is not scrolled", async () => {
  await mount(field({ value: "2" }));
  await input().focus();
  const prevented = await dispatchWheel("n", { deltaY: 100, deltaX: 0 });
  expect(prevented).toBe(true);
  expect(await value()).toBe(3);
});

test("NUMBER-FIELD-005 (c) a horizontal-dominant wheel is prevented but does not step", async () => {
  await mount(field({ value: "2" }));
  await input().focus();
  const prevented = await dispatchWheel("n", { deltaY: 5, deltaX: 100 });
  expect(prevented).toBe(true);
  expect(await value()).toBe(2);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-006: wheel gating and pointer repeat
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-006 (a) the wheel does not step when wheel-disabled or when the field lacks focus", async () => {
  await mount(field({ value: "2", attrs: "wheel-disabled" }));
  await input().focus();
  expect(await dispatchWheel("n", { deltaY: 100 })).toBe(false);
  expect(await value()).toBe(2);
  await host().evaluate((el) => {
    el.options = { ...el.options, wheelDisabled: false };
  });
  await blurAll();
  expect(await dispatchWheel("n", { deltaY: 100 })).toBe(false);
  expect(await value()).toBe(2);
});

test("NUMBER-FIELD-006 (b) a held pointer repeats after 400 ms, then every 60 ms, and stops on release", async () => {
  await mount(field({ value: "0" }));
  await pointerPress(page(), inc(), { release: false });
  expect(await value()).toBe(1);
  await suite.advance(400);
  expect(await value()).toBe(2);
  await suite.advance(60);
  expect(await value()).toBe(3);
  await page().mouse.up();
  await suite.advance(500);
  expect(await value()).toBe(3);
});

test("NUMBER-FIELD-006 (c) disabling the field during a held repeat stops the repeat", async () => {
  await mount(field({ value: "0" }));
  await pointerPress(page(), inc(), { release: false });
  await host().evaluate((el) => {
    el.options = { ...el.options, disabled: true };
  });
  await suite.advance(1000);
  expect(await value()).toBe(1);
  await page().mouse.up();
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-007: host replacement and controlled rejection
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-007 (a) a host value that arrives during an edit makes the stale commit do nothing", async () => {
  await mount(field({ value: "5" }), { options: { value: 5 } });
  await input().click();
  await input().fill("");
  await page().keyboard.type("7");
  await host().evaluate((el) => {
    el.options = { ...el.options, value: 9 };
  });
  await expect(input()).toHaveValue("9");
  await blurAll();
  expect(await count("n", "value-request:commit")).toBe(0);
  expect(await value()).toBe(9);
});

test("NUMBER-FIELD-007 (b) a controlled rejection keeps the accepted number and shows its text", async () => {
  await mount(field({ value: "5" }), { policy: "refuse", options: { value: 5 } });
  await typeAndBlur("n", "7");
  expect(await value()).toBe(5);
  await expect(input()).toHaveValue("5");
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-008: empty, required and submission
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-008 (a) an empty commit is NaN and never zero", async () => {
  await mount(field({ value: "4" }));
  await typeAndBlur("n", "");
  expect(await value()).toBe("NaN");
  expect(await count("n", "value-request:commit:NaN")).toBe(1);
});

test("NUMBER-FIELD-008 (b) required reports valueMissing for an empty field", async () => {
  await mount(field({ attrs: "required" }));
  expect(await input().evaluate((el) => el.validity.valueMissing)).toBe(true);
});

test("NUMBER-FIELD-008 (c) the form receives the number, and an empty field submits an empty value", async () => {
  await mount(`<form id="f">${field({ value: "1234" })}</form>`);
  await typeAndBlur("n", "1234");
  const submitted = await page().evaluate(() => new FormData(document.getElementById("f")).get("n"));
  expect(submitted).toBe("1234");
  await input().fill("");
  const emptySubmitted = await page().evaluate(() => new FormData(document.getElementById("f")).get("n"));
  expect(emptySubmitted).toBe("");
});

test("NUMBER-FIELD-008 (d) the name moves to a controller-owned hidden input, follows disabled, and returns on destroy", async () => {
  await mount(`<form id="f">${field({ value: "2" })}</form>`);
  expect(await input().getAttribute("name")).toBeNull();
  const hidden = page().locator('#n-host input[type="hidden"][data-ui-generated="number-field"]');
  await expect(hidden).toHaveAttribute("name", "n");
  await expect(hidden).toHaveValue("2");
  await host().evaluate((el) => {
    el.options = { ...el.options, disabled: true };
  });
  await expect(hidden).toBeDisabled();
  const restored = await page().evaluate(() => {
    const el = document.getElementById("n-host");
    const visible = document.getElementById("n");
    el.remove();
    return visible.getAttribute("name");
  });
  expect(restored).toBe("n");
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-009: reset, names and one notification per operation
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-009 (a) a form reset restores the default value", async () => {
  await mount(`<form id="f">${field({ value: "3" })}</form>`);
  await inc().click();
  await inc().click();
  expect(await value()).toBe(5);
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(() => value()).toBe(3);
  await expect(page().locator('#n-host input[type="hidden"]')).toHaveValue("3");
  const submitted = await page().evaluate(() => new FormData(document.getElementById("f")).get("n"));
  expect(submitted).toBe("3");
});

test("NUMBER-FIELD-009 (b) the stepper names carry the field label", async () => {
  await mount(field({ label: "Quantity" }));
  await expect(inc()).toHaveAttribute("aria-label", "Increase Quantity");
  await expect(dec()).toHaveAttribute("aria-label", "Decrease Quantity");
});

test("NUMBER-FIELD-009 (d) a step announces the new value in the announcer region", async () => {
  await mount(field({ value: "1" }));
  await inc().click();
  await expect(page().locator("#n-host [data-ui-part=\"status\"]")).toHaveText("2");
  await inc().click();
  await expect(page().locator("#n-host [data-ui-part=\"status\"]")).toHaveText("3");
});

test("NUMBER-FIELD-009 (e) without a status part nothing is announced and nothing is created", async () => {
  await mount(field({ value: "1", status: false }));
  const before = await host().evaluate((el) => el.querySelectorAll("*").length);
  await inc().click();
  await dec().click();
  expect(await value()).toBe(1);
  expect(await page().locator("#n-host [data-ui-part=\"status\"]").count()).toBe(0);
  // The only generated element is the hidden submission input, which attachment creates for the name.
  expect(await page().locator("#n-host [data-ui-generated]").getAttribute("type")).toBe("hidden");
  expect(await page().locator("#n-host [data-ui-generated]").count()).toBe(1);
  expect(await host().evaluate((el) => el.querySelectorAll("*").length)).toBe(before);
});

test("NUMBER-FIELD-009 (c) one accepted increment gives one request and one change", async () => {
  await mount(field({ value: "1" }));
  await inc().click();
  expect(await count("n", "value-request:increment")).toBe(1);
  expect(await count("n", "value-change:increment")).toBe(1);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-010: markup initialisation and pre-upgrade properties
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-010 (a) markup initialisation is ready with names and owned state", async () => {
  await mount(field({ value: "2" }));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(input()).toHaveAttribute("type", "text");
  await expect(input()).toHaveAttribute("inputmode", "numeric");
  await expect(input()).toHaveAttribute("aria-roledescription", "Number field");
});

test("NUMBER-FIELD-010 (c) the group has role group, aria-disabled as given, and aria-invalid only when invalid", async () => {
  await mount(field({}), { options: { disabled: true } });
  const group = page().locator("#n-host [data-ui-part=\"group\"]");
  await expect(group).toHaveAttribute("role", "group");
  await expect(group).toHaveAttribute("aria-disabled", "true");
  await expect(group).not.toHaveAttribute("aria-invalid");
  await host().evaluate((el) => {
    el.options = { ...el.options, disabled: false };
  });
  await expect(group).toHaveAttribute("aria-disabled", "false");
});

test("NUMBER-FIELD-010 (b) a property assigned before the element is attached is applied", async () => {
  await mount("");
  await page().evaluate(() => {
    const el = document.createElement("ui-number-field");
    el.id = "n-host";
    el.options = { defaultValue: 7, minValue: 0 };
    el.innerHTML = '<label for="n" data-ui-part="label">Qty</label><input id="n" data-ui-part="input">';
    document.querySelector("#fixture").append(el);
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await value()).toBe(7);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-011: options replacement and one request per action
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-011 (a) a complete options replacement removes the stale minimum", async () => {
  await mount(field({}), { options: { minValue: 3 } });
  await host().evaluate((el) => {
    el.options = {};
  });
  await typeAndBlur("n", "-5");
  expect(await value()).toBe(-5);
});

test("NUMBER-FIELD-011 (b) one stepper action gives one request", async () => {
  await mount(field({ value: "1" }));
  await inc().click();
  expect(await count("n", "value-request")).toBe(1);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-012: controlled channel and options updates
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-012 (a) a controlled channel rejects one request, then takes an external value", async () => {
  await mount(field({ value: "5" }), { policy: "refuse", options: { value: 5 } });
  await inc().click();
  expect(await value()).toBe(5);
  await host().evaluate((el) => {
    el.options = { ...el.options, value: 9 };
  });
  expect(await value()).toBe(9);
  await expect(input()).toHaveValue("9");
});

test("NUMBER-FIELD-012 (b) an options update emits no request", async () => {
  await mount(field({ value: "5" }), { options: { value: 5 } });
  const before = await count("n", "value-request");
  await host().evaluate((el) => {
    el.options = { ...el.options, value: 6 };
  });
  expect(await count("n", "value-request")).toBe(before);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-013: disconnect and reconnect during a repeat
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-013 (a) disconnecting during a held repeat stops the repeat", async () => {
  await mount(field({ value: "0" }));
  await pointerPress(page(), inc(), { release: false });
  expect(await count("n", "value-change")).toBe(1);
  await page().evaluate(() => {
    window.__nf = document.getElementById("n-host");
    window.__nf.remove();
  });
  await suite.advance(1000);
  await page().mouse.up();
  expect(await page().evaluate(() => window.__nf.__log.filter((line) => line.startsWith("value-change")).length)).toBe(1);
});

test("NUMBER-FIELD-013 (b) a reconnected element behaves normally", async () => {
  await mount(field({ value: "2" }));
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.__holder = parent;
    el.remove();
    parent.append(el);
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await inc().click();
  expect(await value()).toBe(3);
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-014: independence and owned restoration
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-014 (a) two instances keep their values and events independent", async () => {
  await mount(`${field({ id: "a", value: "1" })}${field({ id: "b", value: "10" })}`);
  await inc("a").click();
  expect(await value("a")).toBe(2);
  expect(await value("b")).toBe(10);
  expect(await count("b", "value-request")).toBe(0);
});

test("NUMBER-FIELD-014 (b) removing the element restores the host's own input attribute", async () => {
  await mount(field({ value: "1", inputAttrs: 'inputmode="text"' }));
  const detached = await input().evaluate((el) => {
    el.parentNode.parentNode.remove();
    return el.getAttribute("inputmode");
  });
  expect(detached).toBe("text");
});

// ---------------------------------------------------------------------------
// NUMBER-FIELD-015: repeatability and order
// ---------------------------------------------------------------------------

test("NUMBER-FIELD-015 (a) the same sequence gives the same result when it runs twice on one page", async () => {
  const sequence = async () => {
    await mount(field({ value: "0", attrs: 'max-value="5"' }));
    await inc().click();
    await inc().click();
    return value();
  };
  expect(await sequence()).toBe(2);
  expect(await sequence()).toBe(2);
});

test("NUMBER-FIELD-015 (a) a reversed key sequence gives the reversed result on the same page", async () => {
  await mount(field({ value: "3", attrs: 'min-value="0" max-value="5"' }));
  await input().focus();
  await page().keyboard.press("PageDown");
  await page().keyboard.press("ArrowDown");
  expect(await value()).toBe(1);
  await page().keyboard.press("ArrowUp");
  await page().keyboard.press("PageUp");
  expect(await value()).toBe(3);
});

test("NUMBER-FIELD-015 (b) a case after a host-replaced fixture starts from its own state", async () => {
  await mount(field({ value: "4" }));
  await inc().click();
  expect(await value()).toBe(5);
  await mount(field({ value: "1" }));
  expect(await value()).toBe(1);
  expect(await count("n", "value-request")).toBe(0);
});
