// Autocomplete family: ui-autocomplete and attachAutocomplete, composed with a ListBox.
// Requirement IDs follow the brief (docs/component-kit/components/autocomplete.md) and the
// frozen contract (docs/implementation/contracts/autocomplete.md). Plain JavaScript, one
// file-owned page, no authored CSS.
//
// Evidence labels used in titles and comments:
//   real       trusted Playwright input (keyboard, and real pointer presses through pointerPress).
//   sim-ime    SIMULATION: CompositionEvent and InputEvent with isComposing dispatched from page code.
//   engine     measures a native fact the matrix relies on, in every engine.
//   host       SIMULATION of a host: the test page plays the part of an application's search service.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/autocomplete.js",
  tags: ["ui-autocomplete"],
  verifyReleased: expectReleased,
});

// ---------------------------------------------------------------------------
// Page-side kit, installed once per file attempt.
// ---------------------------------------------------------------------------
async function installKit() {
  if (window.__kit) return;
  const behaviour = await import("/build/behaviours/autocomplete.js");
  const kit = {
    behaviour,
    calls: [],
    reset() {
      kit.calls.length = 0;
    },
    contains(text, query) {
      return text.toLowerCase().includes(query.toLowerCase());
    },
    /** Wrap a filter so that every call is recorded: the item's text, the query and the item's key. */
    recording(fn) {
      return (text, query, element) => {
        kit.calls.push({ text, query, key: element.getAttribute("data-ui-key"), isItem: element.getAttribute("data-ui-part") === "item" });
        return fn(text, query, element);
      };
    },
    filter(name) {
      if (name === "none") return undefined;
      if (name === "contains") return kit.recording(kit.contains);
      if (name === "locale") return kit.recording(behaviour.containsFilter("en-GB"));
      if (name === "startsWith") return kit.recording((text, query) => text.toLowerCase().startsWith(query.toLowerCase()));
      if (name === "notApricot") return kit.recording((text, query) => text !== "Apricot" && kit.contains(text, query));
      throw new Error(`unknown filter ${name}`);
    },
    /** Configure an element from plain data. Filters are named, because functions cannot cross into the page. */
    configure(element, config) {
      const { filter, ...rest } = config;
      element.options = { ...rest, ...(filter === undefined ? {} : { filter: kit.filter(filter) }) };
    },
    /** Record every `ui-input-request` on the element, and refuse them while `refuse` is set. */
    watchRequests(root) {
      root.__requests = [];
      root.addEventListener("ui-input-request", (event) => {
        root.__requests.push({ value: event.detail.value, reason: event.detail.reason, inputType: event.detail.inputType });
        if (root.__refuse) event.preventDefault();
      });
      return root;
    },
    /** Record every `ui-action` that bubbles to the element. */
    watchActions(root) {
      root.__actions = [];
      root.addEventListener("ui-action", (event) => root.__actions.push(event.detail.key));
      return root;
    },
    /** What a case asserts: the query, the input text, the highlight and the visibility of each item. */
    read(selector = "#fixture ui-autocomplete") {
      const root = document.querySelector(selector);
      const field = root.querySelector('[data-ui-part="input"]');
      const collection = root.querySelector('[data-ui-part="collection"]');
      const rows = collection ? [...collection.querySelectorAll('[data-ui-part="item"]')] : [];
      const activeId = field.getAttribute("aria-activedescendant");
      const tokens = (el) => (el.getAttribute("data-ui-state") ?? "").split(/\s+/).filter(Boolean);
      return {
        ready: root.getAttribute("data-ui-ready"),
        query: root.inputValue,
        inputText: field.value,
        activeKey: activeId === null ? null : (rows.find((row) => row.id === activeId)?.getAttribute("data-ui-key") ?? `missing:${activeId}`),
        highlighted: rows.filter((row) => tokens(row).includes("highlighted")).map((row) => row.getAttribute("data-ui-key")),
        visible: rows.filter((row) => !row.hasAttribute("hidden")).map((row) => row.getAttribute("data-ui-key")),
        selected: rows.filter((row) => row.getAttribute("aria-selected") === "true").map((row) => row.getAttribute("data-ui-key")),
        inputFocused: document.activeElement === field,
      };
    },
    /** Resolve after the element's MutationObserver has delivered its record and its microtask has run. */
    tick() {
      return new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
          channel.port1.close();
          resolve();
        };
        channel.port2.postMessage(0);
      });
    },
    deferred() {
      let resolve;
      const promise = new Promise((done) => {
        resolve = done;
      });
      return { promise, resolve };
    },
  };
  window.__kit = kit;
}

const page = () => suite.page;
const input = (root = "#fixture ui-autocomplete") => page().locator(`${root} [data-ui-part='input']`).first();
const read = (selector) => page().evaluate((s) => window.__kit.read(s), selector);
const tick = () => page().evaluate(() => window.__kit.tick());
const calls = () => page().evaluate(() => window.__kit.calls);
const requests = (selector = "#fixture ui-autocomplete") => page().evaluate((s) => document.querySelector(s).__requests, selector);

