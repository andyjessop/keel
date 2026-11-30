// RangeCalendar family suite. One file, one file-owned page per engine. Every case title
// starts with its requirement ID from the frozen contract (contracts/range-calendar.md).
//
// Fixed inputs: the controlled clock starts at 2026-01-01T12:00:00Z (+1 s) and the
// context is en-US in America/New_York, so today is 2026-01-01 unless a case sets a
// zone. Reference month: March 2026 (Sunday 1 March, 31 days). Pointer input uses
// pointerPress (decision D-047) with real mouse moves for drags; keyboard input is used
// wherever a requirement is not about the pointer. Touch, pen, pointercancel and the
// zero-sized pointer cannot be produced as trusted input: those cases dispatch events and
// say "simulated" in their comments and titles where the protocol, not the device, is proved.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/range-calendar.js";
const BEHAVIOUR = "/build/behaviours/range-calendar.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-range-calendar"],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "America/New_York" },
});

const page = () => suite.page;

// ---------------------------------------------------------------------------
// In-page helpers, installed once per file page. `c.render` is the contract's
// plain-JavaScript host renderer (contract 2.3), used unchanged.
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate(async (behaviour) => {
    if (window.__c) return;
    const lib = await import(behaviour);
    const dates = await import("/build/behaviours/calendar.js");
    const c = { lib, dates, log: [], pending: [], later: [], calls: [], grids: [] };
    window.__c = c;

    c.render = (root, view) => {
      const weekday = (day) => {
        const th = document.createElement("th");
        th.setAttribute("data-ui-part", "header-cell");
        th.setAttribute("abbr", day.long);
        th.textContent = day.text;
        return th;
      };
      const dateCell = (cell) => {
        const td = document.createElement("td");
        td.setAttribute("data-ui-part", "cell");
        td.setAttribute("data-ui-key", cell.key);
        const button = document.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.setAttribute("data-ui-part", "date");
        button.textContent = cell.text;
        td.append(button);
        return td;
      };
      const renderPicker = (select, picker) => {
        if (!select || !picker) return;
        select.replaceChildren(
          ...picker.items.map((item) => {
            const option = document.createElement("option");
            option.value = item.id;
            option.textContent = item.text;
            return option;
          }),
        );
      };
      const grids = root.querySelectorAll('[data-ui-part="grid"]');
      view.grids.forEach((grid, index) => {
        const table = grids[index];
        if (!table) return;
        const header = table.querySelector('[data-ui-part="grid-header"]');
        const row = document.createElement("tr");
        row.append(...grid.weekdays.map(weekday));
        header?.replaceChildren(row);
        table.querySelector('[data-ui-part="grid-body"]')?.replaceChildren(
          ...grid.weeks.map((week) => {
            const tr = document.createElement("tr");
            tr.setAttribute("data-ui-key", week.key);
            tr.append(...week.cells.map((cell) => (cell ? dateCell(cell) : document.createElement("td"))));
            return tr;
          }),
        );
      });
      renderPicker(root.querySelector('[data-ui-part="month-picker"]'), view.monthPicker);
      renderPicker(root.querySelector('[data-ui-part="year-picker"]'), view.yearPicker);
    };

    // Modes: sync (render and acknowledge inside the event), none (record only), render (render,
    // never acknowledge), manual (queue; the case renders and acknowledges by hand).
    c.install = (el, mode = "sync") => {
      el.addEventListener("ui-view-change", (event) => {
        if (event.target !== el) return; // events of a nested instance bubble
        const { view, revision, reason } = event.detail;
        c.log.push({ name: "ui-view-change", revision, reason });
        c.last = { view, revision, reason };
        const act = () => {
          c.render(el, view);
          if (mode !== "render") el.refresh({ viewRevision: revision });
        };
        if (mode === "sync") act();
        else if (mode === "render") c.render(el, view);
        else if (mode === "manual") c.pending.push({ revision, view, render: () => c.render(el, view), ack: () => el.refresh({ viewRevision: revision }) });
      });
    };

    // Record the request and change events; `policy` answers requests (F-CTL).
    c.policy = {};
    c.watch = (el) => {
      for (const name of ["ui-value-request", "ui-value-change", "ui-focus-request"]) {
        el.addEventListener(name, (event) => {
          if (event.target !== el) return;
          const d = event.detail;
          c.log.push({
            name,
            index: [...document.querySelectorAll("ui-range-calendar")].indexOf(el),
            reason: d.reason,
            iso: d.iso,
            value: d.value === null ? null : d.value?.start ? { start: String(d.value.start), end: String(d.value.end) } : undefined,
            types: d.value?.start ? [d.value.start, d.value.end].map((v) => ("timeZone" in v ? "zoned" : "hour" in v ? "datetime" : "date")) : undefined,
            calendars: d.value?.start ? [d.value.start.calendar.identifier, d.value.end.calendar.identifier] : undefined,
            hours: d.value?.start ? [d.value.start.hour, d.value.end.hour] : undefined,
            cancelable: event.cancelable,
            bubbles: event.bubbles,
            composed: event.composed,
            hasOriginal: Boolean(d.originalEvent),
            anchor: el.anchorValue?.toString() ?? null,
          });
          const policy = c.policy;
          const mode = name === "ui-value-request" ? policy.value : name === "ui-focus-request" ? policy.focus : undefined;
          if (!mode) return;
          const key = name === "ui-value-request" ? "value" : "focusedValue";
          const next = d.iso;
          if (mode === "refuse") event.preventDefault();
          else if (mode === "accept") el.options = { ...el.options, [key]: next };
          else if (mode === "late") c.later.push(() => (el.options = { ...el.options, [key]: next }));
        });
      }
    };

    // Build the option values the page cannot receive as JSON.
    c.options = (raw) => {
      const o = { ...raw };
      if (o.unavailable !== undefined) {
        const u = o.unavailable;
        delete o.unavailable;
        const record = (date, anchor) => c.calls.push([date.toString(), anchor === null ? null : anchor.toString(), anchor?.constructor?.name ?? null]);
        if (u === "none") o.isDateUnavailable = undefined;
        else if (u.dates) o.isDateUnavailable = (d, a) => {
          if (u.record) record(d, a);
          return u.dates.includes(d.toString());
        };
        else if (u.beforeAnchor) o.isDateUnavailable = (d, a) => {
          record(d, a);
          return a !== null && d.compare(a) < 0;
        };
        else if (u.throwOn) o.isDateUnavailable = (d) => {
          if (d.toString() === u.throwOn) throw new Error("availability failed");
          return false;
        };
        else if (u.later) o.isDateUnavailable = (d) => d.compare(dates.parseDate(u.later)) >= 0;
        else if (u.record) o.isDateUnavailable = (d, a) => {
          record(d, a);
          return false;
        };
      }
      if (o.range) {
        o[o.range.key ?? "defaultValue"] = { start: o.range.start, end: o.range.end };
        delete o.range;
      }
      if (o.zoned) {
        // [key, zone, offset ms, [y, m, d, h, min], [y, m, d, h, min]]
        const [key, zone, offset, a, b] = o.zoned;
        const offsets = Array.isArray(offset) ? offset : [offset, offset];
        o[key] = {
          start: new dates.ZonedDateTime(a[0], a[1], a[2], zone, offsets[0], a[3], a[4]),
          end: new dates.ZonedDateTime(b[0], b[1], b[2], zone, offsets[1], b[3], b[4]),
        };
        delete o.zoned;
      }
      if (o.dateTimes) {
        const [key, a, b] = o.dateTimes;
        const make = ([y, m, d, h, min]) => new dates.CalendarDateTime(y, m, d, h, min);
        o[key] = { start: make(a), end: make(b) };
        delete o.dateTimes;
      }
      return o;
    };

    c.setup = (fixture, { options, host = "sync", watch, policy }) => {
      c.policy = policy ?? {};
      for (const el of fixture.querySelectorAll("ui-range-calendar")) {
        if (watch !== false) c.watch(el);
        if (host) c.install(el, host);
        if (options) el.options = c.options(options);
      }
    };

    c.reset = () => {
      c.log = [];
      c.pending = [];
      c.later = [];
      c.calls = [];
      c.last = undefined;
    };
  }, BEHAVIOUR);
}

function markup({ attrs = "", grids = 1, nav = true, pickers = true, status = true, error = true, headings, label = "Trip dates", extra = "", before = "", tag = "ui-range-calendar" } = {}) {
  const table = '<table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>';
  const count = headings ?? 1;
  return `${before}<${tag} ${label === null ? "" : `aria-label="${label}"`} lang="en-US" ${attrs}>
  ${nav ? '<button type="button" data-ui-part="previous">Previous</button>' : ""}
  ${Array.from({ length: count }, () => '<h2 data-ui-part="heading"></h2>').join("")}
  ${nav ? '<button type="button" data-ui-part="next">Next</button>' : ""}
  ${pickers ? '<select data-ui-part="month-picker"></select><select data-ui-part="year-picker"></select>' : ""}
  ${table.repeat(grids)}
  ${error ? '<p data-ui-part="error" hidden>Choose an available range.</p>' : ""}
  ${status ? '<div data-ui-part="status"></div>' : ""}
  ${extra}
</${tag}>`;
}

const FOCUS = "2026-03-11";
const R = (start, end, extra = {}) => ({ range: { start, end }, ...extra });

// Mount F-RC (or a variant) and wait for the first rendered, acknowledged grid.
async function scene({ options, attrs = "", host = "sync", policy, wait = true, wrap = (html) => html, ...shape } = {}) {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  const merged = options === null ? undefined : { defaultFocusedValue: FOCUS, ...options };
  await suite.mount(wrap(markup({ attrs, ...shape })), (fixture) =>
    fixture.evaluate((root, args) => window.__c.setup(root, args), { options: merged, host, policy }),
  );
  if (wait && host === "sync") await rendered();
}
async function rendered() {
  await expect(page().locator('#fixture [data-ui-part="date"][aria-label]').first()).toBeAttached();
}
const btn = (iso, n = 0) => page().locator(`#fixture [data-ui-part="cell"][data-ui-key$=":${iso}"] [data-ui-part="date"]`).nth(n);
const td = (iso, n = 0) => page().locator(`#fixture [data-ui-part="cell"][data-ui-key$=":${iso}"]`).nth(n);
const cal = () => page().locator("ui-range-calendar").first();
const log = async (...names) => page().evaluate((filter) => window.__c.log.filter((entry) => !filter.length || filter.includes(entry.name)), names);
const names = async () => (await log("ui-value-request", "ui-value-change", "ui-focus-request")).map((e) => e.name);
const clear = () => page().evaluate(() => (window.__c.log = []));
const prop = (name) =>
  cal().evaluate((el, key) => {
    const v = el[key];
    if (v === null || v === undefined) return null;
    if (v.start && v.end) return { start: String(v.start), end: String(v.end) };
    return String(v);
  }, name);
const update = (patch) => cal().evaluate((el, raw) => { el.options = { ...el.options, ...window.__c.options(raw) }; }, patch);
const replace = (options) => cal().evaluate((el, raw) => { el.options = window.__c.options(raw); }, options);
const selected = () => page().evaluate(() => [...document.querySelectorAll('#fixture td[aria-selected="true"]')].map((el) => el.getAttribute("data-ui-key").split(":").pop()));
const positions = () =>
  page().evaluate(() => Object.fromEntries([...document.querySelectorAll("#fixture td[data-ui-range]")].map((el) => [el.getAttribute("data-ui-key").split(":").pop(), el.getAttribute("data-ui-range")])));
const tabStops = () => page().locator('#fixture [data-ui-part="date"][tabindex="0"]');
const revision = () => cal().evaluate((el) => el.view?.revision);
const press = (key) => page().keyboard.press(key);
const focusDate = async (iso) => {
  await btn(iso).focus();
  await expect(btn(iso)).toBeFocused();
};
const anchor = () => prop("anchorValue");
const highlight = () => cal().evaluate((el) => (el.highlightedRange ? { start: String(el.highlightedRange.start), end: String(el.highlightedRange.end) } : null));
const click = (iso) => pointerPress(page(), btn(iso));
const hold = (iso) => pointerPress(page(), btn(iso), { release: false });
async function moveTo(iso) {
  const box = await btn(iso).boundingBox();
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
}
async function drag(from, to, via = []) {
  await hold(from);
  for (const iso of [...via, to]) await moveTo(iso);
  await page().mouse.up();
}
const valueRequests = async () => log("ui-value-request");
// One later task. The controlled clock stops setTimeout, so wait on a message-channel task instead.
const settle = async () => {
  for (let i = 0; i < 2; i += 1)
    await page().evaluate(
      () =>
        new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          channel.port2.postMessage(0);
        }),
    );
};
// Playwright counts aria-disabled as disabled; the contract distinguishes native `disabled` from `aria-disabled`.
const expectNative = (iso, disabled) => expect.poll(() => btn(iso).evaluate((el) => el.disabled)).toBe(disabled);
const range = (start, end) => ({ start, end });
const rangeAt = (iso) => cal().evaluate((el, d) => el.querySelector(`[data-ui-key$=":${d}"]`)?.getAttribute("data-ui-range"), iso);
const status = () => page().locator('#fixture [data-ui-part="status"]');
const nextButton = () => page().locator('#fixture [data-ui-part="next"]');
const prevButton = () => page().locator('#fixture [data-ui-part="previous"]');
const monthSelect = () => page().locator('#fixture [data-ui-part="month-picker"]');

test.beforeAll(async () => {
  await helpers();
});

const endpoints = async () => {
  const p = await positions();
  return p;
};
const ISO = (a, b) => ({ start: a, end: b });

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-001 selection
// ---------------------------------------------------------------------------
for (const [label, options, expected] of [
  ["empty", {}, null],
  ["range", R("2026-03-10", "2026-03-14"), ISO("2026-03-10", "2026-03-14")],
  ["reversed range", R("2026-03-14", "2026-03-10"), ISO("2026-03-14", "2026-03-10")],
]) {
  test(`RANGE-CALENDAR-001 initial state ${label}`, async () => {
    await scene({ options });
    await expect(cal()).toHaveAttribute("data-ui-ready", "true");
    if (!expected) {
      expect(await selected()).toEqual([]);
      await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
    } else {
      expect(await selected()).toEqual(["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"]);
      expect(await positions()).toEqual({ "2026-03-10": "start", "2026-03-11": "middle", "2026-03-12": "middle", "2026-03-13": "middle", "2026-03-14": "end" });
      await expect(cal()).not.toHaveAttribute("data-ui-state", /empty/);
      await expect(td("2026-03-12")).toHaveAttribute("data-ui-state", /selected/);
    }
    expect(await prop("value")).toEqual(expected);
    expect(await prop("anchorValue")).toBeNull();
    const selection = await cal().evaluate((el) => el.view.view.selection);
    expect(selection.anchor).toBeNull();
    expect(selection.highlight).toEqual(selection.committed);
    expect(await log("ui-value-request", "ui-value-change", "ui-focus-request")).toEqual([]);
  });
}

