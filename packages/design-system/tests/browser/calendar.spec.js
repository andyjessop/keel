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
import { expectReleased, readResources } from "./support/diagnostics.js";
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
    const c = { lib, log: [], pending: [], later: [], calendars: [], grids: [] };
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
    c.policy = {};
    c.watch = (calendar) => {
      for (const name of ["ui-value-request", "ui-value-change", "ui-focus-request"]) {
        calendar.addEventListener(name, (event) => {
          const d = event.detail;
          c.log.push({
            name,
            index: [...document.querySelectorAll("ui-calendar")].indexOf(calendar),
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
          const policy = c.policy;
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
      if (o.createCalendar === "record")
        o.createCalendar = (id) => {
          c.calendars.push(id);
          return lib.createCalendar(id);
        };
      if (o.createCalendar === "throw") o.createCalendar = () => { throw new Error("no calendar"); };
      if (o.hebrewValue) {
        const date = lib.toCalendar(lib.parseDate(o.hebrewValue), lib.createCalendar("hebrew"));
        o.defaultValue = o.selectionMode === "multiple" ? [date] : date;
        delete o.hebrewValue;
      }
      return o;
    };

    c.setup = (fixture, { options, host = "sync", watch, policy }) => {
      c.policy = policy ?? {};
      for (const calendar of fixture.querySelectorAll("ui-calendar")) {
        if (watch !== false) c.watch(calendar);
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

function markup({ attrs = "", grids = 1, nav = true, pickers = true, status = true, error = true, headings, label = "Appointment date", text = true, extra = "", before = "" } = {}) {
  const table = '<table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>';
  const count = headings ?? 1;
  return `${before}<ui-calendar ${label === null ? "" : `aria-label="${label}"`} lang="en-US" ${attrs}>
  ${nav ? `<button type="button" data-ui-part="previous">${text ? "Previous" : ""}</button>` : ""}
  ${Array.from({ length: count }, () => '<h2 data-ui-part="heading"></h2>').join("")}
  ${nav ? `<button type="button" data-ui-part="next">${text ? "Next" : ""}</button>` : ""}
  ${pickers ? '<select data-ui-part="month-picker"></select><select data-ui-part="year-picker"></select>' : ""}
  ${table.repeat(grids)}
  ${error ? '<p data-ui-part="error" hidden>Choose a weekday.</p>' : ""}
  ${status ? '<div data-ui-part="status"></div>' : ""}
  ${extra}
</ui-calendar>`;
}

const FOCUS = "2026-03-11";

// Mount F-EL (or a variant) and wait for the first rendered, acknowledged grid.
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
  await page().evaluate(() => { for (const fn of window.__c.later) fn(); });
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
    expect(
      await btn(iso).evaluate((el) => {
        el.focus();
        return document.activeElement === el;
      }),
    ).toBe(false);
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

test("CALENDAR-004 a selected date that becomes unavailable stays selected and is shown invalid (source parity)", async () => {
  await scene({ options: { defaultValue: "2026-03-12" } });
  await expect(td("2026-03-12")).toHaveAttribute("aria-selected", "true");
  await update({ unavailable: { dates: ["2026-03-12"] } });
  await expect(td("2026-03-12")).toHaveAttribute("aria-selected", "true");
  await expect(td("2026-03-12")).toHaveAttribute("data-ui-state", /selected/);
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
  for (const [index, item] of view.yearPicker.items.entries()) expect(item.id).toBe(String(index));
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

// ---------------------------------------------------------------------------
// CALENDAR-012 initialisation, readiness and upgrade
// ---------------------------------------------------------------------------
test("CALENDAR-012 plain markup initialises with accessible names and relationships", async () => {
  await scene({ options: null, attrs: 'default-value="2026-03-11" default-focused-value="2026-03-11"' });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("application")).toHaveCount(1);
  await expect(page().getByRole("grid", { name: "Appointment date, March 2026" })).toHaveCount(1);
  await expect(page().getByRole("button", { name: "Previous" })).toBeVisible();
  await expect(page().getByRole("button", { name: "Next" })).toBeVisible();
  await expect(page().getByRole("button", { name: "Wednesday, March 11, 2026 selected" })).toBeVisible();
  await expect(page().getByRole("gridcell")).toHaveCount(35);
  await expect(page().getByRole("columnheader")).toHaveCount(0);
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-012 every scalar attribute reaches its option", async () => {
  const attrs = [
    'default-value="2026-03-11"',
    'default-focused-value="2026-03-12"',
    'min-value="2026-03-05"',
    'max-value="2026-03-28"',
    'first-day-of-week="mon"',
    'weeks-in-month="6"',
    'weekday-style="short"',
    'visible-years="5"',
    'locale="de-DE"',
    'time-zone="Asia/Tokyo"',
    "read-only",
    "invalid",
    "auto-focus",
  ].join(" ");
  await scene({ options: null, attrs });
  const view = await viewOf();
  expect(view.locale).toBe("de-DE");
  expect(view.timeZone).toBe("Asia/Tokyo");
  expect(view.grids[0].weekdays[0]).toMatchObject({ key: "mon", text: "Mo" });
  await expect(page().locator("ui-calendar tbody tr")).toHaveCount(6);
  await expect(btn("2026-03-04")).toBeDisabled();
  await expect(btn("2026-03-29")).toBeDisabled();
  expect(await optionTexts(yearSelect())).toHaveLength(1); // the bounds clamp the year window
  await expect(gridEl()).toHaveAttribute("aria-readonly", "true");
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  expect(await selectedKeys()).toEqual(["2026-03-11"]);
  await expect(btn("2026-03-12")).toBeFocused();
  await cal().evaluate((el) => el.setAttribute("weekday-style", "long"));
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("Montag");
  await cal().evaluate((el) => el.setAttribute("weekday-style", "bogus"));
  await expect.poll(async () => (await viewOf()).grids[0].weekdays[0].text).toBe("M");
  await scene({ options: null, attrs: 'default-focused-value="2026-03-11" visible-years="5"' });
  expect(await optionTexts(yearSelect())).toHaveLength(5);
});

test("CALENDAR-012 enum and page attributes configure the window", async () => {
  await scene({ options: { visibleDuration: { months: 2 } }, grids: 2, headings: 2, attrs: 'page-behavior="single" selection-alignment="start" selection-mode="multiple" disabled' });
  expect(await gridKeys()).toEqual(["2026-03-01", "2026-04-01"]);
  await expect(gridEl()).toHaveAttribute("aria-multiselectable", "true");
  await expect(cal()).toHaveAttribute("data-ui-state", /disabled/);
  await cal().evaluate((el) => el.removeAttribute("disabled"));
  await expect(nextButton()).toBeEnabled();
  await nextButton().focus();
  await press("Enter");
  await expect.poll(async () => (await viewOf()).visibleStart).toBe("2026-04-01");
});

test("CALENDAR-012 option precedence follows property, attribute, default", async () => {
  await scene({ attrs: 'weekday-style="long"', options: { weekdayStyle: "short" } });
  expect((await headerTexts())[0]).toBe("Sun");
  await cal().evaluate((el) => el.setAttribute("weekday-style", "narrow"));
  await expect.poll(async () => (await headerTexts())[0]).toBe("S");
  await cal().evaluate((el) => el.setAttribute("weekday-style", "long"));
  await expect.poll(async () => (await headerTexts())[0]).toBe("Sunday");
  await cal().evaluate((el) => { el.options = { defaultFocusedValue: "2026-03-11" }; });
  await expect.poll(async () => (await headerTexts())[0]).toBe("Sunday");
  await cal().evaluate((el) => el.removeAttribute("weekday-style"));
  await expect.poll(async () => (await headerTexts())[0]).toBe("S");
});

test("CALENDAR-012 properties assigned before upgrade are recovered", async () => {
  await helpers();
  await suite.mount("");
  await page().evaluate(async (args) => {
    const { UiCalendarElement } = await import(args.element);
    const fixture = document.getElementById("fixture");
    const holder = document.createElement("div");
    holder.innerHTML = args.html.replaceAll("ui-calendar", "ui-calendar-upgrade");
    const calendar = holder.firstElementChild;
    calendar.options = { defaultValue: "2026-03-11", defaultFocusedValue: "2026-03-11", locale: "en-US" };
    window.__c.install(calendar, "sync");
    fixture.append(calendar);
    customElements.define("ui-calendar-upgrade", class extends UiCalendarElement {});
  }, { element: ELEMENT, html: markup() });
  await expect(page().locator("ui-calendar-upgrade")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator('ui-calendar-upgrade [data-ui-part="date"][tabindex="0"]')).toHaveCount(1);
  await expect(page().locator('ui-calendar-upgrade td[aria-selected="true"]')).toHaveCount(1);
});

test("CALENDAR-012 a missing grid waits and then attaches", async () => {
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

function staticGrid() {
  const weeks = [];
  let date = Date.UTC(2026, 2, 1);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  for (let w = 0; w < 5; w++) {
    const cells = [];
    const first = iso(date);
    for (let d = 0; d < 7; d++) {
      const here = iso(date);
      cells.push(`<td data-ui-part="cell" data-ui-key="2026-03-01:${here}"><button type="button" tabindex="-1" data-ui-part="date">${Number(here.slice(8))}</button></td>`);
      date += 86400000;
    }
    weeks.push(`<tr data-ui-key="2026-03-01:w${first}">${cells.join("")}</tr>`);
  }
  return `<table data-ui-part="grid"><thead data-ui-part="grid-header"><tr><th>Sun</th></tr></thead><tbody data-ui-part="grid-body">${weeks.join("")}</tbody></table>`;
}

test("CALENDAR-012 a pre-rendered grid is adopted only through the acknowledgement", async () => {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  await suite.mount(`<ui-calendar aria-label="Pre-rendered" lang="en-US">${staticGrid()}</ui-calendar>`, (fixture) =>
    fixture.evaluate((root) => {
      const calendar = root.querySelector("ui-calendar");
      calendar.options = { defaultFocusedValue: "2026-03-11", defaultValue: "2026-03-11" };
      window.__c.install(calendar, "none");
    }),
  );
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await expect.poll(() => page().evaluate(() => window.__c.log.length)).toBe(1);
  await expect(page().locator("ui-calendar [data-ui-part=date][aria-label]")).toHaveCount(0);
  await expect(tabStops()).toHaveCount(0);
  await cal().evaluate((el) => el.refresh());
  await expect(tabStops()).toHaveCount(0);
  await cal().evaluate((el) => el.refresh({ viewRevision: el.view.revision }));
  await expect(tabStops()).toHaveCount(1);
  await expect(btn(FOCUS)).toHaveAttribute("tabindex", "0");
  await expect(selected()).toHaveCount(1);
});

test("CALENDAR-012 aria-labelledby is composed with the range description", async () => {
  await scene({ label: null, before: '<span id="visible-label">Visible label</span>', attrs: 'aria-labelledby="visible-label"' });
  const id = await gridEl().getAttribute("id");
  expect(id).toBeTruthy();
  await expect(gridEl()).toHaveAttribute("aria-labelledby", `${id} visible-label`);
  await expect(gridEl()).toHaveAttribute("aria-label", "March 2026");
  await expect(page().getByRole("grid", { name: /Visible label/ })).toHaveCount(1);
});

test("CALENDAR-012 default names are written only where the host gave none", async () => {
  await scene({ text: false });
  await expect(prevButton()).toHaveAttribute("aria-label", "Previous");
  await expect(nextButton()).toHaveAttribute("aria-label", "Next");
  await expect(monthSelect()).toHaveAttribute("aria-label", /month/i);
  await scene();
  await expect(prevButton()).not.toHaveAttribute("aria-label");
  await expect(nextButton()).not.toHaveAttribute("aria-label");
});

test("CALENDAR-012 the unstyled calendar exposes its state without styling", async () => {
  await scene({ options: { defaultValue: FOCUS, invalid: true } });
  expect(await page().locator("ui-calendar [style], ui-calendar").evaluateAll((els) => els.filter((el) => el.hasAttribute("style")).length)).toBe(0);
  await expect(cal()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(td(FOCUS)).toHaveAttribute("data-ui-state", /selected/);
  await expect(td(FOCUS)).toHaveAttribute("aria-selected", "true");
});

// ---------------------------------------------------------------------------
// CALENDAR-013 option replacement, part replacement and boundaries
// ---------------------------------------------------------------------------
test("CALENDAR-013 omitted options revert to their defaults", async () => {
  await scene();
  await update({ minValue: "2026-03-05", unavailable: "weekends", readOnly: true });
  await expect(btn("2026-03-04")).toBeDisabled();
  await expect(td("2026-03-07")).toHaveAttribute("data-ui-unavailable", "true");
  await expect(cal()).toHaveAttribute("data-ui-state", /readonly/);
  await activateSafe("2026-03-12");
  await replace({ defaultFocusedValue: FOCUS });
  await expect(btn("2026-03-04")).toBeEnabled();
  await expect(td("2026-03-07")).not.toHaveAttribute("data-ui-unavailable");
  await expect(cal()).not.toHaveAttribute("data-ui-state", /readonly/);
  await expect(prevButton()).toBeEnabled();
  expect(await prop("value")).toBeNull();
  await activate("2026-03-12");
  await replace({ defaultFocusedValue: FOCUS });
  expect(await prop("value")).toBe("2026-03-12");
});
const activateSafe = async (iso) => {
  await focusDate(iso);
  await press("Enter");
};

test("CALENDAR-013 replaced parts rebind and the old ones are released", async () => {
  await scene();
  const baseline = (await readResources(page())).totals;
  const oldNext = await nextButton().elementHandle();
  await cal().evaluate((el) => {
    const next = el.querySelector('[data-ui-part="next"]');
    const fresh = document.createElement("button");
    fresh.type = "button";
    fresh.setAttribute("data-ui-part", "next");
    fresh.textContent = "Next";
    next.replaceWith(fresh);
  });
  await expect.poll(async () => (await readResources(page())).totals.attachments).toBe(baseline.attachments);
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await clear();
  await oldNext.evaluate((el) => el.click());
  await expect(heading()).toHaveText("April 2026");
  await cal().evaluate((el) => {
    const status = el.querySelector('[data-ui-part="status"]');
    const fresh = document.createElement("div");
    fresh.setAttribute("data-ui-part", "status");
    status.replaceWith(fresh);
  });
  await cal().evaluate((el) => el.refresh());
  await prevButton().focus();
  await press("Enter");
  await expect(statusEl()).toHaveText("March 2026");
  await cal().evaluate((el) => {
    const table = el.querySelector('[data-ui-part="grid"]');
    const fresh = document.createElement("table");
    fresh.setAttribute("data-ui-part", "grid");
    fresh.innerHTML = '<thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody>';
    table.replaceWith(fresh);
    window.__c.render(el, el.view.view);
    el.refresh();
  });
  await expect(tabStops()).toHaveCount(1);
  await expect(gridEl()).toHaveAttribute("role", "grid");
  const after = (await readResources(page())).totals;
  expect(after).toEqual(baseline);
  await oldNext.dispose();
});

test("CALENDAR-013 parts inside a nested root belong to the nested root", async () => {
  const nested = '<div data-ui-root="other"><button type="button" data-ui-part="previous">x</button><div data-ui-part="status"></div><table data-ui-part="grid"><tbody data-ui-part="grid-body"></tbody></table></div>';
  await scene({ extra: nested });
  await expect(page().locator('ui-calendar [data-ui-root="other"] [data-ui-part="grid"]')).not.toHaveAttribute("role");
  await expect(page().locator('ui-calendar [data-ui-root="other"] button')).not.toHaveAttribute("data-ui-root");
  await expect(page().locator('ui-calendar [data-ui-root="other"] [data-ui-part="status"]')).not.toHaveAttribute("role");
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

test("CALENDAR-013 one user action makes one request per channel", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  await page().evaluate(() => {
    window.__c.counts = { host: [], ancestor: [], document: [] };
    const handler = (where) => (event) => window.__c.counts[where].push(event.type);
    const listeners = [];
    for (const [where, target] of [["host", document.querySelector("ui-calendar")], ["ancestor", document.getElementById("fixture")], ["document", document]]) {
      for (const type of ["ui-value-request", "ui-focus-request"]) {
        const fn = handler(where);
        target.addEventListener(type, fn);
        listeners.push(() => target.removeEventListener(type, fn));
      }
    }
    window.__c.dropCounts = () => { for (const drop of listeners) drop(); };
  });
  suite.trackHostCleanup(() => page().evaluate(() => window.__c.dropCounts?.()));
  await pointerPress(page(), btn("2026-03-20"));
  await focusDate("2026-03-12");
  await page().evaluate(() => { for (const key of Object.keys(window.__c.counts)) window.__c.counts[key] = []; });
  await press("Enter");
  const counts = await page().evaluate(() => window.__c.counts);
  for (const where of ["host", "ancestor", "document"]) expect(counts[where]).toEqual(["ui-value-request"]);
});

const DUPLICATES = [
  ["previous and next", ["previous", "next"], (name) => `<button type="button" data-ui-part="${name}">dup</button>`, /Expected at most one (previous|next) part/],
  ["status and error", ["status", "error"], (name) => `<div data-ui-part="${name}"></div>`, /Expected at most one (status|error) part/],
  ["month-picker and year-picker", ["month-picker", "year-picker"], (name) => `<select data-ui-part="${name}"></select>`, /Expected at most one (month-picker|year-picker) part/],
];
for (const [label, names, make, pattern] of DUPLICATES) {
  test(`CALENDAR-013 a duplicate ${label} part is reported`, async () => {
    for (const name of names) {
      await scene({ extra: make(name), wait: false });
      await expect(cal()).toHaveAttribute("data-ui-ready", "false");
      await expect.poll(async () => (await suite.consumeBrowserErrors(pattern)).length).toBe(1);
      await page().evaluate((part) => document.querySelector(`ui-calendar > [data-ui-part="${part}"]:last-of-type, ui-calendar [data-ui-part="${part}"]:last-child`)?.remove(), name);
      await cal().evaluate((el, part) => {
        const all = el.querySelectorAll(`[data-ui-part="${part}"]`);
        if (all.length > 1) all[all.length - 1].remove();
      }, name);
      await expect(cal()).toHaveAttribute("data-ui-ready", "true");
    }
  });
}

const WRONG = [
  ["previous", { nav: false }, '<div data-ui-part="previous"></div>', /must be a native <button>/, '<button type="button" data-ui-part="previous">Previous</button>'],
  ["month-picker", { pickers: false }, '<div data-ui-part="month-picker"></div>', /must be a native <select>/, '<select data-ui-part="month-picker"></select>'],
  ["grid", { grids: 0 }, '<div data-ui-part="grid"></div>', /must be a native <table>/, '<table data-ui-part="grid"><tbody data-ui-part="grid-body"></tbody></table>'],
];
for (const [name, shape, wrong, pattern, fixed] of WRONG) {
  test(`CALENDAR-013 a wrong element type for ${name} is reported`, async () => {
    await scene({ ...shape, extra: wrong, wait: false });
    await expect.poll(async () => (await suite.consumeBrowserErrors(pattern)).length).toBe(1);
    await expect(cal()).toHaveAttribute("data-ui-ready", "false");
    await cal().evaluate((el, [part, html]) => {
      const holder = document.createElement("div");
      holder.innerHTML = html;
      el.querySelector(`div[data-ui-part="${part}"]`).replaceWith(holder.firstElementChild);
    }, [name, fixed]);
    await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  });
}

test("CALENDAR-013 more descriptor grids than grid parts are reported once", async () => {
  await scene({ grids: 2, headings: 2, options: { visibleDuration: { months: 3 } }, wait: false });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/3 grids but only 2 grid parts/)).length).toBe(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await rendered();
  await nextButton().focus();
  await press("Enter");
  await expect.poll(async () => (await viewOf()).grids.length).toBe(3);
  expect(await suite.consumeBrowserErrors(/grid parts/)).toHaveLength(0);
});

test("CALENDAR-013 foreign cells are ignored and missing cells are never referenced", async () => {
  await scene();
  await cal().evaluate((el) => {
    const row = el.querySelector("tbody tr:last-child");
    const foreign = document.createElement("td");
    foreign.setAttribute("data-ui-part", "cell");
    foreign.setAttribute("data-ui-key", "unknown:unknown");
    foreign.innerHTML = '<button type="button" tabindex="-1" data-ui-part="date">x</button>';
    row.append(foreign);
    const missing = el.querySelector('[data-ui-key$=":2026-03-13"]');
    missing.replaceWith(document.createElement("td"));
    el.refresh();
  });
  await expect(page().locator('[data-ui-key="unknown:unknown"]')).not.toHaveAttribute("aria-selected");
  await expect(page().locator('[data-ui-key="unknown:unknown"] button')).not.toHaveAttribute("aria-label");
  await expect(page().locator('[data-ui-key="unknown:unknown"] button')).toHaveAttribute("tabindex", "-1");
  await expect(tabStops()).toHaveCount(1);
  await expect(btn("2026-03-13")).toHaveCount(0);
});

test("CALENDAR-013 direct attachment rejects misuse and destroys idempotently", async () => {
  await helpers();
  await suite.mount(markup().replaceAll("ui-calendar", "div"));
  const outcome = await page().evaluate(() => {
    const lib = window.__c.lib;
    const root = document.querySelector("#fixture > div");
    const out = {};
    const attempt = (name, fn) => {
      try {
        fn();
        out[name] = "ok";
      } catch (error) {
        out[name] = `${error.constructor.name}: ${error.message}`;
      }
    };
    attempt("disconnected", () => lib.attachCalendar(document.createElement("div")));
    const handle = lib.attachCalendar(root, { defaultFocusedValue: "2026-03-11" });
    attempt("twice", () => lib.attachCalendar(root));
    attempt("argument", () => handle.refresh({ viewRevision: "x" }));
    attempt("destroy", () => { handle.destroy(); handle.destroy(); });
    attempt("refresh after destroy", () => handle.refresh());
    return out;
  });
  expect(outcome.disconnected).toMatch(/connected root/);
  expect(outcome.twice).toMatch(/already attached/);
  expect(outcome.argument).toMatch(/^TypeError: .*viewRevision/);
  expect(outcome.destroy).toBe("ok");
  expect(outcome["refresh after destroy"]).toBe("ok");
});

// ---------------------------------------------------------------------------
// CALENDAR-014 controlled channels
// ---------------------------------------------------------------------------
const setPolicy = (policy) => page().evaluate((p) => (window.__c.policy = p), policy);

test("CALENDAR-014 a controlled value follows rejection, acceptance and external replacement", async () => {
  await scene({ options: { value: null }, policy: { value: "refuse" } });
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual([]);
  await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
  await setPolicy({ value: "accept" });
  await activate("2026-03-13");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-13"]);
  await expect(cal()).not.toHaveAttribute("data-ui-state", /empty/);
  expect(await prop("value")).toBe("2026-03-13");
  await clear();
  await update({ value: "2026-03-20" });
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-20"]);
  expect(await prop("value")).toBe("2026-03-20");
  await update({ value: null });
  await expect.poll(() => selectedKeys()).toEqual([]);
  await expect(cal()).toHaveAttribute("data-ui-state", /empty/);
  expect(await log("ui-value-request", "ui-value-change")).toEqual([]);
});

test("CALENDAR-014 a controlled focused date follows rejection, acceptance and external replacement", async () => {
  await scene({ options: { focusedValue: FOCUS }, policy: { focus: "refuse" } });
  await focusDate(FOCUS);
  await press("ArrowRight");
  await expect(btn(FOCUS)).toBeFocused();
  expect(await prop("focusedValue")).toBe(FOCUS);
  await setPolicy({ focus: "accept" });
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  await expect(btn("2026-03-12")).toHaveAttribute("tabindex", "0");
  await update({ focusedValue: "2026-03-20" });
  await expect(btn("2026-03-20")).toBeFocused();
  expect(await prop("focusedValue")).toBe("2026-03-20");
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-014 an empty controlled value is controlled", async () => {
  await scene({ options: { value: null }, policy: { value: "ignore" } });
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual([]);
  expect(await log("ui-value-request")).toHaveLength(1);
  await scene({ options: { selectionMode: "multiple", value: [] }, policy: { value: "ignore" } });
  await activate("2026-03-12");
  expect(await selectedKeys()).toEqual([]);
  expect(await prop("value")).toEqual([]);
  expect((await log("ui-value-request")).at(-1).iso).toEqual(["2026-03-12"]);
});

test("CALENDAR-014 control and selection modes cannot change during an attachment", async () => {
  const attempt = (patch, from) =>
    cal().evaluate((el, [raw, base]) => {
      el.options = window.__c.options(base);
      const before = JSON.stringify(Object.keys(el.options).sort());
      try {
        el.options = window.__c.options(raw);
        return { threw: false };
      } catch (error) {
        return { threw: true, same: JSON.stringify(Object.keys(el.options).sort()) === before };
      }
    }, [patch, from]);
  await scene();
  expect(await attempt({ value: "2026-03-11" }, { defaultFocusedValue: FOCUS })).toEqual({ threw: true, same: true });
  expect(await attempt({ focusedValue: FOCUS }, { defaultFocusedValue: FOCUS })).toEqual({ threw: true, same: true });
  expect(await attempt({ selectionMode: "multiple", defaultValue: [] }, { defaultFocusedValue: FOCUS })).toEqual({ threw: true, same: true });
  await scene({ options: { value: null, focusedValue: FOCUS } });
  expect(await attempt({ defaultFocusedValue: FOCUS, focusedValue: FOCUS }, { value: null, focusedValue: FOCUS })).toEqual({ threw: true, same: true });
  expect(await attempt({ value: null, defaultFocusedValue: FOCUS }, { value: null, focusedValue: FOCUS })).toEqual({ threw: true, same: true });
});

test("CALENDAR-014 a synchronous host update beats an obsolete commit", async () => {
  await scene();
  await cal().evaluate((el) =>
    el.addEventListener("ui-value-request", () => {
      el.options = { ...el.options, weekdayStyle: "short" };
    }),
  );
  await activate("2026-03-12");
  expect(await log("ui-value-request")).toHaveLength(1);
  expect(await log("ui-value-change")).toHaveLength(0);
  expect(await selectedKeys()).toEqual([]);
  expect(await prop("value")).toBeNull();
});

test("CALENDAR-014 the calendar contributes nothing to form submission", async () => {
  await scene({ wrap: (html) => `<form id="form"><input name="a" value="1"><input name="b" value="2">${html}</form>`, options: { defaultValue: FOCUS } });
  const result = await page().evaluate(() => {
    const form = document.getElementById("form");
    return { entries: [...new FormData(form)], elements: form.elements.length, inputs: form.querySelectorAll("input, textarea, select").length };
  });
  expect(result.entries).toEqual([["a", "1"], ["b", "2"]]);
  const nativeControls = await page().evaluate(() => [...document.getElementById("form").elements].filter((el) => !el.closest("ui-calendar")).length);
  expect(nativeControls).toBe(2);
});

test("CALENDAR-014 a form reset does not change the calendar", async () => {
  await scene({ wrap: (html) => `<form id="form"><input name="a" value="1">${html}</form>` });
  await activate("2026-03-12");
  await page().evaluate(() => document.getElementById("form").reset());
  await page().evaluate(() => Promise.resolve());
  expect(await selectedKeys()).toEqual(["2026-03-12"]);
  expect(await prop("value")).toBe("2026-03-12");
  expect(await prop("focusedValue")).toBe("2026-03-12");
});

test("CALENDAR-014 options updates never emit user requests", async () => {
  await scene();
  await clear();
  for (const patch of [
    { weekdayStyle: "short" },
    { locale: "de-DE" },
    { minValue: "2026-03-05" },
    { maxValue: "2026-03-28" },
    { disabled: true },
    { disabled: false },
    { readOnly: true },
    { invalid: true },
    { unavailable: "weekends" },
    { visibleYears: 5 },
    { firstDayOfWeek: "wed" },
  ]) {
    await update(patch);
  }
  await expect.poll(async () => (await viewOf()).locale).toBe("de-DE");
  expect(await log("ui-value-request", "ui-value-change", "ui-focus-request")).toEqual([]);
  await scene({ options: { value: null, focusedValue: FOCUS } });
  await clear();
  await update({ value: "2026-03-12", focusedValue: "2026-03-20" });
  await expect.poll(() => prop("focusedValue")).toBe("2026-03-20");
  expect(await log("ui-value-request", "ui-value-change", "ui-focus-request")).toEqual([]);
});

// ---------------------------------------------------------------------------
// CALENDAR-015 lifecycle and races
// ---------------------------------------------------------------------------
test("CALENDAR-015 an acknowledgement after disconnect does nothing", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await page().evaluate(() => {
    const entry = window.__c.pending[0];
    window.__c.stale = entry;
    entry.render();
  });
  await cal().evaluate((el) => el.remove());
  await page().evaluate(() => window.__c.stale.ack());
  await scene();
  await page().evaluate(() => window.__c.stale.ack());
  await expect(tabStops()).toHaveCount(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

test("CALENDAR-015 pending tasks and timers die with the attachment", async () => {
  await scene({ options: { defaultValue: null } });
  await activate("2026-03-12");
  const status = await statusEl().elementHandle();
  await expect.poll(() => status.evaluate((el) => el.textContent)).toMatch(/Selected Date/);
  await page().evaluate(() => (window.__c.log = []));
  await cal().evaluate((el) => el.remove());
  await suite.advance(5000);
  expect(await status.evaluate((el) => el.textContent)).toBe("");
  await status.dispose();
});

test("CALENDAR-015 an element removed before its first descriptor delivers nothing", async () => {
  await helpers();
  await page().evaluate(() => window.__c.reset());
  await suite.mount("");
  await page().evaluate((html) => {
    const holder = document.createElement("div");
    holder.innerHTML = html;
    const calendar = holder.firstElementChild;
    window.__c.install(calendar, "none");
    document.getElementById("fixture").append(calendar);
    calendar.remove();
  }, markup());
  await suite.advance(5000);
  await page().evaluate(() => Promise.resolve());
  expect(await log("ui-view-change")).toEqual([]);
});

test("CALENDAR-015 reconnect keeps uncontrolled state and never reuses a revision", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await renderPending();
  await ackPending();
  await activate("2026-03-12");
  await press("ArrowRight");
  await expect(btn("2026-03-13")).toBeFocused();
  const old = (await pending()).at(-1);
  await page().evaluate(() => (window.__c.pending = []));
  await page().evaluate(() => {
    window.__c.holder = document.querySelector("ui-calendar");
    window.__c.holder.remove();
  });
  await page().evaluate(() => document.getElementById("fixture").append(window.__c.holder));
  await expect.poll(pending).toHaveLength(1);
  const [fresh] = await pending();
  expect(fresh).toBeGreaterThan(old);
  expect(await prop("value")).toBe("2026-03-12");
  expect(await prop("focusedValue")).toBe("2026-03-13");
  await renderPending();
  await cal().evaluate((el, revision) => el.refresh({ viewRevision: revision }), old);
  await expect(tabStops()).toHaveCount(0);
  await ackPending();
  await expect(tabStops()).toHaveCount(1);
  await expect(btn("2026-03-13")).toHaveAttribute("tabindex", "0");
  expect(await selectedKeys()).toEqual(["2026-03-12"]);
});

test("CALENDAR-015 a removed instance cannot affect its replacement", async () => {
  await scene();
  const oldButton = await btn("2026-03-12").elementHandle();
  await scene();
  await clear();
  await oldButton.evaluate((el) => {
    el.click();
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  await page().evaluate(() => Promise.resolve());
  expect(await log("ui-value-request", "ui-focus-request", "ui-value-change")).toEqual([]);
  expect(await selectedKeys()).toEqual([]);
  await expect(tabStops()).toHaveCount(1);
  await oldButton.dispose();
});

test("CALENDAR-015 removing the calendar during input leaves nothing behind", async () => {
  await scene();
  await focusDate(FOCUS);
  await page().keyboard.down("ArrowRight");
  const box = await btn("2026-03-20").boundingBox();
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page().mouse.down();
  await cal().evaluate((el) => el.remove());
  await page().mouse.up();
  await page().keyboard.up("ArrowRight");
  await page().evaluate(() => Promise.resolve());
  await expectReleased(page());
});

test("CALENDAR-015 adoption releases and reacquires", async () => {
  await scene();
  await page().evaluate(() => {
    window.__c.moved = document.querySelector("ui-calendar");
    const inert = document.implementation.createHTMLDocument("inert");
    inert.adoptNode(window.__c.moved);
  });
  await expectReleased(page());
  await page().evaluate(() => document.getElementById("fixture").append(document.adoptNode(window.__c.moved)));
  await rendered();
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-015 destroying inside a request is safe", async () => {
  await helpers();
  await suite.mount(markup().replaceAll("ui-calendar", "div"));
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    const events = [];
    let handle;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
      onValueRequest: () => {
        events.push("request");
        handle.destroy();
      },
      onValueChange: () => events.push("change"),
      onFocusRequest: () => events.push("focus"),
    });
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (root.querySelector('[data-ui-part="date"][tabindex="0"]') ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
    });
    const button = root.querySelector('[data-ui-part="date"][tabindex="0"]');
    button.focus();
    button.click();
    await Promise.resolve();
    return events;
  });
  expect(outcome).toEqual(["request"]);
});

// ---------------------------------------------------------------------------
// CALENDAR-016 independence, nesting and ownership
// ---------------------------------------------------------------------------
test("CALENDAR-016 two calendars do not affect each other", async () => {
  await scene({
    attrs: 'default-focused-value="2026-03-11" default-value="2026-03-12"',
    wrap: (html) => html + markup({ label: "Second", attrs: 'default-focused-value="2026-05-20" default-value="2026-05-21" locale="de-DE"' }),
    options: null,
  });
  const second = () => page().locator("ui-calendar").nth(1);
  await expect(second().locator('[data-ui-part="date"][tabindex="0"]')).toHaveCount(1);
  await expect(second().locator('[data-ui-part="heading"]')).toHaveText("Mai 2026");
  await expect(cal().locator('[data-ui-part="heading"]')).toHaveText("March 2026");
  await clear();
  await page().locator("ui-calendar").nth(0).locator('[data-ui-key$=":2026-03-11"] button').focus();
  await press("ArrowRight");
  await expect(page().locator("ui-calendar").nth(0).locator('[data-ui-key$=":2026-03-12"] button')).toBeFocused();
  expect((await log("ui-focus-request")).map((e) => e.index)).toEqual([0]);
  await expect(second().locator('[data-ui-part="date"][tabindex="0"]')).toHaveAttribute("aria-label", /20/);
  const ids = await page().evaluate(() => [...document.querySelectorAll("[id]")].map((el) => el.id));
  expect(new Set(ids).size).toBe(ids.length);
  await expect(second().locator('td[aria-selected="true"]')).toHaveCount(1);
});

test("CALENDAR-016 composition with a form, a button and ancestors keeps ownership", async () => {
  await page().evaluate(async ([form, button]) => {
    await import(form);
    await import(button);
  }, ["/build/elements/form.js", "/build/elements/button.js"]);
  await scene({
    wrap: (html) =>
      `<ui-form><form data-ui-part="form"><div data-ui-part="field"><label for="n">Name</label><input id="n" name="n" data-ui-part="input"></div>${html}<ui-button><button type="submit" data-ui-part="button">Go</button></ui-button></form></ui-form>`,
  });
  await expect(page().locator("ui-form")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator("ui-button")).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => {
    window.__c.ancestor = [];
    document.querySelector("ui-form").addEventListener("ui-value-request", (event) => window.__c.ancestor.push(event.target.localName));
  });
  await activate("2026-03-12");
  expect(await page().evaluate(() => window.__c.ancestor)).toEqual(["ui-calendar"]);
  await expect(page().locator('ui-form [data-ui-part="field"]')).toHaveCount(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

test("CALENDAR-016 destroy restores only attributes the controller still owns", async () => {
  await helpers();
  await suite.mount(markup({ label: "Host label" }).replaceAll("ui-calendar", "div"));
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    let handle;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
    });
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (root.querySelector('[data-ui-part="date"][tabindex="0"]') ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
    });
    const grid = root.querySelector('[data-ui-part="grid"]');
    const touched = root.querySelector('[data-ui-key$=":2026-03-12"] button');
    grid.setAttribute("aria-label", "Host edited grid");
    touched.setAttribute("tabindex", "5");
    const before = {
      role: root.getAttribute("role"),
      stop: root.querySelector('[data-ui-key$=":2026-03-11"] button').getAttribute("tabindex"),
    };
    handle.destroy();
    return {
      before,
      role: root.getAttribute("role"),
      state: root.getAttribute("data-ui-state"),
      rootMarker: root.getAttribute("data-ui-root"),
      gridLabel: grid.getAttribute("aria-label"),
      gridRole: grid.getAttribute("role"),
      stopAfter: root.querySelector('[data-ui-key$=":2026-03-11"] button').getAttribute("tabindex"),
      edited: touched.getAttribute("tabindex"),
      headingText: root.querySelector('[data-ui-part="heading"]').textContent,
      label: root.querySelector('[data-ui-key$=":2026-03-11"] button').getAttribute("aria-label"),
    };
  });
  expect(outcome.before).toEqual({ role: "application", stop: "0" });
  expect(outcome.role).toBeNull();
  expect(outcome.rootMarker).toBeNull();
  expect(outcome.gridLabel).toBe("Host edited grid");
  expect(outcome.gridRole).toBeNull();
  expect(outcome.stopAfter).toBe("-1");
  expect(outcome.edited).toBe("5");
  expect(outcome.headingText).toBe("");
  expect(outcome.label).toBeNull();
});

test("CALENDAR-016 generated ids are removed and host ids kept", async () => {
  await helpers();
  await suite.mount(markup({ label: null, before: '<span id="named">Named</span>' }).replaceAll("ui-calendar", "div").replace("<div", '<div aria-labelledby="named"').replace('<p data-ui-part="error" hidden>', '<p data-ui-part="error" hidden id="my-error">'));
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    let handle;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
    });
    const grid = root.querySelector('[data-ui-part="grid"]');
    const during = { grid: grid.id, error: root.querySelector('[data-ui-part="error"]').id };
    handle.destroy();
    return { during, after: { grid: grid.id, error: root.querySelector('[data-ui-part="error"]').id, labelled: grid.getAttribute("aria-labelledby") } };
  });
  expect(outcome.during.grid).toMatch(/^ui-calendar-\d+$/);
  expect(outcome.during.error).toBe("my-error");
  expect(outcome.after).toEqual({ grid: "", error: "my-error", labelled: null });
});

test("CALENDAR-016 host-owned root attributes are never written", async () => {
  await scene({ attrs: 'id="host-id" class="host-class" aria-describedby="x" aria-details="y"' });
  const read = () => cal().evaluate((el) => ["id", "class", "aria-label", "aria-describedby", "aria-details", "lang"].map((name) => [name, el.getAttribute(name)]));
  const before = await read();
  await update({ weekdayStyle: "long" });
  await cal().evaluate((el) => el.refresh());
  await activate("2026-03-12");
  expect(await read()).toEqual(before);
});

// ---------------------------------------------------------------------------
// CALENDAR-017 repeatability
// ---------------------------------------------------------------------------
const PIECES = {
  select: async () => {
    await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
    await activate("2026-03-12");
    await activate("2026-03-15");
    return { value: await prop("value"), selected: await selectedKeys(), tab: await tabStops().count() };
  },
  page: async () => {
    await scene();
    await nextButton().focus();
    await press("Enter");
    await expect(heading()).toHaveText("April 2026");
    await expect(statusEl()).toHaveText("April 2026");
    return { heading: await heading().textContent(), status: await statusEl().textContent(), revision: (await viewOf()).visibleStart };
  },
  pick: async () => {
    await scene();
    await monthSelect().selectOption("6");
    await expect(heading()).toHaveText("June 2026");
    return { focused: await prop("focusedValue"), month: await monthSelect().inputValue() };
  },
  announce: async () => {
    await scene();
    await activate("2026-03-20");
    await expect(statusEl()).toHaveText(/Selected Date/);
    return { status: await statusEl().textContent(), value: await prop("value") };
  },
};

test("CALENDAR-017 the scenario repeats with the same result and the same baseline", async () => {
  const run = async () => {
    const seen = {};
    for (const [name, piece] of Object.entries(PIECES)) seen[name] = await piece();
    await suite.unmount();
    await expectReleased(page());
    return seen;
  };
  const first = await run();
  const second = await run();
  expect(second).toEqual(first);
});

test("CALENDAR-017 a reversed order gives the same results", async () => {
  const names = Object.keys(PIECES);
  const forward = {};
  for (const name of names) {
    forward[name] = await PIECES[name]();
    await suite.unmount();
    await expectReleased(page());
  }
  const reversed = {};
  for (const name of [...names].reverse()) {
    reversed[name] = await PIECES[name]();
    await suite.unmount();
    await expectReleased(page());
  }
  expect(reversed).toEqual(forward);
});

// ---------------------------------------------------------------------------
// New requirements (101 onward)
// ---------------------------------------------------------------------------
const direct = (html = markup()) => suite.mount(html.replaceAll("ui-calendar", "div"));

test("CALENDAR-101 attachCalendar rejects a disconnected, doubled or gridless root", async () => {
  await helpers();
  await direct(markup({ grids: 0 }));
  const outcome = await page().evaluate(() => {
    const lib = window.__c.lib;
    const out = {};
    const attempt = (name, fn) => {
      try {
        fn();
        out[name] = "ok";
      } catch (error) {
        out[name] = error.message;
      }
    };
    attempt("disconnected", () => lib.attachCalendar(document.createElement("div")));
    attempt("gridless", () => lib.attachCalendar(document.querySelector("#fixture > div")));
    return out;
  });
  expect(outcome.disconnected).toMatch(/connected root/);
  expect(outcome.gridless).toMatch(/at least one grid part/);
  await direct();
  const twice = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    const handle = window.__c.lib.attachCalendar(root);
    try {
      window.__c.lib.attachCalendar(root);
      return "ok";
    } catch (error) {
      return error.message;
    } finally {
      handle.destroy();
    }
  });
  expect(twice).toMatch(/already attached/);
});

