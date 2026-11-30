// Button family suite. One file, one file-owned page per engine. Every case title
// starts with its requirement ID from the frozen contract (contracts/button.md).
//
// Evidence labels used in titles: "simulated" marks a synthetic event that
// stands in for input Playwright cannot generate (pen, pointercancel, a
// non-primary pointer). Touch cases use Playwright's touch emulation, not a
// device. No assistive-technology evidence is claimed anywhere in this file.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const ELEMENT = "/build/elements/button.js";
const BEHAVIOUR = "/build/behaviours/button.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-button"],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const MODES = ["element", "direct"];
const LABEL = { element: "ui-button", direct: "attachButton" };
const page = () => suite.page;

// ---------------------------------------------------------------------------
// In-page helpers. Installed once per file page; they hold no component state
// between cases (reset() runs at the start of every scene).
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate((behaviour) => {
    if (window.__t) return;
    const ATTRS = {
      pending: "pending",
      result: "result",
      autoFocus: "auto-focus",
      excludeFromTabOrder: "exclude-from-tab-order",
      preventFocusOnPress: "prevent-focus-on-press",
      pendingLabel: "pending-label",
      settledLabel: "settled-label",
    };
    const t = {
      log: [],
      details: [],
      actions: [],
      submits: [],
      mode: "element",
      cur: {},
      handle: undefined,
      statusSelector: undefined,
      reset() {
        t.log = [];
        t.details = [];
        t.actions = [];
        t.submits = [];
        t.cur = {};
        t.handle = undefined;
        t.statusSelector = undefined;
      },
      press(d) {
        t.details.push(d);
        t.log.push(`${d.phase}:${d.pointerType}${d.pressed === undefined ? "" : `:${d.pressed}`}`);
      },
      action(d) {
        t.actions.push({ id: d.id, pointerType: d.pointerType, shiftKey: d.originalEvent.shiftKey, altKey: d.originalEvent.altKey, metaKey: d.originalEvent.metaKey });
        t.log.push(`action:${d.pointerType}`);
      },
      watch(host) {
        host.addEventListener("ui-press", (e) => t.press(e.detail));
        host.addEventListener("ui-action", (e) => t.action(e.detail));
      },
      options() {
        const o = { ...t.cur, onAction: (d) => t.action(d), onPressPhase: (d) => t.press(d) };
        if (t.statusSelector) o.status = document.querySelector(t.statusSelector);
        return o;
      },
      async attach(selector, options, statusSelector) {
        const { attachButton } = await import(behaviour);
        t.mode = "direct";
        t.cur = { ...options };
        t.statusSelector = statusSelector;
        t.handle = attachButton(document.querySelector(selector), t.options());
      },
      set(patch) {
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) delete t.cur[key];
          else t.cur[key] = value;
        }
        if (t.mode === "direct") {
          t.handle.update(t.options());
          return;
        }
        const host = document.getElementById("host");
        for (const [key, name] of Object.entries(ATTRS)) {
          if (!(key in patch)) continue;
          const value = patch[key];
          if (value === undefined || value === false) host.removeAttribute(name);
          else host.setAttribute(name, value === true ? "" : String(value));
        }
      },
      destroy() {
        t.handle?.destroy();
        t.handle = undefined;
      },
      form(selector) {
        const form = document.querySelector(selector);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const s = event.submitter;
          t.submits.push({
            submitter: s?.id ?? null,
            entries: [...new FormData(form, s)],
            overrides: s && { action: s.formAction, method: s.formMethod, enctype: s.formEnctype, target: s.formTarget, noValidate: s.formNoValidate },
          });
          t.log.push("submit");
        });
      },
    };
    window.__t = t;
  }, BEHAVIOUR);
}

const BTN = (attributes = "") => `<button type="button" id="b" data-ui-part="button" ${attributes}>Save</button>`;
const STATUS = `<span id="status" data-ui-part="status"></span>`;
const ATTRIBUTE_FOR = {
  pending: (v) => (v ? "pending" : ""),
  result: (v) => (v ? `result="${v}"` : ""),
  autoFocus: (v) => (v ? "auto-focus" : ""),
  excludeFromTabOrder: (v) => (v ? "exclude-from-tab-order" : ""),
  preventFocusOnPress: (v) => (v ? "prevent-focus-on-press" : ""),
  pendingLabel: (v) => (v ? `pending-label="${v}"` : ""),
  settledLabel: (v) => (v ? `settled-label="${v}"` : ""),
};
const attributesFor = (options) =>
  Object.entries(options)
    .map(([key, value]) => ATTRIBUTE_FOR[key]?.(value) ?? "")
    .join(" ");

/**
 * Mount one scene in either mode. `button` is the native button markup (default
 * BTN()); `before`/`after` are markup outside the component; `status` adds a
 * status part; `form` wraps the component in <form id="f"> with that markup in
 * front of it. Element scenes express `opts` as attributes, direct scenes pass
 * them to attachButton; both log presses and actions into window.__t.log.
 */
async function scene(mode, o = {}) {
  const opts = o.opts ?? {};
  const button = o.button ?? BTN();
  const status = o.status ? STATUS : "";
  const inner =
    mode === "element"
      ? `<ui-button id="host" ${attributesFor(opts)}>${button}${status}</ui-button>`
      : `<div id="wrap">${button}${status}</div>`;
  const wrapped = o.wrap ? o.wrap(inner) : inner;
  const body = o.form === undefined ? wrapped : `<form id="f">${o.form}${wrapped}</form>`;
  await suite.mount(`${o.before ?? ""}${body}${o.after ?? ""}`, o.init);
  await helpers();
  await page().evaluate(() => window.__t.reset());
  const forms = [...(o.form !== undefined ? ["#f"] : []), ...(o.forms ?? [])];
  for (const selector of forms) await page().evaluate((s) => window.__t.form(s), selector);
  if (mode === "element") {
    await page().evaluate(() => {
      window.__t.mode = "element";
      window.__t.watch(document.getElementById("host"));
    });
  } else {
    await page().evaluate(([selector, options, statusSelector]) => window.__t.attach(selector, options, statusSelector), ["#b", opts, o.status ? "#status" : undefined]);
  }
}

/** Run `fn` and always destroy a direct attachment afterwards so the ledger check sees a released case. */
async function guarded(fn) {
  try {
    await fn();
  } finally {
    if (!page().isClosed()) await page().evaluate(() => window.__t?.destroy()).catch(() => undefined);
  }
}
function each(id, title, fn, modes = MODES) {
  for (const mode of modes) {
    const suffix = modes.length > 1 ? ` (${LABEL[mode]})` : mode === "direct" ? " (attachButton)" : "";
    test(`${id} ${title}${suffix}`, () => guarded(() => fn(mode)));
  }
}
function one(id, title, fn) {
  test(`${id} ${title}`, () => guarded(fn));
}

const button = () => page().locator("#b");
// A real browser task boundary (MessageChannel, not a timer, so the paused clock does not matter).
// Firefox dispatches a form's submit event after the click that caused it has returned.
const tick = () =>
  page().evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(0);
      });
  });
const log = async () => {
  await tick();
  return page().evaluate(() => window.__t.log.slice());
};
const clearLog = () => page().evaluate(() => {
  window.__t.log = [];
  window.__t.details = [];
  window.__t.actions = [];
});
const patch = (values) => page().evaluate((v) => window.__t.set(v), values);
const read = () =>
  page().evaluate(() => {
    const b = document.getElementById("b");
    return {
      activity: b.getAttribute("data-ui-activity"),
      result: b.getAttribute("data-ui-result"),
      state: b.getAttribute("data-ui-state"),
      aria: b.getAttribute("aria-disabled"),
      tabindex: b.getAttribute("tabindex"),
      type: b.getAttribute("type"),
    };
  });
const active = () => page().evaluate(() => document.activeElement?.id ?? document.activeElement?.localName);
const count = (entries, prefix) => entries.filter((entry) => entry.startsWith(prefix)).length;
const engine = () => test.info().project.name;
// Engine difference: WebKit on macOS does not put buttons in the Tab order (Safari reaches them with Option+Tab).
const TAB = () => (engine() === "webkit" ? "Alt+Tab" : "Tab");

async function centre() {
  const box = await button().boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}
async function mouseDownInside() {
  const { x, y } = await pressDown(button());
  return { x, y };
}

/** A press at the centre of the button with the real mouse (works on pending buttons, which Playwright treats as aria-disabled). */
/**
 * A real mouse press at the centre of `target` (default: the button under test). This does not use Playwright's
 * locator click: that needs an enabled element (a pending button counts as aria-disabled) and installs a hit-target
 * interceptor in the page, which in WebKit occasionally reports an uncaught "non-finite" error from its own
 * elementsFromPoint call and fails the case's cleanup. Plain mouse input has neither problem.
 */
async function pressDown(target, { release = false } = {}) {
  await expect(target).toBeVisible();
  const element = await target.elementHandle();
  for (let attempt = 0; attempt < 6; attempt++) {
    const box = await target.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    // Does the page see this press reach the target, and (for a full click on a button that can click) its click?
    const expectClick = release && (await element.evaluate((el) => !el.matches(":disabled")));
    await page().evaluate((el) => {
      window.__press = { down: false, click: false };
      const watch = (type, key) => {
        const listener = (e) => {
          if (e.composedPath().includes(el)) window.__press[key] = true;
        };
        document.addEventListener(type, listener, true);
        return () => document.removeEventListener(type, listener, true);
      };
      const stops = [watch("pointerdown", "down"), watch("click", "click")];
      window.__pressStop = () => {
        for (const stop of stops) stop();
      };
    }, element);
    await page().mouse.move(x, y);
    await page().mouse.down();
    if (release) await page().mouse.up();
    // Engines occasionally lose or misroute synthesised mouse input that arrives straight after a mount (seen in
    // WebKit and Firefox under load). If the page did not see the press (or the click that completes it) on the
    // target, nothing can have been activated, so the press is repeated. A press the page did see is never repeated.
    const key = expectClick ? "click" : "down";
    const seen = await expect.poll(() => page().evaluate((k) => window.__press[k], key), { timeout: 700 }).toBe(true).then(() => true, () => false);
    await page().evaluate(() => window.__pressStop());
    if (seen) return { x, y, box };
    if (!release) await page().mouse.up();
    await page().mouse.move(x + 200, y + 150, { steps: 3 });
  }
  throw new Error("The page received no press on the target from six real mouse presses");
}
async function clickOn(target) {
  await pressDown(target, { release: true });
}
const clickAt = () => clickOn(button());
/** Keyboard activation of the button under test (Enter on the focused button). Used where the pointer is not the subject. */
async function enterOn(target) {
  await target.focus();
  await page().keyboard.press("Enter");
}
async function activate() {
  await button().focus();
  await page().keyboard.press("Enter");
}
const submits = async () => {
  await tick();
  return page().evaluate(() => window.__t.submits.slice());
};
const SUBMIT = (attributes = "") => `<button type="submit" id="b" name="intent" value="save" data-ui-part="button" ${attributes}>Save</button>`;
const NAME_INPUT = `<input name="name" value="Ada" aria-label="Name">`;

const ENTER_CLICK = ["start:keyboard", "change:keyboard:true", "action:keyboard", "up:keyboard", "end:keyboard", "change:keyboard:false"];
const MOUSE_CLICK = ["start:mouse", "change:mouse:true", "up:mouse", "end:mouse", "change:mouse:false", "action:mouse"];

