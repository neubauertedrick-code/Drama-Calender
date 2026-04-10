import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

test("HomePage smoke: week view header, alert strip, and ticket folder states render", async ({ page }) => {
  const updatedAt = new Date().toISOString();
  const fixture = await bootstrapSmokeApp(page, {
    showStates: {
      "hamlet-beijing": { status: "bought", updated_at: updatedAt },
      "cherry-orchard-beijing": { status: "watch", updated_at: updatedAt },
    },
  });

  await page.goto("/calendar");

  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.locator(".app-topbar")).toHaveCount(0);
  await expect(page.locator(".home-week-shell")).toBeVisible();
  await expect(page.locator(".home-view-mode-button.is-active")).toContainText("周视图");
  await expect(page.locator(`.home-week-day-button[data-week-date="${fixture.primaryEvent.date}"]`)).toHaveClass(/is-selected/);
  await expect(page.locator(".home-alert-strip")).toContainText(fixture.primaryChange.summary);
  await expect(page.locator(".home-ticket-card").first()).toContainText(fixture.primaryShow.short_title);
  await expect(page.locator(".home-ticket-card").first()).toContainText("DIGITAL TICKET");

  const primaryDate = new Date(`${fixture.primaryEvent.date}T12:00:00`);
  const emptyDate = new Date(primaryDate);
  emptyDate.setDate(primaryDate.getDate() + (primaryDate.getDay() === 0 ? 1 : -1));
  const emptyDateKey = toDateKey(emptyDate);

  await page.locator(`.home-week-day-button[data-week-date="${emptyDateKey}"]`).click();
  await expect(page.locator('[data-ticket-empty="true"]')).toContainText("这一天还没有已买电子票夹");
});
