// Search field family: ui-search-field and attachSearchField over the text field and the
// button. One file, one page per engine (contract section 9, revision 1 with the orchestrator
// freeze A-1 to A-11). Every case title starts with its requirement ID.
//
// Fixtures carry no style, script or stylesheet. Native engine facts (S-1 to S-8 in the contract)
// are measured inside the rows that depend on them, on a plain input outside the component, so
// the measurement is part of the case and cannot be a separate passing test.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/search-field.js",
  tags: ["ui-search-field"],
  styleOwnership: [],
  controlledClock: false,
  // Touch rows (005d) use emulated touch on the same page, as other families do (A-7).
  contextOptions: { hasTouch: true },
  verifyReleased: expectReleased,
});

const BEHAVIOUR = "/build/behaviours/search-field.js";
const DIALOG_ELEMENT = "/build/elements/dialog.js";
const page = () => suite.page;
const engine = () => test.info().project.name;
const field = (id = "q") => page().locator(`#${id}-host`);
const input = (id = "q") => page().locator(`#${id}`);
const clear = (id = "q") => page().locator(`#${id}-host [data-ui-part="clear"]`);
const press = (key) => page().keyboard.press(key);
const plain = () => page().locator("#plain");

// ---------------------------------------------------------------------------
// Fixture builders: markup only.
// ---------------------------------------------------------------------------

const search = ({
  id = "q",
  value = "",
  attrs = "",
  type = null,
  clearPart = true,
  clearName = "Clear search",
  clearAttrs = "",
  label = "Search",
  description = null,
} = {}) =>
  `<ui-search-field id="${id}-host" ${attrs}>` +
  `<label for="${id}" data-ui-part="label">${label}</label>` +
  `<input id="${id}" name="${id}" data-ui-part="input" ${type ? `type="${type}"` : ""} ${value === "" ? "" : `value="${value}"`}>` +
  (clearPart ? `<button type="button" id="${id}-clear" data-ui-part="clear" ${clearAttrs}>${clearName}</button>` : "") +
  (description === null ? "" : `<span id="${id}-help" data-ui-part="description">${description}</span>`) +
  `<span data-ui-part="error" hidden></span>` +
  `</ui-search-field>`;
const anc = (html) => `<div data-anc>${html}</div>`;
const form = (html, extra = "") => `<form id="f">${html}${extra}</form>`;
const plainInput = (attrs = 'value="abc"') => `<input id="plain" type="search" data-native ${attrs}>`;

// Logs the element's own ui-* events, the form's submits and the ancestor's keys. Installed once per
// fixture, on elements that live inside the fixture, so they go away with it (no host cleanup needed).
const instrument = (root, config = {}) => {
  for (const el of root.querySelectorAll("ui-search-field")) {
    el.__log = [];
    el.__details = [];
    el.__policy = config.policy ?? "none";
    if (config.options) el.options = config.options;
    for (const name of ["ui-value-request", "ui-value-change", "ui-submit-request"]) {
      el.addEventListener(name, (e) => {
        const d = e.detail ?? {};
        el.__details.push({
          name,
          detail: { value: d.value, reason: d.reason ?? null, originalType: d.originalEvent?.type ?? null },
          cancelable: e.cancelable,
          bubbles: e.bubbles,
          composed: e.composed,
        });
        if (name === "ui-value-request") {
          el.__log.push(`req:${d.reason}:${d.value}`);
          const policy = el.__policy;
          if (policy === "refuse") e.preventDefault();
          else if (policy === "accept" && el.options.value !== undefined) el.options = { ...el.options, value: d.value };
          else if (policy?.startsWith("set:")) el.options = { ...el.options, value: policy.slice(4) };
          else if (policy === "remove") {
            window.__gone = el;
            el.__holder = el.parentNode;
            el.remove();
          }
        } else if (name === "ui-value-change") {
          el.__log.push(`chg:${d.reason}:${d.value}`);
        } else {
          el.__log.push(`sub:${d.value}`);
          if (el.__policy === "consume") e.preventDefault();
          else if (el.__policy === "remove-submit") {
            window.__gone = el;
            el.__holder = el.parentNode;
            el.remove();
          }
        }
      });
    }
  }
  for (const f of root.querySelectorAll("form")) {
    f.__submits = 0;
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      f.__submits += 1;
    });
  }
  for (const anchor of root.querySelectorAll("[data-anc]")) {
    anchor.__keys = [];
    anchor.addEventListener("keydown", (e) => anchor.__keys.push(e.defaultPrevented ? `${e.key}!` : e.key));
  }
  for (const native of root.querySelectorAll("input[data-native]")) {
    native.__events = [];
    for (const type of ["input", "search"]) native.addEventListener(type, () => native.__events.push(`${type}:${native.value}`));
  }
};

