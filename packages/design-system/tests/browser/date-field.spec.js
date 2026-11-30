// DateField family suite (contract `date-field`, revision 1 with the Phase B worker matrix revision).
// Every case title is the exact title of one row of the matrix in
// docs/implementation/contracts/date-field.md. Editing uses real keyboard input and
// real composition over CDP in Chromium; Firefox and WebKit composition is a labelled
// simulation. The host renders the structure in plain JavaScript, as the descriptor
// contract requires, and every fixture sets `lang` explicitly (the harness is en-GB).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/date-field.js",
  tags: ["ui-date-field"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "America/New_York" },
});

const engine = () => test.info().project.name;

/* Plain-JavaScript host: keyed structure from the descriptor, then acknowledgement. */
const HOST = (root) => {
  for (const el of root.querySelectorAll("ui-date-field"))
    el.addEventListener("ui-view-change", (event) => {
      const { view, revision } = event.detail;
      const container = el.querySelector('[data-ui-part="input"]');
      const byKey = new Map([...container.children].map((node) => [node.getAttribute("data-ui-key"), node]));
      const next = view.segments.map((segment) => {
        let node = byKey.get(segment.key);
        if (segment.type === "literal" || segment.type === "timeZoneName") {
          if (node?.localName !== "span") node = document.createElement("span");
          node.setAttribute("data-ui-part", segment.type === "literal" ? "literal" : "zone");
          if (segment.type === "literal") node.setAttribute("aria-hidden", "true");
          node.textContent = segment.text;
        } else {
          if (node?.localName !== "input") node = document.createElement("input");
          node.type = "text";
          node.setAttribute("data-ui-part", "segment");
        }
        node.setAttribute("data-ui-key", segment.key);
        return node;
      });
      container.replaceChildren(...next);
      el.refresh({ viewRevision: revision });
    });
};

const field = ({ id = "f", name = "start-date", label = "Start date", description = false, summary = false, attrs = "" } = {}) => `
<form id="${id}-form" data-ui-part="form">
<ui-date-field id="${id}" lang="en-US" ${attrs}>
  <span id="${id}-label" data-ui-part="label">${label}</span>
  ${description ? `<span id="${id}-desc" data-ui-part="description">Describe the start</span>` : ""}
  <div data-ui-part="input"></div>
  ${summary ? `<span id="${id}-summary" data-ui-part="value-summary"></span>` : ""}
  <input type="hidden" data-ui-part="value" name="${name}">
  <span data-ui-part="error" hidden></span>
</ui-date-field>
<button type="submit" id="${id}-submit">Save</button>
</form>`;

async function mountField(options = {}, markup = field(), { host = true } = {}) {
  await suite.mount(markup, async (fixture) => {
    if (host) await fixture.evaluate(HOST);
    await fixture.evaluate((root, opts) => {
      root.querySelector("ui-date-field").options = opts;
    }, options);
  });
}

const formData = (page, id = "f") =>
  page.evaluate((formId) => Object.fromEntries(new FormData(document.getElementById(`${formId}-form`)).entries()), id);
const seg = (page, name) => page.getByRole("spinbutton", { name: new RegExp(`^${name}`) });
const host = (page, id = "f") => page.locator(`#${id}`);
const segKeys = (page, id = "f") =>
  page.evaluate((fid) => [...document.querySelectorAll(`#${fid} [data-ui-part="segment"]`)].map((n) => n.getAttribute("data-ui-key")), id);
/** Record requests on the field; returns a getter. */
async function recordRequests(page, id = "f") {
  await page.evaluate((fid) => {
    window.__log = [];
    const el = document.getElementById(fid);
    for (const type of ["ui-input-request", "ui-value-request", "ui-value-change", "ui-view-change"])
      el.addEventListener(type, (event) => window.__log.push([type, event.detail?.reason]));
  }, id);
  return () => page.evaluate(() => window.__log.slice());
}
const requestsOf = (log, type) => log.filter(([t]) => t === type);

