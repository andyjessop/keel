// ColorSwatchPicker family suite (contract `color-swatch-picker`, revision 0).
// Cases COLOR-SWATCH-PICKER-001 to 013; every title starts with its requirement ID.
// The picker is the root of a listbox: keyboard, pointer and typeahead cases prove
// the listbox behaviour the picker relies on, through trusted input.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/color-swatch-picker.js",
  tags: ["ui-color-swatch-picker"],
  // The picker writes no inline style. Its nested swatch writes none either.
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const ROOT = "#fixture ui-color-swatch-picker";
const ITEMS = `${ROOT} [data-ui-part="item"]`;
const SIX = ["#336699", "#cc8844", "#33cc66", "#663399", "#ee4444", "#999999"];

const item = (hex, attributes = "", inner = hex) => `<div data-ui-part="item" data-color="${hex}" ${attributes}>${inner}</div>`;
const picker = (attributes, items) => `<ui-color-swatch-picker ${attributes}>${items}</ui-color-swatch-picker>`;
const stackOf = (colours) => picker('aria-label="Brand colour" layout="stack"', colours.map((hex) => item(hex)).join(""));
const sixItems = () => SIX.map((hex) => item(hex)).join("");

/**
 * Install the page-side kit for one case: the colour model, and a log of the
 * picker's two public events. `window.__refuse` makes the log cancel requests.
 */
async function installKit() {
  const page = suite.page;
  await page.evaluate(async () => {
    window.__m = await import("/build/behaviours/color-swatch.js");
    window.__log = [];
    window.__refuse = false;
    window.__record = (event) => {
      window.__log.push({
        type: event.type,
        value: event.detail?.value?.toString?.("hexa").toLowerCase() ?? null,
        reason: event.detail?.reason ?? null,
      });
      if (event.type === "ui-value-request" && window.__refuse) event.preventDefault();
    };
    document.addEventListener("ui-value-request", window.__record, true);
    document.addEventListener("ui-value-change", window.__record, true);
  });
  suite.trackHostCleanup(() =>
    page.evaluate(() => {
      document.removeEventListener("ui-value-request", window.__record, true);
      document.removeEventListener("ui-value-change", window.__record, true);
      for (const name of ["__record", "__log", "__refuse", "__m", "__held", "__sw"]) delete window[name];
    }),
  );
}

/** What the picker shows and accepts, read from the first picker in the fixture. */
function snapshot() {
  return suite.page.evaluate((selector) => {
    const root = document.querySelector(selector);
    return {
      value: root?.value?.toString("hexa").toLowerCase() ?? null,
      selected: [...(root?.querySelectorAll('[data-ui-part="item"][aria-selected="true"]') ?? [])].map((el) => el.getAttribute("data-ui-key").toLowerCase()),
      active: document.activeElement?.getAttribute("data-ui-key")?.toLowerCase() ?? null,
      ready: root?.getAttribute("data-ui-ready") ?? null,
    };
  }, ROOT);
}

/** The events logged since the last call. */
function events() {
  return suite.page.evaluate(() => window.__log.splice(0));
}

