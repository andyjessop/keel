// Color wheel family: ui-color-wheel, attachColorWheel and the ColorWheelTrack part.
// Requirement IDs and cases follow docs/implementation/contracts/color-wheel.md.
// Every case title starts with its requirement ID. Variants are loops of cases.
// Presses go through pointerPressAt (decision D-073). Expected hues are computed from the pointer
// coordinates the browser delivered, because engines round pointer coordinates differently.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPressAt } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-wheel.js",
  tags: ["ui-color-wheel"],
  styleOwnership: [
    { selector: '[data-ui-root="color-wheel"]', properties: ["position"] },
    { selector: '[data-ui-part="track"]', properties: ["touch-action"] },
    {
      selector: '[data-ui-part="thumb"]',
      properties: ["position", "left", "top", "transform", "touch-action", "--ui-color-wheel-preview"],
    },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;

// The ring is 60 to 100 px from the centre of a 200 px track, so the thumb sits on radius 80.
// Presses on the ring use radius 92, clear of the thumb (its box is about 12 px across).
const THUMB_RADIUS = 80;
const RING = 92;

/**
 * The wheel markup. The track is an in-flow SVG with a measurable size (the same device as the colour area),
 * and the thumb holds an in-flow SVG so that it has a box a pointer can hit. `label` is the root's aria-label
 * (host input); `inputLabel` is the native input's own label. `radii: false` omits the radius attributes.
 */
function wheelMarkup({ id = "w", label = "Hue", inputLabel, host = "", value, defaultValue, outer = 100, inner = 60, radii = true, name, form, labelledby } = {}) {
  const attrs = [
    value !== undefined ? ` value="${value}"` : "",
    defaultValue !== undefined ? ` default-value="${defaultValue}"` : "",
    radii && outer !== null ? ` outer-radius="${outer}"` : "",
    radii && inner !== null ? ` inner-radius="${inner}"` : "",
    label ? ` aria-label="${label}"` : "",
    labelledby ? ` aria-labelledby="${labelledby}"` : "",
    host ? ` ${host}` : "",
  ].join("");
  const inputAttrs = `${name !== undefined ? ` name="${name}"` : ""}${form !== undefined ? ` form="${form}"` : ""}${inputLabel ? ` aria-label="${inputLabel}"` : ""}`;
  return (
    `<ui-color-wheel id="${id}"${attrs}>` +
    `<svg data-ui-part="track" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="80"></circle></svg>` +
    `<input type="range" data-ui-part="input"${inputAttrs}>` +
    `<span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span></ui-color-wheel>`
  );
}

/** Installs the event log on the element before its first connection. Self-contained: it runs in the page. */
function logEvents(root) {
  const el = root.querySelector("ui-color-wheel");
  el.__log = [];
  for (const name of ["ui-value-request", "ui-value-change", "ui-value-commit"]) {
    el.addEventListener(name, (event) => {
      const d = event.detail;
      el.__log.push({ type: name, hue: d.value ? d.value.getChannelValue("hue") : undefined, reason: d.reason });
    });
  }
}

/** Everything a case can observe about the wheel, read from the DOM and the accepted colour. */
function snapshot(id) {
  return page().evaluate((id) => {
    const el = document.getElementById(id);
    const input = el.querySelector('input[data-ui-part="input"]');
    const thumb = el.querySelector('[data-ui-part="thumb"]');
    const track = el.querySelector('[data-ui-part="track"]');
    const colour = el.value;
    return {
      ready: el.getAttribute("data-ui-ready"),
      rootState: el.getAttribute("data-ui-state"),
      trackState: track ? track.getAttribute("data-ui-state") : null,
      thumbState: thumb.getAttribute("data-ui-state"),
      value: input.value,
      min: input.min,
      max: input.max,
      step: input.step,
      valueText: input.getAttribute("aria-valuetext"),
      label: input.getAttribute("aria-label"),
      labelledby: input.getAttribute("aria-labelledby"),
      inputId: input.id,
      disabled: input.disabled,
      name: input.getAttribute("name"),
      rootLabel: el.getAttribute("aria-label"),
      left: thumb.style.left,
      top: thumb.style.top,
      preview: thumb.style.getPropertyValue("--ui-color-wheel-preview"),
      dragging: thumb.getAttribute("data-ui-dragging"),
      colourSpace: colour ? colour.getColorSpace() : null,
      channels: colour ? colour.getColorChannels().map((c) => colour.getChannelValue(c)) : null,
      alpha: colour ? colour.getChannelValue("alpha") : null,
      log: (el.__log ?? []).map((entry) => ({ ...entry })),
    };
  }, id);
}

const typed = (log, type) => log.filter((entry) => entry.type === type);

/** Viewport box of the root or one of its parts. */
function boxOf(id, part) {
  return page().evaluate(({ id, part }) => {
    const el = document.getElementById(id);
    const target = part === "root" ? el : el.querySelector(`[data-ui-part="${part}"]`);
    const r = target.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }, { id, part });
}

// Records the centre of the track at each press, and every pointer position the page saw during a case.
async function recordPress(id) {
  await page().evaluate((id) => {
    const track = document.querySelector(`#${id} [data-ui-part="track"]`);
    if (track.__recording) return;
    track.__recording = true;
    track.addEventListener(
      "pointerdown",
      (event) => {
        const r = track.getBoundingClientRect();
        window.__press = { x: event.clientX, y: event.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      },
      true,
    );
    if (!window.__moves) {
      window.__moves = [];
      document.addEventListener("pointermove", (event) => window.__moves.push({ x: event.clientX, y: event.clientY }), true);
    }
  }, id);
}

/** The hue the model gives a point, relative to the centre: the source's angle, rounded to the step. */
const hueOfDelta = (dx, dy) => modelHue((Math.atan2(dy, dx) * 180) / Math.PI);
/** The source's angle (useColorWheelState.ts 111-112) rounded to the step; 360 survives the rounding. */
function modelHue(deg) {
  return Math.round((deg + 360) % 360);
}
/** The hue the model gives after a drag: the thumb point at the starting hue, moved by the pointer's total movement. */
function hueAfterDrag(startHue, press, last) {
  const rad = (startHue * Math.PI) / 180;
  const x = THUMB_RADIUS * Math.cos(rad) + (last.x - press.x);
  const y = THUMB_RADIUS * Math.sin(rad) + (last.y - press.y);
  return modelHue((Math.atan2(y, x) * 180) / Math.PI);
}

async function ringPoint(id, angleDeg, radius = RING) {
  const b = await boxOf(id, "track");
  const a = (angleDeg * Math.PI) / 180;
  return { x: b.x + b.width / 2 + radius * Math.cos(a), y: b.y + b.height / 2 + radius * Math.sin(a) };
}

/** A real press on the ring at an angle (0 is three o'clock, clockwise). Returns the delivered press. */
async function pressRing(id, angleDeg, radius = RING, options = {}) {
  await recordPress(id);
  const p = await ringPoint(id, angleDeg, radius);
  await pointerPressAt(page(), p.x, p.y, options);
  return page().evaluate(() => window.__press);
}

async function pressThumb(id, options = {}) {
  await recordPress(id);
  await page().evaluate((id) => {
    const thumb = document.querySelector(`#${id} [data-ui-part="thumb"]`);
    if (thumb.__recording) return;
    thumb.__recording = true;
    thumb.addEventListener("pointerdown", (event) => { window.__thumbPress = { x: event.clientX, y: event.clientY }; }, true);
  }, id);
  const b = await boxOf(id, "thumb");
  await pointerPressAt(page(), b.x + b.width / 2, b.y + b.height / 2, options);
  return page().evaluate(() => window.__thumbPress);
}

/** Move the pointer to a viewport point in steps, then release (or leave it down). */
async function moveTo(x, y, { steps = 6, release = true } = {}) {
  await page().mouse.move(x, y, { steps });
  if (release) await page().mouse.up();
}

const lastMove = () => page().evaluate(() => window.__moves[window.__moves.length - 1]);
const focusInput = (id) => page().evaluate((id) => document.querySelector(`#${id} input[data-ui-part="input"]`).focus(), id);

// --- COLOR-WHEEL-001: HSL and HSB values, the default colour and explicit alpha; only the hue changes.
for (const [text, space, channels] of [
  ["hsl(120, 50%, 40%)", "hsl", [120, 50, 40]],
  ["hsb(120, 50%, 40%)", "hsb", [120, 50, 40]],
]) {
  test(`COLOR-WHEEL-001 ${space} value: one keystroke changes only the hue`, async () => {
    await suite.mount(wheelMarkup({ defaultValue: text }), async (fixture) => fixture.evaluate(logEvents));
    const before = await snapshot("w");
    expect(before.colourSpace).toBe(space);
    expect(before.channels.slice(1)).toEqual([channels[1], channels[2]]);
    await focusInput("w");
    await page().keyboard.press("ArrowRight");
    const after = await snapshot("w");
    expect(after.colourSpace).toBe(space);
    expect(after.channels).toEqual([121, channels[1], channels[2]]);
    expect(after.value).toBe("121");
  });
}

test("COLOR-WHEEL-001 the default colour is hsl(0, 100%, 50%) with full alpha", async () => {
  await suite.mount(wheelMarkup({}));
  const state = await snapshot("w");
  expect(state.colourSpace).toBe("hsl");
  expect(state.channels).toEqual([0, 100, 50]);
  expect(state.alpha).toBe(1);
  expect(state.value).toBe("0");
});

test("COLOR-WHEEL-001 an explicit alpha survives a hue change", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsla(200, 60%, 50%, 0.4)" }), async (fixture) => fixture.evaluate(logEvents));
  await focusInput("w");
  await page().keyboard.press("ArrowLeft");
  const state = await snapshot("w");
  expect(state.channels).toEqual([199, 60, 50]);
  expect(state.alpha).toBe(0.4);
});

// --- COLOR-WHEEL-002: angles, drags across quadrants and the wrap, keyboard steps, and native Home and End.
for (const angle of [0, 45, 90, 135, 180, 225, 270, 315]) {
  test(`COLOR-WHEEL-002 a press at ${angle} degrees sets the hue to that angle, in the input, the text and the colour`, async () => {
    await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }));
    const press = await pressRing("w", angle);
    const expected = hueOfDelta(press.x - press.cx, press.y - press.cy);
    const state = await snapshot("w");
    expect(state.value).toBe(String(expected));
    expect(state.channels[0]).toBe(expected);
    expect(state.valueText.startsWith(`${expected}°,`)).toBe(true);
  });
}

