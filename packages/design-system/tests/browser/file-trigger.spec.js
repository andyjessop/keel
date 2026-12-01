// File trigger family suite. One file, one file-owned page per engine. Every case
// title starts with its requirement ID from the frozen contract (contracts/file-trigger.md).
//
// Evidence labels used in titles: "simulated" marks a synthetic event or a
// script-made change that stands in for something Playwright cannot drive (a
// native cancel of the operating-system chooser). Choosers are real: every
// activation goes through Playwright's file-chooser interception, and every
// chooser is answered with setFiles. No assistive-technology or device evidence
// is claimed.
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased } from "./support/diagnostics.js";
import { pointerPress } from "./support/input.js";

const ELEMENT = "/build/elements/file-trigger.js";
const BEHAVIOUR = "/build/behaviours/file-trigger.js";

const suite = componentFile(test, {
  entry: ELEMENT,
  tags: ["ui-file-trigger"],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const MODES = ["element", "direct"];
const LABEL = { element: "ui-file-trigger", direct: "attachFileTrigger" };
const page = () => suite.page;

// ---------------------------------------------------------------------------
// Markup. The input is hidden with the `hidden` attribute, which is the host's
// choice: the controller writes no visual styles.
// ---------------------------------------------------------------------------
const trig = (id = "t", typeAttribute = 'type="button" ') => `<button ${typeAttribute}id="${id}" data-ui-part="trigger">Choose files</button>`;
const input = (id = "f", attributes = "") => `<input type="file" id="${id}" data-ui-part="input" hidden ${attributes}>`;
const wrap = (mode, id, inner) => (mode === "element" ? `<ui-file-trigger id="${id}">${inner}</ui-file-trigger>` : `<span id="${id}">${inner}</span>`);
const file = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

// ---------------------------------------------------------------------------
// In-page helpers, installed once per file page. Each scene resets them.
// ---------------------------------------------------------------------------
async function helpers() {
  await page().evaluate((behaviour) => {
    if (window.__f) return;
    const f = {
      attach: null,
      log: [],
      clicks: {},
      valueAtClick: {},
      handles: {},
      opts: {},
      watched: new WeakSet(),
      submits: 0,
      entries: null,
      detached: {},
      reset() {
        this.log = [];
        this.clicks = {};
        this.valueAtClick = {};
        this.submits = 0;
        this.entries = null;
      },
      push(host, files, reason) {
        this.log.push({ host, names: [...files].map((x) => x.name), reason, files });
      },
      watchHost(id) {
        const el = document.getElementById(id);
        if (this.watched.has(el)) return;
        this.watched.add(el);
        el.addEventListener("ui-files", (e) => {
          if (e.target !== el) return;
          this.push(id, e.detail.files, e.detail.reason);
        });
      },
      counters() {
        for (const input of document.querySelectorAll("#fixture input[type=file]")) {
          input.addEventListener("click", () => {
            this.clicks[input.id] = (this.clicks[input.id] ?? 0) + 1;
            this.valueAtClick[input.id] = input.value;
          });
        }
      },
      attachRoot(id, opts) {
        const el = document.getElementById(id);
        this.opts[id] = { ...opts };
        if (el.localName === "ui-file-trigger") {
          this.watchHost(id);
          el.options = { ...opts };
        } else {
          this.handles[id] = this.attach(el, { ...opts, onSelect: (files, reason) => this.push(id, files, reason) });
        }
      },
      async setup(specs) {
        this.reset();
        const module = await import(behaviour);
        this.attach = module.attachFileTrigger;
        this.counters();
        for (const spec of specs) this.attachRoot(spec.id, spec.opts ?? {});
      },
      update(id, opts) {
        const el = document.getElementById(id);
        this.opts[id] = { ...opts };
        if (el.localName === "ui-file-trigger") el.options = { ...opts };
        else this.handles[id].update({ ...opts, onSelect: (files, reason) => this.push(id, files, reason) });
      },
      disconnect(id) {
        const el = document.getElementById(id);
        if (el.localName === "ui-file-trigger") {
          this.detached[id] = { el, parent: el.parentNode };
          el.remove();
        } else {
          this.handles[id]?.destroy();
          delete this.handles[id];
        }
      },
      reconnect(id) {
        if (this.detached[id]) {
          const { el, parent } = this.detached[id];
          parent.appendChild(el);
          delete this.detached[id];
        } else {
          this.attachRoot(id, this.opts[id]);
        }
      },
      destroyAll() {
        for (const handle of Object.values(this.handles)) handle.destroy();
        this.handles = {};
      },
      listenSubmit(formId) {
        const form = document.getElementById(formId);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          this.submits += 1;
          this.entries = [...new FormData(form)].map(([key, value]) => [key, value instanceof File ? value.name : value]);
        });
      },
    };
    window.__f = f;
  }, BEHAVIOUR);
}

