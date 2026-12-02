// Color slider family: ui-color-slider, attachColorSlider and the ColorSlider thumb.
// Requirement IDs and cases follow docs/implementation/contracts/color-slider.md.
// Every case title starts with its requirement ID. Variants are loops of cases.
// Expected colour values come from the colour model (the colour-swatch build re-exports it), so an
// assertion about a channel range, formatted value or name is not a copy of the controller's own code.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPressAt } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-slider.js",
  tags: ["ui-color-slider"],
  styleOwnership: [
    { selector: '[data-ui-part="track"]', properties: ["position", "touch-action"] },
    {
      selector: '[data-ui-part="thumb"]',
      properties: ["position", "left", "top", "transform", "touch-action", "--ui-color-slider-preview"],
    },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;

// The channels of each space, and a base colour in that space that gives every channel a mid value.
const SPACE_CHANNELS = {
  rgb: ["red", "green", "blue"],
  hsl: ["hue", "saturation", "lightness"],
  hsb: ["hue", "saturation", "brightness"],
};
const BASE = { rgb: "#808080", hsl: "hsl(120, 50%, 50%)", hsb: "hsb(120, 50%, 50%)" };
const ALL_CHANNELS = ["red", "green", "blue", "hue", "saturation", "lightness", "brightness", "alpha"];
const CHANNEL_SPACE = { red: "rgb", green: "rgb", blue: "rgb", hue: "hsl", saturation: "hsl", lightness: "hsl", brightness: "hsb", alpha: "hsl" };
const ALPHA_BASE = "hsla(120, 50%, 50%, 0.5)";

/** Markup for one colour slider. `value` is controlled and `defaultValue` uncontrolled; both are colour strings. */
function sliderMarkup({
  id = "c",
  channel,
  colorSpace,
  value,
  defaultValue,
  orientation,
  disabled = false,
  name,
  form,
  label = "Hue",
  ariaLabel,
  output = true,
  svg = [200, 20],
  locale = "en-US",
  host = "",
} = {}) {
  const attrs = [
    ` id="${id}"`,
    channel !== undefined ? ` channel="${channel}"` : "",
    colorSpace !== undefined ? ` color-space="${colorSpace}"` : "",
    value !== undefined ? ` value="${value}"` : "",
    defaultValue !== undefined ? ` default-value="${defaultValue}"` : "",
    orientation !== undefined ? ` orientation="${orientation}"` : "",
    disabled ? " disabled" : "",
    name !== undefined ? ` name="${name}"` : "",
    form !== undefined ? ` form="${form}"` : "",
    ariaLabel !== undefined ? ` aria-label="${ariaLabel}"` : "",
    locale ? ` locale="${locale}"` : "",
    host ? ` ${host}` : "",
  ].join("");
  const labelPart = label === null ? "" : `<label data-ui-part="label" for="${id}-t">${label}</label>`;
  const outputPart = output ? `<output data-ui-part="output"></output>` : "";
  return (
    `<ui-color-slider${attrs}>${labelPart}${outputPart}` +
    `<div data-ui-part="track"><svg width="${svg[0]}" height="${svg[1]}" aria-hidden="true"></svg>` +
    `<input type="range" data-ui-part="thumb" id="${id}-t"></div></ui-color-slider>`
  );
}

/** Installs an event log on the element. Self-contained: it runs in the page. */
function logEvents(id) {
  const el = document.getElementById(id);
  el.__log = [];
  for (const name of ["ui-value-request", "ui-value-change", "ui-value-commit"]) {
    el.addEventListener(name, (event) => {
      // Events from a nested colour slider bubble through this element; only this element's own events are logged.
      if (event.target !== el) return;
      const d = event.detail;
      const channel = el.getAttribute("channel");
      el.__log.push({
        type: name,
        value: d.value.getChannelValue(channel),
        css: d.value.toString("css"),
        reason: d.reason,
        cancelable: event.cancelable,
      });
    });
  }
}

function snapshot(id) {
  return page().evaluate((id) => {
    const el = document.getElementById(id);
    const thumb = el.querySelector('[data-ui-part="thumb"]');
    const output = el.querySelector('[data-ui-part="output"]');
    const label = el.querySelector('[data-ui-part="label"]');
    const track = el.querySelector('[data-ui-part="track"]');
    return {
      ready: el.getAttribute("data-ui-ready"),
      rootState: el.getAttribute("data-ui-state"),
      rootRole: el.getAttribute("role"),
      rootLabel: el.getAttribute("aria-label"),
      rootLabelledby: el.getAttribute("aria-labelledby"),
      rootOrientation: el.getAttribute("data-ui-orientation"),
      rootRoot: el.getAttribute("data-ui-root"),
      rootId: el.id,
      thumbId: thumb.id,
      value: thumb.value,
      min: thumb.min,
      max: thumb.max,
      step: thumb.step,
      defaultAttr: thumb.getAttribute("value"),
      text: thumb.getAttribute("aria-valuetext"),
      labelledby: thumb.getAttribute("aria-labelledby"),
      describedby: thumb.getAttribute("aria-describedby"),
      orientation: thumb.getAttribute("aria-orientation"),
      disabled: thumb.disabled,
      thumbState: thumb.getAttribute("data-ui-state"),
      dragging: thumb.getAttribute("data-ui-dragging"),
      name: thumb.getAttribute("name"),
      form: thumb.getAttribute("form"),
      left: thumb.style.left,
      top: thumb.style.top,
      preview: thumb.style.getPropertyValue("--ui-color-slider-preview"),
      trackState: track.getAttribute("data-ui-state"),
      outputText: output ? output.textContent : null,
      outputFor: output ? output.getAttribute("for") : null,
      outputLive: output ? output.getAttribute("aria-live") : null,
      labelId: label ? label.id : null,
      log: (el.__log ?? []).map((entry) => ({ ...entry })),
    };
  }, id);
}

const typed = (log, type) => log.filter((entry) => entry.type === type);

/** The colour model's answer for a colour string in a space: channel range, formatted value and accessible text. */
function oracle({ css, space, channel, locale = "en-US" }) {
  return page().evaluate(
    async ({ css, space, channel, locale }) => {
      const m = await import("/build/behaviours/color-swatch.js");
      const colour = space ? m.parseColor(css).toFormat(space) : m.parseColor(css);
      const range = colour.getChannelRange(channel);
      const display =
        channel === "hue"
          ? m.parseColor(`hsl(${colour.getChannelValue("hue")}, 100%, 50%)`)
          : channel === "alpha"
            ? colour
            : colour.withChannelValue("alpha", 1);
      let text = colour.formatChannelValue(channel, locale);
      if (channel === "hue") text += `, ${display.getHueName(locale)}`;
      else if (channel !== "alpha") text += `, ${display.getColorName(locale)}`;
      return {
        value: colour.getChannelValue(channel),
        min: range.minValue,
        max: range.maxValue,
        step: range.step,
        pageSize: range.pageSize,
        output: colour.formatChannelValue(channel, locale),
        text,
        name: colour.getChannelName(channel, locale),
      };
    },
    { css, space, channel, locale },
  );
}

/** A channel value of a colour string, after conversion to `space`, for building the expected colour. */
function withChannel({ css, space, channel, value }) {
  return page().evaluate(
    async ({ css, space, channel, value }) => {
      const m = await import("/build/behaviours/color-swatch.js");
      const colour = space ? m.parseColor(css).toFormat(space) : m.parseColor(css);
      return colour.withChannelValue(channel, value).toString(space ? `${space}a` : "rgba");
    },
    { css, space, channel, value },
  );
}

/** The track, in viewport coordinates, and the delivered press coordinates recorded on it. */
async function recordTrackPress(id) {
  await page().evaluate((id) => {
    const track = document.querySelector(`#${id} [data-ui-part="track"]`);
    if (track.__recording) return;
    track.__recording = true;
    track.addEventListener(
      "pointerdown",
      (event) => {
        const r = track.getBoundingClientRect();
        window.__press = { x: event.clientX, y: event.clientY, left: r.left, top: r.top, width: r.width, height: r.height };
      },
      true,
    );
  }, id);
}

async function trackBox(id) {
  return page().evaluate((id) => {
    const r = document.querySelector(`#${id} [data-ui-part="track"]`).getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }, id);
}

/** A real press on the track at a fraction of it; returns the coordinates the browser delivered. */
async function pressTrack(id, fx, fy, options = {}) {
  await recordTrackPress(id);
  const b = await trackBox(id);
  await pointerPressAt(page(), b.x + b.width * fx, b.y + b.height * fy, options);
  return page().evaluate(() => window.__press);
}

/** The channel value a press at a delivered coordinate should give, computed from the colour model's range. */
function expectedFromPress(range, fraction) {
  const raw = fraction * (range.max - range.min) + range.min;
  const rounded = Math.round((raw - range.min) / range.step) * range.step + range.min;
  return Math.min(range.max, Math.max(range.min, rounded));
}

const focusThumb = (id) => page().evaluate((id) => document.querySelector(`#${id} [data-ui-part="thumb"]`).focus(), id);

// --- COLOR-SLIDER-001: every channel with its model range, and its lower, upper and intermediate values.
for (const channel of ALL_CHANNELS) {
  test(`COLOR-SLIDER-001 ${channel} takes the colour model's range, step and value`, async () => {
    const space = CHANNEL_SPACE[channel];
    const css = channel === "alpha" ? ALPHA_BASE : BASE[space];
    const expected = await oracle({ css, space, channel });
    await suite.mount(sliderMarkup({ channel, colorSpace: space, defaultValue: css }));
    const state = await snapshot("c");
    expect(state.ready).toBe("true");
    expect(Number(state.min), `${channel} minimum`).toBe(expected.min);
    expect(Number(state.max), `${channel} maximum`).toBe(expected.max);
    expect(Number(state.step), `${channel} step`).toBe(expected.step);
    expect(Number(state.value), `${channel} value`).toBeCloseTo(expected.value, 6);
    expect(state.outputText, `${channel} output`).toBe(expected.output);
    expect(state.text, `${channel} accessible value text`).toBe(expected.text);
    await suite.unmount();
  });
}

for (const channel of ALL_CHANNELS) {
  test(`COLOR-SLIDER-001 ${channel} shows its lower, upper and intermediate values exactly`, async () => {
    const space = CHANNEL_SPACE[channel];
    const css = channel === "alpha" ? ALPHA_BASE : BASE[space];
    const range = await oracle({ css, space, channel });
    // The midpoint is snapped to the channel's step, as the source snaps every value (red's 127.5 becomes 128).
    const mid = range.min + Math.round((range.max - range.min) / 2 / range.step) * range.step;
    for (const target of [range.min, mid, range.max]) {
      const colour = await withChannel({ css, space, channel, value: target });
      await suite.mount(sliderMarkup({ channel, colorSpace: space, value: colour }));
      const state = await snapshot("c");
      expect(Number(state.value), `${channel} at ${target}`).toBeCloseTo(target, 6);
      await suite.unmount();
    }
  });
}

// --- COLOR-SLIDER-002: changing one channel keeps every other channel, alpha included.
// Each pair is a channel and the space whose base colour holds it. Alpha is taken in hsl, where it has a mid value.
const CHANNEL_PAIRS = [
  ["red", "rgb"],
  ["green", "rgb"],
  ["blue", "rgb"],
  ["hue", "hsl"],
  ["saturation", "hsl"],
  ["lightness", "hsl"],
  ["hue", "hsb"],
  ["saturation", "hsb"],
  ["brightness", "hsb"],
  ["alpha", "hsl"],
];
const ALL_OF_SPACE = { rgb: ["red", "green", "blue"], hsl: ["hue", "saturation", "lightness"], hsb: ["hue", "saturation", "brightness"] };

for (const [channel, space] of CHANNEL_PAIRS) {
  test(`COLOR-SLIDER-002 ${channel} in ${space}: a step down keeps every other channel and alpha`, async () => {
    const css = channel === "alpha" || space === "hsl" ? ALPHA_BASE : BASE[space];
    const before = await oracle({ css, space, channel });
    const others = [...ALL_OF_SPACE[space], "alpha"].filter((name) => name !== channel);
    const beforeOthers = await page().evaluate(
      async ({ css, space, others }) => {
        const m = await import("/build/behaviours/color-swatch.js");
        const colour = m.parseColor(css).toFormat(space);
        return Object.fromEntries(others.map((name) => [name, colour.getChannelValue(name)]));
      },
      { css, space, others },
    );
    await suite.mount(sliderMarkup({ channel, colorSpace: space, defaultValue: css }));
    await page().evaluate(logEvents, "c");
    await focusThumb("c");
    await page().keyboard.press("Shift+ArrowLeft");
    const state = await snapshot("c");
    expect(Number(state.value), `${channel} steps down by its page`).toBeCloseTo(Math.max(before.min, before.value - before.pageSize), 6);
    const afterOthers = await page().evaluate(
      ({ others }) => {
        const now = document.getElementById("c").value;
        return Object.fromEntries(others.map((name) => [name, now.getChannelValue(name)]));
      },
      { others },
    );
    for (const name of others) {
      expect(afterOthers[name], `${channel} step kept ${name}`).toBeCloseTo(beforeOthers[name], 6);
    }
    await suite.unmount();
  });
}

// --- COLOR-SLIDER-003: orientation and direction for keyboard and real pointer adjustments; text agrees with output.
test("COLOR-SLIDER-003 horizontal LTR: Shift+Arrow steps by the channel's page size in each direction", async () => {
  const before = await oracle({ css: "#808080", space: "rgb", channel: "red" });
  await suite.mount(sliderMarkup({ channel: "red", defaultValue: "#808080" }));
  await focusThumb("c");
  await page().keyboard.press("Shift+ArrowRight");
  expect(Number((await snapshot("c")).value)).toBe(before.value + before.pageSize);
  await page().keyboard.press("Shift+ArrowLeft");
  await page().keyboard.press("Shift+ArrowLeft");
  expect(Number((await snapshot("c")).value)).toBe(before.value - before.pageSize);
  await suite.unmount();
});

test("COLOR-SLIDER-003 right-to-left: ArrowRight decreases and ArrowLeft increases, in every engine", async () => {
  await suite.mount(`<div dir="rtl">${sliderMarkup({ channel: "red", defaultValue: "#808080" })}</div>`);
  await focusThumb("c");
  await page().keyboard.press("ArrowRight");
  expect(Number((await snapshot("c")).value)).toBe(127);
  await page().keyboard.press("ArrowLeft");
  await page().keyboard.press("ArrowLeft");
  expect(Number((await snapshot("c")).value)).toBe(129);
  await suite.unmount();
});

test("COLOR-SLIDER-003 right-to-left: Shift+ArrowRight decreases by a page", async () => {
  await suite.mount(`<div dir="rtl">${sliderMarkup({ channel: "red", defaultValue: "#808080" })}</div>`);
  await focusThumb("c");
  await page().keyboard.press("Shift+ArrowRight");
  expect(Number((await snapshot("c")).value)).toBe(128 - 17);
  await suite.unmount();
});

test("COLOR-SLIDER-003 vertical: Shift+ArrowUp steps up and Shift+ArrowDown steps down by a page", async () => {
  await suite.mount(sliderMarkup({ channel: "red", defaultValue: "#808080", orientation: "vertical", svg: [20, 200] }));
  await focusThumb("c");
  await page().keyboard.press("Shift+ArrowUp");
  expect(Number((await snapshot("c")).value)).toBe(128 + 17);
  await page().keyboard.press("Shift+ArrowDown");
  await page().keyboard.press("Shift+ArrowDown");
  expect(Number((await snapshot("c")).value)).toBe(128 - 17);
  const state = await snapshot("c");
  expect(state.orientation).toBe("vertical");
  expect(state.rootOrientation).toBe("vertical");
  await suite.unmount();
});

for (const fraction of [0.25, 0.8]) {
  test(`COLOR-SLIDER-003 horizontal LTR pointer at ${fraction} sets the channel the model gives, and the text agrees with the output`, async () => {
    const range = await oracle({ css: "#808080", space: "rgb", channel: "red" });
    await suite.mount(sliderMarkup({ channel: "red", defaultValue: "#808080" }));
    await page().evaluate(logEvents, "c");
    const delivered = await pressTrack("c", fraction, 0.5, { release: true });
    const box = await trackBox("c");
    const actual = expectedFromPress(range, (delivered.x - box.x) / box.width);
    const state = await snapshot("c");
    expect(Number(state.value)).toBeCloseTo(actual, 6);
    expect(state.text.startsWith(state.outputText), "text starts with the output").toBe(true);
    expect(Number(state.outputText), "red's output is its decimal value").toBe(actual);
    await suite.unmount();
  });
}

test("COLOR-SLIDER-003 vertical pointer: the top of the track is the maximum", async () => {
  const range = await oracle({ css: "#808080", space: "rgb", channel: "red" });
  await suite.mount(sliderMarkup({ channel: "red", defaultValue: "#808080", orientation: "vertical", svg: [20, 200] }));
  const delivered = await pressTrack("c", 0.5, 0.2, { release: true });
  const box = await trackBox("c");
  const fraction = 1 - (delivered.y - box.y) / box.height;
  expect(Number((await snapshot("c")).value)).toBeCloseTo(expectedFromPress(range, fraction), 6);
  await suite.unmount();
});

test("COLOR-SLIDER-003 right-to-left pointer: a press at the left edge gives the maximum", async () => {
  const range = await oracle({ css: "#808080", space: "rgb", channel: "red" });
  await suite.mount(`<div dir="rtl">${sliderMarkup({ channel: "red", defaultValue: "#808080" })}</div>`);
  const delivered = await pressTrack("c", 0.25, 0.5, { release: true });
  const box = await trackBox("c");
  const fraction = 1 - (delivered.x - box.x) / box.width;
  expect(Number((await snapshot("c")).value)).toBeCloseTo(expectedFromPress(range, fraction), 6);
  await suite.unmount();
});

// --- COLOR-SLIDER-004: a channel or space replaced during a drag cancels it; a stale move never reaches the new channel.
for (const change of [{ channel: "saturation" }, { colorSpace: "hsb", channel: "brightness" }]) {
  test(`COLOR-SLIDER-004 replacing ${Object.keys(change).map((k) => `${k} ${change[k]}`).join(" and ")} mid-drag ends the drag as cancel and applies no later move`, async () => {
    const css = "hsl(120, 50%, 50%)";
    await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: css }));
    await page().evaluate(logEvents, "c");
    const box = await page().evaluate(() => {
      const r = document.querySelector('#c [data-ui-part="thumb"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await pointerPressAt(page(), box.x, box.y, { release: false });
    await page().mouse.move(box.x + 30, box.y, { steps: 3 });
    const beforeChange = await snapshot("c");
    expect(beforeChange.dragging).toBe("true");
    await page().evaluate((change) => {
      const el = document.getElementById("c");
      el.options = { channel: change.channel ?? "hue", colorSpace: change.colorSpace ?? "hsl", defaultValue: "hsl(120, 50%, 50%)" };
    }, change);
    const cut = await snapshot("c");
    expect(cut.dragging, "the drag ended with the change").toBeNull();
    const commits = typed(cut.log, "ui-value-commit");
    expect(commits.length, "exactly one commit for the cancelled drag").toBe(1);
    expect(commits[0].reason).toBe("cancel");
    await page().mouse.move(box.x + 120, box.y, { steps: 4 });
    await page().mouse.up();
    const after = await snapshot("c");
    expect(typed(after.log, "ui-value-commit").length, "no commit after the change").toBe(1);
    expect(after.value, "a stale move did not change the value").toBe(cut.value);
    await suite.unmount();
  });
}

test("COLOR-SLIDER-004 pointer cancel ends the drag by the captured pointer, not a fixed id", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  await page().evaluate(logEvents, "c");
  await page().evaluate(() => {
    const thumb = document.querySelector('#c [data-ui-part="thumb"]');
    thumb.addEventListener("gotpointercapture", (event) => {
      window.__captured = event.pointerId;
    });
  });
  const box = await page().evaluate(() => {
    const r = document.querySelector('#c [data-ui-part="thumb"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await pointerPressAt(page(), box.x, box.y, { release: false });
  await page().mouse.move(box.x + 25, box.y, { steps: 2 });
  await page().evaluate(() => {
    const thumb = document.querySelector('#c [data-ui-part="thumb"]');
    thumb.dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.__captured, bubbles: true }));
  });
  const state = await snapshot("c");
  const commits = typed(state.log, "ui-value-commit");
  expect(commits.length).toBe(1);
  expect(commits[0].reason).toBe("cancel");
  await page().mouse.up();
  await suite.unmount();
});