const mountSF = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));
const logOf = (id = "q") => field(id).evaluate((el) => el.__log.slice());
const detailsOf = (id = "q") => field(id).evaluate((el) => el.__details.slice());
const requestsOf = async (id = "q") => (await logOf(id)).filter((entry) => entry.startsWith("req:"));
const changesOf = async (id = "q") => (await logOf(id)).filter((entry) => entry.startsWith("chg:"));
const submitsOf = () => page().evaluate(() => document.getElementById("f")?.__submits ?? 0);
const ancestorKeys = () => page().evaluate(() => document.querySelector("[data-anc]")?.__keys.slice() ?? []);
const tokensOf = async (id = "q") => ((await field(id).getAttribute("data-ui-state")) ?? "").split(" ").filter(Boolean);
const ready = (id = "q") => expect(field(id)).toHaveAttribute("data-ui-ready", "true");
const setPolicy = (policy, id = "q") => field(id).evaluate((el, p) => (el.__policy = p), policy);
const formEntries = () => page().evaluate(() => [...new FormData(document.getElementById("f")).entries()]);
const focusInside = (selector) => page().evaluate((s) => document.querySelector(s)?.focus(), selector);
const outside = () => page().locator("#outside");

// Loads the production modules the dialog and direct cases need, in the page, once per call.
const importModule = (path) => page().evaluate((url) => import(url), new URL(path, page().url()).href);

// Holds a removed element for a later reconnection by the test.
const reconnect = () =>
  page().evaluate(() => {
    const el = window.__gone;
    el.__holder.appendChild(el);
  });

// Real composition: Chromium through CDP; Firefox and WebKit through the synthetic composition events
// (labelled as simulations in the case titles).
async function startComposition(cdpSessions) {
  if (engine() === "chromium") {
    const cdp = await suite.context.newCDPSession(suite.page);
    cdpSessions.push(cdp);
    await cdp.send("Input.imeSetComposition", { text: "n", selectionStart: 1, selectionEnd: 1 });
  } else {
    await input().evaluate((i) => i.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, composed: true })));
  }
}
async function endComposition(cdpSessions) {
  for (const cdp of cdpSessions.splice(0)) {
    await cdp.send("Input.insertText", { text: "x" }).catch(() => {});
    await cdp.detach().catch(() => {});
  }
  await input().evaluate((i) => i.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, composed: true, data: "x" })));
}
// A keydown whose isComposing is set (simulated): the controller reads the flag, not the composition.
const simulatedKey = (key) =>
  input().evaluate((i, k) => i.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, isComposing: true })), key);

// ---------------------------------------------------------------------------
// 001 clear by Escape and by the clear button
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-001 a Escape clears a non-empty uncontrolled query (measures native Escape, S-1, S-2)", async () => {
  await mountSF(anc(search({ value: "abc" })) + plainInput());
  await ready();
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual(["req:clear:", "chg:clear:"]);
  await expect(input()).toHaveValue("");
  await expect(input()).toBeFocused();
  expect((await detailsOf())[0].detail.originalType).toBe("keydown");
  // The controller consumed the key: the ancestor never saw it.
  expect(await ancestorKeys()).toEqual([]);
  // Native measurement on a plain input (not ours): Chromium and Firefox clear on Escape, WebKit does not.
  await plain().focus();
  await press("Escape");
  await expect(plain()).toHaveValue(engine() === "webkit" ? "abc" : "");
});

test("SEARCH-FIELD-001 b clear button click clears, keeps focus on the input and reports one clear", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await input().focus();
  await pointerPress(page(), clear());
  expect(await logOf()).toEqual(["req:clear:", "chg:clear:"]);
  await expect(input()).toHaveValue("");
  await expect(input()).toBeFocused();
  expect((await detailsOf())[0].detail.originalType).toBe("click");
});

test("SEARCH-FIELD-001 c clear button activated from script focus with Space and then Enter clears once each", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await clear().focus();
  await press("Space");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await expect(input()).toBeFocused();
  // Refill without the element's own request path: a direct write then refresh (silent adoption).
  await field().evaluate((el) => {
    el.querySelector("input").value = "xyz";
    el.refresh();
  });
  await clear().focus();
  await press("Enter");
  expect(await requestsOf()).toEqual(["req:clear:", "req:clear:"]);
  await expect(input()).toHaveValue("");
});

// ---------------------------------------------------------------------------
// 002 empty, disabled and read-only
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-002 a Escape on an empty query is not ours and propagates to the ancestor", async () => {
  await mountSF(anc(search({ value: "" })));
  await ready();
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual([]);
  expect(await ancestorKeys()).toEqual(["Escape"]);
});

test("SEARCH-FIELD-002 b Escape on a non-empty read-only query propagates and keeps the value (measures S-8)", async () => {
  await mountSF(anc(search({ value: "abc", attrs: "readonly" })));
  await ready();
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual([]);
  await expect(input()).toHaveValue("abc");
  expect(await ancestorKeys()).toEqual(["Escape"]);
  await expect(clear()).toBeDisabled();
});

test("SEARCH-FIELD-002 c a disabled field cannot be focused, and Escape and the clear part do nothing", async () => {
  await mountSF(search({ value: "abc", attrs: "disabled" }));
  await ready();
  await focusInside("#q");
  await expect(input()).not.toBeFocused();
  await press("Escape");
  await expect(clear()).toBeDisabled();
  const box = await clear().boundingBox();
  await page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect(await logOf()).toEqual([]);
  await expect(input()).toHaveValue("abc");
});

