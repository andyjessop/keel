import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1280]) {
  test(
    "catalogue previews and variants fit at " + width + " pixels",
    async ({ page }) => {
      test.setTimeout(100_000);
      await page.setViewportSize({ width, height: 840 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/");
      const nav = page.locator(".nav-scroll");
      await nav.locator("a").first().waitFor({ state: "attached" });
      const entries = await nav
        .locator("a")
        .evaluateAll((links) =>
          links.map((link) => ({
            href: link.getAttribute("href")!,
            name: link.textContent!,
          })),
        );
      expect(entries.length).toBeGreaterThan(0);
      for (const { href, name } of entries) {
        await page.goto("/" + href);
        await expect(page.locator("main h1")).toHaveText(name);
        const issues = await page.evaluate(() => {
          const root = document.documentElement;
          const bad = Array.from(
            document.querySelectorAll<HTMLElement>(".stage,.sample-stage"),
          ).filter((el) => el.scrollWidth > el.clientWidth + 2);
          return {
            documentOverflow: root.scrollWidth > root.clientWidth,
            spillingExamples: bad.map((el) =>
              el.parentElement?.textContent?.trim().slice(0, 38),
            ),
          };
        });
        expect
          .soft(issues, name)
          .toEqual({ documentOverflow: false, spillingExamples: [] });
      }
      expect(errors).toEqual([]);
    },
  );
}

test("the preview keeps the chosen theme at nested boundaries", async ({
  page,
}) => {
  await page.goto("/#button");
  await expect(page.locator("html")).toHaveAttribute("data-app-theme", "default");
  const preview = page.locator(".stage .ui-button").first();
  const card = page.locator(".sample-stage .ui-button").first();
  const font = await card.evaluate((el) => getComputedStyle(el).fontFamily);
  const height = await card.evaluate((el) => el.getBoundingClientRect().height);
  await expect(preview).toHaveCSS("font-family", font);
  expect((await preview.boundingBox())!.height).toBe(height);
  await page.getByRole("button", { name: "Dark preview" }).click();
  await expect(page.locator(".stage")).toHaveCSS("color-scheme", "dark");
  await expect(preview).toHaveCSS("font-family", font);
  await page.goto("/#theme");
  const densities = await page
    .locator(".sample-stage [data-ui-density] button")
    .evaluateAll((buttons) =>
      buttons.map((b) => b.getBoundingClientRect().height),
    );
  expect(densities[0]).toBeLessThan(densities[1]);
  expect(densities[1]).toBeLessThan(densities[2]);
});

test("the mobile component index remains usable at the bottom of a long page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#button");
  await page
    .getByRole("heading", { name: "States", exact: true })
    .scrollIntoViewIfNeeded();
  const open = page.getByRole("button", { name: "Components", exact: true });
  await expect(open).toBeInViewport();
  await open.click();
  await page.getByRole("searchbox").fill("Masonry");
  await page
    .getByRole("navigation", { name: "Components" })
    .getByRole("link", { name: "Masonry" })
    .click();
  await expect(page.locator("main h1")).toHaveText("Masonry");
  await expect(open).toHaveAttribute("aria-expanded", "false");
});
