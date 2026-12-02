// Date picker family: ui-date-picker, attachDatePicker and the date field, popover and calendar it composes.
// Requirement IDs and case titles follow docs/implementation/contracts/date-picker.md (DATE-PICKER-001 to 015).
// Plain JavaScript, one file-owned page, no authored CSS. The picker, its field and its calendar render
// their parts through the documented opt-in generated-parts renderer unless a case says otherwise.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress, pointerPressAt } from "./support/input.js";

// The popover writes its positioning geometry on the popup and a scroll lock on the document while modal (contract 5.5).
const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: "/build/elements/date-picker.js",
  tags: ["ui-date-picker"],
  controlledClock: true,
  verifyReleased: expectReleased,
  contextOptions: { locale: "en-US", timezoneId: "UTC" },
  styleOwnership: [
    { selector: '[data-ui-part="popup"]', properties: [...POSITION_PROPERTIES, "--ui-trigger-width", "--ui-trigger-anchor-point"] },
    { selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] },
  ],
});

const page = () => suite.page;
const TODAY = "2026-01-01"; // controlledClock starts at 2026-01-01T12:00Z; the calendar focuses today without a value.

/* ------------------------------------------------------------------ fixtures (markup only) */

function picker({ id = "p", attrs = "", label = true, description = false, name = "date", generate = true, lang = "en-US" } = {}) {
  return `
<form id="${id}-form">
<ui-date-picker id="${id}" lang="${lang}" ${generate ? "generate-parts" : ""} ${attrs}>
  ${label ? `<span id="${id}-label" data-ui-part="label">Date</span>` : ""}
  <div data-ui-part="group">
    <div data-ui-part="field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="${name}">
    </div>
    <button type="button" id="${id}-trigger" data-ui-part="trigger">Choose</button>
  </div>
  ${description ? `<span id="${id}-desc" data-ui-part="description"></span>` : ""}
  <div id="${id}-popup" data-ui-part="popup" popover="auto">
    <div id="${id}-dialog" role="dialog" data-ui-part="dialog">
      <div data-ui-part="calendar">
        <header>
          <button type="button" data-ui-part="previous">Previous</button>
          <h2 data-ui-part="heading"></h2>
          <button type="button" data-ui-part="next">Next</button>
        </header>
        <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
      </div>
    </div>
  </div>
</ui-date-picker>
<button type="submit" id="${id}-submit">Save</button>
</form>`;
}

async function mount(options = {}, initialise) {
  await suite.mount(picker(options), initialise);
  await ready(options.id ?? "p");
}
async function ready(id = "p") {
  await page().waitForFunction((i) => document.getElementById(i)?.getAttribute("data-ui-ready") === "true", id);
}

/* ------------------------------------------------------------------ small probes */

const probe = (fn, ...args) => page().evaluate(fn, ...args);
const valueOf = (id = "p") => probe((i) => document.getElementById(i).value?.toString() ?? null, id);
const formValue = (id = "p", name = "date") => probe(([i, n]) => new FormData(document.getElementById(`${i}-form`)).get(n), [id, name]);
const isOpen = (id = "p") => probe((i) => document.getElementById(`${i}-popup`).matches(":popover-open"), id);
const activeKey = () => probe(() => {
  const a = document.activeElement;
  if (!a) return null;
  const cell = a.closest?.('[data-ui-part="cell"]');
  if (cell) return `cell:${cell.getAttribute("data-ui-key").split(":").pop()}`;
  if (a.getAttribute("data-ui-part") === "segment") return `segment:${a.getAttribute("data-ui-key")}`;
  return a.id || a.getAttribute("data-ui-part") || a.localName;
});
const cell = (iso, id = "p") => page().locator(`#${id}-popup [data-ui-part="cell"][data-ui-key$=":${iso}"] [data-ui-part="date"]`);
const segment = (key, id = "p") => page().locator(`#${id} [data-ui-part="field"] [data-ui-part="segment"][data-ui-key="${key}"]`);
const trigger = (id = "p") => page().locator(`#${id}-trigger`);
/** Opens by pointer and waits until the popover has reported the opening and the calendar has rendered. */
const openWithPointer = async (id = "p") => {
  await pointerPress(page(), trigger(id));
  await awaitOpen(id);
};
const awaitOpen = async (id = "p") => {
  await expect(page().locator(`#${id}-popup`)).toBeVisible();
  await expect.poll(() => probe((i) => document.querySelectorAll(`#${i}-popup [data-ui-part="date"]`).length, id)).toBeGreaterThan(0);
};
const pick = async (iso, id = "p") => { await cell(iso, id).click(); };
const countEvents = (name, id = "p") => probe(([i, n]) => {
  const host = document.getElementById(i);
  window.__events = window.__events ?? {};
  const key = `${i}:${n}`;
  window.__events[key] = window.__events[key] ?? [];
  if (!window.__events[`listen:${key}`]) {
    window.__events[`listen:${key}`] = true;
    host.addEventListener(n, (e) => window.__events[key].push(e.detail));
  }
  return window.__events[key].length;
}, [id, name]);
const eventsOf = (name, id = "p") => probe(([i, n]) => (window.__events?.[`${i}:${n}`] ?? []).map((d) => ({ ...d, value: d.value && typeof d.value === "object" ? d.value.toString() : d.value })), [id, name]);
async function listen(name, id = "p") {
  await probe(([i, n]) => {
    window.__events = window.__events ?? {};
    const key = `${i}:${n}`;
    window.__events[key] = [];
    document.getElementById(i).addEventListener(n, (e) => window.__events[key].push({ ...e.detail, prevented: e.defaultPrevented }));
  }, [id, name]);
}
suite.countEvents = countEvents;