// A real browser task boundary (MessageChannel), so the paused clock does not matter.
const tick = () =>
  page().evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(0);
      });
  });
const log = () => page().evaluate(() => window.__f.log.map(({ host, names, reason }) => ({ host, names, reason })));
const logLength = () => page().evaluate(() => window.__f.log.length);
const clicks = (id = "f") => page().evaluate((key) => window.__f.clicks[key] ?? 0, id);
const attr = (id, name) => page().evaluate(([i, n]) => document.getElementById(i).getAttribute(n), [id, name]);
const hasAttr = (id, name) => page().evaluate(([i, n]) => document.getElementById(i).hasAttribute(n), [id, name]);
const inputValue = (id = "f") => page().evaluate((i) => document.getElementById(i).value, id);

/** Start an activation the way a user would and return the file chooser Playwright intercepts. */
const intercepting = new WeakSet();
async function choose(how = "pointer", id = "t") {
  // Keep one filechooser listener on the page for its whole life. Playwright switches chooser interception off when
  // the last listener goes and back on asynchronously, and in Firefox a click in that gap opened an unintercepted
  // chooser, so a second choose in one case intermittently saw no event.
  if (!intercepting.has(page())) {
    page().on("filechooser", () => undefined);
    intercepting.add(page());
  }
  const pending = page().waitForEvent("filechooser");
  if (how === "pointer") {
    await pointerPress(page(), page().locator(`#${id}`));
  } else {
    await page().locator(`#${id}`).focus();
    await page().keyboard.press(how);
  }
  return pending;
}

/** Mount one scene. `inner` is the markup inside the wrapper; `form` puts the wrapper inside a form. */
async function scene(mode, opts = {}, { inner = trig() + input(), form = false } = {}) {
  await helpers();
  await page().evaluate(() => window.__f?.destroyAll());
  const body = wrap(mode, "host", inner);
  await suite.mount(form ? `<form id="form">${body}</form>` : body);
  await helpers();
  await page().evaluate(([specs]) => window.__f.setup(specs), [[{ id: "host", opts }]]);
  if (form) await page().evaluate(() => window.__f.listenSubmit("form"));
}

/** Guarantee a direct attachment is destroyed after the case, so the ledger check sees a released case. */
async function guarded(fn) {
  try {
    await fn();
  } finally {
    if (!page().isClosed()) await page().evaluate(() => window.__f?.destroyAll()).catch(() => undefined);
  }
}
function each(id, title, fn, modes = MODES) {
  for (const mode of modes) test(`${id} ${title} (${LABEL[mode]})`, () => guarded(() => fn(mode)));
}
function one(id, title, fn) {
  test(`${id} ${title}`, () => guarded(fn));
}

/** Choose once, answer with the given files and wait for the delivery. */
async function pick(files, how = "pointer", id = "t") {
  const chooser = await choose(how, id);
  await chooser.setFiles(files);
  await tick();
}

const alpha = () => file("a.txt", "alpha");
const beta = () => file("b.txt", "beta");

// ---------------------------------------------------------------------------
// FILE-TRIGGER-001 activation: the real chooser opens once per activation.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-001", "(a) pointer press opens the native chooser for its input once", async (mode) => {
  await scene(mode);
  const chooser = await choose("pointer");
  expect(await chooser.element().evaluate((el) => el.id)).toBe("f");
  expect(await clicks()).toBe(1);
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-001", "(b) Enter on the focused trigger opens the chooser once", async (mode) => {
  await scene(mode);
  const chooser = await choose("Enter");
  expect(await clicks()).toBe(1);
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-001", "(c) Space on the focused trigger opens the chooser once", async (mode) => {
  await scene(mode);
  const chooser = await choose("Space");
  expect(await clicks()).toBe(1);
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await logLength()).toBe(1);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-002 selection delivers the browser's File objects.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-002", "(a) a single selection delivers one File object", async (mode) => {
  await scene(mode);
  const chooser = await choose("pointer");
  expect(chooser.isMultiple()).toBe(false);
  await chooser.setFiles([alpha()]);
  await tick();
  const delivered = await page().evaluate(async () => {
    const [entry] = window.__f.log;
    const [first] = entry.files;
    return {
      count: entry.files.length,
      isList: entry.files instanceof FileList,
      isFile: first instanceof File,
      name: first.name,
      text: await first.text(),
      reason: entry.reason,
    };
  });
  expect(delivered).toEqual({ count: 1, isList: true, isFile: true, name: "a.txt", text: "alpha", reason: "chooser" });
});

