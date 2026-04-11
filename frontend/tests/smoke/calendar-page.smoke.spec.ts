import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

test("SearchPage smoke: city filter, date drill-down, and detail navigation work", async ({ page }) => {
  const updatedAt = new Date().toISOString();
  const fixture = await bootstrapSmokeApp(page, {
    showStates: {
      "hamlet-beijing": {
        status: "bought",
        updated_at: updatedAt,
      },
      "cherry-orchard-beijing": {
        status: "watch",
        updated_at: updatedAt,
      },
    },
  });

  await page.goto("/search");

  await expect(page).toHaveURL(/\/search$/);
  await expect(page.locator(".app-topbar")).toHaveCount(0);
  await expect(page.locator(".search-stage-title")).toContainText("按月检索");
  await expect(page.locator(".search-header-avatar")).toBeVisible();
  await expect(page.locator(".search-result-group")).toHaveCount(3);

  await page.getByRole("button", { name: "筛选条件" }).click();
  await expect(page.locator(".search-filter-sheet")).toBeVisible();
  await page.locator(".search-filter-sheet .app-select").first().selectOption("Shanghai");
  await page.locator('.search-filter-sheet input[placeholder="输入剧目名"]').fill("Phantom");
  await page.locator(".search-filter-apply-button").click();

  await expect(page.locator(".search-result-group")).toHaveCount(1);
  await expect(page.locator(".search-result-group").first()).toContainText(fixture.shanghaiShow.short_title);

  await page.locator(`.search-calendar-day[data-calendar-date="${fixture.shanghaiEvent.date}"]`).click();
  await expect(page.locator(".search-results-title")).toContainText("月");
  await expect(page.locator(".search-result-group")).toHaveCount(1);
  await expect(page.locator(".search-result-event-row")).toHaveCount(1);
  await expect(page.locator(".search-result-event-row").first()).toContainText(fixture.shanghaiEvent.time ?? "");

  await page.locator(`a[href="/shows/${fixture.shanghaiShow.id}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`/shows/${fixture.shanghaiShow.id}$`));
  await expect(page.locator(".detail-title")).toContainText(fixture.shanghaiShow.short_title);
});