// --- COLOR-SLIDER-005: controlled refusal, disabled, and an external replacement; event counts stay right.
test("COLOR-SLIDER-005 a refused key step restores the controlled value and commits once with it", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", value: "hsl(120, 50%, 50%)" }));
  await page().evaluate(logEvents, "c");
  await page().evaluate(() => {
    document.getElementById("c").addEventListener("ui-value-request", (event) => event.preventDefault());
  });
  await focusThumb("c");
  await page().keyboard.press("Shift+ArrowRight");
  const state = await snapshot("c");
  expect(Number(state.value)).toBe(120);
  expect(typed(state.log, "ui-value-change").length, "no change for a refused request").toBe(0);
  const commits = typed(state.log, "ui-value-commit");
  expect(commits.length).toBe(1);
  expect(commits[0].value).toBe(120);
  await suite.unmount();
});

test("COLOR-SLIDER-005 a disabled slider ignores pointer presses and asks nothing", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)", disabled: true }));
  await page().evaluate(logEvents, "c");
  const box = await page().evaluate(() => {
    const r = document.querySelector('#c [data-ui-part="track"]').getBoundingClientRect();
    return { x: r.left + r.width * 0.8, y: r.top + r.height / 2 };
  });
  await pointerPressAt(page(), box.x, box.y, { release: true });
  const state = await snapshot("c");
  expect(state.disabled).toBe(true);
  expect(state.thumbState).toBe("disabled");
  expect(state.log.length, "no request, change or commit").toBe(0);
  expect(Number(state.value)).toBe(120);
  await suite.unmount();
});