test("CALENDAR-101 a previous button that already has a Button controller is reported", async () => {
  await scene({ grids: 0, wait: false });
  await cal().evaluate(async (el, behaviour) => {
    const { attachButton } = await import(behaviour);
    window.__c.hostButton = attachButton(el.querySelector('[data-ui-part="previous"]'));
    const table = document.createElement("table");
    table.setAttribute("data-ui-part", "grid");
    table.innerHTML = '<thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody>';
    el.append(table);
  }, "/build/behaviours/button.js");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/button is already attached/i)).length).toBe(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => window.__c.hostButton.destroy());
  await cal().evaluate((el) => el.append(document.createComment("retry")));
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

const INVALID_OPTIONS = {
  "value shape": [{ selectionMode: "x" }, { value: ["2026-03-11"] }, { selectionMode: "multiple", value: null }, { focusedValue: null }, { selectionMode: "multiple", defaultValue: "2026-03-11" }],
  date: [{ minValue: "nonsense" }, { minValue: "2026-03-20", maxValue: "2026-03-10" }, { defaultFocusedValue: "2026-13-45" }, { value: 5 }],
  function: [{ isDateUnavailable: 1 }, { createCalendar: "x" }, { onValueRequest: "x", direct: true }],
  duration: [{ visibleDuration: {} }, { visibleDuration: { months: 0 } }, { visibleDuration: { months: 1, weeks: 1 } }, { visibleDuration: { hours: 1 } }, { visibleDuration: 5 }],
  "enum and number": [{ pageBehavior: "x" }, { selectionAlignment: "x" }, { firstDayOfWeek: "x" }, { weekdayStyle: "x" }, { monthPickerFormat: "x" }, { weeksInMonth: 0 }, { visibleYears: 1.5 }],
  environment: [{ locale: "not a tag" }, { timeZone: "Nowhere/Land" }, { disabled: "yes" }, { generateParts: 1 }, { headingFormat: { foo: 1 } }],
};
for (const [group, list] of Object.entries(INVALID_OPTIONS)) {
  test(`CALENDAR-102 invalid ${group} options are refused`, async () => {
    await scene();
    const elementList = list.filter((options) => !options.direct);
    const element = await cal().evaluate((el, bad) => {
      const out = [];
      const before = JSON.stringify(Object.keys(el.options).sort());
      for (const options of bad) {
        try {
          el.options = options;
          out.push("accepted");
        } catch (error) {
          out.push(error.constructor.name);
        }
        el.options = { defaultFocusedValue: "2026-03-11" };
      }
      return { out, same: before === JSON.stringify(Object.keys(el.options).sort()) };
    }, elementList);
    expect(element.out).toEqual(elementList.map(() => "TypeError"));
    await direct();
    const attached = await page().evaluate((bad) => {
      const root = document.querySelector("#fixture > div");
      const out = [];
      for (const { direct, ...options } of bad) {
        try {
          window.__c.lib.attachCalendar(root, options).destroy();
          out.push("accepted");
        } catch (error) {
          out.push(error.constructor.name);
        }
      }
      return { out, marker: root.getAttribute("data-ui-root") };
    }, list);
    expect(attached.out).toEqual(list.map(() => "TypeError"));
    expect(attached.marker).toBeNull();
  });
}

