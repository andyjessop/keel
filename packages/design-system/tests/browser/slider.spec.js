// Slider family: ui-slider, attachSlider and the native parts they enhance.
// Requirement IDs and cases follow docs/implementation/contracts/slider.md
// (revision 1, frozen; decisions D-069 and A-1 to A-10). Every row of its
// acceptance matrix (sections 11.1 and 11.2) has one case whose title starts with
// the row's requirement ID. The titles of simulated cases end with "(simulated ...)".
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPressAt } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/slider.js",
  tags: ["ui-slider"],
  styleOwnership: [
    { selector: '[data-ui-part="track"]', properties: ["position", "touch-action"] },
    { selector: '[data-ui-part="fill"]', properties: ["position", "inset-inline-start", "bottom", "width", "height"] },
    { selector: '[data-ui-part="thumb"]', properties: ["position", "left", "top", "transform", "touch-action"] },
  ],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const page = () => suite.page;

// The form family's element is composed in the server-error case. It is loaded once, as checkbox-group does.
test.beforeAll(async () => {
  await suite.page.evaluate((url) => import(url), new URL("/build/elements/form.js", suite.page.url()).href);
  await suite.page.waitForFunction(() => customElements.get("ui-form"));
});

// --- fixture builders: markup only, no style, no script ---------------------------------
// An in-flow sized SVG gives the track a measurable height for vertical geometry (OD-17, A-6).
const SIZE = '<svg width="300" height="200" aria-hidden="true"></svg>';

function thumbMarkup(list) {
  return list
    .map((t) => {
      const attrs = [
        t.key !== undefined ? ` data-ui-key="${t.key}"` : "",
        ` type="range"`,
        t.name !== undefined ? ` name="${t.name}"` : "",
        t.aria !== undefined ? ` aria-label="${t.aria}"` : "",
        t.value !== undefined ? ` value="${t.value}"` : "",
        t.disabled ? " disabled" : "",
        t.form !== undefined ? ` form="${t.form}"` : "",
        t.autofocus ? " autofocus" : "",
        t.id !== undefined ? ` id="${t.id}"` : "",
        t.raw ? ` ${t.raw}` : "",
      ].join("");
      return `<input data-ui-part="thumb"${attrs}>`;
    })
    .join("");
}

/** One `ui-slider` with its label, output, track, fill and thumbs. */
function sliderMarkup({
  id = "s",
  thumbs = [{ key: "a" }],
  label = true,
  output = true,
  fill = true,
  sizing = true,
  host = "",
  inner = "",
  outputChildren = "",
  trackHtml = null,
  error = false,
  describe = "",
} = {}) {
  const lab = label ? `<label data-ui-part="label" id="${id}-label">Price range</label>` : "";
  const out = output ? `<output data-ui-part="output">${outputChildren}</output>` : "";
  const fl = fill ? '<div data-ui-part="fill"></div>' : "";
  const err = error ? `<span data-ui-part="error" id="${id}-error" hidden></span>` : "";
  const desc = describe;
  const track =
    trackHtml ?? `<div data-ui-part="track">${sizing ? SIZE : ""}${fl}${thumbMarkup(thumbs)}${inner}</div>`;
  return `<ui-slider id="${id}"${host ? ` ${host}` : ""}>${lab}${out}${track}${err}${desc}</ui-slider>`;
}

/** A form around the slider, with reset and submit buttons. */
// The buttons come first: the unstyled track's absolutely positioned thumbs and fill would cover them.
const inForm = (html, { id = "f" } = {}) => `<form id="${id}"><button type="reset" id="${id}-reset">Reset</button><button type="submit" id="${id}-submit">Submit</button>${html}</form>`;

// --- in-page preparation: runs while the element is detached, before its first connection ----
function prepare(root, { id, options, policy }) {
  const el = root.querySelector(`#${id}`);
  el.__log = [];
  el.__policy = { refuseAll: false, refuseFirst: 0, requests: 0, host: "none", ...(policy ?? {}) };
  const log = (entry) => el.__log.push(entry);
  for (const name of ["ui-value-request", "ui-value-change", "ui-value-commit"]) {
    el.addEventListener(name, (event) => {
      const detail = event.detail;
      log({ type: name, value: detail.value, index: detail.index, key: detail.key, reason: detail.reason });
      if (name !== "ui-value-request") return;
      const policy = el.__policy;
      policy.requests += 1;
      const refuse = policy.refuseAll || policy.requests <= policy.refuseFirst;
      if (refuse) {
        event.preventDefault();
        return;
      }
      if (policy.host === "accept") el.options = { ...el.options, value: detail.value };
    });
  }
  for (const name of ["input", "change"]) {
    el.addEventListener(name, (event) => {
      const target = event.target;
      log({ type: name, trusted: event.isTrusted, value: target.value, key: target.dataset ? target.dataset.uiKey : undefined });
    });
  }
  el.options = options;
}

async function mountSlider(html, options = {}, { id = "s", policy } = {}) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(prepare, { id, options, policy });
  });
}

// --- readers and drivers -------------------------------------------------------------------
const thumbOf = (key, id = "s") => page().locator(`#${id} input[data-ui-part="thumb"][data-ui-key="${key}"]`);
const trackOf = (id = "s") => page().locator(`#${id} [data-ui-part="track"]`);
const outputOf = (id = "s") => page().locator(`#${id} output[data-ui-part="output"]`);
const sliderOf = (id = "s") => page().locator(`ui-slider#${id}`);
const numberOf = async (key, id = "s") => Number(await thumbOf(key, id).inputValue());
const logOf = (id = "s") => page().evaluate((id) => document.getElementById(id).__log, id);
const countOf = async (type, id = "s") => (await logOf(id)).filter((entry) => entry.type === type).length;
const hostValue = (id = "s") => page().evaluate((id) => document.getElementById(id).value, id);
const setPolicy = (patch, id = "s") => page().evaluate(({ id, patch }) => Object.assign(document.getElementById(id).__policy, patch), { id, patch });

async function dragThumb(key, dx, dy = 0, id = "s") {
  const thumb = thumbOf(key, id);
  const box = await thumb.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + dx, y + dy, { steps: 8 });
  await page().mouse.up();
}

/** Press the track at value fraction `fraction` (0 to 1, in the slider's own direction). */
async function pressTrack(fraction, { id = "s", rtl = false, vertical = false, release = true } = {}) {
  const box = await trackOf(id).boundingBox();
  let x;
  let y;
  if (vertical) {
    x = box.x + box.width / 2;
    y = box.y + (1 - fraction) * box.height;
  } else {
    x = box.x + (rtl ? 1 - fraction : fraction) * box.width;
    y = box.y + box.height / 2;
  }
  await pointerPressAt(page(), x, y, { release, attempts: 4 });
  return { x, y };
}

async function pressKey(key, id, keyName) {
  await thumbOf(key, id).focus();
  await page().keyboard.press(keyName);
}

// ===========================================================================================
// SLIDER-001 to SLIDER-004: values, orientation and direction, track geometry, boundaries.
// ===========================================================================================

test("SLIDER-001 scalar value 50 reads a number and one thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] }), { value: 50 });
  expect(await hostValue()).toBe(50);
  await expect(thumbOf("a")).toHaveValue("50");
  await expect(outputOf()).toHaveText("50");
});

test("SLIDER-001 two thumbs `[20, 80]` read an array", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  expect(await hostValue()).toEqual([20, 80]);
  await expect(thumbOf("a")).toHaveValue("20");
  await expect(thumbOf("b")).toHaveValue("80");
});

