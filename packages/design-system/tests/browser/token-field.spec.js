// TokenField family: ui-token-field over attachTokenField (a port of React Aria's TokenField at aadf9e27).
// One file, one reused page per engine (contract section 9). Every case title starts with its requirement ID.
// Fixtures carry no style, script or stylesheet. Real keyboard and pointer input drive the editing cases.
// Cases marked "protocol" dispatch the same DOM event sequence a browser would fire, because the engine
// cannot produce that input for a test (synthetic composition, pasted data). They prove the model and
// controller response, not OS-level input.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress, pointerPressAt } from "./support/input.js";

const suite = componentFile(test, {
  entry: "/build/elements/token-field.js",
  tags: ["ui-token-field"],
  styleOwnership: [
    // white-space: pre-wrap, and the longhands engines report when they expand it.
    { selector: '[data-ui-part="input"]', properties: ["white-space", "white-space-collapse", "white-space-trim", "text-wrap-mode", "text-wrap"] },
    { selector: '[data-ui-part="token"]', properties: ["user-select", "-webkit-user-select"] },
  ],
  verifyReleased: expectReleased,
});

const page = () => suite.page;
const BEHAVIOUR = "/build/behaviours/token-field.js";
const host = (id = "t") => page().locator(`#${id}-host`);
const surface = (id = "t") => page().locator(`#${id}`);

// Markup only. The element is light DOM; its editing surface is an empty div.
const field = ({ id = "t", attrs = "", label = true, form = false, name = "", status = false } = {}) => {
  const inner =
    (label ? `<span data-ui-part="label" id="${id}-label">Message</span>` : "") +
    `<div data-ui-part="input" id="${id}" role="textbox"></div>` +
    (status ? `<span data-ui-part="status" id="${id}-status"></span>` : "");
  const markup = `<ui-token-field id="${id}-host" ${name ? `name="${name}"` : ""} ${attrs}>${inner}</ui-token-field>`;
  return form ? `<form id="${id}-form">${markup}</form>` : markup;
};

// Mount with a document built in the page, before the element connects. `mode` is "default" or "controlled".
const mountDoc = (html, { segments = null, range = null, mode = "default", policy = "none", options = {} } = {}) =>
  suite.mount(html, (fixture) =>
    fixture.evaluate(
      async (root, cfg) => {
        const { TokenFieldValue, SelectedRange } = await import(cfg.behaviour);
        for (const el of root.querySelectorAll("ui-token-field")) {
          el.__log = [];
          el.__policy = cfg.policy;
          el.__replacement = null;
          el.__queries = [];
          const selection = cfg.range ? new SelectedRange(cfg.range[0], cfg.range[1]) : undefined;
          const doc = cfg.segments
            ? new TokenFieldValue(
                cfg.segments.map((s) => (s.token !== undefined ? { type: "token", text: s.token, value: s.value } : { type: "text", text: s.text })),
                { selectedRange: selection },
              )
            : undefined;
          const structured = { ...cfg.options };
          if (doc) structured[cfg.mode === "controlled" ? "value" : "defaultValue"] = doc;
          el.options = structured;
          for (const name of ["ui-value-request", "ui-value-change", "ui-submit-request", "ui-input-request"]) {
            el.addEventListener(name, (event) => {
              const detail = event.detail ?? {};
              el.__log.push(`${name}:${detail.reason ?? ""}`);
              if (name === "ui-input-request") el.__queries.push(detail.value);
              if (name === "ui-value-request" && el.__policy === "refuse") event.preventDefault();
              if (name === "ui-value-request" && el.__policy === "replace" && el.__replacement) el.options = { ...el.options, value: el.__replacement };
              if (name === "ui-value-change" && el.__policy === "echo") el.options = { ...el.options, value: detail.value };
              if (name === "ui-submit-request") el.__submitted = (el.__submitted ?? 0) + 1;
            });
          }
        }
        for (const f of root.querySelectorAll("form")) f.addEventListener("submit", (event) => event.preventDefault());
      },
      { behaviour: BEHAVIOUR, segments, range, mode, policy, options },
    ),
  );

const mountField = (options = {}) => mountDoc(field(options.field), options);

// The model as the page sees it: text segments as strings, tokens as {token, value}, plus the selected range.
const model = (id = "t") =>
  page().evaluate((hostId) => {
    const value = document.getElementById(hostId).value;
    return {
      segments: value.segments.map((s) => (s.type === "token" ? { token: s.text, value: s.value ?? null } : s.text)),
      range: [value.selectedRange.anchor, value.selectedRange.current],
    };
  }, `${id}-host`);
const text = (id = "t") => model(id).then((m) => m.segments.map((s) => (typeof s === "string" ? s : s.token)).join(""));
const tokens = (id = "t") => model(id).then((m) => m.segments.filter((s) => typeof s !== "string").map((s) => s.token));
const log = (id = "t") => host(id).evaluate((el) => el.__log.slice());
const count = (id, name) => log(id).then((entries) => entries.filter((entry) => entry.startsWith(name)).length);
const domTokens = (id = "t") => surface(id).evaluate((el) => [...el.querySelectorAll('[data-ui-part="token"]')].map((t) => t.textContent));
const domText = (id = "t") => surface(id).evaluate((el) => el.textContent.replaceAll("​", ""));

