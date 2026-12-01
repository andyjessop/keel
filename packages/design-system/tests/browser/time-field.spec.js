// TimeField family suite (contract `time-field`). Every case title is the exact title of one row of the
// matrix in docs/implementation/contracts/time-field.md. The field is date-field's segmented editor with a
// time-only segment list (time-field P-1), so editing uses real keyboard input, and the plain-JavaScript
// host renders the keyed structure from the view descriptor and acknowledges each revision.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/time-field.js",
  tags: ["ui-time-field"],
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "America/New_York" },
});

/* Plain-JavaScript host: keyed structure from the descriptor, then acknowledgement. */
const HOST = (root) => {
  for (const el of root.querySelectorAll("ui-time-field"))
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
      // Move only the nodes that are out of place. Re-inserting a focused node would blur it.
      for (const old of [...container.childNodes]) if (!next.includes(old)) old.remove();
      let cursor = container.firstChild;
      for (const node of next) {
        if (node === cursor) cursor = cursor.nextSibling;
        else container.insertBefore(node, cursor);
      }
      el.refresh({ viewRevision: revision });
    });
};

const field = ({ id = "f", name = "meeting-time", label = "Meeting time", lang = "en-US", attrs = "" } = {}) => `
<form id="${id}-form">
<ui-time-field id="${id}" lang="${lang}" ${attrs}>
  <span id="${id}-label" data-ui-part="label">${label}</span>
  <div data-ui-part="input"></div>
  <input type="hidden" data-ui-part="value" name="${name}">
  <span data-ui-part="error" hidden></span>
</ui-time-field>
<button type="submit" id="${id}-submit">Save</button>
</form>`;

async function mountTime(options = {}, { markup = field(), host = true } = {}) {
  await suite.mount(markup, async (fixture) => {
    if (host) await fixture.evaluate(HOST);
    await fixture.evaluate((root, opts) => {
      root.querySelector("ui-time-field").options = opts;
    }, options);
  });
}

const page = () => suite.page;
const segKeys = (p, id = "f") =>
  p.evaluate((fid) => [...document.querySelectorAll(`#${fid} [data-ui-part="segment"]`)].map((n) => n.getAttribute("data-ui-key")), id);
const seg = (p, key, id = "f") => p.locator(`#${id} [data-ui-part="segment"][data-ui-key="${key}"]`);
const carrier = (p, id = "f") => p.locator(`#${id} [data-ui-part="value"]`);
const host = (p, id = "f") => p.locator(`#${id}`);

/** Records requests, changes and input requests from the field, with the value kind (Time, CalendarDateTime or ZonedDateTime). */
async function record(p, id = "f") {
  await p.evaluate((fid) => {
    window.__log = [];
    const el = document.getElementById(fid);
    const kind = (v) => (v === null ? null : "day" in v ? (v.timeZone ? "zoned" : "dated") : "time");
    el.addEventListener("ui-value-request", (e) => window.__log.push(["request", e.detail.reason, e.detail.iso, kind(e.detail.value)]));
    el.addEventListener("ui-value-change", (e) => window.__log.push(["change", e.detail.reason, e.detail.iso, kind(e.detail.value)]));
    el.addEventListener("ui-input-request", (e) => window.__log.push(["input", e.detail.reason, e.detail.iso, kind(e.detail.value)]));
  }, id);
}
const log = (p) => p.evaluate(() => window.__log.slice());

