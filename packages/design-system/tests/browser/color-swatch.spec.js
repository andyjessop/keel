// ColorSwatch family suite and shared colour value model suite (contract
// `color-swatch`, revision 1). Swatch cases are COLOR-SWATCH-001 to 012 and 115;
// colour-model cases are COLOR-SWATCH-101 to 114. The model is reached through
// the behaviour entry, which re-exports src/internal/color.ts.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";

const MODEL = "/build/behaviours/color-swatch.js";
const PROPERTY = "--ui-color-swatch-color";

const suite = componentFile(test, {
  entry: "/build/elements/color-swatch.js",
  tags: ["ui-color-swatch"],
  // The only inline style a swatch writes (contract amendment A-1).
  styleOwnership: [{ selector: '[data-ui-root="color-swatch"]', properties: [PROPERTY] }],
  verifyReleased: expectReleased,
});

// Every event name in src/internal/events.ts at the time of writing. The swatch
// dispatches none of them.
const EVENTS = [
  "ui-value-request", "ui-value-change", "ui-input-request", "ui-expanded-request",
  "ui-focus-request", "ui-sort-request", "ui-open-request", "ui-open-change",
  "ui-action", "ui-press", "ui-remove-request", "ui-load-more", "ui-files",
  "ui-drag-start", "ui-drag-move", "ui-drag-end", "ui-drop-enter", "ui-drop-move",
  "ui-drop-exit", "ui-drop", "ui-drop-activate", "ui-column-resize",
  "ui-toast-change", "ui-view-change",
];

const ALL_ZERO = {
  attachments: 0, machines: 0, listeners: 0, timers: 0, frames: 0,
  observers: 0, captures: 0, subscriptions: 0, operations: 0, services: 0,
};

const SIZED = '<svg width="24" height="24" aria-hidden="true"><rect width="24" height="24"></rect></svg>';
const swatch = (attributes = "", inner = "") => `<ui-color-swatch ${attributes}>${inner}</ui-color-swatch>`;

/** Make the colour model reachable as `window.__m` for one case. */
async function useModel() {
  const page = suite.page;
  await page.evaluate(async (url) => {
    window.__m = await import(url);
  }, MODEL);
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__m; }));
}

/** Record every registered ui-* event seen anywhere in the document. */
async function recordEvents() {
  const page = suite.page;
  await page.evaluate((names) => {
    const log = [];
    const handler = (event) => log.push(event.type);
    for (const name of names) document.addEventListener(name, handler, true);
    window.__eventLog = {
      log,
      remove: () => { for (const name of names) document.removeEventListener(name, handler, true); },
    };
  }, EVENTS);
  suite.trackHostCleanup(() => page.evaluate(() => { window.__eventLog?.remove(); delete window.__eventLog; }));
}
const eventsSeen = () => suite.page.evaluate(() => window.__eventLog.log.slice());

const read = (locator) =>
  locator.evaluate((el) => ({
    role: el.getAttribute("role"),
    roledescription: el.getAttribute("aria-roledescription"),
    label: el.getAttribute("aria-label"),
    labelledby: el.getAttribute("aria-labelledby"),
    id: el.getAttribute("id"),
    ready: el.getAttribute("data-ui-ready"),
    root: el.getAttribute("data-ui-root"),
    property: el.style.getPropertyValue("--ui-color-swatch-color"),
    style: el.getAttribute("style"),
  }));

const first = () => suite.page.locator("ui-color-swatch").first();

/** Direct attachments have no element lifecycle: a case destroys its own handles. */
const releaseHandles = () =>
  suite.page.evaluate(() => {
    for (const el of document.getElementById("fixture").querySelectorAll("*")) el.__handle?.destroy();
  });
const expectLabel = (locator, label) => expect(locator).toHaveAttribute("aria-label", label);
const GENERATED = /^ui-color-swatch-\d+$/;

// A small seeded generator (mulberry32). Seeds are recorded in the case comments.
const SEED = 20260330;
const SEEDED = `
  const mulberry32 = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };`;

// ---------------------------------------------------------------------------
// COLOR-SWATCH-001 representative colours, accessible description and data agree

test("COLOR-SWATCH-001 hex colour is exposed as an image named by its colour", async () => {
  await suite.mount(swatch('color="#FF0000"'));
  const page = suite.page;
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expect(page.getByRole("img", { name: "vibrant red" })).toHaveCount(1);
  await expect(first()).toHaveAttribute("role", "img");
  await expect(first()).toHaveAttribute("aria-roledescription", "color swatch");
  await expectLabel(first(), "vibrant red");
});

test("COLOR-SWATCH-001 rgb colour names its colour", async () => {
  await suite.mount(swatch('color="rgb(0, 255, 0)"'));
  await expect(suite.page.getByRole("img", { name: "very light vibrant green" })).toHaveCount(1);
});

test("COLOR-SWATCH-001 hsl colour names its colour", async () => {
  await suite.mount(swatch('color="hsl(60, 100%, 50%)"'));
  await expect(suite.page.getByRole("img", { name: "very light vibrant yellow" })).toHaveCount(1);
});

test("COLOR-SWATCH-001 hsb colour names its colour", async () => {
  await suite.mount(swatch('color="hsb(0, 0%, 50%)"'));
  await expect(suite.page.getByRole("img", { name: "gray" })).toHaveCount(1);
  await expect(first()).toHaveJSProperty("cssColor", "hsla(0, 0%, 50%, 1)");
});

for (const [syntax, value] of [
  ["hexa", "#ff000080"],
  ["rgba", "rgba(255, 0, 0, 0.5)"],
  ["hsla", "hsla(0, 100%, 50%, 0.5)"],
  ["hsba", "hsba(0, 100%, 100%, 0.5)"],
]) {
  test(`COLOR-SWATCH-001 alpha input ${syntax} keeps its transparency in the name`, async () => {
    await suite.mount(swatch(`color="${value}"`));
    await expectLabel(first(), "vibrant red, 50% transparent");
  });
}

test("COLOR-SWATCH-001 white names white", async () => {
  await suite.mount(swatch('color="#FFFFFF"'));
  await expectLabel(first(), "white");
});

test("COLOR-SWATCH-001 black names black", async () => {
  await suite.mount(swatch('color="#000000"'));
  await expectLabel(first(), "black");
});

test("COLOR-SWATCH-001 a Color object is accepted like its string", async () => {
  await useModel();
  await suite.mount(swatch("") + swatch('color="hsl(0, 100%, 50%)"'), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelector("ui-color-swatch").options = { color: window.__m.parseColor("hsl(0, 100%, 50%)") };
    });
  });
  const [byObject, byString] = await suite.page.locator("ui-color-swatch").all();
  await expect(byObject).toHaveAttribute("aria-label", "vibrant red");
  expect(await byObject.evaluate((el) => [el.color.getColorSpace(), el.color.toString("hsl")])).toEqual(["hsl", "hsl(0, 100%, 50%)"]);
  expect(await byString.evaluate((el) => el.cssColor)).toBe(await byObject.evaluate((el) => el.cssColor));
});

test("COLOR-SWATCH-001 readouts agree with the rendered semantics", async () => {
  const inputs = ["#FF0000", "rgb(0, 255, 0)", "hsl(60, 100%, 50%)", "hsb(0, 0%, 50%)", "#ff000080", "rgba(255, 0, 0, 0.5)", "hsla(0, 100%, 50%, 0.5)", "hsba(0, 100%, 100%, 0.5)"];
  await suite.mount(inputs.map((value) => swatch(`color="${value}"`, '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>')).join(""));
  const rows = await suite.page.locator("ui-color-swatch").evaluateAll((elements) =>
    elements.map((el) => ({
      label: el.getAttribute("aria-label"),
      accessibleLabel: el.accessibleLabel,
      name: el.resolvedName,
      css: el.cssColor,
      hexa: el.color.toString("hexa"),
      property: el.style.getPropertyValue("--ui-color-swatch-color"),
      fill: el.querySelector("[data-ui-part=paint]").getAttribute("fill"),
    })),
  );
  expect(rows).toHaveLength(inputs.length);
  for (const row of rows) {
    expect(row.accessibleLabel).toBe(row.label);
    expect(row.name).toBe(row.label);
    expect(row.property).toBe(row.css);
    expect(row.fill).toBe(row.css);
  }
  expect(rows.map((row) => row.hexa)).toEqual([
    "#FF0000FF", "#00FF00FF", "#FFFF00FF", "#808080FF", "#FF000080", "#FF000080", "#FF000080", "#FF000080",
  ]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-002 colour name override and host naming relationships

test("COLOR-SWATCH-002 colour name overrides the generated name", async () => {
  await suite.mount(swatch('color="#ff0000" color-name="Brand blue"'));
  await expectLabel(first(), "Brand blue");
  await expect(suite.page.getByRole("img", { name: "Brand blue" })).toHaveCount(1);
});

test("COLOR-SWATCH-002 colour name updates dynamically", async () => {
  await suite.mount(swatch('color="#ff0000" color-name="One"'));
  await first().evaluate((el) => el.setAttribute("color-name", "Two"));
  await expectLabel(first(), "Two");
  await first().evaluate((el) => { el.options = { color: "#ff0000", colorName: "Three" }; });
  await expectLabel(first(), "Three");
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
});

test("COLOR-SWATCH-002 clearing the colour name restores the generated name", async () => {
  await suite.mount(swatch('color="#ff0000" color-name="One"'));
  await first().evaluate((el) => el.removeAttribute("color-name"));
  await expectLabel(first(), "vibrant red");
  await first().evaluate((el) => { el.options = { color: "#ff0000", colorName: "Two" }; });
  await expectLabel(first(), "Two");
  await first().evaluate((el) => { el.options = { color: "#ff0000" }; });
  await expectLabel(first(), "vibrant red");
});

test("COLOR-SWATCH-002 an empty colour name counts as absent", async () => {
  await suite.mount(swatch('color="#ff0000" color-name=""') + swatch('color="#ff0000"'), async (fixture) => {
    await fixture.evaluate((root) => {
      root.querySelectorAll("ui-color-swatch")[1].options = { color: "#ff0000", colorName: "   " };
    });
  });
  const [attribute, options] = await suite.page.locator("ui-color-swatch").all();
  await expectLabel(attribute, "vibrant red");
  await expectLabel(options, "vibrant red");
});

test("COLOR-SWATCH-002 host aria-label is appended and follows host edits", async () => {
  await suite.mount(swatch('color="#ff0000" aria-label="Primary"'));
  await expectLabel(first(), "vibrant red, Primary");
  await first().evaluate((el) => el.setAttribute("aria-label", "Secondary"));
  await expectLabel(first(), "vibrant red, Secondary");
  await first().evaluate((el) => el.removeAttribute("aria-label"));
  await expectLabel(first(), "vibrant red");
  await expect(suite.page.getByRole("img", { name: "vibrant red" })).toHaveCount(1);
});

test("COLOR-SWATCH-002 aria-labelledby keeps the host reference and adds the swatch itself", async () => {
  await suite.mount(`<span id="cap">Caption</span>${swatch('color="#ff0000" aria-labelledby="cap"')}`);
  const state = await read(first());
  expect(state.id).toMatch(GENERATED);
  expect(state.labelledby).toBe(`${state.id} cap`);
  expect(state.label).toBe("vibrant red");
  // The reference list names the swatch's own label first, then the caption.
  const name = await first().evaluate((el) =>
    el.getAttribute("aria-labelledby").split(" ").map((id) => {
      const target = document.getElementById(id);
      return target === el ? el.getAttribute("aria-label") : target.textContent;
    }).join(" "));
  expect(name).toBe("vibrant red Caption");
});

test("COLOR-SWATCH-002 a host id is kept and labelledby follows the host", async () => {
  await suite.mount(`<span id="cap">Caption</span>${swatch('id="mine" color="#ff0000" aria-labelledby="cap"')}`);
  let state = await read(first());
  expect(state.id).toBe("mine");
  expect(state.labelledby).toBe("mine cap");
  await first().evaluate((el) => el.removeAttribute("aria-labelledby"));
  await expect(first()).not.toHaveAttribute("aria-labelledby", /.*/);
  state = await read(first());
  expect(state.id).toBe("mine");
  expect(state.label).toBe("vibrant red");
});

test("COLOR-SWATCH-002 host description relationships are never touched", async () => {
  await suite.mount(`<p id="note">A note</p><p id="more">More</p>${swatch('color="#ff0000" aria-describedby="note" aria-details="more"')}`);
  const element = await first().elementHandle();
  const attributes = () => element.evaluate((el) => [el.getAttribute("aria-describedby"), el.getAttribute("aria-details")]);
  expect(await attributes()).toEqual(["note", "more"]);
  await expect(first()).toHaveAccessibleDescription("A note");
  await first().evaluate((el) => { el.options = { color: "#00ff00" }; });
  await expectLabel(first(), "very light vibrant green");
  expect(await attributes()).toEqual(["note", "more"]);
  await element.evaluate((el) => el.remove());
  expect(await attributes()).toEqual(["note", "more"]);
  await element.dispose();
});

test("COLOR-SWATCH-002 a whitespace-only host label is ignored", async () => {
  await suite.mount(swatch('color="#ff0000" aria-label="   "'));
  await expectLabel(first(), "vibrant red");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-003 transparency

test("COLOR-SWATCH-003 an alpha-zero rgba is named transparent", async () => {
  await suite.mount(swatch('color="rgba(0, 0, 0, 0)"'));
  await expectLabel(first(), "transparent");
  expect(await first().evaluate((el) => el.color.getChannelValue("alpha"))).toBe(0);
});

for (const value of ["#0000", "#ff000000"]) {
  test(`COLOR-SWATCH-003 an alpha-zero hex ${value} is named transparent`, async () => {
    await suite.mount(swatch(`color="${value}"`));
    await expectLabel(first(), "transparent");
    expect(await first().evaluate((el) => el.color.getChannelValue("alpha"))).toBe(0);
  });
}

test("COLOR-SWATCH-003 no colour displays the transparent default", async () => {
  await suite.mount(swatch());
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "transparent");
  await expect(first()).toHaveJSProperty("cssColor", "rgba(255, 255, 255, 0)");
});

for (const [alpha, percent] of [["0.5", "50"], ["0.25", "75"]]) {
  test(`COLOR-SWATCH-003 partial alpha ${alpha} is reported in the name`, async () => {
    await suite.mount(swatch(`color="rgba(255, 0, 0, ${alpha})"`));
    await expectLabel(first(), `vibrant red, ${percent}% transparent`);
  });
}

test("COLOR-SWATCH-003 transparent white keeps its transparency", async () => {
  await suite.mount(swatch('color="rgba(255, 255, 255, 0.5)"'));
  await expectLabel(first(), "white, 50% transparent");
});

test("COLOR-SWATCH-003 transparent black keeps its transparency", async () => {
  await suite.mount(swatch('color="rgba(0, 0, 0, 0.25)"'));
  await expectLabel(first(), "black, 75% transparent");
});

test("COLOR-SWATCH-003 an opaque colour has no transparency phrase", async () => {
  await suite.mount(["#ff0000", "#ffffff", "#000000", "hsl(210, 50%, 40%)"].map((value) => swatch(`color="${value}"`)).join(""));
  const labels = await suite.page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label")));
  expect(labels).toHaveLength(4);
  for (const label of labels) expect(label).not.toContain("transparent");
});

test("COLOR-SWATCH-003 alpha is kept in the colour data", async () => {
  await suite.mount(swatch('color="rgba(255, 0, 0, 0.5)"', '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>'));
  await expect(first()).toHaveJSProperty("cssColor", "rgba(255, 0, 0, 0.5)");
  await expect(suite.page.locator("[data-ui-part=paint]")).toHaveAttribute("fill", "rgba(255, 0, 0, 0.5)");
});

test("COLOR-SWATCH-003 transparency percentage follows the locale", async () => {
  // The words come from the de-DE dictionary; the percentage is whatever this
  // engine's ICU produces for German (usually a no-break space before the sign).
  await suite.mount(swatch('lang="de" color="rgba(255, 0, 0, 0.5)"'));
  // Colour names collapse every whitespace run, including a no-break space, to one space (as the source does).
  const percent = await suite.page.evaluate(() => new Intl.NumberFormat("de", { style: "percent" }).format(0.5).replace(/\s+/g, " "));
  await expectLabel(first(), `lebhaftes rot, zu ${percent} transparent`);
  await expect(first()).toHaveAttribute("aria-roledescription", "Farbfeld");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-004 swatch inside a picker item and as a decorative duplicate

const PICKER = `
  <div role="listbox" aria-label="Palette">
    <div role="option" id="red" tabindex="0" aria-selected="true" aria-label="Red">${swatch('color="#ff0000"', SIZED)}</div>
    <div role="option" id="green" tabindex="-1" aria-selected="false" aria-label="Green">${swatch('color="#00ff00" aria-hidden="true"', SIZED)}</div>
  </div>`;

test("COLOR-SWATCH-004 a swatch inside a picker item adds no focus stop", async () => {
  await suite.mount(PICKER);
  const page = suite.page;
  const active = () => page.evaluate(() => document.activeElement.id);
  expect(await active()).toBe("before-fixture");
  await page.keyboard.press("Tab");
  expect(await active()).toBe("red");
  await page.keyboard.press("Tab");
  // Engine difference: Chromium and Firefox move on to the next button; macOS WebKit does not
  // tab to buttons, so focus leaves the document. Every engine skips the swatches and the
  // roving option that has tabindex -1.
  expect(["after-fixture", ""]).toContain(await active());
  expect(await page.evaluate(() => document.activeElement.closest("ui-color-swatch") === null)).toBe(true);
  expect(await page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => [el.getAttribute("tabindex"), el.tabIndex]))).toEqual([[null, -1], [null, -1]]);
});

test("COLOR-SWATCH-004 a hidden decorative duplicate leaves the accessible tree unchanged", async () => {
  await suite.mount(PICKER);
  const page = suite.page;
  await expect(page.getByRole("img")).toHaveCount(1);
  await expect(page.getByRole("img", { name: "vibrant red" })).toHaveCount(1);
  await expect(page.getByRole("option", { name: "Red" })).toHaveCount(1);
  await expect(page.getByRole("option", { name: "Green" })).toHaveCount(1);
  // The decorative copy still computes its name; the host's aria-hidden is untouched.
  await expect(page.locator("#green ui-color-swatch")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("#green ui-color-swatch")).toHaveAttribute("aria-label", "very light vibrant green");
});

test("COLOR-SWATCH-004 interacting with a swatch emits no selection or value event", async () => {
  await suite.mount(PICKER);
  const page = suite.page;
  await recordEvents();
  await page.locator("#red ui-color-swatch").click();
  expect(await page.evaluate(() => document.activeElement.id)).toBe("red");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.locator("#green ui-color-swatch").hover();
  await page.mouse.down();
  await page.mouse.up();
  expect(await eventsSeen()).toEqual([]);
  expect(await page.locator("[role=option]").evaluateAll((all) => all.map((el) => el.getAttribute("aria-selected")))).toEqual(["true", "false"]);
});

test("COLOR-SWATCH-004 a swatch projects no interactive state", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  const names = await first().evaluate((el) => el.getAttributeNames().sort());
  expect(names).toEqual(["aria-label", "aria-roledescription", "color", "data-ui-ready", "data-ui-root", "role", "style"]);
});

test("COLOR-SWATCH-004 a host tabindex is never rewritten", async () => {
  await suite.mount(swatch('color="#ff0000" tabindex="0"'));
  await expect(first()).toHaveAttribute("tabindex", "0");
  await first().evaluate((el) => { el.options = { color: "#00ff00" }; });
  await expectLabel(first(), "very light vibrant green");
  await expect(first()).toHaveAttribute("tabindex", "0");
  await first().evaluate((el) => el.remove());
  await expect(suite.page.locator("ui-color-swatch")).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-005 unsupported input, no selection or form API

for (const value of ["banana", "red", "#12345", "rgb(1, 2)", "hsl(210 50% 40%)", "hsl(1x5, 50%, 40%)"]) {
  test(`COLOR-SWATCH-005 swatch rejects ${value}`, async () => {
    await suite.mount(swatch(`color="${value}"`));
    await expect(first()).toHaveAttribute("data-ui-ready", "false");
    const errors = await suite.consumeBrowserErrors(/Invalid color value/);
    expect(errors).toHaveLength(1);
    // No invented colour: nothing the controller owns was written.
    expect(await first().evaluate((el) => el.getAttributeNames().sort())).toEqual(["color", "data-ui-ready"]);
  });
}

test("COLOR-SWATCH-005 correcting the colour attribute recovers the swatch", async () => {
  await suite.mount(swatch('color="banana"'));
  await expect(first()).toHaveAttribute("data-ui-ready", "false");
  await suite.consumeBrowserErrors(/Invalid color value/);
  await first().evaluate((el) => el.setAttribute("color", "#00ff00"));
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "very light vibrant green");
  await expect(first()).toHaveAttribute("role", "img");
});

test("COLOR-SWATCH-005 an invalid attribute update keeps the previous colour", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await expectLabel(first(), "vibrant red");
  await first().evaluate((el) => el.setAttribute("color", "banana"));
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Invalid color value/)).length).toBe(1);
  await expectLabel(first(), "vibrant red");
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expect(first()).toHaveJSProperty("cssColor", "rgba(255, 0, 0, 1)");
});

