// DisclosureGroup family conformance. Contract: docs/implementation/contracts/disclosure-group.md
// (revision 1, with the orchestrator amendments A-1 to A-6). Plain JavaScript, one file-owned page,
// no authored CSS. Exit animations are Web Animations started by the case (a simulation of a host
// transition); find-in-page is simulated by fragment navigation (evidence gap G-01).
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";

const ENTRY = "/build/elements/disclosure-group.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-disclosure-group"],
  controlledClock: true,
  verifyReleased: expectReleased,
  // The group writes no style. Its items (the disclosure family) write the two panel size properties.
  styleOwnership: [
    {
      selector: '[data-ui-root="disclosure"] [data-ui-part="panel"]',
      properties: ["--ui-disclosure-panel-width", "--ui-disclosure-panel-height"],
    },
  ],
});

// The group does not register its items (contract CG-09): load the disclosure element beside it.
test.beforeAll(async () => {
  await suite.page.evaluate(async () => {
    await import("/build/elements/disclosure.js");
  });
  await suite.page.waitForFunction(() => customElements.get("ui-disclosure"));
});

// ---------------------------------------------------------------- fixtures

/** One `ui-disclosure` item in the custom (button) or native (details) composition. */
function item(key, kind = "custom", { attrs = "", label = `Item ${key}`, type = 'type="button"', inner = "" } = {}) {
  const content = `<input type="text" aria-label="Field ${key}" name="f-${key}"><p id="needle-${key}">Body ${key}</p>${inner}`;
  if (kind === "native") {
    return `<ui-disclosure data-ui-key="${key}" ${attrs}><details><summary data-ui-part="trigger">${label}</summary><div data-ui-part="panel">${content}</div></details></ui-disclosure>`;
  }
  return `<ui-disclosure data-ui-key="${key}" ${attrs}><h3><button ${type} data-ui-part="trigger">${label}</button></h3><div data-ui-part="panel">${content}</div></ui-disclosure>`;
}

const COMPOSITIONS = ["native", "custom"];

/** A group with items, between two text inputs for focus and Tab-order cases. */
function group(keys = ["a", "b", "c"], { kind = "custom", attrs = "", items, tag = "ui-disclosure-group", itemOptions } = {}) {
  const body = items ?? keys.map((key) => item(key, kind, itemOptions)).join("");
  return `<input type="text" id="pre" aria-label="Before"><${tag} role="group" aria-label="FAQ" ${attrs}>${body}</${tag}><input type="text" id="post" aria-label="After">`;
}

/** Log both group events on every group in the fixture, and what escapes it, before connection. */
function installLog(root) {
  const expandedOf = (el) => {
    const trigger = el.querySelector('[data-ui-part="trigger"]');
    return trigger.localName === "summary" ? trigger.parentElement.open : trigger.getAttribute("aria-expanded") === "true";
  };
  const itemsOf = (g) =>
    [...g.querySelectorAll("ui-disclosure")].filter((el) => el.parentElement.closest("ui-disclosure, ui-disclosure-group, [data-test-group]") === g);
  const snap = (g) => ({
    set: [...(g.expandedKeys ?? [])],
    items: Object.fromEntries(itemsOf(g).map((el) => [el.getAttribute("data-ui-key"), expandedOf(el)])),
  });
  const host = root.querySelector("#host");
  host.__escaped = [];
  host.addEventListener("ui-expanded-request", (event) =>
    host.__escaped.push({ name: "request", target: event.target.localName, value: event.detail.value, key: event.detail.key }),
  );
  host.addEventListener("ui-expanded-change", (event) => host.__escaped.push({ name: "change", target: event.target.localName, value: event.detail.value }));
  host.__keys = [];
  host.addEventListener("keydown", (event) => host.__keys.push({ key: event.key, defaultPrevented: event.defaultPrevented }));
  for (const g of root.querySelectorAll("ui-disclosure-group, [data-test-group]")) {
    g.__log = [];
    g.__snap = () => snap(g);
    g.__items = () => itemsOf(g);
    g.addEventListener("ui-expanded-request", (event) => {
      if (event.target !== g) return;
      g.__log.push({
        name: "request",
        value: event.detail.value,
        key: event.detail.key,
        reason: event.detail.reason,
        hasEvent: !!event.detail.originalEvent,
        eventType: event.detail.originalEvent?.type,
        keys: Object.keys(event.detail).sort(),
        cancelable: event.cancelable,
        bubbles: event.bubbles,
        composed: event.composed,
        snap: snap(g),
      });
      if (g.__cancel) event.preventDefault();
      g.__onrequest?.(event);
    });
    g.addEventListener("ui-expanded-change", (event) => {
      if (event.target !== g) return;
      g.__log.push({
        name: "change",
        value: event.detail.value,
        key: event.detail.key,
        reason: event.detail.reason,
        keys: Object.keys(event.detail).sort(),
        cancelable: event.cancelable,
        bubbles: event.bubbles,
        composed: event.composed,
        snap: snap(g),
      });
    });
  }
}

/** Mount markup with logging, run `init(root, argument)` on the detached fixture, wait for readiness. */
async function mount(html, { init, argument, ready = true } = {}) {
  await suite.mount(`<div id="host">${html}</div>`, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init, argument);
  });
  if (ready && (await suite.page.locator("ui-disclosure-group").count())) {
    await expect(suite.page.locator("ui-disclosure-group").first()).toHaveAttribute("data-ui-ready", "true");
  }
  return suite.page;
}

/** Set `.options` of every group in the fixture before connection. */
const withOptions = (options) => ({
  init: (root, o) => {
    for (const g of root.querySelectorAll("ui-disclosure-group, [data-test-group]")) g.options = typeof o === "function" ? o() : o;
  },
  argument: options,
});

const G = (n = 0) => suite.page.locator("ui-disclosure-group").nth(n);
const glog = (g) => g.evaluate((el) => el.__log);
const requests = (entries) => entries.filter((entry) => entry.name === "request");
const changes = (entries) => entries.filter((entry) => entry.name === "change");
const snap = (g) => g.evaluate((el) => el.__snap());
const openKeys = async (g) => Object.entries((await snap(g)).items).filter(([, v]) => v).map(([k]) => k);
const escaped = () => suite.page.locator("#host").evaluate((el) => el.__escaped);
const trig = (g, key) => g.locator(`:scope > ui-disclosure[data-ui-key="${key}"] [data-ui-part="trigger"]`).first();
const itemEl = (g, key) => g.locator(`:scope > ui-disclosure[data-ui-key="${key}"]`).first();

/** A browser task boundary, twice: lets the group's next-task notifications and focus tasks run. */
async function tasks() {
  for (let i = 0; i < 2; i++) {
    await suite.page.evaluate(
      () =>
        new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
          };
          channel.port2.postMessage(0);
        }),
    );
  }
}

/** Focus a trigger and press a key (Enter by default). */
async function press(g, key, k = "Enter") {
  await trig(g, key).focus();
  await suite.page.keyboard.press(k);
  await tasks();
}

/** Set `.options` to `{...current, ...patch}` on the group. */
const merge = (g, patch) => g.evaluate((el, change) => { el.options = { ...el.options, ...change }; }, patch);

/** Answer every request by assigning its value as the new expandedKeys. */
const accept = (g) =>
  g.evaluate((el) => {
    el.__onrequest = (event) => {
      el.options = { ...el.options, expandedKeys: event.detail.value };
    };
  });

/** Navigate to a fragment inside a collapsed panel, restoring the location afterwards (find-in-page simulation, G-01). */
async function reveal(id) {
  suite.trackHostCleanup(() =>
    suite.page.evaluate(() => {
      history.replaceState(null, "", location.pathname + location.search);
      window.scrollTo(0, 0);
    }),
  );
  await suite.page.evaluate((target) => {
    history.replaceState(null, "", location.pathname + location.search);
    location.hash = `#${target}`;
  }, id);
}

/** The item's expansion as its own projections show it. */
const stateOf = (g, key) =>
  itemEl(g, key).evaluate((el) => {
    const trigger = el.querySelector('[data-ui-part="trigger"]');
    const details = trigger.localName === "summary" ? trigger.parentElement : null;
    return {
      expanded: details ? details.open : trigger.getAttribute("aria-expanded") === "true",
      token: el.getAttribute("data-ui-state"),
      disabled: details ? trigger.getAttribute("aria-disabled") === "true" : trigger.disabled,
      controlled: el.options?.expanded !== undefined,
    };
  });

// ================================================================== 001
test("DISCLOSURE-GROUP-001 zero children initialise as empty", async () => {
  await mount(group([]), withOptions({}));
  const g = G();
  await expect(g).toHaveAttribute("data-ui-state", "empty");
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual([]);
  expect(await glog(g)).toEqual([]);
  await tasks();
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-001 zero children keep a default key unloaded", async () => {
  await mount(group([]), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await expect(g).toHaveAttribute("data-ui-state", "empty");
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
});

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-001 one child initialises collapsed [${kind}]`, async () => {
    await mount(group(["a"], { kind }), withOptions({}));
    const g = G();
    expect(await stateOf(g, "a")).toMatchObject({ expanded: false, controlled: true });
    await expect(g).not.toHaveAttribute("data-ui-state");
    expect(await glog(g)).toEqual([]);
  });
}

test("DISCLOSURE-GROUP-001 several children initialise collapsed", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  for (const key of ["a", "b", "c"]) expect(await stateOf(g, key)).toMatchObject({ expanded: false, controlled: true });
  await expect(g).not.toHaveAttribute("data-ui-state");
});

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-001 a default key expands its child at attach [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), {
      init: (root) => {
        // Count how often each item's own expansion projection is written: it must arrive final, once.
        for (const el of root.querySelectorAll("ui-disclosure")) {
          el.__writes = [];
          new MutationObserver((records) => {
            for (const record of records) el.__writes.push(record.attributeName);
          }).observe(el, { subtree: true, attributes: true, attributeFilter: ["aria-expanded", "open"] });
        }
        root.querySelector("ui-disclosure-group").options = { defaultExpandedKeys: ["b"] };
      },
    });
    const g = G();
    expect(await stateOf(g, "a")).toMatchObject({ expanded: false });
    expect(await stateOf(g, "b")).toMatchObject({ expanded: true });
    expect((await stateOf(g, "b")).token).toContain("expanded");
    expect(await glog(g)).toEqual([]);
    const writes = await itemEl(g, "b").evaluate((el) => el.__writes);
    expect(writes.filter((name) => name === "aria-expanded" || name === "open")).toHaveLength(1);
  });
}

test("DISCLOSURE-GROUP-001 several default keys expand in multiple mode", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "c"] }));
  expect(await openKeys(G())).toEqual(["a", "c"]);
});

test("DISCLOSURE-GROUP-001 defaults accept any iterable and empty equals none", async () => {
  const variants = {
    array: () => ["a", "b"],
    set: () => new Set(["a", "b"]),
    generator: () =>
      (function* () {
        yield "a";
        yield "b";
      })(),
  };
  for (const variant of Object.keys(variants)) {
    await mount(group(), {
      init: (root, name) => {
        const make = {
          array: () => ["a", "b"],
          set: () => new Set(["a", "b"]),
          generator: () =>
            (function* () {
              yield "a";
              yield "b";
            })(),
        }[name];
        root.querySelector("ui-disclosure-group").options = { allowsMultipleExpanded: true, defaultExpandedKeys: make() };
      },
      argument: variant,
    });
    expect(await openKeys(G()), variant).toEqual(["a", "b"]);
  }
  await mount(group(), withOptions({ defaultExpandedKeys: [] }));
  expect(await openKeys(G())).toEqual([]);
  await mount(group(), withOptions({}));
  expect(await openKeys(G())).toEqual([]);
  expect(variants.array()).toBeTruthy();
});

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-001 item-level defaults are ignored inside a group [${kind}]`, async () => {
    const attrs = kind === "custom" ? "default-expanded" : "";
    let items = item("a", kind, { attrs }) + item("b", kind);
    if (kind === "native") items = items.replace("<details>", "<details open>");
    await mount(group([], { items }), withOptions({}));
    const g = G();
    expect(await stateOf(g, "a")).toMatchObject({ expanded: false });
    expect(await openKeys(g)).toEqual([]);
  });
}

