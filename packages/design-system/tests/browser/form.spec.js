// Form family: ui-form, attachForm, attachField and the native parts they
// enhance. Requirement IDs and cases follow
// docs/implementation/contracts/form.md (revision 1, frozen).
import { expect, test } from "@playwright/test";
import { componentFile } from "./support/component-file.js";
import { expectReleased, lateCallbacks, readResources } from "./support/diagnostics.js";

const suite = componentFile(test, {
  entry: "/build/elements/form.js",
  tags: ["ui-form"],
  styleOwnership: [],
  verifyReleased: expectReleased,
});

const BEHAVIOUR = "/build/behaviours/form.js";

// ---------------------------------------------------------------------------
// Fixture builders. Markup only; no style, script or stylesheet.
// ---------------------------------------------------------------------------

/** One field wrapper: label, control, description and error parts. */
function field({
  name,
  id = name,
  label = name,
  type = "text",
  tag = "input",
  attrs = "",
  description = null,
  error = '<span data-ui-part="error" hidden></span>',
  wrapper = "",
  nativeLabel = true,
} = {}) {
  const control =
    tag === "textarea"
      ? `<textarea id="${id}" name="${name}" data-ui-part="input" ${attrs}></textarea>`
      : `<input id="${id}" name="${name}" type="${type}" data-ui-part="input" ${attrs}>`;
  const labelHtml = nativeLabel
    ? `<label data-ui-part="label" for="${id}">${label}</label>`
    : `<span data-ui-part="label" id="${id}-label">${label}</span>`;
  return `<div data-ui-part="field" id="${id}-field" ${wrapper}>${labelHtml}${control}${
    description === null ? "" : `<span data-ui-part="description" id="${id}-help">${description}</span>`
  }${error ?? ""}</div>`;
}

const SUBMIT = '<button type="submit" name="intent" value="save">Save</button><button type="reset">Reset</button>';

/** An enhanced form. `formAttrs` go on the native form, `hostAttrs` on ui-form. */
function enhanced(fields, { formAttrs = "", hostAttrs = "", buttons = SUBMIT } = {}) {
  return `<ui-form ${hostAttrs}><form id="f" data-ui-part="form" ${formAttrs}>${fields}${buttons}</form></ui-form>`;
}

/** The same markup without the ui-form wrapper, for unenhanced and direct attachment cases. */
function plain(fields, { formAttrs = "", buttons = SUBMIT } = {}) {
  return `<form id="f" data-ui-part="form" ${formAttrs}>${fields}${buttons}</form>`;
}

const EMAIL = field({ name: "email", type: "email", label: "Email", attrs: "required", description: "Use your work address." });
const NAME = field({ name: "name", label: "Name" });

// ---------------------------------------------------------------------------
// Page helpers.
// ---------------------------------------------------------------------------

const page = () => suite.page;
const ready = () => expect(page().locator("ui-form")).toHaveAttribute("data-ui-ready", "true");

/** Read what the family projected for the field whose control has this id. */
const read = (id) =>
  page().evaluate((id) => {
    const control = document.getElementById(id);
    const wrapper = control.closest('[data-ui-root="form-field"]') ?? control.closest('[data-ui-part="field"]');
    const error = wrapper?.querySelector('[data-ui-part="error"]');
    return {
      invalid: control.getAttribute("aria-invalid"),
      describedby: control.getAttribute("aria-describedby"),
      labelledby: control.getAttribute("aria-labelledby"),
      state: wrapper?.getAttribute("data-ui-state") ?? null,
      error: error ? { text: error.textContent, hidden: error.hasAttribute("hidden"), id: error.id } : null,
      customError: control.validity.customError,
      valid: control.validity.valid,
      value: control.value,
      focused: document.activeElement === control,
    };
  }, id);

/** Keep a value alive in the page under a name; it is removed with the case. */
async function remember(name, make) {
  await page().evaluate(make, name);
  suite.trackHostCleanup(() => page().evaluate((name) => delete window[name], name).catch(() => undefined));
}

/**
 * Build `ui-form.options` in the page: `build` is serialised, so it may not close over
 * test variables; pass data through `arg`. Returns an initialiser for `suite.mount`.
 */
const opts = (build, arg) => (fixture) =>
  fixture.evaluate(
    (root, [source, data]) => {
      root.querySelector("ui-form").options = new Function("arg", `return (${source})(arg)`)(data);
    },
    [build.toString(), arg],
  );

/** Assign options to the mounted ui-form (the `index`-th). */
const setOptions = (build, arg, index = 0) =>
  page()
    .locator("ui-form")
    .nth(index)
    .evaluate(
      (el, [source, data]) => {
        el.options = new Function("arg", `return (${source})(arg)`)(data);
      },
      [build.toString(), arg],
    );

const tokens = async (id) => (await read(id)).state;

/**
 * Activate a button from the keyboard: focus it, then press Enter. A key press on a focused
 * button is a trusted user activation that submits or resets the form exactly as a pointer
 * click does. The cases that are about pointer behaviour (a label click, the trusted reset
 * click) still click. Playwright's WebKit pointer path occasionally computes a non-finite
 * click point under load and never reaches the page; keyboard input does not use it.
 */
async function activate(name) {
  await page().getByRole("button", { name }).focus();
  await page().keyboard.press("Enter");
}

/** Submit by activating the Save button. Returns how many submit events the form has received since the last call. */
async function clickSubmit() {
  await page().evaluate(() => {
    window.__submits = 0;
    if (window.__submitListener) return;
    window.__submitListener = (event) => {
      window.__submits += 1;
      event.preventDefault();
    };
    document.getElementById("f").addEventListener("submit", window.__submitListener);
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        delete window.__submits;
        delete window.__submitListener;
      })
      .catch(() => undefined),
  );
  await activate("Save");
  return page().evaluate(() => window.__submits);
}

// ---------------------------------------------------------------------------
// FORM-001 native form facilities
// ---------------------------------------------------------------------------

/** Answer every request to /__form/* with a tiny page and record what was sent. */
async function recordRequests() {
  const requests = [];
  const handler = async (route) => {
    const request = route.request();
    requests.push({
      method: request.method(),
      url: new URL(request.url()),
      type: request.headers()["content-type"] ?? "",
      body: request.postData() ?? "",
    });
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>ok</title><p>received</p>" });
  };
  await page().route("**/__form/**", handler);
  suite.trackHostCleanup(() => page().unroute("**/__form/**", handler));
  return requests;
}

const FILLED = field({ name: "email", type: "email", label: "Email" }) + field({ name: "name", label: "Name" });
const frame = '<iframe name="sink" title="sink"></iframe>';

async function fillBoth() {
  await page().getByLabel("Email").fill("ada@example.com");
  await page().getByLabel("Name").fill("Ada");
}

test("FORM-001 post with urlencoded encoding sends the action, method and entries", async () => {
  const requests = await recordRequests();
  await suite.mount(enhanced(FILLED, { formAttrs: 'action="/__form/save" method="post" target="sink"' }) + frame);
  await ready();
  await fillBoth();
  await activate("Save");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].method).toBe("POST");
  expect(requests[0].url.pathname).toBe("/__form/save");
  expect(requests[0].type).toContain("application/x-www-form-urlencoded");
  expect(requests[0].body).toBe("email=ada%40example.com&name=Ada&intent=save");
});

test("FORM-001 get appends the entries to the action query", async () => {
  const requests = await recordRequests();
  await suite.mount(enhanced(FILLED, { formAttrs: 'action="/__form/search" method="get" target="sink"' }) + frame);
  await ready();
  await fillBoth();
  await activate("Save");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].method).toBe("GET");
  expect(requests[0].url.search).toBe("?email=ada%40example.com&name=Ada&intent=save");
  expect(requests[0].body).toBe("");
});

test("FORM-001 multipart and text-plain encodings reach the request", async () => {
  const requests = await recordRequests();
  await suite.mount(
    enhanced(FILLED, { formAttrs: 'action="/__form/multipart" method="post" enctype="multipart/form-data" target="sink"' }) + frame,
  );
  await ready();
  await fillBoth();
  await activate("Save");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].type).toContain("multipart/form-data; boundary=");
  expect(requests[0].body).toContain('name="email"');
  expect(requests[0].body).toContain("ada@example.com");
  await page().evaluate(() => document.getElementById("f").setAttribute("enctype", "text/plain"));
  await activate("Save");
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].type).toContain("text/plain");
  expect(requests[1].body).toContain("email=ada@example.com");
  expect(requests[1].body).toContain("name=Ada");
});

test("FORM-001 target selects the browsing context that receives the response", async () => {
  const requests = await recordRequests();
  await suite.mount(enhanced(FILLED, { formAttrs: 'action="/__form/frame" method="post" target="sink"' }) + frame);
  await ready();
  const top = page().url();
  await fillBoth();
  await activate("Save");
  await expect.poll(() => requests.length).toBe(1);
  await expect(page().frameLocator('iframe[name="sink"]').locator("p")).toHaveText("received");
  expect(page().url()).toBe(top);
});

test("FORM-001 the clicked submitter name and value are submitted", async () => {
  await suite.mount(
    enhanced(FILLED, {
      buttons: '<button type="submit" name="intent" value="save">Save</button><button type="submit" name="intent" value="draft">Draft</button>',
    }),
  );
  await ready();
  await fillBoth();
  const outcome = nextSubmit();
  await activate("Draft");
  const { entries } = await outcome;
  expect(entries).toEqual([
    ["email", "ada@example.com"],
    ["name", "Ada"],
    ["intent", "draft"],
  ]);
});

/** Start waiting for the next submit event; it is prevented so the page does not navigate. */
const nextSubmit = () =>
  page().evaluate(() => {
    const form = document.getElementById("f");
    return new Promise((resolve) => {
      form.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();
          resolve({ entries: [...new FormData(form, event.submitter)], submitter: event.submitter?.id ?? null });
        },
        { once: true },
      );
    });
  });

test("FORM-001 an external submit button associated by form attribute submits with its name and value", async () => {
  await suite.mount(enhanced(FILLED) + '<button id="outside" type="submit" form="f" name="intent" value="outside">Outside</button>');
  await ready();
  await fillBoth();
  const outcome = nextSubmit();
  await activate("Outside");
  const { entries, submitter } = await outcome;
  expect(submitter).toBe("outside");
  expect(entries).toEqual([
    ["email", "ada@example.com"],
    ["name", "Ada"],
    ["intent", "outside"],
  ]);
});

test("FORM-001 submitter form overrides win over the form facilities", async () => {
  const requests = await recordRequests();
  await suite.mount(
    enhanced(FILLED, {
      formAttrs: 'action="/__form/form" method="post" target="sink"',
      buttons:
        '<button type="submit" formaction="/__form/override" formmethod="get" name="intent" value="go">Override</button>',
    }) + frame,
  );
  await ready();
  await fillBoth();
  await activate("Override");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].method).toBe("GET");
  expect(requests[0].url.pathname).toBe("/__form/override");
  expect(requests[0].url.search).toBe("?email=ada%40example.com&name=Ada&intent=go");
});

test("FORM-001 pressing Enter in a field submits once with the default button", async () => {
  await suite.mount(enhanced(FILLED));
  await ready();
  await fillBoth();
  await page().evaluate(() => {
    window.__enter = [];
    document.getElementById("f").addEventListener("submit", (event) => {
      event.preventDefault();
      window.__enter.push(event.submitter?.textContent ?? null);
    });
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__enter).catch(() => undefined));
  await page().getByLabel("Name").press("Enter");
  expect(await page().evaluate(() => window.__enter)).toEqual(["Save"]);
});

test("FORM-001 enhancement never writes the native form facilities", async () => {
  const attrs = 'action="/__form/x" method="post" enctype="multipart/form-data" target="sink" autocomplete="off" autocapitalize="words"';
  await suite.mount(enhanced(FILLED, { formAttrs: attrs }) + frame);
  await ready();
  const facilities = () =>
    page().evaluate(() => {
      const form = document.getElementById("f");
      return ["action", "method", "enctype", "target", "autocomplete", "autocapitalize"].map((name) => form.getAttribute(name));
    });
  const expected = ["/__form/x", "post", "multipart/form-data", "sink", "off", "words"];
  expect(await facilities()).toEqual(expected);
  await page().locator("ui-form").evaluate((el) => {
    el.options = { validationBehavior: "aria", validationErrors: { name: "Taken" } };
    el.refresh();
  });
  expect(await facilities()).toEqual(expected);
  const survivor = await page().evaluateHandle(() => document.getElementById("f"));
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(await survivor.evaluate((form) => ["action", "method", "enctype", "target", "autocomplete", "autocapitalize"].map((n) => form.getAttribute(n)))).toEqual(expected);
});

// ---------------------------------------------------------------------------
// FORM-002 validation behaviour
// ---------------------------------------------------------------------------

const REQUIRED_NAME = () => ({ fields: { name: { validate: (v) => (v ? true : "Name is required") } } });

test("FORM-002 native mode blocks an invalid submission and reports it through ARIA", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(false);
  const invalidEvents = await page().evaluate(() => {
    window.__invalid = [];
    const email = document.getElementById("email");
    // Registered after the controller's listener, so it sees the effect of its preventDefault.
    email.addEventListener("invalid", (event) => window.__invalid.push(event.defaultPrevented));
    return null;
  });
  expect(invalidEvents).toBeNull();
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__invalid).catch(() => undefined));
  expect(await clickSubmit()).toBe(0);
  expect(await page().evaluate(() => window.__invalid)).toEqual([true]);
  const state = await read("email");
  expect(state.invalid).toBe("true");
  expect(state.focused).toBe(true);
  expect(state.error.hidden).toBe(false);
  expect(state.error.text).not.toBe("");
  expect(state.describedby).toBe(`email-help ${state.error.id}`);
  expect((await read("name")).invalid).toBeNull();
});

test("FORM-002 aria mode reports invalid state while the submission goes ahead", async () => {
  await suite.mount(enhanced(EMAIL + NAME, { hostAttrs: 'validation-behavior="aria"' }), opts(REQUIRED_NAME));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(true);
  // The custom validate error shows live; the native required failure on email does not mark it invalid.
  expect((await read("name")).invalid).toBe("true");
  expect((await read("email")).invalid).toBeNull();
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
  expect(await clickSubmit()).toBe(1);
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-002 the validation-behavior attribute accepts only native and aria", async () => {
  for (const [attribute, blocks] of [
    ["", false],
    ['validation-behavior="native"', false],
    ['validation-behavior="aria"', true],
    ['validation-behavior="bogus"', false],
  ]) {
    await suite.mount(enhanced(EMAIL, { hostAttrs: attribute }));
    await ready();
    expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate")), attribute).toBe(blocks);
  }
});

test("FORM-002 a field override of aria wins over a native form", async () => {
  const markup = enhanced(
    field({ name: "name", label: "Name", wrapper: 'data-ui-validation-behavior="aria"' }) + field({ name: "email", type: "email", label: "Email", attrs: "required" }),
  );
  await suite.mount(markup, opts(REQUIRED_NAME));
  await ready();
  const name = await read("name");
  // Live display, and no custom validity so the field cannot block submission on its own account.
  expect(name.invalid).toBe("true");
  expect(name.customError).toBe(false);
  expect(name.valid).toBe(true);
  // The native field with a required constraint still blocks.
  expect(await clickSubmit()).toBe(0);
  expect((await read("email")).invalid).toBe("true");
  await page().getByLabel("Email").fill("ada@example.com");
  expect(await clickSubmit()).toBe(1);
});

test("FORM-002 a field override of native wins over an aria form for reporting", async () => {
  await suite.mount(
    enhanced(NAME, { hostAttrs: 'validation-behavior="aria"' }),
    opts(() => ({ fields: { name: { validationBehavior: "native", validate: (v) => (v === "bad" ? "Bad value" : true) } } })),
  );
  await ready();
  await page().getByLabel("name").fill("bad");
  // Realtime custom validity is set, display waits for the commit.
  expect((await read("name")).customError).toBe(true);
  expect((await read("name")).invalid).toBeNull();
  await page().getByLabel("name").press("Tab");
  expect((await read("name")).invalid).toBe("true");
  expect((await read("name")).error.text).toBe("Bad value");
  // The form carries novalidate, so submission is not blocked (documented limit).
  expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(true);
  expect(await clickSubmit()).toBe(1);
});

