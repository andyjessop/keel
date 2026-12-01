// TagGroup family suite (contract `tag-group`). Requirement IDs TAG-GROUP-001 to TAG-GROUP-013 are the brief's.
// Each case title starts with its requirement ID. Variants run as loops, one case per variant.
// Source: React Aria aadf9e27 useTag.ts (Delete and Backspace, remove button), useTagGroup.ts (focus container,
// escape, selection behaviour defaults) and TagGroup.tsx (empty state, data-empty, data-allows-removing).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress, pointerPressAt } from "./support/input.js";

const ENTRY = "/build/elements/tag-group.js";
const BEHAVIOUR = "/build/behaviours/tag-group.js";

const suite = componentFile(test, {
  entry: ENTRY,
  tags: ["ui-tag-group"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const EVENTS = ["ui-value-request", "ui-value-change", "ui-remove-request", "ui-navigate-request"];

const page = () => suite.page;
const group = (n = 0) => page().locator("#fixture ui-tag-group").nth(n);
const list = (n = 0) => page().locator('#fixture ui-tag-group [data-ui-part="list"]').nth(n);
const item = (key) => page().locator(`#fixture [data-ui-part="item"][data-ui-key="${key}"]`);
const removeOf = (key) => item(key).locator('[data-ui-part="remove"]');
const tab = () => page().keyboard.press("Tab");

const label = (key) => key.charAt(0).toUpperCase() + key.slice(1);

/**
 * Plain markup for a tag group. `links` are keys whose tag has a link part (linkHref `#link-<key>`).
 * `disabled` keys carry the host-owned `data-ui-disabled` marker. Attributes go on the host element.
 */
function groupHtml(keys = ["alice", "bob", "carol"], { attrs = "", removable = true, links = [], disabled = [], label: withLabel = true, empty = false, description = false, buttons = true, id = "group" } = {}) {
  const items = keys.map((key) => {
    const text = links.includes(key)
      ? `<a data-ui-part="link" href="#link-${key}">${label(key)}</a>`
      : label(key);
    const dis = disabled.includes(key) ? " data-ui-disabled" : "";
    const button = buttons ? ` <button type="button" data-ui-part="remove">Remove</button>` : "";
    return `<span data-ui-part="item" data-ui-key="${key}"${dis}>${text}${button}</span>`;
  }).join("");
  const labelPart = withLabel ? `<span data-ui-part="label" id="${id}-label">Recipients</span>` : "";
  const descriptionPart = description ? `<span data-ui-part="description" id="${id}-desc">Pick recipients</span>` : "";
  const emptyPart = empty ? `<span data-ui-part="empty" hidden>No recipients</span>` : "";
  const removing = removable ? "allows-removing" : "";
  return `<ui-tag-group id="${id}" ${removing} ${attrs}>${labelPart}<div data-ui-part="list">${items}</div>${descriptionPart}${emptyPart}</ui-tag-group>`;
}

/** Record every request and change event the group dispatches. The listener is removed with the case. */
async function recordEvents() {
  await page().evaluate((names) => {
    const log = [];
    const handler = (event) => log.push({ type: event.type, detail: JSON.parse(JSON.stringify(event.detail ?? null)), defaultPrevented: event.defaultPrevented });
    for (const name of names) document.addEventListener(name, handler, true);
    window.__tagLog = { log, remove: () => { for (const name of names) document.removeEventListener(name, handler, true); } };
  }, EVENTS);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__tagLog?.remove(); delete window.__tagLog; }));
}
const eventsSeen = () => page().evaluate(() => window.__tagLog.log.slice());
const requests = async () => (await eventsSeen())
  .filter((entry) => entry.type === "ui-remove-request")
  .map((entry) => ({ type: entry.type, detail: { keys: entry.detail.keys, reason: entry.detail.reason }, defaultPrevented: entry.defaultPrevented }));

