import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

test("ChangesPage smoke: change feed renders and links to detail", async ({ page }) => {
  const fixture = await bootstrapSmokeApp(page);

  await page.goto("/changes");

  await expect(page).toHaveURL(/\/changes$/);
  await expect(page.locator(".change-card")).toHaveCount(2);
  await expect(page.locator(".change-card").first()).toContainText(fixture.primaryShow.short_title);
  await expect(page.locator(".change-card").first()).toContainText(fixture.primaryChange.summary);

  await page.locator(".change-card").first().click();

  await expect(page).toHaveURL(new RegExp(`/shows/${fixture.primaryShow.id}$`));
  await expect(page.locator(".detail-title")).toContainText(fixture.primaryShow.short_title);
});