test("COLOR-WHEEL-002 a drag from 350 degrees across the wrap to 10 degrees tracks the pointer in both directions", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  const press = await pressRing("w", 350, RING, { release: false });
  const start = hueOfDelta(press.x - press.cx, press.y - press.cy);
  expect((await snapshot("w")).value).toBe(String(start));
  // Move on the ring towards 10 degrees, then keep moving through the wrap.
  const to = await ringPoint("w", 10);
  await page().mouse.move(to.x, to.y, { steps: 8 });
  const forward = await snapshot("w");
  const end = await lastMove();
  expect(forward.value).toBe(String(hueAfterDrag(start, press, end)));
  // Back past 350 degrees, the other way round the wrap.
  const back = await ringPoint("w", 330);
  await page().mouse.move(back.x, back.y, { steps: 8 });
  await page().mouse.up();
  const reverse = await snapshot("w");
  const last = await lastMove();
  expect(reverse.value).toBe(String(hueAfterDrag(start, press, last)));
  expect(typed(reverse.log, "ui-value-commit").map((c) => c.reason)).toEqual(["pointer"]);
});

test("COLOR-WHEEL-002 the keyboard wraps at both ends, and Shift and PageUp and PageDown step a page of 15", async () => {
  const cases = [
    ["hsl(359, 100%, 50%)", "ArrowRight", "0"],
    ["hsl(0, 100%, 50%)", "ArrowLeft", "359"],
    ["hsl(350, 100%, 50%)", "PageUp", "0"],
    ["hsl(0, 100%, 50%)", "PageDown", "345"],
    // A page step lands on a multiple of the page size: 10 + 15 = 25 rounds to 30 (useColorWheelState.ts 184-191).
    ["hsl(10, 100%, 50%)", "Shift+ArrowRight", "30"],
    ["hsl(120, 100%, 50%)", "ArrowUp", "121"],
  ];
  for (const [defaultValue, key, expected] of cases) {
    await suite.mount(wheelMarkup({ defaultValue }), async (fixture) => fixture.evaluate(logEvents));
    await focusInput("w");
    await page().keyboard.press(key);
    const state = await snapshot("w");
    expect(state.value, `${key} from ${defaultValue}`).toBe(expected);
    expect(typed(state.log, "ui-value-commit").map((c) => c.reason), key).toEqual(["keyboard"]);
    await suite.unmount();
  }
});

