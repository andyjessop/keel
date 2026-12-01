import { expect, test } from "@playwright/test";

test("rating draws the stars, keeps a visible keyboard focus ring and uses native arrow-key selection", async ({
  page,
  browserName,
}) => {
  await page.goto("/#rating");
  const rating = page.locator(".stage .ui-rating");
  const third = rating.getByRole("radio", { name: "3 of 5" });
  const fourth = rating.getByRole("radio", { name: "4 of 5" });
  await expect(third).toBeChecked();
  await expect(third).toHaveCSS("opacity", "0");
  await expect(fourth).toHaveCSS("opacity", "0");
  const star = (index: number) =>
    rating
      .locator("label > span[aria-hidden]")
      .nth(index)
      .evaluate((el) => getComputedStyle(el, "::before").content);
  expect(await star(2)).toContain("★");
  expect(await star(3)).toContain("☆");
  await page.getByRole("button", { name: "Dark preview" }).focus();
  // Option–Tab includes radio controls with macOS WebKit’s default keyboard settings.
  await page.keyboard.press(
    browserName === "webkit" &&
      (await page.evaluate(() => navigator.platform.startsWith("Mac")))
      ? "Alt+Tab"
      : "Tab",
  );
  await expect(third).toBeFocused();
  await third.press("ArrowRight");
  await expect(fourth).toBeChecked();
  await expect(fourth).toBeFocused();
  await expect(rating.locator("label").nth(3)).toHaveCSS(
    "outline-style",
    "solid",
  );
  expect(await star(3)).toContain("★");
  expect(await star(4)).toContain("☆");
  await expect(
    page
      .getByRole("article")
      .filter({
        has: page.getByRole("heading", { name: "Disabled", exact: true }),
      })
      .getByRole("radio")
      .first(),
  ).toBeDisabled();
});

test("theme preserves the invalid border, textarea height and pressed state", async ({
  page,
}) => {
  await page.goto("/#textfield");
  const invalid = page.locator(".ui-input[aria-invalid=true]");
  const normal = page
    .locator(".specimen .ui-input:not([aria-invalid])")
    .first();
  await expect(invalid).not.toHaveCSS(
    "border-top-color",
    await normal.evaluate((el) => getComputedStyle(el).borderTopColor),
  );
  await page.goto("/#textarea");
  expect(
    (await page.locator(".stage textarea").boundingBox())!.height,
  ).toBeGreaterThanOrEqual(72);
  await page.goto("/#togglebutton");
  const toggle = page.locator(".stage .ui-button");
  const idle = await toggle.evaluate((el) => getComputedStyle(el).background);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).not.toHaveCSS("background", idle);
});

for (const mobile of [false, true]) {
  test.describe(mobile ? "Touch controls" : "Desktop controls", () => {
    test.use({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });

    test("each icon-button variant matches CopyButton with a centred glyph", async ({
      page,
    }) => {
      await page.goto("/#copybutton");
      const copy = page
        .locator(".stage")
        .getByRole("button", { name: "Copy package name" });
      const baseline = await copy.boundingBox();
      expect(baseline!.width).toBe(baseline!.height);
      if (mobile) expect(baseline!.width).toBeGreaterThanOrEqual(44);
      await page.goto("/#iconbutton");
      const icons = page.getByRole("button", { name: "Add item", exact: true });
      await expect(icons).toHaveCount(11);
      for (const button of await icons.all()) {
        const metrics = await button.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const glyph = el.querySelector("svg")!.getBoundingClientRect();
          return {
            width: box.width,
            height: box.height,
            padding: getComputedStyle(el).padding,
            icon: glyph.width,
            dx: glyph.left + glyph.width / 2 - box.left - box.width / 2,
            dy: glyph.top + glyph.height / 2 - box.top - box.height / 2,
          };
        });
        expect(metrics).toMatchObject({
          width: baseline!.width,
          height: baseline!.height,
          padding: "0px",
          icon: 16,
        });
        expect(Math.abs(metrics.dx)).toBeLessThan(0.6);
        expect(Math.abs(metrics.dy)).toBeLessThan(0.6);
      }
      await expect(icons.last()).toBeDisabled();
    });

    test("radio dots and option text share a centre line", async ({ page }) => {
      for (const route of ["radio", "radiogroup"]) {
        await page.goto("/#" + route);
        await expect(page.locator(".stage").getByRole("radio")).toHaveCount(
          route === "radio" ? 2 : 3,
        );
        for (const option of await page
          .locator(".stage")
          .getByRole("radio")
          .all()) {
          const { offset, gap } = await option.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(
              el.closest("label")!.querySelector("span")!,
            );
            const text = range.getBoundingClientRect(),
              dot = el.getBoundingClientRect();
            return {
              offset: dot.top + dot.height / 2 - text.top - text.height / 2,
              gap: text.left - dot.right,
            };
          });
          expect(Math.abs(offset)).toBeLessThan(1);
          expect(gap).toBeGreaterThanOrEqual(6);
        }
        const weekly = page
          .locator(".stage")
          .getByText("Weekly", { exact: true });
        await weekly.click();
        await expect(
          page.locator(".stage").getByRole("radio", { name: "Weekly" }),
        ).toBeChecked();
      }
    });
  });
}

test("the public stylesheets share the reference control metrics and honour scoped overrides", async ({
  page,
}) => {
  for (const [url, buttonSelector, fieldSelector] of [
    ["/tests/fixtures/native/", ".ui-button[type=submit]", ".ui-input"],
    ["/#button", ".stage .ui-button", ".stage .ui-input"],
  ]) {
    await page.goto(url);
    const button = page.locator(buttonSelector).first();
    await expect(button).toHaveCSS("height", "36px");
    await expect(button).toHaveCSS("padding-inline-start", "18px");
    await expect(button).toHaveCSS("border-radius", "8px");
    await expect(button).toHaveCSS("font-size", "14px");
    await expect(button).toHaveCSS("font-weight", "600");

    if (url === "/#button") await page.goto("/#textfield");
    const field = page.locator(fieldSelector).first();
    await expect(field).toHaveCSS("height", "36px");
    await expect(field).toHaveCSS("padding-inline-start", "12px");
    await expect(field).toHaveCSS("border-top-color", "rgb(206, 212, 218)");
  }

  await page.goto("/#button");
  await page.addStyleTag({
    content: `
    @layer app {
      .stage[data-ui-theme] {
        --ui-accent-light: #552288;
        --ui-button-radius: 2px;
      }
    }
  `,
  });
  const primary = page.locator(".stage .ui-button").first();
  await expect(primary).toHaveCSS("background-color", "rgb(85, 34, 136)");
  await expect(primary).toHaveCSS("border-radius", "2px");
  await expect(page.locator(".sample-stage .ui-button").first()).toHaveCSS(
    "border-radius",
    "8px",
  );
});
