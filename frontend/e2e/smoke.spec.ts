import { expect, test } from "@playwright/test";

const skipIntro = async (page: import("@playwright/test").Page) =>
  page.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));

test("intro plays once and can be skipped with a key", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/intro-pending/);
  await expect(page.locator(".intro-cover")).toHaveAttribute("data-ready", "1");
  await page.keyboard.press("Space");
  await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 3000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // once per session
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/intro-pending/);
});

test("intro can be skipped by click", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".intro-cover")).toHaveAttribute("data-ready", "1");
  await page.locator(".intro-cover").click();
  await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 3000 });
});

test("theme toggle switches and persists", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByTestId("theme-toggle").click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("data mode toggle shows demo data clearly labelled", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/");
  await page.getByTestId("status-chip").click();
  await page.getByTestId("mode-demo").click();
  await expect(page.getByTestId("status-chip")).toContainText(/demo/i);
  await expect(page).toHaveURL(/mode=demo/);
  await expect(page.getByTestId("data-state-banner")).toContainText("Not current conditions");
  await expect(page.getByTestId("scale-tile-G")).toContainText("G4");
});

test("chart window switch reloads the timeline", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/?mode=demo");
  const w7 = page.getByTestId("window-7d");
  await w7.click();
  await expect(w7).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("chart-kp").getByRole("img")).toHaveAttribute("aria-label", /7d/);
  await page.getByTestId("toggle-table").click();
  await expect(page.getByTestId("timeline-table").locator("tbody tr").first()).toBeVisible();
});

test("Ask refuses a forecast question", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/");
  await page.getByTestId("ask-button").click();
  await page.getByTestId("ask-input").fill("will my GPS fail tomorrow?");
  await page.getByTestId("ask-input").press("Enter");
  const drawer = page.getByTestId("ask-drawer");
  await expect(drawer).toContainText("That's outside what this tool can say");
  await expect(drawer.getByRole("link", { name: /NOAA SWPC official 3-day forecast/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no intro, content visible, learn steps all listed", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".learn-stage")).not.toHaveAttribute("data-armed", "1");
    await expect(page.getByTestId("learn-steps").locator("li")).toHaveCount(5);
    for (const li of await page.getByTestId("learn-steps").locator("li").all()) await expect(li).toBeVisible();
  });
});

test("footer disclaimer and provenance legend are present", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/");
  await expect(page.getByTestId("footer-disclaimer")).toContainText("Educational tool. Not an official forecast or warning service.");
  await expect(page.locator("#provenance-legend")).toContainText("AI-simplified");
});
