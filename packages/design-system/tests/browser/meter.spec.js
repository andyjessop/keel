// Meter family suite (contract `meter`). Requirement IDs METER-001 to METER-010 are the brief's.
// Each case title starts with its requirement ID. Variants are generated as separate cases in loops.
// Engine facts used by the matrix (measured by cases in all three engines): the native meter takes its
// role and name from a <label for>, is not a tab stop, and is not part of form data. Its exposure of
// aria-valuetext to assistive technology is not measured here (see the contract, evidence gaps).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const ENTRY = "/build/elements/meter.js";
const BEHAVIOUR = "/build/behaviours/meter.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-meter"],
  styleOwnership: [{ selector: '[data-ui-root="meter"]', properties: ["--ui-meter-percentage"] }],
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

const page = () => suite.page;
const host = (n = 0) => page().locator("ui-meter").nth(n);
const part = (n = 0) => page().locator('ui-meter meter[data-ui-part="meter"]').nth(n);

/** What a reader of the DOM sees on a meter host and its native part. */
const info = (locator) =>
  locator.evaluate((el) => {
    const native = el.querySelector('[data-ui-part="meter"]');
    return {
      ready: el.getAttribute("data-ui-ready"),
      root: el.getAttribute("data-ui-root"),
      activity: el.getAttribute("data-ui-activity"),
      result: el.getAttribute("data-ui-result"),
      state: el.getAttribute("data-ui-state"),
      percentage: el.style.getPropertyValue("--ui-meter-percentage"),
      min: native?.getAttribute("min") ?? null,
      max: native?.getAttribute("max") ?? null,
      value: native?.getAttribute("value") ?? null,
      text: native?.getAttribute("aria-valuetext") ?? null,
    };
  });

/** Record every ui-* event dispatched anywhere in the document. */
async function recordEvents() {
  await page().evaluate((names) => {
    const log = [];
    const handler = (event) => log.push(event.type);
    for (const name of names) document.addEventListener(name, handler, true);
    window.__meterEvents = {
      log,
      remove: () => { for (const name of names) document.removeEventListener(name, handler, true); },
    };
  }, EVENTS);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__meterEvents?.remove(); delete window.__meterEvents; }));
}
const eventsSeen = () => page().evaluate(() => window.__meterEvents.log.slice());

/** Direct attachment to a plain root holding one native meter part. The caller must release it. */
const attachDirect = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { attachMeter } = await import(url);
    window.__meterHandle = attachMeter(document.querySelector("#direct"), options);
  }, { url: BEHAVIOUR, options });
const releaseDirect = () =>
  page().evaluate(() => { window.__meterHandle?.destroy(); delete window.__meterHandle; });

/** The formatted text the engine's own Intl gives, for an expectation that must not be hand-written. */
const intlPercent = (locale, value) =>
  page().evaluate(({ locale, value }) => new Intl.NumberFormat(locale, { style: "percent" }).format(value), { locale, value });

const tab = () => page().keyboard.press("Tab");

// ---------------------------------------------------------------------------
// METER-001 range, value and name on the native part
// ---------------------------------------------------------------------------
test("METER-001 default range exposes min 0, max 100 and value 0, named by its label", async () => {
  await suite.mount(`<label for="quota">Storage usage</label><ui-meter><meter id="quota" data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("meter", { name: "Storage usage" })).toHaveCount(1);
  await expect(part()).toHaveAccessibleName("Storage usage");
  expect(await info(host())).toMatchObject({ min: "0", max: "100", value: "0", text: "0%", percentage: "0" });
  expect(await host().evaluate((el) => [el.minValue, el.maxValue, el.value])).toEqual([0, 100, 0]);
});

test("METER-001 custom range exposes its own min, max and value and the percentage between them", async () => {
  await suite.mount(`<label for="m">Disk</label><ui-meter min-value="10" max-value="20" value="15"><meter id="m" data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ min: "10", max: "20", value: "15", text: "50%", percentage: "50" });
});

