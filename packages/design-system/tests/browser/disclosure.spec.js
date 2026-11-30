// Disclosure family conformance. Contract: docs/implementation/contracts/disclosure.md
// (revision 1). Plain JavaScript, one file-owned page, no authored CSS. Exit and
// entry animations are Web Animations started by the case (a simulation of a host
// transition); find-in-page is simulated by fragment navigation (evidence gap G-01).
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks } from "./support/diagnostics.js";

const ENTRY = "/build/elements/disclosure.js";
const BEHAVIOUR = "/build/behaviours/disclosure.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-disclosure"],
  controlledClock: true,
  verifyReleased: expectReleased,
  styleOwnership: [
    {
      selector: '[data-ui-root="disclosure"] [data-ui-part="panel"]',
      properties: ["--ui-disclosure-panel-width", "--ui-disclosure-panel-height"],
    },
  ],
});

// ---------------------------------------------------------------- fixtures

const CONTENT = '<input type="text" aria-label="Name" id="name"><p id="needle">Panel content</p>';

/** The custom composition: heading with a button trigger, and a panel. */
function custom({ attrs = "", trigger = "", panel = "", content = CONTENT, label = "Shipping details", heading = "h3", type = 'type="button"' } = {}) {
  return `<ui-disclosure ${attrs}><${heading}><button ${type} data-ui-part="trigger" ${trigger}>${label}</button></${heading}><div data-ui-part="panel" ${panel}>${content}</div></ui-disclosure>`;
}

/** The native composition: a details whose summary is the trigger. */
function native({ attrs = "", trigger = "", panel = "", content = CONTENT, label = "Shipping details", details = "" } = {}) {
  return `<ui-disclosure ${attrs}><details ${details}><summary data-ui-part="trigger" ${trigger}>${label}</summary><div data-ui-part="panel" ${panel}>${content}</div></details></ui-disclosure>`;
}

const COMPOSITIONS = [
  ["native", native],
  ["custom", custom],
];

/** Text inputs around a disclosure, for focus and Tab-order cases. */
const around = (html) => `<input type="text" id="pre" aria-label="Before">${html}<input type="text" id="post" aria-label="After">`;

/** Record `ui-expanded-request` and `ui-expanded-change` on every disclosure in the fixture, before connection. */
function installLog(root) {
  const read = (el) => {
    const trigger = el.querySelector(':scope [data-ui-part="trigger"]');
    const panel = el.querySelector(':scope [data-ui-part="panel"]');
    const details = trigger && trigger.localName === "summary" ? trigger.parentElement : null;
    return {
      expanded: details ? details.open : trigger.getAttribute("aria-expanded") === "true",
      ariaExpanded: trigger.getAttribute("aria-expanded"),
      hidden: panel.getAttribute("hidden"),
      ariaHidden: panel.getAttribute("aria-hidden"),
      token: el.getAttribute("data-ui-state"),
      focusOnTrigger: document.activeElement === trigger,
    };
  };
  for (const element of root.querySelectorAll("ui-disclosure, [data-test-disclosure]")) {
    element.__log = [];
    element.__read = read;
    // Events bubble, so a nested disclosure's events also reach its ancestors; count only the element's own.
    element.addEventListener("ui-expanded-request", (event) => {
      if (event.target !== element) return;
      element.__log.push({
        name: "request",
        value: event.detail.value,
        key: event.detail.key,
        reason: event.detail.reason,
        hasEvent: !!event.detail.originalEvent,
        eventType: event.detail.originalEvent?.type,
        eventDetail: event.detail.originalEvent?.detail,
        keys: Object.keys(event.detail).sort(),
        cancelable: event.cancelable,
        bubbles: event.bubbles,
        composed: event.composed,
        at: read(element),
      });
      if (element.__cancel) event.preventDefault();
      element.__onrequest?.(event);
    });
    element.addEventListener("ui-expanded-change", (event) => {
      if (event.target !== element) return;
      element.__log.push({
        name: "change",
        value: event.detail.value,
        key: event.detail.key,
        reason: event.detail.reason,
        keys: Object.keys(event.detail).sort(),
        cancelable: event.cancelable,
        bubbles: event.bubbles,
        composed: event.composed,
        at: read(element),
      });
    });
  }
}

/** Mount markup with event logging, run `init(root, argument)` on the detached fixture, wait until ready. */
async function mount(html, { init, argument, ready = true } = {}) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(installLog);
    if (init) await fixture.evaluate(init, argument);
  });
  const page = suite.page;
  if (ready && (await page.locator("ui-disclosure").count())) {
    await expect(page.locator("ui-disclosure").first()).toHaveAttribute("data-ui-ready", "true");
  }
  return page;
}

/** The parts of the nth disclosure. */
function parts(page, n = 0, selector = "ui-disclosure") {
  const root = page.locator(selector).nth(n);
  return {
    root,
    trigger: root.locator('[data-ui-part="trigger"]').first(),
    panel: root.locator('[data-ui-part="panel"]').first(),
    details: root.locator("details").first(),
    input: root.locator("input").first(),
  };
}

const log = (p) => p.root.evaluate((el) => el.__log);
const clearLog = (p) => p.root.evaluate((el) => { el.__log.length = 0; });
const names = (entries) => entries.map((entry) => entry.name);
const requests = (entries) => entries.filter((entry) => entry.name === "request");
const changes = (entries) => entries.filter((entry) => entry.name === "change");

/** The committed expansion as the DOM shows it: aria-expanded (custom) or details.open (native). */
const isExpanded = (p, kind) => (kind === "native" ? p.details.evaluate((d) => d.open) : p.trigger.getAttribute("aria-expanded").then((v) => v === "true"));

async function expectCollapsed(p, kind) {
  if (kind === "custom") {
    await expect(p.trigger).toHaveAttribute("aria-expanded", "false");
    await expect(p.panel).toHaveAttribute("hidden", "until-found");
    await expect(p.panel).toHaveAttribute("aria-hidden", "true");
  } else {
    expect(await p.details.evaluate((d) => d.open)).toBe(false);
  }
  await expect(p.panel).toBeHidden();
}

async function expectExpanded(p, kind) {
  if (kind === "custom") {
    await expect(p.trigger).toHaveAttribute("aria-expanded", "true");
    await expect(p.panel).not.toHaveAttribute("hidden");
    await expect(p.panel).not.toHaveAttribute("aria-hidden");
  } else {
    expect(await p.details.evaluate((d) => d.open)).toBe(true);
  }
  await expect(p.panel).toBeVisible();
}

