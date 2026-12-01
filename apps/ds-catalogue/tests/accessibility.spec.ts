import { expect, test } from "@playwright/test";
import axe from "axe-core";

declare global {
  interface Window {
    axe: typeof axe;
  }
}

for (const dark of [false, true]) {
  test(
    "catalogue accessibility checks in " +
      (dark ? "dark" : "light") +
      " previews",
    async ({ page }) => {
      test.setTimeout(180_000);
      await page.goto("/");
      const links = page.locator(".nav-scroll a");
      await links.first().waitFor();
      const routes = await links.evaluateAll((elements) =>
        elements.map((el) => ({
          hash: el.getAttribute("href")!,
          name: el.textContent!,
        })),
      );
      await page.addScriptTag({ content: axe.source });
      if (dark)
        await page.getByRole("button", { name: "Dark preview" }).click();
      for (const route of routes) {
        await page.evaluate((hash) => {
          location.hash = hash;
        }, route.hash);
        await expect(page.locator("main h1")).toHaveText(route.name);
        const issues = await page.evaluate(async (darkPreview) => {
          const report = await window.axe.run(darkPreview ? ".stage" : "main", {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
            resultTypes: ["violations"],
          });
          return report.violations.flatMap((rule) =>
            rule.nodes.map((node) => ({
              rule: rule.id,
              element: node.target,
              detail: node.failureSummary,
            })),
          );
        }, dark);
        expect.soft(issues, route.name).toEqual([]);
      }
    },
  );
}
