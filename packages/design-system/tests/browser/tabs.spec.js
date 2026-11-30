// Tabs family: ui-tabs, attachTabs and the native buttons, links and panels
// they enhance. Requirement IDs and case titles follow
// docs/implementation/contracts/tabs.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const INDICATOR = ["--ui-tabs-indicator-left", "--ui-tabs-indicator-top", "--ui-tabs-indicator-width", "--ui-tabs-indicator-height"];

const suite = componentFile(test, {
  entry: "/build/elements/tabs.js",
  tags: ["ui-tabs"],
  controlledClock: true,
  styleOwnership: [{ selector: '[data-ui-root="tabs"] [data-ui-part="indicator"]', properties: INDICATOR }],
  verifyReleased: expectReleased,
  // Real touch input (touchscreen.tap) needs a touch-capable context in every engine (spike: all three run it).
  contextOptions: { hasTouch: true },
});

const BEHAVIOUR = "/build/behaviours/tabs.js";
const TEXT = { a: "Alpha", b: "Beta", c: "Gamma", d: "Delta", e: "Epsilon" };

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/**
 * One `ui-tabs`. `tab` and `panel` map a key to extra attributes; `link` makes
 * the tabs `<a href>` hash links; `lazy` omits every panel but the first.
 */
function tabsHtml({
  id = "t",
  keys = ["a", "b", "c"],
  host = "",
  list = 'aria-label="Settings"',
  tab = {},
  panel = {},
  text = {},
  link = false,
  noPanel = [],
  ids = true,
  keyAttr = "data-ui-key",
  body = {},
  panelsWrap = false,
  inList = "",
  after = "",
  tag = "ui-tabs",
} = {}) {
  const tabs = keys
    .map((k) => {
      const idAttr = ids ? ` id="${id}-tab-${k}"` : "";
      const label = text[k] ?? TEXT[k] ?? k;
      return link
        ? `<a${idAttr} href="#${id}-panel-${k}" data-ui-part="tab" ${keyAttr}="${k}" ${tab[k] ?? ""}>${label}</a>`
        : `<button${idAttr} type="button" data-ui-part="tab" ${keyAttr}="${k}" ${tab[k] ?? ""}>${label}</button>`;
    })
    .join("");
  const panels = keys
    .filter((k) => !noPanel.includes(k))
    .map((k) => {
      const idAttr = ids ? ` id="${id}-panel-${k}"` : "";
      return `<div${idAttr} data-ui-part="panel" ${keyAttr}="${k}" ${panel[k] ?? ""}>${body[k] ?? `${TEXT[k] ?? k} panel`}</div>`;
    })
    .join("");
  return `<${tag} id="${id}" ${host}><div data-ui-part="list" ${list}>${tabs}${inList}</div>${panelsWrap ? `<div data-ui-part="panels">${panels}</div>` : panels}${after}</${tag}>`;
}

const RICH = {
  a: '<input name="x" id="in-a" value="start"><textarea name="t" id="ta-a">area</textarea><select name="s" id="se-a"><option value="1">One</option><option value="2">Two</option></select><input type="checkbox" name="cb" id="cb-a">',
  b: '<input name="y" id="in-b" value="b-start"><button type="button" id="btn-b">Press</button>',
  c: "<p>Plain text only</p>",
};

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "t") => page().locator(`#${id}`);
const tabEl = (key, id = "t") => page().locator(`#${id}-tab-${key}`);
const panelEl = (key, id = "t") => page().locator(`#${id}-panel-${key}`);
const readyOf = (id = "t") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");

/**
 * Runs in the page, on detached upgraded nodes, before the first connection.
 * Applies `config.all` and `config.per[id]` to each ui-tabs: a request policy,
 * an options snapshot, a lazy renderer and event recording. The log keeps one
 * string per observable event in dispatch order.
 */
const instrument = (root, config) => {
  for (const el of root.querySelectorAll("ui-tabs")) {
    const own = { ...(config.all ?? {}), ...(config.per?.[el.id] ?? {}) };
    el.__log = [];
    el.__details = [];
    el.__policy = own.policy ?? "none";
    el.__later = [];
    const log = (entry) => el.__log.push(entry);
    const detailOf = (e) => ({
      name: e.type,
      cancelable: e.cancelable,
      bubbles: e.bubbles,
      composed: e.composed,
      targetId: e.target.id,
      detail: { ...e.detail, element: undefined, view: e.detail.view ? JSON.parse(JSON.stringify(e.detail.view)) : undefined, originalEvent: e.detail.originalEvent?.type ?? null },
    });
    el.addEventListener("ui-value-request", (e) => {
      log(`request:${e.detail.value}:${e.detail.reason}`);
      el.__details.push(detailOf(e));
      const policy = el.__policy;
      if (policy === "cancel") e.preventDefault();
      else if (policy === "accept") el.options = { ...el.options, value: e.detail.value };
      else if (policy === "delayed") el.__later.push(e.detail.value);
    });
    el.addEventListener("ui-value-change", (e) => {
      log(`change:${e.detail.value}:${e.detail.reason}`);
      el.__details.push(detailOf(e));
      // The DOM must already show the committed value when the change event runs.
      const selected = [...el.querySelectorAll('[data-ui-part="tab"]')].filter((t) => t.getAttribute("aria-selected") === "true");
      el.__atChange = selected.map((t) => t.getAttribute("data-ui-key") ?? t.getAttribute("data-ui-value"));
      // A host animation started in the change listener must be seen by the presence wait.
      if (own.animateOnChange) {
        window.__anims ??= {};
        const target = document.querySelector(own.animateOnChange);
        if (target) window.__anims[own.animateOnChange] = target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600000 });
      }
    });
    el.addEventListener("ui-action", (e) => {
      log(`action:${e.detail.key}:${e.detail.reason}`);
      el.__details.push({ ...detailOf(e), isTab: e.target === e.detail.element, defaultPrevented: e.detail.originalEvent.defaultPrevented });
      if (own.router) {
        e.detail.originalEvent.preventDefault();
        el.options = { ...el.options, value: e.detail.key };
      }
    });
    el.addEventListener("ui-view-change", (e) => {
      log(`view:${e.detail.revision}:${e.detail.reason}`);
      el.__details.push(detailOf(e));
      if (own.render === "auto") el.__render(e.detail.view, e.detail.revision);
      else if (own.render === "noack") el.__render(e.detail.view, e.detail.revision, { ack: false });
      else if (own.render === "defer") setTimeout(() => el.__render(e.detail.view, e.detail.revision), 100);
    });
    if (own.watchTransitions) {
      el.__transitions = [];
      new MutationObserver((records) => {
        for (const r of records) el.__transitions.push(`${r.target.id}:${r.target.getAttribute("data-ui-transition")}`);
      }).observe(el, { subtree: true, attributes: true, attributeFilter: ["data-ui-transition"] });
    }
    // The lazy host renderer of contract 2.2.
    el.__render = (view, revision, { ack = true } = {}) => {
      const holder = el.querySelector('[data-ui-part="panels"]') ?? el;
      for (const { key, mount } of view.panels) {
        const existing = holder.querySelector(`[data-ui-part="panel"][data-ui-key="${key}"]`);
        if (mount && !existing) {
          const panel = document.createElement("section");
          panel.setAttribute("data-ui-part", "panel");
          panel.setAttribute("data-ui-key", key);
          panel.id = `${el.id}-panel-${key}`;
          panel.innerHTML = `<p>${key} panel</p><input name="note-${key}" id="note-${key}">`;
          holder.append(panel);
        } else if (!mount && existing) existing.remove();
      }
      if (ack) el.refresh({ viewRevision: revision });
    };
    if (own.options) el.options = own.options;
  }
};

/** Mount markup and instrument every ui-tabs. */
const mountTabs = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

const logOf = (id = "t") => host(id).evaluate((el) => el.__log.slice());
const detailsOf = (id = "t") => host(id).evaluate((el) => el.__details.slice());
const clearLog = (id = "t") =>
  host(id).evaluate((el) => {
    el.__log.length = 0;
    el.__details.length = 0;
  });
const requests = async (id = "t") => (await logOf(id)).filter((entry) => entry.startsWith("request:"));
const changes = async (id = "t") => (await logOf(id)).filter((entry) => entry.startsWith("change:"));
const actions = async (id = "t") => (await logOf(id)).filter((entry) => entry.startsWith("action:"));
const setPolicy = (policy, id = "t") => host(id).evaluate((el, policy) => (el.__policy = policy), policy);
const setOptions = (options, id = "t") =>
  host(id).evaluate((el, options) => {
    el.options = options;
  }, options);
const mergeOptions = (patch, id = "t") =>
  host(id).evaluate((el, patch) => {
    el.options = { ...el.options, ...patch };
  }, patch);
const later = (id = "t") => host(id).evaluate((el) => el.__later.slice());

/** The state of the tab set as a plain object. */
const snap = (id = "t") =>
  page().evaluate((id) => {
    const root = document.getElementById(id);
    const key = (el) => el.getAttribute("data-ui-key") ?? el.getAttribute("data-ui-value");
    const tabs = [...root.querySelectorAll('[data-ui-part="tab"]')];
    const panels = [...root.querySelectorAll('[data-ui-part="panel"]')];
    const active = document.activeElement;
    const activeTab = active ? tabs.find((t) => t === active) : null;
    return {
      selected: tabs.filter((t) => t.getAttribute("aria-selected") === "true").map(key),
      stop: tabs.filter((t) => t.getAttribute("tabindex") === "0").map(key),
      visible: panels.filter((p) => !p.hidden).map(key),
      hidden: panels.filter((p) => p.hidden).map(key),
      inert: panels.filter((p) => p.inert).map(key),
      focus: activeTab ? key(activeTab) : active === document.body ? "body" : (active?.id ?? active?.localName ?? null),
    };
  }, id);

/** The key of the focused tab (or what holds focus instead). */
const focusOf = async (id = "t") => (await snap(id)).focus;
const press = (...keys) => keys.reduce((p, k) => p.then(() => page().keyboard.press(k)), Promise.resolve());
const attrOf = (selector, name) => page().locator(selector).getAttribute(name);
const tokensOf = async (selector) => ((await page().locator(selector).getAttribute("data-ui-state")) ?? "").split(" ").filter(Boolean);

/** Start a long finite animation on an element; returns nothing, finish it with `finishAnim`. */
const hold = (selector, name = selector) =>
  page().evaluate(
    ([selector, name]) => {
      window.__anims ??= {};
      window.__anims[name] = document.querySelector(selector).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600000 });
    },
    [selector, name],
  );
const finishAnim = (name) => page().evaluate((name) => window.__anims[name].finish(), name);
const cancelAnim = (name) => page().evaluate((name) => window.__anims[name].cancel(), name);
const trackAnims = () => suite.trackHostCleanup(() => page().evaluate(() => delete window.__anims).catch(() => undefined));

const sentinelBefore = () => page().locator("#before-fixture");
/** Sequential focus. WebKit on macOS keeps buttons out of the Tab order, so it uses Option+Tab (decision D-043). */
const tabKey = (shift = false) =>
  page().keyboard.press(`${shift ? "Shift+" : ""}${test.info().project.name === "webkit" && process.platform === "darwin" ? "Alt+" : ""}Tab`);

// ---------------------------------------------------------------------------
// TABS-001 Manual activation is the default.
// ---------------------------------------------------------------------------

test("TABS-001 manual is the default: arrows move focus only", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await focusOf()).toBe("b");
  expect(await snap()).toMatchObject({ selected: ["a"], visible: ["a"] });
  expect(await logOf()).toEqual([]);
});

test("TABS-001 Enter activates the focused tab once", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("b").focus();
  await press("Enter");
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard"]);
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"], hidden: ["a", "c"] });
});

test("TABS-001 Space activates the focused tab once", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("b").focus();
  await press("Space");
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard"]);
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-001 a held Enter requests once", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("b").focus();
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.up("Enter");
  expect(await requests()).toEqual(["request:b:keyboard"]);
});

for (const how of ["option", "attribute"]) {
  test(`TABS-001 explicit manual behaves as the default (${how})`, async () => {
    await mountTabs(tabsHtml({ host: how === "attribute" ? 'activation="manual"' : "" }), how === "option" ? { all: { options: { activation: "manual" } } } : {});
    await readyOf();
    await tabEl("a").focus();
    await press("ArrowRight");
    expect(await focusOf()).toBe("b");
    expect((await snap()).selected).toEqual(["a"]);
    expect(await logOf()).toEqual([]);
  });
}

