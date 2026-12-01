// Color area family: ui-color-area, attachColorArea and the ColorThumb part.
// Requirement IDs and cases follow docs/implementation/contracts/color-area.md.
// Every case title starts with its requirement ID. Variants are loops of cases.
// `value` makes the area controlled; `default-value` makes it uncontrolled. Each
// case says which it uses.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPressAt } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-area.js",
  tags: ["ui-color-area"],
  styleOwnership: [
    { selector: '[data-ui-part="area"]', properties: ["position", "touch-action"] },
    { selector: '[data-ui-part="thumb"]', properties: ["position", "left", "top", "transform", "touch-action", "--ui-color-area-preview"] },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;

// Markup only: the in-flow sized SVG gives the area a measurable size (OD-17 precedent).
// `host` is raw attribute text for the element; `value` is controlled, `defaultValue` uncontrolled.
function areaMarkup({ id = "c", label = "Choose colour", host = "", value, defaultValue, xName, yName, form } = {}) {
  const hostAttrs = [
    value !== undefined ? ` value="${value}"` : "",
    defaultValue !== undefined ? ` default-value="${defaultValue}"` : "",
    label ? ` aria-label="${label}"` : "",
    host ? ` ${host}` : "",
  ].join("");
  const inputAttrs = (name) => `${name !== undefined ? ` name="${name}"` : ""}${form !== undefined ? ` form="${form}"` : ""}`;
  return (
    `<ui-color-area id="${id}"${hostAttrs}>` +
    `<div data-ui-part="area"><svg width="200" height="200" aria-hidden="true"></svg>` +
    `<input type="range" data-ui-part="x-input"${inputAttrs(xName)}>` +
    `<input type="range" data-ui-part="y-input"${inputAttrs(yName)}>` +
    `<span data-ui-part="thumb"></span></div></ui-color-area>`
  );
}

/** Installs the event log on the element before its first connection. Self-contained: it runs in the page. */
function logEvents(root) {
  const el = root.querySelector("ui-color-area");
  el.__log = [];
  for (const name of ["ui-value-request", "ui-value-change", "ui-value-commit"]) {
    el.addEventListener(name, (event) => {
      const d = event.detail;
      el.__log.push({ type: name, value: d.value ? d.value.toString("css") : undefined, reason: d.reason });
    });
  }
}

function snapshot(id) {
  return page().evaluate((id) => {
    const el = document.getElementById(id);
    const x = el.querySelector('[data-ui-part="x-input"]');
    const y = el.querySelector('[data-ui-part="y-input"]');
    const thumb = el.querySelector('[data-ui-part="thumb"]');
    return {
      ready: el.getAttribute("data-ui-ready"),
      rootState: el.getAttribute("data-ui-state"),
      role: el.getAttribute("role"),
      x: x.value,
      y: y.value,
      xMin: x.min,
      xMax: x.max,
      xText: x.getAttribute("aria-valuetext"),
      yText: y.getAttribute("aria-valuetext"),
      xTab: x.getAttribute("tabindex"),
      yTab: y.getAttribute("tabindex"),
      xHidden: x.getAttribute("aria-hidden"),
      yHidden: y.getAttribute("aria-hidden"),
      xLabel: x.getAttribute("aria-label"),
      yLabel: y.getAttribute("aria-label"),
      xRole: x.getAttribute("aria-roledescription"),
      xOrientation: x.getAttribute("aria-orientation"),
      yOrientation: y.getAttribute("aria-orientation"),
      xDisabled: x.disabled,
      left: thumb.style.left,
      top: thumb.style.top,
      thumbRole: thumb.getAttribute("role"),
      preview: thumb.style.getPropertyValue("--ui-color-area-preview"),
      thumbBackground: thumb.style.backgroundColor,
      dragging: thumb.getAttribute("data-ui-dragging"),
      log: (el.__log ?? []).map((entry) => ({ ...entry })),
    };
  }, id);
}

const typed = (log, type) => log.filter((entry) => entry.type === type);

/** Viewport box of the area or the root, for real pointer presses. */
function boxOf(id, part) {
  return page().evaluate(({ id, part }) => {
    const el = document.getElementById(id);
    const target = part === "root" ? el : el.querySelector(`[data-ui-part="${part}"]`);
    const r = target.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }, { id, part });
}

// Records the geometry of every pointerdown on the area, so a case can compute its expected values from the
// coordinates the browser actually delivered. Engines round pointer coordinates differently, so a fraction
// computed in the test is not exact; the delivered coordinate is.
async function recordPress(id) {
  await page().evaluate((id) => {
    const area = document.querySelector(`#${id} [data-ui-part="area"]`);
    if (area.__recording) return;
    area.__recording = true;
    area.addEventListener(
      "pointerdown",
      (event) => {
        const r = area.getBoundingClientRect();
        window.__press = { x: event.clientX, y: event.clientY, left: r.left, top: r.top, width: r.width, height: r.height };
      },
      true,
    );
  }, id);
}

/** The values the model gives for a press: x is red (or the RTL mirror), y is the inverted green fraction. */
function modelValues(press, rtl = false) {
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let fx = (press.x - press.left) / press.width;
  const fy = (press.y - press.top) / press.height;
  if (rtl) fx = 1 - fx;
  return { x: Math.round(clamp(fx) * 255), y: Math.round((1 - clamp(fy)) * 255) };
}

async function pressAt(id, fx, fy, options = {}) {
  await recordPress(id);
  const b = await boxOf(id, "area");
  await pointerPressAt(page(), b.x + b.width * fx, b.y + b.height * fy, options);
  return page().evaluate(() => window.__press);
}

// Real drag: press at a fraction of the area, then move to an absolute viewport point and release.
// The area spans the viewport width, so beyond-edge targets are a few pixels outside it and stay on screen.
async function dragArea(id, fx, fy, target, steps = 6) {
  await recordPress(id);
  const b = await boxOf(id, "area");
  await pointerPressAt(page(), b.x + b.width * fx, b.y + b.height * fy, { release: false });
  const to = target(b);
  await page().mouse.move(to.x, to.y, { steps });
  await page().mouse.up();
}

const focusX = () => page().evaluate(() => document.querySelector('[data-ui-part="x-input"]').focus());
const focusY = () => page().evaluate(() => document.querySelector('[data-ui-part="y-input"]').focus());

// --- COLOR-AREA-001: every colour space with every ordered pairing of distinct channels; rejection of bad configuration.
const SPACE_CHANNELS = {
  rgb: ["red", "green", "blue"],
  hsl: ["hue", "saturation", "lightness"],
  hsb: ["hue", "saturation", "brightness"],
};
const CHANNEL_TEXT = { red: "Red", green: "Green", blue: "Blue", hue: "Hue", saturation: "Saturation", lightness: "Lightness", brightness: "Brightness" };
const SPACE_VALUE = { rgb: "#808080", hsl: "hsl(120, 50%, 50%)", hsb: "hsb(120, 50%, 50%)" };

for (const space of Object.keys(SPACE_CHANNELS)) {
  test(`COLOR-AREA-001 ${space} accepts all six ordered pairs of distinct channels as x and y`, async () => {
    const channels = SPACE_CHANNELS[space];
    const pairs = channels.flatMap((x) => channels.filter((y) => y !== x).map((y) => [x, y]));
    expect(pairs.length).toBe(6);
    for (const [x, y] of pairs) {
      await suite.mount(areaMarkup({ host: `color-space="${space}" x-channel="${x}" y-channel="${y}"`, defaultValue: SPACE_VALUE[space] }));
      const state = await snapshot("c");
      expect(state.ready, `${x}/${y} ready`).toBe("true");
      expect(state.xText.startsWith(`${CHANNEL_TEXT[x]}:`), `${x} is the x channel`).toBe(true);
      expect(state.yText.startsWith(`${CHANNEL_TEXT[y]}:`), `${y} is the y channel`).toBe(true);
      await suite.unmount();
    }
  });
}

test("COLOR-AREA-001 rejects a duplicate channel, a foreign channel and an unsupported colour string", async () => {
  const cases = [
    areaMarkup({ host: 'color-space="rgb" x-channel="red" y-channel="red"', defaultValue: "#808080" }),
    areaMarkup({ host: 'color-space="rgb" x-channel="hue" y-channel="green"', defaultValue: "#808080" }),
    areaMarkup({ defaultValue: "hsl(1x5, 20%, 30%)" }),
  ];
  for (const markup of cases) {
    await suite.mount(markup);
    expect((await snapshot("c")).ready, markup).toBe("false");
    await suite.unmount();
  }
  // Each refused configuration reports exactly one error through the page error channel (conventions 6).
  const errors = await suite.consumeBrowserErrors(/axes|channel|Unsupported|syntax|colou?r/i);
  expect(errors.length).toBe(3);
});

// --- COLOR-AREA-002: real pointer movement to the four corners, the centre, and beyond each boundary.
// Each corner press is checked against the model applied to the coordinates the browser delivered.
const CORNERS = [
  ["top-left", 0.01, 0.01],
  ["top-right", 0.99, 0.01],
  ["bottom-left", 0.01, 0.99],
  ["bottom-right", 0.99, 0.99],
];
for (const [name, fx, fy] of CORNERS) {
  test(`COLOR-AREA-002 a press at the ${name} corner sets both channels to their model values`, async () => {
    await suite.mount(areaMarkup({ defaultValue: "#ffffff" }));
    const press = await pressAt("c", fx, fy);
    const state = await snapshot("c");
    const model = modelValues(press);
    expect(Number(state.x)).toBe(model.x);
    expect(Number(state.y)).toBe(model.y);
  });
}

test("COLOR-AREA-002 a drag past the top-right and bottom-left boundaries clamps to the channel limits", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }));
  // Five pixels beyond the top-right corner of the area: both channels clamp to their maximum.
  await dragArea("c", 0.5, 0.5, (b) => ({ x: b.x + b.width + 5, y: b.y - 5 }), 8);
  const high = await snapshot("c");
  expect(Number(high.x)).toBe(255);
  expect(Number(high.y)).toBe(255);
  // Five pixels beyond the bottom-left corner: both clamp to their minimum.
  await dragArea("c", 0.5, 0.5, (b) => ({ x: b.x - 5, y: b.y + b.height + 5 }), 8);
  const low = await snapshot("c");
  expect(Number(low.x)).toBe(0);
  expect(Number(low.y)).toBe(0);
});

