// Modal family: ui-dialog, attachDialog and the native modal <dialog> they
// enhance. Requirement IDs and cases follow
// docs/implementation/contracts/modal.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";
import { pointerPress as deliveredPress, pointerPressAt as deliveredPressAt } from "./support/input.js";

// The shared helpers with a larger repeat budget: some presses follow a mount under heavy machine load.
const pointerPress = (page, locator, options = {}) => deliveredPress(page, locator, { attempts: 8, ...options });
const pointerPressAt = (page, x, y, options = {}) => deliveredPressAt(page, x, y, { attempts: 8, ...options });

const suite = componentFile(test, {
  entry: "/build/elements/dialog.js",
  tags: ["ui-dialog"],
  controlledClock: true,
  // The suite's default context prefers reduced motion; presence cases need the opposite.
  contextOptions: { reducedMotion: "no-preference" },
  // The only inline style the family causes: the shared scroll prevention on the root element.
  styleOwnership: [{ selector: "html", properties: ["overflow-x", "overflow-y", "padding-right"] }],
  verifyReleased: expectReleased,
});

const BEHAVIOUR = "/build/behaviours/dialog.js";
const page = () => suite.page;

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/** The standard fixture (STD): trigger, named dialog with every optional part, and an outside input. */
function std({ host = "", dialog = "", id = "", before = "", inside = "", trigger = true, outside = true } = {}) {
  const suffix = id ? `-${id}` : "";
  return `${before}<ui-dialog id="host${suffix}" ${host}>
${trigger ? `<button type="button" id="trigger${suffix}" data-ui-part="trigger">Open</button>` : ""}
<dialog data-ui-part="dialog" id="dlg${suffix}" aria-labelledby="title${suffix}" ${dialog}>
<h2 id="title${suffix}">Title</h2>
<button type="button" id="close${suffix}" data-ui-part="close">Close</button>
<div data-ui-part="content"><input id="field${suffix}" type="text" aria-label="Name"><button id="action${suffix}" type="button">Action</button></div>
<div data-ui-part="footer"><button id="cancel${suffix}" type="button">Cancel</button><button id="confirm${suffix}" type="button">Confirm</button></div>
${inside}
</dialog>
</ui-dialog>${outside ? '<input id="outside-input" type="text" aria-label="Outside input"><button id="outside-a" type="button">Outside</button>' : ""}`;
}

/** A bare element dialog with only the required part. */
const bare = (dialog = "", inside = "<p>content</p>") => `<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg" aria-label="Bare" ${dialog}>${inside}</dialog></ui-dialog>`;

/** A native dialog with no element, for direct attachment cases. */
const direct = ({ attrs = "", inside = "", trigger = true } = {}) =>
  `${trigger ? '<button type="button" id="trigger">Open</button>' : ""}<dialog id="dlg" aria-label="Direct" ${attrs}><button type="button" id="close" data-ui-part="close">Close</button><div data-ui-part="content"><input id="field" type="text" aria-label="Name"></div>${inside}</dialog><input id="outside-input" type="text" aria-label="Outside input">`;

/** Record every request, change, cancel and close of every dialog in the fixture. Attach to elements inside it. */
async function arm(fixture) {
  await fixture.evaluate((root) => {
    const log = [];
    window.__log = log;
    for (const host of root.querySelectorAll("ui-dialog")) {
      for (const name of ["ui-open-request", "ui-open-change"]) {
        host.addEventListener(name, (event) => {
          if (event.target !== host) return;
          const d = event.detail;
          log.push({
            n: name,
            host: host.id,
            value: d.value,
            reason: d.reason,
            open: d.open,
            original: d.originalEvent?.type,
            cancelable: event.cancelable,
            bubbles: event.bubbles,
            composed: event.composed,
          });
        });
      }
    }
    for (const dialog of root.querySelectorAll("dialog")) {
      for (const name of ["cancel", "close"]) {
        dialog.addEventListener(name, (event) => log.push({ n: name, dialog: dialog.id, cancelable: event.cancelable }));
      }
    }
  });
}

/** Mount `html` with the recorder armed and an optional `initialise(fixture)` for options. */
async function mount(html, initialise) {
  await suite.mount(html, async (fixture, p) => {
    await arm(fixture);
    if (initialise) await initialise(fixture, p);
  });
}
const log = () => page().evaluate(() => window.__log.slice());
const names = async (...kinds) => (await log()).filter((entry) => !kinds.length || kinds.includes(entry.n)).map((entry) => entry.n);
const requests = async () => (await log()).filter((e) => e.n === "ui-open-request").map((e) => [e.value, e.reason]);
const changes = async () => (await log()).filter((e) => e.n === "ui-open-change").map((e) => e.open);
const clearLog = () => page().evaluate(() => window.__log.splice(0));

/** Visibility and focus of the dialog `#dlg` (or the given id). */
const state = (id = "dlg") =>
  page().evaluate((id) => {
    const d = document.getElementById(id);
    const a = document.activeElement;
    return {
      open: d.open,
      modal: d.matches(":modal"),
      token: d.getAttribute("data-ui-state"),
      active: a?.id || a?.localName,
      inside: !!a && d.contains(a),
    };
  }, id);
const activeId = () => page().evaluate(() => document.activeElement?.id || document.activeElement?.localName);

/** Set `.options` on an element by running `body` in the page (it may build functions and promises). */
const setOptions = (selector, body) =>
  page().evaluate(
    ({ selector, body }) => {
      const element = document.querySelector(selector);
      element.options = new Function("element", `return (${body})`)(element);
    },
    { selector, body },
  );
/** Mount-time options through the initialise callback (before first connection). */
const optionsOn = (selector, body) => (fixture) =>
  fixture.evaluate(
    (root, { selector, body }) => {
      const element = root.querySelector(selector);
      element.options = new Function("element", `return (${body})`)(element);
    },
    { selector, body },
  );
const host = () => page().locator("ui-dialog").first();
const show = (selector = "ui-dialog", invoker) =>
  page().evaluate(([selector, invoker]) => document.querySelector(selector).show(invoker ? document.querySelector(invoker) : undefined), [selector, invoker]);
const hide = (selector = "ui-dialog") => page().evaluate((selector) => document.querySelector(selector).hide(), selector);
const press = (key) => page().keyboard.press(key);

/** Centre of an element's box, in viewport coordinates. */
const centre = async (selector) => {
  const box = await page().locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const box = (selector) => page().locator(selector).boundingBox();
/** A point on the backdrop, outside every dialog box. */
const BACKDROP = { x: 6, y: 6 };

/** Install a deferred promise factory the case can reach as window.__d(name). */
async function deferreds() {
  await page().evaluate(() => {
    const table = {};
    window.__deferreds = table;
    window.__d = (name) => {
      let resolve;
      let reject;
      const promise = new Promise((a, b) => {
        resolve = a;
        reject = b;
      });
      const entry = { promise, resolve, reject };
      table[name] = entry;
      return entry;
    };
  });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__d; delete window.__deferreds; }).catch(() => undefined));
}
const resolveDeferred = (name) => page().evaluate((name) => window.__deferreds[name].resolve(), name);

/** Mouse press and release helper: down at `from`, move, up at `to`. */
async function drag(from, to) {
  // A split gesture: delivery of the press is checked, then the pointer moves and is released.
  await pointerPressAt(page(), from.x, from.y, { release: false });
  await page().mouse.move(to.x, to.y);
  await page().mouse.up();
}

/** A right-button press and release at a point, repeated only while the page saw no pointerdown. */
async function rightPressAt(x, y) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await page().evaluate(() => {
      window.__rightDown = false;
      window.__rightListener = () => { window.__rightDown = true; };
      document.addEventListener("pointerdown", window.__rightListener, true);
    });
    await page().mouse.move(x, y);
    await page().mouse.down({ button: "right" });
    const seen = await expect.poll(() => page().evaluate(() => window.__rightDown), { timeout: 700 }).toBe(true).then(() => true, () => false);
    await page().evaluate(() => { document.removeEventListener("pointerdown", window.__rightListener); delete window.__rightListener; delete window.__rightDown; });
    await page().mouse.up({ button: "right" });
    if (seen) return;
  }
  throw new Error("No right-button pointerdown reached the page");
}

// ---------------------------------------------------------------------------
// MODAL-001
// ---------------------------------------------------------------------------

test("MODAL-001 a closed dialog reports no visibility and sends nothing", async () => {
  await mount(std());
  const s = await state();
  expect(s).toMatchObject({ open: false, modal: false, token: null });
  expect(await page().locator("#trigger").getAttribute("aria-expanded")).toBe("false");
  expect(await page().locator("#trigger").getAttribute("aria-controls")).toBe("dlg");
  expect(await log()).toEqual([]);
});

test("MODAL-001 default-open attribute opens the dialog once at attachment", async () => {
  await mount(std({ host: "default-open" }));
  expect(await state()).toMatchObject({ open: true, modal: true, token: "open", inside: true });
  expect(await page().locator("#trigger").getAttribute("aria-expanded")).toBe("true");
  expect(await changes()).toEqual([true]);
  expect(await requests()).toEqual([]);
});

test("MODAL-001 an explicit defaultOpen option takes precedence over the attribute (false)", async () => {
  await mount(std({ host: "default-open" }), optionsOn("ui-dialog", "{defaultOpen: false}"));
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([]);
});

test("MODAL-001 an explicit defaultOpen option takes precedence over the attribute (true)", async () => {
  await mount(std(), optionsOn("ui-dialog", "{defaultOpen: true}"));
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([true]);
});

test("MODAL-001 show and hide open and close the native modal with one change each", async () => {
  await mount(std());
  await show();
  expect(await state()).toMatchObject({ open: true, modal: true, token: "open" });
  expect(await page().locator("#trigger").getAttribute("aria-expanded")).toBe("true");
  expect(await changes()).toEqual([true]);
  expect(await requests()).toEqual([]);
  await hide();
  expect(await state()).toMatchObject({ open: false, modal: false, token: null });
  expect(await changes()).toEqual([true, false]);
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-001 show when open is ignored", async () => {
  await mount(std());
  await show();
  await show();
  expect(await changes()).toEqual([true]);
  expect((await state()).open).toBe(true);
});

test("MODAL-001 hide when closed is ignored", async () => {
  await mount(std());
  await hide();
  expect(await changes()).toEqual([]);
  expect((await state()).open).toBe(false);
});

test("MODAL-001 direct attachment reports actual visibility through onOpenChange and the open readout", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const seen = [];
    const handle = attachDialog(dialog, { onOpenChange: (open) => seen.push(open) });
    const trail = [handle.open];
    handle.show();
    trail.push(handle.open);
    handle.update({ onOpenChange: (open) => seen.push(open) });
    handle.refresh();
    handle.hide();
    trail.push(handle.open);
    handle.destroy();
    return { seen, trail };
  }, BEHAVIOUR);
  expect(result).toEqual({ seen: [true, false], trail: [false, true, false] });
});

test("MODAL-001 an accepted trigger press requests once and opens once", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  expect(await names("ui-open-request", "ui-open-change")).toEqual(["ui-open-request", "ui-open-change"]);
  expect(await requests()).toEqual([[true, "trigger"]]);
  expect(await changes()).toEqual([true]);
  expect((await state()).modal).toBe(true);
});

test("MODAL-001 an open dialog is modal through the browser with no controller focus trap", async () => {
  await mount(std());
  await show();
  const point = await page().evaluate(() => {
    const b = document.getElementById("outside-a").getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return hit?.id || hit?.localName;
  });
  expect(point).toBe("dlg");
  await page().locator("#field").focus();
  for (let i = 0; i < 4; i++) {
    await press("Tab");
    expect(await activeId()).not.toBe("outside-input");
  }
  expect((await state()).modal).toBe(true);
});

// ---------------------------------------------------------------------------
// MODAL-002 names, descriptions, roles
// ---------------------------------------------------------------------------

test("MODAL-002 a dialog is named by its labelling heading and absent from the tree while closed", async () => {
  await mount(std());
  await expect(page().getByRole("dialog", { name: "Title" })).toHaveCount(0);
  await show();
  await expect(page().getByRole("dialog", { name: "Title" })).toHaveCount(1);
  const attrs = await page().evaluate(() => {
    const d = document.getElementById("dlg");
    return [d.getAttribute("role"), d.getAttribute("aria-modal"), d.getAttribute("aria-label")];
  });
  expect(attrs).toEqual([null, null, null]);
});

test("MODAL-002 a dialog can be named with aria-label", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" aria-label="Edit profile"><input type="text" aria-label="Name"></dialog></ui-dialog>`);
  await show();
  await expect(page().getByRole("dialog", { name: "Edit profile" })).toHaveCount(1);
});

test("MODAL-002 a dialog description is exposed", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" aria-label="Edit" aria-describedby="desc"><p id="desc">Changes are saved at once.</p><input type="text" aria-label="Name"></dialog></ui-dialog>`);
  await show();
  await expect(page().getByRole("dialog", { name: "Edit", description: "Changes are saved at once." })).toHaveCount(1);
});

test("MODAL-002 an alertdialog is exposed with its name and description and its role stays host-owned", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" role="alertdialog" aria-label="Delete" aria-describedby="desc"><p id="desc">This cannot be undone.</p><button type="button">Cancel</button></dialog></ui-dialog>`);
  await show();
  await expect(page().getByRole("alertdialog", { name: "Delete", description: "This cannot be undone." })).toHaveCount(1);
  await expect(page().getByRole("dialog")).toHaveCount(0);
  await setOptions("ui-dialog", "{backdropDismiss: true}");
  await hide();
  expect(await page().locator("#dlg").getAttribute("role")).toBe("alertdialog");
  await page().evaluate(() => document.querySelector("ui-dialog").remove());
});

test("MODAL-002 a focusable heading takes focus for long content", async () => {
  await mount(
    `<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-labelledby="h"><h2 id="h" tabindex="-1">Terms</h2><div data-ui-part="content"><canvas id="tall" width="40" height="2000"></canvas></div><div data-ui-part="footer"><button id="accept" type="button">Accept</button></div></dialog></ui-dialog>`,
    optionsOn("ui-dialog", "{initialFocus: () => element.querySelector('#h')}"),
  );
  await show();
  expect(await activeId()).toBe("h");
  expect(await page().locator("#dlg").evaluate((d) => d.scrollTop)).toBe(0);
  await expect(page().getByRole("dialog", { name: "Terms" })).toHaveCount(1);
  await hide();
});

test("MODAL-002 long content with a default focus target opens without losing the name", async () => {
  await mount(
    `<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-labelledby="h"><h2 id="h">Terms</h2><div data-ui-part="content"><canvas width="40" height="2000"></canvas><input id="late" type="text" aria-label="Late"></div></dialog></ui-dialog>`,
  );
  await show();
  expect(await activeId()).toBe("late");
  await expect(page().getByRole("dialog", { name: "Terms" })).toHaveCount(1);
  await hide();
});

test("MODAL-002 an unnamed dialog still works and the controller invents no name", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><p>No name</p><button type="button">Ok</button></dialog></ui-dialog>`);
  await show();
  expect((await state()).open).toBe(true);
  const attrs = await page().locator("#dlg").evaluate((d) => [d.getAttribute("aria-label"), d.getAttribute("aria-labelledby"), d.getAttribute("aria-describedby")]);
  expect(attrs).toEqual([null, null, null]);
  await hide();
  expect((await state()).open).toBe(false);
});

// ---------------------------------------------------------------------------
// MODAL-003 initial focus and restoration
// ---------------------------------------------------------------------------

test("MODAL-003 an explicit initialFocus element wins", async () => {
  await mount(std(), optionsOn("ui-dialog", "{initialFocus: element.querySelector('#confirm')}"));
  await show();
  expect(await activeId()).toBe("confirm");
  await hide();
});

test("MODAL-003 an initialFocus function is evaluated on every open", async () => {
  await mount(std(), optionsOn("ui-dialog", "{initialFocus: (() => { let n = 0; return () => element.querySelector('#' + ['cancel', 'confirm'][n++ % 2]); })()}"));
  await show();
  expect(await activeId()).toBe("cancel");
  await hide();
  await show();
  expect(await activeId()).toBe("confirm");
  await hide();
});

test("MODAL-003 the first enabled content field is the default focus target", async () => {
  await mount(
    `<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="A"><button type="button" data-ui-part="close" id="close">x</button><div data-ui-part="content"><input id="off" type="text" disabled aria-label="Off"><input type="hidden" name="h"><a id="link" href="#x">Link</a><input id="on" type="text" aria-label="On"></div><div data-ui-part="footer"><button id="foot" type="button">Foot</button></div></dialog></ui-dialog>`,
  );
  await show();
  expect(await activeId()).toBe("on");
  await hide();
});

test("MODAL-003 content focusables are used when there is no field", async () => {
  await mount(
    `<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="A"><div data-ui-part="content"><a id="link" href="#x">Link</a><button id="btn" type="button">Button</button></div><div data-ui-part="footer"><button id="foot" type="button">Foot</button></div></dialog></ui-dialog>`,
  );
  await show();
  expect(await activeId()).toBe("link");
  await hide();
});

test("MODAL-003 the footer is used when content has nothing focusable", async () => {
  await mount(
    `<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="A"><button type="button" data-ui-part="close" id="close">x</button><div data-ui-part="content"><p>Only text</p></div><div data-ui-part="footer"><button id="cancel" type="button">Cancel</button><button id="confirm" type="button">Confirm</button></div></dialog></ui-dialog>`,
  );
  await show();
  expect(await activeId()).toBe("cancel");
  await hide();
});

for (const region of ["content", "footer"]) {
  test(`MODAL-003 legacy ui-dialog-${region} class marks the ${region} region`, async () => {
    const content = region === "content" ? '<div class="ui-dialog-content"><input id="target" type="text" aria-label="T"></div>' : '<div class="ui-dialog-content"><p>text</p></div>';
    const footer = region === "footer" ? '<div class="ui-dialog-footer"><button id="target" type="button">T</button></div>' : "";
    await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="A"><button type="button" data-ui-part="close" id="close">x</button>${content}${footer}</dialog></ui-dialog>`);
    await show();
    expect(await activeId()).toBe("target");
    await hide();
  });
}