test("FORM-002 override precedence is option then attribute then form then native", async () => {
  await suite.mount(
    enhanced(field({ name: "name", label: "Name", wrapper: 'data-ui-validation-behavior="native"' }), { hostAttrs: 'validation-behavior="aria"' }),
    opts(() => ({ fields: { name: { validationBehavior: "aria", validate: () => "always" } } })),
  );
  await ready();
  const native = () => page().getByLabel("Name").evaluate((el) => el.validity.customError);
  expect(await native()).toBe(false); // option: aria
  await setOptions(() => ({ fields: { name: { validate: () => "always" } } }));
  await expect.poll(native).toBe(true); // attribute: native beats form aria
  await page().locator("#name-field").evaluate((el) => el.removeAttribute("data-ui-validation-behavior"));
  await expect.poll(native).toBe(false); // form: aria
  await setOptions(() => ({ validationBehavior: "native", fields: { name: { validate: () => "always" } } }));
  await expect.poll(native).toBe(true); // form: native
  await page().locator("ui-form").evaluate((el) => el.removeAttribute("validation-behavior"));
  await setOptions(() => ({ fields: { name: { validate: () => "always" } } }));
  await expect.poll(native).toBe(true); // nothing set: native
});

test("FORM-002 switching behaviour re-projects novalidate and custom validity", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ fields: { name: { validate: () => "always" } } })));
  await ready();
  const form = () => page().evaluate(() => ({ novalidate: document.getElementById("f").getAttribute("novalidate"), custom: document.getElementById("name").validity.customError }));
  expect(await form()).toEqual({ novalidate: null, custom: true });
  await setOptions(() => ({ validationBehavior: "aria", fields: { name: { validate: () => "always" } } }));
  expect(await form()).toEqual({ novalidate: "", custom: false });
  await setOptions(() => ({ fields: { name: { validate: () => "always" } } }));
  expect(await form()).toEqual({ novalidate: null, custom: true });
  // A host-authored novalidate on a native-mode form is left alone throughout.
  await suite.mount(enhanced(NAME, { formAttrs: "novalidate" }), opts(() => ({})));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").getAttribute("novalidate"))).toBe("");
  await setOptions(() => ({ validationBehavior: "aria" }));
  expect(await page().evaluate(() => document.getElementById("f").getAttribute("novalidate"))).toBe("");
  await setOptions(() => ({}));
  expect(await page().evaluate(() => document.getElementById("f").getAttribute("novalidate"))).toBe("");
});

// ---------------------------------------------------------------------------
// FORM-003 representative native validity
// ---------------------------------------------------------------------------

const validation = (name) => page().locator("ui-form").evaluate((el, n) => el.validation(n), name);
const commit = async (label, value) => {
  await page().getByLabel(label).fill(value);
  await page().getByLabel(label).press("Tab");
};
const DETAIL_KEYS = ["badInput", "customError", "patternMismatch", "rangeOverflow", "rangeUnderflow", "stepMismatch", "tooLong", "tooShort", "typeMismatch", "valueMissing", "valid"];

test("FORM-003 required identifies the field and its details", async () => {
  await suite.mount(enhanced(field({ name: "user", label: "User", attrs: "required" }) + NAME));
  await ready();
  expect(await clickSubmit()).toBe(0);
  const result = await validation("user");
  expect(result.isInvalid).toBe(true);
  expect(result.validationDetails.valueMissing).toBe(true);
  expect(result.validationErrors).toHaveLength(1);
  expect(result.validationErrors[0]).not.toBe("");
  expect((await read("user")).invalid).toBe("true");
  expect((await read("name")).invalid).toBeNull();
  expect((await validation("name")).isInvalid).toBe(false);
  await commit("User", "ada");
  expect((await read("user")).invalid).toBeNull();
  expect((await validation("user")).isInvalid).toBe(false);
  const live = await page().getByLabel("User").evaluate((el) => ({ valueMissing: el.validity.valueMissing }));
  expect(live.valueMissing).toBe(false);
});

test("FORM-003 pattern mismatch is reported with details", async () => {
  await suite.mount(enhanced(field({ name: "code", label: "Code", attrs: 'pattern="[a-z]+"' })));
  await ready();
  await commit("Code", "A1");
  const result = await validation("code");
  expect(result.isInvalid).toBe(true);
  expect(result.validationDetails.patternMismatch).toBe(true);
  expect(result.validationDetails.valueMissing).toBe(false);
  await commit("Code", "abc");
  expect((await validation("code")).isInvalid).toBe(false);
});

test("FORM-003 minlength is reported after a user edit", async () => {
  await suite.mount(enhanced(field({ name: "pin", label: "Pin", attrs: 'minlength="4"' })));
  await ready();
  await page().getByLabel("Pin").pressSequentially("ab");
  await page().getByLabel("Pin").press("Tab");
  const result = await validation("pin");
  expect(result.validationDetails.tooShort).toBe(true);
  expect(result.isInvalid).toBe(true);
  await page().getByLabel("Pin").focus();
  await page().getByLabel("Pin").pressSequentially("cd");
  await page().getByLabel("Pin").press("Tab");
  expect((await validation("pin")).isInvalid).toBe(false);
});

test("FORM-003 maxlength is enforced natively and stays valid", async () => {
  await suite.mount(enhanced(field({ name: "tag", label: "Tag", attrs: 'maxlength="3"' })));
  await ready();
  await page().getByLabel("Tag").pressSequentially("abcdef");
  await page().getByLabel("Tag").press("Tab");
  expect((await read("tag")).value).toBe("abc");
  const result = await validation("tag");
  expect(result.isInvalid).toBe(false);
  expect(result.validationDetails.tooLong).toBe(false);
});

test("FORM-003 number min max and step report the matching flags", async () => {
  await suite.mount(enhanced(field({ name: "qty", label: "Quantity", type: "number", attrs: 'min="1" max="10" step="1"' })));
  await ready();
  await commit("Quantity", "0");
  expect((await validation("qty")).validationDetails.rangeUnderflow).toBe(true);
  await commit("Quantity", "11");
  expect((await validation("qty")).validationDetails.rangeOverflow).toBe(true);
  await commit("Quantity", "2.5");
  expect((await validation("qty")).validationDetails.stepMismatch).toBe(true);
  await commit("Quantity", "5");
  expect((await validation("qty")).isInvalid).toBe(false);
});

test("FORM-003 email and url type mismatch is reported", async () => {
  await suite.mount(
    enhanced(field({ name: "mail", label: "Mail", type: "email" }) + field({ name: "site", label: "Site", type: "url" })),
  );
  await ready();
  await commit("Mail", "not-an-address");
  await commit("Site", "not a url");
  expect((await validation("mail")).validationDetails.typeMismatch).toBe(true);
  expect((await validation("site")).validationDetails.typeMismatch).toBe(true);
  await commit("Mail", "ada@example.com");
  expect((await validation("mail")).isInvalid).toBe(false);
  expect((await validation("site")).isInvalid).toBe(true);
});

test("FORM-003 textarea constraints are reported like input constraints", async () => {
  await suite.mount(enhanced(field({ name: "bio", label: "Bio", tag: "textarea", attrs: 'required minlength="5"' })));
  await ready();
  expect(await clickSubmit()).toBe(0);
  expect((await validation("bio")).validationDetails.valueMissing).toBe(true);
  await page().getByLabel("Bio").pressSequentially("abc");
  await page().getByLabel("Bio").press("Tab");
  expect((await validation("bio")).validationDetails.tooShort).toBe(true);
  expect((await read("bio")).invalid).toBe("true");
});

test("FORM-003 a synchronous validate result becomes the displayed messages", async () => {
  await suite.mount(
    enhanced(NAME + field({ name: "alias", label: "Alias" })),
    opts(() => ({
      fields: {
        name: { validate: (v) => (v === "x" ? "Not x" : true) },
        alias: { validate: (v) => (v === "y" ? ["Not y", "Still not y"] : null) },
      },
    })),
  );
  await ready();
  await commit("name", "x");
  await commit("alias", "y");
  const single = await validation("name");
  expect(single.validationErrors).toEqual(["Not x"]);
  expect(single.validationDetails.customError).toBe(true);
  expect((await read("name")).error.text).toBe("Not x");
  expect((await validation("alias")).validationErrors).toEqual(["Not y", "Still not y"]);
  expect((await read("alias")).error.text).toBe("Not y Still not y");
  expect((await read("alias")).customError).toBe(true);
  await commit("alias", "ok");
  expect((await read("alias")).customError).toBe(false);
  expect((await read("alias")).invalid).toBeNull();
});

test("FORM-003 a custom error takes precedence over a native constraint message", async () => {
  await suite.mount(
    enhanced(field({ name: "code", label: "Code", attrs: 'required minlength="3"' })),
    opts(() => ({ fields: { code: { validate: (v) => (v === "" ? "Custom: enter a code" : true) } } })),
  );
  await ready();
  expect(await clickSubmit()).toBe(0);
  expect((await read("code")).error.text).toBe("Custom: enter a code");
  await page().getByLabel("Code").pressSequentially("a");
  await page().getByLabel("Code").press("Tab");
  const after = await read("code");
  expect(after.invalid).toBe("true");
  expect(after.error.text).not.toBe("Custom: enter a code");
  expect(after.error.text).not.toBe("");
  expect((await validation("code")).validationDetails.tooShort).toBe(true);
});

test("FORM-003 validation details are a plain snapshot of ValidityState", async () => {
  await suite.mount(enhanced(field({ name: "user", label: "User", attrs: "required" })));
  await ready();
  expect(await clickSubmit()).toBe(0);
  const info = await page().locator("ui-form").evaluate((el) => {
    const details = el.validation("user").validationDetails;
    const live = document.getElementById("user").validity;
    return {
      keys: Object.keys(details).sort(),
      booleans: Object.values(details).every((v) => typeof v === "boolean"),
      plain: Object.getPrototypeOf(details) === Object.prototype || Object.isFrozen(details),
      notLive: !(details instanceof ValidityState),
      matches: Object.keys(details).every((k) => details[k] === live[k]),
    };
  });
  expect(info.keys).toEqual([...DETAIL_KEYS].sort());
  expect(info).toMatchObject({ booleans: true, plain: true, notLive: true, matches: true });
});

// ---------------------------------------------------------------------------
// FORM-004 server errors
// ---------------------------------------------------------------------------

const SERVER = () => ({ validationErrors: { email: "Already registered", name: ["Too short", "Bad characters"] } });
const TWO = enhanced(field({ name: "email", type: "email", label: "Email" }) + NAME);

test("FORM-004 server errors for two names reach their own fields", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  const email = await read("email");
  const name = await read("name");
  expect(email.error).toMatchObject({ text: "Already registered", hidden: false });
  expect(name.error).toMatchObject({ text: "Too short Bad characters", hidden: false });
  expect(email.invalid).toBe("true");
  expect(email.describedby).toBe(email.error.id);
  expect(email.state).toContain("invalid");
  expect(name.state).toContain("invalid");
  expect(email.customError).toBe(true);
  expect(await clickSubmit()).toBe(0);
});

test("FORM-004 server error values are normalised and unmatched names are ignored", async () => {
  await suite.mount(
    enhanced(field({ name: "email", type: "email", label: "Email" }) + NAME + field({ name: "", id: "anon", label: "Anonymous" })),
    opts(() => ({ validationErrors: { email: "", name: ["", "Real"], nobody: "Nowhere", "": "No name" } })),
  );
  await ready();
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).error.text).toBe("Real");
  expect((await read("anon")).invalid).toBeNull();
  expect((await read("anon")).customError).toBe(false);
});

test("FORM-004 an accepted edit clears only that field's server error", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  await commit("Email", "ada@example.com");
  const email = await read("email");
  expect(email).toMatchObject({ invalid: null, customError: false });
  expect(email.error.hidden).toBe(true);
  expect(email.describedby).toBeNull();
  const name = await read("name");
  expect(name.invalid).toBe("true");
  expect(name.error.text).toBe("Too short Bad characters");
});

test("FORM-004 typing without a commit leaves the server error in place", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  await page().getByLabel("Email").pressSequentially("ada@example.com");
  expect((await read("email")).invalid).toBe("true");
  expect((await read("email")).error.text).toBe("Already registered");
  await page().getByLabel("Email").press("Tab");
  expect((await read("email")).invalid).toBeNull();
});

test("FORM-004 a new snapshot object re-shows errors and the same object does not", async () => {
  await remember("__errors", (key) => {
    window[key] = { email: "Already registered", name: ["Too short"] };
  });
  await suite.mount(TWO, opts(() => ({ validationErrors: window.__errors })));
  await ready();
  await commit("Email", "ada@example.com");
  expect((await read("email")).invalid).toBeNull();
  // Same object identity: nothing new to show.
  await setOptions(() => ({ validationErrors: window.__errors }));
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBe("true");
  // A different object, even with equal contents, is a new snapshot.
  await setOptions(() => ({ validationErrors: { ...window.__errors } }));
  expect((await read("email")).error.text).toBe("Already registered");
  expect((await read("name")).error.text).toBe("Too short");
});

test("FORM-004 reset clears server errors and the old snapshot cannot reappear", async () => {
  await remember("__errors", (key) => {
    window[key] = { email: "Already registered", name: "Too short", ghost: "No field for this" };
  });
  await suite.mount(TWO, opts(() => ({ validationErrors: window.__errors })));
  await ready();
  await activate("Reset");
  await expect.poll(async () => (await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBeNull();
  expect(await page().locator("ui-form").evaluate((el) => el.remainingServerErrors())).toEqual({});
  await setOptions(() => ({ validationErrors: window.__errors }));
  expect((await read("email")).invalid).toBeNull();
  await setOptions(() => ({ validationErrors: { ...window.__errors } }));
  expect((await read("email")).invalid).toBe("true");
});

test("FORM-004 a snapshot supplied after a reset event is not cleared by that reset", async () => {
  await suite.mount(TWO);
  await ready();
  await page().getByLabel("Email").fill("typed@example.com");
  await page().getByLabel("name").fill("typed");
  await page().getByLabel("name").press("Tab");
  // The host replies to the reset event with fresh server errors, before the browser has finished
  // restoring values and before the family's post-reset observation (the next task) runs.
  await page().evaluate(() => {
    document.getElementById("f").reset();
    document.querySelector("ui-form").options = { validationErrors: { email: "Fresh email error", name: "Fresh name error" } };
  });
  // The post-reset observation is complete once both fields have re-read their restored values
  // (dirty gives way to empty). The fresh errors must still show after it.
  await expect.poll(() => tokens("email")).toBe("invalid empty");
  await expect.poll(() => tokens("name")).toBe("invalid empty");
  // Let any remaining task queued by the reset run before looking at the result.
  await page().evaluate(
    () =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(null);
      }),
  );
  expect((await read("email")).error).toMatchObject({ text: "Fresh email error", hidden: false });
  expect((await read("name")).error).toMatchObject({ text: "Fresh name error", hidden: false });
  expect(await page().locator("ui-form").evaluate((el) => el.remainingServerErrors())).toEqual({ email: "Fresh email error", name: "Fresh name error" });
});

test("FORM-004 a blocked submission does not clear an error the user has not fixed", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  expect(await clickSubmit()).toBe(0);
  // The server error is still the displayed one: submitting is not an edit.
  const before = await read("name");
  expect(before.error.text).toBe("Too short Bad characters");
  expect((await read("email")).invalid).toBe("true");
  expect((await read("email")).error.text).toBe("Already registered");
  await commit("name", "Ada");
  expect((await read("name")).invalid).toBeNull();
});

test("FORM-004 a null or empty snapshot removes the displayed server errors", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  await setOptions(() => ({ validationErrors: null }));
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBeNull();
  await setOptions(SERVER);
  expect((await read("email")).invalid).toBe("true");
  await setOptions(() => ({ validationErrors: {} }));
  expect((await read("email")).invalid).toBeNull();
  await setOptions(SERVER);
  await setOptions(() => ({}));
  expect((await read("name")).invalid).toBeNull();
});

test("FORM-004 server errors in aria mode show and clear by the same rules", async () => {
  await suite.mount(enhanced(field({ name: "email", type: "email", label: "Email" }) + NAME, { hostAttrs: 'validation-behavior="aria"' }), opts(SERVER));
  await ready();
  expect((await read("email")).invalid).toBe("true");
  expect((await read("email")).customError).toBe(false);
  expect(await clickSubmit()).toBe(1);
  await commit("Email", "ada@example.com");
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-004 fields sharing a name show and clear together", async () => {
  await suite.mount(
    enhanced(field({ name: "tag", id: "tag1", label: "First" }) + field({ name: "tag", id: "tag2", label: "Second" })),
    opts(() => ({ validationErrors: { tag: "Duplicate" } })),
  );
  await ready();
  expect((await read("tag1")).invalid).toBe("true");
  expect((await read("tag2")).invalid).toBe("true");
  await commit("First", "x");
  expect((await read("tag1")).invalid).toBeNull();
  expect((await read("tag2")).invalid).toBeNull();
});

// ---------------------------------------------------------------------------
// FORM-005 reset, dirty and touched
// ---------------------------------------------------------------------------

const ADA = field({ name: "user", label: "User", attrs: 'required value="Ada"' }) + field({ name: "other", label: "Other" });
const formData = () => page().evaluate(() => [...new FormData(document.getElementById("f"))]);

