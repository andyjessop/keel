// Link family suite. One file, one file-owned page per engine. Every case title
// starts with its requirement ID (LINK-001 to LINK-012). Each case runs in both
// element mode (<ui-link>) and direct mode (attachLink on the native anchor)
// unless it is marked as element-only.
//
// Navigation is observed through the URL fragment (`href="#one"`): a same-page
// fragment navigates without unloading the harness, so the file page survives
// every case. Modified and new-tab clicks may open a second page, which each
// case closes before the leak check. Trusted pointer input comes from
// support/input.js (decision D-047).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/link.js";
const BEHAVIOUR = "/build/behaviours/link.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-link"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const MODES = ["element", "direct"];
const LABEL = { element: "ui-link", direct: "attachLink" };
const MODIFIERS = ["Shift", "Alt", "Control", "Meta"];
const page = () => suite.page;
const context = () => suite.context;

const ANCHOR = '<a id="l" data-ui-part="link" href="#one">Settings</a>';
const SPAN = '<span id="l" data-ui-part="link">Docs</span>';
const NO_HREF = '<a id="l" data-ui-part="link">Docs</a>';
const ATTRIBUTE_FOR = {
  disabled: "disabled",
  autoFocus: "auto-focus",
  excludeFromTabOrder: "exclude-from-tab-order",
  preventFocusOnPress: "prevent-focus-on-press",
};
const attributesFor = (options) =>
  Object.entries(options)
    .filter(([, value]) => value === true)
    .map(([key]) => ` ${ATTRIBUTE_FOR[key]}`)
    .join("");

// ---------------------------------------------------------------------------
// In-page helpers, installed once per file page. Both modes record the same
// shapes: actions as {id, pointerType}, press phases as the press detail.
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate((behaviour) => {
    if (window.__L) return;
    const L = {
      actions: [],
      presses: [],
      clicks: [],
      contexts: [],
      valueEvents: [],
      rows: [],
      handles: [],
      keep: undefined,
      saved: undefined,
      navigations: [],
      // When set, the request is cancelled (element: preventDefault in the DOM listener; direct: callback returns false).
      cancelNavigation: false,
      // When set, the harness prevents the native navigation after the click has been recorded, so the page survives a
      // cross-origin click that the controller must leave alone.
      keepPage: false,
      onAction: (d) => L.actions.push({ id: d.id, pointerType: d.pointerType }),
      onPress: (d) => L.presses.push({ ...d }),
      onNavigate: (d) => {
        L.navigations.push({ href: d.href, target: d.target, reason: d.reason });
        return !L.cancelNavigation;
      },
      reset() {
        L.actions = [];
        L.presses = [];
        L.clicks = [];
        L.contexts = [];
        L.valueEvents = [];
        L.rows = [];
        L.navigations = [];
        L.cancelNavigation = false;
        L.keepPage = false;
        L.saved = undefined;
        L.keep = undefined;
        // WebKit rate-limits replaceState, so only clear a fragment that is actually set.
        if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      },
      async attach(selector, options = {}) {
        const { attachLink } = await import(behaviour);
        const handle = attachLink(document.querySelector(selector), { onAction: L.onAction, onPressPhase: L.onPress, onNavigateRequest: L.onNavigate, ...options });
        L.handles.push(handle);
        return handle;
      },
      update(options, index = 0) {
        L.handles[index].update({ onAction: L.onAction, onPressPhase: L.onPress, onNavigateRequest: L.onNavigate, ...options });
      },
      destroyAll() {
        for (const handle of L.handles.splice(0)) handle.destroy();
      },
      watchRow(id) {
        document.getElementById(id).addEventListener("click", (e) => L.rows.push({ prevented: e.defaultPrevented, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey }));
      },
      // Removes the host (element) or destroys the attachment and removes the anchor (direct).
      detach(mode, id) {
        if (mode === "element") {
          L.saved = document.getElementById(id);
          L.saved.remove();
        } else {
          for (const h of L.handles.splice(0)) h.destroy();
          L.saved = document.getElementById("l");
          L.saved.remove();
        }
      },
    };
    window.__L = L;
    document.addEventListener("ui-action", (e) => L.actions.push({ id: e.detail.id, pointerType: e.detail.pointerType }));
    document.addEventListener("ui-press", (e) => L.presses.push({ ...e.detail }));
    for (const name of ["ui-value-request", "ui-value-change", "ui-input-request"]) {
      document.addEventListener(name, () => L.valueEvents.push(name));
    }
    document.addEventListener("ui-navigate-request", (e) => {
      L.navigations.push({ href: e.detail.href, target: e.detail.target, reason: e.detail.reason });
      if (L.cancelNavigation) e.preventDefault();
    });
    window.addEventListener("click", (e) => {
      L.clicks.push({ prevented: e.defaultPrevented, id: e.target.id, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey });
      if (L.keepPage) e.preventDefault();
    });
    window.addEventListener("contextmenu", (e) => L.contexts.push({ prevented: e.defaultPrevented }));
  }, BEHAVIOUR);
}