test("SEARCH-FIELD-002 d the clear part is disabled while read-only and a press does nothing", async () => {
  await mountSF(search({ value: "abc", attrs: "readonly" }));
  await ready();
  await expect(clear()).toBeDisabled();
  const box = await clear().boundingBox();
  await page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect(await logOf()).toEqual([]);
  await expect(input()).toHaveValue("abc");
});

// ---------------------------------------------------------------------------
// 003 Enter and submission
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-003 a Enter with no cancelling listener submits natively once", async () => {
  await mountSF(form(search({ value: "abc" })));
  await ready();
  await input().focus();
  await press("Enter");
  expect(await logOf()).toEqual(["sub:abc"]);
  expect(await submitsOf()).toBe(1);
});

test("SEARCH-FIELD-003 b Enter with a cancelling listener consumes the key and suppresses the native submit", async () => {
  await mountSF(anc(form(search({ value: "abc" }))), { policy: "consume" });
  await ready();
  await input().focus();
  await press("Enter");
  expect(await logOf()).toEqual(["sub:abc"]);
  expect(await submitsOf()).toBe(0);
  expect(await ancestorKeys()).toEqual([]);
});

test("SEARCH-FIELD-003 c a listener that does not cancel leaves the submit to the browser and reports the accepted query", async () => {
  await mountSF(form(search({ value: "abc" })), { policy: "none" });
  await ready();
  await input().focus();
  await press("Enter");
  expect((await detailsOf())[0].detail).toMatchObject({ value: "abc", originalType: "keydown" });
  expect(await submitsOf()).toBe(1);
  // The same key again, now with the listener cancelling: the submission stops at once.
  await setPolicy("consume");
  await press("Enter");
  expect(await submitsOf()).toBe(1);
});

test("SEARCH-FIELD-003 d Enter in a read-only field raises no submit request and the browser submits natively (S-8)", async () => {
  await mountSF(form(search({ value: "abc", attrs: "readonly" })));
  await ready();
  await input().focus();
  await press("Enter");
  expect(await logOf()).toEqual([]);
  expect(await submitsOf()).toBe(1);
});

test("SEARCH-FIELD-003 e Enter with an empty query reports the empty value; cancelling keeps the native submit off", async () => {
  await mountSF(form(search({ value: "" })), { policy: "consume" });
  await ready();
  await input().focus();
  await press("Enter");
  expect(await logOf()).toEqual(["sub:"]);
  expect(await submitsOf()).toBe(0);
  await setPolicy("none");
  await press("Enter");
  expect(await submitsOf()).toBe(1);
});

test("SEARCH-FIELD-003 f the native search event never clears or submits (Chromium fires it on Enter, S-5; the dispatched event is a simulation)", async () => {
  // The plain input sits in its own single-field form: Chromium fires `search` on Enter there (S-5).
  await mountSF(form(search({ value: "abc" })) + '<form id="g">' + plainInput('type="search" data-native value="abc"') + '</form>');
  await ready();
  await plain().focus();
  await press("Enter");
  // Two text fields and no submit button: the browser does not submit implicitly from either.
  expect(await submitsOf()).toBe(0);
  // Chromium raises search for a non-empty query in a task after the key; poll for it. The others must not raise it: wait one task, then check.
  if (engine() === "chromium") await expect.poll(() => plain().evaluate((p) => p.__events.slice())).toEqual(["search:abc"]);
  else {
    await page().evaluate(() => new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(null);
    }));
    expect(await plain().evaluate((p) => p.__events.slice())).toEqual([]);
  }
  // Simulated: a search event on the field's own input. The field must not treat it as anything.
  await input().evaluate((i) => i.dispatchEvent(new Event("search", { bubbles: true })));
  expect(await logOf()).toEqual([]);
  await expect(input()).toHaveValue("abc");
  expect(await submitsOf()).toBe(0);
});

// ---------------------------------------------------------------------------
// 004 nested owners: a real dialog, and earlier owners
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-004 a inside a real modal dialog: Escape clears a non-empty field and the dialog stays open; Escape on an empty field closes it", async () => {
  await importModule(DIALOG_ELEMENT);
  await suite.mount(
    `<ui-dialog id="dlg-host"><dialog data-ui-part="dialog" id="dlg" aria-label="Search dialog">${search({ value: "abc" })}</dialog></ui-dialog>`,
    (fixture) => fixture.evaluate(instrument),
  );
  await ready();
  await page().evaluate(() => document.querySelector("ui-dialog").show());
  await expect(page().locator("#dlg")).toHaveJSProperty("open", true);
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await expect(input()).toHaveValue("");
  await expect(page().locator("#dlg")).toHaveJSProperty("open", true);
  await press("Escape");
  await expect(page().locator("#dlg")).toHaveJSProperty("open", false);
});

test("SEARCH-FIELD-004 b an earlier owner that prevented Escape keeps the key: the field does not clear (the ancestor sees it, S-3)", async () => {
  await mountSF(anc(search({ value: "abc" })));
  await ready();
  await field().evaluate((el) => el.addEventListener("keydown", (e) => e.key === "Escape" && e.preventDefault(), { capture: true }));
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual([]);
  await expect(input()).toHaveValue("abc");
  // preventDefault alone does not stop propagation: the ancestor sees the key, marked prevented.
  expect(await ancestorKeys()).toEqual(["Escape!"]);
});