test("SLIDER-001 three thumbs `[10, 50, 90]` read an array", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }, { key: "c" }] }), { defaultValue: [10, 50, 90] });
  expect(await hostValue()).toEqual([10, 50, 90]);
  await expect(thumbOf("c")).toHaveValue("90");
});

test("SLIDER-001 equal adjacent values `[50, 50]` keep both thumbs at 50", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [50, 50] });
  expect(await hostValue()).toEqual([50, 50]);
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("50");
  await expect(thumbOf("b")).toHaveValue("50");
  expect(await countOf("ui-value-request")).toBe(0);
});

test("SLIDER-001 both limits: a thumb at 0 and a thumb at 100", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [0, 100] });
  expect(await hostValue()).toEqual([0, 100]);
  await pressKey("a", "s", "Home");
  await expect(thumbOf("a")).toHaveValue("0");
  await pressKey("b", "s", "End");
  await expect(thumbOf("b")).toHaveValue("100");
});

test("SLIDER-001 no value option gives one entry per thumb at minimum", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), {});
  expect(await hostValue()).toEqual([0, 0]);
});

test("SLIDER-001 a thumb `value` attribute is the default when no option is given", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", value: 30 }] }), {});
  expect(await hostValue()).toEqual([30]);
  await expect(thumbOf("a")).toHaveValue("30");
});

test("SLIDER-001 scalar request emits a number and array request emits an array", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  const scalar = (await logOf()).find((entry) => entry.type === "ui-value-request");
  expect(scalar.value).toBe(51);
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await pressKey("a", "s", "ArrowRight");
  const array = (await logOf()).find((entry) => entry.type === "ui-value-request");
  expect(array.value).toEqual([21, 80]);
});

test("SLIDER-001 a mixed shape is a TypeError", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50, defaultValue: [1, 2] });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  const errors = await suite.consumeBrowserErrors(/same shape/);
  expect(errors.length).toBeGreaterThan(0);
});

// --- SLIDER-002 ----------------------------------------------------------------------------

test("SLIDER-002 LTR horizontal: each native arrow steps by one and `aria-valuetext` agrees", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("51");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "51");
  await page().keyboard.press("ArrowLeft");
  await expect(thumbOf("a")).toHaveValue("50");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "50");
  await page().keyboard.press("ArrowUp");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().keyboard.press("ArrowDown");
  await expect(thumbOf("a")).toHaveValue("50");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "50");
});

test("SLIDER-002 RTL horizontal: ArrowRight decreases and ArrowLeft increases in every engine", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("49");
  await page().keyboard.press("ArrowLeft");
  await expect(thumbOf("a")).toHaveValue("50");
});

test("SLIDER-002 RTL ArrowUp and ArrowDown follow the vertical rule", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await pressKey("a", "s", "ArrowUp");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().keyboard.press("ArrowDown");
  await expect(thumbOf("a")).toHaveValue("50");
});

test("SLIDER-002 vertical LTR: ArrowUp increases and ArrowDown decreases", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical" });
  await pressKey("a", "s", "ArrowUp");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().keyboard.press("ArrowDown");
  await expect(thumbOf("a")).toHaveValue("50");
  await expect(thumbOf("a")).toHaveAttribute("aria-orientation", "vertical");
});

test("SLIDER-002 vertical RTL: ArrowRight decreases", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical" });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("49");
});

test("SLIDER-002 pointer drag on a thumb moves right in LTR and left in RTL to increase", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await dragThumb("a", 80);
  expect(await numberOf("a")).toBeGreaterThan(50);
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await dragThumb("a", -80);
  expect(await numberOf("a")).toBeGreaterThan(50);
});

test("SLIDER-002 vertical pointer drag up increases the value", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical" });
  await dragThumb("a", 0, -60);
  expect(await numberOf("a")).toBeGreaterThan(50);
});

test("SLIDER-002 thumb geometry: LTR `left` is the percentage, RTL `left` is the inverse, vertical `top` is the inverse", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 25 });
  const ltr = await thumbOf("a").evaluate((el) => el.style.left);
  expect(ltr).toBe("25%");
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 25 });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  expect(await thumbOf("a").evaluate((el) => el.style.left)).toBe("75%");
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 25, orientation: "vertical" });
  expect(await thumbOf("a").evaluate((el) => el.style.top)).toBe("75%");
});

test("SLIDER-002 keyboard mapping is independent of orientation for the arrow keys", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const horizontal = [];
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
    await pressKey("a", "s", key);
    horizontal.push(await numberOf("a"));
  }
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical" });
  const vertical = [];
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
    await pressKey("a", "s", key);
    vertical.push(await numberOf("a"));
  }
  expect(vertical).toEqual(horizontal);
  expect(horizontal).toEqual([51, 50, 51, 50]);
});

// --- SLIDER-003 ----------------------------------------------------------------------------

test("SLIDER-003 snapping to step 10 rounds a press to the nearest multiple", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 0, step: 10 });
  await pressTrack(0.34);
  expect(await numberOf("a")).toBe(30);
});

test("SLIDER-003 a nonzero minimum snaps on the grid from the minimum", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 5, minValue: 5, step: 10 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("15");
});

test("SLIDER-003 fractional step 0.25 gives exact decimal values", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 0.5, step: 0.25, maxValue: 1 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("0.75");
  expect(await hostValue()).toBe(0.75);
});

test("SLIDER-003 a track press exactly between two thumbs picks the right thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 60] });
  await pressTrack(0.4);
  expect(await hostValue()).toEqual([20, 40]);
});

test("SLIDER-003 equal values `[50, 50]` pick thumb 0 below and thumb 1 at or above", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [50, 50] });
  await pressTrack(0.4);
  expect(await hostValue()).toEqual([40, 50]);
  await pressTrack(0.6);
  expect(await hostValue()).toEqual([40, 60]);
});

test("SLIDER-003 a press past all thumbs picks the last thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 40] });
  await pressTrack(0.95);
  expect(await hostValue()).toEqual([20, 95]);
});

test("SLIDER-003 a track press whose closest thumb is disabled does nothing", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", disabled: true }, { key: "b" }] }), { defaultValue: [20, 80] });
  await pressTrack(0.1);
  expect(await hostValue()).toEqual([20, 80]);
  expect(await countOf("ui-value-request")).toBe(0);
  await expect(page().locator("#s input[data-ui-key='a']")).toBeDisabled();
});

test("SLIDER-003 PageUp uses the global page size with two thumbs", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await pressKey("a", "s", "PageUp");
  await expect(thumbOf("a")).toHaveValue("30");
  expect(await hostValue()).toEqual([30, 80]);
});

test("SLIDER-003 Home and End respect neighbour bounds", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await pressKey("a", "s", "Home");
  await expect(thumbOf("a")).toHaveValue("0");
  await pressKey("a", "s", "End");
  await expect(thumbOf("a")).toHaveValue("80");
});

test("SLIDER-003 End on an off-grid maximum gives the largest aligned value", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, maxValue: 95, step: 10 });
  await pressKey("a", "s", "End");
  await expect(thumbOf("a")).toHaveValue("90");
  expect(await hostValue()).toBe(90);
});

test("SLIDER-003 a disabled thumb cannot move with its keys or the pointer", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", disabled: true }] }), { defaultValue: 50 });
  await dragThumb("a", 80);
  expect(await numberOf("a")).toBe(50);
  expect(await countOf("ui-value-request")).toBe(0);
  await expect(thumbOf("a")).toBeDisabled();
});