each("FILE-TRIGGER-002", "(b) a multiple selection delivers every file in chooser order", async (mode) => {
  await scene(mode, { allowsMultiple: true });
  const chooser = await choose("pointer");
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([alpha(), beta()]);
  await tick();
  expect(await log()).toEqual([{ host: "host", names: ["a.txt", "b.txt"], reason: "chooser" }]);
  const texts = await page().evaluate(async () => Promise.all([...window.__f.log[0].files].map((x) => x.text())));
  expect(texts).toEqual(["alpha", "beta"]);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-003 choosing the same file again delivers it again.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-003", "(a) choosing the same file again clears the input and delivers it again", async (mode) => {
  await scene(mode);
  await pick([alpha()]);
  expect(await inputValue()).not.toBe("");
  const chooser = await choose("pointer");
  // The input is cleared before the chooser opens (source FileTrigger.tsx L73-75), so the change fires for the same file.
  expect(await page().evaluate(() => window.__f.valueAtClick.f)).toBe("");
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await log()).toEqual([
    { host: "host", names: ["a.txt"], reason: "chooser" },
    { host: "host", names: ["a.txt"], reason: "chooser" },
  ]);
});

each("FILE-TRIGGER-003", "(b) a FileList delivered earlier keeps its file after the next activation", async (mode) => {
  await scene(mode);
  await pick([alpha()]);
  const chooser = await choose("pointer");
  await chooser.setFiles([beta()]);
  await tick();
  const earlier = await page().evaluate(() => ({ length: window.__f.log[0].files.length, name: window.__f.log[0].files[0].name }));
  expect(earlier).toEqual({ length: 1, name: "a.txt" });
  expect((await log()).map((entry) => entry.names)).toEqual([["a.txt"], ["b.txt"]]);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-004 cancel keeps the previous selection and is not an error.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-004", "(a) a chooser that returns no files delivers nothing", async (mode) => {
  await scene(mode);
  await pick([alpha()]);
  const chooser = await choose("pointer");
  await chooser.setFiles([]);
  await tick();
  expect(await log()).toEqual([{ host: "host", names: ["a.txt"], reason: "chooser" }]);
  expect(await attr("host", "data-ui-activity")).toBe(null);
  expect(await attr("host", "data-ui-result")).toBe(null);
});

each("FILE-TRIGGER-004", "(b) simulated cancel event delivers nothing and leaves the trigger working", async (mode) => {
  // Simulated: Playwright cannot dismiss the operating-system chooser, so the cancel event is dispatched by the page.
  await scene(mode);
  await pick([alpha()]);
  const chooser = await choose("pointer");
  await page().evaluate(() => document.getElementById("f").dispatchEvent(new Event("cancel")));
  await tick();
  expect(await logLength()).toBe(1);
  await chooser.setFiles([beta()]);
  await tick();
  expect((await log()).map((entry) => entry.names)).toEqual([["a.txt"], ["b.txt"]]);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-005 accept, directory and camera map to native input capabilities.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-005", "(a) absent options write no chooser attributes", async (mode) => {
  await scene(mode);
  for (const name of ["accept", "multiple", "capture", "webkitdirectory"]) expect(await hasAttr("f", name)).toBe(false);
  expect(await page().evaluate(() => [document.getElementById("f").multiple, document.getElementById("f").webkitdirectory])).toEqual([false, false]);
});