test("CALENDAR-102 a bad option at attach is reported and recoverable", async () => {
  await scene({ options: { visibleDuration: { months: 0 } }, wait: false });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/visibleDuration/)).length).toBe(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "false");
  await replace({ defaultFocusedValue: FOCUS });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

test("CALENDAR-102 out-of-range values, null defaults and date-time strings are valid input", async () => {
  await direct();
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture > div");
    const attempts = [
      { defaultValue: "2026-03-02", minValue: "2026-03-05" },
      { defaultFocusedValue: null },
      { focusedValue: "2026-03-11T09:30" },
      { selectionMode: "multiple", defaultValue: [] },
    ];
    return attempts.map((options) => {
      try {
        window.__c.lib.attachCalendar(root, options).destroy();
        return "ok";
      } catch (error) {
        return error.message;
      }
    });
  });
  expect(outcome).toEqual(["ok", "ok", "ok", "ok"]);
});

// ---------------------------------------------------------------------------
// CALENDAR-103 announcements
// ---------------------------------------------------------------------------
test("CALENDAR-103 paging with a button announces the visible range", async () => {
  await scene();
  await expect(statusEl()).toHaveAttribute("role", "status");
  await expect(statusEl()).toHaveAttribute("aria-live", "polite");
  await expect(statusEl()).toHaveAttribute("aria-atomic", "true");
  await nextButton().focus();
  await press("Enter");
  await expect(statusEl()).toHaveText("April 2026");
});