/** One browser task boundary (a MessageChannel message), so deferred platform work has run. */
async function task(page) {
  await page.evaluate(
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
const settleTasks = async (page) => {
  await task(page);
  await task(page);
};

/** Start a long finite Web Animation on the panel (a simulation of a host transition). */
function animate(p, { name = "main", on = "panel", infinite = false } = {}) {
  return p.root.evaluate(
    (el, config) => {
      const target = config.on === "panel" ? el.querySelector('[data-ui-part="panel"]') : el.querySelector(config.on);
      el.__animations ??= {};
      el.__animations[config.name] = target.animate([{ opacity: 1 }, { opacity: 0.99 }], config.infinite ? { duration: 1000, iterations: Infinity } : { duration: 1_000_000 });
    },
    { name, on, infinite },
  );
}
const finishAnimation = (p, name = "main") => p.root.evaluate((el, key) => el.__animations[key].finish(), name);
const cancelAnimation = (p, name = "main") => p.root.evaluate((el, key) => el.__animations[key].cancel(), name);

/** A snapshot of the panel's owned writes. */
const panelState = (p) =>
  p.panel.evaluate((panel) => ({
    hidden: panel.getAttribute("hidden"),
    ariaHidden: panel.getAttribute("aria-hidden"),
    inert: panel.hasAttribute("inert"),
    transition: panel.getAttribute("data-ui-transition"),
    role: panel.getAttribute("role"),
    labelledby: panel.getAttribute("aria-labelledby"),
    id: panel.id,
    width: panel.style.getPropertyValue("--ui-disclosure-panel-width"),
    height: panel.style.getPropertyValue("--ui-disclosure-panel-height"),
  }));

/** Navigate to a fragment inside the panel, restoring the location afterwards (find-in-page simulation, G-01). */
async function reveal(page, id = "needle") {
  suite.trackHostCleanup(() =>
    page.evaluate(() => {
      history.replaceState(null, "", location.pathname + location.search);
      window.scrollTo(0, 0);
    }),
  );
  await page.evaluate((target) => {
    history.replaceState(null, "", location.pathname + location.search);
    location.hash = `#${target}`;
  }, id);
}

/** Press the trigger from the keyboard. */
async function press(page, p, key = "Enter") {
  await p.trigger.focus();
  await page.keyboard.press(key);
}

/** Set `.options` of the nth disclosure to `{...current, ...patch}` in the page. */
const merge = (p, patch) => p.root.evaluate((el, change) => { el.options = { ...el.options, ...change }; }, patch);

/** A listener on the first disclosure that accepts every request by assigning the requested value. */
const acceptRequests = (p) =>
  p.root.evaluate((el) => {
    el.__onrequest = (event) => {
      el.options = { ...el.options, expanded: event.detail.value };
    };
  });

const controlled = (value) => ({
  init: (root, expanded) => {
    for (const el of root.querySelectorAll("ui-disclosure")) el.options = { expanded };
  },
  argument: value,
});

// ----------------------------------------------------------- DISCLOSURE-001

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-001 collapsed by default exposes collapsed semantics [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await expectCollapsed(p, kind);
    await expect(p.root).not.toHaveAttribute("data-ui-state");
    expect(await log(p)).toEqual([]);
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  });

  test(`DISCLOSURE-001 default-expanded attribute starts expanded [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }));
    const p = parts(page);
    await expectExpanded(p, kind);
    await expect(p.root).toHaveAttribute("data-ui-state", "expanded");
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-001 collapse and expand retain the panel's DOM and values [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }));
    const p = parts(page);
    await p.input.fill("kept");
    await p.input.evaluate((input) => { input.__marker = true; });
    await press(page, p);
    await expectCollapsed(p, kind);
    await press(page, p);
    await expectExpanded(p, kind);
    expect(await p.input.evaluate((input) => [input.__marker, input.value, input.isConnected])).toEqual([true, "kept", true]);
  });
}

test("DISCLOSURE-001 declarative details works without the controller", async () => {
  const page = await mount(
    '<details id="plain"><summary id="plain-summary">Plain</summary><p>Plain content</p></details>',
    { ready: false },
  );
  const details = page.locator("#plain");
  await page.locator("#plain-summary").click();
  expect(await details.evaluate((d) => d.open)).toBe(true);
  await page.locator("#plain-summary").focus();
  await page.keyboard.press("Enter");
  expect(await details.evaluate((d) => d.open)).toBe(false);
  await page.keyboard.press("Space");
  expect(await details.evaluate((d) => d.open)).toBe(true);
  expect(await page.locator("#fixture").evaluate((el) => [...el.querySelectorAll("*")].flatMap((n) => n.getAttributeNames()).filter((a) => a.startsWith("data-ui")))).toEqual([]);
});

test("DISCLOSURE-001 native composition has no presence phase or size properties", async () => {
  const page = await mount(native({ attrs: "default-expanded" }));
  const p = parts(page);
  const seen = await p.root.evaluate((el) => {
    const panel = el.querySelector('[data-ui-part="panel"]');
    const names = new Set();
    new MutationObserver((records) => { for (const r of records) names.add(r.attributeName); }).observe(panel, { attributes: true });
    window.__seen = names;
    return true;
  });
  expect(seen).toBe(true);
  await animate(p);
  await press(page, p);
  await expectCollapsed(p, "native");
  await press(page, p);
  await expectExpanded(p, "native");
  await finishAnimation(p);
  await settleTasks(page);
  const written = await page.evaluate(() => [...window.__seen]);
  expect(written.filter((name) => ["data-ui-transition", "inert", "aria-hidden", "hidden", "style"].includes(name))).toEqual([]);
  expect((await panelState(p)).width).toBe("");
});

// ----------------------------------------------------------- DISCLOSURE-002

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-002 uncontrolled toggle sends one request and one change per press [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await press(page, p);
    await expectExpanded(p, kind);
    await press(page, p);
    await expectCollapsed(p, kind);
    const entries = await log(p);
    expect(names(entries)).toEqual(["request", "change", "request", "change"]);
    const [openRequest, openChange, closeRequest, closeChange] = entries;
    expect(openRequest).toMatchObject({ value: true, key: null, reason: "trigger", hasEvent: true, cancelable: true, bubbles: true, composed: true });
    expect(openRequest.keys).toEqual(["key", "originalEvent", "reason", "value"]);
    // The request sees the old state, the change the new one, already projected.
    expect(openRequest.at.expanded).toBe(false);
    expect(openChange).toMatchObject({ value: true, key: null, reason: "trigger", cancelable: false, bubbles: true, composed: true });
    expect(openChange.keys).toEqual(["key", "reason", "value"]);
    expect(openChange.at.expanded).toBe(true);
    expect(closeRequest).toMatchObject({ value: false, reason: "trigger" });
    expect(closeRequest.at.expanded).toBe(true);
    expect(closeChange).toMatchObject({ value: false });
    expect(closeChange.at.expanded).toBe(false);
  });

  test(`DISCLOSURE-002 controlled refusal leaves the committed state unchanged [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await press(page, p);
    await settleTasks(page);
    const entries = await log(p);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ name: "request", value: true, reason: "trigger" });
    await expectCollapsed(p, kind);
    await expect(p.root).not.toHaveAttribute("data-ui-state");
  });

  test(`DISCLOSURE-002 controlled collapse refusal keeps the disclosure expanded [${kind}]`, async () => {
    const page = await mount(build(), controlled(true));
    const p = parts(page);
    await press(page, p);
    await settleTasks(page);
    const entries = await log(p);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ name: "request", value: false, reason: "trigger" });
    await expectExpanded(p, kind);
    await expect(p.root).toHaveAttribute("data-ui-state", "expanded");
  });

  test(`DISCLOSURE-002 controlled acceptance inside the request listener [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await acceptRequests(p);
    await press(page, p);
    await expectExpanded(p, kind);
    const entries = await log(p);
    expect(names(entries)).toEqual(["request"]);
  });

  test(`DISCLOSURE-002 controlled acceptance after the request settles [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await press(page, p);
    for (let round = 0; round < 3; round++) await settleTasks(page);
    await expectCollapsed(p, kind);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
    expect(names(await log(p))).toEqual(["request"]);
  });

  test(`DISCLOSURE-002 host updates apply without requests or change events [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
    await merge(p, { expanded: false });
    await expectCollapsed(p, kind);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-002 preventDefault does not change controlled ownership [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await p.root.evaluate((el) => { el.__cancel = true; });
    await press(page, p);
    await settleTasks(page);
    await expectCollapsed(p, kind);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
  });

  test(`DISCLOSURE-002 update never changes uncontrolled expansion [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await p.root.evaluate((el) => { el.options = { defaultExpanded: true }; });
    await expectCollapsed(p, kind);
    expect(await p.root.evaluate((el) => el.options.defaultExpanded)).toBe(true);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-002 controlled initial expanded value [${kind}]`, async () => {
    const page = await mount(build(), controlled(true));
    const p = parts(page);
    await expectExpanded(p, kind);
    expect(await log(p)).toEqual([]);
  });
}

test("DISCLOSURE-002 controlled value takes precedence over defaultExpanded", async () => {
  const page = await mount(custom(), {
    init: (root) => {
      root.querySelector("ui-disclosure").options = { expanded: false, defaultExpanded: true };
    },
  });
  await expectCollapsed(parts(page), "custom");
});

// ----------------------------------------------------------- DISCLOSURE-003

for (const [kind, build] of COMPOSITIONS) {
  const fixture = () => around(build());

  for (const key of ["Enter", "Space"]) {
    test(`DISCLOSURE-003 ${key} toggles once [${kind}]`, async () => {
      const page = await mount(fixture());
      const p = parts(page);
      await press(page, p, key);
      await expectExpanded(p, kind);
      expect(requests(await log(p))).toHaveLength(1);
      expect(requests(await log(p))[0]).toMatchObject({ reason: "trigger", value: true });
    });
  }

  test(`DISCLOSURE-003 pointer press toggles once [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await pointerPress(page, p.trigger);
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-003 held Enter does not repeat the toggle [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await p.trigger.focus();
    for (let repeat = 0; repeat < 3; repeat++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-003 held Space does not repeat the toggle [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await p.trigger.focus();
    for (let repeat = 0; repeat < 2; repeat++) await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-003 a modified click toggles once [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await page.keyboard.down("Shift");
    await pointerPress(page, p.trigger);
    await page.keyboard.up("Shift");
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-003 pressing panel content does not toggle [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "default-expanded" })));
    const p = parts(page);
    await pointerPress(page, p.input);
    await pointerPress(page, p.panel.locator("p"));
    await expectExpanded(p, kind);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-003 keys other than Enter and Space do nothing [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await p.trigger.focus();
    for (const key of ["Escape", "ArrowDown", "ArrowUp", "Home", "End"]) await page.keyboard.press(key);
    await expectCollapsed(p, kind);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-003 programmatic click toggles once [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    await p.trigger.evaluate((el) => el.click());
    await expectExpanded(p, kind);
    const entries = requests(await log(p));
    expect(entries).toHaveLength(1);
    expect(entries[0].eventDetail).toBe(0);
  });

  test(`DISCLOSURE-003 a press released off the trigger does not toggle [${kind}]`, async () => {
    const page = await mount(fixture());
    const p = parts(page);
    const { x, y } = await pointerPress(page, p.trigger, { release: false });
    await page.mouse.move(x + 400, y + 300, { steps: 3 });
    await page.mouse.up();
    await settleTasks(page);
    await expectCollapsed(p, kind);
    expect(await log(p)).toEqual([]);
  });
}

// ----------------------------------------------------------- DISCLOSURE-004

/** Activate a disabled trigger every way the browser allows. */
async function tryActivate(page, p, kind) {
  if (kind === "custom") {
    expect(await p.trigger.evaluate((b) => b.disabled)).toBe(true);
    await p.trigger.evaluate((b) => b.click());
  } else {
    await pointerPress(page, p.trigger);
    await p.trigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
  }
  await settleTasks(page);
}

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-004 disabled collapsed ignores activation [${kind}]`, async () => {
    const page = await mount(build({ attrs: "disabled" }));
    const p = parts(page);
    await tryActivate(page, p, kind);
    await expectCollapsed(p, kind);
    expect(await log(p)).toEqual([]);
    if (kind === "native") await expect(p.trigger).toHaveAttribute("aria-disabled", "true");
    await expect(p.root).toHaveAttribute("data-ui-state", "disabled");
  });

  test(`DISCLOSURE-004 disabled expanded ignores activation [${kind}]`, async () => {
    const page = await mount(build({ attrs: "disabled default-expanded" }));
    const p = parts(page);
    await tryActivate(page, p, kind);
    await expectExpanded(p, kind);
    expect(await log(p)).toEqual([]);
    await expect(p.panel.locator("input")).toBeVisible();
  });

  test(`DISCLOSURE-004 disabling an open disclosure does not close it [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }));
    const p = parts(page);
    await merge(p, { disabled: true });
    await expectExpanded(p, kind);
    await expect(p.root).toHaveAttribute("data-ui-state", "disabled expanded");
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-004 enabling restores the trigger's authored attributes [${kind}]`, async () => {
    const authored = kind === "custom" ? 'disabled="authored"' : 'aria-disabled="false"';
    const page = await mount(build({ trigger: authored }));
    const p = parts(page);
    const read = () => p.trigger.evaluate((el) => [el.getAttribute("disabled"), el.getAttribute("aria-disabled")]);
    const original = await read();
    await merge(p, { disabled: true });
    expect(await read()).not.toEqual(original);
    expect(await read()).toEqual(kind === "custom" ? ["", null] : [null, "true"]);
    await merge(p, { disabled: false });
    expect(await read()).toEqual(original);
    // A native summary is enabled again; a button the host disabled itself stays host-disabled.
    if (kind === "native") {
      await press(page, p);
      await expectExpanded(p, kind);
    } else {
      expect(await p.trigger.evaluate((b) => b.disabled)).toBe(true);
    }
  });

  test(`DISCLOSURE-004 commands are rejected while disabled [${kind}]`, async () => {
    const page = await mount(build({ attrs: "disabled" }));
    const p = parts(page);
    await p.root.evaluate((el) => {
      el.expand();
      el.toggle();
      el.setExpanded(true);
      el.collapse();
    });
    await expectCollapsed(p, kind);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-004 disabled does not gate the host's value channel [${kind}]`, async () => {
    const page = await mount(build({ attrs: "disabled" }), controlled(false));
    const p = parts(page);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
    await merge(p, { expanded: false });
    await expectCollapsed(p, kind);
    await expect(p.root).toHaveAttribute("data-ui-state", "disabled");
  });

  test(`DISCLOSURE-004 disabled summary stays focusable and disabled button does not [${kind}]`, async () => {
    const page = await mount(build({ attrs: "disabled" }));
    const p = parts(page);
    const focused = await p.trigger.evaluate((el) => {
      el.focus();
      return document.activeElement === el;
    });
    expect(focused).toBe(kind === "native");
  });
}

test("DISCLOSURE-004 disabled attribute uses presence semantics", async () => {
  const page = await mount(custom({ attrs: 'disabled="false"' }));
  const p = parts(page);
  expect(await p.trigger.evaluate((b) => b.disabled)).toBe(true);
  await p.root.evaluate((el) => el.removeAttribute("disabled"));
  expect(await p.trigger.evaluate((b) => b.disabled)).toBe(false);
  await press(page, p);
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-004 a disabled fieldset natively blocks the custom trigger", async () => {
  const page = await mount(`<fieldset disabled>${custom()}</fieldset>`);
  const p = parts(page);
  expect(await p.trigger.evaluate((b) => b.matches(":disabled"))).toBe(true);
  await p.trigger.evaluate((b) => b.click());
  await settleTasks(page);
  await expectCollapsed(p, "custom");
  expect(await log(p)).toEqual([]);
  // Boundary: the token reflects the option only.
  await expect(p.root).not.toHaveAttribute("data-ui-state");
});

test("DISCLOSURE-004 a disabled fieldset does not disable a summary", async () => {
  const page = await mount(`<fieldset disabled>${native()}</fieldset>`);
  const p = parts(page);
  await press(page, p);
  await expectExpanded(p, "native");
  expect(requests(await log(p))).toHaveLength(1);
  await expect(p.root).not.toHaveAttribute("data-ui-state", /disabled/);
});

// ----------------------------------------------------------- DISCLOSURE-005