test("TABS-001 moving focus away and back emits nothing", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight", "ArrowLeft");
  expect(await snap()).toMatchObject({ focus: "a", selected: ["a"], stop: ["a"] });
  await press("ArrowRight");
  expect((await snap()).stop).toEqual(["b"]);
  expect(await logOf()).toEqual([]);
});

test("TABS-001 activating the selected tab requests nothing", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("a").focus();
  await press("Enter", "Space");
  expect(await logOf()).toEqual([]);
});

test("TABS-001 sequential entry lands on the tab stop", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="b"' }));
  await readyOf();
  await sentinelBefore().focus();
  await tabKey();
  expect(await focusOf()).toBe("b");
  await press("ArrowRight");
  await sentinelBefore().focus();
  await tabKey();
  expect(await focusOf()).toBe("c");
});

test("TABS-001 controlled manual: navigation requests nothing, activation requests once", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a" }, policy: "accept" } });
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await requests()).toEqual([]);
  await press("Enter");
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard"]);
  expect((await snap()).selected).toEqual(["b"]);
});

// ---------------------------------------------------------------------------
// TABS-002 Automatic activation and controlled refusal.
// ---------------------------------------------------------------------------

const AUTO = { all: { options: { activation: "automatic" } } };

test("TABS-002 automatic activation requests on navigation and commits", async () => {
  await mountTabs(tabsHtml(), AUTO);
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await logOf()).toEqual(["request:b:focus", "change:b:focus"]);
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"], focus: "b" });
});

test("TABS-002 controlled refusal keeps selection and panels consistent", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a", activation: "automatic" } } });
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await logOf()).toEqual(["request:b:focus"]);
  const s = await snap();
  expect(s).toMatchObject({ selected: ["a"], visible: ["a"], focus: "b" });
  expect(await page().getByRole("tabpanel").count()).toBe(1);
});

test("TABS-002 controlled acceptance after a delay", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a", activation: "automatic" }, policy: "delayed" } });
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect((await snap()).selected).toEqual(["a"]);
  await mergeOptions({ value: "b" });
  expect(await logOf()).toEqual(["request:b:focus", "change:b:focus"]);
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-002 controlled acceptance inside the listener", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a", activation: "automatic" }, policy: "accept" } });
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await logOf()).toEqual(["request:b:focus", "change:b:focus"]);
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-002 cancelling an uncontrolled request keeps the selection", async () => {
  await mountTabs(tabsHtml(), { all: { options: { activation: "automatic" }, policy: "cancel" } });
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await snap()).toMatchObject({ selected: ["a"], focus: "b" });
  await press("ArrowRight");
  expect(await requests()).toEqual(["request:b:focus", "request:c:focus"]);
  expect((await snap()).selected).toEqual(["a"]);
});

test("TABS-002 navigating onto the selected tab requests nothing", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="b"' }));
  await readyOf();
  await tabEl("a").focus();
  await mergeOptions({ activation: "automatic" });
  await press("ArrowRight");
  expect(await focusOf()).toBe("b");
  expect(await requests()).toEqual([]);
});

for (const [key, expected] of [
  ["Home", "a"],
  ["End", "c"],
]) {
  test(`TABS-002 Home and End request the endpoints (${key})`, async () => {
    await mountTabs(tabsHtml({ host: key === "Home" ? 'default-value="b"' : 'default-value="b"' }), AUTO);
    await readyOf();
    await tabEl("b").focus();
    await press(key);
    expect(await requests()).toEqual([`request:${expected}:focus`]);
  });
}

test("TABS-002 wrapping navigation requests the wrapped tab", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="c"' }), AUTO);
  await readyOf();
  await tabEl("c").focus();
  await press("ArrowRight");
  expect(await requests()).toEqual(["request:a:focus"]);
});

test("TABS-002 automatic activation skips disabled tabs", async () => {
  await mountTabs(tabsHtml({ tab: { b: "data-ui-disabled" } }), AUTO);
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await requests()).toEqual(["request:c:focus"]);
});

test("TABS-002 a click in automatic mode requests exactly once", async () => {
  await mountTabs(tabsHtml(), AUTO);
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  expect(await requests()).toEqual(["request:b:pointer"]);
  expect(await changes()).toEqual(["change:b:pointer"]);
});

test("TABS-002 programmatic focus does not request selection", async () => {
  await mountTabs(tabsHtml(), AUTO);
  await readyOf();
  await tabEl("b").focus();
  expect(await requests()).toEqual([]);
  expect(await snap()).toMatchObject({ stop: ["b"], selected: ["a"] });
});

test("TABS-002 automatic entry with no selection requests the entry tab", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: null, activation: "automatic" } } });
  await readyOf();
  await sentinelBefore().focus();
  await tabKey();
  expect(await focusOf()).toBe("a");
  expect(await requests()).toEqual(["request:a:focus"]);
});

test("TABS-002 manual entry with no selection requests nothing", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: null } } });
  await readyOf();
  await sentinelBefore().focus();
  await tabKey();
  expect(await focusOf()).toBe("a");
  expect(await requests()).toEqual([]);
});

test("TABS-002 typeahead follows automatic activation", async () => {
  await mountTabs(tabsHtml(), AUTO);
  await readyOf();
  await tabEl("a").focus();
  await press("g");
  expect(await requests()).toEqual(["request:c:focus"]);
});

// ---------------------------------------------------------------------------
// TABS-003 Orientation, direction, Home and End, disabled tabs.
// ---------------------------------------------------------------------------

const FIVE = ["a", "b", "c", "d", "e"];
const five = (extra = {}) => tabsHtml({ keys: FIVE, ...extra });

/** Record the default-prevented state of every keydown that reaches the document. */
const watchKeys = () => {
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      if (window.__kdListener) document.removeEventListener("keydown", window.__kdListener);
      delete window.__kdListener;
      delete window.__kd;
    }),
  );
  return page().evaluate(() => {
    window.__kd = [];
    window.__kdListener = (e) => window.__kd.push([e.key, e.defaultPrevented]);
    document.addEventListener("keydown", window.__kdListener);
  });
};
const keyLog = () => page().evaluate(() => window.__kd.slice());

test("TABS-003 horizontal LTR arrow mapping", async () => {
  await mountTabs(five());
  await readyOf();
  await watchKeys();
  await tabEl("b").focus();
  await press("ArrowRight");
  expect(await focusOf()).toBe("c");
  await press("ArrowLeft");
  expect(await focusOf()).toBe("b");
  await press("ArrowDown", "ArrowUp");
  expect(await focusOf()).toBe("b");
  expect((await keyLog()).slice(-2)).toEqual([
    ["ArrowDown", false],
    ["ArrowUp", false],
  ]);
});

test("TABS-003 horizontal RTL arrow mapping", async () => {
  await mountTabs(five({ host: 'dir="rtl"' }));
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowLeft");
  expect(await focusOf()).toBe("c");
  await press("ArrowRight");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 vertical LTR answers to all four arrows", async () => {
  await mountTabs(five({ host: 'orientation="vertical"' }));
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowDown");
  expect(await focusOf()).toBe("c");
  await press("ArrowUp");
  expect(await focusOf()).toBe("b");
  await press("ArrowRight");
  expect(await focusOf()).toBe("c");
  await press("ArrowLeft");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 vertical RTL arrow mapping", async () => {
  await mountTabs(five({ host: 'orientation="vertical" dir="rtl"' }));
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowLeft");
  expect(await focusOf()).toBe("c");
  await press("ArrowRight");
  expect(await focusOf()).toBe("b");
  await press("ArrowDown");
  expect(await focusOf()).toBe("c");
  await press("ArrowUp");
  expect(await focusOf()).toBe("b");
});

for (const orientation of ["horizontal", "vertical"]) {
  for (const dir of ["ltr", "rtl"]) {
    test(`TABS-003 Home and End select the document endpoints (${orientation} ${dir})`, async () => {
      await mountTabs(five({ host: `orientation="${orientation}" dir="${dir}"` }));
      await readyOf();
      await tabEl("c").focus();
      await press("Home");
      expect(await focusOf()).toBe("a");
      await press("End");
      expect(await focusOf()).toBe("e");
    });
  }
}

test("TABS-003 focus wraps at the end by default", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("e").focus();
  await press("ArrowRight");
  expect(await focusOf()).toBe("a");
});

test("TABS-003 focus wraps at the start by default", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowLeft");
  expect(await focusOf()).toBe("e");
});

for (const [from, key] of [
  ["e", "ArrowRight"],
  ["a", "ArrowLeft"],
]) {
  test(`TABS-003 focus stops at the ends without wrapping (${key})`, async () => {
    await mountTabs(five(), { all: { options: { shouldFocusWrap: false } } });
    await readyOf();
    await watchKeys();
      await tabEl(from).focus();
    await press(key);
    expect(await focusOf()).toBe(from);
    expect(await keyLog()).toEqual([[key, false]]);
  });
}

test("TABS-003 disabled tabs are skipped going forward", async () => {
  await mountTabs(five({ tab: { c: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowRight");
  expect(await focusOf()).toBe("d");
});

test("TABS-003 disabled tabs are skipped going backward", async () => {
  await mountTabs(five({ tab: { c: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("d").focus();
  await press("ArrowLeft");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 Home skips a disabled first tab", async () => {
  await mountTabs(five({ tab: { a: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("c").focus();
  await press("Home");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 End skips a disabled last tab", async () => {
  await mountTabs(five({ tab: { e: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("b").focus();
  await press("End");
  expect(await focusOf()).toBe("d");
});

test("TABS-003 with every tab disabled navigation does nothing", async () => {
  await mountTabs(tabsHtml({ tab: { a: "data-ui-disabled", b: "data-ui-disabled", c: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight", "End");
  expect(await focusOf()).toBe("a");
  expect(await logOf()).toEqual([]);
});

test("TABS-003 a single eligible tab does not move", async () => {
  await mountTabs(tabsHtml({ tab: { a: "data-ui-disabled", c: "data-ui-disabled" } }));
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowRight", "ArrowLeft", "Home", "End");
  expect(await focusOf()).toBe("b");
  expect(await logOf()).toEqual([]);
});

test("TABS-003 direction is read when the key is pressed", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("c").focus();
  await host().evaluate((el) => el.setAttribute("dir", "rtl"));
  await press("ArrowRight");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 changing orientation updates navigation and projections", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("b").focus();
  await press("ArrowDown");
  expect(await focusOf()).toBe("b");
  await mergeOptions({ orientation: "vertical" });
  expect(await attrOf("#t [data-ui-part=list]", "aria-orientation")).toBe("vertical");
  expect(await attrOf("#t", "data-ui-orientation")).toBe("vertical");
  await press("ArrowDown");
  expect(await focusOf()).toBe("c");
});

test("TABS-003 modifier keys: Shift navigates", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("a").focus();
  await press("Shift+ArrowRight");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 modifier keys: Ctrl, Meta and Alt do not navigate", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("a").focus();
  await watchKeys();
  await press("Control+ArrowRight", "Meta+ArrowRight", "Alt+ArrowRight");
  expect(await focusOf()).toBe("a");
  expect((await keyLog()).every(([, prevented]) => prevented === false)).toBe(true);
});

test("TABS-003 Page and Escape keys are not handled", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("b").focus();
  await press("PageUp", "PageDown", "Escape");
  expect(await focusOf()).toBe("b");
});

test("TABS-003 composing keys do not navigate", async () => {
  await mountTabs(five());
  await readyOf();
  await tabEl("a").focus();
  // SIMULATION (sim-ime): constructed composition keydowns, not an operating-system IME.
  await tabEl("a").evaluate((el) => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", isComposing: true, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Process", bubbles: true, cancelable: true }));
  });
  expect(await focusOf()).toBe("a");
});

// ---------------------------------------------------------------------------
// TABS-004 Controlled, default and invalid values.
// ---------------------------------------------------------------------------

test("TABS-004 no default selects the first tab", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["a"], visible: ["a"], stop: ["a"] });
  expect(await logOf()).toEqual([]);
});

for (const how of ["attribute", "option"]) {
  test(`TABS-004 default value selects its tab (${how})`, async () => {
    await mountTabs(tabsHtml({ host: how === "attribute" ? 'default-value="b"' : "" }), how === "option" ? { all: { options: { defaultValue: "b" } } } : {});
    await readyOf();
    expect((await snap()).selected).toEqual(["b"]);
    expect((await snap()).visible).toEqual(["b"]);
  });
}

test("TABS-004 default value selects its tab (number)", async () => {
  await mountTabs(tabsHtml({ keys: ["1", "2", "3"] }), { all: { options: { defaultValue: 2 } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["2"]);
});

test("TABS-004 an unknown default falls back to the first tab", async () => {
  await mountTabs(tabsHtml(), { all: { options: { defaultValue: "zzz" } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["a"]);
  expect(await logOf()).toEqual([]);
});

test("TABS-004 a null default is no preference", async () => {
  await mountTabs(tabsHtml(), { all: { options: { defaultValue: null } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["a"]);
});

test("TABS-004 the fallback skips disabled tabs", async () => {
  await mountTabs(tabsHtml({ tab: { a: "data-ui-disabled" } }));
  await readyOf();
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-004 a disabled default stays selected", async () => {
  await mountTabs(tabsHtml({ tab: { b: "data-ui-disabled" } }), { all: { options: { defaultValue: "b" } } });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"], stop: ["a"] });
  await expect(tabEl("b")).toHaveAttribute("aria-disabled", "true");
});

test("TABS-004 with every tab disabled the first tab is selected", async () => {
  await mountTabs(tabsHtml({ tab: { a: "data-ui-disabled", b: "data-ui-disabled", c: "data-ui-disabled" } }));
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["a"], visible: ["a"], stop: [] });
});

test("TABS-004 a controlled value selects its tab", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "c" } } });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["c"], visible: ["c"] });
});

test("TABS-004 a null controlled value selects nothing", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: null } } });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: [], visible: [], stop: ["a"] });
  for (const k of ["a", "b", "c"]) await expect(tabEl(k)).toHaveAttribute("aria-selected", "false");
});

