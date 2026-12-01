// Breadcrumbs family suite. One file, one file-owned page per engine. Every case title starts with its requirement
// ID (BREADCRUMBS-001 to BREADCRUMBS-007). Each case runs in element mode (<ui-breadcrumbs> around the navigation)
// and in direct mode (attachBreadcrumbs on a plain <nav data-ui-part="breadcrumbs">) unless the title says otherwise.
//
// Navigation is observed through the URL fragment (href="#home"): a same-page fragment navigates without unloading
// the harness, so the file page survives every case. New pages opened by modified or middle clicks are closed before
// the leak check. Trusted pointer input comes from support/input.js (decision D-047).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/breadcrumbs.js";
const BEHAVIOUR = "/build/behaviours/breadcrumbs.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-breadcrumbs"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const MODES = ["element", "direct"];
const LABEL = { element: "ui-breadcrumbs", direct: "attachBreadcrumbs" };
const MODIFIERS = ["Shift", "Alt", "Control", "Meta"];
const page = () => suite.page;
const context = () => suite.context;

// Expected default names, copied from packages/react-aria/intl/breadcrumbs/*.json at aadf9e27 (all 34 locales).
const PINNED_LABELS = [
  ["ar-AE", "عناصر الواجهة"],
  ["bg-BG", "Трохи хляб"],
  ["cs-CZ", "Popis cesty"],
  ["da-DK", "Brødkrummer"],
  ["de-DE", "Breadcrumbs"],
  ["el-GR", "Πλοηγήσεις breadcrumb"],
  ["en-US", "Breadcrumbs"],
  ["es-ES", "Migas de pan"],
  ["et-EE", "Lingiread"],
  ["fi-FI", "Navigointilinkit"],
  ["fr-FR", "Chemin de navigation"],
  ["he-IL", "שבילי ניווט"],
  ["hr-HR", "Navigacijski putovi"],
  ["hu-HU", "Morzsamenü"],
  ["it-IT", "Breadcrumb"],
  ["ja-JP", "パンくずリスト"],
  ["ko-KR", "탐색 표시"],
  ["lt-LT", "Naršymo kelias"],
  ["lv-LV", "Atpakaļceļi"],
  ["nb-NO", "Navigasjonsstier"],
  ["nl-NL", "Broodkruimels"],
  ["pl-PL", "Struktura nawigacyjna"],
  ["pt-BR", "Caminho detalhado"],
  ["pt-PT", "Categorias"],
  ["ro-RO", "Miez de pâine"],
  ["ru-RU", "Навигация"],
  ["sk-SK", "Navigačné prvky Breadcrumbs"],
  ["sl-SI", "Drobtine"],
  ["sr-SP", "Putanje navigacije"],
  ["sv-SE", "Sökvägar"],
  ["tr-TR", "İçerik haritaları"],
  ["uk-UA", "Навігаційна стежка"],
  ["zh-CN", "导航栏"],
  ["zh-TW", "導覽列"],
];
// ---------------------------------------------------------------------------
// Markup builders. A crumb is an <li> with a stable key; its content is an anchor (a link part) or text (a label
// part). The content element and the crumb carry ids so the cases can read both: a-<key> and c-<key>.
// ---------------------------------------------------------------------------
function crumb(key, { href, text = key, label = false, disabled = false, separator = false } = {}) {
  const sep = separator ? '<span aria-hidden="true" class="sep">/</span>' : "";
  const body =
    href && !label
      ? `<a id="a-${key}" data-ui-part="link" href="${href}">${text}</a>`
      : `<span id="a-${key}" data-ui-part="label">${text}</span>`;
  return `<li id="c-${key}" data-ui-part="breadcrumb" data-ui-key="${key}"${disabled ? " data-ui-disabled" : ""}>${sep}${body}</li>`;
}
const nav = (items, attrs = "") => `<nav id="root" data-ui-part="breadcrumbs"${attrs}><ol>${items.join("")}</ol></nav>`;

// The usual trail: every crumb is a link except the last, which is the current location.
const TRAIL = [
  crumb("home", { href: "#home" }),
  crumb("settings", { href: "#settings" }),
  crumb("profile", { href: "#profile" }),
];