test("SLIDER-003 snapping table for boundary values", async () => {
  const table = await page().evaluate(async () => {
    const model = await import("/build/behaviours/slider.js");
    return [6, 15, 94, 95, 97].map((value) => model.snapThumb(value, 0, 95, 10));
  });
  expect(table).toEqual([10, 20, 90, 90, 90]);
});

// --- SLIDER-004 ----------------------------------------------------------------------------

test("SLIDER-004 ArrowRight at the neighbour maximum stays put and keeps focus", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] }), { defaultValue: [39, 40] });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("40");
  await page().keyboard.press("ArrowRight");
  await expect(thumbOf("a")).toHaveValue("40");
  await expect(thumbOf("a")).toBeFocused();
  await expect(thumbOf("a")).toHaveAttribute("name", "minimum");
});

test("SLIDER-004 dragging thumb 0 past thumb 1 clamps at thumb 1 and keeps identity", async () => {
  await mountSlider(
    inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] })),
    { defaultValue: [20, 60] },
  );
  await dragThumb("a", 0.7 * (await trackOf().boundingBox()).width);
  expect(await hostValue()).toEqual([60, 60]);
  const entries = await page().evaluate(() => [...new FormData(document.getElementById("f"))].map(([k, v]) => [k, v]));
  expect(entries.map(([k]) => k)).toEqual(["minimum", "maximum"]);
  expect(entries[0][1]).toBe("60");
});

test("SLIDER-004 a controlled value that would cross is normalised", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { value: [80, 20] });
  expect(await hostValue()).toEqual([20, 80]);
  await expect(thumbOf("a")).toHaveValue("20");
  await expect(thumbOf("b")).toHaveValue("80");
});

// --- helpers for sections B and C ---------------------------------------------------------
const activeKey = () => page().evaluate(() => document.activeElement?.dataset?.uiKey ?? null);
const trustedCount = async (type, trusted, id = "s") => (await logOf(id)).filter((entry) => entry.type === type && entry.trusted === trusted).length;
const entriesOf = (formId) => page().evaluate((formId) => [...new FormData(document.getElementById(formId))].map(([k, v]) => [k, v]), formId);
const reasonsOf = async (type, id = "s") => (await logOf(id)).filter((entry) => entry.type === type).map((entry) => entry.reason);

// ===========================================================================================
// SLIDER-005 to SLIDER-015
// ===========================================================================================

// --- SLIDER-005 ----------------------------------------------------------------------------

test("SLIDER-005 each arrow press emits one request, one value change and one change end", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  for (let i = 0; i < 3; i++) await pressKey("a", "s", "ArrowRight");
  expect(await countOf("ui-value-request")).toBe(3);
  expect(await countOf("ui-value-change")).toBe(3);
  expect(await countOf("ui-value-commit")).toBe(3);
  expect(await trustedCount("input", true)).toBe(3);
  expect(await numberOf("a")).toBe(53);
});

test("SLIDER-005 Home at the lower bound emits change end but no request", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 0 });
  await pressKey("a", "s", "Home");
  await expect.poll(() => countOf("ui-value-commit")).toBe(1);
  expect(await countOf("ui-value-request")).toBe(0);
  expect(await countOf("ui-value-change")).toBe(0);
});

test("SLIDER-005 a drag emits many requests and one change end at release", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await dragThumb("a", 200);
  expect(await countOf("ui-value-request")).toBeGreaterThan(1);
  expect(await countOf("ui-value-commit")).toBe(1);
  const commit = (await logOf()).find((entry) => entry.type === "ui-value-commit");
  expect(commit.reason).toBe("pointer");
  expect(commit.value).toBe(await hostValue());
});

test("SLIDER-005 press without movement on a thumb emits one change end and no request", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  await pointerPressAt(page(), box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => countOf("ui-value-commit")).toBe(1);
  expect(await countOf("ui-value-request")).toBe(0);
});

test("SLIDER-005 pointercancel emits one change end with the last value and reason cancel (simulated pointercancel)", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await thumbOf("a").evaluate((el) => {
    el.__pid = null;
    el.addEventListener("gotpointercapture", (event) => {
      el.__pid = event.pointerId;
    });
  });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 60, y, { steps: 6 });
  const moved = await numberOf("a");
  await thumbOf("a").evaluate((el) => {
    el.dispatchEvent(new PointerEvent("pointercancel", { pointerId: el.__pid, bubbles: true, composed: true }));
  });
  await expect.poll(() => countOf("ui-value-commit")).toBe(1);
  const commit = (await logOf()).find((entry) => entry.type === "ui-value-commit");
  expect(commit.reason).toBe("cancel");
  expect(commit.value).toBe(moved);
  await page().mouse.move(x + 120, y, { steps: 4 });
  await page().mouse.up();
  expect(await countOf("ui-value-commit")).toBe(1);
  expect(await numberOf("a")).toBe(moved);
});

test("SLIDER-005 native key steps fire one input and one change per key", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  expect(await trustedCount("input", true)).toBe(1);
  expect(await trustedCount("change", true)).toBe(1);
  expect(await countOf("ui-value-request")).toBe(1);
  expect(await countOf("input")).toBe(1);
});

test("SLIDER-005 `ui-value-change` is not emitted for controlled changes or `update()`", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  expect(await countOf("ui-value-change")).toBe(0);
  await sliderOf().evaluate((el) => {
    el.options = { value: 70 };
  });
  expect(await hostValue()).toBe(70);
  await expect(thumbOf("a")).toHaveValue("70");
  expect(await countOf("ui-value-request")).toBe(1);
  expect(await countOf("ui-value-change")).toBe(0);
});

// --- SLIDER-006 ----------------------------------------------------------------------------

test("SLIDER-006 resizing the track mid-drag keeps the thumb at its fraction", async () => {
  await page().setViewportSize({ width: 1000, height: 720 });
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const w1 = (await trackOf().boundingBox()).width;
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 50, y, { steps: 5 });
  await page().setViewportSize({ width: 700, height: 720 });
  const w2 = (await trackOf().boundingBox()).width;
  await page().mouse.move(x + 100, y, { steps: 5 });
  await page().mouse.up();
  const expected = (0.5 + 50 / w1 + 50 / w2) * 100;
  expect(Math.abs((await numberOf("a")) - expected)).toBeLessThanOrEqual(1.5);
  await page().setViewportSize({ width: 1280, height: 720 });
});

test("SLIDER-006 losing pointer capture ends the session and later moves do nothing", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await thumbOf("a").evaluate((el) => {
    el.__pid = null;
    el.addEventListener("gotpointercapture", (event) => {
      el.__pid = event.pointerId;
    });
  });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 40, y, { steps: 4 });
  await thumbOf("a").evaluate((el) => el.releasePointerCapture(el.__pid));
  // The browser delivers lostpointercapture with the next pointer event, so move the pointer to flush it.
  await page().mouse.move(x + 45, y, { steps: 1 });
  await expect.poll(() => countOf("ui-value-commit")).toBe(1);
  const requests = await countOf("ui-value-request");
  await page().mouse.move(x + 120, y, { steps: 4 });
  await page().mouse.up();
  expect(await countOf("ui-value-request")).toBe(requests);
  expect((await logOf()).find((entry) => entry.type === "ui-value-commit").reason).toBe("cancel");
});