test("TABS-004 an unknown controlled value selects nothing", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "zzz" } } });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: [], visible: [] });
});

test("TABS-004 an empty value attribute selects nothing", async () => {
  await mountTabs(tabsHtml({ host: 'value=""' }));
  await readyOf();
  expect(await snap()).toMatchObject({ selected: [], visible: [] });
});

test("TABS-004 a controlled disabled value stays selected", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "b", disabledKeys: ["b"] } } });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"] });
});

test("TABS-004 external value updates reconcile without events", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  for (const [value, selected] of [
    ["b", ["b"]],
    [null, []],
    ["c", ["c"]],
  ]) {
    await mergeOptions({ value });
    expect((await snap()).selected).toEqual(selected);
    expect((await snap()).visible).toEqual(selected);
  }
  expect(await logOf()).toEqual([]);
});

test("TABS-004 defaultValue is ignored when controlled", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a", defaultValue: "c" } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["a"]);
});

test("TABS-004 update does not re-apply defaultValue", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("b").focus();
  await press("Enter");
  await mergeOptions({ defaultValue: "c" });
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-004 value precedence: option, then attribute, then later attribute change", async () => {
  await mountTabs(tabsHtml({ host: 'value="c"' }), { all: { options: { value: "a" } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["a"]);
  await host().evaluate((el) => el.setAttribute("value", "b"));
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-004 numeric keys are strings", async () => {
  await mountTabs(tabsHtml({ keys: ["1", "2"] }), { all: { options: { value: 2 } } });
  await readyOf();
  expect((await snap()).selected).toEqual(["2"]);
});

test("TABS-004 other value types throw a TypeError", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  const message = await host().evaluate((el) => {
    try {
      el.options = { value: {} };
      return "no error";
    } catch (error) {
      return `${error.name}`;
    }
  });
  expect(message).toBe("TypeError");
  expect((await snap()).selected).toEqual(["a"]);
});

// ---------------------------------------------------------------------------
// TABS-005 Identifiers and relationships.
// ---------------------------------------------------------------------------

/** For each tab: its aria-controls and the controlled panel's aria-labelledby, by key. */
const relations = (id = "t") =>
  page().evaluate((id) => {
    const root = document.getElementById(id);
    const key = (el) => el.getAttribute("data-ui-key") ?? el.getAttribute("data-ui-value");
    const out = {};
    for (const tab of root.querySelectorAll('[data-ui-part="tab"]')) {
      const controls = tab.getAttribute("aria-controls");
      const panel = controls ? document.getElementById(controls) : null;
      out[key(tab)] = {
        controls,
        panelKey: panel ? key(panel) : null,
        labelledby: panel ? panel.getAttribute("aria-labelledby") : null,
        tabId: tab.id,
      };
    }
    return out;
  }, id);

test("TABS-005 host ids are preserved and linked", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  const r = await relations();
  for (const k of ["a", "b", "c"]) expect(r[k]).toEqual({ controls: `t-panel-${k}`, panelKey: k, labelledby: `t-tab-${k}`, tabId: `t-tab-${k}` });
});

test("TABS-005 missing ids are generated and unique", async () => {
  await mountTabs(tabsHtml({ id: "t1", ids: false }) + tabsHtml({ id: "t2", ids: false, keys: ["a", "b"] }));
  await readyOf("t1");
  await readyOf("t2");
  const ids = await page().evaluate(() => [...document.querySelectorAll("#fixture [id]")].map((el) => el.id).filter((id) => id.startsWith("ui-tabs-")));
  expect(ids.length).toBe(3 + 3 + 2 + 2);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ["t1", "t2"]) {
    const r = await relations(id);
    for (const entry of Object.values(r)) {
      expect(entry.controls).toMatch(/^ui-tabs-\d+$/);
      expect(entry.labelledby).toBe(entry.tabId);
    }
  }
});

test("TABS-005 generated ids skip ids already in use", async () => {
  await mountTabs(`<i id="ui-tabs-1"></i><i id="ui-tabs-2"></i>${tabsHtml({ ids: false })}`);
  await readyOf();
  const r = await relations();
  const ids = Object.values(r).flatMap((e) => [e.tabId, e.controls]);
  expect(ids).not.toContain("ui-tabs-1");
  expect(ids).not.toContain("ui-tabs-2");
  expect(new Set(ids).size).toBe(6);
});

test("TABS-005 two tab sets with the same keys do not cross-wire", async () => {
  await mountTabs(tabsHtml({ id: "t1", keys: ["a", "b"] }) + tabsHtml({ id: "t2", keys: ["a", "b"] }));
  await readyOf("t1");
  await readyOf("t2");
  await tabEl("b", "t1").focus();
  await press("Enter");
  expect((await snap("t1")).selected).toEqual(["b"]);
  expect((await snap("t2")).selected).toEqual(["a"]);
  const r1 = await relations("t1");
  const r2 = await relations("t2");
  expect(r1.a.controls).toBe("t1-panel-a");
  expect(r2.a.controls).toBe("t2-panel-a");
});

test("TABS-005 reordering keeps relationships and follows document order", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => {
    const list = el.querySelector('[data-ui-part="list"]');
    list.insertBefore(el.querySelector("#t-tab-c"), el.querySelector("#t-tab-a"));
    el.insertBefore(el.querySelector("#t-panel-c"), el.querySelector("#t-panel-a"));
    el.refresh();
  });
  const r = await relations();
  for (const k of ["a", "b", "c"]) expect(r[k]).toMatchObject({ controls: `t-panel-${k}`, tabId: `t-tab-${k}` });
  await tabEl("a").focus();
  await press("ArrowLeft");
  expect(await focusOf()).toBe("c");
});

test("TABS-005 removing a tab and its panel leaves the rest linked", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => {
    el.querySelector("#t-tab-b").remove();
    el.querySelector("#t-panel-b").remove();
    el.refresh();
  });
  const r = await relations();
  expect(Object.keys(r)).toEqual(["a", "c"]);
  expect(r.a.controls).toBe("t-panel-a");
  expect(r.c.controls).toBe("t-panel-c");
});

test("TABS-005 a tab without its panel has no aria-controls", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => {
    el.querySelector("#t-panel-b").remove();
    el.refresh();
  });
  await expect(tabEl("b")).not.toHaveAttribute("aria-controls", /.*/);
  await tabEl("b").focus();
  await press("Enter");
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-005 a panel added later is wired", async () => {
  await mountTabs(tabsHtml({ noPanel: ["b"] }));
  await readyOf();
  await expect(tabEl("b")).not.toHaveAttribute("aria-controls", /.*/);
  await host().evaluate((el) => {
    const panel = document.createElement("div");
    panel.id = "t-panel-b";
    panel.setAttribute("data-ui-part", "panel");
    panel.setAttribute("data-ui-key", "b");
    el.append(panel);
    el.refresh();
  });
  await expect(tabEl("b")).toHaveAttribute("aria-controls", "t-panel-b");
  await expect(panelEl("b")).toHaveAttribute("aria-labelledby", "t-tab-b");
});

test("TABS-005 a changed tab id is followed by its panel", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("a").evaluate((el) => {
    el.id = "renamed";
  });
  await expect(panelEl("a")).toHaveAttribute("aria-labelledby", "renamed");
});

test("TABS-005 renaming a key is a removal and an addition", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => {
    for (const sel of ["#t-tab-b", "#t-panel-b"]) el.querySelector(sel).setAttribute("data-ui-key", "bb");
    el.refresh();
  });
  const r = await relations();
  expect(Object.keys(r)).toEqual(["a", "bb", "c"]);
  expect(r.bb.controls).toBe("t-panel-b");
});

test("TABS-005 a panel with no tab stays hidden and inert", async () => {
  await mountTabs(tabsHtml({ after: '<div id="orphan" data-ui-part="panel" data-ui-key="z">Orphan</div>' }));
  await readyOf();
  await expect(page().locator("#orphan")).toBeHidden();
  expect(await page().locator("#orphan").evaluate((el) => el.inert)).toBe(true);
});

// ---------------------------------------------------------------------------
// TABS-006 Retained inactive panels.
// ---------------------------------------------------------------------------

const rich = (extra = {}) => tabsHtml({ body: RICH, ...extra });

test("TABS-006 inactive panels are hidden and inert", async () => {
  await mountTabs(rich());
  await readyOf();
  expect(await snap()).toMatchObject({ visible: ["a"], hidden: ["b", "c"], inert: ["b", "c"] });
});

test("TABS-006 inactive panels keep their local form values", async () => {
  await mountTabs(rich());
  await readyOf();
  await page().locator("#in-a").fill("typed");
  await page().locator("#ta-a").fill("area text");
  await page().locator("#se-a").selectOption("2");
  await page().locator("#cb-a").check();
  await tabEl("b").focus();
  await press("Enter");
  expect((await snap()).hidden).toContain("a");
  await tabEl("a").focus();
  await press("Enter");
  expect(await page().locator("#in-a").inputValue()).toBe("typed");
  expect(await page().locator("#ta-a").inputValue()).toBe("area text");
  expect(await page().locator("#se-a").inputValue()).toBe("2");
  expect(await page().locator("#cb-a").isChecked()).toBe(true);
});

const inForm = (html) => `<form id="f">${html}<button type="submit" id="go">Go</button></form>`;
const formData = () => page().evaluate(() => [...new FormData(document.getElementById("f"))].map(([k, v]) => [k, String(v)]));

test("TABS-006 a hidden panel's controls are submitted", async () => {
  await mountTabs(inForm(rich()));
  await readyOf();
  await page().locator("#in-a").fill("one");
  await tabEl("b").focus();
  await press("Enter");
  await page().locator("#in-b").fill("two");
  const data = await formData();
  expect(data).toContainEqual(["x", "one"]);
  expect(data).toContainEqual(["y", "two"]);
});

test("TABS-006 native reset restores controls in inactive panels", async () => {
  await mountTabs(inForm(rich()));
  await readyOf();
  await page().locator("#in-a").fill("changed a");
  await tabEl("b").focus();
  await press("Enter");
  await page().locator("#in-b").fill("changed b");
  await page().evaluate(() => document.getElementById("f").reset());
  expect(await page().locator("#in-a").inputValue()).toBe("start");
  expect(await page().locator("#in-b").inputValue()).toBe("b-start");
});

test("TABS-006 inactive panels are excluded from sequential focus", async () => {
  await mountTabs(rich());
  await readyOf();
  await tabEl("a").focus();
  const visited = [];
  for (let i = 0; i < 6; i++) {
    await tabKey();
    visited.push(await focusOf());
  }
  expect(visited.slice(0, 4)).toEqual(["in-a", "ta-a", "se-a", "cb-a"]);
  expect(visited).not.toContain("in-b");
  expect(visited).not.toContain("btn-b");
});

