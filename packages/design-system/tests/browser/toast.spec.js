// Toast family conformance. Contract: docs/implementation/contracts/toast.md.
// Plain JavaScript, one file-owned page, no authored CSS. Time is the controlled
// clock (suite.advance). Presses are real mouse input through pointerPress; Tab
// and Enter are real keyboard input.
import { expect, test } from "@playwright/test";
import { pointerPress } from "./support/input.js";
import { componentFile } from "./support/component-file.js";
import { expectReleased, readResources } from "./support/diagnostics.js";

const ENTRY = "/build/elements/toast.js";
const BEHAVIOUR = "/build/behaviours/toast.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-toast"],
  controlledClock: true,
  verifyReleased: expectReleased,
  styleOwnership: [],
});

// ---------------------------------------------------------------- fixtures

const INPUT = '<input id="outside" type="text" aria-label="outside">';
/** One viewport with its host-owned live regions and list. */
const MARKUP = (attrs = "", inner = "") =>
  `<ui-toast ${attrs}><div data-ui-part="polite"></div><div data-ui-part="urgent"></div><ol data-ui-part="list"></ol>${inner}</ui-toast>`;

/**
 * The host renders the snapshot into `list` by key: existing nodes are reused,
 * removed keys are dropped, and nodes move only when the order changes. This
 * function runs inside the page, so it must stay self-contained.
 */
function installHost(root) {
  for (const el of root.querySelectorAll("ui-toast")) {
    el.__log = [];
    el.addEventListener("ui-toast-change", (event) => {
      if (event.target !== el) return;
      const list = el.querySelector('[data-ui-part="list"]');
      const detail = event.detail;
      el.__log.push({ type: "change", ids: detail.toasts.map((t) => t.id), queued: detail.queued });
      const keep = new Set(detail.toasts.map((t) => t.id));
      const existing = new Map();
      for (const node of [...list.children]) {
        const key = node.getAttribute("data-ui-key");
        if (keep.has(key)) existing.set(key, node);
        else node.remove();
      }
      detail.toasts.forEach((toast, index) => {
        let node = existing.get(toast.id);
        if (!node) {
          node = document.createElement("li");
          node.setAttribute("data-ui-part", "toast");
          node.setAttribute("data-ui-key", toast.id);
          node.innerHTML =
            '<div data-ui-part="content"><span data-ui-part="title"></span><span data-ui-part="description"></span></div>' +
            '<button type="button" data-ui-part="action" hidden></button>' +
            '<button type="button" data-ui-part="close">x</button>';
          node.querySelector('[data-ui-part="title"]').textContent = toast.message;
          if (toast.action) {
            const button = node.querySelector('[data-ui-part="action"]');
            button.hidden = false;
            button.textContent = toast.action.label;
          } else {
            node.querySelector('[data-ui-part="action"]').remove();
          }
          node.querySelector('[data-ui-part="description"]').remove();
        }
        const at = list.children[index] ?? null;
        if (at !== node) list.insertBefore(node, at);
      });
    });
    el.addEventListener("ui-action", (event) => {
      if (event.target === el) el.__log.push({ type: "action", key: event.detail.key });
    });
  }
}

async function mount(markup, init, { ready = true } = {}) {
  await suite.mount(markup, async (fixture) => {
    await fixture.evaluate(installHost);
    if (init) await fixture.evaluate(init);
  });
  const page = suite.page;
  if (ready) await expect(page.locator("ui-toast").first()).toHaveAttribute("data-ui-ready", "true");
  return page;
}

const idsOf = (page, selector = "ui-toast") =>
  page.evaluate((sel) => document.querySelector(sel).store.getSnapshot().map((t) => t.id), selector);
const queuedOf = (page, selector = "ui-toast") =>
  page.evaluate((sel) => document.querySelector(sel).store.queued(), selector);
/** Push one toast with an onClose spy into `window.__closes` (created by the caller's init). */
const pushSpy = (page, options, selector = "ui-toast") =>
  page.evaluate(
    ({ options, selector }) => {
      const store = document.querySelector(selector).store;
      return store.push({ ...options, onClose: (reason) => window.__closes.push(reason) });
    },
    { options, selector },
  );