each("FILE-TRIGGER-005", "(b) accept, multiple and camera map to the input", async (mode) => {
  for (const camera of ["user", "environment"]) {
    await scene(mode, { acceptedFileTypes: ["image/png", ".txt"], allowsMultiple: true, defaultCamera: camera });
    expect(await attr("f", "accept")).toBe("image/png,.txt");
    expect(await attr("f", "capture")).toBe(camera);
    expect(await hasAttr("f", "multiple")).toBe(true);
    expect(await page().evaluate(() => document.getElementById("f").accept)).toBe("image/png,.txt");
  }
  await scene(mode, { allowsMultiple: true });
  const chooser = await choose("pointer");
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([alpha(), beta()]);
  await tick();
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-005", "(c) acceptDirectory sets webkitdirectory on the input", async (mode) => {
  await scene(mode, { acceptDirectory: true });
  expect(await hasAttr("f", "webkitdirectory")).toBe(true);
  expect(await page().evaluate(() => document.getElementById("f").webkitdirectory)).toBe(true);
});

each("FILE-TRIGGER-005", "(d) a complete update removes attributes the previous snapshot wrote", async (mode) => {
  await scene(mode, { acceptedFileTypes: ["text/plain"], allowsMultiple: true, acceptDirectory: true, defaultCamera: "user" });
  await page().evaluate(() => window.__f.update("host", {}));
  for (const name of ["accept", "multiple", "capture", "webkitdirectory"]) expect(await hasAttr("f", name)).toBe(false);
});

one("FILE-TRIGGER-005", "(e) element attributes map to the same options as the snapshot", async () => {
  await suite.mount(`<ui-file-trigger id="host" allows-multiple accept-directory default-camera="environment">${trig()}${input()}</ui-file-trigger>`);
  await helpers();
  await page().evaluate(() => window.__f.setup([{ id: "host", opts: {} }]));
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await hasAttr("f", "multiple")).toBe(true);
  expect(await hasAttr("f", "webkitdirectory")).toBe(true);
  expect(await attr("f", "capture")).toBe("environment");
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-006 disabled blocks activation and delivery on both parts.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-006", "(a) disabled option disables the trigger and the input", async (mode) => {
  await scene(mode, { disabled: true });
  expect(await hasAttr("t", "disabled")).toBe(true);
  expect(await hasAttr("f", "disabled")).toBe(true);
  expect(await attr("host", "data-ui-state")).toBe("disabled");
  // Disabled elements dispatch no click and the input is not asked to open.
  await page().evaluate(() => {
    document.getElementById("t").click();
    document.getElementById("f").click();
  });
  await tick();
  expect(await clicks()).toBe(0);
  expect(await logLength()).toBe(0);
});

each("FILE-TRIGGER-006", "(b) a disabled input alone stops the trigger from opening it", async (mode) => {
  await scene(mode);
  await page().evaluate(() => {
    document.getElementById("f").disabled = true;
  });
  await tick();
  expect(await attr("host", "data-ui-state")).toBe("disabled");
  await pointerPress(page(), page().locator("#t"));
  await tick();
  expect(await clicks()).toBe(0);
  expect(await logLength()).toBe(0);
});

each("FILE-TRIGGER-006", "(c) simulated change while disabled delivers nothing", async (mode) => {
  // Simulated: a script sets the input's files and dispatches change. The browser gives a user no selection on a disabled input.
  await scene(mode);
  await page().evaluate(() => window.__f.update("host", { disabled: true }));
  await page().evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["x"], "x.txt", { type: "text/plain" }));
    const input = document.getElementById("f");
    input.files = dt.files;
    input.dispatchEvent(new Event("change"));
  });
  await tick();
  expect(await page().evaluate(() => document.getElementById("f").files.length)).toBe(1);
  expect(await logLength()).toBe(0);
});

each("FILE-TRIGGER-006", "(d) clearing disabled restores both parts and activation", async (mode) => {
  await scene(mode, { disabled: true });
  await page().evaluate(() => window.__f.update("host", {}));
  expect(await hasAttr("t", "disabled")).toBe(false);
  expect(await hasAttr("f", "disabled")).toBe(false);
  await pick([alpha()]);
  expect(await logLength()).toBe(1);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-007 disconnect invalidates a pending chooser; reconnect adds no listener.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-007", "(a) a selection after disconnect is not delivered", async (mode) => {
  await scene(mode);
  const chooser = await choose("pointer");
  await page().evaluate(() => window.__f.disconnect("host"));
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await logLength()).toBe(0);
});