// ---------------------------------------------------------------------------
// In-page helpers, installed once per file page. Element mode records events on the document; direct mode records
// the callbacks. Both write the same shapes, so a case reads one log.
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate((behaviour) => {
    if (window.__B) return;
    const summary = (d) => ({
      key: d.key,
      reason: d.reason,
      href: d.href ?? null,
      shiftKey: d.shiftKey,
      ctrlKey: d.ctrlKey,
      metaKey: d.metaKey,
      altKey: d.altKey,
    });
    const B = {
      actions: [],
      navigations: [],
      clicks: [],
      handles: [],
      cancel: false,
      onAction: (d) => B.actions.push(summary(d)),
      onNavigate: (d) => {
        B.navigations.push({ key: d.key, href: d.href, target: d.target, reason: d.reason });
        return !B.cancel;
      },
      reset() {
        B.actions = [];
        B.navigations = [];
        B.clicks = [];
        B.cancel = false;
        if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      },
      async attach(selector, options = {}) {
        const { attachBreadcrumbs } = await import(behaviour);
        const handle = attachBreadcrumbs(document.querySelector(selector), { onAction: B.onAction, onNavigateRequest: B.onNavigate, ...options });
        B.handles.push(handle);
        return handle;
      },
      update(options, index = 0) {
        B.handles[index].update({ onAction: B.onAction, onNavigateRequest: B.onNavigate, ...options });
      },
      destroyAll() {
        for (const handle of B.handles.splice(0)) handle.destroy();
      },
    };
    window.__B = B;
    document.addEventListener("ui-action", (e) => B.actions.push(summary(e.detail)));
    document.addEventListener("ui-navigate-request", (e) => {
      B.navigations.push({ key: e.detail.key, href: e.detail.href, target: e.detail.target, reason: e.detail.reason });
      if (B.cancel) e.preventDefault();
    });
    window.addEventListener("click", (e) => {
      B.clicks.push({
        id: e.target.closest("[data-ui-key]")?.getAttribute("data-ui-key") ?? null,
        prevented: e.defaultPrevented,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
      });
    });
  }, BEHAVIOUR);
}

/** Mount one trail. Element scenes put the options on <ui-breadcrumbs>; direct scenes attach after mounting. */
async function scene(mode, items, { options = {}, attrs = "" } = {}) {
  const markup = nav(items, attrs);
  const html = mode === "element" ? `<ui-breadcrumbs id="host"${options.disabled ? " disabled" : ""}>${markup}</ui-breadcrumbs>` : markup;
  await suite.mount(html);
  await helpers();
  await page().evaluate(() => window.__B.reset());
  if (mode === "direct") await page().evaluate((o) => window.__B.attach("#root", o), options);
}

/** Destroy every direct attachment before the next mount, so the resource check sees a released page. */
async function retire(mode) {
  if (mode === "direct") await page().evaluate(() => window.__B?.destroyAll());
}

async function guarded(mode, fn) {
  try {
    await fn();
  } finally {
    if (!page().isClosed()) await page().evaluate(() => window.__B?.destroyAll()).catch(() => undefined);
  }
}

function each(id, title, fn, modes = MODES) {
  for (const mode of modes) {
    const suffix = modes.length > 1 ? ` (${LABEL[mode]})` : "";
    test(`${id} ${title}${suffix}`, () => guarded(mode, () => fn(mode)));
  }
}

const tick = () =>
  page().evaluate(
    () =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(null);
      }),
  );
const log = () => page().evaluate(() => ({ actions: window.__B.actions, navigations: window.__B.navigations, clicks: window.__B.clicks }));
const hash = () => page().evaluate(() => location.hash);
const activeId = () => page().evaluate(() => document.activeElement?.id ?? null);
const stateOf = (key) =>
  page().evaluate((k) => {
    const li = document.getElementById(`c-${k}`);
    const a = document.getElementById(`a-${k}`);
    return {
      liState: li.getAttribute("data-ui-state"),
      ariaCurrent: a.getAttribute("aria-current"),
      ariaDisabled: a.getAttribute("aria-disabled"),
      tabindex: a.getAttribute("tabindex"),
      href: a.getAttribute("href"),
    };
  }, key);