test("TABS-006 an inert panel's control cannot be focused", async () => {
  await mountTabs(rich());
  await readyOf();
  await page().locator("#in-b").evaluate((el) => el.focus());
  expect(await focusOf()).not.toBe("in-b");
});

test("TABS-006 a panel with no tabbable child is a tab stop", async () => {
  await mountTabs(rich({ host: 'default-value="c"' }));
  await readyOf();
  await expect(panelEl("c")).toHaveAttribute("tabindex", "0");
});

const TABBABLE = {
  button: '<button type="button">B</button>',
  input: '<input name="i">',
  select: '<select><option>1</option></select>',
  textarea: "<textarea></textarea>",
  link: '<a href="#nowhere">link</a>',
  contenteditable: '<span contenteditable="true">edit</span>',
};
for (const [name, markup] of Object.entries(TABBABLE)) {
  test(`TABS-006 a panel with a tabbable child is not itself a tab stop (${name})`, async () => {
    await mountTabs(tabsHtml({ body: { a: markup } }));
    await readyOf();
    await expect(panelEl("a")).not.toHaveAttribute("tabindex", /.*/);
  });
}

const NOT_TABBABLE = {
  "a disabled button": '<button type="button" disabled>x</button>',
  "a negative tabindex": '<span tabindex="-1">x</span>',
  "a hidden input": '<input type="hidden" name="h">',
  "an element inside [hidden]": '<div hidden><button type="button">x</button></div>',
};
for (const [name, markup] of Object.entries(NOT_TABBABLE)) {
  test(`TABS-006 non-tabbable content leaves the panel as the tab stop (${name})`, async () => {
    await mountTabs(tabsHtml({ body: { a: markup } }));
    await readyOf();
    await expect(panelEl("a")).toHaveAttribute("tabindex", "0");
  });
}

test("TABS-006 the panel tab stop follows added and removed controls", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await expect(panelEl("a")).toHaveAttribute("tabindex", "0");
  await panelEl("a").evaluate((el) => {
    el.insertAdjacentHTML("beforeend", '<button type="button" id="added">Added</button>');
    el.closest("ui-tabs").refresh();
  });
  await expect(panelEl("a")).not.toHaveAttribute("tabindex", /.*/);
  await page().locator("#added").evaluate((el) => {
    const root = el.closest("ui-tabs");
    el.remove();
    root.refresh();
  });
  await expect(panelEl("a")).toHaveAttribute("tabindex", "0");
});

test("TABS-006 a deselected panel gives its tabindex back (none authored)", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="c"' }));
  await readyOf();
  await expect(panelEl("c")).toHaveAttribute("tabindex", "0");
  await tabEl("a").focus();
  await press("Enter");
  await expect(panelEl("c")).not.toHaveAttribute("tabindex", /.*/);
});

test("TABS-006 a deselected panel gives its tabindex back (host authored)", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="c"', panel: { c: 'tabindex="-1"' } }));
  await readyOf();
  await expect(panelEl("c")).toHaveAttribute("tabindex", "0");
  await tabEl("a").focus();
  await press("Enter");
  await expect(panelEl("c")).toHaveAttribute("tabindex", "-1");
});

test("TABS-006 a host-authored inert is never removed", async () => {
  await mountTabs(tabsHtml({ panel: { a: "inert" } }));
  await readyOf();
  expect(await panelEl("a").evaluate((el) => el.inert)).toBe(true);
  await tabEl("b").focus();
  await press("Enter");
  await tabEl("a").focus();
  await press("Enter");
  expect(await panelEl("a").evaluate((el) => el.inert)).toBe(true);
  expect((await snap()).visible).toEqual(["a"]);
});

test("TABS-006 a host-labelled panel keeps its label", async () => {
  await mountTabs(tabsHtml({ panel: { a: 'aria-label="Mine"' } }));
  await readyOf();
  await expect(panelEl("a")).not.toHaveAttribute("aria-labelledby", /.*/);
  await expect(panelEl("b")).toHaveAttribute("aria-labelledby", "t-tab-b");
});

// ---------------------------------------------------------------------------
// TABS-007 Focus recovery when switching from inside a panel.
// ---------------------------------------------------------------------------

/** Log focus movement as `out:<id>-><related id|null>` and `in:<id>`. */
const watchFocus = async () => {
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      if (window.__fl) {
        document.removeEventListener("focusin", window.__fl.in, true);
        document.removeEventListener("focusout", window.__fl.out, true);
      }
      delete window.__fl;
      delete window.__focusLog;
    }),
  );
  await page().evaluate(() => {
    window.__focusLog = [];
    const idOf = (el) => (el ? el.id || el.localName : "null");
    window.__fl = {
      in: (e) => window.__focusLog.push(`in:${idOf(e.target)}`),
      out: (e) => window.__focusLog.push(`out:${idOf(e.target)}->${idOf(e.relatedTarget)}`),
    };
    document.addEventListener("focusin", window.__fl.in, true);
    document.addEventListener("focusout", window.__fl.out, true);
  });
};
const focusLog = () => page().evaluate(() => window.__focusLog.slice());

test("TABS-007 a host switch moves focus out of the outgoing panel first", async () => {
  await mountTabs(rich(), { all: { options: { value: "a" } } });
  await readyOf();
  await page().locator("#in-a").focus();
  await watchFocus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("b");
  const log = await focusLog();
  expect(log).toContain("out:in-a->t-tab-b");
  expect(log.some((entry) => entry.endsWith("->null") || entry.endsWith("->body"))).toBe(false);
  expect(await snap()).toMatchObject({ visible: ["b"], inert: ["a", "c"] });
});

test("TABS-007 clicking another tab from inside a panel", async () => {
  await mountTabs(rich());
  await readyOf();
  await page().locator("#in-a").focus();
  await pointerPress(page(), tabEl("b"));
  expect(await focusOf()).toBe("b");
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-007 keyboard switching needs no recovery", async () => {
  await mountTabs(rich());
  await readyOf();
  await page().locator("#in-a").focus();
  await tabKey(true);
  expect(await focusOf()).toBe("a");
  await press("ArrowRight", "Enter");
  expect(await snap()).toMatchObject({ selected: ["b"], focus: "b" });
});

test("TABS-007 recovery falls back to the tab stop", async () => {
  await mountTabs(rich(), { all: { options: { value: "a", disabledKeys: ["b"] } } });
  await readyOf();
  await page().locator("#in-a").focus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("a");
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-007 recovery never steals focus from outside", async () => {
  await mountTabs(rich(), { all: { options: { value: "a" } } });
  await readyOf();
  await page().locator("#after-fixture").focus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("after-fixture");
});

test("TABS-007 a focused tab keeps focus across a switch", async () => {
  await mountTabs(rich(), { all: { options: { value: "a" } } });
  await readyOf();
  await tabEl("c").focus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("c");
});

test("TABS-007 recovery happens before the exit presence ends", async () => {
  trackAnims();
  await mountTabs(rich(), { all: { options: { value: "a" } } });
  await readyOf();
  await hold("#t-panel-a", "a");
  await page().locator("#in-a").focus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("b");
  expect(await snap()).toMatchObject({ visible: ["a", "b"], inert: ["a", "c"] });
  await expect(panelEl("a")).toHaveAttribute("data-ui-transition", "exiting");
  await finishAnim("a");
  await expect(panelEl("a")).toBeHidden();
});

test("TABS-007 a refused switch moves nothing", async () => {
  await mountTabs(rich(), { all: { options: { value: "a" } } });
  await readyOf();
  await page().locator("#in-a").focus();
  await tabEl("b").evaluate((el) => el.click());
  expect(await requests()).toEqual(["request:b:virtual"]);
  expect(await focusOf()).toBe("in-a");
});

test("TABS-007 removing the selected tab from under focus", async () => {
  await mountTabs(rich());
  await readyOf();
  await page().locator("#in-a").focus();
  await host().evaluate((el) => {
    el.querySelector("#t-tab-a").remove();
    el.refresh();
  });
  expect(await focusOf()).toBe("b");
  expect((await snap()).selected).toEqual(["b"]);
});

// ---------------------------------------------------------------------------
// TABS-008 Link tabs.
// ---------------------------------------------------------------------------

const links = (extra = {}) => tabsHtml({ link: true, ...extra });
const hashOf = () => page().evaluate(() => location.hash);
const trackHash = () => suite.trackHostCleanup(() => page().evaluate(() => history.replaceState(null, "", location.pathname + location.search)));

/** A document listener that records `defaultPrevented` of each click it sees, then cancels the click. */
const cancelClicks = async () => {
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      document.removeEventListener("click", window.__cc);
      delete window.__cc;
      delete window.__ccLog;
    }),
  );
  await page().evaluate(() => {
    window.__ccLog = [];
    window.__cc = (e) => {
      window.__ccLog.push(e.defaultPrevented);
      e.preventDefault();
    };
    document.addEventListener("click", window.__cc);
  });
};
const cancelLog = () => page().evaluate(() => window.__ccLog.slice());
const simClick = (selector, init = {}) =>
  page().locator(selector).evaluate((el, init) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init })), init);

test("TABS-008 a plain click requests once, acts once and navigates", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  expect(await logOf()).toEqual(["request:b:pointer", "change:b:pointer", "action:b:pointer"]);
  expect(await hashOf()).toBe("#t-panel-b");
  const [action] = (await detailsOf()).filter((d) => d.name === "ui-action");
  expect(action.defaultPrevented).toBe(false);
});

test("TABS-008 ui-action carries the declared detail", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  const [action] = (await detailsOf()).filter((d) => d.name === "ui-action");
  expect(action).toMatchObject({ bubbles: true, composed: true, cancelable: false, isTab: true, targetId: "t-tab-b" });
  expect(action.detail).toMatchObject({ key: "b", reason: "pointer", shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, originalEvent: "click" });
  expect(action.detail.href).toMatch(/#t-panel-b$/);
});

test("TABS-008 request, change, then action", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await tabEl("b").focus();
  await press("Enter");
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard", "action:b:keyboard"]);
});

for (const [name, init] of [
  ["Ctrl", { ctrlKey: true }],
  ["Meta", { metaKey: true }],
  ["Shift", { shiftKey: true }],
  ["Alt", { altKey: true }],
]) {
  test(`TABS-008 modified clicks act without selecting (${name})`, async () => {
    await mountTabs(links());
    await readyOf();
    await cancelClicks();
    // SIMULATION (sim-pointer): an untrusted click carrying a modifier key.
    await simClick("#t-tab-b", init);
    expect(await requests()).toEqual([]);
    expect(await actions()).toEqual(["action:b:virtual"]);
    const [action] = (await detailsOf()).filter((d) => d.name === "ui-action");
    expect(Object.values({ ctrl: action.detail.ctrlKey, meta: action.detail.metaKey, shift: action.detail.shiftKey, alt: action.detail.altKey }).filter(Boolean)).toHaveLength(1);
    expect(await cancelLog()).toEqual([false]);
  });
}

test("TABS-008 a blank-target link acts without selecting", async () => {
  await mountTabs(links({ tab: { b: 'target="_blank"' } }));
  await readyOf();
  await cancelClicks();
  await simClick("#t-tab-b");
  expect(await requests()).toEqual([]);
  expect(await actions()).toHaveLength(1);
  expect(await cancelLog()).toEqual([false]);
});

test("TABS-008 a download link acts without selecting", async () => {
  await mountTabs(links({ tab: { b: "download" } }));
  await readyOf();
  await cancelClicks();
  await simClick("#t-tab-b");
  expect(await requests()).toEqual([]);
  expect(await actions()).toHaveLength(1);
});

test("TABS-008 Enter on a link tab activates once", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await tabEl("c").focus();
  await press("Enter");
  expect(await requests()).toEqual(["request:c:keyboard"]);
  expect(await actions()).toEqual(["action:c:keyboard"]);
  expect(await hashOf()).toBe("#t-panel-c");
});

test("TABS-008 Space on a link tab activates once", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await tabEl("c").focus();
  const scroll = await page().evaluate(() => window.scrollY);
  await press("Space");
  expect(await requests()).toEqual(["request:c:keyboard"]);
  expect(await actions()).toEqual(["action:c:keyboard"]);
  expect(await page().evaluate(() => window.scrollY)).toBe(scroll);
});