const closesOf = (page) => page.evaluate(() => window.__closes.slice());
const spyInit = () => {
  window.__closes = [];
  window.__ran = 0;
};

// ----------------------------------------------------------- TOAST-001 queue cap and ids

test("TOAST-001 (a) three toasts are visible newest first and the fourth waits", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    for (const n of [1, 2, 3, 4]) store.push({ message: `Message ${n}` });
  });
  expect(await idsOf(page)).toEqual(["toast-4", "toast-3", "toast-2"]);
  expect(await queuedOf(page)).toBe(1);
  expect(
    await page.evaluate(() => [...document.querySelectorAll('[data-ui-part="toast"]')].map((n) => n.getAttribute("data-ui-key"))),
  ).toEqual(["toast-4", "toast-3", "toast-2"]);
});

test("TOAST-001 (b) dismissing a visible toast admits the waiting one and keeps the other ids", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    for (const n of [1, 2, 3, 4]) store.push({ message: `Message ${n}` });
    store.dismiss("toast-3");
  });
  expect(await idsOf(page)).toEqual(["toast-4", "toast-2", "toast-1"]);
  expect(await queuedOf(page)).toBe(0);
});

test("TOAST-001 (c) a configured cap of one shows only the newest toast", async () => {
  const page = await mount(MARKUP(), (root) => {
    root.querySelector("ui-toast").options = { maxVisibleToasts: 1 };
  });
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "First" });
    store.push({ message: "Second" });
  });
  expect(await idsOf(page)).toEqual(["toast-2"]);
  expect(await queuedOf(page)).toBe(1);
});

test("TOAST-001 (d) an unlimited cap shows every toast", async () => {
  const page = await mount(MARKUP(), (root) => {
    root.querySelector("ui-toast").options = { maxVisibleToasts: Infinity };
  });
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    for (let n = 0; n < 5; n++) store.push({ message: `Message ${n}` });
  });
  expect(await idsOf(page)).toEqual(["toast-5", "toast-4", "toast-3", "toast-2", "toast-1"]);
  expect(await queuedOf(page)).toBe(0);
});

for (const cap of [0, -1, 1.5, Number.NaN]) {
  test(`TOAST-001 (e) cap ${cap} is rejected as invalid input`, async () => {
    const page = await mount(MARKUP());
    const name = await page.evaluate(async (value) => {
      const { createToastStore } = await import("/build/behaviours/toast.js");
      try {
        createToastStore({ maxVisibleToasts: value });
        return "accepted";
      } catch (error) {
        return error.name;
      }
    }, cap);
    expect(name).toBe("TypeError");
  });
}

// ----------------------------------------------------------- TOAST-002 timing of admitted toasts

test("TOAST-002 (a) a queued toast does not time out before it is admitted", async () => {
  // Cap one: the newest toast (B) is visible and the older toast (A) waits. A's duration is shorter than
  // B's, so a timer started while A waited would have expired at 500 ms. It must not.
  const page = await mount(MARKUP('label="Alerts"'), (root) => {
    root.querySelector("ui-toast").options = { maxVisibleToasts: 1 };
  });
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "A", duration: 500 });
    store.push({ message: "B", duration: 1000 });
  });
  expect(await idsOf(page)).toEqual(["toast-2"]);
  await suite.advance(999);
  expect(await idsOf(page)).toEqual(["toast-2"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(499);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual([]);
});

test("TOAST-002 (b) an admitted toast starts its timer once and notifies its close once", async () => {
  const page = await mount(MARKUP(), (root) => {
    root.querySelector("ui-toast").options = { maxVisibleToasts: 1 };
  }, { ready: true });
  await page.evaluate(spyInit);
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "A", duration: 1000 });
    store.push({ message: "B", duration: 1000, onClose: (reason) => window.__closes.push(`B:${reason}`) });
  });
  await suite.advance(2000);
  expect(await closesOf(page)).toEqual(["B:timeout"]);
  await suite.advance(5000);
  expect(await closesOf(page)).toEqual(["B:timeout"]);
});

// ----------------------------------------------------------- TOAST-003 default and explicit timeouts

test("TOAST-003 (a) a plain toast uses the 5000 millisecond default", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Saved" });
  await suite.advance(4999);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual([]);
  expect(await closesOf(page)).toEqual(["timeout"]);
});

