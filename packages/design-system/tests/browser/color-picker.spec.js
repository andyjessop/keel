// Colour picker family: ui-color-picker and attachColorPicker.
// Requirement IDs and cases follow docs/implementation/contracts/color-picker.md.
// Every case title starts with its requirement ID. Children are the real colour
// elements; edits use the keyboard on their native inputs, so no pointer press is needed.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-picker.js",
  tags: ["ui-color-picker"],
  // The composed editors write their own functional geometry. Each rule is the union of the
  // child family's declaration (color-area, color-slider, color-wheel, color-swatch specs).
  styleOwnership: [
    { selector: '[data-ui-part="area"]', properties: ["position", "touch-action"] },
    { selector: '[data-ui-part="track"]', properties: ["position", "touch-action"] },
    {
      selector: '[data-ui-part="thumb"]',
      properties: ["position", "left", "top", "transform", "touch-action", "--ui-color-area-preview", "--ui-color-slider-preview", "--ui-color-wheel-preview"],
    },
    { selector: '[data-ui-root="color-wheel"]', properties: ["position"] },
    { selector: '[data-ui-root="color-swatch"]', properties: ["--ui-color-swatch-color"] },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;

// Editors the picker synchronises, keyed by the id their markup gives them.
const EDITOR_IDS = ["a", "s", "w", "f", "sp", "sw"];

const CHILD = {
  a: `<ui-color-area id="a" color-space="hsl" x-channel="saturation" y-channel="lightness" aria-label="Colour area"><div data-ui-part="area"><svg width="200" height="200" aria-hidden="true"></svg><input type="range" data-ui-part="x-input"><input type="range" data-ui-part="y-input"><span data-ui-part="thumb"></span></div></ui-color-area>`,
  s: `<ui-color-slider id="s" default-value="#336699" color-space="hsl" channel="hue"><label data-ui-part="label" for="s-t">Hue</label><output data-ui-part="output"></output><div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg><input type="range" data-ui-part="thumb" id="s-t"></div></ui-color-slider>`,
  w: `<ui-color-wheel id="w" outer-radius="100" inner-radius="60" aria-label="Hue"><svg data-ui-part="track" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="80"></circle></svg><input type="range" data-ui-part="input" aria-label="Hue"><span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span></ui-color-wheel>`,
  f: `<ui-color-field id="f"><label for="f-i" data-ui-part="label">Hex</label><input id="f-i" name="hex" data-ui-part="input"><span data-ui-part="status"></span><span data-ui-part="error" hidden></span></ui-color-field>`,
  sp: `<ui-color-swatch-picker id="sp" aria-label="Swatches"><div data-ui-part="item" data-color="#336699">A</div><div data-ui-part="item" data-color="#cc8844">B</div></ui-color-swatch-picker>`,
  sw: `<ui-color-swatch id="sw" color="#336699"></ui-color-swatch>`,
};

// The keyboard target that changes each editor by one step.
const EDIT = {
  a: '#a [data-ui-part="x-input"]',
  s: '#s [data-ui-part="thumb"]',
  w: '#w [data-ui-part="input"]',
};

/** Picker markup with the given editors. `attrs` is raw attribute text for the picker element. */
function pickerMarkup({ attrs = "", editors = EDITOR_IDS, id = "p" } = {}) {
  return `<ui-color-picker id="${id}" ${attrs}>${editors.map((key) => CHILD[key]).join("")}</ui-color-picker>`;
}

/** Load the child element modules into the page. The picker module alone does not define them. */
async function loadEditors() {
  await page().evaluate(() =>
    Promise.all([
      import("/build/elements/color-area.js"),
      import("/build/elements/color-slider.js"),
      import("/build/elements/color-wheel.js"),
      import("/build/elements/color-field.js"),
      import("/build/elements/color-swatch-picker.js"),
      import("/build/elements/color-swatch.js"),
    ]),
  );
}

/** Let pending MutationObserver callbacks run. Microtasks only; no timers. */
function flush() {
  return page().evaluate(async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  });
}

/** The hex value every editor and the picker currently hold. */
function readHex() {
  return page().evaluate((ids) => {
    const hexOf = (colour) => (colour ? colour.toString("hex").toLowerCase() : null);
    const out = { picker: hexOf(document.getElementById("p").value) };
    for (const id of ids) {
      const el = document.getElementById(id);
      // A removed editor is no longer in the picker: report it as absent, not as an error.
      out[id] = el ? hexOf(id === "sw" ? el.color : el.value) : "absent";
    }
    return out;
  }, EDITOR_IDS);
}

