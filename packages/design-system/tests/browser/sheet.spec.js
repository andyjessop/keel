// Sheet family: ui-sheet, attachSheet and the native modal <dialog> it composes with the modal controller. Requirement
// IDs and rows follow docs/implementation/contracts/sheet.md (revision 0 with the orchestrator's rulings). Trusted drags use
// pointerDrag from support/input.js; presses use pointerPress / pointerPressAt. Nothing here moves the page with CSS: the
// fixture has no styles, so the drag offset is asserted through its owned custom property, not through rendered position.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerDrag, pointerPress as deliveredPress, pointerPressAt as deliveredPressAt } from "./support/input.js";

const pointerPress = (page, locator, options = {}) => deliveredPress(page, locator, { attempts: 8, ...options });
const pointerPressAt = (page, x, y, options = {}) => deliveredPressAt(page, x, y, { attempts: 8, ...options });

const suite = componentFile(test, {
  entry: "/build/elements/sheet.js",
  tags: ["ui-sheet"],
  // The dialog writes only functional geometry (the sheet's owned longhands and custom properties) and the modal writes the
  // scroll lock on the root element. Nothing else may appear.
  styleOwnership: [
    { selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] },
    {
      selector: 'dialog[data-ui-part="sheet"]',
      properties: [
        "position", "top", "right", "bottom", "left",
        "margin-top", "margin-right", "margin-bottom", "margin-left",
        "max-width", "max-height", "overflow-y",
        "--ui-sheet-drag-offset", "--ui-sheet-stack-index",
      ],
    },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;

// ---------------------------------------------------------------------------
// Fixtures: markup only. The sheet has a trigger, a title, a content region with enough paragraphs to set the height,
// and a close part. `n` sets the paragraph count; 12 gives a short sheet and 30 a scrollable one (clamped to the viewport).
// ---------------------------------------------------------------------------

const paragraphs = (n) => Array.from({ length: n }, (_, i) => `<p id="p-${i}">Paragraph ${i}.</p>`).join("");

function sheetMarkup({ id = "host", attrs = "", n = 12, trigger = true, dialogAttrs = "", inside = "", extra = "" } = {}) {
  const s = id === "host" ? "" : `-${id}`;
  return `<ui-sheet id="${id}" ${attrs}>${trigger ? `<button type="button" id="trigger${s}" data-ui-part="trigger">Open</button>` : ""}<dialog data-ui-part="sheet" id="sheet${s}" aria-labelledby="title${s}" ${dialogAttrs}><h2 id="title${s}" data-ui-part="title">Sheet title</h2><div data-ui-part="content" id="content${s}"><input id="field${s}" type="text" aria-label="Name">${paragraphs(n)}<p id="tail${s}">Tail</p>${inside}</div><button type="button" id="close${s}" data-ui-part="close">Close</button></dialog></ui-sheet>${extra}`;
}
const OUTSIDE = '<input id="outside-input" type="text" aria-label="Outside input"><button id="outside-a" type="button">Outside</button>';

/** Mount `html`, arming the request and change recorder, then run `initialise(fixture)` before the element connects. */
async function mountSheet(html, initialise) {
  await suite.mount(html, async (fixture, p) => {
    await fixture.evaluate((root) => {
      const log = [];
      window.__log = log;
      for (const host of root.querySelectorAll("ui-sheet")) {
        for (const name of ["ui-open-request", "ui-open-change"]) {
          host.addEventListener(name, (event) => {
            if (event.target !== host) return;
            const d = event.detail;
            log.push({ n: name, host: host.id, value: d.value ?? d.open, reason: d.reason, original: d.originalEvent?.type ?? null });
          });
        }
      }
    });
    if (initialise) await initialise(fixture, p);
  });
}

const log = () => page().evaluate(() => window.__log.slice());
const requests = async () => (await log()).filter((entry) => entry.n === "ui-open-request");
const clearLog = () => page().evaluate(() => window.__log.splice(0));
/** An initialise callback that sets the complete options snapshot on the element before it connects. */
const setOptions = (options, selector = "#host") => (fixture) =>
  fixture.evaluate((root, value) => {
    root.querySelector(value.selector).options = value.options;
  }, { selector, options });

const showSheet = (selector = "#host") => page().evaluate((sel) => document.querySelector(sel).show(), selector);

/** The observable state of the sheet's dialog, read from the DOM and the owned projections only. */
const read = (id = "sheet") =>
  page().evaluate((id) => {
    const d = document.getElementById(id);
    const active = document.activeElement;
    return {
      open: d.open,
      modal: d.matches(":modal"),
      state: d.getAttribute("data-ui-state"),
      placement: d.getAttribute("data-ui-placement"),
      swipe: d.getAttribute("data-ui-swipe-direction"),
      dragging: d.getAttribute("data-ui-dragging"),
      descendants: d.getAttribute("data-ui-has-descendants"),
      offset: d.style.getPropertyValue("--ui-sheet-drag-offset"),
      index: d.style.getPropertyValue("--ui-sheet-stack-index"),
      transition: d.getAttribute("data-ui-transition"),
      height: d.offsetHeight,
      width: d.offsetWidth,
      inside: d.contains(active),
      active: active?.id || active?.localName,
    };
  }, id);

const rect = (id = "sheet") =>
  page().evaluate((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }, id);

const viewport = () => page().evaluate(() => ({ width: innerWidth, height: innerHeight }));
const offsetPx = (value) => Number.parseFloat(value || "0");

/** The header (a non-control part of the sheet), used as the drag handle. */
const handle = (id = "title") => page().locator(`#${id}`);

/** Settled offset of a sheet and its height, measured now. */
async function settledOffset(id = "sheet") {
  const state = await read(id);
  return { offset: offsetPx(state.offset), height: state.height };
}

// ---------------------------------------------------------------------------
// SHEET-001: positions and swipe directions resolve in LTR and RTL.
// ---------------------------------------------------------------------------

const POSITIONS = ["bottom", "top", "left", "right", "start", "end", "center"];
const resolveSide = (value, direction) => {
  if (value === "start") return direction === "rtl" ? "right" : "left";
  if (value === "end") return direction === "rtl" ? "left" : "right";
  return value;
};

for (const dir of ["ltr", "rtl"]) {
  for (const position of POSITIONS) {
    test(`SHEET-001 (a) ${position} in ${dir} resolves placement, swipe direction and the physical edge`, async () => {
      await mountSheet(`<div dir="${dir}">${sheetMarkup({ attrs: `position="${position}"` })}</div>`);
      await showSheet();
      const expected = resolveSide(position, dir);
      const swipe = position === "center" ? "vertical" : expected;
      const state = await read();
      expect(state).toMatchObject({ open: true, placement: expected, swipe });
      const r = await rect();
      const view = await viewport();
      if (expected === "bottom") expect(Math.abs(r.bottom - view.height)).toBeLessThanOrEqual(1);
      if (expected === "top") expect(Math.abs(r.top)).toBeLessThanOrEqual(1);
      if (expected === "left") expect(Math.abs(r.left)).toBeLessThanOrEqual(1);
      if (expected === "right") expect(Math.abs(r.right - view.width)).toBeLessThanOrEqual(1);
      if (expected === "center") expect(Math.abs((r.top + r.bottom) / 2 - view.height / 2)).toBeLessThanOrEqual(1);
    });
  }
}

for (const dir of ["ltr", "rtl"]) {
  test(`SHEET-001 (b) swipe-direction start resolves to the edge of ${dir} direction`, async () => {
    await mountSheet(`<div dir="${dir}">${sheetMarkup({ attrs: 'position="bottom" swipe-direction="start"' })}</div>`);
    await showSheet();
    expect((await read()).swipe).toBe(dir === "rtl" ? "right" : "left");
  });
}

// ---------------------------------------------------------------------------
// SHEET-002: snap points use sheet-relative size; the first point is the initial rest; an empty list rests expanded.
// ---------------------------------------------------------------------------

test("SHEET-002 (a) a pixel snap leaves exactly that many pixels visible", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const { offset, height } = await settledOffset();
  expect(height - offset).toBeCloseTo(120, 0);
});

test("SHEET-002 (b) a percentage snap leaves that share of the measured sheet visible", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: ["50%"] }));
  await showSheet();
  const { offset, height } = await settledOffset();
  expect(height - offset).toBeCloseTo(height / 2, 0);
});