/** Let queued mutation observers and the element's refresh run. */
async function flush() {
  await suite.page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

async function focusFirstItem() {
  await suite.page.locator(ITEMS).first().focus();
}

async function press(key) {
  await suite.page.keyboard.press(key);
}

// ---------------------------------------------------------------------------
// 001 layout, keyboard, pointer and typeahead
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-001 grid layout: ArrowDown moves to the item in the same column of the next row, by measured position", async () => {
  await installKit();
  // Inline items in a width-limited table cell wrap into rows, as the listbox spec does for its grid.
  let shape = null;
  for (const width of [80, 100, 120, 60, 140, 160]) {
    // Equal-width unbroken labels, as the listbox grid uses: no break inside an item, so the rows stay aligned.
    const cells = SIX.map((hex, index) => `<span data-ui-part="item" data-color="${hex}">C${String(index).padStart(2, "0")}</span>`).join("\n");
    await suite.mount(`<table><tr><td width="${width}"><ui-color-swatch-picker aria-label="Grid">${cells}</ui-color-swatch-picker></td></tr></table>`);
    shape = await suite.page.evaluate((selector) => {
      const items = [...document.querySelectorAll(`${selector} [data-ui-part="item"]`)];
      return {
        columns: new Set(items.map((el) => el.getBoundingClientRect().left)).size,
        rows: new Set(items.map((el) => el.getBoundingClientRect().top)).size,
      };
    }, ROOT);
    if (shape.columns >= 3 && shape.rows >= 2) break;
  }
  expect(shape.columns >= 3 && shape.rows >= 2, "the grid fixture needs at least three columns and two rows").toBe(true);
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-layout")).toBe("grid");
  // The listbox moves down to the item with the same left edge in the next row (no wrap); pick a start that has one.
  const plan = await suite.page.evaluate((selector) => {
    const items = [...document.querySelectorAll(`${selector} [data-ui-part="item"]`)];
    const rect = (el) => el.getBoundingClientRect();
    for (let index = 0; index < items.length; index++) {
      const from = rect(items[index]);
      const target = items.find((el) => Math.round(rect(el).left) === Math.round(from.left) && rect(el).top > from.top);
      if (target) return { start: index, target: target.getAttribute("data-ui-key").toLowerCase(), startKey: items[index].getAttribute("data-ui-key").toLowerCase() };
    }
    return null;
  }, ROOT);
  expect(plan, "the grid fixture needs an item with another item directly below it").not.toBeNull();
  await suite.page.locator(ITEMS).nth(plan.start).focus();
  await press("ArrowDown");
  expect((await snapshot()).active).toBe(plan.target);
  expect(plan.target).not.toBe(plan.startKey);
});

test("COLOR-SWATCH-PICKER-001 grid layout: ArrowRight moves to the next item along the row", async () => {
  await installKit();
  const cells = SIX.map((hex, index) => `<span data-ui-part="item" data-color="${hex}">C${String(index).padStart(2, "0")}</span>`).join("\n");
  await suite.mount(`<table><tr><td width="160"><ui-color-swatch-picker aria-label="Grid">${cells}</ui-color-swatch-picker></td></tr></table>`);
  await focusFirstItem();
  await press("ArrowRight");
  expect((await snapshot()).active).toBe("#cc8844ff");
});

test("COLOR-SWATCH-PICKER-001 stack layout: ArrowDown moves item by item and ArrowRight does not move", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-layout")).toBe("stack");
  await focusFirstItem();
  await press("ArrowRight");
  expect((await snapshot()).active).toBe("#336699ff");
  await press("ArrowDown");
  expect((await snapshot()).active).toBe("#cc8844ff");
  await press("ArrowDown");
  expect((await snapshot()).active).toBe("#33cc66ff");
});

test("COLOR-SWATCH-PICKER-001 disabled items are skipped by ArrowDown", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" layout="stack"', [item("#336699"), item("#cc8844", 'aria-disabled="true"'), item("#33cc66")].join("")));
  await focusFirstItem();
  await press("ArrowDown");
  expect((await snapshot()).active).toBe("#33cc66ff");
});

test("COLOR-SWATCH-PICKER-001 a pointer press selects the pressed item", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(2));
  const state = await snapshot();
  expect(state.value).toBe("#33cc66ff");
  expect(state.selected).toEqual(["#33cc66ff"]);
});

test("COLOR-SWATCH-PICKER-001 typeahead moves focus to the first item whose name starts with the typed letter", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  const letter = (await suite.page.locator(ITEMS).nth(3).getAttribute("data-ui-text"))[0].toLowerCase();
  // The listbox searches on from the focused item (item 0) and wraps, so the match is the first one after it.
  const expected = await suite.page.evaluate((wanted) => {
    const items = [...document.querySelectorAll("#fixture ui-color-swatch-picker [data-ui-part='item']")];
    const ordered = [...items.slice(1), items[0]];
    return ordered.find((el) => (el.getAttribute("data-ui-text") ?? "").toLowerCase().startsWith(wanted))?.getAttribute("data-ui-key").toLowerCase();
  }, letter);
  await focusFirstItem();
  await press(letter);
  expect((await snapshot()).active).toBe(expected);
});