test("CALENDAR-103 keyboard navigation in the grids does not announce the range", async () => {
  await scene({ options: { defaultFocusedValue: "2026-03-31" } });
  await focusDate("2026-03-31");
  await press("ArrowDown");
  await expect(heading()).toHaveText("April 2026");
  await expect(statusEl()).toHaveText("");
});

test("CALENDAR-103 a selection is announced and cleared after four seconds", async () => {
  await scene();
  await activate("2026-03-20");
  await expect(statusEl()).toHaveText("Selected Date: Friday, March 20, 2026");
  await suite.advance(3999);
  await expect(statusEl()).toHaveText("Selected Date: Friday, March 20, 2026");
  await suite.advance(1);
  await expect(statusEl()).toHaveText("");
});

test("CALENDAR-103 an identical repeated announcement is rewritten", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  await activate("2026-03-12");
  const message = "Selected Date: Thursday, March 12, 2026";
  await expect(statusEl()).toHaveText(message);
  await activate("2026-03-12");
  await expect(statusEl()).toHaveText(message);
  await activate("2026-03-12");
  await expect(statusEl()).toHaveText("");
  await suite.advance(20);
  await expect(statusEl()).toHaveText(message);
});

test("CALENDAR-103 nothing is announced at attach or for an unchanged update", async () => {
  await scene({ options: { defaultValue: "2026-03-12" } });
  await statusEl().evaluate((el) => {
    window.__c.writes = 0;
    new MutationObserver((records) => (window.__c.writes += records.length)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await expect(statusEl()).toHaveText("");
  await update({});
  await update({ invalid: false });
  await page().evaluate(() => Promise.resolve());
  await expect(statusEl()).toHaveText("");
  expect(await page().evaluate(() => window.__c.writes)).toBe(0);
});

test("CALENDAR-103 several selected dates are announced as a list", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: ["2026-03-12"] } });
  await activate("2026-03-15");
  await expect(statusEl()).toHaveText("Selected Date: Thursday, March 12, 2026 and Sunday, March 15, 2026");
});