test("METER-001 fractional range exposes fractional values and their percentage", async () => {
  await suite.mount(`<label for="m">Progress</label><ui-meter min-value="0" max-value="1" value="0.25"><meter id="m" data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ min: "0", max: "1", value: "0.25", text: "25%", percentage: "25" });
});

test("METER-001 with no label or aria-label the meter has no accessible name, because the source adds none", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(part()).toHaveAccessibleName("");
});

// ---------------------------------------------------------------------------
// METER-002 normalisation of out-of-range, missing, non-finite and degenerate input
// Each row is one case. Attributes carry finite text; non-finite numbers can only come
// through .options, because the element reads attribute text with Number() and drops
// "Infinity" and "NaN" (base.ts parseAttribute).
// ---------------------------------------------------------------------------
const NORMALISATION_ROWS = [
  { name: "below the minimum clamps to the minimum", attributes: { value: "-10" }, expect: { min: "0", max: "100", value: "0", text: "0%", percentage: "0" } },
  { name: "above the maximum clamps to the maximum", attributes: { value: "150" }, expect: { min: "0", max: "100", value: "100", text: "100%", percentage: "100" } },
  { name: "an absent value reads as zero", attributes: {}, expect: { min: "0", max: "100", value: "0", text: "0%", percentage: "0" } },
  { name: "a non-numeric attribute reads as zero", attributes: { value: "abc" }, expect: { min: "0", max: "100", value: "0", text: "0%", percentage: "0" } },
  { name: "a NaN option reads as zero, not NaN", options: { value: Number.NaN }, expect: { min: "0", max: "100", value: "0", text: "0%", percentage: "0" } },
  { name: "+Infinity clamps to the maximum", options: { value: Number.POSITIVE_INFINITY }, expect: { min: "0", max: "100", value: "100", text: "100%", percentage: "100" } },
  { name: "-Infinity clamps to the minimum", options: { value: Number.NEGATIVE_INFINITY }, expect: { min: "0", max: "100", value: "0", text: "0%", percentage: "0" } },
  { name: "a zero span shows 0 percent at the single value", attributes: { "min-value": "50", "max-value": "50", value: "10" }, expect: { min: "50", max: "50", value: "50", text: "0%", percentage: "0" } },
  { name: "an inverted range collapses to a zero span at the minimum", attributes: { "min-value": "80", "max-value": "20", value: "50" }, expect: { min: "80", max: "80", value: "80", text: "0%", percentage: "0" } },
  { name: "a NaN minimum falls back to zero", options: { minValue: Number.NaN, maxValue: 200, value: 50 }, expect: { min: "0", max: "200", value: "50", text: "25%", percentage: "25" } },
  { name: "an infinite maximum falls back to one hundred", options: { maxValue: Number.POSITIVE_INFINITY, value: 50 }, expect: { min: "0", max: "100", value: "50", text: "50%", percentage: "50" } },
  { name: "a span that overflows still gives a finite percentage at the top", options: { minValue: -1e308, maxValue: 1e308, value: 1e308 }, expect: { min: "-1e+308", max: "1e+308", value: "1e+308", text: "100%", percentage: "100" } },
  { name: "a span that overflows still gives a finite percentage in the middle", options: { minValue: -1e308, maxValue: 1e308, value: 0 }, expect: { min: "-1e+308", max: "1e+308", value: "0", text: "50%", percentage: "50" } },
];

for (const row of NORMALISATION_ROWS) {
  test(`METER-002 ${row.name}`, async () => {
    const attributes = Object.entries(row.attributes ?? {}).map(([name, value]) => `${name}="${value}"`).join(" ");
    await suite.mount(`<ui-meter ${attributes}><meter data-ui-part="meter"></meter></ui-meter>`, async (fixture) => {
      if (row.options) await fixture.evaluate((element, options) => { element.querySelector("ui-meter").options = options; }, row.options);
    });
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    expect(await info(host())).toMatchObject(row.expect);
  });
}

// ---------------------------------------------------------------------------
// METER-003 value text: percent default, other formats, locale, and the explicit label
// ---------------------------------------------------------------------------
test("METER-003 the default format is a percent of the range", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ text: "35%" });
});

test("METER-003 a non-percent format is applied to the value, not the fraction", async () => {
  await suite.mount(`<ui-meter max-value="2000" value="1234.5"><meter data-ui-part="meter"></meter></ui-meter>`, async (fixture) => {
    await fixture.evaluate((element) => { element.querySelector("ui-meter").options = { formatOptions: { style: "decimal", maximumFractionDigits: 1 } }; });
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const expected = await page().evaluate(() => new Intl.NumberFormat("en-GB", { style: "decimal", maximumFractionDigits: 1 }).format(1234.5));
  expect(expected).toBe("1,234.5");
  expect(await info(host())).toMatchObject({ text: expected });
});

test("METER-003 a locale attribute changes the percent text to that locale's number format", async () => {
  await suite.mount(`<ui-meter value="35" locale="de-DE"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("de-DE", 0.35));
});