test("COLOR-SWATCH-005 an invalid options update keeps the previous colour", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await first().evaluate((el) => { el.options = { color: "banana" }; });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Invalid color value/)).length).toBe(1);
  await expectLabel(first(), "vibrant red");
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
});

test("COLOR-SWATCH-005 direct attachment with an invalid colour throws and leaves nothing behind", async () => {
  await useModel();
  await suite.mount('<span id="s" aria-label="Host"></span>');
  const page = suite.page;
  const before = await readResources(page);
  const outcome = await page.evaluate(() => {
    const span = document.getElementById("s");
    let thrown;
    try {
      window.__m.attachColorSwatch(span, { color: "banana" });
    } catch (error) {
      thrown = { name: error.name, reason: error.reason, isError: error instanceof Error };
    }
    return { thrown, attributes: span.getAttributeNames().sort() };
  });
  expect(outcome.thrown).toEqual({ name: "ColorError", reason: "syntax", isError: true });
  expect(outcome.attributes).toEqual(["aria-label", "id"]);
  expect((await readResources(page)).totals).toEqual(before.totals);
  // A later valid attachment on the same root works.
  const label = await page.evaluate(() => {
    const span = document.getElementById("s");
    span.__handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    return span.getAttribute("aria-label");
  });
  expect(label).toBe("vibrant red, Host");
  await releaseHandles();
});

test("COLOR-SWATCH-005 direct update with an invalid colour reports and keeps state", async () => {
  await useModel();
  await suite.mount('<span id="s"></span>');
  const page = suite.page;
  const result = await page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.__handle = handle;
    let threw = false;
    try {
      handle.update({ color: "banana" });
    } catch {
      threw = true;
    }
    return { threw, label: handle.accessibleLabel, attribute: span.getAttribute("aria-label") };
  });
  expect(result).toEqual({ threw: false, label: "vibrant red", attribute: "vibrant red" });
  expect((await suite.consumeBrowserErrors(/Invalid color value/)).length).toBe(1);
  await releaseHandles();
});

for (const [label, value, pattern] of [
  ["number", 5, /Expected a color string or Color, got number/],
  ["zero", 0, /Expected a color string or Color, got number/],
  ["boolean", false, /Expected a color string or Color, got boolean/],
  ["object", {}, /Expected a color string or Color, got object/],
  ["array", [], /Expected a color string or Color, got object/],
]) {
  test(`COLOR-SWATCH-005 colour of type ${label} is rejected`, async () => {
    await suite.mount(swatch(), async (fixture) => {
      await fixture.evaluate((root, color) => { root.querySelector("ui-color-swatch").options = { color }; }, value);
    });
    await expect(first()).toHaveAttribute("data-ui-ready", "false");
    expect(await suite.consumeBrowserErrors(pattern)).toHaveLength(1);
    expect(await first().evaluate((el) => el.getAttribute("role"))).toBeNull();
  });
}

test("COLOR-SWATCH-005 the swatch has no selection or form API", async () => {
  await useModel();
  await suite.mount(`<form id="f"><input name="x" value="1">${swatch('color="#ff0000"')}<span id="s"></span></form>`);
  const result = await suite.page.evaluate(() => {
    const element = document.querySelector("ui-color-swatch");
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#00ff00" });
    span.__handle = handle;
    const forbidden = ["value", "defaultValue", "checked", "selected", "name", "form", "disabled", "readOnly", "required", "invalid", "validity", "labels"];
    const names = new Set();
    for (let object = element; object && object !== HTMLElement.prototype; object = Object.getPrototypeOf(object)) {
      for (const name of Object.getOwnPropertyNames(object)) names.add(name);
    }
    return {
      elementHas: forbidden.filter((name) => names.has(name) || name in element),
      handleKeys: Object.keys(handle).sort(),
      entries: [...new FormData(document.getElementById("f"))],
      inputs: document.querySelectorAll("input").length,
    };
  });
  expect(result.elementHas).toEqual([]);
  expect(result.handleKeys).toEqual(["accessibleLabel", "color", "cssColor", "destroy", "refresh", "resolvedName", "update"]);
  expect(result.entries).toEqual([["x", "1"]]);
  expect(result.inputs).toBe(1);
  await releaseHandles();
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-006 direct attachment, update, destroy; later host writes survive

test("COLOR-SWATCH-006 direct attachment writes and restores owned attributes", async () => {
  await useModel();
  await suite.mount('<span id="s" role="presentation" aria-label="Primary"></span>');
  const page = suite.page;
  const during = await page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.__handle = handle;
    const first = [...span.getAttributeNames()].sort();
    handle.update({ color: "#00ff00", colorName: "Green" });
    return { first, role: span.getAttribute("role"), label: span.getAttribute("aria-label"), roledescription: span.getAttribute("aria-roledescription"), root: span.getAttribute("data-ui-root"), property: span.style.getPropertyValue("--ui-color-swatch-color") };
  });
  expect(during.first).toEqual(["aria-label", "aria-roledescription", "data-ui-root", "id", "role", "style"]);
  expect(during).toMatchObject({ role: "img", label: "Green, Primary", roledescription: "color swatch", root: "color-swatch", property: "rgba(0, 255, 0, 1)" });
  const after = await page.evaluate(() => {
    const span = document.getElementById("s");
    span.__handle.destroy();
    return Object.fromEntries([...span.attributes].map((a) => [a.name, a.value]));
  });
  expect(after).toEqual({ id: "s", role: "presentation", "aria-label": "Primary" });
});

test("COLOR-SWATCH-006 a host label written after attach survives destroy", async () => {
  await useModel();
  await suite.mount('<span id="s" aria-label="Primary"></span>');
  const label = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.setAttribute("aria-label", "Secondary");
    handle.destroy();
    return span.getAttribute("aria-label");
  });
  expect(label).toBe("Secondary");
});

test("COLOR-SWATCH-006 an adopted host label is written back on destroy", async () => {
  await useModel();
  await suite.mount('<span id="s" aria-label="Primary"></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.setAttribute("aria-label", "Secondary");
    handle.refresh();
    const adopted = span.getAttribute("aria-label");
    handle.destroy();
    return { adopted, after: span.getAttribute("aria-label") };
  });
  expect(result).toEqual({ adopted: "vibrant red, Secondary", after: "Secondary" });
});

test("COLOR-SWATCH-006 later host writes to role and fill survive destroy", async () => {
  await useModel();
  await suite.mount('<span id="s"><svg width="8" height="8"><rect data-ui-part="paint" fill="#123" width="8" height="8"></rect></svg></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const rect = span.querySelector("rect");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    const painted = rect.getAttribute("fill");
    span.setAttribute("role", "presentation");
    rect.setAttribute("fill", "#abc");
    handle.destroy();
    return { painted, role: span.getAttribute("role"), fill: rect.getAttribute("fill") };
  });
  expect(result).toEqual({ painted: "rgba(255, 0, 0, 1)", role: "presentation", fill: "#abc" });
});

test("COLOR-SWATCH-006 host content is never replaced", async () => {
  await useModel();
  await suite.mount('<span id="s">Text<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg><b>bold</b></span>');
  const same = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const before = [...span.childNodes];
    const html = span.innerHTML.replace(/ fill="[^"]*"/, "");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    handle.update({ color: "#00ff00", colorName: "Green" });
    const during = [...span.childNodes].every((node, index) => node === before[index]) && span.childNodes.length === before.length;
    handle.destroy();
    const after = [...span.childNodes].every((node, index) => node === before[index]) && span.childNodes.length === before.length;
    return { during, after, html: span.innerHTML === html };
  });
  expect(same).toEqual({ during: true, after: true, html: true });
});

test("COLOR-SWATCH-006 destroy is idempotent and a stale handle cannot write", async () => {
  await useModel();
  await suite.mount('<span id="s"></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const old = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    old.destroy();
    old.destroy();
    old.update({ color: "#0000ff" });
    old.refresh();
    const detached = span.getAttributeNames().sort();
    const replacement = window.__m.attachColorSwatch(span, { color: "#00ff00" });
    span.__handle = replacement;
    old.update({ color: "#0000ff", colorName: "Stale" });
    old.refresh();
    old.destroy();
    return { detached, label: span.getAttribute("aria-label"), replacementLabel: replacement.accessibleLabel };
  });
  expect(result.detached).toEqual(["id"]);
  expect(result.label).toBe("very light vibrant green");
  expect(result.replacementLabel).toBe("very light vibrant green");
  await releaseHandles();
});