// ---------------------------------------------------------------------------
// 002 nonempty single selection
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-002 pressing the selected item again does not deselect it and logs nothing", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#cc8844"', sixItems()));
  expect((await snapshot()).selected).toEqual(["#cc8844ff"]);
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(1));
  const after = await snapshot();
  expect(after.value).toBe("#cc8844ff");
  expect(after.selected).toEqual(["#cc8844ff"]);
  expect(await events()).toEqual([]);
});

test("COLOR-SWATCH-PICKER-002 Escape on the selected item keeps the colour selected", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#cc8844"', sixItems()));
  await suite.page.locator(ITEMS).nth(1).focus();
  await press("Escape");
  const state = await snapshot();
  expect(state.value).toBe("#cc8844ff");
  expect(state.selected).toEqual(["#cc8844ff"]);
  expect(await events()).toEqual([]);
});

// ---------------------------------------------------------------------------
// 003 identity by normalised colour
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-003 equivalent hex spellings are duplicates: the attachment reports it and stays unready", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour"', item("#fff") + item("#ffffff")));
  const errors = await suite.consumeBrowserErrors(/share the colour/);
  expect(errors).toHaveLength(1);
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-ready")).toBe("false");
});

test("COLOR-SWATCH-PICKER-003 an rgb string and a hex string for the same colour are duplicates", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour"', item("#336699") + item("rgb(51, 102, 153)")));
  const errors = await suite.consumeBrowserErrors(/share the colour/);
  expect(errors).toHaveLength(1);
});

test("COLOR-SWATCH-PICKER-003 the same colour with a different alpha is a distinct item", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour"', item("#33669980") + item("#336699")));
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-ready")).toBe("true");
  const keys = await suite.page.locator(ITEMS).evaluateAll((items) => items.map((el) => el.getAttribute("data-ui-key").toLowerCase()));
  expect(keys).toEqual(["#33669980", "#336699ff"]);
});

test("COLOR-SWATCH-PICKER-003 an unsupported colour string in an item is rejected and reported", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour"', item("not-a-colour")));
  const errors = await suite.consumeBrowserErrors(/is not a supported colour/);
  expect(errors).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// 004 external controlled change without focus movement
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-004 an external value change selects the new item and keeps the focused item", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#336699"', sixItems()));
  await suite.page.locator(ITEMS).nth(2).focus();
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").options = { value: "#cc8844" };
  });
  await flush();
  const state = await snapshot();
  expect(state.value).toBe("#cc8844ff");
  expect(state.selected).toEqual(["#cc8844ff"]);
  expect(state.active).toBe("#33cc66ff");
  expect(await events()).toEqual([]);
});

// ---------------------------------------------------------------------------
// 005 removed, unavailable and inserted items
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-005 removing the selected item keeps the accepted colour and selects nothing", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#cc8844"', sixItems()));
  await suite.page.evaluate(() => {
    document.querySelector('#fixture ui-color-swatch-picker [data-color="#cc8844"]').remove();
  });
  await flush();
  const state = await snapshot();
  expect(state.value).toBe("#cc8844ff");
  expect(state.selected).toEqual([]);
  expect(await events()).toEqual([]);
});

test("COLOR-SWATCH-PICKER-005 a value with no matching item is accepted and selects nothing", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#010203"', sixItems()));
  const state = await snapshot();
  expect(state.value).toBe("#010203ff");
  expect(state.selected).toEqual([]);
});

test("COLOR-SWATCH-PICKER-005 an item inserted later with the accepted colour becomes selected", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#010203"', sixItems()));
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").insertAdjacentHTML("beforeend", '<div data-ui-part="item" data-color="#010203"></div>');
  });
  await flush();
  const state = await snapshot();
  expect(state.value).toBe("#010203ff");
  expect(state.selected).toEqual(["#010203ff"]);
});