/** The alpha channel the picker and each editor hold. */
function readAlpha() {
  return page().evaluate((ids) => {
    const alphaOf = (colour) => (colour ? colour.getChannelValue("alpha") : null);
    const out = { picker: alphaOf(document.getElementById("p").value) };
    for (const id of ids) {
      const el = document.getElementById(id);
      out[id] = alphaOf(id === "sw" ? el.color : el.value);
    }
    return out;
  }, EDITOR_IDS);
}

/** Log the picker's own events. Child events never reach here, because the picker stops them. */
function watch(id = "p") {
  return page().evaluate((id) => {
    const el = document.getElementById(id);
    window.__events = [];
    window.__refuse = false;
    for (const name of ["ui-value-request", "ui-value-change"]) {
      el.addEventListener(name, (event) => {
        const value = event.detail?.value ? event.detail.value.toString("hex").toLowerCase() : null;
        window.__events.push({ type: name, reason: event.detail?.reason, value });
        if (name === "ui-value-request" && window.__refuse) event.preventDefault();
      });
    }
  }, id);
}

const events = () => page().evaluate(() => window.__events.slice());
const eventCount = async (type) => (await events()).filter((entry) => entry.type === type).length;

function edit(editor) {
  return page().locator(EDIT[editor]).press("ArrowRight");
}

const EVERY_EDITOR = Object.fromEntries(["picker", ...EDITOR_IDS].map((id) => [id, "#336699"]));

// --- COLOR-PICKER-001: one accepted colour reaches every registered editor ----------------------

for (const editor of ["a", "s", "w"]) {
  test(`COLOR-PICKER-001 editing the ${editor === "a" ? "area" : editor === "s" ? "slider" : "wheel"} moves every other editor and the picker to one colour`, async () => {
    await loadEditors();
    await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
    await watch();
    expect(await readHex()).toEqual(EVERY_EDITOR);
    await edit(editor);
    await flush();
    const after = await readHex();
    expect(after.picker).not.toBe("#336699");
    for (const id of EDITOR_IDS) {
      expect(after[id], `${id} follows the picker`).toBe(after.picker);
    }
  });
}

test("COLOR-PICKER-001 typing a colour in the field moves every other editor to it", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await page().locator(`#f [data-ui-part="input"]`).fill("#ff0000");
  await page().locator(`#f [data-ui-part="input"]`).press("Enter");
  await flush();
  expect(await readHex()).toEqual(Object.fromEntries(EDITOR_IDS.map((id) => [id, "#ff0000"]).concat([["picker", "#ff0000"]])));
});

// --- COLOR-PICKER-002: one user action produces one request and one change ----------------------

test("COLOR-PICKER-002 one keystroke sends one request and one change, and no echo follows", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await edit("a");
  await flush();
  await flush();
  expect(await eventCount("ui-value-request")).toBe(1);
  expect(await eventCount("ui-value-change")).toBe(1);
  await edit("s");
  await flush();
  expect(await eventCount("ui-value-request")).toBe(2);
  expect(await eventCount("ui-value-change")).toBe(2);
});

test("COLOR-PICKER-002 a child's request is seen only as the picker's own request, never as the child's", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await edit("w");
  await flush();
  const seen = await events();
  expect(seen.map((entry) => entry.type)).toEqual(["ui-value-request", "ui-value-change"]);
});

// --- COLOR-PICKER-003: a refused controlled request leaves every editor on the accepted colour ----

test("COLOR-PICKER-003 a refused request keeps every editor on the accepted colour, then a later request is accepted only by the host", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'value="#336699"' }));
  await watch();
  await page().evaluate(() => {
    window.__refuse = true;
  });
  await edit("a");
  await flush();
  expect(await readHex()).toEqual(EVERY_EDITOR);
  expect(await eventCount("ui-value-change")).toBe(0);

  await page().evaluate(() => {
    window.__refuse = false;
  });
  await edit("a");
  await flush();
  // Controlled: the request is accepted, but the picker waits for the host to write `value`.
  expect(await eventCount("ui-value-request")).toBe(2);
  expect(await eventCount("ui-value-change")).toBe(0);
  expect(await readHex()).toEqual(EVERY_EDITOR);

  await page().evaluate(() => document.getElementById("p").setAttribute("value", "#ff0000"));
  await flush();
  expect(await readHex()).toEqual(Object.fromEntries(EDITOR_IDS.map((id) => [id, "#ff0000"]).concat([["picker", "#ff0000"]])));
  expect(await eventCount("ui-value-change")).toBe(0);
});