test("TOAST-003 (b) an error without an explicit duration persists", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Failed", kind: "error" });
  await suite.advance(600000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  expect(await page.evaluate(() => document.querySelector("ui-toast").store.getSnapshot()[0].persistent)).toBe(true);
});

test("TOAST-003 (c) an actionable toast without an explicit duration persists", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(() => {
    document.querySelector("ui-toast").store.push({ message: "Archived", action: { label: "Undo" } });
  });
  await suite.advance(600000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
});

test("TOAST-003 (d) an explicit duration overrides the error default", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Failed", kind: "error", duration: 300 });
  await suite.advance(300);
  expect(await idsOf(page)).toEqual([]);
  expect(await closesOf(page)).toEqual(["timeout"]);
});

test("TOAST-003 (e) an explicit Infinity keeps an ordinary toast open", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Pinned", duration: Infinity });
  await suite.advance(600000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
});

for (const duration of [0, -5, Number.NaN, "5000"]) {
  test(`TOAST-003 (f) duration ${String(duration)} is rejected as invalid input`, async () => {
    const page = await mount(MARKUP());
    const name = await page.evaluate((value) => {
      try {
        document.querySelector("ui-toast").store.push({ message: "x", duration: value });
        return "accepted";
      } catch (error) {
        return error.name;
      }
    }, duration);
    expect(name).toBe("TypeError");
  });
}

// ----------------------------------------------------------- TOAST-004 pause reasons

test("TOAST-004 (a) explicit and group reasons compose and a resume keeps the time already spent", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Saved", duration: 1000 });
  await suite.advance(300);
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.pause("toast-1", "reviewer", true);
    store.pauseAll("hover");
  });
  await suite.advance(5000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await page.evaluate(() => document.querySelector("ui-toast").store.pause("toast-1", "reviewer", false));
  await suite.advance(5000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await page.evaluate(() => document.querySelector("ui-toast").store.resumeAll("hover"));
  await suite.advance(699);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual([]);
});

test("TOAST-004 (b) pointer hover over a toast pauses every toast until the pointer leaves", async () => {
  const page = await mount(INPUT + MARKUP(), spyInit);
  await pushSpy(page, { message: "Saved", duration: 1000 });
  await pointerHover(page, page.locator('[data-ui-key="toast-1"]'));
  await suite.advance(5000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await pointerHover(page, page.locator("#outside"));
  await suite.advance(999);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual([]);
});

test("TOAST-004 (c) focus inside the region pauses the timers until focus leaves", async () => {
  const page = await mount(INPUT + MARKUP(), spyInit);
  await pushSpy(page, { message: "Saved", duration: 1000 });
  await page.locator('[data-ui-key="toast-1"]').focus();
  await suite.advance(5000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await page.locator("#outside").focus();
  await suite.advance(999);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1);
  expect(await idsOf(page)).toEqual([]);
});

test("TOAST-004 (d) a hidden document pauses every toast and visibility restores the remaining time", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(async () => {
    // A stand-in document target: createToastStore only needs a hidden flag and events.
    const { createToastStore } = await import("/build/behaviours/toast.js");
    const doc = new EventTarget();
    doc.hidden = false;
    window.__doc = doc;
    window.__hiddenStore = createToastStore({ document: doc });
    window.__hiddenStore.push({ message: "Hidden", duration: 1000 });
  });
  await page.evaluate(() => {
    window.__doc.hidden = true;
    window.__doc.dispatchEvent(new Event("visibilitychange"));
  });
  await suite.advance(5000);
  expect(await page.evaluate(() => window.__hiddenStore.getSnapshot().length)).toBe(1);
  await page.evaluate(() => {
    window.__doc.hidden = false;
    window.__doc.dispatchEvent(new Event("visibilitychange"));
  });
  await suite.advance(999);
  expect(await page.evaluate(() => window.__hiddenStore.getSnapshot().length)).toBe(1);
  await suite.advance(1);
  expect(await page.evaluate(() => window.__hiddenStore.getSnapshot().length)).toBe(0);
  await page.evaluate(() => window.__hiddenStore.destroy());
});

