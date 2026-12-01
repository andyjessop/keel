import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });
test("CSS-only controls validate, reset and submit without JavaScript", async ({
  page,
}) => {
  await page.goto("/tests/fixtures/native/");
  const save = page.getByRole("button", { name: "Save" });
  await expect(save).toHaveCSS("display", "flex");
  await save.click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.getByLabel("Name").fill("Alex");
  await page.getByRole("checkbox", { name: "Updates" }).check();
  const stars = page.locator(".ui-rating span[aria-hidden]");
  const active = await stars
    .first()
    .evaluate((el) => getComputedStyle(el).color);
  await expect(stars.last()).not.toHaveCSS("color", active);
  await page.getByLabel("Two stars").check();
  await expect(stars.last()).toHaveCSS("color", active);
  await page.getByText("More options").press("Enter");
  await expect(page.getByText("Delivery preferences")).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByLabel("Updates")).not.toBeChecked();
  await expect(page.getByLabel("One star")).toBeChecked();
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Language").selectOption({ label: "French" });
  await save.click();
  await expect(page).toHaveURL(/name=Alex&language=French&rating=1$/);
});