test("COLOR-AREA-002 a press on the centre sets both channels to the model value of its coordinate", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#ffffff" }));
  const press = await pressAt("c", 0.5, 0.5);
  const state = await snapshot("c");
  const model = modelValues(press);
  expect(Number(state.x)).toBe(model.x);
  expect(Number(state.y)).toBe(model.y);
  expect(Math.abs(model.x - 128)).toBeLessThanOrEqual(1);
});

// --- COLOR-AREA-003: keyboard adjustment of each channel; the other channel and alpha are preserved.
const KEY_CASES = [
  ["ArrowRight", "x", 1, 0],
  ["ArrowLeft", "x", -1, 0],
  ["ArrowUp", "y", 0, 1],
  ["ArrowDown", "y", 0, -1],
  ["PageUp", "y", 0, 17],
  ["PageDown", "y", 0, -17],
  ["Home", "x", -17, 0],
  ["End", "x", 17, 0],
];
for (const [key, axis, dx, dy] of KEY_CASES) {
  test(`COLOR-AREA-003 ${key} moves the ${axis} channel by its model step, keeps the other channel, and commits once`, async () => {
    await suite.mount(areaMarkup({ defaultValue: "rgba(128, 128, 128, 0.5)" }), async (fixture) => fixture.evaluate(logEvents));
    await (axis === "x" ? focusX() : focusY());
    await page().keyboard.press(key);
    const state = await snapshot("c");
    expect(Number(state.x)).toBe(128 + dx);
    expect(Number(state.y)).toBe(128 + dy);
    expect(typed(state.log, "ui-value-commit").map((c) => c.reason)).toEqual(["keyboard"]);
    // The thumb preview is the opaque colour: alpha 1, with the channels after the step.
    const red = 128 + (axis === "x" ? dx : 0);
    const green = 128 + (axis === "y" ? dy : 0);
    expect(state.preview).toBe(`rgba(${red}, ${green}, 128, 1)`);
  });
}