test("COLOR-SWATCH-006 duplicate and disconnected attachments are rejected", async () => {
  await useModel();
  await suite.mount('<span id="s"></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.__handle = handle;
    const message = (work) => { try { work(); return null; } catch (error) { return error.message; } };
    return {
      duplicate: message(() => window.__m.attachColorSwatch(span, { color: "#00ff00" })),
      disconnected: message(() => window.__m.attachColorSwatch(document.createElement("span"), {})),
      label: handle.accessibleLabel,
    };
  });
  expect(result.duplicate).toMatch(/already attached/);
  expect(result.disconnected).toMatch(/connected root/);
  expect(result.label).toBe("vibrant red");
  await releaseHandles();
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-007 initialisation from markup

test("COLOR-SWATCH-007 initialises from innerHTML without any stylesheet", async () => {
  await suite.mount(`<span id="cap">Caption</span><p id="note">Note</p>${swatch('color="#336699" color-name="Brand blue" aria-label="Primary" aria-labelledby="cap" aria-describedby="note"', '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>')}`);
  const state = await read(first());
  expect(state.ready).toBe("true");
  expect(state.role).toBe("img");
  expect(state.roledescription).toBe("color swatch");
  expect(state.label).toBe("Brand blue, Primary");
  expect(state.labelledby).toBe(`${state.id} cap`);
  await expect(first()).toHaveAccessibleDescription("Note");
  expect(await suite.page.evaluate(() => document.querySelectorAll("style, link[rel~=stylesheet]").length)).toBe(0);
});

test("COLOR-SWATCH-007 options assigned before upgrade are recovered", async () => {
  await suite.mount('<ui-color-swatch-upgrade></ui-color-swatch-upgrade>', async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-color-swatch-upgrade").options = { color: "#f00", colorName: "Alarm" }; });
  });
  const page = suite.page;
  await expect(page.locator("ui-color-swatch-upgrade")).not.toHaveAttribute("role", /.*/);
  await page.evaluate(() => {
    customElements.define("ui-color-swatch-upgrade", class extends customElements.get("ui-color-swatch") {});
  });
  await expect(page.locator("ui-color-swatch-upgrade")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.locator("ui-color-swatch-upgrade")).toHaveAttribute("aria-label", "Alarm");
});

test("COLOR-SWATCH-007 registration is idempotent and the tag cannot be redefined", async () => {
  const result = await suite.page.evaluate(async () => {
    const module = await import("/build/elements/color-swatch.js");
    const again = await import("/build/elements/color-swatch.js");
    let conflict;
    try {
      customElements.define("ui-color-swatch", class extends HTMLElement {});
    } catch (error) {
      conflict = error.name;
    }
    return { same: module === again, registered: customElements.get("ui-color-swatch") === module.UiColorSwatchElement, conflict };
  });
  expect(result).toEqual({ same: true, registered: true, conflict: "NotSupportedError" });
});

test("COLOR-SWATCH-007 native static markup works without the library", async () => {
  await suite.mount(`<span id="native" role="img" aria-roledescription="color swatch" aria-label="Brand blue">${SIZED}</span>${swatch('color="#ff0000"')}`);
  const page = suite.page;
  await expect(page.getByRole("img", { name: "Brand blue" })).toHaveCount(1);
  expect(await page.locator("#native").evaluate((el) => el.getAttributeNames().sort())).toEqual(["aria-label", "aria-roledescription", "id", "role"]);
  await expect(page.getByRole("img", { name: "vibrant red" })).toHaveCount(1);
});

test("COLOR-SWATCH-007 the paint part is painted on attach", async () => {
  await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect data-ui-part="paint" fill="#000" width="8" height="8"></rect></svg>'));
  await expect(suite.page.locator("rect")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
  expect(await suite.page.locator("rect").evaluate((el) => el.getAttributeNames().sort())).toEqual(["data-ui-part", "fill", "height", "width"]);
});

test("COLOR-SWATCH-007 the swatch writes no decorative style", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  const state = await first().evaluate((el) => ({ length: el.style.length, property: el.style.item(0), value: el.style.getPropertyValue("--ui-color-swatch-color"), sheets: document.styleSheets.length }));
  expect(state).toEqual({ length: 1, property: PROPERTY, value: "rgba(255, 0, 0, 1)", sheets: 0 });
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-008 options replacement, refresh lifecycle, nested boundaries

test("COLOR-SWATCH-008 replacing options removes stale fields", async () => {
  await suite.mount(swatch());
  await first().evaluate((el) => { el.options = { color: "#f00", colorName: "A" }; });
  await expectLabel(first(), "A");
  await first().evaluate((el) => { el.options = { color: "#0f0" }; });
  await expectLabel(first(), "very light vibrant green");
});

test("COLOR-SWATCH-008 explicit option beats attribute beats default", async () => {
  await suite.mount(swatch('color-name="Attr"'), async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-color-swatch").options = { color: "#f00" }; });
  });
  await expectLabel(first(), "Attr");
  await first().evaluate((el) => { el.options = { color: "#f00", colorName: "Opt" }; });
  await expectLabel(first(), "Opt");
  await first().evaluate((el) => { el.options = {}; });
  await expectLabel(first(), "Attr");
  await first().evaluate((el) => el.removeAttribute("color-name"));
  await expectLabel(first(), "transparent");
});

test("COLOR-SWATCH-008 a later attribute change updates its option", async () => {
  await suite.mount(swatch(), async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-color-swatch").options = { color: "#ff0000" }; });
  });
  await expectLabel(first(), "vibrant red");
  await first().evaluate((el) => el.setAttribute("color", "#00ff00"));
  await expectLabel(first(), "very light vibrant green");
});

test("COLOR-SWATCH-008 a replaced paint part is repainted", async () => {
  await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect id="p1" data-ui-part="paint" fill="#111" width="8" height="8"></rect></svg>'));
  const page = suite.page;
  await expect(page.locator("#p1")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
  await page.evaluate(() => {
    const svg = document.querySelector("svg");
    const old = svg.querySelector("#p1");
    old.remove();
    const next = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    next.id = "p2";
    next.setAttribute("data-ui-part", "paint");
    next.setAttribute("fill", "#222");
    svg.append(next);
    window.__old = old;
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__old; }));
  await expect(page.locator("#p2")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
  expect(await page.evaluate(() => window.__old.getAttribute("fill"))).toBe("#111");
});

test("COLOR-SWATCH-008 a paint part added later is picked up", async () => {
  await suite.mount(swatch('color="#00ff00"', '<svg width="8" height="8"></svg>'));
  const page = suite.page;
  await page.evaluate(() => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.id = "late";
    rect.setAttribute("data-ui-part", "paint");
    rect.setAttribute("fill", "#333");
    document.querySelector("svg").append(rect);
  });
  await expect(page.locator("#late")).toHaveAttribute("fill", "rgba(0, 255, 0, 1)");
  await page.evaluate(() => document.getElementById("late").removeAttribute("data-ui-part"));
  await expect(page.locator("#late")).toHaveAttribute("fill", "#333");
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
});

test("COLOR-SWATCH-008 nested swatch parts stay with their own instance", async () => {
  await suite.mount(`<ui-color-swatch id="outer" color="#ff0000">${swatch('id="inner" color="#00ff00"', '<svg width="8" height="8"><rect id="inner-paint" data-ui-part="paint" width="8" height="8"></rect></svg>')}</ui-color-swatch>`);
  const page = suite.page;
  await expect(page.locator("#inner-paint")).toHaveAttribute("fill", "rgba(0, 255, 0, 1)");
  await expect(page.locator("#outer")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.locator("#outer")).toHaveAttribute("aria-label", "vibrant red");
  await expect(page.locator("#inner")).toHaveAttribute("aria-label", "very light vibrant green");
  // An outer swatch with its own paint part does not claim the inner one.
  await page.evaluate(() => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.id = "outer-paint";
    rect.setAttribute("data-ui-part", "paint");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "8");
    svg.setAttribute("height", "8");
    svg.append(rect);
    document.getElementById("outer").prepend(svg);
  });
  await expect(page.locator("#outer-paint")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
  await expect(page.locator("#inner-paint")).toHaveAttribute("fill", "rgba(0, 255, 0, 1)");
});

test("COLOR-SWATCH-008 one options update writes each owned attribute once", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await recordEvents();
  const writes = await first().evaluate(async (el) => {
    const records = [];
    const observer = new MutationObserver((list) => records.push(...list.map((r) => r.attributeName)));
    observer.observe(el, { attributes: true });
    el.options = { color: "#00ff00", colorName: "Green" };
    await Promise.resolve();
    records.push(...observer.takeRecords().map((r) => r.attributeName));
    observer.disconnect();
    return records;
  });
  expect(writes.filter((name) => name === "aria-label")).toHaveLength(1);
  expect(writes.filter((name) => name === "style")).toHaveLength(1);
  expect(await eventsSeen()).toEqual([]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-009 value channel: not applicable. The swatch has no value
// channel, no request and no committed change; these cases show that nothing is
// dispatched that could be cancelled or refused.

test("COLOR-SWATCH-009 options updates and refresh emit no events", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await recordEvents();
  await first().evaluate((el) => {
    el.options = { color: "#00ff00" };
    el.setAttribute("color-name", "Name");
    el.setAttribute("lang", "de");
    el.refresh();
    el.parentElement.append(el);
  });
  await expectLabel(first(), "Name");
  expect(await eventsSeen()).toEqual([]);
});

test("COLOR-SWATCH-009 there is nothing to cancel or refuse", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await recordEvents();
  await suite.page.evaluate((names) => {
    const handler = (event) => event.preventDefault();
    for (const name of names) document.addEventListener(name, handler, true);
    window.__cancel = () => { for (const name of names) document.removeEventListener(name, handler, true); };
  }, EVENTS);
  suite.trackHostCleanup(() => suite.page.evaluate(() => { window.__cancel?.(); delete window.__cancel; }));
  await first().evaluate((el) => { el.options = { color: "#0000ff" }; });
  await expectLabel(first(), "dark vibrant blue");
  expect(await eventsSeen()).toEqual([]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-010 disconnect, reconnect, replacement, resources

test("COLOR-SWATCH-010 a reconnected swatch is attached and ready again", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  const page = suite.page;
  await first().evaluate((el) => {
    const parent = el.parentElement;
    el.remove();
    window.__held = { el, parent };
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__held; }));
  expect((await readResources(page)).totals.attachments).toBe(0);
  await page.evaluate(() => window.__held.parent.append(window.__held.el));
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "vibrant red");
  expect((await readResources(page)).totals.attachments).toBe(1);
});

test("COLOR-SWATCH-010 a detached swatch carries no controller writes", async () => {
  await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect data-ui-part="paint" fill="#111" width="8" height="8"></rect></svg>'));
  const page = suite.page;
  const after = await first().evaluate((el) => {
    const rect = el.querySelector("rect");
    el.remove();
    window.__held = el;
    return { names: el.getAttributeNames().sort(), fill: rect.getAttribute("fill"), style: el.getAttribute("style") };
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__held; }));
  expect(after).toEqual({ names: ["color", "data-ui-ready"], fill: "#111", style: null });
});

test("COLOR-SWATCH-010 a host label edited while detached is adopted on reconnect", async () => {
  await suite.mount(swatch('color="#ff0000" aria-label="Primary"'));
  const page = suite.page;
  await first().evaluate((el) => {
    const parent = el.parentElement;
    el.remove();
    el.setAttribute("aria-label", "Edited");
    window.__held = { el, parent };
  });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__held; }));
  await page.evaluate(() => window.__held.parent.append(window.__held.el));
  await expectLabel(first(), "vibrant red, Edited");
});

test("COLOR-SWATCH-010 the previous element cannot affect a replacement", async () => {
  await suite.mount(swatch('id="a" color="#ff0000"'));
  const page = suite.page;
  const old = await first().elementHandle();
  await suite.mount(swatch('id="b" color="#00ff00" aria-label="Keep"'));
  const before = await read(first());
  await old.evaluate((el) => {
    el.options = { color: "#0000ff", colorName: "Old" };
    el.setAttribute("color", "#0000ff");
    el.setAttribute("aria-label", "Stale");
    el.setAttribute("lang", "de");
    el.refresh();
  });
  await old.dispose();
  expect(await read(first())).toEqual(before);
  expect((await readResources(page)).totals.attachments).toBe(1);
});

test("COLOR-SWATCH-010 a replacement with the same id gets no old changes", async () => {
  await suite.mount(swatch('id="same" color="#ff0000"'));
  const page = suite.page;
  const old = await first().elementHandle();
  await suite.mount(swatch('id="same" color="#00ff00"'));
  await old.evaluate((el) => {
    el.setAttribute("color", "#0000ff");
    el.setAttribute("lang", "de");
    el.setAttribute("aria-label", "Stale");
    el.options = { color: "#0000ff" };
  });
  await old.dispose();
  await expectLabel(page.locator("#same"), "very light vibrant green");
  await expect(page.locator("#same")).not.toHaveAttribute("lang", /.*/);
  expect((await readResources(page)).totals.attachments).toBe(1);
});

test("COLOR-SWATCH-010 mounting and removing leaks nothing", async () => {
  const page = suite.page;
  for (let round = 0; round < 10; round++) {
    await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>') + swatch('color="#00ff00"'));
    const attached = (await readResources(page)).totals;
    // Two swatches: two attachments and machines, no listeners, timers, frames,
    // captures, subscriptions or operations of their own. Each element holds one
    // mutation observer.
    expect(attached).toEqual({ ...ALL_ZERO, attachments: 2, machines: 2, observers: 2 });
    await suite.unmount();
    expect((await readResources(page)).totals).toEqual(ALL_ZERO);
  }
});