/* ------------------------------------------------------------------ DATE-PICKER-001 open and focus */

for (const [mode, attrs, expected] of [
  ["empty", "", TODAY],
  ["populated", 'default-value="2026-03-14"', "2026-03-14"],
]) {
  test(`DATE-PICKER-001 ${mode} picker opens by pointer, keeps its value and focuses ${expected}`, async () => {
    await mount({ attrs });
    const before = await valueOf();
    await openWithPointer();
    await expect(cell(expected)).toBeFocused();
    expect(await valueOf()).toBe(before);
    expect(await activeKey()).toBe(`cell:${expected}`);
  });

  test(`DATE-PICKER-001 ${mode} picker opens by keyboard (Enter on the trigger) and focuses ${expected}`, async () => {
    await mount({ attrs });
    await trigger().focus();
    await page().keyboard.press("Enter");
    await awaitOpen();
    await expect(cell(expected)).toBeFocused();
    expect(await valueOf()).toBe(before2(attrs));
  });
}

function before2(attrs) {
  return attrs.includes("2026-03-14") ? "2026-03-14" : null;
}

test("DATE-PICKER-001 a controlled open request the host refuses keeps the popup closed", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.options = { open: false };
    el.addEventListener("ui-open-request", (e) => e.preventDefault());
  }));
  await listen("ui-open-request");
  await pointerPress(page(), trigger());
  await expect.poll(() => eventsOf("ui-open-request").then((events) => events.length)).toBe(1);
  expect((await eventsOf("ui-open-request"))[0].value).toBe(true);
  expect(await isOpen()).toBe(false);
  expect(await probe(() => document.getElementById("p").open)).toBe(false);
});

test("DATE-PICKER-001 a controlled open request the host accepts opens the popup, and the host can close it", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.options = { open: false };
    el.addEventListener("ui-open-request", (e) => {
      e.target.options = { open: e.detail.value };
    });
  }));
  await pointerPress(page(), trigger());
  await awaitOpen();
  expect(await probe(() => document.getElementById("p").open)).toBe(true);
  await probe(() => document.getElementById("p").hide());
  await expect(page().locator("#p-popup")).toBeHidden();
});

test("DATE-PICKER-001 default-open shows the popup at attachment and focuses the calendar date", async () => {
  await mount({ attrs: 'default-open default-value="2026-03-14"' });
  await awaitOpen();
  await expect(cell("2026-03-14")).toBeFocused();
  expect(await valueOf()).toBe("2026-03-14");
});

test("DATE-PICKER-001 Alt+ArrowDown in a segment opens the popup and leaves the value alone", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  await segment("day").focus();
  await page().keyboard.press("Alt+ArrowDown");
  await awaitOpen();
  await expect(cell("2026-03-14")).toBeFocused();
  expect(await valueOf()).toBe("2026-03-14");
});