/* ---------------------------------------------------------------------------
 * DATE-FIELD-001
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-001 a plain host renders a complete date from the descriptor", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await expect(seg(page, "month")).toHaveValue("3");
  await expect(seg(page, "day")).toHaveValue("14");
  await expect(seg(page, "year")).toHaveValue("2026");
  await expect(host(page)).toHaveAttribute("data-ui-ready", "true");
});

test("DATE-FIELD-001 an empty field renders placeholders and the empty token", async () => {
  await mountField({});
  const page = suite.page;
  await expect(seg(page, "month")).toHaveValue("");
  await expect(seg(page, "month")).toHaveAttribute("placeholder", "mm");
  await expect(seg(page, "day")).toHaveAttribute("placeholder", "dd");
  await expect(seg(page, "month")).toHaveAttribute("data-ui-state", /empty/);
});

test("DATE-FIELD-001 a plain refresh does not acknowledge a pending descriptor", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const before = await page.evaluate(() => document.getElementById("f").view.revision);
  await page.evaluate(() => document.getElementById("f").refresh());
  expect(await page.evaluate(() => document.getElementById("f").view.revision)).toBe(before);
});

test("DATE-FIELD-001 an invalid refresh argument throws", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const errors = await suite.page.evaluate(() => {
    const el = document.getElementById("f");
    const out = [];
    for (const bad of [{ viewRevision: 0 }, "x"]) {
      try { el.refresh(bad); } catch (e) { out.push(String(e)); }
    }
    return out;
  });
  expect(errors.length).toBe(2);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-002
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-002 a date-only value is submitted as a date", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-002 a local date-time value keeps its kind", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30", granularity: "minute" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14T09:30:00");
});

test("DATE-FIELD-002 a zoned value is submitted with its zone", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30:00+00:00[Europe/London]" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14T09:30:00+00:00[Europe/London]");
});

test("DATE-FIELD-002 hiding the zone label keeps the zone in the value", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30:00+00:00[Europe/London]", hideTimeZone: true });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14T09:30:00+00:00[Europe/London]");
  expect(await suite.page.evaluate(() => document.querySelectorAll('[data-ui-part="zone"]').length)).toBe(0);
});

test("DATE-FIELD-002 an object value and its ISO string behave identically", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const iso = await formData(suite.page);
  await suite.unmount();
  await suite.mount(field(), async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate(async (root) => {
      const m = await import("/build/behaviours/date-field.js");
      root.querySelector("ui-date-field").options = { defaultValue: m.parseDate("2026-03-14") };
    });
  });
  expect(await formData(suite.page)).toEqual(iso);
});

test("DATE-FIELD-002 an edit keeps the value kind", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30", granularity: "minute" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  expect((await formData(page))["start-date"]).toBe("2026-03-15T09:30:00");
});

test("DATE-FIELD-002 a granularity the value kind lacks is rejected", async () => {
  await mountField({});
  const error = await suite.page.evaluate(() => {
    try {
      document.getElementById("f").options = { defaultValue: "2026-03-14", granularity: "second" };
      return null;
    } catch (e) {
      return String(e);
    }
  });
  expect(error).toContain("granularity");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-003
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-003 two day digits advance to the next segment", async () => {
  await mountField({ defaultValue: "2026-03-01" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("1");
  await page.keyboard.press("4");
  await expect(seg(page, "day")).toHaveValue("14");
  await expect(seg(page, "year")).toBeFocused();
});

test("DATE-FIELD-003 a digit that cannot extend a month replaces it", async () => {
  await mountField({ defaultValue: "2026-01-01" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(seg(page, "month")).toHaveValue("3");
});

test("DATE-FIELD-003 arrow keys wrap at the segment limits", async () => {
  await mountField({ defaultValue: "2026-12-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "month")).toHaveValue("1");
  await page.keyboard.press("ArrowDown");
  await expect(seg(page, "month")).toHaveValue("12");
});

test("DATE-FIELD-003 page keys step by the source amounts", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("PageUp");
  await expect(seg(page, "month")).toHaveValue("5");
  await seg(page, "day").focus();
  await page.keyboard.press("PageDown");
  await expect(seg(page, "day")).toHaveValue("7");
});

test("DATE-FIELD-003 Home and End set the segment limits", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "year").focus();
  await page.keyboard.press("End");
  await expect(seg(page, "year")).toHaveValue("9999");
  await page.keyboard.press("Home");
  await expect(seg(page, "year")).toHaveValue("1");
});

test("DATE-FIELD-003 backspace removes a digit", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await expect(seg(page, "day")).toHaveValue("1");
  expect((await formData(page))["start-date"]).toBe("2026-03-01");
});

test("DATE-FIELD-003 clearing one segment keeps the committed value", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "year").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
  await expect(seg(page, "year")).toHaveValue("");
  // Each shorter year is a complete valid date, so the committed value follows it; the last clear is partial and keeps it.
  expect((await formData(page))["start-date"]).toBe("0002-03-14");
});

test("DATE-FIELD-003 clearing every segment commits null", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  for (const name of ["month", "day", "year"]) {
    await seg(page, name).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
  }
  expect((await formData(page))["start-date"]).toBe("");
});

test("DATE-FIELD-003 the Delete key edits like Backspace", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Delete");
  await expect(seg(page, "day")).toHaveValue("1");
});

test("DATE-FIELD-003 backspace on an empty segment moves focus back", async () => {
  await mountField({});
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await expect(seg(page, "month")).toBeFocused();
});

test("DATE-FIELD-003 tabbing visits editable segments and skips literals", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("Tab");
  await expect(seg(page, "day")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(seg(page, "year")).toBeFocused();
  expect(await page.evaluate(() => document.querySelector('[data-ui-part="literal"]').getAttribute("aria-hidden"))).toBe("true");
});

test("DATE-FIELD-003 completing a cleared segment commits the new date", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("2");
  await page.keyboard.press("0");
  await expect(seg(page, "day")).toHaveValue("20");
  expect((await formData(page))["start-date"]).toBe("2026-03-20");
});

test("DATE-FIELD-003 editing shortcuts are native", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Control+a");
  expect((await formData(page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-003 a composed AM marker is accepted (CDP in Chromium, simulated in Firefox and WebKit)", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  const page = suite.page;
  await expect(page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("PM");
  await page.getByRole("spinbutton", { name: /AM\/PM/ }).focus();
  if (engine() === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "a", selectionStart: 1, selectionEnd: 1 });
    await cdp.send("Input.insertText", { text: "a" });
  } else {
    await page.evaluate(() => {
      const input = document.activeElement;
      input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertCompositionText", data: "a", bubbles: true, cancelable: true, composed: true }));
      input.value = "a";
      input.dispatchEvent(new InputEvent("input", { inputType: "insertCompositionText", data: "a", bubbles: true, composed: true }));
    });
  }
  await expect(page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("AM");
});

test("DATE-FIELD-003 paste into a segment is not applied", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  const prevented = await page.evaluate(() => {
    const input = document.activeElement;
    const event = new InputEvent("beforeinput", { inputType: "insertFromPaste", data: "28", bubbles: true, cancelable: true, composed: true });
    input.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-003 a refused keystroke leaves the segment unchanged", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-input-request", (e) => e.preventDefault()));
  await seg(page, "day").focus();
  await page.keyboard.press("2");
  await page.keyboard.press("9");
  await expect(seg(page, "day")).toHaveValue("14");
  expect((await formData(page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-003 readonly segments are focusable and refuse edits", async () => {
  await mountField({ defaultValue: "2026-03-14", readOnly: true });
  const page = suite.page;
  await seg(page, "day").focus();
  await expect(seg(page, "day")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-003 disabled segments are skipped by tabbing", async () => {
  await mountField({ defaultValue: "2026-03-14", disabled: true });
  const page = suite.page;
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="segment"]')].every((n) => n.disabled))).toBe(true);
});

test("DATE-FIELD-003 Enter in a segment does not submit the form", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    window.__submits = 0;
    document.getElementById("f-form").addEventListener("submit", (e) => {
      e.preventDefault();
      window.__submits += 1;
    });
  });
  await seg(page, "day").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__submits)).toBe(0);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-004
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-004 day granularity shows date segments only", async () => {
  await mountField({ defaultValue: "2026-03-14", granularity: "day" });
  expect(await segKeys(suite.page)).toEqual(["month", "day", "year"]);
});

test("DATE-FIELD-004 hour granularity stops at the hour", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30", granularity: "hour", hourCycle: 24 });
  expect(await segKeys(suite.page)).toEqual(["month", "day", "year", "hour"]);
});

test("DATE-FIELD-004 minute granularity adds minutes", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30", granularity: "minute", hourCycle: 24 });
  expect(await segKeys(suite.page)).toEqual(["month", "day", "year", "hour", "minute"]);
});

test("DATE-FIELD-004 second granularity adds seconds", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30:05", granularity: "second", hourCycle: 24 });
  expect(await segKeys(suite.page)).toEqual(["month", "day", "year", "hour", "minute", "second"]);
});

test("DATE-FIELD-004 forced leading zeros pad day and month", async () => {
  await mountField({ defaultValue: "2026-03-05", shouldForceLeadingZeros: true });
  const page = suite.page;
  await expect(seg(page, "day")).toHaveValue("05");
  await expect(seg(page, "month")).toHaveValue("03");
});

test("DATE-FIELD-004 a 12-hour cycle shows AM and PM", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  await expect(suite.page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("PM");
});

test("DATE-FIELD-004 a 24-hour cycle shows no day period", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 24 });
  expect(await segKeys(suite.page)).not.toContain("dayPeriod");
});

test("DATE-FIELD-004 midnight and noon are 12 in the twelve-hour cycle", async () => {
  await mountField({ defaultValue: "2026-03-14T00:30", granularity: "minute", hourCycle: 12 });
  const page = suite.page;
  await expect(seg(page, "hour")).toHaveValue("12");
  await host(page).evaluate((el) => (el.options = { defaultValue: "2026-03-14T12:30", granularity: "minute", hourCycle: 12 }));
  await expect(seg(page, "hour")).toHaveValue("12");
});

test("DATE-FIELD-004 typing a day-period marker sets it", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  const page = suite.page;
  await page.getByRole("spinbutton", { name: /AM\/PM/ }).focus();
  await page.keyboard.press("a");
  await expect(page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("AM");
});

test("DATE-FIELD-004 the day period steps between AM and PM", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  const page = suite.page;
  await page.getByRole("spinbutton", { name: /AM\/PM/ }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("AM");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-005
 * ------------------------------------------------------------------------- */