/** Tab stops from the input before the disclosure until the input after it (or six stops). */
async function tabStops(page) {
  await page.locator("#pre").focus();
  const stops = [];
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press("Tab");
    const id = await page.evaluate(() => document.activeElement.getAttribute("data-ui-part") || document.activeElement.id || document.activeElement.localName);
    stops.push(id);
    if (id === "post") break;
  }
  return stops;
}
const activeId = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.localName);

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-005 collapsing moves focus from the panel to the trigger first [${kind}]`, async () => {
    const page = await mount(around(build()), controlled(true));
    const p = parts(page);
    await p.input.focus();
    const during = await p.root.evaluate((el) => {
      el.options = { ...el.options, expanded: false };
      return document.activeElement === el.querySelector('[data-ui-part="trigger"]');
    });
    expect(during).toBe(true);
    await expectCollapsed(p, kind);
    expect(await p.trigger.evaluate((el) => document.activeElement === el)).toBe(true);
  });

  test(`DISCLOSURE-005 keyboard collapse keeps focus on the trigger [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "default-expanded" })));
    const p = parts(page);
    await press(page, p);
    await expectCollapsed(p, kind);
    expect(await p.trigger.evaluate((el) => document.activeElement === el)).toBe(true);
  });

  test(`DISCLOSURE-005 collapse command recovers focus [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "default-expanded" })));
    const p = parts(page);
    await p.input.focus();
    const after = await p.root.evaluate((el) => {
      el.collapse();
      return document.activeElement === el.querySelector('[data-ui-part="trigger"]');
    });
    expect(after).toBe(true);
    const entries = await log(p);
    expect(names(entries)).toEqual(["request", "change"]);
    expect(entries[0]).toMatchObject({ reason: "command", value: false, hasEvent: false });
    expect(entries[1].at.expanded).toBe(false);
  });

  test(`DISCLOSURE-005 recovery falls back when the trigger cannot take focus [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "disabled default-expanded" })), controlled(true));
    const p = parts(page);
    await p.input.focus();
    await merge(p, { expanded: false });
    await expectCollapsed(p, kind);
    const inside = await p.panel.evaluate((panel) => panel.contains(document.activeElement));
    expect(inside).toBe(false);
    if (kind === "native") expect(await p.trigger.evaluate((el) => document.activeElement === el)).toBe(true);
    else expect(await activeId(page)).toBe("body");
  });

  test(`DISCLOSURE-005 focus inside a nested disclosure returns to the outer trigger [${kind}]`, async () => {
    const inner = build({ attrs: "default-expanded", label: "Inner details", content: '<input type="text" aria-label="Inner field" id="inner-field">' });
    const page = await mount(around(build({ attrs: "default-expanded", content: inner })), {
      init: (root) => {
        root.querySelector("ui-disclosure").options = { expanded: true };
      },
    });
    const outer = parts(page, 0);
    const nested = parts(page, 1);
    await page.locator("#inner-field").focus();
    await merge(outer, { expanded: false });
    await expectCollapsed(outer, kind);
    expect(await outer.trigger.evaluate((el) => document.activeElement === el)).toBe(true);
    expect(await log(nested)).toEqual([]);
    expect(await isExpanded(nested, kind)).toBe(true);
  });

  test(`DISCLOSURE-005 collapsing leaves focus outside the panel alone [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "default-expanded" })));
    const p = parts(page);
    await page.locator("#post").focus();
    await p.root.evaluate((el) => el.collapse());
    await expectCollapsed(p, kind);
    expect(await activeId(page)).toBe("post");
  });

  test(`DISCLOSURE-005 collapsed content is not in sequential navigation [${kind}]`, async () => {
    const page = await mount(around(build()));
    const p = parts(page);
    const stops = await tabStops(page);
    expect(stops).not.toContain("name");
    expect(stops.at(-1)).toBe("post");
    // Playwright WebKit does not Tab onto buttons (D-017, D-043); the trigger is asserted in the other engines.
    if (test.info().project.name !== "webkit" || kind === "native") expect(stops).toContain("trigger");
    if (kind === "custom") {
      // While an exit animation runs the panel is still rendered but inert.
      await p.root.evaluate((el) => el.expand());
      await animate(p);
      await p.root.evaluate((el) => el.collapse());
      await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
      const exiting = await tabStops(page);
      expect(exiting).not.toContain("name");
      expect(exiting.at(-1)).toBe("post");
      await finishAnimation(p);
    }
  });

  test(`DISCLOSURE-005 re-expanded content is reachable again [${kind}]`, async () => {
    const page = await mount(around(build()));
    const p = parts(page);
    await p.root.evaluate((el) => {
      el.expand();
      el.collapse();
      el.expand();
    });
    await expectExpanded(p, kind);
    await p.trigger.focus();
    await page.keyboard.press("Tab");
    expect(await activeId(page)).toBe("name");
  });
}

test("DISCLOSURE-005 focus recovery precedes the exit animation", async () => {
  const page = await mount(around(custom({ attrs: "default-expanded" })));
  const p = parts(page);
  await animate(p);
  await p.input.focus();
  const during = await p.root.evaluate((el) => {
    el.collapse();
    const panel = el.querySelector('[data-ui-part="panel"]');
    return [document.activeElement === el.querySelector('[data-ui-part="trigger"]'), panel.hasAttribute("inert"), panel.hasAttribute("hidden")];
  });
  expect(during).toEqual([true, true, false]);
  await finishAnimation(p);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
});

// ----------------------------------------------------------- DISCLOSURE-006

const LABEL = "Shipping details";

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-006 group panel is named by its trigger [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }));
    const p = parts(page);
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(1);
    expect(await p.panel.getAttribute("aria-labelledby")).toBe(await p.trigger.getAttribute("id"));
    await expect(p.panel).toHaveAttribute("role", "group");
  });

  test(`DISCLOSURE-006 region panel is a named region [${kind}]`, async () => {
    const page = await mount(build({ attrs: 'default-expanded panel-role="region"' }));
    await expect(page.getByRole("region", { name: LABEL })).toHaveCount(1);
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(0);
  });

  test(`DISCLOSURE-006 the trigger names the panel even when the host supplies aria-label (source parity) [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded", panel: 'aria-label="Other"' }));
    const p = parts(page);
    expect(await p.panel.getAttribute("aria-labelledby")).toBe(await p.trigger.getAttribute("id"));
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(1);
  });

  test(`DISCLOSURE-006 a host aria-labelledby is replaced by the trigger and restored on removal (source parity) [${kind}]`, async () => {
    const page = await mount(`<span id="alt">Alternative</span>${build({ attrs: "default-expanded", panel: 'aria-labelledby="alt"' })}`);
    const p = parts(page);
    expect(await p.panel.getAttribute("aria-labelledby")).toBe(await p.trigger.getAttribute("id"));
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(1);
    const restored = await p.panel.evaluate((panel) => {
      panel.closest("[data-ui-root]").remove();
      return panel.getAttribute("aria-labelledby");
    });
    expect(restored).toBe("alt");
  });

  test(`DISCLOSURE-006 collapsed panel is absent from the accessibility tree [${kind}]`, async () => {
    const page = await mount(`${build()}${build({ attrs: 'panel-role="region"', label: "Second" })}`);
    // A native details element is itself an unnamed group; the panels are the named ones.
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Second" })).toHaveCount(0);
  });
}

test("DISCLOSURE-006 nested headings keep distinct trigger and panel names", async () => {
  const inner = custom({ attrs: "default-expanded", label: "Inner details", heading: "h4", content: "<p>Inner</p>" });
  const page = await mount(custom({ attrs: "default-expanded", content: inner }));
  const outer = parts(page, 0);
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 3 }).getByRole("button", { name: LABEL })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 4 }).getByRole("button", { name: "Inner details" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: LABEL })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "Inner details" })).toHaveCount(1);
  expect(await outer.panel.getAttribute("aria-labelledby")).toBe(await outer.trigger.getAttribute("id"));
});

test("DISCLOSURE-006 panel name follows the trigger's text", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.trigger.evaluate((el) => { el.textContent = "Renamed"; });
  await expect(page.getByRole("group", { name: "Renamed" })).toHaveCount(1);
});

// ----------------------------------------------------------- DISCLOSURE-007

/** Wait until the log has `count` entries, then give late platform events time to arrive. */
async function logged(page, p, count) {
  await expect.poll(async () => (await log(p)).length).toBe(count);
  await settleTasks(page);
  await settleTasks(page);
  return log(p);
}

test("DISCLOSURE-007 native open is observed as a native request", async () => {
  const page = await mount(native());
  const p = parts(page);
  await p.details.evaluate((d) => { d.open = true; });
  const entries = await logged(page, p, 2);
  expect(names(entries)).toEqual(["request", "change"]);
  expect(entries[0]).toMatchObject({ value: true, reason: "native", eventType: "toggle" });
  expect(entries[1]).toMatchObject({ value: true, reason: "native" });
  await expect(p.root).toHaveAttribute("data-ui-state", "expanded");
  await expectExpanded(p, "native");
});

test("DISCLOSURE-007 native change refused by a controlled host is reverted", async () => {
  const page = await mount(native(), controlled(false));
  const p = parts(page);
  await p.details.evaluate((d) => { d.open = true; });
  const entries = await logged(page, p, 1);
  expect(entries[0]).toMatchObject({ name: "request", value: true, reason: "native" });
  await expectCollapsed(p, "native");
});

test("DISCLOSURE-007 native change accepted by a controlled host stays", async () => {
  const page = await mount(native(), controlled(false));
  const p = parts(page);
  await acceptRequests(p);
  await p.details.evaluate((d) => { d.open = true; });
  const entries = await logged(page, p, 1);
  expect(names(entries)).toEqual(["request"]);
  await expectExpanded(p, "native");
});

test("DISCLOSURE-007 coalesced native toggles produce nothing", async () => {
  const page = await mount(native());
  const p = parts(page);
  await p.details.evaluate((d) => {
    d.open = true;
    d.open = false;
  });
  await settleTasks(page);
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
  await expectCollapsed(p, "native");
});

test("DISCLOSURE-007 cancelled native open is reverted", async () => {
  const page = await mount(native());
  const p = parts(page);
  await p.root.evaluate((el) => { el.__cancel = true; });
  await p.details.evaluate((d) => { d.open = true; });
  const entries = await logged(page, p, 1);
  expect(names(entries)).toEqual(["request"]);
  await expectCollapsed(p, "native");
});

test("DISCLOSURE-007 a late toggle after host updates raises no request", async () => {
  const page = await mount(native(), controlled(false));
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.options = { ...el.options, expanded: true };
    el.options = { ...el.options, expanded: false };
  });
  await settleTasks(page);
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
  await expectCollapsed(p, "native");
});

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-007 rapid host updates resolve to the newest value [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    for (const final of [true, false, true]) {
      await p.root.evaluate((el, last) => {
        let value = !last;
        for (let step = 0; step < 10; step++) {
          value = !value;
          el.options = { ...el.options, expanded: value };
        }
        if (value !== last) el.options = { ...el.options, expanded: last };
      }, final);
      await settleTasks(page);
      if (final) await expectExpanded(p, kind);
      else await expectCollapsed(p, kind);
    }
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-007 a request answered with either value resolves to the host's value [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await press(page, p);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
    await merge(p, { expanded: false });
    await press(page, p);
    await merge(p, { expanded: false, disabled: true });
    await settleTasks(page);
    await expectCollapsed(p, kind);
    await expect(p.root).toHaveAttribute("data-ui-state", "disabled");
    expect(requests(await log(p))).toHaveLength(2);
  });
}

test("DISCLOSURE-007 rapid reopen ignores the stale exit completion", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.panel.evaluate((panel) => {
    window.__hidden = [];
    new MutationObserver((records) => { for (const r of records) window.__hidden.push(panel.getAttribute("hidden")); }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  });
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await p.root.evaluate((el) => el.expand());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "entering");
  await finishAnimation(p);
  await expect(p.panel).not.toHaveAttribute("data-ui-transition");
  await expectExpanded(p, "custom");
  expect((await page.evaluate(() => window.__hidden)).filter((value) => value !== null)).toEqual([]);
});

test("DISCLOSURE-007 only the newest exit completion hides the panel", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p, { name: "a" });
  await p.root.evaluate((el) => el.collapse());
  await p.root.evaluate((el) => el.expand());
  await animate(p, { name: "b" });
  await p.root.evaluate((el) => el.collapse());
  await finishAnimation(p, "a");
  await settleTasks(page);
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  expect((await panelState(p)).hidden).toBeNull();
  await finishAnimation(p, "b");
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  const state = await panelState(p);
  expect(state.inert).toBe(false);
  expect(state.transition).toBeNull();
});

test("DISCLOSURE-007 identical snapshots and refresh emit nothing", async () => {
  const page = await mount(custom(), controlled(false));
  const p = parts(page);
  await p.root.evaluate((el) => {
    for (let count = 0; count < 3; count++) el.options = { ...el.options };
    el.refresh();
  });
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-007 reentrant commands from a request listener are queued", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => {
    let done = false;
    el.__onrequest = () => {
      if (done) return;
      done = true;
      el.collapse();
      el.expand();
    };
  });
  await press(page, p);
  await expectExpanded(p, "custom");
  const entries = await log(p);
  expect(requests(entries).map((entry) => [entry.reason, entry.value])).toEqual([
    ["trigger", true],
    ["command", true],
  ]);
  expect(changes(entries)).toHaveLength(1);
  expect(changes(entries)[0]).toMatchObject({ value: true, reason: "command" });
});

// ----------------------------------------------------------- DISCLOSURE-008

/** Replace the panel element of the first disclosure with a new one, keeping the old one for inspection. */
const replacePanel = (p, html = '<div data-ui-part="panel"><p id="fresh">Fresh content</p></div>') =>
  p.root.evaluate((el, markup) => {
    const old = el.querySelector('[data-ui-part="panel"]');
    const template = document.createElement("template");
    template.innerHTML = markup;
    window.__old = old;
    old.replaceWith(template.content.firstElementChild);
  }, html);

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-008 replacing the panel reattaches and preserves expansion [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await press(page, p);
    await expectExpanded(p, kind);
    await clearLog(p);
    await replacePanel(p);
    await expect(p.panel.locator("#fresh")).toBeVisible();
    await expect(p.panel).toHaveAttribute("role", "group");
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await expectExpanded(p, kind);
    expect(await p.trigger.getAttribute("aria-controls")).toBe(await p.panel.getAttribute("id"));
    expect(await p.panel.getAttribute("aria-labelledby")).toBe(await p.trigger.getAttribute("id"));
    expect(await page.evaluate(() => window.__old.getAttributeNames())).toEqual(["data-ui-part"]);
    expect(await log(p)).toEqual([]);
  });

  test(`DISCLOSURE-008 replacing the trigger rewires activation [${kind}]`, async () => {
    const page = await mount(build({ trigger: 'title="old"' }));
    const p = parts(page);
    await p.root.evaluate((el, composition) => {
      const old = el.querySelector('[data-ui-part="trigger"]');
      const next = old.cloneNode(true);
      next.removeAttribute("id");
      next.removeAttribute("aria-controls");
      next.removeAttribute("aria-expanded");
      next.removeAttribute("title");
      el.__authored = [...old.getAttributeNames()];
      old.replaceWith(next);
      const holder = document.createElement("div");
      holder.id = "elsewhere";
      holder.append(old);
      document.getElementById("fixture").append(holder);
      window.__old = old;
      return composition;
    }, kind);
    await expect(p.trigger).toHaveAttribute("aria-controls", /.+/);
    await press(page, p);
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
    const oldState = await page.evaluate(() => [window.__old.getAttribute("aria-expanded"), window.__old.getAttribute("aria-controls"), window.__old.getAttribute("disabled"), window.__old.getAttribute("aria-disabled")]);
    expect(oldState).toEqual([null, null, null, null]);
    await page.evaluate(() => window.__old.click());
    await settleTasks(page);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-008 a removed panel waits and a new one reattaches [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }));
    const p = parts(page);
    await p.panel.evaluate((panel) => {
      window.__old = panel;
      panel.remove();
    });
    await expect(p.root).toHaveAttribute("data-ui-ready", "false");
    expect(await page.evaluate(() => window.__old.getAttributeNames())).toEqual(["data-ui-part"]);
    await expect(p.trigger).toBeEnabled();
    await p.root.evaluate((el, composition) => {
      const panel = document.createElement("div");
      panel.setAttribute("data-ui-part", "panel");
      panel.innerHTML = "<p>Again</p>";
      (composition === "native" ? el.querySelector("details") : el).append(panel);
    }, kind);
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await clearLog(p);
    await press(page, p);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-008 reconnect preserves uncontrolled expansion [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await press(page, p);
    await expectExpanded(p, kind);
    await clearLog(p);
    await p.root.evaluate((el) => {
      const parent = el.parentNode;
      el.remove();
      parent.append(el);
    });
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await expectExpanded(p, kind);
    expect(await log(p)).toEqual([]);
  });
}