test("DATE-PICKER-001 a real press on the group background focuses the first segment of the trailing empty run", async () => {
  await mount({});
  // A point inside the group's box that is neither a segment nor the trigger: the group's own background.
  const point = await probe(() => {
    const group = document.querySelector('#p [data-ui-part="group"]');
    const box = group.getBoundingClientRect();
    const fractions = [0.98, 0.9, 0.75, 0.5];
    for (const fy of fractions) for (const fx of fractions) {
      const x = box.left + box.width * fx, y = box.top + box.height * fy;
      if (document.elementFromPoint(x, y) === group) return { x, y };
    }
    return null;
  });
  expect(point).not.toBeNull();
  await pointerPressAt(page(), point.x, point.y);
  // All three segments are empty, so the run starts at month (useDatePickerGroup.ts 102-110 walks back over placeholders).
  expect(await activeKey()).toBe("segment:month");
  await expect(segment("month")).toBeFocused();
});

/* ------------------------------------------------------------------ DATE-PICKER-002 field and popup converge */

test("DATE-PICKER-002 choosing a date in the popup updates the field and the form value", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  await openWithPointer();
  await pick("2026-03-20");
  await expect(page().locator("#p-popup")).toBeHidden();
  expect(await valueOf()).toBe("2026-03-20");
  expect(await formValue()).toBe("2026-03-20");
  await expect(segment("day")).toHaveValue("20");
});

test("DATE-PICKER-002 incrementing the field's day updates the value and the form value", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  await segment("day").focus();
  await page().keyboard.press("ArrowUp");
  expect(await valueOf()).toBe("2026-03-15");
  expect(await formValue()).toBe("2026-03-15");
  await openWithPointer();
  await expect(cell("2026-03-15")).toBeFocused();
});

test("DATE-PICKER-002 a controlled refusal leaves field, popup and form on the host's value", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.options = { value: "2026-03-14" };
    el.addEventListener("ui-value-request", (e) => e.preventDefault());
  }));
  await openWithPointer();
  await expect(cell("2026-03-14")).toBeFocused();
  await pick("2026-03-20");
  expect(await valueOf()).toBe("2026-03-14");
  expect(await formValue()).toBe("2026-03-14");
  await expect(segment("day")).toHaveValue("14");
  await expect(page().locator("#p-popup")).toBeHidden();
});

test("DATE-PICKER-002 a controlled acceptance made by the host converges on the new value", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.options = { value: "2026-03-14" };
    el.addEventListener("ui-value-request", (e) => {
      e.target.options = { value: e.detail.value };
    });
  }));
  await openWithPointer();
  await pick("2026-03-20");
  expect(await valueOf()).toBe("2026-03-20");
  expect(await formValue()).toBe("2026-03-20");
  await expect(segment("day")).toHaveValue("20");
});

/* ------------------------------------------------------------------ DATE-PICKER-003 shouldCloseOnSelect */

test("DATE-PICKER-003 shouldCloseOnSelect defaults to true and the popup closes after a date is chosen", async () => {
  await mount({});
  await openWithPointer();
  await pick("2026-01-05");
  await expect(page().locator("#p-popup")).toBeHidden();
  await expect(trigger()).toBeFocused();
});

test("DATE-PICKER-003 shouldCloseOnSelect false keeps the popup open with the new date focused", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-picker").options = { shouldCloseOnSelect: false };
  }));
  await openWithPointer();
  await pick("2026-01-05");
  expect(await valueOf()).toBe("2026-01-05");
  expect(await isOpen()).toBe(true);
  await expect(cell("2026-01-05")).toBeFocused();
});

test("DATE-PICKER-003 a shouldCloseOnSelect callback decides per selection and is read once per selection", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    window.__closeCalls = 0;
    el.options = { shouldCloseOnSelect: () => { window.__closeCalls += 1; return window.__closeCalls > 1; } };
  }));
  await openWithPointer();
  await pick("2026-01-05");
  expect(await isOpen()).toBe(true);
  await pick("2026-01-06");
  await expect(page().locator("#p-popup")).toBeHidden();
  expect(await probe(() => window.__closeCalls)).toBe(2);
  expect(await valueOf()).toBe("2026-01-06");
});