/* ---------------------------------------------------------------------------
 * TIME-FIELD-001 granularity
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-001 minute is the default granularity and shows hour, minute and day period only", async () => {
  await mountTime({ defaultValue: "09:05" });
  await expect(host(page())).toHaveAttribute("data-ui-ready", "true");
  expect(await segKeys(page())).toEqual(["hour", "minute", "dayPeriod"]);
});

test("TIME-FIELD-001 hour and second granularities show their own segment lists", async () => {
  // Segment order follows the locale's formatted text (source processSegments, useDateFieldState.ts L473).
  const expected = [
    ["hour", ["hour", "dayPeriod"]],
    ["second", ["hour", "minute", "second", "dayPeriod"]],
  ];
  for (const [granularity, keys] of expected) {
    await mountTime({ defaultValue: "09:05:07", granularity });
    expect(await segKeys(page())).toEqual(keys);
    await suite.unmount();
  }
});

test("TIME-FIELD-001 an unknown granularity throws a TypeError before any field is built", async () => {
  await suite.mount("<div id=\"plain\"></div>");
  const outcome = await page().evaluate(async () => {
    const { attachTimeField } = await import("/build/behaviours/time-field.js");
    try {
      attachTimeField(document.getElementById("plain"), { granularity: "day" });
      return "no error";
    } catch (error) {
      return `${error.name}: ${error.message}`;
    }
  });
  expect(outcome).toBe("TypeError: TimeField option granularity must be hour, minute or second");
  await expect(page().locator("#plain > *")).toHaveCount(0);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-002 day period and wrap
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-002 midnight and noon show 12 in the 12-hour cycle with AM and PM", async () => {
  await mountTime({ defaultValue: "00:00" });
  await expect(seg(page(), "hour")).toHaveValue("12");
  await expect(seg(page(), "dayPeriod")).toHaveValue("AM");
  await suite.unmount();
  await mountTime({ defaultValue: "12:00" });
  await expect(seg(page(), "hour")).toHaveValue("12");
  await expect(seg(page(), "dayPeriod")).toHaveValue("PM");
});

test("TIME-FIELD-002 stepping the hour wraps at the segment limit and the day period changes independently", async () => {
  await mountTime({ defaultValue: "23:30" });
  await seg(page(), "hour").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("12:30:00");
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("13:30:00");
  await seg(page(), "dayPeriod").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("01:30:00");
});

test("TIME-FIELD-002 stepping the minute wraps from 59 to 00 without carrying into the hour", async () => {
  await mountTime({ defaultValue: "09:59" });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:00:00");
  await expect(seg(page(), "hour")).toHaveValue("9");
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-003 value kinds
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-003 a plain Time goes in and comes out as a Time", async () => {
  await mountTime({ defaultValue: "09:05:00" });
  await record(page());
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:06:00");
  expect(await log(page())).toContainEqual(["change", "input","09:06:00", "time"]);
});

test("TIME-FIELD-003 a CalendarDateTime keeps its date and returns a CalendarDateTime", async () => {
  await mountTime({ defaultValue: "2026-03-14T09:05" });
  await record(page());
  await seg(page(), "hour").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("10:05:00");
  expect(await log(page())).toContainEqual(["change", "input","2026-03-14T10:05:00", "dated"]);
});

test("TIME-FIELD-003 a ZonedDateTime keeps its zone and the carrier holds only the clock time", async () => {
  await mountTime({ defaultValue: "2026-03-14T09:30:00+00:00[Europe/London]" });
  await record(page());
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:31:00");
  expect(await log(page())).toContainEqual(["change", "input","2026-03-14T09:31:00+00:00[Europe/London]", "zoned"]);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-004 empty, partial, limits and required
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-004 a partial edit leaves the committed value unchanged and clearing every segment commits null", async () => {
  await mountTime({ defaultValue: "09:05" });
  await record(page());
  await seg(page(), "minute").focus();
  await page().keyboard.press("Backspace");
  await expect(carrier(page())).toHaveValue("09:05:00");
  await seg(page(), "hour").focus();
  await page().keyboard.press("Backspace");
  await expect(carrier(page())).toHaveValue("09:05:00");
  await seg(page(), "dayPeriod").focus();
  await page().keyboard.press("Backspace");
  await expect(carrier(page())).toHaveValue("");
  // The editor commits every edit with reason `input` (date-field index.ts L298); the request keeps the key's reason.
  expect((await log(page())).filter((row) => row[0] === "change")).toEqual([["change", "input", "", null]]);
});

test("TIME-FIELD-004 min and max flag an out-of-range committed value and accept one inside the limits", async () => {
  await mountTime({ defaultValue: "18:00", maxValue: "17:00" });
  await expect(host(page())).toHaveAttribute("data-ui-state", /invalid/);
  await suite.unmount();
  await mountTime({ defaultValue: "09:30", minValue: "09:00", maxValue: "17:00" });
  await expect(host(page())).not.toHaveAttribute("data-ui-state", /invalid/);
});

test("TIME-FIELD-004 a required field with no value blocks native submission and shows the missing-value message", async () => {
  await mountTime({ required: true });
  const outcome = await page().evaluate(() => {
    const form = document.getElementById("f-form");
    const submitted = [];
    form.addEventListener("submit", () => submitted.push(1));
    form.requestSubmit();
    return { submitted: submitted.length, valid: form.checkValidity() };
  });
  expect(outcome).toEqual({ submitted: 0, valid: false });
  await expect(page().locator('#f [data-ui-part="error"]')).toHaveText(/Please fill out this field/);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-005 locale and hour cycle while focused
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-005 a locale change while focused re-renders the segments and keeps focus on the same segment", async () => {
  await mountTime({ value: "09:05" });
  await seg(page(), "hour").focus();
  await page().evaluate(() => {
    document.getElementById("f").options = { value: "09:05", locale: "en-GB" };
  });
  expect(await segKeys(page())).toEqual(["hour", "minute"]);
  expect(await page().locator('#f [data-ui-key="dayPeriod"]').count()).toBe(0);
  await expect(page().locator('#f [data-ui-key="hour"]')).toBeFocused();
  await expect(carrier(page())).toHaveValue("09:05:00");
});

test("TIME-FIELD-005 changing the hour cycle adds and removes the day period segment", async () => {
  await mountTime({ value: "15:30", hourCycle: 24 });
  expect(await segKeys(page())).toEqual(["hour", "minute"]);
  await page().evaluate(() => {
    document.getElementById("f").options = { value: "15:30", hourCycle: 12 };
  });
  expect(await segKeys(page())).toEqual(["hour", "minute", "dayPeriod"]);
  await expect(seg(page(), "dayPeriod")).toHaveValue("PM");
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-006 read-only, disabled, form and reset
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-006 read-only ignores keys and disabled disables the carrier", async () => {
  await mountTime({ defaultValue: "09:05", readOnly: true });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:05:00");
  await suite.unmount();
  await mountTime({ defaultValue: "09:05", disabled: true });
  await expect(carrier(page())).toBeDisabled();
});

test("TIME-FIELD-006 the carrier submits the time value through its form", async () => {
  await mountTime({ defaultValue: "09:05" });
  const data = await page().evaluate(() => Object.fromEntries(new FormData(document.getElementById("f-form")).entries()));
  expect(data).toEqual({ "meeting-time": "09:05:00" });
});

test("TIME-FIELD-006 a refused controlled request leaves the display and carrier unchanged, and form reset restores the default", async () => {
  await mountTime({ value: "09:05" });
  await page().evaluate(() => {
    window.__accept = false;
    document.getElementById("f").addEventListener("ui-value-request", (e) => {
      if (!window.__accept) e.preventDefault();
    });
  });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:05:00");
  await expect(seg(page(), "minute")).toHaveValue("05");
  await suite.unmount();
  await mountTime({ defaultValue: "09:05" });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:06:00");
  await page().evaluate(() => document.getElementById("f-form").reset());
  await expect(carrier(page())).toHaveValue("09:05:00");
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-007 view descriptor
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-007 the view listener receives a gregory-calendar descriptor for a Thai locale", async () => {
  await suite.mount(field({ lang: "th-TH" }), async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      window.__views = [];
      const el = root.querySelector("ui-time-field");
      el.addEventListener("ui-view-change", (e) => window.__views.push({ revision: e.detail.revision, calendar: e.detail.view.calendar, granularity: e.detail.view.granularity }));
      el.options = { defaultValue: "09:05" };
    });
  });
  const views = await page().evaluate(() => window.__views);
  expect(views.at(-1)).toEqual({ revision: expect.any(Number), calendar: "gregory", granularity: "minute" });
});

test("TIME-FIELD-007 a stale view acknowledgement is ignored after a newer locale change", async () => {
  await mountTime({ value: "09:05" });
  const outcome = await page().evaluate(() => {
    const el = document.getElementById("f");
    const before = el.view.revision;
    el.options = { value: "09:05", locale: "en-GB" };
    const after = el.view.revision;
    el.refresh({ viewRevision: before });
    return { before, after, current: el.view.revision, keys: [...document.querySelectorAll('#f [data-ui-part="segment"]')].map((n) => n.getAttribute("data-ui-key")) };
  });
  expect(outcome.after).toBeGreaterThan(outcome.before);
  expect(outcome.current).toBe(outcome.after);
  expect(outcome.keys).toEqual(["hour", "minute"]);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-008 markup and attachment
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-008 complete native markup gives the group its label and the field readiness", async () => {
  await mountTime({ defaultValue: "09:05" });
  await expect(page().getByRole("group", { name: "Meeting time" })).toBeVisible();
  await expect(host(page())).toHaveAttribute("data-ui-ready", "true");
  await expect(carrier(page())).toHaveAttribute("name", "meeting-time");
});

test("TIME-FIELD-008 a property assigned before the element is connected is applied on attachment", async () => {
  await suite.mount("<div id=\"holder\"></div>", async (fixture) => {
    // Build the element in a detached container, so its options are set before it connects.
    const staging = await fixture.evaluateHandle(() => {
      const holder = document.createElement("div");
      const el = document.createElement("ui-time-field");
      el.id = "f";
      el.setAttribute("lang", "en-US");
      el.options = { defaultValue: "09:05" };
      el.innerHTML = '<div data-ui-part="input"></div><input type="hidden" data-ui-part="value" name="t"><span data-ui-part="error" hidden></span>';
      holder.append(el);
      return holder;
    });
    // Listen before connecting, so the first descriptor reaches the same host as the other cases.
    await staging.evaluate(HOST);
    await fixture.evaluate((root, holder) => root.append(holder.firstElementChild), staging);
  });
  await expect(seg(page(), "hour")).toHaveValue("9");
  await expect(seg(page(), "minute")).toHaveValue("05");
  await expect(carrier(page())).toHaveValue("09:05:00");
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-009 options snapshots and one notification per action
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-009 replacing the complete snapshot reverts an omitted granularity to its default", async () => {
  await mountTime({ defaultValue: "09:05", granularity: "second" });
  expect(await segKeys(page())).toEqual(["hour", "minute", "second", "dayPeriod"]);
  await page().evaluate(() => {
    document.getElementById("f").options = { defaultValue: "09:05" };
  });
  expect(await segKeys(page())).toEqual(["hour", "minute", "dayPeriod"]);
});

test("TIME-FIELD-009 one user action produces exactly one input request, one value request and one value change", async () => {
  await mountTime({ defaultValue: "09:05" });
  await record(page());
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:06:00");
  expect(await log(page())).toEqual([
    ["input", "increment", "09:06:00", "time"],
    ["request", "increment", "09:06:00", "time"],
    ["change", "input", "09:06:00", "time"],
  ]);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-010 controlled value channel
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-010 a refused then an accepted controlled request keep value, DOM and submission in agreement", async () => {
  await mountTime({ value: "09:05" });
  await page().evaluate(() => {
    window.__accept = false;
    window.__requests = [];
    document.getElementById("f").addEventListener("ui-value-request", (e) => {
      window.__requests.push(e.detail.iso);
      if (!window.__accept) e.preventDefault();
    });
  });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(seg(page(), "minute")).toHaveValue("05");
  await page().evaluate(() => {
    window.__accept = true;
  });
  await page().keyboard.press("ArrowUp");
  expect(await page().evaluate(() => window.__requests)).toEqual(["09:06:00", "09:06:00"]);
  await expect(carrier(page())).toHaveValue("09:05:00");
  await page().evaluate(() => {
    document.getElementById("f").options = { value: "09:06" };
  });
  await expect(carrier(page())).toHaveValue("09:06:00");
  expect(await page().evaluate(() => String(document.getElementById("f").value))).toBe("09:06:00");
  const data = await page().evaluate(() => Object.fromEntries(new FormData(document.getElementById("f-form")).entries()));
  expect(data["meeting-time"]).toBe("09:06:00");
});

test("TIME-FIELD-010 an options update emits no value request and no value change", async () => {
  await mountTime({ value: "09:05" });
  await record(page());
  await page().evaluate(() => {
    document.getElementById("f").options = { value: "10:00" };
  });
  await expect(carrier(page())).toHaveValue("10:00:00");
  expect((await log(page())).filter((row) => row[0] === "request" || row[0] === "change")).toEqual([]);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-011 disconnection during an active edit
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-011 reconnecting the same element makes one change per key and no stale listener fires twice", async () => {
  await mountTime({ defaultValue: "09:05" });
  await record(page());
  await page().evaluate(() => {
    const el = document.getElementById("f");
    el.remove();
    document.getElementById("f-form").prepend(el);
  });
  await seg(page(), "minute").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page())).toHaveValue("09:06:00");
  const changes = (await log(page())).filter((row) => row[0] === "change");
  expect(changes).toEqual([["change", "input","09:06:00", "time"]]);
});

test("TIME-FIELD-011 a partial edit in progress is dropped when the same element reconnects", async () => {
  await mountTime({ defaultValue: "09:05" });
  await record(page());
  await seg(page(), "minute").focus();
  await page().keyboard.press("Backspace");
  await expect(carrier(page())).toHaveValue("09:05:00");
  await page().evaluate(() => {
    const el = document.getElementById("f");
    el.remove();
    document.getElementById("f-form").prepend(el);
  });
  await expect(seg(page(), "minute")).toHaveValue("05");
  await expect(carrier(page())).toHaveValue("09:05:00");
  expect((await log(page())).filter((row) => row[0] === "change")).toEqual([]);
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-012 independence and ownership
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-012 two instances keep values, IDs and events independent", async () => {
  await suite.mount(`${field({ id: "f1", name: "a" })}${field({ id: "f2", name: "b", label: "Other" })}`, async (fixture) => {
    await fixture.evaluate(HOST);
    await fixture.evaluate((root) => {
      root.querySelector("#f1").options = { defaultValue: "09:05" };
      root.querySelector("#f2").options = { defaultValue: "10:00" };
    });
  });
  await record(page(), "f1");
  await seg(page(), "minute", "f1").focus();
  await page().keyboard.press("ArrowUp");
  await expect(carrier(page(), "f1")).toHaveValue("09:06:00");
  await expect(carrier(page(), "f2")).toHaveValue("10:00:00");
  expect(await log(page())).toContainEqual(["change", "input","09:06:00", "time"]);
});

test("TIME-FIELD-012 destroy restores only controller-owned attributes and keeps the host's own", async () => {
  await mountTime({ defaultValue: "09:05" });
  await page().evaluate(() => {
    document.getElementById("f").setAttribute("data-app", "kept");
  });
  const outcome = await page().evaluate(() => {
    const el = document.getElementById("f");
    el.remove();
    return { app: el.getAttribute("data-app"), root: el.hasAttribute("data-ui-root") };
  });
  expect(outcome).toEqual({ app: "kept", root: false });
});

/* ---------------------------------------------------------------------------
 * TIME-FIELD-013 repeatability and order
 * ------------------------------------------------------------------------- */