test("DISCLOSURE-GROUP-001 several default keys are trimmed in single mode", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["b", "a"] }));
  const g = G();
  // Trimmed to the first key in document order: `a`, although `b` was listed first.
  expect(await openKeys(g)).toEqual(["a"]);
  await tasks();
  const log = await glog(g);
  expect(requests(log)).toEqual([]);
  expect(changes(log)).toHaveLength(1);
  expect(changes(log)[0]).toMatchObject({ value: ["a"], key: null, reason: "normalize" });
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
});

for (const [name, markup, pattern] of [
  ["missing", item("a") + '<ui-disclosure><h3><button type="button" data-ui-part="trigger">x</button></h3><div data-ui-part="panel">y</div></ui-disclosure>', /requires a non-empty data-ui-key/],
  ["empty", item("a") + item("", "custom", { attrs: "" }).replace('data-ui-key=""', 'data-ui-key=""'), /requires a non-empty data-ui-key/],
  ["duplicate", item("a") + item("a"), /duplicate data-ui-key "a"/],
]) {
  test(`DISCLOSURE-GROUP-001 missing, empty or duplicate keys are rejected and recoverable (${name})`, async () => {
    await mount(group([], { items: markup }), { ready: false, ...withOptions({}) });
    await suite.consumeBrowserErrors(pattern);
    // An item with an empty key reports its own invalid structure too (disclosure contract).
    await suite.consumeBrowserErrors(/disclosure key must not be empty/);
    const g = G();
    await expect(g).toHaveAttribute("data-ui-ready", "false");
    // The invalid group binds nothing: the items still work on their own.
    expect(await itemEl(g, "a").evaluate((el) => el.options?.expanded)).toBeUndefined();
    await g.evaluate((el) => {
      const items = el.querySelectorAll("ui-disclosure");
      items[1].setAttribute("data-ui-key", "z");
    });
    await expect(g).toHaveAttribute("data-ui-ready", "true");
    expect(await stateOf(g, "z")).toMatchObject({ controlled: true, expanded: false });
  });
}

test("DISCLOSURE-GROUP-001 keys are opaque strings", async () => {
  await mount(group(["1", "2", "a b", "é"]), withOptions({ defaultExpandedKeys: ["2"] }));
  const g = G();
  expect(await openKeys(g)).toEqual(["2"]);
  await press(g, "a b");
  const log = await glog(g);
  expect(requests(log)[0]).toMatchObject({ value: ["a b"], key: "a b" });
  expect(await openKeys(g)).toEqual(["a b"]);
  await press(g, "é");
  expect(requests(await glog(g))[1]).toMatchObject({ value: ["é"], key: "é" });
});

// ================================================================== 002
for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-002 single mode opens one child [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), withOptions({}));
    const g = G();
    await press(g, "a");
    const log = await glog(g);
    expect(requests(log)).toHaveLength(1);
    expect(requests(log)[0]).toMatchObject({ value: ["a"], key: "a", reason: "trigger", hasEvent: true, eventType: "click", cancelable: true, bubbles: true, composed: true });
    expect(requests(log)[0].keys).toEqual(["key", "originalEvent", "reason", "value"]);
    expect(changes(log)).toHaveLength(1);
    expect(changes(log)[0]).toMatchObject({ value: ["a"], key: "a", reason: "trigger", cancelable: false });
    expect(await openKeys(g)).toEqual(["a"]);
  });

  test(`DISCLOSURE-GROUP-002 opening a second child closes the first in one reconciliation [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), withOptions({ defaultExpandedKeys: ["a"] }));
    const g = G();
    await press(g, "b");
    const log = await glog(g);
    expect(requests(log)).toHaveLength(1);
    expect(requests(log)[0]).toMatchObject({ value: ["b"], key: "b" });
    // The request still sees the old state; the change sees both items already updated.
    expect(requests(log)[0].snap.items).toEqual({ a: true, b: false, c: false });
    expect(changes(log)).toHaveLength(1);
    expect(changes(log)[0].snap.items).toEqual({ a: false, b: true, c: false });
    expect(await openKeys(g)).toEqual(["b"]);
  });

  test(`DISCLOSURE-GROUP-002 the open child can close leaving none open [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), withOptions({ defaultExpandedKeys: ["a"] }));
    const g = G();
    await press(g, "a");
    const log = await glog(g);
    expect(requests(log)[0]).toMatchObject({ value: [], key: "a" });
    expect(await openKeys(g)).toEqual([]);
    expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual([]);
  });
}

test("DISCLOSURE-GROUP-002 a child opens again after all closed", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await press(g, "a");
  expect(await openKeys(g)).toEqual([]);
  await press(g, "c");
  expect(await openKeys(g)).toEqual(["c"]);
});

test("DISCLOSURE-GROUP-002 Space and held Enter produce one request", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await press(g, "a", " ");
  expect(requests(await glog(g))).toHaveLength(1);
  await trig(g, "b").focus();
  const keyboard = suite.page.keyboard;
  await keyboard.down("Enter");
  await keyboard.down("Enter");
  await keyboard.down("Enter");
  await keyboard.up("Enter");
  await tasks();
  const log = await glog(g);
  expect(requests(log)).toHaveLength(2);
  expect(requests(log)[1]).toMatchObject({ value: ["a", "b"], key: "b" });
});

test("DISCLOSURE-GROUP-002 a pointer press opens a child", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await pointerPress(suite.page, trig(g, "b"));
  await tasks();
  expect(requests(await glog(g))).toHaveLength(1);
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-002 closing the child that holds focus moves focus to its trigger", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await itemEl(g, "a").locator("input").focus();
  await g.evaluate((el) => el.toggleKey("b"));
  await tasks();
  expect(await openKeys(g)).toEqual(["b"]);
  await expect(trig(g, "a")).toBeFocused();
});

test("DISCLOSURE-GROUP-002 arrow keys do nothing on triggers", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["b"] }));
  const g = G();
  await trig(g, "a").focus();
  for (const key of ["ArrowDown", "ArrowUp", "Home", "End"]) await suite.page.keyboard.press(key);
  await tasks();
  await expect(trig(g, "a")).toBeFocused();
  expect(await glog(g)).toEqual([]);
  expect(await openKeys(g)).toEqual(["b"]);
  const keys = await suite.page.locator("#host").evaluate((el) => el.__keys);
  expect(keys.map((entry) => entry.key)).toEqual(["ArrowDown", "ArrowUp", "Home", "End"]);
  expect(keys.every((entry) => !entry.defaultPrevented)).toBe(true);
});

test("DISCLOSURE-GROUP-002 Tab order follows the open panel", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["b"] }));
  await suite.page.locator("#pre").focus();
  const inputs = [];
  for (let i = 0; i < 12; i++) {
    await suite.page.keyboard.press("Tab");
    const label = await suite.page.evaluate(() => (document.activeElement.localName === "input" ? document.activeElement.getAttribute("aria-label") : null));
    if (label) inputs.push(label);
    if (label === "After") break;
  }
  // Collapsed panels' inputs are skipped; buttons are not text inputs (WebKit skips them natively, G-05).
  expect(inputs).toEqual(["Field b", "After"]);
});

// ================================================================== 003
test("DISCLOSURE-GROUP-003 multiple mode opens independent children", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await press(g, "a");
  await press(g, "b");
  const log = await glog(g);
  expect(requests(log).map((entry) => entry.value)).toEqual([["a"], ["a", "b"]]);
  expect(changes(log).map((entry) => entry.value)).toEqual([["a"], ["a", "b"]]);
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

test("DISCLOSURE-GROUP-003 closing one child leaves the others open", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "b"] }));
  const g = G();
  await press(g, "a");
  expect(requests(await glog(g))[0].value).toEqual(["b"]);
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-003 unrelated children are not disturbed", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["b"] }));
  const g = G();
  const input = itemEl(g, "b").locator("input");
  await input.focus();
  await itemEl(g, "b").evaluate((el) => { window.__bOptions = el.options; });
  await g.evaluate((el) => { el.toggleKey("a"); el.toggleKey("a"); });
  await tasks();
  expect(await openKeys(g)).toEqual(["b"]);
  await expect(input).toBeFocused();
  // The group wrote nothing to `b` after its first bind.
  expect(await itemEl(g, "b").evaluate((el) => el.options === window.__bOptions)).toBe(true);
});

test("DISCLOSURE-GROUP-003 turning multiple mode off trims the set (normalize)", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "b"] }));
  const g = G();
  await merge(g, { allowsMultipleExpanded: false });
  await tasks();
  expect(await openKeys(g)).toEqual(["a"]);
  const log = await glog(g);
  expect(requests(log)).toEqual([]);
  expect(changes(log)).toHaveLength(1);
  expect(changes(log)[0]).toMatchObject({ value: ["a"], key: null, reason: "normalize" });
});

test("DISCLOSURE-GROUP-003 turning multiple mode on keeps the set", async () => {
  await mount(group(["a", "b", "c"]), { ...withOptions({ defaultExpandedKeys: ["a"] }), ready: true });
  const g = G();
  await g.evaluate((el) => { el.setAttribute("allows-multiple-expanded", ""); });
  await tasks();
  expect(await openKeys(g)).toEqual(["a"]);
  expect(await glog(g)).toEqual([]);
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

test("DISCLOSURE-GROUP-003 one request per user action", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await press(g, "a");
  const log = await glog(g);
  expect(requests(log)).toHaveLength(1);
  expect(changes(log)).toHaveLength(1);
});

test("DISCLOSURE-GROUP-003 native and custom items mix in one group", async () => {
  const items = item("a", "native") + item("b", "custom") + item("c", "native");
  await mount(group([], { items }), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  for (const key of ["a", "b", "c"]) await press(g, key);
  expect(await openKeys(g)).toEqual(["a", "b", "c"]);
});

// ================================================================== 004
const acceptLater = (g, keys) => merge(g, { expandedKeys: keys });

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-004 a refused request leaves the accepted set [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), withOptions({ expandedKeys: ["a"] }));
    const g = G();
    await press(g, "b");
    await expect.poll(async () => openKeys(g)).toEqual(["a"]);
    const log = await glog(g);
    expect(requests(log)).toHaveLength(1);
    expect(requests(log)[0]).toMatchObject({ value: ["b"], key: "b" });
    expect(changes(log)).toEqual([]);
    expect(await stateOf(g, "b")).toMatchObject({ expanded: false });
  });
}

test("DISCLOSURE-GROUP-004 nothing changes optimistically", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await press(g, "b");
  const entry = requests(await glog(g))[0];
  expect(entry.snap.items).toEqual({ a: true, b: false, c: false });
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-004 a later acceptance is applied", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await press(g, "b");
  await tasks();
  await acceptLater(g, ["b"]);
  expect(await openKeys(g)).toEqual(["b"]);
  const log = await glog(g);
  expect(requests(log)).toHaveLength(1);
  expect(changes(log)).toEqual([]);
});