test("METER-003 a lang on the host sets the locale and a later lang change refreshes the text", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("en-GB", 0.35));
  await host().evaluate((el) => el.setAttribute("lang", "de-DE"));
  await expect.poll(async () => (await info(host())).text).toBe(await intlPercent("de-DE", 0.35));
});

test("METER-003 the value-label attribute replaces the formatted text", async () => {
  await suite.mount(`<ui-meter min-value="0" max-value="8" value="3" value-label="3 of 8"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ text: "3 of 8", percentage: "37.5" });
});

test("METER-003 an empty value-label is no override, so the formatted text is used", async () => {
  await suite.mount(`<ui-meter min-value="0" max-value="8" value="3" value-label=""><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe(await intlPercent("en-GB", 3 / 8));
});

// ---------------------------------------------------------------------------
// METER-004 host updates are silent: no change request, no live region
// ---------------------------------------------------------------------------
test("METER-004 a value attribute update dispatches no ui-* event and creates no live region", async () => {
  await suite.mount(`<ui-meter value="20"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => el.setAttribute("value", "60"));
  expect((await info(host())).text).toBe("60%");
  expect(await eventsSeen()).toEqual([]);
  expect(await page().locator('[aria-live], [role="status"], [role="alert"], [role="log"]').count()).toBe(0);
});

test("METER-004 an options replacement dispatches no ui-* event", async () => {
  await suite.mount(`<ui-meter value="20"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => { el.options = { value: 75 }; });
  expect((await info(host())).text).toBe("75%");
  expect(await eventsSeen()).toEqual([]);
});

test("METER-004 a burst of host updates stays silent and leaves no live region behind", async () => {
  await suite.mount(`<ui-meter value="0"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await recordEvents();
  await host().evaluate((el) => { for (let v = 0; v <= 100; v += 5) el.setAttribute("value", String(v)); });
  expect((await info(host())).text).toBe("100%");
  expect(await eventsSeen()).toEqual([]);
  expect(await page().locator('[aria-live], [role="status"], [role="alert"], [role="log"]').count()).toBe(0);
});

// ---------------------------------------------------------------------------
// METER-005 no indeterminate or loading state is inferred from the number
// ---------------------------------------------------------------------------
test("METER-005 an absent value is a measurement of zero, not an indeterminate state", async () => {
  await suite.mount(`<ui-meter><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ value: "0", text: "0%", activity: null, result: null, state: null });
  expect(await page().locator('[aria-busy], [data-indeterminate]').count()).toBe(0);
});

test("METER-005 a low value does not become an error, and host low, high and optimum stay as the host wrote them", async () => {
  await suite.mount(`<ui-meter value="10"><meter data-ui-part="meter" low="20" high="80" optimum="50"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ value: "10", text: "10%", activity: null, result: null, state: null });
  expect(await part().evaluate((el) => [el.getAttribute("low"), el.getAttribute("high"), el.getAttribute("optimum")])).toEqual(["20", "80", "50"]);
});

test("METER-005 a full value is not treated as complete work, so no result or activity is projected", async () => {
  await suite.mount(`<ui-meter value="100"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ text: "100%", activity: null, result: null, state: null });
});

// ---------------------------------------------------------------------------
// METER-006 native form and navigation behaviour is unchanged
// ---------------------------------------------------------------------------
test("METER-006 Tab skips the meter and lands on the next focusable control", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter><input id="after-meter" aria-label="After">`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await tab();
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("after-meter");
  expect(await part().getAttribute("tabindex")).toBeNull();
});

test("METER-006 the meter is not form data, so a submitted form omits it", async () => {
  await suite.mount(`<form id="f"><ui-meter value="35"><meter data-ui-part="meter" name="quota"></meter></ui-meter><input name="other" value="x"></form>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => [...new FormData(document.getElementById("f")).keys()])).toEqual(["other"]);
  expect(await page().evaluate(() => document.getElementById("f").elements.length)).toBe(1);
});

test("METER-006 the host keeps its own role and writes no tabindex or interactive state", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await part().evaluate((el) => [el.localName, el.getAttribute("role"), el.getAttribute("tabindex"), el.getAttribute("aria-disabled")])).toEqual(["meter", null, null, null]);
});