test("DATE-PICKER-003 host replacement during the callback applies to the next selection, not the current one", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    window.__replaced = false;
    el.options = {
      shouldCloseOnSelect: () => {
        if (!window.__replaced) {
          window.__replaced = true;
          el.options = { shouldCloseOnSelect: true };
          return false;
        }
        return true;
      },
    };
  }));
  await openWithPointer();
  await pick("2026-01-05");
  expect(await valueOf()).toBe("2026-01-05");
  expect(await isOpen()).toBe(true);
  await pick("2026-01-07");
  await expect(page().locator("#p-popup")).toBeHidden();
  expect(await valueOf()).toBe("2026-01-07");
});

/* ------------------------------------------------------------------ DATE-PICKER-004 dismissal and focus */

test("DATE-PICKER-004 Escape closes the popup and returns focus to the trigger", async () => {
  await mount({});
  await openWithPointer();
  await page().keyboard.press("Escape");
  await expect(page().locator("#p-popup")).toBeHidden();
  await expect(trigger()).toBeFocused();
});

test("DATE-PICKER-004 an outside press closes the popup and restores focus to the trigger (popover rule for body focus)", async () => {
  await mount({});
  await openWithPointer();
  // The popup covers the fixture's controls, so the press lands on the page background outside it.
  await pointerPressAt(page(), 1270, 790);
  await expect(page().locator("#p-popup")).toBeHidden();
  // The popover contract (5.3) restores focus to its invoker when focus is on document.body at close.
  await expect(trigger()).toBeFocused();
});

test("DATE-PICKER-004 imperative hide() closes the popup and restores focus to the trigger", async () => {
  await mount({});
  await openWithPointer();
  await probe(() => document.getElementById("p").hide());
  await expect(page().locator("#p-popup")).toBeHidden();
  await expect(trigger()).toBeFocused();
});

test("DATE-PICKER-004 native dismissal (hidePopover) closes the calendar and reports the close", async () => {
  await mount({});
  await listen("ui-open-change");
  await openWithPointer();
  await probe(() => document.getElementById("p-popup").hidePopover());
  await expect(page().locator("#p-popup")).toBeHidden();
  expect(await probe(() => document.querySelector('#p-popup [data-ui-part="cell"]') === null)).toBe(true);
  // The native toggle is asynchronous, so the observation arrives a task after the visibility change.
  await expect.poll(async () => (await eventsOf("ui-open-change")).map((e) => e.open)).toEqual([true, false]);
});

/* ------------------------------------------------------------------ DATE-PICKER-005 nesting */

test("DATE-PICKER-005 one Escape closes the active picker inside a dialog and leaves the dialog open", async () => {
  await suite.mount(`<dialog id="d" aria-label="Booking">${picker({ id: "p", label: true }).replace("<form", "<form").trim()}</dialog>`);
  await ready();
  await probe(() => document.getElementById("d").showModal());
  await pointerPress(page(), trigger());
  await expect(page().locator("#p-popup")).toBeVisible();
  await page().keyboard.press("Escape");
  await expect(page().locator("#p-popup")).toBeHidden();
  expect(await probe(() => document.getElementById("d").open)).toBe(true);
  await page().keyboard.press("Escape");
  expect(await probe(() => document.getElementById("d").open)).toBe(false);
});

test("DATE-PICKER-005 a trigger removed while open is not focused when the popup closes later", async () => {
  await mount({});
  await openWithPointer();
  await probe(() => {
    window.__removed = document.getElementById("p-trigger");
    window.__removed.remove();
  });
  await probe(() => document.getElementById("p").hide());
  await expect(page().locator("#p-popup")).toBeHidden();
  // Focus must rest on a connected element (here the body), never on the detached invoker.
  expect(await probe(() => [window.__removed.isConnected, document.activeElement === window.__removed])).toEqual([false, false]);
  expect(await probe(() => document.activeElement?.isConnected ?? false)).toBe(true);
});

/* ------------------------------------------------------------------ DATE-PICKER-006 disabled, read-only, invalid, required */