test("CALENDAR-103 without a status part nothing is announced and nothing is injected", async () => {
  await scene({ status: false });
  await activate("2026-03-12");
  await nextButton().focus();
  await press("Enter");
  await expect(page().locator('[role="status"], [aria-live]')).toHaveCount(0);
  await expect(heading()).toHaveText("April 2026");
});

test("CALENDAR-103 an accepted host selection is announced like a user one", async () => {
  await scene({ options: { value: null }, policy: { value: "accept" } });
  await activate("2026-03-12");
  await expect(statusEl()).toHaveText("Selected Date: Thursday, March 12, 2026");
  await update({ value: "2026-03-20" });
  await expect(statusEl()).toHaveText("Selected Date: Friday, March 20, 2026");
});

// ---------------------------------------------------------------------------
// CALENDAR-104 previous and next through the Button controller
// ---------------------------------------------------------------------------
test("CALENDAR-104 previous and next activate through the Button controller", async () => {
  await scene();
  await nextButton().focus();
  await clear();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await press(" ");
  await expect(heading()).toHaveText("May 2026");
  await pointerPress(page(), prevButton(), { release: false });
  await expect(prevButton()).toHaveAttribute("data-ui-state", /pressed/);
  await page().mouse.up();
  await expect(heading()).toHaveText("April 2026");
  await expect(prevButton()).not.toHaveAttribute("data-ui-state", /pressed/);
  expect((await log("ui-focus-request")).map((r) => r.reason)).toEqual(["page", "page", "page"]);
});

test("CALENDAR-104 a disabled page button cannot page", async () => {
  await scene({ options: { minValue: "2026-03-01" } });
  await expect(prevButton()).toBeDisabled();
  await expect(prevButton()).toHaveAttribute("data-ui-state", /disabled/);
  await prevButton().evaluate((el) => el.click());
  await expect(heading()).toHaveText("March 2026");
  expect(await log("ui-focus-request")).toHaveLength(0);
});

test("CALENDAR-104 a calendar without page buttons works", async () => {
  await scene({ nav: false });
  await focusDate(FOCUS);
  await press("PageDown");
  await expect(heading()).toHaveText("April 2026");
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
});

test("CALENDAR-104 the Button attachments are released with the calendar", async () => {
  await scene();
  const mounted = (await readResources(page())).detail;
  expect(Object.keys(mounted).filter((key) => key.startsWith("button"))).not.toEqual([]);
  await suite.unmount();
  const released = (await readResources(page())).detail;
  expect(Object.keys(released).filter((key) => key.includes("button"))).toEqual([]);
});

// ---------------------------------------------------------------------------
// CALENDAR-105 the controlled page intent
// ---------------------------------------------------------------------------
const TWO = { grids: 2, headings: 2 };

test("CALENDAR-105 a controlled page keeps its window intent", async () => {
  await scene({ ...TWO, options: { visibleDuration: { months: 2 }, pageBehavior: "single", focusedValue: FOCUS }, policy: { focus: "accept" } });
  expect(await gridKeys()).toEqual(["2026-03-01", "2026-04-01"]);
  await nextButton().focus();
  await press("Enter");
  await expect.poll(async () => (await viewOf()).visibleStart).toBe("2026-04-01");
  expect(await prop("focusedValue")).toBe("2026-04-11");
});

test("CALENDAR-105 a stale page intent is dropped", async () => {
  await scene({ ...TWO, options: { visibleDuration: { months: 2 }, pageBehavior: "single", focusedValue: FOCUS }, policy: { focus: "ignore" } });
  await nextButton().focus();
  await press("Enter");
  expect(await focusCount()).toBe(1);
  await update({ focusedValue: "2026-08-05" });
  await expect.poll(async () => (await viewOf()).visibleStart).toBe("2026-08-01");
  await update({ focusedValue: "2026-04-11" });
  await expect.poll(async () => (await viewOf()).visibleStart).toBe("2026-03-01");
});

test("CALENDAR-105 keyboard and picker moves keep their intent when controlled", async () => {
  const outcomes = {};
  for (const mode of ["uncontrolled", "controlled"]) {
    await scene({ ...TWO, options: { visibleDuration: { months: 2 }, pageBehavior: "single", ...(mode === "controlled" ? { focusedValue: FOCUS } : {}) }, policy: mode === "controlled" ? { focus: "accept" } : {} });
    await focusDate(FOCUS);
    await press("Shift+PageDown");
    await expect.poll(() => prop("focusedValue")).toBe("2027-03-11");
    const keyboard = (await viewOf()).visibleStart;
    await monthSelect().selectOption("6");
    await expect.poll(() => prop("focusedValue")).toBe("2027-06-11");
    outcomes[mode] = [keyboard, (await viewOf()).visibleStart];
  }
  expect(outcomes.controlled).toEqual(outcomes.uncontrolled);
});

// ---------------------------------------------------------------------------
// CALENDAR-106 pointer press details
// ---------------------------------------------------------------------------
test("CALENDAR-106 a pointer press selects once and focuses once in every engine", async () => {
  await scene();
  await page().evaluate(() => {
    window.__c.sequence = [];
    const record = (event) => window.__c.sequence.push(`${event.type}${event.type === "mousedown" ? `:${event.defaultPrevented}` : ""}`);
    const target = document.querySelector("ui-calendar");
    for (const type of ["mousedown", "mouseup", "focusin", "click"]) target.addEventListener(type, record);
    window.__c.stopSequence = () => { for (const type of ["mousedown", "mouseup", "focusin", "click"]) target.removeEventListener(type, record); };
  });
  await pointerPress(page(), btn("2026-03-20"));
  await expect(btn("2026-03-20")).toBeFocused();
  const sequence = await page().evaluate(() => window.__c.sequence);
  expect(sequence[0]).toBe("mousedown:true");
  expect(sequence.indexOf("focusin")).toBeGreaterThan(sequence.indexOf("mouseup"));
  expect(await log("ui-value-request")).toHaveLength(1);
  expect(await log("ui-focus-request")).toHaveLength(1);
});