test("DISCLOSURE-008 replacing the panel during an exit cancels the stale wait", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await replacePanel(p);
  await expect(p.panel.locator("#fresh")).toBeAttached();
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  await finishAnimation(p);
  await settleTasks(page);
  expect(await page.evaluate(() => window.__old.getAttributeNames())).toEqual(["data-ui-part"]);
  const state = await panelState(p);
  expect([state.inert, state.transition]).toEqual([false, null]);
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-008 reconnect of a controlled disclosure follows the host", async () => {
  const page = await mount(custom(), controlled(true));
  const p = parts(page);
  await expectExpanded(p, "custom");
  await p.root.evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    el.options = { expanded: false };
    parent.append(el);
  });
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-008 reconnect during an exit applies a plain collapse", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await p.root.evaluate((el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  const state = await panelState(p);
  expect([state.inert, state.transition]).toEqual([false, null]);
  await finishAnimation(p);
  await settleTasks(page);
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-008 replacing panel content does not reattach", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.root.evaluate((el) => {
    window.__ready = [];
    new MutationObserver((records) => { for (const _record of records) window.__ready.push(el.getAttribute("data-ui-ready")); }).observe(el, { attributes: true, attributeFilter: ["data-ui-ready"] });
  });
  await p.input.focus();
  await p.panel.evaluate((panel) => { panel.innerHTML = "<p id='replaced'>Replaced</p>"; });
  await settleTasks(page);
  expect(await page.evaluate(() => window.__ready)).toEqual([]);
  await expect(p.panel).toHaveAttribute("role", "group");
  await press(page, p);
  await expectCollapsed(p, "custom");
});

// ----------------------------------------------------------- DISCLOSURE-009

/** Replace the tag of every disclosure in `html`, marking it for the event log. */
const retag = (html, tag) => html.replaceAll("ui-disclosure", tag).replace(new RegExp(`<${tag}`, "g"), `<${tag} data-test-disclosure`);

async function defineUpgrade(page, tag) {
  await page.evaluate((name) => {
    customElements.define(name, class extends customElements.get("ui-disclosure") {});
  }, tag);
}

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-009 controlled options assigned before upgrade are recovered [${kind}]`, async () => {
    const tag = `ui-disclosure-upgrade-controlled-${kind}`;
    const page = await mount(retag(build(), tag), {
      ready: false,
      init: (root) => {
        root.firstElementChild.options = { expanded: true };
      },
    });
    const p = parts(page, 0, tag);
    expect(await p.root.evaluate((el) => Object.prototype.hasOwnProperty.call(el, "options"))).toBe(true);
    await defineUpgrade(page, tag);
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await expectExpanded(p, kind);
    expect(await p.root.evaluate((el) => Object.prototype.hasOwnProperty.call(el, "options"))).toBe(false);
    expect(await log(p)).toEqual([]);
    // Controlled: the user's press is only a request.
    await press(page, p);
    await settleTasks(page);
    await expectExpanded(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-009 a late panel is waited for [${kind}]`, async () => {
    const page = await mount(build({ attrs: "default-expanded" }), {
      ready: false,
      init: (root, composition) => {
        const panel = root.querySelector('[data-ui-part="panel"]');
        root.__held = panel;
        panel.remove();
        return composition;
      },
      argument: kind,
    });
    const p = parts(page);
    await expect(p.root).toHaveAttribute("data-ui-ready", "false");
    await settleTasks(page);
    await expect(p.trigger).toBeEnabled();
    await expect(p.root).not.toHaveAttribute("data-ui-state");
    await page.evaluate((composition) => {
      const el = document.querySelector("ui-disclosure");
      const panel = document.getElementById("fixture").__held;
      (composition === "native" ? el.querySelector("details") : el).append(panel);
    }, kind);
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await expectExpanded(p, kind);
    expect(await log(p)).toEqual([]);
    await press(page, p);
    expect(requests(await log(p))).toHaveLength(1);
  });

  test(`DISCLOSURE-009 a complete options replacement reverts omitted fields [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await p.root.evaluate((el) => { el.options = { disabled: true, panelRole: "region", skipAnimation: true }; });
    await expect(p.root).toHaveAttribute("data-ui-state", "disabled");
    await expect(p.panel).toHaveAttribute("role", "region");
    await p.root.evaluate((el) => { el.options = {}; });
    await expect(p.root).not.toHaveAttribute("data-ui-state");
    await expect(p.panel).toHaveAttribute("role", "group");
    if (kind === "custom") {
      expect(await p.trigger.evaluate((b) => b.disabled)).toBe(false);
      await p.root.evaluate((el) => el.expand());
      await animate(p);
      await p.root.evaluate((el) => el.collapse());
      // skipAnimation reverted to false, so the exit is waited for.
      await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
      await finishAnimation(p);
    } else {
      await expect(p.trigger).not.toHaveAttribute("aria-disabled");
    }
  });

  test(`DISCLOSURE-009 reconciliation is synchronous [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    const seen = await p.root.evaluate((el) => {
      const panel = el.querySelector('[data-ui-part="panel"]');
      el.options = { ...el.options, disabled: true };
      const token = el.getAttribute("data-ui-state");
      el.setAttribute("panel-role", "region");
      return [token, panel.getAttribute("role")];
    });
    expect(seen).toEqual(["disabled", "region"]);
  });
}

test("DISCLOSURE-009 uncontrolled options assigned before upgrade are recovered", async () => {
  const tag = "ui-disclosure-upgrade-uncontrolled";
  const page = await mount(retag(custom(), tag), {
    ready: false,
    init: (root) => {
      root.firstElementChild.options = { defaultExpanded: true, disabled: true };
    },
  });
  const p = parts(page, 0, tag);
  await defineUpgrade(page, tag);
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  await expectExpanded(p, "custom");
  await expect(p.root).toHaveAttribute("data-ui-state", "disabled expanded");
});

test("DISCLOSURE-009 a late trigger is waited for", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }), {
    ready: false,
    init: (root) => {
      const trigger = root.querySelector('[data-ui-part="trigger"]');
      root.__held = trigger;
      trigger.remove();
    },
  });
  const p = parts(page);
  await expect(p.root).toHaveAttribute("data-ui-ready", "false");
  await settleTasks(page);
  await page.evaluate(() => {
    const el = document.querySelector("ui-disclosure");
    el.prepend(document.getElementById("fixture").__held);
  });
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  await expectExpanded(p, "custom");
  await press(page, p);
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-009 an explicit option takes precedence over its attribute", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }), {
    init: (root) => {
      root.querySelector("ui-disclosure").options = { defaultExpanded: false };
    },
  });
  await expectCollapsed(parts(page), "custom");
});

test("DISCLOSURE-009 a later attribute change updates its option", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => el.setAttribute("disabled", ""));
  await expect(p.root).toHaveAttribute("data-ui-state", "disabled");
  expect(await p.trigger.evaluate((b) => b.disabled)).toBe(true);
  await p.root.evaluate((el) => el.removeAttribute("disabled"));
  await expect(p.root).not.toHaveAttribute("data-ui-state");
  expect(await p.trigger.evaluate((b) => b.disabled)).toBe(false);
});

test("DISCLOSURE-009 attribute-driven panel role follows changes", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => el.setAttribute("panel-role", "region"));
  await expect(p.panel).toHaveAttribute("role", "region");
  await p.root.evaluate((el) => el.removeAttribute("panel-role"));
  await expect(p.panel).toHaveAttribute("role", "group");
});

test("DISCLOSURE-009 reconciliation never emits user requests", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.options = { ...el.options, disabled: true };
    el.options = { ...el.options, disabled: false, panelRole: "region" };
    el.refresh();
    const panel = el.querySelector('[data-ui-part="panel"]');
    panel.id = "renamed";
    panel.innerHTML = "<p>Changed</p>";
    el.querySelector('[data-ui-part="trigger"]').textContent = "Changed";
    el.setAttribute("data-ui-key", "late");
    el.refresh();
  });
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
  expect(await p.trigger.getAttribute("aria-controls")).toBe("renamed");
});

test("DISCLOSURE-009 registration is idempotent and conflicts fail", async () => {
  const page = await mount(custom());
  const result = await page.evaluate(async (entry) => {
    const first = await import(entry);
    const second = await import(entry);
    let conflict = "";
    try {
      customElements.define("ui-disclosure", class extends HTMLElement {});
    } catch (error) {
      conflict = error.name;
    }
    return [first.DisclosureElement === second.DisclosureElement, customElements.get("ui-disclosure") === first.DisclosureElement, conflict];
  }, ENTRY);
  expect(result).toEqual([true, true, "NotSupportedError"]);
});

// ----------------------------------------------------------- DISCLOSURE-010

/** Run `body(attach, root)` in the page with the direct-attachment entry; a handle must be destroyed by the body. */
const direct = (page, body, argument) =>
  page.evaluate(
    async ({ entry, source, argument: arg }) => {
      const { attachDisclosure } = await import(entry);
      const run = new Function("attachDisclosure", "arg", `return (${source})(attachDisclosure, arg);`);
      return run(attachDisclosure, arg);
    },
    { entry: BEHAVIOUR, source: body.toString(), argument },
  );

/** A composition's markup without the custom element: the attach root is a plain div. */
const bare = (build, options) => build(options).replaceAll("ui-disclosure", "div");

test("DISCLOSURE-010 duplicate direct attachment is rejected", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const first = attach(root);
    let message = "";
    try {
      attach(root);
    } catch (error) {
      message = error.message;
    }
    first.expand();
    const works = root.querySelector('[data-ui-part="trigger"]').getAttribute("aria-expanded");
    first.destroy();
    return [message, works];
  });
  expect(result).toEqual(["disclosure is already attached", "true"]);
});

test("DISCLOSURE-010 a destroyed handle is inert and destroy is idempotent", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const events = [];
    root.addEventListener("ui-expanded-request", () => events.push("request"));
    const handle = attach(root);
    handle.destroy();
    handle.destroy();
    handle.update({ disabled: true });
    handle.expand();
    handle.collapse();
    handle.toggle();
    handle.setExpanded(true);
    handle.refresh();
    return [events, handle.expanded, root.hasAttribute("data-ui-root"), root.querySelector('[data-ui-part="trigger"]').hasAttribute("disabled")];
  });
  expect(result).toEqual([[], false, false, false]);
});

test("DISCLOSURE-010 an obsolete handle cannot touch its replacement", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    const old = attach(root);
    old.destroy();
    const next = attach(root);
    old.expand();
    old.update({ disabled: true });
    old.destroy();
    const snapshot = [next.expanded, trigger.hasAttribute("disabled"), root.getAttribute("data-ui-state"), root.hasAttribute("data-ui-root")];
    next.expand();
    const after = [next.expanded, trigger.getAttribute("aria-expanded")];
    next.destroy();
    return [snapshot, after];
  });
  expect(result).toEqual([
    [false, false, null, true],
    [true, "true"],
  ]);
});

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-010 a pending request does not survive reconnect [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await press(page, p);
    await settleTasks(page);
    expect(requests(await log(p))).toHaveLength(1);
    await p.root.evaluate((el) => {
      const parent = el.parentNode;
      el.remove();
      parent.append(el);
    });
    await expect(p.root).toHaveAttribute("data-ui-ready", "true");
    await settleTasks(page);
    await expectCollapsed(p, kind);
    expect(requests(await log(p))).toHaveLength(1);
    await merge(p, { expanded: true });
    await expectExpanded(p, kind);
  });
}

test("DISCLOSURE-010 removal during an exit leaves no effect on a replacement", async () => {
  const page = await mount(custom({ attrs: 'default-expanded data-ui-key="same"' }));
  const p = parts(page);
  await animate(p);
  await p.panel.evaluate((panel) => { window.__oldPanel = panel; });
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await p.root.evaluate((el) => { window.__oldAnimation = el.__animations.main; });
  // Replacing the fixture runs the harness's released-resources check before the animation ends.
  const next = await mount(custom({ attrs: 'data-ui-key="same"' }));
  const q = parts(next);
  const before = await lateCallbacks(next);
  await next.evaluate(() => window.__oldAnimation.finish());
  await settleTasks(next);
  expect(await lateCallbacks(next)).toBe(before);
  expect(await next.evaluate(() => window.__oldPanel.getAttributeNames())).not.toContain("hidden");
  await expectCollapsed(q, "custom");
  expect(await log(q)).toEqual([]);
  await next.evaluate(() => { delete window.__oldAnimation; delete window.__oldPanel; });
});