test("COLOR-WHEEL-002 native Home and End on the range input are measured: Home goes to 0, and End goes to 360, which the model stores as 0", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(200, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await focusInput("w");
  await page().keyboard.press("Home");
  expect((await snapshot("w")).value).toBe("0");
  await page().keyboard.press("End");
  const state = await snapshot("w");
  // The native input reports 360, the model stores it as 0 (setHue), and the input is projected back to 0.
  expect(state.value).toBe("0");
  expect(state.channels[0]).toBe(0);
  // Native Home and End are changes, not sessions: they produce no commit (the source's onChange does not end a drag).
  expect(typed(state.log, "ui-value-commit").length).toBe(0);
});

test("COLOR-WHEEL-002 under dir=rtl the angles and the arrow keys are not mirrored, as the source has no direction handling for the wheel", async () => {
  await suite.mount(`<div dir="rtl">${wheelMarkup({ defaultValue: "hsl(120, 100%, 50%)" })}</div>`, async (fixture) => fixture.evaluate(logEvents));
  const press = await pressRing("w", 90);
  expect((await snapshot("w")).value).toBe(String(hueOfDelta(press.x - press.cx, press.y - press.cy)));
  await suite.unmount();
  await suite.mount(`<div dir="rtl">${wheelMarkup({ defaultValue: "hsl(120, 100%, 50%)" })}</div>`, async (fixture) => fixture.evaluate(logEvents));
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  expect((await snapshot("w")).value).toBe("121");
});

test("COLOR-WHEEL-002 one arrow keystroke steps once: the native arrow is suppressed in every engine", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(120, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  expect((await snapshot("w")).value).toBe("121");
});

test("COLOR-WHEEL-002 a press on the thumb changes nothing until the pointer moves, then drags the hue by the movement", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  const press = await pressThumb("w", { release: false });
  expect((await snapshot("w")).value).toBe("0");
  expect((await snapshot("w")).dragging).toBe("true");
  const to = await ringPoint("w", 90, THUMB_RADIUS);
  await page().mouse.move(to.x, to.y, { steps: 6 });
  await page().mouse.up();
  const state = await snapshot("w");
  const last = await lastMove();
  expect(state.value).toBe(String(hueAfterDrag(0, press, last)));
  expect(state.dragging).toBeNull();
  expect(typed(state.log, "ui-value-commit").map((c) => c.reason)).toEqual(["pointer"]);
});