test("COLOR-SWATCH-010 an adopted swatch attaches in its new document", async () => {
  await suite.mount('<iframe id="frame" srcdoc="&lt;!doctype html&gt;&lt;html lang=&quot;de&quot;&gt;&lt;body&gt;&lt;/body&gt;&lt;/html&gt;"></iframe>' + swatch('id="s" color="rgba(255, 0, 0, 0.5)"'));
  const page = suite.page;
  await page.evaluate(() => new Promise((resolve) => {
    const frame = document.getElementById("frame");
    const ready = () => frame.contentDocument?.documentElement.lang === "de" && frame.contentDocument.body;
    if (ready()) resolve();
    else frame.addEventListener("load", () => resolve(), { once: true });
  }));
  const result = await page.evaluate(async () => {
    const el = document.getElementById("s");
    const frame = document.getElementById("frame");
    frame.contentDocument.body.append(el);
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const percent = new Intl.NumberFormat("de", { style: "percent" }).format(0.5).replace(/\s+/g, " ");
    return {
      ready: el.getAttribute("data-ui-ready"),
      label: el.getAttribute("aria-label"),
      expected: `lebhaftes rot, zu ${percent} transparent`,
      inOld: document.querySelectorAll("ui-color-swatch").length,
      owner: el.ownerDocument === frame.contentDocument,
    };
  });
  try {
    expect(result.owner).toBe(true);
    expect(result.ready).toBe("true");
    expect(result.label).toBe(result.expected);
    expect(result.inOld).toBe(0);
    expect((await readResources(page)).totals.attachments).toBe(1);
  } finally {
    // Disconnect inside the frame before the frame goes away.
    await page.evaluate(() => document.getElementById("frame").contentDocument.getElementById("s").remove());
  }
  expect((await readResources(page)).totals.attachments).toBe(0);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-011 independence, nesting and conditional restoration

test("COLOR-SWATCH-011 two swatches stay independent", async () => {
  await suite.mount(`<span id="c1">One</span><span id="c2">Two</span>${swatch('color="#ff0000" color-name="Alpha" aria-labelledby="c1"')}${swatch('color="#00ff00" aria-labelledby="c2"')}${swatch('color="#0000ff" id="own" aria-labelledby="c1 c2"')}`);
  const rows = await suite.page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => ({ id: el.id, labelledby: el.getAttribute("aria-labelledby"), label: el.getAttribute("aria-label") })));
  expect(rows.map((row) => row.label)).toEqual(["Alpha", "very light vibrant green", "dark vibrant blue"]);
  expect(rows[0].id).toMatch(GENERATED);
  expect(rows[1].id).toMatch(GENERATED);
  expect(rows[0].id).not.toBe(rows[1].id);
  expect(rows[2].id).toBe("own");
  expect(rows.map((row) => row.labelledby)).toEqual([`${rows[0].id} c1`, `${rows[1].id} c2`, "own c1 c2"]);
});

test("COLOR-SWATCH-011 swatches in nested compositions keep their own parts", async () => {
  await suite.mount(`${PICKER}<ui-color-swatch id="o" color="#0000ff"><svg width="8" height="8"><rect id="o-paint" data-ui-part="paint" width="8" height="8"></rect></svg><ui-color-swatch id="i" color="#ffff00"><svg width="8" height="8"><rect id="i-paint" data-ui-part="paint" width="8" height="8"></rect></svg></ui-color-swatch></ui-color-swatch>`);
  const page = suite.page;
  await expect(page.locator("#o-paint")).toHaveAttribute("fill", "rgba(0, 0, 255, 1)");
  await expect(page.locator("#i-paint")).toHaveAttribute("fill", "rgba(255, 255, 0, 1)");
  await expect(page.locator("#red ui-color-swatch")).toHaveAttribute("aria-label", "vibrant red");
  await expect(page.locator("#green ui-color-swatch")).toHaveAttribute("aria-label", "very light vibrant green");
  expect(await page.locator("ui-color-swatch").count()).toBe(4);
});

test("COLOR-SWATCH-011 destroy restores only attributes still equal to its last write", async () => {
  await useModel();
  await suite.mount('<span id="s" role="presentation" aria-label="Host"></span>');
  const after = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.setAttribute("role", "figure");
    span.removeAttribute("aria-roledescription");
    handle.destroy();
    return Object.fromEntries([...span.attributes].map((a) => [a.name, a.value]));
  });
  expect(after).toEqual({ id: "s", role: "figure", "aria-label": "Host" });
});

test("COLOR-SWATCH-011 host changes to other attributes survive", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  await first().evaluate((el) => {
    el.className = "host";
    el.title = "Tip";
    el.dataset.x = "1";
    el.setAttribute("aria-describedby", "d");
  });
  await first().evaluate((el) => { el.options = { color: "#00ff00" }; });
  await expectLabel(first(), "very light vibrant green");
  const attributes = () => first().evaluate((el) => [el.className, el.title, el.dataset.x, el.getAttribute("aria-describedby")]);
  expect(await attributes()).toEqual(["host", "Tip", "1", "d"]);
  await first().evaluate((el) => { window.__held = el; el.remove(); });
  suite.trackHostCleanup(() => suite.page.evaluate(() => { delete window.__held; }));
  expect(await suite.page.evaluate(() => { const el = window.__held; return [el.className, el.title, el.dataset.x, el.getAttribute("aria-describedby")]; })).toEqual(["host", "Tip", "1", "d"]);
});

test("COLOR-SWATCH-011 swatch updates never move focus", async () => {
  await suite.mount(`<button id="b" type="button">Host</button>${swatch('color="#ff0000"')}${swatch('color="#00ff00"')}`);
  const page = suite.page;
  await page.locator("#b").focus();
  await page.locator("ui-color-swatch").evaluateAll((all) => {
    for (const el of all) el.options = { color: "#0000ff", colorName: "Blue" };
  });
  await expectLabel(first(), "Blue");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("b");
  await page.locator("ui-color-swatch").evaluateAll((all) => {
    for (const el of all) el.remove();
  });
  expect(await page.evaluate(() => document.activeElement.id)).toBe("b");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-012 repeat and reorder on one page, ledger back to baseline

const SCENARIOS = [
  ["hex swatch", async (page) => {
    await suite.mount(swatch('color="#ff0000"'));
    await expectLabel(page.locator("ui-color-swatch"), "vibrant red");
  }],
  ["labelled swatch", async (page) => {
    await suite.mount(`<span id="cap">Cap</span>${swatch('color="#00ff00" aria-labelledby="cap"')}`);
    await expect(page.locator("ui-color-swatch")).toHaveAttribute("aria-labelledby", /^ui-color-swatch-\d+ cap$/);
  }],
  ["painted swatch", async (page) => {
    await suite.mount(swatch('color="#0000ff"', '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>'));
    await expect(page.locator("rect")).toHaveAttribute("fill", "rgba(0, 0, 255, 1)");
  }],
  ["rejected colour", async (page) => {
    await suite.mount(swatch('color="banana"'));
    await expect(page.locator("ui-color-swatch")).toHaveAttribute("data-ui-ready", "false");
    await suite.consumeBrowserErrors(/Invalid color value/);
  }],
  ["nested swatches", async (page) => {
    await suite.mount(`<ui-color-swatch color="#ff0000">${swatch('color="#00ff00"')}</ui-color-swatch>`);
    await expect(page.locator("ui-color-swatch[data-ui-ready=true]")).toHaveCount(2);
  }],
  ["picker items", async (page) => {
    await suite.mount(PICKER);
    await expect(page.getByRole("img")).toHaveCount(1);
  }],
];

async function runScenarios(order) {
  const page = suite.page;
  for (const [name, run] of order) {
    try {
      await run(page);
      await suite.unmount();
      expect((await readResources(page)).totals, `COLOR-SWATCH-012 scenario "${name}" must return to the ledger baseline`).toEqual(ALL_ZERO);
    } catch (error) {
      error.message = `COLOR-SWATCH-012 scenario "${name}": ${error.message}`;
      throw error;
    }
  }
}

test("COLOR-SWATCH-012 scenario list passes on the first pass", async () => {
  await runScenarios(SCENARIOS);
});

test("COLOR-SWATCH-012 scenario list passes again on the same page", async () => {
  await runScenarios(SCENARIOS);
});

test("COLOR-SWATCH-012 scenario list passes in reverse order", async () => {
  await runScenarios([...SCENARIOS].reverse());
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-115 a failed element retries on corrected input (decision D-025)

test("COLOR-SWATCH-115 corrected options revive a failed swatch", async () => {
  await suite.mount(swatch('color="banana"'));
  await expect(first()).toHaveAttribute("data-ui-ready", "false");
  await suite.consumeBrowserErrors(/Invalid color value/);
  await first().evaluate((el) => { el.options = { color: "#ff0000" }; });
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "vibrant red");
});

test("COLOR-SWATCH-115 a corrected attribute revives a swatch that failed on options", async () => {
  await suite.mount(swatch(), async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-color-swatch").options = { color: "banana" }; });
  });
  await expect(first()).toHaveAttribute("data-ui-ready", "false");
  await suite.consumeBrowserErrors(/Invalid color value/);
  // An attribute written after the options takes over from the invalid field.
  await first().evaluate((el) => el.setAttribute("color", "#00ff00"));
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "very light vibrant green");
});

// ===========================================================================
// Colour value model

// ---------------------------------------------------------------------------
// COLOR-SWATCH-101 parsing

for (const [digits, value, alpha] of [
  [3, "#369", 1],
  [4, "#3698", 0x88 / 255],
  [6, "#336699", 1],
  [8, "#33669980", 0x80 / 255],
]) {
  test(`COLOR-SWATCH-101 parses hex of length ${digits}`, async () => {
    await useModel();
    const forms = await suite.page.evaluate((text) => {
      const read = (v) => { const c = window.__m.parseColor(v); return [c.getColorSpace(), ...c.getColorChannels().map((ch) => c.getChannelValue(ch)), c.getChannelValue("alpha")]; };
      return [read(text.toLowerCase()), read(text.toUpperCase().replace("#", "#"))];
    }, value);
    for (const result of forms) {
      expect(result.slice(0, 4)).toEqual(["rgb", 51, 102, 153]);
      expect(result[4]).toBeCloseTo(alpha, 12);
    }
  });
}

test("COLOR-SWATCH-101 parses rgb and rgba in each accepted form", async () => {
  await useModel();
  const read = await suite.page.evaluate(() => {
    const read = (v) => { const c = window.__m.parseColor(v); return [c.getColorSpace(), ...c.getColorChannels().map((ch) => c.getChannelValue(ch)), c.getChannelValue("alpha")]; };
    return [read("rgb(51, 102, 153)"), read("rgba(51,102,153,0.5)"), read("rgb( 51 , 102 , 153 )"), read("rgb(51, 102, 153, 0.5)"), read("rgb(1.5, 2, 3)")];
  });
  expect(read).toEqual([
    ["rgb", 51, 102, 153, 1],
    ["rgb", 51, 102, 153, 0.5],
    ["rgb", 51, 102, 153, 1],
    ["rgb", 51, 102, 153, 0.5],
    ["rgb", 1.5, 2, 3, 1],
  ]);
});

test("COLOR-SWATCH-101 clamps out-of-range components", async () => {
  await useModel();
  const read = await suite.page.evaluate(() => {
    const read = (v) => { const c = window.__m.parseColor(v); return [c.getColorSpace(), ...c.getColorChannels().map((ch) => c.getChannelValue(ch)), c.getChannelValue("alpha")]; };
    return [read("rgb(300, -5, 10)"), read("rgba(1, 2, 3, 2)"), read("hsl(210, 150%, -5%)"), read("hsb(210, -1%, 101%)")];
  });
  expect(read).toEqual([
    ["rgb", 255, 0, 10, 1],
    ["rgb", 1, 2, 3, 1],
    ["hsl", 210, 100, 0, 1],
    ["hsb", 210, 0, 100, 1],
  ]);
});

test("COLOR-SWATCH-101 parses hsl and hsla", async () => {
  await useModel();
  const read = await suite.page.evaluate(() => {
    const read = (v) => { const c = window.__m.parseColor(v); return [c.getColorSpace(), ...c.getColorChannels().map((ch) => c.getChannelValue(ch)), c.getChannelValue("alpha")]; };
    return [read("hsl(210, 50%, 40%)"), read("hsla(210, 50%, 40%, 0.5)"), read("hsl(210.5,  50.25% , 40%)"), read("hsla(-0, 0%, 0%, 0)")];
  });
  expect(read[0]).toEqual(["hsl", 210, 50, 40, 1]);
  expect(read[1]).toEqual(["hsl", 210, 50, 40, 0.5]);
  expect(read[2]).toEqual(["hsl", 210.5, 50.25, 40, 1]);
  expect(read[3]).toEqual(["hsl", 0, 0, 0, 0]);
});

test("COLOR-SWATCH-101 normalises hue on parse", async () => {
  await useModel();
  const hues = await suite.page.evaluate(() => [-30, 390, 360, 720, 0, -360, 359.5].map((h) => window.__m.parseColor(`hsl(${h}, 50%, 50%)`).getChannelValue("hue")));
  expect(hues).toEqual([330, 30, 360, 0, 0, 0, 359.5]);
});

test("COLOR-SWATCH-101 parses hsb and hsba", async () => {
  await useModel();
  const read = await suite.page.evaluate(() => {
    const read = (v) => { const c = window.__m.parseColor(v); return [c.getColorSpace(), ...c.getColorChannels().map((ch) => c.getChannelValue(ch)), c.getChannelValue("alpha")]; };
    return [read("hsb(210, 66.67%, 60%)"), read("hsba(210, 66.67%, 60%, 0.25)")];
  });
  expect(read).toEqual([["hsb", 210, 66.67, 60, 1], ["hsb", 210, 66.67, 60, 0.25]]);
});

test("COLOR-SWATCH-101 accepts any number as alpha and clamps it", async () => {
  await useModel();
  const alphas = await suite.page.evaluate(() => [".5", "1", "10", "-1", "0.25"].map((a) => window.__m.parseColor(`hsla(210, 50%, 40%, ${a})`).getChannelValue("alpha")));
  expect(alphas).toEqual([0.5, 1, 1, 0, 0.25]);
});

test("COLOR-SWATCH-101 whitespace is allowed inside but not around the value", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    return {
      inside: m.tryParseColor("rgb(\n 1,\t2 , 3 \n)")?.toString("rgb"),
      insideHsl: m.tryParseColor("hsl( 1 , 2% , 3% )")?.toString("hsl"),
      around: [" #fff", "#fff ", "rgb(1,2,3) ", "\nrgb(1,2,3)"].map((v) => m.tryParseColor(v)),
    };
  });
  expect(result).toEqual({ inside: "rgb(1, 2, 3)", insideHsl: "hsl(1, 2%, 3%)", around: [null, null, null, null] });
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-102 rejection