test("TOAST-004 (e) a toast added while every toast is paused starts paused", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(() => document.querySelector("ui-toast").store.pauseAll("hover"));
  await pushSpy(page, { message: "Late", duration: 1000 });
  await suite.advance(5000);
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await page.evaluate(() => document.querySelector("ui-toast").store.resumeAll("hover"));
  await suite.advance(1000);
  expect(await idsOf(page)).toEqual([]);
});

/** Real pointer movement onto a locator, so the region's pointerenter and pointerleave fire. */
async function pointerHover(page, locator) {
  await locator.hover();
}

// ----------------------------------------------------------- TOAST-005 timeout versus manual outcomes

const ORDERS = [
  { name: "timeout then dismiss", first: "timeout", second: "dismiss", expected: ["timeout"] },
  { name: "dismiss then timeout", first: "dismiss", second: "timeout", expected: ["dismiss"] },
  { name: "timeout then clear", first: "timeout", second: "clear", expected: ["timeout"] },
  { name: "clear then timeout", first: "clear", second: "timeout", expected: ["clear"] },
  { name: "timeout then action", first: "timeout", second: "action", expected: ["timeout"] },
  { name: "action then timeout", first: "action", second: "timeout", expected: ["action"] },
];

async function runOrder(page, order) {
  await page.evaluate(() => {
    document.querySelector("ui-toast").store.push({
      message: "Saved",
      duration: 1000,
      action: {
        label: "Undo",
        run: () => {
          window.__ran += 1;
        },
      },
      onClose: (reason) => window.__closes.push(reason),
    });
  });
  const step = async (name) => {
    if (name === "timeout") await suite.advance(1000);
    else if (name === "dismiss") await page.evaluate(() => document.querySelector("ui-toast").store.dismiss("toast-1"));
    else if (name === "clear") await page.evaluate(() => document.querySelector("ui-toast").store.clear());
    else if (name === "action") await page.evaluate(() => document.querySelector("ui-toast").store.activate("toast-1"));
  };
  await step(order.first);
  await step(order.second);
  await suite.advance(60000);
}

for (const order of ORDERS) {
  test(`TOAST-005 (${order.name}) one close notification is delivered`, async () => {
    const page = await mount(MARKUP(), spyInit);
    await runOrder(page, order);
    expect(await closesOf(page)).toEqual(order.expected);
    expect(await idsOf(page)).toEqual([]);
  });
}

test("TOAST-005 (action) the action runs once when activated before its timeout", async () => {
  const page = await mount(MARKUP(), spyInit);
  await runOrder(page, { first: "action", second: "timeout" });
  expect(await page.evaluate(() => window.__ran)).toBe(1);
});

test("TOAST-005 (timeout) an action after the timeout does not run", async () => {
  const page = await mount(MARKUP(), spyInit);
  await runOrder(page, { first: "timeout", second: "action" });
  expect(await page.evaluate(() => window.__ran)).toBe(0);
});

// ----------------------------------------------------------- TOAST-006 idempotent calls

test("TOAST-006 (a) repeated dismiss and clear calls notify once and return false when nothing is left", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "One" });
  await pushSpy(page, { message: "Two" });
  const result = await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    const first = store.dismiss("toast-2");
    const second = store.dismiss("toast-2");
    store.clear();
    store.clear();
    return [first, second, store.dismiss("toast-1")];
  });
  expect(result).toEqual([true, false, false]);
  expect(await closesOf(page)).toEqual(["dismiss", "clear"]);
});

test("TOAST-006 (b) destroying a store twice cancels its timers without notifying and leaves no timers behind", async () => {
  const page = await mount(MARKUP(), spyInit);
  const before = (await readResources(page)).totals;
  await page.evaluate(async () => {
    const { createToastStore } = await import("/build/behaviours/toast.js");
    window.__owned = createToastStore();
    window.__owned.push({ message: "Pending", duration: 1000, onClose: (r) => window.__closes.push(`owned:${r}`) });
  });
  const during = (await readResources(page)).totals;
  expect(during.timers).toBe(before.timers + 1);
  await page.evaluate(() => {
    window.__owned.destroy();
    window.__owned.destroy();
  });
  await suite.advance(5000);
  expect(await closesOf(page)).toEqual([]);
  const after = (await readResources(page)).totals;
  expect(after.timers).toBe(before.timers);
  expect(after.subscriptions).toBe(before.subscriptions);
});