// ===========================================================================
// BUTTON-001 activation
// ===========================================================================
each("BUTTON-001", "mouse click gives one action after the full press sequence", async (mode) => {
  await scene(mode);
  await clickAt();
  expect(await log()).toEqual(MOUSE_CLICK);
  expect(await read()).toMatchObject({ activity: "idle", result: "none", state: null });
});

each("BUTTON-001", "Enter gives one action on keydown", async (mode) => {
  await scene(mode);
  await button().focus();
  await page().keyboard.press("Enter");
  expect(await log()).toEqual(["start:keyboard", "change:keyboard:true", "action:keyboard", "up:keyboard", "end:keyboard", "change:keyboard:false"]);
});

each("BUTTON-001", "Space gives one action on keyup", async (mode) => {
  await scene(mode);
  await button().focus();
  await page().keyboard.down("Space");
  expect(await log()).toEqual(["start:keyboard", "change:keyboard:true"]);
  await page().keyboard.up("Space");
  expect(await log()).toEqual(["start:keyboard", "change:keyboard:true", "up:keyboard", "end:keyboard", "change:keyboard:false", "action:keyboard"]);
});

each("BUTTON-001", "touch tap gives one action labelled touch", async (mode) => {
  await scene(mode);
  await button().tap();
  const entries = await log();
  expect(entries).toEqual(["start:touch", "change:touch:true", "up:touch", "end:touch", "change:touch:false", "action:touch"]);
});

each("BUTTON-001", "programmatic click gives one virtual action", async (mode) => {
  await scene(mode);
  await page().evaluate(() => document.getElementById("b").click());
  expect(await log()).toEqual(["action:virtual"]);
});

one("BUTTON-001", "label activation gives one virtual action", async () => {
  await scene("element", { before: `<label for="b" id="label">Label for save</label>` });
  await clickOn(page().locator("#label"));
  expect(await log()).toEqual(["action:virtual"]);
});

one("BUTTON-001", "held Enter activates once", async () => {
  await scene("element");
  await button().focus();
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.up("Enter");
  const entries = await log();
  expect([count(entries, "start:"), count(entries, "end:"), count(entries, "action:")]).toEqual([1, 1, 1]);
});

one("BUTTON-001", "held Space activates once on release", async () => {
  await scene("element");
  await button().focus();
  await page().keyboard.down("Space");
  await page().keyboard.down("Space");
  await page().keyboard.down("Space");
  expect(count(await log(), "action:")).toBe(0);
  await page().keyboard.up("Space");
  const entries = await log();
  expect([count(entries, "start:"), count(entries, "end:"), count(entries, "action:")]).toEqual([1, 1, 1]);
});

one("BUTTON-001", "Space and Enter do not scroll the page", async () => {
  // Platform observation: the fixture is made taller than the viewport with plain content.
  const filler = Array.from({ length: 120 }, (_, i) => `<p>Line ${i}</p>`).join("");
  await scene("element", { before: filler });
  await button().focus();
  const before = await page().evaluate(() => window.scrollY);
  await page().keyboard.press("Space");
  await page().keyboard.press("Enter");
  expect(await page().evaluate(() => window.scrollY)).toBe(before);
  expect(count(await log(), "action:")).toBe(2);
});

one("BUTTON-001", "secondary and middle mouse buttons do not activate", async () => {
  await scene("element");
  await button().click({ button: "right" });
  await button().click({ button: "middle" });
  expect(await log()).toEqual([]);
});

one("BUTTON-001", "double click gives two actions", async () => {
  await scene("element");
  await button().dblclick();
  const entries = await log();
  expect([count(entries, "start:"), count(entries, "action:mouse")]).toEqual([2, 2]);
});

one("BUTTON-001", "modifier clicks give one action with modifier flags", async () => {
  await scene("element");
  // Control is not used: ctrl+click is a context-menu gesture on macOS engines and sends no click.
  for (const modifier of ["Shift", "Alt", "Meta"]) {
    await clearLog();
    await button().click({ modifiers: [modifier] });
    const flags = await page().evaluate(() => ({ phase: window.__t.details[0], action: window.__t.actions }));
    const key = { Shift: "shiftKey", Alt: "altKey", Meta: "metaKey" }[modifier];
    expect(flags.action).toHaveLength(1);
    expect(flags.action[0][key]).toBe(true);
    expect(flags.phase[key]).toBe(true);
  }
});

// ===========================================================================
// BUTTON-002 press path
// ===========================================================================
each("BUTTON-002", "leaving and re-entering before release still activates", async (mode) => {
  await scene(mode);
  const { x, y, box } = await centre();
  await mouseDownInside();
  await expect(button()).toHaveAttribute("data-ui-state", "pressed");
  await page().mouse.move(box.x + box.width + 120, y, { steps: 4 });
  await expect(button()).not.toHaveAttribute("data-ui-state", /pressed/);
  await page().mouse.move(x, y, { steps: 4 });
  await expect(button()).toHaveAttribute("data-ui-state", "pressed");
  await page().mouse.up();
  expect(await log()).toEqual([
    "start:mouse",
    "change:mouse:true",
    "change:mouse:false",
    "change:mouse:true",
    "up:mouse",
    "end:mouse",
    "change:mouse:false",
    "action:mouse",
  ]);
});

each("BUTTON-002", "release outside the button cancels activation", async (mode) => {
  await scene(mode);
  const { y, box } = await centre();
  await mouseDownInside();
  await page().mouse.move(box.x + box.width + 120, y, { steps: 4 });
  await page().mouse.up();
  expect(await log()).toEqual(["start:mouse", "change:mouse:true", "change:mouse:false", "end:mouse"]);
  expect(await read()).toMatchObject({ state: null });
});

each("BUTTON-002", "press begun elsewhere reports up only", async (mode) => {
  await scene(mode);
  const { x, y } = await centre();
  const sentinel = await page().locator("#before-fixture").boundingBox();
  await page().mouse.move(sentinel.x + 4, sentinel.y + 4);
  await page().mouse.down();
  await page().mouse.move(x, y, { steps: 5 });
  await page().mouse.up();
  expect(await log()).toEqual(["up:mouse"]);
});

each("BUTTON-002", "simulated touch pointercancel ends the press without activating", async (mode) => {
  await scene(mode);
  await page().evaluate(() => {
    const b = document.getElementById("b");
    const r = b.getBoundingClientRect();
    const init = { pointerId: 41, pointerType: "touch", isPrimary: true, button: 0, bubbles: true, cancelable: true, clientX: r.left + 3, clientY: r.top + 3 };
    b.dispatchEvent(new PointerEvent("pointerdown", init));
    document.dispatchEvent(new PointerEvent("pointercancel", init));
  });
  expect(await log()).toEqual(["start:touch", "change:touch:true", "end:touch", "change:touch:false"]);
  expect(await read()).toMatchObject({ state: null });
});

one("BUTTON-002", "simulated mouse pointercancel ends the press", async () => {
  // The browser's own mouse sequence continues after a synthetic cancel, so only the
  // press phases at the moment of cancellation are asserted.
  await scene("element");
  await page().evaluate(() => {
    document.getElementById("b").addEventListener("pointerdown", (e) => (window.__t.pid = e.pointerId), true);
  });
  await mouseDownInside();
  await expect(button()).toHaveAttribute("data-ui-state", "pressed");
  await page().evaluate(() => document.dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.__t.pid, bubbles: true })));
  expect(await log()).toEqual(["start:mouse", "change:mouse:true", "end:mouse", "change:mouse:false"]);
  await expect(button()).not.toHaveAttribute("data-ui-state", /pressed/);
  await page().mouse.up();
});

one("BUTTON-002", "simulated pen press is labelled pen", async () => {
  await scene("element");
  await page().evaluate(() => {
    const b = document.getElementById("b");
    const r = b.getBoundingClientRect();
    const init = { pointerId: 52, pointerType: "pen", isPrimary: true, button: 0, bubbles: true, cancelable: true, clientX: r.left + 3, clientY: r.top + 3 };
    b.dispatchEvent(new PointerEvent("pointerdown", init));
    b.dispatchEvent(new PointerEvent("pointerup", init));
  });
  expect(await log()).toEqual(["start:pen", "change:pen:true", "up:pen", "end:pen", "change:pen:false"]);
});

one("BUTTON-002", "simulated non-primary pointer is ignored", async () => {
  await scene("element");
  await page().evaluate(() => {
    const b = document.getElementById("b");
    b.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 63, pointerType: "touch", isPrimary: false, button: 0, bubbles: true }));
  });
  expect(await log()).toEqual([]);
});

one("BUTTON-002", "blur during a Space press cancels it", async () => {
  await scene("element");
  await button().focus();
  await page().keyboard.down("Space");
  await page().evaluate(() => document.getElementById("before-fixture").focus());
  await page().keyboard.up("Space");
  expect(await log()).toEqual(["start:keyboard", "change:keyboard:true", "end:keyboard", "change:keyboard:false"]);
  expect(await read()).toMatchObject({ state: null });
});

// ===========================================================================
// BUTTON-003 disabled and pending
// ===========================================================================
each("BUTTON-003", "pending applied during a mouse press prevents activation", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: SUBMIT() });
  await mouseDownInside();
  await patch({ pending: true });
  expect(await log()).toEqual(["start:mouse", "change:mouse:true", "end:mouse", "change:mouse:false"]);
  await page().mouse.up();
  expect(await log()).toEqual(["start:mouse", "change:mouse:true", "end:mouse", "change:mouse:false"]);
  expect(await submits()).toEqual([]);
  expect(await read()).toMatchObject({ activity: "working", aria: "true", state: null });
});

each("BUTTON-003", "disabled applied during a mouse press prevents activation", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: SUBMIT() });
  await mouseDownInside();
  await page().evaluate(() => {
    document.getElementById("b").disabled = true;
  });
  await expect(button()).toHaveAttribute("data-ui-state", "disabled");
  await page().mouse.up();
  expect(await log()).toEqual(["start:mouse", "change:mouse:true", "end:mouse", "change:mouse:false"]);
  expect(await submits()).toEqual([]);
});

one("BUTTON-003", "pending applied during a Space press prevents activation", async () => {
  await scene("element", { form: NAME_INPUT, button: SUBMIT() });
  await button().focus();
  await page().keyboard.down("Space");
  await patch({ pending: true });
  await page().keyboard.up("Space");
  expect(await log()).toEqual(["start:keyboard", "change:keyboard:true", "end:keyboard", "change:keyboard:false"]);
  expect(await submits()).toEqual([]);
  await expect(button()).toBeFocused();
});

each("BUTTON-003", "Enter on a pending button does nothing and keeps focus", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: SUBMIT(), opts: { pending: true } });
  await button().focus();
  await page().keyboard.press("Enter");
  expect(await log()).toEqual([]);
  expect(await submits()).toEqual([]);
  await expect(button()).toBeFocused();
});

one("BUTTON-003", "pending button keeps focus and stays in the tab order", async () => {
  await scene("element");
  await button().focus();
  await patch({ pending: true });
  await expect(button()).toBeFocused();
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(TAB());
  await expect(button()).toBeFocused();
  await expect(page().getByRole("button", { name: "Save" })).toHaveCount(1);
  expect(await read()).toMatchObject({ aria: "true", tabindex: null });
});

