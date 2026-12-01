// Date range picker family: ui-date-range-picker, attachDateRangePicker, and the two date fields, popover and range calendar it composes.
// Requirement IDs and case titles follow docs/implementation/contracts/date-range-picker.md (DATE-RANGE-PICKER-001 to 015).
// Plain JavaScript, one file-owned page, no authored CSS. The picker, its fields and its calendar render their parts through
// the opt-in generated-parts renderer unless a case says otherwise.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

// The popover writes its positioning geometry on the popup and a scroll lock on the document while modal (contract 5.5).
const POSITION_PROPERTIES = [
  "position", "top", "right", "bottom", "left",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "max-width", "max-height", "overflow-x", "overflow-y", "position-area",
];

const suite = componentFile(test, {
  entry: "/build/elements/date-range-picker.js",
  tags: ["ui-date-range-picker"],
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

function picker({
  id = "r",
  attrs = "",
  label = true,
  description = false,
  generate = true,
  lang = "en-US",
  startName = "start",
  endName = "end",
  startForm = "",
  wrapInForm = true,
} = {}) {
  const body = `
<ui-date-range-picker id="${id}" lang="${lang}" ${generate ? "generate-parts" : ""} ${attrs}>
  ${label ? `<span id="${id}-label" data-ui-part="label">Travel dates</span>` : ""}
  <div data-ui-part="group">
    <div data-ui-part="start-field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="${startName}" ${startForm ? `form="${startForm}"` : ""}>
    </div>
    <div data-ui-part="end-field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="${endName}">
    </div>
    <button type="button" id="${id}-trigger" data-ui-part="trigger">Choose</button>
  </div>
  ${description ? `<span id="${id}-desc" data-ui-part="description"></span>` : ""}
  <div id="${id}-popup" data-ui-part="popup" popover="auto">
    <div id="${id}-dialog" role="dialog" data-ui-part="dialog">
      <ui-range-calendar data-ui-part="calendar" lang="${lang}">
        <header>
          <button type="button" data-ui-part="previous">Previous</button>
          <h2 data-ui-part="heading"></h2>
          <button type="button" data-ui-part="next">Next</button>
        </header>
        <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
      </ui-range-calendar>
    </div>
  </div>
</ui-date-range-picker>`;
  return wrapInForm ? `<form id="${id}-form">${body}<button type="submit" id="${id}-submit">Save</button></form>` : body;
}

async function mount(options = {}, initialise) {
  await suite.mount(picker(options), initialise);
  await ready(options.id ?? "r");
}
async function ready(id = "r") {
  await page().waitForFunction((i) => document.getElementById(i)?.getAttribute("data-ui-ready") === "true", id);
}

/* ------------------------------------------------------------------ small probes */

const probe = (fn, ...args) => page().evaluate(fn, ...args);
/** The accepted range as ISO strings, or null. */
const rangeOf = (id = "r") =>
  probe((i) => {
    const v = document.getElementById(i).value;
    return v ? { start: v.start.toString(), end: v.end.toString() } : null;
  }, id);
/** The two carriers as the form submits them: a name's value, or null when it is not submitted. */
const formValues = (id = "r", names = ["start", "end"]) =>
  probe(([i, n]) => {
    const data = new FormData(document.getElementById(`${i}-form`));
    return n.map((name) => data.get(name));
  }, [id, names]);
const isOpen = (id = "r") => probe((i) => document.getElementById(`${i}-popup`).matches(":popover-open"), id);
const activeKey = () =>
  probe(() => {
    const a = document.activeElement;
    if (!a) return null;
    const cell = a.closest?.('[data-ui-part="cell"]');
    if (cell) return `cell:${cell.getAttribute("data-ui-key").split(":").pop()}`;
    if (a.getAttribute("data-ui-part") === "segment") return `segment:${a.closest("[data-ui-part$='-field']")?.getAttribute("data-ui-part")}:${a.getAttribute("data-ui-key")}`;
    return a.id || a.getAttribute("data-ui-part") || a.localName;
  });
const cell = (iso, id = "r") => page().locator(`#${id}-popup [data-ui-part="cell"][data-ui-key$=":${iso}"] [data-ui-part="date"]`);
const segment = (part, key, id = "r") => page().locator(`#${id} [data-ui-part="${part}-field"] [data-ui-part="segment"][data-ui-key="${key}"]`);
const trigger = (id = "r") => page().locator(`#${id}-trigger`);
const press = (key) => page().keyboard.press(key);
/** Opens by pointer and waits until the popover has reported the opening and the calendar has rendered. */
const openWithPointer = async (id = "r") => {
  await pointerPress(page(), trigger(id));
  await awaitOpen(id);
};
const awaitOpen = async (id = "r") => {
  await expect(page().locator(`#${id}-popup`)).toBeVisible();
  await expect.poll(() => probe((i) => document.querySelectorAll(`#${i}-popup [data-ui-part="date"]`).length, id)).toBeGreaterThan(0);
};
/** A real pointer click on a calendar date. */
const pick = (iso, id = "r") => pointerPress(page(), cell(iso, id));
/** Types a date into one endpoint field by keyboard (month, day, year digits), focusing the month segment first. */
async function typeEndpoint(part, iso, id = "r") {
  const [y, m, d] = iso.split("-");
  await segment(part, "month", id).focus();
  for (const ch of `${m}${d}${y}`) await press(ch);
}
async function listen(name, id = "r") {
  await probe(([i, n]) => {
    window.__ev = window.__ev ?? {};
    const key = `${i}:${n}`;
    window.__ev[key] = [];
    document.getElementById(i).addEventListener(n, (e) => {
      const d = e.detail ?? {};
      window.__ev[key].push({
        reason: d.reason ?? null,
        iso: d.iso ?? null,
        open: d.open ?? null,
        value: d.value ? { start: d.value.start.toString(), end: d.value.end.toString() } : d.value ?? null,
        prevented: e.defaultPrevented,
      });
    });
  }, [id, name]);
}
const eventsOf = (name, id = "r") => probe(([i, n]) => window.__ev?.[`${i}:${n}`] ?? [], [id, name]);
const requestCount = (id = "r") => eventsOf("ui-value-request", id).then((events) => events.length);

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-001 edit both endpoints and select via the calendar */

test("DATE-RANGE-PICKER-001 pointer selection of a start then an end date commits one range that both carriers submit", async () => {
  await mount({});
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  expect(await rangeOf()).toBeNull();
  await pick("2026-01-20");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await formValues()).toEqual(["2026-01-14", "2026-01-20"]);
  expect(await requestCount()).toBe(1);
  expect((await eventsOf("ui-value-request"))[0].reason).toBe("pointer");
  expect(await isOpen()).toBe(false);
});

for (const [order, starts] of [
  ["start first", ["start", "end"]],
  ["end first", ["end", "start"]],
]) {
  test(`DATE-RANGE-PICKER-001 typed endpoints in ${order} commit the range once both are complete`, async () => {
    await mount({});
    await listen("ui-value-request");
    const dates = { start: "2026-01-14", end: "2026-01-20" };
    await typeEndpoint(starts[0], dates[starts[0]]);
    expect(await rangeOf()).toBeNull();
    expect(await requestCount()).toBe(0);
    await typeEndpoint(starts[1], dates[starts[1]]);
    expect(await rangeOf()).toEqual(dates);
    expect(await formValues()).toEqual(["2026-01-14", "2026-01-20"]);
    // The date field commits each committable buffer, so each year digit is a complete candidate: four requests, the last one final.
    expect(await requestCount()).toBe(4);
    const requests = await eventsOf("ui-value-request");
    expect(requests.map((e) => e.reason)).toEqual(["input", "input", "input", "input"]);
    expect(requests.at(-1).iso).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  });
}

test("DATE-RANGE-PICKER-001 a typed end after a calendar selection replaces the accepted end and keeps the start", async () => {
  await mount({});
  await openWithPointer();
  await pick("2026-01-10");
  await pick("2026-01-12");
  expect(await rangeOf()).toEqual({ start: "2026-01-10", end: "2026-01-12" });
  await press("Escape");
  await expect.poll(() => isOpen()).toBe(false);
  await typeEndpoint("end", "2026-01-25");
  expect(await rangeOf()).toEqual({ start: "2026-01-10", end: "2026-01-25" });
  expect(await formValues()).toEqual(["2026-01-10", "2026-01-25"]);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-002 empty, partial, reversed, equal and rejected ranges */

test("DATE-RANGE-PICKER-002 an empty picker has no range and submits two empty values", async () => {
  await mount({});
  expect(await rangeOf()).toBeNull();
  expect(await formValues()).toEqual(["", ""]);
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-ready"))).toBe("true");
});

test("DATE-RANGE-PICKER-002 a partial range keeps one endpoint, submits only that endpoint and makes no request", async () => {
  await mount({});
  await listen("ui-value-request");
  await typeEndpoint("start", "2026-01-14");
  expect(await rangeOf()).toBeNull();
  expect(await formValues()).toEqual(["2026-01-14", ""]);
  expect(await requestCount()).toBe(0);
});

test("DATE-RANGE-PICKER-002 a reversed range is accepted as given, reported invalid on both endpoints and submitted as given", async () => {
  await mount({});
  await listen("ui-value-request");
  await typeEndpoint("start", "2026-01-20");
  await typeEndpoint("end", "2026-01-14");
  expect(await rangeOf()).toEqual({ start: "2026-01-20", end: "2026-01-14" });
  expect(await formValues()).toEqual(["2026-01-20", "2026-01-14"]);
  expect(await probe(() => document.getElementById("r").hasAttribute("data-ui-state") && document.getElementById("r").getAttribute("data-ui-state").split(" ").includes("invalid"))).toBe(true);
  expect(await probe(() => ["start-field", "end-field"].map((p) => document.querySelector(`#r [data-ui-part="${p}"]`).getAttribute("data-ui-state").split(" ").includes("invalid")))).toEqual([true, true]);
});

test("DATE-RANGE-PICKER-002 an equal-endpoint range is valid and is one day long", async () => {
  await mount({});
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-14");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-14" });
  expect(await formValues()).toEqual(["2026-01-14", "2026-01-14"]);
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-state") ?? "")).not.toContain("invalid");
});

test("DATE-RANGE-PICKER-002 a range the host refuses leaves the accepted value, the fields and the submission unchanged", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").addEventListener("ui-value-request", (event) => event.preventDefault());
  }));
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await rangeOf()).toBeNull();
  expect(await formValues()).toEqual(["", ""]);
  await press("Escape");
  await expect.poll(() => isOpen()).toBe(false);
  expect(await probe(() => document.querySelector('#r [data-ui-part="start-field"] [data-ui-part="segment"][data-ui-key="month"]')?.value ?? "")).toBe("");
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-003 non-contiguous ranges and availability */

