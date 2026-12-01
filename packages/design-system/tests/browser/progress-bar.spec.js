// Progress bar family suite (contract `progress-bar`). Requirement IDs PROGRESS-BAR-001 to PROGRESS-BAR-010 are the brief's.
// Each case title starts with its requirement ID. Variants are generated as separate cases in loops.
// The indicator is a div with role=progressbar that the controller gives its ARIA values. Its name comes from the host
// (aria-labelledby or aria-label), because the source adds no default name. Assistive-technology exposure of
// aria-valuetext is not measured here (see the contract, evidence gaps).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const ENTRY = "/build/elements/progress-bar.js";
const BEHAVIOUR = "/build/behaviours/progress-bar.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-progress-bar"],
  styleOwnership: [{ selector: '[data-ui-root="progress-bar"]', properties: ["--ui-progress-bar-percentage"] }],
  verifyReleased: expectReleased,
});

// Every registered ui-* event name (src/internal/events.ts).
const EVENTS = [
  "ui-value-request", "ui-value-change", "ui-input-request", "ui-expanded-request", "ui-expanded-change",
  "ui-focus-request", "ui-sort-request", "ui-open-request", "ui-open-change", "ui-action", "ui-press",
  "ui-remove-request", "ui-load-more", "ui-files", "ui-drag-start", "ui-drag-move", "ui-drag-end",
  "ui-drop-enter", "ui-drop-move", "ui-drop-exit", "ui-drop-activate", "ui-drop", "ui-column-resize",
  "ui-toast-change", "ui-view-change", "ui-submit-request", "ui-navigate-request", "ui-value-commit",
];

const LIVE = '[aria-live], [role="status"], [role="alert"], [role="log"]';

const page = () => suite.page;
const host = (n = 0) => page().locator("ui-progress-bar").nth(n);
const part = (n = 0) => page().locator('ui-progress-bar [data-ui-part="progress-bar"]').nth(n);

/** What a reader of the DOM sees on a progress bar host and its part. Absent values are null. */
const info = (locator) =>
  locator.evaluate((el) => {
    const indicator = el.querySelector('[data-ui-part="progress-bar"]');
    const percentage = el.style.getPropertyValue("--ui-progress-bar-percentage");
    return {
      ready: el.getAttribute("data-ui-ready"),
      root: el.getAttribute("data-ui-root"),
      activity: el.getAttribute("data-ui-activity"),
      result: el.getAttribute("data-ui-result"),
      state: el.getAttribute("data-ui-state"),
      percentage: percentage === "" ? null : percentage,
      role: indicator?.getAttribute("role") ?? null,
      min: indicator?.getAttribute("aria-valuemin") ?? null,
      max: indicator?.getAttribute("aria-valuemax") ?? null,
      now: indicator?.getAttribute("aria-valuenow") ?? null,
      text: indicator?.getAttribute("aria-valuetext") ?? null,
      tabindex: indicator?.getAttribute("tabindex") ?? null,
    };
  });

/** Record every ui-* event dispatched anywhere in the document. */
async function recordEvents() {
  await page().evaluate((names) => {
    const log = [];
    const handler = (event) => log.push(event.type);
    for (const name of names) document.addEventListener(name, handler, true);
    window.__progressEvents = {
      log,
      remove: () => { for (const name of names) document.removeEventListener(name, handler, true); },
    };
  }, EVENTS);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__progressEvents?.remove(); delete window.__progressEvents; }));
}
const eventsSeen = () => page().evaluate(() => window.__progressEvents.log.slice());

const liveCount = () => page().locator(LIVE).count();

/** Direct attachment to a plain root holding one progress-bar part. The caller must release it. */
const attachDirect = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { attachProgressBar } = await import(url);
    window.__progressHandle = attachProgressBar(document.querySelector("#direct"), options);
  }, { url: BEHAVIOUR, options });
const releaseDirect = () =>
  page().evaluate(() => { window.__progressHandle?.destroy(); delete window.__progressHandle; });