// ---------------------------------------------------------------------------
// 006 names and decorative swatches
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-006 the root is named Color swatches and each item by its colour model name", async () => {
  await installKit();
  await suite.mount(picker("", sixItems()));
  const result = await suite.page.evaluate((selector) => {
    const hexes = ["#336699", "#cc8844", "#33cc66", "#663399", "#ee4444", "#999999"];
    const items = [...document.querySelectorAll(`${selector} [data-ui-part="item"]`)];
    return {
      root: document.querySelector(selector).getAttribute("aria-label"),
      items: items.map((el, index) => {
        const colour = window.__m.parseColor(hexes[index]);
        return {
          label: el.getAttribute("aria-label"),
          text: el.getAttribute("data-ui-text"),
          expectedLabel: window.__m.getAccessibleColorName(colour, "en-US"),
          expectedText: colour.getColorName("en-US"),
        };
      }),
    };
  }, ROOT);
  expect(result.root).toBe("Color swatches");
  for (const entry of result.items) {
    expect(entry.label).toBe(entry.expectedLabel);
    expect(entry.text).toBe(entry.expectedText);
  }
});

test("COLOR-SWATCH-PICKER-006 a host item label is kept and a decorative nested swatch does not change the item name", async () => {
  await installKit();
  await suite.mount(
    picker(
      'aria-label="Brand colour"',
      item("#336699", 'aria-label="Brand blue"', '<ui-color-swatch aria-hidden="true"></ui-color-swatch>') + item("#cc8844"),
    ),
  );
  const labels = await suite.page.locator(ITEMS).evaluateAll((items) => items.map((el) => el.getAttribute("aria-label")));
  const modelName = await suite.page.evaluate(() => window.__m.getAccessibleColorName(window.__m.parseColor("#cc8844"), "en-US"));
  expect(labels[0]).toBe("Brand blue");
  expect(labels[1]).toBe(modelName);
  expect(await suite.page.locator(`${ROOT} ui-color-swatch`).getAttribute("color")).toBe("#336699");
});

// ---------------------------------------------------------------------------
// 007 refusal and stale registrations
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-007 a refused request leaves the controlled selection unchanged", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#336699"', sixItems()));
  await suite.page.evaluate(() => { window.__refuse = true; });
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(4));
  const state = await snapshot();
  expect(state.value).toBe("#336699ff");
  expect(state.selected).toEqual(["#336699ff"]);
  expect((await events()).map((entry) => entry.type)).toEqual(["ui-value-request"]);
});

test("COLOR-SWATCH-PICKER-007 after items are reordered, a press selects the item that now comes first", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  await suite.page.evaluate(() => {
    const root = document.querySelector("#fixture ui-color-swatch-picker");
    const items = root.querySelectorAll('[data-ui-part="item"]');
    root.insertBefore(items[5], items[0]);
  });
  await flush();
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(0));
  expect((await snapshot()).value).toBe("#999999ff");
});

test("COLOR-SWATCH-PICKER-007 a replacement element with the same colour is the one that gets selected", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  await suite.page.evaluate(() => {
    const root = document.querySelector("#fixture ui-color-swatch-picker");
    root.querySelector('[data-color="#ee4444"]').outerHTML = '<div data-ui-part="item" data-color="#ee4444" id="fresh">Replacement</div>';
  });
  await flush();
  await pointerPress(suite.page, suite.page.locator("#fresh"));
  expect((await snapshot()).value).toBe("#ee4444ff");
  expect((await suite.page.locator("#fresh").getAttribute("data-ui-key")).toLowerCase()).toBe("#ee4444ff");
});