test("DATE-RANGE-PICKER-003 a range that spans an unavailable date is refused when non-contiguous ranges are not allowed", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = {
      allowsNonContiguousRanges: false,
      isDateUnavailable: (date) => date.toString() === "2026-01-16",
    };
  }));
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-18");
  expect(await rangeOf()).toBeNull();
  expect(await requestCount()).toBe(0);
});

test("DATE-RANGE-PICKER-003 the same range is accepted when non-contiguous ranges are allowed", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = {
      allowsNonContiguousRanges: true,
      isDateUnavailable: (date) => date.toString() === "2026-01-16",
    };
  }));
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-18");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-18" });
  expect(await requestCount()).toBe(1);
});

test("DATE-RANGE-PICKER-003 the availability function receives no anchor at rest and the chosen start while choosing the end", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    window.__anchors = [];
    root.querySelector("ui-date-range-picker").options = {
      isDateUnavailable: (date, anchor) => {
        window.__anchors.push(`${date.toString()}|${anchor ? anchor.toString() : "null"}`);
        return false;
      },
    };
  }));
  await openWithPointer();
  expect(await probe(() => window.__anchors.some((entry) => entry.endsWith("|null")))).toBe(true);
  await pick("2026-01-14");
  await expect.poll(() => probe(() => window.__anchors.some((entry) => entry.endsWith("|2026-01-14")))).toBe(true);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-004 child commit behaviour and close */