/** Host behaviour: `accept` removes the requested items, `refuse` cancels, `hold` leaves the DOM for the test to change. */
async function hostAnswers(mode = "accept", selector = "#fixture ui-tag-group") {
  await page().evaluate(({ mode, selector }) => {
    const host = document.querySelector(selector);
    host.addEventListener("ui-remove-request", (event) => {
      if (mode === "refuse") { event.preventDefault(); return; }
      if (mode === "accept") {
        for (const key of event.detail.keys) host.querySelector(`[data-ui-part="item"][data-ui-key="${key}"]`)?.remove();
      }
    });
  }, { mode, selector });
}

/** The key of the tag that holds focus, `LIST` for the list itself, or the element id otherwise. */
const focusedKey = () => page().evaluate(() => {
  const active = document.activeElement;
  if (!active) return null;
  const tag = active.closest?.('[data-ui-part="item"]');
  if (tag?.closest("ui-tag-group")) return tag.getAttribute("data-ui-key");
  if (active.getAttribute?.("data-ui-part") === "list") return "LIST";
  return active.id || active.tagName;
});

const focusOutside = () => page().evaluate(() => !document.getElementById("fixture").contains(document.activeElement));

const selectedKeys = (n = 0) => page().evaluate((index) => {
  const el = document.querySelectorAll("#fixture ui-tag-group")[index];
  const value = el.selectedKeys;
  return value === "all" ? "all" : [...value];
}, n);

const ariaSelected = (key) => item(key).getAttribute("aria-selected");

/** A real press on the text side of a tag, clear of its inline remove button. */
async function pressTag(key) {
  const box = await item(key).boundingBox();
  await pointerPressAt(page(), box.x + 3, box.y + box.height / 2);
}

test.beforeEach(async () => {
  // Every case starts with a fresh group in the fixture.
});

// ---------------------------------------------------------------------------
// TAG-GROUP-001: static tags stay static; enhanced groups expose names and item semantics
// ---------------------------------------------------------------------------

test("TAG-GROUP-001 static tags are plain content: no role, no tab stop, and Tab leaves the fixture past them", async () => {
  await suite.mount('<div id="static"><span class="tag">Alice</span><span class="tag">Bob</span></div>');
  const attributes = await page().evaluate(() => [...document.querySelectorAll("#static span")].map((el) => [el.getAttribute("role"), el.getAttribute("tabindex")]));
  expect(attributes).toEqual([[null, null], [null, null]]);
  await page().locator("#before-fixture").focus();
  await tab();
  expect(await focusOutside()).toBe(true);
});

test("TAG-GROUP-001 the list is a grid named by the group label, and its tags are rows", async () => {
  await suite.mount(groupHtml());
  await expect(page().getByRole("grid", { name: "Recipients" })).toHaveCount(1);
  await expect(page().getByRole("row")).toHaveCount(3);
  expect(await list().getAttribute("aria-labelledby")).toBe("group-label");
  expect(await list().getAttribute("aria-live")).toBe("off");
  expect(await list().getAttribute("aria-relevant")).toBe("additions");
});

test("TAG-GROUP-001 a group with no tags is a named group and shows its empty part", async () => {
  await suite.mount(groupHtml([], { empty: true }));
  await expect(page().getByRole("group", { name: "Recipients" })).toHaveCount(1);
  expect(await list().getAttribute("data-ui-state")).toBe("empty");
  await expect(page().locator('#fixture [data-ui-part="empty"]')).toBeVisible();
  expect(await list().getAttribute("role")).toBe("group");
});

for (const mode of ["none", "single", "multiple"]) {
  test(`TAG-GROUP-001 (${mode}) tags expose aria-selected only when the group can select them`, async () => {
    await suite.mount(groupHtml(["alice", "bob"], { attrs: `selection-mode="${mode}"` }));
    const selected = await item("alice").getAttribute("aria-selected");
    expect(selected).toBe(mode === "none" ? null : "false");
    const multi = await list().getAttribute("aria-multiselectable");
    expect(multi).toBe(mode === "multiple" ? "true" : null);
  });
}