// --- COLOR-WHEEL-003: the ring between the two radii; thin and thick rings; invalid radii are refused.
test("COLOR-WHEEL-003 a thin ring (95 to 100) accepts a press at 97 and ignores one at 85", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", inner: 95, outer: 100 }), async (fixture) => fixture.evaluate(logEvents));
  await pressRing("w", 90, 85);
  expect((await snapshot("w")).value).toBe("0");
  expect(typed((await snapshot("w")).log, "ui-value-request").length).toBe(0);
  const press = await pressRing("w", 90, 97);
  expect((await snapshot("w")).value).toBe(String(hueOfDelta(press.x - press.cx, press.y - press.cy)));
});

test("COLOR-WHEEL-003 a thick ring from the centre (0 to 100) takes a press at 10, and judges a press at the centre from the delivered point", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", inner: 0, outer: 100 }), async (fixture) => fixture.evaluate(logEvents));
  // The track's centre is at a fractional coordinate, and WebKit delivers whole pixels, so the delivered press can sit a fraction
  // of a pixel off the centre. Any radius above 0 is inside a ring whose inner radius is 0 (the hit test is strict), so the
  // expectation is taken from the delivered point: the centre itself leaves the hue alone, anything off it sets the source's hue.
  const centre = await pressRing("w", 0, 0);
  const offset = Math.hypot(centre.x - centre.cx, centre.y - centre.cy);
  expect((await snapshot("w")).value).toBe(offset > 0 ? String(hueOfDelta(centre.x - centre.cx, centre.y - centre.cy)) : "0");
  const press = await pressRing("w", 270, 10);
  expect((await snapshot("w")).value).toBe(String(hueOfDelta(press.x - press.cx, press.y - press.cy)));
});

for (const [name, attributes, pattern] of [
  ["a missing outer radius", { outer: null }, /outerRadius/],
  ["a negative inner radius", { inner: -5 }, /innerRadius must not be negative/],
  ["a zero-width ring", { inner: 80, outer: 80 }, /outerRadius must be greater/],
  ["a reversed ring", { inner: 100, outer: 60 }, /outerRadius must be greater/],
]) {
  test(`COLOR-WHEEL-003 ${name} leaves the element unready and reports one error`, async () => {
    const markup = wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", ...attributes });
    await suite.mount(markup);
    expect((await snapshot("w")).ready).toBe("false");
    const errors = await suite.consumeBrowserErrors(pattern);
    expect(errors.length).toBe(1);
  });
}

// --- COLOR-WHEEL-004: the track moves, resizes or disappears while a drag is in progress. No NaN, no stale centre.
test("COLOR-WHEEL-004 a resize of the track during a drag never produces NaN, and the thumb follows the new centre", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  const press = await pressRing("w", 0, RING, { release: false });
  const start = hueOfDelta(press.x - press.cx, press.y - press.cy);
  const mid = await ringPoint("w", 45);
  await page().mouse.move(mid.x, mid.y, { steps: 4 });
  await page().evaluate(() => {
    const track = document.querySelector('#w [data-ui-part="track"]');
    track.setAttribute("width", "240");
    track.setAttribute("height", "240");
  });
  const end = await ringPoint("w", 90);
  await page().mouse.move(end.x, end.y, { steps: 4 });
  const state = await snapshot("w");
  const last = await lastMove();
  expect(state.value).toBe(String(hueAfterDrag(start, press, last)));
  expect(Number.isFinite(Number.parseFloat(state.left))).toBe(true);
  expect(state.left).not.toContain("NaN");
  // After the next projection the thumb sits at the new centre (120, 120 in the root) plus its point.
  const centre = await page().evaluate(() => {
    const root = document.getElementById("w");
    const frame = root.getBoundingClientRect();
    const r = root.querySelector('[data-ui-part="track"]').getBoundingClientRect();
    return { x: r.left + r.width / 2 - frame.left - root.clientLeft, y: r.top + r.height / 2 - frame.top - root.clientTop };
  });
  const hue = Number(state.value) * (Math.PI / 180);
  expect(Math.abs(Number.parseFloat(state.left) - (centre.x + THUMB_RADIUS * Math.cos(hue)))).toBeLessThan(0.01);
  await page().mouse.up();
});

test("COLOR-WHEEL-004 moving the track sideways during a drag re-places the thumb without changing the drag", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  const press = await pressRing("w", 0, RING, { release: false });
  const start = hueOfDelta(press.x - press.cx, press.y - press.cy);
  await page().evaluate(() => {
    const track = document.querySelector('#w [data-ui-part="track"]');
    const spacer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    spacer.setAttribute("width", "40");
    spacer.setAttribute("height", "1");
    track.before(spacer);
  });
  const next = await ringPoint("w", 120);
  await page().mouse.move(next.x, next.y, { steps: 6 });
  await page().mouse.up();
  const state = await snapshot("w");
  const last = await lastMove();
  expect(state.value).toBe(String(hueAfterDrag(start, press, last)));
  const centre = await page().evaluate(() => {
    const root = document.getElementById("w");
    const frame = root.getBoundingClientRect();
    const r = root.querySelector('[data-ui-part="track"]').getBoundingClientRect();
    return r.left + r.width / 2 - frame.left - root.clientLeft;
  });
  expect(Math.abs(Number.parseFloat(state.left) - (centre + THUMB_RADIUS * Math.cos((Number(state.value) * Math.PI) / 180)))).toBeLessThan(0.01);
});