for (const behaviour of ["select", "clear", "reset"]) {
  test(`DATE-RANGE-PICKER-004 closing with Escape mid-selection under commitBehavior ${behaviour} commits nothing and raises no request`, async () => {
    await mount({}, (fixture) => fixture.evaluate((root, policy) => {
      root.querySelector("ui-date-range-picker").options = { calendarCommitBehavior: policy };
    }, behaviour));
    await listen("ui-value-request");
    await openWithPointer();
    await pick("2026-01-14");
    await press("Escape");
    await expect.poll(() => isOpen()).toBe(false);
    expect(await rangeOf()).toBeNull();
    expect(await requestCount()).toBe(0);
  });
}

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-005 shouldCloseOnSelect */

test("DATE-RANGE-PICKER-005 a complete range closes the popup by default", async () => {
  await mount({});
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  await expect.poll(() => isOpen()).toBe(false);
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
});

test("DATE-RANGE-PICKER-005 shouldCloseOnSelect false keeps the popup open after a complete range is accepted", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { shouldCloseOnSelect: false };
  }));
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await isOpen()).toBe(true);
});

test("DATE-RANGE-PICKER-005 a callback is read once per selection and decides each close", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    window.__reads = 0;
    root.querySelector("ui-date-range-picker").options = {
      shouldCloseOnSelect: () => {
        window.__reads += 1;
        return window.__reads > 1;
      },
    };
  }));
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await probe(() => window.__reads)).toBe(1);
  expect(await isOpen()).toBe(true);
  await pick("2026-01-21");
  await pick("2026-01-25");
  expect(await probe(() => window.__reads)).toBe(2);
  await expect.poll(() => isOpen()).toBe(false);
  expect(await rangeOf()).toEqual({ start: "2026-01-21", end: "2026-01-25" });
});