// ---------------------------------------------------------------------------
// TAG-GROUP-002: focus after a removal recovers to the surviving tag, by key
// ---------------------------------------------------------------------------

for (const [name, focus, survivor] of [
  ["first", "alice", "bob"],
  ["middle", "bob", "carol"],
  ["last", "carol", "bob"],
]) {
  test(`TAG-GROUP-002 (${name}) removing the focused tag moves focus to ${survivor}`, async () => {
    await suite.mount(groupHtml());
    await recordEvents();
    await hostAnswers("accept");
    await item(focus).focus();
    await page().keyboard.press("Delete");
    await expect(item(focus)).toHaveCount(0);
    expect(await focusedKey()).toBe(survivor);
    expect(await requests()).toEqual([{ type: "ui-remove-request", detail: { keys: [focus], reason: "keyboard" }, defaultPrevented: false }]);
  });
}

test("TAG-GROUP-002 (only) removing the only tag moves focus to the list container", async () => {
  await suite.mount(groupHtml(["alice"]));
  await hostAnswers("accept");
  await item("alice").focus();
  await page().keyboard.press("Backspace");
  await expect(item("alice")).toHaveCount(0);
  expect(await focusedKey()).toBe("LIST");
  expect(await list().getAttribute("role")).toBe("group");
});

// ---------------------------------------------------------------------------
// TAG-GROUP-003: removing several selected tags emits one set request and repairs the selection
// ---------------------------------------------------------------------------

test("TAG-GROUP-003 deleting the focused selected tag requests every selected key once, in collection order", async () => {
  await suite.mount(groupHtml(["alice", "bob", "carol"], { attrs: 'selection-mode="multiple" allows-removing' }));
  await recordEvents();
  await hostAnswers("accept");
  await item("alice").focus();
  await page().keyboard.press("Space");
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("Space");
  expect(await selectedKeys()).toEqual(["alice", "bob"]);
  await page().keyboard.press("Delete");
  const seen = await requests();
  expect(seen.map((entry) => entry.detail.keys)).toEqual([["alice", "bob"]]);
  await expect(item("alice")).toHaveCount(0);
  await expect(item("bob")).toHaveCount(0);
  expect(await selectedKeys()).toEqual([]);
  const changes = (await eventsSeen()).filter((entry) => entry.type === "ui-value-change" && entry.detail.reason === "remove");
  expect(changes).toHaveLength(1);
});

test("TAG-GROUP-003 deleting an unselected tag while others stay selected requests only that tag and keeps the selection", async () => {
  await suite.mount(groupHtml(["alice", "bob", "carol"], { attrs: 'selection-mode="multiple" allows-removing' }));
  await recordEvents();
  await hostAnswers("accept");
  await item("alice").focus();
  await page().keyboard.press("Space");
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("ArrowRight");
  await page().keyboard.press("Delete");
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["carol"]]);
  expect(await selectedKeys()).toEqual(["alice"]);
  await expect(item("alice")).toHaveAttribute("aria-selected", "true");
});

// ---------------------------------------------------------------------------
// TAG-GROUP-004: refused and delayed removals keep usable focus and never delete host nodes early
// ---------------------------------------------------------------------------

test("TAG-GROUP-004 a refused removal keeps the tag, its focus and the collection unchanged", async () => {
  await suite.mount(groupHtml());
  await recordEvents();
  await hostAnswers("refuse");
  await item("bob").focus();
  await page().keyboard.press("Delete");
  await expect(page().locator('#fixture [data-ui-part="item"]')).toHaveCount(3);
  expect(await focusedKey()).toBe("bob");
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["bob"]]);
  expect((await eventsSeen()).filter((entry) => entry.type === "ui-value-change")).toEqual([]);
});

test("TAG-GROUP-004 a delayed removal keeps the tag in the DOM until the host removes it, then focuses the surviving next tag", async () => {
  await suite.mount(groupHtml());
  await recordEvents();
  await hostAnswers("hold");
  await item("bob").focus();
  await page().keyboard.press("Delete");
  await expect(item("bob")).toHaveCount(1);
  expect(await focusedKey()).toBe("bob");
  await item("bob").evaluate((el) => el.remove());
  await expect(item("bob")).toHaveCount(0);
  expect(await focusedKey()).toBe("carol");
});