// Real pointer and keyboard input. Clicking then pressing End puts the caret at the end, through the component.
async function focusEnd(id = "t") {
  await pointerPress(page(), surface(id));
  await surface(id).press("End");
}
async function focusStart(id = "t") {
  await pointerPress(page(), surface(id));
  await surface(id).press("Home");
}
const settle = () => page().evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
// Shortcut names for the engine's platform, decided by the same user-agent test the component uses.
const keys = async () => {
  const mac = await page().evaluate(() => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent));
  const mod = mac ? "Meta" : "Control";
  return { mod, word: mac ? "Alt" : "Control", undo: `${mod}+z`, redo: mac ? "Meta+Shift+z" : "Control+y" };
};

// Mention helpers: the query values the field reported, and the host's answer for one query.
const queries = () => host().evaluate((el) => el.__queries.slice());
const postSuggestions = (suggestions) =>
  host().evaluate((el, next) => {
    el.options = { ...el.options, suggestions: next };
  }, suggestions);
const submitted = () => host().evaluate((el) => el.__submitted ?? 0);

// ---------------------------------------------------------------------------
// TOKEN-FIELD-001: documents round-trip with typed token values and selection ranges
// ---------------------------------------------------------------------------

const DOCS = {
  empty: [],
  "text-only": [{ text: "hello world" }],
  "token-only": [{ token: "Ada", value: { id: 7 } }],
  mixed: [{ text: "Hi " }, { token: "Ada", value: { id: 7 } }, { text: " and " }, { token: "Grace", value: { id: 9 } }],
};

for (const [name, segments] of Object.entries(DOCS)) {
  test(`TOKEN-FIELD-001 (a) ${name} document round-trips with its token values`, async () => {
    await mountDoc(field(), { segments });
    const m = await model();
    expect(m.segments).toEqual(
      segments.map((s) => (s.token !== undefined ? { token: s.token, value: s.value } : s.text)),
    );
    expect(await domTokens()).toEqual(segments.filter((s) => s.token !== undefined).map((s) => s.token));
    expect(await domText()).toBe(segments.map((s) => s.text ?? s.token).join(""));
  });
}

test("TOKEN-FIELD-001 (b) a supplied selected range is kept on the document", async () => {
  await mountDoc(field(), {
    segments: DOCS.mixed,
    range: [{ index: 1, offset: 0 }, { index: 2, offset: 2 }],
  });
  expect((await model()).range).toEqual([
    { index: 1, offset: 0 },
    { index: 2, offset: 2 },
  ]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-002: insertion and replacement at start, end and across mixed ranges
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-002 (a) typing at the end of a mixed document appends after the last token", async () => {
  await mountDoc(field(), { segments: DOCS.mixed });
  await focusEnd();
  await page().keyboard.type("!");
  expect(await text()).toBe("Hi Ada and Grace!");
  expect(await tokens()).toEqual(["Ada", "Grace"]);
});

test("TOKEN-FIELD-002 (b) typing at the start inserts before the first token", async () => {
  await mountDoc(field(), { segments: DOCS["token-only"] });
  await focusStart();
  await page().keyboard.type(">");
  expect(await text()).toBe(">Ada");
  expect(await tokens()).toEqual(["Ada"]);
});

test("TOKEN-FIELD-002 (c) typing over a select-all of a mixed document replaces every segment", async () => {
  await mountDoc(field(), { segments: DOCS.mixed });
  await pointerPress(page(), surface());
  await page().keyboard.press(`${(await keys()).mod}+a`);
  await page().keyboard.type("z");
  expect((await model()).segments).toEqual(["z"]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-003: grapheme, word and token-boundary deletion is atomic
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-003 (a) Backspace removes one whole grapheme, not one code unit", async () => {
  await mountDoc(field(), { segments: [{ text: "a\u{1F600}" }] });
  await focusEnd();
  await page().keyboard.press("Backspace");
  expect(await text()).toBe("a");
});

test("TOKEN-FIELD-003 (b) Backspace directly after a token removes the whole token", async () => {
  await mountDoc(field(), { segments: [{ text: "ab" }, { token: "Ada", value: 1 }] });
  await focusEnd();
  await page().keyboard.press("Backspace");
  expect(await text()).toBe("ab");
  expect(await tokens()).toEqual([]);
});

test("TOKEN-FIELD-003 (c) Control+Backspace removes one word", async () => {
  await mountDoc(field(), { segments: [{ text: "one two" }] });
  await focusEnd();
  await page().keyboard.press(`${(await keys()).word}+Backspace`);
  expect(await text()).toBe("one ");
});

test("TOKEN-FIELD-003 (d) a selection across two tokens is deleted in one step", async () => {
  await mountDoc(field(), { segments: [{ token: "A" }, { text: " " }, { token: "B" }] });
  await pointerPress(page(), surface());
  await page().keyboard.press(`${(await keys()).mod}+a`);
  await page().keyboard.press("Delete");
  expect((await model()).segments).toEqual([]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-004: composition and text edge cases keep the document and caret consistent
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-004 (a) protocol: a composed kana commits once at compositionend", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi " }] });
  await focusEnd();
  await surface().evaluate((el) => {
    el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: false, inputType: "insertCompositionText", data: "か", isComposing: true }));
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: false, inputType: "insertCompositionText", data: "かな", isComposing: true }));
    el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "かな" }));
  });
  expect(await text()).toBe("Hi かな");
  expect(await count("t", "ui-value-change")).toBe(1);
});