test("DATE-RANGE-PICKER-005 a time-granular draft with no time commits with the placeholder times when the popup closes, once", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { granularity: "minute", shouldCloseOnSelect: false };
  }));
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await rangeOf()).toBeNull();
  expect(await requestCount()).toBe(0);
  await press("Escape");
  await expect.poll(() => isOpen()).toBe(false);
  // The draft commits when the popover reports the close (a later task than the hide), so poll for it.
  await expect.poll(() => rangeOf()).not.toBeNull();
  const range = await rangeOf();
  expect(range.start.startsWith("2026-01-14T00:00")).toBe(true);
  expect(range.end.startsWith("2026-01-20T00:00")).toBe(true);
  expect((await eventsOf("ui-value-request")).map((e) => e.reason)).toEqual(["close"]);
  // Focus returns to the trigger; restoring focus must not commit anything else.
  await expect.poll(() => probe(() => document.activeElement?.id)).toBe("r-trigger");
  expect((await eventsOf("ui-value-request")).length).toBe(1);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-006 controlled range and locale replaced during editing */

test("DATE-RANGE-PICKER-006 a host range replaced while the start field is mid-edit wins and the typed digits are discarded", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { value: { start: "2026-01-01", end: "2026-01-05" } };
  }));
  await segment("start", "month").focus();
  await press("1");
  await probe(() => {
    document.getElementById("r").options = { value: { start: "2026-04-10", end: "2026-04-12" } };
  });
  expect(await rangeOf()).toEqual({ start: "2026-04-10", end: "2026-04-12" });
  expect(await formValues()).toEqual(["2026-04-10", "2026-04-12"]);
  expect(await probe(() => document.querySelector('#r [data-ui-part="start-field"] [data-ui-part="segment"][data-ui-key="month"]').value)).toBe("4");
});