test("COLOR-WHEEL-004 a zero-sized track takes no press, and a removed track ends the drag without a later event", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  // Zero-size: a press at the former ring point changes nothing.
  const former = await ringPoint("w", 90);
  await page().evaluate(() => {
    const track = document.querySelector('#w [data-ui-part="track"]');
    track.setAttribute("width", "0");
    track.setAttribute("height", "0");
  });
  await pointerPressAt(page(), former.x, former.y);
  const zero = await snapshot("w");
  expect(zero.value).toBe("0");
  expect(typed(zero.log, "ui-value-request").length).toBe(0);
  expect(zero.ready).toBe("true");
  // Removed mid-drag: the session ends without a commit, the element is unready, and no NaN appears.
  await page().evaluate(() => {
    const track = document.querySelector('#w [data-ui-part="track"]');
    track.setAttribute("width", "200");
    track.setAttribute("height", "200");
  });
  await pressRing("w", 200, RING, { release: false });
  await page().evaluate(() => {
    window.__track = document.querySelector('#w [data-ui-part="track"]');
    window.__track.remove();
  });
  await page().mouse.move(10, 10, { steps: 3 });
  await page().mouse.up();
  const removed = await snapshot("w");
  expect(removed.ready).toBe("false");
  expect(removed.value).not.toContain("NaN");
  expect(typed(removed.log, "ui-value-commit").length).toBe(0);
  // Putting the track back reattaches the wheel at its default colour: an uncontrolled colour is not kept across a rebuild.
  await page().evaluate(() => {
    document.querySelector('#w [data-ui-part="thumb"]').before(window.__track);
  });
  const restored = await snapshot("w");
  expect(restored.ready).toBe("true");
  expect(restored.value).toBe("0");
});

// --- COLOR-WHEEL-005: controlled hue; a rejected change keeps the host value; a colour replaced mid-drag is the new start.
test("COLOR-WHEEL-005 a controlled wheel refuses every press and key while the host keeps its value", async () => {
  await suite.mount(wheelMarkup({ value: "hsl(90, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => document.getElementById("w").addEventListener("ui-value-request", (event) => event.preventDefault()));
  await pressRing("w", 200);
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("w");
  expect(state.value).toBe("90");
  expect(typed(state.log, "ui-value-request").length).toBeGreaterThan(0);
  expect(typed(state.log, "ui-value-change").length).toBe(0);
});

test("COLOR-WHEEL-005 a colour the host applies mid-drag becomes the new start of the drag", async () => {
  await suite.mount(wheelMarkup({ value: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => {
    const el = document.getElementById("w");
    el.addEventListener("ui-value-request", (event) => {
      el.options = { value: event.detail.value.toString("css"), outerRadius: 100, innerRadius: 60 };
    });
  });
  await pressRing("w", 0, RING, { release: false });
  const first = await ringPoint("w", 30);
  await page().mouse.move(first.x, first.y, { steps: 3 });
  const before = await lastMove();
  // The host replaces the colour mid-drag. The next movement must start from the new hue, not the old thumb point.
  await page().evaluate(() => {
    document.getElementById("w").options = { value: "hsl(300, 100%, 50%)", outerRadius: 100, innerRadius: 60 };
  });
  const second = await ringPoint("w", 60);
  await page().mouse.move(second.x, second.y, { steps: 3 });
  const end = await lastMove();
  await page().mouse.up();
  const state = await snapshot("w");
  expect(state.value).toBe(String(hueAfterDrag(300, before, end)));
});

// --- COLOR-WHEEL-006: disabled, pointer cancellation and loss, and disconnection end sessions exactly once.
test("COLOR-WHEEL-006 a disabled wheel ignores presses and keys, and every part is marked disabled", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", host: "disabled" }), async (fixture) => fixture.evaluate(logEvents));
  await pressRing("w", 120);
  await pressThumb("w");
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("w");
  expect(state.value).toBe("0");
  expect(state.log.length).toBe(0);
  expect(state.rootState).toBe("disabled");
  expect(state.trackState).toBe("disabled");
  expect(state.thumbState).toBe("disabled");
  expect(state.disabled).toBe(true);
});

for (const mode of ["pointercancel", "lostpointercapture"]) {
  test(`COLOR-WHEEL-006 a ${mode} of the captured pointer commits once with reason cancel and stops later moves`, async () => {
    await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
    // Record the pointer the controller actually captured (gotpointercapture), so the simulated loss names it.
    await page().evaluate(() => {
      window.__capture = null;
      document.addEventListener("gotpointercapture", (event) => {
        window.__capture = { target: event.target, id: event.pointerId };
      }, true);
    });
    await pressRing("w", 0, RING, { release: false });
    const mid = await ringPoint("w", 40);
    await page().mouse.move(mid.x, mid.y, { steps: 3 });
    await expect.poll(() => page().evaluate(() => window.__capture !== null)).toBe(true);
    await page().evaluate((mode) => {
      const { target, id } = window.__capture;
      if (mode === "pointercancel") target.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, bubbles: true, composed: true }));
      else target.releasePointerCapture(id);
    }, mode);
    // Chromium dispatches lostpointercapture with the next pointer input, so one move flushes it.
    await page().mouse.move(10, 20, { steps: 1 });
    await expect.poll(async () => typed((await snapshot("w")).log, "ui-value-commit").length).toBe(1);
    const before = await snapshot("w");
    const far = await ringPoint("w", 250);
    await page().mouse.move(far.x, far.y, { steps: 3 });
    await page().mouse.up();
    const after = await snapshot("w");
    expect(after.value).toBe(before.value);
    expect(typed(after.log, "ui-value-commit").map((c) => c.reason)).toEqual(["cancel"]);
  });
}

test("COLOR-WHEEL-006 disconnecting during a drag releases the session and emits no later events", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await pressRing("w", 0, RING, { release: false });
  await page().evaluate(() => {
    window.__kept = document.getElementById("w");
    window.__kept.remove();
  });
  await page().mouse.move(10, 10, { steps: 3 });
  await page().mouse.up();
  const kept = await page().evaluate(() => ({
    commits: window.__kept.__log.filter((e) => e.type === "ui-value-commit").length,
  }));
  expect(kept.commits).toBe(0);
});