// ----------------------------------------------------------- TOAST-007 subscribers and announcements

test("TOAST-007 (a) a new subscriber is not called on subscription and reads the current snapshot", async () => {
  const page = await mount(MARKUP(), spyInit);
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "One" });
    store.push({ message: "Two" });
    window.__calls = 0;
    store.subscribe(() => window.__calls++);
  });
  expect(await page.evaluate(() => window.__calls)).toBe(0);
  expect(await idsOf(page)).toEqual(["toast-2", "toast-1"]);
});

test("TOAST-007 (b) a viewport attached to an existing store does not announce toasts already shown", async () => {
  const page = await mount(MARKUP(), async (root) => {
    const { createToastStore } = await import("/build/behaviours/toast.js");
    window.__shared = createToastStore();
    window.__shared.push({ message: "Earlier" });
    root.querySelector("ui-toast").options = { store: window.__shared };
  });
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("");
  await page.evaluate(() => window.__shared.push({ message: "Later" }));
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("Later");
  await page.evaluate(() => window.__shared.destroy());
});

test("TOAST-007 (c) a toast shown earlier is not announced again when a later toast arrives", async () => {
  const page = await mount(MARKUP());
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("Saved");
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Second" }));
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("Second");
});

// ----------------------------------------------------------- TOAST-008 announcements and names

test("TOAST-008 (a) an ordinary toast is announced politely", async () => {
  const page = await mount(MARKUP());
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("Saved");
  await expect(page.locator('[data-ui-part="polite"]')).toHaveAttribute("aria-live", "polite");
  await expect(page.locator('[data-ui-part="urgent"]')).toHaveText("");
  await expect(page.locator('[data-ui-part="urgent"]')).toHaveAttribute("aria-live", "assertive");
});

test("TOAST-008 (b) an urgent toast is announced assertively and not politely", async () => {
  const page = await mount(MARKUP());
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Failed", urgent: true }));
  await expect(page.locator('[data-ui-part="urgent"]')).toHaveText("Failed");
  await expect(page.locator('[data-ui-part="polite"]')).toHaveText("");
});

for (const [tag, close] of [
  ["en-US", "Close"],
  ["de-DE", "Schließen"],
  ["ja-JP", "閉じる"],
  ["ar-AE", "إغلاق"],
]) {
  test(`TOAST-008 (c) the close control in ${tag} is named "${close}" and the item by its title`, async () => {
    const page = await mount(MARKUP(`lang="${tag}"`));
    await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
    await expect(page.getByRole("alertdialog", { name: "Saved" })).toBeVisible();
    await expect(page.getByRole("button", { name: close })).toHaveCount(1);
  });
}

for (const [tag, count, label] of [
  ["en-US", 2, "2 notifications."],
  ["en-US", 1, "1 notification."],
  ["de-DE", 1, "1 Benachrichtigung."],
]) {
  test(`TOAST-008 (d) the region label for ${count} visible in ${tag} is "${label}"`, async () => {
    const page = await mount(MARKUP(`lang="${tag}"`));
    await page.evaluate((n) => {
      const store = document.querySelector("ui-toast").store;
      for (let i = 0; i < n; i++) store.push({ message: `Message ${i}` });
    }, count);
    await expect(page.locator("ui-toast")).toHaveAttribute("aria-label", label);
    await expect(page.locator("ui-toast")).toHaveAttribute("role", "region");
  });
}

// ----------------------------------------------------------- TOAST-009 focus

test("TOAST-009 (a) adding a toast does not move focus", async () => {
  const page = await mount(INPUT + MARKUP());
  await page.locator("#outside").focus();
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  await expect(page.locator("#outside")).toBeFocused();
});