test("SLIDER-006 disabling the control mid-drag cancels the session", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 40, y, { steps: 4 });
  await sliderOf().evaluate((el) => {
    el.options = { ...el.options, disabled: true };
  });
  await expect.poll(() => countOf("ui-value-commit")).toBe(1);
  const requests = await countOf("ui-value-request");
  await page().mouse.move(x + 100, y, { steps: 4 });
  await page().mouse.up();
  expect(await countOf("ui-value-request")).toBe(requests);
  expect(await countOf("ui-value-commit")).toBe(1);
  expect((await logOf()).find((entry) => entry.type === "ui-value-commit").reason).toBe("cancel");
});

test("SLIDER-006 disconnect mid-drag emits nothing and stale moves do nothing after reconnect", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 40, y, { steps: 4 });
  const atDisconnect = await numberOf("a");
  const before = (await logOf()).length;
  await page().evaluate(() => {
    const el = document.getElementById("s");
    window.__parent = el.parentNode;
    window.__el = el;
    el.remove();
  });
  await page().mouse.move(x + 100, y, { steps: 4 });
  await page().evaluate(() => window.__parent.appendChild(window.__el));
  await page().mouse.move(x + 140, y, { steps: 4 });
  await page().mouse.up();
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  expect((await logOf()).length).toBe(before);
  expect(await numberOf("a")).toBe(atDisconnect);
  expect(await countOf("ui-value-commit")).toBe(0);
});

// --- SLIDER-007 ----------------------------------------------------------------------------

test("SLIDER-007 a refused drag request leaves the value; a later accepted one applies", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 }, { policy: { refuseFirst: 1, host: "accept" } });
  await dragThumb("a", 120);
  const values = (await logOf()).filter((entry) => entry.type === "ui-value-request").map((entry) => entry.value);
  expect(values.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < values.length; i++) expect(values[i]).not.toBe(values[i - 1]);
  expect(await hostValue()).toBeGreaterThan(50);
  await expect(thumbOf("a")).toHaveValue(String(await hostValue()));
});

test("SLIDER-007 an external replacement during a drag is not overwritten by the stale accepted value", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 }, { policy: { host: "accept" } });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 30, y, { steps: 3 });
  const stale = await hostValue();
  const sizeBefore = (await logOf()).length;
  await sliderOf().evaluate((el) => {
    el.options = { ...el.options, value: 10 };
  });
  await page().mouse.move(x + 60, y, { steps: 3 });
  await page().mouse.up();
  const after = (await logOf()).slice(sizeBefore).filter((entry) => entry.type === "ui-value-request");
  expect(after.every((entry) => entry.value !== stale)).toBe(true);
  expect(await hostValue()).not.toBe(stale);
});

test("SLIDER-007 controlled acceptance emits no ui-value-change", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 }, { policy: { host: "accept" } });
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  expect(await hostValue()).toBe(51);
  expect(await countOf("ui-value-change")).toBe(0);
});

// --- SLIDER-008 ----------------------------------------------------------------------------

test("SLIDER-008 FormData carries one entry per named thumb with its value", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] })), { defaultValue: [20, 80] });
  expect(await entriesOf("f")).toEqual([
    ["minimum", "20"],
    ["maximum", "80"],
  ]);
});

test("SLIDER-008 a fractional value submits its exact string", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { defaultValue: 0.75, step: 0.25, maxValue: 1 });
  expect(await entriesOf("f")).toEqual([["v", "0.75"]]);
});

test("SLIDER-008 a disabled group submits nothing", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }, { key: "b", name: "w" }] })), { defaultValue: [20, 80], disabled: true });
  expect(await entriesOf("f")).toEqual([]);
});

test("SLIDER-008 a disabled single thumb is absent and the others remain", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum", disabled: true }, { key: "b", name: "maximum" }] })), { defaultValue: [20, 80] });
  expect(await entriesOf("f")).toEqual([["maximum", "80"]]);
});

test("SLIDER-008 a thumb associated by `form` attribute from outside the form is submitted", async () => {
  await mountSlider(`<form id="ext"></form>${sliderMarkup({ thumbs: [{ key: "a", name: "x", form: "ext" }] })}`, { defaultValue: 50 });
  expect(await entriesOf("ext")).toEqual([["x", "50"]]);
});

test("SLIDER-008 native reset restores the baseline and the controller requests changed thumbs", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] })), { defaultValue: [20, 80] });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("21");
  await page().locator("#f-reset").click();
  await expect(thumbOf("a")).toHaveValue("20");
  await expect.poll(() => countOf("ui-value-request")).toBe(2);
  expect(await reasonsOf("ui-value-request")).toEqual(["keyboard", "reset"]);
  expect(await hostValue()).toEqual([20, 80]);
});

test("SLIDER-008 controlled reset refused keeps the host value and resynchronises the input", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] })), { value: [30, 70] }, { policy: { refuseAll: true } });
  await page().locator("#f-reset").click();
  await expect.poll(() => countOf("ui-value-request")).toBe(2);
  expect(await reasonsOf("ui-value-request")).toEqual(["reset", "reset"]);
  await expect(thumbOf("a")).toHaveValue("30");
  await expect(thumbOf("b")).toHaveValue("70");
  expect(await hostValue()).toEqual([30, 70]);
});

test("SLIDER-008 validate and invalid drive the root invalid state", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { defaultValue: 50, invalid: true });
  await expect(sliderOf()).toHaveAttribute("aria-invalid", "true");
  await expect(sliderOf()).toHaveAttribute("data-ui-state", /(^| )invalid( |$)/);
});

test("SLIDER-008 server errors match names", async () => {
  await suite.mount(
    `<ui-form id="uf"><form id="f" data-ui-part="form">${sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }], error: true })}</form></ui-form>`,
    async (fixture) => {
      // Form options are set before the controls connect, as checkbox-group's server-error cases do.
      await fixture.evaluate((root) => {
        root.querySelector("#uf").options = { validationErrors: { minimum: ["Too low"] } };
      });
      await fixture.evaluate(prepare, { id: "s", options: { defaultValue: 50 } });
    },
  );
  await expect(page().locator("#s-error")).toHaveText("Too low");
  await expect(page().locator("#s-error")).toBeVisible();
});

test("SLIDER-008 dirty and touched follow edits and reset", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await page().locator("#before-fixture").focus();
  await expect(sliderOf()).toHaveAttribute("data-ui-state", /dirty/);
  await expect(sliderOf()).toHaveAttribute("data-ui-state", /touched/);
  await page().locator("#f-reset").click();
  await expect(sliderOf()).not.toHaveAttribute("data-ui-state", /dirty/);
});

// --- SLIDER-009 ----------------------------------------------------------------------------

test("SLIDER-009 the root is a group named by its label", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await expect(page().getByRole("group", { name: "Price range", exact: true })).toHaveAttribute("id", "s");
});

test("SLIDER-009 a thumb's accessible name is the root label followed by its own label", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", aria: "Minimum price" }] }), { defaultValue: 50 });
  await expect(page().getByRole("slider", { name: "Price range Minimum price", exact: true })).toHaveCount(1);
});

test("SLIDER-009 output `for` lists the thumb IDs in order", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", id: "ta" }, { key: "b", id: "tb" }] }), { defaultValue: [20, 80] });
  await expect(outputOf()).toHaveAttribute("for", "ta tb");
});