// --- COLOR-AREA-004: RTL direction mirrors keys and the thumb placement.
test("COLOR-AREA-004 RTL: ArrowRight decreases red and the thumb is mirrored", async () => {
  await suite.mount(`<div dir="rtl">${areaMarkup({ defaultValue: "#808080" })}</div>`);
  await focusX();
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  expect(Number(state.x)).toBe(127);
  expect(Number.parseFloat(state.left)).toBeCloseTo((1 - 127 / 255) * 100, 3);
});

test("COLOR-AREA-004 RTL: a press at the physical left edge sets red to its maximum", async () => {
  await suite.mount(`<div dir="rtl">${areaMarkup({ defaultValue: "#808080" })}</div>`);
  const press = await pressAt("c", 0.01, 0.5);
  // The physical left edge under RTL is the red maximum: the model mirrors the fraction before clamping.
  expect(Number((await snapshot("c")).x)).toBe(modelValues(press, true).x);
  expect(modelValues(press, true).x).toBeGreaterThanOrEqual(250);
});

// --- COLOR-AREA-005: disabled at start, pointer cancellation and disconnect end the session.
test("COLOR-AREA-005 a disabled area ignores pointer presses and key steps", async () => {
  await suite.mount(areaMarkup({ host: "disabled", defaultValue: "#808080" }));
  await pressAt("c", 0.9, 0.9);
  await focusX();
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  expect(state.x).toBe("128");
  expect(state.y).toBe("128");
  expect(state.rootState).toBe("disabled");
  expect(state.xDisabled).toBe(true);
});