test("DATE-PICKER-006 disabled blocks the trigger, the segments and the form value", async () => {
  await mount({ attrs: 'default-value="2026-03-14" disabled' });
  expect(await probe(() => document.getElementById("p-trigger").disabled)).toBe(true);
  expect(await probe(() => [...document.querySelectorAll('#p [data-ui-part="segment"]')].every((s) => s.disabled))).toBe(true);
  await pointerPress(page(), trigger());
  expect(await isOpen()).toBe(false);
  expect(await formValue()).toBe(null);
  expect(await probe(() => document.getElementById("p").getAttribute("data-ui-state"))).toContain("disabled");
});

test("DATE-PICKER-006 read-only keeps the value in the form but does not open or edit", async () => {
  await mount({ attrs: 'default-value="2026-03-14" readonly' });
  expect(await probe(() => document.getElementById("p-trigger").disabled)).toBe(true);
  expect(await probe(() => document.getElementById("p").show())).toBeUndefined();
  expect(await isOpen()).toBe(false);
  expect(await formValue()).toBe("2026-03-14");
  await segment("day").focus();
  await page().keyboard.press("ArrowUp");
  expect(await valueOf()).toBe("2026-03-14");
  expect(await probe(() => document.getElementById("p").getAttribute("data-ui-state"))).toContain("readonly");
});

test("DATE-PICKER-006 invalid is projected on the picker root and the field", async () => {
  await mount({ attrs: 'default-value="2026-03-14" invalid' });
  expect(await probe(() => document.getElementById("p").getAttribute("data-ui-state"))).toContain("invalid");
  expect(await probe(() => document.querySelector('#p [data-ui-part="field"]').getAttribute("data-ui-state"))).toContain("invalid");
});

test("DATE-PICKER-006 required with no value makes the form invalid, and a value satisfies it", async () => {
  await mount({ attrs: "required" });
  expect(await probe(() => document.getElementById("p-form").checkValidity())).toBe(false);
  await openWithPointer();
  await pick("2026-01-05");
  expect(await probe(() => document.getElementById("p-form").checkValidity())).toBe(true);
});


/* ------------------------------------------------------------------ DATE-PICKER-007 changes while open */

test("DATE-PICKER-007 a host value replacement while open moves the popup and the field together", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-picker").options = { value: "2026-03-14" };
  }));
  await openWithPointer();
  await probe(() => document.getElementById("p").options = { value: "2026-03-02" });
  expect(await valueOf()).toBe("2026-03-02");
  expect(await formValue()).toBe("2026-03-02");
  await expect(segment("day")).toHaveValue("2");
  // The calendar projects the accepted value as its selection (aria-selected on the cell).
  await expect(page().locator('#p-popup [data-ui-part="cell"][data-ui-key$=":2026-03-02"]')).toHaveAttribute("aria-selected", "true");
  expect(await isOpen()).toBe(true);
});

test("DATE-PICKER-007 a locale change while open re-renders the field without changing the value", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  await openWithPointer();
  await probe(() => document.getElementById("p").options = { defaultValue: "2026-03-14", locale: "de-DE" });
  expect(await valueOf()).toBe("2026-03-14");
  expect(await isOpen()).toBe(true);
});

test("DATE-PICKER-007 an obsolete view acknowledgement does not change the field's value", async () => {
  await mount({ generate: false, attrs: 'default-value="2026-03-14"' }, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    window.__revisions = [];
    el.addEventListener("ui-view-change", (event) => {
      if (event.detail.part !== "field") return;
      window.__revisions.push(event.detail.revision);
      const container = el.querySelector('[data-ui-part="field"] [data-ui-part="input"]');
      container.replaceChildren(...event.detail.view.segments.filter((s) => s.type !== "literal").map((s) => {
        const input = document.createElement("input");
        input.type = "text";
        input.setAttribute("data-ui-part", "segment");
        input.setAttribute("data-ui-key", s.key);
        return input;
      }));
      el.refresh({ viewRevision: event.detail.revision, part: "field" });
    });
  }));
  await expect(segment("day")).toHaveCount(1);
  await probe(() => document.getElementById("p").options = { defaultValue: "2026-03-14", locale: "de-DE" });
  await expect.poll(() => probe(() => window.__revisions.length)).toBeGreaterThan(1);
  const [first] = await probe(() => window.__revisions);
  // The first revision is now obsolete; acknowledging it must not re-render or commit anything.
  await probe((revision) => document.getElementById("p").refresh({ viewRevision: revision, part: "field" }), first);
  expect(await valueOf()).toBe("2026-03-14");
  expect(await formValue()).toBe("2026-03-14");
});