test("FORM-005 reset restores defaults and clears display, dirty and touched", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  expect((await read("user")).state).toBeNull();
  await commit("User", "");
  const edited = await read("user");
  expect(edited.invalid).toBe("true");
  expect(edited.state.split(" ")).toEqual(expect.arrayContaining(["invalid", "empty", "dirty", "touched"]));
  await activate("Reset");
  await expect.poll(async () => (await read("user")).state).toBeNull();
  const after = await read("user");
  expect(after).toMatchObject({ value: "Ada", invalid: null });
  expect(after.error.hidden).toBe(true);
  expect(await formData()).toEqual([["user", "Ada"], ["other", ""]]);
});

test("FORM-005 form.reset behaves like the reset button", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await commit("User", "");
  expect((await read("user")).invalid).toBe("true");
  await page().evaluate(() => document.getElementById("f").reset());
  await expect.poll(async () => (await read("user")).state).toBeNull();
  expect((await read("user")).value).toBe("Ada");
  expect((await read("user")).invalid).toBeNull();
});

test("FORM-005 dirty follows the baseline and touched needs an edit then a blur", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await page().getByLabel("User").fill("Grace");
  expect(await tokens("user")).toBe("dirty");
  await page().getByLabel("User").fill("Ada");
  expect(await tokens("user")).toBeNull();
  await page().getByLabel("User").press("Tab");
  expect(await tokens("user")).toBe("touched");
});

test("FORM-005 a blur with no edit does not touch the field", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await page().getByLabel("User").focus();
  await page().getByLabel("User").press("Tab");
  await page().getByLabel("Other").press("Tab");
  expect(await tokens("user")).toBeNull();
  expect(await tokens("other")).toBe("empty");
});

test("FORM-005 a host-assigned value is sampled on refresh and reset restores the default", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await page().evaluate(() => {
    document.getElementById("user").value = "";
  });
  expect(await tokens("user")).toBeNull(); // not observed until refresh
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await tokens("user")).split(" ")).toEqual(["empty", "dirty"]);
  await activate("Reset");
  await expect.poll(() => tokens("user")).toBeNull();
  expect((await read("user")).value).toBe("Ada");
});

test("FORM-005 changing the default value moves the baseline", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await page().evaluate(() => {
    const control = document.getElementById("user");
    control.value = "typed"; // marks the value dirty so the default no longer drives it
    control.defaultValue = "Base";
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await tokens("user")).toBe("dirty");
  await page().evaluate(() => {
    document.getElementById("user").value = "Base";
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await tokens("user")).toBeNull();
  await page().evaluate(() => {
    document.getElementById("user").value = "typed";
  });
  await activate("Reset");
  await expect.poll(async () => (await read("user")).value).toBe("Base");
  expect(await tokens("user")).toBeNull();
});

test("FORM-005 a cancelled reset leaves values and re-samples dirty", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await commit("User", "");
  expect((await read("user")).invalid).toBe("true");
  await page().evaluate(() => {
    document.getElementById("f").addEventListener("reset", (event) => event.preventDefault());
  });
  await activate("Reset");
  // Display clears as it does in the source; the value was not restored, so dirty and empty stay.
  await expect.poll(async () => (await read("user")).invalid).toBeNull();
  const after = await read("user");
  expect(after.value).toBe("");
  expect(after.state.split(" ")).toEqual(expect.arrayContaining(["empty", "dirty"]));
  expect(after.state).not.toContain("touched");
});

test("FORM-005 a host-controlled invalid survives reset", async () => {
  await suite.mount(enhanced(ADA), opts(() => ({ fields: { user: { invalid: true } } })));
  await ready();
  expect((await read("user")).invalid).toBe("true");
  await page().getByLabel("User").fill("x");
  await activate("Reset");
  await expect.poll(async () => (await read("user")).value).toBe("Ada");
  expect((await read("user")).invalid).toBe("true");
});

async function importBehaviour() {
  await page().evaluate(async (url) => {
    window.__form = await import(url);
  }, BEHAVIOUR);
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__form).catch(() => undefined));
}

/** A form attached directly, with one consumer field the form does not bind itself. */
const CONSUMER = `<form id="f"><div id="consumer">
  <label data-ui-part="label" for="c">Consumer</label>
  <input id="c" name="consumer" data-ui-part="input">
  <span data-ui-part="error" hidden></span></div>${SUBMIT}</form>`;

/**
 * Direct attachments are destroyed before the case ends: removing the fixture does not
 * disconnect a handle that no element owns, and the harness checks resources right after removal.
 */
async function destroyDirect() {
  await page().evaluate(() => {
    for (const handle of window.__destroy ?? []) handle.destroy();
    delete window.__destroy;
  });
}

test("FORM-005 a manual source clears server errors only when the host commits", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  try {
    await page().evaluate(() => {
      window.__value = "base";
      const formHandle = window.__form.attachForm(document.getElementById("f"), { validationErrors: { consumer: "Taken" } });
      window.__field = window.__form.attachField(document.getElementById("consumer"), {
        events: "manual",
        source: { value: () => window.__value, baseline: () => "base" },
      });
      window.__destroy = [window.__field, formHandle];
      document.getElementById("f").addEventListener("reset", () => {
        window.__value = "base";
      });
    });
    expect((await read("c")).invalid).toBe("true");
    // The user edits and leaves the control, but the host refuses the request: no commit, no change.
    await page().getByLabel("Consumer").fill("abc");
    await page().getByLabel("Consumer").press("Tab");
    expect((await read("c")).invalid).toBe("true");
    // The host accepts a value and commits.
    await page().evaluate(() => {
      window.__value = "abc";
      window.__field.edited();
      window.__field.commit();
    });
    const accepted = await read("c");
    expect(accepted.invalid).toBeNull();
    expect(accepted.state).toContain("dirty");
    await activate("Reset");
    await expect.poll(async () => (await read("c")).state ?? "").not.toContain("dirty");
  } finally {
    await destroyDirect();
    suite.trackHostCleanup(() => page().evaluate(() => { delete window.__field; delete window.__value; }).catch(() => undefined));
  }
});

test("FORM-005 a manual field still observes leaving the field and a blocked submission", async () => {
  await suite.mount(CONSUMER.replace('data-ui-part="input">', 'data-ui-part="input" required>'));
  await importBehaviour();
  try {
    await page().evaluate(() => {
      window.__value = "";
      const formHandle = window.__form.attachForm(document.getElementById("f"));
      window.__field = window.__form.attachField(document.getElementById("consumer"), {
        events: "manual",
        source: { value: () => window.__value, baseline: () => "" },
      });
      window.__destroy = [window.__field, formHandle];
    });
    // An edit the host drives, then focus leaves the control: touched, as in native mode.
    await page().getByLabel("Consumer").focus();
    await page().evaluate(() => window.__field.edited());
    expect((await read("c")).state ?? "").not.toContain("touched");
    await page().getByLabel("Consumer").press("Tab");
    expect((await read("c")).state ?? "").toContain("touched");
    // The empty required control blocks submission: the field reports it and takes focus.
    await activate("Save");
    await expect.poll(async () => (await read("c")).invalid).toBe("true");
    expect((await read("c")).state).toContain("invalid");
    expect(await page().evaluate(() => document.activeElement?.id)).toBe("c");
  } finally {
    await destroyDirect();
    suite.trackHostCleanup(() => page().evaluate(() => { delete window.__field; delete window.__value; }).catch(() => undefined));
  }
});

test("FORM-005 the post-reset observation sees the restored values after a trusted click", async () => {
  await suite.mount(enhanced(field({ name: "plain", label: "Plain" })));
  await ready();
  await page().getByLabel("Plain").fill("typed");
  expect(await tokens("plain")).toBe("dirty");
  await page().getByRole("button", { name: "Reset" }).click();
  // Restored values are empty again; an observation made before restoration would still say dirty.
  await expect.poll(() => tokens("plain")).toBe("empty");
});

// ---------------------------------------------------------------------------
// FORM-006 relationships and generated IDs
// ---------------------------------------------------------------------------

const HOSTED = field({ name: "user", label: "User", attrs: 'required aria-describedby="host-a"', description: "Help" });

test("FORM-006 owned description and error tokens merge after host tokens and leave cleanly", async () => {
  await suite.mount(enhanced(HOSTED));
  await ready();
  expect((await read("user")).describedby).toBe("host-a user-help");
  expect(await clickSubmit()).toBe(0);
  const shown = await read("user");
  expect(shown.describedby).toBe(`host-a user-help ${shown.error.id}`);
  await commit("User", "ada");
  expect((await read("user")).describedby).toBe("host-a user-help");
});

test("FORM-006 a host change to describedby survives and owned tokens are re-merged", async () => {
  await suite.mount(enhanced(HOSTED));
  await ready();
  await page().evaluate(() => document.getElementById("user").setAttribute("aria-describedby", "host-b"));
  expect((await read("user")).describedby).toBe("host-b");
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("user")).describedby).toBe("host-b user-help");
});

test("FORM-006 destroy restores aria-describedby only if it still equals the last write", async () => {
  const describedbyAfterRemoval = async (markup, change) => {
    await suite.mount(markup);
    await ready();
    const control = await page().evaluateHandle(() => document.getElementById("user"));
    if (change) await page().evaluate(change);
    await page().locator("ui-form").evaluate((el) => el.remove());
    return control.evaluate((el) => el.getAttribute("aria-describedby"));
  };
  expect(await describedbyAfterRemoval(enhanced(HOSTED))).toBe("host-a");
  expect(await describedbyAfterRemoval(enhanced(field({ name: "user", label: "User", description: "Help" })))).toBeNull();
  expect(await describedbyAfterRemoval(enhanced(HOSTED), () => document.getElementById("user").setAttribute("aria-describedby", "host-z"))).toBe("host-z");
});

test("FORM-006 missing part IDs are generated, unique and removed on destroy", async () => {
  const bare = (name) => `<div data-ui-part="field"><label data-ui-part="label" for="${name}">${name}</label><input id="${name}" name="${name}" data-ui-part="input"><span data-ui-part="description">Help</span><span data-ui-part="error" hidden></span></div>`;
  await suite.mount(enhanced(bare("a")) + enhanced(bare("b")).replace('id="f"', 'id="g"'));
  await page().locator("ui-form").first().waitFor();
  await expect(page().locator("ui-form").nth(1)).toHaveAttribute("data-ui-ready", "true");
  const ids = await page().evaluate(() =>
    [...document.querySelectorAll('[data-ui-part="description"], [data-ui-part="error"]')].map((el) => el.id),
  );
  expect(ids).toHaveLength(4);
  for (const id of ids) expect(id).toMatch(/^ui-form-\d+$/);
  expect(new Set(ids).size).toBe(4);
  // A host ID is never replaced.
  await suite.mount(enhanced(field({ name: "user", label: "User", description: "Help" })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("user-help").id)).toBe("user-help");
  // Generated IDs are removed on destroy.
  await suite.mount(enhanced(bare("a")));
  await ready();
  const description = await page().evaluateHandle(() => document.querySelector('[data-ui-part="description"]'));
  expect(await description.evaluate((el) => el.id)).toMatch(/^ui-form-\d+$/);
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(await description.evaluate((el) => el.hasAttribute("id"))).toBe(false);
});

test("FORM-006 a native label needs no aria-labelledby", async () => {
  await suite.mount(enhanced(NAME));
  await ready();
  expect((await read("name")).labelledby).toBeNull();
  await expect(page().getByLabel("name")).toBeVisible();
});

test("FORM-006 a non-native label is attached with aria-labelledby", async () => {
  await suite.mount(enhanced(field({ name: "city", label: "City", nativeLabel: false, attrs: 'aria-labelledby="host-l"' })));
  await ready();
  expect((await read("city")).labelledby).toBe("host-l city-label");
  await expect(page().getByRole("textbox", { name: "City" })).toBeVisible();
});

test("FORM-006 removing a part removes only its token", async () => {
  await suite.mount(enhanced(HOSTED));
  await ready();
  await page().evaluate(() => document.getElementById("user-help").remove());
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("user")).describedby).toBe("host-a");
});

test("FORM-006 the accessible description includes the displayed error", async () => {
  await suite.mount(enhanced(field({ name: "user", label: "User", attrs: "required", description: "Help text" })));
  await ready();
  await expect(page().getByLabel("User")).toHaveAccessibleDescription("Help text");
  expect(await clickSubmit()).toBe(0);
  const description = await page().getByLabel("User").evaluate((el) => el.ariaDescription ?? null);
  const error = (await read("user")).error.text;
  await expect(page().getByLabel("User")).toHaveAccessibleDescription(`Help text ${error}`);
  expect(description === null || typeof description === "string").toBe(true);
});

// ---------------------------------------------------------------------------
// FORM-007 Input, TextArea, Label, Text, FieldError
// ---------------------------------------------------------------------------

/** Count native input, change and ui-* events on the form, and who owns them. */
async function watchEvents() {
  await page().evaluate(() => {
    window.__events = [];
    const form = document.getElementById("f");
    for (const type of ["input", "change", "ui-view-change", "ui-value-request", "ui-input-request", "ui-value-change"]) {
      form.addEventListener(type, (event) => window.__events.push(event.type));
    }
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__events).catch(() => undefined));
}
const events = () => page().evaluate(() => window.__events);

test("FORM-007 the parts work natively without enhancement", async () => {
  await suite.mount(plain(EMAIL.replace("required", 'required aria-describedby="email-help"') + NAME));
  await watchEvents();
  await page().getByText("Email", { exact: true }).click();
  await expect(page().getByLabel("Email")).toBeFocused();
  await page().getByLabel("Email").pressSequentially("abc");
  await page().getByLabel("Email").press("Tab");
  expect(await events()).toEqual(["input", "input", "input", "change"]);
  await expect(page().getByLabel("Email")).toHaveAccessibleDescription("Use your work address.");
  await expect(page().getByRole("textbox", { name: "name" })).toBeVisible();
  const marked = await page().evaluate(() =>
    [...document.querySelectorAll("#fixture *")].flatMap((el) => el.getAttributeNames().filter((n) => n.startsWith("data-ui-") && n !== "data-ui-part")),
  );
  expect(marked).toEqual([]);
});

test("FORM-007 enhancement leaves native editing events and accessible names unchanged", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  await watchEvents();
  await page().getByText("Email", { exact: true }).click();
  await expect(page().getByLabel("Email")).toBeFocused();
  await page().getByLabel("Email").pressSequentially("abc");
  await page().getByLabel("Email").press("Tab");
  expect(await events()).toEqual(["input", "input", "input", "change"]);
  await expect(page().getByLabel("Email")).toHaveAccessibleDescription(/Use your work address\./);
  await expect(page().getByRole("textbox", { name: "Email" })).toBeVisible();
});

test("FORM-007 textarea editing and submission stay native", async () => {
  await suite.mount(enhanced(field({ name: "bio", label: "Bio", tag: "textarea" })));
  await ready();
  await page().getByLabel("Bio").pressSequentially("one");
  await page().getByLabel("Bio").press("Enter");
  await page().getByLabel("Bio").pressSequentially("two");
  expect(await clickSubmit()).toBe(1);
  expect((await formData())[0][1].replace(/\r\n/g, "\n")).toBe("one\ntwo");
  expect(await page().getByLabel("Bio").inputValue()).toBe("one\ntwo");
});

test("FORM-007 select, cut, paste and undo are not disturbed", async () => {
  await suite.mount(enhanced(NAME));
  await ready();
  // The family never assigns `value` after attach: count assignments through the prototype setter.
  await page().evaluate(() => {
    window.__writes = 0;
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    window.__descriptor = descriptor;
    Object.defineProperty(HTMLInputElement.prototype, "value", {
      configurable: true,
      get: descriptor.get,
      set(next) {
        window.__writes += 1;
        descriptor.set.call(this, next);
      },
    });
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        Object.defineProperty(HTMLInputElement.prototype, "value", window.__descriptor);
        delete window.__descriptor;
        delete window.__writes;
      })
      .catch(() => undefined),
  );
  const input = page().getByLabel("name");
  await input.pressSequentially("hello world");
  await input.press("ControlOrMeta+a");
  await input.pressSequentially("x");
  expect(await input.inputValue()).toBe("x");
  await input.press("Backspace");
  await input.pressSequentially("one two");
  // Home moves the caret on Chromium only on this platform set; arrow keys move it everywhere.
  for (let index = 0; index < 7; index += 1) await input.press("ArrowLeft");
  await input.press("Shift+ArrowRight");
  await input.press("Shift+ArrowRight");
  await input.press("Shift+ArrowRight");
  await input.pressSequentially("1");
  expect(await input.inputValue()).toBe("1 two");
  await input.press("Tab");
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await page().evaluate(() => window.__writes)).toBe(0);
  expect(await input.inputValue()).toBe("1 two");
});