/** Mount one scene. Element scenes express options as attributes; direct scenes attach after mounting. */
async function scene(mode, { options = {}, link = ANCHOR, extra = "", wrapperId = "host" } = {}) {
  const html =
    mode === "element"
      ? `<ui-link id="${wrapperId}"${attributesFor(options)}>${link}</ui-link>${extra}`
      : `${link}${extra}`;
  await suite.mount(html);
  await helpers();
  await page().evaluate(() => window.__L.reset());
  if (mode === "direct") {
    await page().evaluate(([selector, o, b]) => window.__L.attach(selector, o, b), ["#l", options, BEHAVIOUR]);
  }
}

/** Destroy every direct attachment before the next mount, so the ledger check sees a released page. */
async function retire(mode) {
  if (mode === "direct") await page().evaluate(() => window.__L?.destroyAll());
}

async function guarded(mode, fn) {
  try {
    await fn();
  } finally {
    if (!page().isClosed()) await page().evaluate(() => window.__L?.destroyAll()).catch(() => undefined);
  }
}

function each(id, title, fn, modes = MODES) {
  for (const mode of modes) {
    const suffix = modes.length > 1 ? ` (${LABEL[mode]})` : "";
    test(`${id} ${title}${suffix}`, () => guarded(mode, () => fn(mode)));
  }
}
function one(id, title, fn) {
  test(`${id} ${title}`, () => guarded("element", fn));
}

const anchor = () => page().locator("#l");
const hash = () => page().evaluate(() => location.hash);
const log = () => page().evaluate(() => ({ actions: window.__L.actions, presses: window.__L.presses, clicks: window.__L.clicks, contexts: window.__L.contexts, rows: window.__L.rows, valueEvents: window.__L.valueEvents, navigations: window.__L.navigations }));
const tick = () =>
  page().evaluate(
    () =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(null);
      }),
  );
const readState = (id = "l") =>
  page().evaluate((target) => {
    const el = document.getElementById(target);
    return {
      state: el.getAttribute("data-ui-state"),
      ariaDisabled: el.getAttribute("aria-disabled"),
      role: el.getAttribute("role"),
      tabindex: el.getAttribute("tabindex"),
      href: el.getAttribute("href"),
    };
  }, id);
const activeId = () => page().evaluate(() => document.activeElement?.id ?? null);
/** Mouse press over the anchor, with the context's new pages closed afterwards. */
async function clickAnchor(options = {}) {
  await pointerPress(page(), anchor(), options);
  await tick();
}
async function closePages() {
  for (const extra of context().pages()) if (extra !== page()) await extra.close();
}
/** Hold a modifier around a mouse press. A modified click may open a new page; it is closed here. */
async function modifiedClick(modifier) {
  const opened = context().waitForEvent("page", { timeout: 2000 }).catch(() => null);
  await page().keyboard.down(modifier);
  await pointerPress(page(), anchor());
  await tick();
  const extra = await opened;
  // A new page takes keyboard focus, so the harness would miss the key-up and keep the modifier held.
  // Close it and return focus before releasing the modifier.
  await closePages();
  await page().bringToFront();
  await page().keyboard.up(modifier);
  return extra !== null;
}
async function setOptions(mode, options, id = "host") {
  if (mode === "element") await page().evaluate(([i, o]) => { document.getElementById(i).options = o; }, [id, options]);
  else await page().evaluate((o) => window.__L.update(o), options);
}