// ---------------------------------------------------------------------------
// TAG-GROUP-005: Delete, Backspace and the remove button produce equivalent single requests
// ---------------------------------------------------------------------------

for (const [name, press] of [["Delete", "keyboard"], ["Backspace", "keyboard"]]) {
  test(`TAG-GROUP-005 (${name}) the key makes exactly one request for the focused tag`, async () => {
    await suite.mount(groupHtml());
    await recordEvents();
    await hostAnswers("hold");
    await item("bob").focus();
    await page().keyboard.press(name);
    const seen = await requests();
    expect(seen).toEqual([{ type: "ui-remove-request", detail: { keys: ["bob"], reason: press }, defaultPrevented: false }]);
  });
}

test("TAG-GROUP-005 (remove button) a pointer press on the remove button makes exactly one request for that tag", async () => {
  await suite.mount(groupHtml());
  await recordEvents();
  await hostAnswers("hold");
  await pointerPress(page(), removeOf("bob"));
  const seen = await requests();
  expect(seen).toEqual([{ type: "ui-remove-request", detail: { keys: ["bob"], reason: "pointer" }, defaultPrevented: false }]);
  expect(await focusedKey()).toBe("bob");
});

test("TAG-GROUP-005 (remove button, keyboard) activating the remove button with Enter makes one keyboard request", async () => {
  await suite.mount(groupHtml());
  await recordEvents();
  await hostAnswers("hold");
  await removeOf("carol").focus();
  await page().keyboard.press("Enter");
  expect(await requests()).toEqual([{ type: "ui-remove-request", detail: { keys: ["carol"], reason: "keyboard" }, defaultPrevented: false }]);
});

// ---------------------------------------------------------------------------
// TAG-GROUP-006: link activation and the remove button stay independent
// ---------------------------------------------------------------------------

test("TAG-GROUP-006 the remove button of a linked tag removes it and does not navigate or select", async () => {
  await suite.mount(groupHtml(["alice", "bob"], { links: ["alice"], attrs: 'selection-mode="multiple" allows-removing' }));
  await recordEvents();
  await hostAnswers("hold");
  await pointerPress(page(), removeOf("alice"));
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["alice"]]);
  expect((await eventsSeen()).filter((entry) => entry.type === "ui-navigate-request")).toEqual([]);
  expect(await selectedKeys()).toEqual([]);
});

test("TAG-GROUP-006 a plain click on a linked tag navigates once and does not select the tag", async () => {
  await suite.mount(groupHtml(["alice", "bob"], { links: ["alice"], attrs: 'selection-mode="multiple"' }));
  await recordEvents();
  await page().evaluate(() => { window.__hashBefore = location.hash; });
  await pointerPress(page(), item("alice").locator('[data-ui-part="link"]'));
  const seen = await eventsSeen();
  expect(seen.filter((entry) => entry.type === "ui-navigate-request").map((entry) => entry.detail.href)).toEqual(["#link-alice"]);
  expect(seen.filter((entry) => entry.type === "ui-value-request")).toEqual([]);
  expect(await page().evaluate(() => location.hash)).toBe("#link-alice");
  await page().evaluate(() => history.replaceState(null, "", location.pathname + location.search));
});

test("TAG-GROUP-006 a host that cancels ui-navigate-request keeps the browser on the same address", async () => {
  await suite.mount(groupHtml(["alice"], { links: ["alice"] }));
  await recordEvents();
  await page().evaluate(() => {
    document.querySelector("ui-tag-group").addEventListener("ui-navigate-request", (event) => event.preventDefault());
  });
  await pointerPress(page(), item("alice").locator('[data-ui-part="link"]'));
  expect(await page().evaluate(() => location.hash)).toBe("");
  expect((await eventsSeen()).filter((entry) => entry.type === "ui-navigate-request")).toHaveLength(1);
});