each("BUTTON-003", "clicking a pending button does nothing", async (mode) => {
  await scene(mode, { opts: { pending: true } });
  await clickAt();
  expect(await log()).toEqual([]);
});

each("BUTTON-003", "disabled button is inert and skipped by Tab", async (mode) => {
  await scene(mode, { button: BTN("disabled") });
  await clickAt();
  expect(await log()).toEqual([]);
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(TAB());
  expect(await active()).toBe("after-fixture");
  await button().evaluate((b) => b.focus());
  expect(await active()).not.toBe("b");
  await expect(button()).toHaveAttribute("data-ui-state", "disabled");
});

one("BUTTON-003", "press begun while pending but released after it clears still activates", async () => {
  // Recorded consequence of D-006 (O-6): the native click is the activation authority.
  await scene("element", { opts: { pending: true } });
  await mouseDownInside();
  await patch({ pending: false });
  await page().mouse.up();
  expect(await log()).toEqual(["up:mouse", "action:virtual"]);
});

// ===========================================================================
// BUTTON-004 native form behaviour
// ===========================================================================
each("BUTTON-004", "submit button keeps submitter name and value", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: SUBMIT() });
  await clickAt();
  expect(await log()).toEqual([...MOUSE_CLICK, "submit"]);
  const [submit] = await submits();
  expect(submit.submitter).toBe("b");
  expect(submit.entries).toEqual([
    ["name", "Ada"],
    ["intent", "save"],
  ]);
  expect((await read()).type).toBe("submit");
});

one("BUTTON-004", "each submit button contributes only its own entry", async () => {
  const other = `<button type="submit" id="other" name="intent" value="other">Other</button>`;
  await scene("element", { form: `${NAME_INPUT}${other}`, button: SUBMIT() });
  await enterOn(page().locator("#other"));
  await activate();
  const entries = (await submits()).map((s) => s.entries.filter(([name]) => name === "intent"));
  expect(entries).toEqual([[["intent", "other"]], [["intent", "save"]]]);
});

each("BUTTON-004", "reset button resets the form without submitting", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: `<button type="reset" id="b" data-ui-part="button">Reset</button>` });
  await page().getByLabel("Name").fill("Grace");
  await activate();
  await expect(page().getByLabel("Name")).toHaveValue("Ada");
  expect(await submits()).toEqual([]);
  expect(count(await log(), "action:")).toBe(1);
});

each("BUTTON-004", "ordinary button does not submit", async (mode) => {
  await scene(mode, { form: NAME_INPUT });
  await page().getByLabel("Name").fill("Grace");
  await activate();
  expect(await submits()).toEqual([]);
  await expect(page().getByLabel("Name")).toHaveValue("Grace");
  expect(count(await log(), "action:")).toBe(1);
});

each("BUTTON-004", "a typeless button defaults to type button and destroy restores the absent attribute", async (mode) => {
  const typeless = `<button id="b" data-ui-part="button">Save</button>`;
  await scene(mode, { form: NAME_INPUT, button: typeless });
  expect((await read()).type).toBe("button");
  await activate();
  expect(await submits()).toEqual([]);
  expect(count(await log(), "action:")).toBe(1);
  // Hold the node, then end the attachment: removal for the element, destroy() for the direct case.
  const restored = await page().evaluate((m) => {
    const b = document.getElementById("b");
    if (m === "element") document.getElementById("host").remove();
    else window.__t.destroy();
    return b.hasAttribute("type");
  }, mode);
  expect(restored).toBe(false);
});

one("BUTTON-004", "an explicit type is never rewritten", async () => {
  await scene("element", { form: NAME_INPUT, button: SUBMIT() });
  expect((await read()).type).toBe("submit");
  await clearLog();
  await scene("element", { form: NAME_INPUT, button: `<button type="reset" id="b" data-ui-part="button">Reset</button>` });
  expect((await read()).type).toBe("reset");
});

one("BUTTON-004", "button associated with an external form submits it", async () => {
  const external = `<form id="ext"><input name="n" value="x" aria-label="External"></form>`;
  await scene("element", { before: external, forms: ["#ext"], button: `<button type="submit" form="ext" id="b" name="intent" value="go" data-ui-part="button">Go</button>` });
  await activate();
  const [submit] = await submits();
  expect(submit.submitter).toBe("b");
  expect(submit.entries).toEqual([
    ["n", "x"],
    ["intent", "go"],
  ]);
});

const OVERRIDES = `formaction="/elsewhere" formmethod="post" formenctype="multipart/form-data" formtarget="_blank"`;
one("BUTTON-004", "form overrides stay native and formnovalidate bypasses validation", async () => {
  const required = `<input name="r" required aria-label="Required">`;
  await scene("element", { form: required, button: SUBMIT(`${OVERRIDES} formnovalidate`) });
  await page().evaluate(() => {
    window.__t.invalid = 0;
    document.querySelector("input[name=r]").addEventListener("invalid", () => window.__t.invalid++);
  });
  await activate();
  const [submit] = await submits();
  expect(submit.overrides).toMatchObject({ method: "post", enctype: "multipart/form-data", target: "_blank", noValidate: true });
  expect(submit.overrides.action).toMatch(/\/elsewhere$/);
  expect(await page().evaluate(() => window.__t.invalid)).toBe(0);
  const attributes = await page().evaluate(() => Object.fromEntries([...document.getElementById("b").attributes].filter((a) => !a.name.startsWith("data-ui")).map((a) => [a.name, a.value])));
  expect(attributes).toEqual({ type: "submit", id: "b", name: "intent", value: "save", formaction: "/elsewhere", formmethod: "post", formenctype: "multipart/form-data", formtarget: "_blank", formnovalidate: "" });
});

one("BUTTON-004", "an invalid form blocks a submit button without formnovalidate", async () => {
  await scene("element", { form: `<input name="r" required aria-label="Required">`, button: SUBMIT() });
  await page().evaluate(() => {
    window.__t.invalid = 0;
    document.querySelector("input[name=r]").addEventListener("invalid", () => window.__t.invalid++);
  });
  await activate();
  expect(await submits()).toEqual([]);
  expect(await page().evaluate(() => window.__t.invalid)).toBe(1);
  expect(count(await log(), "action:")).toBe(1);
  // Engine difference (Firefox): a blocked submission opens a native validation bubble that swallows mouse input
  // over part of the page until the invalid control loses focus. Dismiss it before the next case.
  await page().evaluate(() => document.activeElement?.blur());
});

one("BUTTON-004", "disabled submit button does not submit", async () => {
  await scene("element", { form: NAME_INPUT, button: SUBMIT("disabled") });
  await clickAt();
  expect(await submits()).toEqual([]);
  expect(await log()).toEqual([]);
});

each("BUTTON-004", "pending submit button does not submit", async (mode) => {
  await scene(mode, { form: NAME_INPUT, button: SUBMIT(), opts: { pending: true } });
  await activate();
  expect(await submits()).toEqual([]);
  await patch({ pending: false });
  await activate();
  const entries = await submits();
  expect(entries).toHaveLength(1);
  expect(entries[0].submitter).toBe("b");
});

one("BUTTON-004", "implicit submission is blocked while pending", async () => {
  const text = `<input type="text" id="q" name="q" aria-label="Query">`;
  await scene("element", { form: text, button: SUBMIT(), opts: { pending: true } });
  await page().locator("#q").focus();
  await page().keyboard.press("Enter");
  expect(await submits()).toEqual([]);
  expect(await log()).toEqual([]);
});

one("BUTTON-004", "implicit submission gives one submit and one virtual action when not pending", async () => {
  const text = `<input type="text" id="q" name="q" aria-label="Query">`;
  await scene("element", { form: text, button: SUBMIT() });
  await page().locator("#q").focus();
  await page().keyboard.press("Enter");
  expect(await submits()).toHaveLength(1);
  expect(await log()).toEqual(["action:virtual", "submit"]);
});

one("BUTTON-004", "pending reset button does not reset", async () => {
  await scene("element", { form: NAME_INPUT, button: `<button type="reset" id="b" data-ui-part="button">Reset</button>`, opts: { pending: true } });
  await page().getByLabel("Name").fill("Grace");
  await activate();
  await expect(page().getByLabel("Name")).toHaveValue("Grace");
});

each("BUTTON-004", "controller writes no native form attribute", async (mode) => {
  const markup = `<button type="submit" id="b" name="intent" value="save" form="f" class="ui-button" aria-label="Save now" formaction="/x" data-ui-part="button">Save</button>`;
  const attributes = () =>
    page().evaluate(() => Object.fromEntries([...window.__t.node.attributes].filter((a) => !a.name.startsWith("data-ui")).map((a) => [a.name, a.value])));
  await scene(mode, { form: NAME_INPUT, button: markup, opts: { pending: true } });
  await page().evaluate(() => {
    window.__t.node = document.getElementById("b");
  });
  const expected = { type: "submit", id: "b", name: "intent", value: "save", form: "f", class: "ui-button", "aria-label": "Save now", formaction: "/x", "aria-disabled": "true" };
  expect(await attributes()).toEqual(expected);
  await patch({ pending: false });
  const { "aria-disabled": _pending, ...native } = expected;
  expect(await attributes()).toEqual(native);
  await page().evaluate((m) => (m === "element" ? document.getElementById("host").remove() : window.__t.destroy()), mode);
  expect(await attributes()).toEqual(native);
});

one("BUTTON-004", "popover invoker follows the cancelled click while pending", async () => {
  const popover = `<div id="pop" popover="manual">Popover content</div>`;
  await scene("element", { after: popover, button: BTN('popovertarget="pop"') });
  const open = () => page().evaluate(() => document.getElementById("pop").matches(":popover-open"));
  await clickAt();
  expect(await open()).toBe(true);
  await clickAt();
  expect(await open()).toBe(false);
  await patch({ pending: true });
  await clickAt();
  expect(await open()).toBe(false);
});

// ===========================================================================
// BUTTON-005 focus policies
// ===========================================================================
const STATES = ["enabled", "disabled", "pending"];
for (const autoFocus of [false, true]) {
  for (const excludeFromTabOrder of [false, true]) {
    for (const preventFocusOnPress of [false, true]) {
      for (const state of STATES) {
        one("BUTTON-005", `focus policy autoFocus=${autoFocus} excludeFromTabOrder=${excludeFromTabOrder} preventFocusOnPress=${preventFocusOnPress} state=${state}`, async () => {
          const opts = { autoFocus, excludeFromTabOrder, preventFocusOnPress, pending: state === "pending" };
          await scene("element", { opts, button: BTN(state === "disabled" ? "disabled" : "") });
          const usable = state !== "disabled";
          const sentinel = () => page().locator("#before-fixture").focus();
          // After mount: autoFocus focuses a usable button once.
          expect(await active()).toBe(autoFocus && usable ? "b" : "before-fixture");
          expect((await read()).tabindex).toBe(excludeFromTabOrder ? "-1" : null);
          // Tab order.
          await sentinel();
          await page().keyboard.press(TAB());
          expect(await active()).toBe(!excludeFromTabOrder && usable ? "b" : "after-fixture");
          // The focus command works for excluded and pending buttons, not for a disabled one.
          await sentinel();
          await page().evaluate(() => document.getElementById("host").focus());
          expect(await active()).toBe(usable ? "b" : "before-fixture");
          // Pointer press.
          await sentinel();
          await clickAt();
          if (!usable) expect(await active()).not.toBe("b"); // a disabled button never takes focus (the click may still blur the sentinel)
          else if (preventFocusOnPress) expect(await active()).toBe("before-fixture");
          // D-017: WebKit does not focus a button on mouse click. Observed here: it does once the button
          // carries a tabindex attribute, which excludeFromTabOrder writes.
          else if (engine() === "webkit" && !excludeFromTabOrder) expect(await active()).not.toBe("b");
          else expect(await active()).toBe("b");
          // Keyboard activation through programmatic focus.
          if (usable) {
            await page().evaluate(() => document.getElementById("b").focus());
            await page().keyboard.press("Enter");
          }
          const actions = count(await log(), "action:");
          expect(actions).toBe(state === "enabled" ? 2 : 0);
        });
      }
    }
  }
}