async function press(key) {
  await pointerPress(page(), page().locator(`#a-${key}`));
  await tick();
}
async function enter(key) {
  await page().locator(`#a-${key}`).focus();
  await page().keyboard.press("Enter");
  await tick();
}
/** WebKit keeps a middle or modified click on a same-page fragment in the current page (see link LINK-002); other engines open a new page. */
const fragmentStaysInPlace = () => context().browser().browserType().name() === "webkit";
async function closePages() {
  for (const extra of context().pages()) if (extra !== page()) await extra.close();
}
/** Hold a modifier around a mouse press. A modified click may open a new page; it is closed here. */
async function modifiedClick(key, modifier) {
  const opened = context().waitForEvent("page", { timeout: 2000 }).catch(() => null);
  await page().keyboard.down(modifier);
  await pointerPress(page(), page().locator(`#a-${key}`));
  await tick();
  const extra = await opened;
  // A new page takes keyboard focus, so the harness would miss the key-up. Close it and return focus first.
  await closePages();
  await page().bringToFront();
  await page().keyboard.up(modifier);
  return extra !== null;
}
async function setDisabled(mode, value) {
  if (mode === "element") await page().evaluate((v) => document.getElementById("host").toggleAttribute("disabled", v), value);
  else await page().evaluate((v) => window.__B.update({ disabled: v }), value);
}

// ---------------------------------------------------------------------------
// BREADCRUMBS-001: the trail has the documented naming and current semantics.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-001", "a single crumb is the current location, has a labelled navigation and is not a navigation target", async (mode) => {
  await scene(mode, [crumb("home", { href: "#home" })]);
  await expect(page().getByRole("navigation", { name: "Breadcrumbs", exact: true })).toHaveCount(1);
  expect(await stateOf("home")).toEqual({ liState: "disabled current", ariaCurrent: "page", ariaDisabled: "true", tabindex: "-1", href: "#home" });
  await press("home");
  expect(await hash()).toBe("");
  expect((await log()).actions).toEqual([]);
});

each("BREADCRUMBS-001", "several crumbs: only the last carries aria-current and the others stay enabled", async (mode) => {
  await scene(mode, TRAIL);
  expect(await stateOf("home")).toEqual({ liState: null, ariaCurrent: null, ariaDisabled: null, tabindex: null, href: "#home" });
  expect(await stateOf("settings")).toEqual({ liState: null, ariaCurrent: null, ariaDisabled: null, tabindex: null, href: "#settings" });
  expect(await stateOf("profile")).toEqual({ liState: "disabled current", ariaCurrent: "page", ariaDisabled: "true", tabindex: "-1", href: "#profile" });
  expect(await page().locator("#root [aria-current]").count()).toBe(1);
});

each("BREADCRUMBS-001", "an empty trail is a labelled navigation with no crumb and no current location", async (mode) => {
  await scene(mode, []);
  await expect(page().getByRole("navigation", { name: "Breadcrumbs", exact: true })).toHaveCount(1);
  expect(await page().locator("#root li").count()).toBe(0);
  expect(await page().locator("#root [aria-current]").count()).toBe(0);
});

test("BREADCRUMBS-001 the default name follows the nearest lang for every pinned locale (element)", async () => {
  await guarded("element", async () => {
    const mismatches = [];
    for (const [locale, label] of PINNED_LABELS) {
      await suite.mount(`<ui-breadcrumbs id="host" lang="${locale}">${nav([crumb("home", { href: "#home" })])}</ui-breadcrumbs>`);
      const count = await page().getByRole("navigation", { name: label, exact: true }).count();
      if (count !== 1) mismatches.push({ locale, label });
    }
    expect(mismatches).toEqual([]);
  });
});

each("BREADCRUMBS-001", "the default name falls back by language, then to English, when the tag has no exact entry", async (mode) => {
  const cases = [
    ["en-GB", "Breadcrumbs"],
    ["fr", "Chemin de navigation"],
    ["pt", "Caminho detalhado"],
    ["zh-HK", "导航栏"],
    ["xx-YY", "Breadcrumbs"],
  ];
  for (const [locale, label] of cases) {
    await scene(mode, [crumb("home", { href: "#home" })], { attrs: ` lang="${locale}"` });
    await expect(page().getByRole("navigation", { name: label, exact: true })).toHaveCount(1);
    await retire(mode);
    await suite.unmount();
  }
});

