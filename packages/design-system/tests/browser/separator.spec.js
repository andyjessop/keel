// Separator family suite (contract `separator`, revision 1). Requirement IDs
// SEPARATOR-001 to SEPARATOR-005 are the brief's. Each case title starts with its
// requirement ID. The family has no custom element and no controller: every case
// renders the markup that the built `separatorMarkup` returns (or the same markup
// written by hand) into the harness fixture, and asserts exact observable values.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { pointerPress } from "./support/input.js";

const BEHAVIOUR = "/build/behaviours/separator.js";

// Native-only family: nothing is imported as an element, so no entry and no tag.
const suite = componentFile(test, {
  scripted: false,
});

// Every registered ui-* event name (src/internal/events.ts).
const UI_EVENTS = [
  "ui-value-request", "ui-value-change", "ui-input-request", "ui-expanded-request", "ui-expanded-change",
  "ui-focus-request", "ui-sort-request", "ui-open-request", "ui-open-change", "ui-action", "ui-press",
  "ui-remove-request", "ui-load-more", "ui-files", "ui-drag-start", "ui-drag-move", "ui-drag-end",
  "ui-drop-enter", "ui-drop-move", "ui-drop-exit", "ui-drop-activate", "ui-drop", "ui-column-resize",
  "ui-toast-change", "ui-view-change", "ui-submit-request",
];

const page = () => suite.page;

/** Runs separatorMarkup in the page and returns its result as plain data. */
const markupFor = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { separatorMarkup } = await import(url);
    return separatorMarkup(options);
  }, { url: BEHAVIOUR, options });

/** The outerHTML a host would produce from separatorMarkup. */
const markupHtml = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { separatorMarkup } = await import(url);
    const { element, attributes } = separatorMarkup(options);
    const node = document.createElement(element);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node.outerHTML;
  }, { url: BEHAVIOUR, options });

/** The error name and message that separatorMarkup throws for these options, or null. */
const markupError = (options) =>
  page().evaluate(async ({ url, options }) => {
    const { separatorMarkup } = await import(url);
    try {
      separatorMarkup(options);
      return null;
    } catch (error) {
      return { name: error.name, message: error.message };
    }
  }, { url: BEHAVIOUR, options });

/** Mounts the markup a host would produce, as the only child of the fixture. */
async function mountSeparator(options) {
  await suite.mount(await markupHtml(options));
}

/** The separator element as the fixture holds it: tag, role and orientation attribute. */
const describeSeparator = (index = 0) =>
  page().evaluate((n) => {
    const el = document.querySelectorAll("#fixture > *")[n];
    return {
      tag: el.tagName,
      role: el.getAttribute("role"),
      orientation: el.getAttribute("aria-orientation"),
    };
  }, index);

/** Every ui-* event dispatched anywhere in the document, recorded from now on. */
async function recordUiEvents() {
  await page().evaluate((names) => {
    const log = [];
    const handler = (event) => log.push(event.type);
    for (const name of names) document.addEventListener(name, handler, true);
    window.__separatorEvents = {
      log,
      remove: () => { for (const name of names) document.removeEventListener(name, handler, true); },
    };
  }, UI_EVENTS);
  suite.trackHostCleanup(() =>
    page().evaluate(() => { window.__separatorEvents?.remove(); delete window.__separatorEvents; }));
}
const uiEventsSeen = () => page().evaluate(() => window.__separatorEvents.log.slice());

// Variant loops. Each entry is [label, options].
const HORIZONTAL_VARIANTS = [
  ["hr", {}],
  ["div", { elementType: "div" }],
  ["vertical div", { elementType: "div", orientation: "vertical" }],
];
const VERTICAL_VARIANTS = [
  ["default element", { orientation: "vertical" }],
  ["hr element", { elementType: "hr", orientation: "vertical" }],
  ["div element", { elementType: "div", orientation: "vertical" }],
];
const DECORATIVE_VARIANTS = [
  ["hr", { decorative: true }],
  ["vertical div", { decorative: true, orientation: "vertical" }],
  ["horizontal div", { decorative: true, elementType: "div" }],
];

/**
 * Registers one case per variant row. Playwright's test object has no `.each`, so the loop
 * is explicit. The title format's %s is replaced with the row's label.
 */
function eachVariant(rows, titleFormat, body) {
  for (const [label, options] of rows) {
    test(titleFormat.replace("%s", label), () => body(options));
  }
}

// ---------------------------------------------------------------------------
// SEPARATOR-001 semantics of the horizontal and vertical variants
// ---------------------------------------------------------------------------