test("DISCLOSURE-010 a pending re-assertion task does not outlive removal", async () => {
  const page = await mount(custom({ content: '<p id="needle">Needle text</p>' }), controlled(false));
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.__onrequest = () => {
      // Remove the component while the controller's deferred re-assertion is queued.
      document.getElementById("fixture").innerHTML = "";
    };
  });
  await reveal(page);
  await expect.poll(() => page.locator("#fixture").evaluate((fixture) => fixture.children.length)).toBe(0);
  await settleTasks(page);
  await expectReleased(page);
  const before = await lateCallbacks(page);
  const next = await mount(custom({ content: '<p id="needle">Needle text</p>' }), controlled(false));
  await settleTasks(next);
  await expectCollapsed(parts(next), "custom");
  expect(await lateCallbacks(next)).toBe(before);
});

test("DISCLOSURE-010 adoption into another document releases and reacquires resources", async () => {
  const page = await mount(`<iframe id="frame" title="frame"></iframe>${custom()}`);
  const p = parts(page);
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
  await p.root.evaluate((el) => {
    const frame = document.getElementById("frame");
    frame.contentDocument.body.append(el);
  });
  await expect(p.root).toHaveCount(0);
  const state = await page.evaluate(async () => {
    const frame = document.getElementById("frame");
    const el = frame.contentDocument.querySelector("ui-disclosure");
    const wait = async (check) => {
      for (let attempt = 0; attempt < 50 && !check(); attempt++) await new Promise((resolve) => setTimeout(resolve, 20));
    };
    await wait(() => el.getAttribute("data-ui-ready") === "true");
    const trigger = el.querySelector('[data-ui-part="trigger"]');
    el.expand();
    const open = trigger.getAttribute("aria-expanded");
    el.collapse();
    const closed = trigger.getAttribute("aria-expanded");
    el.remove();
    return [el.ownerDocument === frame.contentDocument, open, closed];
  });
  expect(state).toEqual([true, "true", "false"]);
  await expectReleased(page);
});

// ----------------------------------------------------------- DISCLOSURE-011

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-011 sibling disclosures are isolated [${kind}]`, async () => {
    const page = await mount(`${build({ attrs: 'data-ui-key="a"' })}${build({ attrs: 'data-ui-key="b"', label: "Second" })}`);
    const a = parts(page, 0);
    const b = parts(page, 1);
    await press(page, a);
    await expectExpanded(a, kind);
    await expectCollapsed(b, kind);
    expect(await log(b)).toEqual([]);
    expect(requests(await log(a))[0]).toMatchObject({ key: "a" });
    expect(changes(await log(a))[0]).toMatchObject({ key: "a" });
    const ids = await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="trigger"], [data-ui-part="panel"]')].map((el) => el.id));
    expect(new Set(ids).size).toBe(4);
    for (const x of [a, b]) expect(await x.trigger.getAttribute("aria-controls")).toBe(await x.panel.getAttribute("id"));
    expect(await b.trigger.getAttribute("aria-controls")).not.toBe(await a.trigger.getAttribute("aria-controls"));
  });

  test(`DISCLOSURE-011 a nested disclosure keeps its own parts and events [${kind}]`, async () => {
    const inner = build({ attrs: 'data-ui-key="inner"', label: "Inner", content: "<p>Inner content</p>" });
    const page = await mount(build({ attrs: 'default-expanded data-ui-key="outer"', content: inner }));
    const outer = parts(page, 0);
    const nested = parts(page, 1);
    await outer.root.evaluate((el) => {
      el.__bubbled = [];
      el.addEventListener("ui-expanded-request", (event) => el.__bubbled.push([event.target.getAttribute("data-ui-key"), event.detail.key]));
    });
    expect(await outer.panel.getAttribute("aria-labelledby")).toBe(await outer.trigger.getAttribute("id"));
    expect(await nested.panel.getAttribute("aria-labelledby")).toBe(await nested.trigger.getAttribute("id"));
    await press(page, nested);
    await expectExpanded(nested, kind);
    await expectExpanded(outer, kind);
    expect(await log(outer)).toEqual([]);
    expect(requests(await log(nested))[0]).toMatchObject({ key: "inner" });
    expect(await outer.root.evaluate((el) => el.__bubbled)).toEqual([["inner", "inner"]]);
    await outer.root.evaluate((el) => el.collapse());
    await expectCollapsed(outer, kind);
    // The inner committed value is untouched by hiding it.
    expect(await isExpanded(nested, kind)).toBe(true);
    expect(requests(await log(nested))).toHaveLength(1);
  });

  test(`DISCLOSURE-011 destroy restores authored values [${kind}]`, async () => {
    const panel = `role="note" id="authored-panel"${kind === "custom" ? ' hidden aria-hidden="false"' : ""}`;
    const page = await mount(bare(build, { panel, trigger: 'id="authored-trigger" aria-controls="elsewhere"' }), { ready: false });
    const result = await direct(
      page,
      (attach, composition) => {
        const root = document.querySelector("#fixture > div");
        const shot = () =>
          [root, ...root.querySelectorAll("*")].map((node) => [
            node.localName,
            ...node
              .getAttributeNames()
              .filter((name) => !(node.localName === "details" && name === "open"))
              .sort()
              .map((name) => `${name}=${node.getAttribute(name)}`),
          ]);
        const before = shot();
        const handle = attach(root, { defaultExpanded: true });
        handle.collapse();
        handle.expand();
        handle.update({ disabled: true, panelRole: "region" });
        handle.destroy();
        return [before, shot(), composition];
      },
      kind,
    );
    expect(result[1]).toEqual(result[0]);
  });
}

test("DISCLOSURE-011 mixed compositions nest independently", async () => {
  for (const [outerKind, innerKind] of [
    ["custom", "native"],
    ["native", "custom"],
  ]) {
    const builders = { custom, native };
    const inner = builders[innerKind]({ label: "Inner", content: "<p>Inner content</p>" });
    const page = await mount(builders[outerKind]({ content: inner }));
    const outer = parts(page, 0);
    const nested = parts(page, 1);
    await press(page, outer);
    await expectExpanded(outer, outerKind);
    await expectCollapsed(nested, innerKind);
    await press(page, nested);
    await expectExpanded(nested, innerKind);
    await press(page, outer);
    await expectCollapsed(outer, outerKind);
    expect(await isExpanded(nested, innerKind)).toBe(true);
    expect(requests(await log(outer))).toHaveLength(2);
    expect(requests(await log(nested))).toHaveLength(1);
  }
});

test("DISCLOSURE-011 a plain details nested in a panel is host content", async () => {
  const plain = '<details id="plain"><summary id="plain-summary">Plain</summary><p>Plain body</p></details>';
  const page = await mount(custom({ attrs: "default-expanded", content: plain }));
  const p = parts(page);
  await pointerPress(page, page.locator("#plain-summary"));
  expect(await page.locator("#plain").evaluate((d) => d.open)).toBe(true);
  expect(await page.locator("#plain").evaluate((d) => [d, ...d.querySelectorAll("*")].flatMap((n) => n.getAttributeNames()).filter((a) => a.startsWith("data-ui") || a.startsWith("aria-")))).toEqual([]);
  expect(await log(p)).toEqual([]);
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-011 destroy keeps later host writes and removes unchanged ones", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    const panel = root.querySelector('[data-ui-part="panel"]');
    const handle = attach(root, { defaultExpanded: true });
    panel.setAttribute("role", "note");
    panel.setAttribute("aria-label", "Mine");
    handle.destroy();
    return {
      role: panel.getAttribute("role"),
      label: panel.getAttribute("aria-label"),
      panel: panel.getAttributeNames().sort(),
      trigger: trigger.getAttributeNames().sort(),
      root: root.getAttributeNames().sort(),
    };
  });
  expect(result.role).toBe("note");
  expect(result.label).toBe("Mine");
  expect(result.panel).toEqual(["aria-label", "data-ui-part", "role"]);
  expect(result.trigger).toEqual(["data-ui-part", "type"]);
  expect(result.root).toEqual([]);
});

test("DISCLOSURE-011 size properties restore conditionally", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const panel = root.querySelector('[data-ui-part="panel"]');
    const handle = attach(root, { defaultExpanded: true });
    const during = [panel.style.getPropertyValue("--ui-disclosure-panel-width"), panel.style.getPropertyValue("--ui-disclosure-panel-height")];
    panel.style.setProperty("--ui-disclosure-panel-height", "123px");
    handle.destroy();
    const after = [panel.style.getPropertyValue("--ui-disclosure-panel-width"), panel.style.getPropertyValue("--ui-disclosure-panel-height")];
    panel.style.removeProperty("--ui-disclosure-panel-height");
    if (panel.getAttribute("style") === "") panel.removeAttribute("style");
    return [during, after];
  });
  expect(result).toEqual([
    ["auto", "auto"],
    ["", "123px"],
  ]);
});

test("DISCLOSURE-011 destroy does not collapse a native details", async () => {
  const page = await mount(bare(native), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const details = root.querySelector("details");
    const handle = attach(root);
    handle.expand();
    handle.destroy();
    return details.open;
  });
  expect(result).toBe(true);
});

// ----------------------------------------------------------- DISCLOSURE-012

// Four scenarios, each a case of its own, run forward twice and then in reverse order on the same page.
const NESTED_REVEAL = (() => {
  const inner = custom({ label: "Inner", content: '<p id="needle2">Inner needle</p>' });
  return custom({ attrs: "default-expanded", content: inner });
})();

const SCENARIOS = {
  S1: async () => {
    const page = await mount(custom());
    const p = parts(page);
    await press(page, p);
    await expectExpanded(p, "custom");
    await press(page, p);
    await expectCollapsed(p, "custom");
  },
  S2: async () => {
    const page = await mount(native(), controlled(false));
    const p = parts(page);
    await press(page, p);
    await settleTasks(page);
    await expectCollapsed(p, "native");
    expect(requests(await log(p))).toHaveLength(1);
  },
  S3: async () => {
    const page = await mount(custom({ attrs: "default-expanded" }));
    const p = parts(page);
    await animate(p);
    await p.root.evaluate((el) => el.collapse());
    await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  },
  S4: async () => {
    const page = await mount(NESTED_REVEAL, {
      init: (root) => {
        root.querySelectorAll("ui-disclosure")[1].options = { expanded: false };
      },
    });
    await reveal(page, "needle2");
    await expect.poll(async () => (await log(parts(page, 1))).length).toBe(1);
  },
};

const PASSES = [
  [1, ["S1", "S2", "S3", "S4"]],
  [2, ["S1", "S2", "S3", "S4"]],
  [3, ["S4", "S3", "S2", "S1"]],
];
for (const [pass, order] of PASSES) {
  for (const name of order) {
    test(`DISCLOSURE-012 scenario ${name} pass ${pass} returns to baseline`, async () => {
      await SCENARIOS[name]();
      await suite.unmount();
      await expectReleased(suite.page);
    });
  }
}

// ----------------------------------------------------------- DISCLOSURE-101

test("DISCLOSURE-101 native open attribute is adopted as the default", async () => {
  const page = await mount(native({ details: "open" }));
  const p = parts(page);
  await expectExpanded(p, "native");
  await expect(p.root).toHaveAttribute("data-ui-state", "expanded");
  expect(await log(p)).toEqual([]);
});

test("DISCLOSURE-101 an explicit defaultExpanded takes precedence over the authored open attribute", async () => {
  const page = await mount(native({ details: "open" }), {
    init: (root) => {
      root.querySelector("ui-disclosure").options = { defaultExpanded: false };
    },
  });
  await expectCollapsed(parts(page), "native");
});

test("DISCLOSURE-101 a controlled value takes precedence over the authored open attribute", async () => {
  const page = await mount(native({ details: "open" }), controlled(false));
  await expectCollapsed(parts(page), "native");
});

test("DISCLOSURE-101 the controller toggles the native details exactly once", async () => {
  const page = await mount(native());
  const p = parts(page);
  await p.details.evaluate((d) => {
    d.__toggles = 0;
    d.addEventListener("toggle", () => { d.__toggles += 1; });
  });
  await pointerPress(page, p.trigger);
  await expectExpanded(p, "native");
  await settleTasks(page);
  await settleTasks(page);
  expect(await p.details.evaluate((d) => d.__toggles)).toBe(1);
  expect(names(await log(p))).toEqual(["request", "change"]);
});

test("DISCLOSURE-101 the details element can be the attach root", async () => {
  const page = await mount('<details id="rootd"><summary data-ui-part="trigger">Title</summary><div data-ui-part="panel"><p>Body</p></div></details>', { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.getElementById("rootd");
    const handle = attach(root);
    const during = [root.getAttribute("data-ui-root"), root.getAttribute("data-ui-state")];
    handle.expand();
    const open = [root.getAttribute("data-ui-state"), root.open];
    handle.destroy();
    return [during, open, root.hasAttribute("data-ui-root"), root.hasAttribute("data-ui-state"), root.open];
  });
  expect(result).toEqual([["disclosure", null], ["expanded", true], false, false, true]);
});

// ----------------------------------------------------------- DISCLOSURE-102

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-102 repeated presses send repeated requests for the same value [${kind}]`, async () => {
    const page = await mount(build(), controlled(false));
    const p = parts(page);
    await press(page, p);
    await press(page, p);
    await settleTasks(page);
    expect(requests(await log(p)).map((entry) => entry.value)).toEqual([true, true]);
    await expectCollapsed(p, kind);
  });
}

