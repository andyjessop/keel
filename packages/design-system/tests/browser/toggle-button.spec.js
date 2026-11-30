// ToggleButton family suite. One file, one file-owned page per engine. Every case title
// starts with its requirement ID from the frozen contract (contracts/toggle-button.md).
//
// Evidence labels used in titles: "simulated" marks a synthetic event that stands in for input
// Playwright cannot generate. The host-owned test group in cases 005 and 006 stands in for the
// toggle-button-group family, which is not built yet (decision O-10); those cases are labelled
// "(host-owned test group)". Touch cases use Playwright's touch emulation, not a device. WebKit
// keeps buttons out of the keyboard Tab order on macOS, so those cases move with Option+Tab there
// (decision D-043). No assistive-technology evidence is claimed anywhere in this file.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/toggle-button.js";
const BUTTON_BEHAVIOUR = "/build/behaviours/button.js";
const TOGGLE = '[data-ui-part="toggle"]';

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-toggle-button"],
  controlledClock: false,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

const page = () => suite.page;

/** Keyboard movement to the next control. WebKit on macOS needs Option+Tab for buttons (D-043). */
function nextKey() {
  return test.info().project.name === "webkit" ? "Alt+Tab" : "Tab";
}

// ---------------------------------------------------------------------------
// In-page recorder. Installed once per file page; `reset()` runs at the start of every case.
// Listeners are attached only to elements inside the fixture, so they disappear with each case.
// ---------------------------------------------------------------------------
function installInPage() {
  if (window.__tg) {
    window.__tg.reset();
    return;
  }
  const requestEntry = (who, d) => ({
    who,
    type: "request",
    value: d.value,
    reason: d.reason,
    via: d.originalEvent ? d.originalEvent.type : null,
    shift: d.originalEvent ? d.originalEvent.shiftKey : false,
    alt: d.originalEvent ? d.originalEvent.altKey : false,
  });
  const pressEntry = (who, d) => ({
    who,
    type: "press",
    phase: d.phase,
    pressed: d.pressed === undefined ? null : d.pressed,
    pointerType: d.pointerType,
    x: d.x === undefined ? null : d.x,
    y: d.y === undefined ? null : d.y,
    keyName: d.key === undefined ? null : d.key,
    shift: d.shiftKey,
  });
  const tg = {
    log: [],
    mouse: [],
    policy: {},
    handles: {},
    ancestor: null,
    reset() {
      tg.log = [];
      tg.mouse = [];
      tg.policy = {};
      tg.handles = {};
      tg.ancestor = null;
    },
    // Element path: listeners on the wrapper element with id `who`.
    watch(who, selector) {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`watch target missing: ${selector}`);
      el.addEventListener("ui-value-request", (event) => {
        tg.log.push(requestEntry(who, event.detail));
        switch (tg.policy[who]) {
          case "refuse":
            event.preventDefault();
            break;
          case "accept":
            el.options = { ...el.options, selected: event.detail.value };
            break;
          case "accept-other":
            el.options = { ...el.options, selected: !event.detail.value };
            break;
          case "remove":
            el.remove();
            break;
          default:
            break;
        }
      });
      el.addEventListener("ui-value-change", (event) => {
        tg.log.push({ who, type: "change", value: event.detail.value, reason: event.detail.reason });
      });
      el.addEventListener("ui-press", (event) => {
        tg.log.push(pressEntry(who, event.detail));
      });
    },
    // Records the native toggle's mousedown after the press service has run (so defaultPrevented is its answer).
    probe(who, selector) {
      document.querySelector(selector).addEventListener("mousedown", (event) => {
        tg.mouse.push({ who, button: event.button, prevented: event.defaultPrevented });
      });
    },
    // Direct path: callbacks on a direct attachment. `who` is the native toggle's id.
    async attach(who, selector, options) {
      const mod = await import("/build/behaviours/toggle-button.js");
      const btn = document.querySelector(selector);
      const opts = {
        ...options,
        onValueRequest: (r) => {
          tg.log.push(requestEntry(who, r));
          switch (tg.policy[who]) {
            case "refuse":
              return false;
            case "throwing":
              throw new Error("TOGGLE host failure");
            case "accept":
              tg.handles[who].update({ ...opts, selected: r.value });
              return undefined;
            case "accept-other":
              tg.handles[who].update({ ...opts, selected: !r.value });
              return undefined;
            default:
              return undefined;
          }
        },
        onValueChange: (c) => {
          tg.log.push({ who, type: "change", value: c.value, reason: c.reason });
        },
        onPressPhase: (d) => {
          tg.log.push(pressEntry(who, d));
        },
      };
      tg.handles[who] = mod.attachToggleButton(btn, opts);
      return true;
    },
    // Host-owned test group (decision O-10): a container listener that decides for its items.
    group(selector, mode) {
      const container = document.querySelector(selector);
      container.addEventListener("ui-value-request", (event) => {
        const item = event.target;
        const toggle = item.querySelector('[data-ui-part="toggle"]');
        tg.log.push({ who: `group:${toggle.dataset.uiKey}`, type: "group-request", value: event.detail.value });
        if (mode === "accept") item.options = { ...item.options, selected: event.detail.value };
        if (mode === "refuse") event.preventDefault();
      });
    },
    // Ancestor listeners for the request-then-change order (case 001 ancestor order).
    watchAncestor() {
      const fixture = document.getElementById("fixture");
      tg.ancestor = {
        seen: [],
        onRequest: () => tg.ancestor.seen.push("request"),
        onChange: () => tg.ancestor.seen.push("change"),
      };
      fixture.addEventListener("ui-value-request", tg.ancestor.onRequest);
      fixture.addEventListener("ui-value-change", tg.ancestor.onChange);
    },
    ancestorSeen() {
      return tg.ancestor ? tg.ancestor.seen : [];
    },
    releaseAncestor() {
      if (!tg.ancestor) return;
      const fixture = document.getElementById("fixture");
      fixture.removeEventListener("ui-value-request", tg.ancestor.onRequest);
      fixture.removeEventListener("ui-value-change", tg.ancestor.onChange);
      tg.ancestor = null;
    },
  };
  window.__tg = tg;
}