/** The formatted text the engine's own Intl gives, for an expectation that must not be hand-written. */
const intlPercent = (locale, value) =>
  page().evaluate(({ locale, value }) => new Intl.NumberFormat(locale, { style: "percent" }).format(value), { locale, value });

// ---------------------------------------------------------------------------
// PROGRESS-BAR-001 determinate values expose the correct accessible values
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-001 default range exposes role progressbar, min 0, max 100 and value 0, named by aria-labelledby", async () => {
  await suite.mount(`<span id="upload-label">Uploading files</span><ui-progress-bar><div data-ui-part="progress-bar" aria-labelledby="upload-label"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("progressbar", { name: "Uploading files" })).toHaveCount(1);
  expect(await info(host())).toMatchObject({ role: "progressbar", min: "0", max: "100", now: "0", text: "0%", percentage: "0", tabindex: null });
  expect(await host().evaluate((el) => [el.value, el.minValue, el.maxValue, el.percentage, el.valueText])).toEqual([0, 0, 100, 0, "0%"]);
});

const DETERMINATE_ROWS = [
  { name: "the minimum", attributes: { value: "0" }, expect: { now: "0", text: "0%", percentage: "0" } },
  { name: "an intermediate value", attributes: { value: "35" }, expect: { now: "35", text: "35%", percentage: "35" } },
  { name: "the maximum", attributes: { value: "100" }, expect: { now: "100", text: "100%", percentage: "100" } },
  { name: "a fractional value in a unit range", attributes: { "max-value": "1", value: "0.25" }, expect: { max: "1", now: "0.25", text: "25%", percentage: "25" } },
  { name: "a custom range between 10 and 20", attributes: { "min-value": "10", "max-value": "20", value: "15" }, expect: { min: "10", max: "20", now: "15", text: "50%", percentage: "50" } },
];

for (const row of DETERMINATE_ROWS) {
  test(`PROGRESS-BAR-001 a determinate value at ${row.name} exposes its own aria-valuenow and text`, async () => {
    const attributes = Object.entries(row.attributes).map(([name, value]) => `${name}="${value}"`).join(" ");
    await suite.mount(`<span id="label">Progress</span><ui-progress-bar ${attributes}><div data-ui-part="progress-bar" aria-labelledby="label"></div></ui-progress-bar>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    expect(await info(host())).toMatchObject({ min: "0", max: "100", ...row.expect });
  });
}

test("PROGRESS-BAR-001 with no aria-label or aria-labelledby the indicator has no accessible name, because the source adds none", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(part()).toHaveAccessibleName("");
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-002 indeterminate progress omits the current value and switching back restores it
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-002 an indeterminate attribute removes aria-valuenow, aria-valuetext and the percentage, and keeps the range", async () => {
  await suite.mount(`<span id="label">Working</span><ui-progress-bar value="35" is-indeterminate><div data-ui-part="progress-bar" aria-labelledby="label"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ role: "progressbar", min: "0", max: "100", now: null, text: null, percentage: null });
  expect(await host().evaluate((el) => [el.isIndeterminate, el.percentage ?? null, el.valueText ?? null])).toEqual([true, null, null]);
});

test("PROGRESS-BAR-002 removing the indeterminate attribute restores the held value, its text and its percentage", async () => {
  await suite.mount(`<span id="label">Working</span><ui-progress-bar value="40" is-indeterminate><div data-ui-part="progress-bar" aria-labelledby="label"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => el.removeAttribute("is-indeterminate"));
  expect(await info(host())).toMatchObject({ now: "40", text: "40%", percentage: "40" });
});