test("COLOR-SLIDER-005 an external value replacement moves the thumb without a request or a change", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", value: "hsl(120, 50%, 50%)" }));
  await page().evaluate(logEvents, "c");
  await page().evaluate(() => {
    document.getElementById("c").setAttribute("value", "hsl(200, 50%, 50%)");
  });
  const state = await snapshot("c");
  expect(Number(state.value)).toBe(200);
  expect(state.log.length, "an external value emits nothing").toBe(0);
  await suite.unmount();
});

// --- COLOR-SLIDER-006: submitted channel values, reset to defaults, disabled exclusion, external form.
test("COLOR-SLIDER-006 submits the named channel value, resets to the default, and excludes a disabled slider", async () => {
  await suite.mount(
    `<form id="f">${sliderMarkup({ channel: "hue", colorSpace: "hsl", name: "hue", defaultValue: "hsl(120, 50%, 50%)" })}</form>`,
  );
  const submitted = () => page().evaluate(() => new FormData(document.getElementById("f")).get("hue"));
  expect(await submitted()).toBe("120");
  await focusThumb("c");
  await page().keyboard.press("Shift+ArrowRight");
  expect(await submitted()).toBe("135");
  await page().evaluate(logEvents, "c");
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(async () => typed((await snapshot("c")).log, "ui-value-change").map((entry) => entry.reason)).toEqual(["reset"]);
  expect(await submitted(), "reset returns to the default").toBe("120");
  expect(typed((await snapshot("c")).log, "ui-value-change")[0].value).toBe(120);
  await page().evaluate(() => {
    document.getElementById("c").options = { channel: "hue", colorSpace: "hsl", name: "hue", disabled: true, defaultValue: "hsl(120, 50%, 50%)" };
  });
  expect(await page().evaluate(() => new FormData(document.getElementById("f")).has("hue")), "disabled is excluded").toBe(false);
  await suite.unmount();
});