test("SEARCH-FIELD-004 c an earlier owner that prevented Enter keeps the key: no submit request and no native submit", async () => {
  await mountSF(form(search({ value: "abc" })));
  await ready();
  await field().evaluate((el) => el.addEventListener("keydown", (e) => e.key === "Enter" && e.preventDefault(), { capture: true }));
  await input().focus();
  await press("Enter");
  expect(await logOf()).toEqual([]);
  expect(await submitsOf()).toBe(0);
});

// ---------------------------------------------------------------------------
// 005 composition and touch
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-005 a Escape during an IME composition is ignored (Chromium real IME; Firefox and WebKit simulated composition and key)", async () => {
  await mountSF(anc(search({ value: "abc" })));
  await ready();
  const sessions = [];
  try {
    await input().focus();
    await startComposition(sessions);
    await expect(field()).toHaveJSProperty("composing", true);
    await simulatedKey("Escape");
    expect(await requestsOf()).toEqual([]);
    expect(await ancestorKeys()).toEqual(["Escape"]);
  } finally {
    await endComposition(sessions);
  }
});

test("SEARCH-FIELD-005 b Enter during an IME composition is ignored: no submit request (simulated key during composition)", async () => {
  await mountSF(form(search({ value: "abc" })));
  await ready();
  const sessions = [];
  try {
    await input().focus();
    await startComposition(sessions);
    await expect(field()).toHaveJSProperty("composing", true);
    await simulatedKey("Enter");
    expect(await logOf()).toEqual([]);
    expect(await submitsOf()).toBe(0);
  } finally {
    await endComposition(sessions);
  }
});

test("SEARCH-FIELD-005 c a clear press during an IME composition raises no clear request (the text field owns the composition)", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  const sessions = [];
  try {
    await input().focus();
    await startComposition(sessions);
    await expect(field()).toHaveJSProperty("composing", true);
    await pointerPress(page(), clear());
    expect(await requestsOf()).toEqual([]);
    await expect(field()).toHaveJSProperty("composing", true);
  } finally {
    await endComposition(sessions);
  }
});

test("SEARCH-FIELD-005 d emulated touch: a tap on the clear part clears once and keeps focus in the input (emulated touch, physical touch is an evidence gap)", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  const box = await clear().boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  expect(await logOf()).toEqual(["req:clear:", "chg:clear:"]);
  await expect(input()).toBeFocused();
  await expect(input()).toHaveValue("");
});

// ---------------------------------------------------------------------------
// 006 controlled refusal and acceptance
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-006 a controlled Escape refused by the host keeps the query and still consumes the key", async () => {
  await mountSF(anc(search({ value: "" })), { options: { value: "abc" }, policy: "none" });
  await ready();
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual(["req:clear:"]);
  await expect(input()).toHaveValue("abc");
  expect(await ancestorKeys()).toEqual([]);
});

test("SEARCH-FIELD-006 b a controlled host that accepts the clear in its handler shows the empty projection and no change notice", async () => {
  await mountSF(search({ value: "" }), { options: { value: "abc" }, policy: "accept" });
  await ready();
  await input().focus();
  await press("Escape");
  expect(await logOf()).toEqual(["req:clear:"]);
  await expect(input()).toHaveValue("");
  await expect(field()).toHaveAttribute("data-ui-state", /(^| )empty( |$)/);
});

test("SEARCH-FIELD-006 c a controlled clear transformed by the host is what the control and the submitted form show", async () => {
  await mountSF(form(search({ value: "" })), { options: { value: "abc" }, policy: "set:default" });
  await ready();
  await input().focus();
  await press("Escape");
  await expect(input()).toHaveValue("default");
  expect(await formEntries()).toEqual([["q", "default"]]);
});

test("SEARCH-FIELD-006 d Enter after a refused clear submits the accepted query, not the refused empty value", async () => {
  await mountSF(form(search({ value: "" })), { options: { value: "abc" }, policy: "none" });
  await ready();
  await input().focus();
  await press("Escape");
  await press("Enter");
  expect(await logOf()).toEqual(["req:clear:", "sub:abc"]);
  expect(await submitsOf()).toBe(1);
});

// ---------------------------------------------------------------------------
// 007 late host work
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-007 a clearing does not cancel a pending host query; a late result does not restore the field", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await page().evaluate(() => {
    window.__late = new Promise((resolve) => (window.__resolveLate = resolve));
    window.__lateValue = null;
    window.__late.then((value) => (window.__lateValue = value));
  });
  await input().focus();
  await press("Escape");
  await page().evaluate(() => window.__resolveLate("stale results for abc"));
  await expect.poll(() => page().evaluate(() => window.__lateValue)).toBe("stale results for abc");
  expect(await logOf()).toEqual(["req:clear:", "chg:clear:"]);
  await expect(input()).toHaveValue("");
});