// --- COLOR-PICKER-004: converting space keeps the alpha and the other channels --------------------

test("COLOR-PICKER-004 an alpha colour keeps its alpha in every editor when one editor converts its space and changes", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="hsla(200, 50%, 40%, 0.5)"' }));
  await watch();
  const before = await readAlpha();
  expect(before).toEqual(Object.fromEntries(["picker", ...EDITOR_IDS].map((id) => [id, 0.5])));
  await edit("a");
  await flush();
  const after = await readAlpha();
  expect(after).toEqual(Object.fromEntries(["picker", ...EDITOR_IDS].map((id) => [id, 0.5])));
});

// --- COLOR-PICKER-005: adding, removing and reconnecting editors during notifications -----------

test("COLOR-PICKER-005 a removed editor keeps its last colour, and reinserting it brings it back into step", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  // Keep a reference: the removed editor is no longer inside the picker, so the page reads it from here.
  await page().evaluate(() => {
    window.__field = document.getElementById("f");
    window.__field.remove();
  });
  await edit("a");
  await flush();
  const away = await readHex();
  expect(away.picker).not.toBe("#336699");
  // A detached editor has no live colour; the colour the picker last wrote is its options value.
  expect(await page().evaluate(() => window.__field.options.value.toString("hex").toLowerCase())).toBe("#336699");
  await page().evaluate(() => document.getElementById("p").append(window.__field));
  await flush();
  expect((await readHex()).f).toBe(away.picker);
});

test("COLOR-PICKER-005 removing an editor during a change notification does not stop the other editors", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await page().evaluate(() => {
    const p = document.getElementById("p");
    let done = false;
    p.addEventListener("ui-value-change", () => {
      if (done) return;
      done = true;
      document.getElementById("w").remove();
    });
  });
  await page().evaluate(() => {
    window.__wheel = document.getElementById("w");
  });
  await edit("a");
  await flush();
  const first = await readHex();
  expect(first.w).toBe("absent");
  expect(await page().evaluate(() => window.__wheel.options.value.toString("hex").toLowerCase())).toBe(first.picker);
  await edit("s");
  await flush();
  const second = await readHex();
  expect(second.picker).not.toBe(first.picker);
  expect(await page().evaluate(() => window.__wheel.options.value.toString("hex").toLowerCase()), "the removed wheel keeps the colour it had when it was removed").toBe(first.picker);
  expect(second.a).toBe(second.picker);
  expect(second.s).toBe(second.picker);
});

test("COLOR-PICKER-005 an uncontrolled editor added after attachment is brought into step", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await page().evaluate(() => {
    const p = document.getElementById("p");
    p.insertAdjacentHTML(
      "beforeend",
      '<ui-color-slider id="s2" default-value="#112233" color-space="rgb" channel="red"><label data-ui-part="label" for="s2-t">Red</label><output data-ui-part="output"></output><div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg><input type="range" data-ui-part="thumb" id="s2-t"></div></ui-color-slider>',
    );
  });
  await flush();
  const added = await page().evaluate(() => document.getElementById("s2").value.toString("hex").toLowerCase());
  expect(added).toBe("#336699");
});

// --- COLOR-PICKER-006: an optional popup around the owner does not change the colour -----------

test("COLOR-PICKER-006 opening and closing a surrounding dialog leaves the colour and the events unchanged", async () => {
  await loadEditors();
  await suite.mount(`<dialog id="d">${pickerMarkup({ attrs: 'default-value="#336699"' })}</dialog>`);
  await watch();
  const hexOf = async () => (await readHex()).picker;
  await page().evaluate(() => document.getElementById("d").showModal());
  expect(await hexOf()).toBe("#336699");
  await page().evaluate(() => document.getElementById("d").close());
  expect(await hexOf()).toBe("#336699");
  await page().evaluate(() => document.getElementById("d").showModal());
  await flush();
  expect(await readHex()).toEqual(EVERY_EDITOR);
  expect(await events()).toEqual([]);
});

// --- COLOR-PICKER-007: the same owner works without the picker element --------------------------

