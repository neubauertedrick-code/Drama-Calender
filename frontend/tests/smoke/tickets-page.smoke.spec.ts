import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

test("TicketsPage smoke: ticket center sections render and detail links keep working", async ({ page }) => {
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

  await page.goto("/tickets");

  await expect(page).toHaveURL(/\/tickets$/);
  await expect(page.locator(".app-topbar")).toHaveCount(0);
  await expect(page.locator(".tickets-stage-title")).toContainText("票夹管理中心");
  await expect(page.locator(".tickets-header-avatar")).toBeVisible();
  await expect(page.locator('[data-ticket-section="bought"]')).toContainText(fixture.primaryShow.short_title);
  await expect(page.locator('[data-ticket-section="watch"]')).toContainText(fixture.secondaryShow.short_title);
  await expect(page.locator('[data-ticket-section="seen"] .empty-state')).toBeVisible();

  await page.locator(`a[href="/shows/${fixture.primaryShow.id}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`/shows/${fixture.primaryShow.id}$`));
  await expect(page.locator(".detail-title")).toContainText(fixture.primaryShow.short_title);
});
