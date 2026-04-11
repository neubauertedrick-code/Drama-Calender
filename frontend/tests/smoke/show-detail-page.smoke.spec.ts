import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

test("ShowDetailPage smoke: title, events, offers and changes are visible", async ({ page }) => {
  const fixture = await bootstrapSmokeApp(page);

  await page.goto(`/shows/${fixture.primaryShow.id}`);

  await expect(page).toHaveURL(new RegExp(`/shows/${fixture.primaryShow.id}$`));
  await expect(page.locator(".detail-title")).toContainText(fixture.primaryShow.short_title);
  await expect(page.locator(".detail-event-card").first()).toContainText(fixture.primaryEvent.venue_name);
  await expect(page.locator(".platform-card").first()).toContainText("Damai");
  await expect(page.locator(".change-card").first()).toContainText(fixture.primaryChange.summary);
});