async function install() {
  await page().evaluate(installInPage);
}
/** Watch an element-mode toggle by its wrapper id. */
async function watch(who) {
  await page().evaluate(([w]) => window.__tg.watch(w, `#${w}`), [who]);
}
async function policy(who, value) {
  await page().evaluate(
    ([w, v]) => {
      window.__tg.policy[w] = v;
    },
    [who, value],
  );
}
/** Recorded events, excluding press phases unless asked. */
async function events({ press = false } = {}) {
  return page().evaluate((keepPress) => window.__tg.log.filter((e) => keepPress || e.type !== "press"), press);
}
async function requests() {
  return (await events()).filter((e) => e.type === "request");
}
async function changes() {
  return (await events()).filter((e) => e.type === "change");
}
async function pressPhases(who) {
  return page().evaluate((w) => window.__tg.log.filter((e) => e.who === w && e.type === "press"), who);
}
async function dataState(selector) {
  return page().locator(selector).getAttribute("data-ui-state");
}
/** Initialise options on the element with id `who` before its first connection. */
function withOptions(who, options) {
  return async (fixture) => {
    await fixture.evaluate(
      (root, [id, value]) => {
        root.querySelector(`#${id}`).options = value;
      },
      [who, options],
    );
  };
}
/** The native toggle inside the element with id `who`. */
function toggleIn(who) {
  return page().locator(`#${who} ${TOGGLE}`);
}
/** A press on a control that may be disabled: the real mouse is used without waiting for delivery. */
async function rawPress(locator) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  await page().mouse.up();
}
async function rawPressDown(locator) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  return { x, y, box };
}

// Markup used by most cases. The wrapper id is the record key; the native toggle is inside it.
function element(who, attrs = "", inner = "Bold", buttonAttrs = 'type="button" aria-pressed="false"') {
  return `<ui-toggle-button id="${who}" ${attrs}><button ${buttonAttrs} data-ui-part="toggle">${inner}</button></ui-toggle-button>`;
}

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-001 Activation toggles the value and makes exactly one request
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-001 a mouse click on an unselected toggle requests true once and commits it", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await events()).toEqual([
    { who: "t1", type: "request", value: true, reason: "press", via: "click", shift: false, alt: false },
    { who: "t1", type: "change", value: true, reason: "press" },
  ]);
});

test("TOGGLE-BUTTON-001 a mouse click on a selected toggle requests false once and commits it", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await events()).toEqual([
    { who: "t1", type: "request", value: false, reason: "press", via: "click", shift: false, alt: false },
    { who: "t1", type: "change", value: false, reason: "press" },
  ]);
});

test("TOGGLE-BUTTON-001 Space activates on release, once", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Space");
  // Space activates on keyup, so the value must not have changed yet.
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  await page().keyboard.up("Space");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toEqual([{ who: "t1", type: "request", value: true, reason: "press", via: "click", shift: false, alt: false }]);
});

test("TOGGLE-BUTTON-001 Enter activates on keydown, once (D-006)", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Enter");
  // Enter activates on keydown, so the value changes before keyup (D-006).
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  await page().keyboard.up("Enter");
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-001 a held Enter auto-repeat does not toggle again", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.down("Enter");
  await page().keyboard.up("Enter");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-001 a press released outside the toggle sends no request and keeps the value", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const { box } = await pointerPress(page(), toggleIn("t1"), { release: false });
  await page().mouse.move(box.x + box.width / 2, box.y + box.height + 120);
  await page().mouse.up();
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-001 a secondary-button press sends no request (the right button reaches the toggle, observed by a probe)", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await page().evaluate(() => window.__tg.probe("t1", '#t1 [data-ui-part="toggle"]'));
  const box = await toggleIn("t1").boundingBox();
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page().mouse.down({ button: "right" });
  await page().mouse.up({ button: "right" });
  // The right button really reached the toggle, so the absence of a request is meaningful.
  expect(await page().evaluate(() => window.__tg.mouse)).toEqual([{ who: "t1", button: 2, prevented: false }]);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-001 two successive clicks give two requests in order and return to the start value", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await events()).toEqual([
    { who: "t1", type: "request", value: true, reason: "press", via: "click", shift: false, alt: false },
    { who: "t1", type: "change", value: true, reason: "press" },
    { who: "t1", type: "request", value: false, reason: "press", via: "click", shift: false, alt: false },
    { who: "t1", type: "change", value: false, reason: "press" },
  ]);
});

test("TOGGLE-BUTTON-001 the request precedes the change, and an ancestor sees each once in that order", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await page().evaluate(() => window.__tg.watchAncestor());
  suite.trackHostCleanup(() => page().evaluate(() => window.__tg.releaseAncestor()));
  await pointerPress(page(), toggleIn("t1"));
  expect(await page().evaluate(() => window.__tg.ancestorSeen())).toEqual(["request", "change"]);
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-002 Selection and press are independent
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-002 a selected toggle with no press shows selected, not pressed, and makes no request", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-002 pressing a selected toggle shows pressed while selected stays until release", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"), { release: false });
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected pressed");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  await page().mouse.up();
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
});

test("TOGGLE-BUTTON-002 leaving during a press clears pressed, returning restores it, and only a release inside requests", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const { box } = await pointerPress(page(), toggleIn("t1"), { release: false });
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("pressed");
  await page().mouse.move(box.x + box.width / 2, box.y + box.height + 120);
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("pressed");
  await page().mouse.up();
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-002 a held Space shows pressed and keeps the value until keyup", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Space");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("pressed");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  await page().keyboard.up("Space");
  // The release commits the new value, so selected is present and pressed is gone.
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
});

test("TOGGLE-BUTTON-002 press phases arrive once each, in the order the press service reports them", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  const phases = (await pressPhases("t1")).map((e) => (e.pressed === null ? e.phase : `${e.phase}:${e.pressed}`));
  expect(phases).toEqual(["start", "change:true", "up", "end", "change:false"]);
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-003 Controlled and uncontrolled value channels
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-003 a controlled click without acceptance leaves the value and raises no change", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await events()).toEqual([{ who: "t1", type: "request", value: true, reason: "press", via: "click", shift: false, alt: false }]);
});

test("TOGGLE-BUTTON-003 a controlled host that accepts synchronously inside the request handler commits without a change event", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await policy("t1", "accept");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
  expect(await requests()).toHaveLength(1);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-003 a controlled host that accepts later through update commits at that update, with no request", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  await page().evaluate(() => {
    document.getElementById("t1").options = { selected: true };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toHaveLength(1);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-003 a controlled request cancelled with preventDefault leaves the value and raises no change", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await policy("t1", "refuse");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-003 the host answers the request with the opposite of the proposal, and that answer is what is committed", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: true }));
  await watch("t1");
  await policy("t1", "accept-other");
  await pointerPress(page(), toggleIn("t1"));
  // The proposal was false; the host answered true, so the committed value stays true.
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toEqual([{ who: "t1", type: "request", value: false, reason: "press", via: "click", shift: false, alt: false }]);
});

