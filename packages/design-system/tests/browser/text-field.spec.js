// TextField family: ui-text-field, attachTextField and the native parts they
// enhance. Requirement IDs and cases follow
// docs/implementation/contracts/text-field.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/text-field.js",
  tags: ["ui-text-field"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const BEHAVIOUR = "/build/behaviours/text-field.js";
const FORM_ELEMENT = "/build/elements/form.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/** One `ui-text-field`: label, control, description and error parts. */
function tf({
  id = "q",
  name = "q",
  type = "text",
  tag = "input",
  attrs = "",
  host = "",
  label = "Query",
  description = null,
  error = '<span data-ui-part="error" hidden></span>',
  value = "",
  nativeLabel = true,
} = {}) {
  const control =
    tag === "textarea"
      ? `<textarea id="${id}" name="${name}" data-ui-part="input" ${attrs}>${value}</textarea>`
      : `<input id="${id}" name="${name}" type="${type}" data-ui-part="input" ${attrs}${value === "" ? "" : ` value="${value}"`}>`;
  const labelHtml = nativeLabel
    ? `<label data-ui-part="label" for="${id}">${label}</label>`
    : `<span data-ui-part="label" id="${id}-label">${label}</span>`;
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  return `<ui-text-field id="${id}-host" ${host}>${labelHtml}${control}${desc}${error ?? ""}</ui-text-field>`;
}

const BUTTONS = '<button type="submit" name="intent" value="save">Save</button><button type="reset">Reset</button>';

/** A native form around markup, with a submit and a reset button. */
const inForm = (html, { attrs = "", buttons = BUTTONS } = {}) => `<form id="f" ${attrs}>${html}${buttons}</form>`;

/** The same fields inside ui-form (native validation behaviour unless attributes say otherwise). */
const inUiForm = (html, { hostAttrs = "", attrs = "", buttons = BUTTONS } = {}) =>
  `<ui-form id="uf" ${hostAttrs}><form id="f" data-ui-part="form" ${attrs}>${html}${buttons}</form></ui-form>`;

/** A direct-attachment root: a plain div with the same parts. */
function dir({ id = "d", name = "q", tag = "input", attrs = "", value = "", description = null, error = true, label = "Direct" } = {}) {
  const control =
    tag === "textarea"
      ? `<textarea id="${id}" name="${name}" data-ui-part="input" ${attrs}>${value}</textarea>`
      : `<input id="${id}" name="${name}" data-ui-part="input" ${attrs}${value === "" ? "" : ` value="${value}"`}>`;
  const desc = description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`;
  return `<div id="${id}-root"><label data-ui-part="label" for="${id}">${label}</label>${control}${desc}${
    error ? '<span data-ui-part="error" hidden></span>' : ""
  }</div>`;
}

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const host = (id = "q") => page().locator(`#${id}-host`);
const control = (id = "q") => page().locator(`#${id}`);
const ready = (id = "q") => expect(host(id)).toHaveAttribute("data-ui-ready", "true");

/**
 * Runs in the page, on detached upgraded nodes, before the first connection.
 * Applies `config.all` and `config.per[id]` to each ui-text-field: a request
 * policy, an `options` snapshot (with named validators), and event recording.
 * The log keeps one entry per observable event in dispatch order.
 */
const instrument = (root, config) => {
  const form = root.querySelector("ui-form");
  if (form && config.form) form.options = config.form;
  for (const el of root.querySelectorAll("ui-text-field")) {
    const validators = {
      min3: (v) => (v.length >= 3 ? true : "Use at least three characters."),
      two: (v) => (v.length > 5 ? ["First problem.", "Second problem."] : true),
      nox: (v) => (v.includes("x") ? "No x allowed." : true),
      one: () => "Not valid.",
      record: (v) => {
        el.__seen.push(v);
        return true;
      },
    };
    const cfg = { ...(config.all ?? {}), ...(config.per?.[el.id.replace(/-host$/, "")] ?? {}) };
    el.__log = [];
    el.__details = [];
    el.__policy = cfg.policy ?? "none";
    el.__seen = [];
    el.__lates = [];
    const log = (entry) => el.__log.push(entry);
    for (const type of ["beforeinput", "compositionstart", "compositionend", "focusin", "focusout", "blur", "focus"]) {
      el.addEventListener(type, () => log(type), true);
    }
    // Bubble phase: a listener on the host sees the native input after the control's own listeners.
    el.addEventListener("input", () => log("input"));
    el.addEventListener("change", () => log("native-change"));
    el.addEventListener("ui-value-change", (e) => {
      log(`value-change:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail: { ...e.detail } });
    });
    el.addEventListener("ui-value-request", (e) => {
      const detail = { ...e.detail, originalEvent: e.detail.originalEvent?.type ?? null };
      log(`request:${e.detail.reason}:${e.detail.value}`);
      el.__details.push({ name: e.type, cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed, detail });
      const policy = el.__policy;
      if (policy === "refuse") e.preventDefault();
      else if (policy === "accept") el.options = { ...el.options, value: e.detail.value };
      else if (policy === "transform") el.options = { ...el.options, value: e.detail.value.toUpperCase() };
      else if (policy === "supersede") el.options = { ...el.options, value: "host" };
      else if (policy === "late") {
        const value = e.detail.value;
        setTimeout(() => {
          el.options = { ...el.options, value };
        }, 0);
      } else if (policy === "late-keep") {
        el.__lates.push(e.detail.value);
      }
    });
    const options = { ...(cfg.options ?? {}) };
    if (typeof options.validate === "string") options.validate = validators[options.validate];
    if (cfg.options) el.options = options;
  }
};

/** Mount markup and instrument every ui-text-field. */
const mountTF = (html, config = {}) => suite.mount(html, (fixture) => fixture.evaluate(instrument, config));

const logOf = (id = "q") => host(id).evaluate((el) => el.__log.slice());
const detailsOf = (id = "q") => host(id).evaluate((el) => el.__details.slice());
const clearLog = (id = "q") =>
  host(id).evaluate((el) => {
    el.__log.length = 0;
    el.__details.length = 0;
  });
const requests = async (id = "q") => (await logOf(id)).filter((entry) => entry.startsWith("request:"));
const changes = async (id = "q") => (await logOf(id)).filter((entry) => entry.startsWith("value-change:"));
const setPolicy = (policy, id = "q") => host(id).evaluate((el, policy) => (el.__policy = policy), policy);
const setOptions = (options, id = "q") =>
  host(id).evaluate((el, options) => {
    el.options = options;
  }, options);
const mergeOptions = (patch, id = "q") =>
  host(id).evaluate((el, patch) => {
    el.options = { ...el.options, ...patch };
  }, patch);

/** The data-ui-state tokens of an element as an array. */
const tokensOf = async (id = "q") => ((await host(id).getAttribute("data-ui-state")) ?? "").split(" ").filter(Boolean);

/** FormData of the form with id f as [name, value] pairs, with newlines normalised to LF. */
const formData = () =>
  page().evaluate(() =>
    [...new FormData(document.getElementById("f"))].map(([key, value]) => [key, typeof value === "string" ? value.replace(/\r\n/g, "\n") : value.name]),
  );

/** Control state read from the page. */
const read = (id = "q") =>
  page().evaluate((id) => {
    const input = document.getElementById(id);
    return {
      value: input.value,
      start: input.selectionStart,
      end: input.selectionEnd,
      focused: document.activeElement === input,
      invalid: input.getAttribute("aria-invalid"),
      describedby: input.getAttribute("aria-describedby"),
      disabled: input.disabled,
      readOnly: input.readOnly,
      required: input.getAttribute("required"),
      ariaRequired: input.getAttribute("aria-required"),
      customError: input.validity.customError,
      tooShort: input.validity.tooShort,
    };
  }, id);

/** Count assignments to `value` through the prototype setters; removed with the case. */
async function countWrites() {
  await page().evaluate(() => {
    window.__writes = [];
    window.__descriptors = {};
    for (const proto of [HTMLInputElement.prototype, HTMLTextAreaElement.prototype]) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
      window.__descriptors[proto === HTMLInputElement.prototype ? "input" : "textarea"] = descriptor;
      Object.defineProperty(proto, "value", {
        configurable: true,
        get: descriptor.get,
        set(next) {
          window.__writes.push(next);
          descriptor.set.call(this, next);
        },
      });
    }
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        if (!window.__descriptors) return;
        Object.defineProperty(HTMLInputElement.prototype, "value", window.__descriptors.input);
        Object.defineProperty(HTMLTextAreaElement.prototype, "value", window.__descriptors.textarea);
        delete window.__descriptors;
        delete window.__writes;
      })
      .catch(() => undefined),
  );
}
const writes = () => page().evaluate(() => window.__writes.slice());
const resetWrites = () => page().evaluate(() => window.__writes.splice(0));

/** Activate a button from the keyboard (see form.spec.js: avoids the WebKit pointer-path flake). */
async function activate(name) {
  await page().getByRole("button", { name }).focus();
  await page().keyboard.press("Enter");
}

/** Record `submit` events on form f (prevented so the page does not navigate). */
async function recordSubmits() {
  await page().evaluate(() => {
    window.__submits = [];
    window.__submitListener = (event) => {
      window.__submits.push({ submitter: event.submitter?.getAttribute("name") ?? null, data: [...new FormData(event.target, event.submitter)].map(([k, v]) => [k, String(v)]) });
      event.preventDefault();
    };
    document.getElementById("f").addEventListener("submit", window.__submitListener);
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        delete window.__submits;
        delete window.__submitListener;
      })
      .catch(() => undefined),
  );
}
const submits = () => page().evaluate(() => window.__submits.slice());

const engine = () => test.info().project.name;
/** Firefox implements fill and insertText through a native composition (engine fact F-7). */
const typed = () => (engine() === "firefox" ? "composition" : "input");
/** Resolve after one more task has run (a later message-channel task queues behind earlier ones). */
const afterTask = () =>
  page().evaluate(
    () =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve(true);
        channel.port2.postMessage(null);
      }),
  );

// ui-form is loaded once for the cases that put a text field inside it.
test.beforeAll(async () => {
  await suite.page.evaluate((url) => import(url), new URL(FORM_ELEMENT, suite.page.url()).href);
  await suite.page.waitForFunction(() => customElements.get("ui-form"));
});

/** The displayed error part of a field: text and hidden state. */
const errorOf = (id = "q") =>
  host(id).evaluate((el) => {
    const error = el.querySelector('[data-ui-part="error"]');
    return error ? { text: error.textContent, hidden: error.hasAttribute("hidden"), id: error.id } : null;
  });
const seenBy = (id = "q") => host(id).evaluate((el) => el.__seen.slice());
/** Move focus out of the field so a native change event fires after an edit. */
const leave = () => page().locator("#before-fixture").focus();

// ---------------------------------------------------------------------------
// TEXT-FIELD-001 variants, states and values
// ---------------------------------------------------------------------------

for (const tag of ["input", "textarea"]) {
  for (const filled of ["empty", "nonempty"]) {
    for (const required of ["optional", "required"]) {
      test(`TEXT-FIELD-001 ${tag} ${filled} ${required} initial state`, async () => {
        await mountTF(
          inForm(tf({ tag, value: filled === "nonempty" ? "hello" : "", attrs: required === "required" ? "required" : "" })),
          { all: { policy: "none" } },
        );
        await ready();
        const tokens = await tokensOf();
        expect(tokens.includes("empty")).toBe(filled === "empty");
        expect(tokens).not.toContain("dirty");
        expect(tokens).not.toContain("invalid");
        expect(await formData()).toEqual([["q", filled === "nonempty" ? "hello" : ""]]);
        expect(await control().evaluate((el) => el.matches(":required"))).toBe(required === "required");
        const state = await read();
        expect(state.invalid).toBeNull();
        expect(state.value).toBe(filled === "nonempty" ? "hello" : "");
        expect(await host().evaluate((el) => el.value)).toBe(state.value);
        expect(await logOf()).toEqual([]);
      });
    }
  }
}

for (const tag of ["input", "textarea"]) {
  for (const mode of ["enabled", "disabled", "read-only"]) {
    test(`TEXT-FIELD-001 ${tag} ${mode} editing, focus and submission`, async () => {
      const attrs = mode === "disabled" ? "disabled" : mode === "read-only" ? "readonly" : "";
      await mountTF(inForm(tf({ tag, value: "start", attrs }) + '<input id="other" name="other">'), { all: { policy: "none" } });
      await ready();
      const tokens = await tokensOf();
      expect(tokens.includes("disabled")).toBe(mode === "disabled");
      expect(tokens.includes("readonly")).toBe(mode === "read-only");
      const entries = await formData();
      expect(entries.some(([name]) => name === "q")).toBe(mode !== "disabled");
      if (mode === "disabled") {
        await expect(control()).toBeDisabled();
        // Tab from the control before skips the disabled control.
        await page().locator("#before-fixture").focus();
        await page().keyboard.press("Tab");
        expect(await page().evaluate(() => document.activeElement?.id)).toBe("other");
        expect(await logOf()).toEqual([]);
        return;
      }
      await control().focus();
      expect((await read()).focused).toBe(true);
      await control().press("ControlOrMeta+a");
      await control().pressSequentially("x");
      if (mode === "enabled") {
        expect((await read()).value).toBe("x");
        expect(await requests()).toEqual(["request:input:x"]);
      } else {
        // Read-only: focusable and selectable, but no edit, no native input and no request.
        expect((await read()).value).toBe("start");
        expect((await logOf()).filter((e) => e === "input" || e.startsWith("request:"))).toEqual([]);
        const selection = await page().evaluate(() => document.getSelection().toString() || document.activeElement.value.slice(document.activeElement.selectionStart, document.activeElement.selectionEnd));
        expect(selection).toBe("start");
      }
    });
  }
}

test("TEXT-FIELD-001 an empty required field blocks native submission and an empty optional one does not", async () => {
  await mountTF(
    inForm(tf({ id: "r", name: "r", label: "Required", attrs: "required" }) + tf({ id: "o", name: "o", label: "Optional" })),
  );
  await ready("r");
  await recordSubmits();
  await page().evaluate(() => {
    window.__invalid = [];
    for (const id of ["r", "o"]) document.getElementById(id).addEventListener("invalid", () => window.__invalid.push(id));
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__invalid).catch(() => undefined));
  await activate("Save");
  expect(await page().evaluate(() => window.__invalid)).toEqual(["r"]);
  expect(await submits()).toEqual([]);
  await control("r").fill("x");
  await activate("Save");
  expect((await submits()).length).toBe(1);
});

for (const mode of ["uncontrolled", "controlled"]) {
  test(`TEXT-FIELD-001 empty follows typing and deleting (${mode})`, async () => {
    await mountTF(tf(), mode === "controlled" ? { all: { policy: "accept", options: { value: "" } } } : {});
    await ready();
    expect(await tokensOf()).toContain("empty");
    await control().pressSequentially("ab");
    expect(await tokensOf()).not.toContain("empty");
    await control().press("Backspace");
    expect(await tokensOf()).not.toContain("empty");
    await control().press("Backspace");
    expect(await tokensOf()).toContain("empty");
  });
}

test("TEXT-FIELD-001 disabled and read-only follow host changes at runtime", async () => {
  await mountTF(inForm(tf({ value: "v" })));
  await ready();
  await control().evaluate((el) => el.setAttribute("disabled", ""));
  await expect.poll(() => tokensOf()).toContain("disabled");
  await control().evaluate((el) => el.removeAttribute("disabled"));
  await control().evaluate((el) => el.setAttribute("readonly", ""));
  await expect.poll(() => tokensOf()).toContain("readonly");
  expect(await tokensOf()).not.toContain("disabled");
  await setOptions({ disabled: true });
  await expect.poll(() => tokensOf()).toContain("disabled");
  expect(await host().evaluate((el) => el.value)).toBe("v");
  await setOptions({});
  await expect.poll(() => control().evaluate((el) => el.disabled)).toBe(false);
  expect(await formData()).toEqual([["q", "v"]]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-002 editing operations
// ---------------------------------------------------------------------------

test("TEXT-FIELD-002 typing makes one native input, one request and one change per keystroke", async () => {
  await mountTF(tf());
  await ready();
  await control().pressSequentially("abc");
  const log = await logOf();
  // Per keystroke: beforeinput, the request, the change notice, then the native input bubbling to the host.
  expect(log.filter((e) => e !== "focusin" && e !== "focus")).toEqual([
    "beforeinput", "request:input:a", "value-change:input:a", "input",
    "beforeinput", "request:input:ab", "value-change:input:ab", "input",
    "beforeinput", "request:input:abc", "value-change:input:abc", "input",
  ]);
  const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
  expect(details.map((d) => d.detail.inputType)).toEqual(["insertText", "insertText", "insertText"]);
  expect((await read()).start).toBe(3);
  expect(await host().evaluate((el) => el.value)).toBe("abc");
});

test("TEXT-FIELD-002 an accepted controlled keystroke never rewrites the control", async () => {
  await mountTF(inForm(tf()), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await countWrites();
  await control().pressSequentially("abc");
  expect(await requests()).toEqual(["request:input:a", "request:input:ab", "request:input:abc"]);
  expect(await writes()).toEqual([]);
  expect(await formData()).toEqual([["q", "abc"]]);
  expect(await host().evaluate((el) => el.value)).toBe("abc");
});

test("TEXT-FIELD-002 select all and replace is one request", async () => {
  await mountTF(tf({ value: "hello" }));
  await ready();
  await control().focus();
  await control().press("ControlOrMeta+a");
  expect(await requests()).toEqual([]);
  await control().pressSequentially("x");
  expect(await requests()).toEqual(["request:input:x"]);
  expect((await read()).value).toBe("x");
});

test("TEXT-FIELD-002 typing mid-string keeps the caret where the browser put it", async () => {
  await mountTF(tf(), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await control().pressSequentially("abcd");
  await control().press("ArrowLeft");
  await control().press("ArrowLeft");
  await control().pressSequentially("X");
  const state = await read();
  expect(state.value).toBe("abXcd");
  expect([state.start, state.end]).toEqual([3, 3]);
  expect((await requests()).at(-1)).toBe("request:input:abXcd");
});

test("TEXT-FIELD-002 backspace and delete each make one request with their input type", async () => {
  await mountTF(tf({ value: "abcde" }));
  await ready();
  await control().focus();
  await control().evaluate((el) => el.setSelectionRange(3, 3));
  await control().press("Backspace");
  await control().press("Delete");
  expect(await requests()).toEqual(["request:input:abde", "request:input:abe"]);
  const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
  expect(details.map((d) => d.detail.inputType)).toEqual(["deleteContentBackward", "deleteContentForward"]);
});

test("TEXT-FIELD-002 paste makes one request", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  if (engine() === "chromium") {
    // Real paste: grant the clipboard to this context and paste with the keyboard shortcut.
    await suite.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    suite.trackHostCleanup(() => suite.context.clearPermissions());
    await page().evaluate(() => navigator.clipboard.writeText("pasted"));
    await control().press("ControlOrMeta+v");
    const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
    expect(details.map((d) => d.detail.inputType)).toEqual(["insertFromPaste"]);
  } else {
    // Firefox and WebKit: insertText stands in for the pasted payload (platform difference, recorded).
    await page().keyboard.insertText("pasted");
  }
  // Firefox performs insertText through a native composition, so its reason is `composition` (engine fact F-7).
  expect(await requests()).toEqual([`request:${engine() === "firefox" ? "composition" : "input"}:pasted`]);
  expect((await read()).value).toBe("pasted");
});

test("TEXT-FIELD-002 cut makes one request", async () => {
  await mountTF(tf({ value: "hello world" }));
  await ready();
  await control().focus();
  await control().press("ControlOrMeta+a");
  await page().keyboard.press("ControlOrMeta+x");
  expect((await read()).value).toBe("");
  expect(await requests()).toEqual(["request:input:"]);
  const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
  expect(details.map((d) => d.detail.inputType)).toEqual(["deleteByCut"]);
});

for (const mode of ["uncontrolled", "controlled"]) {
  test(`TEXT-FIELD-002 undo and redo are ordinary requests and keep native history (${mode})`, async () => {
    await mountTF(tf(), mode === "controlled" ? { all: { policy: "accept", options: { value: "" } } } : {});
    await ready();
    await control().pressSequentially("abc");
    await clearLog();
    await control().press("ControlOrMeta+z");
    const afterUndo = (await read()).value;
    expect(afterUndo.length).toBeLessThan(3);
    const undone = (await detailsOf()).filter((d) => d.name === "ui-value-request");
    expect(undone.length).toBe(1);
    expect(undone[0].detail.inputType).toBe("historyUndo");
    await control().press(engine() === "webkit" ? "Meta+Shift+z" : "ControlOrMeta+Shift+z");
    const redone = (await detailsOf()).filter((d) => d.name === "ui-value-request");
    expect(redone.at(-1).detail.inputType).toBe("historyRedo");
    expect((await read()).value).toBe("abc");
  });
}

test("TEXT-FIELD-002 fill makes one request for the whole replacement", async () => {
  await mountTF(tf({ value: "old" }));
  await ready();
  await control().fill("hello");
  // Firefox implements fill through a native composition: reason `composition` (engine fact F-7).
  expect(await requests()).toEqual([`request:${engine() === "firefox" ? "composition" : "input"}:hello`]);
  expect((await read()).value).toBe("hello");
  expect(await tokensOf()).not.toContain("empty");
});

test("TEXT-FIELD-002 textarea Enter inserts a newline and requests the value", async () => {
  await mountTF(inForm(tf({ tag: "textarea" })));
  await ready();
  await recordSubmits();
  await control().pressSequentially("a");
  await control().press("Enter");
  await control().pressSequentially("b");
  expect((await read()).value).toBe("a\nb");
  expect(await requests()).toEqual(["request:input:a", "request:input:a\n", "request:input:a\nb"]);
  expect(await submits()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-003 composition
// ---------------------------------------------------------------------------

/**
 * Synthetic composition (protocol evidence only, never platform IME conformance):
 * `steps` are ["start"], ["input", text, composing], ["end", text]. Text is
 * assigned to the control the way a browser would before the event.
 */
const synth = (id, steps) =>
  page().evaluate(
    ([id, steps]) => {
      const input = document.getElementById(id);
      for (const [kind, text, composing] of steps) {
        if (kind === "start") input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, composed: true }));
        else if (kind === "input") {
          input.value = text;
          input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertCompositionText", data: text, isComposing: composing !== false }));
        } else if (kind === "end") {
          input.value = text;
          input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, composed: true, data: text }));
        } else if (kind === "blur") input.blur();
      }
    },
    [id, steps],
  );
const composing = () => host().evaluate((el) => el.composing);

test("TEXT-FIELD-003 a real Chromium IME session makes one request at composition end", async () => {
  await mountTF(tf(), { all: { policy: "refuse", options: { value: "" } } });
  await ready();
  await control().focus();
  if (engine() === "chromium") {
    const cdp = await suite.context.newCDPSession(suite.page);
    try {
      await cdp.send("Input.imeSetComposition", { text: "n", selectionStart: 1, selectionEnd: 1 });
      expect(await composing()).toBe(true);
      await cdp.send("Input.imeSetComposition", { text: "ni", selectionStart: 2, selectionEnd: 2 });
      // Mid-composition: no request, and no write: the control shows the composition text even under refusal.
      expect(await requests()).toEqual([]);
      expect((await read()).value).toBe("ni");
      await cdp.send("Input.insertText", { text: "你" });
    } finally {
      await cdp.detach();
    }
    expect(await composing()).toBe(false);
    const details = (await detailsOf()).filter((d) => d.name === "ui-value-request");
    expect(details.length).toBe(1);
    expect(details[0].detail).toMatchObject({ value: "你", reason: "composition", inputType: "insertCompositionText" });
    // The host refused: the control is back at the accepted empty string.
    expect((await read()).value).toBe("");
  } else {
    // Firefox and WebKit have no real IME protocol here: a plain insert is one request (recorded).
    await page().keyboard.insertText("你");
    expect((await requests()).length).toBe(1);
  }
});

test("TEXT-FIELD-003 Firefox composition ends before its trailing input and makes one request", async () => {
  await mountTF(tf(), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await control().focus();
  // Firefox composes natively for insertText: compositionend, then a trailing non-composing input (F-7).
  // Chromium and WebKit insert plainly. Every engine: exactly one request and no composition left over.
  await page().keyboard.insertText("你");
  expect((await requests()).length).toBe(1);
  expect((await read()).value).toBe("你");
  expect(await composing()).toBe(false);
  if (engine() === "firefox") expect((await requests())[0]).toBe("request:composition:你");
});

test("TEXT-FIELD-003 synthetic composition ending last makes one request", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "n", true], ["input", "ni", true]]);
  expect(await composing()).toBe(true);
  expect(await requests()).toEqual([]);
  await synth("q", [["end", "你"]]);
  expect(await requests()).toEqual(["request:composition:你"]);
  expect(await composing()).toBe(false);
  expect(await changes()).toEqual(["value-change:composition:你"]);
});

test("TEXT-FIELD-003 synthetic composition with a trailing input makes one request", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "ni", true], ["end", "你"], ["input", "你", false]]);
  expect(await requests()).toEqual(["request:composition:你"]);
  expect((await read()).value).toBe("你");
});

test("TEXT-FIELD-003 a refused controlled composition reverts only when it ends", async () => {
  await mountTF(inForm(tf()), { all: { policy: "refuse", options: { value: "a" } } });
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "ani", true]]);
  expect((await read()).value).toBe("ani");
  await synth("q", [["end", "ani"]]);
  expect(await requests()).toEqual(["request:composition:ani"]);
  expect((await read()).value).toBe("a");
  expect(await formData()).toEqual([["q", "a"]]);
});

test("TEXT-FIELD-003 a cancelled uncontrolled composition reverts at the end", async () => {
  await mountTF(tf({ value: "a" }), { all: { policy: "refuse" } });
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "ab", true], ["end", "ab"]]);
  expect(await requests()).toEqual(["request:composition:ab"]);
  expect((await read()).value).toBe("a");
  expect(await changes()).toEqual([]);
});

test("TEXT-FIELD-003 a host update during composition waits for the composition to end", async () => {
  await mountTF(tf(), { all: { options: { value: "" } } });
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "x", true]]);
  await mergeOptions({ value: "host" });
  expect(await host().evaluate((el) => el.value)).toBe("host");
  expect((await read()).value).toBe("x");
  await synth("q", [["end", "x"]]);
  expect(await requests()).toEqual(["request:composition:x"]);
  expect((await read()).value).toBe("host");
  expect(await host().evaluate((el) => el.value)).toBe("host");
});

test("TEXT-FIELD-003 blur resolves a composition that never ends and a late end is ignored", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "ab", true], ["blur"]]);
  expect(await requests()).toEqual(["request:composition:ab"]);
  expect(await composing()).toBe(false);
  await synth("q", [["end", "ab"]]);
  expect(await requests()).toEqual(["request:composition:ab"]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-004 validation
// ---------------------------------------------------------------------------

test("TEXT-FIELD-004 required reports at submit and clears after a valid commit in native mode", async () => {
  await mountTF(inUiForm(tf({ attrs: "required" })));
  await ready();
  await recordSubmits();
  await activate("Save");
  expect(await submits()).toEqual([]);
  const state = await read();
  expect(state.invalid).toBe("true");
  expect(state.focused).toBe(true);
  expect((await errorOf()).hidden).toBe(false);
  expect((await errorOf()).text.length).toBeGreaterThan(0);
  expect(await tokensOf()).toContain("invalid");
  await control().pressSequentially("x");
  await leave();
  await expect.poll(async () => (await read()).invalid).toBeNull();
  expect((await errorOf()).hidden).toBe(true);
});

test("TEXT-FIELD-004 pattern mismatch is reported at commit in native mode", async () => {
  await mountTF(inUiForm(tf({ attrs: 'pattern="[a-z]+"' })));
  await ready();
  await control().pressSequentially("A1");
  expect((await read()).invalid).toBeNull();
  await leave();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect(await host().evaluate((el) => el.validation().validationDetails.patternMismatch)).toBe(true);
  expect((await errorOf()).hidden).toBe(false);
});

for (const mode of ["uncontrolled", "controlled"]) {
  test(`TEXT-FIELD-004 minlength is reported after a user edit (${mode})`, async () => {
    await mountTF(inUiForm(tf({ attrs: 'minlength="4"' })), mode === "controlled" ? { all: { policy: "accept", options: { value: "" } } } : {});
    await ready();
    await control().pressSequentially("ab");
    await leave();
    await expect.poll(async () => (await read()).invalid).toBe("true");
    expect(await host().evaluate((el) => el.validation().validationDetails.tooShort)).toBe(true);
    expect((await read()).tooShort).toBe(true);
    if (mode === "controlled") {
      // Assigning the same string through options writes nothing, so the native flag survives (F-5).
      await mergeOptions({ value: "ab" });
      expect((await read()).tooShort).toBe(true);
    }
    // A script assignment of an equal string clears the user-edit flag natively (F-5, recorded).
    await control().evaluate((el) => {
      const same = String(el.value);
      el.value = same;
    });
    expect((await read()).tooShort).toBe(false);
  });
}

test("TEXT-FIELD-004 maxlength is enforced natively and a programmatic longer value is not flagged", async () => {
  await mountTF(inUiForm(tf({ attrs: 'maxlength="3"' })), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await control().pressSequentially("abcde");
  expect(await requests()).toEqual(["request:input:a", "request:input:ab", "request:input:abc"]);
  await leave();
  expect((await read()).invalid).toBeNull();
  await mergeOptions({ value: "abcdefg" });
  const state = await read();
  expect(state.value).toBe("abcdefg");
  expect(await control().evaluate((el) => el.validity.tooLong)).toBe(false);
  expect(await tokensOf()).not.toContain("invalid");
});

test("TEXT-FIELD-004 email type mismatch is reported at commit", async () => {
  await mountTF(inUiForm(tf({ type: "email" })));
  await ready();
  await control().pressSequentially("nope");
  await leave();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect(await host().evaluate((el) => el.validation().validationDetails.typeMismatch)).toBe(true);
});

test("TEXT-FIELD-004 a synchronous validate result becomes the displayed messages in native mode", async () => {
  await mountTF(inUiForm(tf()), { all: { options: { validate: "two" } } });
  await ready();
  await recordSubmits();
  await control().pressSequentially("abcdef");
  expect((await read()).customError).toBe(true);
  expect((await read()).invalid).toBeNull();
  await activate("Save");
  expect(await submits()).toEqual([]);
  await expect.poll(async () => (await errorOf()).text).toBe("First problem. Second problem.");
  expect((await read()).invalid).toBe("true");
  await setOptions({ validate: undefined });
  await mergeOptions({ validate: undefined });
  // A single string message.
  await host().evaluate((el) => {
    el.options = { validate: () => "Only one." };
  });
  await control().fill("zzzzzz");
  await leave();
  await expect.poll(async () => (await errorOf()).text).toBe("Only one.");
});

test("TEXT-FIELD-004 aria mode shows validate messages live and ignores native constraints", async () => {
  await mountTF(inUiForm(tf({ attrs: 'required pattern="[a-z]+"' }), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { validate: "nox" } } });
  await ready();
  await recordSubmits();
  await control().pressSequentially("x");
  // Live: no blur needed.
  expect((await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("No x allowed.");
  expect((await read()).customError).toBe(false);
  await control().fill("");
  expect((await read()).invalid).toBeNull();
  // Native `required` (empty) and `pattern` (A) neither show nor block.
  await activate("Save");
  expect((await submits()).length).toBe(1);
  expect((await read()).invalid).toBeNull();
  await control().fill("A");
  await leave();
  await activate("Save");
  expect((await submits()).length).toBe(2);
  expect((await read()).invalid).toBeNull();
  expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(true);
});

test("TEXT-FIELD-004 validation behaviour precedence is option, attribute, form, native", async () => {
  await mountTF(inUiForm(tf(), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { validate: "nox" } } });
  await ready();
  const live = async () => {
    await control().fill("");
    await control().fill("x");
    const shown = (await read()).invalid === "true";
    await control().fill("");
    return shown;
  };
  expect(await live()).toBe(true); // form aria
  await host().evaluate((el) => el.setAttribute("data-ui-validation-behavior", "native"));
  await expect.poll(live).toBe(false); // attribute beats form
  await mergeOptions({ validationBehavior: "aria" });
  await expect.poll(live).toBe(true); // option beats attribute
  await mergeOptions({ validationBehavior: undefined });
  await expect.poll(live).toBe(false); // attribute again
  await host().evaluate((el) => el.removeAttribute("data-ui-validation-behavior"));
  await expect.poll(live).toBe(true); // form aria
  await page().locator("ui-form").evaluate((el) => el.setAttribute("validation-behavior", "native"));
  await expect.poll(live).toBe(false); // form native
});

test("TEXT-FIELD-004 a controlled invalid shows invalid without a message and false hides other errors", async () => {
  await mountTF(inUiForm(tf()), { all: { options: { invalid: true } }, form: { validationErrors: { q: "Server says no." } } });
  await ready();
  expect((await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("");
  expect((await errorOf()).hidden).toBe(true);
  expect(await tokensOf()).toContain("invalid");
  await setOptions({ invalid: false });
  await expect.poll(async () => (await read()).invalid).toBeNull();
  expect(await tokensOf()).not.toContain("invalid");
  expect((await errorOf()).hidden).toBe(true);
});

test("TEXT-FIELD-004 description and error stay independently associated", async () => {
  await mountTF(
    inUiForm(`<span id="host-x">Host hint</span>${tf({ attrs: 'aria-describedby="host-x" required', description: "Pick a name." })}`),
  );
  await ready();
  const before = (await read()).describedby;
  expect(before).toBe("host-x q-help");
  await activate("Save");
  const errorId = (await errorOf()).id;
  expect(errorId).not.toBe("");
  expect((await read()).describedby).toBe(`host-x q-help ${errorId}`);
  await control().pressSequentially("ok");
  await leave();
  await expect.poll(async () => (await read()).describedby).toBe("host-x q-help");
  await expect(control()).toHaveAccessibleDescription("Host hint Pick a name.");
});

test("TEXT-FIELD-004 validate never sees a refused proposal", async () => {
  await mountTF(tf(), { all: { policy: "refuse", options: { validate: "record" } } });
  await ready();
  await control().pressSequentially("ab");
  expect((await requests()).length).toBeGreaterThan(0);
  const seen = await seenBy();
  expect(seen.every((value) => value === "")).toBe(true);
  expect(seen.length).toBeGreaterThan(0);
});

test("TEXT-FIELD-004 a read-only required field is not blocked or invalid", async () => {
  await mountTF(inUiForm(tf({ attrs: "required readonly" })));
  await ready();
  await recordSubmits();
  await activate("Save");
  expect((await submits()).length).toBe(1);
  expect((await read()).invalid).toBeNull();
  expect(await tokensOf()).not.toContain("invalid");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-005 controlled change during editing
// ---------------------------------------------------------------------------

/** Mount a controlled field holding `value`, put the caret at `caret`. */
async function controlled(policy, value = "abcd", caret = 2, extra = "") {
  await mountTF(inForm(tf({ attrs: extra })), { all: { policy, options: { value } } });
  await ready();
  await control().focus();
  await control().evaluate((el, caret) => el.setSelectionRange(caret, caret), caret);
}

for (const policy of ["refuse", "ignore"]) {
  test(`TEXT-FIELD-005 ${policy === "refuse" ? "a refused controlled keystroke reverts the control and keeps the caret" : "an ignored controlled request reverts the control"}`, async () => {
    await controlled(policy);
    await control().pressSequentially("X");
    expect(await requests()).toEqual(["request:input:abXcd"]);
    const state = await read();
    expect(state.value).toBe("abcd");
    expect([state.start, state.end]).toEqual([2, 2]);
    expect(await changes()).toEqual([]);
    expect(await formData()).toEqual([["q", "abcd"]]);
    // F-1: no native change event follows a reverted edit.
    await leave();
    expect((await logOf()).includes("native-change")).toBe(false);
  });
}

test("TEXT-FIELD-005 a synchronously accepted request converges without a write", async () => {
  await controlled("accept");
  await countWrites();
  await control().pressSequentially("X");
  expect(await requests()).toEqual(["request:input:abXcd"]);
  expect(await writes()).toEqual([]);
  expect((await read()).value).toBe("abXcd");
  expect(await host().evaluate((el) => el.value)).toBe("abXcd");
  expect(await formData()).toEqual([["q", "abXcd"]]);
});

test("TEXT-FIELD-005 a transformed acceptance keeps the caret distance from the end", async () => {
  await controlled("transform");
  await control().pressSequentially("x");
  const state = await read();
  expect(state.value).toBe("ABXCD".replace("X", "X"));
  expect([state.start, state.end]).toEqual([3, 3]);
});

test("TEXT-FIELD-005 a synchronous host update during the request supersedes the proposal", async () => {
  await controlled("supersede");
  await control().pressSequentially("X");
  expect(await requests()).toEqual(["request:input:abXcd"]);
  expect((await read()).value).toBe("host");
  expect(await host().evaluate((el) => el.value)).toBe("host");
});

test("TEXT-FIELD-005 a late acceptance restores the proposal and a newer keystroke invalidates it", async () => {
  await controlled("late");
  await control().pressSequentially("x");
  await expect.poll(async () => (await read()).value).toBe("abxcd");
  const state = await read();
  expect([state.start, state.end]).toEqual([3, 3]);
  expect(await requests()).toEqual(["request:input:abxcd"]);
  // Newer keystroke between the proposal and its acceptance: the older acceptance restores no caret.
  await mergeOptions({ value: "abcd" });
  await control().evaluate((el) => el.setSelectionRange(2, 2));
  await setPolicy("late-keep");
  await control().pressSequentially("x");
  await control().pressSequentially("y");
  expect((await read()).value).toBe("abcd");
  const lates = await host().evaluate((el) => el.__lates.slice());
  expect(lates).toEqual(["abxcd", "abycd"]);
  await mergeOptions({ value: lates[0] });
  const stale = await read();
  expect(stale.value).toBe("abxcd");
  expect([stale.start, stale.end]).toEqual([5, 5]);
});

test("TEXT-FIELD-005 repeated refusals leave one request each and no drift", async () => {
  await controlled("refuse", "abcd", 4);
  for (const key of ["x", "y", "z"]) {
    await control().pressSequentially(key);
    const state = await read();
    expect(state.value).toBe("abcd");
    expect(state.focused).toBe(true);
  }
  expect(await requests()).toEqual(["request:input:abcdx", "request:input:abcdy", "request:input:abcdz"]);
});

test("TEXT-FIELD-005 native change adds no request and controlled mode emits no change event", async () => {
  await controlled("accept", "", 0);
  await control().pressSequentially("ab");
  await leave();
  await control().focus();
  await leave();
  expect(await requests()).toEqual(["request:input:a", "request:input:ab"]);
  expect((await logOf()).filter((e) => e === "native-change").length).toBe(1);
  expect(await changes()).toEqual([]);
});

test("TEXT-FIELD-005 assigning the committed string again writes nothing", async () => {
  await controlled("accept");
  await countWrites();
  await clearLog();
  await mergeOptions({ value: "abcd" });
  await mergeOptions({ value: "abcd", disabled: false });
  expect(await writes()).toEqual([]);
  expect(await logOf()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-006 placeholder, emptiness and zero-like text
// ---------------------------------------------------------------------------

for (const tag of ["input", "textarea"]) {
  test(`TEXT-FIELD-006 ${tag} placeholder is not a value and does not change emptiness`, async () => {
    await mountTF(inForm(tf({ tag, attrs: 'placeholder="Search here"' })));
    await ready();
    expect(await tokensOf()).toContain("empty");
    expect(await control().evaluate((el) => el.matches(":placeholder-shown"))).toBe(true);
    expect(await control().getAttribute("placeholder")).toBe("Search here");
    expect(await formData()).toEqual([["q", ""]]);
    expect((await read()).value).toBe("");
    await control().pressSequentially("a");
    expect(await tokensOf()).not.toContain("empty");
    expect(await control().evaluate((el) => el.matches(":placeholder-shown"))).toBe(false);
  });
}

test("TEXT-FIELD-006 a value equal to the placeholder is not empty", async () => {
  await mountTF(tf({ attrs: 'placeholder="Search"', value: "Search" }));
  await ready();
  expect(await tokensOf()).not.toContain("empty");
});

for (const [name, value] of [["0", "0"], ["a space", " "]]) {
  test(`TEXT-FIELD-006 ${name} is not empty`, async () => {
    await mountTF(tf({ value }));
    await ready();
    expect(await tokensOf()).not.toContain("empty");
    await control().fill("");
    await expect.poll(() => tokensOf()).toContain("empty");
  });
}

test("TEXT-FIELD-006 clearing the value returns to empty", async () => {
  await mountTF(tf({ value: "abc" }), { all: { policy: "accept", options: { value: "abc" } } });
  await ready();
  await control().fill("");
  await expect.poll(() => tokensOf()).toContain("empty");
  await mergeOptions({ value: "z" });
  await expect.poll(() => tokensOf()).not.toContain("empty");
  await mergeOptions({ value: "" });
  await expect.poll(() => tokensOf()).toContain("empty");
});

test("TEXT-FIELD-006 changing the placeholder changes nothing but the placeholder", async () => {
  await mountTF(tf({ attrs: 'placeholder="One"' }));
  await ready();
  await clearLog();
  const before = await tokensOf();
  await control().evaluate((el) => el.setAttribute("placeholder", "Two"));
  await page().evaluate(() => Promise.resolve());
  expect(await tokensOf()).toEqual(before);
  expect(await logOf()).toEqual([]);
  expect((await read()).value).toBe("");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-007 dirty, touched and the invalid/result distinction
// ---------------------------------------------------------------------------

test("TEXT-FIELD-007 dirty follows the baseline and clears on reverting", async () => {
  await mountTF(tf({ value: "a" }));
  await ready();
  expect(await tokensOf()).not.toContain("dirty");
  await control().fill("b");
  expect(await tokensOf()).toContain("dirty");
  await control().fill("a");
  expect(await tokensOf()).not.toContain("dirty");
});

test("TEXT-FIELD-007 touched needs an edit and then a blur", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await leave();
  expect(await tokensOf()).not.toContain("touched");
  await control().pressSequentially("a");
  expect(await tokensOf()).not.toContain("touched");
  await leave();
  expect(await tokensOf()).toContain("touched");
});

test("TEXT-FIELD-007 a refused edit then blur marks touched but not dirty", async () => {
  await mountTF(tf(), { all: { policy: "refuse" } });
  await ready();
  await control().pressSequentially("a");
  await leave();
  const tokens = await tokensOf();
  expect(tokens).toContain("touched");
  expect(tokens).not.toContain("dirty");
});

test("TEXT-FIELD-007 host replacements recompute dirty and keep touched", async () => {
  await mountTF(tf({ id: "c", name: "c", label: "Controlled" }) + tf({ id: "u", name: "u", label: "Uncontrolled" }), {
    per: { c: { policy: "accept", options: { value: "" } } },
  });
  await ready("c");
  await ready("u");
  await control("c").pressSequentially("a");
  await leave();
  expect(await tokensOf("c")).toContain("touched");
  await mergeOptions({ value: "" }, "c");
  expect(await tokensOf("c")).not.toContain("dirty");
  expect(await tokensOf("c")).toContain("touched");
  await mergeOptions({ value: "zz" }, "c");
  expect(await tokensOf("c")).toContain("dirty");
  // Uncontrolled: a script assignment is adopted by refresh().
  await control("u").evaluate((el) => {
    el.value = "script";
  });
  await host("u").evaluate((el) => el.refresh());
  expect(await tokensOf("u")).toContain("dirty");
  expect(await tokensOf("u")).not.toContain("empty");
  expect(await host("u").evaluate((el) => el.value)).toBe("script");
});

test("TEXT-FIELD-007 form reset clears dirty, touched and the display", async () => {
  await mountTF(inUiForm(tf({ attrs: "required" })));
  await ready();
  await control().pressSequentially("abc");
  await leave();
  expect(await tokensOf()).toEqual(expect.arrayContaining(["dirty", "touched"]));
  await control().fill("");
  await leave();
  expect(await tokensOf()).toEqual(expect.arrayContaining(["invalid", "touched"]));
  await activate("Reset");
  await expect.poll(() => tokensOf()).not.toContain("touched");
  expect(await tokensOf()).not.toContain("dirty");
  expect(await tokensOf()).not.toContain("invalid");
  expect((await read()).value).toBe("");
  expect((await read()).invalid).toBeNull();
});

test("TEXT-FIELD-007 invalid never implies activity or result", async () => {
  await mountTF(inUiForm(tf()), { all: { options: { validate: "one" } }, form: { validationErrors: { q: "Server says no." } } });
  await ready();
  expect(await tokensOf()).toContain("invalid");
  await control().pressSequentially("x");
  await leave();
  for (const selector of ["#q-host", "#q", "#f", "#uf"]) {
    expect(await page().locator(selector).evaluate((el) => [el.hasAttribute("data-ui-activity"), el.hasAttribute("data-ui-result")])).toEqual([false, false]);
  }
});

// ---------------------------------------------------------------------------
// Direct attachment helpers
// ---------------------------------------------------------------------------

/**
 * Attach `attachTextField` to #d-root (or `config.root`) with logging callbacks.
 * `config.callbacks.request` selects what the request callback does:
 * refuse (return false), undefined, true, accept (controlled: assign the value),
 * supersede, throw, destroy, update, refresh, write.
 */
const attachDirect = (config = {}) =>
  page().evaluate(
    async ({ url, config }) => {
      const { attachTextField } = await import(url);
      const root = document.getElementById(config.root ?? "d-root");
      root.__log = [];
      root.__reqs = [];
      root.__opts = { ...(config.options ?? {}) };
      const callbacks = config.callbacks ?? {};
      // `root.__cb` lets a case change what the callbacks do after attachment.
      const cb = new Proxy({}, { get: (_target, key) => (root.__cb ?? callbacks)[key] });
      const validators = { one: () => "Not valid.", nox: (v) => (v.includes("x") ? "No x allowed." : true) };
      if (typeof root.__opts.validate === "string") root.__opts.validate = validators[root.__opts.validate];
      root.__opts.onValueRequest = (r) => {
        root.__log.push(`request:${r.reason}:${r.value}`);
        root.__reqs.push({ ...r, originalEvent: r.originalEvent?.type ?? null });
        const handle = root.__handle;
        switch (cb.request) {
          case "refuse": return false;
          case "true": return true;
          case "accept": root.__opts = { ...root.__opts, value: r.value }; handle.update(root.__opts); return undefined;
          case "supersede": root.__opts = { ...root.__opts, value: "host" }; handle.update(root.__opts); return undefined;
          case "throw": throw new Error("host request failure");
          case "destroy": handle.destroy(); return undefined;
          case "update": root.__opts = { ...root.__opts, disabled: true }; handle.update(root.__opts); return undefined;
          case "refresh": handle.refresh(); handle.propose("zzz"); return undefined;
          case "write": root.querySelector("input,textarea").value = "written"; return undefined;
          default: return undefined;
        }
      };
      root.__opts.onValueChange = (c) => {
        root.__log.push(`value-change:${c.reason}:${c.value}`);
        if (cb.change === "throw") throw new Error("host change failure");
      };
      root.__handle = attachTextField(root, root.__opts);
    },
    { url: BEHAVIOUR, config },
  );
const directLog = (root = "d-root") => page().locator(`#${root}`).evaluate((el) => el.__log.slice());
const directReqs = (root = "d-root") => page().locator(`#${root}`).evaluate((el) => el.__reqs.slice());
const directDestroy = (root = "d-root") =>
  page().locator(`#${root}`).evaluate((el) => {
    el.__handle?.destroy();
  });
/** Run `body` and always destroy the direct handle afterwards (direct attachments do not detach with the node). */
async function withDirect(config, body, root = "d-root") {
  await attachDirect({ ...config, root });
  try {
    await body();
  } finally {
    await directDestroy(root);
  }
}
const D = () => page().locator("#d");
const dRead = () => read("d");

// ---------------------------------------------------------------------------
// TEXT-FIELD-008 form association, submission and autofill
// ---------------------------------------------------------------------------

test("TEXT-FIELD-008 FormData contains the committed strings and respects disabled, read-only and unnamed", async () => {
  const fields =
    tf({ id: "a", name: "a", value: "x" }) +
    tf({ id: "e", name: "e" }) +
    tf({ id: "d", name: "d", value: "gone", attrs: "disabled" }) +
    tf({ id: "r", name: "r", value: "keep", attrs: "readonly" }) +
    tf({ id: "u", name: "", value: "nameless" }) +
    tf({ id: "t", name: "t", tag: "textarea", value: "l1\nl2" });
  await mountTF(inForm(fields));
  await ready("a");
  const enhanced = await formData();
  expect(enhanced).toEqual([["a", "x"], ["e", ""], ["r", "keep"], ["t", "l1\nl2"]]);
  await mountTF(inForm(fields.replaceAll("ui-text-field", "div")));
  expect(await formData()).toEqual(enhanced);
});

test("TEXT-FIELD-008 a control associated by the form attribute joins that form", async () => {
  await mountTF(
    inUiForm("", { buttons: BUTTONS }) + tf({ name: "ext", attrs: 'form="f"', value: "start" }),
    { form: { validationErrors: { ext: "Bad external." } } },
  );
  await ready();
  expect(await formData()).toEqual([["ext", "start"]]);
  // The associated form's server error reaches the field.
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("Bad external.");
  await control().fill("changed");
  await activate("Reset");
  await expect.poll(() => changes()).toEqual([`value-change:${typed()}:changed`, "value-change:reset:start"]);
  expect((await read()).value).toBe("start");
});

test("TEXT-FIELD-008 pressing Enter in the field submits once with the default button", async () => {
  await mountTF(inForm(tf()), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await recordSubmits();
  await control().pressSequentially("abc");
  await control().press("Enter");
  const sent = await submits();
  expect(sent.length).toBe(1);
  expect(sent[0].submitter).toBe("intent");
  expect(sent[0].data).toEqual([["q", "abc"], ["intent", "save"]]);
});

test("TEXT-FIELD-008 Enter in a textarea does not submit", async () => {
  await mountTF(inForm(tf({ tag: "textarea" })));
  await ready();
  await recordSubmits();
  await control().pressSequentially("a");
  await control().press("Enter");
  expect(await submits()).toEqual([]);
  expect((await read()).value).toBe("a\n");
});

test("TEXT-FIELD-008 an autofill-style value is treated as one ordinary edit", async () => {
  await mountTF(inForm(tf()), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  // Simulation: autofill assigns a value and fires untrusted input and change events with no beforeinput.
  await control().evaluate((el) => {
    el.value = "filled@example.com";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(await requests()).toEqual(["request:input:filled@example.com"]);
  const detail = (await detailsOf()).find((d) => d.name === "ui-value-request").detail;
  expect("inputType" in detail).toBe(false);
  expect((await read()).value).toBe("filled@example.com");
  expect(await tokensOf()).not.toContain("empty");
  expect(await formData()).toEqual([["q", "filled@example.com"]]);
});

test("TEXT-FIELD-008 re-associating the control re-binds the reset observation", async () => {
  await mountTF(
    `<form id="f"><button type="reset">ResetF</button></form><form id="g"><button type="reset">ResetG</button></form>${tf({ attrs: 'form="f"' })}`,
  );
  await ready();
  await control().fill("typed");
  await control().evaluate((el) => el.setAttribute("form", "g"));
  await host().evaluate((el) => el.refresh());
  await activate("ResetF");
  await afterTask();
  await afterTask();
  expect((await read()).value).toBe("typed");
  expect(await changes()).toEqual([`value-change:${typed()}:typed`]);
  await activate("ResetG");
  await expect.poll(() => changes()).toEqual([`value-change:${typed()}:typed`, "value-change:reset:"]);
  expect((await read()).value).toBe("");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-009 initialisation, readiness and upgrade
// ---------------------------------------------------------------------------

test("TEXT-FIELD-009 complete markup initialises with names, relationships and readiness", async () => {
  await mountTF(tf({ description: "Choose a public name.", attrs: 'autocomplete="username"' }));
  await ready();
  await expect(page().getByLabel("Query")).toHaveCount(1);
  await expect(control()).toHaveAccessibleDescription("Choose a public name.");
  const attributes = await page().evaluate(() => {
    const names = (id) => document.getElementById(id).getAttributeNames().sort();
    const hostEl = document.getElementById("q-host");
    return {
      host: names("q-host"),
      input: names("q"),
      description: names("q-help"),
      error: hostEl.querySelector('[data-ui-part="error"]').getAttributeNames().sort(),
      styled: document.querySelectorAll("[style]").length,
    };
  });
  expect(attributes.host).toEqual(["data-ui-ready", "data-ui-root", "data-ui-state", "id"]);
  expect(attributes.input).toEqual(["aria-describedby", "autocomplete", "data-ui-part", "id", "name", "type"]);
  expect(attributes.description).toEqual(["data-ui-part", "id"]);
  expect(attributes.error).toEqual(["data-ui-part", "hidden", "id"]);
  expect(attributes.styled).toBe(0);
  expect(await host().getAttribute("data-ui-root")).toBe("text-field");
  expect((await read()).invalid).toBeNull();
  expect(await logOf()).toEqual([]);
});

test("TEXT-FIELD-009 options assigned before upgrade are recovered", async () => {
  await suite.mount(
    '<ui-tf-upgrade id="q-host"><label data-ui-part="label" for="q">Query</label><input id="q" name="q" data-ui-part="input"><span data-ui-part="error" hidden></span></ui-tf-upgrade>',
    (fixture) =>
      fixture.evaluate((root) => {
        root.querySelector("ui-tf-upgrade").options = { value: "seed", validate: (v) => (v === "seed" ? "Seed is invalid." : true) };
      }),
  );
  await page().evaluate(async (url) => {
    const { UiTextFieldElement } = await import(url);
    customElements.define("ui-tf-upgrade", class extends UiTextFieldElement {});
  }, new URL("/build/elements/text-field.js", page().url()).href);
  await ready();
  expect((await read()).value).toBe("seed");
  expect(await host().evaluate((el) => el.value)).toBe("seed");
  // Controlled: typing is reverted unless the host answers (it does not).
  await control().pressSequentially("a");
  expect((await read()).value).toBe("seed");
});

test("TEXT-FIELD-009 an explicit option beats the attribute and a later attribute change applies", async () => {
  await mountTF(tf({ host: 'default-value="a"' }), { all: { options: { defaultValue: "b" } } });
  await ready();
  expect((await read()).value).toBe("b");
  await host().evaluate((el) => el.setAttribute("default-value", "c"));
  await expect.poll(async () => (await read()).value).toBe("c");
  expect(await host().evaluate((el) => el.value)).toBe("c");
  expect(await logOf()).toEqual([]);
});

test("TEXT-FIELD-009 readiness waits for the input part", async () => {
  await mountTF('<ui-text-field id="q-host"><label data-ui-part="label" for="q">Query</label></ui-text-field>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => {
    const input = document.createElement("input");
    input.id = "q";
    input.name = "q";
    input.setAttribute("data-ui-part", "input");
    el.append(input);
  });
  await ready();
});

test("TEXT-FIELD-009 registration is idempotent and a conflicting definition fails", async () => {
  const result = await page().evaluate(async (url) => {
    const first = await import(url);
    const second = await import(url);
    let threw = null;
    try {
      customElements.define("ui-text-field", class extends HTMLElement {});
    } catch (error) {
      threw = error.name;
    }
    return { same: first.UiTextFieldElement === second.UiTextFieldElement, registered: customElements.get("ui-text-field") === first.UiTextFieldElement, threw };
  }, new URL("/build/elements/text-field.js", page().url()).href);
  expect(result).toEqual({ same: true, registered: true, threw: "NotSupportedError" });
});

test("TEXT-FIELD-009 nothing relies on a stylesheet", async () => {
  await mountTF(inForm(tf({ description: "Help" })));
  await ready();
  await control().pressSequentially("abc");
  await leave();
  const found = await page().evaluate(() => ({
    sheets: document.querySelectorAll('style, link[rel~="stylesheet"]').length,
    adopted: document.adoptedStyleSheets.length,
    styled: document.querySelectorAll("[style]").length,
  }));
  expect(found).toEqual({ sheets: 0, adopted: 0, styled: 0 });
});

test("TEXT-FIELD-009 a controlled value is applied at first attach without a request", async () => {
  await mountTF(tf(), { all: { options: { value: "seed" } } });
  await ready();
  expect((await read()).value).toBe("seed");
  expect(await tokensOf()).not.toContain("empty");
  expect(await tokensOf()).toContain("dirty");
  expect(await requests()).toEqual([]);
  expect(await changes()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-010 options replacement and part replacement
// ---------------------------------------------------------------------------

test("TEXT-FIELD-010 replacing the options snapshot removes everything the old one set", async () => {
  await mountTF(inUiForm(tf()), { form: { validationErrors: undefined } });
  await ready();
  await setOptions({ disabled: true, readOnly: true, required: true, validate: undefined, invalid: true, defaultValue: "dflt", validationBehavior: "aria" });
  const set = await read();
  expect(set.disabled).toBe(true);
  expect(set.readOnly).toBe(true);
  expect(set.required).toBeNull();
  expect(set.ariaRequired).toBe("true");
  expect(set.invalid).toBe("true");
  expect(set.value).toBe("dflt");
  await setOptions({});
  const gone = await read();
  expect(gone.disabled).toBe(false);
  expect(gone.readOnly).toBe(false);
  expect(gone.required).toBeNull();
  expect(gone.ariaRequired).toBeNull();
  expect(gone.invalid).toBeNull();
  expect(await control().evaluate((el) => el.defaultValue)).toBe("");
  expect(await tokensOf()).not.toContain("invalid");
});

test("TEXT-FIELD-010 replaced callbacks no longer run", async () => {
  await suite.mount(dir());
  await withDirect({ callbacks: { request: "true" } }, async () => {
    await D().pressSequentially("a");
    expect(await directLog()).toEqual(["request:input:a", "value-change:input:a"]);
    await page().locator("#d-root").evaluate((el) => {
      el.__second = [];
      el.__handle.update({ onValueRequest: (r) => void el.__second.push(r.value) });
    });
    await D().pressSequentially("b");
    expect(await directLog()).toEqual(["request:input:a", "value-change:input:a"]);
    expect(await page().locator("#d-root").evaluate((el) => el.__second)).toEqual(["ab"]);
  });
});

test("TEXT-FIELD-010 replaced child parts are re-projected on refresh", async () => {
  await mountTF(inUiForm(tf({ description: "Old help" })), { all: { options: { validate: "one" } } });
  await ready();
  await control().fill("zz");
  await leave();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  const oldIds = await page().evaluate(() => ({ help: "q-help", error: document.querySelector('#q-host [data-ui-part="error"]').id }));
  await host().evaluate((el) => {
    const label = el.querySelector('[data-ui-part="label"]');
    label.replaceWith(Object.assign(document.createElement("label"), { id: "new-label", htmlFor: "q", textContent: "Renamed" }));
    el.querySelector('[data-ui-part="label"]')?.remove();
    document.getElementById("q-help").replaceWith(Object.assign(document.createElement("span"), { id: "new-help", textContent: "New help" }));
    const error = el.querySelector('[data-ui-part="error"]');
    error.replaceWith(Object.assign(document.createElement("span"), { id: "new-error", hidden: true }));
    for (const [id, name] of [["new-label", "label"], ["new-help", "description"], ["new-error", "error"]]) document.getElementById(id).setAttribute("data-ui-part", name);
    el.refresh();
  });
  await expect.poll(async () => (await read()).describedby).toBe("new-help new-error");
  expect(await page().evaluate((ids) => [document.getElementById(ids.help), document.getElementById(ids.error)], oldIds)).toEqual([null, null]);
  expect((await read()).invalid).toBe("true");
  await expect(page().getByLabel("Renamed")).toHaveCount(1);
});

test("TEXT-FIELD-010 replacing the input part reattaches onto the new control", async () => {
  await mountTF(tf(), { all: { policy: "none", options: { required: true } } });
  await ready();
  await expect(control()).toHaveAttribute("required", "");
  await control().evaluate((old) => {
    window.__oldControl = old;
    const next = document.createElement("input");
    next.id = "q2";
    next.name = "q";
    next.setAttribute("data-ui-part", "input");
    old.replaceWith(next);
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__oldControl).catch(() => undefined));
  await expect(control("q2")).toHaveAttribute("required", "");
  expect(await page().evaluate(() => window.__oldControl.hasAttribute("required"))).toBe(false);
  await clearLog();
  await page().evaluate(() => window.__oldControl.dispatchEvent(new Event("input", { bubbles: true })));
  expect(await requests()).toEqual([]);
  await control("q2").pressSequentially("n");
  expect(await requests()).toEqual(["request:input:n"]);
});

test("TEXT-FIELD-010 a nested text field's parts are excluded", async () => {
  await mountTF(
    `<ui-text-field id="q-host"><label data-ui-part="label" for="q">Outer</label><input id="q" name="q" data-ui-part="input"><span data-ui-part="error" hidden></span>${tf({ id: "n", name: "n", label: "Inner" })}</ui-text-field>`,
  );
  await ready();
  await ready("n");
  await control("n").pressSequentially("inner");
  expect(await host("n").evaluate((el) => el.value)).toBe("inner");
  expect(await host().evaluate((el) => el.value)).toBe("");
  expect((await read()).value).toBe("");
  const ids = await page().evaluate(() => [...document.querySelectorAll('[data-ui-part="error"]')].map((el) => el.id));
  expect(new Set(ids).size).toBe(ids.length);
});

test("TEXT-FIELD-010 one user action makes one request after replacements", async () => {
  await mountTF(tf());
  await ready();
  for (const options of [{ required: true }, {}, { disabled: false, readOnly: false }]) await setOptions(options);
  await host().evaluate((el) => el.refresh());
  await clearLog();
  await control().pressSequentially("a");
  expect(await requests()).toEqual(["request:input:a"]);
  expect(await changes()).toEqual(["value-change:input:a"]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-011 controlled and uncontrolled channel convergence
// ---------------------------------------------------------------------------

for (const tag of ["input", "textarea"]) {
  test(`TEXT-FIELD-011 a controlled ${tag} follows refusal, acceptance and external replacement`, async () => {
    await mountTF(inForm(tf({ tag })), { all: { policy: "refuse", options: { value: "" } } });
    await ready();
    const agree = async (value) => {
      expect((await read()).value).toBe(value);
      expect(await host().evaluate((el) => el.value)).toBe(value);
      expect(await formData()).toEqual([["q", value]]);
      expect((await tokensOf()).includes("empty")).toBe(value === "");
    };
    await control().pressSequentially("a");
    await agree("");
    await setPolicy("accept");
    await control().pressSequentially("b");
    await agree("b");
    const before = await requests();
    await mergeOptions({ value: "external" });
    await agree("external");
    expect(await requests()).toEqual(before);
    expect(await changes()).toEqual([]);
  });
}

test("TEXT-FIELD-011 an uncontrolled field follows refusal, acceptance and a refreshed script assignment", async () => {
  await mountTF(inForm(tf()), { all: { policy: "refuse" } });
  await ready();
  await control().pressSequentially("a");
  expect((await read()).value).toBe("");
  await setPolicy("none");
  await control().pressSequentially("b");
  expect((await read()).value).toBe("b");
  expect(await changes()).toEqual(["value-change:input:b"]);
  await control().evaluate((el) => {
    el.value = "script";
  });
  await host().evaluate((el) => el.refresh());
  expect(await host().evaluate((el) => el.value)).toBe("script");
  expect(await formData()).toEqual([["q", "script"]]);
  expect(await changes()).toEqual(["value-change:input:b"]);
  await mergeOptions({ disabled: false });
  expect(await changes()).toEqual(["value-change:input:b"]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-012 lifecycle and races
// ---------------------------------------------------------------------------

/** Remove the element from the fixture and put it back. */
const moveOut = (id = "q") =>
  host(id).evaluate((el) => {
    window.__moved = el;
    el.remove();
  });
const moveBack = () =>
  page().evaluate(() => {
    document.getElementById("fixture").append(window.__moved);
    delete window.__moved;
  });

test("TEXT-FIELD-012 a composition in progress at disconnect does not leak into the reconnected instance", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await synth("q", [["start"], ["input", "ab", true]]);
  expect(await composing()).toBe(true);
  await moveOut();
  await moveBack();
  await ready();
  expect(await composing()).toBe(false);
  await clearLog();
  // A stray end for the abandoned composition: the control's string equals the committed one, so no request.
  await synth("q", [["end", "ab"]]);
  expect(await requests()).toEqual([]);
  await control().focus();
  await control().evaluate((el) => el.setSelectionRange(2, 2));
  await control().pressSequentially("c");
  expect(await requests()).toEqual(["request:input:abc"]);
});

test("TEXT-FIELD-012 a late acceptance after disconnect is dropped", async () => {
  await mountTF(tf(), { all: { policy: "late-keep", options: { value: "abcd" } } });
  await ready();
  await control().focus();
  await control().evaluate((el) => el.setSelectionRange(2, 2));
  await control().pressSequentially("x");
  const lates = await host().evaluate((el) => el.__lates.slice());
  expect(lates).toEqual(["abxcd"]);
  await moveOut();
  const before = await lateCallbacks(page());
  await page().evaluate((value) => {
    window.__moved.options = { ...window.__moved.options, value };
  }, lates[0]);
  expect(await page().evaluate(() => window.__moved.querySelector("input").value)).toBe("abcd");
  expect(await lateCallbacks(page())).toBe(before);
  await moveBack();
  await ready();
  expect((await read()).value).toBe("abxcd");
  expect(await requests()).toEqual(["request:input:abxcd"]);
});

test("TEXT-FIELD-012 a pending reset sample is cancelled on disconnect", async () => {
  await mountTF(inForm(tf({ value: "x" })));
  await ready();
  await control().fill("typed");
  const before = await lateCallbacks(page());
  await page().evaluate(() => {
    document.getElementById("f").reset();
    document.getElementById("fixture").innerHTML = "";
  });
  await afterTask();
  await afterTask();
  expect(await lateCallbacks(page())).toBe(before);
  expect((await readResources(page())).totals.timers).toBe(0);
});

test("TEXT-FIELD-012 reconnecting rebinds once and keeps the semantic value", async () => {
  await mountTF(
    tf({ id: "u", name: "u", label: "Uncontrolled" }) + tf({ id: "c", name: "c", label: "Controlled" }),
    { per: { c: { policy: "accept", options: { value: "ctl" } } } },
  );
  await ready("u");
  await ready("c");
  await control("u").fill("typed");
  const before = (await readResources(page())).totals;
  await moveOut("u");
  await moveBack();
  await ready("u");
  await moveOut("c");
  await moveBack();
  await ready("c");
  expect((await read("u")).value).toBe("typed");
  expect(await tokensOf("u")).toContain("dirty");
  expect((await read("c")).value).toBe("ctl");
  expect((await readResources(page())).totals).toEqual(before);
});

test("TEXT-FIELD-012 a replacement instance is unaffected by the previous one", async () => {
  await mountTF(tf(), { all: { policy: "accept", options: { value: "old" } } });
  await ready();
  await page().evaluate(() => {
    window.__previous = { host: document.getElementById("q-host"), control: document.getElementById("q") };
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__previous).catch(() => undefined));
  await mountTF(tf(), { all: { options: { value: "new" } } });
  await ready();
  await clearLog();
  await page().evaluate(() => {
    const { host: oldHost, control: oldControl } = window.__previous;
    oldControl.value = "poison";
    oldControl.dispatchEvent(new Event("input", { bubbles: true }));
    oldControl.dispatchEvent(new Event("change", { bubbles: true }));
    oldHost.options = { value: "poisoned" };
    oldHost.propose("poison");
    oldHost.refresh();
  });
  expect((await read()).value).toBe("new");
  expect(await logOf()).toEqual([]);
});

test("TEXT-FIELD-012 adopting the element releases the old document's resources", async () => {
  await mountTF(`${tf()}<iframe id="other" title="other" src="about:blank"></iframe>`);
  await ready();
  const attachments = (await readResources(page())).totals.attachments;
  expect(attachments).toBe(2); // the text field and its field
  const adopted = await page().evaluate(() => {
    const target = document.getElementById("other").contentDocument;
    const node = target.adoptNode(document.getElementById("q-host"));
    target.body.append(node);
    return node.ownerDocument === target;
  });
  expect(adopted).toBe(true);
  await expect
    .poll(() => page().evaluate(() => document.getElementById("other").contentDocument.getElementById("q-host").getAttribute("data-ui-ready")))
    .toBe("true");
  expect((await readResources(page())).totals.attachments).toBe(attachments);
  await page().evaluate(() => document.getElementById("other").contentDocument.getElementById("q-host").remove());
});

test("TEXT-FIELD-012 a clear proposed in the task after a native form reset adopts the DOM value and asks the host for nothing", async () => {
  await mountTF(inForm(tf()));
  await ready();
  await control().fill("typed");
  await clearLog();
  // The reset and the clear run in one task, before the reset is observed a task later (A-R2-2).
  await host().evaluate((el) => {
    document.getElementById("f").reset();
    el.propose("", "clear");
  });
  expect(await host().evaluate((el) => el.value)).toBe("");
  expect((await read()).value).toBe("");
  expect(await requests()).toEqual([]);
  await afterTask();
  expect(await requests()).toEqual([]);
  expect(await host().evaluate((el) => el.value)).toBe("");
});

test("TEXT-FIELD-012 options assigned while detached apply on reconnect", async () => {
  await mountTF(tf());
  await ready();
  await moveOut();
  await page().evaluate(() => {
    window.__moved.options = { value: "later", required: true };
  });
  await moveBack();
  await ready();
  expect((await read()).value).toBe("later");
  expect((await read()).required).toBe("");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-013 independence and ownership
// ---------------------------------------------------------------------------

test("TEXT-FIELD-013 two text fields stay independent", async () => {
  await mountTF(inForm(tf({ id: "a", name: "q", label: "First", description: "One" }) + tf({ id: "b", name: "q", label: "Second", description: "Two" })), {
    per: { a: { policy: "accept", options: { value: "" } }, b: { policy: "accept", options: { value: "" } } },
  });
  await ready("a");
  await ready("b");
  await control("a").pressSequentially("one");
  await control("b").pressSequentially("two");
  expect((await read("a")).value).toBe("one");
  expect((await read("b")).value).toBe("two");
  expect((await requests("a")).length).toBe(3);
  expect(await requests("b")).toEqual(["request:input:t", "request:input:tw", "request:input:two"]);
  expect((await read("b")).focused).toBe(true);
  expect(await tokensOf("a")).toContain("dirty");
  const ids = await page().evaluate(() => [...document.querySelectorAll('[data-ui-part="error"]')].map((el) => el.id));
  expect(ids.length).toBe(2);
  expect(new Set(ids).size).toBe(2);
});

test("TEXT-FIELD-013 a text field inside a form and a nested root do not capture each other's parts", async () => {
  const nested = '<div data-ui-root="other"><div data-ui-part="field"><label data-ui-part="label" for="nest">Nested</label><input id="nest" name="nest" data-ui-part="input"><span data-ui-part="error" hidden></span></div></div>';
  const native = '<div data-ui-part="field"><label data-ui-part="label" for="n">Native</label><input id="n" name="n" data-ui-part="input"><span data-ui-part="error" hidden></span></div>';
  await mountTF(inUiForm(tf() + native + nested), { form: { validationErrors: { q: "For q.", n: "For n.", nest: "For nest." } } });
  await ready();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  await expect.poll(async () => (await read("n")).invalid).toBe("true");
  expect((await read("nest")).invalid).toBeNull();
  expect(await page().locator("#uf").evaluate((el) => el.validation("q"))).toBeNull();
  expect(await page().locator("#uf").evaluate((el) => el.validation("n").isInvalid)).toBe(true);
  expect(await page().locator("#f").getAttribute("data-ui-state")).toBe("invalid");
});

const RESTORE_PARTS = dir({ description: "Help", value: "start" });

test("TEXT-FIELD-013 destroy restores every owned write that is unchanged", async () => {
  await suite.mount(RESTORE_PARTS);
  const original = await page().locator("#d-root").evaluate((el) => el.outerHTML);
  await attachDirect({ options: { disabled: true, readOnly: true, required: true, invalid: true, defaultValue: "dflt", validate: "one" } });
  const during = await page().locator("#d-root").evaluate((el) => el.outerHTML);
  expect(during).not.toBe(original);
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBe("text-field");
  await directDestroy();
  expect(await page().locator("#d-root").evaluate((el) => el.outerHTML)).toBe(original);
  expect(await D().evaluate((el) => [el.value, el.validity.customError, el.defaultValue])).toEqual(["start", false, "start"]);
});

test("TEXT-FIELD-013 destroy leaves later host writes alone", async () => {
  await suite.mount(RESTORE_PARTS);
  await attachDirect({ options: { disabled: true, readOnly: true, required: true, invalid: true, defaultValue: "dflt" } });
  await page().locator("#d-root").evaluate((root) => {
    const input = root.querySelector("input");
    input.setAttribute("disabled", "host");
    input.setAttribute("readonly", "host");
    input.setAttribute("required", "host");
    input.setAttribute("aria-invalid", "host");
    input.setAttribute("aria-describedby", "host-tokens");
    input.defaultValue = "host default";
    root.setAttribute("data-ui-state", "host");
    root.setAttribute("data-ui-root", "host");
    root.querySelector('[data-ui-part="error"]').setAttribute("data-host", "kept");
    root.__handle.destroy();
  });
  const after = await page().locator("#d-root").evaluate((root) => {
    const input = root.querySelector("input");
    return [
      input.getAttribute("disabled"), input.getAttribute("readonly"), input.getAttribute("required"), input.getAttribute("aria-invalid"),
      input.getAttribute("aria-describedby"), input.defaultValue, root.getAttribute("data-ui-state"), root.getAttribute("data-ui-root"),
      root.querySelector('[data-ui-part="error"]').getAttribute("data-host"),
    ];
  });
  expect(after).toEqual(["host", "host", "host", "host", "host-tokens", "host default", "host", "host", "kept"]);
});

test("TEXT-FIELD-013 data-ui-root reads text-field while attached and is restored on destroy", async () => {
  await mountTF(inUiForm(`<div id="w">${dir()}</div>`));
  await ready("d").catch(() => undefined);
  await attachDirect();
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBe("text-field");
  // Marking the root as a form field afterwards: ui-form skips it because its data-ui-root is not form-field.
  await page().locator("#d-root").evaluate((el) => el.setAttribute("data-ui-part", "field"));
  await afterTask();
  await afterTask();
  expect((await readResources(page())).totals.attachments).toBe(3); // ui-form, the text field, its field
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBe("text-field");
  await page().locator("#d-root").evaluate((el) => el.removeAttribute("data-ui-part"));
  await afterTask();
  await directDestroy();
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBeNull();
});

test("TEXT-FIELD-013 destroying a controlled field leaves the last accepted string", async () => {
  await suite.mount(dir());
  await withDirect({ options: { value: "first" }, callbacks: { request: "accept" } }, async () => {
    await page().locator("#d-root").evaluate((el) => {
      el.__opts = { ...el.__opts, value: "newer" };
      el.__handle.update(el.__opts);
    });
    expect((await dRead()).value).toBe("newer");
  });
  expect((await dRead()).value).toBe("newer");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-014 repeatability
// ---------------------------------------------------------------------------

const SCENARIOS = [
  ["TEXT-FIELD-002", async () => {
    await mountTF(tf());
    await ready();
    await control().pressSequentially("ab");
    expect(await requests()).toEqual(["request:input:a", "request:input:ab"]);
  }],
  ["TEXT-FIELD-005", async () => {
    await mountTF(tf(), { all: { policy: "refuse", options: { value: "keep" } } });
    await ready();
    await control().pressSequentially("x");
    expect((await read()).value).toBe("keep");
  }],
  ["TEXT-FIELD-003", async () => {
    await mountTF(tf());
    await ready();
    await control().focus();
    await synth("q", [["start"], ["input", "ni", true], ["end", "你"]]);
    expect(await requests()).toEqual(["request:composition:你"]);
  }],
  ["TEXT-FIELD-106", async () => {
    await mountTF(inForm(tf({ value: "d" })));
    await ready();
    await control().fill("e");
    await activate("Reset");
    await expect.poll(async () => (await read()).value).toBe("d");
  }],
  ["TEXT-FIELD-010", async () => {
    await mountTF(tf());
    await ready();
    await setOptions({ required: true });
    await setOptions({});
    expect((await read()).required).toBeNull();
  }],
  ["TEXT-FIELD-012", async () => {
    await mountTF(tf());
    await ready();
    await moveOut();
    await moveBack();
    await ready();
  }],
  ["TEXT-FIELD-111", async () => {
    await mountTF(inUiForm(tf()), { form: { validationErrors: { q: "Server." } } });
    await ready();
    await expect.poll(async () => (await read()).invalid).toBe("true");
  }],
  ["TEXT-FIELD-004", async () => {
    await mountTF(inUiForm(tf(), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { validate: "nox" } } });
    await ready();
    await control().pressSequentially("x");
    expect((await read()).invalid).toBe("true");
  }],
];

async function runScenarios(order) {
  for (const [id, scenario] of order) {
    try {
      await scenario();
      await suite.unmount();
    } catch (error) {
      error.message = `${id}: ${error.message}`;
      throw error;
    }
  }
}

test("TEXT-FIELD-014 the scenario sequence leaves the detached baseline on the first pass", async () => {
  await runScenarios(SCENARIOS);
});
test("TEXT-FIELD-014 the scenario sequence leaves the detached baseline on the second pass", async () => {
  await runScenarios(SCENARIOS);
});
test("TEXT-FIELD-014 the scenario sequence in reverse order leaves the detached baseline", async () => {
  await runScenarios([...SCENARIOS].reverse());
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-101 structure and invalid input
// ---------------------------------------------------------------------------

test("TEXT-FIELD-101 a missing input part waits and then attaches", async () => {
  await mountTF('<ui-text-field id="q-host"><label data-ui-part="label" for="q">Query</label></ui-text-field>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await host().evaluate((el) => {
    el.insertAdjacentHTML("beforeend", '<input id="q" name="q" data-ui-part="input">');
  });
  await ready();
});

test("TEXT-FIELD-101 two input parts are reported and recoverable", async () => {
  await mountTF('<ui-text-field id="q-host"><input id="q" name="q" data-ui-part="input"><input id="q2" name="q2" data-ui-part="input"></ui-text-field>');
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(() => suite.consumeBrowserErrors(/Expected one input part/)).toHaveLength(1);
  await control("q2").evaluate((el) => el.remove());
  await ready();
});

for (const tag of ["div", "select"]) {
  test(`TEXT-FIELD-101 a ${tag} input part is reported`, async () => {
    await mountTF(`<ui-text-field id="q-host"><${tag} id="q" data-ui-part="input"></${tag}></ui-text-field>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => suite.consumeBrowserErrors(/must be a native input or textarea/)).toHaveLength(1);
  });
}

for (const type of ["number", "date", "color", "checkbox", "file", "hidden", "submit"]) {
  test(`TEXT-FIELD-101 type ${type} is reported and left native`, async () => {
    await mountTF(`<ui-text-field id="q-host"><input id="q" name="q" type="${type}" data-ui-part="input"></ui-text-field>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => suite.consumeBrowserErrors(new RegExp(`cannot be type "${type}"`))).toHaveLength(1);
    expect(await control().evaluate((el) => el.getAttributeNames().sort())).toEqual(["data-ui-part", "id", "name", "type"]);
  });
}

for (const part of ["label", "description", "error"]) {
  test(`TEXT-FIELD-101 duplicate ${part} parts are reported`, async () => {
    const extra = `<span data-ui-part="${part}" id="dup-${part}"></span>`;
    await mountTF(`<ui-text-field id="q-host"><input id="q" name="q" data-ui-part="input"><span data-ui-part="${part}"></span>${extra}</ui-text-field>`);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await expect.poll(() => suite.consumeBrowserErrors(new RegExp(`at most one ${part} part`))).toHaveLength(1);
    await page().locator(`#dup-${part}`).evaluate((el) => el.remove());
    await ready();
  });
}

test("TEXT-FIELD-101 switching between supported types keeps state", async () => {
  await mountTF(tf({ type: "password" }));
  await ready();
  await control().pressSequentially("abc");
  await leave();
  const before = (await readResources(page())).totals;
  expect(await tokensOf()).toEqual(expect.arrayContaining(["dirty", "touched"]));
  await control().evaluate((el) => el.setAttribute("type", "text"));
  await afterTask();
  await afterTask();
  expect(await tokensOf()).toEqual(expect.arrayContaining(["dirty", "touched"]));
  expect((await readResources(page())).totals).toEqual(before);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
});

test("TEXT-FIELD-101 switching to an unsupported type fails and recovers", async () => {
  await mountTF(tf());
  await ready();
  await control().evaluate((el) => el.setAttribute("type", "checkbox"));
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(() => suite.consumeBrowserErrors(/cannot be type "checkbox"/)).toHaveLength(1);
  await control().evaluate((el) => el.setAttribute("type", "text"));
  await ready();
});

test("TEXT-FIELD-101 an input inside a nested root does not count", async () => {
  await mountTF('<ui-text-field id="q-host"><ui-text-field id="n-host"><input id="n" name="n" data-ui-part="input"></ui-text-field></ui-text-field>');
  await ready("n");
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
});

test("TEXT-FIELD-101 direct attachment rejects misuse and destroys idempotently", async () => {
  await suite.mount(dir());
  const result = await page().evaluate(async (url) => {
    const { attachTextField } = await import(url);
    const root = document.getElementById("d-root");
    const detached = root.cloneNode(true);
    const outcome = {};
    try {
      attachTextField(detached);
    } catch (error) {
      outcome.disconnected = error.message;
    }
    const handle = attachTextField(root);
    try {
      attachTextField(root);
    } catch (error) {
      outcome.second = error.message;
    }
    handle.destroy();
    handle.destroy();
    outcome.destroyedTwice = true;
    return outcome;
  }, BEHAVIOUR);
  expect(result.disconnected).toMatch(/requires a connected root/);
  expect(result.second).toMatch(/already attached/);
  expect(result.destroyedTwice).toBe(true);
});

test("TEXT-FIELD-101 a direct attachment on a wrapper that ui-form already bound is rejected and leaves nothing behind", async () => {
  await mountTF(inUiForm(dir().replace('<div id="d-root">', '<div id="d-root" data-ui-part="field">')));
  await expect.poll(async () => (await readResources(page())).totals.attachments).toBe(2); // ui-form and its field
  const outcome = await page().evaluate(async (url) => {
    const { attachTextField } = await import(url);
    try {
      attachTextField(document.getElementById("d-root"));
      return "attached";
    } catch (error) {
      return error.message;
    }
  }, BEHAVIOUR);
  expect(outcome).toMatch(/form-field is already attached/);
  expect((await readResources(page())).totals.attachments).toBe(2);
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBe("form-field");
});

test("TEXT-FIELD-101 a field wrapper around a text field is an unmanaged form field", async () => {
  await mountTF(inUiForm(`<div data-ui-part="field" id="wrap">${tf()}</div>`));
  await ready();
  await expect.poll(() => suite.consumeBrowserErrors(/Expected one input part/)).toHaveLength(1);
  await control().pressSequentially("ok");
  expect((await read()).value).toBe("ok");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-102 input types and the untouched native attribute group
// ---------------------------------------------------------------------------

for (const type of ["text", "search", "url", "tel", "email", "password"]) {
  test(`TEXT-FIELD-102 type ${type} edits and submits natively`, async () => {
    await mountTF(inForm(tf({ type })));
    await ready();
    expect(await control().evaluate((el) => [el.type, el.getAttribute("type")])).toEqual([type, type]);
    await control().pressSequentially("ab");
    expect(await requests()).toEqual(["request:input:a", "request:input:ab"]);
    expect(await formData()).toEqual([["q", "ab"]]);
    expect(await control().getAttribute("type")).toBe(type);
  });
}

test("TEXT-FIELD-102 an unknown type behaves as text", async () => {
  await mountTF(tf({ type: "bogus" }));
  await ready();
  expect(await control().evaluate((el) => el.type)).toBe("text");
  await control().pressSequentially("a");
  expect(await requests()).toEqual(["request:input:a"]);
});

const NATIVE_GROUP = {
  input: 'inputmode="numeric" enterkeyhint="go" autocomplete="username" autocorrect="off" spellcheck="false" minlength="2" maxlength="9" pattern="[a-z]+" placeholder="p" autofocus tabindex="0" dir="rtl" lang="ar" aria-label="Named" aria-controls="x" aria-haspopup="listbox" aria-autocomplete="list" aria-activedescendant="y" aria-errormessage="z" aria-describedby="host-hint" form="nowhere"',
  textarea: 'inputmode="text" enterkeyhint="send" autocomplete="off" autocorrect="on" spellcheck="true" minlength="2" maxlength="90" placeholder="p" tabindex="0" dir="ltr" lang="en" rows="3" cols="20" wrap="hard" aria-label="Named" aria-describedby="host-hint"',
};
for (const tag of ["input", "textarea"]) {
  test(`TEXT-FIELD-102 the native attribute group on the ${tag} is never written`, async () => {
    const snapshot = () => control().evaluate((el) => Object.fromEntries(el.getAttributeNames().sort().map((name) => [name, el.getAttribute(name)])));
    await suite.mount(tf({ tag, attrs: NATIVE_GROUP[tag] }), (fixture) =>
      fixture.evaluate((root) => {
        const input = root.querySelector("[data-ui-part=input]");
        window.__before = Object.fromEntries(input.getAttributeNames().sort().map((name) => [name, input.getAttribute(name)]));
      }),
    );
    suite.trackHostCleanup(() => page().evaluate(() => delete window.__before).catch(() => undefined));
    await ready();
    const before = await page().evaluate(() => window.__before);
    expect(await snapshot()).toEqual(before);
    await setOptions({ validate: undefined, invalid: false });
    await host().evaluate((el) => el.refresh());
    expect(await snapshot()).toEqual(before);
    await control().pressSequentially("ab");
    await leave();
    expect(await snapshot()).toEqual(before);
    await page().evaluate(() => {
      const el = document.getElementById("q-host");
      window.__control = el.querySelector("[data-ui-part=input]");
      el.remove();
    });
    suite.trackHostCleanup(() => page().evaluate(() => delete window.__control).catch(() => undefined));
    expect(await page().evaluate(() => Object.fromEntries(window.__control.getAttributeNames().sort().map((name) => [name, window.__control.getAttribute(name)])))).toEqual(before);
  });
}

test("TEXT-FIELD-102 dir and dirname are native", async () => {
  await mountTF(inForm(tf({ attrs: 'dir="rtl" dirname="q.dir"' })));
  await ready();
  await control().pressSequentially("שלום");
  expect(await requests()).toHaveLength(4);
  expect(await formData()).toEqual([["q", "שלום"], ["q.dir", "rtl"]]);
});

test("TEXT-FIELD-102 excluding the input from the tab order is native", async () => {
  await mountTF(inForm(tf({ attrs: 'tabindex="-1"' }) + '<input id="other" name="o">'));
  await ready();
  await page().locator("#before-fixture").focus();
  await page().keyboard.press("Tab");
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("other");
  await host().evaluate((el) => el.focus());
  expect((await read()).focused).toBe(true);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-103 owned native state options
// ---------------------------------------------------------------------------

for (const [option, attribute] of [["disabled", "disabled"], ["readOnly", "readonly"], ["required", "required"]]) {
  test(`TEXT-FIELD-103 the ${option} option writes and restores the native attribute`, async () => {
    await mountTF(tf());
    await ready();
    expect(await control().evaluate((el, a) => el.hasAttribute(a), attribute)).toBe(false);
    await setOptions({ [option]: true });
    expect(await control().evaluate((el, a) => el.getAttribute(a), attribute)).toBe("");
    await setOptions({});
    expect(await control().evaluate((el, a) => el.hasAttribute(a), attribute)).toBe(false);
  });
}

test("TEXT-FIELD-103 an omitted or false option never removes a host-authored attribute", async () => {
  await mountTF(tf({ attrs: "disabled readonly required" }));
  await ready();
  const attributes = () => control().evaluate((el) => ["disabled", "readonly", "required"].map((a) => el.hasAttribute(a)));
  expect(await attributes()).toEqual([true, true, true]);
  await setOptions({ disabled: false, readOnly: false, required: false });
  expect(await attributes()).toEqual([true, true, true]);
  await setOptions({ disabled: true });
  await setOptions({});
  expect(await attributes()).toEqual([true, true, true]);
});

test("TEXT-FIELD-103 host attributes map to the owned native attributes", async () => {
  await mountTF(tf({ host: "disabled readonly required" }));
  await ready();
  const attributes = () => control().evaluate((el) => ["disabled", "readonly", "required"].map((a) => el.hasAttribute(a)));
  expect(await attributes()).toEqual([true, true, true]);
  await host().evaluate((el) => {
    el.removeAttribute("disabled");
    el.removeAttribute("readonly");
    el.removeAttribute("required");
  });
  await expect.poll(attributes).toEqual([false, false, false]);
});

test("TEXT-FIELD-103 a later host write to an owned attribute survives destroy", async () => {
  await suite.mount(dir());
  await withDirect({ options: { disabled: true } }, async () => {
    await expect(D()).toHaveAttribute("disabled", "");
    await D().evaluate((el) => el.removeAttribute("disabled"));
  });
  expect(await D().evaluate((el) => el.hasAttribute("disabled"))).toBe(false);
});

test("TEXT-FIELD-103 disabling blurs the control and read-only keeps focus", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  await setOptions({ readOnly: true });
  expect((await read()).focused).toBe(true);
  await setOptions({ disabled: true });
  // Engine difference: Chromium moves focus away from a control that becomes disabled; Firefox and WebKit
  // leave document.activeElement on it. In every engine a disabled control receives no edits.
  if (engine() === "chromium") expect((await read()).focused).toBe(false);
  await page().keyboard.type("x");
  expect(await requests()).toEqual([]);
  expect((await read()).value).toBe("");
});

// A-3: `required` is native in native behaviour and aria-required in aria behaviour.
for (const [where, markup, config, expected] of [
  ["outside ui-form, native by default", () => inForm(tf()), { all: { options: { required: true } } }, { native: true, aria: false, blocks: true }],
  ["outside ui-form, aria by option", () => inForm(tf()), { all: { options: { required: true, validationBehavior: "aria" } } }, { native: false, aria: true, blocks: false }],
  ["outside ui-form, aria by attribute", () => inForm(tf({ host: "" }).replace('id="q-host"', 'id="q-host" data-ui-validation-behavior="aria"')), { all: { options: { required: true } } }, { native: false, aria: true, blocks: false }],
  ["inside ui-form, native", () => inUiForm(tf()), { all: { options: { required: true } } }, { native: true, aria: false, blocks: true }],
  ["inside ui-form, aria", () => inUiForm(tf(), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { required: true } } }, { native: false, aria: true, blocks: false }],
]) {
  test(`TEXT-FIELD-103 the required option follows the validation behaviour ${where}`, async () => {
    await mountTF(markup(), config);
    await ready();
    await recordSubmits();
    expect(await control().evaluate((el) => [el.hasAttribute("required"), el.getAttribute("aria-required")])).toEqual([expected.native, expected.aria ? "true" : null]);
    await activate("Save");
    expect((await submits()).length).toBe(expected.blocks ? 0 : 1);
  });
}

test("TEXT-FIELD-103 a form behaviour change switches required and aria-required at runtime", async () => {
  await mountTF(inUiForm(tf()), { all: { options: { required: true } } });
  await ready();
  const attrs = () => control().evaluate((el) => [el.hasAttribute("required"), el.getAttribute("aria-required")]);
  expect(await attrs()).toEqual([true, null]);
  await page().locator("#uf").evaluate((el) => el.setAttribute("validation-behavior", "aria"));
  await expect.poll(attrs).toEqual([false, "true"]);
  await page().locator("#uf").evaluate((el) => el.removeAttribute("validation-behavior"));
  await expect.poll(attrs).toEqual([true, null]);
  await setOptions({});
  expect(await attrs()).toEqual([false, null]);
});

test("TEXT-FIELD-103 a host-authored required attribute stays host-owned in aria behaviour", async () => {
  await mountTF(inUiForm(tf({ attrs: "required" }), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { required: true } } });
  await ready();
  expect(await control().evaluate((el) => [el.hasAttribute("required"), el.getAttribute("aria-required")])).toEqual([true, "true"]);
  await setOptions({});
  expect(await control().evaluate((el) => [el.hasAttribute("required"), el.getAttribute("aria-required")])).toEqual([true, null]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-104 defaultValue and baselines
// ---------------------------------------------------------------------------

test("TEXT-FIELD-104 the markup default is the baseline", async () => {
  await mountTF(inForm(tf({ value: "x" })));
  await ready();
  expect(await tokensOf()).not.toContain("dirty");
  await control().fill("y");
  expect(await tokensOf()).toContain("dirty");
  await activate("Reset");
  await expect.poll(async () => (await read()).value).toBe("x");
  await expect.poll(() => tokensOf()).not.toContain("dirty");
});

test("TEXT-FIELD-104 the defaultValue option sets the displayed value and the reset baseline", async () => {
  await mountTF(inForm(tf({ value: "x" })), { all: { options: { defaultValue: "y" } } });
  await ready();
  expect((await read()).value).toBe("y");
  expect(await control().evaluate((el) => el.defaultValue)).toBe("y");
  expect(await tokensOf()).not.toContain("dirty");
  await control().fill("z");
  expect(await tokensOf()).toContain("dirty");
  await activate("Reset");
  await expect.poll(() => host().evaluate((el) => el.value)).toBe("y");
  expect((await read()).value).toBe("y");
});

test("TEXT-FIELD-104 the defaultValue option works for a textarea", async () => {
  await mountTF(inForm(tf({ tag: "textarea", value: "x" })), { all: { options: { defaultValue: "y" } } });
  await ready();
  expect((await read()).value).toBe("y");
  expect(await control().evaluate((el) => el.defaultValue)).toBe("y");
  await control().fill("typed");
  await activate("Reset");
  await expect.poll(async () => (await read()).value).toBe("y");
});

test("TEXT-FIELD-104 removing the defaultValue option restores the host default", async () => {
  await mountTF(tf({ value: "x" }), { all: { options: { defaultValue: "y" } } });
  await ready();
  await setOptions({});
  expect((await read()).value).toBe("x");
  expect(await host().evaluate((el) => el.value)).toBe("x");
  expect(await control().evaluate((el) => el.defaultValue)).toBe("x");
  // A field the user has edited only moves its baseline.
  await control().fill("typed");
  await setOptions({ defaultValue: "other" });
  expect((await read()).value).toBe("typed");
  expect(await tokensOf()).toContain("dirty");
  await setOptions({ defaultValue: "typed" });
  expect((await read()).value).toBe("typed");
  expect(await tokensOf()).not.toContain("dirty");
  // The committed string now equals the baseline, so it follows the baseline back to the host default.
  await setOptions({});
  expect((await read()).value).toBe("x");
});

test("TEXT-FIELD-104 destroy restores the host default only if unchanged", async () => {
  await suite.mount(dir({ value: "x" }));
  await withDirect({ options: { defaultValue: "y" } }, async () => {
    expect(await D().evaluate((el) => el.defaultValue)).toBe("y");
  });
  expect(await D().evaluate((el) => el.defaultValue)).toBe("x");
  await withDirect({ options: { defaultValue: "y" } }, async () => {
    await D().evaluate((el) => {
      el.defaultValue = "host";
    });
  });
  expect(await D().evaluate((el) => el.defaultValue)).toBe("host");
});

test("TEXT-FIELD-104 a controlled field keeps defaultValue as its baseline", async () => {
  await mountTF(inForm(tf()), { all: { policy: "accept", options: { value: "v", defaultValue: "d" } } });
  await ready();
  expect(await tokensOf()).toContain("dirty");
  await activate("Reset");
  await expect.poll(() => requests()).toEqual(["request:reset:d"]);
  expect((await read()).value).toBe("d");
  expect(await tokensOf()).not.toContain("dirty");
});

test("TEXT-FIELD-104 the default-value attribute is the defaultValue option", async () => {
  await mountTF(tf({ host: 'default-value="z"' }));
  await ready();
  expect((await read()).value).toBe("z");
  expect(await control().evaluate((el) => el.defaultValue)).toBe("z");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-105 the uncontrolled protocol
// ---------------------------------------------------------------------------

test("TEXT-FIELD-105 any listener cancelling the request refuses an uncontrolled edit", async () => {
  await mountTF(tf({ value: "ab" }));
  await ready();
  await host().evaluate((el) => el.addEventListener("ui-value-request", (event) => event.preventDefault()));
  await control().focus();
  await control().evaluate((el) => el.setSelectionRange(1, 1));
  await control().pressSequentially("X");
  expect(await requests()).toEqual(["request:input:aXb"]);
  const state = await read();
  expect(state.value).toBe("ab");
  expect([state.start, state.end]).toEqual([1, 1]);
  expect(await changes()).toEqual([]);
});

test("TEXT-FIELD-105 the direct callback returns false to refuse", async () => {
  await suite.mount(dir());
  await withDirect({ callbacks: { request: "refuse" } }, async () => {
    await D().pressSequentially("a");
    expect((await dRead()).value).toBe("");
    await page().locator("#d-root").evaluate((el) => (el.__cb = { request: "undefined" }));
    await D().pressSequentially("b");
    expect((await dRead()).value).toBe("b");
    await page().locator("#d-root").evaluate((el) => (el.__cb = { request: "true" }));
    await D().pressSequentially("c");
    expect((await dRead()).value).toBe("bc");
    expect(await directLog()).toEqual(["request:input:a", "request:input:b", "value-change:input:b", "request:input:bc", "value-change:input:bc"]);
  });
});

test("TEXT-FIELD-105 request, change and the bubbled input come in the specified order", async () => {
  await mountTF(tf());
  await ready();
  await page().evaluate(() => {
    window.__order = [];
    const fixture = document.getElementById("fixture");
    window.__orderListeners = ["ui-value-request", "ui-value-change", "input"].map((type) => {
      const listener = () => window.__order.push(type);
      fixture.addEventListener(type, listener);
      return [type, listener];
    });
  });
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      for (const [type, listener] of window.__orderListeners ?? []) document.getElementById("fixture").removeEventListener(type, listener);
      delete window.__order;
      delete window.__orderListeners;
    }),
  );
  await control().pressSequentially("ab");
  expect(await page().evaluate(() => window.__order)).toEqual(["ui-value-request", "ui-value-change", "input", "ui-value-request", "ui-value-change", "input"]);
});

test("TEXT-FIELD-105 events bubble, are composed and have the specified cancelation and detail", async () => {
  await mountTF(tf());
  await ready();
  await control().pressSequentially("a");
  const [request, change] = await detailsOf();
  expect(request).toMatchObject({ name: "ui-value-request", cancelable: true, bubbles: true, composed: true });
  expect(request.detail).toEqual({ value: "a", reason: "input", inputType: "insertText", originalEvent: "input" });
  expect(change).toMatchObject({ name: "ui-value-change", cancelable: false, bubbles: true, composed: true });
  expect(change.detail).toEqual({ value: "a", reason: "input" });
});

test("TEXT-FIELD-105 only user proposals raise requests and only accepted uncontrolled ones raise a change", async () => {
  await mountTF(tf());
  await ready();
  await clearLog();
  await setOptions({ required: true });
  await mergeOptions({ disabled: false });
  await host().evaluate((el) => el.refresh());
  await control().evaluate((el) => {
    el.value = "script";
  });
  await host().evaluate((el) => el.refresh());
  await setOptions({ defaultValue: "dflt" });
  expect((await logOf()).filter((entry) => entry.startsWith("request:") || entry.startsWith("value-change:"))).toEqual([]);
});

/** A small seeded generator so the sequence is reproducible. */
function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("TEXT-FIELD-105 a seeded random edit sequence keeps the control equal to the committed string (seed 20260101)", async () => {
  await mountTF(inForm(tf()));
  await ready();
  await host().evaluate((el) => {
    el.__proposals = 0;
    el.addEventListener(
      "input",
      () => {
        if (el.querySelector("input").value !== el.value) el.__proposals += 1;
      },
      true,
    );
  });
  const random = mulberry32(20260101);
  await control().focus();
  const steps = ["type", "type", "type", "backspace", "undo", "select-type", "refuse", "accept"];
  for (let index = 0; index < 60; index += 1) {
    const step = steps[Math.floor(random() * steps.length)];
    if (step === "type") await page().keyboard.type("abc d"[Math.floor(random() * 5)]);
    else if (step === "backspace") await page().keyboard.press("Backspace");
    else if (step === "undo") await page().keyboard.press("ControlOrMeta+z");
    else if (step === "select-type") {
      await page().keyboard.press("ControlOrMeta+a");
      await page().keyboard.type("xyz"[Math.floor(random() * 3)]);
    } else await setPolicy(step === "refuse" ? "refuse" : "none");
    expect((await read()).value, `step ${index} ${step}`).toBe(await host().evaluate((el) => el.value));
  }
  expect((await requests()).length).toBe(await host().evaluate((el) => el.__proposals));
  expect(await formData()).toEqual([["q", await host().evaluate((el) => el.value)]]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-106 reset policy
// ---------------------------------------------------------------------------

test("TEXT-FIELD-106 a reset restores the default and notifies once", async () => {
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await control().fill("e");
  await clearLog();
  await activate("Reset");
  await expect.poll(() => changes()).toEqual(["value-change:reset:d"]);
  expect((await read()).value).toBe("d");
  expect(await host().evaluate((el) => el.value)).toBe("d");
  expect(await tokensOf()).not.toContain("dirty");
  await afterTask();
  expect(await changes()).toEqual(["value-change:reset:d"]);
});

test("TEXT-FIELD-106 a reset of an unchanged field notifies nothing", async () => {
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await activate("Reset");
  await afterTask();
  await afterTask();
  expect(await changes()).toEqual([]);
  expect(await requests()).toEqual([]);
});

test("TEXT-FIELD-106 form.reset behaves like the reset button", async () => {
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await control().fill("e");
  await clearLog();
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(() => changes()).toEqual(["value-change:reset:d"]);
  expect((await read()).value).toBe("d");
});

test("TEXT-FIELD-106 a cancelled reset changes and notifies nothing", async () => {
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await control().fill("e");
  await clearLog();
  await page().evaluate(() => {
    window.__cancel = (event) => event.preventDefault();
    document.getElementById("f").addEventListener("reset", window.__cancel);
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__cancel).catch(() => undefined));
  await activate("Reset");
  await afterTask();
  await afterTask();
  expect((await read()).value).toBe("e");
  expect(await changes()).toEqual([]);
  expect(await requests()).toEqual([]);
});

test("TEXT-FIELD-106 a controlled reset raises a request that the host can accept", async () => {
  await mountTF(inForm(tf({ value: "d" })), { all: { policy: "accept", options: { value: "e" } } });
  await ready();
  await activate("Reset");
  await expect.poll(() => requests()).toEqual(["request:reset:d"]);
  const detail = (await detailsOf()).find((d) => d.name === "ui-value-request").detail;
  expect(detail).toEqual({ value: "d", reason: "reset", originalEvent: "reset" });
  expect((await read()).value).toBe("d");
  expect(await host().evaluate((el) => el.value)).toBe("d");
  expect(await changes()).toEqual([]);
});

test("TEXT-FIELD-106 a controlled reset the host refuses is reverted", async () => {
  for (const policy of ["refuse", "ignore"]) {
    await mountTF(inForm(tf({ value: "d" })), { all: { policy, options: { value: "e" } } });
    await ready();
    await activate("Reset");
    await expect.poll(() => requests()).toEqual(["request:reset:d"]);
    await afterTask();
    expect((await read()).value).toBe("e");
    expect(await formData()).toEqual([["q", "e"]]);
    expect(await host().evaluate((el) => el.value)).toBe("e");
  }
});

test("TEXT-FIELD-106 tokens after a reset do not depend on task order", async () => {
  await suite.mount(inForm(dir({ value: "d" })));
  await withDirect({}, async () => {
    await D().fill("e");
    expect(await page().locator("#d-root").evaluate((el) => el.getAttribute("data-ui-state"))).toContain("dirty");
    await activate("Reset");
    await expect.poll(() => page().locator("#d-root").evaluate((el) => el.getAttribute("data-ui-state") ?? "")).not.toContain("dirty");
    expect(await directLog()).toContain("value-change:reset:d");
  });
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await control().fill("");
  expect(await tokensOf()).toContain("empty");
  await activate("Reset");
  await expect.poll(() => tokensOf()).not.toContain("empty");
  expect(await tokensOf()).not.toContain("dirty");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-107 caret and selection
// ---------------------------------------------------------------------------

for (const mode of ["controlled", "uncontrolled"]) {
  test(`TEXT-FIELD-107 a refused edit restores the pre-edit caret in ${mode} mode`, async () => {
    if (mode === "controlled") await controlled("refuse", "abcdef", 3);
    else {
      await mountTF(tf({ value: "abcdef" }), { all: { policy: "refuse" } });
      await ready();
      await control().focus();
      await control().evaluate((el) => el.setSelectionRange(3, 3));
    }
    await control().pressSequentially("X");
    const state = await read();
    expect(state.value).toBe("abcdef");
    expect([state.start, state.end]).toEqual([3, 3]);
    // A selection range survives a refusal too.
    await control().evaluate((el) => el.setSelectionRange(1, 4));
    await control().pressSequentially("Y");
    const ranged = await read();
    expect(ranged.value).toBe("abcdef");
    expect([ranged.start, ranged.end]).toEqual([1, 4]);
  });
}

test("TEXT-FIELD-107 an email control has no selection API and does not throw", async () => {
  await mountTF(inForm(tf({ type: "email" })), { all: { policy: "refuse", options: { value: "a@b.c" } } });
  await ready();
  await control().focus();
  await control().pressSequentially("x");
  const state = await read();
  expect(state.value).toBe("a@b.c");
  expect(state.start).toBeNull();
  expect(await requests()).toEqual(["request:input:a@b.cx"]);
});

test("TEXT-FIELD-107 syncing an unfocused control never moves focus or selection", async () => {
  await mountTF(tf() + '<input id="other" name="other">', { all: { options: { value: "abc" } } });
  await ready();
  await page().locator("#other").focus();
  await mergeOptions({ value: "different" });
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("other");
  expect((await read()).value).toBe("different");
  await mergeOptions({ value: "other again" });
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("other");
});

test("TEXT-FIELD-107 an external replacement leaves the caret to the browser", async () => {
  await controlled("accept", "abcd", 2);
  await mergeOptions({ value: "completely new" });
  const state = await read();
  expect(state.value).toBe("completely new");
  expect([state.start, state.end]).toEqual([14, 14]);
});

test("TEXT-FIELD-107 caret rules hold in a textarea", async () => {
  await mountTF(tf({ tag: "textarea" }), { all: { policy: "refuse", options: { value: "line one\nline two" } } });
  await ready();
  await control().focus();
  await control().evaluate((el) => el.setSelectionRange(12, 12));
  await control().pressSequentially("X");
  let state = await read();
  expect(state.value).toBe("line one\nline two");
  expect([state.start, state.end]).toEqual([12, 12]);
  await setPolicy("transform");
  await control().pressSequentially("x");
  state = await read();
  expect(state.value).toBe("LINE ONE\nLINXE TWO");
  expect(state.start).toBe(13);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-108 propose and the composing readout
// ---------------------------------------------------------------------------

test("TEXT-FIELD-108 propose commits an uncontrolled value through the request protocol", async () => {
  await mountTF(inForm(tf()));
  await ready();
  await host().evaluate((el) => el.propose("x"));
  expect(await logOf()).toEqual(["request:command:x", "value-change:command:x"]);
  expect((await read()).value).toBe("x");
  expect(await tokensOf()).not.toContain("empty");
  expect(await formData()).toEqual([["q", "x"]]);
  const detail = (await detailsOf())[0].detail;
  expect(detail).toEqual({ value: "x", reason: "command", originalEvent: null });
  expect("originalEvent" in (await host().evaluate((el) => el.__details[0].detail))).toBe(true);
});

test("TEXT-FIELD-108 a refused proposal changes nothing", async () => {
  await mountTF(tf({ value: "a" }), { all: { policy: "refuse" } });
  await ready();
  await host().evaluate((el) => el.propose("b"));
  expect((await read()).value).toBe("a");
  expect(await changes()).toEqual([]);
  expect(await requests()).toEqual(["request:command:b"]);
});

test("TEXT-FIELD-108 propose in controlled mode follows the host", async () => {
  await mountTF(inForm(tf()), { all: { policy: "accept", options: { value: "a" } } });
  await ready();
  await host().evaluate((el) => el.propose("b"));
  expect((await read()).value).toBe("b");
  await setPolicy("refuse");
  await countWrites();
  await host().evaluate((el) => el.propose("c"));
  expect((await read()).value).toBe("b");
  expect(await writes()).toEqual([]);
  expect(await formData()).toEqual([["q", "b"]]);
});

test("TEXT-FIELD-108 propose is ignored when equal, not editable or composing", async () => {
  await mountTF(inForm(tf({ value: "a" })));
  await ready();
  await host().evaluate((el) => el.propose("a"));
  await mergeOptions({ readOnly: true });
  await host().evaluate((el) => el.propose("b"));
  await mergeOptions({ readOnly: false, disabled: true });
  await host().evaluate((el) => el.propose("c"));
  await mergeOptions({ disabled: false });
  await control().focus();
  await synth("q", [["start"], ["input", "ab", true]]);
  await host().evaluate((el) => el.propose("d"));
  expect(await requests()).toEqual([]);
  await synth("q", [["end", "ab"]]);
  expect(await requests()).toEqual(["request:composition:ab"]);
});

test("TEXT-FIELD-108 the composing readout follows the composition", async () => {
  await mountTF(tf());
  await ready();
  await control().focus();
  expect(await composing()).toBe(false);
  await synth("q", [["start"]]);
  expect(await composing()).toBe(true);
  await synth("q", [["input", "x", true], ["end", "x"]]);
  expect(await composing()).toBe(false);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-109 option types and control-mode switching
// ---------------------------------------------------------------------------

const BAD_OPTIONS = {
  string: [{ value: 1 }, { value: null }, { defaultValue: null }],
  boolean: [{ disabled: "yes" }, { readOnly: 1 }, { required: "x" }, { invalid: "x" }],
  function: [{ validate: "x" }, { onValueRequest: "x" }, { onValueChange: 1 }],
  enum: [{ validationBehavior: "x" }],
};
for (const [kind, list] of Object.entries(BAD_OPTIONS)) {
  test(`TEXT-FIELD-109 invalid ${kind} option values are rejected`, async () => {
    await suite.mount(dir());
    const outcomes = await page().evaluate(
      async ([url, list]) => {
        const { attachTextField } = await import(url);
        const root = document.getElementById("d-root");
        const results = [];
        for (const bad of list) {
          try {
            attachTextField(root, bad);
            results.push("attached");
            // unreachable on the fixed behaviour
          } catch (error) {
            results.push(error.name);
          }
        }
        const handle = attachTextField(root, {});
        const snapshot = root.outerHTML;
        for (const bad of list) {
          try {
            handle.update(bad);
            results.push("updated");
          } catch (error) {
            results.push(error.name);
          }
        }
        results.push(root.outerHTML === snapshot ? "unchanged" : "changed");
        handle.destroy();
        return results;
      },
      [BEHAVIOUR, list],
    );
    expect(outcomes).toEqual([...list.map(() => "TypeError"), ...list.map(() => "TypeError"), "unchanged"]);
  });
}

test("TEXT-FIELD-109 switching between controlled and uncontrolled is rejected", async () => {
  await suite.mount(dir({ value: "start" }));
  const outcome = await page().evaluate(
    async (url) => {
      const { attachTextField } = await import(url);
      const root = document.getElementById("d-root");
      const handle = attachTextField(root, { value: "ctl" });
      const input = root.querySelector("input");
      const results = [];
      try {
        handle.update({});
      } catch (error) {
        results.push(error.name);
      }
      results.push(input.value);
      handle.destroy();
      const second = attachTextField(root, {});
      try {
        second.update({ value: "now" });
      } catch (error) {
        results.push(error.name);
      }
      results.push(input.value);
      second.destroy();
      return results;
    },
    BEHAVIOUR,
  );
  expect(outcome).toEqual(["TypeError", "ctl", "TypeError", "ctl"]);
});

test("TEXT-FIELD-109 an invalid options assignment on the element is loud and recoverable", async () => {
  await mountTF(tf(), { all: { options: { value: "a" } } });
  await ready();
  const threw = await host().evaluate((el) => {
    try {
      el.options = {};
      return false;
    } catch (error) {
      return error.name;
    }
  });
  expect(threw).toBe("TypeError");
  expect(await host().evaluate((el) => el.options.value)).toBe("a");
  expect((await read()).value).toBe("a");
  await mergeOptions({ value: "b" });
  expect((await read()).value).toBe("b");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-110 reentrancy and failing callbacks
// ---------------------------------------------------------------------------

test("TEXT-FIELD-110 an update made inside the request handler is queued and wins", async () => {
  await suite.mount(dir());
  await withDirect({ options: { value: "" }, callbacks: { request: "update" } }, async () => {
    await D().pressSequentially("a");
    expect(await directLog()).toEqual(["request:input:a"]);
    await expect(D()).toBeDisabled();
    expect((await dRead()).value).toBe("");
  });
  await mountTF(tf(), { all: { options: { value: "" } } });
  await ready();
  await host().evaluate((el) => el.addEventListener("ui-value-request", () => (el.options = { ...el.options, value: "from host", disabled: true })));
  await control().pressSequentially("a");
  expect(await requests()).toEqual(["request:input:a"]);
  expect((await read()).value).toBe("from host");
  expect((await read()).disabled).toBe(true);
});

test("TEXT-FIELD-110 destroying inside the request handler is safe", async () => {
  await suite.mount(dir());
  await attachDirect({ callbacks: { request: "destroy" } });
  await D().pressSequentially("ab");
  // The handle is gone after the first request; the second key is a plain native edit.
  expect(await directLog()).toEqual(["request:input:a"]);
  expect((await dRead()).value).toBe("ab");
  expect(await page().locator("#d-root").getAttribute("data-ui-root")).toBeNull();
  expect((await readResources(page())).totals.attachments).toBe(0);
});

test("TEXT-FIELD-110 refresh and propose inside the handler do not recurse", async () => {
  await suite.mount(dir());
  await withDirect({ callbacks: { request: "refresh" } }, async () => {
    await D().pressSequentially("a");
    expect(await directLog()).toEqual(["request:input:a", "value-change:input:a"]);
    expect((await dRead()).value).toBe("a");
  });
});

test("TEXT-FIELD-110 a throwing handler is reported and does not refuse or corrupt state", async () => {
  await suite.mount(dir());
  await withDirect({ callbacks: { request: "throw", change: "throw" } }, async () => {
    await D().pressSequentially("a");
    const errors = await suite.consumeBrowserErrors(/host (request|change) failure/);
    expect(errors).toHaveLength(2);
    expect((await dRead()).value).toBe("a");
    await page().locator("#d-root").evaluate((el) => (el.__cb = {}));
    await D().pressSequentially("b");
    expect((await dRead()).value).toBe("ab");
  });
  await mountTF(tf());
  await ready();
  await host().evaluate((el) =>
    el.addEventListener("ui-value-request", () => {
      throw new Error("listener failure");
    }),
  );
  await control().pressSequentially("c");
  expect(await suite.consumeBrowserErrors(/listener failure/)).toHaveLength(1);
  expect((await read()).value).toBe("c");
});

test("TEXT-FIELD-110 a host write to the control inside the request is overwritten", async () => {
  await suite.mount(dir());
  await withDirect({ options: { value: "" }, callbacks: { request: "write" } }, async () => {
    await D().pressSequentially("a");
    expect(await directLog()).toEqual(["request:input:a"]);
    expect((await dRead()).value).toBe("");
  });
});

test("TEXT-FIELD-110 a failing validate does not stop editing", async () => {
  await mountTF(inUiForm(tf()), { all: { options: {} } });
  await ready();
  await host().evaluate((el) => {
    el.options = {
      validate: (value) => {
        if (value === "bad") throw new Error("validator failure");
        return value === "promise" ? Promise.resolve("never") : true;
      },
    };
  });
  await control().fill("bad");
  expect(await suite.consumeBrowserErrors(/validator failure/)).toHaveLength(1);
  await control().fill("promise");
  expect(await suite.consumeBrowserErrors(/must be synchronous/)).toHaveLength(1);
  await control().fill("fine");
  expect((await read()).value).toBe("fine");
  expect((await read()).invalid).toBeNull();
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-111 ui-form integration
// ---------------------------------------------------------------------------

test("TEXT-FIELD-111 server errors from ui-form reach the text field", async () => {
  await mountTF(inUiForm(tf({ description: "Help" })), { form: { validationErrors: { q: "Taken." } } });
  await ready();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("Taken.");
  expect((await read()).describedby).toBe(`q-help ${(await errorOf()).id}`);
  expect(await tokensOf()).toContain("invalid");
  expect(await page().locator("#uf").evaluate((el) => el.validation("q"))).toBeNull();
  expect(await host().evaluate((el) => el.validation().isInvalid)).toBe(true);
});

test("TEXT-FIELD-111 an accepted edit clears a server error and a refused one does not", async () => {
  await mountTF(inUiForm(tf({ id: "a", name: "a", label: "A" }) + tf({ id: "b", name: "b", label: "B" })), {
    form: { validationErrors: { a: "Bad a.", b: "Bad b." } },
    per: { a: { policy: "none" }, b: { policy: "refuse" } },
  });
  await ready("a");
  await control("a").pressSequentially("fix");
  await leave();
  await expect.poll(async () => (await read("a")).invalid).toBeNull();
  await control("b").pressSequentially("fix");
  await leave();
  await afterTask();
  expect((await read("b")).invalid).toBe("true");
  expect((await errorOf("b")).text).toBe("Bad b.");
});

test("TEXT-FIELD-111 a blocked submission focuses the first invalid text field", async () => {
  await mountTF(inUiForm(tf({ id: "a", name: "a", label: "A", attrs: "required" }) + tf({ id: "b", name: "b", label: "B", attrs: "required" })));
  await ready("a");
  await recordSubmits();
  await activate("Save");
  expect(await submits()).toEqual([]);
  expect(await page().evaluate(() => document.activeElement?.id)).toBe("a");
  await expect.poll(async () => (await read("a")).invalid).toBe("true");
  await expect.poll(async () => (await read("b")).invalid).toBe("true");
});

test("TEXT-FIELD-111 aria mode from the form applies to the text field", async () => {
  await mountTF(inUiForm(tf(), { hostAttrs: 'validation-behavior="aria"' }), { all: { options: { validate: "nox" } } });
  await ready();
  await recordSubmits();
  await control().pressSequentially("x");
  expect((await read()).invalid).toBe("true");
  await activate("Save");
  expect((await submits()).length).toBe(1);
});

test("TEXT-FIELD-111 form reset clears errors, dirty and touched", async () => {
  await mountTF(inUiForm(tf({ value: "d" })), { form: { validationErrors: { q: "Server." } } });
  await ready();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  await control().fill("changed");
  await leave();
  await activate("Reset");
  await expect.poll(async () => (await read()).invalid).toBeNull();
  await expect.poll(() => tokensOf()).not.toContain("touched");
  expect(await tokensOf()).not.toContain("dirty");
  expect((await read()).value).toBe("d");
});

test("TEXT-FIELD-111 host-rendered error content works through the form's view protocol", async () => {
  await mountTF(inUiForm(tf({ error: '<div data-ui-part="error" data-ui-content="host" hidden></div>', attrs: "required" })));
  await ready();
  await page().locator("#uf").evaluate((el) => {
    window.__views = [];
    el.addEventListener("ui-view-change", (event) => {
      window.__views.push(event.detail.revision);
      const { view, revision } = event.detail;
      view.error.replaceChildren(...view.validationErrors.map((text) => Object.assign(document.createElement("em"), { textContent: text })));
      window.__ack = () => el.refresh({ viewRevision: revision });
    });
  });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__views; delete window.__ack; }).catch(() => undefined));
  await recordSubmits();
  await activate("Save");
  await expect.poll(() => page().evaluate(() => window.__views.length)).toBeGreaterThan(0);
  expect((await errorOf()).hidden).toBe(true);
  await page().evaluate(() => window.__ack());
  await expect.poll(async () => (await errorOf()).hidden).toBe(false);
  expect(await host().evaluate((el) => el.querySelector("em")?.textContent.length > 0)).toBe(true);
});

test("TEXT-FIELD-111 the form token and attachment order work for text fields", async () => {
  await mountTF(inUiForm(tf()), { form: { validationErrors: { q: "Server." } } });
  await ready();
  await expect.poll(() => page().locator("#f").getAttribute("data-ui-state")).toBe("invalid");
  await mergeOptions({ invalid: false });
  await expect.poll(() => page().locator("#f").getAttribute("data-ui-state")).toBeNull();
  // Form first, field later: build the form, then add the field.
  await mountTF(inUiForm(""), { form: { validationErrors: { q: "Late." } } });
  await expect(page().locator("#uf")).toHaveAttribute("data-ui-ready", "true");
  await page().locator("#f").evaluate((form) => form.insertAdjacentHTML("afterbegin", '<ui-text-field id="q-host"><label data-ui-part="label" for="q">Query</label><input id="q" name="q" data-ui-part="input"><span data-ui-part="error" hidden></span></ui-text-field>'));
  await ready();
  await expect.poll(async () => (await read()).invalid).toBe("true");
  expect((await errorOf()).text).toBe("Late.");
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-112 direct attachment parity and handle commands
// ---------------------------------------------------------------------------

test("TEXT-FIELD-112 direct callbacks match the element events", async () => {
  await mountTF(tf());
  await ready();
  await control().pressSequentially("ab");
  const elementLog = (await logOf()).filter((e) => e.startsWith("request:") || e.startsWith("value-change:"));
  const elementDetails = (await detailsOf()).map((d) => d.detail);
  await suite.mount(dir());
  await page().evaluate(() => {
    window.__uiSeen = [];
    window.__uiSeenListener = (event) => window.__uiSeen.push(event.type);
    for (const type of ["ui-value-request", "ui-value-change"]) document.getElementById("fixture").addEventListener(type, window.__uiSeenListener);
  });
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      for (const type of ["ui-value-request", "ui-value-change"]) document.getElementById("fixture").removeEventListener(type, window.__uiSeenListener);
      delete window.__uiSeen;
      delete window.__uiSeenListener;
    }),
  );
  await withDirect({}, async () => {
    await D().pressSequentially("ab");
    expect(await directLog()).toEqual(elementLog);
    expect((await directReqs()).map(({ value, reason, inputType, originalEvent }) => ({ value, reason, inputType, originalEvent }))).toEqual(
      elementDetails.filter((d) => d.originalEvent !== undefined && "inputType" in d).map(({ value, reason, inputType, originalEvent }) => ({ value, reason, inputType, originalEvent })),
    );
    expect(await page().evaluate(() => window.__uiSeen)).toEqual([]);
  });
});

test("TEXT-FIELD-112 the handle readouts and commands behave as specified", async () => {
  await suite.mount(dir({ description: "Help" }));
  await withDirect({ options: { value: "seed" }, callbacks: { request: "accept" } }, async () => {
    const result = await page().locator("#d-root").evaluate((root) => {
      const handle = root.__handle;
      const out = { value: handle.value, composing: handle.composing, validation: handle.validation().isInvalid };
      handle.focus();
      out.focused = document.activeElement === root.querySelector("input");
      handle.refresh();
      return out;
    });
    expect(result).toEqual({ value: "seed", composing: false, validation: false, focused: true });
  });
});

test("TEXT-FIELD-112 an old handle cannot mutate a later attachment", async () => {
  await suite.mount(dir());
  const outcome = await page().evaluate(async (url) => {
    const { attachTextField } = await import(url);
    const root = document.getElementById("d-root");
    const first = attachTextField(root, { value: "one" });
    first.destroy();
    const second = attachTextField(root, { value: "two" });
    first.update({ value: "stale" });
    first.refresh();
    first.propose("poison");
    first.destroy();
    const result = [second.value, root.querySelector("input").value, root.getAttribute("data-ui-root")];
    second.destroy();
    return result;
  }, BEHAVIOUR);
  expect(outcome).toEqual(["two", "two", "text-field"]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-113 the element surface
// ---------------------------------------------------------------------------

test("TEXT-FIELD-113 the element readouts and focus command forward to the controller", async () => {
  await mountTF(tf({ value: "v" }));
  await ready();
  const result = await host().evaluate((el) => {
    const out = { value: el.value, composing: el.composing, validation: el.validation().isInvalid };
    el.focus();
    out.focused = document.activeElement === el.querySelector("input");
    return out;
  });
  expect(result).toEqual({ value: "v", composing: false, validation: false, focused: true });
  // Before it is ready the commands are harmless.
  const unready = await page().evaluate(() => {
    const el = document.createElement("ui-text-field");
    el.focus();
    el.propose("x");
    return [el.value, el.composing, el.validation()];
  });
  expect(unready).toEqual(["", false, null]);
});

test("TEXT-FIELD-113 the host element is not focusable", async () => {
  await mountTF(tf() + '<button type="button" id="after">After</button>');
  await ready();
  const seen = [];
  await page().locator("#before-fixture").focus();
  for (let index = 0; index < 3; index += 1) {
    await page().keyboard.press("Tab");
    seen.push(await page().evaluate(() => document.activeElement?.localName));
  }
  expect(seen).not.toContain("ui-text-field");
  expect(await host().evaluate((el) => el.hasAttribute("tabindex"))).toBe(false);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-114 resources and late events
// ---------------------------------------------------------------------------

test("TEXT-FIELD-114 listeners added on the control and form are removed on disconnect", async () => {
  await page().evaluate(() => {
    const seen = new Map();
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const key = (type, options) => `${type}:${typeof options === "boolean" ? options : Boolean(options?.capture)}`;
    window.__listenerSpy = { add, remove, seen };
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof Node && document.getElementById("fixture")?.contains(this)) {
        const bucket = seen.get(this) ?? new Map();
        bucket.set(key(type, options), (bucket.get(key(type, options)) ?? 0) + 1);
        seen.set(this, bucket);
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const bucket = seen.get(this);
      if (bucket) bucket.set(key(type, options), (bucket.get(key(type, options)) ?? 0) - 1);
      return remove.call(this, type, listener, options);
    };
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        EventTarget.prototype.addEventListener = window.__listenerSpy.add;
        EventTarget.prototype.removeEventListener = window.__listenerSpy.remove;
        delete window.__listenerSpy;
      })
      .catch(() => undefined),
  );
  await mountTF(inForm(tf({ description: "Help" })), { all: { policy: "accept", options: { value: "" } } });
  await ready();
  await control().pressSequentially("ab");
  await synth("q", [["start"], ["input", "abc", true], ["end", "abc"]]);
  await activate("Reset");
  await afterTask();
  await page().evaluate(() => {
    document.getElementById("q").replaceWith(Object.assign(document.createElement("input"), { id: "q2", name: "q" }));
  });
  await page().evaluate(() => {
    window.__held = [...window.__listenerSpy.seen.keys()].length;
    document.getElementById("fixture").innerHTML = "";
  });
  const outstanding = await page().evaluate(() => {
    const result = [];
    for (const [target, bucket] of window.__listenerSpy.seen) {
      for (const [key, count] of bucket) {
        if (count !== 0 && !(target.id === "host-spy")) result.push(`${target.localName}#${target.id} ${key} ${count}`);
      }
    }
    return result;
  });
  expect(outstanding).toEqual([]);
  expect(await page().evaluate(() => window.__held)).toBeGreaterThanOrEqual(2);
  await page().evaluate(() => delete window.__held);
});

test("TEXT-FIELD-114 no timer, observer or capture is held after removal", async () => {
  await mountTF(inForm(tf()));
  await ready();
  await control().fill("x");
  await activate("Reset");
  await page().evaluate(() => {
    document.getElementById("f").reset();
    document.getElementById("fixture").innerHTML = "";
  });
  await afterTask();
  const totals = (await readResources(page())).totals;
  expect(totals).toMatchObject({ attachments: 0, machines: 0, listeners: 0, timers: 0, frames: 0, observers: 0, captures: 0, subscriptions: 0, operations: 0, services: 0 });
});

test("TEXT-FIELD-114 late events on removed nodes change nothing", async () => {
  await mountTF(inForm(tf({ value: "d" })));
  await ready();
  await page().evaluate(() => {
    window.__removed = { form: document.getElementById("f"), control: document.getElementById("q"), host: document.getElementById("q-host") };
    document.getElementById("fixture").innerHTML = "";
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__removed).catch(() => undefined));
  const before = await lateCallbacks(page());
  await page().evaluate(() => {
    const { form, control } = window.__removed;
    control.value = "late";
    for (const type of ["beforeinput", "input", "change", "focusout", "compositionstart", "compositionend"]) control.dispatchEvent(new Event(type, { bubbles: true }));
    form.dispatchEvent(new Event("reset"));
  });
  await afterTask();
  expect(await lateCallbacks(page())).toBe(before);
  expect(await page().evaluate(() => window.__removed.host.getAttribute("data-ui-state"))).toBe(null);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-115 no key handling and native-event neutrality
// ---------------------------------------------------------------------------

test("TEXT-FIELD-115 editing shortcuts and navigation keys are never intercepted", async () => {
  await mountTF(inForm(tf({ value: "hello world" }) + '<button type="button" id="after-field">x</button>'));
  await ready();
  await page().evaluate(() => {
    window.__prevented = [];
    window.__keyListener = (event) => queueMicrotask(() => window.__prevented.push([event.key, event.defaultPrevented]));
    document.addEventListener("keydown", window.__keyListener);
  });
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      document.removeEventListener("keydown", window.__keyListener);
      delete window.__keyListener;
      delete window.__prevented;
    }),
  );
  await control().focus();
  await clearLog();
  for (const key of ["ControlOrMeta+a", "ArrowLeft", "ArrowRight", "Shift+ArrowLeft", "ArrowUp", "ArrowDown", "Escape", "Tab"]) await page().keyboard.press(key);
  const seen = await page().evaluate(() => window.__prevented);
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.every(([key, prevented]) => prevented === false || key === "Tab")).toBe(true);
  expect((await requests()).length).toBe(0);
  expect((await read()).value).toBe("hello world");
});

test("TEXT-FIELD-115 enhancement leaves the native focus events unchanged", async () => {
  await mountTF(inForm(tf()) + '<input id="plain" name="plain">');
  await ready();
  const trace = (id) =>
    page().evaluate((id) => {
      const input = document.getElementById(id);
      const seen = [];
      for (const type of ["focus", "blur", "focusin", "focusout"]) input.addEventListener(type, () => seen.push(type));
      input.focus();
      input.blur();
      return seen;
    }, id);
  expect(await trace("q")).toEqual(await trace("plain"));
});

test("TEXT-FIELD-115 only the registered ui events are added", async () => {
  await mountTF(inUiForm(tf()));
  await ready();
  await recordSubmits();
  await page().evaluate(() => {
    window.__uiNames = new Set();
    window.__uiProbe = (event) => window.__uiNames.add(event.type);
    for (const type of ["ui-value-request", "ui-value-change", "ui-input-request", "ui-view-change", "ui-open-change", "ui-action"]) document.addEventListener(type, window.__uiProbe);
  });
  suite.trackHostCleanup(() =>
    page().evaluate(() => {
      for (const type of ["ui-value-request", "ui-value-change", "ui-input-request", "ui-view-change", "ui-open-change", "ui-action"]) document.removeEventListener(type, window.__uiProbe);
      delete window.__uiNames;
      delete window.__uiProbe;
    }),
  );
  await control().pressSequentially("abc");
  await activate("Reset");
  await afterTask();
  await activate("Save");
  expect((await page().evaluate(() => [...window.__uiNames])).sort()).toEqual(["ui-value-change", "ui-value-request"]);
});

// ---------------------------------------------------------------------------
// TEXT-FIELD-116 the clear reason (text-field revision 2)
// ---------------------------------------------------------------------------

test("TEXT-FIELD-116 propose with reason clear reaches the request and the change", async () => {
  await mountTF(inForm(tf({ value: "abc" })));
  await ready();
  await host().evaluate((el) => el.propose("", "clear"));
  expect(await logOf()).toEqual(["request:clear:", "value-change:clear:"]);
  expect((await read()).value).toBe("");
  const details = await detailsOf();
  expect(details.map((entry) => entry.detail.reason)).toEqual(["clear", "clear"]);
  expect(details[0].name).toBe("ui-value-request");
  expect(details[1].name).toBe("ui-value-change");
});

test("TEXT-FIELD-116 propose rejects a reason other than command or clear", async () => {
  await mountTF(inForm(tf({ value: "abc" })));
  await ready();
  const thrown = await host().evaluate((el) => {
    try {
      el.propose("x", "input");
      return null;
    } catch (error) {
      return error.name;
    }
  });
  expect(thrown).toBe("TypeError");
  expect((await read()).value).toBe("abc");
  expect(await requests()).toEqual([]);
});