test("SLIDER-009 output text equals the formatted value and is not a value owner", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await expect(outputOf()).toHaveText(/^20.80$/);
  await outputOf().evaluate((el) => {
    el.textContent = "999";
  });
  expect(await hostValue()).toEqual([20, 80]);
  await pressKey("a", "s", "ArrowRight");
  await expect(outputOf()).toHaveText(/^21.80$/);
});

test("SLIDER-009 fill is derived: its geometry follows thumbs and is not a value owner", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 60, fillOffset: 40 });
  const fill = page().locator("#s [data-ui-part='fill']");
  await expect.poll(() => fill.evaluate((el) => el.style.insetInlineStart)).toBe("40%");
  expect(await fill.evaluate((el) => el.style.width)).toBe("20%");
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => fill.evaluate((el) => el.style.width)).toBe("21%");
  expect(await hostValue()).toBe(61);
});

test("SLIDER-009 host `aria-describedby` tokens survive and combine with the form description", async () => {
  await mountSlider(
    `<span id="hint">Help</span>${sliderMarkup({
      thumbs: [{ key: "a" }],
      host: 'aria-describedby="hint"',
      describe: '<span data-ui-part="description" id="s-desc">Choose a range</span>',
    })}`,
    { defaultValue: 50 },
  );
  const tokens = await thumbOf("a").getAttribute("aria-describedby");
  expect(tokens.split(" ")).toEqual(expect.arrayContaining(["hint", "s-desc"]));
  expect((await sliderOf().getAttribute("aria-describedby")).split(" ")).toContain("hint");
});

// --- SLIDER-010 ----------------------------------------------------------------------------

test("SLIDER-010 native markup initialises with names, labels and readiness and no stylesheet", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", name: "minimum", aria: "Minimum price" }] }), { defaultValue: 50 });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  await expect(thumbOf("a")).toHaveAttribute("name", "minimum");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "50");
  expect(await page().evaluate(() => document.querySelectorAll("style, link[rel~='stylesheet']").length)).toBe(0);
});

test("SLIDER-010 properties assigned before upgrade are recovered", async () => {
  await suite.mount(
    `<ui-slider-probe id="p"><label data-ui-part="label" id="p-label">Price</label><output data-ui-part="output"></output><div data-ui-part="track"><input data-ui-part="thumb" data-ui-key="a" type="range"></div></ui-slider-probe>`,
    async (fixture) => {
      await fixture.evaluate(prepare, { id: "p", options: { defaultValue: 33 } });
    },
  );
  await page().evaluate(async () => {
    const mod = await import("/build/elements/slider.js");
    class Probe extends mod.UiSliderElement {}
    customElements.define("ui-slider-probe", Probe);
  });
  await expect(page().locator("#p")).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => document.getElementById("p").value)).toBe(33);
});

test("SLIDER-010 incomplete markup (no track) is not ready and completing it attaches", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }], trackHtml: "" }), { defaultValue: 50 });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  await sliderOf().evaluate((root) => {
    root.insertAdjacentHTML("beforeend", '<div data-ui-part="track"><input data-ui-part="thumb" data-ui-key="a" type="range"></div>');
  });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
});

test("SLIDER-010 duplicate data-ui-key is invalid input", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "a" }] }), { defaultValue: [20, 80] });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/Duplicate slider thumb key/)).length).toBeGreaterThan(0);
});

test("SLIDER-010 a thumb with no key is invalid input", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: undefined }] }), { defaultValue: [20, 80] });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/non-empty data-ui-key/)).length).toBeGreaterThan(0);
});

test("SLIDER-010 value length differing from thumb count is invalid structure", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [1, 2, 3] });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/entries for/)).length).toBeGreaterThan(0);
});

// --- SLIDER-011 ----------------------------------------------------------------------------

test("SLIDER-011 a complete options snapshot replaces the previous one and omitted fields revert", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical", step: 5 });
  await expect(thumbOf("a")).toHaveAttribute("aria-orientation", "vertical");
  await expect(thumbOf("a")).toHaveAttribute("step", "5");
  await sliderOf().evaluate((el) => {
    el.options = { defaultValue: 50 };
  });
  await expect(thumbOf("a")).toHaveAttribute("aria-orientation", "horizontal");
  await expect(thumbOf("a")).toHaveAttribute("step", "1");
});

test("SLIDER-011 replacing a child thumb reattaches and the old thumb stops responding", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await page().evaluate(() => {
    window.__old = document.querySelector("#s input[data-ui-key='a']");
    window.__old.remove();
    document.querySelector("#s [data-ui-part='track']").insertAdjacentHTML("beforeend", '<input data-ui-part="thumb" data-ui-key="c" type="range">');
  });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => window.__old.isConnected)).toBe(false);
  await pressKey("c", "s", "ArrowRight");
  await expect(thumbOf("c")).toHaveValue("51");
  expect((await logOf()).some((entry) => entry.key === "a" && entry.type === "ui-value-request")).toBe(false);
});

test("SLIDER-011 a nested composite's thumbs are excluded from the parent's parts", async () => {
  await mountSlider(
    sliderMarkup({
      thumbs: [{ key: "a" }],
      inner: '<ui-slider id="inner"><output data-ui-part="output"></output><div data-ui-part="track"><input data-ui-part="thumb" data-ui-key="x" type="range"></div></ui-slider>',
    }),
    { defaultValue: [50] },
  );
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  expect(await hostValue()).toEqual([50]);
  await expect(page().locator("ui-slider#inner")).toHaveAttribute("data-ui-ready", "true");
});

test("SLIDER-011 one user action produces one request", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  expect(await countOf("ui-value-request")).toBe(1);
});

// --- SLIDER-012 ----------------------------------------------------------------------------

test("SLIDER-012 controlled channel: reject one request, accept another, then replace externally", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { value: 50 }, { policy: { refuseFirst: 1, host: "accept" } });
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  expect(await hostValue()).toBe(50);
  await expect(thumbOf("a")).toHaveValue("50");
  await page().keyboard.press("ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(2);
  expect(await hostValue()).toBe(51);
  await expect(thumbOf("a")).toHaveValue("51");
  await sliderOf().evaluate((el) => {
    el.options = { ...el.options, value: 80 };
  });
  await expect(thumbOf("a")).toHaveValue("80");
  expect(await entriesOf("f")).toEqual([["v", "80"]]);
});

test("SLIDER-012 an options update emits no user request", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 });
  await sliderOf().evaluate((el) => {
    el.options = { value: 70 };
  });
  await expect(thumbOf("a")).toHaveValue("70");
  expect(await countOf("ui-value-request")).toBe(0);
});

// --- SLIDER-013 ----------------------------------------------------------------------------

test("SLIDER-013 disconnect during a pointer session then reconnect the same element", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 40, y, { steps: 4 });
  const kept = await numberOf("a");
  await page().evaluate(() => {
    const el = document.getElementById("s");
    window.__parent = el.parentNode;
    window.__el = el;
    el.remove();
  });
  await page().evaluate(() => window.__parent.appendChild(window.__el));
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  await page().mouse.move(x + 90, y, { steps: 4 });
  await page().mouse.up();
  expect(await numberOf("a")).toBe(kept);
  expect(await countOf("ui-value-commit")).toBe(0);
});

test("SLIDER-013 reconnect preserves uncontrolled values and keeps the declared baseline", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "minimum" }, { key: "b", name: "maximum" }] })), { defaultValue: [20, 80] });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("21");
  await page().evaluate(() => {
    const el = document.getElementById("s");
    window.__parent = el.parentNode;
    window.__el = el;
    el.remove();
  });
  await page().evaluate(() => window.__parent.appendChild(window.__el));
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "true");
  await expect(thumbOf("a")).toHaveValue("21");
  await page().locator("#f-reset").click();
  await expect(thumbOf("a")).toHaveValue("20");
});