test("DISCLOSURE-102 request detail and event flags", async () => {
  let page = await mount(custom());
  let p = parts(page);
  await press(page, p);
  await p.root.evaluate((el) => el.collapse());
  const [fromPress, fromCommand] = requests(await log(p));
  expect(fromPress.keys).toEqual(["key", "originalEvent", "reason", "value"]);
  expect(fromPress).toMatchObject({ cancelable: true, bubbles: true, composed: true, eventType: "click", reason: "trigger" });
  expect(fromCommand.keys).toEqual(["key", "reason", "value"]);
  expect(fromCommand).toMatchObject({ reason: "command", hasEvent: false });
  // Composed: a listener on a shadow host sees the request, retargeted to the host.
  page = await mount('<div id="host"></div>', { ready: false });
  const seen = await page.evaluate((markup) => {
    const host = document.getElementById("host");
    host.__seen = [];
    host.addEventListener("ui-expanded-request", (event) => host.__seen.push([event.target === host, event.detail.reason, event.composed]));
    host.attachShadow({ mode: "open" }).innerHTML = markup;
    const el = host.shadowRoot.querySelector("ui-disclosure");
    el.expand();
    return host.__seen;
  }, custom());
  expect(seen).toEqual([[true, "command", true]]);
  await page.evaluate(() => { document.getElementById("host").shadowRoot.querySelector("ui-disclosure").collapse(); });
});

// ----------------------------------------------------------- DISCLOSURE-103

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-103 a cancelled uncontrolled request leaves the state unchanged [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    await p.root.evaluate((el) => { el.__cancel = true; });
    await press(page, p);
    await settleTasks(page);
    await expectCollapsed(p, kind);
    expect(names(await log(p))).toEqual(["request"]);
    await p.root.evaluate((el) => { el.__cancel = false; });
    await press(page, p);
    await expectExpanded(p, kind);
    expect(names(await log(p))).toEqual(["request", "request", "change"]);
  });
}

test("DISCLOSURE-103 an ancestor can cancel the request", async () => {
  const page = await mount(`<div id="wrap">${custom()}</div>`);
  const p = parts(page);
  await page.locator("#wrap").evaluate((wrap) => wrap.addEventListener("ui-expanded-request", (event) => event.preventDefault()));
  await press(page, p);
  await settleTasks(page);
  await expectCollapsed(p, "custom");
  expect(changes(await log(p))).toEqual([]);
});

// ----------------------------------------------------------- DISCLOSURE-104

test("DISCLOSURE-104 trigger relationships use host ids", async () => {
  const page = await mount(custom({ trigger: 'id="host-trigger"', panel: 'id="host-panel"' }));
  const p = parts(page);
  await expect(p.trigger).toHaveAttribute("aria-controls", "host-panel");
  await expect(p.trigger).toHaveAttribute("aria-expanded", "false");
  await expect(p.panel).toHaveAttribute("aria-labelledby", "host-trigger");
  await press(page, p);
  await expect(p.trigger).toHaveAttribute("aria-expanded", "true");
  expect([await p.trigger.getAttribute("id"), await p.panel.getAttribute("id")]).toEqual(["host-trigger", "host-panel"]);
});

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-104 missing ids are generated [${kind}]`, async () => {
    const page = await mount(build());
    const p = parts(page);
    const triggerId = await p.trigger.getAttribute("id");
    const panelId = await p.panel.getAttribute("id");
    expect(triggerId).toMatch(/^ui-disclosure-\d+$/);
    expect(panelId).toMatch(/^ui-disclosure-\d+$/);
    expect(triggerId).not.toBe(panelId);
    await expect(p.trigger).toHaveAttribute("aria-controls", panelId);
    await expect(p.panel).toHaveAttribute("aria-labelledby", triggerId);
    if (kind === "native") await expect(p.trigger).not.toHaveAttribute("aria-expanded");
  });
}

test("DISCLOSURE-104 generated ids are removed on destroy", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    const panel = root.querySelector('[data-ui-part="panel"]');
    const handle = attach(root);
    const generated = [trigger.id, panel.id];
    panel.id = "mine";
    handle.destroy();
    return [generated, trigger.hasAttribute("id"), panel.id];
  });
  expect(result[0].every((id) => /^ui-disclosure-\d+$/.test(id))).toBe(true);
  expect(result.slice(1)).toEqual([false, "mine"]);
});

test("DISCLOSURE-104 a changed panel id updates aria-controls", async () => {
  const page = await mount(custom({ panel: 'id="before"' }));
  const p = parts(page);
  await p.panel.evaluate((el) => { el.id = "after"; });
  await expect(p.trigger).toHaveAttribute("aria-controls", "after");
});

// ----------------------------------------------------------- DISCLOSURE-105

test("DISCLOSURE-105 a platform reveal of a collapsed custom panel expands it", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request", "change"]);
  const [request, change] = await log(p);
  expect(request).toMatchObject({ value: true, reason: "find", eventType: "beforematch" });
  expect(change).toMatchObject({ value: true, reason: "find" });
  await expectExpanded(p, "custom");
  await expect(p.panel).toBeVisible();
});

test("DISCLOSURE-105 a cancelled reveal is re-hidden", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => { el.__cancel = true; });
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request"]);
  await expectCollapsed(p, "custom");
  await settleTasks(page);
  expect(names(await log(p))).toEqual(["request"]);
});

test("DISCLOSURE-105 a refused reveal is re-hidden", async () => {
  const page = await mount(custom(), controlled(false));
  const p = parts(page);
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request"]);
  await expectCollapsed(p, "custom");
});

test("DISCLOSURE-105 a reveal accepted synchronously stays expanded", async () => {
  const page = await mount(custom(), controlled(false));
  const p = parts(page);
  await acceptRequests(p);
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request"]);
  await settleTasks(page);
  await settleTasks(page);
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-105 a reveal of a disabled disclosure is rejected", async () => {
  const page = await mount(custom({ attrs: "disabled" }));
  const p = parts(page);
  await reveal(page);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  await settleTasks(page);
  await expectCollapsed(p, "custom");
  expect(await log(p)).toEqual([]);
});

test("DISCLOSURE-105 a panel can be revealed again after a refusal", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => { el.__cancel = true; });
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request"]);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  await p.root.evaluate((el) => { el.__cancel = false; });
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request", "request", "change"]);
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-105 a platform reveal of a closed details is observed", async () => {
  const page = await mount(native());
  const p = parts(page);
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request", "change"]);
  const [request, change] = await log(p);
  expect(request).toMatchObject({ value: true, reason: "native", eventType: "toggle" });
  expect(change).toMatchObject({ value: true, reason: "native" });
  await expectExpanded(p, "native");
});

test("DISCLOSURE-105 a refused details reveal is closed again", async () => {
  const page = await mount(native(), controlled(false));
  const p = parts(page);
  await reveal(page);
  await expect.poll(async () => names(await log(p))).toEqual(["request"]);
  await expect.poll(() => p.details.evaluate((d) => d.open)).toBe(false);
  await settleTasks(page);
  expect(names(await log(p))).toEqual(["request"]);
});

test("DISCLOSURE-105 a details reveal of a disabled disclosure is reverted", async () => {
  const page = await mount(native({ attrs: "disabled" }));
  const p = parts(page);
  await reveal(page);
  await expect.poll(() => p.details.evaluate((d) => d.open)).toBe(false);
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
});

// ----------------------------------------------------------- DISCLOSURE-106

test("DISCLOSURE-106 exit waits for a running animation and keeps the panel accessible-hidden", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await expect(p.trigger).toHaveAttribute("aria-expanded", "false");
  await expect(p.root).not.toHaveAttribute("data-ui-state");
  const exiting = await panelState(p);
  expect(exiting).toMatchObject({ hidden: null, ariaHidden: "true", inert: true, transition: "exiting" });
  await expect(p.panel).toBeVisible();
  await expect(page.getByRole("group", { name: LABEL })).toHaveCount(0);
  await finishAnimation(p);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  const done = await panelState(p);
  expect([done.inert, done.transition]).toEqual([false, null]);
});

test("DISCLOSURE-106 exit completes without animations", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.root.evaluate((el) => el.collapse());
  await settleTasks(page);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  expect((await panelState(p)).transition).toBeNull();
});

test("DISCLOSURE-106 entry projects the entering phase", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.expand());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "entering");
  await expect(p.trigger).toHaveAttribute("aria-expanded", "true");
  await expect(p.panel).toBeVisible();
  await finishAnimation(p);
  await expect(p.panel).not.toHaveAttribute("data-ui-transition");
});

test("DISCLOSURE-106 skipAnimation applies the final state at once", async () => {
  const page = await mount(custom({ attrs: "default-expanded skip-animation" }));
  const p = parts(page);
  await p.panel.evaluate((panel) => {
    window.__names = new Set();
    new MutationObserver((records) => { for (const r of records) window.__names.add(r.attributeName); }).observe(panel, { attributes: true });
  });
  await animate(p);
  const hidden = await p.root.evaluate((el) => {
    el.collapse();
    return el.querySelector('[data-ui-part="panel"]').getAttribute("hidden");
  });
  expect(hidden).toBe("until-found");
  await p.root.evaluate((el) => el.expand());
  await settleTasks(page);
  expect((await page.evaluate(() => [...window.__names])).filter((name) => ["data-ui-transition", "inert"].includes(name))).toEqual([]);
});

test("DISCLOSURE-106 a cancelled animation completes the exit", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await cancelAnimation(p);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
});

test("DISCLOSURE-106 infinite animations are not waited for", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p, { infinite: true });
  await p.root.evaluate((el) => el.collapse());
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  expect((await panelState(p)).transition).toBeNull();
});

test("DISCLOSURE-106 exit waits for subtree animations too", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p, { name: "panel" });
  await animate(p, { name: "child", on: "#needle" });
  await p.root.evaluate((el) => el.collapse());
  await finishAnimation(p, "panel");
  await settleTasks(page);
  expect((await panelState(p)).hidden).toBeNull();
  await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
  await finishAnimation(p, "child");
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
});

test("DISCLOSURE-106 authored inert is preserved", async () => {
  const page = await mount(custom({ attrs: "default-expanded", panel: "inert" }));
  const p = parts(page);
  await animate(p);
  await p.root.evaluate((el) => el.collapse());
  await finishAnimation(p);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  expect((await panelState(p)).inert).toBe(true);
});

// ----------------------------------------------------------- DISCLOSURE-107

test("DISCLOSURE-107 size properties at attach (collapsed)", async () => {
  const page = await mount(custom());
  const state = await panelState(parts(page));
  expect([state.width, state.height]).toEqual(["0px", "0px"]);
});

test("DISCLOSURE-107 size properties at attach (expanded)", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const state = await panelState(parts(page));
  expect([state.width, state.height]).toEqual(["auto", "auto"]);
});

test("DISCLOSURE-107 size properties measure while entering", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await animate(p);
  const measured = await p.root.evaluate((el) => {
    el.expand();
    const panel = el.querySelector('[data-ui-part="panel"]');
    return [panel.style.getPropertyValue("--ui-disclosure-panel-width"), `${panel.scrollWidth}px`, panel.style.getPropertyValue("--ui-disclosure-panel-height"), `${panel.scrollHeight}px`];
  });
  expect(measured[0]).toBe(measured[1]);
  expect(measured[2]).toBe(measured[3]);
  expect(measured[2]).toMatch(/^\d+px$/);
  expect(measured[2]).not.toBe("0px");
  await finishAnimation(p);
  await expect.poll(async () => (await panelState(p)).height).toBe("auto");
  expect((await panelState(p)).width).toBe("auto");
});

test("DISCLOSURE-107 size properties go to zero when exiting", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await animate(p);
  await p.panel.evaluate((panel) => {
    window.__styles = [];
    new MutationObserver((records) => { for (const r of records) window.__styles.push(r.oldValue); }).observe(panel, { attributes: true, attributeFilter: ["style"], attributeOldValue: true });
  });
  await p.root.evaluate((el) => el.collapse());
  await finishAnimation(p);
  await expect(p.panel).toHaveAttribute("hidden", "until-found");
  await settleTasks(page);
  const olds = await page.evaluate(() => window.__styles);
  expect(olds.some((value) => /--ui-disclosure-panel-height:\s*[1-9]\d*px/.test(value ?? ""))).toBe(true);
  const state = await panelState(p);
  expect([state.width, state.height]).toEqual(["0px", "0px"]);
});

// ----------------------------------------------------------- DISCLOSURE-108

for (const [command, from, to] of [
  ["expand", false, true],
  ["collapse", true, false],
  ["toggle", false, true],
  ["setExpanded", false, true],
]) {
  test(`DISCLOSURE-108 ${command}() emits a command request and commits`, async () => {
    const page = await mount(custom({ attrs: from ? "default-expanded" : "" }));
    const p = parts(page);
    await p.root.evaluate((el, name) => (name === "setExpanded" ? el.setExpanded(true) : el[name]()), command);
    expect(await p.root.evaluate((el) => el.expanded)).toBe(to);
    const entries = await log(p);
    expect(names(entries)).toEqual(["request", "change"]);
    expect(entries[0]).toMatchObject({ reason: "command", value: to, key: null, hasEvent: false });
    expect(entries[1]).toMatchObject({ reason: "command", value: to });
  });
}

test("DISCLOSURE-108 command works on the native composition", async () => {
  const page = await mount(native());
  const p = parts(page);
  await p.root.evaluate((el) => el.toggle());
  await expectExpanded(p, "native");
  expect(names(await log(p))).toEqual(["request", "change"]);
});

test("DISCLOSURE-108 a command for the committed value is ignored", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.expand();
    el.setExpanded(true);
  });
  await p.root.evaluate((el) => {
    el.collapse();
    el.collapse();
  });
  expect(requests(await log(p))).toHaveLength(1);
});

test("DISCLOSURE-108 commands in controlled mode are requests", async () => {
  const page = await mount(custom(), controlled(false));
  const p = parts(page);
  await p.root.evaluate((el) => el.expand());
  await settleTasks(page);
  await expectCollapsed(p, "custom");
  expect(names(await log(p))).toEqual(["request"]);
  await merge(p, { expanded: true });
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-108 commands before attachment are ignored", async () => {
  const page = await mount(custom(), {
    ready: false,
    init: (root) => {
      root.querySelector('[data-ui-part="panel"]').remove();
    },
  });
  const p = parts(page);
  const result = await p.root.evaluate((el) => {
    el.expand();
    el.setExpanded(true);
    return [el.expanded, el.__log.length];
  });
  expect(result).toEqual([false, 0]);
});

test("DISCLOSURE-108 the expanded readout tracks the committed state", async () => {
  const page = await mount(custom());
  const p = parts(page);
  const readout = () => p.root.evaluate((el) => [el.expanded, el.querySelector('[data-ui-part="trigger"]').getAttribute("aria-expanded")]);
  expect(await readout()).toEqual([false, "false"]);
  await press(page, p);
  expect(await readout()).toEqual([true, "true"]);
  await p.root.evaluate((el) => el.collapse());
  expect(await readout()).toEqual([false, "false"]);
  await reveal(page);
  await expect.poll(readout).toEqual([true, "true"]);
  await p.root.evaluate((el) => { window.__el = el; el.remove(); });
  expect(await page.evaluate(() => window.__el.expanded)).toBe(false);
  await page.evaluate(() => { delete window.__el; });
});

// ----------------------------------------------------------- DISCLOSURE-109

for (const [label, attrs, expected] of [
  ["collapsed enabled", "", null],
  ["expanded enabled", "default-expanded", "expanded"],
  ["collapsed disabled", "disabled", "disabled"],
  ["expanded disabled", "disabled default-expanded", "disabled expanded"],
]) {
  test(`DISCLOSURE-109 root state tokens follow expansion and disabled (${label})`, async () => {
    const page = await mount(custom({ attrs }));
    const root = parts(page).root;
    expect(await root.getAttribute("data-ui-state")).toBe(expected);
    expect(((await root.getAttribute("data-ui-state")) ?? "").split(" ")).not.toContain("open");
  });
}

test("DISCLOSURE-109 native composition projects the same tokens", async () => {
  const page = await mount(native({ attrs: "disabled default-expanded" }));
  await expect(parts(page).root).toHaveAttribute("data-ui-state", "disabled expanded");
});

test("DISCLOSURE-109 no activity, result or stray tokens are written", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => {
    window.__written = new Set();
    new MutationObserver((records) => { for (const r of records) window.__written.add(`${r.target === el ? "root" : r.target.getAttribute("data-ui-part") ?? r.target.localName}:${r.attributeName}:${r.target.getAttribute(r.attributeName)}`); }).observe(el, {
      attributes: true,
      subtree: true,
    });
  });
  await animate(p);
  await press(page, p);
  await press(page, p);
  await finishAnimation(p);
  await settleTasks(page);
  const written = await page.evaluate(() => [...window.__written]);
  expect(written.filter((entry) => /data-ui-(activity|result)/.test(entry))).toEqual([]);
  expect(written.filter((entry) => entry.includes("data-ui-state") && !entry.startsWith("root:"))).toEqual([]);
  const transitions = written.filter((entry) => entry.includes("data-ui-transition")).map((entry) => entry.split(":")[2]);
  expect(transitions.every((value) => ["entering", "exiting", "null"].includes(value))).toBe(true);
  expect(transitions).toContain("entering");
  expect(transitions).toContain("exiting");
});

test("DISCLOSURE-109 focus-within is available through platform selectors", async () => {
  const page = await mount(around(custom({ attrs: "default-expanded" })));
  const p = parts(page);
  await p.input.focus();
  expect(await p.root.evaluate((el) => [el.matches(":has(:focus-visible)"), el.querySelector('[data-ui-part="panel"]').matches(":focus-within")])).toEqual([true, true]);
  await page.locator("#post").focus();
  expect(await p.root.evaluate((el) => [el.matches(":has(:focus-visible)"), el.querySelector('[data-ui-part="panel"]').matches(":focus-within")])).toEqual([false, false]);
});

// ----------------------------------------------------------- DISCLOSURE-110

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-110 events carry the item key [${kind}]`, async () => {
    const page = await mount(build({ attrs: 'data-ui-key="shipping"' }));
    const p = parts(page);
    await press(page, p);
    const entries = await log(p);
    expect(entries.map((entry) => entry.key)).toEqual(["shipping", "shipping"]);
  });
}