test("MODAL-003 with no candidate the platform's own focus is kept", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="A"><button type="button" data-ui-part="close" id="close">x</button><p>Text</p></dialog></ui-dialog>`);
  await show();
  expect(await activeId()).toBe("close");
  await hide();
});

test("MODAL-003 a heading can be the explicit initial focus", async () => {
  await mount(std({ inside: '<h3 id="h3" tabindex="-1">Heading</h3>' }), optionsOn("ui-dialog", "{initialFocus: element.querySelector('#h3')}"));
  await show();
  expect(await activeId()).toBe("h3");
  await hide();
});

test("MODAL-003 keyboard opening and Escape restore focus to the trigger", async () => {
  await mount(std());
  await page().locator("#trigger").focus();
  await press("Enter");
  expect((await state()).open).toBe(true);
  await press("Escape");
  expect((await state()).open).toBe(false);
  expect(await activeId()).toBe("trigger");
});

test("MODAL-003 pointer opening restores focus to the trigger even where the click did not focus it", async () => {
  // WebKit does not focus a button on a mouse click (D-017): the trigger part is the invoker, so
  // every engine ends on the trigger.
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(false);
  expect(await activeId()).toBe("trigger");
});

test("MODAL-003 show(invoker) restores focus to the explicit invoker", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#outside-a"));
  await show("ui-dialog", "#outside-a");
  await press("Escape");
  expect(await activeId()).toBe("outside-a");
});

const PRECEDENCE = [
  ["the invoker option beats the missing focus", "{invoker: element.parentElement.querySelector('#outside-a')}", "body", "outside-a"],
  ["the invoker option beats the element focused at open", "{invoker: element.parentElement.querySelector('#outside-a')}", "outside-input", "outside-a"],
  ["the element focused at open is the default", "{}", "outside-input", "outside-input"],
  ["the trigger part is the last resort", "{}", "body", "trigger"],
];
for (const [title, opts, before, expected] of PRECEDENCE) {
  test(`MODAL-003 restoration target precedence: ${title}`, async () => {
    await mount(std(), optionsOn("ui-dialog", opts));
    if (before === "body") await page().evaluate(() => document.activeElement.blur());
    else await page().locator(`#${before}`).focus();
    await show();
    await press("Escape");
    expect(await activeId()).toBe(expected);
  });
}

for (const path of ["hide", "escape", "close part", "backdrop press"]) {
  test(`MODAL-003 dismissal by ${path} restores focus before the change notification`, async () => {
    await mount(std({ host: "backdrop-dismiss" }));
    await page().evaluate(() => {
      document.querySelector("ui-dialog").addEventListener("ui-open-change", (event) => {
        if (!event.detail.open) window.__focusAtChange = document.activeElement?.id;
      });
    });
    suite.trackHostCleanup(() => page().evaluate(() => delete window.__focusAtChange).catch(() => undefined));
    await pointerPress(page(), page().locator("#trigger"));
    if (path === "hide") await hide();
    else if (path === "escape") await press("Escape");
    else if (path === "close part") await pointerPress(page(), page().locator("#close"));
    else await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
    expect((await state()).open).toBe(false);
    expect(await page().evaluate(() => window.__focusAtChange)).toBe("trigger");
    expect(await activeId()).toBe("trigger");
  });
}

// ---------------------------------------------------------------------------
// MODAL-004 Escape and close parts
// ---------------------------------------------------------------------------

test("MODAL-004 Escape closes with one request, one cancel, one close and one change", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  await clearLog();
  await press("Escape");
  // The close event is a task: the controller observes the close earlier, from the open attribute.
  await expect.poll(async () => (await names()).length).toBe(4);
  const events = await log();
  expect(events.slice(0, 2).map((e) => e.n)).toEqual(["ui-open-request", "cancel"]);
  expect(events.slice(2).map((e) => e.n).sort()).toEqual(["close", "ui-open-change"]);
  expect(events[0]).toMatchObject({ value: false, reason: "escape", original: "keydown", cancelable: true, bubbles: true, composed: true });
  expect(events[1].cancelable).toBe(true);
  expect(events.find((e) => e.n === "ui-open-change").open).toBe(false);
  expect(await activeId()).toBe("trigger");
});

test("MODAL-004 a cancelled Escape request keeps the dialog open however often it is pressed", async () => {
  await mount(std());
  await page().evaluate(() => document.querySelector("ui-dialog").addEventListener("ui-open-request", (e) => e.preventDefault()));
  await show();
  await clearLog();
  for (let i = 0; i < 3; i++) await press("Escape");
  expect(await names()).toEqual(["ui-open-request", "ui-open-request", "ui-open-request"]);
  expect((await state()).open).toBe(true);
  await page().evaluate(() => document.querySelector("ui-dialog").hide());
});

test("MODAL-004 onCancel can veto an Escape and a later unvetoed Escape closes", async () => {
  // Engine note: how many consecutive vetoes the platform allows without user activation differs
  // between engines and runs (measured: two on a clean page, more after earlier clicks), and the
  // last permitted cancel is not cancelable. This case therefore asserts the first veto and a clean
  // close afterwards, not the platform's limit.
  await mount(direct());
  await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    window.__cancels = [];
    window.__veto = true;
    window.__handle = attachDialog(document.getElementById("dlg"), {
      onCancel: (event) => {
        window.__cancels.push(event.cancelable);
        if (window.__veto) event.preventDefault();
      },
    });
    window.__handle.show();
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => { window.__handle?.destroy(); delete window.__handle; delete window.__cancels; delete window.__veto; }).catch(() => undefined));
  await press("Escape");
  expect((await state()).open).toBe(true);
  await page().evaluate(() => { window.__veto = false; });
  await press("Escape");
  expect((await state()).open).toBe(false);
  const cancels = await page().evaluate(() => window.__cancels);
  expect(cancels[0]).toBe(true);
  expect(cancels).toHaveLength(2);
  await page().evaluate(() => window.__handle.destroy());
});

test("MODAL-004 onCancel is not called for hide, close part or backdrop closes", async () => {
  await mount(direct());
  const calls = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    let n = 0;
    const handle = attachDialog(dialog, { onCancel: () => n++, backdropDismiss: true });
    handle.show();
    handle.hide();
    handle.show();
    document.getElementById("close").click();
    handle.destroy();
    return n;
  }, BEHAVIOUR);
  expect(calls).toBe(0);
});

test("MODAL-004 keyboardDismissDisabled blocks Escape only (Escape)", async () => {
  await mount(std({ host: "keyboard-dismiss-disabled" }));
  await show();
  await clearLog();
  for (let i = 0; i < 3; i++) await press("Escape");
  expect(await log()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-004 keyboardDismissDisabled blocks Escape only (hide and close part still close)", async () => {
  await mount(std({ host: "keyboard-dismiss-disabled" }));
  await show();
  await hide();
  expect((await state()).open).toBe(false);
  await show();
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([true, false, true, false]);
});

test("MODAL-004 an Escape already handled by content does not dismiss", async () => {
  await mount(std());
  await page().evaluate(() => document.getElementById("field").addEventListener("keydown", (e) => e.key === "Escape" && e.preventDefault()));
  await show();
  await clearLog();
  await page().locator("#field").focus();
  await press("Escape");
  expect(await log()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-004 Escape during IME composition is ignored (simulated)", async () => {
  // SIMULATION: trusted IME composition cannot be generated, so a synthetic keydown carries isComposing.
  await mount(std());
  await show();
  await clearLog();
  const prevented = await page().evaluate(() => {
    const event = new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true });
    document.getElementById("field").dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  expect(await log()).toEqual([]);
  await hide();
});

test("MODAL-004 the close part closes with one request and one change", async () => {
  await mount(std());
  await show();
  await clearLog();
  await pointerPress(page(), page().locator("#close"));
  expect(await requests()).toEqual([[false, "close-button"]]);
  expect((await log()).find((e) => e.n === "ui-open-request").original).toBe("click");
  expect(await changes()).toEqual([false]);
  expect((await state()).open).toBe(false);
});

for (const key of ["Enter", "Space"]) {
  test(`MODAL-004 the close part works from the keyboard (${key})`, async () => {
    await mount(std());
    await show();
    await clearLog();
    await page().locator("#close").focus();
    await press(key);
    expect(await requests()).toEqual([[false, "close-button"]]);
    expect(await changes()).toEqual([false]);
  });
}

test("MODAL-004 several close parts all work", async () => {
  await mount(std({ inside: '<button type="button" id="close2" data-ui-part="close">Close too</button>' }));
  await show();
  await pointerPress(page(), page().locator("#close2"));
  expect((await state()).open).toBe(false);
  await show();
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(false);
});

test("MODAL-004 a close part added or removed later follows reconciliation", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => {
    const extra = document.createElement("button");
    extra.type = "button";
    extra.id = "late-close";
    extra.setAttribute("data-ui-part", "close");
    extra.textContent = "Late";
    document.getElementById("dlg").append(extra);
    document.getElementById("close").removeAttribute("data-ui-part");
  });
  await page().evaluate(() => Promise.resolve());
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(true);
  await pointerPress(page(), page().locator("#late-close"));
  expect((await state()).open).toBe(false);
});

test("MODAL-004 a cancelled close-part request keeps the dialog open", async () => {
  await mount(std());
  await page().evaluate(() => document.querySelector("ui-dialog").addEventListener("ui-open-request", (e) => e.preventDefault()));
  await show();
  await clearLog();
  await pointerPress(page(), page().locator("#close"));
  expect(await requests()).toEqual([[false, "close-button"]]);
  expect(await changes()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-004 a platform close request is vetoed once and then closes (uncontrolled)", async () => {
  // PLATFORM API: HTMLDialogElement.requestClose().
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const seen = [];
    let veto = true;
    const handle = attachDialog(dialog, { onCancel: (event) => veto && event.preventDefault(), onOpenChange: (o) => seen.push(o) });
    handle.show();
    dialog.requestClose();
    const afterVeto = dialog.open;
    veto = false;
    dialog.requestClose();
    const afterClose = dialog.open;
    await Promise.resolve();
    handle.destroy();
    return { afterVeto, afterClose, seen };
  }, BEHAVIOUR);
  expect(result).toEqual({ afterVeto: true, afterClose: false, seen: [true, false] });
});

test("MODAL-004 a platform close request is a native request when controlled", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await clearLog();
  await page().evaluate(() => document.getElementById("dlg").requestClose());
  expect(await requests()).toEqual([[false, "native"]]);
  expect((await state()).open).toBe(true);
  await setOptions("ui-dialog", "{open: false}");
  expect((await state()).open).toBe(false);
});

test("MODAL-004 a platform close request closes an unrefused controlled dialog only on acceptance", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-request", (e) => (host.options = { ...host.options, open: e.detail.value }));
  });
  await page().evaluate(() => document.getElementById("dlg").requestClose());
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([true, false]);
});

// ---------------------------------------------------------------------------
// MODAL-005 backdrop dismissal
// ---------------------------------------------------------------------------

test("MODAL-005 backdrop press is ignored by default", async () => {
  await mount(std());
  await show();
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await log()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-005 press and release on the backdrop dismisses when enabled", async () => {
  await mount(std({ host: "backdrop-dismiss" }));
  await pointerPress(page(), page().locator("#trigger"));
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([[false, "outside-press"]]);
  expect((await log()).find((e) => e.n === "ui-open-request").original).toBe("pointerup");
  expect(await changes()).toEqual([false]);
  expect((await state()).open).toBe(false);
  expect(await activeId()).toBe("trigger");
});

const PATHS = [
  ["outside to outside", "outside", "outside", true],
  ["inside to outside", "inside", "outside", false],
  ["outside to inside", "outside", "inside", false],
  ["inside to inside", "inside", "inside", false],
];
for (const [title, from, to, dismisses] of PATHS) {
  test(`MODAL-005 press path ${title} ${dismisses ? "dismisses" : "does not dismiss"}`, async () => {
    await mount(std({ host: "backdrop-dismiss" }));
    await show();
    await clearLog();
    const point = async (where) => (where === "outside" ? BACKDROP : await centre("#field"));
    await drag(await point(from), await point(to));
    expect((await state()).open).toBe(!dismisses);
    expect(await requests()).toEqual(dismisses ? [[false, "outside-press"]] : []);
    if (!dismisses) await hide();
  });
}

test("MODAL-005 a press on the dialog's own box is not outside", async () => {
  await mount(std({ host: "backdrop-dismiss" }));
  await show();
  await clearLog();
  const b = await box("#dlg");
  const point = { x: b.x + 3, y: b.y + b.height / 2 };
  const target = await page().evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, point);
  expect(target).toBe("dlg");
  await drag(point, point);
  expect(await requests()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-005 a non-primary button press does not dismiss", async () => {
  await mount(std({ host: "backdrop-dismiss" }));
  await show();
  await clearLog();
  await rightPressAt(BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-005 a cancelled press does not dismiss (simulated cancel)", async () => {
  // SIMULATION: a trusted pointercancel cannot be produced for a mouse, so one is dispatched
  // with the real pointer's id between the real down and up.
  await mount(std({ host: "backdrop-dismiss" }));
  await show();
  await clearLog();
  await page().evaluate(() => document.getElementById("dlg").addEventListener("pointerdown", (e) => (window.__pid = e.pointerId)));
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__pid).catch(() => undefined));
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y, { release: false });
  await page().evaluate(() => document.getElementById("dlg").dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.__pid, bubbles: true })));
  await page().mouse.up();
  expect(await requests()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

for (const answer of [false, true]) {
  test(`MODAL-005 shouldCloseOnInteractOutside returning ${answer} ${answer ? "dismisses" : "ignores the press"}`, async () => {
    await mount(std(), optionsOn("ui-dialog", `{backdropDismiss: true, shouldCloseOnInteractOutside: (el) => { window.__arg = el.id; window.__calls = (window.__calls || 0) + 1; return ${answer}; }}`));
    suite.trackHostCleanup(() => page().evaluate(() => { delete window.__arg; delete window.__calls; }).catch(() => undefined));
    await show();
    await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
    expect(await page().evaluate(() => [window.__arg, window.__calls])).toEqual(["dlg", 1]);
    expect((await state()).open).toBe(!answer);
    if (!answer) await hide();
  });
}

test("MODAL-005 changing backdropDismiss while open applies to the next press", async () => {
  await mount(std());
  await show();
  await clearLog();
  await setOptions("ui-dialog", "{backdropDismiss: true}");
  expect(await log()).toEqual([]);
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-request", (e) => e.preventDefault(), { once: true });
  });
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([[false, "outside-press"]]);
  expect((await state()).open).toBe(true);
  await setOptions("ui-dialog", "{}");
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await log()).toEqual([]);
  await hide();
});

test("MODAL-005 a refused backdrop dismissal can be attempted again", async () => {
  await mount(std({ host: "backdrop-dismiss" }));
  await page().evaluate(() => document.querySelector("ui-dialog").addEventListener("ui-open-request", (e) => e.preventDefault()));
  await show();
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([[false, "outside-press"], [false, "outside-press"]]);
  expect(await changes()).toEqual([]);
  expect((await state()).open).toBe(true);
  await hide();
});

for (const [title, from, to, dismisses] of [PATHS[0], PATHS[1]]) {
  test(`MODAL-005 backdrop dismissal in a right-to-left document: ${title}`, async () => {
    await mount(std({ host: 'backdrop-dismiss dir="rtl"' }));
    await show();
    const point = async (where) => (where === "outside" ? BACKDROP : await centre("#field"));
    await drag(await point(from), await point(to));
    expect((await state()).open).toBe(!dismisses);
    if (!dismisses) await hide();
  });
}

// ---------------------------------------------------------------------------
// MODAL-006 nesting
// ---------------------------------------------------------------------------