test("DISCLOSURE-GROUP-004 a synchronous answer is applied once", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await accept(g);
  await press(g, "b");
  expect(requests(await glog(g))).toHaveLength(1);
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-004 the host may accept a different set", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"], allowsMultipleExpanded: true }));
  const g = G();
  await g.evaluate((el) => {
    el.__onrequest = () => { el.options = { ...el.options, expandedKeys: ["b"] }; };
  });
  await press(g, "b");
  expect(requests(await glog(g))[0].value).toEqual(["a", "b"]);
  expect(await openKeys(g)).toEqual(["b"]);
});

for (const [name, order, final] of [
  ["first request answered last", ["b", "a"], ["a"]],
  ["second request answered last", ["a", "b"], ["b"]],
]) {
  test(`DISCLOSURE-GROUP-004 competing requests resolve to the last accepted set (${name})`, async () => {
    await mount(group(), withOptions({ expandedKeys: [] }));
    const g = G();
    await g.evaluate((el) => {
      el.querySelector('[data-ui-key="a"] [data-ui-part="trigger"]').click();
      el.querySelector('[data-ui-key="b"] [data-ui-part="trigger"]').click();
    });
    const log = requests(await glog(g));
    expect(log.map((entry) => entry.value)).toEqual([["a"], ["b"]]);
    for (const key of order) await acceptLater(g, [key]);
    expect(await openKeys(g)).toEqual(final);
  });
}

test("DISCLOSURE-GROUP-004 a refusal does not suppress later requests", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await press(g, "b");
  await press(g, "b");
  expect(requests(await glog(g)).map((entry) => entry.value)).toEqual([["b"], ["b"]]);
});

test("DISCLOSURE-GROUP-004 an identical update is a no-op", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await g.evaluate((el) => {
    window.__before = [...el.querySelectorAll("ui-disclosure")].map((item) => item.options);
    el.options = { ...el.options, expandedKeys: ["a"] };
  });
  await tasks();
  expect(await g.evaluate((el) => [...el.querySelectorAll("ui-disclosure")].every((item, index) => item.options === window.__before[index]))).toBe(true);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-004 an external update applies without events", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await acceptLater(g, ["c"]);
  await tasks();
  expect(await openKeys(g)).toEqual(["c"]);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-004 defaults are ignored when controlled", async () => {
  await mount(group(), withOptions({ expandedKeys: ["b"], defaultExpandedKeys: ["a"] }));
  expect(await openKeys(G())).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-004 control mode cannot change (uncontrolled to controlled)", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const error = await g.evaluate((el) => {
    try {
      el.options = { expandedKeys: ["b"] };
    } catch (e) {
      return e.message;
    }
    return null;
  });
  expect(error).toMatch(/control mode cannot change/);
  expect(await openKeys(g)).toEqual(["a"]);
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-004 control mode cannot change (controlled to uncontrolled)", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  const error = await g.evaluate((el) => {
    try {
      el.options = {};
    } catch (e) {
      return e.message;
    }
    return null;
  });
  expect(error).toMatch(/control mode cannot change/);
  expect(await openKeys(g)).toEqual(["a"]);
  expect((await g.evaluate((el) => el.options)).expandedKeys).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-004 a refused platform reveal is reverted [custom]", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await reveal("needle-b");
  await expect.poll(async () => requests(await glog(g)).length).toBe(1);
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["b"], key: "b", reason: "find" });
  await expect(itemEl(g, "b").locator('[data-ui-part="panel"]')).toHaveAttribute("hidden", "until-found");
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-004 a refused platform reveal is reverted [native]", async () => {
  await mount(group(["a", "b", "c"], { kind: "native" }), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await itemEl(g, "b").evaluate((el) => { el.querySelector("details").open = true; });
  await expect.poll(async () => requests(await glog(g)).length).toBe(1);
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["b"], key: "b", reason: "native" });
  await expect.poll(async () => openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-004 an accepted platform reveal stays", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await accept(g);
  await reveal("needle-b");
  await expect.poll(async () => openKeys(g)).toEqual(["b"]);
  await tasks();
  expect(await openKeys(g)).toEqual(["b"]);
  await expect(itemEl(g, "b").locator('[data-ui-part="panel"]')).not.toHaveAttribute("hidden");
});

test("DISCLOSURE-GROUP-004 controlled groups never emit change", async () => {
  await mount(group(), withOptions({ expandedKeys: [] }));
  const g = G();
  await accept(g);
  await press(g, "b");
  await press(g, "a");
  await tasks();
  expect(changes(await glog(g))).toEqual([]);
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-004 a controlled multi-key set is normalised by a request", async () => {
  await mount(group(), withOptions({ expandedKeys: ["b", "a"] }));
  const g = G();
  // The host's set is kept until it answers: both children stay open.
  expect(await openKeys(g)).toEqual(["a", "b"]);
  await tasks();
  const log = await glog(g);
  expect(requests(log)).toHaveLength(1);
  expect(requests(log)[0]).toMatchObject({ value: ["a"], key: null, reason: "normalize" });
  expect(await openKeys(g)).toEqual(["a", "b"]);
  expect(changes(log)).toEqual([]);
  await acceptLater(g, requests(log)[0].value);
  expect(await openKeys(g)).toEqual(["a"]);
});