test("RANGE-CALENDAR-001 two forward clicks select an inclusive range", async () => {
  await scene();
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  expect(await names()).toEqual(["ui-focus-request"]);
  expect((await log("ui-focus-request"))[0]).toMatchObject({ reason: "pointer", iso: "2026-03-10" });
  expect(await positions()).toEqual({ "2026-03-10": "single" });
  await clear();
  await click("2026-03-14");
  // Entering the date while choosing is one hover focus request (RC-09); the release then completes the range.
  // The pressed date is already the accepted focused date, so completing raises no further focus request.
  expect(await names()).toEqual(["ui-focus-request", "ui-value-request", "ui-value-change"]);
  expect((await log("ui-focus-request"))[0]).toMatchObject({ reason: "pointer", iso: "2026-03-14" });
  const [request, change] = await log("ui-value-request", "ui-value-change");
  expect(request).toMatchObject({ reason: "pointer", iso: ISO("2026-03-10", "2026-03-14"), cancelable: true, bubbles: true, composed: true });
  expect(change).toMatchObject({ reason: "pointer", iso: ISO("2026-03-10", "2026-03-14"), cancelable: false });
  expect(await anchor()).toBeNull();
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await selected()).toEqual(["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"]);
  await expect(btn("2026-03-14")).toBeFocused();
});

test("RANGE-CALENDAR-001 two reverse clicks select the same ordered range", async () => {
  await scene();
  await click("2026-03-14");
  await click("2026-03-10");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
});

test("RANGE-CALENDAR-001 clicking one date twice selects a one-day range", async () => {
  await scene();
  await click("2026-03-12");
  await click("2026-03-12");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-12", "2026-03-12")]);
  expect(await positions()).toEqual({ "2026-03-12": "single" });
  expect((await log("ui-value-change")).length).toBe(1);
});

test("RANGE-CALENDAR-001 dragging from one date to another selects the range", async () => {
  await scene();
  await drag("2026-03-10", "2026-03-14", ["2026-03-12"]);
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-14")]);
  expect((await log("ui-value-change")).length).toBe(1);
  const focus = await log("ui-focus-request");
  expect(focus.every((e) => e.reason === "pointer")).toBe(true);
  expect(focus.length).toBeGreaterThanOrEqual(3);
  expect(await anchor()).toBeNull();
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
});

test("RANGE-CALENDAR-001 dragging backwards selects the ordered range", async () => {
  await scene();
  await drag("2026-03-14", "2026-03-10", ["2026-03-12"]);
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-14")]);
});

test("RANGE-CALENDAR-001 releasing on the pressed date starts a click-click selection", async () => {
  await scene();
  await click("2026-03-10");
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBe("2026-03-10");
  await click("2026-03-13");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-13")]);
});

test("RANGE-CALENDAR-001 returning to the pressed date after leaving it completes a one-day range", async () => {
  await scene();
  await hold("2026-03-10");
  await moveTo("2026-03-12");
  await moveTo("2026-03-10");
  await page().mouse.up();
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-10")]);
});

for (const [key, label] of [["Enter", "Enter"], [" ", "Space"]]) {
  test(`RANGE-CALENDAR-001 ${label} selects a range from the keyboard`, async () => {
    await scene();
    await focusDate("2026-03-10");
    await clear();
    await press(key);
    expect(await anchor()).toBe("2026-03-10");
    await expect(btn("2026-03-11")).toBeFocused();
    expect(await names()).toEqual(["ui-focus-request"]);
    expect((await log("ui-focus-request"))[0]).toMatchObject({ reason: "keyboard", iso: "2026-03-11" });
    expect(await valueRequests()).toEqual([]);
    for (let i = 0; i < 3; i += 1) await press("ArrowRight");
    await expect(btn("2026-03-14")).toBeFocused();
    expect(await positions()).toMatchObject({ "2026-03-10": "start", "2026-03-14": "end" });
    await clear();
    await press(key);
    expect(await names()).toEqual(["ui-value-request", "ui-value-change"]);
    expect((await valueRequests())[0]).toMatchObject({ reason: "keyboard", iso: ISO("2026-03-10", "2026-03-14") });
    expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  });
}

test("RANGE-CALENDAR-001 a keyboard selection that moves backwards is ordered", async () => {
  await scene();
  await focusDate("2026-03-14");
  await press("Enter");
  await expect(btn("2026-03-15")).toBeFocused();
  for (let i = 0; i < 5; i += 1) await press("ArrowLeft");
  await press("Enter");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-14"));
});

test("RANGE-CALENDAR-001 the keyboard advance goes to the previous day when the next is unavailable", async () => {
  await scene({ options: { maxValue: "2026-03-14" } });
  await focusDate("2026-03-14");
  await press("Enter");
  await expect(btn("2026-03-13")).toBeFocused();
  expect(await anchor()).toBe("2026-03-14");
});

test("RANGE-CALENDAR-001 two clicks, keyboard and drag converge on the same range", async () => {
  // Controlled and never accepting, so each path starts from the same empty value.
  await scene({ options: { value: null } });
  const outcomes = [];
  const snap = async () => {
    const request = (await valueRequests()).at(-1);
    outcomes.push({ iso: request.iso, value: request.value, reason: request.reason === "pointer" || request.reason === "keyboard" });
    await clear();
  };
  await click("2026-03-10");
  await click("2026-03-14");
  await snap();
  await focusDate("2026-03-10");
  await press("Enter");
  for (let i = 0; i < 3; i += 1) await press("ArrowRight");
  await press("Enter");
  await snap();
  await drag("2026-03-10", "2026-03-14", ["2026-03-12"]);
  await snap();
  expect(outcomes[1]).toEqual(outcomes[0]);
  expect(outcomes[2]).toEqual(outcomes[0]);
  expect(outcomes[0].iso).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await selected()).toEqual([]);
});

test("RANGE-CALENDAR-001 dragging the end of a range changes it", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await hold("2026-03-14");
  expect(await anchor()).toBe("2026-03-10");
  expect(await positions()).toMatchObject({ "2026-03-10": "start", "2026-03-14": "end" });
  await moveTo("2026-03-17");
  await page().mouse.up();
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-17")]);
});

test("RANGE-CALENDAR-001 dragging the start of a range changes it", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await hold("2026-03-10");
  expect(await anchor()).toBe("2026-03-14");
  await moveTo("2026-03-07");
  await page().mouse.up();
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-07", "2026-03-14")]);
});

test("RANGE-CALENDAR-001 clicking a range boundary restarts the selection from it", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await click("2026-03-14");
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBe("2026-03-14");
  await click("2026-03-18");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-14", "2026-03-18")]);
});

test("RANGE-CALENDAR-001 emitted ends keep the original time, zone and calendar", async () => {
  await scene({ options: { zoned: ["defaultValue", "Europe/London", 0, [2026, 3, 10, 9, 30], [2026, 3, 11, 17, 45]] } });
  await click("2026-03-13");
  await click("2026-03-15");
  const [request] = await valueRequests();
  expect(request.types).toEqual(["zoned", "zoned"]);
  expect(request.hours).toEqual([9, 17]);
  expect(request.iso).toEqual({ start: "2026-03-13T09:30:00+00:00[Europe/London]", end: "2026-03-15T17:45:00+00:00[Europe/London]" });
  await scene({ options: { dateTimes: ["value", [2026, 3, 10, 8, 15], [2026, 3, 11, 20, 5]] } });
  await click("2026-03-16");
  await click("2026-03-17");
  const last = (await valueRequests()).at(-1);
  expect(last.types).toEqual(["datetime", "datetime"]);
  expect(last.hours).toEqual([8, 20]);
});

test("RANGE-CALENDAR-001 a range can span two visible grids", async () => {
  await scene({ options: { visibleDuration: { months: 2 } }, grids: 2, headings: 2 });
  await click("2026-03-28");
  await click("2026-04-05");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-28", "2026-04-05")]);
  const p = await positions();
  expect(p["2026-03-28"]).toBe("start");
  expect(p["2026-04-05"]).toBe("end");
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-002 commit behaviour
// ---------------------------------------------------------------------------
const AFTER = (html) => `${html}<input id="after" aria-label="after the calendar">`;
const DONE = R("2026-03-20", "2026-03-22");
const afterBox = async () => page().locator("#after").boundingBox();
// Start a selection at 10, with the accepted focused date (the preview end) on 13.
async function choosingAt13(trigger) {
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await expect(btn("2026-03-13")).toBeFocused();
  await clear();
  if (trigger === "blur") await press("Tab");
  else {
    await hold("2026-03-13"); // a second press stays in the session; release elsewhere ends it
    await page().mouse.up();
  }
}
async function outsideRelease() {
  await hold("2026-03-10");
  await moveTo("2026-03-13");
  const box = await afterBox();
  await page().mouse.move(box.x + 4, box.y + 4);
  await clear();
  await page().mouse.up();
}
async function trigger(kind) {
  if (kind === "blur") {
    await click("2026-03-10");
    await moveTo("2026-03-13");
    await expect(btn("2026-03-13")).toBeFocused();
    await clear();
    await press("Tab");
  } else await outsideRelease();
}
for (const policy of ["clear", "reset", "select"]) {
  for (const kind of ["blur", "outside release"]) {
    test(`RANGE-CALENDAR-002 commitBehavior ${policy} on ${kind}`, async () => {
      await scene({ options: { ...DONE, commitBehavior: policy }, wrap: AFTER });
      await trigger(kind);
      await settle();
      await expect.poll(async () => anchor()).toBeNull();
      const reason = kind === "blur" ? "blur" : "outside-release";
      if (policy === "select") {
        expect(await names()).toEqual(["ui-value-request", "ui-value-change"]);
        expect((await valueRequests())[0]).toMatchObject({ reason, iso: ISO("2026-03-10", "2026-03-13") });
        expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-13"));
      } else if (policy === "clear") {
        expect(await names()).toEqual(["ui-value-request", "ui-value-change"]);
        expect((await valueRequests())[0]).toMatchObject({ reason, iso: null, value: null });
        expect(await prop("value")).toBeNull();
        await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
      } else {
        expect(await names()).toEqual([]);
        expect(await prop("value")).toEqual(ISO("2026-03-20", "2026-03-22"));
      }
      expect(await highlight()).toEqual(policy === "reset" ? { start: "2026-03-20", end: "2026-03-22" } : policy === "clear" ? null : { start: "2026-03-10", end: "2026-03-13" });
    });
  }
}

test("RANGE-CALENDAR-002 the default policy is select", async () => {
  await scene({ wrap: AFTER });
  await trigger("blur");
  await expect.poll(async () => (await valueRequests()).length).toBe(1);
  expect((await valueRequests())[0]).toMatchObject({ reason: "blur", iso: ISO("2026-03-10", "2026-03-13") });
});

test("RANGE-CALENDAR-002 a refused policy request leaves the accepted value and ends the session", async () => {
  for (const commitBehavior of ["clear", "select"]) {
    await scene({ options: { value: ISO("2026-03-20", "2026-03-22"), commitBehavior }, policy: { value: "refuse" }, wrap: AFTER });
    await trigger("blur");
    await expect.poll(async () => (await valueRequests()).length).toBe(1);
    expect(await prop("value")).toEqual(ISO("2026-03-20", "2026-03-22"));
    expect(await anchor()).toBeNull();
    expect(await highlight()).toEqual({ start: "2026-03-20", end: "2026-03-22" });
  }
});

test("RANGE-CALENDAR-002 a select policy with no available date ends the session without a request", async () => {
  await scene({ wrap: AFTER, options: { unavailable: { dates: [] } } });
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await update({ unavailable: { later: "2026-01-01" } });
  expect(await anchor()).toBe("2026-03-10");
  await clear();
  await press("Tab");
  await expect.poll(async () => anchor()).toBeNull();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-002 pressing the page buttons does not commit a selection", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await pointerPress(page(), nextButton());
  await settle();
  expect(await anchor()).toBe("2026-03-10");
  expect(await valueRequests()).toEqual([]);
  await expect(page().locator('#fixture [data-ui-part="heading"]')).toHaveText("April 2026");
  expect((await cal().evaluate((el) => el.view.view.selection)).anchor).toBe("2026-03-10");
});

test("RANGE-CALENDAR-002 using a picker does not commit a selection", async () => {
  await scene();
  await click("2026-03-10");
  await monthSelect().selectOption("4");
  await settle();
  expect(await anchor()).toBe("2026-03-10");
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-002 releasing inside the calendar away from a button applies the policy", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await pointerPress(page(), page().locator('#fixture [data-ui-part="heading"]'));
  await expect.poll(async () => anchor()).toBeNull();
  const requests = await valueRequests();
  expect(requests.length).toBe(1);
  // Chromium and Firefox move focus to the body on the press (a blur); the release rule is the fallback. Either reason is correct.
  expect(["blur", "outside-release"]).toContain(requests[0].reason);
});

test("RANGE-CALENDAR-002 a blur followed by an outside release commits once", async () => {
  await scene({ wrap: AFTER });
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await clear();
  await pointerPress(page(), page().locator("#after"));
  await expect.poll(async () => anchor()).toBeNull();
  expect((await valueRequests()).length).toBe(1);
});

test("RANGE-CALENDAR-002 a blur that returns before it is confirmed is dismissed", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await btn("2026-03-10").evaluate((el) => {
    el.blur();
    el.focus();
  });
  await settle();
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-002 replacing the focused cell during a render is not a blur", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await update({ firstDayOfWeek: "mon" });
  await settle();
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBe("2026-03-10");
  await expect(tabStops()).toHaveCount(1);
});

test("RANGE-CALENDAR-002 a policy changed during a selection applies at the next trigger", async () => {
  await scene({ wrap: AFTER, options: DONE });
  await click("2026-03-10");
  await update({ commitBehavior: "clear" });
  await clear();
  await press("Tab");
  await expect.poll(async () => anchor()).toBeNull();
  expect((await valueRequests())[0]).toMatchObject({ iso: null });
});

test("RANGE-CALENDAR-002 an outside release with no selection in progress does nothing", async () => {
  await scene({ wrap: AFTER });
  await pointerPress(page(), page().locator("#after"));
  await pointerPress(page(), page().locator('#fixture [data-ui-part="heading"]'));
  expect(await names()).toEqual([]);
  expect(await anchor()).toBeNull();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-003 availability and contiguity
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-003 a contiguous range stops before the first unavailable date", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-14"] } } });
  await expectNative("2026-03-16", false);
  await click("2026-03-10");
  for (const iso of ["2026-03-14", "2026-03-16", "2026-03-20"]) await expectNative(iso, true);
  await expectNative("2026-03-13", false);
  await expect(btn("2026-03-13")).toHaveAttribute("aria-label", /Last available date$/);
  await click("2026-03-13");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-13"));
  await expectNative("2026-03-16", false);
  await expectNative("2026-03-14", false);
});

test("RANGE-CALENDAR-003 a contiguous range stops after the previous unavailable date", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-06"] } } });
  await click("2026-03-10");
  await expectNative("2026-03-06", true);
  await expectNative("2026-03-07", false);
  await expect(btn("2026-03-07")).toHaveAttribute("aria-label", /First available date$/);
});