// ---------------------------------------------------------------------------
// Fixtures. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------
const FRUIT = [
  ["apple", "Apple"],
  ["apricot", "Apricot"],
  ["banana", "Banana"],
  ["cherry", "Cherry"],
];
const item = ([key, text], attrs = "") => `<div data-ui-part="item" data-ui-key="${key}" ${attrs}>${text}</div>`;
const items = (list = FRUIT) => list.map((entry) => item(entry)).join("");
const autocomplete = ({ id = "ac", list = items(), attrs = "", label = "Search fruit" } = {}) =>
  `<ui-autocomplete id="${id}" ${attrs}><input data-ui-part="input" aria-label="${label}"><div data-ui-part="collection" aria-label="Fruit">${list}</div></ui-autocomplete>`;

/**
 * Mount markup. Every autocomplete in it is configured before it connects, and its
 * requests are recorded. The call log is cleared first, so attach-time filter calls are counted.
 */
async function mountAutocomplete(config = {}, html = autocomplete()) {
  await page().evaluate(installKit);
  await page().evaluate(() => window.__kit.reset());
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate((root, cfg) => {
      for (const el of root.querySelectorAll("ui-autocomplete")) {
        window.__kit.configure(el, cfg);
        window.__kit.watchRequests(el);
      }
    }, config);
  });
}
const cfg = (extra = {}) => ({ filter: "contains", ...extra });

/** Focus the input and type one key at a time, so every keystroke is a real edit. */
async function typeText(text, root) {
  await input(root).focus();
  await page().keyboard.type(text);
}

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-001: the initial collection, and one filter pass per accepted update.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-001 (a) an empty initial query exposes every item and filters once per item on attach", async () => {
  await mountAutocomplete(cfg());
  const state = await read();
  expect(state.ready).toBe("true");
  expect(state.query).toBe("");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
  // One pass over four items with the empty query, and no more.
  expect((await calls()).map((c) => c.query)).toEqual(["", "", "", ""]);
});

for (const [query, visible] of [
  ["a", ["apple", "apricot", "banana"]],
  ["ap", ["apple", "apricot"]],
  ["zz", []],
]) {
  test(`AUTOCOMPLETE-001 (b) typing "${query}" runs one filter pass per keystroke, each over every item`, async () => {
    await mountAutocomplete(cfg());
    await page().evaluate(() => window.__kit.reset());
    await typeText(query);
    const log = await calls();
    expect(log.length).toBe(4 * query.length);
    // Every pass saw the query as it stood after that keystroke.
    const expected = [...query].map((_, index) => query.slice(0, index + 1));
    expect([...new Set(log.map((c) => c.query))]).toEqual(expected);
    expect((await read()).visible).toEqual(visible);
  });
}