// --- COLOR-WHEEL-007: the native input submits and resets the hue; its name, limits and value text are the source's.
test("COLOR-WHEEL-007 the hue input submits its value through its form, and a keystroke changes what is submitted", async () => {
  await suite.mount(`<form id="f">${wheelMarkup({ defaultValue: "hsl(120, 100%, 50%)", name: "hue" })}</form>`);
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  const data = await page().evaluate(() => Object.fromEntries(new FormData(document.getElementById("f"))));
  expect(data.hue).toBe("121");
});

test("COLOR-WHEEL-007 a form reset returns the submitted hue to the default and reports a reset change", async () => {
  await suite.mount(`<form id="f"><button type="reset" id="r">Reset</button>${wheelMarkup({ defaultValue: "hsl(120, 100%, 50%)", name: "hue" })}</form>`, async (fixture) => fixture.evaluate(logEvents));
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  await page().evaluate(() => document.getElementById("f").reset());
  // The controller reads the restored input in a later task (observeFormReset), so the reset is awaited.
  await expect.poll(async () => typed((await snapshot("w")).log, "ui-value-change").map((c) => c.reason)).toEqual(["keyboard", "reset"]);
  const state = await snapshot("w");
  const data = await page().evaluate(() => Object.fromEntries(new FormData(document.getElementById("f"))));
  expect(state.value).toBe("120");
  expect(state.channels[0]).toBe(120);
  expect(data.hue).toBe("120");
});

test("COLOR-WHEEL-007 the input's accessible name, limits and value text are the source's", async () => {
  await suite.mount(wheelMarkup({ label: "", defaultValue: "hsl(120, 100%, 50%)" }));
  const state = await snapshot("w");
  expect(state.label).toBe("Hue");
  expect(state.min).toBe("0");
  expect(state.max).toBe("360");
  expect(state.step).toBe("1");
  expect(state.valueText).toBe("120°, green");
});

// --- COLOR-WHEEL-008: complete markup is ready; the names and relationships are composed from the host's labels.
test("COLOR-WHEEL-008 complete markup is ready, the input keeps its own label, and the root gets no role", async () => {
  await suite.mount(wheelMarkup({ label: "", inputLabel: "Hue", defaultValue: "hsl(0, 100%, 50%)" }));
  const state = await snapshot("w");
  expect(state.ready).toBe("true");
  expect(state.label).toBe("Hue");
  expect(await page().evaluate(() => document.getElementById("w").getAttribute("role"))).toBeNull();
  expect(await page().evaluate(() => document.getElementById("w").getAttribute("data-ui-root"))).toBe("color-wheel");
});

test("COLOR-WHEEL-008 with no input label the input takes the host's root label", async () => {
  await suite.mount(wheelMarkup({ label: "Brand hue", defaultValue: "hsl(0, 100%, 50%)" }));
  expect((await snapshot("w")).label).toBe("Brand hue");
  expect(await page().evaluate(() => document.getElementById("w").getAttribute("aria-label"))).toBe("Brand hue");
});

test("COLOR-WHEEL-008 with no label anywhere the input is named by the channel: Hue", async () => {
  await suite.mount(wheelMarkup({ label: "", defaultValue: "hsl(0, 100%, 50%)" }));
  expect((await snapshot("w")).label).toBe("Hue");
  expect(await page().evaluate(() => document.getElementById("w").getAttribute("aria-label"))).toBeNull();
});