test("TOGGLE-BUTTON-003 an uncontrolled request cancelled with preventDefault refuses the change", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await policy("t1", "refuse");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-003 a direct callback returning false refuses an uncontrolled change", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">Bold</button>`);
  await page().evaluate(async () => {
    window.__tg.policy.d1 = "refuse";
    await window.__tg.attach("d1", "#d1", {});
  });
  await pointerPress(page(), page().locator("#d1"));
  await expect(page().locator("#d1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(1);
  expect(await changes()).toHaveLength(0);
  await page().evaluate(() => window.__tg.handles.d1.destroy());
});

test("TOGGLE-BUTTON-003 a throwing request handler is reported and does not refuse the change", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">Bold</button>`);
  await page().evaluate(async () => {
    window.__tg.policy.d1 = "throwing";
    await window.__tg.attach("d1", "#d1", {});
  });
  await pointerPress(page(), page().locator("#d1"));
  expect(await suite.consumeBrowserErrors(/TOGGLE host failure/)).toHaveLength(1);
  await expect(page().locator("#d1")).toHaveAttribute("aria-pressed", "true");
  expect(await changes()).toEqual([{ who: "d1", type: "change", value: true, reason: "press" }]);
  await page().evaluate(() => window.__tg.handles.d1.destroy());
});

test("TOGGLE-BUTTON-003 an accepted uncontrolled change emits exactly one change with the new value", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  expect(await changes()).toEqual([{ who: "t1", type: "change", value: true, reason: "press" }]);
});

test("TOGGLE-BUTTON-003 selected null or a non-boolean throws TypeError and keeps the state (direct and element)", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: true }));
  await page().evaluate(() => {
    const plain = document.createElement("button");
    plain.id = "d1";
    plain.type = "button";
    document.getElementById("fixture").append(plain);
  });
  const outcome = await page().evaluate(async () => {
    const mod = await import("/build/behaviours/toggle-button.js");
    const results = {};
    try {
      mod.attachToggleButton(document.getElementById("d1"), { selected: null });
      results.attachNull = "no error";
    } catch (error) {
      results.attachNull = error.constructor.name;
    }
    try {
      document.getElementById("t1").options = { selected: "yes" };
      results.elementString = "no error";
    } catch (error) {
      results.elementString = error.constructor.name;
    }
    results.aria = document.querySelector('#t1 [data-ui-part="toggle"]').getAttribute("aria-pressed");
    return results;
  });
  expect(outcome.attachNull).toBe("TypeError");
  expect(outcome.elementString).toBe("TypeError");
  expect(outcome.aria).toBe("true");
});

test("TOGGLE-BUTTON-003 a controlled to uncontrolled update throws and keeps the previous snapshot", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: true }));
  await watch("t1");
  const threw = await page().evaluate(() => {
    try {
      document.getElementById("t1").options = { defaultSelected: false };
      return false;
    } catch (error) {
      return error instanceof TypeError;
    }
  });
  expect(threw).toBe(true);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  // The previous controlled snapshot is still in force, so the next click proposes false.
  await pointerPress(page(), toggleIn("t1"));
  expect((await requests())[0].value).toBe(false);
});

test("TOGGLE-BUTTON-003 an uncontrolled to controlled update adopts the host value with no request and no change (O-3)", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await page().evaluate(() => {
    document.getElementById("t1").options = { selected: true };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await events({ press: true })).toEqual([]);
});

test("TOGGLE-BUTTON-003 an options update never emits a request, a change or a press phase", async () => {
  await install();
  await suite.mount(element("t1", "default-selected", "Bold", 'type="button"'));
  await watch("t1");
  await page().evaluate(() => {
    document.getElementById("t1").options = { defaultSelected: false, excludeFromTabOrder: true };
    document.getElementById("t1").options = { excludeFromTabOrder: false };
  });
  expect(await events({ press: true })).toEqual([]);
});

test("TOGGLE-BUTTON-003 changing defaultSelected after attachment does not change the committed value", async () => {
  await install();
  await suite.mount(element("t1"));
  await page().evaluate(() => {
    document.getElementById("t1").options = { defaultSelected: true };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-003 defaultSelected is ignored when selected is supplied", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false, defaultSelected: true }));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-004 Disabled blocks activation and press
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-004 disabling during a pointer press: the release does nothing", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"), { release: false });
  await toggleIn("t1").evaluate((b) => {
    b.disabled = true;
  });
  await page().mouse.up();
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-004 disabling during a Space press: the keyup does nothing", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Space");
  await toggleIn("t1").evaluate((b) => {
    b.disabled = true;
  });
  await page().keyboard.up("Space");
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-004 a disabled toggle shows disabled, no pressed, and ignores a click", async () => {
  await install();
  await suite.mount(element("t1", "", "Bold", 'type="button" disabled'));
  await watch("t1");
  await rawPressDown(toggleIn("t1"));
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("disabled");
  await page().mouse.up();
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await events({ press: true })).toEqual([]);
});

test("TOGGLE-BUTTON-004 re-enabling restores activation with no stale press", async () => {
  await install();
  await suite.mount(element("t1", "", "Bold", 'type="button" disabled'));
  await watch("t1");
  await toggleIn("t1").evaluate((b) => {
    b.disabled = false;
  });
  await pointerPress(page(), toggleIn("t1"));
  expect(await requests()).toHaveLength(1);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
});