test("CALENDAR-106 the request reason names the input kind", async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  await pointerPress(page(), btn("2026-03-12"));
  await btn("2026-03-13").evaluate((el) => el.click());
  // Simulation: dispatched PointerEvent clicks stand in for touch and pen input.
  for (const [iso, pointerType] of [["2026-03-14", "touch"], ["2026-03-15", "pen"]])
    await btn(iso).evaluate((el, type) => el.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, detail: 1, pointerType: type })), pointerType);
  const reasons = (await log("ui-value-request")).map((r) => r.reason);
  expect(reasons).toEqual(["pointer", "virtual", "touch", "pen"]);
});

test("CALENDAR-106 pressing a date that cannot be selected only moves focus", async () => {
  await scene({ options: { unavailable: "weekends" } });
  await focusDate(FOCUS);
  await clear();
  await pointerPress(page(), btn("2026-03-14"));
  expect(await log("ui-value-request")).toHaveLength(0);
  expect((await log("ui-focus-request")).map((r) => r.reason)).toEqual(["pointer"]);
  await scene({ options: { readOnly: true } });
  await pointerPress(page(), btn("2026-03-14"));
  expect(await log("ui-value-request")).toHaveLength(0);
  expect((await log("ui-focus-request")).map((r) => r.reason)).toEqual(["pointer"]);
});

test("CALENDAR-106 pressed is not projected and the context menu is left alone", async () => {
  await scene();
  await pointerPress(page(), btn("2026-03-20"), { release: false });
  await expect(page().locator('ui-calendar [data-ui-state~="pressed"]')).toHaveCount(0);
  await page().mouse.up();
  const prevented = await btn("2026-03-20").evaluate((el) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
});

// ---------------------------------------------------------------------------
// CALENDAR-107 generated parts (proposal P-1, approved)
// ---------------------------------------------------------------------------
const GEN = { attrs: "generate-parts", host: "none", wait: false };
const generated = async () => expect(page().locator('ui-calendar [data-ui-part="date"][tabindex="0"]')).toHaveCount(1);

test("CALENDAR-107 generated parts render a complete grid and acknowledge themselves", async () => {
  await scene(GEN);
  await generated();
  await expect(page().locator("ui-calendar tbody tr")).toHaveCount(5);
  await expect(page().locator('ui-calendar [data-ui-part="cell"]')).toHaveCount(35);
  await expect(page().locator("ui-calendar thead th")).toHaveCount(7);
  const first = await cal().evaluate((el) => el.view.revision);
  await expect.poll(() => log("ui-view-change").then((entries) => entries.length)).toBe(1);
  await cal().evaluate((el, revision) => el.refresh({ viewRevision: revision }), first);
  await expect(tabStops()).toHaveCount(1);
});

test("CALENDAR-107 generated parts select, navigate and page", async () => {
  await scene(GEN);
  await generated();
  await focusDate(FOCUS);
  await press("ArrowRight");
  await expect(btn("2026-03-12")).toBeFocused();
  await press("Enter");
  await expect.poll(() => selectedKeys()).toEqual(["2026-03-12"]);
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await expect(tabStops()).toHaveCount(1);
  await focusDate("2026-04-12");
  await press("PageUp");
  await expect(btn("2026-03-12")).toBeFocused();
});

test("CALENDAR-107 generated rows are reused when their key and content are unchanged", async () => {
  await scene(GEN);
  await generated();
  await focusDate(FOCUS);
  const row = await page().locator("ui-calendar tbody tr").nth(1).elementHandle();
  await update({ weekdayStyle: "short" });
  await expect.poll(async () => (await headerTexts())[0]).toBe("Sun");
  expect(await row.evaluate((el) => el === document.querySelectorAll("ui-calendar tbody tr")[1])).toBe(true);
  await expect(btn(FOCUS)).toBeFocused();
  await row.dispose();
});

test("CALENDAR-107 generated pickers fill their options", async () => {
  await scene(GEN);
  await generated();
  expect(await optionTexts(monthSelect())).toHaveLength(12);
  expect(await optionTexts(yearSelect())).toHaveLength(20);
  expect(await monthSelect().inputValue()).toBe("3");
  await monthSelect().selectOption("6");
  await expect(heading()).toHaveText("June 2026");
  await expect(btn("2026-06-11")).toBeAttached();
});

test("CALENDAR-107 generated nodes are removed on destroy and surplus grids are reported", async () => {
  await helpers();
  await suite.mount(markup().replaceAll("ui-calendar", "div").replace('<tbody data-ui-part="grid-body">', '<tbody data-ui-part="grid-body"><tr><td>host content</td></tr>'));
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    const handle = window.__c.lib.attachCalendar(root, { generateParts: true, defaultFocusedValue: "2026-03-11", visibleDuration: { months: 2 } });
    const body = root.querySelector('[data-ui-part="grid-body"]');
    const during = { rows: body.children.length, host: body.textContent.includes("host content") };
    handle.destroy();
    return { during, after: body.children.length, header: root.querySelector('[data-ui-part="grid-header"]').children.length, select: root.querySelector('[data-ui-part="month-picker"]').children.length };
  });
  expect(outcome.during.host).toBe(false);
  expect(outcome.during.rows).toBe(5);
  expect(outcome.after).toBe(0);
  expect(outcome.header).toBe(0);
  expect(outcome.select).toBe(0);
  await expect.poll(async () => (await suite.consumeBrowserErrors(/2 grids but only 1 grid parts/)).length).toBe(1);
});

// ---------------------------------------------------------------------------
// CALENDAR-108 error wiring
// ---------------------------------------------------------------------------
test("CALENDAR-108 the error part is wired by id", async () => {
  await helpers();
  await direct(markup());
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    let handle;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      defaultValue: "2026-03-11",
      invalid: true,
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
    });
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (root.querySelector('[data-ui-part="date"][aria-label]') ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
    });
    const error = root.querySelector('[data-ui-part="error"]');
    const during = { id: error.id, hidden: error.hidden, described: root.querySelector('[data-ui-key$=":2026-03-11"] button').getAttribute("aria-describedby") };
    handle.destroy();
    return { during, after: error.getAttribute("id"), hiddenAfter: error.hidden };
  });
  expect(outcome.during.id).toMatch(/^ui-calendar-\d+$/);
  expect(outcome.during.hidden).toBe(false);
  expect(outcome.during.described).toBe(outcome.during.id);
  expect(outcome.after).toBeNull();
  expect(outcome.hiddenAfter).toBe(true);
});

test("CALENDAR-108 the error part is shown only while invalid and non-empty", async () => {
  await scene();
  await expect(errorEl()).toBeHidden();
  await update({ invalid: true });
  await expect(errorEl()).toBeVisible();
  await errorEl().evaluate((el) => (el.textContent = ""));
  await cal().evaluate((el) => el.refresh());
  await expect(errorEl()).toBeHidden();
  await errorEl().evaluate((el) => (el.textContent = "Choose a weekday."));
  await cal().evaluate((el) => el.refresh());
  await expect(errorEl()).toBeVisible();
  await update({ invalid: false });
  await expect(errorEl()).toBeHidden();
  await scene({ options: { defaultValue: "2026-03-02", minValue: "2026-03-05" } });
  await expect(errorEl()).toBeVisible();
});

// ---------------------------------------------------------------------------
// CALENDAR-109 time zone sources
// ---------------------------------------------------------------------------
test("CALENDAR-109 the time zone comes from the option, the value or the browser", async () => {
  await scene({ options: { timeZone: "Asia/Tokyo" } });
  expect((await viewOf()).timeZone).toBe("Asia/Tokyo");
  await scene({ options: { defaultValue: "2026-03-11T10:00:00+01:00[Europe/Paris]" } });
  expect((await viewOf()).timeZone).toBe("Europe/Paris");
  await scene();
  expect((await viewOf()).timeZone).toBe("America/New_York");
});

test("CALENDAR-109 an invalid time zone is refused", async () => {
  await scene();
  const outcome = await cal().evaluate((el) => {
    try {
      el.options = { timeZone: "Nowhere/Land" };
      return "accepted";
    } catch (error) {
      return error.constructor.name;
    }
  });
  expect(outcome).toBe("TypeError");
});

// ---------------------------------------------------------------------------
// CALENDAR-110 the element and handle surface
// ---------------------------------------------------------------------------
test("CALENDAR-110 the readouts agree with the projections", async () => {
  await scene({ options: { defaultValue: "2026-03-12" } });
  const outcome = await cal().evaluate((el) => {
    const detached = document.createElement("ui-calendar");
    // Reflect.set reports what strict code would throw for: a getter-only property cannot be assigned.
    const assignment = Reflect.set(el, "value", 1) ? "accepted" : "rejected";
    return {
      before: [detached.view, detached.value, detached.focusedValue],
      value: String(el.value),
      focused: String(el.focusedValue),
      view: el.view.view.focused,
      assignment,
    };
  });
  expect(outcome.before).toEqual([null, null, null]);
  expect(outcome.value).toBe("2026-03-12");
  expect(outcome.focused).toBe(FOCUS);
  expect(outcome.view).toBe(FOCUS);
  expect(outcome.assignment).toBe("rejected");
  await expect(btn(FOCUS)).toHaveAttribute("tabindex", "0");
});

const onDate = () => page().evaluate(() => Boolean(document.activeElement?.matches?.('[data-ui-part="date"]')));

test("CALENDAR-110 focus() waits for a rendered cell and never forces a missing one", async () => {
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await cal().evaluate((el) => el.focus());
  expect(await onDate()).toBe(false);
  await renderPending();
  await ackPending();
  await expect(btn(FOCUS)).toBeFocused();
  await scene({ host: "manual", wait: false });
  await expect.poll(pending).toHaveLength(1);
  await cal().evaluate((el) => el.focus());
  await outside().focus();
  await renderPending();
  await ackPending();
  await expect(outside()).toBeFocused();
  await scene();
  await page().evaluate(() => { window.__c.skip = "all"; window.__c.render(document.querySelector("ui-calendar"), document.querySelector("ui-calendar").view.view); document.querySelector("ui-calendar").refresh(); });
  await cal().evaluate((el) => el.focus());
  expect(await onDate()).toBe(false);
});

test("CALENDAR-110 autoFocus focuses once after the first render", async () => {
  await scene({ attrs: 'auto-focus default-focused-value="2026-03-11"', options: null });
  await expect(btn(FOCUS)).toBeFocused();
  await scene({ options: { autoFocus: true } });
  await expect(btn(FOCUS)).toBeFocused();
  await nextButton().focus();
  await press("Enter");
  await expect(heading()).toHaveText("April 2026");
  await expect(nextButton()).toBeFocused();
  await outside().focus();
  await update({ weekdayStyle: "short" });
  await expect(outside()).toBeFocused();
  await page().evaluate(() => { window.__c.holder = document.querySelector("ui-calendar"); window.__c.holder.remove(); });
  await page().evaluate(() => document.getElementById("fixture").append(window.__c.holder));
  await expect(page().locator('ui-calendar [data-ui-part="date"]:focus')).toHaveCount(1);
});