each("BUTTON-005", "attachButton honours autoFocus", async (mode) => {
  await scene(mode, { opts: { autoFocus: true } });
  expect(await active()).toBe("b");
}, ["direct"]);

each("BUTTON-005", "attachButton honours excludeFromTabOrder", async (mode) => {
  await scene(mode, { opts: { excludeFromTabOrder: true } });
  expect((await read()).tabindex).toBe("-1");
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(TAB());
  expect(await active()).toBe("after-fixture");
  await page().evaluate(() => window.__t.handle.focus());
  expect(await active()).toBe("b");
}, ["direct"]);

each("BUTTON-005", "attachButton honours preventFocusOnPress", async (mode) => {
  await scene(mode, { opts: { preventFocusOnPress: true } });
  await page().locator("#before-fixture").focus();
  await clickAt();
  expect(await active()).toBe("before-fixture");
  expect(count(await log(), "action:")).toBe(1);
}, ["direct"]);

one("BUTTON-005", "autoFocus ignores later updates", async () => {
  await scene("element");
  await page().locator("#before-fixture").focus();
  await patch({ autoFocus: true });
  expect(await active()).toBe("before-fixture");
});

one("BUTTON-005", "autoFocus does not repeat when the element is reconnected", async () => {
  await scene("element", { opts: { autoFocus: true } });
  expect(await active()).toBe("b");
  await page().locator("#before-fixture").focus();
  await page().evaluate(() => {
    const host = document.getElementById("host");
    host.remove();
    document.getElementById("fixture").append(host);
  });
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await active()).toBe("before-fixture");
});

one("BUTTON-005", "autoFocus applies to a newly created element", async () => {
  await scene("element", { opts: { autoFocus: true } });
  expect(await active()).toBe("b");
  await page().locator("#before-fixture").focus();
  await scene("element", { opts: { autoFocus: true } });
  expect(await active()).toBe("b");
});

one("BUTTON-005", "excludeFromTabOrder restores a host tabindex", async () => {
  await scene("element", { button: BTN('tabindex="3"'), opts: { excludeFromTabOrder: true } });
  expect((await read()).tabindex).toBe("-1");
  await patch({ excludeFromTabOrder: false });
  expect((await read()).tabindex).toBe("3");
});

one("BUTTON-005", "excludeFromTabOrder removes the attribute when the host had none", async () => {
  await scene("element", { opts: { excludeFromTabOrder: true } });
  expect((await read()).tabindex).toBe("-1");
  await patch({ excludeFromTabOrder: false });
  expect((await read()).tabindex).toBe(null);
});

one("BUTTON-005", "preventFocusOnPress still activates", async () => {
  await scene("element", { opts: { preventFocusOnPress: true } });
  await page().locator("#before-fixture").focus();
  await clickAt();
  expect(await log()).toEqual(MOUSE_CLICK);
  expect(await active()).toBe("before-fixture");
  await clearLog();
  await page().evaluate(() => document.getElementById("b").focus());
  await page().keyboard.press("Enter");
  expect(count(await log(), "action:keyboard")).toBe(1);
});

// ===========================================================================
// BUTTON-006 pending and result
// ===========================================================================
each("BUTTON-006", "host success is projected independently of activity", async (mode) => {
  await scene(mode);
  await activate();
  expect(await read()).toMatchObject({ activity: "idle", result: "none", aria: null });
  await patch({ pending: true });
  expect(await read()).toMatchObject({ activity: "working", result: "none", aria: "true" });
  await patch({ result: "success" });
  expect(await read()).toMatchObject({ activity: "working", result: "none" });
  await patch({ pending: false });
  expect(await read()).toMatchObject({ activity: "idle", result: "success", aria: null });
});

for (const outcome of ["error", "cancelled"]) {
  one("BUTTON-006", `host ${outcome} is projected`, async () => {
    await scene("element");
    await patch({ pending: true });
    await patch({ result: outcome });
    await patch({ pending: false });
    expect(await read()).toMatchObject({ activity: "idle", result: outcome });
  });
}

one("BUTTON-006", "a resolved handler never invents success", async () => {
  await scene("element");
  await page().evaluate(() => {
    document.getElementById("host").addEventListener("ui-action", async () => {
      await Promise.resolve();
      window.__t.done = true;
    });
  });
  await activate();
  await page().waitForFunction(() => window.__t.done === true);
  expect(await read()).toMatchObject({ activity: "idle", result: "none", aria: null });
});

one("BUTTON-006", "a new operation projects result none", async () => {
  await scene("element");
  await patch({ result: "error" });
  expect(await read()).toMatchObject({ activity: "idle", result: "error" });
  await patch({ pending: true });
  expect(await read()).toMatchObject({ activity: "working", result: "none" });
  await patch({ pending: false });
  // The projection is derived from the host's input, so the host clears a stale outcome itself.
  expect(await read()).toMatchObject({ activity: "idle", result: "error" });
  await patch({ result: "none" });
  expect(await read()).toMatchObject({ result: "none" });
});

each("BUTTON-006", "result is withheld while pending", async (mode) => {
  await scene(mode);
  await page().evaluate(() => window.__t.set({ pending: true, result: "success" }));
  expect(await read()).toMatchObject({ activity: "working", result: "none" });
  await patch({ pending: false });
  expect(await read()).toMatchObject({ activity: "idle", result: "success" });
}, ["direct"]);

one("BUTTON-006", "repeated activation is ignored while pending", async () => {
  await scene("element");
  await page().evaluate(() => {
    const host = document.getElementById("host");
    host.addEventListener("ui-action", () => {
      host.setAttribute("pending", "");
      new Promise((resolve) => {
        window.__t.release = resolve;
      }).then(() => host.removeAttribute("pending"));
    });
  });
  await activate();
  await expect(button()).toHaveAttribute("aria-disabled", "true");
  await activate();
  expect(count(await log(), "action:")).toBe(1);
  await page().evaluate(() => window.__t.release());
  await expect(button()).not.toHaveAttribute("aria-disabled", /.*/);
  await activate();
  expect(count(await log(), "action:")).toBe(2);
});

for (const initial of ["absent", "false", "true"]) {
  one("BUTTON-006", `pending restores host aria-disabled (${initial})`, async () => {
    const attribute = initial === "absent" ? "" : `aria-disabled="${initial}"`;
    await scene("element", { button: BTN(attribute) });
    await patch({ pending: true });
    expect((await read()).aria).toBe("true");
    if (initial === "true") {
      // A host edit made while pending is not undone when pending ends.
      await page().evaluate(() => document.getElementById("b").setAttribute("aria-disabled", "false"));
      await patch({ pending: false });
      expect((await read()).aria).toBe("false");
      return;
    }
    await patch({ pending: false });
    expect((await read()).aria).toBe(initial === "absent" ? null : initial);
  });
}

one("BUTTON-006", "an invalid result option throws and leaves the projection unchanged", async () => {
  await scene("element", { opts: { result: "success" } });
  const thrown = await page().evaluate(() => {
    try {
      document.getElementById("host").options = { result: "done" };
      return null;
    } catch (error) {
      return error.constructor.name;
    }
  });
  expect(thrown).toBe("TypeError");
  expect(await read()).toMatchObject({ result: "success" });
  await page().evaluate(() => {
    document.getElementById("host").options = {};
  });
});

one("BUTTON-006", "an invalid result attribute is ignored", async () => {
  await scene("element");
  await patch({ result: "done" });
  expect(await read()).toMatchObject({ result: "none" });
});

// ===========================================================================
// BUTTON-007 markup initialisation, structure and upgrade
// ===========================================================================
/** Consume `n` reported browser errors that match `pattern`; the harness collects them in the page. */
async function expectErrors(pattern, n = 1) {
  let seen = 0;
  await expect.poll(async () => (seen += (await suite.consumeBrowserErrors(pattern)).length)).toBe(n);
}
const ready = () => page().locator("#host").getAttribute("data-ui-ready");
const nativeAttributes = () =>
  page().evaluate(() => Object.fromEntries([...document.getElementById("b").attributes].filter((a) => !a.name.startsWith("data-ui")).map((a) => [a.name, a.value])));

one("BUTTON-007", "markup initialises without a stylesheet", async () => {
  await scene("element", { before: `<p id="desc">Saves your changes</p>`, button: BTN('aria-describedby="desc"') });
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  const named = page().getByRole("button", { name: "Save" });
  await expect(named).toHaveCount(1);
  await expect(named).toHaveAccessibleDescription("Saves your changes");
  expect(await page().evaluate(() => document.getElementById("host").getAttributeNames().sort())).toEqual(["data-ui-ready", "data-ui-root", "id"]);
});

one("BUTTON-007", "a plain native button needs no enhancement", async () => {
  await suite.mount(`<form id="f"><input name="name" value="Ada" aria-label="Name"><button type="submit" id="b" name="intent" value="go">Go</button></form>`);
  await helpers();
  await page().evaluate(() => {
    window.__t.reset();
    window.__t.form("#f");
  });
  await enterOn(page().getByRole("button", { name: "Go" }));
  expect((await submits())[0].entries).toEqual([
    ["name", "Ada"],
    ["intent", "go"],
  ]);
  expect(await page().evaluate(() => document.getElementById("b").getAttributeNames())).toEqual(["type", "id", "name", "value"]);
});

one("BUTTON-007", "element waits for its button part", async () => {
  await suite.mount(`<ui-button id="host"></ui-button>`);
  await helpers();
  await page().evaluate(() => {
    window.__t.reset();
    window.__t.watch(document.getElementById("host"));
  });
  expect(await ready()).toBe("false");
  await page().evaluate((markup) => document.getElementById("host").insertAdjacentHTML("beforeend", markup), BTN());
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  await activate();
  expect(await log()).toEqual(ENTER_CLICK);
});

one("BUTTON-007", "duplicate button parts are reported", async () => {
  await suite.mount(`<ui-button id="host">${BTN()}<button type="button" id="dup" data-ui-part="button">Duplicate</button></ui-button>`);
  await expectErrors(/Expected one button part/);
  expect(await ready()).toBe("false");
  await page().evaluate(() => document.getElementById("dup").remove());
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
});

one("BUTTON-007", "a non-button part is reported", async () => {
  await suite.mount(`<ui-button id="host"><div id="b" data-ui-part="button">Save</div></ui-button>`);
  await expectErrors(/must be a native <button>/);
  expect(await ready()).toBe("false");
});