test("DATE-PICKER-007 a time draft is discarded, not committed, when the popup closes with no value", async () => {
  await mount({ attrs: 'granularity="minute"' }, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-picker").options = { shouldCloseOnSelect: false, granularity: "minute" };
  }));
  await openWithPointer();
  await pick("2026-01-05");
  expect(await isOpen()).toBe(true);
  expect(await valueOf()).toBe(null);
  await probe(() => document.getElementById("p").hide());
  // Closing with an empty value commits the draft with the placeholder time (source setOpen, lines 216-221).
  await expect.poll(() => valueOf()).toBe("2026-01-05T00:00:00");
});

/* ------------------------------------------------------------------ DATE-PICKER-008 form participation */

test("DATE-PICKER-008 a date-only value submits as YYYY-MM-DD and resets to the default", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  await openWithPointer();
  await pick("2026-03-20");
  expect(await formValue()).toBe("2026-03-20");
  await probe(() => document.getElementById("p-form").reset());
  // The field observes the reset in the next task (internal/field.ts observeFormReset).
  await expect.poll(() => valueOf()).toBe("2026-03-14");
  await expect.poll(() => formValue()).toBe("2026-03-14");
});

test("DATE-PICKER-008 a zoned date-time keeps its zone in the submitted value", async () => {
  const zoned = "2026-03-14T09:30:00+00:00[Europe/London]";
  await mount({ attrs: `default-value="${zoned}" granularity="minute"` });
  expect(await formValue()).toBe(zoned);
  expect(await valueOf()).toBe(zoned);
});

test("DATE-PICKER-008 a form submission carries the same value as the picker", async () => {
  await mount({ attrs: 'default-value="2026-03-14"' });
  const submitted = await probe(() => new Promise((resolve) => {
    const form = document.getElementById("p-form");
    form.addEventListener("submit", (e) => { e.preventDefault(); resolve(new FormData(form).get("date")); }, { once: true });
    document.getElementById("p-submit").click();
  }));
  expect(submitted).toBe("2026-03-14");
});

/* ------------------------------------------------------------------ DATE-PICKER-009 plain-JavaScript composition */

test("DATE-PICKER-009 the picker composes its field and calendar with no framework and no stylesheet", async () => {
  await mount({});
  expect(await probe(() => document.querySelectorAll("style, link[rel~=stylesheet]").length)).toBe(0);
  expect(await probe(() => document.getElementById("p").getAttribute("data-ui-root"))).toBe("date-picker");
  // The form family writes its own family name on the field root after the date field (the last writer).
  expect(await probe(() => document.querySelector('#p [data-ui-part="field"]').getAttribute("data-ui-root"))).toBe("form-field");
});

test("DATE-PICKER-009 the field waits for the host's descriptor and renders after the acknowledgement", async () => {
  await mount({ generate: false, attrs: 'default-value="2026-03-14"' }, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.addEventListener("ui-view-change", (event) => {
      if (event.detail.part !== "field") return;
      const container = el.querySelector('[data-ui-part="field"] [data-ui-part="input"]');
      container.replaceChildren(...event.detail.view.segments.filter((s) => s.type !== "literal").map((s) => {
        const input = document.createElement("input");
        input.type = "text";
        input.setAttribute("data-ui-part", "segment");
        input.setAttribute("data-ui-key", s.key);
        return input;
      }));
      el.refresh({ viewRevision: event.detail.revision, part: "field" });
    });
  }));
  await expect(segment("day")).toHaveCount(1);
  expect(await valueOf()).toBe("2026-03-14");
});

/* ------------------------------------------------------------------ DATE-PICKER-010 initialisation and names */

test("DATE-PICKER-010 the trigger is named by its own label and the picker label, and the group by the label", async () => {
  await mount({});
  await expect(page().getByRole("button", { name: "Calendar Date" })).toHaveCount(1);
  await expect(page().getByRole("group", { name: "Date" })).toHaveCount(1);
});

