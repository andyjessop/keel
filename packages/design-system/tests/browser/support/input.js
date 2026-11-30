// Trusted pointer input that survives lost delivery under machine load.
//
// Under heavy load, WebKit (and occasionally Firefox) can lose or misroute
// synthesised mouse input, especially straight after a mount (decision D-039).
// These helpers send real mouse input and check, in the page, whether the
// pointerdown actually reached the intended target. Only when the page saw no
// pointerdown at all is the press repeated, so a component never receives two
// presses for one call. Each repetition is recorded as a test annotation.
import { expect, test } from "@playwright/test";

async function watch(page, element) {
  await page.evaluate((el) => {
    window.__keelInput = { down: false };
    const listener = (event) => {
      if (!el || event.composedPath().includes(el)) window.__keelInput.down = true;
    };
    document.addEventListener("pointerdown", listener, true);
    window.__keelInputStop = () => document.removeEventListener("pointerdown", listener, true);
  }, element);
}

async function delivered(page) {
  const seen = await expect
    .poll(() => page.evaluate(() => window.__keelInput.down), { timeout: 700 })
    .toBe(true)
    .then(
      () => true,
      () => false,
    );
  await page.evaluate(() => {
    window.__keelInputStop();
    delete window.__keelInputStop;
    delete window.__keelInput;
  });
  return seen;
}

function note(attempt, where) {
  test.info().annotations.push({ type: "input-redelivered", description: `pointer press at ${where} repeated (attempt ${attempt + 1}): no pointerdown reached the page` });
}

/** A real mouse press at the centre of `locator`. `release: false` leaves the button down. */
export async function pointerPress(page, locator, { release = true, attempts = 4 } = {}) {
  await expect(locator).toBeVisible();
  const element = await locator.elementHandle();
  for (let attempt = 0; attempt < attempts; attempt++) {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await watch(page, element);
    await page.mouse.move(x, y);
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
export async function pointerPressAt(page, x, y, { release = true, attempts = 4 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    await watch(page, null);
    await page.mouse.move(x, y);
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