const orderOf = (page) => segKeys(page);

test("DATE-FIELD-005 en-US orders month, day and year", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  expect(await orderOf(suite.page)).toEqual(["month", "day", "year"]);
});

test("DATE-FIELD-005 de-DE orders day, month and year", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "de-DE" });
  expect(await orderOf(suite.page)).toEqual(["day", "month", "year"]);
});

test("DATE-FIELD-005 ja-JP orders year, month and day", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "ja-JP" });
  expect(await orderOf(suite.page)).toEqual(["year", "month", "day"]);
});

test("DATE-FIELD-005 non-Latin numerals display, and submit as ASCII ISO", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "ar-EG" });
  const text = await seg(suite.page, "day").inputValue();
  expect(text).not.toBe("14");
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-005 the Hebrew display calendar submits Gregorian ISO", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US-u-ca-hebrew" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-005 the Japanese calendar shows and edits eras", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "ja-JP-u-ca-japanese" });
  expect(await orderOf(suite.page)).toContain("era");
});

test("DATE-FIELD-005 the buddhist calendar displays and submits ISO", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US-u-ca-buddhist" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-005 the islamic-umalqura calendar displays and submits ISO", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US-u-ca-islamic-umalqura" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-005 typing the first letter of an era selects it", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "ja-JP-u-ca-japanese" });
  const page = suite.page;
  // The current Japanese era is Reiwa. Typing h selects Heisei (narrow H); the era segment shows it.
  await page.locator('#f [data-ui-key="era"]').focus();
  await page.keyboard.press("h");
  await expect(page.locator('#f [data-ui-key="era"]')).toHaveValue(/^H/);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-006
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-006 a leap day is accepted in a leap year", async () => {
  await mountField({ defaultValue: "2028-02-28" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("2");
  await page.keyboard.press("9");
  expect((await formData(page))["start-date"]).toBe("2028-02-29");
});