test("COLOR-WHEEL-008 a labelledby reference on the root is copied to the input, and with a label too the input names itself", async () => {
  await suite.mount(`<span id="lbl">Wheel</span>${wheelMarkup({ label: "", labelledby: "lbl", defaultValue: "hsl(0, 100%, 50%)" })}`);
  let state = await snapshot("w");
  expect(state.labelledby).toBe("lbl");
  expect(state.label).toBeNull();
  await suite.unmount();
  await suite.mount(`<span id="lbl">Wheel</span>${wheelMarkup({ label: "Hue", labelledby: "lbl", defaultValue: "hsl(0, 100%, 50%)" })}`);
  state = await snapshot("w");
  expect(state.label).toBe("Hue");
  expect(state.labelledby).toBe(`${state.inputId} lbl`);
  expect(state.inputId).toMatch(/^ui-color-wheel-\d+$/);
});

test("COLOR-WHEEL-008 the lang of the markup selects the locale of the default input name", async () => {
  await suite.mount(`<div lang="de">${wheelMarkup({ label: "", defaultValue: "hsl(120, 100%, 50%)" })}</div>`, async (fixture) => fixture.evaluate(logEvents));
  const expected = await page().evaluate(() => document.getElementById("w").value.getChannelName("hue", "de"));
  const state = await snapshot("w");
  expect(state.label).toBe(expected);
  expect(state.label).not.toBe("Hue");
});

test("COLOR-WHEEL-008 options assigned before the element connects are recovered when it connects", async () => {
  await suite.mount(wheelMarkup({ radii: false, label: "" }), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-color-wheel").options = { defaultValue: "hsl(45, 100%, 50%)", outerRadius: 100, innerRadius: 60 };
    });
  });
  const state = await snapshot("w");
  expect(state.ready).toBe("true");
  expect(state.value).toBe("45");
});

// --- COLOR-WHEEL-009: a complete snapshot replaces stale fields; a replaced part reattaches; a nested component's parts stay out.
test("COLOR-WHEEL-009 a complete options snapshot clears a stale disabled state and a stale name", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", host: "disabled" }));
  // The snapshot sets the name and the disabled option; the host's disabled attribute is also present.
  await page().evaluate(() => {
    document.getElementById("w").options = { defaultValue: "hsl(0, 100%, 50%)", outerRadius: 100, innerRadius: 60, name: "hue", disabled: true };
  });
  expect((await snapshot("w")).name).toBe("hue");
  expect((await snapshot("w")).disabled).toBe(true);
  // A later snapshot without them clears both. An attribute still applies while its option is absent, so the host removes it first.
  await page().evaluate(() => {
    const el = document.getElementById("w");
    el.removeAttribute("disabled");
    el.options = { defaultValue: "hsl(10, 100%, 50%)", outerRadius: 100, innerRadius: 60 };
  });
  const state = await snapshot("w");
  expect(state.disabled).toBe(false);
  expect(state.name).toBeNull();
  // The uncontrolled colour is kept: defaultValue only applies when the element is created (useControlledState).
  expect(state.value).toBe("0");
  expect(state.rootState).toBeNull();
});

test("COLOR-WHEEL-009 replacing the thumb reattaches the wheel, which is ready again and takes presses", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => {
    const thumb = document.querySelector('#w [data-ui-part="thumb"]');
    thumb.outerHTML = '<span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span>';
  });
  await expect.poll(() => page().evaluate(() => document.getElementById("w").getAttribute("data-ui-ready"))).toBe("true");
  const press = await pressRing("w", 180);
  expect((await snapshot("w")).value).toBe(String(hueOfDelta(press.x - press.cx, press.y - press.cy)));
});

test("COLOR-WHEEL-009 a nested colour area's thumb is not the wheel's thumb, and one action gives one request, one change and one commit", async () => {
  await suite.mount(
    `<ui-color-wheel id="w" outer-radius="100" inner-radius="60" default-value="hsl(0, 100%, 50%)" aria-label="Hue">` +
      `<svg data-ui-part="track" width="200" height="200" aria-hidden="true"></svg>` +
      `<input type="range" data-ui-part="input"><span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span>` +
      `<ui-color-area><div data-ui-part="area"><span data-ui-part="thumb"></span></div></ui-color-area></ui-color-wheel>`,
    async (fixture) => fixture.evaluate(logEvents),
  );
  expect((await snapshot("w")).ready).toBe("true");
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("w");
  expect(state.value).toBe("1");
  expect(typed(state.log, "ui-value-request").length).toBe(1);
  expect(typed(state.log, "ui-value-change").length).toBe(1);
  expect(typed(state.log, "ui-value-commit").length).toBe(1);
});

// --- COLOR-WHEEL-010: the controlled hue; a rejected request, an accepted one, and an options update that emits no request.
test("COLOR-WHEEL-010 reject one request, accept the next synchronously, and the committed, DOM and submitted hue agree", async () => {
  await suite.mount(`<form id="f">${wheelMarkup({ value: "hsl(120, 100%, 50%)", name: "hue" })}</form>`, async (fixture) => fixture.evaluate(logEvents));
  await page().evaluate(() => {
    const el = document.getElementById("w");
    let count = 0;
    el.addEventListener("ui-value-request", (event) => {
      count += 1;
      if (count === 1) {
        event.preventDefault();
        return;
      }
      el.options = { value: event.detail.value.toString("css"), outerRadius: 100, innerRadius: 60, name: "hue" };
    });
  });
  await focusInput("w");
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("w");
  const data = await page().evaluate(() => Object.fromEntries(new FormData(document.getElementById("f"))));
  // The first keystroke was refused, so the second one steps from 120 to 121.
  expect(state.value).toBe("121");
  expect(data.hue).toBe("121");
  const requests = typed(state.log, "ui-value-request").length;
  await page().evaluate(() => { document.getElementById("w").options = { value: "hsl(200, 100%, 50%)", outerRadius: 100, innerRadius: 60, name: "hue" }; });
  expect(typed((await snapshot("w")).log, "ui-value-request").length).toBe(requests);
});