each("FILE-TRIGGER-007", "(b) reconnecting delivers one selection, not two", async (mode) => {
  await scene(mode);
  const pending = await choose("pointer");
  await page().evaluate(() => window.__f.disconnect("host"));
  await pending.setFiles([alpha()]);
  await tick();
  await page().evaluate(() => window.__f.reconnect("host"));
  await tick();
  await pick([beta()]);
  expect(await log()).toEqual([{ host: "host", names: ["b.txt"], reason: "chooser" }]);
  expect(await clicks()).toBe(2);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-008 native form participation.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-008", "(a) a named input contributes its file exactly once", async (mode) => {
  await scene(mode, {}, { inner: trig() + input("f", 'name="docs"'), form: true });
  await pick([alpha()]);
  await page().evaluate(() => document.getElementById("form").requestSubmit());
  await tick();
  expect(await page().evaluate(() => window.__f.entries.filter(([key]) => key === "docs"))).toEqual([["docs", "a.txt"]]);
});

each("FILE-TRIGGER-008", "(b) form reset clears the named input without a delivery", async (mode) => {
  await scene(mode, {}, { inner: trig() + input("f", 'name="docs"'), form: true });
  await pick([alpha()]);
  await page().evaluate(() => document.getElementById("form").reset());
  await tick();
  expect(await page().evaluate(() => document.getElementById("f").files.length)).toBe(0);
  await page().evaluate(() => document.getElementById("form").requestSubmit());
  await tick();
  expect(await page().evaluate(() => window.__f.entries.filter(([key]) => key === "docs"))).toEqual([["docs", ""]]);
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-008", "(c) a disabled input is left out of form data", async (mode) => {
  await scene(mode, {}, { inner: trig() + input("f", 'name="docs"'), form: true });
  await pick([alpha()]);
  await page().evaluate(() => window.__f.update("host", { disabled: true }));
  await page().evaluate(() => document.getElementById("form").requestSubmit());
  await tick();
  expect(await page().evaluate(() => window.__f.entries.filter(([key]) => key === "docs"))).toEqual([]);
});

each("FILE-TRIGGER-008", "(d) a trigger without a type does not submit the form", async (mode) => {
  await scene(mode, {}, { inner: trig("t", "") + input(), form: true });
  expect(await attr("t", "type")).toBe("button");
  await pick([alpha()]);
  await tick();
  expect(await page().evaluate(() => window.__f.submits)).toBe(0);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-009 scripted variants: upgrade, late parts, options and updates.
// ---------------------------------------------------------------------------
one("FILE-TRIGGER-009", "(a) options assigned before upgrade are applied", async () => {
  await suite.mount(`<ui-file-trigger-pre-1 id="host">${trig()}${input()}</ui-file-trigger-pre-1>`);
  await page().evaluate(() => {
    document.getElementById("host").options = { allowsMultiple: true };
  });
  await page().evaluate((name) => customElements.define(name, class extends customElements.get("ui-file-trigger") {}), "ui-file-trigger-pre-1");
  await helpers();
  await page().evaluate(() => {
    window.__f.reset();
    window.__f.counters();
    window.__f.watchHost("host");
  });
  await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  expect(await hasAttr("f", "multiple")).toBe(true);
  const chooser = await choose("pointer");
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([alpha(), beta()]);
  await tick();
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-009", "(b) the element waits for its trigger, and direct attachment rejects a missing trigger", async (mode) => {
  if (mode === "element") {
    await suite.mount(`<ui-file-trigger id="host">${input()}</ui-file-trigger>`);
    await helpers();
    await page().evaluate(() => {
      window.__f.reset();
      window.__f.counters();
      window.__f.watchHost("host");
    });
    expect(await attr("host", "data-ui-ready")).toBe("false");
    await page().evaluate((markup) => document.getElementById("host").insertAdjacentHTML("afterbegin", markup), trig());
    await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
    await pick([alpha()]);
    expect(await logLength()).toBe(1);
  } else {
    await suite.mount(`<span id="host">${input()}</span>`);
    await helpers();
    const message = await page().evaluate(async (behaviour) => {
      const { attachFileTrigger } = await import(behaviour);
      try {
        attachFileTrigger(document.getElementById("host"), {});
        return "attached";
      } catch (error) {
        return error.message;
      }
    }, BEHAVIOUR);
    expect(message).toMatch(/Expected one trigger part/);
    expect(await hasAttr("host", "data-ui-root")).toBe(false);
  }
});

each("FILE-TRIGGER-009", "(c) a complete options snapshot reverts the fields it omits", async (mode) => {
  await scene(mode, { acceptedFileTypes: ["text/plain"], allowsMultiple: true });
  await page().evaluate(() => window.__f.update("host", {}));
  expect(await hasAttr("f", "accept")).toBe(false);
  expect(await hasAttr("f", "multiple")).toBe(false);
  const chooser = await choose("pointer");
  expect(chooser.isMultiple()).toBe(false);
  await chooser.setFiles([alpha()]);
  await tick();
  expect(await logLength()).toBe(1);
});

each("FILE-TRIGGER-009", "(d) repeated updates still yield one chooser and one delivery per selection", async (mode) => {
  await scene(mode);
  await page().evaluate(() => {
    window.__f.update("host", { allowsMultiple: true });
    window.__f.update("host", { allowsMultiple: false, acceptedFileTypes: ["text/plain"] });
    window.__f.update("host", {});
  });
  await pick([alpha()]);
  expect(await clicks()).toBe(1);
  expect(await logLength()).toBe(1);
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-010 duplicate attachment, stale handles and destroy.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-010", "(a) a duplicate attachment is refused and the first keeps working", async (mode) => {
  if (mode === "element") {
    await suite.mount(`<ui-file-trigger id="host">${trig()}${trig("t2")}${input()}</ui-file-trigger>`);
    await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one trigger part/)).length).toBe(1);
    expect(await attr("host", "data-ui-ready")).toBe("false");
    await page().evaluate(() => document.getElementById("t2").remove());
    await expect(page().locator("#host")).toHaveAttribute("data-ui-ready", "true");
  } else {
    await scene(mode);
    const message = await page().evaluate(async (behaviour) => {
      const { attachFileTrigger } = await import(behaviour);
      try {
        attachFileTrigger(document.getElementById("host"), {});
        return "attached";
      } catch (error) {
        return error.message;
      }
    }, BEHAVIOUR);
    expect(message).toMatch(/already attached/);
    await pick([alpha()]);
    expect(await logLength()).toBe(1);
  }
});