test("TOGGLE-BUTTON-004 a disabled fieldset ancestor blocks activation (observed at press start)", async () => {
  await install();
  await suite.mount(`<fieldset disabled>${element("t1")}</fieldset>`);
  await watch("t1");
  await rawPress(toggleIn("t1"));
  expect(await requests()).toHaveLength(0);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-004 host aria-disabled=true alone does not block activation (ARIA only, native disabled is the authority)", async () => {
  await install();
  await suite.mount(element("t1", "", "Bold", 'type="button" aria-disabled="true"'));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  expect(await requests()).toHaveLength(1);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-005 A group owns selection; an item does not commit independently
// (host-owned test group, decision O-10)
// ---------------------------------------------------------------------------

function groupMarkup() {
  return `<div id="group">${element("bold", "", "Bold", 'type="button" data-ui-key="bold"')}${element(
    "italic",
    "",
    "Italic",
    'type="button" data-ui-key="italic"',
  )}</div>`;
}
function controlledItems(fixture) {
  return fixture.evaluate((root) => {
    for (const item of root.querySelectorAll("ui-toggle-button")) item.options = { selected: false };
  });
}

test("TOGGLE-BUTTON-005 one activation of a grouped item sends one request to the group and no item change (host-owned test group)", async () => {
  await install();
  await suite.mount(groupMarkup(), controlledItems);
  await watch("bold");
  await watch("italic");
  await page().evaluate(() => window.__tg.group("#group", "none"));
  await pointerPress(page(), toggleIn("bold"));
  expect((await events()).filter((e) => e.type === "group-request")).toEqual([{ who: "group:bold", type: "group-request", value: true }]);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-005 the group accepts by updating the item and the item's aria-pressed follows (host-owned test group)", async () => {
  await install();
  await suite.mount(groupMarkup(), controlledItems);
  await watch("bold");
  await watch("italic");
  await page().evaluate(() => window.__tg.group("#group", "accept"));
  await pointerPress(page(), toggleIn("bold"));
  await expect(toggleIn("bold")).toHaveAttribute("aria-pressed", "true");
  await expect(toggleIn("italic")).toHaveAttribute("aria-pressed", "false");
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-005 a group refusal leaves every item unchanged (host-owned test group)", async () => {
  await install();
  await suite.mount(groupMarkup(), controlledItems);
  await page().evaluate(() => window.__tg.group("#group", "refuse"));
  await pointerPress(page(), toggleIn("bold"));
  await expect(toggleIn("bold")).toHaveAttribute("aria-pressed", "false");
  await expect(toggleIn("italic")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-005 a request from one item does not change another item (host-owned test group)", async () => {
  await install();
  await suite.mount(groupMarkup(), controlledItems);
  await page().evaluate(() => window.__tg.group("#group", "accept"));
  await pointerPress(page(), toggleIn("italic"));
  await expect(toggleIn("italic")).toHaveAttribute("aria-pressed", "true");
  await expect(toggleIn("bold")).toHaveAttribute("aria-pressed", "false");
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-006 Removal during activation cannot affect a replacement with the same key
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-006 removing the item inside its request handler commits nothing (host-owned test group)", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await policy("t1", "remove");
  await pointerPress(page(), toggleIn("t1"));
  expect(await requests()).toHaveLength(1);
  expect(await changes()).toHaveLength(0);
  expect(await page().locator("ui-toggle-button").count()).toBe(0);
});

test("TOGGLE-BUTTON-006 the old direct handle cannot change a replacement with the same key (host-owned test group)", async () => {
  await install();
  await suite.mount(`<button type="button" id="old" data-ui-key="k">A</button>`);
  await page().evaluate(async () => {
    await window.__tg.attach("old", "#old", {});
    document.getElementById("old").remove();
    const replacement = document.createElement("button");
    replacement.id = "new";
    replacement.type = "button";
    replacement.setAttribute("data-ui-key", "k");
    replacement.textContent = "B";
    document.getElementById("fixture").append(replacement);
    await window.__tg.attach("new", "#new", {});
    window.__tg.handles.old.update({ selected: true });
  });
  await expect(page().locator("#new")).toHaveAttribute("aria-pressed", "false");
  await page().evaluate(() => {
    window.__tg.handles.new.destroy();
    window.__tg.handles.old.destroy();
  });
});

test("TOGGLE-BUTTON-006 removing the item while the pointer is down: the release does nothing (host-owned test group)", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const { x, y } = await pointerPress(page(), toggleIn("t1"), { release: false });
  await page().evaluate(() => document.querySelector("ui-toggle-button").remove());
  await page().mouse.move(x, y);
  await page().mouse.up();
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-006 destroying the old handle after replacement leaves the replacement's attributes alone (host-owned test group)", async () => {
  await install();
  await suite.mount(`<button type="button" id="old" data-ui-key="k" aria-pressed="false">A</button>`);
  await page().evaluate(async () => {
    await window.__tg.attach("old", "#old", { defaultSelected: true });
    document.getElementById("old").remove();
    const replacement = document.createElement("button");
    replacement.id = "new";
    replacement.type = "button";
    replacement.setAttribute("data-ui-key", "k");
    document.getElementById("fixture").append(replacement);
    await window.__tg.attach("new", "#new", { defaultSelected: true });
    window.__tg.handles.old.destroy();
  });
  await expect(page().locator("#new")).toHaveAttribute("aria-pressed", "true");
  await expect(page().locator("#new")).toHaveAttribute("data-ui-root", "toggle-button");
  await page().evaluate(() => window.__tg.handles.new.destroy());
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-007 Markup, initialisation and upgrade
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-007 plain markup initialised by innerHTML becomes ready with a correct name and state", async () => {
  await install();
  await suite.mount(element("t1", "", "Bold", 'type="button" aria-pressed="true"'));
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().getByRole("button", { name: "Bold", pressed: true })).toBeVisible();
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
});

test("TOGGLE-BUTTON-007 aria-labelledby passes through unchanged and the controller writes no aria-label", async () => {
  await install();
  await suite.mount(`<span id="lbl">Italic</span>${element("t1", "", "x", 'type="button" aria-labelledby="lbl"')}`);
  await expect(page().getByRole("button", { name: "Italic" })).toBeVisible();
  await expect(toggleIn("t1")).toHaveAttribute("aria-labelledby", "lbl");
  expect(await toggleIn("t1").getAttribute("aria-label")).toBe(null);
});

test("TOGGLE-BUTTON-007 properties assigned before upgrade are recovered (reserved probe tag)", async () => {
  await install();
  await suite.mount(
    `<ui-toggle-button-probe id="probe"><button type="button" data-ui-part="toggle" aria-pressed="false">P</button></ui-toggle-button-probe>`,
    async (fixture) => {
      await fixture.evaluate((root) => {
        root.querySelector("#probe").options = { selected: true };
      });
    },
  );
  // The probe tag is not yet defined: the node is unupgraded and carries an own `options` property.
  await page().evaluate(async () => {
    const mod = await import("/build/elements/toggle-button.js");
    customElements.define("ui-toggle-button-probe", class extends mod.ToggleButtonElement {});
  });
  await expect(page().locator("#probe")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator(`#probe ${TOGGLE}`)).toHaveAttribute("aria-pressed", "true");
});

test("TOGGLE-BUTTON-007 a missing toggle part keeps the element unready until the part arrives", async () => {
  await install();
  await suite.mount(`<ui-toggle-button id="t1"></ui-toggle-button>`);
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("data-ui-part", "toggle");
    b.textContent = "Late";
    document.getElementById("t1").append(b);
  });
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "true");
});

test("TOGGLE-BUTTON-007 two toggle parts report an error and stay unready", async () => {
  await install();
  await suite.mount(
    `<ui-toggle-button id="t1"><button type="button" data-ui-part="toggle">A</button><button type="button" data-ui-part="toggle">B</button></ui-toggle-button>`,
  );
  expect(await suite.consumeBrowserErrors(/Expected one toggle part/)).toHaveLength(1);
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "false");
});