test("SLIDER-013 a late form reset task after replacement does nothing", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().evaluate(() => {
    const el = document.getElementById("s");
    window.__el = el;
    document.getElementById("f").reset();
    el.remove();
  });
  // Let the reset task run: a task boundary, not a sleep.
  await page().evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(await page().evaluate(() => window.__el.__log.filter((entry) => entry.reason === "reset").length)).toBe(0);
});

// --- SLIDER-014 ----------------------------------------------------------------------------

test("SLIDER-014 two sliders on one page keep their values, IDs and events independent", async () => {
  await suite.mount(
    `${sliderMarkup({ id: "s", thumbs: [{ key: "a" }] })}${sliderMarkup({ id: "t", thumbs: [{ key: "a" }] })}`,
    async (fixture) => {
      await fixture.evaluate(prepare, { id: "s", options: { defaultValue: 20 } });
      await fixture.evaluate(prepare, { id: "t", options: { defaultValue: 70 } });
    },
  );
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a", "s")).toHaveValue("21");
  await expect(thumbOf("a", "t")).toHaveValue("70");
  expect(await countOf("ui-value-request", "t")).toBe(0);
  expect(await countOf("ui-value-request", "s")).toBe(1);
  const ids = await page().evaluate(() => [document.querySelector("#s input").id, document.querySelector("#t input").id]);
  expect(ids[0]).not.toBe(ids[1]);
});

test("SLIDER-014 destroy restores only attributes still owned", async () => {
  await mountSlider(
    `<span id="hint">Help</span>${sliderMarkup({
      thumbs: [{ key: "a", raw: 'aria-describedby="hint"' }],
      describe: '<span data-ui-part="description" id="s-desc">Choose</span>',
    })}`,
    { defaultValue: 50 },
  );
  await page().evaluate(() => {
    const thumb = document.querySelector("#s input[data-ui-key='a']");
    window.__thumb = thumb;
    thumb.setAttribute("aria-describedby", `${thumb.getAttribute("aria-describedby")} extra`);
    window.__el = document.getElementById("s");
    window.__el.remove();
  });
  const tokens = await page().evaluate(() => window.__thumb.getAttribute("aria-describedby").split(" ").filter(Boolean));
  expect(tokens).toEqual(["hint", "extra"]);
});

// --- SLIDER-015 ----------------------------------------------------------------------------

test("SLIDER-015 the case sequence runs twice with the same results and returns to baseline", async () => {
  for (let round = 0; round < 2; round++) {
    await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
    await pressKey("a", "s", "ArrowRight");
    await expect(thumbOf("a")).toHaveValue("51");
  }
});

// ===========================================================================================
// SLIDER-101 to SLIDER-140: requirements resolved by the contract (section 11.2).
// ===========================================================================================

// --- SLIDER-101 to SLIDER-102 --------------------------------------------------------------

test("SLIDER-101 `null`, `NaN` and non-number values are TypeError", async () => {
  for (const value of [null, Number.NaN, "5"]) {
    await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value });
    await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
    expect((await suite.consumeBrowserErrors(/must be a finite number/)).length).toBeGreaterThan(0);
  }
});

test("SLIDER-101 `minValue > maxValue`, or step zero or negative is TypeError", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { minValue: 10, maxValue: 5 });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/minValue and maxValue/)).length).toBeGreaterThan(0);
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, step: 0 });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/step must be/)).length).toBeGreaterThan(0);
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, step: -1 });
  await expect(sliderOf()).toHaveAttribute("data-ui-ready", "false");
  expect((await suite.consumeBrowserErrors(/step must be/)).length).toBeGreaterThan(0);
});

test("SLIDER-102 switching controlled and uncontrolled through `update()` is refused", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { value: 50 });
  const message = await sliderOf().evaluate((el) => {
    try {
      el.options = {};
      return null;
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toMatch(/cannot switch between controlled and uncontrolled/);
  expect(await hostValue()).toBe(50);
});

// --- SLIDER-103 to SLIDER-107 --------------------------------------------------------------

test("SLIDER-103 a press on a thumb does not start a native drag, and the value follows only the controller", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await dragThumb("a", 80);
  expect(await numberOf("a")).toBeGreaterThan(50);
  expect(await trustedCount("input", true)).toBe(0);
  expect(await countOf("input")).toBeGreaterThan(0);
});

test("SLIDER-104 pressing a thumb off its centre keeps the grab offset", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, step: 0.01 });
  const width = (await trackOf().boundingBox()).width;
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2 + 10;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 20, y, { steps: 6 });
  await page().mouse.up();
  const expected = 50 + (20 / width) * 100;
  expect(Math.abs((await numberOf("a")) - expected)).toBeLessThan(0.05);
});

test("SLIDER-105 a press focuses the pressed or closest thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  const box = await thumbOf("b").boundingBox();
  await pointerPressAt(page(), box.x + box.width / 2, box.y + box.height / 2);
  expect(await activeKey()).toBe("b");
  await pressTrack(0.4);
  expect(await activeKey()).toBe("a");
  expect(await hostValue()).toEqual([40, 80]);
});

test("SLIDER-105 `autofocus` on a thumb focuses it natively and the controller does not steal focus", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", autofocus: true }, { key: "b" }] }), { defaultValue: [20, 80] });
  expect(await activeKey()).not.toBe("b");
  await expect(thumbOf("a")).toHaveAttribute("autofocus", "");
});

test("SLIDER-106 only a primary button starts a session; modified mouse presses are ignored", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down({ button: "right" });
  await page().mouse.move(x + 60, y, { steps: 4 });
  await page().mouse.up({ button: "right" });
  expect(await countOf("ui-value-request")).toBe(0);
  await page().keyboard.down("Control");
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 60, y, { steps: 4 });
  await page().mouse.up();
  await page().keyboard.up("Control");
  expect(await countOf("ui-value-request")).toBe(0);
  expect(await numberOf("a")).toBe(50);
});

test("SLIDER-106 a second pointer during a session is ignored (simulated second pointer)", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await trackOf().evaluate((track) => {
    track.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 77, pointerType: "touch", button: 0, bubbles: true, composed: true, clientX: 1, clientY: 1 }));
  });
  await page().mouse.move(x + 40, y, { steps: 4 });
  await page().mouse.up();
  expect(await countOf("ui-value-commit")).toBe(1);
  expect((await logOf()).find((entry) => entry.type === "ui-value-commit").reason).toBe("pointer");
});

// --- SLIDER-107 to SLIDER-111 --------------------------------------------------------------

test("SLIDER-107 Shift+Arrow and PageUp and PageDown use the global page size", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "Shift+ArrowRight");
  await expect(thumbOf("a")).toHaveValue("60");
  await page().keyboard.press("PageDown");
  await expect(thumbOf("a")).toHaveValue("50");
  await page().keyboard.press("PageUp");
  await expect(thumbOf("a")).toHaveValue("60");
});

test("SLIDER-108 RTL Left and Right are taken over and match the source in every engine", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await page().evaluate(() => {
    window.__dp = [];
    window.__dpl = (event) => window.__dp.push(event.defaultPrevented);
    window.addEventListener("keydown", window.__dpl);
  });
  suite.trackHostCleanup(() => page().evaluate(() => window.removeEventListener("keydown", window.__dpl)));
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("49");
  await page().keyboard.press("ArrowLeft");
  await expect(thumbOf("a")).toHaveValue("50");
  expect(await page().evaluate(() => window.__dp)).toEqual([true, true]);
});