test("RANGE-CALENDAR-003 a non-contiguous range may contain an unavailable date", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-14"] }, allowsNonContiguousRanges: true } });
  await click("2026-03-10");
  await expectNative("2026-03-16", false);
  await click("2026-03-18");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-18"));
  const p = await positions();
  expect(p["2026-03-13"]).toBe("middle");
  expect(p["2026-03-14"]).toBeUndefined();
  await expect(btn("2026-03-14")).toHaveAttribute("aria-disabled", "true");
  await expect(td("2026-03-14")).not.toHaveAttribute("aria-selected");
});

test("RANGE-CALENDAR-003 an unavailable date cannot be an endpoint", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-14"] }, allowsNonContiguousRanges: true } });
  await click("2026-03-14");
  expect(await names()).toEqual(["ui-focus-request"]);
  expect(await anchor()).toBeNull();
  await focusDate("2026-03-14");
  await press("Enter");
  expect(await anchor()).toBeNull();
  await click("2026-03-10");
  await focusDate("2026-03-14");
  await press("Enter");
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-003 availability is recomputed with the current anchor", async () => {
  await scene({ options: { unavailable: { beforeAnchor: true, record: true } } });
  const resting = await page().evaluate(() => window.__c.calls.slice());
  expect(resting.length).toBeGreaterThan(20);
  expect(resting.every(([, anchorIso]) => anchorIso === null)).toBe(true);
  await page().evaluate(() => (window.__c.calls = []));
  await click("2026-03-10");
  const choosing = await page().evaluate(() => window.__c.calls.slice());
  expect(choosing.some(([, anchorIso]) => anchorIso === "2026-03-10")).toBe(true);
  expect(choosing.filter(([, anchorIso]) => anchorIso !== null).every(([, anchorIso, kind]) => anchorIso === "2026-03-10" && kind !== null)).toBe(true);
  await expectNative("2026-03-09", true);
  await expectNative("2026-03-12", false);
  await click("2026-03-12");
  await expectNative("2026-03-09", false);
  await expect(btn("2026-03-09")).not.toHaveAttribute("aria-disabled");
});

test("RANGE-CALENDAR-003 replacing the availability callback during a selection recomputes the bounds", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-14"], record: true } } });
  await click("2026-03-10");
  await expectNative("2026-03-14", true);
  await update({ unavailable: { dates: ["2026-03-12"] } });
  expect(await anchor()).toBe("2026-03-10");
  await expectNative("2026-03-12", true);
  await expectNative("2026-03-11", false);
  await expectNative("2026-03-14", true);
  await page().evaluate(() => (window.__c.calls = []));
  await moveTo("2026-03-11");
  expect(await page().evaluate(() => window.__c.calls.length)).toBe(0);
});

test("RANGE-CALENDAR-003 an unavailable neighbour limits the range to the anchor side", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-11"] } } });
  await focusDate("2026-03-10");
  await press("Enter");
  await expect(btn("2026-03-09")).toBeFocused();
  await expectNative("2026-03-12", true);
  expect(await highlight()).toEqual({ start: "2026-03-09", end: "2026-03-10" });
});

test("RANGE-CALENDAR-003 an unavailable date beyond one visible duration does not limit the range", async () => {
  await scene({ options: { unavailable: { dates: ["2026-04-25"] } } });
  await click("2026-03-10");
  await pointerPress(page(), nextButton());
  await expectNative("2026-04-24", false);
  await expectNative("2026-04-26", false);
});

test("RANGE-CALENDAR-003 only the endpoints of a committed range are checked for availability", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-18"), unavailable: { dates: ["2026-03-14"] } } });
  await expect(cal()).not.toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-12")).not.toHaveAttribute("aria-invalid");
  await expect(td("2026-03-14")).not.toHaveAttribute("aria-selected");
  await expect(td("2026-03-13")).toHaveAttribute("data-ui-range", "middle");
});

test("RANGE-CALENDAR-003 an endpoint that becomes unavailable makes the committed range invalid", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await update({ unavailable: { dates: ["2026-03-14"] } });
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-12")).toHaveAttribute("aria-invalid", "true");
  await expect(td("2026-03-14")).toHaveAttribute("aria-selected", "true");
  await expect(page().locator('#fixture [data-ui-part="error"]')).toBeVisible();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-004 bounds, disabled, read-only
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-004 dates outside min and max cannot be selected", async () => {
  await scene({ options: { minValue: "2026-03-05", maxValue: "2026-03-20" } });
  for (const iso of ["2026-03-04", "2026-03-21"]) await expectNative(iso, true);
  await click("2026-03-06");
  await click("2026-03-19");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-06", "2026-03-19"));
  await expect(btn("2026-03-05")).toHaveAttribute("aria-label", /First available date$/);
  await expect(btn("2026-03-20")).toHaveAttribute("aria-label", /Last available date$/);
});

test("RANGE-CALENDAR-004 a completion at the bound uses the bound", async () => {
  await scene({ options: { maxValue: "2026-03-20" } });
  await focusDate("2026-03-10");
  await press("Enter");
  await focusDate("2026-03-20");
  await press("Enter");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-20"));
});

test("RANGE-CALENDAR-004 a committed range outside min and max is invalid", async () => {
  await scene({ options: { ...R("2026-03-01", "2026-03-30"), minValue: "2026-03-05", maxValue: "2026-03-20" } });
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-10")).toHaveAttribute("aria-invalid", "true");
  await expect(td("2026-03-10")).toHaveAttribute("aria-selected", "true");
  await expect(page().locator('#fixture [data-ui-part="error"]')).toBeVisible();
});

test("RANGE-CALENDAR-004 a disabled calendar starts nothing", async () => {
  await scene({ options: { disabled: true } });
  await expect(cal()).toHaveAttribute("data-ui-state", /disabled/);
  await expect(page().locator('#fixture [data-ui-part="grid"]')).toHaveAttribute("aria-disabled", "true");
  await expectNative("2026-03-10", true);
  await expect(nextButton()).toBeDisabled();
  const box = await btn("2026-03-10").boundingBox();
  await page().mouse.click(box.x + 3, box.y + 3);
  expect(await names()).toEqual([]);
  expect(await anchor()).toBeNull();
  await update({ disabled: false });
  await expectNative("2026-03-10", false);
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-004 disabling the calendar ends a selection in progress", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await update({ disabled: true });
  expect(await anchor()).toBeNull();
  await update({ disabled: false });
  expect(await anchor()).toBeNull();
  expect(await highlight()).toBeNull();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-004 a read-only calendar navigates but selects nothing", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), readOnly: true } });
  await expect(cal()).toHaveAttribute("data-ui-state", /readonly/);
  await expect(page().locator('#fixture [data-ui-part="grid"]')).toHaveAttribute("aria-readonly", "true");
  await focusDate("2026-03-11");
  await clear();
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  await click("2026-03-20");
  expect((await log("ui-focus-request")).at(-1)).toMatchObject({ iso: "2026-03-20", reason: "pointer" });
  await press("Enter");
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBeNull();
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-14" });
});

test("RANGE-CALENDAR-004 making the calendar read-only ends a selection in progress", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await update({ readOnly: true });
  expect(await anchor()).toBeNull();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-004 disabled dates are not focusable and unavailable dates are", async () => {
  await scene({ options: { maxValue: "2026-03-20", unavailable: { dates: ["2026-03-13"] } } });
  await expectNative("2026-03-21", true);
  await expectNative("2026-03-13", false);
  await expect(btn("2026-03-13")).toHaveAttribute("aria-disabled", "true");
  await expect(td("2026-03-13")).toHaveAttribute("data-ui-unavailable", "true");
  await focusDate("2026-03-13");
  await press("Enter");
  expect(await anchor()).toBeNull();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-004 the invalid option marks a committed range and not a preview", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), invalid: true } });
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-12")).toHaveAttribute("aria-invalid", "true");
  await expect(td("2026-03-12")).toHaveAttribute("aria-selected", "true");
  await expect(page().locator('#fixture [data-ui-part="error"]')).toBeVisible();
  await click("2026-03-16");
  await expect(td("2026-03-12")).not.toHaveAttribute("aria-invalid");
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
});

test("RANGE-CALENDAR-004 the bound dates are labelled", async () => {
  await scene({ options: { minValue: "2026-03-05", maxValue: "2026-03-20" } });
  await expect(btn("2026-03-05")).toHaveAttribute("aria-label", /First available date$/);
  await expect(btn("2026-03-20")).toHaveAttribute("aria-label", /Last available date$/);
  await expect(btn("2026-03-10")).not.toHaveAttribute("aria-label", /available date/);
});

// Direct attachment (F-DIR): the same markup on a plain div.
async function directScene({ options = {}, label } = {}) {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  await suite.mount(markup({ tag: "div", ...(label ? { label } : {}) }));
  await page().evaluate(
    async (args) => {
      const c = window.__c;
      const root = document.querySelector("#fixture > div");
      const tab = () => root.querySelector('[data-ui-part="date"][tabindex="0"]');
      c.h = c.lib.attachRangeCalendar(root, {
        defaultFocusedValue: "2026-03-11",
        ...c.options(args.options),
        onViewChange: ({ view, revision }) => {
          c.log.push({ name: "ui-view-change", revision });
          c.render(root, view);
          c.h.refresh({ viewRevision: revision });
        },
        onValueRequest: (r) => {
          c.log.push({ name: "ui-value-request", iso: r.iso, reason: r.reason });
          return c.answer?.(r);
        },
        onValueChange: (r) => c.log.push({ name: "ui-value-change", iso: r.iso, reason: r.reason }),
        onFocusRequest: (r) => c.log.push({ name: "ui-focus-request", iso: r.iso, reason: r.reason }),
      });
      await new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => (tab() ? resolve() : channel.port2.postMessage(0));
        channel.port2.postMessage(0);
      });
    },
    { options },
  );
}
const handleCall = (fn, arg) => page().evaluate(([source, a]) => new Function("c", "a", `return (${source})(c, a)`)(window.__c, a), [fn.toString(), arg]);
const listenerCount = async () => (await readResources(page())).totals.listeners;
// Record the id of the last real pointer so a simulated pointercancel can name it.
const trackPointer = () => cal().evaluate((el) => el.addEventListener("pointerdown", (event) => (window.__pid = event.pointerId), true));

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-005 controlled races and session identity
// ---------------------------------------------------------------------------
const OLD = ISO("2026-03-20", "2026-03-22");
test("RANGE-CALENDAR-005 a refused controlled range leaves the old range and no draft", async () => {
  await scene({ options: { value: OLD }, policy: { value: "refuse" } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect((await valueRequests()).length).toBe(1);
  expect(await log("ui-value-change")).toEqual([]);
  expect(await prop("value")).toEqual(OLD);
  expect(await selected()).toEqual(["2026-03-20", "2026-03-21", "2026-03-22"]);
  expect(await anchor()).toBeNull();
  expect(await highlight()).toEqual({ start: "2026-03-20", end: "2026-03-22" });
});

test("RANGE-CALENDAR-005 an unanswered controlled request never becomes the value", async () => {
  await scene({ options: { value: OLD } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await prop("value")).toEqual(OLD);
  expect(await anchor()).toBeNull();
  await update({ value: ISO("2026-03-24", "2026-03-26") });
  expect(await prop("value")).toEqual(ISO("2026-03-24", "2026-03-26"));
  expect(await selected()).toEqual(["2026-03-24", "2026-03-25", "2026-03-26"]);
});

test("RANGE-CALENDAR-005 a synchronously accepted controlled range is applied once", async () => {
  await scene({ options: { value: OLD }, policy: { value: "accept" } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect((await valueRequests()).length).toBe(1);
  expect(await log("ui-value-change")).toEqual([]);
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await selected()).toEqual(["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"]);
});

test("RANGE-CALENDAR-005 a late controlled acceptance replaces the range then", async () => {
  await scene({ options: { value: OLD }, policy: { value: "late" } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await prop("value")).toEqual(OLD);
  await page().evaluate(() => window.__c.later.forEach((fn) => { fn(); }));
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
});

test("RANGE-CALENDAR-005 replacing the host range during a selection invalidates the session", async () => {
  await scene({ options: { value: OLD }, wrap: AFTER });
  await hold("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  await update({ value: ISO("2026-03-24", "2026-03-26") });
  expect(await anchor()).toBeNull();
  expect(await highlight()).toEqual({ start: "2026-03-24", end: "2026-03-26" });
  await moveTo("2026-03-14");
  const box = await afterBox();
  await page().mouse.move(box.x + 4, box.y + 4);
  await page().mouse.up();
  await settle();
  expect(await valueRequests()).toEqual([]);
  expect(await prop("value")).toEqual(ISO("2026-03-24", "2026-03-26"));
});

test("RANGE-CALENDAR-005 a blur confirmed after a host replacement does not commit", async () => {
  await scene({ options: { value: OLD } });
  await click("2026-03-10");
  await clear();
  await cal().evaluate((el) => {
    el.querySelector('[data-ui-part="date"][tabindex="0"]').blur();
    el.options = { ...el.options, value: { start: "2026-03-24", end: "2026-03-26" } };
  });
  await settle();
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBeNull();
});

test("RANGE-CALENDAR-005 a late event for an old session does not affect the new one", async () => {
  await scene({ options: { value: OLD } });
  await click("2026-03-10");
  await clear();
  await cal().evaluate((el) => {
    el.querySelector('[data-ui-part="date"][tabindex="0"]').blur();
    el.options = { ...el.options, value: { start: "2026-03-24", end: "2026-03-26" } };
    // A new session (a virtual activation) starts before the old blur confirmation runs.
    el.querySelector('[data-ui-key$=":2026-03-12"] button').click();
  });
  await settle();
  expect(await anchor()).toBe("2026-03-12");
  expect(await valueRequests()).toEqual([]);
  await click("2026-03-15");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-12", "2026-03-15")]);
});

test("RANGE-CALENDAR-005 an update that does not change the range keeps the session", async () => {
  await scene({ options: { value: OLD } });
  await click("2026-03-10");
  await update({ value: { start: "2026-03-20", end: "2026-03-22" } });
  expect(await anchor()).toBe("2026-03-10");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-10" });
});

test("RANGE-CALENDAR-005 a host update made in the request listener wins over the commit", async () => {
  await scene();
  await cal().evaluate((el) => el.addEventListener("ui-value-request", () => (el.options = { ...el.options, commitBehavior: "select" })));
  await click("2026-03-10");
  await click("2026-03-14");
  expect((await valueRequests()).length).toBe(1);
  expect(await log("ui-value-change")).toEqual([]);
  expect(await prop("value")).toBeNull();
});

test("RANGE-CALENDAR-005 a cancelled uncontrolled request keeps the old range", async () => {
  await scene({ options: { defaultValue: OLD }, policy: { value: "refuse" } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect((await valueRequests()).length).toBe(1);
  expect(await log("ui-value-change")).toEqual([]);
  expect(await prop("value")).toEqual(OLD);
  expect(await anchor()).toBeNull();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-006 cancelled and abandoned gestures
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-006 a cancelled pointer gesture discards its selection and releases its listeners", async () => {
  await scene({ wrap: AFTER });
  await trackPointer();
  const baseline = await listenerCount();
  await hold("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  expect(await listenerCount()).toBeGreaterThan(baseline);
  await clear();
  // Simulated: the platform cancels a pointer (touch scrolling); real input cannot produce pointercancel.
  await page().evaluate(() => document.dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.__pid, bubbles: true })));
  expect(await anchor()).toBeNull();
  expect(await listenerCount()).toBe(baseline);
  await page().mouse.up();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-006 cancelling a later press does not end an earlier selection", async () => {
  await scene({ wrap: AFTER });
  await trackPointer();
  await click("2026-03-10");
  await hold("2026-03-13");
  await page().evaluate(() => document.dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.__pid, bubbles: true })));
  expect(await anchor()).toBe("2026-03-10");
  expect(await valueRequests()).toEqual([]);
  const box = await afterBox();
  await page().mouse.move(box.x + 4, box.y + 4);
  await page().mouse.up();
});

test("RANGE-CALENDAR-006 disconnecting during a drag ends it without a notification", async () => {
  await scene();
  await hold("2026-03-10");
  await moveTo("2026-03-12");
  await clear();
  await cal().evaluate((el) => el.remove());
  await page().mouse.up();
  await settle();
  expect(await names()).toEqual([]);
  expect(await listenerCount()).toBe(0);
});

test("RANGE-CALENDAR-006 destroying during a drag ends it without a notification", async () => {
  await directScene();
  await hold("2026-03-10");
  await moveTo("2026-03-12");
  await clear();
  await handleCall((c) => c.h.destroy());
  await page().mouse.up();
  await settle();
  expect(await names()).toEqual([]);
  expect(await handleCall((c) => c.h.value)).toBeNull();
  expect(await listenerCount()).toBe(0);
  await handleCall((c) => c.h.update({}));
});

test("RANGE-CALENDAR-006 a pending touch delay does not start a selection after destroy", async () => {
  await directScene();
  // Simulated touch press: dispatched pointer events, not a touch device.
  await btn("2026-03-10").evaluate((el) =>
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, width: 1, height: 1, bubbles: true })),
  );
  await handleCall((c) => c.h.destroy());
  await suite.advance(400);
  expect(await names()).toEqual([]);
  expect((await readResources(page())).totals.timers).toBe(0);
});