// ---------------------------------------------------------------------------
// LINK-001: a normal activation navigates once; Space keeps native anchor meaning.
// ---------------------------------------------------------------------------
each("LINK-001", "a mouse click follows the href once and emits one action", async (mode) => {
  await scene(mode);
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
  const seen = await log();
  expect(seen.actions).toEqual([{ id: "l", pointerType: "mouse" }]);
  expect(seen.clicks).toEqual([expect.objectContaining({ prevented: false, id: "l" })]);
  expect(seen.presses.map((p) => p.phase)).toEqual(["start", "change", "up", "end", "change"]);
});

each("LINK-001", "Enter follows the href once and emits one action", async (mode) => {
  await scene(mode);
  await anchor().focus();
  await page().keyboard.press("Enter");
  await expect.poll(hash).toBe("#one");
  const seen = await log();
  expect(seen.actions).toEqual([{ id: "l", pointerType: "keyboard" }]);
  expect(seen.clicks).toHaveLength(1);
});

each("LINK-001", "Space keeps native anchor semantics: no click, no action, no pressed state", async (mode) => {
  await scene(mode);
  await anchor().focus();
  await page().keyboard.down("Space");
  await tick();
  expect((await readState()).state).toBeNull();
  await page().keyboard.up("Space");
  await tick();
  const seen = await log();
  expect(seen.actions).toEqual([]);
  expect(seen.presses).toEqual([]);
  expect(seen.clicks).toEqual([]);
  expect(await hash()).toBe("");
});

each("LINK-001", "a mouse click raises one navigation request and the anchor navigates", async (mode) => {
  await scene(mode);
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
  expect((await log()).navigations).toEqual([{ href: "#one", target: null, reason: "press" }]);
});

each("LINK-001", "cancelling the navigation request prevents the native navigation and keeps the action", async (mode) => {
  await scene(mode);
  await page().evaluate(() => {
    window.__L.cancelNavigation = true;
  });
  await clickAnchor();
  await tick();
  const seen = await log();
  expect(seen.navigations).toEqual([{ href: "#one", target: null, reason: "press" }]);
  expect(seen.actions).toEqual([{ id: "l", pointerType: "mouse" }]);
  expect(seen.clicks).toEqual([expect.objectContaining({ prevented: true, id: "l" })]);
  expect(await hash()).toBe("");
});

// ---------------------------------------------------------------------------
// LINK-002: modified, new-tab, download and context-menu uses keep native meanings.
// ---------------------------------------------------------------------------
each("LINK-002", "a modified click is not prevented, does not navigate this page, and gives one action per click", async (mode) => {
  await scene(mode);
  // Control produces no click event in headless Chromium on Linux (measured; see the report), so the
  // assertions count the clicks that arrive rather than assuming one per modifier.
  for (const modifier of MODIFIERS) await modifiedClick(modifier);
  const seen = await log();
  expect(seen.clicks.length).toBeGreaterThanOrEqual(1);
  expect(seen.actions).toHaveLength(seen.clicks.length);
  expect(seen.clicks.every((c) => c.prevented === false)).toBe(true);
  for (const click of seen.clicks) expect(click.ctrl || click.shift || click.alt || click.meta).toBe(true);
  // WebKit navigates a same-document link in place for a modified click instead of opening a tab (engine
  // difference, also seen in the menu suite). That navigation is the browser's own, so the expectation follows it.
  expect(await hash()).toBe(test.info().project.name === "webkit" ? "#one" : "");
});

for (const [name, href] of [
  ["a same-page target", "#blank"],
  ["an external target", "http://127.0.0.1:1/external"],
]) {
  each("LINK-002", `target _blank opens a new page for ${name} and keeps this page`, async (mode) => {
    await scene(mode, { link: `<a id="l" data-ui-part="link" href="${href}" target="_blank">Open</a>` });
    const opened = context().waitForEvent("page", { timeout: 5000 });
    await clickAnchor();
    const popup = await opened;
    await popup.close();
    const seen = await log();
    expect(seen.clicks).toEqual([expect.objectContaining({ prevented: false })]);
    expect(await hash()).toBe("");
  });
}

each("LINK-002", "a download link starts the download and keeps this page", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="data:text/plain,hello" download="hello.txt">Save</a>' });
  const download = page().waitForEvent("download");
  await clickAnchor();
  expect((await download).suggestedFilename()).toBe("hello.txt");
  expect((await log()).clicks).toEqual([expect.objectContaining({ prevented: false })]);
  expect(await hash()).toBe("");
});