test("DATE-RANGE-PICKER-006 a locale change while the calendar is choosing keeps the anchor and the calendar's heading follows", async () => {
  await mount({});
  await openWithPointer();
  await pick("2026-01-14");
  await probe(() => {
    document.getElementById("r").options = { locale: "de-DE" };
  });
  await expect.poll(() => probe(() => document.querySelector("#r-popup [data-ui-part=heading]").textContent)).toContain("Januar");
  expect(await rangeOf()).toBeNull();
  await pick("2026-01-20");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-007 names, external form, disabled, read-only, required, reset */

test("DATE-RANGE-PICKER-007 the start and end carriers submit under their own names and not under a shared name", async () => {
  await mount({ startName: "check_in", endName: "check_out" });
  await typeEndpoint("start", "2026-01-14");
  await typeEndpoint("end", "2026-01-20");
  expect(await formValues("r", ["check_in", "check_out"])).toEqual(["2026-01-14", "2026-01-20"]);
  expect(await probe(() => new FormData(document.getElementById("r-form")).has("start"))).toBe(false);
});

test("DATE-RANGE-PICKER-007 a carrier associated with a form elsewhere on the page submits through that form", async () => {
  await mount({ startForm: "external", wrapInForm: true }, (fixture) => fixture.evaluate((root) => {
    const ext = document.createElement("form");
    ext.id = "external";
    root.appendChild(ext);
  }));
  await typeEndpoint("start", "2026-01-14");
  expect(await probe(() => new FormData(document.getElementById("external")).get("start"))).toBe("2026-01-14");
});

test("DATE-RANGE-PICKER-007 disabled blocks the trigger, the fields and the submission", async () => {
  await mount({ attrs: "disabled" }, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { value: { start: "2026-01-14", end: "2026-01-20" }, disabled: true };
  }));
  expect(await trigger().isDisabled()).toBe(true);
  await pointerPress(page(), trigger()).catch(() => undefined);
  expect(await isOpen()).toBe(false);
  expect(await probe(() => document.querySelector('#r [data-ui-part="start-field"] > [data-ui-part="value"]').disabled)).toBe(true);
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-state")?.split(" ").includes("disabled"))).toBe(true);
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
});

test("DATE-RANGE-PICKER-007 read-only keeps the range, blocks opening and does not disable the carriers", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { value: { start: "2026-01-14", end: "2026-01-20" }, readOnly: true };
  }));
  expect(await trigger().isDisabled()).toBe(true);
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-state")?.split(" ").includes("readonly"))).toBe(true);
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await formValues()).toEqual(["2026-01-14", "2026-01-20"]);
});

test("DATE-RANGE-PICKER-007 required blocks submission while the range is empty and allows it once both ends are set", async () => {
  await mount({ attrs: "required" });
  const submit = () => probe(() => {
    const form = document.getElementById("r-form");
    let submitted = 0;
    form.addEventListener("submit", (event) => { event.preventDefault(); submitted += 1; });
    form.requestSubmit();
    return { submitted, valid: form.checkValidity() };
  });
  expect(await submit()).toEqual({ submitted: 0, valid: false });
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await submit()).toEqual({ submitted: 1, valid: true });
});

test("DATE-RANGE-PICKER-007 form reset proposes the picker's default range again", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { defaultValue: { start: "2026-01-01", end: "2026-01-05" } };
  }));
  expect(await rangeOf()).toEqual({ start: "2026-01-01", end: "2026-01-05" });
  await typeEndpoint("start", "2026-01-10");
  expect(await rangeOf()).toEqual({ start: "2026-01-10", end: "2026-01-05" });
  await probe(() => document.getElementById("r-form").reset());
  await expect.poll(() => rangeOf()).toEqual({ start: "2026-01-01", end: "2026-01-05" });
  expect(await formValues()).toEqual(["2026-01-01", "2026-01-05"]);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-008 nested overlay, dismissal and Escape ownership */