test("PROGRESS-BAR-002 a value change while indeterminate is held without being exposed, then shown when determinate again", async () => {
  await suite.mount(`<span id="label">Working</span><ui-progress-bar value="10" is-indeterminate><div data-ui-part="progress-bar" aria-labelledby="label"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => el.setAttribute("value", "60"));
  expect(await info(host())).toMatchObject({ now: null, text: null, percentage: null });
  await host().evaluate((el) => el.removeAttribute("is-indeterminate"));
  expect(await info(host())).toMatchObject({ now: "60", text: "60%", percentage: "60" });
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-003 custom ranges and zero, invalid and out-of-range input follow the frozen policy
// Each row is one case. Attributes carry finite text; non-finite numbers can only come through .options,
// because the element reads attribute text with Number() and drops "Infinity" and "NaN" (base.ts parseAttribute).
// ---------------------------------------------------------------------------
const NORMALISATION_ROWS = [
  { name: "below the minimum clamps to the minimum", attributes: { value: "-10" }, expect: { min: "0", max: "100", now: "0", text: "0%", percentage: "0" } },
  { name: "above the maximum clamps to the maximum", attributes: { value: "150" }, expect: { min: "0", max: "100", now: "100", text: "100%", percentage: "100" } },
  { name: "an absent value reads as zero", attributes: {}, expect: { min: "0", max: "100", now: "0", text: "0%", percentage: "0" } },
  { name: "a non-numeric attribute reads as zero", attributes: { value: "abc" }, expect: { min: "0", max: "100", now: "0", text: "0%", percentage: "0" } },
  { name: "a NaN option reads as zero, not NaN", options: { value: Number.NaN }, expect: { min: "0", max: "100", now: "0", text: "0%", percentage: "0" } },
  { name: "+Infinity clamps to the maximum", options: { value: Number.POSITIVE_INFINITY }, expect: { min: "0", max: "100", now: "100", text: "100%", percentage: "100" } },
  { name: "-Infinity clamps to the minimum", options: { value: Number.NEGATIVE_INFINITY }, expect: { min: "0", max: "100", now: "0", text: "0%", percentage: "0" } },
  { name: "a zero span shows 0 percent at the single value", attributes: { "min-value": "50", "max-value": "50", value: "10" }, expect: { min: "50", max: "50", now: "50", text: "0%", percentage: "0" } },
  { name: "an inverted range collapses to a zero span at the minimum", attributes: { "min-value": "80", "max-value": "20", value: "50" }, expect: { min: "80", max: "80", now: "80", text: "0%", percentage: "0" } },
  { name: "a NaN minimum falls back to zero", options: { minValue: Number.NaN, maxValue: 200, value: 50 }, expect: { min: "0", max: "200", now: "50", text: "25%", percentage: "25" } },
  { name: "an infinite maximum falls back to one hundred", options: { maxValue: Number.POSITIVE_INFINITY, value: 50 }, expect: { min: "0", max: "100", now: "50", text: "50%", percentage: "50" } },
  { name: "a span that overflows gives a finite percentage at the top", options: { minValue: -1e308, maxValue: 1e308, value: 1e308 }, expect: { min: "-1e+308", max: "1e+308", now: "1e+308", text: "100%", percentage: "100" } },
  { name: "a span that overflows gives a finite percentage in the middle", options: { minValue: -1e308, maxValue: 1e308, value: 0 }, expect: { min: "-1e+308", max: "1e+308", now: "0", text: "50%", percentage: "50" } },
];

for (const row of NORMALISATION_ROWS) {
  test(`PROGRESS-BAR-003 ${row.name}`, async () => {
    const attributes = Object.entries(row.attributes ?? {}).map(([name, value]) => `${name}="${value}"`).join(" ");
    await suite.mount(`<ui-progress-bar ${attributes}><div data-ui-part="progress-bar"></div></ui-progress-bar>`, async (fixture) => {
      if (row.options) await fixture.evaluate((element, options) => { element.querySelector("ui-progress-bar").options = options; }, row.options);
    });
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    const observed = await info(host());
    expect(observed).toMatchObject(row.expect);
    expect(JSON.stringify(observed)).not.toMatch(/NaN|Infinity/);
  });
}

// ---------------------------------------------------------------------------
// PROGRESS-BAR-004 value text: percent default, other formats, locale, lang refresh and the explicit label
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-004 the default format is a percent of the range", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ now: "35", text: "35%" });
});

test("PROGRESS-BAR-004 a non-percent format is applied to the value, and aria-valuenow keeps the raw number", async () => {
  await suite.mount(`<ui-progress-bar max-value="2000" value="1234.5"><div data-ui-part="progress-bar"></div></ui-progress-bar>`, async (fixture) => {
    await fixture.evaluate((element) => { element.querySelector("ui-progress-bar").options = { formatOptions: { style: "decimal", maximumFractionDigits: 1 } }; });
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const expected = await page().evaluate(() => new Intl.NumberFormat("en-GB", { style: "decimal", maximumFractionDigits: 1 }).format(1234.5));
  expect(expected).toBe("1,234.5");
  const expectedPercentage = await page().evaluate(() => String((1234.5 / 2000) * 100));
  expect(await info(host())).toMatchObject({ now: "1234.5", text: expected, percentage: expectedPercentage });
});

test("PROGRESS-BAR-004 a locale attribute changes the percent text to that locale's number format", async () => {
  await suite.mount(`<ui-progress-bar value="35" locale="de-DE"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("de-DE", 0.35));
});