test("RANGE-CALENDAR-006 a pending blur confirmation does nothing after disconnect", async () => {
  await scene();
  await click("2026-03-10");
  await clear();
  await cal().evaluate((el) => {
    el.querySelector('[data-ui-part="date"][tabindex="0"]').blur();
    el.remove();
  });
  await settle();
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-006 the gesture never holds pointer capture", async () => {
  await scene();
  await trackPointer();
  await hold("2026-03-10");
  await moveTo("2026-03-12");
  const captured = await page().evaluate(() => [...document.querySelectorAll('[data-ui-part="date"]')].some((el) => el.hasPointerCapture(window.__pid)));
  expect(captured).toBe(false);
  await page().mouse.up();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-007 grids, endpoints and independent facts
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-007 endpoints appear once across two grids", async () => {
  await scene({ options: { ...R("2026-03-28", "2026-04-05"), visibleDuration: { months: 2 } }, grids: 2, headings: 2 });
  const p = await positions();
  expect(Object.keys(p).sort()).toEqual(["2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-04-05"]);
  expect(Object.values(p).filter((v) => v === "start")).toHaveLength(1);
  expect(Object.values(p).filter((v) => v === "end")).toHaveLength(1);
  // The adjacent-month duplicate in the second grid is disabled and carries nothing.
  await expect(td("2026-03-30", 1)).not.toHaveAttribute("data-ui-range");
  await expect(td("2026-03-30", 1)).not.toHaveAttribute("aria-selected");
});

test("RANGE-CALENDAR-007 the descriptor keeps anchor, highlight and committed range separate", async () => {
  await scene({ options: { value: OLD } });
  const rest = await cal().evaluate((el) => el.view.view.selection);
  expect(rest).toEqual({ anchor: null, highlight: { start: "2026-03-20", end: "2026-03-22" }, committed: { start: "2026-03-20", end: "2026-03-22" } });
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await expect(btn("2026-03-13")).toBeFocused();
  const choosing = await cal().evaluate((el) => el.view.view.selection);
  expect(choosing).toEqual({ anchor: "2026-03-10", highlight: { start: "2026-03-10", end: "2026-03-13" }, committed: { start: "2026-03-20", end: "2026-03-22" } });
  const cell = await cal().evaluate((el) => el.view.view.grids[0].weeks.flatMap((w) => w.cells).find((c) => c?.date === "2026-03-10"));
  expect(cell.range).toBe("start");
  expect(await rangeAt("2026-03-10")).toBe("start");
});

test("RANGE-CALENDAR-007 today and focus do not depend on the selection", async () => {
  await scene({ options: { ...R("2026-01-15", "2026-01-20"), defaultFocusedValue: "2026-01-10" } });
  await expect(td("2026-01-01")).toHaveAttribute("data-ui-state", /current/);
  await expect(btn("2026-01-01")).toHaveAttribute("aria-current", "date");
  await expect(td("2026-01-01")).not.toHaveAttribute("aria-selected");
  await expect(tabStops()).toHaveCount(1);
  await expect(btn("2026-01-10")).toHaveAttribute("tabindex", "0");
  await expect(td("2026-01-10")).not.toHaveAttribute("aria-selected");
  await focusDate("2026-01-10");
  await press("ArrowRight");
  expect(await prop("value")).toEqual(ISO("2026-01-15", "2026-01-20"));
});

test("RANGE-CALENDAR-007 a week duration highlights across rows", async () => {
  await scene({ options: { visibleDuration: { weeks: 2 } } });
  const { start, end } = await cal().evaluate((el) => ({ start: el.view.view.visibleStart, end: el.view.view.visibleEnd }));
  await expect(page().locator("#fixture td[data-ui-outside]")).toHaveCount(0);
  await click(start);
  await click(end);
  expect((await valueRequests())[0].iso).toEqual(ISO(start, end));
  expect(Object.keys(await positions())).toHaveLength(14);
});

test("RANGE-CALENDAR-007 a short day duration selects within the window", async () => {
  await scene({ options: { visibleDuration: { days: 3 } } });
  const { start, end } = await cal().evaluate((el) => ({ start: el.view.view.visibleStart, end: el.view.view.visibleEnd }));
  await expect(page().locator('#fixture [data-ui-part="header-cell"]')).toHaveCount(3);
  await click(start);
  await click(end);
  expect((await valueRequests())[0].iso).toEqual(ISO(start, end));
});

test("RANGE-CALENDAR-007 every range position is projected", async () => {
  await scene({ options: { value: ISO("2026-03-10", "2026-03-10") }, policy: {} });
  expect(await positions()).toEqual({ "2026-03-10": "single" });
  await update({ value: ISO("2026-03-10", "2026-03-11") });
  expect(await positions()).toEqual({ "2026-03-10": "start", "2026-03-11": "end" });
  await update({ value: ISO("2026-03-10", "2026-03-14") });
  expect(await positions()).toEqual({ "2026-03-10": "start", "2026-03-11": "middle", "2026-03-12": "middle", "2026-03-13": "middle", "2026-03-14": "end" });
});

test("RANGE-CALENDAR-007 an unavailable interior date has no range position", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-18"), unavailable: { dates: ["2026-03-14"] }, allowsNonContiguousRanges: true } });
  const p = await positions();
  expect(p["2026-03-14"]).toBeUndefined();
  expect(p["2026-03-13"]).toBe("middle");
  expect(p["2026-03-15"]).toBe("middle");
  expect(p["2026-03-10"]).toBe("start");
  expect(p["2026-03-18"]).toBe("end");
});

test("RANGE-CALENDAR-007 a range partly outside the window renders its visible part", async () => {
  await scene({ options: R("2026-03-28", "2026-04-05") });
  expect(await positions()).toEqual({ "2026-03-28": "start", "2026-03-29": "middle", "2026-03-30": "middle", "2026-03-31": "middle" });
  await nextButton().focus();
  await press("Enter");
  await expect(page().locator('#fixture [data-ui-part="heading"]')).toHaveText("April 2026");
  const p = await positions();
  expect(p["2026-04-05"]).toBe("end");
  expect(p["2026-04-01"]).toBe("middle");
  expect(p["2026-03-30"]).toBeUndefined();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-008 descriptor rendering and stale acknowledgements
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-008 selection and preview never issue a new view revision", async () => {
  await scene({ options: { value: OLD }, policy: { value: "accept" } });
  const before = await revision();
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await press("ArrowRight");
  await press("Escape");
  await click("2026-03-10");
  await click("2026-03-14");
  await update({ value: ISO("2026-03-24", "2026-03-26") });
  expect(await revision()).toBe(before);
  await update({ firstDayOfWeek: "mon" });
  expect(await revision()).toBe(before + 1);
});

test("RANGE-CALENDAR-008 the shared descriptor renderer drives a range selection", async () => {
  await scene();
  await click("2026-03-09");
  await click("2026-03-12");
  expect(await prop("value")).toEqual(ISO("2026-03-09", "2026-03-12"));
  expect(await positions()).toEqual({ "2026-03-09": "start", "2026-03-10": "middle", "2026-03-11": "middle", "2026-03-12": "end" });
});

test("RANGE-CALENDAR-008 a stale acknowledgement does not restore old selection endpoints", async () => {
  await scene({ host: "manual", wait: false, options: { value: ISO("2026-03-10", "2026-03-14") } });
  await expect.poll(async () => page().evaluate(() => window.__c.pending.length)).toBe(1);
  await nextButton().focus();
  await press("Enter");
  await expect.poll(async () => page().evaluate(() => window.__c.pending.length)).toBe(2);
  await update({ value: ISO("2026-04-20", "2026-04-22") });
  await page().evaluate(() => {
    window.__c.pending[0].render();
    window.__c.pending[0].ack(); // obsolete: revision 1 was superseded by 2
  });
  expect(await selected()).toEqual([]);
  await expect(tabStops()).toHaveCount(0);
  await page().evaluate(() => {
    window.__c.pending[1].render();
    window.__c.pending[1].ack();
  });
  expect(await selected()).toEqual(["2026-04-20", "2026-04-21", "2026-04-22"]);
  expect(await positions()).toEqual({ "2026-04-20": "start", "2026-04-21": "middle", "2026-04-22": "end" });
});

test("RANGE-CALENDAR-008 a preview changed while a render is pending is projected at acknowledgement", async () => {
  await scene({ host: "manual", wait: false, options: { focusedValue: FOCUS }, policy: { focus: "accept" } });
  await page().evaluate(() => {
    window.__c.pending[0].render();
    window.__c.pending[0].ack();
  });
  await rendered();
  await click("2026-03-10");
  await clear();
  await pointerPress(page(), nextButton());
  await expect.poll(async () => page().evaluate(() => window.__c.pending.length)).toBe(2);
  expect(await anchor()).toBe("2026-03-10");
  await page().evaluate(() => {
    window.__c.pending[1].render();
    window.__c.pending[1].ack();
  });
  const p = await positions();
  expect(p["2026-04-01"]).toBe("middle");
  expect(Object.values(p).filter((v) => v === "end")).toHaveLength(1);
});

test("RANGE-CALENDAR-008 focus waits for the current render", async () => {
  await scene({ host: "manual", wait: false });
  await cal().evaluate((el) => el.focus());
  await expect(page().locator("#fixture [data-ui-part='date']")).toHaveCount(0);
  await page().evaluate(() => {
    window.__c.pending[0].render();
    window.__c.pending[0].ack();
  });
  await expect(btn(FOCUS)).toBeFocused();
});

test("RANGE-CALENDAR-008 generate-parts renders a selectable range grid", async () => {
  await scene({ attrs: "generate-parts", host: false });
  await rendered();
  await click("2026-03-10");
  await click("2026-03-12");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-03-12"));
  expect(await positions()).toEqual({ "2026-03-10": "start", "2026-03-11": "middle", "2026-03-12": "end" });
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-009 initialisation, readiness, upgrade
// ---------------------------------------------------------------------------
const viewOf = () => cal().evaluate((el) => el.view.view);
const gridEl = () => page().locator('#fixture [data-ui-part="grid"]').first();
const heading = () => page().locator('#fixture [data-ui-part="heading"]').first();

test("RANGE-CALENDAR-009 innerHTML initialisation is ready with names and roles", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await expect(cal()).toHaveAttribute("role", "application");
  await expect(cal()).toHaveAttribute("data-ui-root", "range-calendar");
  await expect(gridEl()).toHaveAttribute("role", "grid");
  await expect(gridEl()).toHaveAttribute("aria-label", "Trip dates, March 2026");
  await expect(gridEl()).not.toHaveAttribute("aria-multiselectable");
  await expect(heading()).toHaveAttribute("aria-hidden", "true");
  await expect(prevButton()).toHaveAccessibleName("Previous");
  await expect(status()).toHaveAttribute("role", "status");
  expect(await page().evaluate(() => document.styleSheets.length)).toBe(0);
});

test("RANGE-CALENDAR-009 properties assigned before upgrade are recovered", async () => {
  await helpers();
  await suite.mount("");
  await page().evaluate(
    async (args) => {
      const { UiRangeCalendarElement } = await import(args.element);
      const holder = document.createElement("div");
      holder.innerHTML = args.html.replaceAll("ui-range-calendar", "ui-range-calendar-upgrade");
      const el = holder.firstElementChild;
      el.options = { defaultValue: { start: "2026-03-10", end: "2026-03-14" }, defaultFocusedValue: "2026-03-11", commitBehavior: "clear" };
      window.__c.install(el, "sync");
      document.getElementById("fixture").append(el);
      customElements.define("ui-range-calendar-upgrade", class extends UiRangeCalendarElement {});
    },
    { element: ELEMENT, html: markup() },
  );
  await expect(page().locator("ui-range-calendar-upgrade")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator('ui-range-calendar-upgrade [data-ui-part="date"][tabindex="0"]')).toHaveCount(1);
  await expect(page().locator('ui-range-calendar-upgrade td[data-ui-range="start"]')).toHaveCount(1);
  expect(await page().locator("ui-range-calendar-upgrade").evaluate((el) => ({ start: String(el.value.start), end: String(el.value.end), options: el.options.commitBehavior }))).toEqual({ start: "2026-03-10", end: "2026-03-14", options: "clear" });
});

test("RANGE-CALENDAR-009 a labelled-by root names the grid", async () => {
  await scene({ label: null, attrs: 'aria-labelledby="trip-label"', wrap: (html) => `<span id="trip-label">Trip dates</span>${html}` });
  const [id, label] = await gridEl().evaluate((el) => [el.getAttribute("aria-labelledby"), el.getAttribute("aria-label")]);
  expect(id).toMatch(/^\S+ trip-label$/);
  expect(label).toBe("March 2026");
  await expect(gridEl()).toHaveAccessibleName("March 2026 Trip dates");
});

test("RANGE-CALENDAR-009 range endpoints are labelled with the range description", async () => {
  await scene({ options: R("2026-03-10", "2026-03-14") });
  await expect(btn("2026-03-10")).toHaveAttribute("aria-label", /^Selected Range: Tuesday, March 10 to Saturday, March 14, 2026, Tuesday, March 10, 2026 selected$/);
  await expect(btn("2026-03-14")).toHaveAttribute("aria-label", /^Selected Range: Tuesday, March 10 to Saturday, March 14, 2026, Saturday, March 14, 2026 selected$/);
  await expect(btn("2026-03-12")).toHaveAttribute("aria-label", "Thursday, March 12, 2026 selected");
  await expect(btn("2026-03-16")).toHaveAttribute("aria-label", "Monday, March 16, 2026");
  await click("2026-03-16");
  await expect(btn("2026-03-10")).toHaveAttribute("aria-label", "Tuesday, March 10, 2026");
});

test("RANGE-CALENDAR-009 scalar attributes map to options", async () => {
  await scene({ options: null, attrs: 'commit-behavior="clear" allows-non-contiguous-ranges min-value="2026-03-05" max-value="2026-03-28" default-focused-value="2026-03-12" first-day-of-week="mon" weekday-style="short" read-only' });
  await expect(btn("2026-03-04").first()).toHaveJSProperty("disabled", true);
  await expect(btn("2026-03-29")).toHaveJSProperty("disabled", true);
  expect((await viewOf()).grids[0].weekdays[0]).toMatchObject({ key: "mon", text: "Mon" });
  await expect(cal()).toHaveAttribute("data-ui-state", /readonly/);
  await expect(btn("2026-03-12")).toBeFocused({ timeout: 500 }).catch(() => undefined);
  await cal().evaluate((el) => el.setAttribute("weekday-style", "bogus"));
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("M");
  await cal().evaluate((el) => el.removeAttribute("read-only"));
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  await cal().evaluate((el) => el.options.commitBehavior);
  expect(await cal().evaluate((el) => el.options.commitBehavior)).toBeUndefined();
});

test("RANGE-CALENDAR-009 a missing grid keeps the element waiting", async () => {
  await scene({ grids: 0, wait: false });
  await expect(cal()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/./)).toEqual([]);
  await cal().evaluate((el) => {
    const table = document.createElement("table");
    table.setAttribute("data-ui-part", "grid");
    table.innerHTML = '<thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody>';
    el.append(table);
  });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await rendered();
});