test("TOGGLE-BUTTON-007 a toggle part that is not a native button reports an error and stays unready", async () => {
  await install();
  await suite.mount(`<ui-toggle-button id="t1"><div data-ui-part="toggle">A</div></ui-toggle-button>`);
  expect(await suite.consumeBrowserErrors(/must be a native <button>/)).toHaveLength(1);
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "false");
});

test("TOGGLE-BUTTON-007 type is written only when absent, and removed on destroy", async () => {
  await install();
  await suite.mount(`<ui-toggle-button id="t1"><button data-ui-part="toggle">Bold</button></ui-toggle-button>`);
  await expect(toggleIn("t1")).toHaveAttribute("type", "button");
  const detached = await page().evaluate(() => {
    const b = document.querySelector('#t1 [data-ui-part="toggle"]');
    document.getElementById("t1").remove();
    return { type: b.getAttribute("type"), root: b.getAttribute("data-ui-root") };
  });
  expect(detached).toEqual({ type: null, root: null });
});

test("TOGGLE-BUTTON-007 an explicit type=submit is never rewritten and the form submits natively (P-11)", async () => {
  await install();
  await suite.mount(
    `<form id="f"><ui-toggle-button id="t1"><button type="submit" data-ui-part="toggle">Go</button></ui-toggle-button></form>`,
  );
  await page().evaluate(() => {
    window.__submits = 0;
    document.getElementById("f").addEventListener("submit", (event) => {
      event.preventDefault();
      window.__submits += 1;
    });
  });
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("type", "submit");
  expect(await page().evaluate(() => window.__submits)).toBe(1);
  expect(await requests()).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-008 Options replacement, refresh and child changes
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-008 a complete snapshot replacement restores the tabindex of an omitted excludeFromTabOrder", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { excludeFromTabOrder: true }));
  await expect(toggleIn("t1")).toHaveAttribute("tabindex", "-1");
  await page().evaluate(() => {
    document.getElementById("t1").options = {};
  });
  expect(await toggleIn("t1").getAttribute("tabindex")).toBe(null);
});

test("TOGGLE-BUTTON-008 an omitted preventFocusOnPress reverts to its default (observed on mousedown)", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { preventFocusOnPress: true }));
  await page().evaluate(() => window.__tg.probe("t1", '#t1 [data-ui-part="toggle"]'));
  await pointerPress(page(), toggleIn("t1"));
  await page().evaluate(() => {
    document.getElementById("t1").options = {};
  });
  await pointerPress(page(), toggleIn("t1"));
  const mouse = await page().evaluate(() => window.__tg.mouse);
  expect(mouse.map((m) => m.prevented)).toEqual([true, false]);
});

test("TOGGLE-BUTTON-008 changing the host label text keeps the value and gives one request per click", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").evaluate((b) => {
    b.textContent = "Bold (changed)";
  });
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-008 replacing the native toggle while connected keeps the uncontrolled value", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await page().evaluate(() => {
    document.getElementById("t1").innerHTML = '<button type="button" data-ui-part="toggle">New</button>';
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
});

test("TOGGLE-BUTTON-008 refresh rewrites a host-written aria-pressed from the committed value", async () => {
  await install();
  await suite.mount(element("t1"));
  await toggleIn("t1").evaluate((b) => b.setAttribute("aria-pressed", "true"));
  await page().evaluate(() => document.getElementById("t1").refresh());
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
});

test("TOGGLE-BUTTON-008 an inner toggle nested outside the outer native toggle is not an owned part of the outer element", async () => {
  await install();
  await suite.mount(
    `<ui-toggle-button id="outer"><button type="button" data-ui-part="toggle">Outer</button><ui-toggle-button id="inner"><button type="button" data-ui-part="toggle">Inner</button></ui-toggle-button></ui-toggle-button>`,
  );
  const control = await page().evaluate(() => {
    const outer = document.getElementById("outer");
    return {
      outerOwnsOwnButton: outer.control === outer.querySelector(":scope > button"),
      outerOwnsInner: outer.control === document.querySelector("#inner button"),
    };
  });
  expect(control).toEqual({ outerOwnsOwnButton: true, outerOwnsInner: false });
});

test("TOGGLE-BUTTON-008 content inside the toggle (an icon element) activates once", async () => {
  await install();
  await suite.mount(
    `<ui-toggle-button id="t1"><button type="button" data-ui-part="toggle">Bold<span id="icon">*</span></button></ui-toggle-button>`,
  );
  await watch("t1");
  await pointerPress(page(), page().locator("#icon"));
  expect(await requests()).toHaveLength(1);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-009 Controlled channel agrees across refusal, acceptance and replacement
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-009 refused, accepted and externally replaced: the committed value, aria-pressed and tokens agree at each step", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await policy("t1", "refuse");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
  await policy("t1", "accept");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
  await page().evaluate(() => {
    document.getElementById("t1").options = { selected: false };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
});

test("TOGGLE-BUTTON-009 the toggle contributes no form entry, whatever its name and value", async () => {
  await install();
  await suite.mount(
    `<form id="f"><ui-toggle-button id="t1"><button type="button" name="bold" value="on" data-ui-part="toggle">B</button></ui-toggle-button></form>`,
  );
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  const entries = await page().evaluate(() => [...new FormData(document.getElementById("f")).keys()]);
  expect(entries).toEqual([]);
});

test("TOGGLE-BUTTON-009 an external replacement after a refusal shows the host value with no change event", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: false }));
  await watch("t1");
  await policy("t1", "refuse");
  await pointerPress(page(), toggleIn("t1"));
  await page().evaluate(() => {
    document.getElementById("t1").options = { selected: true };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await changes()).toHaveLength(0);
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-010 Disconnect and reconnect during interaction
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-010 a pointer held through removal, released over the same point, makes no request and no change", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const { x, y } = await pointerPress(page(), toggleIn("t1"), { release: false });
  await page().evaluate(() => document.querySelector("ui-toggle-button").remove());
  await page().mouse.move(x, y);
  await page().mouse.up();
  // The press began before removal, so a start phase is correct; no request or change may follow.
  expect(await requests()).toHaveLength(0);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-010 a Space held through removal, released after it, makes no request", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").focus();
  await page().keyboard.down("Space");
  await page().evaluate(() => document.querySelector("ui-toggle-button").remove());
  await page().keyboard.up("Space");
  // The press began before removal, so a start phase is correct; no request or change may follow.
  expect(await requests()).toHaveLength(0);
  expect(await changes()).toHaveLength(0);
});