each("LINK-002", "a context-menu press is not prevented and is not an activation", async (mode) => {
  await scene(mode);
  await anchor().click({ button: "right" });
  await tick();
  const seen = await log();
  expect(seen.contexts).toEqual([{ prevented: false }]);
  expect(seen.actions).toEqual([]);
  expect(seen.clicks).toEqual([]);
  expect(await hash()).toBe("");
});

each("LINK-002", "a modified click raises no navigation request and still counts as an activation", async (mode) => {
  await scene(mode);
  for (const modifier of MODIFIERS) await modifiedClick(modifier);
  const seen = await log();
  expect(seen.actions.length).toBeGreaterThanOrEqual(1);
  expect(seen.navigations).toEqual([]);
});

each("LINK-002", "a target _blank link raises no navigation request and opens a new page", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="#blank" target="_blank">Open</a>' });
  const opened = context().waitForEvent("page", { timeout: 5000 });
  await clickAnchor();
  const popup = await opened;
  await popup.close();
  const seen = await log();
  expect(seen.actions).toEqual([{ id: "l", pointerType: "mouse" }]);
  expect(seen.navigations).toEqual([]);
});

each("LINK-002", "a download link raises no navigation request and starts the download", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="data:text/plain,hello" download="hello.txt">Save</a>' });
  const download = page().waitForEvent("download");
  await clickAnchor();
  expect((await download).suggestedFilename()).toBe("hello.txt");
  const seen = await log();
  expect(seen.actions).toEqual([{ id: "l", pointerType: "mouse" }]);
  expect(seen.navigations).toEqual([]);
});

each("LINK-002", "a cross-origin href raises no navigation request and the click is not cancelled", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="http://127.0.0.1:1/external">Away</a>' });
  await page().evaluate(() => {
    window.__L.keepPage = true;
  });
  await clickAnchor();
  await tick();
  const seen = await log();
  expect(seen.actions).toEqual([{ id: "l", pointerType: "mouse" }]);
  expect(seen.navigations).toEqual([]);
  expect(seen.clicks).toEqual([expect.objectContaining({ prevented: false, id: "l" })]);
});

// ---------------------------------------------------------------------------
// LINK-003: a disabled link ignores every activation and keeps its href.
// ---------------------------------------------------------------------------
each("LINK-003", "a disabled link ignores a mouse click and keeps its href", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  await clickAnchor();
  await tick();
  const seen = await log();
  expect(seen.actions).toEqual([]);
  expect(seen.presses).toEqual([]);
  expect(await hash()).toBe("");
  expect(await readState()).toEqual({ state: "disabled", ariaDisabled: "true", role: null, tabindex: "-1", href: "#one" });
});

each("LINK-003", "a disabled link ignores Enter", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  await anchor().focus();
  await page().keyboard.press("Enter");
  await tick();
  expect((await log()).actions).toEqual([]);
  expect(await hash()).toBe("");
});

each("LINK-003", "a disabled link ignores a middle-click and opens no new page", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  const opened = context().waitForEvent("page", { timeout: 1500 }).catch(() => null);
  const box = await anchor().boundingBox();
  await page().mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "middle" });
  expect(await opened).toBeNull();
  await closePages();
  expect((await log()).actions).toEqual([]);
  expect(await hash()).toBe("");
});

each("LINK-003", "a disabled link raises no navigation request on click or Enter", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  await clickAnchor();
  await anchor().focus();
  await page().keyboard.press("Enter");
  await tick();
  const seen = await log();
  expect(seen.navigations).toEqual([]);
  expect(seen.actions).toEqual([]);
  expect(await hash()).toBe("");
});

each("LINK-003", "a disabled link is removed from the Tab order", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  await page().locator("#before-fixture").focus();
  await page().keyboard.press("Tab");
  expect(await activeId()).not.toBe("l");
  expect((await readState()).tabindex).toBe("-1");
});

each("LINK-003", "enabling a disabled link restores activation and removes the disabled marks", async (mode) => {
  await scene(mode, { options: { disabled: true } });
  if (mode === "element") await page().evaluate(() => document.getElementById("host").removeAttribute("disabled"));
  else await setOptions(mode, {});
  await tick();
  expect(await readState()).toEqual({ state: null, ariaDisabled: null, role: null, tabindex: null, href: "#one" });
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
  expect((await log()).actions).toEqual([{ id: "l", pointerType: "mouse" }]);
});