async function upgradeCase(tag, assign) {
  await suite.mount(`<${tag} id="host" ${assign.attributes ?? ""}>${BTN()}</${tag}>`);
  if (assign.options) {
    await page().evaluate(([name, options]) => {
      document.getElementById("host").options = options;
    }, [tag, assign.options]);
  }
  expect(await ready()).toBe(null);
  await page().evaluate((name) => customElements.define(name, class extends customElements.get("ui-button") {}), tag);
  await helpers();
  await page().evaluate(() => {
    window.__t.reset();
    window.__t.watch(document.getElementById("host"));
  });
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await read()).toMatchObject({ activity: "working", aria: "true" });
  await activate();
  expect(await log()).toEqual([]);
}
one("BUTTON-007", "options assigned before upgrade are recovered", () => upgradeCase("ui-button-pre-1", { options: { pending: true } }));
one("BUTTON-007", "attributes present before upgrade are honoured", () => upgradeCase("ui-button-pre-2", { attributes: "pending" }));

one("BUTTON-007", "explicit options beat attributes and later attribute changes update the field", async () => {
  await scene("element", {
    opts: { pending: true },
    init: (fixture) =>
      fixture.evaluate((root) => {
        root.querySelector("ui-button").options = { pending: false };
      }),
  });
  expect((await read()).activity).toBe("idle");
  await page().evaluate(() => {
    const host = document.getElementById("host");
    host.removeAttribute("pending");
    host.setAttribute("pending", "");
  });
  expect((await read()).activity).toBe("working");
});

one("BUTTON-007", "a new options snapshot falls back to attributes for omitted fields", async () => {
  await scene("element", { opts: { result: "success" } });
  expect((await read()).result).toBe("success");
  await page().evaluate(() => {
    document.getElementById("host").options = { pendingLabel: "x" };
  });
  expect((await read()).result).toBe("success");
  await page().evaluate(() => {
    document.getElementById("host").options = { result: "error" };
  });
  expect((await read()).result).toBe("error");
});

one("BUTTON-007", "accessible name and relationships are untouched", async () => {
  await scene("element", { before: `<p id="d">Details</p>`, button: BTN('aria-label="Save now" aria-describedby="d"') });
  const before = await nativeAttributes();
  await expect(button()).toHaveAccessibleName("Save now");
  await patch({ pending: true });
  await patch({ pending: false });
  expect(await nativeAttributes()).toEqual(before);
  await expect(button()).toHaveAccessibleName("Save now");
  await expect(button()).toHaveAccessibleDescription("Details");
});

// ===========================================================================
// BUTTON-008 updates and part replacement
// ===========================================================================
one("BUTTON-008", "update replaces the complete snapshot", async () => {
  await scene("direct", {
    form: NAME_INPUT,
    button: SUBMIT(),
    opts: { pending: true, result: "success", excludeFromTabOrder: true, preventFocusOnPress: true, pendingLabel: "P", settledLabel: "S" },
  });
  expect(await read()).toMatchObject({ activity: "working", aria: "true", tabindex: "-1" });
  await page().evaluate(() => window.__t.handle.update({}));
  expect(await read()).toMatchObject({ activity: "idle", result: "none", aria: null, tabindex: null });
  await page().locator("#before-fixture").focus();
  await activate();
  // preventFocusOnPress is back to its default and pending no longer blocks: the form submits.
  expect(await submits()).toHaveLength(1);
  expect(await log()).toEqual(["submit"]); // the callbacks were dropped by the empty snapshot: no press or action entries
});

one("BUTTON-008", "element options replacement drops stale fields", async () => {
  await scene("element");
  await page().evaluate(() => {
    document.getElementById("host").options = { pending: true, pendingLabel: "A" };
  });
  expect(await read()).toMatchObject({ activity: "working", aria: "true" });
  await page().evaluate(() => {
    document.getElementById("host").options = { excludeFromTabOrder: true };
  });
  expect(await read()).toMatchObject({ activity: "idle", aria: null, tabindex: "-1" });
});

one("BUTTON-008", "replaced callbacks no longer run", async () => {
  await scene("direct");
  await page().evaluate(() => window.__t.handle.update({ onAction: () => window.__t.log.push("B") }));
  await activate();
  expect(await log()).toEqual(["B"]);
});

one("BUTTON-008", "replacing the button part reattaches", async () => {
  await scene("element");
  await page().evaluate(() => {
    window.__t.old = document.getElementById("b");
    const replacement = document.createElement("button");
    replacement.type = "button";
    replacement.id = "b2";
    replacement.setAttribute("data-ui-part", "button");
    replacement.textContent = "Save";
    window.__t.old.replaceWith(replacement);
  });
  await expect(page().locator("#b2")).toHaveAttribute("data-ui-activity", "idle");
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  const oldAttributes = await page().evaluate(() => window.__t.old.getAttributeNames().filter((n) => /^data-ui-(activity|result|state|root)$/.test(n) || n === "aria-disabled"));
  expect(oldAttributes).toEqual([]);
  await enterOn(page().locator("#b2"));
  expect(await log()).toEqual(ENTER_CLICK);
  await clearLog();
  await page().evaluate(() => window.__t.old.click());
  expect(await log()).toEqual([]);
});

one("BUTTON-008", "adding and removing the status part reattaches", async () => {
  await scene("element", { status: true, opts: { pendingLabel: "Saving", settledLabel: "Saved" } });
  const text = (selector) => page().evaluate((s) => document.querySelector(s)?.textContent ?? null, selector);
  await button().focus();
  await patch({ pending: true });
  expect(await text("#status")).toBe("Saving");
  await patch({ pending: false });
  expect(await text("#status")).toBe("Saved");
  await page().evaluate(() => {
    window.__t.oldStatus = document.getElementById("status");
    const next = document.createElement("span");
    next.id = "status2";
    next.setAttribute("data-ui-part", "status");
    window.__t.oldStatus.replaceWith(next);
  });
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await page().evaluate(() => [window.__t.oldStatus.textContent, window.__t.oldStatus.getAttribute("role")])).toEqual(["", null]);
  await button().focus();
  await patch({ pending: true });
  expect(await text("#status2")).toBe("Saving");
  await patch({ pending: false });
  await page().evaluate(() => document.getElementById("status2").remove());
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  await patch({ pending: true });
  await patch({ pending: false });
  expect(await read()).toMatchObject({ activity: "idle" });
});

one("BUTTON-008", "an unrelated update does not interrupt a press", async () => {
  await scene("element");
  await mouseDownInside();
  await patch({ pendingLabel: "x" });
  await page().mouse.up();
  expect(await log()).toEqual(MOUSE_CLICK);
});

one("BUTTON-008", "an invalid update leaves the snapshot unchanged", async () => {
  await scene("direct", { opts: { result: "success" } });
  const thrown = await page().evaluate(() => {
    try {
      window.__t.handle.update({ pending: "yes" });
      return null;
    } catch (error) {
      return error.constructor.name;
    }
  });
  expect(thrown).toBe("TypeError");
  expect(await read()).toMatchObject({ activity: "idle", result: "success" });
  await patch({ pending: true });
  expect((await read()).activity).toBe("working");
});

one("BUTTON-008", "status identity cannot change during an attachment", async () => {
  await scene("direct", { status: true });
  const outcome = await page().evaluate(() => {
    const other = document.createElement("span");
    document.getElementById("wrap").append(other);
    const attempt = (options) => {
      try {
        window.__t.handle.update(options);
        return null;
      } catch (error) {
        return error.constructor.name;
      }
    };
    return [attempt({ status: other }), attempt({ status: null }), attempt({})];
  });
  expect(outcome).toEqual(["TypeError", "TypeError", "TypeError"]);
  await patch({ pending: true });
  expect((await read()).activity).toBe("working");
});

one("BUTTON-008", "content mutation does not duplicate an activation", async () => {
  await scene("element");
  await page().evaluate(() => {
    const b = document.getElementById("b");
    b.addEventListener("click", () => {
      b.textContent = "Saved!";
    });
  });
  await activate();
  expect(count(await log(), "action:")).toBe(1);
  await expect(button()).toHaveText("Saved!");
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
});

// ===========================================================================
// BUTTON-009 no value channel: negative cases
// ===========================================================================
const UI_EVENT_NAMES = [
  "ui-value-request", "ui-value-change", "ui-input-request", "ui-expanded-request", "ui-focus-request", "ui-sort-request",
  "ui-open-request", "ui-open-change", "ui-action", "ui-press", "ui-remove-request", "ui-load-more", "ui-files", "ui-drag-start",
  "ui-drag-move", "ui-drag-end", "ui-drop-enter", "ui-drop-move", "ui-drop-exit", "ui-drop", "ui-column-resize", "ui-toast-change", "ui-view-change",
];
async function watchEverything() {
  await page().evaluate((names) => {
    window.__t.seen = [];
    const handler = (event) => window.__t.seen.push(event.type);
    window.__t.unwatch = () => {
      for (const name of names) document.removeEventListener(name, handler, true);
    };
    for (const name of names) document.addEventListener(name, handler, true);
  }, UI_EVENT_NAMES);
  suite.trackHostCleanup(() => page().evaluate(() => window.__t?.unwatch?.()));
}

each("BUTTON-009", "option updates emit no event", async (mode) => {
  await scene(mode);
  await watchEverything();
  await patch({ pending: true });
  await patch({ result: "success", pendingLabel: "a", settledLabel: "b" });
  await patch({ pending: false });
  await patch({ result: undefined, pendingLabel: undefined, settledLabel: undefined });
  expect(await page().evaluate(() => window.__t.seen)).toEqual([]);
  expect(await log()).toEqual([]);
});

one("BUTTON-009", "only ui-action and ui-press are dispatched", async () => {
  await scene("element");
  await watchEverything();
  await clickAt();
  await activate();
  await patch({ pending: true });
  await activate();
  await patch({ pending: false, result: "success" });
  const names = new Set(await page().evaluate(() => window.__t.seen));
  expect([...names].sort()).toEqual(["ui-action", "ui-press"]);
});

// ===========================================================================
// BUTTON-010 lifecycle: removal, reconnection, stale work, adoption
// ===========================================================================
const hostRemove = () =>
  page().evaluate(() => {
    window.__t.removed = document.getElementById("host");
    window.__t.removed.remove();
  });
const hostAppend = () => page().evaluate(() => document.getElementById("fixture").append(window.__t.removed));
const lateBefore = () => lateCallbacks(page());

one("BUTTON-010", "removal during a mouse press leaves nothing behind", async () => {
  await scene("element");
  const late = await lateBefore();
  await mouseDownInside();
  await hostRemove();
  await page().mouse.up();
  // Removing the element ends the press silently: no `end`, no action.
  expect(await log()).toEqual(["start:mouse", "change:mouse:true"]);
  expect(await lateCallbacks(page())).toBe(late);
});

one("BUTTON-010", "removal during a Space press leaves nothing behind", async () => {
  await scene("element");
  const late = await lateBefore();
  await button().focus();
  await page().keyboard.down("Space");
  await hostRemove();
  await page().keyboard.up("Space");
  // Chromium reports a blur when the focused button is removed, which legitimately ends the press before the
  // element is disconnected; other engines send nothing. Either way there is no release (`up`) and no action.
  const entries = await log();
  expect(entries.slice(0, 2)).toEqual(["start:keyboard", "change:keyboard:true"]);
  expect(entries.filter((e) => /^(up|action)/.test(e))).toEqual([]);
  expect(entries.length === 2 || entries.slice(2).join() === "end:keyboard,change:keyboard:false").toBe(true);
  expect(await lateCallbacks(page())).toBe(late);
});