test("TOGGLE-BUTTON-010 reconnecting the same element keeps the uncontrolled value and makes no request", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  await page().evaluate(() => {
    const el = document.getElementById("t1");
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-010 reconnecting a controlled element uses the host value, not the last accepted one", async () => {
  await install();
  await suite.mount(element("t1"), withOptions("t1", { selected: true }));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  await page().evaluate(() => {
    const el = document.getElementById("t1");
    const parent = el.parentNode;
    el.remove();
    // While detached, the host's value changes; a preserved accepted value would wrongly win here.
    el.options = { selected: false };
    parent.append(el);
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-010 replacing the fixture with a new toggle of the same id: the old press cannot affect the new toggle", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const { x, y } = await pointerPress(page(), toggleIn("t1"), { release: false });
  await page().evaluate((markup) => {
    document.getElementById("fixture").innerHTML = markup;
  }, element("t1"));
  await watch("t1");
  await page().mouse.move(x, y);
  await page().mouse.up();
  // The replacement has no press in progress and no request outstanding.
  expect(await requests()).toHaveLength(0);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-011 Independence, nesting and restoration on destroy
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-011 two instances keep their own values and keys", async () => {
  await install();
  await suite.mount(`${element("a", "", "A", 'type="button" data-ui-key="a"')}${element("b", "", "B", 'type="button" data-ui-key="b"')}`);
  await watch("a");
  await watch("b");
  await pointerPress(page(), toggleIn("a"));
  await expect(toggleIn("a")).toHaveAttribute("aria-pressed", "true");
  await expect(toggleIn("b")).toHaveAttribute("aria-pressed", "false");
  expect(await toggleIn("a").getAttribute("data-ui-key")).toBe("a");
  expect(await toggleIn("b").getAttribute("data-ui-key")).toBe("b");
});

test("TOGGLE-BUTTON-011 Tab moves between two toggles natively, with no roving tabindex", async () => {
  await install();
  await suite.mount(`${element("a", "", "A")}${element("b", "", "B")}`);
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(nextKey());
  await expect(toggleIn("a")).toBeFocused();
  await page().keyboard.press(nextKey());
  await expect(toggleIn("b")).toBeFocused();
});

test("TOGGLE-BUTTON-011 the inner toggle keeps its own value while the outer element is attached", async () => {
  await install();
  await suite.mount(
    `<ui-toggle-button id="outer"><button type="button" data-ui-part="toggle">Outer</button><ui-toggle-button id="inner"><button type="button" data-ui-part="toggle">Inner</button></ui-toggle-button></ui-toggle-button>`,
  );
  await pointerPress(page(), page().locator("#inner " + TOGGLE));
  await expect(page().locator("#inner " + TOGGLE)).toHaveAttribute("aria-pressed", "true");
  await expect(page().locator("#outer > button")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-011 destroy removes the owned attributes and restores the host attributes", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">Bold</button>`);
  await page().evaluate(async () => {
    await window.__tg.attach("d1", "#d1", { defaultSelected: true });
  });
  await expect(page().locator("#d1")).toHaveAttribute("data-ui-root", "toggle-button");
  await page().evaluate(() => window.__tg.handles.d1.destroy());
  const after = await page().evaluate(() => {
    const b = document.getElementById("d1");
    return { pressed: b.getAttribute("aria-pressed"), root: b.getAttribute("data-ui-root"), state: b.getAttribute("data-ui-state") };
  });
  expect(after).toEqual({ pressed: null, root: null, state: null });
});

test("TOGGLE-BUTTON-011 a host change to aria-pressed made after attachment survives destroy", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">Bold</button>`);
  await page().evaluate(async () => {
    await window.__tg.attach("d1", "#d1", {});
    document.getElementById("d1").setAttribute("aria-pressed", "mixed");
    window.__tg.handles.d1.destroy();
  });
  await expect(page().locator("#d1")).toHaveAttribute("aria-pressed", "mixed");
});

test("TOGGLE-BUTTON-011 a host tabindex survives destroy when the toggle is not excluded from the tab order", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1" tabindex="0">Bold</button>`);
  await page().evaluate(async () => {
    await window.__tg.attach("d1", "#d1", {});
    window.__tg.handles.d1.destroy();
  });
  await expect(page().locator("#d1")).toHaveAttribute("tabindex", "0");
});

test("TOGGLE-BUTTON-011 g (amendment A-1) a button and a toggle button cannot both own one native button", async () => {
  await install();
  await suite.mount(`<button type="button" id="shared" data-ui-part="toggle">Shared</button>`);
  const outcome = await page().evaluate(async (buttonUrl) => {
    const button = await import(buttonUrl);
    const toggle = await import("/build/behaviours/toggle-button.js");
    const btn = document.getElementById("shared");
    const result = {};
    const handleButton = button.attachButton(btn, {});
    try {
      toggle.attachToggleButton(btn, {});
      result.toggleOverButton = "attached";
    } catch (error) {
      result.toggleOverButton = error.message;
    }
    handleButton.destroy();
    const handleToggle = toggle.attachToggleButton(btn, {});
    try {
      button.attachButton(btn, {});
      result.buttonOverToggle = "attached";
    } catch (error) {
      result.buttonOverToggle = error.message;
    }
    handleToggle.destroy();
    result.rootAfter = btn.getAttribute("data-ui-root");
    return result;
  }, BUTTON_BEHAVIOUR);
  expect(outcome).toEqual({
    toggleOverButton: "Toggle button is already attached",
    buttonOverToggle: "Button is already attached",
    rootAfter: null,
  });
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-012 Repeatability and leak regressions
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-012 the sequence of 001, 002 and 003 cases runs twice on one page with the same results", async () => {
  for (let pass = 0; pass < 2; pass += 1) {
    await install();
    await suite.mount(element("t1"));
    await watch("t1");
    await pointerPress(page(), toggleIn("t1"));
    await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
    expect(await requests()).toHaveLength(1);
    await suite.unmount();
    await install();
    await suite.mount(element("t1"), withOptions("t1", { selected: false }));
    await watch("t1");
    await policy("t1", "accept");
    await pointerPress(page(), toggleIn("t1"));
    await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
    expect(await changes()).toHaveLength(0);
    await suite.unmount();
  }
});

test("TOGGLE-BUTTON-012 create, destroy, create, press leaves one request and a released baseline", async () => {
  await install();
  await suite.mount(element("t1"));
  await suite.unmount();
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  expect(await requests()).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// TOGGLE-BUTTON-101 to 115 New requirements resolved from the brief and the source
// ---------------------------------------------------------------------------

test("TOGGLE-BUTTON-101 projection: aria-pressed is always true or false, tokens appear only when true, and no unrelated state is written", async () => {
  await install();
  await suite.mount(element("t1"));
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe(null);
  const written = await page().evaluate(() => {
    const wrapper = document.getElementById("t1");
    const b = wrapper.querySelector('[data-ui-part="toggle"]');
    return ["data-ui-activity", "data-ui-result", "data-ui-ready", "aria-readonly", "aria-invalid", "aria-required", "aria-busy"].filter((n) =>
      b.hasAttribute(n),
    );
  });
  expect(written).toEqual([]);
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "true");
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-root", "toggle-button");
  await page().evaluate(() => {
    document.getElementById("t1").options = { selected: true };
  });
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await dataState(`#t1 ${TOGGLE}`)).toBe("selected");
});

test("TOGGLE-BUTTON-102 invalid options throw TypeError and leave the state unchanged", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">Bold</button>`);
  const results = await page().evaluate(async () => {
    const mod = await import("/build/behaviours/toggle-button.js");
    const btn = document.getElementById("d1");
    const cases = [{ defaultSelected: "yes" }, { excludeFromTabOrder: 1 }, { preventFocusOnPress: "x" }, { autoFocus: null }, { onValueRequest: "no" }, { onValueChange: 3 }];
    const out = [];
    for (const options of cases) {
      try {
        mod.attachToggleButton(btn, options);
        out.push("no error");
      } catch (error) {
        out.push(error.constructor.name);
      }
    }
    const handle = mod.attachToggleButton(btn, { defaultSelected: true, foreignKey: 1 });
    let updateError = null;
    try {
      handle.update({ selected: 5 });
    } catch (error) {
      updateError = error.constructor.name;
    }
    const pressedAfterUpdate = btn.getAttribute("aria-pressed");
    handle.destroy();
    return { out, updateError, pressedAfterUpdate };
  });
  expect(results.out).toEqual(["TypeError", "TypeError", "TypeError", "TypeError", "TypeError", "TypeError"]);
  expect(results.updateError).toBe("TypeError");
  expect(results.pressedAfterUpdate).toBe("true");
});

test("TOGGLE-BUTTON-103 readonly, invalid, required and pending are not exposed: the controller writes none of their attributes", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  const written = await page().evaluate(() => {
    const wrapper = document.getElementById("t1");
    const b = wrapper.querySelector('[data-ui-part="toggle"]');
    const names = ["aria-readonly", "aria-invalid", "aria-required", "aria-busy", "data-ui-activity", "data-ui-result", "readonly", "required"];
    return names.filter((n) => b.hasAttribute(n) || wrapper.hasAttribute(n));
  });
  expect(written).toEqual([]);
});