test("FORM-007 description and error keep the host's element type", async () => {
  const markup = `<div data-ui-part="field"><label data-ui-part="label" for="a">A</label><input id="a" name="a" data-ui-part="input" required>
    <p data-ui-part="description" id="a-help">Paragraph help</p><div data-ui-part="error" id="a-error" hidden></div></div>
    <div data-ui-part="field"><label data-ui-part="label" for="b">B</label><input id="b" name="b" data-ui-part="input">
    <span data-ui-part="description" id="b-help">Span help</span><span data-ui-part="error" id="b-error" hidden></span></div>`;
  await suite.mount(enhanced(markup), opts(() => ({ validationErrors: { b: "Bad B" } })));
  await ready();
  expect(await page().evaluate(() => ["a-help", "a-error", "b-help", "b-error"].map((id) => document.getElementById(id).localName))).toEqual(["p", "div", "span", "span"]);
  expect((await read("b")).describedby).toBe("b-help b-error");
  expect(await clickSubmit()).toBe(0);
  expect((await read("a")).describedby).toBe("a-help a-error");
});

test("FORM-007 an unenhanced error part is plain host content", async () => {
  await suite.mount(
    plain(`<div data-ui-part="field"><label for="u">User</label><input id="u" name="u" aria-describedby="u-error" data-ui-part="input"><span id="u-error" data-ui-part="error">Already used</span></div>`),
  );
  await expect(page().getByLabel("User")).toHaveAccessibleDescription("Already used");
  const attributes = await page().evaluate(() => ({
    input: document.getElementById("u").getAttributeNames().sort(),
    error: document.getElementById("u-error").getAttributeNames().sort(),
  }));
  expect(attributes.input).toEqual(["aria-describedby", "data-ui-part", "id", "name"]);
  expect(attributes.error).toEqual(["data-ui-part", "id"]);
});

// ---------------------------------------------------------------------------
// FORM-008 Heading, Header, Keyboard
// ---------------------------------------------------------------------------

test("FORM-008 Heading is a real heading at its chosen level", async () => {
  await suite.mount(enhanced([1, 2, 3, 4, 5, 6].map((n) => `<h${n}>Level ${n}</h${n}>`).join("") + NAME));
  await ready();
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(page().getByRole("heading", { level, name: `Level ${level}` })).toHaveCount(1);
  }
});

test("FORM-008 Header is the native header element", async () => {
  await suite.mount(enhanced(`<header id="h"><h2>Account</h2><p>Details</p></header>${NAME}`));
  await ready();
  expect(await page().evaluate(() => ({ tag: document.getElementById("h").localName, text: document.getElementById("h").textContent }))).toEqual({ tag: "header", text: "AccountDetails" });
});

test("FORM-008 Keyboard is a kbd element", async () => {
  await suite.mount(enhanced(`<p>Press <kbd id="k" dir="ltr">Ctrl</kbd> + <kbd>K</kbd></p>${NAME}`));
  await ready();
  expect(await page().evaluate(() => ({ tag: document.getElementById("k").localName, dir: document.getElementById("k").dir, text: document.getElementById("k").textContent }))).toEqual({ tag: "kbd", dir: "ltr", text: "Ctrl" });
});

test("FORM-008 the leaf parts gain no lifecycle, focus stop or shortcut behaviour", async () => {
  const leaves = '<h3 id="hd">Heading</h3><header id="hr">Header</header><p>Use <kbd id="kb" dir="ltr">Ctrl+K</kbd></p>';
  await suite.mount(enhanced(leaves + NAME));
  await ready();
  const outer = () => page().evaluate(() => ["hd", "hr", "kb"].map((id) => document.getElementById(id).outerHTML));
  const before = await outer();
  await page().locator("ui-form").evaluate((el) => {
    el.options = { validationBehavior: "aria" };
    el.refresh();
  });
  expect(await outer()).toEqual(before);
  await page().evaluate(() => {
    window.__keys = [];
    window.__keyListener = (event) => window.__keys.push([event.key, event.defaultPrevented]);
    document.addEventListener("keydown", window.__keyListener);
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        document.removeEventListener("keydown", window.__keyListener);
        delete window.__keyListener;
        delete window.__keys;
      })
      .catch(() => undefined),
  );
  const stops = [];
  await page().locator("#before-fixture").focus();
  for (let index = 0; index < 5; index += 1) {
    await page().keyboard.press("Tab");
    stops.push(await page().evaluate(() => document.activeElement.id || document.activeElement.localName));
  }
  expect(stops).not.toContain("hd");
  expect(stops).not.toContain("hr");
  expect(stops).not.toContain("kb");
  await page().keyboard.press("ControlOrMeta+k");
  expect((await page().evaluate(() => window.__keys)).filter(([key]) => key === "k").every(([, prevented]) => prevented === false)).toBe(true);
  const survivors = await page().evaluateHandle(() => ["hd", "hr", "kb"].map((id) => document.getElementById(id)));
  const snapshot = await survivors.evaluate((nodes) => nodes.map((node) => node.outerHTML));
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(await survivors.evaluate((nodes) => nodes.map((node) => node.outerHTML))).toEqual(snapshot);
});

test("FORM-008 leaf parts hold no resources", async () => {
  await suite.mount('<h2>Title</h2><header>Header</header><kbd dir="ltr">Esc</kbd><p>Text part</p>');
  const snapshot = await readResources(page());
  expect(snapshot.totals).toEqual({ attachments: 0, machines: 0, listeners: 0, timers: 0, frames: 0, observers: 0, captures: 0, subscriptions: 0, operations: 0, services: 0 });
});

// ---------------------------------------------------------------------------
// FORM-009 submission, disabled and read-only
// ---------------------------------------------------------------------------

const AVAILABILITY =
  field({ name: "off", label: "Off", attrs: "disabled value=\"o\"" }) +
  field({ name: "ro", label: "Read only", attrs: 'readonly value="r"' }) +
  field({ name: "on", label: "On", attrs: 'value="n"' });
const SUBMITTED = [["ro", "r"], ["on", "n"]];

test("FORM-009 disabled fields are not submitted and read-only fields are", async () => {
  await suite.mount(plain(AVAILABILITY, { buttons: "" }));
  expect(await formData()).toEqual(SUBMITTED);
  await suite.mount(enhanced(AVAILABILITY, { buttons: "" }));
  await ready();
  expect(await formData()).toEqual(SUBMITTED);
  expect(await tokens("off")).toBe("disabled");
  expect(await tokens("ro")).toBe("readonly");
  expect(await tokens("on")).toBeNull();
  expect(await page().evaluate(() => [document.getElementById("off").disabled, document.getElementById("ro").readOnly, document.getElementById("on").disabled, document.getElementById("on").readOnly])).toEqual([true, true, false, false]);
});

test("FORM-009 a disabled fieldset disables its fields except in the first legend", async () => {
  const inside = '<span data-ui-part="field" id="lg"><label data-ui-part="label" for="lgi">Legend field</label><input id="lgi" name="legend" value="L" data-ui-part="input"></span>';
  const markup = `<ui-form><form id="f" data-ui-part="form"><fieldset disabled><legend>${inside}</legend>${field({ name: "body", label: "Body", attrs: 'value="b"' })}</fieldset>${SUBMIT}</form></ui-form>`;
  await suite.mount(markup);
  await ready();
  expect(await formData()).toEqual([["legend", "L"]]);
  expect(await tokens("lgi")).toBeNull();
  expect(await tokens("body")).toBe("disabled");
});

test("FORM-009 an externally associated input is submitted and stays native", async () => {
  await suite.mount(enhanced(NAME) + '<input id="ext" name="ext" form="f" required>');
  await ready();
  expect(await clickSubmit()).toBe(0); // the external required input blocks natively
  await page().locator("#ext").fill("outside");
  expect(await clickSubmit()).toBe(1);
  expect(await formData()).toEqual([["name", ""], ["ext", "outside"]]);
  const external = await page().locator("#ext").evaluate((el) => el.getAttributeNames().sort());
  expect(external).toEqual(["form", "id", "name", "required"]);
});

test("FORM-009 custom validity is not written to a disabled control", async () => {
  await suite.mount(enhanced(field({ name: "name", label: "Name", attrs: "disabled" })), opts(() => ({ fields: { name: { validate: () => "always" } } })));
  await ready();
  expect((await read("name")).customError).toBe(false);
  await page().evaluate(() => document.getElementById("name").removeAttribute("disabled"));
  await expect.poll(async () => (await read("name")).customError).toBe(true);
});

test("FORM-009 disabled and read-only tokens follow host changes", async () => {
  await suite.mount(enhanced(NAME));
  await ready();
  expect(await tokens("name")).toBe("empty");
  await page().evaluate(() => (document.getElementById("name").disabled = true));
  await expect.poll(() => tokens("name")).toBe("disabled empty");
  await page().evaluate(() => {
    document.getElementById("name").disabled = false;
    document.getElementById("name").readOnly = true;
  });
  await expect.poll(() => tokens("name")).toBe("readonly empty");
  await page().evaluate(() => (document.getElementById("name").readOnly = false));
  await expect.poll(() => tokens("name")).toBe("empty");
});

// ---------------------------------------------------------------------------
// FORM-010 replacement and stale registrations
// ---------------------------------------------------------------------------

const NAME_CONTROL = '<input id="name" name="name" data-ui-part="input">';
const swapControl = () =>
  page().evaluate((html) => {
    const old = document.getElementById("name");
    const holder = document.createElement("div");
    holder.innerHTML = html;
    old.replaceWith(holder.firstElementChild);
    window.__old = old;
  }, NAME_CONTROL);

test("FORM-010 replacing a field control rebinds without touching the old one", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { name: "Taken" } })));
  await ready();
  expect((await read("name")).invalid).toBe("true");
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__old).catch(() => undefined));
  await swapControl();
  await expect.poll(() => page().evaluate(() => window.__old.hasAttribute("aria-invalid"))).toBe(false);
  expect(await page().evaluate(() => ({ custom: window.__old.validity.customError, attrs: window.__old.getAttributeNames().sort() }))).toEqual({ custom: false, attrs: ["data-ui-part", "id", "name", "type"] });
  await expect.poll(async () => (await read("name")).invalid).toBe("true");
  // Clear the name on the new control; a further replacement does not resurrect it.
  await commit("name", "Ada");
  expect((await read("name")).invalid).toBeNull();
  await swapControl();
  await expect.poll(() => page().evaluate(() => document.getElementById("name").value)).toBe("");
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("name")).invalid).toBeNull();
  expect((await read("name")).customError).toBe(false);
});

test("FORM-010 replacing a field during validate leaves the replacement untouched", async () => {
  await suite.mount(
    enhanced(NAME),
    opts((arg) => ({
      fields: {
        name: {
          validate: (value) => {
            if (value === "boom" && !window.__replaced) {
              window.__replaced = true;
              const wrapper = document.getElementById("name-field");
              wrapper.innerHTML = arg;
            }
            return value === "boom" ? "stale" : true;
          },
        },
      },
    }), `<label data-ui-part="label" for="name">name</label>${NAME_CONTROL}<span data-ui-part="error" hidden></span>`),
  );
  await ready();
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__replaced).catch(() => undefined));
  await page().getByLabel("name").fill("boom");
  await expect.poll(() => page().evaluate(() => window.__replaced)).toBe(true);
  await page().locator("ui-form").evaluate((el) => el.refresh());
  await expect.poll(async () => (await read("name")).value).toBe("");
  const state = await read("name");
  expect(state.invalid).toBeNull();
  expect(state.customError).toBe(false);
  expect(state.error.hidden).toBe(true);
});

test("FORM-010 moving a field wrapper keeps one binding", async () => {
  await suite.mount(enhanced(NAME + EMAIL));
  await ready();
  const before = (await readResources(page())).totals;
  await page().evaluate(() => {
    const form = document.getElementById("f");
    form.insertBefore(document.getElementById("email-field"), document.getElementById("name-field"));
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  const after = (await readResources(page())).totals;
  expect(after).toEqual(before);
  await watchEvents();
  await commit("name", "x");
  expect(await events()).toEqual(["input", "change"]);
  expect(await tokens("name")).toBe("touched dirty".split(" ").sort((a, b) => ["dirty", "touched"].indexOf(a) - ["dirty", "touched"].indexOf(b)).join(" "));
});

test("FORM-010 a replaced wrapper does not inherit display state", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { name: "Taken" } })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
  await page().evaluate((html) => {
    document.getElementById("name-field").remove();
    document.getElementById("f").insertAdjacentHTML("afterbegin", html);
  }, NAME);
  await page().locator("ui-form").evaluate((el) => el.refresh());
  // Same snapshot, uncleared name: the new field shows it once, and clearing it ends the form's invalid state.
  await expect.poll(async () => (await read("name")).invalid).toBe("true");
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
  await commit("name", "Ada");
  await expect.poll(() => page().evaluate(() => document.getElementById("f").dataset.uiState ?? null)).toBeNull();
});

test("FORM-010 late events on a removed control do not reach its replacement", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__old).catch(() => undefined));
  await page().evaluate(() => (window.__old = document.getElementById("email")));
  await page().evaluate((html) => {
    document.getElementById("email-field").outerHTML = html;
  }, field({ name: "email", type: "email", label: "Email", attrs: "required" }));
  await page().locator("ui-form").evaluate((el) => el.refresh());
  const before = { state: await read("email"), late: await lateCallbacks(page()), resources: (await readResources(page())).totals };
  await page().evaluate(() => {
    for (const type of ["input", "change", "focusout"]) window.__old.dispatchEvent(new Event(type, { bubbles: true }));
    window.__old.dispatchEvent(new Event("invalid", { cancelable: true }));
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await read("email")).toEqual(before.state);
  expect((await readResources(page())).totals).toEqual(before.resources);
  expect(await lateCallbacks(page())).toBe(before.late);
});

test("FORM-010 a field added after attach is bound and receives the snapshot", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { late: "Too late" } })));
  await ready();
  await page().evaluate((html) => document.getElementById("name-field").insertAdjacentHTML("afterend", html), field({ name: "late", label: "Late" }));
  await expect.poll(async () => (await read("late")).invalid).toBe("true");
  expect((await read("late")).error.text).toBe("Too late");
});

// ---------------------------------------------------------------------------
// FORM-011 initialisation and upgrade
// ---------------------------------------------------------------------------

test("FORM-011 complete markup initialises with names, relationships and readiness", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  await expect(page().getByLabel("Email")).toHaveAccessibleDescription("Use your work address.");
  await expect(page().getByRole("textbox", { name: "Email" })).toBeVisible();
  const owned = await page().evaluate(() => ({
    host: document.querySelector("ui-form").getAttributeNames().sort(),
    field: document.getElementById("email-field").getAttributeNames().sort(),
    control: document.getElementById("email").getAttributeNames().sort(),
    error: [...document.querySelectorAll('#email-field [data-ui-part="error"]')].map((el) => el.getAttributeNames().sort()),
    styled: document.querySelectorAll("[style]").length,
  }));
  expect(owned.host).toEqual(["data-ui-ready", "data-ui-root"]);
  expect(owned.field).toEqual(["data-ui-part", "data-ui-root", "data-ui-state", "id"]);
  expect(owned.control).toEqual(["aria-describedby", "data-ui-part", "id", "name", "required", "type"]);
  expect(owned.error[0]).toEqual(["data-ui-part", "hidden", "id"]);
  expect(owned.styled).toBe(0);
  expect((await read("email")).invalid).toBeNull();
});

test("FORM-011 options assigned before upgrade are recovered", async () => {
  const markup = enhanced(EMAIL + NAME).replaceAll("ui-form", "ui-form-upgrade");
  await suite.mount(markup, (fixture) =>
    fixture.evaluate((root) => {
      root.querySelector("ui-form-upgrade").options = {
        validationErrors: { name: "Server says no" },
        fields: { email: { validate: (v) => (v === "x" ? "Not x" : true) } },
      };
    }),
  );
  // Not upgraded yet: no attachment and no readiness attribute.
  expect(await page().evaluate(() => document.querySelector("ui-form-upgrade").hasAttribute("data-ui-ready"))).toBe(false);
  await page().evaluate(() => customElements.define("ui-form-upgrade", class extends customElements.get("ui-form") {}));
  await expect(page().locator("ui-form-upgrade")).toHaveAttribute("data-ui-ready", "true");
  expect((await read("name")).error.text).toBe("Server says no");
  await commit("Email", "x");
  expect((await read("email")).error.text).toBe("Not x");
});