const REJECTED = [
  "", "banana", "red", "transparent", "currentcolor", "#", "#12", "#12345", "#1234567", "#gggggg",
  "rgb(1, 2)", "rgb(1, 2, 3, 4, 5)", "rgb(1 2 3)", "rgb(a, b, c)", "rgb(0x10, 0, 0)", "rgb(Infinity, 0, 0)",
  "rgb(10%, 0, 0)", "hsl(210 50% 40%)", "hsl(210, 50, 40)", "hsl(210deg, 50%, 40%)", "hsl(1x5, 50%, 40%)",
  "hsla(10, 20%, 30%)", "hsl(10, 20%, 30%, 0.5)", "xhsb(10, 20%, 30%)y", "RGB(1, 2, 3)", " #fff",
];
for (const value of REJECTED) {
  test(`COLOR-SWATCH-102 rejects ${JSON.stringify(value)}`, async () => {
    await useModel();
    const result = await suite.page.evaluate((text) => {
      const m = window.__m;
      let error;
      try {
        m.parseColor(text);
      } catch (thrown) {
        error = { name: thrown.name, reason: thrown.reason, message: thrown.message, isError: thrown instanceof Error, isColorError: thrown instanceof m.ColorError, input: thrown.input };
      }
      return { error, tried: m.tryParseColor(text) };
    }, value);
    expect(result.tried).toBeNull();
    expect(result.error).toEqual({ name: "ColorError", reason: "syntax", message: `Invalid color value: ${value}`, isError: true, isColorError: true, input: value });
  });
}

for (const [label, value] of [["null", null], ["undefined", undefined], ["number", 5], ["object", {}], ["array", ["#fff"]]]) {
  test(`COLOR-SWATCH-102 parseColor rejects a ${label}`, async () => {
    await useModel();
    const result = await suite.page.evaluate((input) => {
      const m = window.__m;
      let reason;
      try { m.parseColor(input); } catch (error) { reason = error.reason; }
      return { reason, tried: m.tryParseColor(input) };
    }, value);
    expect(result).toEqual({ reason: "type", tried: null });
  });
}

test("COLOR-SWATCH-102 no input produces a non-finite colour", async () => {
  await useModel();
  // 600 seeded strings (seed 20260330): half arbitrary text, half near-valid colour syntax.
  const result = await suite.page.evaluate(`(() => {
    ${SEEDED}
    const m = window.__m;
    const random = mulberry32(${SEED});
    const alphabet = "#0123456789abcdefABCDEFghirlsbpx(),.% -+eE";
    const names = ["rgb", "rgba", "hsl", "hsla", "hsb", "hsba", "hsv", "RGB", "hs", ""];
    const numbers = ["0", "1", "255", "-5", "1.5", ".5", "360", "720", "-30", "100%", "50%", "1e2", "0x10", "NaN", "Infinity", "", "5."];
    const pick = (list) => list[Math.floor(random() * list.length)];
    const samples = [];
    for (let i = 0; i < 200; i++) {
      let text = "";
      for (let n = Math.floor(random() * 24); n >= 0; n--) text += alphabet[Math.floor(random() * alphabet.length)];
      samples.push(text);
    }
    for (let i = 0; i < 200; i++) {
      const count = 2 + Math.floor(random() * 4);
      samples.push(pick(names) + "(" + Array.from({ length: count }, () => pick(numbers)).join(pick([", ", ",", " "])) + ")");
    }
    // Grammar-shaped strings with out-of-range values: most of these parse.
    const number = () => String(Math.round((random() * 800 - 200) * 100) / 100);
    for (let i = 0; i < 200; i++) {
      const space = pick(["rgb", "rgba", "hsl", "hsla", "hsb", "hsba"]);
      const parts = space.startsWith("rgb") ? [number(), number(), number()] : [number(), number() + "%", number() + "%"];
      if (space.endsWith("a") || random() < 0.2) parts.push(String(Math.round(random() * 300 - 100) / 100));
      samples.push(space + "(" + parts.join(pick([", ", ",", " , "])) + ")");
    }
    let parsed = 0, thrown = 0, bad = [];
    for (const text of samples) {
      try {
        const c = m.parseColor(text);
        parsed++;
        const values = [...c.getColorChannels(), "alpha"].map((ch) => c.getChannelValue(ch));
        if (!values.every(Number.isFinite)) bad.push(text);
      } catch (error) {
        if (!(error instanceof m.ColorError)) bad.push(text + " -> " + error.name);
        thrown++;
      }
    }
    return { parsed, thrown, bad, total: samples.length };
  })()`);
  expect(result.bad).toEqual([]);
  expect(result.total).toBe(600);
  expect(result.parsed).toBeGreaterThan(100);
  expect(result.thrown).toBeGreaterThan(100);
});

test("COLOR-SWATCH-102 ColorError carries a reason and the input", async () => {
  await useModel();
  const shape = await suite.page.evaluate(() => {
    const m = window.__m;
    const errors = [];
    for (const work of [() => m.parseColor("nope"), () => m.parseColor(1), () => m.parseColor("#fff").getChannelValue("hue"), () => m.parseColor("#fff").toString("css2"), () => m.getColorChannels("lab"), () => m.parseColor("#fff").withChannelValue("red", NaN), () => m.registerColorStrings("not a locale!", {})]) {
      try { work(); } catch (error) { errors.push([error instanceof Error, error.name, error.reason]); }
    }
    return errors;
  });
  expect(shape).toEqual([
    [true, "ColorError", "syntax"], [true, "ColorError", "type"], [true, "ColorError", "channel"],
    [true, "ColorError", "format"], [true, "ColorError", "space"], [true, "ColorError", "value"], [true, "ColorError", "locale"],
  ]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-103 formatting

const FORMATS = ["hex", "hexa", "rgb", "rgba", "hsl", "hsla", "hsb", "hsba", "css"];
const BLUE_STRINGS = [
  "#336699", "#336699FF", "rgb(51, 102, 153)", "rgba(51, 102, 153, 1)", "hsl(210, 50%, 40%)",
  "hsla(210, 50%, 40%, 1)", "hsb(210, 66.67%, 60%)", "hsba(210, 66.67%, 60%, 1)",
];

test("COLOR-SWATCH-103 formats an rgb colour in every format", async () => {
  await useModel();
  const strings = await suite.page.evaluate((formats) => formats.map((f) => window.__m.parseColor("#336699").toString(f)), FORMATS);
  expect(strings).toEqual([...BLUE_STRINGS, "rgba(51, 102, 153, 1)"]);
});

test("COLOR-SWATCH-103 formats an hsl colour in every format", async () => {
  await useModel();
  const strings = await suite.page.evaluate((formats) => formats.map((f) => window.__m.parseColor("hsl(210, 50%, 40%)").toString(f)), FORMATS);
  expect(strings).toEqual([...BLUE_STRINGS, "hsla(210, 50%, 40%, 1)"]);
});

test("COLOR-SWATCH-103 formats an hsb colour in every format", async () => {
  await useModel();
  const strings = await suite.page.evaluate((formats) => formats.map((f) => window.__m.parseColor("hsb(210, 66.67%, 60%)").toString(f)), FORMATS);
  expect(strings).toEqual([...BLUE_STRINGS, "hsla(210, 50%, 40%, 1)"]);
});

test("COLOR-SWATCH-103 alpha bytes round trip through hexa", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    const c = m.parseColor("#ff000080");
    return {
      rgba: c.toString("rgba"),
      hexa: c.toString("hexa"),
      half: m.parseColor("rgb(255, 0, 0)").withChannelValue("alpha", 0.5).toString("hexa"),
      one: m.parseColor("rgb(255, 0, 0)").withChannelValue("alpha", 1 / 255).toString("hexa"),
      all: Array.from({ length: 256 }, (_, byte) => m.parseColor(`#ff0000${byte.toString(16).padStart(2, "0")}`).toString("hexa").slice(7)).every((hex, byte) => parseInt(hex, 16) === byte),
    };
  });
  expect(result).toEqual({ rgba: "rgba(255, 0, 0, 0.5019607843137255)", hexa: "#FF000080", half: "#FF000080", one: "#FF000001", all: true });
});

test("COLOR-SWATCH-103 hex output rounds and clamps channels", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const c = window.__m.parseColor("rgb(1.5, 254.6, 300)");
    return { hex: c.toString("hex"), int: c.toHexInt(), red: c.getChannelValue("red"), green: c.getChannelValue("green"), blue: c.getChannelValue("blue") };
  });
  expect(result).toEqual({ hex: "#02FFFF", int: 0x02ffff, red: 1.5, green: 254.6, blue: 255 });
});

test("COLOR-SWATCH-103 toHexInt returns the integer form", async () => {
  await useModel();
  const ints = await suite.page.evaluate(() => ["#336699", "hsl(210, 50%, 40%)", "hsb(210, 66.67%, 60%)", "#000", "#fff"].map((v) => window.__m.parseColor(v).toHexInt()));
  expect(ints).toEqual([3368601, 3368601, 3368601, 0, 0xffffff]);
});

test("COLOR-SWATCH-103 an unknown format throws", async () => {
  await useModel();
  const reasons = await suite.page.evaluate(() => {
    const c = window.__m.parseColor("#336699");
    const reason = (work) => { try { work(); return null; } catch (error) { return error.reason; } };
    return [reason(() => c.toString("bogus")), reason(() => c.toFormat("css")), reason(() => c.toFormat("bogus")), reason(() => c.toString(null))];
  });
  expect(reasons).toEqual(["format", "format", "format", "format"]);
});

test("COLOR-SWATCH-103 css is the default string", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => ["#336699", "hsl(210, 50%, 40%)", "hsb(210, 66.67%, 60%)"].map((v) => { const c = window.__m.parseColor(v); return [c.toString(), c.toString("css")]; }));
  for (const [implicit, explicit] of result) expect(implicit).toBe(explicit);
  expect(result[0][0]).toBe("rgba(51, 102, 153, 1)");
});

test("COLOR-SWATCH-103 clone and same-space conversion are equal copies", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    return ["#336699", "hsl(210, 50%, 40%)", "hsb(210, 66.67%, 60%)"].map((v) => {
      const c = m.parseColor(v);
      const clone = c.clone();
      const same = c.toFormat(c.getColorSpace() === "rgb" ? "rgb" : c.getColorSpace());
      return [clone !== c, clone.equals(c), same.equals(c), c.toString("hexa") === clone.toString("hexa")];
    });
  });
  expect(result).toEqual([[true, true, true, true], [true, true, true, true], [true, true, true, true]]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-104 conversions

test("COLOR-SWATCH-104 achromatic colours convert with zero hue and saturation", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => ["#000000", "#ffffff", "#808080"].map((v) => { const c = window.__m.parseColor(v); return [c.toString("hsl"), c.toString("hsb"), c.toFormat("hsl").toString("hex"), c.toFormat("hsb").toString("hex")]; }));
  expect(result).toEqual([
    ["hsl(0, 0%, 0%)", "hsb(0, 0%, 0%)", "#000000", "#000000"],
    ["hsl(0, 0%, 100%)", "hsb(0, 0%, 100%)", "#FFFFFF", "#FFFFFF"],
    ["hsl(0, 0%, 50.2%)", "hsb(0, 0%, 50.2%)", "#808080", "#808080"],
  ]);
});

test("COLOR-SWATCH-104 primaries and secondaries convert exactly", async () => {
  await useModel();
  const result = await suite.page.evaluate(() =>
    [["#FF0000", 0], ["#FFFF00", 60], ["#00FF00", 120], ["#00FFFF", 180], ["#0000FF", 240], ["#FF00FF", 300]].map(([hex, hue]) => {
      const c = window.__m.parseColor(hex);
      return [c.toString("hsl") === `hsl(${hue}, 100%, 50%)`, c.toString("hsb") === `hsb(${hue}, 100%, 100%)`, window.__m.parseColor(`hsl(${hue}, 100%, 50%)`).toString("hex") === hex, window.__m.parseColor(`hsb(${hue}, 100%, 100%)`).toString("hex") === hex];
    }));
  expect(result).toEqual(Array(6).fill([true, true, true, true]));
});

test("COLOR-SWATCH-104 hue 0 and hue 360 are the same colour", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    return [m.parseColor("hsl(0, 100%, 50%)").toString("hex"), m.parseColor("hsl(360, 100%, 50%)").toString("hex"), m.parseColor("hsb(0, 100%, 100%)").toString("hex"), m.parseColor("hsb(360, 100%, 100%)").toString("hex"), m.parseColor("hsl(359.99, 100%, 50%)").toString("hex")];
  });
  expect(result).toEqual(["#FF0000", "#FF0000", "#FF0000", "#FF0000", "#FF0000"]);
});

test("COLOR-SWATCH-104 zero and full lightness and brightness ignore hue and saturation", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    const out = new Set();
    for (const h of [0, 90, 200, 360]) for (const s of [0, 50, 100]) {
      out.add(`${m.parseColor(`hsl(${h}, ${s}%, 0%)`).toString("hex")} ${m.parseColor(`hsl(${h}, ${s}%, 100%)`).toString("hex")} ${m.parseColor(`hsb(${h}, ${s}%, 0%)`).toString("hex")}`);
    }
    return [...out];
  });
  expect(result).toEqual(["#000000 #FFFFFF #000000"]);
});

test("COLOR-SWATCH-104 rgb round trips through hsl and hsb on a full grid", async () => {
  await useModel();
  // Every byte triple with each channel in {0, 17, ..., 255}: 17^3 = 4913 colours.
  const failures = await suite.page.evaluate(() => {
    const m = window.__m;
    const values = Array.from({ length: 16 }, (_, i) => i * 17).concat(255);
    const bad = [];
    for (const r of values) for (const g of values) for (const b of values) {
      const c = m.parseColor(`rgb(${r}, ${g}, ${b})`);
      for (const space of ["hsl", "hsb"]) {
        const back = c.toFormat(space).toFormat("rgb");
        if (back.toString("hex") !== c.toString("hex")) bad.push(`${space} ${r},${g},${b} -> ${back.toString("hex")}`);
      }
    }
    return { count: values.length ** 3, bad: bad.slice(0, 10) };
  });
  expect(failures).toEqual({ count: 4913, bad: [] });
});

test("COLOR-SWATCH-104 rgb round trips through hsl and hsb on seeded samples", async () => {
  await useModel();
  // 2000 byte triples from mulberry32 seed 20260330.
  const failures = await suite.page.evaluate(`(() => {
    ${SEEDED}
    const m = window.__m;
    const random = mulberry32(${SEED});
    const bad = [];
    for (let i = 0; i < 2000; i++) {
      const [r, g, b] = [0, 0, 0].map(() => Math.floor(random() * 256));
      const c = m.parseColor("rgb(" + r + ", " + g + ", " + b + ")");
      for (const space of ["hsl", "hsb"]) {
        const back = c.toFormat(space).toFormat("rgb");
        if (back.toString("hex") !== c.toString("hex")) bad.push(space + " " + r + "," + g + "," + b + " -> " + back.toString("hex"));
      }
    }
    return { count: 2000, bad: bad.slice(0, 10) };
  })()`);
  expect(failures).toEqual({ count: 2000, bad: [] });
});