// ---------------------------------------------------------------------------
// 008 markup initialisation and readiness
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-008 markup alone yields a ready listbox picker with owned identities and no style attribute", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#cc8844"', sixItems()));
  const facts = await suite.page.evaluate((selector) => {
    const root = document.querySelector(selector);
    const first = root.querySelector('[data-ui-part="item"]');
    return {
      ready: root.getAttribute("data-ui-ready"),
      role: root.getAttribute("role"),
      itemRole: first.getAttribute("role"),
      root: root.getAttribute("data-ui-root"),
      key: first.getAttribute("data-ui-key").toLowerCase(),
      selectedKeys: [...root.querySelectorAll('[aria-selected="true"]')].map((el) => el.getAttribute("data-ui-key").toLowerCase()),
      styleAttr: root.getAttribute("style"),
    };
  }, ROOT);
  expect(facts.ready).toBe("true");
  expect(facts.role).toBe("listbox");
  expect(facts.itemRole).toBe("option");
  expect(facts.root).toBe("color-swatch-picker");
  expect(facts.key).toBe("#336699ff");
  expect(facts.selectedKeys).toEqual(["#cc8844ff"]);
  expect(facts.styleAttr).toBeNull();
});

test("COLOR-SWATCH-PICKER-008 options assigned on a detached picker apply once it is connected", async () => {
  await installKit();
  await suite.mount(picker("", sixItems()), async (fixture) => {
    await fixture.evaluate((host) => { host.querySelector("ui-color-swatch-picker").options = { value: "#663399", layout: "stack" }; });
  });
  const state = await snapshot();
  expect(state.value).toBe("#663399ff");
  expect(state.selected).toEqual(["#663399ff"]);
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-layout")).toBe("stack");
});

// ---------------------------------------------------------------------------
// 009 complete options snapshots and refresh
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-009 a complete snapshot without layout drops a stale explicit layout and restores grid", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour"', sixItems()));
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").options = { layout: "stack" };
  });
  await flush();
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-layout")).toBe("stack");
  // A new complete snapshot omits layout. No attribute supplies it either, so the default applies.
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").options = {};
  });
  await flush();
  expect(await suite.page.evaluate((selector) => document.querySelector(selector).layout, ROOT)).toBe("grid");
  expect(await suite.page.locator(ROOT).getAttribute("data-ui-layout")).toBe("grid");
});

test("COLOR-SWATCH-PICKER-009 one user action produces one request and one change for an uncontrolled picker", async () => {
  await installKit();
  await suite.mount(stackOf(SIX));
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(3));
  const log = await events();
  expect(log.map((entry) => entry.type)).toEqual(["ui-value-request", "ui-value-change"]);
  expect(log[1].value).toBe("#663399ff");
});

test("COLOR-SWATCH-PICKER-009 an options update emits no user request or change", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#336699"', sixItems()));
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").options = { value: "#ee4444" };
  });
  await flush();
  expect(await events()).toEqual([]);
  expect((await snapshot()).value).toBe("#ee4444ff");
});

// ---------------------------------------------------------------------------
// 010 controlled value channel: refuse, accept, then the host's value
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-010 controlled channel: refused then accepted requests leave the value to the host, and its update agrees with the DOM", async () => {
  await installKit();
  await suite.mount(picker('aria-label="Brand colour" value="#336699"', sixItems()));
  await suite.page.evaluate(() => { window.__refuse = true; });
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(1));
  expect((await snapshot()).value).toBe("#336699ff");
  await suite.page.evaluate(() => { window.__refuse = false; });
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(2));
  // Accepted by the host, but the picker only changes when the host supplies the new value.
  expect((await snapshot()).value).toBe("#336699ff");
  expect((await events()).map((entry) => entry.type)).toEqual(["ui-value-request", "ui-value-request"]);
  await suite.page.evaluate(() => {
    document.querySelector("#fixture ui-color-swatch-picker").options = { value: "#33cc66" };
  });
  await flush();
  const state = await snapshot();
  expect(state.value).toBe("#33cc66ff");
  expect(state.selected).toEqual(["#33cc66ff"]);
  expect(await events()).toEqual([]);
});