test("TABS-008 a held Space on a link tab activates once", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await tabEl("c").focus();
  await page().keyboard.down("Space");
  await page().keyboard.down("Space");
  await page().keyboard.up("Space");
  expect(await requests()).toEqual(["request:c:keyboard"]);
  expect(await actions()).toEqual(["action:c:keyboard"]);
});

test("TABS-008 activating the selected link requests nothing", async () => {
  trackHash();
  await mountTabs(links());
  await readyOf();
  await tabEl("a").focus();
  await press("Enter");
  expect(await requests()).toEqual([]);
  expect(await actions()).toEqual(["action:a:keyboard"]);
  expect(await hashOf()).toBe("#t-panel-a");
});

test("TABS-008 automatic link tabs request on arrows and navigate on Enter", async () => {
  trackHash();
  await mountTabs(links(), AUTO);
  await readyOf();
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await logOf()).toEqual(["request:b:focus", "change:b:focus"]);
  expect(await hashOf()).toBe("");
  await press("Enter");
  expect(await requests()).toEqual(["request:b:focus"]);
  expect(await actions()).toEqual(["action:b:keyboard"]);
  expect(await hashOf()).toBe("#t-panel-b");
});

test("TABS-008 refusing selection does not stop navigation", async () => {
  trackHash();
  await mountTabs(links(), { all: { options: { value: "a" } } });
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  expect(await logOf()).toEqual(["request:b:pointer", "action:b:pointer"]);
  expect(await hashOf()).toBe("#t-panel-b");
  expect((await snap()).selected).toEqual(["a"]);
});

test("TABS-008 a router can cancel the click from ui-action", async () => {
  trackHash();
  await mountTabs(links(), { all: { options: { value: "a" }, router: true } });
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  expect(await hashOf()).toBe("");
  expect(await logOf()).toEqual(["request:b:pointer", "action:b:pointer", "change:b:pointer"]);
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-008 a disabled link tab does nothing (pointer)", async () => {
  trackHash();
  await mountTabs(links({ tab: { b: 'aria-disabled="true"' } }));
  await readyOf();
  await pointerPress(page(), tabEl("b"));
  expect(await logOf()).toEqual([]);
  expect(await hashOf()).toBe("");
  expect(await focusOf()).not.toBe("b");
});

test("TABS-008 a disabled link tab does nothing (Enter)", async () => {
  trackHash();
  await mountTabs(links({ tab: { b: 'aria-disabled="true"' } }));
  await readyOf();
  await tabEl("b").evaluate((el) => el.focus());
  await press("Enter");
  expect(await logOf()).toEqual([]);
  expect(await hashOf()).toBe("");
});

test("TABS-008 link tabs keep their href and gain tab semantics", async () => {
  await mountTabs(links());
  await readyOf();
  await expect(tabEl("b")).toHaveAttribute("role", "tab");
  await expect(tabEl("b")).toHaveAttribute("href", "#t-panel-b");
  await expect(tabEl("a")).toHaveAttribute("aria-selected", "true");
  await expect(page().locator("#t [data-ui-part=list]")).toHaveAttribute("role", "tablist");
});

test("TABS-008 a middle click is not handled", async () => {
  await mountTabs(links());
  await readyOf();
  await cancelClicks();
  // SIMULATION (sim-pointer): an auxiliary-button click, which browsers report as `auxclick`.
  await tabEl("b").evaluate((el) => el.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 })));
  expect(await logOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TABS-009 Presence: interrupted enter and exit, A-B-A, stale completion.
// ---------------------------------------------------------------------------

const transitionOf = (key, id = "t") => page().locator(`#${id}-panel-${key}`).getAttribute("data-ui-transition");
const panelsOf = (id = "t") => snap(id);
const select = async (key, from) => {
  await tabEl(key).focus();
  await press("Enter");
};

test("TABS-009 an exiting panel stays visible and inert until its animation ends", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["a", "b"], inert: ["a", "c"] });
  expect(await transitionOf("a")).toBe("exiting");
});

test("TABS-009 finishing the exit hides the panel", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await finishAnim("a");
  await expect(panelEl("a")).toBeHidden();
  expect(await transitionOf("a")).toBeNull();
  expect((await snap()).visible).toEqual(["b"]);
});

test("TABS-009 an entering panel carries the transition until its animation ends", async () => {
  trackAnims();
  await mountTabs(tabsHtml(), { all: { animateOnChange: "#t-panel-b" } });
  await readyOf();
  await select("b");
  expect(await transitionOf("b")).toBe("entering");
  await finishAnim("#t-panel-b");
  await expect(panelEl("b")).not.toHaveAttribute("data-ui-transition", /.*/);
});

test("TABS-009 selection never waits for animation", async () => {
  trackAnims();
  await mountTabs(tabsHtml(), { all: { animateOnChange: "#t-panel-b" } });
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  expect(await snap()).toMatchObject({ selected: ["b"], stop: ["b"] });
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard"]);
  expect(await host().evaluate((el) => el.__atChange)).toEqual(["b"]);
  expect(await transitionOf("a")).toBe("exiting");
  expect(await transitionOf("b")).toBe("entering");
});

test("TABS-009 A to B to A cancels the exit of A", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await select("a");
  expect(await snap()).toMatchObject({ selected: ["a"], visible: ["a"], inert: ["b", "c"] });
  expect(await transitionOf("a")).toBe("entering");
  expect(await panelEl("a").evaluate((el) => el.inert)).toBe(false);
});

test("TABS-009 a stale exit completion cannot hide the re-selected panel", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await select("a");
  await finishAnim("a");
  await expect(panelEl("a")).not.toHaveAttribute("data-ui-transition", /.*/);
  expect(await snap()).toMatchObject({ selected: ["a"], visible: ["a"] });
});

for (const order of [
  ["a", "b", "c"],
  ["c", "b", "a"],
]) {
  test(`TABS-009 an A-B-C-B chain ends with only B shown (finishing ${order.join("")})`, async () => {
    trackAnims();
    await mountTabs(tabsHtml());
    await readyOf();
    for (const k of ["a", "b", "c"]) await hold(`#t-panel-${k}`, k);
    await select("b");
    await select("c");
    await select("b");
    expect((await snap()).selected).toEqual(["b"]);
    for (const k of order) await finishAnim(k);
    await expect(panelEl("a")).toBeHidden();
    await expect(panelEl("c")).toBeHidden();
    expect(await snap()).toMatchObject({ visible: ["b"], inert: ["a", "c"] });
    await expect(panelEl("b")).not.toHaveAttribute("data-ui-transition", /.*/);
  });
}

for (const order of ["exit first", "entry first"]) {
  test(`TABS-009 enter and exit may finish in either order (${order})`, async () => {
    trackAnims();
    await mountTabs(tabsHtml(), { all: { animateOnChange: "#t-panel-b" } });
    await readyOf();
    await hold("#t-panel-a", "a");
    await select("b");
    const sequence = order === "exit first" ? ["a", "#t-panel-b"] : ["#t-panel-b", "a"];
    for (const name of sequence) await finishAnim(name);
    await expect(panelEl("a")).toBeHidden();
    expect(await snap()).toMatchObject({ visible: ["b"] });
    await expect(panelEl("b")).not.toHaveAttribute("data-ui-transition", /.*/);
  });
}

test("TABS-009 a cancelled animation completes the exit", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await cancelAnim("a");
  await expect(panelEl("a")).toBeHidden();
});

test("TABS-009 infinite animations do not hold an exit", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await panelEl("a").evaluate((el) => el.animate([{ opacity: 1 }, { opacity: 0.5 }], { duration: 1000, iterations: Number.POSITIVE_INFINITY }));
  await select("b");
  await expect(panelEl("a")).toBeHidden();
});

test("TABS-009 without animations the switch completes immediately", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("b");
  expect(await snap()).toMatchObject({ visible: ["b"], hidden: ["a", "c"], inert: ["a", "c"] });
  expect(await transitionOf("a")).toBeNull();
});

test("TABS-009 the exit waits for animations on descendants", async () => {
  trackAnims();
  await mountTabs(tabsHtml({ body: { a: '<span id="child">child</span>' } }));
  await readyOf();
  await hold("#child", "child");
  await select("b");
  expect(await transitionOf("a")).toBe("exiting");
  await finishAnim("child");
  await expect(panelEl("a")).toBeHidden();
});

test("TABS-009 a host update during an exit starts a new commit", async () => {
  trackAnims();
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  await hold("#t-panel-a", "a");
  await mergeOptions({ value: "b" });
  await mergeOptions({ value: "c" });
  expect(await snap()).toMatchObject({ selected: ["c"], visible: ["a", "c"] });
  await expect(panelEl("b")).toBeHidden();
  expect(await transitionOf("a")).toBe("exiting");
});

test("TABS-009 a late animation finish after removal changes nothing", async () => {
  trackAnims();
  await mountTabs(tabsHtml());
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await host().evaluate((el) => el.remove());
  await finishAnim("a");
  expect(await page().locator("#t").count()).toBe(0);
});

test("TABS-009 a refused request starts no presence", async () => {
  trackAnims();
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  expect(await requests()).toEqual(["request:b:keyboard"]);
  expect(await transitionOf("a")).toBeNull();
  expect(await panelEl("a").evaluate((el) => el.inert)).toBe(false);
});

test("TABS-009 the initially selected panel does not enter", async () => {
  await mountTabs(tabsHtml(), { all: { watchTransitions: true } });
  await readyOf();
  expect(await host().evaluate((el) => el.__transitions)).toEqual([]);
});

// ---------------------------------------------------------------------------
// TABS-010 The selection indicator does not delay or rewrite selection.
// ---------------------------------------------------------------------------

const indicatorTabs = (extra = {}) => tabsHtml({ inList: '<span id="ind" data-ui-part="indicator"></span>', ...extra });
const indicatorValues = () =>
  page().locator("#ind").evaluate((el, names) => names.map((n) => el.style.getPropertyValue(n)), INDICATOR);
/** The selected tab's box relative to the list, measured in the page. */
const measured = (key, id = "t") =>
  page().evaluate(
    ([key, id]) => {
      const list = document.querySelector(`#${id} [data-ui-part="list"]`);
      const tab = document.getElementById(`${id}-tab-${key}`);
      const l = list.getBoundingClientRect();
      const t = tab.getBoundingClientRect();
      return [t.left - l.left - list.clientLeft + list.scrollLeft, t.top - l.top - list.clientTop + list.scrollTop, t.width, t.height];
    },
    [key, id],
  );
const expectGeometry = async (key, id = "t") => {
  const expected = await measured(key, id);
  const actual = (await indicatorValues()).map((v) => Number.parseFloat(v));
  expect(actual.length).toBe(4);
  for (let i = 0; i < 4; i++) expect(Math.abs(actual[i] - expected[i])).toBeLessThan(0.05);
};

test("TABS-010 an indicator animation does not delay selection or presence", async () => {
  trackAnims();
  await mountTabs(indicatorTabs());
  await readyOf();
  await hold("#ind", "ind");
  await select("b");
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"] });
  expect(await changes()).toEqual(["change:b:keyboard"]);
});

test("TABS-010 a finished indicator animation changes nothing", async () => {
  trackAnims();
  await mountTabs(indicatorTabs());
  await readyOf();
  await hold("#ind", "ind");
  await select("b");
  await clearLog();
  await finishAnim("ind");
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"] });
  expect(await logOf()).toEqual([]);
});

for (const key of ["a", "b", "c"]) {
  test(`TABS-010 the indicator properties follow the selected tab (${key})`, async () => {
    await mountTabs(indicatorTabs({ host: `default-value="${key}"` }));
    await readyOf();
    await expectGeometry(key);
  });
}

test("TABS-010 the indicator is written after selection", async () => {
  await mountTabs(indicatorTabs());
  await readyOf();
  await page().evaluate(() => {
    window.__order = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) window.__order.push(`${r.target.id}:${r.attributeName}`);
    });
    observer.observe(document.getElementById("t"), { subtree: true, attributes: true, attributeFilter: ["aria-selected", "style"] });
    window.__orderObserver = observer;
  });
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      window.__orderObserver?.disconnect();
      delete window.__orderObserver;
      delete window.__order;
    }),
  );
  await select("b");
  const order = await page().evaluate(() => window.__order.slice());
  const selected = order.indexOf("t-tab-b:aria-selected");
  const styled = order.indexOf("ind:style");
  expect(selected).toBeGreaterThanOrEqual(0);
  expect(styled).toBeGreaterThan(selected);
});