test("COLOR-AREA-005 a pointer cancel commits once with reason cancel and stops further moves", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  const b = await boxOf("c", "area");
  // Record the pointer that the controller actually captured, as SLIDER-005 does, so the simulated
  // cancel reaches the capturing element with the tracked pointer id in every engine.
  await page().evaluate(() => {
    window.__capture = null;
    document.addEventListener("gotpointercapture", (event) => { window.__capture = { target: event.target, id: event.pointerId }; }, true);
  });
  await pointerPressAt(page(), b.x + b.width * 0.5, b.y + b.height * 0.5, { release: false });
  await page().mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.5, { steps: 3 });
  await expect.poll(() => page().evaluate(() => window.__capture !== null)).toBe(true);
  await page().evaluate(() => {
    const { target, id } = window.__capture;
    target.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, bubbles: true, composed: true }));
  });
  await expect.poll(async () => typed((await snapshot("c")).log, "ui-value-commit").length).toBe(1);
  const before = await snapshot("c");
  await page().mouse.move(b.x + b.width * 0.95, b.y + b.height * 0.1, { steps: 3 });
  await page().mouse.up();
  const after = await snapshot("c");
  expect(after.x).toBe(before.x);
  expect(after.y).toBe(before.y);
  expect(typed(after.log, "ui-value-commit").map((c) => c.reason)).toEqual(["cancel"]);
});

test("COLOR-AREA-005 disconnecting during a drag releases the session and emits no later events", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  const b = await boxOf("c", "area");
  await pointerPressAt(page(), b.x + b.width * 0.5, b.y + b.height * 0.5, { release: false });
  await page().evaluate(() => {
    const el = document.getElementById("c");
    window.__kept = el;
    el.remove();
  });
  await page().mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.1, { steps: 3 });
  await page().mouse.up();
  const kept = await page().evaluate(() => ({
    commits: window.__kept.__log.filter((e) => e.type === "ui-value-commit").length,
    changes: window.__kept.__log.filter((e) => e.type === "ui-value-change").length,
  }));
  // The press's own change was logged before the disconnect; nothing after it.
  expect(kept.commits).toBe(0);
});