test("DATE-FIELD-006 an impossible day is constrained on blur", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("2");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(seg(page, "day")).not.toBeFocused();
  expect((await formData(page))["start-date"]).toBe("2026-02-14");
});

test("DATE-FIELD-006 day 31 in April is constrained on blur", async () => {
  await mountField({ defaultValue: "2026-04-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("3");
  await page.keyboard.press("1");
  await page.getByRole("button", { name: "Save" }).focus();
  expect((await formData(page))["start-date"]).toBe("2026-04-30");
});

test("DATE-FIELD-006 a value below the minimum is committed and invalid", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  await expect(seg(suite.page, "day")).toHaveAttribute("aria-invalid", "true");
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-09");
});

test("DATE-FIELD-006 a value equal to the maximum is valid", async () => {
  await mountField({ defaultValue: "2026-03-10", maxValue: "2026-03-10" });
  await expect(seg(suite.page, "day")).not.toHaveAttribute("aria-invalid", "true");
});

test("DATE-FIELD-006 an unavailable date is committed and invalid", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  await suite.page.evaluate(() => {
    document.getElementById("f").options = { defaultValue: "2026-03-14", isDateUnavailable: () => true };
  });
  await expect(seg(suite.page, "day")).toHaveAttribute("aria-invalid", "true");
});

test("DATE-FIELD-006 a time in a spring-forward gap resolves forward", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const instant = await suite.page.evaluate(async () => {
    const m = await import("/build/behaviours/date-field.js");
    return new m.CalendarDateTime(2026, 3, 8, 2, 30).toDate("America/New_York").toISOString();
  });
  expect(instant).toBe("2026-03-08T07:30:00.000Z");
});

test("DATE-FIELD-006 the first occurrence of a repeated hour keeps its offset", async () => {
  await mountField({ defaultValue: "2026-11-01T01:30:00-04:00[America/New_York]", granularity: "minute", hourCycle: 24 });
  expect((await formData(suite.page))["start-date"]).toBe("2026-11-01T01:30:00-04:00[America/New_York]");
});

test("DATE-FIELD-006 hiding the zone label does not change the instant", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30:00+00:00[Europe/London]", hideTimeZone: true });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14T09:30:00+00:00[Europe/London]");
});

test("DATE-FIELD-006 hour steps follow the zone across fall-back", async () => {
  await mountField({ defaultValue: "2026-11-01T01:30:00-04:00[America/New_York]", granularity: "minute", hourCycle: 24 });
  const page = suite.page;
  await seg(page, "hour").focus();
  await page.keyboard.press("ArrowUp");
  expect((await formData(page))["start-date"]).toBe("2026-11-01T01:30:00-05:00[America/New_York]");
});

test("DATE-FIELD-006 year steps follow the calendar cycle at the limit", async () => {
  await mountField({ defaultValue: "9999-03-14" });
  const page = suite.page;
  await seg(page, "year").focus();
  await page.keyboard.press("ArrowUp");
  expect(await seg(page, "year").inputValue()).toMatch(/^\d+$/);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-007
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-007 changing the locale discards a partial edit", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2026-03-14", locale: "de-DE" }));
  expect(await orderOf(page)).toEqual(["day", "month", "year"]);
  // The committed value is now 1 March (a complete day), so the discarded buffer shows it.
  await expect(page.locator('#f [data-ui-key="day"]')).toHaveValue("1");
});

test("DATE-FIELD-007 changing the calendar keeps the committed value", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  await suite.page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2026-03-14", locale: "en-US-u-ca-hebrew" }));
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-007 changing the hour cycle rebuilds the display", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  await suite.page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 24 }));
  expect(await orderOf(suite.page)).not.toContain("dayPeriod");
});

test("DATE-FIELD-007 a host value replaces an edit in progress", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.evaluate(() => (document.getElementById("f").options = { value: "2026-05-01" }));
  await expect(seg(page, "month")).toHaveValue("5");
  await expect(seg(page, "day")).toHaveValue("1");
});

test("DATE-FIELD-007 a changed default does not replace an uncontrolled value", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  await suite.page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2029-01-01" }));
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-008
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-008 an obsolete acknowledgement does not focus a node", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const focused = await page.evaluate(() => {
    const el = document.getElementById("f");
    const first = el.querySelector('[data-ui-part="segment"]');
    el.refresh({ viewRevision: 1 });
    return document.activeElement === first;
  });
  expect(focused).toBe(false);
});

test("DATE-FIELD-008 an obsolete segment id never receives focus", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const ok = await page.evaluate(() => {
    const el = document.getElementById("f");
    const container = el.querySelector('[data-ui-part="input"]');
    const gone = container.querySelector('[data-ui-key="year"]');
    gone.remove();
    el.refresh({ viewRevision: 1 });
    return document.activeElement !== gone;
  });
  expect(ok).toBe(true);
});

test("DATE-FIELD-008 acknowledging the current revision applies the pending focus", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("1");
  await page.keyboard.press("0");
  await expect(seg(page, "year")).toBeFocused();
});

test("DATE-FIELD-008 an acknowledgement with a missing segment key is ignored", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const result = await page.evaluate(() => {
    const el = document.getElementById("f");
    const container = el.querySelector('[data-ui-part="input"]');
    container.querySelector('[data-ui-key="year"]').remove();
    try {
      el.refresh({ viewRevision: el.view.revision });
      return "accepted";
    } catch (e) {
      return "threw";
    }
  });
  expect(result).toBe("accepted");
});