test("FORM-011 an explicit option beats the attribute and a later attribute change applies", async () => {
  await suite.mount(enhanced(NAME, { hostAttrs: 'validation-behavior="aria"' }), opts(() => ({ validationBehavior: "native" })));
  await ready();
  const novalidate = () => page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"));
  expect(await novalidate()).toBe(false);
  await page().locator("ui-form").evaluate((el) => el.setAttribute("validation-behavior", "native"));
  expect(await novalidate()).toBe(false);
  await page().locator("ui-form").evaluate((el) => el.setAttribute("validation-behavior", "aria"));
  expect(await novalidate()).toBe(true);
});

test("FORM-011 readiness waits for the form part", async () => {
  await suite.mount("<ui-form></ui-form>");
  await expect(page().locator("ui-form")).toHaveAttribute("data-ui-ready", "false");
  expect((await readResources(page())).totals.attachments).toBe(0);
  await page().locator("ui-form").evaluate((el, html) => el.insertAdjacentHTML("beforeend", html), plain(NAME));
  await ready();
  expect((await read("name")).state).toBe("empty");
});

test("FORM-011 an invalid form structure is reported and stays unready", async () => {
  await suite.mount(`<ui-form><form data-ui-part="form" id="one">${NAME}</form><form data-ui-part="form" id="two"></form></ui-form>`);
  await expect(page().locator("ui-form")).toHaveAttribute("data-ui-ready", "false");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/Expected one form part/)).length).toBe(1);
  await page().evaluate(() => document.getElementById("two").remove());
  await ready();
  expect((await read("name")).state).toBe("empty");
  await suite.mount('<ui-form><div data-ui-part="form"></div></ui-form>');
  await expect.poll(async () => (await suite.consumeBrowserErrors(/must be a <form>/)).length).toBe(1);
  await expect(page().locator("ui-form")).toHaveAttribute("data-ui-ready", "false");
});

test("FORM-011 registration is idempotent and a conflicting definition fails", async () => {
  const outcome = await page().evaluate(async () => {
    const first = await import("/build/elements/form.js");
    const second = await import("/build/elements/form.js");
    let conflict = null;
    try {
      customElements.define("ui-form", class extends HTMLElement {});
    } catch (error) {
      conflict = error.name;
    }
    return { same: first === second, registered: customElements.get("ui-form") === first.UiFormElement, conflict };
  });
  expect(outcome).toEqual({ same: true, registered: true, conflict: "NotSupportedError" });
});

test("FORM-011 direct attachment accepts a form or wrapper and rejects misuse", async () => {
  await suite.mount(`<form id="plain">${NAME}</form><div id="wrap"><form data-ui-part="form" id="inner">${field({ name: "other", label: "Other" })}</form></div>`);
  await importBehaviour();
  try {
    const outcome = await page().evaluate(() => {
      const results = {};
      const first = window.__form.attachForm(document.getElementById("plain"), {});
      const second = window.__form.attachForm(document.getElementById("wrap"), {});
      window.__destroy = [first, second];
      try {
        window.__form.attachForm(document.getElementById("plain"), {});
      } catch (error) {
        results.twice = error.message;
      }
      try {
        window.__form.attachForm(document.createElement("form"), {});
      } catch (error) {
        results.disconnected = error.message;
      }
      first.destroy();
      first.destroy();
      results.rootMarkerAfterDestroy = document.getElementById("plain").hasAttribute("data-ui-root");
      results.wrapperMarker = document.getElementById("wrap").getAttribute("data-ui-root");
      return results;
    });
    expect(outcome.twice).toMatch(/already attached/);
    expect(outcome.disconnected).toMatch(/connected root/);
    expect(outcome.rootMarkerAfterDestroy).toBe(false);
    expect(outcome.wrapperMarker).toBe("form");
  } finally {
    await destroyDirect();
  }
});

test("FORM-011 nothing relies on a stylesheet", async () => {
  await suite.mount(enhanced(EMAIL + NAME), opts(() => ({ validationErrors: { name: "x" } })));
  await ready();
  expect(await page().evaluate(() => ({ sheets: document.styleSheets.length, styled: document.querySelectorAll("[style]").length, adopted: document.adoptedStyleSheets.length }))).toEqual({ sheets: 0, styled: 0, adopted: 0 });
  expect((await read("name")).error.hidden).toBe(false);
});

// ---------------------------------------------------------------------------
// FORM-012 snapshots, parts and one notification
// ---------------------------------------------------------------------------

/** Listen for every Keel event name the family could conceivably dispatch. */
async function watchUiEvents() {
  await page().evaluate(() => {
    window.__ui = [];
    // The event is dispatched on the ui-form host, above the native form: listen on the fixture,
    // which outlives the case, and remove the listeners with it.
    const host = document.getElementById("fixture");
    window.__uiListeners = ["ui-view-change", "ui-value-request", "ui-input-request", "ui-value-change", "ui-open-change", "ui-action"].map((type) => {
      const listener = (event) => window.__ui.push({ type: event.type, detail: event.detail });
      host.addEventListener(type, listener);
      return [type, listener];
    });
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        const host = document.getElementById("fixture");
        for (const [type, listener] of window.__uiListeners ?? []) host.removeEventListener(type, listener);
        delete window.__uiListeners;
        delete window.__ui;
      })
      .catch(() => undefined),
  );
}
const uiEvents = () => page().evaluate(() => window.__ui.map((e) => e.type));

test("FORM-012 replacing the options snapshot removes everything the old one set", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationBehavior: "aria", validationErrors: { name: "Server" }, fields: { name: { validate: (v) => (v === "x" ? "Client" : true) } } })));
  await ready();
  await page().getByLabel("name").pressSequentially("x");
  expect((await read("name")).invalid).toBe("true");
  await setOptions(() => ({}));
  const after = await read("name");
  expect(after.invalid).toBeNull();
  expect(after.error.hidden).toBe(true);
  expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(false);
  expect(after.customError).toBe(false);
});

test("FORM-012 replaced child parts are re-projected on refresh", async () => {
  await suite.mount(enhanced(field({ name: "user", label: "User", description: "Old help" })), opts(() => ({ validationErrors: { user: "Taken" } })));
  await ready();
  const oldError = (await read("user")).error.id;
  expect((await read("user")).describedby).toBe(`user-help ${oldError}`);
  await page().evaluate(() => {
    document.getElementById("user-help").replaceWith(Object.assign(document.createElement("span"), { id: "new-help", textContent: "New help" }));
    document.getElementById("new-help").dataset.uiPart = "description";
    const error = document.querySelector('#user-field [data-ui-part="error"]');
    const fresh = document.createElement("span");
    fresh.dataset.uiPart = "error";
    fresh.id = "new-error";
    fresh.hidden = true;
    error.replaceWith(fresh);
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  await expect.poll(async () => (await read("user")).describedby).toBe("new-help new-error");
  expect((await read("user")).error).toMatchObject({ id: "new-error", text: "Taken", hidden: false });
});

test("FORM-012 nested instance roots are excluded from the form's queries", async () => {
  const nested = `<div data-ui-root>${field({ name: "inner", label: "Inner" })}</div><ui-nested>${field({ name: "inner2", label: "Inner two" })}</ui-nested>`;
  await suite.mount(enhanced(NAME + nested), opts(() => ({ validationErrors: { name: "Outer", inner: "x", inner2: "y" } })));
  await ready();
  expect((await read("name")).invalid).toBe("true");
  for (const id of ["inner", "inner2"]) {
    const control = await page().evaluate((id) => document.getElementById(id).getAttributeNames().sort(), id);
    expect(control).toEqual(["data-ui-part", "id", "name", "type"]);
    expect((await read(id)).state).toBeNull();
  }
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
});

test("FORM-012 one user action produces one notification", async () => {
  const hosted = '<div data-ui-part="field"><label data-ui-part="label" for="user">user</label><input id="user" name="user" data-ui-part="input" required><div id="user-error" data-ui-part="error" data-ui-content="host" hidden></div></div>';
  await suite.mount(enhanced(hosted));
  await ready();
  await watchUiEvents();
  await watchEvents();
  expect(await clickSubmit()).toBe(0);
  expect(await uiEvents()).toEqual(["ui-view-change"]);
  expect(await page().evaluate(() => window.__events)).toEqual([]);
  await page().getByLabel("user").fill("ada");
  await page().getByLabel("user").press("Tab");
  expect(await events()).toEqual(["input", "change"]);
  expect(await uiEvents()).toEqual(["ui-view-change", "ui-view-change"]);
  const last = await page().evaluate(() => window.__ui.at(-1).detail);
  expect(last.view.isInvalid).toBe(false);
  expect(last.reason).toBe("commit");
});

test("FORM-012 options updates and refresh emit no notification when nothing changed", async () => {
  const hosted = '<div data-ui-part="field"><label data-ui-part="label" for="user">user</label><input id="user" name="user" data-ui-part="input"><div id="user-error" data-ui-part="error" data-ui-content="host" hidden></div></div>';
  await remember("__errors", (key) => {
    window[key] = { user: "Taken" };
  });
  await suite.mount(enhanced(hosted), opts(() => ({ validationErrors: window.__errors })));
  await ready();
  await watchUiEvents();
  await setOptions(() => ({ validationErrors: window.__errors }));
  await setOptions(() => ({ validationErrors: window.__errors, fields: {} }));
  await page().locator("ui-form").evaluate((el) => el.refresh());
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await uiEvents()).toEqual([]);
});

test("FORM-012 an update made inside validate is queued and wins", async () => {
  await suite.mount(plain(NAME));
  await importBehaviour();
  try {
    await page().evaluate(() => {
      window.__handle = window.__form.attachForm(document.getElementById("f"), {
        validationBehavior: "aria",
        fields: {
          name: {
            validate: (value) => {
              if (value === "x") {
                window.__handle.update({ validationBehavior: "aria", fields: { name: { validate: () => "second" } } });
                return "first";
              }
              return true;
            },
          },
        },
      });
      window.__destroy = [window.__handle];
    });
    await page().getByLabel("name").pressSequentially("x");
    expect((await read("name")).error.text).toBe("second");
    expect((await read("name")).invalid).toBe("true");
  } finally {
    await destroyDirect();
    await page().evaluate(() => delete window.__handle);
  }
});

test("FORM-012 update never dispatches a user request", async () => {
  await suite.mount(enhanced(NAME));
  await ready();
  await watchUiEvents();
  for (const options of [{ validationBehavior: "aria" }, {}, { validationErrors: { name: "x" } }, { fields: { name: { invalid: true } } }]) {
    await page().locator("ui-form").evaluate((el, value) => {
      el.options = value;
    }, options);
  }
  expect(await uiEvents()).toEqual([]);
});

// ---------------------------------------------------------------------------
// FORM-013 value channel (proposed not applicable) and substitutes
// ---------------------------------------------------------------------------

test("FORM-013 the family dispatches no value or input request", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await watchUiEvents();
  await commit("User", "");
  await commit("User", "Grace");
  await clickSubmit();
  await activate("Reset");
  await expect.poll(async () => (await read("user")).value).toBe("Ada");
  await setOptions(() => ({ validationErrors: { user: "x" } }));
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await uiEvents()).toEqual([]);
});

test("FORM-013 an external value assignment converges tokens, validation and FormData", async () => {
  await suite.mount(enhanced(field({ name: "user", label: "User", attrs: 'required minlength="3" value="Ada"' })));
  await ready();
  await page().evaluate(() => {
    document.getElementById("user").value = "";
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("user")).state.split(" ")).toEqual(["empty", "dirty"]);
  expect(await formData()).toEqual([["user", ""]]);
  expect(await page().evaluate(() => document.getElementById("user").validity.valueMissing)).toBe(true);
  await page().evaluate(() => {
    document.getElementById("user").value = "Grace";
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("user")).state).toBe("dirty");
  expect(await formData()).toEqual([["user", "Grace"]]);
  expect((await validation("user")).isInvalid).toBe(false);
});

test("FORM-013 a manual field follows its host source through refusal, acceptance and replacement", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  await watchUiEvents();
  try {
    await page().evaluate(() => {
      window.__value = "ab";
      window.__field = window.__form.attachField(document.getElementById("consumer"), {
        events: "manual",
        source: { value: () => window.__value, baseline: () => "" },
        validate: (v) => (v.length < 3 ? "too short" : true),
      });
      window.__destroy = [window.__field];
    });
    expect((await read("c")).customError).toBe(true); // the source says "ab"
    await page().getByLabel("Consumer").fill("abcdef"); // refused: the host keeps "ab"
    expect((await read("c")).customError).toBe(true);
    await page().evaluate(() => {
      window.__value = "abc"; // accepted synchronously
      window.__field.edited();
      window.__field.commit();
    });
    expect((await read("c")).customError).toBe(false);
    expect((await read("c")).invalid).toBeNull();
    await page().evaluate(() => {
      window.__value = "a"; // external replacement
      window.__field.edited();
    });
    expect((await read("c")).customError).toBe(true);
    await page().evaluate(() => window.__field.commit());
    expect((await read("c")).error.text).toBe("too short");
    expect(await uiEvents()).toEqual([]);
  } finally {
    await destroyDirect();
    await page().evaluate(() => {
      delete window.__field;
      delete window.__value;
    });
  }
});

// ---------------------------------------------------------------------------
// FORM-014 lifecycle and races
// ---------------------------------------------------------------------------

const HOST_FIELD = (name = "user", extra = "") =>
  `<div data-ui-part="field" id="${name}-field"><label data-ui-part="label" for="${name}">${name}</label><input id="${name}" name="${name}" data-ui-part="input" ${extra}><div id="${name}-error" data-ui-part="error" data-ui-content="host" hidden></div></div>`;

test("FORM-014 a pending reset sample is cancelled on disconnect", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  await commit("User", "");
  const before = await lateCallbacks(page());
  // Reset and remove in one task: the post-reset observation is still pending when the element goes.
  await page().evaluate(() => {
    document.getElementById("f").reset();
    document.querySelector("ui-form").remove();
  });
  await suite.unmount();
  expect((await readResources(page())).totals.timers).toBe(0);
  expect(await lateCallbacks(page())).toBe(before);
});

test("FORM-014 a stale view acknowledgement after disconnect is ignored", async () => {
  await suite.mount(enhanced(HOST_FIELD()), opts(() => ({ validationErrors: { user: "Taken" } })));
  await ready();
  await watchUiEvents();
  await page().evaluate(() => {
    window.__el = document.querySelector("ui-form");
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__el).catch(() => undefined));
  // Attach already issued revision 1 before the listener existed; it stays hidden until acknowledged.
  expect((await read("user")).error.hidden).toBe(true);
  await page().evaluate(() => {
    window.__el.remove();
    window.__el.refresh({ viewRevision: 1 }); // detached: no handle, nothing to acknowledge
    document.getElementById("fixture").append(window.__el);
  });
  await ready();
  expect((await read("user")).error.hidden).toBe(true);
  const issued = await page().evaluate(() => window.__ui.map((entry) => entry.detail.revision));
  expect(issued).toEqual([1]); // a fresh owner starts again at 1
  await page().evaluate(() => {
    document.querySelector('[data-ui-part="error"]').textContent = "Taken";
    window.__el.refresh({ viewRevision: 1 });
  });
  await expect.poll(async () => (await read("user")).error.hidden).toBe(false);
});

test("FORM-014 reconnecting preserves cleared server errors and rebinds once", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  await commit("Email", "ada@example.com");
  const before = (await readResources(page())).totals;
  await page().evaluate(() => {
    const el = document.querySelector("ui-form");
    el.remove();
    document.getElementById("fixture").append(el);
  });
  await ready();
  expect((await readResources(page())).totals).toEqual(before);
  expect((await read("email")).invalid).toBeNull();
  expect((await read("email")).customError).toBe(false);
  expect((await read("name")).invalid).toBe("true");
  // Dirty is recomputed from the DOM; touched starts again.
  expect(await tokens("email")).toBe("dirty");
});

test("FORM-014 a replacement instance is unaffected by the previous one", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  const old = await page().evaluateHandle(() => document.getElementById("email"));
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  const before = await read("email");
  await old.evaluate((el) => {
    for (const type of ["input", "change", "focusout"]) el.dispatchEvent(new Event(type, { bubbles: true }));
    el.dispatchEvent(new Event("invalid", { cancelable: true }));
    el.focus();
  });
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await read("email")).toEqual({ ...before, focused: false });
});

test("FORM-014 destroying inside validate drops the late result", async () => {
  await suite.mount(plain(NAME));
  await importBehaviour();
  const original = await page().evaluate(() => document.getElementById("f").outerHTML);
  try {
    await page().evaluate(() => {
      window.__handle = window.__form.attachForm(document.getElementById("f"), {
        validationBehavior: "aria",
        fields: {
          name: {
            validate: (value) => {
              if (value === "go") window.__handle.destroy();
              return "late";
            },
          },
        },
      });
      window.__destroy = [window.__handle];
    });
    await page().getByLabel("name").fill("go");
    expect(await page().evaluate(() => document.getElementById("f").outerHTML)).toBe(original.replace('data-ui-part="form"', 'data-ui-part="form"'));
    expect((await read("name")).invalid).toBeNull();
  } finally {
    await destroyDirect();
    await page().evaluate(() => delete window.__handle);
  }
});

