// Calendar family suite. One file, one file-owned page per engine. Every case title
// starts with its requirement ID from the frozen contract (contracts/calendar.md).
//
// Fixed inputs: the controlled clock starts at 2026-01-01T12:00:00Z (+1 s) and the
// context is en-US in America/New_York, so today is 2026-01-01 unless a case sets a
// zone. Reference month: March 2026 (Sunday 1 March, 31 days). Pointer input uses
// pointerPress (decision D-047); keyboard input is used wherever a requirement is not
// about the pointer. Simulated events are labelled "simulated" in their setup comments.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/calendar.js";
const BEHAVIOUR = "/build/behaviours/calendar.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-calendar"],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "America/New_York" },
});

const page = () => suite.page;

// ---------------------------------------------------------------------------
// In-page helpers, installed once per file page. `c.render` is the contract's
// plain-JavaScript host renderer (contract 2.3) used unchanged.
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate(async (behaviour) => {
    if (window.__c) return;
    const lib = await import(behaviour);
    const c = (window.__c = { lib, log: [], pending: [], later: [], calendars: [], grids: [] });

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
            tr.append(
              ...week.cells.map((cell) => (cell && !(c.skip === "all" || c.skip?.has(cell.date)) ? dateCell(cell) : document.createElement("td"))),
            );
            return tr;
          }),
        );
      });
      renderPicker(root.querySelector('[data-ui-part="month-picker"]'), view.monthPicker);
      renderPicker(root.querySelector('[data-ui-part="year-picker"]'), view.yearPicker);
    };

    // Listen for ui-view-change. Modes: sync (render and acknowledge inside the event),
    // microtask (two microtasks later), none (record only), render (render, never
    // acknowledge), manual (queue; the case renders and acknowledges by hand).
    c.install = (calendar, mode = "sync") => {
      calendar.addEventListener("ui-view-change", (event) => {
        const { view, revision, reason } = event.detail;
        c.log.push({ name: "ui-view-change", revision, reason, bubbles: event.bubbles, composed: event.composed, cancelable: event.cancelable, keys: Object.keys(event.detail) });
        c.last = { view, revision, reason };
        const act = () => {
          c.render(calendar, view);
          if (mode !== "render") calendar.refresh({ viewRevision: revision });
        };
        if (mode === "sync") act();
        else if (mode === "microtask") queueMicrotask(() => queueMicrotask(act));
        else if (mode === "render") c.render(calendar, view);
        else if (mode === "manual") c.pending.push({ revision, view, render: () => c.render(calendar, view), ack: () => calendar.refresh({ viewRevision: revision }) });
      });
    };

    // Record the request and change events; policy answers requests (F-CTL).
    c.watch = (calendar, policy = {}) => {
      for (const name of ["ui-value-request", "ui-value-change", "ui-focus-request"]) {
        calendar.addEventListener(name, (event) => {
          const d = event.detail;
          c.log.push({
            name,
            reason: d.reason,
            iso: d.iso,
            date: d.date?.toString?.(),
            calendar: d.date?.calendar?.identifier ?? d.value?.calendar?.identifier,
            value: Array.isArray(d.value) ? d.value.map(String) : d.value === null ? null : d.value?.toString?.(),
            cancelable: event.cancelable,
            bubbles: event.bubbles,
            composed: event.composed,
            hasOriginal: Boolean(d.originalEvent),
            type: d.value?.constructor?.name,
            time: d.value?.hour,
          });
          const mode = name === "ui-value-request" ? policy.value : name === "ui-focus-request" ? policy.focus : undefined;
          if (!mode) return;
          const key = name === "ui-value-request" ? "value" : "focusedValue";
          const next = name === "ui-value-request" ? d.value : d.iso;
          if (mode === "refuse") event.preventDefault();
          else if (mode === "accept") calendar.options = { ...calendar.options, [key]: next };
          else if (mode === "late") c.later.push(() => (calendar.options = { ...calendar.options, [key]: next }));
        });
      }
    };

    // Build the option values the page cannot receive as JSON.
    c.options = (raw) => {
      const o = { ...raw };
      if (o.unavailable !== undefined) {
        const u = o.unavailable;
        delete o.unavailable;
        if (u === "weekends") o.isDateUnavailable = (d) => [0, 6].includes(d.toDate("UTC").getUTCDay());
        else if (u === "none") o.isDateUnavailable = undefined;
        else if (u.dates) o.isDateUnavailable = (d) => u.dates.includes(d.toString());
        else if (u.throwOn) o.isDateUnavailable = (d) => {
          if (d.toString() === u.throwOn) throw new Error("availability failed");
          return false;
        };
      }
      if (o.createCalendar === "record") o.createCalendar = (id) => (c.calendars.push(id), lib.createCalendar(id));
      if (o.createCalendar === "throw") o.createCalendar = () => { throw new Error("no calendar"); };
      if (o.hebrewValue) {
        const date = lib.toCalendar(lib.parseDate(o.hebrewValue), lib.createCalendar("hebrew"));
        o.defaultValue = o.selectionMode === "multiple" ? [date] : date;
        delete o.hebrewValue;
      }
      return o;
    };

    c.setup = (fixture, { options, host = "sync", watch, policy }) => {
      for (const calendar of fixture.querySelectorAll("ui-calendar")) {
        if (watch !== false) c.watch(calendar, policy);
        if (host) c.install(calendar, host);
        if (options) calendar.options = c.options(options);
      }
    };

    c.reset = () => {
      c.log = [];
      c.pending = [];
      c.later = [];
      c.calendars = [];
      c.skip = undefined;
      c.last = undefined;
    };
  }, BEHAVIOUR);
}

function markup({ attrs = "", grids = 1, nav = true, pickers = true, status = true, error = true, headings, label = "Appointment date", text = true } = {}) {
  const table = '<table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>';
  const count = headings ?? 1;
  return `<ui-calendar aria-label="${label}" lang="en-US" ${attrs}>
  ${nav ? `<button type="button" data-ui-part="previous">${text ? "Previous" : ""}</button>` : ""}
  ${Array.from({ length: count }, () => '<h2 data-ui-part="heading"></h2>').join("")}
  ${nav ? `<button type="button" data-ui-part="next">${text ? "Next" : ""}</button>` : ""}
  ${pickers ? '<select data-ui-part="month-picker"></select><select data-ui-part="year-picker"></select>' : ""}
  ${table.repeat(grids)}
  ${error ? '<p data-ui-part="error" hidden>Choose a weekday.</p>' : ""}
  ${status ? '<div data-ui-part="status"></div>' : ""}
</ui-calendar>`;
}

const FOCUS = "2026-03-11";

// Mount F-EL (or a variant) and wait for the first rendered, acknowledged grid.
async function scene({ options, attrs = "", host = "sync", policy, wait = true, ...shape } = {}) {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  const merged = options === null ? undefined : { defaultFocusedValue: FOCUS, ...options };
  await suite.mount(markup({ attrs, ...shape }), (fixture) =>
    fixture.evaluate((root, args) => window.__c.setup(root, args), { options: merged, host, policy }),
  );
  if (wait && host === "sync") await rendered();
}
async function rendered() {
  await expect(page().locator('ui-calendar [data-ui-part="date"][aria-label]').first()).toBeAttached();
}
const btn = (iso, n = 0) => page().locator(`ui-calendar [data-ui-part="cell"][data-ui-key$=":${iso}"] [data-ui-part="date"]`).nth(n);
const td = (iso, n = 0) => page().locator(`ui-calendar [data-ui-part="cell"][data-ui-key$=":${iso}"]`).nth(n);
const cal = () => page().locator("ui-calendar").first();
const log = async (...names) =>
  page().evaluate((filter) => window.__c.log.filter((entry) => !filter.length || filter.includes(entry.name)), names);
const prop = (name) => cal().evaluate((el, key) => {
  const v = el[key];
  return Array.isArray(v) ? v.map(String) : v === null ? null : String(v);
}, name);
const focusedDate = () =>
  page().evaluate(() => document.activeElement?.closest?.('[data-ui-part="cell"]')?.getAttribute("data-ui-key")?.split(":").pop() ?? null);
const update = (patch) => cal().evaluate((el, raw) => { el.options = { ...el.options, ...window.__c.options(raw) }; }, patch);
const replace = (options) => cal().evaluate((el, raw) => { el.options = window.__c.options(raw); }, options);
const selected = () => page().locator('ui-calendar td[aria-selected="true"]');
const selectedKeys = () => page().evaluate(() => [...document.querySelectorAll('ui-calendar td[aria-selected="true"]')].map((el) => el.getAttribute("data-ui-key").split(":").pop()));
const tabStops = () => page().locator('ui-calendar [data-ui-part="date"][tabindex="0"]');
const revision = () => cal().evaluate((el) => el.view?.revision);
const clear = () => page().evaluate(() => (window.__c.log = []));
const press = async (key) => page().keyboard.press(key);
const focusDate = async (iso) => {
  await btn(iso).focus();
  await expect(btn(iso)).toBeFocused();
};
const gridDates = () =>
  page().evaluate(() => [...document.querySelectorAll('ui-calendar [data-ui-part="cell"]')].map((el) => el.getAttribute("data-ui-key")));

test.beforeAll(async () => {
  await helpers();
});

const activate = async (iso) => {
  await focusDate(iso);
  await press("Enter");
};
const cancelRequests = (name = "ui-value-request") =>
  cal().evaluate((el, type) => el.addEventListener(type, (event) => event.preventDefault()), name);

// ---------------------------------------------------------------------------
// CALENDAR-001 selection
// ---------------------------------------------------------------------------
for (const mode of ["single", "multiple"]) {
  for (const filled of [false, true]) {
    test(`CALENDAR-001 ${mode} ${filled ? "non-empty" : "empty"} initial state`, async () => {
      const defaultValue = mode === "single" ? (filled ? "2026-03-11" : undefined) : filled ? ["2026-03-11", "2026-03-12"] : [];
      await scene({ options: { selectionMode: mode, defaultValue } });
      await expect(cal()).toHaveAttribute("data-ui-ready", "true");
      const grid = page().locator('ui-calendar [data-ui-part="grid"]');
      if (mode === "multiple") await expect(grid).toHaveAttribute("aria-multiselectable", "true");
      else await expect(grid).not.toHaveAttribute("aria-multiselectable");
      expect(await selectedKeys()).toEqual(filled ? (mode === "single" ? ["2026-03-11"] : ["2026-03-11", "2026-03-12"]) : []);
      if (filled) {
        await expect(cal()).not.toHaveAttribute("data-ui-state", /empty/);
        await expect(td("2026-03-11")).toHaveAttribute("data-ui-state", /selected/);
      } else await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
      const value = await prop("value");
      if (mode === "single") expect(value).toBe(filled ? "2026-03-11" : null);
      else expect(value).toEqual(filled ? ["2026-03-11", "2026-03-12"] : []);
      expect(await log("ui-value-request", "ui-value-change", "ui-focus-request")).toEqual([]);
    });
  }
}

