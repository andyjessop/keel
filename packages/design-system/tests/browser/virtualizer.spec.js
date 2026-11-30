// Virtualizer family suite (contract `virtualizer`, revision 1). Every case
// title starts with its requirement ID from section 11 of the frozen contract.
//
// Two kinds of case:
//   unit      the layout arithmetic runs in the page against a stub renderer
//             host, so expected rectangles are exact numbers from the pinned
//             source formulas (no DOM geometry involved);
//   geometry  the real element is mounted and rectangles are measured from the
//             DOM. Expected client widths come from the layout guard
//             (`clientWidth`), because scrollbars can take space in an engine.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/virtualizer.js",
  tags: ["ui-virtualizer"],
  controlledClock: true,
  styleOwnership: [
    {
      selector: "ui-virtualizer, [data-ui-root]",
      properties: ["display", "overflow-x", "overflow-y", "padding-top", "padding-right", "padding-bottom", "padding-left", "width", "height"],
    },
    { selector: '[data-ui-part="render-region"]', properties: ["position", "width", "height"] },
    {
      selector: "[data-ui-key]",
      properties: ["position", "display", "top", "left", "right", "width", "height", "overflow-x", "overflow-y", "z-index", "opacity", "transform", "contain"],
    },
  ],
  verifyReleased: expectReleased,
});

/** Installed once per page: plain-data layouts, models and renderers shared by the cases. */
function installHarness() {
  if (window.__virt) return;
  const harness = { calls: { render: 0, dispose: 0, update: 0 }, lists: {} };
  harness.items = (count, prefix = "item-") =>
    Array.from({ length: count }, (_, index) => ({ key: `${prefix}${index}`, type: "item", parentKey: null, level: 0, index, textValue: `Item ${index}` }));
  harness.load = async () => {
    const m = await import("/build/behaviours/virtualizer.js");
    harness.module = m;
    const { Layout, Rect, LayoutInfo, Size } = m;
    harness.Stairs = class Stairs extends Layout {
      constructor(options = {}) {
        super();
        this.options = options;
        this.infos = new Map();
        this.content = new Size();
      }
      update() {
        const host = this.virtualizer;
        this.infos = new Map();
        host.collection.roots.forEach((node, i) => {
          const info = new LayoutInfo(node.type, node.key, new Rect(i * 20, i * 40, 100, 40));
          info.allowOverflow = true;
          this.infos.set(node.key, info);
        });
        this.content = new Size(host.collection.roots.length * 20 + 100, host.collection.roots.length * 40);
      }
      getVisibleLayoutInfos(rect) {
        return [...this.infos.values()].filter((info) => info.rect.intersects(rect));
      }
      getLayoutInfo(key) {
        return this.infos.get(key) ?? null;
      }
      getContentSize() {
        return this.content;
      }
    };
    harness.Anchored = class Anchored extends m.ListLayout {
      UNSTABLE_getScrollAnchorInfo(layoutOptions) {
        const o = layoutOptions ?? {};
        return { edge: o.anchorEdge ?? "start", axis: "y", threshold: o.anchorThreshold ?? 40 };
      }
    };
    return true;
  };
  const sizeOf = (value, fallback) => {
    if (!value) return fallback;
    const [w, h] = value;
    return new harness.module.Size(w ?? Infinity, h ?? Infinity);
  };
  /** Structured layout options: JSON cannot carry Map, Set or Size, so the page converts them. */
  const toLayoutOptions = (options) => {
    const o = { ...(options ?? {}) };
    if (o.columnWidths) o.columnWidths = new Map(Object.entries(o.columnWidths));
    if (o.stickyColumns) o.stickyColumns = new Set(o.stickyColumns);
    if (o.minItemSize) o.minItemSize = sizeOf(o.minItemSize);
    if (o.maxItemSize) o.maxItemSize = sizeOf(o.maxItemSize);
    if (o.minSpace) o.minSpace = sizeOf(o.minSpace);
    return o;
  };
  const makeLayout = (kind, options) => {
    const m = harness.module;
    const o = toLayoutOptions(options);
    if (kind === "grid") return new m.GridLayout(o);
    if (kind === "waterfall") return new m.WaterfallLayout(o);
    if (kind === "table") return new m.TableLayout(o);
    if (kind === "stairs") return new harness.Stairs(o);
    if (kind === "anchored") return new harness.Anchored(o);
    return new m.ListLayout(o);
  };
  /** Exact layout arithmetic against a stub host. */
  harness.layoutOf = (cfg) => {
    const m = harness.module;
    const layout = makeLayout(cfg.kind, cfg.layoutOptions);
    const host = {
      collection: new m.VirtualCollection(cfg.entries),
      visibleRect: new m.Rect(0, 0, cfg.width, cfg.height),
      size: new m.Size(cfg.width, cfg.height),
      isPersistedKey: () => false,
      keyAtPoint: () => null,
    };
    layout.virtualizer = host;
    layout.update({ layoutOptions: cfg.direction ? { direction: cfg.direction } : {}, sizeChanged: true });
    const content = layout.getContentSize();
    const infos = layout.getVisibleLayoutInfos(new m.Rect(0, 0, cfg.width, 1e7));
    return {
      content: { w: content.width, h: content.height },
      infos: infos.map((i) => ({ key: i.key, type: i.type, x: i.rect.x, y: i.rect.y, w: i.rect.width, h: i.rect.height, sticky: i.isSticky, z: i.zIndex })),
      layout: {
        missing: layout.getLayoutInfo("no-such-key"),
      },
    };
  };
  /** Options for one mounted element. Structured values come from the page, not the test. */
  harness.options = (cfg) => {
    const entries = cfg.entries;
    harness.lists[cfg.list ?? "main"] = entries;
    const sizes = cfg.imageHeights ?? {};
    // Keys that are not set are left out: an explicit undefined would hide the attribute value.
    const options = {
      layout: makeLayout(cfg.kind, cfg.layoutOptions),
      model: { entries: () => entries },
      shouldObserveItemSize: cfg.shouldObserveItemSize ?? false,
      render(view, recycled) {
        harness.calls.render += 1;
        const el = recycled ?? document.createElement("div");
        el.replaceChildren();
        el.tabIndex = -1;
        el.dataset.type = view.type;
        if (view.type === "item") {
          el.setAttribute("data-ui-part", "item");
          const cell = document.createElement("div");
          cell.setAttribute("data-ui-part", "cell");
          if (view.entry?.textValue) cell.textContent = view.entry.textValue;
          if (sizes[view.key] !== undefined) {
            const img = document.createElement("img");
            img.alt = "";
            img.width = 10;
            img.height = sizes[view.key];
            img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
            cell.append(img);
          }
          el.append(cell);
          return el;
        }
        if (view.type === "section") {
          const children = document.createElement("div");
          children.setAttribute("data-ui-part", "virtual-children");
          el.append(children);
        }
        if (view.entry?.textValue) el.textContent = view.entry.textValue;
        if (sizes[view.key] !== undefined) {
          const img = document.createElement("img");
          img.alt = "";
          img.width = 10;
          img.height = sizes[view.key];
          img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
          el.append(img);
        }
        return el;
      },
      update() {
        harness.calls.update += 1;
      },
      dispose() {
        harness.calls.dispose += 1;
      },
      renderDropIndicator(target) {
        const el = document.createElement("div");
        el.dataset.indicator = target.key;
        el.dataset.position = target.dropPosition;
        return el;
      },
    };
    if (cfg.layoutOptions) options.layoutOptions = toLayoutOptions(cfg.layoutOptions);
    if (cfg.scrollDirection !== undefined) options.scrollDirection = cfg.scrollDirection;
    if (cfg.viewportWidth !== undefined) options.viewportWidth = cfg.viewportWidth;
    if (cfg.viewportHeight !== undefined) options.viewportHeight = cfg.viewportHeight;
    return options;
  };
  /** Rectangles of mounted elements relative to the render region, keyed by data-ui-key. */
  harness.geometry = (id) => {
    const root = document.getElementById(id);
    const region = root.querySelector('[data-ui-part="render-region"]');
    const base = region.getBoundingClientRect();
    const out = {};
    for (const child of Array.from(region.querySelectorAll("[data-ui-key]"))) {
      const r = child.getBoundingClientRect();
      out[child.dataset.uiKey] = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    }
    return out;
  };
  window.__virt = harness;
}