test("SHEET-002 (c) the first point is the initial rest when it is a pixel value", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120, "50%"] }));
  await showSheet();
  const { offset, height } = await settledOffset();
  expect(height - offset).toBeCloseTo(120, 0);
});

test("SHEET-002 (d) an empty snap list rests fully revealed and projects expanded", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [] }));
  await showSheet();
  const state = await read();
  expect(state.offset).toBe("");
  expect(state.state).toContain("expanded");
});

// ---------------------------------------------------------------------------
// SHEET-003: release, cancel and settling choose a valid snap. [D-4] rows drag with trusted input.
// ---------------------------------------------------------------------------

test("SHEET-003 (a) a slow drag releases at the nearest snap", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const { height } = await settledOffset();
  // Twelve small moves: each segment is well below the flick threshold, so the nearest candidate wins.
  await pointerDrag(page(), handle(), { dy: 20, steps: 12 });
  await expect.poll(async () => (await settledOffset()).offset).toBeCloseTo(height - 120, 0);
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

test("SHEET-003 (b) a fast flick up goes to the expanded rest", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  // Two moves: the last segment is 30 px, which is a flick, so the release goes beyond the snap, to expanded.
  await pointerDrag(page(), handle(), { dy: -60, steps: 2 });
  await expect.poll(async () => (await read()).offset).toBe("");
  expect((await read()).state).toContain("expanded");
});