each("BREADCRUMBS-001", "a non-empty host aria-label replaces the default name", async (mode) => {
  await scene(mode, TRAIL, { attrs: ' aria-label="Trail"' });
  await expect(page().getByRole("navigation", { name: "Trail", exact: true })).toHaveCount(1);
  await expect(page().getByRole("navigation", { name: "Breadcrumbs", exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// BREADCRUMBS-002: the last item is the current location, and a change of the last item moves it.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-002", "appending a crumb moves aria-current and makes the former current crumb a link again", async (mode) => {
  await scene(mode, TRAIL);
  await page().evaluate((html) => document.querySelector("#root ol").insertAdjacentHTML("beforeend", html), crumb("contact", { href: "#contact" }));
  await expect.poll(() => stateOf("profile")).toEqual({ liState: null, ariaCurrent: null, ariaDisabled: null, tabindex: null, href: "#profile" });
  expect(await stateOf("contact")).toEqual({ liState: "disabled current", ariaCurrent: "page", ariaDisabled: "true", tabindex: "-1", href: "#contact" });
});

each("BREADCRUMBS-002", "the former current crumb activates, and the new current crumb does not", async (mode) => {
  await scene(mode, TRAIL);
  await page().evaluate((html) => document.querySelector("#root ol").insertAdjacentHTML("beforeend", html), crumb("contact", { href: "#contact" }));
  await expect.poll(() => stateOf("profile")).toMatchObject({ ariaCurrent: null });
  await press("profile");
  await expect.poll(async () => (await log()).actions.map((a) => a.key)).toEqual(["profile"]);
  await press("contact");
  await tick();
  expect((await log()).actions.map((a) => a.key)).toEqual(["profile"]);
  expect(await hash()).toBe("#profile");
});

each("BREADCRUMBS-002", "removing the last crumb promotes the previous crumb to current", async (mode) => {
  await scene(mode, TRAIL);
  await page().evaluate(() => {
    const ol = document.querySelector("#root ol");
    ol.lastElementChild.remove();
  });
  await expect.poll(() => stateOf("settings")).toEqual({ liState: "disabled current", ariaCurrent: "page", ariaDisabled: "true", tabindex: "-1", href: "#settings" });
  expect(await page().locator("#root [aria-current]").count()).toBe(1);
});

// ---------------------------------------------------------------------------
// BREADCRUMBS-003: enabled crumbs keep their native navigation; the keyed action and the navigation request are
// additions that never replace it.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-003", "Enter on an enabled crumb navigates once and reports one keyboard action with its key", async (mode) => {
  await scene(mode, TRAIL);
  await enter("settings");
  await expect.poll(hash).toBe("#settings");
  const seen = await log();
  expect(seen.actions).toEqual([{ key: "settings", reason: "keyboard", href: "#settings", shiftKey: false, ctrlKey: false, metaKey: false, altKey: false }]);
  expect(seen.navigations).toEqual([{ key: "settings", href: "#settings", target: null, reason: "press" }]);
});

each("BREADCRUMBS-003", "a mouse click on an enabled crumb navigates once and reports a pointer action", async (mode) => {
  await scene(mode, TRAIL);
  await press("home");
  await expect.poll(hash).toBe("#home");
  const seen = await log();
  expect(seen.actions).toEqual([{ key: "home", reason: "pointer", href: "#home", shiftKey: false, ctrlKey: false, metaKey: false, altKey: false }]);
  expect(seen.navigations).toHaveLength(1);
});

each("BREADCRUMBS-003", "a middle click on an enabled crumb keeps the browser's own behaviour and raises no request", async (mode) => {
  await scene(mode, TRAIL);
  const opened = context().waitForEvent("page", { timeout: 2000 }).catch(() => null);
  await page().locator("#a-home").click({ button: "middle" });
  await tick();
  await opened;
  await closePages();
  await page().bringToFront();
  const seen = await log();
  expect(seen.actions).toEqual([]);
  expect(seen.navigations).toEqual([]);
  expect(await hash()).toBe(fragmentStaysInPlace() ? "#home" : "");
});

each("BREADCRUMBS-003", "Shift, Alt, Control and Meta clicks keep native meaning: no navigation request, and one action per click that arrives", async (mode) => {
  for (const modifier of MODIFIERS) {
    await scene(mode, TRAIL);
    const opened = await modifiedClick("home", modifier);
    const seen = await log();
    expect(seen.navigations, `${modifier} click raises no navigation request`).toEqual([]);
    expect(seen.actions.length, `${modifier} click reports one action per click that arrives`).toBe(seen.clicks.filter((c) => c.id === "home").length);
    const flag = { Shift: "shiftKey", Alt: "altKey", Control: "ctrlKey", Meta: "metaKey" }[modifier];
    for (const action of seen.actions) expect(action[flag], `${modifier} is reported on the action`).toBe(true);
    // A click that opened a new page leaves this page alone. Otherwise WebKit navigates the fragment in place.
    await expect.poll(hash, { message: `${modifier} click leaves the fragment as the engine does` }).toBe(opened || !fragmentStaysInPlace() ? "" : "#home");
    await retire(mode);
    await suite.unmount();
  }
});

each("BREADCRUMBS-003", "a crumb whose link targets a new window raises no navigation request", async (mode) => {
  await scene(mode, [crumb("home", { href: "#home" }), crumb("settings", { href: "#settings" }), crumb("profile", { href: "#profile" })]);
  await page().evaluate(() => document.getElementById("a-home").setAttribute("target", "_blank"));
  const opened = context().waitForEvent("page", { timeout: 2000 }).catch(() => null);
  await press("home");
  await tick();
  await opened;
  await closePages();
  await page().bringToFront();
  expect((await log()).navigations).toEqual([]);
});

each("BREADCRUMBS-003", "a cancelled navigation request prevents the native navigation and keeps the action", async (mode) => {
  await scene(mode, TRAIL);
  await page().evaluate(() => {
    window.__B.cancel = true;
  });
  await press("home");
  await tick();
  const seen = await log();
  expect(seen.actions.map((a) => a.key)).toEqual(["home"]);
  expect(seen.navigations.map((n) => n.key)).toEqual(["home"]);
  expect(await hash()).toBe("");
});

// ---------------------------------------------------------------------------
// BREADCRUMBS-004: disabled groups and disabled crumbs never activate and never move focus.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-004", "a disabled group does not activate or navigate on a mouse click, and does not take focus", async (mode) => {
  await scene(mode, TRAIL, { options: { disabled: true } });
  expect(await stateOf("settings")).toEqual({ liState: "disabled", ariaCurrent: null, ariaDisabled: "true", tabindex: "-1", href: "#settings" });
  await press("settings");
  await tick();
  expect((await log()).actions).toEqual([]);
  expect((await log()).navigations).toEqual([]);
  expect(await hash()).toBe("");
  expect(await activeId()).toBe("before-fixture");
});