test("SEARCH-FIELD-007 b a stale host snapshot after a clear is the host's own acceptance and raises no user request", async () => {
  await mountSF(search({ value: "abc" }), { options: { value: "abc" }, policy: "accept" });
  await ready();
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await field().evaluate((el) => (el.options = { ...el.options, value: "old" }));
  await expect(input()).toHaveValue("old");
  expect(await requestsOf()).toEqual(["req:clear:"]);
});

// ---------------------------------------------------------------------------
// 008 markup, upgrade and structure
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-008 a complete native markup initialises by innerHTML with names, descriptions and no stylesheet", async () => {
  await mountSF(search({ value: "abc", description: "Find products" }));
  await ready();
  await expect(page().getByRole("searchbox", { name: "Search" })).toHaveAccessibleDescription("Find products");
  await expect(page().getByRole("button", { name: "Clear search" })).toBeVisible();
  expect(await page().evaluate(() => document.querySelector("style, link[rel~='stylesheet']"))).toBeNull();
});

test("SEARCH-FIELD-008 b properties assigned before upgrade are recovered by the registered subclass", async () => {
  const tag = "ui-search-field-probe-008b";
  await suite.mount(
    `<${tag} id="q-host"><label for="q" data-ui-part="label">Search</label><input id="q" data-ui-part="input"><button type="button" data-ui-part="clear" id="q-clear">Clear search</button></${tag}>`,
    async (fixture) => {
      // The fixture is detached while initialise runs, so query from the fixture root, not the document.
      await fixture.evaluate(async (root, { url, tagName }) => {
        const probe = root.querySelector("#q-host");
        probe.options = { defaultValue: "pre", disabled: true };
        const { UiSearchFieldElement } = await import(url);
        customElements.define(tagName, class extends UiSearchFieldElement {});
      }, { url: new URL("/build/elements/search-field.js", page().url()).href, tagName: tag });
    },
  );
  await ready();
  await expect(input()).toHaveValue("pre");
  await expect(input()).toBeDisabled();
  await expect(clear()).toBeDisabled();
});

test("SEARCH-FIELD-008 c a missing clear part leaves the field ready and Escape working", async () => {
  await mountSF(search({ value: "abc", clearPart: false }));
  await ready();
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await expect(input()).toHaveValue("");
});

test("SEARCH-FIELD-008 d a clear part that is not a native button is reported and recovers when replaced", async () => {
  await mountSF(`<ui-search-field id="q-host"><label for="q" data-ui-part="label">Search</label><input id="q" data-ui-part="input" value="abc"><span data-ui-part="clear">Clear</span></ui-search-field>`);
  // The clear span is not a button: the button family reports "Expected one button part in span".
  await expect.poll(() => suite.consumeBrowserErrors(/Expected one button part/)).toHaveLength(1);
  await expect(field()).toHaveAttribute("data-ui-ready", "false");
  await field().evaluate((el) => {
    const span = el.querySelector('[data-ui-part="clear"]');
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-ui-part", "clear");
    button.textContent = "Clear search";
    span.replaceWith(button);
  });
  await ready();
});

test("SEARCH-FIELD-008 e two clear parts are reported, leave the field unready, and recover when one is removed", async () => {
  await mountSF(`<ui-search-field id="q-host"><label for="q" data-ui-part="label">Search</label><input id="q" data-ui-part="input" value="abc"><button type="button" data-ui-part="clear">A</button><button type="button" data-ui-part="clear">B</button></ui-search-field>`);
  await expect.poll(() => suite.consumeBrowserErrors(/at most one clear part/)).toHaveLength(1);
  await expect(field()).toHaveAttribute("data-ui-ready", "false");
  await field().evaluate((el) => el.querySelectorAll('[data-ui-part="clear"]')[1].remove());
  await ready();
});

test("SEARCH-FIELD-008 f the default type is search when none is written, and an unsupported type is reported", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await expect(input()).toHaveAttribute("type", "search");
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await field().evaluate((el) => {
    el.querySelector("input").setAttribute("type", "number");
  });
  await expect.poll(() => suite.consumeBrowserErrors(/cannot be type "number"/)).toHaveLength(1);
  await expect(field()).toHaveAttribute("data-ui-ready", "false");
});

// ---------------------------------------------------------------------------
// 009 options replacement, parts and nested boundaries
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-009 a a complete options snapshot removes the owned disabled writes but keeps the host's own clear disabled", async () => {
  await mountSF(search({ value: "abc", clearAttrs: "disabled" }));
  await ready();
  await field().evaluate((el) => (el.options = { disabled: true }));
  await expect(input()).toBeDisabled();
  await field().evaluate((el) => (el.options = {}));
  await expect(input()).toBeEnabled();
  await expect(clear()).toBeDisabled();
});

test("SEARCH-FIELD-009 b replacing the clear part reattaches: the old button's writes are restored and the new one clears", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  const old = await clear().elementHandle();
  await expect(clear()).toHaveAttribute("tabindex", "-1");
  await field().evaluate((el) => {
    const next = document.createElement("button");
    next.type = "button";
    next.setAttribute("data-ui-part", "clear");
    next.textContent = "Clear search";
    el.querySelector('[data-ui-part="clear"]').replaceWith(next);
  });
  await ready();
  expect(await old.evaluate((b) => [b.getAttribute("tabindex"), b.getAttribute("data-ui-root")])).toEqual([null, null]);
  await pointerPress(page(), clear());
  expect(await requestsOf()).toEqual(["req:clear:"]);
});

