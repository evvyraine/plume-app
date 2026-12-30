import { test, expect, type Page } from "@playwright/test";

async function examples(page: Page) {
  await page.addInitScript(() => {
    window.resources = {};
  });
  await page.goto("/");
  await expect(page.locator(".item")).toHaveCount(6);
}
test("project menu, inline editing and nested settings", async ({ page }) => {
  await examples(page);
  const heading = page.locator("h1");
  await heading.click();
  await heading.locator("input").fill("Test");
  await page.keyboard.press("Enter");
  await expect(heading).toHaveText("Test");
  const item = page.locator(".item").nth(1);
  await item.click({ button: "right" });
  await page.mouse.move(1200, 10);
  const menu = page.locator("#context");
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox())!.width).toBeLessThan(230);
  await menu.getByText("Редактировать").click();
  await page.fill("#name", "Other");
  await page.click('[data-action="save"]');
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(heading).toHaveText("Test");
  await expect(item.locator("span")).toHaveText("Other");
  await item.click({ button: "right" });
  const download = page.waitForEvent("download");
  await menu.getByText("Экспорт проекта").click();
  expect((await download).suggestedFilename()).toBe("Plume.zip");
  await item.click({ button: "right" });
  await menu.getByText("Удалить").click();
  await page.click('[data-action="confirm"]');
  await expect(page.locator(".item")).toHaveCount(5);
  await page.click('[data-action="settings"]');
  await page.click('[data-action="models"]');
  await page.click('[data-action="back"]');
  await page.selectOption("#locale", "en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
  await page.reload();
  await expect(heading).toHaveText("Test");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".item")).toHaveCount(5);
});

test("sheet tracks touch before release, long press persists", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await examples(page);
  const client = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y = 0) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: 120, y }],
    });
  async function drag(selector: string, start: number, end: number) {
    const panel = page.locator(selector);
    const initial = (await panel.boundingBox())!.y;
    await touch("touchStart", start);
    for (let i = 1; i <= 5; i++)
      await touch("touchMove", start + ((end - start) * i) / 5);
    expect(Math.abs((await panel.boundingBox())!.y - initial)).toBeGreaterThan(
      80,
    );
    await touch("touchEnd");
    await page.waitForTimeout(420);
  }
  await drag("aside", 808, 580);
  await touch("touchStart", 390);
  await page.waitForTimeout(600);
  await touch("touchEnd");
  await expect(page.locator("dialog")).toBeVisible();
  await page.waitForTimeout(420);
  await drag("dialog", 610, 775);
  await expect(page.locator("dialog")).not.toBeVisible();
  await drag("aside", 180, 400);
  await expect(page.locator("aside")).not.toBeVisible();
});

test("local model, recording, retake, offline playback and import", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.locator("#packs button").first().click();
  await expect(page.locator("#packs .model").first()).toContainText(
    "Установлено",
    { timeout: 15000 },
  );
  await page.click('[data-action="close"]');
  await page.click("#mic");
  await expect(page.locator("#timer")).toHaveText("0:01", { timeout: 15000 });
  await page.click('[data-action="toggle"]');
  await page.click('[data-action="toggle"]');
  await page.click('[data-action="stop"]');
  await page.click(".playback");
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThan(0);
  await page.click(".playback");
  const id = await page.locator(".item").getAttribute("data-action");
  await page.click('[data-action="restart"]');
  await page.click('[data-action="retake"]');
  await expect(page.locator("#timer")).toHaveText("0:01", { timeout: 15000 });
  await page.click('[data-action="stop"]');
  await expect(page.locator(".playback")).toBeEnabled();
  await expect(page.locator(".item")).toHaveAttribute("data-action", id!);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".playback")).toBeEnabled();
  const recording = await page
    .locator("audio")
    .evaluate(async (a) =>
      Array.from(
        new Uint8Array(
          await (await fetch((a as HTMLAudioElement).src)).arrayBuffer(),
        ),
      ),
    );
  await page.setInputFiles("#file", {
    name: "Sample.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(recording),
  });
  await expect(page.locator(".item")).toHaveCount(2, { timeout: 15000 });
  await expect(page.locator("h1")).toHaveText("Sample");
  await expect(page.locator(".playback")).toBeEnabled();
});