each("FILE-TRIGGER-010", "(b) a stale handle or a removed element cannot change the attachment", async (mode) => {
  await scene(mode);
  if (mode === "direct") {
    await page().evaluate(() => {
      window.__stale = window.__f.handles.host;
      window.__stale.destroy();
      window.__stale.update({ allowsMultiple: true });
      window.__stale.refresh();
      window.__stale.destroy();
    });
    expect(await hasAttr("f", "multiple")).toBe(false);
    expect(await hasAttr("host", "data-ui-root")).toBe(false);
  } else {
    await page().evaluate(() => {
      window.__keepInput = document.getElementById("f");
      window.__keepHost = document.getElementById("host");
      window.__f.disconnect("host");
      window.__keepHost.options = { allowsMultiple: true };
    });
    expect(await page().evaluate(() => ({
      connected: window.__keepHost.isConnected,
      multiple: window.__keepInput.hasAttribute("multiple"),
      root: window.__keepHost.hasAttribute("data-ui-root"),
    }))).toEqual({ connected: false, multiple: false, root: false });
  }
});

each("FILE-TRIGGER-010", "(c) destroy or removal is idempotent and releases every resource", async (mode) => {
  await scene(mode);
  if (mode === "direct") {
    await page().evaluate(() => {
      window.__f.handles.host.destroy();
      window.__f.handles.host.destroy();
    });
  } else {
    await page().evaluate(() => {
      const host = document.getElementById("host");
      host.remove();
      host.remove();
    });
  }
  await expectReleased(page());
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-011 instances stay isolated; destroy restores only what it wrote.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-011", "(a) two instances deliver to their own callbacks only", async (mode) => {
  await suite.mount(wrap(mode, "h1", trig("t1") + input("f1")) + wrap(mode, "h2", trig("t2") + input("f2")));
  await helpers();
  await page().evaluate(() => window.__f.setup([{ id: "h1", opts: {} }, { id: "h2", opts: {} }]));
  await pick([alpha()], "pointer", "t1");
  expect(await page().evaluate(() => window.__f.log.map((entry) => entry.host))).toEqual(["h1"]);
  await pick([beta()], "pointer", "t2");
  expect(await page().evaluate(() => window.__f.log.map((entry) => entry.host))).toEqual(["h1", "h2"]);
  expect(await clicks("f1")).toBe(1);
  expect(await clicks("f2")).toBe(1);
});