one("BUTTON-010", "reconnected element works from a clean state", async () => {
  await scene("element");
  await mouseDownInside();
  await hostRemove();
  await page().mouse.up();
  await clearLog();
  await hostAppend();
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  await activate();
  expect(await log()).toEqual(ENTER_CLICK);
});

one("BUTTON-010", "a late host completion cannot affect a replacement", async () => {
  await scene("element");
  await patch({ pending: true });
  await page().evaluate(() => {
    window.__t.oldHost = document.getElementById("host");
  });
  const late = await lateBefore();
  await scene("element");
  await page().evaluate(() => {
    window.__t.oldHost.setAttribute("result", "success");
    window.__t.oldHost.removeAttribute("pending");
  });
  expect(await read()).toMatchObject({ activity: "idle", result: "none", aria: null });
  expect(await log()).toEqual([]);
  expect(await lateCallbacks(page())).toBe(late);
});

one("BUTTON-010", "an old target cannot reach a new instance", async () => {
  await scene("element");
  await page().evaluate(() => {
    window.__t.oldButton = document.getElementById("b");
  });
  const late = await lateBefore();
  await scene("element");
  // The synthetic events below only target a detached node whose listeners must be gone.
  await page().evaluate(() => {
    const old = window.__t.oldButton;
    old.click();
    old.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 9, pointerType: "mouse", isPrimary: true, button: 0, bubbles: true }));
    old.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(await log()).toEqual([]);
  expect(await lateCallbacks(page())).toBe(late);
});

one("BUTTON-010", "pending survives reconnection without announcing", async () => {
  await scene("element", { status: true, opts: { pending: true, pendingLabel: "Saving" } });
  await hostRemove();
  await hostAppend();
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await read()).toMatchObject({ activity: "working", aria: "true" });
  await activate();
  expect(await log()).toEqual([]);
  expect(await page().locator("#status").textContent()).toBe("");
});

one("BUTTON-010", "a scheduled announcement does not outlive removal", async () => {
  await scene("element", { status: true, opts: { pendingLabel: "Done", settledLabel: "Done" } });
  await button().focus();
  await patch({ pending: true });
  await patch({ pending: false }); // identical message: cleared now, rewritten in the next frame
  expect(await page().locator("#status").textContent()).toBe("");
  await page().evaluate(() => {
    window.__t.oldStatus = document.getElementById("status");
  });
  await hostRemove();
  await suite.advance(100);
  expect(await page().evaluate(() => window.__t.oldStatus.textContent)).toBe("");
});

one("BUTTON-010", "destroy is idempotent and inert afterwards", async () => {
  await scene("direct");
  const outcome = await page().evaluate(() => {
    const handle = window.__t.handle;
    const results = [];
    try {
      handle.destroy();
      handle.destroy();
      handle.update({ pending: true });
      handle.refresh();
      handle.focus();
      results.push("ok");
    } catch (error) {
      results.push(String(error));
    }
    return results;
  });
  expect(outcome).toEqual(["ok"]);
  expect(await read()).toMatchObject({ activity: null, result: null, state: null, aria: null });
  await activate();
  expect(await log()).toEqual([]);
  await page().evaluate(() => window.__t.attach("#b", {}));
  await activate();
  expect(await log()).toEqual(ENTER_CLICK);
});

for (const reentrant of ["destroy", "update"]) {
  one("BUTTON-010", `${reentrant} inside onAction is safe`, async () => {
    await scene("direct");
    await page().evaluate(async ([url, kind]) => {
      window.__t.destroy();
      const { attachButton } = await import(url);
      const options = {
        onAction() {
          window.__t.log.push("action");
          if (kind === "destroy") handle.destroy();
          else handle.update({ pending: true, onAction: options.onAction });
        },
      };
      const handle = attachButton(document.getElementById("b"), options);
      window.__t.handle = handle;
    }, [BEHAVIOUR, reentrant]);
    await activate();
    expect(await log()).toEqual(["action"]);
    if (reentrant === "destroy") expect(await read()).toMatchObject({ activity: null, state: null });
    else expect(await read()).toMatchObject({ activity: "working", aria: "true" });
  });
}

one("BUTTON-010", "adoption into another document reattaches", async () => {
  // Engine behaviour of custom-element adoption is asserted per outcome: the element must be usable in the new document.
  await scene("element", { before: `<iframe id="frame" title="Adoption target" srcdoc="<!doctype html><body></body>"></iframe>` });
  await page().waitForFunction(() => document.getElementById("frame").contentDocument?.readyState === "complete" && document.getElementById("frame").contentDocument.body);
  await page().evaluate(() => {
    const frame = document.getElementById("frame");
    frame.contentDocument.body.append(document.getElementById("host"));
  });
  const inside = page().frameLocator("#frame");
  await expect(inside.locator("#host")).toHaveAttribute("data-ui-ready", "true");
  await enterOn(inside.locator("#b"));
  expect(await log()).toEqual(ENTER_CLICK);
  // Leave the adopted element detached before the iframe goes away so its resources end through disconnection.
  await page().evaluate(() => document.getElementById("frame").contentDocument.getElementById("host").remove());
});

// ===========================================================================
// BUTTON-011 instances, nesting and attribute restoration
// ===========================================================================
const TWO = `
  <ui-button id="h1">${BTN().replace('id="b"', 'id="b1"')}</ui-button>
  <ui-button id="h2">${BTN().replace('id="b"', 'id="b2"')}</ui-button>`;
async function mountTwo() {
  await suite.mount(TWO);
  await helpers();
  await page().evaluate(() => {
    window.__t.reset();
    for (const id of ["h1", "h2"]) {
      const host = document.getElementById(id);
      host.addEventListener("ui-action", () => window.__t.log.push(`${id}:action`));
      host.addEventListener("ui-press", (e) => window.__t.log.push(`${id}:${e.detail.phase}`));
    }
  });
}