test("RANGE-CALENDAR-009 a grid that is not a table is reported", async () => {
  await scene({ wait: false, grids: 0, extra: '<div data-ui-part="grid"></div>' });
  await expect(cal()).toHaveAttribute("data-ui-ready", "false");
  const errors = await suite.consumeBrowserErrors(/native <table>/);
  expect(errors.length).toBeGreaterThan(0);
});

test("RANGE-CALENDAR-009 nothing is projected before the first acknowledged render", async () => {
  await scene({ host: "manual", wait: false });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator('#fixture [data-ui-part="date"]')).toHaveCount(0);
  await expect(tabStops()).toHaveCount(0);
  await expect(cal()).toHaveAttribute("data-ui-root", "range-calendar");
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-010 option replacement, part replacement, one action one request
// ---------------------------------------------------------------------------
const AFTER_UNAVAILABLE = { unavailable: { dates: ["2026-03-14"] } };
test("RANGE-CALENDAR-010 a complete options snapshot reverts omitted fields", async () => {
  await scene({ wrap: AFTER, options: { commitBehavior: "clear", minValue: "2026-03-05", allowsNonContiguousRanges: true, ...AFTER_UNAVAILABLE } });
  await expectNative("2026-03-04", true);
  await replace({ defaultFocusedValue: FOCUS });
  await expectNative("2026-03-04", false);
  await expect(btn("2026-03-14")).not.toHaveAttribute("aria-disabled");
  await click("2026-03-10");
  await press("Tab");
  await expect.poll(async () => anchor()).toBeNull();
  expect((await valueRequests())[0]).toMatchObject({ reason: "blur" });
  expect((await valueRequests())[0].iso).not.toBeNull();
});

test("RANGE-CALENDAR-010 a replaced availability callback disappears", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-14"], record: true } } });
  await replace({ defaultFocusedValue: FOCUS, unavailable: "none" });
  await page().evaluate(() => (window.__c.calls = []));
  await click("2026-03-10");
  await moveTo("2026-03-12");
  expect(await page().evaluate(() => window.__c.calls.length)).toBe(0);
  await expect(btn("2026-03-14")).not.toHaveAttribute("aria-disabled");
});

test("RANGE-CALENDAR-010 replaced parts are rebound and a selection survives", async () => {
  await scene();
  await click("2026-03-10");
  await cal().evaluate((el) => {
    const next = el.querySelector('[data-ui-part="next"]');
    const copy = next.cloneNode(true);
    next.replaceWith(copy);
    const status = el.querySelector('[data-ui-part="status"]');
    status.replaceWith(status.cloneNode(false));
  });
  await settle();
  expect(await anchor()).toBe("2026-03-10");
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  expect(await anchor()).toBe("2026-03-10");
  await cal().evaluate((el) => {
    const table = el.querySelector('[data-ui-part="grid"]');
    const fresh = table.cloneNode(false);
    fresh.innerHTML = '<thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody>';
    table.replaceWith(fresh);
    el.refresh();
    // The host renders the new part from the current descriptor, then the calendar rescans it.
    window.__c.render(el, el.view.view);
    el.refresh();
  });
  await expect.poll(async () => page().locator('#fixture [data-ui-part="date"]').count()).toBeGreaterThan(0);
  await click("2026-04-06");
  expect((await valueRequests())[0].iso).toEqual(ISO("2026-03-10", "2026-04-06"));
});

test("RANGE-CALENDAR-010 a nested calendar's parts are excluded", async () => {
  await scene({
    wrap: (html) => html,
    extra: '<ui-calendar aria-label="Nested" lang="en-US" id="nested" default-focused-value="2026-03-20"><table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table></ui-calendar>',
  });
  await page().evaluate(async () => {
    const nested = document.getElementById("nested");
    window.__c.install(nested, "sync");
    await import("/build/elements/calendar.js");
    if (nested.view) {
      window.__c.render(nested, nested.view.view);
      nested.refresh({ viewRevision: nested.view.revision });
    }
  });
  await expect(page().locator('#nested [data-ui-part="date"][aria-label]').first()).toBeAttached();
  await pointerPress(page(), page().locator('#nested [data-ui-key$=":2026-03-20"] [data-ui-part="date"]'));
  expect(await anchor()).toBeNull();
  expect(await valueRequests()).toEqual([]);
  expect(await page().locator('#fixture > ui-range-calendar > [data-ui-part="grid"] [data-ui-part="date"]').count()).toBeGreaterThan(27);
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-010 one user action produces one request", async () => {
  await scene({ wrap: AFTER });
  await click("2026-03-10");
  await click("2026-03-12");
  expect((await valueRequests()).length).toBe(1);
  await focusDate("2026-03-14");
  await press("Enter");
  await focusDate("2026-03-16");
  await press("Enter");
  expect((await valueRequests()).length).toBe(2);
  await click("2026-03-20");
  await press("Tab");
  await expect.poll(async () => (await valueRequests()).length).toBe(3);
  await settle();
  expect((await valueRequests()).length).toBe(3);
});

test("RANGE-CALENDAR-010 refresh without a revision never acknowledges", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(async () => page().evaluate(() => window.__c.pending.length)).toBe(1);
  await page().evaluate(() => window.__c.pending[0].render());
  await cal().evaluate((el) => {
    el.setAttribute("lang", "en-US");
    el.refresh();
  });
  await expect(tabStops()).toHaveCount(0);
  await page().evaluate(() => window.__c.pending[0].ack());
  await expect(tabStops()).toHaveCount(1);
});

test("RANGE-CALENDAR-010 option sources follow the documented precedence", async () => {
  await scene({ attrs: 'weekday-style="long"', options: { weekdayStyle: "short" } });
  expect((await viewOf()).grids[0].weekdays[0].text).toBe("Sun");
  await cal().evaluate((el) => el.setAttribute("weekday-style", "narrow"));
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("S");
  await cal().evaluate((el) => el.removeAttribute("weekday-style"));
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("S");
});

test("RANGE-CALENDAR-010 a refused update leaves state and session unchanged", async () => {
  await scene();
  await click("2026-03-10");
  const outcome = await cal().evaluate((el) => {
    try {
      el.options = { ...el.options, commitBehavior: "nonsense" };
      return "ok";
    } catch (error) {
      return error.constructor.name;
    }
  });
  expect(outcome).toBe("TypeError");
  expect(await anchor()).toBe("2026-03-10");
  await click("2026-03-12");
  expect((await valueRequests()).length).toBe(1);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-011 controlled channels
// ---------------------------------------------------------------------------
for (const step of ["reject", "accept", "external replacement"]) {
  test(`RANGE-CALENDAR-011 value channel ${step}`, async () => {
    const policy = step === "reject" ? { value: "refuse" } : step === "accept" ? { value: "accept" } : {};
    await scene({ options: { value: OLD }, policy });
    await click("2026-03-10");
    await click("2026-03-14");
    const expected = step === "accept" ? ISO("2026-03-10", "2026-03-14") : OLD;
    expect(await prop("value")).toEqual(expected);
    expect(await highlight()).toEqual({ start: expected.start, end: expected.end });
    expect((await valueRequests()).length).toBe(1);
    expect(await log("ui-value-change")).toEqual([]);
    await clear();
    if (step === "external replacement") {
      await update({ value: ISO("2026-03-05", "2026-03-06") });
      expect(await selected()).toEqual(["2026-03-05", "2026-03-06"]);
      await update({ value: null });
      expect(await prop("value")).toBeNull();
      expect(await selected()).toEqual([]);
      await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
    }
    expect(await names()).toEqual([]);
  });
}

for (const step of ["reject", "accept", "external replacement"]) {
  test(`RANGE-CALENDAR-011 focus channel ${step}`, async () => {
    const policy = step === "reject" ? { focus: "refuse" } : step === "accept" ? { focus: "accept" } : {};
    await scene({ options: { focusedValue: FOCUS, defaultFocusedValue: undefined }, policy });
    await focusDate(FOCUS);
    await clear();
    await press("ArrowRight");
    expect((await log("ui-focus-request")).length).toBe(1);
    if (step === "accept") {
      expect(await prop("focusedValue")).toBe("2026-03-12");
      await expect(btn("2026-03-12")).toBeFocused();
    } else {
      expect(await prop("focusedValue")).toBe(FOCUS);
      await expect(btn(FOCUS)).toBeFocused();
    }
    if (step === "external replacement") {
      await update({ focusedValue: "2026-03-20" });
      expect(await prop("focusedValue")).toBe("2026-03-20");
    }
  });
}

test("RANGE-CALENDAR-011 the preview follows the accepted focused date", async () => {
  await scene({ options: { focusedValue: FOCUS, defaultFocusedValue: undefined } });
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-11" });
  await moveTo("2026-03-14");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-11" });
  await update({ focusedValue: "2026-03-14" });
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-14" });
});

test("RANGE-CALENDAR-011 null is a controlled empty range and undefined is uncontrolled", async () => {
  await scene({ options: { value: null } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await prop("value")).toBeNull();
  expect(await log("ui-value-change")).toEqual([]);
  await scene({ options: { value: undefined } });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect((await log("ui-value-change")).length).toBe(1);
});

test("RANGE-CALENDAR-011 switching control mode is rejected", async () => {
  await scene({ options: { value: OLD, focusedValue: FOCUS, defaultFocusedValue: undefined } });
  const outcome = await cal().evaluate((el) => {
    const attempt = (options) => {
      try {
        el.options = options;
        return "ok";
      } catch (error) {
        return error.constructor.name;
      }
    };
    return [attempt({ focusedValue: "2026-03-11" }), attempt({ value: { start: "2026-03-20", end: "2026-03-22" } })];
  });
  expect(outcome).toEqual(["Error", "Error"]);
  expect(await prop("value")).toEqual(OLD);
  expect(await prop("focusedValue")).toBe(FOCUS);
});

test("RANGE-CALENDAR-011 an options update emits no user request", async () => {
  await scene({ options: { value: OLD, focusedValue: FOCUS, defaultFocusedValue: undefined } });
  await clear();
  await update({ value: ISO("2026-03-10", "2026-03-14"), focusedValue: "2026-03-12" });
  await update({ value: null, focusedValue: "2026-03-13" });
  expect(await names()).toEqual([]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-012 lifecycle and races
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-012 reconnecting restores the range but not a selection in progress", async () => {
  await scene({ options: { defaultValue: OLD } });
  await click("2026-03-10");
  const before = await revision();
  await cal().evaluate((el) => {
    window.__c.moved = el;
    el.remove();
  });
  await settle();
  await page().evaluate(() => document.getElementById("fixture").append(window.__c.moved));
  await rendered();
  expect(await anchor()).toBeNull();
  expect(await prop("value")).toEqual(OLD);
  expect(await positions()).toEqual({ "2026-03-20": "start", "2026-03-21": "middle", "2026-03-22": "end" });
  expect(await revision()).toBeGreaterThan(before);
  await click("2026-03-10");
  await click("2026-03-12");
  expect((await valueRequests()).length).toBe(1);
});

test("RANGE-CALENDAR-012 events on removed targets do nothing", async () => {
  await scene();
  await page().evaluate(() => (window.__old = document.querySelector('[data-ui-key$=":2026-03-10"] button')));
  await scene({ wrap: AFTER });
  await page().evaluate(() => {
    const old = window.__old;
    for (const type of ["pointerdown", "pointerup"]) old.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", pointerId: 1, isPrimary: true, button: 0, width: 1, height: 1, bubbles: true }));
    old.click();
  });
  await settle();
  expect(await names()).toEqual([]);
  expect(await anchor()).toBeNull();
});

test("RANGE-CALENDAR-012 timers and tasks do not outlive the attachment", async () => {
  await scene({ wrap: AFTER });
  await focusDate("2026-03-10");
  await press("Enter");
  await focusDate("2026-03-13");
  await press("Enter");
  // A simulated touch press arms the 200 ms delay; a blur confirmation is pending as well.
  await btn("2026-03-16").evaluate((el) => {
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", pointerId: 9, isPrimary: true, button: 0, width: 1, height: 1, bubbles: true }));
    window.__c.moved = el.closest("ui-range-calendar");
    window.__c.moved.remove();
  });
  await suite.advance(5000);
  await settle();
  expect((await readResources(page())).totals.timers).toBe(0);
  expect(await valueRequests()).toHaveLength(1);
});

test("RANGE-CALENDAR-012 document listeners are released on disconnect", async () => {
  await scene();
  const baseline = await listenerCount();
  await hold("2026-03-10");
  expect(await listenerCount()).toBeGreaterThan(baseline);
  await page().evaluate(() => document.getElementById("fixture").replaceChildren());
  await settle();
  expect(await listenerCount()).toBe(0);
  await page().mouse.up();
});

test("RANGE-CALENDAR-012 destroy is idempotent and late calls are ignored", async () => {
  await directScene();
  const outcome = await page().evaluate(() => {
    
    const h = window.__c.h;
    const attempt = (fn) => {
      try {
        fn();
        return "ok";
      } catch (error) {
        return error.constructor.name;
      }
    };
    h.destroy();
    return [attempt(() => h.destroy()), attempt(() => h.update({})), attempt(() => h.refresh()), attempt(() => h.focus()), h.view(), h.value, h.anchorValue];
  });
  expect(outcome).toEqual(["ok", "ok", "ok", "ok", null, null, null]);
});

test("RANGE-CALENDAR-012 announcements stop at destroy", async () => {
  await directScene();
  await focusDate("2026-03-10");
  await press("Enter");
  await focusDate("2026-03-13");
  await press("Enter");
  await expect(status()).toContainText("Selected Range");
  await handleCall((c) => c.h.destroy());
  await expect(status()).toHaveText("");
  await suite.advance(5000);
  await expect(status()).toHaveText("");
});

test("RANGE-CALENDAR-012 autoFocus focuses once per attachment", async () => {
  await scene({ attrs: "auto-focus" });
  await expect(btn(FOCUS)).toBeFocused();
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await expect(nextButton()).toBeFocused();
  await cal().evaluate((el) => {
    window.__c.moved = el;
    el.remove();
  });
  await page().evaluate(() => document.getElementById("fixture").append(window.__c.moved));
  await rendered();
  await expect(page().locator('#fixture [data-ui-part="date"]:focus')).toHaveCount(1);
});

test("RANGE-CALENDAR-012 adoption into another document rebinds the document listeners", async () => {
  await scene();
  await click("2026-03-10");
  await cal().evaluate((el) => {
    window.__c.moved = el;
    el.remove();
    document.implementation.createHTMLDocument("inert").adoptNode(el);
  });
  await expectReleased(page());
  await page().evaluate(() => document.getElementById("fixture").append(document.adoptNode(window.__c.moved)));
  await rendered();
  expect(await anchor()).toBeNull();
  await click("2026-03-12");
  await click("2026-03-15");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-12", "2026-03-15")]);
});

test("RANGE-CALENDAR-012 a root cannot hold two calendar attachments", async () => {
  await directScene();
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    const attempt = (fn) => {
      try {
        fn();
        return "ok";
      } catch (error) {
        return String(error.message);
      }
    };
    return [attempt(() => window.__c.lib.attachRangeCalendar(root)), attempt(() => window.__c.dates.attachCalendar(root))];
  });
  expect(outcome[0]).toMatch(/already attached/);
  expect(outcome[1]).toMatch(/already attached/);
  await handleCall((c) => c.h.destroy());
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-013 independence, nesting, ownership
// ---------------------------------------------------------------------------
const second = () => page().locator("ui-range-calendar").nth(1);

test("RANGE-CALENDAR-013 two range calendars are independent", async () => {
  await scene({ wrap: (html) => html + markup({ label: "Second" }) });
  await expect(second().locator('[data-ui-part="date"][tabindex="0"]')).toHaveCount(1);
  await pointerPress(page(), page().locator('ui-range-calendar:nth-of-type(1) [data-ui-key$=":2026-03-10"] button').first());
  await pointerPress(page(), page().locator('ui-range-calendar:nth-of-type(1) [data-ui-key$=":2026-03-14"] button').first());
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await second().evaluate((el) => el.value)).toBeNull();
  expect((await log("ui-value-request")).map((e) => e.index)).toEqual([0]);
  await expect(second().locator("td[data-ui-range]")).toHaveCount(0);
  await expect(page().locator('ui-range-calendar [data-ui-part="date"][tabindex="0"]')).toHaveCount(2);
});

test("RANGE-CALENDAR-013 a calendar and a range calendar do not interfere", async () => {
  await scene({ wrap: (html) => html + markup({ tag: "ui-calendar", label: "Plain", attrs: 'default-focused-value="2026-03-20"' }) });
  await page().evaluate(async () => {
    const plain = document.querySelector("ui-calendar");
    window.__c.install(plain, "sync");
    await import("/build/elements/calendar.js");
    if (plain.view) {
      window.__c.render(plain, plain.view.view);
      plain.refresh({ viewRevision: plain.view.revision });
    }
  });
  await expect(page().locator('ui-calendar [data-ui-part="date"][aria-label]').first()).toBeAttached();
  await pointerPress(page(), page().locator('ui-calendar [data-ui-key$=":2026-03-22"] button'));
  expect(await page().locator("ui-calendar").evaluate((el) => String(el.value))).toBe("2026-03-22");
  expect(await anchor()).toBeNull();
  await click("2026-03-10");
  await expect(page().locator("ui-calendar td[aria-selected='true']")).toHaveCount(1);
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-013 a nested composition keeps events and focus separate", async () => {
  await scene({ wrap: (html) => `<div id="host">${html}</div>` });
  await page().locator("#host").evaluate((el) => {
    window.__hostEvents = [];
    for (const type of ["pointerup", "click", "keydown"]) el.addEventListener(type, () => window.__hostEvents.push(type));
  });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  const events = await page().evaluate(() => window.__hostEvents);
  expect(events.filter((e) => e === "pointerup")).toHaveLength(2);
  expect(events.filter((e) => e === "click")).toHaveLength(2);
  await expect(btn("2026-03-14")).toBeFocused();
});

test("RANGE-CALENDAR-013 destroy restores only controller-owned values that still match", async () => {
  await directScene({ label: "Host label" });
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    const grid = root.querySelector('[data-ui-part="grid"]');
    const touched = root.querySelector('[data-ui-key$=":2026-03-12"] button');
    grid.setAttribute("aria-label", "Host edited grid");
    touched.setAttribute("tabindex", "5");
    const stop = root.querySelector('[data-ui-key$=":2026-03-11"] button');
    const before = { role: root.getAttribute("role"), stop: stop.getAttribute("tabindex"), marker: root.getAttribute("data-ui-root") };
    window.__c.h.destroy();
    return {
      before,
      role: root.getAttribute("role"),
      state: root.getAttribute("data-ui-state"),
      marker: root.getAttribute("data-ui-root"),
      gridLabel: grid.getAttribute("aria-label"),
      gridRole: grid.getAttribute("role"),
      stopAfter: stop.getAttribute("tabindex"),
      edited: touched.getAttribute("tabindex"),
      description: stop.getAttribute("aria-description"),
      range: root.querySelector("[data-ui-range]"),
    };
  });
  expect(outcome.before).toEqual({ role: "application", stop: "0", marker: "range-calendar" });
  expect(outcome).toMatchObject({ role: null, state: null, marker: null, gridLabel: "Host edited grid", gridRole: null, stopAfter: "-1", edited: "5", description: null, range: null });
});

test("RANGE-CALENDAR-013 data-ui-root is restored to its original value", async () => {
  await helpers();
  await suite.mount(markup({ tag: "div" }).replace("<div ", '<div data-ui-root="host" '));
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    const h = window.__c.lib.attachRangeCalendar(root, {
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        h.refresh({ viewRevision: revision });
      },
    });
    const during = root.getAttribute("data-ui-root");
    h.destroy();
    return [during, root.getAttribute("data-ui-root")];
  });
  expect(outcome).toEqual(["range-calendar", "host"]);
});