test("COLOR-SLIDER-006 a form association names an input outside the form", async () => {
  await suite.mount(
    `<form id="ext"></form>${sliderMarkup({ channel: "saturation", colorSpace: "hsl", name: "sat", form: "ext", defaultValue: "hsl(120, 50%, 50%)" })}`,
  );
  const value = await page().evaluate(() => new FormData(document.getElementById("ext")).get("sat"));
  expect(value).toBe("50");
  await suite.unmount();
});

// --- COLOR-SLIDER-007: hue, non-alpha and alpha display colours are separate, and alpha keeps its model alpha.
for (const channel of ["hue", "saturation", "lightness", "brightness", "red", "alpha"]) {
  test(`COLOR-SLIDER-007 the ${channel} thumb previews the colour the model gives for it`, async () => {
    const space = CHANNEL_SPACE[channel];
    const css = channel === "alpha" ? ALPHA_BASE : BASE[space];
    const expected = await page().evaluate(
      async ({ css, space, channel }) => {
        const m = await import("/build/behaviours/color-swatch.js");
        const colour = m.parseColor(css).toFormat(space);
        const display =
          channel === "hue"
            ? m.parseColor(`hsl(${colour.getChannelValue("hue")}, 100%, 50%)`)
            : channel === "alpha"
              ? colour
              : colour.withChannelValue("alpha", 1);
        return display.toString("css");
      },
      { css, space, channel },
    );
    await suite.mount(sliderMarkup({ channel, colorSpace: space, defaultValue: css }));
    const state = await snapshot("c");
    expect(state.preview, `${channel} preview`).toBe(expected);
    if (channel === "alpha") expect(state.preview, "alpha keeps its 0.5 alpha").toMatch(/0\.5\)$/);
    else expect(state.preview, `${channel} is opaque`).toMatch(/, 1\)$/);
    await suite.unmount();
  });
}