test("SHEET-003 (c) a release past the smallest snap with dismissal allowed emits the swipe request and closes", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  await pointerDrag(page(), handle(), { dy: 200, steps: 2 });
  await expect.poll(async () => (await read()).open).toBe(false);
  expect(await requests()).toEqual([expect.objectContaining({ value: false, reason: "swipe", original: "pointerup" })]);
});

test("SHEET-003 (d) a cancelled drag settles to the nearest snap and never dismisses", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const { height } = await settledOffset();
  // The browser releases capture from the page while the button is still held: a real lostpointercapture, which the
  // gesture treats as a cancel. The pointer is then released by the harness cleanup.
  await page().evaluate(() => {
    const sheet = document.getElementById("sheet");
    window.__capturedPointer = null;
    sheet.addEventListener("gotpointercapture", (event) => { window.__capturedPointer = event.pointerId; }, { once: true });
  });
  await pointerDrag(page(), handle(), { dy: 100, steps: 2, release: false });
  await expect.poll(() => read().then((state) => state.dragging)).toBe("true");
  await page().evaluate(() => document.getElementById("sheet").releasePointerCapture(window.__capturedPointer));
  // Chromium dispatches lostpointercapture with the next pointer event, not at the release call. One real move of the
  // still-held pointer delivers it. This is the only direct page.mouse use in the file (the press came from pointerDrag).
  const grip = await handle().boundingBox();
  await page().mouse.move(grip.x + grip.width / 2 + 1, grip.y + grip.height / 2 + 1);
  await expect.poll(async () => (await read()).dragging).toBeNull();
  const after = await settledOffset();
  expect(after.offset).toBeCloseTo(height - 120, 0);
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

// ---------------------------------------------------------------------------
// SHEET-004: scroll versus swipe. The sheet owns a drag only when the content cannot scroll that way.
// ---------------------------------------------------------------------------

test("SHEET-004 (a) an expanded sheet leaves a drag that moves toward expansion to the content [D-4]", async () => {
  await mountSheet(sheetMarkup({ n: 30 }));
  await showSheet();
  await pointerDrag(page(), page().locator("#p-0"), { dy: -100, steps: 4, release: false });
  const state = await read();
  expect(state.dragging).toBeNull();
  expect(state.offset).toBe("");
});

test("SHEET-004 (b) an expanded sheet with content at its top drags down when the drag moves toward hiding [D-4]", async () => {
  await mountSheet(sheetMarkup({ n: 30 }));
  await showSheet();
  await pointerDrag(page(), page().locator("#p-0"), { dy: 60, steps: 4, release: false });
  await expect.poll(async () => (await read()).dragging).toBe("true");
  expect(offsetPx((await read()).offset)).toBeGreaterThan(0);
});

test("SHEET-004 (c) a partly revealed sheet is dragged by a movement over its content [D-4]", async () => {
  await mountSheet(sheetMarkup({ n: 30 }), setOptions({ snapPoints: ["40%"] }));
  await showSheet();
  const { offset: start } = await settledOffset();
  await pointerDrag(page(), page().locator("#p-0"), { dy: -60, steps: 4, release: false });
  await expect.poll(async () => (await read()).dragging).toBe("true");
  expect(offsetPx((await read()).offset)).toBeLessThan(start);
});

// ---------------------------------------------------------------------------
// SHEET-005: preventDismissal blocks gesture and outside dismissal but keeps snap movement and the close part.
// ---------------------------------------------------------------------------

test("SHEET-005 (a) a drag to dismiss clamps at the smallest snap and emits no request [D-4]", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120], preventDismissal: true }));
  await showSheet();
  const { height } = await settledOffset();
  await pointerDrag(page(), handle(), { dy: 400, steps: 8 });
  await expect.poll(async () => (await settledOffset()).offset).toBeCloseTo(height - 120, 0);
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