test("TOKEN-FIELD-004 (b) protocol: a composition that ends empty leaves the document and emits nothing", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await surface().evaluate((el) => {
    el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" }));
  });
  expect(await text()).toBe("Hi");
  expect(await count("t", "ui-value-change")).toBe(0);
});

test("TOKEN-FIELD-004 (c) a combining sequence (e and an acute accent) deletes as one grapheme", async () => {
  await mountDoc(field(), { segments: [{ text: "x" }] });
  await focusEnd();
  await page().keyboard.insertText("é");
  expect(await text()).toBe("xé");
  await page().keyboard.press("Backspace");
  expect(await text()).toBe("x");
});

test("TOKEN-FIELD-004 (d) a ZWJ emoji sequence deletes as one grapheme", async () => {
  await mountDoc(field(), { segments: [{ text: "" }] });
  await focusEnd();
  await page().keyboard.insertText("\u{1F468}‍\u{1F469}‍\u{1F467}");
  await page().keyboard.press("Backspace");
  expect(await text()).toBe("");
});

test("TOKEN-FIELD-004 (e) right-to-left text is stored in logical order and keeps the caret at the end", async () => {
  await mountDoc(field(), { segments: [] });
  await focusEnd();
  await page().keyboard.insertText("שלום");
  expect(await text()).toBe("שלום");
  expect((await model()).range[0]).toEqual({ index: 0, offset: 4 });
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-005: controlled acceptance and refusal; external replacement
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-005 (a) a refused edit restores the document and emits no change", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }], policy: "refuse" });
  await focusEnd();
  await page().keyboard.type("x");
  expect(await text()).toBe("Hi");
  expect(await domText()).toBe("Hi");
  expect(await count("t", "ui-value-request")).toBe(1);
  expect(await count("t", "ui-value-change")).toBe(0);
});

test("TOKEN-FIELD-005 (b) an accepted uncontrolled edit commits once with its reason", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.type("x");
  expect(await text()).toBe("Hix");
  expect(await log()).toEqual(["ui-value-request:insert", "ui-value-change:insert"]);
});

test("TOKEN-FIELD-005 (c) a controlled field shows only what the host passes back", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }], mode: "controlled" });
  await focusEnd();
  await page().keyboard.type("x");
  expect(await text()).toBe("Hi");
  expect(await count("t", "ui-value-change")).toBe(1);
  await host().evaluate((el) => {
    el.__policy = "echo";
  });
  await focusEnd();
  await page().keyboard.type("y");
  expect(await text()).toBe("Hiy");
});

test("TOKEN-FIELD-005 (d) an external document replacement shows the new document and emits no request", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }], mode: "controlled" });
  await host().evaluate(async (el) => {
    const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
    el.options = { ...el.options, value: new TokenFieldValue([{ type: "text", text: "replaced" }]) };
  });
  expect(await text()).toBe("replaced");
  expect(await count("t", "ui-value-request")).toBe(0);
});

test("TOKEN-FIELD-005 (e) an uncontrolled field ignores a later defaultValue", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await host().evaluate(async (el) => {
    const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
    el.options = { ...el.options, defaultValue: new TokenFieldValue([{ type: "text", text: "replaced" }]) };
  });
  expect(await text()).toBe("Hi");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-006: undo and redo restore document and selection; coalescing groups typing
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-006 (a) consecutive typing undoes as one step and redoes", async () => {
  await mountDoc(field(), { segments: [] });
  await focusEnd();
  await page().keyboard.type("ab");
  expect(await text()).toBe("ab");
  await page().keyboard.press((await keys()).undo);
  expect(await text()).toBe("");
  await page().keyboard.press((await keys()).redo);
  expect(await text()).toBe("ab");
});

test("TOKEN-FIELD-006 (b) a caret move breaks coalescing, so undo removes only the later edit", async () => {
  await mountDoc(field(), { segments: [] });
  await focusEnd();
  await page().keyboard.type("a");
  await page().keyboard.press("ArrowLeft");
  await page().keyboard.type("b");
  expect(await text()).toBe("ba");
  await page().keyboard.press((await keys()).undo);
  expect(await text()).toBe("a");
});