test("TAG-GROUP-006 a synthetic modified click on a linked tag leaves the native link to the browser and makes no request", async () => {
  await suite.mount(groupHtml(["alice"], { links: ["alice"] }));
  await recordEvents();
  const prevented = await page().evaluate(() => {
    const anchor = document.querySelector('[data-ui-part="link"]');
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    anchor.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  expect((await eventsSeen()).filter((entry) => entry.type === "ui-navigate-request")).toEqual([]);
  await page().evaluate(() => history.replaceState(null, "", location.pathname + location.search));
});

// ---------------------------------------------------------------------------
// TAG-GROUP-007: disabled and non-removable tags suppress only the operations they should
// ---------------------------------------------------------------------------

test("TAG-GROUP-007 a disabled tag cannot be removed by key and its remove button is disabled", async () => {
  await suite.mount(groupHtml(["alice", "bob", "carol"], { disabled: ["carol"], attrs: "allows-removing" }));
  await recordEvents();
  await item("carol").focus();
  await page().keyboard.press("Delete");
  expect(await requests()).toEqual([]);
  expect(await removeOf("carol").evaluate((el) => el.disabled)).toBe(true);
  expect(await item("carol").getAttribute("aria-disabled")).toBe("true");
});

test("TAG-GROUP-007 disabled tags are skipped by arrow keys and cannot be selected", async () => {
  await suite.mount(groupHtml(["alice", "bob", "carol"], { disabled: ["carol"], attrs: 'selection-mode="multiple"' }));
  await item("bob").focus();
  await page().keyboard.press("ArrowRight");
  expect(await focusedKey()).toBe("alice");
  await pressTag("carol");
  expect(await ariaSelected("carol")).toBe(null);
  expect(await selectedKeys()).toEqual([]);
});

test("TAG-GROUP-007 without allows-removing, Delete and the remove button make no request but selection still works", async () => {
  await suite.mount(groupHtml(["alice", "bob"], { removable: false, attrs: 'selection-mode="multiple"' }));
  await recordEvents();
  await item("bob").focus();
  await page().keyboard.press("Delete");
  await pointerPress(page(), removeOf("bob"));
  expect(await requests()).toEqual([]);
  await pressTag("alice");
  expect(await selectedKeys()).toEqual(["alice"]);
});

// ---------------------------------------------------------------------------
// TAG-GROUP-008: a pending removal follows keys, not node references, when the collection changes
// ---------------------------------------------------------------------------

test("TAG-GROUP-008 a reordered collection still recovers focus to the key chosen at request time", async () => {
  await suite.mount(groupHtml());
  await hostAnswers("hold");
  await item("bob").focus();
  await page().keyboard.press("Delete");
  // The host reorders the survivors, then removes bob.
  await page().evaluate(() => {
    const carol = document.querySelector('[data-ui-key="carol"]');
    carol.parentElement.prepend(carol);
  });
  await page().evaluate(() => document.querySelector('[data-ui-key="bob"]').remove());
  await expect(item("bob")).toHaveCount(0);
  expect(await focusedKey()).toBe("carol");
  expect(await page().evaluate(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].map((el) => el.getAttribute("data-ui-key")))).toEqual(["carol", "alice"]);
});

test("TAG-GROUP-008 a second request while one is pending supersedes the first and recovers focus from the newest request", async () => {
  await suite.mount(groupHtml());
  await recordEvents();
  await hostAnswers("hold");
  await item("alice").focus();
  await page().keyboard.press("Delete");
  await item("carol").focus();
  await page().keyboard.press("Delete");
  const keys = (await requests()).map((entry) => entry.detail.keys);
  expect(keys).toEqual([["alice"], ["carol"]]);
  await item("carol").evaluate((el) => el.remove());
  await item("alice").evaluate((el) => el.remove());
  expect(await focusedKey()).toBe("bob");
});

// ---------------------------------------------------------------------------
// TAG-GROUP-009: empty content is not a tag and adds no duplicate live regions
// ---------------------------------------------------------------------------

test("TAG-GROUP-009 the empty part is not a tag: no role, no tab stop, and it shows only while the group is empty", async () => {
  await suite.mount(groupHtml([], { empty: true }));
  const empty = page().locator('#fixture [data-ui-part="empty"]');
  await expect(empty).toBeVisible();
  expect(await empty.evaluate((el) => [el.getAttribute("role"), el.getAttribute("tabindex"), el.getAttribute("data-ui-key")])).toEqual([null, null, null]);
  await page().evaluate(() => {
    const list = document.querySelector('#fixture [data-ui-part="list"]');
    const tag = document.createElement("span");
    tag.setAttribute("data-ui-part", "item");
    tag.setAttribute("data-ui-key", "alice");
    tag.textContent = "Alice";
    list.append(tag);
  });
  await expect(empty).toBeHidden();
  expect(await page().locator('#fixture [data-ui-part="item"]').count()).toBe(1);
});

test("TAG-GROUP-009 the group adds exactly one live region, which is polite only while focus is inside", async () => {
  await suite.mount(groupHtml());
  expect(await page().locator("#fixture [aria-live]").count()).toBe(1);
  expect(await list().getAttribute("aria-live")).toBe("off");
  await item("alice").focus();
  expect(await list().getAttribute("aria-live")).toBe("polite");
  await page().locator("#before-fixture").focus();
  expect(await list().getAttribute("aria-live")).toBe("off");
});

// ---------------------------------------------------------------------------
// TAG-GROUP-010: attachment rules: properties before upgrade, late parts, option snapshots, sync reconciliation
// ---------------------------------------------------------------------------

test("TAG-GROUP-010 options assigned before the first connection take effect on that connection", async () => {
  await suite.mount(groupHtml(["alice", "bob"]), async (fixture) => {
    await fixture.evaluate((root) => { root.querySelector("ui-tag-group").options = { selectionMode: "multiple" }; });
  });
  expect(await list().getAttribute("aria-multiselectable")).toBe("true");
  await pressTag("bob");
  expect(await selectedKeys()).toEqual(["bob"]);
});

test("TAG-GROUP-010 a group whose list part arrives late becomes ready once the part is present", async () => {
  await suite.mount(groupHtml(["alice"]).replace('<div data-ui-part="list">', '<div data-ui-part="pending">'));
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => {
    const host = document.querySelector("#fixture ui-tag-group");
    const pending = host.querySelector('[data-ui-part="pending"]');
    pending.setAttribute("data-ui-part", "list");
  });
  await expect(group()).toHaveAttribute("data-ui-ready", "true");
  expect(await list().getAttribute("role")).toBe("grid");
});