// ---------------------------------------------------------------------------
// LINK-004: a link inside a selectable row keeps its modified activation; the row sees the click.
// ---------------------------------------------------------------------------
each("LINK-004", "a link inside a row keeps modified activation and the row receives the click", async (mode) => {
  await scene(mode, { link: `<div id="row"><a id="l" data-ui-part="link" href="#one">Open</a></div>` });
  await page().evaluate(() => window.__L.watchRow("row"));
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
  await page().evaluate(() => history.replaceState(null, "", location.pathname + location.search));
  // Shift produces a click in every engine checked so far, so the row must see a modified click.
  await modifiedClick("Shift");
  const seen = await log();
  expect(seen.rows).toEqual([expect.objectContaining({ prevented: false, shift: false }), expect.objectContaining({ prevented: false, shift: true })]);
  expect(seen.clicks.map((c) => c.prevented)).toEqual([false, false]);
  expect(await hash()).toBe("");
});

// ---------------------------------------------------------------------------
// LINK-005: a host route change moves the current token without focus or navigation.
// ---------------------------------------------------------------------------
each("LINK-005", "a host route change sets the current token without moving focus or navigating", async (mode) => {
  await scene(mode, { extra: '<button id="other" type="button">Other</button>' });
  await page().locator("#other").focus();
  await page().evaluate(() => document.getElementById("l").setAttribute("aria-current", "page"));
  await expect.poll(async () => (await readState()).state).toBe("current");
  expect(await activeId()).toBe("other");
  expect(await hash()).toBe("");
  await page().evaluate(() => document.getElementById("l").setAttribute("aria-current", "false"));
  await expect.poll(async () => (await readState()).state).toBeNull();
  expect(await activeId()).toBe("other");
});

each("LINK-005", "removing aria-current clears the token and leaves the destination intact", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="#one" aria-current="page">Settings</a>' });
  expect((await readState()).state).toBe("current");
  await page().evaluate(() => document.getElementById("l").removeAttribute("aria-current"));
  await expect.poll(async () => (await readState()).state).toBeNull();
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
});

// ---------------------------------------------------------------------------
// LINK-006: a link without a destination is focusable, has the link role, and activates without navigating.
// ---------------------------------------------------------------------------
for (const [name, markup] of [
  ["span", SPAN],
  ["anchor without href", NO_HREF],
]) {
  each("LINK-006", `a ${name} link has the link role, joins the Tab order and is named by its text`, async (mode) => {
    await scene(mode, { link: markup });
    expect(await readState()).toMatchObject({ role: "link", tabindex: "0", href: null });
    await expect(page().getByRole("link", { name: "Docs", exact: true })).toHaveCount(1);
  });

  each("LINK-006", `Enter and a click activate a ${name} link once each, without navigating`, async (mode) => {
    await scene(mode, { link: markup });
    await anchor().focus();
    await page().keyboard.press("Enter");
    await page().keyboard.press("Space");
    await tick();
    await clickAnchor();
    await tick();
    expect((await log()).actions).toEqual([
      { id: "l", pointerType: "keyboard" },
      { id: "l", pointerType: "mouse" },
    ]);
    expect(await hash()).toBe("");
  });
}

each("LINK-006", "a plain element beside an href-less link is not made a link", async (mode) => {
  await scene(mode, { link: `${SPAN}<span id="plain">Plain</span>` });
  expect(await page().evaluate(() => {
    const el = document.getElementById("plain");
    return { role: el.getAttribute("role"), tabindex: el.getAttribute("tabindex"), ariaDisabled: el.getAttribute("aria-disabled") };
  })).toEqual({ role: null, tabindex: null, ariaDisabled: null });
});

each("LINK-006", "a disabled href-less link keeps its role, leaves the Tab order and does not activate", async (mode) => {
  await scene(mode, { link: SPAN, options: { disabled: true } });
  expect(await readState()).toEqual({ state: "disabled", ariaDisabled: "true", role: "link", tabindex: "-1", href: null });
  await anchor().focus();
  await page().keyboard.press("Enter");
  await clickAnchor();
  await tick();
  expect((await log()).actions).toEqual([]);
});