test("DATE-RANGE-PICKER-008 Escape in a native dialog closes only the popup and leaves the dialog open", async () => {
  await mount({ wrapInForm: false });
  await probe(() => {
    const dialog = document.createElement("dialog");
    dialog.id = "host-dialog";
    const picker = document.getElementById("r");
    picker.before(dialog);
    dialog.appendChild(picker);
    dialog.showModal();
  });
  await openWithPointer();
  await press("Escape");
  await expect.poll(() => isOpen()).toBe(false);
  expect(await probe(() => document.getElementById("host-dialog").open)).toBe(true);
});

for (const cause of ["escape", "hide-command"]) {
  test(`DATE-RANGE-PICKER-008 dismissal by ${cause} restores focus to the trigger`, async () => {
    await mount({});
    await openWithPointer();
    await pick("2026-01-14");
    if (cause === "escape") await press("Escape");
    else await probe(() => document.getElementById("r").hide());
    await expect.poll(() => isOpen()).toBe(false);
    await expect.poll(() => probe(() => document.activeElement?.id)).toBe("r-trigger");
  });
}

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-009 plain-JavaScript composition */

test("DATE-RANGE-PICKER-009 the picker composes its fields and calendar with no stylesheet", async () => {
  await mount({});
  expect(await probe(() => document.querySelectorAll("style, link[rel~=stylesheet]").length)).toBe(0);
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-root"))).toBe("date-range-picker");
});

test("DATE-RANGE-PICKER-009 each endpoint field renders only after the host acknowledges its own descriptor", async () => {
  await mount({ generate: false, attrs: 'default-value=""' }, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-range-picker");
    el.options = { defaultValue: { start: "2026-01-14", end: "2026-01-20" } };
    el.addEventListener("ui-view-change", (event) => {
      if (event.detail.part !== "start" && event.detail.part !== "end") return;
      const container = el.querySelector(`[data-ui-part="${event.detail.part}-field"] [data-ui-part="input"]`);
      container.replaceChildren(...event.detail.view.segments.filter((s) => s.type !== "literal").map((s) => {
        const input = document.createElement("input");
        input.type = "text";
        input.setAttribute("data-ui-part", "segment");
        input.setAttribute("data-ui-key", s.key);
        return input;
      }));
      el.refresh({ viewRevision: event.detail.revision, part: event.detail.part });
    });
  }));
  for (const part of ["start", "end"]) {
    await expect.poll(() => probe((p) => document.querySelectorAll(`#r [data-ui-part="${p}-field"] [data-ui-part="segment"]`).length, part)).toBeGreaterThan(0);
  }
  expect(await probe(() => document.querySelector('#r [data-ui-part="start-field"] [data-ui-part="segment"][data-ui-key="month"]').value)).toBe("1");
  expect(await probe(() => document.querySelector('#r [data-ui-part="end-field"] [data-ui-part="segment"][data-ui-key="day"]').value)).toBe("20");
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-010 accessible names, relationships and readiness */