test("TABS-010 no selected tab means no indicator properties", async () => {
  await mountTabs(indicatorTabs(), { all: { options: { value: "a" } } });
  await readyOf();
  expect((await indicatorValues()).every(Boolean)).toBe(true);
  await mergeOptions({ value: null });
  expect(await indicatorValues()).toEqual(["", "", "", ""]);
});

test("TABS-010 without an indicator part nothing is written", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("b");
  expect(await page().locator("#fixture [style]").count()).toBe(0);
});

test("TABS-010 rapid switching leaves the last tab's geometry", async () => {
  await mountTabs(indicatorTabs());
  await readyOf();
  await tabEl("b").focus();
  await press("Enter", "ArrowRight", "Enter", "ArrowLeft", "ArrowLeft", "Enter");
  expect((await snap()).selected).toEqual(["a"]);
  await expectGeometry("a");
});

// ---------------------------------------------------------------------------
// TABS-011 Lazy versus retained panel presence (the host-renderer interface).
// ---------------------------------------------------------------------------

const lazy = (extra = {}) =>
  tabsHtml({ host: 'panel-mount="selected"', noPanel: ["b", "c"], panelsWrap: true, body: { a: '<input id="note-a" name="note-a">' }, ...extra });
const LAZY = { all: { render: "auto" } };
/** Apply a recorded descriptor revision to the DOM, optionally acknowledging it. */
const applyRevision = (revision, ack = true, id = "t") =>
  host(id).evaluate(
    (el, [revision, ack]) => {
      const entry = el.__details.find((d) => d.name === "ui-view-change" && d.detail.revision === revision);
      el.__render(entry.detail.view, revision, { ack });
    },
    [revision, ack],
  );
const viewLog = async (id = "t") => (await logOf(id)).filter((entry) => entry.startsWith("view:"));
const readout = (name, id = "t") => host(id).evaluate((el, name) => el[name], name);

test("TABS-011 retained mode publishes no descriptor", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("b");
  expect(await viewLog()).toEqual([]);
  expect(await readout("viewRevision")).toBe(0);
});

test("TABS-011 lazy mode publishes the initial descriptor", async () => {
  await mountTabs(lazy(), LAZY);
  await readyOf();
  expect(await viewLog()).toEqual(["view:1:initial"]);
  const [view] = (await detailsOf()).filter((d) => d.name === "ui-view-change");
  expect(view.detail.view).toEqual({
    selectedKey: "a",
    panels: [
      { key: "a", mount: true, phase: "selected" },
      { key: "b", mount: false, phase: "inactive" },
      { key: "c", mount: false, phase: "inactive" },
    ],
  });
});

test("TABS-011 lazy switching mounts the new panel and unmounts the old one after its exit", async () => {
  trackAnims();
  await mountTabs(lazy(), LAZY);
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  expect(await viewLog()).toEqual(["view:1:initial", "view:2:selection"]);
  expect(await page().locator("#t [data-ui-part=panel]").evaluateAll((els) => els.map((e) => e.getAttribute("data-ui-key")))).toEqual(["a", "b"]);
  await finishAnim("a");
  await expect(panelEl("a")).toHaveCount(0);
  expect(await viewLog()).toEqual(["view:1:initial", "view:2:selection", "view:3:presence"]);
  expect(await readout("acknowledgedRevision")).toBe(3);
  expect((await snap()).visible).toEqual(["b"]);
});

test("TABS-011 an unmounted panel loses its local state", async () => {
  await mountTabs(lazy(), LAZY);
  await readyOf();
  await page().locator("#note-a").fill("typed");
  await select("b");
  await select("a");
  await expect(page().locator("#note-a")).toHaveValue("");
});

test("TABS-011 a force-mounted panel keeps its local state", async () => {
  await mountTabs(lazy(), { all: { render: "auto", options: { forceMountKeys: ["a"] } } });
  await readyOf();
  await page().locator("#note-a").fill("typed");
  await select("b");
  expect(await snap()).toMatchObject({ hidden: ["a"], inert: ["a"], visible: ["b"] });
  await select("a");
  await expect(page().locator("#note-a")).toHaveValue("typed");
});

test("TABS-011 focus leaves a lazily unmounted panel first", async () => {
  await mountTabs(lazy(), { all: { render: "auto", options: { value: "a" } } });
  await readyOf();
  await page().locator("#note-a").focus();
  await watchFocus();
  await mergeOptions({ value: "b" });
  expect(await focusOf()).toBe("b");
  expect((await focusLog()).some((entry) => entry.endsWith("->null") || entry.endsWith("->body"))).toBe(false);
  await expect(panelEl("a")).toHaveCount(0);
});

test("TABS-011 an obsolete acknowledgement is ignored", async () => {
  await mountTabs(lazy());
  await readyOf();
  await select("b");
  expect(await viewLog()).toEqual(["view:1:initial", "view:2:selection", "view:3:presence"]);
  await applyRevision(2, false);
  await host().evaluate((el) => el.refresh({ viewRevision: 2 }));
  expect(await readout("acknowledgedRevision")).toBe(0);
});

test("TABS-011 the current acknowledgement is recorded", async () => {
  await mountTabs(lazy());
  await readyOf();
  await select("b");
  await host().evaluate((el) => el.refresh({ viewRevision: 3 }));
  expect(await readout("acknowledgedRevision")).toBe(3);
  expect(await viewLog()).toHaveLength(3);
});

test("TABS-011 a stale render is tolerated and corrected by the next", async () => {
  await mountTabs(lazy());
  await readyOf();
  await select("b"); // rev 2 (b selected, a exiting), rev 3 (a unmounted)
  await applyRevision(2); // the host renders panel b
  await select("a"); // rev 4 (a selected, b exiting), rev 5 (b unmounted)
  expect(await viewLog()).toEqual(["view:1:initial", "view:2:selection", "view:3:presence", "view:4:selection", "view:5:presence"]);
  await applyRevision(3); // late: removes panel a, acknowledges an obsolete revision
  expect(await readout("acknowledgedRevision")).toBe(0);
  await expect(tabEl("a")).toHaveAttribute("aria-selected", "true");
  await expect(tabEl("a")).not.toHaveAttribute("aria-controls", /.*/);
  await applyRevision(5);
  await expect(tabEl("a")).toHaveAttribute("aria-controls", "t-panel-a");
  expect(await readout("acknowledgedRevision")).toBe(5);
  expect((await snap()).visible).toEqual(["a"]);
});

test("TABS-011 Tabs does not wait for acknowledgement", async () => {
  await mountTabs(lazy(), { all: { render: "noack" } });
  await readyOf();
  await select("b");
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"] });
  await expect(tabEl("b")).toHaveAttribute("aria-controls", "t-panel-b");
  expect(await readout("acknowledgedRevision")).toBe(0);
});

test("TABS-011 a late panel is wired and enters on arrival", async () => {
  await mountTabs(lazy(), { all: { render: "defer" } });
  await readyOf();
  await select("b");
  expect((await snap()).selected).toEqual(["b"]);
  await expect(tabEl("b")).not.toHaveAttribute("aria-controls", /.*/);
  await suite.advance(100);
  await expect(tabEl("b")).toHaveAttribute("aria-controls", "t-panel-b");
  await expect(panelEl("b")).toHaveAttribute("aria-labelledby", "t-tab-b");
  expect((await snap()).visible).toEqual(["b"]);
});

test("TABS-011 removing an exiting panel early settles its exit", async () => {
  trackAnims();
  await mountTabs(lazy(), LAZY);
  await readyOf();
  await hold("#t-panel-a", "a");
  await select("b");
  await panelEl("a").evaluate((el) => el.remove());
  await host().evaluate((el) => el.refresh());
  const views = (await detailsOf()).filter((d) => d.name === "ui-view-change");
  const last = views.at(-1).detail.view.panels.find((p) => p.key === "a");
  expect(last).toEqual({ key: "a", mount: false, phase: "inactive" });
});

test("TABS-011 switching panelMount to selected publishes a descriptor", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await mergeOptions({ panelMount: "selected" });
  expect(await viewLog()).toEqual(["view:1:options"]);
});

test("TABS-011 switching panelMount back to retained stops publishing", async () => {
  await mountTabs(lazy(), LAZY);
  await readyOf();
  await mergeOptions({ panelMount: "retained" });
  await select("b");
  expect(await viewLog()).toEqual(["view:1:initial"]);
});

// ---------------------------------------------------------------------------
// TABS-012 Scripted variants: upgrade, late parts, complete options, synchronous reconciliation.
// ---------------------------------------------------------------------------

test("TABS-012 options assigned before upgrade are recovered", async () => {
  await suite.mount(tabsHtml({ tag: "ui-test-tabs-upgrade" }), (fixture) =>
    fixture.evaluate((root) => {
      const el = root.querySelector("ui-test-tabs-upgrade");
      el.__log = [];
      el.addEventListener("ui-value-request", (e) => el.__log.push(`request:${e.detail.value}:${e.detail.reason}`));
      el.options = { value: "b", activation: "automatic" };
    }),
  );
  await page().evaluate(async (url) => {
    const { TabsElement } = await import(url);
    customElements.define("ui-test-tabs-upgrade", class extends TabsElement {});
  }, "/build/elements/tabs.js");
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await snap()).selected).toEqual(["b"]);
  expect(await host().evaluate((el) => Object.prototype.hasOwnProperty.call(el, "options"))).toBe(false);
  await tabEl("b").focus();
  await press("ArrowLeft");
  expect(await host().evaluate((el) => el.__log)).toEqual(["request:a:focus"]);
});

test("TABS-012 a late list part makes the element ready", async () => {
  await mountTabs('<ui-tabs id="t"><p>no list yet</p></ui-tabs>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => {
    el.insertAdjacentHTML("beforeend", '<div data-ui-part="list" aria-label="x"><button type="button" id="t-tab-a" data-ui-part="tab" data-ui-key="a">A</button></div>');
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await expect(tabEl("a")).toHaveAttribute("role", "tab");
});

test("TABS-012 tabs added after readiness are wired without announcing", async () => {
  await mountTabs('<ui-tabs id="t"><div data-ui-part="list" aria-label="x"></div></ui-tabs>');
  await readyOf();
  expect(await tokensOf("#t")).toEqual(["empty"]);
  await host().evaluate((el) => {
    el.querySelector('[data-ui-part="list"]').innerHTML =
      '<button type="button" id="t-tab-a" data-ui-part="tab" data-ui-key="a">A</button><button type="button" id="t-tab-b" data-ui-part="tab" data-ui-key="b">B</button>';
    el.insertAdjacentHTML("beforeend", '<div id="t-panel-a" data-ui-part="panel" data-ui-key="a">A</div><div id="t-panel-b" data-ui-part="panel" data-ui-key="b">B</div>');
  });
  await expect(tabEl("a")).toHaveAttribute("aria-selected", "true");
  expect(await snap()).toMatchObject({ visible: ["a"], hidden: ["b"] });
  expect(await tokensOf("#t")).toEqual([]);
  expect(await logOf()).toEqual([]);
});

test("TABS-012 panels added after tabs are wired", async () => {
  await mountTabs(tabsHtml({ noPanel: ["a", "b", "c"] }));
  await readyOf();
  await expect(tabEl("a")).not.toHaveAttribute("aria-controls", /.*/);
  await host().evaluate((el) => el.insertAdjacentHTML("beforeend", '<div id="t-panel-a" data-ui-part="panel" data-ui-key="a">A</div>'));
  await expect(tabEl("a")).toHaveAttribute("aria-controls", "t-panel-a");
  await expect(panelEl("a")).toBeVisible();
});

test("TABS-012 a new options snapshot replaces the old one completely", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await setOptions({ activation: "automatic", orientation: "vertical", disabledKeys: ["b"] });
  await expect(tabEl("b")).toHaveAttribute("aria-disabled", "true");
  await setOptions({});
  await expect(tabEl("b")).not.toHaveAttribute("aria-disabled", /.*/);
  await expect(page().locator("#t [data-ui-part=list]")).toHaveAttribute("aria-orientation", "horizontal");
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await requests()).toEqual([]);
});

test("TABS-012 setting options reconciles synchronously", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  const selected = await host().evaluate((el) => {
    el.options = { value: "b" };
    return document.getElementById("t-tab-b").getAttribute("aria-selected");
  });
  expect(selected).toBe("true");
});