test("CALENDAR-110 the direct callbacks follow the request protocol", async () => {
  await helpers();
  await direct();
  const outcome = await page().evaluate(async () => {
    const root = document.querySelector("#fixture > div");
    const answers = [false, undefined, true];
    const seen = { requests: 0, changes: [], focus: 0 };
    let handle;
    handle = window.__c.lib.attachCalendar(root, {
      defaultFocusedValue: "2026-03-11",
      onViewChange: ({ view, revision }) => {
        window.__c.render(root, view);
        handle.refresh({ viewRevision: revision });
      },
      onValueRequest: () => {
        seen.requests++;
        return answers.shift();
      },
      onValueChange: (change) => seen.changes.push(change.iso),
      onFocusRequest: () => {
        seen.focus++;
      },
    });
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => (root.querySelector('[data-ui-part="date"][tabindex="0"]') ? resolve() : channel.port2.postMessage(0));
      channel.port2.postMessage(0);
    });
    for (const iso of ["2026-03-12", "2026-03-13", "2026-03-14"]) root.querySelector(`[data-ui-key$=":${iso}"] button`).click();
    const value = String(handle.value);
    handle.destroy();
    return { ...seen, value };
  });
  expect(outcome.requests).toBe(3);
  expect(outcome.changes).toEqual(["2026-03-13", "2026-03-14"]);
  expect(outcome.value).toBe("2026-03-14");
  expect(outcome.focus).toBeGreaterThan(0);
});

// ---------------------------------------------------------------------------
// CALENDAR-111 ported strings
// ---------------------------------------------------------------------------
for (const locale of ["de-DE", "ja-JP", "ar-EG"]) {
  test(`CALENDAR-111 source strings for ${locale}`, async () => {
    await scene({ text: false, options: { locale, minValue: "2026-03-05", maxValue: "2026-03-25", defaultFocusedValue: "2026-03-10" }, attrs: locale === "ar-EG" ? 'dir="rtl"' : "" });
    const strings = await page().evaluate((tag) => window.__c.lib.stringsFor(tag), locale);
    expect(strings.previous.length).toBeGreaterThan(0);
    await expect(prevButton()).toHaveAttribute("aria-label", strings.previous);
    await expect(nextButton()).toHaveAttribute("aria-label", strings.next);
    await expect(btn("2026-03-05")).toHaveAttribute("aria-label", new RegExp(`${strings.minimumDate.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}$`));
    await expect(btn("2026-03-25")).toHaveAttribute("aria-label", new RegExp(`${strings.maximumDate.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}$`));
    await activate("2026-03-12");
    const prefix = strings.selectedDateDescription.split("{date}")[0];
    await expect(statusEl()).toContainText(prefix.trim());
    await expect(btn("2026-03-12")).toHaveAttribute("aria-label", new RegExp(strings.dateSelected.replace("{date}", ".+").replace(/[()]/g, ".")));
  });
}

test("CALENDAR-111 an unknown locale falls back to English strings", async () => {
  await scene({ text: false, options: { locale: "xx-YY" } });
  await expect(prevButton()).toHaveAttribute("aria-label", "Previous");
  await scene({ text: false, options: { locale: "en-GB" } });
  await expect(nextButton()).toHaveAttribute("aria-label", "Next");
});

// ---------------------------------------------------------------------------
// CALENDAR-112 host callback failures
// ---------------------------------------------------------------------------
test("CALENDAR-112 a throwing isDateUnavailable is reported and fails closed", async () => {
  await scene({ options: { unavailable: { throwOn: "2026-03-14" } } });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/availability failed/)).length).toBe(1);
  await expect(btn("2026-03-14")).toHaveAttribute("aria-disabled", "true");
  await expect(td("2026-03-14")).toHaveAttribute("data-ui-unavailable", "true");
  await expect(btn("2026-03-13")).not.toHaveAttribute("aria-disabled");
  await activate("2026-03-13");
  expect(await selectedKeys()).toEqual(["2026-03-13"]);
  expect(await suite.consumeBrowserErrors(/availability failed/)).toHaveLength(0);
});

test("CALENDAR-112 a throwing createCalendar fails the attachment and recovers", async () => {
  await scene({ options: { createCalendar: "throw" }, wait: false });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/no calendar/)).length).toBe(1);
  await expect(cal()).toHaveAttribute("data-ui-ready", "false");
  await replace({ defaultFocusedValue: FOCUS });
  await expect(cal()).toHaveAttribute("data-ui-ready", "true");
  await rendered();
});

test("CALENDAR-112 a throwing request listener does not corrupt state", async () => {
  await scene();
  await cal().evaluate((el) => {
    window.__c.thrown = 0;
    el.addEventListener("ui-value-request", () => {
      if (window.__c.thrown++ === 0) throw new Error("request listener failure");
    });
  });
  await activate("2026-03-12");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/request listener failure/)).length).toBe(1);
  expect(await selectedKeys()).toEqual(["2026-03-12"]);
  await activate("2026-03-13");
  expect(await selectedKeys()).toEqual(["2026-03-13"]);
});

// ---------------------------------------------------------------------------
// CALENDAR-113 a seeded model-generated sequence
// ---------------------------------------------------------------------------
const SEED = 20260311;
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test(`CALENDAR-113 a seeded random sequence keeps the invariants (seed ${SEED})`, async () => {
  await scene({ options: { selectionMode: "multiple", defaultValue: [] } });
  const random = mulberry32(SEED);
  const actions = [
    () => press("ArrowRight"),
    () => press("ArrowLeft"),
    () => press("ArrowDown"),
    () => press("ArrowUp"),
    () => press("PageDown"),
    () => press("PageUp"),
    () => press("Shift+PageDown"),
    () => press("Home"),
    () => press("End"),
    () => press("Enter"),
    async () => { await nextButton().focus(); await press("Enter"); },
    async () => { await prevButton().focus(); await press("Enter"); },
    async () => { await monthSelect().selectOption(String(1 + Math.floor(random() * 12))); },
    () => update({ unavailable: random() < 0.5 ? "weekends" : "none" }),
    () => update({ locale: random() < 0.5 ? "en-US" : "de-DE" }),
    () => cancelRequests(random() < 0.5 ? "ui-value-request" : "ui-focus-request"),
  ];
  await focusDate(FOCUS);
  for (let step = 0; step < 60; step++) {
    const action = Math.floor(random() * actions.length);
    await actions[action]();
    await page().evaluate(() => Promise.resolve());
    const state = await page().evaluate(() => {
      const keys = [...document.querySelectorAll('ui-calendar [data-ui-part="cell"]')].map((el) => el.getAttribute("data-ui-key"));
      const active = document.activeElement;
      const stop = document.querySelectorAll('ui-calendar [data-ui-part="date"][tabindex="0"]');
      return {
        unique: new Set(keys).size === keys.length,
        stops: stop.length,
        activeInGrid: Boolean(active?.matches?.('[data-ui-part="date"]')),
        activeIsStop: active === stop[0],
        selected: document.querySelectorAll('ui-calendar td[aria-selected="true"]').length,
        value: document.querySelector("ui-calendar").value.length,
        cells: keys.length,
      };
    });
    const label = `step ${step} action ${action}`;
    expect(state.unique, label).toBe(true);
    expect(state.stops, label).toBeLessThanOrEqual(1);
    expect(state.cells, label).toBeGreaterThan(27);
    if (state.activeInGrid) expect(state.activeIsStop, label).toBe(true);
    expect(state.selected, label).toBeLessThanOrEqual(state.value);
  }
  await expect.poll(async () => (await tabStops().count()) <= 1).toBe(true);
});

// ---------------------------------------------------------------------------
// CALENDAR-114 to 119: the overlay surface that range-calendar builds on
// (contract revision 3, range-calendar section 12.1). Direct attachment only.
// ---------------------------------------------------------------------------
async function overlayScene({ options = {}, overlay = null, replaceOnFocus = false } = {}) {
  await helpers();
  await suite.mount(markup().replaceAll("ui-calendar", "div"));
  await page().evaluate(
    async (args) => {
      const c = window.__c;
      c.reset();
      const root = document.querySelector("#fixture > div");
      const build = (raw) => {
        if (!raw) return raw;
        const o = { ...raw };
        if (o.blocked) {
          const blocked = o.blocked;
          delete o.blocked;
          o.isDateUnavailable = (d) => blocked.includes(d.toString());
        }
        return o;
      };
      c.build = build;
      const tab = () => root.querySelector('[data-ui-part="date"][tabindex="0"]')?.closest('[data-ui-part="cell"]')?.getAttribute("data-ui-key")?.split(":").pop() ?? null;
      c.tab = tab;
      c.h = c.lib.attachCalendar(root, {
        defaultFocusedValue: "2026-03-11",
        externalSelection: true,
        overlay: build(args.overlay),
        ...c.options(args.options),
        onViewChange: ({ view, revision, reason }) => {
          c.log.push({ name: "ui-view-change", revision, reason });
          c.render(root, view);
          c.h.refresh({ viewRevision: revision });
        },
        onValueRequest: () => c.log.push({ name: "ui-value-request" }),
        onValueChange: () => c.log.push({ name: "ui-value-change" }),
        onFocusRequest: (r) => {
          c.log.push({ name: "ui-focus-request", iso: r.iso, reason: r.reason });
          if (args.replaceOnFocus) c.h.setOverlay({ highlight: null, committed: null, anchor: null, invalid: false, invalidRange: null, min: null, max: null, isDateUnavailable: null, prompt: null });
        },
        onFocusChange: (f) => c.log.push({ name: "focus-change", iso: f.iso, reason: f.reason, visibleStart: f.visibleStart, tab: tab() }),
      });
      await new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => (tab() ? resolve() : channel.port2.postMessage(0));
        channel.port2.postMessage(0);
      });
    },
    { options, overlay, replaceOnFocus },
  );
}
const dbtn = (iso) => page().locator(`#fixture > div [data-ui-part="cell"][data-ui-key$=":${iso}"] [data-ui-part="date"]`);
const dtd = (iso) => page().locator(`#fixture > div [data-ui-part="cell"][data-ui-key$=":${iso}"]`);
const droot = () => page().locator("#fixture > div");
const handleCall = (fn, arg) => page().evaluate(([source, a]) => new Function("c", "a", `return (${source})(c, a)`)(window.__c, a), [fn.toString(), arg]);
const RANGE = { highlight: { start: "2026-03-10", end: "2026-03-14" }, committed: { start: "2026-03-10", end: "2026-03-14" }, anchor: null, invalid: false, invalidRange: null, min: null, max: null, isDateUnavailable: null, prompt: null };