/** A parent dialog containing a DOM-nested child ui-dialog. */
function nested({ parent = "", child = "", parentDialog = "", childDialog = "", extra = "" } = {}) {
  return `<ui-dialog id="host-p" ${parent}><button type="button" id="trigger-p" data-ui-part="trigger">Open</button>
<dialog data-ui-part="dialog" id="dlg-p" aria-label="Parent" ${parentDialog}>
<button type="button" id="close-p" data-ui-part="close">x</button><input id="field-p" type="text" aria-label="Parent field">
<ui-dialog id="host-c" ${child}><button type="button" id="trigger-c" data-ui-part="trigger">Child</button>
<dialog data-ui-part="dialog" id="dlg-c" aria-label="Child" ${childDialog}><button type="button" id="close-c" data-ui-part="close">x</button><input id="field-c" type="text" aria-label="Child field"></dialog></ui-dialog>
${extra}
</dialog></ui-dialog><input id="outside-input" type="text" aria-label="Outside input">`;
}
async function openNested() {
  await pointerPress(page(), page().locator("#trigger-p"));
  await pointerPress(page(), page().locator("#trigger-c"));
  expect((await state("dlg-c")).open).toBe(true);
  await clearLog();
}
const hostEvents = async (host) => (await log()).filter((e) => e.host === host).map((e) => `${e.n}:${e.reason ?? e.open}`);

test("MODAL-006 Escape closes only the nested child dialog", async () => {
  await mount(nested());
  await openNested();
  await press("Escape");
  expect((await state("dlg-c")).open).toBe(false);
  expect((await state("dlg-p")).open).toBe(true);
  expect(await hostEvents("host-c")).toEqual(["ui-open-request:escape", "ui-open-change:false"]);
  expect(await hostEvents("host-p")).toEqual([]);
  expect(await activeId()).toBe("trigger-c");
  await hide("#host-p");
});

test("MODAL-006 a second Escape closes the parent dialog", async () => {
  await mount(nested());
  await openNested();
  await press("Escape");
  await clearLog();
  await press("Escape");
  expect((await state("dlg-p")).open).toBe(false);
  expect(await hostEvents("host-p")).toEqual(["ui-open-request:escape", "ui-open-change:false"]);
  expect(await activeId()).toBe("trigger-p");
});

test("MODAL-006 a sibling child dialog closes alone", async () => {
  await mount(
    `${std({ id: "p", outside: false })}<ui-dialog id="host-c"><dialog data-ui-part="dialog" id="dlg-c" aria-label="Child"><input id="field-c" type="text" aria-label="Child field"></dialog></ui-dialog>`,
  );
  await page().evaluate(() => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "open-child";
    button.textContent = "Open child";
    button.addEventListener("click", () => document.getElementById("host-c").show());
    document.getElementById("dlg-p").append(button);
  });
  await pointerPress(page(), page().locator("#trigger-p"));
  await pointerPress(page(), page().locator("#open-child"));
  expect((await state("dlg-c")).open).toBe(true);
  await press("Escape");
  expect((await state("dlg-c")).open).toBe(false);
  expect((await state("dlg-p")).open).toBe(true);
  await hide("#host-p");
});

const POPOVER = '<button type="button" id="pb" popovertarget="pop">Pop</button><div id="pop" popover="auto"><input id="pin" type="text" aria-label="Pop input"></div>';
const popoverOpen = () => page().evaluate(() => document.getElementById("pop").matches(":popover-open"));

test("MODAL-006 a child popover consumes its own Escape", async () => {
  await mount(std({ inside: POPOVER }));
  await pointerPress(page(), page().locator("#trigger"));
  await pointerPress(page(), page().locator("#pb"));
  expect(await popoverOpen()).toBe(true);
  await clearLog();
  await press("Escape");
  expect(await popoverOpen()).toBe(false);
  expect((await state()).open).toBe(true);
  expect(await requests()).toEqual([]);
  await press("Escape");
  expect((await state()).open).toBe(false);
});

test("MODAL-006 the popover still closes first when the dialog disables keyboard dismissal", async () => {
  await mount(std({ host: "keyboard-dismiss-disabled", inside: POPOVER }));
  await pointerPress(page(), page().locator("#trigger"));
  await pointerPress(page(), page().locator("#pb"));
  await press("Escape");
  expect(await popoverOpen()).toBe(false);
  await press("Escape");
  await press("Escape");
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-006 light-dismissing a child popover leaves the dialog open", async () => {
  await mount(std({ inside: POPOVER }));
  await pointerPress(page(), page().locator("#trigger"));
  await pointerPress(page(), page().locator("#pb"));
  await clearLog();
  await pointerPress(page(), page().locator("#field"));
  expect(await popoverOpen()).toBe(false);
  expect((await state()).open).toBe(true);
  expect(await log()).toEqual([]);
  await hide();
});

test("MODAL-006 a child's backdrop press dismisses only the child", async () => {
  await mount(nested({ parent: "backdrop-dismiss", child: "backdrop-dismiss" }));
  await openNested();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect((await state("dlg-c")).open).toBe(false);
  expect((await state("dlg-p")).open).toBe(true);
  expect(await hostEvents("host-p")).toEqual([]);
  await hide("#host-p");
});

test("MODAL-006 a child's close part dismisses only the child", async () => {
  await mount(nested());
  await openNested();
  await pointerPress(page(), page().locator("#close-c"));
  expect((await state("dlg-c")).open).toBe(false);
  expect((await state("dlg-p")).open).toBe(true);
  expect(await hostEvents("host-p")).toEqual([]);
  await hide("#host-p");
});

test("MODAL-006 Escape with focus on the body closes the topmost dialog only", async () => {
  await mount(nested());
  await openNested();
  await page().evaluate(() => document.getElementById("field-c").remove());
  await press("Escape");
  expect((await state("dlg-c")).open).toBe(false);
  expect((await state("dlg-p")).open).toBe(true);
  await hide("#host-p");
});

test("MODAL-006 a disabled parent keyboard dismissal applies only once the parent is topmost", async () => {
  await mount(nested({ parent: "keyboard-dismiss-disabled" }));
  await openNested();
  await page().evaluate(() => document.getElementById("field-c").remove());
  await press("Escape");
  expect((await state("dlg-c")).open).toBe(false);
  await press("Escape");
  expect((await state("dlg-p")).open).toBe(true);
  await hide("#host-p");
});

test("MODAL-006 a controlled parent is not asked when its child closes", async () => {
  await mount(nested(), optionsOn("#host-p", "{open: true}"));
  await pointerPress(page(), page().locator("#trigger-c"));
  await clearLog();
  await press("Escape");
  expect((await state("dlg-c")).open).toBe(false);
  expect(await hostEvents("host-p")).toEqual([]);
  await press("Escape");
  expect(await hostEvents("host-p")).toEqual(["ui-open-request:escape"]);
  expect((await state("dlg-p")).open).toBe(true);
  await setOptions("#host-p", "{open: false}");
});

test("MODAL-006 opening and closing a child emits nothing on the parent", async () => {
  await mount(nested());
  await pointerPress(page(), page().locator("#trigger-p"));
  await clearLog();
  await pointerPress(page(), page().locator("#trigger-c"));
  await press("Escape");
  expect(await hostEvents("host-p")).toEqual([]);
  await hide("#host-p");
});

for (const how of ["escape", "close part", "hide"]) {
  test(`MODAL-006 focus recovers to the child's own invoker (${how})`, async () => {
    await mount(nested());
    await openNested();
    if (how === "escape") await press("Escape");
    else if (how === "close part") await pointerPress(page(), page().locator("#close-c"));
    else await hide("#host-c");
    expect((await state("dlg-c")).open).toBe(false);
    expect(await activeId()).toBe("trigger-c");
    await hide("#host-p");
  });
}

// ---------------------------------------------------------------------------
// MODAL-007 invalid restoration targets and ownership
// ---------------------------------------------------------------------------

async function openWithOutsideInvoker() {
  await mount(std());
  await show("ui-dialog", "#outside-a");
}

test("MODAL-007 a removed invoker is not focused", async () => {
  await openWithOutsideInvoker();
  await page().evaluate(() => document.getElementById("outside-a").remove());
  await press("Escape");
  expect((await state()).open).toBe(false);
  // The controller moves nothing: focus is wherever the platform left it (the element focused before
  // the dialog opened, or the body), never the removed invoker.
  expect(["body", "before-fixture"]).toContain(await activeId());
});

test("MODAL-007 a disabled invoker is not focused", async () => {
  await openWithOutsideInvoker();
  await page().evaluate(() => (document.getElementById("outside-a").disabled = true));
  await press("Escape");
  expect(await activeId()).not.toBe("outside-a");
});

for (const attribute of ["inert", "hidden"]) {
  test(`MODAL-007 an invoker marked ${attribute} is not focused`, async () => {
    await openWithOutsideInvoker();
    await page().evaluate((name) => document.getElementById("outside-a").toggleAttribute(name, true), attribute);
    await press("Escape");
    expect(await activeId()).not.toBe("outside-a");
  });
}

test("MODAL-007 a moved but connected invoker is still restored", async () => {
  await openWithOutsideInvoker();
  await page().evaluate(() => {
    const wrapper = document.createElement("div");
    wrapper.id = "wrapper";
    document.getElementById("fixture").append(wrapper);
    wrapper.append(document.getElementById("outside-a"));
  });
  await press("Escape");
  expect(await activeId()).toBe("outside-a");
});

test("MODAL-007 focus the host moved after a native close is preserved", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => {
    document.getElementById("dlg").close();
    document.getElementById("outside-a").focus();
  });
  await expect.poll(async () => (await changes()).length).toBe(2);
  expect(await activeId()).toBe("outside-a");
});

test("MODAL-007 restoration happens before the host sees the change", async () => {
  await mount(std());
  await page().evaluate(() => {
    document.querySelector("ui-dialog").addEventListener("ui-open-change", (event) => {
      if (!event.detail.open) {
        window.__seen = document.activeElement?.id;
        document.getElementById("outside-a").focus();
      }
    });
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__seen).catch(() => undefined));
  await pointerPress(page(), page().locator("#trigger"));
  await press("Escape");
  expect(await page().evaluate(() => window.__seen)).toBe("trigger");
  expect(await activeId()).toBe("outside-a");
});

test("MODAL-007 focus lost to the body inside the dialog is still restored", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  await page().evaluate(() => document.getElementById("field").remove());
  await hide();
  expect(await activeId()).toBe("trigger");
});

test("MODAL-007 outside elements cannot take focus while the dialog is open", async () => {
  await mount(std());
  await show();
  const before = await activeId();
  await page().evaluate(() => document.getElementById("outside-input").focus());
  expect(await activeId()).toBe(before);
  expect((await state()).inside).toBe(true);
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-008 scroll prevention and outside hiding
// ---------------------------------------------------------------------------

const TALL = '<canvas id="tall" width="40" height="3000"></canvas>';
const rootStyle = () => page().evaluate(() => ({ attribute: document.documentElement.getAttribute("style"), x: document.documentElement.style.overflowX, y: document.documentElement.style.overflowY, pad: document.documentElement.style.paddingRight }));
const scrollY = () => page().evaluate(() => window.scrollY);
async function wheel() {
  await page().mouse.move(BACKDROP.x, BACKDROP.y);
  await page().mouse.wheel(0, 400);
}

test("MODAL-008 an open dialog prevents the document from scrolling", async () => {
  await mount(std({ before: TALL }));
  await show();
  const style = await rootStyle();
  expect([style.x, style.y]).toEqual(["hidden", "hidden"]);
  await wheel();
  expect(await scrollY()).toBe(0);
  await hide();
});

test("MODAL-008 closing restores document scrolling and the style attribute", async () => {
  await mount(std({ before: TALL }));
  await show();
  await hide();
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
  await wheel();
  await expect.poll(scrollY).toBeGreaterThan(0);
  await page().evaluate(() => window.scrollTo(0, 0));
});

test("MODAL-008 a host's original inline overflow is restored", async () => {
  await mount(std({ before: TALL }));
  await page().evaluate(() => (document.documentElement.style.overflowY = "scroll"));
  suite.trackHostCleanup(() => page().evaluate(() => document.documentElement.removeAttribute("style")).catch(() => undefined));
  await show();
  expect((await rootStyle()).y).toBe("hidden");
  await hide();
  expect(await rootStyle()).toMatchObject({ x: "", y: "scroll" });
});

test("MODAL-008 a host change made while open survives the release", async () => {
  await mount(std({ before: TALL }));
  await show();
  await page().evaluate(() => (document.documentElement.style.overflowY = "auto"));
  suite.trackHostCleanup(() => page().evaluate(() => document.documentElement.removeAttribute("style")).catch(() => undefined));
  await hide();
  expect(await rootStyle()).toMatchObject({ x: "", y: "auto" });
});

test("MODAL-008 scrollbar width is compensated only when a scrollbar has width", async () => {
  await mount(std({ before: TALL }));
  const width = await page().evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  await show();
  const open = await rootStyle();
  if (width > 0) expect(parseFloat(open.pad)).toBeGreaterThanOrEqual(width);
  else expect(open.pad).toBe("");
  await hide();
  expect((await rootStyle()).pad).toBe("");
});

const hiddenOf = (ids) => page().evaluate((ids) => Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.getAttribute("aria-hidden")])), ids);

test("MODAL-008 content outside the dialog is hidden from assistive technology while it is open", async () => {
  await mount(std());
  await show();
  expect(await hiddenOf(["before-fixture", "after-fixture", "trigger", "outside-a", "outside-input", "dlg", "host", "fixture"])).toEqual({
    "before-fixture": "true",
    "after-fixture": "true",
    trigger: "true",
    "outside-a": "true",
    "outside-input": "true",
    dlg: null,
    host: null,
    fixture: null,
  });
  await hide();
  expect(Object.values(await hiddenOf(["before-fixture", "after-fixture", "trigger", "outside-a"])).every((v) => v === null)).toBe(true);
});

test("MODAL-008 existing aria-hidden values are restored exactly", async () => {
  await mount(std());
  await page().evaluate(() => document.getElementById("outside-a").setAttribute("aria-hidden", "false"));
  await show();
  expect((await hiddenOf(["outside-a"]))["outside-a"]).toBe("true");
  await hide();
  expect(await hiddenOf(["outside-a", "outside-input"])).toEqual({ "outside-a": "false", "outside-input": null });
});

test("MODAL-008 elements added while open are hidden and then released", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => {
    const late = document.createElement("div");
    late.id = "late";
    document.getElementById("fixture").append(late);
  });
  await expect.poll(async () => (await hiddenOf(["late"])).late).toBe("true");
  await hide();
  expect((await hiddenOf(["late"])).late).toBeNull();
});

test("MODAL-008 a nested child releases only its own effects", async () => {
  await mount(nested());
  await pointerPress(page(), page().locator("#trigger-p"));
  const parentOnly = await hiddenOf(["trigger-c", "field-p", "outside-input"]);
  await pointerPress(page(), page().locator("#trigger-c"));
  expect((await hiddenOf(["field-p", "close-p"]))["field-p"]).toBe("true");
  await press("Escape");
  expect(await hiddenOf(["trigger-c", "field-p", "outside-input"])).toEqual(parentOnly);
  expect((await rootStyle()).y).toBe("hidden");
  await press("Escape");
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
  expect((await hiddenOf(["outside-input", "trigger-p"]))["outside-input"]).toBeNull();
});

test("MODAL-008 a child dialog added while its parent is open is exposed when opened", async () => {
  await mount(std({ id: "p", outside: false }));
  await show();
  await page().evaluate(() => {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = '<ui-dialog id="host-late"><dialog data-ui-part="dialog" id="dlg-late" aria-label="Late"><input id="field-late" type="text" aria-label="Late"></dialog></ui-dialog>';
    document.getElementById("fixture").append(wrapper.firstElementChild);
  });
  await expect.poll(async () => (await hiddenOf(["host-late"]))["host-late"]).toBe("true");
  await show("#host-late");
  expect(await hiddenOf(["host-late", "dlg-late"])).toEqual({ "host-late": null, "dlg-late": null });
  await hide("#host-late");
  await expect.poll(async () => (await hiddenOf(["host-late"]))["host-late"]).toBe("true");
  await hide("#host-p");
  expect((await hiddenOf(["host-late"]))["host-late"]).toBeNull();
});

test("MODAL-008 closing the earlier of two modals does not release the later one's effects", async () => {
  await mount(`${std({ id: "a", outside: false, before: TALL })}${std({ id: "b", outside: false })}`);
  await show("#host-a");
  await show("#host-b");
  await page().evaluate(() => document.getElementById("dlg-a").close());
  await expect.poll(async () => (await state("dlg-a")).open).toBe(false);
  await expect.poll(async () => (await changes()).filter((c) => c === false).length).toBe(1);
  expect((await rootStyle()).y).toBe("hidden");
  expect((await state("dlg-b")).modal).toBe(true);
  await hide("#host-b");
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
});

test("MODAL-008 destroy releases the effects while open (direct handle)", async () => {
  await mount(direct());
  const style = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const handle = attachDialog(document.getElementById("dlg"));
    handle.show();
    const during = document.documentElement.getAttribute("style");
    handle.destroy();
    return { during, after: document.documentElement.getAttribute("style"), open: document.getElementById("dlg").open, hidden: document.getElementById("outside-input").getAttribute("aria-hidden") };
  }, BEHAVIOUR);
  expect(style.during).toContain("overflow");
  expect(style).toMatchObject({ after: null, open: false, hidden: null });
});