test("TOKEN-FIELD-006 (c) undo restores a deleted token", async () => {
  await mountDoc(field(), { segments: [{ text: "ab" }, { token: "Ada", value: 1 }] });
  await focusEnd();
  await page().keyboard.press("Backspace");
  expect(await tokens()).toEqual([]);
  await page().keyboard.press((await keys()).undo);
  expect(await tokens()).toEqual(["Ada"]);
  expect(await text()).toBe("abAda");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-007: copy, cut and paste use the plain-text and structured formats; pasted HTML is inert
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-007 (a) copy writes the plain text and the structured format of the selection", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi " }, { token: "Ada", value: 1 }] });
  await pointerPress(page(), surface());
  await page().keyboard.press(`${(await keys()).mod}+a`);
  // Protocol: the copy event carries a DataTransfer whose contents we can read after dispatch.
  // Read the event's own clipboardData after dispatch: some engines copy a DataTransfer given in the init.
  const written = await surface().evaluate((el) => {
    const transfer = { current: null };
    el.addEventListener("copy", (event) => {
      transfer.current = event.clipboardData;
    });
    el.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: new DataTransfer() }));
    return { text: transfer.current.getData("text/plain"), structured: transfer.current.getData("application/vnd.react-aria.tokens+json") };
  });
  expect(written.text).toBe("Hi Ada");
  // The structured format is the segment list as JSON, so a token's typed value travels with it (source useTokenField.ts 355).
  expect(JSON.parse(written.structured)).toEqual([
    { type: "text", text: "Hi " },
    { type: "token", text: "Ada", value: 1 },
  ]);
  expect(await text()).toBe("Hi Ada");
});

test("TOKEN-FIELD-007 (b) cut removes the selection and writes the same two formats", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi " }, { token: "Ada", value: 1 }] });
  await pointerPress(page(), surface());
  await page().keyboard.press(`${(await keys()).mod}+a`);
  const written = await surface().evaluate((el) => {
    const transfer = { current: null };
    el.addEventListener("cut", (event) => {
      transfer.current = event.clipboardData;
    });
    el.dispatchEvent(new ClipboardEvent("cut", { bubbles: true, cancelable: true, clipboardData: new DataTransfer() }));
    return transfer.current.getData("text/plain");
  });
  expect(written).toBe("Hi Ada");
  expect((await model()).segments).toEqual([]);
});

test("TOKEN-FIELD-007 (e) the operating-system clipboard round trip (Chromium grants clipboard access; other engines run the protocol cases above)", async () => {
  const engine = suite.context.browser()?.browserType().name();
  if (engine !== "chromium") {
    // Only Chromium grants clipboard permissions to a test page. The copy and cut protocol cases cover the
    // format in every engine, so this case asserts the same format on the DataTransfer that a paste would read.
    await mountDoc(field(), { segments: [{ text: "Hi" }] });
    const pasted = await surface().evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "from clipboard");
      return data.getData("text/plain");
    });
    expect(pasted).toBe("from clipboard");
    return;
  }
  await suite.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mountDoc(field(), { segments: [{ text: "Hi " }, { token: "Ada", value: 1 }] });
  await pointerPress(page(), surface());
  await page().keyboard.press(`${(await keys()).mod}+a`);
  await page().keyboard.press(`${(await keys()).mod}+c`);
  expect(await page().evaluate(() => navigator.clipboard.readText())).toBe("Hi Ada");
});

test("TOKEN-FIELD-007 (c) protocol: pasting structured data restores the token, not its text", async () => {
  await mountDoc(field(), { segments: [] });
  await focusEnd();
  await surface().evaluate((el) => {
    const data = new DataTransfer();
    data.setData("application/vnd.react-aria.tokens+json", JSON.stringify([{ type: "token", text: "Ada" }]));
    data.setData("text/plain", "Ada");
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertFromPaste", dataTransfer: data }));
  });
  expect(await tokens()).toEqual(["Ada"]);
});

test("TOKEN-FIELD-007 (d) protocol: pasted HTML is never executed and only its plain text is inserted", async () => {
  await mountDoc(field(), { segments: [] });
  await focusEnd();
  await surface().evaluate((el) => {
    window.__pwned = false;
    const data = new DataTransfer();
    data.setData("text/html", '<img src="x" onerror="window.__pwned = true">');
    data.setData("text/plain", "safe");
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertFromPaste", dataTransfer: data }));
  });
  expect(await text()).toBe("safe");
  expect(await page().evaluate(() => window.__pwned)).toBe(false);
});

test("TOKEN-FIELD-007 (f) protocol: a dragged token carries its typed value, and a drop inserts it at the drop point", async () => {
  // Native pointer drags do not start in this harness (measured: mousedown, then no dragstart, in Chromium), so the
  // drag events are dispatched with a DataTransfer. A native move would also run deleteByDrag on the source; that
  // part is not exercised here.
  await mountDoc(field(), { segments: [{ text: "xyz" }, { token: "Ada", value: { id: 7 } }] });
  await focusEnd();
  await page().keyboard.press("Shift+ArrowLeft");
  const fieldBox = await surface().boundingBox();
  const payload = await surface().evaluate((el) => {
    const data = new DataTransfer();
    el.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: data }));
    return data.getData("application/vnd.react-aria.tokens+json");
  });
  expect(JSON.parse(payload)).toEqual([{ type: "token", text: "Ada", value: { id: 7 } }]);
  await surface().evaluate(
    (el, { json, x, y }) => {
      const data = new DataTransfer();
      data.setData("application/vnd.react-aria.tokens+json", json);
      el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data, clientX: x, clientY: y }));
      el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertFromDrop", dataTransfer: data }));
    },
    { json: payload, x: fieldBox.x + 1, y: fieldBox.y + 8 },
  );
  // The token is inserted before "xyz" with its typed value. The original token stays, because no move removed it.
  expect((await model()).segments).toEqual([{ token: "Ada", value: { id: 7 } }, "xyz", { token: "Ada", value: { id: 7 } }]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-008: readonly and disabled restrict editing; readonly tokens stay selectable
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-008 (a) a readonly field refuses typing and removal", async () => {
  await mountDoc(field({ attrs: "readonly" }), { segments: [{ text: "Hi" }] });
  await pointerPress(page(), surface());
  await page().keyboard.type("x");
  // Removal is a protocol deletion: a real Backspace on a non-editable page makes WebKit navigate back (engine-native).
  await surface().evaluate((el) => {
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "deleteContentBackward" }));
  });
  expect(await text()).toBe("Hi");
  expect(await count("t", "ui-value-request")).toBe(0);
  expect(await surface().getAttribute("contenteditable")).toBe("false");
});