test("AUTOCOMPLETE-001 (c) without a filter, typing leaves every item visible and the filter never runs", async () => {
  await mountAutocomplete(cfg({ filter: "none" }));
  await typeText("zz");
  const state = await read();
  expect(state.query).toBe("zz");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
  expect(await calls()).toEqual([]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-002: controlled query acceptance and refusal.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-002 (a) a refused request leaves the text, the collection and the request count consistent", async () => {
  await mountAutocomplete(cfg({ inputValue: "a" }));
  await page().evaluate(() => {
    document.querySelector("#fixture ui-autocomplete").__refuse = true;
  });
  await input().focus();
  await page().keyboard.press("End");
  await page().keyboard.type("p");
  const state = await read();
  expect(state.inputText).toBe("a");
  expect(state.query).toBe("a");
  expect(state.visible).toEqual(["apple", "apricot", "banana"]);
  expect((await requests()).map((r) => r.value)).toEqual(["ap"]);
});

test("AUTOCOMPLETE-002 (b) an accepted request commits the query, and a host update replaces it without a request", async () => {
  await mountAutocomplete(cfg({ inputValue: "a" }));
  await input().focus();
  await page().keyboard.press("End");
  await page().keyboard.type("n");
  let state = await read();
  expect(state.query).toBe("an");
  expect(state.inputText).toBe("an");
  expect(state.visible).toEqual(["banana"]);
  expect((await requests()).map((r) => r.value)).toEqual(["an"]);
  await page().evaluate(() => {
    window.__kit.configure(document.querySelector("#fixture ui-autocomplete"), { inputValue: "x", filter: "contains" });
  });
  state = await read();
  expect(state.query).toBe("x");
  expect(state.inputText).toBe("x");
  expect(state.visible).toEqual([]);
  expect((await requests()).length).toBe(1);
});

test("AUTOCOMPLETE-002 (c) switching the control mode is refused and leaves the state unchanged", async () => {
  await mountAutocomplete(cfg({ inputValue: "x" }));
  const message = await page().evaluate(() => {
    try {
      document.querySelector("#fixture ui-autocomplete").options = { filter: window.__kit.filter("contains") };
      return "accepted";
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toMatch(/control mode/);
  const state = await read();
  expect(state.query).toBe("x");
  expect(state.inputText).toBe("x");
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-003: composition is held until it ends, then reconciled once (sim-ime).
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-003 (a) (sim-ime) composition does not filter or request until it ends, then reconciles once", async () => {
  await mountAutocomplete(cfg());
  await input().focus();
  await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    field.value = "a";
    field.dispatchEvent(new InputEvent("input", { data: "a", inputType: "insertCompositionText", isComposing: true }));
    field.value = "an";
    field.dispatchEvent(new InputEvent("input", { data: "n", inputType: "insertCompositionText", isComposing: true }));
  });
  let state = await read();
  expect(state.query).toBe("");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
  expect(state.activeKey).toBeNull();
  expect((await calls()).length).toBe(4);
  expect((await requests()).length).toBe(0);

  await page().evaluate(() => {
    document.querySelector("#fixture [data-ui-part='input']").dispatchEvent(new CompositionEvent("compositionend", { data: "an" }));
  });
  state = await read();
  expect(state.query).toBe("an");
  expect(state.inputText).toBe("an");
  expect(state.visible).toEqual(["banana"]);
  expect(state.activeKey).toBe("banana");
  expect((await requests()).map((r) => [r.value, r.reason])).toEqual([["an", "input"]]);
  // Four calls at attach, and four for the single reconciliation.
  expect((await calls()).length).toBe(8);
});

test("AUTOCOMPLETE-003 (b) (sim-ime) compositionend that repeats the accepted text makes no second request", async () => {
  await mountAutocomplete(cfg());
  await input().focus();
  await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    field.value = "an";
    field.dispatchEvent(new InputEvent("input", { data: "an", inputType: "insertCompositionText", isComposing: true }));
    field.dispatchEvent(new CompositionEvent("compositionend", { data: "an" }));
    field.dispatchEvent(new InputEvent("input", { data: "an", inputType: "insertFromComposition", isComposing: false }));
  });
  expect((await requests()).map((r) => r.value)).toEqual(["an"]);
  expect((await read()).query).toBe("an");
});

test("AUTOCOMPLETE-003 (b2) (sim-ime) compositionend with text the input has not yet reported is one proposal", async () => {
  await mountAutocomplete(cfg());
  await input().focus();
  await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    field.value = "ban";
    field.dispatchEvent(new CompositionEvent("compositionend", { data: "ban" }));
  });
  expect((await requests()).map((r) => [r.value, r.inputType])).toEqual([["ban", "insertCompositionText"]]);
  expect((await read()).visible).toEqual(["banana"]);
});

test("AUTOCOMPLETE-003 (c) (sim-ime) Enter during composition belongs to the composition and activates nothing", async () => {
  await mountAutocomplete(cfg({ collection: { selectionMode: "single" } }));
  await typeText("a");
  await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true }));
  });
  const state = await read();
  expect(state.selected).toEqual([]);
  expect(state.activeKey).toBe("apple");
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-004: default first-item focus, and disableAutoFocusFirst.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-004 (a) by default, typing forward highlights the first visible item", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  const state = await read();
  expect(state.activeKey).toBe("apple");
  expect(state.highlighted).toEqual(["apple"]);
  expect(state.inputFocused).toBe(true);
});

test("AUTOCOMPLETE-004 (b) disableAutoFocusFirst leaves nothing highlighted after typing forward", async () => {
  await mountAutocomplete(cfg({ disableAutoFocusFirst: true }));
  await typeText("ap");
  const state = await read();
  expect(state.activeKey).toBeNull();
  expect(state.highlighted).toEqual([]);
  expect(await input().getAttribute("aria-activedescendant")).toBeNull();
});

test("AUTOCOMPLETE-004 (c) engine: typing reports insertText and Backspace reports deleteContentBackward", async () => {
  await mountAutocomplete(cfg());
  await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    window.__kit.types = [];
    field.addEventListener("beforeinput", (event) => window.__kit.types.push(event.inputType));
  });
  await typeText("ab");
  await page().keyboard.press("Backspace");
  expect(await page().evaluate(() => window.__kit.types)).toEqual(["insertText", "insertText", "deleteContentBackward"]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-005: virtual focus keeps typing focus in the input; actual focus gives a Tab route.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-005 (a) virtual navigation keeps DOM focus in the input and references an existing eligible item", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  const state = await read();
  expect(state.inputFocused).toBe(true);
  expect(state.activeKey).toBe("apricot");
  expect(state.highlighted).toEqual(["apricot"]);
  const referenced = await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    const target = document.getElementById(field.getAttribute("aria-activedescendant"));
    return {
      insideCollection: document.querySelector("#fixture [data-ui-part='collection']").contains(target),
      hidden: target.hasAttribute("hidden"),
      disabled: target.hasAttribute("aria-disabled"),
    };
  });
  expect(referenced).toEqual({ insideCollection: true, hidden: false, disabled: false });
  await page().keyboard.press("ArrowUp");
  expect((await read()).activeKey).toBe("apple");
});

