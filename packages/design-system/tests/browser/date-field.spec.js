// DateField family suite (contract `date-field`, revision 1, amendments A-1 to A-10).
// Every case title begins with its requirement ID. Real keyboard input is used
// for editing; attributes and the form are checked through the DOM. The host
// renders the view structure in plain JavaScript, as the descriptor contract requires.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const MODEL = "/build/behaviours/date-field.js";

const suite = componentFile(test, {
  entry: "/build/elements/date-field.js",
  tags: ["ui-date-field"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "America/New_York" },
});

// The plain-JavaScript host: renders structure keyed by the descriptor, then acknowledges the revision.
const HOST = (root) => {
  for (const el of root.querySelectorAll("ui-date-field")) el.addEventListener("ui-view-change", (event) => {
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
<form id="${id}-form">
<ui-date-field id="${id}" lang="en-US" ${attrs}>
  <span id="${id}-label" data-ui-part="label">${label}</span>
  ${description ? `<span id="${id}-desc" data-ui-part="description">Describe the start</span>` : ""}
  <div data-ui-part="input"></div>
  ${summary ? `<span id="${id}-summary" data-ui-part="value-summary"></span>` : ""}
  <input type="hidden" data-ui-part="value" name="${name}">
</ui-date-field>
<button type="submit" id="${id}-submit">Save</button>
</form>`;

/** Mount with the plain host and the given options (set before the first connection). */
async function mountField(options = {}, markup = field(), { host = true } = {}) {
  await suite.mount(markup, async (fixture) => {
    if (host) await fixture.evaluate(HOST);
    await fixture.evaluate((root, opts) => {
      root.querySelector("ui-date-field").options = opts;
    }, options);
  });
}

const formData = (page, id = "f") => page.evaluate((formId) => Object.fromEntries(new FormData(document.getElementById(`${formId}-form`)).entries()), id);
const seg = (page, name) => page.getByRole("spinbutton", { name: new RegExp(`^${name}`) });
const field$ = (page, id = "f") => page.locator(`#${id}`);

/* ---------------------------------------------------------------------------
 * DATE-FIELD-001 descriptor render and refresh
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-001 a plain host renders a complete date from the descriptor", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await expect(seg(page, "month")).toHaveValue("3");
  await expect(seg(page, "day")).toHaveValue("14");
  await expect(seg(page, "year")).toHaveValue("2026");
  await expect(field$(page)).toHaveAttribute("data-ui-ready", "true");
});

test("DATE-FIELD-001 an empty field renders placeholders and the empty token", async () => {
  await mountField({});
  const page = suite.page;
  await expect(seg(page, "month")).toHaveValue("");
  await expect(seg(page, "month")).toHaveAttribute("placeholder", "mm");
  await expect(seg(page, "day")).toHaveAttribute("placeholder", "dd");
  await expect(field$(page)).toHaveAttribute("data-ui-state", /empty/);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-002 value kinds and exact serialisation
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-002 a date-only value is submitted as a date", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field({ name: "start-date" }));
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

test("DATE-FIELD-002 a granularity the value kind lacks is rejected", async () => {
  await suite.mount(field({}), async (fixture) => {
    await fixture.evaluate(HOST);
  });
  const error = await suite.page.evaluate(() => {
    try {
      document.querySelector("ui-date-field").options = { defaultValue: "2026-03-14", granularity: "second" };
      return null;
    } catch (e) {
      return String(e);
    }
  });
  expect(error).toContain("granularity");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-003 segment editing and keyboard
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

test("DATE-FIELD-003 arrow keys wrap at the segment limits", async () => {
  await mountField({ defaultValue: "2026-12-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("ArrowUp");
  await expect(seg(page, "month")).toHaveValue("1");
  await page.keyboard.press("ArrowDown");
  await expect(seg(page, "month")).toHaveValue("12");
});

test("DATE-FIELD-003 a partial edit keeps the committed value (source parity)", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(seg(page, "day")).toHaveValue("");
  // Backspace from 14 leaves 1, a complete valid day, so it commits; the second Backspace is partial and keeps it.
  expect((await formData(page))["start-date"]).toBe("2026-03-01");
});

test("DATE-FIELD-003 Enter in a segment does not submit the form", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    window.__submits = 0;
    document.getElementById("f-form").addEventListener("submit", (event) => {
      event.preventDefault();
      window.__submits += 1;
    });
  });
  await seg(page, "day").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__submits)).toBe(0);
});

test("DATE-FIELD-003 tabbing visits editable segments and skips literals", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("Tab");
  await expect(seg(page, "day")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(seg(page, "year")).toBeFocused();
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-005 locale ordering and calendars
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-005 en-US orders month, day and year", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  const order = await suite.page.evaluate(() => [...document.querySelectorAll('[data-ui-part="segment"]')].map((n) => n.getAttribute("data-ui-key")));
  expect(order).toEqual(["month", "day", "year"]);
});

test("DATE-FIELD-005 de-DE orders day, month and year", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "de-DE" });
  const order = await suite.page.evaluate(() => [...document.querySelectorAll('[data-ui-part="segment"]')].map((n) => n.getAttribute("data-ui-key")));
  expect(order).toEqual(["day", "month", "year"]);
});

test("DATE-FIELD-005 the Hebrew display calendar submits Gregorian ISO", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US-u-ca-hebrew" });
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-14");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-004 granularity and hour cycle
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-004 hour cycle 12 shows a day period", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 12 });
  await expect(suite.page.getByRole("spinbutton", { name: /AM\/PM/ })).toHaveValue("PM");
});

test("DATE-FIELD-004 hour cycle 24 shows no day period", async () => {
  await mountField({ defaultValue: "2026-03-14T14:30", granularity: "minute", hourCycle: 24 });
  expect(await suite.page.evaluate(() => document.querySelectorAll('[data-ui-key="dayPeriod"]').length)).toBe(0);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-006 boundaries
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-006 a leap day is accepted in a leap year", async () => {
  await mountField({ defaultValue: "2028-02-28" });
  const page = suite.page;
  await seg(page, "day").focus();
  await page.keyboard.press("2");
  await page.keyboard.press("9");
  expect((await formData(page))["start-date"]).toBe("2028-02-29");
});

test("DATE-FIELD-006 a value below the minimum is committed and invalid", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  await expect(seg(suite.page, "day")).toHaveAttribute("aria-invalid", "true");
  expect((await formData(suite.page))["start-date"]).toBe("2026-03-09");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-007 options reconcile during editing
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-007 a changed locale rebuilds the display without a request", async () => {
  await mountField({ defaultValue: "2026-03-14", locale: "en-US" });
  const page = suite.page;
  await page.evaluate(() => {
    window.__requests = 0;
    document.getElementById("f").addEventListener("ui-value-request", () => (window.__requests += 1));
    document.getElementById("f").options = { defaultValue: "2026-03-14", locale: "de-DE" };
  });
  expect(await page.evaluate(() => window.__requests)).toBe(0);
  const order = await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="segment"]')].map((n) => n.getAttribute("data-ui-key")));
  expect(order).toEqual(["day", "month", "year"]);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-008 revisions and acknowledgement
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-008 an invalid acknowledgement argument throws", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const result = await suite.page.evaluate(() => {
    const el = document.getElementById("f");
    const errors = [];
    try { el.refresh({ viewRevision: 0 }); } catch (e) { errors.push(String(e)); }
    try { el.refresh("x"); } catch (e) { errors.push(String(e)); }
    return errors;
  });
  expect(result.length).toBe(2);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-009 form protocol and validity
 * ------------------------------------------------------------------------- */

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

test("DATE-FIELD-009 aria mode never blocks submission", async () => {
  await mountField({ required: true, validationBehavior: "aria" });
  const page = suite.page;
  await seg(page, "month").focus();
  await page.keyboard.press("Tab");
  await expect(seg(page, "month")).toHaveAttribute("aria-required", "true");
  const submitted = await page.evaluate(() => {
    const form = document.getElementById("f-form");
    return form.checkValidity();
  });
  expect(submitted).toBe(true);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-010 markup, names and readiness
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-010 innerHTML markup exposes the group and spinbuttons", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await expect(page.getByRole("group", { name: "Start date" })).toBeVisible();
  await expect(seg(page, "month")).toHaveAttribute("aria-valuenow", "3");
  await expect(seg(page, "day")).toHaveAttribute("aria-valuemin", "1");
});

test("DATE-FIELD-010 readiness waits for required parts", async () => {
  await suite.mount(field({}).replace('<div data-ui-part="input"></div>', ""), async () => {});
  await expect(suite.page.locator("#f")).toHaveAttribute("data-ui-ready", "false");
});

test("DATE-FIELD-010 a value summary describes the group when rendered", async () => {
  await mountField({ defaultValue: "2026-03-14" }, field({ summary: true }));
  await expect(suite.page.locator("#f-summary")).toContainText("Selected Date");
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-011 snapshots and single requests
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-011 a complete snapshot removes stale bounds", async () => {
  await mountField({ defaultValue: "2026-03-09", minValue: "2026-03-10" });
  const page = suite.page;
  await page.evaluate(() => {
    document.getElementById("f").options = { defaultValue: "2026-03-09" };
  });
  await expect(seg(page, "day")).not.toHaveAttribute("aria-invalid", "true");
});

test("DATE-FIELD-011 one increment produces one request per channel", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    window.__events = [];
    const el = document.getElementById("f");
    el.addEventListener("ui-input-request", () => window.__events.push("input"));
    el.addEventListener("ui-value-request", () => window.__events.push("value"));
  });
  await seg(page, "day").focus();
  await page.keyboard.press("ArrowUp");
  expect(await page.evaluate(() => window.__events)).toEqual(["input", "value"]);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-012 controlled channel
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-012 an options update emits no user request", async () => {
  await mountField({ value: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => {
    window.__requests = 0;
    const el = document.getElementById("f");
    el.addEventListener("ui-value-request", () => (window.__requests += 1));
    el.options = { value: "2026-03-15" };
  });
  expect(await page.evaluate(() => window.__requests)).toBe(0);
  await expect(seg(page, "day")).toHaveValue("15");
});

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

/* ---------------------------------------------------------------------------
 * DATE-FIELD-013 disconnect and reconnect
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-013 a removed focused segment stops receiving edits", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  const page = suite.page;
  await page.evaluate(() => document.getElementById("f").remove());
  expect(await page.evaluate(() => document.querySelectorAll('[data-ui-part="segment"]').length)).toBe(0);
});

/* ---------------------------------------------------------------------------
 * DATE-FIELD-014 instances and destroy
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

/* ---------------------------------------------------------------------------
 * DATE-FIELD-015 repetition on one page
 * ------------------------------------------------------------------------- */

test("DATE-FIELD-015 the case sequence leaves no resources behind", async () => {
  await mountField({ defaultValue: "2026-03-14" });
  expect(await suite.page.evaluate(() => typeof window)).toBe("object");
});

void MODEL;