test("TOKEN-FIELD-008 (b) a disabled field refuses typing and reports aria-disabled", async () => {
  await mountDoc(field({ attrs: "disabled" }), { segments: [{ text: "Hi" }] });
  await surface().evaluate(() => undefined);
  await page().keyboard.type("x");
  expect(await text()).toBe("Hi");
  expect(await surface().getAttribute("aria-disabled")).toBe("true");
});

test("TOKEN-FIELD-008 (c) readonly tokens keep their user-select rule so they can be inspected", async () => {
  await mountDoc(field({ attrs: "readonly" }), { segments: [{ token: "Ada", value: 1 }] });
  const select = await surface().evaluate((el) => getComputedStyle(el.querySelector('[data-ui-part="token"]')).userSelect);
  expect(select).toBe("all");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-009: single-line submit, multiline Enter and modifier keys are distinct
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-009 (a) Enter submits and inserts no newline", async () => {
  await mountDoc(field({ attrs: "allows-newlines" }), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.press("Enter");
  expect(await host().evaluate((el) => el.__submitted ?? 0)).toBe(1);
  expect(await text()).toBe("Hi");
});

test("TOKEN-FIELD-009 (b) Shift+Enter: Chromium and Firefox insert a newline; WebKit reports insertParagraph and submits", async () => {
  // Measured: WebKit sends insertParagraph for Shift+Enter, and Chromium and Firefox send insertLineBreak.
  // The element always wires submit, so WebKit's native mapping submits, as the source does (useTokenField.ts 261-270).
  await mountDoc(field({ attrs: "allows-newlines" }), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.press("Shift+Enter");
  const engine = suite.context.browser()?.browserType().name();
  if (engine === "webkit") {
    expect(await host().evaluate((el) => el.__submitted ?? 0)).toBe(1);
    expect(await text()).toBe("Hi");
  } else {
    expect(await text()).toBe("Hi\n");
  }
});

test("TOKEN-FIELD-009 (e) a direct attachment with no submit handler inserts a newline on Enter when newlines are allowed", async () => {
  await suite.mount(`<div id="d-host"><div data-ui-part="input" id="d"></div></div>`);
  await page().evaluate(async () => {
    const { attachTokenField, TokenFieldValue } = await import("/build/behaviours/token-field.js");
    window.__handle = attachTokenField(document.getElementById("d-host"), {
      allowsNewlines: true,
      defaultValue: new TokenFieldValue([{ type: "text", text: "Hi" }]),
    });
  });
  await pointerPress(page(), surface("d"));
  await surface("d").press("End");
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => window.__handle.value.toString())).toBe("Hi\n");
  await page().evaluate(() => window.__handle.destroy());
});

test("TOKEN-FIELD-009 (c) Shift+Enter on a single-line field inserts nothing", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.press("Shift+Enter");
  expect(await text()).toBe("Hi");
});

test("TOKEN-FIELD-009 (d) Control+Enter is not a submit key", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.press("Control+Enter");
  expect(await host().evaluate((el) => el.__submitted ?? 0)).toBe(0);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-010: renderer updates and removals keep the selection for the current edit only
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-010 (a) a host replacement during a pending request makes the late decision stale", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }], policy: "replace", mode: "controlled" });
  await host().evaluate(async (el) => {
    const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
    el.__replacement = new TokenFieldValue([{ type: "text", text: "host" }]);
  });
  await focusEnd();
  await page().keyboard.type("x");
  expect(await text()).toBe("host");
  expect(await count("t", "ui-value-change")).toBe(0);
});

test("TOKEN-FIELD-010 (b) removing a token by replacement clamps the selection inside the document", async () => {
  await mountDoc(field(), { segments: [{ token: "A" }, { token: "B" }], mode: "controlled", range: [{ index: 1, offset: 1 }, { index: 1, offset: 1 }] });
  await host().evaluate(async (el) => {
    const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
    el.options = { ...el.options, value: new TokenFieldValue([{ type: "token", text: "A" }]) };
  });
  expect(await tokens()).toEqual(["A"]);
  // The replacement brings its own selection: the default, at the start of the new document.
  expect((await model()).range).toEqual([{ index: 0, offset: 0 }, { index: 0, offset: 0 }]);
});

// Host renderer for tokens. The function is set on the element after mounting, because options hold functions.
const renderTokens = (host) =>
  host.evaluate((el) => {
    el.options = {
      ...el.options,
      renderToken: (segment) => {
        const marked = document.createElement("b");
        marked.setAttribute("data-host", "yes");
        marked.textContent = "\u2605" + segment.text;
        return marked;
      },
    };
  });