test("SHEET-005 (b) Escape is consumed and does not close a non-dismissable sheet", async () => {
  await mountSheet(sheetMarkup(), setOptions({ preventDismissal: true }));
  await showSheet();
  await page().keyboard.press("Escape");
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

test("SHEET-005 (c) a backdrop press does not dismiss a non-dismissable sheet", async () => {
  await mountSheet(sheetMarkup({ extra: OUTSIDE }), setOptions({ preventDismissal: true }));
  await showSheet();
  await pointerPressAt(page(), 20, 20);
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

test("SHEET-005 (d) the close part still closes a non-dismissable sheet with reason close-button", async () => {
  await mountSheet(sheetMarkup(), setOptions({ preventDismissal: true }));
  await showSheet();
  await pointerPress(page(), page().locator("#close"));
  await expect.poll(async () => (await read()).open).toBe(false);
  expect(await requests()).toEqual([expect.objectContaining({ value: false, reason: "close-button" })]);
});

test("SHEET-005 (e) movement between snap points still works for a non-dismissable sheet [D-4]", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120, 300], preventDismissal: true }));
  await showSheet();
  const { height } = await settledOffset();
  // Sixteen small moves: no flick, so the release lands on the nearest snap, 300 px visible.
  await pointerDrag(page(), handle(), { dy: -200, steps: 16 });
  await expect.poll(async () => (await settledOffset()).offset).toBeCloseTo(height - 300, 0);
});

// ---------------------------------------------------------------------------
// SHEET-006: nested sheets keep stack indices, descendants, focus containment and topmost Escape.
// ---------------------------------------------------------------------------

const nested = `<ui-sheet id="host"><button type="button" id="trigger" data-ui-part="trigger">Open</button><dialog data-ui-part="sheet" id="sheet" aria-labelledby="title"><h2 id="title" data-ui-part="title">Parent</h2><div data-ui-part="content"><ui-sheet id="child-host"><button type="button" id="child-trigger" data-ui-part="trigger">Open child</button><dialog data-ui-part="sheet" id="child" aria-labelledby="child-title"><h3 id="child-title" data-ui-part="title">Child</h3><div data-ui-part="content"><input id="child-field" type="text" aria-label="Child field"></div><button type="button" id="child-close" data-ui-part="close">Close child</button></dialog></ui-sheet></div><button type="button" id="close" data-ui-part="close">Close</button></dialog></ui-sheet>`;

async function openNested() {
  await mountSheet(nested);
  await showSheet();
  await pointerPress(page(), page().locator("#child-trigger"));
  await expect.poll(async () => (await read("child")).open).toBe(true);
}

test("SHEET-006 (a) a child sheet has stack index 1 and the parent reports descendants", async () => {
  await openNested();
  expect(await read("sheet")).toMatchObject({ index: "0", descendants: "true" });
  expect(await read("child")).toMatchObject({ index: "1", descendants: null });
});

test("SHEET-006 (b) Escape closes the topmost child and leaves the parent open", async () => {
  await openNested();
  await page().keyboard.press("Escape");
  await expect.poll(async () => (await read("child")).open).toBe(false);
  expect((await read("sheet")).open).toBe(true);
});