test("AUTOCOMPLETE-005 (d) the input names its collection, asks for no browser assistance, and releases every attribute on destroy", async () => {
  await mountAutocomplete(cfg());
  const during = await page().evaluate(() => {
    const field = document.querySelector("#fixture [data-ui-part='input']");
    const collection = document.querySelector("#fixture [data-ui-part='collection']");
    return {
      controlsIsCollection: document.getElementById(field.getAttribute("aria-controls")) === collection,
      generatedId: collection.id.startsWith("ui-autocomplete-"),
      autocompleteAttr: field.getAttribute("aria-autocomplete"),
      autocomplete: field.getAttribute("autocomplete"),
      autocorrect: field.getAttribute("autocorrect"),
      spellcheck: field.getAttribute("spellcheck"),
      enterkeyhint: field.getAttribute("enterkeyhint"),
    };
  });
  expect(during).toEqual({ controlsIsCollection: true, generatedId: true, autocompleteAttr: "list", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "go" });
  const after = await page().evaluate(() => {
    const el = document.querySelector("#fixture ui-autocomplete");
    const field = el.querySelector("[data-ui-part='input']");
    const collection = el.querySelector("[data-ui-part='collection']");
    el.remove();
    return {
      controls: field.hasAttribute("aria-controls"),
      autocompleteAttr: field.hasAttribute("aria-autocomplete"),
      autocomplete: field.hasAttribute("autocomplete"),
      autocorrect: field.hasAttribute("autocorrect"),
      spellcheck: field.hasAttribute("spellcheck"),
      enterkeyhint: field.hasAttribute("enterkeyhint"),
      collectionId: collection.hasAttribute("id"),
    };
  });
  expect(after).toEqual({ controls: false, autocompleteAttr: false, autocomplete: false, autocorrect: false, spellcheck: false, enterkeyhint: false, collectionId: false });
});

test("AUTOCOMPLETE-005 (e) focus leaving and returning keeps the highlight, as the source restores it on refocus", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  await page().locator("#before-fixture").focus();
  expect((await read()).inputFocused).toBe(false);
  await input().focus();
  const state = await read();
  expect(state.inputFocused).toBe(true);
  expect(state.activeKey).toBe("apricot");
});

test("AUTOCOMPLETE-005 (f) Left and Right move the caret and keep the highlight (source keeps the collection's focused key)", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("ArrowLeft");
  expect(await page().evaluate(() => document.querySelector("#fixture [data-ui-part='input']").selectionStart)).toBe(1);
  expect((await read()).activeKey).toBe("apricot");
  await page().keyboard.press("ArrowRight");
  expect((await read()).activeKey).toBe("apricot");
});

test("AUTOCOMPLETE-005 (b) actual focus mode makes the collection tabbable and never sets an active descendant", async () => {
  await mountAutocomplete(cfg({ disableVirtualFocus: true }));
  await typeText("ap");
  expect(await input().getAttribute("aria-activedescendant")).toBeNull();
  await page().keyboard.press("Tab");
  const focus = await page().evaluate(() => {
    const active = document.activeElement;
    const collection = document.querySelector("#fixture [data-ui-part='collection']");
    return { inCollection: collection === active || collection.contains(active), isInput: active.matches("[data-ui-part='input']") };
  });
  expect(focus).toEqual({ inCollection: true, isInput: false });
});

test("AUTOCOMPLETE-005 (c) a real pointer press on the input releases the highlight and keeps focus in the input", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  expect((await read()).activeKey).toBe("apricot");
  await pointerPress(page(), input());
  const state = await read();
  expect(state.activeKey).toBeNull();
  expect(state.inputFocused).toBe(true);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-006: a removed, disabled or filtered-out active item.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-006 (a) removing the highlighted item moves the highlight to the next surviving item in order", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  expect((await read()).activeKey).toBe("apple");
  await page().evaluate(() => document.querySelector("#fixture [data-ui-key='apple']").remove());
  await tick();
  const state = await read();
  expect(state.activeKey).toBe("apricot");
  expect(state.highlighted).toEqual(["apricot"]);
});

test("AUTOCOMPLETE-006 (b) disabling the highlighted item removes the active descendant, because the collection has no successor for an inert item", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().evaluate(() => document.querySelector("#fixture [data-ui-key='apple']").setAttribute("aria-disabled", "true"));
  await tick();
  expect((await read()).activeKey).toBeNull();
  expect(await input().getAttribute("aria-activedescendant")).toBeNull();
});