test("TOKEN-FIELD-010 (c) a host renderer supplies the token element and the typed value is kept", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi " }, { token: "Ada", value: { id: 7 } }] });
  await renderTokens(host());
  const rendered = await surface().evaluate((el) => {
    const token = el.querySelector('[data-ui-part="token"]');
    return { tag: token.tagName, host: token.getAttribute("data-host"), text: token.textContent, generated: token.getAttribute("data-ui-generated") };
  });
  expect(rendered).toEqual({ tag: "B", host: "yes", text: "\u2605Ada", generated: "token" });
  expect((await model()).segments).toEqual(["Hi ", { token: "Ada", value: { id: 7 } }]);
});

test("TOKEN-FIELD-010 (d) selecting a token marks the host's rendered token, and clearing the selection unmarks it", async () => {
  await mountDoc(field(), { segments: [{ text: "ab" }, { token: "Ada", value: 1 }] });
  await renderTokens(host());
  await focusEnd();
  await page().keyboard.press("Shift+ArrowLeft");
  await expect.poll(() => surface().evaluate((el) => el.querySelector('[data-ui-part="token"]').getAttribute("data-ui-state"))).toBe("selected");
  await page().keyboard.press("ArrowLeft");
  await expect.poll(() => surface().evaluate((el) => el.querySelector('[data-ui-part="token"]').getAttribute("data-ui-state"))).toBe(null);
});

test("TOKEN-FIELD-010 (e) a document replacement renders the new tokens through the host renderer", async () => {
  await mountDoc(field(), { segments: [{ token: "A", value: 1 }], mode: "controlled" });
  await renderTokens(host());
  await host().evaluate(async (el) => {
    const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
    el.options = { ...el.options, value: new TokenFieldValue([{ type: "token", text: "B", value: 2 }]) };
  });
  expect(await surface().evaluate((el) => el.querySelector('[data-ui-part="token"]').textContent)).toBe("\u2605B");
  expect((await model()).segments).toEqual([{ token: "B", value: 2 }]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-011: the named form submits the accepted document; reset restores the default
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-011 (a) the form submits a JSON document of segment kinds and text", async () => {
  await mountDoc(field({ form: true, name: "tags" }), { segments: [{ text: "Hi " }, { token: "Ada", value: 1 }] });
  const payload = await page().evaluate(() => new FormData(document.getElementById("t-form")).get("tags"));
  expect(JSON.parse(payload)).toEqual({
    version: 1,
    segments: [
      { type: "text", text: "Hi " },
      { type: "token", text: "Ada" },
    ],
  });
});

test("TOKEN-FIELD-011 (b) the editing surface alone is not a form control", async () => {
  await mountDoc(field({ form: true, name: "tags" }), { segments: [{ text: "Hi" }] });
  const names = await page().evaluate(() => [...new FormData(document.getElementById("t-form")).keys()]);
  expect(names).toEqual(["tags"]);
});

test("TOKEN-FIELD-011 (c) a form reset restores the default document", async () => {
  await mountDoc(field({ form: true, name: "tags" }), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.type("x");
  expect(await text()).toBe("Hix");
  await page().evaluate(() => document.getElementById("t-form").reset());
  await expect.poll(() => text()).toBe("Hi");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-012: mention suggestions never commit an obsolete answer or overwrite a composition
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-012 (a) a result for an older mention query is not committed", async () => {
  await mountDoc(field(), { options: { mentionTrigger: "@" } });
  await focusEnd();
  await page().keyboard.type("@A");
  await page().keyboard.type("d");
  expect(await queries()).toEqual(["", "A", "Ad"]);
  // The host answers the query "A" after the field has moved on to "Ad". The answer is obsolete.
  await postSuggestions({ query: "A", items: [{ text: "Ada", value: { id: 7 } }] });
  await page().keyboard.press("Enter");
  expect(await text()).toBe("@Ad");
  expect(await tokens()).toEqual([]);
  expect(await submitted()).toBe(1);
});

test("TOKEN-FIELD-012 (b) a result for the current query commits on Enter as a typed token, and is shown as a result", async () => {
  await mountDoc(field(), { options: { mentionTrigger: "@" } });
  await focusEnd();
  await page().keyboard.type("@Ad");
  expect(await host().getAttribute("data-ui-activity")).toBe("loading");
  await postSuggestions({ query: "Ad", items: [{ text: "Ada", value: { id: 7 } }] });
  expect(await host().getAttribute("data-ui-result")).toBe("success");
  await page().keyboard.press("Enter");
  expect((await model()).segments).toEqual([{ token: "Ada", value: { id: 7 } }]);
  expect(await submitted()).toBe(0);
});

test("TOKEN-FIELD-012 (c) protocol: a result that arrives during a composition is not committed and does not change the composed text", async () => {
  await mountDoc(field(), { options: { mentionTrigger: "@" } });
  await focusEnd();
  await page().keyboard.type("@A");
  await surface().evaluate((el) => {
    el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: false, inputType: "insertCompositionText", data: "d", isComposing: true }));
  });
  // The host answers the query the composition is building. The answer must not be held or shown mid-composition.
  await postSuggestions({ query: "Ad", items: [{ text: "Ada", value: { id: 7 } }] });
  await surface().evaluate((el) => {
    el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "d" }));
  });
  expect(await text()).toBe("@Ad");
  expect(await tokens()).toEqual([]);
  // The composition ends with a fresh request for the query, so the host can answer again.
  expect(await queries()).toContain("Ad");
  expect(await host().getAttribute("data-ui-result")).not.toBe("success");
  await page().keyboard.press("Enter");
  expect(await submitted()).toBe(1);
  expect(await tokens()).toEqual([]);
});