test("SEPARATOR-001 (a) a horizontal hr has no role or orientation attribute and is one separator", async () => {
  await mountSeparator({});
  expect(await describeSeparator()).toEqual({ tag: "HR", role: null, orientation: null });
  await expect(page().getByRole("separator")).toHaveCount(1);
});

eachVariant(
  VERTICAL_VARIANTS,
  "SEPARATOR-001 (b) a vertical separator (%s) is a div with role separator and aria-orientation vertical",
  async (options) => {
    await mountSeparator(options);
    expect(await describeSeparator()).toEqual({ tag: "DIV", role: "separator", orientation: "vertical" });
    await expect(page().getByRole("separator")).toHaveCount(1);
  },
);

test("SEPARATOR-001 (c) a horizontal div has role separator and no aria-orientation, because horizontal is the default", async () => {
  await mountSeparator({ elementType: "div" });
  expect(await describeSeparator()).toEqual({ tag: "DIV", role: "separator", orientation: null });
  await expect(page().getByRole("separator")).toHaveCount(1);
});

test("SEPARATOR-001 (d) an omitted orientation renders exactly the same markup as an explicit horizontal one", async () => {
  expect(await markupHtml({})).toBe("<hr>");
  expect(await markupHtml({ orientation: "horizontal" })).toBe("<hr>");
});

test("SEPARATOR-001 (e) an aria-label on a horizontal hr becomes its accessible name", async () => {
  await mountSeparator({ "aria-label": "Section break" });
  await expect(page().getByRole("separator", { name: "Section break" })).toHaveCount(1);
});

test("SEPARATOR-001 (f) labelling props pass through unchanged and nothing else is written", async () => {
  expect(await markupFor({
    "aria-label": "Section",
    "aria-labelledby": "heading-1",
    "aria-describedby": "note-1",
    "aria-details": "details-1",
  })).toEqual({
    element: "hr",
    attributes: {
      "aria-label": "Section",
      "aria-labelledby": "heading-1",
      "aria-describedby": "note-1",
      "aria-details": "details-1",
    },
  });
});

// ---------------------------------------------------------------------------
// SEPARATOR-002 not a Tab stop, no activation and no owned state
// ---------------------------------------------------------------------------