// ---------------------------------------------------------------------------
// METER-007 attachment: property before attachment, late parts, replacement, precedence and sync reconciliation
// ---------------------------------------------------------------------------
test("METER-007 options set before attachment take effect on the first connection", async () => {
  await suite.mount(`<ui-meter><meter data-ui-part="meter"></meter></ui-meter>`, async (fixture) => {
    await fixture.evaluate((element) => { element.querySelector("ui-meter").options = { value: 40 }; });
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await info(host())).toMatchObject({ value: "40", text: "40%" });
});

test("METER-007 a host that arrives late with its part becomes ready once the part is present", async () => {
  await suite.mount(`<ui-meter value="20"></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => { const part = document.createElement("meter"); part.setAttribute("data-ui-part", "meter"); el.append(part); });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("20%");
});

test("METER-007 a complete options replacement reverts omitted fields to their defaults", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { el.options = { value: 35, formatOptions: { style: "decimal" } }; });
  expect((await info(host())).text).toBe("35");
  await host().evaluate((el) => { el.options = { value: 50 }; });
  expect((await info(host())).text).toBe("50%");
});

test("METER-007 a later attribute overrides an earlier options field, and an options replacement overrides the attribute again", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { el.options = { value: 60 }; });
  expect((await info(host())).text).toBe("60%");
  await host().evaluate((el) => el.setAttribute("value", "20"));
  expect((await info(host())).text).toBe("20%");
  await host().evaluate((el) => { el.options = { value: 90 }; });
  expect((await info(host())).text).toBe("90%");
});

test("METER-007 an attribute change is reconciled synchronously, before any other task runs", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const immediate = await host().evaluate((el) => {
    el.setAttribute("value", "70");
    return [el.querySelector('[data-ui-part="meter"]').getAttribute("aria-valuetext"), el.percentage];
  });
  expect(immediate).toEqual(["70%", 70]);
});

test("METER-007 a wrong option type is refused and the last accepted snapshot stays in force", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const refused = await host().evaluate((el) => {
    try { el.options = { value: "not a number" }; return "accepted"; } catch (error) { return error.name; }
  });
  expect(refused).toBe("TypeError");
  expect((await info(host())).text).toBe("35%");
});

test("METER-007 a second meter part is reported as invalid and leaves the host unready", async () => {
  await suite.mount(`<ui-meter><meter data-ui-part="meter"></meter><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/needs exactly one meter part/)).toHaveLength(1);
});