test("COLOR-SWATCH-104 alpha survives every conversion", async () => {
  await useModel();
  const alphas = await suite.page.evaluate(() => {
    const out = [];
    for (const start of ["rgba(10, 20, 30, 0.37)", "hsla(210, 50%, 40%, 0.37)", "hsba(210, 50%, 40%, 0.37)"]) {
      for (const format of ["rgb", "hsl", "hsb", "hex"]) out.push(window.__m.parseColor(start).toFormat(format).getChannelValue("alpha"));
    }
    return out;
  });
  expect(alphas).toEqual(Array(12).fill(0.37));
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-105 channels, ranges, axes, formatting

const SPACE_CHANNELS = { rgb: ["red", "green", "blue"], hsl: ["hue", "saturation", "lightness"], hsb: ["hue", "saturation", "brightness"] };
const SAMPLES = { rgb: "rgb(10, 20, 30)", hsl: "hsl(210, 50%, 40%)", hsb: "hsb(210, 50%, 40%)" };
const ALL_CHANNELS = ["hue", "saturation", "brightness", "lightness", "red", "green", "blue", "alpha"];
const RANGE_TABLE = {
  red: [0, 255, 1, 17], green: [0, 255, 1, 17], blue: [0, 255, 1, 17], hue: [0, 360, 1, 15],
  saturation: [0, 100, 1, 10], lightness: [0, 100, 1, 10], brightness: [0, 100, 1, 10], alpha: [0, 1, 0.01, 0.1],
};

test("COLOR-SWATCH-105 channel ranges match the specification", async () => {
  await useModel();
  const result = await suite.page.evaluate(({ samples, channels }) => {
    const out = {};
    for (const [space, text] of Object.entries(samples)) {
      const c = window.__m.parseColor(text);
      for (const channel of [...channels[space], "alpha"]) {
        const r = c.getChannelRange(channel);
        out[`${space}.${channel}`] = [r.minValue, r.maxValue, r.step, r.pageSize];
      }
    }
    return out;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS });
  for (const [space, channels] of Object.entries(SPACE_CHANNELS)) {
    for (const channel of [...channels, "alpha"]) expect(result[`${space}.${channel}`]).toEqual(RANGE_TABLE[channel]);
  }
  expect(Object.keys(result)).toHaveLength(12);
});

test("COLOR-SWATCH-105 channel ranges are internally consistent", async () => {
  await useModel();
  const problems = await suite.page.evaluate(({ samples, channels }) => {
    const bad = [];
    for (const [space, text] of Object.entries(samples)) {
      const c = window.__m.parseColor(text);
      for (const channel of [...channels[space], "alpha"]) {
        const { minValue, maxValue, step, pageSize } = c.getChannelRange(channel);
        const steps = (maxValue - minValue) / step;
        if (!(minValue < maxValue && step > 0 && step <= pageSize && Math.abs(steps - Math.round(steps)) < 1e-9)) bad.push(`${space}.${channel}`);
      }
    }
    return bad;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS });
  expect(problems).toEqual([]);
});

for (const method of ["getChannelValue", "withChannelValue", "getChannelRange", "getChannelFormatOptions", "formatChannelValue"]) {
  test(`COLOR-SWATCH-105 ${method} rejects a channel the space does not have`, async () => {
    await useModel();
    const outcome = await suite.page.evaluate(({ method, samples, channels, all }) => {
      const out = {};
      for (const [space, text] of Object.entries(samples)) {
        const c = window.__m.parseColor(text);
        for (const channel of all) {
          let result;
          try {
            c[method](channel, method === "withChannelValue" ? 1 : "en-US");
            result = "ok";
          } catch (error) {
            result = error instanceof window.__m.ColorError ? error.reason : error.name;
          }
          out[`${space}.${channel}`] = result;
        }
      }
      return out;
    }, { method, samples: SAMPLES, channels: SPACE_CHANNELS, all: ALL_CHANNELS });
    for (const [space, text] of Object.entries(SAMPLES)) {
      for (const channel of ALL_CHANNELS) {
        const supported = channel === "alpha" || SPACE_CHANNELS[space].includes(channel);
        expect(outcome[`${space}.${channel}`], `${method} ${text} ${channel}`).toBe(supported ? "ok" : "channel");
      }
    }
  });
}

test("COLOR-SWATCH-105 colour channels are listed per space", async () => {
  await useModel();
  const result = await suite.page.evaluate(({ samples }) => {
    const m = window.__m;
    const listed = Object.fromEntries(Object.entries(samples).map(([space, text]) => [space, [m.getColorChannels(space), m.parseColor(text).getColorChannels(), m.parseColor(text).getColorSpace()]]));
    let reason;
    try { m.getColorChannels("lab"); } catch (error) { reason = error.reason; }
    const copy = m.getColorChannels("rgb"); copy.push("x");
    return { listed, reason, fresh: m.getColorChannels("rgb").length };
  }, { samples: SAMPLES });
  for (const [space, [direct, own, name]] of Object.entries(result.listed)) {
    expect(direct).toEqual(SPACE_CHANNELS[space]);
    expect(own).toEqual(SPACE_CHANNELS[space]);
    expect(name).toBe(space);
  }
  expect(result.reason).toBe("space");
  expect(result.fresh).toBe(3);
});

test("COLOR-SWATCH-105 withChannelValue changes one channel and nothing else", async () => {
  await useModel();
  const failures = await suite.page.evaluate(({ samples, channels }) => {
    const bad = [];
    for (const [space, text] of Object.entries(samples)) {
      const base = window.__m.parseColor(`${text.slice(0, -1)}, 0.4)`.replace(/^(rgb|hsl|hsb)\(/, "$1a("));
      for (const channel of [...channels[space], "alpha"]) {
        const range = base.getChannelRange(channel);
        const target = channel === "alpha" ? 0.75 : (range.minValue + range.maxValue) / 2 + 1;
        const next = base.withChannelValue(channel, target);
        for (const other of [...channels[space], "alpha"]) {
          const expected = other === channel ? target : base.getChannelValue(other);
          if (next.getChannelValue(other) !== expected) bad.push(`${space}.${channel}: ${other}`);
        }
        if (next.getColorSpace() !== space || next === base) bad.push(`${space}.${channel}: space or identity`);
        if (!Object.isFrozen(next)) bad.push(`${space}.${channel}: not frozen`);
      }
      if (base.getChannelValue("alpha") !== 0.4) bad.push(`${space}: original changed`);
    }
    return bad;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS });
  expect(failures).toEqual([]);
});

test("COLOR-SWATCH-105 withChannelValue clamps to the channel range", async () => {
  await useModel();
  const failures = await suite.page.evaluate(({ samples, channels, table }) => {
    const bad = [];
    for (const [space, text] of Object.entries(samples)) {
      const c = window.__m.parseColor(text);
      for (const channel of [...channels[space], "alpha"].filter((name) => name !== "hue")) {
        const [min, max] = table[channel];
        const got = [min - 1000, min, max, max + 1000].map((v) => c.withChannelValue(channel, v).getChannelValue(channel));
        if (JSON.stringify(got) !== JSON.stringify([min, min, max, max])) bad.push(`${space}.${channel}: ${got}`);
      }
    }
    return bad;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS, table: RANGE_TABLE });
  expect(failures).toEqual([]);
});

test("COLOR-SWATCH-105 withChannelValue wraps hue", async () => {
  await useModel();
  const hues = await suite.page.evaluate(() => {
    const out = {};
    for (const text of ["hsl(10, 50%, 40%)", "hsb(10, 50%, 40%)"]) {
      const c = window.__m.parseColor(text);
      out[c.getColorSpace()] = [-30, 390, 360, 720, 0, 359].map((v) => c.withChannelValue("hue", v).getChannelValue("hue"));
    }
    return out;
  });
  expect(hues).toEqual({ hsl: [330, 30, 360, 0, 0, 359], hsb: [330, 30, 360, 0, 0, 359] });
});

test("COLOR-SWATCH-105 withChannelValue rejects non-finite and non-numeric values", async () => {
  await useModel();
  const reasons = await suite.page.evaluate(() => {
    const c = window.__m.parseColor("#336699");
    return [NaN, Infinity, -Infinity, "5", null, undefined].map((v) => { try { c.withChannelValue("red", v); return "ok"; } catch (error) { return error.reason; } });
  });
  expect(reasons).toEqual(Array(6).fill("value"));
});

test("COLOR-SWATCH-105 stepping by step and page size stays within range", async () => {
  await useModel();
  const failures = await suite.page.evaluate(({ samples, channels }) => {
    const bad = [];
    for (const [space, text] of Object.entries(samples)) {
      const c = window.__m.parseColor(text);
      for (const channel of [...channels[space], "alpha"]) {
        const { minValue, maxValue, step, pageSize } = c.getChannelRange(channel);
        const count = Math.round((maxValue - minValue) / step);
        for (let i = 0; i <= count; i++) {
          const value = Number((minValue + i * step).toFixed(6));
          const got = c.withChannelValue(channel, value).getChannelValue(channel);
          if (got !== value) bad.push(`${space}.${channel} step ${value} -> ${got}`);
        }
        const paged = c.withChannelValue(channel, minValue).withChannelValue(channel, minValue + pageSize).getChannelValue(channel);
        if (Math.abs(paged - (minValue + pageSize)) > 1e-9) bad.push(`${space}.${channel} page ${paged}`);
        const over = c.withChannelValue(channel, maxValue).getChannelValue(channel);
        if (over !== maxValue) bad.push(`${space}.${channel} max ${over}`);
      }
    }
    return bad;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS });
  expect(failures).toEqual([]);
});

test("COLOR-SWATCH-105 default colour axes per space", async () => {
  await useModel();
  const axes = await suite.page.evaluate(({ samples }) => Object.fromEntries(Object.entries(samples).map(([space, text]) => [space, window.__m.parseColor(text).getColorSpaceAxes({})])), { samples: SAMPLES });
  expect(axes).toEqual({
    rgb: { xChannel: "red", yChannel: "green", zChannel: "blue" },
    hsl: { xChannel: "hue", yChannel: "saturation", zChannel: "lightness" },
    hsb: { xChannel: "hue", yChannel: "saturation", zChannel: "brightness" },
  });
});

test("COLOR-SWATCH-105 colour axes honour supplied channels", async () => {
  await useModel();
  const axes = await suite.page.evaluate(() => {
    const c = window.__m.parseColor("hsl(210, 50%, 40%)");
    const rgb = window.__m.parseColor("rgb(1, 2, 3)");
    return [
      c.getColorSpaceAxes({ xChannel: "saturation" }),
      c.getColorSpaceAxes({ yChannel: "hue" }),
      c.getColorSpaceAxes({ xChannel: "lightness", yChannel: "hue" }),
      rgb.getColorSpaceAxes({ yChannel: "red" }),
      rgb.getColorSpaceAxes({ xChannel: "blue", yChannel: "green" }),
    ];
  });
  expect(axes).toEqual([
    { xChannel: "saturation", yChannel: "hue", zChannel: "lightness" },
    { xChannel: "saturation", yChannel: "hue", zChannel: "lightness" },
    { xChannel: "lightness", yChannel: "hue", zChannel: "saturation" },
    { xChannel: "green", yChannel: "red", zChannel: "blue" },
    { xChannel: "blue", yChannel: "green", zChannel: "red" },
  ]);
});

test("COLOR-SWATCH-105 colour axes reject duplicate and foreign channels", async () => {
  await useModel();
  const reasons = await suite.page.evaluate(() => {
    const rgb = window.__m.parseColor("rgb(1, 2, 3)");
    const hsl = window.__m.parseColor("hsl(1, 2%, 3%)");
    const reason = (work) => { try { work(); return "ok"; } catch (error) { return error.reason; } };
    return [
      reason(() => hsl.getColorSpaceAxes({ xChannel: "hue", yChannel: "hue" })),
      reason(() => rgb.getColorSpaceAxes({ xChannel: "hue" })),
      reason(() => rgb.getColorSpaceAxes({ yChannel: "brightness" })),
      reason(() => hsl.getColorSpaceAxes({ xChannel: "alpha" })),
      reason(() => hsl.getColorSpaceAxes({ xChannel: "brightness" })),
    ];
  });
  expect(reasons).toEqual(Array(5).fill("channel"));
});

test("COLOR-SWATCH-105 channel format options match the specification", async () => {
  await useModel();
  const options = await suite.page.evaluate(({ samples, channels }) => {
    const out = {};
    for (const [space, text] of Object.entries(samples)) {
      const c = window.__m.parseColor(text);
      for (const channel of [...channels[space], "alpha"]) out[`${space}.${channel}`] = c.getChannelFormatOptions(channel);
    }
    return out;
  }, { samples: SAMPLES, channels: SPACE_CHANNELS });
  for (const [key, value] of Object.entries(options)) {
    const channel = key.split(".")[1];
    if (["red", "green", "blue"].includes(channel)) expect(value).toEqual({ style: "decimal" });
    else if (channel === "hue") expect(value).toEqual({ style: "unit", unit: "degree", unitDisplay: "narrow" });
    else expect(value).toEqual({ style: "percent" });
  }
});

test("COLOR-SWATCH-105 channel values format for en-US", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const hsl = window.__m.parseColor("hsl(210, 50%, 40%)");
    const rgb = window.__m.parseColor("rgba(1, 2, 3, 0.5)");
    return {
      hue: hsl.formatChannelValue("hue", "en-US"),
      saturation: hsl.formatChannelValue("saturation", "en-US"),
      lightness: hsl.formatChannelValue("lightness", "en-US"),
      alpha: rgb.formatChannelValue("alpha", "en-US"),
      red: rgb.formatChannelValue("red", "en-US"),
      expectedHue: new Intl.NumberFormat("en-US", { style: "unit", unit: "degree", unitDisplay: "narrow" }).format(210),
    };
  });
  expect(result.hue).toBe(result.expectedHue);
  expect(result.hue).toMatch(/^210\s?°$/);
  expect([result.saturation, result.lightness, result.alpha, result.red]).toEqual(["50%", "40%", "50%", "1"]);
});