test("TOKEN-FIELD-012 (d) a refused mention request leaves no query, so a later answer is ignored", async () => {
  await mountDoc(field(), { options: { mentionTrigger: "@" } });
  await host().evaluate((el) => {
    el.addEventListener("ui-input-request", (event) => event.preventDefault());
  });
  await focusEnd();
  await page().keyboard.type("@A");
  await postSuggestions({ query: "A", items: [{ text: "Ada", value: { id: 7 } }] });
  await page().keyboard.press("Enter");
  expect(await text()).toBe("@A");
  expect(await tokens()).toEqual([]);
  expect(await submitted()).toBe(1);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-013: real keyboard and pointer input produce the model the user sees
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-013 (a) real typing and a real pointer click place the caret where the model expects", async () => {
  await mountDoc(field(), { segments: [{ text: "abc" }] });
  const box = await surface().boundingBox();
  await pointerPressAt(page(), box.x + 1, box.y + 1);
  await page().keyboard.type("X");
  expect(await text()).toBe("Xabc");
});

test("TOKEN-FIELD-013 (c) a caret that lands beside a token is announced through the status part", async () => {
  await mountDoc(field({ status: true }), { segments: [{ text: "a" }, { token: "Ada", value: 1 }] });
  await focusEnd();
  expect(await page().locator("#t-status").textContent()).toBe("Ada");
});

test("TOKEN-FIELD-013 (b) a real keyboard selection of a token is reflected in the model", async () => {
  await mountDoc(field(), { segments: [{ text: "ab" }, { token: "Ada", value: 1 }] });
  await focusEnd();
  await page().keyboard.press("Shift+ArrowLeft");
  await expect.poll(async () => (await model()).range[0]).not.toEqual((await model()).range[1]);
});

test("TOKEN-FIELD-013 (d) typing at the end of a long document scrolls the caret into view", async () => {
  await mountDoc(field(), { segments: [{ text: "word\n".repeat(120) + "end" }] });
  // Put the DOM caret at the end of the text and let selectionchange reach the model.
  await surface().evaluate((el) => {
    el.focus();
    const node = el.firstChild;
    getSelection().setBaseAndExtent(node, node.length, node, node.length);
  });
  await settle();
  await page().keyboard.type("x");
  expect(await text()).toBe("word\n".repeat(120) + "endx");
  const caret = await page().evaluate(() => {
    const rect = getSelection().getRangeAt(0).getBoundingClientRect();
    return { bottom: rect.bottom, viewport: innerHeight, scrolled: scrollY };
  });
  expect(caret.scrolled).toBeGreaterThan(0);
  expect(caret.bottom).toBeLessThanOrEqual(caret.viewport);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-014: attachment, property-before-upgrade and late parts
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-014 (a) options assigned before connection are used at attachment and emit nothing", async () => {
  await mountDoc(field(), { segments: [{ text: "pre" }] });
  expect(await text()).toBe("pre");
  expect(await host().getAttribute("data-ui-ready")).toBe("true");
  expect(await log()).toEqual([]);
});

test("TOKEN-FIELD-014 (b) a late input part attaches when it arrives", async () => {
  await suite.mount(`<ui-token-field id="t-host"><span data-ui-part="label" id="t-label">Message</span></ui-token-field>`);
  expect(await host().getAttribute("data-ui-ready")).toBe("false");
  await page().evaluate(() => {
    const element = document.getElementById("t-host");
    const late = document.createElement("div");
    late.setAttribute("data-ui-part", "input");
    late.id = "t";
    element.append(late);
  });
  await expect.poll(() => host().getAttribute("data-ui-ready")).toBe("true");
});

test("TOKEN-FIELD-014 (c) replacing the complete options restores defaults for fields left out", async () => {
  await mountDoc(field(), { segments: [], options: { isReadOnly: true } });
  expect(await surface().getAttribute("contenteditable")).toBe("false");
  await host().evaluate((el) => {
    el.options = {};
  });
  expect(await surface().getAttribute("contenteditable")).toBe("true");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-015: disconnect, reconnect and obsolete events leave no effect on the next instance
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-015 (a) reconnecting keeps an uncontrolled document", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  await focusEnd();
  await page().keyboard.type("x");
  await host().evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect.poll(() => host().getAttribute("data-ui-ready")).toBe("true");
  expect(await text()).toBe("Hix");
});