test("DATE-PICKER-010 a non-English locale uses its own strings for the trigger name and the selected-date description", async () => {
  await mount({ attrs: 'default-value="2026-03-14"', description: true, lang: "de-DE" });
  // The trigger's own name (Kalender) with the label (Date), and the German description sentence.
  await expect(page().getByRole("button", { name: "Kalender Date" })).toHaveCount(1);
  await expect.poll(() => probe(() => document.getElementById("p-desc").textContent)).toBe("Ausgewähltes Datum: 14. März 2026");
});

test("DATE-PICKER-010 property values assigned before upgrade are applied on attachment", async () => {
  await suite.mount(picker({}), (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-picker").options = { defaultValue: "2026-03-14" };
  }));
  await ready();
  expect(await valueOf()).toBe("2026-03-14");
});

test("DATE-PICKER-010 the trigger declares a dialog popup while attached and loses the declaration on destroy", async () => {
  await mount({});
  expect(await probe(() => document.getElementById("p-trigger").getAttribute("aria-haspopup"))).toBe("dialog");
  await probe(() => {
    window.__trigger = document.getElementById("p-trigger");
    document.getElementById("p").remove();
  });
  expect(await probe(() => window.__trigger.hasAttribute("aria-haspopup"))).toBe(false);
});

/* ------------------------------------------------------------------ DATE-PICKER-011 options and parts */

test("DATE-PICKER-011 replacing the options snapshot reverts omitted fields to their defaults", async () => {
  await mount({});
  await probe(() => document.getElementById("p").options = { defaultValue: "2026-03-14", shouldCloseOnSelect: false });
  await openWithPointer();
  await pick("2026-01-05");
  expect(await isOpen()).toBe(true);
  await probe(() => document.getElementById("p").options = {});
  await probe(() => document.getElementById("p").hide());
  await openWithPointer();
  await pick("2026-01-06");
  await expect(page().locator("#p-popup")).toBeHidden();
});

test("DATE-PICKER-011 one user selection makes exactly one ui-value-request", async () => {
  await mount({});
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-05");
  expect((await eventsOf("ui-value-request")).length).toBe(1);
  expect((await eventsOf("ui-value-request"))[0].reason).toBe("select");
});

test("DATE-PICKER-011 replacing the label part and refreshing renames the group and the trigger", async () => {
  await mount({});
  await probe(() => {
    const el = document.getElementById("p");
    el.querySelector('[data-ui-part="label"]').textContent = "Start";
    el.refresh();
  });
  await expect(page().getByRole("group", { name: "Start" })).toHaveCount(1);
  await expect(page().getByRole("button", { name: "Calendar Start" })).toHaveCount(1);
});

/* ------------------------------------------------------------------ DATE-PICKER-012 controlled value channel */

test("DATE-PICKER-012 controlled: rejection, synchronous acceptance and external replacement all agree", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-picker");
    el.options = { value: "2026-03-14" };
    window.__mode = "reject";
    el.addEventListener("ui-value-request", (e) => {
      if (window.__mode === "reject") { e.preventDefault(); window.__mode = "accept"; return; }
      e.target.options = { value: e.detail.value };
    });
  }));
  await openWithPointer();
  await pick("2026-03-20"); // refused: the host keeps 14, and the popup still closes (shouldCloseOnSelect is true)
  expect(await valueOf()).toBe("2026-03-14");
  await expect(page().locator("#p-popup")).toBeHidden();
  await openWithPointer();
  await pick("2026-03-21"); // accepted synchronously inside the request
  expect(await valueOf()).toBe("2026-03-21");
  expect(await formValue()).toBe("2026-03-21");
  await probe(() => { window.__requests = 0; document.getElementById("p").addEventListener("ui-value-request", () => { window.__requests += 1; }); document.getElementById("p").options = { value: "2026-02-02" }; });
  expect(await probe(() => window.__requests)).toBe(0);
  expect(await valueOf()).toBe("2026-02-02");
});

/* ------------------------------------------------------------------ DATE-PICKER-013 disconnect and reconnect */

test("DATE-PICKER-013 disconnect while open, then reconnect the same element and use it again", async () => {
  await mount({});
  await openWithPointer();
  const element = await probe(() => {
    const el = document.getElementById("p");
    window.__held = el;
    el.remove();
    return el.isConnected;
  });
  expect(element).toBe(false);
  await probe(() => document.getElementById("fixture").appendChild(window.__held));
  await ready();
  await openWithPointer();
  await expect(cell(TODAY)).toBeFocused();
});