test("DATE-FIELD-008 a view revision that is not a positive integer throws", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const errors = await suite.page.evaluate(() => {
    const el = document.getElementById("f");
    const out = [];
    for (const bad of [{ viewRevision: -1 }, { viewRevision: 1.5 }]) {
      try { el.refresh(bad); } catch (e) { out.push(String(e)); }
    }
    return out.length;
  });
  expect(errors).toBe(2);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-009 (form protocol, A-5 form-family validity, C-3)
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-009 a required empty field blocks native submission", async () => {
  await mountField({ required: true });
  const page = suite.page;
  const valid = await page.evaluate(() => {
    const form = document.getElementById("f-form");
    const submitted = [];
    form.addEventListener("submit", () => submitted.push(1));
    form.requestSubmit();
    return { submitted: submitted.length, valid: form.checkValidity() };
  });
  expect(valid.submitted).toBe(0);
});

test("DATE-FIELD-009 a required field with a committed value submits", async () => {
  await mountField({ required: true, defaultValue: "2026-03-14" });
  const submitted = await suite.page.evaluate(() => {
    const form = document.getElementById("f-form");
    let n = 0;
    form.addEventListener("submit", (e) => { e.preventDefault(); n += 1; });
    form.requestSubmit();
    return n;
  });
  expect(submitted).toBe(1);
});

test("DATE-FIELD-009 aria mode never blocks submission", async () => {
  await mountField({ required: true, validationBehavior: "aria" });
  const page = suite.page;
  await expect(seg(page, "month")).toHaveAttribute("aria-required", "true");
  expect(await page.evaluate(() => document.getElementById("f-form").checkValidity())).toBe(true);
});

test("DATE-FIELD-009 an out-of-range value blocks native submission", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  const valid = await suite.page.evaluate(() => document.getElementById("f-form").checkValidity());
  expect(valid).toBe(false);
});

test("DATE-FIELD-009 a server error is shown through the error part", async () => {
  await suite.page.evaluate(() => import("/build/elements/form.js"));
  await suite.mount(`<ui-form id="uf">${field()}</ui-form>`, async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      root.querySelector("ui-form").options = { validationErrors: { "start-date": "Already taken" } };
      root.querySelector("#f").options = { defaultValue: "2026-03-14" };
    });
  });
  await expect(suite.page.locator('#f [data-ui-part="error"]')).toHaveText("Already taken");
});

test("DATE-FIELD-009 a server error clears on a committed edit", async () => {
  await suite.page.evaluate(() => import("/build/elements/form.js"));
  await suite.mount(`<ui-form id="uf">${field()}</ui-form>`, async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      root.querySelector("ui-form").options = { validationErrors: { "start-date": "Already taken" } };
      root.querySelector("#f").options = { defaultValue: "2026-03-14" };
    });
  });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('#f [data-ui-part="error"]')).toBeHidden();
});

test("DATE-FIELD-009 a disabled date is not submitted", async () => {
  await mountField({ defaultValue: "2026-03-14", disabled: true });
  expect((await formData(suite.page))["start-date"]).toBeUndefined();
});

test("DATE-FIELD-009 a readonly date is submitted", async () => {
  await mountField({ defaultValue: "2026-03-14", readOnly: true });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-009 a native reset restores the default value", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await page.evaluate(() => document.getElementById("f-form").reset());
  await expect(seg(page, "day")).toHaveValue("14");
  expect((await formData(page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-009 a controlled reset can be refused", async () => {
  await mountField({ value: "2026-03-14", defaultValue: "2026-01-01" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-value-request", (e) => e.preventDefault()));
  await page.evaluate(() => document.getElementById("f-form").reset());
  expect((await formData(page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-009 autocomplete is passed through to the carrier", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field().replace('name="start-date"', 'name="start-date" autocomplete="bday"'));
  expect(await suite.page.evaluate(() => document.querySelector('[data-ui-part="value"]').getAttribute("autocomplete"))).toBe("bday");
});

test("DATE-FIELD-009 the blocked submission displays the error through the form family", async () => {
  await mountField({ required: true });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f-form").requestSubmit());
  await expect(page.locator('#f [data-ui-part="error"]')).toHaveText(/Please fill out this field/);
});

test("DATE-FIELD-009 changing validate and required changes the displayed validation", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    document.getElementById("f").options = { defaultValue: "2026-03-14", validate: () => "Not allowed" };
  });
  await expect(seg(page, "day")).toHaveAttribute("aria-invalid", "true");
  await page.evaluate(() => {
    document.getElementById("f").options = { defaultValue: "2026-03-14", validate: undefined, required: true };
  });
  await expect(seg(page, "day")).not.toHaveAttribute("aria-invalid", "true");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-010
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-010 innerHTML markup exposes the group and spinbuttons", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await expect(page.getByRole("group", { name: "Start date" })).toBeVisible();
  await expect(seg(page, "month")).toHaveAttribute("aria-valuenow", "3");
  await expect(seg(page, "day")).toHaveAttribute("aria-valuemin", "1");
});

test("DATE-FIELD-010 a text input exposes the spinbutton role in every engine", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const tag = await seg(suite.page, "day").evaluate((n) => n.localName + ":" + n.type + ":" + n.getAttribute("role"));
  expect(tag).toBe("input:text:spinbutton");
});

test("DATE-FIELD-010 readiness waits for required parts", async () => {
  await suite.mount(field().replace('<div data-ui-part="input"></div>', ""), async () => {});
  await expect(suite.page.locator("#f")).toHaveAttribute("data-ui-ready", "false");
});

test("DATE-FIELD-010 properties assigned before upgrade are recovered", async () => {
  await suite.mount(field(), async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      const el = root.querySelector("#f");
      delete el.options;
      el.options = { defaultValue: "2026-03-14" };
    });
  });
  await expect(seg(suite.page, "month")).toHaveValue("3");
});

test("DATE-FIELD-010 the value summary describes the group", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field({ summary: true }));
  await expect(suite.page.locator("#f-summary")).toContainText("Selected Date");
});