// Engine difference (measured in the WebKit run, same as button.spec.js): WebKit on macOS does not
// put buttons in the Tab order, and Safari reaches the next button with Option+Tab. The assertion
// is the same in every engine: the next focusable control after the first button is the second.
const NEXT_CONTROL_KEY = () => (test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");

eachVariant(
  HORIZONTAL_VARIANTS,
  "SEPARATOR-002 (a) Tab moves from the first button past a %s separator to the second button",
  async (options) => {
    const separator = await markupHtml(options);
    await suite.mount(`<button id="first">First</button>${separator}<button id="second">Second</button>`);
    await page().locator("#first").focus();
    await page().keyboard.press(NEXT_CONTROL_KEY());
    await expect(page().locator("#second")).toBeFocused();
  },
);

test("SEPARATOR-002 (b) pressing the separator does not give it focus; focus leaves the button that had it", async () => {
  await suite.mount(`<button id="before">Before</button>${await markupHtml({})}`);
  await page().locator("#before").focus();
  await pointerPress(page(), page().locator("#fixture hr"));
  expect(await page().evaluate(() => document.activeElement.tagName)).toBe("BODY");
  expect(await page().evaluate(() => document.querySelector("#fixture hr").hasAttribute("tabindex"))).toBe(false);
});

test("SEPARATOR-002 (c) pressing the separator writes no data-ui attribute and dispatches no ui event", async () => {
  await recordUiEvents();
  await mountSeparator({});
  await pointerPress(page(), page().locator("#fixture hr"));
  expect(await page().evaluate(() => document.querySelector("#fixture hr").getAttributeNames()
    .filter((name) => name.startsWith("data-ui")))).toEqual([]);
  expect(await uiEventsSeen()).toEqual([]);
});

test("SEPARATOR-002 (d) calling focus() on the separator leaves it unfocused, because it is not focusable", async () => {
  await mountSeparator({});
  expect(await page().evaluate(() => {
    const hr = document.querySelector("#fixture hr");
    hr.focus();
    return document.activeElement === hr;
  })).toBe(false);
});

// ---------------------------------------------------------------------------
// SEPARATOR-003 decorative separators are removed from the accessibility tree
// ---------------------------------------------------------------------------

eachVariant(
  DECORATIVE_VARIANTS,
  "SEPARATOR-003 (a) a decorative %s separator is absent from the accessibility tree and keeps role none",
  async (options) => {
    await mountSeparator(options);
    await expect(page().getByRole("separator")).toHaveCount(0);
    expect(await page().evaluate(() => document.querySelectorAll("#fixture > *").length)).toBe(1);
    expect((await describeSeparator()).role).toBe("none");
  },
);

test("SEPARATOR-003 (b) the same horizontal hr without decorative is exposed, so the zero count in (a) comes from the decorative option", async () => {
  await mountSeparator({});
  await expect(page().getByRole("separator")).toHaveCount(1);
});

test("SEPARATOR-003 (c) a decorative separator with a label is rejected, because a name on a removed role is contradictory", async () => {
  expect(await markupError({ decorative: true, "aria-label": "Section" })).toEqual({
    name: "TypeError",
    message: "A decorative separator cannot also set aria-label",
  });
});

// ---------------------------------------------------------------------------
// SEPARATOR-004 embedding in menus, toolbars and document content
// ---------------------------------------------------------------------------

test("SEPARATOR-004 (a) a horizontal separator inside a menu keeps the menu's two menu items", async () => {
  const separator = await markupHtml({});
  await suite.mount(
    `<div role="menu" aria-label="Actions"><div role="menuitem">Copy</div>${separator}<div role="menuitem">Paste</div></div>`,
  );
  await expect(page().getByRole("menu", { name: "Actions" }).getByRole("menuitem")).toHaveCount(2);
  await expect(page().getByRole("menu", { name: "Actions" }).getByRole("separator")).toHaveCount(1);
});

test("SEPARATOR-004 (b) a vertical separator inside a toolbar keeps the buttons and is vertical", async () => {
  const separator = await markupHtml({ orientation: "vertical" });
  await suite.mount(
    `<div role="toolbar" aria-label="Format"><button>Bold</button>${separator}<button>Italic</button></div>`,
  );
  await expect(page().getByRole("toolbar", { name: "Format" }).getByRole("button")).toHaveCount(2);
  const toolbarSeparator = page().getByRole("toolbar", { name: "Format" }).getByRole("separator");
  await expect(toolbarSeparator).toHaveCount(1);
  await expect(toolbarSeparator).toHaveAttribute("aria-orientation", "vertical");
});

test("SEPARATOR-004 (c) a horizontal hr between paragraphs in an article is one separator inside that article", async () => {
  const separator = await markupHtml({});
  await suite.mount(`<article aria-label="Report"><p>Opening</p>${separator}<p>Closing</p></article>`);
  await expect(page().getByRole("article", { name: "Report" }).getByRole("separator")).toHaveCount(1);
  await expect(page().getByText("Closing", { exact: true })).toHaveCount(1);
});

test("SEPARATOR-004 (d) a list keeps its items when a separator item is written as li role separator", async () => {
  await suite.mount(`<ul aria-label="Steps"><li>One</li><li role="separator"></li><li>Two</li></ul>`);
  await expect(page().getByRole("list", { name: "Steps" }).getByRole("listitem")).toHaveCount(2);
  await expect(page().getByRole("list", { name: "Steps" }).getByRole("separator")).toHaveCount(1);
});

// ---------------------------------------------------------------------------
// SEPARATOR-005 repeated and reordered runs on one page return to the baseline
// ---------------------------------------------------------------------------

test("SEPARATOR-005 (a) rendering the same variant twice on one page gives identical markup", async () => {
  await mountSeparator({ orientation: "vertical" });
  const first = await page().evaluate(() => document.querySelector("#fixture").innerHTML);
  await mountSeparator({ orientation: "vertical" });
  const second = await page().evaluate(() => document.querySelector("#fixture").innerHTML);
  expect(second).toBe(first);
  expect(first).toBe('<div role="separator" aria-orientation="vertical"></div>');
});

test("SEPARATOR-005 (b) the variants rendered in reverse order match the same variants rendered forwards", async () => {
  const variants = [...HORIZONTAL_VARIANTS, ...VERTICAL_VARIANTS, ...DECORATIVE_VARIANTS];
  const forward = [];
  for (const [, options] of variants) {
    await mountSeparator(options);
    forward.push(await page().evaluate(() => document.querySelector("#fixture").innerHTML));
  }
  const reverse = [];
  for (const [, options] of [...variants].reverse()) {
    await mountSeparator(options);
    reverse.push(await page().evaluate(() => document.querySelector("#fixture").innerHTML));
  }
  expect(reverse.reverse()).toEqual(forward);
});

test("SEPARATOR-005 (c) after the variant runs the fixture and the document hold no separator", async () => {
  for (const [, options] of [...HORIZONTAL_VARIANTS, ...DECORATIVE_VARIANTS]) {
    await mountSeparator(options);
  }
  await suite.unmount();
  expect(await page().evaluate(() => document.querySelectorAll("#fixture *").length)).toBe(0);
  expect(await page().evaluate(() => document.querySelectorAll("hr, [role=separator], [role=none]").length)).toBe(0);
});