test("TIME-FIELD-013 the same case sequence run twice leaves no residue after each replacement", async () => {
  for (let cycle = 0; cycle < 2; cycle++) {
    await mountTime({ defaultValue: "09:05" });
    await seg(page(), "minute").focus();
    await page().keyboard.press("ArrowUp");
    await expect(carrier(page())).toHaveValue("09:06:00");
    await suite.unmount();
    await expect(page().locator("ui-time-field")).toHaveCount(0);
  }
});

test("TIME-FIELD-013 a deterministic alternative order gives the same committed values", async () => {
  const run = async (scenario) => {
    if (scenario === "minute") {
      await mountTime({ defaultValue: "09:05" });
      await seg(page(), "minute").focus();
      await page().keyboard.press("ArrowUp");
      return page().evaluate(() => String(document.getElementById("f").value));
    }
    await mountTime({ defaultValue: "23:30" });
    await seg(page(), "hour").focus();
    await page().keyboard.press("ArrowUp");
    return page().evaluate(() => String(document.getElementById("f").value));
  };
  const forward = [await run("minute"), await run("hour")];
  await suite.unmount();
  const backward = [await run("hour"), await run("minute")].reverse();
  expect(backward).toEqual(forward);
  expect(forward).toEqual(["09:06:00", "12:30:00"]);
});