test("COLOR-PICKER-007 attachColorPicker on a plain element synchronises its editors and releases its marker", async () => {
  await loadEditors();
  await suite.mount(`<div id="direct">${EDITOR_IDS.map((key) => CHILD[key]).join("")}</div>`);
  const result = await page().evaluate(async () => {
    const { attachColorPicker } = await import("/build/behaviours/color-picker.js");
    const root = document.getElementById("direct");
    const handle = attachColorPicker(root, { defaultValue: "#336699" });
    const during = root.getAttribute("data-ui-root");
    const hexes = Object.fromEntries(
      ["a", "s", "w", "f", "sp"].map((id) => [id, document.getElementById(id).value.toString("hex").toLowerCase()]),
    );
    handle.destroy();
    return { during, hexes, after: root.hasAttribute("data-ui-root"), held: document.getElementById("a").value.toString("hex").toLowerCase() };
  });
  expect(result.during).toBe("color-picker");
  expect(result.hexes).toEqual({ a: "#336699", s: "#336699", w: "#336699", f: "#336699", sp: "#336699" });
  expect(result.after).toBe(false);
  expect(result.held).toBe("#336699");
});

// --- COLOR-PICKER-008: complete markup initialises with readiness, names and no extra role ------

test("COLOR-PICKER-008 complete markup is ready, keeps its names, and the picker adds no role", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  const state = await page().evaluate(() => {
    const ready = (id) => document.getElementById(id).getAttribute("data-ui-ready");
    return {
      picker: ready("p"),
      area: ready("a"),
      slider: ready("s"),
      wheel: ready("w"),
      field: ready("f"),
      swatchPicker: ready("sp"),
      swatch: ready("sw"),
      pickerRole: document.getElementById("p").getAttribute("role"),
      areaLabel: document.getElementById("a").getAttribute("aria-label"),
    };
  });
  // The area appends its colour name to the host label (its own naming rule), so the host text is a prefix.
  expect(state.areaLabel.startsWith("Colour area")).toBe(true);
  expect({ ...state, areaLabel: null }).toEqual({
    picker: "true",
    area: "true",
    slider: "true",
    wheel: "true",
    field: "true",
    swatchPicker: "true",
    swatch: "true",
    pickerRole: null,
    areaLabel: null,
  });
});

// --- COLOR-PICKER-009: options replacement follows the snapshot rules --------------------------

test("COLOR-PICKER-009 replacing an uncontrolled snapshot keeps the accepted colour and emits nothing", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await page().evaluate(() => {
    document.getElementById("p").options = { defaultValue: "#cc8844" };
  });
  await flush();
  expect((await readHex()).picker).toBe("#336699");
  expect(await events()).toEqual([]);
});

test("COLOR-PICKER-009 a snapshot that switches a controlled picker to uncontrolled is refused and leaves it unchanged", async () => {
  await loadEditors();
  // The colour comes from the options snapshot (not an attribute), so a snapshot without it is a switch.
  await suite.mount(pickerMarkup(), (fixture) => fixture.evaluate((root) => {
    root.querySelector("#p").options = { value: "#336699" };
  }));
  const name = await page().evaluate(() => {
    try {
      document.getElementById("p").options = {};
      return "accepted";
    } catch (error) {
      return error.name;
    }
  });
  expect(name).toBe("TypeError");
  expect((await readHex()).picker).toBe("#336699");
});

// --- COLOR-PICKER-010: a controlled value is refused, accepted and replaced consistently ---------

test("COLOR-PICKER-010 the options channel rejects, accepts and then replaces a controlled value without a user request", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'value="#336699"' }));
  await watch();
  await page().evaluate(() => {
    window.__refuse = true;
  });
  await edit("s");
  await flush();
  expect(await readHex()).toEqual(EVERY_EDITOR);
  await page().evaluate(() => {
    window.__refuse = false;
  });
  await page().evaluate(() => {
    document.getElementById("p").options = { value: "#cc8844" };
  });
  await flush();
  expect(await readHex()).toEqual(Object.fromEntries(EDITOR_IDS.map((id) => [id, "#cc8844"]).concat([["picker", "#cc8844"]])));
  expect(await eventCount("ui-value-request")).toBe(1);
  expect(await eventCount("ui-value-change")).toBe(0);
});

// --- COLOR-PICKER-011: disconnect during interaction leaves no stale listener behind -----------

test("COLOR-PICKER-011 after disconnect and reconnect, one edit sends exactly one request", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await watch();
  await page().evaluate(() => {
    const p = document.getElementById("p");
    p.remove();
    document.getElementById("fixture").appendChild(p);
  });
  await flush();
  await edit("a");
  await flush();
  expect(await eventCount("ui-value-request")).toBe(1);
  expect(await eventCount("ui-value-change")).toBe(1);
  expect((await readHex()).picker).not.toBe("#336699");
});