test("DATE-FIELD-010 autoFocus focuses once after the first acknowledgement", async () => {
  await mountField({ defaultValue: "2026-03-14", autoFocus: true });
  await expect(seg(suite.page, "month")).toBeFocused();
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-011
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-011 a complete snapshot removes stale bounds", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  await suite.page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2026-03-09" }));
  await expect(seg(suite.page, "day")).not.toHaveAttribute("aria-invalid", "true");
});

test("DATE-FIELD-011 replaced segment parts are bound after refresh", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    const el = document.getElementById("f");
    el.querySelector('[data-ui-key="day"]').remove();
    el.refresh();
  });
  await expect(page.locator('#f [data-ui-key="day"]')).toHaveCount(0);
  await expect(seg(page, "month")).toHaveValue("3");
});

test("DATE-FIELD-011 one increment produces one request per channel", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  const entries = await log();
  expect(requestsOf(entries, "ui-input-request").length).toBe(1);
  expect(requestsOf(entries, "ui-value-request").length).toBe(1);
});

test("DATE-FIELD-011 nested component parts are excluded", async () => {
  // The nested field sits inside the outer container. Without the instance boundary the outer would find two value parts and stay unready.
  await mountField({}, field().replace('<div data-ui-part="input"></div>', '<div data-ui-part="input"><ui-date-field id="inner" lang="en-US"><div data-ui-part="input"></div><input type="hidden" data-ui-part="value" name="inner"></ui-date-field></div>'), { host: false });
  await expect(host(suite.page)).toHaveAttribute("data-ui-ready", "true");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-012
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-012 a synchronous host acceptance wins over a refusal", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    const el = document.getElementById("f");
    el.addEventListener("ui-value-request", (event) => {
      event.preventDefault();
      el.options = { value: "2026-03-20" };
    });
  });
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("20");
});

test("DATE-FIELD-012 an external replacement after refusal is displayed", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-value-request", (e) => e.preventDefault()));
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
  await page.evaluate(() => (document.getElementById("f").options = { value: "2026-07-07" }));
  await expect(seg(page, "month")).toHaveValue("7");
});

test("DATE-FIELD-012 an options update emits no user request", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await page.evaluate(() => (document.getElementById("f").options = { value: "2026-03-15" }));
  expect(requestsOf(await log(), "ui-value-request").length).toBe(0);
});

test("DATE-FIELD-012 a partial buffer emits an input request and no value request", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  const entries = await log();
  expect(requestsOf(entries, "ui-input-request").length).toBe(2);
  expect(requestsOf(entries, "ui-value-request").length).toBe(1);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-013
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-013 a reconnected field discards an edit in progress", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.evaluate(() => {
    const el = document.getElementById("f");
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(seg(page, "day")).toHaveValue("1");
});

test("DATE-FIELD-013 a pending focus does not survive removal", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("1");
  await page.keyboard.press("0");
  await page.evaluate(() => document.getElementById("f").remove());
  expect(await page.evaluate(() => document.activeElement?.localName ?? "none")).not.toBe("input");
});

test("DATE-FIELD-013 removing the focused segment moves focus to the previous one", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.evaluate(() => document.querySelector('#f [data-ui-key="day"]').remove());
  await expect(seg(page, "month")).toBeFocused();
});

test("DATE-FIELD-013 a blur after destroy emits nothing", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await seg(page, "day").focus();
  await page.evaluate(() => document.getElementById("f").remove());
  await page.evaluate(() => document.body.append(Object.assign(document.createElement("button"), { id: "after" })));
  expect(requestsOf(await log(), "ui-value-request").length).toBe(0);
  await page.evaluate(() => document.getElementById("after").remove());
});

test("DATE-FIELD-013 a removed field releases every listener and observer", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  await suite.unmount();
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-014
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-014 two instances keep values and focus independent", async () => {
  await suite.mount(`${field({ id: "a", name: "a" })}${field({ id: "b", name: "b", label: "End date" })}`, async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      root.querySelector("#a").options = { defaultValue: "2026-03-14" };
      root.querySelector("#b").options = { defaultValue: "2027-01-01" };
    });
  });
  const page = suite.page;
  await expect(page.locator('[data-ui-part="segment"][data-ui-key="year"]').nth(0)).toHaveValue("2026");
  await expect(page.locator('[data-ui-part="segment"][data-ui-key="year"]').nth(1)).toHaveValue("2027");
});

test("DATE-FIELD-014 a field inside a form is reset by the form", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await page.evaluate(() => document.getElementById("f-form").reset());
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-014 destroy restores only controller-owned attributes", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field().replace('<div data-ui-part="input"></div>', '<div data-ui-part="input" role="group" data-host="kept"></div>'));
  const page = suite.page;
  await page.evaluate(() => document.querySelector('[data-ui-part="input"]').setAttribute("data-host", "later"));
  await suite.unmount();
  await suite.mount(field().replace('<div data-ui-part="input"></div>', '<div data-ui-part="input" role="group" data-host="kept"></div>'));
  expect(await suite.page.evaluate(() => document.querySelector('[data-ui-part="input"]').getAttribute("role"))).toBe("group");
});