// --- COLOR-SLIDER-008: complete markup, names and relationships, readiness, a label click, and a value set before upgrade.
test("COLOR-SLIDER-008 complete markup is ready with its label, output and relationships", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(state.rootRole).toBe("group");
  expect(state.rootLabelledby).toBe(state.labelId);
  expect(state.rootLabel).toBeNull();
  expect(state.labelledby).toBe(state.labelId);
  expect(state.outputFor).toBe(state.thumbId);
  expect(state.outputLive).toBe("off");
  expect(state.rootRoot).toBe("color-slider");
  expect(state.outputText).toBe("120°");
  await suite.unmount();
});

test("COLOR-SLIDER-008 with no label, the group is named by the channel and the thumb points at the group", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)", label: null }));
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(state.rootLabel).toBe("Hue");
  expect(state.labelledby).toBe("c");
  await suite.unmount();
});

test("COLOR-SLIDER-008 a host aria-label names the group and the thumb still follows the group", async () => {
  await suite.mount(sliderMarkup({ channel: "saturation", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)", label: null, ariaLabel: "Strength" }));
  const state = await snapshot("c");
  expect(state.rootLabel).toBe("Strength");
  expect(state.labelledby).toBe("c");
  await suite.unmount();
});

test("COLOR-SLIDER-008 a label click focuses the thumb in every engine", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  await page().evaluate(() => document.querySelector('#c [data-ui-part="label"]').click());
  expect(await page().evaluate(() => document.activeElement?.getAttribute("data-ui-part"))).toBe("thumb");
  await suite.unmount();
});

test("COLOR-SLIDER-008 a value assigned before upgrade is recovered at connection", async () => {
  // The initialiser runs on the detached fixture, before the first connection (component-file.js mount).
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", label: "Hue" }), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-color-slider").options = { channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" };
    });
  });
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(Number(state.value)).toBe(120);
  await suite.unmount();
});