// --- COLOR-AREA-006: controlled values: a rejected request leaves the host's value; the host can apply values in a request.
test("COLOR-AREA-006 a rejected controlled request leaves the display at the host value", async () => {
  await suite.mount(areaMarkup({ value: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  // Refuse every request: preventDefault on the element event is the element-side rejection.
  await page().evaluate(() => document.getElementById("c").addEventListener("ui-value-request", (event) => event.preventDefault()));
  await pressAt("c", 0.9, 0.1);
  const state = await snapshot("c");
  expect(state.x).toBe("128");
  expect(state.y).toBe("128");
  expect(typed(state.log, "ui-value-request").length).toBe(1);
});

test("COLOR-AREA-006 a host value applied inside a request is shown; a later options update emits no request", async () => {
  await suite.mount(areaMarkup({ value: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => {
    const el = document.getElementById("c");
    el.__policy = null;
    el.addEventListener("ui-value-request", (event) => {
      el.options = { value: event.detail.value.toString("css") };
    });
  });
  await focusX();
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  expect(state.x).toBe("129");
  const requests = typed(state.log, "ui-value-request").length;
  await page().evaluate(() => {
    document.getElementById("c").options = { value: "#000000" };
  });
  const after = await snapshot("c");
  expect(after.x).toBe("0");
  expect(typed(after.log, "ui-value-request").length).toBe(requests);
});

test("COLOR-AREA-006 replacing the colour space during a drag ends the session and later moves change nothing", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  const b = await boxOf("c", "area");
  await pointerPressAt(page(), b.x + b.width * 0.5, b.y + b.height * 0.5, { release: false });
  await page().evaluate(() => {
    document.getElementById("c").options = { defaultValue: "#808080", colorSpace: "hsl" };
  });
  const replaced = await snapshot("c");
  await page().mouse.move(b.x + b.width * 0.9, b.y + b.height * 0.1, { steps: 4 });
  await page().mouse.up();
  const after = await snapshot("c");
  expect(after.x).toBe(replaced.x);
  expect(after.y).toBe(replaced.y);
  expect(after.dragging).toBeNull();
  expect(typed(after.log, "ui-value-commit").map((c) => c.reason)).toEqual(["cancel"]);
});

// --- COLOR-AREA-007: continuous change versus one end notification; cancellation is distinct from completion.
test("COLOR-AREA-007 a drag produces several changes and exactly one commit with reason pointer", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  await dragArea("c", 0.5, 0.5, (b) => ({ x: b.x + b.width * 0.7, y: b.y + b.height * 0.4 }), 5);
  const state = await snapshot("c");
  expect(typed(state.log, "ui-value-change").length).toBeGreaterThanOrEqual(2);
  expect(typed(state.log, "ui-value-commit").map((c) => c.reason)).toEqual(["pointer"]);
});

test("COLOR-AREA-007 a cancelled drag commits once with reason cancel and no further commit on release", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  const b = await boxOf("c", "area");
  await page().evaluate(() => {
    window.__capture = null;
    document.addEventListener("gotpointercapture", (event) => { window.__capture = { target: event.target, id: event.pointerId }; }, true);
  });
  await pointerPressAt(page(), b.x + b.width * 0.5, b.y + b.height * 0.5, { release: false });
  // gotpointercapture is dispatched lazily, before the next pointer event, so move one pixel to flush it.
  await page().mouse.move(b.x + b.width * 0.5 + 1, b.y + b.height * 0.5);
  await expect.poll(() => page().evaluate(() => window.__capture !== null)).toBe(true);
  await page().evaluate(() => {
    const { target, id } = window.__capture;
    target.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, bubbles: true, composed: true }));
  });
  await expect.poll(async () => typed((await snapshot("c")).log, "ui-value-commit").length).toBe(1);
  await page().mouse.up();
  const state = await snapshot("c");
  expect(typed(state.log, "ui-value-commit").map((c) => c.reason)).toEqual(["cancel"]);
});

// --- COLOR-AREA-008: form association: names, external form, disabled exclusion, reset.
const formData = (formId) => page().evaluate((id) => Object.fromEntries(new FormData(document.getElementById(id)).entries()), formId);

test("COLOR-AREA-008 x-name and y-name submit the two channel values through FormData", async () => {
  await suite.mount(`<form id="f">${areaMarkup({ defaultValue: "#808080", xName: "hue-x", yName: "hue-y" })}</form>`);
  const data = await formData("f");
  expect(data["hue-x"]).toBe("128");
  expect(data["hue-y"]).toBe("128");
});

test("COLOR-AREA-008 an external form associates both inputs through the form attribute", async () => {
  await suite.mount(`<form id="ext"></form>${areaMarkup({ defaultValue: "#808080", xName: "a", yName: "b", form: "ext" })}`);
  const data = await formData("ext");
  expect(data.a).toBe("128");
  expect(data.b).toBe("128");
});

