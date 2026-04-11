import { expect, test, type Locator, type Page } from "@playwright/test";
import { getLunarDateValue, getLunarLabel, getSolarDateKeyFromLunarDate } from "../../src/lib/lunar";
import { bootstrapSmokeApp } from "./fixtures";

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

async function releasePointer(page: Page) {
  await page.mouse.up();
}

test("HomePage lunar helper: stable Chinese lunar labels come from local conversion", () => {
  expect(getLunarLabel("2026-04-11")).toBe("廿四");
  expect(getLunarLabel("2026-04-17")).toBe("三月");
  expect(getLunarLabel("2026-02-17")).toBe("正月");
  expect(getLunarLabel("2025-12-21")).toBe("初二");
  expect(getSolarDateKeyFromLunarDate({ year: 2026, month: 2, day: 25, isLeap: false })).toBe("2026-04-12");
});

test("HomePage smoke: header date, ticket groups, picker, and calendar states stay in sync", async ({ page }) => {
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
  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "week");
  await expect(page.locator(".home-calendar-weekdays span")).toHaveCount(7);
  await expect(page.locator(".home-header-avatar-entry")).toBeVisible();
  await expect(page.locator(".app-avatar-entry-badge").first()).toBeVisible();
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${fixture.primaryEvent.date}"]`)).toHaveClass(/is-selected/);
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${fixture.primaryEvent.date}"]`)).toHaveAttribute(
    "data-lunar-label",
    getLunarLabel(fixture.primaryEvent.date),
  );
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${fixture.primaryEvent.date}"] [data-count-badge="2"]`)).toBeVisible();
  await expect(page.locator(".home-alert-strip")).toContainText(fixture.primaryChange.summary);
  await expect(page.locator('[data-ticket-group="bought"] .home-ticket-card')).toHaveCount(2);
  await expect(page.locator('[data-ticket-group="watch"] .home-ticket-card')).toHaveCount(1);
  await expect(page.locator(".home-ticket-summary-date")).toContainText(String(new Date(`${fixture.primaryEvent.date}T12:00:00`).getDate()));

  await page.locator(".home-week-date-block").click();
  await expect(page.locator('[aria-label="跳转指定日期"]')).toBeVisible();
  await page.locator('[data-picker-column="solar-day"] .home-date-picker-option', { hasText: `${new Date(`${fixture.tertiaryEvent.date}T12:00:00`).getDate()}日` }).click();
  await page.locator(".home-date-picker-confirm-button").click();

  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${fixture.tertiaryEvent.date}"]`)).toHaveClass(/is-selected/);
  await expect(page.locator('[data-ticket-group="bought"] .home-ticket-card')).toHaveCount(1);
  await expect(page.locator('[data-ticket-group="watch"]')).toHaveCount(0);

  const dragStart = await pointerDownOnLocator(page, page.locator(".home-calendar-grid-shell"));
  await dragPointer(page, dragStart.startX, dragStart.startY, 240, 10);
  await releasePointer(page);

  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "month");
  await expect(page.locator(".home-calendar-day-dot")).toHaveCount(0);

  const monthOutsideButton = page.locator('.home-calendar-day-button.is-outside-month[data-outside-month="true"]:visible').first();
  await expect(monthOutsideButton).toBeVisible();
  const monthOutsideFade = await monthOutsideButton.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node, "::before").opacity) || 0,
  );
  expect(monthOutsideFade).toBeGreaterThan(0.7);

  await page.locator(".home-week-date-block").click();
  await page.locator('.home-date-picker-mode-button', { hasText: "农历" }).click();

  const primaryLunar = getLunarDateValue(fixture.primaryEvent.date);
  expect(primaryLunar).not.toBeNull();

  await page
    .locator('[data-picker-column="lunar-month"] .home-date-picker-option', { hasText: primaryLunar?.monthLabel ?? "" })
    .click();
  await page
    .locator('[data-picker-column="lunar-day"] .home-date-picker-option', { hasText: primaryLunar?.dayLabel ?? "" })
    .click();
  await page.locator(".home-date-picker-confirm-button").click();

  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${fixture.primaryEvent.date}"]`)).toHaveClass(/is-selected/);
  await expect(page.locator('[data-ticket-group="bought"] .home-ticket-card')).toHaveCount(2);
  await expect(page.locator('[data-ticket-group="watch"] .home-ticket-card')).toHaveCount(1);

  const collapseStart = await pointerDownOnLocator(page, page.locator(".home-calendar-grid-shell"));
  await dragPointer(page, collapseStart.startX, collapseStart.startY, -240, 12);
  await releasePointer(page);

  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "week");

  const emptyDate = new Date(`${fixture.tertiaryEvent.date}T12:00:00`);
  emptyDate.setDate(emptyDate.getDate() + 1);
  const emptyDateKey = toDateKey(emptyDate);

  await page.locator(`.home-calendar-day-button[data-calendar-date="${emptyDateKey}"]`).click({ force: true });
  await expect(page.locator('[data-ticket-empty="true"]')).toBeVisible();
});

test("HomePage smoke: outside-month dates only dim in month mode and avatar entry persists across routes", async ({ page }) => {
  const updatedAt = new Date().toISOString();
  const fixture = await bootstrapSmokeApp(page, {
    showStates: {
      "hamlet-beijing": { status: "bought", updated_at: updatedAt },
      "cherry-orchard-beijing": { status: "watch", updated_at: updatedAt },
    },
  });

  await page.goto("/calendar");

  const expandStart = await pointerDownOnLocator(page, page.locator(".home-calendar-grid-shell"));
  await dragPointer(page, expandStart.startX, expandStart.startY, 240, 10);
  await releasePointer(page);

  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "month");

  const monthOutsideButton = page.locator('.home-calendar-day-button.is-outside-month[data-outside-month="true"]:visible').first();
  await expect(monthOutsideButton).toBeVisible();

  const monthOutsideFade = await monthOutsideButton.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node, "::before").opacity) || 0,
  );
  expect(monthOutsideFade).toBeGreaterThan(0.9);

  const outsideMonthDate = (await monthOutsideButton.getAttribute("data-calendar-date")) ?? "";
  expect(outsideMonthDate).not.toBe("");

  await monthOutsideButton.click();
  await expect(page.locator(`.home-calendar-day-button[data-calendar-date="${outsideMonthDate}"]`)).toHaveClass(/is-selected/);

  const collapseStart = await pointerDownOnLocator(page, page.locator(".home-calendar-grid-shell"));
  await dragPointer(page, collapseStart.startX, collapseStart.startY, -240, 12);
  await releasePointer(page);

  await expect(page.locator(".home-week-shell")).toHaveAttribute("data-calendar-mode", "week");

  const weekOutsideButton = page.locator('.home-calendar-day-button.is-outside-month[data-outside-month="true"]:visible').first();
  await expect(weekOutsideButton).toBeVisible();

  const weekOutsideFade = await weekOutsideButton.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node, "::before").opacity) || 0,
  );
  expect(weekOutsideFade).toBeLessThan(0.05);

  await page.goto("/search");
  await expect(page.locator(".search-header-avatar")).toBeVisible();
  await page.goto("/tickets");
  await expect(page.locator(".tickets-header-avatar")).toBeVisible();
  await page.goto("/follow");
  await expect(page.locator(".app-topbar-avatar")).toBeVisible();
  await page.goto("/changes");
  await expect(page.locator(".app-topbar-avatar")).toBeVisible();
  await page.goto(`/shows/${fixture.primaryShow.id}`);
  await expect(page.locator(".app-topbar-avatar")).toBeVisible();
});