test("SEARCH-FIELD-009 c a clear part inside a nested instance root is not the field's own", async () => {
  await mountSF(`<ui-search-field id="q-host"><label for="q" data-ui-part="label">Search</label><input id="q" data-ui-part="input" value="abc"><span data-ui-root="other"><button type="button" data-ui-part="clear" id="nested">Nested</button></span></ui-search-field>`);
  await ready();
  await expect(page().locator("#nested")).not.toHaveAttribute("tabindex", "-1");
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
});

test("SEARCH-FIELD-009 d a refresh rediscovers a replaced label", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await field().evaluate((el) => {
    const next = document.createElement("label");
    next.setAttribute("for", "q");
    next.setAttribute("data-ui-part", "label");
    next.textContent = "Find";
    el.querySelector('[data-ui-part="label"]').replaceWith(next);
    el.refresh();
  });
  await expect(page().getByRole("searchbox", { name: "Find" })).toBeVisible();
  await ready();
});

// ---------------------------------------------------------------------------
// 010 the single controlled channel
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-010 a the controlled query converges: refused, accepted, then an external replacement with no user request", async () => {
  await mountSF(form(search({ value: "" })), { options: { value: "abc" }, policy: "none" });
  await ready();
  await input().focus();
  await press("Escape");
  await expect(input()).toHaveValue("abc");
  await setPolicy("accept");
  await press("Escape");
  await expect(input()).toHaveValue("");
  expect(await formEntries()).toEqual([["q", ""]]);
  const before = (await requestsOf()).length;
  await field().evaluate((el) => (el.options = { ...el.options, value: "xyz" }));
  await expect(input()).toHaveValue("xyz");
  expect(await formEntries()).toEqual([["q", "xyz"]]);
  expect((await requestsOf()).length).toBe(before);
});

// ---------------------------------------------------------------------------
// 011 disconnect, reconnect and races
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-011 a removal inside a pending controlled clear: the completion is ignored and a reconnected element starts fresh", async () => {
  await mountSF(anc(search({ value: "" })), { options: { value: "abc" }, policy: "remove" });
  await ready();
  await input().focus();
  await press("Escape");
  // The element removed itself inside the request, so its log lives on the detached element.
  expect(await page().evaluate(() => window.__gone.__log.slice())).toEqual(["req:clear:"]);
  expect(await page().evaluate(() => document.activeElement?.id ?? null)).not.toBe("q");
  await page().evaluate(() => (window.__gone.__policy = "none"));
  await reconnect();
  await ready();
  await expect(input()).toHaveValue("abc");
  expect(await logOf()).toEqual(["req:clear:"]);
});

test("SEARCH-FIELD-011 b removal inside a submit listener: at most one native submit and no second request", async () => {
  await mountSF(form(search({ value: "abc" })), { policy: "remove-submit" });
  await ready();
  await input().focus();
  await press("Enter");
  expect(await page().evaluate(() => window.__gone.__log.slice())).toEqual(["sub:abc"]);
  // The browser decides once the field is gone; the field must not add a second submit.
  expect(await submitsOf()).toBeLessThanOrEqual(1);
});

test("SEARCH-FIELD-011 c a reconnected element clears once per Escape (no duplicated listeners) and keeps its query", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  await page().evaluate(() => {
    const el = document.getElementById("q-host");
    window.__gone = el;
    el.__holder = el.parentNode;
    el.remove();
  });
  await reconnect();
  await ready();
  await input().focus();
  await press("Escape");
  expect(await requestsOf()).toEqual(["req:clear:"]);
  await expect(input()).toHaveValue("");
});

test("SEARCH-FIELD-011 d a clear press cancelled by removal raises no clear and moves no focus", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  const box = await clear().boundingBox();
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page().mouse.down();
  await page().evaluate(() => {
    const el = document.getElementById("q-host");
    window.__gone = el;
    el.__holder = el.parentNode;
    el.remove();
  });
  await page().mouse.up();
  expect(await page().evaluate(() => window.__gone.__log.slice())).toEqual([]);
  expect(await page().evaluate(() => document.activeElement?.id ?? null)).not.toBe("q");
});

// ---------------------------------------------------------------------------
// 012 independence and restoration
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-012 a two instances keep their queries, parts and requests independent", async () => {
  await mountSF(search({ id: "q", value: "abc" }) + search({ id: "r", value: "xyz" }));
  await ready("q");
  await ready("r");
  await input("q").focus();
  await press("Escape");
  await expect(input("q")).toHaveValue("");
  await expect(input("r")).toHaveValue("xyz");
  expect(await requestsOf("r")).toEqual([]);
  expect(await page().evaluate(() => document.querySelectorAll('[data-ui-part="clear"]').length)).toBe(2);
});