test("MODAL-008 disconnect releases the effects while open (element)", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => document.querySelector("ui-dialog").remove());
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
  expect((await hiddenOf(["outside-a"]))["outside-a"]).toBeNull();
});

// ---------------------------------------------------------------------------
// MODAL-009 presence: entry and exit hooks and animations
// ---------------------------------------------------------------------------

const ENTER = "onEnter: () => window.__d('enter' + (window.__en = (window.__en || 0) + 1)).promise";
const EXIT = "onExit: () => window.__d('exit' + (window.__ex = (window.__ex || 0) + 1)).promise";
const transition = () => page().evaluate(() => document.getElementById("dlg").getAttribute("data-ui-transition"));
async function presenceFixture(hooks, html = std()) {
  await deferreds();
  await page().evaluate(() => { window.__en = 0; window.__ex = 0; });
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__en; delete window.__ex; delete window.__anim; }).catch(() => undefined));
  await mount(html, optionsOn("ui-dialog", `{${hooks.join(", ")}}`));
}

test("MODAL-009 entry waits for the host promise before moving focus", async () => {
  await presenceFixture([ENTER]);
  await show();
  expect(await state()).toMatchObject({ open: true, modal: true, token: "open" });
  expect(await changes()).toEqual([true]);
  expect(await transition()).toBe("entering");
  expect(await activeId()).toBe("close");
  await resolveDeferred("enter1");
  await expect.poll(activeId).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-009 entry waits for a running finite animation", async () => {
  await presenceFixture(["onEnter: (el) => { window.__anim = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100000 }); }"]);
  await show();
  expect(await transition()).toBe("entering");
  expect(await activeId()).toBe("close");
  await page().evaluate(() => window.__anim.finish());
  await expect.poll(activeId).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-009 closing during entry cancels the deferred focus", async () => {
  await presenceFixture([ENTER]);
  await pointerPress(page(), page().locator("#trigger"));
  await hide();
  await resolveDeferred("enter1");
  await page().evaluate(() => Promise.resolve());
  expect(await activeId()).toBe("trigger");
  expect(await transition()).toBeNull();
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-009 an old entry resolving before the new one is ignored", async () => {
  await presenceFixture([ENTER]);
  await show();
  await hide();
  await show();
  expect(await transition()).toBe("entering");
  await resolveDeferred("enter1");
  await page().evaluate(() => Promise.resolve());
  expect(await transition()).toBe("entering");
  expect(await activeId()).toBe("close");
  await resolveDeferred("enter2");
  await expect.poll(activeId).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-009 an old entry resolving after the new one is ignored", async () => {
  await presenceFixture([ENTER]);
  await show();
  await hide();
  await show();
  await resolveDeferred("enter2");
  await expect.poll(activeId).toBe("field");
  await page().locator("#action").focus();
  await resolveDeferred("enter1");
  await page().evaluate(() => Promise.resolve());
  expect(await activeId()).toBe("action");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-009 exit is projected after the dialog has already closed", async () => {
  await presenceFixture([EXIT]);
  await pointerPress(page(), page().locator("#trigger"));
  await hide();
  expect(await state()).toMatchObject({ open: false, token: null });
  expect(await activeId()).toBe("trigger");
  expect(await changes()).toEqual([true, false]);
  expect(await transition()).toBe("exiting");
  await resolveDeferred("exit1");
  await expect.poll(transition).toBeNull();
});

for (const order of ["before", "after"]) {
  test(`MODAL-009 an old exit resolving ${order} the new entry completes is ignored`, async () => {
    await presenceFixture([ENTER, EXIT]);
    await show();
    await resolveDeferred("enter1");
    await expect.poll(transition).toBeNull();
    await hide();
    expect(await transition()).toBe("exiting");
    await show();
    expect(await transition()).toBe("entering");
    if (order === "before") {
      await resolveDeferred("exit1");
      await page().evaluate(() => Promise.resolve());
      expect(await transition()).toBe("entering");
      await resolveDeferred("enter2");
      await expect.poll(transition).toBeNull();
    } else {
      await resolveDeferred("enter2");
      await expect.poll(transition).toBeNull();
      await resolveDeferred("exit1");
      await page().evaluate(() => Promise.resolve());
      expect(await transition()).toBeNull();
    }
    expect((await state()).open).toBe(true);
    expect(await changes()).toEqual([true, false, true]);
    await hide();
    await resolveDeferred("exit2");
  });
}

test("MODAL-009 exit completion does not move focus", async () => {
  await presenceFixture([EXIT]);
  await pointerPress(page(), page().locator("#trigger"));
  await hide();
  await page().locator("#outside-a").focus();
  await resolveDeferred("exit1");
  await expect.poll(transition).toBeNull();
  expect(await activeId()).toBe("outside-a");
});

test("MODAL-009 an entry hook that settles after removal has no effect", async () => {
  await presenceFixture([ENTER]);
  await show();
  await page().evaluate(() => document.querySelector("ui-dialog").remove());
  const before = await lateCallbacks(page());
  const focused = await activeId();
  await resolveDeferred("enter1");
  await page().evaluate(() => Promise.resolve());
  expect(await activeId()).toBe(focused);
  expect(await lateCallbacks(page())).toBeGreaterThanOrEqual(before);
});

test("MODAL-009 an exit hook that settles after removal has no effect", async () => {
  await presenceFixture([EXIT]);
  await show();
  await hide();
  await page().evaluate(() => document.querySelector("ui-dialog").remove());
  await resolveDeferred("exit1");
  await page().evaluate(() => Promise.resolve());
  expect(await activeId()).toBe("before-fixture");
});

for (const phase of ["entering", "exiting"]) {
  test(`MODAL-009 destroy cancels a pending ${phase} phase`, async () => {
    await mount(direct());
    await deferreds();
    const left = await page().evaluate(async ([url, phase]) => {
      const { attachDialog } = await import(url);
      const dialog = document.getElementById("dlg");
      const handle = attachDialog(dialog, { onEnter: () => window.__d("enter").promise, onExit: () => window.__d("exit").promise });
      handle.show();
      if (phase === "exiting") {
        window.__deferreds.enter.resolve();
        await Promise.resolve();
        await Promise.resolve();
        handle.hide();
      }
      const during = dialog.getAttribute("data-ui-transition");
      handle.destroy();
      window.__deferreds.enter.resolve();
      window.__deferreds.exit?.resolve();
      await Promise.resolve();
      return [during, dialog.getAttribute("data-ui-transition")];
    }, [BEHAVIOUR, phase]);
    expect(left).toEqual([phase, null]);
  });
}

test("MODAL-009 a rejected entry hook ends the phase without an unhandled error", async () => {
  await presenceFixture(["onEnter: () => Promise.reject(new Error('hook failed'))"]);
  await show();
  await expect.poll(activeId).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-009 a throwing exit hook ends the phase without an unhandled error", async () => {
  await presenceFixture(["onExit: () => { throw new Error('exit failed'); }"]);
  await show();
  await hide();
  expect(await transition()).toBeNull();
  expect((await state()).open).toBe(false);
});

test("MODAL-009 hooks are called once per cycle with the dialog", async () => {
  await presenceFixture(["onEnter: (el) => { (window.__calls ||= []).push('enter:' + el.id); }", "onExit: (el) => { (window.__calls ||= []).push('exit:' + el.id); }"]);
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__calls).catch(() => undefined));
  await show();
  await hide();
  await show();
  await hide();
  expect(await page().evaluate(() => window.__calls)).toEqual(["enter:dlg", "exit:dlg", "enter:dlg", "exit:dlg"]);
});

test("MODAL-009 dismissal is possible while entering", async () => {
  await presenceFixture([ENTER]);
  await show();
  expect(await transition()).toBe("entering");
  await press("Escape");
  expect((await state()).open).toBe(false);
});

// ---------------------------------------------------------------------------
// MODAL-010 activity and result are independent of modality
// ---------------------------------------------------------------------------

const axes = () => page().evaluate(() => { const d = document.getElementById("dlg"); return [d.getAttribute("data-ui-activity"), d.getAttribute("data-ui-result")]; });

test("MODAL-010 loading is projected independently of modality", async () => {
  await mount(std());
  expect(await axes()).toEqual(["idle", "none"]);
  await show();
  const focus = await activeId();
  await setOptions("ui-dialog", "{activity: 'loading'}");
  expect(await axes()).toEqual(["loading", "none"]);
  expect(await state()).toMatchObject({ open: true, modal: true });
  expect(await activeId()).toBe(focus);
  await hide();
});

test("MODAL-010 Escape closes a dialog that is loading", async () => {
  await mount(std());
  await show();
  await setOptions("ui-dialog", "{activity: 'loading'}");
  await clearLog();
  await press("Escape");
  expect(await requests()).toEqual([[false, "escape"]]);
  expect(await changes()).toEqual([false]);
  expect((await axes())[0]).toBe("loading");
});

test("MODAL-010 the backdrop dismisses a dialog that is loading", async () => {
  await mount(std());
  await show();
  await setOptions("ui-dialog", "{activity: 'loading', backdropDismiss: true}");
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect((await state()).open).toBe(false);
});

test("MODAL-010 the close part dismisses a dialog that is loading", async () => {
  await mount(std());
  await show();
  await setOptions("ui-dialog", "{activity: 'loading'}");
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(false);
});

test("MODAL-010 an error result does not affect modality", async () => {
  await mount(std());
  await show();
  await setOptions("ui-dialog", "{activity: 'idle', result: 'error'}");
  expect(await axes()).toEqual(["idle", "error"]);
  expect(await state()).toMatchObject({ open: true, modal: true });
  await press("Escape");
  expect((await state()).open).toBe(false);
});

test("MODAL-010 activity and result are independent of visibility", async () => {
  await mount(std());
  await setOptions("ui-dialog", "{activity: 'working', result: 'success'}");
  expect(await axes()).toEqual(["working", "success"]);
  await show();
  expect(await axes()).toEqual(["working", "success"]);
  await hide();
});

test("MODAL-010 activity and result attributes map to options", async () => {
  await mount(std({ host: 'activity="loading" result="error"' }));
  expect(await axes()).toEqual(["loading", "error"]);
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("activity", "working"));
  expect((await axes())[0]).toBe("working");
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("result", "bogus"));
  expect((await axes())[1]).toBe("none");
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("activity"));
  expect((await axes())[0]).toBe("idle");
});

test("MODAL-010 a bad activity attribute value is ignored", async () => {
  await mount(std({ host: 'activity="busy"' }));
  expect(await axes()).toEqual(["idle", "none"]);
});

test("MODAL-010 omitted activity and result revert to their defaults", async () => {
  await mount(std());
  await setOptions("ui-dialog", "{activity: 'loading', result: 'error'}");
  await setOptions("ui-dialog", "{}");
  expect(await axes()).toEqual(["idle", "none"]);
});

// ---------------------------------------------------------------------------
// MODAL-011 native close then a stale controlled intent
// ---------------------------------------------------------------------------

test("MODAL-011 a stale controlled intent does not reopen a natively closed dialog", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  expect((await state()).open).toBe(true);
  await clearLog();
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await changes()).length).toBe(1);
  await setOptions("ui-dialog", "{open: true}");
  expect((await state()).open).toBe(false);
  expect(await requests()).toEqual([]);
  expect(await changes()).toEqual([false]);
});

test("MODAL-011 a stale snapshot assigned before the close event is delivered is also ignored", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await clearLog();
  await page().evaluate(() => {
    document.getElementById("dlg").close();
    document.querySelector("ui-dialog").options = { open: true };
  });
  await expect.poll(async () => (await names()).includes("close")).toBe(true);
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([false]);
});

test("MODAL-011 a host that echoes the stale intent from the change handler does not reopen it", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-change", (event) => {
      if (!event.detail.open) host.options = { open: true };
    });
  });
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await changes()).length).toBe(2);
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-011 a changed intent reopens the dialog", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await changes()).length).toBe(2);
  await setOptions("ui-dialog", "{open: false}");
  expect((await state()).open).toBe(false);
  await clearLog();
  await setOptions("ui-dialog", "{open: true}");
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([true]);
  expect(await requests()).toEqual([]);
  await setOptions("ui-dialog", "{open: false}");
});

test("MODAL-011 a refused request leaves the dialog open and a native close is still observed", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await clearLog();
  await press("Escape");
  expect(await requests()).toEqual([[false, "escape"]]);
  expect((await state()).open).toBe(true);
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await changes()).length).toBe(1);
  expect(await changes()).toEqual([false]);
});

// ---------------------------------------------------------------------------
// MODAL-012 reduced motion, timeouts and non-hanging presence
// ---------------------------------------------------------------------------

const NEVER = (name) => `${name}: () => new Promise(() => {})`;
async function reduceMotion() {
  await page().emulateMedia({ reducedMotion: "reduce" });
  suite.trackHostCleanup(() => page().emulateMedia({ reducedMotion: "no-preference" }));
}

test("MODAL-012 with nothing to wait for entry completes synchronously", async () => {
  await mount(std());
  await page().evaluate(() => {
    window.__seen = [];
    const mo = new MutationObserver((records) => { for (const r of records) window.__seen.push(r.attributeName); });
    mo.observe(document.getElementById("dlg"), { attributes: true, attributeFilter: ["data-ui-transition"] });
    window.__mo = mo;
  });
  suite.trackHostCleanup(() => page().evaluate(() => { window.__mo?.disconnect(); delete window.__mo; delete window.__seen; }).catch(() => undefined));
  const focused = await page().evaluate(() => {
    document.querySelector("ui-dialog").show();
    return document.activeElement.id;
  });
  expect(focused).toBe("field");
  await page().evaluate(() => Promise.resolve());
  expect(await page().evaluate(() => window.__seen)).toEqual([]);
  await hide();
});

test("MODAL-012 reduced motion completes entry at once", async () => {
  await reduceMotion();
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onEnter")}}`));
  await show();
  expect(await activeId()).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-012 reduced motion completes exit at once", async () => {
  await reduceMotion();
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onExit")}}`));
  await show();
  await hide();
  expect(await transition()).toBeNull();
});

test("MODAL-012 a never-settling entry hook times out at the default presenceTimeout", async () => {
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onEnter")}}`));
  await show();
  expect(await transition()).toBe("entering");
  await suite.advance(2999);
  expect(await transition()).toBe("entering");
  expect(await activeId()).toBe("close");
  await suite.advance(1);
  expect(await transition()).toBeNull();
  expect(await activeId()).toBe("field");
  await hide();
});

test("MODAL-012 a never-settling exit hook times out at the default presenceTimeout", async () => {
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onExit")}}`));
  await show();
  await hide();
  expect(await transition()).toBe("exiting");
  await suite.advance(2999);
  expect(await transition()).toBe("exiting");
  await suite.advance(1);
  expect(await transition()).toBeNull();
});

test("MODAL-012 presence-timeout bounds the wait", async () => {
  await mount(std({ host: 'presence-timeout="50"' }), optionsOn("ui-dialog", `{${NEVER("onEnter")}}`));
  await show();
  await suite.advance(49);
  expect(await transition()).toBe("entering");
  await suite.advance(1);
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-012 presenceTimeout 0 disables waiting", async () => {
  await mount(std(), optionsOn("ui-dialog", `{presenceTimeout: 0, onEnter: () => { window.__called = true; return new Promise(() => {}); }}`));
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__called).catch(() => undefined));
  await show();
  expect(await page().evaluate(() => window.__called)).toBe(true);
  expect(await transition()).toBeNull();
  expect(await activeId()).toBe("field");
  await hide();
});

test("MODAL-012 a paused animation cannot hang entry", async () => {
  await mount(std(), optionsOn("ui-dialog", "{onEnter: (el) => { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100000 }).pause(); }}"));
  await show();
  expect(await transition()).toBe("entering");
  await suite.advance(3000);
  expect(await transition()).toBeNull();
  expect(await activeId()).toBe("field");
  await hide();
});

test("MODAL-012 an infinite animation is ignored by presence", async () => {
  await mount(std());
  await page().evaluate(() => {
    window.__spin = document.getElementById("action").animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 1000, iterations: Infinity });
  });
  suite.trackHostCleanup(() => page().evaluate(() => { window.__spin?.cancel(); delete window.__spin; }).catch(() => undefined));
  await show();
  expect(await activeId()).toBe("field");
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-012 closing cancels the presence timeout", async () => {
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onEnter")}}`));
  const baseline = (await readResources(page())).totals.timers;
  await pointerPress(page(), page().locator("#trigger"));
  expect((await readResources(page())).totals.timers).toBeGreaterThan(baseline);
  await hide();
  expect((await readResources(page())).totals.timers).toBe(baseline);
  await suite.advance(5000);
  expect(await activeId()).toBe("trigger");
  expect(await transition()).toBeNull();
});

// ---------------------------------------------------------------------------
// MODAL-013 element lifecycle, options and attributes
// ---------------------------------------------------------------------------