each("FILE-TRIGGER-011", "(b) a nested file trigger keeps its own parts", async (mode) => {
  const inner = `<ui-file-trigger id="inner">${trig("ti")}${input("fi")}</ui-file-trigger>`;
  await suite.mount(wrap(mode, "outer", trig("t") + input("f") + inner));
  await helpers();
  await page().evaluate(() => window.__f.setup([{ id: "outer", opts: {} }, { id: "inner", opts: {} }]));
  await pick([alpha()], "pointer", "t");
  expect(await page().evaluate(() => window.__f.log.map((entry) => entry.host))).toEqual(["outer"]);
  expect(await clicks("fi")).toBe(0);
  await pick([beta()], "pointer", "ti");
  expect(await page().evaluate(() => window.__f.log.map((entry) => entry.host))).toEqual(["outer", "inner"]);
  expect(await clicks("f")).toBe(1);
});

each("FILE-TRIGGER-011", "(c) destroy restores only the attributes it still owns", async (mode) => {
  await scene(mode, { allowsMultiple: true, disabled: true });
  await page().evaluate(() => {
    const input = document.getElementById("f");
    input.setAttribute("accept", "image/*");
    input.setAttribute("data-host", "kept");
    window.__keepInput = input;
    window.__keepTrigger = document.getElementById("t");
  });
  await page().evaluate(() => window.__f.disconnect("host"));
  expect(await page().evaluate(() => ({
    accept: window.__keepInput.getAttribute("accept"),
    hostData: window.__keepInput.getAttribute("data-host"),
    multiple: window.__keepInput.hasAttribute("multiple"),
    inputDisabled: window.__keepInput.hasAttribute("disabled"),
    triggerDisabled: window.__keepTrigger.hasAttribute("disabled"),
  }))).toEqual({ accept: "image/*", hostData: "kept", multiple: false, inputDisabled: false, triggerDisabled: false });
});

// ---------------------------------------------------------------------------
// FILE-TRIGGER-012 repeated mounts in forward and reverse order leave no state behind.
// ---------------------------------------------------------------------------
each("FILE-TRIGGER-012", "(a) mounts in forward then reverse order each return to the released baseline", async (mode) => {
  const plans = [
    { opts: { allowsMultiple: true }, pick: true },
    { opts: { disabled: true }, pick: false },
    { opts: { acceptedFileTypes: ["text/plain"] }, pick: true },
  ];
  for (const order of [plans, [...plans].reverse()]) {
    for (const plan of order) {
      await scene(mode, plan.opts);
      if (plan.pick) await pick([alpha()]);
      await page().evaluate(() => window.__f.destroyAll());
      await suite.unmount();
      await expectReleased(page());
    }
  }
});

each("FILE-TRIGGER-012", "(b) the same scene mounted twice in a row delivers one selection per mount", async (mode) => {
  for (let round = 0; round < 2; round++) {
    await scene(mode);
    await pick([alpha()]);
    expect(await logLength()).toBe(1);
    await page().evaluate(() => window.__f.destroyAll());
    await suite.unmount();
    await expectReleased(page());
  }
});

// Does not apply to attachFileTrigger: it takes its complete snapshot at attach, and a plain wrapper is not upgraded.
one("FILE-TRIGGER-009", "(a) a plain wrapper ignores element properties and attributes (attachFileTrigger)", async () => {
  await suite.mount(`<span id="host" allows-multiple>${trig()}${input()}</span>`);
  await helpers();
  await page().evaluate(() => {
    window.__f.reset();
    window.__f.counters();
    document.getElementById("host").options = { allowsMultiple: true };
  });
  expect(await hasAttr("f", "multiple")).toBe(false);
  expect(await hasAttr("host", "data-ui-state")).toBe(false);
});

// Direct attachment has no element attributes: a plain wrapper with them does not gain the options.
one("FILE-TRIGGER-005", "(e) attributes on a plain wrapper map to nothing (attachFileTrigger)", async () => {
  await suite.mount(`<span id="host" allows-multiple accept-directory default-camera="environment">${trig()}${input()}</span>`);
  await helpers();
  await page().evaluate(() => window.__f.setup([{ id: "host", opts: {} }]));
  expect(await hasAttr("f", "multiple")).toBe(false);
  expect(await hasAttr("f", "webkitdirectory")).toBe(false);
  expect(await hasAttr("f", "capture")).toBe(false);
});