test("CALENDAR-001 a single pointer selection makes one request, one change and then moves focus", async () => {
  await scene();
  await pointerPress(page(), btn("2026-03-20"));
  await expect(selected()).toHaveCount(1);
  expect(await selectedKeys()).toEqual(["2026-03-20"]);
  const events = await log("ui-value-request", "ui-value-change", "ui-focus-request");
  expect(events.map((e) => e.name)).toEqual(["ui-value-request", "ui-value-change", "ui-focus-request"]);
  expect(events[0]).toMatchObject({ reason: "pointer", iso: "2026-03-20", date: "2026-03-20", cancelable: true });
  expect(events[1]).toMatchObject({ reason: "pointer", iso: "2026-03-20", cancelable: false });
  expect(events[2]).toMatchObject({ reason: "pointer", iso: "2026-03-20" });
  await expect(btn("2026-03-20")).toBeFocused();
  expect(await prop("value")).toBe("2026-03-20");
});

test("CALENDAR-001 selecting another date replaces a single selection", async () => {
  await scene();
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual(["2026-03-12"]);
  await activate("2026-03-20");
  expect(await selectedKeys()).toEqual(["2026-03-20"]);
  await expect(td("2026-03-12")).not.toHaveAttribute("data-ui-state", /selected/);
  expect(await prop("value")).toBe("2026-03-20");
});

test("CALENDAR-001 re-selecting the selected date requests once and changes nothing", async () => {
  await scene({ options: { defaultValue: "2026-03-11" } });
  await focusDate("2026-03-11");
  await clear();
  await press("Enter");
  const events = await log();
  expect(events.map((e) => e.name)).toEqual(["ui-value-request"]);
  expect(await selectedKeys()).toEqual(["2026-03-11"]);
});

for (const [key, label] of [["Enter", "Enter"], [" ", "Space"]]) {
  test(`CALENDAR-001 ${label} selects the focused date`, async () => {
    await scene();
    await focusDate("2026-03-11");
    await press("ArrowRight");
    await expect(btn("2026-03-12")).toBeFocused();
    await clear();
    await press(key);
    await expect.poll(async () => (await log("ui-value-change")).length).toBe(1);
    const events = await log("ui-value-request", "ui-value-change", "ui-focus-request");
    expect(events.map((e) => e.name)).toEqual(["ui-value-request", "ui-value-change"]);
    expect(events[0]).toMatchObject({ reason: "keyboard", iso: "2026-03-12" });
    expect(await selectedKeys()).toEqual(["2026-03-12"]);
  });
}

test("CALENDAR-001 multiple selection toggles dates and keeps insertion order", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  await activate("2026-03-12");
  expect(await prop("value")).toEqual(["2026-03-12"]);
  await activate("2026-03-15");
  expect(await prop("value")).toEqual(["2026-03-12", "2026-03-15"]);
  expect(await selectedKeys()).toEqual(["2026-03-12", "2026-03-15"]);
  await activate("2026-03-12");
  expect(await prop("value")).toEqual(["2026-03-15"]);
  expect((await log("ui-value-change")).length).toBe(3);
});

test("CALENDAR-001 deselecting the last date yields an empty array", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: ["2026-03-11"] } });
  await activate("2026-03-11");
  const request = (await log("ui-value-request")).at(-1);
  expect(request.value).toEqual([]);
  expect(request.iso).toEqual([]);
  expect(await prop("value")).toEqual([]);
  await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
});

test("CALENDAR-001 date equality ignores time and the proposal keeps the existing time", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: ["2026-03-11T09:30"] } });
  expect(await selectedKeys()).toEqual(["2026-03-11"]);
  await activate("2026-03-12");
  const added = (await log("ui-value-request")).at(-1);
  expect(added.value).toEqual(["2026-03-11T09:30:00", "2026-03-12T09:30:00"]);
  await activate("2026-03-11");
  const removed = (await log("ui-value-request")).at(-1);
  expect(removed.value).toEqual(["2026-03-12T09:30:00"]);
});

test("CALENDAR-001 a zoned value is selected on its own day and proposals stay zoned", async () => {
  // The browser zone is America/New_York, where this instant is still 10 March.
  await scene({ options: { defaultValue: "2026-03-11T00:30:00+09:00[Asia/Tokyo]" } });
  expect(await selectedKeys()).toEqual(["2026-03-11"]);
  await activate("2026-03-12");
  const request = (await log("ui-value-request")).at(-1);
  expect(request.value).toBe("2026-03-12T00:30:00+09:00[Asia/Tokyo]");
});

test("CALENDAR-001 a cancelled uncontrolled request leaves the selection unchanged", async () => {
  await scene();
  await cancelRequests();
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual([]);
  expect((await log("ui-value-request")).length).toBe(1);
  expect((await log("ui-value-change")).length).toBe(0);
  expect((await log("ui-focus-request")).length).toBeGreaterThan(0);
});

test("CALENDAR-001 a cancelled multiple request leaves the array unchanged", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: ["2026-03-11"] } });
  await cancelRequests();
  await activate("2026-03-12");
  expect(await prop("value")).toEqual(["2026-03-11"]);
  expect(await selectedKeys()).toEqual(["2026-03-11"]);
  expect((await log("ui-value-change")).length).toBe(0);
});

test("CALENDAR-001 the selection-mode attribute selects multiple mode", async () => {
  await scene({ options: null, attrs: 'selection-mode="multiple" default-focused-value="2026-03-11"' });
  await activate("2026-03-12");
  await activate("2026-03-13");
  expect(await prop("value")).toEqual(["2026-03-12", "2026-03-13"]);
  await expect(page().locator('ui-calendar [data-ui-part="grid"]')).toHaveAttribute("aria-multiselectable", "true");
});

// ---------------------------------------------------------------------------
// CALENDAR-002 keyboard navigation
// ---------------------------------------------------------------------------
const focusCount = async () => (await log("ui-focus-request")).length;
const viewOf = () => cal().evaluate((el) => el.view.view);
const move = async (from, key, to, options = {}) => {
  await scene({ options: { defaultFocusedValue: from, ...options } });
  await focusDate(from);
  await clear();
  await press(key);
  await expect(btn(to)).toBeFocused();
};

for (const [key, to] of [["ArrowRight", "2026-03-12"], ["ArrowLeft", "2026-03-10"], ["ArrowDown", "2026-03-18"], ["ArrowUp", "2026-03-04"]]) {
  test(`CALENDAR-002 ${key} moves the focused date`, async () => {
    await move(FOCUS, key, to);
    const requests = await log("ui-focus-request");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ reason: "keyboard", iso: to });
    expect(await log("ui-value-request")).toHaveLength(0);
    expect(await selectedKeys()).toEqual([]);
    expect(await prop("focusedValue")).toBe(to);
  });
}

test("CALENDAR-002 arrow keys cross month boundaries and focus the rendered cell", async () => {
  await scene({ options: { defaultFocusedValue: "2026-03-31" } });
  await focusDate("2026-03-31");
  const before = await revision();
  await press("ArrowRight");
  await expect(btn("2026-04-01")).toBeFocused();
  expect(await revision()).toBeGreaterThan(before);
  expect(await page().evaluate(() => document.activeElement.isConnected && document.activeElement.matches('[data-ui-part="date"]'))).toBe(true);
  await press("ArrowLeft");
  await expect(btn("2026-03-31")).toBeFocused();
  await scene({ options: { defaultFocusedValue: "2026-03-01" } });
  await focusDate("2026-03-01");
  await press("ArrowLeft");
  await expect(btn("2026-02-28")).toBeFocused();
});

for (const [name, from, key, to] of [
  ["PageDown", FOCUS, "PageDown", "2026-04-11"],
  ["PageUp", FOCUS, "PageUp", "2026-02-11"],
  ["PageDown at month end", "2026-01-31", "PageDown", "2026-02-28"],
]) {
  test(`CALENDAR-002 ${name} moves by one month`, async () => {
    await move(from, key, to);
    expect(await focusCount()).toBe(1);
  });
}

for (const [name, from, key, to] of [
  ["Shift+PageDown", FOCUS, "Shift+PageDown", "2027-03-11"],
  ["Shift+PageUp", FOCUS, "Shift+PageUp", "2025-03-11"],
  ["Shift+PageDown on a leap day", "2028-02-29", "Shift+PageDown", "2029-02-28"],
]) {
  test(`CALENDAR-002 ${name} moves by one year`, async () => {
    await move(from, key, to);
  });
}

for (const [name, key, to] of [["Home", "Home", "2026-03-01"], ["End", "End", "2026-03-31"]]) {
  test(`CALENDAR-002 ${name} moves to the start or end of the month`, async () => {
    await move(FOCUS, key, to);
  });
}

test("CALENDAR-002 a held Home or End moves once", async () => {
  await scene();
  await focusDate(FOCUS);
  await clear();
  await page().keyboard.down("End");
  await page().keyboard.down("End");
  await page().keyboard.up("End");
  await expect(btn("2026-03-31")).toBeFocused();
  expect(await focusCount()).toBe(1);
});

test("CALENDAR-002 a held arrow key repeats", async () => {
  await scene();
  await focusDate(FOCUS);
  await clear();
  for (let i = 0; i < 3; i++) await page().keyboard.down("ArrowRight");
  await page().keyboard.up("ArrowRight");
  await expect(btn("2026-03-14")).toBeFocused();
  expect(await focusCount()).toBe(3);
});

for (const modifier of ["Control", "Alt", "Meta", "Shift"]) {
  test(`CALENDAR-002 ${modifier}+ArrowRight is not handled`, async () => {
    await scene();
    await focusDate(FOCUS);
    await cal().evaluate((el) => {
      window.__c.prevented = [];
      el.addEventListener("keydown", (event) => event.key === "ArrowRight" && window.__c.prevented.push(event.defaultPrevented));
    });
    await clear();
    await page().keyboard.down(modifier);
    await page().keyboard.press("ArrowRight");
    await page().keyboard.up(modifier);
    expect(await focusCount()).toBe(0);
    await expect(btn(FOCUS)).toBeFocused();
    expect(await page().evaluate(() => window.__c.prevented)).toEqual([false]);
  });
}

test("CALENDAR-002 arrow keys follow the writing direction", async () => {
  await scene({ attrs: 'dir="rtl"', options: { locale: "ar-EG" } });
  await focusDate(FOCUS);
  await press("ArrowLeft");
  await expect(btn("2026-03-12")).toBeFocused();
  await press("ArrowRight");
  await expect(btn(FOCUS)).toBeFocused();
  expect((await viewOf()).direction).toBe("rtl");
});