// --- COLOR-PICKER-012: independent instances and nested composition -----------------------------

test("COLOR-PICKER-012 two pickers keep their colours and events separate", async () => {
  await loadEditors();
  await suite.mount(
    `<ui-color-picker id="p1" default-value="#336699">${CHILD.a.replace('id="a"', 'id="a1"')}</ui-color-picker>` +
      `<ui-color-picker id="p2" default-value="#cc8844">${CHILD.s.replace('id="s"', 'id="s2x"').replace('for="s-t"', 'for="s2x-t"').replace('id="s-t"', 'id="s2x-t"')}</ui-color-picker>`,
  );
  await page().evaluate(() => {
    window.__first = [];
    document.getElementById("p1").addEventListener("ui-value-change", (e) => window.__first.push(e.detail.value.toString("hex").toLowerCase()));
  });
  await page().locator('#a1 [data-ui-part="x-input"]').press("ArrowRight");
  await flush();
  const hexes = await page().evaluate(() => ({
    p1: document.getElementById("p1").value.toString("hex").toLowerCase(),
    p2: document.getElementById("p2").value.toString("hex").toLowerCase(),
    a1: document.getElementById("a1").value.toString("hex").toLowerCase(),
    s2x: document.getElementById("s2x").value.toString("hex").toLowerCase(),
    changesOnP1: window.__first.length,
  }));
  expect(hexes.p2).toBe("#cc8844");
  expect(hexes.s2x).toBe("#cc8844");
  expect(hexes.p1).not.toBe("#336699");
  expect(hexes.a1).toBe(hexes.p1);
  expect(hexes.changesOnP1).toBe(1);
});

test("COLOR-PICKER-012 an inner picker's editor does not move an outer picker's editor", async () => {
  await loadEditors();
  await suite.mount(
    `<ui-color-picker id="outer" default-value="#336699">` +
      `<ui-color-slider id="os" color-space="hsl" channel="hue"><label data-ui-part="label" for="os-t">Hue</label><output data-ui-part="output"></output><div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg><input type="range" data-ui-part="thumb" id="os-t"></div></ui-color-slider>` +
      `<ui-color-picker id="inner" default-value="#cc8844">${CHILD.a.replace('id="a"', 'id="ia"')}</ui-color-picker>` +
      `</ui-color-picker>`,
  );
  await page().locator('#ia [data-ui-part="x-input"]').press("ArrowRight");
  await flush();
  const hexes = await page().evaluate(() => ({
    outer: document.getElementById("outer").value.toString("hex").toLowerCase(),
    inner: document.getElementById("inner").value.toString("hex").toLowerCase(),
    os: document.getElementById("os").value.toString("hex").toLowerCase(),
  }));
  expect(hexes.outer).toBe("#336699");
  expect(hexes.os).toBe("#336699");
  expect(hexes.inner).not.toBe("#cc8844");
});

test("COLOR-PICKER-012 removing a picker restores only the attribute it still owns", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  const kept = await page().evaluate(() => {
    const p = document.getElementById("p");
    p.setAttribute("data-ui-root", "host");
    p.remove();
    document.getElementById("fixture").appendChild(p);
    return p.getAttribute("data-ui-root");
  });
  expect(kept).toBe("color-picker");
});

// --- COLOR-PICKER-013: repeated and reordered runs return to the release baseline --------------

test("COLOR-PICKER-013 the composition runs in both orders twice on one page without state from an earlier run", async () => {
  await loadEditors();
  const orders = [
    ["a", "s"],
    ["s", "a"],
    ["a", "s"],
  ];
  for (const order of orders) {
    await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"', editors: EDITOR_IDS }));
    await watch();
    for (const editor of order) {
      await edit(editor);
      await flush();
    }
    const hexes = await readHex();
    for (const id of EDITOR_IDS) expect(hexes[id], `${id} after ${order.join(" then ")}`).toBe(hexes.picker);
    await suite.unmount();
  }
});

test("COLOR-PICKER-013 a second composition on the page starts from its own default colour", async () => {
  await loadEditors();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#336699"' }));
  await edit("a");
  await flush();
  await suite.unmount();
  await suite.mount(pickerMarkup({ attrs: 'default-value="#cc8844"' }));
  expect((await readHex()).picker).toBe("#cc8844");
});