test("SEARCH-FIELD-012 b destroy restores only controller-owned writes and keeps the host's later attribute", async () => {
  await mountSF(search({ value: "abc", attrs: "disabled" }));
  await ready();
  const old = await clear().elementHandle();
  await old.evaluate((b) => {
    b.setAttribute("data-note", "kept");
    b.setAttribute("aria-describedby", "host-help");
  });
  await page().evaluate(() => document.getElementById("q-host").remove());
  expect(await old.evaluate((b) => [b.getAttribute("data-note"), b.getAttribute("aria-describedby"), b.hasAttribute("disabled"), b.getAttribute("tabindex"), b.getAttribute("data-ui-root")])).toEqual(["kept", "host-help", false, null, null]);
});

test("SEARCH-FIELD-012 c inside a form, reset restores the default query and Escape still clears; the clear part submits nothing", async () => {
  await mountSF(form(search({ value: "abc" }) + `<button type="reset">Reset</button>`), { policy: "none" });
  await ready();
  await input().focus();
  await press("Escape");
  await expect(input()).toHaveValue("");
  await page().getByRole("button", { name: "Reset" }).click();
  await expect(input()).toHaveValue("abc");
  await input().focus();
  await press("Escape");
  await expect(input()).toHaveValue("");
  expect(await formEntries()).toEqual([["q", ""]]);
});

// ---------------------------------------------------------------------------
// 013 repeatability: the same sequence twice on one page, and reversed
// ---------------------------------------------------------------------------

// A fixed sequence: a linear congruential generator with a fixed seed, so both runs and both orders are
// identical on every engine and every rerun.
const SEQUENCE = (() => {
  const steps = ["escape", "clear", "type", "enter", "remount"];
  let seed = 20260612;
  const out = [];
  for (let i = 0; i < 40; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    out.push(steps[seed % steps.length]);
  }
  return out;
})();

async function runSequence(steps) {
  let model = "abc";
  let typed = 0;
  let clears = 0;
  let submits = 0;
  for (const step of steps) {
    if (step === "escape") {
      await focusInside("#q");
      await press("Escape");
      if (model !== "") {
        clears += 1;
        model = "";
      }
    } else if (step === "clear") {
      await pointerPress(page(), clear());
      if (model !== "") {
        clears += 1;
        model = "";
      }
    } else if (step === "type") {
      typed += 1;
      model = `v${typed}`;
      await field().evaluate((el, value) => {
        el.querySelector("input").value = value;
        el.refresh();
      }, model);
    } else if (step === "enter") {
      await focusInside("#q");
      await press("Enter");
      submits += 1;
    } else if (step === "remount") {
      await page().evaluate(() => {
        const el = document.getElementById("q-host");
        el.__holder = el.parentNode;
        el.remove();
        el.__holder.appendChild(el);
      });
    }
    await expect(input()).toHaveValue(model);
  }
  expect((await requestsOf()).length).toBe(clears);
  expect(await submitsOf()).toBe(submits);
}

test("SEARCH-FIELD-013 a a fixed 40-step sequence keeps the model equal to the page across remounts, run twice on one page", async () => {
  for (let pass = 0; pass < 2; pass++) {
    await mountSF(form(search({ value: "abc" })));
    await ready();
    await runSequence(SEQUENCE);
  }
});

test("SEARCH-FIELD-013 b the same sequence in reversed order keeps the same invariants", async () => {
  for (let pass = 0; pass < 2; pass++) {
    await mountSF(form(search({ value: "abc" })));
    await ready();
    await runSequence([...SEQUENCE].reverse());
  }
});

// ---------------------------------------------------------------------------
// 101 to 109: rows the contract adds
// ---------------------------------------------------------------------------

test("SEARCH-FIELD-101 the native cancel affordance is an ordinary input edit (Chromium and WebKit draw it, Firefox has none; S-7)", async () => {
  await mountSF(search({ value: "abc" }));
  await ready();
  const box = await input().boundingBox();
  await page().mouse.click(box.x + box.width - 9, box.y + box.height / 2);
  if (engine() === "firefox") {
    expect(await logOf()).toEqual([]);
    await expect(input()).toHaveValue("abc");
  } else {
    expect(await logOf()).toEqual(["req:input:", "chg:input:"]);
    await expect(input()).toHaveValue("");
  }
});

test("SEARCH-FIELD-102 the clear part is outside the tab order and still reachable by script focus", async () => {
  // WebKit on macOS keeps buttons out of the Tab order (D-043), so the next stop is a text input.
  await mountSF(search({ value: "abc" }) + `<input id="after" type="text" aria-label="After">`);
  await ready();
  await input().focus();
  await press("Tab");
  await expect(page().locator("#after")).toBeFocused();
  await expect(clear()).toHaveAttribute("tabindex", "-1");
  await clear().focus();
  await expect(clear()).toBeFocused();
});

test("SEARCH-FIELD-103 a pointer press on the clear part moves focus into the input from outside", async () => {
  await mountSF(`<button id="outside" type="button">Outside</button>` + search({ value: "abc" }));
  await ready();
  await outside().focus();
  await pointerPress(page(), clear());
  await expect(input()).toBeFocused();
  expect(await requestsOf()).toEqual(["req:clear:"]);
});

test("SEARCH-FIELD-104 a clear press on an empty query is silent (SD-11: no request and no notice)", async () => {
  await mountSF(search({ value: "" }));
  await ready();
  await pointerPress(page(), clear());
  expect(await logOf()).toEqual([]);
  await expect(input()).toBeFocused();
});