test("TOGGLE-BUTTON-104 press details carry position for pointer phases and key for keyboard phases; none while disabled", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await pointerPress(page(), toggleIn("t1"));
  const start = (await pressPhases("t1")).find((e) => e.phase === "start");
  expect(typeof start.x).toBe("number");
  expect(typeof start.y).toBe("number");
  await toggleIn("t1").focus();
  await page().keyboard.press("Space");
  const keyboard = (await pressPhases("t1")).filter((e) => e.pointerType === "keyboard");
  expect(keyboard.length).toBeGreaterThan(0);
  expect(keyboard.every((e) => e.keyName === " ")).toBe(true);
  // A disabled toggle reports no phase at all. Reset the recorder first so earlier phases cannot leak in.
  await install();
  await suite.mount(element("t1", "", "Bold", 'type="button" disabled'));
  await watch("t1");
  await rawPress(toggleIn("t1"));
  expect(await pressPhases("t1")).toEqual([]);
});

test("TOGGLE-BUTTON-105 focus() focuses the native toggle, and is a no-op when disabled or unattached", async () => {
  await install();
  await suite.mount(element("t1"));
  await page().evaluate(() => document.getElementById("t1").focus());
  await expect(toggleIn("t1")).toBeFocused();
  await suite.mount(element("t1", "", "Bold", 'type="button" disabled'));
  await page().evaluate(() => document.getElementById("t1").focus());
  await expect(toggleIn("t1")).not.toBeFocused();
  await suite.mount(`<ui-toggle-button id="t1"></ui-toggle-button>`);
  await page().evaluate(() => document.getElementById("t1").focus());
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "false");
});

test("TOGGLE-BUTTON-106 autoFocus applies once at creation, not on update, reconnect or when disabled", async () => {
  await install();
  await suite.mount(element("t1", "auto-focus"));
  await expect(toggleIn("t1")).toBeFocused();
  await toggleIn("t1").evaluate((b) => b.blur());
  await page().evaluate(() => {
    document.getElementById("t1").options = { autoFocus: true };
  });
  await expect(toggleIn("t1")).not.toBeFocused();
  await page().evaluate(() => {
    const el = document.getElementById("t1");
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(toggleIn("t1")).not.toBeFocused();
  await suite.mount(element("t2", "auto-focus", "Bold", 'type="button" disabled'));
  await expect(toggleIn("t2")).not.toBeFocused();
});

test("TOGGLE-BUTTON-107 excludeFromTabOrder writes tabindex -1 so Tab skips the toggle, and turning it off restores the host value", async () => {
  await install();
  await suite.mount(`${element("t1", "exclude-from-tab-order")}<button type="button" id="next">Next</button>`);
  await expect(toggleIn("t1")).toHaveAttribute("tabindex", "-1");
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(nextKey());
  await expect(page().locator("#next")).toBeFocused();
  await expect(toggleIn("t1")).not.toBeFocused();
  await page().evaluate(() => document.getElementById("t1").focus());
  await expect(toggleIn("t1")).toBeFocused();
  // Turning the option off restores the host's own tabindex (here "0").
  await suite.mount(element("t2", "", "Bold", 'type="button" tabindex="0"'), withOptions("t2", { excludeFromTabOrder: true }));
  await expect(toggleIn("t2")).toHaveAttribute("tabindex", "-1");
  await page().evaluate(() => {
    document.getElementById("t2").options = {};
  });
  await expect(toggleIn("t2")).toHaveAttribute("tabindex", "0");
});

test("TOGGLE-BUTTON-108 preventFocusOnPress keeps focus where it was, activation still toggles, and keyboard focus is unaffected", async () => {
  await install();
  await suite.mount(element("t1", "prevent-focus-on-press"));
  await watch("t1");
  await page().evaluate(() => window.__tg.probe("t1", '#t1 [data-ui-part="toggle"]'));
  await page().locator("#before-fixture").focus();
  await pointerPress(page(), toggleIn("t1"));
  expect((await page().evaluate(() => window.__tg.mouse))[0].prevented).toBe(true);
  await expect(toggleIn("t1")).not.toBeFocused();
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  await page().locator("#before-fixture").focus();
  await page().keyboard.press(nextKey());
  await expect(toggleIn("t1")).toBeFocused();
});

test("TOGGLE-BUTTON-109 a host write to aria-pressed is not an input: it makes no request and refresh restores it", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").evaluate((b) => b.setAttribute("aria-pressed", "true"));
  expect(await events({ press: true })).toEqual([]);
  await page().evaluate(() => document.getElementById("t1").refresh());
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "false");
  expect(await requests()).toHaveLength(0);
});