test("COLOR-SLIDER-008 an invalid structure leaves the element unready and reports the problem", async () => {
  await suite.mount(
    `<ui-color-slider id="c" channel="hue" color-space="hsl" default-value="hsl(120, 50%, 50%)"><output data-ui-part="output"></output></ui-color-slider>`,
  );
  expect(await page().evaluate(() => document.getElementById("c").getAttribute("data-ui-ready"))).toBe("false");
  await suite.consumeBrowserErrors(/track part/);
  await suite.unmount();
});

// --- COLOR-SLIDER-009: a complete snapshot replaces the options; stale options disappear; boundaries hold; one action, one request.
test("COLOR-SLIDER-009 a complete options snapshot clears a stale disabled state and a stale name", async () => {
  // Both come from .options, not attributes: an attribute would still apply after a snapshot that omits it.
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  await page().evaluate(() => {
    document.getElementById("c").options = { channel: "hue", colorSpace: "hsl", name: "hue", defaultValue: "hsl(120, 50%, 50%)", disabled: true };
  });
  expect((await snapshot("c")).disabled).toBe(true);
  await page().evaluate(() => {
    document.getElementById("c").options = { channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" };
  });
  const state = await snapshot("c");
  expect(state.disabled, "stale disabled removed").toBe(false);
  expect(state.thumbState, "stale token removed").toBeNull();
  expect(state.name, "stale name removed").toBeNull();
  await suite.unmount();
});

test("COLOR-SLIDER-009 a nested colour slider keeps its own thumb, value and events", async () => {
  await suite.mount(
    `<ui-color-slider id="outer" channel="hue" color-space="hsl" default-value="hsl(120, 50%, 50%)" locale="en-US">` +
      `<div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg>` +
      `<input type="range" data-ui-part="thumb" id="outer-t">` +
      `<ui-color-slider id="inner" channel="red" default-value="#808080" locale="en-US">` +
      `<div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg><input type="range" data-ui-part="thumb" id="inner-t"></div>` +
      `</ui-color-slider></div></ui-color-slider>`,
  );
  await page().evaluate(logEvents, "outer");
  await page().evaluate(logEvents, "inner");
  const counts = await page().evaluate(() => {
    const outer = document.getElementById("outer");
    return {
      ready: outer.getAttribute("data-ui-ready"),
      innerReady: document.getElementById("inner").getAttribute("data-ui-ready"),
      outerThumbId: outer.querySelector('[data-ui-part="thumb"]').id,
    };
  });
  expect(counts.ready).toBe("true");
  expect(counts.innerReady).toBe("true");
  expect(counts.outerThumbId).toBe("outer-t");
  await focusThumb("inner");
  await page().keyboard.press("ArrowRight");
  expect(Number((await snapshot("inner")).value)).toBe(129);
  const outer = await snapshot("outer");
  expect(Number(outer.value), "outer is unaffected").toBe(120);
  expect(outer.log.length, "outer's own events: none").toBe(0);
  await suite.unmount();
});

test("COLOR-SLIDER-009 one keystroke makes one request and one change", async () => {
  await suite.mount(sliderMarkup({ channel: "red", defaultValue: "#808080" }));
  await page().evaluate(logEvents, "c");
  await focusThumb("c");
  await page().keyboard.press("ArrowRight");
  const state = await snapshot("c");
  expect(typed(state.log, "ui-value-request").length).toBe(1);
  expect(typed(state.log, "ui-value-change").length).toBe(1);
  expect(typed(state.log, "ui-value-commit").length).toBe(1);
  await suite.unmount();
});

test("COLOR-SLIDER-009 replacing the output part reattaches and the new part shows the value", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  await page().evaluate(() => {
    const old = document.querySelector("#c output");
    const fresh = document.createElement("output");
    fresh.setAttribute("data-ui-part", "output");
    old.replaceWith(fresh);
  });
  await page().evaluate(() => new Promise((resolve) => queueMicrotask(resolve)));
  const state = await snapshot("c");
  expect(state.ready).toBe("true");
  expect(state.outputText).toBe("120°");
  await suite.unmount();
});