test("CALENDAR-002 a week duration moves by weeks and sections", async () => {
  await scene({ options: { visibleDuration: { weeks: 2 }, firstDayOfWeek: "mon" } });
  await focusDate(FOCUS);
  for (const [key, to] of [
    ["ArrowDown", "2026-03-18"],
    ["PageUp", "2026-03-11"],
    ["PageDown", "2026-03-18"],
    ["Shift+PageDown", "2026-04-18"],
    ["Shift+PageUp", "2026-03-18"],
    ["Home", "2026-03-16"],
    ["End", "2026-03-22"],
  ]) {
    await press(key);
    await expect(btn(to)).toBeFocused();
  }
});

test("CALENDAR-002 a day duration pages with the vertical keys", async () => {
  await scene({ options: { visibleDuration: { days: 5 } } });
  await focusDate(FOCUS);
  await press("ArrowDown");
  await expect(btn("2026-03-16")).toBeFocused();
  await press("PageDown");
  await expect(btn("2026-03-21")).toBeFocused();
  const view = await viewOf();
  await press("Home");
  await expect(btn(view.visibleStart)).toBeFocused();
  await press("End");
  await expect(btn(view.visibleEnd)).toBeFocused();
});

test("CALENDAR-002 paging follows the display calendar's months", async () => {
  await scene({ options: { locale: "en-US-u-ca-hebrew" } });
  const pick = (view) => view.grids[0].weeks.flatMap((w) => w.cells).find((c) => c && c.day === 15 && !c.outsideMonth && !c.disabled);
  const view = await viewOf();
  const start = pick(view);
  await btn(start.date).focus();
  const heading = await page().locator('ui-calendar [data-ui-part="heading"]').textContent();
  await press("PageDown");
  await expect(page().locator('ui-calendar [data-ui-part="heading"]')).not.toHaveText(heading);
  const next = await viewOf();
  expect(next.calendar).toBe("hebrew");
  const focused = next.grids.flatMap((g) => g.weeks.flatMap((w) => w.cells)).find((c) => c?.key === next.focusedCell);
  expect(focused.day).toBe(15);
  await press("PageUp");
  await expect(page().locator('ui-calendar [data-ui-part="heading"]')).toHaveText(heading);
  expect(await prop("focusedValue")).toBe(start.date);
});

for (const [name, target, key, allowed] of [
  ["next", '[data-ui-part="next"]', "ArrowRight", false],
  ["month select", '[data-ui-part="month-picker"]', "ArrowDown", true],
  ["year select", '[data-ui-part="year-picker"]', "Home", true],
]) {
  test(`CALENDAR-002 navigation keys act only on date buttons (${name})`, async () => {
    await scene();
    await page().locator(`ui-calendar ${target}`).focus();
    await cal().evaluate((el) => {
      window.__c.prevented = [];
      el.addEventListener("keydown", (event) => window.__c.prevented.push(event.defaultPrevented));
    });
    await clear();
    await press(key);
    const requests = await log("ui-focus-request");
    expect(requests.filter((r) => r.reason === "keyboard")).toHaveLength(0);
    if (!allowed) expect(requests).toHaveLength(0);
    else for (const r of requests) expect(r.reason).toBe("picker");
    if (!allowed) await expect(page().locator(`ui-calendar ${target}`)).toBeFocused();
    expect((await page().evaluate(() => window.__c.prevented))[0]).toBe(false);
  });
}

test("CALENDAR-002 navigation is off when disabled and works when read-only", async () => {
  await scene({ options: { disabled: true } });
  await expect(btn(FOCUS)).toBeDisabled();
  await clear();
  await press("ArrowRight");
  expect(await focusCount()).toBe(0);
  await scene({ options: { readOnly: true } });
  await focusDate(FOCUS);
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  expect(await log("ui-value-request")).toHaveLength(0);
});

test("CALENDAR-002 a held Enter activates once", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  await focusDate("2026-03-12");
  await clear();
  for (let i = 0; i < 3; i++) await page().keyboard.down("Enter");
  await page().keyboard.up("Enter");
  expect(await prop("value")).toEqual(["2026-03-12"]);
  expect(await log("ui-value-request")).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// CALENDAR-003 focus without selection and the controlled channels
// ---------------------------------------------------------------------------
const outside = () => page().locator("#before-fixture");
// WebKit on macOS keeps buttons out of the Tab order unless Option is held (decision D-043).
const tabKey = () => (test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");

test("CALENDAR-003 moving focus never changes the selection", async () => {
  await scene();
  await focusDate(FOCUS);
  for (const key of ["ArrowRight", "End", "Home", "PageDown"]) {
    await press(key);
    await expect.poll(() => focusedDate()).not.toBeNull();
  }
  await page().locator('ui-calendar [data-ui-part="next"]').focus();
  await press("Enter");
  await page().locator('ui-calendar [data-ui-part="month-picker"]').selectOption("6");
  await expect.poll(async () => (await viewOf()).focused.slice(0, 7)).toBe("2026-06");
  expect(await log("ui-value-request")).toHaveLength(0);
  expect(await selectedKeys()).toEqual([]);
  expect(await prop("value")).toBeNull();
});

test("CALENDAR-003 a cancelled uncontrolled focus request moves nothing", async () => {
  await scene();
  await cancelRequests("ui-focus-request");
  await focusDate(FOCUS);
  await clear();
  await press("ArrowRight");
  await expect(btn(FOCUS)).toBeFocused();
  await expect(btn(FOCUS)).toHaveAttribute("tabindex", "0");
  expect(await focusCount()).toBe(1);
  expect(await prop("focusedValue")).toBe(FOCUS);
});

test("CALENDAR-003 a refused controlled selection changes nothing", async () => {
  for (const mode of ["refuse", "ignore"]) {
    await scene({ options: { value: null }, policy: { value: mode } });
    await activate("2026-03-12");
    expect(await log("ui-value-request")).toHaveLength(1);
    expect(await selectedKeys()).toEqual([]);
    await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
    expect(await prop("value")).toBeNull();
    expect(await log("ui-value-change")).toHaveLength(0);
  }
});

test("CALENDAR-003 a synchronously accepted controlled selection updates once", async () => {
  await scene({ options: { value: null }, policy: { value: "accept" } });
  await activate("2026-03-12");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  expect(await log("ui-value-request")).toHaveLength(1);
  expect(await log("ui-value-change")).toHaveLength(0);
  expect(await prop("value")).toBe("2026-03-12");
});

test("CALENDAR-003 a late controlled acceptance applies when it arrives", async () => {
  await scene({ options: { value: null }, policy: { value: "late" } });
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual([]);
  await page().evaluate(() => window.__c.later.forEach((fn) => fn()));
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  expect(await log("ui-value-change")).toHaveLength(0);
});

test("CALENDAR-003 a refused controlled focus request keeps focus where it was", async () => {
  await scene({ options: { focusedValue: FOCUS }, policy: { focus: "ignore" } });
  await focusDate(FOCUS);
  await clear();
  await press("ArrowRight");
  await expect(btn(FOCUS)).toBeFocused();
  await expect(btn(FOCUS)).toHaveAttribute("tabindex", "0");
  expect(await prop("focusedValue")).toBe(FOCUS);
  expect(await focusCount()).toBe(1);
});

test("CALENDAR-003 an external focused date replaces the controlled one and focus follows only from inside", async () => {
  await scene({ options: { focusedValue: FOCUS } });
  await focusDate(FOCUS);
  const before = await revision();
  await update({ focusedValue: "2026-05-02" });
  await expect(btn("2026-05-02")).toBeFocused();
  expect(await revision()).toBeGreaterThan(before);
  await outside().focus();
  await update({ focusedValue: "2026-07-04" });
  await expect(page().locator('ui-calendar [data-ui-part="heading"]')).toHaveText("July 2026");
  await expect(btn("2026-07-04")).toHaveAttribute("tabindex", "0");
  await expect(outside()).toBeFocused();
});

test("CALENDAR-003 a refused focus move returns DOM focus to the accepted date", async () => {
  await scene({ options: { focusedValue: FOCUS }, policy: { focus: "ignore" } });
  await focusDate(FOCUS);
  await clear();
  await btn("2026-03-15").focus();
  await expect(btn(FOCUS)).toBeFocused();
  const requests = await log("ui-focus-request");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ reason: "focus", iso: "2026-03-15" });
});

test("CALENDAR-003 value and focus control modes are independent (value controlled)", async () => {
  await scene({ options: { value: null }, policy: { value: "accept" } });
  await focusDate(FOCUS);
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  await press("Enter");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  expect(await prop("focusedValue")).toBe("2026-03-12");
});

test("CALENDAR-003 value and focus control modes are independent (focus controlled)", async () => {
  await scene({ options: { focusedValue: FOCUS }, policy: { focus: "accept" } });
  await focusDate(FOCUS);
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  await press("Enter");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  expect((await log("ui-value-change")).length).toBe(1);
  expect(await prop("focusedValue")).toBe("2026-03-12");
});

// ---------------------------------------------------------------------------
// CALENDAR-004 bounds, availability, read-only, invalid and disabled
// ---------------------------------------------------------------------------
const prevButton = () => page().locator('ui-calendar [data-ui-part="previous"]');
const nextButton = () => page().locator('ui-calendar [data-ui-part="next"]');
const monthSelect = () => page().locator('ui-calendar [data-ui-part="month-picker"]');
const yearSelect = () => page().locator('ui-calendar [data-ui-part="year-picker"]');
const gridEl = () => page().locator('ui-calendar [data-ui-part="grid"]').first();
const errorEl = () => page().locator('ui-calendar [data-ui-part="error"]');
const statusEl = () => page().locator('ui-calendar [data-ui-part="status"]');
const BOUNDS = { minValue: "2026-03-05", maxValue: "2026-03-25" };

test("CALENDAR-004 min and max disable dates and label the bounds", async () => {
  await scene({ options: BOUNDS });
  for (const iso of ["2026-03-04", "2026-03-26", "2026-03-01"]) {
    await expect(btn(iso)).toBeDisabled();
    await expect(td(iso)).toHaveAttribute("aria-disabled", "true");
    await expect(td(iso)).toHaveAttribute("data-ui-state", /disabled/);
    expect(await btn(iso).evaluate((el) => (el.focus(), document.activeElement === el))).toBe(false);
  }
  await expect(btn("2026-03-05")).toBeEnabled();
  await expect(btn("2026-03-05")).toHaveAttribute("aria-label", /First available date$/);
  await expect(btn("2026-03-25")).toHaveAttribute("aria-label", /Last available date$/);
  await expect(prevButton()).toBeDisabled();
  await expect(nextButton()).toBeDisabled();
  const view = await viewOf();
  expect(view.previous.available).toBe(false);
  expect(view.next.available).toBe(false);
});