// ---------------------------------------------------------------------------
// LINK-007: complete markup gives the accessible name, the relation and readiness.
// ---------------------------------------------------------------------------
each("LINK-007", "complete innerHTML markup gives the name, the described-by relation and readiness", async (mode) => {
  await scene(mode, { link: '<a id="l" data-ui-part="link" href="#one" aria-describedby="d">Settings</a><span id="d">Opens settings</span>' });
  await expect(page().getByRole("link", { name: "Settings", exact: true })).toHaveCount(1);
  const seen = await page().evaluate((m) => ({
    ready: m === "element" ? document.getElementById("host").getAttribute("data-ui-ready") : null,
    describedBy: document.getElementById("l").getAttribute("aria-describedby"),
    text: document.getElementById(document.getElementById("l").getAttribute("aria-describedby")).textContent,
    root: document.querySelector(`[data-ui-root]`)?.getAttribute("data-ui-root") ?? null,
    state: document.getElementById("l").getAttribute("data-ui-state"),
  }), mode);
  expect(seen).toEqual({ ready: mode === "element" ? "true" : null, describedBy: "d", text: "Opens settings", root: "link", state: null });
});

one("LINK-007", "options assigned to an element before its upgrade apply once it is connected", async () => {
  await suite.mount("", async (fixture) => {
    await fixture.evaluate((host) => {
      const template = document.createElement("template");
      template.innerHTML = '<ui-link id="host"><a id="l" data-ui-part="link" href="#one">Settings</a></ui-link>';
      const element = document.adoptNode(template.content.firstElementChild);
      element.options = { disabled: true };
      host.append(element);
    });
  });
  await helpers();
  await page().evaluate(() => window.__L.reset());
  expect(await page().evaluate(() => document.getElementById("host").options)).toEqual({ disabled: true });
  expect(await readState()).toMatchObject({ ariaDisabled: "true", tabindex: "-1", state: "disabled" });
  await clickAnchor();
  expect(await hash()).toBe("");
});

// ---------------------------------------------------------------------------
// LINK-008: a replaced options snapshot drops omitted fields; one action is one notification.
// ---------------------------------------------------------------------------
each("LINK-008", "a replaced options snapshot drops the fields it omits", async (mode) => {
  await scene(mode);
  await setOptions(mode, { disabled: true, excludeFromTabOrder: true });
  await tick();
  expect(await readState()).toMatchObject({ ariaDisabled: "true", tabindex: "-1" });
  await setOptions(mode, {});
  await tick();
  expect(await readState()).toEqual({ state: null, ariaDisabled: null, role: null, tabindex: null, href: "#one" });
  await clickAnchor();
  await expect.poll(hash).toBe("#one");
});

each("LINK-008", "one click gives one action and one press start, and a replaced anchor is reattached", async (mode) => {
  await scene(mode);
  await clickAnchor();
  let seen = await log();
  expect(seen.actions).toHaveLength(1);
  expect(seen.presses.filter((p) => p.phase === "start")).toHaveLength(1);
  expect(seen.presses.filter((p) => p.phase === "end")).toHaveLength(1);
  await page().evaluate((m) => {
    if (m === "direct") for (const h of window.__L.handles.splice(0)) h.destroy();
    const old = document.getElementById("l");
    const fresh = document.createElement("a");
    fresh.id = "l";
    fresh.setAttribute("data-ui-part", "link");
    fresh.setAttribute("href", "#two");
    fresh.textContent = "Next";
    old.replaceWith(fresh);
    if (m === "direct") window.__L.attach("#l", {});
  }, mode);
  await tick();
  await page().evaluate(() => window.__L.reset());
  await clickAnchor();
  await expect.poll(hash).toBe("#two");
  expect((await log()).actions).toEqual([{ id: "l", pointerType: "mouse" }]);
});