test("FORM-014 an old handle cannot mutate a later attachment", async () => {
  await suite.mount(plain(NAME));
  await importBehaviour();
  try {
    const outcome = await page().evaluate(() => {
      const form = document.getElementById("f");
      const first = window.__form.attachForm(form, {});
      first.destroy();
      const second = window.__form.attachForm(form, {});
      window.__destroy = [second];
      first.update({ validationBehavior: "aria", validationErrors: { name: "stale" } });
      first.refresh();
      first.destroy();
      return { novalidate: form.hasAttribute("novalidate"), invalid: document.getElementById("name").getAttribute("aria-invalid") };
    });
    expect(outcome).toEqual({ novalidate: false, invalid: null });
    expect(await page().evaluate(() => document.getElementById("f").getAttribute("data-ui-root"))).toBe("form");
  } finally {
    await destroyDirect();
  }
});

test("FORM-014 adopting the element releases the old document's resources", async () => {
  await suite.mount(`${enhanced(NAME)}<iframe id="other" title="other" src="about:blank"></iframe>`);
  await ready();
  expect((await readResources(page())).totals.attachments).toBe(2); // the form and its one field
  const inFrame = await page().evaluate(() => {
    const target = document.getElementById("other").contentDocument;
    const adopted = target.adoptNode(document.querySelector("ui-form"));
    target.body.append(adopted);
    return adopted.ownerDocument === target;
  });
  expect(inFrame).toBe(true);
  // The old attachment was released on disconnect and a new one made in the new document: still two, not four.
  const adoptedState = () =>
    page().evaluate(() => document.getElementById("other").contentDocument.querySelector("ui-form").getAttribute("data-ui-ready"));
  await expect.poll(adoptedState).toBe("true");
  expect((await readResources(page())).totals.attachments).toBe(2);
  await page().evaluate(() => document.getElementById("other").contentDocument.querySelector("ui-form").remove());
});

test("FORM-014 listeners added on form and controls are removed on disconnect", async () => {
  await page().evaluate(() => {
    const seen = new Map();
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const key = (type, options) => `${type}:${typeof options === "boolean" ? options : Boolean(options?.capture)}`;
    window.__listenerSpy = { add, remove, seen };
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof Node && document.getElementById("fixture")?.contains(this)) {
        const bucket = seen.get(this) ?? new Map();
        bucket.set(key(type, options), (bucket.get(key(type, options)) ?? 0) + 1);
        seen.set(this, bucket);
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const bucket = seen.get(this);
      if (bucket) bucket.set(key(type, options), (bucket.get(key(type, options)) ?? 0) - 1);
      return remove.call(this, type, listener, options);
    };
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        EventTarget.prototype.addEventListener = window.__listenerSpy.add;
        EventTarget.prototype.removeEventListener = window.__listenerSpy.remove;
        delete window.__listenerSpy;
      })
      .catch(() => undefined),
  );
  await suite.mount(enhanced(EMAIL + NAME), opts(() => ({ validationErrors: { name: "x" } })));
  await ready();
  expect(await clickSubmit()).toBe(0);
  await commit("Email", "ada@example.com");
  await page().evaluate((html) => {
    document.getElementById("name-field").outerHTML = html;
  }, NAME);
  await page().locator("ui-form").evaluate((el) => el.refresh());
  await page().evaluate(() => {
    window.__held = [...window.__listenerSpy.seen.keys()];
    document.querySelector("ui-form").remove();
  });
  await suite.unmount();
  const outstanding = await page().evaluate(() => {
    const result = [];
    for (const [target, bucket] of window.__listenerSpy.seen) {
      for (const [key, count] of bucket) {
        // The submit listener the harness helper registered on the form belongs to the test, not the family.
        if (count !== 0 && !(target.id === "f" && key.startsWith("submit:"))) result.push(`${target.localName}#${target.id} ${key} ${count}`);
      }
    }
    return result;
  });
  expect(outstanding).toEqual([]);
  expect(await page().evaluate(() => window.__held.length)).toBeGreaterThan(2);
  await page().evaluate(() => delete window.__held);
});

// ---------------------------------------------------------------------------
// FORM-015 independence and ownership
// ---------------------------------------------------------------------------

test("FORM-015 two forms with the same field names stay independent", async () => {
  const one = enhanced(field({ name: "name", id: "a-name", label: "First name" })).replace('id="f"', 'id="f1"');
  const two = enhanced(field({ name: "name", id: "b-name", label: "Second name" })).replace('id="f"', 'id="f2"');
  await suite.mount(one + two);
  await expect(page().locator("ui-form").nth(1)).toHaveAttribute("data-ui-ready", "true");
  await setOptions(() => ({ validationErrors: { name: "Only the first" } }), null, 0);
  expect((await read("a-name")).invalid).toBe("true");
  expect((await read("b-name")).invalid).toBeNull();
  await page().getByLabel("Second name").fill("typed");
  await page().locator("button[type=reset]").first().focus();
  await page().keyboard.press("Enter");
  await expect.poll(async () => (await read("a-name")).invalid).toBeNull();
  expect((await read("b-name")).value).toBe("typed");
  const ids = await page().evaluate(() => [...document.querySelectorAll('[data-ui-part="error"]')].map((el) => el.id));
  expect(new Set(ids).size).toBe(2);
});

test("FORM-015 fields in one form are independent", async () => {
  await suite.mount(enhanced(EMAIL + NAME));
  await ready();
  await commit("name", "x");
  expect(await tokens("name")).toBe("dirty touched");
  expect(await tokens("email")).toBe("empty");
  expect((await read("email")).invalid).toBeNull();
  await page().getByLabel("Email").fill("bad");
  await page().getByLabel("Email").press("Tab");
  expect((await read("email")).invalid).toBe("true");
  expect(await tokens("name")).toBe("dirty touched");
});

test("FORM-015 a nested root's parts are not captured by the form", async () => {
  const nested = `<div data-ui-root id="inner-root">${field({ name: "inner", label: "Inner", attrs: "required" })}</div>`;
  await suite.mount(enhanced(NAME + nested));
  await ready();
  await watchEvents();
  await page().getByLabel("Inner").pressSequentially("ab");
  await page().getByLabel("Inner").press("Tab");
  expect(await events()).toEqual(["input", "input", "change"]);
  expect((await read("inner")).state).toBeNull();
  expect(await page().evaluate(() => document.getElementById("inner").getAttributeNames().sort())).toEqual(["data-ui-part", "id", "name", "required", "type"]);
  expect((await read("name")).state).toBe("empty");
});

test("FORM-015 destroy restores only attributes that still equal the last write", async () => {
  const markup = `<ui-form validation-behavior="aria"><form id="f" data-ui-part="form">
    <div data-ui-part="field" id="w" data-ui-state="host-token"><span data-ui-part="label" aria-hidden="false">Label</span>
    <input id="c" name="c" data-ui-part="input" aria-invalid="false" aria-describedby="host-d" aria-labelledby="host-l">
    <span data-ui-part="description">Help</span><span data-ui-part="error" hidden>Original text</span></div></form></ui-form>`;
  // Attribute order is not meaningful: compare each element's tag, sorted attributes and own text.
  const describe = (root) => {
    const lines = [];
    for (const el of [root, ...root.querySelectorAll("*")]) {
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("");
      lines.push(`${el.localName} ${el.getAttributeNames().sort().map((n) => `${n}=${el.getAttribute(n)}`).join(" ")} | ${text}`);
    }
    return lines;
  };
  const describeNode = (handle) =>
    page().evaluate(([source, node]) => new Function("node", `return (${source})(node)`)(node), [describe.toString(), handle]);
  // 1. Nothing changed by the host: everything returns to the original markup.
  let original;
  await suite.mount(markup, async (fixture) => {
    // Taken before the element connects, so it is the host's own markup.
    original = await fixture.evaluate((root, source) => new Function("node", `return (${source})(node)`)(root.querySelector("form")), describe.toString());
    await opts(() => ({ validationErrors: { c: "Taken" } }))(fixture);
  });
  const form = await page().evaluateHandle(() => document.getElementById("f"));
  await ready();
  expect((await read("c")).invalid).toBe("true");
  expect(await describeNode(form)).not.toEqual(original);
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(await describeNode(form)).toEqual(original);
  expect(await form.evaluate((el) => el.querySelector("input").validity.customError)).toBe(false);
  // 2. The host changed each attribute after attach: those changes survive.
  await suite.mount(markup, opts(() => ({ validationErrors: { c: "Taken" } })));
  await ready();
  await page().evaluate(() => {
    const control = document.getElementById("c");
    control.setAttribute("aria-invalid", "grammar");
    control.setAttribute("aria-describedby", "mine");
    control.setAttribute("aria-labelledby", "mine-l");
    document.getElementById("w").setAttribute("data-ui-state", "mine");
    document.getElementById("f").setAttribute("novalidate", "host");
    document.querySelector('[data-ui-part="error"]').setAttribute("hidden", "until-found");
  });
  const held = await page().evaluateHandle(() => ({ control: document.getElementById("c"), wrapper: document.getElementById("w"), form: document.getElementById("f"), error: document.querySelector('[data-ui-part="error"]') }));
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(
    await held.evaluate((nodes) => ({
      invalid: nodes.control.getAttribute("aria-invalid"),
      describedby: nodes.control.getAttribute("aria-describedby"),
      labelledby: nodes.control.getAttribute("aria-labelledby"),
      state: nodes.wrapper.getAttribute("data-ui-state"),
      novalidate: nodes.form.getAttribute("novalidate"),
      hidden: nodes.error.getAttribute("hidden"),
    })),
  ).toEqual({ invalid: "grammar", describedby: "mine", labelledby: "mine-l", state: "mine", novalidate: "host", hidden: "until-found" });
});

test("FORM-015 the controller only moves focus for the first invalid field after a blocked submit", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" }) + field({ name: "b", label: "B", attrs: "required" }) + NAME));
  await ready();
  await page().getByLabel("name").focus();
  await setOptions(() => ({ validationErrors: { name: "Server" } }));
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("name")).focused).toBe(true);
  await page().getByRole("button", { name: "Save" }).focus();
  expect(await clickSubmit()).toBe(0);
  expect((await read("a")).focused).toBe(true);
  expect((await read("b")).focused).toBe(false);
});

// ---------------------------------------------------------------------------
// FORM-016 repeatability
// ---------------------------------------------------------------------------

const SCENARIOS = [
  ["FORM-005 reset", async () => {
    await suite.mount(enhanced(ADA));
    await ready();
    await commit("User", "");
    await activate("Reset");
    await expect.poll(async () => (await read("user")).state).toBeNull();
  }],
  ["FORM-004 server errors", async () => {
    await suite.mount(TWO, opts(SERVER));
    await ready();
    await commit("Email", "ada@example.com");
    expect((await read("name")).invalid).toBe("true");
  }],
  ["FORM-102 host rendering", async () => {
    await suite.mount(enhanced(HOST_FIELD()), opts(() => ({ validationErrors: { user: "Taken" } })));
    await ready();
    expect((await read("user")).error.hidden).toBe(true);
  }],
  ["FORM-010 replacement", async () => {
    await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { name: "Taken" } })));
    await ready();
    await swapControl();
    await expect.poll(async () => (await read("name")).invalid).toBe("true");
    await page().evaluate(() => delete window.__old);
  }],
  ["FORM-014 reconnect", async () => {
    await suite.mount(TWO, opts(SERVER));
    await ready();
    await page().evaluate(() => {
      const el = document.querySelector("ui-form");
      el.remove();
      document.getElementById("fixture").append(el);
    });
    await ready();
    expect((await read("email")).invalid).toBe("true");
  }],
  ["FORM-002 behaviour switch", async () => {
    await suite.mount(enhanced(NAME));
    await ready();
    await setOptions(() => ({ validationBehavior: "aria" }));
    expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(true);
  }],
];

async function runScenarios(order) {
  for (const [name, scenario] of order) {
    try {
      await scenario();
      await suite.unmount();
    } catch (error) {
      throw new Error(`${name} failed in the FORM-016 sequence: ${error.message}`, { cause: error });
    }
  }
}

test("FORM-016 the scenario sequence leaves the detached baseline on the first pass", async () => {
  await runScenarios(SCENARIOS);
});

test("FORM-016 the scenario sequence leaves the detached baseline on the second pass", async () => {
  await runScenarios(SCENARIOS);
});

test("FORM-016 the scenario sequence in reverse order leaves the detached baseline", async () => {
  await runScenarios([...SCENARIOS].reverse());
});

// ---------------------------------------------------------------------------
// FORM-101 field structure and invalid inputs
// ---------------------------------------------------------------------------

const wrapperOf = (inner, id) => `<div data-ui-part="field" id="${id}">${inner}</div>`;
const consume = async (pattern, count) => {
  await expect.poll(async () => (await suite.consumeBrowserErrors(pattern)).length).toBe(count);
};

test("FORM-101 a field with no input part is unmanaged and reported", async () => {
  await suite.mount(enhanced(wrapperOf("<label>None</label>", "bare") + NAME), opts(() => ({ validationErrors: { name: "Server" } })));
  await consume(/Expected one input part/, 1);
  await ready();
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-101 a field with two input parts is unmanaged and reported", async () => {
  const two = wrapperOf('<input id="x1" name="x1" data-ui-part="input"><input id="x2" name="x2" data-ui-part="input">', "two");
  await suite.mount(enhanced(two + NAME), opts(() => ({ validationErrors: { x1: "Server", name: "Server" } })));
  await consume(/Expected one input part/, 1);
  await ready();
  expect((await read("x1")).invalid).toBeNull();
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-101 duplicate label, description or error parts are reported", async () => {
  const dup = (part) => wrapperOf(`<input id="d-${part}" name="d-${part}" data-ui-part="input"><span data-ui-part="${part}"></span><span data-ui-part="${part}"></span>`, `w-${part}`);
  await suite.mount(enhanced(dup("label") + dup("description") + dup("error") + NAME));
  await consume(/Expected at most one (label|description|error) part/, 3);
  await ready();
  for (const part of ["label", "description", "error"]) expect((await read(`d-${part}`)).state).toBeNull();
  expect((await read("name")).state).toBe("empty");
});

test("FORM-101 unsupported control types are unmanaged and reported", async () => {
  const types = ["checkbox", "radio", "file", "hidden", "submit"];
  const wrappers = types.map((type) => wrapperOf(`<input id="t-${type}" name="t-${type}" type="${type}" data-ui-part="input">`, `w-${type}`)).join("");
  await suite.mount(enhanced(wrappers + NAME), opts(() => ({ validationErrors: { "t-checkbox": "Server" } })));
  await consume(/must be a text input or textarea/, 5);
  await ready();
  for (const type of types) {
    expect(await page().evaluate((id) => document.getElementById(id).getAttributeNames().sort(), `t-${type}`)).toEqual(["data-ui-part", "id", "name", "type"]);
  }
});

test("FORM-101 a control associated with another form is not bound", async () => {
  const foreign = wrapperOf('<input id="far" name="far" form="other" data-ui-part="input">', "foreign");
  await suite.mount(enhanced(foreign + NAME) + '<form id="other"></form>', opts(() => ({ validationErrors: { far: "Server", name: "Server" } })));
  await ready();
  expect((await read("far")).invalid).toBeNull();
  expect((await read("far")).state).toBeNull();
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-101 an unnamed control is managed but has no server errors", async () => {
  await suite.mount(enhanced(field({ name: "", id: "anon", label: "Anonymous", attrs: "required" })), opts(() => ({ validationErrors: { "": "Nameless" } })));
  await ready();
  expect((await read("anon")).state).toBe("empty");
  expect((await read("anon")).invalid).toBeNull();
  expect(await clickSubmit()).toBe(0);
  expect((await read("anon")).invalid).toBe("true");
  expect((await read("anon")).error.text).not.toBe("Nameless");
});

test("FORM-101 a repaired field structure binds on refresh", async () => {
  await suite.mount(enhanced(wrapperOf("<label>Broken</label>", "broken") + NAME));
  await consume(/Expected one input part/, 1);
  await ready();
  await page().evaluate(() => {
    document.getElementById("broken").insertAdjacentHTML("beforeend", '<input id="fixed" name="fixed" data-ui-part="input">');
  });
  await expect.poll(async () => (await read("fixed")).state).toBe("empty");
});

// ---------------------------------------------------------------------------
// FORM-102 FieldError content ownership and host rendering
// ---------------------------------------------------------------------------

