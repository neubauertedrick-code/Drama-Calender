import { expect, test } from "@playwright/test";

test("Search preview smoke: stable preview route supports nationwide city drill-down", async ({ page }) => {
  await page.goto("/preview/search");

  await expect(page).toHaveURL(/\/preview\/search$/);
  await expect(page.locator(".app-topbar")).toHaveCount(0);
  await expect(page.locator(".preview-bottom-nav")).toBeVisible();
  await expect(page.locator(".search-stage-title")).toContainText("按月检索");
  await expect(page.locator(".search-result-group")).toHaveCount(3);

  await page.getByRole("button", { name: "筛选条件" }).click();
  await page.locator(".search-filter-sheet .app-select").first().selectOption("上海");
  await page.locator(".search-filter-apply-button").click();

  await expect(page.locator(".search-result-group")).toHaveCount(1);
  await expect(page.locator(".search-result-group").first()).toContainText("Phantom");

  await page.locator('.search-calendar-day[data-calendar-date="2026-04-16"]').click();

  await expect(page.locator(".search-results-title")).toContainText("4月16日");
  await expect(page.locator(".search-result-group")).toHaveCount(1);
  await expect(page.locator(".search-result-group").first()).toContainText("Phantom");
});