test("COLOR-SWATCH-105 channel values format for other locales", async () => {
  await useModel();
  // Compared with Intl in the same engine; the exact characters (spacing, digits) are ICU's.
  const result = await suite.page.evaluate(() => {
    const hsl = window.__m.parseColor("hsla(210, 50%, 40%, 0.25)");
    return ["de-DE", "fr-FR", "ar-EG", "ja-JP", "en-GB"].map((locale) => ({
      locale,
      hue: [hsl.formatChannelValue("hue", locale), new Intl.NumberFormat(locale, { style: "unit", unit: "degree", unitDisplay: "narrow" }).format(210)],
      saturation: [hsl.formatChannelValue("saturation", locale), new Intl.NumberFormat(locale, { style: "percent" }).format(0.5)],
      alpha: [hsl.formatChannelValue("alpha", locale), new Intl.NumberFormat(locale, { style: "percent" }).format(0.25)],
    }));
  });
  for (const row of result) {
    for (const key of ["hue", "saturation", "alpha"]) expect(row[key][0], `${row.locale} ${key}`).toBe(row[key][1]);
  }
  expect(result[2].saturation[0]).not.toBe("50%");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-106 equality, identity, guards

test("COLOR-SWATCH-106 colours are equal when space and channels match", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    const p = m.parseColor;
    return [
      m.colorsEqual(p("#fff"), p("#ffffff")), p("#fff").equals(p("#ffffffff")),
      m.colorsEqual(p("#ffffff80"), p("#ffffff")),
      m.colorsEqual(p("hsl(0, 0%, 100%)"), p("#ffffff")), m.colorsEqual(p("hsl(0, 0%, 100%)"), p("hsb(0, 0%, 100%)")),
      m.colorsEqual(p("hsl(210, 50%, 40%)"), p("#336699").toFormat("hsl")),
      m.colorsEqual(p("#336699"), p("#336698")),
    ];
  });
  expect(result).toEqual([true, true, false, false, false, true, false]);
});

test("COLOR-SWATCH-106 colour identity is the normalised hexa", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    const id = (v) => m.colorIdentity(m.parseColor(v));
    return {
      opaque: ["#fff", "#ffffff", "hsl(0, 0%, 100%)", "hsb(0, 0%, 100%)", "rgb(255, 255, 255)"].map(id),
      alpha: [id("#ffffff80"), id("hsla(0, 0%, 100%, 0.5019607843137255)"), id("#ffffff")],
    };
  });
  expect(new Set(result.opaque)).toEqual(new Set(["#FFFFFFFF"]));
  expect(result.alpha[0]).toBe("#FFFFFF80");
  expect(result.alpha[1]).toBe("#FFFFFF80");
  expect(result.alpha[2]).not.toBe(result.alpha[0]);
});

test("COLOR-SWATCH-106 colours are immutable", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    const c = m.parseColor("#336699");
    const clone = c.clone();
    return {
      frozen: [c, clone, c.toFormat("hsl"), c.withChannelValue("red", 1)].map(Object.isFrozen),
      // Reflect reports a refused write instead of throwing, so no strict mode is needed.
      assign: Reflect.set(c, "red", 5),
      add: Reflect.set(c, "extra", 1),
      sameObject: [clone === c, clone.equals(c)],
    };
  });
  expect(result).toEqual({ frozen: [true, true, true, true], assign: false, add: false, sameObject: [false, true] });
});

test("COLOR-SWATCH-106 a structurally compatible colour is normalised", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const foreign = { getColorSpace: () => "hsb", toString: (format) => (format === "hsba" ? "hsba(210, 50%, 40%, 0.5)" : "?") };
    const normal = window.__m.normalizeColor(foreign);
    return { space: normal.getColorSpace(), channels: normal.getColorChannels().map((c) => normal.getChannelValue(c)), alpha: normal.getChannelValue("alpha"), isColor: window.__m.isColor(normal), keep: window.__m.normalizeColor(normal) === normal };
  });
  expect(result).toEqual({ space: "hsb", channels: [210, 50, 40], alpha: 0.5, isColor: true, keep: true });
});

test("COLOR-SWATCH-106 normalizeColor rejects values that are not colours", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    return [{}, 5, null, { getColorSpace: () => "lab", toString: () => "" }].map((v) => {
      let reason;
      try { m.normalizeColor(v); } catch (error) { reason = error.reason; }
      return [reason, m.isColor(v)];
    });
  });
  expect(result).toEqual(Array(4).fill(["type", false]));
});

test("COLOR-SWATCH-106 guards and constants match the unions", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    return {
      spaces: [m.COLOR_SPACES, m.COLOR_SPACES.every(m.isColorSpace), ["lab", "", null].map(m.isColorSpace)],
      formats: [m.COLOR_FORMATS, m.COLOR_FORMATS.every(m.isColorFormat), ["css", "hsv", 5].map(m.isColorFormat)],
      channels: [m.COLOR_CHANNELS, m.COLOR_CHANNELS.every(m.isColorChannel), ["value", "Red", {}].map(m.isColorChannel)],
    };
  });
  expect(result.spaces).toEqual([["rgb", "hsl", "hsb"], true, [false, false, false]]);
  expect(result.formats).toEqual([["hex", "hexa", "rgb", "rgba", "hsl", "hsla", "hsb", "hsba"], true, [false, false, false]]);
  expect(result.channels).toEqual([["hue", "saturation", "brightness", "lightness", "red", "green", "blue", "alpha"], true, [false, false, false]]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-107 names, strings and locales

// Hand derived from published OKLCH coordinates and re-derived by independent
// arithmetic; each sits well away from every threshold of the algorithm.
for (const [hex, name] of [
  ["#FFFFFF", "white"],
  ["#000000", "black"],
  ["#808080", "gray"],
  ["#FF0000", "vibrant red"],
  ["#00FF00", "very light vibrant green"],
  ["#FFFF00", "very light vibrant yellow"],
]) {
  test(`COLOR-SWATCH-107 names ${hex} ${name}`, async () => {
    await useModel();
    expect(await suite.page.evaluate((value) => window.__m.parseColor(value).getColorName("en-US"), hex)).toBe(name);
  });
}

test("COLOR-SWATCH-107 alpha below one adds the transparency phrase", async () => {
  await useModel();
  const names = await suite.page.evaluate(() => ["rgba(255, 0, 0, 0.5)", "rgba(255, 255, 255, 0.5)", "rgba(0, 0, 0, 0.25)", "rgba(255, 0, 0, 1)", "#00000000"].map((v) => window.__m.parseColor(v).getColorName("en-US")));
  expect(names).toEqual(["vibrant red, 50% transparent", "white, 50% transparent", "black, 75% transparent", "vibrant red", "black, 100% transparent"]);
});

test("COLOR-SWATCH-107 generated names are well formed", async () => {
  await useModel();
  // 500 seeded colours (mulberry32 seed 20260330), half with alpha below one.
  const problems = await suite.page.evaluate(`(() => {
    ${SEEDED}
    const m = window.__m;
    const random = mulberry32(${SEED});
    const bad = [];
    for (let i = 0; i < 500; i++) {
      const [r, g, b] = [0, 0, 0].map(() => Math.floor(random() * 256));
      const alpha = i % 2 ? Math.round(random() * 99) / 100 : 1;
      const c = m.parseColor("rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")");
      const name = c.getColorName("en-US");
      const checks = [
        name.length > 0, name === name.trim(), !/\\s{2,}/.test(name), !/[{}]/.test(name),
        name.includes("transparent") === (alpha < 1), name === c.getColorName("en-US"),
      ];
      if (checks.includes(false)) bad.push(r + "," + g + "," + b + "," + alpha + " " + JSON.stringify(name));
    }
    return bad.slice(0, 10);
  })()`);
  expect(problems).toEqual([]);
});

test("COLOR-SWATCH-107 hue names are lower case and consistent with colour names", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const p = window.__m.parseColor;
    return ["#FF0000", "#808080", "#ffa500", "hsl(0, 100%, 50%)", "hsb(0, 100%, 100%)", "#00FF00", "#FFFF00"].map((v) => { const c = p(v); return [c.getHueName("en-US"), c.getColorName("en-US")]; });
  });
  expect(result.map((row) => row[0])).toEqual(["red", "gray", "orange", "red", "red", "green", "yellow"]);
  for (const [hue, name] of result) {
    expect(hue).toBe(hue.toLowerCase());
    expect(name.endsWith(hue) || name === "white" || name === "black").toBe(true);
  }
});

test("COLOR-SWATCH-107 the name does not depend on the colour space", async () => {
  await useModel();
  // 50 seeded colours, each named from its rgb, hsl and hsb form.
  const mismatches = await suite.page.evaluate(`(() => {
    ${SEEDED}
    const m = window.__m;
    const random = mulberry32(${SEED});
    const bad = [];
    for (let i = 0; i < 50; i++) {
      const [r, g, b] = [0, 0, 0].map(() => Math.floor(random() * 256));
      const c = m.parseColor("rgb(" + r + ", " + g + ", " + b + ")");
      const names = [c, c.toFormat("hsl"), c.toFormat("hsb")].map((x) => x.getColorName("en-US"));
      if (new Set(names).size !== 1) bad.push(r + "," + g + "," + b + " " + names.join(" | "));
    }
    return bad;
  })()`);
  expect(mismatches).toEqual([]);
});

test("COLOR-SWATCH-107 lightness words increase with lightness", async () => {
  await useModel();
  const names = await suite.page.evaluate(() => Array.from({ length: 21 }, (_, i) => window.__m.parseColor(`hsl(120, 80%, ${i * 5}%)`).getColorName("en-US")));
  const rank = (name) => (name === "black" ? 0 : name === "white" ? 6 : name.startsWith("very dark") ? 1 : name.startsWith("dark") ? 2 : name.startsWith("very light") ? 5 : name.startsWith("light") ? 4 : 3);
  const ranks = names.map(rank);
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  expect(new Set(ranks)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
});

test("COLOR-SWATCH-107 chroma words increase with saturation", async () => {
  await useModel();
  const rows = await suite.page.evaluate(() => Array.from({ length: 21 }, (_, i) => { const c = window.__m.parseColor(`hsl(200, ${i * 5}%, 55%)`); return [c.getColorName("en-US"), c.getHueName("en-US")]; }));
  const rank = ([name, hue]) => (/\bvibrant\b/.test(name) ? 3 : /\bgrayish\b|\bpale\b/.test(name) ? 1 : hue === "gray" ? 0 : 2);
  const ranks = rows.map(rank);
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  expect(new Set(ranks)).toEqual(new Set([0, 1, 2, 3]));
});

test("COLOR-SWATCH-107 an unknown locale falls back to en-US words", async () => {
  await useModel();
  const names = await suite.page.evaluate(() => ["xx-YY", "zz", "tlh"].map((l) => window.__m.parseColor("#FF0000").getColorName(l)));
  expect(names).toEqual(Array(3).fill("vibrant red"));
});

test("COLOR-SWATCH-107 a regional locale uses the language dictionary", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const p = window.__m.parseColor;
    return {
      english: ["en-GB", "en-AU", "en"].map((l) => p("#FF0000").getColorName(l)),
      german: ["de", "de-AT", "de-CH"].map((l) => p("#FF0000").getColorName(l)),
      portuguese: [p("#FF0000").getColorName("pt"), p("#FF0000").getColorName("pt-BR")],
      chinese: [p("#FF0000").getColorName("zh-HK"), p("#FF0000").getColorName("zh-CN")],
      resolved: ["pt", "zh-HK", "sr", "en-GB", "de-AT", "xx"].map((l) => window.__m.resolveColorLocale(l)),
    };
  });
  expect(result.english).toEqual(Array(3).fill("vibrant red"));
  expect(result.german).toEqual(Array(3).fill("lebhaftes rot"));
  expect(result.portuguese[0]).toBe(result.portuguese[1]);
  expect(result.chinese[0]).toBe(result.chinese[1]);
  expect(result.resolved).toEqual(["pt-BR", "zh-CN", "sr-SP", "en-US", "de-DE", "en-US"]);
});

test("COLOR-SWATCH-107 an invalid locale tag falls back instead of throwing", async () => {
  await useModel();
  const names = await suite.page.evaluate(() => ["", "not a locale!", "en_US", "x"].map((l) => {
    const c = window.__m.parseColor("rgba(255, 0, 0, 0.5)");
    return [c.getColorName(l), c.getHueName(l), c.getChannelName("red", l), c.formatChannelValue("alpha", l), window.__m.getAccessibleColorName(c, l)];
  }));
  for (const row of names) expect(row).toEqual(["vibrant red, 50% transparent", "red", "Red", "50%", "vibrant red, 50% transparent"]);
});

for (const [locale, hex, expected] of [
  ["de-DE", "#FF0000", "lebhaftes rot"],
  ["ja-JP", "#FF0000", "鮮やか 赤"],
  ["es-ES", "#FF0000", "intenso rojo"],
  ["fr-FR", "#00FF00", "Très clair Vif vert"],
]) {
  test(`COLOR-SWATCH-107 names ${hex} in ${locale}`, async () => {
    await useModel();
    // Words from the published dictionaries (Adobe, pinned commit); colours far from every threshold.
    expect(await suite.page.evaluate(([l, v]) => window.__m.parseColor(v).getColorName(l), [locale, hex])).toBe(expected);
  });
}

test("COLOR-SWATCH-107 every shipped locale names a colour", async () => {
  await useModel();
  const locales = ["ar-AE", "bg-BG", "cs-CZ", "da-DK", "de-DE", "el-GR", "en-US", "es-ES", "et-EE", "fi-FI", "fr-FR", "he-IL", "hr-HR", "hu-HU", "it-IT", "ja-JP", "ko-KR", "lt-LT", "lv-LV", "nb-NO", "nl-NL", "pl-PL", "pt-BR", "pt-PT", "ro-RO", "ru-RU", "sk-SK", "sl-SI", "sr-SP", "sv-SE", "tr-TR", "uk-UA", "zh-CN", "zh-TW"];
  const rows = await suite.page.evaluate((list) => list.map((locale) => {
    const m = window.__m;
    const c = m.parseColor("rgba(255, 0, 0, 0.5)");
    return {
      locale,
      resolved: m.resolveColorLocale(locale),
      name: c.getColorName(locale),
      opaque: m.parseColor("#FF0000").getColorName(locale),
      role: m.getColorString("colorSwatch", locale),
      transparent: m.getColorString("transparent", locale),
      channels: m.COLOR_CHANNELS.map((channel) => m.getColorString(channel, locale)),
    };
  }), locales);
  expect(rows).toHaveLength(34);
  for (const row of rows) {
    expect(row.resolved).toBe(row.locale);
    for (const text of [row.name, row.opaque, row.role, row.transparent, ...row.channels]) {
      expect(text, row.locale).toBeTruthy();
      expect(text, row.locale).not.toMatch(/[{}]/);
    }
    expect(row.name, row.locale).not.toBe(row.opaque);
  }
});

test("COLOR-SWATCH-107 registered strings are used and can be removed", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    window.__disposers = [];
    const red = () => m.parseColor("#FF0000");
    const before = [red().getColorName("xx"), red().getChannelName("red", "xx")];
    const dispose = m.registerColorStrings("xx", { vibrant: "VIBRANTX", red: "ROUGEX" });
    window.__disposers.push(dispose);
    const during = [red().getColorName("xx"), red().getColorName("xx-YY"), red().getChannelName("red", "xx"), red().getChannelName("green", "xx"), m.getColorString("colorSwatch", "xx")];
    dispose();
    dispose();
    return { before, during, after: [red().getColorName("xx"), m.resolveColorLocale("xx")] };
  });
  suite.trackHostCleanup(() => suite.page.evaluate(() => { for (const dispose of window.__disposers ?? []) dispose(); delete window.__disposers; }));
  expect(result.before).toEqual(["vibrant red", "Red"]);
  expect(result.during).toEqual(["VIBRANTX rougex", "VIBRANTX rougex", "ROUGEX", "Green", "color swatch"]);
  expect(result.after).toEqual(["vibrant red", "en-US"]);
});