test("MODAL-013 options assigned before upgrade are recovered", async () => {
  await mount(
    `<ui-dialog-early id="host"><dialog data-ui-part="dialog" id="dlg" aria-label="Early"><input id="field" type="text" aria-label="F"></dialog></ui-dialog-early>`,
    optionsOn("ui-dialog-early", "{backdropDismiss: true, keyboardDismissDisabled: true}"),
  );
  await page().evaluate(async (url) => {
    const { DialogElement } = await import(url);
    customElements.define("ui-dialog-early", class extends DialogElement {});
  }, "/build/elements/dialog.js");
  await expect(page().locator("ui-dialog-early")).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => document.getElementById("host").show());
  await press("Escape");
  await press("Escape");
  expect((await state()).open).toBe(true);
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect((await state()).open).toBe(false);
});

test("MODAL-013 a late dialog part is awaited without an error", async () => {
  await mount(`<ui-dialog id="host"></ui-dialog>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => {
    document.getElementById("host").innerHTML = '<dialog data-ui-part="dialog" id="dlg" aria-label="Late"><input id="f" type="text" aria-label="F"></dialog>';
  });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await show();
  expect((await state()).open).toBe(true);
  await hide();
});

const INVALID = [
  ["two dialog parts", `<ui-dialog id="host"><dialog data-ui-part="dialog" aria-label="a"></dialog><dialog data-ui-part="dialog" aria-label="b"></dialog></ui-dialog>`, /Expected one dialog part/, () => document.querySelectorAll("dialog")[1].remove()],
  ["a non-dialog element as the dialog part", `<ui-dialog id="host"><div data-ui-part="dialog" id="x"></div></ui-dialog>`, /must be a native dialog/, () => (document.getElementById("x").outerHTML = '<dialog data-ui-part="dialog" id="dlg" aria-label="ok"></dialog>')],
  ["a duplicate trigger", `<ui-dialog id="host"><button data-ui-part="trigger">a</button><button data-ui-part="trigger" id="t2">b</button><dialog data-ui-part="dialog" id="dlg" aria-label="d"></dialog></ui-dialog>`, /at most one trigger/, () => document.getElementById("t2").remove()],
  ["a duplicate title", `<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title">a</h2><h2 data-ui-part="title" id="t2">b</h2></dialog></ui-dialog>`, /at most one title/, () => document.getElementById("t2").remove()],
  ["a duplicate description", `<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg" aria-label="d"><p data-ui-part="description">a</p><p data-ui-part="description" id="d2">b</p></dialog></ui-dialog>`, /at most one description/, () => document.getElementById("d2").remove()],
];
for (const [title, html, pattern, fix] of INVALID) {
  test(`MODAL-013 invalid structure (${title}) is reported and recovers when corrected`, async () => {
    await mount(html);
    expect(await suite.consumeBrowserErrors(pattern)).toHaveLength(1);
    await expect(host()).toHaveAttribute("data-ui-ready", "false");
    await page().evaluate(fix);
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
  });
}

test("MODAL-013 a dialog authored open is invalid structure", async () => {
  await mount(`<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg" aria-label="d" open><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect(await suite.consumeBrowserErrors(/must not be open non-modally/)).toHaveLength(1);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => document.getElementById("dlg").removeAttribute("open"));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
});

const REVERT = [
  ["backdropDismiss", "{backdropDismiss: true}", "backdrop"],
  ["keyboardDismissDisabled", "{keyboardDismissDisabled: true}", "escape"],
  ["initialFocus", "{initialFocus: element.querySelector('#confirm')}", "focus"],
  ["restoreFocus", "{restoreFocus: false}", "restore"],
  ["invoker", "{invoker: element.parentElement.querySelector('#outside-a')}", "invoker"],
];
for (const [name, options, kind] of REVERT) {
  test(`MODAL-013 omitted ${name} reverts on complete replacement`, async () => {
    await mount(std(), optionsOn("ui-dialog", options));
    await setOptions("ui-dialog", "{}");
    if (kind === "backdrop") {
      await show();
      await clearLog();
      await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
      expect(await log()).toEqual([]);
      await hide();
    } else if (kind === "escape") {
      await show();
      await press("Escape");
      expect((await state()).open).toBe(false);
    } else if (kind === "focus") {
      await show();
      expect(await activeId()).toBe("field");
      await hide();
    } else if (kind === "restore") {
      await page().locator("#trigger").focus();
      await press("Enter");
      await press("Escape");
      expect(await activeId()).toBe("trigger");
    } else {
      await page().evaluate(() => document.activeElement.blur());
      await show();
      await press("Escape");
      expect(await activeId()).toBe("trigger");
    }
  });
}

test("MODAL-013 assigning options reconciles synchronously", async () => {
  await mount(std());
  await show();
  // SIMULATION: a synthetic Escape keydown proves the snapshot is in force in the same task.
  const consumed = await page().evaluate(() => {
    document.querySelector("ui-dialog").options = { keyboardDismissDisabled: true };
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.getElementById("field").dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(consumed).toBe(true);
  await hide();
});

test("MODAL-013 reconciliation churn does not duplicate user requests", async () => {
  await mount(std());
  await show();
  await clearLog();
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    for (let i = 0; i < 3; i++) host.options = { backdropDismiss: i % 2 === 0 };
    document.getElementById("dlg").append(document.createElement("span"));
  });
  await page().evaluate(() => Promise.resolve());
  await press("Escape");
  expect(await requests()).toEqual([[false, "escape"]]);
  await expect.poll(async () => (await changes()).length).toBe(1);
});

test("MODAL-013 the backdrop-dismiss attribute updates its option", async () => {
  await mount(std());
  await show();
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await log()).toEqual([]);
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("backdrop-dismiss", ""));
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([[false, "outside-press"]]);
  await expect.poll(async () => (await names()).includes("close")).toBe(true);
  await show();
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("backdrop-dismiss"));
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await log()).toEqual([]);
  await hide();
});

test("MODAL-013 the keyboard-dismiss-disabled attribute updates its option", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("keyboard-dismiss-disabled", ""));
  await press("Escape");
  expect((await state()).open).toBe(true);
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("keyboard-dismiss-disabled"));
  await press("Escape");
  expect((await state()).open).toBe(false);
});

test("MODAL-013 the presence-timeout attribute updates its option", async () => {
  await mount(std(), optionsOn("ui-dialog", `{${NEVER("onEnter")}}`));
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("presence-timeout", "20"));
  await show();
  await suite.advance(20);
  expect(await transition()).toBeNull();
  await hide();
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("presence-timeout"));
  await show();
  await suite.advance(2999);
  expect(await transition()).toBe("entering");
  await suite.advance(1);
  expect(await transition()).toBeNull();
  await hide();
});

test("MODAL-013 the activity attribute updates its option", async () => {
  await mount(std());
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("activity", "loading"));
  expect((await axes())[0]).toBe("loading");
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("activity"));
  expect((await axes())[0]).toBe("idle");
});

test("MODAL-013 the result attribute updates its option", async () => {
  await mount(std());
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("result", "cancelled"));
  expect((await axes())[1]).toBe("cancelled");
  await page().evaluate(() => document.querySelector("ui-dialog").removeAttribute("result"));
  expect((await axes())[1]).toBe("none");
});

test("MODAL-013 default-open is applied once per attachment", async () => {
  await mount(std());
  await show();
  await hide();
  await page().evaluate(() => document.querySelector("ui-dialog").setAttribute("default-open", ""));
  expect((await state()).open).toBe(false);
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    const parent = host.parentElement;
    host.remove();
    parent.prepend(host);
  });
  await expect.poll(async () => (await state()).open).toBe(true);
  await hide();
});

for (const value of ['=""', '="false"']) {
  test(`MODAL-013 boolean attributes use presence semantics (backdrop-dismiss${value})`, async () => {
    await mount(std({ host: `backdrop-dismiss${value}` }));
    await show();
    await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
    expect((await state()).open).toBe(false);
  });
}

test("MODAL-013 the legacy dead attributes are ignored", async () => {
  await mount(std({ host: 'disabled value="x" input-value="y"' }));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await show();
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-013 a title part added later is picked up", async () => {
  await mount(`<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg"><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect(await page().locator("#dlg").getAttribute("aria-labelledby")).toBeNull();
  await page().evaluate(() => {
    const h = document.createElement("h2");
    h.setAttribute("data-ui-part", "title");
    h.textContent = "Added";
    document.getElementById("dlg").prepend(h);
  });
  await expect.poll(() => page().locator("#dlg").getAttribute("aria-labelledby")).not.toBeNull();
  await show();
  await expect(page().getByRole("dialog", { name: "Added" })).toHaveCount(1);
  await hide();
});

test("MODAL-013 a trigger part added later is picked up", async () => {
  await mount(`<ui-dialog id="host"><dialog data-ui-part="dialog" id="dlg" aria-label="d"><input type="text" aria-label="f"></dialog></ui-dialog>`);
  await page().evaluate(() => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = "late-trigger";
    b.setAttribute("data-ui-part", "trigger");
    b.textContent = "Open";
    document.getElementById("host").prepend(b);
  });
  await expect.poll(() => page().locator("#late-trigger").getAttribute("aria-expanded")).toBe("false");
  await pointerPress(page(), page().locator("#late-trigger"));
  expect((await state()).open).toBe(true);
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-014 lifecycle ownership
// ---------------------------------------------------------------------------

test("MODAL-014 removing an open dialog releases every effect", async () => {
  await presenceFixture([NEVER("onEnter")]);
  await show();
  expect((await rootStyle()).y).toBe("hidden");
  await suite.unmount();
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
  expect(await page().evaluate(() => document.querySelectorAll("[aria-hidden]").length)).toBe(0);
  expect(await page().evaluate(() => document.querySelectorAll("dialog[open]").length)).toBe(0);
});

test("MODAL-014 work from a removed instance cannot reach its replacement", async () => {
  await presenceFixture([ENTER, EXIT]);
  await show();
  await hide();
  await show();
  await mount(std());
  const before = await activeId();
  await resolveDeferred("enter1");
  await resolveDeferred("enter2");
  await resolveDeferred("exit1");
  await suite.advance(5000);
  expect(await log()).toEqual([]);
  expect(await transition()).toBeNull();
  expect((await state()).open).toBe(false);
  expect(await activeId()).toBe(before);
});

const moveHost = () =>
  page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    const parent = host.parentElement;
    host.remove();
    parent.prepend(host);
  });

test("MODAL-014 disconnecting an open dialog closes it silently and reconnect starts closed", async () => {
  await mount(std());
  await show();
  await clearLog();
  await moveHost();
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([]);
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
  await show();
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-014 a new attachment applies default-open again", async () => {
  await mount(std({ host: "default-open" }));
  await hide();
  await moveHost();
  await expect.poll(async () => (await state()).open).toBe(true);
  await hide();
});

test("MODAL-014 a new attachment applies the initial controlled intent again", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await state()).open).toBe(false);
  await moveHost();
  await expect.poll(async () => (await state()).open).toBe(true);
  await setOptions("ui-dialog", "{open: false}");
});

test("MODAL-014 adopting an element into another document releases and reacquires", async () => {
  await mount(`<iframe id="frame" title="frame"></iframe>${std({ outside: false })}`);
  await page().evaluate(() => {
    const doc = document.getElementById("frame").contentDocument;
    const host = document.getElementById("host");
    doc.body.append(doc.adoptNode(host));
  });
  await show("#host".replace("#host", "ui-dialog"), undefined).catch(() => undefined);
  const result = await page().evaluate(async () => {
    const frame = document.getElementById("frame");
    const host = frame.contentDocument.getElementById("host");
    await new Promise((resolve) => queueMicrotask(resolve));
    host.show();
    const inner = frame.contentDocument.documentElement.style.overflowY;
    const outer = document.documentElement.style.overflowY;
    const open = frame.contentDocument.getElementById("dlg").open;
    host.hide();
    host.remove();
    return { inner, outer, open, after: frame.contentDocument.documentElement.getAttribute("style") };
  });
  expect(result).toEqual({ inner: "hidden", outer: "", open: true, after: null });
});

test("MODAL-014 a second attachment throws and a replacement is isolated from the old handle", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const first = attachDialog(dialog);
    let message = "";
    try {
      attachDialog(dialog);
    } catch (error) {
      message = String(error.message);
    }
    first.destroy();
    const second = attachDialog(dialog);
    second.show();
    const open = dialog.open;
    second.destroy();
    return { message, open };
  }, BEHAVIOUR);
  expect(result.message).toMatch(/already attached/);
  expect(result.open).toBe(true);
});

test("MODAL-014 an obsolete handle cannot mutate its replacement", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const old = attachDialog(dialog);
    old.destroy();
    const seen = [];
    const fresh = attachDialog(dialog, { onOpenChange: (o) => seen.push(o) });
    old.show();
    const afterShow = dialog.open;
    fresh.show();
    old.hide();
    old.update({ backdropDismiss: true });
    old.refresh();
    const stillOpen = dialog.open;
    fresh.destroy();
    return { afterShow, stillOpen, seen };
  }, BEHAVIOUR);
  expect(result).toEqual({ afterShow: false, stillOpen: true, seen: [true] });
});

test("MODAL-014 destroy is idempotent", async () => {
  await mount(direct());
  const ok = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const handle = attachDialog(document.getElementById("dlg"));
    handle.destroy();
    handle.destroy();
    return true;
  }, BEHAVIOUR);
  expect(ok).toBe(true);
});

test("MODAL-014 destroy while open is silent", async () => {
  await mount(direct());
  const seen = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const seen = [];
    const dialog = document.getElementById("dlg");
    const handle = attachDialog(dialog, { onOpenChange: (o) => seen.push(o) });
    handle.show();
    const closed = new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
    handle.destroy();
    await closed;
    await Promise.resolve();
    return [seen, dialog.open];
  }, BEHAVIOUR);
  // The close event queued by destroy is not observed: only the open was reported.
  expect(seen).toEqual([[true], false]);
});

test("MODAL-014 destroy inside a change handler is allowed", async () => {
  await mount(direct());
  const seen = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const seen = [];
    let handle;
    handle = attachDialog(document.getElementById("dlg"), {
      onOpenChange: (o) => {
        seen.push(o);
        handle.destroy();
      },
    });
    handle.show();
    return seen;
  }, BEHAVIOUR);
  expect(seen).toEqual([true]);
});

test("MODAL-014 removing an open dialog does not drive focus", async () => {
  await mount(std());
  await show("ui-dialog", "#outside-a");
  await page().evaluate(() => document.querySelector("ui-dialog").remove());
  await page().evaluate(() => Promise.resolve());
  expect(await activeId()).not.toBe("outside-a");
});

test("MODAL-014 replacing the dialog part leaves no half-open dialog", async () => {
  await mount(std());
  await show();
  const result = await page().evaluate(async () => {
    const old = document.getElementById("dlg");
    const fresh = document.createElement("dialog");
    fresh.setAttribute("data-ui-part", "dialog");
    fresh.id = "dlg2";
    fresh.setAttribute("aria-label", "New");
    fresh.innerHTML = '<input type="text" aria-label="n">';
    old.replaceWith(fresh);
    await new Promise((resolve) => queueMicrotask(resolve));
    await new Promise((resolve) => queueMicrotask(resolve));
    return { oldOpen: old.open, oldAttr: old.hasAttribute("open"), fresh: fresh.open };
  });
  expect(result).toEqual({ oldOpen: false, oldAttr: false, fresh: false });
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await page().evaluate(() => document.querySelector("ui-dialog").show());
  expect(await page().evaluate(() => document.getElementById("dlg2").open)).toBe(true);
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-015 isolation and conditional restoration
// ---------------------------------------------------------------------------

test("MODAL-015 two instances are independent", async () => {
  await mount(`${std({ id: "a", outside: false })}${std({ id: "b", outside: false })}`);
  await show("#host-a");
  expect(await state("dlg-b")).toMatchObject({ open: false, token: null });
  await press("Escape");
  expect((await state("dlg-a")).open).toBe(false);
  expect((await state("dlg-b")).open).toBe(false);
  await show("#host-b");
  expect(await state("dlg-a")).toMatchObject({ open: false, token: null });
  await press("Escape");
  expect((await state("dlg-b")).open).toBe(false);
  expect((await log()).filter((e) => e.n === "ui-open-change").map((e) => `${e.host}:${e.open}`)).toEqual(["host-a:true", "host-a:false", "host-b:true", "host-b:false"]);
});

test("MODAL-015 a nested ui-dialog's close part is not claimed by its ancestor", async () => {
  await mount(nested());
  await pointerPress(page(), page().locator("#trigger-p"));
  await clearLog();
  await page().evaluate(() => document.getElementById("close-c").click());
  expect((await state("dlg-p")).open).toBe(true);
  expect(await log()).toEqual([]);
  await hide("#host-p");
});

test("MODAL-015 a nested ui-dialog's title is not claimed by its ancestor", async () => {
  await mount(
    `<ui-dialog id="host-p"><button type="button" id="trigger-p" data-ui-part="trigger">Parent</button><dialog data-ui-part="dialog" id="dlg-p"><input id="f" type="text" aria-label="f"><ui-dialog id="host-c"><dialog data-ui-part="dialog" id="dlg-c"><h2 id="title-c" data-ui-part="title">Child</h2></dialog></ui-dialog></dialog></ui-dialog>`,
  );
  expect(await page().locator("#dlg-p").getAttribute("aria-labelledby")).toBe("trigger-p");
  expect(await page().locator("#dlg-c").getAttribute("aria-labelledby")).toBe("title-c");
});

test("MODAL-015 a nested ui-dialog's trigger is not claimed by its ancestor", async () => {
  await mount(nested());
  expect(await page().locator("#trigger-p").getAttribute("aria-controls")).toBe("dlg-p");
  expect(await page().locator("#trigger-c").getAttribute("aria-controls")).toBe("dlg-c");
  await pointerPress(page(), page().locator("#trigger-p"));
  await clearLog();
  await pointerPress(page(), page().locator("#trigger-c"));
  expect(await hostEvents("host-p")).toEqual([]);
  expect(await hostEvents("host-c")).toEqual(["ui-open-request:trigger", "ui-open-change:true"]);
  await hide("#host-c");
  await hide("#host-p");
});

/** Keep references to elements so their state can be read after the host is removed. */
const keepRefs = (...ids) => page().evaluate((ids) => { window.__refs = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)])); }, ids);
const refAttr = (id, name) => page().evaluate(([id, name]) => window.__refs[id].getAttribute(name), [id, name]);
const removeHost = () => page().evaluate(() => document.querySelector("ui-dialog").remove());
const refsCleanup = () => suite.trackHostCleanup(() => page().evaluate(() => delete window.__refs).catch(() => undefined));

