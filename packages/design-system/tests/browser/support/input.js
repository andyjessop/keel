// Trusted pointer input that survives lost delivery under machine load.
//
// Under heavy load, WebKit (and occasionally Firefox) can lose or misroute
// synthesised mouse input, especially straight after a mount (decision D-039).
// These helpers send real mouse input and check, in the page, whether the
// pointerdown actually reached the intended target. Only when the page saw no
// pointerdown at all is the press repeated, so a component never receives two
// presses for one call. Each repetition is recorded as a test annotation.
//
// Two WebKit faults were measured (D-039, D-047 amendment 2):
// - After a real native drag, WebKit keeps the dragged pointer active, so the
//   next press produces mousedown but no pointerdown. One press-and-release
//   clears it; a middle-button press does so without moving focus.
// - Intermittently, WebKit maps Playwright's mouse coordinates wrongly (drifted,
//   then NaN), so a press lands on <html>. A pointermove reports the same wrong
//   position, so the helpers aim first: they move to the point and wait for a
//   pointermove at that exact position before pressing.
// The helpers therefore run a small state machine per press: reset (only after a
// native drag) -> aim (verified position) -> press (verified target) -> release.
import { expect, test } from "@playwright/test";

async function installWatchers(page) {
  await page.evaluate(() => {
    if (window.__keelWatchers) return;
    window.__keelWatchers = true;
    window.__keelDragEnded = false;
    window.__keelAim = null;
    document.addEventListener("dragend", () => { window.__keelDragEnded = true; }, true);
    document.addEventListener("pointermove", (event) => { window.__keelAim = [event.clientX, event.clientY]; }, true);
  });
}

/** Clear WebKit's stuck pointer after a native drag with a middle-button press on the harness sentinel. */
async function resetAfterDrag(page) {
  if (!(await page.evaluate(() => window.__keelDragEnded))) return;
  const sentinel = await page.locator("#before-fixture").boundingBox().catch(() => null);
  const [x, y] = sentinel ? [sentinel.x + sentinel.width / 2, sentinel.y + sentinel.height / 2] : [2, 2];
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.up({ button: "middle" });
  await page.evaluate(() => { window.__keelDragEnded = false; });
  test.info().annotations.push({ type: "input-reset", description: "middle-button press on the sentinel after a native drag (WebKit stuck pointer)" });
}

/** Move to (x, y) and wait until a pointermove reports that position, re-anchoring when the engine maps it wrongly. */
async function aim(page, x, y, attempts = 10) {
  let observed = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    await page.evaluate(() => { window.__keelAim = null; });
    await page.mouse.move(x + 1, y);
    await page.mouse.move(x, y);
    const ok = await expect
      .poll(() => page.evaluate(([tx, ty]) => {
        const a = window.__keelAim;
        return Boolean(a) && Math.abs(a[0] - tx) <= 1 && Math.abs(a[1] - ty) <= 1;
      }, [x, y]), { timeout: 500 })
      .toBe(true)
      .then(() => true, () => false);
    if (ok) return;
    observed = await page.evaluate(() => window.__keelAim);
    test.info().annotations.push({ type: "input-reaimed", description: `pointer aimed at ${Math.round(x)},${Math.round(y)} was reported at ${JSON.stringify(observed)} (attempt ${attempt + 1})` });
    await page.mouse.move(2, 2);
  }
  throw new Error(`The pointer could not be aimed at ${x},${y}; the page last reported ${JSON.stringify(observed)}`);
}