one("BUTTON-011", "two instances stay independent", async () => {
  await mountTwo();
  await page().evaluate(() => document.getElementById("h1").setAttribute("pending", ""));
  const centreOf = async (id) => {
    const box = await page().locator(id).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const one1 = await centreOf("#b1");
  await enterOn(page().locator("#b1"));
  expect(await log()).toEqual([]);
  await enterOn(page().locator("#b2"));
  expect(await log()).toEqual(["h2:start", "h2:change", "h2:action", "h2:up", "h2:end", "h2:change"]);
  expect(one1.x).toBeGreaterThan(0);
  await expect(page().locator("#b1")).toHaveAttribute("data-ui-activity", "working");
  await expect(page().locator("#b2")).toHaveAttribute("data-ui-activity", "idle");
});

one("BUTTON-011", "focus stays with the focused instance", async () => {
  await mountTwo();
  await page().locator("#b1").focus();
  await page().evaluate(() => document.getElementById("h2").setAttribute("pending", ""));
  await expect(page().locator("#b1")).toBeFocused();
  await page().evaluate(() => document.getElementById("h2").removeAttribute("pending"));
  await expect(page().locator("#b1")).toBeFocused();
});

async function mountNested() {
  await suite.mount(
    `<ui-button id="outer">${BTN()}<div><ui-button id="inner">${BTN().replace('id="b"', 'id="bi"')}</ui-button></div></ui-button>`,
  );
  await helpers();
  await page().evaluate(() => {
    window.__t.reset();
    for (const id of ["outer", "inner"]) {
      document.getElementById(id).addEventListener("ui-action", (e) => window.__t.log.push(`${id}<-${e.target.id}:${e.detail.id}`));
    }
  });
}

one("BUTTON-011", "nested wrappers keep separate parts and events", async () => {
  await mountNested();
  await expect(page().locator("#outer")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator("#inner")).toHaveAttribute("data-ui-ready", "true");
  await enterOn(page().locator("#bi"));
  // The inner event bubbles to the outer host with the inner host as its target; the outer's own press did not happen.
  expect(await log()).toEqual(["inner<-inner:bi", "outer<-inner:bi"]);
  await expect(page().locator("#b")).toHaveAttribute("data-ui-activity", "idle");
  await expect(page().locator("#b")).not.toHaveAttribute("data-ui-state", /.+/);
  await clearLog();
  await enterOn(page().locator("#b"));
  expect(await log()).toEqual(["outer<-outer:b"]);
  await page().evaluate(() => document.getElementById("inner").remove());
  await clearLog();
  await enterOn(page().locator("#b"));
  expect(await log()).toEqual(["outer<-outer:b"]);
  await expect(page().locator("#outer")).toHaveAttribute("data-ui-ready", "true");
});

const OWNED = ["aria-disabled", "tabindex", "data-ui-activity", "data-ui-result", "data-ui-state"];
for (const attribute of OWNED) {
  one("BUTTON-011", `destroy keeps a later host write to ${attribute}`, async () => {
    await scene("direct", { opts: { pending: true, excludeFromTabOrder: true } });
    await page().evaluate((name) => document.getElementById("b").setAttribute(name, "host-value"), attribute);
    await page().evaluate(() => window.__t.destroy());
    const after = await page().evaluate((names) => Object.fromEntries(names.map((n) => [n, document.getElementById("b").getAttribute(n)])), OWNED);
    for (const name of OWNED) expect(after[name]).toBe(name === attribute ? "host-value" : null);
  });
}

one("BUTTON-011", "destroy restores original host attributes", async () => {
  await scene("direct", { button: BTN('aria-disabled="false" tabindex="4" data-ui-state="x"') });
  await patch({ pending: true, excludeFromTabOrder: true });
  expect(await read()).toMatchObject({ aria: "true", tabindex: "-1" });
  await patch({ pending: false, excludeFromTabOrder: false });
  await page().evaluate(() => window.__t.destroy());
  expect(await read()).toMatchObject({ aria: "false", tabindex: "4", state: "x" });
});

// ===========================================================================
// BUTTON-012 repeatable sequences and leak regression
// ===========================================================================
async function mountForPending() {
  await scene("element", { form: NAME_INPUT, button: SUBMIT(), opts: { pending: true } });
  await activate();
  const blocked = (await submits()).length;
  await patch({ pending: false });
  await activate();
  return { blocked, submitted: (await submits()).length, log: await log() };
}
const SCENARIOS = {
  pendingForm: mountForPending,
  direct: async () => {
    await scene("direct");
    await activate();
    const result = { log: await log() };
    await page().evaluate(() => window.__t.destroy());
    return result;
  },
  nested: async () => {
    await mountNested();
    await enterOn(page().locator("#bi"));
    return { log: await log() };
  },
};

one("BUTTON-012", "scenarios repeat and reorder without drift", async () => {
  const baseline = (await readResources(page())).totals;
  const late = await lateBefore();
  const first = {};
  for (const name of [...Object.keys(SCENARIOS), ...Object.keys(SCENARIOS).reverse(), ...Object.keys(SCENARIOS)]) {
    const result = await SCENARIOS[name]();
    if (first[name] === undefined) first[name] = result;
    else expect(result, `${name} is stable`).toEqual(first[name]);
    await suite.unmount();
    expect((await readResources(page())).totals).toEqual(baseline);
  }
  expect(await lateCallbacks(page())).toBe(late);
});

one("BUTTON-012", "repeated cycles leave no residue", async () => {
  const totals = [];
  for (let cycle = 0; cycle < 5; cycle++) {
    await scene("element", { status: true, opts: { pendingLabel: "x" } });
    await activate();
    await patch({ pending: true });
    await patch({ pending: false });
    await scene("direct");
    await activate();
    await page().evaluate(() => window.__t.destroy());
    await suite.unmount();
    const snapshot = await readResources(page());
    totals.push(snapshot.totals);
    expect(snapshot.detail).toEqual({});
  }
  expect(totals[4]).toEqual(totals[0]);
});

// ===========================================================================
// BUTTON-101 public projections
// ===========================================================================
each("BUTTON-101", "defaults after attachment", async (mode) => {
  await scene(mode);
  expect(await read()).toEqual({ activity: "idle", result: "none", state: null, aria: null, tabindex: null, type: "button" });
  const ready = await page().evaluate(() => [...document.querySelectorAll("[data-ui-ready]")].map((e) => e.id));
  expect(ready).toEqual(mode === "element" ? ["host"] : []);
});

each("BUTTON-101", "disabled token follows the native attribute", async (mode) => {
  await scene(mode);
  await page().evaluate(() => {
    document.getElementById("b").disabled = true;
  });
  await expect(button()).toHaveAttribute("data-ui-state", "disabled");
  await page().evaluate(() => {
    document.getElementById("b").disabled = false;
  });
  await expect(button()).not.toHaveAttribute("data-ui-state", /.+/);
});

each("BUTTON-101", "pressed token follows the press", async (mode) => {
  await scene(mode);
  await mouseDownInside();
  await expect(button()).toHaveAttribute("data-ui-state", "pressed");
  await page().mouse.up();
  await expect(button()).not.toHaveAttribute("data-ui-state", /.+/);
  await button().focus();
  await page().keyboard.down("Space");
  await expect(button()).toHaveAttribute("data-ui-state", "pressed");
  await page().keyboard.up("Space");
  await expect(button()).not.toHaveAttribute("data-ui-state", /.+/);
});

one("BUTTON-101", "pending and disabled are separate facts", async () => {
  await scene("element", { opts: { pending: true }, button: BTN("disabled") });
  expect(await read()).toMatchObject({ activity: "working", state: "disabled", aria: "true" });
  await clickAt();
  expect(await log()).toEqual([]);
});

one("BUTTON-101", "projections are written only to their subject", async () => {
  await scene("element", { status: true, opts: { pendingLabel: "a" } });
  await clickAt();
  await patch({ pending: true });
  await patch({ pending: false, result: "success" });
  const names = await page().evaluate(() => ({
    host: document.getElementById("host").getAttributeNames().sort(),
    button: document.getElementById("b").getAttributeNames().sort(),
  }));
  expect(names.host).toEqual(["data-ui-ready", "data-ui-root", "id", "pending-label", "result"].sort());
  expect(names.button).toEqual(["data-ui-activity", "data-ui-part", "data-ui-result", "id", "type"]);
  expect(names.button).not.toContain("style");
  expect(names.button).not.toContain("class");
});

one("BUTTON-101", "readiness uses exact string values", async () => {
  const states = [];
  const state = () => page().evaluate(() => document.getElementById("host").getAttribute("data-ui-ready"));
  await suite.mount(`<ui-button id="host"></ui-button>`);
  states.push(await state()); // waiting for a part
  await page().evaluate((markup) => document.getElementById("host").insertAdjacentHTML("beforeend", markup), BTN());
  await expect(page().locator('#host[data-ui-ready="true"]')).toHaveCount(1);
  states.push(await state());
  await page().evaluate(() => {
    window.__t = window.__t ?? {};
    window.__t.node = document.getElementById("host");
    window.__t.node.remove();
  });
  states.push(await page().evaluate(() => window.__t.node.getAttribute("data-ui-ready"))); // detached
  await page().evaluate(() => document.getElementById("fixture").append(window.__t.node));
  await expect(page().locator('#host[data-ui-ready="true"]')).toHaveCount(1);
  await suite.mount(`<ui-button id="host">${BTN()}<button type="button" data-ui-part="button">Duplicate</button></ui-button>`);
  await expectErrors(/Expected one button part/);
  states.push(await state()); // failed structure
  expect(states).toEqual(["false", "true", "false", "false"]);
});

// ===========================================================================
// BUTTON-102 invalid attachment and option input
// ===========================================================================
async function attachOutcome(root, options = "{}") {
  return page().evaluate(
    async ([url, selector, source]) => {
      const { attachButton } = await import(url);
      try {
        const target = selector === "detached" ? document.createElement("button") : document.querySelector(selector);
        const options = new Function("document", `return (${source});`)(document);
        const handle = attachButton(target, options);
        handle.destroy();
        return { ok: true };
      } catch (error) {
        return { name: error.constructor.name, message: error.message, attributes: document.querySelector(selector)?.getAttributeNames() ?? [] };
      }
    },
    [BEHAVIOUR, root, options],
  );
}

async function plainMount(markup) {
  await suite.mount(markup);
  await helpers();
  await page().evaluate(() => window.__t.reset());
}

one("BUTTON-102", "attaching a detached root throws and leaks nothing", async () => {
  await plainMount("");
  const outcome = await attachOutcome("detached");
  expect(outcome).toMatchObject({ name: "Error", message: expect.stringMatching(/connected/) });
});

one("BUTTON-102", "a wrapper without a button part throws", async () => {
  await plainMount(`<div id="w"></div>`);
  expect(await attachOutcome("#w")).toMatchObject({ name: "Error", message: expect.stringMatching(/Expected one button part/), attributes: ["id"] });
});

one("BUTTON-102", "a wrapper with two button parts throws", async () => {
  await plainMount(`<div id="w">${BTN()}<button type="button" data-ui-part="button">Two</button></div>`);
  expect(await attachOutcome("#w")).toMatchObject({ name: "Error", message: expect.stringMatching(/Expected one button part/), attributes: ["id"] });
});

one("BUTTON-102", "a non-button part throws", async () => {
  await plainMount(`<div id="w"><div data-ui-part="button">Not a button</div></div>`);
  expect(await attachOutcome("#w")).toMatchObject({ name: "TypeError", message: expect.stringMatching(/native <button>/), attributes: ["id"] });
});

one("BUTTON-102", "a button can only be attached once (twice directly)", async () => {
  await scene("direct");
  const second = await attachOutcome("#b");
  expect(second).toMatchObject({ name: "Error", message: expect.stringMatching(/already attached/i) });
  await activate();
  expect(await log()).toEqual(ENTER_CLICK);
});

one("BUTTON-102", "a button can only be attached once (inside a live ui-button)", async () => {
  await scene("element");
  expect(await attachOutcome("#b")).toMatchObject({ name: "Error", message: expect.stringMatching(/already attached/i) });
  await activate();
  expect(await log()).toEqual(ENTER_CLICK);
});

for (const [name, source] of [
  ["pending", `{ pending: "yes" }`],
  ["result", `{ result: "done" }`],
  ["pendingLabel", `{ pendingLabel: 1 }`],
  ["onAction", `{ onAction: "x" }`],
  ["autoFocus", `{ autoFocus: 1 }`],
]) {
  one("BUTTON-102", `invalid option ${name} throws`, async () => {
    await plainMount(`<button type="button" id="b">Save</button>`);
    expect(await attachOutcome("#b", source)).toMatchObject({ name: "TypeError", attributes: ["type", "id"] });
  });
}

one("BUTTON-102", "an invalid status region inside the button throws", async () => {
  await plainMount(`<button type="button" id="b">Save <span id="inner">x</span></button>`);
  expect(await attachOutcome("#b", `{ status: document.getElementById("inner") }`)).toMatchObject({ name: "TypeError", attributes: ["type", "id"] });
});

one("BUTTON-102", "an invalid status region that is not an element throws", async () => {
  await plainMount(`<button type="button" id="b">Save</button>`);
  expect(await attachOutcome("#b", `{ status: {} }`)).toMatchObject({ name: "TypeError", attributes: ["type", "id"] });
});

// ===========================================================================
// BUTTON-103 pending announcement
// ===========================================================================
const LABELS = { pendingLabel: "Saving", settledLabel: "Saved" };
const statusText = () => page().evaluate(() => document.getElementById("status")?.textContent ?? null);

one("BUTTON-103", "pending changes are announced while focused", async () => {
  await scene("element", { status: true, opts: LABELS });
  await button().focus();
  await patch({ pending: true });
  expect(
    await page().evaluate(() => {
      const region = document.getElementById("status");
      return { text: region.textContent, role: region.getAttribute("role"), live: region.getAttribute("aria-live"), atomic: region.getAttribute("aria-atomic"), aria: document.getElementById("b").getAttribute("aria-disabled") };
    }),
  ).toEqual({ text: "Saving", role: "alert", live: "assertive", atomic: "true", aria: "true" });
  await patch({ pending: false });
  expect(await statusText()).toBe("Saved");
});

one("BUTTON-103", "nothing is announced when the button is not focused", async () => {
  await scene("element", { status: true, opts: LABELS });
  await patch({ pending: true });
  expect(await statusText()).toBe("");
  await patch({ pending: false });
  expect(await statusText()).toBe("");
});

one("BUTTON-103", "a repeated message is announced again", async () => {
  await scene("element", { status: true, opts: { pendingLabel: "Done", settledLabel: "Done" } });
  await button().focus();
  await patch({ pending: true });
  expect(await statusText()).toBe("Done");
  await patch({ pending: false });
  expect(await statusText()).toBe(""); // cleared now so assistive technology sees a change
  await suite.advance(16);
  expect(await statusText()).toBe("Done");
});

one("BUTTON-103", "labels without a region are tolerated", async () => {
  await scene("element", { opts: LABELS });
  await button().focus();
  await patch({ pending: true });
  await patch({ pending: false });
  expect(await read()).toMatchObject({ activity: "idle" });
});

one("BUTTON-103", "a region without labels stays empty", async () => {
  await scene("element", { status: true });
  await button().focus();
  await patch({ pending: true });
  await patch({ pending: false });
  expect(await statusText()).toBe("");
});

one("BUTTON-103", "destroy clears the region text it wrote and restores its attributes", async () => {
  await scene("direct", { status: true, opts: LABELS });
  await button().focus();
  await patch({ pending: true });
  expect(await statusText()).toBe("Saving");
  await page().evaluate(() => window.__t.destroy());
  expect(await page().evaluate(() => ({ text: document.getElementById("status").textContent, attrs: document.getElementById("status").getAttributeNames().sort() }))).toEqual({ text: "", attrs: ["data-ui-part", "id"] });
});

one("BUTTON-103", "destroy leaves region text the host has replaced", async () => {
  await scene("direct", { status: true, opts: LABELS });
  await button().focus();
  await patch({ pending: true });
  await page().evaluate(() => {
    document.getElementById("status").textContent = "host text";
  });
  await page().evaluate(() => window.__t.destroy());
  expect(await statusText()).toBe("host text");
  expect(await page().evaluate(() => document.getElementById("status").getAttribute("role"))).toBe(null);
});

one("BUTTON-103", "semantic pending state does not wait for the indicator", async () => {
  const indicator = `<span id="ind" hidden>Working</span>`;
  await scene("element", { status: true, opts: LABELS, button: `<button type="button" id="b" data-ui-part="button">Save ${indicator}</button>` });
  await page().evaluate(() => {
    // The host shows its indicator after a delay; the controller must not be involved.
    setTimeout(() => {
      document.getElementById("ind").hidden = false;
    }, 1000);
  });
  const before = await page().evaluate(() => document.getElementById("b").innerHTML);
  await button().focus();
  await patch({ pending: true });
  expect(await read()).toMatchObject({ aria: "true", activity: "working" });
  expect(await statusText()).toBe("Saving");
  expect(await page().evaluate(() => document.getElementById("b").innerHTML)).toBe(before);
  await suite.advance(1000);
  expect(await page().evaluate(() => [document.getElementById("ind").hidden, document.getElementById("ind").getAttributeNames().sort()])).toEqual([false, ["id"]]);
  await patch({ pending: false });
  expect(await page().evaluate(() => document.getElementById("b").innerHTML)).toBe('Save <span id="ind">Working</span>');
});

// ===========================================================================
// BUTTON-104 events
// ===========================================================================
one("BUTTON-104", "ui-action has the declared shape", async () => {
  await scene("element");
  await page().evaluate(() => {
    document.getElementById("fixture").addEventListener(
      "ui-action",
      (e) => {
        window.__t.shape = {
          bubbles: e.bubbles,
          composed: e.composed,
          cancelable: e.cancelable,
          target: e.target.id,
          keys: Object.keys(e.detail).sort(),
          id: e.detail.id,
          pointerType: e.detail.pointerType,
          original: e.detail.originalEvent instanceof MouseEvent && e.detail.originalEvent.type === "click",
        };
      },
      { once: true },
    );
  });
  await clickAt();
  expect(await page().evaluate(() => window.__t.shape)).toEqual({
    bubbles: true,
    composed: true,
    cancelable: false,
    target: "host",
    keys: ["id", "originalEvent", "pointerType"],
    id: "b",
    pointerType: "mouse",
    original: true,
  });
  expect(count(await log(), "action:")).toBe(1);
  await scene("element", { button: `<button type="button" data-ui-part="button">Anonymous</button>` });
  await clickOn(page().getByRole("button", { name: "Anonymous" }));
  expect((await page().evaluate(() => window.__t.actions))[0].id).toBe(null);
});

one("BUTTON-104", "ui-press has the declared shape", async () => {
  await scene("element");
  await page().evaluate(() => {
    window.__t.shapes = [];
    document.getElementById("fixture").addEventListener("ui-press", (e) => window.__t.shapes.push({ bubbles: e.bubbles, composed: e.composed, cancelable: e.cancelable, ...e.detail }));
  });
  await clickAt();
  let shapes = await page().evaluate(() => window.__t.shapes);
  expect(shapes.map((s) => s.phase)).toEqual(["start", "change", "up", "end", "change"]);
  for (const s of shapes) {
    expect([s.bubbles, s.composed, s.cancelable]).toEqual([true, true, false]);
    expect([s.shiftKey, s.ctrlKey, s.metaKey, s.altKey]).toEqual([false, false, false, false]);
    expect(s.pointerType).toBe("mouse");
    expect(typeof s.x).toBe("number");
    expect(typeof s.y).toBe("number");
    expect(s.key).toBeUndefined();
  }
  expect(shapes.filter((s) => s.phase === "change").map((s) => s.pressed)).toEqual([true, false]);
  await page().evaluate(() => {
    window.__t.shapes.length = 0;
  });
  await button().focus();
  await page().keyboard.press("Enter");
  shapes = await page().evaluate(() => window.__t.shapes);
  expect(shapes.map((s) => s.phase)).toEqual(["start", "change", "up", "end", "change"]);
  for (const s of shapes) {
    expect(s.pointerType).toBe("keyboard");
    expect(s.key).toBe("Enter");
    expect(s.x).toBeUndefined();
  }
});

one("BUTTON-104", "direct callbacks match the element events", async () => {
  await scene("direct");
  await watchEverything();
  await clickAt();
  expect(await log()).toEqual(MOUSE_CLICK);
  expect(await page().evaluate(() => window.__t.seen)).toEqual([]);
  const details = await page().evaluate(() => window.__t.details.map((d) => [d.phase, d.pointerType, typeof d.x]));
  expect(details).toEqual([
    ["start", "mouse", "number"],
    ["change", "mouse", "number"],
    ["up", "mouse", "number"],
    ["end", "mouse", "number"],
    ["change", "mouse", "number"],
  ]);
});

// ===========================================================================
// BUTTON-105 host failures
// ===========================================================================
one("BUTTON-105", "a throwing ui-action listener does not corrupt state", async () => {
  await scene("element");
  await page().evaluate(() => {
    document.getElementById("host").addEventListener("ui-action", () => {
      throw new Error("boom-listener");
    });
  });
  await activate();
  await expectErrors(/boom-listener/);
  expect(await read()).toMatchObject({ activity: "idle", state: null });
  await activate();
  await expectErrors(/boom-listener/);
  expect(count(await log(), "action:")).toBe(2);
});

one("BUTTON-105", "a throwing callback does not corrupt state", async () => {
  await scene("direct");
  await page().evaluate(async (url) => {
    window.__t.destroy();
    const { attachButton } = await import(url);
    window.__t.handle = attachButton(document.getElementById("b"), {
      onAction() {
        window.__t.log.push("action");
        throw new Error("boom-callback");
      },
    });
  }, BEHAVIOUR);
  await activate();
  await expectErrors(/boom-callback/);
  expect(await read()).toMatchObject({ activity: "idle", state: null });
  await activate();
  await expectErrors(/boom-callback/);
  expect(await log()).toEqual(["action", "action"]);
});

// ===========================================================================
// BUTTON-106 what a pending click suppresses
// ===========================================================================
one("BUTTON-106", "a pending click is cancelled and stopped", async () => {
  await scene("element", { opts: { pending: true } });
  await page().evaluate(() => {
    const host = document.getElementById("host");
    host.addEventListener("click", (e) => window.__t.log.push("capture"), true);
    host.addEventListener("click", (e) => {
      window.__t.log.push("bubble");
      window.__t.clickEvent = e;
    });
    host.addEventListener(
      "click",
      (e) => {
        window.__t.captured = e;
      },
      true,
    );
  });
  await activate();
  expect(await log()).toEqual(["capture"]);
  expect(await page().evaluate(() => window.__t.captured.defaultPrevented)).toBe(true);
});

one("BUTTON-106", "only listeners registered before the controller still see a pending click", async () => {
  await scene("element", {
    opts: { pending: true },
    init: (fixture) =>
      fixture.evaluate((root) => {
        window.__early = [];
        root.querySelector("#b").addEventListener("click", () => window.__early.push("early"));
      }),
  });
  suite.trackHostCleanup(() => page().evaluate(() => {
    delete window.__early;
    delete window.__late;
  }));
  await page().evaluate(() => {
    window.__late = [];
    document.getElementById("b").addEventListener("click", () => window.__late.push("late"));
  });
  await activate();
  expect(await page().evaluate(() => [window.__early, window.__late])).toEqual([["early"], []]);
  await patch({ pending: false });
  await activate();
  expect(await page().evaluate(() => [window.__early, window.__late])).toEqual([
    ["early", "early"],
    ["late"],
  ]);
});

one("BUTTON-106", "pending suppresses activation, not host listeners", async () => {
  await scene("element", { opts: { pending: true } });
  await page().evaluate(() => {
    const b = document.getElementById("b");
    for (const type of ["pointerdown", "keydown"]) b.addEventListener(type, () => window.__t.log.push(`host:${type}`));
  });
  await clickAt();
  await button().focus();
  await page().keyboard.press("a");
  const entries = await log();
  expect(entries).toEqual(["host:pointerdown", "host:keydown"]);
});

// ===========================================================================
// BUTTON-107 hover and focus stay native
// ===========================================================================
one("BUTTON-107", "hover stays native while pending", async () => {
  await scene("element", { opts: { pending: true } });
  await button().hover();
  expect(await page().evaluate(() => document.getElementById("b").matches(":hover"))).toBe(true);
});

one("BUTTON-107", "focus stays native while pending", async () => {
  await scene("element", { opts: { pending: true } });
  await page().evaluate(() => {
    const b = document.getElementById("b");
    b.addEventListener("focus", () => window.__t.log.push("host:focus"));
    b.addEventListener("blur", () => window.__t.log.push("host:blur"));
  });
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(TAB());
  await expect(button()).toBeFocused();
  expect(await page().evaluate(() => document.getElementById("b").matches(":focus-visible"))).toBe(true);
  await page().locator("#before-fixture").focus();
  expect(await log()).toEqual(["host:focus", "host:blur"]);
});

// ===========================================================================
// BUTTON-108 focus command
// ===========================================================================
each("BUTTON-108", "focus command focuses the native button", async (mode) => {
  await scene(mode);
  await page().evaluate(() => (window.__t.mode === "element" ? document.getElementById("host").focus() : window.__t.handle.focus()));
  expect(await active()).toBe("b");
});

one("BUTTON-108", "focus command does nothing on a disabled button", async () => {
  await scene("element", { button: BTN("disabled") });
  await page().evaluate(() => document.getElementById("host").focus());
  expect(await active()).not.toBe("b");
});

one("BUTTON-108", "focus command is safe before attachment and after destroy", async () => {
  await suite.mount(`<ui-button id="host"></ui-button>`);
  await page().evaluate(() => document.getElementById("host").focus());
  await scene("direct");
  await page().evaluate(() => {
    const handle = window.__t.handle;
    handle.destroy();
    handle.focus();
  });
  expect(await active()).not.toBe("b");
});

// ===========================================================================
// BUTTON-109 registration and module shape
// ===========================================================================
one("BUTTON-109", "registration is idempotent", async () => {
  await suite.mount("");
  const outcome = await page().evaluate(async (url) => {
    const before = customElements.get("ui-button");
    const module = await import(url);
    await import(url);
    return { same: customElements.get("ui-button") === before, exported: module.ButtonElement === before, defined: typeof before };
  }, ELEMENT);
  expect(outcome).toEqual({ same: true, exported: true, defined: "function" });
});

one("BUTTON-109", "the behaviour module imports without a DOM", async () => {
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
  expect(result).toEqual({ exports: ["attachButton"] });
});

// ===========================================================================
// BUTTON-110 ancestor-disabled state
// ===========================================================================
const FIELDSET = (inner) => `<fieldset id="fs" disabled>${inner}</fieldset>`;

one("BUTTON-110", "a disabled fieldset ancestor disables the button", async () => {
  await scene("element", { wrap: FIELDSET });
  await expect(button()).toHaveAttribute("data-ui-state", "disabled");
  await clickAt();
  expect(await log()).toEqual([]);
});

one("BUTTON-110", "refresh picks up an ancestor fieldset change", async () => {
  await scene("element", { wrap: FIELDSET });
  await page().evaluate(() => document.getElementById("fs").removeAttribute("disabled"));
  // No event reports an ancestor fieldset change, so the token is stale until the next observation.
  expect((await read()).state).toBe("disabled");
  await page().evaluate(() => document.getElementById("host").refresh());
  expect((await read()).state).toBe(null);
});

one("BUTTON-110", "a press start re-reads the native disabled state", async () => {
  await scene("element", { wrap: FIELDSET });
  await page().evaluate(() => document.getElementById("fs").removeAttribute("disabled"));
  await clickAt();
  expect(await log()).toEqual(MOUSE_CLICK);
  expect((await read()).state).toBe(null);
});