test("MODAL-015 destroy keeps a host change to aria-labelledby", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title" id="t">T</h2></dialog></ui-dialog>`);
  await keepRefs("dlg");
  refsCleanup();
  expect(await refAttr("dlg", "aria-labelledby")).toBe("t");
  await page().evaluate(() => window.__refs.dlg.setAttribute("aria-labelledby", "mine"));
  await removeHost();
  expect(await refAttr("dlg", "aria-labelledby")).toBe("mine");
});

test("MODAL-015 destroy keeps a later host write to the trigger's aria-expanded", async () => {
  await mount(std());
  await keepRefs("trigger");
  refsCleanup();
  await page().evaluate(() => window.__refs.trigger.setAttribute("aria-expanded", "mixed"));
  await removeHost();
  expect(await refAttr("trigger", "aria-expanded")).toBe("mixed");
});

test("MODAL-015 destroy keeps a later host data-ui-state on the dialog", async () => {
  await mount(std());
  await keepRefs("dlg");
  refsCleanup();
  await page().evaluate(() => window.__refs.dlg.setAttribute("data-ui-state", "custom"));
  await removeHost();
  expect(await refAttr("dlg", "data-ui-state")).toBe("custom");
});

test("MODAL-015 a host id assigned after a generated one wins", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title" id="t0">T</h2><p data-ui-part="description" id="pd">d</p></dialog></ui-dialog>`);
  await page().evaluate(() => document.getElementById("t0").removeAttribute("id"));
  await keepRefs("dlg");
  refsCleanup();
  await page().evaluate(() => window.__refs.dlg.querySelector("h2").setAttribute("id", "mine"));
  await removeHost();
  expect(await page().evaluate(() => window.__refs.dlg.querySelector("h2").id)).toBe("mine");
});

test("MODAL-015 destroying one instance does not undo another", async () => {
  await mount(`${std({ id: "a", outside: false })}${std({ id: "b", outside: false })}`);
  await show("#host-a");
  await show("#host-b");
  await page().evaluate(() => document.getElementById("host-a").remove());
  await expect.poll(async () => (await state("dlg-b")).modal).toBe(true);
  expect((await rootStyle()).y).toBe("hidden");
  expect((await hiddenOf(["before-fixture"]))["before-fixture"]).toBe("true");
  await hide("#host-b");
  expect((await rootStyle()).attribute).toBeNull();
});

test("MODAL-015 original attributes are restored on destroy", async () => {
  await mount(
    `<ui-dialog><button type="button" id="t" data-ui-part="trigger" aria-expanded="true" aria-controls="old">Open</button><dialog data-ui-part="dialog" id="dlg" aria-labelledby="mine" aria-describedby="theirs"><h2 id="mine">N</h2><p id="theirs">d</p></dialog></ui-dialog>`,
  );
  await keepRefs("t", "dlg");
  refsCleanup();
  await removeHost();
  expect([await refAttr("t", "aria-expanded"), await refAttr("t", "aria-controls"), await refAttr("dlg", "aria-labelledby"), await refAttr("dlg", "aria-describedby")]).toEqual(["true", "old", "mine", "theirs"]);
  expect([await refAttr("dlg", "data-ui-root"), await refAttr("dlg", "data-ui-activity")]).toEqual([null, null]);
});

// ---------------------------------------------------------------------------
// MODAL-016 repeatability on one page
// ---------------------------------------------------------------------------

const SCENARIOS = [
  ["open and Escape", async () => {
    await mount(std());
    await show();
    await press("Escape");
    expect((await state()).open).toBe(false);
  }],
  ["trigger and close part", async () => {
    await mount(std());
    await pointerPress(page(), page().locator("#trigger"));
    await pointerPress(page(), page().locator("#close"));
    expect(await activeId()).toBe("trigger");
  }],
  ["backdrop dismissal", async () => {
    await mount(std({ host: "backdrop-dismiss" }));
    await show();
    await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
    expect((await state()).open).toBe(false);
  }],
  ["removal while open", async () => {
    await mount(std());
    await show();
    await page().evaluate(() => document.querySelector("ui-dialog").remove());
  }],
  ["nested child", async () => {
    await mount(nested());
    await openNested();
    await press("Escape");
    expect((await state("dlg-p")).open).toBe(true);
    await press("Escape");
    expect((await state("dlg-p")).open).toBe(false);
  }],
  ["hook race", async () => {
    await presenceFixture([ENTER, EXIT]);
    await show();
    await hide();
    await show();
    await resolveDeferred("enter1");
    await resolveDeferred("enter2");
    await resolveDeferred("exit1");
    await expect.poll(transition).toBeNull();
    await hide();
  }],
];
async function runScenarios(list) {
  for (const [name, run] of list) {
    await run();
    await suite.unmount();
    await expectReleased(page());
    expect(await rootStyle(), name).toEqual({ attribute: null, x: "", y: "", pad: "" });
  }
}

test("MODAL-016 scenarios pass twice in order on one page", async () => {
  await runScenarios(SCENARIOS);
  await runScenarios(SCENARIOS);
});

test("MODAL-016 scenarios pass in reverse order on one page", async () => {
  await runScenarios([...SCENARIOS].reverse());
});

test("MODAL-016 a fresh instance after many cases is uncontaminated", async () => {
  await runScenarios(SCENARIOS);
  await mount(std());
  await show();
  expect(await page().evaluate(async (url) => (await import(url)).isTopmostModal(document.getElementById("dlg")), BEHAVIOUR)).toBe(true);
  await clearLog();
  await press("Escape");
  expect(await requests()).toEqual([[false, "escape"]]);
  await expect.poll(async () => (await changes()).length).toBe(1);
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
});

test("MODAL-016 repeated open and destroy returns the ledger to the baseline", async () => {
  await mount(direct());
  const late = await lateCallbacks(page());
  await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    for (let i = 0; i < 20; i++) {
      const handle = attachDialog(document.getElementById("dlg"), { backdropDismiss: true });
      handle.show();
      if (i % 2) handle.hide();
      handle.destroy();
    }
  }, BEHAVIOUR);
  await expectReleased(page());
  expect(await lateCallbacks(page())).toBe(late);
});

// ---------------------------------------------------------------------------
// MODAL-101 legacy compatibility
// ---------------------------------------------------------------------------

test("MODAL-101 the five legacy options keep their meaning", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const seen = [];
    const field = document.getElementById("field");
    const handle = attachDialog(dialog, { defaultOpen: true, onOpenChange: (o) => seen.push(o), initialFocus: document.getElementById("close"), backdropDismiss: true, onCancel: () => seen.push("cancel") });
    const focus = document.activeElement.id;
    handle.hide();
    handle.show(document.getElementById("outside-input"));
    handle.hide();
    const restored = document.activeElement.id;
    handle.destroy();
    return { seen, focus, restored, field: !!field };
  }, BEHAVIOUR);
  expect(result).toMatchObject({ seen: [true, false, true, false], focus: "close", restored: "outside-input" });
});

test("MODAL-101 the handle shape is unchanged and refresh samples native state", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const seen = [];
    const handle = attachDialog(dialog, { onOpenChange: (o) => seen.push(o) });
    const shape = ["update", "refresh", "destroy", "show", "hide"].map((k) => typeof handle[k]);
    dialog.showModal();
    handle.refresh();
    handle.refresh();
    await Promise.resolve();
    dialog.close();
    handle.refresh();
    await Promise.resolve();
    handle.destroy();
    return { shape, seen };
  }, BEHAVIOUR);
  expect(result).toEqual({ shape: Array(5).fill("function"), seen: [true, false] });
});

test("MODAL-101 the removed controlled field is ignored", async () => {
  await mount(direct());
  const closed = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const handle = attachDialog(dialog, { controlled: true });
    handle.show();
    dialog.dispatchEvent(new Event("cancel"));
    const open = handle.open;
    handle.hide();
    handle.destroy();
    return open;
  }, BEHAVIOUR);
  expect(closed).toBe(true);
});

test("MODAL-101 a legacy ui-dialog with one part still works", async () => {
  await mount(bare());
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  await show();
  await hide();
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-101 the initial focus still precedes the open notification when nothing is awaited", async () => {
  await mount(std());
  await page().evaluate(() => {
    document.querySelector("ui-dialog").addEventListener("ui-open-change", (e) => { if (e.detail.open) window.__at = document.activeElement.id; });
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__at).catch(() => undefined));
  await show();
  expect(await page().evaluate(() => window.__at)).toBe("field");
  await hide();
});

test("MODAL-101 focus restoration still precedes the close notification", async () => {
  await mount(std());
  await page().evaluate(() => {
    document.querySelector("ui-dialog").addEventListener("ui-open-change", (e) => { if (!e.detail.open) window.__at = document.activeElement.id; });
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__at).catch(() => undefined));
  await pointerPress(page(), page().locator("#trigger"));
  await hide();
  expect(await page().evaluate(() => window.__at)).toBe("trigger");
});

test("MODAL-101 show accepts an optional invoker", async () => {
  await mount(std());
  await show("ui-dialog", "#outside-a");
  await hide();
  expect(await activeId()).toBe("outside-a");
  await page().locator("#outside-input").focus();
  await show();
  await hide();
  expect(await activeId()).toBe("outside-input");
});

// ---------------------------------------------------------------------------
// MODAL-102 controlled open intent
// ---------------------------------------------------------------------------

test("MODAL-102 an initial controlled intent of true opens the dialog", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([true]);
  expect(await requests()).toEqual([]);
  await setOptions("ui-dialog", "{open: false}");
});

test("MODAL-102 an initial controlled intent of false keeps it closed", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: false}"));
  expect((await state()).open).toBe(false);
  expect(await log()).toEqual([]);
});

test("MODAL-102 an ignored request leaves the dialog closed", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: false}"));
  await pointerPress(page(), page().locator("#trigger"));
  expect(await requests()).toEqual([[true, "trigger"]]);
  await suite.advance(10000);
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([]);
});

test("MODAL-102 an accepted open request opens the dialog", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: false}"));
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-request", (e) => (host.options = { open: e.detail.value }));
  });
  await pointerPress(page(), page().locator("#trigger"));
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([true]);
  expect(await requests()).toEqual([[true, "trigger"]]);
  await setOptions("ui-dialog", "{open: false}");
});

const DISMISSALS = [
  ["Escape", "escape", async () => press("Escape")],
  ["an outside press", "outside-press", async () => pointerPressAt(page(), BACKDROP.x, BACKDROP.y)],
  ["the close part", "close-button", async () => pointerPress(page(), page().locator("#close"))],
];
for (const [title, reason, act] of DISMISSALS) {
  test(`MODAL-102 ${title} is a request that the host accepts`, async () => {
    await mount(std(), optionsOn("ui-dialog", "{open: true, backdropDismiss: true}"));
    await clearLog();
    await act();
    expect(await requests()).toEqual([[false, reason]]);
    expect((await state()).open).toBe(true);
    expect(await changes()).toEqual([]);
    await setOptions("ui-dialog", "{open: false, backdropDismiss: true}");
    expect((await state()).open).toBe(false);
    expect(await changes()).toEqual([false]);
  });
}

test("MODAL-102 a refused dismissal leaves the dialog open", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await clearLog();
  await press("Escape");
  await setOptions("ui-dialog", "{open: true}");
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([]);
  await setOptions("ui-dialog", "{open: false}");
});

test("MODAL-102 a newer request replaces the pending one", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await clearLog();
  await pointerPress(page(), page().locator("#close"));
  await press("Escape");
  expect(await requests()).toEqual([[false, "close-button"], [false, "escape"]]);
  await setOptions("ui-dialog", "{open: false}");
  expect(await changes()).toEqual([false]);
});

test("MODAL-102 a stale true intent cannot make the dialog unreachable", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(async () => (await state()).open).toBe(false);
  await clearLog();
  await pointerPress(page(), page().locator("#trigger"));
  expect((await state()).open).toBe(true);
  expect(await requests()).toEqual([]);
  await setOptions("ui-dialog", "{open: false}");
});

test("MODAL-102 commands in controlled mode are requests", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: false}"));
  await show();
  expect(await requests()).toEqual([[true, "command"]]);
  expect((await state()).open).toBe(false);
  await setOptions("ui-dialog", "{open: true}");
  await clearLog();
  await hide();
  expect(await requests()).toEqual([[false, "command"]]);
  expect((await state()).open).toBe(true);
  await setOptions("ui-dialog", "{open: false}");
});

for (const [from, to] of [["{open: true}", "{}"], ["{}", "{open: true}"]]) {
  test(`MODAL-102 the control mode cannot change during an attachment (${from} to ${to})`, async () => {
    await mount(std(), from === "{}" ? undefined : optionsOn("ui-dialog", from));
    const before = (await state()).open;
    await setOptions("ui-dialog", to);
    expect((await state()).open).toBe(before);
    if (before) await setOptions("ui-dialog", "{open: false}");
  });
}

test("MODAL-102 update never emits a request", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: false}"));
  await setOptions("ui-dialog", "{open: true}");
  await setOptions("ui-dialog", "{open: false}");
  expect(await requests()).toEqual([]);
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-102 an open attribute on the element is ignored", async () => {
  await mount(std({ host: "open" }));
  expect((await state()).open).toBe(false);
  expect(await page().locator("ui-dialog").getAttribute("open")).toBe("");
});

const ORIGINALS = [
  ["a trigger click", "{open: false}", async () => pointerPress(page(), page().locator("#trigger")), "click"],
  ["an Escape keydown", "{open: true}", async () => press("Escape"), "keydown"],
  ["an outside pointerup", "{open: true, backdropDismiss: true}", async () => pointerPressAt(page(), BACKDROP.x, BACKDROP.y), "pointerup"],
  ["a close click", "{open: true}", async () => pointerPress(page(), page().locator("#close")), "click"],
];
for (const [title, opts, act, type] of ORIGINALS) {
  test(`MODAL-102 request details carry ${title}`, async () => {
    await mount(std(), optionsOn("ui-dialog", opts));
    await clearLog();
    await act();
    const [request] = (await log()).filter((e) => e.n === "ui-open-request");
    expect(request).toMatchObject({ original: type, cancelable: true, bubbles: true, composed: true });
    await setOptions("ui-dialog", "{open: false}");
  });
}

// ---------------------------------------------------------------------------
// MODAL-103 uncontrolled requests and the event contract
// ---------------------------------------------------------------------------

const refuseRequests = () => page().evaluate(() => document.querySelector("ui-dialog").addEventListener("ui-open-request", (e) => e.preventDefault()));

test("MODAL-103 a cancelled open request keeps the dialog closed", async () => {
  await mount(std());
  await refuseRequests();
  await pointerPress(page(), page().locator("#trigger"));
  expect(await requests()).toEqual([[true, "trigger"]]);
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([]);
});

test("MODAL-103 a cancelled backdrop request keeps the dialog open", async () => {
  await mount(std({ host: "backdrop-dismiss" }));
  await refuseRequests();
  await show();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  expect(await requests()).toEqual([[false, "outside-press"]]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-103 a cancelled close-part request keeps the dialog open", async () => {
  await mount(std());
  await refuseRequests();
  await show();
  await pointerPress(page(), page().locator("#close"));
  expect((await state()).open).toBe(true);
  expect(await changes()).toEqual([true]);
  await hide();
});

for (const [answer, opens] of [[false, false], [true, true], [undefined, true]]) {
  test(`MODAL-103 onOpenRequest returning ${answer} ${opens ? "proceeds" : "cancels"}`, async () => {
    await mount(direct());
    const open = await page().evaluate(async ([url, answer]) => {
      const { attachDialog } = await import(url);
      const handle = attachDialog(document.getElementById("dlg"), { trigger: document.getElementById("trigger"), onOpenRequest: () => answer });
      document.getElementById("trigger").click();
      const open = handle.open;
      handle.destroy();
      return open;
    }, [BEHAVIOUR, answer]);
    expect(open).toBe(opens);
  });
}

test("MODAL-103 uncontrolled commands do not request", async () => {
  await mount(std());
  await show();
  await hide();
  expect(await requests()).toEqual([]);
});

test("MODAL-103 the request event has the registered shape", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  const [request] = (await log()).filter((e) => e.n === "ui-open-request");
  expect(request).toMatchObject({ host: "host", cancelable: true, bubbles: true, composed: true, value: true, reason: "trigger", original: "click" });
  await hide();
});