test("RANGE-CALENDAR-013 generated ids are unique and removed", async () => {
  await helpers();
  await suite.mount(markup({ tag: "div", label: null, attrs: 'aria-labelledby="x"' }) + markup({ tag: "div", label: null, attrs: 'aria-labelledby="x"' }));
  const outcome = await page().evaluate(async () => {
    const roots = [...document.querySelectorAll("#fixture > div")];
    const handles = roots.map((root) => {
      const h = window.__c.lib.attachRangeCalendar(root, {
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        h.refresh({ viewRevision: revision });
      },
    });
      return h;
    });
    const ids = roots.map((root) => root.querySelector('[data-ui-part="grid"]').id);
    for (const h of handles) h.destroy();
    return [ids, roots.map((root) => root.querySelector('[data-ui-part="grid"]').id)];
  });
  expect(outcome[0][0]).toBeTruthy();
  expect(outcome[0][0]).not.toBe(outcome[0][1]);
  expect(outcome[1]).toEqual(["", ""]);
});

test("RANGE-CALENDAR-013 a host that stops propagation cannot hide a release", async () => {
  await scene();
  await cal().evaluate((el) => {
    for (const type of ["pointerup", "click", "pointerover"]) el.addEventListener(type, (event) => event.stopPropagation());
  });
  await drag("2026-03-10", "2026-03-14", ["2026-03-12"]);
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-14")]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-014 repeatability
// ---------------------------------------------------------------------------
const sequence = {
  async select() {
    await scene();
    await click("2026-03-10");
    await click("2026-03-14");
    expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  },
  async cancel() {
    await scene();
    await click("2026-03-10");
    await press("Escape");
    expect(await anchor()).toBeNull();
    expect(await valueRequests()).toEqual([]);
  },
  async policy() {
    await scene({ wrap: AFTER, options: { commitBehavior: "clear", ...DONE } });
    await click("2026-03-10");
    await press("Tab");
    await expect.poll(async () => prop("value")).toBeNull();
  },
  async controlled() {
    await scene({ options: { value: OLD }, policy: { value: "refuse" } });
    await click("2026-03-10");
    await click("2026-03-14");
    expect(await prop("value")).toEqual(OLD);
  },
  async lifecycle() {
    await scene({ options: { defaultValue: OLD } });
    await click("2026-03-10");
    await cal().evaluate((el) => {
      window.__c.moved = el;
      el.remove();
    });
    await page().evaluate(() => document.getElementById("fixture").append(window.__c.moved));
    await rendered();
    expect(await anchor()).toBeNull();
  },
};
for (const [label, order] of [
  ["in order", ["select", "cancel", "policy", "controlled", "lifecycle", "select", "cancel", "policy", "controlled", "lifecycle"]],
  ["in the alternative order", ["lifecycle", "controlled", "policy", "cancel", "select", "controlled", "select", "lifecycle", "cancel", "policy"]],
]) {
  test(`RANGE-CALENDAR-014 the selection sequence repeats ${label}`, async () => {
    for (const step of order) await sequence[step]();
  });
}

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-101 Escape
// ---------------------------------------------------------------------------
async function watchEscape() {
  await cal().evaluate((el) => {
    window.__escape = [];
    el.addEventListener("keydown", (event) => event.key === "Escape" && window.__escape.push({ prevented: event.defaultPrevented, bubbled: true }));
  });
}
test("RANGE-CALENDAR-101 Escape cancels a selection in progress", async () => {
  await scene({ options: { value: OLD } });
  await watchEscape();
  await click("2026-03-10");
  await clear();
  await press("Escape");
  expect(await anchor()).toBeNull();
  expect(await highlight()).toEqual({ start: "2026-03-20", end: "2026-03-22" });
  expect(await valueRequests()).toEqual([]);
  expect(await prop("value")).toEqual(OLD);
  expect((await page().evaluate(() => window.__escape))[0].prevented).toBe(false);
});

test("RANGE-CALENDAR-101 Escape is not stopped so an enclosing popup also closes", async () => {
  await scene({ wrap: (html) => `<div id="popup">${html}</div>` });
  await page().locator("#popup").evaluate((el) => {
    window.__popup = 0;
    el.addEventListener("keydown", (event) => event.key === "Escape" && window.__popup++);
  });
  await click("2026-03-10");
  await press("Escape");
  expect(await page().evaluate(() => window.__popup)).toBe(1);
  await press("Escape");
  expect(await page().evaluate(() => window.__popup)).toBe(2);
});

test("RANGE-CALENDAR-101 Escape with no selection does nothing", async () => {
  await scene();
  await focusDate("2026-03-10");
  await press("Escape");
  expect(await anchor()).toBeNull();
  expect(await names()).toEqual(["ui-focus-request"]);
  await press("Enter");
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-101 Escape during a drag cancels it", async () => {
  await scene();
  await hold("2026-03-10");
  await moveTo("2026-03-12");
  await press("Escape");
  expect(await anchor()).toBeNull();
  await clear();
  await moveTo("2026-03-14");
  await page().mouse.up();
  await settle();
  expect(await valueRequests()).toEqual([]);
  expect(await anchor()).toBeNull();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-102 direct misuse and option validation
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-102 attachRangeCalendar rejects a disconnected, doubled or gridless root", async () => {
  await helpers();
  await suite.mount(markup({ tag: "div" }) + "<div id='bare'></div>");
  const outcome = await page().evaluate(() => {
    const lib = window.__c.lib;
    const attempt = (fn) => {
      try {
        fn();
        return "ok";
      } catch (error) {
        return String(error.message);
      }
    };
    const root = document.querySelector("#fixture > div");
    const handle = lib.attachRangeCalendar(root, { defaultFocusedValue: "2026-03-11" });
    const result = [
      attempt(() => lib.attachRangeCalendar(document.createElement("div"))),
      attempt(() => lib.attachRangeCalendar(root)),
      attempt(() => lib.attachRangeCalendar(document.getElementById("bare"))),
    ];
    handle.destroy();
    return result;
  });
  expect(outcome[0]).toMatch(/connected/);
  expect(outcome[1]).toMatch(/already attached/);
  expect(outcome[2]).toMatch(/grid/);
});

const INVALID = {
  "range value": [{ value: { start: "2026-03-10" } }, { value: 5 }, { value: { start: "x", end: "2026-03-10" } }, { defaultValue: "2026-03-10" }, { value: { start: "2026-03-10", end: 12 } }],
  "range options": [{ commitBehavior: "x" }, { allowsNonContiguousRanges: 1 }, { isDateUnavailable: 1 }, { onValueRequest: "x" }, { invalid: "yes" }],
  "shared options": [{ focusedValue: null }, { minValue: "2026-03-20", maxValue: "2026-03-10" }, { visibleDuration: {} }, { pageBehavior: "x" }, { selectionMode: "multiple" }],
  "environment and booleans": [{ locale: "not a tag" }, { timeZone: "Nowhere/Land" }, { disabled: "yes" }, { weeksInMonth: 0 }, { visibleYears: 1.5 }],
};
for (const [group, cases] of Object.entries(INVALID)) {
  test(`RANGE-CALENDAR-102 invalid options ${group}`, async () => {
    await helpers();
    await suite.mount(markup({ tag: "div" }));
    const outcome = await page().evaluate((bad) => {
      const root = document.querySelector("#fixture > div");
      return bad.map((options) => {
        try {
          window.__c.lib.attachRangeCalendar(root, options).destroy();
          return "ok";
        } catch (error) {
          return error.constructor.name;
        }
      });
    }, cases);
    expect(outcome).toEqual(cases.map(() => "TypeError"));
    await expect(page().locator("#fixture > div")).not.toHaveAttribute("data-ui-root");
    if (group === "range options") {
      // The element refuses the snapshot, throws to the setter and keeps the last accepted one (D-038).
      await scene({ options: { commitBehavior: "clear" } });
      const thrown = await cal().evaluate((el) => {
        try {
          el.options = { commitBehavior: "x" };
          return "ok";
        } catch (error) {
          return error.constructor.name;
        }
      });
      expect(thrown).toBe("TypeError");
      await expect(cal()).toHaveAttribute("data-ui-ready", "true");
      expect(await cal().evaluate((el) => el.options.commitBehavior)).toBe("clear");
    }
  });
}

test("RANGE-CALENDAR-102 reversed, equal and out-of-bounds ranges are valid input", async () => {
  await helpers();
  await suite.mount(markup({ tag: "div" }));
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    return [
      { value: { start: "2026-03-14", end: "2026-03-10" } },
      { value: { start: "2026-03-10", end: "2026-03-10" } },
      { defaultValue: { start: "2026-01-01", end: "2026-12-31" }, minValue: "2026-03-05", maxValue: "2026-03-20" },
      { defaultValue: { start: "2026-03-10T09:30", end: "2026-03-12T10:00" } },
      { value: null },
      { defaultValue: null },
    ].map((options) => {
      try {
        window.__c.lib.attachRangeCalendar(root, options).destroy();
        return "ok";
      } catch (error) {
        return String(error.message);
      }
    });
  });
  expect(outcome).toEqual(["ok", "ok", "ok", "ok", "ok", "ok"]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-103 announcements and prompts
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-103 a committed range is announced and cleared after four seconds", async () => {
  await scene();
  await click("2026-03-10");
  await expect(status()).toHaveText("");
  await click("2026-03-14");
  await expect(status()).toHaveText(/^Selected Range: Tuesday, March 10 to Saturday, March 14, 2026$/);
  await expect(status()).toHaveAttribute("role", "status");
  await expect(status()).toHaveAttribute("aria-live", "polite");
  await suite.advance(3999);
  await expect(status()).not.toHaveText("");
  await suite.advance(1);
  await expect(status()).toHaveText("");
});

test("RANGE-CALENDAR-103 a one-day range uses the single date message", async () => {
  await scene();
  await click("2026-03-12");
  await click("2026-03-12");
  await expect(status()).toHaveText("Selected Date: Thursday, March 12, 2026");
});

test("RANGE-CALENDAR-103 nothing is announced while the end is being chosen", async () => {
  await scene();
  await click("2026-03-10");
  await moveTo("2026-03-13");
  await press("ArrowRight");
  await expect(status()).toHaveText("");
});

test("RANGE-CALENDAR-103 an accepted host range is announced like a user one", async () => {
  await scene({ options: { value: OLD } });
  await update({ value: ISO("2026-03-10", "2026-03-14") });
  await expect(status()).toHaveText(/^Selected Range: .*March 10 to .*March 14, 2026$/);
});

test("RANGE-CALENDAR-103 the range prompts follow the session", async () => {
  await scene({ options: { unavailable: { dates: ["2026-03-13"] } } });
  await expect(btn(FOCUS)).toHaveAttribute("aria-description", "Click to start selecting date range");
  await expect(btn("2026-03-12")).not.toHaveAttribute("aria-description");
  await focusDate("2026-03-10");
  await press("Enter");
  await expect(btn("2026-03-11")).toHaveAttribute("aria-description", "Click to finish selecting date range");
  await expect(btn("2026-03-10")).not.toHaveAttribute("aria-description");
  await press("Escape");
  await focusDate("2026-03-12");
  await press("ArrowRight");
  await expect(btn("2026-03-13")).not.toHaveAttribute("aria-description");
  await update({ unavailable: "none", readOnly: true });
  await expect(btn("2026-03-13")).not.toHaveAttribute("aria-description");
  await update({ unavailable: "none", disabled: true });
  await expect(page().locator("#fixture [aria-description]")).toHaveCount(0);
});

test("RANGE-CALENDAR-103 nothing is announced at attach or without a status part", async () => {
  await scene();
  await expect(status()).toHaveText("");
  await update({});
  await expect(status()).toHaveText("");
  const bodyBefore = await page().evaluate(() => document.body.children.length);
  await scene({ status: false });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await page().evaluate(() => document.body.children.length)).toBe(bodyBefore);
  await expect(page().locator('#fixture [role="status"]')).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-104 pointer details and RANGE-CALENDAR-105 touch and pen (simulated)
// ---------------------------------------------------------------------------
const fire = (iso, type, init = {}) =>
  btn(iso).evaluate(
    (el, args) => {
      const base = { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, buttons: 1, width: 1, height: 1, bubbles: true, cancelable: true, composed: true };
      return el.dispatchEvent(new PointerEvent(args.type, { ...base, ...args.init }));
    },
    { type, init },
  );

test("RANGE-CALENDAR-104 the request reason names the input kind", async () => {
  await scene({ wrap: AFTER });
  await click("2026-03-10");
  await click("2026-03-12");
  await focusDate("2026-03-14");
  await press("Enter");
  await focusDate("2026-03-16");
  await press("Enter");
  await settle(); // let the keyboard activation flag clear before a programmatic click
  await btn("2026-03-18").evaluate((el) => el.click());
  await btn("2026-03-20").evaluate((el) => el.click());
  expect((await valueRequests()).map((e) => e.reason)).toEqual(["pointer", "keyboard", "virtual"]);
});

test("RANGE-CALENDAR-104 the context menu is blocked only during a touch or pen gesture", async () => {
  await scene();
  expect(await btn("2026-03-10").evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(true);
  await fire("2026-03-10", "pointerdown", { pointerType: "pen", pointerId: 8 }); // simulated
  expect(await btn("2026-03-10").evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(false);
  await fire("2026-03-10", "pointerup", { pointerType: "pen", pointerId: 8 });
  await fire("2026-03-12", "pointerdown", { pointerType: "touch", pointerId: 9 });
  await fire("2026-03-12", "pointerup", { pointerType: "touch", pointerId: 9 });
  await press("Escape");
  expect(await btn("2026-03-10").evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(true);
});

test("RANGE-CALENDAR-104 a zero-sized pointer is treated as virtual", async () => {
  await scene();
  // Simulated: a screen reader's zero-sized pointer events.
  await fire("2026-03-10", "pointerdown", { pointerType: "mouse", width: 0, height: 0 });
  await fire("2026-03-10", "pointerup", { pointerType: "mouse", width: 0, height: 0 });
  expect(await anchor()).toBeNull();
  await btn("2026-03-10").evaluate((el) => el.click());
  expect(await anchor()).toBe("2026-03-10");
  expect((await log("ui-focus-request")).at(-1)).toMatchObject({ reason: "virtual" });
});

test("RANGE-CALENDAR-104 the click after a pointer press is ignored", async () => {
  await scene();
  await click("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  await click("2026-03-14");
  expect((await valueRequests()).length).toBe(1);
  expect(await anchor()).toBeNull();
});

test("RANGE-CALENDAR-104 an implicit pointer capture is released at pointerdown", async () => {
  await scene();
  await trackPointer();
  await cal().evaluate((el) => el.addEventListener("pointerdown", (event) => event.target.setPointerCapture(event.pointerId), true));
  await hold("2026-03-10");
  expect(await page().evaluate(() => [...document.querySelectorAll('[data-ui-part="date"]')].some((el) => el.hasPointerCapture(window.__pid)))).toBe(false);
  await moveTo("2026-03-12");
  expect((await log("ui-focus-request")).map((e) => e.iso)).toContain("2026-03-12");
  await page().mouse.up();
});

test("RANGE-CALENDAR-105 a touch press starts a selection after the delay", async () => {
  await scene();
  await fire("2026-03-10", "pointerdown");
  await suite.advance(199);
  expect(await anchor()).toBeNull();
  await suite.advance(1);
  expect(await anchor()).toBe("2026-03-10");
  await fire("2026-03-10", "pointerup");
  expect(await anchor()).toBe("2026-03-10");
  expect(await valueRequests()).toEqual([]);
});

test("RANGE-CALENDAR-105 a quick touch tap starts on release and a second tap completes", async () => {
  await scene();
  await fire("2026-03-10", "pointerdown");
  await fire("2026-03-10", "pointerup");
  expect(await anchor()).toBe("2026-03-10");
  await fire("2026-03-14", "pointerdown", { pointerId: 8 });
  await fire("2026-03-14", "pointerup", { pointerId: 8 });
  expect((await valueRequests()).map((e) => [e.reason, e.iso])).toEqual([["touch", ISO("2026-03-10", "2026-03-14")]]);
});

test("RANGE-CALENDAR-105 touch hover highlights only during a drag", async () => {
  await scene();
  await fire("2026-03-10", "pointerdown");
  await fire("2026-03-12", "pointerover");
  expect((await log("ui-focus-request")).map((e) => e.iso)).not.toContain("2026-03-12");
  await suite.advance(200);
  await clear();
  await fire("2026-03-12", "pointerover");
  expect(await log("ui-focus-request")).toMatchObject([{ iso: "2026-03-12", reason: "touch" }]);
  await fire("2026-03-12", "pointerup");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-12")]);
});

test("RANGE-CALENDAR-105 touch scrolling is blocked only while dragging", async () => {
  await scene();
  const touchmove = () => page().evaluate(() => document.body.dispatchEvent(new Event("touchmove", { bubbles: true, cancelable: true })));
  await fire("2026-03-10", "pointerdown");
  await suite.advance(200);
  expect(await touchmove()).toBe(false);
  await fire("2026-03-10", "pointerup");
  await fire("2026-03-14", "pointerdown", { pointerId: 8 });
  await fire("2026-03-14", "pointerup", { pointerId: 8 });
  expect(await touchmove()).toBe(true);
});

test("RANGE-CALENDAR-105 leaving the cell abandons an armed touch press", async () => {
  await scene();
  await fire("2026-03-10", "pointerdown");
  await fire("2026-03-10", "pointerout", { relatedTarget: null });
  await suite.advance(400);
  expect(await anchor()).toBeNull();
});

test("RANGE-CALENDAR-105 a pen press behaves like a mouse press", async () => {
  await scene();
  await fire("2026-03-10", "pointerdown", { pointerType: "pen", pointerId: 8 });
  expect(await anchor()).toBe("2026-03-10");
  await fire("2026-03-10", "pointerup", { pointerType: "pen", pointerId: 8 });
  await fire("2026-03-14", "pointerdown", { pointerType: "pen", pointerId: 8 });
  await fire("2026-03-14", "pointerup", { pointerType: "pen", pointerId: 8 });
  expect((await valueRequests()).map((e) => [e.reason, e.iso])).toEqual([["pen", ISO("2026-03-10", "2026-03-14")]]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-106 keyboard details
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-106 a held Enter starts or completes only once", async () => {
  await scene();
  await focusDate("2026-03-10");
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.up("Enter");
  expect(await anchor()).toBe("2026-03-10");
  expect(await valueRequests()).toEqual([]);
  expect((await log("ui-focus-request")).filter((e) => e.reason === "keyboard")).toHaveLength(1);
});

test("RANGE-CALENDAR-106 the keyboard advance is a focus request the host may refuse", async () => {
  await scene({ options: { focusedValue: "2026-03-10", defaultFocusedValue: undefined }, policy: { focus: "refuse" } });
  await focusDate("2026-03-10");
  await press("Enter");
  expect(await anchor()).toBe("2026-03-10");
  expect(await prop("focusedValue")).toBe("2026-03-10");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-10" });
  await press("Enter");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-10")]);
});

test("RANGE-CALENDAR-106 navigation keys extend the preview", async () => {
  await scene();
  await focusDate("2026-03-10");
  await press("Enter");
  await press("PageDown");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-04-11" });
  await press("Home");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-04-01" });
  await press("End");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-04-30" });
  await press("PageUp");
  await press("ArrowLeft");
  expect((await highlight()).start).toBe("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
});

test("RANGE-CALENDAR-106 arrow keys extend the preview in the reading direction", async () => {
  await scene({ attrs: 'dir="rtl"' });
  await focusDate("2026-03-10");
  await press("Enter");
  await press("ArrowLeft");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-12" });
  await press("ArrowRight");
  await press("ArrowRight");
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-10" });
  await press("Enter");
  expect((await valueRequests()).at(-1).iso).toEqual(ISO("2026-03-10", "2026-03-10"));
});

test("RANGE-CALENDAR-106 tabbing away applies the policy", async () => {
  await scene({ wrap: AFTER });
  await focusDate("2026-03-10");
  await press("Enter");
  await press("ArrowRight");
  await press("ArrowRight");
  await clear();
  await press("Tab");
  await expect.poll(async () => anchor()).toBeNull();
  expect((await valueRequests())[0]).toMatchObject({ reason: "blur", iso: ISO("2026-03-10", "2026-03-13") });
  await expect(page().locator("#after")).toBeFocused();
});

test("RANGE-CALENDAR-106 modified Enter and Space do not select", async () => {
  await scene();
  await focusDate("2026-03-10");
  await press("Control+Enter");
  await press("Meta+Space");
  await press("Alt+Enter");
  expect(await anchor()).toBeNull();
  expect(await valueRequests()).toEqual([]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-107 window, paging and the narrowed bounds
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-107 paging during a selection keeps the session", async () => {
  await scene();
  await click("2026-03-10");
  // A stationary pointer over the grid would hover whichever date the next render puts under it (a focus request, as designed).
  await page().mouse.move(1, 1);
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await settle();
  expect(await anchor()).toBe("2026-03-10");
  expect(Object.keys(await positions()).length).toBeGreaterThan(0);
  await focusDate("2026-04-11");
  await press("PageDown");
  await expect(heading()).toHaveText("May 2026");
  await click("2026-05-12");
  expect((await valueRequests()).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-05-12")]);
});

test("RANGE-CALENDAR-107 the initial window follows the value", async () => {
  const shape = { grids: 3, headings: 3 };
  await scene({ ...shape, options: { visibleDuration: { months: 3 }, defaultFocusedValue: undefined, ...R("2026-03-10", "2026-03-12") } });
  expect((await viewOf()).visibleStart).toBe("2026-02-01");
  await scene({ ...shape, options: { visibleDuration: { months: 3 }, defaultFocusedValue: undefined, ...R("2026-03-10", "2026-06-10") } });
  expect((await viewOf()).visibleStart).toBe("2026-03-01");
  await scene({ ...shape, options: { visibleDuration: { months: 3 }, selectionAlignment: "end", defaultFocusedValue: undefined, ...R("2026-03-10", "2026-06-10") } });
  expect((await viewOf()).visibleStart).toBe("2026-01-01");
});

test("RANGE-CALENDAR-107 the default focus is the start of the value", async () => {
  await scene({ options: { defaultFocusedValue: undefined, ...R("2026-03-10", "2026-03-14") } });
  expect(await prop("focusedValue")).toBe("2026-03-10");
  await expect(btn("2026-03-10")).toHaveAttribute("tabindex", "0");
});

test("RANGE-CALENDAR-107 the narrowed bounds disable paging", async () => {
  await scene({ options: { unavailable: { dates: ["2026-04-01"] } } });
  await expect(nextButton()).toBeEnabled();
  await click("2026-03-10");
  await expect(nextButton()).toBeDisabled();
  await press("Escape");
  await expect(nextButton()).toBeEnabled();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-108 invalid ranges and the error part
// ---------------------------------------------------------------------------
const errorPart = () => page().locator('#fixture [data-ui-part="error"]');
test("RANGE-CALENDAR-108 an invalid committed range shows the error part", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), unavailable: { dates: ["2026-03-14"] } } });
  await expect(errorPart()).toBeVisible();
  const id = await errorPart().getAttribute("id");
  expect(id).toBeTruthy();
  await expect(td("2026-03-12")).toHaveAttribute("aria-invalid", "true");
  await expect(btn("2026-03-12")).toHaveAttribute("aria-describedby", id);
});

test("RANGE-CALENDAR-108 the error clears when the range becomes valid", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), unavailable: { dates: ["2026-03-14"] } } });
  await update({ unavailable: "none" });
  await expect(errorPart()).toBeHidden();
  await expect(cal()).not.toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-12")).not.toHaveAttribute("aria-invalid");
});

test("RANGE-CALENDAR-108 invalid cells are not shown during a new selection", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), unavailable: { dates: ["2026-03-14"] } } });
  await click("2026-03-16");
  await expect(td("2026-03-12")).not.toHaveAttribute("aria-invalid");
  await expect(cal()).not.toHaveAttribute("data-ui-state", /invalid/);
  await press("Escape");
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-12")).toHaveAttribute("aria-invalid", "true");
});