test("PROGRESS-BAR-004 a lang on the host sets the locale, and a later lang change refreshes the text", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("en-GB", 0.35));
  await host().evaluate((el) => el.setAttribute("lang", "de-DE"));
  await expect.poll(async () => (await info(host())).text).toBe(await intlPercent("de-DE", 0.35));
});

test("PROGRESS-BAR-004 the value-label attribute replaces the text and leaves the numerical value unchanged", async () => {
  await suite.mount(`<ui-progress-bar min-value="0" max-value="8" value="3" value-label="3 of 8"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ min: "0", max: "8", now: "3", text: "3 of 8", percentage: "37.5" });
});

test("PROGRESS-BAR-004 an empty value-label is no override, so the formatted text is used", async () => {
  await suite.mount(`<ui-progress-bar min-value="0" max-value="8" value="3" value-label=""><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("en-GB", 3 / 8));
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-005 teardown neither cancels the host's operation nor fabricates success or error
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-005 removing the host restores its owned role and values from the detached part and dispatches no event", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => { window.__progressPart = el.querySelector('[data-ui-part="progress-bar"]'); el.remove(); });
  expect(await page().evaluate(() => ["role", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]
    .map((name) => window.__progressPart.hasAttribute(name)))).toEqual([false, false, false, false, false]);
  expect(await eventsSeen()).toEqual([]);
  await page().evaluate(() => { delete window.__progressPart; });
});

test("PROGRESS-BAR-005 destroying the attachment does not cancel a host operation that is still running", async () => {
  await suite.mount(`<div id="direct"><div data-ui-part="progress-bar"></div></div>`);
  try {
    await attachDirect({ value: 25 });
    await page().evaluate(() => {
      window.__operation = new Promise((resolve) => { setTimeout(() => resolve("complete"), 0); });
      window.__progressHandle.destroy();
    });
    expect(await page().evaluate(() => window.__operation)).toBe("complete");
  } finally {
    await releaseDirect();
    await page().evaluate(() => { delete window.__operation; });
  }
});

test("PROGRESS-BAR-005 a host at 100 percent that is torn down projects no result, activity or state, so nothing is fabricated as success", async () => {
  await suite.mount(`<ui-progress-bar value="100"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  expect(await info(host())).toMatchObject({ text: "100%", activity: null, result: null, state: null });
  await host().evaluate((el) => { window.__progressHost = el; el.remove(); });
  expect(await page().evaluate(() => {
    const el = window.__progressHost;
    const indicator = el.querySelector('[data-ui-part="progress-bar"]');
    return [el.getAttribute("data-ui-result"), el.getAttribute("data-ui-activity"), indicator.getAttribute("aria-valuetext")];
  })).toEqual([null, null, null]);
  expect(await eventsSeen()).toEqual([]);
  await page().evaluate(() => { delete window.__progressHost; });
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-006 value updates do not announce, and a pending button keeps the indicator's own progress
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-006 a value attribute update dispatches no ui-* event and creates no live region", async () => {
  await suite.mount(`<ui-progress-bar value="20"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => el.setAttribute("value", "60"));
  expect((await info(host())).text).toBe("60%");
  expect(await eventsSeen()).toEqual([]);
  expect(await liveCount()).toBe(0);
});