test("TOGGLE-BUTTON-110 initial value precedence: selected, then defaultSelected, then host aria-pressed, then false", async () => {
  await install();
  const cases = [
    { label: "selected beats defaultSelected", markup: element("t1", "", "B", 'type="button" aria-pressed="false"'), options: { selected: true, defaultSelected: false }, expected: "true" },
    { label: "defaultSelected beats host aria-pressed", markup: element("t1", "", "B", 'type="button" aria-pressed="false"'), options: { defaultSelected: true }, expected: "true" },
    { label: "host aria-pressed beats the default", markup: element("t1", "", "B", 'type="button" aria-pressed="true"'), options: {}, expected: "true" },
    { label: "no value gives false", markup: element("t1", "", "B", 'type="button"'), options: {}, expected: "false" },
    { label: "the default-selected attribute beats host aria-pressed false", markup: element("t1", "default-selected", "B", 'type="button" aria-pressed="false"'), options: {}, expected: "true" },
  ];
  for (const item of cases) {
    await suite.mount(item.markup, Object.keys(item.options).length ? withOptions("t1", item.options) : undefined);
    await expect(toggleIn("t1"), item.label).toHaveAttribute("aria-pressed", item.expected);
    await suite.unmount();
  }
});

test("TOGGLE-BUTTON-111 Shift-click and Alt-click each toggle once, and the modifiers reach the request and the press detail", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  await toggleIn("t1").click({ modifiers: ["Shift"] });
  await toggleIn("t1").click({ modifiers: ["Alt"] });
  expect((await requests()).map((r) => ({ value: r.value, shift: r.shift, alt: r.alt }))).toEqual([
    { value: true, shift: true, alt: false },
    { value: false, shift: false, alt: true },
  ]);
  const firstStart = (await pressPhases("t1")).find((e) => e.phase === "start");
  expect(firstStart.shift).toBe(true);
});

test("TOGGLE-BUTTON-112 host ARIA passes through unchanged across click and refresh", async () => {
  await install();
  await suite.mount(
    element("t1", "", "Bold", 'type="button" aria-controls="panel" aria-expanded="false" aria-haspopup="menu" aria-describedby="hint" aria-details="more"'),
  );
  await pointerPress(page(), toggleIn("t1"));
  await page().evaluate(() => document.getElementById("t1").refresh());
  const attrs = await page().evaluate(() => {
    const b = document.querySelector('#t1 [data-ui-part="toggle"]');
    return ["aria-controls", "aria-expanded", "aria-haspopup", "aria-describedby", "aria-details"].map((n) => b.getAttribute(n));
  });
  expect(attrs).toEqual(["panel", "false", "menu", "hint", "more"]);
});

test("TOGGLE-BUTTON-113 the data-ui-key identity: the handle reads it, absent gives null, an empty key is invalid, and a key change keeps the uncontrolled value", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1" data-ui-key="alpha">A</button><button type="button" id="d2">B</button>`);
  const keys = await page().evaluate(async () => {
    const mod = await import("/build/behaviours/toggle-button.js");
    const one = mod.attachToggleButton(document.getElementById("d1"), {});
    const two = mod.attachToggleButton(document.getElementById("d2"), {});
    const result = { one: one.key, two: two.key };
    one.destroy();
    two.destroy();
    return result;
  });
  expect(keys).toEqual({ one: "alpha", two: null });
  await suite.mount(`<ui-toggle-button id="t1"><button type="button" data-ui-part="toggle" data-ui-key="">A</button></ui-toggle-button>`);
  expect(await suite.consumeBrowserErrors(/data-ui-key must not be empty/)).toHaveLength(1);
  await expect(page().locator("#t1")).toHaveAttribute("data-ui-ready", "false");
  // A key change on a ready element is a re-registration: the uncontrolled value survives it.
  await suite.mount(`<ui-toggle-button id="t2"><button type="button" data-ui-part="toggle" data-ui-key="a" aria-pressed="false">A</button></ui-toggle-button>`);
  await watch("t2");
  await pointerPress(page(), toggleIn("t2"));
  await page().evaluate(() => {
    document.querySelector('#t2 [data-ui-part="toggle"]').setAttribute("data-ui-key", "b");
  });
  await expect(toggleIn("t2")).toHaveAttribute("aria-pressed", "true");
  await pointerPress(page(), toggleIn("t2"));
  expect(await requests()).toHaveLength(2);
  await expect(toggleIn("t2")).toHaveAttribute("aria-pressed", "false");
});

test("TOGGLE-BUTTON-114 a touch tap toggles once (Playwright touch emulation, not a device)", async () => {
  await install();
  await suite.mount(element("t1"));
  await watch("t1");
  const box = await toggleIn("t1").boundingBox();
  await page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(toggleIn("t1")).toHaveAttribute("aria-pressed", "true");
  expect(await requests()).toHaveLength(1);
});

test("TOGGLE-BUTTON-115 destroy is idempotent, the handle becomes inert, and the native toggle can be attached again", async () => {
  await install();
  await suite.mount(`<button type="button" id="d1">A</button>`);
  const outcome = await page().evaluate(async () => {
    const mod = await import("/build/behaviours/toggle-button.js");
    const btn = document.getElementById("d1");
    const handle = mod.attachToggleButton(btn, {});
    handle.destroy();
    handle.destroy();
    handle.update({ defaultSelected: true });
    handle.focus();
    const afterInert = btn.getAttribute("aria-pressed");
    const again = mod.attachToggleButton(btn, { defaultSelected: true });
    const reattached = btn.getAttribute("aria-pressed");
    again.destroy();
    return { afterInert, reattached, released: btn.getAttribute("data-ui-root") };
  });
  expect(outcome).toEqual({ afterInert: null, reattached: "true", released: null });
});