test("TABS-012 refresh reconciles synchronously", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  const role = await host().evaluate((el) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "t-tab-new";
    button.setAttribute("data-ui-part", "tab");
    button.setAttribute("data-ui-key", "new");
    el.querySelector('[data-ui-part="list"]').append(button);
    el.refresh();
    return button.getAttribute("role");
  });
  expect(role).toBe("tab");
});

test("TABS-012 option changes emit no events", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await mergeOptions({ activation: "automatic" });
  await mergeOptions({ orientation: "vertical" });
  await mergeOptions({ disabledKeys: ["c"] });
  await host().evaluate((el) => {
    el.setAttribute("orientation", "horizontal");
    el.setAttribute("default-value", "b");
    el.toggleAttribute("disabled");
  });
  expect(await logOf()).toEqual([]);
});

test("TABS-012 scalar attributes update their option and revert on removal (orientation)", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => el.setAttribute("orientation", "vertical"));
  expect(await attrOf("#t [data-ui-part=list]", "aria-orientation")).toBe("vertical");
  await host().evaluate((el) => el.removeAttribute("orientation"));
  expect(await attrOf("#t [data-ui-part=list]", "aria-orientation")).toBe("horizontal");
});

test("TABS-012 scalar attributes update their option and revert on removal (activation)", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => el.setAttribute("activation", "automatic"));
  await tabEl("a").focus();
  await press("ArrowRight");
  expect(await requests()).toEqual(["request:b:focus"]);
  await host().evaluate((el) => el.removeAttribute("activation"));
  await clearLog();
  await press("ArrowRight");
  expect(await requests()).toEqual([]);
});

test("TABS-012 scalar attributes update their option and revert on removal (disabled)", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => el.setAttribute("disabled", ""));
  expect(await tokensOf("#t")).toEqual(["disabled"]);
  await expect(tabEl("b")).toHaveAttribute("aria-disabled", "true");
  await host().evaluate((el) => el.removeAttribute("disabled"));
  expect(await tokensOf("#t")).toEqual([]);
  await expect(tabEl("b")).not.toHaveAttribute("aria-disabled", /.*/);
});

test("TABS-012 scalar attributes update their option and revert on removal (panel-mount)", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => el.setAttribute("panel-mount", "selected"));
  expect(await viewLog()).toEqual(["view:1:options"]);
  await host().evaluate((el) => el.removeAttribute("panel-mount"));
  await select("b");
  expect(await viewLog()).toEqual(["view:1:options"]);
});

test("TABS-012 scalar attributes update their option and revert on removal (default-value)", async () => {
  await mountTabs(tabsHtml({ host: 'default-value="c"' }));
  await readyOf();
  expect((await snap()).selected).toEqual(["c"]);
  await host().evaluate((el) => el.setAttribute("default-value", "b"));
  expect((await snap()).selected).toEqual(["c"]);
  await host().evaluate((el) => el.removeAttribute("default-value"));
  expect((await snap()).selected).toEqual(["c"]);
});

test("TABS-012 scalar attributes update their option and revert on removal (value)", async () => {
  await mountTabs(tabsHtml({ host: 'value="a"' }));
  await readyOf();
  await host().evaluate((el) => el.setAttribute("value", "c"));
  expect((await snap()).selected).toEqual(["c"]);
  await host().evaluate((el) => el.setAttribute("value", "b"));
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-012 an invalid options snapshot is refused and leaves state unchanged", async () => {
  await mountTabs(tabsHtml(), { all: { options: { activation: "automatic" } } });
  await readyOf();
  const outcome = await host().evaluate((el) => {
    let name = "none";
    try {
      el.options = { activation: "x" };
    } catch (error) {
      name = error.name;
    }
    return { name, activation: el.options.activation };
  });
  expect(outcome).toEqual({ name: "TypeError", activation: "automatic" });
});

test("TABS-012 an invalid structure is reported and retried on correction", async () => {
  await mountTabs(tabsHtml({ keys: ["a", "b"] }).replace('data-ui-key="b"', 'data-ui-key="a"'));
  await expect.poll(() => suite.consumeBrowserErrors(/duplicate data-ui-key "a"/)).toHaveLength(1);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await tabEl("b").evaluate((el) => el.setAttribute("data-ui-key", "b"));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
});

/** Direct attachment on a plain root. `optionsSource` is a source string evaluated in the page. */
const direct = async (html, optionsSource = "{}", name = "h") => {
  await suite.mount(`<div id="root">${html}</div>`);
  await page().evaluate(
    async ([url, source, name]) => {
      const { attachTabs } = await import(url);
      window.__direct = { log: [] };
      const root = document.getElementById("root");
      const options = new Function("log", `return (${source});`)(window.__direct.log);
      window[`__${name}`] = attachTabs(root, options);
    },
    [BEHAVIOUR, optionsSource, name],
  );
};
/** Direct-attachment cases call destroy() themselves (the documented API), before the fixture is removed. */
const finishDirect = () =>
  page().evaluate(() => {
    for (const name of ["__h", "__h2"]) {
      window[name]?.destroy();
      delete window[name];
    }
    delete window.__direct;
  });
const dtest = (title, body) =>
  test(title, async () => {
    try {
      await body();
    } finally {
      await finishDirect();
    }
  });
const inner = (opts = {}) => tabsHtml(opts).replace(/^<ui-tabs[^>]*>/, "").replace(/<\/ui-tabs>$/, "");
const directLog = () => page().evaluate(() => window.__direct.log.slice());

dtest("TABS-012 direct attachment supports the same variants (manual)", async () => {
  await direct(inner(), "{ onValueChange: (r) => { log.push('request:' + r.value + ':' + r.reason); return r.value !== 'c'; } }");
  await tabEl("a", "root").evaluate((el) => el.focus()).catch(() => undefined);
  await page().locator("#t-tab-a").focus();
  await press("ArrowRight", "Enter");
  expect(await directLog()).toEqual(["request:b:keyboard"]);
  expect((await snap("root")).selected).toEqual(["b"]);
  await press("ArrowRight", "Enter");
  expect(await directLog()).toEqual(["request:b:keyboard", "request:c:keyboard"]);
  expect((await snap("root")).selected).toEqual(["b"]);
});

dtest("TABS-012 direct attachment supports the same variants (automatic)", async () => {
  await direct(inner(), "{ activation: 'automatic', onValueChange: (r) => { log.push('request:' + r.value + ':' + r.reason); } }");
  await page().locator("#t-tab-a").focus();
  await press("ArrowRight");
  expect(await directLog()).toEqual(["request:b:focus"]);
  expect((await snap("root")).selected).toEqual(["b"]);
});

dtest("TABS-012 direct attachment supports the same variants (controlled)", async () => {
  await direct(inner(), "{ value: 'a', onValueChange: (r) => { log.push('request:' + r.value); } }");
  await pointerPress(page(), page().locator("#t-tab-b"));
  expect(await directLog()).toEqual(["request:b"]);
  expect((await snap("root")).selected).toEqual(["a"]);
  await page().evaluate(() => window.__h.update({ value: "b", onValueChange: () => undefined }));
  expect((await snap("root")).selected).toEqual(["b"]);
});

dtest("TABS-012 direct attachment supports the same variants (vertical)", async () => {
  await direct(inner(), "{ orientation: 'vertical' }");
  await page().locator("#t-tab-a").focus();
  await press("ArrowDown");
  expect(await focusOf("root")).toBe("b");
});

test("TABS-012 registration is idempotent", async () => {
  await suite.mount("");
  const outcome = await page().evaluate(async (url) => {
    const before = customElements.get("ui-tabs");
    const module = await import(url);
    await import(url);
    return { same: customElements.get("ui-tabs") === before, exported: module.TabsElement === before };
  }, "/build/elements/tabs.js");
  expect(outcome).toEqual({ same: true, exported: true });
});

test("TABS-012 a conflicting registration fails clearly", async () => {
  await suite.mount("");
  const message = await page().evaluate(async () => {
    const source = await (await fetch("/build/elements/tabs.js")).text();
    const chunk = /import \{ n as register[^}]*\} from "([^"]+)"/.exec(source)?.[1];
    const { n: register } = await import(new URL(chunk, new URL("/build/elements/tabs.js", location.href)).href);
    try {
      register("ui-tabs", class extends HTMLElement {});
      return "no error";
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toMatch(/ui-tabs already has an incompatible definition/);
});

test("TABS-012 the behaviour module imports without a DOM", async () => {
  // A module worker has no window, document or HTMLElement: a top-level reference would throw on import.
  await suite.mount("");
  const result = await page().evaluate(async (url) => {
    const source = `import * as module from ${JSON.stringify(new URL(url, location.href).href)}; postMessage(Object.keys(module).sort());`;
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })), { type: "module" });
    try {
      return await new Promise((resolve) => {
        worker.onmessage = (e) => resolve({ exports: e.data });
        worker.onerror = (e) => resolve({ error: e.message });
      });
    } finally {
      worker.terminate();
    }
  }, BEHAVIOUR);
  expect(result.exports).toEqual(expect.arrayContaining(["TabsStructureError", "attachTabs", "describeView", "fallbackKey", "hasTabbable", "resolveSelection"]));
});

// ---------------------------------------------------------------------------
// TABS-013 Disconnect, reconnect, duplicate attachment, obsolete handles.
// ---------------------------------------------------------------------------

test("TABS-013 a removed element's pending request cannot reach its replacement", async () => {
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__old).catch(() => undefined));
  await mountTabs(tabsHtml(), { all: { options: { value: "a" }, policy: "delayed" } });
  await readyOf();
  await tabEl("b").focus();
  await press("Enter");
  expect(await requests()).toEqual(["request:b:keyboard"]);
  await host().evaluate((el) => {
    window.__old = el;
  });
  await mountTabs(tabsHtml(), { all: { options: { value: "a" } } });
  await readyOf();
  await page().evaluate(() => {
    window.__old.options = { value: "b" };
  });
  expect(await logOf()).toEqual([]);
  expect((await snap()).selected).toEqual(["a"]);
});

test("TABS-013 removal during a press leaves nothing behind", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await pointerPress(page(), tabEl("b"), { release: false });
  await host().evaluate((el) => el.remove());
  await page().mouse.up();
  expect((await readResources(page())).totals).toMatchObject({ listeners: 0, attachments: 0, machines: 0 });
});

test("TABS-013 the typeahead timer dies with the element", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await tabEl("a").focus();
  await press("b");
  expect((await readResources(page())).totals.timers).toBeGreaterThan(0);
  await host().evaluate((el) => el.remove());
  expect((await readResources(page())).totals.timers).toBe(0);
  await suite.advance(2000);
});

test("TABS-013 reconnect preserves the uncontrolled value", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("b");
  await clearLog();
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await readyOf();
  expect(await snap()).toMatchObject({ selected: ["b"], visible: ["b"] });
  expect(await logOf()).toEqual([]);
  expect(await focusOf()).not.toBe("b");
});

test("TABS-013 reconnect uses the controlled value", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "c" } } });
  await readyOf();
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await readyOf();
  expect((await snap()).selected).toEqual(["c"]);
});

test("TABS-013 reconnect resets transient state", async () => {
  await mountTabs(tabsHtml(), { all: { options: { value: "a" }, policy: "delayed" } });
  await readyOf();
  await tabEl("b").focus();
  await press("Enter");
  await pointerPress(page(), tabEl("c"), { release: false });
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await readyOf();
  await page().mouse.up();
  expect(await tokensOf("#t-tab-c")).not.toContain("pressed");
  await clearLog();
  await mergeOptions({ value: "b" });
  expect(await changes()).toEqual([]);
  expect((await snap()).selected).toEqual(["b"]);
});

test("TABS-013 reconnect with the preserved tab gone falls back", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("c");
  await clearLog();
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    el.querySelector("#t-tab-c").remove();
    el.querySelector("#t-panel-c").remove();
    parent.append(el);
  });
  await readyOf();
  expect((await snap()).selected).toEqual(["a"]);
  expect(await logOf()).toEqual([]);
});

dtest("TABS-013 a second attachment of the same root is rejected", async () => {
  await direct(inner());
  const outcome = await page().evaluate(async (url) => {
    const { attachTabs } = await import(url);
    try {
      attachTabs(document.getElementById("root"));
      return "no error";
    } catch (error) {
      return error.message;
    }
  }, BEHAVIOUR);
  expect(outcome).toMatch(/tabs is already attached/);
  await page().locator("#t-tab-a").focus();
  await press("ArrowRight", "Enter");
  expect((await snap("root")).selected).toEqual(["b"]);
});