// --- COLOR-SLIDER-010: for every controlled channel, one request refused, the next accepted by the host in the
// same handler, and the committed value, the DOM and the submitted value all agree. An options update asks nothing.
for (const channel of ALL_CHANNELS) {
  test(`COLOR-SLIDER-010 ${channel}: a refused request keeps the host value, an accepted one applies, and submission agrees`, async () => {
    const space = CHANNEL_SPACE[channel];
    const css = channel === "alpha" ? ALPHA_BASE : BASE[space];
    const expected = await oracle({ css, space, channel });
    await suite.mount(`<form id="f">${sliderMarkup({ channel, colorSpace: space, name: "v", value: css })}</form>`);
    await page().evaluate(
      ({ channel, space }) => {
        const el = document.getElementById("c");
        el.__requests = 0;
        el.addEventListener("ui-value-request", (event) => {
          el.__requests += 1;
          if (el.__requests === 1) {
            event.preventDefault();
            return;
          }
          // The host accepts the second request synchronously by applying it as the new value.
          el.options = { channel, colorSpace: space, name: "v", value: event.detail.value.toString(space === "rgb" ? "rgba" : `${space}a`) };
        });
      },
      { channel, space },
    );
    await page().evaluate(logEvents, "c");
    await focusThumb("c");
    await page().keyboard.press("Shift+ArrowRight");
    await page().keyboard.press("Shift+ArrowRight");
    const state = await snapshot("c");
    expect(state.log.filter((entry) => entry.type === "ui-value-request").length, "two requests").toBe(2);
    expect(typed(state.log, "ui-value-change").length, "controlled never emits a change from a request").toBe(0);
    expect(Number(state.value), `${channel} applied the accepted step`).toBeCloseTo(expected.value + expected.pageSize, 6);
    const submitted = await page().evaluate(() => new FormData(document.getElementById("f")).get("v"));
    expect(Number(submitted), "submitted value agrees with the DOM").toBeCloseTo(Number(state.value), 6);
    expect(state.text.startsWith(state.outputText), "the accessible text starts with the output").toBe(true);
    await suite.unmount();
  });
}