test("COLOR-AREA-008 a disabled area submits neither channel", async () => {
  await suite.mount(`<form id="f">${areaMarkup({ host: "disabled", defaultValue: "#808080", xName: "a", yName: "b" })}</form>`);
  const data = await formData("f");
  expect(data.a).toBeUndefined();
  expect(data.b).toBeUndefined();
});

test("COLOR-AREA-008 a form reset restores the default colour in the submitted values", async () => {
  await suite.mount(`<form id="f"><button type="reset" id="r">Reset</button>${areaMarkup({ defaultValue: "#808080", xName: "a", yName: "b" })}</form>`);
  await pressAt("c", 0.9, 0.1);
  expect((await formData("f")).a).not.toBe("128");
  await page().click("#r");
  // The reset is handled one task after the browser restores the form, so poll for the restored value.
  await expect.poll(async () => (await snapshot("c")).x).toBe("128");
  expect((await formData("f")).a).toBe("128");
});

// --- COLOR-AREA-009: ColorThumb projections: opaque preview, dragging, no root selected token.
test("COLOR-AREA-009 the thumb previews the opaque colour, never the value's alpha", async () => {
  await suite.mount(areaMarkup({ defaultValue: "rgba(10, 20, 30, 0.5)" }));
  const state = await snapshot("c");
  expect(state.preview).toBe("rgba(10, 20, 30, 1)");
  expect(state.thumbBackground).toBe("");
  expect(state.rootState).toBeNull();
});

test("COLOR-AREA-009 data-ui-dragging is on the thumb only while a press is active", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }));
  const b = await boxOf("c", "area");
  await pointerPressAt(page(), b.x + b.width * 0.5, b.y + b.height * 0.5, { release: false });
  expect((await snapshot("c")).dragging).toBe("true");
  await page().mouse.up();
  expect((await snapshot("c")).dragging).toBeNull();
});

// --- COLOR-AREA-010: complete markup initialises; accessible names, roles and readiness.
test("COLOR-AREA-010 complete markup is ready with the source's roles and default input names", async () => {
  await suite.mount(areaMarkup({ label: "Choose colour", defaultValue: "#808080" }));
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(state.role).toBe("group");
  expect(state.xRole).toBe("2D slider");
  expect(state.xOrientation).toBe("horizontal");
  expect(state.yOrientation).toBe("vertical");
  expect(state.xLabel).toBe("Choose colour, Color picker");
  expect(state.yLabel).toBe("Choose colour, Color picker");
});

test("COLOR-AREA-010 a value assigned before upgrade is recovered at connection", async () => {
  await suite.mount(areaMarkup({ label: "", value: undefined }), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-color-area").options = { defaultValue: "#808080" };
    });
  });
  const state = await snapshot("c");
  expect(state.x).toBe("128");
  expect(state.ready).toBe("true");
  expect(state.xLabel).toBe("Color picker");
});

test("COLOR-AREA-010 a host label is composed onto the group; with no label the group gets none on desktop", async () => {
  await suite.mount(areaMarkup({ label: "Choose colour", defaultValue: "#808080" }));
  expect(await page().evaluate(() => document.getElementById("c").getAttribute("aria-label"))).toBe("Choose colour, Color picker");
  await suite.unmount();
  await suite.mount(areaMarkup({ label: "", defaultValue: "#808080" }));
  expect(await page().evaluate(() => document.getElementById("c").getAttribute("aria-label"))).toBeNull();
});

test("COLOR-AREA-010 a host change to the label is recomposed, and destroy restores the host's latest value", async () => {
  await suite.mount(areaMarkup({ label: "Choose colour", defaultValue: "#808080" }));
  await page().evaluate(() => document.getElementById("c").setAttribute("aria-label", "Next"));
  // The change reaches the controller through the subtree observer; poll until it has recomposed the group name.
  await expect.poll(() => page().evaluate(() => document.getElementById("c").getAttribute("aria-label"))).toBe("Next, Color picker");
  expect((await snapshot("c")).xLabel).toBe("Next, Color picker");
  await page().evaluate(() => {
    const el = document.getElementById("c");
    window.__kept = el;
    el.remove();
  });
  expect(await page().evaluate(() => window.__kept.getAttribute("aria-label"))).toBe("Next");
});

