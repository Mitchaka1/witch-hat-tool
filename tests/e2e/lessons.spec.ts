import { test, expect, type Page } from "@playwright/test";

type Stroke = [number, number][];

async function trace(page: Page, points: Stroke) {
  const canvas = page.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  for (const [i, [x, y]] of points.entries()) {
    await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: i ? 2 : 1 });
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
}

test("learn Watershot, place only matching marks, and bind a single usable page", async ({ page }) => {
  await page.goto("/journal");
  await page.getByRole("button", { name: "Fire", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Try again");
  await page.getByRole("button", { name: "Water", exact: true }).click();
  await page.getByRole("link", { name: "Draw Watershot Seal" }).click();
  await expect(page.getByText(/Coco’s first stream/)).toBeHidden();
  await expect(page.getByText(/Follow the gold ink/)).toBeVisible();
  const place = page.getByRole("button", { name: "Place sigil" });
  await trace(page, [[0.1, 0.1], [0.9, 0.9]]);
  await expect(place).toBeDisabled();
  await page.getByRole("button", { name: "Undo stroke" }).click();

  // A hand-sampled trace, independent of the reference mask and judge.
  const drop: Stroke = [
    [.33, .37], [.315, .42], [.29, .51], [.28, .59], [.29, .62],
    [.33, .635], [.36, .625], [.38, .60], [.38, .56], [.36, .47], [.33, .37],
  ];
  await trace(page, drop);
  await expect(place).toBeDisabled();
  await trace(page, drop.map(([x, y]) => [1 - x, 1 - y]));
  await trace(page, [
    [.54, .227], [.49, .24], [.46, .29], [.45, .36], [.47, .425], [.5, .5],
    [.54, .585], [.55, .65], [.54, .715], [.51, .76], [.46, .772],
  ]);
  await place.click();
  await expect(page.getByText(/Follow the gold ink/)).toBeVisible();
  await trace(page, [[.5, .22], [.5, .76]]);
  await trace(page, [[.25, .75], [.75, .75]]);
  await page.getByRole("button", { name: "Place sign" }).click();
  const bind = page.getByRole("button", { name: /Bind to grimoire/ });
  await expect(bind).toBeDisabled();
  await trace(page, Array.from({ length: 49 }, (_, i) => {
    const angle = Math.PI * i / 24;
    return [.5 + .419 * Math.cos(angle), .5 + .419 * Math.sin(angle)];
  }));
  await expect(page.getByText("Lesson complete")).toBeVisible();
  const beforeBinding = await page.evaluate(() => [localStorage.getItem("spell-forge:lesson:v1:watershot"),
    localStorage.getItem("ink-grimoire-arena:prepared-spells:v1")]);
  expect(beforeBinding).toEqual(["1", null]);
  await bind.click();
  await page.getByRole("link", { name: "Open grimoire" }).click();
  await expect(page.getByText("1 page", { exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "Page 1: Watershot Seal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter the arena" })).toBeEnabled();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.getByRole("link", { name: "Watershot Seal Complete" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Seal collection 1 \/ 8/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Watershot Seal Complete" })).toBeVisible();
});

test("the journal keeps all eight puzzles solvable and story details opt-in", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.getByRole("link", { name: "Field Journal" }).click();
  await expect(page.getByRole("link", { name: "Watch on Crunchyroll" })).toHaveAttribute(
    "href", "https://www.crunchyroll.com/series/GT00258001/witch-hat-atelier");
  await expect(page.getByText(/Look for the little/)).toBeHidden();
  await page.getByText("Why one line changes a spell").click();
  await expect(page.getByText(/Look for the little/)).toBeVisible();
  for (const name of ["Water", "Water", "Fire", "Fire", "Light", "Wind Underfoot", "Wind", "Earth"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.getByRole("button", { name: /Next seal|Start over/ }).click();
  }
  await expect(page.getByRole("heading", { name: /Seal collection 0 \/ 8/ })).toBeVisible();
});

test("mobile lessons keep navigation visible and reset ink between spells", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/study?spell=invalid");
  await expect(page.getByText(/Follow the gold ink/)).toBeVisible();
  await trace(page, [[.4, .5], [.6, .5]]);
  await page.getByRole("combobox", { name: "Choose a lesson" }).selectOption("sylph_shoes");
  await expect(page.getByLabel("Trace Wind Underfoot sigil")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo stroke" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