test("TOAST-009 (b) keyboard dismissal of the only focused toast returns focus where it came from", async () => {
  const page = await mount(INPUT + MARKUP());
  await page.locator("#outside").focus();
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  // Tab reaches the item in every engine. WebKit on macOS skips buttons in Tab order, so the close
  // control is focused from script and then operated with a real Enter key press.
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-ui-key="toast-1"]')).toBeFocused();
  await page.getByRole("button", { name: "Close" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#outside")).toBeFocused();
});

test("TOAST-009 (c) keyboard dismissal of the focused newest toast moves focus to the next older one", async () => {
  const page = await mount(INPUT + MARKUP());
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "Older" });
    store.push({ message: "Newer" });
  });
  await page.locator("#outside").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-ui-key="toast-2"]')).toBeFocused();
  await page.locator('[data-ui-key="toast-2"] [data-ui-part="close"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-ui-key="toast-1"]')).toBeFocused();
});

test("TOAST-009 (d) keyboard dismissal of the focused oldest toast moves focus to the newest one", async () => {
  const page = await mount(INPUT + MARKUP());
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast").store;
    store.push({ message: "One" });
    store.push({ message: "Two" });
    store.push({ message: "Three" });
  });
  await page.locator('[data-ui-key="toast-1"] [data-ui-part="close"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-ui-key="toast-3"]')).toBeFocused();
});

test("TOAST-009 (e) pointer dismissal returns focus outside the region", async () => {
  const page = await mount(INPUT + MARKUP());
  await page.locator("#outside").focus();
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  await pointerPress(page, page.getByRole("button", { name: "Close" }));
  await expect(page.locator("#outside")).toBeFocused();
});

// ----------------------------------------------------------- TOAST-010 disconnection and reconnection

test("TOAST-010 (a) disconnecting destroys the owned store and reconnecting starts an empty queue", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Saved", duration: 1000 });
  await page.evaluate(() => {
    window.__old = document.querySelector("ui-toast").store;
    const element = document.querySelector("ui-toast");
    element.remove();
    document.getElementById("fixture").append(element);
  });
  await suite.advance(5000);
  expect(await closesOf(page)).toEqual([]);
  expect(await page.evaluate(() => document.querySelector("ui-toast").store !== window.__old)).toBe(true);
  expect(await idsOf(page)).toEqual([]);
  const thrown = await page.evaluate(() => {
    try {
      window.__old.push({ message: "late" });
      return "accepted";
    } catch (error) {
      return error.message;
    }
  });
  expect(thrown).toBe("Toast store is destroyed");
});

test("TOAST-010 (b) an explicit store survives disconnection and its timers keep running", async () => {
  const page = await mount(MARKUP(), async (root) => {
    const { createToastStore } = await import("/build/behaviours/toast.js");
    window.__external = createToastStore();
    window.__closes = [];
    window.__external.push({ message: "Kept", duration: 1000, onClose: (r) => window.__closes.push(r) });
    root.querySelector("ui-toast").options = { store: window.__external };
  });
  await page.evaluate(() => {
    const element = document.querySelector("ui-toast");
    element.remove();
    document.getElementById("fixture").append(element);
  });
  expect(await idsOf(page)).toEqual(["toast-1"]);
  await suite.advance(1000);
  expect(await closesOf(page)).toEqual(["timeout"]);
  await page.evaluate(() => window.__external.destroy());
});

// ----------------------------------------------------------- TOAST-011 upstream names

test("TOAST-011 (a) the upstream region maps to ui-toast with its live parts and landmark role", async () => {
  const page = await mount(MARKUP());
  expect(await page.evaluate(() => customElements.get("ui-toast") !== undefined)).toBe(true);
  await expect(page.locator("ui-toast")).toHaveAttribute("role", "region");
  await expect(page.locator('[data-ui-part="polite"]')).toHaveAttribute("role", "status");
  await expect(page.locator('[data-ui-part="urgent"]')).toHaveAttribute("role", "alert");
});

test("TOAST-011 (b) the upstream toast maps to a host-rendered alertdialog item that is focusable", async () => {
  const page = await mount(MARKUP());
  await page.evaluate(() => document.querySelector("ui-toast").store.push({ message: "Saved" }));
  const item = page.locator('[data-ui-key="toast-1"]');
  await expect(item).toHaveAttribute("role", "alertdialog");
  await expect(item).toHaveAttribute("aria-modal", "false");
  await expect(item).toHaveAttribute("tabindex", "0");
});