test("PROGRESS-BAR-006 an options replacement and a burst of updates stay silent and leave no live region behind", async () => {
  await suite.mount(`<ui-progress-bar value="0"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => { el.options = { value: 75 }; });
  await host().evaluate((el) => { for (let v = 0; v <= 100; v += 5) el.setAttribute("value", String(v)); });
  expect((await info(host())).text).toBe("100%");
  expect(await eventsSeen()).toEqual([]);
  expect(await liveCount()).toBe(0);
});

test("PROGRESS-BAR-006 beside a pending ui-button the indicator keeps its name and value, and its updates add no live region", async () => {
  await suite.mount(`<span id="upload-label">Uploading files</span><div id="composition"><ui-button pending><button type="button" data-ui-part="button">Uploading</button></ui-button><ui-progress-bar value="30"><div data-ui-part="progress-bar" aria-labelledby="upload-label"></div></ui-progress-bar></div>`);
  await page().evaluate(() => import("/build/elements/button.js"));
  await expect(page().locator("ui-button")).toHaveAttribute("data-ui-ready", "true");
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("progressbar", { name: "Uploading files" })).toHaveCount(1);
  expect(await info(host())).toMatchObject({ role: "progressbar", now: "30", text: "30%" });
  const before = await liveCount();
  await recordEvents();
  await host().evaluate((el) => el.setAttribute("value", "80"));
  expect((await info(host())).text).toBe("80%");
  expect(await liveCount()).toBe(before);
  expect(await eventsSeen()).toEqual([]);
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-007 attachment: options before attachment, late parts, replacement, precedence and synchronous reconciliation
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-007 options set before attachment take effect on the first connection", async () => {
  await suite.mount(`<ui-progress-bar><div data-ui-part="progress-bar"></div></ui-progress-bar>`, async (fixture) => {
    await fixture.evaluate((element) => { element.querySelector("ui-progress-bar").options = { value: 40 }; });
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ now: "40", text: "40%" });
});

test("PROGRESS-BAR-007 an indeterminate flag set as an option before attachment is applied on the first connection", async () => {
  await suite.mount(`<ui-progress-bar><div data-ui-part="progress-bar"></div></ui-progress-bar>`, async (fixture) => {
    await fixture.evaluate((element) => { element.querySelector("ui-progress-bar").options = { value: 40, isIndeterminate: true }; });
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ now: null, text: null, percentage: null, min: "0", max: "100" });
});

test("PROGRESS-BAR-007 a host that arrives late with its part becomes ready once the part is present", async () => {
  await suite.mount(`<ui-progress-bar value="20"></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => { const part = document.createElement("div"); part.setAttribute("data-ui-part", "progress-bar"); el.append(part); });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("20%");
});

test("PROGRESS-BAR-007 a complete options replacement reverts omitted fields to their defaults", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { el.options = { value: 35, formatOptions: { style: "decimal" } }; });
  expect((await info(host())).text).toBe("35");
  await host().evaluate((el) => { el.options = { value: 50 }; });
  expect((await info(host())).text).toBe("50%");
});

test("PROGRESS-BAR-007 a later attribute overrides an earlier options field, and an options replacement overrides the attribute again", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { el.options = { value: 60 }; });
  expect((await info(host())).text).toBe("60%");
  await host().evaluate((el) => el.setAttribute("value", "20"));
  expect((await info(host())).text).toBe("20%");
  await host().evaluate((el) => { el.options = { value: 90 }; });
  expect((await info(host())).text).toBe("90%");
});