test("COLOR-SWATCH-107 stacked string registrations resolve per key", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const m = window.__m;
    window.__disposers = [];
    const word = () => m.parseColor("#00FF00").getColorName("de-DE");
    const base = word();
    const first = m.registerColorStrings("de-DE", { green: "GRUEN1", "very light": "HELL1" });
    const second = m.registerColorStrings("de", { green: "GRUEN2" });
    const third = m.registerColorStrings("de-DE", { green: "GRUEN3" });
    window.__disposers.push(first, second, third);
    const stacked = word();
    third();
    const afterThird = word();
    first();
    const afterFirst = word();
    second();
    return { base, stacked, afterThird, afterFirst, final: word() };
  });
  suite.trackHostCleanup(() => suite.page.evaluate(() => { for (const dispose of window.__disposers ?? []) dispose(); delete window.__disposers; }));
  expect(result.base).toBe("sehr helles lebhaftes grün");
  expect(result.stacked).toBe("HELL1 lebhaftes gruen3");
  expect(result.afterThird).toBe("HELL1 lebhaftes gruen1");
  expect(result.afterFirst).toBe("sehr helles lebhaftes gruen2");
  expect(result.final).toBe(result.base);
});

test("COLOR-SWATCH-107 channel names are localisable strings", async () => {
  await useModel();
  const result = await suite.page.evaluate(() => {
    const rgb = window.__m.parseColor("rgb(1, 2, 3)");
    return {
      names: window.__m.COLOR_CHANNELS.map((c) => rgb.getChannelName(c, "en-US")),
      german: ["hue", "alpha", "red"].map((c) => rgb.getChannelName(c, "de-DE")),
    };
  });
  expect(result.names).toEqual(["Hue", "Saturation", "Brightness", "Lightness", "Red", "Green", "Blue", "Alpha"]);
  expect(result.german).toEqual(["Farbton", "Alpha", "Rot"]);
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-108 importable without a DOM

test("COLOR-SWATCH-108 the colour model and behaviour import without a DOM", async () => {
  const page = suite.page;
  const result = await page.evaluate(async (url) => {
    const source = `import(${JSON.stringify(location.origin + url)}).then((m) => {
      const c = m.parseColor('#ff0000');
      postMessage({ document: typeof document, window: typeof window, htmlElement: typeof HTMLElement, name: c.getColorName('en-US'), label: m.describeColorSwatch({ color: '#0000ff', colorName: '', label: 'Host', locale: 'en-US' }).label, attach: typeof m.attachColorSwatch, german: c.getColorName('de-DE') });
    }, (error) => postMessage({ error: String(error) }));`;
    const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    const worker = new Worker(blobUrl, { type: "module" });
    window.__worker = { worker, blobUrl };
    return await new Promise((resolve, reject) => {
      worker.onmessage = (event) => resolve(event.data);
      worker.onerror = (event) => reject(new Error(`worker error: ${event.message}`));
    });
  }, MODEL);
  suite.trackHostCleanup(() => page.evaluate(() => { window.__worker?.worker.terminate(); URL.revokeObjectURL(window.__worker?.blobUrl); delete window.__worker; }));
  expect(result).toEqual({
    document: "undefined", window: "undefined", htmlElement: "undefined",
    name: "vibrant red", label: "dark vibrant blue, Host", attach: "function", german: "lebhaftes rot",
  });
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-109 the pure naming rule

for (const [label, input, expected] of [
  ["a generated name", { color: "#ff0000" }, { name: "vibrant red", label: "vibrant red" }],
  ["an override", { color: "#ff0000", colorName: "Brand" }, { name: "Brand", label: "Brand" }],
  ["a host label", { color: "#ff0000", label: "Primary" }, { name: "vibrant red", label: "vibrant red, Primary" }],
  ["an override and a host label", { color: "#ff0000", colorName: "Brand", label: "Primary" }, { name: "Brand", label: "Brand, Primary" }],
  ["alpha zero", { color: "#ff000000" }, { name: "transparent", label: "transparent" }],
  ["alpha zero with an override", { color: "#ff000000", colorName: "Brand" }, { name: "Brand", label: "Brand" }],
]) {
  test(`COLOR-SWATCH-109 describeColorSwatch with ${label}`, async () => {
    await useModel();
    const result = await suite.page.evaluate((args) => {
      const description = window.__m.describeColorSwatch({ ...args, locale: "en-US" });
      return { name: description.name, label: description.label, roleDescription: description.roleDescription, hexa: description.color.toString("hexa") };
    }, input);
    expect(result).toMatchObject({ ...expected, roleDescription: "color swatch" });
  });
}

// ---------------------------------------------------------------------------
// COLOR-SWATCH-111 the custom property channel (amendment A-1)

test("COLOR-SWATCH-111 the colour is exposed as a custom property", async () => {
  await suite.mount(swatch('color="#ff0000"'));
  const get = () => first().evaluate((el) => [el.style.getPropertyValue("--ui-color-swatch-color"), getComputedStyle(el).getPropertyValue("--ui-color-swatch-color").trim()]);
  expect(await get()).toEqual(["rgba(255, 0, 0, 1)", "rgba(255, 0, 0, 1)"]);
  await first().evaluate((el) => { el.options = { color: "hsla(120, 100%, 50%, 0.5)" }; });
  await expect.poll(get).toEqual(["hsla(120, 100%, 50%, 0.5)", "hsla(120, 100%, 50%, 0.5)"]);
  await first().evaluate((el) => { el.setAttribute("lang", "de"); });
  expect(await get()).toEqual(["hsla(120, 100%, 50%, 0.5)", "hsla(120, 100%, 50%, 0.5)"]);
});

test("COLOR-SWATCH-111 the custom property is the only inline style", async () => {
  await suite.mount(swatch('color="#ff0000"') + swatch('color="#00ff00"'));
  const lists = await suite.page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => [...el.style]));
  expect(lists).toEqual([[PROPERTY], [PROPERTY]]);
});

test("COLOR-SWATCH-111 the custom property is removed on destroy when unchanged", async () => {
  await useModel();
  await suite.mount('<span id="s"></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    const during = span.style.getPropertyValue("--ui-color-swatch-color");
    handle.destroy();
    return { during, after: span.style.getPropertyValue("--ui-color-swatch-color"), style: span.getAttribute("style") };
  });
  expect(result).toEqual({ during: "rgba(255, 0, 0, 1)", after: "", style: null });
});

test("COLOR-SWATCH-111 a host value for the custom property survives destroy", async () => {
  await useModel();
  await suite.mount('<span id="s"></span>');
  const result = await suite.page.evaluate(() => {
    const span = document.getElementById("s");
    const handle = window.__m.attachColorSwatch(span, { color: "#ff0000" });
    span.style.setProperty("--ui-color-swatch-color", "blue");
    handle.destroy();
    const kept = span.style.getPropertyValue("--ui-color-swatch-color");
    // The harness forbids unowned inline style at the end of a case.
    span.removeAttribute("style");
    return kept;
  });
  expect(result).toBe("blue");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-112 the paint part (amendment A-1)

test("COLOR-SWATCH-112 an HTML paint part leaves the swatch unready", async () => {
  await suite.mount(swatch('color="#ff0000"', '<span id="html" data-ui-part="paint"></span>'));
  await expect(first()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/must be an SVG element/)).toHaveLength(1);
  expect(await first().evaluate((el) => el.getAttributeNames().sort())).toEqual(["color", "data-ui-ready"]);
  await suite.page.locator("#html").evaluate((el) => el.remove());
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expectLabel(first(), "vibrant red");
});

test("COLOR-SWATCH-112 two paint parts leave the swatch unready until one is removed", async () => {
  await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect id="a" data-ui-part="paint" width="8" height="8"></rect><rect id="b" data-ui-part="paint" width="8" height="8"></rect></svg>'));
  await expect(first()).toHaveAttribute("data-ui-ready", "false");
  expect(await suite.consumeBrowserErrors(/at most one paint part/)).toHaveLength(1);
  expect(await first().evaluate((el) => el.getAttributeNames().sort())).toEqual(["color", "data-ui-ready"]);
  await suite.page.locator("#b").evaluate((el) => el.remove());
  await expect(first()).toHaveAttribute("data-ui-ready", "true");
  await expect(suite.page.locator("#a")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
});

test("COLOR-SWATCH-112 the paint fill follows the accepted colour", async () => {
  const paint = '<svg width="8" height="8"><rect data-ui-part="paint" width="8" height="8"></rect></svg>';
  await suite.mount(["#ff0000", "hsl(0, 100%, 50%)", "hsb(0, 100%, 100%)"].map((value) => swatch(`color="${value}"`, paint)).join(""));
  const rows = await suite.page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => [el.querySelector("rect").getAttribute("fill"), el.cssColor]));
  expect(rows[0]).toEqual(["rgba(255, 0, 0, 1)", "rgba(255, 0, 0, 1)"]);
  expect(rows[1]).toEqual(["hsla(0, 100%, 50%, 1)", "hsla(0, 100%, 50%, 1)"]);
  expect(rows[2]).toEqual(["hsla(0, 100%, 50%, 1)", "hsla(0, 100%, 50%, 1)"]);
});

test("COLOR-SWATCH-112 the original fill is restored", async () => {
  await suite.mount(swatch('color="#ff0000"', '<svg width="8" height="8"><rect id="r" data-ui-part="paint" fill="#123" width="8" height="8"></rect></svg>'));
  const page = suite.page;
  await expect(page.locator("#r")).toHaveAttribute("fill", "rgba(255, 0, 0, 1)");
  await first().evaluate((el) => { window.__held = el; el.remove(); });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__held; }));
  await expect(page.evaluate(() => window.__held.querySelector("#r").getAttribute("fill"))).resolves.toBe("#123");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-113 locale resolution

test("COLOR-SWATCH-113 a lang change on the root re-resolves the name", async () => {
  await suite.mount(swatch('lang="de" color="rgba(255, 0, 0, 0.5)"'));
  const percent = (locale) => suite.page.evaluate((l) => new Intl.NumberFormat(l, { style: "percent" }).format(0.5).replace(/\s+/g, " "), locale);
  await expectLabel(first(), `lebhaftes rot, zu ${await percent("de")} transparent`);
  await first().evaluate((el) => el.setAttribute("lang", "en"));
  await expectLabel(first(), "vibrant red, 50% transparent");
  await expect(first()).toHaveAttribute("aria-roledescription", "color swatch");
});

test("COLOR-SWATCH-113 an ancestor lang change is picked up by refresh", async () => {
  await suite.mount(`<div id="host" lang="en">${swatch('color="#ff0000"')}</div>`);
  await expectLabel(first(), "vibrant red");
  await suite.page.locator("#host").evaluate((el) => el.setAttribute("lang", "de"));
  // Documented limitation: only the root's own subtree is observed.
  await expect(first()).toHaveAttribute("aria-label", "vibrant red");
  await first().evaluate((el) => el.refresh());
  await expectLabel(first(), "lebhaftes rot");
  await expect(first()).toHaveAttribute("aria-roledescription", "Farbfeld");
});

test("COLOR-SWATCH-113 the document language is the fallback", async () => {
  const page = suite.page;
  await page.evaluate(() => document.documentElement.setAttribute("lang", "de"));
  suite.trackHostCleanup(() => page.evaluate(() => document.documentElement.setAttribute("lang", "en-GB")));
  await suite.mount(swatch('color="#ff0000"'));
  await expectLabel(first(), "lebhaftes rot");
});

// ---------------------------------------------------------------------------
// COLOR-SWATCH-114 generated ids

test("COLOR-SWATCH-114 generated ids are unique and removed on destroy", async () => {
  await suite.mount(`<span id="c">C</span>${swatch('color="#ff0000" aria-labelledby="c"')}${swatch('color="#00ff00" aria-labelledby="c"')}`);
  const page = suite.page;
  const ids = await page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => el.id));
  expect(ids[0]).toMatch(GENERATED);
  expect(ids[1]).toMatch(GENERATED);
  expect(ids[0]).not.toBe(ids[1]);
  await page.locator("ui-color-swatch").first().evaluate((el) => { window.__held = el; el.remove(); });
  suite.trackHostCleanup(() => page.evaluate(() => { delete window.__held; }));
  expect(await page.evaluate(() => window.__held.getAttribute("id"))).toBeNull();
});

test("COLOR-SWATCH-114 generated ids avoid existing ids in their own document", async () => {
  await useModel();
  await suite.mount('<iframe id="frame" srcdoc="&lt;!doctype html&gt;&lt;html&gt;&lt;body&gt;&lt;span id=&quot;ui-color-swatch-1&quot;&gt;&lt;/span&gt;&lt;span id=&quot;cap&quot;&gt;Cap&lt;/span&gt;&lt;span aria-labelledby=&quot;cap&quot;&gt;&lt;/span&gt;&lt;/body&gt;&lt;/html&gt;"></iframe>');
  const page = suite.page;
  await page.evaluate(() => new Promise((resolve) => {
    const frame = document.getElementById("frame");
    const ready = () => frame.contentDocument?.querySelector("[aria-labelledby]");
    if (ready()) resolve();
    else frame.addEventListener("load", () => resolve(), { once: true });
  }));
  const result = await page.evaluate(() => {
    const doc = document.getElementById("frame").contentDocument;
    const target = doc.querySelector("[aria-labelledby]");
    const handle = window.__m.attachColorSwatch(target, { color: "#ff0000" });
    const generated = target.id;
    const labelledby = target.getAttribute("aria-labelledby");
    handle.destroy();
    return { generated, labelledby, after: target.getAttribute("id"), restored: target.getAttribute("aria-labelledby") };
  });
  // "-1" is taken in that document, so the counter moves past it.
  expect(result.generated).toBe("ui-color-swatch-2");
  expect(result.labelledby).toBe("ui-color-swatch-2 cap");
  expect(result.after).toBeNull();
  expect(result.restored).toBe("cap");
});

test("COLOR-SWATCH-114 no id is generated when none is needed", async () => {
  await suite.mount(swatch('color="#ff0000" aria-label="Host"') + swatch('color="#00ff00"'));
  const ids = await suite.page.locator("ui-color-swatch").evaluateAll((all) => all.map((el) => el.getAttribute("id")));
  expect(ids).toEqual([null, null]);
});