test("TOAST-011 (c) the upstream queue maps to the explicit store exports of the behaviour module", async () => {
  const page = await mount(MARKUP());
  const exports = await page.evaluate(async () => {
    const module = await import("/build/behaviours/toast.js");
    return [typeof module.createToastStore, typeof module.attachToast, typeof module.toastCopy];
  });
  expect(exports).toEqual(["function", "function", "function"]);
});

// ----------------------------------------------------------- TOAST-012 scripted variants

test("TOAST-012 (a) an option set before upgrade is recovered when the element is defined", async () => {
  const page = await mount(
    MARKUP().replace("<ui-toast ", "<ui-toast-probe-1 ").replace("</ui-toast>", "</ui-toast-probe-1>"),
    async (root) => {
      // The fixture is detached during initialise, so query from the fixture root, not the document.
      const probe = root.querySelector("ui-toast-probe-1");
      probe.options = { maxVisibleToasts: 1 };
      const { ToastElement } = await import("/build/elements/toast.js");
      customElements.define("ui-toast-probe-1", class extends ToastElement {});
    },
    { ready: false },
  );
  await expect(page.locator("ui-toast-probe-1")).toHaveAttribute("data-ui-ready", "true");
  await page.evaluate(() => {
    const store = document.querySelector("ui-toast-probe-1").store;
    store.push({ message: "One" });
    store.push({ message: "Two" });
  });
  expect(await idsOf(page, "ui-toast-probe-1")).toEqual(["toast-2"]);
});

test("TOAST-012 (b) a late required part makes the viewport ready when it appears", async () => {
  const page = await mount(
    '<ui-toast><div data-ui-part="polite"></div><ol data-ui-part="list"></ol></ui-toast>',
    null,
    { ready: false },
  );
  await expect(page.locator("ui-toast")).toHaveAttribute("data-ui-ready", "false");
  await page.evaluate(() => {
    const urgent = document.createElement("div");
    urgent.setAttribute("data-ui-part", "urgent");
    document.querySelector("ui-toast").prepend(urgent);
  });
  await expect(page.locator("ui-toast")).toHaveAttribute("data-ui-ready", "true");
});

test("TOAST-012 (c) a complete options replacement reverts omitted fields and applies synchronously", async () => {
  const page = await mount(MARKUP(), (root) => {
    root.querySelector("ui-toast").options = { label: "Alpha" };
  });
  expect(await page.evaluate(() => document.querySelector("ui-toast").getAttribute("aria-label"))).toBe("Alpha");
  const reverted = await page.evaluate(() => {
    document.querySelector("ui-toast").options = {};
    return document.querySelector("ui-toast").getAttribute("aria-label");
  });
  expect(reverted).toBe("0 notifications.");
});

test("TOAST-012 (d) a refused update leaves the previous store and state in force", async () => {
  const page = await mount(MARKUP());
  const outcome = await page.evaluate(async () => {
    const { createToastStore } = await import("/build/behaviours/toast.js");
    const element = document.querySelector("ui-toast");
    const before = element.store;
    const other = createToastStore();
    let message = "accepted";
    try {
      element.options = { store: other };
    } catch (error) {
      message = error.message;
    }
    const same = element.store === before;
    other.destroy();
    return { message, same };
  });
  expect(outcome.message).toBe("The toast store cannot change during an attachment");
  expect(outcome.same).toBe(true);
  await expect(page.locator("ui-toast")).toHaveAttribute("data-ui-ready", "true");
});

test("TOAST-012 (e) a label attribute change is applied synchronously", async () => {
  const page = await mount(MARKUP('label="Alpha"'));
  const value = await page.evaluate(() => {
    document.querySelector("ui-toast").setAttribute("label", "Beta");
    return document.querySelector("ui-toast").getAttribute("aria-label");
  });
  expect(value).toBe("Beta");
});

// ----------------------------------------------------------- TOAST-013 ownership on replacement