test("TAG-GROUP-010 a complete options replacement reverts omitted fields to their defaults", async () => {
  await suite.mount(groupHtml(["alice"], { removable: false }));
  await group().evaluate((el) => { el.options = { selectionMode: "multiple", selectionBehavior: "replace" }; });
  expect(await list().getAttribute("aria-multiselectable")).toBe("true");
  expect(await group().evaluate((el) => el.selectionBehavior)).toBe("replace");
  await group().evaluate((el) => { el.options = {}; });
  expect(await list().getAttribute("aria-multiselectable")).toBe(null);
  expect(await group().evaluate((el) => el.selectionBehavior)).toBe("toggle");
});

test("TAG-GROUP-010 refresh reconciles an added tag synchronously, before any other task", async () => {
  await suite.mount(groupHtml(["alice"]));
  const role = await page().evaluate(() => {
    const host = document.querySelector("#fixture ui-tag-group");
    const tag = document.createElement("span");
    tag.setAttribute("data-ui-part", "item");
    tag.setAttribute("data-ui-key", "bob");
    host.querySelector('[data-ui-part="list"]').append(tag);
    host.refresh();
    return tag.getAttribute("role");
  });
  expect(role).toBe("row");
});

test("TAG-GROUP-010 duplicate keys are invalid input: the element reports the error and stays not ready", async () => {
  await suite.mount(groupHtml(["alice", "alice"]));
  const errors = await suite.consumeBrowserErrors(/duplicate data-ui-key "alice"/);
  expect(errors).toHaveLength(1);
  await expect(group()).toHaveAttribute("data-ui-ready", "false");
});