test("DATE-RANGE-PICKER-010 the trigger, the group and the endpoints have their source names and the description follows the range", async () => {
  await mount({ description: true });
  expect(await probe(() => document.querySelector("#r-trigger").getAttribute("aria-label"))).toBe("Calendar");
  expect(await probe(() => document.querySelector("#r-trigger").getAttribute("aria-labelledby"))).toBe(
    (await probe(() => `${document.querySelector("#r-trigger").id} r-label`)),
  );
  expect(await probe(() => document.querySelector("#r [data-ui-part=group]").getAttribute("role"))).toBe("group");
  expect(await probe(() => document.querySelector("#r [data-ui-part=group]").getAttribute("aria-labelledby"))).toBe("r-label");
  expect(await probe(() => document.querySelector('#r [data-ui-part="start-field"]').getAttribute("aria-label"))).toBe("Start Date");
  expect(await probe(() => document.querySelector('#r [data-ui-part="end-field"]').getAttribute("aria-label"))).toBe("End Date");
  expect(await probe(() => document.getElementById("r-desc").textContent)).toBe("");
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await probe(() => document.getElementById("r-desc").textContent)).toBe("Selected Range: January 14 to 20, 2026");
  expect(await probe(() => document.querySelector("#r [data-ui-part=group]").getAttribute("aria-describedby"))).toBe("r-desc");
});

test("DATE-RANGE-PICKER-010 the German locale names the trigger and writes the German range sentence", async () => {
  await mount({ lang: "de-DE", description: true }, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { value: { start: "2026-01-14", end: "2026-01-20" } };
  }));
  expect(await probe(() => document.querySelector("#r-trigger").getAttribute("aria-labelledby").startsWith("r-trigger"))).toBe(true);
  expect(await probe(() => document.querySelector("#r-trigger").getAttribute("aria-label"))).toBe("Kalender");
  // The source splits formatRangeToParts output at the last shared literal before the end date (useDateRangePickerState.ts 341-362).
  expect(await probe(() => document.getElementById("r-desc").textContent)).toBe("Ausgewählter Bereich: 14 bis 20. Januar 2026");
});

test("DATE-RANGE-PICKER-010 options assigned before the first connection are applied when the element attaches", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-range-picker");
    el.options = { value: { start: "2026-01-14", end: "2026-01-20" } };
  }));
  expect(await rangeOf()).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await probe(() => document.getElementById("r").getAttribute("data-ui-ready"))).toBe("true");
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-011 options snapshot, refresh and one request per action */

test("DATE-RANGE-PICKER-011 replacing the snapshot reverts omitted fields to their defaults", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    root.querySelector("ui-date-range-picker").options = { shouldCloseOnSelect: false };
  }));
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await isOpen()).toBe(true);
  await probe(() => {
    document.getElementById("r").options = {};
  });
  await pick("2026-01-21");
  await pick("2026-01-25");
  await expect.poll(() => isOpen()).toBe(false);
});

test("DATE-RANGE-PICKER-011 a label change and refresh rename the trigger's accessible name", async () => {
  await mount({});
  await expect(page().getByRole("button", { name: "Calendar Travel dates", exact: true })).toBeVisible();
  await probe(() => {
    document.getElementById("r-label").textContent = "Stay dates";
    document.getElementById("r").refresh();
  });
  await expect(page().getByRole("button", { name: "Calendar Stay dates", exact: true })).toBeVisible();
});