// --- COLOR-SLIDER-011: a disconnect during a drag leaves no stale listener, capture or callback behind.
test("COLOR-SLIDER-011 disconnect mid-drag, then reconnect: the old press emits nothing and the new instance works", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" }));
  await page().evaluate(logEvents, "c");
  const box = await page().evaluate(() => {
    const r = document.querySelector('#c [data-ui-part="thumb"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await pointerPressAt(page(), box.x, box.y, { release: false });
  await page().mouse.move(box.x + 20, box.y, { steps: 2 });
  await page().evaluate(() => {
    const el = document.getElementById("c");
    el.__holder = el.parentNode;
    el.remove();
    el.__holder.appendChild(el);
  });
  const reconnected = await snapshot("c");
  expect(reconnected.ready).toBe("true");
  expect(reconnected.dragging, "no session survives the disconnect").toBeNull();
  const logAtReconnect = reconnected.log.length;
  await page().mouse.move(box.x + 200, box.y, { steps: 3 });
  await page().mouse.up();
  const after = await snapshot("c");
  expect(after.log.length, "the old press emitted nothing after reconnect").toBe(logAtReconnect);
  expect(Number(after.value), "the old press did not move the value").toBe(Number(reconnected.value));
  await suite.unmount();
});

// --- COLOR-SLIDER-012: two instances and a nested composition stay independent; destroy restores only what it owns.
test("COLOR-SLIDER-012 two instances keep their values, identities and events apart", async () => {
  await suite.mount(
    sliderMarkup({ id: "a", channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)", label: "A" }) +
      sliderMarkup({ id: "b", channel: "red", defaultValue: "#808080", label: "B" }),
  );
  await page().evaluate(logEvents, "a");
  await page().evaluate(logEvents, "b");
  await focusThumb("b");
  await page().keyboard.press("ArrowRight");
  const a = await snapshot("a");
  const b = await snapshot("b");
  expect(Number(a.value)).toBe(120);
  expect(Number(b.value)).toBe(129);
  expect(a.log.length).toBe(0);
  expect(typed(b.log, "ui-value-change").length).toBe(1);
  expect(a.labelId).not.toBe(b.labelId);
  expect(a.thumbId).not.toBe(b.thumbId);
  await suite.unmount();
});

test("COLOR-SLIDER-012 destroy restores only controller-owned attributes; a later host write survives", async () => {
  await suite.mount(sliderMarkup({ channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)", label: null }));
  await page().evaluate(() => {
    const el = document.getElementById("c");
    el.setAttribute("aria-label", "Host name");
  });
  await page().evaluate(() => {
    const el = document.getElementById("c");
    const parent = el.parentNode;
    el.remove();
    parent.appendChild(el);
  });
  const state = await snapshot("c");
  expect(state.rootLabel).toBe("Host name");
  expect(state.rootRoot).toBe("color-slider");
  await suite.unmount();
});

// --- COLOR-SLIDER-013: the case sequence runs twice on one page, forward then reverse, and returns to the recorded baseline.
test("COLOR-SLIDER-013 the same markup in forward and reverse order returns each time to the recorded baseline", async () => {
  const sequence = [
    { channel: "hue", colorSpace: "hsl", defaultValue: "hsl(120, 50%, 50%)" },
    { channel: "red", defaultValue: "#808080" },
    { channel: "alpha", colorSpace: "hsl", defaultValue: "hsla(120, 50%, 50%, 0.5)" },
  ];
  for (const pass of [0, 1]) {
    const order = pass === 0 ? sequence : [...sequence].reverse();
    for (const config of order) {
      await suite.mount(sliderMarkup(config));
      const state = await snapshot("c");
      expect(state.ready).toBe("true");
      expect(state.rootRoot).toBe("color-slider");
      await suite.unmount();
      await expectReleased(page());
    }
  }
});