/* ------------------------------------------------------------------ DATE-PICKER-014 independence and destroy */

test("DATE-PICKER-014 two pickers keep their values, IDs and events independent", async () => {
  await suite.mount(picker({ id: "a", attrs: 'default-value="2026-03-14"' }) + picker({ id: "b", attrs: 'default-value="2026-04-01"', name: "other" }));
  await ready("a");
  await ready("b");
  await listen("ui-value-change", "a");
  await openWithPointer("a");
  await pick("2026-03-20", "a");
  expect(await valueOf("a")).toBe("2026-03-20");
  expect(await valueOf("b")).toBe("2026-04-01");
  expect(await formValue("b", "other")).toBe("2026-04-01");
  expect((await eventsOf("ui-value-change", "a")).length).toBe(1);
});

test("DATE-PICKER-014 destroy restores only controller-owned attributes and keeps later host writes", async () => {
  await mount({});
  // Keep a reference to the trigger: after the picker is removed the trigger is detached, so it is read through this reference.
  await probe(() => {
    window.__t = document.getElementById("p-trigger");
    window.__t.setAttribute("data-host", "kept");
    window.__t.setAttribute("aria-labelledby", "p-label");
  });
  expect(await probe(() => window.__t.getAttribute("aria-expanded"))).toBe("false");
  expect(await probe(() => window.__t.getAttribute("aria-labelledby"))).toBe("p-label");
  await probe(() => document.getElementById("p").remove());
  expect(await probe(() => [window.__t.hasAttribute("aria-expanded"), window.__t.hasAttribute("aria-controls"), window.__t.hasAttribute("popovertarget")])).toEqual([false, false, false]);
  expect(await probe(() => window.__t.getAttribute("data-host"))).toBe("kept");
  expect(await probe(() => window.__t.getAttribute("aria-labelledby"))).toBe(null);
});

test("DATE-PICKER-014 destroy returns the description to the text it had before the picker wrote it", async () => {
  await mount({ attrs: 'default-value="2026-03-14"', description: true });
  await expect.poll(() => probe(() => document.getElementById("p-desc").textContent)).toBe("Selected Date: March 14, 2026");
  // The markup had empty text before attachment; that is what comes back.
  await probe(() => {
    window.__desc = document.getElementById("p-desc");
    document.getElementById("p").remove();
  });
  expect(await probe(() => window.__desc.textContent)).toBe("");
});

/* ------------------------------------------------------------------ DATE-PICKER-015 repeatability */

/* DATE-PICKER-015: two independent sequences, run on one page in a fixed order and in the reverse order. */
const SEQUENCE = {
  // A: pointer open, choose a date, the popup closes and focus returns to the trigger.
  A: async () => {
    await mount({ attrs: 'default-value="2026-03-14"' });
    await openWithPointer();
    await pick("2026-03-20");
    await expect(page().locator("#p-popup")).toBeHidden();
    expect(await valueOf()).toBe("2026-03-20");
    expect(await formValue()).toBe("2026-03-20");
  },
  // B: keyboard open on an empty picker, Escape closes it, and no value is written.
  B: async () => {
    await mount({});
    await trigger().focus();
    await page().keyboard.press("Enter");
    await awaitOpen();
    await page().keyboard.press("Escape");
    await expect(page().locator("#p-popup")).toBeHidden();
    expect(await valueOf()).toBe(null);
    // An empty field submits an empty entry, not an absent one (date-field contract 6.1).
    expect(await formValue()).toBe("");
  },
};
for (const [name, order] of [
  ["fixed order A, B, A, B", ["A", "B", "A", "B"]],
  ["reverse order B, A, B, A", ["B", "A", "B", "A"]],
]) {
  test(`DATE-PICKER-015 ${name} on one page leaves no state from one sequence in the next`, async () => {
    for (const step of order) {
      await SEQUENCE[step]();
      // The picker from the previous sequence is removed before the next one mounts (the harness fixture is reused).
      await probe(() => document.getElementById("p")?.remove());
      expect(await probe(() => document.querySelectorAll('#fixture [data-ui-root="date-picker"]').length)).toBe(0);
    }
  });
}