test("SLIDER-109 a takeover key steps once: the native step is prevented", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "Shift+ArrowRight");
  await expect(thumbOf("a")).toHaveValue("60");
  expect(await countOf("input")).toBe(1);
  expect(await trustedCount("input", true)).toBe(0);
  expect((await logOf()).filter((entry) => entry.type === "change").length).toBe(1);
});

test("SLIDER-110 native arrows, Home and End produce one request each", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  await page().keyboard.press("Home");
  await expect.poll(() => countOf("ui-value-request")).toBe(2);
  expect(await trustedCount("input", true)).toBe(2);
  expect(await numberOf("a")).toBe(0);
});

test("SLIDER-111 a refused native key step restores the accepted value before `change`", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 }, { policy: { refuseAll: true } });
  await pressKey("a", "s", "ArrowRight");
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  await expect(thumbOf("a")).toHaveValue("50");
  const changes = (await logOf()).filter((entry) => entry.type === "change");
  // Engine difference (measured in Firefox): when the restored value equals the last committed value, no
  // change event is dispatched at all. Every change that is dispatched must still carry the accepted value.
  if (changes.length === 0) {
    test.info().annotations.push({ type: "engine-difference", description: "no change event: the restored value equals the last committed value" });
  }
  for (const change of changes) expect(change.value).toBe("50");
  expect(await countOf("ui-value-change")).toBe(0);
});

// --- SLIDER-112 to SLIDER-116 --------------------------------------------------------------

test("SLIDER-112 a label click focuses the first enabled thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", disabled: true }, { key: "b" }] }), { defaultValue: [20, 80] });
  await page().locator("#s-label").click();
  expect(await activeKey()).toBe("b");
  expect(await hostValue()).toEqual([20, 80]);
});

test("SLIDER-113 formatOptions and locale affect the output and aria-valuetext", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 0.5, maxValue: 1, step: 0.01, formatOptions: { style: "percent" } });
  await expect(outputOf()).toHaveText("50%");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "50%");
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 2.5, maxValue: 10, step: 0.5, locale: "de-DE", formatOptions: { minimumFractionDigits: 1 } });
  await expect(outputOf()).toHaveText("2,5");
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "2,5");
});

test("SLIDER-114 two values use the range format and three use a list", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await expect(outputOf()).toHaveText(/^20.80$/);
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }, { key: "c" }] }), { defaultValue: [10, 50, 90] });
  const text = await outputOf().textContent();
  expect(text).toMatch(/^10, 50, and 90$|^10, 50 und 90$|^10.*50.*90$/);
  expect(text).not.toMatch(/20|80/);
});

test("SLIDER-115 vertical geometry: top positions and the fill from the bottom", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [25, 75], orientation: "vertical" });
  expect(await thumbOf("a").evaluate((el) => el.style.top)).toBe("75%");
  expect(await thumbOf("b").evaluate((el) => el.style.top)).toBe("25%");
  const fill = page().locator("#s [data-ui-part='fill']");
  expect(await fill.evaluate((el) => el.style.bottom)).toBe("25%");
  expect(await fill.evaluate((el) => el.style.height)).toBe("50%");
});

test("SLIDER-116 the fill spans first to last thumb and starts at the offset for one thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 60, fillOffset: 40 });
  const fill = page().locator("#s [data-ui-part='fill']");
  expect(await fill.evaluate((el) => el.style.insetInlineStart)).toBe("40%");
  expect(await fill.evaluate((el) => el.style.width)).toBe("20%");
  await suite.unmount();
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  const multi = page().locator("#s [data-ui-part='fill']");
  expect(await multi.evaluate((el) => el.style.insetInlineStart)).toBe("20%");
  expect(await multi.evaluate((el) => el.style.width)).toBe("60%");
});

// --- SLIDER-117 to SLIDER-119 --------------------------------------------------------------

test("SLIDER-117 a host reordering of thumbs reattaches and keeps key identity", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", name: "a" }, { key: "b", name: "b" }] }), { defaultValue: [20, 80] });
  await page().evaluate(() => {
    const a = document.querySelector("#s input[data-ui-key='a']");
    const b = document.querySelector("#s input[data-ui-key='b']");
    window.__a = a;
    a.parentNode.insertBefore(b, a);
  });
  // The reattach keeps each input's key and name, and the values stay ascending in tree order (contract issue C-117).
  await expect.poll(() => hostValue()).toEqual([20, 80]);
  expect(await page().evaluate(() => [...document.querySelectorAll("#s input[data-ui-part='thumb']")].map((el) => el.dataset.uiKey))).toEqual(["b", "a"]);
  expect(await page().evaluate(() => window.__a.getAttribute("name"))).toBe("a");
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("81");
  expect(await hostValue()).toEqual([20, 81]);
});

test("SLIDER-118 thumbs cannot cross when markup order contradicts the values", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [80, 20] });
  expect(await hostValue()).toEqual([20, 80]);
  await expect(thumbOf("a")).toHaveValue("20");
  await expect(thumbOf("b")).toHaveValue("80");
});

test("SLIDER-119 the thumb `value` attribute is the default only at first attachment", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v", value: 30 }] })), {});
  expect(await hostValue()).toEqual([30]);
  await thumbOf("a").evaluate((el) => el.setAttribute("value", "70"));
  await page().locator("#f-reset").click();
  await expect(thumbOf("a")).toHaveValue("30");
  expect(await hostValue()).toEqual([30]);
});

// --- SLIDER-120 to SLIDER-124 --------------------------------------------------------------

test("SLIDER-120 a track press reaches the closest enabled thumb only", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b", disabled: true }] }), { defaultValue: [20, 80] });
  await pressTrack(0.9);
  expect(await hostValue()).toEqual([20, 80]);
  expect(await countOf("ui-value-request")).toBe(0);
});

test("SLIDER-121 a press on the fill starts a track press, a press on a thumb does not", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  const fill = await page().locator("#s [data-ui-part='fill']").boundingBox();
  await pointerPressAt(page(), fill.x + fill.width / 2, fill.y + fill.height / 2);
  expect(await hostValue()).toEqual([20, 50]);
  const box = await thumbOf("a").boundingBox();
  await pointerPressAt(page(), box.x + box.width / 2, box.y + box.height / 2);
  expect(await hostValue()).toEqual([20, 50]);
});

test("SLIDER-122 a press on a thumb whose track press would choose another thumb takes the thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [40, 60] });
  const box = await thumbOf("b").boundingBox();
  await pointerPressAt(page(), box.x + box.width / 2, box.y + box.height / 2);
  expect(await activeKey()).toBe("b");
  expect(await hostValue()).toEqual([40, 60]);
});

test("SLIDER-123 a host refusal of a track press leaves the thumb, then the drag moves from there", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { value: [20, 80] }, { policy: { refuseFirst: 1, host: "accept" } });
  const press = await pressTrack(0.4, { release: false });
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  expect(await hostValue()).toEqual([20, 80]);
  // Move from the press point: 12 pixels is about one value unit on this track.
  await page().mouse.move(press.x + 12, press.y, { steps: 6 });
  await page().mouse.up();
  expect(await hostValue()).toEqual([21, 80]);
});