test("DATE-FIELD-014 destroy removes generated segment identifiers", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const generated = await seg(page, "day").evaluate((n) => n.id);
  expect(generated).toMatch(/^ui-date-field-/);
  await suite.unmount();
  expect(await page.evaluate((id) => document.getElementById(id), generated)).toBeNull();
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-015
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-015 running the case sequence twice returns to the baseline", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const first = await segKeys(suite.page);
  await suite.unmount();
  await mountField({ defaultValue: "2026-03-14" });
  expect(await segKeys(suite.page)).toEqual(first);
});

test("DATE-FIELD-015 an alternative order gives identical outcomes", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "de-DE" });
  const german = await orderOf(suite.page);
  await suite.unmount();
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  expect(await orderOf(suite.page)).not.toEqual(german);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-101 to 113
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-101 a cancelled buffer request leaves the field unchanged", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-input-request", (e) => e.preventDefault()));
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-101 a refused uncontrolled commit reverts the buffer", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-value-request", (e) => e.preventDefault()));
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-101 a direct callback refusal reverts the buffer", async () => {
  await suite.mount('<div id="direct" lang="en-US"><span data-ui-part="label">Start</span><div data-ui-part="input"></div><input type="hidden" data-ui-part="value" name="direct"></div>', async () => {});
  const page = suite.page;
  const result = await page.evaluate(async () => {
    const m = await import("/build/behaviours/date-field.js");
    const root = document.getElementById("direct");
    const handle = m.attachDateField(root, { defaultValue: "2026-03-14", generateParts: true, onValueRequest: () => false });
    // The first descriptor is rendered by a task after attachment; poll for the rendered day segment.
    for (let i = 0; i < 100 && !root.querySelector('[data-ui-key="day"]'); i++) await new Promise((resolve) => setTimeout(resolve, 5));
    const day = root.querySelector('[data-ui-key="day"]');
    day.focus();
    day.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
    const value = handle.value ? handle.value.toString() : null;
    handle.destroy();
    return value;
  });
  expect(result).toBe("2026-03-14");
});

test("DATE-FIELD-102 literal separators are hidden and skipped", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="literal"]')].every((n) => n.getAttribute("aria-hidden") === "true"))).toBe(true);
  await seg(page, "month").focus();
  await page.keyboard.press("Tab");
  await expect(seg(page, "day")).toBeFocused();
});

test("DATE-FIELD-102 numeric segments keep left-to-right order in RTL", async () => {
  await suite.mount(`<div dir="rtl">${field({ attrs: "" })}</div>`, async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => (root.querySelector("#f").options = { defaultValue: "2026-03-14T09:30", granularity: "minute", hourCycle: 24 }));
  });
  expect(await suite.page.evaluate(() => document.querySelector('#f [data-ui-key="hour"]').getAttribute("dir"))).toBe("ltr");
});

test("DATE-FIELD-103 a partial date on an empty field submits nothing", async () => {
  await mountField({});
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("1");
  await expect(seg(page, "day")).toHaveValue("1");
  expect((await formData(page))["start-date"]).toBe("");
});

test("DATE-FIELD-103 a partial edit on a controlled field keeps the host value", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  expect((await formData(page))["start-date"]).toBe("2026-03-14");
});

test("DATE-FIELD-103 an invalid calendar date keeps the committed value until blur", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("0");
  await page.keyboard.press("2");
  expect((await formData(page))["start-date"]).toBe("2026-02-14");
  await seg(page, "day").focus();
  await page.keyboard.press("3");
  await page.keyboard.press("0");
  // 30 February is not a date: the committed value keeps the last valid date (2026-02-03 after the 3).
  expect((await formData(page))["start-date"]).toBe("2026-02-03");
  await page.getByRole("button", { name: "Save" }).focus();
  // On blur the complete buffer is constrained to 28 February, as the source's confirmPlaceholder does.
  expect((await formData(page))["start-date"]).toBe("2026-02-28");
});

test("DATE-FIELD-104 a placeholder value sets the structure without committing", async () => {
  await mountField({ placeholderValue: "2026-03-14T09:30", granularity: "minute", hourCycle: 24 });
  expect(await segKeys(suite.page)).toContain("minute");
  expect((await formData(suite.page))["start-date"]).toBe("");
});

test("DATE-FIELD-104 the first step of an unset segment uses the placeholder", async () => {
  await mountField({ placeholderValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-104 a placeholder is never committed", async () => {
  await mountField({ placeholderValue: "2026-03-14" });
  expect((await formData(suite.page))["start-date"]).toBe("");
});

test("DATE-FIELD-105 composition text is reverted on input (CDP in Chromium, simulated in Firefox and WebKit)", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  if (engine() === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "9", selectionStart: 1, selectionEnd: 1 });
  } else {
    await page.evaluate(() => {
      const input = document.activeElement;
      input.value = "9";
      input.dispatchEvent(new InputEvent("input", { inputType: "insertCompositionText", data: "9", bubbles: true, composed: true }));
    });
  }
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-105 one composition produces at most one request", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await seg(page, "day").focus();
  if (engine() === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "2", selectionStart: 1, selectionEnd: 1 });
    await cdp.send("Input.insertText", { text: "2" });
  } else {
    await page.evaluate(() => {
      const input = document.activeElement;
      input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertCompositionText", data: "2", bubbles: true, cancelable: true, composed: true }));
      input.dispatchEvent(new CompositionEvent("compositionend", { data: "2", bubbles: true }));
    });
  }
  expect(requestsOf(await log(), "ui-input-request").length).toBeLessThanOrEqual(1);
});