/** Render the descriptor into the host-content error part, then leave acknowledgement to the case. */
async function renderOnView() {
  await page().evaluate(() => {
    window.__views = [];
    const host = document.getElementById("fixture");
    window.__viewListener = (event) => {
      window.__views.push({ revision: event.detail.revision, reason: event.detail.reason, invalid: event.detail.view.isInvalid, errors: [...event.detail.view.validationErrors], bubbles: event.bubbles, composed: event.composed, cancelable: event.cancelable });
      const error = event.detail.view.error;
      error.replaceChildren();
      if (event.detail.view.isInvalid) {
        const list = document.createElement("ul");
        for (const message of event.detail.view.validationErrors) list.append(Object.assign(document.createElement("li"), { textContent: message }));
        error.append(list);
      }
    };
    host.addEventListener("ui-view-change", window.__viewListener);
  });
  suite.trackHostCleanup(() =>
    page()
      .evaluate(() => {
        document.getElementById("fixture").removeEventListener("ui-view-change", window.__viewListener);
        delete window.__viewListener;
        delete window.__views;
      })
      .catch(() => undefined),
  );
}
const views = () => page().evaluate(() => window.__views);

test("FORM-102 auto error content is the joined messages and hidden follows validity", async () => {
  await suite.mount(
    enhanced(NAME + field({ name: "flag", label: "Flag" })),
    opts(() => ({ validationErrors: { name: ["One", "Two"] }, fields: { flag: { invalid: true } } })),
  );
  await ready();
  expect((await read("name")).error).toMatchObject({ text: "One Two", hidden: false });
  // Controlled invalid has no message: invalid, but the error part stays hidden and unreferenced.
  const flag = await read("flag");
  expect(flag.invalid).toBe("true");
  expect(flag.error.hidden).toBe(true);
  expect(flag.describedby).toBeNull();
  await commit("name", "ok");
  expect((await read("name")).error).toMatchObject({ text: "", hidden: true });
});

test("FORM-102 pre-existing error text is respected until the controller writes", async () => {
  const markup = '<div data-ui-part="field" id="w"><label data-ui-part="label" for="u">U</label><input id="u" name="u" data-ui-part="input"><span data-ui-part="error" hidden>Rendered earlier</span></div>';
  await suite.mount(enhanced(markup), opts(() => ({ validationErrors: { u: "Fresh" } })));
  await ready();
  const error = await page().evaluateHandle(() => document.querySelector('[data-ui-part="error"]'));
  expect(await error.evaluate((el) => el.textContent)).toBe("Fresh");
  await commit("U", "ok");
  expect(await error.evaluate((el) => [el.textContent, el.hasAttribute("hidden")])).toEqual(["", true]);
  await page().locator("ui-form").evaluate((el) => el.remove());
  expect(await error.evaluate((el) => [el.textContent, el.getAttribute("hidden")])).toEqual(["Rendered earlier", ""]);
  // Untouched text on a valid field is left alone while attached.
  await suite.mount(enhanced(markup));
  await ready();
  expect((await page().evaluate(() => document.querySelector('[data-ui-part="error"]').textContent))).toBe("Rendered earlier");
});

test("FORM-102 host-rendered block error content is never written by the controller", async () => {
  await suite.mount(enhanced(HOST_FIELD("user", "required").replace('data-ui-part="error"', 'data-ui-part="error"')));
  await ready();
  await renderOnView();
  expect(await clickSubmit()).toBe(0);
  expect(await page().evaluate(() => document.getElementById("user-error").innerHTML)).toMatch(/^<ul><li>.+<\/li><\/ul>$/);
  // Rendered by the host but not acknowledged: still hidden and not referenced.
  expect((await read("user")).error.hidden).toBe(true);
  expect((await read("user")).describedby).toBeNull();
  await page().locator("ui-form").evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect((await read("user")).error.hidden).toBe(false);
  expect((await read("user")).describedby).toBe("user-error");
});

test("FORM-102 host mode announces each change with a monotonic revision", async () => {
  await suite.mount(enhanced(HOST_FIELD("a", "required") + HOST_FIELD("b", "required")));
  await ready();
  await renderOnView();
  expect(await clickSubmit()).toBe(0);
  await commit("a", "x");
  await commit("b", "y");
  const seen = await views();
  expect(seen.map((v) => v.revision)).toEqual([1, 2, 3, 4]);
  expect(seen.map((v) => [v.invalid, v.reason])).toEqual([[true, "invalid"], [true, "invalid"], [false, "commit"], [false, "commit"]].slice(0, 4));
  expect(seen.every((v) => v.bubbles && v.composed && !v.cancelable)).toBe(true);
});

test("FORM-102 only refresh with the matching viewRevision reveals host content", async () => {
  await suite.mount(enhanced(HOST_FIELD("user", "required")));
  await ready();
  await renderOnView();
  expect(await clickSubmit()).toBe(0);
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect((await read("user")).error.hidden).toBe(true);
  await page().locator("ui-form").evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect((await read("user")).error.hidden).toBe(false);
});

test("FORM-102 obsolete and unknown acknowledgements are ignored", async () => {
  await suite.mount(enhanced(HOST_FIELD("user", "required")));
  await ready();
  await renderOnView();
  expect(await clickSubmit()).toBe(0);
  for (const revision of [0, -1, 99]) await page().locator("ui-form").evaluate((el, n) => el.refresh({ viewRevision: n }), revision);
  expect((await read("user")).error.hidden).toBe(true);
  await page().locator("ui-form").evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect((await read("user")).error.hidden).toBe(false);
  // Acknowledging the same revision again is obsolete and harmless.
  await page().locator("ui-form").evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect((await read("user")).error.hidden).toBe(false);
});

test("FORM-102 a valid result hides host content immediately", async () => {
  await suite.mount(enhanced(HOST_FIELD("user", "required")));
  await ready();
  await renderOnView();
  expect(await clickSubmit()).toBe(0);
  await page().locator("ui-form").evaluate((el) => el.refresh({ viewRevision: 1 }));
  expect((await read("user")).error.hidden).toBe(false);
  await page().evaluate(() => {
    window.__views.length = 0;
  });
  await commit("user", "ok");
  expect((await read("user")).error.hidden).toBe(true);
  expect(await views()).toMatchObject([{ revision: 2, invalid: false, reason: "commit" }]);
});

test("FORM-102 host mode requires a form publisher", async () => {
  await suite.mount(`<form id="f"><div id="consumer">${HOST_FIELD("user").replace(/^<div[^>]*>|<\/div>$/g, "")}</div></form>`);
  await importBehaviour();
  await watchUiEvents();
  try {
    await page().evaluate(() => {
      window.__destroy = [window.__form.attachField(document.getElementById("consumer"), { invalid: true })];
    });
    expect((await read("user")).invalid).toBe("true");
    expect((await read("user")).error.hidden).toBe(true);
    expect(await uiEvents()).toEqual([]);
  } finally {
    await destroyDirect();
  }
});

// ---------------------------------------------------------------------------
// FORM-103 tokens and projections
// ---------------------------------------------------------------------------

test("FORM-103 field tokens are exact and ordered", async () => {
  await suite.mount(enhanced(field({ name: "t", label: "T", attrs: 'value="a" placeholder="Type here"' })));
  await ready();
  expect(await tokens("t")).toBeNull();
  await commit("T", "");
  expect(await tokens("t")).toBe("empty dirty touched");
  await page().getByLabel("T").evaluate((el) => (el.placeholder = "Different"));
  await page().locator("ui-form").evaluate((el) => el.refresh());
  expect(await tokens("t")).toBe("empty dirty touched"); // a placeholder never changes emptiness
  await setOptions(() => ({ validationErrors: { t: "Server" } }));
  expect(await tokens("t")).toBe("invalid empty dirty touched");
  await page().evaluate(() => {
    const control = document.getElementById("t");
    control.readOnly = true;
    control.disabled = true;
  });
  await expect.poll(() => tokens("t")).toBe("disabled readonly invalid empty dirty touched");
  await page().evaluate(() => {
    const control = document.getElementById("t");
    control.disabled = false;
    control.readOnly = false;
  });
  await commit("T", "0"); // an accepted edit clears the server error
  await expect.poll(() => tokens("t")).toBe("dirty touched");
  await commit("T", "   ");
  expect(await tokens("t")).toBe("dirty touched"); // whitespace and "0" are not empty
});

test("FORM-103 the form token reflects any displayed invalid field", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  const formState = () => page().evaluate(() => document.getElementById("f").getAttribute("data-ui-state"));
  expect(await formState()).toBe("invalid");
  await commit("Email", "ada@example.com");
  expect(await formState()).toBe("invalid");
  await commit("name", "Ada");
  expect(await formState()).toBeNull();
  await setOptions(SERVER);
  expect(await formState()).toBe("invalid");
});

test("FORM-103 the form never infers activity or result from submit", async () => {
  await suite.mount(enhanced(ADA));
  await ready();
  expect(await clickSubmit()).toBe(1);
  await commit("User", "Grace");
  await activate("Reset");
  const found = await page().evaluate(() => [...document.querySelectorAll("#fixture *")].flatMap((el) => el.getAttributeNames().filter((n) => n === "data-ui-activity" || n === "data-ui-result").map((n) => `${el.localName}:${n}`)));
  expect(found).toEqual([]);
});

test("FORM-103 the invalid token follows the displayed result, not the realtime one", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ fields: { name: { validate: (v) => (v === "bad" ? "Bad" : true) } } })));
  await ready();
  await page().getByLabel("name").fill("bad");
  expect((await read("name")).customError).toBe(true);
  expect(await tokens("name")).toBe("dirty");
  await page().getByLabel("name").press("Tab");
  expect(await tokens("name")).toBe("invalid dirty touched");
});

// ---------------------------------------------------------------------------
// FORM-104 validate
// ---------------------------------------------------------------------------

test("FORM-104 validate result forms are normalised", async () => {
  const table = { t: true, f: false, e: "", n: null, u: undefined, none: [], mixed: ["a", ""], num: 5, str: "msg", many: ["x", "y"] };
  await suite.mount(
    enhanced(NAME),
    opts((map) => ({ validationBehavior: "aria", fields: { name: { validate: (v) => map[v] } } }), table),
  );
  await ready();
  const expected = { t: [], f: [], e: [], n: [], u: [], none: [], mixed: ["a"], num: [], str: ["msg"], many: ["x", "y"] };
  for (const [value, errors] of Object.entries(expected)) {
    await page().getByLabel("name").fill(value);
    expect((await validation("name")).validationErrors, value).toEqual(errors);
  }
});

test("FORM-104 a throwing validate is reported and treated as valid", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationBehavior: "aria", fields: { name: { validate: (v) => { if (v === "x") throw new Error("boom"); return true; } } } })));
  await ready();
  await page().getByLabel("name").fill("x");
  await consume(/boom/, 1);
  expect((await validation("name")).isInvalid).toBe(false);
  expect((await read("name")).invalid).toBeNull();
});

test("FORM-104 a validate that returns a promise is rejected as an invalid type", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationBehavior: "aria", fields: { name: { validate: () => Promise.resolve("async error") } } })));
  await consume(/validate must be synchronous/, 1);
  await ready();
  expect((await validation("name")).isInvalid).toBe(false);
  expect((await readResources(page())).totals.operations).toBe(0);
});

test("FORM-104 validate runs when the value or the function changes, with the current value", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  try {
    const calls = await page().evaluate(() => {
      const seen = [];
      const field = window.__form.attachField(document.getElementById("consumer"), {
          validate: (v) => {
            seen.push(["a", v]);
            return true;
          },
        });
      window.__destroy = [field];
      const control = document.getElementById("c");
      control.value = "one";
      control.dispatchEvent(new Event("input", { bubbles: true }));
      field.refresh(); // same value, same function: nothing to compute again
      control.value = "two";
      control.dispatchEvent(new Event("input", { bubbles: true }));
      field.update({
        validate: (v) => {
          seen.push(["b", v]);
          return true;
        },
      });
      field.destroy();
      control.value = "three";
      control.dispatchEvent(new Event("input", { bubbles: true }));
      return seen;
    });
    expect(calls).toEqual([["a", ""], ["a", "one"], ["a", "two"], ["b", "two"]]);
  } finally {
    await destroyDirect();
  }
});

// ---------------------------------------------------------------------------
// FORM-105 native-mode timing and invalid handling
// ---------------------------------------------------------------------------

test("FORM-105 native mode displays an error at commit, not while typing", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ fields: { name: { validate: (v) => (v === "bad" ? "Bad value" : true) } } })));
  await ready();
  await page().getByLabel("name").fill("bad");
  expect(await page().evaluate(() => document.getElementById("name").validity.customError)).toBe(true);
  expect((await read("name")).invalid).toBeNull();
  await page().getByLabel("name").press("Tab");
  expect((await read("name")).invalid).toBe("true");
  expect((await read("name")).error.text).toBe("Bad value");
});

test("FORM-105 a blocked submit focuses only the first invalid control", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" }) + field({ name: "b", label: "B", attrs: "required" })));
  await ready();
  await page().evaluate(() => {
    window.__invalid = [];
    for (const id of ["a", "b"]) {
      document.getElementById(id).addEventListener("invalid", (event) => window.__invalid.push([id, event.defaultPrevented]));
    }
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__invalid).catch(() => undefined));
  expect(await clickSubmit()).toBe(0);
  expect(await page().evaluate(() => window.__invalid)).toEqual([["a", true], ["b", true]]);
  expect((await read("a")).focused).toBe(true);
  expect((await read("b")).focused).toBe(false);
  expect((await read("b")).invalid).toBe("true");
});

test("FORM-105 an already prevented invalid event does not move focus", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" })));
  await ready();
  await page().evaluate(() => {
    window.__capture = (event) => event.preventDefault();
    document.getElementById("f").addEventListener("invalid", window.__capture, true);
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__capture).catch(() => undefined));
  expect(await clickSubmit()).toBe(0);
  expect((await read("a")).focused).toBe(false);
  expect((await read("a")).invalid).toBe("true");
});

test("FORM-105 the displayed error persists until the next commit", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" })));
  await ready();
  expect(await clickSubmit()).toBe(0);
  expect((await read("a")).invalid).toBe("true");
  await page().getByLabel("A").fill("fixed");
  expect((await read("a")).invalid).toBe("true");
  expect((await read("a")).customError).toBe(false);
  await page().getByLabel("A").press("Tab");
  expect((await read("a")).invalid).toBeNull();
});

test("FORM-105 checkValidity triggers the same reporting as a submission", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" })));
  await ready();
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(false);
  expect((await read("a")).invalid).toBe("true");
  expect((await read("a")).error.hidden).toBe(false);
});

// ---------------------------------------------------------------------------
// FORM-106 aria mode
// ---------------------------------------------------------------------------

const ARIA = { hostAttrs: 'validation-behavior="aria"' };

test("FORM-106 aria mode does not evaluate native constraints for display", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" }) + field({ name: "b", label: "B", attrs: 'pattern="[a-z]+"' }), ARIA));
  await ready();
  await commit("A", "");
  await commit("B", "123");
  expect((await read("a")).invalid).toBeNull();
  expect((await read("b")).invalid).toBeNull();
  expect(await page().evaluate(() => [document.getElementById("a").validity.valueMissing, document.getElementById("b").validity.patternMismatch])).toEqual([true, true]);
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState ?? null)).toBeNull();
});

test("FORM-106 a native constraint failure in aria mode neither blocks submission nor marks the field invalid", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" }) + NAME, ARIA));
  await ready();
  expect(await clickSubmit()).toBe(1);
  expect((await read("a")).invalid).toBeNull();
  expect((await read("a")).error.hidden).toBe(true);
  expect(await formData()).toEqual([["a", ""], ["name", ""]]);
});

test("FORM-106 aria mode ignores native invalid events", async () => {
  await suite.mount(enhanced(field({ name: "a", label: "A", attrs: "required" }), ARIA));
  await ready();
  await page().evaluate(() => {
    window.__invalid = [];
    document.getElementById("a").addEventListener("invalid", (event) => window.__invalid.push(event.defaultPrevented));
  });
  suite.trackHostCleanup(() => page().evaluate(() => delete window.__invalid).catch(() => undefined));
  expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(false);
  expect(await page().evaluate(() => window.__invalid)).toEqual([false]);
  expect((await read("a")).invalid).toBeNull();
  expect((await read("a")).focused).toBe(false);
});

// ---------------------------------------------------------------------------
// FORM-107 controlled invalid
// ---------------------------------------------------------------------------

test("FORM-107 a controlled invalid shows invalid without a message", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ fields: { name: { invalid: true } } })));
  await ready();
  const state = await read("name");
  expect(state.invalid).toBe("true");
  expect(state.state).toContain("invalid");
  expect(state.error.hidden).toBe(true);
  expect(state.customError).toBe(true);
  expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
});

