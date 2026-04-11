import { expect, test, type Locator, type Page } from "@playwright/test";
import { getLunarDateValue } from "../../src/lib/lunar";

async function pointerDownOnLocator(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Unable to resolve drag target bounding box.");
  }

  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();

  return { startX, startY };
}

async function dragPointer(page: Page, startX: number, startY: number, deltaY: number, steps = 12) {
  await page.mouse.move(startX, startY + deltaY, { steps });
}

test("Home preview smoke: stable preview route renders fixed bought and watch groups without live API data", async ({ page }) => {
  await page.goto("/preview/home");

  await expect(page).toHaveURL(/\/preview\/home$/);
  await expect(page.locator(".app-topbar")).toHaveCount(0);
  await expect(page.locator(".bottom-nav")).toHaveCount(0);
  await expect(page.locator(".home-week-shell")).toBeVisible();
  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "week");
  await expect(page.locator(".home-week-date-day")).toHaveText("11");
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="2026-04-11"]`)).toHaveClass(/is-selected/);
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="2026-04-11"] [data-poster-slice]`)).toHaveCount(2);
  await expect(page.locator('[data-ticket-group="bought"] .home-ticket-card')).toHaveCount(2);
  await expect(page.locator('[data-ticket-group="watch"] .home-ticket-card')).toHaveCount(1);
  await expect(page.locator(".home-alert-strip")).toContainText("New seats released for Hamlet.");

  await page.locator(".home-week-date-block").click();
  await expect(page.locator('[aria-label="跳转指定日期"]')).toBeVisible();
  await page.locator('.home-date-picker-mode-button', { hasText: "农历" }).click();

  const lunarValue = getLunarDateValue("2026-04-11");
  expect(lunarValue).not.toBeNull();
  await expect(page.locator(".home-date-picker-preview")).toContainText(lunarValue?.dayLabel ?? "");
  await page.locator(".home-date-picker-text-button").click();

  const dragStart = await pointerDownOnLocator(page, page.locator(".home-calendar-grid-shell"));
  await dragPointer(page, dragStart.startX, dragStart.startY, 240, 10);
  await page.mouse.up();

  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "month");
  await expect(page.locator('.home-calendar-day-button.is-outside-month[data-calendar-date="2026-03-31"]')).toBeVisible();
});

test("Home preview smoke: localhost keeps service worker disabled for live iteration", async ({ page }) => {
  await page.goto("/preview/home");

  const registrationCount = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) {
      return 0;
    }

    const registrations = await navigator.serviceWorker.getRegistrations();
    return registrations.length;
  });

  expect(registrationCount).toBe(0);
});