test("DISCLOSURE-110 a disclosure without a key reports null", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await press(page, p);
  expect((await log(p)).map((entry) => entry.key)).toEqual([null, null]);
});

test("DISCLOSURE-110 the key is read at request time", async () => {
  const page = await mount(custom({ attrs: 'data-ui-key="first"' }));
  const p = parts(page);
  await p.root.evaluate((el) => el.setAttribute("data-ui-key", "second"));
  await settleTasks(page);
  await press(page, p);
  expect((await log(p)).map((entry) => entry.key)).toEqual(["second", "second"]);
});

test("DISCLOSURE-110 an empty key is invalid structure", async () => {
  const page = await mount(custom({ attrs: 'data-ui-key=""' }), { ready: false });
  const p = parts(page);
  await expect.poll(async () => (await suite.consumeBrowserErrors(/disclosure key must not be empty/)).length).toBeGreaterThan(0);
  await expect(p.root).toHaveAttribute("data-ui-ready", "false");
  await p.root.evaluate((el) => el.removeAttribute("data-ui-key"));
  await expect(p.root).toHaveAttribute("data-ui-ready", "true");
});

test("DISCLOSURE-110 key uniqueness is not enforced here", async () => {
  const page = await mount(`${custom({ attrs: 'data-ui-key="same"' })}${custom({ attrs: 'data-ui-key="same"', label: "Other" })}`);
  const first = parts(page, 0);
  const second = parts(page, 1);
  await press(page, first);
  await press(page, second);
  expect((await log(first))[0].key).toBe("same");
  expect((await log(second))[0].key).toBe("same");
});

/** Three keyed items inside a wrapper that answers every request the way a coordinating group would. */
function coordinated(single) {
  const item = (key) => custom({ attrs: `data-ui-key="${key}"`, label: `Item ${key}`, content: `<p>Body ${key}</p>` });
  return `<div id="group">${item("a")}${item("b")}${item("c")}</div>`;
}
const coordinate = (single) => ({
  init: (root, singleExpansion) => {
    const group = root.querySelector("#group");
    const items = [...group.querySelectorAll("ui-disclosure")];
    for (const item of items) item.options = { expanded: false };
    group.__requests = [];
    group.addEventListener("ui-expanded-request", (event) => {
      if (!items.includes(event.target)) return;
      group.__requests.push([event.detail.key, event.detail.value]);
      for (const item of items) {
        const own = item === event.target;
        const expanded = own ? event.detail.value : singleExpansion && event.detail.value ? false : item.options.expanded;
        item.options = { ...item.options, expanded };
      }
    });
  },
  argument: single,
});
const openKeys = (page) => page.evaluate(() => [...document.querySelectorAll("#group ui-disclosure")].filter((el) => el.expanded).map((el) => el.getAttribute("data-ui-key")));

test("DISCLOSURE-110 a coordinator can run single expansion over keyed items", async () => {
  const page = await mount(coordinated(true), coordinate(true));
  const [a, b] = [parts(page, 0), parts(page, 1)];
  await press(page, a);
  expect(await openKeys(page)).toEqual(["a"]);
  await press(page, b);
  expect(await openKeys(page)).toEqual(["b"]);
  await press(page, b);
  expect(await openKeys(page)).toEqual([]);
  expect(await page.locator("#group").evaluate((group) => group.__requests)).toEqual([["a", true], ["b", true], ["b", false]]);
  for (const x of [a, b, parts(page, 2)]) expect(changes(await log(x))).toEqual([]);
});

test("DISCLOSURE-110 a coordinator can run multiple expansion over keyed items", async () => {
  const page = await mount(coordinated(false), coordinate(false));
  const [a, b] = [parts(page, 0), parts(page, 1)];
  await press(page, a);
  await press(page, b);
  expect(await openKeys(page)).toEqual(["a", "b"]);
  await press(page, a);
  expect(await openKeys(page)).toEqual(["b"]);
});

// ----------------------------------------------------------- DISCLOSURE-111

for (const [option, value] of [
  ["expanded", "yes"],
  ["expanded", null],
  ["defaultExpanded", 1],
  ["disabled", "x"],
  ["panelRole", "dialog"],
  ["skipAnimation", "y"],
]) {
  test(`DISCLOSURE-111 invalid option values are rejected (${option}: ${JSON.stringify(value)})`, async () => {
    const page = await mount(custom());
    const p = parts(page);
    const result = await p.root.evaluate(
      (el, [key, bad]) => {
        const before = { ...el.options };
        let error = null;
        try {
          el.options = { ...el.options, [key]: bad };
        } catch (thrown) {
          error = `${thrown.name}: ${thrown.message}`;
        }
        return [error, { ...el.options }, before];
      },
      [option, value],
    );
    expect(result[0]).toMatch(new RegExp(`^TypeError: .*${option}`));
    expect(result[1]).toEqual(result[2]);
    await expectCollapsed(p, "custom");
    await expect(p.root).not.toHaveAttribute("data-ui-state");
  });
}

for (const key of ["onExpandedRequest", "onExpandedChange"]) {
  test(`DISCLOSURE-111 a non-function ${key} is rejected`, async () => {
    const page = await mount(bare(custom), { ready: false });
    const result = await direct(
      page,
      (attach, name) => {
        const root = document.querySelector("#fixture > div");
        let error = null;
        try {
          attach(root, { [name]: "x" });
        } catch (thrown) {
          error = `${thrown.name}: ${thrown.message}`;
        }
        return [error, root.hasAttribute("data-ui-root")];
      },
      key,
    );
    expect(result[0]).toMatch(new RegExp(`^TypeError: .*${key}`));
    expect(result[1]).toBe(false);
  });
}

test("DISCLOSURE-111 an invalid enumerated attribute is ignored", async () => {
  const page = await mount(custom({ attrs: 'panel-role="dialog"' }));
  await expect(parts(page).panel).toHaveAttribute("role", "group");
});

const attemptOptions = (p, snapshot) =>
  p.root.evaluate((el, next) => {
    try {
      el.options = next;
      return null;
    } catch (error) {
      return error.message;
    }
  }, snapshot);

test("DISCLOSURE-111 an uncontrolled disclosure can be adopted as controlled, one way, without a request (migration D-057)", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.__events = [];
    for (const type of ["ui-expanded-request", "ui-expanded-change"]) el.addEventListener(type, (event) => el.__events.push(type));
  });
  expect(await attemptOptions(p, { expanded: true })).toBeNull();
  await expectExpanded(p, "custom");
  expect(await p.root.evaluate((el) => el.__events)).toEqual([]);
  // Now controlled: a press requests but does not commit until the host answers.
  await p.trigger.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => p.root.evaluate((el) => el.__events)).toEqual(["ui-expanded-request"]);
  await expectExpanded(p, "custom");
  // The reverse switch stays refused.
  expect(await attemptOptions(p, {})).toMatch(/control mode/);
  await expectExpanded(p, "custom");
});