test("CALENDAR-004 keyboard movement is constrained to min and max", async () => {
  await scene({ options: { ...BOUNDS, defaultFocusedValue: "2026-03-05" } });
  await focusDate("2026-03-05");
  await clear();
  await press("ArrowLeft");
  await press("PageUp");
  expect(await focusCount()).toBe(0);
  await expect(btn("2026-03-05")).toBeFocused();
  await press("End");
  await expect(btn("2026-03-25")).toBeFocused();
  await press("PageDown");
  await press("ArrowRight");
  await expect(btn("2026-03-25")).toBeFocused();
  expect(await focusCount()).toBe(1);
});

test("CALENDAR-004 the focused date is constrained into min and max without a request", async () => {
  await scene({ options: { defaultFocusedValue: "2026-01-01", minValue: "2026-03-05" } });
  expect(await prop("focusedValue")).toBe("2026-03-05");
  await expect(page().locator('ui-calendar [data-ui-part="heading"]')).toHaveText("March 2026");
  await clear();
  await update({ minValue: "2026-03-20" });
  await expect.poll(() => prop("focusedValue")).toBe("2026-03-20");
  expect(await focusCount()).toBe(0);
  expect((await viewOf()).focused).toBe("2026-03-20");
});

test("CALENDAR-004 unavailable dates stay focusable and disabled dates do not", async () => {
  await scene({ options: { unavailable: "weekends" } });
  const saturday = btn("2026-03-07");
  await expect(saturday).not.toHaveAttribute("disabled");
  await expect(saturday).toHaveAttribute("aria-disabled", "true");
  await expect(td("2026-03-07")).toHaveAttribute("data-ui-unavailable", "true");
  await expect(td("2026-03-07")).not.toHaveAttribute("data-ui-state", /disabled/);
  await expect(btn("2026-03-09")).not.toHaveAttribute("aria-disabled");
  await expect(btn("2026-04-01")).toBeDisabled();
  await expect(td("2026-04-01")).toHaveAttribute("data-ui-outside", "true");
  await expect(tabStops()).toHaveCount(1);
  await expect(saturday).toHaveAttribute("tabindex", "-1");
  await saturday.focus();
  await expect(saturday).toBeFocused();
});

test("CALENDAR-004 an unavailable date can be focused but not selected", async () => {
  await scene({ options: { unavailable: "weekends" } });
  await focusDate(FOCUS);
  await clear();
  await pointerPress(page(), btn("2026-03-14"));
  await expect(btn("2026-03-14")).toBeFocused();
  expect(await log("ui-value-request")).toHaveLength(0);
  const requests = await log("ui-focus-request");
  expect(requests).toHaveLength(1);
  expect(requests[0].reason).toBe("pointer");
  await press("Enter");
  await press(" ");
  expect(await log("ui-value-request")).toHaveLength(0);
  expect(await selectedKeys()).toEqual([]);
});

test("CALENDAR-004 unavailable dates cannot be toggled in multiple mode", async () => {
  await scene({ options: { unavailable: "weekends", selectionMode: "multiple", defaultValue: [] } });
  await activate("2026-03-14");
  expect(await log("ui-value-request")).toHaveLength(0);
  expect(await prop("value")).toEqual([]);
  await activate("2026-03-13");
  expect(await prop("value")).toEqual(["2026-03-13"]);
});

test("CALENDAR-004 keyboard focus moves through unavailable dates", async () => {
  await scene({ options: { unavailable: "weekends", defaultFocusedValue: "2026-03-06" } });
  await focusDate("2026-03-06");
  await press("ArrowRight");
  await expect(btn("2026-03-07")).toBeFocused();
  await press("ArrowRight");
  await expect(btn("2026-03-08")).toBeFocused();
});

test("CALENDAR-004 a selected date that becomes unavailable is shown unselected and invalid", async () => {
  await scene({ options: { defaultValue: "2026-03-12" } });
  await expect(td("2026-03-12")).toHaveAttribute("aria-selected", "true");
  await update({ unavailable: { dates: ["2026-03-12"] } });
  await expect(td("2026-03-12")).not.toHaveAttribute("aria-selected");
  await expect(td("2026-03-12")).not.toHaveAttribute("data-ui-state", /selected/);
  await expect(td("2026-03-12")).toHaveAttribute("aria-invalid", "true");
  expect(await prop("value")).toBe("2026-03-12");
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
});

test("CALENDAR-004 a read-only calendar navigates and focuses but selects nothing", async () => {
  await scene({ options: { readOnly: true } });
  await expect(cal()).toHaveAttribute("data-ui-state", /readonly/);
  await expect(gridEl()).toHaveAttribute("aria-readonly", "true");
  await focusDate(FOCUS);
  await clear();
  await pointerPress(page(), btn("2026-03-14"));
  await expect(btn("2026-03-14")).toBeFocused();
  expect(await log("ui-value-request")).toHaveLength(0);
  expect((await log("ui-focus-request")).map((r) => r.reason)).toEqual(["pointer"]);
  await press("Enter");
  expect(await log("ui-value-request")).toHaveLength(0);
  await press("ArrowRight");
  await expect(btn("2026-03-15")).toBeFocused();
  await monthSelect().selectOption("5");
  await expect.poll(async () => (await viewOf()).focused.slice(0, 7)).toBe("2026-05");
  await nextButton().focus();
  await press("Enter");
  await expect(page().locator('ui-calendar [data-ui-part="heading"]')).toHaveText("June 2026");
});

test("CALENDAR-004 a disabled calendar disables every control and recovers", async () => {
  await scene({ options: { disabled: true } });
  await expect(cal()).toHaveAttribute("data-ui-state", /disabled/);
  await expect(gridEl()).toHaveAttribute("aria-disabled", "true");
  await expect(page().locator('ui-calendar [data-ui-part="date"]:not([disabled])')).toHaveCount(0);
  for (const control of [prevButton(), nextButton(), monthSelect(), yearSelect()]) await expect(control).toBeDisabled();
  await outside().focus();
  await press(tabKey());
  await expect(page().locator("#after-fixture")).toBeFocused();
  await update({ disabled: false });
  await expect(tabStops()).toHaveCount(1);
  await expect(prevButton()).toBeEnabled();
  await expect(cal()).not.toHaveAttribute("data-ui-state", /disabled/);
});

test("CALENDAR-004 invalid shows the error part and marks the selected cells", async () => {
  await scene({ options: { invalid: true, defaultValue: "2026-03-11" } });
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(errorEl()).toBeVisible();
  const id = await errorEl().getAttribute("id");
  expect(id).toBeTruthy();
  await expect(td("2026-03-11")).toHaveAttribute("aria-invalid", "true");
  await expect(btn("2026-03-11")).toHaveAttribute("aria-invalid", "true");
  await expect(btn("2026-03-11")).toHaveAttribute("aria-describedby", id);
  await update({ invalid: false });
  await expect(errorEl()).toBeHidden();
  await expect(btn("2026-03-11")).not.toHaveAttribute("aria-describedby");
  await expect(cal()).not.toHaveAttribute("data-ui-state", /invalid/);
});

test("CALENDAR-004 a selection outside the bounds is invalid but does not block selection", async () => {
  await scene({ options: { defaultValue: "2026-03-02", minValue: "2026-03-05" } });
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td("2026-03-02")).toHaveAttribute("aria-invalid", "true");
  await activate("2026-03-12");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  await expect(cal()).not.toHaveAttribute("data-ui-state", /invalid/);
});

test("CALENDAR-004 a replaced availability callback reprojects without a render", async () => {
  await scene();
  const before = await revision();
  await update({ unavailable: "weekends" });
  await expect(td("2026-03-07")).toHaveAttribute("data-ui-unavailable", "true");
  expect(await revision()).toBe(before);
  await replace({ defaultFocusedValue: FOCUS });
  await expect(td("2026-03-07")).not.toHaveAttribute("data-ui-unavailable");
  expect(await revision()).toBe(before);
});

// ---------------------------------------------------------------------------
// CALENDAR-005 visible duration, paging and alignment
// ---------------------------------------------------------------------------
const gridKeys = async () => (await viewOf()).grids.map((g) => g.key);
const headingTexts = () => page().locator('ui-calendar [data-ui-part="heading"]').allTextContents();

test("CALENDAR-005 the default shows one month", async () => {
  await scene();
  const view = await viewOf();
  expect(view.grids).toHaveLength(1);
  expect([view.visibleStart, view.visibleEnd]).toEqual(["2026-03-01", "2026-03-31"]);
  expect(await headingTexts()).toEqual(["March 2026"]);
});

for (const [name, count, keys, headings] of [
  ["two", 2, ["2026-03-01", "2026-04-01"], ["March 2026", "April 2026"]],
  ["three", 3, ["2026-02-01", "2026-03-01", "2026-04-01"], ["February 2026", "March 2026", "April 2026"]],
]) {
  test(`CALENDAR-005 ${name} months render one grid each`, async () => {
    await scene({ grids: count, headings: count, options: { visibleDuration: { months: count } } });
    expect(await gridKeys()).toEqual(keys);
    expect(await headingTexts()).toEqual(headings);
    for (let i = 0; i < count; i++)
      expect(await page().locator('ui-calendar [data-ui-part="grid"]').nth(i).locator('[data-ui-part="cell"]').count()).toBeGreaterThan(27);
  });
}

for (const [behavior, start] of [["visible", "2026-05-01"], ["single", "2026-04-01"]]) {
  test(`CALENDAR-005 pageBehavior ${behavior} pages by the right unit`, async () => {
    await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 }, pageBehavior: behavior } });
    await nextButton().focus();
    await press("Enter");
    await expect.poll(async () => (await viewOf()).visibleStart).toBe(start);
    await prevButton().focus();
    await press("Enter");
    await expect.poll(async () => (await viewOf()).visibleStart).toBe("2026-03-01");
  });
}

for (const [alignment, keys] of [
  ["start", ["2026-03-01", "2026-04-01", "2026-05-01"]],
  ["center", ["2026-02-01", "2026-03-01", "2026-04-01"]],
  ["end", ["2026-01-01", "2026-02-01", "2026-03-01"]],
]) {
  test(`CALENDAR-005 selectionAlignment ${alignment} positions the window`, async () => {
    await scene({ grids: 3, headings: 3, options: { visibleDuration: { months: 3 }, selectionAlignment: alignment } });
    expect(await gridKeys()).toEqual(keys);
  });
}

test("CALENDAR-005 center alignment of an even duration starts on the focused month", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 }, defaultFocusedValue: "2026-05-20" } });
  expect(await gridKeys()).toEqual(["2026-05-01", "2026-06-01"]);
});