test("AUTOCOMPLETE-006 (c) a filter change that hides the highlighted item moves the highlight to the next item in order", async () => {
  await mountAutocomplete(cfg());
  await typeText("a");
  await page().keyboard.press("ArrowDown");
  expect((await read()).activeKey).toBe("apricot");
  await page().evaluate(() => {
    window.__kit.configure(document.querySelector("#fixture ui-autocomplete"), { filter: "notApricot" });
  });
  const state = await read();
  expect(state.query).toBe("a");
  expect(state.visible).toEqual(["apple", "banana"]);
  expect(state.activeKey).toBe("banana");
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-007: a custom filter receives the actual item, its text and the query.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-007 (a) the filter receives the item element and its text, collapsing nested rich content", async () => {
  await mountAutocomplete(cfg(), autocomplete({ list: `${item(["rocket", "Ro<b>cket</b>"])}${item(["apple", "Apple"])}` }));
  await page().evaluate(() => window.__kit.reset());
  await typeText("r");
  expect((await calls()).filter((c) => c.key === "rocket")).toEqual([{ text: "Rocket", query: "r", key: "rocket", isItem: true }]);
});

test("AUTOCOMPLETE-007 (b) accented text matches under the explicit locale policy, and the filter receives the composed text", async () => {
  await mountAutocomplete(cfg({ filter: "locale" }), autocomplete({ list: `${item(["cafe", "Café"])}${item(["tea", "Tea"])}` }));
  await page().evaluate(() => window.__kit.reset());
  await typeText("cafe");
  expect((await read()).visible).toEqual(["cafe"]);
  const seen = (await calls()).filter((c) => c.query === "cafe" && c.key === "cafe").map((c) => c.text);
  expect(seen).toEqual(["Café"]);
});

test("AUTOCOMPLETE-007 (c) right-to-left input reaches the filter exactly as typed", async () => {
  const query = "مرحبا";
  await mountAutocomplete(cfg(), autocomplete({ list: `${item(["ar", "مرحبا بالعالم"])}${item(["en", "Hello"])}`, attrs: 'dir="rtl"' }));
  await page().evaluate(() => window.__kit.reset());
  await input().focus();
  await page().keyboard.insertText(query);
  const seen = (await calls()).filter((c) => c.key === "ar").map((c) => c.query);
  expect(seen).toEqual([query]);
  expect((await read()).visible).toEqual(["ar"]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-008: the bound collection keeps its own selection and action semantics.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-008 (a) Enter selects the highlighted item through the listbox and dispatches no action", async () => {
  await mountAutocomplete(cfg({ collection: { selectionMode: "single" } }));
  await page().evaluate(() => window.__kit.watchActions(document.querySelector("#fixture ui-autocomplete")));
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  await page().keyboard.press("Enter");
  const state = await read();
  expect(state.selected).toEqual(["apricot"]);
  expect(state.inputFocused).toBe(true);
  expect(await page().evaluate(() => document.querySelector("#fixture ui-autocomplete").__actions)).toEqual([]);
});

test("AUTOCOMPLETE-008 (b) Enter on an item with actions dispatches one action and selects nothing", async () => {
  await mountAutocomplete(cfg({ collection: { actions: true, selectionMode: "none" } }));
  await page().evaluate(() => window.__kit.watchActions(document.querySelector("#fixture ui-autocomplete")));
  await typeText("ap");
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => document.querySelector("#fixture ui-autocomplete").__actions)).toEqual(["apple"]);
  expect((await read()).selected).toEqual([]);
});