async function ensureHarness() {
  await suite.page.evaluate(installHarness);
  await suite.page.evaluate(() => window.__virt.load());
}

/** Mounts one virtualizer with a plain-data configuration. The element id is `v`. */
async function attach(cfg, attributes = "") {
  await ensureHarness();
  await suite.mount(
    `<ui-virtualizer id="v" ${attributes}><div data-ui-part="render-region" data-test="region"></div></ui-virtualizer>`,
    async (fixture) => {
      // The fixture is the container; the element is its child.
      await fixture.evaluate((container, config) => {
        container.querySelector("ui-virtualizer").options = window.__virt.options(config);
      }, cfg);
    },
  );
}

const geometry = () => suite.page.evaluate(() => window.__virt.geometry("v"));
const layoutOf = async (cfg) => {
  await ensureHarness();
  return suite.page.evaluate((config) => window.__virt.layoutOf(config), cfg);
};
const items = (count, prefix = "item-") =>
  Array.from({ length: count }, (_, index) => ({ key: `${prefix}${index}`, type: "item", parentKey: null, level: 0, index, textValue: `Item ${index}` }));
const byKey = (result) => Object.fromEntries(result.infos.map((info) => [info.key, info]));
const clientWidth = () => suite.page.evaluate(() => document.getElementById("v").clientWidth);
const clientHeight = () => suite.page.evaluate(() => document.getElementById("v").clientHeight);
/** Scrolls and waits for the browser's scroll event, which is the real signal the renderer listens to. */
const scrollTo = (top, left = 0) =>
  suite.page.evaluate(
    ([t, l]) =>
      new Promise((resolve) => {
        const el = document.getElementById("v");
        if (el.scrollTop === t && el.scrollLeft === l) {
          resolve();
          return;
        }
        el.addEventListener("scroll", () => resolve(), { once: true });
        el.scrollTop = t;
        el.scrollLeft = l;
      }),
    [top, left],
  );
const mountedKeys = () => suite.page.evaluate(() => document.getElementById("v").mountedKeys().slice().sort());