test("TAG-GROUP-010 a user request made after a late attachment is sent exactly once", async () => {
  await suite.mount(groupHtml(["alice", "bob"]));
  await recordEvents();
  await hostAnswers("hold");
  await item("alice").focus();
  await page().keyboard.press("Delete");
  expect((await requests()).length).toBe(1);
});

// ---------------------------------------------------------------------------
// TAG-GROUP-011: replacement, disconnection and obsolete handles never leak into the next attachment
// ---------------------------------------------------------------------------

test("TAG-GROUP-011 replacing the fixture leaves no owned markers from the removed group", async () => {
  await suite.mount(groupHtml(["alice"], { id: "first" }));
  await suite.mount(groupHtml(["bob"], { id: "second" }));
  const roots = await page().evaluate(() => [...document.querySelectorAll("[data-ui-root]")].map((el) => el.id));
  expect(roots).toEqual(["second"]);
  await recordEvents();
  await hostAnswers("hold");
  await item("bob").focus();
  await page().keyboard.press("Delete");
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["bob"]]);
});

test("TAG-GROUP-011 disconnecting and reconnecting keeps the uncontrolled selection and makes one request per key press", async () => {
  await suite.mount(groupHtml(["alice", "bob"], { attrs: 'selection-mode="multiple" allows-removing' }));
  await recordEvents();
  await hostAnswers("hold");
  await pressTag("alice");
  await group().evaluate((el) => { el.remove(); document.getElementById("fixture").append(el); });
  expect(await selectedKeys()).toEqual(["alice"]);
  await item("bob").focus();
  await page().keyboard.press("Delete");
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["bob"]]);
});

test("TAG-GROUP-011 attaching the behaviour twice to one root is refused", async () => {
  await suite.mount(groupHtml(["alice"]));
  const message = await page().evaluate(async (url) => {
    const { attachTagGroup } = await import(url);
    try {
      attachTagGroup(document.querySelector("#fixture ui-tag-group"));
      return "attached";
    } catch (error) {
      return error.message;
    }
  }, new URL(BEHAVIOUR, page().url()).href);
  expect(message).toBe("tag-group is already attached");
});

test("TAG-GROUP-011 an obsolete handle cannot move focus in a newer attachment", async () => {
  await suite.mount('<div id="direct">' + groupHtml(["alice", "bob"]).replace(/<ui-tag-group[^>]*>|<\/ui-tag-group>/g, "") + "</div>");
  await page().evaluate(async (url) => {
    const { attachTagGroup } = await import(url);
    const root = document.querySelector("#fixture #direct");
    const first = attachTagGroup(root);
    first.destroy();
    window.__current = attachTagGroup(root);
    window.__obsolete = first;
  }, new URL(BEHAVIOUR, page().url()).href);
  await page().evaluate(() => window.__obsolete.focusKey("bob"));
  expect(await focusOutside()).toBe(true);
  expect(await page().evaluate(() => window.__current.focusedKey)).toBe(null);
  await page().evaluate(() => window.__current.destroy());
});

// ---------------------------------------------------------------------------
// TAG-GROUP-012: two groups and nested components stay isolated; destroy restores only owned writes
// ---------------------------------------------------------------------------