test("AUTOCOMPLETE-008 (c) Enter with nothing highlighted activates nothing", async () => {
  await mountAutocomplete(cfg({ collection: { selectionMode: "single" }, disableAutoFocusFirst: true }));
  await page().evaluate(() => window.__kit.watchActions(document.querySelector("#fixture ui-autocomplete")));
  await typeText("ap");
  expect((await read()).activeKey).toBeNull();
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => document.querySelector("#fixture ui-autocomplete").__actions)).toEqual([]);
  expect((await read()).selected).toEqual([]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-009: stale asynchronous results cannot overwrite a newer query (host).
// ---------------------------------------------------------------------------
/**
 * The host (the test page) numbers its own requests: it counts `ui-input-request` events and tags each search with
 * the count when it asks. A stale answer is one whose tag is no longer the latest. `discard` says whether the host
 * checks its tag before rendering, or renders anyway. The component never discards results and never takes the
 * query from them.
 */
async function staleResults(discard) {
  await mountAutocomplete(cfg(), autocomplete({ list: "" }));
  await page().evaluate(() => {
    const el = document.querySelector("#fixture ui-autocomplete");
    const kit = window.__kit;
    kit.token = 0;
    kit.asked = [];
    el.addEventListener("ui-input-request", () => {
      kit.token += 1;
    });
    kit.ask = (query) => {
      const entry = { query, tag: kit.token, ...kit.deferred() };
      kit.asked.push(entry);
      return entry;
    };
    kit.render = (rows) => {
      const list = el.querySelector("[data-ui-part='collection']");
      list.replaceChildren(
        ...rows.map(([key, text]) => {
          const node = document.createElement("div");
          node.setAttribute("data-ui-part", "item");
          node.setAttribute("data-ui-key", key);
          node.textContent = text;
          return node;
        }),
      );
    };
  });
  await input().focus();
  await page().keyboard.type("a");
  await page().evaluate(() => window.__kit.ask("a"));
  await page().keyboard.type("p");
  await page().evaluate(() => window.__kit.ask("ap"));
  return page().evaluate(async (useDiscard) => {
    const kit = window.__kit;
    const el = document.querySelector("#fixture ui-autocomplete");
    const [forA, forAp] = kit.asked;
    const settle = async (entry) => {
      const rows = await entry.promise;
      if (useDiscard && entry.tag !== kit.token) return "discarded";
      kit.render(rows);
      return "rendered";
    };
    forAp.resolve([["apple", "Apple"], ["apricot", "Apricot"]]);
    const newer = await settle(forAp);
    await new Promise((done) => setTimeout(done, 0));
    forA.resolve([["banana", "Banana"]]);
    const stale = await settle(forA);
    return { newer, stale, query: el.inputValue, tags: [forA.tag, forAp.tag] };
  }, discard);
}

test("AUTOCOMPLETE-009 (a) (host) a stale answer is discarded by the host's own request tag and the newer query stays in force", async () => {
  const outcome = await staleResults(true);
  expect(outcome).toEqual({ newer: "rendered", stale: "discarded", query: "ap", tags: [1, 2] });
  const state = await read();
  expect(state.inputText).toBe("ap");
  expect(state.visible).toEqual(["apple", "apricot"]);
});

test("AUTOCOMPLETE-009 (b) (host) a stale answer rendered anyway cannot change the accepted query, which filters what is shown", async () => {
  const outcome = await staleResults(false);
  expect(outcome).toEqual({ newer: "rendered", stale: "rendered", query: "ap", tags: [1, 2] });
  await tick();
  const state = await read();
  expect(state.query).toBe("ap");
  expect(state.inputText).toBe("ap");
  // "Banana" does not match the accepted query "ap", so the late rows are hidden.
  expect(state.visible).toEqual([]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-010: independent bindings do not share state.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-010 (a) two autocompletes keep their own query, highlight and visibility", async () => {
  await mountAutocomplete(cfg(), `${autocomplete({ id: "one", label: "One" })}${autocomplete({ id: "two", label: "Two" })}`);
  await typeText("ap", "#fixture #one");
  await page().keyboard.press("ArrowDown");
  const one = await read("#fixture #one");
  const two = await read("#fixture #two");
  expect([one.query, one.activeKey]).toEqual(["ap", "apricot"]);
  expect([two.query, two.activeKey, two.highlighted]).toEqual(["", null, []]);
  expect(two.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
});

test("AUTOCOMPLETE-010 (b) typing in the second binding leaves the first binding's query and highlight alone", async () => {
  await mountAutocomplete(cfg(), `${autocomplete({ id: "one", label: "One" })}${autocomplete({ id: "two", label: "Two" })}`);
  await typeText("ap", "#fixture #one");
  await typeText("ban", "#fixture #two");
  const one = await read("#fixture #one");
  const two = await read("#fixture #two");
  // Focus leaving the first input keeps its highlight (source parity, decision 10): it is restored on refocus.
  expect([one.query, one.activeKey, one.visible]).toEqual(["ap", "apple", ["apple", "apricot"]]);
  expect([two.query, two.visible]).toEqual(["ban", ["banana"]]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-011: scripted variants of the attachment contract.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-011 (a) options assigned before the element connects apply on its first attachment", async () => {
  await mountAutocomplete(cfg({ defaultInputValue: "an" }));
  const state = await read();
  expect(state.ready).toBe("true");
  expect(state.inputText).toBe("an");
  expect(state.visible).toEqual(["banana"]);
});

test("AUTOCOMPLETE-011 (b) a collection part that arrives late makes the element ready and attaches the controller", async () => {
  await page().evaluate(installKit);
  await suite.mount(`<ui-autocomplete id="late"><input data-ui-part="input" aria-label="Late"></ui-autocomplete>`, async (fixture) => {
    await fixture.evaluate((root) => window.__kit.configure(root.querySelector("ui-autocomplete"), { filter: "contains" }));
  });
  expect((await read("#fixture #late")).ready).toBe("false");
  await page().evaluate((list) => {
    document.querySelector("#fixture #late").insertAdjacentHTML("beforeend", `<div data-ui-part="collection" aria-label="Late list">${list}</div>`);
  }, items());
  await tick();
  const state = await read("#fixture #late");
  expect(state.ready).toBe("true");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
});

test("AUTOCOMPLETE-011 (c) replacing the options snapshot reverts omitted fields to their defaults and keeps the uncontrolled query", async () => {
  await mountAutocomplete(cfg({ defaultInputValue: "an" }));
  await page().evaluate(() => {
    document.querySelector("#fixture ui-autocomplete").options = {};
  });
  const state = await read();
  expect(state.query).toBe("an");
  expect(state.inputText).toBe("an");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
});

test("AUTOCOMPLETE-011 (d) a controlled options assignment reconciles synchronously and raises no request", async () => {
  await mountAutocomplete(cfg({ inputValue: "" }));
  const result = await page().evaluate(() => {
    const el = document.querySelector("#fixture ui-autocomplete");
    el.options = { inputValue: "ap", filter: window.__kit.filter("contains") };
    const field = el.querySelector("[data-ui-part='input']");
    return {
      inputText: field.value,
      visible: [...el.querySelectorAll("[data-ui-part='item']")].filter((row) => !row.hasAttribute("hidden")).map((row) => row.getAttribute("data-ui-key")),
      requests: el.__requests.length,
    };
  });
  expect(result).toEqual({ inputText: "ap", visible: ["apple", "apricot"], requests: 0 });
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-012: disconnect, duplicate attachment, obsolete handles and fixture replacement.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-012 (a) disconnect and reconnect keep the uncontrolled query and attach exactly one collection", async () => {
  await mountAutocomplete(cfg());
  await typeText("an");
  await page().evaluate(() => {
    const el = document.querySelector("#fixture ui-autocomplete");
    const parent = el.parentNode;
    parent.removeChild(el);
    parent.appendChild(el);
  });
  await tick();
  const state = await read();
  expect(state.query).toBe("an");
  expect(state.inputText).toBe("an");
  expect(state.visible).toEqual(["banana"]);
  expect(await page().evaluate(() => document.querySelector("#fixture [data-ui-part='collection']").getAttribute("data-ui-root"))).toBe("listbox");
});

test("AUTOCOMPLETE-012 (b) a second attachment to the same root is refused and the first keeps working", async () => {
  await mountAutocomplete(cfg());
  const message = await page().evaluate(() => {
    try {
      window.__kit.behaviour.attachAutocomplete(document.querySelector("#fixture ui-autocomplete"), {});
      return "accepted";
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toMatch(/already attached/);
  await typeText("ap");
  expect((await read()).visible).toEqual(["apple", "apricot"]);
});

test("AUTOCOMPLETE-012 (c) an obsolete handle cannot change a replacement attachment on the same root", async () => {
  await page().evaluate(installKit);
  await suite.mount(`<div id="plain"><input data-ui-part="input" aria-label="Plain"><div data-ui-part="collection">${items()}</div></div>`);
  const outcome = await page().evaluate(() => {
    const root = document.querySelector("#fixture #plain");
    const { behaviour, filter } = { behaviour: window.__kit.behaviour, filter: window.__kit.filter };
    const first = behaviour.attachAutocomplete(root, { filter: filter("contains") });
    first.destroy();
    first.destroy();
    const second = behaviour.attachAutocomplete(root, { filter: filter("contains") });
    first.update({ inputValue: "zz", filter: filter("contains") });
    first.refresh();
    return {
      secondQuery: second.inputValue,
      firstQuery: first.inputValue,
      marker: root.getAttribute("data-ui-root"),
      visible: [...root.querySelectorAll("[data-ui-part='item']")].filter((row) => !row.hasAttribute("hidden")).length,
      destroySecond: (() => {
        second.destroy();
        return root.hasAttribute("data-ui-root");
      })(),
    };
  });
  expect(outcome).toEqual({ secondQuery: "", firstQuery: "", marker: "autocomplete", visible: 4, destroySecond: false });
});

test("AUTOCOMPLETE-012 (d) replacing the fixture mid-case releases the old attachment and the new one starts from its own state", async () => {
  await mountAutocomplete(cfg());
  await typeText("a");
  await page().evaluate(installKit);
  await suite.mount(autocomplete({ id: "next" }), async (fixture) => {
    await fixture.evaluate((root) => window.__kit.configure(root.querySelector("ui-autocomplete"), { filter: "contains" }));
  });
  const state = await read("#fixture #next");
  expect(state.query).toBe("");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-013: nested components stay out of the outer query, and destroy restores only owned writes.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-013 (a) a nested autocomplete keeps its own items and query out of the outer filter", async () => {
  const nested = `<ui-autocomplete id="inner"><input data-ui-part="input" aria-label="Inner"><div data-ui-part="collection" aria-label="Inner list"><div data-ui-part="item" data-ui-key="x">X</div></div></ui-autocomplete>`;
  const outer = `<ui-autocomplete id="outer"><input data-ui-part="input" aria-label="Outer"><div data-ui-part="collection" aria-label="Outer list">${item(["apple", "Apple"])}<div>${nested}</div></div></ui-autocomplete>`;
  await mountAutocomplete(cfg(), outer);
  await typeText("q", "#fixture #outer");
  const result = await page().evaluate(() => {
    const outerEl = document.querySelector("#fixture #outer");
    const innerEl = document.querySelector("#fixture #inner");
    return {
      outerQuery: outerEl.inputValue,
      innerQuery: innerEl.inputValue,
      innerItemHidden: innerEl.querySelector("[data-ui-key='x']").hasAttribute("hidden"),
      outerItemHidden: outerEl.querySelector("[data-ui-key='apple']").hasAttribute("hidden"),
    };
  });
  expect(result).toEqual({ outerQuery: "q", innerQuery: "", innerItemHidden: false, outerItemHidden: true });
});

test("AUTOCOMPLETE-013 (b) destroying the attachment restores the items it hid and leaves the host's own hidden item alone", async () => {
  await mountAutocomplete(cfg(), autocomplete({ list: `${item(["apple", "Apple"])}${item(["cherry", "Cherry"])}${item(["date", "Date"], "hidden")}` }));
  await typeText("ap");
  const before = await read();
  expect(before.visible).toEqual(["apple"]);
  const after = await page().evaluate(() => {
    const el = document.querySelector("#fixture ui-autocomplete");
    window.__kit.saved = el;
    el.remove();
    return [...el.querySelectorAll("[data-ui-part='item']")].map((row) => [row.getAttribute("data-ui-key"), row.hasAttribute("hidden")]);
  });
  expect(after).toEqual([["apple", false], ["cherry", false], ["date", true]]);
  expect(await page().evaluate(() => window.__kit.saved.hasAttribute("data-ui-root"))).toBe(false);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-014: the same scenarios run twice on one page, forward then reversed, with the baseline checked after each.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-014 runs three scenarios twice, forward then reversed, and returns to the released baseline each time", async () => {
  const scenarios = [
    async () => {
      await mountAutocomplete(cfg());
      await typeText("ap");
      await page().keyboard.press("ArrowDown");
      expect((await read()).activeKey).toBe("apricot");
    },
    async () => {
      await mountAutocomplete(cfg({ inputValue: "a" }));
      await page().evaluate(() => {
        document.querySelector("#fixture ui-autocomplete").__refuse = true;
      });
      await input().focus();
      await page().keyboard.press("End");
      await page().keyboard.type("n");
      expect((await read()).query).toBe("a");
    },
    async () => {
      await mountAutocomplete(cfg({ disableVirtualFocus: true }));
      await typeText("b");
      expect((await read()).visible).toEqual(["banana"]);
    },
  ];
  const before = await lateCallbacks(page());
  for (const order of [scenarios, [...scenarios].reverse()]) {
    for (const scenario of order) {
      await scenario();
      await suite.unmount();
    }
  }
  expect(await lateCallbacks(page())).toBe(before);
});

// ---------------------------------------------------------------------------
// AUTOCOMPLETE-101 (contract addition): Escape clears a non-empty query, as the source's search field does.
// Source: RA useSearchField.ts 80-88 clears the value and returns on Escape; 121-122 runs it after the collection,
// and only when the key has not been handled. useAutocomplete.ts 351-358 forwards Escape and does not clear.
// ---------------------------------------------------------------------------
test("AUTOCOMPLETE-101 (a) Escape clears a non-empty query, releases the highlight and reports the reason", async () => {
  await mountAutocomplete(cfg());
  await typeText("ap");
  await page().keyboard.press("ArrowDown");
  expect((await read()).activeKey).toBe("apricot");
  await page().keyboard.press("Escape");
  const state = await read();
  expect(state.query).toBe("");
  expect(state.inputText).toBe("");
  expect(state.visible).toEqual(["apple", "apricot", "banana", "cherry"]);
  expect(state.activeKey).toBeNull();
  expect((await requests()).map((r) => [r.value, r.reason])).toEqual([["a", "input"], ["ap", "input"], ["", "escape"]]);
});

test("AUTOCOMPLETE-101 (b) Escape with an empty query makes no request and is left undefaulted for an enclosing dialog", async () => {
  await mountAutocomplete(cfg());
  await page().evaluate(() => {
    window.__kit.escapeDefaultPrevented = null;
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") window.__kit.escapeDefaultPrevented = event.defaultPrevented;
    });
  });
  await input().focus();
  await page().keyboard.press("Escape");
  expect(await page().evaluate(() => window.__kit.escapeDefaultPrevented)).toBe(false);
  expect((await requests()).length).toBe(0);
});

test("AUTOCOMPLETE-101 (c) a refused Escape keeps the controlled query in the input and the collection", async () => {
  await mountAutocomplete(cfg({ inputValue: "ap" }));
  await page().evaluate(() => {
    document.querySelector("#fixture ui-autocomplete").__refuse = true;
  });
  await input().focus();
  await page().keyboard.press("Escape");
  const state = await read();
  expect(state.query).toBe("ap");
  expect(state.inputText).toBe("ap");
  expect(state.visible).toEqual(["apple", "apricot"]);
  expect((await requests()).map((r) => [r.value, r.reason])).toEqual([["", "escape"]]);
});