test("METER-007 a part that is not a native meter is reported as invalid and leaves the host unready", async () => {
  await suite.mount(`<ui-meter><div data-ui-part="meter"></div></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/must be a native meter element/)).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// METER-008 replacement, disconnect, duplicate attachment and obsolete handles keep ownership
// ---------------------------------------------------------------------------
test("METER-008 replacing the fixture removes the old meter's effects from the next one", async () => {
  await suite.mount(`<ui-meter value="10"><meter id="old" data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => { window.__oldPart = document.getElementById("old"); });
  await suite.mount(`<ui-meter value="90"><meter id="new" data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("90%");
  await page().evaluate(() => { window.__oldPart.setAttribute("aria-valuetext", "stale"); });
  expect((await info(host())).text).toBe("90%");
  await page().evaluate(() => { delete window.__oldPart; });
});

test("METER-008 disconnect restores the owned writes and reconnect attaches again from the current host values", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await host().evaluate((el) => { window.__meterHost = el; el.remove(); });
  expect(await page().evaluate(() => window.__meterHost.querySelector('[data-ui-part="meter"]').hasAttribute("aria-valuetext"))).toBe(false);
  await page().evaluate(() => { const el = window.__meterHost; el.setAttribute("value", "55"); document.getElementById("fixture").append(el); });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("55%");
  await page().evaluate(() => { delete window.__meterHost; });
});

test("METER-008 attaching a second controller to an attached meter is refused and writes nothing", async () => {
  await suite.mount(`<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  const message = await page().evaluate(async (url) => {
    const { attachMeter } = await import(url);
    try { attachMeter(document.querySelector("ui-meter")); return "attached"; } catch (error) { return error.message; }
  }, BEHAVIOUR);
  expect(message).toBe("meter is already attached");
  expect((await info(host())).text).toBe("35%");
});

test("METER-008 an obsolete direct handle writes nothing after destroy, and destroy is idempotent", async () => {
  await suite.mount(`<div id="direct"><meter data-ui-part="meter"></meter></div>`);
  await attachDirect({ value: 30 });
  await page().evaluate(() => window.__meterHandle.destroy());
  await page().evaluate(() => window.__meterHandle.destroy());
  await page().evaluate(() => { window.__meterHandle.update({ value: 90 }); window.__meterHandle.refresh(); });
  expect(await page().evaluate(() => document.querySelector('#direct [data-ui-part="meter"]').hasAttribute("aria-valuetext"))).toBe(false);
  await page().evaluate(() => { delete window.__meterHandle; });
});

// ---------------------------------------------------------------------------
// METER-009 instances and nested components are isolated; destroy restores only its own writes
// ---------------------------------------------------------------------------
test("METER-009 two meters on one page each show their own value and percentage", async () => {
  await suite.mount(`<ui-meter id="a" value="10"><meter data-ui-part="meter"></meter></ui-meter><ui-meter id="b" value="90"><meter data-ui-part="meter"></meter></ui-meter>`);
  await expect(page().locator("ui-meter[data-ui-ready='true']")).toHaveCount(2);
  expect(await page().evaluate(() => ["a", "b"].map((id) => {
    const el = document.getElementById(id);
    return [el.querySelector('[data-ui-part="meter"]').getAttribute("aria-valuetext"), el.style.getPropertyValue("--ui-meter-percentage")];
  }))).toEqual([["10%", "10"], ["90%", "90"]]);
});

test("METER-009 a nested meter keeps its own part and value, and the outer meter ignores it", async () => {
  await suite.mount(`<ui-meter id="outer" value="20"><meter id="outer-part" data-ui-part="meter"></meter><ui-meter id="inner" value="75"><meter id="inner-part" data-ui-part="meter"></meter></ui-meter></ui-meter>`);
  await expect(page().locator("ui-meter[data-ui-ready='true']")).toHaveCount(2);
  expect(await page().evaluate(() => [
    document.getElementById("outer-part").getAttribute("aria-valuetext"),
    document.getElementById("inner-part").getAttribute("aria-valuetext"),
    document.getElementById("outer").percentage,
    document.getElementById("inner").percentage,
  ])).toEqual(["20%", "75%", 20, 75]);
});

test("METER-009 destroy restores only what the controller wrote and keeps a host change made while attached", async () => {
  await suite.mount(`<div id="direct"><meter data-ui-part="meter"></meter></div>`);
  try {
    await attachDirect({ value: 30 });
    await page().evaluate(() => { document.querySelector("#direct [data-ui-part='meter']").setAttribute("value", "5"); });
    await page().evaluate(() => window.__meterHandle.destroy());
    expect(await page().evaluate(() => {
      const native = document.querySelector("#direct [data-ui-part='meter']");
      return { value: native.getAttribute("value"), text: native.getAttribute("aria-valuetext"), min: native.getAttribute("min") };
    })).toEqual({ value: "5", text: null, min: null });
  } finally {
    await releaseDirect();
  }
});

// ---------------------------------------------------------------------------
// METER-010 repeated and reordered cases on one page return to the same result and the same baseline
// ---------------------------------------------------------------------------
const FIXTURES = {
  percent: `<ui-meter value="35"><meter data-ui-part="meter"></meter></ui-meter>`,
  range: `<ui-meter min-value="10" max-value="20" value="15"><meter data-ui-part="meter"></meter></ui-meter>`,
  span: `<ui-meter min-value="50" max-value="50" value="10"><meter data-ui-part="meter"></meter></ui-meter>`,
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

test("METER-010 three fixtures give the same results in forward and reverse order", async () => {
  const keys = Object.keys(FIXTURES);
  const forward = await runFixtures(keys);
  const reverse = await runFixtures([...keys].reverse());
  expect(reverse).toEqual(forward);
});

test("METER-010 the same fixture repeated on one page returns to the released baseline every time", async () => {
  const first = await runFixtures(["percent", "percent", "percent"]);
  expect(first.percent.text).toBe("35%");
  await expectReleased(page());
});

test("METER-010 a fixture after a span fixture is not contaminated by its zero-span output", async () => {
  await runFixtures(["span"]);
  await suite.mount(FIXTURES.range);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await info(host())).text).toBe("50%");
});