// ================================================================== 005
const disabledAttr = (kind) => group(["a", "b", "c"], { kind, attrs: "disabled" });
const clickTrigger = (g, key) => trig(g, key).evaluate((el) => el.click());

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-005 a disabled group blocks every child [${kind}]`, async () => {
    await mount(disabledAttr(kind), withOptions({}));
    const g = G();
    for (const key of ["a", "b", "c"]) {
      const state = await stateOf(g, key);
      expect(state.disabled).toBe(true);
      expect(state.token).toContain("disabled");
    }
    await expect(g).toHaveAttribute("data-ui-state", "disabled");
    if (kind === "native") {
      await press(g, "a");
    } else {
      await clickTrigger(g, "a");
      await tasks();
    }
    expect(await glog(g)).toEqual([]);
    expect(await openKeys(g)).toEqual([]);
  });
}

test("DISCLOSURE-GROUP-005 disabling does not close an open child", async () => {
  await mount(disabledAttr("custom"), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  expect(await openKeys(g)).toEqual(["a"]);
  await expect(trig(g, "a")).toBeDisabled();
  await tasks();
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-005 the host can still set a disabled group", async () => {
  await mount(disabledAttr("custom"), withOptions({ expandedKeys: [] }));
  const g = G();
  await acceptLater(g, ["b"]);
  expect(await openKeys(g)).toEqual(["b"]);
  await expect(trig(g, "b")).toBeDisabled();
});

test("DISCLOSURE-GROUP-005 group disabling composes with a child's own", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) + item("c") }), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.setAttribute("disabled", ""));
  await tasks();
  for (const key of ["a", "b", "c"]) expect((await stateOf(g, key)).disabled).toBe(true);
  await g.evaluate((el) => el.removeAttribute("disabled"));
  await tasks();
  expect((await stateOf(g, "a")).disabled).toBe(false);
  expect((await stateOf(g, "b")).disabled).toBe(true);
  expect((await stateOf(g, "c")).disabled).toBe(false);
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-005 a disabled closed child cannot be opened by the user (user)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({}));
  const g = G();
  await clickTrigger(g, "b");
  await tasks();
  expect(await glog(g)).toEqual([]);
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-005 a disabled closed child cannot be opened by the user (host)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({ expandedKeys: [] }));
  const g = G();
  await acceptLater(g, ["b"]);
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-005 an open disabled child follows the group's set (single)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({ defaultExpandedKeys: ["b"] }));
  const g = G();
  expect(await openKeys(g)).toEqual(["b"]);
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-005 an open disabled child follows the group's set (multiple)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["b"] }));
  const g = G();
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

test("DISCLOSURE-GROUP-005 commands honour disabled state (group)", async () => {
  await mount(disabledAttr("custom"), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.toggleKey("a"));
  await tasks();
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-005 commands honour disabled state (child)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.toggleKey("b"));
  await tasks();
  expect(await glog(g)).toEqual([]);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual([]);
});

test("DISCLOSURE-GROUP-005 commands honour disabled state (set)", async () => {
  await mount(group([], { items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.setExpandedKeys(["b"]));
  await tasks();
  expect(requests(await glog(g))).toHaveLength(1);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-005 a child cannot escape a disabled group", async () => {
  await mount(group([], { attrs: "disabled", items: item("a") + item("b", "custom", { attrs: "disabled" }) }), withOptions({}));
  const g = G();
  await itemEl(g, "b").evaluate((el) => el.removeAttribute("disabled"));
  await tasks();
  const state = await stateOf(g, "b");
  expect(state.token).toContain("disabled");
  expect(state.disabled).toBe(true);
});

test("DISCLOSURE-GROUP-005 a platform reveal is refused while disabled", async () => {
  await mount(disabledAttr("custom"), withOptions({}));
  const g = G();
  await reveal("needle-a");
  await expect(itemEl(g, "a").locator('[data-ui-part="panel"]')).toHaveAttribute("hidden", "until-found");
  await tasks();
  expect(await glog(g)).toEqual([]);
  expect(await openKeys(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-005 a disabled native summary stays focusable", async () => {
  await mount(disabledAttr("native"), withOptions({}));
  const g = G();
  await trig(g, "a").focus();
  await expect(trig(g, "a")).toBeFocused();
  await expect(trig(g, "a")).toHaveAttribute("aria-disabled", "true");
  await suite.page.keyboard.press("Enter");
  await tasks();
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-005 attribute presence means disabled", async () => {
  await mount(group(["a"], { attrs: 'disabled="false"' }), withOptions({}));
  await expect(G()).toHaveAttribute("data-ui-state", "disabled");
  expect((await stateOf(G(), "a")).disabled).toBe(true);
});

// ================================================================== 006
/** Insert markup as a child of the group, before the item with key `before` (or at the end). */
const add = (g, markup, before = null) =>
  g.evaluate(
    (el, [html, beforeKey]) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const node = template.content.firstElementChild;
      el.insertBefore(node, beforeKey ? el.querySelector(`:scope > [data-ui-key="${beforeKey}"]`) : null);
    },
    [markup, before],
  );
const remove = (g, key) => itemEl(g, key).evaluate((el) => el.remove());
/** Move an existing item before the item with key `before` (or to the end). */
const move = (g, key, before = null) =>
  g.evaluate(
    (el, [k, beforeKey]) => {
      el.insertBefore(el.querySelector(`:scope > [data-ui-key="${k}"]`), beforeKey ? el.querySelector(`:scope > [data-ui-key="${beforeKey}"]`) : null);
    },
    [key, before],
  );
const activeIsBody = () => suite.page.evaluate(() => document.activeElement === document.body || !document.activeElement);

test("DISCLOSURE-GROUP-006 an inserted child joins the group", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await add(g, item("d"));
  await add(g, item("e"), "b");
  await tasks();
  for (const key of ["d", "e"]) expect(await stateOf(g, key)).toMatchObject({ expanded: false, controlled: true });
  await press(g, "d");
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["d"], key: "d" });
  expect(await openKeys(g)).toEqual(["d"]);
});

test("DISCLOSURE-GROUP-006 an inserted child takes its key's expansion", async () => {
  await mount(group(["a", "b"]), withOptions({ defaultExpandedKeys: ["d"] }));
  const g = G();
  await add(g, item("d"));
  await tasks();
  expect(await stateOf(g, "d")).toMatchObject({ expanded: true });
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-006 removing an open child keeps its key", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["b"] }));
  const g = G();
  await remove(g, "b");
  await tasks();
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["b"]);
  await press(g, "a");
  expect(requests(await glog(g))[0].value).toEqual(["a", "b"]);
  await add(g, item("b"));
  await tasks();
  expect(await stateOf(g, "b")).toMatchObject({ expanded: true });
});

test("DISCLOSURE-GROUP-006 removing a collapsed child changes nothing else", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await remove(g, "c");
  await tasks();
  expect(await openKeys(g)).toEqual(["a"]);
  expect(await glog(g)).toEqual([]);
  await expect(g).not.toHaveAttribute("data-ui-state");
});

test("DISCLOSURE-GROUP-006 reordering keeps expansion with the key", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "c"] }));
  const g = G();
  await move(g, "c", "a");
  await tasks();
  const order = () => g.evaluate((el) => [...el.querySelectorAll(":scope > ui-disclosure")].map((i) => i.getAttribute("data-ui-key")));
  expect(await order()).toEqual(["c", "a", "b"]);
  expect((await snap(g)).items).toEqual({ c: true, a: true, b: false });
  await move(g, "b", "c");
  await move(g, "a", "b");
  await tasks();
  expect(await order()).toEqual(["a", "b", "c"]);
  expect((await snap(g)).items).toEqual({ a: true, b: false, c: true });
  expect(await g.evaluate((el) => [...el.expandedKeys].sort())).toEqual(["a", "c"]);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-006 focus on a moved trigger is restored", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await trig(g, "b").focus();
  await move(g, "b");
  await tasks();
  await expect(trig(g, "b")).toBeFocused();
});

test("DISCLOSURE-GROUP-006 focus inside a moved panel is restored", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const input = itemEl(g, "a").locator("input");
  await input.focus();
  await move(g, "a");
  await tasks();
  await expect(input).toBeFocused();
});

for (const [name, keys, remover, expected] of [
  ["a middle child", ["a", "b", "c"], "b", "c"],
  ["the last child", ["a", "b", "c"], "c", "b"],
  ["the only child", ["a"], "a", null],
]) {
  test(`DISCLOSURE-GROUP-006 removing the focused child recovers focus (${name})`, async () => {
    await mount(group(keys), withOptions({}));
    const g = G();
    await trig(g, remover).focus();
    await remove(g, remover);
    await tasks();
    if (expected) await expect(trig(g, expected)).toBeFocused();
    else expect(await activeIsBody()).toBe(true);
  });
}

test("DISCLOSURE-GROUP-006 a user blur is not undone by later mutations", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await trig(g, "a").focus();
  await suite.page.evaluate(() => document.activeElement.blur());
  await tasks();
  await move(g, "a");
  await tasks();
  expect(await activeIsBody()).toBe(true);
});

test("DISCLOSURE-GROUP-006 focus outside the group is never touched", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await suite.page.locator("#pre").focus();
  await move(g, "a");
  await remove(g, "b");
  await tasks();
  await expect(suite.page.locator("#pre")).toBeFocused();
});

test("DISCLOSURE-GROUP-006 a duplicate key arriving later is reported once", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await add(g, item("a"));
  await tasks();
  expect(await suite.consumeBrowserErrors(/duplicate data-ui-key "a"/)).toHaveLength(1);
  await expect(g).toHaveAttribute("data-ui-ready", "true");
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["b"]);
  await g.evaluate((el) => el.lastElementChild.remove());
  await tasks();
  await add(g, item("d"));
  await tasks();
  expect(await stateOf(g, "d")).toMatchObject({ controlled: true });
});

test("DISCLOSURE-GROUP-006 a changed key follows its new expansion", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["x"] }));
  const g = G();
  await itemEl(g, "b").evaluate((el) => el.setAttribute("data-ui-key", "x"));
  await tasks();
  expect(await stateOf(g, "x")).toMatchObject({ expanded: true });
  await itemEl(g, "x").evaluate((el) => el.setAttribute("data-ui-key", "y"));
  await tasks();
  expect(await stateOf(g, "y")).toMatchObject({ expanded: false });
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-006 a re-created child inherits its key's expansion", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["b"] }));
  const g = G();
  await remove(g, "b");
  await add(g, item("b"), "c");
  await tasks();
  expect(await stateOf(g, "b")).toMatchObject({ expanded: true, controlled: true });
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-006 insert and remove cycles do not leak", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  const before = (await readResources(suite.page)).totals;
  for (let round = 0; round < 20; round++) {
    await add(g, item(`t${round}`));
    await g.evaluate((el) => el.refresh());
    await remove(g, `t${round}`);
    await g.evaluate((el) => el.refresh());
  }
  await tasks();
  expect((await readResources(suite.page)).totals).toEqual(before);
});

test("DISCLOSURE-GROUP-006 a removed child can no longer affect the group", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await itemEl(g, "a").evaluate((el) => {
    window.__removed = el;
    el.remove();
  });
  await tasks();
  await suite.page.evaluate(() => {
    window.__removed.expand();
    window.__removed.querySelector('[data-ui-part="trigger"]').click();
  });
  await tasks();
  expect(await glog(g)).toEqual([]);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual([]);
});

// ================================================================== 007
/** An outer group whose item `a` holds an inner group (keys a, b), plus an outer item `b`. */
function nested({ outerOptions = {}, innerOptions = {}, innerItems } = {}) {
  const inner = `<ui-disclosure-group id="inner" role="group" aria-label="Inner">${innerItems ?? item("a") + item("b")}</ui-disclosure-group>`;
  return {
    html: group([], { items: item("a", "custom", { inner }) + item("b") }),
    ...{
      init: (root, [outer, innerOpts]) => {
        const [first, second] = root.querySelectorAll("ui-disclosure-group");
        first.options = outer;
        second.options = innerOpts;
      },
      argument: [outerOptions, innerOptions],
    },
  };
}
const NESTED_OPEN = { defaultExpandedKeys: ["a"] };

test("DISCLOSURE-GROUP-007 inner requests do not reach the outer group", async () => {
  const n = nested({ outerOptions: NESTED_OPEN });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  await press(inner, "b");
  expect(requests(await glog(inner))).toHaveLength(1);
  expect(await glog(outer)).toEqual([]);
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
  const out = await escaped();
  expect(out.filter((entry) => entry.name === "request").map((entry) => [entry.target, entry.value])).toEqual([["ui-disclosure-group", ["b"]]]);
});

test("DISCLOSURE-GROUP-007 outer requests do not change the inner set", async () => {
  const n = nested({ outerOptions: NESTED_OPEN, innerOptions: { defaultExpandedKeys: ["a"] } });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  await press(outer, "b");
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["b"]);
  expect(await inner.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
  expect(await glog(inner)).toEqual([]);
});

test("DISCLOSURE-GROUP-007 disabling the outer group does not disable the inner", async () => {
  const n = nested({ outerOptions: { ...NESTED_OPEN, disabled: true } });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  await expect(trig(outer, "b")).toBeDisabled();
  expect((await stateOf(inner, "a")).disabled).toBe(false);
  await press(inner, "a");
  expect(await openKeys(inner)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-007 equal keys in nested groups do not collide", async () => {
  const n = nested({ outerOptions: { expandedKeys: ["a"] }, innerOptions: { expandedKeys: ["b"] } });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  expect(await openKeys(inner)).toEqual(["b"]);
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
  await merge(inner, { expandedKeys: ["a"] });
  expect(await openKeys(inner)).toEqual(["a"]);
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-007 a nested plain disclosure is not claimed", async () => {
  const n = nested({ outerOptions: NESTED_OPEN, innerItems: "" });
  const plain = item("n");
  await mount(n.html.replace('role="group" aria-label="Inner"></ui-disclosure-group>', `role="group" aria-label="Inner"></ui-disclosure-group>${plain}`), n);
  const outer = G(0);
  await suite.page.locator('ui-disclosure[data-ui-key="n"] [data-ui-part="trigger"]').focus();
  await suite.page.keyboard.press("Enter");
  await tasks();
  expect(await glog(outer)).toEqual([]);
  const out = await escaped();
  expect(out.filter((entry) => entry.name === "request")).toEqual([{ name: "request", target: "ui-disclosure", value: true, key: "n" }]);
  const plainEl = suite.page.locator('ui-disclosure[data-ui-key="n"]');
  expect(await plainEl.evaluate((el) => el.options.expanded)).toBeUndefined();
  expect(await plainEl.evaluate((el) => el.expanded)).toBe(true);
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-007 a collapsed outer panel keeps the inner set", async () => {
  const n = nested({ outerOptions: NESTED_OPEN, innerOptions: { defaultExpandedKeys: ["b"] } });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  await press(outer, "a");
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual([]);
  await press(outer, "a");
  expect(await outer.evaluate((el) => [...el.expandedKeys])).toEqual(["a"]);
  expect(await inner.evaluate((el) => [...el.expandedKeys])).toEqual(["b"]);
  expect(await glog(inner)).toEqual([]);
});

test("DISCLOSURE-GROUP-007 nested groups restore focus once", async () => {
  const n = nested({ outerOptions: NESTED_OPEN });
  await mount(n.html, n);
  const [outer, inner] = [G(0), G(1)];
  const target = trig(inner, "b");
  await target.evaluate((el) => {
    el.__focusins = 0;
    el.addEventListener("focusin", () => { el.__focusins += 1; });
  });
  await target.focus();
  await move(outer, "a");
  await tasks();
  await expect(target).toBeFocused();
  expect(await target.evaluate((el) => el.__focusins)).toBe(2);
});

// ================================================================== 008
test("DISCLOSURE-GROUP-008 two requests in one turn serialise in single mode", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => {
    el.querySelector('[data-ui-key="a"] [data-ui-part="trigger"]').click();
    el.querySelector('[data-ui-key="b"] [data-ui-part="trigger"]').click();
  });
  await tasks();
  const log = await glog(g);
  expect(requests(log).map((entry) => entry.value)).toEqual([["a"], ["b"]]);
  expect(changes(log).map((entry) => entry.value)).toEqual([["a"], ["b"]]);
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-008 two requests in one turn serialise in multiple mode", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await g.evaluate((el) => {
    el.querySelector('[data-ui-key="a"] [data-ui-part="trigger"]').click();
    el.querySelector('[data-ui-key="b"] [data-ui-part="trigger"]').click();
  });
  await tasks();
  const log = await glog(g);
  expect(requests(log).map((entry) => entry.value)).toEqual([["a"], ["a", "b"]]);
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

for (const [name, mode, final] of [
  ["answered synchronously", "sync", ["b"]],
  ["answered first then second", "ordered", ["b"]],
  ["answered second then first", "reversed", ["a"]],
]) {
  test(`DISCLOSURE-GROUP-008 controlled requests in one turn resolve to the last answer (${name})`, async () => {
    await mount(group(), withOptions({ expandedKeys: [] }));
    const g = G();
    if (mode === "sync") await accept(g);
    await g.evaluate((el) => {
      el.querySelector('[data-ui-key="a"] [data-ui-part="trigger"]').click();
      el.querySelector('[data-ui-key="b"] [data-ui-part="trigger"]').click();
    });
    await tasks();
    const log = requests(await glog(g));
    expect(log.map((entry) => entry.value)).toEqual([["a"], ["b"]]);
    if (mode === "ordered") {
      await acceptLater(g, ["a"]);
      await acceptLater(g, ["b"]);
    } else if (mode === "reversed") {
      await acceptLater(g, ["b"]);
      await acceptLater(g, ["a"]);
    }
    expect(await openKeys(g)).toEqual(final);
  });
}

test("DISCLOSURE-GROUP-008 a command issued in a request listener is queued", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await g.evaluate((el) => {
    let first = true;
    el.__onrequest = () => {
      if (first) {
        first = false;
        el.toggleKey("c");
      }
    };
  });
  await press(g, "a");
  const log = await glog(g);
  expect(requests(log).map((entry) => [entry.value, entry.reason])).toEqual([[["a"], "trigger"], [["a", "c"], "command"]]);
  expect(changes(log).map((entry) => entry.value)).toEqual([["a"], ["a", "c"]]);
  expect(await openKeys(g)).toEqual(["a", "c"]);
});

test("DISCLOSURE-GROUP-008 a synchronous update invalidates the pending commit", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => {
    el.__onrequest = () => {
      el.options = { ...el.options, allowsMultipleExpanded: true };
      el.__onrequest = null;
    };
  });
  await press(g, "a");
  expect(changes(await glog(g))).toEqual([]);
  expect(await openKeys(g)).toEqual([]);
  await press(g, "b");
  await press(g, "c");
  expect(await openKeys(g)).toEqual(["b", "c"]);
});

test("DISCLOSURE-GROUP-008 removal during a request commits nothing", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => {
    window.__group = el;
    el.__onrequest = () => el.remove();
  });
  await trig(g, "a").evaluate((el) => el.click());
  await tasks();
  expect(await suite.page.evaluate(() => window.__group.isConnected)).toBe(false);
  expect(changes(await suite.page.evaluate(() => window.__group.__log))).toEqual([]);
});

test("DISCLOSURE-GROUP-008 a reveal and a press in one turn both resolve", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await reveal("needle-b");
  await trig(g, "a").evaluate((el) => el.click());
  await tasks();
  await expect.poll(async () => requests(await glog(g)).length).toBe(2);
  const reasons = requests(await glog(g)).map((entry) => entry.reason).sort();
  expect(reasons).toEqual(["find", "trigger"]);
  expect((await openKeys(g)).length).toBeLessThanOrEqual(1);
});

// ================================================================== 009
const GT = (tag) => suite.page.locator(tag);
/** A group markup whose group tag is a reserved, not yet defined tag. */
const reserved = (tag, keys = ["a", "b", "c"]) => group(keys, { tag }).replace(`<${tag} `, `<${tag} data-test-group `);
const defineGroup = (tag) =>
  suite.page.evaluate((name) => {
    customElements.define(name, class extends customElements.get("ui-disclosure-group") {});
  }, tag);

test("DISCLOSURE-GROUP-009 properties assigned before upgrade are recovered", async () => {
  const tag = "ui-disclosure-group-upgrade-recover";
  await mount(reserved(tag), {
    ready: false,
    init: (root, name) => {
      root.querySelector(name).options = { allowsMultipleExpanded: true, defaultExpandedKeys: ["b", "c"] };
    },
    argument: tag,
  });
  const g = GT(tag);
  expect(await g.evaluate((el) => Object.prototype.hasOwnProperty.call(el, "options"))).toBe(true);
  await defineGroup(tag);
  await expect(g).toHaveAttribute("data-ui-ready", "true");
  expect(await g.evaluate((el) => Object.prototype.hasOwnProperty.call(el, "options"))).toBe(false);
  expect(await openKeys(g)).toEqual(["b", "c"]);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-009 a group defined after its items adopts them", async () => {
  const tag = "ui-disclosure-group-upgrade-late";
  await mount(reserved(tag), {
    ready: false,
    init: (root, name) => {
      root.querySelector(name).options = { defaultExpandedKeys: ["b"] };
    },
    argument: tag,
  });
  const g = GT(tag);
  // Before the group exists the items are independent, uncontrolled disclosures.
  expect(await itemEl(g, "a").evaluate((el) => el.options?.expanded)).toBeUndefined();
  await itemEl(g, "a").locator('[data-ui-part="trigger"]').click();
  expect(await openKeys(g)).toEqual(["a"]);
  await defineGroup(tag);
  await expect(g).toHaveAttribute("data-ui-ready", "true");
  // The group's set decides from now on.
  expect(await openKeys(g)).toEqual(["b"]);
  expect(await stateOf(g, "a")).toMatchObject({ controlled: true, expanded: false });
  await press(g, "c");
  expect(requests(await glog(g))).toHaveLength(1);
  expect(await openKeys(g)).toEqual(["c"]);
});

test("DISCLOSURE-GROUP-009 an options replacement reverts omitted fields (disabled)", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, disabled: true }));
  const g = G();
  await expect(g).toHaveAttribute("data-ui-state", "disabled");
  await g.evaluate((el) => { el.options = {}; });
  await expect(g).not.toHaveAttribute("data-ui-state");
  expect((await stateOf(g, "a")).disabled).toBe(false);
  await press(g, "a");
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-009 an options replacement reverts omitted fields (multiplicity)", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "b"] }));
  const g = G();
  await g.evaluate((el) => { el.options = {}; });
  await tasks();
  expect(await openKeys(g)).toEqual(["a"]);
  await press(g, "c");
  expect(await openKeys(g)).toEqual(["c"]);
});

test("DISCLOSURE-GROUP-009 an explicit option takes precedence over its attribute", async () => {
  await mount(group(["a", "b"], { attrs: "allows-multiple-expanded" }), withOptions({ allowsMultipleExpanded: false }));
  const g = G();
  await press(g, "a");
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-009 a later attribute change updates its option", async () => {
  await mount(group(["a", "b"], { attrs: "allows-multiple-expanded" }), withOptions({ allowsMultipleExpanded: false }));
  const g = G();
  await g.evaluate((el) => {
    el.removeAttribute("allows-multiple-expanded");
    el.setAttribute("allows-multiple-expanded", "");
  });
  await press(g, "a");
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

test("DISCLOSURE-GROUP-009 an options update reconciles synchronously", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  const states = await g.evaluate((el) => {
    el.options = { ...el.options, expandedKeys: ["c"] };
    return [...el.querySelectorAll('[data-ui-part="trigger"]')].map((t) => t.getAttribute("aria-expanded"));
  });
  expect(states).toEqual(["false", "false", "true"]);
});

test("DISCLOSURE-GROUP-009 the lifecycle emits no requests", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await merge(g, {});
  await g.evaluate((el) => el.refresh());
  await g.evaluate((el) => { el.parentElement.append(el); });
  await tasks();
  expect(await glog(g)).toEqual([]);
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-009 refresh without changes writes nothing", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"], disabled: true }));
  const g = G();
  await tasks();
  const records = await g.evaluate(async (el) => {
    const observer = new MutationObserver(() => {});
    observer.observe(el, { subtree: true, attributes: true, childList: true, characterData: true });
    el.refresh();
    await Promise.resolve();
    el.refresh();
    const taken = observer.takeRecords().length;
    observer.disconnect();
    return taken;
  });
  expect(records).toBe(0);
});

test("DISCLOSURE-GROUP-009 late children never reattach the group", async () => {
  await mount(group([]), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await g.evaluate((el) => {
    el.__ready = [];
    new MutationObserver((records) => {
      for (const r of records) el.__ready.push(r.target.getAttribute("data-ui-ready"));
    }).observe(el, { attributes: true, attributeFilter: ["data-ui-ready"] });
  });
  await add(g, item("a"));
  await tasks();
  expect(await g.evaluate((el) => el.__ready)).toEqual([]);
  expect(await stateOf(g, "a")).toMatchObject({ expanded: true });
  await expect(g).not.toHaveAttribute("data-ui-state");
});

// ================================================================== 010
test("DISCLOSURE-GROUP-010 an uncontrolled set survives reconnection", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["b"] }));
  const g = G();
  await press(g, "c");
  await g.evaluate((el) => { el.parentElement.append(el); });
  await tasks();
  expect(await openKeys(g)).toEqual(["c"]);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["c"]);
  expect(changes(await glog(g)).length).toBe(1);
  expect(requests(await glog(g)).length).toBe(1);
});

test("DISCLOSURE-GROUP-010 a controlled group preserves nothing", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await g.evaluate((el) => {
    window.__parent = el.parentElement;
    el.remove();
    el.options = { ...el.options, expandedKeys: ["c"] };
    window.__parent.insertBefore(el, window.__parent.querySelector("#post"));
  });
  await tasks();
  expect(await openKeys(g)).toEqual(["c"]);
  expect(await glog(g)).toEqual([]);
});

/** A direct-attachment fixture: a plain root with items that attach on their own first. */
const directHtml = (keys = ["a", "b", "c"], extra = "") => `<div id="root" role="group" aria-label="Direct" ${extra}>${keys.map((key) => item(key)).join("")}</div>`;
async function direct(options = {}) {
  await suite.page.evaluate(async (opts) => {
    const module = await import("/build/behaviours/disclosure-group.js");
    const root = document.querySelector("#root");
    root.__calls = [];
    window.__answer = null;
    window.__h = module.attachDisclosureGroup(root, {
      ...opts,
      onExpandedRequest: (request) => {
        root.__calls.push(["request", request.value, request.key, request.reason]);
        return window.__answer ? window.__answer(request) : undefined;
      },
      onExpandedChange: (change) => {
        root.__calls.push(["change", change.value, change.key, change.reason]);
      },
    });
  }, options);
}
const calls = () => suite.page.evaluate(() => document.querySelector("#root").__calls);
const destroyDirect = () => suite.page.evaluate(() => window.__h?.destroy());
const rootKeys = () => suite.page.evaluate(() => [...window.__h.expandedKeys]);
const rootOpen = () =>
  suite.page.evaluate(() => [...document.querySelectorAll("#root > ui-disclosure")].filter((el) => el.expanded).map((el) => el.getAttribute("data-ui-key")));
const rootPress = async (key) => {
  await suite.page.locator(`#root > ui-disclosure[data-ui-key="${key}"] [data-ui-part="trigger"]`).focus();
  await suite.page.keyboard.press("Enter");
  await tasks();
};