test("PROGRESS-BAR-007 an attribute change is reconciled synchronously, before any other task runs", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const immediate = await host().evaluate((el) => {
    el.setAttribute("value", "70");
    const indicator = el.querySelector('[data-ui-part="progress-bar"]');
    return [indicator.getAttribute("aria-valuetext"), indicator.getAttribute("aria-valuenow"), el.percentage];
  });
  expect(immediate).toEqual(["70%", "70", 70]);
});

test("PROGRESS-BAR-007 a wrong option type is refused and the last accepted snapshot stays in force", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const refused = await host().evaluate((el) => {
    try { el.options = { value: "not a number" }; return "accepted"; } catch (error) { return error.name; }
  });
  expect(refused).toBe("TypeError");
  expect((await info(host())).text).toBe("35%");
});

test("PROGRESS-BAR-007 a second progress-bar part is reported as invalid and leaves the host unready", async () => {
  await suite.mount(`<ui-progress-bar><div data-ui-part="progress-bar"></div><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/needs exactly one progress-bar part/)).toHaveLength(1);
});

test("PROGRESS-BAR-007 a native progress element as the part is reported as invalid and leaves the host unready", async () => {
  await suite.mount(`<ui-progress-bar><progress data-ui-part="progress-bar"></progress></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/must not be a native progress element/)).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-008 replacement, disconnect, duplicate attachment and obsolete handles keep ownership
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-008 replacing the fixture removes the old indicator's effects from the next one", async () => {
  await suite.mount(`<ui-progress-bar value="10"><div id="old" data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => { window.__oldPart = document.getElementById("old"); });
  await suite.mount(`<ui-progress-bar value="90"><div id="new" data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("90%");
  await page().evaluate(() => { window.__oldPart.setAttribute("aria-valuetext", "stale"); });
  expect((await info(host())).text).toBe("90%");
  await page().evaluate(() => { delete window.__oldPart; });
});

test("PROGRESS-BAR-008 disconnect restores the owned writes, and reconnect attaches again from the current host values", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { window.__progressHost = el; el.remove(); });
  expect(await page().evaluate(() => window.__progressHost.querySelector('[data-ui-part="progress-bar"]').hasAttribute("aria-valuetext"))).toBe(false);
  await page().evaluate(() => { const el = window.__progressHost; el.setAttribute("value", "55"); document.getElementById("fixture").append(el); });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("55%");
  await page().evaluate(() => { delete window.__progressHost; });
});