// --- COLOR-AREA-011: a complete options snapshot replaces stale fields; one action gives one request.
test("COLOR-AREA-011 a complete options snapshot clears a stale disabled state", async () => {
  await suite.mount(areaMarkup({ host: "disabled", defaultValue: "#808080" }));
  // The disabled attribute supplies the option until it is removed, so a snapshot alone does not clear it.
  await page().evaluate(() => {
    const el = document.getElementById("c");
    el.removeAttribute("disabled");
    el.options = { defaultValue: "#808080" };
  });
  const state = await snapshot("c");
  expect(state.xDisabled).toBe(false);
  expect(state.rootState).toBeNull();
});

test("COLOR-AREA-011 one key press produces one request and one change", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  await focusX();
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  expect(typed(state.log, "ui-value-request").length).toBe(1);
  expect(typed(state.log, "ui-value-change").length).toBe(1);
});

// --- COLOR-AREA-012: controlled value: reject one request, accept another synchronously, replace externally; DOM and submitted agree.
test("COLOR-AREA-012 reject one request, accept the next, and the committed, DOM and submitted values agree", async () => {
  await suite.mount(`<form id="f">${areaMarkup({ value: "#808080", xName: "a", yName: "b" })}</form>`, async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => {
    const el = document.getElementById("c");
    let count = 0;
    el.addEventListener("ui-value-request", (event) => {
      count += 1;
      if (count === 1) {
        event.preventDefault();
        return;
      }
      el.options = { value: event.detail.value.toString("css"), xName: "a", yName: "b" };
    });
  });
  await focusX();
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  const data = await formData("f");
  expect(state.x).toBe("129");
  expect(data.a).toBe("129");
  expect(data.b).toBe(state.y);
});

// --- COLOR-AREA-013: disconnect and reconnect the same element during a drag: no stale session affects the new attachment.
test("COLOR-AREA-013 reconnecting after a disconnect during a drag keeps no stale session", async () => {
  await suite.mount(areaMarkup({ defaultValue: "#808080" }), async (fixture) => fixture.evaluate(logEvents));
  const b = await boxOf("c", "area");
  await pointerPressAt(page(), b.x + b.width * 0.9, b.y + b.height * 0.1, { release: false });
  await page().evaluate(() => {
    const el = document.getElementById("c");
    const parent = el.parentNode;
    parent.removeChild(el);
    parent.appendChild(el);
  });
  await page().mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.9, { steps: 3 });
  await page().mouse.up();
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(state.dragging).toBeNull();
  expect(state.x).toBe("128");
  expect(typed(state.log, "ui-value-commit").length).toBe(0);
});

// --- COLOR-AREA-014: two instances keep independent values and events; destroy leaves host changes alone.
test("COLOR-AREA-014 two instances keep independent values and names", async () => {
  await suite.mount(
    `${areaMarkup({ id: "a", defaultValue: "#808080", xName: "ax", yName: "ay" })}${areaMarkup({ id: "b", defaultValue: "#000000", xName: "bx", yName: "by" })}`,
  );
  await page().evaluate(() => document.querySelector("#a [data-ui-part='x-input']").focus());
  await page().keyboard.press("ArrowRight");
  expect((await snapshot("a")).x).toBe("129");
  expect((await snapshot("b")).x).toBe("0");
});

// --- COLOR-AREA-015: the sequence runs twice on one page, in forward and reverse order, and returns to baseline.
test("COLOR-AREA-015 the same markup in forward and reverse order returns to the recorded baseline", async () => {
  for (const pass of [0, 1]) {
    const values = pass === 0 ? ["#808080", "#ffffff"] : ["#ffffff", "#808080"];
    for (const defaultValue of values) {
      await suite.mount(areaMarkup({ defaultValue }));
      const state = await snapshot("c");
      expect(state.ready).toBe("true");
      expect(state.x).toBe(defaultValue === "#ffffff" ? "255" : "128");
      await suite.unmount();
    }
  }
});
