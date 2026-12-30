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
  await page.click("#locale");
  await page
    .locator('.select-menu [role="option"]')
    .filter({ hasText: "English" })
    .click();
  await expect(page.locator(".select-menu")).toHaveCount(0);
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
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    y = 0,
    x = 120,
  ) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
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
  const item = (await page.locator(".item").first().boundingBox())!;
  await touch("touchStart", item.y + item.height / 2, item.x + item.width / 2);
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

test("translate mode navigation, swap, locale and project handoff", async ({
  page,
}) => {
  await examples(page);
  await page.click('[data-action="translate"]');
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator("#heading small")).toHaveCount(0);
  await expect(page.locator("#tt-src .select-value")).toHaveText("English");
  await expect(page.locator("#tt-tgt .select-value")).toHaveText("Русский");
  await expect(page.locator(".tt-status")).toHaveCount(0);
  await expect(page.locator(".tt-controls")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );

  const options = page.locator("#tt-options-popover");
  await expect(options).toBeHidden();
  await page.click("#tt-options");
  await expect(options).toBeVisible();
  expect(await options.evaluate((el) => el.matches(":popover-open"))).toBe(
    true,
  );
  await expect(
    options.locator(".tt-option-row .select-trigger .select-leading svg"),
  ).toHaveCount(3);
  await page.click("#tt-pop-formality");
  await page
    .locator('.select-menu [role="option"]')
    .filter({ hasText: "На «вы»" })
    .click();
  await expect(page.locator(".select-menu")).toHaveCount(0);
  await expect(page.locator("#tt-pop-formality .select-value")).toHaveText(
    "На «вы»",
  );
  await expect(page.locator("#tt-options")).toHaveClass(/active/);
  await expect(options).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await expect(page.locator("#tt-options")).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  await page.click("#tt-src");
  const langMenu = page.locator(".select-menu");
  await expect(langMenu).toBeVisible();
  await expect(langMenu.locator('[role="option"]')).toHaveCount(82);
  const langSearch = langMenu.locator('[role="searchbox"]');
  await expect(langSearch).toBeFocused();
  await page.keyboard.type("zzz");
  await expect(langMenu.locator('[role="option"]')).toHaveCount(0);
  await expect(langMenu.locator(".select-empty")).toHaveText("Язык не найден");
  await langSearch.fill("ukr");
  await expect(langMenu.locator('[role="option"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(langMenu).toHaveCount(0);
  await expect(page.locator("#tt-src .select-value")).toHaveText("Українська");
  await page.click("#tt-src");
  await expect(langMenu.locator('[role="searchbox"]')).toBeFocused();
  await page.keyboard.type("english");
  await expect(langMenu.locator('[role="option"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(langMenu).toHaveCount(0);
  await expect(page.locator("#tt-src .select-value")).toHaveText("English");

  await page.click('[data-action="tt-swap"]');
  await expect(page.locator("#tt-src .select-value")).toHaveText("Русский");
  await expect(page.locator("#tt-tgt .select-value")).toHaveText("English");
  await page.click("#tt-models-btn");
  await expect(page.locator("dialog")).toBeVisible();
  await page.click('[data-action="close"]');
  await expect(page.locator("dialog")).not.toBeVisible();
  await page.click('[data-action="home"]');
  await expect(page.locator("#paper")).toBeVisible();
  await page.locator(".item").first().click({ button: "right" });
  const menu = page.locator("#context");
  await menu.getByText("Перевести").click();
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator("#tt-input")).not.toHaveValue("");
  await page.click('[data-action="settings"]');
  await page.click("#locale");
  await page
    .locator('.select-menu [role="option"]')
    .filter({ hasText: "English" })
    .click();
  await expect(page.locator(".select-menu")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("h1")).toHaveText("Translate");
});

test("translates automatically when required packs are cached", async ({
  page,
}) => {
  await examples(page);
  const downloads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("tinytranslate/models"))
      downloads.push(request.url());
  });
  await page.evaluate(async () => {
    const files = [
      "core.ttpack",
      "en.ttpack",
      "en_in.ttpack",
      "ru.ttpack",
      "ru_out.ttpack",
    ];
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("plume-v1");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("data", "readwrite");
      const store = tx.objectStore("data");
      for (const file of files) {
        // Placeholder packs are enough to enter the worker; they fail to parse,
        // which surfaces as an error toast and proves translation started.
        store.put(new Uint8Array(64).buffer, `tt:${file}`);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator(".item")).toHaveCount(6);
  await page.click('[data-action="translate"]');
  await page.fill("#tt-input", "Hello world");
  await expect(page.locator(".tt-status")).toHaveCount(0);
  const toast = page.locator("#toast");
  await expect(toast).toContainText("Ошибка перевода", { timeout: 8000 });
  await expect(toast).toContainText("TTPACK03");
  expect(downloads).toEqual([]);
});

test("translation projects save source, translation, options and mode", async ({
  page,
}) => {
  await examples(page);
  await page.click('[data-action="translate"]');
  await page.fill("#tt-input", "Hello world");
  await page.waitForTimeout(450);
  await expect(page.locator(".item")).toHaveCount(6);
  await expect(page.locator(".item.translation")).toHaveCount(0);

  await page.click("#tt-options");
  await page.click("#tt-pop-formality");
  await page
    .locator('.select-menu [role="option"]')
    .filter({ hasText: "На «вы»" })
    .click();
  await expect(page.locator(".select-menu")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#tt-options-popover")).toBeHidden();

  await page.click('[data-action="new"]');
  const translation = page.locator(".item.translation");
  await expect(page.locator(".item")).toHaveCount(7);
  await expect(translation).toHaveCount(1);
  await expect(translation).toContainText("Hello world");
  await expect(translation).toContainText("EN → RU");
  await expect(translation).toHaveClass(/current/);
  await expect(page.locator("#tt-input")).toHaveValue("Hello world");

  await translation.click({ button: "right" });
  await page.locator("#context").getByText("Редактировать").click();
  await expect(page.locator("dialog")).toBeVisible();
  await expect(page.locator("#translation")).toBeVisible();
  await page.fill("#translation", "Привет мир");
  await page.click('[data-action="save"]');
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(translation).toContainText("Привет мир");
  await expect(page.locator("#tt-output")).toHaveText("Привет мир");

  await page.reload();
  await expect(page.locator(".item")).toHaveCount(7);
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator(".item.translation.current")).toHaveCount(1);
  await expect(page.locator(".item.translation.current")).toContainText(
    "Привет мир",
  );
  await expect(page.locator("#tt-input")).toHaveValue("Hello world");
  await expect(page.locator("#tt-output")).toHaveText("Привет мир");
  await page.click("#tt-options");
  await expect(page.locator("#tt-pop-formality .select-value")).toHaveText(
    "На «вы»",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#tt-options-popover")).toBeHidden();

  await page.click('[data-action="new"]');
  await expect(page.locator(".item")).toHaveCount(8);
  await expect(page.locator(".item.translation")).toHaveCount(2);
  await expect(page.locator("#tt-input")).toHaveValue("");
  await expect(page.locator("#tt-output")).toHaveText("");
  await page.click("#tt-options");
  await expect(page.locator("#tt-pop-formality .select-value")).toHaveText(
    "Авто",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#tt-options-popover")).toBeHidden();

  await page.fill("#tt-input", "Second source");
  await expect(page.locator(".item.translation.current")).toContainText(
    "Second source",
  );
  await page.waitForTimeout(450);
  await page.reload();
  await expect(page.locator(".item")).toHaveCount(8);
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator(".item.translation.current")).toContainText(
    "Second source",
  );
  await expect(page.locator("#tt-input")).toHaveValue("Second source");

  await page
    .locator(".item.translation")
    .filter({ hasText: "Hello world" })
    .click();
  await expect(page.locator("#tt-input")).toHaveValue("Hello world");
  await expect(page.locator("#tt-output")).toHaveText("Привет мир");
});

test("project filter separates translations and transcripts and persists", async ({
  page,
}) => {
  await examples(page);
  await page.click('[data-action="translate"]');
  await page.fill("#tt-input", "Filter me");
  await page.click('[data-action="new"]');
  await expect(page.locator(".item")).toHaveCount(7);

  const filter = page.locator("#projectFilter");
  const all = filter.getByRole("radio", { name: "Все" });
  const translations = filter.getByRole("radio", { name: "Переводы" });
  const transcripts = filter.getByRole("radio", { name: "Расшифровки" });
  await expect(filter.locator('[role="radio"]')).toHaveCount(3);
  await expect(all).toHaveAttribute("aria-checked", "true");

  await translations.click();
  await expect(translations).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".item")).toHaveCount(1);
  await expect(page.locator(".item.translation")).toHaveCount(1);
  await expect(page.locator(".item")).toContainText("Filter me");

  await page.reload();
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(translations).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".item")).toHaveCount(1);
  await expect(page.locator("#tt-input")).toHaveValue("Filter me");

  await transcripts.click();
  await expect(transcripts).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".item")).toHaveCount(6);
  await expect(page.locator(".item.translation")).toHaveCount(0);
  await expect(page.locator("h1")).toHaveText("Перевод");
  await page.reload();
  await expect(transcripts).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".item")).toHaveCount(6);
  await expect(page.locator("h1")).toHaveText("Перевод");

  await all.click();
  await expect(page.locator(".item")).toHaveCount(7);
  await page.locator(".item:not(.translation)").first().click();
  await expect(page.locator("#paper")).toBeVisible();
  await page.reload();
  await expect(page.locator("#paper")).toBeVisible();

  await page.locator(".item.translation").click();
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator("#tt-input")).toHaveValue("Filter me");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Перевод");
  await expect(page.locator("#tt-input")).toHaveValue("Filter me");
});

test("translation options open as a bottom sheet on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await examples(page);
  await page.click('[data-action="translate"]');
  await page.click("#tt-options");
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await expect(page.locator("#tt-options-popover")).toBeHidden();
  expect(
    await page
      .locator("#tt-options-popover")
      .evaluate((el) => el.matches(":popover-open")),
  ).toBe(false);
  await expect(dialog.locator(".tt-option-row")).toHaveCount(3);
  await expect(
    dialog.locator(".tt-option-row .select-trigger .select-leading svg"),
  ).toHaveCount(3);
  await dialog.locator("#tt-dialog-formality").click();
  await page
    .locator('.select-menu [role="option"]')
    .filter({ hasText: "На «ты»" })
    .click();
  await expect(page.locator(".select-menu")).toHaveCount(0);
  await expect(dialog.locator("#tt-dialog-formality .select-value")).toHaveText(
    "На «ты»",
  );
  await expect(dialog).toBeVisible();
  await expect(page.locator("#tt-options")).toHaveClass(/active/);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
});