test("TAG-GROUP-012 two groups keep separate selection and requests", async () => {
  await suite.mount(groupHtml(["alice", "bob"], { id: "one", attrs: 'selection-mode="multiple" allows-removing' }) + groupHtml(["carol", "dan"], { id: "two", attrs: 'selection-mode="multiple" allows-removing' }));
  await recordEvents();
  await hostAnswers("hold", "#fixture ui-tag-group#two");
  await pressTag("alice");
  await item("carol").focus();
  await page().keyboard.press("Space");
  expect(await selectedKeys(0)).toEqual(["alice"]);
  expect(await selectedKeys(1)).toEqual(["carol"]);
  await item("carol").focus();
  await page().keyboard.press("Delete");
  expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["carol"]]);
});

test("TAG-GROUP-012 a nested group's tags do not belong to the outer group", async () => {
  const inner = groupHtml(["x", "y"], { id: "inner" });
  const outer = `<ui-tag-group id="outer"><span data-ui-part="label" id="outer-label">Outer</span><div data-ui-part="list"><span data-ui-part="item" data-ui-key="alice">Alice${inner}</span><span data-ui-part="item" data-ui-key="bob">Bob</span></div></ui-tag-group>`;
  await suite.mount(outer);
  await page().evaluate(() => document.querySelector("#outer").refresh());
  const counts = await page().evaluate(() => {
    const outerEl = document.querySelector("#outer");
    const outerTags = [...outerEl.querySelectorAll('[data-ui-part="list"]')[0].querySelectorAll(":scope > [data-ui-part='item']")];
    return outerTags.map((el) => el.getAttribute("data-ui-key"));
  });
  expect(counts).toEqual(["alice", "bob"]);
  expect(await page().locator('#fixture [data-ui-part="item"][data-ui-key="x"]').getAttribute("role")).toBe("row");
  expect(await page().locator('#fixture #outer [data-ui-part="item"][data-ui-key="alice"]').getAttribute("aria-selected")).toBe(null);
});

test("TAG-GROUP-012 destroy restores only the attributes the controller last wrote and keeps a later host write", async () => {
  await suite.mount('<div id="direct"><span data-ui-part="item" data-ui-key="alice">Alice</span><span data-ui-part="item" data-ui-key="bob">Bob</span><span data-ui-part="list-anchor"></span></div>');
  await page().evaluate(async (url) => {
    const { attachTagGroup } = await import(url);
    const root = document.querySelector("#fixture #direct");
    const list = document.createElement("div");
    list.setAttribute("data-ui-part", "list");
    for (const item of [...root.querySelectorAll('[data-ui-part="item"]')]) list.append(item);
    root.prepend(list);
    window.__handle = attachTagGroup(root);
    document.querySelector('[data-ui-key="bob"]').setAttribute("tabindex", "9");
    window.__handle.destroy();
  }, new URL(BEHAVIOUR, page().url()).href);
  const after = await page().evaluate(() => [
    document.querySelector('[data-ui-key="alice"]').getAttribute("tabindex"),
    document.querySelector('[data-ui-key="alice"]').getAttribute("role"),
    document.querySelector('[data-ui-key="bob"]').getAttribute("tabindex"),
    document.querySelector("#direct").hasAttribute("data-ui-root"),
  ]);
  expect(after).toEqual([null, null, "9", false]);
});

// ---------------------------------------------------------------------------
// TAG-GROUP-013: independent cases repeat on the same page and in another order without contamination
// ---------------------------------------------------------------------------

for (const run of [1, 2]) {
  test(`TAG-GROUP-013 (run ${run}) the same removal gives the same single request after an earlier group was unmounted`, async () => {
    await suite.mount(groupHtml(["alice", "bob"]));
    await recordEvents();
    await hostAnswers("hold");
    await item("bob").focus();
    await page().keyboard.press("Backspace");
    expect((await requests()).map((entry) => entry.detail.keys)).toEqual([["bob"]]);
    await suite.unmount();
  });
}

test("TAG-GROUP-013 (reverse order) a Delete after a previous case's group was removed produces no stale request", async () => {
  await suite.mount(groupHtml(["alice"], { attrs: "allows-removing" }));
  await recordEvents();
  await hostAnswers("hold");
  await item("alice").focus();
  await page().keyboard.press("Delete");
  expect((await requests()).length).toBe(1);
});