test("SHEET-006 (c) focus stays inside the child while it is open", async () => {
  await openNested();
  expect((await read("child")).inside).toBe(true);
});

test("SHEET-006 (d) closing the child clears the parent's descendants", async () => {
  await openNested();
  await page().keyboard.press("Escape");
  await expect.poll(async () => (await read("sheet")).descendants).toBeNull();
  expect((await read("sheet")).index).toBe("0");
});

// ---------------------------------------------------------------------------
// SHEET-007: removing or reconnecting a sheet releases its own capture and stack entry and leaves others alone.
// ---------------------------------------------------------------------------

const twoSheets = `${sheetMarkup({ id: "a" })}${sheetMarkup({ id: "b" })}`;

test("SHEET-007 (a) removing a sheet during a drag releases its pointer capture [D-4]", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  await pointerDrag(page(), handle(), { dy: 60, steps: 3, release: false });
  await expect.poll(async () => (await read()).dragging).toBe("true");
  await page().evaluate(() => document.getElementById("host").remove());
  const snapshot = await readResources(page());
  expect(snapshot.totals.captures).toBe(0);
});

test("SHEET-007 (b) removing the first of two open sheets keeps the second one's entry", async () => {
  await mountSheet(twoSheets);
  await page().evaluate(() => { document.getElementById("a").show(); document.getElementById("b").show(); });
  expect(await read("sheet-b")).toMatchObject({ index: "1" });
  await page().evaluate(() => document.getElementById("a").remove());
  expect(await read("sheet-b")).toMatchObject({ index: "0", descendants: null });
});

test("SHEET-007 (c) removing the top of two open sheets leaves the first with no descendants", async () => {
  await mountSheet(twoSheets);
  await page().evaluate(() => { document.getElementById("a").show(); document.getElementById("b").show(); });
  expect(await read("sheet-a")).toMatchObject({ descendants: "true" });
  await page().evaluate(() => document.getElementById("b").remove());
  expect(await read("sheet-a")).toMatchObject({ index: "0", descendants: null });
});

// ---------------------------------------------------------------------------
// SHEET-008: reduced motion and no-preference give the same functional result.
// ---------------------------------------------------------------------------

test("SHEET-008 (a) reduced motion: a flick dismisses and the sheet closes", async () => {
  await page().emulateMedia({ reducedMotion: "reduce" });
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  await pointerDrag(page(), handle(), { dy: 200, steps: 2 });
  await expect.poll(async () => (await read()).open).toBe(false);
});

test("SHEET-008 (b) no-preference: the same flick dismisses and the sheet closes", async () => {
  await page().emulateMedia({ reducedMotion: "no-preference" });
  try {
    await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
    await showSheet();
    await pointerDrag(page(), handle(), { dy: 200, steps: 2 });
    await expect.poll(async () => (await read()).open).toBe(false);
  } finally {
    await page().emulateMedia({ reducedMotion: "reduce" });
  }
});

// ---------------------------------------------------------------------------
// SHEET-009: a drag that began inside and ends over the backdrop does not dismiss; a backdrop press does.
// ---------------------------------------------------------------------------

test("SHEET-009 (a) a drag begun inside and released over the backdrop does not dismiss [D-4]", async () => {
  await mountSheet(sheetMarkup({ extra: OUTSIDE }), setOptions({ snapPoints: [120] }));
  await showSheet();
  // Upward past the top of the sheet: the release point is over the backdrop.
  await pointerDrag(page(), handle(), { dy: -280, steps: 6 });
  expect((await read()).open).toBe(true);
  expect(await requests()).toEqual([]);
});

test("SHEET-009 (b) a press that begins on the backdrop dismisses once", async () => {
  await mountSheet(sheetMarkup({ extra: OUTSIDE }));
  await showSheet();
  await pointerPressAt(page(), 20, 20);
  await expect.poll(async () => (await read()).open).toBe(false);
  expect((await requests()).length).toBe(1);
});

// ---------------------------------------------------------------------------
// SHEET-010: geometry and viewport changes, measured in the browser.
// ---------------------------------------------------------------------------