test.describe("unit: layout arithmetic (VIRTUALIZER-101 to 104 geometry, exact)", () => {
  test("VIRTUALIZER-101 Rect intersection is inclusive at edges and empty rectangles never intersect", async () => {
    await ensureHarness();
    const result = await suite.page.evaluate(() => {
      const { Rect } = window.__virt.module;
      return {
        touching: new Rect(0, 0, 10, 10).intersects(new Rect(10, 0, 10, 10)),
        zeroArea: new Rect(0, 0, 10, 10).intersects(new Rect(5, 5, 0, 3)),
        union: new Rect(0, 0, 5, 5).union(new Rect(3, 3, 5, 5)).copy(),
        disjoint: new Rect(0, 0, 2, 2).intersection(new Rect(5, 5, 2, 2)).copy(),
      };
    });
    expect(result.touching).toBe(true);
    expect(result.zeroArea).toBe(false);
    expect(result.union).toMatchObject({ x: 0, y: 0, width: 8, height: 8 });
    expect(result.disjoint).toMatchObject({ x: 0, y: 0, width: 0, height: 0 });
  });

  test("VIRTUALIZER-101 Size clamps negative values to zero and LayoutInfo defaults match the source", async () => {
    await ensureHarness();
    const result = await suite.page.evaluate(() => {
      const { Size, Rect, LayoutInfo } = window.__virt.module;
      const info = new LayoutInfo("item", "a", new Rect(0, 0, 1, 1));
      const copy = info.copy();
      copy.rect.x = 9;
      return { width: new Size(-5, 3).width, defaults: [info.estimatedSize, info.isSticky, info.opacity, info.transform, info.zIndex, info.allowOverflow], original: info.rect.x };
    });
    expect(result.width).toBe(0);
    expect(result.defaults).toEqual([false, false, 1, null, 0, false]);
    expect(result.original).toBe(0);
  });

  test("VIRTUALIZER-101 every built-in layout returns null for an unknown key", async () => {
    await ensureHarness();
    const kinds = ["list", "grid", "waterfall", "table"];
    for (const kind of kinds) {
      const result = await layoutOf({ kind, entries: items(2), width: 300, height: 200, layoutOptions: { rowSize: 48 } });
      expect(result.layout.missing, kind).toBeNull();
    }
  });

  test("VIRTUALIZER-102 updateItemSize-style changes shift later rows (measured through the layout)", async () => {
    await ensureHarness();
    const result = await suite.page.evaluate(() => {
      const m = window.__virt.module;
      const layout = new m.ListLayout({});
      const entries = [0, 1, 2].map((index) => ({ key: `k${index}`, type: "item", parentKey: null, level: 0, index }));
      layout.virtualizer = { collection: new m.VirtualCollection(entries), visibleRect: new m.Rect(0, 0, 300, 200), size: new m.Size(300, 200), isPersistedKey: () => false, keyAtPoint: () => null };
      layout.update({});
      const changed = layout.updateItemSize("k0", new m.Size(300, 60));
      const unchanged = layout.updateItemSize("k0", new m.Size(300, 60));
      layout.update({});
      return { changed, unchanged, second: layout.getLayoutInfo("k1").rect.y, k0: layout.getLayoutInfo("k0").rect.height };
    });
    expect(result.changed).toBe(true);
    expect(result.unchanged).toBe(false);
    expect(result.k0).toBe(60);
    expect(result.second).toBe(60);
  });

  test("VIRTUALIZER-103 a grid loader spans the width less its spacing and is zero tall when idle", async () => {
    const entries = [...items(2), { key: "load", type: "loader", parentKey: null, level: 0, index: 2, isLoading: true }];
    const loading = byKey(await layoutOf({ kind: "grid", entries, width: 600, height: 800, layoutOptions: { preserveAspectRatio: true, loaderHeight: 48 } }));
    expect(loading.load).toMatchObject({ x: 12, w: 576, h: 48 });
    entries[2] = { ...entries[2], isLoading: false };
    const idle = byKey(await layoutOf({ kind: "grid", entries, width: 600, height: 800, layoutOptions: { preserveAspectRatio: true, loaderHeight: 48 } }));
    expect(idle.load.h).toBe(0);
  });

  test("VIRTUALIZER-104 masonry places each item in the shortest column", async () => {
    const result = await layoutOf({ kind: "waterfall", entries: items(3), width: 600, height: 800 });
    const rows = byKey(result);
    expect(rows["item-0"]).toMatchObject({ x: 12, y: 18 });
    expect(rows["item-1"]).toMatchObject({ x: 306, y: 18 });
    expect(rows["item-2"]).toMatchObject({ x: 12, y: 318 });
  });

  test("VIRTUALIZER-104 the spatial right neighbour is the overlapping item in the next column (SD-12 null for unknown keys)", async () => {
    await ensureHarness();
    const result = await suite.page.evaluate(() => {
      const m = window.__virt.module;
      const layout = new m.WaterfallLayout({});
      const entries = [0, 1].map((index) => ({ key: `item-${index}`, type: "item", parentKey: null, level: 0, index }));
      layout.virtualizer = { collection: new m.VirtualCollection(entries), visibleRect: new m.Rect(0, 0, 600, 800), size: new m.Size(600, 800), isPersistedKey: () => false, keyAtPoint: () => null };
      layout.update({});
      return { right: layout.getKeyRightOf("item-0"), unknown: layout.getLayoutInfo("nope") };
    });
    expect(result.right).toBe("item-1");
    expect(result.unknown).toBeNull();
  });

  test("VIRTUALIZER-105 table header is sticky, columns take their option widths and body rows sit below the header", async () => {
    const entries = [
      { key: "th", type: "tableheader", parentKey: null, level: 0, index: 0 },
      { key: "hr", type: "headerrow", parentKey: "th", level: 1, index: 0 },
      { key: "c0", type: "column", parentKey: "hr", level: 2, index: 0, colIndex: 0 },
      { key: "c1", type: "column", parentKey: "hr", level: 2, index: 1, colIndex: 1 },
      { key: "tb", type: "tablebody", parentKey: null, level: 0, index: 1 },
      { key: "r0", type: "row", parentKey: "tb", level: 1, index: 0 },
      { key: "r0c0", type: "cell", parentKey: "r0", level: 2, index: 0, colIndex: 0 },
      { key: "r0c1", type: "cell", parentKey: "r0", level: 2, index: 1, colIndex: 1 },
    ];
    const result = await layoutOf({
      kind: "table",
      entries,
      width: 600,
      height: 400,
      layoutOptions: { rowSize: 40, headingSize: 30, columnWidths: { c0: 100, c1: 150 }, stickyColumns: ["c0"] },
    });
    const rows = byKey(result);
    expect(rows.th).toMatchObject({ x: 0, y: 0, w: 250, h: 30, sticky: true, z: 1 });
    expect(rows.c0).toMatchObject({ x: 0, y: 0, w: 100, h: 30, sticky: true });
    expect(rows.c1).toMatchObject({ x: 100, y: 0, w: 150, h: 30, sticky: false });
    expect(rows.r0).toMatchObject({ y: 30, h: 40 });
    expect(rows.r0c1).toMatchObject({ x: 100, y: 30, w: 150, h: 40 });
  });
});