// ---------------------------------------------------------------------------
// 011 disconnect during an interaction
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-011 disconnecting while a press is held leaves no stale work, and reconnection keeps the accepted colour", async () => {
  await installKit();
  await suite.mount(picker("", sixItems()));
  // A press selects on pointer down in the listbox (no select-on-release), so the change is already committed.
  await pointerPress(suite.page, suite.page.locator(ITEMS).nth(4), { release: false });
  expect((await events()).map((entry) => entry.type)).toEqual(["ui-value-request", "ui-value-change"]);
  await suite.page.evaluate(() => {
    const root = document.querySelector("#fixture ui-color-swatch-picker");
    window.__held = root;
    root.remove();
  });
  await flush();
  await suite.page.evaluate(() => {
    document.getElementById("fixture").append(window.__held);
  });
  await flush();
  await suite.page.mouse.up();
  await flush();
  const state = await snapshot();
  expect(state.ready).toBe("true");
  // Uncontrolled colours survive a reconnect (preserve), and the release adds no second change.
  expect(state.value).toBe("#ee4444ff");
  expect(state.selected).toEqual(["#ee4444ff"]);
  expect(await events()).toEqual([]);
});

// ---------------------------------------------------------------------------
// 012 independent instances and nested composition
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-012 two pickers keep their own colours and selection", async () => {
  await installKit();
  await suite.mount(
    picker('aria-label="First" default-value="#336699"', sixItems()) + picker('aria-label="Second" value="#cc8844"', sixItems()),
  );
  await pointerPress(suite.page, suite.page.locator(`${ROOT}`).nth(0).locator('[data-ui-part="item"]').nth(4));
  const values = await suite.page.evaluate(() => [...document.querySelectorAll("#fixture ui-color-swatch-picker")].map((el) => el.value?.toString("hexa").toLowerCase()));
  // The first picker is uncontrolled and moves; the second is controlled and waits for its host.
  expect(values).toEqual(["#ee4444ff", "#cc8844ff"]);
  const secondKey = await suite.page.locator("#fixture ui-color-swatch-picker").nth(1).locator('[aria-selected="true"]').getAttribute("data-ui-key");
  expect(secondKey.toLowerCase()).toBe("#cc8844ff");
});

test("COLOR-SWATCH-PICKER-012 a nested swatch gets its colour from its item; removing the picker restores the swatch and keeps the host's colour", async () => {
  await installKit();
  await suite.mount(
    picker(
      'aria-label="Outer" value="#336699"',
      item("#336699", "", '<ui-color-swatch></ui-color-swatch>') + item("#cc8844", "", '<ui-color-swatch color="#000000"></ui-color-swatch>'),
    ),
  );
  expect(await suite.page.locator(`${ROOT} ui-color-swatch`).nth(0).getAttribute("color")).toBe("#336699");
  expect(await suite.page.locator(`${ROOT} ui-color-swatch`).nth(1).getAttribute("color")).toBe("#000000");
  await suite.page.evaluate(() => {
    const root = document.querySelector("#fixture ui-color-swatch-picker");
    window.__sw = [...root.querySelectorAll("ui-color-swatch")];
    root.remove();
  });
  await flush();
  const after = await suite.page.evaluate(() => window.__sw.map((el) => el.getAttribute("color")));
  expect(after).toEqual([null, "#000000"]);
});

// ---------------------------------------------------------------------------
// 013 repeated sequences in two orders return to the recorded baseline
// ---------------------------------------------------------------------------

test("COLOR-SWATCH-PICKER-013 repeated attach and detach sequences in two orders return to the recorded baseline", async () => {
  await installKit();
  const baseline = await readResources(suite.page);
  const cases = [
    () => suite.mount(stackOf(SIX)),
    () => suite.mount(picker('aria-label="Brand" value="#cc8844"', sixItems())),
    () => suite.mount(picker('aria-label="Controlled" value="#336699"', item("#336699") + item("#ee4444"))),
  ];
  for (const order of [[0, 1, 2, 0, 1, 2], [2, 1, 0, 2, 1, 0]]) {
    for (const index of order) {
      await cases[index]();
      await suite.unmount();
      expect(await readResources(suite.page)).toEqual(baseline);
    }
  }
});