test("DISCLOSURE-GROUP-010 duplicate attachment is rejected", async () => {
  await mount(directHtml(), { ready: false });
  await direct();
  try {
    const message = await suite.page.evaluate(async () => {
      const module = await import("/build/behaviours/disclosure-group.js");
      try {
        module.attachDisclosureGroup(document.querySelector("#root"), {});
      } catch (error) {
        return error.message;
      }
      return null;
    });
    expect(message).toMatch(/disclosure-group is already attached/);
    expect(await rootOpen()).toEqual([]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-010 detached attachment is rejected", async () => {
  await mount(directHtml(), { ready: false });
  const result = await suite.page.evaluate(async () => {
    const module = await import("/build/behaviours/disclosure-group.js");
    const detached = document.createElement("div");
    try {
      module.attachDisclosureGroup(detached, {});
    } catch (error) {
      return [error.message, detached.hasAttribute("data-ui-root")];
    }
    return null;
  });
  expect(result[0]).toMatch(/attachdisclosure-group requires a connected root/);
  expect(result[1]).toBe(false);
});

test("DISCLOSURE-GROUP-010 an obsolete handle cannot affect a replacement", async () => {
  await mount(directHtml(), { ready: false });
  await suite.page.evaluate(async () => {
    const module = await import("/build/behaviours/disclosure-group.js");
    const root = document.querySelector("#root");
    window.__old = module.attachDisclosureGroup(root, {});
    window.__old.destroy();
    window.__h = module.attachDisclosureGroup(root, { allowsMultipleExpanded: true, defaultExpandedKeys: ["b"] });
  });
  try {
    await suite.page.evaluate(() => {
      window.__old.update({ defaultExpandedKeys: ["a"] });
      window.__old.toggleKey("a");
      window.__old.refresh();
      window.__old.destroy();
      window.__old.destroy();
    });
    await tasks();
    expect(await rootKeys()).toEqual(["b"]);
    expect(await rootOpen()).toEqual(["b"]);
    expect(await suite.page.evaluate(() => [...window.__old.expandedKeys])).toEqual([]);
    await rootPress("a");
    expect(await rootOpen()).toEqual(["a", "b"]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-010 a late answer cannot reach a replacement", async () => {
  await mount(group(), withOptions({ expandedKeys: [] }));
  await G().evaluate((el) => { window.__old = el; });
  await press(G(), "b");
  await mount(group(), withOptions({ expandedKeys: [] }));
  const g = G();
  await suite.page.evaluate(() => { window.__old.options = { ...window.__old.options, expandedKeys: ["b"] }; });
  await tasks();
  expect(await openKeys(g)).toEqual([]);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-010 destroy restores what the group wrote", async () => {
  await mount(`<div id="root" role="group" aria-label="Direct">${item("a")}${item("b", "custom", { attrs: "disabled" })}${item("c")}</div>`, { ready: false });
  await direct({ disabled: true, defaultExpandedKeys: ["a"] });
  await destroyDirect();
  await tasks();
  const state = await suite.page.evaluate(() =>
    [...document.querySelectorAll("#root > ui-disclosure")].map((el) => ({
      disabledOption: el.options.disabled,
      expandedOption: el.options.expanded,
      triggerDisabled: el.querySelector('[data-ui-part="trigger"]').disabled,
      expanded: el.expanded,
    })),
  );
  expect(state.map((entry) => entry.disabledOption)).toEqual([undefined, undefined, undefined]);
  expect(state.map((entry) => entry.triggerDisabled)).toEqual([false, true, false]);
  // Connected items stay controlled at their last value (contract CG-08).
  expect(state.map((entry) => entry.expandedOption)).toEqual([true, false, false]);
  expect(state[0].expanded).toBe(true);
});

// ================================================================== 011
test("DISCLOSURE-GROUP-011 two groups stay isolated", async () => {
  await mount(group(["a", "b"]) + group(["a", "b"]), withOptions({ allowsMultipleExpanded: true }));
  const [one, two] = [G(0), G(1)];
  await press(one, "a");
  expect(await openKeys(one)).toEqual(["a"]);
  expect(await openKeys(two)).toEqual([]);
  expect(await glog(two)).toEqual([]);
  await press(two, "b");
  expect(await openKeys(two)).toEqual(["b"]);
  expect(await openKeys(one)).toEqual(["a"]);
  expect(requests(await glog(one))).toHaveLength(1);
});

test("DISCLOSURE-GROUP-011 destroy restores only last-owned writes", async () => {
  await mount(directHtml(), { ready: false });
  await direct({ disabled: true });
  await expect(suite.page.locator("#root")).toHaveAttribute("data-ui-state", "disabled");
  await destroyDirect();
  await expect(suite.page.locator("#root")).not.toHaveAttribute("data-ui-state");
  await expect(suite.page.locator("#root")).not.toHaveAttribute("data-ui-root");
  await mount(directHtml(), { ready: false });
  await direct({ disabled: true });
  await suite.page.locator("#root").evaluate((el) => el.setAttribute("data-ui-state", "host-value"));
  await destroyDirect();
  await expect(suite.page.locator("#root")).toHaveAttribute("data-ui-state", "host-value");
  await expect(suite.page.locator("#root")).not.toHaveAttribute("data-ui-root");
});

test("DISCLOSURE-GROUP-011 host attributes are never written", async () => {
  const markup = group(["a", "b"]).replace('role="group"', 'role="group" class="faq" data-x="1"');
  await mount(markup, withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const read = () => g.evaluate((el) => ({ role: el.getAttribute("role"), label: el.getAttribute("aria-label"), cls: el.className, x: el.dataset.x, items: [...el.children].map((c) => [c.getAttribute("data-ui-key"), c.className, c.getAttribute("role")]) }));
  const before = await read();
  await merge(g, { disabled: true });
  await press(g, "b").catch(() => undefined);
  await merge(g, { disabled: false, defaultExpandedKeys: ["b"] });
  await g.evaluate((el) => el.refresh());
  expect(await read()).toEqual(before);
});

test("DISCLOSURE-GROUP-011 the group writes no style", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a"] }));
  const g = G();
  await press(g, "b");
  await merge(g, { disabled: true });
  const styled = await g.evaluate((el) => [el, ...el.querySelectorAll("ui-disclosure, button")].filter((node) => node.hasAttribute("style")).length);
  expect(styled).toBe(0);
});

// ================================================================== 012
/** Scenarios: each runs on a fresh fixture and returns its end state. */
const SCENARIOS = {
  S1: ["single toggle", async () => {
    await mount(group(), withOptions({}));
    const g = G();
    await press(g, "a");
    await press(g, "b");
    await press(g, "b");
    return { open: await openKeys(g), changes: changes(await glog(g)).map((e) => e.value) };
  }, { open: [], changes: [["a"], ["b"], []] }],
  S2: ["multiple toggle", async () => {
    await mount(group(), withOptions({ allowsMultipleExpanded: true }));
    const g = G();
    await press(g, "a");
    await press(g, "b");
    return { open: await openKeys(g), changes: changes(await glog(g)).map((e) => e.value) };
  }, { open: ["a", "b"], changes: [["a"], ["a", "b"]] }],
  S3: ["controlled refusal", async () => {
    await mount(group(), withOptions({ expandedKeys: ["a"] }));
    const g = G();
    await press(g, "b");
    return { open: await openKeys(g), requests: requests(await glog(g)).map((e) => e.value) };
  }, { open: ["a"], requests: [["b"]] }],
  S4: ["disabled group", async () => {
    await mount(group(["a", "b"], { attrs: "disabled" }), withOptions({}));
    const g = G();
    await clickTrigger(g, "a");
    await tasks();
    return { open: await openKeys(g), log: await glog(g) };
  }, { open: [], log: [] }],
  S5: ["dynamic children and focus", async () => {
    await mount(group(), withOptions({ defaultExpandedKeys: ["d"] }));
    const g = G();
    await add(g, item("d"));
    await trig(g, "b").focus();
    await remove(g, "b");
    await tasks();
    const focused = await suite.page.evaluate(() => document.activeElement.closest("ui-disclosure")?.getAttribute("data-ui-key") ?? null);
    return { open: await openKeys(g), focused };
  }, { open: ["d"], focused: "c" }],
  S6: ["nested groups", async () => {
    const n = nested({ outerOptions: { defaultExpandedKeys: ["a"] } });
    await mount(n.html, n);
    await press(G(1), "b");
    return { inner: await openKeys(G(1)), outer: await G(0).evaluate((el) => [...el.expandedKeys]) };
  }, { inner: ["b"], outer: ["a"] }],
};
for (const [pass, order] of [[1, ["S1", "S2", "S3", "S4", "S5", "S6"]], [2, ["S6", "S5", "S4", "S3", "S2", "S1"]]]) {
  for (const id of order) {
    const [label, run, expected] = SCENARIOS[id];
    test(`DISCLOSURE-GROUP-012 scenario ${id} ${label} repeats cleanly in pass ${pass}`, async () => {
      expect(await run()).toEqual(expected);
    });
  }
}

// ================================================================== 101
test("DISCLOSURE-GROUP-101 the group request has the declared shape", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await press(g, "a");
  await g.evaluate((el) => el.toggleKey("b"));
  await tasks();
  const [fromItem, fromCommand] = requests(await glog(g));
  expect(fromItem).toMatchObject({ cancelable: true, bubbles: true, composed: true, keys: ["key", "originalEvent", "reason", "value"] });
  expect(fromCommand).toMatchObject({ cancelable: true, bubbles: true, composed: true, keys: ["key", "reason", "value"], reason: "command", key: "b", value: ["b"] });
});

test("DISCLOSURE-GROUP-101 item requests do not leave the group", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await press(g, "a");
  const out = await escaped();
  expect(out.filter((entry) => entry.name === "request")).toEqual([{ name: "request", target: "ui-disclosure-group", value: ["a"], key: "a" }]);
  expect(out.filter((entry) => entry.name === "change").map((entry) => [entry.target, entry.value])).toEqual([["ui-disclosure-group", ["a"]]]);
});

test("DISCLOSURE-GROUP-101 one request per eligible action", async () => {
  await mount(group(), withOptions({ expandedKeys: [] }));
  const g = G();
  await press(g, "a");
  await press(g, "a");
  expect(requests(await glog(g))).toHaveLength(2);
  await merge(g, { disabled: true });
  await g.evaluate((el) => el.querySelector('[data-ui-key="a"] [data-ui-part="trigger"]').click());
  await tasks();
  expect(requests(await glog(g))).toHaveLength(2);
});

// ================================================================== 102
test("DISCLOSURE-GROUP-102 a cancelled request changes nothing", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => { el.__cancel = true; });
  await press(g, "a");
  expect(requests(await glog(g))).toHaveLength(1);
  expect(changes(await glog(g))).toEqual([]);
  expect(await openKeys(g)).toEqual([]);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual([]);
});