test("SHEET-010 (a) a percentage snap is recomputed when the content height changes", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: ["50%"] }));
  await showSheet();
  const before = await settledOffset();
  expect(before.height - before.offset).toBeCloseTo(before.height / 2, 0);
  await page().evaluate(() => {
    const content = document.getElementById("content");
    for (let i = 0; i < 4; i++) {
      const p = document.createElement("p");
      p.textContent = `Extra ${i}.`;
      content.append(p);
    }
  });
  await expect.poll(async () => {
    const now = await settledOffset();
    return Math.abs(now.height - before.height) > 10 && Math.abs(now.height - now.offset - now.height / 2) <= 1;
  }).toBe(true);
});

test("SHEET-010 (b) a viewport width change re-resolves a right-hand sheet against the new edge", async () => {
  await mountSheet(sheetMarkup({ attrs: 'position="right"' }));
  await showSheet();
  try {
    await page().setViewportSize({ width: 900, height: 800 });
    await expect.poll(async () => Math.abs((await rect()).right - (await viewport()).width)).toBeLessThanOrEqual(1);
    expect((await viewport()).width).toBe(900);
  } finally {
    await page().setViewportSize({ width: 1280, height: 800 });
  }
});

test("SHEET-010 (c) an expanded bottom sheet's rendered box matches its measured height", async () => {
  await mountSheet(sheetMarkup());
  await showSheet();
  const r = await rect();
  const { height } = await settledOffset();
  const view = await viewport();
  expect(Math.abs(r.bottom - view.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.bottom - r.top - height)).toBeLessThanOrEqual(1);
});

// ---------------------------------------------------------------------------
// SHEET-011: attachment: options before connection, late parts, complete replacement, one request per press.
// ---------------------------------------------------------------------------

test("SHEET-011 (a) options set before connection apply at attachment", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const { height, offset } = await settledOffset();
  expect(height - offset).toBeCloseTo(120, 0);
});

test("SHEET-011 (b) a sheet part added after connection makes the element ready", async () => {
  await mountSheet(`<ui-sheet id="late"><button type="button" data-ui-part="trigger">Open</button></ui-sheet>`);
  await expect(page().locator("#late")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.dataset.uiPart = "sheet";
    dialog.setAttribute("aria-label", "Late");
    dialog.innerHTML = '<p>Late content</p><button type="button" data-ui-part="close">Close</button>';
    document.getElementById("late").append(dialog);
  });
  await expect(page().locator("#late")).toHaveAttribute("data-ui-ready", "true");
});

test("SHEET-011 (c) a complete options replacement removes snapPoints at once", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const result = await page().evaluate(() => {
    const host = document.getElementById("host");
    host.options = {};
    return document.getElementById("sheet").style.getPropertyValue("--ui-sheet-drag-offset");
  });
  expect(result).toBe("");
});

test("SHEET-011 (d) one trigger press makes one open request", async () => {
  await mountSheet(sheetMarkup());
  await pointerPress(page(), page().locator("#trigger"));
  await expect.poll(async () => (await read()).open).toBe(true);
  const opening = (await requests()).filter((entry) => entry.value === true);
  expect(opening.length).toBe(1);
  expect(opening[0].reason).toBe("trigger");
});

// ---------------------------------------------------------------------------
// SHEET-012: fixture replacement, disconnect, duplicate attachment and an obsolete handle keep ownership intact.
// ---------------------------------------------------------------------------

test("SHEET-012 (a) replacing the fixture of an open sheet leaves no stack entry behind", async () => {
  await mountSheet(sheetMarkup());
  await showSheet();
  await mountSheet(sheetMarkup({ id: "next" }));
  await showSheet("#next");
  expect(await read("sheet-next")).toMatchObject({ index: "0", descendants: null });
});

test("SHEET-012 (b) disconnecting an open sheet restores its drag offset", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const dialog = await page().evaluate(() => {
    const node = document.getElementById("sheet");
    window.__kept = node;
    return true;
  });
  expect(dialog).toBe(true);
  await page().evaluate(() => document.getElementById("host").remove());
  const kept = await page().evaluate(() => window.__kept.style.getPropertyValue("--ui-sheet-drag-offset"));
  expect(kept).toBe("");
});

test("SHEET-012 (c) a second attachment to the same sheet throws", async () => {
  await mountSheet(sheetMarkup());
  const message = await page().evaluate(async () => {
    const { attachSheet } = await import("/build/behaviours/sheet.js");
    try {
      attachSheet(document.getElementById("host"));
      return "no error";
    } catch (error) {
      return String(error.message);
    }
  });
  expect(message).toContain("sheet is already attached");
});