test("MODAL-103 the change event has the registered shape", async () => {
  await mount(std());
  await page().evaluate(() => {
    window.__shape = [];
    document.querySelector("ui-dialog").addEventListener("ui-open-change", (e) => window.__shape.push([e.cancelable, e.bubbles, e.composed, Object.keys(e.detail)]));
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__shape).catch(() => undefined));
  await show();
  expect(await page().evaluate(() => window.__shape)).toEqual([[false, true, true, ["open"]]]);
  await hide();
});

const REASONS = [
  ["trigger", "{open: false}", async () => pointerPress(page(), page().locator("#trigger"))],
  ["escape", "{open: true}", async () => press("Escape")],
  ["outside-press", "{open: true, backdropDismiss: true}", async () => pointerPressAt(page(), BACKDROP.x, BACKDROP.y)],
  ["close-button", "{open: true}", async () => pointerPress(page(), page().locator("#close"))],
  ["native", "{open: true}", async () => page().evaluate(() => document.getElementById("dlg").requestClose())],
];
for (const [reason, opts, act] of REASONS) {
  test(`MODAL-103 the ${reason} reason comes from its documented source`, async () => {
    await mount(std(), optionsOn("ui-dialog", opts));
    await clearLog();
    await act();
    expect((await log()).filter((e) => e.n === "ui-open-request").map((e) => e.reason)).toEqual([reason]);
    await setOptions("ui-dialog", "{open: false}");
  });
}

// ---------------------------------------------------------------------------
// MODAL-104 trigger relationship
// ---------------------------------------------------------------------------

const expanded = () => page().locator("#trigger").getAttribute("aria-expanded");

test("MODAL-104 the trigger mirrors actual visibility", async () => {
  await mount(std());
  expect(await expanded()).toBe("false");
  expect(await page().locator("#trigger").getAttribute("aria-haspopup")).toBeNull();
  await show();
  expect(await expanded()).toBe("true");
  await press("Escape");
  expect(await expanded()).toBe("false");
  await show();
  await page().evaluate(() => document.getElementById("dlg").close());
  await expect.poll(expanded).toBe("false");
});

test("MODAL-104 a missing dialog id is generated and removed on destroy", async () => {
  await mount(`<ui-dialog><button type="button" id="trigger" data-ui-part="trigger">Open</button><dialog data-ui-part="dialog" aria-label="d"><input type="text" aria-label="f"></dialog></ui-dialog>`);
  const id = await page().locator("#trigger").getAttribute("aria-controls");
  expect(id).toMatch(/^ui-dialog-\d+$/);
  expect(await page().locator("dialog").getAttribute("id")).toBe(id);
  await page().evaluate(() => { window.__d1 = document.querySelector("dialog"); document.querySelector("ui-dialog").remove(); });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__d1).catch(() => undefined));
  expect(await page().evaluate(() => window.__d1.getAttribute("id"))).toBeNull();
});

test("MODAL-104 a host dialog id is used and kept", async () => {
  await mount(std());
  expect(await page().locator("#trigger").getAttribute("aria-controls")).toBe("dlg");
  expect(await page().locator("#dlg").getAttribute("id")).toBe("dlg");
});

test("MODAL-104 the trigger opens from the mouse", async () => {
  await mount(std());
  await pointerPress(page(), page().locator("#trigger"));
  expect(await requests()).toEqual([[true, "trigger"]]);
  await hide();
});

for (const key of ["Enter", "Space"]) {
  test(`MODAL-104 the trigger opens from the keyboard (${key})`, async () => {
    await mount(std());
    await page().locator("#trigger").focus();
    await press(key);
    expect(await requests()).toEqual([[true, "trigger"]]);
    expect((await state()).open).toBe(true);
    await hide();
  });
}

test("MODAL-104 a disabled trigger does nothing", async () => {
  await mount(std());
  await page().evaluate(() => {
    const t = document.getElementById("trigger");
    t.disabled = true;
    t.click();
  });
  expect(await log()).toEqual([]);
  expect((await state()).open).toBe(false);
});

test("MODAL-104 a press the host cancelled does not open", async () => {
  await mount(std(), async (fixture) => {
    await fixture.evaluate((root) => root.querySelector("#trigger").addEventListener("click", (e) => e.preventDefault()));
  });
  await pointerPress(page(), page().locator("#trigger"));
  expect(await log()).toEqual([]);
  expect((await state()).open).toBe(false);
});

test("MODAL-104 a programmatic trigger press while open closes", async () => {
  await mount(std());
  await show();
  await clearLog();
  await page().evaluate(() => document.getElementById("trigger").click());
  expect(await requests()).toEqual([[false, "trigger"]]);
  expect((await state()).open).toBe(false);
});

test("MODAL-104 replacing the trigger while closed rewires without leaving attributes", async () => {
  await mount(std());
  await keepRefs("trigger");
  refsCleanup();
  await page().evaluate(() => {
    const old = document.getElementById("trigger");
    const fresh = document.createElement("button");
    fresh.type = "button";
    fresh.id = "trigger2";
    fresh.setAttribute("data-ui-part", "trigger");
    fresh.textContent = "Second";
    old.replaceWith(fresh);
  });
  await expect.poll(() => page().locator("#trigger2").getAttribute("aria-expanded")).toBe("false");
  expect(await refAttr("trigger", "aria-expanded")).toBeNull();
  await pointerPress(page(), page().locator("#trigger2"));
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-104 replacing the trigger while open closes the dialog silently", async () => {
  await mount(std());
  await show();
  await clearLog();
  await page().evaluate(() => {
    const fresh = document.createElement("button");
    fresh.type = "button";
    fresh.id = "trigger2";
    fresh.setAttribute("data-ui-part", "trigger");
    document.getElementById("trigger").replaceWith(fresh);
  });
  await expect.poll(async () => (await state()).open).toBe(false);
  expect(await changes()).toEqual([]);
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
});

test("MODAL-104 direct attachment can bind and unbind a trigger", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const trigger = document.getElementById("trigger");
    const handle = attachDialog(dialog, { trigger });
    const wired = [trigger.getAttribute("aria-expanded"), trigger.getAttribute("aria-controls")];
    trigger.click();
    const opened = dialog.open;
    handle.hide();
    handle.update({ trigger: null });
    trigger.click();
    const after = [dialog.open, trigger.getAttribute("aria-expanded"), trigger.getAttribute("aria-controls")];
    handle.destroy();
    return { wired, opened, after };
  }, BEHAVIOUR);
  expect(result).toEqual({ wired: ["false", "dlg"], opened: true, after: [false, null, null] });
});

test("MODAL-104 the trigger part is optional", async () => {
  await mount(std({ trigger: false }));
  await page().locator("#outside-a").focus();
  await show();
  await press("Escape");
  expect(await activeId()).toBe("outside-a");
});

// ---------------------------------------------------------------------------
// MODAL-105 naming and description wiring
// ---------------------------------------------------------------------------

const wired = (id = "dlg") => page().evaluate((id) => { const d = document.getElementById(id); return [d.getAttribute("aria-labelledby"), d.getAttribute("aria-describedby"), d.getAttribute("aria-modal")]; }, id);

test("MODAL-105 a title part names the dialog with a generated id", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title">Edit profile</h2><input type="text" aria-label="f"></dialog></ui-dialog>`);
  const [labelledby] = await wired();
  expect(labelledby).toMatch(/^ui-dialog-\d+$/);
  await show();
  await expect(page().getByRole("dialog", { name: "Edit profile" })).toHaveCount(1);
  await keepRefs("dlg");
  refsCleanup();
  await removeHost();
  expect(await page().evaluate(() => [window.__refs.dlg.getAttribute("aria-labelledby"), window.__refs.dlg.querySelector("h2").getAttribute("id")])).toEqual([null, null]);
});

test("MODAL-105 a host id on the title part is used", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title" id="my-title">Edit</h2><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect((await wired())[0]).toBe("my-title");
});

test("MODAL-105 host aria-label beats the title part", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="Mine"><h2 data-ui-part="title">Title</h2></dialog></ui-dialog>`);
  expect((await wired())[0]).toBeNull();
});

test("MODAL-105 host aria-labelledby beats the title part", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-labelledby="x"><h2 data-ui-part="title">Title</h2><span id="x">X</span></dialog></ui-dialog>`);
  expect((await wired())[0]).toBe("x");
});

test("MODAL-105 the trigger names the dialog when nothing else does", async () => {
  await mount(`<ui-dialog><button type="button" data-ui-part="trigger" id="tr">Settings</button><dialog data-ui-part="dialog" id="dlg"><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect((await wired())[0]).toBe("tr");
  await show();
  await expect(page().getByRole("dialog", { name: "Settings" })).toHaveCount(1);
  await hide();
});

test("MODAL-105 an alertdialog is described by its description part", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" role="alertdialog" aria-label="Delete"><p data-ui-part="description">Cannot be undone.</p><button type="button">Cancel</button></dialog></ui-dialog>`);
  expect((await wired())[1]).toMatch(/^ui-dialog-\d+$/);
  await show();
  await expect(page().getByRole("alertdialog", { name: "Delete", description: "Cannot be undone." })).toHaveCount(1);
  await hide();
});

test("MODAL-105 a plain dialog is not auto-described", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="D"><p data-ui-part="description">Text</p></dialog></ui-dialog>`);
  expect((await wired())[1]).toBeNull();
});

test("MODAL-105 a later host label removes the controller's relation", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title">Title</h2><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect((await wired())[0]).not.toBeNull();
  await page().evaluate(() => document.getElementById("dlg").setAttribute("aria-label", "Mine"));
  await expect.poll(async () => (await wired())[0]).toBeNull();
  await show();
  await expect(page().getByRole("dialog", { name: "Mine" })).toHaveCount(1);
  await hide();
});

test("MODAL-105 the naming relation follows the title part", async () => {
  await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg"><h2 data-ui-part="title" id="t1">One</h2><input type="text" aria-label="f"></dialog></ui-dialog>`);
  expect((await wired())[0]).toBe("t1");
  await page().evaluate(() => document.getElementById("t1").remove());
  await expect.poll(async () => (await wired())[0]).toBeNull();
  await page().evaluate(() => {
    const h = document.createElement("h2");
    h.setAttribute("data-ui-part", "title");
    h.id = "t2";
    h.textContent = "Two";
    document.getElementById("dlg").prepend(h);
  });
  await expect.poll(async () => (await wired())[0]).toBe("t2");
});

test("MODAL-105 aria-modal is not written", async () => {
  await mount(std());
  await show();
  expect((await wired())[2]).toBeNull();
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-106 focus option forms
// ---------------------------------------------------------------------------

async function keyboardCycle(close = () => press("Escape")) {
  await page().locator("#trigger").focus();
  await press("Enter");
  expect((await state()).open).toBe(true);
  await close();
}

test("MODAL-106 restoreFocus true restores to the default target", async () => {
  await mount(std(), optionsOn("ui-dialog", "{restoreFocus: true}"));
  await keyboardCycle();
  expect(await activeId()).toBe("trigger");
});

test("MODAL-106 restoreFocus false leaves focus unrestored when the dialog owned it", async () => {
  await mount(std(), optionsOn("ui-dialog", "{restoreFocus: false}"));
  await keyboardCycle();
  expect((await state()).open).toBe(false);
  expect(await activeId()).toBe("body");
});

test("MODAL-106 restoreFocus false moves nothing when focus was not inside", async () => {
  await mount(std(), optionsOn("ui-dialog", "{restoreFocus: false}"));
  await show();
  await page().evaluate(() => {
    document.getElementById("dlg").close();
    document.getElementById("outside-a").focus();
  });
  await expect.poll(async () => (await changes()).length).toBe(2);
  expect(await activeId()).toBe("outside-a");
});

test("MODAL-106 restoreFocus accepts an element", async () => {
  await mount(std(), optionsOn("ui-dialog", "{restoreFocus: element.parentElement.querySelector('#outside-a')}"));
  await keyboardCycle();
  expect(await activeId()).toBe("outside-a");
});

const FUNCTION_FORMS = [
  ["an element", "element.parentElement.querySelector('#outside-a')", "outside-a"],
  ["true", "true", "trigger"],
  ["false", "false", "body"],
  ["null", "null", "body"],
];
for (const [title, returns, expected] of FUNCTION_FORMS) {
  test(`MODAL-106 a restoreFocus function returning ${title}`, async () => {
    await mount(std(), optionsOn("ui-dialog", `{restoreFocus: (details) => { window.__details = [details.modality, details.defaultTarget?.id]; return ${returns}; }}`));
    suite.trackHostCleanup(() => page().evaluate(() => delete window.__details).catch(() => undefined));
    await keyboardCycle();
    expect(await activeId()).toBe(expected);
    expect(await page().evaluate(() => window.__details)).toEqual(["keyboard", "trigger"]);
  });
}

test("MODAL-106 restoreFocus reports the pointer modality", async () => {
  await mount(std(), optionsOn("ui-dialog", "{restoreFocus: (details) => { window.__mod = details.modality; return true; }}"));
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__mod).catch(() => undefined));
  await pointerPress(page(), page().locator("#trigger"));
  await pointerPress(page(), page().locator("#close"));
  expect(await page().evaluate(() => window.__mod)).toBe("pointer");
});

for (const [title, build] of [
  ["a disabled element", "(() => { const b = element.parentElement.querySelector('#outside-a'); b.disabled = true; return b; })()"],
  ["a disconnected element", "document.createElement('button')"],
]) {
  test(`MODAL-106 an unusable restoreFocus target (${title}) is skipped`, async () => {
    await mount(std(), optionsOn("ui-dialog", `{restoreFocus: () => ${build}}`));
    await keyboardCycle();
    expect(await activeId()).not.toBe("outside-a");
    expect((await state()).open).toBe(false);
  });
}

for (const [title, returns] of [
  ["null", "null"],
  ["a disconnected element", "document.createElement('button')"],
  ["an element outside the dialog", "element.parentElement.querySelector('#outside-input')"],
]) {
  test(`MODAL-106 an initialFocus function returning ${title} falls through to the defaults`, async () => {
    await mount(std(), optionsOn("ui-dialog", `{initialFocus: () => ${returns}}`));
    await show();
    expect(await activeId()).toBe("field");
    await hide();
  });
}

test("MODAL-106 a native autofocus descendant is respected", async () => {
  await mount(std({ inside: '<input id="auto" type="text" aria-label="Auto" autofocus>' }));
  await show();
  expect(await activeId()).toBe("auto");
  await hide();
});

const NOT_RENDERED = [
  ["a hidden field", '<input id="skip" type="text" aria-label="s" hidden><input id="ok" type="text" aria-label="o">'],
  ["an inert field", '<div inert><input id="skip" type="text" aria-label="s"></div><input id="ok" type="text" aria-label="o">'],
  ["a disabled field", '<input id="skip" type="text" aria-label="s" disabled><input id="ok" type="text" aria-label="o">'],
];
for (const [title, content] of NOT_RENDERED) {
  test(`MODAL-106 ${title} is not a focus candidate`, async () => {
    await mount(`<ui-dialog><dialog data-ui-part="dialog" id="dlg" aria-label="d"><div data-ui-part="content">${content}</div></dialog></ui-dialog>`);
    await show();
    expect(await activeId()).toBe("ok");
    await hide();
  });
}

test("MODAL-106 focus entry is deferred while entering", async () => {
  await presenceFixture([ENTER]);
  await show();
  expect(await activeId()).toBe("close");
  await resolveDeferred("enter1");
  await expect.poll(activeId).toBe("field");
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-107 descendants and the modal registry
// ---------------------------------------------------------------------------

for (const how of ["hide", "close"]) {
  test(`MODAL-107 closing a parent (${how}) closes its open child dialogs`, async () => {
    await mount(nested());
    await openNested();
    if (how === "hide") await hide("#host-p");
    else await page().evaluate(() => document.getElementById("dlg-p").close());
    await expect.poll(async () => (await state("dlg-c")).open).toBe(false);
    await expect.poll(async () => (await hostEvents("host-c")).length).toBe(1);
    expect(await hostEvents("host-c")).toEqual(["ui-open-change:false"]);
    expect(await hostEvents("host-p")).toEqual(["ui-open-change:false"]);
    const hit = await page().evaluate(() => {
      const b = document.getElementById("outside-input").getBoundingClientRect();
      return document.elementFromPoint(b.left + 2, b.top + 2)?.id;
    });
    expect(hit).toBe("outside-input");
  });
}

test("MODAL-107 destroying a parent closes its open descendants", async () => {
  await mount(`<dialog id="parent" aria-label="P"><input id="pf" type="text" aria-label="p"><dialog id="child" aria-label="C"><input type="text" aria-label="c"></dialog></dialog><input id="outside-input" type="text" aria-label="o">`);
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const parent = document.getElementById("parent");
    const handle = attachDialog(parent);
    handle.show();
    document.getElementById("child").showModal();
    handle.destroy();
    const b = document.getElementById("outside-input").getBoundingClientRect();
    return { parent: parent.open, child: document.getElementById("child").open, hit: document.elementFromPoint(b.left + 2, b.top + 2)?.id };
  }, BEHAVIOUR);
  expect(result).toEqual({ parent: false, child: false, hit: "outside-input" });
});