// ---------------------------------------------------------------------------
// LINK-009: not applicable. Link has no value channel, so nothing is a value request or change.
// ---------------------------------------------------------------------------
each("LINK-009", "not applicable: a link has no value channel, so updates and clicks emit no value events", async (mode) => {
  await scene(mode);
  await setOptions(mode, { disabled: false });
  await clickAnchor();
  await tick();
  const seen = await log();
  expect(seen.valueEvents).toEqual([]);
  expect(seen.actions).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// LINK-010: a disconnect ends an active press; reconnecting the same node gives exactly one activation.
// ---------------------------------------------------------------------------
each("LINK-010", "a disconnect ends an active press and reconnecting gives one activation", async (mode) => {
  await scene(mode);
  const box = await anchor().boundingBox();
  await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page().mouse.down();
  await expect.poll(async () => (await log()).presses.length).toBeGreaterThan(1);
  const started = (await log()).presses;
  await page().evaluate((m) => window.__L.detach(m, m === "element" ? "host" : "l"), mode);
  // Destroy releases the press without reporting it: the host is already disposed (as the button family does).
  await page().mouse.up();
  await tick();
  expect((await log()).presses).toEqual(started);
  expect((await log()).actions).toEqual([]);
  await page().evaluate((m) => {
    const fixture = document.getElementById("fixture");
    fixture.append(window.__L.saved);
    if (m === "direct") window.__L.attach("#l", {});
  }, mode);
  await tick();
  await page().evaluate(() => window.__L.reset());
  await clickAnchor();
  expect((await log()).actions).toEqual([{ id: "l", pointerType: "mouse" }]);
});

// ---------------------------------------------------------------------------
// LINK-011: two instances keep separate state; destroy restores only what the controller still owns.
// ---------------------------------------------------------------------------
each("LINK-011", "two links keep separate disabled state, targets and actions", async (mode) => {
  const first = '<a id="a" data-ui-part="link" href="#first">First</a>';
  const second = '<a id="b" data-ui-part="link" href="#second">Second</a>';
  const html = mode === "element"
    ? `<ui-link id="h1">${first}</ui-link><ui-link id="h2">${second}</ui-link>`
    : `${first}${second}`;
  await suite.mount(html);
  await helpers();
  await page().evaluate(() => window.__L.reset());
  if (mode === "direct") {
    await page().evaluate(async () => { await window.__L.attach("#a", {}); await window.__L.attach("#b", {}); });
  }
  await setOptions(mode, { disabled: true }, "h1");
  await tick();
  await pointerPress(page(), page().locator("#a"));
  await tick();
  expect(await hash()).toBe("");
  await pointerPress(page(), page().locator("#b"));
  await expect.poll(hash).toBe("#second");
  expect((await log()).actions).toEqual([{ id: "b", pointerType: "mouse" }]);
  expect(await page().evaluate(() => [document.getElementById("a").getAttribute("aria-disabled"), document.getElementById("b").getAttribute("aria-disabled")])).toEqual(["true", null]);
});

each("LINK-011", "destroy restores owned attributes and keeps a later host write", async (mode) => {
  await scene(mode, { options: { disabled: true, excludeFromTabOrder: true } });
  await page().evaluate(() => document.getElementById("l").setAttribute("tabindex", "5"));
  await page().evaluate((m) => {
    window.__L.keep = document.getElementById("l");
    if (m === "element") document.getElementById("host").remove();
    else for (const h of window.__L.handles.splice(0)) h.destroy();
  }, mode);
  expect(await page().evaluate(() => {
    const el = window.__L.keep;
    return { ariaDisabled: el.getAttribute("aria-disabled"), tabindex: el.getAttribute("tabindex"), state: el.getAttribute("data-ui-state"), root: el.getAttribute("data-ui-root") };
  })).toEqual({ ariaDisabled: null, tabindex: "5", state: null, root: null });
});

// ---------------------------------------------------------------------------
// LINK-012: a sequence of scenes replayed in two orders on one page returns to the released baseline.
// ---------------------------------------------------------------------------
each("LINK-012", "scenes replayed in two orders return to the released baseline after each replacement", async (mode) => {
  const scenes = [
    { name: "plain", link: ANCHOR, options: {} },
    { name: "disabled", link: ANCHOR, options: { disabled: true } },
    { name: "span", link: SPAN, options: {} },
  ];
  for (const order of [scenes, [...scenes].reverse(), scenes, [...scenes].reverse()]) {
    for (const item of order) {
      await retire(mode);
      await scene(mode, { link: item.link, options: item.options });
      if (item.name === "span") {
        await anchor().focus();
        await page().keyboard.press("Enter");
        expect((await log()).actions).toEqual([{ id: "l", pointerType: "keyboard" }]);
      } else {
        await clickAnchor();
        expect(await hash()).toBe(item.name === "disabled" ? "" : "#one");
      }
      await retire(mode);
      await suite.unmount();
      await page().evaluate(() => window.__L.reset());
    }
  }
});