test("PROGRESS-BAR-008 attaching a second controller to an attached indicator is refused and writes nothing", async () => {
  await suite.mount(`<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const message = await page().evaluate(async (url) => {
    const { attachProgressBar } = await import(url);
    try { attachProgressBar(document.querySelector("ui-progress-bar")); return "attached"; } catch (error) { return error.message; }
  }, BEHAVIOUR);
  expect(message).toBe("progress-bar is already attached");
  expect((await info(host())).text).toBe("35%");
});

test("PROGRESS-BAR-008 an obsolete direct handle writes nothing after destroy, and destroy is idempotent", async () => {
  await suite.mount(`<div id="direct"><div data-ui-part="progress-bar"></div></div>`);
  await attachDirect({ value: 30 });
  await page().evaluate(() => window.__progressHandle.destroy());
  await page().evaluate(() => window.__progressHandle.destroy());
  await page().evaluate(() => { window.__progressHandle.update({ value: 90 }); window.__progressHandle.refresh(); });
  expect(await page().evaluate(() => document.querySelector('#direct [data-ui-part="progress-bar"]').hasAttribute("aria-valuetext"))).toBe(false);
  await page().evaluate(() => { delete window.__progressHandle; });
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-009 instances and nested components are isolated; destroy restores only its own writes
// ---------------------------------------------------------------------------
test("PROGRESS-BAR-009 two indicators on one page each show their own value and percentage", async () => {
  await suite.mount(`<ui-progress-bar id="a" value="10"><div data-ui-part="progress-bar"></div></ui-progress-bar><ui-progress-bar id="b" value="90"><div data-ui-part="progress-bar"></div></ui-progress-bar>`);
  await expect(page().locator("ui-progress-bar[data-ui-ready='true']")).toHaveCount(2);
  expect(await page().evaluate(() => ["a", "b"].map((id) => {
    const el = document.getElementById(id);
    return [el.querySelector('[data-ui-part="progress-bar"]').getAttribute("aria-valuetext"), el.style.getPropertyValue("--ui-progress-bar-percentage")];
  }))).toEqual([["10%", "10"], ["90%", "90"]]);
});

test("PROGRESS-BAR-009 a nested indicator keeps its own part and value, and the outer indicator ignores it", async () => {
  await suite.mount(`<ui-progress-bar id="outer" value="20"><div id="outer-part" data-ui-part="progress-bar"></div><ui-progress-bar id="inner" value="75"><div id="inner-part" data-ui-part="progress-bar"></div></ui-progress-bar></ui-progress-bar>`);
  await expect(page().locator("ui-progress-bar[data-ui-ready='true']")).toHaveCount(2);
  expect(await page().evaluate(() => [
    document.getElementById("outer-part").getAttribute("aria-valuetext"),
    document.getElementById("inner-part").getAttribute("aria-valuetext"),
    document.getElementById("outer").percentage,
    document.getElementById("inner").percentage,
  ])).toEqual(["20%", "75%", 20, 75]);
});

test("PROGRESS-BAR-009 destroy restores only what the controller wrote and keeps a host change made while attached", async () => {
  await suite.mount(`<div id="direct"><div data-ui-part="progress-bar"></div></div>`);
  try {
    await attachDirect({ value: 30 });
    await page().evaluate(() => { document.querySelector("#direct [data-ui-part='progress-bar']").setAttribute("aria-valuetext", "Host text"); });
    await page().evaluate(() => window.__progressHandle.destroy());
    expect(await page().evaluate(() => {
      const indicator = document.querySelector("#direct [data-ui-part='progress-bar']");
      return { text: indicator.getAttribute("aria-valuetext"), now: indicator.getAttribute("aria-valuenow"), role: indicator.getAttribute("role") };
    })).toEqual({ text: "Host text", now: null, role: null });
  } finally {
    await releaseDirect();
  }
});

// ---------------------------------------------------------------------------
// PROGRESS-BAR-010 repeated and reordered cases on one page return to the same result and the same baseline
// ---------------------------------------------------------------------------
const FIXTURES = {
  percent: `<ui-progress-bar value="35"><div data-ui-part="progress-bar"></div></ui-progress-bar>`,
  range: `<ui-progress-bar min-value="10" max-value="20" value="15"><div data-ui-part="progress-bar"></div></ui-progress-bar>`,
  span: `<ui-progress-bar min-value="50" max-value="50" value="10"><div data-ui-part="progress-bar"></div></ui-progress-bar>`,
  indeterminate: `<ui-progress-bar value="60" is-indeterminate><div data-ui-part="progress-bar"></div></ui-progress-bar>`,
};

async function runFixtures(order) {
  const results = {};
  for (const key of order) {
    await suite.mount(FIXTURES[key]);
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    results[key] = await info(host());
    await suite.unmount();
    await expectReleased(page());
  }
  return results;
}

test("PROGRESS-BAR-010 four fixtures give the same results in forward and reverse order", async () => {
  const keys = Object.keys(FIXTURES);
  const forward = await runFixtures(keys);
  const reverse = await runFixtures([...keys].reverse());
  expect(reverse).toEqual(forward);
});

test("PROGRESS-BAR-010 the same fixture repeated on one page returns to the released baseline every time", async () => {
  const first = await runFixtures(["percent", "percent", "percent"]);
  expect(first.percent.text).toBe("35%");
  await expectReleased(page());
});

test("PROGRESS-BAR-010 a determinate fixture after an indeterminate one is not contaminated by its missing value", async () => {
  await runFixtures(["indeterminate"]);
  await suite.mount(FIXTURES.range);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ now: "15", text: "50%", percentage: "50" });
});