each("BREADCRUMBS-004", "a disabled group refuses Enter, and its crumbs stay out of the tab order", async (mode) => {
  await scene(mode, TRAIL, { options: { disabled: true } });
  await enter("home");
  expect((await log()).actions).toEqual([]);
  expect(await hash()).toBe("");
  expect((await stateOf("home")).tabindex).toBe("-1");
  expect((await stateOf("settings")).tabindex).toBe("-1");
});

each("BREADCRUMBS-004", "a disabled crumb refuses activation while its enabled siblings still activate", async (mode) => {
  await scene(mode, [crumb("home", { href: "#home", disabled: true }), crumb("settings", { href: "#settings" }), crumb("profile", { href: "#profile" })]);
  expect((await stateOf("home")).liState).toBe("disabled");
  await press("home");
  await tick();
  expect((await log()).actions).toEqual([]);
  await press("settings");
  await expect.poll(async () => (await log()).actions.map((a) => a.key)).toEqual(["settings"]);
});

each("BREADCRUMBS-004", "re-enabling the group restores activation", async (mode) => {
  await scene(mode, TRAIL, { options: { disabled: true } });
  await setDisabled(mode, false);
  await expect.poll(async () => (await stateOf("home")).ariaDisabled).toBeNull();
  await press("home");
  await expect.poll(async () => (await log()).actions.map((a) => a.key)).toEqual(["home"]);
});

// ---------------------------------------------------------------------------
// BREADCRUMBS-005: decorative separators do not contribute to any accessible name.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-005", "an aria-hidden separator is not part of a crumb's accessible name", async (mode) => {
  await scene(mode, [crumb("home", { href: "#home", text: "Home", separator: true }), crumb("settings", { href: "#settings", text: "Settings", separator: true }), crumb("profile", { href: "#profile", text: "Profile", separator: true })]);
  await expect(page().getByRole("link", { name: "Settings", exact: true })).toHaveCount(1);
  await expect(page().getByRole("link", { name: "Home", exact: true })).toHaveCount(1);
  await expect(page().getByRole("navigation", { name: "Breadcrumbs", exact: true })).toHaveCount(1);
});

each("BREADCRUMBS-005", "separators do not add list items: one listitem per crumb", async (mode) => {
  await scene(mode, [crumb("home", { href: "#home", separator: true }), crumb("settings", { href: "#settings", separator: true }), crumb("profile", { label: true, text: "Profile", separator: true })]);
  await expect(page().getByRole("listitem")).toHaveCount(3);
});