async function watch(page, element) {
  await page.evaluate((el) => {
    window.__keelInput = { down: false, seen: [] };
    const listener = (event) => {
      if (!el || event.composedPath().includes(el)) window.__keelInput.down = true;
    };
    // Diagnostic: every pointer and mouse event the page saw during the attempt, for the redelivery annotation.
    const describe = (node) => (node && node.nodeType === 1 ? `${node.localName}${node.id ? `#${node.id}` : ""}${node.dataset?.uiKey ? `[${node.dataset.uiKey}]` : ""}${node.dataset?.uiPart ? `{${node.dataset.uiPart}}` : ""}` : String(node));
    const record = (event) => {
      const at = event.type === "pointerdown" ? `@${Math.round(event.clientX)},${Math.round(event.clientY)}->${describe(event.target)}${el ? ` want ${describe(el)}` : ""}` : "";
      window.__keelInput.seen.push(`${event.type}${event.buttons !== undefined ? `/b${event.buttons}` : ""}${at}`);
    };
    const types = ["pointerdown", "pointerup", "pointercancel", "mousedown", "mouseup", "dragstart", "dragend"];
    document.addEventListener("pointerdown", listener, true);
    for (const type of types) document.addEventListener(type, record, true);
    window.__keelInputStop = () => {
      document.removeEventListener("pointerdown", listener, true);
      for (const type of types) document.removeEventListener(type, record, true);
    };
  }, element);
}

let lastSeen = "";

async function delivered(page) {
  const seen = await expect
    .poll(() => page.evaluate(() => window.__keelInput.down), { timeout: 700 })
    .toBe(true)
    .then(
      () => true,
      () => false,
    );
  const events = await page.evaluate(() => {
    const vv = window.visualViewport;
    const seenEvents = `${window.__keelInput.seen.join(" ")} | scroll ${scrollX},${scrollY} vv ${vv?.offsetLeft},${vv?.offsetTop},${vv?.scale} dpr ${devicePixelRatio} inner ${innerWidth}x${innerHeight}`;
    window.__keelInputStop();
    delete window.__keelInputStop;
    delete window.__keelInput;
    return seenEvents;
  });
  lastSeen = events;
  return seen;
}

function note(attempt, where) {
  test.info().annotations.push({ type: "input-redelivered", description: `pointer press at ${where} repeated (attempt ${attempt + 1}): no pointerdown reached the page; events seen: ${lastSeen || "none"}` });
}

/** A real mouse press at the centre of `locator`. `release: false` leaves the button down. */
export async function pointerPress(page, locator, { release = true, attempts = 8 } = {}) {
  await expect(locator).toBeVisible();
  const element = await locator.elementHandle();
  for (let attempt = 0; attempt < attempts; attempt++) {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await installWatchers(page);
    await resetAfterDrag(page);
    await aim(page, x, y);
    await watch(page, element);
    await page.mouse.down();
    const seen = await delivered(page);
    if (seen) {
      if (release) await page.mouse.up();
      return { x, y, box };
    }
    await page.mouse.up();
    await page.mouse.move(x + 200, y + 150, { steps: 3 });
    if (attempt + 1 < attempts) note(attempt, "a locator");
  }
  throw new Error(`No pointerdown reached the target in ${attempts} real mouse presses`);
}

/** A real mouse press at viewport point (x, y), checking that the page received a pointerdown at all. */
export async function pointerPressAt(page, x, y, { release = true, attempts = 8 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    await installWatchers(page);
    await resetAfterDrag(page);
    await aim(page, x, y);
    await watch(page, null);
    await page.mouse.down();
    const seen = await delivered(page);
    if (seen) {
      if (release) await page.mouse.up();
      return;
    }
    await page.mouse.up();
    if (attempt + 1 < attempts) note(attempt, `${x},${y}`);
  }
  throw new Error(`No pointerdown reached the page at ${x},${y} in ${attempts} real mouse presses`);
}

/**
 * A real press at the centre of `locator`, then `steps` real mouse moves that end at (dx, dy) from it, then a release unless
 * `release` is false. The press uses the same reset, aim and verified-pointerdown steps as `pointerPress`, so a component
 * never sees a second press for one call. The moves are one real `page.mouse.move` per step, in order.
 */
export async function pointerDrag(page, locator, { dx = 0, dy = 0, steps = 8, release = true, attempts = 8 } = {}) {
  await expect(locator).toBeVisible();
  const element = await locator.elementHandle();
  for (let attempt = 0; attempt < attempts; attempt++) {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await installWatchers(page);
    await resetAfterDrag(page);
    await aim(page, x, y);
    await watch(page, element);
    await page.mouse.down();
    const seen = await delivered(page);
    if (seen) {
      for (let step = 1; step <= steps; step++) {
        await page.mouse.move(x + (dx * step) / steps, y + (dy * step) / steps);
      }
      if (release) await page.mouse.up();
      return { x, y, box, endX: x + dx, endY: y + dy };
    }
    await page.mouse.up();
    await page.mouse.move(x + 200, y + 150, { steps: 3 });
    if (attempt + 1 < attempts) note(attempt, "a locator (drag)");
  }
  throw new Error(`No pointerdown reached the target in ${attempts} real mouse presses (drag)`);
}
