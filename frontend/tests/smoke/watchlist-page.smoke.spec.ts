import { expect, test } from "@playwright/test";
import { bootstrapSmokeApp } from "./fixtures";

test("WatchlistPage smoke: saved statuses render and tab switching works", async ({ page }) => {
  await bootstrapSmokeApp(page, {
    showStates: {
      [fixtureId("primary")]: {
        status: "watch",
        updated_at: fixtureTimestamp(),
      },
      [fixtureId("secondary")]: {
        status: "bought",
        updated_at: fixtureTimestamp(),
      },
    },
  });

  await page.goto("/follow");

  await expect(page).toHaveURL(/\/follow$/);
  await expect(page.locator(".personal-card").first()).toContainText("Hamlet");

  const tabs = page.locator(".segmented .segment-button");
  await tabs.nth(1).click();

  await expect(page.locator(".personal-card").first()).toContainText("Cherry Orchard");

  const detailLink = page.locator(`a[href="/shows/cherry-orchard-beijing"]`).first();
  await expect(detailLink).toBeVisible();
  await detailLink.click();

  await expect(page).toHaveURL(/\/shows\/cherry-orchard-beijing$/);
  await expect(page.locator(".detail-title")).toContainText("Cherry Orchard");
});

function fixtureId(kind: "primary" | "secondary") {
  return kind === "primary" ? "hamlet-beijing" : "cherry-orchard-beijing";
}

function fixtureTimestamp() {
  return new Date().toISOString();
}