test("CALENDAR-005 a weeks duration renders its own shape", async () => {
  await scene({ options: { visibleDuration: { weeks: 2 } } });
  const view = await viewOf();
  expect(view.grids).toHaveLength(1);
  expect(view.grids[0].weeks).toHaveLength(2);
  expect(view.visibleStart).toBe("2026-03-08");
  await expect(page().locator("ui-calendar tbody tr")).toHaveCount(2);
  await expect(page().locator("ui-calendar td[data-ui-outside]")).toHaveCount(0);
});

test("CALENDAR-005 a days duration renders its own shape", async () => {
  await scene({ options: { visibleDuration: { days: 3 } } });
  const view = await viewOf();
  expect(view.visibleStart).toBe("2026-03-10");
  expect(view.visibleEnd).toBe("2026-03-12");
  await expect(page().locator("ui-calendar thead th")).toHaveCount(3);
  await expect(page().locator('ui-calendar tbody td[data-ui-part="cell"]')).toHaveCount(3);
});

test("CALENDAR-005 a year duration renders one grid per month", async () => {
  await scene({ grids: 12, headings: 12, options: { visibleDuration: { years: 1 } } });
  const keys = await gridKeys();
  expect(keys).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-01`));
  const view = await viewOf();
  expect([view.visibleStart, view.visibleEnd]).toEqual(["2026-01-01", "2026-12-31"]);
});

test("CALENDAR-005 moving focus past the window shifts it", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 }, selectionAlignment: "start" } });
  expect(await gridKeys()).toEqual(["2026-03-01", "2026-04-01"]);
  await btn("2026-04-30").focus();
  const before = await revision();
  await press("ArrowRight");
  await expect(btn("2026-05-01")).toBeFocused();
  expect(await revision()).toBeGreaterThan(before);
  expect(await gridKeys()).toEqual(["2026-05-01", "2026-06-01"]);
});

test("CALENDAR-005 min and max constrain the window start", async () => {
  await scene({ grids: 3, headings: 3, options: { visibleDuration: { months: 3 }, selectionAlignment: "end", minValue: "2026-03-15" } });
  expect((await viewOf()).visibleStart).toBe("2026-03-01");
});

test("CALENDAR-005 previous and next are disabled at the bounds", async () => {
  await scene({ options: { minValue: "2026-03-05" } });
  await expect(prevButton()).toBeDisabled();
  await expect(nextButton()).toBeEnabled();
  const view = await viewOf();
  expect(view.previous.available).toBe(false);
  expect(view.next.available).toBe(true);
});

// ---------------------------------------------------------------------------
// CALENDAR-006 grid layout
// ---------------------------------------------------------------------------
const headerTexts = () => page().locator("ui-calendar thead th").allTextContents();
const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

for (const [style, expected] of [["narrow", ["S", "M", "T", "W", "T", "F", "S"]], ["short", SHORT], ["long", LONG]]) {
  test(`CALENDAR-006 weekdayStyle ${style} sets the header text`, async () => {
    await scene({ options: { weekdayStyle: style } });
    expect(await headerTexts()).toEqual(expected);
    await expect(page().locator('ui-calendar [data-ui-part="grid-header"]')).toHaveAttribute("aria-hidden", "true");
    expect(await page().locator("ui-calendar thead th").evaluateAll((els) => els.map((el) => el.getAttribute("abbr")))).toEqual(LONG);
  });
}

["sun", "mon", "tue", "wed", "thu", "fri", "sat"].forEach((day, index) => {
  test(`CALENDAR-006 firstDayOfWeek ${day} starts the week`, async () => {
    await scene({ options: { firstDayOfWeek: day, weekdayStyle: "short" } });
    const headers = await headerTexts();
    expect(headers[0]).toBe(SHORT[index]);
    expect(headers).toHaveLength(7);
    const offset = (7 - index) % 7; // 1 March 2026 is a Sunday
    const first = new Date(Date.UTC(2026, 2, 1 - offset)).toISOString().slice(0, 10);
    const rows = Math.ceil((offset + 31) / 7);
    const keys = await gridDates();
    expect(keys[0].split(":").pop()).toBe(first);
    await expect(page().locator("ui-calendar tbody tr")).toHaveCount(rows);
  });
});

test("CALENDAR-006 weeksInMonth fixes the row count", async () => {
  await scene({ options: { weeksInMonth: 6 } });
  await expect(page().locator("ui-calendar tbody tr")).toHaveCount(6);
  await update({ weeksInMonth: 4 });
  await expect(page().locator("ui-calendar tbody tr")).toHaveCount(4);
});

test("CALENDAR-006 adjacent-month dates are present but disabled", async () => {
  await scene({ options: { firstDayOfWeek: "mon" } });
  for (const iso of ["2026-02-23", "2026-02-28", "2026-04-01", "2026-04-05"]) {
    await expect(btn(iso)).toBeDisabled();
    await expect(td(iso)).toHaveAttribute("data-ui-outside", "true");
    await expect(td(iso)).toHaveAttribute("data-ui-state", /disabled/);
    await expect(btn(iso)).toHaveAttribute("tabindex", "-1");
  }
  await expect(td("2026-03-01")).not.toHaveAttribute("data-ui-outside");
  await clear();
  await btn("2026-04-01").evaluate((el) => el.click());
  expect(await log("ui-value-request")).toHaveLength(0);
});

test("CALENDAR-006 a date shown in two grids has one tab stop and one selected cell", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 } } });
  for (const iso of ["2026-03-29", "2026-03-30", "2026-03-31"]) {
    const keys = await page().locator(`ui-calendar [data-ui-part="cell"][data-ui-key$=":${iso}"]`).evaluateAll((els) => els.map((el) => el.getAttribute("data-ui-key")));
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  }
  await expect(tabStops()).toHaveCount(1);
  const ids = await page().evaluate(() => [...document.querySelectorAll("[id]")].map((el) => el.id));
  expect(new Set(ids).size).toBe(ids.length);
  await activate("2026-03-31");
  await expect(selected()).toHaveCount(1);
  expect(await btn("2026-03-31", 1).isDisabled()).toBe(true);
});

test("CALENDAR-006 keys are unique and stable", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 } } });
  const view = await viewOf();
  const cells = view.grids.flatMap((g) => g.weeks.flatMap((w) => w.cells.filter(Boolean)));
  const cellKeys = cells.map((c) => c.key);
  expect(new Set(cellKeys).size).toBe(cellKeys.length);
  const weekKeys = view.grids.flatMap((g) => g.weeks.map((w) => w.key));
  expect(new Set(weekKeys).size).toBe(weekKeys.length);
  for (const key of cellKeys) expect(key).toMatch(/^\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/);
  for (const key of weekKeys) expect(key).toMatch(/^\d{4}-\d{2}-\d{2}:w\d{4}-\d{2}-\d{2}$/);
});

test("CALENDAR-006 the end of the calendar system renders placeholders", async () => {
  await scene({ options: { defaultFocusedValue: "9999-12-31" } });
  await expect(btn("9999-12-31")).toBeVisible();
  await expect(page().locator('ui-calendar tbody td:not([data-ui-part="cell"])')).not.toHaveCount(0);
  await expect(nextButton()).toBeDisabled();
});

// ---------------------------------------------------------------------------
// CALENDAR-007 today
// ---------------------------------------------------------------------------
// The controlled clock only moves forward and keeps its position across cases, so "today" is
// read from the page instead of assumed. It stays in the first days of January 2026.
const todayIso = (zone = "America/New_York") =>
  page().evaluate((timeZone) => new Date().toLocaleDateString("en-CA", { timeZone }), zone);
const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const longDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

test("CALENDAR-007 today is independent of the selected and focused dates", async () => {
  const today = await todayIso();
  const focused = addDays(today, 14);
  const picked = addDays(today, 19);
  await scene({ options: { defaultFocusedValue: focused, defaultValue: picked } });
  await expect(td(today)).toHaveAttribute("data-ui-state", /current/);
  await expect(btn(today)).toHaveAttribute("aria-current", "date");
  await expect(btn(focused)).toHaveAttribute("tabindex", "0");
  await expect(btn(focused)).not.toHaveAttribute("aria-current");
  await expect(td(focused)).not.toHaveAttribute("data-ui-state", /current|selected/);
  await expect(td(picked)).toHaveAttribute("data-ui-state", /selected/);
  await expect(td(picked)).not.toHaveAttribute("data-ui-state", /current/);
});

test("CALENDAR-007 the label states today and selected", async () => {
  const today = await todayIso();
  await scene({ options: { defaultFocusedValue: addDays(today, 14) } });
  await expect(btn(today)).toHaveAttribute("aria-label", `Today, ${longDate(today)}`);
  await activate(today);
  await expect(btn(today)).toHaveAttribute("aria-label", `Today, ${longDate(today)} selected`);
});

test("CALENDAR-007 today moves on refresh without a new render", async () => {
  const today = await todayIso();
  await scene({ options: { defaultFocusedValue: addDays(today, 14) } });
  const before = await revision();
  await suite.advance(24 * 3600 * 1000);
  await cal().evaluate((el) => el.refresh());
  const tomorrow = addDays(today, 1);
  await expect(td(tomorrow)).toHaveAttribute("data-ui-state", /current/);
  await expect(td(today)).not.toHaveAttribute("data-ui-state", /current/);
  expect(await revision()).toBe(before);
});

test("CALENDAR-007 nothing re-evaluates today on its own", async () => {
  const today = await todayIso();
  await scene({ options: { defaultFocusedValue: addDays(today, 14) } });
  await suite.advance(24 * 3600 * 1000);
  await expect(td(today)).toHaveAttribute("data-ui-state", /current/);
  await expect(td(addDays(today, 1))).not.toHaveAttribute("data-ui-state", /current/);
});

test("CALENDAR-007 today follows the time zone", async () => {
  const today = await todayIso();
  const focused = addDays(today, 14);
  await scene({ options: { defaultFocusedValue: focused, timeZone: "Pacific/Auckland" } });
  await expect(td(addDays(today, 1))).toHaveAttribute("data-ui-state", /current/);
  await expect(td(today)).not.toHaveAttribute("data-ui-state", /current/);
  await scene({ options: { defaultFocusedValue: focused, timeZone: "America/New_York" } });
  await expect(td(today)).toHaveAttribute("data-ui-state", /current/);
});

test("CALENDAR-007 no date is current when today is not visible", async () => {
  await scene();
  await expect(page().locator('ui-calendar td[data-ui-state~="current"]')).toHaveCount(0);
  await expect(page().locator('ui-calendar [aria-current]')).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// CALENDAR-008 heading, month picker and year picker
// ---------------------------------------------------------------------------
const heading = () => page().locator('ui-calendar [data-ui-part="heading"]').first();
const optionTexts = (select) => select.locator("option").allTextContents();

test("CALENDAR-008 the heading shows the visible month and hides from assistive technology", async () => {
  await scene();
  await expect(heading()).toHaveText("March 2026");
  await expect(heading()).toHaveAttribute("aria-hidden", "true");
  await heading().evaluate((el) => {
    window.__c.mutations = 0;
    new MutationObserver((records) => (window.__c.mutations += records.length)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await prevButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("March 2026");
  await cal().evaluate((el) => el.refresh());
  await expect.poll(() => page().evaluate(() => window.__c.mutations)).toBe(2);
});

test("CALENDAR-008 headingFormat controls the heading text", async () => {
  await scene({ options: { headingFormat: { month: "short", year: "2-digit" } } });
  await expect(heading()).toHaveText("Mar 26");
  await scene({ options: { visibleDuration: { weeks: 2 }, headingFormat: { month: "short", day: "numeric" } } });
  await expect(heading()).toHaveText(/Mar 8/);
});

test("CALENDAR-008 headings follow their grids or show the range title", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 2 } } });
  expect(await headingTexts()).toEqual(["March 2026", "April 2026"]);
  await scene({ grids: 2, headings: 1, options: { visibleDuration: { months: 2 } } });
  const [title] = await headingTexts();
  expect(title).toMatch(/March/);
  expect(title).toMatch(/April/);
  expect(title).toMatch(/2026/);
  expect(title).toBe((await viewOf()).title);
});

test("CALENDAR-008 the month picker lists the months and shows the focused one", async () => {
  await scene();
  const options = await optionTexts(monthSelect());
  expect(options).toHaveLength(12);
  expect(options[0]).toBe("Jan");
  expect(await monthSelect().inputValue()).toBe("3");
});

test("CALENDAR-008 choosing a month moves focus and not the selection", async () => {
  await scene();
  await clear();
  await monthSelect().selectOption("4");
  await expect(heading()).toHaveText("April 2026");
  const requests = await log("ui-focus-request");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ reason: "picker", iso: "2026-04-11" });
  expect(await log("ui-value-request")).toHaveLength(0);
  expect(await monthSelect().inputValue()).toBe("4");
});

test("CALENDAR-008 the year picker shows twenty years by default", async () => {
  await scene();
  const options = await optionTexts(yearSelect());
  expect(options).toHaveLength(20);
  expect([options[0], options[19]]).toEqual(["2016", "2035"]);
  expect(await yearSelect().inputValue()).toBe("10");
});

test("CALENDAR-008 the year picker respects bounds and visibleYears", async () => {
  await scene({ options: { minValue: "2020-01-01", maxValue: "2030-12-31" } });
  const clamped = await optionTexts(yearSelect());
  expect([clamped[0], clamped.at(-1), clamped.length]).toEqual(["2020", "2030", 11]);
  await scene({ options: { visibleYears: 5 } });
  expect(await optionTexts(yearSelect())).toEqual(["2024", "2025", "2026", "2027", "2028"]);
  await scene({ options: { visibleYears: 21 } });
  const wide = await optionTexts(yearSelect());
  expect([wide[0], wide.at(-1), wide.length]).toEqual(["2016", "2036", 21]);
});

test("CALENDAR-008 choosing a year moves focus and not the selection", async () => {
  await scene();
  await clear();
  await yearSelect().selectOption({ label: "2030" });
  await expect(heading()).toHaveText("March 2030");
  const requests = await log("ui-focus-request");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ reason: "picker", iso: "2030-03-11" });
  expect(await log("ui-value-request")).toHaveLength(0);
});

test("CALENDAR-008 the pickers never create a second selected value", async () => {
  await scene({ options: { defaultValue: "2026-03-12" } });
  await monthSelect().selectOption("5");
  await yearSelect().selectOption({ label: "2027" });
  await expect(heading()).toHaveText("May 2027");
  expect(await prop("value")).toBe("2026-03-12");
  expect(await log("ui-value-request")).toHaveLength(0);
  await scene({ options: { value: "2026-03-12", focusedValue: FOCUS }, policy: { focus: "accept" } });
  await monthSelect().selectOption("5");
  await expect(heading()).toHaveText("May 2026");
  expect(await prop("value")).toBe("2026-03-12");
  expect(await log("ui-value-request")).toHaveLength(0);
});

test("CALENDAR-008 a refused picker change restores the select", async () => {
  await scene();
  await cancelRequests("ui-focus-request");
  await monthSelect().selectOption("5");
  await expect.poll(() => monthSelect().inputValue()).toBe("3");
  await expect(heading()).toHaveText("March 2026");
});

test("CALENDAR-008 default picker names yield to host names", async () => {
  await scene();
  await expect(monthSelect()).toHaveAttribute("aria-label", /month/i);
  await expect(yearSelect()).toHaveAttribute("aria-label", /year/i);
  await monthSelect().evaluate((el) => el.setAttribute("aria-label", "Month chooser"));
  await yearSelect().evaluate((el) => {
    el.id = "year-select";
    const label = document.createElement("label");
    label.htmlFor = "year-select";
    label.textContent = "Year";
    el.before(label);
  });
  await cal().evaluate((el) => el.refresh());
  await expect(monthSelect()).toHaveAttribute("aria-label", "Month chooser");
  await expect(yearSelect()).not.toHaveAttribute("aria-label");
});

test("CALENDAR-008 the pickers follow disabled but not read-only", async () => {
  await scene({ options: { disabled: true } });
  await expect(monthSelect()).toBeDisabled();
  await expect(yearSelect()).toBeDisabled();
  await scene({ options: { readOnly: true } });
  await expect(monthSelect()).toBeEnabled();
  await monthSelect().selectOption("6");
  await expect(heading()).toHaveText("June 2026");
});

// ---------------------------------------------------------------------------
// CALENDAR-009 locale, calendar system, zones and boundaries
// ---------------------------------------------------------------------------
const LOCALES = [
  ["en-US", "Sunday", "", /^\d+$/],
  ["de-DE", "Montag", "", /^\d+$/],
  ["ja-JP", "日曜日", "", /^\d+$/],
  ["ar-EG", "السبت", 'dir="rtl"', /^[٠-٩]+$/],
];
for (const [locale, first, attrs, numerals] of LOCALES) {
  test(`CALENDAR-009 locale ${locale} sets week start, text and numerals`, async () => {
    await scene({ attrs, options: { locale } });
    const view = await viewOf();
    expect(view.locale).toBe(locale);
    expect(view.grids[0].weekdays[0].long).toBe(first);
    expect(view.grids[0].weeks.flatMap((w) => w.cells).find((c) => c?.date === FOCUS).text).toMatch(numerals);
    expect(view.direction).toBe(attrs ? "rtl" : "ltr");
    if (locale === "de-DE") await expect(heading()).toHaveText("März 2026");
    if (locale === "ja-JP") await expect(heading()).toHaveText("2026年3月");
    if (locale === "ar-EG") await expect(heading()).toHaveText(/٢٠٢٦/);
  });
}

test("CALENDAR-009 changing locale does not change committed dates", async () => {
  await scene({ options: { defaultValue: FOCUS } });
  const before = await revision();
  const label = await btn(FOCUS).getAttribute("aria-label");
  await clear();
  await update({ locale: "de-DE" });
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].long).toBe("Montag");
  expect(await prop("value")).toBe(FOCUS);
  expect(await prop("focusedValue")).toBe(FOCUS);
  expect(await selectedKeys()).toEqual([FOCUS]);
  expect(await btn(FOCUS).getAttribute("aria-label")).not.toBe(label);
  expect(await revision()).toBeGreaterThan(before);
  expect((await log("ui-view-change")).at(-1).reason).toBe("options");
  expect(await log("ui-value-request", "ui-value-change", "ui-focus-request")).toEqual([]);
});

test("CALENDAR-009 lang drives the locale at the next refresh", async () => {
  await scene();
  await cal().evaluate((el) => el.setAttribute("lang", "de-DE"));
  await expect.poll(async () => (await viewOf()).locale).toBe("de-DE");
  await cal().evaluate((el) => el.removeAttribute("lang"));
  await expect.poll(async () => (await viewOf()).locale).toBe("en-GB");
  suite.trackHostCleanup(() => page().evaluate(() => document.getElementById("fixture").removeAttribute("lang")));
  await page().evaluate(() => document.getElementById("fixture").setAttribute("lang", "ja-JP"));
  await page().evaluate(() => Promise.resolve());
  expect((await viewOf()).locale).toBe("en-GB");
  await cal().evaluate((el) => el.refresh());
  await expect.poll(async () => (await viewOf()).locale).toBe("ja-JP");
});

for (const system of ["hebrew", "japanese", "buddhist", "islamic-umalqura"]) {
  test(`CALENDAR-009 the ${system} calendar system displays and navigates`, async () => {
    const locale = `en-US-u-ca-${system}`;
    await scene({ options: { locale, defaultValue: FOCUS } });
    const view = await viewOf();
    expect(view.calendar).toBe(system);
    const focusedCell = view.grids[0].weeks.flatMap((w) => w.cells).find((c) => c?.key === view.focusedCell);
    expect(focusedCell.day).toBeGreaterThan(0);
    if (system !== "islamic-umalqura") {
      const expected = await page().evaluate(([tag]) => new Intl.DateTimeFormat(tag, { day: "numeric", timeZone: "UTC" }).format(new Date("2026-03-11T00:00:00Z")), [locale]);
      expect(String(focusedCell.day)).toBe(expected);
    }
    await expect(heading()).not.toHaveText("March 2026");
    await expect(heading()).not.toHaveText("");
    expect(await prop("value")).toBe(FOCUS);
    await focusDate(FOCUS);
    await press("PageDown");
    await expect.poll(async () => (await viewOf()).focused).not.toBe(FOCUS);
    const next = await viewOf();
    const moved = next.grids.flatMap((g) => g.weeks.flatMap((w) => w.cells)).find((c) => c?.key === next.focusedCell);
    expect(Math.abs(moved.day - focusedCell.day)).toBeLessThanOrEqual(2);
  });
}

test("CALENDAR-009 emitted values keep the calendar of the existing value", async () => {
  await scene({ options: { hebrewValue: FOCUS, selectionMode: "multiple" } });
  await activate("2026-03-20");
  const request = (await log("ui-value-request")).at(-1);
  expect(request.calendar).toBe("hebrew");
  expect(request.iso).toEqual([FOCUS, "2026-03-20"]);
});

test("CALENDAR-009 a leap day is selectable and legal", async () => {
  await scene({ options: { defaultFocusedValue: "2028-02-29" } });
  await activate("2028-02-29");
  expect((await log("ui-value-request")).at(-1).iso).toBe("2028-02-29");
  expect(await selectedKeys()).toEqual(["2028-02-29"]);
});

test("CALENDAR-009 PageDown from the last day of January lands on the last day of February", async () => {
  await move("2026-01-31", "PageDown", "2026-02-28");
});

test("CALENDAR-009 PageUp from the last day of March lands on the last day of February", async () => {
  await move("2026-03-31", "PageUp", "2026-02-28");
});

test("CALENDAR-009 the month picker follows months per year of the calendar system", async () => {
  await scene({ options: { locale: "en-US-u-ca-hebrew", defaultFocusedValue: "2024-02-15" } });
  expect(await optionTexts(monthSelect())).toHaveLength(13);
  await scene({ options: { locale: "en-US-u-ca-hebrew", defaultFocusedValue: "2025-02-15" } });
  expect(await optionTexts(monthSelect())).toHaveLength(12);
});

test("CALENDAR-009 an era change inside a window is navigable and the picker id is an index", async () => {
  await scene({ options: { locale: "ja-JP-u-ca-japanese", defaultFocusedValue: "2019-04-30" } });
  await focusDate("2019-04-30");
  await press("ArrowRight");
  await expect(btn("2019-05-01")).toBeFocused();
  const view = await viewOf();
  view.yearPicker.items.forEach((item, index) => expect(item.id).toBe(String(index)));
  const target = view.yearPicker.items[view.yearPicker.items.length - 1];
  await clear();
  await yearSelect().selectOption(target.id);
  const request = (await log("ui-focus-request"))[0];
  expect(request).toMatchObject({ reason: "picker", iso: target.date });
});

test("CALENDAR-009 a zoned value fixes the displayed time zone", async () => {
  await scene({ options: { defaultValue: "2026-03-11T00:30:00+09:00[Asia/Tokyo]" } });
  expect(await selectedKeys()).toEqual([FOCUS]);
  expect((await viewOf()).timeZone).toBe("Asia/Tokyo");
});

test("CALENDAR-009 createCalendar receives the display calendar identifier", async () => {
  await scene({ options: { createCalendar: "record" } });
  expect(await page().evaluate(() => window.__c.calendars)).toEqual(["gregory"]);
  await update({ locale: "en-US-u-ca-hebrew" });
  await expect.poll(() => page().evaluate(() => window.__c.calendars)).toContain("hebrew");
});

test("CALENDAR-009 switching calendar system keeps the focused date", async () => {
  await scene({ options: { focusedValue: FOCUS } });
  await focusDate(FOCUS);
  await update({ locale: "en-US-u-ca-hebrew" });
  await expect.poll(async () => (await viewOf()).calendar).toBe("hebrew");
  expect((await viewOf()).focused).toBe(FOCUS);
  await expect(btn(FOCUS)).toBeFocused();
});

// ---------------------------------------------------------------------------
// CALENDAR-010 the view protocol
// ---------------------------------------------------------------------------
const pending = () => page().evaluate(() => window.__c.pending.map((p) => p.revision));
const renderPending = (index = -1) => page().evaluate((i) => (window.__c.pending.at(i) ?? window.__c.pending[0]).render(), index);
const ackPending = (index = -1) => page().evaluate((i) => (window.__c.pending.at(i) ?? window.__c.pending[0]).ack(), index);
const ownedAttributeCount = () => page().locator("ui-calendar [data-ui-part=date][aria-label]").count();
const dateButtons = () => page().locator('ui-calendar [data-ui-part="date"]');

test("CALENDAR-010 the descriptor has the specified shape and is read-only", async () => {
  await scene({ options: { defaultValue: FOCUS } });
  const shape = await cal().evaluate((el) => {
    const { view, revision, reason } = el.view;
    const frozen = (v) => Object.isFrozen(v) && Object.values(v).every((x) => !x || typeof x !== "object" || frozen(x));
    const cells = view.grids.flatMap((g) => g.weeks.flatMap((w) => w.cells));
    return {
      keys: Object.keys(view),
      frozen: frozen(view),
      revision,
      reason,
      grid: Object.keys(view.grids[0]),
      cell: Object.keys(cells.find(Boolean)),
      picker: Object.keys(view.monthPicker),
      iso: [view.visibleStart, view.visibleEnd, view.focused].every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)),
      focusedCell: cells.some((c) => c && c.key === view.focusedCell),
      unique: new Set(cells.filter(Boolean).map((c) => c.key)).size === cells.filter(Boolean).length,
      previous: view.previous,
      types: [typeof view.title, typeof view.rangeDescription, typeof view.timeZone],
    };
  });
  expect(shape.keys.sort()).toEqual(["calendar", "direction", "focused", "focusedCell", "grids", "locale", "monthPicker", "next", "previous", "rangeDescription", "timeZone", "title", "visibleEnd", "visibleStart", "yearPicker"].sort());
  expect(shape.frozen).toBe(true);
  expect(shape.revision).toBe(1);
  expect(shape.reason).toBe("attach");
  expect(shape.grid.sort()).toEqual(["end", "heading", "index", "key", "start", "weekdays", "weeks"]);
  expect(shape.cell.sort()).toEqual(["date", "day", "disabled", "focused", "invalid", "key", "label", "outsideMonth", "outsideVisibleRange", "selected", "text", "today", "unavailable"]);
  expect(shape.picker.sort()).toEqual(["items", "label", "value"]);
  expect(shape.iso && shape.focusedCell && shape.unique).toBe(true);
  expect(shape.previous).toEqual({ available: true, label: "Previous" });
});

test("CALENDAR-010 the first descriptor is delivered after attachment and can be pulled", async () => {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  await suite.mount("", async () => undefined);
  const result = await page().evaluate(async (html) => {
    const fixture = document.getElementById("fixture");
    const holder = document.createElement("div");
    holder.innerHTML = html;
    const calendar = holder.firstElementChild;
    window.__c.install(calendar, "none");
    fixture.append(calendar);
    const sync = window.__c.log.length;
    const pulled = calendar.view ? { revision: calendar.view.revision, reason: calendar.view.reason } : null;
    await new Promise((resolve) => {
      const check = () => (window.__c.log.length ? resolve() : queueMicrotask(() => setTimeout(check, 0)));
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (window.__c.log.length ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
      void check;
    });
    return { sync, pulled, log: window.__c.log };
  }, markup());
  expect(result.sync).toBe(0);
  expect(result.pulled).toEqual({ revision: 1, reason: "attach" });
  expect(result.log).toHaveLength(1);
  expect(result.log[0]).toMatchObject({ revision: 1, reason: "attach" });
});

test("CALENDAR-010 a late listener pulls the current descriptor", async () => {
  await scene({ host: null, wait: false });
  await expect.poll(() => cal().evaluate((el) => el.view?.revision ?? 0)).toBe(1);
  await cal().evaluate((el) => {
    window.__c.install(el, "sync");
    const { view, revision } = el.view;
    window.__c.render(el, view);
    el.refresh({ viewRevision: revision });
  });
  await rendered();
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-010 only a matching acknowledgement projects and plain refresh does not", async () => {
  await scene({ host: "render", wait: false, options: { defaultValue: "2026-03-12" } });
  await expect(dateButtons().first()).toBeAttached();
  await expect(tabStops()).toHaveCount(0);
  await expect(selected()).toHaveCount(0);
  await expect(page().locator("ui-calendar td[data-ui-state]")).toHaveCount(0);
  await cal().evaluate((el) => el.focus());
  expect(await page().evaluate(() => document.activeElement?.matches?.('[data-ui-part="date"]'))).toBe(false);
  await cal().evaluate((el) => el.refresh());
  await expect(tabStops()).toHaveCount(0);
  await cal().evaluate((el) => el.refresh({ viewRevision: el.view.revision }));
  await expect(tabStops()).toHaveCount(1);
  await expect(selected()).toHaveCount(1);
});

for (const [name, argument, throws] of [
  ["unknown", "revision + 1", false],
  ["zero", "0", true],
  ["negative", "-3", true],
]) {
  test(`CALENDAR-010 an ${name} acknowledgement is ignored`, async () => {
    await scene({ host: "manual", wait: false });
    await expect.poll(pending).toHaveLength(1);
    await renderPending();
    const attempt = cal().evaluate((el, expr) => {
      const revision = el.view.revision;
      el.refresh({ viewRevision: expr === "revision + 1" ? revision + 1 : Number(expr) });
    }, argument);
    if (throws) await expect(attempt).rejects.toThrow(/viewRevision/);
    else await attempt;
    expect(await ownedAttributeCount()).toBe(0);
    await ackPending();
    await expect(tabStops()).toHaveCount(1);
    await cal().evaluate((el) => el.refresh({ viewRevision: el.view.revision }));
    await expect(tabStops()).toHaveCount(1);
  });
}

test("CALENDAR-010 an obsolete acknowledgement is ignored", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await renderPending();
  await ackPending();
  await expect(tabStops()).toHaveCount(1);
  await nextButton().focus();
  await press("Enter");
  await press("Enter");
  await expect.poll(pending).toHaveLength(3);
  await renderPending(1);
  await ackPending(1);
  expect(await ownedAttributeCount()).toBe(0);
  await renderPending(2);
  await ackPending(2);
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-010 a stale render and its acknowledgement cannot take effect", async () => {
  await scene();
  await page().evaluate(() => (window.__c.first = window.__c.last));
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await expect(tabStops()).toHaveCount(1);
  await cal().evaluate((el) => {
    const first = window.__c.first;
    window.__c.render(el, first.view);
    el.refresh({ viewRevision: first.revision });
  });
  await cal().evaluate((el) => el.refresh());
  expect(await ownedAttributeCount()).toBe(0);
  await expect(tabStops()).toHaveCount(0);
  await expect(heading()).toHaveText("April 2026");
});

test("CALENDAR-010 a superseded render is never acknowledged", async () => {
  await scene({ host: "manual", wait: false, options: { defaultFocusedValue: "2026-03-31" } });
  await expect.poll(pending).toHaveLength(1);
  await renderPending();
  await ackPending();
  await focusDate("2026-03-31");
  await clear();
  await press("ArrowRight");
  await press("PageDown");
  await expect.poll(pending).toHaveLength(3);
  const revisions = await pending();
  expect(revisions[2]).toBe(revisions[1] + 1);
  await renderPending(1);
  await ackPending(1);
  expect(await ownedAttributeCount()).toBe(0);
  await renderPending(2);
  await ackPending(2);
  await expect(btn("2026-05-01")).toBeFocused();
  expect((await log("ui-focus-request")).map((r) => r.iso)).toEqual(["2026-04-01", "2026-05-01"]);
});

test("CALENDAR-010 focus is not applied to a cell that has not been rendered", async () => {
  await scene({ host: "manual", wait: false, options: { defaultFocusedValue: "2026-03-31" } });
  await expect.poll(pending).toHaveLength(1);
  await renderPending();
  await ackPending();
  await focusDate("2026-03-31");
  await press("ArrowRight");
  await expect.poll(pending).toHaveLength(2);
  await expect(btn("2026-03-31")).toBeFocused();
  await renderPending();
  expect(await page().evaluate(() => document.activeElement === document.body)).toBe(true);
  await expect(page().locator('ui-calendar [data-ui-part="date"][tabindex="0"]')).toHaveCount(0);
  await ackPending();
  await expect(btn("2026-04-01")).toBeFocused();
});

test("CALENDAR-010 state changes are projected without a new revision", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  const before = await revision();
  await clear();
  await activate("2026-03-12");
  await press("ArrowRight");
  await update({ unavailable: "weekends" });
  await update({ invalid: true });
  await suite.advance(1000);
  await cal().evaluate((el) => el.refresh());
  await expect(td("2026-03-12")).toHaveAttribute("data-ui-state", /selected/);
  await expect(td("2026-03-14")).toHaveAttribute("data-ui-unavailable", "true");
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  expect(await revision()).toBe(before);
  expect(await log("ui-view-change")).toHaveLength(0);
});

for (const [name, patch] of [
  ["weekdayStyle", { weekdayStyle: "short" }],
  ["locale", { locale: "de-DE" }],
  ["visibleDuration", { visibleDuration: { months: 2 } }],
]) {
  test(`CALENDAR-010 ${name} changes issue one revision`, async () => {
    await scene({ grids: 2, headings: 2 });
    const before = await revision();
    await clear();
    await update(patch);
    await expect.poll(async () => (await log("ui-view-change")).length).toBe(1);
    expect(await revision()).toBe(before + 1);
    expect((await log("ui-view-change"))[0].reason).toBe("options");
  });
}

test("CALENDAR-010 revisions increase by one", async () => {
  await scene();
  const start = await revision();
  await clear();
  await nextButton().focus();
  await press("Enter");
  await press("Enter");
  await prevButton().focus();
  await press("Enter");
  await update({ weekdayStyle: "long" });
  await update({ weekdayStyle: "short" });
  await monthSelect().selectOption("1");
  await expect.poll(async () => (await log("ui-view-change")).length).toBe(6);
  const revisions = (await log("ui-view-change")).map((e) => e.revision);
  expect(revisions).toEqual([1, 2, 3, 4, 5, 6].map((n) => start + n));
});

test("CALENDAR-010 ui-view-change bubbles, is not cancelable and carries view, revision and reason", async () => {
  await scene();
  await page().evaluate(() => {
    window.__c.docEvents = [];
    const listener = (event) => window.__c.docEvents.push([event.bubbles, event.composed, event.cancelable, Object.keys(event.detail).join()]);
    document.addEventListener("ui-view-change", listener);
    window.__c.dropDoc = () => document.removeEventListener("ui-view-change", listener);
  });
  suite.trackHostCleanup(() => page().evaluate(() => window.__c.dropDoc?.()));
  await update({ weekdayStyle: "short" });
  await expect.poll(() => page().evaluate(() => window.__c.docEvents.length)).toBe(1);
  expect(await page().evaluate(() => window.__c.docEvents[0])).toEqual([true, true, false, "view,revision,reason"]);
  await update({});
  await update({ invalid: true });
  expect(await page().evaluate(() => window.__c.docEvents.length)).toBe(1);
  expect((await log("ui-view-change")).at(-1)).toMatchObject({ bubbles: true, composed: true, cancelable: false });
});

test("CALENDAR-010 the plain-JavaScript host renderer produces a complete grid", async () => {
  await scene({ host: "render", wait: false });
  await expect(dateButtons().first()).toBeAttached();
  const before = await page().evaluate(() => ({
    rows: document.querySelectorAll("ui-calendar tbody tr").length,
    cells: [...document.querySelectorAll("ui-calendar tbody tr")].map((row) => row.children.length),
    header: document.querySelectorAll("ui-calendar thead th").length,
    tabindex: [...document.querySelectorAll('ui-calendar [data-ui-part="date"]')].every((b) => b.getAttribute("tabindex") === "-1"),
    labels: document.querySelectorAll('ui-calendar [data-ui-part="date"][aria-label]').length,
  }));
  expect(before.rows).toBe(5);
  expect(before.cells).toEqual([7, 7, 7, 7, 7]);
  expect(before.header).toBe(7);
  expect(before.tabindex).toBe(true);
  expect(before.labels).toBe(0);
  await cal().evaluate((el) => el.refresh({ viewRevision: el.view.revision }));
  await expect(page().locator('ui-calendar [data-ui-part="date"][aria-label]')).toHaveCount(35);
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-010 a throwing view listener does not corrupt the protocol", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await renderPending();
  await ackPending();
  await cal().evaluate((el) => el.addEventListener("ui-view-change", () => { throw new Error("host listener failure"); }));
  await nextButton().focus();
  await press("Enter");
  await expect.poll(pending).toHaveLength(2);
  await expect.poll(async () => (await suite.consumeBrowserErrors(/host listener failure/)).length).toBe(1);
  await renderPending();
  await ackPending();
  await expect(heading()).toHaveText("April 2026");
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-010 direct attachment uses the same protocol", async () => {
  await helpers();
  await suite.mount(markup().replaceAll("ui-calendar", "div"));
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    const events = [];
    let handle;
    let returned = false;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      onViewChange: ({ view, revision, reason }) => {
        events.push({ revision, reason, afterReturn: returned });
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
    });
    returned = true;
    const first = handle.view();
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (events.length ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
    });
    const stops = root.querySelectorAll('[data-ui-part="date"][tabindex="0"]').length;
    handle.destroy();
    return { events, first: first && { revision: first.revision, reason: first.reason }, stops };
  });
  expect(outcome.events).toEqual([{ revision: 1, reason: "attach", afterReturn: true }]);
  expect(outcome.first).toEqual({ revision: 1, reason: "attach" });
  expect(outcome.stops).toBe(1);
});

test("CALENDAR-010 a malformed render is refused and recoverable", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  const damages = {
    duplicate: [/duplicate data-ui-key/, () => { const c = document.querySelector('ui-calendar [data-ui-part="cell"]'); c.after(c.cloneNode(true)); }],
    missing: [/non-empty data-ui-key/, () => document.querySelector('ui-calendar [data-ui-part="cell"]').removeAttribute("data-ui-key")],
    wrongElement: [/native <button>/, () => { const b = document.querySelector('ui-calendar [data-ui-part="date"]'); const d = document.createElement("div"); d.setAttribute("data-ui-part", "date"); b.replaceWith(d); }],
  };
  for (const [name, [pattern]] of Object.entries(damages)) {
    await renderPending();
    await page().evaluate((which) => {
      const make = {
        duplicate: () => { const c = document.querySelector('ui-calendar [data-ui-part="cell"]'); c.after(c.cloneNode(true)); },
        missing: () => document.querySelector('ui-calendar [data-ui-part="cell"]').removeAttribute("data-ui-key"),
        wrongElement: () => { const b = document.querySelector('ui-calendar [data-ui-part="date"]'); const d = document.createElement("div"); d.setAttribute("data-ui-part", "date"); b.replaceWith(d); },
      };
      make[which]();
    }, name);
    await expect(ackPending()).rejects.toThrow(pattern);
    expect(await ownedAttributeCount()).toBe(0);
    await expect(tabStops()).toHaveCount(0);
  }
  await renderPending();
  await ackPending();
  await expect(tabStops()).toHaveCount(1);
});

// ---------------------------------------------------------------------------
// CALENDAR-011 focus recovery
// ---------------------------------------------------------------------------
const settledOnButton = () =>
  page().evaluate(() => document.activeElement?.isConnected && document.activeElement.matches('[data-ui-part="date"]'));

test("CALENDAR-011 focus follows to the rendered cell after a window change", async () => {
  await scene({ options: { defaultFocusedValue: "2026-03-31" } });
  await focusDate("2026-03-31");
  await press("ArrowRight");
  await expect(btn("2026-04-01")).toBeFocused();
  expect(await settledOnButton()).toBe(true);
});

test("CALENDAR-011 a focused date that becomes disabled hands focus to the constrained date", async () => {
  await scene();
  await focusDate(FOCUS);
  await clear();
  await update({ minValue: "2026-03-20" });
  await expect(btn("2026-03-20")).toBeFocused();
  expect(await prop("focusedValue")).toBe("2026-03-20");
  expect(await focusCount()).toBe(0);
});

test("CALENDAR-011 a missing focused cell is replaced by the nearest rendered enabled cell", async () => {
  await scene();
  await focusDate(FOCUS);
  await clear();
  await cal().evaluate((el) => {
    window.__c.skip = new Set(["2026-03-11"]);
    window.__c.render(el, el.view.view);
    el.refresh();
  });
  await expect(btn("2026-03-10")).toBeFocused();
  const requests = await log("ui-focus-request");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ reason: "focus", iso: "2026-03-10" });
  await expect.poll(() => prop("focusedValue")).toBe("2026-03-10");
});

test("CALENDAR-011 recovery gives up quietly when no cell can take focus", async () => {
  await scene();
  await focusDate(FOCUS);
  await cal().evaluate((el) => {
    window.__c.skip = "all";
    window.__c.render(el, el.view.view);
    el.refresh();
  });
  await expect.poll(() => page().evaluate(() => document.activeElement === document.body)).toBe(true);
  await cal().evaluate((el) => el.refresh());
  expect(await prop("focusedValue")).toBe(FOCUS);
});

test("CALENDAR-011 a render never steals focus from outside", async () => {
  await scene();
  await outside().focus();
  await update({ weekdayStyle: "long" });
  await update({ locale: "de-DE" });
  await expect.poll(async () => (await viewOf()).locale).toBe("de-DE");
  await expect(outside()).toBeFocused();
});

test("CALENDAR-011 a previous button that becomes disabled hands focus to the grid", async () => {
  await scene({ options: { minValue: "2026-02-01" } });
  await prevButton().focus();
  await expect(prevButton()).toBeEnabled();
  await press("Enter");
  await expect(heading()).toHaveText("February 2026");
  await expect(prevButton()).toBeDisabled();
  await expect(btn("2026-02-11")).toBeFocused();
});

test("CALENDAR-011 disabling the calendar while focused is handled quietly", async () => {
  await scene();
  await focusDate(FOCUS);
  await update({ disabled: true });
  await expect.poll(() => page().evaluate(() => document.activeElement === document.body)).toBe(true);
  await update({ disabled: false });
  await expect(tabStops()).toHaveCount(1);
  expect(await page().evaluate(() => document.activeElement === document.body)).toBe(true);
});