dtest("TABS-013 an obsolete handle cannot mutate its replacement", async () => {
  await direct(inner());
  const outcome = await page().evaluate(async (url) => {
    const old = window.__h;
    old.destroy();
    const { attachTabs } = await import(url);
    window.__h2 = attachTabs(document.getElementById("root"), { value: undefined });
    old.update({ defaultValue: "c" });
    old.refresh();
    const focused = old.focusKey("c");
    return { focused, selected: window.__h2.value };
  }, BEHAVIOUR);
  expect(outcome).toEqual({ focused: false, selected: "a" });
});

test("TABS-013 destroy is idempotent and restores owned writes", async () => {
  await suite.mount(`<div id="root">${inner({ ids: false })}</div>`);
  const before = await page().evaluate(() => document.getElementById("root").outerHTML);
  const after = await page().evaluate(async (url) => {
    const { attachTabs } = await import(url);
    const handle = attachTabs(document.getElementById("root"), { activation: "automatic" });
    handle.destroy();
    handle.destroy();
    return document.getElementById("root").outerHTML;
  }, BEHAVIOUR);
  expect(after).toBe(before);
});

test("TABS-013 replacing the list part reattaches", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await select("b");
  await host().evaluate((el) => {
    const old = el.querySelector('[data-ui-part="list"]');
    old.replaceWith(old.cloneNode(true));
  });
  await readyOf();
  // The integrated element base now carries `preserve()` values across a reattach as well as across a disconnect
  // (contract 2.5 predates that change and says the selection is re-derived): the committed value survives.
  expect((await snap()).selected).toEqual(["b"]);
  expect(await logOf()).toEqual(["request:b:keyboard", "change:b:keyboard"]);
});

test("TABS-013 adopting into another document releases and reacquires", async () => {
  await mountTabs(`<iframe id="frame" title="target" srcdoc="<!doctype html><body></body>"></iframe>${tabsHtml()}`);
  await readyOf();
  await page().waitForFunction(() => document.getElementById("frame").contentDocument?.readyState === "complete" && document.getElementById("frame").contentDocument.body);
  await page().evaluate(() => {
    document.getElementById("frame").contentDocument.body.append(document.getElementById("t"));
  });
  const inside = page().frameLocator("#frame");
  await expect(inside.locator("#t")).toHaveAttribute("data-ui-ready", "true");
  await inside.locator("#t-tab-b").focus();
  await page().keyboard.press("Enter");
  await expect(inside.locator("#t-tab-b")).toHaveAttribute("aria-selected", "true");
  // Leave the adopted element detached before the iframe goes away so its resources end through disconnection.
  await page().evaluate(() => document.getElementById("frame").contentDocument.getElementById("t").remove());
});

test("TABS-013 removing the element inside a request listener is safe", async () => {
  await mountTabs(tabsHtml());
  await readyOf();
  await host().evaluate((el) => el.addEventListener("ui-value-request", () => el.remove()));
  await tabEl("b").focus();
  await press("Enter");
  expect(await page().locator("#t").count()).toBe(0);
});

test("TABS-013 removing an element that never became ready leaves nothing", async () => {
  await mountTabs('<ui-tabs id="t"><p>no list</p></ui-tabs>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => el.remove());
  const totals = (await readResources(page())).totals;
  expect(Object.values(totals).every((n) => n === 0)).toBe(true);
});

// ---------------------------------------------------------------------------
// TABS-014 Isolation: two instances, a nested component, last-owned writes.
// ---------------------------------------------------------------------------

test("TABS-014 two tab sets do not influence each other", async () => {
  await mountTabs(tabsHtml({ id: "t1", keys: ["a", "b"] }) + tabsHtml({ id: "t2", keys: ["a", "b"] }));
  await readyOf("t1");
  await readyOf("t2");
  await tabEl("b", "t1").focus();
  await press("Enter");
  expect(await requests("t1")).toEqual(["request:b:keyboard"]);
  expect(await logOf("t2")).toEqual([]);
  await tabEl("a", "t2").focus();
  await press("ArrowRight");
  expect(await focusOf("t2")).toBe("b");
  expect((await snap("t1")).selected).toEqual(["b"]);
  expect((await snap("t2")).selected).toEqual(["a"]);
});

const nested = () => tabsHtml({ id: "o", keys: ["o1", "o2"], body: { o1: tabsHtml({ id: "i", keys: ["i1", "i2"] }) } });

test("TABS-014 an outer instance does not own a nested instance's parts", async () => {
  await mountTabs(nested());
  await readyOf("o");
  await readyOf("i");
  expect(await readoutOf("o", "value")).toBe("o1");
  expect(await readoutOf("i", "value")).toBe("i1");
  const controls = await page().evaluate(() => ({
    outer: document.getElementById("o-tab-o1").getAttribute("aria-controls"),
    inner: document.getElementById("i-tab-i1").getAttribute("aria-controls"),
  }));
  expect(controls).toEqual({ outer: "o-panel-o1", inner: "i-panel-i1" });
  expect(await page().locator("#o-panel-o2").getAttribute("hidden")).not.toBeNull();
});
const readoutOf = (id, name) => host(id).evaluate((el, name) => el[name], name);

test("TABS-014 nested keyboard handling is separate", async () => {
  await mountTabs(nested());
  await readyOf("o");
  await readyOf("i");
  await tabEl("i1", "i").focus();
  await press("ArrowRight");
  expect(await focusOf("i")).toBe("i2");
  expect(await readoutOf("o", "focusedKey")).toBe("o1");
  await tabEl("o1", "o").focus();
  await press("ArrowRight");
  expect(await readoutOf("i", "focusedKey")).toBe("i2");
  expect(await page().evaluate(() => document.activeElement.id)).toBe("o-tab-o2");
});

test("TABS-014 a nested instance's events bubble but do not select in the outer", async () => {
  await mountTabs(nested());
  await readyOf("o");
  await readyOf("i");
  await tabEl("i2", "i").focus();
  await press("Enter");
  const outer = (await detailsOf("o")).filter((d) => d.name === "ui-value-request");
  expect(outer).toHaveLength(1);
  expect(outer[0].targetId).toBe("i");
  expect(await readoutOf("o", "value")).toBe("o1");
  expect(await readoutOf("i", "value")).toBe("i2");
});

test("TABS-014 a nested instance inside an inactive panel is inert", async () => {
  await mountTabs(nested());
  await readyOf("o");
  await readyOf("i");
  await tabEl("o2", "o").focus();
  await press("Enter");
  await page().locator("#i-tab-i1").evaluate((el) => el.focus());
  expect(await page().evaluate(() => document.activeElement.id)).not.toBe("i-tab-i1");
  expect(await panelEl("o1", "o").evaluate((el) => el.inert)).toBe(true);
});

test("TABS-014 destroying one instance leaves the other working", async () => {
  await mountTabs(tabsHtml({ id: "t1" }) + tabsHtml({ id: "t2" }));
  await readyOf("t1");
  await readyOf("t2");
  await host("t1").evaluate((el) => el.remove());
  await tabEl("a", "t2").focus();
  await press("ArrowRight", "Enter");
  expect((await snap("t2")).selected).toEqual(["b"]);
});

for (const [name, write, read] of [
  ["a tab's tabindex", () => document.getElementById("t-tab-a").setAttribute("tabindex", "5"), () => document.getElementById("t-tab-a").getAttribute("tabindex")],
  ["a panel's hidden", () => document.getElementById("t-panel-a").setAttribute("hidden", ""), () => document.getElementById("t-panel-a").hasAttribute("hidden")],
  ["a tab's aria-selected", () => document.getElementById("t-tab-a").setAttribute("aria-selected", "mixed"), () => document.getElementById("t-tab-a").getAttribute("aria-selected")],
]) {
  test(`TABS-014 destroy restores only what the controller last wrote (${name})`, async () => {
    await suite.mount(`<div id="root">${inner({ id: "t" })}</div>`);
    const value = await page().evaluate(
      async ([url, writeSource, readSource]) => {
        const { attachTabs } = await import(url);
        const handle = attachTabs(document.getElementById("root"));
        new Function(`(${writeSource})()`)();
        handle.destroy();
        return new Function(`return (${readSource})()`)();
      },
      [BEHAVIOUR, write.toString(), read.toString()],
    );
    expect(value).toBe(name.includes("hidden") ? true : name.includes("tabindex") ? "5" : "mixed");
  });
}

test("TABS-014 host-owned attributes are never rewritten", async () => {
  await mountTabs(tabsHtml({ host: 'class="root-class" data-x="1"', tab: { a: 'class="tc" data-x="2" aria-label="A label"' }, panel: { a: 'class="pc" data-x="3" aria-label="P label"' } }));
  await readyOf();
  const read = () =>
    page().evaluate(() =>
      ["t", "t-tab-a", "t-panel-a"].map((id) => {
        const el = document.getElementById(id);
        return [el.className, el.getAttribute("data-x"), el.getAttribute("aria-label"), el.id, el.getAttribute("type")];
      }),
    );
  const attached = await read();
  expect(attached).toEqual([
    ["root-class", "1", null, "t", null],
    ["tc", "2", "A label", "t-tab-a", "button"],
    ["pc", "3", "P label", "t-panel-a", null],
  ]);
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    window.__after = [...el.querySelectorAll("[class]")].map((e) => e.className);
    parent.append(el);
  });
  expect(await page().evaluate(() => window.__after)).toEqual(["tc", "pc"]);
  await page().evaluate(() => delete window.__after);
});

// ---------------------------------------------------------------------------
// TABS-015 Repeat and reorder on the same page.
// ---------------------------------------------------------------------------

const SCENARIOS = {
  "manual keyboard": async () => {
    await mountTabs(tabsHtml());
    await readyOf();
    await tabEl("a").focus();
    await press("ArrowRight", "Enter");
    return { log: await logOf(), selected: (await snap()).selected };
  },
  "automatic controlled refusal": async () => {
    await mountTabs(tabsHtml(), { all: { options: { value: "a", activation: "automatic" } } });
    await readyOf();
    await tabEl("a").focus();
    await press("ArrowRight");
    return { log: await logOf(), selected: (await snap()).selected };
  },
  "lazy switch": async () => {
    await mountTabs(lazy(), LAZY);
    await readyOf();
    await select("b");
    return { log: await logOf(), selected: (await snap()).selected };
  },
  "link click": async () => {
    trackHash();
    await mountTabs(links());
    await readyOf();
    await pointerPress(page(), tabEl("b"));
    return { log: await logOf(), selected: (await snap()).selected };
  },
  "disabled skip": async () => {
    await mountTabs(tabsHtml({ tab: { b: "data-ui-disabled" } }));
    await readyOf();
    await tabEl("a").focus();
    await press("ArrowRight");
    return { focus: await focusOf() };
  },
  "removal recovery": async () => {
    await mountTabs(tabsHtml());
    await readyOf();
    await host().evaluate((el) => {
      el.querySelector("#t-tab-a").remove();
      el.querySelector("#t-panel-a").remove();
      el.refresh();
    });
    return { log: await logOf(), selected: (await snap()).selected };
  },
};
const EXPECTED = {
  "manual keyboard": { log: ["request:b:keyboard", "change:b:keyboard"], selected: ["b"] },
  "automatic controlled refusal": { log: ["request:b:focus"], selected: ["a"] },
  "lazy switch": { log: ["view:1:initial", "request:b:keyboard", "change:b:keyboard", "view:2:selection", "view:3:presence"], selected: ["b"] },
  "link click": { log: ["request:b:pointer", "change:b:pointer", "action:b:pointer"], selected: ["b"] },
  "disabled skip": { focus: "c" },
  "removal recovery": { log: ["change:b:recovery"], selected: ["b"] },
};
const names = Object.keys(SCENARIOS);
for (const run of ["first", "second"]) {
  for (const name of names) {
    test(`TABS-015 the scenario list runs twice with the same observations (${run}: ${name})`, async () => {
      expect(await SCENARIOS[name]()).toEqual(EXPECTED[name]);
    });
  }
}
for (const name of [...names].reverse()) {
  test(`TABS-015 the scenario list runs in reverse order with the same observations (${name})`, async () => {
    expect(await SCENARIOS[name]()).toEqual(EXPECTED[name]);
  });
}