test("DISCLOSURE-GROUP-102 a cancelled platform reveal is reverted [custom]", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => { el.__cancel = true; });
  await reveal("needle-b");
  await expect.poll(async () => requests(await glog(g)).length).toBe(1);
  await expect(itemEl(g, "b").locator('[data-ui-part="panel"]')).toHaveAttribute("hidden", "until-found");
  expect(await openKeys(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-102 a cancelled platform reveal is reverted [native]", async () => {
  await mount(group(["a", "b"], { kind: "native" }), withOptions({}));
  const g = G();
  await g.evaluate((el) => { el.__cancel = true; });
  await itemEl(g, "b").evaluate((el) => { el.querySelector("details").open = true; });
  await expect.poll(async () => requests(await glog(g)).length).toBe(1);
  await expect.poll(async () => openKeys(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-102 a callback can cancel an uncontrolled request", async () => {
  await mount(directHtml(), { ready: false });
  await direct({});
  try {
    await suite.page.evaluate(() => { window.__answer = () => false; });
    await rootPress("a");
    expect(await rootOpen()).toEqual([]);
    await suite.page.evaluate(() => { window.__answer = () => undefined; });
    await rootPress("a");
    expect(await rootOpen()).toEqual(["a"]);
    expect((await calls()).filter((c) => c[0] === "change")).toEqual([["change", ["a"], "a", "trigger"]]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-102 cancelling in controlled mode does not replace the host", async () => {
  await mount(group(), withOptions({ expandedKeys: ["a"] }));
  const g = G();
  await g.evaluate((el) => { el.__cancel = true; });
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["a"]);
  await acceptLater(g, ["b"]);
  expect(await openKeys(g)).toEqual(["b"]);
});

// ================================================================== 103
test("DISCLOSURE-GROUP-103 the change event has the declared shape", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await press(g, "a");
  const found = changes(await glog(g));
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ value: ["a"], key: "a", reason: "trigger", cancelable: false, bubbles: true, composed: true, keys: ["key", "reason", "value"] });
});

test("DISCLOSURE-GROUP-103 change fires only after an accepted commit", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await merge(g, { defaultExpandedKeys: ["b"] });
  await g.evaluate((el) => { el.refresh(); el.parentElement.append(el); });
  await g.evaluate((el) => { el.__cancel = true; });
  await press(g, "c");
  await tasks();
  expect(changes(await glog(g))).toEqual([]);
  await mount(group(), withOptions({ expandedKeys: [] }));
  await accept(G());
  await press(G(), "a");
  await tasks();
  expect(changes(await glog(G()))).toEqual([]);
});

