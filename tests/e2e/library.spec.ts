import { expect, test } from "@playwright/test";

test("explore and bookmark a symbol, then bring it into the workshop", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Symbol Library" })).toBeVisible();
  await page.getByRole("button", { name: "Save Fire", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: /^Saved/ }).click();
  await expect(page.getByRole("button", { name: /^Study / })).toHaveCount(1);
  await page.getByRole("button", { name: "Study Fire sigil" }).click();
  const detail = page.getByRole("dialog");
  await expect(detail.getByRole("link", { name: "Prepare Flame Shot Seal" })).toHaveAttribute("href", "/prepare?spell=flame_shot");
  await expect(detail.getByRole("link", { name: "Practice Flame Shot Seal in Lessons" })).toHaveAttribute("href", "/study?spell=flame_shot");
  await detail.getByRole("link", { name: /Workshop/ }).click();
  await expect(page).toHaveURL(/draw\?symbol=sigil-fire/);
  await expect(page.getByRole("img", { name: "Trace Fire" })).toBeVisible();
  const canvas = page.getByLabel("Drawing canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.65);
  await page.mouse.down();
  for (const [x, y] of [[0.5, 0.3], [0.72, 0.65], [0.28, 0.65]]) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 12 });
  }
  await page.mouse.up();
  await expect(page.getByText(/Choose a match to replace/)).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("the original upright Fire trace ranks Fire first in the Workshop", async ({ page }) => {
  await page.goto("/draw?symbol=sigil-fire");
  await expect(page.getByRole("img", { name: "Trace Fire" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Practice Fire sigil" })).toBeVisible();
  const box = (await page.getByLabel("Drawing canvas").boundingBox())!;
  for (const points of [
    [[.5, .26], [.26, .68], [.74, .68], [.5, .26]],
    [[.28, .41], [.39, .47]],
    [[.62, .47], [.72, .41]],
    [[.5, .68], [.5, .81]],
  ]) {
    for (const [i, [x, y]] of points.entries()) {
      await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: i ? 4 : 1 });
      if (!i) await page.mouse.down();
    }
    await page.mouse.up();
  }
  const choices = page.getByRole("complementary", { name: "Workshop reference" })
    .getByRole("button").filter({ hasText: /%/ });
  await expect(choices.first()).toContainText(/Fire.*sigil.*· 0°/);
  await choices.first().click();
  await expect(page.getByRole("button", { name: "Copy", exact: true })).toBeEnabled();
});

test("mobile library keeps controls on screen and text-only records out of practice", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("searchbox").fill("Guidance");
  await page.getByRole("button", { name: "Study Guidance sigil" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Text reference only/)).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Workshop/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close details" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("search by spell, recover from no matches and open the guide on demand", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox");
  await search.fill("watershot");
  await expect(page.getByRole("button", { name: "Study Water sigil" })).toBeVisible();
  await page.getByRole("button", { name: /^Signs/ }).click();
  await expect(page.getByRole("button", { name: "Study Column sign" })).toBeVisible();
  await search.fill("no results here");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByRole("button", { name: /^Study / })).toHaveCount(60);
  await page.getByRole("button", { name: /Guide/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