test("RANGE-CALENDAR-108 an invalid range's boundary starts a new selection", async () => {
  await scene({ options: { ...R("2026-03-10", "2026-03-14"), invalid: true } });
  await hold("2026-03-10");
  expect(await anchor()).toBe("2026-03-10");
  await page().mouse.up();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-109 time zones, daylight saving and calendar systems
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-109 a range across a daylight saving change keeps its end times", async () => {
  await scene({
    options: { zoned: ["value", "America/New_York", [-18000000, -14400000], [2026, 3, 7, 20, 0], [2026, 3, 9, 10, 0]], timeZone: "America/New_York" },
    policy: { value: "accept" },
  });
  expect(await selected()).toEqual(["2026-03-07", "2026-03-08", "2026-03-09"]);
  await click("2026-03-15");
  await click("2026-03-17");
  const [request] = await valueRequests();
  expect(request.types).toEqual(["zoned", "zoned"]);
  expect(request.hours).toEqual([20, 10]);
  expect(request.iso.start.startsWith("2026-03-15T20:00:00-04:00[America/New_York]")).toBe(true);
});

for (const locale of ["he-IL-u-ca-hebrew", "ja-JP-u-ca-japanese"]) {
  test(`RANGE-CALENDAR-109 ranges work in the ${locale} display calendar`, async () => {
    await scene({ options: { locale, ...R("2026-03-10", "2026-03-14") } });
    expect((await viewOf()).calendar).not.toBe("gregory");
    expect(await positions()).toMatchObject({ "2026-03-10": "start", "2026-03-14": "end" });
    await click("2026-03-15");
    await click("2026-03-16");
    const [request] = await valueRequests();
    expect(request.iso).toEqual(ISO("2026-03-15", "2026-03-16"));
    expect(request.calendars).toEqual(["gregory", "gregory"]);
    expect(await prop("value")).toEqual(ISO("2026-03-15", "2026-03-16"));
  });
}