const topmost = (id) => page().evaluate(async ([url, id]) => (await import(url)).isTopmostModal(document.getElementById(id)), [BEHAVIOUR, id]);

test("MODAL-107 the modal stack reports the innermost open modal (nested)", async () => {
  await mount(nested());
  expect([await topmost("dlg-p"), await topmost("dlg-c")]).toEqual([false, false]);
  await pointerPress(page(), page().locator("#trigger-p"));
  expect([await topmost("dlg-p"), await topmost("dlg-c")]).toEqual([true, false]);
  await pointerPress(page(), page().locator("#trigger-c"));
  expect([await topmost("dlg-p"), await topmost("dlg-c")]).toEqual([false, true]);
  await hide("#host-c");
  expect([await topmost("dlg-p"), await topmost("dlg-c")]).toEqual([true, false]);
  await hide("#host-p");
});

test("MODAL-107 the modal stack reports siblings in opening order", async () => {
  await mount(`${std({ id: "a", outside: false })}${std({ id: "b", outside: false })}`);
  await show("#host-a");
  await show("#host-b");
  expect([await topmost("dlg-a"), await topmost("dlg-b")]).toEqual([false, true]);
  await hide("#host-b");
  expect([await topmost("dlg-a"), await topmost("dlg-b")]).toEqual([true, false]);
  await hide("#host-a");
});

test("MODAL-107 a destroyed dialog is not topmost", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog, isTopmostModal } = await import(url);
    const dialog = document.getElementById("dlg");
    const handle = attachDialog(dialog);
    handle.show();
    const during = isTopmostModal(dialog);
    handle.destroy();
    return [during, isTopmostModal(dialog)];
  }, BEHAVIOUR);
  expect(result).toEqual([true, false]);
});

test("MODAL-107 the modal stack follows opening order when closed out of order", async () => {
  await mount(`${std({ id: "a", outside: false })}${std({ id: "b", outside: false })}${std({ id: "c", outside: false })}`);
  for (const id of ["a", "b", "c"]) await show(`#host-${id}`);
  const tops = async () => [await topmost("dlg-a"), await topmost("dlg-b"), await topmost("dlg-c")];
  expect(await tops()).toEqual([false, false, true]);
  await page().evaluate(() => document.getElementById("dlg-b").close());
  await expect.poll(async () => (await state("dlg-b")).open).toBe(false);
  expect(await tops()).toEqual([false, false, true]);
  await press("Escape");
  await expect.poll(async () => (await tops())[0]).toBe(true);
  expect((await state("dlg-a")).open).toBe(true);
  await hide("#host-a");
});

// ---------------------------------------------------------------------------
// MODAL-108 public projections
// ---------------------------------------------------------------------------

test("MODAL-108 readiness is projected on the element only", async () => {
  await mount(`<ui-dialog id="host"></ui-dialog>`);
  await expect(host()).toHaveAttribute("data-ui-ready", "false");
  await page().evaluate(() => (document.getElementById("host").innerHTML = '<dialog data-ui-part="dialog" id="dlg" aria-label="d"></dialog>'));
  await expect(host()).toHaveAttribute("data-ui-ready", "true");
  expect(await page().locator("#dlg").getAttribute("data-ui-ready")).toBeNull();
});

test("MODAL-108 the open token is projected on the dialog only", async () => {
  await mount(std());
  await show();
  const tokens = await page().evaluate(() => ["host", "trigger", "dlg", "close"].map((id) => document.getElementById(id).getAttribute("data-ui-state")));
  expect(tokens).toEqual([null, null, "open", null]);
  await hide();
  expect((await state()).token).toBeNull();
});

test("MODAL-108 the controller writes only its documented attributes", async () => {
  await mount(std());
  const names = (id) => page().evaluate((id) => [...document.getElementById(id).attributes].map((a) => a.name).sort(), id);
  expect(await names("dlg")).toEqual(["aria-labelledby", "data-ui-activity", "data-ui-part", "data-ui-result", "data-ui-root", "id"]);
  expect(await names("trigger")).toEqual(["aria-controls", "aria-expanded", "data-ui-part", "id", "type"]);
  await show();
  expect(await names("dlg")).toEqual(["aria-labelledby", "data-ui-activity", "data-ui-part", "data-ui-result", "data-ui-root", "data-ui-state", "id", "open"]);
  await hide();
});

test("MODAL-108 the transition phase uses the registered extension", async () => {
  await presenceFixture([ENTER, EXIT]);
  await page().evaluate(() => {
    window.__phases = [];
    const dialog = document.getElementById("dlg");
    const mo = new MutationObserver(() => window.__phases.push([dialog.getAttribute("data-ui-transition"), dialog.getAttribute("data-ui-state")]));
    mo.observe(dialog, { attributes: true, attributeFilter: ["data-ui-transition"] });
    window.__mo = mo;
  });
  suite.trackHostCleanup(() => page().evaluate(() => { window.__mo?.disconnect(); delete window.__mo; delete window.__phases; }).catch(() => undefined));
  await show();
  await resolveDeferred("enter1");
  await expect.poll(transition).toBeNull();
  await hide();
  await resolveDeferred("exit1");
  await expect.poll(transition).toBeNull();
  const phases = await page().evaluate(() => window.__phases.map(([p]) => p).filter(Boolean));
  expect(new Set(phases)).toEqual(new Set(["entering", "exiting"]));
});

test("MODAL-108 destroy removes every projection", async () => {
  await mount(std());
  await show();
  await keepRefs("dlg", "trigger", "host");
  refsCleanup();
  await removeHost();
  const left = await page().evaluate(() => [...window.__refs.dlg.attributes].map((a) => a.name).filter((n) => n.startsWith("data-ui-") && n !== "data-ui-part"));
  expect(left).toEqual([]);
  expect(await refAttr("trigger", "aria-expanded")).toBeNull();
  expect(await refAttr("host", "id")).toBe("host");
});

// ---------------------------------------------------------------------------
// MODAL-109 option validation
// ---------------------------------------------------------------------------

const INVALID_VALUES = [
  ["defaultOpen", "'yes'"],
  ["open", "'yes'"],
  ["backdropDismiss", "1"],
  ["keyboardDismissDisabled", "'x'"],
  ["onOpenChange", "'f'"],
  ["onOpenRequest", "1"],
  ["onCancel", "'f'"],
  ["shouldCloseOnInteractOutside", "true"],
  ["onEnter", "{}"],
  ["onExit", "[]"],
  ["initialFocus", "5"],
  ["restoreFocus", "'a'"],
  ["trigger", "{}"],
  ["invoker", "'x'"],
  ["presenceTimeout", "-1"],
  ["presenceTimeout", "NaN"],
  ["presenceTimeout", "Infinity"],
  ["presenceTimeout", "'5'"],
  ["activity", "'busy'"],
  ["result", "'x'"],
];
INVALID_VALUES.forEach(([option, value], index) => {
  test(`MODAL-109 direct attachment rejects an invalid ${option} (${index})`, async () => {
    await mount(direct());
    const result = await page().evaluate(
      async ([url, option, value]) => {
        const { attachDialog } = await import(url);
        const dialog = document.getElementById("dlg");
        let message = "";
        try {
          attachDialog(dialog, { [option]: new Function(`return ${value}`)() });
        } catch (error) {
          message = `${error.name}: ${error.message}`;
        }
        const handle = attachDialog(dialog);
        handle.show();
        const open = handle.open;
        handle.destroy();
        return { message, open };
      },
      [BEHAVIOUR, option, value],
    );
    expect(result.message).toMatch(new RegExp(`^TypeError: .*${option}`));
    expect(result.open).toBe(true);
  });
});

test("MODAL-109 an invalid update leaves the attachment unchanged", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    const handle = attachDialog(dialog, { backdropDismiss: false });
    handle.show();
    let threw = false;
    try {
      handle.update({ backdropDismiss: "x" });
    } catch {
      threw = true;
    }
    const stillOpen = handle.open;
    handle.update({ backdropDismiss: true });
    handle.hide();
    handle.destroy();
    return { threw, stillOpen };
  }, BEHAVIOUR);
  expect(result).toEqual({ threw: true, stillOpen: true });
});

for (const [attr, value] of [["presence-timeout", "-1"], ["presence-timeout", "abc"], ["presence-timeout", ""], ["activity", "busy"], ["result", "x"]]) {
  test(`MODAL-109 an invalid ${attr} attribute value (${JSON.stringify(value)}) is ignored`, async () => {
    await mount(std({ host: `${attr}="${value}"` }));
    await expect(host()).toHaveAttribute("data-ui-ready", "true");
    expect(await axes()).toEqual(["idle", "none"]);
    await show();
    expect((await state()).open).toBe(true);
    await hide();
  });
}

test("MODAL-109 an invalid options property is reported and the previous snapshot stays in force", async () => {
  await mount(std(), optionsOn("ui-dialog", "{keyboardDismissDisabled: true}"));
  const outcome = await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    try {
      host.options = { presenceTimeout: -1 };
    } catch (error) {
      return [error.name, JSON.stringify(host.options)];
    }
    return null;
  });
  expect(outcome).toEqual(["TypeError", '{"keyboardDismissDisabled":true}']);
  await show();
  await press("Escape");
  expect((await state()).open).toBe(true);
  await hide();
});

// ---------------------------------------------------------------------------
// MODAL-110 native openers, non-modal dialogs and platform dismissal
// ---------------------------------------------------------------------------

test("MODAL-110 a native showModal is observed and fully managed", async () => {
  await mount(std());
  await page().evaluate(() => document.getElementById("dlg").showModal());
  await expect.poll(async () => (await changes()).length).toBe(1);
  expect(await state()).toMatchObject({ open: true, token: "open" });
  expect((await rootStyle()).y).toBe("hidden");
  expect(await requests()).toEqual([]);
  await press("Escape");
  expect(await requests()).toEqual([[false, "escape"]]);
  expect((await state()).open).toBe(false);
});

test("MODAL-110 a non-modal open dialog is not treated as open", async () => {
  await mount(std());
  await page().evaluate(() => document.getElementById("dlg").show());
  await page().evaluate(() => Promise.resolve());
  expect(await state()).toMatchObject({ open: true, modal: false, token: null });
  expect(await changes()).toEqual([]);
  expect((await rootStyle()).attribute).toBeNull();
  await show();
  expect(await state()).toMatchObject({ modal: false, token: null });
  expect(await changes()).toEqual([]);
  await page().evaluate(() => document.getElementById("dlg").close());
});

test("MODAL-110 attaching to an already open modal adopts it", async () => {
  await mount(direct());
  const result = await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const dialog = document.getElementById("dlg");
    dialog.showModal();
    const before = document.activeElement.id;
    const seen = [];
    const handle = attachDialog(dialog, { onOpenChange: (o) => seen.push(o) });
    await Promise.resolve();
    const adopted = { token: dialog.getAttribute("data-ui-state"), lock: document.documentElement.style.overflowY, focus: document.activeElement.id === before };
    handle.hide();
    handle.destroy();
    return { seen, adopted };
  }, BEHAVIOUR);
  expect(result).toEqual({ seen: [true, false], adopted: { token: "open", lock: "hidden", focus: true } });
});

test("MODAL-110 a host-authored closedby=any dismissal is observed", async () => {
  // PLATFORM: closedby="any" lets the platform light-dismiss; the controller observes it as a native close.
  await mount(std({ dialog: 'closedby="any"' }));
  await pointerPress(page(), page().locator("#trigger"));
  await clearLog();
  await pointerPressAt(page(), BACKDROP.x, BACKDROP.y);
  await expect.poll(async () => (await changes()).length).toBe(1);
  expect(await changes()).toEqual([false]);
  expect(await requests()).toEqual([]);
  expect((await state()).open).toBe(false);
});

test("MODAL-110 a method=dialog form submission is observed as a native close", async () => {
  await mount(std({ inside: '<form method="dialog"><button type="submit" id="save">Save</button></form>' }));
  await show();
  await clearLog();
  await pointerPress(page(), page().locator("#save"));
  await expect.poll(async () => (await changes()).length).toBe(1);
  expect(await requests()).toEqual([]);
  expect((await state()).open).toBe(false);
});

test("MODAL-110 removing the open attribute does not leave controller effects behind", async () => {
  // PLATFORM QUIRK: the engines keep the dialog modal after its open attribute is removed.
  await mount(std());
  await show();
  await page().evaluate(() => document.getElementById("dlg").removeAttribute("open"));
  await expect.poll(async () => (await changes()).length).toBe(2);
  expect(await rootStyle()).toEqual({ attribute: null, x: "", y: "", pad: "" });
});

// ---------------------------------------------------------------------------
// MODAL-111 reentrancy
// ---------------------------------------------------------------------------

test("MODAL-111 hide inside the open handler is queued", async () => {
  await mount(std());
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-change", (e) => e.detail.open && host.hide());
  });
  await show();
  await expect.poll(async () => (await changes()).length).toBe(2);
  expect(await changes()).toEqual([true, false]);
  expect((await state()).open).toBe(false);
});

test("MODAL-111 show inside the close handler reopens once", async () => {
  await mount(std());
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    let again = true;
    host.addEventListener("ui-open-change", (e) => {
      if (!e.detail.open && again) {
        again = false;
        host.show();
      }
    });
  });
  await show();
  await hide();
  expect(await changes()).toEqual([true, false, true]);
  expect((await state()).open).toBe(true);
  await hide();
});

test("MODAL-111 an update inside a request handler is queued", async () => {
  await mount(std(), optionsOn("ui-dialog", "{open: true}"));
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-request", () => (host.options = { open: false }));
  });
  await press("Escape");
  expect((await state()).open).toBe(false);
  expect(await changes()).toEqual([true, false]);
});

test("MODAL-111 destroy inside a request handler stops cleanly", async () => {
  await mount(std());
  await show();
  await page().evaluate(() => {
    const host = document.querySelector("ui-dialog");
    host.addEventListener("ui-open-request", () => host.remove());
  });
  await clearLog();
  await press("Escape");
  expect(await changes()).toEqual([]);
  expect(await page().evaluate(() => document.querySelectorAll("dialog[open]").length)).toBe(0);
});

test("MODAL-111 two dismissals in one task close once (simulated Escape)", async () => {
  // SIMULATION: a synthetic Escape follows a real close-part click in the same task.
  await mount(std());
  await show();
  await clearLog();
  await page().evaluate(() => {
    document.getElementById("close").click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(await requests()).toEqual([[false, "close-button"]]);
  await expect.poll(async () => (await changes()).length).toBe(1);
});

// ---------------------------------------------------------------------------
// MODAL-112 reusable surface
// ---------------------------------------------------------------------------

test("MODAL-112 the behaviour module exposes the reusable surface without side effects", async () => {
  await mount(bare());
  const result = await page().evaluate(async (url) => {
    const before = customElements.get("ui-dialog");
    const mod = await import(url);
    return { keys: Object.keys(mod).sort(), same: customElements.get("ui-dialog") === before, reasons: mod.OPEN_REASONS };
  }, BEHAVIOUR);
  expect(result.keys).toEqual(["OPEN_REASONS", "attachDialog", "isTopmostModal"]);
  expect(result.same).toBe(true);
  expect(result.reasons).toEqual(["trigger", "command", "escape", "outside-press", "close-button", "native"]);
});

test("MODAL-112 a dependant can compose the protocol through the direct API", async () => {
  await mount(
    `<button type="button" id="open-1">Open drawer</button><dialog id="drawer" class="ui-drawer" aria-label="Drawer"><input id="d-field" type="text" aria-label="D"><button type="button" id="open-2">Pick</button><dialog id="picker" aria-label="Picker"><input id="p-field" type="text" aria-label="P"></dialog></dialog>`,
  );
  await page().evaluate(async (url) => {
    const { attachDialog } = await import(url);
    const drawer = attachDialog(document.getElementById("drawer"), { trigger: document.getElementById("open-1") });
    const picker = attachDialog(document.getElementById("picker"), { trigger: document.getElementById("open-2"), keyboardDismissDisabled: false });
    window.__handles = [drawer, picker];
  }, BEHAVIOUR);
  await pointerPress(page(), page().locator("#open-1"));
  expect(await activeId()).toBe("d-field");
  await pointerPress(page(), page().locator("#open-2"));
  expect(await activeId()).toBe("p-field");
  await press("Escape");
  expect((await state("picker")).open).toBe(false);
  expect((await state("drawer")).open).toBe(true);
  expect(await activeId()).toBe("open-2");
  await press("Escape");
  expect((await state("drawer")).open).toBe(false);
  expect(await activeId()).toBe("open-1");
  await page().evaluate(() => { for (const h of window.__handles) h.destroy(); delete window.__handles; });
});