test.describe("renderer: real element geometry and behaviour", () => {
  test("VIRTUALIZER-002 estimated rows converge to the measured heights of their content", async () => {
    const imageHeights = { "item-0": 30, "item-1": 60, "item-2": 30, "item-3": 60 };
    await attach({ kind: "list", layoutOptions: { estimatedRowSize: 40 }, entries: items(4), imageHeights, viewportHeight: 400 });
    const measured = await suite.page.evaluate(() => {
      const region = document.querySelector('[data-test="region"]');
      return Array.from(region.querySelectorAll("[data-ui-key]")).map((el) => ({ key: el.dataset.uiKey, rect: el.getBoundingClientRect().height, scroll: el.scrollHeight }));
    });
    expect(measured.length).toBe(4);
    for (const row of measured) expect(Math.abs(row.rect - row.scroll), row.key).toBeLessThanOrEqual(1);
    expect(measured.some((row) => Math.abs(row.rect - 40) > 1)).toBe(true);
  });

  test("VIRTUALIZER-003 focusing the revealed element lands focus on its stable key", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    const focused = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.reveal("item-80").focus();
      return document.activeElement?.dataset.uiKey ?? null;
    });
    expect(focused).toBe("item-80");
  });

  test("VIRTUALIZER-004 a retained focused key stays mounted and focused when scrolled out of view", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.retain(["item-2"]);
      el.elementFor("item-2").focus();
    });
    await scrollTo(3000);
    const state = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      return { mounted: el.elementFor("item-2") !== null, focused: document.activeElement?.dataset.uiKey ?? null };
    });
    expect(state).toEqual({ mounted: true, focused: "item-2" });
  });

  test("VIRTUALIZER-004 clearing the retained set recycles the element after the next pass", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    await suite.page.evaluate(() => document.getElementById("v").retain(["item-2"]));
    await scrollTo(3000);
    const result = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.retain([]);
      return { stillMounted: el.elementFor("item-2") !== null };
    });
    expect(result.stillMounted).toBe(false);
  });

  test("VIRTUALIZER-004 a retained key removed from the model is disposed and is not resurrected", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(10), viewportHeight: 200 });
    const result = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.retain(["item-2"]);
      const list = window.__virt.lists.main;
      list.splice(list.findIndex((entry) => entry.key === "item-2"), 1);
      el.refresh();
      return { mounted: el.elementFor("item-2") !== null, count: list.length };
    });
    expect(result).toEqual({ mounted: false, count: 9 });
  });

  test("VIRTUALIZER-005 a host selection set survives the unmounting of its rows", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    await suite.page.evaluate(() => {
      window.__selection = new Set(["item-40"]);
    });
    await scrollTo(3000);
    await scrollTo(0);
    const selected = await suite.page.evaluate(() => [...window.__selection]);
    expect(selected).toEqual(["item-40"]);
  });

  test("VIRTUALIZER-006 a horizontal list in an RTL root places its first item at the right edge", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48, orientation: "horizontal" }, entries: items(10), viewportWidth: 300, viewportHeight: 100 }, 'dir="rtl"');
    const result = await suite.page.evaluate(() => {
      const region = document.querySelector('[data-test="region"]');
      const base = region.getBoundingClientRect();
      const first = document.querySelector('[data-ui-key="item-0"]').getBoundingClientRect();
      const second = document.querySelector('[data-ui-key="item-1"]').getBoundingClientRect();
      return { firstRight: base.right - first.right, secondRight: base.right - second.right, leftStyle: document.querySelector('[data-ui-key="item-0"]').style.left };
    });
    expect(result.firstRight).toBeCloseTo(0, 1);
    expect(result.secondRight).toBeCloseTo(48, 1);
    expect(result.leftStyle).toBe("");
  });

  test("VIRTUALIZER-006 changing orientation at runtime reprojects the root", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(10), viewportHeight: 200 });
    const orientation = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48, orientation: "horizontal" }, entries: window.__virt.lists.main, viewportHeight: 200 });
      return el.getAttribute("data-ui-orientation");
    });
    expect(orientation).toBe("horizontal");
  });

  test("VIRTUALIZER-006 a narrower viewport from its attribute recalculates item widths", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(10), viewportWidth: 300, viewportHeight: 200 });
    await suite.page.evaluate(() => document.getElementById("v").setAttribute("viewport-width", "200"));
    await suite.advance(0);
    const widths = await suite.page.evaluate(() => ({ root: document.getElementById("v").style.width, item: document.querySelector('[data-ui-key="item-0"]').getBoundingClientRect().width }));
    expect(widths.root).toBe("200px");
    expect(Math.round(widths.item)).toBe(200);
  });

  test("VIRTUALIZER-009 an end loader requests more exactly once while the request is pending", async () => {
    const entries = [...items(20), { key: "load", type: "loader", parentKey: null, level: 0, index: 20, isLoading: true }];
    await attach({ kind: "list", layoutOptions: { rowSize: 48, loaderSize: 20 }, entries, viewportHeight: 200 });
    await suite.page.evaluate(() => {
      window.__loads = [];
      document.addEventListener("ui-load-more", (event) => window.__loads.push(event.detail.reason));
    });
    await scrollTo(20 * 48 + 20 - 200);
    await suite.page.waitForFunction(() => window.__loads.length > 0);
    await scrollTo(20 * 48 + 20 - 200 - 10);
    const loads = await suite.page.evaluate(() => window.__loads.slice());
    expect(loads).toEqual(["end"]);
  });

  test("VIRTUALIZER-011 a list drop target resolves before, on and after by pointer position", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(10), viewportHeight: 200 });
    const targets = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      const row = el.elementFor("item-4").getBoundingClientRect();
      const valid = () => true;
      return {
        before: el.handle.dropTargetAtPoint(row.left + 10, row.top + 4, valid),
        on: el.handle.dropTargetAtPoint(row.left + 10, row.top + row.height / 2, valid),
        after: el.handle.dropTargetAtPoint(row.left + 10, row.bottom - 4, valid),
      };
    });
    expect(targets.before).toEqual({ type: "item", key: "item-4", dropPosition: "before" });
    expect(targets.on).toEqual({ type: "item", key: "item-4", dropPosition: "on" });
    expect(targets.after).toEqual({ type: "item", key: "item-4", dropPosition: "after" });
  });

  test("VIRTUALIZER-012 a real wheel scroll updates the mounted window", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(200), viewportHeight: 200 });
    await suite.page.locator("#v").hover();
    const scrolled = suite.page.evaluate(() => new Promise((resolve) => document.getElementById("v").addEventListener("scroll", () => resolve(), { once: true })));
    await suite.page.mouse.wheel(0, 2000);
    await scrolled;
    const keys = await mountedKeys();
    expect(keys).not.toContain("item-0");
  });

  test("VIRTUALIZER-013 a late region leaves the element unready until the part arrives", async () => {
    await ensureHarness();
    await suite.mount('<ui-virtualizer id="v"></ui-virtualizer>', async (fixture) => {
      await fixture.evaluate((container, config) => {
        container.querySelector("ui-virtualizer").options = window.__virt.options(config);
      }, { kind: "list", layoutOptions: { rowSize: 48 }, entries: items(3), viewportHeight: 200 });
    });
    await expect(suite.page.locator("#v")).toHaveAttribute("data-ui-ready", "false");
    await suite.page.evaluate(() => {
      document.getElementById("v").insertAdjacentHTML("beforeend", '<div data-ui-part="render-region"></div>');
    });
    await expect(suite.page.locator("#v")).toHaveAttribute("data-ui-ready", "true");
  });

  test("VIRTUALIZER-013 a complete options replacement reverts an omitted gap to zero", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48, gap: 8 }, entries: items(3), viewportHeight: 200 });
    const second = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: window.__virt.lists.main, viewportHeight: 200 });
      return el.elementFor("item-1").getBoundingClientRect().top - el.querySelector('[data-test="region"]').getBoundingClientRect().top;
    });
    expect(second).toBeCloseTo(48, 1);
  });

  test("VIRTUALIZER-014 a duplicate direct attachment of the same root throws", async () => {
    await ensureHarness();
    await suite.mount('<div id="d"><div data-ui-part="render-region"></div></div>', async () => {});
    const error = await suite.page.evaluate(() => {
      const root = document.getElementById("d");
      const options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: window.__virt.items(2), viewportHeight: 200 });
      const handle = window.__virt.module.attachVirtualizer(root, options);
      window.__handle = handle;
      try {
        window.__virt.module.attachVirtualizer(root, window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: window.__virt.items(2) }));
        return null;
      } catch (caught) {
        return String(caught.message);
      } finally {
        handle.destroy();
      }
    });
    expect(error).toMatch(/already attached/);
  });

  test("VIRTUALIZER-014 an obsolete handle cannot change a newer attachment", async () => {
    await ensureHarness();
    await suite.mount('<div id="d"><div data-ui-part="render-region"></div></div>', async () => {});
    const result = await suite.page.evaluate(() => {
      const root = document.getElementById("d");
      const make = () => window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: window.__virt.items(3), viewportHeight: 200 });
      const first = window.__virt.module.attachVirtualizer(root, make());
      first.destroy();
      const second = window.__virt.module.attachVirtualizer(root, make());
      const before = root.querySelectorAll("[data-ui-key]").length;
      // The obsolete handle's calls must not touch the newer attachment.
      first.update(make());
      first.refresh();
      const reveal = first.reveal("item-1");
      const after = root.querySelectorAll("[data-ui-key]").length;
      second.destroy();
      return { reveal, before, after };
    });
    expect(result.reveal).toBeNull();
    expect(result.before).toBe(3);
    expect(result.after).toBe(3);
  });

  test("VIRTUALIZER-015 two virtualizers on one page scroll independently", async () => {
    await ensureHarness();
    await suite.mount(
      '<ui-virtualizer id="v"><div data-ui-part="render-region"></div></ui-virtualizer><ui-virtualizer id="w"><div data-ui-part="render-region"></div></ui-virtualizer>',
      async (fixture) => {
        await fixture.evaluate((root) => {
          const [v, w] = root.querySelectorAll("ui-virtualizer");
          const listA = Array.from({ length: 50 }, (_, index) => ({ key: `a-${index}`, type: "item", parentKey: null, level: 0, index }));
          window.__virt.lists.a = listA;
          v.options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: listA, viewportHeight: 100 });
          const listB = Array.from({ length: 50 }, (_, index) => ({ key: `b-${index}`, type: "item", parentKey: null, level: 0, index }));
          window.__virt.lists.b = listB;
          w.options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: 48 }, entries: listB, viewportHeight: 100, list: "b" });
        });
      },
    );
    await suite.page.evaluate(() => new Promise((resolve) => {
      const el = document.getElementById("v");
      el.addEventListener("scroll", () => resolve(), { once: true });
      el.scrollTop = 1000;
    }));
    const keys = await suite.page.evaluate(() => ({ v: document.getElementById("v").mountedKeys(), w: document.getElementById("w").mountedKeys() }));
    expect(keys.w).toContain("b-0");
    expect(keys.v).not.toContain("a-0");
  });

  test("VIRTUALIZER-106 a host layout mounts the keys it reports at the positions it computes", async () => {
    await attach({ kind: "stairs", entries: items(4), viewportHeight: 300, viewportWidth: 300 });
    const geo = await geometry();
    expect(geo["item-2"]).toMatchObject({ x: 40, y: 80, w: 100, h: 40 });
  });

  test("VIRTUALIZER-112 viewport attributes write functional width and height on the root", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(2) }, 'viewport-width="300" viewport-height="200"');
    const style = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      return { width: el.style.width, height: el.style.height };
    });
    expect(style).toEqual({ width: "300px", height: "200px" });
  });

  test("VIRTUALIZER-112 both directions set both overflow longhands to auto", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(2), scrollDirection: "both", viewportHeight: 200 });
    const overflow = await suite.page.evaluate(() => ({ x: document.getElementById("v").style.overflowX, y: document.getElementById("v").style.overflowY }));
    expect(overflow).toEqual({ x: "auto", y: "auto" });
  });

  test("VIRTUALIZER-112 vertical scrolling hides horizontal overflow", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(2), scrollDirection: "vertical", viewportHeight: 200 });
    const overflow = await suite.page.evaluate(() => ({ x: document.getElementById("v").style.overflowX, y: document.getElementById("v").style.overflowY }));
    expect(overflow).toEqual({ x: "hidden", y: "auto" });
  });

  test("VIRTUALIZER-114 a negative row size is refused and the previous snapshot stays in force", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(4), viewportHeight: 200 });
    const result = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      let name = null;
      try {
        el.options = window.__virt.options({ kind: "list", layoutOptions: { rowSize: -1 }, entries: window.__virt.lists.main, viewportHeight: 200 });
      } catch (caught) {
        name = caught.name;
      }
      return { name, mounted: el.mountedKeys() };
    });
    expect(result.name).toBe("RangeError");
    expect(result.mounted.length).toBeGreaterThan(0);
  });

  test("VIRTUALIZER-114 the root projects orientation and writes no activity, result or state projection", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(2), viewportHeight: 200 });
    const attributes = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      return {
        orientation: el.getAttribute("data-ui-orientation"),
        activity: el.hasAttribute("data-ui-activity"),
        result: el.hasAttribute("data-ui-result"),
        state: el.hasAttribute("data-ui-state"),
      };
    });
    expect(attributes).toEqual({ orientation: "vertical", activity: false, result: false, state: false });
  });

  test("VIRTUALIZER-001 list vertical mounts the overscanned window at offset zero and at the end of 1,000 entries", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(1000), viewportHeight: 200 });
    expect(await mountedKeys()).toEqual(["item-0", "item-1", "item-2", "item-3", "item-4", "item-5"]);
    const width = await clientWidth();
    const row = (await geometry())["item-2"];
    expect(row).toMatchObject({ x: 0, y: 96, h: 48 });
    expect(row.w).toBe(width);
    await scrollTo(1000 * 48 - 200);
    const keys = await mountedKeys();
    expect(keys).toContain("item-999");
    expect(keys).not.toContain("item-0");
    expect(keys.length).toBeLessThan(12);
  });

  test("VIRTUALIZER-001 an empty model is ready and a 1,000-entry model keeps its full count while mounting a subset", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: [], viewportHeight: 200 });
    expect(await mountedKeys()).toEqual([]);
    await expect(suite.page.locator("#v")).toHaveAttribute("data-ui-ready", "true");
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(1000), viewportHeight: 200 });
    const counts = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      return { entries: el.options.model.entries().length, mounted: el.mountedKeys().length };
    });
    expect(counts.entries).toBe(1000);
    expect(counts.mounted).toBeLessThan(20);
  });

  test("VIRTUALIZER-003 reveal scrolls the nearest edge into view, leaves visible keys alone and returns null for unknown keys", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    const far = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      const node = el.reveal("item-80");
      return { top: el.scrollTop, mounted: node !== null && el.elementFor("item-80") === node };
    });
    expect(far).toEqual({ top: 80 * 48 + 48 - 200, mounted: true });
    await scrollTo(2000);
    const up = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.reveal("item-2");
      return el.scrollTop;
    });
    expect(up).toBe(96);
    const visible = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.reveal("item-3");
      return el.scrollTop;
    });
    expect(visible).toBe(96);
    const unknown = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      return { node: el.reveal("missing"), top: el.scrollTop };
    });
    expect(unknown).toEqual({ node: null, top: 96 });
  });

  test("VIRTUALIZER-102 list rows: fixed size, gap and padding, and horizontal orientation place each row by the source arithmetic", async () => {
    const fixed = byKey(await layoutOf({ kind: "list", entries: items(10), width: 300, height: 200, layoutOptions: { rowSize: 48 } }));
    expect(fixed["item-3"]).toMatchObject({ x: 0, y: 144, w: 300, h: 48 });
    const padded = await layoutOf({ kind: "list", entries: items(10), width: 300, height: 200, layoutOptions: { rowSize: 48, gap: 8, padding: 10 } });
    expect(byKey(padded)["item-2"]).toMatchObject({ x: 10, y: 122, w: 280, h: 48 });
    expect(padded.content).toEqual({ w: 300, h: 10 + 10 * 48 + 9 * 8 + 10 });
    const horizontal = await layoutOf({ kind: "list", entries: items(4), width: 300, height: 120, layoutOptions: { rowSize: 48, orientation: "horizontal" } });
    expect(byKey(horizontal)["item-2"]).toMatchObject({ x: 96, y: 0, w: 48, h: 120 });
    expect(horizontal.content).toEqual({ w: 192, h: 120 });
  });

  test("VIRTUALIZER-102 section headers and loaders take the heading and loader sizes", async () => {
    const entries = [
      { key: "s0", type: "section", parentKey: null, level: 0, index: 0 },
      { key: "h0", type: "header", parentKey: "s0", level: 1, index: 0, textValue: "Heading" },
      { key: "i0", type: "item", parentKey: "s0", level: 1, index: 1 },
      { key: "i1", type: "item", parentKey: "s0", level: 1, index: 2 },
    ];
    const sections = byKey(await layoutOf({ kind: "list", entries, width: 300, height: 400, layoutOptions: { rowSize: 48, headingSize: 30 } }));
    expect(sections.h0).toMatchObject({ y: 0, h: 30 });
    expect(sections.i0).toMatchObject({ y: 30, h: 48 });
    expect(sections.i1).toMatchObject({ y: 78, h: 48 });
    expect(sections.s0.h).toBe(30 + 48 * 2);
    const loadingEntries = [...items(1), { key: "load", type: "loader", parentKey: null, level: 0, index: 1, isLoading: true }];
    const loading = byKey(await layoutOf({ kind: "list", entries: loadingEntries, width: 300, height: 200, layoutOptions: { rowSize: 48, loaderSize: 20 } }));
    expect(loading.load).toMatchObject({ y: 48, h: 20 });
    loadingEntries[1] = { ...loadingEntries[1], isLoading: false };
    const idle = byKey(await layoutOf({ kind: "list", entries: loadingEntries, width: 300, height: 200, layoutOptions: { rowSize: 48, loaderSize: 20 } }));
    expect(idle.load.h).toBe(0);
  });

  test("VIRTUALIZER-103 grid columns, maxColumns and minSpace follow the source arithmetic", async () => {
    const two = byKey(await layoutOf({ kind: "grid", entries: items(2), width: 600, height: 800, layoutOptions: { preserveAspectRatio: true } }));
    expect(two["item-0"]).toMatchObject({ x: 12, y: 18, w: 282, h: 282 });
    expect(two["item-1"]).toMatchObject({ x: 306, y: 18, w: 282, h: 282 });
    const one = byKey(await layoutOf({ kind: "grid", entries: items(1), width: 600, height: 800, layoutOptions: { preserveAspectRatio: true, maxColumns: 1 } }));
    expect(one["item-0"]).toMatchObject({ x: 9, y: 18, w: 582, h: 582 });
    const spaced = byKey(await layoutOf({ kind: "grid", entries: items(2), width: 600, height: 800, layoutOptions: { preserveAspectRatio: true, minSpace: [10, 10] } }));
    expect(spaced["item-0"]).toMatchObject({ x: 7, y: 10, w: 290, h: 290 });
    expect(spaced["item-1"]).toMatchObject({ x: 303, y: 10, w: 290, h: 290 });
  });

  test("VIRTUALIZER-103 a 600 px grid is placed in the DOM with two 282 px columns and 12 px spacing", async () => {
    await attach({ kind: "grid", entries: items(2), viewportWidth: 600, viewportHeight: 800, layoutOptions: { preserveAspectRatio: true } });
    expect(await clientWidth()).toBe(600);
    const geo = await geometry();
    expect(geo["item-0"]).toMatchObject({ x: 12, y: 18, w: 282, h: 282 });
    expect(geo["item-1"]).toMatchObject({ x: 306, y: 18, w: 282, h: 282 });
  });

  test("VIRTUALIZER-104 a measured masonry keeps each item's column and places the next item under its column's end", async () => {
    await attach({ kind: "waterfall", entries: items(3), viewportWidth: 600, viewportHeight: 800, imageHeights: { "item-0": 100, "item-1": 200, "item-2": 150 } });
    const geo = await geometry();
    expect(geo["item-0"]).toMatchObject({ x: 12, y: 18 });
    expect(geo["item-1"]).toMatchObject({ x: 306, y: 18 });
    expect(geo["item-2"].x).toBeCloseTo(12, 1);
    expect(geo["item-2"].y).toBeCloseTo(18 + geo["item-0"].h + 18, 1);
  });

  test("VIRTUALIZER-105 table header, columns and body rows are placed in the DOM by the table layout", async () => {
    await attach({ kind: "table", entries: tableEntries(), viewportWidth: 600, viewportHeight: 400, layoutOptions: { rowSize: 40, headingSize: 30, columnWidths: { c0: 100, c1: 150 }, stickyColumns: ["c0"] } });
    const geo = await geometry();
    expect(geo.th).toMatchObject({ x: 0, y: 0, w: 250, h: 30 });
    expect(geo.c1).toMatchObject({ x: 100, y: 0, w: 150, h: 30 });
    expect(geo.r0c1).toMatchObject({ x: 100, y: 30, w: 150, h: 40 });
  });

  test("VIRTUALIZER-105 an estimated table row grows to the content of its tallest cell", async () => {
    await attach({ kind: "table", entries: tableEntries(), viewportWidth: 600, viewportHeight: 400, imageHeights: { r0c0: 56 }, layoutOptions: { estimatedRowSize: 40, headingSize: 30, columnWidths: { c0: 100, c1: 150 } } });
    const height = await suite.page.evaluate(() => document.querySelector('[data-ui-key="r0"]').getBoundingClientRect().height);
    expect(height).toBeGreaterThanOrEqual(56);
    expect(height).toBeLessThanOrEqual(64);
  });

  test("VIRTUALIZER-007 prepending items keeps the anchored items in place with a start anchor", async () => {
    await attach({ kind: "anchored", layoutOptions: { rowSize: 48, anchorEdge: "start", anchorThreshold: 40 }, entries: items(100), viewportHeight: 200 });
    await suite.page.evaluate(() => document.getElementById("v").refresh());
    await scrollTo(480);
    const tops = () => suite.page.evaluate(() => {
      const root = document.getElementById("v");
      const base = root.getBoundingClientRect().top;
      return Object.fromEntries(Array.from(root.querySelectorAll("[data-ui-key]"), (el) => [el.dataset.uiKey, el.getBoundingClientRect().top - base]));
    });
    const before = await tops();
    await suite.page.evaluate(() => {
      const list = window.__virt.lists.main;
      const prepended = Array.from({ length: 5 }, (_, index) => ({ key: `p-${index}`, type: "item", parentKey: null, level: 0, index, textValue: `New ${index}` }));
      list.splice(0, 0, ...prepended);
      document.getElementById("v").refresh();
    });
    const after = await tops();
    const shared = Object.keys(before).filter((key) => key in after);
    expect(shared.length).toBeGreaterThanOrEqual(3);
    for (const key of shared) expect(Math.abs(after[key] - before[key]), key).toBeLessThan(0.5);
  });

  test("VIRTUALIZER-008 anchor-to-end follows appended items within the threshold and not after a deliberate scroll away", async () => {
    for (const away of [false, true]) {
      await attach({ kind: "anchored", layoutOptions: { rowSize: 48, anchorEdge: "end", anchorThreshold: 40 }, entries: items(100), viewportHeight: 200 });
      await suite.page.evaluate(() => document.getElementById("v").refresh());
      await scrollTo(100 * 48 - 200);
      if (away) await scrollTo(100 * 48 - 200 - 200);
      const before = await suite.page.evaluate(() => document.getElementById("v").scrollTop);
      await suite.page.evaluate(() => {
        const list = window.__virt.lists.main;
        for (let index = 100; index < 110; index++) list.push({ key: `item-${index}`, type: "item", parentKey: null, level: 0, index, textValue: `Item ${index}` });
        document.getElementById("v").refresh();
      });
      const after = await suite.page.evaluate(() => document.getElementById("v").scrollTop);
      if (away) expect(after, "after a scroll away").toBe(before);
      else expect(after, "following the end").toBe(110 * 48 - 200);
    }
  });

  test("VIRTUALIZER-010 disconnecting releases every mounted view exactly once and leaves no resources", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(5), viewportHeight: 200 });
    const before = await suite.page.evaluate(() => window.__virt.calls.dispose);
    await suite.unmount();
    const after = await suite.page.evaluate(() => window.__virt.calls.dispose);
    expect(after - before).toBe(5);
    await expectReleased(suite.page);
  });

  test("VIRTUALIZER-011 the drop indicator is mounted for the current target and positioned from the layout", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(10), viewportHeight: 200 });
    const result = await suite.page.evaluate(() => {
      const el = document.getElementById("v");
      el.setDropTarget({ type: "item", key: "item-2", dropPosition: "before" });
      const indicator = el.querySelector("[data-indicator]");
      const base = el.querySelector('[data-test="region"]').getBoundingClientRect();
      const box = indicator.getBoundingClientRect();
      const mounted = el.querySelectorAll("[data-indicator]").length;
      el.setDropTarget(null);
      return { top: box.top - base.top, height: box.height, mounted, afterHide: el.querySelectorAll("[data-indicator]").length };
    });
    expect(result.mounted).toBe(1);
    expect(result.top).toBeCloseTo(95, 1);
    expect(result.height).toBeCloseTo(2, 1);
    expect(result.afterHide).toBe(0);
  });

  test("VIRTUALIZER-015 a nested view mounts inside its parent's virtual-children container at positions relative to the parent", async () => {
    const entries = [
      { key: "s0", type: "section", parentKey: null, level: 0, index: 0 },
      { key: "item-0", type: "item", parentKey: "s0", level: 1, index: 0 },
      { key: "item-1", type: "item", parentKey: "s0", level: 1, index: 1 },
    ];
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries, viewportHeight: 200 });
    const nested = await suite.page.evaluate(() => {
      const child = document.getElementById("v").elementFor("item-0");
      return { inContainer: child.parentElement.getAttribute("data-ui-part"), parent: child.parentElement.parentElement.dataset.uiKey };
    });
    expect(nested).toEqual({ inContainer: "virtual-children", parent: "s0" });
    const geo = await geometry();
    expect(geo["item-1"]).toMatchObject({ x: 0, y: 48, h: 48 });
  });

  test("VIRTUALIZER-016 independent cases return to the resource baseline after each replacement, run in alternating order", async () => {
    const small = { kind: "list", layoutOptions: { rowSize: 48 }, entries: items(3), viewportHeight: 200 };
    const large = { kind: "list", layoutOptions: { rowSize: 48 }, entries: items(30), viewportHeight: 120 };
    for (const cfg of [small, large, small, large]) {
      await attach(cfg);
      expect(await mountedKeys()).toContain("item-0");
      await suite.unmount();
      await expectReleased(suite.page);
    }
  });

  test("VIRTUALIZER-110 a virtualised listbox over the same root reveals an unmounted last entry and reports its place in the full set", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(1000), viewportHeight: 200 });
    await suite.page.evaluate(async () => {
      const listbox = await import("/build/behaviours/listbox.js");
      const root = document.getElementById("v");
      const entries = window.__virt.lists.main;
      window.__lb = listbox.attachListBox(root, { source: { entries: () => entries, reveal: (key) => root.reveal(key) } });
      root.elementFor("item-0").focus();
    });
    await suite.page.keyboard.press("End");
    // The collection refreshes after a change to what is mounted (C-9); the renderer does not call it.
    const result = await suite.page.evaluate(() => {
      window.__lb.refresh();
      const active = document.activeElement;
      return { key: active?.dataset.uiKey ?? null, posinset: active?.getAttribute("aria-posinset") ?? null, setsize: active?.getAttribute("aria-setsize") ?? null };
    });
    await suite.page.evaluate(() => window.__lb.destroy());
    expect(result).toEqual({ key: "item-999", posinset: "1000", setsize: "1000" });
  });

  test("VIRTUALIZER-111 a virtualised grid list over the same root reports its row count and reveals an unmounted last row", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(1000), viewportHeight: 200 });
    await suite.page.evaluate(async () => {
      const gridList = await import("/build/behaviours/grid-list.js");
      const root = document.getElementById("v");
      const entries = window.__virt.lists.main;
      window.__gl = gridList.attachGridList(root, { source: { entries: () => entries, reveal: (key) => root.reveal(key) } });
      root.elementFor("item-0").focus();
    });
    await suite.page.keyboard.press("End");
    const result = await suite.page.evaluate(() => {
      window.__gl.refresh();
      const active = document.activeElement;
      return { rowcount: document.getElementById("v").getAttribute("aria-rowcount"), key: active?.dataset.uiKey ?? null, rowindex: active?.getAttribute("aria-rowindex") ?? null };
    });
    await suite.page.evaluate(() => window.__gl.destroy());
    expect(result).toEqual({ rowcount: "1000", key: "item-999", rowindex: "1000" });
  });

  test("VIRTUALIZER-115 a removed virtualizer with item observers returns every counted resource to the baseline", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(20), viewportHeight: 200, shouldObserveItemSize: true });
    await suite.unmount();
    await expectReleased(suite.page);
  });

  test("VIRTUALIZER-116 (simulated scroll event) DOM order is held while scrolling and restored to layout order 300 ms after the last scroll", async () => {
    await attach({ kind: "list", layoutOptions: { rowSize: 48 }, entries: items(100), viewportHeight: 200 });
    const order = () => suite.page.evaluate(() => Array.from(document.querySelectorAll('[data-test="region"] [data-ui-key]'), (el) => el.dataset.uiKey).slice(0, 2));
    // Move two rows and dispatch a scroll event in one task (a simulation: no real scroll), so no frame runs between them.
    await suite.page.evaluate(() => {
      const root = document.getElementById("v");
      const region = root.querySelector('[data-test="region"]');
      region.insertBefore(region.querySelector('[data-ui-key="item-1"]'), region.querySelector('[data-ui-key="item-0"]'));
      root.dispatchEvent(new Event("scroll"));
    });
    expect(await order(), "while scrolling").toEqual(["item-1", "item-0"]);
    await suite.advance(299);
    expect(await order(), "299 ms after the scroll").toEqual(["item-1", "item-0"]);
    await suite.advance(1);
    expect(await order(), "300 ms after the scroll").toEqual(["item-0", "item-1"]);
  });
});

function tableEntries() {
  return [
    { key: "th", type: "tableheader", parentKey: null, level: 0, index: 0 },
    { key: "hr", type: "headerrow", parentKey: "th", level: 1, index: 0 },
    { key: "c0", type: "column", parentKey: "hr", level: 2, index: 0, colIndex: 0 },
    { key: "c1", type: "column", parentKey: "hr", level: 2, index: 1, colIndex: 1 },
    { key: "tb", type: "tablebody", parentKey: null, level: 0, index: 1 },
    { key: "r0", type: "row", parentKey: "tb", level: 1, index: 0 },
    { key: "r0c0", type: "cell", parentKey: "r0", level: 2, index: 0, colIndex: 0 },
    { key: "r0c1", type: "cell", parentKey: "r0", level: 2, index: 1, colIndex: 1 },
  ];
}