test("DISCLOSURE-GROUP-103 change is delivered after every item shows the commit", async () => {
  await mount(group(["a", "b", "c"], { kind: "native" }), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await press(g, "b");
  const entry = changes(await glog(g))[0];
  expect(entry.snap.items).toEqual({ a: false, b: true, c: false });
  expect(entry.snap.set).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-103 request precedes commit precedes change", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await press(g, "a");
  const log = await glog(g);
  expect(log.map((entry) => entry.name)).toEqual(["request", "change"]);
  expect(log[0].snap.set).toEqual([]);
  expect(log[1].snap.set).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-103 command changes carry the command reason", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.toggleKey("a"));
  await tasks();
  await g.evaluate((el) => el.setExpandedKeys(["b"]));
  await tasks();
  expect(changes(await glog(g)).map((entry) => [entry.value, entry.key, entry.reason])).toEqual([[["a"], "a", "command"], [["b"], null, "command"]]);
});

// ================================================================== 104
test("DISCLOSURE-GROUP-104 unmounted keys are kept and ordered last", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["z", "b"] }));
  const g = G();
  await press(g, "c");
  expect(requests(await glog(g))[0].value).toEqual(["b", "c", "z"]);
  expect(await g.evaluate((el) => [...el.expandedKeys].sort())).toEqual(["b", "c", "z"]);
});

test("DISCLOSURE-GROUP-104 the readout is a copy", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const after = await g.evaluate((el) => {
    const set = el.expandedKeys;
    set.add("c");
    set.delete("a");
    return [...el.expandedKeys];
  });
  expect(after).toEqual(["a"]);
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-104 host collections are copied", async () => {
  await mount(group(), {
    init: (root) => {
      window.__keys = ["a"];
      root.querySelector("ui-disclosure-group").options = { allowsMultipleExpanded: true, expandedKeys: window.__keys };
    },
  });
  await suite.page.evaluate(() => window.__keys.push("b"));
  await tasks();
  expect(await openKeys(G())).toEqual(["a"]);
  await suite.page.evaluate(() => { delete window.__keys; });
});

test("DISCLOSURE-GROUP-104 duplicate keys collapse", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, expandedKeys: ["a", "a", "b"] }));
  expect(await openKeys(G())).toEqual(["a", "b"]);
  expect(await G().evaluate((el) => [...el.expandedKeys])).toEqual(["a", "b"]);
});

// ================================================================== 105
test("DISCLOSURE-GROUP-105 a find reveal obeys single expansion", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await reveal("needle-b");
  await expect.poll(async () => openKeys(g)).toEqual(["b"]);
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["b"], key: "b", reason: "find" });
  await tasks();
  expect((await stateOf(g, "a")).expanded).toBe(false);
});

test("DISCLOSURE-GROUP-105 a native open obeys single expansion", async () => {
  await mount(group(["a", "b", "c"], { kind: "native" }), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  await itemEl(g, "b").evaluate((el) => { el.querySelector("details").open = true; });
  await expect.poll(async () => openKeys(g)).toEqual(["b"]);
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["b"], key: "b", reason: "native" });
});

// ================================================================== 106
for (const [name, multiple, expected] of [["single", false, [["a"], ["b"]]], ["multiple", true, [["a"], ["a", "b"]]]]) {
  test(`DISCLOSURE-GROUP-106 toggleKey toggles by key (${name})`, async () => {
    await mount(group(), withOptions({ allowsMultipleExpanded: multiple }));
    const g = G();
    await g.evaluate((el) => { el.toggleKey("a"); });
    await tasks();
    await g.evaluate((el) => { el.toggleKey("b"); });
    await tasks();
    const log = await glog(g);
    expect(requests(log).map((entry) => entry.value)).toEqual(expected);
    expect(requests(log).every((entry) => entry.reason === "command")).toBe(true);
    expect(changes(log)).toHaveLength(2);
    expect(await g.evaluate((el) => [...el.expandedKeys].sort())).toEqual(expected[1]);
  });
}

test("DISCLOSURE-GROUP-106 toggleKey in controlled mode only asks", async () => {
  await mount(group(), withOptions({ expandedKeys: [] }));
  const g = G();
  await g.evaluate((el) => el.toggleKey("a"));
  await tasks();
  expect(requests(await glog(g))).toHaveLength(1);
  expect(await openKeys(g)).toEqual([]);
  expect(changes(await glog(g))).toEqual([]);
});

test("DISCLOSURE-GROUP-106 setExpandedKeys replaces the set", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  await g.evaluate((el) => el.setExpandedKeys(["b"]));
  await tasks();
  await g.evaluate((el) => el.setExpandedKeys(["b"]));
  await tasks();
  await g.evaluate((el) => el.setExpandedKeys([]));
  await tasks();
  const log = await glog(g);
  expect(requests(log).map((entry) => [entry.value, entry.key])).toEqual([[["b"], null], [[], null]]);
  expect(await openKeys(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-106 a multi-key command is trimmed in single mode", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.setExpandedKeys(["b", "a"]));
  await tasks();
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["a"], key: null, reason: "command" });
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-106 invalid command arguments throw", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  const results = await g.evaluate((el) =>
    [() => el.toggleKey(1), () => el.setExpandedKeys("ab"), () => el.setExpandedKeys([1]), () => el.toggleKey("")].map((call) => {
      try {
        call();
      } catch (error) {
        return error.name;
      }
      return null;
    }),
  );
  expect(results).toEqual(["TypeError", "TypeError", "TypeError", "TypeError"]);
  expect(await glog(g)).toEqual([]);
});

test("DISCLOSURE-GROUP-106 commands on an unattached group are ignored", async () => {
  await mount(group(), withOptions({}));
  const result = await suite.page.evaluate(async () => {
    const element = document.createElement("ui-disclosure-group");
    element.toggleKey("a");
    element.setExpandedKeys(["a"]);
    const module = await import("/build/behaviours/disclosure-group.js");
    const root = document.querySelector("#host");
    const handle = module.attachDisclosureGroup(root, {});
    handle.destroy();
    handle.toggleKey("a");
    handle.setExpandedKeys(["a"]);
    return [[...element.expandedKeys], [...handle.expandedKeys]];
  });
  expect(result).toEqual([[], []]);
});

// ================================================================== 107
const BAD_KEYS = [null, "a", 5, ["a", 5], [""]];
for (const [index, label] of ["null", "a string", "a number", "a non-string key", "an empty key"].entries()) {
  test(`DISCLOSURE-GROUP-107 invalid expandedKeys are rejected (${label})`, async () => {
    await mount(group(), {
      ready: false,
      init: (root, i) => {
        root.querySelector("ui-disclosure-group").options = { expandedKeys: [null, "a", 5, ["a", 5], [""]][i] };
      },
      argument: index,
    });
    await suite.consumeBrowserErrors(/expandedKeys must/);
    await expect(G()).toHaveAttribute("data-ui-ready", "false");
    await mount(group(), withOptions({ expandedKeys: ["a"] }));
    const message = await G().evaluate((el, bad) => {
      try {
        el.options = { ...el.options, expandedKeys: bad };
      } catch (error) {
        return error.message;
      }
      return null;
    }, BAD_KEYS[index]);
    expect(message).toMatch(/expandedKeys must/);
    expect(await openKeys(G())).toEqual(["a"]);
  });
}

for (const [label, value] of [["null", null], ["a string", "a"]]) {
  test(`DISCLOSURE-GROUP-107 invalid defaultExpandedKeys are rejected (${label})`, async () => {
    await mount(group(), {
      ready: false,
      init: (root, bad) => {
        root.querySelector("ui-disclosure-group").options = { defaultExpandedKeys: bad };
      },
      argument: value,
    });
    await suite.consumeBrowserErrors(/defaultExpandedKeys must/);
    await expect(G()).toHaveAttribute("data-ui-ready", "false");
  });
}

for (const [option, value] of [["allowsMultipleExpanded", "yes"], ["disabled", 1]]) {
  test(`DISCLOSURE-GROUP-107 non-boolean flags are rejected (${option})`, async () => {
    await mount(group(), {
      ready: false,
      init: (root, [name, bad]) => {
        root.querySelector("ui-disclosure-group").options = { [name]: bad };
      },
      argument: [option, value],
    });
    await suite.consumeBrowserErrors(/must be a boolean/);
    await expect(G()).toHaveAttribute("data-ui-ready", "false");
  });
}

for (const option of ["onExpandedRequest", "onExpandedChange"]) {
  test(`DISCLOSURE-GROUP-107 non-function callbacks are rejected (${option})`, async () => {
    await mount(directHtml(), { ready: false });
    const result = await suite.page.evaluate(async (name) => {
      const module = await import("/build/behaviours/disclosure-group.js");
      const root = document.querySelector("#root");
      try {
        module.attachDisclosureGroup(root, { [name]: 1 });
      } catch (error) {
        return [error.name, error.message, root.hasAttribute("data-ui-root")];
      }
      return null;
    }, option);
    expect(result[0]).toBe("TypeError");
    expect(result[1]).toContain(`${option} must be a function`);
    expect(result[2]).toBe(false);
  });
}

test("DISCLOSURE-GROUP-107 a controlled snapshot flipped to single mode is normalised by a request", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, expandedKeys: ["a", "b"] }));
  const g = G();
  await merge(g, { allowsMultipleExpanded: false });
  await tasks();
  expect(await openKeys(g)).toEqual(["a", "b"]);
  expect(requests(await glog(g))).toHaveLength(1);
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["a"], key: null, reason: "normalize" });
});

test("DISCLOSURE-GROUP-107 a refused update keeps the previous snapshot", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true }));
  const g = G();
  const threw = await g.evaluate((el) => {
    try {
      el.options = { allowsMultipleExpanded: "no" };
    } catch {
      return true;
    }
    return false;
  });
  expect(threw).toBe(true);
  expect((await g.evaluate((el) => el.options)).allowsMultipleExpanded).toBe(true);
  await press(g, "a");
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["a", "b"]);
});