test("SHEET-012 (d) show() on an obsolete handle does nothing", async () => {
  await mountSheet(`<div id="standalone"><dialog data-ui-part="sheet" id="standalone-sheet" aria-label="Standalone"><p>Standalone</p></dialog></div>`);
  const open = await page().evaluate(async () => {
    const { attachSheet } = await import("/build/behaviours/sheet.js");
    const handleOf = attachSheet(document.getElementById("standalone"));
    handleOf.destroy();
    handleOf.show();
    return document.getElementById("standalone-sheet").open;
  });
  expect(open).toBe(false);
});

// ---------------------------------------------------------------------------
// SHEET-013: two instances and a nested dialog stay isolated; destroy restores only what the sheet last wrote.
// ---------------------------------------------------------------------------

test("SHEET-013 (a) two instances keep separate offsets", async () => {
  await mountSheet(twoSheets, async (fixture) => {
    await setOptions({ snapPoints: [120] }, "#a")(fixture);
    await setOptions({ snapPoints: [200] }, "#b")(fixture);
  });
  await page().evaluate(() => document.getElementById("a").show());
  const first = await settledOffset("sheet-a");
  await page().evaluate(() => document.getElementById("a").hide());
  await page().evaluate(() => document.getElementById("b").show());
  const second = await settledOffset("sheet-b");
  expect(first.height - first.offset).toBeCloseTo(120, 0);
  expect(second.height - second.offset).toBeCloseTo(200, 0);
});

test("SHEET-013 (b) a nested dialog opened inside a sheet does not change the sheet's stack", async () => {
  await mountSheet(sheetMarkup({ inside: '<dialog id="inner" aria-label="Inner"><p>Inner</p></dialog>' }));
  await showSheet();
  await page().evaluate(async () => {
    const { attachDialog } = await import("/build/behaviours/dialog.js");
    window.__inner = attachDialog(document.getElementById("inner"), {});
    window.__inner.show();
  });
  await expect.poll(async () => (await read("inner")).open).toBe(true);
  expect(await read()).toMatchObject({ index: "0", descendants: null });
  await page().evaluate(() => window.__inner.destroy());
});

test("SHEET-013 (c) destroy keeps a host value written after attachment", async () => {
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  await page().evaluate(() => {
    window.__kept = document.getElementById("sheet");
    window.__kept.style.setProperty("--ui-sheet-drag-offset", "7px");
    document.getElementById("host").remove();
  });
  expect(await page().evaluate(() => window.__kept.style.getPropertyValue("--ui-sheet-drag-offset"))).toBe("7px");
  await page().evaluate(() => window.__kept.style.removeProperty("--ui-sheet-drag-offset"));
});

// ---------------------------------------------------------------------------
// SHEET-014: runs repeat on one page, in reverse order, and return to baseline after every fixture replacement.
// ---------------------------------------------------------------------------

test("SHEET-014 (a) the placement check repeats on the same page with the same result", async () => {
  for (let run = 0; run < 2; run++) {
    await mountSheet(`<div dir="ltr">${sheetMarkup({ attrs: 'position="bottom"' })}</div>`);
    await showSheet();
    const r = await rect();
    const view = await viewport();
    expect(Math.abs(r.bottom - view.height)).toBeLessThanOrEqual(1);
  }
});

test("SHEET-014 (b) snap and expanded cases in reverse order leave no state between them", async () => {
  await mountSheet(sheetMarkup());
  await showSheet();
  expect((await read()).offset).toBe("");
  await mountSheet(sheetMarkup(), setOptions({ snapPoints: [120] }));
  await showSheet();
  const { height, offset } = await settledOffset();
  expect(height - offset).toBeCloseTo(120, 0);
});

test("SHEET-014 (c) every fixture replacement returns the document to baseline", async () => {
  await mountSheet(sheetMarkup());
  await showSheet();
  await mountSheet("<p>Plain</p>");
  const dialogs = await page().evaluate(() => document.querySelectorAll("dialog[open]").length);
  expect(dialogs).toBe(0);
});