test("DISCLOSURE-111 a controlled disclosure cannot become uncontrolled", async () => {
  const page = await mount(custom(), controlled(true));
  const p = parts(page);
  expect(await attemptOptions(p, { disabled: true })).toMatch(/control mode/);
  await expectExpanded(p, "custom");
  await expect(p.root).toHaveAttribute("data-ui-state", "expanded");
  expect(await p.root.evaluate((el) => el.options)).toEqual({ expanded: true });
});

// ----------------------------------------------------------- DISCLOSURE-112

test("DISCLOSURE-112 a name group closes its sibling and the sibling observes it", async () => {
  const page = await mount(`${native({ details: 'name="g"', attrs: "default-expanded", label: "A" })}${native({ details: 'name="g"', label: "B" })}`);
  const a = parts(page, 0);
  const b = parts(page, 1);
  await expectExpanded(a, "native");
  await press(page, b);
  await expectExpanded(b, "native");
  await expect.poll(async () => names(await log(a))).toEqual(["request", "change"]);
  expect((await log(a))[0]).toMatchObject({ value: false, reason: "native" });
  expect((await log(a))[1]).toMatchObject({ value: false, reason: "native" });
  expect(names(await log(b))).toEqual(["request", "change"]);
  expect((await log(b))[0]).toMatchObject({ value: true, reason: "trigger" });
  await expectCollapsed(a, "native");
});

test("DISCLOSURE-112 a coordinator and a name group agree", async () => {
  const page = await mount(`<div id="group">${native({ details: 'name="g"', attrs: 'data-ui-key="a"', label: "A" })}${native({ details: 'name="g"', attrs: 'data-ui-key="b"', label: "B" })}</div>`, {
    init: (root) => {
      const group = root.querySelector("#group");
      const items = [...group.querySelectorAll("ui-disclosure")];
      items[0].options = { expanded: true };
      items[1].options = { expanded: false };
      group.addEventListener("ui-expanded-request", (event) => {
        for (const item of items) {
          const own = item === event.target;
          item.options = { ...item.options, expanded: own ? event.detail.value : event.detail.value ? false : item.options.expanded };
        }
      });
    },
  });
  const a = parts(page, 0);
  const b = parts(page, 1);
  await expectExpanded(a, "native");
  await press(page, b);
  await settleTasks(page);
  await settleTasks(page);
  await expectExpanded(b, "native");
  await expectCollapsed(a, "native");
  expect(requests(await log(a))).toHaveLength(0);
  expect(requests(await log(b))).toHaveLength(1);
});

// ----------------------------------------------------------- DISCLOSURE-113

/** Mount invalid markup through the element and through direct attachment; both report `message`. */
async function expectInvalid(html, message) {
  let page = await mount(html, { ready: false });
  await expect.poll(async () => (await suite.consumeBrowserErrors(message)).length).toBeGreaterThan(0);
  await expect(page.locator("ui-disclosure")).toHaveAttribute("data-ui-ready", "false");
  page = await mount(html.replaceAll("ui-disclosure", "div"), { ready: false });
  const error = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    try {
      attach(root);
    } catch (thrown) {
      return thrown.message;
    }
    return null;
  });
  expect(error).toMatch(message);
}

test("DISCLOSURE-113 a trigger that is not a button or summary is rejected", async () => {
  await expectInvalid('<ui-disclosure><div data-ui-part="trigger">T</div><div data-ui-part="panel">P</div></ui-disclosure>', /disclosure trigger must be a native button or summary/);
});

test("DISCLOSURE-113 a summary outside a details element is rejected", async () => {
  await expectInvalid('<ui-disclosure><summary data-ui-part="trigger">T</summary><div data-ui-part="panel">P</div></ui-disclosure>', /summary of a details element/);
});

test("DISCLOSURE-113 a panel that contains the trigger is rejected", async () => {
  await expectInvalid('<ui-disclosure><div data-ui-part="panel"><button type="button" data-ui-part="trigger">T</button></div></ui-disclosure>', /disclosure panel must not contain the trigger/);
});

test("DISCLOSURE-113 a native panel outside the details element is rejected", async () => {
  await expectInvalid('<ui-disclosure><details><summary data-ui-part="trigger">T</summary></details><div data-ui-part="panel">P</div></ui-disclosure>', /panel must be inside the details element/);
});

test("DISCLOSURE-113 duplicate trigger parts are rejected", async () => {
  await expectInvalid('<ui-disclosure><button type="button" data-ui-part="trigger">A</button><button type="button" data-ui-part="trigger">B</button><div data-ui-part="panel">P</div></ui-disclosure>', /Expected one trigger part in .*, found 2/);
});

test("DISCLOSURE-113 duplicate panel parts are rejected", async () => {
  await expectInvalid('<ui-disclosure><button type="button" data-ui-part="trigger">A</button><div data-ui-part="panel">P</div><div data-ui-part="panel">Q</div></ui-disclosure>', /Expected one panel part in .*, found 2/);
});

for (const [missing, markup, pattern] of [
  ["trigger", '<div id="root"><div data-ui-part="panel">P</div></div>', /Expected one trigger part in div, found 0/],
  ["panel", '<div id="root"><button type="button" data-ui-part="trigger">T</button></div>', /Expected one panel part in div, found 0/],
]) {
  test(`DISCLOSURE-113 direct attachment throws for a missing ${missing}`, async () => {
    const page = await mount(markup, { ready: false });
    const error = await direct(page, (attach) => {
      try {
        attach(document.getElementById("root"));
      } catch (thrown) {
        return thrown.message;
      }
      return null;
    });
    expect(error).toMatch(pattern);
  });
}

test("DISCLOSURE-113 corrected structure recovers", async () => {
  const page = await mount('<ui-disclosure><button type="button" data-ui-part="trigger">A</button><button type="button" data-ui-part="trigger" id="extra">B</button><div data-ui-part="panel">P</div></ui-disclosure>', { ready: false });
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one trigger part/)).length).toBeGreaterThan(0);
  await page.locator("#extra").evaluate((el) => el.remove());
  await expect(page.locator("ui-disclosure")).toHaveAttribute("data-ui-ready", "true");
});

for (const [label, type] of [
  ["without a type", ""],
  ["with an authored type", 'type="button"'],
]) {
  test(`DISCLOSURE-113 the trigger never submits a form (${label})`, async () => {
    const page = await mount(`<form id="f">${custom({ type })}</form>`);
    const p = parts(page);
    await page.locator("#f").evaluate((form) => {
      form.__submits = 0;
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        form.__submits += 1;
      });
    });
    await press(page, p);
    await expectExpanded(p, "custom");
    expect(await page.locator("#f").evaluate((form) => form.__submits)).toBe(0);
    await expect(p.trigger).toHaveAttribute("type", "button");
  });
}

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-113 collapsed panel controls keep their form participation [${kind}]`, async () => {
    const page = await mount(`<form id="f">${build({ content: '<input name="a" value="1"><input name="b" value="2" disabled>' })}</form>`);
    const p = parts(page);
    await expectCollapsed(p, kind);
    expect(await page.locator("#f").evaluate((form) => [...new FormData(form).entries()])).toEqual([["a", "1"]]);
  });
}

// ----------------------------------------------------------- DISCLOSURE-114

test("DISCLOSURE-114 direct attach requires a connected root", async () => {
  const page = await mount(custom());
  const message = await direct(page, (attach) => {
    try {
      attach(document.createElement("div"));
    } catch (error) {
      return error.message;
    }
    return null;
  });
  expect(message).toBe("attachdisclosure requires a connected root");
});

test("DISCLOSURE-114 the request callback can cancel an uncontrolled request", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    let answer = false;
    const seen = [];
    const handle = attach(root, { onExpandedRequest: () => answer });
    const states = [];
    handle.expand();
    states.push(trigger.getAttribute("aria-expanded"));
    answer = true;
    handle.expand();
    states.push(trigger.getAttribute("aria-expanded"));
    answer = undefined;
    handle.collapse();
    states.push(trigger.getAttribute("aria-expanded"));
    handle.destroy();
    return [states, seen];
  });
  expect(result[0]).toEqual(["false", "true", "false"]);
});

test("DISCLOSURE-114 the change callback runs after the request with the state projected", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    const order = [];
    const handle = attach(root, {
      onExpandedRequest: (request) => {
        order.push(["request", request.value, request.reason, trigger.getAttribute("aria-expanded")]);
      },
      onExpandedChange: (change) => {
        order.push(["change", change.value, change.reason, trigger.getAttribute("aria-expanded")]);
      },
    });
    handle.expand();
    handle.collapse();
    handle.destroy();
    return order;
  });
  expect(result).toEqual([
    ["request", true, "command", "false"],
    ["change", true, "command", "true"],
    ["request", false, "command", "true"],
    ["change", false, "command", "false"],
  ]);
});

test("DISCLOSURE-114 the direct handle has the documented shape", async () => {
  const page = await mount(bare(custom), { ready: false });
  const result = await direct(page, (attach) => {
    const root = document.querySelector("#fixture > div");
    const trigger = root.querySelector('[data-ui-part="trigger"]');
    const panel = root.querySelector('[data-ui-part="panel"]');
    const events = [];
    root.addEventListener("ui-expanded-request", () => events.push("request"));
    const handle = attach(root);
    const shape = ["update", "refresh", "destroy", "expand", "collapse", "toggle", "setExpanded"].map((name) => typeof handle[name]);
    const readout = [handle.expanded];
    panel.id = "renamed";
    panel.innerHTML = "<p>New</p>";
    handle.refresh();
    const controls = trigger.getAttribute("aria-controls");
    handle.destroy();
    return [shape, readout, controls, events];
  });
  expect(result).toEqual([Array(7).fill("function"), [false], "renamed", []]);
});

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-114 direct attachment works on a plain ancestor [${kind}]`, async () => {
    const page = await mount(bare(build), { ready: false });
    const result = await direct(
      page,
      (attach, composition) => {
        const root = document.querySelector("#fixture > div");
        const trigger = root.querySelector('[data-ui-part="trigger"]');
        const handle = attach(root);
        handle.expand();
        const open = composition === "native" ? root.querySelector("details").open : trigger.getAttribute("aria-expanded") === "true";
        const ready = root.hasAttribute("data-ui-ready");
        handle.collapse();
        handle.destroy();
        return [open, ready];
      },
      kind,
    );
    expect(result).toEqual([true, false]);
  });
}

// ----------------------------------------------------------- DISCLOSURE-115

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-115 request sees the old state and change sees the new one [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: "default-expanded" })));
    const p = parts(page);
    await p.input.focus();
    await p.root.evaluate((el) => el.collapse());
    const [request, change] = await log(p);
    expect(names([request, change])).toEqual(["request", "change"]);
    expect(request.at.expanded).toBe(true);
    expect(request.at.token).toBe("expanded");
    expect(change.at.expanded).toBe(false);
    expect(change.at.token).toBeNull();
    // Focus recovery has already happened when the change is announced.
    expect(change.at.focusOnTrigger).toBe(true);
  });
}

test("DISCLOSURE-115 change event flags and controlled silence", async () => {
  const page = await mount(custom());
  const p = parts(page);
  await press(page, p);
  expect((await log(p))[1]).toMatchObject({ name: "change", cancelable: false, bubbles: true, composed: true, keys: ["key", "reason", "value"] });
  const controlledPage = await mount(custom(), controlled(false));
  const q = parts(controlledPage);
  await acceptRequests(q);
  await press(controlledPage, q);
  await expectExpanded(q, "custom");
  expect(changes(await log(q))).toEqual([]);
});

test("DISCLOSURE-115 update, refresh and attach emit no change", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  await p.root.evaluate((el) => {
    el.options = { ...el.options, disabled: true };
    el.refresh();
  });
  await settleTasks(page);
  expect(await log(p)).toEqual([]);
});

// ----------------------------------------------------------- DISCLOSURE-117

for (const [kind, build] of COMPOSITIONS) {
  test(`DISCLOSURE-117 right-to-left changes nothing [${kind}]`, async () => {
    const page = await mount(around(build({ attrs: 'dir="rtl" default-expanded' })));
    const p = parts(page);
    await expect(page.getByRole("group", { name: LABEL })).toHaveCount(1);
    await p.input.focus();
    await p.root.evaluate((el) => el.collapse());
    await expectCollapsed(p, kind);
    expect(await p.trigger.evaluate((el) => document.activeElement === el)).toBe(true);
    await press(page, p);
    await expectExpanded(p, kind);
    expect(requests(await log(p)).map((entry) => entry.reason)).toEqual(["command", "trigger"]);
  });
}

test("DISCLOSURE-117 reduced motion does not change behaviour", async () => {
  const page = await mount(custom({ attrs: "default-expanded" }));
  const p = parts(page);
  suite.trackHostCleanup(() => page.emulateMedia({ reducedMotion: "reduce" }));
  for (const preference of ["reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion: preference });
    await animate(p);
    await p.root.evaluate((el) => el.collapse());
    await expect(p.panel).toHaveAttribute("data-ui-transition", "exiting");
    await finishAnimation(p);
    await expect(p.panel).toHaveAttribute("hidden", "until-found");
    await p.root.evaluate((el) => el.expand());
    await settleTasks(page);
    await expectExpanded(p, "custom");
  }
});