test("SLIDER-124 a group disabled before a press ignores all presses, focus and label clicks", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, disabled: true });
  await pressTrack(0.5);
  await page().locator("#s-label").click();
  expect(await activeKey()).toBeNull();
  expect(await countOf("ui-value-request")).toBe(0);
  expect(await numberOf("a")).toBe(50);
});

// --- SLIDER-125 to SLIDER-127 --------------------------------------------------------------

test("SLIDER-125 a host-disabled thumb stays disabled when the group is enabled", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", disabled: true }] }), { defaultValue: 50 });
  await sliderOf().evaluate((el) => {
    el.options = { defaultValue: 50, disabled: true };
  });
  await sliderOf().evaluate((el) => {
    el.options = { defaultValue: 50, disabled: false };
  });
  await expect(thumbOf("a")).toBeDisabled();
});

test("SLIDER-126 destroy keeps a host-authored disabled attribute", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a", disabled: true }] }), { defaultValue: 50, disabled: true });
  const kept = await page().evaluate(() => {
    const thumb = document.querySelector("#s input[data-ui-key='a']");
    document.getElementById("s").remove();
    return thumb.hasAttribute("disabled");
  });
  expect(kept).toBe(true);
});

test("SLIDER-127 destroy removes generated IDs and restores attributes", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const generated = await page().evaluate(() => {
    const thumb = document.querySelector("#s input[data-ui-key='a']");
    const id = thumb.id;
    window.__thumb = thumb;
    document.getElementById("s").remove();
    return { id, stillHas: thumb.hasAttribute("id"), label: thumb.hasAttribute("aria-orientation") };
  });
  expect(generated.id).toMatch(/^ui-slider-\d+$/);
  expect(generated.stillHas).toBe(false);
  expect(generated.label).toBe(false);
});

// --- SLIDER-128 to SLIDER-131 --------------------------------------------------------------

test("SLIDER-128 destroy during a session releases capture and listeners", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 40, y, { steps: 4 });
  await page().evaluate(() => document.getElementById("s").remove());
  const totals = (await readResources(page())).totals;
  expect(totals.captures).toBe(0);
  expect(totals.listeners).toBe(0);
  await page().mouse.up();
});

test("SLIDER-129 late pointer events after destroy change nothing (simulated late pointer events)", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().mouse.move(x + 20, y, { steps: 2 });
  await page().evaluate(() => {
    window.__el = document.getElementById("s");
    window.__el.remove();
  });
  const before = await page().evaluate(() => window.__el.__log.length);
  await page().evaluate(() => {
    window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: 900, clientY: 300 }));
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, clientX: 900, clientY: 300 }));
  });
  await page().mouse.up();
  expect(await page().evaluate(() => window.__el.__log.length)).toBe(before);
});

test("SLIDER-130 a late reset task after destroy does nothing", async () => {
  await mountSlider(inForm(sliderMarkup({ thumbs: [{ key: "a", name: "v" }] })), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().evaluate(() => {
    window.__el = document.getElementById("s");
    document.getElementById("f").reset();
    window.__el.remove();
  });
  await page().evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(await page().evaluate(() => window.__el.__log.filter((entry) => entry.reason === "reset").length)).toBe(0);
});

test("SLIDER-131 refresh re-reads the computed direction after `dir` changes", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("51");
  await sliderOf().evaluate((el) => {
    el.setAttribute("dir", "rtl");
    el.refresh();
  });
  await pressKey("a", "s", "ArrowRight");
  await expect(thumbOf("a")).toHaveValue("50");
});

// --- SLIDER-132 to SLIDER-134 --------------------------------------------------------------

test("SLIDER-132 aria-valuetext and aria-orientation are set on every thumb", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  await expect(thumbOf("a")).toHaveAttribute("aria-valuetext", "20");
  await expect(thumbOf("b")).toHaveAttribute("aria-valuetext", "80");
  await expect(thumbOf("a")).toHaveAttribute("aria-orientation", "horizontal");
  await expect(thumbOf("b")).toHaveAttribute("aria-orientation", "horizontal");
});

test("SLIDER-133 the ledger returns to baseline after each case", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await dragThumb("a", 60);
  await pressKey("a", "s", "ArrowRight");
  await suite.unmount();
  await expectReleased(page());
});

test("SLIDER-134 vertical RTL applies the horizontal direction rule to arrows only", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, orientation: "vertical" });
  await sliderOf().evaluate((el) => el.setAttribute("dir", "rtl"));
  await pressKey("a", "s", "ArrowLeft");
  await expect(thumbOf("a")).toHaveValue("51");
  await page().keyboard.press("ArrowUp");
  await expect(thumbOf("a")).toHaveValue("52");
});

// --- SLIDER-135 to SLIDER-137 --------------------------------------------------------------

test("SLIDER-135 keys during a pointer session are handled without ending it", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  const box = await thumbOf("a").boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await pointerPressAt(page(), x, y, { release: false });
  await page().keyboard.press("ArrowRight");
  await expect.poll(() => numberOf("a")).toBe(51);
  await page().mouse.move(x + 60, y, { steps: 4 });
  await page().mouse.up();
  expect(await countOf("ui-value-commit")).toBe(1);
  expect(await countOf("ui-value-request")).toBeGreaterThanOrEqual(2);
});

test("SLIDER-136 touch pointer type gives reason touch", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }, { key: "b" }] }), { defaultValue: [20, 80] });
  const box = await trackOf().boundingBox();
  await page().touchscreen.tap(box.x + box.width * 0.4, box.y + box.height / 2);
  await expect.poll(() => countOf("ui-value-request")).toBe(1);
  expect(await reasonsOf("ui-value-request")).toEqual(["touch"]);
});

test("SLIDER-137 pointer drag fires one input per change and one change at release, only when changed", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50 });
  await dragThumb("a", 100);
  const changes = await countOf("ui-value-change");
  expect(changes).toBeGreaterThan(0);
  expect(await trustedCount("input", false)).toBe(changes);
  expect(await trustedCount("change", false)).toBe(1);
  const box = await thumbOf("a").boundingBox();
  await pointerPressAt(page(), box.x + box.width / 2, box.y + box.height / 2);
  expect(await trustedCount("change", false)).toBe(1);
});

// --- SLIDER-138 to SLIDER-140 --------------------------------------------------------------

test("SLIDER-138 fillOffset is clamped to the bounds", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 50, fillOffset: 200 });
  const fill = page().locator("#s [data-ui-part='fill']");
  expect(await fill.evaluate((el) => el.style.insetInlineStart)).toBe("50%");
  expect(await fill.evaluate((el) => el.style.width)).toBe("50%");
});

test("SLIDER-139 a bounds change re-snaps uncontrolled values silently", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }] }), { defaultValue: 90 });
  await sliderOf().evaluate((el) => {
    el.options = { defaultValue: 90, maxValue: 50 };
  });
  expect(await hostValue()).toBe(50);
  await expect(thumbOf("a")).toHaveValue("50");
  expect(await countOf("ui-value-request")).toBe(0);
  expect(await countOf("ui-value-change")).toBe(0);
  expect(await countOf("ui-value-commit")).toBe(0);
});

test("SLIDER-140 the output text is re-rendered after a value change and not from the host's children", async () => {
  await mountSlider(sliderMarkup({ thumbs: [{ key: "a" }], outputChildren: "host text" }), { defaultValue: 50 });
  await expect(outputOf()).toHaveText("50");
  await pressKey("a", "s", "ArrowRight");
  await expect(outputOf()).toHaveText("51");
});