// ---------------------------------------------------------------------------
// BREADCRUMBS-006: repeated route updates keep each crumb's element, the user's focus, and a single activation.
// ---------------------------------------------------------------------------
each("BREADCRUMBS-006", "repeated route updates keep each crumb's element and the user's focus", async (mode) => {
  await scene(mode, TRAIL);
  await page().evaluate(() => {
    window.__nodes = { home: document.getElementById("a-home"), settings: document.getElementById("a-settings"), profile: document.getElementById("a-profile") };
    window.__nodes.settings.focus();
  });
  for (let round = 1; round <= 3; round += 1) {
    await page().evaluate(
      ([n, html]) => {
        document.getElementById("a-home").setAttribute("href", `#home-${n}`);
        document.querySelector("#root ol").insertAdjacentHTML("beforeend", html);
      },
      [round, crumb(`step-${round}`, { href: `#step-${round}` })],
    );
    await expect.poll(async () => (await stateOf(`step-${round}`)).ariaCurrent).toBe("page");
    expect(await activeId()).toBe("a-settings");
    expect(
      await page().evaluate(() => ({
        home: window.__nodes.home === document.getElementById("a-home"),
        settings: window.__nodes.settings === document.getElementById("a-settings"),
        profile: window.__nodes.profile === document.getElementById("a-profile"),
      })),
    ).toEqual({ home: true, settings: true, profile: true });
  }
});

each("BREADCRUMBS-006", "a crumb keeps one link attachment through route updates, so one click is one action", async (mode) => {
  await scene(mode, TRAIL);
  for (let round = 1; round <= 3; round += 1) {
    await page().evaluate((html) => document.querySelector("#root ol").insertAdjacentHTML("beforeend", html), crumb(`step-${round}`, { href: `#step-${round}` }));
    await expect.poll(async () => (await stateOf(`step-${round}`)).ariaCurrent).toBe("page");
  }
  await press("home");
  await expect.poll(async () => (await log()).actions.map((a) => a.key)).toEqual(["home"]);
  await tick();
  expect((await log()).navigations).toHaveLength(1);
});

each("BREADCRUMBS-006", "two crumbs with the same key are rejected at direct attachment", async (mode) => {
  if (mode === "element") {
    // Element mode reports the invalid trail and stays unready instead of throwing into the page.
    await scene(mode, [crumb("home", { href: "#home" }), crumb("home", { href: "#other" })]);
    expect(await suite.consumeBrowserErrors(/duplicate data-ui-key "home"/)).toHaveLength(1);
    expect(await page().evaluate(() => document.getElementById("host").getAttribute("data-ui-ready"))).toBe("false");
    return;
  }
  await suite.mount(nav([crumb("home", { href: "#home" }), crumb("home", { href: "#other" })]));
  await helpers();
  const outcome = await page().evaluate(async (behaviour) => {
    const { attachBreadcrumbs } = await import(behaviour);
    try {
      attachBreadcrumbs(document.querySelector("#root"), {});
      return "attached";
    } catch (error) {
      return { name: error.name, message: error.message };
    }
  }, BEHAVIOUR);
  expect(outcome).toEqual({ name: "CollectionError", message: 'nav has duplicate data-ui-key "home"' });
}, MODES);

// ---------------------------------------------------------------------------
// BREADCRUMBS-007: scenes replayed in two orders return to the released baseline after each replacement.
// ---------------------------------------------------------------------------
const SCENES = [
  { name: "trail", items: TRAIL, options: {} },
  { name: "disabled", items: TRAIL, options: { disabled: true } },
  { name: "single", items: [crumb("home", { href: "#home" })], options: {} },
  { name: "separated", items: [crumb("home", { href: "#home", separator: true }), crumb("settings", { label: true, text: "Settings", separator: true })], options: {} },
];

async function replay(mode, order) {
  for (const name of order) {
    const { items, options } = SCENES.find((candidate) => candidate.name === name);
    await scene(mode, items, { options });
    await page().evaluate(() => window.__B.reset());
    await retire(mode);
    await suite.unmount();
    await expectReleased(page());
  }
}

each("BREADCRUMBS-007", "scenes replayed in forward order return to the released baseline after each replacement", (mode) =>
  replay(mode, ["trail", "disabled", "single", "separated", "trail"]),
);
each("BREADCRUMBS-007", "scenes replayed in reverse order return to the released baseline after each replacement", (mode) =>
  replay(mode, ["separated", "single", "disabled", "trail", "separated"]),
);