// ================================================================== 108
test("DISCLOSURE-GROUP-108 items are controlled from their first attachment", async () => {
  await mount(group(), {
    init: (root) => {
      for (const el of root.querySelectorAll("ui-disclosure")) {
        el.__writes = [];
        new MutationObserver((records) => {
          for (const r of records) el.__writes.push(r.target.getAttribute("aria-expanded"));
        }).observe(el, { subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
      }
      root.querySelector("ui-disclosure-group").options = { defaultExpandedKeys: ["b"] };
    },
  });
  const g = G();
  for (const key of ["a", "b", "c"]) expect((await stateOf(g, key)).controlled).toBe(true);
  expect(await itemEl(g, "b").evaluate((el) => el.__writes)).toEqual(["true"]);
});

test("DISCLOSURE-GROUP-108 the group writes only expanded and disabled", async () => {
  const items = item("a", "custom", { attrs: "" }) + item("b") + item("c");
  await mount(group([], { items }), {
    init: (root) => {
      const [a, b] = root.querySelectorAll("ui-disclosure");
      a.options = { panelRole: "region", skipAnimation: true };
      b.options = { disabled: true, defaultExpanded: true };
      root.querySelector("ui-disclosure-group").options = {};
    },
  });
  const g = G();
  await merge(g, { disabled: true });
  await tasks();
  await merge(g, { disabled: false });
  await tasks();
  const options = await g.evaluate((el) => [...el.querySelectorAll("ui-disclosure")].map((item) => ({ ...item.options })));
  expect(options[0]).toEqual({ panelRole: "region", skipAnimation: true, expanded: false });
  expect(options[1]).toEqual({ disabled: true, defaultExpanded: true, expanded: false });
  expect(options[2]).toEqual({ expanded: false });
});

test("DISCLOSURE-GROUP-108 a host cannot take control of an item", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const message = await itemEl(g, "a").evaluate((el) => {
    try {
      el.options = { panelRole: "region" };
    } catch (error) {
      return error.message;
    }
    return null;
  });
  expect(message).toMatch(/control mode cannot change/);
  expect(await stateOf(g, "a")).toMatchObject({ controlled: true, expanded: true });
  await press(g, "b");
  expect(await openKeys(g)).toEqual(["b"]);
});

test("DISCLOSURE-GROUP-108 an item moved between groups follows its new group", async () => {
  await mount(group(["a", "b"]) + group(["x", "y"]), {
    init: (root) => {
      const [one, two] = root.querySelectorAll("ui-disclosure-group");
      one.options = { defaultExpandedKeys: [] };
      two.options = { defaultExpandedKeys: ["a"] };
    },
  });
  const [one, two] = [G(0), G(1)];
  await one.evaluate((el, target) => { target.append(el.querySelector('[data-ui-key="a"]')); }, await two.elementHandle());
  await tasks();
  await one.evaluate((el) => el.refresh());
  expect(await stateOf(two, "a")).toMatchObject({ expanded: true, controlled: true });
  await press(two, "a");
  expect(requests(await glog(two))).toHaveLength(1);
  expect(requests(await glog(one))).toEqual([]);
  expect(await openKeys(two)).toEqual([]);
});

test("DISCLOSURE-GROUP-108 a detached item is released", async () => {
  await mount(group(), withOptions({ disabled: true, defaultExpandedKeys: ["a"] }));
  const g = G();
  await itemEl(g, "b").evaluate((el) => { window.__gone = el; el.remove(); });
  await tasks();
  expect(await suite.page.evaluate(() => ({ ...window.__gone.options }))).toEqual({});
});

// ================================================================== 109
test("DISCLOSURE-GROUP-109 the root carries disabled", async () => {
  await mount(group(), withOptions({}));
  const g = G();
  await g.evaluate((el) => el.setAttribute("disabled", ""));
  await expect(g).toHaveAttribute("data-ui-state", "disabled");
  await g.evaluate((el) => el.removeAttribute("disabled"));
  await expect(g).not.toHaveAttribute("data-ui-state");
});

test("DISCLOSURE-GROUP-109 the root carries empty for zero children", async () => {
  await mount(group(["a"]), withOptions({}));
  const g = G();
  await expect(g).not.toHaveAttribute("data-ui-state");
  await remove(g, "a");
  await expect(g).toHaveAttribute("data-ui-state", "empty");
  await merge(g, { disabled: true });
  await expect(g).toHaveAttribute("data-ui-state", "disabled empty");
  await add(g, item("z"));
  await expect(g).toHaveAttribute("data-ui-state", "disabled");
});

test("DISCLOSURE-GROUP-109 an open child does not project onto the group", async () => {
  await mount(group(), withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a", "b"] }));
  const g = G();
  await tasks();
  const names = await g.evaluate((el) => el.getAttributeNames());
  expect(names).not.toContain("data-ui-activity");
  expect(names).not.toContain("data-ui-result");
  expect(await g.getAttribute("data-ui-state")).toBeNull();
  expect(names).not.toContain("open");
});

for (const kind of COMPOSITIONS) {
  test(`DISCLOSURE-GROUP-109 item projections follow the set [${kind}]`, async () => {
    await mount(group(["a", "b", "c"], { kind }), withOptions({ allowsMultipleExpanded: true }));
    const g = G();
    const check = async (expected) => {
      for (const key of ["a", "b", "c"]) {
        const state = await stateOf(g, key);
        expect(state.expanded, key).toBe(expected.includes(key));
        expect((state.token ?? "").split(" ").includes("expanded"), key).toBe(expected.includes(key));
      }
    };
    await check([]);
    await press(g, "a");
    await check(["a"]);
    await press(g, "c");
    await check(["a", "c"]);
    await g.evaluate((el) => el.setExpandedKeys(["b"]));
    await tasks();
    await check(["b"]);
  });
}

// ================================================================== 110
test("DISCLOSURE-GROUP-110 collapsed panels stay in the form", async () => {
  await mount(`<form id="f">${group(["a", "b", "c"])}</form>`, withOptions({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a"] }));
  const g = G();
  for (const key of ["a", "b", "c"]) await suite.page.locator(`input[name="f-${key}"]`).evaluate((el, k) => { el.value = `v-${k}`; }, key);
  const read = () => suite.page.locator("#f").evaluate((form) => [...new FormData(form).entries()]);
  const expected = [["f-a", "v-a"], ["f-b", "v-b"], ["f-c", "v-c"]];
  expect(await read()).toEqual(expected);
  await press(g, "b");
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["b"]);
  expect(await read()).toEqual(expected);
  await g.evaluate((el) => el.setExpandedKeys([]));
  await tasks();
  expect(await read()).toEqual(expected);
});

test("DISCLOSURE-GROUP-110 a trigger in a group never submits", async () => {
  const items = item("a", "custom", { type: "" }) + item("b", "custom", { type: "" });
  await mount(`<form id="f">${group([], { items })}</form>`, {
    ...withOptions({}),
    init: (root) => {
      window.__submits = 0;
      root.querySelector("#f").addEventListener("submit", (event) => {
        event.preventDefault();
        window.__submits += 1;
      });
      root.querySelector("ui-disclosure-group").options = {};
    },
  });
  const g = G();
  await trig(g, "a").click();
  await tasks();
  expect(await suite.page.evaluate(() => window.__submits)).toBe(0);
  expect(await openKeys(g)).toEqual(["a"]);
});

// ================================================================== 111
test("DISCLOSURE-GROUP-111 the group does not wait for item exit animations", async () => {
  await mount(group(), withOptions({ defaultExpandedKeys: ["a"] }));
  const g = G();
  const panel = itemEl(g, "a").locator('[data-ui-part="panel"]');
  await panel.evaluate((el) => {
    el.__animation = el.animate([{ opacity: 1 }, { opacity: 0.99 }], { duration: 1_000_000 });
  });
  await press(g, "b");
  expect(changes(await glog(g))).toHaveLength(1);
  expect(await g.evaluate((el) => [...el.expandedKeys])).toEqual(["b"]);
  expect((await stateOf(g, "b")).expanded).toBe(true);
  await expect(panel).toHaveAttribute("data-ui-transition", "exiting");
  await panel.evaluate((el) => el.__animation.cancel());
  await expect(panel).not.toHaveAttribute("data-ui-transition");
});

// ================================================================== 112
test("DISCLOSURE-GROUP-112 callbacks mirror the events", async () => {
  await mount(directHtml(), { ready: false });
  await direct({});
  try {
    await rootPress("a");
    await rootPress("b");
    expect(await calls()).toEqual([
      ["request", ["a"], "a", "trigger"],
      ["change", ["a"], "a", "trigger"],
      ["request", ["b"], "b", "trigger"],
      ["change", ["b"], "b", "trigger"],
    ]);
    expect((await escaped()).filter((entry) => entry.name === "request")).toEqual([]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-112 the direct handle follows the shared shape", async () => {
  await mount(directHtml(), { ready: false });
  await direct({ allowsMultipleExpanded: true, defaultExpandedKeys: ["a"] });
  try {
    await suite.page.evaluate(() => window.__h.update({ allowsMultipleExpanded: true, defaultExpandedKeys: ["c"], disabled: true }));
    expect(await rootKeys()).toEqual(["a"]);
    await expect(suite.page.locator("#root")).toHaveAttribute("data-ui-state", "disabled");
    await suite.page.evaluate(() => window.__h.update({}));
    await expect(suite.page.locator("#root")).not.toHaveAttribute("data-ui-state");
    await suite.page.evaluate(() => { window.__h.refresh(); window.__h.destroy(); window.__h.destroy(); });
    expect(await rootKeys()).toEqual([]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-112 direct attachment adopts existing items", async () => {
  await mount(directHtml(), { ready: false });
  // The items attached on their own: a press expands one uncontrolled.
  await suite.page.locator('#root > ui-disclosure[data-ui-key="a"] [data-ui-part="trigger"]').click();
  expect(await rootOpen()).toEqual(["a"]);
  await direct({ defaultExpandedKeys: ["b"] });
  try {
    expect(await rootOpen()).toEqual(["b"]);
    await rootPress("c");
    expect(await rootOpen()).toEqual(["c"]);
    expect((await calls()).filter((c) => c[0] === "request")).toHaveLength(1);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-112 a direct group needs refresh for new children", async () => {
  await mount(directHtml(["a", "b"]), { ready: false });
  await direct({ defaultExpandedKeys: ["d"] });
  try {
    await suite.page.evaluate((markup) => {
      const template = document.createElement("template");
      template.innerHTML = markup;
      document.querySelector("#root").append(template.content.firstElementChild);
    }, item("d"));
    await tasks();
    // Not observed: the new item is still its own, uncontrolled and collapsed.
    expect(await suite.page.locator('#root > ui-disclosure[data-ui-key="d"]').evaluate((el) => [el.options?.expanded, el.expanded])).toEqual([undefined, false]);
    await suite.page.evaluate(() => window.__h.refresh());
    expect(await rootOpen()).toEqual(["d"]);
  } finally {
    await destroyDirect();
  }
});

test("DISCLOSURE-GROUP-112 a destroyed direct group releases everything", async () => {
  await mount(directHtml(), { ready: false });
  await direct({});
  await rootPress("a");
  await destroyDirect();
  await suite.page.evaluate(() => { document.querySelector("#host").__escaped.length = 0; });
  await suite.page.locator('#root > ui-disclosure[data-ui-key="b"] [data-ui-part="trigger"]').click();
  await tasks();
  // The item is still controlled by a group that is gone: its request reaches the host as an ordinary event.
  expect((await escaped()).filter((entry) => entry.name === "request")).toEqual([{ name: "request", target: "ui-disclosure", value: true, key: "b" }]);
});

// ================================================================== 113
test("DISCLOSURE-GROUP-113 only ui-disclosure elements are items", async () => {
  await mount(group([], { items: item("a") + '<div data-ui-key="a">not an item</div>' }), withOptions({}));
  const g = G();
  await expect(g).toHaveAttribute("data-ui-ready", "true");
  await press(g, "a");
  expect(await openKeys(g)).toEqual(["a"]);
});

test("DISCLOSURE-GROUP-113 an item waiting for parts is still a member", async () => {
  const waiting = '<ui-disclosure data-ui-key="w"><h3><button type="button" data-ui-part="trigger">Waiting</button></h3></ui-disclosure>';
  await mount(group([], { items: item("a") + waiting }), withOptions({ defaultExpandedKeys: ["w"] }));
  const g = G();
  await expect(g).toHaveAttribute("data-ui-ready", "true");
  expect(await itemEl(g, "w").evaluate((el) => el.options.expanded)).toBe(true);
  await itemEl(g, "w").evaluate((el) => {
    const panel = document.createElement("div");
    panel.setAttribute("data-ui-part", "panel");
    panel.innerHTML = '<input type="text" aria-label="Field w">';
    el.append(panel);
  });
  await expect(itemEl(g, "w")).toHaveAttribute("data-ui-ready", "true");
  expect((await stateOf(g, "w")).expanded).toBe(true);
  await press(g, "a");
  expect(requests(await glog(g))[0]).toMatchObject({ value: ["a"], key: "a" });
  expect(await openKeys(g)).toEqual(["a"]);
});