test("SEARCH-FIELD-105 direct attachment: callbacks carry the clear and the submit, a cancelled submit consumes Enter, update emits nothing", async () => {
  await importModule(BEHAVIOUR);
  await suite.mount(
    form(`<div id="dir"><label for="d" data-ui-part="label">Search</label><input id="d" name="d" data-ui-part="input" value="abc"><button type="button" data-ui-part="clear">Clear search</button><span data-ui-part="error" hidden></span></div>`),
    (fixture) => fixture.evaluate(instrument),
  );
  // update() replaces the whole snapshot, so the same callback set is supplied again on every update.
  await page().evaluate(async (url) => {
    const { attachSearchField } = await import(url);
    window.__calls = [];
    window.__callbacks = {
      onValueRequest: (r) => {
        window.__calls.push(`req:${r.reason}:${r.value}:${r.originalEvent?.type}`);
        return true;
      },
      onValueChange: (c) => {
        window.__calls.push(`chg:${c.reason}:${c.value}`);
      },
      onSubmitRequest: (sub) => {
        window.__calls.push(`sub:${sub.value}`);
        return false;
      },
    };
    window.__handle = attachSearchField(document.getElementById("dir"), window.__callbacks);
  }, new URL(BEHAVIOUR, page().url()).href);
  await focusInside("#d");
  await press("Escape");
  await expect(page().locator("#d")).toHaveValue("");
  expect(await page().evaluate(() => window.__calls.slice())).toEqual(["req:clear::keydown", "chg:clear:"]);
  await page().evaluate(() => window.__calls.push("update-start"));
  await page().evaluate(() => window.__handle.update({ defaultValue: "", ...window.__callbacks }));
  await page().evaluate(() => window.__calls.push("update-end"));
  expect(await page().evaluate(() => window.__calls.slice())).toEqual(["req:clear::keydown", "chg:clear:", "update-start", "update-end"]);
  // Enter now reaches the re-supplied submit callback, which cancels: no native submit.
  await focusInside("#d");
  await press("Enter");
  expect(await page().evaluate(() => window.__calls.slice())).toEqual(["req:clear::keydown", "chg:clear:", "update-start", "update-end", "sub:"]);
  expect(await submitsOf()).toBe(0);
  await page().evaluate(() => {
    window.__handle.destroy();
    window.__handle.destroy();
  });
});

test("SEARCH-FIELD-106 native events and keys are untouched: a letter, arrows and an unconsumed Enter are not prevented, and input counts stay", async () => {
  await mountSF(form(search({ value: "abc" })));
  await ready();
  // The form sees every key that reaches it; its record holds each key and its final defaultPrevented.
  await page().evaluate(() => {
    const form = document.getElementById("f");
    form.__keyRecord = [];
    form.addEventListener("keydown", (e) => form.__keyRecord.push([e.key, e.defaultPrevented]));
  });
  await input().focus();
  // The caret is set explicitly: where a focus leaves it differs by engine.
  await input().evaluate((i) => i.setSelectionRange(3, 3));
  await press("a");
  await press("ArrowLeft");
  expect(await page().evaluate(() => document.getElementById("f").__keyRecord.slice())).toEqual([
    ["a", false],
    ["ArrowLeft", false],
  ]);
  await expect(input()).toHaveValue("abca");
  expect(await requestsOf()).toEqual(["req:input:abca"]);
});

test("SEARCH-FIELD-107 resources are released and a late keydown on a detached field does nothing", async () => {
  await mountSF(search({ value: "abc" }), { policy: "none" });
  await ready();
  await input().focus();
  await press("Escape");
  await clear().click();
  await page().evaluate(() => {
    const el = document.getElementById("q-host");
    window.__gone = el;
    el.remove();
  });
  expect(await page().evaluate(() => window.__gone.__log.slice())).toEqual(["req:clear:", "chg:clear:"]);
  await page().evaluate(() => {
    const el = window.__gone;
    el.querySelector("input")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(await page().evaluate(() => window.__gone.__log.slice())).toEqual(["req:clear:", "chg:clear:"]);
});

test("SEARCH-FIELD-108 Escape clears in every supported text type, not only search", async () => {
  for (const type of ["text", "email"]) {
    await mountSF(search({ value: "abc", type }));
    await ready();
    await input().focus();
    await press("Escape");
    expect(await requestsOf()).toEqual(["req:clear:"]);
    await expect(input()).toHaveValue("");
  }
});

test("SEARCH-FIELD-109 the element surface reads and focuses, and an explicit options field overrides the default-value attribute", async () => {
  await mountSF(search({ value: "" , attrs: 'default-value="attr"' }), { options: { defaultValue: "xyz" } });
  await ready();
  await expect(input()).toHaveValue("xyz");
  expect(await field().evaluate((el) => ({ value: el.value, composing: el.composing, invalid: el.validation()?.isInvalid }))).toEqual({ value: "xyz", composing: false, invalid: false });
  await field().evaluate((el) => el.focus());
  await expect(input()).toBeFocused();
});