test("CALENDAR-114 an overlay projects the range, its labels and its descriptor metadata", async () => {
  await overlayScene({ overlay: RANGE });
  for (const [iso, position] of [["2026-03-10", "start"], ["2026-03-11", "middle"], ["2026-03-13", "middle"], ["2026-03-14", "end"]]) {
    await expect(dtd(iso)).toHaveAttribute("data-ui-range", position);
    await expect(dtd(iso)).toHaveAttribute("aria-selected", "true");
  }
  await expect(dtd("2026-03-15")).not.toHaveAttribute("data-ui-range");
  await expect(dtd("2026-03-15")).not.toHaveAttribute("aria-selected");
  await expect(dbtn("2026-03-10")).toHaveAttribute("aria-label", /^Selected Range: .*, Tuesday, March 10, 2026 selected$/);
  await expect(dbtn("2026-03-12")).toHaveAttribute("aria-label", "Thursday, March 12, 2026 selected");
  await expect(droot()).not.toHaveAttribute("data-ui-state", /empty/);
  await expect(page().locator('#fixture > div [data-ui-part="grid"]')).not.toHaveAttribute("aria-multiselectable");
  const selection = await droot().evaluate(() => window.__c.h.view().view.selection);
  expect(selection).toEqual({ anchor: null, highlight: RANGE.highlight, committed: RANGE.committed });
  const cell = await droot().evaluate(() => window.__c.h.view().view.grids[0].weeks.flatMap((w) => w.cells).find((c) => c?.date === "2026-03-10"));
  expect(cell.range).toBe("start");
  // A one-day highlight is `single`; an anchor suppresses the endpoint prefix; the empty token follows `committed`.
  await handleCall((c, o) => c.h.setOverlay(c.build(o)), { ...RANGE, highlight: { start: "2026-03-12", end: "2026-03-12" }, committed: null, anchor: "2026-03-12" });
  await expect(dtd("2026-03-12")).toHaveAttribute("data-ui-range", "single");
  await expect(dtd("2026-03-10")).not.toHaveAttribute("data-ui-range");
  await expect(dbtn("2026-03-12")).toHaveAttribute("aria-label", "Thursday, March 12, 2026 selected");
  await expect(droot()).toHaveAttribute("data-ui-state", /empty/);
  // Invalid range cells stay selected and invalid; disabled cells never carry a range position.
  await handleCall((c, o) => c.h.setOverlay(c.build(o)), { ...RANGE, invalid: true, invalidRange: RANGE.committed });
  await expect(droot()).toHaveAttribute("data-ui-state", /invalid/);
  await expect(dtd("2026-03-12")).toHaveAttribute("aria-invalid", "true");
  await expect(dtd("2026-03-12")).toHaveAttribute("data-ui-range", "middle");
  await handleCall((c) => c.h.setOverlay(null));
  await expect(dtd("2026-03-12")).not.toHaveAttribute("data-ui-range");
  await expect(dbtn("2026-03-12")).not.toHaveAttribute("aria-description");
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-114 the prompt is written on the focused selectable date only", async () => {
  await overlayScene({ overlay: { ...RANGE, highlight: null, committed: null, prompt: "start" } });
  await expect(dbtn("2026-03-11")).toHaveAttribute("aria-description", "Click to start selecting date range");
  await expect(dbtn("2026-03-12")).not.toHaveAttribute("aria-description");
  await handleCall((c) => c.h.setOverlay({ highlight: null, committed: null, anchor: "2026-03-11", invalid: false, invalidRange: null, min: null, max: null, isDateUnavailable: null, prompt: "finish" }));
  await expect(dbtn("2026-03-11")).toHaveAttribute("aria-description", "Click to finish selecting date range");
  expect(await droot().evaluate(() => window.__c.h.view().revision)).toBeGreaterThan(0);
  await handleCall((c) => c.h.destroy());
  await expect(dbtn("2026-03-11")).not.toHaveAttribute("aria-description");
});

test("CALENDAR-115 setOverlay keeps the epoch and raises no request", async () => {
  await overlayScene({ overlay: RANGE });
  await clear();
  const before = await handleCall((c) => c.log.length);
  await handleCall((c, o) => c.h.setOverlay(c.build(o)), { ...RANGE, highlight: { start: "2026-03-10", end: "2026-03-16" } });
  expect((await log()).filter((e) => e.name !== "ui-view-change")).toEqual([]);
  expect(before).toBe(0);
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-115 a request in flight still commits when its listener replaces the overlay", async () => {
  // An `update` made inside the listener would make the commit stale (epoch); `setOverlay` must not.
  await overlayScene({ replaceOnFocus: true });
  await dbtn("2026-03-11").focus();
  await press("ArrowRight");
  await expect(dbtn("2026-03-12")).toBeFocused();
  expect(await handleCall((c) => c.h.focusedValue.toString())).toBe("2026-03-12");
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-116 moveFocus raises one focus request per call and none for the same or a disabled date", async () => {
  await overlayScene({ options: { maxValue: "2026-03-20" } });
  await clear();
  await handleCall((c) => c.h.moveFocus("2026-03-14", "pointer"));
  expect((await log("ui-focus-request")).map((e) => [e.iso, e.reason])).toEqual([["2026-03-14", "pointer"]]);
  expect(await handleCall((c) => c.h.focusedValue.toString())).toBe("2026-03-14");
  await expect(dbtn("2026-03-14")).toBeFocused();
  await clear();
  await handleCall((c) => c.h.moveFocus("2026-03-14", "pen"));
  await handleCall((c) => c.h.moveFocus("2026-03-25", "pointer"));
  expect(await log("ui-focus-request")).toEqual([]);
  await handleCall((c) => c.h.moveFocus("2026-03-16", "keyboard"));
  expect((await log("ui-focus-request")).map((e) => e.reason)).toEqual(["keyboard"]);
  expect(await handleCall((c) => { try { c.h.moveFocus("not a date", "pointer"); return "ok"; } catch (e) { return e.constructor.name; } })).toBe("TypeError");
  await handleCall((c) => c.h.destroy());
  await handleCall((c) => c.h.moveFocus("2026-03-17", "pointer"));
});

test("CALENDAR-117 onFocusChange fires once per accepted change, after projection, and never at attach", async () => {
  await overlayScene();
  expect((await log("focus-change"))).toEqual([]);
  await dbtn("2026-03-11").focus();
  await clear();
  await press("ArrowRight");
  await expect.poll(async () => (await log("focus-change")).length).toBe(1);
  const [change] = await log("focus-change");
  expect(change).toMatchObject({ iso: "2026-03-12", reason: "keyboard", tab: "2026-03-12", visibleStart: "2026-03-01" });
  await clear();
  await press("ArrowRight");
  await handleCall((c) => c.h.update({ externalSelection: true, defaultFocusedValue: "2026-03-11", onFocusChange: (f) => c.log.push({ name: "focus-change", iso: f.iso, reason: f.reason }) }));
  const after = await log("focus-change");
  expect(after.map((e) => e.reason)).toEqual(["keyboard"]);
  await clear();
  await press("PageDown");
  await expect.poll(async () => (await log("focus-change")).length).toBe(1);
  expect((await log("focus-change"))[0]).toMatchObject({ iso: "2026-04-13" });
  // A refused request is not a change.
  await clear();
  await handleCall((c) => c.h.moveFocus("2026-04-13", "pointer"));
  expect(await log("focus-change")).toEqual([]);
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-117 an accepted controlled focus change reports reason options", async () => {
  await overlayScene({ options: { focusedValue: "2026-03-11" } });
  await clear();
  await handleCall((c) => c.h.update({ externalSelection: true, focusedValue: "2026-03-20", onFocusChange: (f) => c.log.push({ name: "focus-change", iso: f.iso, reason: f.reason }) }));
  expect(await log("focus-change")).toEqual([{ name: "focus-change", iso: "2026-03-20", reason: "options" }]);
  expect(await log("ui-focus-request")).toEqual([]);
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-118 overlay bounds and availability narrow the cells, paging and labels", async () => {
  await overlayScene({
    options: { minValue: "2026-03-02" },
    overlay: { ...RANGE, highlight: null, committed: null, anchor: "2026-03-10", min: "2026-03-07", max: "2026-03-13", prompt: "finish" },
  });
  for (const iso of ["2026-03-06", "2026-03-14", "2026-03-20"]) await expect(dbtn(iso)).toBeDisabled();
  for (const iso of ["2026-03-07", "2026-03-10", "2026-03-13"]) await expect(dbtn(iso)).toBeEnabled();
  await expect(dbtn("2026-03-07")).toHaveAttribute("aria-label", /First available date$/);
  await expect(dbtn("2026-03-13")).toHaveAttribute("aria-label", /Last available date$/);
  await expect(page().locator('#fixture > div [data-ui-part="previous"]')).toBeDisabled();
  await expect(page().locator('#fixture > div [data-ui-part="next"]')).toBeDisabled();
  // The tighter of the option and the overlay applies: the option bound 2 March is looser than the overlay's 7 March.
  await handleCall((c, o) => c.h.setOverlay(c.build(o)), { ...RANGE, highlight: null, committed: null, min: "2026-02-01", max: null });
  await expect(dbtn("2026-03-03")).toBeEnabled();
  await expect(dbtn("2026-03-01")).toBeDisabled();
  // Availability is replaced while the overlay is set.
  await handleCall((c, o) => c.h.setOverlay(c.build(o)), { ...RANGE, highlight: null, committed: null, blocked: ["2026-03-12"] });
  await expect(dbtn("2026-03-12")).toHaveAttribute("aria-disabled", "true");
  await expect(dtd("2026-03-12")).toHaveAttribute("data-ui-unavailable", "true");
  await handleCall((c) => c.h.setOverlay(null));
  await expect(dbtn("2026-03-12")).not.toHaveAttribute("aria-disabled");
  await handleCall((c) => c.h.destroy());
});

test("CALENDAR-119 externalSelection raises no value request and is validated", async () => {
  await overlayScene();
  await clear();
  await dbtn("2026-03-13").evaluate((el) => el.click());
  await expect.poll(async () => (await log("ui-focus-request")).length).toBe(1);
  expect(await log("ui-value-request", "ui-value-change")).toEqual([]);
  await expect(page().locator("#fixture > div td[aria-selected]")).toHaveCount(0);
  const outcome = await page().evaluate(() => {
    const c = window.__c;
    const root = document.querySelector("#fixture > div");
    const attempt = (fn) => {
      try {
        fn();
        return "ok";
      } catch (error) {
        return error.constructor.name;
      }
    };
    return {
      value: attempt(() => c.h.update({ externalSelection: true, value: "2026-03-12" })),
      mode: attempt(() => c.h.update({ externalSelection: true, selectionMode: "multiple" })),
      switched: attempt(() => c.h.update({ defaultFocusedValue: "2026-03-11" })),
      badOverlay: attempt(() => c.h.setOverlay({ highlight: { start: "x", end: "y" } })),
      badFlag: attempt(() => c.h.update({ externalSelection: "yes" })),
      root: root.getAttribute("data-ui-root"),
    };
  });
  expect(outcome).toMatchObject({ value: "TypeError", mode: "TypeError", switched: "Error", badOverlay: "TypeError", badFlag: "TypeError", root: "calendar" });
  await handleCall((c) => c.h.destroy());
  // Without externalSelection setOverlay is refused.
  await suite.mount(markup().replaceAll("ui-calendar", "div"));
  const refused = await page().evaluate(() => {
    const c = window.__c;
    const root = document.querySelector("#fixture > div");
    const handle = c.lib.attachCalendar(root, { defaultFocusedValue: "2026-03-11" });
    try {
      handle.setOverlay(null);
      return "ok";
    } catch (error) {
      return error.constructor.name;
    } finally {
      handle.destroy();
    }
  });
  expect(refused).toBe("Error");
});
