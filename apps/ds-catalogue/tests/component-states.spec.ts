import { expect, test } from "@playwright/test";

test("a submitted form shows pending, rejects a taken name and recovers on retry", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#button");
  const form = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Save and recover" }) });
  const save = form.getByRole("button", { name: "Save project" });
  const name = form.getByRole("textbox", { name: "Project name" });
  const width = (await save.boundingBox())!.width;
  await name.press("Enter");
  await expect(save).toBeDisabled();
  await expect(save).toHaveAttribute("aria-busy", "true");
  expect((await save.boundingBox())!.width).toBe(width);
  expect(
    await save.evaluate((el) => getComputedStyle(el, "::after").animationName),
  ).toBe("none");
  await expect(name).toHaveAccessibleDescription(/Choose another project name/);
  await name.fill("Interface library");
  await save.click();
  await expect(name).toHaveAccessibleDescription(/Project saved/);
  await expect(save).toBeEnabled();
});

test("submits multiple teams, removes a pill by keyboard and restores the default", async ({
  page,
}) => {
  await page.goto("/#multiselect");
  const input = page.getByRole("combobox", { name: "Teams" });
  await input.fill("Plat");
  await input.press("ArrowDown");
  await input.press("Enter");
  await page.getByRole("button", { name: "Show selected IDs" }).click();
  await expect(page.getByText("Submitted: design, platform")).toBeVisible();
  await page.getByRole("button", { name: "Remove Design" }).press("Enter");
  await expect(input).toBeFocused();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove Design" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove Platform engineering" }),
  ).toHaveCount(0);
});

test("distinguishes a failed lookup from zero matches and retries the lookup", async ({
  page,
}) => {
  await page.goto("/#combobox");
  const field = page.getByRole("combobox", { name: "Team lookup" });
  await expect(field).toHaveAccessibleDescription("Teams could not be loaded.");
  await page.getByRole("button", { name: "Retry lookup" }).click();
  await field.click();
  await expect(page.getByRole("group", { name: "Product" })).toBeVisible();
  await field.fill("xyz");
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await field.fill("Design");
  await field.press("ArrowDown");
  await field.press("Enter");
  await page.getByRole("button", { name: "Clear Team lookup" }).click();
  await expect(field).toHaveValue("");
});

test("clearing filters restores a table with its data and sort controls", async ({
  page,
}) => {
  await page.goto("/#datatable");
  const sample = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Filter and recover" }) });
  await sample.getByRole("textbox", { name: "Filter teams" }).fill("unknown");
  await expect(
    sample.getByRole("heading", { name: "No matching teams" }),
  ).toBeVisible();
  await expect(sample.getByRole("navigation")).toHaveCount(0);
  await sample.getByRole("button", { name: "Clear filters" }).click();
  await sample.getByRole("button", { name: "Name", exact: true }).click();
  await expect(sample.locator("tbody tr").first()).toContainText(
    "Archived team",
  );
});

test("a floating dialog leaves background controls available and hover content is interactive", async ({
  page,
}) => {
  await page.goto("/#floatingdialog");
  await page.getByRole("button", { name: "Open floating dialog" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.getByRole("dialog").evaluate((el) => el.matches(":modal")),
  ).toBe(false);
  await page.getByRole("button", { name: "Dark preview" }).click();
  await page.goto("/#hovercard");
  const trigger = page.getByRole("button", { name: "Design team" });
  await trigger.hover();
  const link = page.getByRole("link", { name: "Choose teams" });
  await link.hover();
  await link.click();
  await expect(page.locator("main h1")).toHaveText("MultiSelect");
});

test("keyboard focus moves into the hover card and returns to its trigger on Escape", async ({ page, browserName }) => {
  await page.goto("/#hovercard");
  const trigger = page.getByRole("button", { name: "Design team" });
  await trigger.focus();
  const link = page.getByRole("link", { name: "Choose teams" });
  await expect(link).toBeVisible();
  // With the default macOS WebKit keyboard preference, Option+Tab includes links.
  const macWebKit = browserName === "webkit" && await page.evaluate(() => navigator.platform.startsWith("Mac"));
  const nextLink = macWebKit ? "Alt+Tab" : "Tab";
  await trigger.press(nextLink);
  await expect(link).toBeFocused();
  await link.press("Escape");
  await expect(link).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("all four drawer edges place the panel against the requested side", async ({
  page,
}) => {
  await page.goto("/#drawer");
  for (const dir of ["ltr", "rtl"]) {
    await page
      .locator("html")
      .evaluate((el, direction) => el.setAttribute("dir", direction), dir);
    for (const edge of ["Start", "End", "Top", "Bottom"]) {
      const sample = page
        .getByRole("article")
        .filter({
          has: page.getByRole("heading", { name: edge, exact: true }),
        });
      await sample.getByRole("button", { name: "Open drawer" }).click();
      const panel = page.getByRole("dialog", { name: "Edit draft" });
      await expect(panel).toBeVisible();
      const box = (await panel.boundingBox())!,
        viewport = page.viewportSize()!;
      const left = edge === "Start" ? dir === "ltr" : dir === "rtl";
      const distance =
        edge === "Top"
          ? box.y
          : edge === "Bottom"
            ? viewport.height - box.y - box.height
            : left
              ? box.x
              : viewport.width - box.x - box.width;
      expect(Math.abs(distance)).toBeLessThan(2);
      await panel.getByRole("button", { name: "Close", exact: true }).click();
    }
  }
});

test.describe("touch selection", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("opens the hover card by tap and uses its interactive content", async ({
    page,
  }) => {
    await page.goto("/#hovercard");
    await page.getByRole("button", { name: "Design team" }).tap();
    const link = page.getByRole("link", { name: "Choose teams" });
    await expect(link).toBeVisible();
    await link.tap();
    await expect(page.locator("main h1")).toHaveText("MultiSelect");
  });
});