// --- COLOR-WHEEL-011: a disconnect during a press, a reconnect, and a fresh fixture leave no stale listener or session.
test("COLOR-WHEEL-011 reconnecting after a disconnect during a press leaves no stale session, and the old target works again after a new fixture", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  await pressRing("w", 0, RING, { release: false });
  await page().evaluate(() => {
    const el = document.getElementById("w");
    const parent = el.parentNode;
    parent.removeChild(el);
    parent.appendChild(el);
  });
  const far = await ringPoint("w", 180);
  await page().mouse.move(far.x, far.y, { steps: 4 });
  await page().mouse.up();
  const state = await snapshot("w");
  expect(state.ready).toBe("true");
  expect(state.dragging).toBeNull();
  expect(state.value).toBe("0");
  expect(typed(state.log, "ui-value-commit").length).toBe(0);
  // A new fixture, and the same ring point pressed again: one press, one commit, the new instance's value.
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)" }), async (fixture) => fixture.evaluate(logEvents));
  const again = await pressRing("w", 90);
  const fresh = await snapshot("w");
  expect(fresh.value).toBe(String(hueOfDelta(again.x - again.cx, again.y - again.cy)));
  expect(typed(fresh.log, "ui-value-commit").length).toBe(1);
});

// --- COLOR-WHEEL-012: two instances are independent; destroy restores only the attributes the controller still owns.
test("COLOR-WHEEL-012 two instances keep independent values, names and events", async () => {
  await suite.mount(
    `${wheelMarkup({ id: "a", defaultValue: "hsl(0, 100%, 50%)", name: "ha" })}${wheelMarkup({ id: "b", defaultValue: "hsl(200, 100%, 50%)", name: "hb" })}`,
    async (fixture) => fixture.evaluate(logEvents),
  );
  await focusInput("a");
  await page().keyboard.press("ArrowRight");
  const a = await snapshot("a");
  const b = await snapshot("b");
  expect(a.value).toBe("1");
  expect(a.name).toBe("ha");
  expect(b.value).toBe("200");
  expect(b.name).toBe("hb");
  expect(typed(b.log, "ui-value-request").length).toBe(0);
});

test("COLOR-WHEEL-012 destroy restores only controller-owned attributes; a host value written later survives", async () => {
  await suite.mount(wheelMarkup({ defaultValue: "hsl(0, 100%, 50%)", host: 'data-host="kept"' }));
  await page().evaluate(() => {
    const el = document.getElementById("w");
    window.__kept = el;
    // The host writes the input's label after the controller wrote its own: the host's value is not the controller's last write.
    el.querySelector('input[data-ui-part="input"]').setAttribute("aria-label", "Mine");
  });
  await suite.unmount();
  const kept = await page().evaluate(() => {
    const el = window.__kept;
    const input = el.querySelector('input[data-ui-part="input"]');
    const thumb = el.querySelector('[data-ui-part="thumb"]');
    return {
      rootAttr: el.getAttribute("data-ui-root"),
      rootStyle: el.getAttribute("style"),
      inputLabel: input.getAttribute("aria-label"),
      inputValueText: input.getAttribute("aria-valuetext"),
      thumbStyle: thumb.getAttribute("style"),
      thumbHost: thumb.getAttribute("data-host"),
      rootHost: el.getAttribute("data-host"),
    };
  });
  expect(kept.rootAttr).toBeNull();
  expect(kept.rootStyle).toBeNull();
  expect(kept.inputValueText).toBeNull();
  expect(kept.inputLabel).toBe("Mine");
  expect(kept.thumbStyle).toBeNull();
  expect(kept.rootHost).toBe("kept");
  expect(kept.thumbHost).toBeNull();
});

// --- COLOR-WHEEL-013: the same markup forwards and in reverse, twice, returns to the baseline.
test("COLOR-WHEEL-013 the same markup in forward and reverse order returns to the recorded baseline", async () => {
  for (const pass of [0, 1]) {
    const values = pass === 0 ? ["hsl(0, 100%, 50%)", "hsl(180, 100%, 50%)"] : ["hsl(180, 100%, 50%)", "hsl(0, 100%, 50%)"];
    for (const defaultValue of values) {
      await suite.mount(wheelMarkup({ defaultValue }));
      const state = await snapshot("w");
      expect(state.ready).toBe("true");
      expect(state.value).toBe(defaultValue.includes("180") ? "180" : "0");
      await suite.unmount();
    }
  }
});