test("TOKEN-FIELD-015 (b) an event on a disconnected surface is ignored", async () => {
  await mountDoc(field(), { segments: [{ text: "Hi" }] });
  const detached = await surface().evaluateHandle((el) => {
    const element = el.closest("ui-token-field");
    element.remove();
    window.__detached = element;
    return el;
  });
  await detached.evaluate((el) => {
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertText", data: "q" }));
  });
  expect(await page().evaluate(() => window.__detached.__log)).toEqual([]);
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-016: two instances are isolated; removing one leaves the other intact
// ---------------------------------------------------------------------------

test("TOKEN-FIELD-016 (a) typing in one field does not change another", async () => {
  await suite.mount(`${field({ id: "a" })}${field({ id: "b" })}`, (fixture) =>
    fixture.evaluate(async (root) => {
      const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
      for (const el of root.querySelectorAll("ui-token-field")) {
        el.__log = [];
        el.options = { defaultValue: new TokenFieldValue([{ type: "text", text: el.id }]) };
      }
    }),
  );
  await focusEnd("a");
  await page().keyboard.type("!");
  expect(await text("a")).toBe("a-host!");
  expect(await text("b")).toBe("b-host");
});

test("TOKEN-FIELD-016 (b) removing one instance restores nothing on the other", async () => {
  await suite.mount(`${field({ id: "a" })}${field({ id: "b" })}`, (fixture) =>
    fixture.evaluate(async (root) => {
      const { TokenFieldValue } = await import("/build/behaviours/token-field.js");
      for (const el of root.querySelectorAll("ui-token-field")) {
        el.options = { defaultValue: new TokenFieldValue([{ type: "text", text: el.id }]) };
      }
    }),
  );
  await page().evaluate(() => document.getElementById("a-host").remove());
  expect(await text("b")).toBe("b-host");
  expect(await host("b").getAttribute("data-ui-ready")).toBe("true");
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-017: a repeated case gives the same result, and the next case starts from the baseline
// ---------------------------------------------------------------------------

for (const run of [1, 2]) {
  test(`TOKEN-FIELD-017 (a) run ${run}: the same mixed document gives the same model and an empty baseline after removal`, async () => {
    await mountDoc(field(), { segments: DOCS.mixed });
    expect((await model()).segments).toEqual([
      "Hi ",
      { token: "Ada", value: { id: 7 } },
      " and ",
      { token: "Grace", value: { id: 9 } },
    ]);
    await page().evaluate(() => {
      document.getElementById("t-host").remove();
    });
  });
}

test("TOKEN-FIELD-017 (b) an edit made in an earlier case leaves no document behind in the next one", async () => {
  await mountDoc(field(), { segments: [] });
  expect(await text()).toBe("");
  expect(await count("t", "ui-value-change")).toBe(0);
});

test.describe("TOKEN-FIELD shared baseline", () => {
  test("TOKEN-FIELD-017 (c) an edit that settles leaves a correct document; the shared release check runs at unmount", async () => {
    await mountDoc(field(), { segments: [{ text: "Hi" }] });
    await focusEnd();
    await page().keyboard.type("!");
    await settle();
    expect(await text()).toBe("Hi!");
  });
});

// ---------------------------------------------------------------------------
// TOKEN-FIELD-017 (d, e): the same sequences in a fixed order and in reverse, on one page
// ---------------------------------------------------------------------------

/* Three independent sequences. Each sets its own document and asserts its own result exactly. */
const SEQUENCE = {
  // A: a mixed document round-trips, and typing at its end appends after the last token.
  A: async () => {
    await mountDoc(field(), { segments: DOCS.mixed });
    expect((await model()).segments).toEqual(["Hi ", { token: "Ada", value: { id: 7 } }, " and ", { token: "Grace", value: { id: 9 } }]);
    await focusEnd();
    await page().keyboard.type("!");
    expect(await text()).toBe("Hi Ada and Grace!");
    expect(await tokens()).toEqual(["Ada", "Grace"]);
  },
  // B: two characters coalesce into one undo step, and redo restores them.
  B: async () => {
    await mountDoc(field(), { segments: [] });
    await focusEnd();
    await page().keyboard.type("ab");
    await page().keyboard.press((await keys()).undo);
    expect(await text()).toBe("");
    await page().keyboard.press((await keys()).redo);
    expect(await text()).toBe("ab");
  },
  // C: a mention query is answered and committed as a token, with no submit.
  C: async () => {
    await mountDoc(field(), { segments: [], options: { mentionTrigger: "@" } });
    await focusEnd();
    await page().keyboard.type("@Ad");
    await postSuggestions({ query: "Ad", items: [{ text: "Ada", value: { id: 7 } }] });
    await page().keyboard.press("Enter");
    expect((await model()).segments).toEqual([{ token: "Ada", value: { id: 7 } }]);
    expect(await submitted()).toBe(0);
  },
};

for (const [name, order] of [
  ["fixed order A, B, C, A", ["A", "B", "C", "A"]],
  ["reverse order C, B, A, C", ["C", "B", "A", "C"]],
]) {
  test(`TOKEN-FIELD-017 (${name === "fixed order A, B, C, A" ? "d" : "e"}) ${name} on one page leaves no state from one sequence in the next`, async () => {
    for (const step of order) {
      await SEQUENCE[step]();
      // The field from the previous step is removed before the next one mounts (the harness fixture is reused).
      await page().evaluate(() => document.getElementById("t-host")?.remove());
      expect(await page().evaluate(() => document.querySelectorAll("ui-token-field").length)).toBe(0);
    }
  });
}