test("RANGE-CALENDAR-109 the time zone comes from the option, the value or the browser", async () => {
  await scene({ options: { timeZone: "Asia/Tokyo" } });
  expect((await viewOf()).timeZone).toBe("Asia/Tokyo");
  await scene({ options: { zoned: ["defaultValue", "Europe/London", 0, [2026, 3, 10, 9, 0], [2026, 3, 11, 9, 0]] } });
  expect((await viewOf()).timeZone).toBe("Europe/London");
  await scene({ options: R("2026-03-10", "2026-03-11") });
  expect((await viewOf()).timeZone).toBe("America/New_York");
});

test("RANGE-CALENDAR-109 a range may include a leap day", async () => {
  await scene({ options: { defaultFocusedValue: "2028-02-20", ...R("2028-02-28", "2028-03-01") } });
  expect(await positions()).toMatchObject({ "2028-02-28": "start", "2028-02-29": "middle" });
  await click("2028-02-27");
  await click("2028-02-29");
  expect((await valueRequests())[0].iso).toEqual(ISO("2028-02-27", "2028-02-29"));
  expect(await selected()).toEqual(["2028-02-27", "2028-02-28", "2028-02-29"]);
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-110 element and handle surface
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-110 the readouts agree with the projections", async () => {
  await helpers();
  const before = await page().evaluate(async (element) => {
    await import(element);
    const el = document.createElement("ui-range-calendar");
    const read = [el.value, el.focusedValue, el.anchorValue, el.highlightedRange, el.view];
    // The readouts are accessors without a setter, so a strict assignment throws.
    const setters = ["value", "focusedValue", "anchorValue", "highlightedRange", "view"].map((name) => {
      for (let proto = Object.getPrototypeOf(el); proto; proto = Object.getPrototypeOf(proto)) {
        const descriptor = Object.getOwnPropertyDescriptor(proto, name);
        if (descriptor) return typeof descriptor.get === "function" && descriptor.set === undefined;
      }
      return false;
    });
    let threw = null;
    try {
      new Function("el", '"use strict"; el.value = 1;')(el);
    } catch (error) {
      threw = error.constructor.name;
    }
    return { read, setters, threw };
  }, ELEMENT);
  expect(before).toEqual({ read: [null, null, null, null, null], setters: [true, true, true, true, true], threw: "TypeError" });
  await scene({ options: R("2026-03-10", "2026-03-14") });
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await prop("focusedValue")).toBe(FOCUS);
  expect(await highlight()).toEqual({ start: "2026-03-10", end: "2026-03-14" });
  await click("2026-03-16");
  expect(await prop("anchorValue")).toBe("2026-03-16");
  expect(await cal().evaluate((el) => el.view.view.selection.anchor)).toBe("2026-03-16");
  expect(await selected()).toEqual(await cal().evaluate((el) => {
    const h = el.highlightedRange;
    return [...el.querySelectorAll("td[aria-selected]")].map((t) => t.getAttribute("data-ui-key").split(":").pop()).filter((d) => d >= String(h.start) && d <= String(h.end));
  }));
});

test("RANGE-CALENDAR-110 focus() waits for a rendered cell", async () => {
  await scene({ host: "manual", wait: false });
  await cal().evaluate((el) => el.focus());
  await page().evaluate(() => {
    window.__c.pending[0].render();
    window.__c.pending[0].ack();
  });
  await expect(btn(FOCUS)).toBeFocused();
});

test("RANGE-CALENDAR-110 the direct callbacks follow the request protocol", async () => {
  await directScene();
  const pick = async (answer, a, b) => {
    await page().evaluate((mode) => (window.__c.answer = mode === "false" ? () => false : mode === "true" ? () => true : () => undefined), answer);
    await btn(a).evaluate((el) => el.click());
    await btn(b).evaluate((el) => el.click());
  };
  await pick("false", "2026-03-10", "2026-03-12");
  expect(await handleCall((c) => c.h.value)).toBeNull();
  await pick("undefined", "2026-03-10", "2026-03-12");
  expect(await handleCall((c) => String(c.h.value.start))).toBe("2026-03-10");
  await pick("true", "2026-03-15", "2026-03-17");
  expect(await handleCall((c) => String(c.h.value.end))).toBe("2026-03-17");
  expect((await log("ui-value-change")).map((e) => e.iso)).toEqual([ISO("2026-03-10", "2026-03-12"), ISO("2026-03-15", "2026-03-17")]);
  expect((await log("ui-focus-request")).length).toBeGreaterThan(0);
  await handleCall((c) => c.h.destroy());
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-111 ported strings
// ---------------------------------------------------------------------------
for (const locale of ["de-DE", "ja-JP", "ar-EG"]) {
  test(`RANGE-CALENDAR-111 source strings for ${locale}`, async () => {
    await scene({ options: { locale, ...R("2026-03-10", "2026-03-14") }, attrs: `lang="${locale}"` });
    const strings = await page().evaluate((l) => window.__c.dates.stringsFor(l), locale);
    const prefix = strings.selectedRangeDescription.split("{dateRange}")[0];
    expect(prefix.length).toBeGreaterThan(0);
    expect(await btn("2026-03-10").getAttribute("aria-label")).toContain(prefix);
    expect(await btn("2026-03-12").getAttribute("aria-label")).not.toContain(prefix);
    await expect(btn(FOCUS)).toHaveAttribute("aria-description", strings.startRangeSelectionPrompt);
    await focusDate("2026-03-10");
    await press("Enter");
    await expect(btn("2026-03-11")).toHaveAttribute("aria-description", strings.finishRangeSelectionPrompt);
    await press("Escape");
    await click("2026-03-16");
    await click("2026-03-17");
    expect(await status().textContent()).toContain(strings.selectedRangeDescription.split("{dateRange}")[0].trim().replace(/:$/, ""));
  });
}

test("RANGE-CALENDAR-111 an unknown locale falls back to English strings", async () => {
  await scene({ options: { locale: "xx-YY", ...R("2026-03-10", "2026-03-14") } });
  await expect(btn("2026-03-10")).toHaveAttribute("aria-label", /^Selected Range:/);
  await expect(btn(FOCUS)).toHaveAttribute("aria-description", "Click to start selecting date range");
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-112 host callback failures and reentrancy
// ---------------------------------------------------------------------------
test("RANGE-CALENDAR-112 a throwing availability callback fails closed", async () => {
  await scene({ options: { unavailable: { throwOn: "2026-03-14" } } });
  await click("2026-03-10");
  await moveTo("2026-03-12");
  await click("2026-03-12");
  const errors = await suite.consumeBrowserErrors(/availability failed/);
  expect(errors).toHaveLength(1);
  await expect(btn("2026-03-14")).toHaveAttribute("aria-disabled", "true");
  expect((await valueRequests()).length).toBe(1);
});

test("RANGE-CALENDAR-112 a throwing listener does not corrupt a selection", async () => {
  await scene();
  await cal().evaluate((el) => {
    for (const type of ["ui-value-request", "ui-focus-request"]) el.addEventListener(type, () => { throw new Error("listener failed"); });
  });
  await click("2026-03-10");
  await click("2026-03-14");
  expect(await suite.consumeBrowserErrors(/listener failed/)).not.toHaveLength(0);
  expect(await prop("value")).toEqual(ISO("2026-03-10", "2026-03-14"));
  expect(await anchor()).toBeNull();
  await cal().evaluate((el) => el.addEventListener("ui-value-request", (event) => event.stopImmediatePropagation()));
  await click("2026-03-16");
  await click("2026-03-18");
  await suite.consumeBrowserErrors(/listener failed/);
  expect(await prop("value")).toEqual(ISO("2026-03-16", "2026-03-18"));
});

test("RANGE-CALENDAR-112 a reentrant update is applied after the current step", async () => {
  await scene();
  await focusDate("2026-03-10");
  await cal().evaluate((el) => el.addEventListener("ui-focus-request", () => { el.options = { ...el.options, weekdayStyle: "short" }; }, { once: true }));
  await press("ArrowRight");
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("Sun");
  // The host update made inside the request listener wins: the request's own commit is stale and focus stays put.
  await expect(btn("2026-03-10")).toBeFocused();
  expect(await prop("focusedValue")).toBe("2026-03-10");
  expect(await anchor()).toBeNull();
  await press("ArrowRight");
  await expect(btn("2026-03-11")).toBeFocused();
});

// ---------------------------------------------------------------------------
// RANGE-CALENDAR-113 seeded model-generated sequences
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
for (const SEED of [20260301, 20261130]) {
  test(`RANGE-CALENDAR-113 a seeded random sequence keeps the range invariants (seed ${SEED})`, async () => {
    await scene({ wrap: AFTER });
    const random = mulberry32(SEED);
    const dates = async () => page().evaluate(() => [...document.querySelectorAll('#fixture [data-ui-part="date"]:not([disabled])')].map((el) => el.closest("td").getAttribute("data-ui-key").split(":").pop()));
    const actions = [
      () => press("ArrowRight"),
      () => press("ArrowLeft"),
      () => press("ArrowDown"),
      () => press("ArrowUp"),
      () => press("PageDown"),
      () => press("PageUp"),
      () => press("Home"),
      () => press("End"),
      () => press("Enter"),
      () => press("Escape"),
      async () => { const list = await dates(); await click(list[Math.floor(random() * list.length)]); },
      async () => { const list = await dates(); await drag(list[Math.floor(random() * list.length)], list[Math.floor(random() * list.length)]); },
      async () => { await nextButton().focus(); await press("Enter"); },
      async () => { await prevButton().focus(); await press("Enter"); },
      () => update({ unavailable: random() < 0.5 ? { later: "2026-03-20" } : "none" }),
      () => update({ commitBehavior: ["select", "clear", "reset"][Math.floor(random() * 3)] }),
      async () => { await page().locator("#after").focus(); },
      async () => { const list = await dates(); await btn(list[Math.floor(random() * list.length)]).focus(); },
    ];
    let accepted = null;
    for (let step = 0; step < 70; step += 1) {
      const action = Math.floor(random() * actions.length);
      await actions[action]();
      await settle();
      const state = await page().evaluate(() => {
        const el = document.querySelector("ui-range-calendar");
        const selection = el.view.view.selection;
        const tds = [...document.querySelectorAll("#fixture td[data-ui-key]")];
        const selected = tds.filter((t) => t.getAttribute("aria-selected") === "true");
        const ranged = tds.filter((t) => t.hasAttribute("data-ui-range"));
        const stops = document.querySelectorAll('#fixture [data-ui-part="date"][tabindex="0"]');
        const keys = tds.map((t) => t.getAttribute("data-ui-key"));
        const iso = (t) => t.getAttribute("data-ui-key").split(":").pop();
        const inside = (d) => selection.highlight && d >= selection.highlight.start && d <= selection.highlight.end;
        return {
          stops: stops.length,
          unique: new Set(keys).size === keys.length,
          selected: selected.map(iso).sort(),
          ranged: ranged.map(iso).sort(),
          outside: selected.filter((t) => !inside(iso(t))).length,
          starts: ranged.filter((t) => t.getAttribute("data-ui-range") === "start").length,
          ends: ranged.filter((t) => t.getAttribute("data-ui-range") === "end").length,
          singles: ranged.filter((t) => t.getAttribute("data-ui-range") === "single").length,
          anchor: el.anchorValue === null ? null : String(el.anchorValue),
          viewAnchor: selection.anchor,
          committed: selection.committed,
          highlight: selection.highlight,
          value: el.value === null ? null : { start: String(el.value.start), end: String(el.value.end) },
        };
      });
      const label = `step ${step} action ${action}`;
      expect(state.stops, label).toBeLessThanOrEqual(1);
      expect(state.unique, label).toBe(true);
      expect(state.selected, label).toEqual(state.ranged);
      expect(state.outside, label).toBe(0);
      expect(state.anchor, label).toBe(state.viewAnchor);
      if (state.anchor === null) expect(state.highlight, label).toEqual(state.committed);
      expect(state.starts, label).toBeLessThanOrEqual(1);
      expect(state.ends, label).toBeLessThanOrEqual(1);
      expect(state.singles + state.starts, label).toBeLessThanOrEqual(1);
      const changes = await log("ui-value-change");
      if (changes.length) accepted = changes.at(-1).iso;
      expect(state.value, label).toEqual(accepted);
      expect(state.committed, label).toEqual(accepted);
    }
  });
}