test("FORM-107 a controlled valid hides every other error", async () => {
  await suite.mount(
    enhanced(NAME),
    opts(() => ({ validationErrors: { name: "Server" }, fields: { name: { invalid: false, validate: () => "Client" } } })),
  );
  await ready();
  const state = await read("name");
  expect(state.invalid).toBeNull();
  expect(state.customError).toBe(false);
  expect(state.error.hidden).toBe(true);
});

test("FORM-107 removing invalid returns the field to normal precedence", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { name: "Server" }, fields: { name: { invalid: false } } })));
  await ready();
  expect((await read("name")).invalid).toBeNull();
  await page().locator("ui-form").evaluate((el) => {
    el.options = { validationErrors: el.options.validationErrors };
  });
  expect((await read("name")).invalid).toBe("true");
  expect((await read("name")).error.text).toBe("Server");
});

// ---------------------------------------------------------------------------
// FORM-108 the shared attachField interface
// ---------------------------------------------------------------------------

test("FORM-108 attachField drives a consumer root directly", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  try {
    await page().evaluate(() => {
      window.__field = window.__form.attachField(document.getElementById("consumer"), {
        validate: (v) => (v === "bad" ? "Bad value" : true),
      });
      window.__destroy = [window.__field];
    });
    expect(await page().evaluate(() => [window.__field.names, window.__field.validation().isInvalid])).toEqual([["consumer"], false]);
    await commit("Consumer", "bad");
    expect(await page().evaluate(() => window.__field.validation().validationErrors)).toEqual(["Bad value"]);
    expect((await read("c")).error.text).toBe("Bad value");
    expect((await read("c")).state).toBe("invalid dirty touched");
    await page().evaluate(() => {
      document.getElementById("c").value = "fine";
      window.__field.edited();
      window.__field.commit();
    });
    expect((await read("c")).invalid).toBeNull();
    expect(await page().evaluate(() => document.getElementById("consumer").getAttribute("data-ui-root"))).toBe("form-field");
  } finally {
    await destroyDirect();
    await page().evaluate(() => delete window.__field);
  }
});

test("FORM-108 a field and its form attach in either order", async () => {
  const attach = (fieldFirst) =>
    page().evaluate((fieldFirst) => {
      const form = document.getElementById("f");
      const wrapper = document.getElementById("consumer");
      const handles = [];
      if (fieldFirst) handles.push(window.__form.attachField(wrapper, {}));
      handles.push(window.__form.attachForm(form, { validationBehavior: "aria", validationErrors: { consumer: "Taken" } }));
      if (!fieldFirst) handles.push(window.__form.attachField(wrapper, {}));
      window.__destroy = handles;
    }, fieldFirst);
  // Generated IDs come from a per-document counter, so they differ between attachments by design.
  const settled = async () => JSON.parse(JSON.stringify({ ...(await read("c")), focused: false }).replace(/ui-form-\d+/g, "generated"));
  const results = [];
  for (const fieldFirst of [true, false]) {
    await suite.mount(CONSUMER);
    await importBehaviour();
    try {
      await attach(fieldFirst);
      results.push(await settled());
      expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(true);
    } finally {
      await destroyDirect();
    }
  }
  expect(results[0]).toEqual(results[1]);
  expect(results[0].invalid).toBe("true");
  expect(results[0].error.text).toBe("Taken");
});

test("FORM-108 a field falls back to defaults when its form is destroyed", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  try {
    await page().evaluate(() => {
      window.__publisher = window.__form.attachForm(document.getElementById("f"), { validationErrors: { consumer: "Taken" } });
      window.__field = window.__form.attachField(document.getElementById("consumer"), {});
      window.__destroy = [window.__field];
    });
    expect((await read("c")).invalid).toBe("true");
    expect(await page().evaluate(() => document.getElementById("f").dataset.uiState)).toBe("invalid");
    await page().evaluate(() => window.__publisher.destroy());
    expect((await read("c")).invalid).toBeNull();
    expect((await read("c")).customError).toBe(false);
    expect(await page().evaluate(() => document.getElementById("f").dataset.uiState ?? null)).toBeNull();
  } finally {
    await destroyDirect();
    await page().evaluate(() => {
      delete window.__publisher;
      delete window.__field;
    });
  }
});

test("FORM-108 a field can listen to several names", async () => {
  for (const errors of [{ a: "From a" }, { b: "From b" }]) {
    await suite.mount(CONSUMER);
    await importBehaviour();
    try {
      await page().evaluate((errors) => {
        const publisher = window.__form.attachForm(document.getElementById("f"), { validationErrors: errors });
        const field = window.__form.attachField(document.getElementById("consumer"), { names: ["a", "b"] });
        window.__destroy = [field, publisher];
        window.__names = field.names;
      }, errors);
      expect((await read("c")).error.text).toBe(Object.values(errors)[0]);
      expect(await page().evaluate(() => window.__names)).toEqual(["a", "b"]);
    } finally {
      await destroyDirect();
      await page().evaluate(() => delete window.__names);
    }
  }
});

test("FORM-108 a field uses the form its control is associated with", async () => {
  await suite.mount(`<form id="f">${NAME}</form><div id="consumer"><input id="c" name="outside" form="f" data-ui-part="input"><span data-ui-part="error" hidden></span></div>`);
  await importBehaviour();
  try {
    await page().evaluate(() => {
      const publisher = window.__form.attachForm(document.getElementById("f"), { validationErrors: { outside: "From the form" } });
      window.__destroy = [window.__form.attachField(document.getElementById("consumer"), {}), publisher];
    });
    expect((await read("c")).error.text).toBe("From the form");
    expect((await read("c")).invalid).toBe("true");
  } finally {
    await destroyDirect();
  }
});

test("FORM-108 a second field attachment on the same root is rejected", async () => {
  await suite.mount(CONSUMER);
  await importBehaviour();
  try {
    const message = await page().evaluate(() => {
      window.__destroy = [window.__form.attachField(document.getElementById("consumer"), {})];
      try {
        window.__form.attachField(document.getElementById("consumer"), {});
        return null;
      } catch (error) {
        return error.message;
      }
    });
    expect(message).toMatch(/already attached/);
  } finally {
    await destroyDirect();
  }
});

// ---------------------------------------------------------------------------
// FORM-109 invalid option values
// ---------------------------------------------------------------------------

test("FORM-109 invalid option values are rejected and leave state unchanged", async () => {
  await suite.mount(plain(NAME));
  await importBehaviour();
  try {
    const outcome = await page().evaluate(() => {
      const handle = window.__form.attachForm(document.getElementById("f"), { validationErrors: { name: "Server" } });
      window.__destroy = [handle];
      const bad = [
        { fields: { name: { validate: "x" } } },
        { fields: { name: { invalid: "yes" } } },
        { fields: { name: { validationBehavior: "x" } } },
        { fields: [] },
        { fields: { name: null } },
        { validationErrors: 3 },
        { validationBehavior: "x" },
        { onViewChange: "x" },
        null,
      ];
      const names = [];
      for (const options of bad) {
        try {
          handle.update(options);
          names.push("accepted");
        } catch (error) {
          names.push(error.name);
        }
      }
      let field;
      try {
        window.__form.attachField(document.getElementById("name-field"), { events: "both" });
      } catch (error) {
        field = error.name;
      }
      return { names, field };
    });
    expect(outcome.names).toEqual(Array(9).fill("TypeError"));
    expect(outcome.field).toBe("TypeError");
    // Nothing changed: the original snapshot still shows.
    expect((await read("name")).error.text).toBe("Server");
    expect(await page().evaluate(() => document.getElementById("f").hasAttribute("novalidate"))).toBe(false);
  } finally {
    await destroyDirect();
  }
});

test("FORM-109 an invalid options assignment on the element is loud and recoverable", async () => {
  await suite.mount(enhanced(NAME), opts(() => ({ validationErrors: { name: "Server" } })));
  await ready();
  const failure = await page().locator("ui-form").evaluate((el) => {
    try {
      el.options = { fields: { name: { validate: 42 } } };
      return null;
    } catch (error) {
      return error.name;
    }
  });
  expect(failure).toBe("TypeError");
  expect((await read("name")).error.text).toBe("Server");
  await setOptions(() => ({ validationErrors: { name: "Recovered" } }));
  expect((await read("name")).error.text).toBe("Recovered");
});

// ---------------------------------------------------------------------------
// FORM-110 reconnection preserves cleared server errors
// ---------------------------------------------------------------------------

test("FORM-110 reconnection preserves cleared server errors until a new snapshot arrives", async () => {
  await remember("__errors", (key) => {
    window[key] = { email: "Already registered", name: "Too short" };
  });
  await suite.mount(TWO, opts(() => ({ validationErrors: window.__errors })));
  await ready();
  await commit("Email", "ada@example.com");
  await page().evaluate(() => {
    const el = document.querySelector("ui-form");
    el.remove();
    document.getElementById("fixture").append(el);
  });
  await ready();
  expect((await read("email")).invalid).toBeNull();
  expect((await read("name")).invalid).toBe("true");
  expect(await page().locator("ui-form").evaluate((el) => el.options.validationErrors === window.__errors)).toBe(true);
  await setOptions(() => ({ validationErrors: { ...window.__errors } }));
  expect((await read("email")).invalid).toBe("true");
  expect((await read("name")).invalid).toBe("true");
});

test("FORM-110 a new options assignment supersedes the preserved server errors", async () => {
  await suite.mount(TWO, opts(SERVER));
  await ready();
  await commit("Email", "ada@example.com");
  await page().evaluate(() => {
    const el = document.querySelector("ui-form");
    el.remove();
    el.options = { validationErrors: { email: "Again", name: "Again too" } };
    document.getElementById("fixture").append(el);
  });
  await ready();
  expect((await read("email")).error.text).toBe("Again");
  expect((await read("name")).error.text).toBe("Again too");
});

// ---------------------------------------------------------------------------
// FORM-111 field group mode (contract revision 2): one field over several controls
// ---------------------------------------------------------------------------

const GROUP = `<form id="f"><div id="grp">
  <span data-ui-part="label" id="gl">Pick</span>
  <fieldset data-ui-part="surface" id="surface">
    <input type="checkbox" name="c" value="a" id="ia" aria-label="A">
    <input type="checkbox" name="c" value="b" id="ib" aria-label="B">
    <input type="checkbox" name="d" value="z" id="iz" aria-label="Z">
  </fieldset>
  <span data-ui-part="description" id="gd">Help</span>
  <span data-ui-part="error" hidden></span></div><input id="outside" name="o">${SUBMIT}</form>`;

/** attachField in group mode; the accepted "value" is the array of checked values. */
async function attachGroup(options = "{}") {
  await importBehaviour();
  await page().evaluate((optionsSource) => {
    const root = document.getElementById("grp");
    const items = () => [...root.querySelectorAll("input[type=checkbox]")];
    const extra = new Function(`return (${optionsSource})`)();
    window.__calls = [];
    window.__field = window.__form.attachField(root, {
      group: { surface: document.getElementById("surface"), items },
      source: {
        value: () => items().filter((i) => i.checked).map((i) => i.value),
        baseline: () => [],
        equals: (a, b) => a.length === b.length && a.every((v) => b.includes(v)),
      },
      ...extra,
    });
    window.__destroy = [...(window.__destroy ?? []), window.__field];
  }, options);
  suite.trackHostCleanup(() => page().evaluate(() => { delete window.__field; delete window.__calls; }).catch(() => undefined));
}

const groupState = () =>
  page().evaluate(() => {
    const el = (id) => document.getElementById(id);
    return {
      surface: { invalid: el("surface").getAttribute("aria-invalid"), labelled: el("surface").getAttribute("aria-labelledby"), described: el("surface").getAttribute("aria-describedby") },
      items: ["ia", "ib", "iz"].map((id) => ({ invalid: el(id)?.getAttribute("aria-invalid") ?? null, described: el(id)?.getAttribute("aria-describedby") ?? null, message: el(id)?.validationMessage ?? "" })),
      root: el("grp").getAttribute("data-ui-state"),
      error: { hidden: el("grp").querySelector("[data-ui-part=error]").hidden, text: el("grp").querySelector("[data-ui-part=error]").textContent },
      active: document.activeElement?.id,
    };
  });

const NEEDS_B = "{ validate: (v) => { window.__calls.push([...v]); return v.includes('b') ? true : 'Choose B'; } }";

test("FORM-111 a group attaches without an input part and projects on its surface", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    await page().locator("#ia").check();
    const state = await groupState();
    expect(state.surface.invalid).toBe("true");
    expect(state.surface.labelled).toBe("gl");
    expect(state.surface.described).toContain("gd");
    expect(state.items.every((i) => i.invalid === null && i.described === null)).toBe(true);
    expect(state.error).toEqual({ hidden: false, text: "Choose B" });
    expect(state.root).toContain("invalid");
    await page().locator("#ib").check();
    expect((await groupState()).surface.invalid).toBeNull();
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 group mode listens to its items only", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    const before = await page().evaluate(() => window.__calls.length);
    await page().evaluate(() => document.getElementById("outside").dispatchEvent(new Event("input", { bubbles: true })));
    expect(await page().evaluate(() => window.__calls.length)).toBe(before);
    await page().locator("#ia").check();
    expect(await page().evaluate(() => window.__calls.length)).toBeGreaterThan(before);
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 custom validity sits on the first enabled item and moves with it", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    let state = await groupState();
    expect(state.items.map((i) => i.message !== "")).toEqual([true, false, false]);
    await page().evaluate(() => { document.getElementById("ia").disabled = true; window.__field.refresh(); });
    state = await groupState();
    expect(state.items.map((i) => i.message !== "")).toEqual([false, true, false]);
    await page().evaluate(() => { document.getElementById("ib").remove(); window.__field.refresh(); });
    state = await groupState();
    expect(state.items[0].message).toBe("");
    expect(state.items[2].message).not.toBe("");
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 a blocked submit focuses the carrier and does not bubble the browser message", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    const submitted = await page().evaluate(() => {
      let fired = false;
      document.getElementById("f").addEventListener("submit", (e) => { fired = true; e.preventDefault(); });
      document.getElementById("f").requestSubmit();
      return fired;
    });
    expect(submitted).toBe(false);
    expect((await groupState()).active).toBe("ia");
    expect((await groupState()).surface.invalid).toBe("true");
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 touched counts only when focus leaves the group", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    await page().locator("#ia").focus();
    await page().keyboard.press("Space");
    // WebKit on macOS keeps checkboxes out of plain Tab order (D-043).
    await page().keyboard.press(test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");
    expect((await groupState()).active).toBe("ib");
    expect((await groupState()).root).not.toContain("touched");
    await page().locator("#outside").focus();
    expect((await groupState()).root).toContain("touched");
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 server errors reach a group under any of its item names", async () => {
  await suite.mount(GROUP);
  await importBehaviour();
  try {
    await page().evaluate(() => {
      const form = document.getElementById("f");
      window.__destroy = [window.__form.attachForm(form, { validationErrors: { d: "Server says no" } })];
    });
    await attachGroup("{}");
    const state = await groupState();
    expect(state.error).toEqual({ hidden: false, text: "Server says no" });
    expect(state.surface.invalid).toBe("true");
    await page().locator("#ia").check();
    await page().evaluate(() => document.getElementById("ia").dispatchEvent(new Event("change", { bubbles: true })));
    expect((await groupState()).surface.invalid).toBeNull();
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 an empty group is valid and a group of disabled items is barred", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    await page().evaluate(() => { for (const i of document.querySelectorAll("#grp input[type=checkbox]")) i.disabled = true; window.__field.refresh(); });
    expect((await groupState()).root).toContain("disabled");
    await page().evaluate(() => { for (const i of document.querySelectorAll("#grp input[type=checkbox]")) i.remove(); window.__field.refresh(); });
    const state = await groupState();
    expect(state.root ?? "").not.toContain("disabled");
    expect(await page().evaluate(() => document.getElementById("f").checkValidity())).toBe(true);
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 destroying a group field clears validity and its writes", async () => {
  await suite.mount(GROUP);
  try {
    await attachGroup(NEEDS_B);
    await page().locator("#ia").check();
    await destroyDirect();
    const state = await groupState();
    expect(state.surface).toEqual({ invalid: null, labelled: null, described: null });
    expect(state.items.every((i) => i.message === "")).toBe(true);
    expect(state.root).toBeNull();
  } finally {
    await destroyDirect();
  }
});

test("FORM-111 group mode rejects a surface outside the root", async () => {
  await suite.mount(GROUP);
  await importBehaviour();
  const message = await page().evaluate(() => {
    try {
      window.__form.attachField(document.getElementById("grp"), { group: { surface: document.getElementById("outside"), items: () => [] } });
      return null;
    } catch (error) {
      return error.constructor.name;
    }
  });
  expect(message).toBe("TypeError");
});