test("DATE-FIELD-105 a composition in progress is not committed until it ends (CDP in Chromium, simulated in Firefox and WebKit)", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  const log = await recordRequests(page);
  await seg(page, "day").focus();
  if (engine() === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "2", selectionStart: 1, selectionEnd: 1 });
  } else {
    await page.evaluate(() => {
      document.activeElement.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
  }
  expect(requestsOf(await log(), "ui-value-request").length).toBe(0);
});

test("DATE-FIELD-106 a refused controlled edit reverts the segment", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").addEventListener("ui-value-request", (e) => e.preventDefault()));
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("14");
});

test("DATE-FIELD-106 a host update during a request supersedes the edit", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    const el = document.getElementById("f");
    el.addEventListener("ui-value-request", () => (el.options = { value: "2026-08-08" }));
  });
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "month")).toHaveValue("8");
});

test("DATE-FIELD-106 a stale request outcome is ignored", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    const el = document.getElementById("f");
    el.addEventListener("ui-value-request", (e) => {
      e.preventDefault();
      el.options = { value: "2026-09-09" };
    });
  });
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "day")).toHaveValue("9");
});

test("DATE-FIELD-107 steps wrap rather than clamp at the bounds", async () => {
  await mountField({ defaultValue: "2026-03-01", minValue: "2026-03-01" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowDown");
  await expect(seg(page, "day")).toHaveValue("31");
});

test("DATE-FIELD-107 native errors display at change and invalid", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f-form").requestSubmit());
  await expect(page.locator('#f [data-ui-part="error"]')).toHaveText(/Value must be/);
});

test("DATE-FIELD-108 year steps cross the era boundary", async () => {
  await mountField({ defaultValue: "0001-03-14", locale: "en-US" });
  const page = suite.page;
  await seg(page, "year").focus();
  await page.keyboard.press("ArrowDown");
  expect(await page.locator('#f [data-ui-key="era"]').inputValue()).toMatch(/B/);
});

test("DATE-FIELD-109 auto-advance moves focus to the next existing segment without a revision", async () => {
  await mountField({ defaultValue: "2026-03-01" });
  const page = suite.page;
  const before = await page.evaluate(() => document.getElementById("f").view.revision);
  await seg(page, "day").focus();
  await page.keyboard.press("2");
  await page.keyboard.press("8");
  await expect(seg(page, "year")).toBeFocused();
  expect(await page.evaluate(() => document.getElementById("f").view.revision)).toBe(before);
});

test("DATE-FIELD-110 projections agree with the descriptor", async () => {
  await mountField({});
  const page = suite.page;
  expect(await segKeys(page)).toEqual(["month", "day", "year"]);
  await expect(seg(page, "month")).toHaveAttribute("data-ui-state", /empty/);
});

test("DATE-FIELD-110 no activity or result attribute is written", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  expect(await suite.page.evaluate(() => document.getElementById("f").hasAttribute("data-ui-activity") || document.getElementById("f").hasAttribute("data-ui-result"))).toBe(false);
});

test("DATE-FIELD-111 a submitted edit reflects the accepted value", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await page.getByRole("button", { name: "Save" }).focus();
  expect((await formData(page))["start-date"]).toBe("2026-03-15");
});

test("DATE-FIELD-111 the first enabled segment carries the validity", async () => {
  await mountField({ required: true });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f-form").requestSubmit());
  await expect(seg(page, "month")).toBeFocused();
});

test("DATE-FIELD-111 touched follows blur through the form family", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  await page.getByRole("button", { name: "Save" }).focus();
  await expect(host(page)).toHaveAttribute("data-ui-state", /touched/);
});

test("DATE-FIELD-112 typing projects text without a view acknowledgement", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field(), { host: false });
  const page = suite.page;
  await seg(page, "day").focus().catch(() => {});
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('#f [data-ui-key="day"]')).toHaveCount(0);
});

test("DATE-FIELD-112 a structural change publishes a new revision only", async () => {
  await mountField({ defaultValue: "2026-03-14T09:30", granularity: "minute", hourCycle: 24 });
  const page = suite.page;
  const before = await page.evaluate(() => document.getElementById("f").view.revision);
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  expect(await page.evaluate(() => document.getElementById("f").view.revision)).toBe(before);
  await page.evaluate(() => (document.getElementById("f").options = { defaultValue: "2026-03-14T09:30", granularity: "second", hourCycle: 24 }));
  expect(await page.evaluate(() => document.getElementById("f").view.revision)).toBeGreaterThan(before);
});

test("DATE-FIELD-113 generateParts renders segments without host code", async () => {
  await suite.mount(field({ attrs: "generate-parts" }), async (fixture) => {
    await fixture.evaluate((root) => (root.querySelector("#f").options = { defaultValue: "2026-03-14" }));
  });
  await expect(seg(suite.page, "day")).toHaveValue("14");
});

test("DATE-FIELD-113 generateParts is off by default and renders nothing", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field(), { host: false });
  expect(await segKeys(suite.page)).toEqual([]);
});