test("DATE-RANGE-PICKER-011 one completed selection raises exactly one value request", async () => {
  await mount({});
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  expect(await requestCount()).toBe(0);
  await pick("2026-01-20");
  expect(await requestCount()).toBe(1);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-012 controlled value channel */

test("DATE-RANGE-PICKER-012 a refused range keeps the host value, an accepted one converges, and an options update raises no request", async () => {
  await mount({}, (fixture) => fixture.evaluate((root) => {
    const el = root.querySelector("ui-date-range-picker");
    el.options = { value: { start: "2026-01-01", end: "2026-01-05" } };
    let answer = "refuse";
    el.addEventListener("ui-value-request", (event) => {
      if (answer === "refuse") {
        event.preventDefault();
        answer = "accept";
        return;
      }
      el.options = { value: { start: event.detail.value.start, end: event.detail.value.end } };
    });
  }));
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  await pick("2026-01-20");
  expect(await rangeOf()).toEqual({ start: "2026-01-01", end: "2026-01-05" });
  expect(await formValues()).toEqual(["2026-01-01", "2026-01-05"]);
  await openWithPointer();
  await pick("2026-01-21");
  await pick("2026-01-25");
  expect(await rangeOf()).toEqual({ start: "2026-01-21", end: "2026-01-25" });
  const requests = await requestCount();
  await probe(() => {
    document.getElementById("r").options = { value: { start: "2026-01-02", end: "2026-01-03" } };
  });
  expect(await rangeOf()).toEqual({ start: "2026-01-02", end: "2026-01-03" });
  expect(await requestCount()).toBe(requests);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-013 disconnect during interaction */

test("DATE-RANGE-PICKER-013 a picker disconnected mid-selection and reconnected starts clean and commits only the new selection", async () => {
  await mount({});
  await listen("ui-value-request");
  await openWithPointer();
  await pick("2026-01-14");
  await probe(() => {
    const el = document.getElementById("r");
    window.__parent = el.parentNode;
    window.__next = el.nextSibling;
    window.__el = el;
    el.remove();
  });
  await probe(() => {
    window.__parent.insertBefore(window.__el, window.__next);
  });
  await ready();
  expect(await isOpen()).toBe(false);
  await openWithPointer();
  await pick("2026-01-10");
  await pick("2026-01-12");
  expect(await rangeOf()).toEqual({ start: "2026-01-10", end: "2026-01-12" });
  expect(await requestCount()).toBe(1);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-014 two instances and destroy */

test("DATE-RANGE-PICKER-014 two pickers keep their values, IDs and events separate", async () => {
  await suite.mount(picker({ id: "a" }) + picker({ id: "b", wrapInForm: true, startName: "b_start", endName: "b_end" }));
  await ready("a");
  await ready("b");
  await listen("ui-value-request", "a");
  await listen("ui-value-request", "b");
  await typeEndpoint("start", "2026-01-14", "a");
  await typeEndpoint("end", "2026-01-20", "a");
  expect(await rangeOf("a")).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  expect(await rangeOf("b")).toBeNull();
  expect(await requestCount("a")).toBe(4);
  expect(await requestCount("b")).toBe(0);
  expect(await probe(() => document.getElementById("a-trigger").id !== document.getElementById("b-trigger").id)).toBe(true);
});

test("DATE-RANGE-PICKER-014 destroy restores only the attributes the picker wrote and keeps a host write made after attachment", async () => {
  await mount({});
  await probe(() => {
    window.__trigger = document.getElementById("r-trigger");
    window.__trigger.setAttribute("data-host", "kept");
  });
  const owned = ["aria-label", "aria-labelledby", "aria-haspopup"];
  expect(await probe((names) => names.map((n) => window.__trigger.hasAttribute(n)), owned)).toEqual([true, true, true]);
  await probe(() => document.getElementById("r").remove());
  expect(await probe((names) => names.map((n) => window.__trigger.hasAttribute(n)), [...owned, "data-host"])).toEqual([false, false, false, true]);
});

/* ------------------------------------------------------------------ DATE-RANGE-PICKER-015 repeated sequences in both orders */

for (const order of [["a", "b", "a", "b"], ["b", "a", "b", "a"]]) {
  test(`DATE-RANGE-PICKER-015 a selection sequence repeated in the order ${order.join(",")} leaves no picker or popup behind`, async () => {
    await suite.mount(picker({ id: "a" }) + picker({ id: "b", startName: "b_start", endName: "b_end" }));
    await ready("a");
    await ready("b");
    for (const id of order) {
      await openWithPointer(id);
      await pick("2026-01-14", id);
      await pick("2026-01-20", id);
      await expect.poll(() => isOpen(id)).toBe(false);
    }
    expect(await probe(() => document.querySelectorAll("#a-popup:popover-open, #b-popup:popover-open").length)).toBe(0);
    expect(await rangeOf("a")).toEqual({ start: "2026-01-14", end: "2026-01-20" });
    expect(await rangeOf("b")).toEqual({ start: "2026-01-14", end: "2026-01-20" });
  });
}