test("TOAST-013 (a) attaching a second viewport to an attached root is refused", async () => {
  const page = await mount(MARKUP());
  const message = await page.evaluate(async () => {
    const { attachToast } = await import("/build/behaviours/toast.js");
    try {
      attachToast(document.querySelector("ui-toast"));
      return "accepted";
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toMatch(/already attached/);
});

test("TOAST-013 (b) replacing the fixture cancels the removed viewport's timers and stores", async () => {
  const page = await mount(MARKUP(), spyInit);
  await pushSpy(page, { message: "Old", duration: 1000 });
  await page.evaluate(() => {
    window.__old = document.querySelector("ui-toast").store;
  });
  await suite.mount(MARKUP(), async (fixture) => {
    await fixture.evaluate(installHost);
    await fixture.evaluate(() => {
      window.__closes = [];
    });
  });
  await suite.advance(10000);
  expect(await closesOf(page)).toEqual([]);
  expect(await page.evaluate(() => window.__old.getSnapshot().length)).toBe(0);
});

test("TOAST-013 (c) an obsolete store handle cannot add a toast to a replacement", async () => {
  const page = await mount(MARKUP());
  await page.evaluate(() => {
    window.__old = document.querySelector("ui-toast").store;
    document.querySelector("ui-toast").remove();
  });
  const message = await page.evaluate(() => {
    try {
      window.__old.push({ message: "stale" });
      return "accepted";
    } catch (error) {
      return error.message;
    }
  });
  expect(message).toBe("Toast store is destroyed");
});

// ----------------------------------------------------------- TOAST-014 isolation and nesting

test("TOAST-014 (a) two viewports keep their toasts, pauses and timers separate", async () => {
  const page = await mount(MARKUP('id="one"') + MARKUP('id="two"'), spyInit);
  await page.evaluate(() => {
    document.getElementById("one").store.push({ message: "First" });
    document.getElementById("two").store.push({ message: "Second", duration: 1000 });
    document.getElementById("one").store.pauseAll("review");
  });
  expect(await idsOf(page, "#one")).toEqual(["toast-1"]);
  expect(await idsOf(page, "#two")).toEqual(["toast-1"]);
  await suite.advance(1000);
  expect(await idsOf(page, "#two")).toEqual([]);
  expect(await idsOf(page, "#one")).toEqual(["toast-1"]);
});

test("TOAST-014 (b) a nested viewport's parts and keys do not leak into its ancestor", async () => {
  const page = await mount(MARKUP('id="outer"', MARKUP('id="inner"')));
  await expect(page.locator("#outer")).toHaveAttribute("data-ui-ready", "true");
  await expect(page.locator("#inner")).toHaveAttribute("data-ui-ready", "true");
  await page.evaluate(() => document.getElementById("outer").store.push({ message: "Outer" }));
  expect(await idsOf(page, "#outer")).toEqual(["toast-1"]);
  await expect(page.locator("#outer")).toHaveAttribute("data-ui-ready", "true");
});

test("TOAST-014 (c) disconnecting restores only what the viewport wrote and keeps host attributes", async () => {
  const page = await mount(MARKUP());
  const attributes = await page.evaluate(() => {
    const element = document.querySelector("ui-toast");
    element.setAttribute("data-host", "kept");
    const written = element.hasAttribute("role");
    element.remove();
    return { written, names: [...element.getAttributeNames()].sort() };
  });
  expect(attributes.written).toBe(true);
  // data-ui-ready is the element base's projection, not the viewport's; everything else the viewport wrote is gone.
  expect(attributes.names.filter((name) => name !== "data-ui-ready")).toEqual(["data-host"]);
});

// ----------------------------------------------------------- TOAST-015 reset and order

test("TOAST-015 (a) the same scenario twice on one page returns to the released baseline after each reset", async () => {
  for (let run = 0; run < 2; run++) {
    const page = await mount(MARKUP(), spyInit);
    await pushSpy(page, { message: "Saved", duration: 1000 });
    await page.evaluate(() => document.querySelector("ui-toast").store.dismiss("toast-1"));
    expect(await closesOf(page)).toEqual(["dismiss"]);
    await suite.unmount();
  }
});

test("TOAST-015 (b) the scenarios in reverse order leave no contamination for the next case", async () => {
  const scenarios = [ORDERS[0], ORDERS[4], ORDERS[2]];
  for (const order of [...scenarios].reverse()) {
    const page = await mount(MARKUP(), spyInit);
    await runOrder(page, order);
    expect(await closesOf(page)).toEqual(order.expected);
    await suite.unmount();
  }
});
